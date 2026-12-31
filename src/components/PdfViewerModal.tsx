import { useEffect, useState } from 'react';
import { AlertCircle, ExternalLink, FileText, Loader2, X } from 'lucide-react';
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

function isSupabasePublicObjectUrl(url: string): boolean {
  return /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i.test(url);
}

function looksLikeImageUrl(url: string): boolean {
  return /\.(?:jpe?g|png|webp)(?:$|[?#])/i.test(url);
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
  const safeSameOrigin = localFile ? null : getSafeSameOriginMediaUrl(externalUrl);
  const safeExternal = localFile || safeSameOrigin ? null : getSafeFirebaseStoragePdfUrl(externalUrl);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [verifiedExternalUrl, setVerifiedExternalUrl] = useState<string | null>(null);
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

    if (localFile) {
      const createdLocalUrl = URL.createObjectURL(localFile);
      setBlobUrl(createdLocalUrl);
      setVerifiedExternalUrl(null);
      setIsImageBlob(/^image\//i.test(localFile.type));
      setLoading(false);
      setErrorMsg('');
      return () => {
        URL.revokeObjectURL(createdLocalUrl);
      };
    }

    if (safeExternal) {
      let cancelled = false;
      let createdUrl: string | null = null;
      setBlobUrl(null);
      setVerifiedExternalUrl(null);
      setIsImageBlob(looksLikeImageUrl(safeExternal));
      setErrorMsg('');

      if (!isSupabasePublicObjectUrl(safeExternal)) {
        setVerifiedExternalUrl(safeExternal);
        setLoading(false);
        return;
      }

      setLoading(true);
      fetch(safeExternal, { method: 'HEAD', cache: 'no-store' })
        .then(async (resp) => {
          if (cancelled) return;
          if (resp.ok || resp.status === 405) {
            setVerifiedExternalUrl(safeExternal);
            setLoading(false);
            return;
          }
          // Supabase URL returned 400/404 (e.g. private bucket / missing object) — fall back to local filename if available
          if (filename) {
            const blob = await fetchPdfBlob(filename, 'view');
            if (cancelled) return;
            createdUrl = URL.createObjectURL(blob);
            setBlobUrl(createdUrl);
            setLoading(false);
            return;
          }
          setErrorMsg(notUploadedMsg);
          setLoading(false);
        })
        .catch(async () => {
          if (cancelled) return;
          if (filename) {
            try {
              const blob = await fetchPdfBlob(filename, 'view');
              if (cancelled) return;
              createdUrl = URL.createObjectURL(blob);
              setBlobUrl(createdUrl);
              setLoading(false);
              return;
            } catch {
              // fall through
            }
          }
          // Keep direct link usable for CORS-blocked hosts only if not confirmed missing
          setVerifiedExternalUrl(safeExternal);
          setLoading(false);
        });
      return () => {
        cancelled = true;
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    if (safeSameOrigin) {
      let cancelled = false;
      let createdUrl: string | null = null;
      setVerifiedExternalUrl(null);
      setLoading(true);
      setErrorMsg('');
      const headers = new Headers();
      const token = getAuthToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      fetch(safeSameOrigin, { credentials: 'same-origin', headers })
        .then(async (res) => {
          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            if (res.status === 404) {
              throw new Error(notUploadedMsg);
            }
            throw new Error(errData?.error || notUploadedMsg);
          }
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          const blob = await res.blob();
          if (cancelled) return;
          createdUrl = URL.createObjectURL(blob);
          setIsImageBlob(ct.startsWith('image/') || looksLikeImageUrl(safeSameOrigin));
          setBlobUrl(createdUrl);
          setLoading(false);
        })
        .catch(async (err: unknown) => {
          if (cancelled) return;
          if (filename) {
            try {
              const blob = await fetchPdfBlob(filename, 'view');
              if (cancelled) return;
              createdUrl = URL.createObjectURL(blob);
              setBlobUrl(createdUrl);
              setLoading(false);
              return;
            } catch {
              // fall through to clean message
            }
          }
          setErrorMsg(
            err instanceof Error && err.message ? err.message : notUploadedMsg
          );
          setLoading(false);
        });
      return () => {
        cancelled = true;
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }

    if (!filename) {
      setVerifiedExternalUrl(null);
      setLoading(false);
      setErrorMsg(notUploadedMsg);
      return;
    }
    let cancelled = false;
    let createdUrl: string | null = null;
    setVerifiedExternalUrl(null);
    setLoading(true);
    setErrorMsg('');
    setIsImageBlob(false);

    void fetchPdfBlob(filename, 'view')
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const rawMsg = err instanceof Error ? err.message : '';
        const isNotFound = /nahi mili|नहीं मिली|not found|404/i.test(rawMsg);
        setErrorMsg(isNotFound ? notUploadedMsg : rawMsg || notUploadedMsg);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [filename, safeSameOrigin, safeExternal, localFile, lang]);

  const previewUrl = verifiedExternalUrl || blobUrl || '';
  const readerUrl = previewUrl ? (isImageBlob ? previewUrl : `${previewUrl}#toolbar=0&navpanes=0`) : '';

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
            {previewUrl && (
              <a
                href={readerUrl}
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
              <span>{t(lang, 'PDF प्रीव्यू सुरक्षित रूप से लोड हो रहा है...', 'Loading secure PDF preview...')}</span>
            </div>
          ) : errorMsg ? (
            <div className="max-w-md space-y-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-xs text-rose-200">
              <AlertCircle className="mx-auto h-7 w-7 text-rose-400" />
              <p className="font-semibold">{errorMsg}</p>
            </div>
          ) : isImageBlob ? (
            <img src={readerUrl} alt={title} className="max-h-full max-w-full object-contain p-2" />
          ) : (
            <iframe src={readerUrl} title={title} className="h-full w-full border-0" />
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#C7C4B8] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="text-[11px] text-[#959BB0]">
            {t(
              lang,
              'आप इस PDF को केवल ऐप के अंदर पढ़ सकते हैं।',
              'This PDF is available for reading inside the app only.'
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:hidden">
            {previewUrl && (
              <a
                href={readerUrl}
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
