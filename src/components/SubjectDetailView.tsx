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
  Download,
  Eye,
  FileArchive,
  FileText,
  Library,
  Lock,
  Printer,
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
  getOfficialBooksForSubject,
  NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS,
} from '../data/textbookCatalog.ts';
import { apiRequest, downloadPdfSecure, t } from '../lib/api.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { auth } from '../firebase.ts';
import {
  isFirebaseStudentReady,
  syncNoteBookmarkToFirestore,
  syncProgressToFirestore,
} from '../lib/firestoreSync.ts';
import { SubjectArtwork } from './SubjectArtwork.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';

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
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [cmsPdfs, setCmsPdfs] = useState<CmsPdfItem[]>([]);
  const [subjectPyqs, setSubjectPyqs] = useState<PyqQuestionItem[]>([]);
  const [mcqs, setMcqs] = useState<McqQuestion[]>([]);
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfModal, setPdfModal] = useState<{ filename: string; title: string; externalUrl?: string | null } | null>(null);
  const [savingChapterId, setSavingChapterId] = useState<number | null>(null);
  const [chapterStudyNote, setChapterStudyNote] = useState<StudyNoteItem | null>(null);
  const [chapterVerifiedPyqs, setChapterVerifiedPyqs] = useState<PyqQuestionItem[]>([]);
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
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      apiRequest<{ chapters: ChapterItem[] }>(`/api/subjects/${subjectId}/chapters`),
      apiRequest<{ materials: StudyMaterial[] }>(`/api/materials?subject=${subjectId}`),
      apiRequest<{ mcqs: McqQuestion[] }>(`/api/mcqs?subject=${subjectId}`),
      apiRequest<{ pdfs: CmsPdfItem[] }>(`/api/pdfs-library?subject=${subjectId}`).catch(() => ({ pdfs: [] })),
      apiRequest<{ questions: PyqQuestionItem[] }>(`/api/pyq?subject=${subjectId}`).catch(() => ({ questions: [] })),
    ])
      .then(([chRes, matRes, mcqRes, pdfRes, pyqRes]) => {
        if (cancelled) return;
        setChapters(chRes.chapters || []);
        setMaterials(matRes.materials || []);
        setMcqs(mcqRes.mcqs || []);
        setCmsPdfs(pdfRes.pdfs || []);
        setSubjectPyqs(pyqRes.questions || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'डेटा लोड करने में समस्या आई।');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [subjectId, user?.subscription_status, user?.role]);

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
      const unitLabel = t(lang, ch.unit_hi, ch.unit_en);
      let group = groups.find((g) => g.unit === unitLabel);
      if (!group) {
        group = { unit: unitLabel, items: [] };
        groups.push(group);
      }
      group.items.push(ch);
    }
    return groups;
  }, [visibleSyllabusChapters, lang]);

  const openedChapterIndex = useMemo(
    () => (openedChapterId === null ? -1 : chapters.findIndex((c) => c.id === openedChapterId)),
    [chapters, openedChapterId]
  );
  const openedChapter = openedChapterIndex >= 0 ? chapters[openedChapterIndex] : null;

  useEffect(() => {
    if (!openedChapter) {
      setChapterStudyNote(null);
      setChapterVerifiedPyqs([]);
      return;
    }
    let cancelled = false;
    setLoadingExtras(true);
    apiRequest<ChapterStudyExtrasResponse>(`/api/chapters/${openedChapter.id}/study-extras`)
      .then((res) => {
        if (cancelled) return;
        setChapterStudyNote(res.studyNote || null);
        setChapterVerifiedPyqs(res.verifiedPyqs || []);
      })
      .catch(() => {
        if (!cancelled) {
          setChapterStudyNote(null);
          setChapterVerifiedPyqs([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingExtras(false);
      });
    return () => {
      cancelled = true;
    };
  }, [openedChapter?.id, user?.id, user?.subscription_status, user?.role]);

  const handleToggleChapterNoteBookmark = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin' || !chapterStudyNote) return;
    const nextBookmarked = !chapterStudyNote.bookmarked;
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
    setSavingMaterialBookmarkId(item.id);
    try {
      await apiRequest('/api/materials/bookmark', {
        method: 'POST',
        body: JSON.stringify({ materialId: item.id, bookmarked: nextBookmarked }),
      });
      setMaterials((prev) =>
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
    const chPdfs = cmsPdfs.filter((p) => p.chapter_id === openedChapter.id);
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

  const qaList = useMemo(
    () =>
      filteredByChapterAndLabel(
        materials.filter((m) => {
          if (qaBookmarkedOnly && !m.bookmarked) return false;
          if (qaSubFilter === 'all') {
            return (
              m.category === 'important_qa' ||
              m.category === 'very_short_answer' ||
              m.category === 'short_answer' ||
              m.category === 'long_answer'
            );
          }
          return m.category === qaSubFilter;
        })
      ),
    [materials, selectedChapterId, labelFilter, qaSubFilter, qaBookmarkedOnly]
  );

  const boardPapers = useMemo(
    () => materials.filter((m) => m.category === 'board_paper'),
    [materials]
  );

  const filteredMcqs = useMemo(
    () => filteredByChapterAndLabel(mcqs),
    [mcqs, selectedChapterId, labelFilter]
  );

  const renderContentLabel = (label?: ContentLabel) => {
    const isVerified = label === 'verified';
    return (
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          isVerified ? 'text-emerald-300' : 'text-[#E8BE59]'
        }`}
      >
        {isVerified && <ShieldCheck className="h-3.5 w-3.5" />}
        <span>
          {isVerified
            ? t(lang, 'सत्यापित (Verified)', 'Verified')
            : t(lang, 'अभ्यास (Practice)', 'Practice')}
        </span>
      </span>
    );
  };

  const handleDownloadNoteFile = (note: StudyMaterial) => {
    const title = t(lang, note.title_hi, note.title_en);
    const body = t(lang, note.content_hi, note.content_en);
    const labelText =
      note.content_label === 'verified'
        ? t(lang, 'सत्यापित सामग्री (Verified)', 'Verified Content')
        : t(lang, 'अभ्यास सामग्री (Practice)', 'Practice Content');
    const docText = [
      'UP BOARD CLASS 10 TOPPER — MR. RITESH BABU (Support 10:00 AM–6:00 PM: 7458901336)',
      `${t(lang, subject.name_hi, subject.name_en)} (${subject.code}) | ${labelText}`,
      '====================================================================',
      title,
      '',
      body,
      '',
      '— UPMSP Class 10 Syllabus 2026-27',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + docText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subject.id}_note_${note.id}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
    { id: 'papers', hi: 'PYQ पेपर (2016–2025)', en: 'PYQ (2016–2025)' },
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
    const base = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016];
    const has2026 =
      boardPapers.some((p) => p.exam_year === 2026) ||
      subjectPaperPdfs.some((p) => p.exam_year === 2026) ||
      verifiedSubjectPyqs.some((q) => q.year === 2026 || q.repeatedYears.includes(2026));
    return has2026 ? [2026, ...base] : base;
  }, [boardPapers, subjectPaperPdfs, verifiedSubjectPyqs]);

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
                  {t(lang, `UPMSP विषय कोड: ${subject.code}`, `UPMSP Subject Code: ${subject.code}`)}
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
              <div className="grid grid-cols-3 gap-2 sm:max-w-lg sm:gap-3">
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                  <p className="text-[11px] text-[#959BB0]">{t(lang, 'कुल अध्याय', 'Total Chapters')}</p>
                  <p className="mt-0.5 font-mono-tabular text-base font-bold text-[#F4F1E8] sm:text-lg">
                    {chapters.length}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2">
                  <p className="text-[11px] text-emerald-300/90">{t(lang, 'पूर्ण अध्याय', 'Completed')}</p>
                  <p className="mt-0.5 font-mono-tabular text-base font-bold text-emerald-300 sm:text-lg">
                    {completedChaptersCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D9A93E]/30 bg-[#14284C]/40 px-3 py-2">
                  <p className="text-[11px] text-[#E8BE59]">{t(lang, 'शेष अध्याय', 'Remaining')}</p>
                  <p className="mt-0.5 font-mono-tabular text-base font-bold text-[#F6DC8C] sm:text-lg">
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

      {/* Horizontal Scrollable Single-Line Subject Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-[#1E3766] pb-3">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] rounded-xl px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                active
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'bg-[#0B1830] text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
              }`}
            >
              {t(lang, tab.hi, tab.en)}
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
                      {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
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
                { id: 'all', hi: 'सभी प्रश्नोत्तर', en: 'All Q&A' },
                { id: 'important_qa', hi: 'महत्वपूर्ण बोर्ड प्रश्न', en: 'Important Board Qs' },
                { id: 'very_short_answer', hi: 'लघु (2 अंक)', en: 'Short (2M)' },
                { id: 'short_answer', hi: 'मध्यम (3 अंक)', en: 'Medium (3M)' },
                { id: 'long_answer', hi: 'दीर्घ (5 अंक)', en: 'Long (5M)' },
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
                          <span>{t(lang, openedChapter.unit_hi, openedChapter.unit_en)}</span>
                          {openedChapter.marks_weightage && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#F6DC8C]">{openedChapter.marks_weightage}</span>
                            </>
                          )}
                        </div>
                        <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
                          {t(lang, openedChapter.title_hi, openedChapter.title_en)}
                        </h2>
                        <p className="text-sm leading-relaxed text-[#C7C4B8]">
                          {t(lang, openedChapter.syllabus_notes_hi, openedChapter.syllabus_notes_en)}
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
                      const chapterBookPdfs = chapterHubData.pdfs.filter((p) => p.content_type === 'book');
                      const primaryBookPdf = chapterBookPdfs[0] || null;
                      return (
                        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-center gap-2.5 text-xs">
                            <FileText className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                            <div>
                              <span className="font-bold text-[#F4F1E8]">
                                {t(lang, 'अध्याय पुस्तक PDF:', 'Chapter Textbook PDF:')}
                              </span>{' '}
                              {primaryBookPdf ? (
                                <span className="text-[#C7C4B8]">{primaryBookPdf.title}</span>
                              ) : user?.role === 'admin' && onOpenAdminUpload ? (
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
                                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-950/45 px-2.5 py-0.5 text-xs font-bold text-amber-200 hover:border-[#E8BE59] hover:text-white"
                                >
                                  <Upload className="h-3 w-3 text-[#E8BE59]" />
                                  <span>{t(lang, 'PDF Not Available · अपलोड करें', 'PDF Not Available · Upload')}</span>
                                </button>
                              ) : (
                                <span className="font-semibold text-amber-300">
                                  {t(lang, 'PDF Not Available (PDF उपलब्ध नहीं)', 'PDF Not Available')}
                                </span>
                              )}
                            </div>
                          </div>
                          {primaryBookPdf ? (
                            <div className="flex flex-wrap items-center gap-2">
                              {primaryBookPdf.locked ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'प्रीमियम बुक अनलॉक करें', 'Unlock Book PDF')}</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: primaryBookPdf.pdf_filename || '',
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        title: primaryBookPdf.title,
                                      })
                                    }
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <BookOpen className="h-3.5 w-3.5" />
                                    <span>{t(lang, 'पुस्तक खोलें (OPEN BOOK)', 'OPEN BOOK')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: primaryBookPdf.pdf_filename || '',
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        title: primaryBookPdf.title,
                                      })
                                    }
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    <span>{t(lang, 'ऑनलाइन पढ़ें', 'READ ONLINE')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: primaryBookPdf.pdf_filename,
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        downloadName:
                                          primaryBookPdf.pdf_original_name || `${primaryBookPdf.title}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>{t(lang, 'डाउनलोड PDF', 'DOWNLOAD PDF')}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          ) : user?.role === 'admin' && onOpenAdminUpload ? (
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
                              <span>{t(lang, 'अध्याय PDF अपलोड करें', 'Upload Chapter PDF')}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveTab('books')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-950/50"
                            >
                              <span>{t(lang, 'सभी पुस्तक PDF देखें', 'View Books Tab')}</span>
                            </button>
                          )}
                        </div>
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
                    { id: 'short2m', hi: `लघु 2M (${chapterHubData.short2mQa.length})`, en: `Short 2M (${chapterHubData.short2mQa.length})` },
                    { id: 'medium3m', hi: `मध्यम 3M (${chapterHubData.medium3mQa.length})`, en: `Medium 3M (${chapterHubData.medium3mQa.length})` },
                    { id: 'long5m', hi: `दीर्घ 5M (${chapterHubData.long5mQa.length})`, en: `Long 5M (${chapterHubData.long5mQa.length})` },
                    { id: 'important', hi: `बोर्ड प्रश्न (${chapterHubData.importantQa.length})`, en: `Board Qs (${chapterHubData.importantQa.length})` },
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
                const chapterDocs = chapterHubData.pdfs.filter(
                  (p) => p.content_type !== 'pyq' && p.content_type !== 'board_paper'
                );
                const hasStudyNotePdf = Boolean(chapterStudyNote?.pdf_filename && !chapterStudyNote.locked);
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
                              'अध्याय पुस्तक एवं PDF नोट्स (ऑनलाइन पढ़ें / डाउनलोड)',
                              'Chapter Textbook & PDF Notes (Read Online / Download)'
                            )}
                          </span>
                        </h3>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {hasStudyNotePdf && chapterStudyNote && (
                            <div className="flex flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                              <div>
                                <span className="text-[11px] font-semibold text-emerald-300">
                                  {t(lang, 'अध्याय स्टडी नोट्स PDF', 'Chapter Study Notes PDF')}
                                </span>
                                <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">
                                  {chapterStudyNote.title}
                                </h4>
                              </div>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: chapterStudyNote.pdf_filename!,
                                      title: chapterStudyNote.title,
                                    })
                                  }
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Eye className="h-4 w-4" />
                                  <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void downloadPdfSecure({
                                      filename: chapterStudyNote.pdf_filename!,
                                      downloadName: chapterStudyNote.pdf_original_name || `${chapterStudyNote.title}.pdf`,
                                    }).catch(() => {});
                                  }}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                                >
                                  <Download className="h-4 w-4" />
                                  <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {chapterDocs.map((pdf) => {
                            const isLocked = Boolean(pdf.locked);
                            const canDownload =
                              !isLocked &&
                              ((pdf.storage_provider === 'firebase' && Boolean(pdf.storage_url)) ||
                                (Boolean(pdf.pdf_filename) && pdf.pdf_filename !== 'LOCKED_PREMIUM'));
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
                                  <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">{pdf.title}</h4>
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
                                          : t(lang, '₹199 अनलॉक', 'Unlock ₹199')}
                                      </span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPdfModal({
                                            filename: pdf.pdf_filename || '',
                                            externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                            title: pdf.title,
                                          })
                                        }
                                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                      >
                                        <Eye className="h-4 w-4" />
                                        <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                                      </button>
                                      {canDownload && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void downloadPdfSecure({
                                              filename: pdf.pdf_filename,
                                              externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                              downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
                                            }).catch(() => {});
                                          }}
                                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                                        >
                                          <Download className="h-4 w-4" />
                                          <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                                        </button>
                                      )}
                                    </>
                                  )}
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
                            {t(lang, note.title_hi, note.title_en)}
                          </h3>
                          <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                            {t(lang, note.content_hi, note.content_en)}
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
                                    : t(lang, '₹199 प्रीमियम अनलॉक करें', 'Unlock ₹199 Premium')}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <div className="mt-5 flex flex-wrap gap-2 border-t border-[#1E3766] pt-4">
                              {note.pdf_filename ? (
                                <>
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
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: note.pdf_filename!,
                                        downloadName: `${t(lang, note.title_hi, note.title_en)}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D9A93E]/45 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C]"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadNoteFile(note)}
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D9A93E]/45 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C]"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span>{t(lang, 'नोट्स डाउनलोड करें', 'Download Notes')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                                  >
                                    <Printer className="h-4 w-4" />
                                    <span>{t(lang, 'प्रिंट / Save as PDF', 'Print / Save as PDF')}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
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
                            {t(lang, 'महत्वपूर्ण परिभाषाएँ एवं सूत्र', 'Important Definitions & Key Terms')}
                          </span>
                          <span>{chapterStudyNote.source}</span>
                        </div>
                        <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#E6E2D6]">
                          {chapterStudyNote.definitions}
                        </div>
                      </article>
                      {chapterStudyNote.summary && (
                        <article className="rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-5 sm:p-6">
                          <h3 className="text-sm font-bold text-[#E8BE59]">
                            {t(lang, 'त्वरित रिवीजन सारांश', 'Quick Revision Summary')}
                          </h3>
                          <div className="mt-2 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                            {chapterStudyNote.summary}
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
                              {renderContentLabel(qa.content_label)}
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
                            {t(lang, qa.title_hi, qa.title_en)}
                          </h3>
                          {qa.content_hi && (
                            <p className="mt-1 text-sm text-[#C7C4B8]">{t(lang, qa.content_hi, qa.content_en)}</p>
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
                                    : t(lang, '₹199 प्रीमियम से अनलॉक करें', 'Unlock with ₹199 Premium')}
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
                                  <span>{t(lang, expanded ? 'उत्तर छिपाएँ' : 'उत्तर देखें', expanded ? 'Hide Answer' : 'View Answer')}</span>
                                </button>
                                {expanded && (
                                  <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-sm leading-7 text-[#E6E2D6] whitespace-pre-line">
                                    {t(lang, qa.answer_hi, qa.answer_en)}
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
                      const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
                        { key: 'A', text: t(lang, q.option_a_hi, q.option_a_en) },
                        { key: 'B', text: t(lang, q.option_b_hi, q.option_b_en) },
                        { key: 'C', text: t(lang, q.option_c_hi, q.option_c_en) },
                        { key: 'D', text: t(lang, q.option_d_hi, q.option_d_en) },
                      ];
                      return (
                        <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                            <span className="font-mono-tabular text-[#E8BE59]">MCQ {idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            {renderContentLabel(q.content_label)}
                          </div>
                          <h3 className="mt-2 text-base font-semibold text-[#F4F1E8]">
                            {t(lang, q.question_hi, q.question_en)}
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
                                    : t(lang, 'प्रीमियम MCQ अनलॉक करें (₹199)', 'Unlock Premium MCQ (₹199)')}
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
                                  if (selected) {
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
                                      {selected && isCorrect && (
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
                              {selected && (
                                <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                                  <strong className="text-[#E8BE59]">
                                    {t(lang, `सही उत्तर: विकल्प ${q.correct_option} — `, `Correct Option: ${q.correct_option} — `)}
                                  </strong>
                                  {t(lang, q.explanation_hi || '', q.explanation_en || '')}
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
                        {t(lang, openedChapter.title_hi, openedChapter.title_en)}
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

              {/* SECTION G: VERIFIED PREVIOUS YEAR QUESTIONS (2020–2026) — ZERO FAKE PYQs */}
              {chapterSection === 'pyq' && (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 text-xs leading-5 text-[#C7C4B8]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                    <span>
                      {t(
                        lang,
                        'सत्यापित PYQ नीति (2020–2026): इस खंड में केवल विश्वसनीय UPMSP बोर्ड प्रश्न-पत्र स्रोतों से सत्यापित प्रश्न ही दिखाए जाते हैं। कोई भी काल्पनिक या नकली PYQ नहीं जोड़ा जाता।',
                        'Verified PYQ Policy (2020–2026): Only genuine questions verified from reliable UPMSP board papers appear here. Zero fabricated PYQs are ever generated.'
                      )}
                    </span>
                  </div>

                  {loadingExtras ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
                      {t(lang, 'सत्यापित PYQ लोड हो रहे हैं...', 'Loading verified PYQs...')}
                    </div>
                  ) : chapterVerifiedPyqs.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-2">
                      <ShieldCheck className="mx-auto h-8 w-8 text-[#E8BE59]" />
                      <h3 className="text-base font-bold text-[#F4F1E8]">
                        {t(
                          lang,
                          'इस अध्याय के लिए अभी कोई सत्यापित 2020–2026 PYQ अपलोड नहीं हुआ है',
                          'No Verified 2020–2026 PYQs Uploaded for This Chapter Yet'
                        )}
                      </h3>
                      <p className="mx-auto max-w-xl text-xs leading-6 text-[#C7C4B8]">
                        {t(
                          lang,
                          'एडमिन (MR. RITESH BABU) एडमिन पैनल के "PYQ प्रबंधन" से इस अध्याय के सत्यापित 2020–2026 बोर्ड प्रश्न जोड़ते ही वे स्वतः यहाँ प्रदर्शित हो जाएँगे। तब तक आप ऊपर दिए गए "बोर्ड प्रश्न", "2M/3M/5M" और "MCQ" खंड से अभ्यास कर सकते हैं।',
                          'Once Admin (MR. RITESH BABU) publishes verified 2020–2026 board questions for this chapter via Admin Panel → PYQ Manager, they automatically appear here. Meanwhile, practice with Board Qs, 2M/3M/5M Q&As, and MCQs above.'
                        )}
                      </p>
                    </div>
                  ) : (
                    chapterVerifiedPyqs.map((pyq, idx) => (
                      <article key={pyq.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                          <span className="font-mono-tabular font-bold text-[#E8BE59]">PYQ {idx + 1}</span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded-md bg-emerald-950/60 px-2 py-0.5 font-mono-tabular font-semibold text-emerald-300">
                            {t(lang, `UP Board ${pyq.year}`, `UP Board ${pyq.year}`)}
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
                          {pyq.question}
                        </p>
                        {pyq.locked ? (
                          <div className="mt-3">
                            <button
                              type="button"
                              onClick={handleLockedPremiumClick}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124]"
                            >
                              <Lock className="h-3.5 w-3.5" />
                              <span>{t(lang, '₹199 प्रीमियम से अनलॉक करें', 'Unlock with ₹199 Premium')}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
                            <p className="font-semibold text-[#E8BE59]">
                              {t(lang, 'सत्यापित उत्तर:', 'Verified Answer:')} {pyq.correctAnswer}
                            </p>
                            {pyq.explanation && <p className="mt-1.5 text-[#C7C4B8]">{pyq.explanation}</p>}
                          </div>
                        )}
                      </article>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            /* ALL CLICKABLE CHAPTERS LIST */
            <div className="space-y-6">
              {/* Completeness & Quick Chapter Filter */}
              {chapters.length > 0 && (
                <div className="flex flex-col gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-[#E8BE59]">
                      {t(
                        lang,
                        `UPMSP 2026-27 संपूर्ण पाठ्यक्रम (${chapters.length} अध्याय) — किसी भी अध्याय पर क्लिक करें`,
                        `Complete UPMSP 2026-27 Syllabus (${chapters.length} Chapters) — Tap any chapter to study`
                      )}
                    </p>
                    <p className="font-mono-tabular text-xs text-[#C7C4B8]">
                      {t(
                        lang,
                        `नोट्स: ${chapters.filter((c) => (c.notes_count || 0) > 0).length}/${chapters.length} · प्रश्नोत्तर: ${chapters.filter((c) => (c.qa_count || 0) > 0).length}/${chapters.length} · MCQ: ${chapters.filter((c) => (c.mcq_count || 0) > 0).length}/${chapters.length} · सत्यापित बोर्ड पेपर: ${boardPapers.length}`,
                        `Notes: ${chapters.filter((c) => (c.notes_count || 0) > 0).length}/${chapters.length} · Q&A: ${chapters.filter((c) => (c.qa_count || 0) > 0).length}/${chapters.length} · MCQs: ${chapters.filter((c) => (c.mcq_count || 0) > 0).length}/${chapters.length} · Verified Board Papers: ${boardPapers.length}`
                      )}
                    </p>
                  </div>

                  <div className="relative w-full sm:w-64 shrink-0">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                    <input
                      type="search"
                      value={chapterSearch}
                      onChange={(e) => setChapterSearch(e.target.value)}
                      placeholder={t(lang, 'अध्याय खोजें...', 'Filter chapters...')}
                      className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
                    />
                  </div>
                </div>
              )}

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
                        return (
                          <div
                            key={ch.id}
                            className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#102242]/60 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                          >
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
                                {notesDone && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-semibold text-emerald-300">
                                      {t(lang, 'पूर्ण', 'Completed')}
                                    </span>
                                  </>
                                )}
                              </div>
                              <h3 className="flex items-center gap-1.5 text-base font-semibold text-[#F4F1E8] transition-colors group-hover:text-[#F6DC8C]">
                                <span>{t(lang, ch.title_hi, ch.title_en)}</span>
                                <ChevronRight className="h-4 w-4 shrink-0 text-[#E8BE59] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                              </h3>
                              <p className="text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
                                {t(lang, ch.syllabus_notes_hi, ch.syllabus_notes_en)}
                              </p>
                            </button>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openChapterHub(ch.id, 'notes')}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#14284C] px-3.5 py-1.5 text-xs font-semibold text-[#F4F1E8] hover:bg-[#1E3766] whitespace-nowrap shrink-0"
                              >
                                <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                                <span>{t(lang, 'अध्याय खोलें', 'Open Chapter')}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => onLaunchChapterTest(subjectId, ch.id)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C] whitespace-nowrap shrink-0"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" />
                                <span>{t(lang, 'टेस्ट', 'Test')}</span>
                              </button>

                              <button
                                type="button"
                                disabled={savingChapterId === ch.id}
                                onClick={() => handleToggleProgress(ch.id, 'notes', notesDone ? 1 : 0)}
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                  notesDone
                                    ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                                    : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50'
                                }`}
                              >
                                {notesDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                                <span>{t(lang, notesDone ? 'पूर्ण' : 'पूर्ण करें', notesDone ? 'Done' : 'Mark Done')}</span>
                              </button>
                            </div>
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
        const completeBookPdfs = cmsPdfs.filter(
          (p) => p.content_type === 'book' && p.chapter_id === null
        );
        const chapterBookPdfCount = new Set(
          cmsPdfs
            .filter((p) => p.content_type === 'book' && p.chapter_id !== null)
            .map((p) => p.chapter_id)
        ).size;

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

        const officialCatalogBooks = getOfficialBooksForSubject(subjectId);

        return (
          <div className="space-y-6">
            {/* Subject Textbook Reference + Official Catalogue + Complete Book PDF Card */}
            <div className="rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#E8BE59]">
                      {t(lang, 'आधिकारिक पाठ्यपुस्तक एवं अध्याय लाइब्रेरी', 'Official Textbook & Chapter Library')}
                    </span>
                    <span className="text-[#6E7790]">·</span>
                    <span className="font-mono-tabular text-[#C7C4B8]">
                      {t(
                        lang,
                        `${chapters.length} सत्यापित अध्याय · ${chapterBookPdfCount}/${chapters.length} अध्याय बुक PDF`,
                        `${chapters.length} Verified Chapters · ${chapterBookPdfCount}/${chapters.length} Chapter PDFs`
                      )}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-[#F4F1E8]">
                    {t(lang, subject.book_title_hi, subject.book_title_en)}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
                    {t(
                      lang,
                      'प्रत्येक अध्याय के लिए पुस्तक PDF (ऑनलाइन पढ़ें / डाउनलोड), अध्याय नोट्स और महत्वपूर्ण प्रश्नोत्तर नीचे व्यवस्थित हैं। अनुपलब्ध PDF पर स्पष्ट रूप से "PDF Not Available" दिखता है।',
                      'Every verified UP Board chapter is listed below with its Book PDF (Read Online / Download), Chapter Notes, and Q&A. Unavailable files clearly display "PDF Not Available".'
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
                    <span>{t(lang, '10 वर्ष PYQ', '10-Yr PYQ')}</span>
                  </button>
                </div>
              </div>

              {/* Official Textbook Catalogue Strip */}
              <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124]/80 p-3.5 space-y-2">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E8BE59]">
                  <Library className="h-3.5 w-3.5" />
                  <span>
                    {t(
                      lang,
                      `निर्धारित UPMSP / NCERT पाठ्यपुस्तक सूची (${officialCatalogBooks.length})`,
                      `Official UPMSP / NCERT Textbook Catalogue (${officialCatalogBooks.length})`
                    )}
                  </span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {officialCatalogBooks.map((book) => (
                    <div
                      key={book.id}
                      className="flex flex-col justify-between gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] p-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-[#F4F1E8]">{t(lang, book.titleHi, book.titleEn)}</span>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                            book.officialPdfAvailable
                              ? 'bg-emerald-950/70 text-emerald-300'
                              : 'bg-amber-950/70 text-amber-300'
                          }`}
                        >
                          {book.officialPdfAvailable
                            ? t(lang, 'NCERT PDF उपलब्ध', 'NCERT PDF Ready')
                            : t(lang, 'PDF Not Available', 'PDF Not Available')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#959BB0]">
                        {t(lang, book.roleHi, book.roleEn)} · {t(lang, book.publisherHi, book.publisherEn)}
                      </p>
                      <p className="text-[11px] text-[#C7C4B8]">
                        {t(lang, book.availabilityNoteHi, book.availabilityNoteEn)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Complete Subject Book Slot (Supports Multiple Complete Books & Honest Unavailable State) */}
              <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-[#F6DC8C]">
                        {t(lang, 'संपूर्ण विषय पुस्तक PDF (Complete Book)', 'Complete Subject Textbook PDF')}
                      </span>
                      {completeBookPdfs.length > 0 ? (
                        <span className="rounded bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          {t(lang, `${completeBookPdfs.length} पुस्तक उपलब्ध`, `${completeBookPdfs.length} Published`)}
                        </span>
                      ) : user?.role === 'admin' && onOpenAdminUpload ? (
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
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-950/45 px-2.5 py-1 text-xs font-bold text-amber-200 transition-colors hover:border-[#E8BE59] hover:bg-amber-900/60 hover:text-white"
                          title={t(lang, 'Admin PDF अपलोड स्टूडियो खोलें', 'Click to open Admin PDF Upload')}
                        >
                          <Upload className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>{t(lang, 'PDF Not Available · अपलोड करें', 'PDF Not Available · Upload')}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          <AlertCircle className="h-3 w-3" />
                          <span>{t(lang, 'PDF Not Available', 'PDF Not Available')}</span>
                        </span>
                      )}
                    </div>
                    {completeBookPdfs.length === 0 && (
                      <p className="mt-1 text-xs text-[#959BB0]">
                        {user?.role === 'admin'
                          ? t(
                              lang,
                              'संपूर्ण पुस्तक PDF अपलोड करने के लिए "Upload Complete Book PDF" या नीचे से अध्यायवार PDF अपलोड करें।',
                              'Click "Upload Complete Book PDF" to select a PDF from Android phone storage, or manage chapter PDFs below.'
                            )
                          : chapterBookPdfCount > 0
                            ? t(
                                lang,
                                `संपूर्ण एकल पुस्तक PDF उपलब्ध नहीं है (PDF Not Available), परंतु नीचे ${chapterBookPdfCount} अध्यायवार PDF पुस्तकें पढ़ने व डाउनलोड के लिए उपलब्ध हैं।`,
                                `Single-file Complete Book PDF is not available (PDF Not Available), while ${chapterBookPdfCount} verified chapter PDFs are ready to read and download below.`
                              )
                            : t(
                                lang,
                                'इस विषय के लिए संपूर्ण पुस्तक PDF अभी उपलब्ध नहीं है (PDF Not Available)।',
                                'Complete textbook PDF is currently unavailable (PDF Not Available) for this subject.'
                              )}
                      </p>
                    )}
                  </div>

                  {completeBookPdfs.length === 0 && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <a
                        href="#chapter-book-matrix"
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#0B1830] px-4 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                      >
                        <BookOpen className="h-4 w-4 text-[#E8BE59]" />
                        <span>{t(lang, 'अध्याय PDF देखें', 'View Chapter PDFs')}</span>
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
                      const locked = Boolean(cb.locked);
                      const canDl =
                        !locked &&
                        ((cb.storage_provider === 'firebase' && Boolean(cb.storage_url)) ||
                          (Boolean(cb.pdf_filename) && cb.pdf_filename !== 'LOCKED_PREMIUM'));
                      return (
                        <div
                          key={`sub-cb-${cb.id}`}
                          className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#F4F1E8]">{cb.title}</p>
                            <p className="text-[11px] text-[#959BB0]">
                              {formatFileSize(cb.file_size_bytes)}
                              {cb.source ? ` · ${cb.source}` : ''}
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
                                    : t(lang, '₹199 में अनलॉक करें', 'Unlock ₹199')}
                                </span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: cb.pdf_filename || '',
                                      externalUrl: cb.storage_provider === 'firebase' ? cb.storage_url : null,
                                      title: cb.title,
                                    })
                                  }
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <BookOpen className="h-4 w-4" />
                                  <span>{t(lang, 'OPEN BOOK', 'OPEN BOOK')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: cb.pdf_filename || '',
                                      externalUrl: cb.storage_provider === 'firebase' ? cb.storage_url : null,
                                      title: cb.title,
                                    })
                                  }
                                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                >
                                  <Eye className="h-4 w-4" />
                                  <span>{t(lang, 'ऑनलाइन पढ़ें', 'READ ONLINE')}</span>
                                </button>
                                {canDl && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: cb.pdf_filename,
                                        externalUrl: cb.storage_provider === 'firebase' ? cb.storage_url : null,
                                        downloadName: cb.pdf_original_name || `${cb.title}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span>{t(lang, 'डाउनलोड PDF', 'DOWNLOAD PDF')}</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
                  {matchingChapters.map((ch) => {
                    const chBookPdfs = cmsPdfs.filter(
                      (p) => p.chapter_id === ch.id && p.content_type === 'book'
                    );
                    const chNotesPdfs = cmsPdfs.filter(
                      (p) => p.chapter_id === ch.id && p.content_type === 'notes'
                    );
                    const legacyBookItem = materials.find(
                      (m) => m.chapter_id === ch.id && m.category === 'book' && Boolean(m.pdf_filename)
                    );
                    const chNotesCount = materials.filter(
                      (m) => m.chapter_id === ch.id && (m.category === 'note' || m.category === 'book')
                    ).length;
                    const chQaCount = materials.filter(
                      (m) =>
                        m.chapter_id === ch.id &&
                        (m.category === 'important_qa' ||
                          m.category === 'very_short_answer' ||
                          m.category === 'short_answer' ||
                          m.category === 'long_answer')
                    ).length;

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
                    const hasAnyBookPdf = Boolean(primaryBookPdf || legacyBookItem);

                    return (
                      <div
                        key={`book-ch-${ch.id}`}
                        className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#959BB0]">
                              <span className="font-mono-tabular font-bold text-[#E8BE59]">
                                {t(lang, `अध्याय ${ch.chapter_number}`, `Chapter ${ch.chapter_number}`)}
                              </span>
                              <span>·</span>
                              <span>{t(lang, ch.unit_hi, ch.unit_en)}</span>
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
                                    {chBookPdfs.length === 0 && pairedUnitPdf
                                      ? t(lang, `First Flight Unit ${pairedUnitChNum} PDF`, `Included in Unit ${pairedUnitChNum} PDF`)
                                      : t(lang, 'प्रकाशित (Published)', 'Published')}
                                  </span>
                                </span>
                              ) : user?.role === 'admin' && onOpenAdminUpload ? (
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
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/45 px-2 py-0.5 text-[11px] font-bold text-amber-200 hover:border-[#E8BE59] hover:text-white"
                                >
                                  <Upload className="h-3 w-3 text-[#E8BE59]" />
                                  <span>{t(lang, 'PDF Not Available · अपलोड', 'PDF Not Available · Upload')}</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                                  <AlertCircle className="h-3 w-3" />
                                  <span>{t(lang, 'PDF Not Available', 'PDF Not Available')}</span>
                                </span>
                              )}
                            </div>
                            <h4 className="text-sm font-bold text-[#F4F1E8] sm:text-base">
                              {t(lang, ch.title_hi, ch.title_en)}
                            </h4>
                            <p className="text-xs text-[#C7C4B8]">
                              {primaryBookPdf
                                ? primaryBookPdf.title
                                : t(lang, ch.syllabus_notes_hi, ch.syllabus_notes_en)}
                            </p>
                          </div>

                          {/* Action Buttons: Open/Read/Download Book PDF, Notes PDF/Section, Important Q&A */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {primaryBookPdf ? (
                              primaryBookPdf.locked ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'अनलॉक बुक PDF', 'Unlock Book PDF')}</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: primaryBookPdf.pdf_filename || '',
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        title: primaryBookPdf.title,
                                      })
                                    }
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <BookOpen className="h-4 w-4" />
                                    <span>{t(lang, 'OPEN BOOK', 'OPEN BOOK')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: primaryBookPdf.pdf_filename || '',
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        title: primaryBookPdf.title,
                                      })
                                    }
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                  >
                                    <Eye className="h-4 w-4" />
                                    <span>{t(lang, 'ऑनलाइन पढ़ें', 'READ ONLINE')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: primaryBookPdf.pdf_filename,
                                        externalUrl:
                                          primaryBookPdf.storage_provider === 'firebase'
                                            ? primaryBookPdf.storage_url
                                            : null,
                                        downloadName:
                                          primaryBookPdf.pdf_original_name || `${primaryBookPdf.title}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span>{t(lang, 'डाउनलोड PDF', 'DOWNLOAD PDF')}</span>
                                  </button>
                                </>
                              )
                            ) : legacyBookItem ? (
                              legacyBookItem.locked ? (
                                <button
                                  type="button"
                                  onClick={handleLockedPremiumClick}
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124]"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'अनलॉक बुक PDF', 'Unlock Book PDF')}</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: legacyBookItem.pdf_filename!,
                                        title: t(lang, legacyBookItem.title_hi, legacyBookItem.title_en),
                                      })
                                    }
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                  >
                                    <BookOpen className="h-4 w-4" />
                                    <span>{t(lang, 'OPEN BOOK', 'OPEN BOOK')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: legacyBookItem.pdf_filename!,
                                        title: t(lang, legacyBookItem.title_hi, legacyBookItem.title_en),
                                      })
                                    }
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                                  >
                                    <Eye className="h-4 w-4" />
                                    <span>{t(lang, 'ऑनलाइन पढ़ें', 'READ ONLINE')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: legacyBookItem.pdf_filename!,
                                        downloadName: `${t(lang, ch.title_hi, ch.title_en)}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span>{t(lang, 'डाउनलोड PDF', 'DOWNLOAD PDF')}</span>
                                  </button>
                                </>
                              )
                            ) : user?.role === 'admin' && onOpenAdminUpload ? (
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
                                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <Upload className="h-4 w-4" />
                                <span>{t(lang, 'अध्याय PDF अपलोड', 'Upload Chapter PDF')}</span>
                              </button>
                            ) : null}

                            {primaryNotePdf && !primaryNotePdf.locked && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: primaryNotePdf.pdf_filename || '',
                                    externalUrl:
                                      primaryNotePdf.storage_provider === 'firebase'
                                        ? primaryNotePdf.storage_url
                                        : null,
                                    title: primaryNotePdf.title,
                                  })
                                }
                                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/50"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                <span>{t(lang, 'नोट्स PDF पढ़ें', 'Notes PDF')}</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'notes')}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
                              <span>{t(lang, `नोट्स (${chNotesCount})`, `Notes (${chNotesCount})`)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'short2m')}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5 text-sky-300" />
                              <span>{t(lang, `अभ्यास प्रश्न व उत्तर (${chQaCount})`, `Exercises & Q&A (${chQaCount})`)}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openChapterHub(ch.id, 'important')}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                            >
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                              <span>{t(lang, 'महत्वपूर्ण प्रश्न', 'Important Qs')}</span>
                            </button>
                          </div>
                        </div>

                        {/* If multiple Book PDFs or Note PDFs exist for this chapter, show interactive Read + Download actions */}
                        {(chBookPdfs.length > 1 || chNotesPdfs.length > 1) && (
                          <div className="mt-3 space-y-2 border-t border-[#1E3766] pt-3 text-xs">
                            {chBookPdfs.length > 1 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[#959BB0]">
                                  {t(lang, `अतिरिक्त बुक PDF (${chBookPdfs.length - 1}):`, `Additional Book PDFs (${chBookPdfs.length - 1}):`)}
                                </span>
                                {chBookPdfs.slice(1).map((extraPdf) => (
                                  <div
                                    key={`extra-chbook-${extraPdf.id}`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2 py-1"
                                  >
                                    <button
                                      type="button"
                                      disabled={Boolean(extraPdf.locked)}
                                      onClick={() =>
                                        setPdfModal({
                                          filename: extraPdf.pdf_filename || '',
                                          externalUrl: extraPdf.storage_provider === 'firebase' ? extraPdf.storage_url : null,
                                          title: extraPdf.title,
                                        })
                                      }
                                      className="text-[11px] font-medium text-[#F6DC8C] hover:underline"
                                    >
                                      {extraPdf.title}
                                    </button>
                                    {!extraPdf.locked && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void downloadPdfSecure({
                                            filename: extraPdf.pdf_filename,
                                            externalUrl:
                                              extraPdf.storage_provider === 'firebase' ? extraPdf.storage_url : null,
                                            downloadName: extraPdf.pdf_original_name || `${extraPdf.title}.pdf`,
                                          }).catch(() => {});
                                        }}
                                        aria-label={t(lang, 'डाउनलोड PDF', 'Download PDF')}
                                        className="text-[#E8BE59] hover:text-white"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                            {chNotesPdfs.length > 1 && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[#959BB0]">
                                  {t(lang, `अतिरिक्त नोट्स PDF (${chNotesPdfs.length - 1}):`, `More Notes PDFs (${chNotesPdfs.length - 1}):`)}
                                </span>
                                {chNotesPdfs.slice(1).map((extraNote) => (
                                  <button
                                    key={`extra-chnote-${extraNote.id}`}
                                    type="button"
                                    disabled={Boolean(extraNote.locked)}
                                    onClick={() =>
                                      setPdfModal({
                                        filename: extraNote.pdf_filename || '',
                                        externalUrl: extraNote.storage_provider === 'firebase' ? extraNote.storage_url : null,
                                        title: extraNote.title,
                                      })
                                    }
                                    className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:border-emerald-400"
                                  >
                                    {extraNote.title}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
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
                    const isLocked = Boolean(pdf.locked);
                    const canDownload =
                      !isLocked &&
                      ((pdf.storage_provider === 'firebase' && Boolean(pdf.storage_url)) ||
                        (Boolean(pdf.pdf_filename) && pdf.pdf_filename !== 'LOCKED_PREMIUM'));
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
                            <span>{pdf.title}</span>
                          </h4>
                          {pdf.chapter && <p className="mt-1 text-xs text-[#959BB0]">{pdf.chapter}</p>}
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
                                  : t(lang, '₹199 प्रीमीयम अनलॉक करें', 'Unlock ₹199 Premium')}
                              </span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: pdf.pdf_filename || '',
                                    externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                    title: pdf.title,
                                  })
                                }
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                              >
                                <Eye className="h-4 w-4" />
                                <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                              </button>
                              {canDownload && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void downloadPdfSecure({
                                      filename: pdf.pdf_filename,
                                      externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                      downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
                                    }).catch(() => {});
                                  }}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                >
                                  <Download className="h-4 w-4" />
                                  <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                                </button>
                              )}
                            </>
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
                                : t(lang, '₹199 में अनलॉक करें', 'Unlock for ₹199')}
                            </span>
                          </button>
                        ) : item.pdf_filename ? (
                          <>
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
                            <button
                              type="button"
                              onClick={() => {
                                void downloadPdfSecure({
                                  filename: item.pdf_filename!,
                                  downloadName: `${t(lang, item.title_hi, item.title_en)}.pdf`,
                                }).catch(() => {});
                              }}
                              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                            >
                              <Download className="h-4 w-4" />
                              <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                            </button>
                          </>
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
                    const isLocked = Boolean(pdf.locked);
                    const canDownload =
                      !isLocked &&
                      ((pdf.storage_provider === 'firebase' && Boolean(pdf.storage_url)) ||
                        (Boolean(pdf.pdf_filename) && pdf.pdf_filename !== 'LOCKED_PREMIUM'));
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
                            {pdf.chapter && (
                              <>
                                <span className="text-[#6E7790]">·</span>
                                <span className="text-[#C7C4B8]">{pdf.chapter}</span>
                              </>
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-bold text-[#F4F1E8]">{pdf.title}</h4>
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
                              <span>{!user ? t(lang, 'लॉगिन करें', 'Login') : t(lang, '₹199 अनलॉक', 'Unlock ₹199')}</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setPdfModal({
                                    filename: pdf.pdf_filename || '',
                                    externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                    title: pdf.title,
                                  })
                                }
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                              >
                                <Eye className="h-4 w-4" />
                                <span>{t(lang, 'ऑनलाइन पढ़ें', 'Read Online')}</span>
                              </button>
                              {canDownload && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void downloadPdfSecure({
                                      filename: pdf.pdf_filename,
                                      externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                      downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
                                    }).catch(() => {});
                                  }}
                                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                                >
                                  <Download className="h-4 w-4" />
                                  <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                                </button>
                              )}
                            </>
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
                          <span>{t(lang, note.chapter_title_hi, note.chapter_title_en || note.chapter_title_hi)}</span>
                        </>
                      )}
                    </div>
                    <span>{t(lang, `स्रोत: ${note.verified_by}`, `Source: ${note.verified_by}`)}</span>
                  </div>

                  <h3 className="mt-2 text-lg font-bold text-[#F4F1E8]">
                    {t(lang, note.title_hi, note.title_en)}
                  </h3>

                  <div className="mt-3 whitespace-pre-line text-sm leading-7 text-[#D9D6CA]">
                    {t(lang, note.content_hi, note.content_en)}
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
                                'संपूर्ण प्रीमियम नोट्स और PDF पढ़ने के लिए ₹199 वार्षिक सदस्यता लें (365 दिन वैधता)।',
                                'Purchase the ₹199 Annual Plan (365 days) to read full premium notes & PDFs.'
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
                            : t(lang, '₹199 प्रीमियम अनलॉक करें', 'Unlock ₹199 Premium')}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-[#1E3766] pt-4">
                      {note.pdf_filename ? (
                        <>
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
                          <button
                            type="button"
                            onClick={() => {
                              void downloadPdfSecure({
                                filename: note.pdf_filename!,
                                downloadName: `${t(lang, note.title_hi, note.title_en)}.pdf`,
                              }).catch(() => {});
                            }}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                          >
                            <Download className="h-4 w-4" />
                            <span>{t(lang, 'डाउनलोड PDF', 'Download PDF')}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDownloadNoteFile(note)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#D9A93E]/45 bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C]"
                          >
                            <Download className="h-4 w-4" />
                            <span>{t(lang, 'नोट्स डाउनलोड करें', 'Download Notes')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                          >
                            <Printer className="h-4 w-4" />
                            <span>{t(lang, 'प्रिंट / Save as PDF', 'Print / Save as PDF')}</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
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
                  ? t(lang, 'अति लघु उत्तरीय प्रश्न', 'Very Short Answer')
                  : qa.category === 'short_answer'
                    ? t(lang, 'लघु उत्तरीय प्रश्न', 'Short Answer')
                    : qa.category === 'long_answer'
                      ? t(lang, 'दीर्घ उत्तरीय प्रश्न', 'Long Answer')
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
                      {renderContentLabel(qa.content_label)}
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
                    {t(lang, qa.title_hi, qa.title_en)}
                  </h3>
                  {qa.content_hi && (
                    <p className="mt-1 text-sm text-[#C7C4B8]">{t(lang, qa.content_hi, qa.content_en)}</p>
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
                            : t(lang, 'उत्तर देखने के लिए प्रीमियम लें (₹199)', 'Unlock Answer with ₹199 Premium')}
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
                            {t(lang, qa.answer_hi, qa.answer_en) ||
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
              const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
                { key: 'A', text: t(lang, q.option_a_hi, q.option_a_en) },
                { key: 'B', text: t(lang, q.option_b_hi, q.option_b_en) },
                { key: 'C', text: t(lang, q.option_c_hi, q.option_c_en) },
                { key: 'D', text: t(lang, q.option_d_hi, q.option_d_en) },
              ];

              return (
                <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                    <span className="font-mono-tabular text-[#E8BE59]">MCQ {idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    {renderContentLabel(q.content_label)}
                    {q.chapter_title_hi && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{t(lang, q.chapter_title_hi, q.chapter_title_en || q.chapter_title_hi)}</span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-2 text-base font-semibold text-[#F4F1E8]">
                    {t(lang, q.question_hi, q.question_en)}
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
                            ? t(lang, 'प्रीमियम MCQ के लिए लॉगिन / साइनअप करें', 'Login / Sign Up for Premium MCQ')
                            : t(lang, 'प्रीमियम MCQ अनलॉक करें (₹199)', 'Unlock Premium MCQ (₹199)')}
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
                          if (selected) {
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
                              {selected && isCorrect && (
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

                      {selected && (
                        <div className="mt-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#C7C4B8]">
                          <strong className="text-[#E8BE59]">
                            {t(lang, `सही उत्तर: विकल्प ${q.correct_option} — `, `Correct Option: ${q.correct_option} — `)}
                          </strong>
                          {t(lang, q.explanation_hi || '', q.explanation_en || '')}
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

      {/* TAB 6: PREVIOUS YEAR QUESTIONS & PAPERS (2016–2025) */}
      {!loading && !error && activeTab === 'papers' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#D9A93E]/25 bg-[#0B1830] p-5 text-sm text-[#C7C4B8]">
            {t(
              lang,
              'नोट: UP BOARD CLASS 10 TOPPER पर कोई भी काल्पनिक प्रश्न-पत्र नहीं बनाया जाता। केवल एडमिन (MR. RITESH BABU) द्वारा अपलोड किए गए सत्यापित UPMSP बोर्ड प्रश्न-पत्र (2016–2025) एवं हल यहाँ प्रकाशित होते हैं।',
              'Integrity Notice: No fabricated board questions are ever displayed. Only verified UPMSP papers & solutions (2016–2025) uploaded by Admin appear below; missing years display honest placeholders.'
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
                  'पुनरावृत्त प्रश्नों की संख्या केवल कई वर्षों (2016–2025) के सत्यापित बोर्ड प्रश्न-पत्रों की तुलना करने के बाद ही स्वतः दिखाई जाती है। अभी तुलना हेतु पर्याप्त सत्यापित प्रश्न-पत्र अपलोड नहीं हुए हैं।',
                  'Repeated-question counts are shown strictly after comparing verified 2016–2025 board papers across multiple years. Placeholder: no multi-year verified papers have been compared for this subject yet.'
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
                              <span className="block truncate text-xs font-semibold text-[#F4F1E8]">{pdf.title}</span>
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
                                  <Lock className="h-3 w-3" /> {!user ? t(lang, 'लॉगिन', 'Login') : '₹199'}
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPdfModal({
                                        filename: pdf.pdf_filename || '',
                                        externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                        title: pdf.title,
                                      })
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#14284C] px-2.5 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#1E3766]"
                                  >
                                    <Eye className="h-3.5 w-3.5" /> {t(lang, 'देखें', 'View')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void downloadPdfSecure({
                                        filename: pdf.pdf_filename,
                                        externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                        downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
                                      }).catch(() => {});
                                    }}
                                    aria-label={t(lang, 'डाउनलोड PDF', 'Download PDF')}
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                  </button>
                                </>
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
                                  {t(lang, paper.title_hi, paper.title_en)}
                                </span>
                                {paper.chapter_title_hi && (
                                  <span className="block text-[11px] text-[#E8BE59]">
                                    {t(lang, paper.chapter_title_hi, paper.chapter_title_en || paper.chapter_title_hi)}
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
                                    {!user ? t(lang, 'लॉगिन करें', 'Login') : '₹199'}
                                  </button>
                                ) : (
                                  <>
                                    {paper.pdf_filename && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPdfModal({
                                              filename: paper.pdf_filename!,
                                              title: t(lang, paper.title_hi, paper.title_en),
                                            })
                                          }
                                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#14284C] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:bg-[#1E3766]"
                                        >
                                          <Eye className="h-3.5 w-3.5" /> {t(lang, 'PDF देखें', 'View PDF')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void downloadPdfSecure({
                                              filename: paper.pdf_filename!,
                                              downloadName: `${t(lang, paper.title_hi, paper.title_en)}.pdf`,
                                            }).catch(() => {});
                                          }}
                                          aria-label={t(lang, 'डाउनलोड PDF', 'Download PDF')}
                                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                                        >
                                          <Download className="h-3.5 w-3.5" />
                                        </button>
                                      </>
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
                                {t(lang, paper.answer_hi, paper.answer_en)}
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
                          {yearQuestions.slice(0, 4).map((q) => {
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
        />
      )}
    </div>
  );
}
