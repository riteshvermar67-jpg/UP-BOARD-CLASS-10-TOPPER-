import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Download,
  FileArchive,
  FileText,
  Lock,
  Mail,
  Megaphone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { AnnouncementItem, Language, UserProfile } from '../types.ts';
import type {
  Class12OverviewResponse,
  Class12ProgressItem,
  Class12SubjectId,
  Class12SubjectMeta,
} from '../data/class12/types.ts';
import {
  ACADEMIC_SESSION,
  APP_BRAND,
  APP_BRAND_OWNER,
  APP_TAGLINE,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUPPORT_HOURS_EN,
  SUPPORT_HOURS_HI,
  SUPPORT_HOURS_SHORT_EN,
} from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { BrandLogo } from './BrandLogo.tsx';
import {
  SUPPORT_EMAIL,
  SUPPORT_MAILTO,
  SupportCallButton,
} from './SupportContactGate.tsx';
import { ReferralOfferCard } from './ReferralOfferCard.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { Class12QuickBox } from './Class12QuickBox.tsx';
import { Class12SubjectCover } from './SubjectArtwork.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import heroBannerImg from '../assets/images/hero_topper_banner_1797070856442.jpg';

export type Class12HomeTarget =
  | 'subjects'
  | 'library'
  | 'notes'
  | 'important_questions'
  | 'mcq_bank'
  | 'pyq'
  | 'papers'
  | 'tests'
  | 'doubt_solver'
  | 'search'
  | 'dashboard'
  | 'admin'
  | 'contact';

interface Props {
  lang: Language;
  subjects: Class12SubjectMeta[];
  overview: Class12OverviewResponse | null;
  user: UserProfile | null;
  progress: Class12ProgressItem[];
  hasPremium12: boolean;
  onSelectSubject: (subject: Class12SubjectMeta) => void;
  onNavigate: (page: Class12HomeTarget) => void;
  onOpenPremium: () => void;
  onQuickSearch: (query: string) => void;
}

function Class12SubjectArtwork({ subject }: { subject: Class12SubjectMeta }) {
  return <Class12SubjectCover subject={subject} className="h-40 w-full" />;
}

