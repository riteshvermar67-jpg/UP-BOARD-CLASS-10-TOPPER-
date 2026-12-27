import * as tus from 'tus-js-client';
import { apiRequest, getAuthToken } from './api.ts';
import { ensureSupabaseClient } from './supabase.ts';

export type DirectUploadKind = 'pdf' | 'photo';
export type DirectUploadBucket = 'pdfs' | 'Photo';
export type ChunkUploadTarget =
  | 'pdf'
  | 'quick-photo'
  | 'pyq-photo'
  | 'c12-pdf'
  | 'c12-photo'
  | 'app-control';

export interface DirectUploadProgressState {
  status: 'idle' | 'uploading' | 'success' | 'error';
  percent: number;
  bytesUploaded: number;
  bytesTotal: number;
  bytesRemaining?: number;
  fileName: string;
  bucket?: DirectUploadBucket | 'Server';
  mode?: 'supabase' | 'chunked';
  resuming?: boolean;
  error?: string;
}

export interface DirectUploadResult {
  publicUrl: string;
  objectPath: string;
  bucket: DirectUploadBucket | 'Server';
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  provider: 'supabase' | 'server';
  filename?: string;
  fileHash?: string;
}

interface DirectUploadInitResponse {
  bucket: DirectUploadBucket;
  objectPath: string;
  publicUrl: string;
  supabaseUrl: string;
  storageOrigin: string;
  useSigned?: boolean;
  token?: string;
  publishableKey?: string;
  contentType: string;
}

interface ChunkInitResponse {
  uploadId: string;
  totalSize: number;
  receivedBytes: number;
  chunkSize: number;
  resumed?: boolean;
}

interface ChunkCompleteResponse {
  ok: boolean;
  provider: 'server';
  filename: string;
  objectPath: string;
  publicUrl: string;
  originalName: string;
  sizeBytes: number;
  mimeType: string;
  fileHash: string;
}

// 6 MB chunk size is recommended by Supabase TUS resumable uploads.
const TUS_CHUNK_SIZE = 6 * 1024 * 1024;
const TUS_RETRY_DELAYS = [0, 2000, 5000, 10000];

// 1 MB raw binary chunk size for server fallback — guaranteed below proxy limits (zero 413!)
const SERVER_CHUNK_SIZE = 1 * 1024 * 1024;
const CHUNK_RETRY_DELAYS_MS = [1000, 2500, 5000, 8000, 12000];
const CHUNK_SESSION_PREFIX = 'topper_chunk_upload_';

export const IDLE_UPLOAD_PROGRESS: DirectUploadProgressState = {
  status: 'idle',
  percent: 0,
  bytesUploaded: 0,
  bytesTotal: 0,
  bytesRemaining: 0,
  fileName: '',
};

export function getBucketForKind(kind: DirectUploadKind): DirectUploadBucket {
  return kind === 'pdf' ? 'pdfs' : 'Photo';
}

