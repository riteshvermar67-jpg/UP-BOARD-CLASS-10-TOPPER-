import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  ChapterItem,
  Language,
  StudyMaterial,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenChapter: (subjectId: SubjectId, chapterId: number) => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
}

type MarkFilter = 'all' | 'important_qa' | 'very_short_answer' | 'short_answer' | 'long_answer';

const MARK_TABS: { id: MarkFilter; hi: string; en: string }[] = [
  { id: 'all', hi: 'सभी महत्वपूर्ण प्रश्नोत्तर', en: 'All Q&A' },
  { id: 'important_qa', hi: 'महत्वपूर्ण बोर्ड प्रश्न', en: 'Important Board Qs' },
  { id: 'very_short_answer', hi: 'लघु प्रश्न (2 अंक)', en: 'Short (2 Marks)' },
  { id: 'short_answer', hi: 'मध्यम प्रश्न (3 अंक)', en: 'Medium (3 Marks)' },
  { id: 'long_answer', hi: 'दीर्घ प्रश्न (5 अंक)', en: 'Long (5 Marks)' },
];

export function ImportantQuestionsView({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenChapter,
  onOpenSubscription,
  onOpenAuth,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('science');
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>('all');
  const [markFilter, setMarkFilter] = useState<MarkFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [savingBookmarkId, setSavingBookmarkId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [chRes, matRes] = await Promise.all([
        apiRequest<{ chapters: ChapterItem[] }>(`/api/subjects/${selectedSubject}/chapters`),
        apiRequest<{ materials: StudyMaterial[] }>(`/api/materials?subject=${selectedSubject}`),
      ]);
      setChapters(chRes.chapters || []);
      const qaOnly = (matRes.materials || []).filter((m) =>
        ['important_qa', 'very_short_answer', 'short_answer', 'long_answer'].includes(m.category)
      );
      setMaterials(qaOnly);
    } catch (err: any) {
      setError(err?.message || t(lang, 'प्रश्न लोड करने में समस्या आई।', 'Failed to load questions.'));
    } finally {
      setLoading(false);
    }
  }, [selectedSubject, lang]);

  useEffect(() => {
    void loadData();
  }, [loadData, user?.subscription_status, user?.role]);

  const filteredQuestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((item) => {
      if (bookmarkedOnly && !item.bookmarked) return false;
      if (selectedChapterId !== 'all' && item.chapter_id !== selectedChapterId) return false;
      if (markFilter !== 'all' && item.category !== markFilter) return false;
      if (q.length >= 2) {
        const hay = `${item.title_hi} ${item.title_en} ${item.answer_hi} ${item.answer_en} ${item.chapter_title_hi || ''} ${item.chapter_title_en || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [materials, selectedChapterId, markFilter, searchQuery, bookmarkedOnly]);

  const handleToggleBookmark = async (item: StudyMaterial) => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (user.role === 'admin') return;
    const nextBookmarked = !item.bookmarked;
    setSavingBookmarkId(item.id);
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
      setSavingBookmarkId(null);
    }
  };

  const counts = useMemo(() => {
    const base = selectedChapterId === 'all' ? materials : materials.filter((m) => m.chapter_id === selectedChapterId);
    return {
      all: base.length,
      important_qa: base.filter((m) => m.category === 'important_qa').length,
      very_short_answer: base.filter((m) => m.category === 'very_short_answer').length,
      short_answer: base.filter((m) => m.category === 'short_answer').length,
      long_answer: base.filter((m) => m.category === 'long_answer').length,
    };
  }, [materials, selectedChapterId]);

  const categoryBadge = (cat: StudyMaterial['category']) => {
    if (cat === 'very_short_answer') return t(lang, '2 अंक · लघु प्रश्न', '2 Marks · Short');
    if (cat === 'short_answer') return t(lang, '3 अंक · मध्यम प्रश्न', '3 Marks · Medium');
    if (cat === 'long_answer') return t(lang, '5 अंक · दीर्घ प्रश्न', '5 Marks · Long');
    return t(lang, 'महत्वपूर्ण बोर्ड प्रश्न', 'Important Board Q');
  };

  const toggleAllVisible = (show: boolean) => {
    if (!show) {
      setExpandedIds({});
      return;
    }
    const next: Record<number, boolean> = {};
    for (const item of filteredQuestions) {
      if (!item.locked) next[item.id] = true;
    }
    setExpandedIds(next);
  };

  const activeSubjectMeta = subjects.find((s) => s.id === selectedSubject) || SUBJECT_MAP[selectedSubject];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="border-b border-[#1E3766] pb-6">
        <p className="text-xs font-semibold text-[#E8BE59]">
          {t(lang, 'UP BOARD CLASS 10 · सत्र 2026-27 अध्यायवार प्रश्न बैंक', 'UP BOARD CLASS 10 · Session 2026-27 Chapter-Wise Question Bank')}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
          {t(lang, 'महत्वपूर्ण प्रश्नोत्तर (2 अंक, 3 अंक, 5 अंक एवं बोर्ड प्रश्न)', 'Important Questions & Answers (2M, 3M, 5M & Board Exam)')}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[#C7C4B8]">
          {t(
            lang,
            'सभी 6 विषयों के प्रत्येक अध्याय से 2-अंक लघु, 3-अंक मध्यम, 5-अंक दीर्घ एवं महत्वपूर्ण बोर्ड परीक्षा प्रश्नोत्तर — सरल हिन्दी व अंग्रेजी में।',
            'Chapter-wise 2-mark short, 3-mark medium, 5-mark long, and high-priority board exam questions across all 6 subjects in simple Hindi and English.'
          )}
        </p>
      </div>

      {/* 6 Subject Selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {subjects.map((sub) => {
          const active = sub.id === selectedSubject;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                setSelectedSubject(sub.id);
                setSelectedChapterId('all');
                setExpandedIds({});
              }}
              className={`min-h-[42px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:text-sm ${
                active
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white'
              }`}
            >
              {t(lang, sub.name_hi, sub.name_en)}
            </button>
          );
        })}
      </div>

      {/* Filter & Chapter Search Bar */}
      <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                lang,
                `${activeSubjectMeta.name_hi} में अध्याय या प्रश्न खोजें...`,
                `Search chapters or questions in ${activeSubjectMeta.name_en}...`
              )}
              className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <select
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            aria-label={t(lang, 'अध्याय चुनें', 'Filter by chapter')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">
              {t(lang, `सभी ${chapters.length} अध्याय`, `All ${chapters.length} Chapters`)}
            </option>
            {chapters.map((ch) => {
              const chLang = getSubjectContentLang(ch.subject_id, lang);
              return (
                <option key={ch.id} value={ch.id}>
                  {ch.chapter_number}. {t(chLang, ch.title_hi, ch.title_en)}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766]/70 pt-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {MARK_TABS.map((tab) => {
              const active = markFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMarkFilter(tab.id)}
                  className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  {t(lang, tab.hi, tab.en)} ({counts[tab.id]})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(!user || user.role !== 'admin') && (
              <button
                type="button"
                onClick={() => setBookmarkedOnly((prev) => !prev)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  bookmarkedOnly
                    ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                    : 'border-[#1E3766] bg-[#071124] text-[#F6DC8C] hover:border-[#D9A93E]'
                }`}
              >
                {bookmarkedOnly ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                <span>{t(lang, 'केवल बुकमार्क', 'Bookmarked Only')}</span>
              </button>
            )}
            {filteredQuestions.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => toggleAllVisible(true)}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t(lang, 'सभी उत्तर दिखाएँ', 'Show All')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleAllVisible(false)}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>{t(lang, 'छिपाएँ', 'Hide All')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'महत्वपूर्ण प्रश्नोत्तर लोड हो रहे हैं...', 'Loading important questions & answers...')}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200">{error}</div>
      ) : filteredQuestions.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center space-y-2">
          <HelpCircle className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'इस फ़िल्टर के लिए कोई प्रश्न नहीं मिला।', 'No questions matched your current filter.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((qa, idx) => {
            const expanded = Boolean(expandedIds[qa.id]);
            const contentLang = getSubjectContentLang(qa.subject_id, lang);
            return (
              <article key={qa.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular font-bold text-[#E8BE59]">Q{idx + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span className="rounded-md bg-[#14284C] px-2 py-0.5 font-semibold text-[#F6DC8C]">
                      {categoryBadge(qa.category)}
                    </span>
                    {qa.chapter_title_hi && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#C7C4B8]">
                          {t(contentLang, qa.chapter_title_hi, qa.chapter_title_en || qa.chapter_title_hi)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={qa.content_label === 'verified' ? 'inline-flex items-center gap-1 font-semibold text-emerald-300' : 'text-[#E8BE59]'}>
                      {qa.content_label === 'verified' && <ShieldCheck className="h-3.5 w-3.5" />}
                      {qa.content_label === 'verified'
                        ? t(lang, 'सत्यापित', 'Verified')
                        : t(lang, 'अभ्यास', 'Practice')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(!user || user.role !== 'admin') && (
                      <button
                        type="button"
                        disabled={savingBookmarkId === qa.id}
                        onClick={() => void handleToggleBookmark(qa)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                          qa.bookmarked
                            ? 'border-[#D9A93E] bg-[#D9A93E]/15 text-[#F6DC8C]'
                            : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60'
                        }`}
                      >
                        {qa.bookmarked ? <BookmarkCheck className="h-3.5 w-3.5 text-[#E8BE59]" /> : <Bookmark className="h-3.5 w-3.5" />}
                        <span>{qa.bookmarked ? t(lang, 'बुकमार्क', 'Saved') : t(lang, 'बुकमार्क करें', 'Bookmark')}</span>
                      </button>
                    )}
                    {qa.chapter_id && (
                      <button
                        type="button"
                        onClick={() => onOpenChapter(selectedSubject, qa.chapter_id!)}
                        className="inline-flex min-h-[38px] items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>{t(lang, 'अध्याय खोलें', 'Open Chapter')}</span>
                      </button>
                    )}
                  </div>
                </div>

                <h2 className="mt-2.5 text-base font-bold text-[#F4F1E8]">
                  {t(contentLang, qa.title_hi, qa.title_en)}
                </h2>

                <div className="mt-4">
                  {qa.locked ? (
                    <button
                      type="button"
                      onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {!user
                          ? t(lang, 'उत्तर देखने हेतु लॉगिन करें', 'Login to View Answer')
                          : t(lang, '₹49 प्रीमियम से अनलॉक करें', 'Unlock with ₹49 Premium')}
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setExpandedIds((prev) => ({ ...prev, [qa.id]: !prev[qa.id] }))}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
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
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
