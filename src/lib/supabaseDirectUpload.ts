import { apiRequest, getAuthToken } from './api.ts';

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
  saving?: boolean;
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

export const MAX_PDF_UPLOAD_BYTES = 200 * 1024 * 1024; // 200 MB max PDF limit
export const MAX_PDF_UPLOAD_ERROR = '200 MB se badi file nahi hogi';

// 5 MB raw binary chunk size for resumable server uploads (steps down to 2 MB -> 1 MB only if proxy returns 413)
const SERVER_CHUNK_SIZE = 5 * 1024 * 1024;
const SUPABASE_TUS_CHUNK_SIZE = 6 * 1024 * 1024; // Supabase official TUS chunk size (6 MB)
const CHUNK_SIZE_FALLBACKS = [5 * 1024 * 1024, 2 * 1024 * 1024, 1 * 1024 * 1024];
const CHUNK_RETRY_DELAYS_MS = [1000, 2500, 5000, 8000, 12000];
const CHUNK_SESSION_PREFIX = 'topper_chunk_upload_';
const TUS_SESSION_PREFIX = 'topper_tus_upload_';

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
    return 'फ़ाइल काफी बड़ी है। 5 MB टुकड़ा (chunk) अपलोड के लिए कृपया Retry दबाएं — 200 MB तक की फ़ाइल सुरक्षित अपलोड होगी।';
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

function saveSavedTusSession(fingerprint: string, uploadUrl: string): void {
  try {
    window.localStorage.setItem(`${TUS_SESSION_PREFIX}${fingerprint}`, uploadUrl);
  } catch {
    // ignore storage errors
  }
}

function getSavedTusSession(fingerprint: string): string | null {
  try {
    return window.localStorage.getItem(`${TUS_SESSION_PREFIX}${fingerprint}`);
  } catch {
    return null;
  }
}

function clearSavedTusSession(fingerprint: string): void {
  try {
    window.localStorage.removeItem(`${TUS_SESSION_PREFIX}${fingerprint}`);
  } catch {
    // ignore storage errors
  }
}

function toBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Lightweight native-fetch TUS resumable upload directly to Supabase Storage (6 MB chunks).
 * - Checks Upload-Length on the empty POST init so Free Tier (50 MB cap) returns 413 in <0.5s instead of at 98%.
 * - Saves the TUS upload URL in localStorage so dropped connections resume from exact Upload-Offset.
 */
