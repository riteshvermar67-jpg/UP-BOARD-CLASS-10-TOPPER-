import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  RefreshCw,
  Search,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AdminTestResultItem,
  AdminTestResultsSummary,
  Language,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  onFeedback?: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const EMPTY_SUMMARY: AdminTestResultsSummary = {
  total_attempts: 0,
  unique_students: 0,
  average_percentage: 0,
  highest_percentage: 0,
  pass_rate_percent: 0,
};

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s === 0) return '—';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

export function AdminTestResultsManager({ lang, onFeedback }: Props) {
  const [results, setResults] = useState<AdminTestResultItem[]>([]);
  const [summary, setSummary] = useState<AdminTestResultsSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'engine' | 'series' | 'pyq'>('all');

  const fetchResults = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (subjectFilter !== 'all') params.set('subject', subjectFilter);
      if (sourceFilter !== 'all') params.set('source', sourceFilter);
      const qs = params.toString();
      const res = await apiRequest<{
        results: AdminTestResultItem[];
        summary: AdminTestResultsSummary;
      }>(`/api/admin/test-results${qs ? `?${qs}` : ''}`);
      setResults(res.results || []);
      setSummary(res.summary || EMPTY_SUMMARY);
    } catch (err: any) {
      onFeedback?.({
        type: 'error',
        text: err.message || t(lang, 'छात्र टेस्ट परिणाम लोड नहीं हो सके।', 'Could not load student test results.'),
      });
    } finally {
      setLoading(false);
    }
  }, [query, subjectFilter, sourceFilter, lang, onFeedback]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchResults();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchResults]);

  const subjectLabel = (subject: SubjectId | 'all') => {
    if (subject === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
    const meta = SUBJECT_MAP[subject];
    return meta ? t(lang, meta.name_hi, meta.name_en) : subject;
  };

  const sourceLabel = (source: AdminTestResultItem['source']) => {
    switch (source) {
      case 'series':
        return t(lang, 'ऑनलाइन टेस्ट सीरीज़', 'Test Series');
      case 'pyq':
        return t(lang, 'PYQ अभ्यास टेस्ट', 'PYQ Test');
      case 'engine':
      default:
        return t(lang, 'अध्याय / OMR टेस्ट', 'Chapter / OMR Test');
    }
  };

  const exportCsv = () => {
    if (results.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Student ID',
      'Student Name',
      'Email',
      'Phone',
      'Test Title',
      'Subject',
      'Source',
      'Obtained Marks',
      'Total Marks',
      'Correct',
      'Wrong',
      'Unattempted',
      'Percentage',
      'Duration Seconds',
      'Submitted At',
    ];
    const rows = results.map((r) =>
      [
        r.student_id,
        r.student_name,
        r.student_email && !r.student_email.endsWith('.upboardtopper.local') ? r.student_email : '',
        r.student_phone,
        r.test_title,
        r.subject,
        r.source,
        r.obtained_marks,
        r.total_marks,
        r.correct_count,
        r.wrong_count,
        r.unattempted_count,
        `${r.percentage}%`,
        r.duration_seconds,
        r.created_at,
      ]
        .map(esc)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `upboard_topper_student_test_results_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Real KPI Summary Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
            <ClipboardList className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'कुल टेस्ट प्रयास', 'Total Attempts')}</span>
          </p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
            {summary.total_attempts}
          </p>
        </div>

        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
            <Users className="h-3.5 w-3.5 text-sky-300" />
            <span>{t(lang, 'टेस्ट देने वाले छात्र', 'Students Tested')}</span>
          </p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-sky-300">
            {summary.unique_students}
          </p>
        </div>

        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
            <Award className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'औसत स्कोर %', 'Average Score')}</span>
          </p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
            {summary.average_percentage}%
          </p>
        </div>

        <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
            <Trophy className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'सर्वोच्च स्कोर', 'Highest Score')}</span>
          </p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
            {summary.highest_percentage}%
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 sm:col-span-1">
          <p className="flex items-center gap-1.5 text-xs text-[#959BB0]">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'उत्तीर्ण दर (≥33%)', 'Pass Rate (≥33%)')}</span>
          </p>
          <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
            {summary.pass_rate_percent}%
          </p>
        </div>
      </div>

      {/* Filters & Export Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(
              lang,
              'छात्र का नाम, ईमेल, फोन या टेस्ट का नाम खोजें...',
              'Search student name, email, phone or test title...'
            )}
            className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>

        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
        >
          <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
          {SUBJECTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name_hi} ({s.name_en})
            </option>
          ))}
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | 'engine' | 'series' | 'pyq')}
          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
        >
          <option value="all">{t(lang, 'सभी टेस्ट प्रकार', 'All Test Types')}</option>
          <option value="engine">{t(lang, 'अध्याय / OMR टेस्ट', 'Chapter / OMR Tests')}</option>
          <option value="series">{t(lang, 'ऑनलाइन टेस्ट सीरीज़', 'Online Test Series')}</option>
          <option value="pyq">{t(lang, 'PYQ अभ्यास टेस्ट', 'PYQ Practice Tests')}</option>
        </select>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchResults()}
            disabled={loading}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रिफ्रेश', 'Refresh')}</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={results.length === 0}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-3 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Results List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#E8BE59] sm:text-lg">
            {t(
              lang,
              `सभी छात्रों के वास्तविक टेस्ट परिणाम (${results.length})`,
              `Student Test Results Ledger (${results.length})`
            )}
          </h2>
          <span className="text-xs text-[#959BB0]">
            {t(lang, 'नवीनतम पहले · केवल वास्तविक डेटा', 'Newest first · Live database records')}
          </span>
        </div>

        {loading && results.length === 0 ? (
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#959BB0]">
            {t(lang, 'छात्र टेस्ट परिणाम लोड हो रहे हैं...', 'Loading student test results...')}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-2">
            <ClipboardList className="mx-auto h-8 w-8 text-[#E8BE59]/70" />
            <p className="text-sm font-semibold text-[#F4F1E8]">
              {t(lang, 'अभी कोई छात्र टेस्ट परिणाम दर्ज नहीं है।', 'No student test results recorded yet.')}
            </p>
            <p className="mx-auto max-w-lg text-xs text-[#959BB0]">
              {t(
                lang,
                'जैसे ही कोई पंजीकृत छात्र विषयवार टेस्ट, अध्याय MCQ टेस्ट या PYQ टेस्ट पूरा करेगा, उसका वास्तविक स्कोर, सही/गलत उत्तर और प्रतिशत यहाँ तुरंत दिखाई देगा।',
                'As soon as any registered student submits a subject test, chapter MCQ test, or PYQ test, their real marks, accuracy, and timestamp will appear here.'
              )}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {results.map((r) => {
                const passed = r.percentage >= 33;
                const cleanEmail =
                  r.student_email && !r.student_email.endsWith('.upboardtopper.local')
                    ? r.student_email
                    : '';
                return (
                  <div
                    key={r.uid_key}
                    className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#F4F1E8]">{r.student_name}</p>
                        <p className="truncate text-[11px] text-[#959BB0]">
                          {cleanEmail}
                          {cleanEmail && r.student_phone ? ' · ' : ''}
                          {r.student_phone}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono-tabular text-xs font-bold ${
                          passed
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                            : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                        }`}
                      >
                        {r.percentage}%
                      </span>
                    </div>

                    <div className="rounded-xl border border-[#1E3766]/80 bg-[#071124] p-3">
                      <p className="text-xs font-semibold text-[#F6DC8C]">{r.test_title}</p>
                      <p className="mt-0.5 text-[11px] text-[#959BB0]">
                        {subjectLabel(r.subject)} · {sourceLabel(r.source)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                      <span className="font-semibold text-[#F4F1E8]">
                        {t(lang, 'अंक:', 'Marks:')} {r.obtained_marks}/{r.total_marks}
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> {r.correct_count}
                        </span>
                        <span className="inline-flex items-center gap-1 text-rose-300">
                          <XCircle className="h-3 w-3" /> {r.wrong_count}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#959BB0]">
                          <Clock className="h-3 w-3" /> {formatDuration(r.duration_seconds)}
                        </span>
                      </span>
                    </div>
                    <p className="font-mono-tabular text-[10px] text-[#959BB0]">
                      {new Date(r.created_at).toLocaleString('hi-IN')}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830] md:block">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                  <tr>
                    <th className="px-4 py-3">{t(lang, 'छात्र', 'Student')}</th>
                    <th className="px-4 py-3">{t(lang, 'टेस्ट एवं विषय', 'Test & Subject')}</th>
                    <th className="px-4 py-3">{t(lang, 'अंक / सही-गलत', 'Marks / Accuracy')}</th>
                    <th className="px-4 py-3">{t(lang, 'प्रतिशत', 'Percentage')}</th>
                    <th className="px-4 py-3">{t(lang, 'समय व तिथि', 'Duration & Date')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E3766]/70">
                  {results.map((r) => {
                    const passed = r.percentage >= 33;
                    const cleanEmail =
                      r.student_email && !r.student_email.endsWith('.upboardtopper.local')
                        ? r.student_email
                        : '';
                    return (
                      <tr key={r.uid_key} className="text-[#E6E2D6]">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#F4F1E8]">
                            {r.student_name}{' '}
                            <span className="font-mono-tabular text-[11px] text-[#959BB0]">
                              (#{r.student_id})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#959BB0]">
                            {cleanEmail}
                            {cleanEmail && r.student_phone ? ' · ' : ''}
                            {r.student_phone}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#F6DC8C]">{r.test_title}</p>
                          <p className="text-[11px] text-[#959BB0]">
                            {subjectLabel(r.subject)} · {sourceLabel(r.source)}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          <p className="font-semibold text-[#F4F1E8]">
                            {r.obtained_marks} / {r.total_marks}
                          </p>
                          <p className="text-[11px] text-[#959BB0]">
                            <span className="text-emerald-300">✓ {r.correct_count}</span> ·{' '}
                            <span className="text-rose-300">✗ {r.wrong_count}</span>
                            {r.unattempted_count > 0 ? ` · ○ ${r.unattempted_count}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          <span
                            className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-bold ${
                              passed
                                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                                : 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                            }`}
                          >
                            {r.percentage}%
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#959BB0]">
                          <div>{formatDuration(r.duration_seconds)}</div>
                          <div>{new Date(r.created_at).toLocaleString('hi-IN')}</div>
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
