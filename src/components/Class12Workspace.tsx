import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  Dna,
  FlaskConical,
  Home,
  Languages,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Search,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import type {
  Class12OverviewResponse,
  Class12PaperItem,
  Class12ProgressItem,
  Class12PyqItem,
  Class12SubjectId,
  Class12SubjectMeta,
  Class12TestAttempt,
} from '../data/class12/types.ts';
import { CLASS12_SUBJECTS, CLASS12_YEARS } from '../data/class12/syllabus.ts';
import { ACADEMIC_SESSION } from '../data/syllabus.ts';
import { apiRequest, setAuthToken, t } from '../lib/api.ts';
import { SUPABASE_PROJECT_REF } from '../lib/supabaseConfig.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SideMenuDrawer } from './SideMenuDrawer.tsx';
import { SecretAdminModeModal } from './SecretAdminModeModal.tsx';
import { PremiumLockModal } from './PremiumLockModal.tsx';
import { AdminDashboardView } from './AdminDashboardView.tsx';
import { Class12HomeView } from './Class12HomeView.tsx';
import {
  Class12ImportantQuestionsView,
  Class12LibraryView,
  Class12McqBankView,
  Class12NotesView,
  Class12PapersView,
} from './Class12LibrarySections.tsx';
import { Class12AiDoubtView } from './Class12AiDoubtView.tsx';
import { Class12SubjectView } from './Class12SubjectView.tsx';
import { AdminInlinePyqYearControls } from './AdminInlinePyqYearControls.tsx';
import { Class12TestsPanel } from './Class12TestsPanel.tsx';
import { ContactUsView } from './ContactUsView.tsx';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from './SupportContactGate.tsx';
import { ClassSwitchButtons } from './ClassSwitchButtons.tsx';
import { DashboardLibraryCountsCard } from './DashboardLibraryCountsCard.tsx';
import {
  DashboardAdminActionButtons,
  DashboardAdminBottomSection,
  DashboardAdminInlinePanels,
  DashboardAdminTopButtons,
  useDashboardAdminSystem,
} from './DashboardAdminSystem.tsx';

type C12Page =
  | 'home'
  | 'subjects'
  | 'subject_detail'
  | 'library'
  | 'notes'
  | 'important_questions'
  | 'mcq_bank'
  | 'pyq'
  | 'papers'
  | 'tests'
  | 'doubt_solver'
  | 'contact'
  | 'search'
  | 'dashboard'
  | 'admin';

interface Props {
  lang: Language;
  onLangChange: (lang: Language) => void;
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile | null) => void;
  onLogout: () => void | Promise<void>;
  onChangeClass: () => void;
  onSwitchClass?: (level: '10' | '12') => void;
  initialPage?: 'home' | 'admin';
  onSwitchAdminClass?: (level: '10' | '12') => void;
  onOpenPrivacy?: () => void;
}

const SUBJECT_ICONS: Record<Class12SubjectId, typeof BookOpen> = {
  hindi: BookOpen,
  english: Languages,
  physics: Atom,
  chemistry: FlaskConical,
  maths: Calculator,
  biology: Dna,
};

