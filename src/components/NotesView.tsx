import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Filter,
  FlaskConical,
  HelpCircle,
  Image as ImageIcon,
  Languages,
  List,
  ListChecks,
  Lock,
  Moon,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Type,
  XCircle,
} from 'lucide-react';
import type {
  ChapterItem,
  Language,
  StudyNoteItem,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  extractNoteSectionForLang,
  hasDevanagari,
  pickBilingualTextForLang,
  pickNotePdfFilename,
} from '../lib/langText.ts';
import { auth } from '../firebase.ts';
import { isFirebaseStudentReady, syncNoteBookmarkToFirestore } from '../lib/firestoreSync.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { PdfLibraryView } from './PdfLibraryView.tsx';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  initialSubject?: SubjectId | 'all';
  initialNoteId?: number | null;
  presetNonce?: number;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

interface SubjectCountRow {
  subject: SubjectId;
  total: number;
  verified_count: number;
}

type ReaderTheme = 'dark' | 'light';
type FontScale = 'sm' | 'base' | 'lg' | 'xl';

type NoteSectionKey =
  | 'all'
  | 'introduction'
  | 'definitions'
  | 'mathsSolutions'
  | 'scienceBox'
  | 'shortAnswers'
  | 'longAnswers'
  | 'importantQuestions'
  | 'mcqs'
  | 'summary';

interface ChapterQuizState {
  active: boolean;
  submitted: boolean;
  answers: Record<number, 'A' | 'B' | 'C' | 'D'>;
}

const FONT_SCALES: FontScale[] = ['sm', 'base', 'lg', 'xl'];

const FONT_BODY_CLASS: Record<FontScale, string> = {
  sm: 'text-xs leading-6',
  base: 'text-sm leading-7',
  lg: 'text-base leading-8',
  xl: 'text-lg leading-9',
};

const FONT_HEADING_CLASS: Record<FontScale, string> = {
  sm: 'text-xs',
  base: 'text-sm',
  lg: 'text-base',
  xl: 'text-lg',
};

