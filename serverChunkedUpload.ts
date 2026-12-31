import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';

type Middleware = (req: Request, res: Response, next: NextFunction) => void;

export type ChunkUploadTarget =
  | 'pdf'
  | 'quick-photo'
  | 'pyq-photo'
  | 'c12-pdf'
  | 'c12-photo'
  | 'app-control';

export interface ChunkSessionMeta {
  uploadId: string;
  fingerprint: string;
  kind: 'pdf' | 'photo';
  classLevel: '10' | '12';
  target: ChunkUploadTarget;
  originalName: string;
  safeExt: string;
  mimeType: string;
  totalSize: number;
  chunkSize: number;
  receivedBytes: number;
  createdAt: number;
  updatedAt: number;
}

const MAX_UPLOAD_BYTES = 250 * 1024 * 1024; // 250 MB — supports 5, 20, 50, 100+ MB files safely
const DEFAULT_CHUNK_SIZE = 1 * 1024 * 1024; // 1 MB — guaranteed under proxy body limits (zero 413)
const MIN_CHUNK_SIZE = 256 * 1024;
const MAX_CHUNK_SIZE = 1536 * 1024; // 1.5 MB ceiling per HTTP chunk
const SESSION_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours for resumable recovery

const ALLOWED_PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp']);
const UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SERVER_PDF_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.pdf$/i;
const SAFE_C12_FILE_RE = /^c12_[0-9]+_[a-f0-9]+\.(pdf|jpg|jpeg|png|webp|gif|avif|bmp)$/i;

const CHUNK_SESSIONS_DIR = path.resolve(process.cwd(), 'uploads', '_chunk_sessions');
const CLASS10_PDF_DIR = path.resolve(process.cwd(), 'uploads', 'pdfs');
const CLASS12_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'class12');
const QUICK_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'quick-uploads');
const PYQ_PHOTO_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'pyq-uploads');

for (const dir of [
  CHUNK_SESSIONS_DIR,
  CLASS10_PDF_DIR,
  CLASS12_UPLOAD_DIR,
  QUICK_UPLOAD_DIR,
  PYQ_PHOTO_UPLOAD_DIR,
]) {
  fs.mkdirSync(dir, { recursive: true });
}

function safePathInside(baseDir: string, fileName: string): string | null {
  const clean = path.basename(String(fileName || ''));
  if (!clean || clean !== fileName || clean.includes('..') || clean.includes('\0')) return null;
  const resolved = path.resolve(baseDir, clean);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

export function resolveUploadedClass10Pdf(rawFilename: unknown): {
  filename: string;
  sizeBytes: number;
} | null {
  const name = String(rawFilename || '').trim();
  if (!name || !SAFE_SERVER_PDF_RE.test(name)) return null;
  const resolved = safePathInside(CLASS10_PDF_DIR, name);
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size < 5) return null;
    const fd = fs.openSync(resolved, 'r');
    const hdr = Buffer.alloc(5);
    fs.readSync(fd, hdr, 0, 5, 0);
    fs.closeSync(fd);
    if (hdr.toString('ascii') !== '%PDF-') return null;
    return { filename: name, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

export function resolveUploadedClass12File(rawFilename: unknown): {
  filename: string;
  sizeBytes: number;
} | null {
  const name = String(rawFilename || '').trim();
  if (!name || !SAFE_C12_FILE_RE.test(name)) return null;
  const resolved = safePathInside(CLASS12_UPLOAD_DIR, name);
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size < 5) return null;
    return { filename: name, sizeBytes: stat.size };
  } catch {
    return null;
  }
}

function getSessionPaths(uploadId: string): { metaPath: string; partPath: string } | null {
  if (!UPLOAD_ID_RE.test(uploadId)) return null;
  const metaPath = safePathInside(CHUNK_SESSIONS_DIR, `${uploadId}.json`);
  const partPath = safePathInside(CHUNK_SESSIONS_DIR, `${uploadId}.part`);
  if (!metaPath || !partPath) return null;
  return { metaPath, partPath };
}

function readSession(uploadId: string): ChunkSessionMeta | null {
  const paths = getSessionPaths(uploadId);
  if (!paths || !fs.existsSync(paths.metaPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(paths.metaPath, 'utf8')) as ChunkSessionMeta;
    if (!raw || raw.uploadId !== uploadId) return null;
    return raw;
  } catch {
    return null;
  }
}

