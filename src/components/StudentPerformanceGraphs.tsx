import { useMemo, useState } from 'react';
import { BarChart3, Calendar, LineChart, TrendingUp } from 'lucide-react';
import type {
  Language,
  ProgressGraphBucket,
  SubjectDashboardProgress,
  SubjectMeta,
  TestScorePoint,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { t } from '../lib/api.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  weekly: ProgressGraphBucket[];
  monthly: ProgressGraphBucket[];
  subjectProgress: SubjectDashboardProgress[];
  testScores: TestScorePoint[];
  onOpenTests: () => void;
}

export function StudentPerformanceGraphs({
  lang,
  subjects = SUBJECTS,
  weekly,
  monthly,
  subjectProgress,
  testScores,
  onOpenTests,
}: Props) {
  const [timeframe, setTimeframe] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

  const activeBuckets = timeframe === 'weekly' ? weekly : monthly;
  const maxActivities = useMemo(
    () => Math.max(1, ...activeBuckets.map((b) => Math.max(b.activities, b.tests))),
    [activeBuckets]
  );
  const totalPeriodActivities = useMemo(
    () => activeBuckets.reduce((sum, b) => sum + b.activities, 0),
    [activeBuckets]
  );
  const totalPeriodTests = useMemo(
    () => activeBuckets.reduce((sum, b) => sum + b.tests, 0),
    [activeBuckets]
  );

  // SVG Test Score Line Chart geometry
  const chartW = 600;
  const chartH = 210;
  const padL = 38;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const scorePoints = useMemo(() => {
    if (testScores.length === 0) return [];
    const n = testScores.length;
    return testScores.map((pt, idx) => {
      const x = n === 1 ? padL + innerW / 2 : padL + (idx / (n - 1)) * innerW;
      const clampedPct = Math.max(0, Math.min(100, Number(pt.percentage) || 0));
      const accPct = Math.max(
        0,
        Math.min(100, Number(pt.accuracy_percent ?? pt.percentage) || 0)
      );
      const y = padT + innerH - (clampedPct / 100) * innerH;
      const accY = padT + innerH - (accPct / 100) * innerH;
      return { ...pt, accuracy_percent: accPct, x, y, accY, idx };
    });
  }, [testScores, innerW, innerH]);

  const polylineStr = useMemo(
    () => scorePoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    [scorePoints]
  );

  const accuracyPolylineStr = useMemo(
    () => scorePoints.map((p) => `${p.x.toFixed(1)},${p.accY.toFixed(1)}`).join(' '),
    [scorePoints]
  );

  const areaPathStr = useMemo(() => {
    if (scorePoints.length < 2) return '';
    const first = scorePoints[0];
    const last = scorePoints[scorePoints.length - 1];
    const baseY = padT + innerH;
    const pts = scorePoints.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    return `M ${first.x.toFixed(1)} ${baseY} ${pts} L ${last.x.toFixed(1)} ${baseY} Z`;
  }, [scorePoints, innerH]);

  const activePoint =
    selectedPointIdx !== null && scorePoints[selectedPointIdx]
      ? scorePoints[selectedPointIdx]
      : scorePoints.length > 0
        ? scorePoints[scorePoints.length - 1]
        : null;

  const subjectLabel = (id: string) => {
    if (id === 'all') return t(lang, 'सभी 6 विषय', 'All 6 Subjects');
    const found = subjects.find((s) => s.id === id) || SUBJECT_MAP[id as keyof typeof SUBJECT_MAP];
    return found ? t(lang, found.name_hi, found.name_en) : id;
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Weekly / Monthly Progress Bar Graph */}
        <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <Calendar className="h-3.5 w-3.5" />
                <span>
                  {timeframe === 'weekly'
                    ? t(lang, 'साप्ताहिक प्रगति (पिछले 7 दिन)', 'Weekly Progress (Last 7 Days)')
                    : t(lang, 'मासिक प्रगति (पिछले 6 माह)', 'Monthly Progress (Last 6 Months)')}
                </span>
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                {t(lang, 'अध्ययन एवं टेस्ट गतिविधि ग्राफ़', 'Study & Test Activity Graph')}
              </h3>
            </div>

            <div className="inline-flex rounded-xl border border-[#1E3766] bg-[#071124] p-1">
              <button
                type="button"
                onClick={() => setTimeframe('weekly')}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold ${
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
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold ${
                  timeframe === 'monthly'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, 'मासिक', 'Monthly')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#C7C4B8]">
            <span>
              {t(lang, 'कुल गतिविधियाँ:', 'Total Activities:')}{' '}
              <strong className="font-mono-tabular text-[#E8BE59]">{totalPeriodActivities}</strong>
            </span>
            <span>
              {t(lang, 'दिए गए टेस्ट:', 'Tests Taken:')}{' '}
              <strong className="font-mono-tabular text-emerald-300">{totalPeriodTests}</strong>
            </span>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
            <div className="flex h-44 items-end justify-between gap-2 sm:gap-3">
              {activeBuckets.map((bucket) => {
                const actHeight = bucket.activities > 0 ? Math.max(12, Math.round((bucket.activities / maxActivities) * 100)) : 4;
                const scoreHeight = bucket.avg_score !== null ? Math.max(10, Math.round(bucket.avg_score)) : 0;
                return (
                  <div key={bucket.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="flex h-32 w-full items-end justify-center gap-1">
                      <div
                        title={`${bucket.label}: ${bucket.activities} ${t(lang, 'गतिविधियाँ', 'activities')}${typeof bucket.chapters_completed === 'number' ? `, ${bucket.chapters_completed} ${t(lang, 'अध्याय', 'ch')}` : ''}`}
                        className={`w-3.5 rounded-t-md transition-all sm:w-5 ${
                          bucket.activities > 0 ? 'bg-[#D9A93E]' : 'bg-[#1E3766]/60'
                        }`}
                        style={{ height: `${actHeight}%` }}
                      />
                      {bucket.avg_score !== null && (
                        <div
                          title={`${bucket.label}: ${bucket.avg_score}% ${t(lang, 'औसत स्कोर', 'avg score')}${bucket.accuracy_percent !== null && bucket.accuracy_percent !== undefined ? ` · ${bucket.accuracy_percent}% ${t(lang, 'सटीकता', 'accuracy')}` : ''}`}
                          className="w-3.5 rounded-t-md bg-emerald-400 transition-all sm:w-5"
                          style={{ height: `${scoreHeight}%` }}
                        />
                      )}
                    </div>
                    <span className="font-mono-tabular text-[10px] font-semibold text-[#C7C4B8]">
                      {bucket.label}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#959BB0]">
                      {bucket.avg_score !== null ? `${bucket.avg_score}%` : bucket.activities > 0 ? `${bucket.activities}✓` : '0'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] pt-2.5 text-[11px] text-[#959BB0]">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#D9A93E]" />
                  {t(lang, 'अध्ययन गतिविधि', 'Study Activity')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                  {t(lang, 'टेस्ट औसत %', 'Avg Test %')}
                </span>
              </div>
              {totalPeriodActivities === 0 && (
                <span>{t(lang, 'अध्याय पूर्ण करने या टेस्ट देने पर ग्राफ़ अपडेट होगा', 'Updates live as you study')}</span>
              )}
            </div>
          </div>
        </div>

        {/* Test Score & Accuracy Trend SVG Line Graph */}
        <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>{t(lang, 'टेस्ट स्कोर व सटीकता ग्राफ़ (वास्तविक परिणाम)', 'Test Score & Accuracy Graph (Real Data)')}</span>
              </p>
              <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
                {t(lang, 'परीक्षा स्कोर एवं सटीकता प्रगति ट्रेंड', 'Score & Accuracy Progression Trend')}
              </h3>
            </div>
            {testScores.length > 0 && (
              <span className="rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 font-mono-tabular text-[11px] text-[#E8BE59]">
                {t(lang, `अंतिम ${testScores.length} टेस्ट`, `Last ${testScores.length} Tests`)}
              </span>
            )}
          </div>

          {testScores.length === 0 ? (
            <div className="flex min-h-[218px] flex-col items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center">
              <LineChart className="h-9 w-9 text-[#E8BE59]/75" />
              <p className="mt-3 text-sm font-semibold text-[#F4F1E8]">
                {t(lang, 'अभी तक कोई टेस्ट स्कोर उपलब्ध नहीं है', 'No Test Scores Recorded Yet')}
              </p>
              <p className="mt-1 max-w-sm text-xs leading-5 text-[#959BB0]">
                {t(
                  lang,
                  'पहला ऑनलाइन टेस्ट, OMR प्रैक्टिस या PYQ टेस्ट देते ही आपका वास्तविक स्कोर और सटीकता ग्राफ़ यहाँ दिखने लगेगा।',
                  'Complete your first Online Test, OMR Practice, or PYQ Test to view your real score and accuracy progression chart.'
                )}
              </p>
              <button
                type="button"
                onClick={onOpenTests}
                className="mt-4 min-h-[38px] rounded-xl bg-[#D9A93E] px-4 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                {t(lang, 'पहला टेस्ट शुरू करें →', 'Start First Test →')}
              </button>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex items-center justify-end gap-4 text-[11px] text-[#959BB0]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-4 rounded-full bg-[#E8BE59]" />
                  {t(lang, 'स्कोर %', 'Score %')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 border-t-2 border-dashed border-sky-400" />
                  {t(lang, 'सटीकता %', 'Accuracy %')}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="h-44 w-full overflow-visible"
                role="img"
                aria-label={t(lang, 'टेस्ट स्कोर ग्राफ़', 'Test Score Graph')}
              >
                <defs>
                  <linearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D9A93E" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#D9A93E" stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0, 25, 50, 75, 100].map((tick) => {
                  const y = padT + innerH - (tick / 100) * innerH;
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="#1E3766"
                        strokeDasharray="3 4"
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#959BB0"
                        fontSize="10"
                      >
                        {tick}%
                      </text>
                    </g>
                  );
                })}

                {areaPathStr && <path d={areaPathStr} fill="url(#scoreAreaGrad)" />}

                {scorePoints.length >= 2 && (
                  <>
                    <polyline
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={accuracyPolylineStr}
                    />
                    <polyline
                      fill="none"
                      stroke="#E8BE59"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polylineStr}
                    />
                  </>
                )}

                {scorePoints.map((pt) => {
                  const isSelected = activePoint?.id === pt.id;
                  return (
                    <g
                      key={pt.id}
                      className="cursor-pointer"
                      onClick={() => setSelectedPointIdx(pt.idx)}
                    >
                      <circle
                        cx={pt.x}
                        cy={pt.accY}
                        r={isSelected ? 4.5 : 3}
                        fill="#38BDF8"
                        stroke="#071124"
                        strokeWidth="1.5"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isSelected ? 6.5 : 4.5}
                        fill={isSelected ? '#34D399' : '#E8BE59'}
                        stroke="#071124"
                        strokeWidth="2"
                      />
                      <text
                        x={pt.x}
                        y={chartH - 10}
                        textAnchor="middle"
                        fill="#959BB0"
                        fontSize="10"
                      >
                        T{pt.idx + 1}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {activePoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766] pt-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#F4F1E8]">{activePoint.title}</p>
                    <p className="text-[11px] text-[#959BB0]">
                      {subjectLabel(activePoint.subject)} ·{' '}
                      {new Date(activePoint.created_at).toLocaleDateString('hi-IN')}
                    </p>
                  </div>
                  <div className="text-right font-mono-tabular">
                    <p className="font-bold text-[#E8BE59]">
                      {activePoint.percentage}%{' '}
                      <span className="text-sky-300">· {activePoint.accuracy_percent}% {t(lang, 'सटीकता', 'Acc')}</span>
                    </p>
                    <p className="text-[11px] text-[#C7C4B8]">
                      {activePoint.obtained_marks}/{activePoint.total_marks} {t(lang, 'अंक', 'Marks')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Subject-Wise Performance Comparison Graph (All 6 Subjects) */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{t(lang, 'विषयवार प्रदर्शन तुलना (सभी 6 विषय)', 'Subject-Wise Performance Comparison (All 6 Subjects)')}</span>
            </p>
            <h3 className="mt-0.5 text-base font-bold text-[#F4F1E8]">
              {t(lang, 'अध्याय पूर्णता बनाम टेस्ट स्कोर व सटीकता (%)', 'Chapter Progress vs. Test Average & Accuracy (%)')}
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#C7C4B8]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D9A93E]" />
              {t(lang, 'अध्याय प्रगति %', 'Chapter %')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              {t(lang, 'टेस्ट औसत %', 'Test Avg %')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
              {t(lang, 'सटीकता %', 'Accuracy %')}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {subjectProgress.map((sp) => (
            <div key={sp.subject_id} className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#F4F1E8]">{subjectLabel(sp.subject_id)}</span>
                <span className="font-mono-tabular text-[#959BB0]">
                  {sp.completed_chapters}/{sp.total_chapters} {t(lang, 'अध्याय', 'Ch')} · {sp.tests_attempted}{' '}
                  {t(lang, 'टेस्ट', 'Tests')}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'पाठ्यक्रम', 'Syllabus')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-[#D9A93E] transition-all"
                      style={{ width: `${sp.chapter_percent}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-[#E8BE59]">
                    {sp.chapter_percent}%
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'टेस्ट औसत', 'Test Avg')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all"
                      style={{ width: `${sp.average_score}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-emerald-300">
                    {sp.tests_attempted > 0 ? `${sp.average_score}%` : '0%'}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  <span className="w-24 shrink-0 text-[#C7C4B8]">{t(lang, 'सटीकता', 'Accuracy')}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0B1830]">
                    <div
                      className="h-full rounded-full bg-sky-400 transition-all"
                      style={{ width: `${sp.accuracy_percent ?? 0}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono-tabular font-semibold text-sky-300">
                    {`${sp.accuracy_percent ?? 0}%`}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
