import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { FIREBASE_PROJECT_ID, FIREBASE_STORAGE_BUCKET, storage } from '../firebase.ts';
import { getAuthToken } from './api.ts';
import type { CmsPdfContentType, SubjectId } from '../types.ts';

export const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_QR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface FirebaseStorageStatus {
  checked: boolean;
  enabled: boolean;
  bucket: string;
  projectId: string;
  httpStatus?: number;
  detail?: string;
  reason?: 'ok' | 'bucket_not_found' | 'missing_bucket' | 'network_error';
}

export async function checkFirebaseStorageAvailability(): Promise<FirebaseStorageStatus> {
  const bucket = FIREBASE_STORAGE_BUCKET;
  const projectId = FIREBASE_PROJECT_ID;
  if (!bucket) {
    return {
      checked: true,
      enabled: false,
      bucket: '',
      projectId,
      detail: 'VITE_FIREBASE_STORAGE_BUCKET / storageBucket missing in Firebase config.',
      reason: 'missing_bucket',
    };
  }
  try {
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
      { method: 'GET' }
    );
    // 200 (public list), 401/403 (bucket exists and rules protected) => Storage IS provisioned & enabled
    // 404 => Storage bucket has NOT been created/enabled in Firebase Console yet
    if (res.status === 404) {
      return {
        checked: true,
        enabled: false,
        bucket,
        projectId,
        httpStatus: 404,
        detail: `HTTP 404 Not Found: Storage bucket "${bucket}" is not created/enabled in Firebase Console yet.`,
        reason: 'bucket_not_found',
      };
    }
    return {
      checked: true,
      enabled: true,
      bucket,
      projectId,
      httpStatus: res.status,
      detail: `HTTP ${res.status}: Storage bucket "${bucket}" responded and is active.`,
      reason: 'ok',
    };
  } catch (err: any) {
    return {
      checked: true,
      enabled: false,
      bucket,
      projectId,
      detail: err?.message || 'Network error while reaching firebasestorage.googleapis.com.',
      reason: 'network_error',
    };
  }
}

const ANDROID_TOLERATED_PDF_MIMES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/acrobat',
  'applications/vnd.pdf',
  'text/pdf',
  'application/octet-stream',
  'binary/octet-stream',
]);

export async function validatePdfFileClient(
  file: File
): Promise<{ valid: boolean; errorHi?: string; errorEn?: string }> {
  if (!file) {
    return {
      valid: false,
      errorHi: 'कृपया एक मान्य PDF फ़ाइल चुनें।',
      errorEn: 'Please select a valid PDF file.',
    };
  }
  const lowerName = (file.name || '').toLowerCase();
  const normalizedMime = (file.type || '').toLowerCase().split(';')[0].trim();
  const hasPdfExtension = lowerName.endsWith('.pdf');
  const hasStrictPdfMime = normalizedMime === 'application/pdf' || normalizedMime === 'application/x-pdf';

  // Android ContentProviders sometimes omit file extension when MIME is application/pdf,
  // or send application/octet-stream for genuine .pdf files. Always verify %PDF- header below.
  if (!hasPdfExtension && !hasStrictPdfMime) {
    return {
      valid: false,
      errorHi: 'केवल .pdf फ़ॉर्मेट वाली फ़ाइलें स्वीकार की जाती हैं।',
      errorEn: 'Only .pdf files are accepted.',
    };
  }
  if (normalizedMime && !ANDROID_TOLERATED_PDF_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      errorHi: `अमान्य फ़ाइल प्रकार (${file.type})। केवल PDF अपलोड करें।`,
      errorEn: `Invalid file MIME type (${file.type}). Upload PDF only.`,
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      errorHi: 'चयनित PDF फ़ाइल खाली है (0 KB)।',
      errorEn: 'Selected PDF file is empty (0 KB).',
    };
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      valid: false,
      errorHi: `फ़ाइल का आकार (${mb} MB) अधिकतम सीमा 25 MB से अधिक है।`,
      errorEn: `File size (${mb} MB) exceeds the maximum 25 MB limit.`,
    };
  }

  // Verify genuine %PDF- header magic bytes
  try {
    const headerBuf = await file.slice(0, 5).arrayBuffer();
    const headerStr = new TextDecoder('ascii').decode(headerBuf);
    if (headerStr !== '%PDF-') {
      return {
        valid: false,
        errorHi: 'यह एक वैध PDF फ़ाइल नहीं है (%PDF- हेडर सत्यापन विफल)।',
        errorEn: 'This file is not a valid PDF document (%PDF- signature check failed).',
      };
    }
  } catch {
    return {
      valid: false,
      errorHi: 'PDF फ़ाइल पढ़ने में त्रुटि हुई। कृपया दूसरी फ़ाइल चुनें।',
      errorEn: 'Could not read the selected PDF file. Please choose another file.',
    };
  }

  return { valid: true };
}

