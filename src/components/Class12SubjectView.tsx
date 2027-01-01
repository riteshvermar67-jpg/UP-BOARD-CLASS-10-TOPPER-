import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileDown,
  FileText,
  HelpCircle,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { Language } from '../types.ts';
import type {
  Class12ChapterItem,
  Class12MaterialItem,
  Class12McqItem,
  Class12PyqItem,
  Class12SubjectMeta,
} from '../data/class12/types.ts';
import {
  getClass12BookMeta,
  getClass12ChapterPageRange,
  type Class12BookMeta,
} from '../data/class12/bookCatalog.ts';
import { apiRequest, t } from '../lib/api.ts';
import { Class12PdfReaderModal } from './Class12PdfReaderModal.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { AdminInlinePyqYearControls } from './AdminInlinePyqYearControls.tsx';
import { AdminInlineChapterPdfControls } from './AdminInlineChapterPdfControls.tsx';

interface Props {
  lang: Language;
  subject: Class12SubjectMeta;
  hasPremium12: boolean;
  isAdmin?: boolean;
  completedChapterIds?: number[];
  onProgressChanged?: () => void;
  onBack: () => void;
  onOpenPremium: () => void;
  onStartChapterTest: (chapterId: number) => void;
}

type TabId = 'chapters' | 'notes' | 'qa' | 'book' | 'mcq' | 'pyq';

