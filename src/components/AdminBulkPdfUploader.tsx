import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Eye,
  FileText,
  FolderTree,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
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
import {
  computeFileSha256,
  formatFileSize,
  uploadFormDataWithProgress,
  uploadPdfToFirebaseStorage,
  validatePdfFileClient,
  type FirebaseStorageStatus,
} from '../lib/firebaseStorage.ts';
import { syncCmsPdfToFirestore } from '../lib/firestoreSync.ts';
import { inferPdfMetadataFromFilename } from '../lib/pdfBatchOrganizer.ts';
import { uploadFileDirectToSupabase } from '../lib/supabaseDirectUpload.ts';

export type BatchItemStatus = 'ready' | 'invalid' | 'uploading' | 'success' | 'failed';

export interface BulkQueueItem {
  localId: string;
  file: File;
  fileSizeBytes: number;
  fileHash: string;
  subject: SubjectId;
  chapterId: string;
  contentType: CmsPdfContentType;
  title: string;
  isPremium: boolean;
  published: boolean;
  allowDuplicate: boolean;
  duplicateTitle?: string;
  status: BatchItemStatus;
  progress: number;
  stageText: string;
  errorText: string;
  firestoreSynced: boolean;
  firestoreError?: string;
  savedPdf?: CmsPdfItem;
}

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  storageStatus: FirebaseStorageStatus | null;
  firebaseAdminLinked: boolean;
  presetSubject?: SubjectId | 'auto';
  presetContentType?: CmsPdfContentType;
  presetNonce?: number;
  onRequestGoogleAdminLink?: () => void;
  onPreviewPdf: (pdf: { filename: string; title: string; externalUrl?: string | null }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onBatchComplete: () => void;
}

const CONTENT_TYPES: { id: CmsPdfContentType; hi: string; en: string }[] = [
  { id: 'book', hi: 'पाठ्यपुस्तक / अध्याय बुक PDF', en: 'Textbook / Chapter Book PDF' },
  { id: 'notes', hi: 'अध्याय नोट्स PDF', en: 'Chapter Notes PDF' },
  { id: 'pyq', hi: 'पिछले वर्ष प्रश्नपत्र (PYQ PDF)', en: 'Previous Year Questions (PYQ)' },
  { id: 'board_paper', hi: 'बोर्ड पेपर PDF', en: 'Board Question Paper PDF' },
  { id: 'model_paper', hi: 'मॉडल पेपर PDF', en: 'Model Paper PDF' },
  { id: 'practice_sheet', hi: 'अभ्यास सेट PDF', en: 'Practice Sheet PDF' },
  { id: 'syllabus', hi: 'पाठ्यक्रम PDF', en: 'Syllabus PDF' },
];

