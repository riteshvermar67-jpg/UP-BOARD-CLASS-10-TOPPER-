import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest } from '../lib/api.ts';
import { Class12QuickBox } from './Class12QuickBox.tsx';
import {
  AdminClass12CmsTabs,
  Class12AddQuestionModal,
  type C12AdminTab,
} from './AdminClass12CmsTabs.tsx';

export interface Class12CountsSnapshot {
  chapters: number;
  notes: number;
  books: number;
  mcqs: number;
  pyqs: number;
  pdfs: number;
  students: number;
}

interface C12Summary {
  counts: {
    totalRegisteredStudents: number;
    activeSubscribers12: number;
    pendingSubscribers12: number;
    expiredOrFree12: number;
    totalPaymentsInr12: number;
    chapters: number;
    notes: number;
    importantQa: number;
    books: number;
    mcqs: number;
    pyqs: number;
    papers: number;
    pdfs: number;
    onlineTests: number;
    testAttempts: number;
    announcements: number;
    quickItems: number;
  };
  subjects: any[];
}

interface C12Student {
  id: number;
  name: string;
  phone: string;
  email: string;
  computed_status_12: 'ACTIVE' | 'PENDING' | 'FREE';
  completed_chapters_12: number;
  test_count_12: number;
  avg_score_12: number;
}

interface Props {
  isAdmin?: boolean;
  lang: Language;
  externalTabSignal?: { tab: C12AdminTab; nonce: number } | null;
  externalModalMode?: 'single' | 'bulk' | null;
  externalSyncNonce?: number;
  onExternalModalClose?: () => void;
  onCountsLoaded?: (counts: Class12CountsSnapshot) => void;
}

const ADMIN_TABS: { id: C12AdminTab; label: string }[] = [
  { id: 'overview', label: '0. सुपर एडमिन (12th)' },
  { id: 'subjects', label: '1. 6 विषय प्रबंधन' },
  { id: 'chapters', label: '2. अध्याय प्रबंधन' },
  { id: 'notes', label: '3. नोट्स स्टूडियो' },
  { id: 'pdfs', label: '4. PDF अपलोड सेंटर' },
  { id: 'pyqs', label: '5. PYQ MANAGE KARO' },
  { id: 'books', label: '6. पुस्तकें / NCERT' },
  { id: 'tests', label: '7. ऑनलाइन मॉक टेस्ट' },
  { id: 'notices', label: '8. सूचनाएँ एवं अलर्ट' },
  { id: 'ai_limits', label: '9. AI डाउट सीमा' },
  { id: 'analytics', label: '10. प्रदर्शन Analytics' },
  { id: 'activity', label: '11. गतिविधि रिपोर्ट' },
];

export function AdminClass12Panel(props: Props) {
  if (!props.isAdmin) return null;
  return <AdminClass12PanelInner {...props} />;
}

