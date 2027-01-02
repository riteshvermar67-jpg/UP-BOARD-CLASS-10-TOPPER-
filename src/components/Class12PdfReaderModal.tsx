import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lock,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface PdfBlock {
  kind: 'text' | 'qa' | 'callout';
  label?: string;
  title?: string;
  body: string;
}

interface PdfPage {
  pageNumber: number;
  sectionTitle: string;
  heading: string;
  blocks: PdfBlock[];
}

interface PdfBookData {
  subject_id: string;
  chapter_id: number;
  chapter_number: number;
  lang: 'hi' | 'en';
  subject_name: string;
  subject_code: string;
  official_book_name: string;
  publisher: string;
  edition: string;
  parts: string;
  total_book_pages: number;
  chapter_page_range: string;
  chapter_title: string;
  unit: string;
  marks_weightage: string;
  total_qa: number;
  total_mcq: number;
  total_pages: number;
  pages: PdfPage[];
}

interface Props {
  open: boolean;
  subjectId: string;
  chapterId: number | null;
  lang: Language;
  onClose: () => void;
  onOpenPremium: () => void;
}

/**
 * In-app paginated PDF / Book Reader modal.
 * Renders crisp Devanagari Hindi in Hindi mode and English in English mode,
 * with Previous/Next page flipping, page jump, and zoom for reading inside the app.
 */
