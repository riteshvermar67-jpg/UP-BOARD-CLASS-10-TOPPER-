import { ArrowLeft, Database, Lock, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import type { Language } from '../types.ts';
import { SUPPORT_HOURS_EN, SUPPORT_HOURS_HI } from '../data/syllabus.ts';
import { t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from './SupportContactGate.tsx';

interface Props {
  lang: Language;
  onBackHome: () => void;
  onOpenTerms?: () => void;
}

const WHATSAPP_NUMBER = '917458901336';

export function PrivacyPolicyView({ lang, onBackHome, onOpenTerms }: Props) {
  const whatsappHref = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    lang === 'en'
      ? 'Hello Ritesh Verma, I have a question about the Privacy Policy of MR, RITESH BABU KA TOPPER BATCH.'
      : 'नमस्ते रितेश वर्मा जी, मुझे MR, RITESH BABU KA TOPPER BATCH की प्राइवेसी पॉलिसी के बारे में पूछना है।'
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

        {onOpenTerms && (
          <button
            type="button"
            onClick={onOpenTerms}
            className="inline-flex min-h-[40px] items-center rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60"
          >
            {t(lang, 'नियम एवं शर्तें (Terms)', 'Terms & Conditions')}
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
          <ShieldCheck className="h-7 w-7 shrink-0 text-[#E8BE59]" />
          <span>{t(lang, 'गोपनीयता नीति (Privacy Policy)', 'Privacy Policy')}</span>
        </h1>
        <p className="mt-2 text-xs text-[#959BB0]">
          {t(lang, 'अंतिम अपडेट: 2026', 'Last updated: 2026')}
        </p>
      </section>

      {/* What Data We Collect */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <Database className="h-5 w-5 text-[#E8BE59]" />
          <span>{t(lang, 'हम क्या डेटा लेते हैं', 'What Data We Collect')}</span>
        </h2>
        <p className="text-sm leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'MR, RITESH BABU KA TOPPER BATCH ऐप में हम आपका नाम, मोबाइल नंबर और कक्षा सिर्फ आपके बैच के लिए लेते हैं:',
            'In the MR, RITESH BABU KA TOPPER BATCH app, we collect your name, mobile number, and class strictly for your study batch:'
          )}
        </p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-[#F4F1E8]">
          <li>
            <strong>{t(lang, 'नाम (Name):', 'Name:')}</strong>{' '}
            {t(lang, 'आपका छात्र खाता पहचानने और प्रगति सहेजने के लिए।', 'To identify your student account and save progress.')}
          </li>
          <li>
            <strong>{t(lang, 'मोबाइल नंबर (Number):', 'Mobile Number:')}</strong>{' '}
            {t(
              lang,
              'सिर्फ लॉगिन और बैच एक्सेस सुरक्षित रखने के लिए। यह किसी अन्य छात्र को कभी नहीं दिखाया जाता (दिखने पर भी आधा छिपाकर जैसे 95654XXXXX)।',
              'Only for login and securing your batch access. It is never shown to other students (masked as 95654XXXXX wherever displayed).'
            )}
          </li>
          <li>
            <strong>{t(lang, 'कक्षा (Class 10 / 12):', 'Class (10 / 12):')}</strong>{' '}
            {t(lang, 'आपको आपकी सही कक्षा के नोट्स, PYQ और टेस्ट दिखाने के लिए।', 'To show notes, PYQs, and tests for your selected class.')}
          </li>
          <li>
            <strong>{t(lang, 'भुगतान स्क्रीनशॉट (Payment Screenshot):', 'Payment Screenshot:')}</strong>{' '}
            {t(
              lang,
              '₹49 भुगतान की पुष्टि करके आपका बैच चालू (ON) करने के लिए। भुगतान स्क्रीनशॉट केवल Admin ही देख सकते हैं — कोई दूसरा छात्र इसे नहीं देख सकता।',
              'To verify your ₹49 payment and activate your batch. Payment screenshots can only be viewed by Admin — never by other students.'
            )}
          </li>
        </ul>
      </section>

      {/* How We Protect & Use Data */}
      <section className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <Lock className="h-5 w-5 text-[#E8BE59]" />
          <span>{t(lang, 'आपका डेटा सुरक्षित है', 'How We Use & Protect Your Data')}</span>
        </h2>
        <p className="text-sm leading-relaxed text-[#F4F1E8]">
          {t(
            lang,
            'हम आपका नाम, मोबाइल नंबर, कक्षा या भुगतान स्क्रीनशॉट किसी को भी बेचते नहीं हैं और किसी बाहरी व्यक्ति या कंपनी के साथ शेयर नहीं करते हैं। यह जानकारी सिर्फ आपके बैच के लिए और आपकी सहायता के लिए उपयोग की जाती है।',
            'We never sell, rent, or share your name, mobile number, class, or payment screenshot with any third party. It is used strictly for your batch and student support.'
          )}
        </p>
        <p className="text-xs leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'यह ऐप कभी भी आपका UPI PIN, बैंक पासवर्ड, OTP या कार्ड विवरण नहीं माँगता। छात्र के फोन में कोई भी Secret Key या Admin Password सुरक्षित नहीं रखा जाता, और Admin Panel बिना Admin लॉगिन के कभी नहीं खुलता।',
            'This app never asks for your UPI PIN, bank password, OTP, or card details. No secret keys or Admin passwords are stored on student devices, and the Admin Panel never opens without Admin login.'
          )}
        </p>
      </section>

      {/* Contact / WhatsApp Section */}
      <section className="space-y-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[#F6DC8C]">
          <MessageCircle className="h-5 w-5 text-emerald-400" />
          <span>{t(lang, 'संपर्क करें (WhatsApp Support)', 'Contact Us (WhatsApp)')}</span>
        </h2>
        <p className="text-sm leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'अगर आपको अपने डेटा या प्राइवेसी से जुड़ा कोई सवाल है, तो सीधे WhatsApp पर संपर्क करें:',
            'If you have any questions about your data or privacy, contact us directly on WhatsApp:'
          )}
        </p>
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