export function AdminBulkPdfUploader({
  lang,
  allChapters,
  storageStatus,
  firebaseAdminLinked,
  presetSubject,
  presetContentType,
  presetNonce = 0,
  onRequestGoogleAdminLink,
  onPreviewPdf,
  onFeedback,
  onBatchComplete,
}: Props) {
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const [defaultSubject, setDefaultSubject] = useState<SubjectId | 'auto'>(presetSubject || 'auto');
  const [defaultContentType, setDefaultContentType] = useState<CmsPdfContentType>(presetContentType || 'book');
  const [defaultIsPremium, setDefaultIsPremium] = useState(false);
  const [defaultPublished, setDefaultPublished] = useState(true);
  const [storageTarget, setStorageTarget] = useState<'server' | 'firebase'>(
    storageStatus?.enabled && firebaseAdminLinked ? 'firebase' : 'server'
  );
  const [queue, setQueue] = useState<BulkQueueItem[]>([]);
  const [preparingFiles, setPreparingFiles] = useState(false);
  const [isUploadingBatch, setIsUploadingBatch] = useState(false);

  useEffect(() => {
    if (presetNonce > 0) {
      if (presetSubject) setDefaultSubject(presetSubject);
      if (presetContentType) setDefaultContentType(presetContentType);
      setDefaultPublished(true);
    }
  }, [presetNonce, presetSubject, presetContentType]);

  const effectiveStorageTarget: 'server' | 'firebase' =
    storageTarget === 'firebase' && storageStatus?.enabled ? 'firebase' : storageTarget;

  const readyItems = useMemo(
    () => queue.filter((q) => q.status === 'ready' || q.status === 'failed'),
    [queue]
  );
  const succeededItems = useMemo(() => queue.filter((q) => q.status === 'success'), [queue]);
  const failedItems = useMemo(
    () => queue.filter((q) => q.status === 'failed' || q.status === 'invalid'),
    [queue]
  );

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

  const handleSelectMultipleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setPreparingFiles(true);
    const files = Array.from(fileList);
    const nextItems: BulkQueueItem[] = [];

    for (const file of files) {
      const localId = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const inferred = inferPdfMetadataFromFilename({
        fileName: file.name,
        defaultSubject,
        defaultContentType,
        allChapters,
        isPremium: defaultIsPremium,
      });

      const validation = await validatePdfFileClient(file);
      if (!validation.valid) {
        nextItems.push({
          localId,
          file,
          fileSizeBytes: file.size,
          fileHash: '',
          subject: inferred.subject,
          chapterId: inferred.chapterId,
          contentType: inferred.contentType,
          title: inferred.title,
          isPremium: defaultIsPremium,
          published: defaultPublished,
          allowDuplicate: false,
          status: 'invalid',
          progress: 0,
          stageText: t(lang, 'अमान्य फ़ाइल', 'Invalid File'),
          errorText: t(lang, validation.errorHi || 'अमान्य PDF फ़ाइल।', validation.errorEn || 'Invalid PDF file.'),
          firestoreSynced: false,
        });
        continue;
      }

      let hash = '';
      let duplicateTitle: string | undefined;
      try {
        hash = await computeFileSha256(file);
        const dupRes = await apiRequest<{
          isDuplicate: boolean;
          existing: { title: string } | null;
        }>('/api/admin/pdfs/check-duplicate', {
          method: 'POST',
          body: JSON.stringify({
            file_hash: hash,
            original_name: file.name,
            subject: inferred.subject,
            content_type: inferred.contentType,
            exclude_id: 0,
          }),
        });
        if (dupRes.isDuplicate && dupRes.existing) {
          duplicateTitle = dupRes.existing.title;
        }
      } catch {
        // server enforces duplicate check during upload
      }

      nextItems.push({
        localId,
        file,
        fileSizeBytes: file.size,
        fileHash: hash,
        subject: inferred.subject,
        chapterId: inferred.chapterId,
        contentType: inferred.contentType,
        title: inferred.title,
        isPremium: defaultIsPremium,
        published: defaultPublished,
        allowDuplicate: false,
        duplicateTitle,
        status: 'ready',
        progress: 0,
        stageText: t(lang, 'अपलोड के लिए तैयार', 'Ready to Upload'),
        errorText: '',
        firestoreSynced: false,
      });
    }

    setQueue((prev) => [...prev, ...nextItems]);
    if (bulkInputRef.current) bulkInputRef.current.value = '';
    setPreparingFiles(false);
  };

  const updateItem = (localId: string, patch: Partial<BulkQueueItem>) => {
    setQueue((prev) => prev.map((it) => (it.localId === localId ? { ...it, ...patch } : it)));
  };

  const removeItem = (localId: string) => {
    setQueue((prev) => prev.filter((it) => it.localId !== localId));
  };

  const applySubjectToAllPending = (subj: SubjectId) => {
    setDefaultSubject(subj);
    setQueue((prev) =>
      prev.map((it) => {
        if (it.status !== 'ready' && it.status !== 'failed') return it;
        const reInferred = inferPdfMetadataFromFilename({
          fileName: it.file.name,
          defaultSubject: subj,
          defaultContentType: it.contentType,
          allChapters,
          isPremium: it.isPremium,
        });
        return {
          ...it,
          subject: subj,
          chapterId: reInferred.chapterId,
          title: reInferred.title,
        };
      })
    );
  };

  const uploadSingleQueueItem = async (item: BulkQueueItem): Promise<boolean> => {
    if (!item.title || item.title.trim().length < 3) {
      updateItem(item.localId, {
        status: 'failed',
        progress: 0,
        stageText: t(lang, 'विफल', 'Failed'),
        errorText: t(lang, 'शीर्षक कम से कम 3 अक्षरों का होना चाहिए।', 'Title must be at least 3 characters.'),
      });
      return false;
    }

    if (effectiveStorageTarget === 'firebase') {
      if (!storageStatus?.enabled) {
        updateItem(item.localId, {
          status: 'failed',
          progress: 0,
          stageText: t(lang, 'Firebase Storage 404', 'Firebase Storage 404'),
          errorText:
            storageStatus?.detail ||
            t(
              lang,
              'Firebase Storage बकेट अभी Console में सक्षम नहीं है (HTTP 404)।',
              'Firebase Storage bucket is not enabled yet in Firebase Console (HTTP 404).'
            ),
        });
        return false;
      }
      if (!firebaseAdminLinked) {
        updateItem(item.localId, {
          status: 'failed',
          progress: 0,
          stageText: t(lang, 'Google लिंक आवश्यक', 'Admin Link Required'),
          errorText: t(
            lang,
            'Firebase Storage अपलोड हेतु पहले "Firebase क्लाउड लिंक करें" से साइन-इन करें।',
            'Link Owner Google account via "Link Firebase Cloud" before Firebase Storage upload.'
          ),
        });
        return false;
      }
    }

    updateItem(item.localId, {
      status: 'uploading',
      progress: 5,
      stageText:
        effectiveStorageTarget === 'firebase'
          ? t(lang, 'Firebase Storage अपलोड...', 'Uploading to Firebase Storage...')
          : t(lang, 'सर्वर अपलोड...', 'Uploading PDF...'),
      errorText: '',
    });

    try {
      const subChs = chaptersBySubject.get(item.subject) || [];
      const selectedChapter = subChs.find((c) => String(c.id) === item.chapterId);
      const chapterLabel = selectedChapter ? selectedChapter.title_hi : '';
      let savedPdf: CmsPdfItem;

      if (effectiveStorageTarget === 'firebase') {
        const { storagePath, downloadUrl } = await uploadPdfToFirebaseStorage({
          file: item.file,
          subject: item.subject,
          contentType: item.contentType,
          isPremium: item.isPremium,
          onProgress: (pct) =>
            updateItem(item.localId, {
              progress: Math.min(88, pct),
              stageText: t(lang, `Firebase अपलोड ${pct}%`, `Firebase Upload ${pct}%`),
            }),
        });

        updateItem(item.localId, {
          progress: 92,
          stageText: t(lang, 'मेटाडेटा सेव...', 'Saving metadata...'),
        });

        const res = await apiRequest<{ pdf: CmsPdfItem }>('/api/admin/pdfs', {
          method: 'POST',
          body: JSON.stringify({
            title: item.title.trim(),
            description: `${SUBJECT_MAP[item.subject]?.name_hi || item.subject}${chapterLabel ? ` — ${chapterLabel}` : ' (Complete Book)'}`,
            subject: item.subject,
            chapter_id: item.chapterId ? Number(item.chapterId) : null,
            chapter: chapterLabel,
            content_type: item.contentType,
            storage_provider: 'firebase',
            storage_path: storagePath,
            storage_url: downloadUrl,
            pdf_original_name: item.file.name,
            file_size_bytes: item.file.size,
            file_hash: item.fileHash || (await computeFileSha256(item.file)),
            source: 'UPMSP Official / MR, RITESH BABU',
            verified: true,
            is_premium: item.isPremium,
            published: item.published,
            allow_duplicate: item.allowDuplicate,
          }),
        });
        savedPdf = res.pdf;
      } else {
        const up = await uploadFileDirectToSupabase({
          file: item.file,
          kind: 'pdf',
          folder: `${item.subject}-${item.contentType}`,
          onProgress: (st) =>
            updateItem(item.localId, {
              progress: Math.min(92, st.percent),
              stageText: st.resuming
                ? t(lang, `${st.percent}% से फिर चालू`, `Resuming ${st.percent}%`)
                : t(lang, `अपलोड ${st.percent}%`, `Uploading ${st.percent}%`),
            }),
        });
        const res = await apiRequest<{ pdf: CmsPdfItem }>('/api/admin/pdfs', {
          method: 'POST',
          body: JSON.stringify({
            title: item.title.trim(),
            description: `${SUBJECT_MAP[item.subject]?.name_hi || item.subject}${chapterLabel ? ` — ${chapterLabel}` : ' (Complete Book)'}`,
            subject: item.subject,
            chapter_id: item.chapterId ? Number(item.chapterId) : null,
            chapter: chapterLabel,
            content_type: item.contentType,
            storage_provider: up.provider,
            storage_path: up.provider === 'supabase' ? up.objectPath : undefined,
            storage_url: up.provider === 'supabase' ? up.publicUrl : undefined,
            uploaded_filename: up.provider === 'server' ? (up.filename || up.objectPath) : undefined,
            pdf_original_name: up.originalName,
            file_size_bytes: up.sizeBytes,
            file_hash: up.fileHash || item.fileHash || undefined,
            source: 'UPMSP Official / MR, RITESH BABU',
            verified: true,
            is_premium: item.isPremium,
            published: item.published,
            allow_duplicate: item.allowDuplicate,
          }),
        });
        savedPdf = res.pdf;
      }

      let firestoreSynced = false;
      let firestoreError: string | undefined;
      if (firebaseAdminLinked && savedPdf) {
        updateItem(item.localId, {
          progress: 96,
          stageText: t(lang, 'Firestore सिंक...', 'Syncing Firestore...'),
        });
        const resolvedUrl =
          savedPdf.storage_url ||
          (savedPdf.pdf_filename
            ? `${window.location.origin}/api/pdfs/${savedPdf.pdf_filename}?mode=view`
            : undefined);
        try {
          await syncCmsPdfToFirestore(savedPdf.id, {
            title: savedPdf.title,
            description: savedPdf.description,
            subject: savedPdf.subject,
            chapterId: savedPdf.chapter_id,
            chapter: savedPdf.chapter,
            examYear: savedPdf.exam_year,
            contentType: savedPdf.content_type,
            storageProvider: savedPdf.storage_provider,
            pdfFilename: savedPdf.pdf_filename,
            pdfOriginalName: savedPdf.pdf_original_name,
            storagePath: savedPdf.storage_path,
            storageUrl: resolvedUrl,
            fileSizeBytes: savedPdf.file_size_bytes,
            fileHash: savedPdf.file_hash,
            source: savedPdf.source,
            verified: savedPdf.verified,
            published: savedPdf.published,
            isPremium: savedPdf.is_premium === 1,
          });
          firestoreSynced = true;
        } catch (fsErr: any) {
          firestoreError = fsErr?.message || String(fsErr);
        }
      }

      updateItem(item.localId, {
        status: 'success',
        progress: 100,
        stageText: firestoreSynced
          ? t(lang, 'सफल + Firestore सिंक', 'Uploaded + Firestore Synced')
          : t(lang, 'सफल अपलोड', 'Uploaded'),
        savedPdf,
        firestoreSynced,
        firestoreError,
      });
      return true;
    } catch (err: any) {
      const codePrefix = err?.code ? `[${err.code}] ` : '';
      updateItem(item.localId, {
        status: 'failed',
        progress: 0,
        stageText: t(lang, 'अपलोड विफल', 'Upload Failed'),
        errorText: `${codePrefix}${err?.message || t(lang, 'अज्ञात त्रुटि', 'Unknown upload error')}`,
      });
      return false;
    }
  };

  const handleRunBatch = async (onlyFailed = false) => {
    const targets = queue.filter((it) =>
      onlyFailed ? it.status === 'failed' : it.status === 'ready' || it.status === 'failed'
    );
    if (targets.length === 0) return;

    setIsUploadingBatch(true);
    onFeedback(null);

    let successCount = 0;
    let failCount = 0;

    // Upload 2 files concurrently on mobile-friendly queue
    const concurrency = 2;
    let cursor = 0;
    const worker = async () => {
      while (cursor < targets.length) {
        const current = targets[cursor];
        cursor += 1;
        const ok = await uploadSingleQueueItem(current);
        if (ok) successCount += 1;
        else failCount += 1;
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));

    setIsUploadingBatch(false);
    onBatchComplete();

    if (failCount === 0) {
      onFeedback({
        type: 'success',
        text: t(
          lang,
          `बैच अपलोड पूर्ण: सभी ${successCount} PDF फाइलें सफलतापूर्वक अपलोड हो गईं।`,
          `Batch upload complete: All ${successCount} PDFs uploaded successfully.`
        ),
      });
    } else {
      onFeedback({
        type: 'error',
        text: t(
          lang,
          `बैच परिणाम: ${successCount} सफल, ${failCount} विफल। नीचे "विफल अपलोड" सूची में कारण देखें।`,
          `Batch finished: ${successCount} succeeded, ${failCount} failed. Review exact errors in the Failed Uploads list below.`
        ),
      });
    }
  };

  const overallPercent = useMemo(() => {
    const uploadable = queue.filter((q) => q.status !== 'invalid');
    if (uploadable.length === 0) return 0;
    const sum = uploadable.reduce((acc, it) => acc + (it.status === 'success' ? 100 : it.progress), 0);
    return Math.round(sum / uploadable.length);
  }, [queue]);

  return (
    <section
      id="admin-bulk-pdf-uploader"
      className="space-y-5 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2 border-b border-[#1E3766] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E8BE59]">
            <FolderTree className="h-3.5 w-3.5" />
            {t(lang, 'Android मल्टी-फाइल बुक अपलोड स्टूडियो', 'Android Batch Book & PDF Upload Studio')}
          </span>
          <h2 className="mt-1 text-lg font-bold text-[#F4F1E8]">
            {t(
              lang,
              'सभी 6 विषयों के लिए एक साथ अनेक PDF अपलोड करें (Bulk Upload)',
              'Multiple PDF Bulk Upload for All 6 UP Board Subjects'
            )}
          </h2>
          <p className="mt-0.5 text-xs text-[#C7C4B8]">
            {t(
              lang,
              'Android फ़ोन स्टोरेज से एक साथ कई किताबें/अध्याय PDF चुनें — सिस्टम फ़ाइल नाम से विषय व अध्याय स्वतः पहचान लेगा।',
              'Pick multiple book/chapter PDFs from Android phone storage — filenames auto-organize by Subject and UPMSP Chapter.'
            )}
          </p>
        </div>

        {queue.length > 0 && (
          <button
            type="button"
            disabled={isUploadingBatch}
            onClick={() => setQueue([])}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-50 self-start sm:self-auto"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t(lang, 'कतार साफ़ करें', 'Clear Queue')}</span>
          </button>
        )}
      </div>

      {/* Batch Configuration Controls */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, '1. विषय चुनें (या Auto-Detect)', '1. Select Subject (or Auto-Detect)')}
          </span>
          <select
            value={defaultSubject}
            onChange={(e) => {
              const val = e.target.value as SubjectId | 'auto';
              setDefaultSubject(val);
              if (val !== 'auto' && queue.length > 0) {
                applySubjectToAllPending(val);
              }
            }}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="auto">
              {t(lang, 'सभी 6 विषय (फ़ाइल नाम से स्वतः पहचानें)', 'Auto-Detect Across All 6 Subjects')}
            </option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(lang, s.name_hi, s.name_en)} ({s.code})
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, '2. डिफ़ॉल्ट प्रकार (Content Type)', '2. Default Content Type')}
          </span>
          <select
            value={defaultContentType}
            onChange={(e) => setDefaultContentType(e.target.value as CmsPdfContentType)}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            {CONTENT_TYPES.map((ct) => (
              <option key={ct.id} value={ct.id}>
                {t(lang, ct.hi, ct.en)}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, '3. स्टोरेज गंतव्य (Destination)', '3. Upload Destination')}
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setStorageTarget('server')}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${
                storageTarget === 'server'
                  ? 'border-[#D9A93E] bg-[#071124] text-[#F6DC8C]'
                  : 'border-[#1E3766] bg-[#071124]/60 text-[#959BB0]'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>Server</span>
            </button>
            <button
              type="button"
              onClick={() => setStorageTarget('firebase')}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold ${
                storageTarget === 'firebase'
                  ? storageStatus?.enabled
                    ? 'border-emerald-400 bg-emerald-950/30 text-emerald-200'
                    : 'border-rose-400/70 bg-rose-950/30 text-rose-200'
                  : 'border-[#1E3766] bg-[#071124]/60 text-[#959BB0]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>Firebase</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col justify-end gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={defaultPublished}
              onChange={(e) => setDefaultPublished(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
            <span className="font-semibold text-emerald-300">
              {t(lang, 'तुरंत प्रकाशित (Publish)', 'Publish Immediately')}
            </span>
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={defaultIsPremium}
              onChange={(e) => setDefaultIsPremium(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span className="font-semibold text-[#F6DC8C]">
              {t(lang, 'प्रीमीयम ₹49 लॉक', 'Premium ₹49 Only')}
            </span>
          </label>
        </div>
      </div>

      {/* Warning if Firebase Storage selected while bucket is 404 or Google not linked */}
      {storageTarget === 'firebase' && (!storageStatus?.enabled || !firebaseAdminLinked) && (
        <div className="flex flex-col gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>
              {!storageStatus?.enabled
                ? t(
                    lang,
                    `Firebase Storage बकेट "${storageStatus?.bucket}" अभी Console में नहीं बना है (HTTP 404)। यदि आप इसी पर चलाएंगे तो प्रत्येक फ़ाइल विफल (Failed) दिखेगी, या अभी तुरंत अपलोड के लिए "Server" चुनें।`,
                    `Firebase Storage bucket "${storageStatus?.bucket}" is not created yet (HTTP 404). Uploading directly to Firebase will fail with real 404 errors until enabled in Console, or select "Server" for immediate uploads.`
                  )
                : t(
                    lang,
                    'Firebase Storage व Firestore में सेव करने हेतु Google Admin खाता लिंक करें।',
                    'Link Owner Google account to upload directly to Firebase Storage & Firestore.'
                  )}
            </span>
          </div>
          {!firebaseAdminLinked && onRequestGoogleAdminLink && (
            <button
              type="button"
              onClick={onRequestGoogleAdminLink}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{t(lang, 'Firebase लिंक करें', 'Link Firebase')}</span>
            </button>
          )}
        </div>
      )}

      {/* Large Android Multiple PDF Picker Button */}
      <div className="rounded-2xl border-2 border-dashed border-[#D9A93E]/60 bg-[#071124] p-5 text-center">
        <label className="mx-auto flex min-h-[56px] max-w-md cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#D9A93E] px-5 py-3 text-sm font-bold text-[#071124] shadow-md transition-colors hover:bg-[#E8BE59] active:scale-[0.99]">
          {preparingFiles ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
          <span>
            {preparingFiles
              ? t(lang, 'फ़ाइलें पढ़ी जा रही हैं...', 'Validating selected PDFs...')
              : t(lang, 'एक साथ अनेक PDF चुनें (Multiple PDF Upload)', 'Multiple PDF Upload (Pick from Phone)')}
          </span>
          <input
            ref={bulkInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            disabled={isUploadingBatch || preparingFiles}
            onChange={(e) => void handleSelectMultipleFiles(e.target.files)}
            className="sr-only"
          />
        </label>
        <p className="mt-2.5 text-[11px] text-[#959BB0]">
          {t(
            lang,
            'सुझाव: फ़ाइल नाम जैसे "Maths_Ch01_Real_Numbers.pdf", "Science_Ch02.pdf", "Hindi_Complete_Book.pdf" रखने पर अध्याय स्वतः चुन लिए जाते हैं।',
            'Tip: Naming files like "Maths_Ch01.pdf", "Science_Ch03_Metals.pdf", or "Hindi_Complete_Book.pdf" automatically assigns Subject & Chapter.'
          )}
        </p>
      </div>

      {/* Queue Controls & Progress Bar */}
      {queue.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 flex-1">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <span className="text-[#F4F1E8]">
                  {t(lang, `कतार में कुल: ${queue.length}`, `Total Queued: ${queue.length}`)}
                </span>
                <span className="text-[#F6DC8C]">
                  {t(lang, `तैयार: ${readyItems.length}`, `Pending: ${readyItems.length}`)}
                </span>
                <span className="text-emerald-300">
                  {t(lang, `सफल: ${succeededItems.length}`, `Succeeded: ${succeededItems.length}`)}
                </span>
                <span className="text-rose-300">
                  {t(lang, `विफल: ${failedItems.length}`, `Failed: ${failedItems.length}`)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1E3766]">
                <div
                  className="h-full rounded-full bg-[#D9A93E] transition-all duration-150"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isUploadingBatch || readyItems.length === 0}
                onClick={() => void handleRunBatch(false)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#071124] hover:bg-emerald-400 disabled:opacity-50"
              >
                {isUploadingBatch ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                <span>
                  {isUploadingBatch
                    ? t(lang, `अपलोड हो रहा है (${overallPercent}%)...`, `Uploading Batch (${overallPercent}%)...`)
                    : defaultPublished
                      ? t(lang, `अपलोड व प्रकाशित करें (${readyItems.length})`, `Upload & Publish All (${readyItems.length})`)
                      : t(lang, `सभी ${readyItems.length} PDF अपलोड करें (Draft)`, `Upload Drafts (${readyItems.length})`)}
                </span>
              </button>

              {queue.some((q) => q.status === 'failed') && (
                <button
                  type="button"
                  disabled={isUploadingBatch}
                  onClick={() => void handleRunBatch(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-950/30 px-3.5 text-xs font-semibold text-amber-200 hover:bg-amber-950/50 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t(lang, 'विफल पुनः प्रयास', 'Retry Failed')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Pending / Ready / Uploading File Cards (Editable Organization) */}
          {queue.some((it) => it.status === 'ready' || it.status === 'uploading') && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#E8BE59]">
                {t(lang, 'अपलोड कतार — विषय व अध्याय व्यवस्थित करें', 'Upload Queue — Organize Subject & Chapter')}
              </h3>
              <div className="space-y-3">
                {queue
                  .filter((it) => it.status === 'ready' || it.status === 'uploading')
                  .map((item) => {
                    const subChapters = chaptersBySubject.get(item.subject) || [];
                    const isUploading = item.status === 'uploading';
                    return (
                      <div
                        key={item.localId}
                        className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-2 text-xs font-bold text-[#F4F1E8]">
                              <FileText className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                              <span className="truncate">{item.file.name}</span>
                              <span className="font-mono-tabular text-[11px] font-normal text-[#959BB0]">
                                ({formatFileSize(item.fileSizeBytes)})
                              </span>
                            </p>
                            {item.duplicateTitle && (
                              <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-amber-300">
                                <input
                                  type="checkbox"
                                  disabled={isUploading}
                                  checked={item.allowDuplicate}
                                  onChange={(e) =>
                                    updateItem(item.localId, { allowDuplicate: e.target.checked })
                                  }
                                  className="h-3.5 w-3.5 accent-amber-400"
                                />
                                <span>
                                  {t(
                                    lang,
                                    `डुप्लिकेट मिला ("${item.duplicateTitle}") — फिर भी अपलोड करने हेतु टिक करें`,
                                    `Duplicate of "${item.duplicateTitle}" — check to upload anyway`
                                  )}
                                </span>
                              </label>
                            )}
                          </div>
                          {!isUploading && (
                            <button
                              type="button"
                              onClick={() => removeItem(item.localId)}
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[#1E3766] text-[#959BB0] hover:text-rose-300"
                              aria-label="Remove from queue"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                          <select
                            disabled={isUploading}
                            value={item.subject}
                            onChange={(e) =>
                              updateItem(item.localId, {
                                subject: e.target.value as SubjectId,
                                chapterId: '',
                              })
                            }
                            className="min-h-[40px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs text-[#F4F1E8]"
                          >
                            {SUBJECTS.map((s) => (
                              <option key={s.id} value={s.id}>
                                {t(lang, s.name_hi, s.name_en)}
                              </option>
                            ))}
                          </select>

                          <select
                            disabled={isUploading}
                            value={item.chapterId}
                            onChange={(e) => updateItem(item.localId, { chapterId: e.target.value })}
                            className="min-h-[40px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs text-[#F4F1E8]"
                          >
                            <option value="">
                              {t(lang, 'संपूर्ण पुस्तक (Complete Book)', 'Complete Book (All Chapters)')}
                            </option>
                            {subChapters.map((ch) => (
                              <option key={ch.id} value={String(ch.id)}>
                                Ch {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                              </option>
                            ))}
                          </select>

                          <select
                            disabled={isUploading}
                            value={item.contentType}
                            onChange={(e) =>
                              updateItem(item.localId, {
                                contentType: e.target.value as CmsPdfContentType,
                              })
                            }
                            className="min-h-[40px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs text-[#F4F1E8]"
                          >
                            {CONTENT_TYPES.map((ct) => (
                              <option key={ct.id} value={ct.id}>
                                {t(lang, ct.hi, ct.en)}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            disabled={isUploading}
                            value={item.title}
                            onChange={(e) => updateItem(item.localId, { title: e.target.value })}
                            placeholder={t(lang, 'पुस्तक / PDF शीर्षक', 'Book / PDF Title')}
                            className="min-h-[40px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-[#C7C4B8]">{item.stageText}</span>
                            <span className="font-mono-tabular text-[#E8BE59]">{item.progress}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E3766]">
                            <div
                              className="h-full rounded-full bg-[#D9A93E] transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Separate Panels: Successful Uploads vs Failed Uploads */}
          {(succeededItems.length > 0 || failedItems.length > 0) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Successful Uploads List */}
              <div className="space-y-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {t(lang, `सफल अपलोड (${succeededItems.length})`, `Successful Uploads (${succeededItems.length})`)}
                  </span>
                </h3>
                {succeededItems.length === 0 ? (
                  <p className="text-xs text-[#959BB0]">
                    {t(lang, 'अभी कोई सफल अपलोड नहीं है।', 'No completed uploads yet.')}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {succeededItems.map((it) => {
                      const isPublished = Boolean(it.savedPdf?.published);
                      return (
                        <div
                          key={it.localId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-[#071124] p-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate font-semibold text-[#F4F1E8]">{it.title}</p>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  isPublished
                                    ? 'bg-emerald-950/80 text-emerald-300'
                                    : 'bg-sky-950/80 text-sky-300'
                                }`}
                              >
                                {isPublished ? t(lang, 'Published', 'Published') : t(lang, 'Uploaded', 'Uploaded')}
                              </span>
                            </div>
                            <p className="text-[11px] text-emerald-300">
                              {SUBJECT_MAP[it.subject]?.name_en} · {it.stageText}
                              {it.firestoreError ? ` (Firestore: ${it.firestoreError})` : ''}
                            </p>
                          </div>
                          {it.savedPdf && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewPdf({
                                  filename: it.savedPdf!.pdf_filename || '',
                                  externalUrl:
                                    it.savedPdf!.storage_provider === 'firebase'
                                      ? it.savedPdf!.storage_url
                                      : null,
                                  title: it.savedPdf!.title,
                                })
                              }
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] shrink-0"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>{t(lang, 'देखें', 'Preview')}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Failed Uploads List */}
              <div className="space-y-2.5 rounded-xl border border-rose-500/40 bg-rose-950/20 p-4">
                <h3 className="flex items-center gap-2 text-xs font-bold text-rose-300">
                  <AlertTriangle className="h-4 w-4" />
                  <span>
                    {t(lang, `विफल / अमान्य अपलोड (${failedItems.length})`, `Failed / Rejected Uploads (${failedItems.length})`)}
                  </span>
                </h3>
                {failedItems.length === 0 ? (
                  <p className="text-xs text-[#959BB0]">
                    {t(lang, 'कोई विफल अपलोड नहीं है।', 'No failed uploads.')}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {failedItems.map((it) => (
                      <div
                        key={it.localId}
                        className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/30 bg-[#071124] p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-semibold text-[#F4F1E8]">{it.file.name}</p>
                            <span className="shrink-0 rounded bg-rose-950/80 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                              {t(lang, 'Failed', 'Failed')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-rose-300">{it.errorText}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(it.localId)}
                          className="inline-flex min-h-[30px] items-center rounded-md border border-[#1E3766] px-2 text-[11px] text-[#C7C4B8] shrink-0"
                        >
                          {t(lang, 'हटाएं', 'Remove')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
