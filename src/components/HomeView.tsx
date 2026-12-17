import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  ClipboardCheck,
  Crown,
  FileArchive,
  Megaphone,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  AnnouncementItem,
  Language,
  ProgressEntry,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import {
  ACADEMIC_SESSION,
  APP_BRAND,
  APP_BRAND_OWNER,
  APP_TAGLINE,
  OFFICIAL_SYLLABUS_2026_27,
  SUBJECTS,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
  SUPPORT_HOURS_SHORT_EN,
  SUPPORT_PHONE,
  SUPPORT_PHONE_TEL,
} from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import { SubjectArtwork } from './SubjectArtwork.tsx';
import heroBannerImg from '../assets/images/hero_topper_banner_1797070856442.jpg';

interface OverviewStats {
  totalChapters: number;
  totalMaterials: number;
  totalMcqs: number;
  totalBoardPapers: number;
  bySubject: { subject_id: string; chapter_count: number }[];
  mcqsBySubject: { subject_id: string; count: number }[];
}

interface Props {
  lang: Language;
  setLang: (lang: Language) => void;
  subjects?: SubjectMeta[];
  stats: OverviewStats | null;
  user: UserProfile | null;
  progress?: ProgressEntry[];
  onSelectSubject: (id: SubjectId) => void;
  onNavigate: (
    page:
      | 'library'
      | 'notes'
      | 'important_questions'
      | 'mcq_bank'
      | 'pyq'
      | 'papers'
      | 'tests'
      | 'doubt_solver'
      | 'search'
      | 'subscription'
      | 'contact'
      | 'dashboard'
      | 'admin'
      | 'auth'
  ) => void;
  onQuickSearch: (query: string) => void;
}

const HERO_IMAGE = heroBannerImg;