export async function uploadPdfToSupabaseTus(params: {
  file: File;
  bucket: DirectUploadBucket;
  objectPath: string;
  supabaseUrl: string;
  authKey: string;
  contentType?: string;
  onProgress: (bytesUploaded: number, bytesTotal: number, resuming: boolean) => void;
  onSaving?: () => void;
  signal?: AbortSignal;
}): Promise<void> {
  const {
    file,
    bucket,
    objectPath,
    supabaseUrl,
    authKey,
    contentType = 'application/pdf',
    onProgress,
    onSaving,
    signal,
  } = params;

  const storageOrigin = getSafeStorageOrigin(supabaseUrl);
  const tusEndpoint = `${storageOrigin}/storage/v1/upload/resumable`;
  const fingerprint = `tus|${bucket}|${file.name}|${file.size}|${file.lastModified}`;
  const totalSize = file.size;

  const baseHeaders: Record<string, string> = {
    apikey: authKey,
    Authorization: `Bearer ${authKey}`,
    'Tus-Resumable': '1.0.0',
  };

  let uploadUrl = getSavedTusSession(fingerprint);
  let offset = 0;
  let resumed = false;

  // Try resuming an existing TUS upload session
  if (uploadUrl) {
    try {
      const headResp = await fetch(uploadUrl, {
        method: 'HEAD',
        headers: baseHeaders,
        signal,
      });
      if (headResp.ok) {
        const serverOffset = Number(headResp.headers.get('Upload-Offset') || '0');
        const serverLength = Number(headResp.headers.get('Upload-Length') || String(totalSize));
        if (serverLength === totalSize && Number.isFinite(serverOffset) && serverOffset >= 0) {
          offset = Math.min(serverOffset, totalSize);
          resumed = offset > 0;
        } else {
          uploadUrl = null;
          clearSavedTusSession(fingerprint);
        }
      } else {
        uploadUrl = null;
        clearSavedTusSession(fingerprint);
      }
    } catch {
      uploadUrl = null;
      clearSavedTusSession(fingerprint);
    }
  }

  // Create a fresh TUS upload session (validates Upload-Length upfront!)
  if (!uploadUrl) {
    const metadata = [
      `bucketName ${toBase64Utf8(bucket)}`,
      `objectName ${toBase64Utf8(objectPath)}`,
      `contentType ${toBase64Utf8(contentType)}`,
      `cacheControl ${toBase64Utf8('3600')}`,
    ].join(',');

    const createResp = await fetch(tusEndpoint, {
      method: 'POST',
      headers: {
        ...baseHeaders,
        'Upload-Length': String(totalSize),
        'Upload-Metadata': metadata,
        'x-upsert': 'false',
      },
      signal,
    });

    if (!createResp.ok) {
      const errBody = await createResp.text().catch(() => '');
      throw new Error(`Supabase TUS init HTTP ${createResp.status}: ${errBody.slice(0, 160)}`);
    }

    const loc = createResp.headers.get('Location') || createResp.headers.get('location') || '';
    if (!loc) {
      throw new Error('Supabase TUS init missing Location header');
    }
    uploadUrl = loc.startsWith('http') ? loc : new URL(loc, storageOrigin).toString();
    offset = 0;
    saveSavedTusSession(fingerprint, uploadUrl);
  }

  onProgress(offset, totalSize, resumed);

  // Send 6 MB chunks sequentially with automatic retry & resume from exact Upload-Offset
  while (offset < totalSize) {
    if (signal?.aborted) {
      throw new Error('Upload cancel kiya gaya.');
    }

    const end = Math.min(totalSize, offset + SUPABASE_TUS_CHUNK_SIZE);
    const chunkBlob = file.slice(offset, end);
    let sent = false;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt <= 3; attempt += 1) {
      if (signal?.aborted) {
        throw new Error('Upload cancel kiya gaya.');
      }
      try {
        const patchResp = await fetch(uploadUrl, {
          method: 'PATCH',
          headers: {
            ...baseHeaders,
            'Content-Type': 'application/offset+octet-stream',
            'Upload-Offset': String(offset),
          },
          body: chunkBlob,
          signal,
        });

        if (patchResp.status === 409) {
          // Resync offset from server
          const headResp = await fetch(uploadUrl, { method: 'HEAD', headers: baseHeaders, signal });
          if (headResp.ok) {
            const next = Number(headResp.headers.get('Upload-Offset') || String(offset));
            if (Number.isFinite(next) && next >= 0) {
              offset = Math.min(next, totalSize);
              onProgress(offset, totalSize, true);
              sent = true;
              break;
            }
          }
        }

        if (!patchResp.ok) {
          const errBody = await patchResp.text().catch(() => '');
          throw new Error(`Supabase TUS chunk HTTP ${patchResp.status}: ${errBody.slice(0, 140)}`);
        }

        const nextOffsetHeader = Number(patchResp.headers.get('Upload-Offset') || String(end));
        offset = Number.isFinite(nextOffsetHeader) ? Math.max(end, nextOffsetHeader) : end;
        onProgress(Math.min(offset, totalSize), totalSize, false);
        sent = true;
        break;
      } catch (err: any) {
        lastErr = err;
        const msg = String(err?.message || '').toLowerCase();
        if (
          signal?.aborted ||
          msg.includes('cancel') ||
          msg.includes('http 413') ||
          msg.includes('http 401') ||
          msg.includes('http 403') ||
          msg.includes('http 404')
        ) {
          break;
        }
        if (attempt < 3) {
          onProgress(offset, totalSize, true);
          await sleepMs(CHUNK_RETRY_DELAYS_MS[attempt] || 3000, signal);
        }
      }
    }

    if (!sent) {
      throw lastErr instanceof Error ? lastErr : new Error('Supabase TUS upload failed');
    }
  }

  onSaving?.();
  clearSavedTusSession(fingerprint);
}

