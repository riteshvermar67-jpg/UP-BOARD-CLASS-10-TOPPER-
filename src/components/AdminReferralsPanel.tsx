import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Gift, RefreshCw, Users } from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface ReferralSummary {
  totalReferrals: number;
  totalQualified: number;
  totalPendingPayoutInr: number;
  totalPaidPayoutInr: number;
  targetCount: number;
  rewardInr: number;
}

interface AdminPayoutRow {
  id: number;
  referrer_student_id: number;
  referrer_name: string;
  referrer_phone: string;
  referral_code: string;
  batch_number: number;
  qualified_count: number;
  amount_inr: number;
  status: 'pending' | 'paid';
  admin_note: string;
  approved_by: string;
  created_at: string;
  paid_at: string | null;
}

interface AdminReferralRow {
  id: number;
  referrer_student_id: number;
  referrer_name: string;
  referrer_phone: string;
  referred_student_id: number;
  referred_name: string;
  referred_phone: string;
  referral_code: string;
  class_level: string;
  status: 'joined' | 'qualified';
  payment_ref: string;
  joined_at: string;
  qualified_at: string | null;
}

export function AdminReferralsPanel({
  onBack,
  lang = 'hi',
}: {
  onBack?: () => void;
  lang?: Language;
}) {
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [payouts, setPayouts] = useState<AdminPayoutRow[]>([]);
  const [referrals, setReferrals] = useState<AdminReferralRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [payoutNotes, setPayoutNotes] = useState<Record<number, string>>({});
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{
        summary: ReferralSummary;
        payouts: AdminPayoutRow[];
        referrals: AdminReferralRow[];
      }>('/api/admin/referrals');
      setSummary(res.summary || null);
      setPayouts(Array.isArray(res.payouts) ? res.payouts : []);
      setReferrals(Array.isArray(res.referrals) ? res.referrals : []);
    } catch (err: any) {
      setError(err?.message || t(lang, 'Referral data load nahi ho paya.', 'Failed to load referrals.'));
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleApprovePayout = async (payoutId: number) => {
    if (approvingId !== null) return;
    setApprovingId(payoutId);
    setActionMsg(null);
    setError(null);
    try {
      const note = String(payoutNotes[payoutId] || '').trim();
      await apiRequest(`/api/admin/referrals/payouts/${payoutId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ admin_note: note }),
      });
      setActionMsg(t(lang, '✅ ₹50 Payout Paid mark ho gaya!', '✅ ₹50 payout marked as Paid!'));
      await loadData();
    } catch (err: any) {
      setError(err?.message || t(lang, 'Payout approve nahi ho saka.', 'Could not approve payout.'));
    } finally {
      setApprovingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-[#F6DC8C] sm:text-lg">
              <Gift className="h-5 w-5" />
              <span>{t(lang, 'Refer & Win ₹50 — ऑटोमैटिक ट्रैकिंग व Payout', 'Refer & Win ₹50 — Automatic Tracking & Payouts')}</span>
            </h2>
            <p className="text-xs text-[#959BB0]">
              {t(lang, '5 दोस्तों के ₹49 Premium होने पर ₹50 payout बैच अपने आप बनता है।', 'A ₹50 payout batch is automatically created for every 5 qualified ₹49 Premium buyers.')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]/60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t(lang, 'रिफ्रेश', 'Refresh')}</span>
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs font-semibold text-emerald-200">
          {actionMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] text-[#959BB0]">{t(lang, 'कुल रेफरल', 'Total Referrals')}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-[#F4F1E8]">{summary?.totalReferrals ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] text-[#959BB0]">{t(lang, '₹49 Paid (Qualified)', '₹49 Paid (Qualified)')}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-300">{summary?.totalQualified ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-amber-500/35 bg-[#0B1830] p-4">
          <p className="text-[11px] text-amber-200">{t(lang, 'Pending Payout', 'Pending Payout')}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300">₹{summary?.totalPendingPayoutInr ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/35 bg-[#0B1830] p-4">
          <p className="text-[11px] text-emerald-200">{t(lang, 'Paid Payout', 'Paid Payout')}</p>
          <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-300">₹{summary?.totalPaidPayoutInr ?? 0}</p>
        </div>
      </div>

      {/* Payout Batches Approval */}
      <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <h3 className="text-sm font-extrabold text-[#F6DC8C]">
          {t(lang, `₹50 Payout बैच (${payouts.length})`, `₹50 Payout Batches (${payouts.length})`)}
        </h3>
        {payouts.length === 0 ? (
          <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs text-[#959BB0]">
            {t(lang, 'अभी कोई ₹50 Payout बैच तैयार नहीं है। जैसे ही किसी छात्र के 5 रेफर दोस्त ₹49 Premium लेंगे, वह यहाँ अपने आप दिखेगा।', 'No ₹50 payout batch ready yet. Once a student gets 5 qualified ₹49 buyers, it will appear here automatically.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {payouts.map((p) => (
              <div
                key={p.id}
                className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-[#F4F1E8]">
                    {p.referrer_name}{' '}
                    <span className="font-mono text-[#959BB0]">({p.referrer_phone || '—'})</span>
                    <span className="ml-2 rounded bg-[#14284C] px-1.5 py-0.5 font-mono text-[10px] text-[#F6DC8C]">
                      {p.referral_code}
                    </span>
                  </p>
                  <p className="text-[#C7C4B8]">
                    Batch #{p.batch_number} · {p.qualified_count} Paid Referrals ·{' '}
                    <span className="font-bold text-[#F6DC8C]">₹{p.amount_inr}</span>
                  </p>
                  {p.admin_note && (
                    <p className="text-[11px] text-emerald-300">Note: {p.admin_note}</p>
                  )}
                </div>

                {p.status === 'paid' ? (
                  <span className="inline-flex items-center gap-1.5 self-start rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs font-bold text-emerald-300 sm:self-center">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t(lang, `Paid ✓ (${p.paid_at?.slice(0, 10) || ''})`, `Paid ✓ (${p.paid_at?.slice(0, 10) || ''})`)}</span>
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={payoutNotes[p.id] || ''}
                      onChange={(e) => setPayoutNotes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      placeholder={t(lang, 'UTR / Note (optional)', 'UTR / Note (optional)')}
                      className="min-h-[38px] w-44 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs text-[#F4F1E8] placeholder:text-[#6B7694] focus:border-[#D9A93E] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={approvingId === p.id}
                      onClick={() => void handleApprovePayout(p.id)}
                      className="min-h-[38px] rounded-lg bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {approvingId === p.id
                        ? '...'
                        : t(lang, 'Approve / Paid ₹50', 'Approve / Paid ₹50')}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Complete Referral List */}
      <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <h3 className="inline-flex items-center gap-2 text-sm font-extrabold text-[#F6DC8C]">
          <Users className="h-4 w-4" />
          <span>{t(lang, `सभी रेफरल रिकॉर्ड (${referrals.length})`, `All Referral Records (${referrals.length})`)}</span>
        </h3>
        {referrals.length === 0 ? (
          <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs text-[#959BB0]">
            {t(lang, 'अभी तक कोई रेफरल रिकॉर्ड नहीं है।', 'No referrals recorded yet.')}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#1E3766]">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-[#071124] text-[#F6DC8C]">
                <tr>
                  <th className="px-3 py-2.5">{t(lang, 'किसने रेफर किया (Referrer)', 'Referred By')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'कोड', 'Code')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'नया छात्र (Joined)', 'New Student')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'कक्षा', 'Class')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'स्थिति', 'Status')}</th>
                  <th className="px-3 py-2.5">{t(lang, 'तारीख', 'Date')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E3766] bg-[#0B1830] text-[#F4F1E8]">
                {referrals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold">{r.referrer_name}</p>
                      <p className="font-mono text-[11px] text-[#959BB0]">{r.referrer_phone || '—'}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[#F6DC8C]">{r.referral_code}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold">{r.referred_name}</p>
                      <p className="font-mono text-[11px] text-[#959BB0]">{r.referred_phone || '—'}</p>
                    </td>
                    <td className="px-3 py-2.5">Class {r.class_level}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === 'qualified'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {r.status === 'qualified'
                          ? t(lang, '₹49 Paid ✓', '₹49 Paid ✓')
                          : t(lang, 'Joined', 'Joined')}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-[#C7C4B8]">
                      <p>{String(r.joined_at || '').slice(0, 10)}</p>
                      {r.qualified_at && (
                        <p className="text-emerald-300">Paid: {String(r.qualified_at).slice(0, 10)}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