export function getChunkUploadTarget(kind: DirectUploadKind, folder = 'general'): {
  classLevel: '10' | '12';
  target: ChunkUploadTarget;
} {
  const f = (folder || '').toLowerCase();
  if (f.startsWith('c12-') || f.includes('class12') || f.includes('pyq-c12')) {
    return { classLevel: '12', target: kind === 'pdf' ? 'c12-pdf' : 'c12-photo' };
  }
  if (kind === 'pdf') {
    return { classLevel: '10', target: 'pdf' };
  }
  if (f.includes('pyq')) {
    return { classLevel: '10', target: 'pyq-photo' };
  }
  if (f.includes('app-control')) {
    return { classLevel: '10', target: 'app-control' };
  }
  return { classLevel: '10', target: 'quick-photo' };
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function formatUploadErrorHindi(err: unknown, currentPercent = 0): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  // If already a clear Hindi/Hinglish error message from our server, keep it cleanly
  if (/[\u0900-\u097F]/.test(raw) && !/413/.test(raw)) {
    return raw;
  }

  if (lower.includes('cancel')) {
    return 'अपलोड रोक दिया गया (Cancel)।';
  }
  if (
    lower.includes('413') ||
    lower.includes('payload too large') ||
    lower.includes('maximum allowed size') ||
    lower.includes('entity too large') ||
    lower.includes('limit_file_size')
  ) {
    return 'फ़ाइल काफी बड़ी है। स्वचालित टुकड़ा (chunk) अपलोड के लिए कृपया Retry दबाएं — 100 MB+ तक की फ़ाइल भी सुरक्षित अपलोड होगी।';
  }
  if (
    typeof navigator !== 'undefined' && navigator.onLine === false ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('timeout') ||
    lower.includes('econnreset')
  ) {
    return currentPercent > 0
      ? `इंटरनेट कनेक्शन रुक गया। आपका अपलोड ${currentPercent}% पर सुरक्षित है — नेट आने पर Retry दबाएं, वहीं से दोबारा चालू होगा।`
      : 'इंटरनेट कनेक्शन कमजोर या बंद है। कृपया नेट जांचकर Retry दबाएं।';
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('unauthorized') || lower.includes('forbidden')) {
    return 'अपलोड अनुमति नहीं मिली। कृपया दोबारा Admin लॉगिन करें और Retry दबाएं।';
  }
  if (lower.includes('404') || lower.includes('nosuchbucket') || lower.includes('bucket not found')) {
    return 'स्टोरेज बकेट उपलब्ध नहीं मिला। कृपया Retry दबाएं — सर्वर टुकड़ा अपलोड से सेव हो जाएगा।';
  }
  if (lower.includes('502') || lower.includes('503') || lower.includes('504') || lower.includes('500')) {
    return currentPercent > 0
      ? `सर्वर अभी व्यस्त है। आपका अपलोड ${currentPercent}% पर सुरक्षित है — कुछ सेकंड बाद Retry दबाएं।`
      : 'सर्वर अभी व्यस्त है। कृपया कुछ सेकंड बाद Retry दबाएं।';
  }
  return currentPercent > 0
    ? `अपलोड ${currentPercent}% पर रुक गया। इंटरनेट जांचकर Retry दबाएं — वहीं से दोबारा शुरू होगा।`
    : raw || 'फ़ाइल अपलोड करने में समस्या आई। कृपया इंटरनेट जांचकर Retry दबाएं।';
}

function getSafeStorageOrigin(supabaseUrl: string): string {
  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.hostname.endsWith('.supabase.co')) {
      const ref = parsed.hostname.slice(0, -'.supabase.co'.length);
      if (ref && !ref.endsWith('.storage')) {
        return `https://${ref}.storage.supabase.co`;
      }
    }
    return parsed.origin;
  } catch {
    return supabaseUrl.replace(/\/+$/, '');
  }
}

function guessContentType(file: File, kind: DirectUploadKind): string {
  if (file.type && file.type.trim()) return file.type.trim();
  if (kind === 'pdf') return 'application/pdf';
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/jpeg';
}

function sanitizeClientFileName(raw: string, kind: DirectUploadKind): string {
  const base = String(raw || (kind === 'pdf' ? 'document.pdf' : 'photo.jpg'))
    .replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '_')
    .trim()
    .slice(0, 140);
  if (kind === 'pdf') {
    return base.toLowerCase().endsWith('.pdf') ? base : `${base || 'document'}.pdf`;
  }
  return base || 'photo.jpg';
}

function encodeStorageObjectPath(objectPath: string): string {
  return objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function sleepMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Upload cancel kiya gaya.'));
      return;
    }
    const timer = window.setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new Error('Upload cancel kiya gaya.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function saveSavedChunkSession(fingerprint: string, uploadId: string): void {
  try {
    window.localStorage.setItem(`${CHUNK_SESSION_PREFIX}${fingerprint}`, uploadId);
  } catch {
    // ignore storage errors
  }
}

function getSavedChunkSession(fingerprint: string): string | null {
  try {
    return window.localStorage.getItem(`${CHUNK_SESSION_PREFIX}${fingerprint}`);
  } catch {
    return null;
  }
}

function clearSavedChunkSession(fingerprint: string): void {
  try {
    window.localStorage.removeItem(`${CHUNK_SESSION_PREFIX}${fingerprint}`);
  } catch {
    // ignore storage errors
  }
}

