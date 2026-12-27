import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  PlusCircle,
  Upload,
  X,
} from 'lucide-react';
import type { ChapterItem, Language, SubjectDbRecord, SubjectId } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface Props {
  open: boolean;
  initialMode: 'single' | 'bulk';
  lang: Language;
  subjects: SubjectDbRecord[];
  chapters: ChapterItem[];
  onClose: () => void;
  onQuestionsAdded: () => void;
}

interface BulkUploadResult {
  ok: boolean;
  addedCount: number;
  skippedCount: number;
  errors?: string[];
  message?: string;
}

const EXPECTED_HEADERS_TEXT =
  'Subject, Chapter, Question Hindi, Question English, Option A, Option B, Option C, Option D, Correct, Explanation Hindi, Explanation English';

export function AdminAddQuestionModal({
  open,
  initialMode,
  lang,
  subjects,
  chapters,
  onClose,
  onQuestionsAdded,
}: Props) {
  const [mode, setMode] = useState<'single' | 'bulk'>(initialMode);

  // Single question state
  const [subjectId, setSubjectId] = useState<SubjectId>('hindi');
  const [chapterId, setChapterId] = useState<string>('');
  const [questionHi, setQuestionHi] = useState('');
  const [questionEn, setQuestionEn] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [explanationHi, setExplanationHi] = useState('');
  const [explanationEn, setExplanationEn] = useState('');
  const [savingSingle, setSavingSingle] = useState(false);

  // Bulk upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingBulk, setUploadingBulk] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkUploadResult | null>(null);

  // Shared feedback
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFeedback(null);
      setBulkResult(null);
      if (subjects.length > 0 && !subjects.some((s) => s.id === subjectId)) {
        setSubjectId(subjects[0].id as SubjectId);
      }
    }
  }, [open, initialMode, subjects, subjectId]);

  const subjectChapters = useMemo(
    () =>
      chapters
        .filter((c) => c.subject_id === subjectId)
        .sort((a, b) => a.chapter_number - b.chapter_number),
    [chapters, subjectId]
  );

  useEffect(() => {
    if (subjectChapters.length > 0) {
      const stillValid = subjectChapters.some((c) => String(c.id) === chapterId);
      if (!stillValid) {
        setChapterId(String(subjectChapters[0].id));
      }
    } else {
      setChapterId('');
    }
  }, [subjectChapters, chapterId]);

  if (!open) return null;

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!subjectId) {
      setFeedback({
        type: 'error',
        text: t(lang, 'कृपया विषय (Subject) चुनें।', 'Please select a Subject.'),
      });
      return;
    }
    if (!chapterId) {
      setFeedback({
        type: 'error',
        text: t(lang, 'कृपया अध्याय (Chapter) चुनें।', 'Please select a Chapter.'),
      });
      return;
    }
    if (!questionHi.trim() || !optionA.trim() || !optionB.trim() || !optionC.trim() || !optionD.trim()) {
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया Question Hindi और चारों विकल्प (Option A, B, C, D) भरें।',
          'Please fill Question Hindi and all four options (A, B, C, D).'
        ),
      });
      return;
    }

    setSavingSingle(true);
    try {
      const qHi = questionHi.trim();
      const qEn = questionEn.trim() || qHi;
      const eHi = explanationHi.trim();
      const eEn = explanationEn.trim() || eHi;

      await apiRequest('/api/admin/mcqs', {
        method: 'POST',
        body: JSON.stringify({
          subject_id: subjectId,
          chapter_id: Number(chapterId),
          content_label: 'verified',
          difficulty: 'medium',
          question_hi: qHi,
          question_en: qEn,
          option_a_hi: optionA.trim(),
          option_b_hi: optionB.trim(),
          option_c_hi: optionC.trim(),
          option_d_hi: optionD.trim(),
          option_a_en: optionA.trim(),
          option_b_en: optionB.trim(),
          option_c_en: optionC.trim(),
          option_d_en: optionD.trim(),
          correct_option: correctAnswer,
          explanation_hi: eHi,
          explanation_en: eEn,
          is_premium: false,
          is_mock_eligible: true,
          published: 1,
        }),
      });

      setQuestionHi('');
      setQuestionEn('');
      setOptionA('');
      setOptionB('');
      setOptionC('');
      setOptionD('');
      setCorrectAnswer('A');
      setExplanationHi('');
      setExplanationEn('');

      setFeedback({
        type: 'success',
        text: t(
          lang,
          'Question safaltapoorvak us chapter ke MCQ me jud gaya hai (purane MCQ bilkul safe hain).',
          'Question added successfully to the selected chapter MCQs (existing MCQs are untouched).'
        ),
      });
      onQuestionsAdded();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || t(lang, 'Question save karne me dikkat aayi.', 'Failed to save question.'),
      });
    } finally {
      setSavingSingle(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    setBulkResult(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lower = file.name.toLowerCase();
    const isAllowed = lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv');
    if (!isAllowed) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'Galat Format Hai — Sirf Excel (.xlsx / .xls) ya CSV (.csv) file upload karein.',
          'Invalid Format — Please upload only Excel (.xlsx / .xls) or CSV (.csv) files.'
        ),
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        type: 'error',
        text: t(
          lang,
          'Galat Format Hai — File size 5 MB se kam hona chahiye.',
          'Invalid Format — File size must be under 5 MB.'
        ),
      });
      return;
    }

    setSelectedFile(file);
  };

  const handleBulkUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBulkResult(null);

    if (!selectedFile) {
      setFeedback({
        type: 'error',
        text: t(lang, 'Pehle Excel (.xlsx/.xls) ya CSV (.csv) file chunein.', 'Please choose an Excel (.xlsx/.xls) or CSV (.csv) file first.'),
      });
      return;
    }

    setUploadingBulk(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const res = await apiRequest<BulkUploadResult>('/api/admin/mcqs/bulk-upload', {
        method: 'POST',
        body: formData,
      });

      setBulkResult(res);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';

      setFeedback({
        type: 'success',
        text:
          res.message ||
          t(
            lang,
            `${res.addedCount} question safaltapoorvak add ho gaye${res.skippedCount > 0 ? ` (${res.skippedCount} skip)` : ''}. Purane MCQ safe hain.`,
            `${res.addedCount} question(s) added successfully${res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''}. Existing MCQs are safe.`
          ),
      });
      if (res.addedCount > 0) {
        onQuestionsAdded();
      }
    } catch (err: any) {
      const msg = String(err?.message || '').trim();
      setFeedback({
        type: 'error',
        text: msg || t(lang, 'Galat Format Hai', 'Invalid File Format'),
      });
    } finally {
      setUploadingBulk(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const header =
      'Subject,Chapter,Question Hindi,Question English,Option A,Option B,Option C,Option D,Correct,Explanation Hindi,Explanation English';
    const sampleRow =
      '"science","1","प्रकाश का परावर्तन क्या है?","What is reflection of light?","प्रकाश का लौटना","प्रकाश का मुड़ना","प्रकाश का रुकना","इनमें से कोई नहीं","A","जब प्रकाश किसी चिकनी सतह से टकराकर उसी माध्यम में लौटता है।","When light bounces back from a polished surface into the same medium."';
    const csvContent = `\uFEFF${header}\n${sampleRow}\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'UP_Board_MCQ_Bulk_Template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t(lang, 'Add Question / Bulk Upload', 'Add Question / Bulk Upload')}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] bg-[#071124] px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('single');
                setFeedback(null);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                mode === 'single'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              <span>Add Question</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bulk');
                setFeedback(null);
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                mode === 'bulk'
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
              }`}
            >
              <Upload className="h-4 w-4" />
              <span>Bulk Upload</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'बंद करें', 'Close')}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {feedback && (
            <div
              role="alert"
              className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-semibold ${
                feedback.type === 'success'
                  ? 'border-emerald-500/50 bg-emerald-950/45 text-emerald-100'
                  : 'border-rose-500/50 bg-rose-950/45 text-rose-100'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {mode === 'single' ? (
            <form onSubmit={handleSingleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Subject *</span>
                  <select
                    value={subjectId}
                    onChange={(e) => {
                      setSubjectId(e.target.value as SubjectId);
                      setChapterId('');
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name_hi} ({s.name_en})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Chapter *</span>
                  <select
                    value={chapterId}
                    onChange={(e) => setChapterId(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  >
                    {subjectChapters.length === 0 ? (
                      <option value="">{t(lang, 'कोई अध्याय नहीं मिला', 'No chapters found')}</option>
                    ) : (
                      subjectChapters.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.chapter_number}. {c.title_hi} ({c.title_en})
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Question Hindi *</span>
                  <textarea
                    rows={3}
                    value={questionHi}
                    onChange={(e) => setQuestionHi(e.target.value)}
                    placeholder="प्रश्न हिंदी में लिखें..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
                    required
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Question English</span>
                  <textarea
                    rows={3}
                    value={questionEn}
                    onChange={(e) => setQuestionEn(e.target.value)}
                    placeholder="Write question in English..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Option A *</span>
                  <input
                    type="text"
                    value={optionA}
                    onChange={(e) => setOptionA(e.target.value)}
                    placeholder="Option A"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Option B *</span>
                  <input
                    type="text"
                    value={optionB}
                    onChange={(e) => setOptionB(e.target.value)}
                    placeholder="Option B"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Option C *</span>
                  <input
                    type="text"
                    value={optionC}
                    onChange={(e) => setOptionC(e.target.value)}
                    placeholder="Option C"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Option D *</span>
                  <input
                    type="text"
                    value={optionD}
                    onChange={(e) => setOptionD(e.target.value)}
                    placeholder="Option D"
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8]"
                    required
                  />
                </label>
              </div>

              <label className="block space-y-1 sm:max-w-[220px]">
                <span className="text-xs font-semibold text-[#C7C4B8]">Correct Answer *</span>
                <select
                  value={correctAnswer}
                  onChange={(e) => setCorrectAnswer(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-bold text-[#E8BE59]"
                >
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Explanation Hindi</span>
                  <textarea
                    rows={3}
                    value={explanationHi}
                    onChange={(e) => setExplanationHi(e.target.value)}
                    placeholder="सही उत्तर की व्याख्या हिंदी में..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#C7C4B8]">Explanation English</span>
                  <textarea
                    rows={3}
                    value={explanationEn}
                    onChange={(e) => setExplanationEn(e.target.value)}
                    placeholder="Explain the correct answer in English..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#1E3766] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'रद्द करें', 'Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingSingle}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>{savingSingle ? 'Saving...' : 'Save Question'}</span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleBulkUpload} className="space-y-4">
              <div className="space-y-2 rounded-xl border border-[#D9A93E]/40 bg-[#071124] p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[#E8BE59]">
                    Excel / CSV File Format:
                  </p>
                  <button
                    type="button"
                    onClick={handleDownloadSampleCsv}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D9A93E]/50 bg-[#0B1830] px-3 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Sample CSV Download</span>
                  </button>
                </div>
                <p className="break-words font-mono text-[11px] leading-relaxed text-[#F4F1E8]">
                  {EXPECTED_HEADERS_TEXT}
                </p>
                <p className="text-[11px] text-[#959BB0]">
                  {t(
                    lang,
                    'Supported files: .xlsx, .xls, .csv (Max 5 MB). Purane MCQ delete nahi honge — naye question usi chapter me jud jayenge.',
                    'Supported files: .xlsx, .xls, .csv (Max 5 MB). Existing MCQs will not be deleted — new questions are appended to the chapter.'
                  )}
                </p>
              </div>

              <div className="rounded-xl border border-dashed border-[#D9A93E]/60 bg-[#071124] p-6 text-center">
                <FileSpreadsheet className="mx-auto h-9 w-9 text-[#E8BE59]" />
                <p className="mt-2 text-xs font-semibold text-[#F4F1E8]">
                  {selectedFile
                    ? selectedFile.name
                    : t(lang, 'Excel ya CSV file chunein', 'Choose an Excel or CSV file')}
                </p>
                <div className="relative mt-3 inline-block">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#14284C] px-4 text-xs font-bold text-[#F6DC8C] hover:bg-[#1E3766]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {selectedFile
                        ? t(lang, 'File Badlein', 'Change File')
                        : 'Choose Excel / CSV File'}
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    aria-label="Upload Excel or CSV file"
                    onChange={handleFileChange}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </div>
              </div>

              {bulkResult && (
                <div className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs">
                  <p className="font-bold text-emerald-300">
                    Added: {bulkResult.addedCount} · Skipped: {bulkResult.skippedCount}
                  </p>
                  {bulkResult.errors && bulkResult.errors.length > 0 && (
                    <ul className="max-h-36 space-y-1 overflow-y-auto text-[11px] text-amber-200">
                      {bulkResult.errors.map((e, i) => (
                        <li key={i}>• {e}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#1E3766] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'बंद करें', 'Close')}
                </button>
                <button
                  type="submit"
                  disabled={uploadingBulk || !selectedFile}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
                >
                  <Upload className="h-4 w-4" />
                  <span>{uploadingBulk ? 'Uploading...' : 'Bulk Upload'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
