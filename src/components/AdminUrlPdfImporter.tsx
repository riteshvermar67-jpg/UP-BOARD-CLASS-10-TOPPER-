import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  ExternalLink,
  FolderTree,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ChapterItem,
  CmsPdfContentType,
  CmsPdfItem,
  Language,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { syncCmsPdfToFirestore } from '../lib/firestoreSync.ts';
import { inferPdfMetadataFromFilename } from '../lib/pdfBatchOrganizer.ts';

interface UrlQueueItem {
  localId: string;
  url: string;
  subject: SubjectId;
  chapterId: string;
  contentType: CmsPdfContentType;
  title: string;
  source: string;
  isPremium: boolean;
  published: boolean;
  allowDuplicate: boolean;
  status: 'ready' | 'importing' | 'success' | 'failed';
  progress: number;
  errorText: string;
  firestoreSynced: boolean;
  firestoreError?: string;
  savedPdf?: CmsPdfItem;
}

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  firebaseAdminLinked: boolean;
  onPreviewPdf: (pdf: { filename: string; title: string; externalUrl?: string | null }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onImportComplete: () => void;
}

const OFFICIAL_UPMSP_SYLLABUS_URLS: { subject: SubjectId; url: string; title: string }[] = [
  {
    subject: 'hindi',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/901-Hindi-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — Hindi (901)',
  },
  {
    subject: 'english',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/917-English-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — English (917)',
  },
  {
    subject: 'maths',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/928-Maths-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — Mathematics (928)',
  },
  {
    subject: 'science',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/931-Science-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — Science (931)',
  },
  {
    subject: 'social_science',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/932-Social-Science-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — Social Science (932)',
  },
  {
    subject: 'drawing',
    url: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/936-Art(drawing)-Class-10.pdf',
    title: 'UPMSP Official Syllabus Class 10 — Art & Drawing (936)',
  },
];

const OFFICIAL_UPMSP_MODEL_URLS: { subject: SubjectId; url: string; title: string }[] = [
  {
    subject: 'hindi',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/901-Hindi.pdf',
    title: 'UPMSP Official Model Paper Class 10 — Hindi (901)',
  },
  {
    subject: 'english',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/917-English.pdf',
    title: 'UPMSP Official Model Paper Class 10 — English (917)',
  },
  {
    subject: 'maths',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/928-Math.pdf',
    title: 'UPMSP Official Model Paper Class 10 — Mathematics (928)',
  },
  {
    subject: 'science',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/931-Science.pdf',
    title: 'UPMSP Official Model Paper Class 10 — Science (931)',
  },
  {
    subject: 'social_science',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/932-Social-Science.pdf',
    title: 'UPMSP Official Model Paper Class 10 — Social Science (932)',
  },
  {
    subject: 'drawing',
    url: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/936-Drawing.pdf',
    title: 'UPMSP Official Model Paper Class 10 — Art & Drawing (936)',
  },
];

const CONTENT_TYPES: { id: CmsPdfContentType; hi: string; en: string }[] = [
  { id: 'book', hi: 'पाठ्यपुस्तक / अध्याय बुक PDF', en: 'Textbook / Chapter Book PDF' },
  { id: 'notes', hi: 'अध्याय नोट्स PDF', en: 'Chapter Notes PDF' },
  { id: 'syllabus', hi: 'UPMSP पाठ्यक्रम PDF', en: 'Official Syllabus PDF' },
  { id: 'model_paper', hi: 'मॉडल पेपर PDF', en: 'Model Paper PDF' },
  { id: 'pyq', hi: 'पिछले वर्ष प्रश्नपत्र (PYQ PDF)', en: 'Previous Year Questions (PYQ)' },
  { id: 'board_paper', hi: 'बोर्ड पेपर PDF', en: 'Board Question Paper PDF' },
  { id: 'practice_sheet', hi: 'अभ्यास सेट PDF', en: 'Practice Sheet PDF' },
];

