import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  ClipboardCheck,
  Crown,
  ExternalLink,
  Eye,
  FileArchive,
  FileText,
  Library,
  Lock,
  Repeat,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  AdminPdfUploadPreset,
  ChapterItem,
  ChapterStudyExtrasResponse,
  CmsPdfItem,
  ContentLabel,
  Language,
  McqQuestion,
  ProgressEntry,
  PyqQuestionItem,
  StudyMaterial,
  StudyNoteItem,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import {
  getOfficialChapterPdfSpec,
  isAuthorizedOfficialUrl,
  isBlankNcertPortalUrl,
  NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS,
} from '../data/textbookCatalog.ts';
import { apiRequest, buildPdfUrl, getSafeFirebaseStoragePdfUrl, t } from '../lib/api.ts';
import {
  extractNoteSectionForLang,
  getNoteFieldMode,
  getSubjectContentLang,
  pickNotePdfFilename,
  pickNoteTitleForLang,
  pickPdfForLang,
  toNcertEnglishUrl,
} from '../lib/langText.ts';
import {
  computeVerifiedChapterCounts,
  getBundledStudyNoteForChapter,
  mergeMaterialsWithBundled,
  mergeMcqsWithBundled,
} from '../data/chapterContent/index.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { auth } from '../firebase.ts';
import {
  isFirebaseStudentReady,
  syncNoteBookmarkToFirestore,
  syncProgressToFirestore,
} from '../lib/firestoreSync.ts';
import { SubjectArtwork } from './SubjectArtwork.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import {
  notifyBookComingSoonAndOpenNotes,
  resolveSafeBookPdfUrl,
} from '../lib/openExternalBook.ts';
import { AdminInlineChapterPdfControls } from './AdminInlineChapterPdfControls.tsx';
import { OfficialTextbookCatalogSection } from './OfficialTextbookCatalogSection.tsx';
import { AdminInlinePyqYearControls } from './AdminInlinePyqYearControls.tsx';
import {
  isOwnerAdminUser,
  subscribeChaptersFromFirestore,
  subscribeCmsPdfsFromFirestore,
  subscribeDeletedItemsFromFirestore,
  subscribePyqQuestionsFromFirestore,
} from '../lib/firestoreAdminContent.ts';
import {
  listPdfRecordsFromSupabaseTable,
  mapSupabasePdfToCmsPdf,
} from '../lib/supabasePdfs.ts';

type SubjectTab = 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers';
type ChapterHubSection =
  | 'notes'
  | 'definitions'
  | 'short2m'
  | 'medium3m'
  | 'long5m'
  | 'important'
  | 'mcq'
  | 'test'
  | 'pyq';

interface Props {
  subjectId: SubjectId;
  subjects?: SubjectMeta[];
  initialChapterId?: number | 'all';
  initialTab?: SubjectTab;
  presetNonce?: number;
  lang: Language;
  user: UserProfile | null;
  progress: ProgressEntry[];
  onRefreshProgress: () => void;
  onBack: () => void;
  onSelectSubject?: (subjectId: SubjectId) => void;
  onLaunchChapterTest: (subjectId: SubjectId, chapterId: number | null) => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdminUpload?: (preset: Omit<AdminPdfUploadPreset, 'nonce'>) => void;
}