export function Class12Workspace({
  lang,
  onLangChange,
  user,
  onUserUpdated,
  onLogout,
  onChangeClass,
  onSwitchClass,
  initialPage = 'home',
  onSwitchAdminClass,
  onOpenPrivacy,
}: Props) {
  const [page, setPage] = useState<C12Page>(initialPage);
  const [menuOpen, setMenuOpen] = useState(false);
  const [premiumModalOpen, setPremiumModalOpen] = useState(false);
  const [secretAdminOpen, setSecretAdminOpen] = useState(false);
  const secretTapTimestampsRef = useRef<number[]>([]);

  const [overview, setOverview] = useState<Class12OverviewResponse | null>(null);
  const [activeSubject, setActiveSubject] = useState<Class12SubjectMeta>(CLASS12_SUBJECTS[0]);
  const [testPresetSubject, setTestPresetSubject] = useState<Class12SubjectId | 'all'>('all');
  const [testPresetChapter, setTestPresetChapter] = useState<number | null>(null);

  const [pyqSubject, setPyqSubject] = useState<Class12SubjectId | 'all'>('all');
  const [pyqYear, setPyqYear] = useState<number | 'all'>('all');
  const [pyqRefreshTick, setPyqRefreshTick] = useState(0);
  const [pyqs, setPyqs] = useState<Class12PyqItem[]>([]);
  const [papers, setPapers] = useState<Class12PaperItem[]>([]);

  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<{
    chapters: any[];
    pyqs: any[];
    materials: any[];
  }>({ chapters: [], pyqs: [], materials: [] });

  const [progress, setProgress] = useState<Class12ProgressItem[]>([]);
  const [attempts, setAttempts] = useState<Class12TestAttempt[]>([]);
  const [adminC12Stats, setAdminC12Stats] = useState<{
    chapters: number;
    testAttempts: number;
    avgScore: number | null;
    mcqs: number;
    qa: number;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<Class12OverviewResponse>(`/api/class12/overview?lang=${lang}`);
      setOverview(data);
    } catch {
      // ignore transient errors
    }
  }, [lang]);

  const isAdminRole = user?.role === 'admin';
  useEffect(() => {
    if (!isAdminRole) {
      setAdminC12Stats(null);
      setSecretAdminOpen(false);
      setPage((prev) => (prev === 'admin' ? 'home' : prev));
    }
  }, [isAdminRole]);

  const adminSystem = useDashboardAdminSystem({
    enabled: isAdminRole && page === 'dashboard',
    classLevel: '12',
    lang,
    fallbackChapterCount: overview?.stats?.totalChapters ?? 0,
    onDataChanged: () => {
      void loadOverview();
    },
  });

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setProgress([]);
      setAttempts([]);
      setAdminC12Stats(null);
      return;
    }
    if (user.role === 'admin') {
      try {
        const [sumRes, anRes] = await Promise.all([
          apiRequest<{ counts: any }>('/api/admin/class12/summary'),
          apiRequest<{ bySubject: any[]; recentAttempts: any[] }>('/api/admin/class12/analytics'),
        ]);
        const recent = anRes?.recentAttempts || [];
        const avg =
          recent.length > 0
            ? Math.round(
                recent.reduce((sum: number, a: any) => sum + Number(a.score_percent || 0), 0) /
                  recent.length
              )
            : null;
        setAdminC12Stats({
          chapters: sumRes?.counts?.chapters ?? overview?.stats?.totalChapters ?? 0,
          testAttempts: sumRes?.counts?.testAttempts ?? recent.length,
          avgScore: avg,
          mcqs: sumRes?.counts?.mcqs ?? overview?.stats?.totalMcqs ?? 0,
          qa: sumRes?.counts?.importantQa ?? sumRes?.counts?.qa ?? overview?.stats?.totalQa ?? 0,
        });
      } catch {
        setAdminC12Stats({
          chapters: overview?.stats?.totalChapters ?? 0,
          testAttempts: 0,
          avgScore: null,
          mcqs: overview?.stats?.totalMcqs ?? 0,
          qa: overview?.stats?.totalQa ?? 0,
        });
      }
      return;
    }
    try {
      const data = await apiRequest<{
        progress: Class12ProgressItem[];
        attempts: Class12TestAttempt[];
      }>('/api/class12/dashboard');
      setProgress(data.progress || []);
      setAttempts(data.attempts || []);
    } catch {
      // ignore
    }
  }, [user, overview?.stats?.totalChapters, overview?.stats?.totalMcqs, overview?.stats?.totalQa]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, user?.role, user?.subscription_status_12]);

  useEffect(() => {
    if (page === 'dashboard' || page === 'home') void loadDashboard();
  }, [page, loadDashboard]);

  useEffect(() => {
    const onPyqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ classLevel?: string }>).detail;
      if (!detail || detail.classLevel === '12') {
        setPyqRefreshTick((n) => n + 1);
      }
    };
    window.addEventListener('topper:pyq-updated', onPyqUpdated);
    return () => window.removeEventListener('topper:pyq-updated', onPyqUpdated);
  }, []);

  useEffect(() => {
    if (page !== 'pyq') return;
    const qs = new URLSearchParams();
    if (pyqSubject !== 'all') qs.set('subject_id', pyqSubject);
    if (pyqYear !== 'all') qs.set('year', String(pyqYear));
    qs.set('t', String(Date.now()));
    void Promise.all([
      apiRequest<{ pyqs: Class12PyqItem[] }>(`/api/class12/pyqs?${qs.toString()}`, {
        cache: 'no-store',
      }),
      apiRequest<{ papers: Class12PaperItem[] }>(`/api/class12/papers?${qs.toString()}`, {
        cache: 'no-store',
      }),
    ])
      .then(([pRes, bRes]) => {
        setPyqs(pRes.pyqs || []);
        setPapers(bRes.papers || []);
      })
      .catch(() => {});
  }, [page, pyqSubject, pyqYear, overview?.has_premium_12, pyqRefreshTick]);

  useEffect(() => {
    if (page !== 'search') return;
    const q = searchQ.trim();
    if (!q) {
      setSearchResults({ chapters: [], pyqs: [], materials: [] });
      return;
    }
    const timer = window.setTimeout(() => {
      void apiRequest<{ chapters: any[]; pyqs: any[]; materials: any[] }>(
        `/api/class12/search?q=${encodeURIComponent(q)}`
      )
        .then(setSearchResults)
        .catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [page, searchQ]);

  // Live unlock polling for Class 12 student activation
  useEffect(() => {
    if (!user || user.role !== 'student' || user.subscription_status_12 === 'active') return;
    const id = window.setInterval(async () => {
      try {
        const res = await apiRequest<{ user: UserProfile | null }>('/api/auth/me');
        if (!res.user) return;
        if (
          res.user.subscription_status_12 !== user.subscription_status_12 ||
          res.user.payment_request_status_12 !== user.payment_request_status_12
        ) {
          onUserUpdated(res.user);
          if (res.user.subscription_status_12 === 'active') {
            setPremiumModalOpen(false);
            void loadOverview();
          }
        }
      } catch {
        // ignore polling error
      }
    }, 6000);
    return () => window.clearInterval(id);
  }, [user, onUserUpdated, loadOverview]);

  const handleSecretFooterTap = () => {
    if (user?.role === 'admin') return;
    const now = Date.now();
    const recent = secretTapTimestampsRef.current.filter((ts) => now - ts < 2500);
    recent.push(now);
    if (recent.length >= 5) {
      secretTapTimestampsRef.current = [];
      setSecretAdminOpen(true);
    } else {
      secretTapTimestampsRef.current = recent;
    }
  };

  const hasPremium12 = Boolean(
    user?.role === 'admin' ||
      user?.subscription_status_12 === 'active' ||
      overview?.has_premium_12
  );
  const subjects = overview?.subjects?.length ? overview.subjects : CLASS12_SUBJECTS;

  const openSubject = (s: Class12SubjectMeta) => {
    setActiveSubject(s);
    setPage('subject_detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (next: C12Page) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071124] text-[#F4F1E8]">
      {/* Top Navigation Bar — Identical Clean 2-Line Header */}
      <header className="sticky top-0 z-30 border-b border-[#1E3766] bg-[#071124]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-2.5 py-2 sm:px-6">
          {/* Line 1: Menu + Full App Title + Lang Toggle + Action */}
          <div className="flex min-h-[42px] items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open Menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F6DC8C] hover:border-[#D9A93E]/60"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('home')}
                className="inline-flex min-w-0 items-center gap-1.5 text-left font-sans text-[11px] font-extrabold leading-[1.2] tracking-tight text-[#F6DC8C] sm:gap-2 sm:text-xs lg:text-sm"
              >
                <BrandLogo variant="icon" size="sm" />
                <span className="whitespace-normal break-words">
                  UP BOARD CLASS 10 &amp; 12 TOPPER
                </span>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="inline-flex items-center rounded-xl border border-[#1E3766] bg-[#0B1830] p-0.5">
                <button
                  type="button"
                  onClick={() => onLangChange('hi')}
                  className={`min-h-[30px] rounded-lg px-2 text-[10px] sm:text-[11px] font-bold ${
                    lang === 'hi' ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#C7C4B8]'
                  }`}
                >
                  हिं
                </button>
                <button
                  type="button"
                  onClick={() => onLangChange('en')}
                  className={`min-h-[30px] rounded-lg px-2 text-[10px] sm:text-[11px] font-bold ${
                    lang === 'en' ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#C7C4B8]'
                  }`}
                >
                  EN
                </button>
              </div>

              {user?.role === 'admin' ? (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="min-h-[34px] shrink-0 whitespace-nowrap rounded-xl bg-[#D9A93E] px-2.5 text-[10px] sm:px-3 sm:text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  Admin Panel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    hasPremium12 ? navigate('dashboard') : setPremiumModalOpen(true)
                  }
                  className="min-h-[34px] shrink-0 whitespace-nowrap rounded-xl bg-[#D9A93E] px-2.5 text-[10px] sm:px-3 sm:text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  {hasPremium12 ? t(lang, 'सक्रिय', 'Active') : '₹49 Premium'}
                </button>
              )}
            </div>
          </div>

          {/* Line 2: Strictly ONLY when Admin Mode is active — zero overlap with Line 1 */}
          {user?.role === 'admin' && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold leading-tight text-white">
              <div className="min-w-0">
                <span className="block break-words">ADMIN MODE ON / Super Admin</span>
                <span className="block text-[10px] font-medium text-emerald-100/90">
                  Connected to: {SUPABASE_PROJECT_REF}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="shrink-0 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-[10px] font-extrabold text-emerald-900 hover:bg-emerald-50"
              >
                Admin Mode Band Karo
              </button>
            </div>
          )}
        </div>
      </header>

      <SideMenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        classLevel="12"
        onChangeClass={() => {
          setPremiumModalOpen(false);
          setMenuOpen(false);
          onChangeClass();
        }}
        onLogout={onLogout}
      />

      <SecretAdminModeModal
        open={secretAdminOpen}
        onClose={() => setSecretAdminOpen(false)}
        onSuccess={(token, adminUser) => {
          setAuthToken(token);
          onUserUpdated(adminUser);
          setSecretAdminOpen(false);
          setPage('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          void loadOverview();
        }}
      />

      <PremiumLockModal
        open={premiumModalOpen}
        lang={lang}
        user={user}
        classLevel="12"
        onClose={() => setPremiumModalOpen(false)}
        onPaymentRequested={() => {
          if (user) {
            onUserUpdated({ ...user, payment_request_status_12: 'pending' });
          }
          void loadOverview();
        }}
      />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-12">
        {/* HOME — Exact Class 10th Full Layout with Class 12th Data */}
        {page === 'home' && (
          <Class12HomeView
            lang={lang}
            subjects={subjects}
            overview={overview}
            user={user}
            progress={progress}
            hasPremium12={hasPremium12}
            onSelectSubject={openSubject}
            onNavigate={(next) => navigate(next)}
            onOpenPremium={() => setPremiumModalOpen(true)}
            onQuickSearch={(q) => {
              setSearchQ(q);
              navigate('search');
            }}
          />
        )}

        {/* DIGITAL BOOK LIBRARY (Class 12th) */}
        {page === 'library' && (
          <Class12LibraryView
            lang={lang}
            subjects={subjects}
            hasPremium12={hasPremium12}
            onBack={() => navigate('home')}
            onOpenPremium={() => setPremiumModalOpen(true)}
            onSelectSubject={openSubject}
          />
        )}

        {/* CHAPTER NOTES & STUDY MATERIAL (Class 12th) */}
        {page === 'notes' && (
          <Class12NotesView
            lang={lang}
            subjects={subjects}
            hasPremium12={hasPremium12}
            onBack={() => navigate('home')}
            onOpenPremium={() => setPremiumModalOpen(true)}
          />
        )}

        {/* IMPORTANT QUESTIONS BANK (Class 12th) */}
        {page === 'important_questions' && (
          <Class12ImportantQuestionsView
            lang={lang}
            subjects={subjects}
            hasPremium12={hasPremium12}
            onBack={() => navigate('home')}
            onOpenPremium={() => setPremiumModalOpen(true)}
          />
        )}

        {/* MCQ PRACTICE BANK (Class 12th) */}
        {page === 'mcq_bank' && (
          <Class12McqBankView
            lang={lang}
            subjects={subjects}
            hasPremium12={hasPremium12}
            onBack={() => navigate('home')}
            onOpenPremium={() => setPremiumModalOpen(true)}
          />
        )}

        {/* PREVIOUS 5 YEARS BOARD PAPERS (Class 12th) */}
        {page === 'papers' && (
          <Class12PapersView
            lang={lang}
            subjects={subjects}
            hasPremium12={hasPremium12}
            onBack={() => navigate('home')}
            onOpenPremium={() => setPremiumModalOpen(true)}
            onOpenPyq={(sid, yr) => {
              setPyqSubject(sid);
              setPyqYear(yr);
              navigate('pyq');
            }}
          />
        )}

        {/* AI DOUBT SOLVER (Class 12th) */}
        {page === 'doubt_solver' && (
          <Class12AiDoubtView
            lang={lang}
            subjects={subjects}
            user={user}
            onBack={() => navigate('home')}
            onOpenImportantQa={() => navigate('important_questions')}
          />
        )}

        {/* CONTACT US */}
        {page === 'contact' && (
          <ContactUsView
            lang={lang}
            onBackHome={() => navigate('home')}
            onOpenSubscription={() => setPremiumModalOpen(true)}
          />
        )}

        {/* SUBJECTS LIST */}
        {page === 'subjects' && (
          <div className="space-y-4">
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'Class 12th — सभी 6 विषय', 'Class 12th — All 6 Subjects')}
            </h1>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => {
                const Icon = SUBJECT_ICONS[s.id] || BookOpen;
                const chStat = overview?.stats?.bySubject?.find((b) => b.subject_id === s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openSubject(s)}
                    className="flex w-full min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-all hover:border-[#D9A93E]/70"
                  >
                    <div className="flex w-full items-start justify-between gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/45 bg-[#071124] text-[#E8BE59]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1 text-[10px] font-bold text-white">
                        {hasPremium12 ? 'UNLOCKED' : 'Ch 1 FREE'}
                      </span>
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-sans text-lg font-extrabold leading-snug text-[#F4F1E8] break-words">
                        {lang === 'en' ? s.name_en : s.name_hi}
                      </h2>
                      <p className="font-sans text-xs leading-relaxed text-[#C7C4B8] break-words">
                        {lang === 'en' ? s.tagline_en : s.tagline_hi}
                      </p>
                    </div>
                    <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] pt-3 text-xs">
                      <span className="font-semibold text-[#E8BE59]">
                        {chStat
                          ? t(lang, `${chStat.chapter_count} अध्याय`, `${chStat.chapter_count} Chapters`)
                          : `Code ${s.code}`}
                      </span>
                      <span className="shrink-0 whitespace-nowrap rounded-lg bg-[#D9A93E] px-3 py-1.5 font-extrabold text-[#071124]">
                        {t(lang, 'खोलें →', 'Open →')}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* SUBJECT DETAIL */}
        {page === 'subject_detail' && (
          <Class12SubjectView
            lang={lang}
            subject={activeSubject}
            hasPremium12={hasPremium12}
            isAdmin={user?.role === 'admin'}
            completedChapterIds={progress
              .filter((p) => p.completed_notes || p.completed_book)
              .map((p) => p.chapter_id)}
            onProgressChanged={() => void loadDashboard()}
            onBack={() => navigate('subjects')}
            onOpenPremium={() => setPremiumModalOpen(true)}
            onStartChapterTest={(chapterId) => {
              setTestPresetSubject(activeSubject.id);
              setTestPresetChapter(chapterId);
              navigate('tests');
            }}
          />
        )}

        {/* 5-YEAR PYQ & PAPERS */}
        {page === 'pyq' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
              <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
                {t(lang, '5 वर्ष PYQ एवं बोर्ड पेपर (2022–2026)', '5-Year PYQ & Papers (2022–2026)')}
              </h1>
              <div className="mt-4 flex flex-wrap gap-3">
                <select
                  value={pyqSubject}
                  onChange={(e) => setPyqSubject(e.target.value as Class12SubjectId | 'all')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-bold text-[#F4F1E8] sm:w-auto"
                >
                  <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {lang === 'en' ? s.name_en : s.name_hi}
                    </option>
                  ))}
                </select>
                <select
                  value={pyqYear}
                  onChange={(e) =>
                    setPyqYear(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-bold text-[#F4F1E8] sm:w-auto"
                >
                  <option value="all">{t(lang, 'सभी वर्ष (2022–2026)', 'All Years (2022–2026)')}</option>
                  {CLASS12_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {papers.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {papers.slice(0, 12).map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4"
                  >
                    <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                      {`${p.year} · Code ${p.paper_code} · ${p.set_label}`}
                    </p>
                    <h3 className="font-sans text-sm font-bold leading-snug text-[#F4F1E8] break-words">
                      {lang === 'en' ? p.title_en : p.title_hi}
                    </h3>
                    <p className="font-sans text-xs leading-relaxed text-[#959BB0] break-words">
                      {lang === 'en' ? p.summary_en : p.summary_hi}
                    </p>
                    {p.locked ? (
                      <button
                        type="button"
                        onClick={() => setPremiumModalOpen(true)}
                        className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500"
                      >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(lang, '₹49 में अनलॉक करें', 'Unlock ₹49')}</span>
                      </button>
                    ) : (
                      <span className="mt-2 inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{t(lang, 'पेपर अनलॉक है', 'Paper Unlocked')}</span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4">
              {(pyqYear === 'all' ? [2026, 2025, 2024, 2023, 2022] : [Number(pyqYear)]).map((yr) => {
                const yearPyqs = pyqs.filter((q) => Number(q.year) === yr);
                return (
                  <section
                    key={yr}
                    className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
                      <h2 className="text-base font-extrabold text-[#F6DC8C]">{`${yr} PYQ`}</h2>
                      <span className="rounded-md bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
                        {`${yearPyqs.length} Prashn`}
                      </span>
                    </div>

                    {yearPyqs.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] px-4 py-6 text-center">
                        <p className="text-sm font-bold text-[#F6DC8C]">Jald Aa Raha Hai</p>
                        <p className="mt-1 text-xs text-[#959BB0]">
                          {`${yr} ke PYQ jald hi jode jayenge.`}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {yearPyqs.map((q) => (
                          <div
                            key={q.id}
                            className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="rounded-lg border border-[#D9A93E]/45 bg-[#0B1830] px-2.5 py-1 text-[11px] font-bold leading-snug text-[#F6DC8C]">
                                {`${q.subject_id.toUpperCase()} · ${q.year} · ${q.marks} Marks`}
                              </span>
                              <span
                                className={`shrink-0 rounded-lg px-2.5 py-0.5 text-[10px] font-bold text-white ${
                                  q.locked ? 'bg-amber-600' : 'bg-emerald-700'
                                }`}
                              >
                                {q.locked ? 'Premium ₹49' : 'FREE'}
                              </span>
                            </div>
                            <h3 className="font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words sm:text-base">
                              <span className="mr-1.5 text-[#F6DC8C]">
                                {lang === 'en' ? 'Question:' : 'प्रश्न:'}
                              </span>
                              {lang === 'en' ? q.question_en || q.question_hi : q.question_hi}
                            </h3>
                            {q.locked ? (
                              <button
                                type="button"
                                onClick={() => setPremiumModalOpen(true)}
                                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                              >
                                <Lock className="h-3.5 w-3.5 shrink-0" />
                                <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock Answer - ₹49')}</span>
                              </button>
                            ) : (
                              <div className="space-y-3">
                                {q.photo_url && (
                                  <div className="overflow-hidden rounded-xl border border-[#1E3766] bg-[#0B1830] p-2">
                                    <img
                                      src={q.photo_url}
                                      alt={q.question_hi}
                                      loading="lazy"
                                      className="max-h-96 w-full rounded-lg object-contain"
                                    />
                                  </div>
                                )}
                                {q.pdf_url && (
                                  <div className="flex flex-wrap gap-2">
                                    <a
                                      href={q.pdf_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                                    </a>
                                  </div>
                                )}
                                <div className="rounded-xl border border-emerald-500/45 bg-[#0B1830] p-4 font-sans text-sm leading-7 text-[#F4F1E8] whitespace-pre-wrap break-words">
                                  <span className="mr-1.5 font-extrabold text-emerald-300">
                                    {lang === 'en' ? 'Answer:' : 'उत्तर:'}
                                  </span>
                                  {lang === 'en' ? q.answer_en || q.answer_hi : q.answer_hi}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Admin-Only Inline + ADD PYQ & DELETE PYQ Buttons Inside Year Box */}
                    {user?.role === 'admin' && (
                      <AdminInlinePyqYearControls
                        isAdmin={user?.role === 'admin'}
                        classLevel="12"
                        subjectId={pyqSubject === 'all' ? 'hindi' : pyqSubject}
                        subjectOptions={
                          pyqSubject === 'all'
                            ? subjects.map((s) => ({
                                id: s.id,
                                label: lang === 'en' ? s.name_en : s.name_hi,
                              }))
                            : undefined
                        }
                        chapterId={null}
                        year={yr}
                        items={yearPyqs.map((item) => ({
                          id: item.id,
                          label: lang === 'en' ? item.question_en || item.question_hi : item.question_hi,
                          hasPhoto: Boolean(item.photo_url),
                          hasPdf: Boolean(item.pdf_url || item.pdf_filename),
                        }))}
                        onChanged={() => setPyqRefreshTick((n) => n + 1)}
                      />
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}

        {/* MOCK TESTS */}
        {page === 'tests' && (
          <Class12TestsPanel
            lang={lang}
            subjects={subjects}
            presetSubject={testPresetSubject}
            presetChapterId={testPresetChapter}
            onOpenPremium={() => setPremiumModalOpen(true)}
            onCompleted={() => void loadDashboard()}
          />
        )}

        {/* SEARCH */}
        {page === 'search' && (
          <div className="space-y-4">
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'Class 12th में खोजें', 'Search Class 12th')}
            </h1>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t(
                  lang,
                  'अध्याय, सूत्र, लेखक या PYQ खोजें (जैसे: Gauss, Solution, Hindi)...',
                  'Search chapters, formulas, topics, or PYQs...'
                )}
                className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-11 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
              />
            </div>

            {searchQ.trim() && (
              <div className="space-y-3">
                {searchResults.chapters.map((c) => (
                  <button
                    key={`ch-${c.id}`}
                    type="button"
                    onClick={() => {
                      const found = subjects.find((s) => s.id === c.subject_id);
                      if (found) openSubject(found);
                    }}
                    className="block w-full space-y-1 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 text-left hover:border-[#D9A93E]/60"
                  >
                    <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                      {`${String(c.subject_id).toUpperCase()} · Ch ${c.chapter_number}`}
                    </p>
                    <p className="font-sans text-sm font-bold leading-relaxed text-[#F4F1E8] break-words">
                      {lang === 'en' ? c.title_en : c.title_hi}
                    </p>
                  </button>
                ))}
                {searchResults.pyqs.map((q) => (
                  <div
                    key={`pyq-${q.id}`}
                    className="space-y-1 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4"
                  >
                    <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                      {`PYQ ${q.year} · ${String(q.subject_id).toUpperCase()}`}
                    </p>
                    <p className="font-sans text-sm font-bold leading-relaxed text-[#F4F1E8] break-words">
                      {lang === 'en' ? q.question_en : q.question_hi}
                    </p>
                  </div>
                ))}
                {searchResults.chapters.length === 0 && searchResults.pyqs.length === 0 && (
                  <p className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-sm text-[#959BB0]">
                    {t(lang, 'कोई परिणाम नहीं मिला।', 'No results found.')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* DASHBOARD */}
        {page === 'dashboard' && (() => {
          const isAdminUser = user?.role === 'admin';
          const totalC12Chapters =
            adminC12Stats?.chapters ?? overview?.stats?.totalChapters ?? 0;
          const completedChapters = isAdminUser
            ? totalC12Chapters
            : progress.filter((p) => p.completed_notes || p.completed_book).length;
          const totalTests = isAdminUser
            ? (adminC12Stats?.testAttempts ?? 0)
            : attempts.length;
          const avgScore = isAdminUser
            ? adminC12Stats?.avgScore
            : totalTests > 0
              ? Math.round(
                  attempts.reduce((sum, a) => sum + Number(a.score_percent || 0), 0) / totalTests
                )
              : 0;
          const displayName = user?.name?.trim() || user?.phone || 'Student';
          const displayPhone = user?.phone?.trim() || '';

          return (
            <div className="space-y-5">
              {/* Admin Top 2 Buttons (Copied from Admin Panel — Class 12th) */}
              <DashboardAdminTopButtons system={adminSystem} />

              {/* Student Profile Header */}
              <div className="rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-5 sm:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#D9A93E]/20 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F6DC8C]">
                        Class 12th
                      </span>
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-[11px] font-extrabold text-white ${
                          hasPremium12 ? 'bg-emerald-700' : 'bg-slate-600'
                        }`}
                      >
                        {isAdminUser ? 'SUPER ADMIN' : hasPremium12 ? 'PREMIUM' : 'FREE'}
                      </span>
                    </div>
                    <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8] break-words">
                      {displayName}
                    </h1>
                    <p className="font-sans text-xs leading-relaxed text-[#C7C4B8]">
                      {displayPhone ? `Mobile: ${displayPhone} · ` : ''}
                      {isAdminUser
                        ? 'Class 12th Admin Mode ACTIVE ✅ (Sabhi Chapters & Controls Unlocked)'
                        : hasPremium12
                          ? t(lang, 'Class 12th Premium ACTIVE है ✅', 'Class 12th Premium is ACTIVE ✅')
                          : t(lang, 'Free Plan — सिर्फ अध्याय 1 FREE', 'Free Plan — Only Chapter 1 FREE')}
                    </p>
                    <ClassSwitchButtons
                      activeClass="12"
                      onSwitch={(lvl) => {
                        if (lvl === '12') {
                          setPremiumModalOpen(false);
                          setMenuOpen(false);
                          setPage('home');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        } else if (onSwitchClass) {
                          onSwitchClass('10');
                        } else {
                          onChangeClass();
                        }
                      }}
                      className="mt-3 max-w-sm"
                    />
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPremiumModalOpen(false);
                        setMenuOpen(false);
                        onChangeClass();
                      }}
                      className="min-h-[44px] whitespace-nowrap rounded-xl border border-[#D9A93E]/65 bg-[#071124] px-5 text-xs font-extrabold text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#14284C]"
                    >
                      Class Badlo
                    </button>
                    {!hasPremium12 && (
                      <button
                        type="button"
                        onClick={() => setPremiumModalOpen(true)}
                        className="min-h-[44px] whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        ₹49 Premium
                      </button>
                    )}
                  </div>
                </div>

                {/* Admin 4 Action Buttons Below Class Badlo (Class 12th Only) */}
                {isAdminUser && (
                  <div className="mt-4 border-t border-[#1E3766] pt-4">
                    <DashboardAdminActionButtons system={adminSystem} />
                  </div>
                )}
              </div>

              {/* Inline Admin Panels & Modals (Add/Delete, Doubt Messages, PDF Upload, Add Question, Bulk Upload) */}
              <DashboardAdminInlinePanels system={adminSystem} lang={lang} />

              {/* 4 Real KPI Cards (Class 12th ONLY) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-xs font-semibold leading-snug text-[#959BB0]">
                    {isAdminUser
                      ? 'कुल अध्याय (Class 12th)'
                      : t(lang, 'पूरे अध्याय (Class 12th)', 'Completed Chapters (12th)')}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-extrabold text-[#F6DC8C]">
                    {isAdminUser
                      ? (adminC12Stats?.chapters ?? overview?.stats?.totalChapters ?? totalC12Chapters)
                      : `${completedChapters} / ${overview?.stats?.libraryCounts?.accessible?.chapters ?? totalC12Chapters}`}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-xs font-semibold leading-snug text-[#959BB0]">
                    {t(lang, 'कुल नोट्स (Class 12th)', 'Total Notes (Class 12th)')}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-extrabold text-[#F6DC8C]">
                    {(overview?.stats?.libraryCounts?.accessible?.notes ?? overview?.stats?.totalNotes ?? 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-xs font-semibold leading-snug text-[#959BB0]">
                    {t(lang, 'कुल MCQ (Class 12th)', 'Total MCQs (Class 12th)')}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-extrabold text-[#F6DC8C]">
                    {(isAdminUser
                      ? (adminC12Stats?.mcqs ?? overview?.stats?.totalMcqs ?? 0)
                      : (overview?.stats?.libraryCounts?.accessible?.mcqs ?? overview?.stats?.totalMcqs ?? 0)
                    ).toLocaleString('en-IN')}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <p className="text-xs font-semibold leading-snug text-[#959BB0]">
                    {isAdminUser
                      ? 'दिए गए टेस्ट / औसत स्कोर'
                      : t(lang, 'दिए गए टेस्ट / औसत स्कोर', 'Tests Taken / Avg Score')}
                  </p>
                  <p className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-500">
                    {`${totalTests} · ${avgScore === null || avgScore === undefined ? '—' : `${avgScore}%`}`}
                  </p>
                  {isAdminUser && avgScore === null && (
                    <p className="mt-0.5 text-[11px] text-[#959BB0]">Abhi koi student test nahi</p>
                  )}
                </div>
              </div>

              <DashboardLibraryCountsCard
                classLevel="12"
                lang={lang}
                subjects={subjects}
                user={user}
                onOpenPremium={() => setPremiumModalOpen(true)}
              />

              {/* Empty Start CTA — Never leave Dashboard blank */}
              {!isAdminUser && completedChapters === 0 && totalTests === 0 && (
                <button
                  type="button"
                  onClick={() => openSubject(subjects[0])}
                  className="flex w-full flex-col items-start justify-between gap-3 rounded-2xl border-2 border-emerald-500/60 bg-emerald-950/40 p-5 text-left transition-colors hover:border-emerald-400 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <p className="text-sm font-extrabold text-emerald-300">
                      Abhi aapne padhai shuru nahi ki hai, Pehla Chapter FREE hai - Yaha se Shuru Karo
                    </p>
                    <p className="text-xs text-[#C7C4B8]">
                      Click karke Class 12th ka Pehla Chapter bilkul FREE padhna shuru karein.
                    </p>
                  </div>
                  <span className="inline-flex min-h-[42px] shrink-0 items-center rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white">
                    Pehla Chapter Kholo →
                  </span>
                </button>
              )}

              {/* Recent Test Results with Date & Score */}
              {attempts.length > 0 && (
                <div className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                  <h2 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8]">
                    {t(lang, 'पिछले टेस्ट के परिणाम', 'Recent Test Results')}
                  </h2>
                  {attempts.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-3 text-xs leading-snug"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-[#F4F1E8] break-words">{a.test_title}</p>
                        {a.created_at && (
                          <p className="text-[11px] text-[#959BB0]">
                            {new Date(a.created_at).toLocaleString('hi-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-mono font-bold text-[#F6DC8C]">
                        {`${a.correct_count}/${a.total_questions} (${a.score_percent}%)`}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Student Activation List + Admin Logout (or Student Logout) */}
              {isAdminUser ? (
                <DashboardAdminBottomSection
                  system={adminSystem}
                  lang={lang}
                  onLogout={() => void onLogout()}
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
        })()}

        {/* ADMIN PANEL (Shared across both classes) */}
        {page === 'admin' && (
          <AdminDashboardView
            lang={lang}
            user={user}
            activeClassLevel="12"
            onSwitchClassLevel={onSwitchAdminClass}
            onAdminAuthenticated={(adminUser) => {
              onUserUpdated(adminUser);
              void loadOverview();
            }}
            onLogout={() => void onLogout()}
            onContentChanged={() => void loadOverview()}
          />
        )}
      </main>

      {/* Identical Editorial Footer with Secret 5-Tap Admin Trigger (Zero visual changes!) */}
      <footer className="border-t border-[#1E3766] bg-[#050C1B] pb-20 md:pb-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-[#959BB0] sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div onClick={handleSecretFooterTap} className="select-none">
              <BrandLogo variant="horizontal" size="md" />
              <p className="mt-2.5">
                {t(
                  lang,
                  `UPMSP सत्र ${ACADEMIC_SESSION}`,
                  `UPMSP Session ${ACADEMIC_SESSION}`
                )}
              </p>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[#C7C4B8]">
              <a
                href={SUPPORT_MAILTO}
                className="inline-flex items-center gap-1.5 font-semibold text-[#F6DC8C] hover:underline"
              >
                <Mail className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{SUPPORT_EMAIL}</span>
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <button type="button" onClick={() => navigate('subjects')} className="hover:text-[#E8BE59]">
              {t(lang, '6 विषय', '6 Subjects')}
            </button>
            <button type="button" onClick={() => navigate('pyq')} className="hover:text-[#E8BE59]">
              {t(lang, '5 वर्ष PYQ', '5-Yr PYQ')}
            </button>
            <button type="button" onClick={() => navigate('tests')} className="hover:text-[#E8BE59]">
              {t(lang, 'मॉक टेस्ट', 'Mock Test')}
            </button>
            {onOpenPrivacy && (
              <button type="button" onClick={onOpenPrivacy} className="hover:text-[#E8BE59]">
                {t(lang, 'गोपनीयता नीति (Privacy Policy)', 'Privacy Policy')}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Identical WHITE Bottom Bar (Taller Height, Icon Above Text) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.08)] pb-safe md:hidden"
        aria-label={t(lang, 'मोबाइल नेविगेशन', 'Mobile navigation')}
      >
        <div className="grid min-h-[68px] grid-cols-5 items-center py-1.5">
          {(
            [
              { id: 'home' as C12Page, icon: Home, hi: 'होम', en: 'Home' },
              { id: 'subjects' as C12Page, icon: BookOpen, hi: 'विषय', en: 'Subjects' },
              { id: 'search' as C12Page, icon: Search, hi: 'खोज', en: 'Search' },
              { id: 'tests' as C12Page, icon: ClipboardCheck, hi: 'टेस्ट', en: 'Tests' },
              { id: 'dashboard' as C12Page, icon: LayoutDashboard, hi: 'डैशबोर्ड', en: 'Profile' },
            ]
          ).map((item) => {
            const Icon = item.icon;
            const active =
              page === item.id || (item.id === 'subjects' && page === 'subject_detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex min-h-[56px] w-full flex-col items-center justify-center gap-1.5 px-1 py-1 text-[11px] font-bold leading-tight transition-colors ${
                  active ? 'text-blue-600' : 'text-slate-900'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-blue-600' : 'text-slate-900'}`} />
                <span className="whitespace-nowrap">{t(lang, item.hi, item.en)}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