const FONT_LABEL: Record<FontScale, { hi: string; en: string }> = {
  sm: { hi: 'छोटा', en: 'Small' },
  base: { hi: 'सामान्य', en: 'Medium' },
  lg: { hi: 'बड़ा', en: 'Large' },
  xl: { hi: 'बहुत बड़ा', en: 'XL' },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const THEME_STORAGE_KEY = 'topper_notes_reader_theme';
const FONT_STORAGE_KEY = 'topper_notes_reader_font';

function readStoredTheme(): ReaderTheme {
  try {
    const val = window.sessionStorage.getItem(THEME_STORAGE_KEY);
    return val === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function readStoredFont(): FontScale {
  try {
    const val = window.sessionStorage.getItem(FONT_STORAGE_KEY) as FontScale | null;
    return val && FONT_SCALES.includes(val) ? val : 'base';
  } catch {
    return 'base';
  }
}

function parseStepLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function NotesView({
  lang,
  subjects = SUBJECTS,
  user,
  initialSubject = 'all',
  initialNoteId = null,
  presetNonce = 0,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  const [activeMode, setActiveMode] = useState<'chapter_notes' | 'pdf_library'>('chapter_notes');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(initialSubject);
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>('all');
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | '1' | '0'>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [mobileChapterDrawerOpen, setMobileChapterDrawerOpen] = useState(false);

  // Reader UX preferences: Light/Dark mode + Adjustable Text Size + Notes Language Switch
  const [readerTheme, setReaderTheme] = useState<ReaderTheme>(readStoredTheme);
  const [fontScale, setFontScale] = useState<FontScale>(readStoredFont);
  const [noteLangMode, setNoteLangMode] = useState<'both' | 'hi' | 'en'>(() =>
    lang === 'en' ? 'en' : 'hi'
  );
  useEffect(() => {
    setNoteLangMode(lang === 'en' ? 'en' : 'hi');
  }, [lang]);

  const [notes, setNotes] = useState<StudyNoteItem[]>([]);
  const [subjectCounts, setSubjectCounts] = useState<SubjectCountRow[]>([]);
  const [bookmarkedCount, setBookmarkedCount] = useState(0);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [expandedNoteId, setExpandedNoteId] = useState<number | null>(initialNoteId);
  const [activeSectionByNote, setActiveSectionByNote] = useState<Record<number, NoteSectionKey>>({});
  const [revealedMcqKey, setRevealedMcqKey] = useState<Record<string, boolean>>({});
  const [pickedMcqOption, setPickedMcqOption] = useState<Record<string, string>>({});
  const [chapterQuizByNote, setChapterQuizByNote] = useState<Record<number, ChapterQuizState>>({});
  const [brokenDiagramIds, setBrokenDiagramIds] = useState<Record<number, boolean>>({});
  const [busyBookmarkId, setBusyBookmarkId] = useState<number | null>(null);
  const [pdfModal, setPdfModal] = useState<{ filename: string; title: string } | null>(null);

  const isLight = readerTheme === 'light';
  const bodyFontCls = FONT_BODY_CLASS[fontScale];
  const headingFontCls = FONT_HEADING_CLASS[fontScale];

  useEffect(() => {
    try {
      window.sessionStorage.setItem(THEME_STORAGE_KEY, readerTheme);
    } catch {
      // ignore storage errors
    }
  }, [readerTheme]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(FONT_STORAGE_KEY, fontScale);
    } catch {
      // ignore storage errors
    }
  }, [fontScale]);

  useEffect(() => {
    setSelectedSubject(initialSubject);
    setSelectedChapterId('all');
    if (initialNoteId) {
      setActiveMode('chapter_notes');
      setExpandedNoteId(initialNoteId);
    }
  }, [initialSubject, initialNoteId, presetNonce]);

  const loadChapters = useCallback(async () => {
    try {
      const res = await apiRequest<{ chapters: ChapterItem[] }>('/api/chapters');
      setChapters(res.chapters || []);
    } catch {
      setChapters([]);
    }
  }, []);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const params = new URLSearchParams();
      if (selectedSubject !== 'all') params.set('subject', selectedSubject);
      if (selectedChapterId !== 'all') params.set('chapterId', String(selectedChapterId));
      if (verifiedFilter !== 'all') params.set('verified', verifiedFilter);
      if (bookmarkedOnly) params.set('bookmarked', '1');
      if (appliedSearch.trim().length >= 2) params.set('q', appliedSearch.trim());

      const qs = params.toString();
      const res = await apiRequest<{
        notes: StudyNoteItem[];
        subjectCounts: SubjectCountRow[];
        bookmarkedCount: number;
      }>(`/api/notes${qs ? `?${qs}` : ''}`);

      const loaded = res.notes || [];
      setNotes(loaded);
      setSubjectCounts(res.subjectCounts || []);
      setBookmarkedCount(res.bookmarkedCount ?? 0);

      if (initialNoteId && loaded.some((n) => n.id === initialNoteId)) {
        setExpandedNoteId(initialNoteId);
      } else if (loaded.length > 0 && !loaded.some((n) => n.id === expandedNoteId)) {
        setExpandedNoteId(loaded[0].id);
      }
    } catch (err: any) {
      setLoadError(err?.message || t(lang, 'नोट्स लोड करने में समस्या आई।', 'Failed to load study notes.'));
    } finally {
      setLoading(false);
    }
  }, [selectedSubject, selectedChapterId, verifiedFilter, bookmarkedOnly, appliedSearch, lang, initialNoteId]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes, user?.id, user?.subscription_status, user?.role]);

  const chaptersForSubject = useMemo(
    () => (selectedSubject === 'all' ? chapters : chapters.filter((c) => c.subject_id === selectedSubject)),
    [chapters, selectedSubject]
  );

  const filteredChaptersForSidebar = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return chaptersForSubject;
    return chaptersForSubject.filter((ch) => {
      const num = String(ch.chapter_number);
      const hi = (ch.title_hi || '').toLowerCase();
      const en = (ch.title_en || '').toLowerCase();
      const subName = SUBJECT_MAP[ch.subject_id]?.name_hi.toLowerCase() || '';
      const subNameEn = SUBJECT_MAP[ch.subject_id]?.name_en.toLowerCase() || '';
      return num.includes(q) || hi.includes(q) || en.includes(q) || subName.includes(q) || subNameEn.includes(q);
    });
  }, [chaptersForSubject, searchText]);

  const countBySubject = useMemo(() => {
    const map: Record<string, SubjectCountRow> = {};
    for (const row of subjectCounts) {
      map[row.subject] = row;
    }
    return map;
  }, [subjectCounts]);

  const totalPublishedNotes = useMemo(
    () => subjectCounts.reduce((acc, row) => acc + (row.total || 0), 0),
    [subjectCounts]
  );

  const totalVerifiedNotes = useMemo(
    () => subjectCounts.reduce((acc, row) => acc + (row.verified_count || 0), 0),
    [subjectCounts]
  );

  const handleStepFont = (delta: -1 | 1) => {
    const idx = FONT_SCALES.indexOf(fontScale);
    const next = Math.min(FONT_SCALES.length - 1, Math.max(0, idx + delta));
    setFontScale(FONT_SCALES[next]);
  };

  const handleToggleBookmark = async (note: StudyNoteItem) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin') return;

    const nextBookmarked = !note.bookmarked;
    setBusyBookmarkId(note.id);
    try {
      await apiRequest('/api/notes/bookmark', {
        method: 'POST',
        body: JSON.stringify({ noteId: note.id, bookmarked: nextBookmarked }),
      });

      setNotes((prev) =>
        prev.map((item) => (item.id === note.id ? { ...item, bookmarked: nextBookmarked } : item))
      );
      setBookmarkedCount((prev) => Math.max(0, prev + (nextBookmarked ? 1 : -1)));

      if (isFirebaseStudentReady(auth.currentUser) && auth.currentUser) {
        void syncNoteBookmarkToFirestore({
          uid: auth.currentUser.uid,
          noteId: note.id,
          subject: note.subject,
          bookmarked: nextBookmarked,
        }).catch(() => {});
      }
    } catch {
      // ignore transient error
    } finally {
      setBusyBookmarkId(null);
    }
  };

  const getActiveSection = (noteId: number): NoteSectionKey => activeSectionByNote[noteId] || 'all';

  const getSectionTabsForNote = (note: StudyNoteItem): { key: NoteSectionKey; hi: string; en: string }[] => {
    const tabs: { key: NoteSectionKey; hi: string; en: string }[] = [
      { key: 'all', hi: 'सभी खंड', en: 'All Sections' },
      { key: 'introduction', hi: '1. परिचय व व्याख्या', en: '1. Explanation' },
      { key: 'definitions', hi: '2. परिभाषाएँ', en: '2. Definitions' },
    ];
    if (note.subject === 'maths' || Boolean(note.mathsSolutions?.trim())) {
      tabs.push({ key: 'mathsSolutions', hi: 'गणित चरणबद्ध हल', en: 'Step-by-Step Solutions' });
    }
    if (
      note.subject === 'science' ||
      Boolean(note.scienceFormulas?.trim()) ||
      Boolean(note.scienceDiagrams?.trim()) ||
      Boolean(note.diagramImageUrl?.trim())
    ) {
      tabs.push({ key: 'scienceBox', hi: 'सूत्र व चित्र', en: 'Formulas & Diagrams' });
    }
    tabs.push(
      { key: 'shortAnswers', hi: 'लघु उत्तरीय', en: 'Short Q&A' },
      { key: 'longAnswers', hi: 'दीर्घ उत्तरीय', en: 'Long Q&A' },
      { key: 'importantQuestions', hi: 'महत्वपूर्ण प्रश्न', en: 'Important Qs' },
      { key: 'mcqs', hi: 'अध्याय MCQ टेस्ट', en: 'Chapter MCQ Test' },
      { key: 'summary', hi: 'अध्याय सारांश', en: 'Summary' }
    );
    return tabs;
  };

  const startChapterQuiz = (noteId: number) => {
    setChapterQuizByNote((prev) => ({
      ...prev,
      [noteId]: { active: true, submitted: false, answers: {} },
    }));
  };

  const exitChapterQuiz = (noteId: number) => {
    setChapterQuizByNote((prev) => ({
      ...prev,
      [noteId]: { active: false, submitted: false, answers: {} },
    }));
  };

  const pickQuizAnswer = (noteId: number, qIdx: number, letter: 'A' | 'B' | 'C' | 'D') => {
    setChapterQuizByNote((prev) => {
      const cur = prev[noteId] || { active: true, submitted: false, answers: {} };
      if (cur.submitted) return prev;
      return {
        ...prev,
        [noteId]: {
          ...cur,
          answers: { ...cur.answers, [qIdx]: letter },
        },
      };
    });
  };

  const submitChapterQuiz = (noteId: number) => {
    setChapterQuizByNote((prev) => {
      const cur = prev[noteId] || { active: true, submitted: false, answers: {} };
      return {
        ...prev,
        [noteId]: { ...cur, submitted: true },
      };
    });
  };

  const handleSelectChapterFromList = (ch: ChapterItem) => {
    setSelectedSubject(ch.subject_id);
    setSelectedChapterId(ch.id);
    setMobileChapterDrawerOpen(false);
  };

  const navigateAdjacentChapter = (note: StudyNoteItem, direction: -1 | 1) => {
    if (!note.chapter_id) return;
    const sameSubjectChapters = chapters
      .filter((c) => c.subject_id === note.subject)
      .sort((a, b) => a.chapter_number - b.chapter_number);
    const curIdx = sameSubjectChapters.findIndex((c) => c.id === note.chapter_id);
    if (curIdx < 0) return;
    const target = sameSubjectChapters[curIdx + direction];
    if (!target) return;
    setSelectedSubject(target.subject_id);
    setSelectedChapterId(target.id);
  };

  // Surface token helpers for clean Light vs Dark reading modes
  const surfaceShell = isLight
    ? 'rounded-3xl border border-[#E5DFD2] bg-[#FAF8F2] p-4 sm:p-6 text-[#111827] shadow-sm'
    : 'space-y-6';
  const cardBg = isLight
    ? 'border-[#E2DACB] bg-white text-[#111827]'
    : 'border-[#1E3766] bg-[#0B1830] text-[#F4F1E8]';
  const subCardBg = isLight
    ? 'border-[#E6DFD0] bg-[#F7F4EC] text-[#1F2937]'
    : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6]';
  const mutedText = isLight ? 'text-[#525A6B]' : 'text-[#959BB0]';
  const bodyText = isLight ? 'text-[#1F2937]' : 'text-[#E6E2D6]';
  const accentHeading = isLight ? 'text-[#9A6700]' : 'text-[#E8BE59]';
  const inputBg = isLight
    ? 'border-[#D6CEBC] bg-white text-[#111827] placeholder-[#6B7280] focus:border-[#B45309]'
    : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E]';

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'UP BOARD CLASS 10 TOPPER · सत्र 2026-27 अध्यायवार अध्ययन सामग्री', 'UP BOARD CLASS 10 TOPPER · Session 2026-27 Chapter-Wise Study Material')}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
            {t(lang, 'अध्यायवार नोट्स एवं अध्ययन सामग्री', 'CHAPTER-WISE STUDY MATERIAL & NOTES')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-[#C7C4B8]">
            {t(
              lang,
              'सभी 6 विषयों की संपूर्ण अध्याय सूची, सरल हिन्दी व अंग्रेज़ी व्याख्या, गणित चरणबद्ध हल, विज्ञान सूत्र व चित्र, लघु/दीर्घ/महत्वपूर्ण प्रश्नोत्तर और अध्याय MCQ टेस्ट।',
              'Complete chapter index for all 6 subjects with easy Hindi & English explanations, Maths step-by-step solutions, Science formulas & diagrams, short/long/important Q&As, and chapter MCQ tests.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D9A93E]/40 bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C] whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t(lang, 'एडमिन Notes प्रबंधन', 'Admin Notes Manager')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2-Tab Switcher: Chapter Study Material vs PDF Notes Library */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-2">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <button
            type="button"
            onClick={() => setActiveMode('chapter_notes')}
            className={`inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              activeMode === 'chapter_notes'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>{t(lang, 'अध्यायवार नोट्स रीडर', 'Chapter Notes Reader')}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('pdf_library')}
            className={`inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              activeMode === 'pdf_library'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{t(lang, 'PDF नोट्स लाइब्रेरी', 'PDF Notes Library')}</span>
          </button>
        </div>

        {/* Reading UX Toolbar: Adjustable Text Size + Light / Dark Mode */}
        {activeMode === 'chapter_notes' && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end border-t border-[#1E3766] pt-2 sm:border-t-0 sm:pt-0">
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-2 py-1"
              aria-label={t(lang, 'अक्षर आकार नियंत्रक', 'Text Size Controls')}
            >
              <Type className="h-3.5 w-3.5 text-[#E8BE59] ml-1" />
              <button
                type="button"
                onClick={() => handleStepFont(-1)}
                disabled={fontScale === 'sm'}
                title={t(lang, 'अक्षर छोटा करें', 'Decrease text size')}
                className="min-h-[32px] min-w-[32px] rounded-lg px-2 text-xs font-bold text-[#F4F1E8] hover:bg-[#14284C] disabled:opacity-35"
              >
                A-
              </button>
              <span className="px-1.5 text-[11px] font-semibold text-[#F6DC8C] min-w-[54px] text-center">
                {t(lang, FONT_LABEL[fontScale].hi, FONT_LABEL[fontScale].en)}
              </span>
              <button
                type="button"
                onClick={() => handleStepFont(1)}
                disabled={fontScale === 'xl'}
                title={t(lang, 'अक्षर बड़ा करें', 'Increase text size')}
                className="min-h-[32px] min-w-[32px] rounded-lg px-2 text-xs font-bold text-[#F4F1E8] hover:bg-[#14284C] disabled:opacity-35"
              >
                A+
              </button>
            </div>

            {/* Compact Notes Hindi / English Switch */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-[#1E3766] bg-[#071124] p-1"
              role="group"
              aria-label={t(lang, 'नोट्स भाषा बदलें', 'Switch notes language')}
            >
              <button
                type="button"
                onClick={() => setNoteLangMode('hi')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  noteLangMode === 'hi'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                हिंदी
              </button>
              <button
                type="button"
                onClick={() => setNoteLangMode('en')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  noteLangMode === 'en'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setNoteLangMode('both')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-bold transition-colors ${
                  noteLangMode === 'both'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'दोनों', 'Both')}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setReaderTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                isLight
                  ? 'border-[#D9A93E] bg-[#FAF8F2] text-[#111827] hover:bg-white'
                  : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C] hover:border-[#D9A93E]'
              }`}
            >
              {isLight ? <Moon className="h-4 w-4 text-[#1E3A8A]" /> : <Sun className="h-4 w-4 text-[#E8BE59]" />}
              <span>
                {isLight
                  ? t(lang, 'डार्क मोड', 'Dark Mode')
                  : t(lang, 'लाइट रीडिंग मोड', 'Light Mode')}
              </span>
            </button>
          </div>
        )}
      </div>

      {activeMode === 'pdf_library' ? (
        <PdfLibraryView
          lang={lang}
          subjects={subjects}
          user={user}
          initialSubject={selectedSubject}
          onOpenSubscription={onOpenSubscription}
          onOpenAuth={onOpenAuth}
          onOpenAdmin={onOpenAdmin}
        />
      ) : (
        <div className={surfaceShell}>
          <div className="space-y-6">
            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-[11px] font-semibold ${mutedText}`}>
                  {t(lang, 'कुल अध्याय (सभी 6 विषय)', 'Total Syllabus Chapters')}
                </p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold">
                  {chapters.length > 0 ? chapters.length : 'Loading...'}
                </p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>
                  {t(lang, '6 विषय · सत्र 2026-27', '6 Subjects · Session 2026-27')}
                </p>
              </div>

              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-[11px] font-semibold ${mutedText}`}>
                  {t(lang, 'प्रकाशित अध्याय नोट्स', 'Published Study Notes')}
                </p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold">{totalPublishedNotes}</p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>
                  <span className={isLight ? 'font-semibold text-emerald-700' : 'font-semibold text-emerald-300'}>
                    {totalVerifiedNotes} Verified
                  </span>
                  {' · '}
                  <span className={isLight ? 'text-sky-700' : 'text-sky-300'}>
                    {Math.max(0, totalPublishedNotes - totalVerifiedNotes)} Sample
                  </span>
                </p>
              </div>

              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-[11px] font-semibold ${mutedText}`}>
                  {t(lang, 'बुकमार्क किए गए नोट्स', 'Bookmarked Notes')}
                </p>
                <p className={`mt-1 font-mono-tabular text-2xl font-bold ${accentHeading}`}>{bookmarkedCount}</p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>
                  {user
                    ? t(lang, 'त्वरित रिवीजन हेतु सहेजे गए', 'Saved for quick revision')
                    : t(lang, 'बुकमार्क हेतु लॉगिन करें', 'Login to save bookmarks')}
                </p>
              </div>

              <div className={`rounded-2xl border p-4 ${cardBg}`}>
                <p className={`text-[11px] font-semibold ${mutedText}`}>
                  {t(lang, 'रीडिंग सेटिंग्स', 'Reader Preferences')}
                </p>
                <p className={`mt-1 text-base font-bold ${accentHeading}`}>
                  {isLight ? t(lang, 'लाइट पेपर मोड', 'Light Paper Mode') : t(lang, 'डार्क नेवी मोड', 'Dark Navy Mode')}
                </p>
                <p className={`mt-1 text-[11px] ${mutedText}`}>
                  {t(lang, 'अक्षर आकार:', 'Text Size:')} {t(lang, FONT_LABEL[fontScale].hi, FONT_LABEL[fontScale].en)}
                </p>
              </div>
            </div>

            {/* Authenticity Policy Notice */}
            <div
              className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs leading-5 ${
                isLight
                  ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                  : 'border-[#D9A93E]/30 bg-[#0B1830] text-[#C7C4B8]'
              }`}
            >
              <AlertCircle className={`mt-0.5 h-4 w-4 shrink-0 ${isLight ? 'text-amber-700' : 'text-[#E8BE59]'}`} />
              <span>
                {t(
                  lang,
                  'प्रमाणिकता नीति: बिना सत्यापित संदर्भ के किसी भी नोट को आधिकारिक पाठ्यपुस्तक सामग्री नहीं बताया जाता। अभ्यास एवं नमूना सामग्री पर स्पष्ट रूप से "Sample Notes (नमूना नोट्स)" लिखा रहता है।',
                  'Authenticity Policy: Unverified notes are never presented as official textbook content and are clearly marked "Sample Notes".'
                )}
              </span>
            </div>

            {/* 1. Six Subject Selector */}
            <div className="space-y-2">
              <p className={`text-xs font-semibold ${mutedText}`}>
                {t(lang, '1. विषय चुनें (सभी 6 विषय)', '1. Select Subject (All 6 Subjects)')}
              </p>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubject('all');
                    setSelectedChapterId('all');
                  }}
                  className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    selectedSubject === 'all'
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : isLight
                        ? 'border border-[#D6CEBC] bg-white text-[#374151] hover:border-[#B45309]'
                        : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({totalPublishedNotes})
                </button>
                {subjects.map((sub) => {
                  const count = countBySubject[sub.id]?.total ?? 0;
                  const active = selectedSubject === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubject(sub.id);
                        setSelectedChapterId('all');
                      }}
                      className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : isLight
                            ? 'border border-[#D6CEBC] bg-white text-[#374151] hover:border-[#B45309]'
                            : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                      }`}
                    >
                      {t(lang, sub.name_hi, sub.name_en)}{' '}
                      <span className={active ? 'text-[#071124]/80' : mutedText}>({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Search by Chapter Name + Filters */}
            <div className={`space-y-3 rounded-2xl border p-4 ${cardBg}`}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(searchText);
                }}
                className="flex flex-col gap-2.5 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className={`pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${mutedText}`} />
                  <input
                    type="search"
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      if (e.target.value.trim() === '') setAppliedSearch('');
                    }}
                    placeholder={t(
                      lang,
                      'अध्याय के नाम (हिन्दी/English), सूत्र, परिभाषा या प्रश्न खोजें...',
                      'Search by chapter name (Hindi/English), formula, definition, or topic...'
                    )}
                    className={`min-h-[42px] w-full rounded-xl border pl-10 pr-4 text-sm focus:outline-none ${inputBg}`}
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
                >
                  {t(lang, 'खोजें', 'Search')}
                </button>
              </form>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <select
                  value={selectedChapterId}
                  onChange={(e) => setSelectedChapterId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  aria-label={t(lang, 'अध्याय चुनें', 'Filter by Chapter')}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none ${inputBg}`}
                >
                  <option value="all">{t(lang, 'सभी अध्याय (Chapter-wise)', 'All Chapters (Chapter-wise)')}</option>
                  {chaptersForSubject.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {selectedSubject === 'all' ? `[${SUBJECT_MAP[ch.subject_id]?.name_hi}] ` : ''}
                      {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                    </option>
                  ))}
                </select>

                <select
                  value={verifiedFilter}
                  onChange={(e) => setVerifiedFilter(e.target.value as 'all' | '1' | '0')}
                  aria-label={t(lang, 'प्रमाणिकता श्रेणी', 'Filter by Authenticity')}
                  className={`min-h-[42px] rounded-xl border px-3 text-xs focus:outline-none ${inputBg}`}
                >
                  <option value="all">{t(lang, 'सभी नोट्स (सत्यापित + नमूना)', 'All Notes (Verified + Sample)')}</option>
                  <option value="1">{t(lang, 'केवल सत्यापित नोट्स (Verified)', 'Verified Study Notes Only')}</option>
                  <option value="0">{t(lang, 'केवल Sample Notes (नमूना नोट्स)', 'Sample Notes Only')}</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    if (!user && !bookmarkedOnly) {
                      onOpenAuth();
                      return;
                    }
                    setBookmarkedOnly((prev) => !prev);
                  }}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    bookmarkedOnly
                      ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                      : isLight
                        ? 'border-[#D6CEBC] bg-[#FAF8F2] text-[#9A6700] hover:border-[#B45309]'
                        : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C] hover:border-[#D9A93E]/60'
                  }`}
                >
                  <Bookmark className="h-4 w-4" />
                  <span>
                    {t(lang, 'केवल बुकमार्क नोट्स', 'Bookmarked Only')} ({bookmarkedCount})
                  </span>
                </button>
              </div>
            </div>

            {loadError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
                {loadError}
              </div>
            )}

            {/* Mobile Chapter Directory Toggle */}
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setMobileChapterDrawerOpen((prev) => !prev)}
                className={`flex w-full min-h-[44px] items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-bold ${cardBg}`}
              >
                <span className="inline-flex items-center gap-2">
                  <List className={`h-4 w-4 ${accentHeading}`} />
                  <span>
                    {t(lang, 'संपूर्ण अध्याय सूची देखें', 'Browse Complete Chapter List')} (
                    {filteredChaptersForSidebar.length})
                  </span>
                </span>
                {mobileChapterDrawerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            {/* 2-Column Reading Workspace: Complete Chapter List Sidebar + Notes Reader */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[290px_minmax(0,1fr)] items-start">
              {/* Complete Chapter Index Sidebar */}
              <aside
                className={`${
                  mobileChapterDrawerOpen ? 'block' : 'hidden'
                } lg:block lg:sticky lg:top-20 rounded-2xl border p-3.5 ${cardBg}`}
              >
                <div className="flex items-center justify-between border-b pb-2.5 mb-2.5 border-current/10">
                  <div>
                    <h2 className={`text-xs font-bold uppercase tracking-wide ${accentHeading}`}>
                      {selectedSubject === 'all'
                        ? t(lang, 'संपूर्ण अध्याय सूची (6 विषय)', 'Complete Chapter List')
                        : `${t(lang, SUBJECT_MAP[selectedSubject].name_hi, SUBJECT_MAP[selectedSubject].name_en)} — ${t(lang, 'अध्याय सूची', 'Chapters')}`}
                    </h2>
                    <p className={`text-[11px] ${mutedText}`}>
                      {filteredChaptersForSidebar.length} {t(lang, 'अध्याय उपलब्ध', 'chapters listed')}
                    </p>
                  </div>
                  {selectedChapterId !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedChapterId('all')}
                      className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                        isLight ? 'bg-amber-100 text-amber-900' : 'bg-[#14284C] text-[#F6DC8C]'
                      }`}
                    >
                      {t(lang, 'सभी', 'All')}
                    </button>
                  )}
                </div>

                <div className="max-h-[460px] lg:max-h-[65vh] space-y-1.5 overflow-y-auto pr-1">
                  {filteredChaptersForSidebar.length === 0 ? (
                    <p className={`py-6 text-center text-xs ${mutedText}`}>
                      {t(lang, 'खोज से मिलता कोई अध्याय नहीं मिला।', 'No matching chapters found.')}
                    </p>
                  ) : (
                    filteredChaptersForSidebar.map((ch) => {
                      const active = selectedChapterId === ch.id;
                      const subMeta = SUBJECT_MAP[ch.subject_id];
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => handleSelectChapterFromList(ch)}
                          className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                            active
                              ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                              : isLight
                                ? 'border-[#ECE6D8] bg-[#FAF8F2] text-[#111827] hover:border-[#B45309]/50 hover:bg-amber-50/50'
                                : 'border-[#1E3766]/70 bg-[#071124]/80 text-[#E6E2D6] hover:border-[#D9A93E]/50 hover:bg-[#102347]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`font-mono-tabular text-[11px] font-bold shrink-0 ${
                                active ? 'text-[#071124]' : accentHeading
                              }`}
                            >
                              {selectedSubject === 'all' ? `${subMeta?.name_hi} · ` : ''}
                              Ch.{ch.chapter_number}
                            </span>
                            {ch.marks_weightage && (
                              <span
                                className={`text-[10px] font-bold shrink-0 ${
                                  active ? 'text-[#071124]/80' : isLight ? 'text-amber-700' : 'text-[#F6DC8C]'
                                }`}
                              >
                                {ch.marks_weightage}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-semibold leading-snug">{ch.title_hi}</p>
                          {ch.title_en && ch.title_en !== ch.title_hi && (
                            <p className={`mt-0.5 text-[11px] leading-tight ${active ? 'text-[#071124]/80' : mutedText}`}>
                              {ch.title_en}
                            </p>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* Main Notes Reader Stream */}
              <div className="min-w-0 space-y-5">
                {loading ? (
                  <div className={`rounded-2xl border p-12 text-center text-sm ${cardBg}`}>
                    {t(lang, 'अध्यायवार नोट्स लोड हो रहे हैं...', 'Loading chapter-wise study notes...')}
                  </div>
                ) : notes.length === 0 ? (
                  <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardBg}`}>
                    <Filter className={`mx-auto h-9 w-9 ${accentHeading}`} />
                    <h2 className="text-lg font-bold">
                      {bookmarkedOnly
                        ? t(lang, 'अभी कोई नोट बुकमार्क नहीं किया गया है', 'No Bookmarked Notes Yet')
                        : t(
                            lang,
                            'चयनित विषय/अध्याय के लिए अभी कोई प्रकाशित नोट्स उपलब्ध नहीं हैं',
                            'No Published Notes Available for Selected Subject / Chapter Yet'
                          )}
                    </h2>
                    <p className={`mx-auto max-w-xl text-xs leading-6 ${mutedText}`}>
                      {t(
                        lang,
                        'एडमिन पैनल के "Notes प्रबंधन" टैब से सभी 6 विषयों के अध्यायवार नोट्स, गणित के चरणबद्ध हल, विज्ञान के सूत्र/चित्र, MCQ और PDF प्रकाशित किए जा सकते हैं।',
                        'Admin can publish chapter-wise notes, Maths step-by-step solutions, Science formulas & diagrams, MCQs, and PDFs from Admin Panel → Notes Management.'
                      )}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      {(selectedSubject !== 'all' ||
                        selectedChapterId !== 'all' ||
                        verifiedFilter !== 'all' ||
                        bookmarkedOnly ||
                        appliedSearch) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubject('all');
                            setSelectedChapterId('all');
                            setVerifiedFilter('all');
                            setBookmarkedOnly(false);
                            setSearchText('');
                            setAppliedSearch('');
                          }}
                          className={`min-h-[40px] rounded-xl border px-4 py-2 text-xs font-semibold ${subCardBg}`}
                        >
                          {t(lang, 'सभी फ़िल्टर रीसेट करें', 'Reset All Filters')}
                        </button>
                      )}
                      {user?.role === 'admin' && (
                        <button
                          type="button"
                          onClick={onOpenAdmin}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>{t(lang, 'एडमिन पैनल से नोट्स जोड़ें', 'Add Notes in Admin Panel')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  notes.map((note) => {
                    const sub = SUBJECT_MAP[note.subject];
                    const isExpanded = expandedNoteId === note.id;
                    const activeSection = getActiveSection(note.id);
                    const isHindiOnly = note.subject === 'hindi';
                    const effNoteLangMode = isHindiOnly ? 'hi' : noteLangMode;
                    const effectiveNotePdf = pickNotePdfFilename(
                      note.pdf_filename,
                      effNoteLangMode === 'en' ? 'en' : lang
                    );
                    const hasPdf = Boolean(effectiveNotePdf && !note.locked);
                    const displayChapterTitle = isHindiOnly
                      ? note.chapter
                      : noteLangMode === 'en'
                        ? note.chapter_title_en || (!hasDevanagari(note.chapter) ? note.chapter : `Chapter ${note.chapter_number || ''}`)
                        : note.chapter;
                    const displayNoteTitle = isHindiOnly
                      ? note.title
                      : noteLangMode === 'en'
                        ? note.chapter_title_en
                          ? `${note.chapter_number ? `Chapter ${note.chapter_number}: ` : ''}${note.chapter_title_en}`
                          : !hasDevanagari(note.title)
                            ? note.title
                            : `${note.chapter_number ? `Chapter ${note.chapter_number}: ` : ''}${displayChapterTitle}`
                        : note.title;
                    const sectionTabs = getSectionTabsForNote(note);
                    const quizState = chapterQuizByNote[note.id] || {
                      active: false,
                      submitted: false,
                      answers: {},
                    };
                    const mathsSteps = note.mathsSolutions
                      ? parseStepLines(extractNoteSectionForLang(note.mathsSolutions, effNoteLangMode))
                      : [];

                    // Compute prev/next chapter availability for smooth navigation
                    const subjChapters = chapters
                      .filter((c) => c.subject_id === note.subject)
                      .sort((a, b) => a.chapter_number - b.chapter_number);
                    const curChIdx = note.chapter_id
                      ? subjChapters.findIndex((c) => c.id === note.chapter_id)
                      : -1;
                    const prevChapter = curChIdx > 0 ? subjChapters[curChIdx - 1] : null;
                    const nextChapter =
                      curChIdx >= 0 && curChIdx < subjChapters.length - 1 ? subjChapters[curChIdx + 1] : null;

                    // Quiz score calculation when submitted
                    const quizCorrectCount = note.mcqs.reduce(
                      (acc, m, idx) => acc + (quizState.answers[idx] === m.correctAnswer ? 1 : 0),
                      0
                    );
                    const quizAnsweredCount = Object.keys(quizState.answers).length;
                    const quizWrongCount = Math.max(0, quizAnsweredCount - quizCorrectCount);
                    const quizPercent =
                      note.mcqs.length > 0 ? Math.round((quizCorrectCount / note.mcqs.length) * 100) : 0;

                    return (
                      <article
                        key={note.id}
                        className={`overflow-hidden rounded-2xl border transition-colors ${cardBg}`}
                      >
                        {/* Note Card Header */}
                        <div className="p-4 sm:p-6">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className={`flex flex-wrap items-center gap-2 text-xs ${mutedText}`}>
                                <span className={`font-bold ${accentHeading}`}>
                                  {t(lang, sub.name_hi, sub.name_en)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold">
                                  {!isHindiOnly && note.chapter_number ? `Ch.${note.chapter_number}: ` : ''}
                                  {displayChapterTitle}
                                </span>
                                {!isHindiOnly &&
                                  noteLangMode !== 'en' &&
                                  note.chapter_title_en &&
                                  note.chapter_title_en !== note.chapter && (
                                    <span className="text-[11px]">({note.chapter_title_en})</span>
                                  )}
                                <span aria-hidden="true">·</span>
                                {note.verified ? (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                      isLight
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-emerald-950/60 text-emerald-300'
                                    }`}
                                  >
                                    <ShieldCheck className="h-3 w-3" />
                                    {t(lang, 'सत्यापित नोट्स', 'Verified Notes')}
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                      isLight ? 'bg-sky-100 text-sky-800' : 'bg-sky-950/60 text-sky-300'
                                    }`}
                                  >
                                    <Sparkles className="h-3 w-3" />
                                    {t(lang, 'Sample Notes (नमूना नोट्स)', 'Sample Notes')}
                                  </span>
                                )}
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                    note.locked
                                      ? isLight
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-[#D9A93E]/15 text-[#F6DC8C]'
                                      : isLight
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-emerald-500/15 text-emerald-300'
                                  }`}
                                >
                                  {note.locked ? t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49') : t(lang, 'निःशुल्क', 'Free')}
                                </span>
                              </div>

                              <h2 className="text-lg font-bold sm:text-xl leading-snug">{displayNoteTitle}</h2>
                              {note.source && (
                                <p className={`text-[11px] ${mutedText}`}>
                                  {t(lang, 'स्रोत / संदर्भ:', 'Source / Reference:')} {note.source}
                                </p>
                              )}
                            </div>

                            {/* Card Action Bar */}
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {user?.role !== 'admin' && (
                                <button
                                  type="button"
                                  disabled={busyBookmarkId === note.id}
                                  onClick={() => void handleToggleBookmark(note)}
                                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                                    note.bookmarked
                                      ? isLight
                                        ? 'border-amber-500 bg-amber-100 text-amber-900'
                                        : 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                                      : subCardBg
                                  }`}
                                >
                                  {note.bookmarked ? (
                                    <BookmarkCheck className={`h-4 w-4 ${accentHeading}`} />
                                  ) : (
                                    <Bookmark className="h-4 w-4" />
                                  )}
                                  <span>
                                    {note.bookmarked
                                      ? t(lang, 'बुकमार्क सेव्ड', 'Bookmarked')
                                      : t(lang, 'बुकमार्क', 'Bookmark')}
                                  </span>
                                </button>
                              )}

                              {hasPdf && effectiveNotePdf && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: effectiveNotePdf,
                                      title: `${displayNoteTitle} (${displayChapterTitle})`,
                                    })
                                  }
                                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${subCardBg}`}
                                >
                                  <FileText className={`h-4 w-4 ${accentHeading}`} />
                                  <span>{t(lang, 'PDF पढ़ें', 'View PDF')}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${subCardBg}`}
                              >
                                <BookOpen className={`h-4 w-4 ${accentHeading}`} />
                                <span>
                                  {isExpanded
                                    ? t(lang, 'संक्षिप्त करें', 'Collapse')
                                    : t(lang, 'पूरे नोट्स पढ़ें', 'Read Full Notes')}
                                </span>
                                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Expanded Reader Body OR Premium Gate */}
                        {isExpanded && (
                          <div
                            className={`border-t p-4 sm:p-6 ${
                              isLight
                                ? 'border-[#E6DFD0] bg-[#FAF8F2]/80'
                                : 'border-[#1E3766] bg-[#071124]/60'
                            }`}
                          >
                            {note.locked ? (
                              <div className={`flex flex-col items-center gap-4 rounded-2xl border p-6 text-center ${cardBg}`}>
                                <Lock className={`h-8 w-8 ${accentHeading}`} />
                                <div className="space-y-2">
                                  <h3 className="text-base font-bold">
                                    {t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}
                                  </h3>
                                  {note.introduction && (
                                    <p className={`max-w-lg text-xs leading-5 line-clamp-2 ${mutedText}`}>
                                      {note.introduction}
                                    </p>
                                  )}
                                  <p className={`max-w-lg text-xs leading-5 ${mutedText}`}>
                                    {t(
                                      lang,
                                      'हर विषय का सिर्फ Chapter 1 FREE है। बाकी सभी Chapter के पूरे Notes और PDF ₹49 Premium में तुरंत खुलते हैं।',
                                      'Only Chapter 1 is FREE per subject. Unlock full notes and PDFs for all remaining chapters in the ₹49 Premium plan.'
                                    )}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-3">
                                  {!user ? (
                                    <button
                                      type="button"
                                      onClick={onOpenAuth}
                                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <span>{t(lang, 'छात्र लॉगिन / साइनअप करें', 'Student Login / Sign Up')}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={onOpenSubscription}
                                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                    >
                                      <Crown className="h-4 w-4" />
                                      <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-5">
                                {/* Section Jump Navigation Strip */}
                                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                  {sectionTabs.map((sec) => {
                                    const selected = activeSection === sec.key;
                                    const countSuffix =
                                      sec.key === 'mcqs' && note.mcqs.length > 0 ? ` (${note.mcqs.length})` : '';
                                    return (
                                      <button
                                        key={sec.key}
                                        type="button"
                                        onClick={() =>
                                          setActiveSectionByNote((prev) => ({ ...prev, [note.id]: sec.key }))
                                        }
                                        className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                                          selected
                                            ? 'bg-[#D9A93E] text-[#071124]'
                                            : isLight
                                              ? 'border border-[#D6CEBC] bg-white text-[#374151] hover:border-[#B45309]'
                                              : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                                        }`}
                                      >
                                        {t(lang, sec.hi, sec.en)}
                                        {countSuffix}
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* Section 1: Chapter Notes & Explanation */}
                                {(activeSection === 'all' || activeSection === 'introduction') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766]/40 pb-2.5">
                                      <h3 className={`font-bold ${headingFontCls} ${accentHeading}`}>
                                        {isHindiOnly
                                          ? '1. अध्याय परिचय एवं व्याख्या'
                                          : t(
                                              lang,
                                              '1. अध्याय परिचय एवं व्याख्या (Hindi + English)',
                                              '1. Chapter Explanation (Hindi + English)'
                                            )}
                                      </h3>
                                      {!isHindiOnly && (
                                        <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#1E3766] bg-[#071124] p-0.5 text-[11px]">
                                          <button
                                            type="button"
                                            onClick={() => setNoteLangMode('hi')}
                                            className={`rounded-md px-2 py-1 font-bold ${
                                              noteLangMode === 'hi'
                                                ? 'bg-[#D9A93E] text-[#071124]'
                                                : 'text-[#C7C4B8] hover:text-white'
                                            }`}
                                          >
                                            हिंदी
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setNoteLangMode('en')}
                                            className={`rounded-md px-2 py-1 font-bold ${
                                              noteLangMode === 'en'
                                                ? 'bg-[#D9A93E] text-[#071124]'
                                                : 'text-[#C7C4B8] hover:text-white'
                                            }`}
                                          >
                                            English
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setNoteLangMode('both')}
                                            className={`rounded-md px-2 py-1 font-bold ${
                                              noteLangMode === 'both'
                                                ? 'bg-[#D9A93E] text-[#071124]'
                                                : 'text-[#C7C4B8] hover:text-white'
                                            }`}
                                          >
                                            {t(lang, 'दोनों', 'Both')}
                                          </button>
                                        </div>
                                      )}
                                    </div>

                                    {effNoteLangMode !== 'en' && (
                                      <div>
                                        <h4 className={`text-xs font-bold ${accentHeading}`}>
                                          {isHindiOnly
                                            ? 'सरल हिन्दी नोट्स'
                                            : t(lang, 'सरल हिन्दी व्याख्या (Hindi Notes)', 'Easy Hindi Explanation')}
                                        </h4>
                                        <p className={`mt-1.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                          {note.introduction ||
                                            t(
                                              lang,
                                              'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                              'This section has not been filled yet.'
                                            )}
                                        </p>
                                      </div>
                                    )}

                                    {!isHindiOnly &&
                                      effNoteLangMode !== 'hi' &&
                                      note.englishExplanation &&
                                      note.englishExplanation.trim().length > 0 && (
                                      <div
                                        className={`rounded-xl border p-4 ${
                                          isLight
                                            ? 'border-sky-200 bg-sky-50/70'
                                            : 'border-sky-500/30 bg-sky-950/25'
                                        }`}
                                      >
                                        <h4
                                          className={`flex items-center gap-1.5 font-bold ${headingFontCls} ${
                                            isLight ? 'text-sky-900' : 'text-sky-300'
                                          }`}
                                        >
                                          <Languages className="h-4 w-4" />
                                          <span>English Explanation</span>
                                        </h4>
                                        <p className={`mt-2 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                          {note.englishExplanation}
                                        </p>
                                      </div>
                                    )}
                                  </section>
                                )}

                                {/* Section 2: Important Definitions */}
                                {(activeSection === 'all' || activeSection === 'definitions') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <h3 className={`font-bold ${headingFontCls} ${accentHeading}`}>
                                      {isHindiOnly
                                        ? '2. महत्वपूर्ण परिभाषाएँ एवं मुख्य बिंदु'
                                        : t(lang, '2. महत्वपूर्ण परिभाषाएँ (Important Definitions)', '2. Important Definitions')}
                                    </h3>
                                    <p className={`mt-2.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                      {extractNoteSectionForLang(note.definitions, effNoteLangMode, isHindiOnly ? '' : note.englishExplanation) ||
                                        t(
                                          lang,
                                          'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                          'This section has not been filled yet.'
                                        )}
                                    </p>
                                  </section>
                                )}

                                {/* Mathematics Step-by-Step Solutions Section */}
                                {(note.subject === 'maths' || Boolean(note.mathsSolutions?.trim())) &&
                                  (activeSection === 'all' || activeSection === 'mathsSolutions') && (
                                    <section
                                      className={`rounded-xl border p-4 sm:p-5 ${
                                        isLight
                                          ? 'border-amber-300 bg-amber-50/50'
                                          : 'border-[#D9A93E]/35 bg-[#0B1830]'
                                      }`}
                                    >
                                      <h3 className={`flex items-center gap-1.5 font-bold ${headingFontCls} ${accentHeading}`}>
                                        <Calculator className="h-4 w-4" />
                                        <span>
                                          {t(
                                            lang,
                                            'गणित चरणबद्ध हल (Mathematics Step-by-Step Solutions)',
                                            'Mathematics Step-by-Step Solutions'
                                          )}
                                        </span>
                                      </h3>

                                      {mathsSteps.length === 0 ? (
                                        <p className={`mt-2.5 text-xs ${mutedText}`}>
                                          {t(
                                            lang,
                                            'इस गणित अध्याय के चरणबद्ध हल एडमिन द्वारा जोड़े जा रहे हैं। लघु/दीर्घ उत्तरीय खंड में उदाहरण प्रश्न देखें।',
                                            'Dedicated step-by-step worked examples for this chapter can be added by Admin.'
                                          )}
                                        </p>
                                      ) : (
                                        <div className="mt-3 space-y-2.5">
                                          {mathsSteps.map((stepLine, sIdx) => (
                                            <div
                                              key={sIdx}
                                              className={`flex items-start gap-3 rounded-xl border p-3 ${subCardBg}`}
                                            >
                                              <span className="mt-0.5 inline-flex h-6 min-w-[24px] items-center justify-center rounded-md bg-[#D9A93E] px-1.5 font-mono-tabular text-[11px] font-bold text-[#071124]">
                                                {sIdx + 1}
                                              </span>
                                              <p className={`${bodyFontCls} ${bodyText}`}>{stepLine}</p>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </section>
                                  )}

                                {/* Science Formulas & Diagrams Section */}
                                {(note.subject === 'science' ||
                                  Boolean(note.scienceFormulas?.trim()) ||
                                  Boolean(note.scienceDiagrams?.trim()) ||
                                  Boolean(note.diagramImageUrl?.trim())) &&
                                  (activeSection === 'all' || activeSection === 'scienceBox') && (
                                    <section
                                      className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
                                        isLight
                                          ? 'border-emerald-300 bg-emerald-50/40'
                                          : 'border-emerald-500/30 bg-[#0B1830]'
                                      }`}
                                    >
                                      <h3
                                        className={`flex items-center gap-1.5 font-bold ${headingFontCls} ${
                                          isLight ? 'text-emerald-800' : 'text-emerald-300'
                                        }`}
                                      >
                                        <FlaskConical className="h-4 w-4" />
                                        <span>
                                          {t(
                                            lang,
                                            'विज्ञान सूत्र, समीकरण एवं चित्र (Science Formulas & Diagrams)',
                                            'Science Formulas, Equations & Diagrams'
                                          )}
                                        </span>
                                      </h3>

                                      {note.scienceFormulas && note.scienceFormulas.trim().length > 0 ? (
                                        <div className={`rounded-xl border p-3.5 ${subCardBg}`}>
                                          <p className={`text-xs font-bold uppercase tracking-wide ${accentHeading}`}>
                                            {t(lang, 'प्रमुख सूत्र व समीकरण (Key Formulas & Equations)', 'Key Formulas & Equations')}
                                          </p>
                                          <p className={`mt-2 whitespace-pre-line font-mono ${bodyFontCls} ${bodyText}`}>
                                            {extractNoteSectionForLang(note.scienceFormulas, noteLangMode)}
                                          </p>
                                        </div>
                                      ) : null}

                                      {note.scienceDiagrams && note.scienceDiagrams.trim().length > 0 ? (
                                        <div className={`rounded-xl border p-3.5 ${subCardBg}`}>
                                          <p className={`flex items-center gap-1.5 text-xs font-bold ${accentHeading}`}>
                                            <ImageIcon className="h-3.5 w-3.5" />
                                            <span>{t(lang, 'नामांकित चित्र गाइड (Diagram Guide)', 'Labelled Diagram Guide')}</span>
                                          </p>
                                          <p className={`mt-2 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                            {extractNoteSectionForLang(note.scienceDiagrams, noteLangMode)}
                                          </p>
                                        </div>
                                      ) : null}

                                      {note.diagramImageUrl &&
                                        note.diagramImageUrl.startsWith('https://') &&
                                        !brokenDiagramIds[note.id] && (
                                          <div className={`rounded-xl border p-3 ${subCardBg}`}>
                                            <img
                                              src={note.diagramImageUrl}
                                              alt={`${note.chapter} diagram`}
                                              loading="lazy"
                                              onError={() =>
                                                setBrokenDiagramIds((prev) => ({ ...prev, [note.id]: true }))
                                              }
                                              className="mx-auto max-h-80 w-auto rounded-lg object-contain"
                                            />
                                          </div>
                                        )}

                                      {!note.scienceFormulas?.trim() &&
                                        !note.scienceDiagrams?.trim() &&
                                        !note.diagramImageUrl?.trim() && (
                                          <p className={`text-xs ${mutedText}`}>
                                            {t(
                                              lang,
                                              'इस विज्ञान अध्याय के अतिरिक्त सूत्र व चित्र गाइड एडमिन द्वारा जोड़े जा सकते हैं। मुख्य परिभाषाएँ ऊपर अनुभाग 2 में देखें।',
                                              'Dedicated formulas and diagram notes for this chapter can be added by Admin. Key definitions are listed in Section 2 above.'
                                            )}
                                          </p>
                                        )}
                                    </section>
                                  )}

                                {/* Short Answer Questions */}
                                {(activeSection === 'all' || activeSection === 'shortAnswers') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <h3 className={`font-bold ${headingFontCls} ${accentHeading}`}>
                                      {isHindiOnly
                                        ? 'लघु उत्तरीय प्रश्न'
                                        : t(lang, 'लघु उत्तरीय प्रश्न (Short Answer Questions)', 'Short Answer Questions')}
                                    </h3>
                                    <p className={`mt-2.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                      {extractNoteSectionForLang(note.shortAnswers, effNoteLangMode, isHindiOnly ? '' : note.englishExplanation) ||
                                        t(
                                          lang,
                                          'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                          'This section has not been filled yet.'
                                        )}
                                    </p>
                                  </section>
                                )}

                                {/* Long Answer Questions */}
                                {(activeSection === 'all' || activeSection === 'longAnswers') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <h3 className={`font-bold ${headingFontCls} ${accentHeading}`}>
                                      {isHindiOnly
                                        ? 'दीर्घ उत्तरीय प्रश्न'
                                        : t(lang, 'दीर्घ उत्तरीय प्रश्न (Long Answer Questions)', 'Long Answer Questions')}
                                    </h3>
                                    <p className={`mt-2.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                      {extractNoteSectionForLang(note.longAnswers, effNoteLangMode, isHindiOnly ? '' : note.englishExplanation) ||
                                        t(
                                          lang,
                                          'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                          'This section has not been filled yet.'
                                        )}
                                    </p>
                                  </section>
                                )}

                                {/* Important Questions with Complete Answers */}
                                {(activeSection === 'all' || activeSection === 'importantQuestions') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <h3 className={`flex items-center gap-1.5 font-bold ${headingFontCls} ${accentHeading}`}>
                                      <HelpCircle className="h-4 w-4" />
                                      <span>
                                        {isHindiOnly
                                          ? 'महत्वपूर्ण प्रश्न व संपूर्ण उत्तर'
                                          : t(
                                              lang,
                                              'महत्वपूर्ण प्रश्न व संपूर्ण उत्तर (Important Questions & Answers)',
                                              'Important Questions with Complete Answers'
                                            )}
                                      </span>
                                    </h3>
                                    <p className={`mt-2.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                      {extractNoteSectionForLang(note.importantQuestions, effNoteLangMode, isHindiOnly ? '' : note.englishExplanation) ||
                                        t(
                                          lang,
                                          'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                          'This section has not been filled yet.'
                                        )}
                                    </p>
                                  </section>
                                )}

                                {/* Chapter-wise MCQ Practice & Interactive Quiz Test */}
                                {(activeSection === 'all' || activeSection === 'mcqs') && (
                                  <section className={`space-y-4 rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h3 className={`flex items-center gap-1.5 font-bold ${headingFontCls} ${accentHeading}`}>
                                        <ListChecks className="h-4 w-4" />
                                        <span>
                                          {isHindiOnly
                                            ? 'अध्याय बहुविकल्पीय प्रश्न एवं टेस्ट'
                                            : t(
                                                lang,
                                                'अध्याय बहुविकल्पीय प्रश्न एवं टेस्ट (Chapter-wise MCQ Test)',
                                                'Chapter-wise MCQ Practice & Test'
                                              )}{' '}
                                          ({note.mcqs.length})
                                        </span>
                                      </h3>

                                      {note.mcqs.length > 0 && (
                                        <div className="flex items-center gap-2">
                                          {quizState.active ? (
                                            <button
                                              type="button"
                                              onClick={() => exitChapterQuiz(note.id)}
                                              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold ${subCardBg}`}
                                            >
                                              <span>{t(lang, 'अभ्यास मोड पर लौटें', 'Back to Study Mode')}</span>
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => startChapterQuiz(note.id)}
                                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                            >
                                              <Play className="h-3.5 w-3.5" />
                                              <span>{t(lang, 'अध्याय MCQ टेस्ट शुरू करें', 'Take Chapter MCQ Test')}</span>
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {note.mcqs.length === 0 ? (
                                      <p className={`text-xs ${mutedText}`}>
                                        {t(
                                          lang,
                                          'इस अध्याय नोट में अभी कोई MCQ नहीं जोड़ा गया है।',
                                          'No MCQs added to this chapter note yet.'
                                        )}
                                      </p>
                                    ) : quizState.active ? (
                                      /* Interactive Chapter MCQ Test Mode */
                                      <div className="space-y-4">
                                        {quizState.submitted && (
                                          <div
                                            className={`rounded-xl border p-4 ${
                                              isLight
                                                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                                                : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-100'
                                            }`}
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                              <div>
                                                <p className="text-sm font-bold">
                                                  {t(lang, 'अध्याय MCQ टेस्ट परिणाम', 'Chapter MCQ Test Result')}:{' '}
                                                  <span className="font-mono-tabular">
                                                    {quizCorrectCount}/{note.mcqs.length} ({quizPercent}%)
                                                  </span>
                                                </p>
                                                <p className="mt-1 text-xs opacity-90">
                                                  {t(lang, 'सही:', 'Correct:')} {quizCorrectCount} ·{' '}
                                                  {t(lang, 'गलत:', 'Incorrect:')} {quizWrongCount} ·{' '}
                                                  {t(lang, 'छोड़े गए:', 'Skipped:')}{' '}
                                                  {Math.max(0, note.mcqs.length - quizAnsweredCount)}
                                                </p>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => startChapterQuiz(note.id)}
                                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                              >
                                                <RotateCcw className="h-3.5 w-3.5" />
                                                <span>{t(lang, 'पुनः टेस्ट दें', 'Retake Test')}</span>
                                              </button>
                                            </div>
                                          </div>
                                        )}

                                        {note.mcqs.map((mcq, idx) => {
                                          const picked = quizState.answers[idx];
                                          return (
                                            <div key={idx} className={`rounded-xl border p-4 space-y-3 ${subCardBg}`}>
                                                <p className={`font-semibold ${bodyFontCls}`}>
                                                  <span className={`font-mono-tabular mr-2 ${accentHeading}`}>
                                                    Q{idx + 1}.
                                                  </span>
                                                  {pickBilingualTextForLang(mcq.question, effNoteLangMode)}
                                                </p>
                                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                  {mcq.options.map((opt, oi) => {
                                                    const letter = OPTION_LETTERS[oi];
                                                    const isPicked = picked === letter;
                                                    const isCorrect = letter === mcq.correctAnswer;
                                                    let optCls = isLight
                                                      ? 'border-[#D6CEBC] bg-white text-[#1F2937] hover:border-[#B45309]'
                                                      : 'border-[#1E3766] bg-[#0B1830] text-[#E6E2D6] hover:border-[#D9A93E]/60';
                                                    if (!quizState.submitted && isPicked) {
                                                      optCls = 'border-[#D9A93E] bg-[#D9A93E]/20 font-bold';
                                                    } else if (quizState.submitted && isCorrect) {
                                                      optCls = isLight
                                                        ? 'border-emerald-600 bg-emerald-100 text-emerald-950 font-semibold'
                                                        : 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200 font-semibold';
                                                    } else if (quizState.submitted && isPicked && !isCorrect) {
                                                      optCls = isLight
                                                        ? 'border-rose-500 bg-rose-100 text-rose-950'
                                                        : 'border-rose-500/60 bg-rose-950/40 text-rose-200';
                                                    }
                                                    return (
                                                      <button
                                                        key={letter}
                                                        type="button"
                                                        disabled={quizState.submitted}
                                                        onClick={() => pickQuizAnswer(note.id, idx, letter)}
                                                        className={`flex min-h-[42px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${optCls}`}
                                                      >
                                                        <span className="font-mono-tabular font-bold shrink-0">
                                                          {letter}.
                                                        </span>
                                                        <span className="flex-1">
                                                          {pickBilingualTextForLang(opt, effNoteLangMode)}
                                                        </span>
                                                        {quizState.submitted && isCorrect && (
                                                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                                                        )}
                                                        {quizState.submitted && isPicked && !isCorrect && (
                                                          <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                                                        )}
                                                      </button>
                                                    );
                                                  })}
                                                </div>
                                                {quizState.submitted && mcq.explanation && (
                                                  <p className={`text-xs leading-5 ${mutedText}`}>
                                                    <strong className={accentHeading}>
                                                      {t(lang, 'व्याख्या:', 'Explanation:')}
                                                    </strong>{' '}
                                                    {pickBilingualTextForLang(mcq.explanation, effNoteLangMode)}
                                                  </p>
                                                )}
                                            </div>
                                          );
                                        })}

                                        {!quizState.submitted && (
                                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                            <span className={`text-xs ${mutedText}`}>
                                              {t(lang, 'उत्तर चुने गए:', 'Answered:')} {quizAnsweredCount}/
                                              {note.mcqs.length}
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() => submitChapterQuiz(note.id)}
                                              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                            >
                                              <CheckCircle2 className="h-4 w-4" />
                                              <span>{t(lang, 'अध्याय टेस्ट सबमिट करें', 'Submit Chapter Test')}</span>
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      /* Study / Quick Practice Mode */
                                      <div className="space-y-3">
                                        {note.mcqs.map((mcq, idx) => {
                                          const key = `${note.id}_${idx}`;
                                          const revealed = Boolean(revealedMcqKey[key]);
                                          const picked = pickedMcqOption[key] || '';
                                          return (
                                            <div key={key} className={`rounded-xl border p-4 space-y-3 ${subCardBg}`}>
                                              <p className={`font-semibold ${bodyFontCls}`}>
                                                <span className={`font-mono-tabular mr-2 ${accentHeading}`}>
                                                  Q{idx + 1}.
                                                </span>
                                                {pickBilingualTextForLang(mcq.question, effNoteLangMode)}
                                              </p>

                                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                                {mcq.options.map((opt, oi) => {
                                                  const letter = OPTION_LETTERS[oi];
                                                  const isCorrect = letter === mcq.correctAnswer;
                                                  const isPicked = picked === letter;
                                                  const showResult = revealed || Boolean(picked);
                                                  let cls = isLight
                                                    ? 'border-[#D6CEBC] bg-white text-[#1F2937] hover:border-[#B45309]'
                                                    : 'border-[#1E3766] bg-[#0B1830] text-[#E6E2D6] hover:border-[#D9A93E]/60';
                                                  if (showResult && isCorrect) {
                                                    cls = isLight
                                                      ? 'border-emerald-600 bg-emerald-100 text-emerald-950 font-semibold'
                                                      : 'border-emerald-500/60 bg-emerald-950/40 text-emerald-200 font-semibold';
                                                  } else if (showResult && isPicked && !isCorrect) {
                                                    cls = isLight
                                                      ? 'border-rose-500 bg-rose-100 text-rose-950'
                                                      : 'border-rose-500/60 bg-rose-950/40 text-rose-200';
                                                  }
                                                  return (
                                                    <button
                                                      key={letter}
                                                      type="button"
                                                      onClick={() => {
                                                        setPickedMcqOption((prev) => ({ ...prev, [key]: letter }));
                                                        setRevealedMcqKey((prev) => ({ ...prev, [key]: true }));
                                                      }}
                                                      className={`flex min-h-[40px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition-colors ${cls}`}
                                                    >
                                                      <span className="font-mono-tabular font-bold shrink-0">
                                                        {letter}.
                                                      </span>
                                                      <span>{pickBilingualTextForLang(opt, effNoteLangMode)}</span>
                                                    </button>
                                                  );
                                                })}
                                              </div>

                                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    setRevealedMcqKey((prev) => ({ ...prev, [key]: !revealed }))
                                                  }
                                                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold ${
                                                    isLight
                                                      ? 'border-[#D6CEBC] bg-white text-[#9A6700]'
                                                      : 'border-[#1E3766] bg-[#0B1830] text-[#F6DC8C]'
                                                  }`}
                                                >
                                                  {revealed ? (
                                                    <EyeOff className="h-3.5 w-3.5" />
                                                  ) : (
                                                    <Eye className="h-3.5 w-3.5" />
                                                  )}
                                                  <span>
                                                    {revealed
                                                      ? t(lang, 'उत्तर छिपाएँ', 'Hide Answer')
                                                      : t(lang, 'सही उत्तर देखें', 'Show Answer')}
                                                  </span>
                                                </button>

                                                {(revealed || picked) && (
                                                  <span
                                                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                                                      isLight ? 'text-emerald-700' : 'text-emerald-300'
                                                    }`}
                                                  >
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {t(lang, 'सही उत्तर:', 'Correct:')} {mcq.correctAnswer}
                                                  </span>
                                                )}
                                              </div>

                                              {(revealed || picked) && mcq.explanation && (
                                                <p className={`text-xs leading-5 ${mutedText}`}>
                                                  <strong className={accentHeading}>
                                                    {t(lang, 'व्याख्या:', 'Explanation:')}
                                                  </strong>{' '}
                                                  {pickBilingualTextForLang(mcq.explanation, effNoteLangMode)}
                                                </p>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </section>
                                )}

                                {/* Chapter Summary */}
                                {(activeSection === 'all' || activeSection === 'summary') && (
                                  <section className={`rounded-xl border p-4 sm:p-5 ${cardBg}`}>
                                    <h3 className={`font-bold ${headingFontCls} ${accentHeading}`}>
                                      {isHindiOnly
                                        ? 'अध्याय सारांश'
                                        : t(lang, 'अध्याय सारांश (Chapter Summary)', 'Chapter Summary')}
                                    </h3>
                                    <p className={`mt-2.5 whitespace-pre-line ${bodyFontCls} ${bodyText}`}>
                                      {extractNoteSectionForLang(note.summary, effNoteLangMode, isHindiOnly ? '' : note.englishExplanation) ||
                                        t(
                                          lang,
                                          'इस खंड की सामग्री अभी एडमिन द्वारा जोड़ी जानी शेष है।',
                                          'This section has not been filled yet.'
                                        )}
                                    </p>
                                  </section>
                                )}

                                {/* Prev / Next Chapter Navigation Bar */}
                                {(prevChapter || nextChapter) && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/10">
                                    {prevChapter ? (
                                      <button
                                        type="button"
                                        onClick={() => navigateAdjacentChapter(note, -1)}
                                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${subCardBg}`}
                                      >
                                        <ChevronLeft className="h-4 w-4" />
                                        <span className="truncate max-w-[200px]">
                                          {t(lang, 'पिछला:', 'Prev:')} {prevChapter.chapter_number}.{' '}
                                          {t(lang, prevChapter.title_hi, prevChapter.title_en)}
                                        </span>
                                      </button>
                                    ) : (
                                      <span />
                                    )}

                                    {nextChapter && (
                                      <button
                                        type="button"
                                        onClick={() => navigateAdjacentChapter(note, 1)}
                                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                                      >
                                        <span className="truncate max-w-[200px]">
                                          {t(lang, 'अगला:', 'Next:')} {nextChapter.chapter_number}.{' '}
                                          {t(lang, nextChapter.title_hi, nextChapter.title_en)}
                                        </span>
                                        <ChevronRight className="h-4 w-4" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {pdfModal && (
        <PdfViewerModal
          lang={lang}
          filename={pdfModal.filename}
          title={pdfModal.title}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
