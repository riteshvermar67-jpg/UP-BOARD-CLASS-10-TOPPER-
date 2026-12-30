import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  FileText,
  Hash,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Language,
  PyqQuestionItem,
  SubjectId,
  SubjectMeta,
  UpmspPaperItem,
  UpmspPaperQuestionItem,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, buildPdfUrl, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';
import { PaperPhotoViewerModal } from './PaperPhotoViewerModal.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { AdminInlinePyqYearControls } from './AdminInlinePyqYearControls.tsx';
import {
  isOwnerAdminUser,
  subscribeDeletedItemsFromFirestore,
  subscribePyqQuestionsFromFirestore,
} from '../lib/firestoreAdminContent.ts';

const PAPER_YEARS = [2026, 2025, 2024, 2023, 2022] as const;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
}

export function UpmspPapersSection({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  const [papers, setPapers] = useState<UpmspPaperItem[]>([]);
  const [loadingPapers, setLoadingPapers] = useState(true);
  const [papersError, setPapersError] = useState('');

  // Default to 2026 Hindi so the real 8-page photo paper opens immediately
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('hindi');
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  // Active open paper state (all 20 clean text questions loaded directly)
  const [activePaper, setActivePaper] = useState<UpmspPaperItem | null>(null);
  const [questions, setQuestions] = useState<UpmspPaperQuestionItem[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [paperLockedError, setPaperLockedError] = useState(false);
  const [questionsError, setQuestionsError] = useState('');

  // Fullscreen real photo viewer state
  const [photoViewer, setPhotoViewer] = useState<{
    photos: string[];
    title: string;
    initialIndex: number;
  } | null>(null);

  // In-app real PDF viewer state
  const [pdfViewer, setPdfViewer] = useState<{
    filename: string;
    title: string;
  } | null>(null);

  const isOwnerAdmin = isOwnerAdminUser(user);
  const canAccessPremium = isOwnerAdmin || user?.subscription_status === 'active';
  const [baseSubjectPyqs, setBaseSubjectPyqs] = useState<PyqQuestionItem[]>([]);
  const [fsPyqs, setFsPyqs] = useState<PyqQuestionItem[]>([]);
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(() => new Set());
  const [pyqRefreshTick, setPyqRefreshTick] = useState(0);

  const qaSectionRef = useRef<HTMLDivElement | null>(null);

  const loadSubjectPyqs = useCallback(async () => {
    try {
      const res = await apiRequest<{ questions: PyqQuestionItem[] }>(
        `/api/pyq?subject=${encodeURIComponent(selectedSubject)}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      setBaseSubjectPyqs(res.questions || []);
    } catch {
      setBaseSubjectPyqs([]);
    }
  }, [selectedSubject]);

  useEffect(() => {
    void loadSubjectPyqs();
  }, [loadSubjectPyqs, user?.id, user?.subscription_status, user?.role, pyqRefreshTick]);

  useEffect(() => {
    const unsubDel = subscribeDeletedItemsFromFirestore(setDeletedKeys);
    const unsubPyq = subscribePyqQuestionsFromFirestore(selectedSubject, canAccessPremium, setFsPyqs);
    return () => {
      unsubDel();
      unsubPyq();
    };
  }, [selectedSubject, canAccessPremium]);

  const subjectPyqs = useMemo(() => {
    const map = new Map<number, PyqQuestionItem>();
    for (const q of baseSubjectPyqs) {
      if (!deletedKeys.has(`pyq:${q.id}`) && !deletedKeys.has(`subject:${q.subject}`)) {
        map.set(q.id, q);
      }
    }
    for (const q of fsPyqs) {
      if (
        q.subject === selectedSubject &&
        !deletedKeys.has(`pyq:${q.id}`) &&
        !deletedKeys.has(`subject:${q.subject}`)
      ) {
        map.set(q.id, q);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.year - a.year || b.id - a.id);
  }, [baseSubjectPyqs, fsPyqs, deletedKeys, selectedSubject]);

  useEffect(() => {
    const onPyqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ classLevel?: string }>).detail;
      if (!detail || detail.classLevel === '10') {
        setPyqRefreshTick((n) => n + 1);
      }
    };
    window.addEventListener('topper:pyq-updated', onPyqUpdated);
    return () => window.removeEventListener('topper:pyq-updated', onPyqUpdated);
  }, []);

  const loadAllPapers = useCallback(async () => {
    setLoadingPapers(true);
    setPapersError('');
    try {
      const res = await apiRequest<{ papers: UpmspPaperItem[]; total: number; years: number[] }>(
        '/api/upmsp-papers'
      );
      setPapers(res.papers || []);
    } catch (err: unknown) {
      setPapersError(
        err instanceof Error && err.message
          ? err.message
          : t(lang, 'UPMSP पेपर सूची लोड नहीं हो सकी।', 'Failed to load UPMSP papers list.')
      );
    } finally {
      setLoadingPapers(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadAllPapers();
  }, [loadAllPapers, user?.id, user?.subscription_status, user?.role]);

  // Smart client search over all 30 papers (e.g. "2026 Hindi Paper", "801", "2023 Maths", "822")
  const searchResults = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    if (!q) return [];
    const synonyms: Record<string, string[]> = {
      hindi: ['hindi', 'हिन्दी', 'हिंदी', '801'],
      english: ['english', 'अंग्रेजी', 'अंग्रेज़ी', '817'],
      maths: ['maths', 'math', 'mathematics', 'ganit', 'गणित', '822'],
      science: ['science', 'vigyan', 'विज्ञान', '824'],
      social_science: ['social', 'sst', 'samajik', 'सामाजिक', '825'],
      drawing: ['art', 'drawing', 'kala', 'chitrakala', 'कला', 'चित्रकला', '830'],
    };
    const tokens = q
      .split(/\s+/)
      .filter((tok) => tok && !['paper', 'papers', 'upmsp', 'original', 'year', 'code', 'board', 'class', '10', 'का', 'पेपर'].includes(tok));
    if (tokens.length === 0) return papers.slice(0, 12);
    return papers.filter((p) => {
      const hay = `${p.year} ${p.subject} ${p.paper_code} ${p.set_label} ${p.title_hi} ${p.title_en}`.toLowerCase();
      const syns = synonyms[p.subject] || [];
      return tokens.every((tok) => hay.includes(tok) || syns.some((s) => s.includes(tok) || tok.includes(s)));
    });
  }, [appliedSearch, papers]);

  // Find the paper matching the selected Year + Subject
  const currentPaper = useMemo(() => {
    return papers.find((p) => p.year === selectedYear && p.subject === selectedSubject) || null;
  }, [papers, selectedYear, selectedSubject]);

  // Load all 20 clean text questions for the selected paper
  const fetchPaperQuestions = useCallback(
    async (paper: UpmspPaperItem) => {
      setLoadingQuestions(true);
      setQuestionsError('');
      setPaperLockedError(false);
      setQuestions([]);
      setTotalQuestions(paper.question_count);

      if (paper.locked) {
        setActivePaper(paper);
        setPaperLockedError(true);
        setLoadingQuestions(false);
        return;
      }

      try {
        const res = await apiRequest<{
          locked: boolean;
          paper: UpmspPaperItem;
          questions: UpmspPaperQuestionItem[];
          totalQuestions: number;
        }>(`/api/upmsp-papers/${paper.id}?offset=0&limit=50`);
        setActivePaper(res.paper);
        setQuestions(res.questions || []);
        setTotalQuestions(res.totalQuestions);
        setPaperLockedError(Boolean(res.locked));
      } catch (err: any) {
        if (err?.status === 403 || String(err?.message || '').includes('प्रीमियम')) {
          setActivePaper(paper);
          setPaperLockedError(true);
        } else {
          setQuestionsError(
            err?.message ||
              t(lang, 'प्रश्न लोड करने में समस्या आई।', 'Failed to load paper questions.')
          );
        }
      } finally {
        setLoadingQuestions(false);
      }
    },
    [lang]
  );

  useEffect(() => {
    if (currentPaper) {
      void fetchPaperQuestions(currentPaper);
    } else if (!loadingPapers) {
      setActivePaper(null);
      setQuestions([]);
      setTotalQuestions(0);
    }
  }, [currentPaper, loadingPapers, fetchPaperQuestions]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    setAppliedSearch(trimmed);
    if (!trimmed) return;

    const q = trimmed.toLowerCase();
    const synonyms: Record<string, string[]> = {
      hindi: ['hindi', 'हिन्दी', 'हिंदी', '801'],
      english: ['english', 'अंग्रेजी', 'अंग्रेज़ी', '817'],
      maths: ['maths', 'math', 'mathematics', 'ganit', 'गणित', '822'],
      science: ['science', 'vigyan', 'विज्ञान', '824'],
      social_science: ['social', 'sst', 'samajik', 'सामाजिक', '825'],
      drawing: ['art', 'drawing', 'kala', 'chitrakala', 'कला', 'चित्रकला', '830'],
    };
    const tokens = q
      .split(/\s+/)
      .filter((tok) => tok && !['paper', 'papers', 'upmsp', 'original', 'year', 'code', 'board', 'class', '10', 'का', 'पेपर'].includes(tok));
    const matches = papers.filter((p) => {
      const hay = `${p.year} ${p.subject} ${p.paper_code} ${p.set_label} ${p.title_hi} ${p.title_en}`.toLowerCase();
      const syns = synonyms[p.subject] || [];
      return tokens.every((tok) => hay.includes(tok) || syns.some((s) => s.includes(tok) || tok.includes(s)));
    });
    if (matches.length > 0) {
      setSelectedYear(matches[0].year);
      setSelectedSubject(matches[0].subject);
    }
  };

  const handleOpenLocked = () => {
    if (!user) onOpenAuth();
    else onOpenSubscription();
  };

  const handleOpenPhotoViewer = (paper: UpmspPaperItem, startIndex = 0) => {
    if (paper.locked) {
      handleOpenLocked();
      return;
    }
    if (!paper.photo_urls || paper.photo_urls.length === 0) return;
    const sMeta = SUBJECT_MAP[paper.subject];
    const sLabel = sMeta ? t(lang, sMeta.name_hi, sMeta.name_en) : paper.subject;
    setPhotoViewer({
      photos: paper.photo_urls,
      title: `${paper.year} ${sLabel} · Code ${paper.paper_code} (70 Marks)`,
      initialIndex: startIndex,
    });
  };

  const handleScrollToQa = () => {
    if (qaSectionRef.current) {
      qaSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const paperToDisplay = activePaper || currentPaper;
  const subMeta = paperToDisplay ? SUBJECT_MAP[paperToDisplay.subject] : SUBJECT_MAP[selectedSubject];
  const freePaperCount = papers.filter((p) => !p.locked).length;
  const hasRealPhotos = Boolean(paperToDisplay && !paperToDisplay.locked && paperToDisplay.photo_urls && paperToDisplay.photo_urls.length > 0);
  const activePdfFilename = paperToDisplay && !paperToDisplay.locked
    ? lang === 'en'
      ? paperToDisplay.pdf_filename_en || paperToDisplay.pdf_filename_hi
      : paperToDisplay.pdf_filename_hi || paperToDisplay.pdf_filename_en
    : null;
  const answerKeyPairs = useMemo(() => {
    const raw = paperToDisplay?.answer_key || '';
    if (!raw.trim()) return [];
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [paperToDisplay?.answer_key]);

  return (
    <div className="space-y-6">
      {/* Main Hero Header */}
      <div className="rounded-2xl border border-[#D9A93E]/35 bg-gradient-to-br from-[#0B1830] via-[#09152B] to-[#071124] p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>
                {t(lang, 'UP BOARD CLASS 10 · 5 वर्ष (2022–2026)', 'UP BOARD CLASS 10 · 5 YEARS (2022–2026)')}
              </span>
            </p>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight text-[#F4F1E8] sm:text-3xl">
              UPMSP ORIGINAL PREVIOUS YEAR PAPERS - 2022 TO 2026
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
              {t(
                lang,
                '2022 से 2026 तक सभी 6 विषयों के 30 बोर्ड पेपर — PDF, पेपर फोटो व प्रश्न-उत्तर सहित। 2026 हिन्दी (Code 801 (FA)) का 8-पेज ओरिजिनल पेपर एवं Answer Key FREE है; बाकी 29 पेपर ₹49 प्रीमियम में अनलॉक होते हैं।',
                'All 30 board papers from 2022 to 2026 across 6 subjects with PDF, page photos, and Q&As. 2026 Hindi (Code 801 (FA)) 8-page original paper and Answer Key are FREE; the remaining 29 papers unlock with ₹49 Premium.'
              )}
            </p>
          </div>
          {user?.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2 text-xs font-bold text-[#E8BE59] hover:bg-[#14284C]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t(lang, 'एडमिन पैनल', 'Admin Panel')}</span>
            </button>
          )}
        </div>

        {/* Clean Summary Metrics */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[#1E3766] bg-[#071124]/90 p-3.5">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'कुल ओरिजिनल पेपर', 'Total Original Papers')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
              {papers.length || 30}
            </p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#071124]/90 p-3.5">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'कुल वर्ष', 'Exam Years')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
              5
            </p>
            <p className="text-[10px] text-[#959BB0]">2022 – 2026</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#071124]/90 p-3.5">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'कुल विषय', 'Subjects')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-sky-300">
              6
            </p>
            <p className="text-[10px] text-[#959BB0]">
              {t(lang, 'हिन्दी, अंग्रेजी, गणित, विज्ञान, SST, कला', 'Hindi, Eng, Maths, Sci, SST, Art')}
            </p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#071124]/90 p-3.5">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'अनलॉक / फ्री पेपर', 'Unlocked Papers')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
              {freePaperCount}
            </p>
            <p className="text-[10px] text-emerald-300/90">
              {freePaperCount === 30
                ? t(lang, 'सभी 30 पेपर अनलॉक हैं', 'All 30 papers unlocked')
                : t(lang, '2025–2026 सभी विषय फ्री', '2025–2026 papers FREE')}
            </p>
          </div>
        </div>
      </div>

      {/* Top Search Box */}
      <form onSubmit={handleSearchSubmit} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
        <label htmlFor="upmsp-paper-search" className="mb-2 block text-xs font-bold text-[#F6DC8C]">
          {t(lang, 'पेपर तुरंत खोजें (उदाहरण: "2026 Hindi", "801 (FA)", "2023 Maths", "822")', 'Search Any Paper (e.g. "2026 Hindi", "801 (FA)", "2023 Maths", "822")')}
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              id="upmsp-paper-search"
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setAppliedSearch(e.target.value);
              }}
              placeholder={t(lang, '2026 Hindi, 2024 Maths, 824 Science...', '2026 Hindi, 2024 Maths, 824 Science...')}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-9 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setAppliedSearch('');
                }}
                aria-label={t(lang, 'खोज साफ करें', 'Clear search')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#959BB0] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            <span>{t(lang, 'पेपर खोजें', 'Find Paper')}</span>
          </button>
        </div>

        {/* Instant Matching Search Chips */}
        {appliedSearch.trim().length > 0 && (
          <div className="mt-3 space-y-2 border-t border-[#1E3766] pt-3">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {searchResults.length > 0
                ? t(lang, `${searchResults.length} मिलते-जुलते पेपर मिले — क्लिक करके खोलें:`, `${searchResults.length} matching paper(s) found — tap to open:`)
                : t(lang, 'कोई पेपर नहीं मिला। साल (2022–2026) और विषय लिखें।', 'No matching paper found. Try a year (2022–2026) and subject.')}
            </p>
            {searchResults.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {searchResults.slice(0, 12).map((p) => {
                  const s = SUBJECT_MAP[p.subject];
                  const active = p.year === selectedYear && p.subject === selectedSubject;
                  return (
                    <button
                      key={`sr-${p.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedYear(p.year);
                        setSelectedSubject(p.subject);
                      }}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                      }`}
                    >
                      <span>{p.year}</span>
                      <span>·</span>
                      <span>{s ? t(lang, s.name_hi, s.name_en) : p.subject}</span>
                      <span className="font-mono-tabular opacity-80">({p.paper_code})</span>
                      {p.locked && <Lock className="h-3 w-3 text-[#E8BE59]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </form>

      {/* Step 1: Select Year (2022 to 2026) */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <div>
          <p className="mb-2.5 text-xs font-bold text-[#F6DC8C]">
            {t(lang, '1. साल चुनें (2022 से 2026):', '1. Select Year (2022 to 2026):')}
          </p>
          <div className="flex flex-wrap gap-2">
            {PAPER_YEARS.map((yr) => {
              const isSelected = selectedYear === yr;
              const isFreeYear = papers.some((p) => p.year === yr && !p.locked);
              const yearLocked = !isFreeYear && papers.length > 0;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                      : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                  }`}
                >
                  <span className="font-mono-tabular">{yr}</span>
                  {isFreeYear ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        isSelected ? 'bg-[#071124]/20 text-[#071124]' : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      FREE
                    </span>
                  ) : yearLocked ? (
                    <Lock className={`h-3 w-3 ${isSelected ? 'text-[#071124]' : 'text-[#E8BE59]'}`} />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Select Subject */}
        <div className="border-t border-[#1E3766] pt-4">
          <p className="mb-2.5 text-xs font-bold text-[#F6DC8C]">
            {t(lang, '2. विषय चुनें (6 विषय):', '2. Select Subject (6 Subjects):')}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {subjects.map((sub) => {
              const isSelected = selectedSubject === sub.id;
              const matchPaper = papers.find((p) => p.year === selectedYear && p.subject === sub.id);
              const subHasPhoto = Boolean(matchPaper && matchPaper.photo_urls && matchPaper.photo_urls.length > 0);
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubject(sub.id)}
                  className={`flex min-h-[50px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-center transition-colors ${
                    isSelected
                      ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                      : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                  }`}
                >
                  <span className="text-xs font-bold leading-tight">
                    {t(lang, sub.name_hi, sub.name_en)}
                  </span>
                  <span
                    className={`mt-0.5 font-mono-tabular text-[10px] ${
                      isSelected ? 'text-[#071124]/80' : subHasPhoto ? 'text-emerald-300 font-semibold' : 'text-[#959BB0]'
                    }`}
                  >
                    {subHasPhoto
                      ? `${matchPaper!.paper_code} · Photo`
                      : matchPaper
                        ? `Code ${matchPaper.paper_code.split(' ')[0]}`
                        : `Code ${sub.code}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Admin-Only Year-Wise (2022–2026) ADD / DELETE PYQ Controls */}
      {isOwnerAdmin && (
        <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
            <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
              {`Admin PYQ Manage (${SUBJECT_MAP[selectedSubject] ? t(lang, SUBJECT_MAP[selectedSubject].name_hi, SUBJECT_MAP[selectedSubject].name_en) : selectedSubject}) — 2022–2026`}
            </h2>
            <span className="rounded-md bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
              {`${subjectPyqs.length} Items`}
            </span>
          </div>
          <div className="space-y-3">
            {PAPER_YEARS.map((yr) => {
              const yearPyqs = subjectPyqs.filter((q) => Number(q.year) === yr);
              return (
                <section
                  key={`admin-yr-${selectedSubject}-${yr}`}
                  className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#F6DC8C]">{`${yr} PYQ`}</h3>
                    <span className="rounded-md bg-[#0B1830] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
                      {`${yearPyqs.length} Prashn`}
                    </span>
                  </div>
                  <AdminInlinePyqYearControls
                    isAdmin={isOwnerAdmin}
                    classLevel="10"
                    subjectId={selectedSubject}
                    chapterId={null}
                    year={yr}
                    items={yearPyqs.map((q) => ({
                      id: q.id,
                      label: lang === 'en' ? q.questionEn || q.question : q.question,
                      hasPhoto: Boolean(q.photo_url),
                      hasPdf: Boolean(
                        (q.pdf_filename && q.pdf_filename !== 'LOCKED_PREMIUM') || q.storage_url
                      ),
                    }))}
                    onChanged={() => setPyqRefreshTick((n) => n + 1)}
                  />
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Loading / Error for Papers Index */}
      {loadingPapers ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-sm text-[#C7C4B8]">
          <Loader2 className="h-5 w-5 animate-spin text-[#E8BE59]" />
          <span>{t(lang, 'UPMSP ओरिजिनल पेपर लोड हो रहे हैं...', 'Loading UPMSP original papers...')}</span>
        </div>
      ) : papersError ? (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <span>{papersError}</span>
        </div>
      ) : paperToDisplay ? (
        <div className="space-y-4">
          {/* Active Paper Header & Action Card */}
          <div className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/20 px-2.5 py-1 font-bold text-[#F6DC8C]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#E8BE59]" />
                    <span>{`UPMSP Original Paper - Year ${paperToDisplay.year}`}</span>
                  </span>
                  {paperToDisplay.locked ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-1 font-bold text-amber-200">
                      <Crown className="h-3.5 w-3.5" />
                      <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                    </span>
                  ) : hasRealPhotos ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2.5 py-1 font-bold text-emerald-300">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>
                        {t(
                          lang,
                          `Asli Paper Photo (${paperToDisplay.photo_urls.length} Pages)`,
                          `Original Paper Photos (${paperToDisplay.photo_urls.length} Pages)`
                        )}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2.5 py-1 font-bold text-sky-200">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {t(
                          lang,
                          'Asli Paper Ki Photo Jald Upload Hogi',
                          'Original Paper Photos Coming Soon'
                        )}
                      </span>
                    </span>
                  )}
                </div>

                <h2 className="text-lg font-extrabold text-[#F4F1E8] sm:text-2xl">
                  {`UPMSP Original Paper - Year ${paperToDisplay.year}`} ·{' '}
                  {subMeta ? t(lang, subMeta.name_hi, subMeta.name_en) : paperToDisplay.subject}
                </h2>

                {/* Paper Metadata Strip: Code, Set, Marks, Time */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-[#C7C4B8]">
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-[#F4F1E8]">
                    <Hash className="h-3.5 w-3.5 text-[#E8BE59]" />
                    <span>{t(lang, 'पेपर कोड:', 'Paper Code:')} {paperToDisplay.paper_code}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#F4F1E8]">
                    <Layers className="h-3.5 w-3.5 text-[#E8BE59]" />
                    <span>{paperToDisplay.set_label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t(lang, `पूर्णांक: ${paperToDisplay.total_marks}`, `Total Marks: ${paperToDisplay.total_marks}`)}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300">
                    <Clock className="h-3.5 w-3.5" />
                    <span>{t(lang, '3 घंटे 15 मिनट', '3 Hours 15 Minutes')}</span>
                  </span>
                  <span className="text-[#959BB0]">
                    {t(lang, `${paperToDisplay.question_count} प्रश्न-उत्तर`, `${paperToDisplay.question_count} Q&As`)}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {paperToDisplay.locked ? (
                  <button
                    type="button"
                    onClick={handleOpenLocked}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <Lock className="h-4 w-4" />
                    <span>
                      {!user
                        ? t(lang, 'लॉगिन करें', 'Login')
                        : t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}
                    </span>
                  </button>
                ) : (
                  <>
                    {activePdfFilename && (
                      <button
                        type="button"
                        onClick={() =>
                          setPdfViewer({
                            filename: activePdfFilename,
                            title: `UPMSP ${paperToDisplay.year} · ${subMeta ? t(lang, subMeta.name_hi, subMeta.name_en) : paperToDisplay.subject} (${paperToDisplay.paper_code})`,
                          })
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <FileText className="h-4 w-4" />
                        <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                      </button>
                    )}
                    {hasRealPhotos && (
                      <button
                        type="button"
                        onClick={() => handleOpenPhotoViewer(paperToDisplay, 0)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold ${
                          activePdfFilename
                            ? 'border border-[#D9A93E]/60 bg-[#071124] text-[#F6DC8C] hover:bg-[#14284C]'
                            : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                        }`}
                      >
                        <ImageIcon className="h-4 w-4" />
                        <span>{t(lang, 'पेपर देखें', 'View Paper')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleScrollToQa}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                    >
                      <BookOpen className="h-4 w-4" />
                      <span>{t(lang, 'प्रश्न-उत्तर देखें', 'View Q&A')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Honest notice for the other 29 papers without photos yet */}
            {!paperToDisplay.locked && !hasRealPhotos && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-sky-500/30 bg-sky-950/25 px-4 py-3 text-xs font-semibold text-sky-200">
                <ImageIcon className="h-4 w-4 shrink-0 text-sky-300" />
                <span>
                  {user?.role === 'admin' || user?.subscription_status === 'active'
                    ? t(
                        lang,
                        'असली पेपर की फोटो जल्द अपलोड होगी — तब तक नीचे इस पेपर के सभी 20 प्रश्न और उत्तर साफ़ टेक्स्ट में पढ़ें।',
                        'Original paper photos coming soon — until then, read all 20 clean text questions and answers right below.'
                      )
                    : t(
                        lang,
                        'इस वर्ष का 1 सबसे महत्वपूर्ण प्रश्न + उत्तर FREE है। बाकी सभी प्रश्न व उत्तर ₹49 प्रीमियम में अनलॉक करें।',
                        '1 most important question + answer from this year is FREE. Unlock all remaining questions & answers in ₹49 Premium.'
                      )}
                </span>
              </div>
            )}
          </div>

          {/* Admin-Uploaded Photo / PDF / Extra PYQs for Selected Year & Subject */}
          {(() => {
            const uploadedForYear = subjectPyqs.filter(
              (q) =>
                Number(q.year) === selectedYear &&
                (Boolean(q.photo_url) ||
                  Boolean(q.pdf_filename) ||
                  Boolean(q.storage_url) ||
                  String(q.source || '').includes('Admin Upload'))
            );
            if (uploadedForYear.length === 0) return null;
            return (
              <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                    {t(
                      lang,
                      `${selectedYear} अपलोड किए गए PYQ (Photo / PDF)`,
                      `${selectedYear} Uploaded PYQs (Photo / PDF)`
                    )}
                  </h3>
                  <span className="rounded-md bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
                    {uploadedForYear.length}
                  </span>
                </div>
                <div className="space-y-3">
                  {uploadedForYear.map((pyq, idx) => (
                    <article
                      key={`up-pyq-${pyq.id}`}
                      className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono-tabular font-bold text-[#E8BE59]">
                          {`PYQ ${idx + 1} · UP Board ${pyq.year} · ${pyq.marks} ${t(lang, 'अंक', 'Marks')}`}
                        </span>
                        {pyq.locked && (
                          <span className="rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            Premium ₹49
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#F4F1E8] whitespace-pre-line">
                        {lang === 'en' ? pyq.questionEn || pyq.question : pyq.question}
                      </p>
                      {pyq.locked ? (
                        <button
                          type="button"
                          onClick={handleOpenLocked}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124]"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>
                            {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}
                          </span>
                        </button>
                      ) : (
                        <div className="space-y-2.5">
                          {pyq.photo_url && (
                            <div className="overflow-hidden rounded-xl border border-[#1E3766] bg-[#0B1830] p-2">
                              <img
                                src={pyq.photo_url}
                                alt={pyq.question}
                                loading="lazy"
                                className="max-h-96 w-full rounded-lg object-contain"
                              />
                            </div>
                          )}
                          {((pyq.pdf_filename && pyq.pdf_filename !== 'LOCKED_PREMIUM') || pyq.storage_url) && (
                            <div className="flex flex-wrap gap-2">
                              <a
                                href={pyq.storage_url || buildPdfUrl(pyq.pdf_filename || '', 'view')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                              </a>
                            </div>
                          )}
                          {(pyq.correctAnswer || pyq.answerEn) && (
                            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
                              <span className="font-semibold text-[#E8BE59]">
                                {t(lang, 'उत्तर: ', 'Answer: ')}
                              </span>
                              {lang === 'en' ? pyq.answerEn || pyq.correctAnswer : pyq.correctAnswer}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Exact Answer Key Card (for 2026 Hindi) */}
          {!paperToDisplay.locked && paperToDisplay.answer_key && (
            <div className="rounded-2xl border border-emerald-500/40 bg-[#0B1830] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-300 sm:text-base">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{`Answer Key — ${paperToDisplay.year} ${subMeta ? t(lang, subMeta.name_hi, subMeta.name_en) : paperToDisplay.subject} (${paperToDisplay.paper_code})`}</span>
                </h3>
              </div>
              <p className="rounded-xl border border-emerald-500/25 bg-[#071124] px-3.5 py-2.5 font-mono-tabular text-xs font-bold leading-relaxed text-[#F4F1E8] sm:text-sm">
                {paperToDisplay.answer_key}
              </p>
              {answerKeyPairs.length > 0 && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-10">
                  {answerKeyPairs.map((pair) => {
                    const [qLabel, ansLetter] = pair.split('-');
                    return (
                      <div
                        key={pair}
                        className="flex flex-col items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-950/25 px-2 py-1.5 font-mono-tabular"
                      >
                        <span className="text-[10px] font-semibold text-[#C7C4B8]">{qLabel}</span>
                        <span className="text-sm font-extrabold text-emerald-300">{ansLetter}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Questions & Answers List (Clean Readable Text — Zero Broken PDF) */}
          <div ref={qaSectionRef} className="scroll-mt-4">
            {paperLockedError ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D9A93E]/15">
                  <Lock className="h-6 w-6 text-[#E8BE59]" />
                </div>
                <h3 className="text-lg font-bold text-[#F4F1E8]">
                  {t(
                    lang,
                    `UPMSP Original Paper - Year ${paperToDisplay.year} प्रीमियम में उपलब्ध है`,
                    `UPMSP Original Paper - Year ${paperToDisplay.year} is a Premium Paper`
                  )}
                </h3>
                <p className="max-w-md text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
                  {t(
                    lang,
                    'हर विषय में 5 साल के PYQ में से 1 वर्ष का 1 सबसे महत्वपूर्ण प्रश्न + उत्तर FREE है। बाकी सभी PYQ और उत्तर ₹49 प्रीमियम में तुरंत खुलते हैं।',
                    '1 most important question + answer from the latest year is FREE per subject. Unlock all remaining 5-year PYQs & full answers in ₹49 Premium.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={handleOpenLocked}
                  className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <Crown className="h-4 w-4" />
                  <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}</span>
                </button>
              </div>
            ) : loadingQuestions ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-sm text-[#C7C4B8]">
                <Loader2 className="h-5 w-5 animate-spin text-[#E8BE59]" />
                <span>{t(lang, 'पेपर के 20 प्रश्न और उत्तर लोड हो रहे हैं...', 'Loading all 20 questions & answers...')}</span>
              </div>
            ) : questionsError ? (
              <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{questionsError}</span>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#F6DC8C]">
                    <BookOpen className="h-4 w-4 text-[#E8BE59]" />
                    <span>
                      {t(
                        lang,
                        'प्रश्न-उत्तर (Question-Answer · साफ़ टेक्स्ट में)',
                        'Question-Answer (Clean Text Format)'
                      )}
                    </span>
                  </h3>
                  <span className="font-mono-tabular text-xs font-semibold text-[#C7C4B8]">
                    {t(
                      lang,
                      `कुल प्रश्न: ${questions.length} / ${totalQuestions}`,
                      `Showing: ${questions.length} / ${totalQuestions} Questions`
                    )}
                  </span>
                </div>

                {questions.map((q, idx) => {
                  const qLang = getSubjectContentLang(paperToDisplay?.subject || selectedSubject, lang);
                  const qText = qLang === 'en' ? q.question_en : q.question_hi;
                  const opts = qLang === 'en' ? q.options_en : q.options_hi;
                  const ans = qLang === 'en' ? q.correct_answer_en : q.correct_answer_hi;
                  const exp = qLang === 'en' ? q.explanation_en : q.explanation_hi;
                  const isMcq = q.section_type === 'mcq';
                  const prevIsMcq = idx > 0 && questions[idx - 1].section_type === 'mcq';
                  const showSectionBHeader = !isMcq && prevIsMcq;

                  return (
                    <div key={q.id} className="space-y-4">
                      {showSectionBHeader && (
                        <div className="mt-6 rounded-2xl border border-[#D9A93E]/45 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] px-5 py-3.5">
                          <p className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                            {t(
                              lang,
                              'खण्ड ‘ब’ — वर्णनात्मक प्रश्न एवं मॉडल उत्तर (Model Answers · 50 अंक)',
                              'Section B — Descriptive Questions & Full Model Answers (50 Marks)'
                            )}
                          </p>
                        </div>
                      )}
                      <article className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md bg-[#D9A93E] px-2 py-0.5 font-mono-tabular font-extrabold text-[#071124]">
                              {`Q${q.q_number}`}
                            </span>
                            <span className="rounded-md border border-[#1E3766] bg-[#071124] px-2 py-0.5 font-semibold text-[#F6DC8C]">
                              {isMcq
                                ? t(lang, 'खण्ड (अ) · बहुविकल्पीय (MCQ)', 'Section A · MCQ')
                                : q.section_type === 'long'
                                  ? t(lang, 'खण्ड (ब) · वर्णनात्मक / दीर्घ उत्तरीय', 'Section B · Long Answer')
                                  : t(lang, 'खण्ड (ब) · वर्णनात्मक / लघु उत्तरीय', 'Section B · Short Answer')}
                            </span>
                          </div>
                          <span className="font-mono-tabular font-bold text-emerald-300">
                            {`[${q.marks} ${t(lang, 'अंक', q.marks === 1 ? 'Mark' : 'Marks')}]`}
                          </span>
                        </div>

                        <p className="whitespace-pre-line text-sm font-bold leading-relaxed text-[#F4F1E8] sm:text-base">
                          {qText}
                        </p>

                        {q.locked ? (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={handleOpenLocked}
                              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>{!user ? t(lang, 'लॉगिन करें', 'Login') : t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}</span>
                            </button>
                          </div>
                        ) : (
                          <>
                            {isMcq && opts.length > 0 && (
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {opts.map((opt, oIdx) => {
                                  const letter = OPTION_LETTERS[oIdx] || String(oIdx + 1);
                                  const isCorrectOpt = ans.trim().startsWith(`(${letter})`);
                                  return (
                                    <div
                                      key={letter}
                                      className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                                        isCorrectOpt
                                          ? 'border-emerald-500/60 bg-emerald-950/35 text-emerald-200 font-semibold'
                                          : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                                      }`}
                                    >
                                      <span className="font-mono-tabular font-bold shrink-0">({letter})</span>
                                      <span>{opt}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 text-xs sm:text-sm">
                              <p className="font-bold text-emerald-300">
                                <CheckCircle2 className="mr-1.5 inline h-4 w-4 align-text-bottom" />
                                <span>
                                  {isMcq
                                    ? t(lang, 'सही उत्तर: ', 'Correct Answer: ')
                                    : 'Model Answer:'}
                                </span>
                                {isMcq && (
                                  <span className="font-semibold text-[#F4F1E8]">{ans}</span>
                                )}
                              </p>
                              {!isMcq && (
                                <p className="whitespace-pre-line leading-7 text-[#F4F1E8]">
                                  {ans}
                                </p>
                              )}
                              {exp && (
                                <p className="whitespace-pre-line border-t border-emerald-500/20 pt-2 text-xs leading-relaxed text-[#C7C4B8]">
                                  <strong className="text-[#E8BE59]">
                                    {t(lang, 'नोट: ', 'Note: ')}
                                  </strong>
                                  {exp}
                                </p>
                              )}
                            </div>
                          </>
                        )}
                      </article>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {photoViewer && (
        <PaperPhotoViewerModal
          lang={lang}
          title={photoViewer.title}
          photos={photoViewer.photos}
          initialIndex={photoViewer.initialIndex}
          onClose={() => setPhotoViewer(null)}
        />
      )}

      {pdfViewer && (
        <PdfViewerModal
          filename={pdfViewer.filename}
          title={pdfViewer.title}
          lang={lang}
          onClose={() => setPdfViewer(null)}
        />
      )}
    </div>
  );
}
