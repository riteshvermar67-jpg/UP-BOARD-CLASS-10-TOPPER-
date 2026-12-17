/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Home,
  LayoutDashboard,
  Phone,
  Search,
} from 'lucide-react';
import type {
  AdminPdfUploadPreset,
  DifficultyFilter,
  Language,
  OnlineTestEngineMode,
  ProgressEntry,
  SubjectId,
  SubjectMeta,
  SubscriptionConfig,
  TestAttempt,
  UserProfile,
} from './types.ts';
import {
  APP_BRAND,
  APP_BRAND_OWNER,
  ACADEMIC_SESSION,
  SUBJECTS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
  SUPPORT_PHONE,
  SUPPORT_PHONE_TEL,
} from './data/syllabus.ts';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { apiRequest, getAuthToken, isManualAuthInProgress, setAuthToken, t } from './lib/api.ts';
import { auth } from './firebase.ts';
import { ensureStudentDocInFirestore, isFirebaseStudentReady } from './lib/firestoreSync.ts';
import { BrandLogo } from './components/BrandLogo.tsx';
import { SplashScreen } from './components/SplashScreen.tsx';
import { HomeView } from './components/HomeView.tsx';
import { SubjectDetailView } from './components/SubjectDetailView.tsx';
import { BoardPapersView } from './components/BoardPapersView.tsx';
import { PyqView } from './components/PyqView.tsx';
import { NotesView } from './components/NotesView.tsx';
import { ImportantQuestionsView } from './components/ImportantQuestionsView.tsx';
import { McqBankView } from './components/McqBankView.tsx';
import { TestsView, type QuestionCountOption } from './components/TestsView.tsx';
import { TestHistoryView, type RetakeTestConfig } from './components/TestHistoryView.tsx';
import { SearchView } from './components/SearchView.tsx';
import { SubscriptionView } from './components/SubscriptionView.tsx';
import { StudentDashboardView } from './components/StudentDashboardView.tsx';
import { AiDoubtSolverView } from './components/AiDoubtSolverView.tsx';
import { AuthView } from './components/AuthView.tsx';
import { AdminDashboardView } from './components/AdminDashboardView.tsx';
import { BookLibraryView } from './components/BookLibraryView.tsx';
import { ContactUsView } from './components/ContactUsView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';

type AppPage =
  | 'home'
  | 'library'
  | 'subject'
  | 'notes'
  | 'important_questions'
  | 'mcq_bank'
  | 'pyq'
  | 'papers'
  | 'tests'
  | 'test_history'
  | 'doubt_solver'
  | 'search'
  | 'subscription'
  | 'contact'
  | 'dashboard'
  | 'auth'
  | 'admin';

type SubjectDeepTab = 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers';

interface OverviewResponse {
  subjects?: SubjectMeta[];
  stats: {
    totalChapters: number;
    totalMaterials: number;
    totalMcqs: number;
    totalBoardPapers: number;
    bySubject: { subject_id: string; chapter_count: number }[];
    mcqsBySubject: { subject_id: string; count: number }[];
  };
  subscription: SubscriptionConfig;
  user: UserProfile | null;
}