async function resolvePublicSupabaseConfig(): Promise<{
  url: string;
  publishableKey: string;
} | null> {
  const env = import.meta.env as Record<string, unknown>;
  const envUrl = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim().replace(/\/+$/, '') : '';
  const envKey = String(env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
  if (envUrl && envKey && !envKey.toLowerCase().startsWith('sb_secret_') && !envKey.toLowerCase().includes('service_role')) {
    return { url: envUrl, publishableKey: envKey };
  }

  try {
    await ensureSupabaseClient();
    const resp = await fetch('/api/supabase/public-config', {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      configured?: boolean;
      url?: string;
      publishableKey?: string;
    };
    if (data.configured && data.url && data.publishableKey) {
      return { url: data.url.replace(/\/+$/, ''), publishableKey: data.publishableKey };
    }
  } catch {
    // ignore and return null
  }
  return null;
}

function runTusAttempt(params: {
  file: File;
  endpoint: string;
  bucket: DirectUploadBucket;
  objectPath: string;
  contentType: string;
  headers: Record<string, string>;
  onProgress: (bytesUploaded: number, bytesTotal: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { file, endpoint, bucket, objectPath, contentType, headers, onProgress, signal } = params;

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let uploadRef: tus.Upload | null = null;

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (uploadRef) {
        void uploadRef.abort().catch(() => {});
      }
      reject(new Error('Upload cancel kiya gaya.'));
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    uploadRef = new tus.Upload(file, {
      endpoint,
      retryDelays: TUS_RETRY_DELAYS,
      chunkSize: TUS_CHUNK_SIZE,
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      headers: {
        ...headers,
        'x-upsert': 'false',
      },
      metadata: {
        bucketName: bucket,
        objectName: objectPath,
        contentType,
        cacheControl: '3600',
      },
      onError: (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err instanceof Error ? err : new Error(String(err || 'Upload failed')));
      },
      onProgress: (bytesUploaded, bytesTotal) => {
        if (settled) return;
        onProgress(bytesUploaded, bytesTotal || file.size || 1);
      },
      onSuccess: () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      },
    });

    // Resume interrupted uploads automatically if fingerprint matches.
    uploadRef
      .findPreviousUploads()
      .then((previousUploads) => {
        if (settled || !uploadRef) return;
        if (previousUploads.length > 0) {
          uploadRef.resumeFromPreviousUpload(previousUploads[0]);
        }
        uploadRef.start();
      })
      .catch(() => {
        if (settled || !uploadRef) return;
        uploadRef.start();
      });
  });
}

/**
 * Resumable 1 MB binary chunked upload to the Express server.
 * - Zero 413 errors even for 50 MB / 100 MB / 250 MB files
 * - Resumes from exact received byte after network drops (never restarts from 0%)
 * - Automatically retries dropped chunks with backoff
 */
