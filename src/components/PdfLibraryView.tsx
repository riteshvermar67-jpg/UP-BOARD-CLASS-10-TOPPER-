import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Cloud,
  Crown,
  Eye,
  FileText,
  Filter,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  ChapterItem,
  CmsPdfContentType,
  CmsPdfItem,
  Language,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, isOfficialPublicPdfUrl, t } from '../lib/api.ts';
import { getSubjectContentLang, pickPdfForLang } from '../lib/langText.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { CMS_PDF_TYPE_OPTIONS } from './AdminPdfCmsManager.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import {
  subscribeChaptersFromFirestore,
  subscribeCmsPdfsFromFirestore,
  subscribeDeletedItemsFromFirestore,
} from '../lib/firestoreAdminContent.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  initialSubject?: SubjectId | 'all';
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

const PDF_YEARS = [2026, 2025, 2024, 2023, 2022] as const;

function formatUploadDate(isoDate: string | undefined, lang: Language): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate.slice(0, 10);
  try {
    return parsed.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function PdfLibraryView({
  lang,
  subjects = SUBJECTS,
  user,
  initialSubject = 'all',
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  const [basePdfs, setBasePdfs] = useState<CmsPdfItem[]>([]);
  const [baseChapters, setBaseChapters] = useState<ChapterItem[]>([]);
  const [fsPdfs, setFsPdfs] = useState<CmsPdfItem[]>([]);
  const [fsChapters, setFsChapters] = useState<ChapterItem[]>([]);
  const [deletedKeys, setDeletedKeys] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>(initialSubject);
  const [selectedChapterId, setSelectedChapterId] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<CmsPdfContentType | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [accessFilter, setAccessFilter] = useState<'all' | 'free' | 'premium'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [pdfModal, setPdfModal] = useState<{
    filename: string;
    externalUrl?: string | null;
    downloadName?: string;
    title: string;
  } | null>(null);

  const canAccessPremium =
    user?.role === 'admin' || user?.subscription_status === 'active';

  useEffect(() => {
    setSelectedSubject(initialSubject);
    setSelectedChapterId('all');
  }, [initialSubject]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const cacheBust = Date.now();
      const [pdfRes, chRes] = await Promise.all([
        apiRequest<{ pdfs: CmsPdfItem[] }>(`/api/pdfs-library?t=${cacheBust}`, { cache: 'no-store' }),
        apiRequest<{ chapters: ChapterItem[] }>(`/api/chapters?t=${cacheBust}`, { cache: 'no-store' }),
      ]);
      setBasePdfs(pdfRes.pdfs || []);
      setBaseChapters(chRes.chapters || []);
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : t(lang, 'PDF लाइब्रेरी लोड करने में समस्या आई।', 'Failed to load PDF library.')
      );
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadData();
  }, [loadData, user?.id, user?.subscription_status, user?.role]);

  useEffect(() => {
    const unsubDel = subscribeDeletedItemsFromFirestore(setDeletedKeys);
    const unsubCh = subscribeChaptersFromFirestore(setFsChapters);
    const unsubPdf = subscribeCmsPdfsFromFirestore(canAccessPremium, setFsPdfs);
    return () => {
      unsubDel();
      unsubCh();
      unsubPdf();
    };
  }, [canAccessPremium]);

  const chapters = useMemo(() => {
    const map = new Map<number, ChapterItem>();
    for (const c of baseChapters) {
      if (!deletedKeys.has(`chapter:${c.id}`) && !deletedKeys.has(`subject:${c.subject_id}`)) {
        map.set(c.id, c);
      }
    }
    for (const c of fsChapters) {
      if (!deletedKeys.has(`chapter:${c.id}`) && !deletedKeys.has(`subject:${c.subject_id}`)) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.chapter_number - b.chapter_number);
  }, [baseChapters, fsChapters, deletedKeys]);

  const pdfs = useMemo(() => {
    const map = new Map<number, CmsPdfItem>();
    for (const p of basePdfs) {
      if (!deletedKeys.has(`cms_pdf:${p.id}`) && !deletedKeys.has(`subject:${p.subject}`)) {
        map.set(p.id, p);
      }
    }
    for (const p of fsPdfs) {
      if (!deletedKeys.has(`cms_pdf:${p.id}`) && !deletedKeys.has(`subject:${p.subject}`)) {
        const locked = p.is_premium === 1 && !canAccessPremium;
        map.set(p.id, { ...p, locked });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  }, [basePdfs, fsPdfs, deletedKeys, canAccessPremium]);

  const chaptersForSubject = useMemo(
    () =>
      selectedSubject === 'all'
        ? chapters
        : chapters.filter((c) => c.subject_id === selectedSubject),
    [chapters, selectedSubject]
  );

  const countBySubject = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of pdfs) {
      counts[item.subject] = (counts[item.subject] || 0) + 1;
    }
    return counts;
  }, [pdfs]);

  const freeCount = useMemo(() => pdfs.filter((p) => p.is_premium !== 1).length, [pdfs]);
  const premiumCount = useMemo(() => pdfs.filter((p) => p.is_premium === 1).length, [pdfs]);

  const filteredPdfs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pdfs.filter((item) => {
      if (selectedSubject !== 'all' && item.subject !== selectedSubject) return false;
      if (selectedChapterId !== 'all') {
        if (selectedChapterId === 'subject_wide') {
          if (item.chapter_id !== null) return false;
        } else if (String(item.chapter_id ?? '') !== selectedChapterId) {
          return false;
        }
      }
      if (selectedType !== 'all' && item.content_type !== selectedType) return false;
      if (selectedYear !== 'all' && String(item.exam_year ?? '') !== selectedYear) return false;
      if (accessFilter === 'free' && item.is_premium === 1) return false;
      if (accessFilter === 'premium' && item.is_premium !== 1) return false;
      if (q) {
        const subMeta = SUBJECT_MAP[item.subject];
        const haystack = [
          item.title,
          item.title_en,
          item.description,
          item.chapter,
          item.chapter_title_en,
          item.pdf_original_name,
          item.source,
          subMeta?.name_hi,
          subMeta?.name_en,
          item.exam_year ? String(item.exam_year) : '',
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [pdfs, selectedSubject, selectedChapterId, selectedType, selectedYear, accessFilter, searchQuery]);

  const hasActiveFilters =
    selectedSubject !== 'all' ||
    selectedChapterId !== 'all' ||
    selectedType !== 'all' ||
    selectedYear !== 'all' ||
    accessFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedSubject('all');
    setSelectedChapterId('all');
    setSelectedType('all');
    setSelectedYear('all');
    setAccessFilter('all');
    setSearchQuery('');
  };

  const getTypeLabel = (typeId: CmsPdfContentType) => {
    const found = CMS_PDF_TYPE_OPTIONS.find((opt) => opt.id === typeId);
    return found ? t(lang, found.hi, found.en) : typeId.replace('_', ' ');
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'प्रकाशित PDF नोट्स', 'Published PDF Notes')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">{pdfs.length}</p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, 'विषयवार एवं अध्यायवार संग्रह', 'Subject & chapter-wise library')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'निःशुल्क PDF', 'Free PDFs')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-emerald-300">{freeCount}</p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, 'ऐप में तुरंत पढ़ें', 'Read instantly in app')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'प्रीमियम PDF', 'Premium PDFs')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#F6DC8C]">{premiumCount}</p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, '₹49 वार्षिक प्लान में शामिल', 'Included in ₹49 annual plan')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
          <p className="text-[11px] font-semibold text-[#959BB0]">
            {t(lang, 'शामिल विषय', 'Supported Subjects')}
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#E8BE59]">06</p>
          <p className="mt-1 text-[11px] text-[#C7C4B8]">
            {t(lang, 'हिन्दी, अंग्रेज़ी, गणित, विज्ञान, सामाजिक, चित्रकला', 'Hindi, English, Maths, Science, Social, Art')}
          </p>
        </div>
      </div>

      {/* Subject Quick-Select Strip (All 6 Subjects) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-[#959BB0]">
            {t(lang, '1. विषय चुनें (सभी 6 विषय)', '1. Select Subject (All 6 Subjects)')}
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t(lang, 'रिफ्रेश', 'Refresh')}</span>
          </button>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedSubject('all');
              setSelectedChapterId('all');
            }}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedSubject === 'all'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
            }`}
          >
            {t(lang, 'सभी 6 विषय', 'All 6 Subjects')} ({pdfs.length})
          </button>
          {subjects.map((sub) => {
            const count = countBySubject[sub.id] ?? 0;
            const active = selectedSubject === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setSelectedSubject(sub.id);
                  setSelectedChapterId('all');
                }}
                className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, sub.name_hi, sub.name_en)}{' '}
                <span className={active ? 'text-[#071124]/80' : 'text-[#959BB0]'}>({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Multi-Facet Filters */}
      <div className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              lang,
              'PDF शीर्षक, विवरण, अध्याय या फ़ाइल नाम से खोजें...',
              'Search by PDF title, description, chapter, or filename...'
            )}
            className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={selectedChapterId}
            onChange={(e) => setSelectedChapterId(e.target.value)}
            aria-label={t(lang, 'अध्याय चुनें', 'Filter by Chapter')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी अध्याय (Chapter-wise)', 'All Chapters (Chapter-wise)')}</option>
            <option value="subject_wide">
              {t(lang, 'संपूर्ण विषय PDF (Subject-Wide)', 'Full Subject PDFs Only')}
            </option>
            {chaptersForSubject.map((ch) => (
              <option key={ch.id} value={String(ch.id)}>
                {selectedSubject === 'all' ? `[${SUBJECT_MAP[ch.subject_id]?.name_hi}] ` : ''}
                {ch.chapter_number}. {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en)}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as CmsPdfContentType | 'all')}
            aria-label={t(lang, 'PDF श्रेणी', 'Filter by Content Type')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी PDF श्रेणियाँ', 'All PDF Categories')}</option>
            {CMS_PDF_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {t(lang, opt.hi, opt.en)}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            aria-label={t(lang, 'परीक्षा वर्ष', 'Filter by Year')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी वर्ष (2022–2026)', 'All Years (2022–2026)')}</option>
            {PDF_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={accessFilter}
            onChange={(e) => setAccessFilter(e.target.value as 'all' | 'free' | 'premium')}
            aria-label={t(lang, 'एक्सेस स्तर', 'Filter by Access Level')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी (निःशुल्क + प्रीमियम)', 'All (Free + Premium)')}</option>
            <option value="free">{t(lang, 'केवल निःशुल्क PDF', 'Free PDFs Only')}</option>
            <option value="premium">{t(lang, 'केवल प्रीमियम PDF (₹49)', 'Premium PDFs Only (₹49)')}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#959BB0]">
          <span>
            {t(
              lang,
              `दिखाए जा रहे PDF: ${filteredPdfs.length} / ${pdfs.length}`,
              `Showing ${filteredPdfs.length} of ${pdfs.length} published PDFs`
            )}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-semibold text-[#E8BE59] hover:underline"
            >
              {t(lang, 'सभी फ़िल्टर हटाएँ', 'Clear all filters')}
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{loadError}</span>
        </div>
      )}


      {/* PDF Cards Grid */}
      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-12 text-center text-sm text-[#C7C4B8]">
          <Loader2 className="mx-auto mb-2.5 h-6 w-6 animate-spin text-[#E8BE59]" />
          {t(lang, 'प्रकाशित PDF नोट्स लोड हो रहे हैं...', 'Loading published PDF notes...')}
        </div>
      ) : filteredPdfs.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center space-y-3">
          <Filter className="mx-auto h-9 w-9 text-[#E8BE59]" />
          <h2 className="text-lg font-bold text-[#F4F1E8]">
            {pdfs.length === 0
              ? t(lang, 'अभी कोई PDF नोट्स प्रकाशित नहीं किए गए हैं', 'No PDF Notes Published Yet')
              : t(lang, 'चयनित फ़िल्टर से कोई PDF मेल नहीं खाया', 'No PDFs Match Your Current Filters')}
          </h2>
          <p className="mx-auto max-w-xl text-xs leading-6 text-[#C7C4B8]">
            {pdfs.length === 0
              ? t(
                  lang,
                  'एडमिन द्वारा वास्तविक PDF नोट्स अपलोड और प्रकाशित होते ही वे यहाँ विषयवार और अध्यायवार ऐप में पढ़ने के लिए उपलब्ध हो जाएँगे।',
                  'As soon as the Admin uploads and publishes real PDF notes, they will appear here organized by subject and chapter for instant in-app reading.'
                )
              : t(
                  lang,
                  'अन्य विषय, अध्याय या खोज शब्द चुनने के लिए नीचे फ़िल्टर रीसेट करें।',
                  'Try resetting filters or selecting another subject, chapter, or search term.'
                )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
              >
                {t(lang, 'सभी फ़िल्टर रीसेट करें', 'Reset All Filters')}
              </button>
            )}
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t(lang, 'एडमिन पैनल से PDF अपलोड करें', 'Upload PDFs in Admin Panel')}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredPdfs.map((item) => {
            const sub = SUBJECT_MAP[item.subject];
            const isLocked = Boolean(item.locked);

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 transition-colors hover:border-[#D9A93E]/40"
              >
                <div className="space-y-3">
                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="font-bold text-[#E8BE59]">
                      {sub ? t(lang, sub.name_hi, sub.name_en) : item.subject}
                    </span>
                    <span className="text-[#6E7790]" aria-hidden="true">·</span>
                    <span className="rounded-md bg-[#071124] px-2 py-0.5 font-semibold text-[#C7C4B8] border border-[#1E3766]">
                      {getTypeLabel(item.content_type)}
                    </span>
                    {item.exam_year && (
                      <span className="font-mono-tabular font-semibold text-sky-300">
                        {item.exam_year}
                      </span>
                    )}
                    {item.verified ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                        <ShieldCheck className="h-3 w-3" />
                        {t(lang, 'सत्यापित', 'Verified')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                        <Sparkles className="h-3 w-3" />
                        {t(lang, 'अभ्यास', 'Practice')}
                      </span>
                    )}
                    {item.is_premium === 1 ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E]/15 px-2 py-0.5 font-semibold text-[#F6DC8C]">
                        <Crown className="h-3 w-3 text-[#D9A93E]" />
                        {t(lang, '₹49 प्रीमियम', '₹49 Premium')}
                      </span>
                    ) : (
                      <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                        {t(lang, 'निःशुल्क', 'Free')}
                      </span>
                    )}
                  </div>

                  {/* Title & Chapter */}
                  <div>
                    <h3 className="flex items-start gap-2 text-base font-bold text-[#F4F1E8] leading-snug">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#E8BE59]" />
                      <span>{pickPdfForLang(item, lang).title}</span>
                    </h3>
                    {(lang === 'en' ? item.chapter_title_en || item.chapter : item.chapter) && (
                      <p className="mt-1 text-xs font-medium text-[#F6DC8C]/90">
                        {t(lang, 'अध्याय:', 'Chapter:')}{' '}
                        {lang === 'en' ? item.chapter_title_en || item.chapter : item.chapter}
                      </p>
                    )}
                  </div>

                  {/* Description */}
                  {item.description && (
                    <p className="text-xs leading-relaxed text-[#C7C4B8] whitespace-pre-line">
                      {item.description}
                    </p>
                  )}

                  {/* File Size, Upload Date & Storage Info */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[#1E3766]/80 bg-[#071124]/80 px-3 py-2 text-[11px] text-[#959BB0]">
                    <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[#C7C4B8]">
                      <HardDrive className="h-3.5 w-3.5 text-[#E8BE59]" />
                      <span>{formatFileSize(item.file_size_bytes)}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[#C7C4B8]">
                      <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                      <span>
                        {t(lang, 'अपलोड:', 'Uploaded:')} {formatUploadDate(item.created_at, lang)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#959BB0]">
                      {item.storage_provider === 'firebase' ? (
                        isOfficialPublicPdfUrl(item.storage_url) ? (
                          <>
                            <Globe className="h-3.5 w-3.5 text-emerald-300" />
                            <span>{t(lang, 'आधिकारिक स्रोत', 'Official Source')}</span>
                          </>
                        ) : (
                          <>
                            <Cloud className="h-3.5 w-3.5 text-sky-300" />
                            <span>Firebase Storage</span>
                          </>
                        )
                      ) : (
                        <>
                          <HardDrive className="h-3.5 w-3.5 text-[#959BB0]" />
                          <span>{t(lang, 'सुरक्षित सर्वर', 'Secure Server')}</span>
                        </>
                      )}
                    </span>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-4">
                  {isLocked ? (
                    <button
                      type="button"
                      onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                      className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {!user
                          ? t(lang, 'प्रीमियम PDF हेतु लॉगिन करें', 'Login to Access Premium PDF')
                          : t(lang, 'Buy Now ₹49', 'Buy Now ₹49')}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const picked = pickPdfForLang(item, lang);
                        const chLabel = lang === 'en' ? item.chapter_title_en || item.chapter : item.chapter;
                        setPdfModal({
                          filename: picked.filename || '',
                          externalUrl: picked.externalUrl,
                          downloadName: picked.downloadName,
                          title: chLabel ? `${picked.title} (${chLabel})` : picked.title,
                        });
                      }}
                      className="inline-flex min-h-[42px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59]"
                    >
                      <Eye className="h-4 w-4" />
                      <span>{t(lang, 'PDF पढ़ें', 'Read PDF')}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pdfModal && (
        <PdfViewerModal
          filename={pdfModal.filename}
          externalUrl={pdfModal.externalUrl}
          downloadName={pdfModal.downloadName}
          title={pdfModal.title}
          lang={lang}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
