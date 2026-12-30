import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Flag,
  HelpCircle,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  ChapterItem,
  DifficultyFilter,
  DifficultyLevel,
  Language,
  OnlineTestCategory,
  OnlineTestItem,
  OnlineTestQuestion,
  OnlineTestResultRecord,
  ResultDifficultyLevel,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';
import { auth } from '../firebase.ts';
import { isFirebaseStudentReady, syncOnlineTestResultToFirestore } from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onTestCompleted: () => void;
  onOpenAuth: () => void;
  onOpenSubscription: () => void;
  onOpenAdmin?: () => void;
}

export const ONLINE_TEST_CATEGORIES: {
  id: OnlineTestCategory;
  hi: string;
  en: string;
}[] = [
  { id: 'chapter_wise', hi: 'अध्यायवार टेस्ट', en: 'Chapter Wise Test' },
  { id: 'subject_wise', hi: 'विषयवार टेस्ट', en: 'Subject Wise Test' },
  { id: 'full_syllabus', hi: 'फुल सिलेबस टेस्ट', en: 'Full Syllabus Test' },
  { id: 'important_questions', hi: 'महत्वपूर्ण प्रश्न टेस्ट', en: 'Important Questions Test' },
  { id: 'previous_year_practice', hi: 'पिछले वर्ष अभ्यास टेस्ट', en: 'Previous Year Practice Test' },
  { id: 'model_paper', hi: 'मॉडल पेपर टेस्ट', en: 'Model Paper Test' },
];

export function getOnlineTestCategoryLabel(category: OnlineTestCategory, lang: Language): string {
  const found = ONLINE_TEST_CATEGORIES.find((c) => c.id === category);
  return found ? t(lang, found.hi, found.en) : category;
}

export function getOnlineTestDifficultyBadge(
  difficulty: ResultDifficultyLevel | DifficultyFilter | undefined,
  lang: Language
): { label: string; cls: string } {
  switch (difficulty) {
    case 'easy':
      return {
        label: t(lang, 'आसान (Easy)', 'Easy'),
        cls: 'border-emerald-400/45 bg-emerald-950/50 text-emerald-200',
      };
    case 'hard':
      return {
        label: t(lang, 'कठिन (Hard)', 'Hard'),
        cls: 'border-rose-400/45 bg-rose-950/50 text-rose-200',
      };
    case 'medium':
      return {
        label: t(lang, 'मध्यम (Medium)', 'Medium'),
        cls: 'border-amber-400/45 bg-amber-950/45 text-amber-200',
      };
    default:
      return {
        label: t(lang, 'मिश्रित (Mixed)', 'Mixed'),
        cls: 'border-sky-400/45 bg-sky-950/45 text-sky-200',
      };
  }
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

export function formatBilingualQuestion(raw: string, lang: Language): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  const lines = str
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return str;
  const hiLines: string[] = [];
  const enLines: string[] = [];
  for (const line of lines) {
    if (DEVANAGARI_RE.test(line)) {
      hiLines.push(line);
    } else {
      enLines.push(line);
    }
  }
  if (lang === 'en') {
    const joined = (enLines.length > 0 ? enLines : lines.slice(1)).join('\n').trim();
    if (joined.startsWith('(') && joined.endsWith(')')) {
      return joined.slice(1, -1).trim();
    }
    return joined;
  }
  return (hiLines.length > 0 ? hiLines : [lines[0]]).join('\n').trim();
}

export function formatBilingualExplanation(raw: string, lang: Language): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (!str.includes(' | ')) return str;
  const parts = str.split(' | ');
  const hiPart = (parts[0] || '').trim();
  const enPart = parts.slice(1).join(' | ').trim();
  if (lang === 'en') {
    return enPart || hiPart;
  }
  return hiPart || enPart;
}

export function formatBilingualOption(raw: string, lang: Language): string {
  const str = String(raw || '').trim();
  if (!str || lang !== 'en' || !DEVANAGARI_RE.test(str)) return str;
  const match = str.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (match) {
    const outside = match[1].trim();
    const inside = match[2].trim();
    const outsideHasDev = DEVANAGARI_RE.test(outside);
    const insideHasDev = DEVANAGARI_RE.test(inside);
    if (outsideHasDev && !insideHasDev && inside) return inside;
    if (!outsideHasDev && insideHasDev && outside) return outside;
  }
  return str;
}