export function Class12PdfReaderModal({
  open,
  subjectId,
  chapterId,
  lang,
  onClose,
  onOpenPremium,
}: Props) {
  const safeLang: 'hi' | 'en' = lang === 'en' ? 'en' : 'hi';
  const [data, setData] = useState<PdfBookData | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLockedError, setIsLockedError] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);
  const [fontScale, setFontScale] = useState<number>(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadBookPages = useCallback(async () => {
    if (!open || !chapterId) return;
    setLoading(true);
    setErrorMsg('');
    setIsLockedError(false);
    try {
      const res = await apiRequest<PdfBookData>(
        `/api/class12/pdf-pages/${subjectId}/${chapterId}?lang=${safeLang}`
      );
      setData(res);
      setPageIdx(0);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('49') || msg.toLowerCase().includes('premium')) {
        setIsLockedError(true);
      }
      setData(null);
      setErrorMsg(
        t(
          lang,
          'यह प्रीमियम अध्याय है — ₹49 में अनलॉक करके पूरी किताब पढ़ें।',
          'This is a Premium chapter — unlock for ₹49 to read the full book.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [open, subjectId, chapterId, safeLang, lang]);

  useEffect(() => {
    if (open && chapterId) {
      void loadBookPages();
    }
  }, [loadBookPages, open, chapterId]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') {
        setPageIdx((p) => (data ? Math.min(data.pages.length - 1, p + 1) : p));
      }
      if (e.key === 'ArrowLeft') {
        setPageIdx((p) => Math.max(0, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose, data]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pageIdx]);

  if (!open || !chapterId) return null;

  const activePage = data?.pages?.[pageIdx] || null;
  const totalPages = data?.pages?.length || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#050C1B]/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'PDF किताब रीडर', 'PDF Book Reader')}
    >
      {/* Top Reader Header */}
      <div className="border-b border-[#1E3766] bg-[#071124] px-3 py-2.5 sm:px-5">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9A93E] text-[#071124]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold text-[#E8BE59]">
                {data
                  ? `${data.subject_name} · ${data.chapter_page_range} · ${
                      data.lang === 'hi' ? 'हिंदी माध्यम' : 'English Medium'
                    }`
                  : safeLang === 'hi'
                    ? 'किताब लोड हो रही है...'
                    : 'Loading Book...'}
              </p>
              <h2 className="truncate font-sans text-sm font-extrabold text-[#F4F1E8] sm:text-base">
                {data
                  ? `${data.lang === 'hi' ? 'अध्याय' : 'Ch'} ${data.chapter_number}: ${data.chapter_title}`
                  : t(lang, 'PDF किताब रीडर', 'PDF Book Reader')}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'बंद करें', 'Close')}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sub-Toolbar: Font Size */}
        {data && (
          <div className="mx-auto mt-2 flex max-w-4xl flex-wrap items-center justify-between gap-2 border-t border-[#1E3766]/70 pt-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
                aria-label="Zoom out"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[46px] text-center text-[11px] font-bold text-[#F6DC8C]">
                {`${Math.round(fontScale * 100)}%`}
              </span>
              <button
                type="button"
                onClick={() => setFontScale((s) => Math.min(1.4, Number((s + 0.1).toFixed(2))))}
                aria-label="Zoom in"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Printed Book Page Area */}
      <div
        ref={scrollRef}
        data-pdf-zoom="allow"
        className="allow-pdf-zoom flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6"
      >
        <div className="mx-auto max-w-3xl">
          {loading ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-12 text-center text-sm font-bold text-[#F6DC8C]">
              {t(lang, 'PDF किताब के पेज खुल रहे हैं...', 'Opening PDF book pages...')}
            </div>
          ) : errorMsg ? (
            <div className="space-y-4 rounded-2xl border border-amber-500/60 bg-amber-950/90 p-8 text-center">
              <Lock className="mx-auto h-10 w-10 text-amber-300" />
              <p className="text-sm font-bold text-amber-50">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {isLockedError && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPremium();
                    }}
                    className="min-h-[42px] cursor-pointer rounded-xl bg-[#D9A93E] px-5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    {t(lang, '₹49 में अनलॉक करें', 'Unlock for ₹49')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] cursor-pointer rounded-xl border border-[#1E3766] bg-[#071124] px-5 text-xs font-bold text-[#F4F1E8]"
                >
                  {t(lang, 'बंद करें', 'Close')}
                </button>
              </div>
            </div>
          ) : activePage && data ? (
            <article className="overflow-hidden rounded-2xl border border-[#D9A93E]/50 bg-[#FCFBF7] text-[#111827] shadow-2xl">
              {/* Top Textbook Page Ribbon */}
              <div className="border-b-2 border-amber-500 bg-slate-900 px-4 py-3 text-slate-100 sm:px-6">
                <p className="text-[11px] font-bold text-amber-300 break-words">
                  {data.official_book_name}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                  <span>{activePage.sectionTitle}</span>
                  <span className="font-bold text-emerald-300">
                    {`${data.lang === 'hi' ? 'पृष्ठ' : 'Page'} ${activePage.pageNumber} / ${totalPages}`}
                  </span>
                </div>
              </div>

              {/* Page Content */}
              <div className="space-y-4 p-4 sm:p-7" style={{ fontSize: `${fontScale}rem` }}>
                <h3 className="border-b border-amber-300 pb-2 font-sans text-[1.25em] font-extrabold leading-snug text-slate-950 break-words">
                  {activePage.heading}
                </h3>

                {activePage.blocks.map((blk, bIdx) => {
                  if (blk.kind === 'callout') {
                    return (
                      <div
                        key={bIdx}
                        className="rounded-xl border border-amber-300 bg-amber-50 p-4"
                      >
                        {blk.label && (
                          <p className="mb-1.5 text-[0.8em] font-extrabold uppercase tracking-wide text-amber-900">
                            {blk.label}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words font-sans text-[0.92em] leading-[1.85] text-slate-900">
                          {blk.body}
                        </p>
                      </div>
                    );
                  }
                  if (blk.kind === 'qa') {
                    const isHiPage = data.lang === 'hi';
                    const rawTitle = (blk.title || '').trim();
                    const hasQPrefix = /^(प्रश्न|Question|Q)\s*:/i.test(rawTitle);
                    const rawBody = (blk.body || '').trim();
                    const isMcqBody = rawBody.startsWith('(A)');
                    const hasAnsPrefix = /^(उत्तर\s*:|Answer\s*:|Ans\s*:)/i.test(rawBody);
                    return (
                      <div
                        key={bIdx}
                        className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        {blk.label && (
                          <p className="text-[0.75em] font-bold text-amber-800 break-words">
                            {blk.label}
                          </p>
                        )}
                        {rawTitle && (
                          <h4 className="font-sans text-[0.98em] font-extrabold leading-[1.7] text-slate-950 break-words">
                            {!hasQPrefix && (
                              <span className="mr-1.5 text-amber-800">
                                {isHiPage ? 'प्रश्न:' : 'Question:'}
                              </span>
                            )}
                            {rawTitle}
                          </h4>
                        )}
                        <div className="rounded-lg border-l-4 border-emerald-600 bg-emerald-50/70 px-3 py-2.5">
                          {!isMcqBody && !hasAnsPrefix && (
                            <p className="mb-1 text-[0.78em] font-extrabold text-emerald-900">
                              {isHiPage ? 'उत्तर:' : 'Answer:'}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words font-sans text-[0.9em] leading-[1.85] text-slate-900">
                            {rawBody}
                          </p>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={bIdx} className="space-y-2">
                      {blk.label && (
                        <h4 className="font-sans text-[1.02em] font-extrabold text-slate-900">
                          {blk.label}
                        </h4>
                      )}
                      <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-white p-4 font-sans text-[0.94em] leading-[1.9] text-slate-900">
                        {blk.body}
                      </pre>
                    </div>
                  );
                })}

                <p className="border-t border-slate-200 pt-3 text-center text-[11px] font-semibold text-slate-500">
                  {data.lang === 'hi'
                    ? `MR, RITESH BABU · UP बोर्ड कक्षा 12 (${data.subject_name}) · पृष्ठ ${activePage.pageNumber} / ${totalPages}`
                    : `MR, RITESH BABU · UP Board Class 12 (${data.subject_name}) · Page ${activePage.pageNumber} / ${totalPages}`}
                </p>
              </div>
            </article>
          ) : null}
        </div>
      </div>

      {/* Bottom Page Navigation Bar (Prev / Jump / Next) */}
      {totalPages > 0 && (
        <div className="border-t border-[#1E3766] bg-[#071124] px-3 py-2.5 sm:px-5 pb-safe">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2">
            <button
              type="button"
              disabled={pageIdx <= 0}
              onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-xs font-extrabold text-[#F4F1E8] transition-colors hover:border-[#D9A93E] disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span>{t(lang, 'पिछला पेज', 'Prev Page')}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <select
                value={pageIdx}
                onChange={(e) => setPageIdx(Number(e.target.value))}
                aria-label={t(lang, 'पेज चुनें', 'Select page')}
                className="min-h-[42px] rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-2.5 text-xs font-extrabold text-[#F6DC8C] focus:outline-none"
              >
                {data?.pages.map((p, idx) => (
                  <option key={p.pageNumber} value={idx}>
                    {`${t(lang, 'पेज', 'Page')} ${p.pageNumber} / ${totalPages}`}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={pageIdx >= totalPages - 1}
              onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1 rounded-xl bg-[#D9A93E] px-3.5 text-xs font-extrabold text-[#071124] transition-colors hover:bg-[#E8BE59] disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
            >
              <span>{t(lang, 'अगला पेज', 'Next Page')}</span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
