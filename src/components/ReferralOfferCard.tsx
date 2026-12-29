import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  MessageCircle,
  Share2,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';
import { buildReferralShareUrl, normalizeReferralCode } from '../lib/referral.ts';
import { useSupportAvailability } from './SupportContactGate.tsx';

interface ReferralPayoutRow {
  id: number;
  batch_number: number;
  qualified_count: number;
  amount_inr: number;
  status: 'pending' | 'paid';
  admin_note: string;
  created_at: string;
  paid_at: string | null;
}

interface ReferralFriendRow {
  id: number;
  name: string;
  phoneMasked: string;
  classLevel: '10' | '12';
  status: 'joined' | 'qualified';
  joinedAt: string;
  qualifiedAt: string | null;
}

interface MyReferralSummary {
  code: string;
  targetCount: number;
  rewardInr: number;
  joinedCount: number;
  qualifiedCount: number;
  cycleProgress: number;
  cycleComplete: boolean;
  pendingPayoutInr: number;
  paidPayoutInr: number;
  totalEarnedInr: number;
  payoutStatus: 'none' | 'pending' | 'paid';
  referredByCode: string;
  canApplyReferralCode: boolean;
  payouts: ReferralPayoutRow[];
  recentReferrals: ReferralFriendRow[];
}

function buildWhatsAppDigits(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function ReferralOfferCard({
  user,
  lang = 'hi',
  classLevel = '10',
}: {
  user: UserProfile | null;
  lang?: Language;
  classLevel?: '10' | '12';
}) {
  const support = useSupportAvailability();
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [showFallbackLinks, setShowFallbackLinks] = useState(false);
  const [refData, setRefData] = useState<MyReferralSummary | null>(null);
  const [refLoading, setRefLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [applyInput, setApplyInput] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyFeedback, setApplyFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadMyReferrals = useCallback(async () => {
    if (!user || user.role === 'admin') {
      setRefData(null);
      return;
    }
    setRefLoading(true);
    try {
      const data = await apiRequest<MyReferralSummary>('/api/referrals/me');
      if (data && data.code) setRefData(data);
    } catch {
      // keep real empty state if network fails; never show fake count
    } finally {
      setRefLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMyReferrals();
  }, [loadMyReferrals]);

  const handleCopyCode = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setShareFeedback(value);
    }
  };

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeReferralCode(applyInput);
    if (cleaned.length < 4 || applyBusy) {
      setApplyFeedback({
        type: 'err',
        text: t(lang, 'कृपया सही रेफरल कोड डालें।', 'Please enter a valid referral code.'),
      });
      return;
    }
    setApplyBusy(true);
    setApplyFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; code: string; message: string }>(
        '/api/referrals/apply',
        {
          method: 'POST',
          body: JSON.stringify({ referral_code: cleaned }),
        }
      );
      setApplyFeedback({ type: 'ok', text: res.message || t(lang, 'रेफरल कोड लग गया!', 'Referral code applied!') });
      setApplyInput('');
      await loadMyReferrals();
    } catch (err: any) {
      setApplyFeedback({
        type: 'err',
        text: err?.message || t(lang, 'रेफरल कोड लागू नहीं हो सका।', 'Could not apply referral code.'),
      });
    } finally {
      setApplyBusy(false);
    }
  };

  const personalCode = refData?.code || '';
  const shareUrl = buildReferralShareUrl(personalCode);
  const classLabel = classLevel === '12' ? '12' : '10';
  const shareText = t(
    lang,
    `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU का टॉपर बैच (UPMSP 2026-27)! सिर्फ ₹49 में पूरा बैच + नोट्स + MCQ + PYQ।${personalCode ? ` रेफरल कोड: ${personalCode}` : ''} अभी देखो और पढ़ो:`,
    `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU TOPPER BATCH (UPMSP 2026-27)! Full Batch + Notes + MCQ + PYQ for just ₹49.${personalCode ? ` Referral Code: ${personalCode}` : ''} Check it out and start studying:`
  );

  const handleShare = async () => {
    setShareFeedback(null);
    const fullShareText = `${shareText} ${shareUrl}`.trim();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t(
            lang,
            `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU का टॉपर बैच`,
            `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU TOPPER BATCH`
          ),
          text: shareText,
          url: shareUrl,
        });
        setShareFeedback(t(lang, 'शेयर हो गया!', 'Shared successfully!'));
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullShareText);
        setShareFeedback(
          t(
            lang,
            'ऐप का लिंक कॉपी हो गया! अब व्हाट्सऐप, स्टेटस या टेलीग्राम पर पेस्ट करके शेयर करें।',
            'App link copied! Paste and share it on WhatsApp, Status, or Telegram.'
          )
        );
      } else {
        setShareFeedback(
          t(
            lang,
            'नीचे से व्हाट्सऐप या टेलीग्राम पर सीधे शेयर करें।',
            'Share directly on WhatsApp or Telegram below.'
          )
        );
      }
    } catch {
      setShareFeedback(
        t(
          lang,
          'नीचे से व्हाट्सऐप या टेलीग्राम पर सीधे शेयर करें।',
          'Share directly on WhatsApp or Telegram below.'
        )
      );
    }
    setShowFallbackLinks(true);
  };

  const waDigits = buildWhatsAppDigits(support.phone || '7458901336');
  const studentName = user?.name || '';
  const studentPhone = user?.phone || '';
  const referralWaMessage = (
    lang === 'en'
      ? [
          'Hello MR, RITESH BABU,',
          'I have shared the App with 5 friends and they have purchased the Batch for ₹49.',
          studentName ? `My Name: ${studentName}` : 'My Name: ',
          studentPhone ? `My Number: ${studentPhone}` : 'My Number: ',
          ...(personalCode ? [`My Referral Code: ${personalCode}`] : []),
          ...(refData ? [`Tracked Referrals: ${refData.qualifiedCount} Paid (${refData.cycleProgress}/${refData.targetCount})`] : []),
          '',
          '5 Friends Names and Numbers:',
          '1. ',
          '2. ',
          '3. ',
          '4. ',
          '5. ',
          '',
          'I am sharing the payment screenshots. Please return ₹50.',
        ]
      : [
          'नमस्ते MR, RITESH BABU,',
          'मैंने 5 दोस्तों को ऐप शेयर किया है और उन्होंने ₹49 में बैच खरीद लिया है।',
          studentName ? `मेरा नाम: ${studentName}` : 'मेरा नाम: ',
          studentPhone ? `मेरा नंबर: ${studentPhone}` : 'मेरा नंबर: ',
          ...(personalCode ? [`मेरा रेफरल कोड: ${personalCode}`] : []),
          ...(refData ? [`ऑटोमैटिक ट्रैक रेफरल: ${refData.qualifiedCount} Paid (${refData.cycleProgress}/${refData.targetCount})`] : []),
          '',
          '5 दोस्तों के नाम और नंबर:',
          '1. ',
          '2. ',
          '3. ',
          '4. ',
          '5. ',
          '',
          'पेमेंट के स्क्रीनशॉट साथ भेज रहा/रही हूँ। कृपया 50 रुपये वापस कर दीजिए।',
        ]
  ).join('\n');

  const whatsappClaimHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(referralWaMessage)}`;

  const fallbackWhatsappShareHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const fallbackTelegramShareHref = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

  return (
    <section
      aria-label={t(lang, 'रेफर करो - 50 रुपये जीतो', 'Refer & Win ₹50')}
      className="relative overflow-hidden rounded-2xl border-2 border-[#FFF1B8]/80 bg-gradient-to-br from-[#F6DC8C] via-[#E8BE59] to-[#D9A93E] p-5 text-[#071124] shadow-xl sm:p-7"
    >
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        {/* Big Heading */}
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#071124] sm:text-4xl">
          {t(lang, 'रेफर करो - 50 रुपये जीतो!', 'REFER & WIN ₹50!')}
        </h2>

        {/* Referral Offer Description */}
        <div className="mt-4 space-y-3 text-sm font-semibold leading-relaxed text-[#0B1830] sm:text-base">
          <p>
            {t(
              lang,
              'अगर आप इस बैच को खरीदते हो और अपने फोन से किसी 5 दोस्तों के पास इस ऐप को शेयर करते हो, और वो 5 लोग 49 रुपये में इस बैच को खरीद लेते हैं, तो आपको 50 रुपये वापस मिल जाएंगे।',
              'If you purchase this Batch and share this App with 5 friends from your phone, and all 5 purchase the Batch for ₹49, you will receive ₹50 cashback.'
            )}
          </p>
          <p>
            {t(
              lang,
              'इसके लिए आपको जिन 5 लोगों को आपने शेयर किया है, उनका नाम और नंबर और पेमेंट का स्क्रीनशॉट मेरे व्हाट्सऐप पर भेजना होगा, तो 12 घंटे के अंदर आपको 50 रुपये दे दिए जाएंगे।',
              'Simply send the Name, Mobile Number, and Payment Screenshot of the 5 friends you referred to our WhatsApp, and ₹50 will be sent to you within 12 hours.'
            )}
          </p>
        </div>

        {/* Glowing Green + Gold "100% सच्चा ऑफर" Badge + 3D Purple-Gold ₹50 Voucher */}
        <div className="mt-7 flex w-full flex-col items-center">
          <div className="relative mb-5 inline-flex items-center gap-2 rounded-full border-2 border-[#FFE899] bg-gradient-to-r from-emerald-700 via-emerald-500 to-emerald-700 px-5 py-1.5 text-xs font-extrabold tracking-wider text-[#FFF6C4] shadow-[0_0_24px_rgba(16,185,129,0.55),0_0_12px_rgba(255,224,125,0.65)] sm:text-sm">
            <Star className="h-4 w-4 fill-[#FFE07D] text-[#FFE07D] voucher-sparkle" />
            <span>{t(lang, '100% सच्चा ऑफर', '100% GENUINE OFFER')}</span>
            <Star className="h-4 w-4 fill-[#FFE07D] text-[#FFE07D] voucher-sparkle-delay" />
          </div>

          {/* Confetti / Stars / Sparkles Stage */}
          <div className="relative mx-auto w-full max-w-[360px] px-4 py-3 sm:max-w-[430px]">
            {/* Surrounding Floating Stars & Confetti */}
            <Sparkles
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 left-2 h-6 w-6 text-purple-700 voucher-sparkle"
            />
            <Star
              aria-hidden="true"
              className="pointer-events-none absolute top-4 -right-1 h-5 w-5 fill-[#FFF3A8] text-amber-600 voucher-sparkle-delay"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 right-12 h-2.5 w-2.5 rotate-12 rounded-sm bg-pink-500 shadow voucher-float"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-12 -left-1 h-3 w-3 -rotate-12 rounded-full bg-emerald-500 shadow voucher-float"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-1 left-10 h-2.5 w-2.5 rotate-45 rounded-sm bg-purple-600 shadow voucher-sparkle"
            />
            <Sparkles
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-2 right-6 h-6 w-6 text-amber-700 voucher-sparkle-delay"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-10 -right-1 h-2.5 w-2.5 rotate-12 rounded-full bg-sky-500 shadow voucher-float"
            />
            <Star
              aria-hidden="true"
              className="pointer-events-none absolute bottom-6 left-1 h-4 w-4 fill-purple-500 text-purple-700 voucher-sparkle"
            />

            {/* Tilted 3D Gift Card Voucher */}
            <div className="voucher-glow-card relative overflow-hidden rounded-3xl border-[3px] border-[#FFE07D] bg-gradient-to-br from-[#3B0764] via-[#6B21A8] to-[#B45309] p-1 text-white -rotate-2 transition-transform duration-300 hover:rotate-0 hover:scale-[1.03]">
              {/* Diagonal Shining Sweep */}
              <div
                aria-hidden="true"
                className="voucher-shimmer pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              />

              {/* Inner Gold Dashed Gift-Card Frame */}
              <div className="relative rounded-[20px] border-2 border-dashed border-[#FFE07D]/70 bg-gradient-to-b from-[#4C1D95]/55 via-[#581C87]/40 to-[#78350F]/65 px-5 py-5 sm:px-7 sm:py-6">
                {/* Side Ticket Notches */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-3.5 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-r-2 border-[#FFE07D]/80 bg-[#E8BE59]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-3.5 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full border-l-2 border-[#FFE07D]/80 bg-[#E8BE59]"
                />

                {/* Top Congratulations Line */}
                <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold tracking-widest text-[#FFE899] sm:text-sm">
                  <span>{t(lang, '🎉 बधाई हो! 🎉', '🎉 CONGRATULATIONS! 🎉')}</span>
                </div>

                {/* Big Golden 3D ₹50 Centerpiece */}
                <div className="mt-2 flex flex-col items-center">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-purple-200">
                    <Gift className="h-3.5 w-3.5 text-[#FFE07D]" />
                    <span>{t(lang, 'कैशबैक गिफ्ट वाउचर', 'Cashback Gift Voucher')}</span>
                    <Gift className="h-3.5 w-3.5 text-[#FFE07D]" />
                  </div>

                  <p className="mt-1 select-none bg-gradient-to-b from-[#FFF8C9] via-[#FFD866] to-[#D9901A] bg-clip-text font-display text-6xl font-black leading-none tracking-tight text-transparent drop-shadow-[0_6px_0_rgba(46,16,101,0.95)] sm:text-7xl">
                    ₹50
                  </p>

                  <p className="mt-2 rounded-full border border-[#FFE07D]/60 bg-[#2E1065]/75 px-4 py-1 text-xs font-extrabold tracking-[0.2em] text-[#FFE899] shadow-inner sm:text-sm">
                    {t(lang, 'पचास रुपये', 'FIFTY RUPEES')}
                  </p>
                </div>

                {/* Bottom Offer Tagline */}
                <div className="mt-4 rounded-xl border border-[#FFE07D]/55 bg-gradient-to-r from-[#2E1065]/80 via-[#4C1D95]/85 to-[#2E1065]/80 px-3 py-2 text-xs font-extrabold text-[#FFF3B8] shadow sm:text-sm">
                  {t(
                    lang,
                    '5 दोस्तों को शेयर करो = ₹50 कैशबैक पक्का!',
                    'Share With 5 Friends = Guaranteed ₹50 Cashback!'
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Automatic Referral Tracker (Real DB Data Only) */}
        {user && user.role !== 'admin' && (
          <div className="mt-6 w-full max-w-xl rounded-2xl border-2 border-[#071124]/20 bg-[#071124] p-4 text-left text-[#F4F1E8] shadow-lg sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#F6DC8C]">
                <Users className="h-4 w-4" />
                <span>{t(lang, 'मेरा ऑटोमैटिक रेफरल ट्रैकर', 'My Automatic Referral Tracker')}</span>
              </div>
              {refData && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    refData.payoutStatus === 'pending'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      : refData.payoutStatus === 'paid'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-slate-700/60 text-slate-300 border border-slate-500/40'
                  }`}
                >
                  {refData.payoutStatus === 'pending'
                    ? t(lang, `₹${refData.pendingPayoutInr} Payout Pending`, `₹${refData.pendingPayoutInr} Payout Pending`)
                    : refData.payoutStatus === 'paid'
                      ? t(lang, `₹${refData.paidPayoutInr} Payout Paid ✓`, `₹${refData.paidPayoutInr} Payout Paid ✓`)
                      : t(lang, `${refData.cycleProgress}/${refData.targetCount} Complete`, `${refData.cycleProgress}/${refData.targetCount} Complete`)}
                </span>
              )}
            </div>

            {refLoading && !refData ? (
              <p className="mt-3 text-xs text-[#C7C4B8]">
                {t(lang, 'रेफरल डेटा लोड हो रहा है...', 'Loading referral status...')}
              </p>
            ) : refData ? (
              <div className="mt-3 space-y-3">
                {/* Unique Referral Code + Copy */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#959BB0]">
                      {t(lang, 'आपका यूनिक रेफरल कोड', 'Your Unique Referral Code')}
                    </p>
                    <p className="font-mono text-base font-black tracking-widest text-[#F6DC8C]">
                      {refData.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(refData.code)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/60 bg-[#D9A93E]/15 px-3 text-xs font-bold text-[#F6DC8C] hover:bg-[#D9A93E]/25"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedCode ? t(lang, 'कॉपी हुआ ✓', 'Copied ✓') : t(lang, 'कोड कॉपी करें', 'Copy Code')}</span>
                  </button>
                </div>

                {/* Real Progress Bar (0/5 .. 5/5) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#C7C4B8]">
                      {t(lang, '₹49 Premium दोस्त (Target: 5)', '₹49 Premium Friends (Target: 5)')}
                    </span>
                    <span className="text-[#F6DC8C]">
                      {refData.cycleProgress}/{refData.targetCount}
                      {refData.cycleComplete ? t(lang, ' पूरा हुआ!', ' Complete!') : ''}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1E3766]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D9A93E] via-[#F6DC8C] to-emerald-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((refData.cycleProgress / Math.max(1, refData.targetCount)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Honest Stats Row */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] px-2 py-2">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, 'जुड़े (Joined)', 'Joined')}</p>
                    <p className="font-mono text-base font-extrabold text-[#F4F1E8]">{refData.joinedCount}</p>
                  </div>
                  <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] px-2 py-2">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, '₹49 Paid', '₹49 Paid')}</p>
                    <p className="font-mono text-base font-extrabold text-emerald-300">{refData.qualifiedCount}</p>
                  </div>
                  <div className="rounded-xl border border-[#1E3766] bg-[#0B1830] px-2 py-2">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, '₹50 Payout', '₹50 Payout')}</p>
                    <p className="font-mono text-base font-extrabold text-[#F6DC8C]">
                      ₹{refData.pendingPayoutInr + refData.paidPayoutInr}
                    </p>
                  </div>
                </div>

                {/* Recent Tracked Friends */}
                {refData.recentReferrals.length > 0 && (
                  <div className="space-y-1.5 border-t border-[#1E3766] pt-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#959BB0]">
                      {t(lang, 'ट्रैक किए गए दोस्त', 'Tracked Friends')}
                    </p>
                    <div className="max-h-32 space-y-1 overflow-y-auto pr-1">
                      {refData.recentReferrals.map((f) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#0B1830] px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate font-semibold text-[#F4F1E8]">
                            {f.name} {f.phoneMasked ? `(${f.phoneMasked})` : ''}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              f.status === 'qualified'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-200'
                            }`}
                          >
                            {f.status === 'qualified'
                              ? t(lang, '₹49 Paid ✓', '₹49 Paid ✓')
                              : t(lang, 'Joined', 'Joined')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Payout Batches */}
                {refData.payouts.length > 0 && (
                  <div className="space-y-1 border-t border-[#1E3766] pt-2.5">
                    {refData.payouts.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#0B1830] px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-semibold text-[#F4F1E8]">
                          {t(lang, `बैच #${p.batch_number} (5 दोस्त) — ₹${p.amount_inr}`, `Batch #${p.batch_number} (5 friends) — ₹${p.amount_inr}`)}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            p.status === 'paid'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {p.status === 'paid' ? t(lang, 'Paid ✓', 'Paid ✓') : t(lang, 'Pending', 'Pending')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Optional Apply Friend's Referral Code (only for Free students without code) */}
                {refData.canApplyReferralCode && (
                  <form onSubmit={handleApplyReferralCode} className="space-y-1.5 border-t border-[#1E3766] pt-2.5">
                    <p className="text-[10px] font-semibold text-[#959BB0]">
                      {t(lang, 'क्या किसी दोस्त ने रेफर किया? उसका कोड यहाँ डालें:', 'Referred by a friend? Enter their code:')}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={20}
                        value={applyInput}
                        onChange={(e) => setApplyInput(normalizeReferralCode(e.target.value))}
                        placeholder="TOP7K4M9"
                        className="min-h-[36px] min-w-0 flex-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 font-mono text-xs uppercase text-[#F4F1E8] placeholder:text-[#6B7694] focus:border-[#D9A93E] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={applyBusy}
                        className="min-h-[36px] shrink-0 rounded-lg bg-[#D9A93E] px-3 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                      >
                        {applyBusy ? '...' : t(lang, 'लागू करें', 'Apply')}
                      </button>
                    </div>
                    {applyFeedback && (
                      <p className={`text-[11px] font-semibold ${applyFeedback.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {applyFeedback.text}
                      </p>
                    )}
                  </form>
                )}

                {refData.referredByCode && (
                  <p className="border-t border-[#1E3766] pt-2 text-[11px] text-[#C7C4B8]">
                    {t(lang, 'लगा हुआ रेफरल कोड:', 'Applied Referral Code:')}{' '}
                    <span className="font-mono font-bold text-[#F6DC8C]">{refData.referredByCode}</span>
                  </p>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* 2 Action Buttons */}
        <div className="mt-7 grid w-full max-w-xl grid-cols-1 gap-3.5 sm:grid-cols-2">
          {/* Button 1: Green WhatsApp (Always Clickable) */}
          <div className="flex flex-col gap-1.5">
            <a
              href={whatsappClaimHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white shadow-md transition-colors hover:bg-emerald-500"
            >
              <MessageCircle className="h-5 w-5 shrink-0" />
              <span>{t(lang, 'व्हाट्सऐप पर भेजें', 'SEND ON WHATSAPP')}</span>
            </a>
            {!support.available && (
              <p className="inline-flex items-start justify-center gap-1 text-center text-[11px] font-semibold leading-4 text-[#0B1830]">
                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t(
                    lang,
                    'अभी एडमिन ऑफलाइन है, सुबह 10 बजे से 6 बजे तक जवाब मिलेगा, आप मैसेज छोड़ सकते हैं।',
                    'Admin is currently offline. You will get a reply between 10 AM and 6 PM. You can still leave a message.'
                  )}
                </span>
              </p>
            )}
          </div>

          {/* Button 2: Bigger & Brighter Blue Share Button (Always Available) */}
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2.5 self-start rounded-xl border-2 border-sky-200/80 bg-gradient-to-r from-blue-600 via-sky-500 to-blue-600 px-6 py-3.5 text-base font-extrabold tracking-wide text-white shadow-[0_0_24px_rgba(14,165,233,0.55)] transition-all hover:scale-[1.02] hover:brightness-110 active:scale-[0.99]"
          >
            <Share2 className="h-5 w-5 shrink-0" />
            <span>{t(lang, 'अभी शेयर करें', 'SHARE NOW')}</span>
          </button>
        </div>

        {/* Inline Share Feedback & Desktop Fallback Links */}
        {shareFeedback && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#071124]/90 px-3.5 py-2 text-xs font-semibold text-[#F6DC8C]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{shareFeedback}</span>
          </p>
        )}

        {showFallbackLinks && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <a
              href={fallbackWhatsappShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
            >
              <span>{t(lang, 'व्हाट्सऐप स्टेटस / चैट', 'WhatsApp Status / Chat')}</span>
            </a>
            <a
              href={fallbackTelegramShareHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-600"
            >
              <span>{t(lang, 'टेलीग्राम शेयर', 'Telegram Share')}</span>
            </a>
          </div>
        )}
      </div>
    </section>
  );
}