async function uploadFileChunkedToServer(params: {
  file: File;
  kind: DirectUploadKind;
  originalName: string;
  contentType: string;
  classLevel: '10' | '12';
  target: ChunkUploadTarget;
  onProgress: (bytesUploaded: number, bytesTotal: number, resuming: boolean) => void;
  signal?: AbortSignal;
}): Promise<DirectUploadResult> {
  const { file, kind, originalName, contentType, classLevel, target, onProgress, signal } = params;
  const fingerprint = `${kind}|${classLevel}|${target}|${originalName}|${file.size}|${file.lastModified}`;
  const totalSize = file.size;

  let uploadId = getSavedChunkSession(fingerprint);
  let receivedBytes = 0;
  let chunkSize = SERVER_CHUNK_SIZE;
  let resumed = false;

  // Step 1: Check existing unfinished session to resume from exact byte
  if (uploadId) {
    try {
      const status = await apiRequest<{
        uploadId: string;
        totalSize: number;
        receivedBytes: number;
        chunkSize: number;
      }>(`/api/admin/uploads/chunked/${encodeURIComponent(uploadId)}/status`, {
        method: 'GET',
        signal,
      });
      if (status.totalSize === totalSize) {
        receivedBytes = Math.max(0, Math.min(status.receivedBytes, totalSize));
        chunkSize = Math.max(256 * 1024, Math.min(1536 * 1024, status.chunkSize || SERVER_CHUNK_SIZE));
        resumed = receivedBytes > 0;
      } else {
        uploadId = null;
      }
    } catch {
      uploadId = null;
    }
  }

  // Step 2: Init (or server-side auto-resume by fingerprint)
  if (!uploadId) {
    const init = await apiRequest<ChunkInitResponse>('/api/admin/uploads/chunked/init', {
      method: 'POST',
      signal,
      body: JSON.stringify({
        kind,
        classLevel,
        target,
        fileName: originalName,
        mimeType: contentType,
        totalSize,
        chunkSize: SERVER_CHUNK_SIZE,
        fingerprint,
      }),
    });
    uploadId = init.uploadId;
    receivedBytes = Math.max(0, Math.min(init.receivedBytes || 0, totalSize));
    chunkSize = Math.max(256 * 1024, Math.min(1536 * 1024, init.chunkSize || SERVER_CHUNK_SIZE));
    resumed = Boolean(init.resumed && receivedBytes > 0);
    saveSavedChunkSession(fingerprint, uploadId);
  }

  onProgress(receivedBytes, totalSize, resumed);

  // Step 3: Stream remaining binary chunks sequentially with automatic retry & resume
  let offset = receivedBytes;
  while (offset < totalSize) {
    if (signal?.aborted) {
      throw new Error('Upload cancel kiya gaya.');
    }

    const end = Math.min(totalSize, offset + chunkSize);
    const chunkBlob = file.slice(offset, end);

    let chunkSent = false;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS_MS.length; attempt += 1) {
      if (signal?.aborted) {
        throw new Error('Upload cancel kiya gaya.');
      }
      try {
        const headers = new Headers({
          'Content-Type': 'application/octet-stream',
        });
        const token = getAuthToken();
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }

        const resp = await fetch(
          `/api/admin/uploads/chunked/${encodeURIComponent(uploadId)}/chunk?offset=${offset}`,
          {
            method: 'PUT',
            credentials: 'same-origin',
            headers,
            body: chunkBlob,
            signal,
          }
        );

        if (resp.status === 409) {
          const conflict = (await resp.json().catch(() => ({}))) as { receivedBytes?: number };
          if (typeof conflict.receivedBytes === 'number') {
            offset = Math.max(0, Math.min(conflict.receivedBytes, totalSize));
            onProgress(offset, totalSize, true);
            chunkSent = true;
            break;
          }
        }

        if (!resp.ok) {
          const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
          if (resp.status === 404 || resp.status === 401 || resp.status === 403 || resp.status === 400) {
            throw new Error(errJson?.error || `HTTP ${resp.status}`);
          }
          throw new Error(errJson?.error || `HTTP ${resp.status}`);
        }

        const data = (await resp.json().catch(() => ({}))) as { receivedBytes?: number };
        offset = typeof data.receivedBytes === 'number' ? Math.max(end, data.receivedBytes) : end;
        onProgress(Math.min(offset, totalSize), totalSize, false);
        chunkSent = true;
        break;
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || '').toLowerCase();
        if (
          signal?.aborted ||
          msg.includes('cancel') ||
          msg.includes('http 401') ||
          msg.includes('http 403') ||
          msg.includes('http 404')
        ) {
          break;
        }
        if (attempt < CHUNK_RETRY_DELAYS_MS.length) {
          onProgress(offset, totalSize, true);
          await sleepMs(CHUNK_RETRY_DELAYS_MS[attempt], signal);
        }
      }
    }

    if (!chunkSent) {
      throw lastErr instanceof Error ? lastErr : new Error('Network error during chunk upload');
    }
  }

  // Step 4: Finalize on server (verifies exact byte size, magic bytes, SHA-256)
  const done = await apiRequest<ChunkCompleteResponse>(
    `/api/admin/uploads/chunked/${encodeURIComponent(uploadId)}/complete`,
    {
      method: 'POST',
      signal,
    }
  );

  clearSavedChunkSession(fingerprint);

  return {
    publicUrl: done.publicUrl,
    objectPath: done.objectPath,
    bucket: 'Server',
    originalName: done.originalName,
    sizeBytes: done.sizeBytes,
    mimeType: done.mimeType,
    provider: 'server',
    filename: done.filename,
    fileHash: done.fileHash,
  };
}

