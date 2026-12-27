import { useState } from 'react';
import { ArrowLeft, BookOpen, Clock, Crown, FileText, HelpCircle, Mail, MessageCircle, Send, ShieldCheck, User } from 'lucide-react';
import type { Language } from '../types.ts';
import {
  ACADEMIC_SESSION,
  APP_BRAND,
  APP_BRAND_OWNER,
  APP_TAGLINE,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
} from '../data/syllabus.ts';
import { t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  SUPPORT_EMAIL,
  SUPPORT_MAILTO,
  SupportCallButton,
} from './SupportContactGate.tsx';

interface Props {
  lang: Language;
  onBackHome: () => void;
  onOpenSubscription: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
}

const WHATSAPP_NUMBER = '917458901336';

export function ContactUsView({
  lang,
  onBackHome,
  onOpenSubscription,
  onOpenPrivacy,
  onOpenTerms,
}: Props) {
  const [senderName, setSenderName] = useState('');
  const [mailMessage, setMailMessage] = useState('');

  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    lang === 'en'
      ? 'Hello Ritesh Verma, I need help with MR, RITESH BABU KA TOPPER BATCH.'
      : 'नमस्ते रितेश वर्मा जी, मुझे MR, RITESH BABU KA TOPPER BATCH ऐप में सहायता चाहिए।'
  )}`;

  const gmailComposeHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `UP Board Class 10 Topper Help - ${senderName.trim() || 'Student'}`
  )}&body=${encodeURIComponent(
    `Naam: ${senderName.trim() || 'Student'}\n\nMessage:\n${mailMessage.trim() || 'Mujhe app me sahayata chahiye.'}`
  )}`;
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#F4F1E8] transition-colors hover:border-[#D9A93E]/60 hover:text-[#F6DC8C]"
        >
          <ArrowLeft className="h-4 w-4 text-[#E8BE59]" />
          <span>{t(lang, 'होम पेज पर लौटें', 'Back to Home')}</span>
        </button>

        <span className="rounded-lg border border-[#D9A93E]/40 bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#E8BE59]">
          {t(lang, `UPMSP सत्र ${ACADEMIC_SESSION}`, `UPMSP Session ${ACADEMIC_SESSION}`)}
        </span>
      </div>

      {/* Main Header Card */}
      <section className="rounded-2xl border border-[#D9A93E]/45 bg-gradient-to-br from-[#0F2142] via-[#0B1830] to-[#071124] p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <BrandLogo variant="icon" size="md" />
              <div>
                <p className="text-[11px] font-bold tracking-wider text-[#E8BE59]">{APP_TAGLINE}</p>
                <p className="text-xs font-semibold text-[#C7C4B8]">{APP_BRAND}</p>
              </div>
            </div>
            <h1 className="text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {t(lang, 'संपर्क करें एवं छात्र सहायता केंद्र', 'Contact Us & Student Support Center')}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                `सभी समस्याओं का समाधान — लॉगिन, PhonePe ₹${SUBSCRIPTION_PRICE_INR} भुगतान सत्यापन, पुस्तक PDF, नोट्स या परीक्षा तैयारी से जुड़ी किसी भी सहायता के लिए हमारे हेल्पलाइन नंबर पर संपर्क करें।`,
                `Get support for login, PhonePe ₹${SUBSCRIPTION_PRICE_INR} payment verification, textbook PDFs, notes, or exam preparation on our official helpline.`
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Primary Contact & Support Hours Grid */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Support Timing Card */}
        <div className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#13264B]">
              <Clock className="h-5 w-5 text-[#E8BE59]" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, 'ग्राहक सहायता समय', 'Customer Support Hours')}
              </p>
              <h2 className="text-lg font-bold text-[#F4F1E8]">
                {t(lang, SUPPORT_HOURS_HI, SUPPORT_HOURS_EN)}
              </h2>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'प्रतिदिन (सोमवार से रविवार): सुबह 7:00 बजे से 8:00 बजे तक और शाम 6:00 बजे से 8:00 बजे तक कॉल सहायता उपलब्ध है।',
                  'Daily (Monday to Sunday): Phone support is available from 7:00 AM to 8:00 AM and 6:00 PM to 8:00 PM.'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Official Helpline Gmail Card */}
        <div className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#13264B]">
              <Mail className="h-5 w-5 text-[#E8BE59]" />
            </div>
            <div className="flex-1 space-y-2 min-w-0">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, 'आधिकारिक सहायता ईमेल (Gmail)', 'Official Support Gmail')}
              </p>
              <a
                href={SUPPORT_MAILTO}
                className="block break-all text-base font-bold text-[#F6DC8C] hover:underline sm:text-lg"
              >
                {SUPPORT_EMAIL}
              </a>
              <p className="text-xs text-[#959BB0]">
                {t(
                  lang,
                  `संचालन एवं सत्यापन: Ritesh Verma (${APP_BRAND_OWNER})`,
                  `Managed & Verified by: Ritesh Verma (${APP_BRAND_OWNER})`
                )}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <SupportCallButton size="md" lang={lang} />
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-500"
                >
                  <MessageCircle className="h-4 w-4 shrink-0" />
                  <span>{t(lang, 'WhatsApp सहायता', 'WhatsApp Help')}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Send Message via Gmail Form */}
      <section className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#13264B]">
            <Mail className="h-5 w-5 text-[#E8BE59]" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#F4F1E8] sm:text-lg">
              {t(lang, 'Gmail पर अपना संदेश भेजें', 'Send a Message on Gmail')}
            </h2>
            <p className="text-xs text-[#959BB0]">{SUPPORT_EMAIL}</p>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'आपका नाम (Naam)', 'Your Name')}
            </label>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={t(lang, 'अपना नाम लिखें...', 'Enter your name...')}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'आपका संदेश (Message)', 'Your Message')}
            </label>
            <textarea
              rows={3}
              value={mailMessage}
              onChange={(e) => setMailMessage(e.target.value)}
              placeholder={t(lang, 'अपनी समस्या या सवाल यहाँ लिखें...', 'Write your question or message here...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <a
            href={gmailComposeHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
          >
            <Send className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'Gmail पर भेजें', 'Send on Gmail')}</span>
          </a>
        </div>
      </section>

      {/* About & App Owner Card */}
      <section className="rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#13264B]">
            <User className="h-5 w-5 text-[#E8BE59]" />
          </div>
          <div className="flex-1 space-y-2">
            <p className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, 'ऐप के बारे में (About Us)', 'About Us & App Owner')}
            </p>
            <h2 className="text-lg font-bold text-[#F4F1E8]">
              MR, RITESH BABU KA TOPPER BATCH
            </h2>
            <p className="text-sm text-[#F4F1E8]">
              <strong>{t(lang, 'स्वामी (Owner Name):', 'Owner Name:')}</strong>{' '}
              <span className="font-bold text-[#F6DC8C]">Ritesh Verma</span> ({APP_BRAND_OWNER})
            </p>
            <p className="text-xs leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'यह ऐप UP Board Class 10 के छात्रों की आसान, सटीक और सम्पूर्ण तैयारी के लिए बनाया गया है — सभी 6 विषयों के अध्यायवार नोट्स, MCQ, पिछले 5 वर्षों के PYQ और मॉक टेस्ट एक ही जगह।',
                'Built for UP Board Class 10 students with complete chapter-wise notes, MCQs, 5-year PYQs, and mock tests across all 6 subjects in one place.'
              )}
            </p>
            {(onOpenPrivacy || onOpenTerms) && (
              <div className="flex flex-wrap gap-2 pt-2">
                {onOpenPrivacy && (
                  <button
                    type="button"
                    onClick={onOpenPrivacy}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{t(lang, 'Privacy Policy / गोपनीयता नीति', 'Privacy Policy')}</span>
                  </button>
                )}
                {onOpenTerms && (
                  <button
                    type="button"
                    onClick={onOpenTerms}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>{t(lang, 'Terms & Conditions / नियम व शर्तें', 'Terms & Conditions')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Common Help Topics & Quick Actions */}
      <section className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6 space-y-4">
        <div className="flex items-center gap-2 text-[#E8BE59]">
          <HelpCircle className="h-5 w-5" />
          <h2 className="text-lg font-bold text-[#F4F1E8]">
            {t(lang, 'सहायता के मुख्य विषय एवं त्वरित लिंक', 'Support Topics & Quick Actions')}
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F6DC8C]">
              <Crown className="h-4 w-4 text-[#E8BE59]" />
              <span>
                {t(
                  lang,
                  `PhonePe ₹${SUBSCRIPTION_PRICE_INR} भुगतान एवं UTR सत्यापन`,
                  `PhonePe ₹${SUBSCRIPTION_PRICE_INR} Payment & UTR Verification`
                )}
              </span>
            </p>
            <p className="text-xs leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                `PhonePe QR/UPI से ₹${SUBSCRIPTION_PRICE_INR} भुगतान करने के बाद ट्रांज़ैक्शन ID (UTR) और भुगतान स्क्रीनशॉट अपलोड करें। एडमिन सत्यापन के तुरंत बाद ${SUBSCRIPTION_VALIDITY_DAYS} दिनों की प्रीमियम सदस्यता सक्रिय होती है।`,
                `After paying ₹${SUBSCRIPTION_PRICE_INR} via PhonePe QR/UPI, submit your Transaction ID (UTR) and payment screenshot. Premium access for ${SUBSCRIPTION_VALIDITY_DAYS} days unlocks right after admin verification.`
              )}
            </p>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F6DC8C]">
              <ShieldCheck className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'लॉगिन, पासवर्ड व PDF सहायता', 'Account Login & Study PDF Help')}</span>
            </p>
            <p className="text-xs leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'सभी 6 विषयों की पुस्तकें, नोट्स, PYQ (2022–2026) या छात्र खाते में किसी भी तकनीकी सहायता के लिए सुबह 7 बजे से 8 बजे तक और शाम 6 बजे से 8 बजे तक संपर्क करें।',
                'For technical assistance with your student account, 6-subject books, notes, or 5-year PYQs, call between 7:00 AM–8:00 AM and 6:00 PM–8:00 PM daily.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={onOpenSubscription}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
          >
            <Crown className="h-4 w-4" />
            <span>
              {t(
                lang,
                `PhonePe ₹${SUBSCRIPTION_PRICE_INR} प्रीमियम पेज खोलें`,
                `Open PhonePe ₹${SUBSCRIPTION_PRICE_INR} Payment Page`
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-5 py-2.5 text-sm font-semibold text-[#F4F1E8] transition-colors hover:border-[#D9A93E]/60"
          >
            <BookOpen className="h-4 w-4 text-[#E8BE59]" />
            <span>{t(lang, 'अध्ययन सामग्री पर जाएँ', 'Explore Study Materials')}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