function AdminClass12PanelInner({
  isAdmin = false,
  lang,
  externalTabSignal,
  externalModalMode,
  externalSyncNonce,
  onExternalModalClose,
  onCountsLoaded,
}: Props) {
  const [tab, setTab] = useState<C12AdminTab>('overview');
  const [summary, setSummary] = useState<C12Summary | null>(null);
  const [students, setStudents] = useState<C12Student[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'ACTIVE' | 'FREE'>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(
    async (q: string) => {
      setLoading(true);
      try {
        const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
        const [sumRes, stRes] = await Promise.all([
          apiRequest<C12Summary>('/api/admin/class12/summary'),
          apiRequest<{ students: C12Student[] }>(`/api/admin/class12/students${qs}`),
        ]);
        setSummary(sumRes);
        setStudents(stRes.students || []);
        if (sumRes?.counts && onCountsLoaded) {
          onCountsLoaded({
            chapters: sumRes.counts.chapters,
            notes: sumRes.counts.notes,
            books: sumRes.counts.books,
            mcqs: sumRes.counts.mcqs,
            pyqs: sumRes.counts.pyqs,
            pdfs: sumRes.counts.pdfs,
            students: sumRes.counts.totalRegisteredStudents,
          });
        }
      } catch (err: any) {
        setFeedback({
          type: 'error',
          text: err?.message || 'Class 12 data load nahi ho saka.',
        });
      } finally {
        setLoading(false);
      }
    },
    [onCountsLoaded]
  );

  useEffect(() => {
    void loadData(search);
  }, [loadData, search]);

  // Respond to single top-header button commands when selectedClass === '12'
  useEffect(() => {
    if (!externalTabSignal) return;
    setTab(externalTabSignal.tab);
    if (externalTabSignal.tab === 'pdfs') {
      window.setTimeout(() => {
        document.getElementById('c12-pdf-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    } else if (externalTabSignal.tab === 'overview') {
      window.setTimeout(() => {
        document.getElementById('c12-quick-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  }, [externalTabSignal]);

  useEffect(() => {
    if (!externalSyncNonce) return;
    void loadData(search);
    setFeedback({ type: 'success', text: '✅ Class 12th ka live data aur count sync ho gaya!' });
  }, [externalSyncNonce, loadData, search]);

  const handleToggle12 = async (student: C12Student, action: 'activate' | 'revoke') => {
    setBusyId(student.id);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/class12/students/${student.id}/toggle-premium`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback({
        type: 'success',
        text:
          action === 'activate'
            ? `✅ ${student.name} ka Class 12th Premium ACTIVE ho gaya!`
            : `❌ ${student.name} ka Class 12th Premium band kar diya gaya.`,
      });
      await loadData(search);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Action fail ho gaya.' });
    } finally {
      setBusyId(null);
    }
  };

  const c = summary?.counts;
  const visible = students.filter((s) => (filter === 'ALL' ? true : s.computed_status_12 === filter));

  return (
    <div className="space-y-5">
      {/* Isolated Class 12th Student & Payment KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">कुल पंजीकृत छात्र (12th)</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#F6DC8C]">{c?.totalRegisteredStudents ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/40 bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">सक्रिय सब्सक्राइबर (12th)</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-300">{c?.activeSubscribers12 ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">समाप्त / Free (12th)</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-rose-300">{c?.expiredOrFree12 ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">कुल Payment (12th ₹49)</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#E8BE59]">{`₹${c?.totalPaymentsInr12 ?? 0}`}</p>
        </div>
      </div>

      {/* Real Class 12 Content Counts */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'Class 12 Chapters', val: c?.chapters ?? 0, t: 'chapters' as C12AdminTab },
          { label: 'Notes / Books', val: (c?.notes ?? 0) + (c?.books ?? 0), t: 'notes' as C12AdminTab },
          { label: 'MCQs', val: c?.mcqs ?? 0, t: 'overview' as C12AdminTab },
          { label: 'PYQ MANAGE KARO', val: c?.pyqs ?? 0, t: 'pyqs' as C12AdminTab },
          { label: 'PDFs', val: c?.pdfs ?? 0, t: 'pdfs' as C12AdminTab },
          { label: 'Mock Tests', val: c?.onlineTests ?? 0, t: 'tests' as C12AdminTab },
        ].map((k) => (
          <button
            key={k.label}
            type="button"
            onClick={() => {
              setTab(k.t);
              if (k.t === 'pyqs') {
                window.setTimeout(() => {
                  document.getElementById('c12-pyq-manage-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
              }
            }}
            className={`rounded-xl border p-3 text-left transition-colors ${
              k.t === 'pyqs'
                ? 'border-[#D9A93E] bg-[#14284C] hover:bg-[#1E3766]'
                : 'border-[#1E3766] bg-[#071124] hover:border-[#D9A93E]/60'
            }`}
          >
            <p className={`text-[11px] font-bold ${k.t === 'pyqs' ? 'text-[#F6DC8C]' : 'text-[#959BB0]'}`}>{k.label}</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-[#F6DC8C]">{k.val}</p>
          </button>
        ))}
      </div>

      {/* Prominent Shortcut Banner for PYQ MANAGE KARO */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] px-4 py-3">
        <div>
          <p className="text-sm font-extrabold text-[#F6DC8C]">PYQ MANAGE KARO (Class 12th)</p>
          <p className="text-xs text-[#C7C4B8]">
            2026 / 2025 / 2024 / 2023 / 2022 ke PYQ Add, Edit aur Delete karein (Sirf Admin ke liye).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTab('pyqs');
            window.setTimeout(() => {
              document.getElementById('c12-pyq-manage-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 80);
          }}
          className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-xl bg-[#D9A93E] px-4 text-xs font-extrabold text-slate-950 hover:bg-[#E8BE59]"
        >
          PYQ MANAGE KARO Kholen
        </button>
      </div>

      {/* Full Class 12th Admin Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#1E3766] pb-4">
        {ADMIN_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === item.id
                ? 'border-pink-500 bg-pink-600 text-white'
                : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Overview: Quick Add/Delete Box + Student Activation List */}
      {tab === 'overview' ? (
        <div className="space-y-5">
          <div id="c12-quick-box">
            <Class12QuickBox
              isAdmin={isAdmin}
              lang={lang}
              subjects={summary?.subjects}
              onDataChanged={() => void loadData(search)}
            />
          </div>

          <section className="space-y-4 rounded-2xl border border-pink-500/45 bg-[#0B1830] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-pink-400" />
                <h2 className="text-base font-extrabold text-[#F4F1E8]">
                  Class 12th — Student Activation List (₹49)
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['ALL', 'PENDING', 'ACTIVE', 'FREE'] as const).map((f) => {
                  const cnt =
                    f === 'ALL'
                      ? students.length
                      : students.filter((s) => s.computed_status_12 === f).length;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`min-h-[34px] rounded-xl border px-3 text-xs font-bold ${
                        filter === f
                          ? 'border-pink-500 bg-pink-600 text-white'
                          : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                      }`}
                    >
                      {`${f} (${cnt})`}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Class 12 student naam ya mobile khojein..."
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-pink-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2.5">
              {visible.length === 0 ? (
                <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
                  {loading ? 'Loading Class 12 students...' : 'Koi student nahi mila.'}
                </p>
              ) : (
                visible.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#F4F1E8] break-words">{s.name}</p>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white ${
                            s.computed_status_12 === 'ACTIVE'
                              ? 'bg-emerald-700'
                              : s.computed_status_12 === 'PENDING'
                                ? 'bg-amber-600'
                                : 'bg-slate-600'
                          }`}
                        >
                          {`12th: ${s.computed_status_12}`}
                        </span>
                      </div>
                      <p className="text-xs text-[#959BB0]">
                        {`${s.phone || s.email} · ${s.completed_chapters_12} Ch · ${s.test_count_12} Tests (${s.avg_score_12}% Avg)`}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {s.computed_status_12 !== 'ACTIVE' ? (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleToggle12(s, 'activate')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Activate 12th</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleToggle12(s, 'revoke')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Revoke 12th</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : (
        <AdminClass12CmsTabs
          tab={tab}
          lang={lang}
          subjects={summary?.subjects || []}
          isAdmin={isAdmin}
          onChanged={() => void loadData(search)}
        />
      )}

      {externalModalMode && (
        <Class12AddQuestionModal
          mode={externalModalMode}
          subjects={summary?.subjects || []}
          onClose={() => onExternalModalClose?.()}
          onAdded={() => {
            setFeedback({
              type: 'success',
              text:
                externalModalMode === 'single'
                  ? '✅ Class 12 MCQ ADD ho gaya!'
                  : '✅ Class 12 Bulk Upload poora hua!',
            });
            void loadData(search);
          }}
        />
      )}
    </div>
  );
}
