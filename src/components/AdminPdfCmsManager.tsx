import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Cloud,
  CloudOff,
  Crown,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  FolderTree,
  Globe,
  HardDrive,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminPdfUploadPreset,
  ChapterItem,
  CmsPdfContentType,
  CmsPdfItem,
  Language,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, downloadPdfSecure, isOfficialPublicPdfUrl, t } from '../lib/api.ts';
import {
  checkFirebaseStorageAvailability,
  computeFileSha256,
  deletePdfFromFirebaseStorage,
  formatFileSize,
  testFirebaseStorageUpload,
  uploadFormDataWithProgress,
  uploadPdfToFirebaseStorage,
  validatePdfFileClient,
  type FirebaseStorageStatus,
} from '../lib/firebaseStorage.ts';
import { deleteCmsPdfFromFirestore, syncCmsPdfToFirestore } from '../lib/firestoreSync.ts';
import { markItemDeletedInFirestore } from '../lib/firestoreAdminContent.ts';
import { AdminBulkPdfUploader } from './AdminBulkPdfUploader.tsx';
import { AdminUrlPdfImporter } from './AdminUrlPdfImporter.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { uploadFileDirectToSupabase } from '../lib/supabaseDirectUpload.ts';

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  preset?: AdminPdfUploadPreset | null;
  firebaseAdminLinked: boolean;
  onRequestGoogleAdminLink?: () => void;
  googleAuthLoading?: boolean;
  onPreviewPdf: (pdf: { filename: string; title: string; externalUrl?: string | null }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onContentChanged: () => void;
}

const PDF_YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016] as const;

export const CMS_PDF_TYPE_OPTIONS: { id: CmsPdfContentType; hi: string; en: string }[] = [
  { id: 'notes', hi: 'अध्याय नोट्स (Notes PDF)', en: 'Chapter Notes PDF' },
  { id: 'pyq', hi: 'पिछले वर्ष प्रश्नपत्र (PYQ PDF)', en: 'Previous Year Questions (PYQ)' },
  { id: 'book', hi: 'पाठ्यपुस्तक (Book / NCERT PDF)', en: 'Textbook / Book PDF' },
  { id: 'board_paper', hi: 'बोर्ड पेपर (Board Paper PDF)', en: 'Board Question Paper PDF' },
  { id: 'model_paper', hi: 'मॉडल पेपर (Model Paper PDF)', en: 'Model Paper PDF' },
  { id: 'syllabus', hi: 'UPMSP पाठ्यक्रम (Syllabus PDF)', en: 'Official Syllabus PDF' },
  { id: 'practice_sheet', hi: 'अभ्यास सेट (Practice Sheet PDF)', en: 'Practice Sheet PDF' },
];

