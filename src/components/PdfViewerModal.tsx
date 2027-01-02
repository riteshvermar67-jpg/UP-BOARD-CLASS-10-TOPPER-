import { useEffect, useRef, useState } from 'react';
import { BookOpen, ExternalLink, FileText, X } from 'lucide-react';
import type { Language } from '../types.ts';
import { getSafeFirebaseStoragePdfUrl, t } from '../lib/api.ts';
import {
  BOOK_COMING_SOON_NOTES_TEXT,
  isSlowNcertTextbookPageUrl,
  notifyBookComingSoonAndOpenNotes,
  resolveSafeBookPdfUrl,
} from '../lib/openExternalBook.ts';

interface Props {
  filename?: string;
  externalUrl?: string | null;
  localFile?: File | null;
  downloadName?: string;
  title: string;
  lang: Language;
  onClose: () => void;
  onOpenNotes?: () => void;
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
  onOpenNotes,
}: Props) {
  const safeFilename =
    filename && filename !== 'LOCKED_PREMIUM' && /^[a-zA-Z0-9._\-]+\.pdf$/i.test(filename)
      ? filename
      : '';
  const directFromFilename = safeFilename
    ? `/api/pdfs/${encodeURIComponent(safeFilename)}?mode=view`
    : null;

  const candidateExternal =
    externalUrl && !isSlowNcertTextbookPageUrl(externalUrl)
      ? resolveSafeBookPdfUrl(externalUrl) || getSafeFirebaseStoragePdfUrl(externalUrl)
      : null;
  const safePdfUrl = localFile
    ? null
    : candidateExternal || directFromFilename || null;

  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [isImageBlob, setIsImageBlob] = useState<boolean>(false);
  const [viewerFailed, setViewerFailed] = useState<boolean>(false);
  const redirectedRef = useRef<boolean>(false);
  void downloadName;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    setViewerFailed(false);
    if (localFile) {
      const createdLocalUrl = URL.createObjectURL(localFile);
      setLocalBlobUrl(createdLocalUrl);
      setIsImageBlob(/^image\//i.test(localFile.type));
      return () => {
        URL.revokeObjectURL(createdLocalUrl);
      };
    }

    setLocalBlobUrl(null);
    setIsImageBlob(safePdfUrl ? looksLikeImageUrl(safePdfUrl) : false);

    if (!safePdfUrl && !redirectedRef.current) {
      redirectedRef.current = true;
      if (onOpenNotes) {
        onClose();
        notifyBookComingSoonAndOpenNotes(onOpenNotes, title);
      } else {
        notifyBookComingSoonAndOpenNotes(undefined, title);
      }
    }
  }, [localFile, safePdfUrl, onOpenNotes, onClose, title]);

  const activeUrl = localFile ? localBlobUrl : safePdfUrl;
  const iframeSrc = activeUrl
    ? isImageBlob
      ? activeUrl
      : `${activeUrl}${activeUrl.includes('#') ? '' : '#toolbar=0&navpanes=0'}`
    : '';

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
      <div
        className={`flex w-full flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] shadow-2xl ${
          activeUrl && !viewerFailed ? 'h-[90vh] max-w-5xl' : 'max-w-md'
        }`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <FileText className="h-5 w-5 shrink-0 text-[#E8BE59]" />
            <h3 className="truncate text-sm font-semibold text-[#F4F1E8] sm:text-base">
              {title}
            </h3>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {safePdfUrl && !viewerFailed && (
              <a
                href={safePdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#D9A93E]/60 whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t(lang, 'नए टैब में खोलें', 'Open PDF')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t(lang, 'बंद करें', 'Close')}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/50 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {activeUrl && !viewerFailed ? (
          <div
            data-pdf-zoom="allow"
            className="allow-pdf-zoom relative flex flex-1 items-center justify-center overflow-auto bg-[#071124]"
          >
            {isImageBlob ? (
              <img
                src={iframeSrc}
                alt={title}
                className="max-h-full max-w-full object-contain p-2"
                onError={() => setViewerFailed(true)}
              />
            ) : (
              <iframe
                src={iframeSrc}
                title={title}
                className="h-full w-full border-0 bg-white"
                onError={() => setViewerFailed(true)}
              />
            )}
          </div>
        ) : (
          <div className="space-y-4 bg-[#071124] px-5 py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#D9A93E]/40 bg-[#D9A93E]/15 text-[#E8BE59]">
              <BookOpen className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-[#F4F1E8]">
              {BOOK_COMING_SOON_NOTES_TEXT}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {onOpenNotes && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNotes();
                  }}
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <BookOpen className="h-4 w-4" />
                  <span>Notes Padho</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
              >
                {t(lang, 'Band Karein', 'Close')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
