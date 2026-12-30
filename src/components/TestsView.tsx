import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CloudCheck,
  Flag,
  Grid2X2,
  HelpCircle,
  History,
  Layers,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import type {
  ChapterItem,
  DifficultyFilter,
  DifficultyLevel,
  Language,
  OnlineTestEngineMode,
  OnlineTestEngineQuestion,
  OnlineTestEngineStartResponse,
  OnlineTestEngineSubjectInfo,
  OnlineTestEngineSubmitResponse,
  ResultDifficultyLevel,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';
import { auth } from '../firebase.ts';
import {
  isFirebaseStudentReady,
  syncOnlineTestResultToFirestore,
} from '../lib/firestoreSync.ts';
import { OnlineTestSeriesSection } from './OnlineTestSeriesSection.tsx';
import { TestHistoryView, type RetakeTestConfig } from './TestHistoryView.tsx';

export type QuestionCountOption = 20 | 30 | 50 | 'chapter_only';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  initialSubjectId?: SubjectId | null;
  initialChapterId?: number | null;
  initialMode?: OnlineTestEngineMode | null;
  initialQuestionCount?: QuestionCountOption | null;
  initialDifficulty?: DifficultyFilter | null;
  initialSection?: 'online' | 'history' | 'series';
  presetNonce?: number;
  onTestCompleted: () => void;
  onOpenAuth: () => void;
  onOpenSubscription: () => void;
  onOpenAdmin?: () => void;
  onOpenTestHistory?: () => void;
  onOpenDashboard?: () => void;
}

interface OverviewApiResponse {
  subjects: OnlineTestEngineSubjectInfo[];
  total_available_mcqs: number;
  difficulty_totals?: Record<DifficultyLevel, number>;
  default_duration_minutes: number;
  question_count_options: number[];
}