function writeSession(meta: ChunkSessionMeta): void {
  const paths = getSessionPaths(meta.uploadId);
  if (!paths) return;
  const tmpPath = `${paths.metaPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(meta), 'utf8');
  fs.renameSync(tmpPath, paths.metaPath);
}

function deleteSessionFiles(uploadId: string): void {
  const paths = getSessionPaths(uploadId);
  if (!paths) return;
  for (const p of [paths.metaPath, paths.partPath, `${paths.metaPath}.tmp`]) {
    try {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    } catch {
      // ignore cleanup failure
    }
  }
}

function cleanupExpiredSessions(): void {
  try {
    const now = Date.now();
    const files = fs.readdirSync(CHUNK_SESSIONS_DIR);
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const id = f.slice(0, -5);
      const meta = readSession(id);
      if (!meta || now - (meta.updatedAt || meta.createdAt || 0) > SESSION_TTL_MS) {
        deleteSessionFiles(id);
      }
    }
  } catch {
    // ignore cleanup error
  }
}

function findResumableSession(
  fingerprint: string,
  totalSize: number,
  target: ChunkUploadTarget,
  kind: 'pdf' | 'photo'
): ChunkSessionMeta | null {
  if (!fingerprint) return null;
  try {
    const files = fs.readdirSync(CHUNK_SESSIONS_DIR);
    const now = Date.now();
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const id = f.slice(0, -5);
      const meta = readSession(id);
      if (!meta) continue;
      if (now - (meta.updatedAt || meta.createdAt) > SESSION_TTL_MS) {
        deleteSessionFiles(id);
        continue;
      }
      if (
        meta.fingerprint === fingerprint &&
        meta.totalSize === totalSize &&
        meta.target === target &&
        meta.kind === kind
      ) {
        const paths = getSessionPaths(id);
        if (paths && fs.existsSync(paths.partPath)) {
          const diskSize = fs.statSync(paths.partPath).size;
          const syncedBytes = Math.min(meta.receivedBytes, diskSize, meta.totalSize);
          if (syncedBytes !== meta.receivedBytes) {
            meta.receivedBytes = syncedBytes;
            writeSession(meta);
          }
          return meta;
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function sanitizeOriginalName(raw: string, kind: 'pdf' | 'photo'): string {
  const base = String(raw || (kind === 'pdf' ? 'document.pdf' : 'photo.jpg'))
    .replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '_')
    .trim()
    .slice(0, 140);
  if (kind === 'pdf') {
    return base.toLowerCase().endsWith('.pdf') ? base : `${base || 'document'}.pdf`;
  }
  return base || 'photo.jpg';
}

function detectImageExtFromHeader(hdr: Buffer): string | null {
  if (hdr.length < 12) return null;
  // JPEG
  if (hdr[0] === 0xff && hdr[1] === 0xd8 && hdr[2] === 0xff) return '.jpg';
  // PNG
  if (hdr[0] === 0x89 && hdr[1] === 0x50 && hdr[2] === 0x4e && hdr[3] === 0x47) return '.png';
  // WebP
  if (hdr.subarray(0, 4).toString('ascii') === 'RIFF' && hdr.subarray(8, 12).toString('ascii') === 'WEBP') {
    return '.webp';
  }
  // GIF
  const sig6 = hdr.subarray(0, 6).toString('ascii');
  if (sig6 === 'GIF87a' || sig6 === 'GIF89a') return '.gif';
  // BMP
  if (hdr[0] === 0x42 && hdr[1] === 0x4d) return '.bmp';
  // AVIF / HEIF ftyp box
  if (hdr.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = hdr.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand.startsWith('avi') || brand.startsWith('hei') || brand.startsWith('mif')) return '.avif';
  }
  return null;
}

function computeFileSha256Stream(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

function moveFileAtomic(src: string, dest: string): void {
  try {
    fs.renameSync(src, dest);
  } catch (err: any) {
    if (err?.code === 'EXDEV') {
      fs.copyFileSync(src, dest);
      fs.unlinkSync(src);
    } else {
      throw err;
    }
  }
}

export type OnChunkFileSaved = (info: {
  kind: 'pdf' | 'photo';
  classLevel: '10' | '12';
  target: ChunkUploadTarget;
  filename: string;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  fileHash: string;
  publicUrl: string;
}) => void;

export function registerChunkedUploadRoutes(
  app: Express,
  requireAdmin: Middleware,
  onFileSaved?: OnChunkFileSaved
): void {
  cleanupExpiredSessions();

  // 1. Initialize or resume a chunked upload session (supports up to 250 MB — zero 413!)
  app.post('/api/admin/uploads/chunked/init', requireAdmin, (req, res) => {
    try {
      cleanupExpiredSessions();

      const kind: 'pdf' | 'photo' = req.body?.kind === 'photo' ? 'photo' : 'pdf';
      const classLevel: '10' | '12' = String(req.body?.classLevel || '') === '12' ? '12' : '10';
      const rawTarget = String(req.body?.target || '').trim();

      const allowedTargets = new Set<ChunkUploadTarget>([
        'pdf',
        'quick-photo',
        'pyq-photo',
        'c12-pdf',
        'c12-photo',
        'app-control',
      ]);

      let target: ChunkUploadTarget;
      if (classLevel === '12') {
        target = kind === 'pdf' ? 'c12-pdf' : 'c12-photo';
      } else if (kind === 'pdf') {
        target = 'pdf';
      } else {
        target =
          rawTarget === 'pyq-photo' || rawTarget === 'app-control'
            ? (rawTarget as ChunkUploadTarget)
            : 'quick-photo';
      }

      const totalSize = Number(req.body?.totalSize);
      if (!Number.isFinite(totalSize) || totalSize <= 0 || !Number.isInteger(totalSize)) {
        res.status(400).json({ error: 'अमान्य फ़ाइल आकार (Invalid file size)। कृपया सही फ़ाइल चुनें।' });
        return;
      }
      if (totalSize > MAX_UPLOAD_BYTES) {
        res.status(400).json({
          error: 'फ़ाइल 250 MB की अधिकतम सीमा से बड़ी है। कृपया PDF या फोटो को थोड़ा संपीड़ित (compress) करके अपलोड करें।',
        });
        return;
      }

      const rawName = String(req.body?.fileName || (kind === 'pdf' ? 'document.pdf' : 'photo.jpg'));
      const originalName = sanitizeOriginalName(rawName, kind);
      const extMatch = originalName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
      const rawExt = extMatch ? `.${extMatch[1]}` : '';

      let safeExt = '.pdf';
      let mimeType = 'application/pdf';
      if (kind === 'photo') {
        safeExt = ALLOWED_PHOTO_EXTS.has(rawExt) ? rawExt : '.jpg';
        const rawMime = String(req.body?.mimeType || '').trim().toLowerCase();
        mimeType = rawMime.startsWith('image/')
          ? rawMime
          : safeExt === '.png'
            ? 'image/png'
            : safeExt === '.webp'
              ? 'image/webp'
              : safeExt === '.gif'
                ? 'image/gif'
                : safeExt === '.avif'
                  ? 'image/avif'
                  : 'image/jpeg';
      }

      const requestedChunk = Number(req.body?.chunkSize || DEFAULT_CHUNK_SIZE);
      const chunkSize = Math.max(
        MIN_CHUNK_SIZE,
        Math.min(MAX_CHUNK_SIZE, Number.isInteger(requestedChunk) ? requestedChunk : DEFAULT_CHUNK_SIZE)
      );
      const fingerprint = String(req.body?.fingerprint || '').trim().slice(0, 260);

      // Resume seamlessly if the exact same file already has an unfinished session!
      const existing = findResumableSession(fingerprint, totalSize, target, kind);
      if (existing) {
        res.json({
          uploadId: existing.uploadId,
          totalSize: existing.totalSize,
          receivedBytes: existing.receivedBytes,
          chunkSize: existing.chunkSize,
          resumed: existing.receivedBytes > 0,
        });
        return;
      }

      const uploadId = crypto.randomUUID();
      const paths = getSessionPaths(uploadId)!;
      const now = Date.now();
      const meta: ChunkSessionMeta = {
        uploadId,
        fingerprint,
        kind,
        classLevel,
        target,
        originalName,
        safeExt,
        mimeType,
        totalSize,
        chunkSize,
        receivedBytes: 0,
        createdAt: now,
        updatedAt: now,
      };

      fs.writeFileSync(paths.partPath, Buffer.alloc(0));
      writeSession(meta);

      res.json({
        uploadId,
        totalSize,
        receivedBytes: 0,
        chunkSize,
        resumed: false,
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'अपलोड शुरू करने में समस्या आई। कृपया पुनः प्रयास करें।',
      });
    }
  });

  // 2. Check current server-received bytes (for instant resume after disconnect)
  app.get('/api/admin/uploads/chunked/:uploadId/status', requireAdmin, (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const meta = readSession(uploadId);
    const paths = getSessionPaths(uploadId);
    if (!meta || !paths || !fs.existsSync(paths.partPath)) {
      res.status(404).json({ error: 'अपलोड सत्र नहीं मिला — नया अपलोड शुरू होगा।' });
      return;
    }
    const diskSize = fs.statSync(paths.partPath).size;
    const receivedBytes = Math.min(meta.receivedBytes, diskSize, meta.totalSize);
    if (receivedBytes !== meta.receivedBytes) {
      meta.receivedBytes = receivedBytes;
      writeSession(meta);
    }
    res.json({
      uploadId: meta.uploadId,
      totalSize: meta.totalSize,
      receivedBytes,
      chunkSize: meta.chunkSize,
      status: receivedBytes >= meta.totalSize ? 'ready' : 'uploading',
    });
  });

  // 3. Receive one binary chunk (<= 1.5 MB raw octet-stream — zero 413!)
  app.put(
    '/api/admin/uploads/chunked/:uploadId/chunk',
    requireAdmin,
    express.raw({ type: 'application/octet-stream', limit: '2mb' }),
    (req, res) => {
      try {
        const uploadId = String(req.params.uploadId || '');
        const meta = readSession(uploadId);
        const paths = getSessionPaths(uploadId);
        if (!meta || !paths || !fs.existsSync(paths.partPath)) {
          res.status(404).json({ error: 'अपलोड सत्र समाप्त हो गया। कृपया Retry दबाएं।' });
          return;
        }

        const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunk.length === 0) {
          res.status(400).json({ error: 'खाली टुकड़ा (empty chunk) मिला।' });
          return;
        }

        const offset = Number(req.query.offset);
        if (!Number.isInteger(offset) || offset < 0) {
          res.status(400).json({ error: 'अमान्य chunk offset।' });
          return;
        }

        const diskSize = fs.statSync(paths.partPath).size;
        const currentBytes = Math.min(meta.receivedBytes, diskSize);

        // Idempotent retry: if this exact chunk was already written, return current offset cleanly
        if (offset + chunk.length <= currentBytes) {
          res.json({ ok: true, receivedBytes: currentBytes, totalSize: meta.totalSize });
          return;
        }

        if (offset > currentBytes) {
          res.status(409).json({
            error: 'इंटरनेट बीच में रुकने से क्रम बिगड़ गया — सही जगह से फिर शुरू किया जा रहा है।',
            receivedBytes: currentBytes,
            totalSize: meta.totalSize,
          });
          return;
        }

        if (offset + chunk.length > meta.totalSize) {
          res.status(400).json({ error: 'अपलोड डेटा घोषित फ़ाइल आकार से अधिक है।' });
          return;
        }

        const fd = fs.openSync(paths.partPath, 'r+');
        try {
          fs.writeSync(fd, chunk, 0, chunk.length, offset);
        } finally {
          fs.closeSync(fd);
        }

        const nextReceived = Math.max(currentBytes, offset + chunk.length);
        meta.receivedBytes = nextReceived;
        meta.updatedAt = Date.now();
        writeSession(meta);

        res.json({ ok: true, receivedBytes: nextReceived, totalSize: meta.totalSize });
      } catch (err: any) {
        res.status(500).json({
          error: err?.message || 'फ़ाइल का टुकड़ा सेव करने में समस्या आई। कृपया Retry दबाएं।',
        });
      }
    }
  );

  // 4. Verify complete byte size + magic bytes + SHA-256 and atomically publish
  app.post('/api/admin/uploads/chunked/:uploadId/complete', requireAdmin, async (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    const meta = readSession(uploadId);
    const paths = getSessionPaths(uploadId);
    if (!meta || !paths || !fs.existsSync(paths.partPath)) {
      res.status(404).json({ error: 'अपलोड सत्र नहीं मिला। कृपया दोबारा अपलोड करें।' });
      return;
    }

    try {
      const diskSize = fs.statSync(paths.partPath).size;
      if (diskSize !== meta.totalSize) {
        meta.receivedBytes = Math.min(diskSize, meta.totalSize);
        writeSession(meta);
        res.status(400).json({
          error: `फ़ाइल अभी पूरी नहीं पहुंची (${Math.round((meta.receivedBytes / meta.totalSize) * 100)}%)। कृपया Retry दबाकर वहीं से पूरा करें।`,
          receivedBytes: meta.receivedBytes,
          totalSize: meta.totalSize,
        });
        return;
      }

      // Verify real file header magic bytes (prevents corrupted or disguised files)
      const fd = fs.openSync(paths.partPath, 'r');
      const header = Buffer.alloc(16);
      try {
        fs.readSync(fd, header, 0, 16, 0);
      } finally {
        fs.closeSync(fd);
      }

      let finalExt = meta.safeExt;
      if (meta.kind === 'pdf') {
        if (header.subarray(0, 5).toString('ascii') !== '%PDF-') {
          deleteSessionFiles(uploadId);
          res.status(400).json({
            error: 'यह एक वैध PDF फ़ाइल नहीं है (%PDF- हेडर नहीं मिला)। कृपया असली PDF फ़ाइल चुनें।',
          });
          return;
        }
        finalExt = '.pdf';
      } else {
        const detectedExt = detectImageExtFromHeader(header);
        if (!detectedExt) {
          deleteSessionFiles(uploadId);
          res.status(400).json({
            error: 'यह एक वैध फोटो फ़ाइल नहीं है। कृपया केवल असली JPG, PNG, WebP या GIF फोटो चुनें।',
          });
          return;
        }
        finalExt = detectedExt;
      }

      // Stream SHA-256 so memory stays tiny even for 100 MB+ files
      const fileHash = await computeFileSha256Stream(paths.partPath);

      let targetDir = CLASS10_PDF_DIR;
      let filename = '';
      let publicUrl = '';

      if (meta.target === 'c12-pdf' || meta.target === 'c12-photo') {
        targetDir = CLASS12_UPLOAD_DIR;
        const rand = crypto.randomBytes(10).toString('hex');
        filename = `c12_${Date.now()}_${rand}${finalExt}`;
        publicUrl = `/api/class12/files/${encodeURIComponent(filename)}`;
      } else if (meta.target === 'pyq-photo') {
        targetDir = PYQ_PHOTO_UPLOAD_DIR;
        filename = `${crypto.randomUUID()}${finalExt}`;
        publicUrl = `/assets/pyq-uploads/${filename}`;
      } else if (meta.target === 'quick-photo' || meta.target === 'app-control') {
        targetDir = QUICK_UPLOAD_DIR;
        filename = `${crypto.randomUUID()}${finalExt}`;
        publicUrl = `/assets/quick-uploads/${filename}`;
      } else {
        targetDir = CLASS10_PDF_DIR;
        filename = `${crypto.randomUUID()}.pdf`;
        publicUrl = `/api/pdfs/${encodeURIComponent(filename)}?mode=view`;
      }

      const finalPath = safePathInside(targetDir, filename);
      if (!finalPath) {
        throw new Error('अमान्य फ़ाइल पथ।');
      }

      moveFileAtomic(paths.partPath, finalPath);
      try {
        onFileSaved?.({
          kind: meta.kind,
          classLevel: meta.classLevel,
          target: meta.target,
          filename,
          originalName: meta.originalName,
          sizeBytes: meta.totalSize,
          mimeType: meta.mimeType,
          fileHash,
          publicUrl,
        });
      } catch {
        // DB registration warning should not break completed upload response
      }
      try {
        if (fs.existsSync(paths.metaPath)) fs.unlinkSync(paths.metaPath);
      } catch {
        // ignore
      }

      res.json({
        ok: true,
        provider: 'server',
        filename,
        objectPath: filename,
        publicUrl,
        originalName: meta.originalName,
        sizeBytes: meta.totalSize,
        mimeType: meta.mimeType,
        fileHash,
      });
    } catch (err: any) {
      res.status(500).json({
        error: err?.message || 'फ़ाइल सत्यापन व सेव करने में समस्या आई। कृपया Retry दबाएं।',
      });
    }
  });

  // 5. Optional cancel/cleanup route
  app.delete('/api/admin/uploads/chunked/:uploadId', requireAdmin, (req, res) => {
    const uploadId = String(req.params.uploadId || '');
    if (!UPLOAD_ID_RE.test(uploadId)) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }
    deleteSessionFiles(uploadId);
    res.json({ ok: true });
  });
}
