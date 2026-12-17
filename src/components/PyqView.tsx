import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Filter,
  FlaskConical,
  HardDrive,
  Hash,
  Loader2,
  Lock,
  Play,
  Repeat,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ChapterItem,
  CmsPdfItem,
  Language,
  PyqQuestionItem,
  PyqQuestionType,
  PyqStudentProgressSummary,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { BOARD_PAPER_YEARS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, downloadPdfSecure, t } from '../lib/api.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { auth } from '../firebase.ts';
import { isFirebaseStudentReady, syncPyqBookmarkToFirestore, syncTestAttemptToFirestore } from '../lib/firestoreSync.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

interface YearCountRow {
  year: number;
  total: number;
  verified_count: number;
  repeated_count?: number;
}

interface SubjectCountRow {
  subject: SubjectId;
  total: number;
  verified_count: number;
  repeated_count?: number;
}

interface PyqPracticeReviewItem {
  id: number;
  question: string;
  year: number;
  chapter: string;
  marks: number;
  verified: boolean;
  source: string;
  options: string[];
  selected: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
}

interface PyqPracticeResult {
  total_questions: number;
  correct_count: number;
  score_percent: number;
  saved_to_profile: boolean;
  review: PyqPracticeReviewItem[];
}

const QUESTION_TYPE_META: Record<PyqQuestionType, { hi: string; en: string }> = {
  mcq: { hi: 'बहुविकल्पीय (MCQ)', en: 'Objective (MCQ)' },
  very_short: { hi: 'अति लघु उत्तरीय', en: 'Very Short Answer' },
  short: { hi: 'लघु उत्तरीय', en: 'Short Answer' },
  long: { hi: 'दीर्घ उत्तरीय', en: 'Long Answer' },
  important: { hi: 'महत्वपूर्ण प्रश्न', en: 'Important Question' },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const MARKS_FILTER_OPTIONS = [1, 2, 3, 4, 5] as const;

function parseSolutionStepLines(raw: string): string[] {
  return String(raw || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function getSubjectAnswerStyleMeta(subject: SubjectId, lang: Language): {
  heading: string;
  accentClass: string;
  badgeText: string;
} {
  if (subject === 'maths') {
    return {
      heading: t(lang, 'गणित चरण-दर-चरण हल (Step-by-Step Solution)', 'Mathematics Step-by-Step Solution'),
      accentClass: 'border-amber-500/35 bg-amber-950/20 text-amber-200',
      badgeText: t(lang, 'Step-by-Step Maths', 'Step-by-Step Maths'),
    };
  }
  if (subject === 'science') {
    return {
      heading: t(lang, 'विज्ञान व्याख्या व सिद्धांत (Scientific Explanation)', 'Scientific Explanation & Key Concept'),
      accentClass: 'border-cyan-500/35 bg-cyan-950/20 text-cyan-200',
      badgeText: t(lang, 'Science Explanation', 'Science Explanation'),
    };
  }
  return {
    heading: t(
      lang,
      'सरल भाषा में उत्तर एवं मुख्य बिंदु (Easy-to-Understand Guide)',
      'Easy-to-Understand Answer & Exam Key Points'
    ),
    accentClass: 'border-emerald-500/30 bg-emerald-950/15 text-emerald-200',
    badgeText: t(lang, 'Easy Exam Answer', 'Easy Exam Answer'),
  };
}

export function PyqView({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  const [viewMode, setViewMode] = useState<'questions' | 'important' | 'repeated' | 'papers'>('questions');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<number | 'all' | '2016_2025' | '2020_2026'>('all');
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>('all');
  const [selectedType, setSelectedType] = useState<PyqQuestionType | 'all'>('all');
  const [selectedMarks, setSelectedMarks] = useState<string>('all');
  const [repeatedOnly, setRepeatedOnly] = useState(false);
  const [sortMode, setSortMode] = useState<'year_desc' | 'qnum_asc' | 'most_repeated' | 'marks_desc'>('year_desc');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | '1' | '0'>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');

  const [questions, setQuestions] = useState<PyqQuestionItem[]>([]);
  const [yearCounts, setYearCounts] = useState<YearCountRow[]>([]);
  const [subjectCounts, setSubjectCounts] = useState<SubjectCountRow[]>([]);
  const [paperPdfs, setPaperPdfs] = useState<CmsPdfItem[]>([]);
  const [loadingPapers, setLoadingPapers] = useState(true);
  const [downloadingPaperId, setDownloadingPaperId] = useState<number | null>(null);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [progress, setProgress] = useState<PyqStudentProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [viewingQuestionId, setViewingQuestionId] = useState<number | null>(null);
  const [busyStateId, setBusyStateId] = useState<number | null>(null);
  const [pdfModal, setPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    downloadName?: string;
    title: string;
  } | null>(null);

  // Interactive PYQ Practice Test state
  const [testPhase, setTestPhase] = useState<'browse' | 'running' | 'result'>('browse');
  const [testQuestions, setTestQuestions] = useState<PyqQuestionItem[]>([]);
  const [testAnswers, setTestAnswers] = useState<Record<number, string>>({});
  const [testSecondsLeft, setTestSecondsLeft] = useState(0);
  const [testStartMs, setTestStartMs] = useState(0);
  const [testSubmitting, setTestSubmitting] = useState(false);
  const [testResult, setTestResult] = useState<PyqPracticeResult | null>(null);
  const [testError, setTestError] = useState('');

  const loadChapters = useCallback(async () => {
    try {
      const res = await apiRequest<{ chapters: ChapterItem[] }>('/api/chapters');
      setChapters(res.chapters || []);
    } catch {
      setChapters([]);
    }
  }, []);

  const loadProgress = useCallback(async () => {
    try {
      const res = await apiRequest<{ progress: PyqStudentProgressSummary }>('/api/pyq/progress');
      setProgress(res.progress || null);
    } catch {
      // ignore transient error
    }
  }, []);

  const loadPapers = useCallback(async () => {
    setLoadingPapers(true);
    try {
      const res = await apiRequest<{ pdfs: CmsPdfItem[] }>('/api/pdfs-library');
      const onlyPapers = (res.pdfs || []).filter(
        (p) => p.content_type === 'pyq' || p.content_type === 'board_paper'
      );
      setPaperPdfs(onlyPapers);
    } catch {
      setPaperPdfs([]);
    } finally {
      setLoadingPapers(false);
    }
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (selectedSubject !== 'all') params.set('subject', selectedSubject);
      if (selectedYear === '2016_2025') {
        params.set('yearFrom', '2016');
        params.set('yearTo', '2025');
      } else if (selectedYear === '2020_2026') {
        params.set('yearFrom', '2020');
        params.set('yearTo', '2026');
      } else if (selectedYear !== 'all') {
        params.set('year', String(selectedYear));
      }
      if (selectedChapterId !== 'all') params.set('chapterId', String(selectedChapterId));
      if (selectedType !== 'all') params.set('questionType', selectedType);
      if (selectedMarks !== 'all') params.set('marks', selectedMarks);
      if (viewMode === 'important') params.set('importantOnly', '1');
      if (viewMode === 'repeated' || repeatedOnly) params.set('repeatedOnly', '1');
      const effectiveSort = viewMode === 'repeated' && sortMode === 'year_desc' ? 'most_repeated' : sortMode;
      if (effectiveSort !== 'year_desc') params.set('sort', effectiveSort);
      if (verifiedFilter !== 'all') params.set('verified', verifiedFilter);
      if (bookmarkedOnly) params.set('bookmarked', '1');
      if (appliedSearch.trim().length >= 2) params.set('q', appliedSearch.trim());

      const qs = params.toString();
      const res = await apiRequest<{
        questions: PyqQuestionItem[];
        yearCounts: YearCountRow[];
        subjectCounts?: SubjectCountRow[];
      }>(`/api/pyq${qs ? `?${qs}` : ''}`);
      setQuestions(res.questions || []);
      setYearCounts(res.yearCounts || []);
      setSubjectCounts(res.subjectCounts || []);
    } catch (err: any) {
      setLoadError(err?.message || t(lang, 'PYQ प्रश्न लोड करने में समस्या आई।', 'Failed to load PYQ questions.'));
    } finally {
      setLoading(false);
    }
  }, [
    viewMode,
    selectedSubject,
    selectedYear,
    selectedChapterId,
    selectedType,
    selectedMarks,
    repeatedOnly,
    sortMode,
    verifiedFilter,
    bookmarkedOnly,
    appliedSearch,
    lang,
  ]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  useEffect(() => {
    void loadProgress();
    void loadPapers();
  }, [loadProgress, loadPapers, user?.id, user?.subscription_status, user?.role]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions, user?.id, user?.subscription_status, user?.role]);

  // Countdown timer when PYQ Practice Test is active
  useEffect(() => {
    if (testPhase !== 'running') return;
    const id = window.setInterval(() => {
      setTestSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [testPhase]);

  const autoSubmittedRef = useRef(false);
  const submitPracticeRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (testPhase === 'running' && testSecondsLeft === 0 && testQuestions.length > 0 && !testSubmitting && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      void submitPracticeRef.current();
    }
  }, [testPhase, testSecondsLeft, testQuestions.length, testSubmitting]);

  const chaptersForSelectedSubject = useMemo(
    () => (selectedSubject === 'all' ? chapters : chapters.filter((c) => c.subject_id === selectedSubject)),
    [chapters, selectedSubject]
  );

  const yearCountMap = useMemo(() => {
    const map = new Map<number, YearCountRow>();
    for (const row of yearCounts) {
      map.set(row.year, row);
    }
    return map;
  }, [yearCounts]);

  const subjectCountMap = useMemo(() => {
    const map: Record<string, SubjectCountRow> = {};
    for (const row of subjectCounts) {
      map[row.subject] = row;
    }
    return map;
  }, [subjectCounts]);

  const filteredPaperPdfs = useMemo(() => {
    const q = appliedSearch.trim().toLowerCase();
    return paperPdfs.filter((p) => {
      if (selectedSubject !== 'all' && p.subject !== selectedSubject) return false;
      if (selectedYear === '2016_2025') {
        if (!p.exam_year || p.exam_year < 2016 || p.exam_year > 2025) return false;
      } else if (selectedYear === '2020_2026') {
        if (!p.exam_year || p.exam_year < 2020 || p.exam_year > 2026) return false;
      } else if (selectedYear !== 'all' && p.exam_year !== selectedYear) {
        return false;
      }
      if (q) {
        const hay = `${p.title} ${p.description} ${p.source} ${p.exam_year || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [paperPdfs, selectedSubject, selectedYear, appliedSearch]);

  const unlockedMcqs = useMemo(
    () => questions.filter((q) => q.questionType === 'mcq' && !q.locked && q.options.length === 4),
    [questions]
  );

  const toggleReveal = (id: number) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const revealAllVisible = (show: boolean) => {
    const next: Record<number, boolean> = {};
    if (show) {
      for (const q of questions) {
        if (!q.locked) next[q.id] = true;
      }
    }
    setRevealedIds(next);
  };

  const handleToggleStudentState = async (q: PyqQuestionItem, field: 'bookmarked' | 'practiced') => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin') return;

    const nextBookmarked = field === 'bookmarked' ? !q.bookmarked : Boolean(q.bookmarked);
    const nextPracticed = field === 'practiced' ? !q.practiced : Boolean(q.practiced);

    setBusyStateId(q.id);
    try {
      await apiRequest('/api/pyq/state', {
        method: 'POST',
        body: JSON.stringify({
          pyqId: q.id,
          bookmarked: nextBookmarked,
          practiced: nextPracticed,
        }),
      });

      setQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id ? { ...item, bookmarked: nextBookmarked, practiced: nextPracticed } : item
        )
      );

      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        void syncPyqBookmarkToFirestore({
          uid: auth.currentUser.uid,
          pyqId: q.id,
          subject: q.subject,
          year: q.year,
          bookmarked: nextBookmarked,
          practiced: nextPracticed,
        }).catch(() => {});
      }

      void loadProgress();
    } catch {
      // ignore transient error
    } finally {
      setBusyStateId(null);
    }
  };

  const startPracticeTest = () => {
    setTestError('');
    if (unlockedMcqs.length === 0) {
      setTestError(
        t(
          lang,
          'वर्तमान फ़िल्टर में कोई अनलॉक्ड MCQ प्रश्न उपलब्ध नहीं है। कृपया फ़िल्टर बदलें या एडमिन द्वारा प्रकाशित MCQ PYQ चुनें।',
          'No unlocked MCQ questions match the current filters. Adjust filters or wait for Admin-published MCQ PYQs.'
        )
      );
      return;
    }
    const picked = [...unlockedMcqs].sort(() => Math.random() - 0.5).slice(0, 20);
    autoSubmittedRef.current = false;
    setTestQuestions(picked);
    setTestAnswers({});
    setTestResult(null);
    setTestSecondsLeft(picked.length * 60);
    setTestStartMs(Date.now());
    setTestPhase('running');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitPracticeTest = async () => {
    setTestSubmitting(true);
    setTestError('');
    try {
      const payloadAnswers: Record<string, string> = {};
      for (const q of testQuestions) {
        payloadAnswers[String(q.id)] = testAnswers[q.id] || '';
      }
      const durationSeconds = Math.max(1, Math.round((Date.now() - testStartMs) / 1000));
      const res = await apiRequest<PyqPracticeResult>('/api/pyq/practice-submit', {
        method: 'POST',
        body: JSON.stringify({
          subject: selectedSubject,
          year: typeof selectedYear === 'number' ? selectedYear : null,
          chapterId: selectedChapterId === 'all' ? null : selectedChapterId,
          durationSeconds,
          answers: payloadAnswers,
        }),
      });
      setTestResult(res);
      setTestPhase('result');

      if (user && user.role === 'student' && isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        void syncTestAttemptToFirestore({
          uid: auth.currentUser.uid,
          testType: 'chapter',
          subjectId: selectedSubject,
          totalQuestions: res.total_questions,
          correctCount: res.correct_count,
          scorePercent: res.score_percent,
          durationSeconds,
        }).catch(() => {});
      }

      void loadProgress();
      void loadQuestions();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setTestError(err?.message || t(lang, 'प्रैक्टिस टेस्ट सबमिट करने में त्रुटि।', 'Failed to submit practice test.'));
    } finally {
      setTestSubmitting(false);
    }
  };
  submitPracticeRef.current = submitPracticeTest;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const progressPct =
    progress && progress.total_published > 0
      ? Math.min(100, Math.round((progress.practiced_count / progress.total_published) * 100))
      : 0;

  return (
    <div className="space-y-8 pb-12">
      {/* Header Section */}
      <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'UP BOARD CLASS 10 TOPPER · 2016 – 2026 सत्यापित PYQ संग्रह', 'UP BOARD CLASS 10 TOPPER · 2016 – 2026 Verified PYQ Archive')}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
            {t(
              lang,
              'PREVIOUS YEAR QUESTIONS (PYQ · 2020–2026 & 10-YEAR ARCHIVE)',
              'PREVIOUS YEAR QUESTIONS (PYQ · 2020–2026 & 10-YEAR ARCHIVE)'
            )}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-[#C7C4B8]">
            {t(
              lang,
              'सभी 6 विषयों के वर्षवार (2020–2026 व 2016–2026) एवं अध्यायवार सत्यापित प्रश्न, विस्तृत समाधान, बुकमार्क, प्रगति ट्रैकिंग और प्रैक्टिस टेस्ट। केवल प्रमाणित वास्तविक प्रश्न ही "सत्यापित Actual PYQ" के रूप में दिखाए जाते हैं।',
              'Subject-wise, year-wise (2020–2026 & 2016–2026), and chapter-wise verified questions with step-by-step solutions, bookmarks, progress tracking, and practice tests. Only verified past exam questions appear as "Actual PYQ".'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {testPhase === 'browse' && (
            <button
              type="button"
              onClick={startPracticeTest}
              disabled={unlockedMcqs.length === 0}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50 whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              <span>
                {t(
                  lang,
                  `PYQ प्रैक्टिस टेस्ट (${unlockedMcqs.length} MCQ)`,
                  `PYQ Practice Test (${unlockedMcqs.length} MCQ)`
                )}
              </span>
            </button>
          )}
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D9A93E]/40 bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C] whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t(lang, 'एडमिन PYQ प्रबंधन', 'Admin PYQ Manager')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Student Progress, Repeated Questions & Verification Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'प्रकाशित PYQ बैंक', 'Published PYQ Bank')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
            {progress?.total_published ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            <span className="text-emerald-300 font-semibold">{progress?.total_verified_pyq ?? 0} Actual PYQ</span>
            {' · '}
            <span className="text-sky-300">{progress?.total_practice_questions ?? 0} Practice</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'बार-बार पूछे गए PYQ', 'Repeated PYQs')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-300">
            {progress?.repeated_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, '2+ वर्षों में पुनरावृत्त प्रश्न', 'Asked across 2+ board years')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'विषयवार प्रश्नपत्र PDF', 'Question Paper PDFs')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
            {paperPdfs.length}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, '2016–2026 डाउनलोड हेतु', '2016–2026 preview & download')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'बुकमार्क किए गए प्रश्न', 'Bookmarked Questions')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F6DC8C]">
            {progress?.bookmarked_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {user
              ? t(lang, 'त्वरित रिवीजन हेतु सहेजे गए', 'Saved for quick revision')
              : t(lang, 'बुकमार्क हेतु लॉगिन करें', 'Login to save bookmarks')}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'आपकी PYQ प्रगति', 'Your PYQ Progress')}
            </p>
            <span className="font-mono-tabular text-xs font-bold text-[#E8BE59]">{progressPct}%</span>
          </div>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
            {progress?.practiced_count ?? 0}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#071124]">
            <div className="h-full rounded-full bg-[#D9A93E]" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* MODE A: INTERACTIVE PYQ PRACTICE TEST RUNNING                       */}
      {/* =================================================================== */}
      {testPhase === 'running' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-4">
            <div>
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, '10 YEARS PYQ प्रैक्टिस टेस्ट चालू है', '10 YEARS PYQ Practice Test in Progress')}
              </p>
              <p className="text-sm font-bold text-[#F4F1E8]">
                {Object.keys(testAnswers).length} / {testQuestions.length}{' '}
                {t(lang, 'प्रश्न उत्तरित', 'questions answered')}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 font-mono-tabular text-sm font-bold text-[#F6DC8C]">
                <Clock className="h-4 w-4 text-[#E8BE59]" />
                <span>{formatTimer(testSecondsLeft)}</span>
              </div>
              <button
                type="button"
                onClick={() => setTestPhase('browse')}
                className="min-h-[40px] rounded-xl border border-[#1E3766] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
              >
                {t(lang, 'बाहर निकलें', 'Exit Test')}
              </button>
            </div>
          </div>

          {testError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              {testError}
            </div>
          )}

          <div className="space-y-4">
            {testQuestions.map((q, idx) => {
              const sub = SUBJECT_MAP[q.subject];
              const chosen = testAnswers[q.id] || '';
              return (
                <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                    <span className="font-mono-tabular font-bold text-[#E8BE59]">Q{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t(lang, sub.name_hi, sub.name_en)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{q.year}</span>
                    <span aria-hidden="true">·</span>
                    <span>{q.chapter}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{q.marks} {t(lang, 'अंक', 'Marks')}</span>
                    <span aria-hidden="true">·</span>
                    <span className={q.verified ? 'font-semibold text-emerald-300' : 'font-semibold text-sky-300'}>
                      {q.verified
                        ? t(lang, 'सत्यापित Actual PYQ', 'Verified Actual PYQ')
                        : t(lang, 'Practice Question', 'Practice Question')}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm font-semibold leading-relaxed text-[#F4F1E8] whitespace-pre-line">
                    {q.question}
                  </p>
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {q.options.map((opt, optIdx) => {
                      const letter = OPTION_LETTERS[optIdx];
                      const active = chosen === letter;
                      return (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => setTestAnswers((prev) => ({ ...prev, [q.id]: letter }))}
                          className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors ${
                            active
                              ? 'border-[#D9A93E] bg-[#162C54] text-[#F6DC8C]'
                              : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/50'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-bold ${
                              active ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#0B1830] text-[#959BB0]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={testSubmitting}
              onClick={() => void submitPracticeTest()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>
                {testSubmitting
                  ? t(lang, 'मूल्यांकन हो रहा है...', 'Evaluating Test...')
                  : t(lang, 'टेस्ट सबमिट करें व स्कोर देखें', 'Submit Test & View Score')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE B: PYQ PRACTICE TEST RESULT & DETAILED REVIEW                  */}
      {/* =================================================================== */}
      {testPhase === 'result' && testResult && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <Award className="h-10 w-10 text-[#E8BE59] shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-[#E8BE59]">
                    {t(lang, 'PYQ प्रैक्टिस टेस्ट परिणाम', 'PYQ Practice Test Result')}
                  </p>
                  <h2 className="mt-0.5 text-2xl font-bold text-[#F4F1E8]">
                    {testResult.correct_count} / {testResult.total_questions}{' '}
                    <span className="font-mono-tabular text-[#E8BE59]">({testResult.score_percent}%)</span>
                  </h2>
                  <p className="mt-1 text-xs text-[#C7C4B8]">
                    {testResult.saved_to_profile
                      ? t(lang, 'आपका स्कोर और अभ्यास प्रगति आपके खाते में स्थायी रूप से सेव हो गई है।', 'Your score and practiced progress have been saved permanently to your profile.')
                      : t(lang, 'अंक स्थायी रूप से सेव करने के लिए छात्र लॉगिन करें।', 'Sign in as a student to save your PYQ practice scores permanently.')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={startPracticeTest}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t(lang, 'पुनः प्रैक्टिस टेस्ट दें', 'Retake Practice Test')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTestPhase('browse')}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F4F1E8]"
                >
                  <span>{t(lang, 'PYQ सूची पर लौटें', 'Back to PYQ Bank')}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {testResult.review.map((item, idx) => (
              <div key={item.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[#959BB0]">
                    <span className="font-mono-tabular font-bold text-[#E8BE59]">Q{idx + 1}</span>
                    <span>·</span>
                    <span className="font-mono-tabular">{item.year}</span>
                    <span>·</span>
                    <span>{item.chapter}</span>
                    <span>·</span>
                    <span className={item.verified ? 'font-semibold text-emerald-300' : 'font-semibold text-sky-300'}>
                      {item.verified ? 'Actual PYQ' : 'Practice Question'}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      item.isCorrect ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {item.isCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" /> {t(lang, 'सही उत्तर', 'Correct')}
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4" /> {t(lang, 'गलत / अनुत्तरित', 'Incorrect / Skipped')}
                      </>
                    )}
                  </span>
                </div>

                <p className="mt-2 text-sm font-semibold text-[#F4F1E8]">{item.question}</p>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                  {item.options.map((opt, oi) => {
                    const letter = OPTION_LETTERS[oi];
                    const isRight = letter === item.correctAnswer;
                    const isPickedWrong = letter === item.selected && !isRight;
                    return (
                      <div
                        key={letter}
                        className={`rounded-xl border px-3 py-2 ${
                          isRight
                            ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200 font-semibold'
                            : isPickedWrong
                              ? 'border-rose-500/60 bg-rose-950/40 text-rose-200'
                              : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                        }`}
                      >
                        <span className="font-mono-tabular font-bold mr-2">{letter}.</span>
                        {opt}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs leading-6 text-[#E6E2D6]">
                  <p className="font-semibold text-[#E8BE59]">
                    {t(lang, 'सही उत्तर:', 'Correct Answer:')} {item.correctAnswer}
                    {item.selected ? ` · ${t(lang, 'आपका उत्तर:', 'Your Answer:')} ${item.selected}` : ''}
                  </p>
                  {item.explanation && <p className="mt-1.5 whitespace-pre-line">{item.explanation}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODE C: BROWSE, SEARCH & FILTER 2016–2026 PYQ BANK & PAPERS         */}
      {/* =================================================================== */}
      {testPhase === 'browse' && (
        <div className="space-y-6">
          {/* 4-Section Switcher: All PYQs | Important Questions | Verified Repeated Questions | Question Papers PDF */}
          <div className="grid grid-cols-1 gap-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-2 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setViewMode('questions');
                setRepeatedOnly(false);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                viewMode === 'questions'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t(lang, `सभी PYQ प्रश्न (${progress?.total_published ?? 0})`, `All PYQ Q&A (${progress?.total_published ?? 0})`)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewMode('important');
                setRepeatedOnly(false);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                viewMode === 'important'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
              }`}
            >
              <Star className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t(lang, `महत्वपूर्ण प्रश्न (${progress?.important_count ?? 0})`, `Important Questions (${progress?.important_count ?? 0})`)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewMode('repeated');
                setRepeatedOnly(true);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                viewMode === 'repeated'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
              }`}
            >
              <Repeat className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t(lang, `पुनरावृत्त प्रश्न (${progress?.repeated_count ?? 0})`, `Repeated Questions (${progress?.repeated_count ?? 0})`)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('papers')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                viewMode === 'papers'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
              }`}
            >
              <FileArchive className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t(lang, `प्रश्नपत्र PDF (${paperPdfs.length})`, `Question Papers PDF (${paperPdfs.length})`)}
              </span>
            </button>
          </div>

          {/* Section-Specific Context & Authenticity Policy Banner */}
          <div className="flex flex-col gap-2 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs leading-5 text-[#C7C4B8]">
              <AlertCircle className="mt-0.5 h-4 w-4 text-[#E8BE59] shrink-0" />
              <span>
                {viewMode === 'repeated'
                  ? t(
                      lang,
                      'सत्यापित पुनरावृत्त प्रश्न अनुभाग: यहाँ केवल 2016–2025 के सत्यापित बोर्ड प्रश्नपत्रों में 2 या अधिक बार पूछे गए प्रश्न ही उनकी सटीक पुनरावृत्ति संख्या व वर्षों के साथ दिखाए जाते हैं।',
                      'Verified Repeated Questions: Only questions confirmed across 2 or more verified UP Board papers (2016–2025) are listed here with verified repetition counts and years.'
                    )
                  : viewMode === 'important'
                    ? t(
                        lang,
                        'महत्वपूर्ण प्रश्न अनुभाग: परीक्षा की दृष्टि से सर्वाधिक उपयोगी विषयवार व अध्यायवार प्रश्न और उनके आसान उत्तर। असत्यापित उत्तरों को कभी आधिकारिक बोर्ड उत्तर नहीं बताया जाता।',
                        'Important Questions Section: High-priority subject and chapter questions with structured solutions. Unverified answers are never labeled as official board keys.'
                      )
                    : t(
                        lang,
                        'प्रमाणिकता नीति: बिना प्रमाण के किसी भी प्रश्न को वास्तविक Previous Year Question या किसी असत्यापित उत्तर को आधिकारिक उत्तर नहीं बताया जाता। हर प्रश्न में स्पष्ट वर्ष (2016–2025), प्रश्न क्रमांक, अंक (1–5) व उत्तर सत्यापन स्थिति दिखती है।',
                        'Authenticity Policy: We never invent official PYQs or publish unverified answers as official board keys. Every question shows its exact source year (2016–2025), question number, marks (1–5), and answer verification status.'
                      )}
              </span>
            </div>
            {viewMode !== 'papers' && questions.some((q) => !q.locked) && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => revealAllVisible(true)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                >
                  {t(lang, 'सभी उत्तर दिखाएँ', 'Show All Answers')}
                </button>
                <button
                  type="button"
                  onClick={() => revealAllVisible(false)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'सभी छिपाएँ', 'Hide All')}
                </button>
              </div>
            )}
          </div>

          {/* 1. Six Subject Selector (with Live Per-Subject PYQ Counts) */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#959BB0]">
              {t(lang, '1. विषय चुनें (सभी 6 विषय)', '1. Select Subject (All 6 Subjects)')}
            </p>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedSubject('all');
                  setSelectedChapterId('all');
                }}
                className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  selectedSubject === 'all'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({viewMode === 'papers' ? paperPdfs.length : progress?.total_published ?? 0})
              </button>
              {subjects.map((sub) => {
                const count =
                  viewMode === 'papers'
                    ? paperPdfs.filter((p) => p.subject === sub.id).length
                    : subjectCountMap[sub.id]?.total ?? 0;
                const active = selectedSubject === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      setSelectedSubject(sub.id);
                      setSelectedChapterId('all');
                    }}
                    className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A93E] text-[#071124]'
                        : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                    }`}
                  >
                    {t(lang, sub.name_hi, sub.name_en)}{' '}
                    <span className={active ? 'text-[#071124]/80' : 'text-[#959BB0]'}>({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Year Selector (2016 – 2026) with Year-Wise Total & Repeated Counts */}
          <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#959BB0]">
                {t(
                  lang,
                  '2. परीक्षा वर्ष चुनें (2016–2025 मुख्य 10 वर्ष · केवल सत्यापित पेपरों से पुनरावृत्ति गणना)',
                  '2. Select Exam Year (2016–2025 Archive · Verified-Only Repeated Counts)'
                )}
              </p>
              {viewMode === 'questions' && (
                <button
                  type="button"
                  onClick={() => setRepeatedOnly((prev) => !prev)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-3 py-1 text-[11px] font-bold transition-colors ${
                    repeatedOnly
                      ? 'border-amber-400 bg-amber-400 text-[#071124]'
                      : 'border-amber-500/40 bg-[#0B1830] text-amber-200 hover:border-amber-400'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  <span>
                    {t(lang, 'केवल सत्यापित पुनरावृत्त (Verified Repeated)', 'Verified Repeated Only')} ({progress?.repeated_count ?? 0})
                  </span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedYear('2016_2025')}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  selectedYear === '2016_2025'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#D9A93E]/40 bg-[#0B1830] text-[#F6DC8C] hover:border-[#D9A93E]'
                }`}
              >
                {t(lang, '2016–2025 (10 वर्ष संग्रह)', '2016–2025 (10-Yr Archive)')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedYear('2020_2026')}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  selectedYear === '2020_2026'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]'
                }`}
              >
                {t(lang, '2020–2026 (नवीनतम)', '2020–2026 (Recent)')}
              </button>
              <button
                type="button"
                onClick={() => setSelectedYear('all')}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                  selectedYear === 'all'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'सभी वर्ष (2016–2026)', 'All Years (2016–2026)')}
              </button>
              {BOARD_PAPER_YEARS.map((yr) => {
                const stat = yearCountMap.get(yr);
                const count =
                  viewMode === 'papers'
                    ? paperPdfs.filter(
                        (p) =>
                          p.exam_year === yr &&
                          (selectedSubject === 'all' || p.subject === selectedSubject)
                      ).length
                    : stat?.total ?? 0;
                const repCount = viewMode === 'questions' ? stat?.repeated_count ?? 0 : 0;
                const active = selectedYear === yr;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={`min-h-[38px] rounded-xl px-3 py-1.5 font-mono-tabular text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#D9A93E] text-[#071124]'
                        : 'border border-[#1E3766] bg-[#0B1830] text-[#E6E2D6] hover:border-[#D9A93E]/60'
                    }`}
                  >
                    <span>{yr}</span>
                    <span
                      className={`ml-1.5 text-[10px] ${
                        active ? 'text-[#071124]/80' : count > 0 ? 'text-emerald-300' : 'text-[#6D7794]'
                      }`}
                    >
                      ({count})
                    </span>
                    {repCount > 0 && (
                      <span
                        title={t(lang, `${yr} में ${repCount} पुनरावृत्त प्रश्न`, `${repCount} repeated questions in ${yr}`)}
                        className={`ml-1 text-[10px] ${active ? 'text-[#071124]' : 'text-amber-300'}`}
                      >
                        · {repCount}↻
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Search + Chapter + Marks (1, 2, 3, 5) + Question Type + Sort + Bookmarks */}
          <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(searchText);
              }}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    if (e.target.value.trim() === '') setAppliedSearch('');
                  }}
                  placeholder={
                    viewMode === 'papers'
                      ? t(lang, 'विषयवार प्रश्नपत्र, सेट कोड या वर्ष खोजें...', 'Search question papers, set code, or year...')
                      : t(lang, 'PYQ प्रश्न, अध्याय, उत्तर या बोर्ड पेपर स्रोत खोजें...', 'Search PYQ questions, chapters, explanations, or source...')
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
              >
                {t(lang, 'खोजें', 'Search')}
              </button>
            </form>

            {viewMode !== 'papers' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  value={selectedChapterId}
                  onChange={(e) => setSelectedChapterId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  aria-label={t(lang, 'अध्याय चुनें', 'Filter by Chapter')}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="all">{t(lang, 'सभी अध्याय (Chapter-wise)', 'All Chapters (Chapter-wise)')}</option>
                  {chaptersForSelectedSubject.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {selectedSubject === 'all' ? `[${SUBJECT_MAP[ch.subject_id]?.name_hi}] ` : ''}
                      {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedMarks}
                  onChange={(e) => setSelectedMarks(e.target.value)}
                  aria-label={t(lang, 'अंक फ़िल्टर', 'Filter by Marks')}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="all">{t(lang, 'सभी अंक (1, 2, 3, 4, 5 अंक)', 'All Marks (1, 2, 3, 4, 5 Marks)')}</option>
                  {MARKS_FILTER_OPTIONS.map((m) => (
                    <option key={m} value={String(m)}>
                      {m} {t(lang, 'अंक वाले प्रश्न', m === 1 ? 'Mark Questions' : 'Marks Questions')}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value as PyqQuestionType | 'all')}
                  aria-label={t(lang, 'प्रश्न प्रकार', 'Filter by Question Type')}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="all">{t(lang, 'सभी प्रश्न प्रकार', 'All Question Types')}</option>
                  {(Object.keys(QUESTION_TYPE_META) as PyqQuestionType[]).map((qt) => (
                    <option key={qt} value={qt}>
                      {t(lang, QUESTION_TYPE_META[qt].hi, QUESTION_TYPE_META[qt].en)}
                    </option>
                  ))}
                </select>

                <select
                  value={verifiedFilter}
                  onChange={(e) => setVerifiedFilter(e.target.value as 'all' | '1' | '0')}
                  aria-label={t(lang, 'सत्यापन श्रेणी', 'Filter by Verification')}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="all">{t(lang, 'Actual PYQ + Practice दोनों', 'All (Actual PYQ + Practice)')}</option>
                  <option value="1">{t(lang, 'केवल सत्यापित Actual PYQ', 'Verified Actual PYQ Only')}</option>
                  <option value="0">{t(lang, 'केवल Practice Questions', 'Practice Questions Only')}</option>
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as 'year_desc' | 'qnum_asc' | 'most_repeated' | 'marks_desc')}
                  aria-label={t(lang, 'क्रमबद्ध करें', 'Sort Questions')}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="year_desc">{t(lang, 'क्रम: नवीनतम वर्ष (2025 → 2016)', 'Sort: Latest Year (2025 → 2016)')}</option>
                  <option value="qnum_asc">{t(lang, 'क्रम: प्रश्न क्रमांक अनुसार (Q.1, Q.2...)', 'Sort: By Question Number (Q.1, Q.2...)')}</option>
                  <option value="most_repeated">{t(lang, 'क्रम: सबसे अधिक बार पूछे गए', 'Sort: Most Repeated First')}</option>
                  <option value="marks_desc">{t(lang, 'क्रम: अधिकतम अंक (5 → 1)', 'Sort: Highest Marks First (5 → 1)')}</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    if (!user && !bookmarkedOnly) {
                      onOpenAuth();
                      return;
                    }
                    setBookmarkedOnly((prev) => !prev);
                  }}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    bookmarkedOnly
                      ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                      : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C] hover:border-[#D9A93E]/60'
                  }`}
                >
                  <Bookmark className="h-4 w-4" />
                  <span>
                    {t(lang, 'केवल बुकमार्क', 'Bookmarked Only')} ({progress?.bookmarked_count ?? 0})
                  </span>
                </button>
              </div>
            )}
          </div>

          {testError && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/40 p-3.5 text-xs text-amber-200">
              {testError}
            </div>
          )}

          {loadError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
              {loadError}
            </div>
          )}

          {/* ================================================================= */}
          {/* VIEW TAB 2: SUBJECT-WISE QUESTION PAPERS PDF (2016–2026)          */}
          {/* ================================================================= */}
          {viewMode === 'papers' ? (
            loadingPapers ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-12 text-center text-sm text-[#C7C4B8]">
                <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-[#E8BE59]" />
                {t(lang, 'विषयवार प्रश्नपत्र PDF लोड हो रहे हैं...', 'Loading subject-wise question papers...')}
              </div>
            ) : filteredPaperPdfs.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-3">
                <FileArchive className="mx-auto h-9 w-9 text-[#E8BE59]" />
                <h2 className="text-lg font-bold text-[#F4F1E8]">
                  {t(lang, 'PDF उपलब्ध नहीं (PDF Not Available)', 'PDF Not Available')}
                </h2>
                <p className="mx-auto max-w-xl text-xs leading-6 text-[#C7C4B8]">
                  {t(
                    lang,
                    'एडमिन द्वारा सभी 6 विषयों के वर्षवार (2016–2026) सत्यापित प्रश्नपत्र PDF अपलोड और प्रकाशित होते ही वे यहाँ प्रीव्यू व डाउनलोड के लिए उपलब्ध हो जाएँगे।',
                    'Verified subject-wise question paper PDFs (2016–2026) uploaded and published by Admin will appear here for instant preview and download.'
                  )}
                </p>
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{t(lang, 'एडमिन पैनल से प्रश्नपत्र PDF अपलोड करें', 'Upload Question Paper PDF in Admin')}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {filteredPaperPdfs.map((paper) => {
                  const sub = SUBJECT_MAP[paper.subject];
                  const isLocked = Boolean(paper.locked);
                  const isBusy = downloadingPaperId === paper.id;
                  return (
                    <article
                      key={paper.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 transition-colors hover:border-[#D9A93E]/40"
                    >
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="font-bold text-[#E8BE59]">{t(lang, sub.name_hi, sub.name_en)}</span>
                          {paper.exam_year && (
                            <span className="rounded-md bg-[#071124] px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                              {t(lang, `वर्ष ${paper.exam_year}`, `Year ${paper.exam_year}`)}
                            </span>
                          )}
                          {paper.is_premium === 1 ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/15 px-2 py-0.5 font-semibold text-[#F6DC8C]">
                              <Crown className="h-3 w-3 text-[#D9A93E]" />
                              {t(lang, '₹199 प्रीमियम', '₹199 Premium')}
                            </span>
                          ) : (
                            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                              {t(lang, 'निःशुल्क PDF', 'Free PDF')}
                            </span>
                          )}
                        </div>

                        <h3 className="flex items-start gap-2 text-base font-bold text-[#F4F1E8]">
                          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                          <span>{paper.title}</span>
                        </h3>

                        {paper.description && (
                          <p className="text-xs leading-relaxed text-[#C7C4B8]">{paper.description}</p>
                        )}
                        {paper.source && (
                          <p className="text-[11px] text-[#959BB0]">
                            {t(lang, 'स्रोत / पेपर कोड:', 'Source / Paper Code:')} {paper.source}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#1E3766]/80 bg-[#071124]/80 px-3 py-2 text-[11px] text-[#959BB0]">
                          <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[#C7C4B8]">
                            <HardDrive className="h-3.5 w-3.5 text-[#E8BE59]" />
                            {formatFileSize(paper.file_size_bytes)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-[#C7C4B8]">
                            <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                            {paper.created_at?.slice(0, 10)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-4">
                        {isLocked ? (
                          <button
                            type="button"
                            onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                            className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124]"
                          >
                            <Lock className="h-4 w-4" />
                            <span>
                              {!user
                                ? t(lang, 'प्रीमियम पेपर हेतु लॉगिन करें', 'Login for Premium Paper')
                                : t(lang, '₹199 प्रीमियम अनलॉक करें', 'Unlock ₹199 Premium')}
                            </span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPdfModal({
                                  filename: paper.pdf_filename || '',
                                  externalUrl: paper.storage_provider === 'firebase' ? paper.storage_url : null,
                                  downloadName: paper.pdf_original_name || `${paper.title}.pdf`,
                                  title: paper.title,
                                })
                              }
                              className="inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                            >
                              <Eye className="h-4 w-4 text-[#E8BE59]" />
                              <span>{t(lang, 'PDF प्रीव्यू', 'Preview PDF')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setDownloadingPaperId(paper.id);
                                void downloadPdfSecure({
                                  filename: paper.pdf_filename,
                                  externalUrl: paper.storage_provider === 'firebase' ? paper.storage_url : null,
                                  downloadName: paper.pdf_original_name || `${paper.title}.pdf`,
                                })
                                  .catch(() => {})
                                  .finally(() => setDownloadingPaperId(null));
                              }}
                              className="inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                            >
                              {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                              <span>{t(lang, 'पेपर डाउनलोड', 'Download Paper')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : null}

          {/* Question List or Transparent Empty State (All PYQs / Important / Verified Repeated) */}
          {viewMode !== 'papers' && (loading ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-12 text-center text-sm text-[#C7C4B8]">
              {t(lang, '2016–2025 PYQ प्रश्न व उत्तर लोड हो रहे हैं...', 'Loading 2016–2025 PYQ questions & answers...')}
            </div>
          ) : questions.length === 0 ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-3">
              <Filter className="mx-auto h-9 w-9 text-[#E8BE59]" />
              <h2 className="text-lg font-bold text-[#F4F1E8]">
                {bookmarkedOnly
                  ? t(lang, 'अभी कोई PYQ प्रश्न बुकमार्क नहीं किया गया है', 'No Bookmarked PYQ Questions Yet')
                  : viewMode === 'important'
                    ? t(lang, 'अभी कोई महत्वपूर्ण PYQ प्रश्न उपलब्ध नहीं है', 'No Important PYQ Questions Available Yet')
                    : viewMode === 'repeated'
                      ? t(
                          lang,
                          'सत्यापित पेपरों की तुलना के बाद अभी कोई पुनरावृत्त प्रश्न उपलब्ध नहीं है',
                          'No Verified Repeated Questions Available Yet'
                        )
                      : selectedYear === '2016_2025'
                        ? t(
                            lang,
                            'वर्ष 2016–2025 के लिए अभी कोई सत्यापित PYQ अपलोड नहीं हुआ है',
                            'No Verified PYQs Uploaded Yet for 2016–2025'
                          )
                        : selectedYear === '2020_2026'
                          ? t(
                              lang,
                              'वर्ष 2020–2026 के लिए अभी कोई सत्यापित PYQ अपलोड नहीं हुआ है',
                              'No Verified PYQs Uploaded Yet for 2020–2026'
                            )
                          : selectedYear !== 'all'
                            ? t(
                                lang,
                                `वर्ष ${selectedYear} के लिए अभी कोई सत्यापित प्रश्न उपलब्ध नहीं है`,
                                `No Verified Questions Available Yet for Year ${selectedYear}`
                              )
                            : t(
                                lang,
                                'चयनित फ़िल्टर के लिए अभी कोई प्रकाशित PYQ उपलब्ध नहीं है',
                                'No Published PYQ Questions Available for Selected Filters'
                              )}
              </h2>
              <p className="mx-auto max-w-xl text-xs leading-6 text-[#C7C4B8]">
                {t(
                  lang,
                  'हम किसी भी प्रश्न को बिना प्रमाण के वास्तविक Previous Year Question नहीं दिखाते और असत्यापित उत्तरों को आधिकारिक नहीं बताते। एडमिन (MR. RITESH BABU) एडमिन पैनल के "PYQ प्रबंधन" से 2016–2025 के सत्यापित बोर्ड प्रश्न, चरणबद्ध गणित हल, विज्ञान व्याख्या, आसान उत्तर और प्रश्नपत्र PDF जोड़ सकते हैं।',
                  'We never invent unverified historical questions or publish unverified answers as official keys. Admin (MR. RITESH BABU) can add verified 2016–2025 UP Board questions, step-by-step Maths solutions, Science explanations, easy answers, and question paper PDFs from Admin Panel → PYQ Management.'
                )}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {(selectedSubject !== 'all' ||
                  selectedYear !== 'all' ||
                  selectedChapterId !== 'all' ||
                  selectedType !== 'all' ||
                  selectedMarks !== 'all' ||
                  repeatedOnly ||
                  verifiedFilter !== 'all' ||
                  bookmarkedOnly ||
                  appliedSearch ||
                  viewMode !== 'questions') && (
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('questions');
                      setSelectedSubject('all');
                      setSelectedYear('all');
                      setSelectedChapterId('all');
                      setSelectedType('all');
                      setSelectedMarks('all');
                      setRepeatedOnly(false);
                      setSortMode('year_desc');
                      setVerifiedFilter('all');
                      setBookmarkedOnly(false);
                      setSearchText('');
                      setAppliedSearch('');
                    }}
                    className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                  >
                    {t(lang, 'सभी फ़िल्टर रीसेट करें', 'Reset All Filters')}
                  </button>
                )}
                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{t(lang, 'एडमिन पैनल से नया PYQ जोड़ें', 'Add PYQ in Admin Panel')}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q) => {
                const sub = SUBJECT_MAP[q.subject];
                const revealed = Boolean(revealedIds[q.id]);
                const typeMeta = QUESTION_TYPE_META[q.questionType] || { hi: q.questionType, en: q.questionType };
                const rYears = q.repeatedYears?.length ? q.repeatedYears : [q.year];
                const rCount = Math.max(1, q.repeatCount || rYears.length);
                const primaryQuestion = lang === 'en' && q.questionEn ? q.questionEn : q.question;
                const secondaryQuestion =
                  lang === 'en' ? (q.questionEn ? q.question : '') : q.questionEn || '';
                const primaryAnswer = lang === 'en' && q.answerEn ? q.answerEn : q.correctAnswer;
                const secondaryAnswer =
                  lang === 'en' ? (q.answerEn ? q.correctAnswer : '') : q.answerEn || '';
                const subjectGuide = getSubjectAnswerStyleMeta(q.subject, lang);
                const stepLines = parseSolutionStepLines(q.solutionSteps || '');
                const primaryExplanation = lang === 'en' && q.explanationEn ? q.explanationEn : q.explanation;
                const secondaryExplanation =
                  lang === 'en' ? (q.explanationEn ? q.explanation : '') : q.explanationEn || '';

                return (
                  <article
                    key={q.id}
                    className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5 transition-colors hover:border-[#D9A93E]/40"
                  >
                    {/* Metadata Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-[#959BB0]">
                        {q.questionNumber && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                            <Hash className="h-3 w-3 text-[#E8BE59]" />
                            {q.questionNumber}
                          </span>
                        )}
                        <span className="font-bold text-[#E8BE59]">{t(lang, sub.name_hi, sub.name_en)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="rounded-md bg-[#071124] px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                          {t(lang, `वर्ष ${q.year}`, `Year ${q.year}`)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[#E6E2D6]">
                          <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                          {q.chapter}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#C7C4B8]">{t(lang, typeMeta.hi, typeMeta.en)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="rounded-md border border-[#D9A93E]/35 bg-[#162C54] px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                          {q.marks} {t(lang, 'अंक', q.marks === 1 ? 'Mark' : 'Marks')}
                        </span>
                        {q.isImportant && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                            <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                            {t(lang, 'महत्वपूर्ण', 'Important')}
                          </span>
                        )}
                        {q.verified && rCount >= 2 && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-200">
                            <Repeat className="h-3 w-3" />
                            {t(lang, `${rCount} बार पूछा गया: ${rYears.join(', ')}`, `Repeated ${rCount}×: ${rYears.join(', ')}`)}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {q.verified ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 font-bold text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {t(lang, 'सत्यापित Actual PYQ', 'Verified Actual PYQ')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-950/50 px-2.5 py-0.5 font-bold text-sky-300">
                            <Sparkles className="h-3.5 w-3.5" />
                            {t(lang, 'अभ्यास प्रश्न (Practice)', 'Practice Question')}
                          </span>
                        )}
                        <span
                          className={`rounded-md px-2 py-0.5 font-semibold ${
                            q.is_premium ? 'bg-[#1A2D54] text-[#F6DC8C]' : 'bg-[#071124] text-[#959BB0]'
                          }`}
                        >
                          {q.is_premium ? t(lang, 'प्रीमियम', 'Premium') : t(lang, 'निःशुल्क', 'Free')}
                        </span>
                      </div>
                    </div>

                    {/* Question Body (Bilingual Hindi + English Support) */}
                    <h3 className="mt-3 whitespace-pre-line text-base font-bold leading-relaxed text-[#F4F1E8]">
                      {primaryQuestion}
                    </h3>
                    {secondaryQuestion && (
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8]">
                        {secondaryQuestion}
                      </p>
                    )}

                    {q.source && (
                      <p className="mt-1.5 text-[11px] text-[#959BB0]">
                        {t(lang, 'स्रोत / पेपर संदर्भ:', 'Source / Paper Reference:')}{' '}
                        <span className="text-[#C7C4B8]">{q.source}</span>
                      </p>
                    )}

                    {/* MCQ Options (Visible when unlocked) */}
                    {!q.locked && q.questionType === 'mcq' && q.options.length > 0 && (
                      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oi) => {
                          const letter = OPTION_LETTERS[oi];
                          const isCorrectHighlight = revealed && letter === q.correctAnswer.toUpperCase();
                          return (
                            <div
                              key={letter}
                              className={`rounded-xl border px-3.5 py-2 text-xs ${
                                isCorrectHighlight
                                  ? 'border-emerald-500/60 bg-emerald-950/40 font-semibold text-emerald-200'
                                  : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6]'
                              }`}
                            >
                              <span className="mr-2 font-mono-tabular font-bold text-[#E8BE59]">{letter}.</span>
                              <span>{opt}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Action Controls Row: Explicit "View Question" + "Show Answer" + PDF + Bookmark */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] pt-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {q.locked ? (
                          <button
                            type="button"
                            onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>
                              {!user
                                ? t(lang, 'प्रीमियम PYQ हेतु लॉगिन करें', 'Login to Unlock Premium PYQ')
                                : t(lang, '₹199 वार्षिक प्लान से अनलॉक करें', 'Unlock with ₹199 Annual Plan')}
                            </span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setViewingQuestionId(q.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/60 bg-[#071124] px-3.5 py-1.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                              <span>{t(lang, 'प्रश्न देखें', 'View Question')}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleReveal(q.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              <span>
                                {revealed
                                  ? t(lang, 'उत्तर छिपाएँ', 'Hide Answer')
                                  : t(lang, 'उत्तर देखें', 'Show Answer')}
                              </span>
                            </button>

                            {(q.pdf_filename || q.storage_url) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: q.pdf_filename || '',
                                      externalUrl: q.storage_provider === 'firebase' ? q.storage_url : null,
                                      downloadName: q.pdf_original_name || `UP_Board_PYQ_${q.year}_${q.subject}.pdf`,
                                      title: `${t(lang, sub.name_hi, sub.name_en)} (${q.year}) · ${q.chapter}`,
                                    })
                                  }
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                                >
                                  <FileText className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void downloadPdfSecure({
                                      filename: q.pdf_filename,
                                      externalUrl: q.storage_provider === 'firebase' ? q.storage_url : null,
                                      downloadName: q.pdf_original_name || `UP_Board_PYQ_${q.year}_${q.subject}.pdf`,
                                    }).catch(() => {});
                                  }}
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs font-semibold text-[#E6E2D6] hover:border-[#D9A93E]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'डाउनलोड', 'Download')}</span>
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>

                      {/* Bookmark & Practiced Buttons (Student Progress) */}
                      {user?.role !== 'admin' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyStateId === q.id}
                            onClick={() => void handleToggleStudentState(q, 'bookmarked')}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              q.bookmarked
                                ? 'border-[#D9A93E] bg-[#162C54] text-[#F6DC8C]'
                                : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                            }`}
                          >
                            {q.bookmarked ? (
                              <BookmarkCheck className="h-3.5 w-3.5 text-[#E8BE59]" />
                            ) : (
                              <Bookmark className="h-3.5 w-3.5" />
                            )}
                            <span>{q.bookmarked ? t(lang, 'बुकमार्क है', 'Bookmarked') : t(lang, 'बुकमार्क', 'Bookmark')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyStateId === q.id}
                            onClick={() => void handleToggleStudentState(q, 'practiced')}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                              q.practiced
                                ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                                : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              {q.practiced ? t(lang, 'अभ्यास पूर्ण', 'Practiced') : t(lang, 'पूर्ण चिह्नित करें', 'Mark Practiced')}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Revealed Structured Answer, Maths Step-by-Step Solution, Science Explanation & Easy Subject Guide */}
                    {!q.locked && revealed && (
                      <div className="mt-4 space-y-3.5 rounded-xl border border-[#D9A93E]/35 bg-[#071124] p-4 text-xs leading-6 text-[#E6E2D6]">
                        {/* Answer Verification Honesty Badge */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
                          <span className="font-bold text-[#E8BE59]">
                            {t(lang, 'सही उत्तर (Correct Answer)', 'Correct Answer')}
                          </span>
                          {q.verified && q.answerVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" />
                              {t(lang, 'सत्यापित उत्तर (Verified Answer)', 'Verified Answer')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                              <AlertCircle className="h-3 w-3" />
                              {t(lang, 'शिक्षक संदर्भ उत्तर (आधिकारिक उत्तर कुंजी नहीं)', 'Educator Reference Answer (Not Official Board Key)')}
                            </span>
                          )}
                        </div>

                        {/* Correct Answer Body (Hindi + English) */}
                        <div className="space-y-1.5">
                          <p className="whitespace-pre-line font-semibold text-emerald-300">
                            {q.questionType === 'mcq' && q.options.length === 4
                              ? `${q.correctAnswer} — ${q.options[OPTION_LETTERS.indexOf(q.correctAnswer as any)] || ''}`
                              : primaryAnswer}
                          </p>
                          {secondaryAnswer && q.questionType !== 'mcq' && (
                            <p className="whitespace-pre-line text-[#C7C4B8]">{secondaryAnswer}</p>
                          )}
                        </div>

                        {/* Subject-Specific Step-by-Step Solution (Maths) / Explanation (Science) / Easy Guide (Other 4 Subjects) */}
                        {stepLines.length > 0 && (
                          <div className={`rounded-xl border p-3.5 space-y-2 ${subjectGuide.accentClass}`}>
                            <p className="flex items-center gap-1.5 font-bold">
                              {q.subject === 'maths' ? (
                                <Calculator className="h-4 w-4 shrink-0" />
                              ) : q.subject === 'science' ? (
                                <FlaskConical className="h-4 w-4 shrink-0" />
                              ) : (
                                <BookOpen className="h-4 w-4 shrink-0" />
                              )}
                              <span>{subjectGuide.heading}</span>
                            </p>
                            {q.subject === 'maths' ? (
                              <ol className="space-y-2 text-[#F4F1E8]">
                                {stepLines.map((step, idx) => (
                                  <li
                                    key={idx}
                                    className="flex items-start gap-2.5 rounded-lg border border-[#1E3766]/80 bg-[#0B1830]/80 px-3 py-2"
                                  >
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D9A93E] font-mono-tabular text-[11px] font-bold text-[#071124]">
                                      {idx + 1}
                                    </span>
                                    <span className="whitespace-pre-line">{step}</span>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <div className="space-y-1.5 text-[#F4F1E8]">
                                {stepLines.map((line, idx) => (
                                  <p key={idx} className="whitespace-pre-line">
                                    {line}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Detailed Explanation (Bilingual) */}
                        {(primaryExplanation || secondaryExplanation) && (
                          <div className="border-t border-[#1E3766] pt-3 space-y-1.5">
                            <p className="font-bold text-[#F6DC8C]">
                              {q.subject === 'science'
                                ? t(lang, 'वैज्ञानिक व्याख्या (Scientific Explanation):', 'Scientific Explanation:')
                                : q.subject === 'maths'
                                  ? t(lang, 'अतिरिक्त टिप / सूत्र व्याख्या (Formula & Notes):', 'Formula & Additional Notes:')
                                  : t(lang, 'सरल भाषा में विस्तृत व्याख्या (Easy Explanation):', 'Easy-to-Understand Explanation:')}
                            </p>
                            {primaryExplanation && (
                              <p className="whitespace-pre-line text-[#E6E2D6]">{primaryExplanation}</p>
                            )}
                            {secondaryExplanation && (
                              <p className="whitespace-pre-line text-[#C7C4B8]">{secondaryExplanation}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {/* Full "View Question" Reader Modal (Mobile-Responsive Question + Toggleable Answer) */}
      {(() => {
        const activeQ = viewingQuestionId ? questions.find((item) => item.id === viewingQuestionId) : null;
        if (!activeQ || activeQ.locked) return null;
        const sub = SUBJECT_MAP[activeQ.subject];
        const revealed = Boolean(revealedIds[activeQ.id]);
        const typeMeta = QUESTION_TYPE_META[activeQ.questionType] || { hi: activeQ.questionType, en: activeQ.questionType };
        const subjectGuide = getSubjectAnswerStyleMeta(activeQ.subject, lang);
        const stepLines = parseSolutionStepLines(activeQ.solutionSteps || '');
        const primaryQuestion = lang === 'en' && activeQ.questionEn ? activeQ.questionEn : activeQ.question;
        const secondaryQuestion = lang === 'en' ? (activeQ.questionEn ? activeQ.question : '') : activeQ.questionEn || '';
        const primaryAnswer = lang === 'en' && activeQ.answerEn ? activeQ.answerEn : activeQ.correctAnswer;
        const secondaryAnswer = lang === 'en' ? (activeQ.answerEn ? activeQ.correctAnswer : '') : activeQ.answerEn || '';
        const primaryExplanation = lang === 'en' && activeQ.explanationEn ? activeQ.explanationEn : activeQ.explanation;
        const secondaryExplanation = lang === 'en' ? (activeQ.explanationEn ? activeQ.explanation : '') : activeQ.explanationEn || '';
        const rYears = activeQ.repeatedYears?.length ? activeQ.repeatedYears : [activeQ.year];
        const rCount = Math.max(1, activeQ.repeatCount || rYears.length);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label={t(lang, 'प्रश्न विवरण', 'View Question Details')}
            onClick={() => setViewingQuestionId(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#1E3766] bg-[#071124] px-4 py-3.5 sm:px-5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {activeQ.questionNumber && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E] px-2 py-0.5 font-mono-tabular font-bold text-[#071124]">
                        {activeQ.questionNumber}
                      </span>
                    )}
                    <span className="font-bold text-[#E8BE59]">{t(lang, sub.name_hi, sub.name_en)}</span>
                    <span className="rounded-md bg-[#162C54] px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                      {activeQ.year}
                    </span>
                    <span className="rounded-md border border-[#D9A93E]/35 px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                      {activeQ.marks} {t(lang, 'अंक', activeQ.marks === 1 ? 'Mark' : 'Marks')}
                    </span>
                    <span className="text-[#C7C4B8]">{t(lang, typeMeta.hi, typeMeta.en)}</span>
                  </div>
                  <p className="text-xs text-[#C7C4B8]">
                    {t(lang, 'अध्याय:', 'Chapter:')} <strong className="text-[#F4F1E8]">{activeQ.chapter}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingQuestionId(null)}
                  aria-label={t(lang, 'बंद करें', 'Close')}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  {activeQ.verified ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-0.5 font-bold text-emerald-300">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {t(lang, 'सत्यापित Actual PYQ', 'Verified Actual PYQ')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-950/50 px-2.5 py-0.5 font-bold text-sky-300">
                      <Sparkles className="h-3.5 w-3.5" />
                      {t(lang, 'अभ्यास प्रश्न (Practice)', 'Practice Question')}
                    </span>
                  )}
                  {activeQ.isImportant && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-bold text-amber-200">
                      <Star className="h-3 w-3 fill-amber-300 text-amber-300" />
                      {t(lang, 'महत्वपूर्ण प्रश्न', 'Important Question')}
                    </span>
                  )}
                  {activeQ.verified && rCount >= 2 && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/50 px-2 py-0.5 font-mono-tabular font-bold text-amber-200">
                      <Repeat className="h-3 w-3" />
                      {t(lang, `${rCount} बार पूछा गया (${rYears.join(', ')})`, `Repeated ${rCount}× (${rYears.join(', ')})`)}
                    </span>
                  )}
                </div>

                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-[#E8BE59]">
                    {t(lang, 'पूर्ण प्रश्न (Complete Question)', 'Complete Question')}
                  </p>
                  <h3 className="whitespace-pre-line text-base font-bold leading-relaxed text-[#F4F1E8]">
                    {primaryQuestion}
                  </h3>
                  {secondaryQuestion && (
                    <p className="whitespace-pre-line border-t border-[#1E3766]/70 pt-2 text-xs leading-relaxed text-[#C7C4B8]">
                      {secondaryQuestion}
                    </p>
                  )}
                  {activeQ.source && (
                    <p className="pt-1 text-[11px] text-[#959BB0]">
                      {t(lang, 'स्रोत / पेपर संदर्भ:', 'Source / Paper Reference:')} {activeQ.source}
                    </p>
                  )}
                </div>

                {activeQ.questionType === 'mcq' && activeQ.options.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeQ.options.map((opt, oi) => {
                      const letter = OPTION_LETTERS[oi];
                      const isRight = revealed && letter === activeQ.correctAnswer.toUpperCase();
                      return (
                        <div
                          key={letter}
                          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                            isRight
                              ? 'border-emerald-500/60 bg-emerald-950/40 font-semibold text-emerald-200'
                              : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6]'
                          }`}
                        >
                          <span className="mr-2 font-mono-tabular font-bold text-[#E8BE59]">{letter}.</span>
                          <span>{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {revealed && (
                  <div className="space-y-3.5 rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-4 text-xs leading-6 text-[#E6E2D6]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2">
                      <span className="font-bold text-[#E8BE59]">
                        {t(lang, 'सही उत्तर (Correct Answer)', 'Correct Answer')}
                      </span>
                      {activeQ.verified && activeQ.answerVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/50 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          {t(lang, 'सत्यापित उत्तर', 'Verified Answer')}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          <AlertCircle className="h-3 w-3" />
                          {t(lang, 'शिक्षक संदर्भ उत्तर', 'Educator Reference Answer')}
                        </span>
                      )}
                    </div>

                    <p className="whitespace-pre-line font-semibold text-emerald-300">
                      {activeQ.questionType === 'mcq' && activeQ.options.length === 4
                        ? `${activeQ.correctAnswer} — ${activeQ.options[OPTION_LETTERS.indexOf(activeQ.correctAnswer as any)] || ''}`
                        : primaryAnswer}
                    </p>
                    {secondaryAnswer && activeQ.questionType !== 'mcq' && (
                      <p className="whitespace-pre-line text-[#C7C4B8]">{secondaryAnswer}</p>
                    )}

                    {stepLines.length > 0 && (
                      <div className={`rounded-xl border p-3.5 space-y-2 ${subjectGuide.accentClass}`}>
                        <p className="font-bold">{subjectGuide.heading}</p>
                        {activeQ.subject === 'maths' ? (
                          <ol className="space-y-2 text-[#F4F1E8]">
                            {stepLines.map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 rounded-lg border border-[#1E3766]/80 bg-[#0B1830]/80 px-3 py-2">
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#D9A93E] font-mono-tabular text-[11px] font-bold text-[#071124]">
                                  {idx + 1}
                                </span>
                                <span className="whitespace-pre-line">{step}</span>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <div className="space-y-1.5 text-[#F4F1E8]">
                            {stepLines.map((line, idx) => (
                              <p key={idx} className="whitespace-pre-line">{line}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {(primaryExplanation || secondaryExplanation) && (
                      <div className="border-t border-[#1E3766] pt-3 space-y-1.5">
                        <p className="font-bold text-[#F6DC8C]">
                          {t(lang, 'विस्तृत व्याख्या (Detailed Explanation):', 'Detailed Explanation:')}
                        </p>
                        {primaryExplanation && <p className="whitespace-pre-line text-[#E6E2D6]">{primaryExplanation}</p>}
                        {secondaryExplanation && <p className="whitespace-pre-line text-[#C7C4B8]">{secondaryExplanation}</p>}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] bg-[#071124] px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleReveal(activeQ.id)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    <span>{revealed ? t(lang, 'उत्तर छिपाएँ', 'Hide Answer') : t(lang, 'उत्तर देखें', 'Show Answer')}</span>
                  </button>
                  {user?.role !== 'admin' && (
                    <button
                      type="button"
                      disabled={busyStateId === activeQ.id}
                      onClick={() => void handleToggleStudentState(activeQ, 'bookmarked')}
                      className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                        activeQ.bookmarked
                          ? 'border-[#D9A93E] bg-[#162C54] text-[#F6DC8C]'
                          : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                      }`}
                    >
                      {activeQ.bookmarked ? <BookmarkCheck className="h-4 w-4 text-[#E8BE59]" /> : <Bookmark className="h-4 w-4" />}
                      <span>{activeQ.bookmarked ? t(lang, 'बुकमार्क है', 'Bookmarked') : t(lang, 'बुकमार्क', 'Bookmark')}</span>
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setViewingQuestionId(null)}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'बंद करें', 'Close')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {pdfModal && (
        <PdfViewerModal
          filename={pdfModal.filename}
          externalUrl={pdfModal.externalUrl}
          downloadName={pdfModal.downloadName}
          title={pdfModal.title}
          lang={lang}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