export function AdminPdfCmsManager({
  lang,
  allChapters,
  preset,
  firebaseAdminLinked,
  onRequestGoogleAdminLink,
  googleAuthLoading,
  onPreviewPdf,
  onFeedback,
  onContentChanged,
}: Props) {
  const [pdfs, setPdfs] = useState<CmsPdfItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageStatus, setStorageStatus] = useState<FirebaseStorageStatus | null>(null);
  const [checkingStorage, setCheckingStorage] = useState(false);
  const [testingStorage, setTestingStorage] = useState(false);
  const [storageTestResult, setStorageTestResult] = useState<{
    ok: boolean;
    bucket: string;
    httpStatus?: number;
    errorCode?: string;
    message: string;
  } | null>(null);

  // Upload Mode ('bulk' | 'url' | 'single') & Edit Form State
  const [uploadMode, setUploadMode] = useState<'bulk' | 'url' | 'single'>(() =>
    preset?.mode ? preset.mode : 'bulk'
  );
  const [bulkPreset, setBulkPreset] = useState<{
    subject: SubjectId | 'auto';
    contentType: CmsPdfContentType;
    nonce: number;
  }>({
    subject: preset?.subject || 'auto',
    contentType: preset?.contentType || 'book',
    nonce: preset?.nonce || 0,
  });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [subject, setSubject] = useState<SubjectId>(preset?.subject || 'hindi');
  const [chapterId, setChapterId] = useState<string>(
    preset?.chapterId ? String(preset.chapterId) : ''
  );
  const [examYear, setExamYear] = useState<string>('2025');
  const [contentType, setContentType] = useState<CmsPdfContentType>(preset?.contentType || 'book');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [source, setSource] = useState('UPMSP Official / MR, RITESH BABU');
  const [verified, setVerified] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const [published, setPublished] = useState(true);
  const [storageProvider, setStorageProvider] = useState<'server' | 'firebase'>('server');

  // File Validation, Duplicate Detection & Live Upload Progress
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedHash, setSelectedHash] = useState('');
  const [fileError, setFileError] = useState('');
  const [duplicateInfo, setDuplicateInfo] = useState<{
    id: number;
    title: string;
    subject: string;
    content_type: string;
    pdf_original_name: string;
  } | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [localAlert, setLocalAlert] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [localPreviewFile, setLocalPreviewFile] = useState<File | null>(null);

  // Filters
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [filterChapterId, setFilterChapterId] = useState<string>('all');
  const [filterType, setFilterType] = useState<CmsPdfContentType | 'all'>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'unpublished'>('all');
  const [filterAccess, setFilterAccess] = useState<'all' | 'free' | 'premium'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [hubDeleteId, setHubDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [lastFailedBySubject, setLastFailedBySubject] = useState<Record<string, string>>({});

  // Official NCERT Class 10 Textbook Auto-Importer State
  const [officialImportSubject, setOfficialImportSubject] = useState<SubjectId | 'all'>('all');
  const [importingOfficial, setImportingOfficial] = useState(false);
  const [officialImportStage, setOfficialImportStage] = useState('');
  const [officialImportPct, setOfficialImportPct] = useState(0);
  const [officialImportSummary, setOfficialImportSummary] = useState<{
    importedCount: number;
    skippedCount: number;
    failedCount: number;
    details: string[];
  } | null>(null);

  const loadPdfs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ pdfs: CmsPdfItem[] }>('/api/admin/pdfs');
      setPdfs(res.pdfs || []);
    } catch (err: any) {
      setLocalAlert({ type: 'error', text: err?.message || t(lang, 'PDF सूची लोड करने में त्रुटि।', 'Failed to load PDF list.') });
    } finally {
      setLoading(false);
    }
  }, [lang]);

  const probeStorage = useCallback(async () => {
    setCheckingStorage(true);
    try {
      const status = await checkFirebaseStorageAvailability();
      setStorageStatus(status);
      if (status.enabled && firebaseAdminLinked) {
        setStorageProvider('firebase');
      } else if (!status.enabled) {
        setStorageProvider('server');
      }
    } finally {
      setCheckingStorage(false);
    }
  }, [firebaseAdminLinked]);

  const handleRunLiveStorageTest = async () => {
    setTestingStorage(true);
    setStorageTestResult(null);
    try {
      const result = await testFirebaseStorageUpload();
      setStorageTestResult(result);
      await probeStorage();
    } finally {
      setTestingStorage(false);
    }
  };

  useEffect(() => {
    void loadPdfs();
    void probeStorage();
  }, [loadPdfs, probeStorage]);

  useEffect(() => {
    if (!preset || !preset.nonce) return;
    setEditingId(null);
    setSubject(preset.subject);
    setChapterId(preset.chapterId ? String(preset.chapterId) : '');
    setContentType(preset.contentType || 'book');
    setPublished(true);
    setTitle('');
    setDescription('');
    setSelectedFile(null);
    setSelectedHash('');
    setFileError('');
    setDuplicateInfo(null);
    setAllowDuplicate(false);
    setLocalAlert(null);
    setUploadMode(preset.mode || 'single');
    if (preset.mode === 'bulk') {
      setBulkPreset({
        subject: preset.subject,
        contentType: preset.contentType || 'book',
        nonce: preset.nonce,
      });
    }
    setTimeout(() => {
      document
        .getElementById('admin-pdf-upload-studio')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [preset]);

  const filterSubjectChapters = useMemo(
    () => (filterSubject === 'all' ? [] : allChapters.filter((ch) => ch.subject_id === filterSubject)),
    [allChapters, filterSubject]
  );

  const formatUploadDate = (iso?: string | null) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const subjectChapters = useMemo(
    () => allChapters.filter((ch) => ch.subject_id === subject),
    [allChapters, subject]
  );

  const typeLabel = (typeId: CmsPdfContentType) => {
    const found = CMS_PDF_TYPE_OPTIONS.find((item) => item.id === typeId);
    return found ? t(lang, found.hi, found.en) : typeId;
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setChapterId('');
    setExamYear('2025');
    setSource('UPMSP Official / MR, RITESH BABU');
    setVerified(true);
    setIsPremium(false);
    setPublished(true);
    setSelectedFile(null);
    setSelectedHash('');
    setFileError('');
    setDuplicateInfo(null);
    setAllowDuplicate(false);
    setUploadProgress(0);
    setUploadStage('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (file: File | null) => {
    setFileError('');
    setDuplicateInfo(null);
    setAllowDuplicate(false);
    setSelectedHash('');
    setLocalAlert(null);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const validation = await validatePdfFileClient(file);
    if (!validation.valid) {
      setSelectedFile(null);
      setFileError(t(lang, validation.errorHi || 'अमान्य PDF फ़ाइल।', validation.errorEn || 'Invalid PDF file.'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim());
    }

    try {
      const hash = await computeFileSha256(file);
      setSelectedHash(hash);
      const dupRes = await apiRequest<{
        isDuplicate: boolean;
        existing: {
          id: number;
          title: string;
          subject: string;
          content_type: string;
          pdf_original_name: string;
        } | null;
      }>('/api/admin/pdfs/check-duplicate', {
        method: 'POST',
        body: JSON.stringify({
          file_hash: hash,
          original_name: file.name,
          subject,
          content_type: contentType,
          exclude_id: editingId || 0,
        }),
      });
      if (dupRes.isDuplicate && dupRes.existing) {
        setDuplicateInfo(dupRes.existing);
      }
    } catch {
      // duplicate check will also be enforced on server during submit
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalAlert(null);
    onFeedback(null);

    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setLocalAlert({
        type: 'error',
        text: t(lang, 'कृपया कम से कम 3 अक्षरों का PDF शीर्षक दर्ज करें।', 'Please enter a PDF title (at least 3 characters).'),
      });
      return;
    }

    if (!editingId && !selectedFile) {
      setLocalAlert({
        type: 'error',
        text: t(lang, 'कृपया अपलोड करने के लिए एक मान्य PDF फ़ाइल चुनें।', 'Please select a valid PDF file to upload.'),
      });
      return;
    }

    if (duplicateInfo && !allowDuplicate) {
      setLocalAlert({
        type: 'error',
        text: t(
          lang,
          `यह PDF पहले से अपलोड है ("${duplicateInfo.title}")। डुप्लिकेट अपलोड रोकने के लिए दूसरी फ़ाइल चुनें या नीचे "डुप्लिकेट के बावजूद अपलोड करें" विकल्प टिक करें।`,
          `Duplicate PDF detected ("${duplicateInfo.title}"). Choose another file or explicitly confirm duplicate upload below.`
        ),
      });
      return;
    }

    if (storageProvider === 'firebase' && selectedFile) {
      if (!storageStatus?.enabled) {
        setLocalAlert({
          type: 'error',
          text: t(
            lang,
            'Firebase Storage अभी आपके Firebase प्रोजेक्ट में सक्षम (Enable) नहीं है। कृपया पहले नीचे दिए निर्देशों से Firebase Storage सक्षम करें या App Server Storage चुनें। कोई नकली अपलोड नहीं किया गया।',
            'Firebase Storage is not enabled on your Firebase project yet. Please enable it using the setup guide below or select App Server Storage. No fake upload was simulated.'
          ),
        });
        return;
      }
      if (!firebaseAdminLinked) {
        setLocalAlert({
          type: 'error',
          text: t(
            lang,
            'Firebase Storage में अपलोड करने के लिए कृपया ऊपर "Firebase क्लाउड लिंक करें" बटन से एडमिन Google खाते से साइन-इन करें।',
            'Please link the Owner Admin Google account via "Link Firebase Cloud" before uploading directly to Firebase Storage.'
          ),
        });
        return;
      }
    }

    setUploading(true);
    setUploadProgress(5);
    setUploadStage(t(lang, 'फ़ाइल सत्यापन व तैयारी...', 'Validating and preparing upload...'));

    try {
      const selectedChapterObj = subjectChapters.find((c) => String(c.id) === chapterId);
      const chapterLabel = selectedChapterObj ? selectedChapterObj.title_hi : '';
      let savedPdf: CmsPdfItem;

      if (storageProvider === 'firebase' && selectedFile) {
        setUploadStage(t(lang, 'Firebase Storage पर PDF अपलोड हो रही है...', 'Uploading PDF to Firebase Storage...'));
        const { storagePath, downloadUrl } = await uploadPdfToFirebaseStorage({
          file: selectedFile,
          subject,
          contentType,
          isPremium,
          onProgress: (pct) => setUploadProgress(Math.min(90, pct)),
        });

        setUploadStage(t(lang, 'मेटाडेटा सेव हो रहा है...', 'Saving PDF metadata...'));
        const payload = {
          title: cleanTitle,
          description: description.trim(),
          subject,
          chapter_id: chapterId ? Number(chapterId) : null,
          chapter: chapterLabel,
          exam_year: examYear ? Number(examYear) : null,
          content_type: contentType,
          storage_provider: 'firebase',
          storage_path: storagePath,
          storage_url: downloadUrl,
          pdf_original_name: selectedFile.name,
          file_size_bytes: selectedFile.size,
          file_hash: selectedHash || (await computeFileSha256(selectedFile)),
          source: source.trim(),
          verified,
          is_premium: isPremium,
          published,
          allow_duplicate: allowDuplicate,
        };

        const res = await apiRequest<{ pdf: CmsPdfItem }>(
          editingId ? `/api/admin/pdfs/${editingId}` : '/api/admin/pdfs',
          {
            method: editingId ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          }
        );
        savedPdf = res.pdf;
        setUploadProgress(100);
      } else {
        let storageUrlVal = '';
        let storagePathVal = '';
        let originalNameVal = '';
        let sizeBytesVal = 0;
        let fileHashVal = '';
        let storageProviderVal: 'server' = 'server';
        let uploadedFilenameVal = '';

        if (selectedFile) {
          setUploadStage(t(lang, 'बड़ी फ़ाइल सुरक्षित अपलोड हो रही है...', 'Uploading PDF securely...'));
          const up = await uploadFileDirectToSupabase({
            file: selectedFile,
            kind: 'pdf',
            folder: `${subject}-${contentType}`,
            onProgress: (st) => setUploadProgress(st.percent),
          });
          storageProviderVal = 'server';
          storageUrlVal = '';
          storagePathVal = '';
          uploadedFilenameVal = up.filename || up.objectPath;
          originalNameVal = up.originalName;
          sizeBytesVal = up.sizeBytes;
          fileHashVal = up.fileHash || selectedHash || '';
        } else {
          setUploadStage(t(lang, 'PDF विवरण अपडेट हो रहा है...', 'Updating PDF metadata...'));
        }

        const payload = {
          title: cleanTitle,
          description: description.trim(),
          subject,
          chapter_id: chapterId ? Number(chapterId) : null,
          chapter: chapterLabel,
          exam_year: examYear ? Number(examYear) : null,
          content_type: contentType,
          storage_provider: storageProviderVal,
          storage_path: storagePathVal || undefined,
          storage_url: storageUrlVal || undefined,
          uploaded_filename: uploadedFilenameVal || undefined,
          pdf_original_name: originalNameVal || undefined,
          file_size_bytes: sizeBytesVal || undefined,
          file_hash: fileHashVal || undefined,
          source: source.trim(),
          verified,
          is_premium: isPremium,
          published,
          allow_duplicate: allowDuplicate,
        };

        const res = await apiRequest<{ pdf: CmsPdfItem }>(
          editingId ? `/api/admin/pdfs/${editingId}` : '/api/admin/pdfs',
          {
            method: editingId ? 'PUT' : 'POST',
            body: JSON.stringify(payload),
          }
        );
        savedPdf = res.pdf;
        setUploadProgress(100);
      }

      let firestoreSyncWarning: string | null = null;
      if (firebaseAdminLinked && savedPdf) {
        setUploadStage(t(lang, 'Firestore में मेटाडेटा सिंक हो रहा है...', 'Syncing metadata to Firestore...'));
        const resolvedPdfUrl =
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
            storageUrl: resolvedPdfUrl,
            fileSizeBytes: savedPdf.file_size_bytes,
            fileHash: savedPdf.file_hash,
            source: savedPdf.source,
            verified: savedPdf.verified,
            published: savedPdf.published,
            isPremium: savedPdf.is_premium === 1,
          });
        } catch (fsErr: any) {
          firestoreSyncWarning = fsErr?.message || String(fsErr);
        }
      }

      const firestoreStatusNote = !firebaseAdminLinked
        ? t(
            lang,
            ' (नोट: Firestore में सिंक करने के लिए ऊपर "Firebase क्लाउड लिंक करें" से Google साइन-इन करें।)',
            ' (Note: Link Owner Google account via "Link Firebase Cloud" to also mirror metadata in Firestore.)'
          )
        : firestoreSyncWarning
          ? t(
              lang,
              ` (Firestore सिंक त्रुटि: ${firestoreSyncWarning})`,
              ` (Firestore sync error: ${firestoreSyncWarning})`
            )
          : t(lang, ' + Firestore (cmsPdfs) सिंक पूर्ण।', ' + Firestore (cmsPdfs) synced.');

      const okMsg = editingId
        ? t(lang, 'PDF रिकॉर्ड सफलतापूर्वक अपडेट हो गया।', 'PDF record updated successfully.') + firestoreStatusNote
        : t(
            lang,
            `PDF "${savedPdf.title}" सफलतापूर्वक अपलोड और सुरक्षित हो गई।`,
            `PDF "${savedPdf.title}" uploaded and saved successfully.`
          ) + firestoreStatusNote;

      if (firestoreSyncWarning) {
        setLocalAlert({ type: 'error', text: okMsg });
        onFeedback({ type: 'error', text: okMsg });
      } else {
        setLocalAlert({ type: 'success', text: okMsg });
        onFeedback({ type: 'success', text: okMsg });
      }
      resetForm();
      setLastFailedBySubject((prev) => {
        if (!prev[subject]) return prev;
        const copy = { ...prev };
        delete copy[subject];
        return copy;
      });
      await loadPdfs();
      onContentChanged();
    } catch (err: any) {
      const codeStr = err?.code ? ` [${err.code}]` : '';
      const rawMsg = err?.message || '';
      const errMsg =
        err?.code === 'storage/unauthorized'
          ? t(
              lang,
              `Firebase Storage अनुमति अस्वीकृत${codeStr}: कृपया Firebase Console → Storage → Rules में storage.rules लागू करें। (${rawMsg})`,
              `Firebase Storage permission denied${codeStr}: Apply storage.rules in Firebase Console -> Storage -> Rules. (${rawMsg})`
            )
          : err?.code === 'storage/bucket-not-found'
            ? t(
                lang,
                `Firebase Storage बकेट नहीं मिला${codeStr}: कृपया Firebase Console में पहले Storage सक्षम करें। (${rawMsg})`,
                `Firebase Storage bucket not found${codeStr}: Enable Firebase Storage in Firebase Console first. (${rawMsg})`
              )
            : (rawMsg ? `${rawMsg}${codeStr}` : t(lang, 'PDF अपलोड करने में त्रुटि आई।', 'Failed to upload PDF.'));
      setLastFailedBySubject((prev) => ({ ...prev, [subject]: errMsg }));
      setLocalAlert({ type: 'error', text: errMsg });
      onFeedback({ type: 'error', text: errMsg });
    } finally {
      setUploading(false);
    }
  };

  const openSubjectBookUpload = (
    targetSubject: SubjectId,
    action: 'complete_book' | 'chapter_pdf' | 'bulk'
  ) => {
    setLocalAlert(null);
    setFileError('');
    setSelectedFile(null);
    setDuplicateInfo(null);
    setAllowDuplicate(false);
    setEditingId(null);

    if (action === 'bulk') {
      setUploadMode('bulk');
      setBulkPreset((prev) => ({
        subject: targetSubject,
        contentType: 'book',
        nonce: prev.nonce + 1,
      }));
    } else if (action === 'complete_book') {
      setUploadMode('single');
      setSubject(targetSubject);
      setChapterId('');
      setContentType('book');
      setPublished(true);
      const subObj = SUBJECT_MAP[targetSubject];
      setTitle(
        subObj
          ? `${subObj.name_en} (${subObj.name_hi}) — Complete Class 10 Textbook PDF`
          : ''
      );
    } else {
      const subChs = allChapters
        .filter((c) => c.subject_id === targetSubject)
        .sort((a, b) => a.chapter_number - b.chapter_number);
      const uploadedChapIds = new Set(
        pdfs
          .filter((p) => p.subject === targetSubject && p.content_type === 'book' && p.chapter_id)
          .map((p) => Number(p.chapter_id))
      );
      const nextMissing = subChs.find((c) => !uploadedChapIds.has(c.id)) || subChs[0];
      setUploadMode('single');
      setSubject(targetSubject);
      setChapterId(nextMissing ? String(nextMissing.id) : '');
      setContentType('book');
      setPublished(true);
      setTitle('');
    }

    setTimeout(() => {
      document
        .getElementById('admin-pdf-upload-studio')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleImportOfficialNcert = async (target: SubjectId | 'all') => {
    const targetQueue: SubjectId[] =
      target === 'all' ? ['maths', 'science', 'english', 'social_science'] : [target];

    setImportingOfficial(true);
    setOfficialImportSummary(null);
    setOfficialImportPct(5);
    setLocalAlert(null);

    let totalImported = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    const detailLines: string[] = [];

    try {
      for (let i = 0; i < targetQueue.length; i++) {
        const subId = targetQueue[i];
        const subObj = SUBJECT_MAP[subId];
        setOfficialImportStage(
          t(
            lang,
            `(${i + 1}/${targetQueue.length}) ${subObj?.name_hi || subId} की आधिकारिक NCERT अध्याय PDFs सत्यापित व आयात हो रही हैं...`,
            `(${i + 1}/${targetQueue.length}) Verifying & importing official NCERT chapter PDFs for ${subObj?.name_en || subId}...`
          )
        );
        setOfficialImportPct(Math.round(((i + 0.25) / targetQueue.length) * 100));

        const res = await apiRequest<{
          ok: boolean;
          importedCount: number;
          skippedCount: number;
          failedCount: number;
          imported: CmsPdfItem[];
          failed: { title: string; error: string }[];
          unavailableBooks?: { subject: SubjectId; titleEn: string; reasonEn: string }[];
        }>('/api/admin/library/import-official', {
          method: 'POST',
          body: JSON.stringify({ subject: subId }),
        });

        totalImported += res.importedCount || 0;
        totalSkipped += res.skippedCount || 0;
        totalFailed += res.failedCount || 0;

        if (firebaseAdminLinked && res.imported?.length) {
          for (const item of res.imported) {
            const resolvedUrl =
              item.storage_url ||
              (item.pdf_filename
                ? `${window.location.origin}/api/pdfs/${item.pdf_filename}?mode=view`
                : undefined);
            await syncCmsPdfToFirestore(item.id, {
              title: item.title,
              description: item.description,
              subject: item.subject,
              chapterId: item.chapter_id,
              chapter: item.chapter,
              examYear: item.exam_year,
              contentType: item.content_type,
              storageProvider: item.storage_provider,
              pdfFilename: item.pdf_filename,
              pdfOriginalName: item.pdf_original_name,
              storagePath: item.storage_path,
              storageUrl: resolvedUrl,
              fileSizeBytes: item.file_size_bytes,
              fileHash: item.file_hash,
              source: item.source,
              verified: item.verified,
              published: item.published,
              isPremium: item.is_premium === 1,
            }).catch(() => {});
          }
        }

        detailLines.push(
          `${subObj?.name_en || subId}: ${res.importedCount} imported, ${res.skippedCount} already present, ${res.failedCount} failed`
        );
        for (const failItem of res.failed || []) {
          detailLines.push(`  ✕ ${failItem.title}: ${failItem.error}`);
        }
        setOfficialImportPct(Math.round(((i + 1) / targetQueue.length) * 100));
      }

      if (target === 'all') {
        detailLines.push('Hindi (901) & Art/Drawing (936): Official textbook PDFs not hosted online — remains "PDF Not Available" until manual upload.');
      }

      setOfficialImportSummary({
        importedCount: totalImported,
        skippedCount: totalSkipped,
        failedCount: totalFailed,
        details: detailLines,
      });

      const summaryMsg = t(
        lang,
        `आधिकारिक NCERT आयात पूर्ण: ${totalImported} नई अध्याय PDF जोड़ी गईं, ${totalSkipped} पहले से मौजूद, ${totalFailed} विफल।`,
        `Official NCERT Import Finished: ${totalImported} imported, ${totalSkipped} already present, ${totalFailed} failed.`
      );
      setLocalAlert({ type: totalFailed > 0 && totalImported === 0 ? 'error' : 'success', text: summaryMsg });
      onFeedback({ type: totalFailed > 0 && totalImported === 0 ? 'error' : 'success', text: summaryMsg });

      await loadPdfs();
      onContentChanged();
    } catch (err: any) {
      const msg = err?.message || t(lang, 'आधिकारिक NCERT PDF आयात विफल।', 'Failed to import official NCERT PDFs.');
      setLocalAlert({ type: 'error', text: msg });
      onFeedback({ type: 'error', text: msg });
    } finally {
      setImportingOfficial(false);
    }
  };

  const startEdit = (item: CmsPdfItem) => {
    setUploadMode('single');
    setEditingId(item.id);
    setSubject(item.subject);
    setChapterId(item.chapter_id ? String(item.chapter_id) : '');
    setExamYear(item.exam_year ? String(item.exam_year) : '');
    setContentType(item.content_type);
    setTitle(item.title);
    setDescription(item.description);
    setSource(item.source);
    setVerified(item.verified);
    setIsPremium(item.is_premium === 1);
    setPublished(item.published);
    setStorageProvider(item.storage_provider === 'firebase' && storageStatus?.enabled ? 'firebase' : 'server');
    setSelectedFile(null);
    setDuplicateInfo(null);
    setAllowDuplicate(false);
    setFileError('');
    setLocalAlert(null);
    document.getElementById('admin-pdf-upload-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleTogglePublished = async (item: CmsPdfItem) => {
    setBusyId(item.id);
    try {
      const res = await apiRequest<{ pdf: CmsPdfItem }>(`/api/admin/pdfs/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !item.published }),
      });
      if (firebaseAdminLinked && res.pdf) {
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
            storageUrl: res.pdf.storage_url,
            fileSizeBytes: res.pdf.file_size_bytes,
            fileHash: res.pdf.file_hash,
            source: res.pdf.source,
            verified: res.pdf.verified,
            published: res.pdf.published,
            isPremium: res.pdf.is_premium === 1,
          });
        } catch (fsErr: any) {
          setLocalAlert({
            type: 'error',
            text: t(
              lang,
              `प्रकाशित स्थिति अपडेट हुई, पर Firestore सिंक विफल रहा: ${fsErr?.message || String(fsErr)}`,
              `Publish state updated on server, but Firestore sync failed: ${fsErr?.message || String(fsErr)}`
            ),
          });
        }
      }
      await loadPdfs();
      onContentChanged();
    } catch (err: any) {
      setLocalAlert({ type: 'error', text: err?.message || t(lang, 'स्थिति बदलने में त्रुटि।', 'Failed to update status.') });
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePremium = async (item: CmsPdfItem) => {
    setBusyId(item.id);
    try {
      const res = await apiRequest<{ pdf: CmsPdfItem }>(`/api/admin/pdfs/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_premium: item.is_premium ? 0 : 1 }),
      });
      if (firebaseAdminLinked && res.pdf) {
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
            storageUrl: res.pdf.storage_url,
            fileSizeBytes: res.pdf.file_size_bytes,
            fileHash: res.pdf.file_hash,
            source: res.pdf.source,
            verified: res.pdf.verified,
            published: res.pdf.published,
            isPremium: res.pdf.is_premium === 1,
          });
        } catch (fsErr: any) {
          setLocalAlert({
            type: 'error',
            text: t(
              lang,
              `प्रीमियम स्थिति अपडेट हुई, पर Firestore सिंक विफल रहा: ${fsErr?.message || String(fsErr)}`,
              `Premium tier updated on server, but Firestore sync failed: ${fsErr?.message || String(fsErr)}`
            ),
          });
        }
      }
      await loadPdfs();
      onContentChanged();
    } catch (err: any) {
      setLocalAlert({ type: 'error', text: err?.message || t(lang, 'प्रीमीयम स्थिति बदलने में त्रुटि।', 'Failed to update premium status.') });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: CmsPdfItem) => {
    setBusyId(item.id);
    try {
      const res = await apiRequest<{ ok: boolean; storage_path?: string | null }>(`/api/admin/pdfs/${item.id}`, {
        method: 'DELETE',
      });
      const cloudErrors: string[] = [];
      if (res.storage_path && storageStatus?.enabled && firebaseAdminLinked) {
        await deletePdfFromFirebaseStorage(res.storage_path).catch((err: any) => {
          cloudErrors.push(`Storage: ${err?.code || err?.message || String(err)}`);
        });
      }
      if (firebaseAdminLinked) {
        await deleteCmsPdfFromFirestore(item.id).catch((err: any) => {
          cloudErrors.push(`Firestore: ${err?.message || String(err)}`);
        });
        await markItemDeletedInFirestore('cms_pdf', item.id).catch((err: any) => {
          cloudErrors.push(`Firestore tombstone: ${err?.message || String(err)}`);
        });
      }
      setConfirmDeleteId(null);
      if (editingId === item.id) resetForm();
      if (cloudErrors.length > 0) {
        setLocalAlert({
          type: 'error',
          text: t(
            lang,
            `PDF "${item.title}" सर्वर से हटी, पर क्लाउड क्लीनअप त्रुटि: ${cloudErrors.join(' | ')}`,
            `Deleted PDF "${item.title}" from server, with cloud cleanup error: ${cloudErrors.join(' | ')}`
          ),
        });
      } else {
        setLocalAlert({
          type: 'success',
          text: t(lang, `PDF "${item.title}" हटाई गई।`, `Deleted PDF "${item.title}".`),
        });
      }
      await loadPdfs();
      onContentChanged();
    } catch (err: any) {
      setLocalAlert({ type: 'error', text: err?.message || t(lang, 'PDF हटाने में त्रुटि।', 'Failed to delete PDF.') });
    } finally {
      setBusyId(null);
    }
  };

  const filteredPdfs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pdfs.filter((item) => {
      if (filterSubject !== 'all' && item.subject !== filterSubject) return false;
      if (filterChapterId !== 'all' && String(item.chapter_id || '') !== filterChapterId) return false;
      if (filterType !== 'all' && item.content_type !== filterType) return false;
      if (filterYear !== 'all' && String(item.exam_year || '') !== filterYear) return false;
      if (filterStatus === 'published' && !item.published) return false;
      if (filterStatus === 'unpublished' && item.published) return false;
      if (filterAccess === 'free' && item.is_premium === 1) return false;
      if (filterAccess === 'premium' && item.is_premium !== 1) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.description || '').toLowerCase().includes(q) &&
        !item.pdf_original_name.toLowerCase().includes(q) &&
        !item.chapter.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [pdfs, filterSubject, filterChapterId, filterType, filterYear, filterStatus, filterAccess, searchQuery]);

  const stats = useMemo(() => {
    const publishedCount = pdfs.filter((p) => p.published).length;
    const premiumCount = pdfs.filter((p) => p.is_premium === 1).length;
    const firebaseCount = pdfs.filter((p) => p.storage_provider === 'firebase').length;
    return {
      total: pdfs.length,
      publishedCount,
      draftCount: pdfs.length - publishedCount,
      premiumCount,
      firebaseCount,
    };
  }, [pdfs]);

  const subjectBookHub = useMemo(() => {
    return SUBJECTS.map((sub) => {
      const subChapters = allChapters.filter((c) => c.subject_id === sub.id);
      const subBooks = pdfs.filter((p) => p.subject === sub.id && p.content_type === 'book');
      const publishedComplete = subBooks.find((p) => !p.chapter_id && p.published) || null;
      const draftComplete = subBooks.find((p) => !p.chapter_id && !p.published) || null;
      const activeCompleteBook = publishedComplete || draftComplete;

      const publishedChapSet = new Set<number>();
      const uploadedChapSet = new Set<number>();
      for (const b of subBooks) {
        if (b.chapter_id) {
          uploadedChapSet.add(Number(b.chapter_id));
          if (b.published) publishedChapSet.add(Number(b.chapter_id));
        }
      }

      const hasCompletePdf = Boolean(
        activeCompleteBook?.bookPdfUrl ||
          activeCompleteBook?.pdf_filename ||
          activeCompleteBook?.storage_url
      );
      const failedMsg = lastFailedBySubject[sub.id] || '';
      const smartStatus: 'failed' | 'published' | 'uploaded' | 'upload_required' = failedMsg
        ? 'failed'
        : hasCompletePdf || uploadedChapSet.size > 0
          ? 'published'
          : 'upload_required';

      return {
        subject: sub,
        totalChapters: subChapters.length,
        publishedChapters: publishedChapSet.size,
        uploadedChapters: uploadedChapSet.size,
        activeCompleteBook,
        hasCompletePdf,
        smartStatus,
        failedMsg,
      };
    });
  }, [pdfs, allChapters, lastFailedBySubject]);

  return (
    <div className="space-y-6">
      {/* Firebase Storage Real Availability Diagnostic Banner */}
      <div
        className={`rounded-2xl border p-5 ${
          storageStatus?.enabled
            ? 'border-emerald-500/40 bg-emerald-950/20'
            : 'border-amber-500/40 bg-amber-950/20'
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F4F1E8]">
              {storageStatus?.enabled ? (
                <Cloud className="h-4 w-4 text-emerald-400" />
              ) : (
                <CloudOff className="h-4 w-4 text-amber-300" />
              )}
              <span>
                {storageStatus?.enabled
                  ? t(
                      lang,
                      `Firebase Storage सक्रिय है (${storageStatus.bucket})`,
                      `Firebase Storage Enabled (${storageStatus.bucket})`
                    )
                  : t(
                      lang,
                      'Firebase Storage अभी प्रोजेक्ट में Enable नहीं है (App Server PDF Upload तुरंत सक्रिय है)',
                      'Firebase Storage is not enabled yet on this project (App Server PDF Upload is active immediately)'
                    )}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#C7C4B8]">
              {storageStatus?.enabled
                ? t(
                    lang,
                    'आप सीधे Firebase Storage में PDF अपलोड कर सकते हैं और मेटाडेटा Firestore (cmsPdfs) में सुरक्षित रहेगा। कृपया सुनिश्चित करें कि प्रोजेक्ट के storage.rules नियम Firebase Console में प्रकाशित हैं।',
                    'You can upload PDFs directly to Firebase Storage with Firestore metadata sync (cmsPdfs). Make sure storage.rules are published in Firebase Console.'
                  )
                : t(
                    lang,
                    `जाँच के अनुसार बकेट "${storageStatus?.bucket || 'analog-jigsaw-d6t0w.firebasestorage.app'}" अभी प्रोविज़न नहीं है (404)। जब तक आप Firebase Console → Build → Storage → Get Started से Storage Enable नहीं करते, तब तक आप सुरक्षित "App Server Storage" से असली PDF अपलोड कर सकते हैं (मेटाडेटा Firestore में सिंक होता है)।`,
                    `Live probe found bucket "${storageStatus?.bucket || 'analog-jigsaw-d6t0w.firebasestorage.app'}" is not provisioned yet (404). Until enabled in Firebase Console -> Build -> Storage -> Get Started, use secure "App Server Storage" for real PDF uploads with Firestore metadata sync.`
                  )}
            </p>
            {storageStatus?.detail && (
              <p className="font-mono-tabular text-[11px] text-[#E8BE59]">
                {t(lang, 'लाइव जाँच परिणाम:', 'Live Probe Result:')} {storageStatus.detail}
              </p>
            )}
            {storageTestResult && (
              <div
                className={`rounded-xl border p-2.5 text-[11px] font-medium ${
                  storageTestResult.ok
                    ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
                }`}
              >
                <span className="font-bold">
                  {t(lang, 'Firebase Storage लाइव टेस्ट:', 'Firebase Storage Live Test:')}{' '}
                </span>
                <span>{storageTestResult.message}</span>
              </div>
            )}
            {!storageStatus?.enabled && (
              <div className="mt-2 rounded-xl border border-[#1E3766] bg-[#071124]/80 p-3 text-[11px] leading-relaxed text-[#C7C4B8]">
                <p className="font-semibold text-[#F6DC8C]">
                  {t(lang, 'Firebase Storage सक्षम करने के चरण:', 'Steps to Enable Firebase Storage:')}
                </p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                  <li>
                    {t(
                      lang,
                      `Firebase Console खोलें → प्रोजेक्ट "${storageStatus?.projectId || 'analog-jigsaw-d6t0w'}" चुनें → Build → Storage → Get Started पर क्लिक करें।`,
                      `Open Firebase Console -> select project "${storageStatus?.projectId || 'analog-jigsaw-d6t0w'}" -> Build -> Storage -> Get Started.`
                    )}
                  </li>
                  <li>
                    {t(
                      lang,
                      'Production Mode चुनें और बकेट बनाएं, फिर Storage → Rules टैब में इस प्रोजेक्ट की storage.rules फ़ाइल पेस्ट कर Publish करें।',
                      'Choose Production Mode to create the bucket, then paste this project’s storage.rules into Storage -> Rules and click Publish.'
                    )}
                  </li>
                  <li>
                    {t(
                      lang,
                      'ध्यान दें (Billing): Firebase Cloud Storage सक्रिय करने के लिए Firebase Console में Blaze (Pay-as-you-go) प्लान अपग्रेड आवश्यक होता है (इसमें निःशुल्क दैनिक कोटा शामिल है)। तब तक App Server Storage बिना किसी बिलिंग के तुरंत कार्य करता है।',
                      'Billing Note: Enabling Firebase Cloud Storage requires upgrading to the Firebase Blaze (pay-as-you-go) plan in Firebase Console (includes a generous free daily tier). Until upgraded, App Server Storage works immediately with Firestore metadata sync.'
                    )}
                  </li>
                  <li>
                    {t(
                      lang,
                      'इसके बाद दाईं ओर "स्थिति पुनः जाँचें" बटन दबाएँ — Firebase Storage विकल्प स्वतः सक्रिय हो जाएगा।',
                      'Then click "Re-check Status" on the right — Firebase Storage upload will activate automatically.'
                    )}
                  </li>
                </ol>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={checkingStorage}
              onClick={() => void probeStorage()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]/60 whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingStorage ? 'animate-spin' : ''}`} />
              <span>{t(lang, 'स्थिति पुनः जाँचें', 'Re-check Status')}</span>
            </button>
            <button
              type="button"
              disabled={testingStorage}
              onClick={() => void handleRunLiveStorageTest()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#102347] whitespace-nowrap disabled:opacity-60"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span>
                {testingStorage
                  ? t(lang, 'टेस्ट चल रहा है...', 'Testing...')
                  : t(lang, 'Storage टेस्ट करें', 'Test Firebase Storage')}
              </span>
            </button>
            {!firebaseAdminLinked && onRequestGoogleAdminLink && (
              <button
                type="button"
                disabled={googleAuthLoading}
                onClick={onRequestGoogleAdminLink}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/50 whitespace-nowrap disabled:opacity-60"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{t(lang, 'Firebase क्लाउड लिंक करें', 'Link Firebase Cloud')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick PDF CMS Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: t(lang, 'कुल CMS PDFs', 'Total CMS PDFs'), val: stats.total },
          { label: t(lang, 'प्रकाशित (Published)', 'Published'), val: stats.publishedCount },
          { label: t(lang, 'अपलोड ड्राफ़्ट (Uploaded)', 'Uploaded (Draft)'), val: stats.draftCount },
          { label: t(lang, 'प्रीमीयम PDFs', 'Premium PDFs'), val: stats.premiumCount },
          { label: t(lang, 'Firebase Storage', 'Firebase Storage'), val: stats.firebaseCount },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-[#1E3766] bg-[#0B1830] p-3.5">
            <p className="text-[11px] text-[#959BB0]">{item.label}</p>
            <p className="mt-1 font-mono-tabular text-xl font-bold text-[#E8BE59]">{item.val}</p>
          </div>
        ))}
      </div>

      {/* All 6 Subjects Dedicated Book Upload Hub */}
      <section className="space-y-4 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-col gap-2 border-b border-[#1E3766] pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E8BE59]">
              <BookOpen className="h-3.5 w-3.5" />
              {t(lang, 'सभी 6 विषयों के पुस्तक अपलोड अनुभाग', 'All 6 Subjects — Textbook Upload Manager')}
            </span>
            <h2 className="mt-1 text-base font-bold text-[#F4F1E8] sm:text-lg">
              {t(
                lang,
                'प्रत्येक विषय की संपूर्ण पुस्तक, अध्याय PDF, Replace, Preview व Publish नियंत्रण',
                'Separate Subject Upload Controls: Complete Book, Chapter PDF, Multiple PDFs, Replace & Publish'
              )}
            </h2>
          </div>
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, 'Hindi · English · Maths · Science · Social Science · Drawing', '6 Complete UP Board Class 10 Subjects')}
          </span>
        </div>

        {/* Verified Official NCERT Class 10 Auto-Importer */}
        <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-[#071124] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <Globe className="h-4 w-4 shrink-0" />
                <span>
                  {t(
                    lang,
                    'सत्यापित आधिकारिक NCERT Class 10 अध्याय PDF ऑटो-इम्पोर्टर (%PDF- सत्यापित)',
                    'Verified Official NCERT Class 10 Chapter PDF Auto-Importer (%PDF- Verified)'
                  )}
                </span>
              </p>
              <p className="text-[11px] leading-relaxed text-[#C7C4B8]">
                {t(
                  lang,
                  'Maths (928), Science (931), English (917) व Social Science (932) की वास्तविक अध्याय PDFs सीधे ncert.nic.in से सत्यापित कर जोड़ें। Hindi (901) व Art & Drawing (936) आधिकारिक पोर्टल पर न होने से "PDF Not Available" रहेंगी जब तक Admin मैन्युअल अपलोड न करें।',
                  'Directly verifies & imports genuine NCERT chapter PDFs for Maths (928), Science (931), English (917), and Social Science (932). Hindi (901) & Art & Drawing (936) have no free official NCERT/UPMSP textbook PDFs and cleanly remain "PDF Not Available" until uploaded manually.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                value={officialImportSubject}
                disabled={importingOfficial}
                onChange={(e) => setOfficialImportSubject(e.target.value as SubjectId | 'all')}
                className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
              >
                <option value="all">{t(lang, 'सभी NCERT विषय (4 विषय)', 'All Official NCERT Subjects (4)')}</option>
                <option value="maths">{t(lang, 'गणित (928 · 14 अध्याय)', 'Mathematics (928 · 14 Ch)')}</option>
                <option value="science">{t(lang, 'विज्ञान (931 · 13 अध्याय)', 'Science (931 · 13 Ch)')}</option>
                <option value="english">{t(lang, 'अंग्रेज़ी (917 · 18 यूनिट PDFs)', 'English (917 · 18 Unit PDFs)')}</option>
                <option value="social_science">{t(lang, 'सामाजिक विज्ञान (932 · 22 अध्याय)', 'Social Science (932 · 22 Ch)')}</option>
              </select>

              <button
                type="button"
                disabled={importingOfficial}
                onClick={() => void handleImportOfficialNcert(officialImportSubject)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#071124] hover:bg-emerald-400 disabled:opacity-60 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {importingOfficial
                    ? t(lang, `आयात जारी (${officialImportPct}%)...`, `Importing (${officialImportPct}%)...`)
                    : t(lang, 'आधिकारिक NCERT PDFs आयात करें', 'Auto-Import Official NCERT PDFs')}
                </span>
              </button>
            </div>
          </div>

          {importingOfficial && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-200">
                <span>{officialImportStage}</span>
                <span className="font-mono-tabular font-bold">{officialImportPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#1E3766]">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-200"
                  style={{ width: `${officialImportPct}%` }}
                />
              </div>
            </div>
          )}

          {officialImportSummary && (
            <div className="space-y-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 text-[11px]">
              <div className="flex flex-wrap items-center gap-3 font-semibold">
                <span className="text-emerald-300">✓ {officialImportSummary.importedCount} Imported</span>
                <span className="text-sky-300">• {officialImportSummary.skippedCount} Already Present</span>
                <span className={officialImportSummary.failedCount > 0 ? 'text-rose-300' : 'text-[#959BB0]'}>
                  {officialImportSummary.failedCount} Failed
                </span>
              </div>
              <ul className="space-y-0.5 text-[#C7C4B8]">
                {officialImportSummary.details.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subjectBookHub.map((row) => {
            const sub = row.subject;
            const cb = row.activeCompleteBook;
            const isBusy = cb ? busyId === cb.id : false;

            return (
              <div
                key={`admin-hub-${sub.id}`}
                className="flex flex-col justify-between space-y-3 rounded-2xl border border-[#1E3766] bg-[#071124] p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono-tabular font-semibold text-[#959BB0]">
                        {t(lang, `विषय कोड ${sub.code}`, `Code ${sub.code}`)}
                      </p>
                      <h3 className="text-base font-bold text-[#F4F1E8]">
                        {lang === 'hi' ? `${sub.name_hi} (${sub.name_en})` : `${sub.name_en} (${sub.name_hi})`}
                      </h3>
                    </div>

                    {/* Part 5 Smart Upload Status Badge — Never show "PDF Uplabdh Nahi" if chapter PDFs exist */}
                    {row.smartStatus === 'published' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 px-2.5 py-1 text-[11px] font-bold text-emerald-300 shrink-0">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          {row.hasCompletePdf
                            ? t(lang, 'Published', 'Published')
                            : t(lang, `Published (${row.uploadedChapters}/${row.totalChapters})`, `Published (${row.uploadedChapters}/${row.totalChapters})`)}
                        </span>
                      </span>
                    )}
                    {row.smartStatus === 'failed' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-950/80 px-2.5 py-1 text-[11px] font-bold text-rose-300 shrink-0">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>{t(lang, 'Failed', 'Failed')}</span>
                      </span>
                    )}
                    {row.smartStatus === 'upload_required' && (
                      <button
                        type="button"
                        onClick={() => openSubjectBookUpload(sub.id, 'complete_book')}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-amber-400/60 bg-amber-950/50 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 hover:border-[#E8BE59] hover:text-white shrink-0"
                      >
                        <Upload className="h-3 w-3 text-[#E8BE59]" />
                        <span>{t(lang, 'PDF Uplabdh Nahi · Upload', 'PDF Not Available · Upload')}</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#C7C4B8]">
                    <span>
                      {t(
                        lang,
                        `अध्याय पुस्तक PDFs: ${row.publishedChapters}/${row.totalChapters} प्रकाशित`,
                        `Chapter PDFs: ${row.publishedChapters}/${row.totalChapters} Published`
                      )}
                    </span>
                    {row.uploadedChapters > row.publishedChapters && (
                      <span className="text-sky-300">
                        +{row.uploadedChapters - row.publishedChapters} {t(lang, 'ड्राफ़्ट', 'Draft')}
                      </span>
                    )}
                  </div>

                  {row.failedMsg && (
                    <p className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-[11px] text-rose-200">
                      {row.failedMsg}
                    </p>
                  )}

                  {cb && (
                    <div className="space-y-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-2.5 text-xs">
                      <p className="truncate font-semibold text-[#F6DC8C]" title={cb.title}>
                        {cb.title}
                      </p>
                      <p className="text-[11px] text-[#959BB0]">
                        {formatFileSize(cb.file_size_bytes)} ·{' '}
                        {t(lang, 'छात्रों के लिए लाइव', 'Live for Students')}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewPdf({
                              filename: cb.pdf_filename || '',
                              title: cb.title,
                              externalUrl: cb.storage_provider === 'firebase' || cb.storage_provider === 'supabase' ? cb.storage_url : null,
                            })
                          }
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t(lang, 'प्रीव्यू', 'Preview')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleTogglePublished(cb)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-emerald-300 hover:border-emerald-400"
                        >
                          {cb.published ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5 text-emerald-300" />}
                          <span>{cb.published ? t(lang, 'Unpublish', 'Unpublish') : t(lang, 'Publish', 'Publish')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(cb)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-[#F4F1E8] hover:border-[#D9A93E]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'Replace PDF', 'Replace PDF')}</span>
                        </button>
                        {hubDeleteId === cb.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                await handleDelete(cb);
                                setHubDeleteId(null);
                              }}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white"
                            >
                              {t(lang, 'पुष्टि', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setHubDeleteId(null)}
                              className="min-h-[34px] rounded-lg border border-[#1E3766] px-2 text-[11px] text-[#C7C4B8]"
                            >
                              {t(lang, 'रद्द', 'Cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setHubDeleteId(cb.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t(lang, 'Delete', 'Delete')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Direct 1-Tap Subject Upload Buttons */}
                <div className="grid grid-cols-1 gap-2 border-t border-[#1E3766] pt-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => openSubjectBookUpload(sub.id, 'complete_book')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#D9A93E] px-2.5 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'Complete Book', 'Upload Complete Book')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSubjectBookUpload(sub.id, 'chapter_pdf')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C]"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'Chapter PDF', 'Upload Chapter PDF')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openSubjectBookUpload(sub.id, 'bulk')}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                  >
                    <FolderTree className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'Multiple PDFs', 'Upload Multiple PDFs')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Upload Studio Mode Toggle: Bulk Multiple PDF vs Single PDF */}
      <div
        id="admin-pdf-upload-studio"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-2"
      >
        <button
          type="button"
          onClick={() => setUploadMode('bulk')}
          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors sm:flex-none ${
            uploadMode === 'bulk'
              ? 'bg-[#D9A93E] text-[#071124]'
              : 'bg-[#071124] text-[#C7C4B8] hover:text-white'
          }`}
        >
          <Upload className="h-4 w-4" />
          <span>{t(lang, 'Multiple PDF Bulk Upload (सभी 6 विषय)', 'Multiple PDF Bulk Upload (All 6 Subjects)')}</span>
        </button>

        <button
          type="button"
          onClick={() => setUploadMode('url')}
          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors sm:flex-none ${
            uploadMode === 'url'
              ? 'bg-[#D9A93E] text-[#071124]'
              : 'bg-[#071124] text-[#C7C4B8] hover:text-white'
          }`}
        >
          <Globe className="h-4 w-4" />
          <span>{t(lang, 'PDF URL से आयात (एक/अनेक)', 'Import from PDF URL')}</span>
        </button>

        <button
          type="button"
          onClick={() => setUploadMode('single')}
          className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors sm:flex-none ${
            uploadMode === 'single'
              ? 'bg-[#D9A93E] text-[#071124]'
              : 'bg-[#071124] text-[#C7C4B8] hover:text-white'
          }`}
        >
          <FileText className="h-4 w-4" />
          <span>
            {editingId
              ? t(lang, `PDF बदलें / संपादित (#${editingId})`, `Replace / Edit PDF (#${editingId})`)
              : t(lang, 'संपूर्ण पुस्तक / अध्याय एकल PDF अपलोड', 'Complete Book / Chapter Single Upload')}
          </span>
        </button>
      </div>

      {uploadMode === 'bulk' && (
        <AdminBulkPdfUploader
          lang={lang}
          allChapters={allChapters}
          storageStatus={storageStatus}
          firebaseAdminLinked={firebaseAdminLinked}
          presetSubject={bulkPreset.subject}
          presetContentType={bulkPreset.contentType}
          presetNonce={bulkPreset.nonce}
          onRequestGoogleAdminLink={onRequestGoogleAdminLink}
          onPreviewPdf={onPreviewPdf}
          onFeedback={onFeedback}
          onBatchComplete={() => {
            void loadPdfs();
            onContentChanged();
          }}
        />
      )}

      {uploadMode === 'url' && (
        <AdminUrlPdfImporter
          lang={lang}
          allChapters={allChapters}
          firebaseAdminLinked={firebaseAdminLinked}
          onPreviewPdf={onPreviewPdf}
          onFeedback={onFeedback}
          onImportComplete={() => {
            void loadPdfs();
            onContentChanged();
          }}
        />
      )}

      {/* PDF Upload & Edit Studio Form */}
      {uploadMode === 'single' && (
      <form
        id="admin-pdf-upload-studio"
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#F4F1E8]">
              {editingId
                ? t(lang, `PDF संपादित करें (#${editingId})`, `Edit PDF Record (#${editingId})`)
                : t(lang, 'नया PDF अपलोड करें (विषय, अध्याय, वर्ष व प्रकार के अनुसार)', 'Upload New PDF (By Subject, Chapter, Year & Content Type)')}
            </h2>
            <p className="mt-0.5 text-xs text-[#959BB0]">
              {t(
                lang,
                'केवल .pdf फ़ाइलें (अधिकतम 25 MB) · स्वचालित डुप्लिकेट SHA-256 जाँच · लाइव अपलोड प्रोग्रेस · Firestore मेटाडेटा सिंक',
                'PDF format only (max 25 MB) · Automatic SHA-256 duplicate check · Live upload progress · Firestore metadata sync'
              )}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t(lang, 'संपादन रद्द करें', 'Cancel Edit')}</span>
            </button>
          )}
        </div>

        {localAlert && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs font-medium ${
              localAlert.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
            }`}
          >
            {localAlert.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{localAlert.text}</span>
          </div>
        )}

        {/* Taxonomy Row: Subject, Chapter, Year, Content Type */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, '1. विषय चुनें *', '1. Subject *')}</span>
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value as SubjectId);
                setChapterId('');
              }}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, s.name_hi, s.name_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, '2. अध्याय चुनें', '2. Chapter')}</span>
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="">{t(lang, 'संपूर्ण विषय (सभी अध्याय)', 'Full Subject (All Chapters)')}</option>
              {subjectChapters.map((ch) => (
                <option key={ch.id} value={String(ch.id)}>
                  {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, '3. वर्ष (Year)', '3. Exam Year')}</span>
            <select
              value={examYear}
              onChange={(e) => setExamYear(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="">{t(lang, 'वर्ष लागू नहीं / सामान्य', 'General / Not Year-Specific')}</option>
              {PDF_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, '4. कंटेंट प्रकार (Type) *', '4. Content Type *')}
            </span>
            <select
              value={contentType}
              onChange={(e) => setContentType(e.target.value as CmsPdfContentType)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              {CMS_PDF_TYPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {t(lang, opt.hi, opt.en)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Title, Source & Description */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'PDF शीर्षक *', 'PDF Title *')}
            </span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(
                lang,
                'उदा. विज्ञान अध्याय 1 — रासायनिक अभिक्रियाएँ पूर्ण नोट्स PDF',
                'e.g. Science Ch 1 — Chemical Reactions Complete Notes PDF'
              )}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'स्रोत / सत्यापन संदर्भ (Source)', 'Source / Verification Reference')}
            </span>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="UPMSP Official / NCERT / Set 824(EJ)"
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, 'संक्षिप्त विवरण (वैकल्पिक)', 'Short Description (Optional)')}
          </span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              lang,
              'छात्रों के लिए इस PDF की मुख्य विशेषताएँ या कवर किए गए टॉपिक लिखें...',
              'Brief summary of topics covered in this PDF for students...'
            )}
            className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
          />
        </label>

        {/* Storage Target + File Picker */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
            <p className="text-xs font-semibold text-[#F6DC8C]">
              {t(lang, 'PDF स्टोरेज स्थान चुनें', 'Choose PDF Storage Destination')}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStorageProvider('server')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                  storageProvider === 'server'
                    ? 'border-[#D9A93E] bg-[#0B1830] text-[#F6DC8C]'
                    : 'border-[#1E3766] text-[#959BB0] hover:text-white'
                }`}
              >
                <HardDrive className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                <div>
                  <p className="font-semibold">{t(lang, 'App Server Storage', 'App Server Storage')}</p>
                  <p className="text-[10px] text-emerald-300">{t(lang, 'तुरंत सक्रिय + प्रीमीयम लॉक', 'Active now + Premium lock')}</p>
                </div>
              </button>

              <button
                type="button"
                disabled={!storageStatus?.enabled}
                onClick={() => setStorageProvider('firebase')}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                  !storageStatus?.enabled
                    ? 'cursor-not-allowed border-[#1E3766]/60 bg-[#071124]/60 text-[#6E7790]'
                    : storageProvider === 'firebase'
                      ? 'border-emerald-400 bg-emerald-950/30 text-emerald-200'
                      : 'border-[#1E3766] text-[#959BB0] hover:text-white'
                }`}
              >
                <Cloud className="h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Firebase Storage</p>
                  <p className="text-[10px]">
                    {storageStatus?.enabled
                      ? t(lang, 'सक्रिय — सीधा क्लाउड अपलोड', 'Enabled — Direct Cloud Upload')
                      : t(lang, 'Console में Enable करना शेष', 'Enable in Console first')}
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-dashed border-[#D9A93E]/60 bg-[#071124] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F6DC8C]">
                {editingId
                  ? t(lang, 'नई PDF फ़ाइल चुनें (वैकल्पिक — बदलने हेतु)', 'Choose Replacement PDF (Optional)')
                  : t(lang, 'फ़ोन या कंप्यूटर से PDF चुनें * (अधिकतम 25 MB)', 'Select PDF from Phone / Device Storage * (Max 25 MB)')}
              </span>
              <Upload className="h-4 w-4 text-[#E8BE59]" />
            </div>

            <label className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D9A93E] bg-[#0B1830] px-4 py-3 text-xs font-bold text-[#F6DC8C] transition-colors hover:bg-[#102347] active:scale-[0.99]">
              <Upload className="h-4 w-4 text-[#E8BE59]" />
              <span>
                {selectedFile
                  ? t(lang, 'दूसरी PDF फ़ाइल चुनें', 'Choose Another PDF File')
                  : t(lang, 'फ़ोन स्टोरेज से PDF चुनें (.pdf)', 'Select PDF from Phone Storage (.pdf)')}
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            {selectedFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B1830] px-3 py-2 text-[11px] text-emerald-300">
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    ✓ {selectedFile.name} ({formatFileSize(selectedFile.size)})
                  </span>
                  {selectedHash && (
                    <span className="font-mono-tabular text-[10px] text-[#959BB0]">
                      SHA-256: {selectedHash.slice(0, 10)}…
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setLocalPreviewFile(selectedFile)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#071124] px-3 py-1.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#E8BE59] whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t(lang, 'PDF प्रीव्यू देखें', 'Preview PDF')}</span>
                </button>
              </div>
            )}

            {fileError && (
              <p className="text-[11px] font-semibold text-rose-300">{fileError}</p>
            )}
          </div>
        </div>

        {/* Duplicate File Warning */}
        {duplicateInfo && (
          <div className="rounded-xl border border-amber-500/50 bg-amber-950/30 p-4 text-xs text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="space-y-2">
                <p className="font-bold">
                  {t(
                    lang,
                    `डुप्लिकेट फ़ाइल मिली: "${duplicateInfo.title}" (${duplicateInfo.pdf_original_name}) पहले से अपलोड है।`,
                    `Duplicate File Detected: "${duplicateInfo.title}" (${duplicateInfo.pdf_original_name}) is already uploaded.`
                  )}
                </p>
                <label className="inline-flex items-center gap-2 text-[11px] text-amber-100">
                  <input
                    type="checkbox"
                    checked={allowDuplicate}
                    onChange={(e) => setAllowDuplicate(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#D9A93E]"
                  />
                  <span>
                    {t(
                      lang,
                      'मैं जानता हूँ कि यह डुप्लिकेट है, फिर भी इसे अलग प्रविष्टि के रूप में अपलोड करें।',
                      'I confirm this is intentional — upload as a separate entry anyway.'
                    )}
                  </span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Access, Publish & Verification Switches */}
        <div className="flex flex-wrap items-center gap-5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={isPremium}
              onChange={(e) => setIsPremium(e.target.checked)}
              className="h-4 w-4 rounded accent-[#D9A93E]"
            />
            <span className="font-semibold text-[#F6DC8C]">
              {t(lang, 'केवल ₹49 प्रीमीयम छात्रों के लिए (Premium Only)', 'Premium Only (₹49 Active Students)')}
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-500"
            />
            <span className="font-semibold text-emerald-300">
              {t(lang, 'तुरंत प्रकाशित करें (Published)', 'Publish Immediately')}
            </span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              className="h-4 w-4 rounded accent-sky-400"
            />
            <span className="font-semibold text-[#C7C4B8]">
              {t(lang, 'सत्यापित सामग्री (Verified)', 'Verified Content')}
            </span>
          </label>
        </div>

        {/* Live Upload Progress Bar */}
        {uploading && (
          <div className="space-y-1.5 rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#F6DC8C]">
              <span>{uploadStage}</span>
              <span className="font-mono-tabular">{uploadProgress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1E3766]">
              <div
                className="h-full rounded-full bg-[#D9A93E] transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Inline Upload Result Banner beside Submit Button for Android Mobile Visibility */}
        {localAlert && (
          <div
            className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs font-medium ${
              localAlert.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
            }`}
          >
            {localAlert.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <span>{localAlert.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={uploading || Boolean(fileError)}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-3 text-sm font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] disabled:opacity-60 sm:w-auto"
          >
            <Upload className="h-4 w-4" />
            <span>
              {uploading
                ? t(lang, `अपलोड हो रहा है (${uploadProgress}%)...`, `Uploading (${uploadProgress}%)...`)
                : editingId
                  ? published
                    ? t(lang, 'PDF बदलें व प्रकाशित करें', 'Replace PDF & Publish')
                    : t(lang, 'PDF बदलाव सहेजें', 'Save Changes')
                  : published
                    ? t(lang, 'अपलोड और प्रकाशित करें (Upload & Publish)', 'Upload and Publish')
                    : t(lang, 'PDF अपलोड करें (Save Uploaded Draft)', 'Upload PDF (Save Draft)')}
            </span>
          </button>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[48px] items-center rounded-xl border border-[#1E3766] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              {t(lang, 'रीसेट', 'Reset')}
            </button>
          )}
        </div>
      </form>
      )}

      {/* Filter & Manage Uploaded PDFs List */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#F4F1E8]">
              {t(lang, `अपलोड की गई PDF लाइब्रेरी (${filteredPdfs.length})`, `Uploaded PDF Library (${filteredPdfs.length})`)}
            </h3>
            <p className="text-xs text-[#959BB0]">
              {t(
                lang,
                'यहाँ से किसी भी PDF को Publish/Unpublish, Free/Premium, संपादित (Edit), प्रीव्यू या डिलीट करें।',
                'Publish/Unpublish, toggle Free/Premium, Edit, Preview, or Delete any uploaded PDF.'
              )}
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(lang, 'PDF खोजें...', 'Search PDFs...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] py-2 pl-9 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <select
            value={filterSubject}
            onChange={(e) => {
              setFilterSubject(e.target.value as SubjectId | 'all');
              setFilterChapterId('all');
            }}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
          >
            <option value="all">{t(lang, 'सभी विषय', 'All Subjects')}</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(lang, s.name_hi, s.name_en)}
              </option>
            ))}
          </select>

          <select
            value={filterChapterId}
            disabled={filterSubject === 'all'}
            onChange={(e) => setFilterChapterId(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8] disabled:opacity-50"
          >
            <option value="all">
              {filterSubject === 'all'
                ? t(lang, 'अध्याय (विषय चुनें)', 'Chapter (Pick Subject)')
                : t(lang, 'सभी अध्याय', 'All Chapters')}
            </option>
            {filterSubjectChapters.map((ch) => (
              <option key={ch.id} value={String(ch.id)}>
                {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
              </option>
            ))}
          </select>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as CmsPdfContentType | 'all')}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
          >
            <option value="all">{t(lang, 'सभी प्रकार', 'All Types')}</option>
            {CMS_PDF_TYPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {t(lang, opt.hi, opt.en)}
              </option>
            ))}
          </select>

          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
          >
            <option value="all">{t(lang, 'सभी वर्ष', 'All Years')}</option>
            {PDF_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'all' | 'published' | 'unpublished')}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
          >
            <option value="all">{t(lang, 'सभी स्थिति', 'All Status')}</option>
            <option value="published">{t(lang, 'प्रकाशित (Published)', 'Published')}</option>
            <option value="unpublished">{t(lang, 'अप्रकाशित (Draft)', 'Unpublished')}</option>
          </select>

          <select
            value={filterAccess}
            onChange={(e) => setFilterAccess(e.target.value as 'all' | 'free' | 'premium')}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
          >
            <option value="all">{t(lang, 'Free + Premium', 'Free + Premium')}</option>
            <option value="free">{t(lang, 'निःशुल्क (Free)', 'Free Only')}</option>
            <option value="premium">{t(lang, 'प्रीमीयम (₹49)', 'Premium Only')}</option>
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[#959BB0]">
            {t(lang, 'PDF सूची लोड हो रही है...', 'Loading PDF library...')}
          </p>
        ) : filteredPdfs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-8 text-center text-xs text-[#959BB0]">
            {t(
              lang,
              'इस फ़िल्टर में अभी कोई CMS PDF अपलोड नहीं है। ऊपर दिए फ़ॉर्म से पहली PDF अपलोड करें।',
              'No CMS PDFs match this filter yet. Upload your first PDF using the studio form above.'
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredPdfs.map((item) => {
              const subj = SUBJECT_MAP[item.subject];
              const isBusy = busyId === item.id;
              const hasDownloadableFile = Boolean(
                (item.storage_provider === 'firebase' && item.storage_url) || item.pdf_filename
              );

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-[#E8BE59]">
                        {subj ? t(lang, subj.name_hi, subj.name_en) : item.subject}
                      </span>
                      <span className="text-[#6E7790]">·</span>
                      <span className="text-[#C7C4B8]">{typeLabel(item.content_type)}</span>
                      {item.exam_year && (
                        <>
                          <span className="text-[#6E7790]">·</span>
                          <span className="font-mono-tabular text-sky-300">{item.exam_year}</span>
                        </>
                      )}
                      <span className="text-[#6E7790]">·</span>
                      <span className="font-mono-tabular text-[#959BB0]">
                        {formatFileSize(item.file_size_bytes)}
                      </span>
                      <span className="text-[#6E7790]">·</span>
                      <span className="inline-flex items-center gap-1 text-[#959BB0]">
                        <Calendar className="h-3 w-3" />
                        {formatUploadDate(item.created_at)}
                      </span>
                      <span className="text-[#6E7790]">·</span>
                      <span
                        className={`font-semibold ${
                          item.published ? 'text-emerald-300' : 'text-sky-300'
                        }`}
                      >
                        {item.published ? t(lang, 'प्रकाशित (Published)', 'Published') : t(lang, 'अपलोड (Uploaded Draft)', 'Uploaded')}
                      </span>
                      {item.is_premium === 1 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#F6DC8C]">
                          <Crown className="h-3 w-3 text-[#D9A93E]" />
                          {t(lang, 'प्रीमीयम', 'Premium')}
                        </span>
                      ) : (
                        <span className="font-semibold text-emerald-300">
                          {t(lang, 'निःशुल्क', 'Free')}
                        </span>
                      )}
                      {item.storage_provider === 'firebase' ? (
                        isOfficialPublicPdfUrl(item.storage_url) ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <Globe className="h-3 w-3" /> {t(lang, 'आधिकारिक स्रोत', 'Official Source')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-sky-300">
                            <Cloud className="h-3 w-3" /> Firebase
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#959BB0]">
                          <HardDrive className="h-3 w-3" /> Server
                        </span>
                      )}
                      {item.verified && <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />}
                    </div>

                    <p className="flex items-center gap-2 text-sm font-bold text-[#F4F1E8]">
                      <FileText className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                      <span className="truncate">{item.title}</span>
                    </p>
                    {item.description && (
                      <p className="line-clamp-2 text-xs text-[#C7C4B8]">{item.description}</p>
                    )}
                    <p className="text-[11px] text-[#959BB0]">
                      {item.chapter ? `${item.chapter} · ` : ''}
                      {item.pdf_original_name}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(item.pdf_filename || item.storage_url) && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPdf({
                            filename: item.pdf_filename || '',
                            title: item.title,
                            externalUrl: item.storage_provider === 'firebase' || item.storage_provider === 'supabase' ? item.storage_url : null,
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#D9A93E]/60"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t(lang, 'देखें', 'View')}</span>
                      </button>
                    )}

                    {hasDownloadableFile && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadPdfSecure({
                            filename: item.pdf_filename,
                            externalUrl: item.storage_provider === 'firebase' || item.storage_provider === 'supabase' ? item.storage_url : null,
                            downloadName: item.pdf_original_name,
                          }).catch((err) =>
                            setLocalAlert({
                              type: 'error',
                              text: err instanceof Error ? err.message : t(lang, 'PDF डाउनलोड विफल रहा।', 'PDF download failed.'),
                            })
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t(lang, 'डाउनलोड', 'Download')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePublished(item)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-emerald-400/60 hover:text-white"
                    >
                      {item.published ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5 text-emerald-300" />}
                      <span>{item.published ? t(lang, 'अप्रकाशित करें', 'Unpublish') : t(lang, 'प्रकाशित करें', 'Publish')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTogglePremium(item)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                    >
                      {item.is_premium ? <Unlock className="h-3.5 w-3.5 text-emerald-300" /> : <Lock className="h-3.5 w-3.5 text-[#E8BE59]" />}
                      <span>{item.is_premium ? t(lang, 'Free करें', 'Make Free') : t(lang, 'Premium करें', 'Make Premium')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'बदलें / संपादित', 'Replace / Edit')}</span>
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                          className="min-h-[36px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white hover:bg-rose-500"
                        >
                          {t(lang, 'पुष्टि करें', 'Confirm')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] rounded-lg border border-[#1E3766] px-2 text-[11px] text-[#C7C4B8]"
                        >
                          {t(lang, 'रद्द', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'हटाएं', 'Delete')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {localPreviewFile && (
        <PdfViewerModal
          localFile={localPreviewFile}
          downloadName={localPreviewFile.name}
          title={title.trim() || localPreviewFile.name}
          lang={lang}
          onClose={() => setLocalPreviewFile(null)}
        />
      )}
    </div>
  );
}
