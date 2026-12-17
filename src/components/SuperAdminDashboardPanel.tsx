import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  ClipboardCheck,
  Crown,
  Eye,
  FileArchive,
  FileText,
  FolderKanban,
  HelpCircle,
  IndianRupee,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import type { Language, SuperAdminOverviewResponse } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  lang: Language;
  refreshNonce: number;
  firebaseAdminLinked: boolean;
  onNavigateTab: (tab: string) => void;
  onViewStudentProfile: (studentId: number) => void;
  onToggleBlock: (studentId: number, nextStatus: 'active' | 'inactive') => Promise<void>;
}

export function SuperAdminDashboardPanel({
  lang,
  refreshNonce,
  firebaseAdminLinked,
  onNavigateTab,
  onViewStudentProfile,
  onToggleBlock,
}: Props) {
  const [overview, setOverview] = useState<SuperAdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<SuperAdminOverviewResponse>('/api/admin/super-overview');
      setOverview(res);
    } catch (err: any) {
      setError(err?.message || t(lang, 'सुपर एडमिन डेटा लोड करने में त्रुटि।', 'Failed to load Super Admin overview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
  }, [refreshNonce]);

  const handleQuickBlockToggle = async (studentId: number, nextStatus: 'active' | 'inactive') => {
    setBusyId(studentId);
    try {
      await onToggleBlock(studentId, nextStatus);
      await loadOverview();
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#C7C4B8]">
        {t(lang, 'सुपर एडमिन नियंत्रण केंद्र लोड हो रहा है...', 'Loading Super Admin Command Center...')}
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-6 text-xs text-rose-200">
        {error}
      </div>
    );
  }

  if (!overview) return null;

  const contentShortcuts = [
    {
      tab: 'status',
      icon: Layers,
      hi: '6 विषय प्रबंधन',
      en: '6 Subjects',
      count: `${overview.content.subjectsCount} ${t(lang, 'विषय', 'Subjects')}`,
    },
    {
      tab: 'chapter',
      icon: FolderKanban,
      hi: 'अध्याय प्रबंधन',
      en: 'Chapters',
      count: `${overview.content.chaptersCount} ${t(lang, 'अध्याय', 'Chapters')}`,
    },
    {
      tab: 'notes',
      icon: FileText,
      hi: 'नोट्स स्टूडियो',
      en: 'Chapter Notes',
      count: `${overview.content.notesCount} ${t(lang, 'नोट्स', 'Notes')}`,
    },
    {
      tab: 'pdfs',
      icon: FileArchive,
      hi: 'PDF अपलोड सेंटर',
      en: 'PDF Upload CMS',
      count: `${overview.content.pdfsCount} PDFs`,
    },
    {
      tab: 'pyq',
      icon: HelpCircle,
      hi: '10 वर्ष PYQ (2016–2025)',
      en: '10-Yr PYQs',
      count: `${overview.content.pyqCount} PYQs`,
    },
    {
      tab: 'books',
      icon: BookOpen,
      hi: 'पुस्तकें / NCERT',
      en: 'Books Library',
      count: `${overview.content.booksCount} ${t(lang, 'पुस्तकें', 'Books')}`,
    },
    {
      tab: 'online_tests',
      icon: ClipboardCheck,
      hi: 'ऑनलाइन मॉक टेस्ट',
      en: 'Online Tests',
      count: `${overview.content.onlineTestsCount} ${t(lang, 'टेस्ट', 'Tests')} · ${overview.content.mcqsCount} MCQs`,
    },
    {
      tab: 'announcements',
      icon: Bell,
      hi: 'सूचनाएँ एवं अलर्ट',
      en: 'Announcements',
      count: `${overview.content.publishedAnnouncementsCount} ${t(lang, 'प्रकाशित', 'Live')}`,
    },
    {
      tab: 'ai_doubts',
      icon: Sparkles,
      hi: 'AI डाउट सीमा',
      en: 'AI Doubt Limits',
      count: `${overview.engagement.totalDoubtQuestionsAsked} ${t(lang, 'प्रश्न पूछे गए', 'Doubts')}`,
    },
    {
      tab: 'student_analytics',
      icon: BarChart3,
      hi: 'प्रदर्शन एनालिटिक्स',
      en: 'Student Analytics',
      count: `${overview.engagement.totalTestAttempts} ${t(lang, 'टेस्ट परिणाम', 'Attempts')}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Super Admin RBAC & Security Verification Banner */}
      <div className="rounded-2xl border border-emerald-500/35 bg-[#0B1830] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-950/50 text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-[#F6DC8C] sm:text-base">
                  {t(lang, 'सुपर एडमिन नियंत्रण केंद्र (Super Admin Dashboard)', 'Super Admin Command Center')}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  <Lock className="h-3 w-3" />
                  <span>{t(lang, 'सर्वर RBAC सत्यापित', 'Server RBAC Verified')}</span>
                </span>
              </div>
              <p className="mt-1 text-xs text-[#C7C4B8]">
                {t(
                  lang,
                  `एडमिन पहचान: ${overview.rbac.adminIdentity} · सामान्य छात्र एडमिन API या डेटाबेस एक्सेस नहीं कर सकते।`,
                  `Admin Identity: ${overview.rbac.adminIdentity} · Regular students are strictly blocked from Admin APIs & Firestore Admin controls.`
                )}
              </p>
              {!firebaseAdminLinked && (
                <p className="mt-1.5 text-[11px] text-amber-200/90">
                  {t(
                    lang,
                    'Firebase लाइव सिंक नोट: आप पासकोड से लॉगिन हैं। Firestore क्लाउड नियम (isAdmin) को लाइव सक्रिय करने के लिए ऊपर "Firebase क्लाउड लिंक करें" से स्वामी Google खाता सत्यापित करें या Firebase Custom Claim (admin: true) सेट करें।',
                    'Firebase Cloud Note: Signed in via passcode. To run live Firestore Admin reads/writes under isAdmin() rules, link the Owner Google account above or assign Firebase Custom Claim admin: true.'
                  )}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t(lang, 'रिफ्रेश करें', 'Refresh')}</span>
          </button>
        </div>
      </div>

      {/* Primary Real-Data Super Admin KPIs (Zero Fake Stats) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => onNavigateTab('students')}
          className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#959BB0]">{t(lang, 'कुल पंजीकृत छात्र', 'Total Registered Students')}</span>
            <Users className="h-4 w-4 text-[#E8BE59]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">{overview.students.total}</p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {overview.students.activeAccounts} {t(lang, 'सक्रिय', 'Active')} ·{' '}
            <span className="text-rose-300">{overview.students.blockedAccounts} {t(lang, 'ब्लॉक', 'Blocked')}</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('premium_students')}
          className="rounded-2xl border border-emerald-500/35 bg-[#0B1830] p-4 text-left transition-colors hover:border-emerald-400"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय सब्सक्राइबर', 'Active Subscribers')}</span>
            <Crown className="h-4 w-4 text-emerald-300" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-emerald-300">
            {overview.students.activeSubscribers}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, '₹199 वार्षिक (365 दिन वैध)', '₹199/year · 365d active')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('premium_students')}
          className="rounded-2xl border border-rose-500/35 bg-[#0B1830] p-4 text-left transition-colors hover:border-rose-400"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#959BB0]">{t(lang, 'समाप्त सब्सक्राइबर (Expired)', 'Expired Subscribers')}</span>
            <UserX className="h-4 w-4 text-rose-300" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-rose-300">
            {overview.students.expiredSubscribers}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {overview.students.pendingPaymentStudents} {t(lang, 'प्रतीक्षारत', 'Pending')} · {overview.students.freeStudents} {t(lang, 'फ्री', 'Free')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('payments')}
          className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-4 text-left transition-colors hover:border-[#E8BE59]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#959BB0]">{t(lang, 'कुल सत्यापित भुगतान', 'Total Verified Payments')}</span>
            <IndianRupee className="h-4 w-4 text-[#E8BE59]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#F6DC8C]">
            {overview.payments.totalVerifiedCount}
          </p>
          <p className="mt-1 font-mono-tabular text-[11px] text-[#C7C4B8]">
            ₹{Math.round(overview.payments.totalVerifiedAmountPaise / 100)} ·{' '}
            {overview.payments.uniquePaidStudents} {t(lang, 'भुगतान छात्र', 'paid students')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('activity_reports')}
          className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#959BB0]">{t(lang, '7-दिवसीय सक्रिय छात्र', 'Active Last 7 Days')}</span>
            <Activity className="h-4 w-4 text-sky-300" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-sky-300">
            {overview.engagement.activeLast7Days}
          </p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {overview.engagement.totalTestAttempts} {t(lang, 'टेस्ट', 'Tests')} ·{' '}
            {overview.engagement.totalChaptersCompleted} {t(lang, 'अध्याय पूर्ण', 'Chapters')}
          </p>
        </button>
      </div>

      {/* Content Management Shortcuts */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F6DC8C] sm:text-base">
              {t(lang, 'कंटेंट मैनेजमेंट शॉर्टकट्स (Content Management Shortcuts)', 'Content Management Shortcuts')}
            </h3>
            <p className="text-[11px] text-[#959BB0]">
              {t(lang, 'किसी भी मॉड्यूल को तुरंत खोलने के लिए कार्ड पर टैप करें।', 'Tap any card to jump directly to its Admin management tool.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('activity_reports')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
          >
            <Activity className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{t(lang, 'गतिविधि रिपोर्ट खोलें', 'Open Activity Reports')}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
          {contentShortcuts.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigateTab(item.tab)}
                className="flex flex-col justify-between rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left transition-colors hover:border-[#D9A93E]/70 hover:bg-[#0D1E3E]"
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon className="h-4 w-4 text-[#E8BE59]" />
                  <span className="text-[10px] font-semibold text-[#959BB0]">→</span>
                </div>
                <div className="mt-2.5">
                  <p className="text-xs font-bold text-[#F4F1E8]">{t(lang, item.hi, item.en)}</p>
                  <p className="mt-0.5 font-mono-tabular text-[11px] text-[#E8BE59]">{item.count}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Registered Students Snapshot */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F6DC8C] sm:text-base">
              {t(lang, 'नवीनतम पंजीकृत छात्र (Recent Registered Students)', 'Recent Registered Students')}
            </h3>
            <p className="text-[11px] text-[#959BB0]">
              {t(lang, 'नाम, ईमेल, पंजीकरण तिथि, सदस्यता समाप्ति और त्वरित प्रोफ़ाइल/ब्लॉक नियंत्रण।', 'Name, email, registration date, subscription expiry, and quick profile/block actions.')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('students')}
            className="text-xs font-semibold text-[#E8BE59] hover:underline"
          >
            {t(lang, 'सभी छात्र प्रबंधन खोलें →', 'Open Full Student Management →')}
          </button>
        </div>

        {overview.recentStudents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
            {t(lang, 'अभी कोई पंजीकृत छात्र नहीं है।', 'No registered students yet.')}
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-2.5 md:hidden">
              {overview.recentStudents.map((st) => {
                const cleanEmail = st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone || '—';
                const isBlocked = st.account_status === 'inactive';
                const isSubActive = st.subscription_status === 'active';
                return (
                  <div key={st.id} className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#F4F1E8]">{st.name}</p>
                        <p className="truncate text-[11px] text-[#959BB0]">{cleanEmail}</p>
                        <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">
                          {t(lang, 'पंजीकरण:', 'Reg:')}{' '}
                          {st.created_at ? new Date(st.created_at).toLocaleDateString('hi-IN') : '—'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                          isBlocked
                            ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                            : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                        }`}
                      >
                        {isBlocked ? t(lang, 'ब्लॉक', 'Blocked') : t(lang, 'सक्रिय', 'Active')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#C7C4B8]">
                        {isSubActive
                          ? `${t(lang, 'प्रीमियम:', 'Premium:')} ${st.subscription_expires_at ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN') : 'Active'}`
                          : st.is_expired
                            ? t(lang, 'सदस्यता समाप्त', 'Expired')
                            : t(lang, 'फ्री प्लान', 'Free Plan')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onViewStudentProfile(st.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 px-2.5 text-[11px] font-semibold text-[#F6DC8C]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{t(lang, 'प्रोफ़ाइल', 'Profile')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === st.id}
                          onClick={() => void handleQuickBlockToggle(st.id, isBlocked ? 'active' : 'inactive')}
                          className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                            isBlocked ? 'border-emerald-500/40 text-emerald-300' : 'border-rose-500/40 text-rose-300'
                          }`}
                        >
                          {isBlocked ? <UserCheck className="h-3 w-3" /> : <UserX className="h-3 w-3" />}
                          <span>{isBlocked ? t(lang, 'अनब्लॉक', 'Unblock') : t(lang, 'ब्लॉक', 'Block')}</span>
                        </button>
                      </div>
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
                    <th className="px-4 py-2.5">{t(lang, 'नाम एवं ईमेल', 'Student Name & Email')}</th>
                    <th className="px-4 py-2.5">{t(lang, 'पंजीकरण तिथि', 'Registered Date')}</th>
                    <th className="px-4 py-2.5">{t(lang, 'खाता स्थिति', 'Account')}</th>
                    <th className="px-4 py-2.5">{t(lang, 'सदस्यता व समाप्ति', 'Subscription & Expiry')}</th>
                    <th className="px-4 py-2.5 text-right">{t(lang, 'त्वरित क्रियाएँ', 'Quick Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E3766]/70">
                  {overview.recentStudents.map((st) => {
                    const cleanEmail = st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone || '—';
                    const isBlocked = st.account_status === 'inactive';
                    const isSubActive = st.subscription_status === 'active';
                    return (
                      <tr key={st.id} className="text-[#E6E2D6]">
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-[#F4F1E8]">{st.name}</p>
                          <p className="text-[11px] text-[#959BB0]">{cleanEmail}</p>
                        </td>
                        <td className="px-4 py-2.5 font-mono-tabular text-[11px] text-[#C7C4B8]">
                          {st.created_at ? new Date(st.created_at).toLocaleDateString('hi-IN') : '—'}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              isBlocked
                                ? 'border-rose-500/40 bg-rose-950/50 text-rose-300'
                                : 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300'
                            }`}
                          >
                            {isBlocked ? t(lang, 'ब्लॉक (Blocked)', 'Blocked') : t(lang, 'सक्रिय', 'Active')}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono-tabular text-[11px]">
                          {isSubActive ? (
                            <span className="text-emerald-300">
                              {t(lang, 'सक्रिय', 'Active')} ·{' '}
                              {st.subscription_expires_at ? new Date(st.subscription_expires_at).toLocaleDateString('hi-IN') : '—'}
                            </span>
                          ) : st.is_expired ? (
                            <span className="text-rose-300">{t(lang, 'समाप्त (Expired)', 'Expired')}</span>
                          ) : (
                            <span className="text-[#959BB0]">{t(lang, 'फ्री प्लान', 'Free')}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewStudentProfile(st.id)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>{t(lang, 'प्रोफ़ाइल देखें', 'View Profile')}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busyId === st.id}
                              onClick={() => void handleQuickBlockToggle(st.id, isBlocked ? 'active' : 'inactive')}
                              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                                isBlocked
                                  ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-950/40'
                                  : 'border-rose-500/40 text-rose-300 hover:bg-rose-950/40'
                              }`}
                            >
                              {isBlocked ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                              <span>{isBlocked ? t(lang, 'अनब्लॉक', 'Unblock') : t(lang, 'ब्लॉक', 'Block')}</span>
                            </button>
                          </div>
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
