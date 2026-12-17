import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  RefreshCw,
  Search,
  Target,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AdminPerformanceAnalyticsResponse,
  Language,
  SubjectId,
} from '../types.ts';
import { SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  onFeedback?: (msg: { type: 'success' | 'error'; text: string }) => void;
}

type SortKey = 'avg_score' | 'chapter_percent' | 'tests_attempted' | 'accuracy_percent' | 'last_activity';
type FilterMode = 'all' | 'tested' | 'active';

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function AdminPerformanceAnalyticsView({ lang, onFeedback }: Props) {
  const [data, setData] = useState<AdminPerformanceAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('weekly');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortBy, setSortBy] = useState<SortKey>('avg_score');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AdminPerformanceAnalyticsResponse>(
        '/api/admin/performance-analytics'
      );
      setData(res);
    } catch (err: any) {
      const msg =
        err instanceof Error
          ? err.message
          : t(lang, 'छात्र प्रदर्शन एनालिटिक्स लोड नहीं हो सका।', 'Failed to load student performance analytics.');
      setError(msg);
      if (onFeedback) onFeedback({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }, [lang, onFeedback]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const subjectLabel = (id: string) => {
    const sub = SUBJECT_MAP[id as SubjectId];
    return sub ? t(lang, sub.name_hi, sub.name_en) : id;
  };

  const activeBuckets = useMemo(
    () => (timeframe === 'weekly' ? data?.weekly ?? [] : data?.monthly ?? []),
    [data, timeframe]
  );

  const maxBucketActivity = useMemo(
    () => Math.max(1, ...activeBuckets.map((b) => Math.max(b.activities, b.tests))),
    [activeBuckets]
  );

  const filteredStudents = useMemo(() => {
    const list = data?.students ?? [];
    const q = search.trim().toLowerCase();
    const filtered = list.filter((st) => {
      if (filterMode === 'tested' && st.tests_attempted === 0) return false;
      if (filterMode === 'active' && st.account_status !== 'active') return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q) ||
        (st.phone || '').toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'chapter_percent':
          return b.chapter_percent - a.chapter_percent || b.completed_chapters - a.completed_chapters;
        case 'tests_attempted':
          return b.tests_attempted - a.tests_attempted || b.avg_score_percent - a.avg_score_percent;
        case 'accuracy_percent':
          return b.accuracy_percent - a.accuracy_percent || b.correct_answers - a.correct_answers;
        case 'last_activity': {
          const tA = a.last_activity_at ? new Date(a.last_activity_at).getTime() : 0;
          const tB = b.last_activity_at ? new Date(b.last_activity_at).getTime() : 0;
          return tB - tA;
        }
        case 'avg_score':
        default:
          return b.avg_score_percent - a.avg_score_percent || b.tests_attempted - a.tests_attempted;
      }
    });
  }, [data?.students, search, filterMode, sortBy]);

  const handleExportCsv = () => {
    if (!filteredStudents.length) return;
    const headers = [
      'Student ID',
      'Name',
      'Email',
      'Phone',
      'Account Status',
      'Subscription',
      'Completed Chapters',
      'Total Chapters',
      'Chapter Completion %',
      'Tests Attempted',
      'Obtained Marks',
      'Total Marks',
      'Correct Answers',
      'Wrong Answers',
      'Accuracy %',
      'Average Score %',
      'Best Score %',
      'Weak Chapters',
      'Strong Chapters',
      'Last Activity',
    ];

    const rows = filteredStudents.map((s) => [
      s.student_id,
      s.name,
      s.email,
      s.phone || '',
      s.account_status,
      s.subscription_status,
      s.completed_chapters,
      s.total_chapters,
      s.chapter_percent,
      s.tests_attempted,
      s.marks_obtained,
      s.total_marks,
      s.correct_answers,
      s.wrong_answers,
      s.accuracy_percent,
      s.avg_score_percent,
      s.best_score_percent,
      s.weak_chapters_count,
      s.strong_chapters_count,
      s.last_activity_at || '',
    ]);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `student-performance-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (onFeedback) {
      onFeedback({
        type: 'success',
        text: t(
          lang,
          `${filteredStudents.length} छात्रों की प्रदर्शन CSV रिपोर्ट डाउनलोड हो गई।`,
          `Exported CSV performance report for ${filteredStudents.length} students.`
        ),
      });
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#C7C4B8]">
        {t(lang, 'समग्र छात्र प्रदर्शन डेटा लोड हो रहा है...', 'Loading overall student performance analytics...')}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-xs text-rose-200">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => void loadAnalytics()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-1.5 font-bold text-[#071124]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{t(lang, 'पुनः प्रयास करें', 'Retry')}</span>
        </button>
      </div>
    );
  }

  const ov = data?.overview;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
            <Target className="h-4 w-4" />
            <span>{t(lang, 'एडमिन समग्र छात्र प्रदर्शन एनालिटिक्स', 'Admin Overall Student Performance Analytics')}</span>
          </p>
          <h2 className="mt-0.5 text-lg font-bold text-[#F4F1E8] sm:text-xl">
            {t(lang, 'सभी 6 विषयों एवं छात्रों की वास्तविक प्रगति रिपोर्ट', 'Real Performance Across All Students & 6 Subjects')}
          </h2>
          <p className="mt-0.5 text-xs text-[#959BB0]">
            {t(
              lang,
              'केवल पंजीकृत छात्रों के वास्तविक अध्याय पूर्णता और सबमिट किए गए ऑनलाइन/अध्याय/PYQ टेस्ट से संकलित।',
              'Aggregated strictly from real student chapter progress and submitted online, chapter, and PYQ tests.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            disabled={loading}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रीफ़्रेश', 'Refresh')}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t(lang, 'CSV रिपोर्ट डाउनलोड', 'Export CSV')}</span>
          </button>
        </div>
      </div>

      {/* Platform-Wide Overall KPI Cards */}
      {ov && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
              <Users className="h-3.5 w-3.5 text-[#E8BE59]" />
              <span>{t(lang, 'कुल छात्र', 'Total Students')}</span>
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
              {ov.total_students}
            </p>
            <p className="mt-0.5 text-[10px] text-emerald-300">
              {ov.active_students} {t(lang, 'सक्रिय', 'active')} · {ov.students_tested}{' '}
              {t(lang, 'टेस्ट दिए', 'tested')}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
              <BookOpen className="h-3.5 w-3.5 text-[#E8BE59]" />
              <span>{t(lang, 'औसत अध्याय पूर्णता', 'Avg Chapter %')}</span>
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
              {ov.avg_chapter_completion_percent}%
            </p>
            <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">
              {ov.total_chapters} {t(lang, 'कुल अध्याय', 'total chapters')}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
              <ClipboardCheck className="h-3.5 w-3.5 text-sky-300" />
              <span>{t(lang, 'कुल टेस्ट प्रयास', 'Tests Attempted')}</span>
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-sky-300">
              {ov.total_tests_attempted}
            </p>
            <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">
              {ov.total_marks_obtained}/{ov.total_marks_possible} {t(lang, 'अंक', 'marks')}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] text-[#959BB0]">
              {t(lang, 'औसत टेस्ट स्कोर', 'Avg Test Score')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
              {ov.avg_score_percent}%
            </p>
            <p className="mt-0.5 text-[10px] text-[#959BB0]">
              {t(lang, 'सभी सबमिट टेस्ट का औसत', 'Across submitted tests')}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] text-[#959BB0]">
              {t(lang, 'समग्र सटीकता %', 'Overall Accuracy')}
            </p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-sky-300">
              {ov.overall_accuracy_percent}%
            </p>
            <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">
              {t(lang, 'सही / (सही + गलत)', 'Correct / Answered')}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-[11px] text-[#959BB0]">
              {t(lang, 'सही बनाम गलत उत्तर', 'Correct vs. Wrong')}
            </p>
            <p className="mt-1 font-mono-tabular text-xl font-bold">
              <span className="text-emerald-300">{ov.total_correct_answers}✓</span>{' '}
              <span className="text-[#959BB0]">/</span>{' '}
              <span className="text-rose-300">{ov.total_wrong_answers}✗</span>
            </p>
            <p className="mt-0.5 text-[10px] text-[#959BB0]">
              {t(lang, 'कुल उत्तरित प्रश्न', 'Total answered MCQs')}
            </p>
          </div>
        </div>
      )}

      {/* Weekly/Monthly Platform Trend + Challenging Chapters */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weekly / Monthly Platform Chart */}
        <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <Calendar className="h-3.5 w-3.5" />
                <span>
                  {timeframe === 'weekly'
                    ? t(lang, 'साप्ताहिक छात्र गतिविधि (पिछले 7 दिन)', 'Weekly Student Activity (Last 7 Days)')
                    : t(lang, 'मासिक छात्र गतिविधि (पिछले 6 माह)', 'Monthly Student Activity (Last 6 Months)')}
                </span>
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                {t(lang, 'प्लेटफ़ॉर्म टेस्ट एवं अध्ययन प्रगति ग्राफ़', 'Platform Study & Test Performance Trend')}
              </h3>
            </div>
            <div className="inline-flex rounded-xl border border-[#1E3766] bg-[#071124] p-1">
              <button
                type="button"
                onClick={() => setTimeframe('weekly')}
                className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-semibold ${
                  timeframe === 'weekly'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'साप्ताहिक', 'Weekly')}
              </button>
              <button
                type="button"
                onClick={() => setTimeframe('monthly')}
                className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-semibold ${
                  timeframe === 'monthly'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'मासिक', 'Monthly')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
            <div className="flex h-44 items-end justify-between gap-2 sm:gap-3">
              {activeBuckets.map((bucket) => {
                const actHeight =
                  bucket.activities > 0
                    ? Math.max(12, Math.round((bucket.activities / maxBucketActivity) * 100))
                    : 4;
                const scoreHeight =
                  bucket.avg_score !== null ? Math.max(10, Math.round(bucket.avg_score)) : 0;
                return (
                  <div
                    key={bucket.key}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                  >
                    <div className="flex h-32 w-full items-end justify-center gap-1">
                      <div
                        title={`${bucket.label}: ${bucket.activities} ${t(lang, 'गतिविधियाँ', 'activities')}, ${bucket.tests} ${t(lang, 'टेस्ट', 'tests')}`}
                        className={`w-3.5 rounded-t-md transition-all sm:w-5 ${
                          bucket.activities > 0 ? 'bg-[#D9A93E]' : 'bg-[#1E3766]/60'
                        }`}
                        style={{ height: `${actHeight}%` }}
                      />
                      {bucket.avg_score !== null && (
                        <div
                          title={`${bucket.label}: ${bucket.avg_score}% ${t(lang, 'औसत स्कोर', 'avg score')}`}
                          className="w-3.5 rounded-t-md bg-emerald-400 transition-all sm:w-5"
                          style={{ height: `${scoreHeight}%` }}
                        />
                      )}
                    </div>
                    <span className="font-mono-tabular text-[10px] font-semibold text-[#C7C4B8]">
                      {bucket.label}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#959BB0]">
                      {bucket.avg_score !== null
                        ? `${bucket.avg_score}%`
                        : bucket.activities > 0
                          ? `${bucket.activities}✓`
                          : '0'}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[#1E3766] pt-2.5 text-[11px] text-[#959BB0]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D9A93E]" />
                {t(lang, 'कुल छात्र गतिविधियाँ', 'Student Activities')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                {t(lang, 'औसत टेस्ट स्कोर %', 'Avg Test Score %')}
              </span>
            </div>
          </div>
        </div>

        {/* Challenging Chapters Across Students */}
        <div className="space-y-4 rounded-2xl border border-rose-500/35 bg-[#0B1830] p-5 lg:col-span-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>{t(lang, 'कठिन अध्याय (< 65% औसत)', 'Challenging Chapters (< 65% Avg)')}</span>
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
              {t(lang, 'छात्रों को सबसे कठिन लगने वाले अध्याय', 'Chapters Needing Extra Study Support')}
            </h3>
          </div>

          {(data?.challengingChapters ?? []).length === 0 ? (
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs leading-6 text-[#C7C4B8]">
              {t(
                lang,
                'अभी तक किसी भी अध्याय का औसत स्कोर 65% से कम दर्ज नहीं हुआ है। छात्रों द्वारा अध्याय टेस्ट देने पर कठिन अध्याय यहाँ स्वतः दिखेंगे।',
                'No tested chapters are currently averaging below 65%. Challenging chapters will surface here automatically as students take chapter tests.'
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {(data?.challengingChapters ?? []).map((ch) => (
                <div
                  key={ch.chapter_id}
                  className="rounded-xl border border-rose-500/25 bg-[#071124] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#E8BE59]">
                      {subjectLabel(ch.subject_id)} · {t(lang, `अध्याय ${ch.chapter_number}`, `Ch ${ch.chapter_number}`)}
                    </span>
                    <span className="font-mono-tabular font-bold text-rose-300">
                      {ch.avg_score_percent}%
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-bold text-[#F4F1E8]">
                    {t(lang, ch.title_hi, ch.title_en)}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[11px] text-[#959BB0]">
                    {ch.unique_students} {t(lang, 'छात्र', 'students')} · {ch.attempts_count}{' '}
                    {t(lang, 'प्रयास', 'attempts')} · {t(lang, 'सटीकता:', 'Accuracy:')}{' '}
                    <strong className="text-sky-300">{ch.accuracy_percent}%</strong>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* All 6 Subjects Overall Breakdown */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>{t(lang, 'विषयवार समग्र प्रदर्शन (सभी 6 विषय)', 'Subject-Wise Overall Performance (All 6 Subjects)')}</span>
          </p>
          <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
            {t(lang, 'प्रत्येक विषय में अध्याय पूर्णता, टेस्ट स्कोर और सटीकता', 'Chapter Completion, Test Scores & Accuracy per Subject')}
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {(data?.subjectBreakdown ?? []).map((sub) => (
            <div
              key={sub.subject_id}
              className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-[#F4F1E8]">{subjectLabel(sub.subject_id)}</h4>
                <span className="font-mono-tabular text-[11px] text-[#959BB0]">
                  {sub.total_chapters} {t(lang, 'अध्याय', 'Ch')} · {sub.tests_attempted}{' '}
                  {t(lang, 'टेस्ट', 'Tests')}
                </span>
              </div>

              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'अध्याय पूर्णता', 'Completion')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-[#D9A93E]"
                      style={{ width: `${sub.avg_chapter_completion_percent}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-[#E8BE59]">
                    {sub.avg_chapter_completion_percent}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'औसत स्कोर', 'Avg Score')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-emerald-400"
                      style={{ width: `${sub.avg_score_percent}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-emerald-300">
                    {sub.avg_score_percent}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'सटीकता %', 'Accuracy %')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-sky-400"
                      style={{ width: `${sub.accuracy_percent}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-sky-300">
                    {sub.accuracy_percent}%
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-[#1E3766] pt-2 font-mono-tabular text-[11px] text-[#959BB0]">
                <span>
                  {sub.unique_students_tested} {t(lang, 'छात्र परीक्षित', 'students tested')}
                </span>
                <span>
                  {sub.marks_obtained}/{sub.total_marks} {t(lang, 'अंक', 'marks')}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-Student Performance Directory */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#F4F1E8]">
              {t(lang, `छात्र-वार प्रदर्शन विवरण (${filteredStudents.length})`, `Student-Wise Performance Report (${filteredStudents.length})`)}
            </h3>
            <p className="text-xs text-[#959BB0]">
              {t(lang, 'प्रत्येक छात्र के अध्याय, अंक, सटीकता तथा कमज़ोर/मज़बूत अध्याय देखें।', 'Inspect each student’s chapter completion, marks, accuracy, and weak/strong chapters.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(lang, 'नाम, ईमेल या फ़ोन खोजें...', 'Search name, email or phone...')}
                className="min-h-[38px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-8 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#959BB0] focus:border-[#D9A93E] focus:outline-none sm:w-56"
              />
            </div>

            <select
              value={filterMode}
              onChange={(e) => setFilterMode(e.target.value as FilterMode)}
              className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="all">{t(lang, 'सभी छात्र', 'All Students')}</option>
              <option value="tested">{t(lang, 'जिन्होंने टेस्ट दिया', 'Tested Students')}</option>
              <option value="active">{t(lang, 'सक्रिय खाते', 'Active Accounts')}</option>
            </select>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-2.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-[#E8BE59]" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="min-h-[36px] bg-transparent py-1 text-xs text-[#F4F1E8] focus:outline-none"
              >
                <option value="avg_score" className="bg-[#071124]">{t(lang, 'औसत स्कोर %', 'Avg Score %')}</option>
                <option value="chapter_percent" className="bg-[#071124]">{t(lang, 'अध्याय पूर्णता %', 'Chapter %')}</option>
                <option value="tests_attempted" className="bg-[#071124]">{t(lang, 'टेस्ट संख्या', 'Tests Taken')}</option>
                <option value="accuracy_percent" className="bg-[#071124]">{t(lang, 'सटीकता %', 'Accuracy %')}</option>
                <option value="last_activity" className="bg-[#071124]">{t(lang, 'हाल की गतिविधि', 'Last Activity')}</option>
              </select>
            </div>
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#C7C4B8]">
            {t(lang, 'इस फ़िल्टर में कोई छात्र रिकॉर्ड नहीं मिला।', 'No student performance records match the current filter.')}
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {filteredStudents.map((st) => (
                <div
                  key={st.student_id}
                  className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#F4F1E8]">{st.name}</p>
                      <p className="truncate text-[11px] text-[#959BB0]">
                        {st.phone || st.email}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-2 py-0.5 font-mono-tabular font-bold text-[#E8BE59]">
                      {st.avg_score_percent}%
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#1E3766] bg-[#0B1830] p-2 text-center font-mono-tabular">
                    <div>
                      <p className="text-[10px] text-[#959BB0]">{t(lang, 'अध्याय', 'Chapters')}</p>
                      <p className="font-bold text-[#E8BE59]">{st.chapter_percent}%</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#959BB0]">{t(lang, 'टेस्ट', 'Tests')}</p>
                      <p className="font-bold text-[#F4F1E8]">{st.tests_attempted}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#959BB0]">{t(lang, 'सटीकता', 'Accuracy')}</p>
                      <p className="font-bold text-sky-300">{st.accuracy_percent}%</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#959BB0]">
                    <span className="font-mono-tabular">
                      {st.marks_obtained}/{st.total_marks} {t(lang, 'अंक', 'marks')} ·{' '}
                      <span className="text-emerald-300">{st.correct_answers}✓</span>/
                      <span className="text-rose-300">{st.wrong_answers}✗</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {st.weak_chapters_count > 0 && (
                        <span className="rounded bg-rose-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          {st.weak_chapters_count} {t(lang, 'कमज़ोर', 'Weak')}
                        </span>
                      )}
                      {st.strong_chapters_count > 0 && (
                        <span className="rounded bg-emerald-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          {st.strong_chapters_count} {t(lang, 'मज़बूत', 'Strong')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-xl border border-[#1E3766] bg-[#071124] md:block">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead className="border-b border-[#1E3766] text-[#959BB0]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">{t(lang, 'छात्र विवरण', 'Student')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'अध्याय पूर्णता', 'Chapters')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'टेस्ट / अंक', 'Tests & Marks')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'सही / गलत', 'Correct / Wrong')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'सटीकता %', 'Accuracy %')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'औसत / सर्वश्रेष्ठ', 'Avg / Best')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'कमज़ोर / मज़बूत', 'Weak / Strong')}</th>
                    <th className="px-3 py-3 font-semibold">{t(lang, 'अंतिम गतिविधि', 'Last Active')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E3766]/70">
                  {filteredStudents.map((st) => (
                    <tr key={st.student_id} className="text-[#E6E2D6] hover:bg-[#0B1830]/60">
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#F4F1E8]">{st.name}</p>
                        <p className="text-[11px] text-[#959BB0]">
                          {st.phone || st.email}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">
                        <div className="font-bold text-[#E8BE59]">{st.chapter_percent}%</div>
                        <div className="text-[10px] text-[#959BB0]">
                          {st.completed_chapters}/{st.total_chapters}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">
                        <div className="font-bold text-[#F4F1E8]">
                          {st.tests_attempted} {t(lang, 'टेस्ट', 'Tests')}
                        </div>
                        <div className="text-[10px] text-[#959BB0]">
                          {st.marks_obtained}/{st.total_marks} {t(lang, 'अंक', 'marks')}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> {st.correct_answers}
                        </span>{' '}
                        /{' '}
                        <span className="inline-flex items-center gap-0.5 font-semibold text-rose-300">
                          <XCircle className="h-3 w-3" /> {st.wrong_answers}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular font-bold text-sky-300">
                        {st.accuracy_percent}%
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">
                        <span className="font-bold text-emerald-300">{st.avg_score_percent}%</span>
                        <span className="text-[#959BB0]"> / {st.best_score_percent}%</span>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular">
                        <span className="text-rose-300">{st.weak_chapters_count}</span> /{' '}
                        <span className="text-emerald-300">{st.strong_chapters_count}</span>
                      </td>
                      <td className="px-3 py-3 font-mono-tabular text-[11px] text-[#959BB0]">
                        {st.last_activity_at
                          ? new Date(st.last_activity_at).toLocaleDateString('hi-IN')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