function getDifficultyBadge(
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

function formatTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getPerformanceGrade(percentage: number, lang: Language): {
  title: string;
  subtitle: string;
  badgeCls: string;
  barCls: string;
} {
  if (percentage >= 90) {
    return {
      title: t(lang, 'टॉपर स्तर प्रदर्शन (Topper Grade A+)', 'Topper Performance (Grade A+)'),
      subtitle: t(
        lang,
        'उत्कृष्ट! आपकी तैयारी UP बोर्ड परीक्षा में 95%+ स्कोर करने के स्तर पर है।',
        'Outstanding! Your preparation is right on track for 95%+ in the UP Board exam.'
      ),
      badgeCls: 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200',
      barCls: 'bg-emerald-400',
    };
  }
  if (percentage >= 75) {
    return {
      title: t(lang, 'विशेष योग्यता (Distinction · Grade A)', 'Distinction Performance (Grade A)'),
      subtitle: t(
        lang,
        'बहुत बढ़िया! गलत हुए प्रश्नों की व्याख्या दोहराकर आप आसानी से 90%+ पा सकते हैं।',
        'Great work! Reviewing the missed explanations will push your score above 90%.'
      ),
      badgeCls: 'border-[#D9A93E]/60 bg-[#D9A93E]/15 text-[#F6DC8C]',
      barCls: 'bg-[#D9A93E]',
    };
  }
  if (percentage >= 60) {
    return {
      title: t(lang, 'प्रथम श्रेणी (First Division · Grade B)', 'First Division (Grade B)'),
      subtitle: t(
        lang,
        'अच्छी शुरुआत! कमजोर अध्यायों के नोट्स पढ़कर पुनः टेस्ट देने से स्कोर और बढ़ेगा।',
        'Solid effort! Revise weak chapters from notes and retake the test to boost accuracy.'
      ),
      badgeCls: 'border-sky-400/50 bg-sky-950/50 text-sky-200',
      barCls: 'bg-sky-400',
    };
  }
  if (percentage >= 33) {
    return {
      title: t(lang, 'उत्तीर्ण (Pass · Grade C)', 'Pass (Grade C)'),
      subtitle: t(
        lang,
        'आप उत्तीर्ण हैं, लेकिन नियमित अध्यायवार अभ्यास से आपका प्रदर्शन काफी बेहतर होगा।',
        'You passed, and regular chapter-wise MCQ practice will steadily raise your score.'
      ),
      badgeCls: 'border-amber-400/50 bg-amber-950/40 text-amber-200',
      barCls: 'bg-amber-400',
    };
  }
  return {
    title: t(lang, 'पुनरावृत्ति आवश्यक (Needs Revision)', 'Needs Revision'),
    subtitle: t(
      lang,
      'चिंता न करें! नीचे दिए गए सही उत्तर और व्याख्या पढ़कर दोबारा टेस्ट दें।',
      'Keep going! Read the explanations below carefully and retake the test for improvement.'
    ),
    badgeCls: 'border-rose-400/50 bg-rose-950/40 text-rose-200',
    barCls: 'bg-rose-400',
  };
}

export function TestsView({
  lang,
  subjects = SUBJECTS,
  user,
  initialSubjectId,
  initialChapterId,
  initialMode,
  initialQuestionCount,
  initialDifficulty,
  initialSection = 'online',
  presetNonce = 0,
  onTestCompleted,
  onOpenAuth,
  onOpenSubscription,
  onOpenAdmin,
  onOpenTestHistory,
  onOpenDashboard,
}: Props) {
  const subjectLabel = useCallback(
    (id: SubjectId | 'all') => {
      if (id === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
      const found = subjects.find((s) => s.id === id) || SUBJECT_MAP[id];
      return found ? t(lang, found.name_hi, found.name_en) : id;
    },
    [lang, subjects]
  );

  const [activeSection, setActiveSection] = useState<'online' | 'history' | 'series'>(initialSection);
  const [mode, setMode] = useState<OnlineTestEngineMode>(
    initialMode || (initialChapterId ? 'chapter_wise' : 'subject_wise')
  );
  const [subjectId, setSubjectId] = useState<SubjectId>(initialSubjectId || 'hindi');
  const [chapterId, setChapterId] = useState<number | null>(initialChapterId ?? null);
  const [questionCount, setQuestionCount] = useState<QuestionCountOption>(
    initialQuestionCount || 20
  );
  const [difficulty, setDifficulty] = useState<DifficultyFilter>(initialDifficulty || 'all');

  const [overviewMap, setOverviewMap] = useState<Record<string, OnlineTestEngineSubjectInfo>>({});
  const [totalAvailableAll, setTotalAvailableAll] = useState<number>(0);
  const [difficultyTotals, setDifficultyTotals] = useState<Record<DifficultyLevel, number>>({
    easy: 0,
    medium: 0,
    hard: 0,
  });
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);

  // Active exam session state
  const [phase, setPhase] = useState<'setup' | 'running' | 'result'>('setup');
  const [activeTestMeta, setActiveTestMeta] = useState<OnlineTestEngineStartResponse | null>(null);
  const [questions, setQuestions] = useState<OnlineTestEngineQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [markedIds, setMarkedIds] = useState<Record<number, boolean>>({});
  const [showMobilePalette, setShowMobilePalette] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);

  const [secondsLeft, setSecondsLeft] = useState(30 * 60);
  const [startTimeMs, setStartTimeMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Post-submit result state
  const [result, setResult] = useState<OnlineTestEngineSubmitResponse | null>(null);
  const [firebaseSaveState, setFirebaseSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'failed' | 'skipped'
  >('idle');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'correct' | 'wrong' | 'unattempted'>('all');
  const [lastRunConfig, setLastRunConfig] = useState<RetakeTestConfig | null>(null);

  // Fetch per-subject MCQ availability for all 6 subjects
  useEffect(() => {
    let active = true;
    apiRequest<OverviewApiResponse>('/api/online-test-engine/overview')
      .then((res) => {
        if (!active) return;
        const map: Record<string, OnlineTestEngineSubjectInfo> = {};
        for (const row of res.subjects || []) {
          map[row.subject_id] = row;
        }
        setOverviewMap(map);
        setTotalAvailableAll(Number(res.total_available_mcqs || 0));
        if (res.difficulty_totals) {
          setDifficultyTotals({
            easy: Number(res.difficulty_totals.easy || 0),
            medium: Number(res.difficulty_totals.medium || 0),
            hard: Number(res.difficulty_totals.hard || 0),
          });
        }
      })
      .catch(() => {
        // ignore transient overview fetch error
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.subscription_status]);

  // Apply external presets (e.g., from SubjectDetailView, McqBankView, or TestHistoryView Retake)
  useEffect(() => {
    if (presetNonce === 0 && !initialSubjectId && !initialMode) return;
    setActiveSection(initialSection || 'online');
    if (initialMode) {
      setMode(initialMode);
    } else if (initialChapterId) {
      setMode('chapter_wise');
    } else if (initialSubjectId) {
      setMode('subject_wise');
    }
    if (initialSubjectId) {
      setSubjectId(initialSubjectId);
    }
    if (initialChapterId !== undefined) {
      setChapterId(initialChapterId ?? null);
    }
    if (initialQuestionCount) {
      setQuestionCount(initialQuestionCount);
    }
    if (initialDifficulty) {
      setDifficulty(initialDifficulty);
    }
    setPhase('setup');
    setError('');
  }, [
    initialSubjectId,
    initialChapterId,
    initialMode,
    initialQuestionCount,
    initialDifficulty,
    initialSection,
    presetNonce,
  ]);

  // Load chapters for the selected subject
  useEffect(() => {
    let active = true;
    setChaptersLoading(true);
    apiRequest<{ chapters: ChapterItem[] }>(`/api/subjects/${subjectId}/chapters`)
      .then((res) => {
        if (!active) return;
        const list = res.chapters || [];
        setChapters(list);
        setChapterId((prev) => {
          if (prev && list.some((c) => c.id === prev)) return prev;
          return list.length > 0 ? list[0].id : null;
        });
      })
      .catch(() => {
        if (active) setChapters([]);
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId]);

  // 30-Minute Live Countdown Timer
  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const autoSubmittedRef = useRef(false);
  const submitTestRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (
      phase === 'running' &&
      secondsLeft === 0 &&
      questions.length > 0 &&
      !submitting &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      void submitTestRef.current();
    }
  }, [phase, secondsLeft, questions.length, submitting]);

  const launchOnlineTest = useCallback(
    async (override?: Partial<RetakeTestConfig>) => {
      const targetMode = override?.mode ?? mode;
      const targetSubject = override?.subjectId ?? subjectId;
      const targetChapter =
        targetMode === 'chapter_wise'
          ? override?.chapterId !== undefined
            ? override.chapterId
            : chapterId
          : null;
      const targetCount = override?.questionCount ?? questionCount;
      const targetDifficulty: DifficultyFilter = override?.difficulty ?? difficulty;

      if (targetMode === 'chapter_wise' && !targetChapter) {
        setError(
          t(
            lang,
            'कृपया अध्यायवार टेस्ट के लिए एक अध्याय चुनें।',
            'Please select a chapter for the Chapter-wise MCQ Test.'
          )
        );
        return;
      }

      setLoading(true);
      setError('');
      setResult(null);
      setFirebaseSaveState('idle');
      setAnswers({});
      setMarkedIds({});
      setConfirmExit(false);
      setConfirmSubmit(false);
      setShowMobilePalette(false);

      try {
        const params = new URLSearchParams();
        params.set('mode', targetMode);
        if (targetMode !== 'full_syllabus') {
          params.set('subject', targetSubject);
        }
        if (targetMode === 'chapter_wise' && targetChapter) {
          params.set('chapterId', String(targetChapter));
        }
        params.set('questionCount', String(targetCount));
        if (targetDifficulty !== 'all') {
          params.set('difficulty', targetDifficulty);
        }

        const res = await apiRequest<OnlineTestEngineStartResponse>(
          `/api/online-test-engine/start?${params.toString()}`
        );

        if (!res.questions || res.questions.length === 0) {
          setError(
            t(
              lang,
              'इस चयन के लिए अभी प्रश्न उपलब्ध नहीं हैं। कृपया कोई अन्य विषय, अध्याय या कठिनाई स्तर चुनें।',
              'No questions are available for this selection yet. Please choose another subject, chapter, or difficulty level.'
            )
          );
          return;
        }

        autoSubmittedRef.current = false;
        setActiveSection('online');
        setMode(targetMode);
        if (targetMode !== 'full_syllabus') {
          setSubjectId(targetSubject);
        }
        if (targetMode === 'chapter_wise') {
          setChapterId(targetChapter);
        }
        setQuestionCount(targetCount);
        setDifficulty(targetDifficulty);
        setLastRunConfig({
          mode: targetMode,
          subjectId: targetSubject,
          chapterId: targetChapter,
          questionCount: targetCount,
          difficulty: targetDifficulty,
        });

        setActiveTestMeta(res);
        setQuestions(res.questions);
        setCurrentIndex(0);
        setSecondsLeft((res.duration_minutes || 30) * 60);
        setStartTimeMs(Date.now());
        setPhase('running');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err: any) {
        if (err?.status === 401) {
          onOpenAuth();
        } else if (err?.status === 403) {
          onOpenSubscription();
        }
        setError(
          err?.message ||
            t(lang, 'ऑनलाइन टेस्ट शुरू करने में समस्या आई।', 'Could not start online test.')
        );
      } finally {
        setLoading(false);
      }
    },
    [mode, subjectId, chapterId, questionCount, difficulty, lang, onOpenAuth, onOpenSubscription]
  );

  const submitTest = useCallback(async () => {
    if (!activeTestMeta || questions.length === 0 || submitting) return;
    setSubmitting(true);
    setConfirmSubmit(false);
    setError('');

    try {
      const payloadAnswers: Record<string, string> = {};
      for (const q of questions) {
        payloadAnswers[String(q.id)] = answers[q.id] || '';
      }
      const durationSeconds = Math.max(
        1,
        Math.min(
          (activeTestMeta.duration_minutes || 30) * 60,
          Math.round((Date.now() - startTimeMs) / 1000)
        )
      );
      const resolvedTitle = t(lang, activeTestMeta.test_title_hi, activeTestMeta.test_title_en);

      const res = await apiRequest<OnlineTestEngineSubmitResponse>(
        '/api/online-test-engine/submit',
        {
          method: 'POST',
          body: JSON.stringify({
            mode: activeTestMeta.mode,
            subjectId: activeTestMeta.subject_id,
            chapterId: activeTestMeta.chapter_id,
            testKey: activeTestMeta.test_key,
            testTitle: resolvedTitle,
            difficulty: activeTestMeta.difficulty || (difficulty === 'all' ? 'mixed' : difficulty),
            questionIds: questions.map((q) => q.id),
            answers: payloadAnswers,
            durationSeconds,
          }),
        }
      );

      setResult(res);
      setReviewFilter('all');
      setPhase('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Save result to Firebase Firestore when authenticated as a Firebase student
      if (
        user &&
        user.role === 'student' &&
        auth.currentUser &&
        isFirebaseStudentReady(auth.currentUser)
      ) {
        setFirebaseSaveState('saving');
        syncOnlineTestResultToFirestore({
          uid: auth.currentUser.uid,
          resultId: res.attempt_id || Date.now(),
          testId: res.test_key || activeTestMeta.test_key,
          testTitle: res.test_title || resolvedTitle,
          subject: res.subject_id,
          category: res.mode,
          difficulty: res.difficulty || 'mixed',
          totalQuestions: res.total_questions,
          totalMarks: res.total_marks,
          obtainedMarks: res.obtained_marks,
          correctCount: res.correct_count,
          wrongCount: res.wrong_count,
          unattemptedCount: res.unattempted_count,
          negativeDeducted: 0,
          percentage: res.percentage,
          durationSeconds: res.duration_seconds,
        })
          .then(() => setFirebaseSaveState('saved'))
          .catch(() => setFirebaseSaveState('failed'));
      } else {
        setFirebaseSaveState('skipped');
      }

      onTestCompleted();
    } catch (err: any) {
      if (err?.status === 401) {
        onOpenAuth();
      } else if (err?.status === 403) {
        onOpenSubscription();
      }
      setError(
        err?.message ||
          t(lang, 'टेस्ट सबमिट करने में समस्या आई। कृपया पुनः प्रयास करें।', 'Failed to submit test. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  }, [activeTestMeta, questions, submitting, answers, startTimeMs, lang, user, difficulty, onTestCompleted, onOpenAuth, onOpenSubscription]);

  submitTestRef.current = submitTest;

  const handleRetakeFromHistory = useCallback(
    (config: RetakeTestConfig) => {
      void launchOnlineTest(config);
    },
    [launchOnlineTest]
  );

  const answeredCount = useMemo(
    () => questions.filter((q) => Boolean(answers[q.id])).length,
    [questions, answers]
  );
  const markedCount = useMemo(
    () => questions.filter((q) => Boolean(markedIds[q.id])).length,
    [questions, markedIds]
  );

  const filteredReview = useMemo(() => {
    if (!result) return [];
    if (reviewFilter === 'all') return result.review;
    return result.review.filter((item) => item.status === reviewFilter);
  }, [result, reviewFilter]);

  const activeQuestion = questions[currentIndex] || null;
  const selectedSubjectInfo = overviewMap[subjectId];
  const isTimerLow = secondsLeft <= 300; // last 5 minutes warning

  // =========================================================================
  // PHASE 2: MOBILE-FRIENDLY TIMED ONLINE EXAM RUNNER (30-MINUTE TIMER)
  // =========================================================================
  if (activeSection === 'online' && phase === 'running' && activeQuestion && activeTestMeta) {
    const activeQLang = getSubjectContentLang(activeQuestion.subject_id, lang);
    const optionEntries: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
      { key: 'A', text: t(activeQLang, activeQuestion.option_a_hi, activeQuestion.option_a_en) },
      { key: 'B', text: t(activeQLang, activeQuestion.option_b_hi, activeQuestion.option_b_en) },
      { key: 'C', text: t(activeQLang, activeQuestion.option_c_hi, activeQuestion.option_c_en) },
      { key: 'D', text: t(activeQLang, activeQuestion.option_d_hi, activeQuestion.option_d_en) },
    ];
    const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100);

    return (
      <div className="space-y-4 pb-24 md:pb-10">
        {/* Sticky Top Exam Bar */}
        <div className="sticky top-[56px] z-20 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830]/95 p-3.5 backdrop-blur-md sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#F4F1E8] sm:text-sm">
                {t(lang, activeTestMeta.test_title_hi, activeTestMeta.test_title_en)}
              </p>
              <p className="mt-0.5 font-mono-tabular text-[11px] text-[#959BB0]">
                {t(lang, 'उत्तरित:', 'Answered:')}{' '}
                <strong className="text-emerald-300">
                  {answeredCount}/{questions.length}
                </strong>
                {markedCount > 0 && (
                  <>
                    {' '}
                    · {t(lang, 'रिव्यू:', 'Review:')}{' '}
                    <strong className="text-amber-300">{markedCount}</strong>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Live 30:00 Countdown */}
              <div
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono-tabular text-sm font-bold ${
                  isTimerLow
                    ? 'border-rose-500/60 bg-rose-950/60 text-rose-200 animate-pulse'
                    : 'border-[#D9A93E]/45 bg-[#071124] text-[#E8BE59]'
                }`}
              >
                <Clock className="h-4 w-4" />
                <span>{formatTimer(secondsLeft)}</span>
              </div>

              {/* Mobile Question Palette Toggle */}
              <button
                type="button"
                onClick={() => setShowMobilePalette((prev) => !prev)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white lg:hidden"
              >
                <Grid2X2 className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'प्रश्न सूची', 'Palette')}</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setConfirmSubmit(false);
                  setConfirmExit((prev) => !prev);
                }}
                className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-200"
              >
                {t(lang, 'बाहर', 'Exit')}
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setConfirmExit(false);
                  setConfirmSubmit(true);
                }}
                className="min-h-[38px] rounded-xl bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                {submitting
                  ? t(lang, 'जाँच हो रही...', 'Scoring...')
                  : t(lang, 'सबमिट करें', 'Submit')}
              </button>
            </div>
          </div>

          {/* Slim Question Progress Bar */}
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#132445]">
            <div
              className="h-full rounded-full bg-[#D9A93E] transition-all duration-200"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Inline Exit Confirmation */}
          {confirmExit && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-100">
              <p>
                {t(
                  lang,
                  'टेस्ट बीच में छोड़ने पर वर्तमान उत्तर सेव नहीं होंगे। क्या आप बाहर निकलना चाहते हैं?',
                  'Leaving mid-test will discard your current answers. Exit anyway?'
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmExit(false)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 font-semibold text-[#C7C4B8]"
                >
                  {t(lang, 'जारी रखें', 'Stay')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmExit(false);
                    setPhase('setup');
                    setQuestions([]);
                    setAnswers({});
                  }}
                  className="min-h-[36px] rounded-lg bg-rose-500 px-3.5 py-1.5 font-bold text-white hover:bg-rose-400"
                >
                  {t(lang, 'हाँ, बाहर निकलें', 'Exit Test')}
                </button>
              </div>
            </div>
          )}

          {/* Inline Submit Confirmation */}
          {confirmSubmit && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D9A93E]/50 bg-[#071124] p-3 text-xs text-[#F4F1E8]">
              <p>
                {t(
                  lang,
                  `आपने ${questions.length} में से ${answeredCount} प्रश्नों के उत्तर दिए हैं (${questions.length - answeredCount} अनुत्तरित)। क्या आप अंतिम परिणाम देखने के लिए टेस्ट सबमिट करना चाहते हैं?`,
                  `You answered ${answeredCount} of ${questions.length} questions (${questions.length - answeredCount} unattempted). Submit now to view your final result & correct answers?`
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 font-semibold text-[#C7C4B8]"
                >
                  {t(lang, 'वापस जाँचें', 'Review')}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void submitTest()}
                  className="min-h-[36px] rounded-lg bg-emerald-500 px-4 py-1.5 font-bold text-[#071124] hover:bg-emerald-400 disabled:opacity-60"
                >
                  {submitting
                    ? t(lang, 'परिणाम बन रहा है...', 'Submitting...')
                    : t(lang, 'हाँ, सबमिट करें', 'Confirm Submit')}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Active Question Card */}
          <div className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-[#D9A93E]/15 px-2.5 py-1 font-mono-tabular font-bold text-[#E8BE59]">
                  {t(lang, `प्रश्न ${currentIndex + 1} / ${questions.length}`, `Question ${currentIndex + 1} / ${questions.length}`)}
                </span>
                <span className="font-semibold text-[#C7C4B8]">
                  {subjectLabel(activeQuestion.subject_id)}
                </span>
                {(activeQuestion.chapter_title_hi || activeQuestion.chapter_title_en) && (
                  <span className="hidden text-[#959BB0] sm:inline">
                    · {t(activeQLang, activeQuestion.chapter_title_hi, activeQuestion.chapter_title_en)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  setMarkedIds((prev) => ({
                    ...prev,
                    [activeQuestion.id]: !prev[activeQuestion.id],
                  }))
                }
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold ${
                  markedIds[activeQuestion.id]
                    ? 'border-amber-400/60 bg-amber-950/40 text-amber-200'
                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>
                  {markedIds[activeQuestion.id]
                    ? t(lang, 'रिव्यू चिह्नित', 'Marked')
                    : t(lang, 'रिव्यू चिह्नित करें', 'Mark Review')}
                </span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {activeQuestion.content_label === 'verified' ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                    <ShieldCheck className="h-3 w-3" />
                    {t(lang, 'सत्यापित प्रश्न (Verified)', 'Verified Question')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                    <Sparkles className="h-3 w-3" />
                    {t(lang, 'सैंपल अभ्यास प्रश्न (Sample Practice MCQ)', 'Sample Practice MCQ')}
                  </span>
                )}
                {activeQuestion.difficulty && (
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${
                      getDifficultyBadge(activeQuestion.difficulty, lang).cls
                    }`}
                  >
                    {getDifficultyBadge(activeQuestion.difficulty, lang).label}
                  </span>
                )}
                <span className="font-mono-tabular text-[#959BB0]">
                  +1 {t(lang, 'अंक', 'Mark')}
                </span>
              </div>

              <h2 className="whitespace-pre-line text-base font-semibold leading-7 text-[#F4F1E8] sm:text-lg">
                {t(activeQLang, activeQuestion.question_hi, activeQuestion.question_en)}
              </h2>
            </div>

            {/* 4 Large Touch-Friendly Options (A, B, C, D) */}
            <div className="grid grid-cols-1 gap-3">
              {optionEntries.map((opt) => {
                const selected = answers[activeQuestion.id] === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => ({
                        ...prev,
                        [activeQuestion.id]: opt.key,
                      }))
                    }
                    className={`flex min-h-[54px] w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                      selected
                        ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                        : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/45'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono-tabular text-xs font-bold ${
                        selected
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'border border-[#1E3766] bg-[#0B1830] text-[#E8BE59]'
                      }`}
                    >
                      {opt.key}
                    </span>
                    <span className="leading-6">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Question Navigation Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#1E3766] pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>{t(lang, 'पिछला', 'Previous')}</span>
                </button>
                {answers[activeQuestion.id] && (
                  <button
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[activeQuestion.id];
                        return next;
                      })
                    }
                    className="min-h-[44px] rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#959BB0] hover:text-rose-200"
                  >
                    {t(lang, 'हटाएँ', 'Clear')}
                  </button>
                )}
              </div>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <span>{t(lang, 'अगला प्रश्न', 'Save & Next')}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 text-xs font-bold text-[#071124] hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t(lang, 'टेस्ट सबमिट करें', 'Finish & Submit')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Palette (Always visible on desktop, toggleable on mobile) */}
          <div
            className={`${
              showMobilePalette ? 'block' : 'hidden'
            } space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5 lg:col-span-4 lg:block`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F4F1E8]">
                {t(lang, 'प्रश्न पैलेट (Navigator)', 'Question Navigator')}
              </h3>
              <span className="font-mono-tabular text-xs text-[#959BB0]">
                {questions.length} Qs
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 p-2">
                <p className="font-mono-tabular text-base font-bold text-emerald-300">
                  {answeredCount}
                </p>
                <p className="text-[#C7C4B8]">{t(lang, 'उत्तरित', 'Answered')}</p>
              </div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 p-2">
                <p className="font-mono-tabular text-base font-bold text-amber-300">
                  {markedCount}
                </p>
                <p className="text-[#C7C4B8]">{t(lang, 'रिव्यू', 'Marked')}</p>
              </div>
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2">
                <p className="font-mono-tabular text-base font-bold text-[#C7C4B8]">
                  {questions.length - answeredCount}
                </p>
                <p className="text-[#959BB0]">{t(lang, 'शेष', 'Left')}</p>
              </div>
            </div>

            <div className="grid max-h-[320px] grid-cols-5 gap-2 overflow-y-auto pr-1 sm:grid-cols-6 lg:grid-cols-5">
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
                <span className="h-3 w-3 rounded border border-emerald-500/70 bg-emerald-500/35" />
                <span>{t(lang, 'उत्तरित प्रश्न', 'Answered')}</span>
              </p>
              <p className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-amber-400/70 bg-amber-500/30" />
                <span>{t(lang, 'रिव्यू हेतु चिह्नित', 'Marked for Review')}</span>
              </p>
              <p className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-[#1E3766] bg-[#071124]" />
                <span>{t(lang, 'अनुत्तरित प्रश्न', 'Not Answered')}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 3: FINAL RESULT, PERFORMANCE REPORT & POST-SUBMIT ANSWER KEY
  // =========================================================================
  if (activeSection === 'online' && phase === 'result' && result) {
    const grade = getPerformanceGrade(result.percentage, lang);
    const mins = Math.floor(result.duration_seconds / 60);
    const secs = result.duration_seconds % 60;
    const avgSecPerQ =
      result.total_questions > 0
        ? Math.round(result.duration_seconds / result.total_questions)
        : 0;

    return (
      <div className="space-y-6 pb-12">
        {/* Result Summary Hero Card */}
        <div className="rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-7">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${grade.badgeCls}`}>
                  {grade.title}
                </span>
                {result.difficulty && (
                  <span
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      getDifficultyBadge(result.difficulty, lang).cls
                    }`}
                  >
                    {t(lang, 'कठिनाई स्तर:', 'Level:')}{' '}
                    {getDifficultyBadge(result.difficulty, lang).label}
                  </span>
                )}
                {firebaseSaveState === 'saved' && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                    <CloudCheck className="h-3.5 w-3.5" />
                    <span>{t(lang, 'Firebase में सुरक्षित सहेजा गया', 'Saved in Firebase')}</span>
                  </span>
                )}
                {firebaseSaveState === 'saving' && (
                  <span className="rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs text-[#C7C4B8]">
                    {t(lang, 'Firebase में सेव हो रहा है...', 'Saving to Firebase...')}
                  </span>
                )}
                {firebaseSaveState === 'failed' && (
                  <span className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-xs font-semibold text-amber-200">
                    {t(
                      lang,
                      'सर्वर पर सहेजा गया · Firebase सिंक अस्थायी रूप से विफल',
                      'Saved on server · Firebase sync temporarily failed'
                    )}
                  </span>
                )}
              </div>

              <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
                {result.test_title}
              </h2>
              <p className="font-mono-tabular text-[11px] text-[#959BB0]">
                {t(lang, 'परीक्षा तिथि:', 'Test Date:')}{' '}
                {new Date(result.created_at).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
              <p className="max-w-2xl text-xs leading-6 text-[#C7C4B8]">{grade.subtitle}</p>

              {!user && (
                <p className="text-xs text-[#E8BE59]">
                  {t(
                    lang,
                    'अपना टेस्ट इतिहास Firebase में सुरक्षित रखने के लिए छात्र लॉगिन करें।',
                    'Sign in as a student to save your test history permanently in Firebase.'
                  )}
                </p>
              )}
            </div>

            {/* Action Buttons: Prominent Retake Test, Performance Dashboard, View History, New Test */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => void launchOnlineTest(lastRunConfig || undefined)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{t(lang, 'पुनः टेस्ट दें (Retake Test)', 'Retake Test')}</span>
              </button>

              {user && user.role !== 'admin' && onOpenDashboard && (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-950/30 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/55"
                >
                  <BarChart3 className="h-4 w-4" />
                  <span>{t(lang, 'प्रदर्शन डैशबोर्ड', 'Performance Dashboard')}</span>
                </button>
              )}

              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenTestHistory) {
                      onOpenTestHistory();
                    } else {
                      setPhase('setup');
                      setActiveSection('history');
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  <History className="h-4 w-4" />
                  <span>{t(lang, 'टेस्ट इतिहास देखें', 'Test History')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  <span>{t(lang, 'लॉगिन कर स्कोर सेव करें', 'Login to Save Scores')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setPhase('setup');
                  setResult(null);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
              >
                <span>{t(lang, 'नया टेस्ट चुनें', 'New Test')}</span>
              </button>
            </div>
          </div>

          {/* 6 KPI Metric Cards */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्राप्तांक / कुल अंक', 'Marks')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">
                {result.obtained_marks} / {result.total_marks}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्रतिशत (Percentage)', 'Percentage')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#F4F1E8]">
                {result.percentage}%
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4">
              <p className="text-[11px] text-emerald-200/80">{t(lang, 'सही उत्तर', 'Correct')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-300">
                {result.correct_count}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-4">
              <p className="text-[11px] text-rose-200/80">{t(lang, 'गलत उत्तर', 'Incorrect')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-rose-300">
                {result.wrong_count}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'अनुत्तरित', 'Unattempted')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-[#C7C4B8]">
                {result.unattempted_count}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <p className="text-[11px] text-[#959BB0]">{t(lang, 'लिया गया समय', 'Time Taken')}</p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-300">
                {mins}m {String(secs).padStart(2, '0')}s
              </p>
            </div>
          </div>

          {/* Performance Report Bars: Overall Score & Accuracy */}
          <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#C7C4B8]">
                  {t(lang, 'कुल स्कोर प्रतिशत', 'Overall Score Percentage')}
                </span>
                <span className="font-mono-tabular font-bold text-[#F4F1E8]">
                  {result.percentage}%
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#132445]">
                <div
                  className={`h-full rounded-full ${grade.barCls}`}
                  style={{ width: `${Math.min(100, Math.max(0, result.percentage))}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#C7C4B8]">
                  {t(lang, 'उत्तर सटीकता (Accuracy)', 'Answer Accuracy')} · {avgSecPerQ}s/{t(lang, 'प्र.', 'Q')}
                </span>
                <span className="font-mono-tabular font-bold text-sky-300">
                  {result.accuracy_percent}%
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#132445]">
                <div
                  className="h-full rounded-full bg-sky-400"
                  style={{ width: `${Math.min(100, Math.max(0, result.accuracy_percent))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Difficulty-wise Performance Breakdown (Easy / Medium / Hard) */}
          {result.difficulty_breakdown &&
            (['easy', 'medium', 'hard'] as DifficultyLevel[]).some(
              (lvl) => (result.difficulty_breakdown?.[lvl]?.total || 0) > 0
            ) && (
              <div className="mt-5 space-y-2.5">
                <h3 className="text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'कठिनाई स्तर के अनुसार प्रदर्शन (Easy / Medium / Hard)', 'Difficulty-wise Performance (Easy / Medium / Hard)')}
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(['easy', 'medium', 'hard'] as DifficultyLevel[]).map((lvl) => {
                    const bucket = result.difficulty_breakdown?.[lvl];
                    if (!bucket || bucket.total === 0) return null;
                    const badge = getDifficultyBadge(lvl, lang);
                    const barColor =
                      lvl === 'easy'
                        ? 'bg-emerald-400'
                        : lvl === 'hard'
                          ? 'bg-rose-400'
                          : 'bg-amber-400';
                    return (
                      <div
                        key={lvl}
                        className="rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                      >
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
              </div>
            )}

          {/* Chapter / Subject Performance Breakdown */}
          {result.breakdown && result.breakdown.length > 1 && (
            <div className="mt-5 space-y-3">
              <h3 className="text-sm font-bold text-[#F4F1E8]">
                {result.mode === 'full_syllabus'
                  ? t(lang, 'विषयवार प्रदर्शन रिपोर्ट', 'Subject-wise Performance Breakdown')
                  : t(lang, 'अध्यायवार प्रदर्शन रिपोर्ट', 'Chapter-wise Performance Breakdown')}
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {result.breakdown.map((b, idx) => (
                  <div
                    key={`${b.subject_id}-${b.chapter_id ?? idx}`}
                    className="rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#F4F1E8]">
                        {result.mode === 'full_syllabus'
                          ? subjectLabel(b.subject_id)
                          : t(getSubjectContentLang(b.subject_id, lang), b.chapter_title_hi, b.chapter_title_en) ||
                            subjectLabel(b.subject_id)}
                      </span>
                      <span className="shrink-0 font-mono-tabular font-bold text-[#E8BE59]">
                        {b.correct}/{b.total} ({b.percentage}%)
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#132445]">
                      <div
                        className="h-full rounded-full bg-[#D9A93E]"
                        style={{ width: `${Math.min(100, Math.max(0, b.percentage))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Filterable Detailed Answer Key (Shown ONLY after submission) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'सही उत्तर कुंजी एवं विस्तृत व्याख्या', 'Correct Answers & Detailed Explanations')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', hi: `सभी (${result.review.length})`, en: `All (${result.review.length})` },
                  { id: 'correct', hi: `सही (${result.correct_count})`, en: `Correct (${result.correct_count})` },
                  { id: 'wrong', hi: `गलत (${result.wrong_count})`, en: `Incorrect (${result.wrong_count})` },
                  { id: 'unattempted', hi: `अनुत्तरित (${result.unattempted_count})`, en: `Skipped (${result.unattempted_count})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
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
              const keys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
              const itemLang = getSubjectContentLang(item.subject_id, lang);
              const opts = itemLang === 'hi' ? item.options_hi : item.options_en;
              return (
                <div
                  key={`${item.id}-${idx}`}
                  className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular font-bold text-[#E8BE59]">
                        Q{item.order || idx + 1}
                      </span>
                      <span className="text-[#959BB0]">· {subjectLabel(item.subject_id)}</span>
                      {item.difficulty && (
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            getDifficultyBadge(item.difficulty, lang).cls
                          }`}
                        >
                          {getDifficultyBadge(item.difficulty, lang).label}
                        </span>
                      )}
                      {(item.chapter_title_hi || item.chapter_title_en) && (
                        <span className="hidden text-[#959BB0] sm:inline">
                          · {t(itemLang, item.chapter_title_hi, item.chapter_title_en)}
                        </span>
                      )}
                    </div>

                    {item.status === 'correct' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" /> {t(lang, 'सही उत्तर (+1)', 'Correct (+1)')}
                      </span>
                    )}
                    {item.status === 'wrong' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                        <XCircle className="h-4 w-4" /> {t(lang, 'गलत उत्तर (0)', 'Incorrect (0)')}
                      </span>
                    )}
                    {item.status === 'unattempted' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#C7C4B8]">
                        <HelpCircle className="h-4 w-4" /> {t(lang, 'अनुत्तरित (0)', 'Unattempted (0)')}
                      </span>
                    )}
                  </div>

                  <p className="mt-2.5 whitespace-pre-line text-sm font-semibold leading-6 text-[#F4F1E8]">
                    {t(itemLang, item.question_hi, item.question_en)}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {keys.map((k, optIdx) => {
                      const isCorrectOpt = item.correct_option === k;
                      const isSelectedOpt = item.selected === k;
                      let optStyle = 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]';
                      if (isCorrectOpt) {
                        optStyle = 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200';
                      } else if (isSelectedOpt && !isCorrectOpt) {
                        optStyle = 'border-rose-500/70 bg-rose-950/40 text-rose-200';
                      }
                      return (
                        <div key={k} className={`rounded-xl border px-3.5 py-2.5 text-xs ${optStyle}`}>
                          <strong className="mr-1.5 font-mono-tabular">{k}.</strong>
                          <span>{opts[optIdx] || ''}</span>
                          {isCorrectOpt && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-emerald-300">
                              ({t(lang, 'सही उत्तर', 'Correct Answer')})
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
                    const selIdx = keys.indexOf(item.selected as 'A' | 'B' | 'C' | 'D');
                    const corIdx = keys.indexOf(item.correct_option as 'A' | 'B' | 'C' | 'D');
                    const selText = selIdx >= 0 ? opts[selIdx] || '' : '';
                    const corText = corIdx >= 0 ? opts[corIdx] || '' : '';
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
                          {item.selected
                            ? selText
                              ? `${item.selected}. ${selText}`
                              : item.selected
                            : t(lang, 'छोड़ा गया', 'Skipped')}
                        </span>
                        <span className="rounded-lg border border-emerald-500/60 bg-emerald-950/45 px-2.5 py-1 text-emerald-200">
                          {t(lang, 'सही उत्तर:', 'Correct Answer:')}{' '}
                          {corText ? `${item.correct_option}. ${corText}` : item.correct_option}
                        </span>
                      </div>
                    );
                  })()}

                  {(() => {
                    const explanationText =
                      itemLang === 'hi'
                        ? item.explanation_hi || item.explanation_en
                        : item.explanation_en || item.explanation_hi;
                    return (
                      <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs leading-6 text-[#D9D6CA]">
                        <span className="font-bold text-[#E8BE59]">
                          {t(lang, 'व्याख्या / समझ:', 'Explanation:')}{' '}
                        </span>
                        <span>
                          {explanationText ||
                            t(
                              lang,
                              `सही विकल्प ${item.correct_option} है।`,
                              `The correct option is ${item.correct_option}.`
                            )}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>

          {/* Bottom Retake Bar */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void launchOnlineTest(lastRunConfig || undefined)}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t(lang, 'यह टेस्ट दोबारा दें (Retake Test)', 'Retake This Test')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN PAGE SHELL: ONLINE TEST ENGINE + TEST HISTORY + ADMIN TEST SERIES
  // =========================================================================
  return (
    <div className="space-y-6 pb-12">
      <div className="border-b border-[#1E3766] pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-[#E8BE59]">
              {t(
                lang,
                'UP BOARD CLASS 10 · ऑनलाइन टेस्ट सिस्टम · 30 मिनट टाइमर · 20 / 30 / 50 प्रश्न',
                'UP BOARD CLASS 10 · Online Test System · 30-Min Timer · 20 / 30 / 50 Questions'
              )}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {t(lang, 'ऑनलाइन टेस्ट सिस्टम एवं परीक्षा इतिहास', 'Online Test System & Exam History')}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {user && user.role !== 'admin' && onOpenDashboard && (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-950/30 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/55"
              >
                <BarChart3 className="h-4 w-4" />
                <span>{t(lang, 'प्रदर्शन डैशबोर्ड', 'Performance Dashboard')}</span>
              </button>
            )}
            {onOpenTestHistory && (
              <button
                type="button"
                onClick={onOpenTestHistory}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
              >
                <History className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'मेरा टेस्ट इतिहास पेज खोलें', 'Open Test History Page')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Primary Section Switcher */}
        <div className="mt-4 flex flex-wrap gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] p-1">
          <button
            type="button"
            onClick={() => setActiveSection('online')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold sm:flex-initial sm:text-sm ${
              activeSection === 'online'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>{t(lang, 'ऑनलाइन टेस्ट (6 विषय)', 'Online Tests (6 Subjects)')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('history')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold sm:flex-initial sm:text-sm ${
              activeSection === 'history'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            <History className="h-4 w-4" />
            <span>{t(lang, 'मेरा टेस्ट इतिहास', 'Test History')}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('series')}
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold sm:flex-initial sm:text-sm ${
              activeSection === 'series'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:text-white'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>{t(lang, 'एडमिन टेस्ट सीरीज़', 'Admin Test Series')}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: COMPLETE ONLINE TEST ENGINE SETUP */}
      {activeSection === 'online' && phase === 'setup' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6 lg:col-span-8">
            {/* Step 1: Test Mode Selector */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, '1. टेस्ट प्रकार चुनें', '1. Choose Test Mode')}
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      id: 'subject_wise' as OnlineTestEngineMode,
                      icon: BookOpen,
                      hi: 'विषयवार ऑनलाइन टेस्ट',
                      en: 'Subject-wise Online Test',
                      subHi: 'सभी 6 विषय · 20 / 30 / 50 प्रश्न',
                      subEn: 'All 6 subjects · 20 / 30 / 50 Qs',
                    },
                    {
                      id: 'chapter_wise' as OnlineTestEngineMode,
                      icon: Layers,
                      hi: 'अध्यायवार MCQ टेस्ट',
                      en: 'Chapter-wise MCQ Test',
                      subHi: 'किसी भी अध्याय के चुने हुए प्रश्न',
                      subEn: 'Pick any chapter of 6 subjects',
                    },
                    {
                      id: 'full_syllabus' as OnlineTestEngineMode,
                      icon: Target,
                      hi: 'फुल सिलेबस मॉक टेस्ट',
                      en: 'Full Syllabus Mock Test',
                      subHi: 'सभी 6 विषयों के संयुक्त प्रश्न',
                      subEn: 'Balanced mix of all 6 subjects',
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMode(item.id);
                        setError('');
                        if (item.id !== 'chapter_wise' && questionCount === 'chapter_only') {
                          setQuestionCount(20);
                        }
                      }}
                      className={`flex min-h-[76px] flex-col items-start justify-center rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                          : 'border-[#1E3766] bg-[#071124] text-[#D9D6CA] hover:border-[#D9A93E]/45'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
                        <Icon className="h-4 w-4 text-[#E8BE59]" />
                        <span>{t(lang, item.hi, item.en)}</span>
                      </div>
                      <span className="mt-1 text-[11px] text-[#959BB0]">
                        {t(lang, item.subHi, item.subEn)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: 6 Subjects Grid (for Subject-wise & Chapter-wise) */}
            {mode !== 'full_syllabus' ? (
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#E8BE59]">
                  {t(lang, '2. विषय चुनें (सभी 6 आधिकारिक UP बोर्ड विषय)', '2. Select Subject (All 6 Official UP Board Subjects)')}
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {subjects.map((sub) => {
                    const active = subjectId === sub.id;
                    const info = overviewMap[sub.id];
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setSubjectId(sub.id);
                          setError('');
                        }}
                        className={`flex min-h-[74px] flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                            : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/45'
                        }`}
                      >
                        <span className="text-xs font-bold sm:text-sm">
                          {t(lang, sub.name_hi, sub.name_en)}
                        </span>
                        <span className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
                          {info
                            ? t(
                                lang,
                                `${info.available_mcqs} MCQ · ${info.chapter_count} अध्याय`,
                                `${info.available_mcqs} MCQs · ${info.chapter_count} Ch.`
                              )
                            : t(lang, sub.name_en, sub.name_hi)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Chapter Dropdown in Chapter-wise Mode */}
                {mode === 'chapter_wise' && (
                  <label className="block space-y-1.5 pt-1">
                    <span className="text-xs font-semibold text-[#C7C4B8]">
                      {t(lang, 'अध्याय चुनें (Chapter Selection)', 'Select Chapter')}
                    </span>
                    <select
                      value={chapterId ?? ''}
                      disabled={chaptersLoading || chapters.length === 0}
                      onChange={(e) => setChapterId(e.target.value ? Number(e.target.value) : null)}
                      className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-60"
                    >
                      {chaptersLoading ? (
                        <option value="">{t(lang, 'अध्याय लोड हो रहे हैं...', 'Loading chapters...')}</option>
                      ) : (
                        chapters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.chapter_number}. {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
                          </option>
                        ))
                      )}
                    </select>
                  </label>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                <p className="font-semibold text-[#F4F1E8]">
                  {t(lang, 'संपूर्ण 6-विषय बोर्ड मॉक टेस्ट', 'Complete 6-Subject Board Mock Test')}
                </p>
                <p className="mt-1">
                  {t(
                    lang,
                    `इस टेस्ट में हिन्दी, अंग्रेजी, गणित, विज्ञान, सामाजिक विज्ञान और चित्रकला के कुल ${totalAvailableAll || 570}+ प्रामाणिक MCQs में से संतुलित प्रश्न चुने जाते हैं।`,
                    `Pulls a balanced mix of real curriculum MCQs from all 6 UP Board subjects (${totalAvailableAll || 570}+ available questions).`
                  )}
                </p>
              </div>
            )}

            {/* Step 3: 20, 30, and 50 Question Count Options */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#E8BE59]">
                  {t(lang, '3. प्रश्नों की संख्या चुनें (20 / 30 / 50 प्रश्न)', '3. Select Question Count (20 / 30 / 50 Questions)')}
                </p>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/35 bg-[#071124] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#F6DC8C]">
                  <Clock className="h-3 w-3 text-[#E8BE59]" />
                  <span>{t(lang, '30 मिनट टाइमर', '30-Min Timer')}</span>
                </span>
              </div>

              <div
                className={`grid gap-2.5 ${
                  mode === 'chapter_wise' ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                }`}
              >
                {([20, 30, 50] as const).map((cnt) => {
                  const active = questionCount === cnt;
                  return (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setQuestionCount(cnt)}
                      className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-colors ${
                        active
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/55'
                      }`}
                    >
                      <span className="font-mono-tabular text-lg font-extrabold">{cnt}</span>
                      <span
                        className={`text-[11px] font-semibold ${
                          active ? 'text-[#071124]/80' : 'text-[#959BB0]'
                        }`}
                      >
                        {t(lang, 'प्रश्न · 30 मिनट', 'Qs · 30 Min')}
                      </span>
                    </button>
                  );
                })}

                {mode === 'chapter_wise' && (
                  <button
                    type="button"
                    onClick={() => setQuestionCount('chapter_only')}
                    className={`flex min-h-[64px] flex-col items-center justify-center rounded-xl border px-3 py-2.5 text-center transition-colors ${
                      questionCount === 'chapter_only'
                        ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                        : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/55'
                    }`}
                  >
                    <span className="text-xs font-extrabold">
                      {t(lang, 'केवल अध्याय', 'Chapter Only')}
                    </span>
                    <span
                      className={`mt-0.5 text-[10px] font-semibold ${
                        questionCount === 'chapter_only' ? 'text-[#071124]/80' : 'text-[#959BB0]'
                      }`}
                    >
                      {t(lang, 'उपलब्ध MCQs', 'Chapter MCQs')}
                    </span>
                  </button>
                )}
              </div>

              {mode === 'chapter_wise' && questionCount !== 'chapter_only' && (
                <p className="text-[11px] leading-5 text-[#959BB0]">
                  {t(
                    lang,
                    `अध्यायवार ${questionCount}-प्रश्न टेस्ट में पहले आपके चुने हुए अध्याय के सभी प्रश्न आएँगे, और शेष प्रश्न उसी विषय के अन्य अध्यायों से जोड़े जाएँगे ताकि पूरे ${questionCount} प्रश्नों का अभ्यास हो सके।`,
                    `A ${questionCount}-question Chapter-wise test puts all MCQs of your selected chapter first, then fills remaining slots from the same subject so you get a full ${questionCount}-question timed test.`
                  )}
                </p>
              )}
            </div>

            {/* Step 4: Difficulty Level Selector (All / Easy / Medium / Hard) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#E8BE59]">
                  {t(
                    lang,
                    '4. कठिनाई स्तर चुनें (Easy / Medium / Hard)',
                    '4. Select Difficulty Level (Easy / Medium / Hard)'
                  )}
                </p>
                <span className="text-[11px] text-[#959BB0]">
                  {t(lang, 'आसान से कठिन अभ्यास', 'Practice by level')}
                </span>
              </div>

              {(() => {
                const counts =
                  mode === 'full_syllabus'
                    ? difficultyTotals
                    : selectedSubjectInfo?.difficulty_counts || difficultyTotals;
                const allCount = counts.easy + counts.medium + counts.hard;
                const options: {
                  id: DifficultyFilter;
                  hi: string;
                  en: string;
                  count: number;
                  activeCls: string;
                }[] = [
                  {
                    id: 'all',
                    hi: 'मिश्रित (All)',
                    en: 'All / Mixed',
                    count: allCount,
                    activeCls: 'border-[#D9A93E] bg-[#D9A93E]/20 text-[#F6DC8C]',
                  },
                  {
                    id: 'easy',
                    hi: 'आसान (Easy)',
                    en: 'Easy',
                    count: counts.easy,
                    activeCls: 'border-emerald-400 bg-emerald-950/60 text-emerald-200',
                  },
                  {
                    id: 'medium',
                    hi: 'मध्यम (Medium)',
                    en: 'Medium',
                    count: counts.medium,
                    activeCls: 'border-amber-400 bg-amber-950/55 text-amber-200',
                  },
                  {
                    id: 'hard',
                    hi: 'कठिन (Hard)',
                    en: 'Hard',
                    count: counts.hard,
                    activeCls: 'border-rose-400 bg-rose-950/55 text-rose-200',
                  },
                ];
                return (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {options.map((opt) => {
                      const active = difficulty === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setDifficulty(opt.id);
                            setError('');
                          }}
                          className={`flex min-h-[58px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-center transition-colors ${
                            active
                              ? opt.activeCls
                              : 'border-[#1E3766] bg-[#071124] text-[#D9D6CA] hover:border-[#D9A93E]/45'
                          }`}
                        >
                          <span className="text-xs font-bold">{t(lang, opt.hi, opt.en)}</span>
                          <span className="mt-0.5 font-mono-tabular text-[11px] opacity-80">
                            {opt.count} {t(lang, 'MCQ', 'MCQs')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {(() => {
              const isUnlocked = Boolean(
                user && (user.role === 'admin' || user.subscription_status === 'active')
              );
              return (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    if (!user) {
                      onOpenAuth();
                    } else if (!isUnlocked) {
                      onOpenSubscription();
                    } else {
                      void launchOnlineTest();
                    }
                  }}
                  className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold disabled:opacity-60 sm:w-auto ${
                    isUnlocked
                      ? 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                      : 'border border-[#D9A93E]/60 bg-[#071124] text-[#F6DC8C] hover:bg-[#14284C]'
                  }`}
                >
                  {isUnlocked ? <Play className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                  <span>
                    {loading
                      ? t(lang, 'टेस्ट तैयार हो रहा है...', 'Preparing Online Test...')
                      : !user
                        ? t(lang, 'लॉगिन कर अनलॉक करें', 'Login to Unlock')
                        : !isUnlocked
                          ? t(lang, 'Buy Now ₹49 · मॉक टेस्ट अनलॉक करें', 'Buy Now ₹49 · Unlock Mock Test')
                          : t(
                              lang,
                              `ऑनलाइन टेस्ट शुरू करें (${questionCount === 'chapter_only' ? 'अध्याय MCQs' : `${questionCount} प्रश्न`} · 30 मिनट)`,
                              `Start Online Test (${questionCount === 'chapter_only' ? 'Chapter MCQs' : `${questionCount} Qs`} · 30 Min)`
                            )}
                  </span>
                </button>
              );
            })()}
          </div>

          {/* Right Info / Exam Rules Panel */}
          <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 lg:col-span-4">
            <div className="flex items-center gap-2.5">
              <ClipboardCheck className="h-6 w-6 text-[#E8BE59]" />
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'ऑनलाइन परीक्षा नियम', 'Online Test Guidelines')}
              </h2>
            </div>

            <ul className="space-y-2.5 text-xs leading-6 text-[#C7C4B8]">
              <li>
                •{' '}
                {t(
                  lang,
                  'प्रत्येक प्रश्न में 4 विकल्प (A, B, C, D) और 1 अंक निर्धारित है।',
                  'Every question has 4 options (A, B, C, D) worth 1 mark each.'
                )}
              </li>
              <li>
                •{' '}
                {t(
                  lang,
                  'कुल समय सीमा 30 मिनट (30:00) है — समय समाप्त होने पर टेस्ट स्वतः सबमिट हो जाता है।',
                  'Fixed 30-minute (30:00) live countdown timer with automatic submission at 00:00.'
                )}
              </li>
              <li>
                •{' '}
                {t(
                  lang,
                  'सही उत्तर और विस्तृत व्याख्या केवल टेस्ट सबमिट करने के बाद ही दिखाई जाती है।',
                  'Correct answers and explanations are revealed strictly after test submission.'
                )}
              </li>
              <li>
                •{' '}
                {t(
                  lang,
                  'सबमिट करते ही अंक, प्रतिशत, सही-गलत विश्लेषण और पुनः टेस्ट का विकल्प मिलता है।',
                  'Instant marks, percentage, performance report, and one-click Retake Test.'
                )}
              </li>
              <li>
                •{' '}
                {t(
                  lang,
                  'लॉगिन छात्रों का हर टेस्ट परिणाम Firebase में सुरक्षित रूप से सहेजा जाता है।',
                  'Signed-in students have every test result automatically saved in Firebase.'
                )}
              </li>
            </ul>

            {selectedSubjectInfo && mode !== 'full_syllabus' && (
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs">
                <p className="font-semibold text-[#E8BE59]">{subjectLabel(subjectId)}</p>
                <p className="mt-1 text-[#C7C4B8]">
                  {t(
                    lang,
                    `इस विषय में ${selectedSubjectInfo.available_mcqs} प्रामाणिक 4-विकल्प MCQs (${selectedSubjectInfo.chapter_count} अध्याय) अभ्यास के लिए तैयार हैं।`,
                    `${selectedSubjectInfo.available_mcqs} verified-curriculum 4-option MCQs across ${selectedSubjectInfo.chapter_count} chapters ready for testing.`
                  )}
                </p>
              </div>
            )}

            {!user && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
              >
                {t(lang, 'Firebase में परिणाम सेव करने हेतु लॉगिन करें →', 'Login to Save Results in Firebase →')}
              </button>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EMBEDDED STUDENT TEST HISTORY */}
      {activeSection === 'history' && (
        <TestHistoryView
          lang={lang}
          subjects={subjects}
          user={user}
          embedded
          onRetakeTest={handleRetakeFromHistory}
          onStartFirstTest={() => {
            setActiveSection('online');
            setPhase('setup');
          }}
          onOpenAuth={onOpenAuth}
        />
      )}

      {/* TAB 3: PRESERVED ADMIN-CREATED ONLINE TEST SERIES */}
      {activeSection === 'series' && (
        <OnlineTestSeriesSection
          lang={lang}
          subjects={subjects}
          user={user}
          onTestCompleted={onTestCompleted}
          onOpenAuth={onOpenAuth}
          onOpenSubscription={onOpenSubscription}
          onOpenAdmin={onOpenAdmin}
        />
      )}
    </div>
  );
}