export function OnlineTestSeriesSection({
  lang,
  subjects = SUBJECTS,
  user,
  onTestCompleted,
  onOpenAuth,
  onOpenSubscription,
  onOpenAdmin,
}: Props) {
  const [tests, setTests] = useState<OnlineTestItem[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});
  const [subjectCounts, setSubjectCounts] = useState<Record<string, number>>({});
  const [difficultyCounts, setDifficultyCounts] = useState<Record<string, number>>({});
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  // Filters
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<OnlineTestCategory | 'all'>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyFilter>('all');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');
  const [searchText, setSearchText] = useState('');

  // Exam runner state
  const [phase, setPhase] = useState<'browse' | 'exam' | 'result'>('browse');
  const [activeTest, setActiveTest] = useState<OnlineTestItem | null>(null);
  const [questions, setQuestions] = useState<OnlineTestQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [markedIds, setMarkedIds] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);

  // Result state
  const [result, setResult] = useState<OnlineTestResultRecord | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'wrong' | 'unattempted'>('all');

  const autoSubmittedRef = useRef(false);

  const subjectLabel = useCallback(
    (id: SubjectId | 'all') => {
      if (id === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
      const found = subjects.find((s) => s.id === id) || SUBJECT_MAP[id];
      return found ? t(lang, found.name_hi, found.name_en) : id;
    },
    [lang, subjects]
  );

  // Load chapters for dropdown when a specific subject is selected
  useEffect(() => {
    if (selectedSubject === 'all') {
      setChapters([]);
      setSelectedChapterId('');
      return;
    }
    apiRequest<{ chapters: ChapterItem[] }>(`/api/subjects/${selectedSubject}/chapters`)
      .then((res) => setChapters(res.chapters || []))
      .catch(() => setChapters([]));
  }, [selectedSubject]);

  const loadTests = useCallback(async () => {
    setLoadingList(true);
    try {
      const qs = new URLSearchParams();
      if (selectedSubject !== 'all') qs.set('subject', selectedSubject);
      if (selectedCategory !== 'all') qs.set('category', selectedCategory);
      if (selectedDifficulty !== 'all') qs.set('difficulty', selectedDifficulty);
      if (selectedChapterId) qs.set('chapterId', selectedChapterId);
      if (searchText.trim().length >= 2) qs.set('q', searchText.trim());

      const url = `/api/online-tests${qs.toString() ? `?${qs.toString()}` : ''}`;
      const res = await apiRequest<{
        tests: OnlineTestItem[];
        categoryCounts: { category: string; total: number }[];
        subjectCounts: { subject: string; total: number }[];
        difficultyCounts?: { difficulty: string; total: number }[];
      }>(url);

      setTests(res.tests || []);
      const catMap: Record<string, number> = {};
      for (const row of res.categoryCounts || []) {
        catMap[row.category] = Number(row.total || 0);
      }
      setCategoryCounts(catMap);

      const subMap: Record<string, number> = {};
      for (const row of res.subjectCounts || []) {
        subMap[row.subject] = Number(row.total || 0);
      }
      setSubjectCounts(subMap);

      const diffMap: Record<string, number> = {};
      for (const row of res.difficultyCounts || []) {
        diffMap[row.difficulty] = Number(row.total || 0);
      }
      setDifficultyCounts(diffMap);
    } catch {
      setTests([]);
    } finally {
      setLoadingList(false);
    }
  }, [selectedSubject, selectedCategory, selectedDifficulty, selectedChapterId, searchText]);

  useEffect(() => {
    void loadTests();
  }, [loadTests, user?.id, user?.subscription_status, user?.role]);

  // Live countdown timer during exam
  useEffect(() => {
    if (phase !== 'exam') return;
    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [phase]);

  const submitExam = useCallback(async () => {
    if (!activeTest || busy) return;
    setBusy(true);
    setErrorMsg('');
    setConfirmSubmit(false);
    try {
      const payloadAnswers: Record<string, string> = {};
      for (const q of questions) {
        if (answers[q.id]) {
          payloadAnswers[String(q.id)] = answers[q.id];
        }
      }
      const durationSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
      const res = await apiRequest<OnlineTestResultRecord>(`/api/online-tests/${activeTest.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers: payloadAnswers,
          durationSeconds,
        }),
      });

      setResult(res);
      setReviewFilter('all');
      setPhase('result');

      if (user && user.role === 'student' && isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        void syncOnlineTestResultToFirestore({
          uid: auth.currentUser.uid,
          resultId: res.id,
          testId: res.test_id,
          testTitle: res.test_title,
          subject: res.subject,
          category: res.category,
          difficulty: res.difficulty || activeTest.difficulty || 'medium',
          totalQuestions: res.total_questions,
          totalMarks: res.total_marks,
          obtainedMarks: res.obtained_marks,
          correctCount: res.correct_count,
          wrongCount: res.wrong_count,
          unattemptedCount: res.unattempted_count,
          negativeDeducted: res.negative_deducted,
          percentage: res.percentage,
          durationSeconds: res.duration_seconds,
        }).catch(() => {});
      }

      onTestCompleted();
    } catch (err: any) {
      if (err?.status === 401) {
        onOpenAuth();
      } else if (err?.status === 403) {
        onOpenSubscription();
      }
      setErrorMsg(err.message || t(lang, 'टेस्ट सबमिट करने में त्रुटि आई।', 'Failed to submit test.'));
    } finally {
      setBusy(false);
    }
  }, [activeTest, answers, busy, lang, onOpenAuth, onOpenSubscription, onTestCompleted, questions, startedAtMs, user]);

  // Auto-submit on timeout
  useEffect(() => {
    if (
      phase === 'exam' &&
      secondsLeft === 0 &&
      questions.length > 0 &&
      !busy &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      void submitExam();
    }
  }, [phase, secondsLeft, questions.length, busy, submitExam]);

  const startOnlineTest = async (testItem: OnlineTestItem) => {
    setErrorMsg('');
    if (testItem.locked) {
      if (!user) {
        onOpenAuth();
      } else {
        onOpenSubscription();
      }
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        test: OnlineTestItem;
        questions: OnlineTestQuestion[];
      }>(`/api/online-tests/${testItem.id}/start`);

      if (!res.questions || res.questions.length === 0) {
        setErrorMsg(
          t(
            lang,
            'इस टेस्ट में अभी कोई प्रश्न नहीं जोड़ा गया है। कृपया अन्य टेस्ट चुनें।',
            'This test has no questions yet. Please choose another test.'
          )
        );
        return;
      }

      autoSubmittedRef.current = false;
      setActiveTest(res.test);
      setQuestions(res.questions);
      setCurrentIndex(0);
      setAnswers({});
      setMarkedIds({});
      setResult(null);
      setConfirmSubmit(false);
      setConfirmExit(false);
      setShowMobilePalette(false);
      setSecondsLeft(Math.max(1, Number(res.test.duration_minutes || 30)) * 60);
      setStartedAtMs(Date.now());
      setPhase('exam');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      if (err?.status === 401) {
        onOpenAuth();
      } else if (err?.status === 403) {
        onOpenSubscription();
      }
      setErrorMsg(err.message || t(lang, 'टेस्ट शुरू करने में समस्या आई।', 'Unable to start test.'));
    } finally {
      setBusy(false);
    }
  };

  const exitToCatalog = () => {
    setPhase('browse');
    setActiveTest(null);
    setQuestions([]);
    setAnswers({});
    setMarkedIds({});
    setConfirmExit(false);
    setConfirmSubmit(false);
    setErrorMsg('');
  };

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const answeredCount = useMemo(() => Object.keys(answers).filter((k) => Boolean(answers[Number(k)])).length, [answers]);
  const markedCount = useMemo(() => Object.values(markedIds).filter(Boolean).length, [markedIds]);
  const totalPublishedAll = useMemo(
    () => Object.values(categoryCounts).reduce((sum, n) => sum + n, 0),
    [categoryCounts]
  );

  const filteredReview = useMemo(() => {
    if (!result) return [];
    if (reviewFilter === 'all') return result.review;
    return result.review.filter((item) => item.status === reviewFilter);
  }, [result, reviewFilter]);

  // =========================================================================
  // PHASE 2: EXAM RUNNER (Answers strictly hidden until server submission)
  // =========================================================================
  if (phase === 'exam' && activeTest && questions.length > 0) {
    const activeQ = questions[currentIndex];
    const optionKeys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
    const lowTime = secondsLeft <= 120;

    return (
      <div className="space-y-5">
        {/* Sticky Top Exam Header */}
        <div className="sticky top-16 z-20 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830]/95 p-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#E8BE59]">
                <span>{getOnlineTestCategoryLabel(activeTest.category, lang)}</span>
                <span aria-hidden="true" className="text-[#959BB0]">·</span>
                <span>{subjectLabel(activeTest.subject)}</span>
                {activeTest.negative_marking && activeTest.negative_marks_per_wrong > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#959BB0]">·</span>
                    <span className="text-rose-300">
                      -{activeTest.negative_marks_per_wrong} {t(lang, 'नेगेटिव मार्किंग', 'Negative Marking')}
                    </span>
                  </>
                )}
              </div>
              <h2 className="truncate text-sm font-bold text-[#F4F1E8] sm:text-base">{activeTest.title}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono-tabular text-sm font-bold ${
                  lowTime
                    ? 'border-rose-500/60 bg-rose-950/60 text-rose-200'
                    : 'border-[#D9A93E]/40 bg-[#071124] text-[#E8BE59]'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatTimer(secondsLeft)}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowMobilePalette((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white lg:hidden"
              >
                <ClipboardList className="h-4 w-4 text-[#E8BE59]" />
                <span>
                  {answeredCount}/{questions.length}
                </span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmSubmit(false);
                  setConfirmExit((v) => !v);
                }}
                className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-200 whitespace-nowrap"
              >
                {t(lang, 'बाहर निकलें', 'Exit')}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmExit(false);
                  setConfirmSubmit(true);
                }}
                className="min-h-[40px] rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60 whitespace-nowrap"
              >
                {busy
                  ? t(lang, 'मूल्यांकन जारी...', 'Submitting...')
                  : t(lang, 'टेस्ट सबमिट करें', 'Submit Test')}
              </button>
            </div>
          </div>

          {confirmSubmit && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9A93E]/50 bg-[#071124] p-3.5 text-xs">
              <div className="text-[#F4F1E8]">
                <p className="font-semibold text-[#E8BE59]">
                  {t(lang, 'क्या आप टेस्ट सबमिट करना चाहते हैं?', 'Confirm Test Submission?')}
                </p>
                <p className="mt-0.5 text-[#C7C4B8]">
                  {t(
                    lang,
                    `उत्तरित: ${answeredCount} · अनुत्तरित: ${questions.length - answeredCount} · रिव्यू हेतु चिह्नित: ${markedCount}`,
                    `Answered: ${answeredCount} · Unattempted: ${questions.length - answeredCount} · Marked for Review: ${markedCount}`
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'जारी रखें', 'Continue Exam')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void submitExam()}
                  className="min-h-[36px] rounded-lg bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  {t(lang, 'हाँ, फाइनल सबमिट करें', 'Yes, Submit Now')}
                </button>
              </div>
            </div>
          )}

          {confirmExit && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs">
              <p className="text-rose-200">
                {t(
                  lang,
                  'टेस्ट बीच में छोड़ने पर आपके वर्तमान उत्तर सेव नहीं होंगे। क्या आप बाहर निकलना चाहते हैं?',
                  'Leaving mid-exam will discard your current answers. Exit anyway?'
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExit(false)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8]"
                >
                  {t(lang, 'नहीं, परीक्षा जारी रखें', 'Stay in Exam')}
                </button>
                <button
                  type="button"
                  onClick={exitToCatalog}
                  className="min-h-[36px] rounded-lg bg-rose-500/90 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                >
                  {t(lang, 'बाहर निकलें', 'Exit Exam')}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Active Question Card */}
          <div className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-[#D9A93E]/15 px-2.5 py-1 font-mono-tabular font-bold text-[#E8BE59]">
                  {t(lang, `प्रश्न ${currentIndex + 1} / ${questions.length}`, `Question ${currentIndex + 1} / ${questions.length}`)}
                </span>
                <span className="text-[#C7C4B8]">{subjectLabel(activeQ.subject)}</span>
                <span className="font-mono-tabular text-emerald-300">
                  +{activeQ.marks} {t(lang, 'अंक', 'Marks')}
                </span>
                {activeTest.negative_marking && activeTest.negative_marks_per_wrong > 0 && (
                  <span className="font-mono-tabular text-rose-300">
                    -{activeTest.negative_marks_per_wrong}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setMarkedIds((prev) => ({
                    ...prev,
                    [activeQ.id]: !prev[activeQ.id],
                  }))
                }
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold ${
                  markedIds[activeQ.id]
                    ? 'border-amber-400/60 bg-amber-950/40 text-amber-200'
                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>
                  {markedIds[activeQ.id]
                    ? t(lang, 'रिव्यू चिह्नित', 'Marked for Review')
                    : t(lang, 'रिव्यू हेतु चिह्नित करें', 'Mark for Review')}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {activeQ.is_verified_pyq ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    {t(lang, 'सत्यापित बोर्ड PYQ', 'Verified Board PYQ')}
                    {activeQ.source ? ` · ${activeQ.source}` : ''}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                    <Sparkles className="h-3 w-3" />
                    {t(lang, 'अभ्यास / मॉडल प्रश्न', 'Practice / Model Question')}
                  </span>
                )}
                {(activeQ.difficulty || activeTest.difficulty) && (
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${
                      getOnlineTestDifficultyBadge(activeQ.difficulty || activeTest.difficulty, lang).cls
                    }`}
                  >
                    {getOnlineTestDifficultyBadge(activeQ.difficulty || activeTest.difficulty, lang).label}
                  </span>
                )}
              </div>
              <h3 className="whitespace-pre-line text-base font-semibold leading-7 text-[#F4F1E8] sm:text-lg">
                {formatBilingualQuestion(activeQ.question, lang)}
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {optionKeys.map((optKey, idx) => {
                const selected = answers[activeQ.id] === optKey;
                const optionText = formatBilingualOption(activeQ.options[idx] || '', lang);
                return (
                  <button
                    key={optKey}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [activeQ.id]: optKey,
                      }))
                    }
                    className={`flex min-h-[52px] w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                        : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/45'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono-tabular text-xs font-bold ${
                        selected
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'border border-[#1E3766] bg-[#0B1830] text-[#E8BE59]'
                      }`}
                    >
                      {optKey}
                    </span>
                    <span className="leading-6">{optionText}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Question Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E3766] pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{t(lang, 'पिछला', 'Previous')}</span>
                </button>
                {answers[activeQ.id] && (
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[activeQ.id];
                        return next;
                      })
                    }
                    className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#959BB0] hover:text-rose-200"
                  >
                    {t(lang, 'उत्तर हटाएँ', 'Clear')}
                  </button>
                )}
              </div>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <span>{t(lang, 'अगला प्रश्न', 'Save & Next')}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(true)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-[#071124] hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t(lang, 'टेस्ट पूरा कर सबमिट करें', 'Finish & Submit')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Palette (Always visible on desktop, toggleable on mobile) */}
          <div
            className={`${
              showMobilePalette ? 'block' : 'hidden'
            } space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 lg:col-span-4 lg:block`}
          >
            <h3 className="text-sm font-bold text-[#F4F1E8]">
              {t(lang, 'प्रश्न पैलेट (Question Navigator)', 'Question Navigator')}
            </h3>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-2">
                <p className="font-mono-tabular text-base font-bold text-emerald-300">{answeredCount}</p>
                <p className="text-[#C7C4B8]">{t(lang, 'उत्तरित', 'Answered')}</p>
              </div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-2">
                <p className="font-mono-tabular text-base font-bold text-amber-300">{markedCount}</p>
                <p className="text-[#C7C4B8]">{t(lang, 'रिव्यू', 'Review')}</p>
              </div>
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2">
                <p className="font-mono-tabular text-base font-bold text-[#C7C4B8]">
                  {questions.length - answeredCount}
                </p>
                <p className="text-[#959BB0]">{t(lang, 'शेष', 'Left')}</p>
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 lg:grid-cols-5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(answers[q.id]);
                const isMarked = Boolean(markedIds[q.id]);

                let cls = 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50';
                if (isMarked && isAnswered) {
                  cls = 'border-amber-400 bg-amber-500/25 text-amber-200';
                } else if (isMarked) {
                  cls = 'border-amber-400/70 bg-amber-950/40 text-amber-200';
                } else if (isAnswered) {
                  cls = 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowMobilePalette(false);
                    }}
                    className={`min-h-[40px] rounded-lg border font-mono-tabular text-xs font-bold transition-colors ${cls} ${
                      isCurrent ? 'ring-2 ring-[#E8BE59] ring-offset-1 ring-offset-[#0B1830]' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 border-t border-[#1E3766] pt-3 text-[11px] text-[#959BB0]">
              <p className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-emerald-500/40 border border-emerald-500/70" />
                <span>{t(lang, 'उत्तरित प्रश्न', 'Answered')}</span>
              </p>
              <p className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-amber-500/30 border border-amber-400/70" />
                <span>{t(lang, 'रिव्यू हेतु चिह्नित', 'Marked for Review')}</span>
              </p>
              <p className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-[#071124] border border-[#1E3766]" />
                <span>{t(lang, 'अनुत्तरित प्रश्न', 'Not Answered')}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: DETAILED RESULT & ANSWER EXPLANATION
  // =========================================================================
  if (phase === 'result' && result) {
    const mins = Math.floor(result.duration_seconds / 60);
    const secs = result.duration_seconds % 60;

    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-6 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#E8BE59]">
                <span>
                  {getOnlineTestCategoryLabel(result.category, lang)} · {subjectLabel(result.subject)}
                </span>
                {result.difficulty && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                      getOnlineTestDifficultyBadge(result.difficulty, lang).cls
                    }`}
                  >
                    {getOnlineTestDifficultyBadge(result.difficulty, lang).label}
                  </span>
                )}
              </div>
              <h2 className="mt-1 text-xl font-bold text-[#F4F1E8] sm:text-2xl">{result.test_title}</h2>
              <p className="mt-1.5 text-xs text-[#C7C4B8]">
                {result.saved_to_profile
                  ? t(
                      lang,
                      'यह परीक्षा परिणाम आपके छात्र डैशबोर्ड व प्रोग्रेस रिपोर्ट में सुरक्षित रूप से सहेजा गया है।',
                      'This result has been saved securely to your Student Dashboard & Progress Report.'
                    )
                  : t(
                      lang,
                      'अपना टेस्ट इतिहास, बेस्ट स्कोर और प्रोग्रेस रिपोर्ट सेव करने के लिए छात्र लॉगिन करें।',
                      'Sign in as a student to save Test History, Best Score, and Progress Reports.'
                    )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[42px] rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  {t(lang, 'लॉगिन कर स्कोर सेव करें', 'Login to Save Scores')}
                </button>
              )}
              {activeTest && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void startOnlineTest(activeTest)}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{t(lang, 'पुनः टेस्ट दें (Retake)', 'Retake Test')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={exitToCatalog}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/50"
              >
                <span>{t(lang, 'अन्य टेस्ट चुनें', 'Browse More Tests')}</span>
              </button>
            </div>
          </div>

          {/* Complete Result Metrics Grid */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्राप्तांक / कुल अंक', 'Obtained / Total')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">
                {result.obtained_marks} / {result.total_marks}
              </p>
            </div>

            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्रतिशत (Percentage)', 'Percentage')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#F4F1E8]">{result.percentage}%</p>
            </div>

            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4">
              <p className="text-[11px] text-emerald-200/80">{t(lang, 'सही उत्तर', 'Correct Answers')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-300">{result.correct_count}</p>
            </div>

            <div className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-4">
              <p className="text-[11px] text-rose-200/80">{t(lang, 'गलत उत्तर', 'Wrong Answers')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-rose-300">{result.wrong_count}</p>
            </div>

            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'अनुत्तरित प्रश्न', 'Unattempted')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#C7C4B8]">{result.unattempted_count}</p>
            </div>

            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">
                {result.negative_deducted > 0
                  ? t(lang, 'नेगेटिव कटौती', 'Negative Deducted')
                  : t(lang, 'लिया गया समय', 'Time Taken')}
              </p>
              <p
                className={`mt-1 font-mono-tabular text-xl font-bold ${
                  result.negative_deducted > 0 ? 'text-rose-300' : 'text-sky-300'
                }`}
              >
                {result.negative_deducted > 0 ? `-${result.negative_deducted}` : `${mins}m ${secs}s`}
              </p>
            </div>
          </div>

          {result.difficulty_breakdown &&
            (['easy', 'medium', 'hard'] as DifficultyLevel[]).some(
              (lvl) => (result.difficulty_breakdown?.[lvl]?.total || 0) > 0
            ) && (
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => {
                  const bucket = result.difficulty_breakdown?.[lvl];
                  if (!bucket || bucket.total === 0) return null;
                  const badge = getOnlineTestDifficultyBadge(lvl, lang);
                  const barColor =
                    lvl === 'easy'
                      ? 'bg-emerald-400'
                      : lvl === 'hard'
                        ? 'bg-rose-400'
                        : 'bg-amber-400';
                  return (
                    <div key={lvl} className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="font-mono-tabular font-bold text-[#F4F1E8]">
                          {bucket.correct}/{bucket.total} ({bucket.percentage}%)
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#132445]">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${Math.min(100, Math.max(0, bucket.percentage))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>

        {/* Detailed Answer Explanation Section */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'विस्तृत उत्तर व्याख्या (Detailed Answer Explanation)', 'Detailed Answer Explanation')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', hi: `सभी (${result.review.length})`, en: `All (${result.review.length})` },
                { id: 'correct', hi: `सही (${result.correct_count})`, en: `Correct (${result.correct_count})` },
                { id: 'wrong', hi: `गलत (${result.wrong_count})`, en: `Wrong (${result.wrong_count})` },
                { id: 'unattempted', hi: `छोड़े गए (${result.unattempted_count})`, en: `Unattempted (${result.unattempted_count})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id as any)}
                  className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                    reviewFilter === tab.id
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, tab.hi, tab.en)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {filteredReview.map((item, idx) => {
              const optionKeys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
              return (
                <div key={item.question_id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular font-bold text-[#E8BE59]">
                        Q{item.question_order || idx + 1}
                      </span>
                      <span className="text-[#959BB0]">· {subjectLabel(item.subject)}</span>
                      {item.is_verified_pyq ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" /> Verified PYQ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-950/60 px-2 py-0.5 text-[11px] font-semibold text-sky-300">
                          Practice
                        </span>
                      )}
                      {item.difficulty && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            getOnlineTestDifficultyBadge(item.difficulty, lang).cls
                          }`}
                        >
                          {getOnlineTestDifficultyBadge(item.difficulty, lang).label}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`font-mono-tabular font-bold ${
                          item.marks_awarded > 0
                            ? 'text-emerald-300'
                            : item.marks_awarded < 0
                              ? 'text-rose-300'
                              : 'text-[#959BB0]'
                        }`}
                      >
                        {item.marks_awarded > 0 ? `+${item.marks_awarded}` : item.marks_awarded}
                      </span>
                      {item.status === 'correct' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" /> {t(lang, 'सही', 'Correct')}
                        </span>
                      )}
                      {item.status === 'wrong' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                          <XCircle className="h-4 w-4" /> {t(lang, 'गलत', 'Wrong')}
                        </span>
                      )}
                      {item.status === 'unattempted' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#C7C4B8]">
                          <HelpCircle className="h-4 w-4" /> {t(lang, 'अनुत्तरित', 'Unattempted')}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-2.5 whitespace-pre-line text-sm font-semibold leading-6 text-[#F4F1E8]">
                    {formatBilingualQuestion(item.question, lang)}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {optionKeys.map((k, optIdx) => {
                      const isCorrectOpt = item.correct_option === k;
                      const isSelectedOpt = item.selected_option === k;
                      let optStyle = 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]';
                      if (isCorrectOpt) {
                        optStyle = 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200';
                      } else if (isSelectedOpt && !isCorrectOpt) {
                        optStyle = 'border-rose-500/70 bg-rose-950/40 text-rose-200';
                      }
                      return (
                        <div key={k} className={`rounded-xl border px-3.5 py-2 text-xs ${optStyle}`}>
                          <strong className="mr-1.5 font-mono-tabular">{k}.</strong>
                          <span>{formatBilingualOption(item.options[optIdx] || '', lang)}</span>
                          {isCorrectOpt && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-emerald-300">
                              ({t(lang, 'सही उत्तर', 'Correct')})
                            </span>
                          )}
                          {isSelectedOpt && !isCorrectOpt && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-rose-300">
                              ({t(lang, 'आपका उत्तर', 'Your Choice')})
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {(() => {
                    const selIdx = optionKeys.indexOf(item.selected_option as 'A' | 'B' | 'C' | 'D');
                    const corIdx = optionKeys.indexOf(item.correct_option as 'A' | 'B' | 'C' | 'D');
                    const selText =
                      selIdx >= 0 ? formatBilingualOption(item.options[selIdx] || '', lang) : '';
                    const corText =
                      corIdx >= 0 ? formatBilingualOption(item.options[corIdx] || '', lang) : '';
                    return (
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span
                          className={`rounded-lg border px-2.5 py-1 ${
                            item.status === 'correct'
                              ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200'
                              : item.status === 'wrong'
                                ? 'border-rose-500/60 bg-rose-950/45 text-rose-200'
                                : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                          }`}
                        >
                          {t(lang, 'आपका उत्तर:', 'Your Answer:')}{' '}
                          {item.selected_option
                            ? selText
                              ? `${item.selected_option}. ${selText}`
                              : item.selected_option
                            : t(lang, 'छोड़ा गया', 'Skipped')}
                        </span>
                        <span className="rounded-lg border border-emerald-500/60 bg-emerald-950/45 px-2.5 py-1 text-emerald-200">
                          {t(lang, 'सही उत्तर:', 'Correct Answer:')}{' '}
                          {corText ? `${item.correct_option}. ${corText}` : item.correct_option}
                        </span>
                      </div>
                    );
                  })()}

                  {item.explanation && (
                    <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs leading-6 text-[#D9D6CA]">
                      <span className="font-bold text-[#E8BE59]">
                        {t(lang, 'विस्तृत व्याख्या:', 'Explanation:')}{' '}
                      </span>
                      <span className="whitespace-pre-line">
                        {formatBilingualExplanation(item.explanation, lang)}
                      </span>
                    </div>
                  )}

                  {item.source && (
                    <p className="mt-2 text-[11px] text-[#959BB0]">
                      {t(lang, 'स्रोत:', 'Source:')} {item.source}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 1: ONLINE TEST SERIES CATALOG (6 Subjects · 6 Categories)
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Authenticity & Exam Policy Banner */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
            <Award className="h-4 w-4" />
            <span>
              {t(
                lang,
                'संपूर्ण ऑनलाइन टेस्ट सीरीज़ व मॉक टेस्ट प्रणाली · 6 विषय · 6 श्रेणियाँ',
                'Complete Online Test Series & Mock Test System · 6 Subjects · 6 Categories'
              )}
            </span>
          </p>
          <p className="text-xs leading-5 text-[#C7C4B8]">
            {t(
              lang,
              'हर टेस्ट में समय सीमा, कुल अंक, वैकल्पिक नेगेटिव मार्किंग और सबमिट के बाद विस्तृत उत्तर व्याख्या उपलब्ध है। हम कभी भी नकली PYQ प्रश्न नहीं बनाते — केवल एडमिन द्वारा प्रकाशित सत्यापित या स्पष्ट अभ्यास टेस्ट ही दिखाई देते हैं।',
              'Every test includes a live timer, total marks, optional negative marking, and detailed post-submission explanations. We never fabricate fake PYQs — only Admin-published verified or clearly labeled practice tests appear here.'
            )}
          </p>
        </div>

        {user?.role === 'admin' && onOpenAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="min-h-[40px] shrink-0 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
          >
            {t(lang, 'एडमिन से टेस्ट बनाएँ →', 'Create Tests in Admin →')}
          </button>
        )}
      </div>

      {/* 6 Subject Filter Tabs */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#959BB0]">
          {t(lang, '1. विषय चुनें (सभी 6 विषय)', '1. Select Subject (All 6 Subjects)')}
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedSubject('all');
              setSelectedChapterId('');
            }}
            className={`min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              selectedSubject === 'all'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
            }`}
          >
            {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({totalPublishedAll})
          </button>
          {subjects.map((sub) => {
            const count = (subjectCounts[sub.id] || 0) + (subjectCounts.all || 0);
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setSelectedSubject(sub.id);
                  setSelectedChapterId('');
                }}
                className={`min-h-[38px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  selectedSubject === sub.id
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, sub.name_hi, sub.name_en)} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 Test Categories Filter Strip */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#959BB0]">
          {t(lang, '2. टेस्ट श्रेणी चुनें (6 श्रेणियाँ)', '2. Select Test Category (6 Categories)')}
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-[#14284C] border border-[#D9A93E] text-[#F6DC8C]'
                : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
            }`}
          >
            {t(lang, 'सभी श्रेणियाँ', 'All Categories')} ({totalPublishedAll})
          </button>
          {ONLINE_TEST_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-[#14284C] border border-[#D9A93E] text-[#F6DC8C]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, cat.hi, cat.en)} ({categoryCounts[cat.id] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* 3. Difficulty Level Filter Strip (Easy / Medium / Hard) */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#959BB0]">
          {t(lang, '3. कठिनाई स्तर चुनें (Easy / Medium / Hard)', '3. Filter by Difficulty Level (Easy / Medium / Hard)')}
        </p>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: 'all' as DifficultyFilter, hi: 'सभी स्तर', en: 'All Levels', count: totalPublishedAll },
              { id: 'easy' as DifficultyFilter, hi: 'आसान (Easy)', en: 'Easy', count: difficultyCounts.easy || 0 },
              { id: 'medium' as DifficultyFilter, hi: 'मध्यम (Medium)', en: 'Medium', count: difficultyCounts.medium || 0 },
              { id: 'hard' as DifficultyFilter, hi: 'कठिन (Hard)', en: 'Hard', count: difficultyCounts.hard || 0 },
            ] as const
          ).map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setSelectedDifficulty(lvl.id)}
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                selectedDifficulty === lvl.id
                  ? 'border border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, lvl.hi, lvl.en)} ({lvl.count})
            </button>
          ))}
        </div>
      </div>

      {/* Search & Chapter Filter Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <div className="relative sm:col-span-7">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={t(
              lang,
              'टेस्ट का नाम, अध्याय या मॉडल पेपर खोजें...',
              'Search test title, chapter, or model paper...'
            )}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder:text-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-5">
          <select
            value={selectedChapterId}
            disabled={selectedSubject === 'all' || chapters.length === 0}
            onChange={(e) => setSelectedChapterId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-50"
          >
            <option value="">
              {selectedSubject === 'all'
                ? t(lang, 'अध्याय फ़िल्टर के लिए पहले विषय चुनें', 'Select a subject first to filter by chapter')
                : t(lang, 'सभी अध्याय (All Chapters)', 'All Chapters')}
            </option>
            {chapters.map((ch) => (
              <option key={ch.id} value={String(ch.id)}>
                {ch.chapter_number}. {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Tests Grid */}
      {loadingList ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'ऑनलाइन टेस्ट सीरीज़ लोड हो रही है...', 'Loading Online Test Series...')}
        </div>
      ) : tests.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-[#E8BE59]" />
          <h3 className="mt-3 text-lg font-bold text-[#F4F1E8]">
            {t(lang, 'अभी कोई प्रकाशित ऑनलाइन टेस्ट उपलब्ध नहीं है', 'No Published Online Tests Available Yet')}
          </h3>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-6 text-[#C7C4B8]">
            {t(
              lang,
              'एडमिन पैनल (Online Test Series) से जैसे ही विषयवार, अध्यायवार, फुल सिलेबस, मॉडल पेपर या सत्यापित PYQ टेस्ट प्रकाशित किए जाएँगे, वे यहाँ तुरंत दिखाई देंगे। तब तक आप ऊपर "त्वरित OMR अभ्यास" टैब से भी प्रैक्टिस कर सकते हैं।',
              'Once Admin publishes Chapter Wise, Subject Wise, Full Syllabus, Model Paper, or verified PYQ tests from the Admin Panel, they will appear here immediately.'
            )}
          </p>
          {user?.role === 'admin' && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <span>{t(lang, 'एडमिन पैनल में पहला टेस्ट बनाएँ', 'Create First Test in Admin Panel')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tests.map((testItem) => (
            <div
              key={testItem.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 transition-colors hover:border-[#D9A93E]/55"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="rounded-md bg-[#14284C] px-2.5 py-0.5 font-semibold text-[#F6DC8C]">
                    {getOnlineTestCategoryLabel(testItem.category, lang)}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {testItem.difficulty && (
                      <span
                        className={`rounded border px-2 py-0.5 font-semibold ${
                          getOnlineTestDifficultyBadge(testItem.difficulty, lang).cls
                        }`}
                      >
                        {getOnlineTestDifficultyBadge(testItem.difficulty, lang).label}
                      </span>
                    )}
                    {testItem.verified ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                        <Sparkles className="h-3 w-3" /> Practice
                      </span>
                    )}
                    {testItem.is_premium === 1 ? (
                      <span className="rounded bg-[#D9A93E]/20 px-2 py-0.5 font-semibold text-[#E8BE59]">
                        ₹49 Pro
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                        Free
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold text-[#E8BE59]">
                    {subjectLabel(testItem.subject)}
                    {testItem.chapter ? ` · ${testItem.chapter}` : ''}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[#F4F1E8]">{testItem.title}</h3>
                  {testItem.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#C7C4B8]">{testItem.description}</p>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-2.5 text-center text-[11px]">
                  <div>
                    <p className="font-mono-tabular text-sm font-bold text-[#F4F1E8]">{testItem.question_count}</p>
                    <p className="text-[#959BB0]">{t(lang, 'प्रश्न', 'Qs')}</p>
                  </div>
                  <div className="border-x border-[#1E3766]">
                    <p className="font-mono-tabular text-sm font-bold text-[#E8BE59]">{testItem.total_marks}</p>
                    <p className="text-[#959BB0]">{t(lang, 'कुल अंक', 'Marks')}</p>
                  </div>
                  <div>
                    <p className="font-mono-tabular text-sm font-bold text-[#F4F1E8]">{testItem.duration_minutes}m</p>
                    <p className="text-[#959BB0]">{t(lang, 'समय', 'Time')}</p>
                  </div>
                </div>

                <p className="text-[11px] text-[#959BB0]">
                  {testItem.negative_marking && testItem.negative_marks_per_wrong > 0
                    ? t(
                        lang,
                        `नेगेटिव मार्किंग: प्रति गलत उत्तर -${testItem.negative_marks_per_wrong} अंक`,
                        `Negative Marking: -${testItem.negative_marks_per_wrong} per wrong answer`
                      )
                    : t(lang, 'कोई नेगेटिव मार्किंग नहीं (UP बोर्ड पैटर्न)', 'No Negative Marking')}
                </p>
              </div>

              <button
                type="button"
                disabled={busy || testItem.question_count === 0}
                onClick={() => void startOnlineTest(testItem)}
                className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors disabled:opacity-50 ${
                  testItem.locked
                    ? 'border border-[#D9A93E]/60 bg-[#071124] text-[#F6DC8C] hover:bg-[#14284C]'
                    : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                }`}
              >
                {testItem.locked ? (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>
                      {!user
                        ? t(lang, 'लॉगिन कर अनलॉक करें', 'Login to Unlock')
                        : t(lang, 'Buy Now ₹49', 'Buy Now ₹49')}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>
                      {testItem.question_count === 0
                        ? t(lang, 'प्रश्न जोड़े जा रहे हैं', 'Questions Coming Soon')
                        : t(lang, 'टेस्ट शुरू करें', 'Start Online Test')}
                    </span>
                  </>
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
