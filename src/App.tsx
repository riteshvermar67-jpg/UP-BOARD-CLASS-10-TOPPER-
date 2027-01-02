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
  Lock,
  Mail,
  Menu,
  Search,
  X,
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
  ACADEMIC_SESSION,
  SUBJECTS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
} from './data/syllabus.ts';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { apiRequest, getAuthToken, isManualAuthInProgress, setAuthToken, t } from './lib/api.ts';
import { getClientPhoneModel } from './lib/deviceModel.ts';
import { SUPABASE_PROJECT_REF } from './lib/supabaseConfig.ts';
import { auth } from './firebase.ts';
import {
  ensureAdminDocInFirestore,
  ensureStudentDocInFirestore,
  isFirebaseStudentReady,
  isFirestoreStudentPremiumActive,
  loadFreshStudentProfileFromFirestore,
  subscribeStudentProfileFromFirestore,
} from './lib/firestoreSync.ts';
import { OWNER_ADMIN_EMAIL } from './lib/firestoreAdminContent.ts';
import { BrandLogo } from './components/BrandLogo.tsx';
import { ExternalBookToastHost } from './components/ExternalBookToastHost.tsx';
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
import { PrivacyPolicyView } from './components/PrivacyPolicyView.tsx';
import { TermsView } from './components/TermsView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { AppControlItemsStrip } from './components/AppControlItemsStrip.tsx';
import {
  SUPPORT_EMAIL,
  SUPPORT_MAILTO,
  SupportCallButton,
} from './components/SupportContactGate.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { PWAInstallBanner } from './components/PWAInstallBanner.tsx';
import { PWAInstallToast } from './components/AppInstallGuideModal.tsx';
import { PhoneLoginGate } from './components/PhoneLoginGate.tsx';
import { PremiumLockModal } from './components/PremiumLockModal.tsx';
import { SideMenuDrawer } from './components/SideMenuDrawer.tsx';
import { SecretAdminModeModal } from './components/SecretAdminModeModal.tsx';
import { ClassPickerScreen } from './components/ClassPickerScreen.tsx';
import { FrontPageQuickBox } from './components/FrontPageQuickBox.tsx';
import { Class12Workspace } from './components/Class12Workspace.tsx';
import {
  getSavedClassLevel,
  saveClassLevel,
  type ClassLevel,
} from './lib/classLevel.ts';
import {
  captureReferralCodeFromUrl,
  clearSavedReferralCode,
  getSavedReferralCode,
} from './lib/referral.ts';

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
  | 'privacy_policy'
  | 'terms'
  | 'dashboard'
  | 'auth'
  | 'admin';

