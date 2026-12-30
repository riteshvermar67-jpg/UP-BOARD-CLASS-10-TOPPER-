import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Filter,
  Lock,
  PieChart,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  XCircle,
} from 'lucide-react';
import type {
  ChapterPerformanceItem,
  Language,
  OnlineTestResultRecord,
  PeriodPerformanceSummary,
  ProgressGraphBucket,
  StudentRecentTestItem,
  SubjectDashboardProgress,
  SubjectId,
  SubjectMeta,
  TestScorePoint,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';
import { StudentPerformanceGraphs } from './StudentPerformanceGraphs.tsx';

interface OverviewMetrics {
  class_name: string;
  total_subjects: number;
  total_tests_attempted: number;
  total_marks_obtained: number;
  total_marks_possible: number;
  total_correct_answers: number;
  total_wrong_answers: number;
  total_unattempted_answers: number;
  overall_accuracy_percent: number;
  average_percentage: number;
  best_test_score: number;
  total_chapters: number;
  completed_chapters: number;
  pending_chapters: number;
  study_progress_percent: number;
}

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  overview: OverviewMetrics;
  subjectProgress: SubjectDashboardProgress[];
  allTests: StudentRecentTestItem[];
  weekly: ProgressGraphBucket[];
  monthly: ProgressGraphBucket[];
  weeklyReport: PeriodPerformanceSummary;
  monthlyReport: PeriodPerformanceSummary;
  weakChapters: ChapterPerformanceItem[];
  strongChapters: ChapterPerformanceItem[];
  testScores: TestScorePoint[];
  onlineTestResults: OnlineTestResultRecord[];
  loading?: boolean;
  onSelectSubject: (
    id: SubjectId,
    chapterId?: number | 'all',
    tab?: 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers'
  ) => void;
  onOpenTests: () => void;
  onOpenFullHistory: () => void;
  onSelectReviewResult: (result: OnlineTestResultRecord) => void;
}

