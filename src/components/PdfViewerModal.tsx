import { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, FileText, Loader2, RotateCcw, X } from 'lucide-react';
import type { Language } from '../types.ts';
import {
  fetchPdfBlob,
  getAuthToken,
  getSafeFirebaseStoragePdfUrl,
  t,
} from '../lib/api.ts';

interface Props {
  filename?: string;
  externalUrl?: string | null;
  localFile?: File | null;
  downloadName?: string;
  title: string;
  lang: Language;
  onClose: () => void;
}

function getSafeSameOriginMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  let trimmed = url.trim();
  if (typeof window !== 'undefined' && window.location?.origin) {
    const originPrefix = `${window.location.origin}/`;
    if (trimmed.startsWith(originPrefix)) {
      trimmed = trimmed.slice(window.location.origin.length);
    }
  }
  if (
    /^\/api\/(?:chapter-media|class12\/files|pdfs)\/[a-zA-Z0-9._%\-]+(?:\?.*)?$/i.test(trimmed) ||
    /^\/api\/quick-items\/[0-9]+\/pdf(?:\?.*)?$/i.test(trimmed) ||
    /^\/api\/(?:class12\/)?supabase-pdfs\/[0-9]+\/view(?:\?.*)?$/i.test(trimmed) ||
    /^\/assets\/(?:quick-uploads|app-control|aistudio)\/[a-zA-Z0-9._%\-]+(?:\?.*)?$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function looksLikeImageUrl(url: string): boolean {
  return /\.(?:jpe?g|png|webp)(?:$|[?#])/i.test(url);
}

function isBlankNcertPortalUrl(url: string): boolean {
  return /ncert\.(?:nic\.)?in\/textbook\.php/i.test(url);
}

export function PdfViewerModal({
  filename = '',
  externalUrl,
  localFile = null,
  downloadName,
  title,
  lang,
  onClose,
}: Props) {
  const safeFilename =
    filename && filename !== 'LOCKED_PREMIUM' && /^[a-zA-Z0-9._\-]+\.pdf$/i.test(filename)
      ? filename
      : '';
  const directFromFilename = safeFilename
    ? `/api/pdfs/${encodeURIComponent(safeFilename)}?mode=view`
    : null;
  const safeSameOrigin = localFile
    ? null
    : getSafeSameOriginMediaUrl(externalUrl) || directFromFilename;
  const rawSafeExternal =
    localFile || safeSameOrigin ? null : getSafeFirebaseStoragePdfUrl(externalUrl);
  const safeExternal =
    rawSafeExternal && !isBlankNcertPortalUrl(rawSafeExternal) ? rawSafeExternal : null;

  const [attempt, setAttempt] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [directUrl, setDirectUrl] = useState<string | null>(null);
  const [isImageBlob, setIsImageBlob] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(!localFile);
  const [errorMsg, setErrorMsg] = useState<string>('');
  void downloadName;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const notUploadedMsg = t(lang, 'PDF Abhi Upload Nahi Hua', 'PDF Not Uploaded Yet');
    const retryMsg = t(lang, 'PDF Nahi Khuli - Dobara Dabao', 'PDF Did Not Open - Tap Retry');
    const comingSoonMsg = t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon');

    if (localFile) {
      const createdLocalUrl = URL.createObjectURL(localFile);
      setBlobUrl(createdLocalUrl);
      setDirectUrl(null);
      setIsImageBlob(/^image\//i.test(localFile.type));
      setLoading(false);
      setErrorMsg('');
      return () => {
        URL.revokeObjectURL(createdLocalUrl);
      };
    }

    if (rawSafeExternal && isBlankNcertPortalUrl(rawSafeExternal)) {
      setBlobUrl(null);
      setDirectUrl(null);
      setLoading(false);
      setErrorMsg(comingSoonMsg);
      return;
    }

    if (safeSameOrigin) {
      let cancelled = false;
      let createdUrl: string | null = null;
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => {
        controller.abort();
      }, 8000);

      setErrorMsg('');
      setBlobUrl(null);
      setIsImageBlob(looksLikeImageUrl(safeSameOrigin));
      setLoading(true);

      const bearerToken = getAuthToken();
      const authHeaders = new Headers();
      if (bearerToken) authHeaders.set('Authorization', `Bearer ${bearerToken}`);

      // First verify cookie access quickly with a 1-byte Range request so the iframe streams
      // directly from App Server Storage without buffering the entire PDF into a JS Blob.
      const probe = async () => {
        try {
          const cookieRes = await fetch(safeSameOrigin, {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Range: 'bytes=0-1' },
            signal: controller.signal,
          });
          if (cancelled) return;
          if (cookieRes.ok || cookieRes.status === 206) {
            setDirectUrl(safeSameOrigin);
            setIsImageBlob(
              (cookieRes.headers.get('content-type') || '').toLowerCase().startsWith('image/') ||
                looksLikeImageUrl(safeSameOrigin)
            );
            setLoading(false);
            return;
          }
          if (cookieRes.status === 404) {
            setErrorMsg(notUploadedMsg);
            setLoading(false);
            return;
          }
          // Cookie missing/blocked inside iframe? Try Bearer token and load blob with strict timeout.
          if ((cookieRes.status === 401 || cookieRes.status === 403) && bearerToken) {
            const authRes = await fetch(safeSameOrigin, {
              method: 'GET',
              credentials: 'same-origin',
              headers: authHeaders,
              signal: controller.signal,
            });
            if (cancelled) return;
            if (!authRes.ok) {
              const errData = await authRes.json().catch(() => ({}));
              setErrorMsg(
                authRes.status === 404
                  ? notUploadedMsg
                  : errData?.error || (authRes.status === 403 ? 'यह प्रीमियम PDF है। ₹49 वार्षिक सदस्यता के बाद उपलब्ध होगी।' : retryMsg)
              );
              setLoading(false);
              return;
            }
            const ct = (authRes.headers.get('content-type') || '').toLowerCase();
            const blob = await authRes.blob();
            if (cancelled) return;
            createdUrl = URL.createObjectURL(blob);
            setIsImageBlob(ct.startsWith('image/') || looksLikeImageUrl(safeSameOrigin));
            setBlobUrl(createdUrl);
            setLoading(false);
            return;
          }
          const errData = await cookieRes.json().catch(() => ({}));
          setErrorMsg(errData?.error || retryMsg);
          setLoading(false);
        } catch (err: any) {
          if (cancelled) return;
          if (safeFilename && err?.name !== 'AbortError') {
            try {
              const blob = await fetchPdfBlob(safeFilename, 'view');
              if (cancelled) return;
              createdUrl = URL.createObjectURL(blob);
              setBlobUrl(createdUrl);
              setLoading(false);
              return;
            } catch {
              // fall through to clean retry message
            }
          }
          setErrorMsg(retryMsg);
          setLoading(false);
        } finally {
          window.clearTimeout(timeoutId);
        }
      };

      void probe();

      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
        controller.abort();
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    if (safeExternal) {
      let cancelled = false;
      setBlobUrl(null);
      setIsImageBlob(looksLikeImageUrl(safeExternal));
      setErrorMsg('');
      setDirectUrl(safeExternal);
      setLoading(false);
      return () => {
        cancelled = true;
        void cancelled;
      };
    }

    setDirectUrl(null);
    setBlobUrl(null);
    setLoading(false);
    setErrorMsg(notUploadedMsg);
  }, [safeSameOrigin, safeExternal, rawSafeExternal, safeFilename, localFile, lang, attempt]);

  const previewUrl = directUrl || blobUrl || '';
  const readerUrl = previewUrl
    ? isImageBlob
      ? previewUrl
      : `${previewUrl}${previewUrl.includes('#') ? '' : '#toolbar=0&navpanes=0'}`
    : '';
  const openDirectHref = safeSameOrigin || safeExternal || previewUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] px-3 py-3 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-[#E8BE59]" />
            <h3 className="truncate text-sm font-semibold text-[#F4F1E8] sm:text-base">{title}</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {openDirectHref && (
              <a
                href={openDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#D9A93E]/60 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t(lang, 'फुल स्क्रीन में पढ़ें', 'Open Fullscreen')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t(lang, 'बंद करें', 'Close')}
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/50 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex flex-1 items-center justify-center overflow-auto bg-[#071124]">
          {loading ? (
            <div className="flex flex-col items-center gap-3 p-6 text-center text-xs text-[#C7C4B8]">
              <Loader2 className="h-7 w-7 animate-spin text-[#E8BE59]" />
              <span>{t(lang, 'PDF khul rahi hai...', 'Opening PDF...')}</span>
            </div>
          ) : errorMsg ? (
            <div className="max-w-md space-y-4 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-xs text-rose-200">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-400" />
              <p className="text-sm font-bold">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setAttempt((n) => n + 1)}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t(lang, 'Dobara Dabao', 'Retry')}</span>
                </button>
                {openDirectHref && !/नहीं हुआ|not uploaded|jaldi aa raha|coming soon/i.test(errorMsg) && (
                  <a
                    href={openDirectHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t(lang, 'Seedha Kholo', 'Open Directly')}</span>
                  </a>
                )}
              </div>
            </div>
          ) : isImageBlob ? (
            <img src={readerUrl} alt={title} className="max-h-full max-w-full object-contain p-2" />
          ) : (
            <iframe
              key={`${readerUrl}:${attempt}`}
              src={readerUrl}
              title={title}
              className="h-full w-full border-0"
              onError={() => setErrorMsg(t(lang, 'PDF Nahi Khuli - Dobara Dabao', 'PDF Did Not Open - Tap Retry'))}
            />
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#C7C4B8] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="text-[11px] text-[#959BB0]">
            {t(
              lang,
              'आप इस PDF को ऐप के अंदर सीधे पढ़ सकते हैं।',
              'Read this PDF directly inside the app.'
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:hidden">
            {openDirectHref && (
              <a
                href={openDirectHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D9A93E]/60 bg-[#0B1830] px-3 text-xs font-bold text-[#F6DC8C]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{t(lang, 'फुल स्क्रीन में पढ़ें', 'Open Fullscreen')}</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