/**
 * Resumable large-file upload helper (PDF & Photo — 5 MB, 20 MB, 50 MB, 100 MB+ up to 250 MB).
 * 1) Tries Direct Supabase TUS resumable chunked upload (6 MB chunks).
 * 2) If Supabase Storage is unavailable, hits a size/413/RLS limit, or fails for any non-abort reason,
 *    automatically falls back to the 1 MB Server Resumable Chunked Upload (zero 413, exact-byte resume).
 */
export async function uploadFileDirectToSupabase(params: {
  file: File;
  kind: DirectUploadKind;
  folder?: string;
  classLevel?: '10' | '12';
  target?: ChunkUploadTarget;
  onProgress?: (state: DirectUploadProgressState) => void;
  signal?: AbortSignal;
}): Promise<DirectUploadResult> {
  const { file, kind, folder = 'general', onProgress, signal } = params;
  const bucket = getBucketForKind(kind);
  const originalName = sanitizeClientFileName(file.name, kind);
  const contentType = guessContentType(file, kind);
  const inferred = getChunkUploadTarget(kind, folder);
  const classLevel = params.classLevel || inferred.classLevel;
  const target = params.target || inferred.target;

  let lastBytesUploaded = 0;
  let lastPercent = 0;
  let activeMode: 'supabase' | 'chunked' = 'supabase';
  let activeBucket: DirectUploadBucket | 'Server' = bucket;

  const emit = (patch: Partial<DirectUploadProgressState>) => {
    const uploaded = Math.max(0, Math.min(patch.bytesUploaded ?? lastBytesUploaded, file.size));
    const total = Math.max(patch.bytesTotal ?? file.size, file.size, 1);
    const percent =
      patch.percent !== undefined
        ? Math.max(0, Math.min(100, patch.percent))
        : Math.min(100, Math.round((uploaded / total) * 100));
    lastBytesUploaded = uploaded;
    lastPercent = percent;

    onProgress?.({
      status: patch.status ?? 'uploading',
      percent,
      bytesUploaded: uploaded,
      bytesTotal: total,
      bytesRemaining: Math.max(0, total - uploaded),
      fileName: originalName,
      bucket: patch.bucket ?? activeBucket,
      mode: patch.mode ?? activeMode,
      resuming: patch.resuming ?? false,
      error: patch.error,
    });
  };

  if (file.size <= 0) {
    const emptyErr = 'चयनित फ़ाइल खाली है (0 KB)। कृपया सही फ़ाइल चुनें।';
    emit({ status: 'error', percent: 0, bytesUploaded: 0, bytesTotal: 0, error: emptyErr });
    throw new Error(emptyErr);
  }

  emit({
    status: 'uploading',
    percent: 0,
    bytesUploaded: 0,
    bytesTotal: file.size,
    bucket,
    mode: 'supabase',
  });

  let supabaseFailedReason: unknown = null;

  // Attempt 1: Direct Supabase TUS resumable chunked upload
  try {
    const init = await apiRequest<DirectUploadInitResponse>('/api/admin/storage/direct-upload-init', {
      method: 'POST',
      signal,
      body: JSON.stringify({
        bucket,
        kind,
        folder,
        fileName: originalName,
        contentType,
      }),
    });

    const supabaseUrl = (init.supabaseUrl || '').replace(/\/+$/, '');
    const storageOrigin = (init.storageOrigin || getSafeStorageOrigin(supabaseUrl)).replace(/\/+$/, '');
    const objectPath = init.objectPath;
    const publicUrl =
      init.publicUrl ||
      `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodeStorageObjectPath(objectPath)}`;

    const handleProgress = (bytesUploaded: number, bytesTotal: number) => {
      const safeTotal = Math.max(bytesTotal, file.size, 1);
      const percent = Math.min(100, Math.round((bytesUploaded / safeTotal) * 100));
      emit({
        status: 'uploading',
        percent,
        bytesUploaded,
        bytesTotal: safeTotal,
        bucket,
        mode: 'supabase',
      });
    };

    const attempts: Array<{ endpoint: string; headers: Record<string, string> }> = [];
    if (init.useSigned && init.token) {
      attempts.push({
        endpoint: `${storageOrigin}/storage/v1/upload/resumable/sign`,
        headers: { 'x-signature': init.token },
      });
      if (supabaseUrl && supabaseUrl !== storageOrigin) {
        attempts.push({
          endpoint: `${supabaseUrl}/storage/v1/upload/resumable/sign`,
          headers: { 'x-signature': init.token },
        });
      }
    }

    const pubCfg = init.publishableKey
      ? { url: supabaseUrl, publishableKey: init.publishableKey }
      : await resolvePublicSupabaseConfig();

    if (pubCfg?.publishableKey) {
      const keyHeaders: Record<string, string> = {
        apikey: pubCfg.publishableKey,
      };
      if (pubCfg.publishableKey.split('.').length === 3) {
        keyHeaders.Authorization = `Bearer ${pubCfg.publishableKey}`;
      }
      attempts.push({
        endpoint: `${storageOrigin}/storage/v1/upload/resumable`,
        headers: keyHeaders,
      });
      if (supabaseUrl && supabaseUrl !== storageOrigin) {
        attempts.push({
          endpoint: `${supabaseUrl}/storage/v1/upload/resumable`,
          headers: keyHeaders,
        });
      }
    }

    for (const attempt of attempts) {
      if (signal?.aborted) throw new Error('Upload cancel kiya gaya.');
      try {
        await runTusAttempt({
          file,
          endpoint: attempt.endpoint,
          bucket,
          objectPath,
          contentType,
          headers: attempt.headers,
          onProgress: handleProgress,
          signal,
        });

        emit({
          status: 'success',
          percent: 100,
          bytesUploaded: file.size,
          bytesTotal: file.size,
          bucket,
          mode: 'supabase',
        });

        return {
          publicUrl,
          objectPath,
          bucket,
          originalName,
          sizeBytes: file.size,
          mimeType: contentType,
          provider: 'supabase',
        };
      } catch (err) {
        supabaseFailedReason = err;
        if (signal?.aborted) throw err;
      }
    }
  } catch (err) {
    supabaseFailedReason = err;
    if (signal?.aborted) {
      const cancelMsg = formatUploadErrorHindi(err, lastPercent);
      emit({ status: 'error', error: cancelMsg });
      throw new Error(cancelMsg);
    }
  }

  // Attempt 2: Automatic 1 MB Resumable Chunked Upload Fallback (ZERO 413 — 100 MB+ supported!)
  activeMode = 'chunked';
  activeBucket = 'Server';
  emit({
    status: 'uploading',
    percent: 0,
    bytesUploaded: 0,
    bytesTotal: file.size,
    bucket: 'Server',
    mode: 'chunked',
    resuming: false,
  });

  try {
    const result = await uploadFileChunkedToServer({
      file,
      kind,
      originalName,
      contentType,
      classLevel,
      target,
      signal,
      onProgress: (bytesUploaded, bytesTotal, resuming) => {
        const safeTotal = Math.max(bytesTotal, file.size, 1);
        const percent = Math.min(100, Math.round((bytesUploaded / safeTotal) * 100));
        emit({
          status: 'uploading',
          percent,
          bytesUploaded,
          bytesTotal: safeTotal,
          bucket: 'Server',
          mode: 'chunked',
          resuming,
        });
      },
    });

    emit({
      status: 'success',
      percent: 100,
      bytesUploaded: file.size,
      bytesTotal: file.size,
      bucket: 'Server',
      mode: 'chunked',
    });

    return result;
  } catch (fallbackErr) {
    const friendly = formatUploadErrorHindi(fallbackErr || supabaseFailedReason, lastPercent);
    // Keep lastPercent & lastBytesUploaded visible so Admin sees where upload paused!
    emit({
      status: 'error',
      percent: lastPercent,
      bytesUploaded: lastBytesUploaded,
      bytesTotal: file.size,
      bucket: 'Server',
      mode: 'chunked',
      resuming: false,
      error: friendly,
    });
    throw new Error(friendly);
  }
}