export async function computeFileSha256(file: File): Promise<string> {
  if (!window.crypto?.subtle) {
    return `${file.name.toLowerCase()}_${file.size}_${file.lastModified}`;
  }
  const buffer = await file.arrayBuffer();
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function sanitizeStorageFileName(originalName: string): string {
  const base = originalName
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  return `${unique}_${base || 'document'}.pdf`;
}

export async function uploadPdfToFirebaseStorage(params: {
  file: File;
  subject: SubjectId;
  contentType: CmsPdfContentType;
  isPremium: boolean;
  onProgress: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  const tier = params.isPremium ? 'premium' : 'free';
  const safeName = sanitizeStorageFileName(params.file.name);
  const storagePath = `pdfs/${tier}/${params.contentType}/${params.subject}/${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: 'application/pdf',
      customMetadata: {
        subject: params.subject,
        contentType: params.contentType,
        isPremium: params.isPremium ? 'true' : 'false',
        originalName: params.file.name.slice(0, 180),
      },
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          params.onProgress(Math.max(1, Math.min(99, pct)));
        }
      },
      (err) => {
        reject(err);
      },
      async () => {
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          params.onProgress(100);
          resolve({ storagePath, downloadUrl });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function deletePdfFromFirebaseStorage(storagePath: string): Promise<void> {
  if (!storagePath || !storagePath.startsWith('pdfs/')) return;
  const storageRef = ref(storage, storagePath);
  await deleteObject(storageRef);
}

export async function testFirebaseStorageUpload(): Promise<{
  ok: boolean;
  bucket: string;
  httpStatus?: number;
  errorCode?: string;
  message: string;
}> {
  const status = await checkFirebaseStorageAvailability();
  if (!status.enabled) {
    return {
      ok: false,
      bucket: status.bucket,
      httpStatus: status.httpStatus,
      errorCode: status.reason === 'bucket_not_found' ? 'storage/bucket-not-found' : status.reason,
      message:
        status.detail ||
        `Firebase Storage bucket "${status.bucket}" returned HTTP ${status.httpStatus || 'error'}.`,
    };
  }

  // Bucket exists — attempt a tiny real SDK PDF upload & cleanup to verify storage.rules & Admin auth
  const probePath = `pdfs/free/notes/hindi/__admin_probe_${Date.now()}.pdf`;
  const probeRef = ref(storage, probePath);
  const tinyPdf = new Blob(['%PDF-1.4\n%%EOF\n'], { type: 'application/pdf' });
  try {
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(probeRef, tinyPdf, { contentType: 'application/pdf' });
      task.on(
        'state_changed',
        undefined,
        (err) => reject(err),
        () => resolve()
      );
    });
    const url = await getDownloadURL(probeRef);
    await deleteObject(probeRef).catch(() => {});
    return {
      ok: true,
      bucket: status.bucket,
      httpStatus: 200,
      message: `Firebase Storage live upload & delete succeeded (${url.slice(0, 64)}...).`,
    };
  } catch (err: any) {
    return {
      ok: false,
      bucket: status.bucket,
      httpStatus: status.httpStatus,
      errorCode: err?.code || 'storage/unknown',
      message: `${err?.code ? `${err.code}: ` : ''}${err?.message || 'Firebase Storage SDK upload failed.'}`,
    };
  }
}

export function uploadFormDataWithProgress<T = any>(params: {
  url: string;
  method?: 'POST' | 'PUT';
  formData: FormData;
  onProgress: (percent: number) => void;
}): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(params.method || 'POST', params.url, true);
    xhr.withCredentials = true;

    const token = getAuthToken();
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.round((event.loaded / event.total) * 100);
        params.onProgress(Math.max(1, Math.min(99, pct)));
      }
    };

    xhr.onload = () => {
      let data: any = {};
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress(100);
        resolve(data as T);
      } else {
        const err = new Error(data?.error || `Upload failed (${xhr.status})`) as Error & {
          status?: number;
          code?: string;
          duplicate?: any;
        };
        err.status = xhr.status;
        err.code = data?.code;
        err.duplicate = data?.duplicate;
        reject(err);
      }
    };

    xhr.onerror = () => {
      reject(new Error('नेटवर्क त्रुटि: PDF अपलोड पूरा नहीं हो सका।'));
    };

    xhr.send(params.formData);
  });
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function validateQrImageFileClient(file: File): Promise<{
  valid: boolean;
  normalizedMime?: 'image/jpeg' | 'image/png' | 'image/webp';
  normalizedExt?: 'jpg' | 'png' | 'webp';
  errorHi?: string;
  errorEn?: string;
}> {
  if (!file) {
    return {
      valid: false,
      errorHi: 'कृपया एक PhonePe QR कोड इमेज चुनें।',
      errorEn: 'Please select a PhonePe QR code image.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      errorHi: 'चयनित QR इमेज फ़ाइल खाली है (0 KB)।',
      errorEn: 'Selected QR image file is empty (0 KB).',
    };
  }
  if (file.size > MAX_QR_SIZE_BYTES) {
    return {
      valid: false,
      errorHi: `QR इमेज (${formatFileSize(file.size)}) अधिकतम 5 MB से कम होनी चाहिए।`,
      errorEn: `QR image (${formatFileSize(file.size)}) must be smaller than 5 MB.`,
    };
  }

  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isPng =
      header.length >= 8 &&
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a;
    const isWebp =
      header.length >= 12 &&
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50;

    if (isPng) return { valid: true, normalizedMime: 'image/png', normalizedExt: 'png' };
    if (isJpeg) return { valid: true, normalizedMime: 'image/jpeg', normalizedExt: 'jpg' };
    if (isWebp) return { valid: true, normalizedMime: 'image/webp', normalizedExt: 'webp' };

    return {
      valid: false,
      errorHi: 'केवल असली JPG, JPEG, PNG या WEBP इमेज फ़ाइलें ही अपलोड की जा सकती हैं।',
      errorEn: 'Only valid JPG, JPEG, PNG, or WEBP image files are allowed.',
    };
  } catch {
    return {
      valid: false,
      errorHi: 'चयनित इमेज फ़ाइल पढ़ी नहीं जा सकी। कृपया दूसरी फ़ोटो चुनें।',
      errorEn: 'Could not read the selected image file. Please select another image.',
    };
  }
}

export async function uploadQrToFirebaseStorage(params: {
  file: File;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: 'jpg' | 'png' | 'webp';
  onProgress?: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  const baseName = (params.file.name || 'phonepe_qr')
    .replace(/\.(jpg|jpeg|png|webp)$/i, '')
    .replace(/[^a-zA-Z0-9._\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${baseName || 'phonepe_qr'}.${params.ext}`;
  const storagePath = `payment-qr/${safeName}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, params.file, {
      contentType: params.contentType,
      customMetadata: {
        purpose: 'phonepe_qr',
        originalName: (params.file.name || safeName).slice(0, 160),
      },
    });

    const timeoutId = window.setTimeout(() => {
      try {
        task.cancel();
      } catch {
        // ignore cancel error
      }
      reject(new Error('Firebase Storage QR upload timed out.'));
    }, 15000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0 && params.onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          params.onProgress(Math.max(5, Math.min(95, pct)));
        }
      },
      (err) => {
        window.clearTimeout(timeoutId);
        reject(err);
      },
      async () => {
        window.clearTimeout(timeoutId);
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          params.onProgress?.(100);
          resolve({ storagePath, downloadUrl });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function deleteQrFromFirebaseStorage(qrUrl: string | null | undefined): Promise<void> {
  if (!qrUrl || !qrUrl.startsWith('https://firebasestorage.googleapis.com/')) return;
  try {
    const parsed = new URL(qrUrl);
    const marker = '/o/';
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return;
    const objectPath = decodeURIComponent(parsed.pathname.slice(idx + marker.length));
    if (!objectPath.startsWith('payment-qr/')) return;
    await deleteObject(ref(storage, objectPath));
  } catch {
    // ignore cleanup failure if rules/file already removed
  }
}
