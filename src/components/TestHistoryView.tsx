import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock,
  CloudCheck,
  Eye,
  HelpCircle,
  History,
  LogIn,
  Play,
  RefreshCw,
  RotateCcw,
  Target,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DifficultyFilter,
  DifficultyLevel,
  Language,
  OnlineTestEngineMode,
  OnlineTestEngineReviewItem,
  ResultDifficultyLevel,
  StudentTestHistoryItem,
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
  loadStudentTestHistoryFromFirestore,
} from '../lib/firestoreSync.ts';

export interface RetakeTestConfig {
  mode: OnlineTestEngineMode;
  subjectId: SubjectId;
  chapterId: number | null;
  questionCount: 20 | 30 | 50 | 'chapter_only';
  difficulty?: DifficultyFilter;
}

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  embedded?: boolean;
  onRetakeTest: (config: RetakeTestConfig) => void;
  onStartFirstTest: () => void;
  onOpenAuth: () => void;
  onBackToTests?: () => void;
}

interface HistoryApiResponse {
  history: StudentTestHistoryItem[];
}

interface HistoryDetailResponse {
  item: {
    id: number;
    source: 'engine' | 'series';
    test_title: string;
    subject: SubjectId | 'all';
    chapter_id: number | null;
    difficulty?: ResultDifficultyLevel;
    total_questions: number;
    total_marks: number;
    obtained_marks: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    percentage: number;
    duration_seconds: number;
    created_at: string;
  };
  review: OnlineTestEngineReviewItem[];
}

