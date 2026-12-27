import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Plus,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ChapterItem,
  Language,
  NoteMcqItem,
  StudyNoteItem,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { deleteStudyNoteFromFirestore, syncStudyNoteToFirestore } from '../lib/firestoreSync.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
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
  firebaseAdminLinked: boolean;
  onPreviewPdf: (pdf: { filename: string; title: string }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
  onContentChanged: () => void;
}

const emptyMcq = (): NoteMcqItem => ({
  question: '',
  options: ['', '', '', ''],
  correctAnswer: 'A',
  explanation: '',
});

export function AdminNotesManager({
  lang,
  allChapters,
  firebaseAdminLinked,
  onPreviewPdf,
  onFeedback,
  onContentChanged,
}: Props) {
  const [notes, setNotes] = useState<StudyNoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Filters for existing notes list
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [searchText, setSearchText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Form state (Add / Edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [subject, setSubject] = useState<SubjectId>('hindi');
  const [chapterId, setChapterId] = useState<string>('');
  const [chapterName, setChapterName] = useState('');
  const [title, setTitle] = useState('');
  const [introduction, setIntroduction] = useState('');
  const [englishExplanation, setEnglishExplanation] = useState('');
  const [definitions, setDefinitions] = useState('');
  const [mathsSolutions, setMathsSolutions] = useState('');
  const [scienceFormulas, setScienceFormulas] = useState('');
  const [scienceDiagrams, setScienceDiagrams] = useState('');
  const [diagramImageUrl, setDiagramImageUrl] = useState('');
  const [shortAnswers, setShortAnswers] = useState('');
  const [longAnswers, setLongAnswers] = useState('');
  const [importantQuestions, setImportantQuestions] = useState('');
  const [mcqs, setMcqs] = useState<NoteMcqItem[]>([]);
  const [summary, setSummary] = useState('');
  const [source, setSource] = useState('');
  const [verified, setVerified] = useState(false); // Default: Sample Notes unless Admin enters verified source
  const [published, setPublished] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfFileError, setPdfFileError] = useState('');
  const [pdfUploadProgress, setPdfUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);
  const [localPreviewFile, setLocalPreviewFile] = useState<File | null>(null);
  const [existingPdf, setExistingPdf] = useState<{ filename: string; originalName: string } | null>(null);

  const loadAdminNotes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notes: StudyNoteItem[] }>('/api/admin/notes');
      setNotes(res.notes || []);
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'नोट्स सूची लोड नहीं हो सकी।', 'Failed to load notes list.') });
    } finally {
      setLoading(false);
    }
  }, [onFeedback, lang]);

  useEffect(() => {
    void loadAdminNotes();
  }, [loadAdminNotes]);

  const subjectChapters = useMemo(
    () => allChapters.filter((c) => c.subject_id === subject),
    [allChapters, subject]
  );

  const filteredNotes = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return notes.filter((item) => {
      if (filterSubject !== 'all' && item.subject !== filterSubject) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.chapter.toLowerCase().includes(q) &&
        !item.source.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [notes, filterSubject, searchText]);

  const resetForm = () => {
    setEditingId(null);
    setChapterId('');
    setChapterName('');
    setTitle('');
    setIntroduction('');
    setEnglishExplanation('');
    setDefinitions('');
    setMathsSolutions('');
    setScienceFormulas('');
    setScienceDiagrams('');
    setDiagramImageUrl('');
    setShortAnswers('');
    setLongAnswers('');
    setImportantQuestions('');
    setMcqs([]);
    setSummary('');
    setSource('');
    setVerified(false);
    setPublished(true);
    setIsPremium(false);
    setPdfFile(null);
    setPdfFileError('');
    setLocalPreviewFile(null);
    setExistingPdf(null);
  };

  const handlePdfPick = async (file: File | null) => {
    setPdfFileError('');
    setPdfUploadProgress(IDLE_UPLOAD_PROGRESS);
    if (!file) {
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const startEdit = (item: StudyNoteItem) => {
    setEditingId(item.id);
    setSubject(item.subject);
    setChapterId(item.chapter_id ? String(item.chapter_id) : '');
    setChapterName(item.chapter);
    setTitle(item.title);
    setIntroduction(item.introduction || '');
    setEnglishExplanation(item.englishExplanation || '');
    setDefinitions(item.definitions || '');
    setMathsSolutions(item.mathsSolutions || '');
    setScienceFormulas(item.scienceFormulas || '');
    setScienceDiagrams(item.scienceDiagrams || '');
    setDiagramImageUrl(item.diagramImageUrl || '');
    setShortAnswers(item.shortAnswers || '');
    setLongAnswers(item.longAnswers || '');
    setImportantQuestions(item.importantQuestions || '');
    setMcqs(
      Array.isArray(item.mcqs)
        ? item.mcqs.map((m) => ({
            question: m.question || '',
            options: [m.options?.[0] || '', m.options?.[1] || '', m.options?.[2] || '', m.options?.[3] || ''],
            correctAnswer: m.correctAnswer || 'A',
            explanation: m.explanation || '',
          }))
        : []
    );
    setSummary(item.summary || '');
    setSource(item.source || '');
    setVerified(Boolean(item.verified));
    setPublished(Boolean(item.published));
    setIsPremium(item.is_premium === 1);
    setPdfFile(null);
    setExistingPdf(
      item.pdf_filename
        ? { filename: item.pdf_filename, originalName: item.pdf_original_name || item.pdf_filename }
        : null
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addMcqRow = () => {
    if (mcqs.length >= 30) return;
    setMcqs((prev) => [...prev, emptyMcq()]);
  };

  const removeMcqRow = (index: number) => {
    setMcqs((prev) => prev.filter((_, i) => i !== index));
  };

  const updateMcqField = (index: number, patch: Partial<NoteMcqItem>) => {
    setMcqs((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const updateMcqOption = (index: number, optIdx: number, val: string) => {
    setMcqs((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const nextOpts: [string, string, string, string] = [...row.options] as [string, string, string, string];
        nextOpts[optIdx] = val;
        return { ...row, options: nextOpts };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const selectedChapterObj = subjectChapters.find((c) => String(c.id) === chapterId);
      const resolvedChapter = (chapterName.trim() || selectedChapterObj?.title_hi || '').trim();
      if (!resolvedChapter) {
        throw new Error(t(lang, 'कृपया संबंधित अध्याय चुनें या नाम दर्ज करें।', 'Please select or enter a chapter name.'));
      }
      if (!title.trim()) {
        throw new Error(t(lang, 'कृपया नोट्स का शीर्षक दर्ज करें।', 'Please enter a note title.'));
      }
      if (verified && source.trim().length < 3) {
        throw new Error(
          t(
            lang,
            'सत्यापित नोट्स (Verified) के लिए आधिकारिक संदर्भ/स्रोत (Source) अनिवार्य है। सामान्य या अभ्यास नोट्स के लिए "Sample Notes" चुनें।',
            'A verified reference Source is required for Verified Study Notes. Select "Sample Notes" otherwise.'
          )
        );
      }

      const cleanedMcqs = mcqs
        .filter((m) => m.question.trim().length > 0)
        .map((m) => ({
          question: m.question.trim(),
          options: [
            m.options[0].trim(),
            m.options[1].trim(),
            m.options[2].trim(),
            m.options[3].trim(),
          ] as [string, string, string, string],
          correctAnswer: m.correctAnswer,
          explanation: m.explanation.trim(),
        }));

      for (let i = 0; i < cleanedMcqs.length; i += 1) {
        if (cleanedMcqs[i].options.some((o) => !o)) {
          throw new Error(
            t(
              lang,
              `MCQ #${i + 1} के चारों विकल्प (A, B, C, D) भरना आवश्यक है।`,
              `Please fill all 4 options (A, B, C, D) for MCQ #${i + 1}.`
            )
          );
        }
      }

      let uploadedPdfUrl = '';
      let uploadedPdfFilename = '';
      let uploadedPdfName = '';
      if (pdfFile) {
        const up = await uploadFileDirectToSupabase({
          file: pdfFile,
          kind: 'pdf',
          folder: `notes-${subject}`,
          onProgress: setPdfUploadProgress,
        });
        uploadedPdfUrl = up.provider === 'supabase' ? up.publicUrl : '';
        uploadedPdfFilename = up.provider === 'server' ? (up.filename || up.objectPath) : '';
        uploadedPdfName = up.originalName;
      }

      const endpoint = editingId ? `/api/admin/notes/${editingId}` : '/api/admin/notes';
      const method = editingId ? 'PUT' : 'POST';
      const res = await apiRequest<{ id?: number; note: StudyNoteItem }>(endpoint, {
        method,
        body: JSON.stringify({
          subject,
          chapter_id: chapterId || undefined,
          chapter: resolvedChapter,
          title: title.trim(),
          introduction: introduction.trim(),
          englishExplanation: englishExplanation.trim(),
          definitions: definitions.trim(),
          mathsSolutions: mathsSolutions.trim(),
          scienceFormulas: scienceFormulas.trim(),
          scienceDiagrams: scienceDiagrams.trim(),
          diagramImageUrl: diagramImageUrl.trim(),
          shortAnswers: shortAnswers.trim(),
          longAnswers: longAnswers.trim(),
          importantQuestions: importantQuestions.trim(),
          mcqs: cleanedMcqs,
          summary: summary.trim(),
          source: source.trim(),
          verified: verified ? '1' : '0',
          published: published ? '1' : '0',
          is_premium: isPremium ? '1' : '0',
          storage_url: uploadedPdfUrl || undefined,
          uploaded_filename: uploadedPdfFilename || undefined,
          pdf_original_name: uploadedPdfName || undefined,
        }),
      });
      setPdfUploadProgress(IDLE_UPLOAD_PROGRESS);

      const saved = res.note;
      if (firebaseAdminLinked && saved) {
        try {
          await syncStudyNoteToFirestore(saved.id, {
            subject: saved.subject,
            chapter: saved.chapter,
            chapterId: saved.chapter_id,
            title: saved.title,
            introduction: saved.introduction,
            englishExplanation: saved.englishExplanation || '',
            definitions: saved.definitions,
            mathsSolutions: saved.mathsSolutions || '',
            scienceFormulas: saved.scienceFormulas || '',
            scienceDiagrams: saved.scienceDiagrams || '',
            diagramImageUrl: saved.diagramImageUrl || '',
            shortAnswers: saved.shortAnswers,
            longAnswers: saved.longAnswers,
            importantQuestions: saved.importantQuestions,
            mcqs: saved.mcqs,
            summary: saved.summary,
            source: saved.source,
            verified: saved.verified,
            published: saved.published,
            isPremium: saved.is_premium === 1,
            pdfFilename: saved.pdf_filename,
            pdfOriginalName: saved.pdf_original_name,
          });
        } catch {
          // Firestore error already reported via handler
        }
      }

      onFeedback({
        type: 'success',
        text: editingId
          ? t(lang, 'अध्याय नोट्स सफलतापूर्वक अपडेट और सिंक हो गए।', 'Chapter notes updated and synced successfully.')
          : t(lang, 'नए अध्याय नोट्स स्थायी रूप से सेव हो गए।', 'New chapter notes saved permanently.'),
      });
      resetForm();
      await loadAdminNotes();
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'नोट्स सेव करने में त्रुटि आई।', 'Failed to save notes.') });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: StudyNoteItem) => {
    try {
      const nextPublished = !item.published;
      const res = await apiRequest<{ ok: boolean; note: StudyNoteItem }>(`/api/admin/notes/${item.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: nextPublished }),
      });
      const updated = res.note;
      if (firebaseAdminLinked && updated) {
        void syncStudyNoteToFirestore(updated.id, {
          subject: updated.subject,
          chapter: updated.chapter,
          chapterId: updated.chapter_id,
          title: updated.title,
          introduction: updated.introduction,
          englishExplanation: updated.englishExplanation || '',
          definitions: updated.definitions,
          mathsSolutions: updated.mathsSolutions || '',
          scienceFormulas: updated.scienceFormulas || '',
          scienceDiagrams: updated.scienceDiagrams || '',
          diagramImageUrl: updated.diagramImageUrl || '',
          shortAnswers: updated.shortAnswers,
          longAnswers: updated.longAnswers,
          importantQuestions: updated.importantQuestions,
          mcqs: updated.mcqs,
          summary: updated.summary,
          source: updated.source,
          verified: updated.verified,
          published: updated.published,
          isPremium: updated.is_premium === 1,
          pdfFilename: updated.pdf_filename,
          pdfOriginalName: updated.pdf_original_name,
        }).catch(() => {});
      }
      setNotes((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      onFeedback({
        type: 'success',
        text: nextPublished
          ? t(lang, 'नोट्स प्रकाशित (Published) कर दिए गए — अब छात्र पढ़ व PDF डाउनलोड कर सकते हैं।', 'Notes published — now visible to students.')
          : t(lang, 'नोट्स अप्रकाशित (Unpublished Draft) कर दिए गए।', 'Notes unpublished (hidden from students).'),
      });
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'प्रकाशन स्थिति बदलने में त्रुटि।', 'Failed to update publish status.') });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/notes/${id}`, { method: 'DELETE' });
      if (firebaseAdminLinked) {
        void deleteStudyNoteFromFirestore(id).catch(() => {});
      }
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      setNotes((prev) => prev.filter((row) => row.id !== id));
      onFeedback({ type: 'success', text: t(lang, 'अध्याय नोट्स सफलतापूर्वक हटा दिए गए।', 'Chapter notes deleted permanently.') });
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'नोट्स हटाने में त्रुटि।', 'Failed to delete notes.') });
    }
  };

  return (
    <div className="space-y-8">
      {/* Add / Edit Notes Form */}
      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#F4F1E8]">
              <PlusCircle className="h-5 w-5 text-[#E8BE59]" />
              <span>
                {editingId
                  ? t(lang, `अध्याय नोट्स #${editingId} संपादित करें`, `Edit Chapter Notes #${editingId}`)
                  : t(lang, 'नए अध्यायवार नोट्स जोड़ें (NOTES & STUDY MATERIAL)', 'Add New Chapter-Wise Notes')}
              </span>
            </h2>
            <p className="mt-1 text-xs text-[#959BB0]">
              {t(
                lang,
                'सभी 7 खंड (परिचय, परिभाषाएँ, लघु/दीर्घ/महत्वपूर्ण प्रश्न, MCQ, सारांश) और PDF सुरक्षित रूप से डेटाबेस व Firebase Firestore (`studyNotes`) में सहेजे जाते हैं।',
                'All 7 structured sections and PDF are saved permanently to SQLite + Firebase Firestore (`studyNotes`).'
              )}
            </p>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t(lang, 'संपादन रद्द करें', 'Cancel Edit')}</span>
            </button>
          )}
        </div>

        {/* Row 1: Subject, Official Chapter, Chapter Name */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय चुनें (सभी 6 विषय) *', 'Select Subject *')}</span>
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value as SubjectId);
                setChapterId('');
                setChapterName('');
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, s.name_hi, s.name_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'अध्याय चुनें (UP Board 2026-27)', 'Select Chapter (2026-27 Syllabus)')}
            </span>
            <select
              value={chapterId}
              onChange={(e) => {
                const cid = e.target.value;
                setChapterId(cid);
                const found = subjectChapters.find((c) => String(c.id) === cid);
                if (found) {
                  setChapterName(found.title_hi);
                  if (!title.trim()) {
                    setTitle(t(lang, `${found.title_hi} — संपूर्ण अध्याय नोट्स`, `${found.title_en} — Complete Chapter Notes`));
                  }
                }
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="">{t(lang, '-- अध्याय चुनें --', '-- Select Chapter --')}</option>
              {subjectChapters.map((ch) => (
                <option key={ch.id} value={String(ch.id)}>
                  {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अध्याय का नाम *', 'Chapter Name *')}</span>
            <input
              type="text"
              required
              maxLength={250}
              value={chapterName}
              onChange={(e) => setChapterName(e.target.value)}
              placeholder={t(lang, 'जैसे: रासायनिक अभिक्रियाएँ एवं समीकरण', 'e.g. Chemical Reactions and Equations')}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>
        </div>

        {/* Row 2: Note Title */}
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, 'नोट्स का शीर्षक (Note Title) *', 'Study Note Title *')}
          </span>
          <input
            type="text"
            required
            maxLength={300}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(lang, 'जैसे: अध्याय 1 — रासायनिक अभिक्रियाएँ: संपूर्ण रिवीजन नोट्स', 'e.g. Chapter 1 — Complete Revision Notes')}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          />
        </label>

        {/* Structured Chapter Note Sections (Hindi + English + Maths + Science) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '1. अध्याय परिचय एवं सरल हिन्दी व्याख्या (Easy Hindi Explanation)', '1. Chapter Introduction (Easy Hindi Explanation)')}
            </span>
            <textarea
              rows={4}
              maxLength={15000}
              value={introduction}
              onChange={(e) => setIntroduction(e.target.value)}
              placeholder={t(lang, 'अध्याय का सरल हिन्दी परिचय और मुख्य व्याख्या लिखें...', 'Write a clear chapter introduction and Hindi explanation...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-sky-300">
              {t(lang, 'अंग्रेज़ी व्याख्या (English Explanation — वैकल्पिक)', 'English Explanation (Optional — Recommended for English/Maths/Science)')}
            </span>
            <textarea
              rows={4}
              maxLength={15000}
              value={englishExplanation}
              onChange={(e) => setEnglishExplanation(e.target.value)}
              placeholder={t(lang, 'जहाँ उपयुक्त हो, सरल English explanation लिखें...', 'Write a clear English explanation where appropriate...')}
              className="w-full rounded-xl border border-sky-500/30 bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '2. महत्वपूर्ण परिभाषाएँ (Important Definitions)', '2. Important Definitions')}
            </span>
            <textarea
              rows={4}
              maxLength={15000}
              value={definitions}
              onChange={(e) => setDefinitions(e.target.value)}
              placeholder={t(lang, 'प्रमुख शब्द एवं परिभाषाएँ बिंदुवार लिखें...', 'List key terms and definitions...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-amber-300">
              {t(
                lang,
                'गणित चरणबद्ध हल (Mathematics Step-by-Step Solutions — प्रत्येक चरण नई पंक्ति में)',
                'Mathematics Step-by-Step Solutions (One step per line)'
              )}
            </span>
            <textarea
              rows={4}
              maxLength={20000}
              value={mathsSolutions}
              onChange={(e) => setMathsSolutions(e.target.value)}
              placeholder={t(
                lang,
                'Step 1: दिया गया समीकरण लिखें...\nStep 2: सूत्र लागू करें...\nStep 3: अंतिम उत्तर प्राप्त करें।',
                'Step 1: Write given equation...\nStep 2: Apply formula...\nStep 3: Final answer.'
              )}
              className={`w-full rounded-xl border bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none ${
                subject === 'maths' ? 'border-[#D9A93E]/60' : 'border-[#1E3766]'
              }`}
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-emerald-300">
              {t(lang, 'विज्ञान सूत्र एवं समीकरण (Science Formulas & Equations)', 'Science Formulas & Equations')}
            </span>
            <textarea
              rows={4}
              maxLength={15000}
              value={scienceFormulas}
              onChange={(e) => setScienceFormulas(e.target.value)}
              placeholder={t(
                lang,
                'जैसे: V = I × R (ओम का नियम), 1/f = 1/v - 1/u, रासायनिक समीकरण...',
                'e.g. V = I × R (Ohm Law), 1/f = 1/v - 1/u, balanced chemical equations...'
              )}
              className={`w-full rounded-xl border bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none ${
                subject === 'science' ? 'border-emerald-500/60' : 'border-[#1E3766]'
              }`}
            />
          </label>

          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-emerald-300">
                {t(lang, 'विज्ञान चित्र गाइड (Science Diagrams & Label Notes)', 'Science Diagrams & Labelling Guide')}
              </span>
              <textarea
                rows={3}
                maxLength={15000}
                value={scienceDiagrams}
                onChange={(e) => setScienceDiagrams(e.target.value)}
                placeholder={t(
                  lang,
                  'चित्र के मुख्य नामांकित भाग एवं कार्य लिखें (जैसे: मानव हृदय, किरण आरेख, विद्युत परिपथ)...',
                  'Describe key labelled parts of chapter diagrams...'
                )}
                className={`w-full rounded-xl border bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none ${
                  subject === 'science' ? 'border-emerald-500/60' : 'border-[#1E3766]'
                }`}
              />
            </label>
            <input
              type="url"
              maxLength={1500}
              value={diagramImageUrl}
              onChange={(e) => setDiagramImageUrl(e.target.value)}
              placeholder={t(
                lang,
                'सुरक्षित चित्र इमेज URL (वैकल्पिक · केवल https://...)',
                'Optional Diagram Image URL (https://... only)'
              )}
              className="min-h-[38px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '3. लघु उत्तरीय प्रश्न (Short Answer Questions)', '3. Short Answer Questions')}
            </span>
            <textarea
              rows={5}
              maxLength={20000}
              value={shortAnswers}
              onChange={(e) => setShortAnswers(e.target.value)}
              placeholder={t(lang, '2–4 अंक वाले लघु उत्तरीय प्रश्न एवं सटीक उत्तर लिखें...', 'Enter short answer questions and answers...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '4. दीर्घ उत्तरीय प्रश्न (Long Answer Questions)', '4. Long Answer Questions')}
            </span>
            <textarea
              rows={5}
              maxLength={25000}
              value={longAnswers}
              onChange={(e) => setLongAnswers(e.target.value)}
              placeholder={t(lang, '6 अंक वाले दीर्घ उत्तरीय प्रश्न एवं विस्तृत उत्तर लिखें...', 'Enter long answer questions and full solutions...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '5. महत्वपूर्ण प्रश्न (Important Questions)', '5. Important Questions')}
            </span>
            <textarea
              rows={4}
              maxLength={20000}
              value={importantQuestions}
              onChange={(e) => setImportantQuestions(e.target.value)}
              placeholder={t(lang, 'बोर्ड परीक्षा हेतु अति महत्वपूर्ण प्रश्न व संपूर्ण उत्तर लिखें...', 'Enter high-priority board exam questions with complete answers...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, '7. अध्याय सारांश (Chapter Summary)', '7. Chapter Summary')}
            </span>
            <textarea
              rows={4}
              maxLength={15000}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={t(lang, 'परीक्षा से पहले त्वरित रिवीजन हेतु मुख्य बिंदु लिखें...', 'Write concise quick-revision bullet points...')}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>
        </div>

        {/* Section 6: Dynamic MCQ Builder */}
        <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#E8BE59]">
                {t(lang, '6. उत्तर सहित बहुविकल्पीय प्रश्न (MCQ with Answers)', '6. MCQ with Answers')} ({mcqs.length}/30)
              </p>
              <p className="text-[11px] text-[#959BB0]">
                {t(lang, 'इस अध्याय नोट्स के साथ अभ्यास हेतु उत्तर और व्याख्या सहित MCQ जोड़ें।', 'Add chapter MCQs with 4 options, correct answer, and explanation.')}
              </p>
            </div>
            <button
              type="button"
              onClick={addMcqRow}
              disabled={mcqs.length >= 30}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t(lang, 'नया MCQ जोड़ें', 'Add MCQ')}</span>
            </button>
          </div>

          {mcqs.length > 0 && (
            <div className="space-y-4 pt-1">
              {mcqs.map((m, idx) => (
                <div key={idx} className="space-y-3 rounded-xl border border-[#1E3766] bg-[#0B1830] p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-[#E8BE59]">MCQ #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => removeMcqRow(idx)}
                      className="inline-flex items-center gap-1 text-xs text-rose-300 hover:text-rose-200"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{t(lang, 'हटाएँ', 'Remove')}</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={1000}
                    value={m.question}
                    onChange={(e) => updateMcqField(idx, { question: e.target.value })}
                    placeholder={t(lang, 'MCQ प्रश्न लिखें...', 'Enter MCQ question...')}
                    className="min-h-[40px] w-full rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(['A', 'B', 'C', 'D'] as const).map((letter, oi) => (
                      <input
                        key={letter}
                        type="text"
                        maxLength={400}
                        value={m.options[oi]}
                        onChange={(e) => updateMcqOption(idx, oi, e.target.value)}
                        placeholder={t(lang, `विकल्प ${letter}`, `Option ${letter}`)}
                        className="min-h-[38px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={m.correctAnswer}
                      onChange={(e) => updateMcqField(idx, { correctAnswer: e.target.value as 'A' | 'B' | 'C' | 'D' })}
                      className="min-h-[38px] rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#F6DC8C]"
                    >
                      <option value="A">{t(lang, 'सही उत्तर: A', 'Correct: A')}</option>
                      <option value="B">{t(lang, 'सही उत्तर: B', 'Correct: B')}</option>
                      <option value="C">{t(lang, 'सही उत्तर: C', 'Correct: C')}</option>
                      <option value="D">{t(lang, 'सही उत्तर: D', 'Correct: D')}</option>
                    </select>
                    <input
                      type="text"
                      maxLength={2000}
                      value={m.explanation}
                      onChange={(e) => updateMcqField(idx, { explanation: e.target.value })}
                      placeholder={t(lang, 'उत्तर की सरल व्याख्या (वैकल्पिक)', 'Short explanation (optional)')}
                      className="min-h-[38px] sm:col-span-2 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Source & PDF Upload Row */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {verified
                ? t(lang, 'आधिकारिक संदर्भ / स्रोत (सत्यापित नोट्स हेतु अनिवार्य) *', 'Verified Source / Reference (Required for Verified Notes) *')
                : t(lang, 'संदर्भ / स्रोत (वैकल्पिक)', 'Reference / Source (Optional)')}
            </span>
            <input
              type="text"
              required={verified}
              maxLength={300}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder={t(lang, 'जैसे: NCERT Class 10 Science Ch.1 / UPMSP 2026-27', 'e.g. NCERT Class 10 Science Ch.1 / UPMSP 2026-27')}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'नोट्स PDF अपलोड करें (वैकल्पिक · कोई MB लिमिट नहीं)', 'Upload Notes PDF (Optional · no MB limit)')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex min-h-[44px] flex-1 min-w-[200px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/50 bg-[#071124] px-3.5 text-xs text-[#F6DC8C] hover:border-[#E8BE59]">
                <Upload className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                <span className="truncate">
                  {pdfFile
                    ? `${pdfFile.name} (${formatFileSize(pdfFile.size)})`
                    : existingPdf
                      ? `${t(lang, 'वर्तमान PDF:', 'Current PDF:')} ${existingPdf.originalName}`
                      : t(lang, 'PDF फ़ाइल चुनें...', 'Choose PDF file...')}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handlePdfPick(e.target.files?.[0] || null)}
                />
              </label>
              {pdfFile && (
                <>
                  <button
                    type="button"
                    onClick={() => setLocalPreviewFile(pdfFile)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3 text-xs font-semibold text-[#F6DC8C] hover:border-[#E8BE59]"
                  >
                    <Eye className="h-4 w-4" />
                    <span>{t(lang, 'प्रीव्यू', 'Preview')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfFile(null);
                      setPdfFileError('');
                    }}
                    className="min-h-[44px] rounded-xl border border-[#1E3766] px-3 text-xs text-rose-300 hover:bg-rose-950/40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
            <DirectUploadProgress state={pdfUploadProgress} />
            {pdfFileError && <p className="text-[11px] font-semibold text-rose-300">{pdfFileError}</p>}
          </div>
        </div>

        {/* Classification, Publish & Access Tier */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'प्रमाणिकता वर्गीकरण', 'Authenticity Class')}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setVerified(false)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  !verified ? 'border border-sky-500/50 bg-sky-500/20 text-sky-300' : 'text-[#959BB0]'
                }`}
              >
                Sample Notes
              </button>
              <button
                type="button"
                onClick={() => setVerified(true)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  verified ? 'border border-emerald-500/50 bg-emerald-500/20 text-emerald-300' : 'text-[#959BB0]'
                }`}
              >
                Verified Notes
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'प्रकाशन स्थिति', 'Publish Status')}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setPublished(true)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  published ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#959BB0]'
                }`}
              >
                {t(lang, 'प्रकाशित', 'Published')}
              </button>
              <button
                type="button"
                onClick={() => setPublished(false)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  !published ? 'border border-amber-500/40 bg-amber-500/20 text-amber-200' : 'text-[#959BB0]'
                }`}
              >
                {t(lang, 'ड्राफ्ट', 'Unpublished')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <p className="text-[11px] font-semibold text-[#959BB0]">
              {t(lang, 'छात्र एक्सेस स्तर', 'Student Access Tier')}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setIsPremium(false)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  !isPremium ? 'border border-[#D9A93E]/50 bg-[#102347] text-[#F6DC8C]' : 'text-[#959BB0]'
                }`}
              >
                {t(lang, 'निःशुल्क (Free)', 'Free')}
              </button>
              <button
                type="button"
                onClick={() => setIsPremium(true)}
                className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                  isPremium ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#959BB0]'
                }`}
              >
                {t(lang, '₹49 प्रीमियम', '₹49 Premium')}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {saving
                ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
                : editingId
                  ? t(lang, 'नोट्स अपडेट करें', 'Update Notes')
                  : t(lang, 'अध्याय नोट्स सुरक्षित सहेजें', 'Save Chapter Notes')}
            </span>
          </button>
        </div>
      </form>

      {/* Manage Existing Notes List */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-6">
        <div>
          <h3 className="text-base font-bold text-[#F4F1E8]">
            {t(lang, 'सभी अध्याय नोट्स प्रबंधित करें', 'Manage All Chapter Notes')} ({filteredNotes.length})
          </h3>
          <p className="text-xs text-[#959BB0]">
            {t(lang, 'छात्र केवल Published नोट्स देख सकते हैं। यहाँ से Publish/Unpublish, Edit, PDF देखें या Delete करें।', 'Students only see Published notes. Toggle Publish/Unpublish, Edit, View PDF, or Delete below.')}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={t(lang, 'शीर्षक, अध्याय या स्रोत खोजें...', 'Search note title, chapter, source...')}
              className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </div>

          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value as SubjectId | 'all')}
            className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {t(lang, s.name_hi, s.name_en)}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[#C7C4B8]">
            {t(lang, 'नोट्स सूची लोड हो रही है...', 'Loading study notes...')}
          </p>
        ) : filteredNotes.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-8 text-center text-xs text-[#C7C4B8]">
            {t(
              lang,
              'अभी कोई अध्याय नोट्स नहीं जोड़ा गया है। ऊपर दिए फॉर्म से पहला अध्याय नोट जोड़ें।',
              'No chapter notes added yet. Use the form above to add your first chapter note.'
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotes.map((item) => {
              const sub = SUBJECT_MAP[item.subject];
              const isConfirmingDel = confirmDeleteId === item.id;
              return (
                <div key={item.id} className="space-y-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-[#959BB0]">
                      <span className="font-mono-tabular font-bold text-[#E8BE59]">#{item.id}</span>
                      <span className="font-semibold text-[#F4F1E8]">{t(lang, sub.name_hi, sub.name_en)}</span>
                      <span>·</span>
                      <span>{item.chapter}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{item.mcqs.length} MCQ</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {item.verified ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" /> Verified Notes
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                          <Sparkles className="h-3 w-3" /> Sample Notes
                        </span>
                      )}
                      <span
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          item.published ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {item.published ? t(lang, 'Published', 'Published') : t(lang, 'Draft / Unpublished', 'Unpublished')}
                      </span>
                      <span className="rounded-md bg-[#0B1830] px-2 py-0.5 text-[#C7C4B8]">
                        {item.is_premium ? 'Premium' : 'Free'}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm font-semibold text-[#F4F1E8]">{item.title}</p>
                  {item.source && (
                    <p className="text-[11px] text-[#959BB0]">
                      {t(lang, 'स्रोत:', 'Source:')} {item.source}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 border-t border-[#1E3766]/70 pt-2.5">
                    <button
                      type="button"
                      onClick={() => void handleTogglePublish(item)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]"
                    >
                      {item.published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>
                        {item.published ? t(lang, 'Unpublish करें', 'Unpublish') : t(lang, 'Publish करें', 'Publish')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#E6E2D6] hover:border-[#D9A93E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'संपादित करें', 'Edit')}</span>
                    </button>

                    {item.pdf_filename && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewPdf({
                            filename: item.pdf_filename!,
                            title: `${item.title} · ${item.chapter}`,
                          })
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#E8BE59]"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                      </button>
                    )}

                    {isConfirmingDel ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500"
                        >
                          {t(lang, 'हटाना पक्का करें', 'Confirm Delete')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs text-[#C7C4B8]"
                        >
                          {t(lang, 'रद्द', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-950/60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'हटाएँ', 'Delete')}</span>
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
