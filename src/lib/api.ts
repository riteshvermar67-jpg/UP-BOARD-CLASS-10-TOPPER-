import type { Language } from '../types.ts';

let authTokenInMemory: string | null = null;
let manualAuthInProgress = false;

export function setAuthToken(token: string | null) {
  authTokenInMemory = token;
}

export function getAuthToken(): string | null {
  return authTokenInMemory;
}

export function setManualAuthInProgress(active: boolean) {
  manualAuthInProgress = active;
}

export function isManualAuthInProgress(): boolean {
  return manualAuthInProgress;
}

export async function apiRequest<T = any>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (authTokenInMemory) {
    headers.set('Authorization', `Bearer ${authTokenInMemory}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      code?: string;
    };
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data as T;
}

export function buildPdfUrl(filename: string, mode: 'view' | 'download'): string {
  const params = new URLSearchParams({ mode });
  return `/api/pdfs/${encodeURIComponent(filename)}?${params.toString()}`;
}

export function getSafeFirebaseStoragePdfUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'firebasestorage.googleapis.com' || parsed.hostname === 'storage.googleapis.com')
    ) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

export async function fetchPdfBlob(filename: string, mode: 'view' | 'download' = 'view'): Promise<Blob> {
  const headers = new Headers();
  if (authTokenInMemory) {
    headers.set('Authorization', `Bearer ${authTokenInMemory}`);
  }
  const res = await fetch(buildPdfUrl(filename, mode), {
    credentials: 'same-origin',
    headers,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data?.error || `PDF load failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  const blob = await res.blob();
  if (blob.size < 5) {
    throw new Error('PDF फ़ाइल रिक्त या क्षतिग्रस्त है (Empty PDF response)।');
  }
  const magic = await blob.slice(0, 5).text().catch(() => '');
  if (magic !== '%PDF-') {
    throw new Error('अमान्य PDF फ़ाइल डेटा मिला (%PDF- हेडर अनुपस्थित)।');
  }
  return blob;
}

export async function downloadPdfSecure(params: {
  filename?: string | null;
  externalUrl?: string | null;
  downloadName?: string;
}): Promise<void> {
  const safeExternal = getSafeFirebaseStoragePdfUrl(params.externalUrl);
  if (safeExternal) {
    const anchor = document.createElement('a');
    anchor.href = safeExternal;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    if (params.downloadName) anchor.download = params.downloadName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return;
  }
  if (!params.filename) {
    throw new Error('PDF फ़ाइल उपलब्ध नहीं है।');
  }
  const blob = await fetchPdfBlob(params.filename, 'download');
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = params.downloadName || params.filename || 'UP_Board_Class_10_Topper.pdf';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
  }
}

export async function fetchDoubtImageBlob(imageUrl: string): Promise<Blob> {
  const headers = new Headers();
  if (authTokenInMemory) {
    headers.set('Authorization', `Bearer ${authTokenInMemory}`);
  }
  const res = await fetch(imageUrl, {
    credentials: 'same-origin',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Doubt image load failed (${res.status})`);
  }
  return res.blob();
}

export function t(lang: Language, hi: string, en: string): string {
  return lang === 'hi' ? hi : en || hi;
}
