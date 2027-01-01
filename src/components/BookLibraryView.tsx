import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Crown,
  ExternalLink,
  Eye,
  FileArchive,
  FileText,
  HelpCircle,
  Library,
  Lock,
  Search,
  Upload,
} from 'lucide-react';
import type {
  AdminPdfUploadPreset,
  ChapterItem,
  CmsPdfItem,
  Language,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { ACADEMIC_SESSION, SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import {
  getOfficialBooksForSubject,
  isAuthorizedOfficialUrl,
  isBlankNcertPortalUrl,
  NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS,
} from '../data/textbookCatalog.ts';
import { apiRequest, buildPdfUrl, getSafeFirebaseStoragePdfUrl, t } from '../lib/api.ts';
import { getSubjectContentLang, pickPdfForLang, toNcertEnglishUrl } from '../lib/langText.ts';
import { SubjectArtwork } from './SubjectArtwork.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { OfficialTextbookCatalogSection } from './OfficialTextbookCatalogSection.tsx';
import {
  notifyBookComingSoonAndOpenNotes,
  resolveSafeBookPdfUrl,
} from '../lib/openExternalBook.ts';
import {
  subscribeChaptersFromFirestore,
  subscribeCmsPdfsFromFirestore,
  subscribeDeletedItemsFromFirestore,
} from '../lib/firestoreAdminContent.ts';

export interface SubjectBookSummary {
  subject_id: SubjectId;
  total_chapters: number;
  complete_book_uploaded: boolean;
  complete_book_count: number;
  chapter_book_pdfs_count: number;
  total_book_pdfs: number;
  notes_chapters_covered: number;
  total_notes_count: number;
  qa_chapters_covered: number;
  total_qa_count: number;
  pyq_papers_count?: number;
  total_subject_pdfs: number;
  complete_book_pdf: CmsPdfItem | null;
  complete_book_pdfs?: CmsPdfItem[];
  bookPdfUrl?: string | null;
}

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenSubjectTab: (
    subjectId: SubjectId,
    tab: 'syllabus' | 'books' | 'notes' | 'qa' | 'papers',
    chapterId?: number | 'all'
  ) => void;
  onOpenPyq?: () => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
  onOpenAdminUpload?: (preset: Omit<AdminPdfUploadPreset, 'nonce'>) => void;
}

export function BookLibraryView({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenSubjectTab,
  onOpenPyq,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
  onOpenAdminUpload,
}: Props) {
  const [baseSummaries, setBaseSummaries] = useState<SubjectBookSummary[]>([]);
  const [baseChapters, setBaseChapters] = useState<ChapterItem[]>([]);
  const [basePdfs, setBasePdfs] = useState<CmsPdfItem[]>([]);
  const [fsChapters, setFsChapters] = useState<ChapterItem[]>([]);
  const [fsPdfs, setFsPdfs] = useState<CmsPdfItem[]>([]);
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pdfModal, setPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    title: string;
  } | null>(null);

  const canAccessPremium =
    user?.role === 'admin' || user?.subscription_status === 'active';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const cacheBust = Date.now();
    Promise.all([
      apiRequest<{ summaries: SubjectBookSummary[] }>(`/api/book-library/summary?t=${cacheBust}`, { cache: 'no-store' }),
      apiRequest<{ chapters: ChapterItem[] }>(`/api/chapters?t=${cacheBust}`, { cache: 'no-store' }).catch(() => ({ chapters: [] as ChapterItem[] })),
      apiRequest<{ pdfs: CmsPdfItem[] }>(`/api/pdfs-library?t=${cacheBust}`, { cache: 'no-store' }).catch(() => ({ pdfs: [] as CmsPdfItem[] })),
    ])
      .then(([sumRes, chRes, pdfRes]) => {
        if (!cancelled) {
          setBaseSummaries(sumRes.summaries || []);
          setBaseChapters(chRes.chapters || []);
          setBasePdfs(pdfRes.pdfs || []);
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || t(lang, 'पुस्तक लाइब्रेरी लोड करने में त्रुटि आई।', 'Failed to load book library.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.subscription_status, user?.role]);

  useEffect(() => {
    const unsubDel = subscribeDeletedItemsFromFirestore(setDeletedKeys);
    const unsubCh = subscribeChaptersFromFirestore(setFsChapters);
    const unsubPdf = subscribeCmsPdfsFromFirestore(canAccessPremium, setFsPdfs);
    return () => {
      unsubDel();
      unsubCh();
      unsubPdf();
    };
  }, [canAccessPremium]);

  const allChapters = useMemo(() => {
    const map = new Map<number, ChapterItem>();
    for (const c of baseChapters) {
      if (!deletedKeys.has(`chapter:${c.id}`) && !deletedKeys.has(`subject:${c.subject_id}`)) {
        map.set(c.id, c);
      }
    }
    for (const c of fsChapters) {
      if (!deletedKeys.has(`chapter:${c.id}`) && !deletedKeys.has(`subject:${c.subject_id}`)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.chapter_number - b.chapter_number);
  }, [baseChapters, fsChapters, deletedKeys]);

  const publishedPdfs = useMemo(() => {
    const map = new Map<number, CmsPdfItem>();
    for (const p of basePdfs) {
      if (!deletedKeys.has(`cms_pdf:${p.id}`) && !deletedKeys.has(`subject:${p.subject}`)) {
        map.set(p.id, p);
      }
    }
    for (const p of fsPdfs) {
      if (!deletedKeys.has(`cms_pdf:${p.id}`) && !deletedKeys.has(`subject:${p.subject}`)) {
        const locked = p.is_premium === 1 && !canAccessPremium;
        map.set(p.id, { ...p, locked });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }, [basePdfs, fsPdfs, deletedKeys, canAccessPremium]);

  const summaries = useMemo(() => {
    return baseSummaries.map((sum) => {
      const subjectChapters = allChapters.filter((c) => c.subject_id === sum.subject_id);
      const subjectPdfs = publishedPdfs.filter((p) => p.subject === sum.subject_id);
      const completeBookPdfs = subjectPdfs.filter(
        (p) => p.content_type === 'book' && p.chapter_id === null
      );
      const chapterBookPdfs = subjectPdfs.filter(
        (p) => p.content_type === 'book' && p.chapter_id !== null
      );
      const hasAnyLivePdfDelta = fsPdfs.length > 0 || fsChapters.length > 0 || deletedKeys.size > 0;
      if (!hasAnyLivePdfDelta) return sum;
      const mergedCompleteBookPdfs =
        completeBookPdfs.length > 0
          ? completeBookPdfs
          : sum.complete_book_pdf && !deletedKeys.has(`cms_pdf:${sum.complete_book_pdf.id}`)
            ? [sum.complete_book_pdf]
            : [];
      const completeBookPdf = mergedCompleteBookPdfs[0] || null;
      const completeCount =
        basePdfs.length > 0
          ? mergedCompleteBookPdfs.length
          : Math.max(
              mergedCompleteBookPdfs.length,
              sum.complete_book_pdf && deletedKeys.has(`cms_pdf:${sum.complete_book_pdf.id}`)
                ? 0
                : sum.complete_book_count
            );
      const fsSubjectChapterBookExtra = fsPdfs.filter(
        (p) =>
          p.subject === sum.subject_id &&
          p.content_type === 'book' &&
          p.chapter_id !== null &&
          !deletedKeys.has(`cms_pdf:${p.id}`) &&
          !deletedKeys.has(`subject:${p.subject}`) &&
          !basePdfs.some((bp) => bp.id === p.id)
      ).length;
      const chapterBookCount =
        basePdfs.length > 0
          ? chapterBookPdfs.length
          : Math.max(0, sum.chapter_book_pdfs_count + fsSubjectChapterBookExtra);
      const fsSubjectExtra = fsPdfs.filter(
        (p) =>
          p.subject === sum.subject_id &&
          !deletedKeys.has(`cms_pdf:${p.id}`) &&
          !deletedKeys.has(`subject:${p.subject}`) &&
          !basePdfs.some((bp) => bp.id === p.id)
      ).length;
      const totalSubjectPdfsCount =
        basePdfs.length > 0
          ? subjectPdfs.length
          : Math.max(0, sum.total_subject_pdfs + fsSubjectExtra);
      return {
        ...sum,
        total_chapters: subjectChapters.length > 0 ? subjectChapters.length : sum.total_chapters,
        complete_book_uploaded: Boolean(sum.bookPdfUrl || completeCount > 0),
        complete_book_count: completeCount,
        chapter_book_pdfs_count: chapterBookCount,
        total_book_pdfs: completeCount + chapterBookCount,
        total_subject_pdfs: totalSubjectPdfsCount,
        complete_book_pdf: completeBookPdf,
        complete_book_pdfs: mergedCompleteBookPdfs,
      };
    });
  }, [baseSummaries, allChapters, basePdfs, publishedPdfs, fsPdfs, fsChapters.length, deletedKeys]);

  const summaryMap = useMemo(() => {
    const map = new Map<SubjectId, SubjectBookSummary>();
    for (const s of summaries) {
      map.set(s.subject_id, s);
    }
    return map;
  }, [summaries]);

  const chapterBookPdfMap = useMemo(() => {
    const map = new Map<number, CmsPdfItem[]>();
    for (const pdf of publishedPdfs) {
      if (pdf.content_type === 'book' && pdf.chapter_id) {
        const list = map.get(pdf.chapter_id) || [];
        list.push(pdf);
        map.set(pdf.chapter_id, list);
      }
    }
    return map;
  }, [publishedPdfs]);

  const getEffectiveChapterBookPdf = (ch: ChapterItem): CmsPdfItem | null => {
    const direct = chapterBookPdfMap.get(ch.id);
    if (direct && direct.length > 0) return direct[0];
    if (ch.subject_id === 'english') {
      const unitChNum = NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS[ch.chapter_number];
      if (unitChNum) {
        const unitCh = allChapters.find(
          (item) => item.subject_id === 'english' && item.chapter_number === unitChNum
        );
        if (unitCh) {
          const unitPdfs = chapterBookPdfMap.get(unitCh.id);
          if (unitPdfs && unitPdfs.length > 0) return unitPdfs[0];
        }
      }
    }
    return null;
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleSubjects = useMemo(() => {
    if (!normalizedQuery) return subjects;
    return subjects.filter((s) => {
      const officialTitles = getOfficialBooksForSubject(s.id)
        .map((b) => `${b.titleHi} ${b.titleEn} ${b.roleHi} ${b.roleEn}`)
        .join(' ');
      const subjectMatch =
        `${s.name_hi} ${s.name_en} ${s.code} ${s.book_title_hi} ${s.book_title_en} ${s.tagline_hi} ${s.tagline_en} ${officialTitles}`
          .toLowerCase()
          .includes(normalizedQuery);
      if (subjectMatch) return true;
      return allChapters.some(
        (c) =>
          c.subject_id === s.id &&
          (`${c.title_hi} ${c.title_en} ${c.unit_hi} ${c.unit_en} ${c.chapter_number}`
            .toLowerCase()
            .includes(normalizedQuery))
      );
    });
  }, [subjects, normalizedQuery, allChapters]);

  const matchingChapters = useMemo(() => {
    if (!normalizedQuery) return [];
    return allChapters
      .filter((c) => {
        const sub = SUBJECT_MAP[c.subject_id];
        const haystack = `${c.title_hi} ${c.title_en} ${c.unit_hi} ${c.unit_en} ${c.chapter_number} ${sub?.name_hi || ''} ${sub?.name_en || ''}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
      .slice(0, 24);
  }, [allChapters, normalizedQuery]);

  const totals = useMemo(() => {
    return summaries.reduce(
      (acc, s) => ({
        chapters: acc.chapters + s.total_chapters,
        bookPdfs: acc.bookPdfs + s.total_book_pdfs,
        notes: acc.notes + s.total_notes_count,
        qa: acc.qa + s.total_qa_count,
        pyq: acc.pyq + (s.pyq_papers_count || 0),
      }),
      { chapters: 0, bookPdfs: 0, notes: 0, qa: 0, pyq: 0 }
    );
  }, [summaries]);

  const hasPremiumBookAccess =
    user?.role === 'admin' || user?.subscription_status === 'active';

  const handleLockedClick = () => {
    if (!user) onOpenAuth();
    else onOpenSubscription();
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
              <BookOpen className="h-4 w-4" />
              {t(lang, `UP Board कक्षा 10 डिजिटल बुक लाइब्रेरी · सत्र ${ACADEMIC_SESSION}`, `UP Board Class 10 Digital Book Library · Session ${ACADEMIC_SESSION}`)}
            </span>
            <h1 className="text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {t(
                lang,
                'सभी 6 विषयों की संपूर्ण पुस्तक एवं अध्यायवार PDF लाइब्रेरी',
                'Complete 6-Subject Textbook & Chapter PDF Library'
              )}
            </h1>
            <p className="text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'NCERT Book और हमारी अपलोड की हुई Book के अध्यायवार "Pustak Kholo" लिंक, नोट्स और प्रश्नोत्तर एक स्थान पर।',
                'Browse NCERT Book and our uploaded books, chapter-wise "Open Book PDF" links, notes, and Q&A in one place.'
              )}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center shrink-0">
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(
                  lang,
                  'पुस्तक, विषय या अध्याय नाम से खोजें...',
                  'Search books or chapters by name...'
                )}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
              />
            </div>

            {onOpenPyq && (
              <button
                type="button"
                onClick={onOpenPyq}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C] whitespace-nowrap"
              >
                <FileArchive className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, '5 वर्ष PYQ (2022–2026)', '5-Yr PYQ (2022–2026)')}</span>
              </button>
            )}

            {user?.role === 'admin' && (onOpenAdminUpload || onOpenAdmin) && (
              <button
                type="button"
                onClick={() =>
                  onOpenAdminUpload
                    ? onOpenAdminUpload({
                        subject: 'hindi',
                        chapterId: '',
                        contentType: 'book',
                        mode: 'bulk',
                      })
                    : onOpenAdmin?.()
                }
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <Upload className="h-4 w-4" />
                <span>{t(lang, 'Admin बुक / PDF अपलोड', 'Admin Upload Books')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Real Summary Counts */}
        {!loading && summaries.length > 0 && (
          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#1E3766] pt-5 sm:grid-cols-4">
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'कुल अध्याय', 'Total Chapters')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#F4F1E8]">{totals.chapters}</p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'उपलब्ध बुक PDF', 'Available Book PDFs')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">{totals.bookPdfs}</p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'अध्याय नोट्स सामग्री', 'Chapter Notes Items')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-300">{totals.notes}</p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्रश्नोत्तर संग्रह', 'Q&A Bank Items')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-300">{totals.qa}</p>
            </div>
          </div>
        )}
      </section>

      {loading && (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'सभी 6 विषयों की पुस्तक लाइब्रेरी लोड हो रही है...', 'Loading 6-subject Book Library...')}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* Chapter-by-Chapter Live Search Results Across All 6 Subjects */}
      {!loading && !error && normalizedQuery && (
        <section className="space-y-3 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#F6DC8C] sm:text-base">
              {t(
                lang,
                `"${searchQuery.trim()}" से मेल खाने वाले अध्याय (${matchingChapters.length})`,
                `Matching Chapters for "${searchQuery.trim()}" (${matchingChapters.length})`
              )}
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-semibold text-[#E8BE59] hover:underline"
            >
              {t(lang, 'खोज साफ़ करें', 'Clear Search')}
            </button>
          </div>

          {matchingChapters.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-4 text-xs text-[#959BB0]">
              {t(
                lang,
                'इस नाम से कोई अध्याय या पुस्तक नहीं मिली। कृपया किसी अन्य हिंदी या अंग्रेज़ी शब्द से खोजें।',
                'No chapters match this search. Try another Hindi or English chapter keyword.'
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {matchingChapters.map((ch) => {
                const sub = SUBJECT_MAP[ch.subject_id];
                const chapterPdf = getEffectiveChapterBookPdf(ch);
                return (
                  <div
                    key={`search-ch-${ch.id}`}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#E8BE59]">
                          {sub ? t(lang, sub.name_hi, sub.name_en) : ch.subject_id} · Ch {ch.chapter_number}
                        </span>
                        {chapterPdf ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{t(lang, 'PDF उपलब्ध', 'PDF Ready')}</span>
                          </span>
                        ) : user?.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload?.({
                                subject: ch.subject_id,
                                chapterId: ch.id,
                                contentType: 'book',
                                mode: 'single',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                          >
                            <Upload className="h-3 w-3" />
                            <span>PDF Upload Karo</span>
                          </button>
                        ) : !hasPremiumBookAccess && ch.chapter_number > 1 ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                            <Lock className="h-3 w-3" />
                            <span>Premium - 49</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                            <AlertCircle className="h-3 w-3" />
                            <span>{t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}</span>
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-[#F4F1E8]">
                        {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#959BB0]">
                        {t(getSubjectContentLang(ch.subject_id, lang), ch.unit_hi, ch.unit_en)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#1E3766] pt-2.5">
                      {chapterPdf && (chapterPdf.locked || (!hasPremiumBookAccess && ch.chapter_number !== 1)) ? (
                        <button
                          type="button"
                          onClick={handleLockedClick}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                        </button>
                      ) : chapterPdf ? (() => {
                        const pickedChapterPdf = pickPdfForLang(chapterPdf, lang);
                        const openUrl =
                          (pickedChapterPdf.externalUrl
                            ? getSafeFirebaseStoragePdfUrl(pickedChapterPdf.externalUrl)
                            : null) ||
                          (pickedChapterPdf.filename ? buildPdfUrl(pickedChapterPdf.filename, 'view') : null);
                        return (
                          <>
                            {openUrl ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const chTitle = `${ch.chapter_number}. ${t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}`;
                                  const safeUrl = resolveSafeBookPdfUrl(chapterPdf.bookPdfUrl || openUrl);
                                  if (safeUrl) {
                                    setPdfModal({
                                      filename: pickedChapterPdf.filename || '',
                                      externalUrl: safeUrl,
                                      title: chTitle,
                                    });
                                  } else {
                                    notifyBookComingSoonAndOpenNotes(
                                      () => onOpenSubjectTab(ch.subject_id, 'syllabus', ch.id),
                                      chTitle,
                                    );
                                  }
                                }}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>{t(lang, 'Book PDF Kholo', 'Open Book PDF')}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: pickedChapterPdf.filename || '',
                                    externalUrl: chapterPdf.bookPdfUrl || pickedChapterPdf.externalUrl,
                                    title: `${ch.chapter_number}. ${t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}`,
                                  })
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <BookOpen className="h-3.5 w-3.5" />
                                <span>{t(lang, 'Book PDF Kholo', 'Open Book PDF')}</span>
                              </button>
                            )}
                          </>
                        );
                      })() : !hasPremiumBookAccess && ch.chapter_number > 1 ? (
                        <button
                          type="button"
                          onClick={handleLockedClick}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                        </button>
                      ) : user?.role === 'admin' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAdminUpload?.({
                              subject: ch.subject_id,
                              chapterId: ch.id,
                              contentType: 'book',
                              mode: 'single',
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2.5 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>PDF Upload Karo</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex min-h-[36px] cursor-not-allowed items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-200"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-amber-300" />
                          <span>{t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(ch.subject_id, 'books', ch.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{t(lang, 'अध्याय खोलें', 'Open Chapter')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(ch.subject_id, 'qa', ch.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-sky-300 hover:border-sky-400"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{t(lang, 'Q&A', 'Q&A')}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Six Subject Digital Library Cards */}
      {!loading && !error && (
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visibleSubjects.map((subject, idx) => {
            const sum = summaryMap.get(subject.id);
            const officialCatalogBooks = getOfficialBooksForSubject(subject.id);
            const totalChapters = sum?.total_chapters || 0;
            const rawCompleteBookPdfs =
              sum?.complete_book_pdfs && sum.complete_book_pdfs.length > 0
                ? sum.complete_book_pdfs
                : sum?.complete_book_pdf
                  ? [sum.complete_book_pdf]
                  : [];
            const completeBookPdfs =
              subject.id === 'hindi'
                ? rawCompleteBookPdfs.filter((cb) => {
                    const picked = pickPdfForLang(cb, lang);
                    const safeUrl = resolveSafeBookPdfUrl(
                      cb.bookPdfUrl || cb.storage_url || picked.externalUrl || null,
                    );
                    const hasFn = Boolean(picked.filename && picked.filename !== 'LOCKED_PREMIUM');
                    if (!safeUrl && !hasFn) return false;
                    return (
                      (cb.file_size_bytes || 0) > 0 ||
                      Boolean(safeUrl && safeUrl.includes('supabase.co'))
                    );
                  })
                : rawCompleteBookPdfs;
            const unifiedBookPdfUrl = sum?.bookPdfUrl || null;
            const completeBookUploaded = Boolean(unifiedBookPdfUrl || completeBookPdfs.length > 0 || sum?.complete_book_uploaded);
            const chapterBookCount = sum?.chapter_book_pdfs_count || 0;
            const notesCount = sum?.total_notes_count || 0;
            const qaCount = sum?.total_qa_count || 0;
            const totalSubjectPdfs = sum?.total_subject_pdfs || 0;
            const bookCompletionPct = completeBookUploaded
              ? 100
              : totalChapters > 0
                ? Math.min(99, Math.round((chapterBookCount / totalChapters) * 100))
                : 0;

            return (
              <article
                key={subject.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830] transition-all hover:border-[#D9A93E]/60"
              >
                <SubjectArtwork subject={subject} className="h-40 w-full" />

                <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular font-semibold text-[#E8BE59]">
                        0{idx + 1} · {t(lang, `कोड ${subject.code}`, `Code ${subject.code}`)}
                      </span>
                      {completeBookUploaded ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/60 px-2.5 py-0.5 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t(lang, 'Complete Book Ready', 'Complete Book Ready')}
                        </span>
                      ) : chapterBookCount > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-950/60 px-2.5 py-0.5 font-semibold text-sky-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {t(lang, `${chapterBookCount} Chapter PDFs Uplabdh`, `${chapterBookCount} Chapter PDFs Ready`)}
                        </span>
                      ) : user?.role === 'admin' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAdminUpload?.({
                              subject: subject.id,
                              chapterId: '',
                              contentType: 'book',
                              mode: 'single',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>PDF Upload Karo</span>
                        </button>
                      ) : !hasPremiumBookAccess && totalChapters > 1 ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                          <Lock className="h-3.5 w-3.5" />
                          <span>Premium - 49</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                          <AlertCircle className="h-3.5 w-3.5" />
                          {t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}
                        </span>
                      )}
                    </div>

                    <h2 className="text-xl font-bold text-[#F4F1E8]">
                      {lang === 'hi' ? `${subject.name_hi} (${subject.name_en})` : `${subject.name_en} (${subject.name_hi})`}
                    </h2>
                    <p className="text-xs font-semibold text-[#F6DC8C]">
                      {t(lang, subject.book_title_hi, subject.book_title_en)}
                    </p>
                    <p className="text-xs leading-relaxed text-[#C7C4B8]">
                      {t(lang, subject.tagline_hi, subject.tagline_en)}
                    </p>

                    {/* Official Prescribed Books Catalogue List */}
                    <div className="rounded-xl border border-[#1E3766]/90 bg-[#071124] p-3 space-y-2">
                      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#959BB0]">
                        <Library className="h-3 w-3 text-[#E8BE59]" />
                        <span>
                          {t(
                            lang,
                            `आधिकारिक पुस्तक सूची (${officialCatalogBooks.length})`,
                            `Official Textbook Catalogue (${officialCatalogBooks.length})`
                          )}
                        </span>
                      </p>
                      <div className="space-y-2">
                        {officialCatalogBooks.map((book) => {
                          const canOpenOfficial = isAuthorizedOfficialUrl(book.officialPortalUrl);
                          const portalIsBlankNcert = isBlankNcertPortalUrl(book.officialPortalUrl);
                          const uploadedBookForCard =
                            completeBookPdfs[0] ||
                            allChapters
                              .filter((c) => c.subject_id === subject.id)
                              .map((c) => getEffectiveChapterBookPdf(c))
                              .find((p): p is CmsPdfItem => Boolean(p)) ||
                            null;
                          return (
                            <div
                              key={book.id}
                              className="space-y-1.5 rounded-lg border border-[#1E3766]/70 bg-[#0B1830] p-2.5 text-[11px]"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="font-semibold text-[#E6E2D6] leading-snug">
                                  {t(lang, book.titleHi, book.titleEn)}
                                </span>
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    book.officialPdfAvailable || uploadedBookForCard
                                      ? 'bg-emerald-950/70 text-emerald-300'
                                      : 'bg-amber-950/70 text-amber-300'
                                  }`}
                                >
                                  {uploadedBookForCard
                                    ? 'Hamari Upload ki hui Book'
                                    : book.officialPdfAvailable
                                      ? 'NCERT Book'
                                      : t(lang, 'अनुपलब्ध', 'Unavailable')}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {uploadedBookForCard ? (
                                  uploadedBookForCard.locked && !hasPremiumBookAccess ? (
                                    <button
                                      type="button"
                                      onClick={handleLockedClick}
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#D9A93E]/90 px-2.5 text-[10px] font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                                    >
                                      <Lock className="h-3 w-3" />
                                      <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                    </button>
                                  ) : (() => {
                                    const picked = pickPdfForLang(uploadedBookForCard, lang);
                                    const directUrl =
                                      (uploadedBookForCard.bookPdfUrl && !isBlankNcertPortalUrl(uploadedBookForCard.bookPdfUrl)
                                        ? uploadedBookForCard.bookPdfUrl
                                        : null) ||
                                      (picked.externalUrl && !isBlankNcertPortalUrl(picked.externalUrl)
                                        ? picked.externalUrl.startsWith('/api/') || picked.externalUrl.startsWith('/assets/')
                                          ? picked.externalUrl
                                          : getSafeFirebaseStoragePdfUrl(picked.externalUrl)
                                        : null) ||
                                      (picked.filename && picked.filename !== 'LOCKED_PREMIUM'
                                        ? buildPdfUrl(picked.filename, 'view')
                                        : null);
                                    return resolveSafeBookPdfUrl(directUrl) ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPdfModal({
                                            filename: '',
                                            externalUrl: resolveSafeBookPdfUrl(directUrl),
                                            title: t(lang, book.titleHi, book.titleEn),
                                          })
                                        }
                                        className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-md bg-[#D9A93E]/90 px-2.5 text-[10px] font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                                      >
                                        <BookOpen className="h-3 w-3" />
                                        <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          notifyBookComingSoonAndOpenNotes(
                                            () => onOpenSubjectTab(subject.id, 'notes', 'all'),
                                            t(lang, book.titleHi, book.titleEn),
                                          )
                                        }
                                        className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/30 px-2.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-900/40"
                                      >
                                        <AlertCircle className="h-3 w-3 text-amber-300" />
                                        <span>{t(lang, 'Book jald aa rahi hai, Notes padho', 'Book jald aa rahi hai, Notes padho')}</span>
                                      </button>
                                    );
                                  })()
                                ) : resolveSafeBookPdfUrl(unifiedBookPdfUrl) ? (
                                  !hasPremiumBookAccess ? (
                                    <button
                                      type="button"
                                      onClick={handleLockedClick}
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-md bg-[#D9A93E]/90 px-2.5 text-[10px] font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                                    >
                                      <Lock className="h-3 w-3" />
                                      <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPdfModal({
                                          filename: '',
                                          externalUrl: resolveSafeBookPdfUrl(unifiedBookPdfUrl),
                                          title: t(lang, book.titleHi, book.titleEn),
                                        })
                                      }
                                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-md bg-[#D9A93E]/90 px-2.5 text-[10px] font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                                    >
                                      <BookOpen className="h-3 w-3" />
                                      <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                    </button>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      notifyBookComingSoonAndOpenNotes(
                                        () => onOpenSubjectTab(subject.id, 'notes', 'all'),
                                        t(lang, book.titleHi, book.titleEn),
                                      )
                                    }
                                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/30 px-2.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-900/40"
                                  >
                                    <BookOpen className="h-3 w-3 text-amber-300" />
                                    <span>{t(lang, 'Book jald aa rahi hai, Notes padho', 'Book jald aa rahi hai, Notes padho')}</span>
                                  </button>
                                )}
                                <span className="font-mono-tabular text-[10px] text-[#959BB0]">
                                  {book.chapters.filter((c) => c.available).length}/{book.chapters.length}{' '}
                                  {t(lang, 'अध्याय', 'ch')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Honest Book PDF Completion Progress */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#959BB0]">
                        {t(lang, 'अध्याय पुस्तक PDF कवरेज', 'Chapter Book PDF Coverage')}
                      </span>
                      <span className={`font-mono-tabular font-bold ${bookCompletionPct === 100 ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {chapterBookCount}/{totalChapters} · {t(lang, `${totalSubjectPdfs} PDF`, `${totalSubjectPdfs} PDFs`)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#071124]">
                      <div
                        className={`h-full transition-all ${bookCompletionPct === 100 ? 'bg-emerald-400' : 'bg-[#D9A93E]'}`}
                        style={{ width: `${bookCompletionPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Subject Library Coverage Grid — Distinct taller cards with 2-line labels */}
                  <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                    <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                      <p className="font-semibold leading-snug text-[#959BB0] break-words">
                        {t(lang, 'कुल अध्याय', 'All Chapters')}
                      </p>
                      <p className="mt-1 font-mono-tabular text-base font-extrabold leading-none text-[#F4F1E8]">
                        {totalChapters}
                      </p>
                    </div>
                    <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                      <p className="font-semibold leading-snug text-[#959BB0] break-words">
                        {t(lang, 'अध्याय बुक PDFs', 'Chapter Book PDFs')}
                      </p>
                      <p className={`mt-1 font-mono-tabular text-base font-extrabold leading-none ${chapterBookCount > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {chapterBookCount}/{totalChapters}
                      </p>
                    </div>
                    <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                      <p className="font-semibold leading-snug text-[#959BB0] break-words">
                        {t(lang, 'अध्याय नोट्स', 'Chapter Notes')}
                      </p>
                      <p className="mt-1 font-mono-tabular text-base font-extrabold leading-none text-[#E8BE59]">
                        {notesCount}
                      </p>
                    </div>
                    <div className="flex min-h-[68px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                      <p className="font-semibold leading-snug text-[#959BB0] break-words">
                        {t(lang, 'अभ्यास प्रश्नोत्तर', 'Q&A Bank')}
                      </p>
                      <p className="mt-1 font-mono-tabular text-base font-extrabold leading-none text-sky-400">
                        {qaCount}
                      </p>
                    </div>
                  </div>

                  {/* Exact 3-State Book PDF Section: Complete Book -> Chapter PDFs -> PDF Uplabdh Nahi */}
                  {completeBookPdfs.length > 0 ? (
                    <div className="space-y-2.5 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3">
                      <p className="text-[11px] font-bold text-emerald-300">
                        {t(
                          lang,
                          `संपूर्ण पुस्तक PDF (${completeBookPdfs.length})`,
                          `Complete Book PDF (${completeBookPdfs.length})`
                        )}
                      </p>
                      {completeBookPdfs.map((cb) => {
                        const pickedCb = pickPdfForLang(cb, lang);
                        const resolvedExternalUrl = cb.bookPdfUrl || pickedCb.externalUrl;
                        return (
                        <div key={`cb-${cb.id}`} className="space-y-1.5 border-t border-emerald-500/20 pt-2 first:border-t-0 first:pt-0">
                          <p className="truncate text-xs font-bold text-emerald-100" title={pickedCb.title}>
                            {pickedCb.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            {cb.locked || !hasPremiumBookAccess ? (
                              <button
                                type="button"
                                onClick={handleLockedClick}
                                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 text-xs font-bold text-[#071124]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>{user ? t(lang, '₹49 अनलॉक पुस्तक', 'Unlock Book ₹49') : t(lang, 'लॉगिन करें', 'Login')}</span>
                              </button>
                            ) : (() => {
                              const directCbUrl =
                                (resolvedExternalUrl && !isBlankNcertPortalUrl(resolvedExternalUrl)
                                  ? resolvedExternalUrl.startsWith('/api/') || resolvedExternalUrl.startsWith('/assets/')
                                    ? resolvedExternalUrl
                                    : getSafeFirebaseStoragePdfUrl(resolvedExternalUrl)
                                  : null) ||
                                (pickedCb.filename && pickedCb.filename !== 'LOCKED_PREMIUM'
                                  ? buildPdfUrl(pickedCb.filename, 'view')
                                  : null);
                              return resolveSafeBookPdfUrl(directCbUrl) ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename:
                                        pickedCb.filename && pickedCb.filename !== 'LOCKED_PREMIUM'
                                          ? pickedCb.filename
                                          : '',
                                      externalUrl: resolveSafeBookPdfUrl(directCbUrl),
                                      title: t(lang, cb.title, cb.title_en || cb.title),
                                    })
                                  }
                                  className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-2.5 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
                                >
                                  <BookOpen className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'Complete Book - Pustak Kholo', 'Complete Book - Open Book')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    notifyBookComingSoonAndOpenNotes(
                                      () => onOpenSubjectTab(subject.id, 'notes', 'all'),
                                      t(lang, cb.title, cb.title_en || cb.title),
                                    )
                                  }
                                  className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/40"
                                >
                                  {t(lang, 'Book jald aa rahi hai, Notes padho', 'Book jald aa rahi hai, Notes padho')}
                                </button>
                              );
                            })()}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  ) : unifiedBookPdfUrl && !isBlankNcertPortalUrl(unifiedBookPdfUrl) ? (
                    <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3">
                      <p className="text-[11px] font-bold text-emerald-300">
                        {t(lang, 'संपूर्ण पुस्तक PDF उपलब्ध', 'Complete Book PDF Ready')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {!hasPremiumBookAccess ? (
                          <button
                            type="button"
                            onClick={handleLockedClick}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 text-xs font-bold text-[#071124]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>{user ? t(lang, '₹49 अनलॉक पुस्तक', 'Unlock Book ₹49') : t(lang, 'लॉगिन करें', 'Login')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const safeUrl = resolveSafeBookPdfUrl(unifiedBookPdfUrl);
                              const titleText = t(lang, subject.name_hi, subject.name_en);
                              if (safeUrl) {
                                setPdfModal({
                                  filename: '',
                                  externalUrl: safeUrl,
                                  title: titleText,
                                });
                              } else {
                                notifyBookComingSoonAndOpenNotes(
                                  () => onOpenSubjectTab(subject.id, 'notes', 'all'),
                                  titleText,
                                );
                              }
                            }}
                            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-2.5 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>{t(lang, 'Complete Book - Pustak Kholo', 'Complete Book - Open Book')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : chapterBookCount > 0 ? (
                    <div className="flex flex-col gap-2 rounded-xl border border-sky-500/35 bg-sky-950/20 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sky-200">
                          {t(lang, 'अध्याय पुस्तक PDFs उपलब्ध:', 'Chapter Book PDFs Ready:')}
                        </span>
                        <span className="font-mono-tabular font-bold text-emerald-300">
                          {chapterBookCount}/{totalChapters}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenSubjectTab(subject.id, 'books')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{t(lang, `Chapter PDF Kholo (${chapterBookCount})`, `Open Chapter PDFs (${chapterBookCount})`)}</span>
                        </button>
                        {user?.role === 'admin' && onOpenAdminUpload && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload({
                                subject: subject.id,
                                chapterId: '',
                                contentType: 'book',
                                mode: 'single',
                              })
                            }
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>{t(lang, 'अपलोड', 'Upload')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#C7C4B8]">
                          {t(lang, 'पुस्तक PDF:', 'Book PDF:')}
                        </span>
                        {user?.role === 'admin' ? (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload?.({
                                subject: subject.id,
                                chapterId: '',
                                contentType: 'book',
                                mode: 'single',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                          >
                            <Upload className="h-3 w-3" />
                            <span>PDF Upload Karo</span>
                          </button>
                        ) : !hasPremiumBookAccess && totalChapters > 1 ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                            <Lock className="h-3 w-3" />
                            <span>Premium - 49</span>
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-300">
                            {t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenSubjectTab(subject.id, 'books')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D9A93E]/45 bg-[#0B1830] px-3 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>{t(lang, 'अध्याय नोट्स देखें', 'Open Chapter Notes')}</span>
                        </button>
                        {user?.role === 'admin' && onOpenAdminUpload && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload({
                                subject: subject.id,
                                chapterId: '',
                                contentType: 'book',
                                mode: 'single',
                              })
                            }
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>{t(lang, 'अपलोड', 'Upload')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Subject Quick Section Actions */}
                  <div className="space-y-2 border-t border-[#1E3766] pt-3">
                    <button
                      type="button"
                      onClick={() => onOpenSubjectTab(subject.id, 'books')}
                      className="flex min-h-[44px] w-full items-center justify-between rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                    >
                      <span className="inline-flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        <span>{t(lang, 'पुस्तकें, अध्याय PDFs व नोट्स खोलें', 'Open Books, Chapters & PDFs')}</span>
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(subject.id, 'syllabus')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-1.5 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                      >
                        <ClipboardList className="h-3 w-3 text-[#E8BE59]" />
                        <span>{t(lang, 'अध्याय', 'Chapters')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(subject.id, 'notes')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-1.5 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                      >
                        <BookOpen className="h-3 w-3 text-emerald-300" />
                        <span>{t(lang, 'नोट्स', 'Notes')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(subject.id, 'qa')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-1.5 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                      >
                        <HelpCircle className="h-3 w-3 text-sky-300" />
                        <span>{t(lang, 'Q&A', 'Q&A')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSubjectTab(subject.id, 'papers')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-1.5 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                      >
                        <FileArchive className="h-3 w-3 text-amber-300" />
                        <span>{t(lang, 'PYQ', 'PYQ')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Full Interactive Official Textbook Catalogue (UPMSP & NCERT Authorized Links) */}
      <OfficialTextbookCatalogSection
        lang={lang}
        subjects={subjects}
        isAdmin={user?.role === 'admin'}
        hasPremium={user?.subscription_status === 'active'}
        onLockedClick={handleLockedClick}
      />

      {/* Dedicated Separate 5-Year Previous Year Questions (2022–2026) Quick Launcher */}
      {onOpenPyq && (
        <section className="flex flex-col gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
              <FileArchive className="h-4 w-4" />
              {t(lang, 'अलग 5-वर्षीय PYQ अनुभाग (2022–2026)', 'Separate 5-Year Previous Year Questions (2022–2026)')}
            </span>
            <h2 className="text-lg font-bold text-[#F4F1E8]">
              {t(
                lang,
                'पिछले 5 वर्षों के बोर्ड प्रश्न-पत्र एवं अध्यायवार PYQ बैंक',
                '5-Year Board Question Papers & Verified PYQ Archive'
              )}
            </h2>
            <p className="text-xs text-[#C7C4B8]">
              {totals.pyq > 0
                ? t(
                    lang,
                    `${totals.pyq} सत्यापित प्रश्न-पत्र PDF प्रकाशित हैं। शेष अनुपलब्ध पेपर "PDF Not Available" के रूप में चिह्नित हैं।`,
                    `${totals.pyq} verified board paper PDF(s) published. Unuploaded years clearly display PDF Not Available.`
                  )
                : t(
                    lang,
                    'केवल एडमिन द्वारा अपलोड किए गए सत्यापित बोर्ड पेपर ही यहाँ दिखाए जाते हैं — बिना अपलोड वाले पेपरों पर "PDF Not Available" दिखता है।',
                    'Only authentic Admin-verified board papers appear here — unuploaded years clearly show PDF Not Available (zero fake papers).'
                  )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenPyq}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
          >
            <FileArchive className="h-4 w-4" />
            <span>{t(lang, '5 Years PYQ खोलें →', 'Open 5-Year PYQ Section →')}</span>
          </button>
        </section>
      )}

      {user?.subscription_status !== 'active' && user?.role !== 'admin' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Crown className="mt-0.5 h-5 w-5 shrink-0 text-[#E8BE59]" />
            <div className="text-xs text-[#C7C4B8]">
              <p className="font-bold text-[#F4F1E8]">
                {t(lang, '₹49 वार्षिक सदस्यता से सभी प्रीमियम पुस्तकें व PDF अनलॉक करें', 'Unlock All Premium Textbooks & Chapter PDFs with ₹49 Annual Plan')}
              </p>
              <p className="mt-0.5">
                {t(lang, 'आधिकारिक NCERT पुस्तकें, पाठ्यक्रम और निःशुल्क PDF बिना भुगतान के सीधे पढ़े जा सकते हैं।', 'Official NCERT textbooks, syllabus chapters, and free PDFs are accessible immediately.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLockedClick}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] shrink-0"
          >
            {!user ? t(lang, 'छात्र लॉगिन / साइनअप', 'Student Login') : t(lang, '₹49 अनलॉक करें', 'Unlock ₹49')}
          </button>
        </div>
      )}

      {pdfModal && (
        <PdfViewerModal
          filename={pdfModal.filename}
          externalUrl={pdfModal.externalUrl}
          title={pdfModal.title}
          lang={lang}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