/**
 * Resumable 5 MB binary chunked upload to the Express server.
 * - Steps down automatically (5 MB -> 2 MB -> 1 MB) if an intermediate proxy returns HTTP 413.
 * - Resumes from exact received byte after network drops (never restarts from 0%).
 * - Automatically retries dropped chunks with backoff.
 */
export async function uploadFileChunkedToServer(params: {
  file: File;
  kind: DirectUploadKind;
  originalName: string;
  contentType: string;
  classLevel: '10' | '12';
  target: ChunkUploadTarget;
  onProgress: (bytesUploaded: number, bytesTotal: number, resuming: boolean) => void;
  onSaving?: () => void;
  signal?: AbortSignal;
}): Promise<DirectUploadResult> {
  const { file, kind, originalName, contentType, classLevel, target, onProgress, onSaving, signal } = params;
  if (kind === 'pdf' && file.size > MAX_PDF_UPLOAD_BYTES) {
    throw new Error(MAX_PDF_UPLOAD_ERROR);
  }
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
        chunkSize = Math.max(256 * 1024, Math.min(6 * 1024 * 1024, status.chunkSize || SERVER_CHUNK_SIZE));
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
    chunkSize = Math.max(256 * 1024, Math.min(6 * 1024 * 1024, init.chunkSize || SERVER_CHUNK_SIZE));
    resumed = Boolean(init.resumed && receivedBytes > 0);
    saveSavedChunkSession(fingerprint, uploadId);
  }

  onProgress(receivedBytes, totalSize, resumed);

  // Step 3: Stream remaining binary chunks sequentially with automatic retry, 413 step-down & exact-byte resume
  let offset = receivedBytes;
  while (offset < totalSize) {
    if (signal?.aborted) {
      throw new Error('Upload cancel kiya gaya.');
    }

    let chunkSent = false;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt <= CHUNK_RETRY_DELAYS_MS.length; attempt += 1) {
      if (signal?.aborted) {
        throw new Error('Upload cancel kiya gaya.');
      }

      const end = Math.min(totalSize, offset + chunkSize);
      const chunkBlob = file.slice(offset, end);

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

        if (resp.status === 413) {
          // Proxy body limit hit — step down chunk size seamlessly at the EXACT same offset!
          const smaller = CHUNK_SIZE_FALLBACKS.find((sz) => sz < chunkSize);
          if (smaller) {
            chunkSize = smaller;
            onProgress(offset, totalSize, true);
            continue;
          }
        }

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
  onSaving?.();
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
function uploadBlobToSupabaseDirectXhr(params: {
  init: DirectUploadInitResponse;
  file: File;
  contentType: string;
  onProgress: (bytesUploaded: number, bytesTotal: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { init, file, contentType, onProgress, signal } = params;
  const encodedPath = encodeStorageObjectPath(init.objectPath);
  const baseOrigin = (init.supabaseUrl || '').replace(/\/+$/, '');
  const useSigned = Boolean(init.useSigned && init.token);
  const endpoint = useSigned
    ? `${baseOrigin}/storage/v1/object/upload/sign/${encodeURIComponent(init.bucket)}/${encodedPath}?token=${encodeURIComponent(init.token!)}`
    : `${baseOrigin}/storage/v1/object/${encodeURIComponent(init.bucket)}/${encodedPath}`;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Upload cancel kiya gaya.'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open(useSigned ? 'PUT' : 'POST', endpoint, true);
    if (!useSigned && init.publishableKey) {
      xhr.setRequestHeader('apikey', init.publishableKey);
      xhr.setRequestHeader('Authorization', `Bearer ${init.publishableKey}`);
    }
    xhr.setRequestHeader('Content-Type', contentType || init.contentType || 'application/pdf');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.timeout = 120000;

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      reject(new Error('Upload cancel kiya gaya.'));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(ev.loaded, ev.total);
      }
    };
    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(file.size, file.size);
        resolve();
      } else {
        reject(new Error(`Supabase upload HTTP ${xhr.status}: ${(xhr.responseText || '').slice(0, 160)}`));
      }
    };
    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Network error during Supabase upload'));
    };
    xhr.ontimeout = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Supabase upload timeout'));
    };
    xhr.send(file);
  });
}

