import { useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crown,
  IndianRupee,
  Mail,
  MessageSquare,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type { AdminStudentProfileDetailResponse, Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  studentId: number | null;
  onClose: () => void;
  onToggleBlock: (studentId: number, nextStatus: 'active' | 'inactive') => Promise<void>;
  onToggleSubscription: (studentId: number, action: 'activate' | 'revoke') => Promise<void>;
}

type ProfileTab = 'overview' | 'tests' | 'payments' | 'activity';

export function AdminStudentProfileModal({
  lang,
  studentId,
  onClose,
  onToggleBlock,
  onToggleSubscription,
}: Props) {
  const [data, setData] = useState<AdminStudentProfileDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [actionBusy, setActionBusy] = useState(false);

  const loadProfile = async (id: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AdminStudentProfileDetailResponse>(`/api/admin/students/${id}/profile`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || t(lang, 'छात्र प्रोफ़ाइल लोड करने में त्रुटि।', 'Failed to load student profile.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!studentId) {
      setData(null);
      return;
    }
    setActiveTab('overview');
    void loadProfile(studentId);
  }, [studentId]);

  if (!studentId) return null;

  const student = data?.student;
  const cleanEmail =
    student?.email && !student.email.endsWith('.upboardtopper.local') ? student.email : '';
  const isBlocked = student?.account_status === 'inactive';
  const isSubActive = student?.subscription_status === 'active';
  const isExpired = Boolean(student?.is_expired);

  const handleBlockClick = async () => {
    if (!student) return;
    setActionBusy(true);
    try {
      await onToggleBlock(student.id, isBlocked ? 'active' : 'inactive');
      await loadProfile(student.id);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubClick = async () => {
    if (!student) return;
    setActionBusy(true);
    try {
      await onToggleSubscription(student.id, isSubActive ? 'revoke' : 'activate');
      await loadProfile(student.id);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'व्यक्तिगत छात्र प्रोफ़ाइल', 'Individual Student Profile')}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#1E3766] bg-[#071124] shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1E3766] bg-[#0B1830] px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#E8BE59]">
              {t(lang, 'सुपर एडमिन · व्यक्तिगत छात्र प्रोफ़ाइल', 'Super Admin · Individual Student Profile')}
            </p>
            <h2 className="truncate text-base font-bold text-[#F4F1E8] sm:text-lg">
              {student ? `${student.name} (#${student.id})` : t(lang, 'प्रोफ़ाइल लोड हो रही है...', 'Loading Profile...')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'बंद करें', 'Close')}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {loading && !data ? (
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#C7C4B8]">
              {t(lang, 'छात्र का पूरा डेटा लोड हो रहा है...', 'Loading complete student profile...')}
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-5 text-xs text-rose-200">
              {error}
            </div>
          ) : data && student ? (
            <>
              {/* Identity & Quick Admin Controls Card */}
              <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                  <div className="flex items-start gap-3.5">
                    {student.photo_url ? (
                      <img
                        src={student.photo_url}
                        alt={student.name}
                        className="h-14 w-14 shrink-0 rounded-2xl border border-[#D9A93E]/50 object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#D9A93E]/40 bg-[#14284C] text-lg font-bold text-[#F6DC8C]">
                        {student.name.trim().charAt(0).toUpperCase() || 'S'}
                      </div>
                    )}
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-[#F4F1E8] sm:text-lg">{student.name}</h3>
                        <span className="rounded-md border border-[#1E3766] bg-[#071124] px-2 py-0.5 text-[11px] text-[#C7C4B8]">
                          {student.class_name || 'Class 10'}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            isBlocked
                              ? 'border-rose-500/45 bg-rose-950/50 text-rose-300'
                              : 'border-emerald-500/45 bg-emerald-950/50 text-emerald-300'
                          }`}
                        >
                          {isBlocked ? t(lang, 'ब्लॉक (Blocked)', 'Blocked') : t(lang, 'सक्रिय (Active)', 'Active')}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            isSubActive
                              ? 'border-[#D9A93E]/60 bg-[#D9A93E]/15 text-[#F6DC8C]'
                              : isExpired
                                ? 'border-rose-500/40 bg-rose-950/40 text-rose-300'
                                : 'border-[#1E3766] bg-[#071124] text-[#959BB0]'
                          }`}
                        >
                          {isSubActive
                            ? t(lang, `प्रीमियम सक्रिय (${student.remaining_days ?? 0}d)`, `Premium Active (${student.remaining_days ?? 0}d)`)
                            : student.has_pending_payment
                              ? t(lang, 'भुगतान प्रतीक्षारत', 'Payment Pending')
                              : isExpired
                                ? t(lang, 'सदस्यता समाप्त', 'Subscription Expired')
                                : t(lang, 'फ्री प्लान', 'Free Plan')}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#C7C4B8]">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>{cleanEmail || t(lang, 'ईमेल दर्ज नहीं (Phone OTP)', 'No Email (Phone OTP)')}</span>
                        </span>
                        {student.phone && (
                          <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                            <Phone className="h-3.5 w-3.5 text-[#E8BE59]" />
                            <span>{student.phone}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                          <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>
                            {t(lang, 'पंजीकरण:', 'Registered:')}{' '}
                            {student.created_at ? new Date(student.created_at).toLocaleDateString('hi-IN') : '—'}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                          <Clock className="h-3.5 w-3.5 text-[#E8BE59]" />
                          <span>
                            {t(lang, 'अंतिम लॉगिन:', 'Last Login:')}{' '}
                            {student.last_login_at ? new Date(student.last_login_at).toLocaleString('hi-IN') : '—'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Admin Moderation Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleBlockClick}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
                        isBlocked
                          ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200 hover:bg-emerald-950/70'
                          : 'border-rose-500/50 bg-rose-950/40 text-rose-200 hover:bg-rose-950/70'
                      }`}
                    >
                      {isBlocked ? <UserCheck className="h-4 w-4" /> : <UserX className="h-4 w-4" />}
                      <span>
                        {isBlocked
                          ? t(lang, 'खाता अनब्लॉक करें', 'Unblock Student')
                          : t(lang, 'खाता ब्लॉक करें', 'Block Student')}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleSubClick}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
                        isSubActive
                          ? 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-amber-400/50 hover:text-white'
                          : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                      }`}
                    >
                      <Crown className="h-4 w-4" />
                      <span>
                        {isSubActive
                          ? t(lang, 'फ्री प्लान पर करें', 'Revoke Premium')
                          : t(lang, '365d प्रीमियम सक्रिय करें', 'Activate 365d Premium')}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Summary KPI Strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
                  <p className="text-[11px] text-[#959BB0]">{t(lang, 'अध्ययन प्रगति', 'Study Progress')}</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">
                    {data.studyProgress.completionPercent}%
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#959BB0]">
                    {data.studyProgress.completedChapters}/{data.studyProgress.totalChapters}{' '}
                    {t(lang, 'अध्याय', 'chapters')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
                  <p className="text-[11px] text-[#959BB0]">{t(lang, 'टेस्ट औसत स्कोर', 'Avg Test Score')}</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-300">
                    {data.testResultsSummary.averagePercent}%
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#959BB0]">
                    {data.testResultsSummary.totalAttempts} {t(lang, 'कुल टेस्ट', 'attempts')} ·{' '}
                    {t(lang, 'सर्वश्रेष्ठ', 'Best')} {data.testResultsSummary.bestPercent}%
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
                  <p className="text-[11px] text-[#959BB0]">{t(lang, 'सदस्यता समाप्ति तिथि', 'Subscription Expiry')}</p>
                  <p className="mt-1 font-mono-tabular text-sm font-bold text-[#F4F1E8]">
                    {student.subscription_expires_at
                      ? new Date(student.subscription_expires_at).toLocaleDateString('hi-IN')
                      : t(lang, 'सक्रिय नहीं', 'None')}
                  </p>
                  <p className="mt-1 text-[11px] text-[#959BB0]">
                    {isSubActive
                      ? `${student.remaining_days ?? 0} ${t(lang, 'दिन शेष', 'days left')}`
                      : isExpired
                        ? t(lang, 'समाप्त (Expired)', 'Expired')
                        : t(lang, 'निःशुल्क खाता', 'Free Tier')}
                  </p>
                </div>
                <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
                  <p className="text-[11px] text-[#959BB0]">{t(lang, 'सत्यापित भुगतान', 'Verified Payments')}</p>
                  <p className="mt-1 font-mono-tabular text-xl font-bold text-[#F6DC8C]">
                    ₹{Math.round(data.payments.filter((p) => p.status === 'verified').reduce((s, p) => s + p.amount_paise, 0) / 100)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#959BB0]">
                    {data.payments.filter((p) => p.status === 'verified').length}{' '}
                    {t(lang, 'भुगतान रिकॉर्ड', 'records')}
                  </p>
                </div>
              </div>

              {/* Sub-Navigation Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto border-b border-[#1E3766] pb-2">
                {[
                  { id: 'overview' as ProfileTab, hi: 'अध्ययन प्रगति (6 विषय)', en: 'Study Progress' },
                  { id: 'tests' as ProfileTab, hi: `टेस्ट परिणाम (${data.testResults.length})`, en: `Test Results (${data.testResults.length})` },
                  { id: 'payments' as ProfileTab, hi: `भुगतान एवं सदस्यता (${data.payments.length})`, en: `Payments & Plan (${data.payments.length})` },
                  { id: 'activity' as ProfileTab, hi: `गतिविधि लॉग (${data.recentActivity.length})`, en: `Activity Log (${data.recentActivity.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                      activeTab === tab.id ? 'bg-[#D9A93E] text-[#071124]' : 'bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                    }`}
                  >
                    {t(lang, tab.hi, tab.en)}
                  </button>
                ))}
              </div>

              {/* TAB 1: Study Progress */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 space-y-2">
                      <p className="flex items-center gap-2 text-xs font-bold text-[#F6DC8C]">
                        <BookOpen className="h-4 w-4 text-[#E8BE59]" />
                        <span>{t(lang, 'स्मार्ट स्टडी प्लानर उपयोग', 'Smart Study Planner')}</span>
                      </p>
                      <p className="text-xs text-[#C7C4B8]">
                        {t(lang, 'पूर्ण कार्य:', 'Completed Tasks:')} <strong className="text-emerald-300">{data.plannerAndDoubts.completedTasks}</strong> ·{' '}
                        {t(lang, 'शेष कार्य:', 'Pending:')} <strong className="text-amber-300">{data.plannerAndDoubts.pendingTasks}</strong> ·{' '}
                        {t(lang, 'टाइमटेबल स्लॉट:', 'Timetable Slots:')} <strong className="text-[#F4F1E8]">{data.plannerAndDoubts.timetableSlots}</strong>
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4 space-y-2">
                      <p className="flex items-center gap-2 text-xs font-bold text-[#F6DC8C]">
                        <MessageSquare className="h-4 w-4 text-[#E8BE59]" />
                        <span>{t(lang, 'AI डाउट सॉल्वर उपयोग', 'AI Doubt Solver Usage')}</span>
                      </p>
                      <p className="text-xs text-[#C7C4B8]">
                        {t(lang, 'आज:', 'Today:')} <strong className="text-[#E8BE59]">{data.plannerAndDoubts.doubtUsageToday}/{data.plannerAndDoubts.doubtDailyLimit}</strong> ·{' '}
                        {t(lang, 'कुल थ्रेड्स:', 'Threads:')} <strong className="text-[#F4F1E8]">{data.plannerAndDoubts.doubtThreadsCount}</strong> ·{' '}
                        {t(lang, 'कुल प्रश्न:', 'Questions:')} <strong className="text-[#F4F1E8]">{data.plannerAndDoubts.doubtMessagesCount}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
                    <h4 className="text-xs font-bold text-[#E8BE59]">
                      {t(lang, '6 विषयों के अनुसार अध्याय पूर्णता प्रगति', 'Subject-Wise Chapter Completion Progress')}
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {data.studyProgress.bySubject.map((sub) => (
                        <div key={sub.subject_id} className="rounded-xl border border-[#1E3766]/80 bg-[#071124] p-3">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#F4F1E8]">{t(lang, sub.name_hi, sub.name_en)}</span>
                            <span className="font-mono-tabular text-[#E8BE59]">
                              {sub.completed_chapters}/{sub.total_chapters} ({sub.percent}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#1E3766]/60">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#D9A93E] to-[#E8BE59]"
                              style={{ width: `${sub.percent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: Test Results */}
              {activeTab === 'tests' && (
                <div className="space-y-3">
                  {data.testResults.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-xs text-[#959BB0]">
                      {t(lang, 'इस छात्र ने अभी तक कोई टेस्ट नहीं दिया है।', 'This student has not submitted any tests yet.')}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                      <table className="w-full min-w-[600px] text-left text-xs">
                        <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                          <tr>
                            <th className="px-4 py-2.5">{t(lang, 'टेस्ट नाम', 'Test Title')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'अंक', 'Marks')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'सही / गलत', 'Correct / Wrong')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'प्रतिशत', 'Score %')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'तिथि', 'Date')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E3766]/70">
                          {data.testResults.map((tr) => (
                            <tr key={tr.id} className="text-[#E6E2D6]">
                              <td className="px-4 py-2.5">
                                <div className="font-semibold text-[#F4F1E8]">{tr.title}</div>
                                <div className="text-[10px] text-[#959BB0]">{tr.source}</div>
                              </td>
                              <td className="px-4 py-2.5 font-mono-tabular">
                                {tr.obtained_marks}/{tr.total_marks}
                              </td>
                              <td className="px-4 py-2.5 font-mono-tabular">
                                <span className="text-emerald-300">{tr.correct_count}</span> /{' '}
                                <span className="text-rose-300">{tr.wrong_count}</span>
                              </td>
                              <td className="px-4 py-2.5 font-mono-tabular font-bold text-[#E8BE59]">
                                {tr.percentage}%
                              </td>
                              <td className="px-4 py-2.5 font-mono-tabular text-[11px] text-[#959BB0]">
                                {tr.created_at ? new Date(tr.created_at).toLocaleString('hi-IN') : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: Payments & Subscription */}
              {activeTab === 'payments' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:grid-cols-3 text-xs">
                    <div>
                      <p className="text-[#959BB0]">{t(lang, 'प्रारंभ तिथि', 'Subscription Start')}</p>
                      <p className="mt-1 font-mono-tabular font-semibold text-[#F4F1E8]">
                        {student.subscription_started_at
                          ? new Date(student.subscription_started_at).toLocaleDateString('hi-IN')
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#959BB0]">{t(lang, 'समाप्ति तिथि', 'Expiry Date')}</p>
                      <p className="mt-1 font-mono-tabular font-semibold text-[#F4F1E8]">
                        {student.subscription_expires_at
                          ? new Date(student.subscription_expires_at).toLocaleDateString('hi-IN')
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#959BB0]">{t(lang, 'Razorpay / Firebase UID', 'Payment ID / Firebase')}</p>
                      <p className="mt-1 truncate font-mono-tabular font-semibold text-[#E8BE59]">
                        {student.razorpay_payment_id || (student.firebase_uid ? `FB: ${student.firebase_uid.slice(0, 12)}…` : '—')}
                      </p>
                    </div>
                  </div>

                  {data.payments.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-xs text-[#959BB0]">
                      {t(lang, 'कोई सत्यापित Razorpay भुगतान रिकॉर्ड नहीं मिला।', 'No verified Razorpay payment records found for this student.')}
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead className="border-b border-[#1E3766] bg-[#071124] text-[#959BB0]">
                          <tr>
                            <th className="px-4 py-2.5">{t(lang, 'Payment ID', 'Payment ID')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'राशि / UPI', 'Amount / UPI')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'स्थिति', 'Status')}</th>
                            <th className="px-4 py-2.5">{t(lang, 'तिथि → समाप्ति', 'Paid → Expiry')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E3766]/70">
                          {data.payments.map((p) => (
                            <tr key={p.id} className="text-[#E6E2D6]">
                              <td className="px-4 py-2.5 font-mono-tabular">
                                <div className="font-semibold text-[#E8BE59]">{p.razorpay_payment_id}</div>
                                <div className="text-[10px] text-[#959BB0]">{p.razorpay_order_id}</div>
                              </td>
                              <td className="px-4 py-2.5 font-mono-tabular">
                                ₹{Math.round(p.amount_paise / 100)} · {p.upi_app}
                              </td>
                              <td className="px-4 py-2.5 font-semibold text-emerald-300">{p.status}</td>
                              <td className="px-4 py-2.5 font-mono-tabular text-[11px] text-[#959BB0]">
                                {new Date(p.payment_date).toLocaleDateString('hi-IN')} →{' '}
                                {new Date(p.expiry_date).toLocaleDateString('hi-IN')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Activity Timeline */}
              {activeTab === 'activity' && (
                <div className="space-y-2.5">
                  {data.recentActivity.length === 0 ? (
                    <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 text-center text-xs text-[#959BB0]">
                      {t(lang, 'अभी कोई गतिविधि लॉग उपलब्ध नहीं है।', 'No activity events recorded yet.')}
                    </div>
                  ) : (
                    data.recentActivity.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-1 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {ev.category === 'security' ? (
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                          ) : ev.category === 'payment' ? (
                            <IndianRupee className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                          ) : ev.category === 'test' ? (
                            <Award className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                          ) : ev.category === 'study' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                          ) : (
                            <Activity className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[#F4F1E8]">
                              {t(lang, ev.title_hi, ev.title_en)}
                            </p>
                            {ev.detail && <p className="truncate text-[11px] text-[#959BB0]">{ev.detail}</p>}
                          </div>
                        </div>
                        <span className="shrink-0 font-mono-tabular text-[11px] text-[#959BB0]">
                          {ev.created_at ? new Date(ev.created_at).toLocaleString('hi-IN') : '—'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#1E3766] bg-[#0B1830] px-4 py-3 text-[11px] text-[#959BB0] sm:px-6">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t(lang, 'केवल सत्यापित एडमिन द्वारा दृश्यमान (Private PII Protected)', 'Visible only to Verified Admin (Private PII Protected)')}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] rounded-lg border border-[#1E3766] px-3 font-semibold text-[#F4F1E8] hover:border-[#D9A93E]"
          >
            {t(lang, 'बंद करें', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
