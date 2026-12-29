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

const API_TIMEOUT_MS = 20000;
const BLOB_TIMEOUT_MS = 30000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const externalSignal = options.signal;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (err: any) {
    if (timedOut) {
      const timeoutErr = new Error(
        'नेटवर्क बहुत धीमा है — कृपया दोबारा कोशिश करें। (Network is slow — please try again.)'
      ) as Error & { code?: string };
      timeoutErr.code = 'REQUEST_TIMEOUT';
      throw timeoutErr;
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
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

  const res = await fetchWithTimeout(
    url,
    {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers,
    },
    API_TIMEOUT_MS
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const fallbackError =
      res.status === 413
        ? 'फ़ाइल का आकार सीमा से बड़ा है — कृपया स्वचालित chunk upload से Retry करें (100 MB+ तक की फ़ाइल भी सुरक्षित अपलोड होगी)।'
        : `Request failed (${res.status})`;
    const err = new Error(data?.error || fallbackError) as Error & {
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

const TRUSTED_EXTERNAL_PDF_HOSTS = new Set([
  'firebasestorage.googleapis.com',
  'storage.googleapis.com',
  'ncert.nic.in',
  'www.upmsp.edu.in',
]);

export function isOfficialPublicPdfUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'ncert.nic.in' || parsed.hostname === 'www.upmsp.edu.in')
    );
  } catch {
    return false;
  }
}

export function getSafeFirebaseStoragePdfUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const isTrustedHost =
      TRUSTED_EXTERNAL_PDF_HOSTS.has(parsed.hostname) ||
      parsed.hostname.endsWith('.supabase.co') ||
      parsed.hostname.endsWith('.supabase.in');
    if (parsed.protocol === 'https:' && isTrustedHost) {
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
  const res = await fetchWithTimeout(
    buildPdfUrl(filename, mode),
    {
      credentials: 'same-origin',
      headers,
    },
    BLOB_TIMEOUT_MS
  );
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
    if (params.downloadName && !isOfficialPublicPdfUrl(safeExternal)) {
      anchor.download = params.downloadName;
    }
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
  const res = await fetchWithTimeout(
    imageUrl,
    {
      credentials: 'same-origin',
      headers,
    },
    BLOB_TIMEOUT_MS
  );
  if (!res.ok) {
    throw new Error(`Doubt image load failed (${res.status})`);
  }
  return res.blob();
}

export function t(lang: Language, hi: string, en: string): string {
  return lang === 'hi' ? hi : en || hi;
}