function resolveInitialPageFromPath(): AppPage {
  if (typeof window === 'undefined') return 'home';
  const p = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  if (p === '/privacy-policy') return 'privacy_policy';
  if (p === '/terms' || p === '/terms-and-conditions') return 'terms';
  return 'home';
}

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
  const [selectedClass, setSelectedClass] = useState<ClassLevel | null>(() => getSavedClassLevel());
  const [classPickerOpen, setClassPickerOpen] = useState(false);
  const [c12InitialPage, setC12InitialPage] = useState<'home' | 'admin'>('home');
  // Global language preference persisted in localStorage (defaults to Hindi)
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('topper_lang');
      return saved === 'en' ? 'en' : 'hi';
    } catch {
      return 'hi';
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('topper_lang', lang);
    } catch {
      // ignore storage unavailability
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);
  const [page, setPage] = useState<AppPage>(() => resolveInitialPageFromPath());
  const [c10QuickTick, setC10QuickTick] = useState(0);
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
  const [premiumModalOpen, setPremiumModalOpen] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [class12LockedModalOpen, setClass12LockedModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdminUser = user?.role === 'admin';

  useEffect(() => {
    if (authChecked && !isAdminUser && page !== 'admin' && (selectedClass !== '10' || classPickerOpen)) {
      saveClassLevel('10');
      setC12InitialPage('home');
      setSelectedClass('10');
      setClassPickerOpen(false);
    }
  }, [authChecked, isAdminUser, selectedClass, classPickerOpen, page]);
  const [secretAdminOpen, setSecretAdminOpen] = useState(false);
  const secretTapTimestampsRef = useRef<number[]>([]);
  const overviewReqIdRef = useRef(0);
  const pageHistoryRef = useRef<AppPage[]>([]);
  const userRef = useRef<UserProfile | null>(null);
  const pageRef = useRef<AppPage>('home');
  const openChapterRef = useRef(false);
  const showSplashRef = useRef(showSplash);
  const exitConfirmOpenRef = useRef(false);
  const logoutConfirmOpenRef = useRef(false);
  const premiumModalOpenRef = useRef(false);
  const allowExitRef = useRef(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    pageRef.current = page;
  }, [page]);

  useEffect(() => {
    showSplashRef.current = showSplash;
  }, [showSplash]);

  useEffect(() => {
    exitConfirmOpenRef.current = exitConfirmOpen;
  }, [exitConfirmOpen]);

  useEffect(() => {
    logoutConfirmOpenRef.current = logoutConfirmOpen;
  }, [logoutConfirmOpen]);

  useEffect(() => {
    premiumModalOpenRef.current = premiumModalOpen;
  }, [premiumModalOpen]);

  // Listen for open/closed chapter hub state inside SubjectDetailView
  useEffect(() => {
    const onChapterOpenChange = (e: Event) => {
      const detail = (e as CustomEvent<{ open?: boolean }>).detail;
      openChapterRef.current = Boolean(detail?.open);
    };
    window.addEventListener('topper:chapter-open-change', onChapterOpenChange);
    return () => {
      window.removeEventListener('topper:chapter-open-change', onChapterOpenChange);
    };
  }, []);

  // Android Back Button guard: Chapter -> Subject -> Home -> Exit Confirmation Modal
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state || !window.history.state.topperBackGuard) {
      window.history.pushState({ topperBackGuard: true }, '');
    }

    const onPopState = () => {
      if (allowExitRef.current) return;
      // Re-arm guard so Back never exits immediately without confirmation
      window.history.pushState({ topperBackGuard: true }, '');

      if (showSplashRef.current) return;
      if (exitConfirmOpenRef.current) {
        setExitConfirmOpen(false);
        return;
      }
      if (logoutConfirmOpenRef.current) {
        setLogoutConfirmOpen(false);
        return;
      }
      if (premiumModalOpenRef.current) {
        setPremiumModalOpen(false);
        return;
      }
      if (pageRef.current === 'subject' && openChapterRef.current) {
        window.dispatchEvent(new CustomEvent('topper:close-chapter'));
        return;
      }
      if (pageRef.current !== 'home') {
        const prevPage = pageHistoryRef.current.pop() || 'home';
        setPage(prevPage);
        try {
          const targetPath =
            prevPage === 'privacy_policy'
              ? '/privacy-policy'
              : prevPage === 'terms'
                ? '/terms'
                : '/';
          if (window.location.pathname !== targetPath) {
            window.history.replaceState({ topperBackGuard: true }, '', targetPath);
          }
        } catch {
          // ignore history errors
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setExitConfirmOpen(true);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  // Capture referral code from ?ref= query param on first visit so it persists through login/signup
  useEffect(() => {
    captureReferralCodeFromUrl();
  }, []);

  // Restore permanent Firebase Auth session across reloads if local session token is absent
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser || !isFirebaseStudentReady(fbUser)) {
        setAuthChecked(true);
        return;
      }
      // If a DIFFERENT account signed into Firebase on the same phone, purge previous student state immediately!
      const currentUser = userRef.current;
      const isDifferentAccount = Boolean(
        currentUser &&
          currentUser.firebase_uid &&
          currentUser.firebase_uid !== fbUser.uid
      );
      if (isDifferentAccount) {
        overviewReqIdRef.current += 1;
        setAuthToken(null);
        setUser(null);
        setProgress([]);
        setAttempts([]);
        try {
          window.localStorage.removeItem('topper_local_student_profile');
        } catch {
          // ignore
        }
      } else if (getAuthToken() || isManualAuthInProgress() || userRef.current) {
        setAuthChecked(true);
        return;
      }
      try {
        const idToken = await fbUser.getIdToken();
        const isOwnerFbUser = Boolean(
          fbUser.emailVerified && fbUser.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL
        );
        const savedRefCode = getSavedReferralCode();
        const res = await apiRequest<{ token: string | null; user: UserProfile | null; requiresAdminLogin?: boolean }>(
          '/api/auth/firebase-session',
          {
            method: 'POST',
            body: JSON.stringify({
              idToken,
              mode: isOwnerFbUser ? 'admin' : 'auto',
              ...(!isOwnerFbUser && savedRefCode ? { referral_code: savedRefCode } : {}),
            }),
          }
        );
        if (!res.token || !res.user || res.requiresAdminLogin) {
          return;
        }
        if (res.user.role === 'admin') {
          if (!isOwnerFbUser) return;
          setAuthToken(res.token);
          setUser(res.user);
          void ensureAdminDocInFirestore(fbUser).catch(() => {});
          loadOverview();
          return;
        }
        if (savedRefCode) clearSavedReferralCode();
        setAuthToken(res.token);
        setUser(res.user);
        void ensureStudentDocInFirestore(fbUser).catch(() => {});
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

  // Auto-sync returning students into the Central Cloud students table on every app open
  // (never deletes localStorage, never asks existing students to re-create accounts!)
  const lastCloudSyncedUserIdRef = useRef<number | null>(null);
  useEffect(() => {
    if (!user || user.role !== 'student') return;
    // Keep student's non-sensitive identity safely updated in localStorage
    try {
      const cleanPhone = String(user.phone || '').replace(/\D/g, '').slice(-10);
      if (user.name && user.name.trim().length >= 3 && cleanPhone.length === 10) {
        const existingRaw = window.localStorage.getItem('topper_saved_student_record');
        let firstLoginAt = user.created_at || new Date().toISOString();
        if (existingRaw) {
          const parsed = JSON.parse(existingRaw) as { phone?: string; first_login_at?: string };
          if (parsed?.phone === cleanPhone && parsed?.first_login_at) {
            firstLoginAt = parsed.first_login_at;
          }
        }
        window.localStorage.setItem(
          'topper_saved_student_record',
          JSON.stringify({
            name: user.name.trim(),
            phone: cleanPhone,
            class_name: user.class_name === 'Class 12' ? 'Class 12' : 'Class 10',
            first_login_at: firstLoginAt,
            last_login_at: new Date().toISOString(),
          })
        );
      }
    } catch {
      // ignore storage errors
    }
    if (lastCloudSyncedUserIdRef.current === user.id) return;
    lastCloudSyncedUserIdRef.current = user.id;
    void apiRequest('/api/auth/sync-student-record', {
      method: 'POST',
      cache: 'no-store',
      body: JSON.stringify({ phone_model: getClientPhoneModel() }),
    }).catch(() => {});
  }, [user]);

  // If a returning phone-login student reopens the app after a server restart/reset
  // (and did NOT click Logout), auto-sync their existing saved record into the Central Cloud table
  // without forcing them to make a new account.
  const returningRestoreAttemptedRef = useRef(false);
  useEffect(() => {
    if (!authChecked || user || returningRestoreAttemptedRef.current) return;
    if (page === 'admin') return;
    returningRestoreAttemptedRef.current = true;
    try {
      if (window.localStorage.getItem('topper_manual_logout') === '1') return;
      const raw = window.localStorage.getItem('topper_saved_student_record');
      const deviceKey = window.localStorage.getItem('topper_device_key') || '';
      if (!raw || !/^[a-zA-Z0-9_-]{16,128}$/.test(deviceKey)) return;
      const parsed = JSON.parse(raw) as { name?: string; phone?: string; class_name?: string };
      const cleanName = String(parsed?.name || '').trim();
      const cleanPhone = String(parsed?.phone || '').replace(/\D/g, '');
      if (cleanName.length < 3 || cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) return;
      void apiRequest<{ token: string; user: UserProfile }>('/api/auth/phone-login', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          phone: cleanPhone,
          class_name: parsed?.class_name === 'Class 12' ? 'Class 12' : 'Class 10',
          device_key: deviceKey,
          phone_model: getClientPhoneModel(),
        }),
      })
        .then((res) => {
          if (res?.token && res?.user) {
            setAuthToken(res.token);
            setUser(res.user);
            void loadOverview();
          }
        })
        .catch(() => {});
    } catch {
      // ignore storage errors
    }
  }, [authChecked, user, page, loadOverview]);

  // Single-source-of-truth live Premium sync:
  // 1) For Firebase-linked students: real-time Firestore onSnapshot on students/{uid} + fresh getDocFromServer on app open/focus
  //    + tamper-proof backend reconciliation via /api/auth/refresh-premium (so all PDFs unlock immediately without logout/re-login!).
  // 2) For device phone-login students (without Firebase Auth): live /api/auth/me polling (even when active, so revoke is also instant).
  useEffect(() => {
    if (!user || user.role !== 'student') {
      return;
    }
    let cancelled = false;
    let syncingServer = false;

    const fbUser = auth.currentUser;
    const hasMatchingFirebaseUid = Boolean(
      fbUser &&
        isFirebaseStudentReady(fbUser) &&
        user.firebase_uid &&
        fbUser.uid === user.firebase_uid
    );

    const reconcileServerFromFirestore = async (force = false) => {
      if (cancelled || syncingServer) return;
      if (!hasMatchingFirebaseUid || !fbUser) return;
      syncingServer = true;
      try {
        const idToken = await fbUser.getIdToken(force);
        if (cancelled) return;
        const res = await apiRequest<{ user: UserProfile | null; source?: string }>(
          `/api/auth/refresh-premium?t=${Date.now()}`,
          {
            method: 'POST',
            cache: 'no-store',
            body: JSON.stringify({ idToken }),
          }
        );
        if (cancelled || !res.user) return;
        const latest = userRef.current;
        if (!latest || latest.id !== res.user.id) return;
        if (
          res.user.subscription_status !== latest.subscription_status ||
          res.user.subscription_expires_at !== latest.subscription_expires_at ||
          res.user.payment_request_status !== latest.payment_request_status ||
          res.user.rejection_reason !== latest.rejection_reason ||
          res.user.subscription_status_12 !== latest.subscription_status_12 ||
          res.user.payment_request_status_12 !== latest.payment_request_status_12 ||
          res.user.rejection_reason_12 !== latest.rejection_reason_12
        ) {
          setUser((prev) =>
            prev && prev.id === res.user!.id
              ? {
                  ...prev,
                  ...res.user,
                  firebase_uid: res.user!.firebase_uid || prev.firebase_uid,
                }
              : prev
          );
          if (
            res.user.subscription_status === 'active' ||
            res.user.subscription_status_12 === 'active'
          ) {
            setPremiumModalOpen(false);
          }
          void loadOverview();
        }
      } catch {
        // ignore transient refresh failure
      } finally {
        syncingServer = false;
      }
    };

    const applyFirestoreDoc = (
      profile: Parameters<typeof isFirestoreStudentPremiumActive>[0] & {
        subscriptionExpiresAt?: string;
        accountStatus?: string;
      }
    ) => {
      if (cancelled || !profile) return;
      const latest = userRef.current;
      if (!latest || latest.firebase_uid !== fbUser?.uid) return;
      const nextActive = isFirestoreStudentPremiumActive(profile);
      const nextStatus: 'active' | 'free' = nextActive ? 'active' : 'free';
      const nextExpiry = nextActive ? profile.subscriptionExpiresAt || latest.subscription_expires_at : null;
      const changed =
        latest.subscription_status !== nextStatus ||
        (nextActive && profile.subscriptionExpiresAt && latest.subscription_expires_at !== profile.subscriptionExpiresAt);
      if (changed) {
        setUser((prev) =>
          prev && prev.id === latest.id
            ? {
                ...prev,
                subscription_status: nextStatus,
                payment_request_status: nextActive ? 'active' : prev.payment_request_status,
                subscription_expires_at: nextExpiry,
              }
            : prev
        );
        if (nextActive) {
          setPremiumModalOpen(false);
        }
        void reconcileServerFromFirestore(false);
        void loadOverview();
      }
    };

    const checkLiveBackendStatus = async () => {
      if (cancelled) return;
      try {
        const res = await apiRequest<{ user: UserProfile | null }>(`/api/auth/me?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (cancelled || !res.user) return;
        const latest = userRef.current;
        if (!latest || latest.id !== res.user.id) return;
        if (
          res.user.subscription_status !== latest.subscription_status ||
          res.user.subscription_expires_at !== latest.subscription_expires_at ||
          res.user.payment_request_status !== latest.payment_request_status ||
          res.user.rejection_reason !== latest.rejection_reason ||
          res.user.subscription_status_12 !== latest.subscription_status_12 ||
          res.user.payment_request_status_12 !== latest.payment_request_status_12 ||
          res.user.rejection_reason_12 !== latest.rejection_reason_12
        ) {
          setUser((prev) =>
            prev && prev.id === res.user!.id ? { ...prev, ...res.user } : prev
          );
          if (
            res.user.subscription_status === 'active' ||
            res.user.subscription_status_12 === 'active'
          ) {
            setPremiumModalOpen(false);
          }
          void loadOverview();
        }
      } catch {
        // ignore transient polling error
      }
    };

    let unsubStudentDoc: (() => void) | null = null;
    if (hasMatchingFirebaseUid && fbUser) {
      // Fresh server read on every mount/account switch — never trust stale local cache
      void loadFreshStudentProfileFromFirestore(fbUser.uid)
        .then((fresh) => {
          if (fresh) {
            applyFirestoreDoc(fresh);
            void reconcileServerFromFirestore(false);
          }
        })
        .catch(() => {});
      // Real-time Firestore listener: instant unlock the exact second Admin clicks APPROVE / ACTIVATE
      unsubStudentDoc = subscribeStudentProfileFromFirestore(fbUser.uid, (liveProfile) => {
        if (liveProfile) {
          applyFirestoreDoc(liveProfile);
        }
      });
    } else {
      void checkLiveBackendStatus();
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (hasMatchingFirebaseUid) {
        void reconcileServerFromFirestore(false);
      } else {
        void checkLiveBackendStatus();
      }
    }, 4000);

    const onFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (hasMatchingFirebaseUid && fbUser) {
        void loadFreshStudentProfileFromFirestore(fbUser.uid)
          .then((fresh) => {
            if (fresh) applyFirestoreDoc(fresh);
            void reconcileServerFromFirestore(false);
          })
          .catch(() => {});
      } else {
        void checkLiveBackendStatus();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      cancelled = true;
      if (unsubStudentDoc) unsubStudentDoc();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [user?.id, user?.role, user?.firebase_uid, loadOverview]);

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

  const syncPathForPage = (nextPage: AppPage) => {
    if (typeof window === 'undefined') return;
    try {
      const targetPath =
        nextPage === 'privacy_policy'
          ? '/privacy-policy'
          : nextPage === 'terms'
            ? '/terms'
            : '/';
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(window.history.state || { topperBackGuard: true }, '', targetPath);
      }
    } catch {
      // ignore history errors
    }
  };

  const navigate = (nextPage: AppPage) => {
    let resolvedPage: AppPage = nextPage;
    if (nextPage === 'dashboard' && !user) {
      setAuthIntent({ mode: 'login', premiumPrompt: false });
      resolvedPage = 'auth';
    } else if (nextPage === 'dashboard' && user?.role === 'admin') {
      resolvedPage = 'admin';
    }
    if (resolvedPage !== pageRef.current) {
      if (resolvedPage === 'home') {
        pageHistoryRef.current = [];
      } else {
        pageHistoryRef.current = [...pageHistoryRef.current.slice(-29), pageRef.current];
      }
    }
    setPage(resolvedPage);
    syncPathForPage(resolvedPage);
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
    overviewReqIdRef.current += 1;
    setAuthToken(null);
    setUser(null);
    setProgress([]);
    setAttempts([]);
    setSecretAdminOpen(false);
    setPage('home');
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
    try {
      // Never delete student's saved local record; only mark explicit logout so auto-restore waits for user login
      window.localStorage.setItem('topper_manual_logout', '1');
    } catch {
      // ignore storage errors
    }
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadOverview();
  };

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

  const requestLogout = useCallback(() => {
    setLogoutConfirmOpen(true);
  }, []);

  const handleConfirmExitApp = () => {
    allowExitRef.current = true;
    setExitConfirmOpen(false);
    window.history.go(-2);
  };

  const openPaymentPopup = useCallback(() => {
    if (user?.role === 'admin' || user?.subscription_status === 'active') return;
    navigate('subscription');
  }, [user]);

  const handlePrimaryHeaderAction = () => {
    if (!user) {
      openAuth('login', false);
    } else if (user.role === 'admin') {
      navigate('admin');
    } else if (user.subscription_status !== 'active') {
      openPaymentPopup();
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
        : t(lang, '₹49 प्रीमियम', '₹49 Premium');

  const handleSplashFinish = useCallback(() => {
    try {
      window.sessionStorage.setItem('topper_splash_seen', '1');
    } catch {
      // ignore storage unavailability
    }
    setShowSplash(false);
  }, []);

  // Public legal pages (/privacy-policy and /terms) are always accessible without login for Play Store / App Store review
  if (page === 'privacy_policy') {
    return (
      <div className="min-h-screen bg-[#071124] px-4 py-6 text-[#F4F1E8] sm:px-6">
        <PrivacyPolicyView
          lang={lang}
          onBackHome={() => navigate('home')}
          onOpenTerms={() => navigate('terms')}
        />
      </div>
    );
  }

  if (page === 'terms') {
    return (
      <div className="min-h-screen bg-[#071124] px-4 py-6 text-[#F4F1E8] sm:px-6">
        <TermsView
          lang={lang}
          onBackHome={() => navigate('home')}
          onOpenPrivacy={() => navigate('privacy_policy')}
        />
      </div>
    );
  }

  const handleSelectClassLevel = (level: ClassLevel) => {
    if (level === '12' && !isAdminUser) {
      return;
    }
    saveClassLevel(level);
    setC12InitialPage('home');
    setSelectedClass(level);
    setClassPickerOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInstantSwitchClass = (level: ClassLevel) => {
    if (level === '12' && !isAdminUser) {
      return;
    }
    saveClassLevel(level);
    setC12InitialPage('home');
    setSelectedClass(level);
    setClassPickerOpen(false);
    setPremiumModalOpen(false);
    setMenuOpen(false);
    setPage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchAdminClass = (level: ClassLevel) => {
    saveClassLevel(level);
    setClassPickerOpen(false);
    setPremiumModalOpen(false);
    setMenuOpen(false);
    if (level === '12') {
      setC12InitialPage('admin');
      setSelectedClass('12');
    } else {
      setC12InitialPage('home');
      setPage('admin');
      setSelectedClass('10');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Class Picker is Admin-only; students stay directly on Class 10
  if (!showSplash && isAdminUser && (classPickerOpen || (selectedClass === null && page !== 'admin'))) {
    return (
      <ClassPickerScreen
        currentClass={selectedClass}
        onSelect={handleSelectClassLevel}
        isAdmin={isAdminUser}
      />
    );
  }

  // Mandatory login gate: students cannot view any questions until logged in with Name + Mobile
  if (!authChecked && page !== 'admin') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#071124] px-4 text-sm text-[#C7C4B8]">
        <BrandLogo variant="icon" size="md" />
        <p className="mt-4">{t(lang, 'ऐप लोड हो रहा है...', 'Loading app...')}</p>
      </div>
    );
  }

  if (authChecked && !user && page !== 'admin') {
    return (
      <div className="min-h-screen bg-[#071124]">
        <SplashScreen lang={lang} visible={showSplash} onFinish={handleSplashFinish} />
        <PWAInstallBanner lang={lang} />
        <PWAInstallToast lang={lang} />
        <PhoneLoginGate
          lang={lang}
          onLangChange={setLang}
          onSuccess={(loggedInUser, chosenClass) => {
            if (loggedInUser.role === 'admin') {
              if (chosenClass === '10' || chosenClass === '12') {
                saveClassLevel(chosenClass);
                setSelectedClass(chosenClass);
              }
            } else {
              saveClassLevel('10');
              setSelectedClass('10');
            }
            setUser(loggedInUser);
            void loadOverview();
            setPage(loggedInUser.role === 'admin' ? 'admin' : 'home');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenAdmin={() => setPage('admin')}
          onOpenPrivacy={() => navigate('privacy_policy')}
        />
      </div>
    );
  }

  // Class 12th full workspace (Admin only while Class 12 is Coming Soon)
  if (selectedClass === '12' && isAdminUser) {
    return (
      <>
        <SplashScreen lang={lang} visible={showSplash} onFinish={handleSplashFinish} />
        <PWAInstallBanner lang={lang} />
        <PWAInstallToast lang={lang} />
        <Class12Workspace
          lang={lang}
          onLangChange={setLang}
          user={user}
          onUserUpdated={(updated) => {
            setUser(updated);
            void loadOverview();
          }}
          onLogout={requestLogout}
          onChangeClass={() => {
            setPremiumModalOpen(false);
            setMenuOpen(false);
            setClassPickerOpen(true);
          }}
          onSwitchClass={handleInstantSwitchClass}
          initialPage={c12InitialPage}
          onSwitchAdminClass={handleSwitchAdminClass}
          onOpenPrivacy={() => navigate('privacy_policy')}
        />
        {logoutConfirmOpen && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
            role="dialog"
            aria-modal="true"
            aria-label={t(lang, 'लॉगआउट पुष्टि', 'Confirm Logout')}
            onClick={() => setLogoutConfirmOpen(false)}
          >
            <div
              className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-6 text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-lg font-bold text-[#F4F1E8]">
                Kya aap Logout karna chahte ho?
              </h2>
              <p className="text-xs leading-relaxed text-[#C7C4B8]">
                Aapka Naam, Class, Premium aur Progress surakshit rahega. Dobara login karne par sab wapas mil jayega.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setLogoutConfirmOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm font-bold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                >
                  Nahi
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLogoutConfirmOpen(false);
                    void handleLogout();
                  }}
                  className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500"
                >
                  Haan
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#071124] text-[#F4F1E8]">
      <SplashScreen lang={lang} visible={showSplash} onFinish={handleSplashFinish} />
      <PremiumLockModal
        open={premiumModalOpen}
        lang={lang}
        user={user}
        onClose={() => setPremiumModalOpen(false)}
        onPaymentRequested={() => {
          setUser((prev) => (prev ? { ...prev, payment_request_status: 'pending' } : prev));
          void loadOverview();
        }}
      />

      {/* In-App Logout Confirmation Modal */}
      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'लॉगआउट पुष्टि', 'Confirm Logout')}
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#F4F1E8]">
              Kya aap Logout karna chahte ho?
            </h2>
            <p className="text-xs leading-relaxed text-[#C7C4B8]">
              Aapka Naam, Class, Premium aur Progress surakshit rahega. Dobara login karne par sab wapas mil jayega.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm font-bold text-[#F4F1E8] hover:border-[#D9A93E]/60"
              >
                Nahi
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoutConfirmOpen(false);
                  void handleLogout();
                }}
                className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-500"
              >
                Haan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Exit App Confirmation Modal (Android Back on Home) */}
      {exitConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'ऐप से बाहर निकलें', 'Exit App')}
          onClick={() => setExitConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'क्या ऐप से बाहर जाना है?', 'Do you want to exit the app?')}
            </h2>
            <p className="text-xs text-[#C7C4B8]">
              {t(
                lang,
                'आपकी पढ़ाई और टेस्ट इतिहास सुरक्षित रहेगा।',
                'Your study progress and test history will stay saved.'
              )}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm font-bold text-[#F4F1E8] hover:border-[#D9A93E]/60"
              >
                {t(lang, 'नहीं', 'No')}
              </button>
              <button
                type="button"
                onClick={handleConfirmExitApp}
                className="min-h-[44px] rounded-xl bg-[#D9A93E] px-4 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                {t(lang, 'हाँ', 'Yes')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Navigation Bar — Clean 2-Line Header (Line 1: Full App Name, Line 2: ADMIN MODE ON / Super Admin when Admin active) */}
      <header className="sticky top-0 z-30 border-b border-[#1E3766] bg-[#071124]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-2.5 py-2 sm:px-6">
          {/* Line 1: Menu + Full Brand Title + Lang Toggle + Action */}
          <div className="flex min-h-[42px] items-center justify-between gap-2 lg:gap-4">
            {/* Zone 1: Top-Left 3-Line Hamburger Menu + Full readable Brand Logo & Wordmark */}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5">
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open Menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#F6DC8C] transition-colors hover:border-[#D9A93E]/60 hover:bg-[#14284C]"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('home')}
                className="inline-flex min-w-0 items-center gap-1.5 text-left font-sans text-[11px] font-extrabold leading-[1.2] tracking-tight text-[#F6DC8C] sm:gap-2 sm:text-xs lg:text-sm"
              >
                <BrandLogo variant="icon" size="sm" />
                <span className="whitespace-normal break-words">{APP_BRAND}</span>
              </button>
            </div>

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
              { id: 'pyq' as AppPage, hi: '5 वर्ष PYQ', en: '5-Yr PYQ' },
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

          {/* Zone 3: Global Hindi | English Toggle + Install App + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className="inline-flex items-center rounded-xl border border-[#1E3766] bg-[#0B1830] p-0.5 shrink-0"
              role="group"
              aria-label={t(lang, 'भाषा चुनें', 'Select language')}
            >
              <button
                type="button"
                aria-label="हिंदी"
                aria-pressed={lang === 'hi'}
                onClick={() => setLang('hi')}
                className={`min-h-[32px] rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'hi'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                <span className="sm:hidden">हिं</span>
                <span className="hidden sm:inline">हिंदी</span>
              </button>
              <button
                type="button"
                aria-label="English"
                aria-pressed={lang === 'en'}
                onClick={() => setLang('en')}
                className={`min-h-[32px] rounded-lg px-2 sm:px-2.5 text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  lang === 'en'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">English</span>
              </button>
            </div>
            <PWAInstallButton lang={lang} />
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="min-h-[34px] sm:min-h-[36px] rounded-xl bg-[#D9A93E] px-2.5 sm:px-3 lg:px-4 py-1 text-[10px] sm:text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
            >
              {primaryActionLabel}
            </button>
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
                onClick={() => {
                  void handleLogout();
                }}
                className="shrink-0 whitespace-nowrap rounded-md bg-white px-2.5 py-1 text-[10px] font-extrabold text-emerald-900 hover:bg-emerald-50"
              >
                Admin Mode Band Karo
              </button>
            </div>
          )}
        </div>
      </header>

      <SecretAdminModeModal
        open={secretAdminOpen}
        onClose={() => setSecretAdminOpen(false)}
        onSuccess={(token, adminUser) => {
          setAuthToken(token);
          setUser(adminUser);
          setSecretAdminOpen(false);
          setPage('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
          void loadOverview();
        }}
      />
      <SideMenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        classLevel="10"
        onChangeClass={
          isAdminUser
            ? () => {
                setPremiumModalOpen(false);
                setClassPickerOpen(true);
              }
            : undefined
        }
        onLogout={requestLogout}
      />
      <OfflineIndicator lang={lang} />
      <PWAInstallToast lang={lang} />
      {page !== 'admin' && <PWAInstallBanner lang={lang} />}

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 sm:px-6 md:pb-12">
        {page !== 'admin' && (
          <AppControlItemsStrip
            lang={lang}
            page={
              page === 'home'
                ? 'home'
                : page === 'notes'
                  ? 'notes'
                  : page === 'pyq'
                    ? 'pyq'
                    : page === 'mcq_bank'
                      ? 'mcq'
                      : 'other'
            }
          />
        )}
        {page === 'home' && (
          <HomeView
            lang={lang}
            setLang={setLang}
            subjects={liveSubjects}
            stats={overview?.stats || null}
            user={user}
            progress={progress}
            onSelectSubject={openSubject}
            onNavigate={(target) => {
              navigate(target);
            }}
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
            onOpenSubscription={openPaymentPopup}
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
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdminUpload={openAdminPdfUpload}
          />
        )}

        {page === 'notes' && (
          <NotesView
            key={`notes-${c10QuickTick}`}
            lang={lang}
            subjects={liveSubjects}
            user={user}
            initialSubject={notesPreset.subject}
            initialNoteId={notesPreset.noteId}
            presetNonce={notesPreset.nonce}
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
          />
        )}

        {page === 'important_questions' && (
          <ImportantQuestionsView
            key={`imp-${c10QuickTick}`}
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenChapter={(subjectId, chapterId) => openSubject(subjectId, chapterId, 'syllabus')}
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'mcq_bank' && (
          <McqBankView
            key={`mcq-${c10QuickTick}`}
            lang={lang}
            subjects={liveSubjects}
            totalChapters={overview?.stats?.totalChapters ?? null}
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
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
          />
        )}

        {page === 'pyq' && (
          <PyqView
            key={`pyq-${c10QuickTick}`}
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
          />
        )}

        {page === 'papers' && (
          <BoardPapersView
            key={`papers-${c10QuickTick}`}
            lang={lang}
            subjects={liveSubjects}
            user={user}
            onOpenSubscription={openPaymentPopup}
            onOpenAuth={() => openAuth('login', true)}
            onOpenAdmin={() => navigate('admin')}
            onOpenPyq={() => navigate('pyq')}
          />
        )}

        {page === 'tests' && (
          <TestsView
            key={`tests-${c10QuickTick}`}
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
            onOpenSubscription={openPaymentPopup}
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
            onOpenSubscription={openPaymentPopup}
          />
        )}

        {page === 'search' && (
          <SearchView
            lang={lang}
            subjects={liveSubjects}
            user={user}
            initialQuery={quickSearchQuery}
            onSelectSubject={openSubject}
            onOpenSubscription={openPaymentPopup}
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
            onOpenSubscription={openPaymentPopup}
            onOpenPrivacy={() => navigate('privacy_policy')}
            onOpenTerms={() => navigate('terms')}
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
              onOpenSubscription={openPaymentPopup}
              onOpenAuth={() => openAuth('login', false)}
              onLogout={requestLogout}
              onChangeClass={
                isAdminUser
                  ? () => {
                      setPremiumModalOpen(false);
                      setClassPickerOpen(true);
                    }
                  : undefined
              }
              onSwitchClass={isAdminUser ? handleInstantSwitchClass : undefined}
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
            activeClassLevel={selectedClass || '10'}
            onSwitchClassLevel={handleSwitchAdminClass}
            initialPdfPreset={adminPdfPreset}
            onAdminAuthenticated={(adminUser) => {
              setUser(adminUser);
              loadOverview();
            }}
            onLogout={requestLogout}
            onContentChanged={loadOverview}
          />
        )}
        {user?.role === 'admin' &&
          (page === 'home' ||
            page === 'subject' ||
            page === 'notes' ||
            page === 'important_questions' ||
            page === 'mcq_bank' ||
            page === 'pyq' ||
            page === 'papers' ||
            page === 'tests' ||
            page === 'library') && (
            <div className="mt-8">
              <FrontPageQuickBox
                key={`c10-bar-${page}`}
                isAdmin={user?.role === 'admin'}
                lang={lang}
                subjects={liveSubjects}
                compactBar
                defaultExpanded={false}
                defaultItemType={
                  page === 'home'
                    ? 'custom'
                    : page === 'mcq_bank'
                      ? 'mcq'
                      : page === 'pyq' || page === 'papers'
                        ? 'pyq_paper'
                        : page === 'tests'
                          ? 'mock_test'
                          : 'material'
                }
                barLabel={
                  page === 'home'
                    ? 'Class 10th — Front Page Card'
                    : page === 'notes' || page === 'important_questions'
                      ? 'Class 10th — Notes / Q&A'
                      : page === 'mcq_bank'
                        ? 'Class 10th — MCQ'
                        : page === 'pyq' || page === 'papers'
                          ? 'Class 10th — PYQ / Paper'
                          : page === 'tests'
                            ? 'Class 10th — Mock Test'
                            : page === 'library'
                              ? 'Class 10th — Books / Notes'
                              : 'Class 10th — ADD / DELETE'
                }
                onDataChanged={() => {
                  setC10QuickTick((n) => n + 1);
                  void loadOverview();
                }}
              />
            </div>
          )}
      </main>
      <ExternalBookToastHost />

      {/* Clean Editorial Footer (Desktop & Scrollable Bottom) */}
      <footer className="border-t border-[#1E3766] bg-[#050C1B] pb-20 md:pb-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 text-xs text-[#959BB0] sm:px-6 md:flex-row md:items-center md:justify-between">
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
            <FooterSupportLine lang={lang} />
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
              {t(lang, '5 Years PYQ (2022–2026)', '5 Years PYQ (2022–2026)')}
            </button>
            <button type="button" onClick={() => navigate('papers')} className="hover:text-[#E8BE59]">
              {t(lang, '5 वर्ष बोर्ड पेपर', '5-Yr Board Papers')}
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
            <button type="button" onClick={() => openPaymentPopup()} className="hover:text-[#E8BE59]">
              {t(lang, '₹49 प्रीमियम योजना', '₹49 Premium Plan')}
            </button>
            <button type="button" onClick={() => navigate('contact')} className="hover:text-[#E8BE59]">
              {t(lang, 'संपर्क करें (Contact Us)', 'Contact Us')}
            </button>
            <button type="button" onClick={() => navigate('privacy_policy')} className="hover:text-[#E8BE59]">
              {t(lang, 'गोपनीयता नीति (Privacy Policy)', 'Privacy Policy')}
            </button>
            <button type="button" onClick={() => navigate('terms')} className="hover:text-[#E8BE59]">
              {t(lang, 'नियम एवं शर्तें (Terms)', 'Terms & Conditions')}
            </button>
            <a
              href="/icons/icon-512x512.png"
              download="up-board-class-10-topper-android-icon-512.png"
              className="hover:text-[#E8BE59]"
            >
              {t(lang, 'Android ऐप आइकन', 'Android App Icon')}
            </a>
            <button type="button" onClick={() => setShowSplash(true)} className="hover:text-[#E8BE59]">
              {t(lang, 'स्प्लैश स्क्रीन', 'Splash Screen')}
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-7xl border-t border-[#1E3766]/40 px-4 py-2.5 text-center sm:px-6">
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="text-[11px] text-[#5B647A] transition-colors hover:text-[#959BB0]"
          >
            {user?.role === 'admin'
              ? t(lang, 'सेटिंग्स · सुपर एडमिन पैनल', 'Settings · Super Admin Panel')
              : t(lang, 'सेटिंग्स · एडमिन लॉगिन', 'Settings · Admin Login')}
          </button>
        </div>
      </footer>

      {/* Android Mobile Fixed Bottom Tab Bar (White Background, Taller Height, Icon Above Text) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.08)] pb-safe md:hidden"
        aria-label={t(lang, 'मोबाइल नेविगेशन', 'Mobile navigation')}
      >
        <div className="grid min-h-[68px] grid-cols-5 items-center py-1.5">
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

      {class12LockedModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Class 12 Coming Soon"
          onClick={() => setClass12LockedModalOpen(false)}
        >
          <div
            className="relative w-full max-w-sm space-y-4 rounded-2xl border-2 border-[#E8BE59]/75 bg-[#0B1830] p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setClass12LockedModalOpen(false)}
              aria-label="Close"
              className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#959BB0] hover:bg-[#14284C] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#E8BE59]/70 bg-[#071124] text-[#F6DC8C]">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="font-display text-2xl font-extrabold text-[#F6DC8C]">
              Class 12 Coming Soon
            </h2>
            <p className="text-sm leading-relaxed text-[#C7C4B8]">
              Abhi Class 12 par kaam chal raha hai. Tab tak Class 10 padhein.
            </p>
            <button
              type="button"
              onClick={() => setClass12LockedModalOpen(false)}
              className="min-h-[44px] w-full rounded-xl bg-[#D9A93E] px-4 py-2.5 text-sm font-extrabold text-[#071124] hover:bg-[#E8BE59]"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function FooterSupportLine({ lang }: { lang: Language }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[#C7C4B8]">
      <a
        href={SUPPORT_MAILTO}
        className="inline-flex items-center gap-1.5 font-semibold text-[#F6DC8C] hover:underline"
      >
        <Mail className="h-3.5 w-3.5 text-[#E8BE59]" />
        <span>{SUPPORT_EMAIL}</span>
      </a>
      <SupportCallButton size="sm" lang={lang} />
      <span aria-hidden="true">·</span>
      <span>
        {t(
          lang,
          `सभी समस्याओं का समाधान — ${SUPPORT_HOURS_HI}`,
          `All problems solved — ${SUPPORT_HOURS_EN}`
        )}
      </span>
    </div>
  );
}