export function HomeView({
  lang,
  setLang,
  subjects = SUBJECTS,
  stats,
  user,
  progress = [],
  onSelectSubject,
  onNavigate,
  onQuickSearch,
}: Props) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements')
      .then((res) => {
        if (active) setAnnouncements(res.announcements || []);
      })
      .catch(() => {
        if (active) setAnnouncements([]);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.subscription_status]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim().length >= 2) {
      onQuickSearch(searchText.trim());
    } else {
      onNavigate('search');
    }
  };

  const chapterCountFor = (subjectId: SubjectId) =>
    stats?.bySubject.find((s) => s.subject_id === subjectId)?.chapter_count ??
    OFFICIAL_SYLLABUS_2026_27.filter((c) => c.subject_id === subjectId).length;

  const completedCountFor = (subjectId: SubjectId) =>
    progress.filter((p) => p.subject_id === subjectId && p.completed_notes === 1).length;

  const mcqCountFor = (subjectId: SubjectId) =>
    stats?.mcqsBySubject.find((s) => s.subject_id === subjectId)?.count ?? 0;

  return (
    <div className="space-y-12 pb-12">
      {/* Workspace Utility Strip: Session context + Language toggle + Quick Search */}
      <div className="flex flex-col gap-4 border-b border-[#1E3766]/70 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C7C4B8]">
          <span className="font-semibold text-[#E8BE59]">{t(lang, `आधिकारिक UPMSP सत्र ${ACADEMIC_SESSION}`, `Official UPMSP Session ${ACADEMIC_SESSION}`)}</span>
          <span aria-hidden="true">·</span>
          <span>{t(lang, `ब्रांड स्वामी: ${APP_BRAND_OWNER}`, `Brand Owner: ${APP_BRAND_OWNER}`)}</span>
          <span aria-hidden="true">·</span>
          <a
            href={SUPPORT_PHONE_TEL}
            className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#F6DC8C] hover:underline"
          >
            <Phone className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{SUPPORT_PHONE}</span>
            <span className="font-sans font-normal text-[#C7C4B8]">
              ({t(lang, SUPPORT_HOURS_HI, SUPPORT_HOURS_SHORT_EN)})
            </span>
          </a>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => onNavigate('contact')}
            className="font-semibold text-[#E8BE59] hover:underline"
          >
            {t(lang, 'संपर्क करें (Contact Us)', 'Contact Us')}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div
            className="inline-flex items-center rounded-lg border border-[#1E3766] bg-[#0B1830] p-1"
            role="group"
            aria-label={t(lang, 'भाषा चुनें', 'Select language')}
          >
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lang === 'hi'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:text-white'
              }`}
            >
              हिंदी
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'text-[#C7C4B8] hover:text-white'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      {/* Live Official Announcements Strip (Only shown when Admin publishes real announcements) */}
      {announcements.length > 0 && (
        <section className="rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-[#E8BE59]" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#E8BE59]">
                  {t(lang, 'आधिकारिक सूचना · UP BOARD CLASS 10 TOPPER', 'Official Announcement · UP BOARD CLASS 10 TOPPER')}
                </p>
                <h2 className="text-sm font-bold text-[#F4F1E8] sm:text-base">
                  {t(lang, announcements[0].title_hi, announcements[0].title_en || announcements[0].title_hi)}
                </h2>
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8]">
                  {t(lang, announcements[0].message_hi, announcements[0].message_en || announcements[0].message_hi)}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono-tabular text-[11px] text-[#959BB0]">
              {new Date(announcements[0].created_at).toLocaleDateString('hi-IN')}
            </span>
          </div>
        </section>
      )}

      {/* Hero Split Section (2-column balanced, single dominant visual anchor) */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-4">
            <p className="text-sm font-semibold text-[#E8BE59]">
              {t(
                lang,
                'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP) · कक्षा 10 बोर्ड परीक्षा',
                'Uttar Pradesh Board (UPMSP) · Class 10 High School Board Exam'
              )}
            </p>
            <h1 className="text-3xl font-bold leading-tight text-[#F4F1E8] sm:text-4xl lg:text-[46px] lg:leading-[1.16]">
              {t(
                lang,
                'UP बोर्ड कक्षा 10 टॉपर बनने की प्रमाणित एवं संपूर्ण तैयारी',
                'Verified & Complete Preparation for UP Board Class 10 Toppers'
              )}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'सत्र 2026-27 के आधिकारिक पाठ्यक्रम के अनुसार सभी 6 विषयों के अध्यायवार नोट्स, महत्वपूर्ण प्रश्नोत्तर, OMR बहुविकल्पीय अभ्यास, पिछले 10 वर्षों के बोर्ड प्रश्न-पत्र और पूर्ण मॉक टेस्ट — सब एक सुरक्षित मंच पर।',
                'Official 2026-27 syllabus chapters, structured notes, important Q&As, OMR MCQ practice, 10-year board paper archive, and full syllabus mock tests across all 6 subjects.'
              )}
            </p>
          </div>

          {/* Search bar across all subjects */}
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t(
                  lang,
                  'सभी विषयों में प्रश्न, अध्याय या नोट्स खोजें (जैसे: मित्रता, ओम का नियम, त्रिकोणमिति)...',
                  'Search questions, chapters, or notes across all subjects...'
                )}
                className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-semibold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'खोजें', 'Search')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Primary Action + Quiet secondary links */}
          <div className="flex flex-wrap items-center gap-5 pt-1">
            <button
              type="button"
              onClick={() => onSelectSubject('hindi')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#F4F1E8] px-6 py-2.5 text-sm font-semibold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4" />
              <span>{t(lang, 'निःशुल्क डेमो से अध्ययन शुरू करें', 'Start Free Demo Study')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('subscription')}
              className="inline-flex min-h-[46px] items-center gap-2 text-sm font-semibold text-[#E8BE59] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
            >
              <Crown className="h-4 w-4" />
              <span>
                {t(
                  lang,
                  `₹${SUBSCRIPTION_PRICE_INR} वार्षिक प्रीमियम (${SUBSCRIPTION_VALIDITY_DAYS} दिन)`,
                  `₹${SUBSCRIPTION_PRICE_INR} Annual Premium (${SUBSCRIPTION_VALIDITY_DAYS} Days)`
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Hero Visual */}
        <div className="relative overflow-hidden rounded-2xl border border-[#D9A93E]/25 bg-[#0B1830] lg:col-span-5">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE}
              alt={APP_BRAND}
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 w-full items-center justify-center bg-gradient-to-br from-[#14284C] to-[#071124] lg:h-full">
              <BookOpen className="h-14 w-14 text-[#D9A93E]/70" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#071124] via-[#071124]/45 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <BrandLogo variant="icon" size="md" />
              <div>
                <p className="text-[11px] font-semibold tracking-wider text-[#E8BE59]">
                  {APP_TAGLINE}
                </p>
                <p className="mt-0.5 font-display text-xl font-bold text-[#F4F1E8]">{APP_BRAND_OWNER}</p>
              </div>
            </div>
            <p className="mt-2.5 text-xs text-[#C7C4B8]">
              {t(
                lang,
                `सभी समस्याओं का समाधान · ${SUPPORT_HOURS_HI} · संपर्क: ${SUPPORT_PHONE}`,
                `All problems solved · ${SUPPORT_HOURS_EN} · Call: ${SUPPORT_PHONE}`
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={SUPPORT_PHONE_TEL}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830]/90 px-3.5 py-1.5 font-mono-tabular text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
              >
                <Phone className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, `कॉल सहायता: ${SUPPORT_PHONE}`, `Helpline (10 AM–6 PM): ${SUPPORT_PHONE}`)}</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830]/90 px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60 hover:bg-[#14284C]"
              >
                <span>{t(lang, 'संपर्क करें', 'Contact Us')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 4-Column Academic Overview Strip (Tabular Numerals) */}
      <section className="grid grid-cols-2 gap-4 border-y border-[#1E3766] py-6 lg:grid-cols-4">
        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">06</p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'आधिकारिक बोर्ड विषय', 'Official Board Subjects')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(lang, 'हिन्दी, अंग्रेजी, गणित, विज्ञान, सामाजिक, चित्रकला', 'Hindi, English, Maths, Science, Social, Drawing')}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            {stats ? stats.totalChapters : OFFICIAL_SYLLABUS_2026_27.length}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'आधिकारिक 2026-27 अध्याय', 'Official 2026-27 Chapters')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(lang, 'संशोधित NCERT व UPMSP संरचना', 'Rationalized NCERT & UPMSP units')}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">10 वर्ष</p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'बोर्ड प्रश्न-पत्र संग्रह', 'Board Papers Archive')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(
              lang,
              `${stats?.totalBoardPapers ?? 0} सत्यापित पेपर अपलोड`,
              `${stats?.totalBoardPapers ?? 0} verified papers uploaded`
            )}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            ₹{SUBSCRIPTION_PRICE_INR}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'संपूर्ण वर्ष प्रीमियम सदस्यता', 'Full Year Premium Access')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(lang, '365 दिन वैधता · सुरक्षित PhonePe UPI भुगतान', '365 days validity · PhonePe UPI')}
          </p>
        </div>
      </section>

      {/* 6 Subject Cards Grid */}
      <section id="subjects-section" className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
              {t(lang, 'कक्षा 10 के सभी 6 विषय', 'All 6 Class 10 Subjects')}
            </h2>
            <p className="mt-1 text-sm text-[#C7C4B8]">
              {t(
                lang,
                'किसी भी विषय को चुनें — पुस्तक, पाठ्यक्रम, विस्तृत नोट्स, प्रश्नोत्तर, MCQ और PDF लाइब्रेरी खोलने के लिए।',
                'Select any subject to open books, syllabus, detailed notes, Q&A, MCQs, and PDF library.'
              )}
            </p>
          </div>
          <p className="text-xs text-[#959BB0]">
            {t(lang, 'सत्र 2026-27 · UPMSP पैटर्न', 'Session 2026-27 · UPMSP Pattern')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject, index) => {
            const chCount = chapterCountFor(subject.id);
            const doneCount = Math.min(chCount, completedCountFor(subject.id));
            const remainingCount = Math.max(0, chCount - doneCount);
            const pct = chCount > 0 ? Math.round((doneCount / chCount) * 100) : 0;
            const qCount = mcqCountFor(subject.id);
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => onSelectSubject(subject.id)}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D9A93E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A93E]"
              >
                <SubjectArtwork subject={subject} className="h-40 w-full" />

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                      <span className="font-mono-tabular text-[#E8BE59]">0{index + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {t(lang, `कोड ${subject.code}`, `Code ${subject.code}`)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        {subject.theory_marks}+{subject.internal_marks} {t(lang, 'अंक', 'Marks')}
                      </span>
                    </div>

                    <h3 className="mt-2 text-xl font-bold text-[#F4F1E8] transition-colors group-hover:text-[#F6DC8C]">
                      {lang === 'hi' ? `${subject.name_hi} (${subject.name_en})` : `${subject.name_en} (${subject.name_hi})`}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
                      {t(lang, subject.tagline_hi, subject.tagline_en)}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-[#1E3766]/80 pt-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tabular">
                      <span className="font-semibold text-[#F4F1E8]">
                        {t(lang, `कुल ${chCount} अध्याय`, `${chCount} Chapters`)}
                      </span>
                      <span className="text-[#959BB0]">
                        {t(
                          lang,
                          `पूर्ण ${doneCount} · शेष ${remainingCount}`,
                          `Done ${doneCount} · Left ${remainingCount}`
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#14284C]">
                      <div
                        className="h-full rounded-full bg-[#D9A93E] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="font-mono-tabular text-[#959BB0]">
                        {qCount} MCQ · {pct}% {t(lang, 'पूर्ण', 'Done')}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#E8BE59]">
                        <span>{t(lang, 'अध्याय खोलें', 'Open Chapters')}</span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Complete Class 10 6-Subject Digital Book Library Banner */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/55 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
            <BookOpen className="h-4 w-4" />
            <span>{t(lang, 'संपूर्ण कक्षा 10 डिजिटल लाइब्रेरी · सभी 6 विषय · 121 अध्याय', 'Complete Class 10 Digital Library · All 6 Subjects · 121 Chapters')}</span>
          </p>
          <h2 className="text-lg font-bold text-[#F4F1E8] sm:text-xl">
            {t(
              lang,
              'यूपी बोर्ड कक्षा 10 संपूर्ण पुस्तक लाइब्रेरी (ऑनलाइन पढ़ें एवं PDF डाउनलोड)',
              'UP Board Class 10 Complete Book Library (Read Online & Download PDF)'
            )}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'हिन्दी, अंग्रेजी, गणित, विज्ञान, सामाजिक विज्ञान और कला एवं चित्रकला — प्रत्येक विषय की संपूर्ण पुस्तक, अध्यायवार बुक PDF, नोट्स और प्रश्नोत्तर एक स्थान पर।',
              'Hindi, English, Mathematics, Science, Social Science, and Art & Drawing — complete textbooks, chapter book PDFs, notes, and Q&A in one organized library.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] sm:text-sm"
        >
          <BookOpen className="h-4 w-4" />
          <span>{t(lang, 'पुस्तक लाइब्रेरी खोलें', 'Open Book Library')}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Dedicated Study System Sections: Notes, Important Questions, MCQ Bank, PYQ (2020-2026) */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
              {t(lang, 'संपूर्ण अध्यायवार अध्ययन प्रणाली (4 विशेष अनुभाग)', 'Complete Chapter-Wise Study Hub (4 Dedicated Sections)')}
            </h2>
            <p className="mt-1 text-xs text-[#C7C4B8] sm:text-sm">
              {t(
                lang,
                'सभी 6 विषयों और 121 अध्यायों के नोट्स, 2M/3M/5M महत्वपूर्ण प्रश्न, MCQ अभ्यास एवं सत्यापित PYQ (2020–2026)।',
                'Separate sections for Chapter Notes, Important Questions (2M/3M/5M), MCQ Practice, and Verified PYQ (2020–2026) across all 121 chapters.'
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, 'सरल हिन्दी + अंग्रेजी · सभी 121 अध्याय · बुकमार्क सहित', 'Simple Hindi + English · All 121 Chapters · Bookmarks')}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'NOTES & STUDY MATERIAL (अध्याय नोट्स)', 'NOTES & STUDY MATERIAL')}
              </h3>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'अध्याय परिचय, महत्वपूर्ण परिभाषाएँ, 2/3/5 अंक प्रश्नोत्तर, MCQ, अध्याय सारांश, खोज और बुकमार्क।',
                  'Chapter notes, important definitions, 2/3/5 mark Q&As, MCQs, chapter summary, search, and saved bookmarks.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <span>{t(lang, 'Notes अनुभाग खोलें', 'Open Notes Section')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, '2 अंक लघु · 3 अंक मध्यम · 5 अंक दीर्घ · बोर्ड प्रश्न', '2M Short · 3M Medium · 5M Long · Board Questions')}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'IMPORTANT QUESTIONS (महत्वपूर्ण प्रश्न)', 'IMPORTANT QUESTIONS BANK')}
              </h3>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'सभी 6 विषयों के प्रत्येक अध्याय के अंकवार महत्वपूर्ण प्रश्नोत्तर एवं अध्याय खोज।',
                  'Mark-wise important board examination questions and answers for every chapter across all 6 subjects.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('important_questions')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <span>{t(lang, 'महत्वपूर्ण प्रश्न खोलें', 'Open Important Questions')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, '20 अंक OMR पैटर्न · 4 विकल्प व तुरंत व्याख्या', '20-Mark OMR Pattern · 4 Options & Explanations')}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'MCQ PRACTICE SECTION (बहुविकल्पीय बैंक)', 'MCQ PRACTICE SECTION')}
              </h3>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'प्रत्येक अध्याय से बहुविकल्पीय प्रश्न, लाइव स्कोर जाँच और समयबद्ध अध्याय टेस्ट।',
                  'Chapter-wise multiple choice questions with instant answer check, explanations, and timed chapter tests.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('mcq_bank')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <span>{t(lang, 'MCQ अनुभाग खोलें', 'Open MCQ Section')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, '2020–2026 एवं 2016–2026 · केवल सत्यापित प्रश्न', '2020–2026 & 2016–2026 · Verified Questions Only')}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'PREVIOUS YEAR QUESTIONS (PYQ अनुभाग)', 'PREVIOUS YEAR QUESTIONS (PYQ)')}
              </h3>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'सभी 6 विषयों के वर्षवार व अध्यायवार सत्यापित PYQ प्रश्न, बुकमार्क, समाधान और PYQ टेस्ट।',
                  'Year-wise and chapter-wise verified PYQs across all 6 subjects with solutions, bookmarks, and practice tests.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <span>{t(lang, 'PYQ अनुभाग खोलें', 'Open PYQ Section')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* AI Doubt Solver Highlight Banner */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/50 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
            <Bot className="h-4 w-4" />
            <span>{t(lang, 'नया स्मार्ट फ़ीचर · 24×7 AI शिक्षक', 'New Smart Feature · 24×7 AI Tutor')}</span>
          </p>
          <h2 className="text-lg font-bold text-[#F4F1E8] sm:text-xl">
            {t(
              lang,
              'AI डाउट सॉल्वर — गणित Step-by-Step हल व विज्ञान सरल हिन्दी में',
              'AI Doubt Solver — Step-by-Step Maths & Simple Science Explanations'
            )}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'सभी 6 विषयों के प्रश्न लिखें या प्रश्न की फ़ोटो अपलोड करें। हिंदी व English दोनों में उत्तर और फॉलो-अप प्रश्न पूछने की सुविधा।',
              'Type questions or upload question photos across all 6 Class 10 subjects. Supports Hindi & English answers and follow-up doubts.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('doubt_solver')}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] sm:text-sm"
        >
          <Bot className="h-4 w-4" />
          <span>{t(lang, 'AI डाउट सॉल्वर खोलें', 'Open AI Doubt Solver')}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Core Platform Capabilities Section (Clean Action Grid) */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('papers')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <FileArchive className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'पिछले 10 वर्षों के बोर्ड पेपर', 'Previous 10 Years Papers')}
            </h3>
            <p className="mt-1.5 text-sm text-[#C7C4B8]">
              {t(
                lang,
                '2016 से 2025 तक वर्षवार एवं विषयवार सत्यापित बोर्ड प्रश्न-पत्र व हल।',
                'Year-wise (2016–2025) verified board exam papers and solutions.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'पेपर आर्काइव देखें', 'Browse Archive')} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('tests')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <ClipboardCheck className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'प्रैक्टिस एवं फुल मॉक टेस्ट', 'Practice & Full Mock Tests')}
            </h3>
            <p className="mt-1.5 text-sm text-[#C7C4B8]">
              {t(
                lang,
                'अध्यायवार अभ्यास टेस्ट तथा 20-प्रश्न OMR पैटर्न पर आधारित मॉक परीक्षा।',
                'Chapter-wise practice tests and full-syllabus OMR mock examinations.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'टेस्ट प्रारंभ करें', 'Start Test')} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(user ? 'dashboard' : 'auth')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <BookOpen className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'छात्र डैशबोर्ड व प्रगति', 'Student Dashboard & Progress')}
            </h3>
            <p className="mt-1.5 text-sm text-[#C7C4B8]">
              {t(
                lang,
                'पूर्ण किए गए अध्यायों, टेस्ट अंकों और विषयवार तैयारी प्रतिशत को ट्रैक करें।',
                'Track completed chapters, test history, and subject-wise exam readiness.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, user ? 'मेरा डैशबोर्ड खोलें' : 'छात्र लॉगिन / साइनअप', user ? 'Open Dashboard' : 'Student Login / Signup')}{' '}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('admin')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <ShieldCheck className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold text-[#F4F1E8]">
              {t(lang, 'एडमिन कंटेंट पोर्टल', 'Admin Content Portal')}
            </h3>
            <p className="mt-1.5 text-sm text-[#C7C4B8]">
              {t(
                lang,
                'MR. RITESH BABU द्वारा पुस्तकें, नोट्स, प्रश्नोत्तर, MCQ व PDF अपलोड एवं प्रबंधन।',
                'Upload & manage verified books, notes, Q&As, MCQs, and PDFs.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'एडमिन पैनल खोलें', 'Open Admin Panel')} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>
      </section>
    </div>
  );
}
