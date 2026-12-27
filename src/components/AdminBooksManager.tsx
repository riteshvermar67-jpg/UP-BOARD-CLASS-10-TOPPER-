import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Globe,
  Lock,
  Search,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type {
  AdminPdfUploadPreset,
  ChapterItem,
  CmsPdfItem,
  ContentLabel,
  Language,
  StudyMaterial,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { deleteMaterialFromFirestore, syncCmsPdfToFirestore, syncMaterialToFirestore } from '../lib/firestoreSync.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  materials: StudyMaterial[];
  firebaseAdminLinked: boolean;
  onPreviewPdf: (pdf: { filename: string; title: string; externalUrl?: string | null }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onContentChanged: () => void;
  onOpenPdfPreset?: (preset: Omit<AdminPdfUploadPreset, 'nonce'>) => void;
}

export function AdminBooksManager({
  lang,
  allChapters,
  materials,
  firebaseAdminLinked,
  onPreviewPdf,
  onFeedback,
  onContentChanged,
  onOpenPdfPreset,
}: Props) {
  const [cmsBooks, setCmsBooks] = useState<CmsPdfItem[]>([]);
  const [loadingCmsBooks, setLoadingCmsBooks] = useState(true);
  const [importingSubject, setImportingSubject] = useState<SubjectId | 'all' | null>(null);

  const loadCmsBooks = useCallback(async () => {
    setLoadingCmsBooks(true);
    try {
      const res = await apiRequest<{ pdfs: CmsPdfItem[] }>('/api/admin/pdfs?contentType=book');
      setCmsBooks(res.pdfs || []);
    } catch {
      setCmsBooks([]);
    } finally {
      setLoadingCmsBooks(false);
    }
  }, []);

  useEffect(() => {
    void loadCmsBooks();
  }, [loadCmsBooks]);

  const handleQuickOfficialImport = async (target: SubjectId | 'all') => {
    const queue: SubjectId[] = target === 'all' ? ['maths', 'science', 'english', 'social_science'] : [target];
    setImportingSubject(target);
    onFeedback(null);
    let totalImported = 0;
    let totalSkipped = 0;
    let totalFailed = 0;
    try {
      for (const subId of queue) {
        const res = await apiRequest<{
          importedCount: number;
          skippedCount: number;
          failedCount: number;
          imported: CmsPdfItem[];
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
              (item.pdf_filename ? `${window.location.origin}/api/pdfs/${item.pdf_filename}?mode=view` : undefined);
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
      }
      onFeedback({
        type: totalFailed > 0 && totalImported === 0 ? 'error' : 'success',
        text: t(
          lang,
          `आधिकारिक NCERT पुस्तक आयात: ${totalImported} नई PDF जोड़ी गईं, ${totalSkipped} पहले से मौजूद, ${totalFailed} विफल।`,
          `Official NCERT Book Import: ${totalImported} imported, ${totalSkipped} already present, ${totalFailed} failed.`
        ),
      });
      await loadCmsBooks();
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err?.message || t(lang, 'आधिकारिक पुस्तक आयात विफल।', 'Failed to import official books.'),
      });
    } finally {
      setImportingSubject(null);
    }
  };
  const [editingId, setEditingId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<SubjectId>('hindi');
  const [chapterId, setChapterId] = useState<string>('');
  const [label, setLabel] = useState<ContentLabel>('verified');
  const [titleHi, setTitleHi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [contentHi, setContentHi] = useState('');
  const [isPremium, setIsPremium] = useState(false);
  const [published, setPublished] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localPreviewFile, setLocalPreviewFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const books = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return materials.filter((m) => {
      if (m.category !== 'book') return false;
      if (filterSubject !== 'all' && m.subject_id !== filterSubject) return false;
      if (q && !m.title_hi.toLowerCase().includes(q) && !(m.title_en || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [materials, filterSubject, searchQuery]);

  const subjectChapters = useMemo(
    () => allChapters.filter((ch) => ch.subject_id === subjectId),
    [allChapters, subjectId]
  );

  const resetForm = () => {
    setEditingId(null);
    setChapterId('');
    setTitleHi('');
    setTitleEn('');
    setContentHi('');
    setLabel('verified');
    setIsPremium(false);
    setPublished(true);
    setPdfFile(null);
    setFileError('');
    setProgress(0);
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleFilePick = async (file: File | null) => {
    setFileError('');
    if (!file) {
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(null);
    if (!titleHi.trim()) {
      onFeedback({ type: 'error', text: t(lang, 'पुस्तक का शीर्षक अनिवार्य है।', 'Book title is required.') });
      return;
    }

    setSaving(true);
    setProgress(10);
    try {
      let uploadedPdfUrl = '';
      let uploadedPdfFilename = '';
      let uploadedPdfName = '';
      if (pdfFile) {
        const up = await uploadFileDirectToSupabase({
          file: pdfFile,
          kind: 'pdf',
          folder: `books-${subjectId}`,
          onProgress: (st) => {
            setUploadProgress(st);
            setProgress(st.percent);
          },
        });
        uploadedPdfUrl = up.provider === 'supabase' ? up.publicUrl : '';
        uploadedPdfFilename = up.provider === 'server' ? (up.filename || up.objectPath) : '';
        uploadedPdfName = up.originalName;
      }

      const res = await apiRequest<{
        id?: number;
        pdf_filename?: string | null;
        pdf_original_name?: string | null;
      }>(editingId ? `/api/admin/materials/${editingId}` : '/api/admin/materials', {
        method: editingId ? 'PUT' : 'POST',
        body: JSON.stringify({
          subject_id: subjectId,
          chapter_id: chapterId || undefined,
          category: 'book',
          content_label: label,
          title_hi: titleHi.trim(),
          title_en: (titleEn || titleHi).trim(),
          content_hi: contentHi.trim(),
          content_en: contentHi.trim(),
          is_premium: isPremium ? '1' : '0',
          published: published ? '1' : '0',
          storage_url: uploadedPdfUrl || undefined,
          uploaded_filename: uploadedPdfFilename || undefined,
          pdf_original_name: uploadedPdfName || undefined,
        }),
      });
      setUploadProgress(IDLE_UPLOAD_PROGRESS);

      const savedId = editingId || res.id;
      if (firebaseAdminLinked && savedId) {
        void syncMaterialToFirestore(savedId, {
          subjectId,
          chapterId: chapterId ? Number(chapterId) : null,
          category: 'book',
          contentLabel: label,
          titleHi: titleHi.trim(),
          titleEn: (titleEn || titleHi).trim(),
          contentHi: contentHi.trim(),
          contentEn: contentHi.trim(),
          pdfFilename: res.pdf_filename || null,
          pdfOriginalName: res.pdf_original_name || null,
          isPremium,
        }).catch(() => {});
      }

      onFeedback({
        type: 'success',
        text: editingId
          ? t(lang, 'पुस्तक रिकॉर्ड अपडेट किया गया।', 'Book record updated.')
          : t(lang, 'नई पुस्तक सफलतापूर्वक जोड़ी गई।', 'New book added successfully.'),
      });
      resetForm();
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'पुस्तक सहेजने में त्रुटि।', 'Failed to save book.') });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublished = async (book: StudyMaterial) => {
    try {
      const nextPub = book.published === 0 ? 1 : 0;
      await apiRequest(`/api/admin/materials/${book.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ published: nextPub }),
      });
      if (firebaseAdminLinked) {
        void syncMaterialToFirestore(book.id, {
          subjectId: book.subject_id,
          chapterId: book.chapter_id,
          category: 'book',
          contentLabel: book.content_label,
          titleHi: book.title_hi,
          titleEn: book.title_en,
          contentHi: book.content_hi,
          contentEn: book.content_en,
          pdfFilename: book.pdf_filename,
          pdfOriginalName: book.pdf_original_name,
          isPremium: book.is_premium === 1,
        }).catch(() => {});
      }
      onFeedback({
        type: 'success',
        text: nextPub
          ? t(lang, 'पुस्तक प्रकाशित (Published) की गई।', 'Book published.')
          : t(lang, 'पुस्तक अप्रकाशित (Draft) की गई।', 'Book unpublished.'),
      });
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'स्थिति बदलने में त्रुटि।', 'Failed to update status.') });
    }
  };

  const handleTogglePremium = async (book: StudyMaterial) => {
    try {
      const nextPrem = book.is_premium ? 0 : 1;
      await apiRequest(`/api/admin/materials/${book.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_premium: nextPrem }),
      });
      if (firebaseAdminLinked) {
        void syncMaterialToFirestore(book.id, {
          subjectId: book.subject_id,
          chapterId: book.chapter_id,
          category: 'book',
          contentLabel: book.content_label,
          titleHi: book.title_hi,
          titleEn: book.title_en,
          contentHi: book.content_hi,
          contentEn: book.content_en,
          pdfFilename: book.pdf_filename,
          pdfOriginalName: book.pdf_original_name,
          isPremium: nextPrem === 1,
        }).catch(() => {});
      }
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'प्रीमीयम स्थिति बदलने में त्रुटि।', 'Failed to update premium status.') });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/materials/${id}`, { method: 'DELETE' });
      if (firebaseAdminLinked) {
        void deleteMaterialFromFirestore(id).catch(() => {});
      }
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      onFeedback({ type: 'success', text: t(lang, 'पुस्तक सफलतापूर्वक हटाई गई।', 'Book deleted successfully.') });
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'पुस्तक हटाने में त्रुटि।', 'Failed to delete book.') });
    }
  };

  const subjectHubRows = useMemo(() => {
    return SUBJECTS.map((sub) => {
      const subChs = allChapters.filter((c) => c.subject_id === sub.id);
      const subBooks = cmsBooks.filter((b) => b.subject === sub.id);
      const completeBook = subBooks.find((b) => !b.chapter_id && b.published) || subBooks.find((b) => !b.chapter_id) || null;
      const chapIds = new Set(subBooks.filter((b) => b.chapter_id).map((b) => Number(b.chapter_id)));
      const hasOfficialNcert = sub.id === 'maths' || sub.id === 'science' || sub.id === 'english' || sub.id === 'social_science';
      return {
        subject: sub,
        totalChapters: subChs.length,
        chapterBookCount: chapIds.size,
        completeBook,
        hasOfficialNcert,
      };
    });
  }, [allChapters, cmsBooks]);

  return (
    <div className="space-y-6">
      {/* 6-Subject Digital Book Library Management Hub */}
      <section className="space-y-4 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#1E3766] pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[#F4F1E8]">
              {t(lang, 'सभी 6 विषयों के डिजिटल बुक PDF प्रबंधन (6-Subject Book Hub)', 'All 6 Subjects — Digital Book PDF Hub')}
            </h2>
            <p className="mt-0.5 text-xs text-[#C7C4B8]">
              {t(
                lang,
                'संपूर्ण पुस्तक PDF, अध्यायवार PDFs, Multiple PDF Upload व सत्यापित NCERT ऑटो-आयात एक ही स्थान से नियंत्रित करें।',
                'Manage Complete Book PDFs, Chapter PDFs, Multiple PDFs Upload, and Verified Official NCERT Imports across all 6 subjects.'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={importingSubject !== null}
            onClick={() => void handleQuickOfficialImport('all')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-[#071124] hover:bg-emerald-400 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Globe className="h-3.5 w-3.5" />
            <span>
              {importingSubject === 'all'
                ? t(lang, 'आयात जारी...', 'Importing NCERT...')
                : t(lang, 'सभी NCERT पुस्तकें ऑटो-आयात करें', 'Auto-Import Official NCERT Books')}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {subjectHubRows.map((row) => {
            const sub = row.subject;
            return (
              <div key={sub.id} className="flex flex-col justify-between space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono-tabular text-[#959BB0]">Code {sub.code}</p>
                      <h3 className="text-sm font-bold text-[#F4F1E8]">
                        {t(lang, sub.name_hi, sub.name_en)}
                      </h3>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        row.completeBook || row.chapterBookCount > 0
                          ? 'bg-emerald-950/70 text-emerald-300'
                          : 'bg-amber-950/60 text-amber-200'
                      }`}
                    >
                      {row.completeBook
                        ? 'Complete Book Live'
                        : row.chapterBookCount > 0
                          ? `Published (${row.chapterBookCount}/${row.totalChapters})`
                          : t(lang, 'PDF Uplabdh Nahi', 'PDF Not Available')}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#C7C4B8]">
                    {t(
                      lang,
                      `अध्याय PDF: ${loadingCmsBooks ? '...' : row.chapterBookCount}/${row.totalChapters}`,
                      `Chapter PDFs: ${loadingCmsBooks ? '...' : row.chapterBookCount}/${row.totalChapters}`
                    )}
                  </p>
                  {row.completeBook && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 py-1.5 text-[11px]">
                      <span className="truncate font-semibold text-[#F6DC8C]">{row.completeBook.title}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPdf({
                            filename: row.completeBook!.pdf_filename || '',
                            title: row.completeBook!.title,
                            externalUrl:
                              row.completeBook!.storage_provider === 'firebase'
                                ? row.completeBook!.storage_url
                                : null,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[#E8BE59] hover:text-white shrink-0"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t(lang, 'देखें', 'View')}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-[#1E3766] pt-2.5">
                  {row.hasOfficialNcert && (
                    <button
                      type="button"
                      disabled={importingSubject !== null}
                      onClick={() => void handleQuickOfficialImport(sub.id)}
                      className="inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-950/60 disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {importingSubject === sub.id
                          ? t(lang, 'NCERT आयात जारी...', 'Importing NCERT...')
                          : t(lang, 'NCERT अध्याय PDFs ऑटो-आयात करें', 'Import Official NCERT Chapters')}
                      </span>
                    </button>
                  )}

                  {onOpenPdfPreset && (
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenPdfPreset({ subject: sub.id, chapterId: '', contentType: 'book', mode: 'single' })}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg bg-[#D9A93E] px-2 text-[10px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <Upload className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t(lang, 'Full Book', 'Full Book')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdfPreset({
                            subject: sub.id,
                            chapterId: allChapters.find((c) => c.subject_id === sub.id)?.id || '',
                            contentType: 'book',
                            mode: 'single',
                          })
                        }
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-2 text-[10px] font-semibold text-[#F6DC8C]"
                      >
                        <BookOpen className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t(lang, 'Chapter', 'Chapter')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenPdfPreset({ subject: sub.id, chapterId: '', contentType: 'book', mode: 'bulk' })}
                        className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2 text-[10px] font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        <FolderTree className="h-3 w-3 shrink-0" />
                        <span className="truncate">{t(lang, 'Multiple', 'Multiple')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
          <div>
            <h2 className="text-base font-bold text-[#F4F1E8]">
              {editingId
                ? t(lang, `पुस्तक संपादित करें (#${editingId})`, `Edit Book (#${editingId})`)
                : t(lang, 'पुस्तकें व NCERT/UPMSP पाठ्यपुस्तक प्रबंधन (Manage Books)', 'Books & NCERT/UPMSP Textbook Management')}
            </h2>
            <p className="mt-0.5 text-xs text-[#959BB0]">
              {t(
                lang,
                'सभी 6 विषयों की पुस्तकें, अध्याय PDF और विवरण जोड़ें, संपादित करें या Publish/Unpublish करें।',
                'Add, edit, delete, or Publish/Unpublish textbooks & chapter book PDFs across all 6 subjects.'
              )}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-2.5 text-xs text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t(lang, 'रद्द करें', 'Cancel')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value as SubjectId);
                setChapterId('');
              }}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8]"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, s.name_hi, s.name_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय (वैकल्पिक)', 'Chapter (Optional)')}</span>
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8]"
            >
              <option value="">{t(lang, 'संपूर्ण पुस्तक (सभी अध्याय)', 'Complete Book (All Chapters)')}</option>
              {subjectChapters.map((ch) => (
                <option key={ch.id} value={String(ch.id)}>
                  {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'लेबल', 'Label')}</span>
            <select
              value={label}
              onChange={(e) => setLabel(e.target.value as ContentLabel)}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8]"
            >
              <option value="verified">{t(lang, 'सत्यापित पुस्तक (Verified)', 'Verified Textbook')}</option>
              <option value="practice">{t(lang, 'अभ्यास / रेफरेंस (Practice)', 'Practice / Reference')}</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'पुस्तक शीर्षक (हिन्दी) *', 'Book Title (Hindi) *')}</span>
            <input
              type="text"
              required
              value={titleHi}
              onChange={(e) => setTitleHi(e.target.value)}
              placeholder={t(lang, 'उदा. NCERT गणित कक्षा 10 — अध्याय 1 वास्तविक संख्याएँ', 'e.g. NCERT Maths Class 10 — Ch 1 Real Numbers')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'पुस्तक शीर्षक (अंग्रेज़ी)', 'Book Title (English)')}</span>
            <input
              type="text"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Optional English title"
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8]"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'पुस्तक परिचय / अध्याय सारांश', 'Book Overview / Chapter Notes')}</span>
          <textarea
            rows={2}
            value={contentHi}
            onChange={(e) => setContentHi(e.target.value)}
            placeholder={t(lang, 'पुस्तक या अध्याय का संक्षिप्त विवरण...', 'Short book or chapter overview...')}
            className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-xs text-[#F4F1E8]"
          />
        </label>

        <div className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#F6DC8C]">
              {t(lang, 'पुस्तक PDF अपलोड करें (कोई MB लिमिट नहीं)', 'Upload Book PDF (No MB limit)')}
            </label>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,application/pdf"
              onChange={(e) => void handleFilePick(e.target.files?.[0] || null)}
              className="block text-xs text-[#C7C4B8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#D9A93E] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#071124]"
            />
            {pdfFile && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <p className="text-[11px] text-emerald-300">
                  ✓ {pdfFile.name} ({formatFileSize(pdfFile.size)})
                </p>
                <button
                  type="button"
                  onClick={() => setLocalPreviewFile(pdfFile)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:border-[#E8BE59]"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t(lang, 'PDF प्रीव्यू', 'Preview PDF')}</span>
                </button>
              </div>
            )}
            <DirectUploadProgress state={uploadProgress} />
            {fileError && <p className="text-[11px] font-semibold text-rose-300">{fileError}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={isPremium}
                onChange={(e) => setIsPremium(e.target.checked)}
                className="h-4 w-4 accent-[#D9A93E]"
              />
              <span className="font-semibold text-[#F6DC8C]">{t(lang, 'प्रीमीयम (₹49)', 'Premium')}</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              <span className="font-semibold text-emerald-300">{t(lang, 'प्रकाशित', 'Published')}</span>
            </label>
          </div>
        </div>

        {saving && (
          <div className="space-y-1 rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-3">
            <div className="flex justify-between text-xs text-[#F6DC8C]">
              <span>{t(lang, 'अपलोड व सेव हो रहा है...', 'Uploading & saving...')}</span>
              <span className="font-mono-tabular">{progress}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1E3766]">
              <div className="h-full rounded-full bg-[#D9A93E] transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || Boolean(fileError)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
        >
          {editingId ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
          <span>{editingId ? t(lang, 'पुस्तक अपडेट करें', 'Update Book') : t(lang, 'पुस्तक सेव करें', 'Save Book')}</span>
        </button>
      </form>

      {/* Books List */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-bold text-[#F4F1E8]">
            {t(lang, `पुस्तक लाइब्रेरी (${books.length})`, `Books Library (${books.length})`)}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value as SubjectId | 'all')}
              className="rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, s.name_hi, s.name_en)}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t(lang, 'पुस्तक खोजें...', 'Search books...')}
                className="rounded-xl border border-[#1E3766] bg-[#071124] py-2 pl-8 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>
          </div>
        </div>

        {books.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
            {t(lang, 'अभी कोई पुस्तक प्रविष्टि नहीं मिली। ऊपर से नई पुस्तक जोड़ें।', 'No books found for this filter. Add a book above.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {books.map((book) => {
              const subj = SUBJECT_MAP[book.subject_id];
              const isPub = book.published !== 0;
              return (
                <div
                  key={book.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-semibold text-[#E8BE59]">
                        {subj ? t(lang, subj.name_hi, subj.name_en) : book.subject_id}
                      </span>
                      <span className="text-[#6E7790]">·</span>
                      <span className={isPub ? 'font-semibold text-emerald-300' : 'font-semibold text-amber-300'}>
                        {isPub ? t(lang, 'प्रकाशित', 'Published') : t(lang, 'अप्रकाशित', 'Draft')}
                      </span>
                      <span className="text-[#6E7790]">·</span>
                      <span className={book.is_premium ? 'font-semibold text-[#F6DC8C]' : 'font-semibold text-emerald-300'}>
                        {book.is_premium ? t(lang, 'प्रीमीयम', 'Premium') : t(lang, 'निःशुल्क', 'Free')}
                      </span>
                    </div>
                    <p className="flex items-center gap-2 text-sm font-bold text-[#F4F1E8]">
                      <BookOpen className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                      <span className="truncate">{t(lang, book.title_hi, book.title_en)}</span>
                    </p>
                    {book.chapter_title_hi && (
                      <p className="text-[11px] text-[#959BB0]">{book.chapter_title_hi}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {book.pdf_filename && (
                      <button
                        type="button"
                        onClick={() => onPreviewPdf({ filename: book.pdf_filename!, title: t(lang, book.title_hi, book.title_en) })}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleTogglePublished(book)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                    >
                      {isPub ? <EyeOff className="h-3.5 w-3.5 text-amber-300" /> : <Eye className="h-3.5 w-3.5 text-emerald-300" />}
                      <span>{isPub ? t(lang, 'अप्रकाशित', 'Unpublish') : t(lang, 'प्रकाशित', 'Publish')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTogglePremium(book)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                    >
                      {book.is_premium ? <Unlock className="h-3.5 w-3.5 text-emerald-300" /> : <Lock className="h-3.5 w-3.5 text-[#E8BE59]" />}
                      <span>{book.is_premium ? 'Free' : 'Premium'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(book.id);
                        setSubjectId(book.subject_id);
                        setChapterId(book.chapter_id ? String(book.chapter_id) : '');
                        setLabel(book.content_label || 'verified');
                        setTitleHi(book.title_hi);
                        setTitleEn(book.title_en);
                        setContentHi(book.content_hi);
                        setIsPremium(book.is_premium === 1);
                        setPublished(book.published !== 0);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:text-white"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'संपादित', 'Edit')}</span>
                    </button>
                    {confirmDeleteId === book.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDelete(book.id)}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-[11px] font-bold text-white"
                        >
                          {t(lang, 'हटाएं', 'Confirm')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-[#1E3766] px-2 text-[11px] text-[#C7C4B8]"
                        >
                          {t(lang, 'रद्द', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(book.id)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 text-[11px] font-semibold text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
          title={titleHi.trim() || localPreviewFile.name}
          lang={lang}
          onClose={() => setLocalPreviewFile(null)}
        />
      )}
    </div>
  );
}
