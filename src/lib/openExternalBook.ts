export interface ExternalBookToastState {
  id: number;
  message: string;
  title?: string;
}

export const BOOK_COMING_SOON_NOTES_TEXT = 'Book jald aa rahi hai, Notes padho';

type ToastListener = (state: ExternalBookToastState | null) => void;

const listeners = new Set<ToastListener>();
let currentToast: ExternalBookToastState | null = null;
let toastSeq = 0;
let dismissTimer: ReturnType<typeof setTimeout> | null = null;

function clearDismissTimer(): void {
  if (dismissTimer !== null) {
    clearTimeout(dismissTimer);
    dismissTimer = null;
  }
}

function notify(state: ExternalBookToastState | null): void {
  currentToast = state;
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch {
      // Keep notifying other subscribers.
    }
  });
}

export function subscribeExternalBookToast(listener: ToastListener): () => void {
  listeners.add(listener);
  listener(currentToast);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissExternalBookToast(): void {
  clearDismissTimer();
  notify(null);
}

/**
 * Returns true for slow NCERT textbook.php web pages which must never be
 * opened by Pustak Kholo.
 */
export function isSlowNcertTextbookPageUrl(rawUrl?: string | null): boolean {
  const low = String(rawUrl || '').trim().toLowerCase();
  if (!low) return false;
  if (low.includes('textbook.php')) return true;
  if (low.includes('ncert.nic.in/textbook') || low.includes('ncert.in/textbook')) {
    return true;
  }
  return false;
}

/**
 * Resolves a safe direct PDF URL (Supabase Storage public PDF, same-origin
 * uploaded PDF API route, or direct HTTPS .pdf file). Rejects intent://,
 * blob:, data:, javascript:, and slow NCERT textbook.php pages.
 */
export function resolveSafeBookPdfUrl(rawUrl?: string | null): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|blob|vbscript|intent):/i.test(trimmed)) return null;
  if (isSlowNcertTextbookPageUrl(trimmed)) return null;

  if (
    /^\/api\/(?:chapter-media|class12\/files|pdfs)\/[a-zA-Z0-9._%\-]+(?:\?.*)?$/i.test(trimmed) ||
    /^\/api\/quick-items\/[0-9]+\/pdf(?:\?.*)?$/i.test(trimmed) ||
    /^\/api\/(?:class12\/)?supabase-pdfs\/[0-9]+\/view(?:\?.*)?$/i.test(trimmed) ||
    /^\/assets\/(?:quick-uploads|app-control|aistudio)\/[a-zA-Z0-9._%\-]+(?:\?.*)?$/i.test(trimmed)
  ) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (isSlowNcertTextbookPageUrl(parsed.href)) {
      return null;
    }
    const isSupabasePublicPdf =
      /\.supabase\.co$/i.test(parsed.hostname) &&
      parsed.pathname.includes('/storage/v1/object/public/');
    const isDirectPdfPath = /\.pdf$/i.test(parsed.pathname);
    const isFirebaseStorage =
      parsed.hostname === 'firebasestorage.googleapis.com' ||
      parsed.hostname.endsWith('.firebasestorage.app');
    const isSameOriginApi =
      typeof window !== 'undefined' &&
      parsed.origin === window.location?.origin &&
      (parsed.pathname.startsWith('/api/') || parsed.pathname.startsWith('/assets/'));

    if (isSupabasePublicPdf || isDirectPdfPath || isFirebaseStorage || isSameOriginApi) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function isSupabaseStoragePdfUrl(rawUrl?: string | null): boolean {
  const safe = resolveSafeBookPdfUrl(rawUrl);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return (
      /\.supabase\.co$/i.test(parsed.hostname) &&
      parsed.pathname.includes('/storage/v1/object/public/')
    );
  } catch {
    return false;
  }
}

/**
 * Shows the concise "Book jald aa rahi hai, Notes padho" banner and opens
 * Chapter Notes right away so students never see a blank screen.
 */
export function notifyBookComingSoonAndOpenNotes(
  onOpenNotes?: () => void,
  title?: string,
): void {
  clearDismissTimer();
  const id = ++toastSeq;
  notify({
    id,
    message: BOOK_COMING_SOON_NOTES_TEXT,
    title,
  });
  onOpenNotes?.();
  dismissTimer = setTimeout(() => {
    if (currentToast?.id === id) {
      notify(null);
    }
  }, 4500);
}
