import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  IndianRupee,
  Lock,
  LogOut,
  PlusCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import type {
  AdminPaymentRecord,
  AdminPaymentsSummary,
  AdminPdfUploadPreset,
  AdminStatus,
  AdminStudentRecord,
  ChapterItem,
  ContentLabel,
  DifficultyLevel,
  Language,
  MaterialCategory,
  McqQuestion,
  StudyMaterial,
  SubjectCompletenessSummary,
  SubjectDbRecord,
  SubjectId,
  UserProfile,
} from '../types.ts';
import { signInWithPopup, signOut } from 'firebase/auth';
import { APP_OWNER, BOARD_PAPER_YEARS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, setAuthToken, setManualAuthInProgress, t } from '../lib/api.ts';
import { auth, googleProvider } from '../firebase.ts';
import { formatFirebaseAuthError } from '../lib/firebaseAuthErrors.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { AdminPyqManager } from './AdminPyqManager.tsx';
import { AdminNotesManager } from './AdminNotesManager.tsx';
import { AdminOnlineTestsManager } from './AdminOnlineTestsManager.tsx';
import { AdminPdfCmsManager } from './AdminPdfCmsManager.tsx';
import { AdminBooksManager } from './AdminBooksManager.tsx';
import { AdminTestResultsManager } from './AdminTestResultsManager.tsx';
import { AdminPerformanceAnalyticsView } from './AdminPerformanceAnalyticsView.tsx';
import { AdminAnnouncementsManager } from './AdminAnnouncementsManager.tsx';
import { AdminAiDoubtLimitsManager } from './AdminAiDoubtLimitsManager.tsx';
import { SuperAdminDashboardPanel } from './SuperAdminDashboardPanel.tsx';
import { AdminStudentProfileModal } from './AdminStudentProfileModal.tsx';
import { AdminStudentActivityReports } from './AdminStudentActivityReports.tsx';
import { AdminPaymentSettingsManager } from './AdminPaymentSettingsManager.tsx';
import { AdminAddQuestionModal } from './AdminAddQuestionModal.tsx';
import { AdminQuickActivatePanel } from './AdminQuickActivatePanel.tsx';
import { AppControlPanel } from './AppControlPanel.tsx';
import {
  IDLE_UPLOAD_PROGRESS,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { formatIstDateTime, isIstToday } from '../lib/deviceModel.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import { AdminSupportMessagesPanel } from './AdminSupportMessagesPanel.tsx';
import { AdminReferralsPanel } from './AdminReferralsPanel.tsx';
import {
  deleteChapterFromFirestore,
  deleteMaterialFromFirestore,
  deleteMcqFromFirestore,
  deleteStudentFromFirestore,
  deleteSubjectFromFirestore,
  ensureAdminDocInFirestore,
  loadFirestoreCloudSummary,
  syncAllSubjectsAndChaptersToFirestore,
  syncChapterToFirestore,
  syncMaterialToFirestore,
  syncMcqToFirestore,
  syncStudentAccountStatusToFirestore,
  syncStudentSubToFirestore,
  syncSubjectToFirestore,
  type FirestoreCloudStats,
} from '../lib/firestoreSync.ts';
import {
  markItemDeletedInFirestore,
  saveChapterDirectlyToFirestore,
  saveSubjectDirectlyToFirestore,
} from '../lib/firestoreAdminContent.ts';
import { ClassSwitchButtons } from './ClassSwitchButtons.tsx';
import { AdminClass12Panel, type Class12CountsSnapshot } from './AdminClass12Panel.tsx';
import type { C12AdminTab } from './AdminClass12CmsTabs.tsx';

interface Props {
  lang: Language;
  user: UserProfile | null;
  initialPdfPreset?: AdminPdfUploadPreset | null;
  onAdminAuthenticated: (user: UserProfile) => void;
  onLogout: () => void;
  onContentChanged: () => void;
  activeClassLevel?: '10' | '12';
  onSwitchClassLevel?: (level: '10' | '12') => void;
}

interface AdminSummary {
  counts: {
    students: number;
    activeStudents?: number;
    inactiveStudents?: number;
    activeSubs: number;
    chapters: number;
    materials: number;
    mcqs: number;
    pdfs: number;
    cmsPdfs?: number;
    books?: number;
    boardPapers?: number;
    totalTestAttempts?: number;
    announcementsCount?: number;
    publishedAnnouncementsCount?: number;
    onlineTestsCount?: number;
    notesCount?: number;
    totalNotesCount?: number;
    pyqCount?: number;
    totalQuestions?: number;
    totalAnswers?: number;
    totalPyqPapers?: number;
  };
  recentStudents: AdminStudentRecord[];
}

type AdminTab =
  | 'super_admin'
  | 'status'
  | 'online_tests'
  | 'test_results'
  | 'student_analytics'
  | 'announcements'
  | 'notes'
  | 'pyq'
  | 'books'
  | 'pdfs'
  | 'material'
  | 'papers'
  | 'mcq'
  | 'chapter'
  | 'library'
  | 'students'
  | 'activity_reports'
  | 'premium_students'
  | 'payments'
  | 'ai_doubts'
  | 'app_control'
  | 'support_messages'
  | 'referrals';

export function AdminDashboardView({
  lang,
  user,
  initialPdfPreset,
  onAdminAuthenticated,
  onLogout,
  onContentChanged,
  activeClassLevel = '10',
  onSwitchClassLevel,
}: Props) {
  const [adminClass, setAdminClass] = useState<'10' | '12'>(activeClassLevel);
  const selectedClass = adminClass;
  const [c12Counts, setC12Counts] = useState<Class12CountsSnapshot | null>(null);
  const [c12Extra, setC12Extra] = useState<{
    importantQa: number;
    papers: number;
    onlineTests: number;
    activeSubscribers12: number;
    testAttempts: number;
    announcements: number;
  } | null>(null);
  const [c12ModalMode, setC12ModalMode] = useState<'single' | 'bulk' | null>(null);
  const [c12TabSignal, setC12TabSignal] = useState<{ tab: C12AdminTab; nonce: number } | null>(null);
  const [c12SyncNonce, setC12SyncNonce] = useState(0);
  useEffect(() => {
    setAdminClass(activeClassLevel);
  }, [activeClassLevel]);
  useEffect(() => {
    if (selectedClass !== '12' || user?.role !== 'admin') return;
    let active = true;
    void apiRequest<{ counts: any }>('/api/admin/class12/summary')
      .then((res) => {
        if (!active || !res?.counts) return;
        setC12Counts({
          chapters: res.counts.chapters ?? 0,
          notes: res.counts.notes ?? 0,
          books: res.counts.books ?? 0,
          mcqs: res.counts.mcqs ?? 0,
          pyqs: res.counts.pyqs ?? 0,
          pdfs: res.counts.pdfs ?? 0,
          students: res.counts.totalRegisteredStudents ?? 0,
        });
        setC12Extra({
          importantQa: res.counts.importantQa ?? 0,
          papers: res.counts.papers ?? 0,
          onlineTests: res.counts.onlineTests ?? 0,
          activeSubscribers12: res.counts.activeSubscribers12 ?? 0,
          testAttempts: res.counts.testAttempts ?? 0,
          announcements: res.counts.announcements ?? 0,
        });
      })
      .catch(() => {
        void apiRequest<{ stats: any }>(`/api/class12/overview?lang=${lang}`)
          .then((ov) => {
            if (!active || !ov?.stats) return;
            setC12Counts((prev) => prev ?? {
              chapters: ov.stats.totalChapters ?? 0,
              notes: ov.stats.totalNotes ?? 0,
              books: ov.stats.totalBooks ?? 0,
              mcqs: ov.stats.totalMcqs ?? 0,
              pyqs: ov.stats.totalPyqs ?? 0,
              pdfs: 0,
              students: 0,
            });
            setC12Extra((prev) => prev ?? {
              importantQa: ov.stats.totalQa ?? 0,
              papers: ov.stats.totalPapers ?? 0,
              onlineTests: ov.stats.totalMockTests ?? 0,
              activeSubscribers12: 0,
              testAttempts: 0,
              announcements: 0,
            });
          })
          .catch(() => {});
      });
    return () => {
      active = false;
    };
  }, [selectedClass, user?.role, c12SyncNonce, lang]);
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>(() =>
    initialPdfPreset?.nonce ? 'pdfs' : 'super_admin'
  );
  const [addQuestionModalMode, setAddQuestionModalMode] = useState<'single' | 'bulk' | null>(null);
  const [localPdfPreset, setLocalPdfPreset] = useState<AdminPdfUploadPreset | null>(
    () => initialPdfPreset || null
  );
  const [profileModalStudentId, setProfileModalStudentId] = useState<number | null>(null);
  const [superOverviewNonce, setSuperOverviewNonce] = useState(0);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [subjectsList, setSubjectsList] = useState<SubjectDbRecord[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [mcqs, setMcqs] = useState<McqQuestion[]>([]);
  const [allChapters, setAllChapters] = useState<ChapterItem[]>([]);
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [payments, setPayments] = useState<AdminPaymentRecord[]>([]);
  const [paymentsSummary, setPaymentsSummary] = useState<AdminPaymentsSummary | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{ filename: string; title: string; externalUrl?: string | null } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [directUploadProgress, setDirectUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [cloudStats, setCloudStats] = useState<FirestoreCloudStats | null>(null);
  const [syncingSyllabusCloud, setSyncingSyllabusCloud] = useState(false);
  const [firebaseAdminLinked, setFirebaseAdminLinked] = useState<boolean>(
    () => Boolean(user?.role === 'admin' && auth.currentUser?.emailVerified)
  );

  // Material create/edit state
  const [editingMaterialId, setEditingMaterialId] = useState<number | null>(null);
  const [matSubject, setMatSubject] = useState<SubjectId>('hindi');
  const [matChapterId, setMatChapterId] = useState<string>('');
  const [matCategory, setMatCategory] = useState<MaterialCategory>('note');
  const [matLabel, setMatLabel] = useState<ContentLabel>('verified');
  const [matTitleHi, setMatTitleHi] = useState('');
  const [matTitleEn, setMatTitleEn] = useState('');
  const [matContentHi, setMatContentHi] = useState('');
  const [matContentEn, setMatContentEn] = useState('');
  const [matAnswerHi, setMatAnswerHi] = useState('');
  const [matAnswerEn, setMatAnswerEn] = useState('');
  const [matExamYear, setMatExamYear] = useState<string>('2025');
  const [matPremium, setMatPremium] = useState(false);
  const [matPublished, setMatPublished] = useState(true);
  const [matPdfFile, setMatPdfFile] = useState<File | null>(null);
  const [editingMaterialPdf, setEditingMaterialPdf] = useState<{ filename: string; originalName: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Subject DB create/edit state
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subIdInput, setSubIdInput] = useState('');
  const [subCode, setSubCode] = useState('900');
  const [subNameHi, setSubNameHi] = useState('');
  const [subNameEn, setSubNameEn] = useState('');
  const [subTaglineHi, setSubTaglineHi] = useState('');
  const [subBookHi, setSubBookHi] = useState('');
  const [subBookEn, setSubBookEn] = useState('');
  const [subPatternHi, setSubPatternHi] = useState('');
  const [subTheoryMarks, setSubTheoryMarks] = useState('70');
  const [subInternalMarks, setSubInternalMarks] = useState('30');

  const [contentStatus, setContentStatus] = useState<SubjectCompletenessSummary[]>([]);

  // Board Paper fast-upload state
  const [bpSubject, setBpSubject] = useState<SubjectId>('hindi');
  const [bpChapterId, setBpChapterId] = useState<string>('');
  const [bpYear, setBpYear] = useState<string>('2025');
  const [bpTitleHi, setBpTitleHi] = useState('');
  const [bpDetailsHi, setBpDetailsHi] = useState('');
  const [bpSolutionHi, setBpSolutionHi] = useState('');
  const [bpPremium, setBpPremium] = useState(true);
  const [bpPdfFile, setBpPdfFile] = useState<File | null>(null);

  // MCQ create/edit state
  const [editingMcqId, setEditingMcqId] = useState<number | null>(null);
  const [mcqSubject, setMcqSubject] = useState<SubjectId>('hindi');
  const [mcqChapterId, setMcqChapterId] = useState<string>('');
  const [mcqLabel, setMcqLabel] = useState<ContentLabel>('verified');
  const [mcqDifficulty, setMcqDifficulty] = useState<DifficultyLevel>('medium');
  const [mcqQuestionHi, setMcqQuestionHi] = useState('');
  const [mcqQuestionEn, setMcqQuestionEn] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [expHi, setExpHi] = useState('');
  const [mcqPremium, setMcqPremium] = useState(false);
  const [mcqMockEligible, setMcqMockEligible] = useState(true);
  const [mcqPublished, setMcqPublished] = useState(true);

  // Chapter create/edit state
  const [editingChapterId, setEditingChapterId] = useState<number | null>(null);
  const [chSubject, setChSubject] = useState<SubjectId>('hindi');
  const [chUnitHi, setChUnitHi] = useState('');
  const [chNumber, setChNumber] = useState('1');
  const [chTitleHi, setChTitleHi] = useState('');
  const [chTitleEn, setChTitleEn] = useState('');
  const [chMarks, setChMarks] = useState('');
  const [chNotesHi, setChNotesHi] = useState('');
  const [chListSubject, setChListSubject] = useState<SubjectId | 'all'>('hindi');
  const [chSearch, setChSearch] = useState('');

  // Library filters
  const [libSubject, setLibSubject] = useState<SubjectId | 'all'>('all');
  const [libCategory, setLibCategory] = useState<MaterialCategory | 'all'>('all');
  const [libLabel, setLibLabel] = useState<'all' | ContentLabel>('all');
  const [libPublishStatus, setLibPublishStatus] = useState<'all' | 'published' | 'draft'>('all');
  const [libPdfOnly, setLibPdfOnly] = useState(false);
  const [libQuery, setLibQuery] = useState('');

  // Students filters & inline editor
  const [studentQuery, setStudentQuery] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState<
    'all' | 'active_account' | 'inactive_account' | 'active' | 'pending' | 'expired' | 'free'
  >('all');
  const [updatingStudentId, setUpdatingStudentId] = useState<number | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [editStudentName, setEditStudentName] = useState('');
  const [editStudentPhone, setEditStudentPhone] = useState('');
  const [editStudentClass, setEditStudentClass] = useState('Class 10');

  // Payment records filters
  const [payQuery, setPayQuery] = useState('');
  const [payUpiFilter, setPayUpiFilter] = useState<string>('all');
  const [paySourceFilter, setPaySourceFilter] = useState<
    'all' | 'server_verify' | 'webhook' | 'admin_upi_verify'
  >('all');

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    apiRequest<AdminStatus>('/api/admin/status')
      .then(setAdminStatus)
      .catch(() => setAdminStatus({ mode: 'unclaimed' }));
  }, []);

  const loadAdminData = async () => {
    if (!isAdmin) return;
    try {
      const [sumRes, subRes, matRes, mcqRes, chRes, stuRes, payRes, statusRes] = await Promise.all([
        apiRequest<AdminSummary>('/api/admin/summary'),
        apiRequest<{ subjects: SubjectDbRecord[] }>('/api/subjects'),
        apiRequest<{ materials: StudyMaterial[] }>('/api/admin/materials'),
        apiRequest<{ mcqs: McqQuestion[] }>('/api/admin/mcqs'),
        apiRequest<{ chapters: ChapterItem[] }>('/api/admin/chapters'),
        apiRequest<{ students: AdminStudentRecord[] }>('/api/admin/students'),
        apiRequest<{ payments: AdminPaymentRecord[]; summary?: AdminPaymentsSummary }>('/api/admin/payments'),
        apiRequest<{ subjects: SubjectCompletenessSummary[] }>('/api/content-status'),
      ]);
      setSummary(sumRes);
      setSubjectsList(subRes.subjects || []);
      setMaterials(matRes.materials || []);
      setMcqs(mcqRes.mcqs || []);
      setAllChapters(chRes.chapters || []);
      setStudents(stuRes.students || []);
      setPayments(payRes.payments || []);
      setPaymentsSummary(payRes.summary || null);
      setContentStatus(statusRes.subjects || []);
      const isFbOwner = Boolean(isAdmin && auth.currentUser?.emailVerified);
      setFirebaseAdminLinked(isFbOwner);
      if (isFbOwner) {
        loadFirestoreCloudSummary()
          .then(async (stats) => {
            setCloudStats(stats);
            const liveSubs = subRes.subjects || [];
            const liveChaps = chRes.chapters || [];
            if (
              liveSubs.length > 0 &&
              liveChaps.length > 0 &&
              (stats.subjectsCount < liveSubs.length || stats.chaptersCount < liveChaps.length)
            ) {
              await syncAllSubjectsAndChaptersToFirestore(liveSubs, liveChaps);
              const refreshed = await loadFirestoreCloudSummary();
              setCloudStats(refreshed);
            }
          })
          .catch(() => {
            setFirebaseAdminLinked(false);
          });
      }
    } catch {
      // handled by auth guard
    }
  };

  const handleSyncSyllabusToFirebase = async () => {
    if (!firebaseAdminLinked) return;
    setSyncingSyllabusCloud(true);
    setFeedback(null);
    try {
      const liveSubs = subjectsList.length > 0 ? subjectsList : SUBJECTS;
      const result = await syncAllSubjectsAndChaptersToFirestore(liveSubs, allChapters);
      const refreshed = await loadFirestoreCloudSummary();
      setCloudStats(refreshed);
      setFeedback({
        type: 'success',
        text: t(
          lang,
          `Firebase Firestore में सभी ${result.syncedSubjects} विषय और ${result.syncedChapters} अध्याय सफलतापूर्वक सेव किए गए।`,
          `Successfully saved all ${result.syncedSubjects} subjects and ${result.syncedChapters} chapters to Firebase Firestore.`
        ),
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err.message || t(lang, 'Firebase सिंक विफल रहा।', 'Firebase sync failed.'),
      });
    } finally {
      setSyncingSyllabusCloud(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
    }
  }, [isAdmin]);

  useEffect(() => {
    if (initialPdfPreset && initialPdfPreset.nonce > 0) {
      setLocalPdfPreset(initialPdfPreset);
      setActiveTab('pdfs');
    }
  }, [initialPdfPreset]);

  const chaptersForMatSubject = useMemo(
    () => allChapters.filter((c) => c.subject_id === matSubject),
    [allChapters, matSubject]
  );

  const chaptersForMcqSubject = useMemo(
    () => allChapters.filter((c) => c.subject_id === mcqSubject),
    [allChapters, mcqSubject]
  );

  const chaptersForBpSubject = useMemo(
    () => allChapters.filter((c) => c.subject_id === bpSubject),
    [allChapters, bpSubject]
  );

  const filteredChaptersList = useMemo(() => {
    const q = chSearch.trim().toLowerCase();
    return allChapters.filter((c) => {
      if (chListSubject !== 'all' && c.subject_id !== chListSubject) return false;
      if (
        q &&
        !`${c.chapter_number} ${c.title_hi} ${c.title_en} ${c.unit_hi} ${c.unit_en}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allChapters, chListSubject, chSearch]);

  const filteredMaterials = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    return materials.filter((m) => {
      if (libSubject !== 'all' && m.subject_id !== libSubject) return false;
      if (libCategory !== 'all' && m.category !== libCategory) return false;
      if (libLabel !== 'all' && (m.content_label || 'practice') !== libLabel) return false;
      if (libPublishStatus === 'published' && m.published === 0) return false;
      if (libPublishStatus === 'draft' && m.published !== 0) return false;
      if (libPdfOnly && !m.pdf_filename) return false;
      if (q && !m.title_hi.toLowerCase().includes(q) && !(m.title_en || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [materials, libSubject, libCategory, libLabel, libPublishStatus, libPdfOnly, libQuery]);

  const filteredMcqs = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    return mcqs.filter((item) => {
      if (libSubject !== 'all' && item.subject_id !== libSubject) return false;
      if (libLabel !== 'all' && (item.content_label || 'practice') !== libLabel) return false;
      if (libPublishStatus === 'published' && item.published === 0) return false;
      if (libPublishStatus === 'draft' && item.published !== 0) return false;
      if (q && !item.question_hi.toLowerCase().includes(q) && !(item.question_en || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [mcqs, libSubject, libLabel, libPublishStatus, libQuery]);

  const boardPapersOnly = useMemo(
    () => materials.filter((m) => m.category === 'board_paper'),
    [materials]
  );

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((st) => {
      const acctStatus = st.account_status === 'inactive' ? 'inactive' : 'active';
      if (studentStatusFilter === 'active_account' && acctStatus !== 'active') return false;
      if (studentStatusFilter === 'inactive_account' && acctStatus !== 'inactive') return false;
      if (studentStatusFilter === 'active' && st.subscription_status !== 'active') return false;
      if (studentStatusFilter === 'pending' && !st.has_pending_payment) return false;
      if (studentStatusFilter === 'expired' && !st.is_expired) return false;
      if (
        studentStatusFilter === 'free' &&
        (st.subscription_status === 'active' || st.is_expired || st.has_pending_payment)
      ) {
        return false;
      }
      if (
        q &&
        !st.name.toLowerCase().includes(q) &&
        !st.email.toLowerCase().includes(q) &&
        !(st.phone || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [students, studentQuery, studentStatusFilter]);

  const subscribedStudents = useMemo(
    () =>
      students.filter(
        (st) => st.subscription_status === 'active' || st.is_expired || st.has_pending_payment
      ),
    [students]
  );

  const filteredPayments = useMemo(() => {
    const q = payQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (payUpiFilter !== 'all' && p.upi_app !== payUpiFilter) return false;
      if (paySourceFilter !== 'all' && p.verification_source !== paySourceFilter) return false;
      if (
        q &&
        !p.razorpay_payment_id.toLowerCase().includes(q) &&
        !p.razorpay_order_id.toLowerCase().includes(q) &&
        !p.student_name.toLowerCase().includes(q) &&
        !p.student_email.toLowerCase().includes(q) &&
        !(p.student_phone || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [payments, payQuery, payUpiFilter, paySourceFilter]);

  const subjectsById = useMemo(() => {
    const map: Record<string, SubjectDbRecord> = {};
    for (const s of subjectsList) {
      map[s.id] = s;
    }
    return map;
  }, [subjectsList]);

  const liveSubjects = useMemo(
    () => (subjectsList.length > 0 ? subjectsList : SUBJECTS),
    [subjectsList]
  );

  const getSubjectNameHi = (id: string) =>
    subjectsById[id]?.name_hi || SUBJECT_MAP[id as SubjectId]?.name_hi || id;

  const handleGoogleAdminAuth = async () => {
    setAuthError('');
    setGoogleAuthLoading(true);
    setManualAuthInProgress(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      // Force refresh so freshly assigned/revoked Firebase Custom Claims are immediately verified
      const idToken = await cred.user.getIdToken(true);
      let res: { token: string; user: UserProfile };
      try {
        res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/firebase-session', {
          method: 'POST',
          body: JSON.stringify({ idToken, mode: 'admin' }),
        });
      } catch (serverErr: unknown) {
        await signOut(auth).catch(() => {});
        setFirebaseAdminLinked(false);
        const msg =
          serverErr instanceof Error && serverErr.message
            ? serverErr.message
            : t(
                lang,
                'केवल अधिकृत एडमिन खाते को अनुमति है। सामान्य छात्र एडमिन डैशबोर्ड एक्सेस नहीं कर सकते।',
                'Access denied: Only the verified Admin account is permitted. Normal students cannot access Admin controls.'
              );
        setAuthError(msg);
        return;
      }
      if (res.user.role !== 'admin') {
        await signOut(auth).catch(() => {});
        setFirebaseAdminLinked(false);
        setAuthError(
          t(
            lang,
            'प्रवेश अस्वीकृत: यह खाता एडमिन के रूप में अधिकृत नहीं है।',
            'Access denied: This account is not authorized as an administrator.'
          )
        );
        return;
      }
      setAuthToken(res.token);
      setFirebaseAdminLinked(true);
      try {
        await ensureAdminDocInFirestore(cred.user);
      } catch {
        // handled by firestore rules/error handler
      }
      onAdminAuthenticated(res.user);
    } catch (err: unknown) {
      setAuthError(formatFirebaseAuthError(err, lang));
    } finally {
      setManualAuthInProgress(false);
      setGoogleAuthLoading(false);
    }
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const isClaim = adminStatus?.mode === 'unclaimed';
    if (isClaim && passcode !== confirmPasscode) {
      setAuthError(t(lang, 'दोनों पासवर्ड एक समान होने चाहिए।', 'Passcodes do not match.'));
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = isClaim ? '/api/admin/claim' : '/api/admin/login';
      const payload: Record<string, string> = { passcode };
      if (isClaim && auth.currentUser) {
        try {
          payload.idToken = await auth.currentUser.getIdToken(true);
        } catch {
          // Server will reject if neither valid admin session nor verified owner idToken is present
        }
      }
      const res = await apiRequest<{ token: string; user: UserProfile }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setPasscode('');
      setConfirmPasscode('');
      onAdminAuthenticated(res.user);
      setAdminStatus({ mode: 'claimed' });
    } catch (err: any) {
      setAuthError(err.message || t(lang, 'एडमिन लॉगिन विफल रहा।', 'Admin login failed.'));
    } finally {
      setAuthLoading(false);
    }
  };

  const startCreateSubject = () => {
    setEditingSubjectId(null);
    setCreatingSubject(true);
    setSubIdInput('');
    setSubCode('900');
    setSubNameHi('');
    setSubNameEn('');
    setSubTaglineHi('');
    setSubBookHi('');
    setSubBookEn('');
    setSubPatternHi('');
    setSubTheoryMarks('70');
    setSubInternalMarks('30');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startEditSubject = (subjectId: string) => {
    const dbSub = subjectsById[subjectId];
    const fallback = SUBJECT_MAP[subjectId as SubjectId];
    setCreatingSubject(false);
    setEditingSubjectId(subjectId);
    setSubIdInput(subjectId);
    setSubCode(dbSub?.code || fallback?.code || '900');
    setSubNameHi(dbSub?.name_hi || fallback?.name_hi || subjectId);
    setSubNameEn(dbSub?.name_en || fallback?.name_en || subjectId);
    setSubTaglineHi(dbSub?.tagline_hi || fallback?.tagline_hi || '');
    setSubBookHi(dbSub?.book_title_hi || fallback?.book_title_hi || '');
    setSubBookEn(dbSub?.book_title_en || fallback?.book_title_en || '');
    setSubPatternHi(dbSub?.exam_pattern_hi || fallback?.exam_pattern_hi || '');
    setSubTheoryMarks(String(dbSub?.theory_marks ?? fallback?.theory_marks ?? 70));
    setSubInternalMarks(String(dbSub?.internal_marks ?? fallback?.internal_marks ?? 30));
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubjectCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const subjectPayload = {
        id: subIdInput.trim() as SubjectId,
        code: subCode.trim() || '900',
        name_hi: subNameHi,
        name_en: subNameEn,
        tagline_hi: subTaglineHi,
        tagline_en: subTaglineHi,
        book_title_hi: subBookHi,
        book_title_en: subBookEn || subBookHi,
        exam_pattern_hi: subPatternHi,
        exam_pattern_en: subPatternHi,
        theory_marks: Number(subTheoryMarks || 70),
        internal_marks: Number(subInternalMarks || 30),
      };
      await saveSubjectDirectlyToFirestore(subjectPayload, 0);
      await apiRequest<{ ok: boolean; subject: SubjectDbRecord }>('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify(subjectPayload),
      }).catch(() => {});
      setCreatingSubject(false);
      setFeedback({
        type: 'success',
        text: t(lang, 'Save Ho Gaya! नया विषय Firebase Firestore में जोड़ा गया।', 'New subject saved to Firebase Firestore.'),
      });
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'नया विषय जोड़ने में त्रुटि।', 'Failed to add new subject.') });
    } finally {
      setSaving(false);
    }
  };

  const handleSubjectSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubjectId) return;
    setSaving(true);
    setFeedback(null);
    try {
      const subjectPayload = {
        id: editingSubjectId as SubjectId,
        code: subCode.trim() || '900',
        name_hi: subNameHi,
        name_en: subNameEn,
        tagline_hi: subTaglineHi,
        tagline_en: subTaglineHi,
        book_title_hi: subBookHi,
        book_title_en: subBookEn || subBookHi,
        exam_pattern_hi: subPatternHi,
        exam_pattern_en: subPatternHi,
        theory_marks: Number(subTheoryMarks || 70),
        internal_marks: Number(subInternalMarks || 30),
      };
      const chTotal = allChapters.filter((c) => c.subject_id === editingSubjectId).length;
      await saveSubjectDirectlyToFirestore(subjectPayload, chTotal);
      await apiRequest<{ ok: boolean; subject: SubjectDbRecord }>(`/api/admin/subjects/${editingSubjectId}`, {
        method: 'PUT',
        body: JSON.stringify(subjectPayload),
      }).catch(() => {});
      setEditingSubjectId(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'Save Ho Gaya! विषय विवरण Firebase Firestore में सहेजा गया।', 'Subject metadata saved to Firebase Firestore.'),
      });
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'विषय अपडेट विफल रहा।', 'Failed to update subject.') });
    } finally {
      setSaving(false);
    }
  };

  const deleteSubject = async (subjectId: string) => {
    setFeedback(null);
    try {
      await deleteSubjectFromFirestore(subjectId);
      await markItemDeletedInFirestore('subject', subjectId).catch(() => {});
      await apiRequest(`/api/admin/subjects/${subjectId}`, { method: 'DELETE' }).catch(() => {});
      setConfirmDeleteKey(null);
      if (editingSubjectId === subjectId) setEditingSubjectId(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'विषय Firebase Firestore से हटा दिया गया।', 'Subject deleted from Firebase Firestore.'),
      });
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'विषय हटाने में त्रुटि।', 'Failed to delete subject.') });
    }
  };

  const exportPaymentsCsv = () => {
    if (filteredPayments.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Payment ID',
      'Order ID',
      'Student ID',
      'Student Name',
      'Student Email',
      'Student Phone',
      'Plan',
      'Amount INR',
      'UPI App',
      'Verification Source',
      'Status',
      'Payment Date',
      'Expiry Date',
    ];
    const rows = filteredPayments.map((p) =>
      [
        p.razorpay_payment_id,
        p.razorpay_order_id,
        p.student_id,
        p.student_name,
        p.student_email,
        p.student_phone,
        p.plan_name,
        Math.round(p.amount_paise / 100),
        p.upi_app,
        p.verification_source,
        p.status,
        p.payment_date,
        p.expiry_date,
      ]
        .map(esc)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `upboard_topper_verified_payments_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetMaterialForm = () => {
    setEditingMaterialId(null);
    setEditingMaterialPdf(null);
    setMatTitleHi('');
    setMatTitleEn('');
    setMatContentHi('');
    setMatContentEn('');
    setMatAnswerHi('');
    setMatAnswerEn('');
    setMatPublished(true);
    setMatPdfFile(null);
  };

  const startEditMaterial = (m: StudyMaterial) => {
    setEditingMaterialId(m.id);
    setMatSubject(m.subject_id);
    setMatChapterId(m.chapter_id ? String(m.chapter_id) : '');
    setMatCategory(m.category);
    setMatLabel(m.content_label || 'verified');
    setMatTitleHi(m.title_hi || '');
    setMatTitleEn(m.title_en || '');
    setMatContentHi(m.content_hi || '');
    setMatContentEn(m.content_en || '');
    setMatAnswerHi(m.answer_hi || '');
    setMatAnswerEn(m.answer_en || '');
    setMatExamYear(m.exam_year ? String(m.exam_year) : '2025');
    setMatPremium(m.is_premium === 1);
    setMatPublished(m.published !== 0);
    setMatPdfFile(null);
    setEditingMaterialPdf(
      m.pdf_filename && m.pdf_filename !== 'LOCKED_PREMIUM'
        ? { filename: m.pdf_filename, originalName: m.pdf_original_name || m.pdf_filename }
        : null
    );
    setActiveTab('material');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      let uploadedPdfUrl = '';
      let uploadedPdfFilename = '';
      let uploadedPdfName = '';
      if (matPdfFile) {
        const up = await uploadFileDirectToSupabase({
          file: matPdfFile,
          kind: 'pdf',
          folder: `materials-${matSubject}`,
          onProgress: setDirectUploadProgress,
        });
        uploadedPdfUrl = up.provider === 'supabase' ? up.publicUrl : '';
        uploadedPdfFilename = up.provider === 'server' ? (up.filename || up.objectPath) : '';
        uploadedPdfName = up.originalName;
      }

      const payload = {
        subject_id: matSubject,
        chapter_id: matChapterId || undefined,
        category: matCategory,
        content_label: matLabel,
        title_hi: matTitleHi,
        title_en: matTitleEn || matTitleHi,
        content_hi: matContentHi,
        content_en: matContentEn || matContentHi,
        answer_hi: matAnswerHi,
        answer_en: matAnswerEn || matAnswerHi,
        exam_year: matCategory === 'board_paper' && matExamYear ? matExamYear : undefined,
        is_premium: matPremium ? '1' : '0',
        published: matPublished ? '1' : '0',
        storage_url: uploadedPdfUrl || undefined,
        uploaded_filename: uploadedPdfFilename || undefined,
        pdf_original_name: uploadedPdfName || undefined,
      };

      if (editingMaterialId) {
        const res = await apiRequest<{ ok: boolean; pdf_filename?: string | null; pdf_original_name?: string | null }>(
          `/api/admin/materials/${editingMaterialId}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        setDirectUploadProgress(IDLE_UPLOAD_PROGRESS);
        if (firebaseAdminLinked) {
          void syncMaterialToFirestore(editingMaterialId, {
            subjectId: matSubject,
            chapterId: matChapterId ? Number(matChapterId) : null,
            category: matCategory,
            contentLabel: matLabel,
            titleHi: matTitleHi,
            titleEn: matTitleEn || matTitleHi,
            contentHi: matContentHi,
            contentEn: matContentEn || matContentHi,
            answerHi: matAnswerHi,
            answerEn: matAnswerEn || matAnswerHi,
            examYear: matCategory === 'board_paper' && matExamYear ? Number(matExamYear) : null,
            pdfFilename: res.pdf_filename || null,
            pdfOriginalName: res.pdf_original_name || null,
            isPremium: matPremium,
            published: matPublished,
          }).catch(() => {});
        }
        setFeedback({
          type: 'success',
          text: t(lang, 'सामग्री सफलतापूर्वक अपडेट हो गई है।', 'Content updated successfully.'),
        });
      } else {
        const res = await apiRequest<{ id: number; pdf_filename?: string | null; pdf_original_name?: string | null }>(
          '/api/admin/materials',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        setDirectUploadProgress(IDLE_UPLOAD_PROGRESS);
        if (firebaseAdminLinked && res.id) {
          void syncMaterialToFirestore(res.id, {
            subjectId: matSubject,
            chapterId: matChapterId ? Number(matChapterId) : null,
            category: matCategory,
            contentLabel: matLabel,
            titleHi: matTitleHi,
            titleEn: matTitleEn || matTitleHi,
            contentHi: matContentHi,
            contentEn: matContentEn || matContentHi,
            answerHi: matAnswerHi,
            answerEn: matAnswerEn || matAnswerHi,
            examYear: matCategory === 'board_paper' && matExamYear ? Number(matExamYear) : null,
            pdfFilename: res.pdf_filename || null,
            pdfOriginalName: res.pdf_original_name || null,
            isPremium: matPremium,
            published: matPublished,
          }).catch(() => {});
        }
        setFeedback({
          type: 'success',
          text: matPublished
            ? t(lang, 'नई शैक्षणिक सामग्री सफलतापूर्वक प्रकाशित हो गई है।', 'Educational material published successfully.')
            : t(lang, 'सामग्री ड्राफ्ट (अप्रकाशित) के रूप में सहेजी गई।', 'Material saved as unpublished draft.'),
        });
      }

      resetMaterialForm();
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'अपलोड विफल रहा।', 'Upload failed.') });
    } finally {
      setSaving(false);
    }
  };

  const handleBoardPaperSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      let uploadedBpUrl = '';
      let uploadedBpFilename = '';
      let uploadedBpName = '';
      if (bpPdfFile) {
        const up = await uploadFileDirectToSupabase({
          file: bpPdfFile,
          kind: 'pdf',
          folder: `board-papers-${bpSubject}-${bpYear}`,
          onProgress: setDirectUploadProgress,
        });
        uploadedBpUrl = up.provider === 'supabase' ? up.publicUrl : '';
        uploadedBpFilename = up.provider === 'server' ? (up.filename || up.objectPath) : '';
        uploadedBpName = up.originalName;
      }
      const res = await apiRequest<{ id: number; pdf_filename?: string | null; pdf_original_name?: string | null }>(
        '/api/admin/materials',
        {
          method: 'POST',
          body: JSON.stringify({
            subject_id: bpSubject,
            chapter_id: bpChapterId || undefined,
            category: 'board_paper',
            content_label: 'verified',
            exam_year: bpYear,
            title_hi: bpTitleHi,
            title_en: bpTitleHi,
            content_hi: bpDetailsHi,
            content_en: bpDetailsHi,
            answer_hi: bpSolutionHi,
            answer_en: bpSolutionHi,
            is_premium: bpPremium ? '1' : '0',
            storage_url: uploadedBpUrl || undefined,
            uploaded_filename: uploadedBpFilename || undefined,
            pdf_original_name: uploadedBpName || undefined,
          }),
        }
      );
      setDirectUploadProgress(IDLE_UPLOAD_PROGRESS);
      if (firebaseAdminLinked && res.id) {
        void syncMaterialToFirestore(res.id, {
          subjectId: bpSubject,
          chapterId: bpChapterId ? Number(bpChapterId) : null,
          category: 'board_paper',
          contentLabel: 'verified',
          titleHi: bpTitleHi,
          titleEn: bpTitleHi,
          contentHi: bpDetailsHi,
          contentEn: bpDetailsHi,
          answerHi: bpSolutionHi,
          answerEn: bpSolutionHi,
          examYear: Number(bpYear),
          pdfFilename: res.pdf_filename || null,
          pdfOriginalName: res.pdf_original_name || null,
          isPremium: bpPremium,
        }).catch(() => {});
      }
      setBpChapterId('');
      setBpTitleHi('');
      setBpDetailsHi('');
      setBpSolutionHi('');
      setBpPdfFile(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'सत्यापित बोर्ड प्रश्न-पत्र एवं हल प्रकाशित हो गया।', 'Verified previous-year board paper published.'),
      });
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'बोर्ड पेपर अपलोड विफल रहा।', 'Board paper upload failed.') });
    } finally {
      setSaving(false);
    }
  };

  const resetMcqForm = () => {
    setEditingMcqId(null);
    setMcqQuestionHi('');
    setMcqQuestionEn('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setExpHi('');
    setCorrectOpt('A');
    setMcqLabel('verified');
    setMcqDifficulty('medium');
    setMcqPremium(false);
    setMcqMockEligible(true);
    setMcqPublished(true);
  };

  const startEditMcq = (q: McqQuestion) => {
    setEditingMcqId(q.id);
    setMcqSubject(q.subject_id);
    setMcqChapterId(q.chapter_id ? String(q.chapter_id) : '');
    setMcqLabel(q.content_label || 'verified');
    setMcqDifficulty(q.difficulty || 'medium');
    setMcqQuestionHi(q.question_hi);
    setMcqQuestionEn(q.question_en || '');
    setOptA(q.option_a_hi);
    setOptB(q.option_b_hi);
    setOptC(q.option_c_hi);
    setOptD(q.option_d_hi);
    setCorrectOpt(q.correct_option || 'A');
    setExpHi(q.explanation_hi || '');
    setMcqPremium(q.is_premium === 1);
    setMcqMockEligible(q.is_mock_eligible === 1);
    setMcqPublished(q.published !== 0);
    setActiveTab('mcq');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMcqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const payload = {
        subject_id: mcqSubject,
        chapter_id: mcqChapterId ? Number(mcqChapterId) : null,
        content_label: mcqLabel,
        difficulty: mcqDifficulty,
        question_hi: mcqQuestionHi,
        question_en: mcqQuestionEn || mcqQuestionHi,
        option_a_hi: optA,
        option_b_hi: optB,
        option_c_hi: optC,
        option_d_hi: optD,
        correct_option: correctOpt,
        explanation_hi: expHi,
        is_premium: mcqPremium,
        is_mock_eligible: mcqMockEligible,
        published: mcqPublished,
      };
      if (editingMcqId) {
        await apiRequest(`/api/admin/mcqs/${editingMcqId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (firebaseAdminLinked) {
          void syncMcqToFirestore(editingMcqId, {
            subjectId: mcqSubject,
            chapterId: mcqChapterId ? Number(mcqChapterId) : null,
            contentLabel: mcqLabel,
            difficulty: mcqDifficulty,
            questionHi: mcqQuestionHi,
            questionEn: mcqQuestionEn || mcqQuestionHi,
            optionAHi: optA,
            optionBHi: optB,
            optionCHi: optC,
            optionDHi: optD,
            correctOption: correctOpt,
            explanationHi: expHi,
            isPremium: mcqPremium,
            isMockEligible: mcqMockEligible,
            published: mcqPublished,
          }).catch(() => {});
        }
        setFeedback({
          type: 'success',
          text: t(lang, 'MCQ प्रश्न सफलतापूर्वक अपडेट हो गया।', 'MCQ question updated successfully.'),
        });
      } else {
        const res = await apiRequest<{ id: number }>('/api/admin/mcqs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (firebaseAdminLinked && res.id) {
          void syncMcqToFirestore(res.id, {
            subjectId: mcqSubject,
            chapterId: mcqChapterId ? Number(mcqChapterId) : null,
            contentLabel: mcqLabel,
            difficulty: mcqDifficulty,
            questionHi: mcqQuestionHi,
            questionEn: mcqQuestionEn || mcqQuestionHi,
            optionAHi: optA,
            optionBHi: optB,
            optionCHi: optC,
            optionDHi: optD,
            correctOption: correctOpt,
            explanationHi: expHi,
            isPremium: mcqPremium,
            isMockEligible: mcqMockEligible,
            published: mcqPublished,
          }).catch(() => {});
        }
        setFeedback({
          type: 'success',
          text: mcqPublished
            ? t(lang, 'नया MCQ प्रश्न सफलतापूर्वक प्रकाशित किया गया।', 'New MCQ published successfully.')
            : t(lang, 'नया MCQ ड्राफ्ट के रूप में सहेजा गया।', 'New MCQ saved as unpublished draft.'),
        });
      }
      resetMcqForm();
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'MCQ सेव करने में त्रुटि।', 'Failed to save MCQ.') });
    } finally {
      setSaving(false);
    }
  };

  const resetChapterForm = () => {
    setEditingChapterId(null);
    setChUnitHi('');
    setChTitleHi('');
    setChTitleEn('');
    setChMarks('');
    setChNotesHi('');
    setChNumber('1');
  };

  const startEditChapter = (ch: ChapterItem) => {
    setEditingChapterId(ch.id);
    setChSubject(ch.subject_id);
    setChUnitHi(ch.unit_hi);
    setChNumber(String(ch.chapter_number));
    setChTitleHi(ch.title_hi);
    setChTitleEn(ch.title_en);
    setChMarks(ch.marks_weightage || '');
    setChNotesHi(ch.syllabus_notes_hi || '');
    setActiveTab('chapter');
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChapterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const payload = {
        subject_id: chSubject,
        unit_hi: chUnitHi,
        unit_en: chUnitHi,
        chapter_number: Number(chNumber || 1),
        title_hi: chTitleHi,
        title_en: chTitleEn || chTitleHi,
        marks_weightage: chMarks,
        syllabus_notes_hi: chNotesHi,
        syllabus_notes_en: chNotesHi,
      };
      if (editingChapterId) {
        await saveChapterDirectlyToFirestore(editingChapterId, payload);
        await apiRequest(`/api/admin/chapters/${editingChapterId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }).catch(() => {});
        setFeedback({
          type: 'success',
          text: t(lang, 'Save Ho Gaya! अध्याय Firebase Firestore में अपडेट हो गया।', 'Syllabus chapter updated in Firebase Firestore.'),
        });
      } else {
        const localRes = await apiRequest<{ id: number }>('/api/admin/chapters', {
          method: 'POST',
          body: JSON.stringify(payload),
        }).catch(() => null);
        const chapterId = localRes?.id && Number.isInteger(localRes.id) && localRes.id > 0 ? localRes.id : Date.now();
        await saveChapterDirectlyToFirestore(chapterId, payload);
        setFeedback({
          type: 'success',
          text: t(lang, 'Save Ho Gaya! नया अध्याय Firebase Firestore में जोड़ा गया।', 'Official syllabus chapter saved to Firebase Firestore.'),
        });
      }
      resetChapterForm();
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'अध्याय सेव करने में त्रुटि।', 'Failed to save chapter.') });
    } finally {
      setSaving(false);
    }
  };

  const toggleMaterialPremium = async (id: number, current: number) => {
    const nextPremium = current ? 0 : 1;
    await apiRequest(`/api/admin/materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_premium: nextPremium }),
    });
    if (firebaseAdminLinked) {
      const mat = materials.find((m) => m.id === id);
      if (mat) {
        void syncMaterialToFirestore(id, {
          subjectId: mat.subject_id,
          chapterId: mat.chapter_id,
          category: mat.category,
          contentLabel: mat.content_label || 'verified',
          titleHi: mat.title_hi,
          titleEn: mat.title_en,
          contentHi: mat.content_hi,
          contentEn: mat.content_en,
          answerHi: mat.answer_hi,
          answerEn: mat.answer_en,
          examYear: mat.exam_year,
          pdfFilename: mat.pdf_filename,
          pdfOriginalName: mat.pdf_original_name,
          isPremium: nextPremium === 1,
        }).catch(() => {});
      }
    }
    loadAdminData();
    onContentChanged();
  };

  const toggleMaterialLabel = async (id: number, current: ContentLabel) => {
    const nextLabel: ContentLabel = current === 'verified' ? 'practice' : 'verified';
    await apiRequest(`/api/admin/materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ content_label: nextLabel }),
    });
    if (firebaseAdminLinked) {
      const mat = materials.find((m) => m.id === id);
      if (mat) {
        void syncMaterialToFirestore(id, {
          subjectId: mat.subject_id,
          chapterId: mat.chapter_id,
          category: mat.category,
          contentLabel: nextLabel,
          titleHi: mat.title_hi,
          titleEn: mat.title_en,
          contentHi: mat.content_hi,
          contentEn: mat.content_en,
          answerHi: mat.answer_hi,
          answerEn: mat.answer_en,
          examYear: mat.exam_year,
          pdfFilename: mat.pdf_filename,
          pdfOriginalName: mat.pdf_original_name,
          isPremium: mat.is_premium === 1,
        }).catch(() => {});
      }
    }
    loadAdminData();
    onContentChanged();
  };

  const toggleMaterialPublished = async (id: number, currentPublished: number | undefined) => {
    const nextPublished = currentPublished === 0 ? 1 : 0;
    await apiRequest(`/api/admin/materials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ published: nextPublished }),
    });
    if (firebaseAdminLinked) {
      const mat = materials.find((m) => m.id === id);
      if (mat) {
        void syncMaterialToFirestore(id, {
          subjectId: mat.subject_id,
          chapterId: mat.chapter_id,
          category: mat.category,
          contentLabel: mat.content_label || 'verified',
          titleHi: mat.title_hi,
          titleEn: mat.title_en,
          contentHi: mat.content_hi,
          contentEn: mat.content_en,
          answerHi: mat.answer_hi,
          answerEn: mat.answer_en,
          examYear: mat.exam_year,
          pdfFilename: mat.pdf_filename,
          pdfOriginalName: mat.pdf_original_name,
          isPremium: mat.is_premium === 1,
          published: nextPublished === 1,
        }).catch(() => {});
      }
    }
    loadAdminData();
    onContentChanged();
  };

  const toggleMcqPublished = async (id: number, currentPublished: number | undefined) => {
    const nextPublished = currentPublished === 0 ? 1 : 0;
    await apiRequest(`/api/admin/mcqs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ published: nextPublished }),
    });
    if (firebaseAdminLinked) {
      const q = mcqs.find((item) => item.id === id);
      if (q) {
        void syncMcqToFirestore(id, {
          subjectId: q.subject_id,
          chapterId: q.chapter_id,
          contentLabel: q.content_label || 'verified',
          difficulty: q.difficulty || 'medium',
          questionHi: q.question_hi,
          questionEn: q.question_en,
          optionAHi: q.option_a_hi,
          optionBHi: q.option_b_hi,
          optionCHi: q.option_c_hi,
          optionDHi: q.option_d_hi,
          correctOption: q.correct_option || 'A',
          explanationHi: q.explanation_hi,
          isPremium: q.is_premium === 1,
          isMockEligible: q.is_mock_eligible === 1,
          published: nextPublished === 1,
        }).catch(() => {});
      }
    }
    loadAdminData();
    onContentChanged();
  };

  const deleteMaterial = async (id: number) => {
    await apiRequest(`/api/admin/materials/${id}`, { method: 'DELETE' });
    if (firebaseAdminLinked) {
      void deleteMaterialFromFirestore(id).catch(() => {});
    }
    setConfirmDeleteKey(null);
    loadAdminData();
    onContentChanged();
  };

  const deleteMcq = async (id: number) => {
    await apiRequest(`/api/admin/mcqs/${id}`, { method: 'DELETE' });
    if (firebaseAdminLinked) {
      void deleteMcqFromFirestore(id).catch(() => {});
    }
    setConfirmDeleteKey(null);
    loadAdminData();
    onContentChanged();
  };

  const deleteChapter = async (id: number) => {
    setFeedback(null);
    try {
      await deleteChapterFromFirestore(id);
      await markItemDeletedInFirestore('chapter', id).catch(() => {});
      await apiRequest(`/api/admin/chapters/${id}`, { method: 'DELETE' }).catch(() => {});
      setConfirmDeleteKey(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'अध्याय Firebase Firestore से हटा दिया गया।', 'Chapter deleted from Firebase Firestore.'),
      });
      loadAdminData();
      onContentChanged();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'अध्याय हटाने में त्रुटि।', 'Failed to delete chapter.') });
    }
  };

  const updateStudentSubscription = async (studentId: number, action: 'activate' | 'revoke') => {
    setUpdatingStudentId(studentId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; subscription_expires_at?: string | null }>(
        `/api/admin/students/${studentId}/subscription`,
        {
          method: 'PATCH',
          body: JSON.stringify(action === 'activate' ? { action: 'activate', days: 365 } : { action: 'revoke' }),
        }
      );
      if (firebaseAdminLinked) {
        const stu = students.find((s) => s.id === studentId);
        if (stu?.firebase_uid) {
          await syncStudentSubToFirestore(stu.firebase_uid, action, res.subscription_expires_at).catch((syncErr) => {
            console.warn('[AdminDashboard Firestore sync]', syncErr);
          });
        }
      }
      setFeedback({
        type: 'success',
        text:
          action === 'activate'
            ? t(lang, 'छात्र की प्रीमियम सदस्यता (365 दिन) सक्रिय कर दी गई है।', 'Student Premium membership activated for 365 days.')
            : t(lang, 'छात्र को निःशुल्क प्लान पर वापस कर दिया गया है।', 'Student subscription reverted to Free Demo.'),
      });
      setSuperOverviewNonce((n) => n + 1);
      loadAdminData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'सदस्यता अपडेट विफल रहा।', 'Failed to update subscription.') });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const updateStudentAccountStatus = async (studentId: number, nextStatus: 'active' | 'inactive') => {
    setUpdatingStudentId(studentId);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/students/${studentId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ account_status: nextStatus }),
      });
      if (firebaseAdminLinked) {
        const stu = students.find((s) => s.id === studentId);
        if (stu?.firebase_uid) {
          void syncStudentAccountStatusToFirestore(stu.firebase_uid, nextStatus).catch(() => {});
        }
      }
      setFeedback({
        type: 'success',
        text:
          nextStatus === 'active'
            ? t(lang, 'छात्र खाता अनब्लॉक व पुनः सक्रिय कर दिया गया है।', 'Student account unblocked and activated.')
            : t(
                lang,
                'छात्र खाता ब्लॉक कर दिया गया है और सभी सक्रिय सत्र समाप्त कर दिए गए हैं।',
                'Student account blocked and all active sessions revoked.'
              ),
      });
      setSuperOverviewNonce((n) => n + 1);
      loadAdminData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'खाता स्थिति अपडेट विफल रही।', 'Failed to update account status.') });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const startEditStudent = (st: AdminStudentRecord) => {
    setEditingStudentId(st.id);
    setEditStudentName(st.name || '');
    setEditStudentPhone(st.phone || '');
    setEditStudentClass(st.class_name || 'Class 10');
    setFeedback(null);
  };

  const saveStudentDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudentId) return;
    setUpdatingStudentId(editingStudentId);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/students/${editingStudentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editStudentName.trim(),
          phone: editStudentPhone.trim(),
          class_name: editStudentClass.trim() || 'Class 10',
        }),
      });
      setEditingStudentId(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'छात्र विवरण सफलतापूर्वक अपडेट हो गया।', 'Student account details updated.'),
      });
      setSuperOverviewNonce((n) => n + 1);
      loadAdminData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'छात्र विवरण अपडेट विफल रहा।', 'Failed to update student details.') });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const deleteStudent = async (studentId: number) => {
    setUpdatingStudentId(studentId);
    try {
      const stu = students.find((s) => s.id === studentId);
      await apiRequest(`/api/admin/students/${studentId}`, { method: 'DELETE' });
      if (firebaseAdminLinked && stu?.firebase_uid) {
        void deleteStudentFromFirestore(stu.firebase_uid).catch(() => {});
      }
      setConfirmDeleteKey(null);
      if (editingStudentId === studentId) setEditingStudentId(null);
      if (profileModalStudentId === studentId) setProfileModalStudentId(null);
      setFeedback({
        type: 'success',
        text: t(lang, 'छात्र खाता हटा दिया गया है।', 'Student account removed.'),
      });
      setSuperOverviewNonce((n) => n + 1);
      loadAdminData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || t(lang, 'खाता हटाने में त्रुटि।', 'Failed to delete account.') });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const categoryName = (cat: MaterialCategory) => {
    switch (cat) {
      case 'book':
        return t(lang, 'पुस्तक / PDF', 'Book / PDF');
      case 'note':
        return t(lang, 'अध्याय नोट्स', 'Chapter Notes');
      case 'important_qa':
        return t(lang, 'महत्वपूर्ण प्रश्न', 'Important Q&A');
      case 'very_short_answer':
        return t(lang, 'अति लघु उत्तरीय', 'Very Short');
      case 'short_answer':
        return t(lang, 'लघु उत्तरीय', 'Short Answer');
      case 'long_answer':
        return t(lang, 'दीर्घ उत्तरीय', 'Long Answer');
      case 'board_paper':
        return t(lang, 'बोर्ड पेपर', 'Board Paper');
    }
  };

  // --- STRICT ROLE GUARD: Block logged-in Student accounts from Admin onboarding/controls ---
  if (user && user.role === 'student') {
    return (
      <div className="mx-auto max-w-md space-y-5 py-8 pb-12">
        <div className="rounded-2xl border border-rose-500/40 bg-[#0B1830] p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="mt-3 text-xs font-semibold text-rose-300">
            {t(lang, 'प्रवेश प्रतिबंधित · Role Protected', 'Access Restricted · Role Protected')}
          </p>
          <h1 className="mt-1 text-xl font-bold text-[#F4F1E8]">
            {t(lang, 'छात्र खाते से एडमिन पैनल अनुमत नहीं है', 'Admin Panel Restricted for Students')}
          </h1>
          <p className="mt-2 text-xs leading-5 text-[#C7C4B8]">
            {t(
              lang,
              `आप अभी छात्र भूमिका (${user.email || user.name}) से लॉगिन हैं। केवल Firebase Custom Claim या सत्यापित स्वामी एडमिन खाते को ही एडमिन नियंत्रण की अनुमति है।`,
              `You are signed in with a Student role (${user.email || user.name}). Only authorized Admin accounts verified via Firebase Auth Custom Claims or Owner verification can access Admin features.`
            )}
          </p>
          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 py-2.5 text-xs font-bold text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#102347]"
            >
              <LogOut className="h-4 w-4" />
              <span>{t(lang, 'छात्र खाते से लॉगआउट करें (एडमिन स्विच हेतु)', 'Sign Out of Student Account')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- ADMIN AUTH GATE (First-run claim OR Passcode Login) ---
  if (!isAdmin) {
    const isUnclaimed = adminStatus?.mode === 'unclaimed';
    return (
      <div className="mx-auto max-w-md space-y-6 py-4 pb-12">
        <div className="text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#E8BE59]" />
          <p className="mt-3 text-xs font-semibold text-[#E8BE59]">
            {t(lang, `स्वामी एवं मुख्य एडमिन: ${APP_OWNER}`, `App Owner & Chief Admin: ${APP_OWNER}`)}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8]">
            {isUnclaimed
              ? t(lang, 'प्रथम-बार सुरक्षित एडमिन पासवर्ड सेट करें', 'First-Run Admin Password Setup')
              : t(lang, 'एडमिन CMS डैशबोर्ड लॉगिन', 'Admin CMS Dashboard Login')}
          </h1>
          <p className="mt-2 text-xs leading-5 text-[#C7C4B8]">
            {isUnclaimed
              ? t(
                  lang,
                  'सर्वर पर अभी एडमिन पासवर्ड सेट नहीं है। पहली बार अपना सुरक्षित एडमिन पासवर्ड बनाएं (कम से कम 8 अक्षर)। यह सर्वर डेटाबेस में सुरक्षित हैश के रूप में सहेजा जाएगा।',
                  'No server Admin password is set yet. Create your secure one-time Admin password (min 8 chars) to lock and manage content.'
                )
              : t(
                  lang,
                  'सभी 6 विषयों के अध्याय, पुस्तकें, नोट्स, प्रश्नोत्तर, 10 वर्ष के बोर्ड पेपर, PDF एवं छात्र सदस्यता प्रबंधित करने के लिए एडमिन पासकोड दर्ज करें।',
                  'Enter your Admin passcode to manage chapters, books, notes, Q&As, 10-year board papers, PDFs, students & subscriptions.'
                )}
          </p>
        </div>

        <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
          <button
            type="button"
            disabled={googleAuthLoading || authLoading}
            onClick={handleGoogleAdminAuth}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {googleAuthLoading
                ? t(lang, 'Firebase स्वामी सत्यापन हो रहा है...', 'Verifying Owner with Firebase...')
                : t(lang, 'Google से स्वामी लॉगिन (Firebase Auth)', 'Owner Sign In with Google (Firebase Auth)')}
            </span>
          </button>

          <p className="text-center text-[11px] text-[#959BB0]">
            {t(
              lang,
              'केवल सत्यापित स्वामी खाता (MR, RITESH BABU) स्वीकृत है — छात्रों का प्रवेश पूर्णतः प्रतिबंधित है।',
              'Only verified owner account (MR, RITESH BABU) is authorized — student access is strictly blocked.'
            )}
          </p>

          <div className="flex items-center gap-3 text-[11px] text-[#959BB0]">
            <span className="h-px flex-1 bg-[#1E3766]" />
            <span>{t(lang, 'अथवा सुरक्षित एडमिन पासकोड', 'or Admin Passcode')}</span>
            <span className="h-px flex-1 bg-[#1E3766]" />
          </div>

          <form onSubmit={handleAdminAuth} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {isUnclaimed
                  ? t(lang, 'नया एडमिन पासवर्ड (न्यूनतम 8 अक्षर)', 'Create Admin Password (min 8 chars)')
                  : t(lang, 'एडमिन पासकोड', 'Admin Passcode')}
              </span>
              <input
                type="password"
                required
                minLength={isUnclaimed ? 8 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="••••••••"
                className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              />
            </label>

            {isUnclaimed && (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'पासवर्ड की पुष्टि करें', 'Confirm Admin Password')}
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>
            )}

            {authError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || googleAuthLoading}
              className="min-h-[46px] w-full rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-5 py-2.5 text-sm font-bold text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#102347] disabled:opacity-60"
            >
              {authLoading
                ? t(lang, 'सत्यापन हो रहा है...', 'Verifying...')
                : isUnclaimed
                  ? t(lang, 'एडमिन पासवर्ड सेट करें और खोलें', 'Set Admin Password & Enter')
                  : t(lang, 'पासकोड से एडमिन CMS खोलें', 'Unlock with Admin Passcode')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // --- AUTHENTICATED ADMIN CMS DASHBOARD ---
  return (
    <div className="space-y-8 pb-12">
      {/* Top Admin-Only App Control Button */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => {
            if (selectedClass === '12') {
              setC12TabSignal({ tab: 'overview', nonce: Date.now() });
            } else {
              setActiveTab('app_control');
            }
            setFeedback(null);
          }}
          className={`flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 px-6 py-3.5 text-base font-extrabold transition-colors sm:text-lg ${
            activeTab === 'app_control'
              ? 'border-[#F6DC8C] bg-[#E8BE59] text-[#071124]'
              : 'border-[#D9A93E] bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
          }`}
        >
          <span>
            {selectedClass === '12'
              ? '➕ Class 12th Me Kuch Bhi Jodo / Hatao'
              : t(lang, '➕ App Me Kuch Bhi Jodo / Hatao', '➕ Add / Manage Anything in App')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('support_messages');
            setFeedback(null);
          }}
          className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border px-5 py-3 text-sm font-bold transition-colors shrink-0 ${
            activeTab === 'support_messages'
              ? 'border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
              : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
          }`}
        >
          <span>💬 Doubt Messages / My Number</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('referrals');
            setFeedback(null);
          }}
          className={`flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border px-5 py-3 text-sm font-bold transition-colors shrink-0 ${
            activeTab === 'referrals'
              ? 'border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
              : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
          }`}
        >
          <span>🎁 Referrals (₹50)</span>
        </button>
      </div>

      <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-6">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-semibold leading-snug text-[#E8BE59]">
            {t(lang, `सुपर एडमिन एवं कंटेंट मैनेजमेंट सिस्टम · ${APP_OWNER}`, `Super Admin & Content Management System · ${APP_OWNER}`)}
          </p>
          <h1 className="font-sans text-lg font-extrabold leading-[1.3] text-[#F4F1E8] break-words sm:text-2xl">
            <span className="block">UP BOARD CLASS 10 &amp; 12 TOPPER</span>
            <span className="block text-base font-bold text-[#E8BE59] sm:text-xl">
              {selectedClass === '12'
                ? 'Class 12th सुपर एडमिन व CMS डैशबोर्ड'
                : t(lang, 'सुपर एडमिन व CMS डैशबोर्ड', 'Super Admin & CMS Dashboard')}
            </span>
          </h1>
          <p className="pt-0.5 text-xs leading-relaxed text-[#959BB0]">
            {selectedClass === '12'
              ? `Class 12th डेटाबेस सक्रिय · ${c12Counts ? `${c12Counts.chapters} अध्याय, ${c12Counts.notes + c12Counts.books} नोट्स/पुस्तकें, ${c12Counts.mcqs} MCQ, ${c12Counts.pyqs} PYQ, ${c12Counts.pdfs} PDF` : 'लोड हो रहा है...'}`
              : firebaseAdminLinked
                ? t(
                    lang,
                    `Firebase Firestore क्लाउड सिंक सक्रिय · सिंक रिकॉर्ड: ${cloudStats ? `${cloudStats.subjectsCount} विषय, ${cloudStats.chaptersCount} अध्याय, ${cloudStats.studentsCount} छात्र, ${cloudStats.materialsCount} सामग्री, ${cloudStats.mcqsCount} MCQ` : 'जुड़ा हुआ'}`,
                    `Firebase Firestore cloud sync active · Synced: ${cloudStats ? `${cloudStats.subjectsCount} subjects, ${cloudStats.chaptersCount} chapters, ${cloudStats.studentsCount} students, ${cloudStats.materialsCount} materials, ${cloudStats.mcqsCount} MCQs` : 'connected'}`
                  )
                : t(
                    lang,
                    'स्थानीय डेटाबेस सक्रिय · Firestore क्लाउड सिंक हेतु Google स्वामी खाता लिंक करें।',
                    'Server database active · Link Owner Google account to enable live Firestore cloud sync.'
                  )}
          </p>
          <ClassSwitchButtons
            activeClass={selectedClass}
            onSwitch={(lvl) => {
              setAdminClass(lvl);
              onSwitchClassLevel?.(lvl);
            }}
            className="mt-3 max-w-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={() => {
              if (selectedClass === '12') setC12ModalMode('single');
              else setAddQuestionModalMode('single');
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-center text-xs font-bold leading-snug text-[#051410] hover:bg-emerald-400"
          >
            <PlusCircle className="h-4 w-4 shrink-0" />
            <span>Add Question</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedClass === '12') setC12ModalMode('bulk');
              else setAddQuestionModalMode('bulk');
            }}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/70 bg-[#14284C] px-3.5 py-2 text-center text-xs font-bold leading-snug text-[#F6DC8C] hover:bg-[#1E3766]"
          >
            <Upload className="h-4 w-4 shrink-0 text-[#E8BE59]" />
            <span>Bulk Upload</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedClass === '12') {
                setC12TabSignal({ tab: 'pdfs', nonce: Date.now() });
              } else {
                setActiveTab('pdfs');
                window.setTimeout(() => {
                  document.getElementById('admin-pdf-upload-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }
            }}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-center text-xs font-bold leading-snug ${
              selectedClass === '12'
                ? 'bg-blue-600 text-white hover:bg-blue-500'
                : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
            }`}
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'PDF अपलोड', 'PDF Upload')}</span>
          </button>
          {selectedClass === '12' ? (
            <button
              type="button"
              onClick={() => setC12SyncNonce((n) => n + 1)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-3.5 py-2 text-center text-xs font-semibold leading-snug text-emerald-100 hover:bg-emerald-900"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>{`Sync (${c12Counts ? c12Counts.chapters : '—'})`}</span>
            </button>
          ) : firebaseAdminLinked ? (
            <button
              type="button"
              disabled={syncingSyllabusCloud}
              onClick={handleSyncSyllabusToFirebase}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-3.5 py-2 text-center text-xs font-semibold leading-snug text-emerald-100 hover:bg-emerald-900 disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                {syncingSyllabusCloud
                  ? t(lang, 'सिंक हो रहा...', 'Syncing...')
                  : t(lang, `सिंक (${allChapters.length})`, `Sync (${allChapters.length})`)}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={googleAuthLoading}
              onClick={handleGoogleAdminAuth}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-3.5 py-2 text-center text-xs font-semibold leading-snug text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#102347]"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#E8BE59]" />
              <span>{t(lang, 'Firebase लिंक', 'Link Firebase')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="col-span-2 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-2 text-center text-xs font-semibold leading-snug text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-200 sm:col-span-1"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'एडमिन लॉगआउट', 'Admin Logout')}</span>
          </button>
        </div>
      </div>

      {selectedClass === '12' ? (
        <div className="space-y-4">
          {c12Counts && (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
                  {t(lang, 'Class 12th लाइब्रेरी सारांश (Live Counts)', 'Class 12th Content Library Metrics')}
                </h2>
                <span className="text-[11px] text-[#959BB0]">
                  {t(lang, 'केवल Class 12 डेटाबेस', 'Strictly Class 12 DB')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                {[
                  { label: t(lang, 'कुल अध्याय', 'Total Chapters'), val: c12Counts.chapters, tone: 'text-[#F6DC8C]' },
                  { label: t(lang, 'कुल नोट्स', 'Total Notes'), val: c12Counts.notes, tone: 'text-emerald-300' },
                  { label: t(lang, 'कुल MCQ', 'Total MCQs'), val: c12Counts.mcqs, tone: 'text-sky-300' },
                  { label: t(lang, 'कुल PYQ', 'Total PYQ'), val: c12Counts.pyqs, tone: 'text-amber-300' },
                  { label: t(lang, 'महत्वपूर्ण Q&A', 'Important Q&A'), val: c12Extra?.importantQa ?? 0, tone: 'text-[#E8BE59]' },
                  { label: t(lang, 'कुल मॉक टेस्ट', 'Total Mock Tests'), val: c12Extra?.onlineTests ?? 0, tone: 'text-emerald-300' },
                  { label: t(lang, 'कुल बोर्ड पेपर', 'Total Board Papers'), val: c12Extra?.papers ?? 0, tone: 'text-sky-300' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="min-h-[68px] rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left"
                  >
                    <p className="truncate text-[11px] text-[#959BB0]">{item.label}</p>
                    <p className={`mt-1 font-mono-tabular text-lg font-bold sm:text-xl ${item.tone}`}>
                      {item.val.toLocaleString('en-IN')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <AdminClass12Panel
            isAdmin={isAdmin}
            lang={lang}
            externalTabSignal={c12TabSignal}
            externalModalMode={c12ModalMode}
            externalSyncNonce={c12SyncNonce}
            onExternalModalClose={() => setC12ModalMode(null)}
            onCountsLoaded={(counts) => setC12Counts(counts)}
          />
        </div>
      ) : (
        <>
          <AdminAddQuestionModal
        open={addQuestionModalMode !== null}
        initialMode={addQuestionModalMode || 'single'}
        lang={lang}
        subjects={liveSubjects}
        chapters={allChapters}
        onClose={() => setAddQuestionModalMode(null)}
        onQuestionsAdded={() => {
          void loadAdminData();
          onContentChanged();
        }}
      />

      <AdminQuickActivatePanel
        lang={lang}
        firebaseAdminLinked={firebaseAdminLinked}
        onStatusChanged={() => {
          void loadAdminData();
          onContentChanged();
        }}
      />

      {/* KPI Strip — Interactive Real-Time Counts (Zero Fake Data, Strictly Class 10) */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
          {[
            {
              label: t(lang, 'कुल छात्र', 'Total Students'),
              val: summary.counts.students,
              tone: 'text-[#E8BE59]',
              onClick: () => {
                setStudentStatusFilter('all');
                setActiveTab('students');
              },
            },
            {
              label: t(lang, 'सक्रिय छात्र', 'Active Students'),
              val:
                summary.counts.activeStudents ??
                students.filter((s) => s.account_status !== 'inactive').length,
              tone: 'text-emerald-300',
              onClick: () => {
                setStudentStatusFilter('active_account');
                setActiveTab('students');
              },
            },
            {
              label: t(lang, 'निष्क्रिय छात्र', 'Inactive Students'),
              val:
                summary.counts.inactiveStudents ??
                students.filter((s) => s.account_status === 'inactive').length,
              tone: 'text-rose-300',
              onClick: () => {
                setStudentStatusFilter('inactive_account');
                setActiveTab('students');
              },
            },
            {
              label: t(lang, 'प्रीमियम ₹49', 'Premium ₹49'),
              val: summary.counts.activeSubs,
              tone: 'text-[#F6DC8C]',
              onClick: () => setActiveTab('premium_students'),
            },
            {
              label: t(lang, 'अध्याय', 'Chapters'),
              val: summary.counts.chapters,
              tone: 'text-[#F4F1E8]',
              onClick: () => setActiveTab('chapter'),
            },
            {
              label: t(lang, 'MCQ प्रश्न', 'MCQs'),
              val: summary.counts.mcqs,
              tone: 'text-[#F4F1E8]',
              onClick: () => setActiveTab('mcq'),
            },
            {
              label: t(lang, 'PDF फाइलें', 'PDF Files'),
              val: summary.counts.pdfs,
              tone: 'text-[#F4F1E8]',
              onClick: () => setActiveTab('pdfs'),
            },
            {
              label: t(lang, 'टेस्ट परिणाम', 'Test Results'),
              val: summary.counts.totalTestAttempts ?? 0,
              tone: 'text-sky-300',
              onClick: () => setActiveTab('test_results'),
            },
            {
              label: t(lang, 'सूचनाएँ', 'Announcements'),
              val: summary.counts.publishedAnnouncementsCount ?? summary.counts.announcementsCount ?? 0,
              tone: 'text-amber-300',
              onClick: () => setActiveTab('announcements'),
            },
          ].map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                setFeedback(null);
                kpi.onClick();
              }}
              className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5 text-left transition-colors hover:border-[#D9A93E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A93E]"
            >
              <p className="truncate text-[11px] text-[#959BB0]">{kpi.label}</p>
              <p className={`mt-1 font-mono-tabular text-xl font-bold sm:text-2xl ${kpi.tone}`}>{kpi.val}</p>
            </button>
          ))}
        </div>
      )}

      {summary && (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
              {t(lang, 'शैक्षणिक सामग्री लाइब्रेरी सारांश (Content Library Metrics)', 'Educational Content Library Metrics')}
            </h2>
            <span className="text-[11px] text-[#959BB0]">
              {t(lang, 'लाइव डेटाबेस गणना', 'Live Database Counts')}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: t(lang, 'कुल पुस्तकें (Total Books)', 'Total Books'),
                val: summary.counts.books ?? 0,
                tab: 'books' as AdminTab,
                tone: 'text-[#F6DC8C]',
              },
              {
                label: t(lang, 'कुल PDF (Total PDFs)', 'Total PDFs'),
                val: summary.counts.pdfs ?? 0,
                tab: 'pdfs' as AdminTab,
                tone: 'text-sky-300',
              },
              {
                label: t(lang, 'कुल नोट्स (Total Notes)', 'Total Notes'),
                val: summary.counts.totalNotesCount ?? summary.counts.notesCount ?? 0,
                tab: 'notes' as AdminTab,
                tone: 'text-emerald-300',
              },
              {
                label: t(lang, 'कुल प्रश्न (Total Questions)', 'Total Questions'),
                val: summary.counts.totalQuestions ?? 0,
                tab: 'material' as AdminTab,
                tone: 'text-[#E8BE59]',
              },
              {
                label: t(lang, 'कुल उत्तर (Total Answers)', 'Total Answers'),
                val: summary.counts.totalAnswers ?? 0,
                tab: 'material' as AdminTab,
                tone: 'text-emerald-300',
              },
              {
                label: t(lang, 'कुल PYQ पेपर (PYQ Papers)', 'Total PYQ Papers'),
                val: summary.counts.totalPyqPapers ?? 0,
                tab: 'pyq' as AdminTab,
                tone: 'text-amber-300',
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setActiveTab(item.tab);
                }}
                className="min-h-[68px] rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left transition-colors hover:border-[#D9A93E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A93E]"
              >
                <p className="truncate text-[11px] text-[#959BB0]">{item.label}</p>
                <p className={`mt-1 font-mono-tabular text-lg font-bold sm:text-xl ${item.tone}`}>{item.val}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Primary 12-Section Professional Admin CMS Navigation — Clean wrapped layout with gaps */}
      <div className="space-y-3 border-b border-[#1E3766] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'super_admin', hi: '0. सुपर एडमिन (Super Admin)', en: '0. Super Admin' },
            { id: 'students', hi: `1. Sabhi Bachhe / Students List (${summary?.counts.students ?? students.length})`, en: `1. All Students List (${summary?.counts.students ?? students.length})` },
            { id: 'activity_reports', hi: 'गतिविधि रिपोर्ट (Activity)', en: 'Activity Reports' },
            { id: 'status', hi: '2. विषय (6 विषय)', en: '2. 6 Subjects' },
            { id: 'chapter', hi: editingChapterId ? '3. अध्याय संपादित' : '3. अध्याय प्रबंधन', en: editingChapterId ? '3. Edit Chapter' : '3. Chapters' },
            { id: 'notes', hi: '4. नोट्स प्रबंधन', en: '4. Notes' },
            { id: 'pdfs', hi: '5. PDF नोट्स अपलोड', en: '5. Upload PDFs' },
            { id: 'pyq', hi: '6. PYQ पेपर (10 वर्ष)', en: '6. PYQ Papers' },
            { id: 'books', hi: '7. पुस्तकें', en: '7. Books' },
            { id: 'online_tests', hi: '8. ऑनलाइन टेस्ट', en: '8. Online Tests' },
            { id: 'test_results', hi: `9. टेस्ट परिणाम (${summary?.counts.totalTestAttempts ?? 0})`, en: `9. Test Results (${summary?.counts.totalTestAttempts ?? 0})` },
            { id: 'student_analytics', hi: '10. छात्र प्रदर्शन एनालिटिक्स', en: '10. Student Analytics' },
            { id: 'announcements', hi: `11. सूचनाएँ भेजें (${summary?.counts.announcementsCount ?? 0})`, en: `11. Announcements (${summary?.counts.announcementsCount ?? 0})` },
            { id: 'premium_students', hi: `12. प्रीमियम (${summary?.counts.activeSubs ?? 0})`, en: `12. Premium (${summary?.counts.activeSubs ?? 0})` },
            {
              id: 'payments',
              hi: `13. Payment Requests (${payments.length}${(paymentsSummary?.pending_manual_upi_count ?? 0) > 0 ? ` · Pending ${paymentsSummary?.pending_manual_upi_count}` : ''})`,
              en: `13. Payment Requests (${payments.length}${(paymentsSummary?.pending_manual_upi_count ?? 0) > 0 ? ` · Pending ${paymentsSummary?.pending_manual_upi_count}` : ''})`,
            },
            { id: 'ai_doubts', hi: '14. AI डाउट लिमिट', en: '14. AI Limits' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as AdminTab);
                setFeedback(null);
              }}
              className={`min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold leading-snug transition-colors ${
                activeTab === tab.id
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
              }`}
            >
              {t(lang, tab.hi, tab.en)}
            </button>
          ))}
        </div>

        {/* Additional Existing CMS Tools (Preserved 100%) */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'अध्याय Q&A / MCQ उपकरण:', 'Chapter Q&A & MCQ Tools:')}
          </span>
          {[
            { id: 'material', hi: editingMaterialId ? 'सामग्री संपादित करें' : 'अध्याय Q&A / सामग्री स्टूडियो', en: editingMaterialId ? 'Edit Content' : 'Chapter Q&A Studio' },
            { id: 'mcq', hi: editingMcqId ? 'MCQ संपादित करें' : 'MCQ प्रश्न जोड़ें / बैंक', en: editingMcqId ? 'Edit MCQ' : 'Add / Manage MCQs' },
            { id: 'papers', hi: '10 वर्ष बोर्ड पेपर PDF', en: '10-Yr Board Papers' },
            { id: 'library', hi: 'संपूर्ण सामग्री लाइब्रेरी', en: 'Full Content Library' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id as AdminTab);
                setFeedback(null);
              }}
              className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-[11px] font-semibold leading-snug transition-colors ${
                activeTab === tab.id
                  ? 'border-[#D9A93E] bg-[#14284C] text-[#F6DC8C]'
                  : 'border-[#1E3766] bg-[#071124] text-[#959BB0] hover:text-white'
              }`}
            >
              {t(lang, tab.hi, tab.en)}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-4 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {activeTab === 'support_messages' && (
        <AdminSupportMessagesPanel
          lang={lang}
          onBack={() => {
            setActiveTab('super_admin');
            setFeedback(null);
          }}
        />
      )}

      {activeTab === 'referrals' && (
        <AdminReferralsPanel
          lang={lang}
          onBack={() => {
            setActiveTab('super_admin');
            setFeedback(null);
          }}
        />
      )}

      {activeTab === 'app_control' && (
        <AppControlPanel
          lang={lang}
          onBack={() => {
            setActiveTab('super_admin');
            setFeedback(null);
          }}
        />
      )}

      {activeTab === 'super_admin' && (
        <SuperAdminDashboardPanel
          lang={lang}
          refreshNonce={superOverviewNonce}
          firebaseAdminLinked={firebaseAdminLinked}
          onNavigateTab={(tab) => {
            setActiveTab(tab as AdminTab);
            setFeedback(null);
          }}
          onViewStudentProfile={(studentId) => setProfileModalStudentId(studentId)}
          onToggleBlock={updateStudentAccountStatus}
        />
      )}

      {activeTab === 'activity_reports' && (
        <AdminStudentActivityReports
          lang={lang}
          onViewStudentProfile={(studentId) => setProfileModalStudentId(studentId)}
        />
      )}

      {activeTab === 'online_tests' && (
        <AdminOnlineTestsManager
          lang={lang}
          allChapters={allChapters}
          firebaseAdminLinked={firebaseAdminLinked}
          onFeedback={(msg) => setFeedback(msg)}
          onContentChanged={() => {
            void loadAdminData();
            onContentChanged();
          }}
        />
      )}

      {activeTab === 'test_results' && (
        <AdminTestResultsManager
          lang={lang}
          onFeedback={(msg) => setFeedback(msg)}
        />
      )}

      {activeTab === 'student_analytics' && (
        <AdminPerformanceAnalyticsView
          lang={lang}
          onFeedback={(msg) => setFeedback(msg)}
        />
      )}

      {activeTab === 'announcements' && (
        <AdminAnnouncementsManager
          lang={lang}
          firebaseAdminLinked={firebaseAdminLinked}
          onFeedback={(msg) => setFeedback(msg)}
          onChanged={() => {
            void loadAdminData();
          }}
        />
      )}

      {activeTab === 'ai_doubts' && (
        <AdminAiDoubtLimitsManager
          lang={lang}
          firebaseAdminLinked={firebaseAdminLinked}
          onFeedback={(msg) => setFeedback(msg)}
        />
      )}

      {activeTab === 'notes' && (
        <AdminNotesManager
          lang={lang}
          allChapters={allChapters}
          firebaseAdminLinked={firebaseAdminLinked}
          onPreviewPdf={(pdf) => setPreviewPdf(pdf)}
          onFeedback={(msg) => setFeedback(msg)}
          onContentChanged={() => {
            void loadAdminData();
            onContentChanged();
          }}
        />
      )}

      {activeTab === 'pyq' && (
        <AdminPyqManager
          lang={lang}
          allChapters={allChapters}
          firebaseAdminLinked={firebaseAdminLinked}
          onPreviewPdf={(pdf) => setPreviewPdf(pdf)}
          onFeedback={(msg) => setFeedback(msg)}
          onContentChanged={() => {
            void loadAdminData();
            onContentChanged();
          }}
        />
      )}

      {activeTab === 'books' && (
        <AdminBooksManager
          lang={lang}
          allChapters={allChapters}
          materials={materials}
          firebaseAdminLinked={firebaseAdminLinked}
          onPreviewPdf={(pdf) => setPreviewPdf(pdf)}
          onFeedback={(msg) => setFeedback(msg)}
          onOpenPdfPreset={(preset) => {
            setLocalPdfPreset({ ...preset, nonce: Date.now() });
            setActiveTab('pdfs');
          }}
          onContentChanged={() => {
            void loadAdminData();
            onContentChanged();
          }}
        />
      )}

      {activeTab === 'pdfs' && (
        <AdminPdfCmsManager
          lang={lang}
          allChapters={allChapters}
          preset={localPdfPreset}
          firebaseAdminLinked={firebaseAdminLinked}
          onRequestGoogleAdminLink={handleGoogleAdminAuth}
          googleAuthLoading={googleAuthLoading}
          onPreviewPdf={(pdf) => setPreviewPdf(pdf)}
          onFeedback={(msg) => setFeedback(msg)}
          onContentChanged={() => {
            void loadAdminData();
            onContentChanged();
          }}
        />
      )}

      {activeTab === 'premium_students' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-emerald-500/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय सदस्यता (Active)', 'Active Subscriptions')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
                {students.filter((s) => s.subscription_status === 'active').length}
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'प्रतीक्षारत भुगतान (Pending)', 'Pending Verification')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-amber-300">
                {students.filter((s) => Boolean(s.has_pending_payment)).length}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'समाप्त सदस्यता (Expired)', 'Expired Subscriptions')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
                {students.filter((s) => Boolean(s.is_expired)).length}
              </p>
            </div>
            <div className="rounded-xl border border-[#D9A93E]/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'कुल पंजीकृत छात्र', 'Total Registered Students')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">{students.length}</p>
            </div>
          </div>

          <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#F6DC8C]">
                <Crown className="h-5 w-5 text-[#D9A93E]" />
                <span>
                  {t(
                    lang,
                    'छात्र सदस्यता प्रबंधन (Active · Pending · Expired)',
                    'Student Subscriptions (Active · Pending · Expired)'
                  )}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="text-xs font-semibold text-[#E8BE59] hover:underline"
              >
                {t(lang, 'सभी छात्र देखें →', 'View All Students →')}
              </button>
            </div>

            {subscribedStudents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
                {t(
                  lang,
                  'अभी कोई Active, Pending या Expired सदस्यता रिकॉर्ड नहीं है। सत्यापित PhonePe UPI भुगतान या एडमिन स्वीकृति के बाद छात्र यहाँ दिखेंगे।',
                  'No Active, Pending, or Expired student subscriptions yet. Verified PhonePe UPI payments, pending submissions, and admin grants will appear here.'
                )}
              </p>
            ) : (
              <>
                {/* Mobile Responsive Cards */}
                <div className="space-y-3 md:hidden">
                  {subscribedStudents.map((st) => {
                    const isActive = st.subscription_status === 'active';
                    const isPending = !isActive && Boolean(st.has_pending_payment);
                    return (
                      <div
                        key={st.id}
                        className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#F4F1E8]">{st.name}</p>
                            <p className="truncate text-[11px] text-[#959BB0]">
                              {st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              isActive
                                ? 'border-emerald-500/40 bg-emerald-950/45 text-emerald-300'
                                : isPending
                                  ? 'border-amber-400/45 bg-amber-950/45 text-amber-200'
                                  : 'border-rose-500/40 bg-rose-950/45 text-rose-300'
                            }`}
                          >
                            {isActive
                              ? t(lang, 'सक्रिय', 'Active')
                              : isPending
                                ? t(lang, 'प्रतीक्षारत', 'Pending')
                                : t(lang, 'समाप्त', 'Expired')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] text-[#C7C4B8]">
                          <span>
                            {st.subscription_expires_at
                              ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN')
                              : '—'}
                          </span>
                          <span className={isActive ? 'text-emerald-300' : isPending ? 'text-amber-300' : 'text-rose-300'}>
                            {isActive
                              ? `${st.remaining_days ?? 0} ${t(lang, 'दिन शेष', 'days left')}`
                              : isPending
                                ? st.pending_order_id || 'Pending Order'
                                : t(lang, '0 दिन', '0 days')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setProfileModalStudentId(st.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 px-3 py-1 text-[11px] font-semibold text-[#F6DC8C]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>{t(lang, 'प्रोफ़ाइल', 'Profile')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingStudentId === st.id}
                            onClick={() => updateStudentSubscription(st.id, 'activate')}
                            className="min-h-[34px] rounded-lg bg-[#D9A93E] px-3 py-1 text-[11px] font-bold text-[#071124]"
                          >
                            {isActive ? t(lang, '+365 दिन बढ़ाएं', 'Renew 365d') : t(lang, '365d सक्रिय करें', 'Activate 365d')}
                          </button>
                          {isActive && (
                            <button
                              type="button"
                              disabled={updatingStudentId === st.id}
                              onClick={() => updateStudentSubscription(st.id, 'revoke')}
                              className="min-h-[34px] rounded-lg border border-[#1E3766] px-3 py-1 text-[11px] font-semibold text-[#C7C4B8]"
                            >
                              {t(lang, 'फ्री करें', 'Revoke')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-xl border border-[#1E3766] md:block">
                  <table className="w-full min-w-[780px] text-left text-xs">
                    <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                      <tr>
                        <th className="px-4 py-3">{t(lang, 'छात्र', 'Student')}</th>
                        <th className="px-4 py-3">{t(lang, 'स्थिति', 'Status')}</th>
                        <th className="px-4 py-3">{t(lang, 'समाप्ति तिथि व शेष दिन', 'Expiry & Days Left')}</th>
                        <th className="px-4 py-3">{t(lang, 'Payment / Order ID', 'Payment / Order ID')}</th>
                        <th className="px-4 py-3 text-right">{t(lang, 'नियंत्रण', 'Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E3766]/70">
                      {subscribedStudents.map((st) => {
                        const isActive = st.subscription_status === 'active';
                        const isPending = !isActive && Boolean(st.has_pending_payment);
                        return (
                          <tr key={st.id} className="text-[#E6E2D6]">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#F4F1E8]">{st.name}</p>
                              <p className="text-[11px] text-[#959BB0]">
                                {st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`font-semibold ${
                                  isActive
                                    ? 'text-emerald-300'
                                    : isPending
                                      ? 'text-amber-300'
                                      : 'text-rose-300'
                                }`}
                              >
                                {isActive
                                  ? t(lang, 'सक्रिय (Active)', 'Active')
                                  : isPending
                                    ? t(lang, 'प्रतीक्षारत (Pending)', 'Pending')
                                    : t(lang, 'समाप्त (Expired)', 'Expired')}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[11px]">
                              <div>
                                {st.subscription_expires_at
                                  ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN')
                                  : '—'}
                              </div>
                              <div className={isActive ? 'text-emerald-300' : isPending ? 'text-amber-300' : 'text-rose-300'}>
                                {isActive
                                  ? `${st.remaining_days ?? 0} ${t(lang, 'दिन शेष', 'days left')}`
                                  : isPending
                                    ? t(lang, 'सत्यापन लंबित', 'Awaiting verification')
                                    : t(lang, '0 दिन', '0 days')}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#E8BE59]">
                              {isPending && st.pending_order_id
                                ? st.pending_order_id
                                : st.razorpay_payment_id || t(lang, 'एडमिन स्वीकृत', 'Admin Grant')}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setProfileModalStudentId(st.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 px-2.5 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'प्रोफ़ाइल', 'Profile')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingStudentId === st.id}
                                  onClick={() => updateStudentSubscription(st.id, 'activate')}
                                  className="min-h-[34px] rounded-lg bg-[#D9A93E] px-2.5 py-1 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  {isActive ? t(lang, '+365 दिन बढ़ाएं', 'Renew 365d') : t(lang, 'पुनः सक्रिय करें', 'Activate')}
                                </button>
                                {isActive && (
                                  <button
                                    type="button"
                                    disabled={updatingStudentId === st.id}
                                    onClick={() => updateStudentSubscription(st.id, 'revoke')}
                                    className="min-h-[34px] rounded-lg border border-[#1E3766] px-2.5 py-1 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                                  >
                                    {t(lang, 'फ्री करें', 'Revoke')}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 0: ALL SUBJECTS MANAGEMENT & COMPLETENESS MATRIX */}
      {activeTab === 'status' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {t(
                  lang,
                  `सभी UP बोर्ड विषय प्रबंधन एवं सामग्री स्थिति (${liveSubjects.length} विषय)`,
                  `UP Board Subjects Manager & Content Status (${liveSubjects.length} Subjects)`
                )}
              </h2>
              <p className="mt-1 text-xs text-[#C7C4B8]">
                {t(
                  lang,
                  'यहाँ से आप नए विषय जोड़ सकते हैं, मौजूदा विषयों को संपादित या हटा सकते हैं और सीधे पुस्तक PDF, नोट्स, प्रश्नोत्तर, MCQ या 10 वर्ष के बोर्ड पेपर अपलोड कर सकते हैं।',
                  'Add new subjects, edit or delete existing subjects, or jump directly to upload PDF books, chapter notes, Q&As, MCQs, or verified board papers.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={startCreateSubject}
              className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{t(lang, '+ नया विषय जोड़ें', '+ Add Subject')}</span>
            </button>
          </div>

          {(creatingSubject || editingSubjectId) && (
            <form
              onSubmit={creatingSubject ? handleSubjectCreate : handleSubjectSave}
              className="space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
                <h3 className="text-sm font-bold text-[#E8BE59]">
                  {creatingSubject
                    ? t(lang, 'नया विषय जोड़ें (Add New Subject)', 'Add New Subject')
                    : t(
                        lang,
                        `विषय विवरण संपादित करें: ${getSubjectNameHi(editingSubjectId || '')}`,
                        `Edit Subject Metadata: ${subjectsById[editingSubjectId || '']?.name_en || SUBJECT_MAP[editingSubjectId as SubjectId]?.name_en || editingSubjectId}`
                      )}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingSubject(false);
                    setEditingSubjectId(null);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 text-xs text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t(lang, 'रद्द करें', 'Cancel')}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {creatingSubject && (
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#C7C4B8]">
                      {t(lang, 'विषय ID (वैकल्पिक slug)', 'Subject ID (Optional slug)')}
                    </span>
                    <input
                      type="text"
                      value={subIdInput}
                      onChange={(e) => setSubIdInput(e.target.value)}
                      placeholder="e.g. sanskrit, computer"
                      className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    />
                  </label>
                )}
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'UPMSP विषय कोड', 'Subject Code')}</span>
                  <input
                    type="text"
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="e.g. 918"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय नाम (हिन्दी) *', 'Subject Name (Hindi) *')}</span>
                  <input
                    type="text"
                    required
                    value={subNameHi}
                    onChange={(e) => setSubNameHi(e.target.value)}
                    placeholder={t(lang, 'जैसे: संस्कृत', 'e.g. Sanskrit (Hindi name)')}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय नाम (English) *', 'Subject Name (English) *')}</span>
                  <input
                    type="text"
                    required
                    value={subNameEn}
                    onChange={(e) => setSubNameEn(e.target.value)}
                    placeholder="e.g. Sanskrit"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'लिखित अंक (Theory)', 'Theory Marks')}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={subTheoryMarks}
                    onChange={(e) => setSubTheoryMarks(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'आंतरिक मूल्यांकन', 'Internal Marks')}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={subInternalMarks}
                    onChange={(e) => setSubInternalMarks(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'आधिकारिक पाठ्यपुस्तक शीर्षक (हिन्दी)', 'Official Textbook Title (Hindi)')}</span>
                  <input
                    type="text"
                    value={subBookHi}
                    onChange={(e) => setSubBookHi(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'आधिकारिक पाठ्यपुस्तक शीर्षक (English)', 'Official Textbook Title (English)')}</span>
                  <input
                    type="text"
                    value={subBookEn}
                    onChange={(e) => setSubBookEn(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय टैगलाइन', 'Subject Tagline')}</span>
                  <input
                    type="text"
                    value={subTaglineHi}
                    onChange={(e) => setSubTaglineHi(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'UP बोर्ड परीक्षा पैटर्न', 'UP Board Exam Pattern')}</span>
                  <input
                    type="text"
                    value={subPatternHi}
                    onChange={(e) => setSubPatternHi(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {saving
                    ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
                    : creatingSubject
                      ? t(lang, 'नया विषय जोड़ें', 'Create Subject')
                      : t(lang, 'विषय विवरण स्थायी सहेजें', 'Save Subject Metadata')}
                </span>
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {contentStatus.map((row) => {
              const sub = subjectsById[row.subject_id] || SUBJECT_MAP[row.subject_id] || {
                id: row.subject_id,
                code: '900',
                name_hi: row.subject_id,
                name_en: row.subject_id,
                theory_marks: 70,
                internal_marks: 30,
                book_title_hi: '',
                book_title_en: '',
              };
              const subDelKey = `sub-${row.subject_id}`;
              return (
                <div key={row.subject_id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#1E3766] pb-3">
                    <div>
                      <h3 className="text-base font-bold text-[#F4F1E8]">
                        {t(lang, sub.name_hi, sub.name_en)} ({sub.code})
                      </h3>
                      <p className="text-xs text-[#959BB0]">
                        {row.total_chapters} {t(lang, 'आधिकारिक अध्याय', 'Official Chapters')} ·{' '}
                        {sub.theory_marks}+{sub.internal_marks} {t(lang, 'अंक', 'Marks')} ·{' '}
                        {row.verified_items} {t(lang, 'सत्यापित', 'Verified')} · {row.practice_items}{' '}
                        {t(lang, 'अभ्यास', 'Practice')}
                      </p>
                      <p className="mt-1 text-[11px] text-[#C7C4B8]">
                        {t(lang, `पुस्तक: ${sub.book_title_hi || '—'}`, `Book: ${sub.book_title_en || '—'}`)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditSubject(row.subject_id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-[11px] font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'संपादित', 'Edit')}</span>
                      </button>
                      {confirmDeleteKey === subDelKey ? (
                        <button
                          type="button"
                          onClick={() => deleteSubject(row.subject_id)}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          {t(lang, 'हटाने की पुष्टि', 'Confirm')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(subDelKey)}
                          aria-label={`Delete ${sub.name_en}`}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <span className="text-[#959BB0]">{t(lang, 'अध्याय नोट्स', 'Chapter Notes')}</span>
                      <p className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
                        {row.chapters_with_notes}/{row.total_chapters} ({row.total_notes})
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <span className="text-[#959BB0]">{t(lang, 'महत्वपूर्ण/लघु/दीर्घ Q&A', 'Q&A Coverage')}</span>
                      <p className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
                        {row.chapters_with_qa}/{row.total_chapters} ({row.total_qa})
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <span className="text-[#959BB0]">{t(lang, 'MCQ व अध्याय टेस्ट', 'MCQ & Tests')}</span>
                      <p className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
                        {row.chapters_with_mcq}/{row.total_chapters} ({row.total_mcqs})
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <span className="text-[#959BB0]">{t(lang, 'अपलोड PDF फाइलें', 'Uploaded PDFs')}</span>
                      <p className={`mt-0.5 font-mono-tabular font-bold ${row.total_pdfs > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {row.chapters_with_pdf}/{row.total_chapters} {row.pending_pdf_chapters > 0 ? t(lang, '(अपूर्ण)', '(Pending)') : ''}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-3 py-2 text-xs text-amber-200">
                    {t(
                      lang,
                      `लंबित सत्यापित कार्य: ${row.pending_pdf_chapters} अध्याय PDF अपलोड · ${row.pending_pyq_years}/10 वर्ष बोर्ड पेपर अपलोड लंबित।`,
                      `Incomplete / Pending: ${row.pending_pdf_chapters} chapter PDF uploads · ${row.pending_pyq_years}/10 exam years of Verified Board Papers pending.`
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setChListSubject(row.subject_id);
                        setChSubject(row.subject_id);
                        setActiveTab('chapter');
                      }}
                      className="min-h-[34px] rounded-lg bg-[#D9A93E] px-2.5 py-1 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      {t(lang, `अध्याय प्रबंधित करें (${row.total_chapters})`, `Manage Chapters (${row.total_chapters})`)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMatSubject(row.subject_id);
                        setMatCategory('book');
                        setMatChapterId('');
                        setActiveTab('material');
                      }}
                      className="min-h-[34px] rounded-lg border border-[#D9A93E]/50 bg-[#071124] px-2.5 py-1 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C]"
                    >
                      {t(lang, '+ पुस्तक PDF', '+ Book PDF')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMatSubject(row.subject_id);
                        setMatCategory('note');
                        setMatChapterId('');
                        setActiveTab('material');
                      }}
                      className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/50"
                    >
                      {t(lang, '+ अध्याय नोट्स', '+ Notes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMcqSubject(row.subject_id);
                        setMcqChapterId('');
                        setActiveTab('mcq');
                      }}
                      className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/50"
                    >
                      {t(lang, '+ MCQ', '+ MCQ')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBpSubject(row.subject_id);
                        setBpChapterId('');
                        setActiveTab('papers');
                      }}
                      className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/50"
                    >
                      {t(lang, '+ बोर्ड पेपर', '+ Board Paper')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: CREATE / EDIT BOOKS, NOTES, ALL Q&A CATEGORIES & PDF */}
      {activeTab === 'material' && (
        <form onSubmit={handleMaterialSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {editingMaterialId
                  ? t(lang, `सामग्री #${editingMaterialId} संपादित करें`, `Editing Material #${editingMaterialId}`)
                  : t(lang, 'नई पुस्तक, नोट्स, प्रश्नोत्तर या PDF अपलोड करें', 'Upload Book, Notes, Q&A or PDF')}
              </h2>
              <p className="text-xs text-[#959BB0]">
                {t(
                  lang,
                  'सत्यापित (Verified) और अभ्यास (Practice) सामग्री को स्पष्ट रूप से अलग लेबल करें।',
                  'Clearly tag each item as Verified Content or Practice Content.'
                )}
              </p>
            </div>
            {editingMaterialId && (
              <button
                type="button"
                onClick={resetMaterialForm}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs text-[#C7C4B8] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t(lang, 'संपादन रद्द करें', 'Cancel Edit')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
              <select
                value={matSubject}
                onChange={(e) => {
                  setMatSubject(e.target.value as SubjectId);
                  setMatChapterId('');
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                {liveSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name_hi} ({s.name_en})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'सामग्री श्रेणी', 'Category')}</span>
              <select
                value={matCategory}
                onChange={(e) => setMatCategory(e.target.value as MaterialCategory)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="note">{t(lang, 'अध्याय विस्तृत नोट्स (सरल हिन्दी)', 'Chapter Detailed Notes')}</option>
                <option value="book">{t(lang, 'पाठ्यपुस्तक / Book PDF', 'Subject Book / PDF')}</option>
                <option value="important_qa">{t(lang, 'महत्वपूर्ण प्रश्नोत्तर', 'Important Q&A')}</option>
                <option value="very_short_answer">{t(lang, 'अति लघु उत्तरीय प्रश्न', 'Very Short Answer Q&A')}</option>
                <option value="short_answer">{t(lang, 'लघु उत्तरीय प्रश्न', 'Short Answer Q&A')}</option>
                <option value="long_answer">{t(lang, 'दीर्घ उत्तरीय प्रश्न', 'Long Answer Q&A')}</option>
                <option value="board_paper">{t(lang, 'पिछले वर्ष का बोर्ड पेपर', 'Previous Year Board Paper')}</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'सामग्री लेबल', 'Content Label')}</span>
              <select
                value={matLabel}
                onChange={(e) => setMatLabel(e.target.value as ContentLabel)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="verified">{t(lang, 'सत्यापित (Verified)', 'Verified Content')}</option>
                <option value="practice">{t(lang, 'अभ्यास (Practice)', 'Practice Question / Note')}</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'संबंधित अध्याय', 'Chapter')}</span>
              <select
                value={matChapterId}
                onChange={(e) => setMatChapterId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="">{t(lang, 'सामान्य / संपूर्ण विषय', 'General / Full Subject')}</option>
                {chaptersForMatSubject.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.chapter_number}. {c.title_hi}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {matCategory === 'board_paper' && (
            <label className="block max-w-xs space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'बोर्ड परीक्षा वर्ष (2016–2025)', 'Board Exam Year (2016–2025)')}</span>
              <select
                value={matExamYear}
                onChange={(e) => setMatExamYear(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                {BOARD_PAPER_YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'शीर्षक / प्रश्न (हिन्दी) *', 'Title / Question (Hindi) *')}
              </span>
              <input
                type="text"
                required
                value={matTitleHi}
                onChange={(e) => setMatTitleHi(e.target.value)}
                placeholder={t(lang, 'जैसे: अध्याय 2 अम्ल, क्षारक एवं लवण — पूर्ण नोट्स', 'Title in Hindi')}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'शीर्षक / प्रश्न (English — वैकल्पिक)', 'Title / Question (English — Optional)')}
              </span>
              <input
                type="text"
                value={matTitleEn}
                onChange={(e) => setMatTitleEn(e.target.value)}
                placeholder="English title (optional)"
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'विस्तृत नोट्स / प्रश्न विवरण (सरल हिन्दी)', 'Detailed Notes / Question Body (Simple Hindi)')}
            </span>
            <textarea
              rows={4}
              value={matContentHi}
              onChange={(e) => setMatContentHi(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'सही उत्तर / बोर्ड पेपर हल (यदि लागू हो)', 'Correct Answer / Solution (if applicable)')}
            </span>
            <textarea
              rows={4}
              value={matAnswerHi}
              onChange={(e) => setMatAnswerHi(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8]"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {editingMaterialId
                    ? t(lang, 'नई PDF फाइल बदलें / संलग्न करें (वैकल्पिक, कोई MB लिमिट नहीं)', 'Replace / Attach PDF (Optional, no MB limit)')
                    : t(lang, 'PDF फाइल संलग्न करें (कोई MB लिमिट नहीं)', 'Attach PDF File (No MB limit)')}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setMatPdfFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-xl border border-[#1E3766] bg-[#071124] p-2.5 text-xs text-[#C7C4B8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#D9A93E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#071124]"
                />
              </label>
              <DirectUploadProgress state={directUploadProgress} />
              {editingMaterialPdf && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D9A93E]/40 bg-[#071124] px-3 py-2 text-xs">
                  <span className="truncate text-[#C7C4B8]">
                    {t(lang, 'वर्तमान संलग्न PDF:', 'Current PDF:')} <strong className="text-[#F4F1E8]">{editingMaterialPdf.originalName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPdf({
                        filename: editingMaterialPdf.filename,
                        title: matTitleHi || editingMaterialPdf.originalName,
                      })
                    }
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-[#D9A93E]/20 px-2.5 py-1 text-xs font-semibold text-[#E8BE59] hover:bg-[#D9A93E]/30"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{t(lang, 'देखें', 'View')}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5 self-end">
              <label className="flex items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-sm text-[#F4F1E8]">
                <input
                  type="checkbox"
                  checked={matPublished}
                  onChange={(e) => setMatPublished(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
                <span>
                  {matPublished
                    ? t(lang, 'प्रकाशित (छात्रों को तुरंत दिखाई देगा)', 'Published (Visible to Students)')
                    : t(lang, 'ड्राफ्ट / अप्रकाशित (छात्रों से छिपा रहेगा)', 'Draft / Unpublished (Hidden from Students)')}
                </span>
              </label>

              <label className="flex items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-sm text-[#F4F1E8]">
                <input
                  type="checkbox"
                  checked={matPremium}
                  onChange={(e) => setMatPremium(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A93E]"
                />
                <span>{t(lang, 'केवल ₹49 प्रीमियम छात्रों के लिए लॉक करें', 'Lock for ₹49 Premium Subscribers Only')}</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            <span>
              {saving
                ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
                : editingMaterialId
                  ? t(lang, 'बदलाव सहेजें', 'Save Changes')
                  : t(lang, 'सामग्री प्रकाशित करें', 'Publish Content')}
            </span>
          </button>
        </form>
      )}

      {/* TAB 2: PREVIOUS 10 YEARS BOARD PAPERS UPLOAD & MANAGE */}
      {activeTab === 'papers' && (
        <div className="space-y-6">
          <form onSubmit={handleBoardPaperSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
            <div className="border-b border-[#1E3766] pb-3">
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'पिछले 10 वर्षों का सत्यापित UP बोर्ड प्रश्न-पत्र अपलोड करें (2016–2025)', 'Upload Verified Previous-Year UP Board Paper (2016–2025)')}
              </h2>
              <p className="mt-1 text-xs text-[#959BB0]">
                {t(
                  lang,
                  'केवल वास्तविक UPMSP बोर्ड प्रश्न-पत्र और हल अपलोड करें। यह स्वतः "सत्यापित (Verified)" के रूप में प्रकाशित होता है।',
                  'Upload only genuine UPMSP exam papers and verified solutions. Automatically tagged Verified.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
                <select
                  value={bpSubject}
                  onChange={(e) => {
                    setBpSubject(e.target.value as SubjectId);
                    setBpChapterId('');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                >
                  {liveSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_hi} ({s.name_en})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'बोर्ड परीक्षा वर्ष', 'Exam Year')}</span>
                <select
                  value={bpYear}
                  onChange={(e) => setBpYear(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                >
                  {BOARD_PAPER_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'संबंधित अध्याय (अध्यायवार PYQ हेतु)', 'Chapter (Optional for PYQ)')}</span>
                <select
                  value={bpChapterId}
                  onChange={(e) => setBpChapterId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                >
                  <option value="">{t(lang, 'संपूर्ण विषय पेपर (Full Paper)', 'Full Subject Paper')}</option>
                  {chaptersForBpSubject.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.chapter_number}. {c.title_hi}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'पेपर सेट / सत्यापित प्रश्न शीर्षक *', 'Paper Set / Verified Question Title *')}</span>
                <input
                  type="text"
                  required
                  value={bpTitleHi}
                  onChange={(e) => setBpTitleHi(e.target.value)}
                  placeholder={t(lang, 'जैसे: UP बोर्ड विज्ञान 2025 सेट 824(EJ)', 'e.g. UP Board Science 2025 Set 824(EJ)')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्न विवरण / पेपर निर्देश', 'Question Text / Paper Instructions')}</span>
              <textarea
                rows={2}
                value={bpDetailsHi}
                onChange={(e) => setBpDetailsHi(e.target.value)}
                placeholder={t(lang, 'जैसे: 70 अंक, 3 घंटे 15 मिनट या वास्तविक बोर्ड प्रश्न लिखें', 'e.g. 70 Marks, 3 hrs 15 mins or actual board question')}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'सत्यापित हल (Written Solution)', 'Verified Solution Text')}</span>
              <textarea
                rows={4}
                value={bpSolutionHi}
                onChange={(e) => setBpSolutionHi(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'बोर्ड पेपर PDF अपलोड करें (कोई MB लिमिट नहीं)', 'Upload Board Paper PDF (No MB limit)')}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={(e) => setBpPdfFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-xl border border-[#1E3766] bg-[#071124] p-2.5 text-xs text-[#C7C4B8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#D9A93E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#071124]"
                />
              </label>
              <DirectUploadProgress state={directUploadProgress} />

              <label className="flex items-center gap-3 self-end rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-sm text-[#F4F1E8]">
                <input
                  type="checkbox"
                  checked={bpPremium}
                  onChange={(e) => setBpPremium(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A93E]"
                />
                <span>{t(lang, '₹49 प्रीमियम छात्रों के लिए लॉक रखें', 'Lock for ₹49 Premium Plan')}</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
            >
              <FileArchive className="h-4 w-4" />
              <span>{saving ? t(lang, 'अपलोड हो रहा है...', 'Uploading...') : t(lang, 'सत्यापित बोर्ड पेपर प्रकाशित करें', 'Publish Verified Board Paper')}</span>
            </button>
          </form>

          <section className="space-y-3">
            <h3 className="text-base font-bold text-[#E8BE59]">
              {t(lang, `प्रकाशित बोर्ड प्रश्न-पत्र (${boardPapersOnly.length})`, `Published Board Papers (${boardPapersOnly.length})`)}
            </h3>
            {boardPapersOnly.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-xs text-[#959BB0]">
                {t(lang, 'अभी कोई पिछला बोर्ड पेपर अपलोड नहीं किया गया है। ऊपर दिए फ़ॉर्म से वास्तविक पेपर जोड़ें।', 'No previous year papers uploaded yet. Use the form above to add genuine UP Board papers.')}
              </div>
            ) : (
              <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                {boardPapersOnly.map((bp) => {
                  const delKey = `bp-${bp.id}`;
                  return (
                    <div key={bp.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs text-[#959BB0]">
                          <span className="font-mono-tabular font-semibold text-[#E8BE59]">{bp.exam_year}</span> ·{' '}
                          {getSubjectNameHi(bp.subject_id)}
                          {bp.chapter_title_hi ? ` · ${bp.chapter_title_hi}` : ''}
                          {bp.pdf_original_name ? ` · PDF: ${bp.pdf_original_name}` : ''}
                        </p>
                        <p className="mt-0.5 text-sm font-semibold text-[#F4F1E8]">{bp.title_hi}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {bp.pdf_filename && bp.pdf_filename !== 'LOCKED_PREMIUM' && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPdf({
                                filename: bp.pdf_filename!,
                                title: bp.title_hi || bp.pdf_original_name || 'Board Paper PDF',
                              })
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditMaterial(bp)}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'संपादित', 'Edit')}</span>
                        </button>
                        {confirmDeleteKey === delKey ? (
                          <button
                            type="button"
                            onClick={() => deleteMaterial(bp.id)}
                            className="min-h-[38px] rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            {t(lang, 'पुष्टि करें', 'Confirm')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                            aria-label="Delete board paper"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ADD / EDIT MCQ */}
      {activeTab === 'mcq' && (
        <form onSubmit={handleMcqSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <h2 className="text-base font-bold text-[#F4F1E8]">
              {editingMcqId
                ? t(lang, `MCQ #${editingMcqId} संपादित करें`, `Editing MCQ #${editingMcqId}`)
                : t(lang, 'नया बहुविकल्पीय प्रश्न (MCQ) जोड़ें', 'Add New Multiple Choice Question')}
            </h2>
            {editingMcqId && (
              <button
                type="button"
                onClick={resetMcqForm}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs text-[#C7C4B8] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                <span>{t(lang, 'संपादन रद्द करें', 'Cancel Edit')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
              <select
                value={mcqSubject}
                onChange={(e) => {
                  setMcqSubject(e.target.value as SubjectId);
                  setMcqChapterId('');
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                {liveSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name_hi} ({s.name_en})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय', 'Chapter')}</span>
              <select
                value={mcqChapterId}
                onChange={(e) => setMcqChapterId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="">{t(lang, 'संपूर्ण विषय', 'Full Subject')}</option>
                {chaptersForMcqSubject.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.chapter_number}. {c.title_hi}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्न लेबल', 'Question Label')}</span>
              <select
                value={mcqLabel}
                onChange={(e) => setMcqLabel(e.target.value as ContentLabel)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="verified">{t(lang, 'सत्यापित (Verified)', 'Verified Question')}</option>
                <option value="practice">{t(lang, 'अभ्यास (Practice)', 'Practice Question')}</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'MCQ प्रश्न (हिन्दी) *', 'MCQ Question (Hindi) *')}</span>
            <textarea
              rows={2}
              required
              value={mcqQuestionHi}
              onChange={(e) => setMcqQuestionHi(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'MCQ प्रश्न (English — वैकल्पिक)', 'MCQ Question (English — Optional)')}</span>
            <input
              type="text"
              value={mcqQuestionEn}
              onChange={(e) => setMcqQuestionEn(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { label: t(lang, 'विकल्प A *', 'Option A *'), val: optA, set: setOptA },
              { label: t(lang, 'विकल्प B *', 'Option B *'), val: optB, set: setOptB },
              { label: t(lang, 'विकल्प C *', 'Option C *'), val: optC, set: setOptC },
              { label: t(lang, 'विकल्प D *', 'Option D *'), val: optD, set: setOptD },
            ].map((o) => (
              <label key={o.label} className="space-y-1">
                <span className="text-xs font-semibold text-[#C7C4B8]">{o.label}</span>
                <input
                  type="text"
                  required
                  value={o.val}
                  onChange={(e) => o.set(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'सही विकल्प', 'Correct Option')}</span>
              <select
                value={correctOpt}
                onChange={(e) => setCorrectOpt(e.target.value as any)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
                <option value="D">D</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'कठिनाई स्तर (Difficulty)', 'Difficulty Level')}
              </span>
              <select
                value={mcqDifficulty}
                onChange={(e) => setMcqDifficulty(e.target.value as DifficultyLevel)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
              >
                <option value="easy">{t(lang, 'आसान (Easy)', 'Easy')}</option>
                <option value="medium">{t(lang, 'मध्यम (Medium)', 'Medium')}</option>
                <option value="hard">{t(lang, 'कठिन (Hard)', 'Hard')}</option>
              </select>
            </label>

            <label className="flex items-center gap-3 self-end rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#F4F1E8]">
              <input
                type="checkbox"
                checked={mcqPremium}
                onChange={(e) => setMcqPremium(e.target.checked)}
                className="h-4 w-4 accent-[#D9A93E]"
              />
              <span>{t(lang, 'केवल प्रीमियम MCQ', 'Premium MCQ Only')}</span>
            </label>

            <label className="flex items-center gap-3 self-end rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#F4F1E8]">
              <input
                type="checkbox"
                checked={mcqMockEligible}
                onChange={(e) => setMcqMockEligible(e.target.checked)}
                className="h-4 w-4 accent-[#D9A93E]"
              />
              <span>{t(lang, 'फुल मॉक टेस्ट में शामिल करें', 'Include in Full Mock Test')}</span>
            </label>
          </div>

          <label className="flex items-center gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#F4F1E8]">
            <input
              type="checkbox"
              checked={mcqPublished}
              onChange={(e) => setMcqPublished(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
            <span>
              {mcqPublished
                ? t(lang, 'प्रकाशित (छात्रों को अभ्यास व मॉक टेस्ट में दिखाई देगा)', 'Published (Visible to Students in Practice & Mock Tests)')
                : t(lang, 'ड्राफ्ट / अप्रकाशित (छात्रों से छिपा रहेगा)', 'Draft / Unpublished (Hidden from Students)')}
            </span>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'व्याख्या (Explanation)', 'Explanation')}</span>
            <textarea
              rows={2}
              value={expHi}
              onChange={(e) => setExpHi(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
          >
            <PlusCircle className="h-4 w-4" />
            <span>{editingMcqId ? t(lang, 'MCQ अपडेट करें', 'Update MCQ') : t(lang, 'MCQ सहेजें', 'Save MCQ Question')}</span>
          </button>
        </form>
      )}

      {/* TAB 4: ADD, EDIT & DELETE SYLLABUS CHAPTERS */}
      {activeTab === 'chapter' && (
        <div className="space-y-6">
          <form onSubmit={handleChapterSubmit} className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {editingChapterId
                  ? t(lang, `अध्याय #${editingChapterId} संपादित करें`, `Editing Chapter #${editingChapterId}`)
                  : t(lang, 'आधिकारिक पाठ्यक्रम अध्याय जोड़ें (2026-27)', 'Add Official Syllabus Chapter (2026-27)')}
              </h2>
              {editingChapterId && (
                <button
                  type="button"
                  onClick={resetChapterForm}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3 py-1.5 text-xs text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t(lang, 'संपादन रद्द करें', 'Cancel Edit')}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
                <select
                  value={chSubject}
                  onChange={(e) => setChSubject(e.target.value as SubjectId)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                >
                  {liveSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name_hi} ({s.name_en})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'इकाई / खण्ड *', 'Unit / Section *')}</span>
                <input
                  type="text"
                  required
                  value={chUnitHi}
                  onChange={(e) => setChUnitHi(e.target.value)}
                  placeholder={t(lang, 'जैसे: इकाई 2: बीजगणित', 'e.g. Unit 2: Algebra')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय संख्या', 'Chapter No.')}</span>
                <input
                  type="number"
                  min={1}
                  value={chNumber}
                  onChange={(e) => setChNumber(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय शीर्षक (हिन्दी) *', 'Chapter Title (Hindi) *')}</span>
                <input
                  type="text"
                  required
                  value={chTitleHi}
                  onChange={(e) => setChTitleHi(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय शीर्षक (English)', 'Chapter Title (English)')}</span>
                <input
                  type="text"
                  value={chTitleEn}
                  onChange={(e) => setChTitleEn(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अंक भार (Weightage)', 'Marks Weightage')}</span>
                <input
                  type="text"
                  value={chMarks}
                  onChange={(e) => setChMarks(e.target.value)}
                  placeholder={t(lang, 'जैसे: 10 अंक', 'e.g. 10 Marks')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8]"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'आधिकारिक पाठ्यक्रम बिंदु', 'Official Syllabus Notes')}</span>
              <textarea
                rows={3}
                value={chNotesHi}
                onChange={(e) => setChNotesHi(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
              />
            </label>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <PlusCircle className="h-4 w-4" />
              <span>{editingChapterId ? t(lang, 'अध्याय अपडेट करें', 'Update Chapter') : t(lang, 'अध्याय जोड़ें', 'Add Official Chapter')}</span>
            </button>
          </form>

          {/* Existing Chapters Manager */}
          <section className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-[#E8BE59]">
                {t(lang, `पाठ्यक्रम अध्याय सूची (${filteredChaptersList.length})`, `Syllabus Chapters (${filteredChaptersList.length})`)}
              </h3>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                <input
                  type="search"
                  value={chSearch}
                  onChange={(e) => setChSearch(e.target.value)}
                  placeholder={t(lang, 'अध्याय या इकाई खोजें...', 'Search chapter or unit...')}
                  className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setChListSubject('all')}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  chListSubject === 'all'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({allChapters.length})
              </button>
              {liveSubjects.map((s) => {
                const cnt = allChapters.filter((c) => c.subject_id === s.id).length;
                const active = chListSubject === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setChListSubject(s.id as SubjectId);
                      if (!editingChapterId) setChSubject(s.id as SubjectId);
                    }}
                    className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#D9A93E] text-[#071124]'
                        : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                    }`}
                  >
                    {t(lang, s.name_hi, s.name_en)} ({cnt})
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
              {filteredChaptersList.map((ch) => {
                const delKey = `ch-${ch.id}`;
                return (
                  <div key={ch.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs text-[#959BB0]">
                        {getSubjectNameHi(ch.subject_id)} · {ch.unit_hi} ·{' '}
                        <span className="font-mono-tabular text-[#E8BE59]">Ch {ch.chapter_number}</span>
                        {ch.marks_weightage ? ` · ${ch.marks_weightage}` : ''}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#F4F1E8]">{ch.title_hi}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditChapter(ch)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'संपादित', 'Edit')}</span>
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <button
                          type="button"
                          onClick={() => deleteChapter(ch.id)}
                          className="min-h-[36px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          {t(lang, 'हटाने की पुष्टि करें', 'Confirm Delete')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Delete chapter"
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: COMPLETE LIBRARY MANAGEMENT (FILTER, EDIT, PUBLISH/UNPUBLISH, DELETE) */}
      {activeTab === 'library' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={libQuery}
                onChange={(e) => setLibQuery(e.target.value)}
                placeholder={t(lang, 'शीर्षक या प्रश्न खोजें...', 'Search title or question...')}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>

            <select
              value={libSubject}
              onChange={(e) => setLibSubject(e.target.value as any)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी विषय', 'All Subjects')}</option>
              {liveSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name_hi} ({s.name_en})
                </option>
              ))}
            </select>

            <select
              value={libCategory}
              onChange={(e) => setLibCategory(e.target.value as any)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी श्रेणियाँ', 'All Categories')}</option>
              <option value="note">{t(lang, 'अध्याय नोट्स', 'Chapter Notes')}</option>
              <option value="book">{t(lang, 'पुस्तक / PDF', 'Books / PDFs')}</option>
              <option value="important_qa">{t(lang, 'महत्वपूर्ण प्रश्न', 'Important Q&A')}</option>
              <option value="very_short_answer">{t(lang, 'अति लघु उत्तरीय', 'Very Short Answer')}</option>
              <option value="short_answer">{t(lang, 'लघु उत्तरीय', 'Short Answer')}</option>
              <option value="long_answer">{t(lang, 'दीर्घ उत्तरीय', 'Long Answer')}</option>
              <option value="board_paper">{t(lang, '10 वर्ष बोर्ड पेपर', 'Board Papers')}</option>
            </select>

            <select
              value={libLabel}
              onChange={(e) => setLibLabel(e.target.value as any)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सत्यापित + अभ्यास दोनों', 'Verified + Practice')}</option>
              <option value="verified">{t(lang, 'केवल सत्यापित (Verified)', 'Verified Only')}</option>
              <option value="practice">{t(lang, 'केवल अभ्यास (Practice)', 'Practice Only')}</option>
            </select>

            <select
              value={libPublishStatus}
              onChange={(e) => setLibPublishStatus(e.target.value as any)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'प्रकाशित + ड्राफ्ट दोनों', 'Published + Drafts')}</option>
              <option value="published">{t(lang, 'केवल प्रकाशित (Published)', 'Published Only')}</option>
              <option value="draft">{t(lang, 'केवल ड्राफ्ट (Unpublished)', 'Drafts Only')}</option>
            </select>

            <label className="flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#F6DC8C] cursor-pointer">
              <input
                type="checkbox"
                checked={libPdfOnly}
                onChange={(e) => setLibPdfOnly(e.target.checked)}
                className="h-4 w-4 accent-[#D9A93E]"
              />
              <FileText className="h-3.5 w-3.5 text-[#E8BE59]" />
              <span>{t(lang, 'केवल PDF फाइलें', 'Uploaded PDFs Only')}</span>
            </label>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#E8BE59]">
              {t(lang, `अध्ययन सामग्री, Q&A व PDF (${filteredMaterials.length})`, `Study Materials, Q&A & PDFs (${filteredMaterials.length})`)}
            </h2>
            <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
              {filteredMaterials.map((m) => {
                const delKey = `mat-${m.id}`;
                return (
                  <div key={m.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#959BB0]">
                        <span>{getSubjectNameHi(m.subject_id)}</span>
                        <span>·</span>
                        <span>{categoryName(m.category)}</span>
                        <span>·</span>
                        <span className={m.content_label === 'verified' ? 'font-semibold text-emerald-300' : 'text-[#E8BE59]'}>
                          {m.content_label === 'verified' ? 'Verified' : 'Practice'}
                        </span>
                        <span>·</span>
                        <span className={m.published === 0 ? 'font-semibold text-amber-300' : 'font-semibold text-emerald-300'}>
                          {m.published === 0 ? t(lang, 'ड्राफ्ट (अप्रकाशित)', 'Draft') : t(lang, 'प्रकाशित', 'Published')}
                        </span>
                        {m.exam_year ? ` · ${m.exam_year}` : ''}
                        {m.pdf_original_name ? ` · PDF: ${m.pdf_original_name}` : ''}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#F4F1E8]">{m.title_hi}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {m.pdf_filename && m.pdf_filename !== 'LOCKED_PREMIUM' && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPdf({
                              filename: m.pdf_filename!,
                              title: m.title_hi || m.pdf_original_name || 'PDF Document',
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#071124] px-2.5 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditMaterial(m)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'संपादित', 'Edit')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMaterialPublished(m.id, m.published)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        {m.published === 0 ? (
                          <Eye className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                        )}
                        <span>
                          {m.published === 0 ? t(lang, 'प्रकाशित करें', 'Publish') : t(lang, 'अप्रकाशित करें', 'Unpublish')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMaterialLabel(m.id, m.content_label || 'practice')}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{m.content_label === 'verified' ? 'Verified' : 'Practice'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleMaterialPremium(m.id, m.is_premium)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                      >
                        {m.is_premium ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                        <span>{m.is_premium ? 'Premium' : 'Free'}</span>
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <button
                          type="button"
                          onClick={() => deleteMaterial(m.id)}
                          className="min-h-[36px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          {t(lang, 'पुष्टि करें', 'Confirm')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Delete material"
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#E8BE59]">
              {t(lang, `MCQ प्रश्न बैंक (${filteredMcqs.length})`, `MCQ Question Bank (${filteredMcqs.length})`)}
            </h2>
            <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
              {filteredMcqs.map((q) => {
                const delKey = `mcq-${q.id}`;
                return (
                  <div key={q.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#959BB0]">
                        <span>{getSubjectNameHi(q.subject_id)}</span>
                        <span>·</span>
                        <span className={q.content_label === 'verified' ? 'text-emerald-300' : 'text-[#E8BE59]'}>
                          {q.content_label === 'verified' ? 'Verified' : 'Practice'}
                        </span>
                        <span>·</span>
                        <span className={q.published === 0 ? 'font-semibold text-amber-300' : 'font-semibold text-emerald-300'}>
                          {q.published === 0 ? t(lang, 'ड्राफ्ट (अप्रकाशित)', 'Draft') : t(lang, 'प्रकाशित', 'Published')}
                        </span>
                        <span>·</span>
                        <span>{t(lang, 'उत्तर:', 'Answer:')} {q.correct_option}</span>
                      </p>
                      <p className="mt-0.5 text-sm text-[#F4F1E8]">{q.question_hi}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleMcqPublished(q.id, q.published)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        {q.published === 0 ? (
                          <Eye className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                        )}
                        <span>
                          {q.published === 0 ? t(lang, 'प्रकाशित करें', 'Publish') : t(lang, 'अप्रकाशित करें', 'Unpublish')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditMcq(q)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'संपादित', 'Edit')}</span>
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <button
                          type="button"
                          onClick={() => deleteMcq(q.id)}
                          className="min-h-[36px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                        >
                          {t(lang, 'पुष्टि करें', 'Confirm')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          aria-label="Delete MCQ"
                          className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 6: MANAGE STUDENT ACCOUNTS (ACTIVE / INACTIVE / EDIT / PREMIUM / DELETE) */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {/* Student Account KPI Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/25 p-4">
              <p className="text-xs text-emerald-200">{t(lang, 'आज लॉगिन हुए', 'Today Logins')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
                {students.filter((s) => isIstToday(s.last_login_at || s.created_at)).length}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'कुल पंजीकृत छात्र', 'Total Registered')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">{students.length}</p>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय खाते (Active)', 'Active Accounts')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
                {students.filter((s) => s.account_status !== 'inactive').length}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'निष्क्रिय खाते (Inactive)', 'Inactive Accounts')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
                {students.filter((s) => s.account_status === 'inactive').length}
              </p>
            </div>
            <div className="rounded-xl border border-[#D9A93E]/35 bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय प्रीमियम (₹49)', 'Active Premium')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F6DC8C]">
                {students.filter((s) => s.subscription_status === 'active').length}
              </p>
            </div>
          </div>

          {/* Inline Student Account Edit Form */}
          {editingStudentId && (
            <form
              onSubmit={saveStudentDetails}
              className="space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
                <h3 className="text-sm font-bold text-[#E8BE59]">
                  {t(lang, `छात्र खाता संपादित करें (#${editingStudentId})`, `Edit Student Account (#${editingStudentId})`)}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingStudentId(null)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 text-xs text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t(lang, 'रद्द करें', 'Cancel')}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'छात्र का नाम *', 'Student Name *')}</span>
                  <input
                    type="text"
                    required
                    value={editStudentName}
                    onChange={(e) => setEditStudentName(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'मोबाइल नंबर', 'Phone Number')}</span>
                  <input
                    type="text"
                    value={editStudentPhone}
                    onChange={(e) => setEditStudentPhone(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'कक्षा', 'Class')}</span>
                  <input
                    type="text"
                    value={editStudentClass}
                    onChange={(e) => setEditStudentClass(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={updatingStudentId === editingStudentId}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <span>{t(lang, 'परिवर्तन सहेजें', 'Save Student Details')}</span>
              </button>
            </form>
          )}

          {/* Search & Status Filter Strip */}
          <div className="flex flex-col gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder={t(lang, 'छात्र का नाम, ईमेल या मोबाइल खोजें...', 'Search student by name, email or phone...')}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', hi: 'सभी', en: 'All' },
                { id: 'active_account', hi: 'सक्रिय खाते', en: 'Active Accounts' },
                { id: 'inactive_account', hi: 'निष्क्रिय खाते', en: 'Inactive Accounts' },
                { id: 'active', hi: 'प्रीमियम सक्रिय', en: 'Premium Active' },
                { id: 'pending', hi: 'प्रतीक्षारत (Pending)', en: 'Pending' },
                { id: 'expired', hi: 'समाप्त (Expired)', en: 'Expired' },
                { id: 'free', hi: 'फ्री प्लान', en: 'Free' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStudentStatusFilter(opt.id as any)}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                    studentStatusFilter === opt.id ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#071124] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, opt.hi, opt.en)}
                </button>
              ))}
            </div>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#E8BE59]" />
                <h2 className="text-base font-bold text-[#E8BE59] sm:text-lg">
                  {t(lang, `पंजीकृत छात्र खाते एवं सदस्यता नियंत्रण (${filteredStudents.length})`, `Registered Student Accounts & Access Control (${filteredStudents.length})`)}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('activity_reports')}
                  className="text-xs font-semibold text-sky-300 hover:underline"
                >
                  {t(lang, 'गतिविधि रिपोर्ट देखें →', 'View Activity Reports →')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('test_results')}
                  className="text-xs font-semibold text-[#E8BE59] hover:underline"
                >
                  {t(lang, 'छात्र टेस्ट परिणाम देखें →', 'View Student Test Results →')}
                </button>
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#959BB0]">
                {t(lang, 'अभी कोई पंजीकृत छात्र नहीं मिला।', 'No registered students match your filter.')}
              </div>
            ) : (
              <>
                {/* Mobile Responsive Cards */}
                <div className="space-y-3 md:hidden">
                  {filteredStudents.map((st) => {
                    const isSubActive = st.subscription_status === 'active';
                    const isExpired = Boolean(st.is_expired);
                    const isAcctInactive = st.account_status === 'inactive';
                    const delKey = `stu-${st.id}`;
                    const cleanEmail =
                      st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : '';
                    return (
                      <div
                        key={st.id}
                        className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#F4F1E8]">{st.name}</p>
                            <p className="truncate text-[11px] text-[#959BB0]">
                              {cleanEmail}
                              {cleanEmail && st.phone ? ' · ' : ''}
                              {st.phone || ''}
                            </p>
                            <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">
                              {t(lang, 'अंतिम लॉगिन:', 'Last Login:')}{' '}
                              {formatIstDateTime(st.last_login_at || st.created_at)}
                            </p>
                            {st.phone_model && (
                              <p className="truncate text-[10px] text-sky-300/90">
                                {st.phone_model}
                              </p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              isAcctInactive
                                ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                                : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                            }`}
                          >
                            {isAcctInactive ? t(lang, 'ब्लॉक (Blocked)', 'Blocked') : t(lang, 'सक्रिय', 'Active')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766]/80 bg-[#071124] px-3 py-2 text-[11px]">
                          <span className="font-mono-tabular text-[#C7C4B8]">
                            {st.completed_chapters} {t(lang, 'अध्याय', 'Ch')} · {st.test_attempts_count}{' '}
                            {t(lang, 'टेस्ट', 'Tests')}
                          </span>
                          <span
                            className={`font-semibold ${
                              isSubActive
                                ? 'text-emerald-300'
                                : st.has_pending_payment
                                  ? 'text-amber-300'
                                  : isExpired
                                    ? 'text-rose-300'
                                    : 'text-[#C7C4B8]'
                            }`}
                          >
                            {isSubActive
                              ? `${t(lang, 'सक्रिय', 'Active')} (${st.remaining_days ?? 0}d · ${st.subscription_expires_at ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN') : ''})`
                              : st.has_pending_payment
                                ? t(lang, 'प्रतीक्षारत (Pending)', 'Pending')
                                : isExpired
                                  ? t(lang, 'समाप्त', 'Expired')
                                  : t(lang, 'फ्री प्लान', 'Free Plan')}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setProfileModalStudentId(st.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 bg-[#071124] px-2.5 text-[11px] font-semibold text-[#F6DC8C]"
                          >
                            <Eye className="h-3 w-3" />
                            <span>{t(lang, 'प्रोफ़ाइल देखें', 'View Profile')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditStudent(st)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 text-[11px] font-semibold text-[#E8BE59]"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>{t(lang, 'संपादित', 'Edit')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingStudentId === st.id}
                            onClick={() =>
                              updateStudentAccountStatus(st.id, isAcctInactive ? 'active' : 'inactive')
                            }
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                              isAcctInactive
                                ? 'border-emerald-500/40 text-emerald-300'
                                : 'border-rose-500/40 text-rose-300'
                            }`}
                          >
                            {isAcctInactive ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                            <span>
                              {isAcctInactive ? t(lang, 'अनब्लॉक करें', 'Unblock') : t(lang, 'ब्लॉक करें', 'Block')}
                            </span>
                          </button>
                          {isSubActive ? (
                            <button
                              type="button"
                              disabled={updatingStudentId === st.id}
                              onClick={() => updateStudentSubscription(st.id, 'revoke')}
                              className="min-h-[34px] rounded-lg border border-[#1E3766] px-2.5 text-[11px] font-semibold text-[#C7C4B8]"
                            >
                              {t(lang, 'फ्री करें', 'Set Free')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingStudentId === st.id}
                              onClick={() => updateStudentSubscription(st.id, 'activate')}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#D9A93E] px-2.5 text-[11px] font-bold text-[#071124]"
                            >
                              <Crown className="h-3 w-3" />
                              <span>{t(lang, '365d प्रीमियम', '365d Premium')}</span>
                            </button>
                          )}
                          {confirmDeleteKey === delKey ? (
                            <button
                              type="button"
                              disabled={updatingStudentId === st.id}
                              onClick={() => deleteStudent(st.id)}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-semibold text-white"
                            >
                              {t(lang, 'हटाएँ', 'Confirm')}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              aria-label="Delete student"
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830] md:block">
                  <table className="w-full min-w-[920px] text-left text-xs">
                    <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                      <tr>
                        <th className="px-4 py-3">{t(lang, 'छात्र विवरण', 'Student')}</th>
                        <th className="px-4 py-3">{t(lang, 'लॉगिन तिथि व समय', 'Login Date & Time')}</th>
                        <th className="px-4 py-3">{t(lang, 'खाता स्थिति', 'Account')}</th>
                        <th className="px-4 py-3">{t(lang, 'अध्ययन प्रगति', 'Progress')}</th>
                        <th className="px-4 py-3">{t(lang, 'सदस्यता स्थिति', 'Subscription')}</th>
                        <th className="px-4 py-3">{t(lang, 'समाप्ति / शेष दिन / ID', 'Expiry / Days / Payment ID')}</th>
                        <th className="px-4 py-3 text-right">{t(lang, 'प्रबंधन क्रियाएँ', 'Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E3766]/70">
                      {filteredStudents.map((st) => {
                        const isActive = st.subscription_status === 'active';
                        const isExpired = Boolean(st.is_expired);
                        const isAcctInactive = st.account_status === 'inactive';
                        const delKey = `stu-${st.id}`;
                        return (
                          <tr key={st.id} className="text-[#E6E2D6]">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#F4F1E8]">
                                {st.name}{' '}
                                <span className="text-[10px] font-normal text-[#959BB0]">
                                  ({st.class_name || 'Class 10'})
                                </span>
                              </p>
                              <p className="text-[11px] text-[#959BB0]">
                                {st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : ''}
                                {st.email && !st.email.endsWith('.upboardtopper.local') && st.phone ? ' · ' : ''}
                                {st.phone ? st.phone : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#C7C4B8]">
                              <div>{formatIstDateTime(st.last_login_at || st.created_at)}</div>
                              {st.phone_model && (
                                <div className="mt-0.5 font-sans text-[10px] text-sky-300/90">
                                  {st.phone_model}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                                  isAcctInactive
                                    ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                                    : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                                }`}
                              >
                                {isAcctInactive ? t(lang, 'ब्लॉक (Blocked)', 'Blocked') : t(lang, 'सक्रिय', 'Active')}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[#C7C4B8]">
                              {st.completed_chapters} {t(lang, 'अध्याय', 'ch')} · {st.test_attempts_count} {t(lang, 'टेस्ट', 'tests')}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`block font-semibold ${
                                  isActive
                                    ? 'text-emerald-300'
                                    : st.has_pending_payment
                                      ? 'text-amber-300'
                                      : isExpired
                                        ? 'text-rose-300'
                                        : 'text-[#C7C4B8]'
                                }`}
                              >
                                {isActive
                                  ? t(lang, 'प्रीमियम सक्रिय (Active)', 'Active')
                                  : st.has_pending_payment
                                    ? t(lang, 'भुगतान प्रतीक्षारत (Pending)', 'Pending')
                                    : isExpired
                                      ? t(lang, 'सदस्यता समाप्त (Expired)', 'Expired')
                                      : t(lang, 'निःशुल्क फ्री', 'Free Plan')}
                              </span>
                              {(isActive || isExpired || st.has_pending_payment) && (
                                <span className="text-[10px] text-[#959BB0]">
                                  {st.has_pending_payment && !isActive
                                    ? st.pending_order_id || t(lang, 'सत्यापन प्रतीक्षारत', 'Awaiting verification')
                                    : st.razorpay_payment_id
                                      ? t(lang, 'Razorpay सत्यापित', 'Razorpay Verified')
                                      : t(lang, 'एडमिन स्वीकृति', 'Admin Grant')}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#959BB0]">
                              <div className="space-y-0.5">
                                <div>
                                  {st.subscription_expires_at
                                    ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN')
                                    : '—'}
                                </div>
                                {isActive && typeof st.remaining_days === 'number' && (
                                  <div className="text-emerald-300">
                                    {st.remaining_days} {t(lang, 'दिन शेष', 'days left')}
                                  </div>
                                )}
                                {isExpired && (
                                  <div className="text-rose-300">{t(lang, '0 दिन (समाप्त)', '0 days (Expired)')}</div>
                                )}
                                {st.razorpay_payment_id && <div className="text-[#E8BE59]">{st.razorpay_payment_id}</div>}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setProfileModalStudentId(st.id)}
                                  title={t(lang, 'छात्र प्रोफ़ाइल, प्रगति व रिपोर्ट देखें', 'View student profile & progress')}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 bg-[#071124] px-2.5 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'प्रोफ़ाइल', 'Profile')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditStudent(st)}
                                  title={t(lang, 'छात्र विवरण संपादित करें', 'Edit student')}
                                  className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#1E3766] text-[#E8BE59] hover:border-[#D9A93E]"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingStudentId === st.id}
                                  onClick={() =>
                                    updateStudentAccountStatus(st.id, isAcctInactive ? 'active' : 'inactive')
                                  }
                                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                                    isAcctInactive
                                      ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40'
                                      : 'border-rose-500/40 text-rose-300 hover:bg-rose-950/30'
                                  }`}
                                >
                                  {isAcctInactive ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                                  <span>{isAcctInactive ? t(lang, 'अनब्लॉक', 'Unblock') : t(lang, 'ब्लॉक', 'Block')}</span>
                                </button>
                                {isActive ? (
                                  <button
                                    type="button"
                                    disabled={updatingStudentId === st.id}
                                    onClick={() => updateStudentSubscription(st.id, 'revoke')}
                                    className="min-h-[34px] rounded-lg border border-[#1E3766] px-2.5 py-1 text-[11px] font-semibold text-[#C7C4B8] hover:border-amber-400/60 hover:text-white"
                                  >
                                    {t(lang, 'फ्री करें', 'Set Free')}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={updatingStudentId === st.id}
                                    onClick={() => updateStudentSubscription(st.id, 'activate')}
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#D9A93E] px-2.5 py-1 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <Crown className="h-3 w-3" />
                                    <span>{t(lang, '365d प्रीमियम', '365d Premium')}</span>
                                  </button>
                                )}
                                {confirmDeleteKey === delKey ? (
                                  <button
                                    type="button"
                                    disabled={updatingStudentId === st.id}
                                    onClick={() => deleteStudent(st.id)}
                                    className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                  >
                                    {t(lang, 'हटाएँ', 'Confirm')}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    aria-label="Delete student"
                                    className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <div className="flex flex-col gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[#C7C4B8]">
              {t(
                lang,
                'नोट: सामान्य छात्रों को प्रीमियम सामग्री केवल ₹49 PhonePe UPI भुगतान और एडमिन सत्यापन के बाद मिलती है। खाता निष्क्रिय करने पर छात्र का सक्रिय लॉगिन सत्र तुरंत समाप्त हो जाता है।',
                'Note: Students unlock premium content strictly after ₹49 PhonePe UPI payment and Admin verification. Deactivating an account immediately revokes all active sessions.'
              )}
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C]"
            >
              <IndianRupee className="h-3.5 w-3.5" />
              <span>{t(lang, `भुगतान रिकॉर्ड देखें (${payments.length})`, `Open Payment Records (${payments.length})`)}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 7: VERIFIED PAYMENT RECORDS, SUBSCRIPTION ANALYTICS & REVENUE LEDGER */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <AdminPaymentSettingsManager
            lang={lang}
            firebaseAdminLinked={firebaseAdminLinked}
            onRequestGoogleAdminLink={handleGoogleAdminAuth}
            googleAuthLoading={googleAuthLoading}
            onSettingsSaved={() => {
              void loadAdminData();
              onContentChanged();
              setSuperOverviewNonce((n) => n + 1);
            }}
            onVerificationCompleted={() => {
              void loadAdminData();
              onContentChanged();
              setSuperOverviewNonce((n) => n + 1);
            }}
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'कुल प्रीमियम छात्र', 'Total Premium Students')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
                {paymentsSummary?.total_premium_students ?? subscribedStudents.length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#959BB0]">
                {t(lang, 'भुगतान करने वाले:', 'Paid:')} {paymentsSummary?.unique_paid_students ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय सदस्यताएँ', 'Active Subscriptions')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
                {paymentsSummary?.active_subscriptions_count ??
                  students.filter((s) => s.subscription_status === 'active').length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#959BB0]">
                {t(lang, '₹49 · 365 दिन वैध', '₹49 · 365d active')}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'समाप्त सदस्यताएँ', 'Expired Subscriptions')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-rose-300">
                {paymentsSummary?.expired_subscriptions_count ??
                  students.filter((s) => s.is_expired).length}
              </p>
              <p className="mt-0.5 text-[11px] text-[#959BB0]">
                {t(lang, 'स्वतः लॉक / नवीनीकरण लंबित', 'Auto-locked / renewal due')}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सत्यापित राजस्व', 'Verified Revenue')}</p>
              <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
                ₹{Math.round((paymentsSummary?.total_verified_amount_paise ?? 0) / 100)}
              </p>
              <p className="mt-0.5 font-mono-tabular text-[11px] text-[#959BB0]">
                {paymentsSummary?.total_verified_count ?? payments.length}{' '}
                {t(lang, 'सत्यापित भुगतान', 'verified payments')}
              </p>
            </div>
            <div className="col-span-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 lg:col-span-1">
              <p className="text-xs text-[#959BB0]">{t(lang, 'भुगतान माध्यम', 'Payment Channel')}</p>
              <p className="mt-1 text-sm font-bold text-[#DDD6FE]">
                {t(lang, 'PhonePe UPI (सक्रिय)', 'PhonePe UPI (Active)')}
              </p>
              <p className="mt-0.5 text-[11px] text-[#959BB0]">
                {t(lang, 'UTR व स्क्रीनशॉट सत्यापन सक्रिय', 'Manual UTR & Screenshot Review')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={payQuery}
                onChange={(e) => setPayQuery(e.target.value)}
                placeholder={t(lang, 'Payment ID, Order ID या छात्र खोजें...', 'Search Payment ID, Order ID, student...')}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>

            <select
              value={payUpiFilter}
              onChange={(e) => setPayUpiFilter(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी UPI ऐप्स', 'All UPI Apps')}</option>
              <option value="phonepe">PhonePe</option>
              <option value="google_pay">Google Pay</option>
              <option value="paytm">Paytm</option>
              <option value="navi">Navi</option>
              <option value="bhim">BHIM</option>
              <option value="other_upi">Other UPI</option>
            </select>

            <select
              value={paySourceFilter}
              onChange={(e) => setPaySourceFilter(e.target.value as any)}
              className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी सत्यापन स्रोत', 'All Verification Sources')}</option>
              <option value="server_verify">server_verify</option>
              <option value="webhook">webhook</option>
              <option value="admin_upi_verify">admin_upi_verify</option>
            </select>

            <button
              type="button"
              disabled={filteredPayments.length === 0}
              onClick={exportPaymentsCsv}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-40"
            >
              <Download className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'CSV रिपोर्ट डाउनलोड', 'Export CSV Ledger')}</span>
            </button>
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#E8BE59]">
              {t(lang, `सत्यापित ₹49 PhonePe UPI भुगतान रिकॉर्ड (${filteredPayments.length})`, `Verified ₹49 PhonePe UPI Payment Records (${filteredPayments.length})`)}
            </h2>

            {filteredPayments.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-[#F4F1E8]">
                  {t(lang, 'अभी कोई वास्तविक सत्यापित भुगतान रिकॉर्ड नहीं है।', 'No verified payment records yet.')}
                </p>
                <p className="mx-auto max-w-xl text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'हम कभी भी नकली भुगतान रिकॉर्ड नहीं बनाते। जैसे ही कोई छात्र PhonePe UPI से ₹49 भुगतान करके UTR भेजेगा और एडमिन द्वारा स्वीकृत होगा, वास्तविक Transaction / UTR ID, छात्र विवरण एवं 365 दिन की वैधता यहाँ स्थायी रूप से दर्ज हो जाएगी।',
                    'Fake payment records are never generated. As soon as a student pays ₹49 via PhonePe UPI and Admin approves the submitted UTR, the verified Transaction / UTR ID, student details, and 365-day expiry appear here permanently.'
                  )}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-[#1E3766] text-[#959BB0]">
                    <tr>
                      <th className="px-4 py-3">{t(lang, 'Transaction / Reference ID', 'Transaction / Reference ID')}</th>
                      <th className="px-4 py-3">{t(lang, 'छात्र विवरण', 'Student Details')}</th>
                      <th className="px-4 py-3">{t(lang, 'योजना / राशि / UPI', 'Plan / Amount / UPI')}</th>
                      <th className="px-4 py-3">{t(lang, 'सत्यापन / स्थिति', 'Verification / Status')}</th>
                      <th className="px-4 py-3">{t(lang, 'भुगतान → 365 दिन वैधता', 'Paid → 365d Expiry')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E3766]/70">
                    {filteredPayments.map((p) => (
                      <tr key={p.id} className="text-[#E6E2D6]">
                        <td className="px-4 py-3 font-mono-tabular">
                          <div className="font-semibold text-[#E8BE59]">{p.razorpay_payment_id}</div>
                          <div className="text-[11px] text-[#959BB0]">{p.razorpay_order_id}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#F4F1E8]">
                            {p.student_name} <span className="font-mono-tabular text-[11px] text-[#959BB0]">(#{p.student_id})</span>
                          </div>
                          <div className="text-[11px] text-[#959BB0]">
                            {p.student_email}
                            {p.student_phone ? ` · ${p.student_phone}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          <div className="font-semibold text-[#F4F1E8]">₹{Math.round(p.amount_paise / 100)}</div>
                          <div className="text-[11px] text-[#959BB0]">
                            {p.plan_name} · {p.upi_app}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-emerald-300">{p.status}</div>
                          <div className="text-[11px] text-[#959BB0]">{p.verification_source}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#959BB0]">
                          <div>{new Date(p.payment_date).toLocaleDateString('hi-IN')}</div>
                          <div className="text-[#F4F1E8]">
                            → {p.expiry_date ? new Date(p.expiry_date).toLocaleDateString('hi-IN') : '—'}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Student Subscription Details Overview */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#E8BE59]">
                {t(
                  lang,
                  `छात्र सदस्यता विवरण (Active · Pending · Expired: ${subscribedStudents.length})`,
                  `Student Subscription Details (Active · Pending · Expired: ${subscribedStudents.length})`
                )}
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-[#F4F1E8]"
              >
                <Users className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'सभी छात्र प्रबंधन खोलें', 'Open All Students')}</span>
              </button>
            </div>

            {subscribedStudents.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-xs text-[#959BB0]">
                {t(
                  lang,
                  'अभी कोई सक्रिय या समाप्त प्रीमियम छात्र सदस्यता रिकॉर्ड नहीं है।',
                  'No active or expired student subscriptions recorded yet.'
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="border-b border-[#1E3766] text-[#959BB0]">
                    <tr>
                      <th className="px-4 py-3">{t(lang, 'छात्र विवरण', 'Student')}</th>
                      <th className="px-4 py-3">{t(lang, 'स्थिति', 'Status')}</th>
                      <th className="px-4 py-3">{t(lang, 'प्रारंभ तिथि', 'Start Date')}</th>
                      <th className="px-4 py-3">{t(lang, 'समाप्ति तिथि', 'Expiry Date')}</th>
                      <th className="px-4 py-3">{t(lang, 'शेष दिन', 'Remaining')}</th>
                      <th className="px-4 py-3">{t(lang, 'Payment ID', 'Payment ID')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E3766]/70">
                    {subscribedStudents.map((st) => {
                      const isActive = st.subscription_status === 'active';
                      return (
                        <tr key={st.id} className="text-[#E6E2D6]">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-[#F4F1E8]">{st.name}</div>
                            <div className="text-[11px] text-[#959BB0]">
                              {st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone || `#${st.id}`}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${isActive ? 'text-emerald-300' : 'text-rose-300'}`}
                            >
                              {isActive
                                ? t(lang, 'सक्रिय (Active)', 'Active')
                                : t(lang, 'समाप्त (Expired)', 'Expired')}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#C7C4B8]">
                            {st.subscription_started_at
                              ? new Date(st.subscription_started_at).toLocaleDateString('hi-IN')
                              : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#C7C4B8]">
                            {st.subscription_expires_at
                              ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN')
                              : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular">
                            {isActive ? (
                              <span className="text-emerald-300">
                                {st.remaining_days ?? 0} {t(lang, 'दिन', 'd')}
                              </span>
                            ) : (
                              <span className="text-rose-300">0 {t(lang, 'दिन', 'd')}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-[#E8BE59]">
                            {st.razorpay_payment_id || t(lang, 'एडमिन स्वीकृत', 'Admin Grant')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
        </>
      )}

      {previewPdf && (
        <PdfViewerModal
          filename={previewPdf.filename}
          externalUrl={previewPdf.externalUrl}
          title={previewPdf.title}
          lang={lang}
          onClose={() => setPreviewPdf(null)}
        />
      )}

      <AdminStudentProfileModal
        lang={lang}
        studentId={profileModalStudentId}
        onClose={() => setProfileModalStudentId(null)}
        onToggleBlock={updateStudentAccountStatus}
        onToggleSubscription={updateStudentSubscription}
      />
    </div>
  );
}
