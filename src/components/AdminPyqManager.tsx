import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Cloud,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  HardDrive,
  Hash,
  PlusCircle,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ChapterItem,
  CmsPdfItem,
  Language,
  PyqQuestionItem,
  PyqQuestionType,
  SubjectId,
} from '../types.ts';
import { BOARD_PAPER_YEARS, SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, downloadPdfSecure, t } from '../lib/api.ts';
import {
  checkFirebaseStorageAvailability,
  computeFileSha256,
  deletePdfFromFirebaseStorage,
  formatFileSize,
  uploadFormDataWithProgress,
  uploadPdfToFirebaseStorage,
  validatePdfFileClient,
  type FirebaseStorageStatus,
} from '../lib/firebaseStorage.ts';
import {
  deleteCmsPdfFromFirestore,
  deletePyqFromFirestore,
  syncCmsPdfToFirestore,
  syncPyqToFirestore,
} from '../lib/firestoreSync.ts';
import { uploadFileDirectToSupabase } from '../lib/supabaseDirectUpload.ts';

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  firebaseAdminLinked: boolean;
  onPreviewPdf: (pdf: { filename: string; title: string; externalUrl?: string | null }) => void;
  onFeedback: (msg: { type: 'success' | 'error'; text: string } | null) => void;
  onContentChanged: () => void;
}

const QUESTION_TYPES: { id: PyqQuestionType; hi: string; en: string }[] = [
  { id: 'mcq', hi: 'बहुविकल्पीय (Objective MCQ)', en: 'Objective Question (MCQ)' },
  { id: 'very_short', hi: 'अति लघु उत्तरीय (Very Short)', en: 'Very Short Answer' },
  { id: 'short', hi: 'लघु उत्तरीय (Short Answer)', en: 'Short Answer' },
  { id: 'long', hi: 'दीर्घ उत्तरीय (Long Answer)', en: 'Long Answer' },
  { id: 'important', hi: 'महत्वपूर्ण प्रश्न (Important)', en: 'Important Question' },
];

const STANDARD_MARKS = [1, 2, 3, 4, 5] as const;