function getHistoryDifficultyBadge(
  difficulty: ResultDifficultyLevel | undefined,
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

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function formatDate(iso: string, lang: Language): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function getGradeBadge(percentage: number, lang: Language): { label: string; cls: string } {
  if (percentage >= 90) {
    return {
      label: t(lang, 'टॉपर ग्रेड (A+)', 'Topper (A+)'),
      cls: 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200',
    };
  }
  if (percentage >= 75) {
    return {
      label: t(lang, 'विशेष योग्यता (Distinction)', 'Distinction (A)'),
      cls: 'border-[#D9A93E]/60 bg-[#D9A93E]/15 text-[#F6DC8C]',
    };
  }
  if (percentage >= 60) {
    return {
      label: t(lang, 'प्रथम श्रेणी (1st Div)', 'First Division'),
      cls: 'border-sky-400/50 bg-sky-950/50 text-sky-200',
    };
  }
  if (percentage >= 33) {
    return {
      label: t(lang, 'उत्तीर्ण (Pass)', 'Pass'),
      cls: 'border-amber-400/50 bg-amber-950/40 text-amber-200',
    };
  }
  return {
    label: t(lang, 'पुनरावृत्ति आवश्यक', 'Needs Revision'),
    cls: 'border-rose-400/50 bg-rose-950/40 text-rose-200',
  };
}

function mergeHistoryLists(
  backendItems: StudentTestHistoryItem[],
  firestoreItems: StudentTestHistoryItem[]
): StudentTestHistoryItem[] {
  const merged = backendItems.map((item) => ({ ...item }));

  for (const fsItem of firestoreItems) {
    const fsTime = new Date(fsItem.created_at).getTime();
    const matched = merged.find((b) => {
      if (b.subject !== fsItem.subject) return false;
      if (b.total_questions !== fsItem.total_questions) return false;
      if (b.correct_count !== fsItem.correct_count) return false;
      const bTime = new Date(b.created_at).getTime();
      if (!Number.isNaN(fsTime) && !Number.isNaN(bTime)) {
        return Math.abs(fsTime - bTime) <= 180_000; // within 3 minutes
      }
      return b.test_title === fsItem.test_title;
    });

    if (matched) {
      matched.synced_firebase = true;
      if (!matched.firestore_doc_id && fsItem.firestore_doc_id) {
        matched.firestore_doc_id = fsItem.firestore_doc_id;
      }
    } else {
      merged.push(fsItem);
    }
  }

  merged.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return merged;
}

function buildRetakeConfig(item: StudentTestHistoryItem): RetakeTestConfig {
  const validSubject: SubjectId =
    item.subject !== 'all' && SUBJECT_MAP[item.subject] ? item.subject : 'science';

  let mode: OnlineTestEngineMode = 'subject_wise';
  if (item.category === 'full_syllabus' || item.subject === 'all') {
    mode = 'full_syllabus';
  } else if (item.category === 'chapter_wise' && item.chapter_id) {
    mode = 'chapter_wise';
  } else {
    mode = 'subject_wise';
  }

  let questionCount: 20 | 30 | 50 | 'chapter_only' = 20;
  if (item.total_questions >= 45) {
    questionCount = 50;
  } else if (item.total_questions >= 25) {
    questionCount = 30;
  } else if (item.total_questions >= 18) {
    questionCount = 20;
  } else if (mode === 'chapter_wise') {
    questionCount = 'chapter_only';
  }

  const retakeDifficulty: DifficultyFilter =
    item.difficulty === 'easy' || item.difficulty === 'medium' || item.difficulty === 'hard'
      ? item.difficulty
      : 'all';

  return {
    mode,
    subjectId: validSubject,
    chapterId: mode === 'chapter_wise' ? item.chapter_id : null,
    questionCount,
    difficulty: retakeDifficulty,
  };
}

export function TestHistoryView({
  lang,
  subjects = SUBJECTS,
  user,
  embedded = false,
  onRetakeTest,
  onStartFirstTest,
  onOpenAuth,
  onBackToTests,
}: Props) {
  const [history, setHistory] = useState<StudentTestHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [firebaseSyncedCount, setFirebaseSyncedCount] = useState(0);
  const [error, setError] = useState('');

  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'subject_wise' | 'chapter_wise' | 'full_syllabus' | 'series'
  >('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | DifficultyLevel | 'mixed'>('all');

  const [detailLoading, setDetailLoading] = useState(false);
  const [detailData, setDetailData] = useState<HistoryDetailResponse | null>(null);
  const [detailFilter, setDetailFilter] = useState<'all' | 'correct' | 'wrong' | 'unattempted'>('all');

  const subjectLabel = (id: SubjectId | 'all') => {
    if (id === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
    const found = subjects.find((s) => s.id === id) || SUBJECT_MAP[id];
    return found ? t(lang, found.name_hi, found.name_en) : id;
  };

  const categoryLabel = (cat: StudentTestHistoryItem['category'], source: StudentTestHistoryItem['source']) => {
    if (source === 'series') return t(lang, 'टेस्ट सीरीज़', 'Test Series');
    switch (cat) {
      case 'chapter_wise':
        return t(lang, 'अध्यायवार MCQ टेस्ट', 'Chapter-wise MCQ');
      case 'full_syllabus':
        return t(lang, 'फुल सिलेबस टेस्ट', 'Full Syllabus');
      case 'model_paper':
        return t(lang, 'मॉडल पेपर', 'Model Paper');
      case 'previous_year_practice':
        return t(lang, 'PYQ प्रैक्टिस', 'PYQ Practice');
      case 'important_questions':
        return t(lang, 'महत्वपूर्ण प्रश्न', 'Important Questions');
      case 'subject_wise':
      default:
        return t(lang, 'विषयवार ऑनलाइन टेस्ट', 'Subject-wise Test');
    }
  };

  const loadHistory = useCallback(async () => {
    if (!user || user.role === 'admin') {
      setHistory([]);
      setFirebaseSyncedCount(0);
      return;
    }
    setLoading(true);
    setError('');

    try {
      const [backendRes, firestoreRes] = await Promise.allSettled([
        apiRequest<HistoryApiResponse>('/api/online-test-engine/history'),
        isFirebaseStudentReady(auth.currentUser) && auth.currentUser
          ? loadStudentTestHistoryFromFirestore(auth.currentUser.uid)
          : Promise.resolve([] as StudentTestHistoryItem[]),
      ]);

      const backendList =
        backendRes.status === 'fulfilled' && Array.isArray(backendRes.value.history)
          ? backendRes.value.history
          : [];
      const firestoreList =
        firestoreRes.status === 'fulfilled' && Array.isArray(firestoreRes.value)
          ? firestoreRes.value
          : [];

      if (backendRes.status === 'rejected' && firestoreRes.status === 'rejected') {
        setError(
          t(
            lang,
            'टेस्ट इतिहास लोड करने में समस्या आई। कृपया पुनः प्रयास करें।',
            'Unable to load test history right now. Please try again.'
          )
        );
      }

      const merged = mergeHistoryLists(backendList, firestoreList);
      setHistory(merged);
      setFirebaseSyncedCount(merged.filter((item) => item.synced_firebase).length);
    } finally {
      setLoading(false);
    }
  }, [user, lang]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const openDetailedReport = async (item: StudentTestHistoryItem) => {
    if (!item.has_review || !item.record_id || (item.source !== 'engine' && item.source !== 'series')) {
      return;
    }
    setDetailLoading(true);
    setDetailFilter('all');
    try {
      const res = await apiRequest<HistoryDetailResponse>(
        `/api/online-test-engine/history/${item.source}/${item.record_id}`
      );
      setDetailData(res);
    } catch (err: any) {
      setError(
        err?.message ||
          t(lang, 'विस्तृत रिपोर्ट लोड नहीं हो सकी।', 'Could not load detailed review report.')
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (categoryFilter === 'series' && item.source !== 'series') return false;
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'series' &&
        item.category !== categoryFilter
      ) {
        return false;
      }
      if (difficultyFilter !== 'all') {
        const itemDiff = item.difficulty || 'mixed';
        if (itemDiff !== difficultyFilter) return false;
      }
      return true;
    });
  }, [history, subjectFilter, categoryFilter, difficultyFilter]);

  const stats = useMemo(() => {
    const totalTests = history.length;
    if (totalTests === 0) {
      return {
        totalTests: 0,
        avgPercentage: 0,
        bestPercentage: 0,
        totalCorrect: 0,
        totalWrong: 0,
        totalUnattempted: 0,
        accuracyPercent: 0,
      };
    }
    const pctSum = history.reduce((acc, item) => acc + Number(item.percentage || 0), 0);
    const bestPercentage = Math.max(...history.map((item) => Number(item.percentage || 0)));
    const totalCorrect = history.reduce((acc, item) => acc + Number(item.correct_count || 0), 0);
    const totalWrong = history.reduce((acc, item) => acc + Number(item.wrong_count || 0), 0);
    const totalUnattempted = history.reduce(
      (acc, item) => acc + Number(item.unattempted_count || 0),
      0
    );
    const attempted = totalCorrect + totalWrong;
    return {
      totalTests,
      avgPercentage: Math.round((pctSum / totalTests) * 10) / 10,
      bestPercentage: Math.round(bestPercentage * 10) / 10,
      totalCorrect,
      totalWrong,
      totalUnattempted,
      accuracyPercent: attempted > 0 ? Math.round((totalCorrect / attempted) * 100) : 0,
    };
  }, [history]);

  const subjectPerformance = useMemo(() => {
    return subjects.map((sub) => {
      const subItems = history.filter((h) => h.subject === sub.id);
      const count = subItems.length;
      const avg =
        count > 0
          ? Math.round((subItems.reduce((a, b) => a + b.percentage, 0) / count) * 10) / 10
          : 0;
      const best = count > 0 ? Math.max(...subItems.map((b) => b.percentage)) : 0;
      return {
        subject: sub,
        count,
        avg,
        best,
      };
    });
  }, [subjects, history]);

  const filteredDetailReview = useMemo(() => {
    if (!detailData) return [];
    if (detailFilter === 'all') return detailData.review;
    return detailData.review.filter((r) => r.status === detailFilter);
  }, [detailData, detailFilter]);

  if (!user) {
    return (
      <div className="space-y-6 pb-8">
        {!embedded && onBackToTests && (
          <button
            type="button"
            onClick={onBackToTests}
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-[#E8BE59] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t(lang, 'ऑनलाइन टेस्ट पेज पर वापस जाएँ', 'Back to Online Tests')}</span>
          </button>
        )}
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
          <History className="mx-auto h-11 w-11 text-[#E8BE59]" />
          <h2 className="mt-3 text-xl font-bold text-[#F4F1E8]">
            {t(lang, 'छात्र टेस्ट इतिहास देखने के लिए लॉगिन करें', 'Sign In to View Your Test History')}
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-[#C7C4B8]">
            {t(
              lang,
              'आपका हर ऑनलाइन टेस्ट स्कोर, सही-गलत उत्तर विश्लेषण और विषयवार प्रगति रिपोर्ट आपके Firebase छात्र खाते में सुरक्षित रहती है। कोई भी डेमो या नकली परिणाम नहीं दिखाया जाता।',
              'Every completed online test score, accuracy report, and subject breakdown is stored securely in your Firebase student account. No demo results are displayed.'
            )}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <LogIn className="h-4 w-4" />
              <span>{t(lang, 'छात्र लॉगिन / साइनअप करें', 'Student Login / Sign Up')}</span>
            </button>
            <button
              type="button"
              onClick={onStartFirstTest}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-5 py-2.5 text-sm font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
            >
              <Play className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'ऑनलाइन टेस्ट दें', 'Take Online Test')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      {!embedded && (
        <div className="flex flex-col gap-3 border-b border-[#1E3766] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {onBackToTests && (
              <button
                type="button"
                onClick={onBackToTests}
                className="mb-2 inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-[#E8BE59] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{t(lang, 'ऑनलाइन टेस्ट सेंटर', 'Online Test Center')}</span>
              </button>
            )}
            <p className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, 'Firebase क्लाउड सिंक · छात्र प्रदर्शन रिकॉर्ड', 'Firebase Cloud Sync · Student Performance Record')}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {t(lang, 'मेरा टेस्ट इतिहास एवं प्रदर्शन रिपोर्ट', 'My Test History & Performance Report')}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadHistory()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t(lang, 'रिफ्रेश करें', 'Refresh')}</span>
            </button>
            <button
              type="button"
              onClick={onStartFirstTest}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{t(lang, 'नया ऑनलाइन टेस्ट दें', 'Start New Test')}</span>
            </button>
          </div>
        </div>
      )}

      {embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
          <div>
            <p className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, 'आपका वास्तविक टेस्ट रिकॉर्ड (Firebase Cloud + सर्वर)', 'Your Real Test Records (Firebase Cloud + Server)')}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'मेरा टेस्ट इतिहास एवं प्रगति रिपोर्ट', 'Student Test History & Progress')}
            </h2>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadHistory()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रिफ्रेश करें', 'Refresh')}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Overall KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <ClipboardList className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'कुल दिए गए टेस्ट', 'Tests Taken')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
            {stats.totalTests}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <BarChart3 className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'औसत प्रतिशत', 'Average Score')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
            {stats.avgPercentage}%
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-500/35 bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <Trophy className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'सर्वश्रेष्ठ स्कोर', 'Best Score')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
            {stats.bestPercentage}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <Target className="h-3.5 w-3.5 text-sky-300" />
            <span>{t(lang, 'सटीकता (Accuracy)', 'Accuracy')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-sky-300">
            {stats.accuracyPercent}%
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'सही / गलत', 'Correct / Wrong')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-lg font-bold text-[#F4F1E8]">
            <span className="text-emerald-300">{stats.totalCorrect}</span>
            <span className="mx-1 text-[#959BB0]">/</span>
            <span className="text-rose-300">{stats.totalWrong}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[#959BB0]">
            <CloudCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'Firebase में सहेजे', 'Saved in Firebase')}</span>
          </div>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
            {firebaseSyncedCount}
          </p>
        </div>
      </div>

      {/* Subject-wise Performance Bars (6 Subjects) */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#F4F1E8]">
              {t(lang, 'विषयवार प्रदर्शन विश्लेषण (सभी 6 विषय)', 'Subject-wise Performance Breakdown (All 6 Subjects)')}
            </h3>
            <span className="text-[11px] text-[#959BB0]">
              {t(lang, 'औसत स्कोर %', 'Avg Score %')}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjectPerformance.map(({ subject, count, avg, best }) => (
              <div
                key={subject.id}
                className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F4F1E8]">
                    {t(lang, subject.name_hi, subject.name_en)}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#E8BE59]">
                    {count > 0 ? `${avg}%` : '—'}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#132445]">
                  <div
                    className="h-full rounded-full bg-[#D9A93E] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(0, avg))}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#959BB0]">
                  <span>
                    {count} {t(lang, 'टेस्ट', count === 1 ? 'Test' : 'Tests')}
                  </span>
                  <span>
                    {t(lang, 'सर्वश्रेष्ठ:', 'Best:')} {count > 0 ? `${best}%` : '—'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      {history.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                subjectFilter === 'all'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({history.length})
            </button>
            {subjects.map((sub) => {
              const count = history.filter((h) => h.subject === sub.id).length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSubjectFilter(sub.id)}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                    subjectFilter === sub.id
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, sub.name_hi, sub.name_en)} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', hi: 'सभी प्रकार', en: 'All Types' },
                { id: 'subject_wise', hi: 'विषयवार टेस्ट', en: 'Subject-wise' },
                { id: 'chapter_wise', hi: 'अध्यायवार MCQ', en: 'Chapter-wise' },
                { id: 'full_syllabus', hi: 'फुल सिलेबस', en: 'Full Syllabus' },
                { id: 'series', hi: 'एडमिन टेस्ट सीरीज़', en: 'Test Series' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold ${
                  categoryFilter === tab.id
                    ? 'border border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#959BB0] hover:text-white'
                }`}
              >
                {t(lang, tab.hi, tab.en)}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#1E3766]/70 pt-2.5">
            <span className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'कठिनाई स्तर:', 'Difficulty:')}
            </span>
            {(
              [
                { id: 'all', hi: 'सभी स्तर', en: 'All Levels' },
                { id: 'easy', hi: 'आसान (Easy)', en: 'Easy' },
                { id: 'medium', hi: 'मध्यम (Medium)', en: 'Medium' },
                { id: 'hard', hi: 'कठिन (Hard)', en: 'Hard' },
                { id: 'mixed', hi: 'मिश्रित (Mixed)', en: 'Mixed' },
              ] as const
            ).map((lvl) => (
              <button
                key={lvl.id}
                type="button"
                onClick={() => setDifficultyFilter(lvl.id)}
                className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-semibold ${
                  difficultyFilter === lvl.id
                    ? 'border border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#959BB0] hover:text-white'
                }`}
              >
                {t(lang, lvl.hi, lvl.en)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* History List */}
      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'आपका टेस्ट इतिहास लोड हो रहा है...', 'Loading your test history...')}
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
          <Award className="mx-auto h-11 w-11 text-[#E8BE59]" />
          <h3 className="mt-3 text-lg font-bold text-[#F4F1E8]">
            {t(lang, 'अभी तक कोई ऑनलाइन टेस्ट पूरा नहीं किया गया है', 'No Completed Online Tests Yet')}
          </h3>
          <p className="mx-auto mt-2 max-w-md text-xs leading-6 text-[#C7C4B8]">
            {t(
              lang,
              'जैसे ही आप कोई 20, 30 या 50 प्रश्नों का ऑनलाइन टेस्ट सबमिट करेंगे, उसका पूरा परिणाम, प्रतिशत और विस्तृत समीक्षा यहाँ और Firebase में सुरक्षित हो जाएगी।',
              'Once you submit your first 20, 30, or 50-question online test, your score, percentage, and full review report will be saved here and in Firebase.'
            )}
          </p>
          <button
            type="button"
            onClick={onStartFirstTest}
            className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
          >
            <Play className="h-4 w-4" />
            <span>{t(lang, 'अपना पहला ऑनलाइन टेस्ट शुरू करें', 'Start Your First Online Test')}</span>
          </button>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#C7C4B8]">
          {t(
            lang,
            'इस फ़िल्टर में कोई टेस्ट परिणाम नहीं मिला। कृपया "सभी 6 विषय" या "सभी प्रकार" चुनें।',
            'No test records match this filter. Try selecting "All 6 Subjects" or "All Types".'
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredHistory.map((item) => {
            const grade = getGradeBadge(item.percentage, lang);
            return (
              <div
                key={item.uid_key}
                className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-md bg-[#14284C] px-2.5 py-0.5 font-semibold text-[#F6DC8C]">
                        {categoryLabel(item.category, item.source)}
                      </span>
                      <span className="font-semibold text-[#E8BE59]">
                        {subjectLabel(item.subject)}
                      </span>
                      {item.difficulty && (
                        <span
                          className={`rounded-md border px-2 py-0.5 font-semibold ${
                            getHistoryDifficultyBadge(item.difficulty, lang).cls
                          }`}
                        >
                          {getHistoryDifficultyBadge(item.difficulty, lang).label}
                        </span>
                      )}
                      <span className={`rounded-md border px-2 py-0.5 font-semibold ${grade.cls}`}>
                        {grade.label}
                      </span>
                      {item.synced_firebase && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/35 px-2 py-0.5 font-semibold text-emerald-300">
                          <CloudCheck className="h-3 w-3" />
                          <span>Firebase</span>
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-[#F4F1E8]">{item.test_title}</h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#959BB0]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        <span>{formatDate(item.created_at, lang)}</span>
                      </span>
                      <span>
                        {t(lang, 'समय:', 'Time:')} {formatDuration(item.duration_seconds)}
                      </span>
                      <span>
                        {item.total_questions} {t(lang, 'प्रश्न', 'Questions')}
                      </span>
                    </div>
                  </div>

                  {/* Metrics + Actions */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center lg:shrink-0">
                    <div className="grid grid-cols-4 gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-center sm:min-w-[270px]">
                      <div>
                        <p className="font-mono-tabular text-sm font-bold text-[#E8BE59]">
                          {item.obtained_marks}/{item.total_marks}
                        </p>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'अंक', 'Marks')}</p>
                      </div>
                      <div className="border-l border-[#1E3766]">
                        <p className="font-mono-tabular text-sm font-bold text-[#F4F1E8]">
                          {item.percentage}%
                        </p>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'प्रतिशत', 'Score')}</p>
                      </div>
                      <div className="border-l border-[#1E3766]">
                        <p className="font-mono-tabular text-sm font-bold text-emerald-300">
                          {item.correct_count}
                        </p>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'सही', 'Right')}</p>
                      </div>
                      <div className="border-l border-[#1E3766]">
                        <p className="font-mono-tabular text-sm font-bold text-rose-300">
                          {item.wrong_count}
                        </p>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'गलत', 'Wrong')}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.has_review && item.record_id && (
                        <button
                          type="button"
                          disabled={detailLoading}
                          onClick={() => void openDetailedReport(item)}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60 sm:flex-initial"
                        >
                          <Eye className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>{t(lang, 'रिपोर्ट देखें', 'View Report')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRetakeTest(buildRetakeConfig(item))}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] sm:flex-initial"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t(lang, 'पुनः टेस्ट दें', 'Retake Test')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Answer Key Modal */}
      {detailData && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/40 bg-[#071124]">
            <div className="flex items-start justify-between gap-3 border-b border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#E8BE59]">
                  <span>
                    {subjectLabel(detailData.item.subject)} · {formatDate(detailData.item.created_at, lang)}
                  </span>
                  {detailData.item.difficulty && (
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                        getHistoryDifficultyBadge(detailData.item.difficulty, lang).cls
                      }`}
                    >
                      {getHistoryDifficultyBadge(detailData.item.difficulty, lang).label}
                    </span>
                  )}
                </div>
                <h3 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
                  {detailData.item.test_title}
                </h3>
                <p className="mt-1 font-mono-tabular text-xs text-[#C7C4B8]">
                  {t(lang, 'अंक:', 'Marks:')} {detailData.item.obtained_marks}/{detailData.item.total_marks} ({detailData.item.percentage}%) ·{' '}
                  <span className="text-emerald-300">
                    {t(lang, 'सही:', 'Correct:')} {detailData.item.correct_count}
                  </span>{' '}
                  ·{' '}
                  <span className="text-rose-300">
                    {t(lang, 'गलत:', 'Wrong:')} {detailData.item.wrong_count}
                  </span>{' '}
                  · {t(lang, 'अनुत्तरित:', 'Skipped:')} {detailData.item.unattempted_count}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailData(null)}
                aria-label={t(lang, 'बंद करें', 'Close')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-[#1E3766] bg-[#0B1830]/60 px-4 py-3 sm:px-5">
              {(
                [
                  { id: 'all', hi: `सभी (${detailData.review.length})`, en: `All (${detailData.review.length})` },
                  { id: 'correct', hi: `सही (${detailData.item.correct_count})`, en: `Correct (${detailData.item.correct_count})` },
                  { id: 'wrong', hi: `गलत (${detailData.item.wrong_count})`, en: `Wrong (${detailData.item.wrong_count})` },
                  { id: 'unattempted', hi: `अनुत्तरित (${detailData.item.unattempted_count})`, en: `Unattempted (${detailData.item.unattempted_count})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDetailFilter(tab.id)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold ${
                    detailFilter === tab.id
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                  }`}
                >
                  {t(lang, tab.hi, tab.en)}
                </button>
              ))}
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              {filteredDetailReview.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#959BB0]">
                  {t(lang, 'इस श्रेणी में कोई प्रश्न नहीं है।', 'No questions in this category.')}
                </p>
              ) : (
                filteredDetailReview.map((rev, idx) => {
                  const keys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
                  const revLang = getSubjectContentLang(rev.subject_id, lang);
                  const opts = revLang === 'hi' ? rev.options_hi : rev.options_en;
                  return (
                    <div
                      key={`${rev.id}-${idx}`}
                      className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tabular font-bold text-[#E8BE59]">
                            Q{rev.order || idx + 1} · {subjectLabel(rev.subject_id)}
                          </span>
                          {rev.difficulty && (
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                getHistoryDifficultyBadge(rev.difficulty, lang).cls
                              }`}
                            >
                              {getHistoryDifficultyBadge(rev.difficulty, lang).label}
                            </span>
                          )}
                        </div>
                        {rev.status === 'correct' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" /> {t(lang, 'सही उत्तर', 'Correct')}
                          </span>
                        )}
                        {rev.status === 'wrong' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                            <XCircle className="h-4 w-4" /> {t(lang, 'गलत उत्तर', 'Incorrect')}
                          </span>
                        )}
                        {rev.status === 'unattempted' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#C7C4B8]">
                            <HelpCircle className="h-4 w-4" /> {t(lang, 'अनुत्तरित', 'Unattempted')}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 whitespace-pre-line text-sm font-semibold leading-6 text-[#F4F1E8]">
                        {t(revLang, rev.question_hi, rev.question_en)}
                      </p>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {keys.map((k, optIdx) => {
                          const isCorrect = rev.correct_option === k;
                          const isSelected = rev.selected === k;
                          let cls = 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]';
                          if (isCorrect) {
                            cls = 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200';
                          } else if (isSelected && !isCorrect) {
                            cls = 'border-rose-500/70 bg-rose-950/40 text-rose-200';
                          }
                          return (
                            <div key={k} className={`rounded-lg border px-3 py-2 text-xs ${cls}`}>
                              <strong className="mr-1.5 font-mono-tabular">{k}.</strong>
                              <span>{opts[optIdx] || ''}</span>
                              {isCorrect && (
                                <span className="ml-1.5 text-[10px] font-bold uppercase text-emerald-300">
                                  ({t(lang, 'सही', 'Correct')})
                                </span>
                              )}
                              {isSelected && !isCorrect && (
                                <span className="ml-1.5 text-[10px] font-bold uppercase text-rose-300">
                                  ({t(lang, 'आपका उत्तर', 'Yours')})
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {(() => {
                        const selIdx = keys.indexOf(rev.selected as 'A' | 'B' | 'C' | 'D');
                        const corIdx = keys.indexOf(rev.correct_option as 'A' | 'B' | 'C' | 'D');
                        const selText = selIdx >= 0 ? opts[selIdx] || '' : '';
                        const corText = corIdx >= 0 ? opts[corIdx] || '' : '';
                        const expText =
                          revLang === 'hi'
                            ? rev.explanation_hi || rev.explanation_en
                            : rev.explanation_en || rev.explanation_hi;
                        return (
                          <>
                            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
                              <span
                                className={`rounded-lg border px-2.5 py-1 ${
                                  rev.status === 'correct'
                                    ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200'
                                    : rev.status === 'wrong'
                                      ? 'border-rose-500/60 bg-rose-950/45 text-rose-200'
                                      : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                                }`}
                              >
                                {t(lang, 'आपका उत्तर:', 'Your Answer:')}{' '}
                                {rev.selected
                                  ? selText
                                    ? `${rev.selected}. ${selText}`
                                    : rev.selected
                                  : t(lang, 'छोड़ा गया', 'Skipped')}
                              </span>
                              <span className="rounded-lg border border-emerald-500/60 bg-emerald-950/45 px-2.5 py-1 text-emerald-200">
                                {t(lang, 'सही उत्तर:', 'Correct Answer:')}{' '}
                                {corText ? `${rev.correct_option}. ${corText}` : rev.correct_option}
                              </span>
                            </div>
                            <div className="mt-3 rounded-lg border border-[#1E3766] bg-[#071124] p-3 text-xs leading-6 text-[#D9D6CA]">
                              <strong className="text-[#E8BE59]">
                                {t(lang, 'व्याख्या / समझ:', 'Explanation:')}{' '}
                              </strong>
                              <span>
                                {expText ||
                                  t(
                                    lang,
                                    `सही विकल्प ${rev.correct_option} है।`,
                                    `The correct option is ${rev.correct_option}.`
                                  )}
                              </span>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
