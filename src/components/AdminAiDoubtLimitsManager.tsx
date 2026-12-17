import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Crown,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type {
  AdminAiDoubtOverviewResponse,
  AdminAiDoubtStudentUsage,
  Language,
} from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';
import { syncDoubtSettingsToFirestore } from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  firebaseAdminLinked: boolean;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export function AdminAiDoubtLimitsManager({ lang, firebaseAdminLinked, onFeedback }: Props) {
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [updatingStudentId, setUpdatingStudentId] = useState<number | null>(null);
  const [data, setData] = useState<AdminAiDoubtOverviewResponse | null>(null);

  const [freeLimit, setFreeLimit] = useState('5');
  const [premiumLimit, setPremiumLimit] = useState('25');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [allowImageUpload, setAllowImageUpload] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [customDrafts, setCustomDrafts] = useState<Record<number, string>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminAiDoubtOverviewResponse>('/api/admin/ai-doubts');
      setData(res);
      setFreeLimit(String(res.settings.free_daily_limit));
      setPremiumLimit(String(res.settings.premium_daily_limit));
      setAiEnabled(res.settings.ai_enabled);
      setAllowImageUpload(res.settings.allow_image_upload);

      const drafts: Record<number, string> = {};
      for (const st of res.students) {
        drafts[st.student_id] =
          st.custom_daily_limit !== null ? String(st.custom_daily_limit) : '';
      }
      setCustomDrafts(drafts);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.message || t(lang, 'AI डाउट सेटिंग्स लोड नहीं हो सकीं।', 'Failed to load AI Doubt settings.'),
      });
    } finally {
      setLoading(false);
    }
  }, [lang, onFeedback]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const payload = {
        free_daily_limit: Math.max(0, Math.min(100, Number(freeLimit || 0))),
        premium_daily_limit: Math.max(1, Math.min(500, Number(premiumLimit || 25))),
        ai_enabled: aiEnabled,
        allow_image_upload: allowImageUpload,
      };
      const res = await apiRequest<{
        ok: boolean;
        settings: AdminAiDoubtOverviewResponse['settings'];
      }>('/api/admin/ai-doubts/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (firebaseAdminLinked) {
        void syncDoubtSettingsToFirestore(res.settings).catch(() => {});
      }

      onFeedback({
        type: 'success',
        text: t(
          lang,
          'AI Doubt Solver की दैनिक सीमा और सेटिंग्स सफलतापूर्वक सहेजी गईं।',
          'AI Doubt Solver daily limits and settings saved successfully.'
        ),
      });
      await loadOverview();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.message || t(lang, 'सेटिंग्स सहेजने में त्रुटि।', 'Failed to save AI Doubt settings.'),
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpdateStudentLimit = async (
    student: AdminAiDoubtStudentUsage,
    options: { customLimit?: string | null; resetToday?: boolean }
  ) => {
    setUpdatingStudentId(student.student_id);
    try {
      const rawVal = options.customLimit !== undefined ? options.customLimit : customDrafts[student.student_id];
      const parsed =
        rawVal === null || rawVal === undefined || String(rawVal).trim() === ''
          ? null
          : Math.max(0, Math.min(500, Math.round(Number(rawVal))));

      await apiRequest(`/api/admin/ai-doubts/students/${student.student_id}/limit`, {
        method: 'PUT',
        body: JSON.stringify({
          custom_daily_limit: parsed,
          reset_today: Boolean(options.resetToday),
        }),
      });

      onFeedback({
        type: 'success',
        text: options.resetToday
          ? t(lang, `${student.name} का आज का कोटा रीसेट किया गया।`, `Reset today's usage for ${student.name}.`)
          : t(lang, `${student.name} की दैनिक सीमा अपडेट हो गई।`, `Updated daily limit for ${student.name}.`),
      });
      await loadOverview();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.message || t(lang, 'छात्र सीमा अपडेट करने में त्रुटि।', 'Failed to update student limit.'),
      });
    } finally {
      setUpdatingStudentId(null);
    }
  };

  const filteredStudents = useMemo(() => {
    const list = data?.students || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
    );
  }, [data?.students, searchQuery]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#1E3766] bg-[#0B1830] p-12 text-xs text-[#C7C4B8]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E8BE59]" />
        <span>{t(lang, 'AI उपयोग रिपोर्ट लोड हो रही है...', 'Loading AI usage controls...')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Gemini Setup Status */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
            <Bot className="h-5 w-5 text-[#E8BE59]" />
            <span>
              {t(
                lang,
                'AI Doubt Solver दैनिक सीमा एवं नियंत्रण (Usage Limits)',
                'AI Doubt Solver Usage Limits & Controls'
              )}
            </span>
          </h2>
          <p className="mt-1 text-xs text-[#C7C4B8]">
            {t(
              lang,
              'निःशुल्क व ₹199 प्रीमियम छात्रों की दैनिक प्रश्न सीमा निर्धारित करें और प्रत्येक छात्र का उपयोग देखें।',
              'Configure daily question limits for Free & Premium ₹199 students and manage per-student overrides.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.ai_configured ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>{t(lang, 'Gemini AI सक्रिय', 'Gemini AI Configured')}</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-950/40 px-3 py-1.5 text-xs font-bold text-amber-200">
              <AlertTriangle className="h-4 w-4" />
              <span>{t(lang, 'Settings > Secrets में GEMINI_API_KEY जोड़ें', 'Set GEMINI_API_KEY in Secrets')}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रीफ्रेश', 'Refresh')}</span>
          </button>
        </div>
      </div>

      {/* 4 Usage KPIs */}
      {data && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-xs text-[#959BB0]">{t(lang, 'आज पूछे गए प्रश्न', 'Questions Today')}</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
              {data.summary.questions_today}
            </p>
            <p className="mt-0.5 font-mono-tabular text-[10px] text-[#959BB0]">{data.today_date}</p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-xs text-[#959BB0]">{t(lang, 'पिछले 7 दिन (प्रश्न)', 'Last 7 Days')}</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">
              {data.summary.questions_7d}
            </p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-xs text-[#959BB0]">{t(lang, 'आज सक्रिय छात्र', 'Active Students Today')}</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-sky-300">
              {data.summary.active_students_today}
            </p>
          </div>
          <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
            <p className="text-xs text-[#959BB0]">{t(lang, 'कुल डाउट चैट्स', 'Total Doubt Threads')}</p>
            <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
              {data.summary.total_threads}
            </p>
          </div>
        </div>
      )}

      {/* Global Daily Limits & Feature Toggles Form */}
      <form
        onSubmit={handleSaveGlobalSettings}
        className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
      >
        <div className="flex items-center gap-2 text-sm font-bold text-[#F4F1E8]">
          <ShieldCheck className="h-4 w-4 text-[#E8BE59]" />
          <span>{t(lang, 'वैश्विक दैनिक सीमा सेटिंग्स', 'Global Daily Usage Limits')}</span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'निःशुल्क छात्र दैनिक सीमा (Free Limit / Day)', 'Free Student Daily Limit (0–100)')}
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={freeLimit}
              onChange={(e) => setFreeLimit(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm font-mono-tabular text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#C7C4B8]">
              {t(
                lang,
                'प्रीमियम ₹199 छात्र दैनिक सीमा (Premium Limit / Day)',
                'Premium ₹199 Student Daily Limit (1–500)'
              )}
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={premiumLimit}
              onChange={(e) => setPremiumLimit(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm font-mono-tabular text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[#C7C4B8]">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={aiEnabled}
              onChange={(e) => setAiEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span>{t(lang, 'AI Doubt Solver सेवा चालू रखें', 'Enable AI Doubt Solver for Students')}</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allowImageUpload}
              onChange={(e) => setAllowImageUpload(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span>{t(lang, 'प्रश्न फ़ोटो अपलोड की अनुमति दें', 'Allow Question Image Uploads')}</span>
          </label>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
          >
            {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            <span>{t(lang, 'दैनिक सीमा सहेजें', 'Save Usage Limits')}</span>
          </button>
        </div>
      </form>

      {/* Per-Student Custom Limit Overrides & Daily Usage Reset */}
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4F1E8]">
            <Users className="h-4 w-4 text-[#E8BE59]" />
            <span>
              {t(
                lang,
                `छात्रवार उपयोग एवं कस्टम सीमा (${filteredStudents.length})`,
                `Per-Student Usage & Custom Limits (${filteredStudents.length})`
              )}
            </span>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'नाम, ईमेल या फ़ोन से खोजें...', 'Search name, email or phone...')}
              className="min-h-[38px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-8 pr-3 text-xs text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
            {t(lang, 'कोई छात्र रिकॉर्ड नहीं मिला।', 'No matching student accounts found.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredStudents.map((st) => {
              const isBusy = updatingStudentId === st.student_id;
              return (
                <div
                  key={st.student_id}
                  className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-[#F4F1E8]">{st.name}</span>
                      {st.subscription_status === 'active' ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[#D9A93E]/40 bg-[#14284C] px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                          <Crown className="h-3 w-3 text-[#E8BE59]" />
                          <span>Premium</span>
                        </span>
                      ) : (
                        <span className="rounded border border-[#1E3766] bg-[#0B1830] px-1.5 py-0.5 text-[10px] text-[#959BB0]">
                          Free
                        </span>
                      )}
                      {st.custom_daily_limit !== null && (
                        <span className="rounded border border-sky-500/40 bg-sky-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          {t(lang, `कस्टम: ${st.custom_daily_limit}/दिन`, `Custom: ${st.custom_daily_limit}/day`)}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[#959BB0]">
                      {st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : st.phone}
                    </p>
                    <p className="font-mono-tabular text-[11px] text-[#C7C4B8]">
                      {t(lang, 'आज उपयोग:', 'Used Today:')}{' '}
                      <strong className="text-[#E8BE59]">
                        {st.questions_used_today} / {st.effective_daily_limit}
                      </strong>{' '}
                      · {t(lang, 'कुल प्रश्न:', 'All-time:')} {st.total_questions_all_time} ·{' '}
                      {t(lang, 'चैट्स:', 'Threads:')} {st.total_threads}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={customDrafts[st.student_id] ?? ''}
                      onChange={(e) =>
                        setCustomDrafts((prev) => ({
                          ...prev,
                          [st.student_id]: e.target.value,
                        }))
                      }
                      placeholder={t(lang, 'डिफ़ॉल्ट', 'Default')}
                      className="min-h-[36px] w-24 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs font-mono-tabular text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleUpdateStudentLimit(st, {})}
                      className="min-h-[36px] rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
                    >
                      {t(lang, 'सेट करें', 'Set Limit')}
                    </button>
                    {st.custom_daily_limit !== null && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUpdateStudentLimit(st, { customLimit: null })}
                        className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-50"
                      >
                        {t(lang, 'डिफ़ॉल्ट करें', 'Use Plan')}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || st.questions_used_today === 0}
                      onClick={() =>
                        void handleUpdateStudentLimit(st, {
                          customLimit: st.custom_daily_limit !== null ? String(st.custom_daily_limit) : null,
                          resetToday: true,
                        })
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:border-amber-400/50 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t(lang, 'आज रीसेट', 'Reset Today')}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