function formatDuration(seconds: number | undefined, lang: Language): string {
  const s = Math.max(0, Number(seconds) || 0);
  if (s === 0) return '—';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem} ${t(lang, 'सेकंड', 'sec')}`;
  return `${mins}${t(lang, 'मि', 'm')} ${rem}${t(lang, 'से', 's')}`;
}

export function StudentPerformanceAnalyticsView({
  lang,
  subjects = SUBJECTS,
  overview,
  subjectProgress,
  allTests,
  weekly,
  monthly,
  weeklyReport,
  monthlyReport,
  weakChapters,
  strongChapters,
  testScores,
  onlineTestResults,
  loading = false,
  onSelectSubject,
  onOpenTests,
  onOpenFullHistory,
  onSelectReviewResult,
}: Props) {
  const [historySubjectFilter, setHistorySubjectFilter] = useState<string>('all');

  const subjectDisplayName = (subjectId: string) => {
    if (subjectId === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
    const found =
      subjects.find((s) => s.id === subjectId) ||
      SUBJECT_MAP[subjectId as SubjectId];
    return found ? t(lang, found.name_hi, found.name_en) : subjectId;
  };

  // Correct vs Incorrect vs Unattempted SVG Donut Chart geometry
  const totalQuestionsTracked =
    overview.total_correct_answers +
    overview.total_wrong_answers +
    overview.total_unattempted_answers;
  const totalAnswered =
    overview.total_correct_answers + overview.total_wrong_answers;

  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const donutSegments = useMemo(() => {
    if (totalQuestionsTracked <= 0) {
      return {
        correctLen: 0,
        wrongLen: 0,
        skippedLen: 0,
        correctPct: 0,
        wrongPct: 0,
        skippedPct: 0,
      };
    }
    const cPct = (overview.total_correct_answers / totalQuestionsTracked) * 100;
    const wPct = (overview.total_wrong_answers / totalQuestionsTracked) * 100;
    const sPct = (overview.total_unattempted_answers / totalQuestionsTracked) * 100;
    return {
      correctLen: (cPct / 100) * donutCircumference,
      wrongLen: (wPct / 100) * donutCircumference,
      skippedLen: (sPct / 100) * donutCircumference,
      correctPct: Math.round(cPct * 10) / 10,
      wrongPct: Math.round(wPct * 10) / 10,
      skippedPct: Math.round(sPct * 10) / 10,
    };
  }, [
    overview.total_correct_answers,
    overview.total_wrong_answers,
    overview.total_unattempted_answers,
    totalQuestionsTracked,
    donutCircumference,
  ]);

  const filteredTests = useMemo(() => {
    if (historySubjectFilter === 'all') return allTests;
    return allTests.filter((item) => item.subject === historySubjectFilter);
  }, [allTests, historySubjectFilter]);

  const onlineResultsById = useMemo(() => {
    const map = new Map<string, OnlineTestResultRecord>();
    for (const r of onlineTestResults) {
      map.set(`ot_${r.id}`, r);
      map.set(`online_${r.id}`, r);
    }
    return map;
  }, [onlineTestResults]);

  const sourceBadge = (source: StudentRecentTestItem['source']) => {
    switch (source) {
      case 'online_test':
        return {
          label: t(lang, 'ऑनलाइन टेस्ट', 'Online Test'),
          cls: 'border-[#D9A93E]/40 bg-[#1A2D54] text-[#F6DC8C]',
        };
      case 'quick_test':
        return {
          label: t(lang, 'अध्याय / मॉक टेस्ट', 'Chapter / Mock'),
          cls: 'border-sky-500/35 bg-sky-950/50 text-sky-300',
        };
      case 'pyq_test':
        return {
          label: t(lang, 'PYQ टेस्ट', 'PYQ Test'),
          cls: 'border-amber-500/35 bg-amber-950/50 text-amber-300',
        };
      default:
        return {
          label: t(lang, 'क्लाउड सिंक', 'Cloud Sync'),
          cls: 'border-emerald-500/35 bg-emerald-950/50 text-emerald-300',
        };
    }
  };

  return (
    <div className="space-y-7">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#D9A93E]/40 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#E8BE59]">
                <Target className="h-3.5 w-3.5" />
                <span>{t(lang, 'मेरा प्रदर्शन एनालिटिक्स (My Performance)', 'My Performance Analytics')}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                <Lock className="h-3 w-3" />
                <span>{t(lang, 'निजी छात्र रिपोर्ट', 'Private Student Report')}</span>
              </span>
            </div>
            <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
              {t(lang, 'वास्तविक अध्ययन एवं परीक्षा प्रदर्शन रिपोर्ट', 'Real Study & Test Performance Report')}
            </h2>
            <p className="text-xs leading-5 text-[#C7C4B8]">
              {t(
                lang,
                'यहाँ दिखाए गए सभी अंक, सटीकता (Accuracy), अध्याय प्रगति तथा कमज़ोर/मज़बूत अध्याय केवल आपकी वास्तविक पढ़ाई और सबमिट किए गए टेस्ट परिणामों पर आधारित हैं।',
                'All marks, accuracy percentages, chapter completion, and weak/strong chapters shown here are calculated strictly from your real study activity and submitted tests.'
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenTests}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>{t(lang, 'नया ऑनलाइन टेस्ट दें', 'Take Online Test')}</span>
            </button>
          </div>
        </div>
      </section>

      {loading && !overview.total_chapters && (
        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 text-center text-xs text-[#C7C4B8]">
          {t(lang, 'आपका प्रदर्शन डेटा लोड हो रहा है...', 'Loading your performance analytics...')}
        </div>
      )}

      {/* SECTION A: Overall Performance KPIs + Correct/Incorrect Accuracy Ring */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
          {/* Chapter Completion % */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'अध्याय पूर्णता %', 'Chapter Completion %')}
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#E8BE59] sm:text-3xl">
              {overview.study_progress_percent}%
            </p>
            <p className="mt-1 font-mono-tabular text-[11px] text-[#C7C4B8]">
              {overview.completed_chapters} / {overview.total_chapters} {t(lang, 'अध्याय पूर्ण', 'chapters')}
            </p>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#071124]">
              <div
                className="h-full rounded-full bg-[#D9A93E] transition-all"
                style={{ width: `${overview.study_progress_percent}%` }}
              />
            </div>
          </div>

          {/* Online Test Obtained / Total Marks */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'प्राप्तांक / कुल अंक', 'Obtained / Total Marks')}
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {overview.total_marks_obtained}
              <span className="text-base font-medium text-[#959BB0]">
                /{overview.total_marks_possible}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[#C7C4B8]">
              {overview.total_tests_attempted > 0
                ? t(lang, `${overview.total_tests_attempted} टेस्ट से कुल अंक`, `Across ${overview.total_tests_attempted} tests`)
                : t(lang, 'अभी कोई टेस्ट नहीं दिया', 'No tests submitted yet')}
            </p>
          </div>

          {/* Overall Accuracy % */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'कुल सटीकता (Accuracy)', 'Overall Accuracy %')}
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-sky-300 sm:text-3xl">
              {overview.overall_accuracy_percent}%
            </p>
            <p className="mt-1 font-mono-tabular text-[11px] text-[#C7C4B8]">
              {overview.total_correct_answers} / {totalAnswered}{' '}
              {t(lang, 'उत्तरित सही', 'answered right')}
            </p>
          </div>

          {/* Average Test Score % */}
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'औसत टेस्ट प्रतिशत', 'Average Test Score')}
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300 sm:text-3xl">
              {overview.average_percentage}%
            </p>
            <p className="mt-1 text-[11px] text-[#C7C4B8]">
              {t(lang, 'सर्वश्रेष्ठ:', 'Best:')}{' '}
              <strong className="font-mono-tabular text-[#E8BE59]">{overview.best_test_score}%</strong>
            </p>
          </div>

          {/* Correct Answers */}
          <div className="rounded-2xl border border-emerald-500/30 bg-[#0B1830] p-4">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{t(lang, 'सही उत्तर (Correct)', 'Correct Answers')}</span>
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300 sm:text-3xl">
              {overview.total_correct_answers}
            </p>
            <p className="mt-1 text-[11px] text-[#959BB0]">
              {t(lang, 'कुल सही MCQ उत्तर', 'Total right answers')}
            </p>
          </div>

          {/* Incorrect Answers */}
          <div className="rounded-2xl border border-rose-500/30 bg-[#0B1830] p-4">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-300">
              <XCircle className="h-3.5 w-3.5" />
              <span>{t(lang, 'गलत उत्तर (Incorrect)', 'Incorrect Answers')}</span>
            </p>
            <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-rose-300 sm:text-3xl">
              {overview.total_wrong_answers}
            </p>
            <p className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
              {t(lang, 'अनुत्तरित:', 'Skipped:')} {overview.total_unattempted_answers}
            </p>
          </div>
        </div>

        {/* Correct vs Incorrect SVG Donut Chart */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 lg:col-span-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
              <PieChart className="h-3.5 w-3.5" />
              <span>{t(lang, 'उत्तर विश्लेषण (सही बनाम गलत)', 'Answer Breakdown (Correct vs. Incorrect)')}</span>
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
              {t(lang, 'सही, गलत एवं अनुत्तरित प्रश्नों का रिकॉर्ड', 'Correct, Incorrect & Skipped Record')}
            </h3>
          </div>

          <div className="my-4 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 140 140" className="h-36 w-36 -rotate-90" role="img" aria-label={t(lang, 'सटीकता चार्ट', 'Accuracy Donut Chart')}>
                <circle
                  cx="70"
                  cy="70"
                  r={donutRadius}
                  fill="none"
                  stroke="#1E3766"
                  strokeWidth="14"
                />
                {totalQuestionsTracked > 0 && (
                  <>
                    <circle
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke="#34D399"
                      strokeWidth="14"
                      strokeDasharray={`${donutSegments.correctLen} ${donutCircumference}`}
                      strokeDashoffset={0}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke="#FB7185"
                      strokeWidth="14"
                      strokeDasharray={`${donutSegments.wrongLen} ${donutCircumference}`}
                      strokeDashoffset={-donutSegments.correctLen}
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={donutRadius}
                      fill="none"
                      stroke="#64748B"
                      strokeWidth="14"
                      strokeDasharray={`${donutSegments.skippedLen} ${donutCircumference}`}
                      strokeDashoffset={-(donutSegments.correctLen + donutSegments.wrongLen)}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
                  {overview.overall_accuracy_percent}%
                </span>
                <span className="text-[10px] font-semibold text-[#959BB0]">
                  {t(lang, 'सटीकता', 'Accuracy')}
                </span>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                <span className="inline-flex items-center gap-2 text-[#E6E2D6]">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  {t(lang, 'सही उत्तर', 'Correct')}
                </span>
                <span className="font-mono-tabular font-bold text-emerald-300">
                  {overview.total_correct_answers} ({donutSegments.correctPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                <span className="inline-flex items-center gap-2 text-[#E6E2D6]">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                  {t(lang, 'गलत उत्तर', 'Incorrect')}
                </span>
                <span className="font-mono-tabular font-bold text-rose-300">
                  {overview.total_wrong_answers} ({donutSegments.wrongPct}%)
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2">
                <span className="inline-flex items-center gap-2 text-[#E6E2D6]">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
                  {t(lang, 'अनुत्तरित', 'Skipped')}
                </span>
                <span className="font-mono-tabular font-bold text-[#C7C4B8]">
                  {overview.total_unattempted_answers} ({donutSegments.skippedPct}%)
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-[#959BB0]">
            {totalQuestionsTracked > 0
              ? t(
                  lang,
                  `कुल ${totalQuestionsTracked} परीक्षा प्रश्नों का वास्तविक रिकॉर्ड दर्ज है।`,
                  `Real record tracked across ${totalQuestionsTracked} test questions.`
                )
              : t(
                  lang,
                  'ऑनलाइन टेस्ट या अध्याय MCQ टेस्ट सबमिट करते ही आपका सटीकता चार्ट अपडेट हो जाएगा।',
                  'Submit an Online Test or Chapter MCQ Test to populate your real accuracy chart.'
                )}
          </p>
        </div>
      </section>

      {/* SECTION B: Weekly & Monthly Performance Reports */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
              <Calendar className="h-3.5 w-3.5" />
              <span>{t(lang, 'साप्ताहिक एवं मासिक प्रदर्शन रिपोर्ट', 'Weekly & Monthly Performance Reports')}</span>
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'पिछले 7 दिन और पिछले 30 दिन की सारांश रिपोर्ट', 'Last 7 Days vs. Last 30 Days Summary')}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            {
              key: 'weekly',
              report: weeklyReport,
              badge: t(lang, 'साप्ताहिक रिपोर्ट (7 दिन)', 'Weekly Report (7 Days)'),
              accent: 'border-[#D9A93E]/45',
            },
            {
              key: 'monthly',
              report: monthlyReport,
              badge: t(lang, 'मासिक रिपोर्ट (30 दिन)', 'Monthly Report (30 Days)'),
              accent: 'border-sky-500/35',
            },
          ].map(({ key, report, badge, accent }) => (
            <div key={key} className={`rounded-2xl border ${accent} bg-[#0B1830] p-5`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs font-bold text-[#E8BE59]">
                  {badge}
                </span>
                <span className="font-mono-tabular text-xs text-[#959BB0]">
                  {t(lang, 'कुल गतिविधियाँ:', 'Activities:')}{' '}
                  <strong className="text-[#F4F1E8]">{report.activities}</strong>
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                  <p className="text-[10px] text-[#959BB0]">{t(lang, 'दिए गए टेस्ट', 'Tests Taken')}</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-[#F4F1E8]">
                    {report.tests_taken}
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                  <p className="text-[10px] text-[#959BB0]">{t(lang, 'अंक (Marks)', 'Marks')}</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-[#E8BE59]">
                    {report.marks_obtained}/{report.total_marks}
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                  <p className="text-[10px] text-[#959BB0]">{t(lang, 'सटीकता %', 'Accuracy %')}</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-sky-300">
                    {report.accuracy_percent}%
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                  <p className="text-[10px] text-[#959BB0]">{t(lang, 'औसत स्कोर', 'Avg Score')}</p>
                  <p className="mt-1 font-mono-tabular text-lg font-bold text-emerald-300">
                    {report.avg_score_percent}%
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] pt-3 text-xs text-[#C7C4B8]">
                <span className="font-mono-tabular">
                  {t(lang, 'सही:', 'Correct:')}{' '}
                  <strong className="text-emerald-300">{report.correct_answers}</strong> ·{' '}
                  {t(lang, 'गलत:', 'Wrong:')}{' '}
                  <strong className="text-rose-300">{report.wrong_answers}</strong>
                </span>
                <span className="font-mono-tabular">
                  {t(lang, 'पूर्ण अध्याय:', 'Chapters Done:')}{' '}
                  <strong className="text-[#E8BE59]">{report.chapters_completed}</strong>
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Embedded Interactive Progress Charts & Graphs */}
        <StudentPerformanceGraphs
          lang={lang}
          subjects={subjects}
          weekly={weekly}
          monthly={monthly}
          subjectProgress={subjectProgress}
          testScores={testScores}
          onOpenTests={onOpenTests}
        />
      </section>

      {/* SECTION C: Separate Progress Report for Each of the 6 Subjects */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
              <BookOpen className="h-3.5 w-3.5" />
              <span>{t(lang, 'सभी 6 विषयों की अलग प्रगति रिपोर्ट', 'Individual Subject Progress Reports (All 6 Subjects)')}</span>
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'विषयवार अध्याय पूर्णता, प्राप्तांक और सटीकता', 'Subject-Wise Chapter Completion, Marks & Accuracy')}
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subjectProgress.map((sp) => {
            const obtained = sp.total_marks_obtained ?? 0;
            const possible = sp.total_marks_possible ?? 0;
            const correct = sp.correct_answers ?? 0;
            const wrong = sp.wrong_answers ?? 0;
            const accuracy = sp.accuracy_percent ?? 0;
            const weakCount = sp.weak_chapters_count ?? 0;
            const strongCount = sp.strong_chapters_count ?? 0;

            return (
              <div
                key={sp.subject_id}
                className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate text-base font-bold text-[#F4F1E8]">
                        {subjectDisplayName(sp.subject_id)}
                      </h4>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#959BB0]">
                        {sp.completed_chapters}/{sp.total_chapters}{' '}
                        {t(lang, 'अध्याय पूर्ण', 'Chapters Done')} · {sp.pending_chapters}{' '}
                        {t(lang, 'शेष', 'Pending')}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-1 font-mono-tabular text-xs font-bold text-[#E8BE59]">
                      {sp.chapter_percent}%
                    </span>
                  </div>

                  {/* Chapter Completion Bar */}
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#071124]">
                      <div
                        className="h-full rounded-full bg-[#D9A93E] transition-all"
                        style={{ width: `${sp.chapter_percent}%` }}
                      />
                    </div>
                  </div>

                  {/* Subject Marks, Accuracy & Correct/Wrong Metrics */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <p className="text-[10px] text-[#959BB0]">
                        {t(lang, 'प्राप्तांक / कुल अंक', 'Obtained / Total')}
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-bold text-[#F4F1E8]">
                        {obtained}/{possible}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <p className="text-[10px] text-[#959BB0]">
                        {t(lang, 'सटीकता (Accuracy)', 'Accuracy %')}
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-bold text-sky-300">
                        {accuracy}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <p className="text-[10px] text-[#959BB0]">
                        {t(lang, 'औसत / सर्वश्रेष्ठ', 'Avg / Best %')}
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-bold text-emerald-300">
                        {sp.average_score}% / {sp.best_score}%
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                      <p className="text-[10px] text-[#959BB0]">
                        {t(lang, 'सही / गलत (टेस्ट)', 'Correct / Wrong')}
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-bold">
                        <span className="text-emerald-300">{correct}✓</span>{' '}
                        <span className="text-[#959BB0]">/</span>{' '}
                        <span className="text-rose-300">{wrong}✗</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded-md border border-[#1E3766] bg-[#071124] px-2 py-0.5 font-mono-tabular text-[#C7C4B8]">
                      {sp.tests_attempted} {t(lang, 'टेस्ट', 'Tests')}
                    </span>
                    {weakCount > 0 && (
                      <span className="rounded-md border border-rose-500/35 bg-rose-950/40 px-2 py-0.5 font-semibold text-rose-300">
                        {weakCount} {t(lang, 'कमज़ोर अध्याय', 'Weak Ch')}
                      </span>
                    )}
                    {strongCount > 0 && (
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-950/40 px-2 py-0.5 font-semibold text-emerald-300">
                        {strongCount} {t(lang, 'मज़बूत अध्याय', 'Strong Ch')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2 border-t border-[#1E3766] pt-3">
                  <button
                    type="button"
                    onClick={() => onSelectSubject(sp.subject_id, 'all', 'notes')}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60 hover:text-[#E8BE59]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{t(lang, 'अध्याय पढ़ें', 'Study')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSubject(sp.subject_id, 'all', 'mcq')}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E]/15 px-3 py-1.5 text-xs font-bold text-[#F6DC8C] ring-1 ring-[#D9A93E]/40 hover:bg-[#D9A93E] hover:text-[#071124]"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>{t(lang, 'टेस्ट दें', 'Practice')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION D: Weak Chapters & Strong Chapters */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Weak Chapters */}
        <div className="space-y-4 rounded-2xl border border-rose-500/35 bg-[#0B1830] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>{t(lang, 'सुधार हेतु पहचान (< 60% स्कोर)', 'Needs Revision (< 60% Score)')}</span>
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                {t(lang, 'कमज़ोर अध्याय (Weak Chapters)', 'Weak Chapters')}
              </h3>
            </div>
            <span className="rounded-lg border border-rose-500/35 bg-rose-950/40 px-2.5 py-1 font-mono-tabular text-xs font-bold text-rose-300">
              {weakChapters.length}
            </span>
          </div>

          {weakChapters.length === 0 ? (
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs leading-6 text-[#C7C4B8]">
              {overview.total_tests_attempted === 0
                ? t(
                    lang,
                    'अभी तक कोई अध्याय-वार टेस्ट नहीं दिया गया है। अध्याय टेस्ट सबमिट करने पर 60% से कम स्कोर वाले कमज़ोर अध्याय स्वतः यहाँ चिन्हित हो जाएंगे।',
                    'No chapter tests submitted yet. Once you attempt chapter tests, any chapter below 60% will be flagged here automatically for focused revision.'
                  )
                : t(
                    lang,
                    'शानदार! अभी आपके किसी भी टेस्ट किए गए अध्याय में 60% से कम स्कोर नहीं है।',
                    'Great work! None of your tested chapters are currently below 60%.'
                  )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {weakChapters.map((ch) => (
                <div
                  key={`weak_${ch.chapter_id}`}
                  className="flex flex-col gap-3 rounded-xl border border-rose-500/25 bg-[#071124] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-md border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 font-semibold text-[#E8BE59]">
                        {subjectDisplayName(ch.subject_id)}
                      </span>
                      <span className="font-mono-tabular text-[#959BB0]">
                        {t(lang, `अध्याय ${ch.chapter_number}`, `Ch ${ch.chapter_number}`)} ·{' '}
                        {ch.tests_count} {t(lang, 'प्रयास', 'attempts')}
                      </span>
                    </div>
                    <p className="truncate text-sm font-bold text-[#F4F1E8]">
                      {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#C7C4B8]">
                      {t(lang, 'स्कोर:', 'Score:')}{' '}
                      <strong className="text-rose-300">{ch.avg_score_percent ?? 0}%</strong> ·{' '}
                      {t(lang, 'सटीकता:', 'Accuracy:')}{' '}
                      <strong className="text-sky-300">{ch.accuracy_percent ?? 0}%</strong> ·{' '}
                      <span className="text-emerald-300">{ch.correct_answers}✓</span> /{' '}
                      <span className="text-rose-300">{ch.wrong_answers}✗</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectSubject(ch.subject_id, ch.chapter_id, 'notes')}
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-500/20 px-3.5 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-500/40 hover:bg-rose-500 hover:text-white"
                  >
                    <span>{t(lang, 'रिवीजन करें', 'Revise')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Strong Chapters */}
        <div className="space-y-4 rounded-2xl border border-emerald-500/35 bg-[#0B1830] p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <Trophy className="h-3.5 w-3.5" />
                <span>{t(lang, 'उत्कृष्ट पकड़ (≥ 75% टेस्ट या पूर्ण अध्याय)', 'Mastered (≥ 75% Test or Completed)')}</span>
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                {t(lang, 'मज़बूत अध्याय (Strong Chapters)', 'Strong Chapters')}
              </h3>
            </div>
            <span className="rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 font-mono-tabular text-xs font-bold text-emerald-300">
              {strongChapters.length}
            </span>
          </div>

          {strongChapters.length === 0 ? (
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs leading-6 text-[#C7C4B8]">
              {t(
                lang,
                'अभी तक कोई मज़बूत अध्याय दर्ज नहीं है। अध्याय नोट्स पूर्ण करें या अध्याय टेस्ट में 75% या अधिक अंक लाएँ — आपके मज़बूत अध्याय स्वतः यहाँ दिखेंगे।',
                'No strong chapters recorded yet. Complete chapter notes or score 75%+ on chapter tests and your strong chapters will appear here automatically.'
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {strongChapters.map((ch) => (
                <div
                  key={`strong_${ch.chapter_id}`}
                  className="flex flex-col gap-3 rounded-xl border border-emerald-500/25 bg-[#071124] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-md border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 font-semibold text-[#E8BE59]">
                        {subjectDisplayName(ch.subject_id)}
                      </span>
                      <span className="font-mono-tabular text-[#959BB0]">
                        {t(lang, `अध्याय ${ch.chapter_number}`, `Ch ${ch.chapter_number}`)}
                      </span>
                      <span className="rounded-md border border-emerald-500/35 bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        {ch.reason === 'high_test_score'
                          ? t(lang, 'टेस्ट मास्टरी', 'Test Mastery')
                          : t(lang, 'अध्याय पूर्ण', 'Notes Completed')}
                      </span>
                    </div>
                    <p className="truncate text-sm font-bold text-[#F4F1E8]">
                      {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#C7C4B8]">
                      {ch.reason === 'high_test_score' ? (
                        <>
                          {t(lang, 'औसत स्कोर:', 'Avg Score:')}{' '}
                          <strong className="text-emerald-300">{ch.avg_score_percent ?? 0}%</strong> ·{' '}
                          {t(lang, 'सटीकता:', 'Accuracy:')}{' '}
                          <strong className="text-sky-300">{ch.accuracy_percent ?? 0}%</strong> ·{' '}
                          <span className="text-emerald-300">{ch.correct_answers}✓</span> /{' '}
                          <span className="text-rose-300">{ch.wrong_answers}✗</span>
                        </>
                      ) : (
                        <span className="text-[#959BB0]">
                          {t(
                            lang,
                            'नोट्स अध्ययन पूर्ण · स्कोर दर्ज करने के लिए अध्याय टेस्ट दें',
                            'Chapter notes completed · Take chapter test to record score'
                          )}
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectSubject(
                        ch.subject_id,
                        ch.chapter_id,
                        ch.reason === 'high_test_score' ? 'notes' : 'mcq'
                      )
                    }
                    className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500 hover:text-[#071124]"
                  >
                    <span>
                      {ch.reason === 'high_test_score'
                        ? t(lang, 'खोलें', 'Open')
                        : t(lang, 'टेस्ट दें', 'Take Test')}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SECTION E: Previous Test Results & Test-wise Accuracy History */}
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
              <Award className="h-3.5 w-3.5" />
              <span>{t(lang, 'पिछले टेस्ट परिणाम एवं टेस्ट-वार सटीकता', 'Previous Test Results & Test-Wise Accuracy')}</span>
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
              {t(lang, `टेस्ट इतिहास (${filteredTests.length})`, `Previous Test Results (${filteredTests.length})`)}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenFullHistory}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/45 bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>{t(lang, 'विस्तृत टेस्ट इतिहास', 'Full Test History')}</span>
            </button>
          </div>
        </div>

        {/* Subject Filter Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Filter className="h-4 w-4 shrink-0 text-[#959BB0]" />
          <button
            type="button"
            onClick={() => setHistorySubjectFilter('all')}
            className={`min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
              historySubjectFilter === 'all'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
            }`}
          >
            {t(lang, 'सभी विषय', 'All Subjects')}
          </button>
          {subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setHistorySubjectFilter(sub.id)}
              className={`min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                historySubjectFilter === sub.id
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, sub.name_hi, sub.name_en)}
            </button>
          ))}
        </div>

        {filteredTests.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-7 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#E8BE59]/75" />
            <p className="mt-2.5 text-sm font-bold text-[#F4F1E8]">
              {t(lang, 'इस फ़िल्टर में अभी कोई टेस्ट परिणाम नहीं है', 'No Test Results Recorded Yet')}
            </p>
            <p className="mt-1 text-xs text-[#959BB0]">
              {t(
                lang,
                'ऑनलाइन टेस्ट या अध्याय MCQ प्रैक्टिस पूरा करें — आपका वास्तविक स्कोर, सही/गलत उत्तर और सटीकता % यहाँ सहेजा जाएगा।',
                'Complete an Online Test or Chapter MCQ Practice to see your real marks, correct/incorrect answers, and test-wise accuracy here.'
              )}
            </p>
            <button
              type="button"
              onClick={onOpenTests}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <span>{t(lang, 'ऑनलाइन टेस्ट शुरू करें', 'Start Online Test')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {filteredTests.map((item) => {
                const badge = sourceBadge(item.source);
                const reviewRec = onlineResultsById.get(item.id);
                const answered = item.correct_count + item.wrong_count;
                const accuracyPct =
                  typeof item.accuracy_percent === 'number'
                    ? item.accuracy_percent
                    : answered > 0
                      ? Math.round((item.correct_count / answered) * 1000) / 10
                      : 0;
                const unattempted =
                  typeof item.unattempted_count === 'number'
                    ? item.unattempted_count
                    : Math.max(0, item.total_questions - answered);

                return (
                  <div
                    key={item.id}
                    className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="font-semibold text-[#E8BE59]">
                            {subjectDisplayName(item.subject)}
                          </span>
                        </div>
                        <p className="mt-1 font-bold text-[#F4F1E8]">{item.title}</p>
                        {item.chapter_title && (
                          <p className="text-[11px] text-[#959BB0]">{item.chapter_title}</p>
                        )}
                      </div>
                      <span className="shrink-0 rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2.5 py-1 font-mono-tabular font-bold text-[#E8BE59]">
                        {item.percentage}%
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#1E3766] bg-[#0B1830] p-2.5 text-center font-mono-tabular">
                      <div>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'अंक', 'Marks')}</p>
                        <p className="font-bold text-[#F4F1E8]">
                          {item.obtained_marks}/{item.total_marks}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'सटीकता', 'Accuracy')}</p>
                        <p className="font-bold text-sky-300">{accuracyPct}%</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#959BB0]">{t(lang, 'सही/गलत', 'R / W')}</p>
                        <p className="font-bold">
                          <span className="text-emerald-300">{item.correct_count}</span>/
                          <span className="text-rose-300">{item.wrong_count}</span>
                          {unattempted > 0 && (
                            <span className="text-[#959BB0]">/{unattempted}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#959BB0]">
                      <span className="inline-flex items-center gap-1 font-mono-tabular">
                        <Clock className="h-3 w-3" />
                        {formatDuration(item.duration_seconds, lang)} ·{' '}
                        {new Date(item.created_at).toLocaleDateString('hi-IN')}
                      </span>
                      {reviewRec && (
                        <button
                          type="button"
                          onClick={() => onSelectReviewResult(reviewRec)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2.5 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{t(lang, 'समीक्षा', 'Review')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-xl border border-[#1E3766] bg-[#071124] md:block">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[#1E3766] text-[#959BB0]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t(lang, 'टेस्ट एवं विषय', 'Test & Subject')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'प्राप्तांक / कुल', 'Obtained / Total')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'सही / गलत / छूटे', 'Correct / Wrong / Skip')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'सटीकता %', 'Accuracy %')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'प्रतिशत %', 'Score %')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'तिथि एवं समय', 'Date & Time')}</th>
                    <th className="px-3 py-3 text-right font-semibold">{t(lang, 'विवरण', 'Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E3766]/70">
                  {filteredTests.map((item) => {
                    const badge = sourceBadge(item.source);
                    const reviewRec = onlineResultsById.get(item.id);
                    const answered = item.correct_count + item.wrong_count;
                    const accuracyPct =
                      typeof item.accuracy_percent === 'number'
                        ? item.accuracy_percent
                        : answered > 0
                          ? Math.round((item.correct_count / answered) * 1000) / 10
                          : 0;
                    const unattempted =
                      typeof item.unattempted_count === 'number'
                        ? item.unattempted_count
                        : Math.max(0, item.total_questions - answered);

                    return (
                      <tr key={item.id} className="text-[#E6E2D6] hover:bg-[#0B1830]/60">
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#F4F1E8]">{item.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                            <span className="text-[#E8BE59]">{subjectDisplayName(item.subject)}</span>
                            {item.chapter_title && (
                              <span className="text-[#959BB0]">· {item.chapter_title}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono-tabular font-semibold text-[#F4F1E8]">
                          {item.obtained_marks} / {item.total_marks}
                        </td>
                        <td className="px-3 py-3 font-mono-tabular">
                          <span className="font-semibold text-emerald-300">{item.correct_count}✓</span>{' '}
                          /{' '}
                          <span className="font-semibold text-rose-300">{item.wrong_count}✗</span>{' '}
                          / <span className="text-[#959BB0]">{unattempted}–</span>
                        </td>
                        <td className="px-3 py-3 font-mono-tabular font-bold text-sky-300">
                          {accuracyPct}%
                        </td>
                        <td className="px-3 py-3 font-mono-tabular font-bold text-[#E8BE59]">
                          {item.percentage}%
                        </td>
                        <td className="px-3 py-3 font-mono-tabular text-[#959BB0]">
                          <div>{new Date(item.created_at).toLocaleDateString('hi-IN')}</div>
                          <div className="text-[10px]">{formatDuration(item.duration_seconds, lang)}</div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {reviewRec ? (
                            <button
                              type="button"
                              onClick={() => onSelectReviewResult(reviewRec)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2.5 py-1 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>{t(lang, 'समीक्षा', 'Review')}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#959BB0]">—</span>
                          )}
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
  );
}
