import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ListChecks,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ChapterItem,
  Language,
  McqQuestion,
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
  totalChapters?: number | null;
  user: UserProfile | null;
  onLaunchChapterTest: (subjectId: SubjectId, chapterId: number | null) => void;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
}

export function McqBankView({
  lang,
  subjects = SUBJECTS,
  totalChapters = null,
  user,
  onLaunchChapterTest,
  onOpenSubscription,
  onOpenAuth,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('science');
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [mcqs, setMcqs] = useState<McqQuestion[]>([]);
  const [selections, setSelections] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [chRes, mcqRes] = await Promise.all([
        apiRequest<{ chapters: ChapterItem[] }>(`/api/subjects/${selectedSubject}/chapters`),
        apiRequest<{ mcqs: McqQuestion[] }>(`/api/mcqs?subject=${selectedSubject}`),
      ]);
      setChapters(chRes.chapters || []);
      setMcqs(mcqRes.mcqs || []);
    } catch (err: any) {
      setError(err?.message || t(lang, 'MCQ लोड करने में समस्या आई।', 'Failed to load MCQs.'));
    } finally {
      setLoading(false);
    }
  }, [selectedSubject, lang]);

  useEffect(() => {
    void loadData();
  }, [loadData, user?.subscription_status, user?.role]);

  const filteredMcqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mcqs.filter((item) => {
      if (selectedChapterId !== 'all' && item.chapter_id !== selectedChapterId) return false;
      if (q.length >= 2) {
        const hay = `${item.question_hi} ${item.question_en} ${item.chapter_title_hi || ''} ${item.chapter_title_en || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mcqs, selectedChapterId, searchQuery]);

  const sessionStats = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    for (const q of filteredMcqs) {
      const pick = selections[q.id];
      if (pick && !q.locked && q.correct_option) {
        attempted++;
        if (pick === q.correct_option) correct++;
      }
    }
    return { attempted, correct };
  }, [filteredMcqs, selections]);

  const activeSubjectMeta = subjects.find((s) => s.id === selectedSubject) || SUBJECT_MAP[selectedSubject];

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'UP BOARD CLASS 10 · 20 अंक OMR बहुविकल्पीय तैयारी', 'UP BOARD CLASS 10 · 20 Marks OMR Objective Prep')}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
            {t(lang, 'अध्यायवार MCQ अभ्यास बैंक', 'Chapter-Wise MCQ Practice Bank')}
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-[#C7C4B8]">
            {t(
              lang,
              `सभी 6 विषयों के ${totalChapters ? `सभी ${totalChapters} अध्यायों` : 'सभी अध्यायों'} से चार विकल्पों वाले MCQ प्रश्न, तुरंत सही उत्तर व सरल व्याख्या सहित।`,
              `Four-option MCQs covering ${totalChapters ? `all ${totalChapters} chapters` : 'all chapters'} across all 6 subjects with instant answer verification and bilingual explanations.`
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onLaunchChapterTest(selectedSubject, selectedChapterId === 'all' ? null : selectedChapterId)}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
        >
          <ClipboardCheck className="h-4 w-4" />
          <span>{t(lang, 'समयबद्ध प्रैक्टिस टेस्ट दें', 'Take Timed Practice Test')}</span>
        </button>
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

      {/* Search + Chapter Filter + Live Score Strip */}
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
                `${activeSubjectMeta.name_hi} में MCQ या अध्याय खोजें...`,
                `Search MCQs or chapters in ${activeSubjectMeta.name_en}...`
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
              {t(lang, `सभी ${chapters.length} अध्याय (${mcqs.length} MCQ)`, `All ${chapters.length} Chapters (${mcqs.length} MCQs)`)}
            </option>
            {chapters.map((ch) => {
              const chLang = getSubjectContentLang(ch.subject_id, lang);
              return (
                <option key={ch.id} value={ch.id}>
                  {ch.chapter_number}. {t(chLang, ch.title_hi, ch.title_en)} ({ch.mcq_count || 0})
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766]/70 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
            <span className="text-[#C7C4B8]">
              {t(lang, 'दिखाए गए प्रश्न:', 'Showing:')} <strong className="text-[#F4F1E8]">{filteredMcqs.length}</strong>
            </span>
            <span className="text-emerald-300">
              {t(lang, 'सही:', 'Correct:')} <strong>{sessionStats.correct}/{sessionStats.attempted}</strong>
            </span>
          </div>
          {sessionStats.attempted > 0 && (
            <button
              type="button"
              onClick={() => setSelections({})}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t(lang, 'उत्तर रीसेट करें', 'Reset Answers')}</span>
            </button>
          )}
        </div>
      </div>

      {/* MCQ Cards */}
      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'अध्यायवार MCQ लोड हो रहे हैं...', 'Loading chapter-wise MCQs...')}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-sm text-rose-200">{error}</div>
      ) : filteredMcqs.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center space-y-2">
          <ListChecks className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'चयनित फ़िल्टर के लिए कोई MCQ नहीं मिला।', 'No MCQs matched your filter.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredMcqs.map((q, idx) => {
            const selected = selections[q.id];
            const contentLang = getSubjectContentLang(q.subject_id, lang);
            const options: { key: 'A' | 'B' | 'C' | 'D'; text: string }[] = [
              { key: 'A', text: t(contentLang, q.option_a_hi, q.option_a_en) },
              { key: 'B', text: t(contentLang, q.option_b_hi, q.option_b_en) },
              { key: 'C', text: t(contentLang, q.option_c_hi, q.option_c_en) },
              { key: 'D', text: t(contentLang, q.option_d_hi, q.option_d_en) },
            ];
            return (
              <div key={q.id} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                  <span className="font-mono-tabular font-bold text-[#E8BE59]">MCQ {idx + 1}</span>
                  {q.chapter_title_hi && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#C7C4B8]">
                        {t(contentLang, q.chapter_title_hi, q.chapter_title_en || q.chapter_title_hi)}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className={q.content_label === 'verified' ? 'inline-flex items-center gap-1 font-semibold text-emerald-300' : 'text-[#E8BE59]'}>
                    {q.content_label === 'verified' && <ShieldCheck className="h-3.5 w-3.5" />}
                    {q.content_label === 'verified'
                      ? t(lang, 'सत्यापित', 'Verified')
                      : t(lang, 'अभ्यास', 'Practice')}
                  </span>
                </div>

                <h2 className="mt-2 text-base font-semibold text-[#F4F1E8]">
                  {t(contentLang, q.question_hi, q.question_en)}
                </h2>

                {q.locked ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124]"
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
                        if (selected) {
                          if (isCorrect) {
                            style = 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200 font-semibold';
                          } else if (isSelected && !isCorrect) {
                            style = 'border-rose-500/70 bg-rose-950/50 text-rose-200';
                          }
                        }
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setSelections((prev) => ({ ...prev, [q.id]: opt.key }))}
                            className={`flex min-h-[46px] items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${style}`}
                          >
                            <span>
                              <strong className="mr-2 font-mono-tabular text-[#E8BE59]">{opt.key}.</strong>
                              {opt.text}
                            </span>
                            {selected && isCorrect && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                            )}
                            {selected && isSelected && !isCorrect && (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-300" />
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
                        {t(contentLang, q.explanation_hi || '', q.explanation_en || '')}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
