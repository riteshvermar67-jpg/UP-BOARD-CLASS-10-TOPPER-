import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  Download,
  Eye,
  IndianRupee,
  LogIn,
  MessageSquare,
  Search,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type { AdminActivityReportResponse, Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  onViewStudentProfile: (studentId: number) => void;
}

export function AdminStudentActivityReports({ lang, onViewStudentProfile }: Props) {
  const [data, setData] = useState<AdminActivityReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [days, setDays] = useState<string>('30');

  const loadReports = async (nextQ = query, nextCat = category, nextDays = days) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (nextQ.trim()) params.set('q', nextQ.trim());
      if (nextCat !== 'all') params.set('category', nextCat);
      if (nextDays !== '0') params.set('days', nextDays);
      const res = await apiRequest<AdminActivityReportResponse>(
        `/api/admin/activity-reports?${params.toString()}`
      );
      setData(res);
    } catch (err: any) {
      setError(err?.message || t(lang, 'गतिविधि रिपोर्ट लोड करने में त्रुटि।', 'Failed to load activity reports.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports(query, category, days);
  }, [category, days]);

  const exportCsv = () => {
    if (!data || data.events.length === 0) return;
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Timestamp', 'Student ID', 'Student Name', 'Student Email', 'Category', 'Event', 'Detail', 'Actor'];
    const rows = data.events.map((ev) =>
      [ev.created_at, ev.student_id, ev.student_name, ev.student_email, ev.category, ev.title_en, ev.detail, ev.actor_role]
        .map(esc)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student_activity_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const categoryIcon = (cat: string) => {
    switch (cat) {
      case 'registration':
        return <UserPlus className="h-4 w-4 text-sky-300" />;
      case 'login':
        return <LogIn className="h-4 w-4 text-indigo-300" />;
      case 'test':
        return <Award className="h-4 w-4 text-emerald-300" />;
      case 'study':
        return <CheckCircle2 className="h-4 w-4 text-[#E8BE59]" />;
      case 'payment':
        return <IndianRupee className="h-4 w-4 text-[#F6DC8C]" />;
      case 'doubt':
        return <MessageSquare className="h-4 w-4 text-amber-300" />;
      case 'security':
        return <ShieldAlert className="h-4 w-4 text-rose-300" />;
      default:
        return <Activity className="h-4 w-4 text-[#E8BE59]" />;
    }
  };

  return (
    <div className="space-y-5">
      {/* Real Activity Summary KPIs */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'कुल गतिविधियाँ', 'Total Events')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-[#F4F1E8]">{data.summary.totalEvents}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'पंजीकरण', 'Registrations')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-sky-300">{data.summary.registrationsCount}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'लॉगिन सत्र', 'Logins')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-indigo-300">{data.summary.loginsCount}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'टेस्ट पूर्ण', 'Tests Completed')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-300">{data.summary.testsCompletedCount}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'भुगतान क्रियाएँ', 'Payments')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">{data.summary.paymentsVerifiedCount}</p>
          </div>
          <div className="rounded-xl border border-rose-500/35 bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{t(lang, 'ब्लॉक खाते', 'Blocked Accounts')}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-rose-300">{data.summary.blockedAccountsCount}</p>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadReports(query, category, days);
            }}
            className="flex flex-1 gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(lang, 'छात्र का नाम, ईमेल या गतिविधि खोजें...', 'Search student name, email or event...')}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-[#D9A93E] px-4 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              {t(lang, 'खोजें', 'Search')}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="7">{t(lang, 'पिछले 7 दिन', 'Last 7 Days')}</option>
              <option value="30">{t(lang, 'पिछले 30 दिन', 'Last 30 Days')}</option>
              <option value="90">{t(lang, 'पिछले 90 दिन', 'Last 90 Days')}</option>
              <option value="0">{t(lang, 'संपूर्ण इतिहास', 'All Time')}</option>
            </select>

            <button
              type="button"
              disabled={!data || data.events.length === 0}
              onClick={exportCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-3.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5 text-[#E8BE59]" />
              <span>{t(lang, 'CSV रिपोर्ट', 'Export CSV')}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', hi: 'सभी', en: 'All' },
            { id: 'registration', hi: 'पंजीकरण', en: 'Registrations' },
            { id: 'login', hi: 'लॉगिन', en: 'Logins' },
            { id: 'test', hi: 'टेस्ट', en: 'Tests' },
            { id: 'study', hi: 'अध्ययन', en: 'Study' },
            { id: 'payment', hi: 'भुगतान / प्रीमियम', en: 'Payments' },
            { id: 'doubt', hi: 'AI डाउट', en: 'AI Doubts' },
            { id: 'security', hi: 'ब्लॉक / सुरक्षा', en: 'Block / Security' },
          ].map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                category === cat.id ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, cat.hi, cat.en)}
            </button>
          ))}
        </div>
      </div>

      {/* Activity Feed */}
      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#C7C4B8]">
          {t(lang, 'गतिविधि लॉग लोड हो रहे हैं...', 'Loading student activity logs...')}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-5 text-xs text-rose-200">{error}</div>
      ) : !data || data.events.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#959BB0]">
          {t(lang, 'चयनित फ़िल्टर में कोई छात्र गतिविधि रिकॉर्ड नहीं मिला।', 'No student activity events match your selected filter.')}
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {data.events.map((ev) => (
              <div key={ev.id} className="space-y-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <span className="mt-0.5 shrink-0">{categoryIcon(ev.category)}</span>
                    <div className="min-w-0">
                      <p className="font-bold text-[#F4F1E8]">{t(lang, ev.title_hi, ev.title_en)}</p>
                      <p className="truncate text-[11px] text-[#E8BE59]">{ev.student_name}</p>
                      {ev.detail && <p className="truncate text-[11px] text-[#959BB0]">{ev.detail}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewStudentProfile(ev.student_id)}
                    className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-[#1E3766] px-2 text-[11px] font-semibold text-[#F6DC8C]"
                  >
                    <Eye className="h-3 w-3" />
                    <span>{t(lang, 'प्रोफ़ाइल', 'Profile')}</span>
                  </button>
                </div>
                <p className="font-mono-tabular text-[10px] text-[#959BB0]">
                  {new Date(ev.created_at).toLocaleString('hi-IN')}
                </p>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830] md:block">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                <tr>
                  <th className="px-4 py-3">{t(lang, 'गतिविधि', 'Activity Event')}</th>
                  <th className="px-4 py-3">{t(lang, 'छात्र विवरण', 'Student')}</th>
                  <th className="px-4 py-3">{t(lang, 'विवरण', 'Detail')}</th>
                  <th className="px-4 py-3">{t(lang, 'दिनांक एवं समय', 'Timestamp')}</th>
                  <th className="px-4 py-3 text-right">{t(lang, 'प्रोफ़ाइल', 'Profile')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E3766]/70">
                {data.events.map((ev) => {
                  const cleanEmail =
                    ev.student_email && !ev.student_email.endsWith('.upboardtopper.local')
                      ? ev.student_email
                      : ev.student_phone || `#${ev.student_id}`;
                  return (
                    <tr key={ev.id} className="text-[#E6E2D6]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {categoryIcon(ev.category)}
                          <span className="font-semibold text-[#F4F1E8]">{t(lang, ev.title_hi, ev.title_en)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#F4F1E8]">{ev.student_name}</div>
                        <div className="text-[11px] text-[#959BB0]">{cleanEmail}</div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-[#C7C4B8]">{ev.detail || '—'}</td>
                      <td className="px-4 py-3 font-mono-tabular text-[11px] text-[#959BB0]">
                        {new Date(ev.created_at).toLocaleString('hi-IN')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onViewStudentProfile(ev.student_id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t(lang, 'प्रोफ़ाइल देखें', 'View Profile')}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
