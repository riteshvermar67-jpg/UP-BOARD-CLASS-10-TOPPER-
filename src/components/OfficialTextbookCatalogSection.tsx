import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileCheck2,
  FileText,
  Library,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { ChapterItem, CmsPdfItem, Language, SubjectId, SubjectMeta } from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import {
  isAuthorizedOfficialUrl,
  isBlankNcertPortalUrl,
  OFFICIAL_TEXTBOOK_CATALOG,
  UPMSP_OFFICIAL_HOME_URL,
  UPMSP_OFFICIAL_MODEL_PAPER_PAGE_URL,
  UPMSP_OFFICIAL_SYLLABUS_PAGE_URL,
  type OfficialTextbookCatalogEntry,
} from '../data/textbookCatalog.ts';
import { apiRequest, buildPdfUrl, getSafeFirebaseStoragePdfUrl, t } from '../lib/api.ts';
import { toNcertEnglishUrl } from '../lib/langText.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { AdminInlineChapterPdfControls } from './AdminInlineChapterPdfControls.tsx';

interface CatalogApiEntry extends OfficialTextbookCatalogEntry {
  uploadedCompleteBooksCount?: number;
  uploadedChapterBooksCount?: number;
  completeBooks?: CmsPdfItem[];
  chapterBooks?: CmsPdfItem[];
}

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  /** Optional subject lock when rendered inside SubjectDetailView */
  fixedSubjectId?: SubjectId;
  /** Compact heading when embedded inside a subject tab */
  compact?: boolean;
  /** Live CMS PDFs passed from parent (e.g. SubjectDetailView) */
  uploadedPdfs?: CmsPdfItem[];
  /** Chapters list to resolve chapter_id -> chapter_number when needed */
  chapters?: ChapterItem[];
  /** Admin Mode gate for inline ADD / DELETE buttons */
  isAdmin?: boolean;
  /** True when the logged-in student has active Class 10 Premium */
  hasPremium?: boolean;
  /** Optional parent PDF viewer handler */
  onOpenPdf?: (pdf: { filename: string; externalUrl?: string | null; title: string }) => void;
  /** Optional handler when clicking a locked premium chapter PDF */
  onLockedClick?: () => void;
}

