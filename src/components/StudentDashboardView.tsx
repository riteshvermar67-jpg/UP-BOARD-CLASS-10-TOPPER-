import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Bot,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudCheck,
  Crown,
  Eye,
  FileText,
  GraduationCap,
  HelpCircle,
  History,
  Layers,
  LayoutDashboard,
  Library,
  Lock,
  LogOut,
  Megaphone,
  PlayCircle,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  User,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AnnouncementItem,
  Language,
  OnlineTestItem,
  OnlineTestResultRecord,
  ProgressEntry,
  StudentContinueLearningTarget,
  StudentDashboardFullResponse,
  StudentRecentTestItem,
  StudentSubscriptionStatusResponse,
  StudentTestAnalyticsResponse,
  StudyHistoryItem,
  StudyNoteItem,
  SubjectDashboardProgress,
  SubjectId,
  SubjectMeta,
  TestAttempt,
  UserProfile,
} from '../types.ts';
import { onAuthStateChanged } from 'firebase/auth';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { subscribeAnnouncementsFromFirestore } from '../lib/firestoreAdminContent.ts';
import { maskPhoneNumber } from '../lib/privacy.ts';
import { auth } from '../firebase.ts';
import {
  ensureStudentDocInFirestore,
  isFirebaseStudentReady,
  loadStudentDashboardCloudDataFromFirestore,
  loadStudentProfileFromFirestore,
  type FirestoreStudentDashboardCloudData,
  type FirestoreStudentDoc,
} from '../lib/firestoreSync.ts';
import {
  formatBilingualExplanation,
  formatBilingualOption,
  formatBilingualQuestion,
  getOnlineTestCategoryLabel,
} from './OnlineTestSeriesSection.tsx';
import { StudentPerformanceGraphs } from './StudentPerformanceGraphs.tsx';
import { StudentPerformanceAnalyticsView } from './StudentPerformanceAnalyticsView.tsx';
import { StudentStudyPlannerView } from './StudentStudyPlannerView.tsx';
import { AiDoubtSolverView } from './AiDoubtSolverView.tsx';
import { StudentProfileSection, isSafeAvatarUrl } from './StudentProfileSection.tsx';
import { StudentNotificationBell } from './StudentNotificationBell.tsx';
import { TestHistoryView, type RetakeTestConfig } from './TestHistoryView.tsx';
import { ClassSwitchButtons } from './ClassSwitchButtons.tsx';
import { DashboardLibraryCountsCard } from './DashboardLibraryCountsCard.tsx';
import {
  DashboardAdminActionButtons,
  DashboardAdminBottomSection,
  DashboardAdminInlinePanels,
  DashboardAdminTopButtons,
  useDashboardAdminSystem,
} from './DashboardAdminSystem.tsx';

type DashboardTab = 'overview' | 'planner' | 'doubt_solver' | 'performance' | 'test_history' | 'learning' | 'graphs' | 'profile';
type LearningSubTab = 'notes' | 'bookmarks' | 'tests' | 'pyq' | 'results' | 'history';

interface Props {
  lang: Language;
  setLang?: (lang: Language) => void;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  progress: ProgressEntry[];
  attempts: TestAttempt[];
  chapterTotalsBySubject: Record<string, number>;
  onSelectSubject: (
    id: SubjectId,
    chapterId?: number | 'all',
    tab?: 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers'
  ) => void;
  onOpenNotes: (subject?: SubjectId | 'all', noteId?: number | null) => void;
  onOpenTests: () => void;
  onOpenTestHistory?: () => void;
  onRetakeTest?: (config: RetakeTestConfig) => void;
  onOpenPyq?: () => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onChangeClass?: () => void;
  onSwitchClass?: (level: '10' | '12') => void;
  onUserUpdated?: (updated: UserProfile) => void;
}

