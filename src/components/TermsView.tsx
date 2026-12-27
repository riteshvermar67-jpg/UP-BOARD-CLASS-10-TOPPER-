import { ArrowLeft, Clock, FileText, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import type { Language } from '../types.ts';
import { SUPPORT_HOURS_EN, SUPPORT_HOURS_HI } from '../data/syllabus.ts';
import { t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from './SupportContactGate.tsx';

interface Props {
  lang: Language;
  onBackHome: () => void;
  onOpenPrivacy?: () => void;
}

const WHATSAPP_NUMBER = '917458901336';

export function TermsView({ lang, onBackHome, onOpenPrivacy }: Props) {
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    lang === 'en'
      ? 'Hello Ritesh Verma, I have a question about the Terms & Conditions of MR, RITESH BABU KA TOPPER BATCH.'
      : 'नमस्ते रितेश वर्मा जी, मुझे MR, RITESH BABU KA TOPPER BATCH के नियम एवं शर्तों के बारे में पूछना है।'
  )}`;

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#F4F1E8] transition-colors hover:border-[#D9A93E]/60 hover:text-[#F6DC8C]"
        >
          <ArrowLeft className="h-4 w-4 text-[#E8BE59]" />
          <span>{t(lang, 'होम पेज पर लौटें', 'Back to Home')}</span>
        </button>

        {onOpenPrivacy && (
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
          >
            {t(lang, 'गोपनीयता नीति (Privacy Policy)', 'Privacy Policy')}
          </button>
        )}
      </div>

      {/* Header */}
      <section className="rounded-2xl border border-[#D9A93E]/45 bg-gradient-to-br from-[#0F2142] via-[#0B1830] to-[#071124] p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <BrandLogo variant="icon" size="md" />
          <div>
            <p className="text-[11px] font-bold tracking-wider text-[#E8BE59]">
              MR, RITESH BABU KA TOPPER BATCH
            </p>
            <p className="text-xs text-[#C7C4B8]">
              {t(lang, 'स्वामी (Owner): Ritesh Verma', 'Owner: Ritesh Verma')}
            </p>
          </div>
        </div>
        <h1 className="mt-4 flex items-center gap-2.5 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
          <FileText className="h-7 w-7 shrink-0 text-[#E8BE59]" />
          <span>{t(lang, 'नियम एवं शर्तें (Terms & Conditions)', 'Terms & Conditions')}</span>
        </h1>
        <p className="mt-2 text-xs text-[#959BB0]">
          {t(lang, 'अंतिम अपडेट: 2026', 'Last updated: 2026')}
        </p>
      </section>

      {/* Batch Validity & Non-Refundable Fee */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <ShieldCheck className="h-5 w-5 text-[#E8BE59]" />
          <span>{t(lang, 'बैच वैधता और शुल्क (Batch & Fee)', 'Batch Validity & Fee')}</span>
        </h2>
        <ul className="list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-[#F4F1E8]">
          <li>
            {t(
              lang,
              'यह बैच खरीद की तारीख से पूरे 1 साल (365 दिन) के लिए मान्य है।',
              'This batch is valid for 1 full year (365 days) from the date of activation.'
            )}
          </li>
          <li>
            {t(
              lang,
              'बैच का कुल शुल्क ₹49 है और यह Non-Refundable (वापसी योग्य नहीं) है। कृपया भुगतान करने से पहले पहला FREE Chapter देखकर ऐप की जाँच कर लें।',
              'The batch fee is ₹49 and is strictly Non-Refundable. Please check the free first chapter before making payment.'
            )}
          </li>
        </ul>
      </section>

      {/* Activation Time */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <Clock className="h-5 w-5 text-[#E8BE59]" />
          <span>{t(lang, 'बैच चालू होने का समय (Activation Time)', 'Batch Activation Time')}</span>
        </h2>
        <p className="text-sm leading-relaxed text-[#F4F1E8]">
          {t(
            lang,
            '₹49 का भुगतान करके Payment Screenshot भेजने के बाद 5 मिनट में एडमिन सत्यापन के बाद आपका बैच ON (सक्रिय) कर दिया जाएगा।',
            'After paying ₹49 and submitting the payment screenshot, your batch will be turned ON (activated) within 5 minutes upon admin verification.'
          )}
        </p>
        <p className="text-xs leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'सही अध्ययन सामग्री का उपयोग केवल अपनी व्यक्तिगत बोर्ड परीक्षा तैयारी के लिए करें। किसी भी प्रकार का फर्जी स्क्रीनशॉट भेजने पर खाता बंद किया जा सकता है।',
            'Study materials are for personal board exam preparation only. Submitting fake payment screenshots may result in account suspension.'
          )}
        </p>
      </section>

      {/* Support / WhatsApp */}
      <section className="space-y-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <MessageCircle className="h-5 w-5 text-emerald-400" />
          <span>{t(lang, 'सहायता और संपर्क', 'Support & Contact')}</span>
        </h2>
        <div className="space-y-1 text-sm text-[#F4F1E8]">
          <p>
            <strong>{t(lang, 'स्वामी (Owner):', 'Owner:')}</strong> Ritesh Verma (MR, RITESH BABU)
          </p>
          <p>
            <strong>{t(lang, 'Gmail:', 'Gmail:')}</strong>{' '}
            <a href={SUPPORT_MAILTO} className="font-bold text-[#F6DC8C] hover:underline break-all">
              {SUPPORT_EMAIL}
            </a>
          </p>
          <p className="text-xs text-[#959BB0]">{t(lang, SUPPORT_HOURS_HI, SUPPORT_HOURS_EN)}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a
            href={SUPPORT_MAILTO}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
          >
            <Mail className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'Mail Karo', 'Mail Now')}</span>
          </a>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-500"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'WhatsApp पर संपर्क करें', 'Chat on WhatsApp')}</span>
          </a>
        </div>
      </section>
    </div>
  );
}