async function verifyPublicStorageUrlAccessible(publicUrl: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const resp = await fetch(publicUrl, {
      method: 'HEAD',
      cache: 'no-store',
      signal,
    });
    if (resp.ok) return true;
    if (resp.status === 405) {
      const getResp = await fetch(publicUrl, {
        method: 'GET',
        headers: { Range: 'bytes=0-15' },
        cache: 'no-store',
        signal,
      });
      return getResp.ok || getResp.status === 206;
    }
    return false;
  } catch {
    return false;
  }
}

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
      saving: patch.saving ?? false,
      error: patch.error,
    });
  };

  if (file.size <= 0) {
    const emptyErr = 'चयनित फ़ाइल खाली है (0 KB)। कृपया सही फ़ाइल चुनें।';
    emit({ status: 'error', percent: 0, bytesUploaded: 0, bytesTotal: 0, error: emptyErr });
    throw new Error(emptyErr);
  }

  if (kind === 'pdf' && file.size > MAX_PDF_UPLOAD_BYTES) {
    emit({
      status: 'error',
      percent: 0,
      bytesUploaded: 0,
      bytesTotal: file.size,
      error: MAX_PDF_UPLOAD_ERROR,
    });
    throw new Error(MAX_PDF_UPLOAD_ERROR);
  }

  // 1) Try Supabase Storage first (fast direct POST for <= 5 MB, or 6 MB resumable TUS for > 5 MB).
  //    On Free Tier (50 MB cap), TUS POST init fails fast with HTTP 413 in <0.5s instead of hanging at 98%.
  let supabaseFailedReason: unknown = null;
  activeMode = 'supabase';
  activeBucket = bucket;
  emit({
    status: 'uploading',
    percent: 0,
    bytesUploaded: 0,
    bytesTotal: file.size,
    bucket,
    mode: 'supabase',
    resuming: false,
    saving: false,
  });

  try {
    const init = await apiRequest<DirectUploadInitResponse>('/api/admin/storage/direct-upload-init', {
      method: 'POST',
      signal,
      body: JSON.stringify({
        kind,
        bucket,
        folder,
        fileName: originalName,
        contentType,
      }),
    });

    if (kind === 'pdf' && file.size > 5 * 1024 * 1024 && init.publishableKey) {
      await uploadPdfToSupabaseTus({
        file,
        bucket,
        objectPath: init.objectPath,
        supabaseUrl: init.supabaseUrl,
        authKey: init.publishableKey,
        contentType,
        signal,
        onProgress: (loaded, total, resuming) => {
          const safeTotal = Math.max(total, file.size, 1);
          const percent = Math.min(98, Math.round((loaded / safeTotal) * 98));
          emit({
            status: 'uploading',
            percent,
            bytesUploaded: Math.min(loaded, file.size),
            bytesTotal: file.size,
            bucket,
            mode: 'supabase',
            resuming,
            saving: false,
          });
        },
        onSaving: () => {
          emit({
            status: 'uploading',
            percent: 99,
            bytesUploaded: file.size,
            bytesTotal: file.size,
            bucket,
            mode: 'supabase',
            resuming: false,
            saving: true,
          });
        },
      });
    } else {
      await uploadBlobToSupabaseDirectXhr({
        init,
        file,
        contentType,
        signal,
        onProgress: (loaded, total) => {
          const safeTotal = Math.max(total, file.size, 1);
          const percent = Math.min(98, Math.round((loaded / safeTotal) * 98));
          emit({
            status: 'uploading',
            percent,
            bytesUploaded: Math.min(loaded, file.size),
            bytesTotal: file.size,
            bucket,
            mode: 'supabase',
            resuming: false,
            saving: percent >= 98,
          });
        },
      });
    }

    if (!init.publicUrl || !init.publicUrl.startsWith('https://')) {
      throw new Error('Upload Fail - Dobara Try Karo');
    }
    emit({
      status: 'success',
      percent: 100,
      bytesUploaded: file.size,
      bytesTotal: file.size,
      bucket,
      mode: 'supabase',
      saving: false,
    });
    return {
      publicUrl: init.publicUrl,
      objectPath: init.objectPath,
      bucket,
      originalName,
      sizeBytes: file.size,
      mimeType: contentType,
      provider: 'supabase',
    };
  } catch (supaErr: any) {
    if (signal?.aborted || String(supaErr?.message || '').toLowerCase().includes('cancel')) {
      const friendly = 'Upload Fail - Dobara Try Karo';
      emit({ status: 'error', percent: lastPercent, bytesUploaded: lastBytesUploaded, bytesTotal: file.size, error: friendly });
      throw new Error(friendly);
    }
    supabaseFailedReason = supaErr;
  }

  // 2) Seamless fallback to 5 MB Resumable Chunked Server Upload (supports up to 200 MB reliably!)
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
    saving: false,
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
        const percent = Math.min(98, Math.round((bytesUploaded / safeTotal) * 98));
        emit({
          status: 'uploading',
          percent,
          bytesUploaded,
          bytesTotal: safeTotal,
          bucket: 'Server',
          mode: 'chunked',
          resuming,
          saving: false,
        });
      },
      onSaving: () => {
        emit({
          status: 'uploading',
          percent: 99,
          bytesUploaded: file.size,
          bytesTotal: file.size,
          bucket: 'Server',
          mode: 'chunked',
          resuming: false,
          saving: true,
        });
      },
    });

    if (!result.publicUrl || (!result.publicUrl.startsWith('/api/') && !result.publicUrl.startsWith('/assets/') && !result.publicUrl.startsWith('https://'))) {
      throw new Error('Upload Fail - Dobara Try Karo');
    }

    emit({
      status: 'success',
      percent: 100,
      bytesUploaded: file.size,
      bytesTotal: file.size,
      bucket: 'Server',
      mode: 'chunked',
      saving: false,
    });

    return result;
  } catch (fallbackErr) {
    const rawMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr || '');
    if (rawMsg === MAX_PDF_UPLOAD_ERROR) {
      emit({
        status: 'error',
        percent: 0,
        bytesUploaded: 0,
        bytesTotal: file.size,
        bucket: 'Server',
        mode: 'chunked',
        resuming: false,
        saving: false,
        error: MAX_PDF_UPLOAD_ERROR,
      });
      throw new Error(MAX_PDF_UPLOAD_ERROR);
    }
    const detail = formatUploadErrorHindi(fallbackErr || supabaseFailedReason, lastPercent);
    const friendly = detail.includes('Upload Fail')
      ? detail
      : `Upload Fail - Dobara Try Karo (${detail})`;
    emit({
      status: 'error',
      percent: lastPercent,
      bytesUploaded: lastBytesUploaded,
      bytesTotal: file.size,
      bucket: 'Server',
      mode: 'chunked',
      resuming: false,
      saving: false,
      error: friendly,
    });
    throw new Error(friendly);
  }
}
