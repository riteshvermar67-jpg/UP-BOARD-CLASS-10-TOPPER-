import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gift,
  MessageCircle,
  Share2,
  Sparkles,
  Star,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { t } from '../lib/api.ts';
import { useSupportAvailability } from './SupportContactGate.tsx';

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

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const classLabel = classLevel === '12' ? '12' : '10';
  const shareText = t(
    lang,
    `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU KA TOPPER BATCH (UPMSP 2026-27)! Sirf ₹49 me Poora Batch + Notes + MCQ + PYQ. Abhi dekho aur padho:`,
    `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU TOPPER BATCH (UPMSP 2026-27)! Full Batch + Notes + MCQ + PYQ for just ₹49. Check it out and start studying:`
  );

  const handleShare = async () => {
    setShareFeedback(null);
    const fullShareText = `${shareText} ${shareUrl}`.trim();

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: t(
            lang,
            `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU KA TOPPER BATCH`,
            `UP BOARD CLASS ${classLabel} TOPPER - MR, RITESH BABU TOPPER BATCH`
          ),
          text: shareText,
          url: shareUrl,
        });
        setShareFeedback(t(lang, 'Share ho gaya!', 'Shared successfully!'));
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
            'App ka Link copy ho gaya! Ab WhatsApp, Status ya Telegram par paste karke Share karein.',
            'App link copied! Paste and share it on WhatsApp, Status, or Telegram.'
          )
        );
      } else {
        setShareFeedback(
          t(
            lang,
            'Neeche se WhatsApp ya Telegram par direct Share karein.',
            'Share directly on WhatsApp or Telegram below.'
          )
        );
      }
    } catch {
      setShareFeedback(
        t(
          lang,
          'Neeche se WhatsApp ya Telegram par direct Share karein.',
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
          'Namaste MR, RITESH BABU,',
          'Maine 5 dosto ko App Share kiya hai aur unhone ₹49 me Batch kharid liya hai.',
          studentName ? `Mera Naam: ${studentName}` : 'Mera Naam: ',
          studentPhone ? `Mera Number: ${studentPhone}` : 'Mera Number: ',
          '',
          '5 Dosto ke Naam aur Number:',
          '1. ',
          '2. ',
          '3. ',
          '4. ',
          '5. ',
          '',
          'Payment ke Screenshots saath bhej raha/rahi hoon. Please 50 Rupaye Return kar dijiye.',
        ]
  ).join('\n');

  const whatsappClaimHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(referralWaMessage)}`;

  const fallbackWhatsappShareHref = `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const fallbackTelegramShareHref = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;

  return (
    <section
      aria-label={t(lang, 'Refer Karo - 50 Rupaye Jeeto', 'Refer & Win ₹50')}
      className="relative overflow-hidden rounded-2xl border-2 border-[#FFF1B8]/80 bg-gradient-to-br from-[#F6DC8C] via-[#E8BE59] to-[#D9A93E] p-5 text-[#071124] shadow-xl sm:p-7"
    >
      <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
        {/* Big Heading */}
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#071124] sm:text-4xl">
          {t(lang, 'REFER KARO - 50 RUPAYE JEETO!', 'REFER & WIN ₹50!')}
        </h2>

        {/* Referral Offer Description */}
        <div className="mt-4 space-y-3 text-sm font-semibold leading-relaxed text-[#0B1830] sm:text-base">
          <p>
            {t(
              lang,
              'Agar aap is Batch ko kharidte ho aur apne phone se kisi 5 dosto ke paas is App ko Share karte ho, aur wo 5 log 49 me is Batch ko kharid lete hain, to aapko 50 Rupaye Return mil jayega.',
              'If you purchase this Batch and share this App with 5 friends from your phone, and all 5 purchase the Batch for ₹49, you will receive ₹50 cashback.'
            )}
          </p>
          <p>
            {t(
              lang,
              'Iske liye aapko jin 5 logo ko aapne Share kiya hai, unka Naam aur Number aur Payment ka Screenshot mere WhatsApp par Send karna hoga, to 12 Ghante ke andar aapko 50 Rupaye de diye jayenge.',
              'Simply send the Name, Mobile Number, and Payment Screenshot of the 5 friends you referred to our WhatsApp, and ₹50 will be sent to you within 12 hours.'
            )}
          </p>
        </div>

        {/* Glowing Green + Gold "100% SACHHA OFFER" Badge + 3D Purple-Gold ₹50 Voucher */}
        <div className="mt-7 flex w-full flex-col items-center">
          <div className="relative mb-5 inline-flex items-center gap-2 rounded-full border-2 border-[#FFE899] bg-gradient-to-r from-emerald-700 via-emerald-500 to-emerald-700 px-5 py-1.5 text-xs font-extrabold tracking-wider text-[#FFF6C4] shadow-[0_0_24px_rgba(16,185,129,0.55),0_0_12px_rgba(255,224,125,0.65)] sm:text-sm">
            <Star className="h-4 w-4 fill-[#FFE07D] text-[#FFE07D] voucher-sparkle" />
            <span>{t(lang, '100% SACHHA OFFER', '100% GENUINE OFFER')}</span>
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
                    '5 Dosto Ko Share Karo = ₹50 Cashback Pakka!',
                    'Share With 5 Friends = Guaranteed ₹50 Cashback!'
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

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
                    'Abhi Admin offline hai, Subah 10 baje se 6 baje tak reply milega, aap message chhod sakte ho.',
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
