import { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  MAX_PDF_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_ERROR,
  formatBytesCompact,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import {
  deletePdfRecordFromSupabase,
  savePdfRecordToSupabaseTable,
  uploadPdfToSupabaseBucket,
} from '../lib/supabasePdfs.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import { deleteCmsPdfFromFirestore, syncCmsPdfToFirestore } from '../lib/firestoreSync.ts';
import {
  isCurrentUserOwnerAdminFirebase,
  markItemDeletedInFirestore,
} from '../lib/firestoreAdminContent.ts';
import type { CmsPdfItem } from '../types.ts';

export interface InlineChapterExistingPdf {
  id: number;
  title?: string;
  filename?: string | null;
  storage_url?: string | null;
  source?: string | null;
  storage_path?: string | null;
  supabase_pdf_id?: number | string | null;
}

interface Props {
  isAdmin: boolean;
  classLevel: '10' | '12';
  subjectId: string;
  chapterId: number | null;
  chapterNumber: number;
  chapterTitle: string;
  existingPdf?: InlineChapterExistingPdf | null;
  onChanged: () => void;
  compact?: boolean;
}

const DIRECT_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export function AdminInlineChapterPdfControls(props: Props) {
  if (!props.isAdmin) return null;
  return <AdminInlineChapterPdfControlsInner {...props} />;
}

function AdminInlineChapterPdfControlsInner({
  classLevel,
  subjectId,
  chapterId,
  chapterNumber,
  chapterTitle,
  existingPdf,
  onChanged,
  compact = false,
}: Props) {
  const [addOpen, setAddOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [customTitle, setCustomTitle] = useState('');
  const [isPremium, setIsPremium] = useState<boolean>(chapterNumber > 1);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isImageFile = (file: File | null) =>
    Boolean(file && /^image\/(jpeg|jpg|png|webp)$/i.test(file.type));

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setCustomTitle('');
    setIsPremium(chapterNumber > 1);
    setUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const openAddModal = () => {
    setNotice(null);
    setConfirmDeleteOpen(false);
    resetForm();
    setAddOpen(true);
  };

  const closeAddModal = () => {
    if (busy) return;
    resetForm();
    setAddOpen(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setNotice(null);
    setUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (!file) {
      setSelectedFile(null);
      setPreviewUrl('');
      return;
    }
    const lower = file.name.toLowerCase();
    const okPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const okImg =
      /^image\/(jpeg|jpg|png|webp)$/i.test(file.type) || /\.(jpe?g|png|webp)$/i.test(lower);
    if (!okPdf && !okImg) {
      setNotice({
        type: 'err',
        text: 'Sirf PDF ya Photo (JPG, PNG, WebP) file hi chunein.',
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSelectedFile(null);
      setPreviewUrl('');
      return;
    }
    if (okPdf && !okImg && file.size > MAX_PDF_UPLOAD_BYTES) {
      setNotice({
        type: 'err',
        text: MAX_PDF_UPLOAD_ERROR,
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSelectedFile(null);
      setPreviewUrl('');
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(okImg ? URL.createObjectURL(file) : '');
  };

  const emitUpdate = () => {
    window.dispatchEvent(
      new CustomEvent('topper:chapter-pdf-updated', {
        detail: { classLevel, subjectId, chapterId, chapterNumber },
      })
    );
    onChanged();
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setNotice({ type: 'err', text: 'Pehle PDF ya Photo file chunein.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const title =
        customTitle.trim() || `${chapterTitle || `अध्याय ${chapterNumber}`} (पाठ्यपुस्तक PDF)`;
      const isImg = isImageFile(selectedFile);

      if (!isImg && selectedFile.size > MAX_PDF_UPLOAD_BYTES) {
        setNotice({ type: 'err', text: MAX_PDF_UPLOAD_ERROR });
        return;
      }

      if (classLevel === '10') {
        if (!isImg) {
          setNotice({ type: 'ok', text: 'PDF upload ho raha hai... 0%' });
          setUploadProgress({
            status: 'uploading',
            percent: 0,
            bytesUploaded: 0,
            bytesTotal: selectedFile.size,
            bytesRemaining: selectedFile.size,
            fileName: selectedFile.name,
            bucket: 'pdfs',
            mode: selectedFile.size > 5 * 1024 * 1024 ? 'chunked' : 'supabase',
            saving: false,
          });

          const uploaded = await uploadPdfToSupabaseBucket({
            file: selectedFile,
            folder: `chapter-books/c10/${subjectId}/ch-${chapterNumber}`,
            onStage: (stage, percent, loaded, total) => {
              const isSaving = stage === 'saving' || percent >= 98;
              setNotice({
                type: 'ok',
                text: isSaving ? 'Save ho raha hai...' : `PDF upload ho raha hai... ${percent}%`,
              });
              setUploadProgress({
                status: 'uploading',
                percent,
                bytesUploaded: Math.min(loaded, selectedFile.size),
                bytesTotal: Math.max(total, selectedFile.size, 1),
                bytesRemaining: isSaving ? 0 : Math.max(0, selectedFile.size - loaded),
                fileName: selectedFile.name,
                bucket: 'pdfs',
                mode: selectedFile.size > 5 * 1024 * 1024 ? 'chunked' : 'supabase',
                saving: isSaving,
              });
            },
          });

          setNotice({ type: 'ok', text: 'Save ho raha hai...' });
          setUploadProgress({
            status: 'uploading',
            percent: 99,
            bytesUploaded: selectedFile.size,
            bytesTotal: selectedFile.size,
            bytesRemaining: 0,
            fileName: uploaded.file_name,
            bucket: uploaded.provider === 'server' ? 'Server' : 'pdfs',
            mode: uploaded.provider === 'server' ? 'chunked' : 'supabase',
            saving: true,
          });

          await savePdfRecordToSupabaseTable({
            file_url: uploaded.file_url,
            storage_path: uploaded.storage_path,
            title,
            section: 'chapter_book',
            subject: subjectId,
            class_level: '10',
            file_name: uploaded.file_name,
            chapter_id: chapterId || null,
            chapter_number: chapterNumber,
            button_label: 'PDF Kholo',
            description: `${chapterTitle || `Ch ${chapterNumber}`}`,
            is_premium: isPremium ? 1 : 0,
          });

          setUploadProgress({
            status: 'success',
            percent: 100,
            bytesUploaded: selectedFile.size,
            bytesTotal: selectedFile.size,
            bytesRemaining: 0,
            fileName: uploaded.file_name,
            bucket: uploaded.provider === 'server' ? 'Server' : 'pdfs',
            mode: uploaded.provider === 'server' ? 'chunked' : 'supabase',
            saving: false,
          });

          resetForm();
          setAddOpen(false);
          setNotice({
            type: 'ok',
            text: 'PDF Save Ho Gaya',
          });
          emitUpdate();
          return;
        }

        const form = new FormData();
        form.append('file', selectedFile);
        form.append('subject', subjectId);
        if (chapterId && chapterId > 0) form.append('chapter_id', String(chapterId));
        form.append('chapter_number', String(chapterNumber));
        form.append('title', title);
        form.append('is_premium', isPremium ? '1' : '0');
        const uploadedResp = await apiRequest<{ pdf?: CmsPdfItem }>('/api/admin/chapter-book-upload', {
          method: 'POST',
          body: form,
        });
        const savedPdf = uploadedResp?.pdf;
        if (!savedPdf?.id) {
          throw new Error('Upload Fail - Dobara Try Karo');
        }
        if (isCurrentUserOwnerAdminFirebase()) {
          await syncCmsPdfToFirestore(savedPdf.id, {
            title: savedPdf.title,
            description: savedPdf.description,
            subject: savedPdf.subject,
            chapterId: savedPdf.chapter_id,
            chapter: savedPdf.chapter,
            examYear: savedPdf.exam_year,
            contentType: savedPdf.content_type,
            storageProvider: 'server',
            pdfFilename: savedPdf.pdf_filename,
            pdfOriginalName: savedPdf.pdf_original_name,
            storagePath: savedPdf.storage_path,
            storageUrl: savedPdf.storage_url || undefined,
            fileSizeBytes: savedPdf.file_size_bytes,
            fileHash: savedPdf.file_hash,
            source: savedPdf.source,
            verified: savedPdf.verified,
            published: savedPdf.published,
            isPremium: savedPdf.is_premium === 1,
          }).catch(() => {});
        }
        resetForm();
        setAddOpen(false);
        setNotice({
          type: 'ok',
          text: 'Save Ho Gaya! Photo Student aur Admin dono ko turant dikhegi.',
        });
        emitUpdate();
        return;
      } else {
        if (selectedFile.size > DIRECT_UPLOAD_MAX_BYTES && !isImg) {
          const uploaded = await uploadFileDirectToSupabase({
            file: selectedFile,
            kind: 'pdf',
            folder: `c12-books-${subjectId}`,
            classLevel: '12',
            target: 'c12-pdf',
            onProgress: setUploadProgress,
          });
          await apiRequest('/api/admin/class12/pdfs', {
            method: 'POST',
            body: JSON.stringify({
              subject_id: subjectId,
              chapter_id: chapterId || undefined,
              category: 'book',
              title_hi: title,
              title_en: title,
              is_premium: isPremium ? '1' : '0',
              replace_existing: '0',
              uploaded_filename: uploaded.filename || uploaded.objectPath,
              storage_provider: 'server',
              original_name: uploaded.originalName,
              size_bytes: selectedFile.size,
            }),
          });
        } else {
          const form = new FormData();
          form.append('pdf', selectedFile);
          form.append('subject_id', subjectId);
          if (chapterId && chapterId > 0) form.append('chapter_id', String(chapterId));
          form.append('category', 'book');
          form.append('title_hi', title);
          form.append('title_en', title);
          form.append('is_premium', isPremium ? '1' : '0');
          form.append('replace_existing', '0');
          await apiRequest('/api/admin/class12/pdfs', {
            method: 'POST',
            body: form,
          });
        }
      }

      resetForm();
      setAddOpen(false);
      setNotice({ type: 'ok', text: 'PDF Uplabdh! Isi chapter me lag gayi.' });
      emitUpdate();
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err || '');
      setNotice({
        type: 'err',
        text: msg === MAX_PDF_UPLOAD_ERROR ? MAX_PDF_UPLOAD_ERROR : 'Upload Fail - Dobara Try Karo',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!existingPdf?.id) return;
    setBusy(true);
    setNotice(null);
    try {
      const isSupabaseRow =
        existingPdf.source === 'supabase_pdfs' || existingPdf.supabase_pdf_id != null;
      if (isSupabaseRow) {
        await deletePdfRecordFromSupabase({
          id: existingPdf.supabase_pdf_id ?? existingPdf.id,
          file_url: existingPdf.storage_url,
          storage_path: existingPdf.storage_path,
        });
        setConfirmDeleteOpen(false);
        setNotice({
          type: 'ok',
          text: 'PDF Supabase se delete ho gayi!',
        });
        emitUpdate();
        return;
      }

      const url =
        classLevel === '10'
          ? `/api/admin/pdfs/${existingPdf.id}`
          : `/api/admin/class12/pdfs/${existingPdf.id}`;
      await apiRequest(url, { method: 'DELETE' });
      let liveDeleted = true;
      if (classLevel === '10') {
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteCmsPdfFromFirestore(existingPdf.id).catch(() => {
            liveDeleted = false;
          });
          await markItemDeletedInFirestore('cms_pdf', existingPdf.id).catch(() => {
            liveDeleted = false;
          });
        } else {
          liveDeleted = false;
        }
      }
      setConfirmDeleteOpen(false);
      setNotice({
        type: 'ok',
        text: liveDeleted
          ? 'Sirf is chapter ki PDF delete ho gayi! Students ke paas se turant hat gayi.'
          : 'PDF delete ho gayi.',
      });
      emitUpdate();
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'PDF delete karne me samasya aayi.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={compact ? 'mt-2 w-full border-t border-[#1E3766]/70 pt-2' : 'mt-2.5 w-full border-t border-[#1E3766]/80 pt-2.5'}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[34px] flex-1 min-w-[90px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-emerald-500/60 bg-emerald-950/70 px-3 py-1.5 text-[11px] font-extrabold text-emerald-200 transition-colors hover:bg-emerald-900"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>{existingPdf?.id ? 'ADD' : 'PDF Upload Karo'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setNotice(null);
            if (!existingPdf?.id) {
              setNotice({ type: 'err', text: 'Is chapter mein abhi koi uploaded PDF nahi hai.' });
              return;
            }
            setAddOpen(false);
            setConfirmDeleteOpen(true);
          }}
          className={`inline-flex min-h-[34px] flex-1 min-w-[90px] cursor-pointer items-center justify-center gap-1 rounded-lg border px-3 py-1.5 text-[11px] font-extrabold transition-colors ${
            existingPdf?.id
              ? 'border-rose-500/60 bg-rose-950/70 text-rose-200 hover:bg-rose-900'
              : 'border-rose-500/25 bg-rose-950/30 text-rose-300/60 hover:border-rose-500/40'
          }`}
        >
          <Trash2 className="h-3.5 w-3.5 shrink-0" />
          <span>DELETE</span>
        </button>
      </div>

      {notice && !addOpen && !confirmDeleteOpen && (
        <p
          className={`mt-1.5 flex items-center gap-1 text-[11px] font-semibold ${
            notice.type === 'ok' ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {notice.type === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
          <span>{notice.text}</span>
        </p>
      )}

      {/* ADD Modal — PDF / Photo Upload for this exact chapter */}
      {addOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Chapter PDF / Photo Upload"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 text-[#F4F1E8] shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#E8BE59]">
                  {`Class ${classLevel} · अध्याय ${chapterNumber}`}
                </p>
                <h3 className="truncate text-base font-extrabold text-[#F4F1E8]">
                  PDF / Photo Upload
                </h3>
                <p className="truncate text-xs text-[#C7C4B8]">{chapterTitle}</p>
              </div>
              <button
                type="button"
                onClick={closeAddModal}
                aria-label="Close"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#F6DC8C]">
                  PDF ya Photo chunein (JPG / PNG / WebP / PDF)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleFileChange}
                  className="block w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] file:mr-3 file:rounded-lg file:border-0 file:bg-[#D9A93E] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#071124] hover:file:bg-[#E8BE59]"
                />
              </div>

              {selectedFile && (
                <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                    {isImageFile(selectedFile) ? (
                      <ImageIcon className="h-4 w-4 shrink-0" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0" />
                    )}
                    <span className="truncate">{selectedFile.name}</span>
                    <span className="ml-auto shrink-0 text-[10px] text-[#959BB0]">
                      {formatBytesCompact(selectedFile.size)}
                    </span>
                  </div>
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Selected preview"
                      className="mt-2 max-h-40 w-full rounded-lg border border-[#1E3766] object-contain"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#C7C4B8]">
                  Title (Optional)
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={`${chapterTitle || `अध्याय ${chapterNumber}`} (पाठ्यपुस्तक PDF)`}
                  className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#C7C4B8]">
                <input
                  type="checkbox"
                  checked={!isPremium}
                  onChange={(e) => setIsPremium(!e.target.checked)}
                  className="h-4 w-4 rounded border-[#1E3766] accent-[#D9A93E]"
                />
                <span>FREE rakhein (unchecked = ₹49 Premium)</span>
              </label>

              {uploadProgress.status !== 'idle' && (
                <DirectUploadProgress state={uploadProgress} />
              )}

              {notice && (
                <p
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    notice.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-950/50 text-rose-200'
                  }`}
                >
                  {notice.text}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={closeAddModal}
                className="min-h-[40px] cursor-pointer rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-bold text-[#C7C4B8] hover:text-white disabled:opacity-50"
              >
                Radd karein
              </button>
              <button
                type="button"
                disabled={busy || !selectedFile}
                onClick={() => void handleUpload()}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                <span>{busy ? 'PDF upload ho raha hai...' : 'Upload & Lagao'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE Confirmation Dialog — Exact Prompt Text */}
      {confirmDeleteOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Delete PDF Confirmation"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setConfirmDeleteOpen(false);
          }}
        >
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-rose-500/50 bg-[#0B1830] p-5 text-center text-[#F4F1E8] shadow-2xl">
            <Trash2 className="mx-auto h-9 w-9 text-rose-400" />
            <div className="space-y-1">
              <p className="text-[11px] font-bold text-[#E8BE59]">
                {`Class ${classLevel} · अध्याय ${chapterNumber}`}
              </p>
              <h3 className="text-base font-extrabold text-[#F4F1E8]">
                Kya aap is PDF ko delete karna chahte hai?
              </h3>
              <p className="text-xs text-[#C7C4B8]">
                Sirf isi chapter ki PDF delete hogi, baaki chapter ko kuch nahi hoga.
              </p>
            </div>

            {notice && notice.type === 'err' && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-xs font-semibold text-rose-200">
                {notice.text}
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Haan</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDeleteOpen(false)}
                className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-extrabold text-[#F4F1E8] hover:border-[#D9A93E]/60 disabled:opacity-50"
              >
                Nahi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