export function AdminUrlPdfImporter({
  lang,
  allChapters,
  firebaseAdminLinked,
  onPreviewPdf,
  onFeedback,
  onImportComplete,
}: Props) {
  const [urlInput, setUrlInput] = useState('');
  const [defaultSubject, setDefaultSubject] = useState<SubjectId | 'auto'>('auto');
  const [defaultContentType, setDefaultContentType] = useState<CmsPdfContentType>('book');
  const [defaultIsPremium, setDefaultIsPremium] = useState(false);
  const [defaultPublished, setDefaultPublished] = useState(true);
  const [queue, setQueue] = useState<UrlQueueItem[]>([]);
  const [importing, setImporting] = useState(false);

  const chaptersBySubject = useMemo(() => {
    const map = new Map<SubjectId, ChapterItem[]>();
    for (const s of SUBJECTS) {
      map.set(
        s.id,
        allChapters
          .filter((c) => c.subject_id === s.id)
          .sort((a, b) => a.chapter_number - b.chapter_number)
      );
    }
    return map;
  }, [allChapters]);

  const readyItems = useMemo(
    () => queue.filter((q) => q.status === 'ready' || q.status === 'failed'),
    [queue]
  );
  const succeededItems = useMemo(() => queue.filter((q) => q.status === 'success'), [queue]);
  const failedItems = useMemo(() => queue.filter((q) => q.status === 'failed'), [queue]);

  const enqueueUrls = (
    entries: {
      url: string;
      subject?: SubjectId;
      contentType?: CmsPdfContentType;
      title?: string;
      source?: string;
    }[]
  ) => {
    const newItems: UrlQueueItem[] = entries
      .map((entry): UrlQueueItem | null => {
        const cleanUrl = entry.url.trim();
        if (!cleanUrl) return null;
        let urlFileName = 'imported.pdf';
        try {
          const parsed = new URL(cleanUrl);
          urlFileName = decodeURIComponent(parsed.pathname.split('/').pop() || 'imported.pdf');
        } catch {
          urlFileName = cleanUrl.split('/').pop() || 'imported.pdf';
        }
        const inferred = inferPdfMetadataFromFilename({
          fileName: urlFileName,
          defaultSubject: entry.subject || defaultSubject,
          defaultContentType: entry.contentType || defaultContentType,
          allChapters,
          isPremium: defaultIsPremium,
        });
        return {
          localId: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
          url: cleanUrl,
          subject: entry.subject || inferred.subject,
          chapterId: entry.contentType === 'syllabus' || entry.contentType === 'model_paper' ? '' : inferred.chapterId,
          contentType: entry.contentType || inferred.contentType,
          title: entry.title || inferred.title,
          source: entry.source || cleanUrl,
          isPremium: defaultIsPremium,
          published: defaultPublished,
          allowDuplicate: false,
          status: 'ready',
          progress: 0,
          errorText: '',
          firestoreSynced: false,
        };
      })
      .filter((x): x is UrlQueueItem => x !== null);

    if (newItems.length > 0) {
      setQueue((prev) => [...prev, ...newItems]);
    }
  };

  const handleAddUrlsFromText = () => {
    const lines = urlInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) return;
    enqueueUrls(lines.map((url) => ({ url })));
    setUrlInput('');
  };

  const updateItem = (localId: string, patch: Partial<UrlQueueItem>) => {
    setQueue((prev) => prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item)));
  };

  const removeItem = (localId: string) => {
    setQueue((prev) => prev.filter((item) => item.localId !== localId));
  };

  const importOne = async (item: UrlQueueItem): Promise<boolean> => {
    updateItem(item.localId, { status: 'importing', progress: 25, errorText: '' });
    try {
      const subChapters = chaptersBySubject.get(item.subject) || [];
      const selectedChapterObj = subChapters.find((c) => String(c.id) === item.chapterId);

      const res = await apiRequest<{ pdf: CmsPdfItem; imported_from_url: string }>(
        '/api/admin/pdfs/import-url',
        {
          method: 'POST',
          body: JSON.stringify({
            url: item.url,
            title: item.title.trim(),
            subject: item.subject,
            chapter_id: item.chapterId ? Number(item.chapterId) : null,
            chapter: selectedChapterObj ? selectedChapterObj.title_hi : '',
            content_type: item.contentType,
            source: item.source.slice(0, 300),
            verified: true,
            is_premium: item.isPremium,
            published: item.published,
            allow_duplicate: item.allowDuplicate,
          }),
        }
      );

      let firestoreSynced = false;
      let firestoreError: string | undefined;
      if (firebaseAdminLinked && res.pdf) {
        updateItem(item.localId, { progress: 85 });
        const resolvedPdfUrl =
          res.pdf.storage_url ||
          (res.pdf.pdf_filename
            ? `${window.location.origin}/api/pdfs/${res.pdf.pdf_filename}?mode=view`
            : undefined);
        try {
          await syncCmsPdfToFirestore(res.pdf.id, {
            title: res.pdf.title,
            description: res.pdf.description,
            subject: res.pdf.subject,
            chapterId: res.pdf.chapter_id,
            chapter: res.pdf.chapter,
            examYear: res.pdf.exam_year,
            contentType: res.pdf.content_type,
            storageProvider: res.pdf.storage_provider,
            pdfFilename: res.pdf.pdf_filename,
            pdfOriginalName: res.pdf.pdf_original_name,
            storagePath: res.pdf.storage_path,
            storageUrl: resolvedPdfUrl,
            fileSizeBytes: res.pdf.file_size_bytes,
            fileHash: res.pdf.file_hash,
            source: res.pdf.source,
            verified: res.pdf.verified,
            published: res.pdf.published,
            isPremium: res.pdf.is_premium === 1,
          });
          firestoreSynced = true;
        } catch (fsErr: any) {
          firestoreError = fsErr?.message || String(fsErr);
        }
      }

      updateItem(item.localId, {
        status: 'success',
        progress: 100,
        savedPdf: res.pdf,
        firestoreSynced,
        firestoreError,
      });
      return true;
    } catch (err: any) {
      updateItem(item.localId, {
        status: 'failed',
        progress: 0,
        errorText: err?.message || t(lang, 'URL आयात विफल रहा।', 'URL import failed.'),
      });
      return false;
    }
  };

  const handleRunImport = async (onlyFailed = false) => {
    const targets = queue.filter((q) => (onlyFailed ? q.status === 'failed' : q.status === 'ready' || q.status === 'failed'));
    if (targets.length === 0) return;
    setImporting(true);
    let okCount = 0;
    let failCount = 0;
    for (const item of targets) {
      const ok = await importOne(item);
      if (ok) okCount += 1;
      else failCount += 1;
    }
    setImporting(false);
    if (okCount > 0) onImportComplete();
    onFeedback({
      type: failCount === 0 ? 'success' : 'error',
      text: t(
        lang,
        `URL आयात परिणाम: ${okCount} सफल, ${failCount} विफल।`,
        `URL import completed: ${okCount} succeeded, ${failCount} failed.`
      ),
    });
  };

  return (
    <div id="admin-url-pdf-importer" className="space-y-5 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-5 sm:p-6">
      <div className="flex flex-col gap-2 border-b border-[#1E3766] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-[#F4F1E8] sm:text-lg">
            <Globe className="h-5 w-5 text-[#E8BE59]" />
            <span>{t(lang, 'PDF URL से सीधे आयात (Single / Batch PDF URL Import)', 'Import PDFs from Direct PDF URL (Single or Batch)')}</span>
          </h2>
          <p className="mt-1 text-xs text-[#C7C4B8]">
            {t(
              lang,
              'किसी भी कानूनी रूप से अधिकृत .pdf URL (जैसे UPMSP / NCERT / SCERT) को पेस्ट करें। सर्वर स्वतः %PDF- हेडर सत्यापित कर सुरक्षित फाइल सेव करता है और Firestore में URL व मेटाडेटा सिंक करता है।',
              'Paste one or more direct authorized .pdf URLs. The server verifies genuine %PDF- headers, saves valid files securely, and syncs metadata & download URLs to Firestore.'
            )}
          </p>
        </div>
      </div>

      {/* Default Options */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1">
          <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'डिफ़ॉल्ट विषय', 'Default Subject')}</span>
          <select
            value={defaultSubject}
            onChange={(e) => setDefaultSubject(e.target.value as SubjectId | 'auto')}
            disabled={importing}
            className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
          >
            <option value="auto">{t(lang, 'Auto-Detect (सभी 6 विषय)', 'Auto-Detect (All 6 Subjects)')}</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(lang, s.name_hi, s.name_en)}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'डिफ़ॉल्ट प्रकार', 'Default Content Type')}</span>
          <select
            value={defaultContentType}
            onChange={(e) => setDefaultContentType(e.target.value as CmsPdfContentType)}
            disabled={importing}
            className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
          >
            {CONTENT_TYPES.map((ct) => (
              <option key={ct.id} value={ct.id}>
                {t(lang, ct.hi, ct.en)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-h-[42px] cursor-pointer items-center gap-2 self-end rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#C7C4B8]">
          <input
            type="checkbox"
            checked={defaultPublished}
            onChange={(e) => setDefaultPublished(e.target.checked)}
            disabled={importing}
            className="h-4 w-4 accent-[#D9A93E]"
          />
          <span>{t(lang, 'तुरंत प्रकाशित करें (Publish)', 'Publish Immediately')}</span>
        </label>

        <label className="flex min-h-[42px] cursor-pointer items-center gap-2 self-end rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#C7C4B8]">
          <input
            type="checkbox"
            checked={defaultIsPremium}
            onChange={(e) => setDefaultIsPremium(e.target.checked)}
            disabled={importing}
            className="h-4 w-4 accent-[#D9A93E]"
          />
          <span>{t(lang, '₹49 प्रीमियम चिह्नित करें', 'Mark Premium ₹49')}</span>
        </label>
      </div>

      {/* Official UPMSP Quick-Add Presets + Official Textbook Portal Reference */}
      <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-xs font-bold text-[#F6DC8C]">
            <Sparkles className="h-4 w-4 text-[#E8BE59]" />
            <span>{t(lang, 'आधिकारिक UPMSP कक्षा 10 PDF त्वरित आयात (सभी 6 विषय)', 'Official UPMSP Class 10 Quick-Import (All 6 Subjects)')}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={() =>
                enqueueUrls(
                  OFFICIAL_UPMSP_SYLLABUS_URLS.map((item) => ({
                    ...item,
                    contentType: 'syllabus',
                    source: 'UPMSP Official (upmsp.edu.in)',
                  }))
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
            >
              <span>{t(lang, '+ 6 UPMSP पाठ्यक्रम PDF जोड़ें', '+ Add 6 Official Syllabus PDFs')}</span>
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() =>
                enqueueUrls(
                  OFFICIAL_UPMSP_MODEL_URLS.map((item) => ({
                    ...item,
                    contentType: 'model_paper',
                    source: 'UPMSP Official (upmsp.edu.in)',
                  }))
                )
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
            >
              <span>{t(lang, '+ 6 UPMSP मॉडल पेपर PDF जोड़ें', '+ Add 6 Official Model Papers')}</span>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#959BB0]">
          <span>{t(lang, 'आधिकारिक पाठ्यपुस्तक स्रोत:', 'Official Textbook Sources:')}</span>
          <a
            href="https://ncert.nic.in/textbook.php"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#E8BE59] hover:underline"
          >
            <span>NCERT Textbooks Portal</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://epathshala.ncert.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#E8BE59] hover:underline"
          >
            <span>ePathshala NCERT</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <a
            href="https://www.upmsp.edu.in/Board_Syllabus.aspx"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#E8BE59] hover:underline"
          >
            <span>UPMSP Syllabus Portal</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Paste Single or Batch PDF URLs */}
      <div className="space-y-2.5">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, 'PDF URLs पेस्ट करें (एक पंक्ति में एक सीधा .pdf लिंक)', 'Paste PDF URLs (One direct .pdf HTTPS URL per line)')}
          </span>
          <textarea
            rows={4}
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            disabled={importing}
            placeholder={`https://www.upmsp.edu.in/Downloads/Syllabus/Class10/928-Maths-Class-10.pdf\nhttps://example.org/class10_science_ch1.pdf`}
            className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
          />
        </label>
        <button
          type="button"
          disabled={importing || !urlInput.trim()}
          onClick={handleAddUrlsFromText}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#071124] px-4 text-xs font-bold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-50"
        >
          <span>{t(lang, 'URL कतार में जोड़ें (Add URLs to Queue)', 'Add URLs to Import Queue')}</span>
        </button>
      </div>

      {/* Queue List */}
      {queue.length > 0 && (
        <div className="space-y-3 border-t border-[#1E3766] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#F6DC8C]">
              {t(lang, `आयात कतार (${queue.length}) · ${readyItems.length} लंबित · ${succeededItems.length} सफल · ${failedItems.length} विफल`, `Import Queue (${queue.length}) · ${readyItems.length} Pending · ${succeededItems.length} Succeeded · ${failedItems.length} Failed`)}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {failedItems.length > 0 && (
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => void handleRunImport(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-950/30 px-3 text-xs font-semibold text-amber-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t(lang, `विफल पुनः प्रयास करें (${failedItems.length})`, `Retry Failed (${failedItems.length})`)}</span>
                </button>
              )}
              <button
                type="button"
                disabled={importing || readyItems.length === 0}
                onClick={() => void handleRunImport(false)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}
                <span>
                  {importing
                    ? t(lang, 'URL आयात चल रहा है...', 'Importing PDFs...')
                    : t(lang, `सभी URL आयात करें (${readyItems.length})`, `Import All URLs (${readyItems.length})`)}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
            {queue.map((item) => {
              const subChapters = chaptersBySubject.get(item.subject) || [];
              const subjectMeta = SUBJECT_MAP[item.subject];
              return (
                <div
                  key={item.localId}
                  className={`rounded-xl border p-3.5 text-xs ${
                    item.status === 'success'
                      ? 'border-emerald-500/40 bg-emerald-950/15'
                      : item.status === 'failed'
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : 'border-[#1E3766] bg-[#071124]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-mono text-[11px] text-[#E8BE59]">{item.url}</p>
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
                        <FolderTree className="h-3 w-3" />
                        <span>{t(lang, subjectMeta.name_hi, subjectMeta.name_en)}</span>
                      </p>
                    </div>
                    {item.status !== 'importing' && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.localId)}
                        className="rounded-lg border border-[#1E3766] p-1.5 text-[#959BB0] hover:text-rose-300"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {item.status !== 'success' && (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => updateItem(item.localId, { title: e.target.value })}
                        disabled={importing}
                        placeholder={t(lang, 'शीर्षक', 'Title')}
                        className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 py-1.5 text-xs text-[#F4F1E8]"
                      />
                      <select
                        value={item.subject}
                        onChange={(e) => updateItem(item.localId, { subject: e.target.value as SubjectId, chapterId: '' })}
                        disabled={importing}
                        className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-2 py-1.5 text-xs text-[#F4F1E8]"
                      >
                        {SUBJECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {t(lang, s.name_hi, s.name_en)}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.chapterId}
                        onChange={(e) => updateItem(item.localId, { chapterId: e.target.value })}
                        disabled={importing}
                        className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-2 py-1.5 text-xs text-[#F4F1E8]"
                      >
                        <option value="">{t(lang, 'संपूर्ण विषय / Complete', 'Full Subject / Complete')}</option>
                        {subChapters.map((ch) => (
                          <option key={ch.id} value={String(ch.id)}>
                            {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.contentType}
                        onChange={(e) => updateItem(item.localId, { contentType: e.target.value as CmsPdfContentType })}
                        disabled={importing}
                        className="rounded-lg border border-[#1E3766] bg-[#0B1830] px-2 py-1.5 text-xs text-[#F4F1E8]"
                      >
                        {CONTENT_TYPES.map((ct) => (
                          <option key={ct.id} value={ct.id}>
                            {t(lang, ct.hi, ct.en)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {item.status === 'importing' && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#102347]">
                      <div className="h-full bg-[#D9A93E] transition-all" style={{ width: `${item.progress}%` }} />
                    </div>
                  )}

                  {item.status === 'success' && item.savedPdf && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-emerald-200">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        <span>
                          {item.savedPdf.title} · {formatFileSize(item.savedPdf.file_size_bytes)}
                          {item.firestoreSynced ? ' · Firestore Synced' : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPdf({
                            filename: item.savedPdf!.pdf_filename || '',
                            externalUrl: item.savedPdf!.storage_provider === 'firebase' ? item.savedPdf!.storage_url : null,
                            title: item.savedPdf!.title,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-500/40 bg-[#0B1830] px-2.5 text-xs font-semibold text-emerald-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t(lang, 'प्रीव्यू / पढ़ें', 'Verify & Open')}</span>
                      </button>
                    </div>
                  )}

                  {item.status === 'failed' && (
                    <div className="mt-2 flex items-start gap-1.5 text-rose-200">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                      <span>{item.errorText}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!firebaseAdminLinked && (
        <p className="inline-flex items-center gap-1.5 text-[11px] text-[#959BB0]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#E8BE59]" />
          <span>
            {t(
              lang,
              'टिप: ऊपर "Firebase क्लाउड लिंक करें" से लॉगिन रखने पर हर आयातित PDF का लिंक व विवरण Firestore (cmsPdfs) में भी सेव होगा।',
              'Tip: Linking Owner Google via "Link Firebase Cloud" above ensures imported PDF metadata & URLs are also mirrored in Firestore (cmsPdfs).'
            )}
          </span>
        </p>
      )}
    </div>
  );
}