export function StudentDashboardView({
  lang,
  setLang,
  subjects = SUBJECTS,
  user,
  progress,
  attempts,
  chapterTotalsBySubject,
  onSelectSubject,
  onOpenNotes,
  onOpenTests,
  onOpenTestHistory,
  onRetakeTest,
  onOpenPyq,
  onOpenSubscription,
  onOpenAuth,
  onLogout,
  onChangeClass,
  onSwitchClass,
  onUserUpdated,
}: Props) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [learningTab, setLearningTab] = useState<LearningSubTab>('notes');
  const [notesSubject, setNotesSubject] = useState<SubjectId | 'all'>('all');

  const isAdminUser = user?.role === 'admin';
  const fallbackChaptersTotal = useMemo(
    () => Object.values(chapterTotalsBySubject).reduce((a, b) => a + b, 0),
    [chapterTotalsBySubject]
  );
  const adminSystem = useDashboardAdminSystem({
    enabled: isAdminUser,
    classLevel: '10',
    lang,
    fallbackChapterCount: fallbackChaptersTotal,
  });

  // Full Student Dashboard Analytics & My Learning state
  const [dashboardFull, setDashboardFull] = useState<StudentDashboardFullResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);

  // Notes, Online Tests & Online Test Series Analytics state
  const [dashboardNotes, setDashboardNotes] = useState<StudyNoteItem[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [onlineTests, setOnlineTests] = useState<OnlineTestItem[]>([]);
  const [testAnalytics, setTestAnalytics] = useState<StudentTestAnalyticsResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [selectedReviewResult, setSelectedReviewResult] = useState<OnlineTestResultRecord | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [notifOpenSignal, setNotifOpenSignal] = useState(0);
  const [subscriptionInfo, setSubscriptionInfo] =
    useState<StudentSubscriptionStatusResponse | null>(null);
  const [expiryAlertDismissed, setExpiryAlertDismissed] = useState(false);

  // Real Firestore student profile & private cloud progress/tests state (students/{uid})
  const [firestoreProfile, setFirestoreProfile] = useState<FirestoreStudentDoc | null>(null);
  const [firestoreCloudData, setFirestoreCloudData] =
    useState<FirestoreStudentDashboardCloudData | null>(null);
  const [firestoreProfileLoading, setFirestoreProfileLoading] = useState(false);
  const [firestoreProfileError, setFirestoreProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role === 'admin') {
      setFirestoreProfile(null);
      setFirestoreCloudData(null);
      setFirestoreProfileError(null);
      setFirestoreProfileLoading(false);
      return;
    }

    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser || !isFirebaseStudentReady(fbUser)) {
        setFirestoreProfile(null);
        setFirestoreCloudData(null);
        setFirestoreProfileLoading(false);
        return;
      }

      setFirestoreProfileLoading(true);
      setFirestoreProfileError(null);
      try {
        let docData = await loadStudentProfileFromFirestore(fbUser.uid);
        if (!docData) {
          docData = await ensureStudentDocInFirestore(fbUser, user.phone || '', user.name || '');
        }
        const cloudData = await loadStudentDashboardCloudDataFromFirestore(fbUser.uid).catch(
          () => null
        );
        if (active) {
          if (docData) setFirestoreProfile(docData);
          if (cloudData) setFirestoreCloudData(cloudData);
        }
      } catch (err: any) {
        if (active) {
          setFirestoreProfileError(
            err instanceof Error
              ? err.message
              : t(lang, 'Firestore से छात्र प्रोफ़ाइल लोड नहीं हो सकी।', 'Could not load student profile from Firestore.')
          );
        }
      } finally {
        if (active) setFirestoreProfileLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [user?.id, user?.firebase_uid, user?.role, attempts.length, progress.length]);

  useEffect(() => {
    if (!user || user.role === 'admin') return;
    let active = true;

    setDashboardLoading(true);
    apiRequest<StudentDashboardFullResponse>('/api/student/dashboard-full')
      .then((res) => {
        if (active) setDashboardFull(res);
      })
      .catch(() => {
        if (active) setDashboardFull(null);
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });

    setNotesLoading(true);
    apiRequest<{ notes: StudyNoteItem[] }>('/api/notes')
      .then((res) => {
        if (active) setDashboardNotes(res.notes || []);
      })
      .catch(() => {
        if (active) setDashboardNotes([]);
      })
      .finally(() => {
        if (active) setNotesLoading(false);
      });

    apiRequest<{ tests: OnlineTestItem[] }>('/api/online-tests')
      .then((res) => {
        if (active) setOnlineTests(res.tests || []);
      })
      .catch(() => {
        if (active) setOnlineTests([]);
      });

    setAnalyticsLoading(true);
    apiRequest<StudentTestAnalyticsResponse>('/api/online-tests/my-results')
      .then((res) => {
        if (active) setTestAnalytics(res);
      })
      .catch(() => {
        if (active) setTestAnalytics(null);
      })
      .finally(() => {
        if (active) setAnalyticsLoading(false);
      });

    const unsubAnn = subscribeAnnouncementsFromFirestore(
      user?.subscription_status === 'active',
      (items) => {
        if (active) setAnnouncements(items);
      },
      () => {
        if (active) setAnnouncements([]);
      }
    );

    apiRequest<StudentSubscriptionStatusResponse>('/api/subscription/status')
      .then((res) => {
        if (active) {
          setSubscriptionInfo(res);
          setExpiryAlertDismissed(false);
        }
      })
      .catch(() => {
        if (active) setSubscriptionInfo(null);
      });

    return () => {
      active = false;
      unsubAnn();
    };
  }, [user?.id, user?.subscription_status, user?.role, attempts.length, progress.length]);

  const filteredDashboardNotes = useMemo(
    () =>
      notesSubject === 'all'
        ? dashboardNotes
        : dashboardNotes.filter((n) => n.subject === notesSubject),
    [dashboardNotes, notesSubject]
  );

  // Fallback subject progress computed from live props if API is still loading
  const fallbackTotalChapters = useMemo(
    () => Object.values(chapterTotalsBySubject).reduce((a, b) => a + b, 0),
    [chapterTotalsBySubject]
  );
  const fallbackCompletedChapters = useMemo(
    () => progress.filter((p) => p.completed_notes === 1).length,
    [progress]
  );

  // Merge backend test history (allTests or recentTests) with any extra Firebase Firestore test results (deduplicated within 3-minute window)
  const mergedAllTests: StudentRecentTestItem[] = useMemo(() => {
    const fsItems = firestoreCloudData?.testResults ?? [];
    const matchesFirestoreEntry = (sv: StudentRecentTestItem, fs: (typeof fsItems)[number]) => {
      const fsTs = new Date(fs.created_at).getTime();
      const svTs = new Date(sv.created_at).getTime();
      const sameSubject = sv.subject === fs.subject;
      const sameCounts =
        sv.total_questions === fs.total_questions &&
        sv.correct_count === fs.correct_count;
      const nearTime =
        Number.isFinite(fsTs) &&
        Number.isFinite(svTs) &&
        Math.abs(fsTs - svTs) <= 180_000;
      return sameSubject && sameCounts && nearTime;
    };

    const rawServerList = dashboardFull?.allTests ?? dashboardFull?.recentTests ?? [];
    const serverItems: StudentRecentTestItem[] = rawServerList.map((item) => {
      const answered = Number(item.correct_count || 0) + Number(item.wrong_count || 0);
      const unattempted =
        typeof item.unattempted_count === 'number'
          ? item.unattempted_count
          : Math.max(0, Number(item.total_questions || 0) - answered);
      const accPct =
        typeof item.accuracy_percent === 'number'
          ? item.accuracy_percent
          : answered > 0
            ? Math.round((Number(item.correct_count || 0) / answered) * 1000) / 10
            : 0;
      return {
        ...item,
        unattempted_count: unattempted,
        accuracy_percent: accPct,
        synced_firebase: Boolean(
          item.synced_firebase || fsItems.some((fs) => matchesFirestoreEntry(item, fs))
        ),
      };
    });

    if (fsItems.length === 0) return serverItems;

    const extras: StudentRecentTestItem[] = [];
    for (const fs of fsItems) {
      const matched = serverItems.some((sv) => matchesFirestoreEntry(sv, fs));
      if (!matched) {
        const answered = Number(fs.correct_count || 0) + Number(fs.wrong_count || 0);
        const unattempted = Math.max(0, Number(fs.total_questions || 0) - answered);
        const accPct =
          answered > 0
            ? Math.round((Number(fs.correct_count || 0) / answered) * 1000) / 10
            : 0;
        extras.push({
          id: fs.uid_key,
          title: fs.test_title,
          subject: fs.subject,
          source: 'firestore',
          obtained_marks: fs.obtained_marks,
          total_marks: fs.total_marks,
          total_questions: fs.total_questions,
          correct_count: fs.correct_count,
          wrong_count: fs.wrong_count,
          unattempted_count: unattempted,
          accuracy_percent: accPct,
          percentage: fs.percentage,
          duration_seconds: fs.duration_seconds,
          created_at: fs.created_at,
          synced_firebase: true,
        });
      }
    }

    return [...serverItems, ...extras].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [dashboardFull?.allTests, dashboardFull?.recentTests, firestoreCloudData]);

  const mergedRecentTests: StudentRecentTestItem[] = useMemo(
    () => mergedAllTests.slice(0, 10),
    [mergedAllTests]
  );

  const firestoreExtraTests = useMemo(
    () => mergedAllTests.filter((item) => item.source === 'firestore'),
    [mergedAllTests]
  );

  // Merge subject progress across backend API, local props, and Firebase Firestore progress/tests
  const subjectProgressList: SubjectDashboardProgress[] = useMemo(() => {
    const baseList: SubjectDashboardProgress[] =
      dashboardFull?.subjectProgress && dashboardFull.subjectProgress.length > 0
        ? dashboardFull.subjectProgress
        : subjects.map((sub) => {
            const total = chapterTotalsBySubject[sub.id] || 0;
            const done = progress.filter(
              (p) => p.subject_id === sub.id && p.completed_notes === 1
            ).length;
            return {
              subject_id: sub.id,
              total_chapters: total,
              completed_chapters: done,
              pending_chapters: Math.max(0, total - done),
              chapter_percent: total > 0 ? Math.round((done / total) * 100) : 0,
              tests_attempted: 0,
              average_score: 0,
              best_score: 0,
              notes_bookmarked: 0,
              pyqs_practiced: 0,
              pyqs_bookmarked: 0,
            };
          });

    const fsProgress = firestoreCloudData?.progress ?? [];
    if (fsProgress.length === 0 && firestoreExtraTests.length === 0) {
      return baseList;
    }

    return baseList.map((sp) => {
      const localDoneSet = new Set<number>();
      for (const p of progress) {
        if (p.subject_id === sp.subject_id && p.completed_notes === 1) {
          localDoneSet.add(p.chapter_id);
        }
      }
      for (const fp of fsProgress) {
        if (fp.subjectId === sp.subject_id && fp.completedNotes) {
          localDoneSet.add(fp.chapterId);
        }
      }

      const completedChapters = Math.min(
        sp.total_chapters,
        Math.max(sp.completed_chapters, localDoneSet.size)
      );
      const pendingChapters = Math.max(0, sp.total_chapters - completedChapters);
      const chapterPercent =
        sp.total_chapters > 0
          ? Math.round((completedChapters / sp.total_chapters) * 100)
          : 0;

      const subExtraTests = firestoreExtraTests.filter(
        (et) => et.subject === sp.subject_id
      );
      if (subExtraTests.length === 0) {
        return {
          ...sp,
          completed_chapters: completedChapters,
          pending_chapters: pendingChapters,
          chapter_percent: chapterPercent,
        };
      }

      const totalTests = sp.tests_attempted + subExtraTests.length;
      const weightedSum =
        sp.average_score * sp.tests_attempted +
        subExtraTests.reduce((sum, et) => sum + Number(et.percentage || 0), 0);
      const avgScore =
        totalTests > 0 ? Math.round((weightedSum / totalTests) * 10) / 10 : 0;
      const bestScore = Math.max(
        sp.best_score,
        ...subExtraTests.map((et) => Number(et.percentage || 0))
      );

      return {
        ...sp,
        completed_chapters: completedChapters,
        pending_chapters: pendingChapters,
        chapter_percent: chapterPercent,
        tests_attempted: totalTests,
        average_score: avgScore,
        best_score: bestScore,
      };
    });
  }, [
    dashboardFull?.subjectProgress,
    subjects,
    chapterTotalsBySubject,
    progress,
    firestoreCloudData?.progress,
    firestoreExtraTests,
  ]);

  const overview = useMemo(() => {
    const totalSubjects =
      dashboardFull?.overview?.total_subjects || subjects.length || 6;
    const totalChapters =
      dashboardFull?.overview?.total_chapters ??
      subjectProgressList.reduce((sum, sp) => sum + sp.total_chapters, 0);
    const mergedCompletedChapters = Math.min(
      totalChapters,
      Math.max(
        dashboardFull?.overview?.completed_chapters ?? fallbackCompletedChapters,
        subjectProgressList.reduce((sum, sp) => sum + sp.completed_chapters, 0)
      )
    );
    const pendingChapters = Math.max(0, totalChapters - mergedCompletedChapters);
    const studyProgressPercent =
      totalChapters > 0
        ? Math.round((mergedCompletedChapters / totalChapters) * 100)
        : 0;

    const baseTestsCount =
      dashboardFull?.overview?.total_tests_attempted ??
      attempts.length + (testAnalytics?.summary.total_tests ?? 0);
    const extraTestsCount = firestoreExtraTests.length;
    const totalTestsAttempted = baseTestsCount + extraTestsCount;

    const baseMarksObtained = dashboardFull?.overview?.total_marks_obtained ?? 0;
    const baseMarksPossible = dashboardFull?.overview?.total_marks_possible ?? 0;
    const extraMarksObtained = firestoreExtraTests.reduce(
      (sum, et) => sum + Number(et.obtained_marks || 0),
      0
    );
    const extraMarksPossible = firestoreExtraTests.reduce(
      (sum, et) => sum + Number(et.total_marks || 0),
      0
    );

    const baseAvgPct =
      dashboardFull?.overview?.average_percentage ??
      (attempts.length > 0
        ? Math.round(
            (attempts.reduce((sum, a) => sum + Number(a.score_percent || 0), 0) /
              attempts.length) *
              10
          ) / 10
        : 0);
    const avgPercentage =
      totalTestsAttempted > 0
        ? Math.round(
            ((baseAvgPct * baseTestsCount +
              firestoreExtraTests.reduce(
                (sum, et) => sum + Number(et.percentage || 0),
                0
              )) /
              totalTestsAttempted) *
              10
          ) / 10
        : 0;

    const baseBestScore =
      dashboardFull?.overview?.best_test_score ??
      (attempts.length > 0
        ? Math.max(...attempts.map((a) => Number(a.score_percent || 0)))
        : 0);
    const bestTestScore =
      totalTestsAttempted > 0
        ? Math.max(
            baseBestScore,
            ...firestoreExtraTests.map((et) => Number(et.percentage || 0))
          )
        : 0;

    const bookmarkedNotesCount = Math.max(
      dashboardFull?.overview?.bookmarked_notes_count ?? 0,
      firestoreCloudData?.bookmarkedNoteIds.length ?? 0
    );
    const bookmarkedPyqsCount = Math.max(
      dashboardFull?.overview?.bookmarked_pyqs_count ?? 0,
      firestoreCloudData?.bookmarkedPyqIds.length ?? 0
    );
    const practicedPyqsCount = Math.max(
      dashboardFull?.overview?.practiced_pyqs_count ?? 0,
      firestoreCloudData?.practicedPyqIds.length ?? 0
    );

    const baseCorrect = dashboardFull?.overview?.total_correct_answers ?? 0;
    const baseWrong = dashboardFull?.overview?.total_wrong_answers ?? 0;
    const baseUnattempted = dashboardFull?.overview?.total_unattempted_answers ?? 0;
    const extraCorrect = firestoreExtraTests.reduce(
      (sum, et) => sum + Number(et.correct_count || 0),
      0
    );
    const extraWrong = firestoreExtraTests.reduce(
      (sum, et) => sum + Number(et.wrong_count || 0),
      0
    );
    const extraUnattempted = firestoreExtraTests.reduce(
      (sum, et) =>
        sum +
        Number(
          et.unattempted_count ??
            Math.max(0, Number(et.total_questions || 0) - Number(et.correct_count || 0) - Number(et.wrong_count || 0))
        ),
      0
    );
    const totalCorrectAnswers = baseCorrect + extraCorrect;
    const totalWrongAnswers = baseWrong + extraWrong;
    const totalUnattemptedAnswers = baseUnattempted + extraUnattempted;
    const totalAnsweredAll = totalCorrectAnswers + totalWrongAnswers;
    const overallAccuracyPercent =
      totalAnsweredAll > 0
        ? Math.round((totalCorrectAnswers / totalAnsweredAll) * 1000) / 10
        : 0;

    return {
      class_name:
        dashboardFull?.overview?.class_name || user?.class_name || 'Class 10',
      total_subjects: totalSubjects,
      total_tests_attempted: totalTestsAttempted,
      total_marks_obtained: baseMarksObtained + extraMarksObtained,
      total_marks_possible: baseMarksPossible + extraMarksPossible,
      total_correct_answers: totalCorrectAnswers,
      total_wrong_answers: totalWrongAnswers,
      total_unattempted_answers: totalUnattemptedAnswers,
      overall_accuracy_percent: overallAccuracyPercent,
      average_percentage: avgPercentage,
      best_test_score: bestTestScore,
      total_chapters: totalChapters,
      completed_chapters: mergedCompletedChapters,
      pending_chapters: pendingChapters,
      study_progress_percent: studyProgressPercent,
      bookmarked_notes_count: bookmarkedNotesCount,
      bookmarked_pyqs_count: bookmarkedPyqsCount,
      practiced_pyqs_count: practicedPyqsCount,
    };
  }, [
    dashboardFull?.overview,
    subjects.length,
    subjectProgressList,
    fallbackCompletedChapters,
    attempts,
    testAnalytics?.summary.total_tests,
    firestoreExtraTests,
    firestoreCloudData?.bookmarkedNoteIds.length,
    firestoreCloudData?.bookmarkedPyqIds.length,
    firestoreCloudData?.practicedPyqIds.length,
    user?.class_name,
  ]);

  const performanceAnalytics = useMemo(() => {
    const emptyWeekly = {
      period_label_hi: 'पिछले 7 दिन',
      period_label_en: 'Last 7 Days',
      days: 7,
      activities: 0,
      chapters_completed: 0,
      tests_taken: 0,
      marks_obtained: 0,
      total_marks: 0,
      correct_answers: 0,
      wrong_answers: 0,
      unattempted_answers: 0,
      accuracy_percent: 0,
      avg_score_percent: 0,
    };
    const emptyMonthly = {
      period_label_hi: 'पिछले 30 दिन',
      period_label_en: 'Last 30 Days',
      days: 30,
      activities: 0,
      chapters_completed: 0,
      tests_taken: 0,
      marks_obtained: 0,
      total_marks: 0,
      correct_answers: 0,
      wrong_answers: 0,
      unattempted_answers: 0,
      accuracy_percent: 0,
      avg_score_percent: 0,
    };
    return (
      dashboardFull?.performanceAnalytics ?? {
        weeklyReport: emptyWeekly,
        monthlyReport: emptyMonthly,
        weakChapters: [],
        strongChapters: [],
        testedChaptersCount: 0,
      }
    );
  }, [dashboardFull?.performanceAnalytics]);

  const continueLearningTarget: StudentContinueLearningTarget = useMemo(() => {
    if (dashboardFull?.continueLearning) {
      return dashboardFull.continueLearning;
    }
    const firstSub = subjectProgressList[0];
    return {
      subject_id: firstSub?.subject_id || 'hindi',
      chapter_id: null,
      chapter_number: 1,
      chapter_title_hi: 'पहला अध्याय खोलें और अध्ययन शुरू करें',
      chapter_title_en: 'Open Chapter 1 and Start Studying',
      completed_in_subject: firstSub?.completed_chapters ?? 0,
      total_in_subject: firstSub?.total_chapters ?? 0,
      is_new_student: overview.completed_chapters === 0,
      last_studied_at: null,
    };
  }, [
    dashboardFull?.continueLearning,
    subjectProgressList,
    overview.completed_chapters,
  ]);

  const resolvedName = firestoreProfile?.name || user?.name || '';
  const resolvedPhone = firestoreProfile?.phone || user?.phone || '';
  const resolvedClassName =
    firestoreProfile?.className || overview.class_name || 'Class 10';

  const avatarSrc = isSafeAvatarUrl(firestoreProfile?.photoUrl)
    ? firestoreProfile!.photoUrl!
    : isSafeAvatarUrl(user?.photo_url)
      ? user!.photo_url!
      : isSafeAvatarUrl(auth.currentUser?.photoURL)
        ? auth.currentUser!.photoURL!
        : null;

  const initials = (resolvedName || 'S')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('');

  const displayEmail =
    firestoreProfile?.email ||
    (user?.email && !user.email.endsWith('.upboardtopper.local')
      ? user.email
      : '');

  const myLearning = useMemo(() => {
    const base = dashboardFull?.myLearning ?? {
      bookmarkedNotes: [],
      bookmarkedPyqs: [],
      practicedPyqs: [],
      pyqAttempts: [],
      studyHistory: [],
    };
    if (firestoreExtraTests.length === 0) return base;

    const extraHistory: StudyHistoryItem[] = firestoreExtraTests.map((et) => ({
      id: `fs_hist_${et.id}`,
      type: 'online_test',
      subject: et.subject,
      title_hi: et.title,
      title_en: et.title,
      subtitle_hi: `${et.obtained_marks}/${et.total_marks} अंक · ${et.percentage}% (Firebase)`,
      subtitle_en: `${et.obtained_marks}/${et.total_marks} Marks · ${et.percentage}% (Firebase)`,
      score_percent: et.percentage,
      timestamp: et.created_at,
    }));

    return {
      ...base,
      studyHistory: [...base.studyHistory, ...extraHistory]
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        )
        .slice(0, 40),
    };
  }, [dashboardFull?.myLearning, firestoreExtraTests]);

  const totalBookmarksCount =
    overview.bookmarked_notes_count + overview.bookmarked_pyqs_count;

  const getHistoryBadge = (item: StudyHistoryItem) => {
    switch (item.type) {
      case 'chapter_completed':
        return {
          label: t(lang, 'अध्याय पूर्ण', 'Chapter'),
          cls: 'bg-emerald-950/60 text-emerald-300 border-emerald-500/30',
        };
      case 'online_test':
        return {
          label: t(lang, 'ऑनलाइन टेस्ट', 'Online Test'),
          cls: 'bg-[#1A2D54] text-[#F6DC8C] border-[#D9A93E]/40',
        };
      case 'quick_test':
        return {
          label: t(lang, 'OMR प्रैक्टिस', 'OMR Practice'),
          cls: 'bg-sky-950/60 text-sky-300 border-sky-500/30',
        };
      case 'pyq_test':
        return {
          label: t(lang, 'PYQ टेस्ट', 'PYQ Test'),
          cls: 'bg-amber-950/60 text-amber-300 border-amber-500/30',
        };
      case 'pyq_practice':
        return {
          label: t(lang, 'PYQ अभ्यास', 'PYQ Solved'),
          cls: 'bg-indigo-950/60 text-indigo-300 border-indigo-500/30',
        };
      case 'note_bookmark':
      default:
        return {
          label: t(lang, 'बुकमार्क नोट्स', 'Saved Note'),
          cls: 'bg-[#14284C] text-[#E8BE59] border-[#1E3766]',
        };
    }
  };

  const subjectDisplayName = (subjectId: SubjectId | 'all') => {
    if (subjectId === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
    const sub = SUBJECT_MAP[subjectId];
    return sub ? t(lang, sub.name_hi, sub.name_en) : subjectId;
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
        <User className="mx-auto h-10 w-10 text-[#E8BE59]" />
        <h1 className="mt-4 text-2xl font-bold text-[#F4F1E8]">
          {t(lang, 'छात्र डैशबोर्ड के लिए लॉगिन करें', 'Sign In to Access Your Student Dashboard')}
        </h1>
        <p className="mt-2 text-sm text-[#C7C4B8]">
          {t(
            lang,
            'अपने 6 विषयों की वास्तविक अध्याय प्रगति, ऑनलाइन टेस्ट स्कोर, बुकमार्क नोट्स, प्रदर्शन ग्राफ़ और छात्र प्रोफ़ाइल सहेजने के लिए लॉगिन करें।',
            'Track real chapter completion across 6 subjects, online test scores, bookmarked notes, performance graphs, and your student profile.'
          )}
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 min-h-[46px] rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
        >
          {t(lang, 'छात्र लॉगिन / साइनअप करें', 'Student Login / Sign Up')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Admin Top 2 Buttons (Copied from Admin Panel — Class 10th) */}
      <DashboardAdminTopButtons system={adminSystem} />

      {/* Professional Student Hero Header */}
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              title={t(lang, 'प्रोफ़ाइल फ़ोटो बदलें', 'Edit Profile Photo')}
              className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#D9A93E]/65 bg-[#071124] transition-transform hover:scale-[1.02] sm:h-[72px] sm:w-[72px]"
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={resolvedName || user.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="font-display text-2xl font-bold text-[#E8BE59]">
                  {initials || 'S'}
                </span>
              )}
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/40 bg-[#071124] px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                  <GraduationCap className="h-3.5 w-3.5 text-[#E8BE59]" />
                  <span>{resolvedClassName}</span>
                </span>
                {firestoreProfile && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <CloudCheck className="h-3 w-3" />
                    <span>{t(lang, 'Firebase सिंक', 'Firebase Synced')}</span>
                  </span>
                )}
                <span className="text-xs font-semibold text-[#959BB0]">
                  {user.role === 'admin'
                    ? t(lang, 'एडमिन खाता सक्रिय', 'Admin Account')
                    : t(lang, 'UP बोर्ड सत्र 2026-27', 'UP Board 2026-27')}
                </span>
              </div>
              <h1 className="mt-1 truncate text-xl font-bold text-[#F4F1E8] sm:text-2xl">
                {resolvedName || (user.role === 'admin' ? resolvedPhone : maskPhoneNumber(resolvedPhone)) || 'Student'}
              </h1>
              <p className="mt-0.5 truncate text-xs text-[#959BB0]">
                {resolvedPhone ? `📞 ${user.role === 'admin' ? resolvedPhone : maskPhoneNumber(resolvedPhone)}` : displayEmail}
                {resolvedPhone && displayEmail ? ` · ${displayEmail}` : ''}
                {' · '}
                <strong className={user.subscription_status === 'active' || user.role === 'admin' ? 'text-emerald-400' : 'text-[#F6DC8C]'}>
                  {user.subscription_status === 'active' || user.role === 'admin' ? 'Premium Active' : 'Free Plan'}
                </strong>
              </p>
              {user.role === 'admin' && onSwitchClass && (
                <ClassSwitchButtons
                  activeClass="10"
                  onSwitch={onSwitchClass}
                  className="mt-3 max-w-sm"
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user.role === 'admin' && onChangeClass && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangeClass();
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-3.5 py-1.5 text-xs font-bold text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#14284C]"
              >
                <GraduationCap className="h-4 w-4 text-[#E8BE59]" />
                <span>Class Badlo</span>
              </button>
            )}
            {user.role !== 'admin' && (
              <StudentNotificationBell
                lang={lang}
                studentId={user.id}
                subscriptionStatus={user.subscription_status}
                externalOpenSignal={notifOpenSignal}
                onNavigate={(target, subjectId) => {
                  if (target === 'notes') onOpenNotes(subjectId || 'all');
                  else if (target === 'tests') onOpenTests();
                  else if (target === 'subject') onSelectSubject(subjectId || 'hindi');
                  else if (target === 'subscription') onOpenSubscription();
                  else if (target === 'planner') setActiveTab('planner');
                  else setActiveTab('overview');
                }}
              />
            )}

            {user.subscription_status === 'active' || user.role === 'admin' ? (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/45 bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#F6DC8C] transition-colors hover:border-[#E8BE59]"
              >
                <Crown className="h-4 w-4 text-[#E8BE59]" />
                <span>
                  {t(lang, 'प्रीमियम सक्रिय', 'Premium Active')}
                  {user.subscription_expires_at
                    ? ` · ${new Date(user.subscription_expires_at).toLocaleDateString('hi-IN')}`
                    : ''}
                </span>
              </button>
            ) : subscriptionInfo?.status === 'pending' ? (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/45 px-3.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-950/70"
              >
                <Clock className="h-4 w-4 text-amber-300" />
                <span>{t(lang, 'भुगतान प्रतीक्षारत (Pending)', 'Payment Pending')}</span>
              </button>
            ) : subscriptionInfo?.status === 'expired' ? (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/45 px-3.5 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-950/70"
              >
                <CalendarClock className="h-4 w-4 text-rose-300" />
                <span>{t(lang, 'समाप्त · ₹49 नवीनीकरण', 'Expired · Renew ₹49')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                <Crown className="h-4 w-4" />
                <span>{t(lang, '₹49 प्रीमियम लें', 'Upgrade ₹49')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-200"
            >
              <LogOut className="h-4 w-4" />
              <span>{t(lang, 'लॉगआउट', 'Logout')}</span>
            </button>
          </div>
        </div>

        {/* Admin 4 Action Buttons Below Class Badlo (Class 10th Only) */}
        {isAdminUser && (
          <div className="mt-4 border-t border-[#1E3766] pt-4">
            <DashboardAdminActionButtons system={adminSystem} />
          </div>
        )}

        {/* Simple Primary Dashboard Navigation Bar */}
        <div className="mt-5 flex items-center gap-2 overflow-x-auto border-t border-[#1E3766] pt-4">
          {[
            {
              id: 'overview' as DashboardTab,
              label: t(lang, 'डैशबोर्ड अवलोकन', 'Overview'),
              icon: LayoutDashboard,
            },
            {
              id: 'planner' as DashboardTab,
              label: t(lang, 'स्टडी प्लानर (Study Planner)', 'Study Planner'),
              icon: CalendarCheck,
            },
            {
              id: 'doubt_solver' as DashboardTab,
              label: t(lang, 'AI डाउट सॉल्वर (AI Doubt)', 'AI Doubt Solver'),
              icon: Bot,
            },
            {
              id: 'performance' as DashboardTab,
              label: t(lang, 'मेरा प्रदर्शन (My Performance)', 'My Performance'),
              icon: Target,
            },
            {
              id: 'test_history' as DashboardTab,
              label: t(lang, 'टेस्ट इतिहास (Test History)', 'Test History'),
              icon: History,
            },
            {
              id: 'learning' as DashboardTab,
              label: t(lang, 'मेरा अध्ययन (My Learning)', 'My Learning'),
              icon: Library,
            },
            {
              id: 'graphs' as DashboardTab,
              label: t(lang, 'प्रदर्शन ग्राफ़ (Graphs)', 'Performance Graphs'),
              icon: BarChart3,
            },
            {
              id: 'profile' as DashboardTab,
              label: t(lang, 'मेरी प्रोफ़ाइल (Profile)', 'Student Profile'),
              icon: Settings,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Admin Panels & Modals (Add/Delete, Doubt Messages, PDF Upload, Add Question, Bulk Upload) */}
      <DashboardAdminInlinePanels system={adminSystem} lang={lang} />

      {/* Subscription Expiry / Pending Verification Notification Banner */}
      {user.role !== 'admin' && subscriptionInfo?.expiry_notification && !expiryAlertDismissed && (
        <div
          role="alert"
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            subscriptionInfo.expiry_notification.severity === 'expired'
              ? 'border-rose-500/45 bg-rose-950/35 text-rose-100'
              : subscriptionInfo.expiry_notification.severity === 'pending'
                ? 'border-amber-400/45 bg-amber-950/35 text-amber-100'
                : 'border-[#D9A93E]/50 bg-[#0F203F] text-[#F6DC8C]'
          }`}
        >
          <div className="flex items-start gap-3">
            {subscriptionInfo.expiry_notification.severity === 'expired' ? (
              <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
            ) : subscriptionInfo.expiry_notification.severity === 'pending' ? (
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            ) : (
              <Crown className="mt-0.5 h-5 w-5 shrink-0 text-[#E8BE59]" />
            )}
            <div className="space-y-0.5 text-xs">
              <p className="text-sm font-bold">
                {t(
                  lang,
                  subscriptionInfo.expiry_notification.title_hi,
                  subscriptionInfo.expiry_notification.title_en
                )}
              </p>
              <p className="leading-5 opacity-90">
                {t(
                  lang,
                  subscriptionInfo.expiry_notification.message_hi,
                  subscriptionInfo.expiry_notification.message_en
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={onOpenSubscription}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <span>
                {subscriptionInfo.expiry_notification.severity === 'pending'
                  ? t(lang, 'भुगतान स्थिति देखें', 'Check Payment Status')
                  : t(lang, '₹49 में नवीनीकरण करें', 'Renew ₹49 / Year')}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setExpiryAlertDismissed(true)}
              aria-label={t(lang, 'सूचना बंद करें', 'Dismiss notification')}
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-white/15 bg-black/20 text-current hover:bg-black/35"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 1: OVERVIEW — ALL KPI METRICS + 6-SUBJECT WISE PROGRESS
          ============================================================ */}
      {activeTab === 'overview' && (
        <div className="space-y-7">
          {/* Official Admin Announcements / Board Alerts (Only rendered when real published announcements exist) */}
          {announcements.length > 0 && (
            <section className="space-y-2.5 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#E8BE59]">
                  <Megaphone className="h-4 w-4" />
                  <span>{t(lang, 'आधिकारिक सूचनाएँ एवं बोर्ड अलर्ट', 'Official Announcements & Board Alerts')}</span>
                </div>
                {user.role !== 'admin' && (
                  <button
                    type="button"
                    onClick={() => setNotifOpenSignal((prev) => prev + 1)}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#E8BE59]"
                  >
                    <span>{t(lang, 'सभी सूचनाएँ व इतिहास देखें', 'Open Notification Inbox')}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="space-y-2.5">
                {announcements.slice(0, 4).map((ann) => (
                  <div
                    key={ann.id}
                    className={`rounded-xl border p-3.5 ${
                      ann.priority === 'exam_alert'
                        ? 'border-rose-500/50 bg-rose-950/30'
                        : ann.priority === 'important'
                          ? 'border-[#D9A93E]/55 bg-[#0E1E3B]'
                          : 'border-[#1E3766] bg-[#071124]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {(ann.priority === 'exam_alert' || ann.priority === 'important') && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              ann.priority === 'exam_alert'
                                ? 'bg-rose-600 text-white'
                                : 'bg-[#D9A93E] text-[#071124]'
                            }`}
                          >
                            {ann.priority === 'exam_alert'
                              ? t(lang, 'परीक्षा अलर्ट', 'ALERT')
                              : t(lang, 'महत्वपूर्ण', 'IMPORTANT')}
                          </span>
                        )}
                        <h3 className="text-sm font-bold text-[#F4F1E8]">
                          {t(lang, ann.title_hi, ann.title_en || ann.title_hi)}
                        </h3>
                        {ann.locked && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/20 px-2 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                            <Lock className="h-3 w-3" />
                            <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tabular text-[10px] text-[#959BB0]">
                        {new Date(ann.created_at).toLocaleDateString('hi-IN')}
                      </span>
                    </div>
                    <p
                      className={`mt-1 whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8] ${
                        ann.locked ? 'line-clamp-2' : ''
                      }`}
                    >
                      {t(lang, ann.message_hi, ann.message_en || ann.message_hi)}
                    </p>
                    {ann.locked && (
                      <button
                        type="button"
                        onClick={onOpenSubscription}
                        className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-[11px] font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <Lock className="h-3 w-3" />
                        <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty-start guidance when student hasn't completed any chapter or test yet */}
          {overview.completed_chapters === 0 && overview.total_tests_attempted === 0 && (
            <button
              type="button"
              onClick={() => onSelectSubject('hindi', 'all', 'syllabus')}
              className="flex w-full flex-col items-start justify-between gap-3 rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/40 p-5 text-left transition-colors hover:border-emerald-400 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-emerald-300">
                  Abhi aapne padhai shuru nahi ki hai, Pehla Chapter FREE hai - Yaha se Shuru Karo
                </p>
                <p className="text-xs text-[#C7C4B8]">
                  Click karke Class 10th Hindi ka Pehla Chapter bilkul FREE padhna shuru karein.
                </p>
              </div>
              <span className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white">
                <span>Pehla Chapter Kholo</span>
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          )}

          {/* Smart Continue Learning Banner Card */}
          <div className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/45 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] p-4 sm:p-6 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0 space-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <PlayCircle className="h-4 w-4" />
                <span>
                  {continueLearningTarget.is_new_student
                    ? t(lang, 'अपनी बोर्ड टॉपर तैयारी शुरू करें', 'Start Your Board Topper Preparation')
                    : t(lang, 'जहाँ छोड़ा था, वहीं से आगे पढ़ें', 'Pick Up Right Where You Left Off')}
                </span>
              </p>
              <h2 className="text-base font-bold text-[#F4F1E8] sm:text-lg">
                {subjectDisplayName(continueLearningTarget.subject_id)}
                {continueLearningTarget.chapter_number
                  ? ` · ${t(lang, `अध्याय ${continueLearningTarget.chapter_number}`, `Chapter ${continueLearningTarget.chapter_number}`)}: `
                  : ' · '}
                {t(lang, continueLearningTarget.chapter_title_hi, continueLearningTarget.chapter_title_en)}
              </h2>
              <p className="font-mono-tabular text-xs text-[#959BB0]">
                {continueLearningTarget.completed_in_subject} / {continueLearningTarget.total_in_subject}{' '}
                {t(lang, 'अध्याय इस विषय में पूर्ण', 'chapters completed in this subject')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 md:shrink-0">
              <button
                type="button"
                onClick={() =>
                  onSelectSubject(
                    continueLearningTarget.subject_id,
                    continueLearningTarget.chapter_id ?? 'all'
                  )
                }
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] sm:flex-initial sm:text-sm"
              >
                <PlayCircle className="h-4 w-4" />
                <span>{t(lang, 'अध्ययन जारी रखें (Continue Learning)', 'Continue Learning')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('planner')}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] sm:flex-initial"
              >
                <CalendarCheck className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'स्टडी प्लानर', 'Study Planner')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('doubt_solver')}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] sm:flex-initial"
              >
                <Bot className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'AI डाउट पूछें', 'AI Doubt Solver')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenTests}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-4 py-2.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] sm:flex-initial"
              >
                <ClipboardCheck className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'ऑनलाइन टेस्ट दें', 'Take Test')}</span>
              </button>
            </div>
          </div>

          {/* Overall Chapter Completion Progress Bar Banner */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#E8BE59]">
                  {t(lang, 'अध्याय पूर्णता प्रगति बार (Chapter Completion Progress)', 'Chapter Completion Progress Bar')}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[#F4F1E8] sm:text-lg">
                  {overview.completed_chapters} / {overview.total_chapters}{' '}
                  {t(lang, 'अध्याय पूर्ण', 'Chapters Completed')} ·{' '}
                  <span className="text-amber-300">
                    {overview.pending_chapters} {t(lang, 'शेष', 'Remaining')}
                  </span>
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-2xl font-bold text-[#E8BE59] sm:text-3xl">
                  {overview.study_progress_percent}%
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('performance')}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 py-1.5 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  <Target className="h-3.5 w-3.5 text-[#E8BE59]" />
                  <span>{t(lang, 'मेरा प्रदर्शन रिपोर्ट', 'My Performance')}</span>
                </button>
              </div>
            </div>
            <div className="mt-3.5 h-3 w-full overflow-hidden rounded-full bg-[#071124]">
              <div
                className="h-full rounded-full bg-[#D9A93E] transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, overview.study_progress_percent))}%` }}
              />
            </div>
          </div>

          {/* 8 Complete Real-Data Student Metrics Grid (Android 2-Col -> Desktop 4-Col) */}
          <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Layers className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'कुल विषय', 'Total Subjects')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                {overview.total_subjects}
              </p>
              <p className="mt-1 text-[11px] text-[#959BB0]">
                {t(lang, 'UP बोर्ड कक्षा 10 (2026-27)', 'UP Board Class 10 (2026-27)')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                <span>{t(lang, 'पूर्ण अध्याय', 'Chapters Completed')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-300 sm:text-3xl">
                {overview.completed_chapters}
              </p>
              <p className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
                {t(lang, `कुल ${overview.total_chapters} अध्यायों में से`, `Out of ${overview.total_chapters} chapters`)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                <span>{t(lang, 'शेष अध्याय', 'Chapters Remaining')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-amber-300 sm:text-3xl">
                {overview.pending_chapters}
              </p>
              <p className="mt-1 text-[11px] text-[#959BB0]">
                {t(lang, 'नियमित अध्ययन जारी रखें', 'Remaining to complete')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <ClipboardCheck className="h-3.5 w-3.5 text-sky-300" />
                <span>{t(lang, 'कुल दिए गए टेस्ट', 'Tests Attempted')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-sky-300 sm:text-3xl">
                {overview.total_tests_attempted}
              </p>
              <p className="mt-1 text-[11px] text-[#959BB0]">
                {t(lang, 'ऑनलाइन, अध्याय व PYQ टेस्ट', 'Online, Chapter & PYQ tests')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Award className="h-3.5 w-3.5 text-emerald-300" />
                <span>{t(lang, 'औसत टेस्ट प्रतिशत', 'Average Test %')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-300 sm:text-3xl">
                {overview.average_percentage}%
              </p>
              <p className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
                {overview.total_marks_possible > 0
                  ? `${overview.total_marks_obtained}/${overview.total_marks_possible} ${t(lang, 'अंक', 'Marks')}`
                  : t(lang, 'अभी 0 टेस्ट दर्ज', '0 tests recorded yet')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Trophy className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'उच्चतम टेस्ट स्कोर', 'Highest Test Score')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#E8BE59] sm:text-3xl">
                {overview.best_test_score}%
              </p>
              <p className="mt-1 text-[11px] text-[#959BB0]">
                {t(lang, 'आपका सर्वश्रेष्ठ स्कोर', 'Your highest score')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Target className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'कुल प्राप्त अंक', 'Total Marks Obtained')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                {overview.total_marks_obtained}
              </p>
              <p className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
                {t(lang, `पूर्णांक: ${overview.total_marks_possible}`, `Out of ${overview.total_marks_possible}`)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab('learning');
                setLearningTab('bookmarks');
              }}
              className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left transition-colors hover:border-[#D9A93E]/60 sm:p-5"
            >
              <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                <Bookmark className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'सहेजे गए नोट्स व बुकमार्क', 'Saved Notes & Bookmarks')}</span>
              </p>
              <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                {totalBookmarksCount}
              </p>
              <p className="mt-1 font-mono-tabular text-[11px] text-[#E8BE59]">
                {overview.bookmarked_notes_count} {t(lang, 'नोट्स', 'Notes')} · {overview.bookmarked_pyqs_count} PYQ →
              </p>
            </button>
          </div>

          <DashboardLibraryCountsCard
            classLevel="10"
            lang={lang}
            subjects={subjects}
            user={user}
            onOpenPremium={onOpenSubscription}
          />

          {/* Subject-Wise Performance Chart + Recent Test Results Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Subject-Wise Performance Chart (All 6 Subjects) */}
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'विषयवार प्रदर्शन चार्ट (सभी 6 विषय)', 'Subject-Wise Performance Chart (All 6 Subjects)')}</span>
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                    {t(lang, 'अध्याय पूर्णता % बनाम टेस्ट औसत %', 'Chapter Completion % vs. Test Average %')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('graphs')}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                >
                  <span>{t(lang, 'सभी ग्राफ़ देखें', 'All Charts')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#C7C4B8]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#D9A93E]" />
                  {t(lang, 'अध्याय पूर्णता %', 'Chapter Progress %')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                  {t(lang, 'टेस्ट औसत %', 'Test Average %')}
                </span>
              </div>

              <div className="space-y-3">
                {subjectProgressList.map((sp) => (
                  <div
                    key={sp.subject_id}
                    className="space-y-1.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#F4F1E8]">
                        {subjectDisplayName(sp.subject_id)}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#959BB0]">
                        {sp.completed_chapters}/{sp.total_chapters} {t(lang, 'अध्याय', 'Ch')} ·{' '}
                        {sp.tests_attempted} {t(lang, 'टेस्ट', 'Tests')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="w-16 shrink-0 text-[#959BB0]">
                        {t(lang, 'अध्याय', 'Syllabus')}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#132445]">
                        <div
                          className="h-full rounded-full bg-[#D9A93E] transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, sp.chapter_percent))}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono-tabular font-semibold text-[#E8BE59]">
                        {sp.chapter_percent}%
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="w-16 shrink-0 text-[#959BB0]">
                        {t(lang, 'टेस्ट %', 'Test %')}
                      </span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#132445]">
                        <div
                          className="h-full rounded-full bg-emerald-400 transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, sp.average_score))}%` }}
                        />
                      </div>
                      <span className="w-10 text-right font-mono-tabular font-semibold text-emerald-300">
                        {sp.average_score}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Recent Test Results Widget (Zero Fake Results) */}
            <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6 lg:col-span-5">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                      <Trophy className="h-3.5 w-3.5" />
                      <span>{t(lang, 'हाल के टेस्ट परिणाम', 'Recent Test Results')}</span>
                    </p>
                    <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                      {t(lang, 'ताज़ा परीक्षा स्कोर (Firebase सिंक)', 'Latest Exam Scores')}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('test_history')}
                    className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                  >
                    <span>{t(lang, 'पूरा इतिहास देखें', 'View Test History')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {mergedRecentTests.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center">
                    <ClipboardCheck className="mx-auto h-9 w-9 text-[#E8BE59]/75" />
                    <p className="mt-2.5 text-sm font-bold text-[#F4F1E8]">
                      {t(lang, 'अभी 0 टेस्ट परिणाम दर्ज हैं', '0 Test Results Recorded Yet')}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#959BB0]">
                      {t(
                        lang,
                        'पहला ऑनलाइन टेस्ट सबमिट करते ही आपका वास्तविक स्कोर और प्रतिशत यहाँ व Firebase में सहेजा जाएगा।',
                        'Submit your first online test and your real score & percentage will appear here and sync to Firebase.'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={onOpenTests}
                      className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      <span>{t(lang, 'पहला ऑनलाइन टेस्ट दें', 'Take First Online Test')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {mergedRecentTests.slice(0, 5).map((rt) => (
                      <div
                        key={rt.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-semibold text-[#E8BE59]">
                              {subjectDisplayName(rt.subject)}
                            </span>
                            {rt.synced_firebase && (
                              <CloudCheck
                                className="h-3 w-3 text-emerald-300"
                                aria-label="Firebase synced"
                              />
                            )}
                          </div>
                          <p className="truncate text-xs font-bold text-[#F4F1E8] sm:text-sm">
                            {rt.title}
                          </p>
                          <p className="mt-0.5 font-mono-tabular text-[11px] text-[#959BB0]">
                            {rt.obtained_marks}/{rt.total_marks} {t(lang, 'अंक', 'Marks')} ·{' '}
                            <span className="text-emerald-300">✓{rt.correct_count}</span>{' '}
                            <span className="text-rose-300">✕{rt.wrong_count}</span> ·{' '}
                            {new Date(rt.created_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                            rt.percentage >= 75
                              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                              : rt.percentage >= 33
                                ? 'border-[#D9A93E]/40 bg-[#D9A93E]/15 text-[#F6DC8C]'
                                : 'border-rose-500/40 bg-rose-950/40 text-rose-300'
                          }`}
                        >
                          {rt.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {mergedRecentTests.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenTests}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  <ClipboardCheck className="h-4 w-4 text-[#E8BE59]" />
                  <span>{t(lang, 'नया ऑनलाइन टेस्ट दें', 'Start Another Online Test')}</span>
                </button>
              )}
            </section>
          </div>

          {/* Saved Notes & Bookmarks + Student Activity History Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Saved Notes & Bookmarks Overview Card */}
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>{t(lang, 'सहेजे गए नोट्स एवं बुकमार्क', 'Saved Notes & Bookmarks')}</span>
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                    {t(lang, 'त्वरित रिवीजन बुकमार्क', 'Quick Revision Bookmarks')} ({totalBookmarksCount})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('learning');
                    setLearningTab('bookmarks');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                >
                  <span>{t(lang, 'सभी सहेजे गए', 'View All')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {myLearning.bookmarkedNotes.length === 0 && myLearning.bookmarkedPyqs.length === 0 ? (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs leading-6 text-[#959BB0]">
                  <p className="font-semibold text-[#F4F1E8]">
                    {t(lang, 'अभी 0 सहेजे गए नोट्स या बुकमार्क हैं', '0 Saved Notes or Bookmarks Yet')}
                  </p>
                  <p className="mt-1">
                    {t(
                      lang,
                      'अध्याय नोट्स या PYQ पर बुकमार्क आइकन दबाने पर वे यहाँ तुरंत दिखाई देंगे।',
                      'Tap the bookmark icon on any chapter note or PYQ question to save it here for quick revision.'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenNotes('all')}
                    className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/55 bg-[#0B1830] px-4 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#E8BE59]" />
                    <span>{t(lang, 'अध्याय नोट्स खोलें', 'Browse Chapter Notes')}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {myLearning.bookmarkedNotes.slice(0, 4).map((note) => (
                    <div
                      key={note.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#E8BE59]">
                          {subjectDisplayName(note.subject)} · {note.chapter}
                        </p>
                        <p className="truncate text-xs font-bold text-[#F4F1E8] sm:text-sm">
                          {note.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenNotes(note.subject, note.id)}
                        className="min-h-[36px] shrink-0 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                      >
                        {t(lang, 'पढ़ें', 'Read')}
                      </button>
                    </div>
                  ))}
                  {myLearning.bookmarkedPyqs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('learning');
                        setLearningTab('bookmarks');
                      }}
                      className="flex min-h-[38px] w-full items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50"
                    >
                      <span>
                        {t(lang, 'बुकमार्क किए गए PYQ प्रश्न', 'Bookmarked PYQ Questions')} (
                        {myLearning.bookmarkedPyqs.length})
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#E8BE59]" />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Student Activity History Overview Card */}
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <History className="h-3.5 w-3.5" />
                    <span>{t(lang, 'छात्र गतिविधि इतिहास', 'Student Activity History')}</span>
                  </p>
                  <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                    {t(lang, 'हाल की अध्ययन गतिविधियाँ', 'Recent Study Activity Log')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('learning');
                    setLearningTab('history');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                >
                  <span>{t(lang, 'पूरा इतिहास', 'Full Log')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {myLearning.studyHistory.length === 0 ? (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs leading-6 text-[#959BB0]">
                  <p className="font-semibold text-[#F4F1E8]">
                    {t(lang, 'अभी 0 अध्ययन गतिविधियाँ दर्ज हैं', '0 Study Activities Recorded Yet')}
                  </p>
                  <p className="mt-1">
                    {t(
                      lang,
                      'अध्याय पूर्ण करने, नोट्स बुकमार्क करने या ऑनलाइन टेस्ट देने पर आपकी वास्तविक समयरेखा यहाँ दिखेगी।',
                      'Complete a chapter, bookmark a note, or take a test and your real activity timeline will appear here.'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {myLearning.studyHistory.slice(0, 5).map((item) => {
                    const badge = getHistoryBadge(item);
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className={`rounded border px-1.5 py-0.5 font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="font-semibold text-[#E8BE59]">
                              {subjectDisplayName(item.subject)}
                            </span>
                          </div>
                          <p className="truncate text-xs font-bold text-[#F4F1E8]">
                            {t(lang, item.title_hi, item.title_en)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono-tabular text-[11px]">
                          {typeof item.score_percent === 'number' && (
                            <p className="font-bold text-[#E8BE59]">{item.score_percent}%</p>
                          )}
                          <p className="text-[#959BB0]">
                            {new Date(item.timestamp).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Subject-Wise Progress (All 6 Subjects) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-[#F4F1E8]">
                  {t(lang, 'विषयवार तैयारी प्रगति (सभी 6 विषय)', 'Subject-Wise Progress (All 6 Subjects)')}
                </h2>
                <p className="text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'Hindi, English, Social Science, Science, Mathematics और Art & Drawing की वास्तविक प्रगति',
                    'Real-time chapter completion, tests, and PYQ practice across all 6 UP Board Class 10 subjects'
                  )}
                </p>
              </div>
              {dashboardLoading && (
                <span className="text-xs text-[#959BB0]">
                  {t(lang, 'डेटा सिंक हो रहा है...', 'Syncing progress...')}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {subjects.map((sub) => {
                const sp = subjectProgressList.find((s) => s.subject_id === sub.id) ?? {
                  subject_id: sub.id,
                  total_chapters: chapterTotalsBySubject[sub.id] || 0,
                  completed_chapters: 0,
                  pending_chapters: chapterTotalsBySubject[sub.id] || 0,
                  chapter_percent: 0,
                  tests_attempted: 0,
                  average_score: 0,
                  best_score: 0,
                  notes_bookmarked: 0,
                  pyqs_practiced: 0,
                  pyqs_bookmarked: 0,
                };
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 transition-colors hover:border-[#D9A93E]/60"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-[#F4F1E8]">
                            {t(lang, sub.name_hi, sub.name_en)}
                          </h3>
                          <p className="text-[11px] text-[#959BB0]">
                            {lang === 'hi' ? sub.name_en : sub.name_hi} · {t(lang, `कोड ${sub.code}`, `Code ${sub.code}`)}
                          </p>
                        </div>
                        <span className="rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-1 font-mono-tabular text-xs font-bold text-[#E8BE59]">
                          {sp.chapter_percent}%
                        </span>
                      </div>

                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#071124]">
                        <div
                          className="h-full rounded-full bg-[#D9A93E] transition-all"
                          style={{ width: `${sp.chapter_percent}%` }}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-[11px]">
                        <div>
                          <span className="text-[#959BB0]">{t(lang, 'पूर्ण / शेष अध्याय', 'Done / Pending')}</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-[#F4F1E8]">
                            <span className="text-emerald-300">{sp.completed_chapters}</span> /{' '}
                            <span className="text-amber-300">{sp.pending_chapters}</span>{' '}
                            <span className="text-[#959BB0]">({sp.total_chapters})</span>
                          </p>
                        </div>
                        <div>
                          <span className="text-[#959BB0]">{t(lang, 'टेस्ट औसत / बेस्ट', 'Test Avg / Best')}</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-[#E8BE59]">
                            {sp.tests_attempted > 0
                              ? `${sp.average_score}% / ${sp.best_score}%`
                              : t(lang, 'अभी 0 टेस्ट', '0 Tests')}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#959BB0]">{t(lang, 'दिए गए टेस्ट', 'Tests Taken')}</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-[#F4F1E8]">
                            {sp.tests_attempted}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#959BB0]">{t(lang, 'PYQ व बुकमार्क', 'PYQ & Saved')}</span>
                          <p className="mt-0.5 font-mono-tabular font-semibold text-[#F4F1E8]">
                            {sp.pyqs_practiced} PYQ · {sp.notes_bookmarked + sp.pyqs_bookmarked} ★
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectSubject(sub.id, 'all', 'syllabus')}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{t(lang, `अध्याय (${sp.total_chapters})`, `Chapters (${sp.total_chapters})`)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenNotes(sub.id)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]/60"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>{t(lang, 'नोट्स', 'Notes')}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onSelectSubject(sub.id, 'all', 'books')}
                          className="min-h-[32px] rounded-lg border border-[#1E3766] bg-[#071124] px-2 py-1 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white"
                        >
                          {t(lang, 'पुस्तकें', 'Books')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSubject(sub.id, 'all', 'qa')}
                          className="min-h-[32px] rounded-lg border border-[#1E3766] bg-[#071124] px-2 py-1 font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white"
                        >
                          {t(lang, 'महत्वपूर्ण Q&A', 'Imp. Q&A')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSubject(sub.id, 'all', 'papers')}
                          className="min-h-[32px] rounded-lg border border-[#1E3766] bg-[#071124] px-2 py-1 font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                        >
                          {t(lang, 'PYQ 16–25', 'PYQ 16–25')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Quick Shortcuts Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setActiveTab('test_history')}
              className="flex items-center justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left hover:border-[#D9A93E]/60"
            >
              <div>
                <p className="text-xs font-semibold text-[#E8BE59]">{t(lang, 'टेस्ट इतिहास', 'Test History')}</p>
                <p className="mt-0.5 text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'टेस्ट इतिहास व व्याख्या देखें', 'View Test History & Review')}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#E8BE59]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('graphs')}
              className="flex items-center justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left hover:border-[#D9A93E]/60"
            >
              <div>
                <p className="text-xs font-semibold text-[#E8BE59]">{t(lang, 'प्रदर्शन ग्राफ़', 'Performance Graphs')}</p>
                <p className="mt-0.5 text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'साप्ताहिक, मासिक व स्कोर ग्राफ़', 'Weekly, Monthly & Score Charts')}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#E8BE59]" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="flex items-center justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left hover:border-[#D9A93E]/60"
            >
              <div>
                <p className="text-xs font-semibold text-[#E8BE59]">{t(lang, 'मेरी प्रोफ़ाइल', 'Student Profile')}</p>
                <p className="mt-0.5 text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'फ़ोटो, नाम व पासवर्ड सेटिंग्स', 'Photo, Name & Password Settings')}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 text-[#E8BE59]" />
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 2: DEDICATED TEST HISTORY (FIRESTORE + SERVER SYNCED)
          ============================================================ */}
      {activeTab === 'test_history' && (
        <TestHistoryView
          lang={lang}
          subjects={subjects}
          user={user}
          embedded
          onRetakeTest={(config) => {
            if (onRetakeTest) {
              onRetakeTest(config);
            } else {
              onOpenTests();
            }
          }}
          onStartFirstTest={onOpenTests}
          onOpenAuth={onOpenAuth}
          onBackToTests={onOpenTests}
        />
      )}

      {/* ============================================================
          TAB 3: MY LEARNING — NOTES, BOOKMARKS, TESTS, PYQ, RESULTS, HISTORY
          ============================================================ */}
      {activeTab === 'learning' && (
        <div className="space-y-6">
          {/* 6 Sub-Tabs Strip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              {
                id: 'notes' as LearningSubTab,
                label: t(lang, 'मेरे नोट्स (My Notes)', 'My Notes'),
                count: dashboardNotes.length,
                icon: FileText,
              },
              {
                id: 'bookmarks' as LearningSubTab,
                label: t(lang, 'मेरे बुकमार्क (Bookmarks)', 'My Bookmarks'),
                count: myLearning.bookmarkedNotes.length + myLearning.bookmarkedPyqs.length,
                icon: BookmarkCheck,
              },
              {
                id: 'tests' as LearningSubTab,
                label: t(lang, 'मेरे टेस्ट (My Tests)', 'My Tests'),
                count: onlineTests.length,
                icon: ClipboardCheck,
              },
              {
                id: 'pyq' as LearningSubTab,
                label: t(lang, 'PYQ अभ्यास (My PYQ)', 'My PYQ Practice'),
                count: myLearning.practicedPyqs.length + myLearning.pyqAttempts.length,
                icon: ScrollText,
              },
              {
                id: 'results' as LearningSubTab,
                label: t(lang, 'मेरे परिणाम (My Results)', 'My Results'),
                count: (testAnalytics?.results.length ?? 0) + attempts.length,
                icon: Trophy,
              },
              {
                id: 'history' as LearningSubTab,
                label: t(lang, 'अध्ययन इतिहास (History)', 'My Study History'),
                count: myLearning.studyHistory.length,
                icon: History,
              },
            ].map((sub) => {
              const Icon = sub.icon;
              const active = learningTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setLearningTab(sub.id)}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                    active
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{sub.label}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-tabular text-[10px] ${
                      active ? 'bg-[#071124]/20 text-[#071124]' : 'bg-[#071124] text-[#E8BE59]'
                    }`}
                  >
                    {sub.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* MY LEARNING -> MY NOTES */}
          {learningTab === 'notes' && (
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#E8BE59]">
                    {t(lang, 'विषय व अध्यायवार अध्ययन सामग्री', 'Subject & Chapter-Wise Study Notes')}
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-[#F4F1E8]">
                    {t(lang, 'मेरे नोट्स (My Notes & Study Material)', 'My Notes & Study Material')}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenNotes(notesSubject)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
                >
                  <FileText className="h-4 w-4" />
                  <span>{t(lang, 'संपूर्ण Notes लाइब्रेरी खोलें', 'Open Full Notes Library')}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setNotesSubject('all')}
                  className={`min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                    notesSubject === 'all'
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({dashboardNotes.length})
                </button>
                {subjects.map((sub) => {
                  const cnt = dashboardNotes.filter((n) => n.subject === sub.id).length;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setNotesSubject(sub.id)}
                      className={`min-h-[36px] shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        notesSubject === sub.id
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                      }`}
                    >
                      {t(lang, sub.name_hi, sub.name_en)} ({cnt})
                    </button>
                  );
                })}
              </div>

              {notesLoading ? (
                <p className="py-6 text-center text-xs text-[#C7C4B8]">
                  {t(lang, 'अध्यायवार नोट्स लोड हो रहे हैं...', 'Loading chapter notes...')}
                </p>
              ) : filteredDashboardNotes.length === 0 ? (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs leading-6 text-[#C7C4B8]">
                  {t(
                    lang,
                    'इस विषय के लिए अभी कोई प्रकाशित अध्याय नोट्स उपलब्ध नहीं हैं। जैसे ही एडमिन नोट्स प्रकाशित करेंगे, वे यहाँ अध्यायवार पढ़ने के लिए दिखाई देंगे।',
                    'No published chapter notes for this subject yet. Once Admin publishes notes, they will appear here organized by chapter for reading.'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredDashboardNotes.map((note) => {
                    const sub = SUBJECT_MAP[note.subject];
                    return (
                      <div
                        key={note.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-[#E8BE59]">
                              {t(lang, sub.name_hi, sub.name_en)} · {note.chapter}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {note.bookmarked && <BookmarkCheck className="h-3.5 w-3.5 text-[#E8BE59]" />}
                              {note.verified ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-950/60 px-1.5 py-0.5 font-semibold text-emerald-300">
                                  <ShieldCheck className="h-3 w-3" /> Verified
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-0.5 rounded bg-sky-950/60 px-1.5 py-0.5 font-semibold text-sky-300">
                                  <Sparkles className="h-3 w-3" /> Sample
                                </span>
                              )}
                            </div>
                          </div>
                          <h3 className="text-sm font-bold text-[#F4F1E8]">{note.title}</h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onOpenNotes(note.subject, note.id)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                          >
                            {note.locked ? <Lock className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
                            <span>{t(lang, 'नोट्स पढ़ें', 'Read Notes')}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* MY LEARNING -> MY BOOKMARKS */}
          {learningTab === 'bookmarks' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Bookmarked Notes */}
              <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#E8BE59]">
                      {t(lang, 'सहेजे गए अध्याय नोट्स', 'Saved Chapter Notes')}
                    </p>
                    <h3 className="text-base font-bold text-[#F4F1E8]">
                      {t(lang, 'बुकमार्क किए गए नोट्स', 'Bookmarked Notes')} ({myLearning.bookmarkedNotes.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNotes('all')}
                    className="text-xs font-semibold text-[#E8BE59] hover:underline"
                  >
                    {t(lang, 'नोट्स खोलें →', 'Browse Notes →')}
                  </button>
                </div>

                {myLearning.bookmarkedNotes.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'अभी आपने कोई नोट्स बुकमार्क नहीं किया है। किसी भी अध्याय नोट्स में बुकमार्क आइकन दबाने पर वह यहाँ सहेजा जाएगा।',
                      'No bookmarked notes yet. Click the bookmark button on any chapter note to save it here for quick revision.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myLearning.bookmarkedNotes.map((note) => (
                      <div
                        key={note.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#E8BE59]">
                            {subjectDisplayName(note.subject)} · {note.chapter}
                          </p>
                          <p className="truncate text-sm font-bold text-[#F4F1E8]">{note.title}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenNotes(note.subject, note.id)}
                          className="min-h-[34px] shrink-0 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          {t(lang, 'पढ़ें', 'Read')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Bookmarked PYQs */}
              <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#E8BE59]">
                      {t(lang, 'सहेजे गए महत्वपूर्ण PYQ', 'Saved Previous Year Questions')}
                    </p>
                    <h3 className="text-base font-bold text-[#F4F1E8]">
                      {t(lang, 'बुकमार्क किए गए PYQ प्रश्न', 'Bookmarked PYQs')} ({myLearning.bookmarkedPyqs.length})
                    </h3>
                  </div>
                  {onOpenPyq && (
                    <button
                      type="button"
                      onClick={onOpenPyq}
                      className="text-xs font-semibold text-[#E8BE59] hover:underline"
                    >
                      {t(lang, 'PYQ बैंक खोलें →', 'Open PYQ Bank →')}
                    </button>
                  )}
                </div>

                {myLearning.bookmarkedPyqs.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'अभी कोई PYQ प्रश्न बुकमार्क नहीं किया गया है। 5-Year PYQ सेक्शन में महत्वपूर्ण प्रश्नों को बुकमार्क करें।',
                      'No bookmarked PYQ questions yet. Bookmark important board questions in the 5-Year PYQ Bank.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myLearning.bookmarkedPyqs.map((q) => (
                      <div
                        key={q.id}
                        className="space-y-1.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#E8BE59]">
                            {subjectDisplayName(q.subject)} · {q.year} · {q.chapter}
                          </span>
                          <span className="font-mono-tabular text-[#959BB0]">{q.marks}M</span>
                        </div>
                        <p className="font-semibold text-[#F4F1E8]">{q.question}</p>
                        {onOpenPyq && (
                          <button
                            type="button"
                            onClick={onOpenPyq}
                            className="inline-flex items-center gap-1 pt-1 text-[11px] font-semibold text-[#F6DC8C] hover:underline"
                          >
                            <span>{t(lang, 'PYQ बैंक में उत्तर देखें →', 'View Answer in PYQ Bank →')}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* MY LEARNING -> MY TESTS */}
          {learningTab === 'tests' && (
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#E8BE59]">
                    {t(lang, 'ऑनलाइन टेस्ट सीरीज़ एवं मॉक परीक्षाएँ', 'Online Test Series & Mock Exams')}
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-[#F4F1E8]">
                    {t(lang, 'मेरे उपलब्ध टेस्ट (My Tests)', 'Available Online Tests')}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenTestHistory && (
                    <button
                      type="button"
                      onClick={onOpenTestHistory}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                    >
                      <History className="h-4 w-4 text-[#E8BE59]" />
                      <span>{t(lang, 'मेरा टेस्ट इतिहास', 'Test History')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenTests}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <ClipboardCheck className="h-4 w-4" />
                    <span>{t(lang, 'ऑनलाइन टेस्ट खोलें', 'Open Online Tests')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {onlineTests.length === 0 ? (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs leading-6 text-[#C7C4B8]">
                  {t(
                    lang,
                    'अभी कोई प्रकाशित ऑनलाइन टेस्ट उपलब्ध नहीं है। आप OMR प्रैक्टिस टेस्ट शुरू करने के लिए ऊपर दिए गए बटन पर क्लिक कर सकते हैं।',
                    'No published online tests yet. Click the button above to open the Test Center and Quick OMR Practice.'
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {onlineTests.map((test) => (
                    <div
                      key={test.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[#E8BE59]">
                            {subjectDisplayName(test.subject)} · {getOnlineTestCategoryLabel(test.category, lang)}
                          </span>
                          <span className="font-mono-tabular text-[#959BB0]">
                            {test.question_count} Q · {test.total_marks}M · {test.duration_minutes}m
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[#F4F1E8]">{test.title}</h3>
                        {test.description && (
                          <p className="line-clamp-2 text-xs text-[#959BB0]">{test.description}</p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-[#959BB0]">
                          {test.is_premium ? t(lang, '₹49 प्रीमियम टेस्ट', 'Premium Test') : t(lang, 'फ्री डेमो टेस्ट', 'Free Test')}
                        </span>
                        <button
                          type="button"
                          onClick={onOpenTests}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          {test.locked ? <Lock className="h-3.5 w-3.5" /> : <ClipboardCheck className="h-3.5 w-3.5" />}
                          <span>{t(lang, 'टेस्ट दें', 'Start Test')}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* MY LEARNING -> MY PYQ PRACTICE */}
          {learningTab === 'pyq' && (
            <div className="space-y-6">
              <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#E8BE59]">
                      {t(lang, '5 वर्षों के बोर्ड प्रश्नों का अभ्यास', '5-Year UP Board PYQ Practice')}
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-[#F4F1E8]">
                      {t(lang, 'मेरा PYQ अभ्यास (My PYQ Practice)', 'My PYQ Practice')}
                    </h2>
                  </div>
                  {onOpenPyq && (
                    <button
                      type="button"
                      onClick={onOpenPyq}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      <ScrollText className="h-4 w-4" />
                      <span>{t(lang, '5-Year PYQ बैंक खोलें', 'Open 5-Year PYQ Bank')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {myLearning.practicedPyqs.length === 0 && myLearning.pyqAttempts.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs leading-6 text-[#C7C4B8]">
                    {t(
                      lang,
                      'अभी तक कोई PYQ प्रश्न हल या चिह्नित नहीं किया गया है। 5-Year PYQ सेक्शन में प्रश्न हल करते ही आपका अभ्यास रिकॉर्ड यहाँ जुड़ जाएगा।',
                      'No PYQ practice recorded yet. Practice questions or take a PYQ test in the 5-Year PYQ Bank to track your progress here.'
                    )}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {myLearning.pyqAttempts.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-bold text-[#F4F1E8]">
                          {t(lang, 'PYQ प्रैक्टिस टेस्ट परिणाम', 'PYQ Practice Test Results')}
                        </h3>
                        <div className="overflow-x-auto rounded-xl border border-[#1E3766] bg-[#071124]">
                          <table className="w-full min-w-[500px] text-left text-xs">
                            <thead className="border-b border-[#1E3766] text-[#959BB0]">
                              <tr>
                                <th className="px-4 py-3 font-semibold">{t(lang, 'विषय', 'Subject')}</th>
                                <th className="px-4 py-3 font-semibold">{t(lang, 'वर्ष', 'Year')}</th>
                                <th className="px-4 py-3 font-semibold">{t(lang, 'अंक', 'Score')}</th>
                                <th className="px-4 py-3 font-semibold">{t(lang, 'प्रतिशत', 'Percent')}</th>
                                <th className="px-4 py-3 font-semibold">{t(lang, 'तिथि', 'Date')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1E3766]/70">
                              {myLearning.pyqAttempts.map((pa) => (
                                <tr key={pa.id} className="text-[#E6E2D6]">
                                  <td className="px-4 py-3 font-semibold">{subjectDisplayName(pa.subject)}</td>
                                  <td className="px-4 py-3 font-mono-tabular">{pa.year || t(lang, 'सभी वर्ष', 'All')}</td>
                                  <td className="px-4 py-3 font-mono-tabular">
                                    {pa.correct_count}/{pa.total_questions}
                                  </td>
                                  <td className="px-4 py-3 font-mono-tabular font-bold text-[#E8BE59]">
                                    {pa.score_percent}%
                                  </td>
                                  <td className="px-4 py-3 font-mono-tabular text-[#959BB0]">
                                    {new Date(pa.created_at).toLocaleDateString('hi-IN')}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {myLearning.practicedPyqs.length > 0 && (
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-bold text-[#F4F1E8]">
                          {t(lang, 'अभ्यास किए गए PYQ प्रश्न', 'Practiced PYQ Questions')} ({myLearning.practicedPyqs.length})
                        </h3>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {myLearning.practicedPyqs.map((q) => (
                            <div
                              key={q.id}
                              className="space-y-1 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs"
                            >
                              <p className="text-[11px] font-semibold text-[#E8BE59]">
                                {subjectDisplayName(q.subject)} · {q.year} · {q.chapter}
                              </p>
                              <p className="font-semibold text-[#F4F1E8]">{q.question}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* MY LEARNING -> MY RESULTS (Online Test Series + Detailed Review + Quick OMR Attempts) */}
          {learningTab === 'results' && (
            <div className="space-y-6">
              {/* Online Test Series Results */}
              <section className="space-y-5 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                      <BarChart3 className="h-4 w-4" />
                      <span>{t(lang, 'ऑनलाइन टेस्ट सीरीज़ परिणाम एवं विस्तृत व्याख्या', 'Online Test Series Results & Analysis')}</span>
                    </p>
                    <h2 className="mt-0.5 text-xl font-bold text-[#F4F1E8]">
                      {t(lang, 'मेरे ऑनलाइन टेस्ट परिणाम', 'My Online Test Results')}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenTestHistory && (
                      <button
                        type="button"
                        onClick={onOpenTestHistory}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                      >
                        <History className="h-4 w-4 text-[#E8BE59]" />
                        <span>{t(lang, 'पूर्ण टेस्ट इतिहास पेज', 'Full Test History')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenTests}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      <span>{t(lang, 'नया ऑनलाइन टेस्ट दें', 'Take Online Test')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* 4 Online Test Summary Cards */}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                    <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                      <Trophy className="h-3.5 w-3.5 text-[#E8BE59]" />
                      <span>{t(lang, 'सर्वश्रेष्ठ स्कोर', 'Best Score')}</span>
                    </p>
                    <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
                      {testAnalytics?.summary.best_score ?? 0}%
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                    <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
                      <Award className="h-3.5 w-3.5 text-emerald-300" />
                      <span>{t(lang, 'औसत स्कोर', 'Average Score')}</span>
                    </p>
                    <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
                      {testAnalytics?.summary.average_score ?? 0}%
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                    <p className="text-xs text-[#959BB0]">{t(lang, 'कुल ऑनलाइन टेस्ट', 'Online Tests Taken')}</p>
                    <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
                      {testAnalytics?.summary.total_tests ?? 0}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                    <p className="text-xs text-[#959BB0]">{t(lang, 'सटीकता (Accuracy)', 'Overall Accuracy')}</p>
                    <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-sky-300">
                      {testAnalytics?.summary.overall_accuracy ?? 0}%
                    </p>
                    {testAnalytics && testAnalytics.summary.total_tests > 0 && (
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#959BB0]">
                        ✓{testAnalytics.summary.total_correct} · ✕{testAnalytics.summary.total_wrong} · ○{testAnalytics.summary.total_unattempted}
                      </p>
                    )}
                  </div>
                </div>

                {analyticsLoading ? (
                  <p className="py-5 text-center text-xs text-[#C7C4B8]">
                    {t(lang, 'आपका टेस्ट इतिहास लोड हो रहा है...', 'Loading your test history...')}
                  </p>
                ) : !testAnalytics || testAnalytics.results.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs leading-6 text-[#C7C4B8]">
                    {t(
                      lang,
                      'अभी तक किसी ऑनलाइन टेस्ट सीरीज़ का परिणाम दर्ज नहीं है। पहला ऑनलाइन टेस्ट देते ही आपका स्कोर व विस्तृत व्याख्या यहाँ सुरक्षित हो जाएगी।',
                      'No Online Test Series results recorded yet. Complete your first online test to inspect scores and detailed explanations here.'
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#1E3766] bg-[#071124]">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="border-b border-[#1E3766] text-[#959BB0]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'टेस्ट का नाम', 'Test Title')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'श्रेणी / विषय', 'Category / Subject')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'अंक', 'Marks')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'प्रतिशत', 'Percent')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'तिथि', 'Date')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'विश्लेषण', 'Analysis')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E3766]/70">
                        {testAnalytics.results.map((r) => (
                          <tr key={r.id} className="text-[#E6E2D6]">
                            <td className="px-4 py-3 font-semibold text-[#F4F1E8]">{r.test_title}</td>
                            <td className="px-4 py-3 text-[#C7C4B8]">
                              <span>{getOnlineTestCategoryLabel(r.category, lang)}</span>
                              <span className="mx-1 text-[#959BB0]">·</span>
                              <span>{subjectDisplayName(r.subject)}</span>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular">
                              {r.obtained_marks}/{r.total_marks}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular font-bold text-[#E8BE59]">{r.percentage}%</td>
                            <td className="px-4 py-3 font-mono-tabular text-[#959BB0]">
                              {new Date(r.created_at).toLocaleDateString('hi-IN')}
                            </td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => setSelectedReviewResult(r)}
                                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-2.5 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>{t(lang, 'व्याख्या देखें', 'Review')}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Quick OMR Practice Attempts */}
              <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#F4F1E8]">
                    {t(lang, 'क्विक OMR प्रैक्टिस परिणाम', 'Quick OMR Practice Attempts')}
                  </h3>
                  <button
                    type="button"
                    onClick={onOpenTests}
                    className="inline-flex min-h-[34px] items-center gap-1.5 text-xs font-semibold text-[#E8BE59] hover:underline"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>{t(lang, 'नया टेस्ट दें', 'Take New Test')}</span>
                  </button>
                </div>

                {attempts.length === 0 ? (
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#C7C4B8]">
                    {t(
                      lang,
                      'अभी तक कोई क्विक OMR टेस्ट नहीं दिया गया है। पहला प्रैक्टिस टेस्ट शुरू करें!',
                      'No Quick OMR test attempts recorded yet. Take your first practice test!'
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#1E3766] bg-[#071124]">
                    <table className="w-full min-w-[520px] text-left text-xs">
                      <thead className="border-b border-[#1E3766] text-[#959BB0]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'परीक्षा प्रकार', 'Test Type')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'विषय', 'Subject')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'अंक', 'Score')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'प्रतिशत', 'Percent')}</th>
                          <th className="px-4 py-3 font-semibold">{t(lang, 'तिथि', 'Date')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E3766]/70">
                        {attempts.map((a) => (
                          <tr key={a.id} className="text-[#E6E2D6]">
                            <td className="px-4 py-3 font-medium">
                              {a.test_type === 'mock'
                                ? t(lang, 'फुल मॉक टेस्ट', 'Full Mock Test')
                                : t(lang, 'अध्याय प्रैक्टिस', 'Chapter Practice')}
                            </td>
                            <td className="px-4 py-3">{subjectDisplayName(a.subject_id)}</td>
                            <td className="px-4 py-3 font-mono-tabular">
                              {a.correct_count}/{a.total_questions}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular font-semibold text-[#E8BE59]">
                              {a.score_percent}%
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[#959BB0]">
                              {new Date(a.created_at).toLocaleDateString('hi-IN')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* MY LEARNING -> MY STUDY HISTORY */}
          {learningTab === 'history' && (
            <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <CalendarClock className="h-3.5 w-3.5" />
                    <span>{t(lang, 'आपकी वास्तविक अध्ययन समयरेखा', 'Your Real Chronological Activity Log')}</span>
                  </p>
                  <h2 className="mt-0.5 text-xl font-bold text-[#F4F1E8]">
                    {t(lang, 'मेरा अध्ययन इतिहास (My Study History)', 'My Study History')}
                  </h2>
                </div>
              </div>

              {myLearning.studyHistory.length === 0 ? (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs leading-6 text-[#C7C4B8]">
                  {t(
                    lang,
                    'अभी तक कोई अध्ययन गतिविधि दर्ज नहीं है। जैसे ही आप कोई अध्याय पूर्ण करेंगे, नोट्स बुकमार्क करेंगे, PYQ अभ्यास करेंगे या टेस्ट देंगे, आपका वास्तविक इतिहास यहाँ क्रम से दिखाई देगा।',
                    'No study activity recorded yet. Complete a chapter, bookmark notes, practice PYQs, or take a test and your real timeline will appear here.'
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {myLearning.studyHistory.map((item) => {
                    const badge = getHistoryBadge(item);
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className={`rounded-md border px-2 py-0.5 font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="font-semibold text-[#E8BE59]">
                              {subjectDisplayName(item.subject)}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-[#F4F1E8]">
                            {t(lang, item.title_hi, item.title_en)}
                          </p>
                          <p className="text-xs text-[#959BB0]">
                            {t(lang, item.subtitle_hi, item.subtitle_en)}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
                          {typeof item.score_percent === 'number' && (
                            <span className="rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2.5 py-0.5 font-mono-tabular text-xs font-bold text-[#E8BE59]">
                              {item.score_percent}%
                            </span>
                          )}
                          <span className="font-mono-tabular text-[11px] text-[#959BB0]">
                            {new Date(item.timestamp).toLocaleString('hi-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ============================================================
          TAB: MY PERFORMANCE (COMPLETE STUDENT ANALYTICS SYSTEM)
          ============================================================ */}
      {activeTab === 'performance' && (
        <StudentPerformanceAnalyticsView
          lang={lang}
          subjects={subjects}
          overview={overview}
          subjectProgress={subjectProgressList}
          allTests={mergedAllTests}
          weekly={dashboardFull?.graphs.weekly ?? []}
          monthly={dashboardFull?.graphs.monthly ?? []}
          weeklyReport={performanceAnalytics.weeklyReport}
          monthlyReport={performanceAnalytics.monthlyReport}
          weakChapters={performanceAnalytics.weakChapters}
          strongChapters={performanceAnalytics.strongChapters}
          testScores={dashboardFull?.graphs.testScores ?? []}
          onlineTestResults={testAnalytics?.results ?? []}
          loading={dashboardLoading}
          onSelectSubject={onSelectSubject}
          onOpenTests={onOpenTests}
          onOpenFullHistory={() => setActiveTab('test_history')}
          onSelectReviewResult={(result) => setSelectedReviewResult(result)}
        />
      )}

      {/* ============================================================
          TAB: PRIVATE SMART STUDY PLANNER (FIREBASE + SERVER SYNCED)
          ============================================================ */}
      {activeTab === 'planner' && (
        <StudentStudyPlannerView
          lang={lang}
          subjects={subjects}
          user={user}
          onSelectSubject={onSelectSubject}
        />
      )}

      {/* ============================================================
          TAB 2C: AI DOUBT SOLVING SYSTEM (GEMINI + PRIVATE HISTORY)
          ============================================================ */}
      {activeTab === 'doubt_solver' && (
        <AiDoubtSolverView
          lang={lang}
          subjects={subjects}
          user={user}
          embedded
          onOpenAuth={onOpenAuth}
          onOpenSubscription={onOpenSubscription}
        />
      )}

      {/* ============================================================
          TAB 3: PERFORMANCE GRAPHS (WEEKLY, MONTHLY, SUBJECT-WISE, TEST SCORE)
          ============================================================ */}
      {activeTab === 'graphs' && (
        <StudentPerformanceGraphs
          lang={lang}
          subjects={subjects}
          weekly={dashboardFull?.graphs.weekly ?? []}
          monthly={dashboardFull?.graphs.monthly ?? []}
          subjectProgress={subjectProgressList}
          testScores={dashboardFull?.graphs.testScores ?? []}
          onOpenTests={onOpenTests}
        />
      )}

      {/* ============================================================
          TAB 4: STUDENT PROFILE & ACCOUNT SETTINGS
          ============================================================ */}
      {activeTab === 'profile' && (
        <StudentProfileSection
          lang={lang}
          user={user}
          firestoreProfile={firestoreProfile}
          firestoreProfileLoading={firestoreProfileLoading}
          firestoreProfileError={firestoreProfileError}
          onFirestoreProfileUpdated={(updatedDoc) => setFirestoreProfile(updatedDoc)}
          onUserUpdated={(updated) => {
            if (onUserUpdated) onUserUpdated(updated);
          }}
          onOpenSubscription={onOpenSubscription}
          onLogout={onLogout}
        />
      )}

      {/* Detailed Review Modal for a Selected Past Online Test Result */}
      {selectedReviewResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030916]/85 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830]">
            <div className="flex items-center justify-between gap-3 border-b border-[#1E3766] px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold text-[#E8BE59]">
                  {getOnlineTestCategoryLabel(selectedReviewResult.category, lang)} ·{' '}
                  {selectedReviewResult.obtained_marks}/{selectedReviewResult.total_marks} ({selectedReviewResult.percentage}%)
                </p>
                <h3 className="text-base font-bold text-[#F4F1E8]">{selectedReviewResult.test_title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReviewResult(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 border-b border-[#1E3766] bg-[#071124] px-5 py-3 text-center text-xs sm:grid-cols-5">
              <div>
                <p className="font-mono-tabular font-bold text-[#E8BE59]">
                  {selectedReviewResult.obtained_marks} / {selectedReviewResult.total_marks}
                </p>
                <p className="text-[11px] text-[#959BB0]">{t(lang, 'कुल अंक', 'Total Marks')}</p>
              </div>
              <div>
                <p className="font-mono-tabular font-bold text-emerald-300">{selectedReviewResult.correct_count}</p>
                <p className="text-[11px] text-[#959BB0]">{t(lang, 'सही', 'Correct')}</p>
              </div>
              <div>
                <p className="font-mono-tabular font-bold text-rose-300">{selectedReviewResult.wrong_count}</p>
                <p className="text-[11px] text-[#959BB0]">{t(lang, 'गलत', 'Wrong')}</p>
              </div>
              <div>
                <p className="font-mono-tabular font-bold text-[#C7C4B8]">{selectedReviewResult.unattempted_count}</p>
                <p className="text-[11px] text-[#959BB0]">{t(lang, 'अनुत्तरित', 'Skipped')}</p>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <p className="font-mono-tabular font-bold text-[#E8BE59]">{selectedReviewResult.percentage}%</p>
                <p className="text-[11px] text-[#959BB0]">{t(lang, 'प्रतिशत', 'Score')}</p>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {selectedReviewResult.review.map((item, idx) => {
                const optionKeys: ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];
                const selIdx = optionKeys.indexOf(item.selected_option as 'A' | 'B' | 'C' | 'D');
                const corIdx = optionKeys.indexOf(item.correct_option as 'A' | 'B' | 'C' | 'D');
                const selText =
                  selIdx >= 0 && Array.isArray(item.options)
                    ? formatBilingualOption(item.options[selIdx] || '', lang)
                    : '';
                const corText =
                  corIdx >= 0 && Array.isArray(item.options)
                    ? formatBilingualOption(item.options[corIdx] || '', lang)
                    : '';
                return (
                  <div key={item.question_id} className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-bold text-[#E8BE59]">Q{item.question_order || idx + 1}</span>
                      {item.status === 'correct' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {t(lang, 'सही', 'Correct')} (+{item.marks_awarded})
                        </span>
                      )}
                      {item.status === 'wrong' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                          <XCircle className="h-3.5 w-3.5" /> {t(lang, 'गलत', 'Wrong')} ({item.marks_awarded})
                        </span>
                      )}
                      {item.status === 'unattempted' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#C7C4B8]">
                          <HelpCircle className="h-3.5 w-3.5" /> {t(lang, 'अनुत्तरित', 'Skipped')}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm font-semibold text-[#F4F1E8]">
                      {formatBilingualQuestion(item.question, lang)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 font-semibold">
                      <span
                        className={`rounded-lg border px-2 py-0.5 ${
                          item.status === 'correct'
                            ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200'
                            : item.status === 'wrong'
                              ? 'border-rose-500/60 bg-rose-950/45 text-rose-200'
                              : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8]'
                        }`}
                      >
                        {t(lang, 'आपका उत्तर:', 'Your Answer:')}{' '}
                        {item.selected_option
                          ? selText
                            ? `${item.selected_option}. ${selText}`
                            : item.selected_option
                          : t(lang, 'छोड़ा गया', 'Skipped')}
                      </span>
                      <span className="rounded-lg border border-emerald-500/60 bg-emerald-950/45 px-2 py-0.5 text-emerald-200">
                        {t(lang, 'सही उत्तर:', 'Correct Answer:')}{' '}
                        {corText ? `${item.correct_option}. ${corText}` : item.correct_option}
                      </span>
                    </div>
                    {item.explanation && (
                      <p className="mt-2 whitespace-pre-line rounded-lg border border-[#1E3766] bg-[#0B1830] p-2.5 leading-5 text-[#D9D6CA]">
                        <strong className="text-[#E8BE59]">{t(lang, 'व्याख्या:', 'Explanation:')}</strong>{' '}
                        {formatBilingualExplanation(item.explanation, lang)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Student Activation List + Admin Logout (or Student Logout) */}
      {isAdminUser ? (
        <DashboardAdminBottomSection
          system={adminSystem}
          lang={lang}
          onLogout={onLogout}
        />
      ) : (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-sm font-extrabold text-white transition-colors hover:bg-rose-500"
          >
            <LogOut className="h-5 w-5 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      )}
    </div>
  );
}
