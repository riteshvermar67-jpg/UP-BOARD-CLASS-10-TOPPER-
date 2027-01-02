import { useEffect, useMemo, useState } from 'react';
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
  Loader2,
  Lock,
  Megaphone,
  Search,
  ShieldCheck,
  Upload,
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
  APP_BRAND,
  SUBJECTS,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
} from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { SubjectArtwork } from './SubjectArtwork.tsx';
import { FrontPageQuickBox } from './FrontPageQuickBox.tsx';
import {
  subscribeAnnouncementsFromFirestore,
  subscribeQuickItemsFromFirestore,
} from '../lib/firestoreAdminContent.ts';
import {
  MAX_PDF_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_ERROR,
  uploadFileDirectToSupabase,
} from '../lib/supabaseDirectUpload.ts';
import {
  listPdfRecordsFromSupabaseTable,
  mapSupabasePdfToQuickCard,
  savePdfRecordToSupabaseTable,
  uploadPdfToSupabaseBucket,
} from '../lib/supabasePdfs.ts';
import { ReferralOfferCard } from './ReferralOfferCard.tsx';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';

interface QuickFrontItem {
  id: number;
  supabase_pdf_id?: number | string;
  storage_path?: string;
  source?: string;
  title: string;
  description: string;
  section_label: string;
  button_label: string;
  target_url: string;
  image_url: string;
  pdf_url?: string;
  pdf_name?: string;
  media_type?: string;
  is_premium?: number;
  locked?: boolean;
  subject?: string;
  created_at: string;
}

const LEGACY_QUICK_ITEMS_STORAGE_KEY = 'topper_quick_items_backup_v1';

function sanitizeHttpsMediaUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (
    val.startsWith('/api/chapter-media/') ||
    val.startsWith('/assets/')
  ) {
    return val;
  }
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'https:') return parsed.toString();
  } catch {
    return '';
  }
  return '';
}

function sanitizeProtectedPdfUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (
    val.startsWith('/api/quick-items/') ||
    val.startsWith('/api/pdfs/') ||
    val.startsWith('/api/supabase-pdfs/') ||
    val.startsWith('/assets/')
  ) {
    return val;
  }
  return sanitizeHttpsMediaUrl(val);
}

function matchSubjectForQuickCard(item: QuickFrontItem): SubjectId | null {
  const hay = `${item.title || ''} ${item.pdf_name || ''} ${item.section_label || ''}`
    .trim()
    .toLowerCase();
  if (!hay) return null;
  if (/(^|[\s\-_/])(hindi|हिन्दी|हिंदी)([\s\-_/]|$)/i.test(hay)) return 'hindi';
  if (/(^|[\s\-_/])(english|अंग्रेजी|अंग्रेज़ी)([\s\-_/]|$)/i.test(hay)) return 'english';
  if (/(^|[\s\-_/])(maths?|mathematics|गणित)([\s\-_/]|$)/i.test(hay)) return 'maths';
  if (/(^|[\s\-_/])(science|विज्ञान)([\s\-_/]|$)/i.test(hay)) return 'science';
  if (/(social\s*science|sst|सामाजिक\s*विज्ञान)/i.test(hay)) return 'social_science';
  if (/(^|[\s\-_/])(drawing|kala|art|कला|चित्रकला)([\s\-_/]|$)/i.test(hay)) return 'drawing';
  return null;
}

function normalizeQuickItemAccess(
  item: QuickFrontItem,
  canAccessPremium: boolean
): QuickFrontItem {
  const isPrem = Number(item.is_premium ?? 1) === 1;
  const locked = Boolean(item.locked) || (isPrem && !canAccessPremium);
  const safeImageUrl = sanitizeHttpsMediaUrl(item.image_url);
  const safePdfUrl = sanitizeProtectedPdfUrl(item.pdf_url);
  if (locked) {
    const desc = String(item.description || '');
    return {
      ...item,
      image_url: safeImageUrl,
      pdf_url: '',
      target_url: '',
      is_premium: 1,
      locked: true,
      description: desc.slice(0, 110) + (desc.length > 110 ? '…' : ''),
    };
  }
  return {
    ...item,
    image_url: safeImageUrl,
    pdf_url: safePdfUrl,
    is_premium: isPrem ? 1 : 0,
    locked: false,
  };
}

