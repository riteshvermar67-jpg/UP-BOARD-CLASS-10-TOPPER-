import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { getAuthToken, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  title: string;
  photos: string[];
  initialIndex?: number;
  onClose: () => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.5;

export function PaperPhotoViewerModal({
  lang,
  title,
  photos,
  initialIndex = 0,
  onClose,
}: Props) {
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1))
  );
  const [zoom, setZoom] = useState(1);

  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const total = photos.length;
  const currentUrl = photos[index] || '';
  const [resolvedSrc, setResolvedSrc] = useState<string>(currentUrl);

  useEffect(() => {
    const isProtected = currentUrl.includes('/assets/pyq-uploads/upmsp-');
    if (!isProtected) {
      setResolvedSrc(currentUrl);
      return;
    }
    let cancelled = false;
    let blobUrl: string | null = null;
    const headers = new Headers();
    const token = getAuthToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    fetch(currentUrl, { credentials: 'same-origin', headers })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((blob) => {
        blobUrl = URL.createObjectURL(blob);
        if (!cancelled) setResolvedSrc(blobUrl);
        else URL.revokeObjectURL(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setResolvedSrc(currentUrl);
      });
    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [currentUrl]);

  const goPrev = useCallback(() => {
    setIndex((prev) => {
      if (prev <= 0) return prev;
      setZoom(1);
      return prev - 1;
    });
  }, []);

  const goNext = useCallback(() => {
    setIndex((prev) => {
      if (prev >= total - 1) return prev;
      setZoom(1);
      return prev + 1;
    });
  }, [total]);

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))));
  }, []);

  const resetZoom = useCallback(() => {
    setZoom(1);
  }, []);

  // Scroll back to top-left whenever changing page
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, left: 0 });
    }
  }, [index]);

  // Lock body scroll & keyboard navigation
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === '+' || e.key === '=') zoomIn();
      else if (e.key === '-') zoomOut();
      else if (e.key === '0') resetZoom();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, goPrev, goNext, zoomIn, zoomOut, resetZoom]);

  // Touch swipe navigation when at 1x zoom (so zoomed reading/panning never jumps pages)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    if (zoom > 1) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  if (total === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col bg-[#040914]/98 text-[#F4F1E8]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Top Toolbar: Page X/Y + Title + Zoom Controls + Close */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] bg-[#071124] px-3 py-2.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex shrink-0 items-center rounded-lg bg-[#D9A93E] px-2.5 py-1 font-mono-tabular text-xs font-extrabold text-[#071124] sm:text-sm">
            {`Page ${index + 1}/${total}`}
          </span>
          <h2 className="truncate text-xs font-bold text-[#F4F1E8] sm:text-sm">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoom <= MIN_ZOOM}
            aria-label={t(lang, 'ज़ूम आउट', 'Zoom Out')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E] disabled:opacity-40"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[46px] text-center font-mono-tabular text-xs font-bold text-[#F6DC8C]">
            {`${Math.round(zoom * 100)}%`}
          </span>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoom >= MAX_ZOOM}
            aria-label={t(lang, 'ज़ूम इन', 'Zoom In')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E] disabled:opacity-40"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              aria-label={t(lang, 'रीसेट ज़ूम', 'Reset Zoom')}
              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t(lang, 'रीसेट', 'Reset')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'बंद करें', 'Close Viewer')}
            className="ml-1 inline-flex h-9 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 text-xs font-bold text-rose-200 hover:bg-rose-900/50"
          >
            <X className="h-4 w-4" />
            <span className="hidden sm:inline">{t(lang, 'बंद करें', 'Close')}</span>
          </button>
        </div>
      </header>

      {/* Main Uncropped Photo Stage with Swipe + Scrollable Zoom */}
      <div className="relative flex-1 overflow-hidden">
        {/* Left Navigation Button */}
        <button
          type="button"
          onClick={goPrev}
          disabled={index === 0}
          aria-label={t(lang, 'पिछला पेज', 'Previous Page')}
          className="absolute left-2 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#D9A93E]/50 bg-[#071124]/85 text-[#F6DC8C] shadow-lg backdrop-blur hover:bg-[#D9A93E] hover:text-[#071124] disabled:pointer-events-none disabled:opacity-25 sm:left-4 sm:h-12 sm:w-12"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        {/* Scrollable Zoom Area */}
        <div
          ref={scrollRef}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="h-full w-full overflow-auto"
        >
          <div
            className={`flex min-h-full items-center justify-center p-2 sm:p-4 ${
              zoom > 1 ? 'w-max min-w-full' : 'w-full'
            }`}
          >
            <img
              src={resolvedSrc}
              alt={`${title} - Page ${index + 1}/${total}`}
              draggable={false}
              className="select-none rounded-md shadow-2xl transition-all duration-150 object-contain"
              style={
                zoom === 1
                  ? { maxHeight: 'calc(100vh - 150px)', maxWidth: '100%', width: 'auto', height: 'auto' }
                  : { width: `${zoom * 100}%`, maxWidth: 'none', height: 'auto' }
              }
            />
          </div>
        </div>

        {/* Right Navigation Button */}
        <button
          type="button"
          onClick={goNext}
          disabled={index >= total - 1}
          aria-label={t(lang, 'अगला पेज', 'Next Page')}
          className="absolute right-2 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#D9A93E]/50 bg-[#071124]/85 text-[#F6DC8C] shadow-lg backdrop-blur hover:bg-[#D9A93E] hover:text-[#071124] disabled:pointer-events-none disabled:opacity-25 sm:right-4 sm:h-12 sm:w-12"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Bottom Page Bar */}
      <footer className="border-t border-[#1E3766] bg-[#071124] px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-2 sm:flex-row sm:justify-between">
          <p className="text-[11px] text-[#959BB0]">
            {t(
              lang,
              'स्वाइप करें या तीर बटन से पेज बदलें · पढ़ने के लिए + से ज़ूम करें',
              'Swipe or use arrow buttons to change page · Tap + to zoom in'
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {photos.map((_, idx) => {
              const active = idx === index;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setIndex(idx);
                    setZoom(1);
                  }}
                  className={`inline-flex h-8 min-w-[34px] items-center justify-center rounded-lg border px-2 font-mono-tabular text-xs font-bold transition-colors ${
                    active
                      ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                      : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
