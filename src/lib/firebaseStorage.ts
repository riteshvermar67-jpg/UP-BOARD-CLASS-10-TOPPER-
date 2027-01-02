import { deleteObject, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { FIREBASE_PROJECT_ID, FIREBASE_STORAGE_BUCKET, storage } from '../firebase.ts';
import { getAuthToken } from './api.ts';
import type { CmsPdfContentType, SubjectId } from '../types.ts';

export const MAX_PDF_SIZE_BYTES = 200 * 1024 * 1024; // 200 MB
export const MAX_QR_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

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
  return {
    checked: true,
    enabled: false,
    bucket: '',
    projectId: FIREBASE_PROJECT_ID,
    detail: 'App Server Storage सक्रिय है — सभी PDF यहीं सुरक्षित सेव होंगी।',
    reason: 'ok',
  };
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
    return {
      valid: false,
      errorHi: '200 MB se badi file nahi hogi',
      errorEn: '200 MB se badi file nahi hogi',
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
  // Avoid allocating 200 MB in mobile browser RAM; server computes streaming SHA-256 on finalize.
  if (!window.crypto?.subtle || file.size > 25 * 1024 * 1024) {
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

export async function uploadPdfToFirebaseStorage(_params: {
  file: File;
  subject: SubjectId;
  contentType: CmsPdfContentType;
  isPremium: boolean;
  onProgress: (percent: number) => void;
}): Promise<{ storagePath: string; downloadUrl: string }> {
  throw new Error('Upload Fail - Dobara Koshish Karo (App Server Storage upyog karein)');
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
  return {
    ok: false,
    bucket: '',
    message: 'App Server Storage सक्रिय है — Firebase Storage की आवश्यकता नहीं है।',
  };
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
