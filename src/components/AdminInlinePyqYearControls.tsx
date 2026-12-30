import { useRef, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  formatBytesCompact,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import { deletePyqFromFirestore, syncPyqToFirestore } from '../lib/firestoreSync.ts';
import {
  isCurrentUserOwnerAdminFirebase,
  markItemDeletedInFirestore,
} from '../lib/firestoreAdminContent.ts';
import type { PyqQuestionItem, SubjectId } from '../types.ts';

export interface InlinePyqListItem {
  id: number;
  label: string;
  hasPhoto?: boolean;
  hasPdf?: boolean;
}

export interface InlinePyqSubjectOption {
  id: string;
  label: string;
}

interface Props {
  isAdmin: boolean;
  classLevel: '10' | '12';
  subjectId: string;
  subjectOptions?: InlinePyqSubjectOption[];
  chapterId: number | null;
  year: number;
  items: InlinePyqListItem[];
  onChanged: () => void;
}

type AddMode = 'text' | 'photo' | 'pdf';

export function AdminInlinePyqYearControls(props: Props) {
  if (!props.isAdmin) return null;
  return <AdminInlinePyqYearControlsInner {...props} />;
}

function AdminInlinePyqYearControlsInner({
  classLevel,
  subjectId,
  subjectOptions,
  chapterId,
  year,
  items,
  onChanged,
}: Props) {
  const [openPanel, setOpenPanel] = useState<'add' | 'delete' | null>(null);
  const [addMode, setAddMode] = useState<AddMode>('text');
  const [selectedSubject, setSelectedSubject] = useState<string>(subjectId);

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [marks, setMarks] = useState('2');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);

  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const resetAddForm = () => {
    setQuestion('');
    setAnswer('');
    setMarks('2');
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoFile(null);
    setPhotoPreview('');
    setPdfFile(null);
    setUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  };

  const handleTogglePanel = (next: 'add' | 'delete') => {
    setNotice(null);
    setConfirmDeleteId(null);
    if (next === 'add') setSelectedSubject(subjectId);
    setOpenPanel((prev) => (prev === next ? null : next));
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setNotice(null);
    setUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview('');
      return;
    }
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handlePdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setNotice(null);
    setUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (!file) {
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const handleSave = async () => {
    setNotice(null);
    const q = question.trim();
    const a = answer.trim();

    if (addMode === 'text' && (!q || !a)) {
      setNotice({ type: 'err', text: 'Prashn aur Uttar dono likhna zaroori hai.' });
      return;
    }
    if (addMode === 'photo' && !photoFile) {
      setNotice({ type: 'err', text: 'Pehle Gallery se Photo chunein.' });
      return;
    }
    if (addMode === 'pdf' && !pdfFile) {
      setNotice({ type: 'err', text: 'Pehle Phone se PDF chunein.' });
      return;
    }

    setBusy(true);
    try {
      let uploadedPhotoUrl = '';
      let uploadedPdfUrl = '';
      let uploadedPdfPath = '';
      let uploadedPdfFilename = '';
      let uploadedPdfName = '';

      if (addMode === 'photo' && photoFile) {
        const res = await uploadFileDirectToSupabase({
          file: photoFile,
          kind: 'photo',
          folder: `pyq-c${classLevel}-${year}`,
          classLevel,
          target: classLevel === '12' ? 'c12-photo' : 'pyq-photo',
          onProgress: setUploadProgress,
        });
        uploadedPhotoUrl = res.publicUrl;
      }

      if (addMode === 'pdf' && pdfFile) {
        const res = await uploadFileDirectToSupabase({
          file: pdfFile,
          kind: 'pdf',
          folder: `pyq-c${classLevel}-${year}`,
          classLevel,
          target: classLevel === '12' ? 'c12-pdf' : 'pdf',
          onProgress: setUploadProgress,
        });
        uploadedPdfUrl = res.publicUrl;
        uploadedPdfPath = res.provider === 'supabase' ? res.objectPath : '';
        uploadedPdfFilename = res.provider === 'server' ? (res.filename || res.objectPath) : '';
        uploadedPdfName = res.originalName;
      }

      const effectiveSubjectId =
        subjectOptions && subjectOptions.length > 0 ? selectedSubject || subjectId : subjectId;

      let liveSynced = true;
      if (classLevel === '10') {
        const resp = await apiRequest<{ ok?: boolean; id?: number; question?: PyqQuestionItem }>(
          '/api/admin/pyq-inline',
          {
            method: 'POST',
            body: JSON.stringify({
              subject: effectiveSubjectId,
              chapter_id: chapterId !== null && effectiveSubjectId === subjectId ? chapterId : undefined,
              year,
              marks: marks.trim() || '2',
              question: q || undefined,
              correctAnswer: a || undefined,
              photo_url: uploadedPhotoUrl || undefined,
              pdf_url: uploadedPdfUrl || undefined,
              storage_path: uploadedPdfPath || undefined,
              uploaded_filename: uploadedPdfFilename || undefined,
              pdf_original_name: uploadedPdfName || undefined,
            }),
          }
        );
        const savedQ = resp?.question;
        const savedId = resp?.id || savedQ?.id;
        if (savedId && savedQ) {
          if (isCurrentUserOwnerAdminFirebase()) {
            const resolvedUrl =
              savedQ.storage_url ||
              (savedQ.pdf_filename ? `/api/pdfs/${savedQ.pdf_filename}?mode=view` : undefined);
            await syncPyqToFirestore(savedId, {
              subject: (savedQ.subject || effectiveSubjectId) as SubjectId,
              year: Number(savedQ.year || year),
              chapter: savedQ.chapter || `अध्याय`,
              chapterId: savedQ.chapter_id ?? chapterId,
              questionNumber: savedQ.questionNumber || '',
              question: savedQ.question || q || 'PYQ',
              questionEn: savedQ.questionEn || savedQ.question || q || 'PYQ',
              questionType: savedQ.questionType || 'short',
              marks: Number(savedQ.marks || marks || 2),
              options: savedQ.options || [],
              correctAnswer: savedQ.correctAnswer || a || '',
              answerEn: savedQ.answerEn || savedQ.correctAnswer || a || '',
              solutionSteps: savedQ.solutionSteps || '',
              explanation: savedQ.explanation || '',
              explanationEn: savedQ.explanationEn || '',
              source: savedQ.source || `UP Board ${year} Admin Upload`,
              verified: savedQ.verified !== false,
              answerVerified: Boolean(savedQ.answerVerified),
              isImportant: Boolean(savedQ.isImportant),
              published: savedQ.published !== false,
              isPremium: savedQ.is_premium !== 0,
              pdfFilename: savedQ.pdf_filename || undefined,
              pdfOriginalName: savedQ.pdf_original_name || undefined,
              photoUrl: savedQ.photo_url || uploadedPhotoUrl || undefined,
              storageProvider: 'server',
              storagePath: savedQ.storage_path || undefined,
              storageUrl: resolvedUrl,
              repeatedYears: savedQ.repeatedYears || [year],
              repeatCount: savedQ.repeatCount || 1,
            }).catch(() => {
              liveSynced = false;
            });
          } else {
            liveSynced = false;
          }
        }
      } else {
        await apiRequest('/api/admin/class12/pyqs', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: effectiveSubjectId,
            chapter_id: chapterId !== null && effectiveSubjectId === subjectId ? chapterId : undefined,
            year,
            marks: marks.trim() || '2',
            question_hi: q || undefined,
            answer_hi: a || undefined,
            photo_url: uploadedPhotoUrl || undefined,
            pdf_url: uploadedPdfUrl || undefined,
            uploaded_filename: uploadedPdfFilename || undefined,
            pdf_original_name: uploadedPdfName || undefined,
          }),
        });
      }

      resetAddForm();
      setOpenPanel(null);
      setNotice({
        type: 'ok',
        text: liveSynced
          ? `${year} me PYQ safalta se jud gaya! Students ko turant dikhega.`
          : `${year} me PYQ save ho gaya. Live sync ke liye Owner Admin Gmail se login karein.`,
      });
      window.dispatchEvent(
        new CustomEvent('topper:pyq-updated', {
          detail: { classLevel, subjectId: effectiveSubjectId, year },
        })
      );
      onChanged();
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'PYQ save karne me samasya aayi.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (id: number) => {
    setNotice(null);
    setDeletingId(id);
    try {
      const url =
        classLevel === '10' ? `/api/admin/pyq/${id}` : `/api/admin/class12/pyqs/${id}`;
      await apiRequest(url, { method: 'DELETE' });
      let liveDeleted = true;
      if (classLevel === '10') {
        if (isCurrentUserOwnerAdminFirebase()) {
          await deletePyqFromFirestore(id).catch(() => {
            liveDeleted = false;
          });
          await markItemDeletedInFirestore('pyq', id).catch(() => {
            liveDeleted = false;
          });
        } else {
          liveDeleted = false;
        }
      }
      setConfirmDeleteId(null);
      setNotice({
        type: 'ok',
        text: liveDeleted
          ? 'PYQ safalta se delete ho gaya! Students ke paas se turant hat gaya.'
          : 'PYQ delete ho gaya. Live sync ke liye Owner Admin Gmail se login karein.',
      });
      window.dispatchEvent(
        new CustomEvent('topper:pyq-updated', {
          detail: { classLevel, subjectId, year },
        })
      );
      onChanged();
    } catch (err: any) {
      setNotice({
        type: 'err',
        text: err?.message || 'Delete karne me samasya aayi.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mt-3 space-y-3 border-t border-[#1E3766] pt-3">
      {/* 2 Admin-Only Action Buttons at the Bottom of Each Year Box */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => handleTogglePanel('add')}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500 sm:text-sm"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>ADD PYQ</span>
        </button>

        <button
          type="button"
          onClick={() => handleTogglePanel('delete')}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-rose-500 sm:text-sm"
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          <span>DELETE PYQ</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
            notice.type === 'ok'
              ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
              : 'border-rose-500/50 bg-rose-950/60 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Close notice"
            className="shrink-0 rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ADD PYQ DRAWER: Text / Photo / PDF */}
      {openPanel === 'add' && (
        <div className="space-y-3 rounded-xl border border-emerald-500/45 bg-[#071124] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-emerald-300 sm:text-sm">
              {`${year} me Naya PYQ Jodein`}
            </h4>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              aria-label="Close"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {subjectOptions && subjectOptions.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-bold text-[#E8BE59]">Subject chunein *</label>
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs font-bold text-[#F4F1E8] focus:border-emerald-400 focus:outline-none sm:max-w-xs"
              >
                {subjectOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 3 Mode Selector Buttons */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setAddMode('text');
                setNotice(null);
              }}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                addMode === 'text'
                  ? 'border-emerald-400 bg-emerald-600 text-white'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-emerald-500/60'
              }`}
            >
              <Type className="h-3.5 w-3.5 shrink-0" />
              <span>Text se ADD karo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAddMode('photo');
                setNotice(null);
              }}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                addMode === 'photo'
                  ? 'border-emerald-400 bg-emerald-600 text-white'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-emerald-500/60'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Photo se ADD karo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAddMode('pdf');
                setNotice(null);
              }}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                addMode === 'pdf'
                  ? 'border-emerald-400 bg-emerald-600 text-white'
                  : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-emerald-500/60'
              }`}
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span>PDF se ADD karo</span>
            </button>
          </div>

          {addMode === 'photo' && (
            <div className="space-y-2 rounded-xl border border-dashed border-emerald-500/50 bg-[#0B1830] p-3.5">
              <label className="block text-xs font-bold text-[#F6DC8C]">
                Gallery se Photo chunein (Koi MB limit nahi)
              </label>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="block w-full text-xs text-[#F4F1E8] file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-emerald-500"
              />
              {photoFile && (
                <p className="text-[11px] font-semibold text-emerald-300">
                  {`Chuni gayi Photo: ${photoFile.name} (${formatBytesCompact(photoFile.size)})`}
                </p>
              )}
              {photoPreview && (
                <div className="pt-1">
                  <img
                    src={photoPreview}
                    alt="Selected PYQ preview"
                    className="max-h-48 w-auto rounded-lg border border-[#1E3766] object-contain"
                  />
                </div>
              )}
            </div>
          )}

          {addMode === 'pdf' && (
            <div className="space-y-2 rounded-xl border border-dashed border-emerald-500/50 bg-[#0B1830] p-3.5">
              <label className="block text-xs font-bold text-[#F6DC8C]">
                Phone se PDF chunein (.pdf — Koi MB limit nahi)
              </label>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfChange}
                className="block w-full text-xs text-[#F4F1E8] file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-emerald-600 file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-emerald-500"
              />
              {pdfFile && (
                <p className="text-xs font-semibold text-emerald-300">
                  {`Chuni gayi PDF: ${pdfFile.name} (${formatBytesCompact(pdfFile.size)})`}
                </p>
              )}
            </div>
          )}

          <DirectUploadProgress state={uploadProgress} onRetry={() => void handleSave()} />

          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-xs font-bold text-[#E8BE59]">
                {addMode === 'text' ? 'Prashn *' : 'Prashn (Optional)'}
              </label>
              <textarea
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="PYQ ka prashn yahan likhein..."
                className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-xs text-[#F4F1E8] placeholder-[#7B8499] focus:border-emerald-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-[#E8BE59]">
                {addMode === 'text' ? 'Uttar *' : 'Uttar (Optional)'}
              </label>
              <textarea
                rows={3}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="PYQ ka uttar yahan likhein..."
                className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-xs text-[#F4F1E8] placeholder-[#7B8499] focus:border-emerald-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div className="max-w-[160px]">
              <label className="mb-1 block text-xs font-bold text-[#E8BE59]">Marks</label>
              <input
                type="text"
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                placeholder="2"
                className="min-h-[38px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] placeholder-[#7B8499] focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSave()}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 sm:text-sm"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{busy ? 'Upload / Save ho raha hai...' : 'SAVE'}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                resetAddForm();
                setOpenPanel(null);
              }}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830] px-4 text-xs font-bold text-[#C7C4B8] hover:text-white"
            >
              Band Karo
            </button>
          </div>
        </div>
      )}

      {/* DELETE PYQ LIST WITH INLINE "Pakka Delete Karna Hai? HAAN / NAHI" */}
      {openPanel === 'delete' && (
        <div className="space-y-2.5 rounded-xl border border-rose-500/45 bg-[#071124] p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-rose-300 sm:text-sm">
              {`${year} PYQ List (${items.length}) — Delete Karne Ke Liye Chunein`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteId(null);
                setOpenPanel(null);
              }}
              aria-label="Close"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#1E3766] text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#1E3766] bg-[#0B1830] px-3 py-4 text-center text-xs text-[#959BB0]">
              {`${year} me abhi koi PYQ nahi hai.`}
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold leading-snug text-[#F4F1E8] break-words">
                        <span className="mr-1.5 text-[#F6DC8C]">{`${idx + 1}.`}</span>
                        {item.label}
                      </p>
                      {(item.hasPhoto || item.hasPdf) && (
                        <p className="mt-1 flex flex-wrap gap-2 text-[10px] font-bold text-emerald-300">
                          {item.hasPhoto && <span>📷 Photo</span>}
                          {item.hasPdf && <span>📄 PDF</span>}
                        </p>
                      )}
                    </div>
                    {confirmDeleteId !== item.id && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-extrabold text-white hover:bg-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>DELETE</span>
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === item.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/60 bg-rose-950/60 px-3 py-2">
                      <span className="text-xs font-extrabold text-rose-200">
                        Kya aap pakke hai? Delete kare?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleConfirmDelete(item.id)}
                          className="inline-flex min-h-[32px] cursor-pointer items-center rounded-lg bg-rose-600 px-3.5 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          {deletingId === item.id ? '...' : 'HAAN'}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="inline-flex min-h-[32px] cursor-pointer items-center rounded-lg border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-bold text-[#F4F1E8] hover:border-[#D9A93E]/60"
                        >
                          NAHI
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