export function Class12SubjectView({
  lang,
  subject,
  hasPremium12,
  isAdmin = false,
  completedChapterIds = [],
  onProgressChanged,
  onBack,
  onOpenPremium,
  onStartChapterTest,
}: Props) {
  const [tab, setTab] = useState<TabId>('chapters');
  const [qaTier, setQaTier] = useState<'very_short_answer' | 'short_answer' | 'long_answer'>('very_short_answer');
  const [chapters, setChapters] = useState<Class12ChapterItem[]>([]);
  const [materials, setMaterials] = useState<Class12MaterialItem[]>([]);
  const [mcqs, setMcqs] = useState<Class12McqItem[]>([]);
  const [pyqs, setPyqs] = useState<Class12PyqItem[]>([]);
  const [bookMeta, setBookMeta] = useState<Class12BookMeta>(() => getClass12BookMeta(subject.id));
  const [selectedChapterId, setSelectedChapterId] = useState<number | null>(null);
  const [readerChapterId, setReaderChapterId] = useState<number | null>(null);
  const [uploadedPdfModal, setUploadedPdfModal] = useState<{
    externalUrl: string;
    title: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [completedSet, setCompletedSet] = useState<Set<number>>(() => new Set(completedChapterIds));

  useEffect(() => {
    setCompletedSet(new Set(completedChapterIds));
  }, [completedChapterIds.join(',')]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setBookMeta(getClass12BookMeta(subject.id));
    try {
      const [chRes, matRes, mcqRes, pyqRes] = await Promise.all([
        apiRequest<{ chapters: Class12ChapterItem[]; book_meta?: Class12BookMeta }>(
          `/api/class12/subjects/${subject.id}/chapters`
        ),
        apiRequest<{ materials: Class12MaterialItem[] }>(
          `/api/class12/subjects/${subject.id}/materials`
        ),
        apiRequest<{ mcqs: Class12McqItem[] }>(`/api/class12/mcqs?subject_id=${subject.id}`),
        apiRequest<{ pyqs: Class12PyqItem[] }>(
          `/api/class12/pyqs?subject_id=${subject.id}&t=${Date.now()}`,
          { cache: 'no-store' }
        ),
      ]);
      setChapters(chRes.chapters || []);
      if (chRes.book_meta) setBookMeta(chRes.book_meta);
      setMaterials(matRes.materials || []);
      setMcqs(mcqRes.mcqs || []);
      setPyqs(pyqRes.pyqs || []);
    } catch {
      // keep existing UI state gracefully
    } finally {
      setLoading(false);
    }
  }, [subject.id]);

  useEffect(() => {
    setSelectedChapterId(null);
    setSelectedAnswers({});
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onPyqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ classLevel?: string }>).detail;
      if (!detail || detail.classLevel === '12') {
        void loadData();
      }
    };
    window.addEventListener('topper:pyq-updated', onPyqUpdated);
    window.addEventListener('topper:chapter-pdf-updated', onPyqUpdated);
    return () => {
      window.removeEventListener('topper:pyq-updated', onPyqUpdated);
      window.removeEventListener('topper:chapter-pdf-updated', onPyqUpdated);
    };
  }, [loadData]);

  const handleToggleDone = async (chapterId: number) => {
    try {
      await apiRequest('/api/class12/progress/toggle', {
        method: 'POST',
        body: JSON.stringify({
          subject_id: subject.id,
          chapter_id: chapterId,
          field: 'notes',
        }),
      });
      setCompletedSet((prev) => {
        const next = new Set(prev);
        if (next.has(chapterId)) next.delete(chapterId);
        else next.add(chapterId);
        return next;
      });
      onProgressChanged?.();
    } catch {
      // ignore if guest
    }
  };

  const handleReadPdf = (chapterId: number, isLocked: boolean) => {
    if (isLocked) {
      onOpenPremium();
      return;
    }
    const ch = chapters.find((c) => c.id === chapterId);
    if (ch?.uploaded_pdf?.url) {
      setUploadedPdfModal({
        externalUrl: ch.uploaded_pdf.url,
        title: ch.uploaded_pdf.title_hi || ch.title_hi,
      });
      return;
    }
    setReaderChapterId(chapterId);
  };

  const filterByChapter = <T extends { chapter_id: number | null }>(list: T[]) =>
    selectedChapterId ? list.filter((i) => i.chapter_id === selectedChapterId) : list;

  const activeChapter = chapters.find((c) => c.id === selectedChapterId) || null;
  const isEnSubj = subject.id === 'english' || lang === 'en';
  const noteItems = filterByChapter(materials.filter((m) => m.category === 'note'));
  const noteOverviewItems = noteItems.filter(
    (m) =>
      m.title_hi.startsWith('पाठ परिचय') ||
      m.title_hi.startsWith('Chapter Overview') ||
      m.title_hi.startsWith('Author Introduction') ||
      (m.answer_hi === '' && !m.locked)
  );
  const noteQaItems = noteItems.filter((m) => !noteOverviewItems.includes(m));
  const short2mItems = filterByChapter(materials.filter((m) => m.category === 'very_short_answer'));
  const medium3mItems = filterByChapter(materials.filter((m) => m.category === 'short_answer'));
  const long5mItems = filterByChapter(materials.filter((m) => m.category === 'long_answer'));
  const hasTieredQa = short2mItems.length > 0 || medium3mItems.length > 0 || long5mItems.length > 0;
  const qaItems = hasTieredQa
    ? qaTier === 'very_short_answer'
      ? short2mItems
      : qaTier === 'short_answer'
        ? medium3mItems
        : long5mItems
    : filterByChapter(materials.filter((m) => m.category === 'important_qa'));
  const bookItems = filterByChapter(materials.filter((m) => m.category === 'book'));
  const mcqItems = filterByChapter(mcqs);
  const pyqItems = filterByChapter(pyqs);

  const mcqScore = mcqItems.reduce((acc, q) => {
    const picked = selectedAnswers[q.id];
    if (picked && q.correct_option && picked === q.correct_option) return acc + 1;
    return acc;
  }, 0);
  const mcqAttempted = mcqItems.filter((q) => Boolean(selectedAnswers[q.id])).length;

  return (
    <div className="space-y-5">
      {/* Subject Header */}
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#F6DC8C] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t(lang, 'सभी विषय (Class 12)', 'All Subjects (Class 12)')}</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <p className="text-xs font-bold tracking-wider text-[#E8BE59] uppercase">
              {`UPMSP Code ${subject.code} · Class 12th`}
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8] break-words sm:text-3xl">
              {lang === 'en' ? subject.name_en : subject.name_hi}
            </h1>
            <p className="font-sans text-xs leading-relaxed text-[#C7C4B8] break-words sm:text-sm">
              {lang === 'en' ? subject.tagline_en : subject.tagline_hi}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
            {chapters.length > 0 ? `${chapters.length} ${t(lang, 'अध्याय', 'Chapters')} · ` : ''}
            {hasPremium12
              ? t(lang, 'Class 12th अनलॉक', 'Class 12th Unlocked')
              : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <p className="mt-3 font-sans text-xs leading-relaxed text-[#959BB0]">
          {lang === 'en' ? subject.exam_pattern_en : subject.exam_pattern_hi}
        </p>

        {/* Prominent Asli Book Padho CTA when chapters exist */}
        {chapters.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[#D9A93E]/55 bg-[#071124] p-3.5">
            <button
              type="button"
              onClick={() => {
                setSelectedChapterId(null);
                setTab('book');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-sm font-extrabold text-[#071124] transition-colors hover:bg-[#E8BE59] sm:w-auto"
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>Asli Book Padho</span>
            </button>
            <div className="min-w-0 flex-1 text-xs leading-relaxed">
              <p className="font-bold text-[#F6DC8C] break-words">
                {lang === 'en' ? bookMeta.official_book_en : bookMeta.official_book_hi}
              </p>
              <p className="text-[#C7C4B8] break-words">
                {`${bookMeta.publisher} · ${bookMeta.total_pages} Pages`}
              </p>
            </div>
          </div>
        )}

        {activeChapter && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9A93E]/45 bg-[#071124] px-3.5 py-3 text-xs leading-snug">
            <span className="min-w-0 font-bold text-[#F6DC8C] break-words">
              {`Ch ${activeChapter.chapter_number}: ${lang === 'en' ? activeChapter.title_en : activeChapter.title_hi}`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleToggleDone(activeChapter.id)}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white hover:bg-emerald-600"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {completedSet.has(activeChapter.id)
                    ? t(lang, 'पूरा हुआ', 'Completed')
                    : t(lang, 'पूरा मार्क करें', 'Mark Done')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedChapterId(null)}
                className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
              >
                {t(lang, 'सभी अध्याय दिखाएँ', 'Show All')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tabs — Clean responsive grid, zero overlap on mobile */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(
          [
            { id: 'chapters', icon: BookOpen, hi: 'अध्याय', en: 'Chapters' },
            { id: 'notes', icon: FileText, hi: 'नोट्स', en: 'Notes' },
            { id: 'qa', icon: HelpCircle, hi: 'महत्वपूर्ण Q&A', en: 'Imp Q&A' },
            { id: 'book', icon: FileDown, hi: 'किताब / PDF', en: 'Book / PDF' },
            { id: 'mcq', icon: Sparkles, hi: 'MCQ', en: 'MCQ' },
            { id: 'pyq', icon: Trophy, hi: '5 वर्ष PYQ', en: '5-Yr PYQ' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-center font-sans text-xs font-bold leading-snug transition-colors ${
                active
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="whitespace-normal break-words">{t(lang, item.hi, item.en)}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'अध्ययन सामग्री लोड हो रही है...', 'Loading study material...')}
        </div>
      ) : (
        <>
          {/* Chapters List */}
          {tab === 'chapters' && (
            chapters.length === 0 ? (
              <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
                <BookOpen className="mx-auto h-8 w-8 text-[#E8BE59]" />
                <p className="text-lg font-extrabold text-[#F6DC8C]">
                  Adhyayan Samagri Jald Aa Rahi Hai
                </p>
                <p className="text-xs text-[#C7C4B8]">
                  {t(
                    lang,
                    'इस विषय के नए अध्याय, नोट्स, PDF, Q&A, MCQ और PYQ जल्द ही जोड़े जाएंगे।',
                    'Fresh chapters, notes, PDFs, Q&As, MCQs, and PYQs for this subject are coming soon.'
                  )}
                </p>
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {chapters.map((ch) => {
                const locked = (ch.is_premium === 1 || ch.chapter_number > 1) && !hasPremium12;
                const openChapterTab = (targetTab: 'notes' | 'mcq') => {
                  if (locked) {
                    onOpenPremium();
                    return;
                  }
                  setSelectedChapterId(ch.id);
                  setTab(targetTab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                };
                return (
                  <div
                    key={ch.id}
                    className={`flex w-full min-w-0 flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      locked
                        ? 'border-[#1E3766] bg-[#0B1830] hover:border-[#D9A93E]/60'
                        : 'border-emerald-500/60 bg-[#0B1830] hover:border-emerald-400'
                    }`}
                  >
                    <div className="flex w-full min-w-0 items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-[11px] font-bold leading-snug text-[#E8BE59] break-words">
                          {`Ch ${ch.chapter_number} · ${lang === 'en' ? ch.unit_en : ch.unit_hi} · ${ch.marks_weightage}`}
                        </p>
                        <h3 className="font-sans text-sm font-extrabold leading-snug text-[#F4F1E8] break-words sm:text-base">
                          {lang === 'en' ? ch.title_en : ch.title_hi}
                        </h3>
                        <p className="font-sans text-xs font-bold leading-relaxed text-[#F6DC8C] break-words">
                          {(ch.notes_count || 0) > 0 || (ch.qa_count || 0) > 0
                            ? (ch.short_2m_count || 0) > 0
                              ? `${ch.short_2m_count || 0} लघु (2M) · ${ch.medium_3m_count || 0} मध्यम (3M) · ${ch.long_5m_count || 0} दीर्घ (5M) · ${ch.mcq_count || 0} MCQ · ${
                                  ch.page_range ||
                                  getClass12ChapterPageRange(subject.id, ch.chapter_number).label
                                }`
                              : `${ch.notes_count || 0} Notes Q&A · ${ch.qa_count || 0} Imp Q&A · ${ch.mcq_count || 0} MCQ · ${
                                  ch.page_range ||
                                  getClass12ChapterPageRange(subject.id, ch.chapter_number).label
                                }`
                            : 'Notes Jaldi Aa Raha Hai'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-white ${
                          locked ? 'bg-amber-600' : 'bg-emerald-700'
                        }`}
                      >
                        {locked ? <Lock className="h-3 w-3 shrink-0" /> : <CheckCircle2 className="h-3 w-3 shrink-0" />}
                        <span>{locked ? '₹49' : 'FREE'}</span>
                      </span>
                    </div>

                    <div className="space-y-2 border-t border-[#1E3766] pt-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => openChapterTab('notes')}
                          className={`inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                            locked
                              ? 'bg-amber-600 text-white hover:bg-amber-500'
                              : 'bg-emerald-600 text-white hover:bg-emerald-500'
                          }`}
                        >
                          {locked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
                          <span>{t(lang, 'नोट्स पढ़ो', 'Read Notes')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openChapterTab('mcq')}
                          className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white transition-colors hover:bg-blue-500"
                        >
                          {locked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Sparkles className="h-3.5 w-3.5 shrink-0" />}
                          <span>{t(lang, 'MCQ दो', 'Take MCQ')}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        <button
                          type="button"
                          onClick={() => handleReadPdf(ch.id, locked)}
                          className={`inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-extrabold transition-colors ${
                            locked
                              ? 'bg-amber-700/80 text-white hover:bg-amber-600'
                              : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                          }`}
                        >
                          {locked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <span aria-hidden="true">📖</span>}
                          <span className="truncate">
                            {ch.uploaded_pdf
                              ? t(lang, 'Book PDF Kholo', 'Open Book PDF')
                              : t(lang, 'PDF खोलो / पढ़ो', 'Open / Read PDF')}
                          </span>
                        </button>
                      </div>
                      {ch.uploaded_pdf && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{t(lang, 'PDF उपलब्ध', 'PDF Available')}</span>
                        </p>
                      )}
                      {isAdmin && (
                        <AdminInlineChapterPdfControls
                          isAdmin={isAdmin}
                          classLevel="12"
                          subjectId={subject.id}
                          chapterId={ch.id}
                          chapterNumber={ch.chapter_number}
                          chapterTitle={lang === 'en' ? ch.title_en : ch.title_hi}
                          existingPdf={
                            ch.uploaded_pdf
                              ? {
                                  id: ch.uploaded_pdf.id,
                                  title: ch.uploaded_pdf.title_hi,
                                  filename: ch.uploaded_pdf.filename,
                                  storage_url: ch.uploaded_pdf.url,
                                }
                              : null
                          }
                          onChanged={() => void loadData()}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )
          )}

          {/* Notes Tab */}
          {tab === 'notes' && (
            <div className="space-y-4">
              {noteOverviewItems.length === 0 && noteQaItems.length === 0 && (
                <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
                  <FileText className="mx-auto h-8 w-8 text-[#E8BE59]" />
                  <p className="text-lg font-extrabold text-[#F6DC8C]">
                    Adhyayan Samagri Jald Aa Rahi Hai
                  </p>
                  <p className="text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'इस विषय के नए नोट्स जल्द ही जोड़े जाएंगे।',
                      'Fresh notes for this subject are coming soon.'
                    )}
                  </p>
                </div>
              )}
              {noteOverviewItems.map((item) => {
                const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                          {`अध्याय ${item.chapter_number || ''} · ${isLocked ? 'Premium ₹49' : 'FREE'}`}
                        </p>
                        <h3 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8] break-words">
                          {lang === 'en' ? item.title_en : item.title_hi}
                        </h3>
                      </div>
                      {!isLocked && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleReadPdf(item.chapter_id, false)}
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <span aria-hidden="true">📖</span>
                            <span>{t(lang, 'PDF खोलो / पढ़ो', 'Open / Read PDF')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartChapterTest(item.chapter_id)}
                            className="min-h-[38px] whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                          >
                            {t(lang, 'टेस्ट दें', 'Take Test')}
                          </button>
                        </div>
                      )}
                    </div>
                    {isLocked ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/60 bg-amber-950/90 p-4 text-xs text-amber-50">
                        <span className="inline-flex items-center gap-2 font-semibold leading-relaxed">
                          <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                          {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा।', 'This is Premium — unlocks for ₹49.')}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenPremium}
                          className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          {t(lang, '₹49 में खोलें', 'Unlock ₹49')}
                        </button>
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words rounded-xl border border-[#1E3766] bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8]">
                        {lang === 'en' ? item.content_en : item.content_hi}
                      </pre>
                    )}
                  </div>
                );
              })}

              {/* 30 Unique Notes Question-Answers directly inside Chapter Notes */}
              {noteQaItems.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="rounded-xl border border-[#D9A93E]/55 bg-[#0B1830] px-4 py-3">
                    <h2 className="font-sans text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                      {activeChapter
                        ? `अध्याय ${activeChapter.chapter_number} के नोट्स प्रश्न-उत्तर — कुल ${noteQaItems.length} (2020–2025 बोर्ड परीक्षा)`
                        : `सभी अध्यायों के नोट्स प्रश्न-उत्तर — कुल ${noteQaItems.length}`}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#C7C4B8]">
                      {t(
                        lang,
                        'प्रत्येक प्रश्न के नीचे परिभाषा / सीधा उत्तर, व्याख्या एवं निष्कर्ष सहित स्पष्ट बोर्ड-रेडी उत्तर दिया गया है।',
                        'Each question carries repeated board-year tags and a clear structured board-exam answer.'
                      )}
                    </p>
                  </div>
                  {noteQaItems.map((qa, idx) => {
                    const isLocked =
                      Boolean(qa.locked) || ((qa.chapter_number || 0) > 1 && !hasPremium12);
                    const qText = (isEnSubj ? qa.title_en || qa.title_hi : qa.title_hi || qa.title_en).trim();
                    const aText = (isEnSubj ? qa.answer_en || qa.answer_hi : qa.answer_hi || qa.answer_en).trim();
                    const hasQPrefix = /^(प्रश्न|Question|Q)\s*:/i.test(qText);
                    const hasAnsPrefix = /^(उत्तर\s*:|Answer\s*:|Ans\s*:)/i.test(aText);
                    return (
                      <div
                        key={`note-qa-${qa.id}`}
                        className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold leading-snug text-[#E8BE59] break-words">
                            {isEnSubj
                              ? `Q${idx + 1} · Chapter ${qa.chapter_number || ''}${!isLocked && qa.content_en ? ` · ${qa.content_en}` : ''}`
                              : `प्रश्न ${idx + 1} · अध्याय ${qa.chapter_number || ''}${!isLocked && qa.content_hi ? ` · ${qa.content_hi}` : ''}`}
                          </p>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold text-white ${
                              isLocked ? 'bg-amber-600' : 'bg-emerald-700'
                            }`}
                          >
                            {isLocked ? 'Premium ₹49' : 'FREE'}
                          </span>
                        </div>
                        <h3 className="font-sans text-sm font-extrabold leading-7 text-[#F4F1E8] break-words sm:text-base">
                          {!hasQPrefix && (
                            <span className="mr-1.5 text-[#F6DC8C]">
                              {isEnSubj ? 'Question:' : 'प्रश्न:'}
                            </span>
                          )}
                          {qText}
                        </h3>
                        {isLocked ? (
                          <button
                            type="button"
                            onClick={onOpenPremium}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                          >
                            <Lock className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock answer for ₹49')}
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-1 rounded-xl border border-emerald-500/45 bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8] break-words">
                            {!hasAnsPrefix && (
                              <p className="text-xs font-extrabold text-emerald-400">
                                {isEnSubj ? 'Answer:' : 'उत्तर:'}
                              </p>
                            )}
                            <p className="whitespace-pre-wrap break-words">{aText}</p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Important Q&A Tab */}
          {tab === 'qa' && (
            <div className="space-y-4">
              {hasTieredQa && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3">
                  {(
                    [
                      { id: 'very_short_answer', hi: `लघु उत्तरीय (2 अंक) (${short2mItems.length})`, en: `Short (2M) (${short2mItems.length})` },
                      { id: 'short_answer', hi: `मध्यम उत्तरीय (3 अंक) (${medium3mItems.length})`, en: `Medium (3M) (${medium3mItems.length})` },
                      { id: 'long_answer', hi: `दीर्घ उत्तरीय (5 अंक) (${long5mItems.length})`, en: `Long (5M) (${long5mItems.length})` },
                    ] as const
                  ).map((tier) => (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setQaTier(tier.id)}
                      className={`min-h-[40px] cursor-pointer rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                        qaTier === tier.id
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'border border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                      }`}
                    >
                      {t(lang, tier.hi, tier.en)}
                    </button>
                  ))}
                </div>
              )}
              {qaItems.length === 0 && (
                <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
                  <HelpCircle className="mx-auto h-8 w-8 text-[#E8BE59]" />
                  <p className="text-lg font-extrabold text-[#F6DC8C]">
                    Adhyayan Samagri Jald Aa Rahi Hai
                  </p>
                  <p className="text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'इस विषय के नए महत्वपूर्ण प्रश्न-उत्तर जल्द ही जोड़े जाएंगे।',
                      'Fresh important Q&As for this subject are coming soon.'
                    )}
                  </p>
                </div>
              )}
              {qaItems.length > 0 && (
                <div className="rounded-xl border border-[#D9A93E]/55 bg-[#0B1830] px-4 py-3 text-sm font-extrabold text-[#F6DC8C]">
                  {hasTieredQa
                    ? t(
                        lang,
                        `${qaTier === 'very_short_answer' ? 'लघु उत्तरीय (2 अंक)' : qaTier === 'short_answer' ? 'मध्यम उत्तरीय (3 अंक)' : 'दीर्घ उत्तरीय (5 अंक)'} — कुल ${qaItems.length} प्रश्न (UP Board PYQ 2022–2026 पहले, फिर Important Practice)`,
                        `${qaTier === 'very_short_answer' ? 'Short Answer (2M)' : qaTier === 'short_answer' ? 'Medium Answer (3M)' : 'Long Answer (5M)'} — ${qaItems.length} Questions (UP Board PYQ 2022–2026 first, then Important Practice)`
                      )
                    : `Total Important Question-Answer - ${qaItems.length}`}
                </div>
              )}
              {qaItems.map((item, idx) => {
                const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
                const qText = (isEnSubj ? item.title_en || item.title_hi : item.title_hi || item.title_en).trim();
                const aText = (isEnSubj ? item.answer_en || item.answer_hi : item.answer_hi || item.answer_en).trim();
                const hasQPrefix = /^(प्रश्न|Question|Q)\s*:/i.test(qText);
                const hasAnsPrefix = /^(उत्तर\s*:|Answer\s*:|Ans\s*:)/i.test(aText);
                const hasPyqYear = typeof item.exam_year === 'number' && item.exam_year >= 2000 && item.content_label === 'verified';
                const labelText = hasPyqYear ? `UP Board PYQ (${item.exam_year})` : 'Important Practice';
                return (
                  <div
                    key={item.id}
                    className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold leading-snug text-[#E8BE59] break-words">
                        {isEnSubj
                          ? `Q${idx + 1} · Chapter ${item.chapter_number || ''}`
                          : `महत्वपूर्ण प्रश्न ${idx + 1} · अध्याय ${item.chapter_number || ''}`}
                      </p>
                      <span
                        className={`shrink-0 rounded-md px-2.5 py-0.5 text-[11px] font-extrabold ${
                          hasPyqYear
                            ? 'border border-emerald-500/50 bg-emerald-950/70 text-emerald-300'
                            : 'border border-[#D9A93E]/50 bg-[#1B253A] text-[#F6DC8C]'
                        }`}
                      >
                        {labelText}
                      </span>
                    </div>
                    <h3 className="font-sans text-sm font-extrabold leading-7 text-[#F4F1E8] break-words sm:text-base">
                      {!hasQPrefix && (
                        <span className="mr-1.5 text-[#F6DC8C]">
                          {isEnSubj ? 'Question:' : 'प्रश्न:'}
                        </span>
                      )}
                      {qText}
                    </h3>
                    {isLocked ? (
                      <button
                        type="button"
                        onClick={onOpenPremium}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock answer for ₹49')}
                        </span>
                      </button>
                    ) : (
                      <div className="space-y-1 rounded-xl border border-emerald-500/45 bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8] break-words">
                        {!hasAnsPrefix && (
                          <p className="text-xs font-extrabold text-emerald-400">
                            {isEnSubj ? 'Answer:' : 'उत्तर:'}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words">{aText}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Book / PDF Tab — Official UPMSP / NCERT Chapter-wise Book Reader */}
          {tab === 'book' && (
            <div className="space-y-4">
              {bookItems.length === 0 ? (
                <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
                  <FileDown className="mx-auto h-8 w-8 text-[#E8BE59]" />
                  <p className="text-lg font-extrabold text-[#F6DC8C]">
                    Adhyayan Samagri Jald Aa Rahi Hai
                  </p>
                  <p className="text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'इस विषय की नई किताब / PDF जल्द ही जोड़ी जाएगी।',
                      'Fresh textbook and PDF chapters for this subject are coming soon.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-4 sm:p-5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#E8BE59]">
                    {chapters.some((c) => Boolean(c.uploaded_pdf))
                      ? 'Hamari Upload ki hui Book'
                      : 'NCERT Book'}
                  </p>
                  <h2 className="mt-1 font-sans text-lg font-extrabold leading-snug text-[#F4F1E8] break-words sm:text-xl">
                    {lang === 'en' ? bookMeta.official_book_en : bookMeta.official_book_hi}
                  </h2>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#C7C4B8]">
                    <span>{`${t(lang, 'प्रकाशक', 'Publisher')}: ${bookMeta.publisher}`}</span>
                    <span>{`${t(lang, 'संस्करण', 'Edition')}: ${bookMeta.edition}`}</span>
                    <span>{`${t(lang, 'कुल पृष्ठ', 'Total Pages')}: ${bookMeta.total_pages}`}</span>
                    <span>{lang === 'en' ? bookMeta.parts_en : bookMeta.parts_hi}</span>
                  </div>
                </div>
              )}

              {bookItems.map((item) => {
                const matchedCh = chapters.find((c) => c.id === item.chapter_id) || null;
                const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
                const pageRange =
                  matchedCh?.page_range ||
                  getClass12ChapterPageRange(subject.id, item.chapter_number || 1).label;
                return (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-[11px] font-bold leading-snug text-[#E8BE59] break-words">
                          {lang === 'en' ? bookMeta.official_book_en : bookMeta.official_book_hi}
                        </p>
                        <h3 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8] break-words">
                          {`Ch ${item.chapter_number || ''}: ${lang === 'en' ? item.chapter_title_en || item.title_en : item.chapter_title_hi || item.title_hi}`}
                        </h3>
                        <p className="text-xs font-semibold text-emerald-400">
                          {`${t(lang, 'पृष्ठ संख्या', 'Pages')}: ${pageRange} · ${isLocked ? 'Premium ₹49' : 'FREE'}${matchedCh?.uploaded_pdf ? ' · PDF उपलब्ध' : ''}`}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => handleReadPdf(item.chapter_id, isLocked)}
                        className={`inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors ${
                          isLocked
                            ? 'bg-amber-600 text-white hover:bg-amber-500'
                            : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                        }`}
                      >
                        {isLocked ? <Lock className="h-4 w-4 shrink-0" /> : <span aria-hidden="true">📖</span>}
                        <span>
                          {isLocked
                            ? t(lang, '₹49 में PDF खोलो / पढ़ो', 'Unlock & Read PDF (₹49)')
                            : matchedCh?.uploaded_pdf
                              ? t(lang, 'Book PDF Kholo', 'Open Book PDF')
                              : t(lang, 'PDF खोलो / पढ़ो', 'Open / Read PDF')}
                        </span>
                      </button>
                    </div>
                    {isAdmin && (
                      <AdminInlineChapterPdfControls
                        isAdmin={isAdmin}
                        classLevel="12"
                        subjectId={subject.id}
                        chapterId={item.chapter_id}
                        chapterNumber={item.chapter_number || matchedCh?.chapter_number || 1}
                        chapterTitle={lang === 'en' ? item.chapter_title_en || item.title_en : item.chapter_title_hi || item.title_hi}
                        existingPdf={
                          matchedCh?.uploaded_pdf
                            ? {
                                id: matchedCh.uploaded_pdf.id,
                                title: matchedCh.uploaded_pdf.title_hi,
                                filename: matchedCh.uploaded_pdf.filename,
                                storage_url: matchedCh.uploaded_pdf.url,
                              }
                            : null
                        }
                        onChanged={() => void loadData()}
                      />
                    )}
                    {isLocked ? (
                      <p className="rounded-xl border border-amber-500/60 bg-amber-950/90 px-4 py-3 text-xs font-semibold leading-relaxed text-amber-50">
                        {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा।', 'This is Premium — unlocks for ₹49.')}
                      </p>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words rounded-xl border border-[#1E3766] bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8]">
                        {lang === 'en' ? item.content_en : item.content_hi}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Interactive MCQ Tab */}
          {tab === 'mcq' && (
            <div className="space-y-4">
              {mcqItems.length === 0 && (
                <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-[#E8BE59]" />
                  <p className="text-lg font-extrabold text-[#F6DC8C]">
                    Adhyayan Samagri Jald Aa Rahi Hai
                  </p>
                  <p className="text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'इस विषय के नए MCQ प्रश्न जल्द ही जोड़े जाएंगे।',
                      'Fresh MCQs for this subject are coming soon.'
                    )}
                  </p>
                </div>
              )}
              {mcqItems.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-4 py-3">
                  <span className="font-sans text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                    {`Is Chapter ke Total MCQ - ${mcqItems.length}`}
                  </span>
                  {mcqAttempted > 0 && (
                    <span className="rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                      {t(
                        lang,
                        `स्कोर: ${mcqScore} / ${mcqAttempted} सही`,
                        `Score: ${mcqScore} / ${mcqAttempted} Correct`
                      )}
                    </span>
                  )}
                </div>
              )}
              {mcqItems.map((q, idx) => {
                const isLocked = Boolean(q.locked) || ((q.chapter_number || 0) > 1 && !hasPremium12);
                const picked = selectedAnswers[q.id];
                const opts = [
                  { k: 'A', hi: q.option_a_hi, en: q.option_a_en },
                  { k: 'B', hi: q.option_b_hi, en: q.option_b_en },
                  { k: 'C', hi: q.option_c_hi, en: q.option_c_en },
                  { k: 'D', hi: q.option_d_hi, en: q.option_d_en },
                ];
                return (
                  <div
                    key={q.id}
                    className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                        {`Q${idx + 1} · Chapter ${q.chapter_number || ''}`}
                      </p>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-white ${
                          isLocked ? 'bg-amber-600' : 'bg-emerald-700'
                        }`}
                      >
                        {isLocked ? 'Premium ₹49' : 'FREE'}
                      </span>
                    </div>
                    <h3 className="font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words sm:text-base">
                      <span className="mr-1.5 text-[#F6DC8C]">
                        {isEnSubj ? 'Question:' : 'प्रश्न:'}
                      </span>
                      {isEnSubj ? q.question_en || q.question_hi : q.question_hi || q.question_en}
                    </h3>

                    {isLocked ? (
                      <button
                        type="button"
                        onClick={onOpenPremium}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock for ₹49')}</span>
                      </button>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {opts.map((opt) => {
                            const isPicked = picked === opt.k;
                            const isRight = q.correct_option === opt.k;
                            let cls =
                              'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60';
                            if (picked) {
                              if (isRight) {
                                cls = 'border-emerald-600 bg-emerald-700 text-white';
                              } else if (isPicked && !isRight) {
                                cls = 'border-rose-600 bg-rose-700 text-white';
                              }
                            }
                            return (
                              <button
                                key={opt.k}
                                type="button"
                                disabled={Boolean(picked)}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt.k }))
                                }
                                className={`min-h-[46px] w-full rounded-xl border px-3.5 py-2.5 text-left font-sans text-xs font-semibold leading-relaxed break-words transition-colors sm:text-sm ${cls}`}
                              >
                                <span className="mr-2 font-bold">{opt.k}.</span>
                                {lang === 'en' ? opt.en : opt.hi}
                              </button>
                            );
                          })}
                        </div>
                        <div className="rounded-xl border border-emerald-500/45 bg-[#071124] p-3.5 font-sans text-xs leading-relaxed text-[#E2E8F0] break-words">
                          <strong className="text-[#F6DC8C]">
                            {picked
                              ? picked === q.correct_option
                                ? t(lang, `सही! उत्तर: ${q.correct_option} — `, `Correct! Answer: ${q.correct_option} — `)
                                : t(lang, `गलत — सही उत्तर: ${q.correct_option} — `, `Wrong — Answer: ${q.correct_option} — `)
                              : t(lang, `उत्तर: ${q.correct_option} — `, `Answer: ${q.correct_option} — `)}
                          </strong>
                          {lang === 'en' ? q.explanation_en : q.explanation_hi}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 5-Year PYQ Section (shown in PYQ tab AND below any opened chapter) */}
          {(tab === 'pyq' || (selectedChapterId !== null && tab !== 'chapters')) && (
            <div className={`space-y-5 ${tab !== 'pyq' ? 'mt-6 border-t border-[#1E3766] pt-6' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-[#E8BE59]" />
                  <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                    {activeChapter
                      ? `5 Varsh PYQ — Ch ${activeChapter.chapter_number}: ${lang === 'en' ? activeChapter.title_en : activeChapter.title_hi}`
                      : `5 Varsh PYQ — ${lang === 'en' ? subject.name_en : subject.name_hi}`}
                  </h2>
                </div>
                <span className="rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-[11px] font-bold text-[#C7C4B8]">
                  {`Total: ${pyqItems.length}`}
                </span>
              </div>

              {[2026, 2025, 2024, 2023, 2022].map((yr) => {
                const yearItems = pyqItems.filter((item) => Number(item.year) === yr);
                return (
                  <section
                    key={yr}
                    className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
                      <h3 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                        {`${yr} PYQ`}
                      </h3>
                      <span className="rounded-md bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
                        {`${yearItems.length} Prashn`}
                      </span>
                    </div>

                    {yearItems.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] px-4 py-6 text-center">
                        <p className="text-sm font-bold text-[#F6DC8C]">Jald Aa Raha Hai</p>
                        <p className="mt-1 text-xs text-[#959BB0]">
                          {`${yr} ke PYQ jald hi is chapter me jode jayenge.`}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {yearItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="rounded-lg border border-[#D9A93E]/45 bg-[#0B1830] px-2.5 py-1 text-[11px] font-bold leading-snug text-[#F6DC8C]">
                                {`Prashn ${idx + 1} · UP Board ${item.year} · ${item.marks} Marks`}
                              </span>
                              <span
                                className={`shrink-0 rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-white ${
                                  item.locked ? 'bg-amber-600' : 'bg-emerald-700'
                                }`}
                              >
                                {item.locked ? 'Premium ₹49' : 'FREE'}
                              </span>
                            </div>
                            <h4 className="font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words sm:text-base">
                              <span className="mr-1.5 text-[#F6DC8C]">
                                {lang === 'en' ? 'Question:' : 'प्रश्न:'}
                              </span>
                              {lang === 'en' ? item.question_en || item.question_hi : item.question_hi}
                            </h4>
                            {item.locked ? (
                              <button
                                type="button"
                                onClick={onOpenPremium}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                              >
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                                <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock Answer - ₹49')}</span>
                              </button>
                            ) : (
                              <div className="space-y-3">
                                {item.photo_url && (
                                  <div className="overflow-hidden rounded-xl border border-[#1E3766] bg-[#0B1830] p-2">
                                    <img
                                      src={item.photo_url}
                                      alt={item.question_hi}
                                      loading="lazy"
                                      className="max-h-96 w-full rounded-lg object-contain"
                                    />
                                  </div>
                                )}
                                {item.pdf_url && (
                                  <div className="flex flex-wrap gap-2">
                                    <a
                                      href={item.pdf_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <FileText className="h-3.5 w-3.5" />
                                      <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                                    </a>
                                  </div>
                                )}
                                <div className="rounded-xl border border-emerald-500/45 bg-[#0B1830] p-4 font-sans text-sm leading-7 text-[#F4F1E8] whitespace-pre-wrap break-words">
                                  <span className="mr-1.5 font-extrabold text-emerald-300">
                                    {lang === 'en' ? 'Answer:' : 'उत्तर:'}
                                  </span>
                                  {lang === 'en' ? item.answer_en || item.answer_hi : item.answer_hi}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Admin-Only Inline + ADD PYQ & DELETE PYQ Buttons Inside Year Box */}
                    {isAdmin && (
                      <AdminInlinePyqYearControls
                        isAdmin={isAdmin}
                        classLevel="12"
                        subjectId={subject.id}
                        chapterId={activeChapter ? activeChapter.id : null}
                        year={yr}
                        items={yearItems.map((q) => ({
                          id: q.id,
                          label: lang === 'en' ? q.question_en || q.question_hi : q.question_hi,
                          hasPhoto: Boolean(q.photo_url),
                          hasPdf: Boolean(q.pdf_url || q.pdf_filename),
                        }))}
                        onChanged={() => void loadData()}
                      />
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      <Class12PdfReaderModal
        open={readerChapterId !== null}
        subjectId={subject.id}
        chapterId={readerChapterId}
        lang={lang}
        onClose={() => setReaderChapterId(null)}
        onOpenPremium={onOpenPremium}
      />

      {uploadedPdfModal && (
        <PdfViewerModal
          externalUrl={uploadedPdfModal.externalUrl}
          title={uploadedPdfModal.title}
          lang={lang}
          onClose={() => setUploadedPdfModal(null)}
        />
      )}
    </div>
  );
}