export function OfficialTextbookCatalogSection({
  lang,
  subjects = SUBJECTS,
  fixedSubjectId,
  compact = false,
  uploadedPdfs,
  chapters,
  isAdmin = false,
  hasPremium = false,
  onOpenPdf,
  onLockedClick,
}: Props) {
  const canAccessPremiumBooks = Boolean(isAdmin || hasPremium);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(fixedSubjectId || 'all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'unavailable'>('all');
  const [query, setQuery] = useState('');
  const [expandedBooks, setExpandedBooks] = useState<Record<string, boolean>>({});
  const [liveCatalog, setLiveCatalog] = useState<CatalogApiEntry[] | null>(null);
  const [localPdfModal, setLocalPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    title: string;
  } | null>(null);

  const [catalogTick, setCatalogTick] = useState(0);

  useEffect(() => {
    const onChapterPdfUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ classLevel?: string }>).detail;
      if (!detail || detail.classLevel === '10') {
        setCatalogTick((n) => n + 1);
      }
    };
    window.addEventListener('topper:chapter-pdf-updated', onChapterPdfUpdated);
    return () => window.removeEventListener('topper:chapter-pdf-updated', onChapterPdfUpdated);
  }, []);

  useEffect(() => {
    let cancelled = false;
    apiRequest<{ catalog: CatalogApiEntry[] }>(`/api/book-library/catalog?t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!cancelled && Array.isArray(res?.catalog)) {
          setLiveCatalog(res.catalog);
        }
      })
      .catch(() => {
        // Fallback silently to static catalog + parent props if offline
      });
    return () => {
      cancelled = true;
    };
  }, [fixedSubjectId, uploadedPdfs?.length, catalogTick, hasPremium, isAdmin]);

  const chapterNumById = useMemo(() => {
    const map = new Map<number, number>();
    if (Array.isArray(chapters)) {
      for (const ch of chapters) {
        if (ch?.id && ch?.chapter_number) {
          map.set(Number(ch.id), Number(ch.chapter_number));
        }
      }
    }
    return map;
  }, [chapters]);

  const uploadedBookMapBySubject = useMemo(() => {
    const bySubject = new Map<SubjectId, Map<number, CmsPdfItem>>();
    const registerPdf = (pdf: CmsPdfItem) => {
      if (!pdf || pdf.content_type !== 'book') return;
      if (pdf.subject === 'hindi' && !pdf.is_admin_uploaded) return;
      if (!pdf.is_admin_uploaded) return;
      const chNum =
        Number(pdf.chapter_number || 0) ||
        (pdf.chapter_id ? chapterNumById.get(Number(pdf.chapter_id)) || 0 : 0);
      if (!chNum || chNum <= 0) return;
      let subjectMap = bySubject.get(pdf.subject);
      if (!subjectMap) {
        subjectMap = new Map<number, CmsPdfItem>();
        bySubject.set(pdf.subject, subjectMap);
      }
      if (!subjectMap.has(chNum)) {
        subjectMap.set(chNum, pdf);
      }
    };

    if (Array.isArray(uploadedPdfs)) {
      for (const pdf of uploadedPdfs) registerPdf(pdf);
    }
    if (Array.isArray(liveCatalog)) {
      for (const entry of liveCatalog) {
        if (Array.isArray(entry.chapterBooks)) {
          for (const pdf of entry.chapterBooks) registerPdf(pdf);
        }
      }
    }
    return bySubject;
  }, [uploadedPdfs, liveCatalog, chapterNumById]);

  const uploadedCompleteBySubject = useMemo(() => {
    const map = new Map<SubjectId, CmsPdfItem>();
    const register = (pdf: CmsPdfItem) => {
      if (!pdf || pdf.content_type !== 'book' || !pdf.is_admin_uploaded) return;
      if (pdf.chapter_id) return;
      if (!map.has(pdf.subject)) {
        map.set(pdf.subject, pdf);
      }
    };
    if (Array.isArray(uploadedPdfs)) {
      for (const pdf of uploadedPdfs) register(pdf);
    }
    if (Array.isArray(liveCatalog)) {
      for (const entry of liveCatalog) {
        if (Array.isArray(entry.completeBooks)) {
          for (const pdf of entry.completeBooks) register(pdf);
        }
      }
    }
    return map;
  }, [uploadedPdfs, liveCatalog]);

  const getAvailableChapterCount = (book: OfficialTextbookCatalogEntry) => {
    const uploadedForSub = uploadedBookMapBySubject.get(book.subject);
    return book.chapters.filter((ch) => {
      const officialLinkSafe = ch.available && isAuthorizedOfficialUrl(ch.pdfUrl) && !isBlankNcertPortalUrl(ch.pdfUrl);
      const hasAdminPdf = Boolean(uploadedForSub?.get(ch.chapterNumber));
      return officialLinkSafe || hasAdminPdf;
    }).length;
  };

  const activeSubject = fixedSubjectId || selectedSubject;
  const stats = useMemo(() => {
    let totalBooks = 0;
    let availableBooks = 0;
    let unavailableBooks = 0;
    let totalChapters = 0;
    let availableChapters = 0;
    for (const book of OFFICIAL_TEXTBOOK_CATALOG) {
      totalBooks += 1;
      const chAvail = getAvailableChapterCount(book);
      totalChapters += book.chapters.length;
      availableChapters += chAvail;
      if (book.officialPdfAvailable || chAvail > 0) {
        availableBooks += 1;
      } else {
        unavailableBooks += 1;
      }
    }
    return { totalBooks, availableBooks, unavailableBooks, totalChapters, availableChapters };
  }, [uploadedBookMapBySubject]);

  const filteredBooks = useMemo<OfficialTextbookCatalogEntry[]>(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_TEXTBOOK_CATALOG.filter((book) => {
      if (activeSubject !== 'all' && book.subject !== activeSubject) return false;
      const isAvail = book.officialPdfAvailable || getAvailableChapterCount(book) > 0;
      if (availabilityFilter === 'available' && !isAvail) return false;
      if (availabilityFilter === 'unavailable' && isAvail) return false;
      if (!q) return true;
      const sub = SUBJECT_MAP[book.subject];
      const inMeta = `${book.titleHi} ${book.titleEn} ${book.roleHi} ${book.roleEn} ${book.publisherHi} ${book.publisherEn} ${book.subjectCode} ${sub?.name_hi || ''} ${sub?.name_en || ''}`
        .toLowerCase()
        .includes(q);
      if (inMeta) return true;
      return book.chapters.some((ch) =>
        `${ch.chapterNumber} ${ch.titleHi} ${ch.titleEn} ${ch.ncertCode || ''}`.toLowerCase().includes(q)
      );
    });
  }, [activeSubject, availabilityFilter, query, uploadedBookMapBySubject]);

  const resolveDirectPdfUrl = (pdf: CmsPdfItem): string | null => {
    if (pdf.bookPdfUrl && !isBlankNcertPortalUrl(pdf.bookPdfUrl)) {
      if (pdf.bookPdfUrl.startsWith('/api/') || pdf.bookPdfUrl.startsWith('/assets/')) return pdf.bookPdfUrl;
      const safe = getSafeFirebaseStoragePdfUrl(pdf.bookPdfUrl);
      if (safe) return safe;
    }
    const rawUrl = pdf.storage_url || null;
    if (
      rawUrl &&
      (rawUrl.startsWith('/api/chapter-media/') ||
        rawUrl.startsWith('/api/supabase-pdfs/') ||
        rawUrl.startsWith('/api/pdfs/') ||
        rawUrl.startsWith('/assets/aistudio/'))
    ) {
      return rawUrl;
    }
    if (rawUrl && (pdf.storage_provider === 'firebase' || pdf.storage_provider === 'supabase')) {
      const safeExt = getSafeFirebaseStoragePdfUrl(rawUrl);
      if (safeExt && !isBlankNcertPortalUrl(safeExt)) {
        return lang === 'en' ? toNcertEnglishUrl(safeExt) || safeExt : safeExt;
      }
    }
    const cleanFilename = pdf.pdf_filename && pdf.pdf_filename !== 'LOCKED_PREMIUM' ? pdf.pdf_filename : '';
    if (cleanFilename) {
      return buildPdfUrl(cleanFilename, 'view');
    }
    return null;
  };

  const openUploadedPdf = (pdf: CmsPdfItem) => {
    if (pdf.locked) {
      if (onLockedClick) onLockedClick();
      return;
    }
    const directUrl = resolveDirectPdfUrl(pdf);
    if (directUrl) {
      window.open(directUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (onOpenPdf) {
      onOpenPdf({
        filename: pdf.pdf_filename && pdf.pdf_filename !== 'LOCKED_PREMIUM' ? pdf.pdf_filename : '',
        externalUrl: null,
        title: t(lang, pdf.title, pdf.title_en || pdf.title),
      });
    } else {
      setLocalPdfModal({
        filename: pdf.pdf_filename && pdf.pdf_filename !== 'LOCKED_PREMIUM' ? pdf.pdf_filename : '',
        externalUrl: null,
        title: t(lang, pdf.title, pdf.title_en || pdf.title),
      });
    }
  };

  const toggleBook = (bookId: string) => {
    setExpandedBooks((prev) => ({ ...prev, [bookId]: !prev[bookId] }));
  };

  return (
    <section
      aria-label={t(lang, 'आधिकारिक पाठ्यपुस्तक सूची', 'Official Textbook Catalogue')}
      className={`space-y-5 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-7'
      }`}
    >
      {/* Header & Authorized Source Policy */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              {t(
                lang,
                'सत्यापित आधिकारिक पाठ्यपुस्तक सूची (UPMSP & NCERT)',
                'Verified Official Textbook Catalogue (UPMSP & NCERT)'
              )}
            </span>
          </div>
          <h2 className={`${compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'} font-bold text-[#F4F1E8]`}>
            {t(
              lang,
              'सभी 6 विषयों की अधिकृत पुस्तकें व अध्यायवार उपलब्धता',
              'Prescribed Official Textbooks & Chapter-Wise Availability'
            )}
          </h2>
          <p className="text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'कॉपीराइट सम्मान के तहत इस ऐप में अनधिकृत PDF कॉपी नहीं रखी गई हैं। हर उपलब्ध पुस्तक व अध्याय सीधे अधिकृत स्रोत (NCERT / UPMSP) पर खुलता है। अनुपलब्ध पुस्तकें स्पष्ट रूप से "Unavailable" चिह्नित हैं।',
              'Instead of copying copyrighted PDFs, every available textbook and chapter links directly to its authorized official source (NCERT / UPMSP). Textbooks without free official PDFs are clearly marked "Unavailable".'
            )}
          </p>
        </div>

        {/* Official Portal Quick Links */}
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href={UPMSP_OFFICIAL_HOME_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-3.5 text-xs font-bold text-[#F6DC8C] transition-colors hover:bg-[#14284C]"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'UPMSP पोर्टल', 'UPMSP Official')}</span>
          </a>
          {!compact && (
            <>
              <a
                href={UPMSP_OFFICIAL_SYLLABUS_PAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/60 hover:text-white"
              >
                <FileText className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'UPMSP सिलेबस', 'UPMSP Syllabus')}</span>
              </a>
              <a
                href={UPMSP_OFFICIAL_MODEL_PAPER_PAGE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/60 hover:text-white"
              >
                <FileCheck2 className="h-3.5 w-3.5 text-sky-300" />
                <span>{t(lang, 'UPMSP मॉडल पेपर', 'UPMSP Model Papers')}</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* Live Catalogue Counters */}
      {!compact && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'निर्धारित पुस्तकें/खंड', 'Prescribed Books/Units')}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[#F4F1E8]">{stats.totalBooks}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3">
            <p className="text-[11px] text-emerald-200/80">{t(lang, 'आधिकारिक PDF उपलब्ध', 'Available Online')}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-300">{stats.availableBooks}</p>
          </div>
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3">
            <p className="text-[11px] text-amber-200/80">{t(lang, 'टेक्स्टबुक PDF अनुपलब्ध', 'Unavailable Online')}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-amber-300">{stats.unavailableBooks}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'अध्याय उपलब्धता', 'Chapters Available')}</p>
            <p className="mt-1 font-mono-tabular text-lg font-bold text-[#E8BE59]">
              {stats.availableChapters}/{stats.totalChapters}
            </p>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 border-t border-[#1E3766] pt-4 lg:flex-row lg:items-center lg:justify-between">
        {!fixedSubjectId && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedSubject('all')}
              className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                selectedSubject === 'all'
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white'
              }`}
            >
              {t(lang, 'सभी 6 विषय', 'All 6 Subjects')}
            </button>
            {subjects.map((sub) => (
              <button
                key={`cat-filter-${sub.id}`}
                type="button"
                onClick={() => setSelectedSubject(sub.id)}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  selectedSubject === sub.id
                    ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white'
                }`}
              >
                {t(lang, sub.name_hi, sub.name_en)}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex rounded-xl border border-[#1E3766] bg-[#071124] p-0.5 text-xs">
            {(
              [
                { id: 'all', hi: 'सभी', en: 'All' },
                { id: 'available', hi: 'उपलब्ध', en: 'Available' },
                { id: 'unavailable', hi: 'अनुपलब्ध', en: 'Unavailable' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAvailabilityFilter(opt.id)}
                className={`min-h-[36px] flex-1 rounded-lg px-2.5 font-semibold whitespace-nowrap transition-colors ${
                  availabilityFilter === opt.id
                    ? opt.id === 'available'
                      ? 'bg-emerald-600/30 text-emerald-200'
                      : opt.id === 'unavailable'
                        ? 'bg-amber-600/30 text-amber-200'
                        : 'bg-[#14284C] text-[#F6DC8C]'
                    : 'text-[#959BB0] hover:text-white'
                }`}
              >
                {t(lang, opt.hi, opt.en)}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'पुस्तक या अध्याय खोजें...', 'Search book or chapter...')}
              className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-8 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Books Grid */}
      {filteredBooks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
          {t(
            lang,
            'इस फ़िल्टर या खोज से कोई निर्धारित पुस्तक नहीं मिली।',
            'No prescribed textbooks match this filter or search.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filteredBooks.map((book) => {
            const sub = SUBJECT_MAP[book.subject];
            const isExpanded = Boolean(expandedBooks[book.id]) || Boolean(query.trim());
            const uploadedForSub = uploadedBookMapBySubject.get(book.subject);
            const availableChapterCount = book.chapters.filter(
              (ch) =>
                (ch.available && isAuthorizedOfficialUrl(ch.pdfUrl) && !isBlankNcertPortalUrl(ch.pdfUrl)) ||
                Boolean(uploadedForSub?.get(ch.chapterNumber))
            ).length;
            const totalBookChapters = book.chapters.length;
            const bookHasAnyPdf = book.officialPdfAvailable || availableChapterCount > 0;
            const portalSafe = isAuthorizedOfficialUrl(book.officialPortalUrl);
            const portalIsBlankNcert = isBlankNcertPortalUrl(book.officialPortalUrl);
            const firstUploadedBookPdf =
              uploadedCompleteBySubject.get(book.subject) ||
              (uploadedForSub
                ? book.chapters
                    .map((ch) => uploadedForSub.get(ch.chapterNumber))
                    .find((p): p is CmsPdfItem => Boolean(p)) || null
                : null);
            const prelimsSafe = isAuthorizedOfficialUrl(book.prelimsUrl) && !isBlankNcertPortalUrl(book.prelimsUrl);
            const syllabusSafe = isAuthorizedOfficialUrl(book.officialSyllabusPdfUrl);
            const modelSafe = isAuthorizedOfficialUrl(book.officialModelPaperPdfUrl);
            const visibleChapters = query.trim()
              ? book.chapters.filter((ch) =>
                  `${ch.chapterNumber} ${ch.titleHi} ${ch.titleEn} ${ch.ncertCode || ''}`
                    .toLowerCase()
                    .includes(query.trim().toLowerCase())
                )
              : book.chapters;

            return (
              <article
                key={book.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 sm:p-5 ${
                  bookHasAnyPdf
                    ? 'border-emerald-500/35 bg-[#071124]'
                    : 'border-amber-500/35 bg-[#071124]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Meta & Honest Availability Indicator */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular font-bold text-[#E8BE59]">
                      <Library className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {sub ? t(lang, sub.name_hi, sub.name_en) : book.subject} · {t(lang, `कोड ${book.subjectCode}`, `Code ${book.subjectCode}`)} · {book.medium}
                      </span>
                    </span>

                    {book.officialPdfAvailable ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{t(lang, 'आधिकारिक उपलब्ध (NCERT)', 'Available Online')}</span>
                      </span>
                    ) : availableChapterCount > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span>{t(lang, 'PDF उपलब्ध / Available', 'PDF Available')}</span>
                      </span>
                    ) : isAdmin ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2 py-0.5 font-bold text-[#F6DC8C]">
                        <span>PDF Upload Karo</span>
                      </span>
                    ) : !canAccessPremiumBooks ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 font-bold text-[#F6DC8C]">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>Premium - 49</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 font-bold text-amber-300">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}</span>
                      </span>
                    )}
                  </div>

                  {/* Book Title & Publisher */}
                  <div className="space-y-1">
                    <h3 className="text-base font-bold leading-snug text-[#F4F1E8]">
                      {t(lang, book.titleHi, book.titleEn)}
                    </h3>
                    <p className="text-xs font-semibold text-[#F6DC8C]">
                      {t(lang, book.roleHi, book.roleEn)}
                    </p>
                    <p className="text-[11px] text-[#959BB0]">
                      {t(lang, book.publisherHi, book.publisherEn)}
                    </p>
                  </div>

                  {/* Availability Explanation */}
                  <p className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 text-xs leading-relaxed text-[#C7C4B8]">
                    {t(lang, book.availabilityNoteHi, book.availabilityNoteEn)}
                  </p>

                  {/* Chapter Availability Meter */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#959BB0]">
                        {t(lang, 'अध्यायवार PDF उपलब्धता', 'Chapter-Wise PDF Availability')}
                      </span>
                      <span
                        className={`font-mono-tabular font-bold ${
                          availableChapterCount > 0
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {availableChapterCount}/{totalBookChapters}{' '}
                        {t(lang, 'अध्याय उपलब्ध', 'chapters available')}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B1830]">
                      <div
                        className={`h-full transition-all ${
                          availableChapterCount > 0
                            ? 'bg-emerald-400'
                            : 'bg-amber-400/70'
                        }`}
                        style={{
                          width: `${
                            totalBookChapters > 0
                              ? Math.round((availableChapterCount / totalBookChapters) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Action Buttons: Authorized Source Links */}
                <div className="space-y-3 border-t border-[#1E3766] pt-3">
                  {book.subject === 'hindi' ? (
                    <>
                      {/* 1. Top Highlighted Big Blue Box: View All Chapters */}
                      <button
                        type="button"
                        onClick={() => toggleBook(book.id)}
                        aria-expanded={isExpanded}
                        className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-blue-400/70 bg-blue-600 px-4 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-blue-500"
                      >
                        <span>
                          {t(
                            lang,
                            `सभी अध्याय देखें (${availableChapterCount}/${totalBookChapters} उपलब्ध)`,
                            `View All Chapters (${availableChapterCount}/${totalBookChapters} available)`
                          )}
                        </span>
                        {isExpanded ? <ChevronUp className="h-5 w-5 shrink-0" /> : <ChevronDown className="h-5 w-5 shrink-0" />}
                      </button>

                      {/* Middle PDF Buttons (Untouched) */}
                      {prelimsSafe && book.prelimsUrl && (
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={lang === 'en' ? toNcertEnglishUrl(book.prelimsUrl) || book.prelimsUrl : book.prelimsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>{t(lang, 'विषय-सूची PDF', 'Prelims PDF')}</span>
                          </a>
                        </div>
                      )}

                      {(syllabusSafe || modelSafe) && (
                        <div className="flex flex-wrap gap-2">
                          {syllabusSafe && book.officialSyllabusPdfUrl && (
                            <a
                              href={book.officialSyllabusPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-[11px] font-semibold text-[#E6E2D6] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                              <span>{t(lang, 'UPMSP सिलेबस PDF', 'Official Syllabus PDF')}</span>
                            </a>
                          )}
                          {modelSafe && book.officialModelPaperPdfUrl && (
                            <a
                              href={book.officialModelPaperPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-[11px] font-semibold text-[#E6E2D6] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                              <span>{t(lang, 'UPMSP मॉडल पेपर PDF', 'Official Model Paper')}</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* 2. Bottom Normal White Box: Direct PDF Link */}
                      {firstUploadedBookPdf ? (
                        firstUploadedBookPdf.locked && !canAccessPremiumBooks ? (
                          <button
                            type="button"
                            onClick={() => onLockedClick?.()}
                            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-slate-100"
                          >
                            <Lock className="h-4 w-4 shrink-0" />
                            <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                          </button>
                        ) : (() => {
                          const directUrl = resolveDirectPdfUrl(firstUploadedBookPdf);
                          return directUrl ? (
                            <a
                              href={directUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-slate-100"
                            >
                              <BookOpen className="h-4 w-4 shrink-0" />
                              <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          ) : (
                            <div className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 text-xs font-bold text-amber-200">
                              <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                              <span>{t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}</span>
                            </div>
                          );
                        })()
                      ) : portalSafe && !portalIsBlankNcert ? (
                        <a
                          href={lang === 'en' ? toNcertEnglishUrl(book.officialPortalUrl) || book.officialPortalUrl : book.officialPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-slate-100"
                        >
                          <BookOpen className="h-4 w-4 shrink-0" />
                          <span>
                            {book.officialPdfAvailable
                              ? t(lang, 'Pustak Kholo', 'Open Book')
                              : t(lang, 'UPMSP वेबसाइट खोलें', 'Open Official UPMSP')}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ) : (
                        <div className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 text-xs font-bold text-amber-200">
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                          <span>{t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {firstUploadedBookPdf ? (
                          firstUploadedBookPdf.locked && !canAccessPremiumBooks ? (
                            <button
                              type="button"
                              onClick={() => onLockedClick?.()}
                              className="inline-flex min-h-[44px] flex-1 min-w-[165px] items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                            >
                              <Lock className="h-4 w-4 shrink-0" />
                              <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                            </button>
                          ) : (() => {
                            const directUrl = resolveDirectPdfUrl(firstUploadedBookPdf);
                            return directUrl ? (
                              <a
                                href={directUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] flex-1 min-w-[165px] items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                              >
                                <BookOpen className="h-4 w-4 shrink-0" />
                                <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                              </a>
                            ) : (
                              <div className="inline-flex min-h-[44px] flex-1 min-w-[165px] items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 text-xs font-bold text-amber-200">
                                <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                                <span>{t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}</span>
                              </div>
                            );
                          })()
                        ) : portalSafe && !portalIsBlankNcert ? (
                          <a
                            href={lang === 'en' ? toNcertEnglishUrl(book.officialPortalUrl) || book.officialPortalUrl : book.officialPortalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex min-h-[44px] flex-1 min-w-[165px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-bold transition-colors ${
                              book.officialPdfAvailable
                                ? 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                                : 'border border-[#D9A93E]/60 bg-[#0B1830] text-[#F6DC8C] hover:bg-[#14284C]'
                            }`}
                          >
                            <BookOpen className="h-4 w-4 shrink-0" />
                            <span>
                              {book.officialPdfAvailable
                                ? t(lang, 'Pustak Kholo', 'Open Book')
                                : t(lang, 'UPMSP वेबसाइट खोलें', 'Open Official UPMSP')}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        ) : (
                          <div className="inline-flex min-h-[44px] flex-1 min-w-[165px] items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 text-xs font-bold text-amber-200">
                            <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
                            <span>{t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}</span>
                          </div>
                        )}

                        {prelimsSafe && book.prelimsUrl && (
                          <a
                            href={lang === 'en' ? toNcertEnglishUrl(book.prelimsUrl) || book.prelimsUrl : book.prelimsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0" />
                            <span>{t(lang, 'विषय-सूची PDF', 'Prelims PDF')}</span>
                          </a>
                        )}
                      </div>

                      {/* Verified UPMSP Syllabus & Model Paper Links */}
                      {(syllabusSafe || modelSafe) && (
                        <div className="flex flex-wrap gap-2">
                          {syllabusSafe && book.officialSyllabusPdfUrl && (
                            <a
                              href={book.officialSyllabusPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-[11px] font-semibold text-[#E6E2D6] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                              <span>{t(lang, 'UPMSP सिलेबस PDF', 'Official Syllabus PDF')}</span>
                            </a>
                          )}
                          {modelSafe && book.officialModelPaperPdfUrl && (
                            <a
                              href={book.officialModelPaperPdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[40px] flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-[11px] font-semibold text-[#E6E2D6] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <FileCheck2 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
                              <span>{t(lang, 'UPMSP मॉडल पेपर PDF', 'Official Model Paper')}</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Toggle Full Chapter List */}
                      <button
                        type="button"
                        onClick={() => toggleBook(book.id)}
                        aria-expanded={isExpanded}
                        className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#D9A93E]/60"
                      >
                        <span>
                          {t(
                            lang,
                            `सभी अध्याय देखें (${availableChapterCount}/${totalBookChapters} उपलब्ध)`,
                            `View All Chapters (${availableChapterCount}/${totalBookChapters} available)`
                          )}
                        </span>
                        {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                    </>
                  )}

                  {isExpanded && (
                    <div className="max-h-96 space-y-1.5 overflow-y-auto rounded-xl border border-[#1E3766] bg-[#0B1830] p-2.5">
                      {(visibleChapters.length > 0 ? visibleChapters : book.chapters).map((ch) => {
                        const chapterLinkSafe = ch.available && isAuthorizedOfficialUrl(ch.pdfUrl) && !isBlankNcertPortalUrl(ch.pdfUrl);
                        const adminPdf = uploadedForSub?.get(ch.chapterNumber) || null;
                        const hasAdminPdf = Boolean(adminPdf);
                        const matchedChapterId =
                          adminPdf?.chapter_id ||
                          chapters?.find((c) => c.chapter_number === ch.chapterNumber)?.id ||
                          null;
                        return (
                          <div
                            key={`${book.id}-ch-${ch.chapterNumber}`}
                            className="flex flex-col gap-2 rounded-lg border border-[#1E3766]/80 bg-[#071124] px-3 py-2.5"
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-xs font-semibold text-[#F4F1E8] break-words">
                                  <span className="font-mono-tabular text-[#E8BE59] mr-1.5">
                                    {book.subject === 'hindi' ? `अध्याय ${ch.chapterNumber}:` : `Ch ${ch.chapterNumber}:`}
                                  </span>
                                  {t(lang, ch.titleHi, ch.titleEn)}
                                </p>
                                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                  {hasAdminPdf ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3" />
                                      <span>{t(lang, 'PDF उपलब्ध / Available', 'PDF Available')}</span>
                                    </span>
                                  ) : chapterLinkSafe ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3" />
                                      <span>{t(lang, 'आधिकारिक उपलब्ध', 'Available')}</span>
                                    </span>
                                  ) : isAdmin ? (
                                    <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-1.5 py-0.5 font-bold text-[#F6DC8C]">
                                      <span>PDF Upload Karo</span>
                                    </span>
                                  ) : !canAccessPremiumBooks && ch.chapterNumber !== 1 ? (
                                    <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-1.5 py-0.5 font-bold text-[#F6DC8C]">
                                      <Lock className="h-3 w-3" />
                                      <span>Premium - 49</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                                      <AlertCircle className="h-3 w-3" />
                                      <span>{t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}</span>
                                    </span>
                                  )}
                                  {ch.ncertCode && (
                                    <span className="font-mono-tabular text-[#959BB0]">
                                      {ch.ncertCode}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {(() => {
                                const isChapterBookLocked = !canAccessPremiumBooks && ch.chapterNumber !== 1;
                                {hasAdminPdf && adminPdf ? (
                                  adminPdf.locked || isChapterBookLocked ? (
                                    <button
                                      type="button"
                                      onClick={() => onLockedClick?.()}
                                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <Lock className="h-3 w-3" />
                                      <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                    </button>
                                  ) : (() => {
                                    const directUrl = resolveDirectPdfUrl(adminPdf);
                                    return directUrl ? (
                                      <a
                                        href={directUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                      >
                                        <BookOpen className="h-3 w-3" />
                                        <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <span className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-200">
                                        {t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                      </span>
                                    );
                                  })()
                                ) : chapterLinkSafe && ch.pdfUrl ? (
                                  isChapterBookLocked ? (
                                    <button
                                      type="button"
                                      onClick={() => onLockedClick?.()}
                                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <Lock className="h-3 w-3" />
                                      <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                    </button>
                                  ) : (
                                    <a
                                      href={lang === 'en' ? toNcertEnglishUrl(ch.pdfUrl) || ch.pdfUrl : ch.pdfUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <BookOpen className="h-3 w-3" />
                                      <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )
                                ) : isAdmin ? (
                                  <span className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2.5 text-[11px] font-bold text-[#F6DC8C]">
                                    <span>PDF Upload Karo</span>
                                  </span>
                                ) : isChapterBookLocked ? (
                                  <button
                                    type="button"
                                    onClick={() => onLockedClick?.()}
                                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <Lock className="h-3 w-3" />
                                    <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-200">
                                    {t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                  </span>
                                )}
                              })()}
                            </div>

                            {isAdmin && (
                              <AdminInlineChapterPdfControls
                                isAdmin={isAdmin}
                                classLevel="10"
                                subjectId={book.subject}
                                chapterId={matchedChapterId}
                                chapterNumber={ch.chapterNumber}
                                chapterTitle={t(lang, ch.titleHi, ch.titleEn)}
                                existingPdf={
                                  adminPdf
                                    ? {
                                        id: adminPdf.id,
                                        title: adminPdf.title,
                                        filename: adminPdf.pdf_filename,
                                        storage_url: adminPdf.storage_url,
                                      }
                                    : null
                                }
                                onChanged={() => setCatalogTick((n) => n + 1)}
                                compact
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {localPdfModal && (
        <PdfViewerModal
          filename={localPdfModal.filename}
          externalUrl={localPdfModal.externalUrl}
          title={localPdfModal.title}
          lang={lang}
          onClose={() => setLocalPdfModal(null)}
        />
      )}
    </section>
  );
}