export default function App() {
  // Show animated branding splash screen once per app launch (and allow manual replay from Footer)
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('topper_splash_seen') !== '1';
    } catch {
      return true;
    }
  });
  // Default language is strictly Hindi as requested
  const [lang, setLang] = useState<Language>('hi');
  const [page, setPage] = useState<AppPage>('home');
  const [activeSubject, setActiveSubject] = useState<SubjectId>('hindi');
  const [subjectPreset, setSubjectPreset] = useState<{
    chapterId: number | 'all';
    tab: SubjectDeepTab;
    nonce: number;
  }>({
    chapterId: 'all',
    tab: 'syllabus',
    nonce: 0,
  });
  const [testPreset, setTestPreset] = useState<{
    subjectId: SubjectId | null;
    chapterId: number | null;
    mode: OnlineTestEngineMode | null;
    questionCount: QuestionCountOption | null;
    difficulty: DifficultyFilter | null;
    section: 'online' | 'history' | 'series';
    nonce: number;
  }>({
    subjectId: null,
    chapterId: null,
    mode: null,
    questionCount: null,
    difficulty: null,
    section: 'online',
    nonce: 0,
  });
  const [notesPreset, setNotesPreset] = useState<{
    subject: SubjectId | 'all';
    noteId: number | null;
    nonce: number;
  }>({
    subject: 'all',
    noteId: null,
    nonce: 0,
  });
  const [adminPdfPreset, setAdminPdfPreset] = useState<AdminPdfUploadPreset | null>(null);
  const [quickSearchQuery, setQuickSearchQuery] = useState('');
  const [authIntent, setAuthIntent] = useState<{ mode: 'login' | 'signup'; premiumPrompt: boolean }>({
    mode: 'login',
    premiumPrompt: false,
  });

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [progress, setProgress] = useState<ProgressEntry[]>([]);
  const [attempts, setAttempts] = useState<TestAttempt[]>([]);
  const overviewReqIdRef = useRef(0);

  const loadOverview = useCallback(async () => {
    const reqId = ++overviewReqIdRef.current;
    try {
      const data = await apiRequest<OverviewResponse>('/api/overview');
      if (reqId !== overviewReqIdRef.current) return;
      setOverview(data);
      setUser((prev) => {
        if (!data.user) {
          return getAuthToken() ? prev : null;
        }
        if (prev && prev.id === data.user.id) {
          return {
            ...data.user,
            firebase_uid: data.user.firebase_uid || prev.firebase_uid,
            name: data.user.name || prev.name,
            phone: data.user.phone || prev.phone,
            photo_url: data.user.photo_url || prev.photo_url,
            class_name: data.user.class_name || prev.class_name,
          };
        }
        return data.user;
      });
    } catch {
      // ignore initial transient error
    } finally {
      if (reqId === overviewReqIdRef.current) {
        setAuthChecked(true);
      }
    }
  }, []);

  const loadDashboard = useCallback(async (currentUser: UserProfile | null) => {
    if (!currentUser || currentUser.role === 'admin') {
      setProgress([]);
      setAttempts([]);
      return;
    }
    try {
      const data = await apiRequest<{ progress: ProgressEntry[]; attempts: TestAttempt[] }>('/api/dashboard');
      setProgress(data.progress || []);
      setAttempts(data.attempts || []);
    } catch {
      // ignore if session expired
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Restore permanent Firebase Auth session across reloads if local session token is absent
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !isFirebaseStudentReady(fbUser)) {
        setAuthChecked(true);
        return;
      }
      if (getAuthToken() || isManualAuthInProgress()) {
        setAuthChecked(true);
        return;
      }
      try {
        const idToken = await fbUser.getIdToken();
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({ idToken, mode: 'auto' }),
        });
        setAuthToken(res.token);
        setUser(res.user);
        if (res.user.role !== 'admin') {
          void ensureStudentDocInFirestore(fbUser).catch(() => {});
        }
        loadOverview();
      } catch {
        // ignore silent background restore failure
      } finally {
        setAuthChecked(true);
      }
    });
    return () => unsubscribe();
  }, [loadOverview]);

  useEffect(() => {
    loadDashboard(user);
  }, [user, loadDashboard]);

  const chapterTotalsBySubject = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of overview?.stats.bySubject || []) {
      map[item.subject_id] = item.chapter_count;
    }
    return map;
  }, [overview]);

  const liveSubjects = useMemo<SubjectMeta[]>(
    () => (overview?.subjects && overview.subjects.length === 6 ? overview.subjects : SUBJECTS),
    [overview?.subjects]
  );

  const navigate = (nextPage: AppPage) => {
    if (nextPage === 'dashboard' && !user) {
      setAuthIntent({ mode: 'login', premiumPrompt: false });
      setPage('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (nextPage === 'dashboard' && user?.role === 'admin') {
      setPage('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openSubject = (
    subjectId: SubjectId,
    chapterId: number | 'all' = 'all',
    tab: SubjectDeepTab = 'syllabus'
  ) => {
    setActiveSubject(subjectId);
    setSubjectPreset((prev) => ({
      chapterId,
      tab,
      nonce: prev.nonce + 1,
    }));
    navigate('subject');
  };

  const openNotes = (subject: SubjectId | 'all' = 'all', noteId: number | null = null) => {
    setNotesPreset((prev) => ({
      subject,
      noteId,
      nonce: prev.nonce + 1,
    }));
    navigate('notes');
  };

  const openAdminPdfUpload = (preset: Omit<AdminPdfUploadPreset, 'nonce'>) => {
    setAdminPdfPreset((prev) => ({
      ...preset,
      nonce: (prev?.nonce || 0) + 1,
    }));
    navigate('admin');
  };

  const openAuth = (mode: 'login' | 'signup' = 'login', premiumPrompt = false) => {
    setAuthIntent({ mode, premiumPrompt });
    navigate('auth');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // continue local cleanup
    }
    try {
      await signOut(auth);
    } catch {
      // continue local cleanup
    }
    setAuthToken(null);
    setUser(null);
    setProgress([]);
    setAttempts([]);
    setTestPreset({
      subjectId: null,
      chapterId: null,
      mode: null,
      questionCount: null,
      difficulty: null,
      section: 'online',
      nonce: 0,
    });
    setQuickSearchQuery('');
    setPage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadOverview();
  };

  const handleRetakeTestConfig = (config: RetakeTestConfig) => {
    setTestPreset((prev) => ({
      subjectId: config.subjectId,
      chapterId: config.chapterId,
      mode: config.mode,
      questionCount: config.questionCount,
      difficulty: config.difficulty ?? 'all',
      section: 'online',
      nonce: prev.nonce + 1,
    }));
    navigate('tests');
  };

  const handlePrimaryHeaderAction = () => {
    if (!user) {
      openAuth('login', false);
    } else if (user.role === 'admin') {
      navigate('admin');
    } else if (user.subscription_status !== 'active') {
      navigate('subscription');
    } else {
      navigate('dashboard');
    }
  };

  const primaryActionLabel = !user
    ? t(lang, 'छात्र लॉगिन', 'Student Login')
    : user.role === 'admin'
      ? t(lang, 'सुपर एडमिन', 'Super Admin')
      : user.subscription_status === 'active'
        ? t(lang, 'प्रीमियम खाता', 'Premium Account')
        : t(lang, '₹199 प्रीमियम', '₹199 Premium');

  const handleSplashFinish = useCallback(() => {
    try {
      window.sessionStorage.setItem('topper_splash_seen', '1');
    } catch {
      // ignore storage unavailability
    }
    setShowSplash(false);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#071124] text-[#F4F1E8]">
      <SplashScreen lang={lang} visible={showSplash} onFinish={handleSplashFinish} />

      {/* Top Navigation Bar — Exact 3-Zone Contract on Desktop, Compact 56px on Mobile */}
      <header className="sticky top-0 z-30 h-[56px] border-b border-[#1E3766] bg-[#071124]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-3 px-3 sm:px-6 lg:gap-6">
          {/* Zone 1: Single-line Brand Logo & Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex min-w-0 items-center gap-2 font-display text-[11px] font-bold tracking-tight text-[#F6DC8C] sm:gap-2.5 sm:text-sm lg:text-base"
          >
            <BrandLogo variant="icon" size="sm" />
            <span className="truncate">{APP_BRAND}</span>
          </button>

          {/* Zone 2: Concise single-line text nav links (Desktop & Tablet) */}
          <nav
            className="hidden md:flex min-w-0 items-center gap-3 lg:gap-5 overflow-x-auto text-xs lg:text-sm font-medium text-[#C7C4B8]"
            aria-label={t(lang, 'मुख्य नेविगेशन', 'Primary navigation')}
          >
            {[
              { id: 'home' as AppPage, hi: 'होम', en: 'Home' },
              { id: 'library' as AppPage, hi: 'पुस्तकें', en: 'Books' },
              { id: 'subject' as AppPage, hi: 'विषय', en: 'Subjects' },
              { id: 'notes' as AppPage, hi: 'नोट्स', en: 'Notes' },
              { id: 'pyq' as AppPage, hi: '10 वर्ष PYQ', en: '10-Yr PYQ' },
              { id: 'papers' as AppPage, hi: 'बोर्ड पेपर्स', en: 'Papers' },
              { id: 'tests' as AppPage, hi: 'मॉक टेस्ट', en: 'Tests' },
              { id: 'doubt_solver' as AppPage, hi: 'AI डाउट', en: 'AI Doubt' },
              { id: 'contact' as AppPage, hi: 'संपर्क', en: 'Contact' },
              { id: 'dashboard' as AppPage, hi: 'डैशबोर्ड', en: 'Dashboard' },
            ].map((link) => {
              const active =
                page === link.id || (link.id === 'tests' && page === 'test_history');
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigate(link.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-b-2 border-[#D9A93E] text-[#F6DC8C]'
                      : 'hover:text-white'
                  }`}
                >
                  {t(lang, link.hi, link.en)}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App (when available) + Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="min-h-[38px] rounded-xl bg-[#D9A93E] px-3 lg:px-4 py-1.5 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
            >
              {primaryActionLabel}
            </button>
          </div>
        </div>
      </header>

      <OfflineIndicator lang={lang} />

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 sm:px-6 md:pb-12">
        {page === 'home' && (
          <HomeView
            lang={lang}
            setLang={setLang}
            subjects={liveSubjects}
            stats={overview?.stats || null}
            user={user}
            progress={progress}
            onSelectSubject={openSubject}
            onNavigate={(target) => navigate(target)}
            onQuickSearch={(q) => {
              setQuickSearchQuery(q);
              navigate('search');
            }}
          />
        )}

        {page === 'library' && (
          <BookLibraryView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenSubjectTab={(subjectId, tab, chapterId) =>
              openSubject(subjectId, chapterId ?? 'all', tab)
            }
            onOpenPyq={() => navigate('pyq')}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
            onOpenAdminUpload={openAdminPdfUpload}
          />
        )}

        {page === 'subject' && (
          <SubjectDetailView
            subjectId={activeSubject}
            subjects={liveSubjects}
            initialChapterId={subjectPreset.chapterId}
            initialTab={subjectPreset.tab}
            presetNonce={subjectPreset.nonce}
            lang={lang}
            user={user}
            progress={progress}
            onRefreshProgress={() => loadDashboard(user)}
            onBack={() => navigate('home')}
            onSelectSubject={(nextId) => openSubject(nextId)}
            onLaunchChapterTest={(subjectId, chapterId) => {
              setTestPreset((prev) => ({
                subjectId,
                chapterId,
                mode: 'chapter_wise',
                questionCount: 20,
                difficulty: null,
                section: 'online',
                nonce: prev.nonce + 1,
              }));
              navigate('tests');
            }}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdminUpload={openAdminPdfUpload}
          />
        )}

        {page === 'notes' && (
          <NotesView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            initialSubject={notesPreset.subject}
            initialNoteId={notesPreset.noteId}
            presetNonce={notesPreset.nonce}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
          />
        )}

        {page === 'important_questions' && (
          <ImportantQuestionsView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenChapter={(subjectId, chapterId) => openSubject(subjectId, chapterId, 'syllabus')}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'mcq_bank' && (
          <McqBankView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onLaunchChapterTest={(subjectId, chapterId) => {
              setTestPreset((prev) => ({
                subjectId,
                chapterId,
                mode: 'chapter_wise',
                questionCount: 20,
                difficulty: null,
                section: 'online',
                nonce: prev.nonce + 1,
              }));
              navigate('tests');
            }}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'pyq' && (
          <PyqView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
          />
        )}

        {page === 'papers' && (
          <BoardPapersView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
            onOpenPyq={() => navigate('pyq')}
          />
        )}

        {page === 'tests' && (
          <TestsView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            initialSubjectId={testPreset.subjectId}
            initialChapterId={testPreset.chapterId}
            initialMode={testPreset.mode}
            initialQuestionCount={testPreset.questionCount}
            initialDifficulty={testPreset.difficulty}
            initialSection={testPreset.section}
            presetNonce={testPreset.nonce}
            onTestCompleted={() => loadDashboard(user)}
            onOpenAuth={() => openAuth('login', true)}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAdmin={() => navigate('admin')}
            onOpenTestHistory={() => navigate('test_history')}
            onOpenDashboard={() => navigate('dashboard')}
          />
        )}

        {page === 'test_history' && (
          <TestHistoryView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onRetakeTest={handleRetakeTestConfig}
            onStartFirstTest={() => navigate('tests')}
            onOpenAuth={() => openAuth('login', false)}
            onBackToTests={() => navigate('tests')}
          />
        )}

        {page === 'doubt_solver' && (
          <AiDoubtSolverView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onBack={() => navigate('home')}
            onOpenAuth={() => openAuth('login', false)}
            onOpenSubscription={() => navigate('subscription')}
          />
        )}

        {page === 'search' && (
          <SearchView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            initialQuery={quickSearchQuery}
            onSelectSubject={openSubject}
            onOpenSubscription={() => navigate('subscription')}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'subscription' && (
          <SubscriptionView
            lang={lang}
            user={user}
            config={overview?.subscription || null}
            onUserUpdated={(updated) => {
              setUser(updated);
              loadOverview();
            }}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'contact' && (
          <ContactUsView
            lang={lang}
            onBackHome={() => navigate('home')}
            onOpenSubscription={() => navigate('subscription')}
          />
        )}

        {page === 'dashboard' &&
          (!authChecked ? (
            <div className="mx-auto max-w-md rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
              {t(lang, 'प्रमाणीकरण की जाँच हो रही है...', 'Verifying authentication...')}
            </div>
          ) : !user ? (
            <AuthView
              lang={lang}
              initialMode="login"
              premiumPrompt={false}
              onAuthSuccess={(loggedInUser) => {
                setUser(loggedInUser);
                loadOverview();
                setPage(loggedInUser.role === 'admin' ? 'admin' : 'dashboard');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onOpenAdmin={() => navigate('admin')}
            />
          ) : (
            <StudentDashboardView
              lang={lang}
              setLang={setLang}
              subjects={liveSubjects}
              user={user}
              progress={progress}
              attempts={attempts}
              chapterTotalsBySubject={chapterTotalsBySubject}
              onSelectSubject={openSubject}
              onOpenNotes={openNotes}
              onOpenTests={() => navigate('tests')}
              onOpenTestHistory={() => navigate('test_history')}
              onRetakeTest={handleRetakeTestConfig}
              onOpenPyq={() => navigate('pyq')}
              onOpenSubscription={() => navigate('subscription')}
              onOpenAuth={() => openAuth('login', false)}
              onLogout={handleLogout}
              onUserUpdated={(updated) => {
                setUser(updated);
                void loadOverview();
              }}
            />
          ))}

        {page === 'auth' && (
          <AuthView
            lang={lang}
            initialMode={authIntent.mode}
            premiumPrompt={authIntent.premiumPrompt}
            onAuthSuccess={(loggedInUser) => {
              setUser(loggedInUser);
              setAuthIntent({ mode: 'login', premiumPrompt: false });
              loadOverview();
              setPage(loggedInUser.role === 'admin' ? 'admin' : 'dashboard');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAdmin={() => navigate('admin')}
          />
        )}

        {page === 'admin' && (
          <AdminDashboardView
            lang={lang}
            user={user}
            initialPdfPreset={adminPdfPreset}
            onAdminAuthenticated={(adminUser) => {
              setUser(adminUser);
              loadOverview();
            }}
            onLogout={handleLogout}
            onContentChanged={loadOverview}
          />
        )}
      </main>

      {/* Clean Editorial Footer (Desktop & Scrollable Bottom) */}
      <footer className="border-t border-[#1E3766] bg-[#050C1B] pb-20 md:pb-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 text-xs text-[#959BB0] sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <BrandLogo variant="horizontal" size="md" />
            <p className="mt-2.5">
              {t(
                lang,
                `स्वामित्व एवं संचालन: ${APP_BRAND_OWNER} · UPMSP सत्र ${ACADEMIC_SESSION}`,
                `Brand Owner: ${APP_BRAND_OWNER} · UPMSP Session ${ACADEMIC_SESSION}`
              )}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[#C7C4B8]">
              <a
                href={SUPPORT_PHONE_TEL}
                className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-[#F6DC8C] hover:underline"
              >
                <Phone className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{SUPPORT_PHONE}</span>
              </a>
              <span aria-hidden="true">·</span>
              <span>
                {t(
                  lang,
                  `सभी समस्याओं का समाधान — ${SUPPORT_HOURS_HI}`,
                  `All problems solved — ${SUPPORT_HOURS_EN}`
                )}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => navigate('library')} className="hover:text-[#E8BE59]">
              {t(lang, 'पुस्तक लाइब्रेरी (6 विषय)', '6-Subject Book Library')}
            </button>
            <button type="button" onClick={() => navigate('search')} className="hover:text-[#E8BE59]">
              {t(lang, 'खोजें', 'Search')}
            </button>
            <button type="button" onClick={() => openNotes('all')} className="hover:text-[#E8BE59]">
              {t(lang, 'नोट्स व अध्ययन सामग्री', 'Notes & Study Material')}
            </button>
            <button type="button" onClick={() => navigate('pyq')} className="hover:text-[#E8BE59]">
              {t(lang, '10 Years PYQ (2016–2025)', '10 Years PYQ (2016–2025)')}
            </button>
            <button type="button" onClick={() => navigate('papers')} className="hover:text-[#E8BE59]">
              {t(lang, '10 वर्ष बोर्ड पेपर', '10-Yr Board Papers')}
            </button>
            <button type="button" onClick={() => navigate('test_history')} className="hover:text-[#E8BE59]">
              {t(lang, 'मेरा टेस्ट इतिहास', 'Test History')}
            </button>
            <button type="button" onClick={() => navigate('doubt_solver')} className="hover:text-[#E8BE59]">
              {t(lang, 'AI डाउट सॉल्वर', 'AI Doubt Solver')}
            </button>
            {!user && (
              <button type="button" onClick={() => openAuth('signup', false)} className="hover:text-[#E8BE59]">
                {t(lang, 'छात्र पंजीकरण (Register)', 'Student Registration')}
              </button>
            )}
            <button type="button" onClick={() => navigate('subscription')} className="hover:text-[#E8BE59]">
              {t(lang, '₹199 प्रीमियम योजना', '₹199 Premium Plan')}
            </button>
            <button type="button" onClick={() => navigate('contact')} className="hover:text-[#E8BE59]">
              {t(lang, 'संपर्क करें (Contact Us)', 'Contact Us')}
            </button>
            <button type="button" onClick={() => navigate('admin')} className="hover:text-[#E8BE59]">
              {t(lang, 'सुपर एडमिन / CMS पोर्टल', 'Super Admin / CMS')}
            </button>
            <a
              href="/icons/icon-512x512.png"
              download="up-board-class-10-topper-android-icon-512.png"
              className="hover:text-[#E8BE59]"
            >
              {t(lang, 'Android App Icon', 'Android App Icon')}
            </a>
            <button type="button" onClick={() => setShowSplash(true)} className="hover:text-[#E8BE59]">
              {t(lang, 'Splash Screen', 'Splash Screen')}
            </button>
          </div>
        </div>
      </footer>

      {/* Android Mobile Fixed Bottom Tab Bar (56px height, ≥44px touch targets) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#1E3766] bg-[#071124]/95 backdrop-blur-md pb-safe md:hidden"
        aria-label={t(lang, 'मोबाइल नेविगेशन', 'Mobile navigation')}
      >
        <div className="grid h-14 grid-cols-5 items-center">
          {[
            { id: 'home' as AppPage, icon: Home, hi: 'होम', en: 'Home' },
            { id: 'subject' as AppPage, icon: BookOpen, hi: 'विषय', en: 'Subjects' },
            { id: 'search' as AppPage, icon: Search, hi: 'खोज', en: 'Search' },
            { id: 'tests' as AppPage, icon: ClipboardCheck, hi: 'टेस्ट', en: 'Tests' },
            { id: 'dashboard' as AppPage, icon: LayoutDashboard, hi: 'डैशबोर्ड', en: 'Profile' },
          ].map((item) => {
            const Icon = item.icon;
            const active =
              page === item.id || (item.id === 'tests' && page === 'test_history');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                  active ? 'text-[#E8BE59]' : 'text-[#959BB0]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{t(lang, item.hi, item.en)}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