export function AdminPyqManager({
  lang,
  allChapters,
  firebaseAdminLinked,
  onPreviewPdf,
  onFeedback,
  onContentChanged,
}: Props) {
  const [subTab, setSubTab] = useState<'questions' | 'papers'>('questions');

  // ============================================================================
  // SUBTAB 1: INDIVIDUAL CHAPTER-WISE & YEAR-WISE PYQ QUESTIONS
  // ============================================================================
  const [pyqs, setPyqs] = useState<PyqQuestionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Filters for existing PYQ list
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all'>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterMarks, setFilterMarks] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  // Form state (Add / Edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [subject, setSubject] = useState<SubjectId>('hindi');
  const [year, setYear] = useState<string>('2025');
  const [repeatedYears, setRepeatedYears] = useState<number[]>([2025]);
  const [chapterId, setChapterId] = useState<string>('');
  const [customChapter, setCustomChapter] = useState('');
  const [questionNumber, setQuestionNumber] = useState('');
  const [questionType, setQuestionType] = useState<PyqQuestionType>('mcq');
  const [marks, setMarks] = useState<string>('1');
  const [question, setQuestion] = useState('');
  const [questionEn, setQuestionEn] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctAnswer, setCorrectAnswer] = useState('A');
  const [answerEn, setAnswerEn] = useState('');
  const [solutionSteps, setSolutionSteps] = useState('');
  const [explanation, setExplanation] = useState('');
  const [explanationEn, setExplanationEn] = useState('');
  const [source, setSource] = useState('');
  const [verified, setVerified] = useState(true);
  const [answerVerified, setAnswerVerified] = useState(false);
  const [isImportant, setIsImportant] = useState(false);
  const [published, setPublished] = useState(true);
  const [isPremium, setIsPremium] = useState(false);
  const [rightsConfirmed, setRightsConfirmed] = useState(true);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingPdf, setExistingPdf] = useState<{ filename: string; originalName: string } | null>(null);

  // ============================================================================
  // SUBTAB 2: SUBJECT-WISE QUESTION PAPER PDFs (2016–2026)
  // ============================================================================
  const [papers, setPapers] = useState<CmsPdfItem[]>([]);
  const [loadingPapers, setLoadingPapers] = useState(true);
  const [storageStatus, setStorageStatus] = useState<FirebaseStorageStatus | null>(null);
  const [paperEditingId, setPaperEditingId] = useState<number | null>(null);
  const [paperSubject, setPaperSubject] = useState<SubjectId>('hindi');
  const [paperYear, setPaperYear] = useState<string>('2025');
  const [paperType, setPaperType] = useState<'pyq' | 'board_paper'>('board_paper');
  const [paperTitle, setPaperTitle] = useState('');
  const [paperDescription, setPaperDescription] = useState('');
  const [paperSource, setPaperSource] = useState('UPMSP High School Board Paper');
  const [paperVerified, setPaperVerified] = useState(true);
  const [paperPublished, setPaperPublished] = useState(true);
  const [paperPremium, setPaperPremium] = useState(false);
  const [paperStorageProvider, setPaperStorageProvider] = useState<'server' | 'firebase'>('server');
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [paperFileHash, setPaperFileHash] = useState('');
  const [paperFileError, setPaperFileError] = useState('');
  const [paperUploading, setPaperUploading] = useState(false);
  const [paperProgress, setPaperProgress] = useState(0);
  const [paperFilterSubject, setPaperFilterSubject] = useState<SubjectId | 'all'>('all');
  const [paperFilterYear, setPaperFilterYear] = useState<string>('all');
  const [confirmDeletePaperId, setConfirmDeletePaperId] = useState<number | null>(null);
  const paperInputRef = useRef<HTMLInputElement | null>(null);

  const loadAdminPyqs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ questions: PyqQuestionItem[] }>('/api/admin/pyq');
      setPyqs(res.questions || []);
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'PYQ सूची लोड नहीं हो सकी।', 'Failed to load PYQ list.') });
    } finally {
      setLoading(false);
    }
  }, [onFeedback, lang]);

  const loadAdminPapers = useCallback(async () => {
    setLoadingPapers(true);
    try {
      const res = await apiRequest<{ pdfs: CmsPdfItem[] }>('/api/admin/pdfs');
      const onlyPapers = (res.pdfs || []).filter(
        (p) => p.content_type === 'pyq' || p.content_type === 'board_paper'
      );
      setPapers(onlyPapers);
    } catch {
      setPapers([]);
    } finally {
      setLoadingPapers(false);
    }
  }, []);

  useEffect(() => {
    void loadAdminPyqs();
    void loadAdminPapers();
    void checkFirebaseStorageAvailability().then((status) => {
      setStorageStatus(status);
      if (status.enabled && firebaseAdminLinked) {
        setPaperStorageProvider('firebase');
      }
    });
  }, [loadAdminPyqs, loadAdminPapers, firebaseAdminLinked]);

  const subjectChapters = useMemo(
    () => allChapters.filter((c) => c.subject_id === subject),
    [allChapters, subject]
  );

  // Keep primary year always inside repeatedYears
  const effectiveRepeatedYears = useMemo(() => {
    const primaryNum = Number(year);
    const set = new Set<number>(repeatedYears);
    if (Number.isInteger(primaryNum) && primaryNum >= 2016 && primaryNum <= 2026) {
      set.add(primaryNum);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [year, repeatedYears]);

  const toggleRepeatedYear = (yr: number) => {
    const primaryNum = Number(year);
    if (yr === primaryNum) return; // primary source year is always selected
    setRepeatedYears((prev) => {
      const has = prev.includes(yr);
      if (has) return prev.filter((y) => y !== yr);
      return [...prev, yr].sort((a, b) => b - a);
    });
  };

  const filteredPyqs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return pyqs.filter((item) => {
      if (filterSubject !== 'all' && item.subject !== filterSubject) return false;
      if (filterYear !== 'all') {
        const yNum = Number(filterYear);
        const years = item.repeatedYears?.length ? item.repeatedYears : [item.year];
        if (item.year !== yNum && !years.includes(yNum)) return false;
      }
      if (filterMarks !== 'all' && String(item.marks) !== filterMarks) return false;
      if (
        q &&
        !item.question.toLowerCase().includes(q) &&
        !(item.questionEn || '').toLowerCase().includes(q) &&
        !(item.questionNumber || '').toLowerCase().includes(q) &&
        !item.chapter.toLowerCase().includes(q) &&
        !item.source.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [pyqs, filterSubject, filterYear, filterMarks, searchText]);

  const filteredPapers = useMemo(() => {
    return papers.filter((p) => {
      if (paperFilterSubject !== 'all' && p.subject !== paperFilterSubject) return false;
      if (paperFilterYear !== 'all' && String(p.exam_year ?? '') !== paperFilterYear) return false;
      return true;
    });
  }, [papers, paperFilterSubject, paperFilterYear]);

  const resetForm = () => {
    setEditingId(null);
    setYear('2025');
    setRepeatedYears([2025]);
    setChapterId('');
    setCustomChapter('');
    setQuestionNumber('');
    setQuestionType('mcq');
    setMarks('1');
    setQuestion('');
    setQuestionEn('');
    setOptionA('');
    setOptionB('');
    setOptionC('');
    setOptionD('');
    setCorrectAnswer('A');
    setAnswerEn('');
    setSolutionSteps('');
    setExplanation('');
    setExplanationEn('');
    setSource('');
    setVerified(true);
    setAnswerVerified(false);
    setIsImportant(false);
    setPublished(true);
    setIsPremium(false);
    setRightsConfirmed(true);
    setPdfFile(null);
    setExistingPdf(null);
  };

  const startEdit = (item: PyqQuestionItem) => {
    setSubTab('questions');
    setEditingId(item.id);
    setSubject(item.subject);
    setYear(String(item.year));
    setRepeatedYears(item.repeatedYears && item.repeatedYears.length > 0 ? item.repeatedYears : [item.year]);
    setChapterId(item.chapter_id ? String(item.chapter_id) : '');
    setCustomChapter(item.chapter);
    setQuestionNumber(item.questionNumber || '');
    setQuestionType(item.questionType);
    setMarks(String(item.marks));
    setQuestion(item.question);
    setQuestionEn(item.questionEn || '');
    setOptionA(item.options[0] || '');
    setOptionB(item.options[1] || '');
    setOptionC(item.options[2] || '');
    setOptionD(item.options[3] || '');
    setCorrectAnswer(item.correctAnswer || (item.questionType === 'mcq' ? 'A' : ''));
    setAnswerEn(item.answerEn || '');
    setSolutionSteps(item.solutionSteps || '');
    setExplanation(item.explanation || '');
    setExplanationEn(item.explanationEn || '');
    setSource(item.source || '');
    setVerified(item.verified);
    setAnswerVerified(Boolean(item.verified && item.answerVerified));
    setIsImportant(Boolean(item.isImportant || item.questionType === 'important'));
    setPublished(item.published);
    setIsPremium(item.is_premium === 1);
    setRightsConfirmed(true);
    setPdfFile(null);
    setExistingPdf(
      item.pdf_filename
        ? { filename: item.pdf_filename, originalName: item.pdf_original_name || item.pdf_filename }
        : null
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectQuestionPdf = async (file: File | null) => {
    if (!file) {
      setPdfFile(null);
      return;
    }
    const validation = await validatePdfFileClient(file);
    if (!validation.valid) {
      onFeedback({
        type: 'error',
        text: t(lang, validation.errorHi || 'अमान्य PDF फ़ाइल।', validation.errorEn || 'Invalid PDF file.'),
      });
      setPdfFile(null);
      return;
    }
    setPdfFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rightsConfirmed) {
      onFeedback({
        type: 'error',
        text: t(
          lang,
          'कृपया पुष्टि करें कि यह सामग्री प्रमाणित है और आपके पास इसके प्रकाशन का अधिकार है।',
          'Please confirm this content is verified and that you have permission to publish it.'
        ),
      });
      return;
    }
    setSaving(true);
    try {
      const selectedChapterObj = subjectChapters.find((c) => String(c.id) === chapterId);
      const resolvedChapterName = (customChapter.trim() || selectedChapterObj?.title_hi || '').trim();
      if (!resolvedChapterName) {
        throw new Error(t(lang, 'कृपया संबंधित अध्याय चुनें या नाम लिखें।', 'Please select or enter a chapter.'));
      }
      if (verified && source.trim().length < 3) {
        throw new Error(
          t(
            lang,
            'सत्यापित Actual PYQ के लिए आधिकारिक स्रोत (Source, जैसे UPMSP 2024 Set 801) दर्ज करना अनिवार्य है। अभ्यास प्रश्न जोड़ने के लिए "Practice Question" चुनें।',
            'An official Source (e.g. UPMSP 2024 Set 801) is required for Verified Actual PYQ. Switch to Practice Question for newly authored practice items.'
          )
        );
      }

      const formData = new FormData();
      formData.append('subject', subject);
      formData.append('year', year);
      formData.append('repeatedYears', JSON.stringify(effectiveRepeatedYears));
      if (chapterId) formData.append('chapter_id', chapterId);
      formData.append('chapter', resolvedChapterName);
      formData.append('questionNumber', questionNumber.trim());
      formData.append('question', question.trim());
      formData.append('questionEn', questionEn.trim());
      formData.append('questionType', questionType);
      formData.append('marks', String(Math.max(1, Number(marks) || 1)));
      if (questionType === 'mcq') {
        formData.append('optionA', optionA.trim());
        formData.append('optionB', optionB.trim());
        formData.append('optionC', optionC.trim());
        formData.append('optionD', optionD.trim());
      }
      formData.append('correctAnswer', correctAnswer.trim());
      formData.append('answerEn', answerEn.trim());
      formData.append('solutionSteps', solutionSteps.trim());
      formData.append('explanation', explanation.trim());
      formData.append('explanationEn', explanationEn.trim());
      formData.append('source', source.trim());
      formData.append('verified', verified ? '1' : '0');
      formData.append('answerVerified', verified && answerVerified ? '1' : '0');
      formData.append('isImportant', isImportant || questionType === 'important' ? '1' : '0');
      formData.append('published', published ? '1' : '0');
      formData.append('is_premium', isPremium ? '1' : '0');
      if (pdfFile) {
        if (storageStatus?.enabled && firebaseAdminLinked) {
          const uploaded = await uploadPdfToFirebaseStorage({
            file: pdfFile,
            subject,
            contentType: 'pyq',
            isPremium,
            onProgress: () => {},
          });
          formData.append('storage_provider', 'firebase');
          formData.append('storage_path', uploaded.storagePath);
          formData.append('storage_url', uploaded.downloadUrl);
          formData.append('pdf_original_name', pdfFile.name);
        } else {
          const up = await uploadFileDirectToSupabase({
            file: pdfFile,
            kind: 'pdf',
            folder: `pyq-${subject}-${year}`,
          });
          formData.append('storage_provider', up.provider);
          if (up.provider === 'supabase') {
            formData.append('storage_path', up.objectPath);
            formData.append('storage_url', up.publicUrl);
          } else {
            formData.append('uploaded_filename', up.filename || up.objectPath);
          }
          formData.append('pdf_original_name', up.originalName);
        }
      }

      const endpoint = editingId ? `/api/admin/pyq/${editingId}` : '/api/admin/pyq';
      const method = editingId ? 'PUT' : 'POST';
      const res = await apiRequest<{ id?: number; question: PyqQuestionItem }>(endpoint, {
        method,
        body: formData,
      });

      const saved = res.question;
      let firestoreSyncWarning = '';
      if (firebaseAdminLinked && saved) {
        try {
          await syncPyqToFirestore(saved.id, {
            subject: saved.subject,
            year: saved.year,
            chapter: saved.chapter,
            chapterId: saved.chapter_id,
            questionNumber: saved.questionNumber,
            question: saved.question,
            questionEn: saved.questionEn,
            questionType: saved.questionType,
            marks: saved.marks,
            options: saved.options,
            correctAnswer: saved.correctAnswer,
            answerEn: saved.answerEn,
            solutionSteps: saved.solutionSteps,
            explanation: saved.explanation,
            explanationEn: saved.explanationEn,
            source: saved.source,
            verified: saved.verified,
            answerVerified: saved.answerVerified,
            isImportant: saved.isImportant,
            published: saved.published,
            isPremium: saved.is_premium === 1,
            pdfFilename: saved.pdf_filename,
            pdfOriginalName: saved.pdf_original_name,
            storageProvider: saved.storage_provider,
            storagePath: saved.storage_path,
            storageUrl: saved.storage_url,
            repeatedYears: saved.repeatedYears,
            repeatCount: saved.repeatCount,
          });
        } catch {
          firestoreSyncWarning = t(
            lang,
            ' (नोट: सर्वर पर सेव हो गया, लेकिन Firestore सिंक में अनुमति त्रुटि आई — कृपया Firebase Admin से पुनः लॉगिन करें।)',
            ' (Saved to server, but Firestore sync encountered a permission error — please re-link Firebase Admin login.)'
          );
        }
      }

      onFeedback({
        type: 'success',
        text:
          (editingId
            ? t(lang, 'PYQ प्रश्न सफलतापूर्वक अपडेट हो गया।', 'PYQ question updated successfully.')
            : t(lang, 'नया PYQ प्रश्न स्थायी रूप से सेव हो गया।', 'New PYQ question saved permanently.')) +
          firestoreSyncWarning,
      });
      resetForm();
      await loadAdminPyqs();
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'PYQ सेव करने में त्रुटि आई।', 'Failed to save PYQ.') });
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: PyqQuestionItem) => {
    try {
      const nextPublished = !item.published;
      const res = await apiRequest<{ ok: boolean; question: PyqQuestionItem }>(`/api/admin/pyq/${item.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: nextPublished }),
      });
      const updated = res.question;
      if (firebaseAdminLinked && updated) {
        void syncPyqToFirestore(updated.id, {
          subject: updated.subject,
          year: updated.year,
          chapter: updated.chapter,
          chapterId: updated.chapter_id,
          questionNumber: updated.questionNumber,
          question: updated.question,
          questionEn: updated.questionEn,
          questionType: updated.questionType,
          marks: updated.marks,
          options: updated.options,
          correctAnswer: updated.correctAnswer,
          answerEn: updated.answerEn,
          solutionSteps: updated.solutionSteps,
          explanation: updated.explanation,
          explanationEn: updated.explanationEn,
          source: updated.source,
          verified: updated.verified,
          answerVerified: updated.answerVerified,
          isImportant: updated.isImportant,
          published: updated.published,
          isPremium: updated.is_premium === 1,
          pdfFilename: updated.pdf_filename,
          pdfOriginalName: updated.pdf_original_name,
          storageProvider: updated.storage_provider,
          storagePath: updated.storage_path,
          storageUrl: updated.storage_url,
          repeatedYears: updated.repeatedYears,
          repeatCount: updated.repeatCount,
        }).catch(() => {});
      }
      setPyqs((prev) => prev.map((row) => (row.id === item.id ? updated : row)));
      onFeedback({
        type: 'success',
        text: nextPublished
          ? t(lang, 'प्रश्न प्रकाशित (Published) कर दिया गया — अब छात्र देख सकते हैं।', 'Question published — now visible to students.')
          : t(lang, 'प्रश्न अप्रकाशित (Unpublished Draft) कर दिया गया।', 'Question unpublished (hidden from students).'),
      });
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'प्रकाशन स्थिति बदलने में त्रुटि।', 'Failed to update publish status.') });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const target = pyqs.find((row) => row.id === id);
      await apiRequest(`/api/admin/pyq/${id}`, { method: 'DELETE' });
      if (target?.storage_provider === 'firebase' && target.storage_path) {
        void deletePdfFromFirebaseStorage(target.storage_path).catch(() => {});
      }
      if (firebaseAdminLinked) {
        void deletePyqFromFirestore(id).catch(() => {});
      }
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      setPyqs((prev) => prev.filter((row) => row.id !== id));
      onFeedback({ type: 'success', text: t(lang, 'PYQ प्रश्न सफलतापूर्वक हटा दिया गया।', 'PYQ question deleted permanently.') });
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'PYQ हटाने में त्रुटि।', 'Failed to delete PYQ.') });
    }
  };

  // ============================================================================
  // SUBJECT-WISE QUESTION PAPER PDF HANDLERS
  // ============================================================================
  const resetPaperForm = () => {
    setPaperEditingId(null);
    setPaperTitle('');
    setPaperDescription('');
    setPaperSource('UPMSP High School Board Paper');
    setPaperVerified(true);
    setPaperPublished(true);
    setPaperPremium(false);
    setPaperFile(null);
    setPaperFileHash('');
    setPaperFileError('');
    setPaperProgress(0);
    if (paperInputRef.current) paperInputRef.current.value = '';
  };

  const handleSelectPaperFile = async (file: File | null) => {
    setPaperFileError('');
    setPaperFileHash('');
    if (!file) {
      setPaperFile(null);
      return;
    }
    const validation = await validatePdfFileClient(file);
    if (!validation.valid) {
      setPaperFile(null);
      setPaperFileError(t(lang, validation.errorHi || 'अमान्य PDF फ़ाइल।', validation.errorEn || 'Invalid PDF file.'));
      return;
    }
    setPaperFile(file);
    if (!paperTitle.trim()) {
      const subMeta = SUBJECT_MAP[paperSubject];
      setPaperTitle(t(lang, `${subMeta.name_hi} प्रश्नपत्र ${paperYear}`, `${subMeta.name_en} Question Paper ${paperYear}`));
    }
    try {
      const hash = await computeFileSha256(file);
      setPaperFileHash(hash);
    } catch {
      // ignore hash fallback
    }
  };

  const handlePaperSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPaperFileError('');
    if (!paperEditingId && !paperFile) {
      setPaperFileError(t(lang, 'कृपया प्रश्नपत्र की वास्तविक PDF फ़ाइल चुनें।', 'Please select a valid PDF question paper file.'));
      return;
    }
    if (paperTitle.trim().length < 2) {
      setPaperFileError(t(lang, 'कृपया प्रश्नपत्र का शीर्षक दर्ज करें।', 'Please enter a paper title.'));
      return;
    }

    setPaperUploading(true);
    setPaperProgress(5);
    try {
      let firebaseUploadResult: { storagePath: string; downloadUrl: string } | null = null;
      const useFirebase = Boolean(
        paperFile && paperStorageProvider === 'firebase' && storageStatus?.enabled && firebaseAdminLinked
      );

      if (useFirebase && paperFile) {
        firebaseUploadResult = await uploadPdfToFirebaseStorage({
          file: paperFile,
          subject: paperSubject,
          contentType: paperType,
          isPremium: paperPremium,
          onProgress: (pct) => setPaperProgress(Math.min(85, Math.max(10, pct))),
        });
      }

      const fd = new FormData();
      fd.append('subject', paperSubject);
      fd.append('exam_year', paperYear);
      fd.append('content_type', paperType);
      fd.append('title', paperTitle.trim());
      fd.append('description', paperDescription.trim());
      fd.append('source', paperSource.trim());
      fd.append('verified', paperVerified ? '1' : '0');
      fd.append('published', paperPublished ? '1' : '0');
      fd.append('is_premium', paperPremium ? '1' : '0');
      fd.append('allow_duplicate', '1');

      if (firebaseUploadResult && paperFile) {
        fd.append('storage_provider', 'firebase');
        fd.append('storage_path', firebaseUploadResult.storagePath);
        fd.append('storage_url', firebaseUploadResult.downloadUrl);
        fd.append('file_size_bytes', String(paperFile.size));
        fd.append('pdf_original_name', paperFile.name);
        if (paperFileHash) fd.append('file_hash', paperFileHash);
      } else if (paperFile) {
        const up = await uploadFileDirectToSupabase({
          file: paperFile,
          kind: 'pdf',
          folder: `pyq-papers-${paperSubject}-${paperYear}`,
          onProgress: (st) => setPaperProgress(Math.min(92, Math.max(5, st.percent))),
        });
        fd.append('storage_provider', up.provider);
        if (up.provider === 'supabase') {
          fd.append('storage_path', up.objectPath);
          fd.append('storage_url', up.publicUrl);
        } else {
          fd.append('uploaded_filename', up.filename || up.objectPath);
        }
        fd.append('file_size_bytes', String(up.sizeBytes));
        fd.append('pdf_original_name', up.originalName);
        if (up.fileHash || paperFileHash) fd.append('file_hash', up.fileHash || paperFileHash);
      }

      const endpoint = paperEditingId ? `/api/admin/pdfs/${paperEditingId}` : '/api/admin/pdfs';
      const method = paperEditingId ? 'PUT' : 'POST';
      const res = await apiRequest<{ pdf: CmsPdfItem }>(endpoint, {
        method,
        body: fd,
      });

      const savedPdf = res.pdf;
      if (firebaseAdminLinked && savedPdf) {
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
            storageUrl: savedPdf.storage_url,
            fileSizeBytes: savedPdf.file_size_bytes,
            fileHash: savedPdf.file_hash,
            isPremium: savedPdf.is_premium === 1,
            published: savedPdf.published,
            source: savedPdf.source,
            verified: savedPdf.verified,
          });
        } catch {
          // already logged
        }
      }

      setPaperProgress(100);
      onFeedback({
        type: 'success',
        text: paperEditingId
          ? t(lang, 'प्रश्नपत्र PDF सफलतापूर्वक अपडेट हो गया।', 'Question paper PDF updated successfully.')
          : t(lang, 'प्रश्नपत्र PDF सफलतापूर्वक अपलोड हो गया।', 'Question paper PDF uploaded successfully.'),
      });
      resetPaperForm();
      await loadAdminPapers();
      onContentChanged();
    } catch (err: any) {
      setPaperFileError(err?.message || t(lang, 'प्रश्नपत्र PDF अपलोड विफल रहा।', 'Question paper PDF upload failed.'));
    } finally {
      setPaperUploading(false);
    }
  };

  const handleDeletePaper = async (paper: CmsPdfItem) => {
    try {
      await apiRequest(`/api/admin/pdfs/${paper.id}`, { method: 'DELETE' });
      if (paper.storage_provider === 'firebase' && paper.storage_path) {
        void deletePdfFromFirebaseStorage(paper.storage_path).catch(() => {});
      }
      if (firebaseAdminLinked) {
        void deleteCmsPdfFromFirestore(paper.id).catch(() => {});
      }
      setConfirmDeletePaperId(null);
      setPapers((prev) => prev.filter((p) => p.id !== paper.id));
      onFeedback({ type: 'success', text: t(lang, 'प्रश्नपत्र PDF हटा दिया गया।', 'Question paper PDF deleted.') });
      onContentChanged();
    } catch (err: any) {
      onFeedback({ type: 'error', text: err?.message || t(lang, 'प्रश्नपत्र हटाने में त्रुटि।', 'Failed to delete question paper.') });
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-Tab Switcher: Individual PYQ Questions vs Subject-Wise Question Paper PDFs */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-2">
        <button
          type="button"
          onClick={() => setSubTab('questions')}
          className={`inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            subTab === 'questions'
              ? 'bg-[#D9A93E] text-[#071124]'
              : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
          }`}
        >
          <PlusCircle className="h-4 w-4" />
          <span>{t(lang, `अध्यायवार PYQ प्रश्न (${pyqs.length})`, `Chapter-Wise PYQ Questions (${pyqs.length})`)}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('papers')}
          className={`inline-flex min-h-[42px] flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
            subTab === 'papers'
              ? 'bg-[#D9A93E] text-[#071124]'
              : 'text-[#C7C4B8] hover:bg-[#14284C] hover:text-white'
          }`}
        >
          <FileArchive className="h-4 w-4" />
          <span>{t(lang, `विषयवार प्रश्नपत्र PDF अपलोड (${papers.length})`, `Subject-Wise Question Paper PDFs (${papers.length})`)}</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* SUBTAB 2: SUBJECT-WISE QUESTION PAPER PDF UPLOAD (2016–2026)        */}
      {/* =================================================================== */}
      {subTab === 'papers' && (
        <div className="space-y-6">
          <form onSubmit={handlePaperSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#F4F1E8]">
                  <Upload className="h-5 w-5 text-[#E8BE59]" />
                  <span>
                    {paperEditingId
                      ? t(lang, `प्रश्नपत्र PDF #${paperEditingId} संपादित करें`, `Edit Question Paper PDF #${paperEditingId}`)
                      : t(lang, 'विषयवार प्रश्नपत्र PDF अपलोड करें (2016–2026)', 'Upload Subject-Wise Question Paper PDF (2016–2026)')}
                  </span>
                </h2>
                <p className="mt-1 text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'सभी 6 विषयों के वर्षवार (2016–2026) वास्तविक प्रश्नपत्र PDF मोबाइल से सीधे अपलोड करें। केवल वही पेपर अपलोड करें जिनका स्वामित्व या प्रकाशन अनुमति आपके पास हो।',
                    'Upload verified subject-wise question paper PDFs (2016–2026) directly from mobile. Upload only papers you own or have permission to publish.'
                  )}
                </p>
              </div>
              {paperEditingId && (
                <button
                  type="button"
                  onClick={resetPaperForm}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{t(lang, 'रद्द करें', 'Cancel Edit')}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय चुनें (6 विषय) *', 'Subject *')}</span>
                <select
                  value={paperSubject}
                  onChange={(e) => setPaperSubject(e.target.value as SubjectId)}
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
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'परीक्षा वर्ष (2016–2026) *', 'Exam Year *')}</span>
                <select
                  value={paperYear}
                  onChange={(e) => setPaperYear(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  {BOARD_PAPER_YEARS.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'पेपर श्रेणी *', 'Paper Category *')}</span>
                <select
                  value={paperType}
                  onChange={(e) => setPaperType(e.target.value as 'pyq' | 'board_paper')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  <option value="board_paper">{t(lang, 'बोर्ड प्रश्नपत्र PDF (Board Paper)', 'Board Question Paper PDF')}</option>
                  <option value="pyq">{t(lang, 'PYQ प्रश्न संग्रह PDF (PYQ Set)', 'PYQ Collection PDF')}</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्नपत्र शीर्षक *', 'Paper Title *')}</span>
                <input
                  type="text"
                  required
                  maxLength={250}
                  value={paperTitle}
                  onChange={(e) => setPaperTitle(e.target.value)}
                  placeholder={t(lang, 'जैसे: विज्ञान हाईस्कूल प्रश्नपत्र 2024 (सेट 824 EJ)', 'e.g. Science High School Question Paper 2024 (Set 824 EJ)')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'आधिकारिक पेपर कोड / स्रोत *', 'Official Set Code / Source *')}</span>
                <input
                  type="text"
                  required
                  maxLength={300}
                  value={paperSource}
                  onChange={(e) => setPaperSource(e.target.value)}
                  placeholder={t(lang, 'जैसे: UPMSP High School 2024 Set 824(EJ)', 'e.g. UPMSP High School 2024 Set 824(EJ)')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विवरण (वैकल्पिक)', 'Description (Optional)')}</span>
              <textarea
                rows={2}
                maxLength={2000}
                value={paperDescription}
                onChange={(e) => setPaperDescription(e.target.value)}
                placeholder={t(lang, 'पेपर पैटर्न, कुल अंक (70) या सेट विवरण...', 'Paper pattern, total marks (70), or set notes...')}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'प्रश्नपत्र PDF चुनें (अधिकतम 25 MB) *', 'Select Question Paper PDF (max 25 MB) *')}
              </span>
              <label className="flex min-h-[54px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[#D9A93E]/60 bg-[#071124] px-4 py-3 text-xs text-[#F6DC8C] hover:border-[#E8BE59]">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 shrink-0 text-[#E8BE59]" />
                  <span className="truncate">
                    {paperFile
                      ? `${paperFile.name} (${formatFileSize(paperFile.size)})`
                      : paperEditingId
                        ? t(lang, 'नई PDF बदलें (वैकल्पिक)...', 'Replace existing PDF (optional)...')
                        : t(lang, 'मोबाइल या कंप्यूटर से PDF प्रश्नपत्र चुनें...', 'Tap to choose PDF question paper from mobile or desktop...')}
                  </span>
                </span>
                <input
                  ref={paperInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handleSelectPaperFile(e.target.files?.[0] || null)}
                />
              </label>
              {paperFileError && (
                <p className="text-xs text-rose-300">{paperFileError}</p>
              )}
              {paperUploading && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-[#F6DC8C]">
                    <span>{t(lang, 'प्रश्नपत्र PDF अपलोड हो रहा है...', 'Uploading question paper PDF...')}</span>
                    <span className="font-mono-tabular font-bold">{paperProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#071124]">
                    <div className="h-full bg-[#D9A93E] transition-all" style={{ width: `${paperProgress}%` }} />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">{t(lang, 'प्रकाशन स्थिति', 'Publish Status')}</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaperPublished(true)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      paperPublished ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'प्रकाशित', 'Published')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperPublished(false)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      !paperPublished ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'ड्राफ्ट', 'Draft')}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">{t(lang, 'एक्सेस स्तर', 'Access Tier')}</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaperPremium(false)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      !paperPremium ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'निःशुल्क', 'Free')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperPremium(true)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      paperPremium ? 'bg-[#D9A93E] text-[#071124]' : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, '₹49 प्रीमियम', '₹49 Premium')}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">{t(lang, 'स्टोरेज माध्यम', 'Storage Target')}</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaperStorageProvider('server')}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      paperStorageProvider === 'server' ? 'bg-[#102347] text-[#F6DC8C] border border-[#D9A93E]/50' : 'text-[#959BB0]'
                    }`}
                  >
                    Server
                  </button>
                  <button
                    type="button"
                    disabled={!storageStatus?.enabled || !firebaseAdminLinked}
                    onClick={() => setPaperStorageProvider('firebase')}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold disabled:opacity-40 ${
                      paperStorageProvider === 'firebase' ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50' : 'text-[#959BB0]'
                    }`}
                  >
                    Firebase
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={paperUploading}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                <span>
                  {paperUploading
                    ? t(lang, `अपलोड हो रहा है (${paperProgress}%)...`, `Uploading (${paperProgress}%)...`)
                    : paperEditingId
                      ? t(lang, 'प्रश्नपत्र अपडेट करें', 'Update Question Paper')
                      : t(lang, 'प्रश्नपत्र PDF अपलोड करें', 'Upload Question Paper PDF')}
                </span>
              </button>
            </div>
          </form>

          {/* Uploaded Question Papers List */}
          <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'अपलोड किए गए विषयवार प्रश्नपत्र PDF', 'Uploaded Subject-Wise Question Papers')} ({filteredPapers.length})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paperFilterSubject}
                  onChange={(e) => setPaperFilterSubject(e.target.value as SubjectId | 'all')}
                  className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
                >
                  <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>{t(lang, s.name_hi, s.name_en)}</option>
                  ))}
                </select>
                <select
                  value={paperFilterYear}
                  onChange={(e) => setPaperFilterYear(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-xs text-[#F4F1E8]"
                >
                  <option value="all">{t(lang, 'सभी वर्ष', 'All Years')}</option>
                  {BOARD_PAPER_YEARS.map((yr) => (
                    <option key={yr} value={String(yr)}>{yr}</option>
                  ))}
                </select>
              </div>
            </div>

            {loadingPapers ? (
              <p className="py-6 text-center text-xs text-[#C7C4B8]">
                {t(lang, 'प्रश्नपत्र लोड हो रहे हैं...', 'Loading question papers...')}
              </p>
            ) : filteredPapers.length === 0 ? (
              <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#C7C4B8]">
                {t(lang, 'अभी कोई विषयवार प्रश्नपत्र PDF अपलोड नहीं हुआ है।', 'No subject-wise question paper PDFs uploaded yet.')}
              </p>
            ) : (
              <div className="space-y-3">
                {filteredPapers.map((p) => {
                  const sub = SUBJECT_MAP[p.subject];
                  const isConfirming = confirmDeletePaperId === p.id;
                  return (
                    <div key={p.id} className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-[#959BB0]">
                          <span className="font-bold text-[#E8BE59]">{t(lang, sub.name_hi, sub.name_en)}</span>
                          {p.exam_year && (
                            <>
                              <span>·</span>
                              <span className="font-mono-tabular font-bold text-[#F6DC8C]">{p.exam_year}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-mono-tabular">
                            {p.storage_provider === 'firebase' ? <Cloud className="h-3.5 w-3.5 text-sky-300" /> : <HardDrive className="h-3.5 w-3.5" />}
                            {formatFileSize(p.file_size_bytes)}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {p.created_at?.slice(0, 10)}
                          </span>
                        </div>
                        <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${p.published ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-200'}`}>
                          {p.published ? 'Published' : 'Draft'}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-[#F4F1E8]">{p.title}</p>
                      {p.source && <p className="text-[11px] text-[#959BB0]">{t(lang, 'स्रोत:', 'Source:')} {p.source}</p>}

                      <div className="flex flex-wrap items-center gap-2 border-t border-[#1E3766]/70 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewPdf({
                              filename: p.pdf_filename || '',
                              externalUrl: p.storage_provider === 'firebase' || p.storage_provider === 'supabase' ? p.storage_url : null,
                              title: p.title,
                            })
                          }
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#E8BE59]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{t(lang, 'PDF देखें', 'Preview')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void downloadPdfSecure({
                              filename: p.pdf_filename,
                              externalUrl: p.storage_provider === 'firebase' || p.storage_provider === 'supabase' ? p.storage_url : null,
                              downloadName: p.pdf_original_name || `${p.title}.pdf`,
                            }).catch(() => {});
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#F4F1E8]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t(lang, 'डाउनलोड', 'Download')}</span>
                        </button>
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeletePaper(p)}
                              className="min-h-[34px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white"
                            >
                              {t(lang, 'हटाना पक्का करें', 'Confirm Delete')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePaperId(null)}
                              className="min-h-[34px] rounded-lg border border-[#1E3766] px-2.5 py-1 text-xs text-[#C7C4B8]"
                            >
                              {t(lang, 'रद्द', 'Cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePaperId(p.id)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1 text-xs font-semibold text-rose-300"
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
        </div>
      )}

      {/* =================================================================== */}
      {/* SUBTAB 1: ADD / EDIT / DELETE CHAPTER-WISE PYQ QUESTIONS            */}
      {/* =================================================================== */}
      {subTab === 'questions' && (
        <div className="space-y-8">
          {/* Add / Edit PYQ Form */}
          <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[#F4F1E8]">
                  <PlusCircle className="h-5 w-5 text-[#E8BE59]" />
                  <span>
                    {editingId
                      ? t(lang, `PYQ प्रश्न #${editingId} संपादित करें`, `Edit PYQ Question #${editingId}`)
                      : t(lang, 'नया PYQ प्रश्न जोड़ें (2016–2026)', 'Add New Verified PYQ Question (2016–2026)')}
                  </span>
                </h2>
                <p className="mt-1 text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'डेटा SQLite + Firebase Firestore (`pyqQuestions`) में स्थायी रूप से सेव होता है। केवल प्रमाणित वास्तविक बोर्ड प्रश्न को ही Verified Actual PYQ चिह्नित करें।',
                    'Saved permanently to SQLite + Firebase Firestore (`pyqQuestions`). Mark Verified Actual PYQ only for authentic past board questions.'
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

            {/* Row 1: Subject, Source Year, Question Type, Marks (with 1, 2, 3, 5 Quick Presets) */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'विषय चुनें *', 'Subject *')}</span>
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value as SubjectId);
                    setChapterId('');
                    setCustomChapter('');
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
                  {t(lang, 'मुख्य स्रोत वर्ष (2016–2026) *', 'Primary Source Year (2016–2026) *')}
                </span>
                <select
                  value={year}
                  onChange={(e) => {
                    const nextYear = e.target.value;
                    setYear(nextYear);
                    const yNum = Number(nextYear);
                    setRepeatedYears((prev) => (prev.includes(yNum) ? prev : [...prev, yNum].sort((a, b) => b - a)));
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  {BOARD_PAPER_YEARS.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्न का प्रकार *', 'Question Type *')}</span>
                <select
                  value={questionType}
                  onChange={(e) => {
                    const nextType = e.target.value as PyqQuestionType;
                    setQuestionType(nextType);
                    if (nextType === 'mcq' && !['A', 'B', 'C', 'D'].includes(correctAnswer)) {
                      setCorrectAnswer('A');
                      setMarks('1');
                    } else if (nextType !== 'mcq' && ['A', 'B', 'C', 'D'].includes(correctAnswer)) {
                      setCorrectAnswer('');
                    }
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                >
                  {QUESTION_TYPES.map((qt) => (
                    <option key={qt.id} value={qt.id}>
                      {t(lang, qt.hi, qt.en)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अंक (1, 2, 3, 4, 5 अंक) *', 'Marks (1, 2, 3, 4, 5) *')}</span>
                <div className="flex items-center gap-1">
                  {STANDARD_MARKS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMarks(String(m))}
                      className={`min-h-[44px] flex-1 rounded-xl border font-mono-tabular text-xs font-bold transition-colors ${
                        marks === String(m)
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#071124] text-[#E6E2D6] hover:border-[#D9A93E]/60'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={marks}
                    aria-label={t(lang, 'कस्टम अंक', 'Custom Marks')}
                    onChange={(e) => setMarks(e.target.value)}
                    className="min-h-[44px] w-12 rounded-xl border border-[#1E3766] bg-[#071124] px-1.5 text-center font-mono-tabular text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Repeated Years Selector (Verified Official Papers ONLY · 2016–2026) */}
            <div className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#F6DC8C]">
                  <Repeat className="h-3.5 w-3.5 text-[#E8BE59]" />
                  <span>
                    {t(
                      lang,
                      'किन-किन सत्यापित वर्षों में यह प्रश्न पूछा गया (केवल Verified पेपर · 2016–2025)',
                      'Verified Years This Question Appeared (Verified Papers Only · 2016–2025)'
                    )}
                  </span>
                </span>
                <span className="rounded-md bg-[#162C54] px-2.5 py-0.5 font-mono-tabular text-[11px] font-bold text-[#E8BE59]">
                  {verified && effectiveRepeatedYears.length > 1
                    ? t(lang, `${effectiveRepeatedYears.length} बार पूछा गया`, `Repeated ${effectiveRepeatedYears.length}×`)
                    : t(lang, '1 वर्ष (मुख्य वर्ष)', '1 Year (Primary)')}
                </span>
              </div>
              {!verified ? (
                <p className="text-[11px] text-[#959BB0]">
                  {t(
                    lang,
                    'पुनरावृत्ति गणना केवल "सत्यापित Actual PYQ" प्रश्नों के लिए सक्रिय होती है। अभ्यास प्रश्नों पर पुनरावृत्ति वर्ष नहीं जोड़े जाते।',
                    'Repeated-question counts are restricted to Verified Actual PYQ papers only. Switch classification to "Verified Actual PYQ" to record verified repeated years.'
                  )}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {BOARD_PAPER_YEARS.map((yr) => {
                    const isPrimary = String(yr) === year;
                    const selected = effectiveRepeatedYears.includes(yr);
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => toggleRepeatedYear(yr)}
                        title={isPrimary ? t(lang, 'मुख्य स्रोत वर्ष', 'Primary source year') : undefined}
                        className={`min-h-[34px] rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-semibold transition-colors ${
                          isPrimary
                          ? 'bg-[#D9A93E] text-[#071124] ring-1 ring-[#F6DC8C]'
                          : selected
                            ? 'border border-emerald-500/60 bg-emerald-950/50 text-emerald-200'
                            : 'border border-[#1E3766] bg-[#0B1830] text-[#959BB0] hover:text-white'
                      }`}
                    >
                      {yr}
                      {isPrimary ? ' ★' : ''}
                    </button>
                  );
                })}
                </div>
              )}
            </div>

            {/* Row 2: Official Chapter Selector + Custom Chapter Label + Question Number */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'अध्याय चुनें (UP Board 2026-27 पाठ्यक्रम)', 'Select Chapter (Official Syllabus)')}
                </span>
                <select
                  value={chapterId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setChapterId(cid);
                    const found = subjectChapters.find((c) => String(c.id) === cid);
                    if (found) setCustomChapter(found.title_hi);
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
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'अध्याय का नाम *', 'Chapter Name *')}
                </span>
                <input
                  type="text"
                  required
                  maxLength={250}
                  value={customChapter}
                  onChange={(e) => setCustomChapter(e.target.value)}
                  placeholder={t(lang, 'जैसे: मित्रता / रासायनिक अभिक्रियाएँ', 'e.g. Chemical Reactions / Trigonometry')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'प्रश्न क्रमांक (Question Number)', 'Question Number (e.g. Q.1, Q.2(a))')}
                </span>
                <input
                  type="text"
                  maxLength={40}
                  value={questionNumber}
                  onChange={(e) => setQuestionNumber(e.target.value)}
                  placeholder={t(lang, 'जैसे: Q.1, Q.2(a), प्रश्न 3', 'e.g. Q.1, Q.2(a), Q.5')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>
            </div>

            {/* Row 3: Full Question (Primary Hindi + Optional Bilingual English) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'प्रश्न का पूरा विवरण (Hindi / Primary Question) *', 'Complete Question Text (Primary) *')}
                </span>
                <textarea
                  rows={3}
                  required
                  maxLength={10000}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder={t(lang, 'यहाँ पूरा सत्यापित प्रश्न लिखें...', 'Enter the complete verified question text here...')}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'English प्रश्न (वैकल्पिक — द्विभाषी सहायता)', 'English Question Text (Optional Bilingual)')}
                </span>
                <textarea
                  rows={3}
                  maxLength={10000}
                  value={questionEn}
                  onChange={(e) => setQuestionEn(e.target.value)}
                  placeholder="Optional English version of this question..."
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>
            </div>

            {/* Row 4: MCQ Options OR Subjective Correct Answer */}
            {questionType === 'mcq' ? (
              <div className="space-y-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                <p className="text-xs font-bold text-[#E8BE59]">
                  {t(lang, 'MCQ के चारों विकल्प (Options A, B, C, D) *', 'Four MCQ Options (A, B, C, D) *')}
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    maxLength={500}
                    value={optionA}
                    onChange={(e) => setOptionA(e.target.value)}
                    placeholder={t(lang, 'विकल्प A', 'Option A')}
                    className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    maxLength={500}
                    value={optionB}
                    onChange={(e) => setOptionB(e.target.value)}
                    placeholder={t(lang, 'विकल्प B', 'Option B')}
                    className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    maxLength={500}
                    value={optionC}
                    onChange={(e) => setOptionC(e.target.value)}
                    placeholder={t(lang, 'विकल्प C', 'Option C')}
                    className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    maxLength={500}
                    value={optionD}
                    onChange={(e) => setOptionD(e.target.value)}
                    placeholder={t(lang, 'विकल्प D', 'Option D')}
                    className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'सही उत्तर चुनें (Correct Option) *', 'Select Correct Answer *')}
                  </span>
                  <select
                    value={correctAnswer}
                    onChange={(e) => setCorrectAnswer(e.target.value)}
                    className="min-h-[42px] w-full max-w-xs rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm font-bold text-[#F6DC8C] focus:border-[#D9A93E] focus:outline-none"
                  >
                    <option value="A">{t(lang, 'विकल्प A सही है', 'Option A')}</option>
                    <option value="B">{t(lang, 'विकल्प B सही है', 'Option B')}</option>
                    <option value="C">{t(lang, 'विकल्प C सही है', 'Option C')}</option>
                    <option value="D">{t(lang, 'विकल्प D सही है', 'Option D')}</option>
                  </select>
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'सही उत्तर (Correct Answer — Primary) *', 'Correct Answer (Primary) *')}
                  </span>
                  <textarea
                    rows={3}
                    required
                    maxLength={10000}
                    value={correctAnswer}
                    onChange={(e) => setCorrectAnswer(e.target.value)}
                    placeholder={t(lang, 'सटीक बोर्ड-स्तरीय उत्तर लिखें...', 'Write the exact board-standard answer...')}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[#C7C4B8]">
                    {t(lang, 'English सही उत्तर (वैकल्पिक)', 'English Correct Answer (Optional)')}
                  </span>
                  <textarea
                    rows={3}
                    maxLength={10000}
                    value={answerEn}
                    onChange={(e) => setAnswerEn(e.target.value)}
                    placeholder="Optional English version of the correct answer..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>
              </div>
            )}

            {/* Row 5: Subject-Adaptive Step-by-Step Solution (Maths) / Scientific Explanation (Science) / Easy Answer Guide */}
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#F6DC8C]">
                {subject === 'maths'
                  ? t(
                      lang,
                      'गणित चरण-दर-चरण हल (Step-by-Step Maths Solution — प्रत्येक चरण नई पंक्ति में लिखें)',
                      'Mathematics Step-by-Step Solution (Write each step on a new line)'
                    )
                  : subject === 'science'
                    ? t(
                        lang,
                        'विज्ञान सिद्धांत / समीकरण एवं वैज्ञानिक व्याख्या (Science Conceptual Explanation)',
                        'Science Principle, Formula & Scientific Explanation'
                      )
                    : t(
                        lang,
                        'सरल भाषा में मुख्य बिंदु / उत्तर मार्गदर्शिका (Easy-to-Understand Answer Points)',
                        'Easy-to-Understand Answer Guide & Key Exam Points'
                      )}
              </span>
              <textarea
                rows={4}
                maxLength={15000}
                value={solutionSteps}
                onChange={(e) => setSolutionSteps(e.target.value)}
                placeholder={
                  subject === 'maths'
                    ? t(
                        lang,
                        'Step 1: दिया गया समीकरण लिखें...\nStep 2: सूत्र लागू करें...\nStep 3: हल करके अंतिम मान प्राप्त करें...',
                        'Step 1: Write the given equation...\nStep 2: Apply the formula...\nStep 3: Simplify to find final value...'
                      )
                    : subject === 'science'
                      ? t(
                          lang,
                          'नियम / सिद्धांत, संतुलित रासायनिक समीकरण या सूत्र और कारण सरल भाषा में लिखें...',
                          'Write scientific principle, balanced chemical equation/formula, and clear reasoning...'
                        )
                      : t(
                          lang,
                          'परीक्षा में पूरे अंक पाने के लिए सरल भाषा में मुख्य बिंदु लिखें...',
                          'Write easy-to-understand key points for scoring full board marks...'
                        )
                }
                className="w-full rounded-xl border border-[#D9A93E]/35 bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              />
            </label>

            {/* Row 5b: Additional Detailed Explanation (Hindi + Optional English) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'आसान भाषा में विस्तृत व्याख्या (Detailed Explanation — Hindi/Primary)', 'Detailed Explanation (Primary)')}
                </span>
                <textarea
                  rows={3}
                  maxLength={15000}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder={t(
                    lang,
                    'अतिरिक्त सरल व्याख्या या परीक्षा टिप्स लिखें...',
                    'Write clear explanation or exam tips in simple language...'
                  )}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'English विस्तृत व्याख्या (वैकल्पिक)', 'English Explanation / Notes (Optional)')}
                </span>
                <textarea
                  rows={3}
                  maxLength={15000}
                  value={explanationEn}
                  onChange={(e) => setExplanationEn(e.target.value)}
                  placeholder="Optional English explanation or solution notes..."
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>
            </div>

            {/* Row 6: Source & Optional Question PDF Attachment (up to 25 MB) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(
                    lang,
                    verified
                      ? 'आधिकारिक पेपर स्रोत (Source — Actual PYQ के लिए अनिवार्य) *'
                      : 'स्रोत / संदर्भ (वैकल्पिक)',
                    verified ? 'Official Exam Paper Source (Required for Actual PYQ) *' : 'Source / Reference (Optional)'
                  )}
                </span>
                <input
                  type="text"
                  required={verified}
                  maxLength={300}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder={t(
                    lang,
                    'जैसे: UPMSP High School Exam 2024 Set 801(DA) Q.4',
                    'e.g. UPMSP High School Exam 2024 Set 801(DA) Q.4'
                  )}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'संबंधित प्रश्नपत्र PDF संलग्न करें (वैकल्पिक · अधिकतम 25 MB)', 'Attach Question Paper PDF (Optional · max 25 MB)')}
                </span>
                <div className="flex items-center gap-2">
                  <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/50 bg-[#071124] px-3.5 text-xs text-[#F6DC8C] hover:border-[#E8BE59]">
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
                      onChange={(e) => void handleSelectQuestionPdf(e.target.files?.[0] || null)}
                    />
                  </label>
                  {pdfFile && (
                    <button
                      type="button"
                      onClick={() => setPdfFile(null)}
                      className="min-h-[44px] rounded-xl border border-[#1E3766] px-3 text-xs text-rose-300 hover:bg-rose-950/40"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Toggle Controls: Authenticity | Answer Verification | Important | Publish | Access */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">
                  {t(lang, 'प्रमाणिकता वर्गीकरण', 'Authenticity Class')}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVerified(true)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      verified ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50' : 'text-[#959BB0]'
                    }`}
                  >
                    Actual PYQ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerified(false);
                      setAnswerVerified(false);
                    }}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      !verified ? 'bg-sky-500/20 text-sky-300 border border-sky-500/50' : 'text-[#959BB0]'
                    }`}
                  >
                    Practice Q
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">
                  {t(lang, 'उत्तर सत्यापन स्थिति', 'Answer Verification')}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={!verified}
                    onClick={() => setAnswerVerified(true)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold disabled:opacity-40 ${
                      verified && answerVerified
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                        : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'सत्यापित', 'Verified')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswerVerified(false)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      !verified || !answerVerified
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                        : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'संदर्भ उत्तर', 'Reference')}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3">
                <p className="text-[11px] font-semibold text-[#959BB0]">
                  {t(lang, 'महत्वपूर्ण अनुभाग', 'Important Section')}
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsImportant(true)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold ${
                      isImportant || questionType === 'important'
                        ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
                        : 'text-[#959BB0]'
                    }`}
                  >
                    ★ {t(lang, 'महत्वपूर्ण', 'Important')}
                  </button>
                  <button
                    type="button"
                    disabled={questionType === 'important'}
                    onClick={() => setIsImportant(false)}
                    className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold disabled:opacity-40 ${
                      !isImportant && questionType !== 'important'
                        ? 'bg-[#102347] text-[#C7C4B8] border border-[#1E3766]'
                        : 'text-[#959BB0]'
                    }`}
                  >
                    {t(lang, 'सामान्य', 'Standard')}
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
                      !published ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'text-[#959BB0]'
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
                      !isPremium ? 'bg-[#102347] text-[#F6DC8C] border border-[#D9A93E]/50' : 'text-[#959BB0]'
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

            {/* Ownership & Verification Confirmation */}
            <label className="flex items-start gap-2.5 rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs text-[#C7C4B8] cursor-pointer">
              <input
                type="checkbox"
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#D9A93E]"
              />
              <span>
                {t(
                  lang,
                  'मैं पुष्टि करता/करती हूँ कि यह प्रश्न सत्यापित स्रोत से लिया गया है और हमारे पास इस सामग्री को प्रकाशित करने का अधिकार / अनुमति है।',
                  'I confirm this question is verified from an authentic source and that we own or have permission to publish this content.'
                )}
              </span>
            </label>

            <div className="flex justify-end pt-1">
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
                      ? t(lang, 'PYQ अपडेट करें', 'Update PYQ')
                      : t(lang, 'PYQ सुरक्षित सहेजें', 'Save PYQ Permanently')}
                </span>
              </button>
            </div>
          </form>

          {/* Existing PYQs List with Publish/Unpublish, Edit, Delete */}
          <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#F4F1E8]">
                  {t(lang, 'सभी 2016–2026 PYQ प्रश्न प्रबंधित करें', 'Manage All 2016–2026 PYQ Questions')} ({filteredPyqs.length})
                </h3>
                <p className="text-xs text-[#959BB0]">
                  {t(lang, 'छात्र केवल Published प्रश्न देख सकते हैं। यहाँ से तुरंत Publish/Unpublish, Edit या Delete करें।', 'Students only see Published items. Toggle Publish/Unpublish, Edit, or Delete below.')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t(lang, 'प्रश्न, अध्याय या स्रोत खोजें...', 'Search question, chapter, source...')}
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

              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              >
                <option value="all">{t(lang, 'सभी वर्ष (2016–2026)', 'All Years (2016–2026)')}</option>
                {BOARD_PAPER_YEARS.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>

              <select
                value={filterMarks}
                onChange={(e) => setFilterMarks(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 font-mono-tabular text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              >
                <option value="all">{t(lang, 'सभी अंक (All Marks)', 'All Marks')}</option>
                {STANDARD_MARKS.map((m) => (
                  <option key={m} value={String(m)}>
                    {m} {t(lang, 'अंक', m === 1 ? 'Mark' : 'Marks')}
                  </option>
                ))}
              </select>
            </div>

            {loading ? (
              <p className="py-8 text-center text-xs text-[#C7C4B8]">
                {t(lang, 'PYQ सूची लोड हो रही है...', 'Loading PYQ records...')}
              </p>
            ) : filteredPyqs.length === 0 ? (
              <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-8 text-center text-xs text-[#C7C4B8]">
                {t(
                  lang,
                  'अभी कोई PYQ प्रश्न नहीं जोड़ा गया है। ऊपर दिए फॉर्म से पहला सत्यापित PYQ जोड़ें।',
                  'No PYQ questions added yet. Use the form above to add your first verified PYQ.'
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPyqs.map((item) => {
                  const sub = SUBJECT_MAP[item.subject];
                  const isConfirmingDel = confirmDeleteId === item.id;
                  const rYears = item.repeatedYears?.length ? item.repeatedYears : [item.year];
                  const rCount = Math.max(1, item.repeatCount || rYears.length);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-[#959BB0]">
                          <span className="font-mono-tabular font-bold text-[#E8BE59]">#{item.id}</span>
                          {item.questionNumber && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#162C54] px-2 py-0.5 font-mono-tabular font-bold text-[#F6DC8C]">
                              <Hash className="h-3 w-3 text-[#E8BE59]" />
                              {item.questionNumber}
                            </span>
                          )}
                          <span className="font-semibold text-[#F4F1E8]">{t(lang, sub.name_hi, sub.name_en)}</span>
                          <span>·</span>
                          <span className="font-mono-tabular font-bold text-[#F6DC8C]">
                            {t(lang, `स्रोत वर्ष ${item.year}`, `Source ${item.year}`)}
                          </span>
                          <span>·</span>
                          <span>{item.chapter}</span>
                          <span>·</span>
                          <span>{item.questionType.toUpperCase()}</span>
                          <span>·</span>
                          <span className="font-mono-tabular font-semibold text-[#F6DC8C]">
                            {item.marks} {t(lang, 'अंक', item.marks === 1 ? 'Mark' : 'Marks')}
                          </span>
                          {item.isImportant && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                              <Star className="h-3 w-3 fill-amber-300 text-amber-300" /> Important
                            </span>
                          )}
                          {item.verified && rCount >= 2 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-200">
                              <Repeat className="h-3 w-3" />
                              {rCount}× ({rYears.join(', ')})
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {item.verified ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" /> Actual PYQ
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-sky-950/60 px-2 py-0.5 font-semibold text-sky-300">
                              <Sparkles className="h-3 w-3" /> Practice Q
                            </span>
                          )}
                          {item.verified && item.answerVerified && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-200">
                              ✓ Verified Ans
                            </span>
                          )}
                          <span
                            className={`rounded-md px-2 py-0.5 font-semibold ${
                              item.published
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-200'
                            }`}
                          >
                            {item.published ? 'Published' : 'Unpublished'}
                          </span>
                          <span className="rounded-md bg-[#0B1830] px-2 py-0.5 text-[#C7C4B8]">
                            {item.is_premium ? 'Premium' : 'Free'}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm font-semibold text-[#F4F1E8] line-clamp-2">{item.question}</p>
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
                            {item.published
                              ? t(lang, 'Unpublish करें', 'Unpublish')
                              : t(lang, 'Publish करें', 'Publish')}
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

                        {(item.pdf_filename || item.storage_url) && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewPdf({
                                filename: item.pdf_filename || '',
                                externalUrl: item.storage_provider === 'firebase' || item.storage_provider === 'supabase' ? item.storage_url : null,
                                title: `${t(lang, sub.name_hi, sub.name_en)} ${item.year} · ${item.chapter}`,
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
        </div>
      )}
    </div>
  );
}