export function SubjectDetailView({
  subjectId,
  subjects = SUBJECTS,
  initialChapterId = 'all',
  initialTab = 'syllabus',
  presetNonce = 0,
  lang,
  user,
  progress,
  onRefreshProgress,
  onBack,
  onSelectSubject,
  onLaunchChapterTest,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdminUpload,
}: Props) {
  const subject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || SUBJECT_MAP[subjectId],
    [subjects, subjectId]
  );
  const [activeTab, setActiveTab] = useState<SubjectTab>(initialTab);
  const [baseChapters, setBaseChapters] = useState<ChapterItem[]>([]);
  const [apiMaterials, setApiMaterials] = useState<StudyMaterial[]>([]);
  const [baseCmsPdfs, setBaseCmsPdfs] = useState<CmsPdfItem[]>([]);
  const [fsChapters, setFsChapters] = useState<ChapterItem[]>([]);
  const [fsCmsPdfs, setFsCmsPdfs] = useState<CmsPdfItem[]>([]);
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(() => new Set());
  const isOwnerAdmin = isOwnerAdminUser(user);
  const canAccessPremium = isOwnerAdmin || user?.subscription_status === 'active';
  const contentLang = getSubjectContentLang(subjectId, lang);
  const noteOtherMode = getNoteFieldMode(subjectId, lang, 'other');
  const noteDefsMode = getNoteFieldMode(subjectId, lang, 'definitions');
  const noteSummaryMode = getNoteFieldMode(subjectId, lang, 'summary');
  const [baseSubjectPyqs, setBaseSubjectPyqs] = useState<PyqQuestionItem[]>([]);
  const [fsPyqs, setFsPyqs] = useState<PyqQuestionItem[]>([]);
  const [apiMcqs, setApiMcqs] = useState<McqQuestion[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>(initialChapterId);
  const [openedChapterId, setOpenedChapterId] = useState<number | null>(
    initialTab === 'syllabus' && typeof initialChapterId === 'number' ? initialChapterId : null
  );
  const [chapterSection, setChapterSection] = useState<ChapterHubSection>('notes');
  const [chapterSearch, setChapterSearch] = useState('');
  const [labelFilter, setLabelFilter] = useState<'all' | ContentLabel>('all');
  const [qaSubFilter, setQaSubFilter] = useState<
    'all' | 'important_qa' | 'very_short_answer' | 'short_answer' | 'long_answer'
  >('all');
  const [expandedAnswerIds, setExpandedAnswerIds] = useState<Record<number, boolean>>({});
  const [mcqSelections, setMcqSelections] = useState<Record<number, string>>({});
  const [revealedMcqIds, setRevealedMcqIds] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfModal, setPdfModal] = useState<{ filename: string; title: string; externalUrl?: string | null } | null>(null);
  const [savingChapterId, setSavingChapterId] = useState<number | null>(null);
  const [chapterStudyNote, setChapterStudyNote] = useState<StudyNoteItem | null>(null);
  const [baseChapterVerifiedPyqs, setBaseChapterVerifiedPyqs] = useState<PyqQuestionItem[]>([]);
  const [extrasRefreshTick, setExtrasRefreshTick] = useState(0);
  const [loadingExtras, setLoadingExtras] = useState(false);
  const [savingBookmark, setSavingBookmark] = useState(false);
  const [savingMaterialBookmarkId, setSavingMaterialBookmarkId] = useState<number | null>(null);
  const [qaBookmarkedOnly, setQaBookmarkedOnly] = useState(false);
  const [bookSearch, setBookSearch] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
    setSelectedChapterId(initialChapterId);
    setOpenedChapterId(initialTab === 'syllabus' && typeof initialChapterId === 'number' ? initialChapterId : null);
    setChapterSection('notes');
    setChapterSearch('');
    setBookSearch('');
  }, [subjectId, initialTab, initialChapterId, presetNonce]);

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('topper:chapter-open-change', { detail: { open: openedChapterId !== null } })
    );
  }, [openedChapterId]);

  useEffect(() => {
    const onCloseChapter = () => setOpenedChapterId(null);
    window.addEventListener('topper:close-chapter', onCloseChapter);
    return () => {
      window.removeEventListener('topper:close-chapter', onCloseChapter);
      window.dispatchEvent(new CustomEvent('topper:chapter-open-change', { detail: { open: false } }));
    };
  }, []);

  useEffect(() => {
    const onPyqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ classLevel?: string }>).detail;
      if (!detail || detail.classLevel === '10') {
        setExtrasRefreshTick((n) => n + 1);
      }
    };
    window.addEventListener('topper:pyq-updated', onPyqUpdated);
    window.addEventListener('topper:chapter-pdf-updated', onPyqUpdated);
    return () => {
      window.removeEventListener('topper:pyq-updated', onPyqUpdated);
      window.removeEventListener('topper:chapter-pdf-updated', onPyqUpdated);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    const cacheBust = Date.now();
    Promise.all([
      apiRequest<{ chapters: ChapterItem[] }>(
        `/api/subjects/${subjectId}/chapters?t=${cacheBust}`,
        { cache: 'no-store' }
      ),
      apiRequest<{ materials: StudyMaterial[] }>(
        `/api/materials?subject=${subjectId}&t=${cacheBust}`,
        { cache: 'no-store' }
      ).catch(() => ({ materials: [] })),
      apiRequest<{ mcqs: McqQuestion[] }>(`/api/mcqs?subject=${subjectId}&t=${cacheBust}`, {
        cache: 'no-store',
      }).catch(() => ({ mcqs: [] })),
      apiRequest<{ pdfs: CmsPdfItem[] }>(`/api/pdfs-library?subject=${subjectId}&t=${cacheBust}`, {
        cache: 'no-store',
      }).catch(() => ({ pdfs: [] })),
      apiRequest<{ catalog?: Array<{ subject: string; completeBooks?: CmsPdfItem[]; chapterBooks?: CmsPdfItem[] }> }>(
        `/api/book-library/catalog?t=${cacheBust}`,
        { cache: 'no-store' }
      ).catch(() => ({ catalog: [] })),
      apiRequest<{ questions: PyqQuestionItem[] }>(
        `/api/pyq?subject=${subjectId}&t=${cacheBust}`,
        { cache: 'no-store' }
      ).catch(() => ({ questions: [] })),
      listPdfRecordsFromSupabaseTable({ subject: subjectId }).catch(() => []),
    ])
      .then(([chRes, matRes, mcqRes, pdfRes, catRes, pyqRes, sbPdfRows]) => {
        if (cancelled) return;
        setBaseChapters(chRes.chapters || []);
        setApiMaterials(matRes.materials || []);
        setApiMcqs(mcqRes.mcqs || []);
        const mergedMap = new Map<number, CmsPdfItem>();
        for (const r of sbPdfRows || []) {
          const mapped = mapSupabasePdfToCmsPdf(r, canAccessPremium);
          mergedMap.set(mapped.id, mapped);
        }
        for (const p of pdfRes.pdfs || []) {
          if (!mergedMap.has(p.id)) {
            mergedMap.set(p.id, p);
          }
        }
        for (const entry of catRes.catalog || []) {
          if (entry.subject !== subjectId) continue;
          for (const p of [...(entry.completeBooks || []), ...(entry.chapterBooks || [])]) {
            if (!mergedMap.has(p.id)) {
              mergedMap.set(p.id, p);
            }
          }
        }
        setBaseCmsPdfs(Array.from(mergedMap.values()));
        setBaseSubjectPyqs(pyqRes.questions || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || t(lang, 'डेटा लोड करने में समस्या आई।', 'Failed to load subject data.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [subjectId, user?.subscription_status, user?.role, extrasRefreshTick]);

  useEffect(() => {
    const unsubDel = subscribeDeletedItemsFromFirestore(setDeletedKeys);
    const unsubCh = subscribeChaptersFromFirestore(setFsChapters);
    const unsubPdf = subscribeCmsPdfsFromFirestore(canAccessPremium, setFsCmsPdfs);
    const unsubPyq = subscribePyqQuestionsFromFirestore(subjectId, canAccessPremium, setFsPyqs);
    return () => {
      unsubDel();
      unsubCh();
      unsubPdf();
      unsubPyq();
    };
  }, [subjectId, canAccessPremium]);

  const rawChapters = useMemo(() => {
    const map = new Map<number, ChapterItem>();
    for (const c of baseChapters) {
      if (!deletedKeys.has(`chapter:${c.id}`) && !deletedKeys.has(`subject:${c.subject_id}`)) {
        map.set(c.id, c);
      }
    }
    for (const c of fsChapters) {
      if (
        c.subject_id === subjectId &&
        !deletedKeys.has(`chapter:${c.id}`) &&
        !deletedKeys.has(`subject:${c.subject_id}`)
      ) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.chapter_number - b.chapter_number);
  }, [baseChapters, fsChapters, deletedKeys, subjectId]);

  const materials = useMemo(
    () => mergeMaterialsWithBundled(subjectId, rawChapters, apiMaterials),
    [subjectId, rawChapters, apiMaterials]
  );

  const mcqs = useMemo(
    () => mergeMcqsWithBundled(subjectId, rawChapters, apiMcqs),
    [subjectId, rawChapters, apiMcqs]
  );

  const chapters = useMemo(() => {
    const matsByCh = new Map<number, StudyMaterial[]>();
    for (const m of materials) {
      if (m.chapter_id === null || m.chapter_id === undefined) continue;
      const arr = matsByCh.get(m.chapter_id) || [];
      arr.push(m);
      matsByCh.set(m.chapter_id, arr);
    }
    const mcqsByCh = new Map<number, McqQuestion[]>();
    for (const q of mcqs) {
      if (q.chapter_id === null || q.chapter_id === undefined) continue;
      const arr = mcqsByCh.get(q.chapter_id) || [];
      arr.push(q);
      mcqsByCh.set(q.chapter_id, arr);
    }
    return rawChapters.map((ch) => {
      const counts = computeVerifiedChapterCounts(
        matsByCh.get(ch.id) || [],
        mcqsByCh.get(ch.id) || []
      );
      return {
        ...ch,
        notes_count: counts.notesCount,
        short_2m_count: counts.short2mCount,
        medium_3m_count: counts.medium3mCount,
        short_qa_count: counts.short2mCount + counts.medium3mCount,
        long_qa_count: counts.long5mCount,
        important_qa_count: counts.importantQaCount,
        qa_count: counts.qaCount,
        mcq_count: counts.mcqCount,
      };
    });
  }, [rawChapters, materials, mcqs]);

  const cmsPdfs = useMemo(() => {
    const map = new Map<number, CmsPdfItem>();
    for (const p of baseCmsPdfs) {
      if (!deletedKeys.has(`cms_pdf:${p.id}`) && !deletedKeys.has(`subject:${p.subject}`)) {
        map.set(p.id, p);
      }
    }
    for (const p of fsCmsPdfs) {
      if (
        p.subject === subjectId &&
        !deletedKeys.has(`cms_pdf:${p.id}`) &&
        !deletedKeys.has(`subject:${p.subject}`)
      ) {
        const locked = p.is_premium === 1 && !canAccessPremium;
        map.set(p.id, { ...p, locked });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }, [baseCmsPdfs, fsCmsPdfs, deletedKeys, subjectId, canAccessPremium]);

  const subjectPyqs = useMemo(() => {
    const map = new Map<number, PyqQuestionItem>();
    for (const q of baseSubjectPyqs) {
      if (!deletedKeys.has(`pyq:${q.id}`) && !deletedKeys.has(`subject:${q.subject}`)) {
        map.set(q.id, q);
      }
    }
    for (const q of fsPyqs) {
      if (
        q.subject === subjectId &&
        !deletedKeys.has(`pyq:${q.id}`) &&
        !deletedKeys.has(`subject:${q.subject}`)
      ) {
        map.set(q.id, q);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.year - a.year || b.id - a.id);
  }, [baseSubjectPyqs, fsPyqs, deletedKeys, subjectId]);

  const chapterVerifiedPyqs = useMemo(() => {
    if (!openedChapterId) return [];
    const map = new Map<number, PyqQuestionItem>();
    for (const q of baseChapterVerifiedPyqs) {
      if (!deletedKeys.has(`pyq:${q.id}`)) {
        map.set(q.id, q);
      }
    }
    for (const q of fsPyqs) {
      if (q.subject === subjectId && q.chapter_id === openedChapterId && !deletedKeys.has(`pyq:${q.id}`)) {
        map.set(q.id, q);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.year - a.year || b.id - a.id);
  }, [baseChapterVerifiedPyqs, fsPyqs, deletedKeys, subjectId, openedChapterId]);

  const handleLockedPremiumClick = () => {
    if (!user) {
      onOpenAuth();
    } else {
      onOpenSubscription();
    }
  };

  const progressMap = useMemo(() => {
    const map = new Map<number, ProgressEntry>();
    for (const p of progress) {
      map.set(p.chapter_id, p);
    }
    return map;
  }, [progress]);

  const visibleSyllabusChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter((ch) =>
      `${ch.chapter_number} ${ch.title_hi} ${ch.title_en} ${ch.unit_hi} ${ch.unit_en} ${ch.syllabus_notes_hi} ${ch.syllabus_notes_en}`
        .toLowerCase()
        .includes(q)
    );
  }, [chapters, chapterSearch]);

  const groupedChapters = useMemo(() => {
    const groups: { unit: string; items: ChapterItem[] }[] = [];
    for (const ch of visibleSyllabusChapters) {
      const unitLabel =
        subjectId === 'english'
          ? ch.chapter_number >= 1 && ch.chapter_number <= 19
            ? 'Book 1 - First Flight (Prose + Poetry)'
            : ch.chapter_number >= 20 && ch.chapter_number <= 28
              ? 'Book 2 - Footprints Without Feet (Supplementary Reader)'
              : t(contentLang, ch.unit_hi, ch.unit_en)
          : t(contentLang, ch.unit_hi, ch.unit_en);
      let group = groups.find((g) => g.unit === unitLabel);
      if (!group) {
        group = { unit: unitLabel, items: [] };
        groups.push(group);
      }
      group.items.push(ch);
    }
    return groups;
  }, [visibleSyllabusChapters, lang, contentLang, subjectId]);

  const openedChapterIndex = useMemo(
    () => (openedChapterId === null ? -1 : chapters.findIndex((c) => c.id === openedChapterId)),
    [chapters, openedChapterId]
  );
  const openedChapter = openedChapterIndex >= 0 ? chapters[openedChapterIndex] : null;

  useEffect(() => {
    if (!openedChapter) {
      setChapterStudyNote(null);
      setBaseChapterVerifiedPyqs([]);
      return;
    }
    const bundledNote = getBundledStudyNoteForChapter(
      subjectId,
      openedChapter.chapter_number,
      openedChapter.id
    );
    if (bundledNote) {
      setChapterStudyNote(bundledNote);
      setExpandedAnswerIds((prev) => {
        const next = { ...prev };
        for (const m of materials) {
          if (m.chapter_id === openedChapter.id && m.id < 0 && m.answer_hi) {
            next[m.id] = true;
          }
        }
        return next;
      });
    }
    let cancelled = false;
    setLoadingExtras(!bundledNote);
    apiRequest<ChapterStudyExtrasResponse>(
      `/api/chapters/${openedChapter.id}/study-extras?t=${Date.now()}`,
      { cache: 'no-store' }
    )
      .then((res) => {
        if (cancelled) return;
        const apiNote = res.studyNote || null;
        if (bundledNote) {
          const apiHasSubstantive =
            Boolean(apiNote) &&
            String(apiNote?.summary || '').trim().length >= 120 &&
            String(apiNote?.definitions || '').trim().length >= 120;
          setChapterStudyNote(apiHasSubstantive ? apiNote : bundledNote);
        } else {
          setChapterStudyNote(apiNote);
        }
        setBaseChapterVerifiedPyqs(res.verifiedPyqs || []);
      })
      .catch(() => {
        if (!cancelled) {
          setChapterStudyNote(bundledNote || null);
          setBaseChapterVerifiedPyqs([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingExtras(false);
      });
    return () => {
      cancelled = true;
    };
  }, [openedChapter?.id, openedChapter?.chapter_number, subjectId, user?.id, user?.subscription_status, user?.role, extrasRefreshTick]);

  const handleToggleChapterNoteBookmark = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin' || !chapterStudyNote) return;
    const nextBookmarked = !chapterStudyNote.bookmarked;
    if (chapterStudyNote.id < 0) {
      setChapterStudyNote((prev) => (prev ? { ...prev, bookmarked: nextBookmarked } : prev));
      return;
    }
    setSavingBookmark(true);
    try {
      await apiRequest('/api/notes/bookmark', {
        method: 'POST',
        body: JSON.stringify({ noteId: chapterStudyNote.id, bookmarked: nextBookmarked }),
      });
      setChapterStudyNote((prev) => (prev ? { ...prev, bookmarked: nextBookmarked } : prev));
      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        void syncNoteBookmarkToFirestore({
          uid: auth.currentUser.uid,
          noteId: chapterStudyNote.id,
          subject: subjectId,
          bookmarked: nextBookmarked,
        }).catch(() => {});
      }
    } catch {
      // ignore transient error
    } finally {
      setSavingBookmark(false);
    }
  };

  const handleToggleMaterialBookmark = async (item: StudyMaterial) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin') return;
    const nextBookmarked = !item.bookmarked;
    if (item.id < 0) {
      return;
    }
    setSavingMaterialBookmarkId(item.id);
    try {
      await apiRequest('/api/materials/bookmark', {
        method: 'POST',
        body: JSON.stringify({ materialId: item.id, bookmarked: nextBookmarked }),
      });
      setApiMaterials((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, bookmarked: nextBookmarked } : m))
      );
    } catch {
      // ignore transient error
    } finally {
      setSavingMaterialBookmarkId(null);
    }
  };

  const chapterHubData = useMemo(() => {
    if (!openedChapter) {
      return {
        notes: [],
        short2mQa: [],
        medium3mQa: [],
        long5mQa: [],
        importantQa: [],
        mcqs: [],
        pdfs: [],
      };
    }
    const chMaterials = materials.filter((m) => m.chapter_id === openedChapter.id);
    const chMcqs = mcqs.filter((q) => q.chapter_id === openedChapter.id);
    const chPdfs = cmsPdfs.filter(
      (p) =>
        p.chapter_id === openedChapter.id ||
        (p.subject === openedChapter.subject_id &&
          Number(p.chapter_number || 0) === openedChapter.chapter_number)
    );
    return {
      notes: chMaterials.filter((m) => m.category === 'note' || m.category === 'book'),
      short2mQa: chMaterials.filter((m) => m.category === 'very_short_answer'),
      medium3mQa: chMaterials.filter((m) => m.category === 'short_answer'),
      long5mQa: chMaterials.filter((m) => m.category === 'long_answer'),
      importantQa: chMaterials.filter((m) => m.category === 'important_qa'),
      mcqs: chMcqs,
      pdfs: chPdfs,
    };
  }, [openedChapter, materials, mcqs, cmsPdfs]);

  const openChapterHub = (chapterId: number, section: ChapterHubSection = 'notes') => {
    setOpenedChapterId(chapterId);
    setSelectedChapterId(chapterId);
    setChapterSection(section);
    setActiveTab('syllabus');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredByChapterAndLabel = <T extends { chapter_id: number | null; content_label?: ContentLabel }>(
    list: T[]
  ) =>
    list.filter((item) => {
      const chMatch = selectedChapterId === 'all' || item.chapter_id === selectedChapterId;
      const lblMatch = labelFilter === 'all' || (item.content_label || 'practice') === labelFilter;
      return chMatch && lblMatch;
    });

  const booksAndPdfs = useMemo(
    () =>
      filteredByChapterAndLabel(
        materials.filter((m) => m.category === 'book' || Boolean(m.pdf_filename))
      ),
    [materials, selectedChapterId, labelFilter]
  );

  const filteredCmsPdfs = useMemo(
    () =>
      cmsPdfs.filter((p) => selectedChapterId === 'all' || p.chapter_id === selectedChapterId || p.chapter_id === null),
    [cmsPdfs, selectedChapterId]
  );

  const notesList = useMemo(
    () => filteredByChapterAndLabel(materials.filter((m) => m.category === 'note')),
    [materials, selectedChapterId, labelFilter]
  );

  const qaPool = useMemo(
    () =>
      filteredByChapterAndLabel(
        materials.filter((m) => {
          if (qaBookmarkedOnly && !m.bookmarked) return false;
          return (
            m.category === 'important_qa' ||
            m.category === 'very_short_answer' ||
            m.category === 'short_answer' ||
            m.category === 'long_answer'
          );
        })
      ),
    [materials, selectedChapterId, labelFilter, qaBookmarkedOnly]
  );

  const qaFilterCounts = useMemo(
    () => ({
      all: qaPool.length,
      important_qa: qaPool.filter((m) => m.category === 'important_qa').length,
      very_short_answer: qaPool.filter((m) => m.category === 'very_short_answer').length,
      short_answer: qaPool.filter((m) => m.category === 'short_answer').length,
      long_answer: qaPool.filter((m) => m.category === 'long_answer').length,
    }),
    [qaPool]
  );

  const qaList = useMemo(
    () => (qaSubFilter === 'all' ? qaPool : qaPool.filter((m) => m.category === qaSubFilter)),
    [qaPool, qaSubFilter]
  );

  const boardPapers = useMemo(
    () => materials.filter((m) => m.category === 'board_paper'),
    [materials]
  );

  const filteredMcqs = useMemo(
    () => filteredByChapterAndLabel(mcqs),
    [mcqs, selectedChapterId, labelFilter]
  );

  const renderContentLabel = (label?: ContentLabel, examYear?: number | null) => {
    const isVerified = label === 'verified';
    const hasYear = typeof examYear === 'number' && examYear >= 2000;
    return (
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          isVerified ? 'text-emerald-300' : 'text-[#E8BE59]'
        }`}
      >
        {isVerified && <ShieldCheck className="h-3.5 w-3.5" />}
        <span>
          {isVerified
            ? hasYear
              ? `UP Board PYQ (${examYear})`
              : t(lang, 'सत्यापित (Verified)', 'Verified')
            : 'Important Practice'}
        </span>
      </span>
    );
  };

  const handleToggleProgress = async (chapterId: number, field: 'notes' | 'book', currentVal: number) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin') return;
    setSavingChapterId(chapterId);
    const nextVal = currentVal ? 0 : 1;
    try {
      await apiRequest('/api/progress/toggle', {
        method: 'POST',
        body: JSON.stringify({ chapterId, field, value: nextVal }),
      });
      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        const existing = progressMap.get(chapterId);
        const completedNotes = field === 'notes' ? nextVal === 1 : existing?.completed_notes === 1;
        const completedBook = field === 'book' ? nextVal === 1 : existing?.completed_book === 1;
        const currentTotal = progress.filter((p) => p.completed_notes === 1).length;
        const nextTotal =
          field === 'notes'
            ? Math.max(0, currentTotal + (nextVal === 1 ? 1 : -1))
            : currentTotal;
        void syncProgressToFirestore({
          uid: auth.currentUser.uid,
          subjectId,
          chapterId,
          completedNotes,
          completedBook,
          totalCompletedChapters: nextTotal,
        }).catch(() => {});
      }
      onRefreshProgress();
    } catch {
      // ignore transient error
    } finally {
      setSavingChapterId(null);
    }
  };

  const tabs: { id: SubjectTab; hi: string; en: string }[] = [
    { id: 'syllabus', hi: 'अध्याय सूची', en: 'Chapters' },
    { id: 'books', hi: 'पुस्तकें व PDF', en: 'Books & PDFs' },
    { id: 'notes', hi: 'अध्याय नोट्स', en: 'Notes' },
    { id: 'qa', hi: 'महत्वपूर्ण प्रश्नोत्तर', en: 'Important Q&A' },
    { id: 'mcq', hi: 'MCQ अभ्यास', en: 'MCQs' },
    { id: 'papers', hi: 'PYQ पेपर (2022–2026)', en: 'PYQ (2022–2026)' },
  ];

  const subjectPaperPdfs = useMemo(
    () =>
      cmsPdfs.filter(
        (p) => p.content_type === 'pyq' || p.content_type === 'board_paper'
      ),
    [cmsPdfs]
  );

  const verifiedSubjectPyqs = useMemo(
    () =>
      subjectPyqs.filter(
        (q) =>
          q.verified &&
          (selectedChapterId === 'all' || q.chapter_id === selectedChapterId)
      ),
    [subjectPyqs, selectedChapterId]
  );

  const verifiedRepeatedPyqs = useMemo(
    () =>
      verifiedSubjectPyqs
        .filter((q) => q.repeatCount >= 2 && q.repeatedYears.length >= 2)
        .sort((a, b) => b.repeatCount - a.repeatCount || b.year - a.year),
    [verifiedSubjectPyqs]
  );

  const pyqArchiveYears = useMemo(() => {
    return [2026, 2025, 2024, 2023, 2022];
  }, []);

  const completedChaptersCount = chapters.filter(
    (c) => progressMap.get(c.id)?.completed_notes === 1
  ).length;
  const remainingChaptersCount = Math.max(0, chapters.length - completedChaptersCount);
  const subjectProgressPercent =
    chapters.length > 0 ? Math.round((completedChaptersCount / chapters.length) * 100) : 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Compact 6-Subject Switcher Bar */}
      {onSelectSubject && (
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          aria-label={t(lang, 'विषय बदलें', 'Switch subject')}
        >
          {subjects.map((s) => {
            const active = s.id === subjectId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSubject(s.id)}
                className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                  active
                    ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                    : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white'
                }`}
              >
                {t(lang, s.name_hi, s.name_en)}
              </button>
            );
          })}
        </div>
      )}

      {/* Subject Header Banner */}
      <div className="overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-8">
            <div>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[40px] items-center gap-2 text-xs font-semibold text-[#E8BE59] hover:underline"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>{t(lang, 'सभी विषयों पर वापस जाएँ', 'Back to All Subjects')}</span>
              </button>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                <span className="font-mono-tabular text-[#E8BE59]">
                  {t(lang, `विषय कोड: ${subject.code}`, `Subject Code: ${subject.code}`)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {subject.theory_marks} + {subject.internal_marks} {t(lang, 'अंक', 'Marks')}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t(lang, 'सत्र 2026-27', 'Session 2026-27')}</span>
              </div>

              <h1 className="mt-2 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                {lang === 'hi' ? `${subject.name_hi} — ${subject.name_en}` : `${subject.name_en} — ${subject.name_hi}`}
              </h1>
              <p className="mt-2 text-sm text-[#C7C4B8]">
                {t(lang, subject.exam_pattern_hi, subject.exam_pattern_en)}
              </p>
            </div>

            <div className="mt-6 space-y-3 border-t border-[#1E3766] pt-4">
              <div className="grid grid-cols-3 gap-2.5 sm:max-w-lg sm:gap-3">
                <div className="flex min-h-[74px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5">
                  <p className="text-[11px] font-semibold leading-snug text-[#959BB0] break-words">
                    {t(lang, 'कुल अध्याय', 'Total Chapters')}
                  </p>
                  <p className="mt-1 font-mono-tabular text-lg font-extrabold leading-none text-[#F4F1E8] sm:text-xl">
                    {chapters.length}
                  </p>
                </div>
                <div className="flex min-h-[74px] flex-col justify-between rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2.5">
                  <p className="text-[11px] font-semibold leading-snug text-emerald-300 break-words">
                    {t(lang, 'पूर्ण अध्याय', 'Completed')}
                  </p>
                  <p className="mt-1 font-mono-tabular text-lg font-extrabold leading-none text-emerald-300 sm:text-xl">
                    {completedChaptersCount}
                  </p>
                </div>
                <div className="flex min-h-[74px] flex-col justify-between rounded-xl border border-[#D9A93E]/40 bg-[#14284C]/50 px-3 py-2.5">
                  <p className="text-[11px] font-semibold leading-snug text-[#E8BE59] break-words">
                    {t(lang, 'शेष अध्याय', 'Remaining')}
                  </p>
                  <p className="mt-1 font-mono-tabular text-lg font-extrabold leading-none text-[#F6DC8C] sm:text-xl">
                    {remainingChaptersCount}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 min-w-[180px] items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#14284C]">
                    <div
                      className="h-full rounded-full bg-[#D9A93E] transition-all"
                      style={{ width: `${subjectProgressPercent}%` }}
                    />
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-[#E8BE59] whitespace-nowrap">
                    {subjectProgressPercent}% {t(lang, 'पूर्ण', 'Done')}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onLaunchChapterTest(
                      subjectId,
                      openedChapter ? openedChapter.id : selectedChapterId === 'all' ? null : selectedChapterId
                    )
                  }
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  <span>{t(lang, 'प्रैक्टिस टेस्ट दें', 'Take Practice Test')}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-4">
            <SubjectArtwork subject={subject} className="h-full min-h-[220px] w-full" />
          </div>
        </div>
      </div>

      {/* Responsive Grid Subject Tabs — Zero overlap or clipping on mobile */}
      <div className="grid grid-cols-2 gap-2 border-b border-[#1E3766] pb-3 sm:grid-cols-3 lg:grid-cols-6">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] w-full items-center justify-center rounded-xl border px-2.5 py-2 text-center font-sans text-xs font-bold leading-snug transition-colors ${
                active
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8] hover:border-[#D9A93E]/60'
              }`}
            >
              <span className="whitespace-normal break-words">{t(lang, tab.hi, tab.en)}</span>
            </button>
          );
        })}
      </div>

      {/* Chapter & Verified/Practice Filter Bar (for Books, Notes, Q&A, MCQ tabs) */}
      {activeTab !== 'syllabus' && activeTab !== 'papers' && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {chapters.length > 0 && (
              <label className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
                <span className="text-xs font-semibold text-[#C7C4B8] whitespace-nowrap">
                  {t(lang, 'अध्याय फ़िल्टर:', 'Filter by Chapter:')}
                </span>
                <select
                  value={selectedChapterId}
                  onChange={(e) =>
                    setSelectedChapterId(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="all">{t(lang, 'सभी अध्याय (All Chapters)', 'All Chapters')}</option>
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.chapter_number}. {t(contentLang, ch.title_hi, ch.title_en)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Verified vs Practice Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', hi: 'सभी सामग्री', en: 'All Content' },
                { id: 'verified', hi: 'सत्यापित (Verified)', en: 'Verified Only' },
                { id: 'practice', hi: 'अभ्यास (Practice)', en: 'Practice Only' },
              ].map((lbl) => (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => setLabelFilter(lbl.id as 'all' | ContentLabel)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    labelFilter === lbl.id
                      ? 'bg-[#1E3766] text-[#F6DC8C]'
                      : 'text-[#959BB0] hover:text-white'
                  }`}
                >
                  {t(lang, lbl.hi, lbl.en)}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'qa' && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[#1E3766]/70 pt-3">
              {[
                { id: 'all', hi: `सभी प्रश्नोत्तर (${qaFilterCounts.all})`, en: `All Q&A (${qaFilterCounts.all})` },
                { id: 'important_qa', hi: `महत्वपूर्ण बोर्ड प्रश्न (${qaFilterCounts.important_qa})`, en: `Important Q&A (${qaFilterCounts.important_qa})` },
                { id: 'very_short_answer', hi: `लघु उत्तरीय (2 अंक) (${qaFilterCounts.very_short_answer})`, en: `Short (2M) (${qaFilterCounts.very_short_answer})` },
                { id: 'short_answer', hi: `मध्यम उत्तरीय (3 अंक) (${qaFilterCounts.short_answer})`, en: `Medium (3M) (${qaFilterCounts.short_answer})` },
                { id: 'long_answer', hi: `दीर्घ उत्तरीय (5 अंक) (${qaFilterCounts.long_answer})`, en: `Long (5M) (${qaFilterCounts.long_answer})` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQaSubFilter(f.id as any)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                    qaSubFilter === f.id
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, f.hi, f.en)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'आधिकारिक पाठ्यक्रम और अध्ययन सामग्री लोड हो रही है...', 'Loading official syllabus and study materials...')}
        </div>
      )}

      {!loading && error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200">
          {error}
        </div>
      )}

      {/* TAB 1: OFFICIAL SYLLABUS 2026-27 (CLICKABLE CHAPTERS + CHAPTER STUDY HUB) */}
      {!loading && !error && activeTab === 'syllabus' && (
        <div className="space-y-6">
          {openedChapter ? (
            /* FOCUSED CLICKED CHAPTER STUDY HUB */
            <div className="space-y-5">
              {/* Top Chapter Navigation Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpenedChapterId(null);
                    setSelectedChapterId('all');
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>
                    {t(
                      lang,
                      `सभी ${chapters.length} अध्यायों पर वापस जाएँ`,
                      `Back to All ${chapters.length} Chapters`
                    )}
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={openedChapterIndex <= 0}
                    onClick={() => {
                      if (openedChapterIndex > 0) {
                        openChapterHub(chapters[openedChapterIndex - 1].id, chapterSection);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">{t(lang, 'पिछला अध्याय', 'Prev')}</span>
                  </button>
                  <span className="font-mono-tabular text-xs text-[#959BB0]">
                    {openedChapter.chapter_number}/{chapters.length}
                  </span>
                  <button
                    type="button"
                    disabled={openedChapterIndex >= chapters.length - 1}
                    onClick={() => {
                      if (openedChapterIndex < chapters.length - 1) {
                        openChapterHub(chapters[openedChapterIndex + 1].id, chapterSection);
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 disabled:opacity-40"
                  >
                    <span className="hidden sm:inline">{t(lang, 'अगला अध्याय', 'Next')}</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Clicked Chapter Header Card */}
              {(() => {
                const prog = progressMap.get(openedChapter.id);
                const notesDone = prog?.completed_notes === 1;
                const bookDone = prog?.completed_book === 1;
                return (
                  <div className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                          <span className="font-mono-tabular font-bold text-[#E8BE59]">
                            {t(lang, `अध्याय ${openedChapter.chapter_number}`, `Chapter ${openedChapter.chapter_number}`)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{t(contentLang, openedChapter.unit_hi, openedChapter.unit_en)}</span>
                          {openedChapter.marks_weightage && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#F6DC8C]">{openedChapter.marks_weightage}</span>
                            </>
                          )}
                        </div>
                        <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
                          {t(contentLang, openedChapter.title_hi, openedChapter.title_en)}
                        </h2>
                        <p className="text-sm leading-relaxed text-[#C7C4B8]">
                          {t(contentLang, openedChapter.syllabus_notes_hi, openedChapter.syllabus_notes_en)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {chapterStudyNote && user?.role !== 'admin' && (
                          <button
                            type="button"
                            disabled={savingBookmark}
                            onClick={() => void handleToggleChapterNoteBookmark()}
                            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              chapterStudyNote.bookmarked
                                ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                                : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                            }`}
                          >
                            {chapterStudyNote.bookmarked ? (
                              <BookmarkCheck className="h-4 w-4 text-[#E8BE59]" />
                            ) : (
                              <Bookmark className="h-4 w-4" />
                            )}
                            <span>
                              {chapterStudyNote.bookmarked
                                ? t(lang, 'नोट्स सहेजे गए', 'Note Saved')
                                : t(lang, 'बुकमार्क / सेव करें', 'Bookmark / Save')}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingChapterId === openedChapter.id}
                          onClick={() => handleToggleProgress(openedChapter.id, 'notes', notesDone ? 1 : 0)}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                            notesDone
                              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                              : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                          }`}
                        >
                          {notesDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                          <span>
                            {t(lang, notesDone ? 'अध्याय पूर्ण' : 'पूर्ण चिह्नित करें', notesDone ? 'Completed' : 'Mark Completed')}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={savingChapterId === openedChapter.id}
                          onClick={() => handleToggleProgress(openedChapter.id, 'book', bookDone ? 1 : 0)}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                            bookDone
                              ? 'border-[#D9A93E]/50 text-[#F6DC8C]'
                              : 'border-[#1E3766] bg-[#071124] text-[#959BB0] hover:text-white'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{t(lang, bookDone ? 'पुस्तक पढ़ी' : 'पुस्तक चिह्नित', bookDone ? 'Book Read' : 'Mark Book')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Chapter Textbook PDF Quick Strip */}
                    {(() => {
                      const chapterBookPdfs = chapterHubData.pdfs.filter(
                        (p) => p.content_type === 'book' && p.is_admin_uploaded !== false
                      );
                      const primaryBookPdf = chapterBookPdfs[0] || null;
                      const pickedPrimaryBook = primaryBookPdf ? pickPdfForLang(primaryBookPdf, lang) : null;
                      const officialSpec = getOfficialChapterPdfSpec(subjectId, openedChapter.chapter_number);
                      const officialCode = officialSpec?.chapter.ncertCode || null;
                      const officialDirectUrl =
                        officialSpec?.chapter.available &&
                        isAuthorizedOfficialUrl(officialSpec.chapter.pdfUrl) &&
                        !isBlankNcertPortalUrl(officialSpec.chapter.pdfUrl)
                          ? lang === 'en'
                            ? toNcertEnglishUrl(officialSpec.chapter.pdfUrl) || officialSpec.chapter.pdfUrl || null
                            : officialSpec.chapter.pdfUrl || null
                          : null;
                      const directAdminUrl = (() => {
                        if (!primaryBookPdf || !pickedPrimaryBook) return null;
                        const rawUrl =
                          primaryBookPdf.bookPdfUrl ||
                          pickedPrimaryBook.externalUrl ||
                          primaryBookPdf.storage_url ||
                          null;
                        if (rawUrl && (rawUrl.startsWith('/api/') || rawUrl.startsWith('/assets/'))) return rawUrl;
                        if (rawUrl && !isBlankNcertPortalUrl(rawUrl)) {
                          const safeExt = getSafeFirebaseStoragePdfUrl(rawUrl);
                          if (safeExt) return safeExt;
                        }
                        const cleanFn =
                          pickedPrimaryBook.filename && pickedPrimaryBook.filename !== 'LOCKED_PREMIUM'
                            ? pickedPrimaryBook.filename
                            : '';
                        return cleanFn ? buildPdfUrl(cleanFn, 'view') : null;
                      })();
                      const directBookUrl = resolveSafeBookPdfUrl(
                        directAdminUrl || officialDirectUrl,
                      );
                      const isLockedPremiumCh = !canAccessPremium && openedChapter.chapter_number > 1;
                      return (
                        <>
                        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-2.5 text-xs">
                            <FileText className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                            <div>
                              <span className="font-bold text-[#F4F1E8]">
                                {t(lang, 'अध्याय पुस्तक PDF:', 'Chapter Textbook PDF:')}
                              </span>{' '}
                              {officialCode && (
                                <span className="mr-1.5 rounded bg-[#14284C] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#E8BE59]">
                                  {officialCode}
                                </span>
                              )}
                              {pickedPrimaryBook ? (
                                <span className="text-emerald-300 font-semibold">
                                  {`Hamari Upload ki hui Book — ${pickedPrimaryBook.title}`}
                                </span>
                              ) : officialDirectUrl ? (
                                <span className="text-emerald-300 font-semibold">
                                  NCERT Book
                                </span>
                              ) : isOwnerAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenAdminUpload?.({
                                      subject: subjectId,
                                      chapterId: openedChapter.id,
                                      contentType: 'book',
                                      mode: 'single',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                                >
                                  <Upload className="h-3 w-3 shrink-0" />
                                  <span>PDF Upload Karo</span>
                                </button>
                              ) : isLockedPremiumCh ? (
                                <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                                  <Lock className="h-3 w-3 shrink-0" />
                                  <span>Premium - 49</span>
                                </span>
                              ) : subjectId === 'hindi' ? (
                                <span className="font-semibold text-emerald-300">
                                  {t(lang, 'Notes Uplabdh', 'Notes Ready')}
                                </span>
                              ) : (
                                <span className="font-semibold text-amber-300">
                                  {t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                </span>
                              )}
                            </div>
                          </div>
                          {directBookUrl ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {(primaryBookPdf?.locked || isLockedPremiumCh) ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const chTitle = `${openedChapter.chapter_number}. ${t(contentLang, openedChapter.title_hi, openedChapter.title_en)}`;
                                    const safeUrl = resolveSafeBookPdfUrl(directBookUrl);
                                    if (safeUrl) {
                                      setPdfModal({
                                        filename: '',
                                        externalUrl: safeUrl,
                                        title: chTitle,
                                      });
                                    } else {
                                      notifyBookComingSoonAndOpenNotes(
                                        () => setChapterSection('notes'),
                                        chTitle,
                                      );
                                    }
                                  }}
                                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <BookOpen className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                </button>
                              )}
                            </div>
                          ) : isOwnerAdmin && onOpenAdminUpload ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAdminUpload({
                                  subject: subjectId,
                                  chapterId: openedChapter.id,
                                  contentType: 'book',
                                  mode: 'single',
                                })
                              }
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] shrink-0"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>{t(lang, 'PDF Upload Karo', 'Upload Chapter PDF')}</span>
                            </button>
                          ) : isLockedPremiumCh ? (
                            <button
                              type="button"
                              onClick={handleLockedPremiumClick}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] shrink-0"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                            </button>
                          ) : subjectId === 'hindi' ? (
                            <button
                              type="button"
                              onClick={() => setChapterSection('notes')}
                              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] shrink-0"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                            </button>
                          ) : (
                            <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-200">
                              <span>{t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}</span>
                            </span>
                          )}
                        </div>
                        {isOwnerAdmin && (
                          <AdminInlineChapterPdfControls
                            isAdmin={isOwnerAdmin}
                            classLevel="10"
                            subjectId={subjectId}
                            chapterId={openedChapter.id}
                            chapterNumber={openedChapter.chapter_number}
                            chapterTitle={t(lang, openedChapter.title_hi, openedChapter.title_en)}
                            existingPdf={
                              primaryBookPdf
                                ? {
                                    id: primaryBookPdf.id,
                                    title: primaryBookPdf.title,
                                    filename: primaryBookPdf.pdf_filename,
                                    storage_url: primaryBookPdf.storage_url,
                                    source: primaryBookPdf.source,
                                    storage_path: primaryBookPdf.storage_path,
                                    supabase_pdf_id: primaryBookPdf.supabase_pdf_id,
                                  }
                                : null
                            }
                            onChanged={() => setExtrasRefreshTick((n) => n + 1)}
                            compact
                          />
                        )}
                        </>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* 9-Section Complete Chapter Study Navigation */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'notes', hi: `नोट्स (${chapterHubData.notes.length})`, en: `Notes (${chapterHubData.notes.length})` },
                    { id: 'definitions', hi: 'परिभाषाएँ', en: 'Definitions' },
                    { id: 'short2m', hi: `लघु उत्तरीय (2 अंक) (${chapterHubData.short2mQa.length})`, en: `Short 2M (${chapterHubData.short2mQa.length})` },
                    { id: 'medium3m', hi: `मध्यम उत्तरीय (3 अंक) (${chapterHubData.medium3mQa.length})`, en: `Medium 3M (${chapterHubData.medium3mQa.length})` },
                    { id: 'long5m', hi: `दीर्घ उत्तरीय (5 अंक) (${chapterHubData.long5mQa.length})`, en: `Long 5M (${chapterHubData.long5mQa.length})` },
                    ...(chapterHubData.importantQa.length > 0
                      ? [{ id: 'important' as ChapterHubSection, hi: `बोर्ड प्रश्न (${chapterHubData.importantQa.length})`, en: `Board Qs (${chapterHubData.importantQa.length})` }]
                      : []),
                    { id: 'mcq', hi: `MCQ (${chapterHubData.mcqs.length})`, en: `MCQs (${chapterHubData.mcqs.length})` },
                    { id: 'test', hi: 'प्रैक्टिस टेस्ट', en: 'Practice Test' },
                    { id: 'pyq', hi: `PYQ 2020-26 (${chapterVerifiedPyqs.length})`, en: `PYQ 2020-26 (${chapterVerifiedPyqs.length})` },
                  ] as { id: ChapterHubSection; hi: string; en: string }[]
                ).map((sec) => {
                  const active = chapterSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setChapterSection(sec.id)}
                      className={`min-h-[40px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                        active
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
                      }`}
                    >
                      {t(lang, sec.hi, sec.en)}
                    </button>
                  );
                })}
              </div>

              {/* SECTION A: CHAPTER NOTES & TEXTBOOK PDFs */}
              {chapterSection === 'notes' && (() => {
                const hasEnglishOfficialBookLink =
                  subjectId === 'english' &&
                  openedChapter.chapter_number >= 1 &&
                  openedChapter.chapter_number <= 28;
                const chapterDocs = chapterHubData.pdfs.filter(
                  (p) =>
                    p.content_type !== 'pyq' &&
                    p.content_type !== 'board_paper' &&
                    !(hasEnglishOfficialBookLink && p.content_type === 'book')
                );
                const effectiveChapterNotePdf = pickNotePdfFilename(chapterStudyNote?.pdf_filename, lang);
                const hasStudyNotePdf = Boolean(effectiveChapterNotePdf && !chapterStudyNote?.locked);
                const hasAnyItems =
                  chapterHubData.notes.length > 0 || chapterDocs.length > 0 || hasStudyNotePdf;

                return (
                  <div className="space-y-4">
                    {(chapterDocs.length > 0 || hasStudyNotePdf) && (
                      <div className="space-y-3 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 sm:p-5">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-[#F6DC8C]">
                          <BookOpen className="h-4 w-4 text-[#E8BE59]" />
                          <span>
                            {t(
                              lang,
                              'अध्याय पुस्तक एवं PDF नोट्स (ऑनलाइन पढ़ें)',
                              'Chapter Textbook & PDF Notes (Read Online)'
                            )}
                          </span>
                        </h3>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {hasStudyNotePdf && chapterStudyNote && effectiveChapterNotePdf && (
                            <div className="flex flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                              <div>
                                <span className="text-[11px] font-semibold text-emerald-300">
                                  {t(lang, 'अध्याय स्टडी नोट्स PDF', 'Chapter Study Notes PDF')}
                                </span>
                                <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">
                                  {pickNoteTitleForLang(
                                    chapterStudyNote.title,
                                    chapterStudyNote.chapter_number,
                                    chapterStudyNote.chapter,
                                    chapterStudyNote.chapter_title_en,
                                    noteOtherMode
                                  )}
                                </h4>
                              </div>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: effectiveChapterNotePdf,
                                      title: pickNoteTitleForLang(
                                        chapterStudyNote.title,
                                        chapterStudyNote.chapter_number,
                                        chapterStudyNote.chapter,
                                        chapterStudyNote.chapter_title_en,
                                        noteOtherMode
                                      ),
                                    })
                                  }
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Eye className="h-4 w-4" />
                                  <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {chapterDocs.map((pdf) => {
                            const pickedDoc = pickPdfForLang(pdf, lang);
                            const isLocked = Boolean(pdf.locked);
                            return (
                              <div
                                key={`hubpdf-${pdf.id}`}
                                className="flex flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                              >
                                <div>
                                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                    <span className="font-semibold uppercase text-[#E8BE59]">
                                      {pdf.content_type.replace('_', ' ')}
                                    </span>
                                    <span className="text-[#6E7790]">·</span>
                                    <span className="font-mono-tabular text-[#959BB0]">
                                      {formatFileSize(pdf.file_size_bytes)}
                                    </span>
                                  </div>
                                  <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">{pickedDoc.title}</h4>
                                  {pdf.description && (
                                    <p className="mt-1 text-xs text-[#C7C4B8]">{pdf.description}</p>
                                  )}
                                </div>
                                <div className="mt-3 flex flex-wrap gap-2">
                                  {isLocked ? (
                                    <button
                                      type="button"
                                      onClick={handleLockedPremiumClick}
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124]"
                                    >
                                      <Lock className="h-3.5 w-3.5" />
                                      <span>
                                        {!user
                                          ? t(lang, 'लॉगिन करें', 'Login')
                                          : t(lang, '₹49 अनलॉक', 'Unlock ₹49')}
                                      </span>
                                    </button>
                                  ) : (() => {
                                    const rawDocUrl = pdf.bookPdfUrl || pdf.storage_url || pickedDoc.externalUrl || null;
                                    const directDocUrl =
                                      (rawDocUrl && (rawDocUrl.startsWith('/api/') || rawDocUrl.startsWith('/assets/'))
                                        ? rawDocUrl
                                        : rawDocUrl && !isBlankNcertPortalUrl(rawDocUrl)
                                          ? getSafeFirebaseStoragePdfUrl(rawDocUrl)
                                          : null) ||
                                      (pickedDoc.filename && pickedDoc.filename !== 'LOCKED_PREMIUM'
                                        ? buildPdfUrl(pickedDoc.filename, 'view')
                                        : null);
                                    return directDocUrl ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const docTitle = t(contentLang, pdf.title, pdf.title_en || pdf.title);
                                          const safeUrl = resolveSafeBookPdfUrl(directDocUrl);
                                          if (safeUrl) {
                                            setPdfModal({
                                              filename:
                                                pickedDoc.filename && pickedDoc.filename !== 'LOCKED_PREMIUM'
                                                  ? pickedDoc.filename
                                                  : '',
                                              externalUrl: safeUrl,
                                              title: docTitle,
                                            });
                                          } else {
                                            notifyBookComingSoonAndOpenNotes(
                                              () => setChapterSection('notes'),
                                              docTitle,
                                            );
                                          }
                                        }}
                                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                      >
                                        <BookOpen className="h-4 w-4" />
                                        <span>
                                          {pdf.content_type === 'book'
                                            ? t(lang, 'Pustak Kholo', 'Open Book')
                                            : t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}
                                        </span>
                                      </button>
                                    ) : (
                                      <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2 text-xs font-semibold text-amber-200">
                                        {t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                      </span>
                                    );
                                  })()}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {!hasAnyItems ? (
                      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                        {t(lang, 'इस अध्याय के नोट्स अभी उपलब्ध नहीं हैं।', 'No notes available for this chapter yet.')}
                      </div>
                    ) : (
                      chapterHubData.notes.map((note) => (
                        <article
                          key={note.id}
                          className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                            <div className="flex flex-wrap items-center gap-2">
                              {renderContentLabel(note.content_label)}
                              <span aria-hidden="true">·</span>
                              <span className={note.is_premium ? 'font-semibold text-[#E8BE59]' : 'text-[#C7C4B8]'}>
                                {note.is_premium ? t(lang, 'प्रीमियम नोट्स', 'Premium Notes') : t(lang, 'निःशुल्क नोट्स', 'Free Notes')}
                              </span>
                            </div>
                            <span>{t(lang, `स्रोत: ${note.verified_by}`, `Source: ${note.verified_by}`)}</span>
                          </div>
                          <h3 className="mt-2 text-lg font-bold text-[#F4F1E8]">
                            {t(contentLang, note.title_hi, note.title_en)}
                          </h3>
                          <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                            {t(contentLang, note.content_hi, note.content_en)}
                          </div>
                          {note.locked ? (
                            <div className="mt-4">
                              <button
                                type="button"
                                onClick={handleLockedPremiumClick}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124]"
                              >
                                <Crown className="h-3.5 w-3.5" />
                                <span>
                                  {!user
                                    ? t(lang, 'लॉगिन / साइनअप करें', 'Login / Sign Up')
                                    : t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}
                                </span>
                              </button>
                            </div>
                          ) : note.pdf_filename ? (
                            <div className="mt-5 flex flex-wrap gap-2 border-t border-[#1E3766] pt-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: note.pdf_filename!,
                                    title: t(contentLang, note.title_hi, note.title_en),
                                  })
                                }
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <Eye className="h-4 w-4" />
                                <span>{t(lang, 'ऑनलाइन पढ़ें (PDF)', 'Read Online (PDF)')}</span>
                              </button>
                            </div>
                          ) : null}
                        </article>
                      ))
                    )}
                  </div>
                );
              })()}

              {/* SECTION A2: IMPORTANT DEFINITIONS & QUICK SUMMARY */}
              {chapterSection === 'definitions' && (
                <div className="space-y-4">
                  {loadingExtras ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                      {t(lang, 'महत्वपूर्ण परिभाषाएँ लोड हो रही हैं...', 'Loading important definitions...')}
                    </div>
                  ) : !chapterStudyNote ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                      {t(lang, 'इस अध्याय की परिभाषाएँ अभी उपलब्ध नहीं हैं।', 'Definitions are not available for this chapter yet.')}
                    </div>
                  ) : (
                    <>
                      <article className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                          <span className="font-semibold text-[#E8BE59]">
                            {subjectId === 'hindi'
                              ? 'महत्वपूर्ण परिभाषाएँ एवं मुख्य बिंदु'
                              : t(lang, 'महत्वपूर्ण परिभाषाएँ एवं सूत्र', 'Important Definitions & Key Terms')}
                          </span>
                          <span>{chapterStudyNote.source}</span>
                        </div>
                        <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#E6E2D6]">
                          {extractNoteSectionForLang(
                            chapterStudyNote.definitions,
                            noteDefsMode,
                            subjectId === 'hindi' ? '' : chapterStudyNote.englishExplanation
                          ) || chapterStudyNote.definitions}
                        </div>
                      </article>
                      {chapterStudyNote.summary && (
                        <article className="rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 sm:p-6">
                          <h3 className="text-sm font-bold text-[#E8BE59]">
                            {subjectId === 'hindi'
                              ? 'त्वरित रिवीजन सारांश'
                              : t(lang, 'त्वरित रिवीजन सारांश', 'Quick Revision Summary')}
                          </h3>
                          <div className="mt-2 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                            {extractNoteSectionForLang(
                              chapterStudyNote.summary,
                              noteSummaryMode,
                              subjectId === 'hindi' ? '' : chapterStudyNote.englishExplanation
                            ) || chapterStudyNote.summary}
                          </div>
                        </article>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* SECTIONS B, C, D, E: SHORT 2M, MEDIUM 3M, LONG 5M, IMPORTANT BOARD QUESTIONS */}
              {(chapterSection === 'short2m' ||
                chapterSection === 'medium3m' ||
                chapterSection === 'long5m' ||
                chapterSection === 'important') && (
                <div className="space-y-4">
                  {(() => {
                    const list =
                      chapterSection === 'short2m'
                        ? chapterHubData.short2mQa
                        : chapterSection === 'medium3m'
                          ? chapterHubData.medium3mQa
                          : chapterSection === 'long5m'
                            ? chapterHubData.long5mQa
                            : chapterHubData.importantQa;
                    if (list.length === 0) {
                      return (
                        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                          {t(lang, 'इस श्रेणी में अभी प्रश्न उपलब्ध नहीं हैं।', 'No questions available in this section yet.')}
                        </div>
                      );
                    }
                    return list.map((qa, idx) => {
                      const expanded = Boolean(expandedAnswerIds[qa.id]);
                      const isBookmarked = Boolean(qa.bookmarked);
                      return (
                        <div key={qa.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-tabular font-semibold text-[#E8BE59]">Q{idx + 1}</span>
                              <span aria-hidden="true">·</span>
                              {renderContentLabel(qa.content_label, qa.exam_year)}
                              <span aria-hidden="true">·</span>
                              <span>{qa.is_premium ? t(lang, 'प्रीमियम', 'Premium') : t(lang, 'निःशुल्क', 'Free')}</span>
                            </div>
                            {(!user || user.role !== 'admin') && (
                              <button
                                type="button"
                                disabled={savingMaterialBookmarkId === qa.id}
                                onClick={() => void handleToggleMaterialBookmark(qa)}
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                                  isBookmarked
                                    ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                                }`}
                              >
                                {isBookmarked ? <BookmarkCheck className="h-3.5 w-3.5 text-[#E8BE59]" /> : <Bookmark className="h-3.5 w-3.5" />}
                                <span>{isBookmarked ? t(lang, 'बुकमार्क', 'Saved') : t(lang, 'बुकमार्क करें', 'Bookmark')}</span>
                              </button>
                            )}
                          </div>
                          <h3 className="mt-2 text-base font-bold text-[#F4F1E8]">
                            {t(contentLang, qa.title_hi, qa.title_en)}
                          </h3>
                          {qa.content_hi && (
                            <p className="mt-1 text-sm text-[#C7C4B8]">{t(contentLang, qa.content_hi, qa.content_en)}</p>
                          )}
                          <div className="mt-4">
                            {qa.locked ? (
                              <button
                                type="button"
                                onClick={handleLockedPremiumClick}
                                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>
                                  {!user
                                    ? t(lang, 'उत्तर देखने के लिए लॉगिन करें', 'Login to View Answer')
                                    : t(lang, '₹49 प्रीमियम से अनलॉक करें', 'Unlock with ₹49 Premium')}
                                </span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedAnswerIds((prev) => ({ ...prev, [qa.id]: !prev[qa.id] }))
                                  }
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                                >
                                  {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                  <span>{t(lang, expanded ? 'उत्तर छिपाएँ' : 'सत्यापित उत्तर देखें', expanded ? 'Hide Answer' : 'View Verified Answer')}</span>
                                </button>
                                {expanded && (
                                  <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-sm leading-7 text-[#E6E2D6] whitespace-pre-line">
                                    {t(contentLang, qa.answer_hi, qa.answer_en)}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* SECTION E: CHAPTER MCQ QUESTIONS */}
              {chapterSection === 'mcq' && (
                <div className="space-y-4">
                  {chapterHubData.mcqs.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                      {t(lang, 'इस अध्याय के लिए अभी MCQ उपलब्ध नहीं हैं।', 'No MCQs available for this chapter yet.')}
                    </div>
                  ) : (
                    chapterHubData.mcqs.map((q, idx) => {
                      const selected = mcqSelections[q.id];
                      const isRevealed = Boolean(revealedMcqIds[q.id]);
                      const showAnswer = Boolean(selected || isRevealed);
                      const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
                        { key: 'A', text: t(contentLang, q.option_a_hi, q.option_a_en) },
                        { key: 'B', text: t(contentLang, q.option_b_hi, q.option_b_en) },
                        { key: 'C', text: t(contentLang, q.option_c_hi, q.option_c_en) },
                        { key: 'D', text: t(contentLang, q.option_d_hi, q.option_d_en) },
                      ];
                      const correctOptText = options.find((o) => o.key === q.correct_option)?.text || '';
                      return (
                        <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                            <span className="font-mono-tabular text-[#E8BE59]">MCQ {idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            {renderContentLabel(q.content_label)}
                          </div>
                          <h3 className="mt-2 text-base font-semibold text-[#F4F1E8]">
                            {t(contentLang, q.question_hi, q.question_en)}
                          </h3>
                          {q.locked ? (
                            <div className="mt-4">
                              <button
                                type="button"
                                onClick={handleLockedPremiumClick}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>
                                  {!user
                                    ? t(lang, 'लॉगिन / साइनअप करें', 'Login / Sign Up')
                                    : t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                {options.map((opt) => {
                                  const isSelected = selected === opt.key;
                                  const isCorrect = q.correct_option === opt.key;
                                  let style =
                                    'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/60';
                                  if (showAnswer) {
                                    if (isCorrect) {
                                      style = 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200';
                                    } else if (isSelected && !isCorrect) {
                                      style = 'border-rose-500/70 bg-rose-950/50 text-rose-200';
                                    }
                                  }
                                  return (
                                    <button
                                      key={opt.key}
                                      type="button"
                                      onClick={() => setMcqSelections((prev) => ({ ...prev, [q.id]: opt.key }))}
                                      className={`flex min-h-[46px] items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${style}`}
                                    >
                                      <span>
                                        <strong className="mr-2 font-mono-tabular text-[#E8BE59]">{opt.key}.</strong>
                                        {opt.text}
                                      </span>
                                      {showAnswer && isCorrect && (
                                        <span className="text-xs font-semibold text-emerald-300 shrink-0">
                                          {t(lang, 'सही', 'Correct')}
                                        </span>
                                      )}
                                      {selected && isSelected && !isCorrect && (
                                        <span className="text-xs font-semibold text-rose-300 shrink-0">
                                          {t(lang, 'गलत', 'Wrong')}
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="mt-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (showAnswer) {
                                      setRevealedMcqIds((prev) => ({ ...prev, [q.id]: false }));
                                      setMcqSelections((prev) => {
                                        const next = { ...prev };
                                        delete next[q.id];
                                        return next;
                                      });
                                    } else {
                                      setRevealedMcqIds((prev) => ({ ...prev, [q.id]: true }));
                                    }
                                  }}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                                >
                                  {showAnswer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                                  <span>
                                    {t(
                                      lang,
                                      showAnswer ? 'उत्तर छिपाएँ' : 'सत्यापित उत्तर देखें',
                                      showAnswer ? 'Hide Answer' : 'View Verified Answer'
                                    )}
                                  </span>
                                </button>
                              </div>
                              {showAnswer && (
                                <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                                  <strong className="text-[#E8BE59]">
                                    {t(
                                      lang,
                                      `सही उत्तर: विकल्प ${q.correct_option}${correctOptText ? ` (${correctOptText})` : ''} — `,
                                      `Correct Option: ${q.correct_option}${correctOptText ? ` (${correctOptText})` : ''} — `
                                    )}
                                  </strong>
                                  {t(contentLang, q.explanation_hi || '', q.explanation_en || '')}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* SECTION F: CHAPTER PRACTICE TEST LAUNCHER */}
              {chapterSection === 'test' && (
                <div className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-6 sm:p-8">
                  <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#E8BE59]">
                        {t(lang, 'अध्यायवार OMR प्रैक्टिस टेस्ट', 'Chapter-Wise OMR Practice Test')}
                      </p>
                      <h3 className="text-xl font-bold text-[#F4F1E8]">
                        {t(contentLang, openedChapter.title_hi, openedChapter.title_en)}
                      </h3>
                      <p className="text-sm text-[#C7C4B8]">
                        {t(
                          lang,
                          `इस अध्याय के ${chapterHubData.mcqs.length} अभ्यास MCQ प्रश्नों पर आधारित समयबद्ध ऑनलाइन टेस्ट दें और तुरंत स्कोर व विश्लेषण प्राप्त करें।`,
                          `Take a timed online test covering ${chapterHubData.mcqs.length} practice MCQ questions from this chapter with instant score & solution review.`
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunchChapterTest(subjectId, openedChapter.id)}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
                    >
                      <ClipboardCheck className="h-4 w-4" />
                      <span>{t(lang, 'अध्याय टेस्ट शुरू करें', 'Start Chapter Test')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* SECTION G: 5-YEAR PYQ (2022–2026) WITH ADMIN-ONLY INLINE ADD / DELETE */}
              {chapterSection === 'pyq' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 text-xs leading-5 text-[#C7C4B8]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                    <span>
                      {t(
                        lang,
                        'PYQ Paper (2022–2026): सभी 5 वर्षों के बोर्ड प्रश्न, फोटो और PDF नीचे वर्षवार दिए गए हैं।',
                        'PYQ Paper (2022–2026): Board questions, photos, and PDFs are grouped year-wise below.'
                      )}
                    </span>
                  </div>

                  {loadingExtras ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                      {t(lang, 'PYQ लोड हो रहे हैं...', 'Loading PYQs...')}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {[2026, 2025, 2024, 2023, 2022].map((yr) => {
                        const yearPyqs = chapterVerifiedPyqs.filter((q) => Number(q.year) === yr);
                        return (
                          <section
                            key={yr}
                            className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-2.5">
                              <h3 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                                {`PYQ Paper ${yr}`}
                              </h3>
                              <span className="rounded-md bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
                                {`${yearPyqs.length} ${t(lang, 'प्रश्न', 'Qs')}`}
                              </span>
                            </div>

                            {yearPyqs.length === 0 ? (
                              <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] px-4 py-5 text-center">
                                <p className="text-xs font-bold text-[#F6DC8C]">
                                  {t(lang, 'इस वर्ष का PYQ जल्द जोड़ा जाएगा', 'PYQs for this year coming soon')}
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-3">
                                {yearPyqs.map((pyq, idx) => (
                                  <article key={pyq.id} className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                                      <span className="font-mono-tabular font-bold text-[#E8BE59]">PYQ {idx + 1}</span>
                                      <span aria-hidden="true">·</span>
                                      <span className="rounded-md bg-emerald-950/60 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-300">
                                        {`UP Board ${pyq.year}`}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono-tabular">{pyq.marks} {t(lang, 'अंक', 'Marks')}</span>
                                      {pyq.source && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>{pyq.source}</span>
                                        </>
                                      )}
                                    </div>
                                    <p className="mt-2.5 text-sm font-semibold text-[#F4F1E8] whitespace-pre-line">
                                      {contentLang === 'en' && pyq.questionEn ? pyq.questionEn : pyq.question}
                                    </p>
                                    {pyq.locked ? (
                                      <div className="mt-3">
                                        <button
                                          type="button"
                                          onClick={handleLockedPremiumClick}
                                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124]"
                                        >
                                          <Lock className="h-3.5 w-3.5" />
                                          <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}</span>
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="mt-3 space-y-3">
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
                                              <Eye className="h-3.5 w-3.5" />
                                              <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                                            </a>
                                          </div>
                                        )}
                                        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
                                          <p className="font-semibold text-[#E8BE59]">
                                            {t(lang, 'सत्यापित उत्तर:', 'Verified Answer:')} {contentLang === 'en' && pyq.answerEn ? pyq.answerEn : pyq.correctAnswer}
                                          </p>
                                          {(contentLang === 'en' ? (pyq.explanationEn || pyq.explanation) : pyq.explanation) && (
                                            <p className="mt-1.5 text-[#C7C4B8]">{contentLang === 'en' && pyq.explanationEn ? pyq.explanationEn : pyq.explanation}</p>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </article>
                                ))}
                              </div>
                            )}

                            {/* Admin-Only Inline + ADD PYQ & DELETE PYQ Buttons Inside Year Box */}
                            {isOwnerAdmin && (
                              <AdminInlinePyqYearControls
                                isAdmin={isOwnerAdmin}
                                classLevel="10"
                                subjectId={subjectId}
                                chapterId={openedChapter.id}
                                year={yr}
                                items={yearPyqs.map((q) => ({
                                  id: q.id,
                                  label: q.question,
                                  hasPhoto: Boolean(q.photo_url),
                                  hasPdf: Boolean((q.pdf_filename && q.pdf_filename !== 'LOCKED_PREMIUM') || q.storage_url),
                                }))}
                                onChanged={() => setExtrasRefreshTick((n) => n + 1)}
                              />
                            )}
                          </section>
                        );
                      })}

                      {/* Preserve any older verified PYQs (2015–2021) without hiding or altering them */}
                      {(() => {
                        const olderPyqs = chapterVerifiedPyqs.filter((q) => Number(q.year) < 2022 || Number(q.year) > 2026);
                        if (olderPyqs.length === 0) return null;
                        return (
                          <div className="space-y-3 pt-2">
                            <h3 className="text-sm font-bold text-[#E8BE59]">
                              {t(lang, 'अन्य वर्षों के PYQ (2015–2021)', 'Older Years PYQs (2015–2021)')}
                            </h3>
                            {olderPyqs.map((pyq, idx) => (
                              <article key={pyq.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                                  <span className="font-mono-tabular font-bold text-[#E8BE59]">PYQ {idx + 1}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="rounded-md bg-emerald-950/60 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-300">
                                    {`UP Board ${pyq.year}`}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular">{pyq.marks} {t(lang, 'अंक', 'Marks')}</span>
                                </div>
                                <p className="mt-2.5 text-sm font-semibold text-[#F4F1E8] whitespace-pre-line">
                                  {contentLang === 'en' && pyq.questionEn ? pyq.questionEn : pyq.question}
                                </p>
                                {pyq.locked ? (
                                  <div className="mt-3">
                                    <button
                                      type="button"
                                      onClick={handleLockedPremiumClick}
                                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124]"
                                    >
                                      <Lock className="h-3.5 w-3.5" />
                                      <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}</span>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
                                    <p className="font-semibold text-[#E8BE59]">
                                      {t(lang, 'सत्यापित उत्तर:', 'Verified Answer:')} {contentLang === 'en' && pyq.answerEn ? pyq.answerEn : pyq.correctAnswer}
                                    </p>
                                    {(contentLang === 'en' ? (pyq.explanationEn || pyq.explanation) : pyq.explanation) && (
                                      <p className="mt-1.5 text-[#C7C4B8]">{contentLang === 'en' && pyq.explanationEn ? pyq.explanationEn : pyq.explanation}</p>
                                    )}
                                  </div>
                                )}
                              </article>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* ALL CLICKABLE CHAPTERS LIST */
            <div className="space-y-6">
              {groupedChapters.length === 0 ? (
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                  {t(lang, 'इस खोज से मेल खाने वाला कोई अध्याय नहीं मिला।', 'No chapters matched your filter.')}
                </div>
              ) : (
                groupedChapters.map((group) => (
                  <div key={group.unit} className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-[#E8BE59] sm:text-lg">{group.unit}</h2>
                      <span className="font-mono-tabular text-xs text-[#959BB0]">
                        {t(lang, `${group.items.length} अध्याय`, `${group.items.length} chapters`)}
                      </span>
                    </div>
                    <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                      {group.items.map((ch) => {
                        const prog = progressMap.get(ch.id);
                        const notesDone = prog?.completed_notes === 1;
                        const chUploadedPdf =
                          cmsPdfs.find(
                            (p) =>
                              (p.chapter_id === ch.id ||
                                (p.subject === ch.subject_id &&
                                  Number(p.chapter_number || 0) === ch.chapter_number)) &&
                              p.content_type === 'book' &&
                              p.is_admin_uploaded !== false
                          ) || null;
                        const chOfficialSpec = getOfficialChapterPdfSpec(subjectId, ch.chapter_number);
                        const chOfficialCode = chOfficialSpec?.chapter.ncertCode || null;
                        const chOfficialDirectUrl =
                          chOfficialSpec?.chapter.available &&
                          isAuthorizedOfficialUrl(chOfficialSpec.chapter.pdfUrl) &&
                          !isBlankNcertPortalUrl(chOfficialSpec.chapter.pdfUrl)
                            ? lang === 'en'
                              ? toNcertEnglishUrl(chOfficialSpec.chapter.pdfUrl) || chOfficialSpec.chapter.pdfUrl || null
                              : chOfficialSpec.chapter.pdfUrl || null
                            : null;
                        const chDirectAdminUrl = (() => {
                          if (!chUploadedPdf) return null;
                          const picked = pickPdfForLang(chUploadedPdf, lang);
                          const raw = chUploadedPdf.bookPdfUrl || chUploadedPdf.storage_url || picked.externalUrl || null;
                          if (raw && (raw.startsWith('/api/') || raw.startsWith('/assets/'))) return raw;
                          if (raw && !isBlankNcertPortalUrl(raw)) {
                            const safeExt = getSafeFirebaseStoragePdfUrl(raw);
                            if (safeExt) return safeExt;
                          }
                          const cleanFn = picked.filename && picked.filename !== 'LOCKED_PREMIUM' ? picked.filename : '';
                          return cleanFn ? buildPdfUrl(cleanFn, 'view') : null;
                        })();
                        const chDirectBookUrl = resolveSafeBookPdfUrl(
                          chDirectAdminUrl || chOfficialDirectUrl,
                        );
                        return (
                          <div
                            key={ch.id}
                            className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#102242]/60 sm:p-5"
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                              {/* Clickable Chapter Main Area */}
                              <button
                                type="button"
                                onClick={() => openChapterHub(ch.id, 'notes')}
                                className="group flex-1 space-y-1.5 text-left focus-visible:outline-none"
                              >
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#959BB0]">
                                  <span className="font-mono-tabular font-semibold text-[#E8BE59]">
                                    {t(lang, `अध्याय ${ch.chapter_number}`, `Chapter ${ch.chapter_number}`)}
                                  </span>
                                  {chOfficialCode && (
                                    <span className="rounded bg-[#14284C] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#F6DC8C]">
                                      {chOfficialCode}
                                    </span>
                                  )}
                                  {ch.marks_weightage && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{ch.marks_weightage}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-tabular">
                                    {ch.notes_count || 0} {t(lang, 'नोट्स', 'Notes')} · {ch.qa_count || 0} Q&A ·{' '}
                                    {ch.mcq_count || 0} MCQ
                                  </span>
                                  {chDirectBookUrl ? (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                                        <CheckCircle2 className="h-3 w-3" />
                                        <span>{t(lang, 'PDF उपलब्ध', 'PDF Available')}</span>
                                      </span>
                                    </>
                                  ) : isOwnerAdmin ? (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                                        <Upload className="h-3 w-3 shrink-0" />
                                        <span>PDF Upload Karo</span>
                                      </span>
                                    </>
                                  ) : subjectId === 'hindi' ? (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-emerald-300">
                                        {t(lang, 'Notes Uplabdh', 'Notes Ready')}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-amber-300">
                                        {t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                      </span>
                                    </>
                                  )}
                                  {notesDone && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-semibold text-emerald-300">
                                        {t(lang, 'पूर्ण', 'Completed')}
                                      </span>
                                    </>
                                  )}
                                  {user?.role !== 'admin' &&
                                    user?.subscription_status !== 'active' &&
                                    (ch.chapter_number > 1 || ch.is_premium === 1) && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                                          <Lock className="h-3 w-3" />
                                          <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                        </span>
                                      </>
                                    )}
                                </div>
                                <h3 className="flex items-center gap-1.5 text-base font-semibold text-[#F4F1E8] transition-colors group-hover:text-[#F6DC8C]">
                                  <span>{t(contentLang, ch.title_hi, ch.title_en)}</span>
                                  <ChevronRight className="h-4 w-4 shrink-0 text-[#E8BE59] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                                </h3>
                                <p className="line-clamp-2 text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
                                  {t(contentLang, ch.syllabus_notes_hi, ch.syllabus_notes_en)}
                                </p>
                              </button>

                              <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openChapterHub(ch.id, 'notes')}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#14284C] px-2.5 py-1.5 text-center text-[11px] font-bold leading-snug text-[#F4F1E8] hover:bg-[#1E3766]"
                                >
                                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                                  <span>{t(lang, 'अध्याय खोलें', 'Open Chapter')}</span>
                                </button>

                                {(() => {
                                  const isChBookLocked =
                                    Boolean(chUploadedPdf?.locked) ||
                                    (user?.role !== 'admin' &&
                                      user?.subscription_status !== 'active' &&
                                      ch.chapter_number !== 1);
                                  if (!chDirectBookUrl && subjectId !== 'hindi') return null;
                                  return isChBookLocked ? (
                                    <button
                                      type="button"
                                      onClick={handleLockedPremiumClick}
                                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-2.5 py-1.5 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <Lock className="h-3.5 w-3.5 shrink-0" />
                                      <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const chTitle = `${ch.chapter_number}. ${t(contentLang, ch.title_hi, ch.title_en)}`;
                                        const safeUrl = resolveSafeBookPdfUrl(chDirectBookUrl);
                                        if (safeUrl) {
                                          setPdfModal({
                                            filename: '',
                                            externalUrl: safeUrl,
                                            title: chTitle,
                                          });
                                        } else {
                                          openChapterHub(ch.id, 'notes');
                                        }
                                      }}
                                      className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#D9A93E] px-2.5 py-1.5 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                      <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                    </button>
                                  );
                                })()}

                                <button
                                  type="button"
                                  onClick={() => onLaunchChapterTest(subjectId, ch.id)}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-1.5 text-center text-[11px] font-bold leading-snug text-[#E8BE59] hover:bg-[#14284C]"
                                >
                                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'टेस्ट', 'Test')}</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={savingChapterId === ch.id}
                                  onClick={() => handleToggleProgress(ch.id, 'notes', notesDone ? 1 : 0)}
                                  className={`col-span-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-center text-[11px] font-bold leading-snug transition-colors sm:col-span-1 ${
                                    notesDone
                                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                                      : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50'
                                  }`}
                                >
                                  {notesDone ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
                                  <span>{t(lang, notesDone ? 'पूर्ण' : 'पूर्ण करें', notesDone ? 'Done' : 'Mark Done')}</span>
                                </button>
                              </div>
                            </div>

                            {isOwnerAdmin && (
                              <AdminInlineChapterPdfControls
                                isAdmin={isOwnerAdmin}
                                classLevel="10"
                                subjectId={subjectId}
                                chapterId={ch.id}
                                chapterNumber={ch.chapter_number}
                                chapterTitle={t(lang, ch.title_hi, ch.title_en)}
                                existingPdf={
                                  chUploadedPdf
                                    ? {
                                        id: chUploadedPdf.id,
                                        title: chUploadedPdf.title,
                                        filename: chUploadedPdf.pdf_filename,
                                        storage_url: chUploadedPdf.storage_url,
                                        source: chUploadedPdf.source,
                                        storage_path: chUploadedPdf.storage_path,
                                        supabase_pdf_id: chUploadedPdf.supabase_pdf_id,
                                      }
                                    : null
                                }
                                onChanged={() => setExtrasRefreshTick((n) => n + 1)}
                                compact
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPLETE TEXTBOOK, CHAPTER BOOK PDFs, NOTES & Q&A LIBRARY */}
      {!loading && !error && activeTab === 'books' && (() => {
        const query = bookSearch.trim().toLowerCase();
        const isRealUploadedBookPdf = (p: CmsPdfItem) =>
          p.content_type === 'book' && p.is_admin_uploaded !== false;
        const hasRealReadableBookPdf = (p: CmsPdfItem): boolean => {
          const picked = pickPdfForLang(p, lang);
          const rawUrl = p.bookPdfUrl || p.storage_url || picked.externalUrl || null;
          const safeUrl = resolveSafeBookPdfUrl(rawUrl);
          const hasFilename = Boolean(picked.filename && picked.filename !== 'LOCKED_PREMIUM');
          if (!safeUrl && !hasFilename) return false;
          // Drop fake 0 KB Complete Book entries (only keep real non-empty PDFs or verified Supabase URLs)
          const isSupabaseUrl = Boolean(safeUrl && safeUrl.includes('supabase.co'));
          if (subjectId === 'hindi' && (p.file_size_bytes || 0) <= 0 && !isSupabaseUrl) {
            return false;
          }
          if (subjectId === 'hindi' && !safeUrl && !hasFilename) {
            return false;
          }
          return true;
        };
        const completeBookPdfs = cmsPdfs.filter(
          (p) =>
            isRealUploadedBookPdf(p) &&
            p.chapter_id === null &&
            (subjectId !== 'hindi' ||
              (hasRealReadableBookPdf(p) &&
                ((p.file_size_bytes || 0) > 0 ||
                  Boolean((p.bookPdfUrl || p.storage_url || '').includes('supabase.co')))))
        );
        const chapterBookPdfSet = new Set<number>();
        for (const p of cmsPdfs) {
          if (isRealUploadedBookPdf(p) && p.chapter_id !== null) {
            chapterBookPdfSet.add(p.chapter_id);
          }
        }
        for (const ch of chapters) {
          if ((ch.pdf_count || 0) > 0 || ((ch as { book_pdf_count?: number }).book_pdf_count || 0) > 0) {
            chapterBookPdfSet.add(ch.id);
            continue;
          }
          const spec = getOfficialChapterPdfSpec(subjectId, ch.chapter_number);
          if (spec?.chapter?.available && spec.chapter.pdfUrl && !isBlankNcertPortalUrl(spec.chapter.pdfUrl)) {
            chapterBookPdfSet.add(ch.id);
          }
        }
        const chapterBookPdfCount = chapterBookPdfSet.size;

        const matchingChapters = chapters.filter((ch) => {
          if (selectedChapterId !== 'all' && ch.id !== selectedChapterId) return false;
          if (!query) return true;
          return (
            ch.title_hi.toLowerCase().includes(query) ||
            ch.title_en.toLowerCase().includes(query) ||
            ch.unit_hi.toLowerCase().includes(query) ||
            ch.unit_en.toLowerCase().includes(query) ||
            String(ch.chapter_number).includes(query)
          );
        });

        const additionalSubjectPdfs = filteredCmsPdfs.filter((p) => {
          const isBookOrPaper = p.content_type === 'pyq' || p.content_type === 'board_paper';
          if (isBookOrPaper) return false;
          // Chapter-specific 'book' PDFs & Complete books are shown prominently above
          if (p.content_type === 'book') return false;
          if (!query) return true;
          return (
            p.title.toLowerCase().includes(query) ||
            (p.chapter || '').toLowerCase().includes(query) ||
            (p.description || '').toLowerCase().includes(query)
          );
        });

        const filteredLegacyBooks = booksAndPdfs.filter((item) => {
          if (!query) return true;
          return (
            item.title_hi.toLowerCase().includes(query) ||
            item.title_en.toLowerCase().includes(query) ||
            (item.chapter_title_hi || '').toLowerCase().includes(query)
          );
        });

        return (
          <div className="space-y-6">
            {/* Subject Textbook Reference + Official Catalogue + Complete Book PDF Card */}
            <div className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-[#E8BE59]">
                      {t(lang, 'आधिकारिक पाठ्यपुस्तक एवं अध्याय लाइब्रेरी', 'Official Textbook & Chapter Library')}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      <div className="flex min-h-[62px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                        <span className="text-[11px] leading-snug text-[#959BB0]">
                          {t(lang, 'सत्यापित अध्याय', 'Total Chapters')}
                        </span>
                        <span className="font-mono-tabular text-base font-extrabold text-[#F4F1E8]">
                          {chapters.length}
                        </span>
                      </div>
                      <div className="flex min-h-[62px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                        <span className="text-[11px] leading-snug text-[#959BB0]">
                          {t(lang, 'अध्याय बुक PDF', 'Book PDFs')}
                        </span>
                        <span className="font-mono-tabular text-base font-extrabold text-emerald-400">
                          {chapterBookPdfCount}/{chapters.length}
                        </span>
                      </div>
                      <div className="col-span-2 flex min-h-[62px] flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 sm:col-span-1">
                        <span className="text-[11px] leading-snug text-[#959BB0]">
                          {t(lang, 'अध्याय नोट्स', 'Chapter Notes')}
                        </span>
                        <span className="font-mono-tabular text-base font-extrabold text-[#E8BE59]">
                          {chapters.filter((c) => (c.notes_count || 0) > 0).length}/{chapters.length}
                        </span>
                      </div>
                    </div>
                  </div>
                  <h2 className="text-xl font-bold text-[#F4F1E8]">
                    {t(lang, subject.book_title_hi, subject.book_title_en)}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
                    {t(
                      lang,
                      'प्रत्येक अध्याय के लिए "Book PDF Kholo" बटन उपलब्ध है। जिन अध्यायों में अलग PDF नहीं है, उनके लिए "Chapter Notes Kholo" सीधे उपलब्ध रहता है।',
                      'Every chapter with a PDF includes an "Open Book PDF" button. Chapters without a PDF still open directly with "Open Chapter Notes".'
                    )}
                  </p>
                </div>

                {/* Chapter & Book Search Input + 10-Yr PYQ Jump */}
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                    <input
                      type="search"
                      value={bookSearch}
                      onChange={(e) => setBookSearch(e.target.value)}
                      placeholder={t(
                        lang,
                        'अध्याय, पुस्तक या PDF खोजें...',
                        'Search chapter, book, or PDF...'
                      )}
                      className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] py-2 pl-10 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('papers')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E] whitespace-nowrap"
                  >
                    <FileArchive className="h-4 w-4 text-[#E8BE59]" />
                    <span>{t(lang, '5 वर्ष PYQ', '5-Yr PYQ')}</span>
                  </button>
                </div>
              </div>

              {/* Official Textbook Catalogue Strip (Interactive with Authorized Links) */}
              <div className="mt-4">
                <OfficialTextbookCatalogSection
                  lang={lang}
                  subjects={subjects}
                  fixedSubjectId={subjectId}
                  compact
                  uploadedPdfs={cmsPdfs}
                  chapters={chapters}
                  isAdmin={isOwnerAdmin}
                  hasPremium={user?.subscription_status === 'active'}
                  onOpenPdf={setPdfModal}
                  onLockedClick={handleLockedPremiumClick}
                />
              </div>

              {/* Complete Subject Book Slot (Supports Multiple Complete Books & Honest Unavailable State) */}
              {(subjectId !== 'hindi' || completeBookPdfs.length > 0 || isOwnerAdmin) && (
              <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-[#F6DC8C]">
                        {t(lang, 'संपूर्ण विषय पुस्तक PDF (Complete Book)', 'Complete Subject Textbook PDF')}
                      </span>
                      {completeBookPdfs.length > 0 ? (
                        <span className="rounded bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          {t(lang, `Complete Book Ready (${completeBookPdfs.length})`, `Complete Book Ready (${completeBookPdfs.length})`)}
                        </span>
                      ) : chapterBookPdfCount > 0 ? (
                        <span className="rounded bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                          {t(lang, `Chapter PDFs Uplabdh (${chapterBookPdfCount})`, `Chapter PDFs Ready (${chapterBookPdfCount})`)}
                        </span>
                      ) : isOwnerAdmin ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAdminUpload?.({
                              subject: subjectId,
                              chapterId: '',
                              contentType: 'book',
                              mode: 'single',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                        >
                          <Upload className="h-3 w-3" />
                          <span>PDF Upload Karo</span>
                        </button>
                      ) : !canAccessPremium && chapters.length > 1 ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                          <Lock className="h-3 w-3" />
                          <span>Premium - 49</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          <AlertCircle className="h-3 w-3" />
                          <span>{t(lang, 'PDF Jaldi Aa Raha Hai', 'PDF Coming Soon')}</span>
                        </span>
                      )}
                    </div>
                    {completeBookPdfs.length === 0 && (
                      <p className="mt-1 text-xs text-[#959BB0]">
                        {chapterBookPdfCount > 0
                          ? t(
                              lang,
                              `नीचे ${chapterBookPdfCount} अध्यायवार PDF पुस्तकें तुरंत पढ़ने के लिए उपलब्ध हैं।`,
                              `${chapterBookPdfCount} chapter PDFs are ready to read directly below.`
                            )
                          : user?.role === 'admin'
                            ? t(
                                lang,
                                'संपूर्ण पुस्तक PDF अपलोड करने के लिए "Upload Complete Book PDF" या नीचे से अध्यायवार PDF अपलोड करें।',
                                'Click "Upload Complete Book PDF" to select a PDF from storage, or manage chapter PDFs below.'
                              )
                            : t(
                                lang,
                                'इस विषय के लिए पुस्तक PDF अभी उपलब्ध नहीं है। अध्याय नोट्स नीचे से खोल सकते हैं।',
                                'Book PDF is not available yet for this subject. Chapter notes remain available below.'
                              )}
                      </p>
                    )}
                  </div>

                  {completeBookPdfs.length === 0 && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href="#chapter-book-matrix"
                        className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold ${
                          chapterBookPdfCount > 0
                            ? 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                            : 'border border-[#D9A93E]/50 bg-[#0B1830] text-[#F6DC8C] hover:bg-[#14284C]'
                        }`}
                      >
                        <BookOpen className={`h-4 w-4 ${chapterBookPdfCount > 0 ? 'text-[#071124]' : 'text-[#E8BE59]'}`} />
                        <span>
                          {chapterBookPdfCount > 0
                            ? t(lang, `Chapter PDF Kholo (${chapterBookPdfCount})`, `Open Chapter PDFs (${chapterBookPdfCount})`)
                            : t(lang, 'अध्याय नोट्स देखें', 'View Chapter Notes')}
                        </span>
                      </a>
                      {user?.role === 'admin' && onOpenAdminUpload && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload({
                                subject: subjectId,
                                chapterId: '',
                                contentType: 'book',
                                mode: 'single',
                              })
                            }
                            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <Upload className="h-4 w-4" />
                            <span>{t(lang, 'संपूर्ण पुस्तक PDF अपलोड', 'Upload Complete Book PDF')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenAdminUpload({
                                subject: subjectId,
                                chapterId: '',
                                contentType: 'book',
                                mode: 'bulk',
                              })
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>{t(lang, 'अनेक PDF अपलोड', 'Multiple PDFs')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {completeBookPdfs.length > 0 && (
                  <div className="space-y-2.5 border-t border-[#1E3766] pt-3">
                    {completeBookPdfs.map((cb) => {
                      const pickedCb = pickPdfForLang(cb, lang);
                      const locked =
                        Boolean(cb.locked) ||
                        (user?.role !== 'admin' && user?.subscription_status !== 'active');
                      return (
                        <div
                          key={`sub-cb-${cb.id}`}
                          className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#F4F1E8]">{pickedCb.title}</p>
                            <p className="text-[11px] text-[#959BB0]">
                              {(cb.file_size_bytes || 0) > 0 ? `${formatFileSize(cb.file_size_bytes)}` : ''}
                              {cb.source && (cb.file_size_bytes || 0) > 0 ? ` · ${cb.source}` : cb.source || ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {locked ? (
                              <button
                                type="button"
                                onClick={handleLockedPremiumClick}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>
                                  {!user
                                    ? t(lang, 'प्रीमियम बुक हेतु लॉगिन करें', 'Login for Complete Book')
                                    : t(lang, '₹49 में अनलॉक करें', 'Unlock ₹49')}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: pickedCb.filename || '',
                                    externalUrl: cb.bookPdfUrl || pickedCb.externalUrl,
                                    title: pickedCb.title,
                                  })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <BookOpen className="h-4 w-4" />
                                <span>{t(lang, 'Complete Book - PDF Kholo', 'Complete Book - Open PDF')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              )}
            </div>

            {/* Complete Chapter-Wise Textbook, Notes & Q&A Matrix */}
            <div id="chapter-book-matrix" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[#F6DC8C]">
                  {t(
                    lang,
                    `अध्यायवार पाठ्यपुस्तक, नोट्स व प्रश्नोत्तर (${matchingChapters.length} अध्याय)`,
                    `Chapter-Wise Textbooks, Notes & Q&A (${matchingChapters.length} Chapters)`
                  )}
                </h3>
                {bookSearch && (
                  <button
                    type="button"
                    onClick={() => setBookSearch('')}
                    className="text-xs font-semibold text-[#E8BE59] hover:underline"
                  >
                    {t(lang, 'खोज साफ़ करें', 'Clear Search')}
                  </button>
                )}
              </div>

              {matchingChapters.length === 0 ? (
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-xs text-[#C7C4B8]">
                  {t(lang, 'आपकी खोज से कोई अध्याय नहीं मिला।', 'No chapters match your search query.')}
                </div>
              ) : (
                <div className="space-y-3">
                  {matchingChapters.map((ch, chIdx) => {
                    const getEnglishBookLabel = (num: number) =>
                      num >= 1 && num <= 19
                        ? 'Book 1 - First Flight (Prose + Poetry)'
                        : num >= 20 && num <= 28
                          ? 'Book 2 - Footprints Without Feet (Supplementary Reader)'
                          : 'Reading, Writing & Grammar';
                    const englishBookHeader =
                      subjectId === 'english' ? getEnglishBookLabel(ch.chapter_number) : null;
                    const prevEnglishBookHeader =
                      subjectId === 'english' && chIdx > 0
                        ? getEnglishBookLabel(matchingChapters[chIdx - 1].chapter_number)
                        : null;
                    const showEnglishBookHeader = Boolean(
                      englishBookHeader && englishBookHeader !== prevEnglishBookHeader
                    );
                    const chBookPdfs = cmsPdfs.filter(
                      (p) =>
                        (p.chapter_id === ch.id ||
                          (p.subject === ch.subject_id &&
                            Number(p.chapter_number || 0) === ch.chapter_number)) &&
                        isRealUploadedBookPdf(p)
                    );
                    const chNotesPdfs = cmsPdfs.filter(
                      (p) => p.chapter_id === ch.id && p.content_type === 'notes'
                    );
                    const legacyBookItem = materials.find(
                      (m) => m.chapter_id === ch.id && m.category === 'book' && Boolean(m.pdf_filename)
                    );
                    const chNotesCount = Math.max(
                      materials.filter(
                        (m) => m.chapter_id === ch.id && (m.category === 'note' || m.category === 'book')
                      ).length,
                      ch.notes_count || 0
                    );
                    const chQaCount = Math.max(
                      materials.filter(
                        (m) =>
                          m.chapter_id === ch.id &&
                          (m.category === 'important_qa' ||
                            m.category === 'very_short_answer' ||
                            m.category === 'short_answer' ||
                            m.category === 'long_answer')
                      ).length,
                      ch.qa_count || 0
                    );

                    const pairedUnitChNum =
                      subjectId === 'english'
                        ? NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS[ch.chapter_number]
                        : undefined;
                    const pairedUnitChapter = pairedUnitChNum
                      ? chapters.find(
                          (item) => item.subject_id === 'english' && item.chapter_number === pairedUnitChNum
                        )
                      : undefined;
                    const pairedUnitPdf = pairedUnitChapter
                      ? cmsPdfs.find((p) => p.chapter_id === pairedUnitChapter.id && p.content_type === 'book') ||
                        null
                      : null;

                    const primaryBookPdf = chBookPdfs[0] || pairedUnitPdf || null;
                    const primaryNotePdf = chNotesPdfs[0] || null;
                    const bookOfficialSpec = getOfficialChapterPdfSpec(subjectId, ch.chapter_number);
                    const bookOfficialCode = bookOfficialSpec?.chapter.ncertCode || null;
                    const bookOfficialDirectUrl =
                      bookOfficialSpec?.chapter.available &&
                      isAuthorizedOfficialUrl(bookOfficialSpec.chapter.pdfUrl) &&
                      !isBlankNcertPortalUrl(bookOfficialSpec.chapter.pdfUrl)
                        ? lang === 'en'
                          ? toNcertEnglishUrl(bookOfficialSpec.chapter.pdfUrl) || bookOfficialSpec.chapter.pdfUrl || null
                          : bookOfficialSpec.chapter.pdfUrl || null
                        : null;
                    const hasAnyBookPdf = Boolean(primaryBookPdf || legacyBookItem || bookOfficialDirectUrl);
                    const isLockedPremiumCh = !canAccessPremium && ch.chapter_number > 1;

                    return (
                      <div key={`book-ch-${ch.id}`} className="space-y-3">
                        {showEnglishBookHeader && englishBookHeader && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9A93E]/40 bg-[#102242] px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <BookOpen className="h-4 w-4 text-[#E8BE59] shrink-0" />
                              <h4 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                                {englishBookHeader}
                              </h4>
                            </div>
                            {ch.chapter_number <= 28 && (
                              <span className="rounded border border-emerald-500/40 bg-emerald-950/70 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                NCERT Official Book
                              </span>
                            )}
                          </div>
                        )}
                      <div
                        className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#959BB0]">
                              <span className="font-mono-tabular font-bold text-[#E8BE59]">
                                {subjectId === 'english' && ch.chapter_number >= 20 && ch.chapter_number <= 28
                                  ? `Footprints Ch ${ch.chapter_number - 19}`
                                  : t(lang, `अध्याय ${ch.chapter_number}`, `Chapter ${ch.chapter_number}`)}
                              </span>
                              {bookOfficialCode && (
                                <span className="rounded bg-[#14284C] px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#F6DC8C]">
                                  {bookOfficialCode}
                                </span>
                              )}
                              <span>·</span>
                              <span>{t(contentLang, ch.unit_hi, ch.unit_en)}</span>
                              {ch.marks_weightage && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#F6DC8C]">{ch.marks_weightage}</span>
                                </>
                              )}
                              <span>·</span>
                              {hasAnyBookPdf ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>
                                    {primaryBookPdf && chBookPdfs.length === 0 && pairedUnitPdf
                                      ? t(lang, `First Flight Unit ${pairedUnitChNum} PDF`, `Included in Unit ${pairedUnitChNum} PDF`)
                                      : primaryBookPdf || legacyBookItem
                                        ? 'Hamari Upload ki hui Book'
                                        : 'NCERT Book'}
                                  </span>
                                </span>
                              ) : isOwnerAdmin ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenAdminUpload?.({
                                      subject: subjectId,
                                      chapterId: ch.id,
                                      contentType: 'book',
                                      mode: 'single',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                                >
                                  <Upload className="h-3 w-3" />
                                  <span>PDF Upload Karo</span>
                                </button>
                              ) : isLockedPremiumCh ? (
                                <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                                  <Lock className="h-3 w-3" />
                                  <span>Premium - 49</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>
                                    {subjectId === 'hindi' || chNotesCount > 0
                                      ? t(lang, 'Notes Uplabdh', 'Notes Ready')
                                      : t(lang, 'Book PDF Jaldi Aa Raha Hai', 'Book PDF Coming Soon')}
                                  </span>
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-[#F4F1E8] sm:text-base">
                              {t(contentLang, ch.title_hi, ch.title_en)}
                            </h4>
                            <p className="text-xs text-[#C7C4B8]">
                              {primaryBookPdf
                                ? pickPdfForLang(primaryBookPdf, contentLang).title
                                : t(contentLang, ch.syllabus_notes_hi, ch.syllabus_notes_en)}
                            </p>
                          </div>

                          {/* Action Buttons: Clean 2-per-row compact grid — zero overlap or cutoff */}
                          <div className="grid w-full grid-cols-2 gap-2 lg:w-[320px] shrink-0">
                            {primaryBookPdf ? (
                              primaryBookPdf.locked || isLockedPremiumCh ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                </button>
                              ) : (() => {
                                const pickedBook = pickPdfForLang(primaryBookPdf, lang);
                                const rawUrl =
                                  primaryBookPdf.bookPdfUrl ||
                                  primaryBookPdf.storage_url ||
                                  pickedBook.externalUrl ||
                                  null;
                                const directUrl = resolveSafeBookPdfUrl(
                                  rawUrl ||
                                    (pickedBook.filename && pickedBook.filename !== 'LOCKED_PREMIUM'
                                      ? buildPdfUrl(pickedBook.filename, 'view')
                                      : null),
                                );
                                return directUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename:
                                          pickedBook.filename && pickedBook.filename !== 'LOCKED_PREMIUM'
                                            ? pickedBook.filename
                                            : '',
                                        externalUrl: directUrl,
                                        title: `${ch.chapter_number}. ${t(contentLang, ch.title_hi, ch.title_en)}`,
                                      })
                                    }
                                    className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      notifyBookComingSoonAndOpenNotes(
                                        () => openChapterHub(ch.id, 'notes'),
                                        `${ch.chapter_number}. ${t(contentLang, ch.title_hi, ch.title_en)}`,
                                      )
                                    }
                                    className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-950/30 px-2.5 py-2 text-center text-[11px] font-semibold text-amber-200 hover:bg-amber-900/40"
                                  >
                                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                  </button>
                                );
                              })()
                            ) : legacyBookItem ? (
                              legacyBookItem.locked ||
                              (user?.role !== 'admin' &&
                                user?.subscription_status !== 'active' &&
                                ch.chapter_number !== 1) ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124]"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: legacyBookItem.pdf_filename || '',
                                      externalUrl: buildPdfUrl(legacyBookItem.pdf_filename!, 'view'),
                                      title: `${ch.chapter_number}. ${t(contentLang, ch.title_hi, ch.title_en)}`,
                                    })
                                  }
                                  className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                </button>
                              )
                            ) : resolveSafeBookPdfUrl(bookOfficialDirectUrl) ? (
                              isLockedPremiumCh ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: '',
                                      externalUrl: resolveSafeBookPdfUrl(bookOfficialDirectUrl),
                                      title: `${ch.chapter_number}. ${t(contentLang, ch.title_hi, ch.title_en)}`,
                                    })
                                  }
                                  className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t(lang, 'Pustak Kholo', 'Open Book')}</span>
                                </button>
                              )
                            ) : (
                              <>
                                {isLockedPremiumCh && (
                                  <button
                                    type="button"
                                    onClick={handleLockedPremiumClick}
                                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <Lock className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t(lang, 'Premium - 49', 'Premium - 49')}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openChapterHub(ch.id, 'notes')}
                                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-emerald-100 hover:bg-emerald-900"
                                >
                                  <FileText className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                                  <span>{t(lang, 'Notes Kholo', 'Open Notes')}</span>
                                </button>
                                {isOwnerAdmin && onOpenAdminUpload && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenAdminUpload({
                                        subject: subjectId,
                                        chapterId: ch.id,
                                        contentType: 'book',
                                        mode: 'single',
                                      })
                                    }
                                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl bg-[#D9A93E] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <Upload className="h-3.5 w-3.5 shrink-0" />
                                    <span>{t(lang, 'PDF अपलोड', 'Upload PDF')}</span>
                                  </button>
                                )}
                              </>
                            )}

                            {primaryNotePdf && !primaryNotePdf.locked && (
                              <button
                                type="button"
                                onClick={() => {
                                  const pickedNotePdf = pickPdfForLang(primaryNotePdf, lang);
                                  setPdfModal({
                                    filename: pickedNotePdf.filename || '',
                                    externalUrl: pickedNotePdf.externalUrl,
                                    title: pickedNotePdf.title,
                                  });
                                }}
                                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-emerald-500/50 bg-emerald-950/60 px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-emerald-100 hover:bg-emerald-900"
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span>{t(lang, 'नोट्स PDF', 'Notes PDF')}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'notes')}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#F4F1E8] hover:border-[#D9A93E]/60"
                            >
                              <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                              <span>{t(lang, `नोट्स (${chNotesCount})`, `Notes (${chNotesCount})`)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'short2m')}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#F4F1E8] hover:border-[#D9A93E]/60"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                              <span>{t(lang, `अभ्यास प्रश्न (${chQaCount})`, `Q&A (${chQaCount})`)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'important')}
                              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-2.5 py-2 text-center text-[11px] font-bold leading-snug text-[#F4F1E8] hover:border-[#D9A93E]/60"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span>{t(lang, 'महत्वपूर्ण प्रश्न', 'Important Qs')}</span>
                            </button>
                          </div>
                        </div>

                        {/* Admin-Only Inline ADD / DELETE Buttons Below Every Chapter Card */}
                        {isOwnerAdmin && (
                          <AdminInlineChapterPdfControls
                            isAdmin={isOwnerAdmin}
                            classLevel="10"
                            subjectId={subjectId}
                            chapterId={ch.id}
                            chapterNumber={ch.chapter_number}
                            chapterTitle={t(lang, ch.title_hi, ch.title_en)}
                            existingPdf={
                              chBookPdfs[0]
                                ? {
                                    id: chBookPdfs[0].id,
                                    title: chBookPdfs[0].title,
                                    filename: chBookPdfs[0].pdf_filename,
                                    storage_url: chBookPdfs[0].storage_url,
                                    source: chBookPdfs[0].source,
                                    storage_path: chBookPdfs[0].storage_path,
                                    supabase_pdf_id: chBookPdfs[0].supabase_pdf_id,
                                  }
                                : null
                            }
                            onChanged={() => setExtrasRefreshTick((n) => n + 1)}
                          />
                        )}

                        {/* If multiple Book PDFs or Note PDFs exist for this chapter, show interactive Read actions */}
                        {(chBookPdfs.length > 1 || chNotesPdfs.length > 1) && (
                          <div className="mt-3 space-y-2 border-t border-[#1E3766] pt-3 text-xs">
                            {chBookPdfs.length > 1 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[#959BB0]">
                                  {t(lang, `अतिरिक्त बुक PDF (${chBookPdfs.length - 1}):`, `Additional Book PDFs (${chBookPdfs.length - 1}):`)}
                                </span>
                                {chBookPdfs.slice(1).map((extraPdf) => {
                                  const pickedExtra = pickPdfForLang(extraPdf, lang);
                                  return (
                                  <div
                                    key={`extra-chbook-${extraPdf.id}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2 py-1"
                                  >
                                    <button
                                      type="button"
                                      disabled={Boolean(extraPdf.locked)}
                                      onClick={() =>
                                        setPdfModal({
                                          filename: pickedExtra.filename || '',
                                          externalUrl: pickedExtra.externalUrl,
                                          title: pickedExtra.title,
                                        })
                                      }
                                      className="text-[11px] font-medium text-[#F6DC8C] hover:underline"
                                    >
                                      {pickedExtra.title}
                                    </button>
                                  </div>
                                  );
                                })}
                              </div>
                            )}
                            {chNotesPdfs.length > 1 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[#959BB0]">
                                  {t(lang, `अतिरिक्त नोट्स PDF (${chNotesPdfs.length - 1}):`, `More Notes PDFs (${chNotesPdfs.length - 1}):`)}
                                </span>
                                {chNotesPdfs.slice(1).map((extraNote) => {
                                  const pickedExtraNote = pickPdfForLang(extraNote, lang);
                                  return (
                                  <button
                                    key={`extra-chnote-${extraNote.id}`}
                                    type="button"
                                    disabled={Boolean(extraNote.locked)}
                                    onClick={() =>
                                      setPdfModal({
                                        filename: pickedExtraNote.filename || '',
                                        externalUrl: pickedExtraNote.externalUrl,
                                        title: pickedExtraNote.title,
                                      })
                                    }
                                    className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:border-emerald-400"
                                  >
                                    {pickedExtraNote.title}
                                  </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Additional Uploaded Subject PDFs (Notes PDFs, Model Papers, Practice Sheets, Syllabus PDFs) */}
            {additionalSubjectPdfs.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#F6DC8C]">
                  {t(
                    lang,
                    `अतिरिक्त विषयवार PDF सामग्री (${additionalSubjectPdfs.length})`,
                    `Additional Subject PDFs (${additionalSubjectPdfs.length})`
                  )}
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {additionalSubjectPdfs.map((pdf) => {
                    const pickedPdf = pickPdfForLang(pdf, lang);
                    const isLocked = Boolean(pdf.locked);
                    const uploadDateLabel = pdf.created_at
                      ? new Date(pdf.created_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '';
                    return (
                      <div
                        key={`cmspdf-${pdf.id}`}
                        className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold uppercase text-[#E8BE59]">{pdf.content_type.replace('_', ' ')}</span>
                            {pdf.exam_year && (
                              <>
                                <span className="text-[#6E7790]">·</span>
                                <span className="font-mono-tabular text-sky-300">{pdf.exam_year}</span>
                              </>
                            )}
                            <span className="text-[#6E7790]">·</span>
                            <span className="font-mono-tabular text-[#959BB0]">{formatFileSize(pdf.file_size_bytes)}</span>
                            {uploadDateLabel && (
                              <>
                                <span className="text-[#6E7790]">·</span>
                                <span className="text-[#959BB0]">{uploadDateLabel}</span>
                              </>
                            )}
                            <span className="text-[#6E7790]">·</span>
                            {pdf.is_premium === 1 ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#F6DC8C]">
                                <Crown className="h-3 w-3 text-[#D9A93E]" />
                                {t(lang, 'प्रीमीयम', 'Premium')}
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-300">{t(lang, 'निःशुल्क PDF', 'Free PDF')}</span>
                            )}
                          </div>
                          <h4 className="mt-2 flex items-center gap-2 text-base font-bold text-[#F4F1E8]">
                            <FileText className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                            <span>{pickedPdf.title}</span>
                          </h4>
                          {(lang === 'en' ? pdf.chapter_title_en || pdf.chapter : pdf.chapter) && (
                            <p className="mt-1 text-xs text-[#959BB0]">
                              {lang === 'en' ? pdf.chapter_title_en || pdf.chapter : pdf.chapter}
                            </p>
                          )}
                          {pdf.description && <p className="mt-2 text-xs leading-relaxed text-[#C7C4B8]">{pdf.description}</p>}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-4">
                          {isLocked ? (
                            <button
                              type="button"
                              onClick={handleLockedPremiumClick}
                              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>
                                {!user
                                  ? t(lang, 'प्रीमीयम PDF हेतु लॉगिन करें', 'Login for Premium PDF')
                                  : t(lang, '₹49 प्रीमीयम अनलॉक करें', 'Unlock ₹49 Premium')}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setPdfModal({
                                  filename: pickedPdf.filename || '',
                                  externalUrl: pickedPdf.externalUrl,
                                  title: pickedPdf.title,
                                })
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              <Eye className="h-4 w-4" />
                              <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Legacy Study Materials Books / PDFs (if any exist) */}
            {filteredLegacyBooks.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#F6DC8C]">
                  {t(lang, `अतिरिक्त अध्ययन पुस्तकें (${filteredLegacyBooks.length})`, `Supplemental Books & Study Items (${filteredLegacyBooks.length})`)}
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {filteredLegacyBooks.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                          {renderContentLabel(item.content_label)}
                          <span aria-hidden="true">·</span>
                          <span>{item.is_premium ? t(lang, 'प्रीमियम सामग्री', 'Premium Content') : t(lang, 'निःशुल्क डेमो', 'Free Demo')}</span>
                          {item.chapter_title_hi && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{t(lang, item.chapter_title_hi, item.chapter_title_en || item.chapter_title_hi)}</span>
                            </>
                          )}
                        </div>
                        <h3 className="mt-2 text-base font-bold text-[#F4F1E8]">
                          {t(lang, item.title_hi, item.title_en)}
                        </h3>
                        {item.content_hi && (
                          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#C7C4B8]">
                            {t(lang, item.content_hi, item.content_en)}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-4">
                        {item.locked ? (
                          <button
                            type="button"
                            onClick={handleLockedPremiumClick}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>
                              {!user
                                ? t(lang, 'प्रीमियम हेतु लॉगिन / साइनअप करें', 'Login / Sign Up to Unlock')
                                : t(lang, '₹49 में अनलॉक करें', 'Unlock for ₹49')}
                            </span>
                          </button>
                        ) : item.pdf_filename ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPdfModal({
                                filename: item.pdf_filename!,
                                title: t(lang, item.title_hi, item.title_en),
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59]"
                          >
                            <Eye className="h-4 w-4" />
                            <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#959BB0]">
                            {t(lang, `सत्यापित: ${item.verified_by}`, `Verified by: ${item.verified_by}`)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 3: CHAPTER-WISE DETAILED NOTES */}
      {!loading && !error && activeTab === 'notes' && (() => {
        const noteCmsPdfs = filteredCmsPdfs.filter((p) => p.content_type === 'notes');
        return (
          <div className="space-y-4">
            {noteCmsPdfs.length > 0 && (
              <div className="space-y-3 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 sm:p-5">
                <h3 className="text-sm font-bold text-[#F6DC8C]">
                  {t(lang, `अध्याय PDF नोट्स (${noteCmsPdfs.length})`, `Uploaded Chapter PDF Notes (${noteCmsPdfs.length})`)}
                </h3>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {noteCmsPdfs.map((pdf) => {
                    const pickedNote = pickPdfForLang(pdf, lang);
                    const isLocked = Boolean(pdf.locked);
                    return (
                      <div
                        key={`notepdf-${pdf.id}`}
                        className="flex flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold text-emerald-300">
                              {t(lang, 'PDF नोट्स', 'PDF Notes')}
                            </span>
                            <span className="text-[#6E7790]">·</span>
                            <span className="font-mono-tabular text-[#959BB0]">{formatFileSize(pdf.file_size_bytes)}</span>
                            {(lang === 'en' ? pdf.chapter_title_en || pdf.chapter : pdf.chapter) && (
                              <>
                                <span className="text-[#6E7790]">·</span>
                                <span className="text-[#C7C4B8]">
                                  {lang === 'en' ? pdf.chapter_title_en || pdf.chapter : pdf.chapter}
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">{pickedNote.title}</h4>
                          {pdf.description && (
                            <p className="mt-1 text-xs text-[#C7C4B8]">{pdf.description}</p>
                          )}
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {isLocked ? (
                            <button
                              type="button"
                              onClick={handleLockedPremiumClick}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124]"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>{!user ? t(lang, 'लॉगिन करें', 'Login') : t(lang, '₹49 अनलॉक', 'Unlock ₹49')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setPdfModal({
                                  filename: pickedNote.filename || '',
                                  externalUrl: pickedNote.externalUrl,
                                  title: pickedNote.title,
                                })
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              <Eye className="h-4 w-4" />
                              <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {notesList.length === 0 && noteCmsPdfs.length === 0 ? (
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'इस अध्याय के विस्तृत नोट्स अभी एडमिन द्वारा जोड़े जाने हैं।',
                  'Detailed notes for this chapter are awaiting verified Admin upload.'
                )}
              </div>
            ) : (
              notesList.map((note) => (
                <article
                  key={note.id}
                  className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                    <div className="flex flex-wrap items-center gap-2">
                      {renderContentLabel(note.content_label)}
                      <span aria-hidden="true">·</span>
                      <span className={note.is_premium ? 'font-semibold text-[#E8BE59]' : 'text-[#C7C4B8]'}>
                        {note.is_premium ? t(lang, 'प्रीमियम नोट्स', 'Premium Notes') : t(lang, 'निःशुल्क नोट्स', 'Free Notes')}
                      </span>
                      {note.chapter_title_hi && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t(contentLang, note.chapter_title_hi, note.chapter_title_en || note.chapter_title_hi)}</span>
                        </>
                      )}
                    </div>
                    <span>{t(lang, `स्रोत: ${note.verified_by}`, `Source: ${note.verified_by}`)}</span>
                  </div>

                  <h3 className="mt-2 text-lg font-bold text-[#F4F1E8]">
                    {t(contentLang, note.title_hi, note.title_en)}
                  </h3>

                  <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                    {t(contentLang, note.content_hi, note.content_en)}
                  </div>

                  {note.locked ? (
                    <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-xl border border-[#D9A93E]/30 bg-[#071124] p-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-2.5 text-sm text-[#F6DC8C]">
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>
                          {!user
                            ? t(
                                lang,
                                'प्रीमियम नोट्स पढ़ने के लिए कृपया छात्र लॉगिन करें या नया खाता बनाएँ।',
                                'Please register or log in as a student to access premium notes & PDFs.'
                              )
                            : t(
                                lang,
                                'संपूर्ण प्रीमियम नोट्स और PDF पढ़ने के लिए ₹49 वार्षिक सदस्यता लें (365 दिन वैधता)।',
                                'Purchase the ₹49 Annual Plan (365 days) to read full premium notes & PDFs.'
                              )}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleLockedPremiumClick}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
                      >
                        <Crown className="h-3.5 w-3.5" />
                        <span>
                          {!user
                            ? t(lang, 'लॉगिन / साइनअप करें', 'Login / Sign Up')
                            : t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}
                        </span>
                      </button>
                    </div>
                  ) : note.pdf_filename ? (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-[#1E3766] pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          setPdfModal({
                            filename: note.pdf_filename!,
                            title: t(lang, note.title_hi, note.title_en),
                          })
                        }
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <Eye className="h-4 w-4" />
                        <span>{t(lang, 'ऑनलाइन पढ़ें (PDF)', 'Read Online (PDF)')}</span>
                      </button>
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>
        );
      })()}

      {/* TAB 4: IMPORTANT / SHORT / LONG Q&A */}
      {!loading && !error && activeTab === 'qa' && (
        <div className="space-y-4">
          {(!user || user.role !== 'admin') && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-2.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, `कुल प्रश्नोत्तर: ${qaList.length}`, `Showing Q&A: ${qaList.length}`)}
              </span>
              <button
                type="button"
                onClick={() => setQaBookmarkedOnly((prev) => !prev)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  qaBookmarkedOnly
                    ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                    : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C] hover:border-[#D9A93E]/60'
                }`}
              >
                {qaBookmarkedOnly ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                <span>{t(lang, 'केवल बुकमार्क प्रश्न', 'Bookmarked Only')}</span>
              </button>
            </div>
          )}

          {qaList.length === 0 ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
              {qaBookmarkedOnly
                ? t(lang, 'इस विषय में अभी कोई बुकमार्क प्रश्न नहीं है।', 'No bookmarked questions in this filter yet.')
                : t(
                    lang,
                    'इस श्रेणी के प्रश्नोत्तर अभी एडमिन द्वारा जोड़े जाने हैं।',
                    'Verified questions & answers in this category will appear once uploaded by Admin.'
                  )}
            </div>
          ) : (
            qaList.map((qa, idx) => {
              const expanded = Boolean(expandedAnswerIds[qa.id]);
              const isBookmarked = Boolean(qa.bookmarked);
              const catLabel =
                qa.category === 'very_short_answer'
                  ? t(lang, 'लघु उत्तरीय (2 अंक)', 'Short Answer (2M)')
                  : qa.category === 'short_answer'
                    ? t(lang, 'मध्यम उत्तरीय (3 अंक)', 'Medium Answer (3M)')
                    : qa.category === 'long_answer'
                      ? t(lang, 'दीर्घ उत्तरीय (5 अंक)', 'Long Answer (5M)')
                      : t(lang, 'महत्वपूर्ण प्रश्न', 'Important Q&A');

              return (
                <div
                  key={qa.id}
                  className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-[#E8BE59]">Q{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      {renderContentLabel(qa.content_label, qa.exam_year)}
                      <span aria-hidden="true">·</span>
                      <span>{catLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{qa.is_premium ? t(lang, 'प्रीमियम', 'Premium') : t(lang, 'निःशुल्क', 'Free')}</span>
                    </div>
                    {(!user || user.role !== 'admin') && (
                      <button
                        type="button"
                        disabled={savingMaterialBookmarkId === qa.id}
                        onClick={() => void handleToggleMaterialBookmark(qa)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                          isBookmarked
                            ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                            : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                        }`}
                      >
                        {isBookmarked ? <BookmarkCheck className="h-3.5 w-3.5 text-[#E8BE59]" /> : <Bookmark className="h-3.5 w-3.5" />}
                        <span>{isBookmarked ? t(lang, 'बुकमार्क', 'Saved') : t(lang, 'बुकमार्क करें', 'Bookmark')}</span>
                      </button>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-bold text-[#F4F1E8]">
                    {t(contentLang, qa.title_hi, qa.title_en)}
                  </h3>
                  {qa.content_hi && (
                    <p className="mt-1 text-sm text-[#C7C4B8]">{t(contentLang, qa.content_hi, qa.content_en)}</p>
                  )}

                  <div className="mt-4">
                    {qa.locked ? (
                      <button
                        type="button"
                        onClick={handleLockedPremiumClick}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {!user
                            ? t(lang, 'उत्तर देखने के लिए लॉगिन / साइनअप करें', 'Login / Sign Up to View Answer')
                            : t(lang, 'उत्तर देखने के लिए प्रीमियम लें (₹49)', 'Unlock Answer with ₹49 Premium')}
                        </span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedAnswerIds((prev) => ({ ...prev, [qa.id]: !prev[qa.id] }))
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                        >
                          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          <span>{t(lang, expanded ? 'उत्तर छिपाएँ' : 'सत्यापित उत्तर देखें', expanded ? 'Hide Answer' : 'View Verified Answer')}</span>
                        </button>

                        {expanded && (
                          <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-sm leading-7 text-[#E6E2D6] whitespace-pre-line">
                            {t(contentLang, qa.answer_hi, qa.answer_en) ||
                              t(lang, 'उत्तर उपलब्ध नहीं है।', 'No answer text provided.')}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 5: MCQ PRACTICE */}
      {!loading && !error && activeTab === 'mcq' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-2xl border border-[#D9A93E]/25 bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'OMR पैटर्न बहुविकल्पीय प्रश्न अभ्यास', 'OMR Pattern MCQ Practice')}
              </h2>
              <p className="mt-1 text-xs text-[#C7C4B8]">
                {t(
                  lang,
                  'किसी भी विकल्प पर क्लिक करें और तुरंत सही उत्तर व व्याख्या देखें, या समयबद्ध प्रैक्टिस टेस्ट दें।',
                  'Tap an option for instant feedback and explanation, or start a timed practice test.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onLaunchChapterTest(subjectId, selectedChapterId === 'all' ? null : selectedChapterId)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-semibold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{t(lang, 'टाइम्ड प्रैक्टिस टेस्ट शुरू करें', 'Start Timed Practice Test')}</span>
            </button>
          </div>

          {filteredMcqs.length === 0 ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
              {t(lang, 'इस अध्याय के लिए अभी MCQ उपलब्ध नहीं हैं।', 'No MCQs uploaded for this chapter yet.')}
            </div>
          ) : (
            filteredMcqs.map((q, idx) => {
              const selected = mcqSelections[q.id];
              const isRevealed = Boolean(revealedMcqIds[q.id]);
              const showAnswer = Boolean(selected || isRevealed);
              const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
                { key: 'A', text: t(contentLang, q.option_a_hi, q.option_a_en) },
                { key: 'B', text: t(contentLang, q.option_b_hi, q.option_b_en) },
                { key: 'C', text: t(contentLang, q.option_c_hi, q.option_c_en) },
                { key: 'D', text: t(contentLang, q.option_d_hi, q.option_d_en) },
              ];
              const correctOptText = options.find((o) => o.key === q.correct_option)?.text || '';

              return (
                <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                    <span className="font-mono-tabular text-[#E8BE59]">MCQ {idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    {renderContentLabel(q.content_label)}
                    {q.chapter_title_hi && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{t(contentLang, q.chapter_title_hi, q.chapter_title_en || q.chapter_title_hi)}</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#F4F1E8]">
                    {t(contentLang, q.question_hi, q.question_en)}
                  </h3>

                  {q.locked ? (
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={handleLockedPremiumClick}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D9A93E] px-4 py-2 text-xs font-semibold text-[#071124]"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {!user
                            ? t(lang, 'लॉगिन / साइनअप करें', 'Login / Sign Up')
                            : t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'This is Premium — unlocks for ₹49')}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {options.map((opt) => {
                          const isSelected = selected === opt.key;
                          const isCorrect = q.correct_option === opt.key;
                          let style =
                            'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/60';
                          if (showAnswer) {
                            if (isCorrect) {
                              style = 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200';
                            } else if (isSelected && !isCorrect) {
                              style = 'border-rose-500/70 bg-rose-950/50 text-rose-200';
                            }
                          }
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => setMcqSelections((prev) => ({ ...prev, [q.id]: opt.key }))}
                              className={`flex min-h-[46px] items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${style}`}
                            >
                              <span>
                                <strong className="mr-2 font-mono-tabular text-[#E8BE59]">{opt.key}.</strong>
                                {opt.text}
                              </span>
                              {showAnswer && isCorrect && (
                                <span className="text-xs font-semibold text-emerald-300 shrink-0">
                                  {t(lang, 'सही', 'Correct')}
                                </span>
                              )}
                              {selected && isSelected && !isCorrect && (
                                <span className="text-xs font-semibold text-rose-300 shrink-0">
                                  {t(lang, 'गलत', 'Wrong')}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            if (showAnswer) {
                              setRevealedMcqIds((prev) => ({ ...prev, [q.id]: false }));
                              setMcqSelections((prev) => {
                                const next = { ...prev };
                                delete next[q.id];
                                return next;
                              });
                            } else {
                              setRevealedMcqIds((prev) => ({ ...prev, [q.id]: true }));
                            }
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                        >
                          {showAnswer ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          <span>
                            {t(
                              lang,
                              showAnswer ? 'उत्तर छिपाएँ' : 'सत्यापित उत्तर देखें',
                              showAnswer ? 'Hide Answer' : 'View Verified Answer'
                            )}
                          </span>
                        </button>
                      </div>

                      {showAnswer && (
                        <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                          <strong className="text-[#E8BE59]">
                            {t(
                              lang,
                              `सही उत्तर: विकल्प ${q.correct_option}${correctOptText ? ` (${correctOptText})` : ''} — `,
                              `Correct Option: ${q.correct_option}${correctOptText ? ` (${correctOptText})` : ''} — `
                            )}
                          </strong>
                          {t(contentLang, q.explanation_hi || '', q.explanation_en || '')}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 6: PREVIOUS YEAR QUESTIONS & PAPERS (2022–2026) */}
      {!loading && !error && activeTab === 'papers' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#D9A93E]/25 bg-[#0B1830] p-5 text-sm text-[#C7C4B8]">
            {t(
              lang,
              'नोट: UP BOARD CLASS 10 TOPPER पर कोई भी काल्पनिक प्रश्न-पत्र नहीं बनाया जाता। केवल एडमिन (MR, RITESH BABU) द्वारा अपलोड किए गए सत्यापित UPMSP बोर्ड प्रश्न-पत्र (2022–2026) एवं हल यहाँ प्रकाशित होते हैं।',
              'Integrity Notice: No fabricated board questions are ever displayed. Only verified UPMSP papers & solutions (2022–2026) uploaded by Admin appear below; missing years display honest placeholders.'
            )}
          </div>

          {/* Verified-Only Repeated Question Comparison Summary */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#F4F1E8]">
                <Repeat className="h-4 w-4 text-[#E8BE59]" />
                <span>
                  {t(
                    lang,
                    'बार-बार पूछे गए सत्यापित प्रश्न (Verified Repeated Questions)',
                    'Verified Repeated Questions (Cross-Year Comparison)'
                  )}
                </span>
              </h2>
              <span className="rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-1 font-mono-tabular text-xs font-bold text-[#E8BE59]">
                {verifiedRepeatedPyqs.length > 0
                  ? t(lang, `${verifiedRepeatedPyqs.length} सत्यापित पुनरावृत्त प्रश्न`, `${verifiedRepeatedPyqs.length} Verified Repeats`)
                  : t(lang, 'तुलना हेतु सत्यापित पेपर लंबित', 'Pending Verified Papers')}
              </span>
            </div>

            {verifiedRepeatedPyqs.length > 0 ? (
              <div className="space-y-2.5">
                {verifiedRepeatedPyqs.slice(0, 8).map((q) => (
                  <div
                    key={`rep-${q.id}`}
                    className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono-tabular font-bold text-amber-300">
                        {t(lang, `${q.repeatCount}× पूछा गया`, `Repeated ${q.repeatCount}×`)}
                      </span>
                      <span className="font-mono-tabular text-[#E8BE59]">
                        {q.repeatedYears.join(', ')}
                      </span>
                      <span className="text-[#959BB0]">·</span>
                      <span className="text-[#C7C4B8]">{q.chapter}</span>
                      <span className="text-[#959BB0]">·</span>
                      <span className="font-mono-tabular text-emerald-300">
                        {q.marks} {t(lang, 'अंक', q.marks === 1 ? 'Mark' : 'Marks')}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#F4F1E8]">{q.question}</p>
                    {q.source && (
                      <p className="text-[11px] text-[#959BB0]">
                        {t(lang, 'सत्यापित स्रोत:', 'Verified Source:')} {q.source}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs leading-6 text-[#959BB0]">
                {t(
                  lang,
                  'पुनरावृत्त प्रश्नों की संख्या केवल कई वर्षों (2022–2026) के सत्यापित बोर्ड प्रश्न-पत्रों की तुलना करने के बाद ही स्वतः दिखाई जाती है। अभी तुलना हेतु पर्याप्त सत्यापित प्रश्न-पत्र अपलोड नहीं हुए हैं।',
                  'Repeated-question counts are shown strictly after comparing verified 2022–2026 board papers across multiple years. Placeholder: no multi-year verified papers have been compared for this subject yet.'
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {pyqArchiveYears.map((year) => {
              const matches = boardPapers.filter((p) => p.exam_year === year);
              const yearPdfs = subjectPaperPdfs.filter((p) => p.exam_year === year);
              const yearQuestions = verifiedSubjectPyqs.filter(
                (q) => q.year === year || q.repeatedYears.includes(year)
              );
              const totalVerifiedForYear = matches.length + yearPdfs.length + yearQuestions.length;
              const yearRepeatedCount = yearQuestions.filter((q) => q.repeatCount >= 2).length;

              return (
                <div
                  key={year}
                  className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular text-lg font-bold text-[#E8BE59]">{year}</span>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {yearRepeatedCount > 0 && (
                          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono-tabular font-semibold text-amber-300">
                            {yearRepeatedCount}↻ {t(lang, 'पुनरावृत्त', 'Repeated')}
                          </span>
                        )}
                        <span className={totalVerifiedForYear > 0 ? 'font-semibold text-emerald-300' : 'text-amber-300'}>
                          {totalVerifiedForYear > 0
                            ? t(lang, `${totalVerifiedForYear} सत्यापित सामग्री`, `${totalVerifiedForYear} Verified Item(s)`)
                            : t(lang, 'PDF Not Available', 'PDF Not Available')}
                        </span>
                      </div>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-[#F4F1E8]">
                      {t(lang, `UP बोर्ड ${subject.name_hi} प्रश्न-पत्र ${year}`, `UP Board ${subject.name_en} Paper ${year}`)}
                    </h3>
                  </div>

                  {totalVerifiedForYear > 0 ? (
                    <div className="mt-4 space-y-3 border-t border-[#1E3766] pt-3">
                      {yearPdfs.map((pdf) => {
                        const isLocked = Boolean(pdf.locked);
                        return (
                          <div
                            key={`pyqpdf-${pdf.id}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-[#F4F1E8]">
                                {pickPdfForLang(pdf, lang).title}
                              </span>
                              <span className="block text-[11px] text-[#959BB0]">
                                {formatFileSize(pdf.file_size_bytes)}
                                {pdf.source ? ` · ${pdf.source}` : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {isLocked ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 py-1 text-xs font-semibold text-[#071124]"
                                >
                                  <Lock className="h-3 w-3" /> {!user ? t(lang, 'लॉगिन', 'Login') : '₹49'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const picked = pickPdfForLang(pdf, lang);
                                    setPdfModal({
                                      filename: picked.filename || '',
                                      externalUrl: picked.externalUrl,
                                      title: picked.title,
                                    });
                                  }}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#14284C] px-2.5 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#1E3766]"
                                >
                                  <Eye className="h-3.5 w-3.5" /> {t(lang, 'देखें', 'View')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {matches.map((paper) => {
                        const openSol = Boolean(expandedAnswerIds[paper.id]);
                        return (
                          <div key={paper.id} className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <span className="block text-xs font-medium text-[#F4F1E8]">
                                  {t(contentLang, paper.title_hi, paper.title_en)}
                                </span>
                                {paper.chapter_title_hi && (
                                  <span className="block text-[11px] text-[#E8BE59]">
                                    {t(contentLang, paper.chapter_title_hi, paper.chapter_title_en || paper.chapter_title_hi)}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {paper.locked ? (
                                  <button
                                    type="button"
                                    onClick={handleLockedPremiumClick}
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 py-1 text-xs font-semibold text-[#071124]"
                                  >
                                    <Lock className="h-3 w-3" />{' '}
                                    {!user ? t(lang, 'लॉगिन करें', 'Login') : '₹49'}
                                  </button>
                                ) : (
                                  <>
                                    {paper.pdf_filename && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPdfModal({
                                            filename: paper.pdf_filename!,
                                            title: t(contentLang, paper.title_hi, paper.title_en),
                                          })
                                        }
                                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#14284C] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#1E3766]"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> {t(lang, 'PDF देखें', 'View PDF')}
                                      </button>
                                    )}
                                    {paper.answer_hi && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedAnswerIds((prev) => ({ ...prev, [paper.id]: !prev[paper.id] }))
                                        }
                                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1 text-xs font-semibold text-[#E8BE59]"
                                      >
                                        {t(lang, openSol ? 'हल छिपाएँ' : 'हल पढ़ें', openSol ? 'Hide' : 'Solution')}
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                            {openSol && !paper.locked && paper.answer_hi && (
                              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
                                {t(contentLang, paper.answer_hi, paper.answer_en)}
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {yearQuestions.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-[#E8BE59]">
                            {t(lang, `सत्यापित PYQ प्रश्न (${yearQuestions.length})`, `Verified PYQ Questions (${yearQuestions.length})`)}
                          </p>
                          {(() => {
                            const hasMedia = (q: PyqQuestionItem) =>
                              Boolean(
                                q.photo_url ||
                                  (q.pdf_filename && q.pdf_filename !== 'LOCKED_PREMIUM') ||
                                  q.storage_url
                              );
                            const ordered = [...yearQuestions].sort(
                              (a, b) => Number(hasMedia(b)) - Number(hasMedia(a)) || b.id - a.id
                            );
                            const mediaCount = ordered.filter(hasMedia).length;
                            const visibleCount = Math.max(4, mediaCount);
                            return ordered.slice(0, visibleCount);
                          })().map((q) => {
                            const ansKey = 900000 + q.id;
                            const openAns = Boolean(expandedAnswerIds[ansKey]);
                            return (
                              <div
                                key={`subpyq-${year}-${q.id}`}
                                className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#959BB0]">
                                  <span className="font-semibold text-emerald-300">
                                    {t(lang, 'सत्यापित PYQ', 'Verified PYQ')}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono-tabular text-[#E8BE59]">
                                    {q.marks} {t(lang, 'अंक', q.marks === 1 ? 'Mark' : 'Marks')}
                                  </span>
                                  {q.repeatCount >= 2 && (
                                    <>
                                      <span>·</span>
                                      <span className="font-mono-tabular font-semibold text-amber-300">
                                        {q.repeatCount}× ({q.repeatedYears.join(', ')})
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="font-medium text-[#F4F1E8]">{q.question}</p>
                                {!q.locked && q.photo_url && (
                                  <div className="overflow-hidden rounded-lg border border-[#1E3766] bg-[#0B1830] p-1.5">
                                    <img
                                      src={q.photo_url}
                                      alt={q.question}
                                      loading="lazy"
                                      className="max-h-72 w-full rounded object-contain"
                                    />
                                  </div>
                                )}
                                {!q.locked && ((q.pdf_filename && q.pdf_filename !== 'LOCKED_PREMIUM') || q.storage_url) && (
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    <a
                                      href={q.storage_url || buildPdfUrl(q.pdf_filename || '', 'view')}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 py-1 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <Eye className="h-3.5 w-3.5" />
                                      <span>{t(lang, 'PDF खोलें', 'Open PDF')}</span>
                                    </a>
                                  </div>
                                )}
                                {!q.locked && q.correctAnswer && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedAnswerIds((prev) => ({ ...prev, [ansKey]: !prev[ansKey] }))
                                    }
                                    className="text-[11px] font-semibold text-[#E8BE59] hover:underline"
                                  >
                                    {t(lang, openAns ? 'उत्तर छिपाएँ' : 'उत्तर व व्याख्या देखें', openAns ? 'Hide Answer' : 'View Answer & Explanation')}
                                  </button>
                                )}
                                {openAns && !q.locked && (
                                  <div className="rounded-lg border border-[#1E3766] bg-[#0B1830] p-2.5 text-[11px] leading-5 text-[#E6E2D6] whitespace-pre-line">
                                    <strong className="text-emerald-300">
                                      {t(lang, 'उत्तर:', 'Answer:')} {q.correctAnswer}
                                    </strong>
                                    {q.explanation && <p className="mt-1 text-[#C7C4B8]">{q.explanation}</p>}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="mt-4 border-t border-[#1E3766] pt-3 text-xs text-amber-300/90">
                      {t(
                        lang,
                        'PDF Not Available: इस वर्ष का सत्यापित UP बोर्ड प्रश्न-पत्र PDF अभी उपलब्ध नहीं है।',
                        'PDF Not Available: Verified UP Board paper PDF for this year is not available yet.'
                      )}
                    </p>
                  )}

                  {/* Admin-Only Inline + ADD PYQ & DELETE PYQ Buttons Inside Year Box */}
                  {isOwnerAdmin && (
                    <AdminInlinePyqYearControls
                      isAdmin={isOwnerAdmin}
                      classLevel="10"
                      subjectId={subjectId}
                      chapterId={null}
                      year={year}
                      items={yearQuestions.map((q) => ({
                        id: q.id,
                        label: q.question,
                        hasPhoto: Boolean(q.photo_url),
                        hasPdf: Boolean((q.pdf_filename && q.pdf_filename !== 'LOCKED_PREMIUM') || q.storage_url),
                      }))}
                      onChanged={() => setExtrasRefreshTick((n) => n + 1)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {pdfModal && (
        <PdfViewerModal
          filename={pdfModal.filename}
          externalUrl={pdfModal.externalUrl}
          title={pdfModal.title}
          lang={lang}
          onClose={() => setPdfModal(null)}
          onOpenNotes={
            openedChapterId
              ? () => {
                  setChapterSection('notes');
                  setActiveTab('syllabus');
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
