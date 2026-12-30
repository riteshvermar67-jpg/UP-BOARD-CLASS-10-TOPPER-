import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, HelpCircle, Lock, Search } from 'lucide-react';
import type {
  ChapterItem,
  Language,
  McqQuestion,
  StudyMaterial,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';

type SubjectDeepTab = 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  initialQuery?: string;
  onSelectSubject: (id: SubjectId, chapterId?: number | 'all', tab?: SubjectDeepTab) => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
}

export function SearchView({
  lang,
  subjects = SUBJECTS,
  user,
  initialQuery = '',
  onSelectSubject,
  onOpenSubscription,
  onOpenAuth,
}: Props) {
  const subjectName = (id: SubjectId) => {
    const found = subjects.find((s) => s.id === id) || SUBJECT_MAP[id];
    return t(lang, found.name_hi, found.name_en);
  };

  const tabForMaterialCategory = (category: StudyMaterial['category']): SubjectDeepTab => {
    if (category === 'book') return 'books';
    if (category === 'note') return 'notes';
    if (category === 'board_paper') return 'papers';
    return 'qa';
  };
  const [query, setQuery] = useState(initialQuery);
  const [subject, setSubject] = useState<SubjectId | ''>('');
  const [loading, setLoading] = useState(false);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [mcqs, setMcqs] = useState<McqQuestion[]>([]);
  const [searched, setSearched] = useState(false);

  const runSearch = async (qStr: string, subj: string) => {
    const clean = qStr.trim();
    if (clean.length < 2) {
      setChapters([]);
      setMaterials([]);
      setMcqs([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({ q: clean });
      if (subj) params.set('subject', subj);
      const res = await apiRequest<{
        chapters: ChapterItem[];
        materials: StudyMaterial[];
        mcqs: McqQuestion[];
      }>(`/api/search?${params.toString()}`);
      setChapters(res.chapters || []);
      setMaterials(res.materials || []);
      setMcqs(res.mcqs || []);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery && initialQuery.trim().length >= 2) {
      setQuery(initialQuery);
      runSearch(initialQuery, subject);
    }
  }, [initialQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query, subject);
  };

  const totalCount = chapters.length + materials.length + mcqs.length;

  return (
    <div className="space-y-8 pb-12">
      <div className="border-b border-[#1E3766] pb-6">
        <p className="text-xs font-semibold text-[#E8BE59]">
          {t(lang, 'संपूर्ण विषय खोज इंजन', 'Cross-Subject Academic Search')}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
          {t(lang, 'सभी 6 विषयों में प्रश्न, अध्याय और नोट्स खोजें', 'Search Questions, Chapters & Notes Across All Subjects')}
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(
                lang,
                'उदाहरण: मित्रता, वास्तविक संख्याएँ, pH, Lencho, राष्ट्रवाद, ओस्टवाल्ड...',
                'Try: Mitrata, Real Numbers, pH, Lencho, Nationalism, Ostwald...'
              )}
              className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-semibold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
          >
            {t(lang, 'खोजें', 'Search')}
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSubject('');
              if (query.trim().length >= 2) runSearch(query, '');
            }}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
              subject === '' ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#071124] text-[#C7C4B8]'
            }`}
          >
            {t(lang, 'सभी विषय', 'All Subjects')}
          </button>
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSubject(s.id);
                if (query.trim().length >= 2) runSearch(query, s.id);
              }}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                subject === s.id ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#071124] text-[#C7C4B8]'
              }`}
            >
              {t(lang, s.name_hi, s.name_en)}
            </button>
          ))}
        </div>
      </form>

      {loading && (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'सभी विषयों में खोज जारी है...', 'Searching across all subjects...')}
        </div>
      )}

      {!loading && searched && (
        <div className="space-y-8">
          <p className="font-mono-tabular text-xs text-[#C7C4B8]">
            {t(lang, `कुल ${totalCount} परिणाम मिले`, `Found ${totalCount} matching results`)}
          </p>

          {totalCount === 0 && (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
              {t(lang, 'कोई परिणाम नहीं मिला। कृपया अन्य हिंदी या अंग्रेजी शब्द आज़माएँ।', 'No matching results found. Try another keyword in Hindi or English.')}
            </div>
          )}

          {chapters.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#E8BE59]">
                {t(lang, `पाठ्यक्रम अध्याय (${chapters.length})`, `Syllabus Chapters (${chapters.length})`)}
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {chapters.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectSubject(ch.subject_id, ch.id, 'notes')}
                    className="flex items-start justify-between gap-4 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 text-left hover:border-[#D9A93E]/60"
                  >
                    <div>
                      <p className="text-xs text-[#959BB0]">
                        {subjectName(ch.subject_id)} · {t(lang, `अध्याय ${ch.chapter_number}`, `Ch ${ch.chapter_number}`)}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-[#F4F1E8]">
                        {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
                      </p>
                    </div>
                    <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[#E8BE59]" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {materials.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#E8BE59]">
                {t(lang, `नोट्स एवं प्रश्नोत्तर (${materials.length})`, `Notes & Q&A (${materials.length})`)}
              </h2>
              <div className="space-y-3">
                {materials.map((m) => (
                  <div key={m.id} className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#959BB0]">
                      <span className="inline-flex items-center gap-1.5 text-[#E8BE59]">
                        <BookOpen className="h-3.5 w-3.5" />
                        {subjectName(m.subject_id)}
                        <span aria-hidden="true" className="text-[#959BB0]">·</span>
                        <span className={m.content_label === 'verified' ? 'text-emerald-300' : 'text-[#C7C4B8]'}>
                          {m.content_label === 'verified' ? t(lang, 'सत्यापित', 'Verified') : t(lang, 'अभ्यास', 'Practice')}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectSubject(
                            m.subject_id,
                            m.chapter_id ?? 'all',
                            tabForMaterialCategory(m.category)
                          )
                        }
                        className="font-semibold text-[#E8BE59] hover:underline"
                      >
                        {t(lang, 'अध्याय खोलें →', 'Open Chapter →')}
                      </button>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-[#F4F1E8]">
                      {t(getSubjectContentLang(m.subject_id, lang), m.title_hi, m.title_en)}
                    </h3>
                    <p className="mt-1 text-xs leading-6 text-[#C7C4B8]">
                      {t(getSubjectContentLang(m.subject_id, lang), m.content_hi, m.content_en).slice(0, 220)}
                    </p>
                    {m.locked && (
                      <button
                        type="button"
                        onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                      >
                        <Lock className="h-3.5 w-3.5" />{' '}
                        {!user
                          ? t(lang, 'प्रीमियम पढ़ने के लिए लॉगिन / साइनअप करें', 'Login / Sign Up to unlock full content')
                          : t(lang, 'प्रीमियम सदस्यता (₹49) से पूरा पढ़ें', 'Unlock full content with ₹49 Premium')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {mcqs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#E8BE59]">
                {t(lang, `बहुविकल्पीय प्रश्न (${mcqs.length})`, `MCQ Questions (${mcqs.length})`)}
              </h2>
              <div className="space-y-3">
                {mcqs.map((q) => (
                  <div key={q.id} className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <p className="inline-flex items-center gap-1.5 text-[#E8BE59]">
                        <HelpCircle className="h-3.5 w-3.5" />
                        {subjectName(q.subject_id)}
                        <span aria-hidden="true" className="text-[#959BB0]">·</span>
                        <span className={q.content_label === 'verified' ? 'text-emerald-300' : 'text-[#C7C4B8]'}>
                          {q.content_label === 'verified' ? t(lang, 'सत्यापित', 'Verified') : t(lang, 'अभ्यास', 'Practice')}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectSubject(q.subject_id, q.chapter_id ?? 'all', 'mcq')}
                        className="font-semibold text-[#E8BE59] hover:underline"
                      >
                        {t(lang, 'MCQ खोलें →', 'Open MCQ →')}
                      </button>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#F4F1E8]">
                      {t(getSubjectContentLang(q.subject_id, lang), q.question_hi, q.question_en)}
                    </p>
                    {q.locked ? (
                      <button
                        type="button"
                        onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59] hover:underline"
                      >
                        <Lock className="h-3.5 w-3.5" />{' '}
                        {!user
                          ? t(lang, 'उत्तर देखने के लिए लॉगिन / साइनअप करें', 'Login / Sign Up to view answer')
                          : t(lang, 'प्रीमियम सदस्यता (₹49) से उत्तर देखें', 'Unlock answer with ₹49 Premium')}
                      </button>
                    ) : (
                      q.correct_option && (
                        <p className="mt-1.5 text-xs text-emerald-300">
                          {t(lang, `सही उत्तर: विकल्प ${q.correct_option}`, `Correct Answer: Option ${q.correct_option}`)}
                        </p>
                      )
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