function sortAndNormalizeQuickItems(
  rows: QuickFrontItem[],
  canAccessPremium: boolean
): QuickFrontItem[] {
  const byId = new Map<string, QuickFrontItem>();
  for (const raw of rows) {
    if (!raw || !raw.title) continue;
    const normalized = normalizeQuickItemAccess(raw, canAccessPremium);
    const key = raw.id
      ? String(raw.id)
      : `${raw.title.trim().toLowerCase()}|${raw.created_at || ''}`;
    const existing = byId.get(key);
    if (!existing || (normalized.pdf_url && !existing.pdf_url)) {
      byId.set(key, normalized);
    }
  }
  const byTitle = new Map<string, QuickFrontItem>();
  for (const item of byId.values()) {
    const tKey = item.title.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!tKey) continue;
    const existing = byTitle.get(tKey);
    if (!existing) {
      byTitle.set(tKey, item);
    } else if (item.pdf_url && !existing.pdf_url) {
      byTitle.set(tKey, item);
    }
  }
  return Array.from(byTitle.values()).sort((a, b) => {
    const ta = new Date(a.created_at || 0).getTime() || 0;
    const tb = new Date(b.created_at || 0).getTime() || 0;
    if (tb !== ta) return tb - ta;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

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
      | 'privacy_policy'
      | 'dashboard'
      | 'admin'
      | 'auth'
  ) => void;
  onQuickSearch: (query: string) => void;
}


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
  const [searchText, setSearchText] = useState('');
  const canAccessPremium =
    user?.role === 'admin' || user?.subscription_status === 'active';
  const [serverAnnouncements, setServerAnnouncements] = useState<AnnouncementItem[]>([]);
  const [fsAnnouncements, setFsAnnouncements] = useState<AnnouncementItem[]>([]);
  const [serverQuickItems, setServerQuickItems] = useState<QuickFrontItem[]>([]);
  const [fsQuickItems, setFsQuickItems] = useState<QuickFrontItem[]>([]);
  const [sbQuickItems, setSbQuickItems] = useState<QuickFrontItem[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [attachingCardId, setAttachingCardId] = useState<number | null>(null);
  const [attachCardStatus, setAttachCardStatus] = useState<{ id: number; ok: boolean; msg: string } | null>(null);
  const [quickPdfModal, setQuickPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    title: string;
  } | null>(null);
  const [catalogFirstPdfBySubject, setCatalogFirstPdfBySubject] = useState<
    Record<string, { url: string; filename: string; title: string }>
  >({});

  useEffect(() => {
    let active = true;
    apiRequest<{
      catalog?: Array<{
        subject: string;
        completeBooks?: Array<{ bookPdfUrl?: string | null; storage_url?: string | null; pdf_filename?: string | null; title?: string; locked?: boolean }>;
        chapterBooks?: Array<{ chapter_number?: number | null; bookPdfUrl?: string | null; storage_url?: string | null; pdf_filename?: string | null; title?: string; locked?: boolean }>;
      }>;
    }>('/api/book-library/catalog', { cache: 'no-store' })
      .then((res) => {
        if (!active || !Array.isArray(res?.catalog)) return;
        const map: Record<string, { url: string; filename: string; title: string }> = {};
        for (const entry of res.catalog) {
          if (!entry?.subject || map[entry.subject]) continue;
          const candidates = [
            ...(entry.chapterBooks || []).slice().sort((a, b) => Number(a.chapter_number || 999) - Number(b.chapter_number || 999)),
            ...(entry.completeBooks || []),
          ];
          const firstOpen = candidates.find((b) => !b.locked && (b.bookPdfUrl || b.storage_url));
          if (firstOpen) {
            map[entry.subject] = {
              url: String(firstOpen.bookPdfUrl || firstOpen.storage_url || ''),
              filename:
                firstOpen.pdf_filename && firstOpen.pdf_filename !== 'LOCKED_PREMIUM'
                  ? firstOpen.pdf_filename
                  : '',
              title: String(firstOpen.title || entry.subject),
            };
          }
        }
        setCatalogFirstPdfBySubject(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [refreshTick, canAccessPremium]);

  useEffect(() => {
    // Purge legacy localStorage quick-items cache so Home Page never shows stale local cards
    try {
      window.localStorage.removeItem(LEGACY_QUICK_ITEMS_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const bumpRefresh = () => {
      if (document.visibilityState === 'visible') {
        setRefreshTick((n) => n + 1);
      }
    };
    window.addEventListener('focus', bumpRefresh);
    window.addEventListener('online', bumpRefresh);
    document.addEventListener('visibilitychange', bumpRefresh);
    return () => {
      window.removeEventListener('focus', bumpRefresh);
      window.removeEventListener('online', bumpRefresh);
      document.removeEventListener('visibilitychange', bumpRefresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ items?: QuickFrontItem[] }>(`/api/quick-items?t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!active) return;
        setServerQuickItems(Array.isArray(res?.items) ? res.items : []);
      })
      .catch(() => {});

    listPdfRecordsFromSupabaseTable({ excludeSection: 'chapter_book' })
      .then((rows) => {
        if (!active) return;
        setSbQuickItems(rows.map((r) => mapSupabasePdfToQuickCard(r, canAccessPremium)));
      })
      .catch(() => {});

    apiRequest<{ announcements?: AnnouncementItem[] }>(`/api/announcements?t=${Date.now()}`, {
      cache: 'no-store',
    })
      .then((res) => {
        if (!active) return;
        setServerAnnouncements(Array.isArray(res?.announcements) ? res.announcements : []);
      })
      .catch(() => {});

    const unsubAnnouncements = subscribeAnnouncementsFromFirestore(
      canAccessPremium,
      (rows) => {
        if (active) setFsAnnouncements(Array.isArray(rows) ? rows : []);
      },
      () => {
        if (active) setFsAnnouncements([]);
      }
    );

    const unsubQuickItems = subscribeQuickItemsFromFirestore(
      canAccessPremium,
      (rows) => {
        if (active) setFsQuickItems(Array.isArray(rows) ? (rows as QuickFrontItem[]) : []);
      },
      () => {
        if (active) setFsQuickItems([]);
      }
    );

    return () => {
      active = false;
      unsubAnnouncements();
      unsubQuickItems();
    };
  }, [user?.id, user?.subscription_status, canAccessPremium, refreshTick]);

  const quickItems = useMemo(
    () =>
      sortAndNormalizeQuickItems(
        [...sbQuickItems, ...serverQuickItems, ...fsQuickItems],
        canAccessPremium
      ),
    [sbQuickItems, serverQuickItems, fsQuickItems, canAccessPremium]
  );

  const announcements = useMemo(() => {
    const seen = new Set<string>();
    const out: AnnouncementItem[] = [];
    for (const row of [...serverAnnouncements, ...fsAnnouncements]) {
      if (!row || !row.title_hi) continue;
      const key = `${String(row.title_hi).trim().toLowerCase()}|${String(row.message_hi || '').trim().toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    }
    return out.sort((a, b) => {
      const ta = new Date(a.created_at || 0).getTime() || 0;
      const tb = new Date(b.created_at || 0).getTime() || 0;
      return tb - ta;
    });
  }, [serverAnnouncements, fsAnnouncements]);

  const handleAttachPdfToCard = async (item: QuickFrontItem, file: File | null) => {
    if (!file || user?.role !== 'admin') return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
      setAttachCardStatus({
        id: item.id,
        ok: false,
        msg: t(lang, 'केवल असली .pdf फाइल चुनें।', 'Please select a valid .pdf file.'),
      });
      return;
    }
    if (file.size > MAX_PDF_UPLOAD_BYTES) {
      setAttachCardStatus({
        id: item.id,
        ok: false,
        msg: MAX_PDF_UPLOAD_ERROR,
      });
      return;
    }
    setAttachingCardId(item.id);
    setAttachCardStatus({
      id: item.id,
      ok: true,
      msg: 'PDF upload ho raha hai... 0%',
    });
    try {
      const up = await uploadPdfToSupabaseBucket({
        file,
        folder: 'quick-pdfs',
        onStage: (stage, percent) => {
          setAttachCardStatus({
            id: item.id,
            ok: true,
            msg: stage === 'saving' || percent >= 98 ? 'Save ho raha hai...' : `PDF upload ho raha hai... ${percent}%`,
          });
        },
      });
      setAttachCardStatus({
        id: item.id,
        ok: true,
        msg: 'Save ho raha hai...',
      });
      const matchedSubject = matchSubjectForQuickCard(item) || 'general';
      const savedSb = await savePdfRecordToSupabaseTable({
        file_url: up.file_url,
        storage_path: up.storage_path,
        title: item.title,
        section: item.section_label || t(lang, 'नया अपडेट', 'New Update'),
        subject: matchedSubject,
        class_level: '10',
        file_name: up.file_name,
        button_label: item.button_label?.trim() || 'PDF Kholo',
        description: item.description || '',
        is_premium: item.is_premium ?? 1,
      });

      const mapped = mapSupabasePdfToQuickCard(savedSb, canAccessPremium);
      setSbQuickItems((prev) => [mapped, ...prev.filter((x) => x.id !== mapped.id)]);

      if (item.source !== 'supabase_pdfs' && item.id > 0) {
        void apiRequest<{ item?: QuickFrontItem }>(`/api/admin/quick-items/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: item.title,
            description: item.description || '',
            section_label: item.section_label || t(lang, 'नया अपडेट', 'New Update'),
            button_label: item.button_label?.trim() || 'PDF Kholo',
            target_url: item.target_url || '',
            image_url: item.image_url || '',
            pdf_url: up.file_url,
            pdf_name: up.file_name,
            media_type: 'pdf',
            is_premium: item.is_premium ?? 1,
          }),
        }).catch(() => {});
      }

      setAttachCardStatus({
        id: item.id,
        ok: true,
        msg: 'PDF Save Ho Gaya',
      });
      setRefreshTick((n) => n + 1);
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err || '');
      setAttachCardStatus({
        id: item.id,
        ok: false,
        msg: msg === MAX_PDF_UPLOAD_ERROR ? MAX_PDF_UPLOAD_ERROR : 'Upload Fail - Dobara Try Karo',
      });
    } finally {
      setAttachingCardId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchText.trim().length >= 2) {
      onQuickSearch(searchText.trim());
    } else {
      onNavigate('search');
    }
  };

  const totalChaptersCount =
    stats && typeof stats.totalChapters === 'number' && stats.totalChapters > 0
      ? stats.totalChapters
      : null;
  const totalChaptersLabel =
    totalChaptersCount !== null
      ? t(lang, `${totalChaptersCount} अध्याय`, `${totalChaptersCount} Chapters`)
      : t(lang, 'लोड हो रहा है...', 'Loading...');

  const chapterCountFor = (subjectId: SubjectId): number | null => {
    const found = stats?.bySubject.find((s) => s.subject_id === subjectId)?.chapter_count;
    return typeof found === 'number' ? found : null;
  };

  const completedCountFor = (subjectId: SubjectId) =>
    progress.filter((p) => p.subject_id === subjectId && p.completed_notes === 1).length;

  const mcqCountFor = (subjectId: SubjectId) =>
    stats?.mcqsBySubject.find((s) => s.subject_id === subjectId)?.count ?? 0;

  const {
    isInstallable,
    isInstalled,
    isStandalone,
    isIOS,
    isInAppBrowser,
    promptInstall,
    openInstalledApp,
  } = usePWAInstall();

  const handleDownloadButtonClick = async () => {
    await promptInstall();
  };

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
                <h2 className="flex flex-wrap items-center gap-2 text-sm font-bold text-[#F4F1E8] sm:text-base">
                  <span>{t(lang, announcements[0].title_hi, announcements[0].title_en || announcements[0].title_hi)}</span>
                  {announcements[0].locked && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/20 px-2 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                      <Lock className="h-3 w-3" />
                      <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                    </span>
                  )}
                </h2>
                <p
                  className={`whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8] ${
                    announcements[0].locked ? 'line-clamp-2' : ''
                  }`}
                >
                  {t(lang, announcements[0].message_hi, announcements[0].message_en || announcements[0].message_hi)}
                </p>
                {announcements[0].locked && (
                  <button
                    type="button"
                    onClick={() => onNavigate('subscription')}
                    className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            <span className="shrink-0 font-mono-tabular text-[11px] text-[#959BB0]">
              {new Date(announcements[0].created_at).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')}
            </span>
          </div>
        </section>
      )}

      {/* Admin-Only All-in-One Quick Add / Delete Box on Front Page */}
      {user?.role === 'admin' && (
        <FrontPageQuickBox
          isAdmin={user?.role === 'admin'}
          lang={lang}
          subjects={subjects}
          onDataChanged={() => setRefreshTick((n) => n + 1)}
          onQuickItemAdded={(savedItem) => {
            if (!savedItem || !savedItem.id) return;
            if (savedItem.source === 'supabase_pdfs') {
              setSbQuickItems((prev) => [
                savedItem as QuickFrontItem,
                ...prev.filter((x) => Number(x.id) !== Number(savedItem.id)),
              ]);
            } else {
              setServerQuickItems((prev) => [
                savedItem as QuickFrontItem,
                ...prev.filter((x) => Number(x.id) !== Number(savedItem.id)),
              ]);
            }
          }}
          onQuickItemDeleted={(deletedId) => {
            setSbQuickItems((prev) => prev.filter((x) => Number(x.id) !== Number(deletedId)));
            setServerQuickItems((prev) => prev.filter((x) => Number(x.id) !== Number(deletedId)));
            setFsQuickItems((prev) => prev.filter((x) => Number(x.id) !== Number(deletedId)));
          }}
        />
      )}

      {/* Custom Front Page Cards Added via Admin Quick Box (Only shown when items exist) */}
      {quickItems.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {quickItems.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830]"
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
              {!item.image_url && (item.pdf_url || item.media_type === 'pdf' || item.pdf_name) && (
                <div className="flex items-center gap-3 border-b border-[#1E3766] bg-[#071124] px-4 py-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/40 bg-[#D9A93E]/15 text-[#F6DC8C]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#E8BE59]">PDF Document</p>
                    <p className="truncate text-xs font-semibold text-[#F4F1E8]" title={item.pdf_name || item.title}>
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
                        <span>{t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}</span>
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-[#F4F1E8]">{item.title}</h3>
                  {item.description && (
                    <p
                      className={`whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8] ${
                        item.locked ? 'line-clamp-2' : ''
                      }`}
                    >
                      {item.description}
                    </p>
                  )}
                </div>
                {(() => {
                  const btnLabel = item.button_label?.trim() || 'PDF Kholo';
                  const matchedSubject = matchSubjectForQuickCard(item);
                  const fallbackBook = matchedSubject ? catalogFirstPdfBySubject[matchedSubject] : null;
                  if (item.locked) {
                    return (
                      <button
                        type="button"
                        onClick={() => onNavigate('subscription')}
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                      >
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>{`${btnLabel} · ${t(lang, 'प्रीमियम - ₹49', 'Premium - ₹49')}`}</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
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
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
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
                        target={item.target_url.startsWith('http') ? '_blank' : undefined}
                        rel={item.target_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>{btnLabel}</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </a>
                    );
                  }
                  return (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (fallbackBook?.url) {
                            setQuickPdfModal({
                              filename: fallbackBook.filename,
                              externalUrl: fallbackBook.url,
                              title: fallbackBook.title || item.title,
                            });
                          } else if (matchedSubject) {
                            onSelectSubject(matchedSubject);
                          } else {
                            setQuickPdfModal({
                              filename: '',
                              externalUrl: null,
                              title: `${item.title || 'PDF'} — ${t(lang, 'PDF Jaldi Aa Raha Hai (Admin dobara upload karein)', 'PDF Coming Soon (Admin can re-upload)')}`,
                            });
                          }
                        }}
                        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2.5 text-sm font-extrabold text-[#071124] shadow hover:bg-[#E8BE59]"
                      >
                        <FileText className="h-4 w-4 shrink-0" />
                        <span>{btnLabel}</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </button>
                      {user?.role === 'admin' && (
                        <div className="space-y-1.5">
                          <label className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-950/35 px-3 py-2 text-xs font-extrabold text-emerald-200 hover:bg-emerald-900/40">
                            {attachingCardId === item.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Upload className="h-4 w-4" />
                            )}
                            <span>
                              {attachingCardId === item.id
                                ? t(lang, 'PDF upload ho raha hai...', 'Uploading PDF...')
                                : t(lang, 'PDF Jod Do (Upload Karo)', 'Attach PDF (Upload)')}
                            </span>
                            <input
                              type="file"
                              accept="application/pdf,.pdf"
                              className="sr-only"
                              disabled={attachingCardId === item.id}
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.currentTarget.value = '';
                                void handleAttachPdfToCard(item, f);
                              }}
                            />
                          </label>
                          {attachCardStatus && attachCardStatus.id === item.id && (
                            <p
                              className={`text-center text-[11px] font-bold ${
                                attachCardStatus.ok ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {attachCardStatus.msg}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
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

      {/* Quick 4-Button Shortcut Row (Top of Home — no scrolling needed) */}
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
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-3 py-2.5 text-sm font-bold text-[#F6DC8C] transition-colors hover:bg-[#14284C] hover:text-white"
            >
              <Icon className="h-4 w-4 shrink-0 text-[#E8BE59]" />
              <span className="truncate">{t(lang, item.hi, item.en)}</span>
            </button>
          );
        })}
      </section>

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
                'सत्र 2026-27 के आधिकारिक पाठ्यक्रम के अनुसार सभी 6 विषयों के अध्यायवार नोट्स, महत्वपूर्ण प्रश्नोत्तर, OMR बहुविकल्पीय अभ्यास, पिछले 5 वर्षों के बोर्ड प्रश्न-पत्र और पूर्ण मॉक टेस्ट — सब एक सुरक्षित मंच पर।',
                'Official 2026-27 syllabus chapters, structured notes, important Q&As, OMR MCQ practice, 5-year board paper archive, and full syllabus mock tests across all 6 subjects.'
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
              <span>{t(lang, 'पहला अध्याय निःशुल्क पढ़ें', 'Read Chapter 1 FREE')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pyq')}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-5 py-2.5 text-sm font-semibold text-[#F6DC8C] transition-colors hover:bg-[#14284C] whitespace-nowrap shrink-0"
            >
              <FileArchive className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'PYQ पेपर्स', 'PYQ Papers')}</span>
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
            {totalChaptersLabel}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'आधिकारिक 2026-27 अध्याय', 'Official 2026-27 Chapters')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(lang, 'संशोधित NCERT व UPMSP संरचना', 'Rationalized NCERT & UPMSP units')}
          </p>
        </div>

        <div className="space-y-1 px-2">
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            {t(lang, '5 वर्ष', '5 Years')}
          </p>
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

        <button
          type="button"
          onClick={() => onNavigate('subscription')}
          className="space-y-1 rounded-xl px-2 text-left transition-colors hover:bg-[#0B1830]/70"
        >
          <p className="font-mono-tabular text-2xl font-semibold text-[#E8BE59] sm:text-3xl">
            ₹{SUBSCRIPTION_PRICE_INR}
          </p>
          <p className="text-sm font-semibold text-[#F4F1E8]">
            {t(lang, 'संपूर्ण वर्ष प्रीमियम सदस्यता', 'Full Year Premium Access')}
          </p>
          <p className="text-xs text-[#959BB0]">
            {t(lang, '365 दिन वैधता · सुरक्षित PhonePe UPI भुगतान', '365 days validity · PhonePe UPI')}
          </p>
        </button>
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
            const doneCount = chCount !== null ? Math.min(chCount, completedCountFor(subject.id)) : 0;
            const remainingCount = chCount !== null ? Math.max(0, chCount - doneCount) : null;
            const pct = chCount !== null && chCount > 0 ? Math.round((doneCount / chCount) * 100) : 0;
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
                      {lang === 'hi' ? `${subject.name_hi} (${subject.name_en})` : subject.name_en}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#C7C4B8]">
                      {t(lang, subject.tagline_hi, subject.tagline_en)}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-[#1E3766]/80 pt-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 font-mono-tabular">
                      <span className="font-semibold text-[#F4F1E8]">
                        {chCount !== null
                          ? t(lang, `कुल ${chCount} अध्याय`, `${chCount} Chapters`)
                          : 'Loading...'}
                      </span>
                      <span className="text-[#959BB0]">
                        {remainingCount !== null
                          ? t(
                              lang,
                              `पूर्ण ${doneCount} · शेष ${remainingCount}`,
                              `Done ${doneCount} · Left ${remainingCount}`
                            )
                          : 'Loading...'}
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

      {/* Refer & Win Offer Card (Moved below all 6 Subjects, above Digital Library) */}
      <ReferralOfferCard user={user} lang={lang} />

      {/* Complete Class 10 6-Subject Digital Book Library Banner */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#D9A93E]/55 bg-gradient-to-r from-[#0E1E3B] via-[#0B1830] to-[#0E1E3B] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
            <BookOpen className="h-4 w-4" />
            <span>
              {t(
                lang,
                `संपूर्ण कक्षा 10 डिजिटल लाइब्रेरी · सभी 6 विषय · ${totalChaptersLabel}`,
                `Complete Class 10 Digital Library · All 6 Subjects · ${totalChaptersLabel}`
              )}
            </span>
          </p>
          <h2 className="text-lg font-bold text-[#F4F1E8] sm:text-xl">
            {t(
              lang,
              'यूपी बोर्ड कक्षा 10 संपूर्ण पुस्तक लाइब्रेरी (ऑनलाइन पढ़ें)',
              'UP Board Class 10 Complete Book Library (Read Online)'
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
                `सभी 6 विषयों और ${totalChaptersCount !== null ? `${totalChaptersCount} अध्यायों` : 'Loading...'} के नोट्स, 2M/3M/5M महत्वपूर्ण प्रश्न, MCQ अभ्यास एवं सत्यापित PYQ (2020–2026)।`,
                `Separate sections for Chapter Notes, Important Questions (2M/3M/5M), MCQ Practice, and Verified PYQ (2020–2026) across all ${totalChaptersCount !== null ? `${totalChaptersCount} chapters` : 'Loading...'}.`
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(
                  lang,
                  `सरल हिन्दी + अंग्रेजी · सभी ${totalChaptersLabel} · बुकमार्क सहित`,
                  `Simple Hindi + English · All ${totalChaptersLabel} · Bookmarks`
                )}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'अध्याय नोट्स एवं अध्ययन सामग्री', 'NOTES & STUDY MATERIAL')}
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
                {t(lang, 'महत्वपूर्ण प्रश्न बैंक', 'IMPORTANT QUESTIONS BANK')}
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
                {t(lang, 'बहुविकल्पीय प्रश्न अभ्यास (MCQ)', 'MCQ PRACTICE SECTION')}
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
                {t(lang, '2022–2026 · PYQ प्रश्न, उत्तर और 1-लाइन व्याख्या', '2022–2026 · PYQ Questions, Answers & 1-Line Explanations')}
              </p>
              <h3 className="text-xl font-bold text-[#F4F1E8]">
                {t(lang, 'PYQ पेपर्स (2022–2026 संग्रह)', 'PYQ Papers (2022–2026 Archive)')}
              </h3>
              <p className="text-sm text-[#C7C4B8]">
                {t(
                  lang,
                  'सभी 6 विषयों के 2022 से 2026 तक के 30 बोर्ड प्रश्न-पत्र, सही उत्तर और 1-लाइन व्याख्या सहित।',
                  'Year-wise (2022–2026) 30 board question papers across all 6 subjects with solved answers and 1-line explanations.'
                )}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('pyq')}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] whitespace-nowrap"
              >
                <span>{t(lang, 'PYQ पेपर्स खोलें', 'Open PYQ Papers')}</span>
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
              {t(lang, 'पिछले 5 वर्षों के बोर्ड पेपर', 'Previous 5 Years Papers')}
            </h3>
            <p className="mt-1.5 text-sm text-[#C7C4B8]">
              {t(
                lang,
                '2022 से 2026 तक वर्षवार एवं विषयवार सत्यापित बोर्ड प्रश्न-पत्र व हल।',
                'Year-wise (2022–2026) verified board exam papers and solutions.'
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

        {user?.role === 'admin' && (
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
