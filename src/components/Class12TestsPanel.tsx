import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Clock, HelpCircle, Lock, RotateCcw, XCircle } from 'lucide-react';
import type { Language } from '../types.ts';
import type { Class12McqItem, Class12SubjectId, Class12SubjectMeta } from '../data/class12/types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  subjects: Class12SubjectMeta[];
  presetSubject?: Class12SubjectId | 'all';
  presetChapterId?: number | null;
  onOpenPremium: () => void;
  onCompleted?: () => void;
}

interface ReviewItem {
  id: number;
  question_hi: string;
  question_en: string;
  option_a_hi?: string;
  option_b_hi?: string;
  option_c_hi?: string;
  option_d_hi?: string;
  option_a_en?: string;
  option_b_en?: string;
  option_c_en?: string;
  option_d_en?: string;
  selected: string;
  correct_option: string;
  status: 'correct' | 'wrong' | 'unattempted';
  explanation_hi: string;
  explanation_en: string;
}

interface TestResult {
  total_questions: number;
  marks_per_q?: number;
  total_marks?: number;
  obtained_marks?: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  score_percent: number;
  duration_seconds: number;
  review: ReviewItem[];
}

export function Class12TestsPanel({
  lang,
  subjects,
  presetSubject = 'all',
  presetChapterId = null,
  onOpenPremium,
  onCompleted,
}: Props) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>(presetSubject);
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [phase, setPhase] = useState<'setup' | 'running' | 'result'>('setup');
  const [testTitle, setTestTitle] = useState('');
  const [questions, setQuestions] = useState<Class12McqItem[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [publishedTests, setPublishedTests] = useState<
    Array<{
      id: number;
      title_hi: string;
      title_en: string;
      subject_id: Class12SubjectId | 'all';
      question_count: number;
      duration_minutes: number;
      marks_per_q: number;
      is_premium: number;
      locked?: boolean;
    }>
  >([]);

  const [activeChapterId, setActiveChapterId] = useState<number | null>(presetChapterId);
  const autoSubmittedRef = useRef(false);
  const submitTestRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let active = true;
    void apiRequest<{ tests: typeof publishedTests }>('/api/class12/online-tests')
      .then((res) => {
        if (active) setPublishedTests(res.tests || []);
      })
      .catch(() => {
        if (active) setPublishedTests([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (presetChapterId) {
      setSubjectId(presetSubject);
      void startTest(presetSubject, presetChapterId, 10);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetChapterId]);

  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (
      phase === 'running' &&
      secondsLeft === 0 &&
      questions.length > 0 &&
      !busy &&
      !autoSubmittedRef.current
    ) {
      autoSubmittedRef.current = true;
      void submitTestRef.current();
    }
  }, [phase, secondsLeft, questions.length, busy]);

  const startTest = async (
    targetSubject: Class12SubjectId | 'all' = subjectId,
    chapterId: number | null = null,
    count: number = questionCount
  ) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await apiRequest<{
        test_title: string;
        duration_minutes: number;
        questions: Class12McqItem[];
      }>('/api/class12/tests/start', {
        method: 'POST',
        body: JSON.stringify({
          subject_id: targetSubject,
          chapter_id: chapterId,
          count,
        }),
      });
      autoSubmittedRef.current = false;
      setActiveChapterId(chapterId);
      setTestTitle(res.test_title);
      setQuestions(res.questions || []);
      setAnswers({});
      setSecondsLeft(res.duration_minutes * 60);
      setStartedAt(Date.now());
      setResult(null);
      setPhase('running');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      if (err?.status === 403) {
        onOpenPremium();
      }
      setErrorMsg(err?.message || t(lang, 'टेस्ट शुरू नहीं हो सका।', 'Could not start test.'));
    } finally {
      setBusy(false);
    }
  };

  const submitTest = async () => {
    if (busy || questions.length === 0) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const res = await apiRequest<TestResult>('/api/class12/tests/submit', {
        method: 'POST',
        body: JSON.stringify({
          test_title: testTitle,
          subject_id: subjectId,
          chapter_id: activeChapterId,
          question_ids: questions.map((q) => q.id),
          answers,
          duration_seconds: elapsed,
        }),
      });
      setResult(res);
      setPhase('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      onCompleted?.();
    } catch (err: any) {
      if (err?.status === 403) {
        onOpenPremium();
      }
      setErrorMsg(err?.message || t(lang, 'सबमिट करने में दिक्कत हुई।', 'Submission failed.'));
    } finally {
      setBusy(false);
    }
  };

  submitTestRef.current = submitTest;

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  if (phase === 'running') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-4">
          <div className="min-w-0 space-y-1">
            <p className="font-sans text-sm font-bold leading-snug text-[#E8BE59] break-words">
              {testTitle}
            </p>
            <p className="text-xs text-[#C7C4B8]">
              {`${Object.keys(answers).length} / ${questions.length} ${t(lang, 'हल किए गए', 'answered')}`}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3 py-1.5 font-mono text-sm font-bold text-[#F6DC8C]">
            <Clock className="h-4 w-4 shrink-0" />
            {`${mm}:${ss}`}
          </span>
        </div>

        <div className="space-y-4">
          {questions.map((q, idx) => {
            const opts = [
              { k: 'A', hi: q.option_a_hi, en: q.option_a_en },
              { k: 'B', hi: q.option_b_hi, en: q.option_b_en },
              { k: 'C', hi: q.option_c_hi, en: q.option_c_en },
              { k: 'D', hi: q.option_d_hi, en: q.option_d_en },
            ];
            return (
              <div
                key={q.id}
                className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <p className="text-xs font-bold text-[#E8BE59]">{`Q${idx + 1}.`}</p>
                <h3 className="font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words sm:text-base">
                  {lang === 'en' ? q.question_en : q.question_hi}
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {opts.map((opt) => {
                    const selected = answers[q.id] === opt.k;
                    return (
                      <button
                        key={opt.k}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.k }))}
                        className={`min-h-[46px] w-full rounded-xl border px-3.5 py-2.5 text-left font-sans text-xs font-semibold leading-relaxed break-words transition-colors sm:text-sm ${
                          selected
                            ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                            : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
                        }`}
                      >
                        <span className="mr-2 font-bold">{opt.k}.</span>
                        {lang === 'en' ? opt.en : opt.hi}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void submitTest()}
          className="min-h-[48px] w-full rounded-xl bg-emerald-600 px-6 text-sm font-extrabold text-white hover:bg-emerald-500 disabled:opacity-60"
        >
          {busy
            ? t(lang, 'चेक हो रहा है...', 'Checking answers...')
            : t(lang, 'टेस्ट सबमिट करें और स्कोर देखें', 'Submit Test & View Score')}
        </button>
      </div>
    );
  }

  if (phase === 'result' && result) {
    const totalMarks = result.total_marks ?? result.total_questions;
    const obtainedMarks = result.obtained_marks ?? result.correct_count;
    const getOptionText = (r: ReviewItem, letter: string) => {
      const k = letter.toUpperCase();
      if (k === 'A') return (lang === 'en' ? r.option_a_en || r.option_a_hi : r.option_a_hi || r.option_a_en) || '';
      if (k === 'B') return (lang === 'en' ? r.option_b_en || r.option_b_hi : r.option_b_hi || r.option_b_en) || '';
      if (k === 'C') return (lang === 'en' ? r.option_c_en || r.option_c_hi : r.option_c_hi || r.option_c_en) || '';
      if (k === 'D') return (lang === 'en' ? r.option_d_en || r.option_d_hi : r.option_d_hi || r.option_d_en) || '';
      return '';
    };

    return (
      <div className="space-y-4">
        <div className="space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-6 text-center">
          <p className="font-sans text-sm font-bold leading-snug text-[#E8BE59] break-words">
            {testTitle}
          </p>
          <p className="font-mono text-4xl font-extrabold text-[#F4F1E8]">
            {`${result.score_percent}%`}
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[#D9A93E]/45 bg-[#071124] p-3">
              <p className="text-[11px] font-semibold text-[#959BB0]">
                {t(lang, 'कुल अंक', 'Total Marks')}
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold text-[#E8BE59]">
                {`${obtainedMarks} / ${totalMarks}`}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-3">
              <p className="text-[11px] font-semibold text-emerald-200/85">
                {t(lang, 'सही', 'Correct')}
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold text-emerald-300">
                {result.correct_count}
              </p>
            </div>
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3">
              <p className="text-[11px] font-semibold text-rose-200/85">
                {t(lang, 'गलत', 'Wrong')}
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold text-rose-300">
                {result.wrong_count}
              </p>
            </div>
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
              <p className="text-[11px] font-semibold text-[#959BB0]">
                {t(lang, 'छोड़े गए', 'Skipped')}
              </p>
              <p className="mt-0.5 font-mono text-lg font-extrabold text-[#C7C4B8]">
                {result.unattempted_count}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'नया मॉक टेस्ट दें', 'Take Another Test')}</span>
          </button>
        </div>

        <div className="space-y-3">
          {result.review.map((r, i) => {
            const optionKeys = ['A', 'B', 'C', 'D'];
            const selectedText = r.selected ? getOptionText(r, r.selected) : '';
            const correctText = getOptionText(r, r.correct_option);
            const hasOptionTexts = optionKeys.some((k) => Boolean(getOptionText(r, k)));
            const explanationText =
              lang === 'en'
                ? r.explanation_en || r.explanation_hi
                : r.explanation_hi || r.explanation_en;
            return (
              <div
                key={r.id}
                className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words">
                    {`Q${i + 1}. ${lang === 'en' ? r.question_en || r.question_hi : r.question_hi || r.question_en}`}
                  </p>
                  {r.status === 'correct' ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      {t(lang, 'सही', 'Correct')}
                    </span>
                  ) : r.status === 'wrong' ? (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-rose-300">
                      <XCircle className="h-4 w-4" />
                      {t(lang, 'गलत', 'Wrong')}
                    </span>
                  ) : (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#C7C4B8]">
                      <HelpCircle className="h-4 w-4" />
                      {t(lang, 'छोड़ा गया', 'Skipped')}
                    </span>
                  )}
                </div>

                {hasOptionTexts && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {optionKeys.map((k) => {
                      const optTxt = getOptionText(r, k);
                      const isCorrectOpt = r.correct_option === k;
                      const isSelectedOpt = r.selected === k;
                      let optStyle = 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]';
                      if (isCorrectOpt) {
                        optStyle = 'border-emerald-500/70 bg-emerald-950/40 text-emerald-200';
                      } else if (isSelectedOpt && !isCorrectOpt) {
                        optStyle = 'border-rose-500/70 bg-rose-950/40 text-rose-200';
                      }
                      return (
                        <div key={k} className={`rounded-xl border px-3 py-2 text-xs leading-relaxed break-words ${optStyle}`}>
                          <strong className="mr-1.5 font-mono">{`${k}.`}</strong>
                          <span>{optTxt}</span>
                          {isCorrectOpt && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-emerald-300">
                              ({t(lang, 'सही उत्तर', 'Correct')})
                            </span>
                          )}
                          {isSelectedOpt && !isCorrectOpt && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-rose-300">
                              ({t(lang, 'आपका उत्तर', 'Your Choice')})
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span
                    className={`rounded-lg border px-2.5 py-1 ${
                      r.status === 'correct'
                        ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200'
                        : r.status === 'wrong'
                          ? 'border-rose-500/60 bg-rose-950/45 text-rose-200'
                          : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                    }`}
                  >
                    {`${t(lang, 'आपका उत्तर', 'Your Answer')}: ${
                      r.selected
                        ? selectedText
                          ? `${r.selected}. ${selectedText}`
                          : r.selected
                        : t(lang, 'छोड़ा गया', 'Skipped')
                    }`}
                  </span>
                  <span className="rounded-lg border border-emerald-500/60 bg-emerald-950/45 px-2.5 py-1 text-emerald-200">
                    {`${t(lang, 'सही उत्तर', 'Correct Answer')}: ${
                      correctText ? `${r.correct_option}. ${correctText}` : r.correct_option
                    }`}
                  </span>
                </div>

                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs leading-relaxed text-[#D9D6CA] break-words">
                  <span className="font-bold text-[#E8BE59]">
                    {`${t(lang, 'व्याख्या / समझ:', 'Explanation:')} `}
                  </span>
                  <span>
                    {explanationText ||
                      t(
                        lang,
                        `सही विकल्प ${r.correct_option} है।`,
                        `The correct option is ${r.correct_option}.`
                      )}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <ClipboardCheck className="h-6 w-6 shrink-0 text-[#E8BE59]" />
        <h2 className="font-sans text-xl font-extrabold leading-snug text-[#F4F1E8]">
          {t(lang, 'Class 12th मॉक टेस्ट', 'Class 12th Mock Test')}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#C7C4B8]">
            {t(lang, 'विषय चुनें', 'Select Subject')}
          </label>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value as Class12SubjectId | 'all')}
            className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-semibold text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी 6 विषय (Full Syllabus)', 'All 6 Subjects')}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'en' ? s.name_en : s.name_hi}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#C7C4B8]">
            {t(lang, 'प्रश्नों की संख्या', 'Questions')}
          </label>
          <select
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
            className="min-h-[46px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-semibold text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            {[5, 10, 15, 20].map((n) => (
              <option key={n} value={n}>
                {`${n} MCQ`}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/60 bg-amber-950/90 p-3.5 text-xs font-semibold leading-relaxed text-amber-50">
          <Lock className="h-4 w-4 shrink-0 text-amber-300" />
          <span className="break-words">{errorMsg}</span>
        </div>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => void startTest()}
        className="min-h-[48px] w-full rounded-xl bg-[#D9A93E] px-6 text-sm font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
      >
        {busy
          ? t(lang, 'टेस्ट तैयार हो रहा है...', 'Preparing Test...')
          : t(lang, 'मॉक टेस्ट शुरू करें', 'Start Mock Test')}
      </button>

      {publishedTests.length > 0 && (
        <div className="space-y-3 border-t border-[#1E3766] pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-sans text-base font-extrabold text-[#F6DC8C]">
              {t(
                lang,
                `सभी विषय-वार मॉक टेस्ट (${publishedTests.length})`,
                `Subject-Wise Mock Tests (${publishedTests.length})`
              )}
            </h3>
            <span className="rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#C7C4B8]">
              {t(lang, 'सभी 6 विषय शामिल', 'All 6 Subjects Included')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {publishedTests.map((mt) => (
              <div
                key={mt.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#E8BE59] uppercase">
                      {mt.subject_id === 'all'
                        ? t(lang, 'Full Syllabus', 'Full Syllabus')
                        : mt.subject_id}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                        mt.locked ? 'bg-amber-600' : 'bg-emerald-700'
                      }`}
                    >
                      {mt.locked
                        ? `₹49 · ${mt.question_count} Q`
                        : `${mt.question_count} Q · ${mt.duration_minutes} min`}
                    </span>
                  </div>
                  <p className="font-sans text-sm font-bold leading-snug text-[#F4F1E8] break-words">
                    {lang === 'en' ? mt.title_en : mt.title_hi}
                  </p>
                </div>
                {mt.locked ? (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-extrabold text-white hover:bg-amber-500"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, '₹49 में अनलॉक करें', 'Unlock ₹49')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSubjectId(mt.subject_id);
                      setQuestionCount(mt.question_count);
                      void startTest(mt.subject_id, null, mt.question_count);
                    }}
                    className="min-h-[40px] w-full rounded-lg bg-[#D9A93E] px-4 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                  >
                    {t(lang, 'यह मॉक टेस्ट दें →', 'Start This Test →')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
