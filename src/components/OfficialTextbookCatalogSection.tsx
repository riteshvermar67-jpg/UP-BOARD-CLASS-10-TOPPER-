import { useMemo, useState } from 'react';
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
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { Language, SubjectId, SubjectMeta } from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import {
  getOfficialCatalogueStats,
  isAuthorizedOfficialUrl,
  NCERT_OFFICIAL_TEXTBOOK_PORTAL_URL,
  OFFICIAL_TEXTBOOK_CATALOG,
  UPMSP_OFFICIAL_HOME_URL,
  UPMSP_OFFICIAL_MODEL_PAPER_PAGE_URL,
  UPMSP_OFFICIAL_SYLLABUS_PAGE_URL,
  type OfficialTextbookCatalogEntry,
} from '../data/textbookCatalog.ts';
import { t } from '../lib/api.ts';
import { toNcertEnglishUrl } from '../lib/langText.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  /** Optional subject lock when rendered inside SubjectDetailView */
  fixedSubjectId?: SubjectId;
  /** Compact heading when embedded inside a subject tab */
  compact?: boolean;
}

export function OfficialTextbookCatalogSection({
  lang,
  subjects = SUBJECTS,
  fixedSubjectId,
  compact = false,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(fixedSubjectId || 'all');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'unavailable'>('all');
  const [query, setQuery] = useState('');
  const [expandedBooks, setExpandedBooks] = useState<Record<string, boolean>>({});

  const activeSubject = fixedSubjectId || selectedSubject;
  const stats = useMemo(() => getOfficialCatalogueStats(), []);

  const filteredBooks = useMemo<OfficialTextbookCatalogEntry[]>(() => {
    const q = query.trim().toLowerCase();
    return OFFICIAL_TEXTBOOK_CATALOG.filter((book) => {
      if (activeSubject !== 'all' && book.subject !== activeSubject) return false;
      if (availabilityFilter === 'available' && !book.officialPdfAvailable) return false;
      if (availabilityFilter === 'unavailable' && book.officialPdfAvailable) return false;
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
  }, [activeSubject, availabilityFilter, query]);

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
          <a
            href={NCERT_OFFICIAL_TEXTBOOK_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/35 px-3.5 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-900/50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t(lang, 'NCERT पुस्तक पोर्टल', 'NCERT Textbooks')}</span>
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
            const availableChapterCount = book.chapters.filter(
              (ch) => ch.available && isAuthorizedOfficialUrl(ch.pdfUrl)
            ).length;
            const totalBookChapters = book.chapters.length;
            const portalSafe = isAuthorizedOfficialUrl(book.officialPortalUrl);
            const prelimsSafe = isAuthorizedOfficialUrl(book.prelimsUrl);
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
                  book.officialPdfAvailable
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
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 font-bold text-amber-300">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        <span>{t(lang, 'PDF अनुपलब्ध (Unavailable)', 'Unavailable Online')}</span>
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
                        {t(lang, 'अध्यायवार आधिकारिक PDF उपलब्धता', 'Chapter-Wise Official Availability')}
                      </span>
                      <span
                        className={`font-mono-tabular font-bold ${
                          availableChapterCount === totalBookChapters && totalBookChapters > 0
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
                          availableChapterCount === totalBookChapters && totalBookChapters > 0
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

                      {/* 2. Bottom Normal White Box: Open Official Book */}
                      {portalSafe && (
                        <a
                          href={book.officialPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-[#071124] transition-colors hover:bg-slate-100"
                        >
                          <BookOpen className="h-4 w-4 shrink-0" />
                          <span>
                            {book.officialPdfAvailable
                              ? t(lang, 'Open Official Book', 'Open Official Book')
                              : t(lang, 'UPMSP वेबसाइट खोलें', 'Open Official UPMSP')}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex flex-wrap gap-2">
                        {portalSafe && (
                          <a
                            href={book.officialPortalUrl}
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
                                ? t(lang, 'Open Official Book', 'Open Official Book')
                                : t(lang, 'UPMSP वेबसाइट खोलें', 'Open Official UPMSP')}
                            </span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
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
                        const chapterLinkSafe = ch.available && isAuthorizedOfficialUrl(ch.pdfUrl);
                        return (
                          <div
                            key={`${book.id}-ch-${ch.chapterNumber}`}
                            className="flex flex-col gap-2 rounded-lg border border-[#1E3766]/80 bg-[#071124] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-xs font-semibold text-[#F4F1E8] break-words">
                                <span className="font-mono-tabular text-[#E8BE59] mr-1.5">
                                  Ch {ch.chapterNumber}:
                                </span>
                                {t(lang, ch.titleHi, ch.titleEn)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                {chapterLinkSafe ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                    <CheckCircle2 className="h-3 w-3" />
                                    <span>{t(lang, 'आधिकारिक उपलब्ध', 'Available')}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                                    <AlertCircle className="h-3 w-3" />
                                    <span>{t(lang, 'PDF अनुपलब्ध', 'Unavailable')}</span>
                                  </span>
                                )}
                                {ch.ncertCode && (
                                  <span className="font-mono-tabular text-[#959BB0]">
                                    {ch.ncertCode}
                                  </span>
                                )}
                              </div>
                            </div>

                            {chapterLinkSafe && ch.pdfUrl ? (
                              <a
                                href={lang === 'en' ? toNcertEnglishUrl(ch.pdfUrl) || ch.pdfUrl : ch.pdfUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <span>{t(lang, 'पुस्तक खोलें', 'Open Official')}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-lg border border-amber-500/35 bg-amber-950/30 px-2.5 text-[11px] font-semibold text-amber-200">
                                {t(lang, 'उपलब्ध नहीं', 'Unavailable')}
                              </span>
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
    </section>
  );
}