export function Class12HomeView({
  lang,
  subjects,
  overview,
  user,
  progress,
  hasPremium12,
  onSelectSubject,
  onNavigate,
  onOpenPremium,
  onQuickSearch,
}: Props) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [quickItems, setQuickItems] = useState<any[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [quickPdfModal, setQuickPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    title: string;
  } | null>(null);
  const {
    isInstallable,
    isInstalled,
    isStandalone,
    isIOS,
    isInAppBrowser,
    promptInstall,
    openInstalledApp,
  } = usePWAInstall();

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<{ announcements: AnnouncementItem[] }>(
        `/api/class12/announcements?t=${Date.now()}`,
        { cache: 'no-store' }
      ).catch(() => ({ announcements: [] })),
      apiRequest<{ items: any[] }>(
        `/api/class12/quick-items?t=${Date.now()}`,
        { cache: 'no-store' }
      ).catch(() => ({ items: [] })),
    ]).then(([annRes, qiRes]) => {
      if (!active) return;
      setAnnouncements(Array.isArray(annRes?.announcements) ? annRes.announcements : []);
      setQuickItems(Array.isArray(qiRes?.items) ? qiRes.items : []);
    });
    return () => {
      active = false;
    };
  }, [user?.id, user?.subscription_status_12, hasPremium12, refreshTick]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim().length >= 2) {
      onQuickSearch(searchText.trim());
    } else {
      onNavigate('search');
    }
  };

  const handleDownloadButtonClick = async () => {
    await promptInstall();
  };

  const totalChaptersCount = overview?.stats.totalChapters ?? 0;
  const totalChaptersLabel = t(lang, `${totalChaptersCount} अध्याय`, `${totalChaptersCount} Chapters`);
  const totalPapersCount = overview?.stats.totalPapers ?? 0;
  const totalMcqsCount = overview?.stats.totalMcqs ?? 0;
  const totalQaCount = overview?.stats.totalQa ?? 0;
  const totalNotesCount = overview?.stats.totalNotes ?? 0;

  const statFor = (id: Class12SubjectId) =>
    overview?.stats.bySubject.find((s) => s.subject_id === id);

  const completedCountFor = (id: Class12SubjectId) =>
    progress.filter((p) => p.subject_id === id && (p.completed_notes === 1 || p.completed_book === 1)).length;

  const canShowInstallBtn = !isInAppBrowser && !isInstalled && (isInstallable || isIOS);

  return (
    <div className="space-y-12 pb-12">
      {/* Top Green App Install Button (Shown ONLY when install is available; never false Already Installed in Instagram) */}
      {isInstalled && !isInAppBrowser && !isStandalone ? (
        <div>
          <div className="flex min-h-[52px] w-full flex-wrap items-center justify-center gap-3 rounded-2xl border border-emerald-500/50 bg-emerald-950/40 px-5 py-3 text-center text-sm font-extrabold text-emerald-300 sm:text-base">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <span>App Install Hai</span>
            </span>
            <button
              type="button"
              onClick={openInstalledApp}
              className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-emerald-600 px-4 py-1.5 text-sm font-extrabold text-white shadow transition-colors hover:bg-emerald-500"
            >
              App Kholo
            </button>
          </div>
        </div>
      ) : canShowInstallBtn ? (
        <div>
          <button
            type="button"
            onClick={() => void handleDownloadButtonClick()}
            className="relative z-10 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-extrabold tracking-wide text-white shadow-lg transition-colors hover:bg-emerald-500 active:scale-[0.99] sm:text-base"
          >
            <Download className="h-5 w-5 shrink-0" />
            <span>App Install Karo</span>
          </button>
        </div>
      ) : null}

      {/* Workspace Utility Strip */}
      <div className="flex flex-col gap-4 border-b border-[#1E3766]/70 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-[#C7C4B8]">
          <span className="font-semibold text-[#E8BE59]">
            {t(
              lang,
              `UPMSP सत्र ${ACADEMIC_SESSION} · कक्षा 12`,
              `UPMSP Session ${ACADEMIC_SESSION} · Class 12th`
            )}
          </span>
          <span aria-hidden="true">·</span>
          <a
            href={SUPPORT_MAILTO}
            className="inline-flex items-center gap-1 font-semibold text-[#F6DC8C] hover:underline"
          >
            <Mail className="h-3.5 w-3.5 text-[#E8BE59]" />
            <span>{SUPPORT_EMAIL}</span>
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
      </div>

      {/* Live Official Announcements Strip (if Admin posted announcements) */}
      {announcements.length > 0 && (
        <section className="rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-[#E8BE59]" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#E8BE59]">
                  {t(lang, 'आधिकारिक सूचना · UP BOARD CLASS 10 & 12 TOPPER', 'Official Announcement · UP BOARD CLASS 10 & 12 TOPPER')}
                </p>
                <h2 className="text-sm font-bold leading-snug text-[#F4F1E8] sm:text-base">
                  {t(lang, announcements[0].title_hi, announcements[0].title_en || announcements[0].title_hi)}
                </h2>
                <p className="whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8]">
                  {t(lang, announcements[0].message_hi, announcements[0].message_en || announcements[0].message_hi)}
                </p>
              </div>
            </div>
            <span className="shrink-0 font-mono-tabular text-[11px] text-[#959BB0]">
              {new Date(announcements[0].created_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
            </span>
          </div>
        </section>
      )}

      {/* Admin-Only Quick Add / Delete Box (Class 12th Isolated) */}
      {user?.role === 'admin' && (
        <Class12QuickBox
          isAdmin={user?.role === 'admin'}
          lang={lang}
          subjects={subjects}
          onDataChanged={() => setRefreshTick((n) => n + 1)}
        />
      )}

      {/* Custom Class 12th Front Page Cards */}
      {quickItems.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {quickItems.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830]"
            >
              {item.image_url && (
                <div className="bg-[#071124] p-2">
                  <img
                    src={item.image_url}
                    alt={item.title}
                    loading="lazy"
                    className="h-44 w-full rounded-xl object-contain"
                  />
                </div>
              )}
              {!item.image_url && item.pdf_url && (
                <div className="flex items-center gap-3 border-b border-[#1E3766] bg-[#071124] px-4 py-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#D9A93E]/15 text-[#F6DC8C]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#E8BE59]">PDF Document</p>
                    <p className="truncate text-xs font-semibold text-[#F4F1E8]">
                      {item.pdf_name || `${item.title}.pdf`}
                    </p>
                  </div>
                </div>
              )}
              <div className="flex flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex rounded-md bg-[#D9A93E]/20 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                      {item.section_label}
                    </span>
                    {item.locked && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#D9A93E]/50 bg-[#D9A93E]/15 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                        <Lock className="h-3 w-3" />
                        <span>₹49 Premium</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#F4F1E8]">{item.title}</h3>
                  {item.description && (
                    <p className={`whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8] ${item.locked ? 'line-clamp-2' : ''}`}>
                      {item.description}
                    </p>
                  )}
                </div>
                {(() => {
                  const btnLabel = String(item.button_label || '').trim() || 'PDF Kholo';
                  if (item.locked) {
                    return (
                      <button
                        type="button"
                        onClick={onOpenPremium}
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                      >
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>{`${btnLabel} · ₹49 Premium`}</span>
                      </button>
                    );
                  }
                  if (item.pdf_url) {
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setQuickPdfModal({
                            filename: '',
                            externalUrl: item.pdf_url,
                            title: item.title || item.pdf_name || 'PDF Document',
                          })
                        }
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-extrabold text-white shadow hover:bg-blue-500"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>{btnLabel}</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </button>
                    );
                  }
                  if (item.target_url) {
                    return (
                      <a
                        href={item.target_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>{btnLabel}</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </a>
                    );
                  }
                  return (
                    <button
                      type="button"
                      onClick={() =>
                        setQuickPdfModal({
                          filename: '',
                          externalUrl: null,
                          title: item.title || 'PDF Document',
                        })
                      }
                      className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span>{btnLabel}</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  );
                })()}
              </div>
            </article>
          ))}
        </section>
      )}
      {quickPdfModal && (
        <PdfViewerModal
          filename={quickPdfModal.filename}
          externalUrl={quickPdfModal.externalUrl}
          title={quickPdfModal.title}
          lang={lang}
          onClose={() => setQuickPdfModal(null)}
        />
      )}

      {/* Quick 4-Button Shortcut Row (Top of Home — identical to Class 10th) */}
      <section
        aria-label={t(lang, 'तुरंत पढ़ाई शुरू करें', 'Quick study shortcuts')}
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
      >
        {[
          { id: 'notes' as const, hi: 'नोट्स', en: 'Notes', icon: BookOpen },
          { id: 'mcq_bank' as const, hi: 'MCQ अभ्यास', en: 'MCQ', icon: ClipboardCheck },
          { id: 'pyq' as const, hi: '5 वर्ष PYQ', en: 'PYQ', icon: FileArchive },
          { id: 'tests' as const, hi: 'मॉक टेस्ट', en: 'Mock Test', icon: ClipboardCheck },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-3 py-2.5 text-sm font-bold text-[#F6DC8C] transition-colors hover:bg-[#14284C]"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#E8BE59]" />
              <span className="truncate">{t(lang, item.hi, item.en)}</span>
            </button>
          );
        })}
      </section>

      {/* Hero Split Section (Exact Class 10th layout with Class 12th content) */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-4">
            <p className="text-sm font-semibold leading-snug text-[#E8BE59]">
              {t(
                lang,
                'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP) · कक्षा 12 इंटरमीडिएट बोर्ड परीक्षा',
                'Uttar Pradesh Board (UPMSP) · Class 12 Intermediate Board Exam'
              )}
            </p>
            <h1 className="text-3xl font-bold leading-tight text-[#F4F1E8] sm:text-4xl lg:text-[46px] lg:leading-[1.16]">
              {t(
                lang,
                'UP बोर्ड कक्षा 12 टॉपर बनने की प्रमाणित एवं संपूर्ण तैयारी',
                'Verified & Complete Preparation for UP Board Class 12 Toppers'
              )}
            </h1>
            <p className="max-w-2xl text-base leading-7 text-[#C7C4B8]">
              {t(
                lang,
                `सत्र ${ACADEMIC_SESSION} के आधिकारिक पाठ्यक्रम के अनुसार सभी 6 विषयों (Hindi, English, Physics, Chemistry, Maths, Biology) के ${totalChaptersCount} अध्याय नोट्स, ${totalQaCount} महत्वपूर्ण प्रश्नोत्तर, ${totalMcqsCount} MCQ अभ्यास, पिछले 5 वर्षों (2022–2026) के ${totalPapersCount} बोर्ड प्रश्न-पत्र और पूर्ण मॉक टेस्ट — सब एक सुरक्षित मंच पर।`,
                `Official ${ACADEMIC_SESSION} syllabus across all 6 subjects (Hindi, English, Physics, Chemistry, Maths, Biology) with ${totalChaptersCount} chapter notes, ${totalQaCount} important Q&As, ${totalMcqsCount} MCQ practice questions, ${totalPapersCount} board papers (2022–2026), and full mock tests.`
              )}
            </p>
          </div>

          {/* Search bar across all Class 12 subjects */}
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t(
                  lang,
                  'कक्षा 12 में प्रश्न, अध्याय या नोट्स खोजें (जैसे: Gauss, Solution, Matrix, DNA)...',
                  'Search Class 12 chapters, formulas, notes, or PYQs...'
                )}
                className="min-h-[48px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-semibold text-[#071124] transition-colors hover:bg-[#E8BE59]"
            >
              <span>{t(lang, 'खोजें', 'Search')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Primary Action + Quiet secondary links */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => onSelectSubject(subjects[0])}
              className="inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#F4F1E8] px-6 py-2.5 text-sm font-semibold text-[#071124] transition-colors hover:bg-[#E8BE59]"
            >
              <BookOpen className="h-4 w-4" />
              <span>{t(lang, 'पहला अध्याय निःशुल्क पढ़ें', 'Read Chapter 1 FREE')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-5 py-2.5 text-sm font-semibold text-[#F6DC8C] transition-colors hover:bg-[#14284C]"
            >
              <FileArchive className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'PYQ पेपर्स', 'PYQ Papers')}</span>
            </button>
            <button
              type="button"
              onClick={hasPremium12 ? () => onNavigate('dashboard') : onOpenPremium}
              className="inline-flex min-h-[46px] shrink-0 items-center gap-2 whitespace-nowrap text-sm font-semibold text-[#E8BE59] underline-offset-4 hover:underline"
            >
              <Crown className="h-4 w-4" />
              <span>
                {hasPremium12
                  ? t(lang, 'Class 12th प्रीमियम सक्रिय ✅', 'Class 12th Premium Active ✅')
                  : t(
                      lang,
                      `₹${SUBSCRIPTION_PRICE_INR} वार्षिक प्रीमियम (${SUBSCRIPTION_VALIDITY_DAYS} दिन)`,
                      `₹${SUBSCRIPTION_PRICE_INR} Annual Premium (${SUBSCRIPTION_VALIDITY_DAYS} Days)`
                    )}
              </span>
            </button>
          </div>
        </div>

        {/* Hero Visual (identical to Class 10th) */}
        <div className="relative overflow-hidden rounded-2xl border border-[#D9A93E]/25 bg-[#0B1830] lg:col-span-5">
          {!heroImgFailed ? (
            <img
              src={heroBannerImg}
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
                <p className="mt-0.5 font-display text-xl font-bold text-white">{APP_BRAND_OWNER}</p>
              </div>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-200">
              {t(
                lang,
                `सभी समस्याओं का समाधान · ${SUPPORT_HOURS_HI} · संपर्क: ${SUPPORT_EMAIL}`,
                `All problems solved · ${SUPPORT_HOURS_EN} · Mail: ${SUPPORT_EMAIL}`
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <SupportCallButton size="sm" lang={lang} />
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830]/90 px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]/60 hover:bg-[#14284C]"
              >
                <span>{t(lang, 'संपर्क करें', 'Contact Us')}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* REFER KARO - 50 RUPAYE JEETO! Yellow Box (exact Class 10th component!) */}
      <ReferralOfferCard user={user} lang={lang} classLevel="12" />

      {/* Full-Width 4-Column Academic Overview Strip */}
      <section className="grid grid-cols-2 gap-4 border-y border-[#1E3766] py-6 lg:grid-cols-4">
        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">06</p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'आधिकारिक बोर्ड विषय', 'Official Board Subjects')}
          </p>
          <p className="text-xs leading-relaxed text-[#959BB0]">
            {t(lang, 'हिन्दी, अंग्रेजी, भौतिक, रसायन, गणित, जीव विज्ञान', 'Hindi, English, Physics, Chemistry, Maths, Biology')}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            {totalChaptersLabel}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, `आधिकारिक ${ACADEMIC_SESSION} अध्याय`, `Official ${ACADEMIC_SESSION} Chapters`)}
          </p>
          <p className="text-xs leading-relaxed text-[#959BB0]">
            {t(lang, 'संशोधित NCERT व UPMSP कक्षा 12 संरचना', 'Rationalized NCERT & UPMSP Class 12 units')}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            {t(lang, '5 वर्ष', '5 Years')}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'बोर्ड प्रश्न-पत्र संग्रह', 'Board Papers Archive')}
          </p>
          <p className="text-xs leading-relaxed text-[#959BB0]">
            {t(
              lang,
              `${totalPapersCount} सत्यापित पेपर (2022–2026)`,
              `${totalPapersCount} verified papers (2022–2026)`
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={hasPremium12 ? () => onNavigate('dashboard') : onOpenPremium}
          className="space-y-1 rounded-xl px-2 text-left transition-colors hover:bg-[#0B1830]/70"
        >
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            ₹{SUBSCRIPTION_PRICE_INR}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'संपूर्ण वर्ष प्रीमियम सदस्यता', 'Full Year Premium Access')}
          </p>
          <p className="text-xs leading-relaxed text-[#959BB0]">
            {t(lang, '365 दिन वैधता · सुरक्षित PhonePe UPI भुगतान', '365 days validity · PhonePe UPI')}
          </p>
        </button>
      </section>

      {/* 6 Class 12 Subject Cards Grid (identical style to Class 10th!) */}
      <section id="class12-subjects-section" className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold leading-snug text-[#F4F1E8] sm:text-3xl">
              {t(lang, 'कक्षा 12 के सभी 6 विषय', 'All 6 Class 12 Subjects')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'किसी भी विषय को चुनें — पुस्तक, पाठ्यक्रम, विस्तृत नोट्स, प्रश्नोत्तर, MCQ और PDF लाइब्रेरी खोलने के लिए। हर विषय में सिर्फ अध्याय 1 FREE है।',
                'Select any subject to open books, syllabus, detailed notes, Q&A, MCQs, and PDF library. Only Chapter 1 is FREE in every subject.'
              )}
            </p>
          </div>
          <span className="inline-flex shrink-0 self-start rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white sm:self-auto">
            {hasPremium12
              ? t(lang, 'सभी 6 विषय अनलॉक ✅', 'All 6 Unlocked ✅')
              : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject, index) => {
            const stat = statFor(subject.id);
            const fallbackChCount: Record<Class12SubjectId, number> = {
              hindi: 12,
              english: 12,
              physics: 14,
              chemistry: 10,
              maths: 13,
              biology: 13,
            };
            const chCount = stat?.chapter_count ?? fallbackChCount[subject.id] ?? 12;
            const doneCount = Math.min(chCount, completedCountFor(subject.id));
            const remainingCount = Math.max(0, chCount - doneCount);
            const pct = chCount > 0 ? Math.round((doneCount / chCount) * 100) : 0;
            const qCount = stat?.mcq_count ?? 20;
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => onSelectSubject(subject)}
                className="group flex flex-col overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D9A93E]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9A93E]"
              >
                <Class12SubjectArtwork subject={subject} />

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
                      <div className="flex flex-wrap items-center gap-2">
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
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                        {hasPremium12 ? 'UNLOCKED' : 'Ch 1 FREE'}
                      </span>
                    </div>

                    <h3 className="mt-2 text-xl font-bold leading-snug text-[#F4F1E8] transition-colors group-hover:text-[#F6DC8C]">
                      {lang === 'hi' ? `${subject.name_hi} (${subject.name_en})` : subject.name_en}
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
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono-tabular text-[#959BB0]">
                        {qCount} MCQ · {pct}% {t(lang, 'पूर्ण', 'Done')}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold text-[#E8BE59]">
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

      {/* Sampurn Kaksha 12 Digital Library Banner */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex flex-wrap items-center gap-1.5 text-xs font-bold leading-snug text-[#E8BE59]">
            <BookOpen className="h-4 w-4 shrink-0" />
            <span>
              {t(
                lang,
                `संपूर्ण कक्षा 12 डिजिटल लाइब्रेरी · सभी 6 विषय · ${totalChaptersLabel}`,
                `Complete Class 12 Digital Library · All 6 Subjects · ${totalChaptersLabel}`
              )}
            </span>
          </p>
          <h2 className="text-lg font-bold leading-snug text-[#F4F1E8] sm:text-xl">
            {t(
              lang,
              'यूपी बोर्ड कक्षा 12 संपूर्ण पुस्तक लाइब्रेरी (ऑनलाइन पढ़ें)',
              'UP Board Class 12 Complete Book Library (Read Online)'
            )}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'हिन्दी, अंग्रेजी, भौतिक विज्ञान, रसायन विज्ञान, गणित और जीव विज्ञान — प्रत्येक विषय की संपूर्ण पुस्तक, अध्यायवार बुक PDF, नोट्स और प्रश्नोत्तर एक स्थान पर।',
              'Hindi, English, Physics, Chemistry, Maths, and Biology — complete textbooks, chapter book PDFs, notes, and Q&A in one organized library.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] sm:text-sm"
        >
          <BookOpen className="h-4 w-4" />
          <span>{t(lang, 'पुस्तक लाइब्रेरी खोलें', 'Open Book Library')}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Dedicated Class 12 Study System Sections (4 Special Sections) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold leading-snug text-[#F4F1E8] sm:text-2xl">
            {t(
              lang,
              'संपूर्ण अध्यायवार अध्ययन प्रणाली (4 विशेष अनुभाग)',
              'Complete Chapter-Wise Study Hub (4 Dedicated Sections)'
            )}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              `कक्षा 12 के सभी 6 विषयों और ${totalChaptersCount} अध्यायों के नोट्स, ${totalQaCount} महत्वपूर्ण प्रश्नोत्तर, ${totalMcqsCount} MCQ अभ्यास एवं सत्यापित PYQ (2022–2026)।`,
              `Separate Class 12 sections for Chapter Notes, Important Questions (${totalQaCount}), MCQ Practice (${totalMcqsCount}), and Verified PYQ (2022–2026).`
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold leading-snug text-[#E8BE59]">
                {t(
                  lang,
                  `सरल हिन्दी + अंग्रेजी · सभी ${totalNotesCount} अध्याय नोट्स`,
                  `Simple Hindi + English · All ${totalNotesCount} Chapter Notes`
                )}
              </p>
              <h3 className="text-xl font-bold leading-snug text-[#F4F1E8]">
                {t(lang, 'अध्याय नोट्स एवं अध्ययन सामग्री', 'NOTES & STUDY MATERIAL')}
              </h3>
              <p className="text-sm leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'कक्षा 12 के सभी 6 विषयों के अध्याय परिचय, सूत्र, महत्वपूर्ण परिभाषाएँ एवं सारांश।',
                  'Class 12 chapter notes, key formulas, definitions, and summaries across all 6 subjects.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('notes')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
              >
                <span>{t(lang, 'Notes अनुभाग खोलें', 'Open Notes Section')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold leading-snug text-[#E8BE59]">
                {t(
                  lang,
                  `लघु · मध्यम · दीर्घ बोर्ड प्रश्न · ${totalQaCount} Q&A`,
                  `Short · Medium · Long Board Questions · ${totalQaCount} Q&A`
                )}
              </p>
              <h3 className="text-xl font-bold leading-snug text-[#F4F1E8]">
                {t(lang, 'महत्वपूर्ण प्रश्न बैंक', 'IMPORTANT QUESTIONS BANK')}
              </h3>
              <p className="text-sm leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'कक्षा 12 के सभी 6 विषयों के प्रत्येक अध्याय के अंकवार महत्वपूर्ण प्रश्नोत्तर एवं उत्तर।',
                  'Mark-wise important Class 12 board examination questions and answers for every chapter.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('important_questions')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
              >
                <span>{t(lang, 'महत्वपूर्ण प्रश्न खोलें', 'Open Important Questions')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold leading-snug text-[#E8BE59]">
                {t(
                  lang,
                  `4 विकल्प व तुरंत व्याख्या · ${totalMcqsCount} प्रश्न`,
                  `4 Options & Explanations · ${totalMcqsCount} Questions`
                )}
              </p>
              <h3 className="text-xl font-bold leading-snug text-[#F4F1E8]">
                {t(lang, 'बहुविकल्पीय प्रश्न अभ्यास (MCQ)', 'MCQ PRACTICE SECTION')}
              </h3>
              <p className="text-sm leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'कक्षा 12 के प्रत्येक अध्याय से बहुविकल्पीय प्रश्न, लाइव स्कोर जाँच और समयबद्ध अध्याय टेस्ट।',
                  'Class 12 chapter-wise MCQs with instant answer checking, explanations, and live score.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('mcq_bank')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
              >
                <span>{t(lang, 'MCQ अनुभाग खोलें', 'Open MCQ Section')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold leading-snug text-[#E8BE59]">
                {t(
                  lang,
                  `2022–2026 · ${totalPapersCount} पेपर एवं ${overview?.stats.totalPyqs ?? 60} हल प्रश्न`,
                  `2022–2026 · ${totalPapersCount} Papers & ${overview?.stats.totalPyqs ?? 60} Solved PYQs`
                )}
              </p>
              <h3 className="text-xl font-bold leading-snug text-[#F4F1E8]">
                {t(lang, 'PYQ पेपर्स (2022–2026 संग्रह)', 'PYQ Papers (2022–2026 Archive)')}
              </h3>
              <p className="text-sm leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'कक्षा 12 के सभी 6 विषयों के 2022 से 2026 तक के बोर्ड प्रश्न-पत्र, सही उत्तर और व्याख्या सहित।',
                  'Year-wise (2022–2026) Class 12 board question papers across all 6 subjects with solved answers.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
              >
                <span>{t(lang, 'PYQ पेपर्स खोलें', 'Open PYQ Papers')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* AI Doubt Solver Highlight Banner (Class 12th) */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex flex-wrap items-center gap-1.5 text-xs font-bold leading-snug text-[#E8BE59]">
            <Bot className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'नया स्मार्ट फ़ीचर · 24×7 AI सहायक', 'New Smart Feature · 24×7 AI Tutor')}</span>
          </p>
          <h2 className="text-lg font-bold leading-snug text-[#F4F1E8] sm:text-xl">
            {t(
              lang,
              'AI डाउट सॉल्वर — 24×7 AI सहायक (Physics, Chemistry, Maths, Biology)',
              'AI Doubt Solver — 24×7 AI Tutor for Class 12th'
            )}
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
            {t(
              lang,
              'कक्षा 12 के सभी 6 विषयों के प्रश्न लिखें या प्रश्न की फ़ोटो अपलोड करें। हिंदी व English दोनों में Step-by-Step उत्तर।',
              'Ask questions or upload question photos across all 6 Class 12 subjects. Step-by-step Hindi & English explanations.'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('doubt_solver')}
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#D9A93E] px-5 py-2.5 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] sm:text-sm"
        >
          <Bot className="h-4 w-4" />
          <span>{t(lang, 'AI डाउट सॉल्वर खोलें', 'Open AI Doubt Solver')}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      {/* Core Platform Capabilities Section (Clean 4-Card Grid — exact Class 10th style) */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('papers')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <FileArchive className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold leading-snug text-[#F4F1E8]">
              {t(lang, 'पिछले 5 वर्षों के बोर्ड पेपर', 'Previous 5 Years Papers')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                `2022 से 2026 तक कक्षा 12 के ${totalPapersCount} सत्यापित बोर्ड प्रश्न-पत्र व हल।`,
                `Year-wise (2022–2026) ${totalPapersCount} verified Class 12 board papers and solutions.`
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
            <h3 className="mt-4 text-lg font-bold leading-snug text-[#F4F1E8]">
              {t(lang, 'प्रैक्टिस एवं फुल मॉक टेस्ट', 'Practice & Full Mock Tests')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'कक्षा 12 अध्यायवार अभ्यास टेस्ट तथा सभी 6 विषयों पर आधारित फुल मॉक परीक्षा।',
                'Class 12 chapter-wise practice tests and full syllabus mock examinations.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'टेस्ट प्रारंभ करें', 'Start Test')} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
        >
          <div>
            <BookOpen className="h-6 w-6 text-[#E8BE59]" />
            <h3 className="mt-4 text-lg font-bold leading-snug text-[#F4F1E8]">
              {t(lang, 'छात्र डैशबोर्ड व प्रगति', 'Student Dashboard & Progress')}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
              {t(
                lang,
                'पूर्ण किए गए कक्षा 12 अध्यायों, टेस्ट अंकों और विषयवार तैयारी प्रतिशत को ट्रैक करें।',
                'Track completed Class 12 chapters, test history, and subject-wise exam readiness.'
              )}
            </p>
          </div>
          <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'मेरा डैशबोर्ड खोलें', 'Open Dashboard')} <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </button>

        {user?.role === 'admin' && (
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 text-left transition-colors hover:border-[#D9A93E]/60"
          >
            <div>
              <ShieldCheck className="h-6 w-6 text-[#E8BE59]" />
              <h3 className="mt-4 text-lg font-bold leading-snug text-[#F4F1E8]">
                {t(lang, 'एडमिन कंटेंट पोर्टल', 'Admin Content Portal')}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'MR, RITESH BABU द्वारा पुस्तकें, नोट्स, प्रश्नोत्तर, MCQ व PDF अपलोड एवं प्रबंधन।',
                  'Upload & manage verified books, notes, Q&As, MCQs, and PDFs.'
                )}
              </p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#E8BE59]">
              {t(lang, 'एडमिन पैनल खोलें', 'Open Admin Panel')} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        )}
      </section>
    </div>
  );
}
