import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChapterItem,
  DifficultyLevel,
  Language,
  OnlineTestCategory,
  OnlineTestItem,
  OnlineTestQuestion,
  SubjectId,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  deleteOnlineTestFromFirestore,
  syncOnlineTestAnswerKeyToFirestore,
  syncOnlineTestToFirestore,
} from '../lib/firestoreSync.ts';
import {
  ONLINE_TEST_CATEGORIES,
  getOnlineTestCategoryLabel,
  getOnlineTestDifficultyBadge,
} from './OnlineTestSeriesSection.tsx';

interface Props {
  lang: Language;
  allChapters: ChapterItem[];
  firebaseAdminLinked: boolean;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
  onContentChanged: () => void;
}

export function AdminOnlineTestsManager({
  lang,
  allChapters,
  firebaseAdminLinked,
  onFeedback,
  onContentChanged,
}: Props) {
  const [tests, setTests] = useState<OnlineTestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingTest, setSavingTest] = useState(false);

  // Filters
  const [filterSubject, setFilterSubject] = useState<SubjectId | 'all' | 'any'>('any');
  const [filterCategory, setFilterCategory] = useState<OnlineTestCategory | 'all'>('all');
  const [filterDifficulty, setFilterDifficulty] = useState<'all' | DifficultyLevel>('all');
  const [searchText, setSearchText] = useState('');
  const [confirmDeleteTestId, setConfirmDeleteTestId] = useState<number | null>(null);

  // Test Create / Edit Form
  const [editingTestId, setEditingTestId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState<SubjectId | 'all'>('hindi');
  const [chapterId, setChapterId] = useState<string>('');
  const [chapterLabel, setChapterLabel] = useState('');
  const [category, setCategory] = useState<OnlineTestCategory>('chapter_wise');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [totalMarks, setTotalMarks] = useState('20');
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [negativePenalty, setNegativePenalty] = useState('0.25');
  const [source, setSource] = useState('');
  const [verified, setVerified] = useState(false);
  const [published, setPublished] = useState(true);
  const [isPremium, setIsPremium] = useState(false);

  // Question Manager State
  const [activeQuestionTestId, setActiveQuestionTestId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<OnlineTestQuestion[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);
  const [confirmDeleteQId, setConfirmDeleteQId] = useState<number | null>(null);

  const [qSubject, setQSubject] = useState<SubjectId>('hindi');
  const [qDifficulty, setQDifficulty] = useState<DifficultyLevel>('medium');
  const [qText, setQText] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [qMarks, setQMarks] = useState('1');
  const [qExplanation, setQExplanation] = useState('');
  const [qSource, setQSource] = useState('');
  const [qVerifiedPyq, setQVerifiedPyq] = useState(false);

  const subjectChapters = useMemo(() => {
    if (subject === 'all') return [];
    return allChapters.filter((c) => c.subject_id === subject);
  }, [allChapters, subject]);

  const activeQuestionTest = useMemo(
    () => tests.find((item) => item.id === activeQuestionTestId) || null,
    [tests, activeQuestionTestId]
  );

  const loadTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ tests: OnlineTestItem[] }>('/api/admin/online-tests');
      setTests(res.tests || []);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'ऑनलाइन टेस्ट लोड नहीं हो सके।', 'Failed to load online tests.'),
      });
    } finally {
      setLoading(false);
    }
  }, [lang, onFeedback]);

  useEffect(() => {
    void loadTests();
  }, [loadTests]);

  const loadQuestions = useCallback(
    async (testId: number) => {
      setLoadingQuestions(true);
      try {
        const res = await apiRequest<{ questions: OnlineTestQuestion[] }>(
          `/api/admin/online-tests/${testId}/questions`
        );
        setQuestions(res.questions || []);
      } catch (err: any) {
        onFeedback({
          type: 'error',
          text: err.message || t(lang, 'टेस्ट प्रश्न लोड नहीं हो सके।', 'Failed to load test questions.'),
        });
      } finally {
        setLoadingQuestions(false);
      }
    },
    [lang, onFeedback]
  );

  const syncTestMetaCloud = async (saved: OnlineTestItem) => {
    if (!firebaseAdminLinked) return;
    await syncOnlineTestToFirestore(saved.id, {
      title: saved.title,
      description: saved.description,
      subject: saved.subject,
      chapter: saved.chapter,
      chapterId: saved.chapter_id,
      category: saved.category,
      difficulty: saved.difficulty || 'medium',
      durationMinutes: saved.duration_minutes,
      totalMarks: saved.total_marks,
      questionCount: saved.question_count,
      negativeMarking: saved.negative_marking,
      negativeMarksPerWrong: saved.negative_marks_per_wrong,
      source: saved.source,
      verified: saved.verified,
      published: saved.published,
      isPremium: saved.is_premium === 1,
    }).catch((err: any) => {
      onFeedback({
        type: 'error',
        text: t(
          lang,
          `टेस्ट सर्वर पर सेव हो गया, लेकिन Firebase Firestore सिंक विफल रहा: ${err?.message || 'Permission denied'}`,
          `Test saved on server, but Firebase Firestore sync failed: ${err?.message || 'Permission denied'}`
        ),
      });
    });
  };

  const resetTestForm = () => {
    setEditingTestId(null);
    setTitle('');
    setDescription('');
    setSubject('hindi');
    setChapterId('');
    setChapterLabel('');
    setCategory('chapter_wise');
    setDifficulty('medium');
    setDurationMinutes('30');
    setTotalMarks('20');
    setNegativeMarking(false);
    setNegativePenalty('0.25');
    setSource('');
    setVerified(false);
    setPublished(true);
    setIsPremium(false);
  };

  const startEditTest = (item: OnlineTestItem) => {
    setEditingTestId(item.id);
    setTitle(item.title);
    setDescription(item.description);
    setSubject(item.subject);
    setChapterId(item.chapter_id ? String(item.chapter_id) : '');
    setChapterLabel(item.chapter || '');
    setCategory(item.category);
    setDifficulty(item.difficulty || 'medium');
    setDurationMinutes(String(item.duration_minutes));
    setTotalMarks(String(item.total_marks));
    setNegativeMarking(item.negative_marking);
    setNegativePenalty(String(item.negative_marks_per_wrong || 0.25));
    setSource(item.source || '');
    setVerified(item.verified);
    setPublished(item.published);
    setIsPremium(item.is_premium === 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onFeedback({ type: 'error', text: t(lang, 'टेस्ट का शीर्षक आवश्यक है।', 'Test title is required.') });
      return;
    }
    if (verified && source.trim().length < 3) {
      onFeedback({
        type: 'error',
        text: t(
          lang,
          'सत्यापित बोर्ड/PYQ टेस्ट के लिए आधिकारिक स्रोत (Source) दर्ज करना अनिवार्य है।',
          'Official source is required when marking a test as Verified.'
        ),
      });
      return;
    }

    setSavingTest(true);
    try {
      const selectedChapterObj = subjectChapters.find((c) => String(c.id) === chapterId);
      const finalChapterName =
        chapterLabel.trim() ||
        (selectedChapterObj ? `${selectedChapterObj.chapter_number}. ${selectedChapterObj.title_hi}` : '');

      const payload = {
        title: title.trim(),
        description: description.trim(),
        subject,
        chapter_id: chapterId ? Number(chapterId) : null,
        chapter: finalChapterName,
        category,
        difficulty,
        duration_minutes: Math.max(1, Number(durationMinutes) || 30),
        total_marks: Math.max(1, Number(totalMarks) || 20),
        negative_marking: negativeMarking,
        negative_marks_per_wrong: negativeMarking ? Math.max(0, Number(negativePenalty) || 0) : 0,
        source: source.trim(),
        verified,
        published,
        is_premium: isPremium,
      };

      let savedTest: OnlineTestItem;
      if (editingTestId) {
        const res = await apiRequest<{ test: OnlineTestItem }>(`/api/admin/online-tests/${editingTestId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        savedTest = res.test;
        onFeedback({
          type: 'success',
          text: t(lang, 'ऑनलाइन टेस्ट सफलतापूर्वक अपडेट किया गया।', 'Online test updated successfully.'),
        });
      } else {
        const res = await apiRequest<{ test: OnlineTestItem }>('/api/admin/online-tests', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedTest = res.test;
        onFeedback({
          type: 'success',
          text: t(
            lang,
            'नया ऑनलाइन टेस्ट बनाया गया! अब नीचे से इसमें प्रश्न (MCQ) जोड़ें।',
            'New Online Test created! Now add MCQ questions below.'
          ),
        });
        setActiveQuestionTestId(savedTest.id);
        setQSubject(savedTest.subject === 'all' ? 'hindi' : savedTest.subject);
        setQDifficulty(savedTest.difficulty || 'medium');
        setQuestions([]);
      }

      await syncTestMetaCloud(savedTest);
      resetTestForm();
      await loadTests();
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'टेस्ट सेव करने में त्रुटि आई।', 'Failed to save online test.'),
      });
    } finally {
      setSavingTest(false);
    }
  };

  const handleTogglePublish = async (item: OnlineTestItem) => {
    try {
      const nextPublished = !item.published;
      const res = await apiRequest<{ test: OnlineTestItem }>(`/api/admin/online-tests/${item.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: nextPublished }),
      });
      await syncTestMetaCloud(res.test);
      onFeedback({
        type: 'success',
        text: nextPublished
          ? t(lang, 'टेस्ट छात्रों के लिए प्रकाशित (Published) हो गया।', 'Test published for students.')
          : t(lang, 'टेस्ट को अनपब्लिश (Draft) कर दिया गया।', 'Test unpublished (moved to Draft).'),
      });
      await loadTests();
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'प्रकाशन स्थिति बदलने में त्रुटि।', 'Failed to toggle publish status.'),
      });
    }
  };

  const handleDeleteTest = async (testId: number) => {
    try {
      await apiRequest(`/api/admin/online-tests/${testId}`, { method: 'DELETE' });
      if (firebaseAdminLinked) {
        await deleteOnlineTestFromFirestore(testId).catch(() => {});
      }
      if (activeQuestionTestId === testId) {
        setActiveQuestionTestId(null);
        setQuestions([]);
      }
      if (editingTestId === testId) {
        resetTestForm();
      }
      setConfirmDeleteTestId(null);
      onFeedback({
        type: 'success',
        text: t(lang, 'ऑनलाइन टेस्ट और उसके सभी प्रश्न हटा दिए गए।', 'Online test and its questions deleted.'),
      });
      await loadTests();
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'टेस्ट हटाने में त्रुटि।', 'Failed to delete test.'),
      });
    }
  };

  const openQuestionManager = (item: OnlineTestItem) => {
    setActiveQuestionTestId(item.id);
    const defaultSub = item.subject === 'all' ? 'hindi' : item.subject;
    const defaultDiff = item.difficulty || 'medium';
    setQSubject(defaultSub);
    setQDifficulty(defaultDiff);
    resetQuestionForm(defaultSub, defaultDiff);
    void loadQuestions(item.id);
  };

  const resetQuestionForm = (
    defaultSub: SubjectId = 'hindi',
    defaultDiff: DifficultyLevel = 'medium'
  ) => {
    setEditingQuestionId(null);
    setQSubject(defaultSub);
    setQDifficulty(defaultDiff);
    setQText('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQCorrect('A');
    setQMarks('1');
    setQExplanation('');
    setQSource('');
    setQVerifiedPyq(false);
  };

  const startEditQuestion = (q: OnlineTestQuestion) => {
    setEditingQuestionId(q.id);
    setQSubject(q.subject);
    setQDifficulty(q.difficulty || activeQuestionTest?.difficulty || 'medium');
    setQText(q.question);
    setQOptA(q.options[0] || '');
    setQOptB(q.options[1] || '');
    setQOptC(q.options[2] || '');
    setQOptD(q.options[3] || '');
    setQCorrect(q.correct_option || 'A');
    setQMarks(String(q.marks || 1));
    setQExplanation(q.explanation || '');
    setQSource(q.source || '');
    setQVerifiedPyq(q.is_verified_pyq);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuestionTest) return;
    if (!qText.trim() || !qOptA.trim() || !qOptB.trim() || !qOptC.trim() || !qOptD.trim()) {
      onFeedback({
        type: 'error',
        text: t(lang, 'प्रश्न और चारों विकल्प (A, B, C, D) भरना आवश्यक है।', 'Question and all 4 options (A-D) are required.'),
      });
      return;
    }
    if (qVerifiedPyq && qSource.trim().length < 3) {
      onFeedback({
        type: 'error',
        text: t(
          lang,
          'सत्यापित PYQ प्रश्न के लिए आधिकारिक बोर्ड वर्ष/सेट स्रोत (Source) अनिवार्य है।',
          'Official board exam year/set source is required for verified PYQ questions.'
        ),
      });
      return;
    }

    setSavingQuestion(true);
    try {
      const body = {
        subject: qSubject,
        difficulty: qDifficulty,
        question: qText.trim(),
        option_a: qOptA.trim(),
        option_b: qOptB.trim(),
        option_c: qOptC.trim(),
        option_d: qOptD.trim(),
        correct_option: qCorrect,
        marks: Math.max(0.25, Number(qMarks) || 1),
        explanation: qExplanation.trim(),
        source: qSource.trim(),
        is_verified_pyq: qVerifiedPyq,
      };

      if (editingQuestionId) {
        await apiRequest(`/api/admin/online-tests/${activeQuestionTest.id}/questions/${editingQuestionId}`, {
          method: 'PUT',
          body: JSON.stringify(body),
        });
        onFeedback({
          type: 'success',
          text: t(lang, 'प्रश्न सफलतापूर्वक अपडेट किया गया।', 'Question updated successfully.'),
        });
      } else {
        await apiRequest(`/api/admin/online-tests/${activeQuestionTest.id}/questions`, {
          method: 'POST',
          body: JSON.stringify(body),
        });
        onFeedback({
          type: 'success',
          text: t(lang, 'नया MCQ प्रश्न टेस्ट में जोड़ा गया।', 'New MCQ question added to the test.'),
        });
      }

      resetQuestionForm(
        activeQuestionTest.subject === 'all' ? 'hindi' : activeQuestionTest.subject,
        activeQuestionTest.difficulty || 'medium'
      );
      const [qRes, testsRes] = await Promise.all([
        apiRequest<{ questions: OnlineTestQuestion[] }>(`/api/admin/online-tests/${activeQuestionTest.id}/questions`),
        apiRequest<{ tests: OnlineTestItem[] }>('/api/admin/online-tests'),
      ]);
      const freshQuestions = qRes.questions || [];
      const freshTests = testsRes.tests || [];
      setQuestions(freshQuestions);
      setTests(freshTests);

      const updatedParent = freshTests.find((tItem) => tItem.id === activeQuestionTest.id);
      if (firebaseAdminLinked && updatedParent) {
        await Promise.all([
          syncTestMetaCloud(updatedParent),
          syncOnlineTestAnswerKeyToFirestore(updatedParent.id, freshQuestions).catch(() => {}),
        ]);
      }
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'प्रश्न सेव करने में त्रुटि।', 'Failed to save question.'),
      });
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!activeQuestionTest) return;
    try {
      await apiRequest(`/api/admin/online-tests/${activeQuestionTest.id}/questions/${questionId}`, {
        method: 'DELETE',
      });
      setConfirmDeleteQId(null);
      if (editingQuestionId === questionId) {
        resetQuestionForm(activeQuestionTest.subject === 'all' ? 'hindi' : activeQuestionTest.subject);
      }

      const [qRes, testsRes] = await Promise.all([
        apiRequest<{ questions: OnlineTestQuestion[] }>(`/api/admin/online-tests/${activeQuestionTest.id}/questions`),
        apiRequest<{ tests: OnlineTestItem[] }>('/api/admin/online-tests'),
      ]);
      const freshQuestions = qRes.questions || [];
      const freshTests = testsRes.tests || [];
      setQuestions(freshQuestions);
      setTests(freshTests);

      const updatedParent = freshTests.find((tItem) => tItem.id === activeQuestionTest.id);
      if (firebaseAdminLinked && updatedParent) {
        await Promise.all([
          syncTestMetaCloud(updatedParent),
          syncOnlineTestAnswerKeyToFirestore(updatedParent.id, freshQuestions).catch(() => {}),
        ]);
      }

      onFeedback({
        type: 'success',
        text: t(lang, 'प्रश्न सफलतापूर्वक हटाया गया।', 'Question deleted successfully.'),
      });
      onContentChanged();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'प्रश्न हटाने में त्रुटि।', 'Failed to delete question.'),
      });
    }
  };

  const filteredTests = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tests.filter((item) => {
      if (filterSubject !== 'any' && item.subject !== filterSubject) return false;
      if (filterCategory !== 'all' && item.category !== filterCategory) return false;
      if (filterDifficulty !== 'all' && (item.difficulty || 'medium') !== filterDifficulty) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.chapter} ${item.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tests, filterSubject, filterCategory, filterDifficulty, searchText]);

  const subjectName = (id: SubjectId | 'all') => {
    if (id === 'all') return t(lang, 'सभी 6 विषय (Full Syllabus)', 'All 6 Subjects (Full Syllabus)');
    return t(lang, SUBJECT_MAP[id].name_hi, SUBJECT_MAP[id].name_en);
  };

  return (
    <div className="space-y-8">
      {/* Create / Edit Test Form */}
      <form
        onSubmit={handleSaveTest}
        className="space-y-5 rounded-2xl border border-[#D9A93E]/35 bg-[#0B1830] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
          <div>
            <p className="text-xs font-semibold text-[#E8BE59]">
              {t(lang, 'ऑनलाइन टेस्ट सीरीज़ प्रबंधन (Admin Only)', 'Online Test Series Management (Admin Only)')}
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
              {editingTestId
                ? t(lang, 'ऑनलाइन टेस्ट संपादित करें', 'Edit Online Test')
                : t(lang, 'नया ऑनलाइन टेस्ट / मॉक टेस्ट बनाएँ', 'Create New Online Test / Mock Test')}
            </h2>
          </div>
          {editingTestId && (
            <button
              type="button"
              onClick={resetTestForm}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t(lang, 'रद्द करें', 'Cancel Edit')}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1.5 sm:col-span-2 lg:col-span-2">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'टेस्ट का शीर्षक (Test Title) *', 'Test Title *')}
            </span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(
                lang,
                'उदा. विज्ञान अध्याय 1: रासायनिक अभिक्रियाएँ — लाइव टेस्ट',
                'e.g., Science Chapter 1: Chemical Reactions — Live Test'
              )}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'टेस्ट श्रेणी (6 श्रेणियाँ) *', 'Test Category (6 Categories) *')}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as OnlineTestCategory)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              {ONLINE_TEST_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(lang, `${c.hi} (${c.en})`, `${c.en} (${c.hi})`)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'विषय (6 विषय या फुल सिलेबस) *', 'Subject (6 Subjects or Full Syllabus) *')}
            </span>
            <select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value as SubjectId | 'all');
                setChapterId('');
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="all">{t(lang, 'सभी 6 विषय (Full Syllabus)', 'All 6 Subjects (Full Syllabus)')}</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, `${s.name_hi} (${s.name_en})`, `${s.name_en} (${s.name_hi})`)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'आधिकारिक अध्याय (वैकल्पिक)', 'Official Chapter (Optional)')}
            </span>
            <select
              value={chapterId}
              disabled={subject === 'all'}
              onChange={(e) => {
                setChapterId(e.target.value);
                const found = subjectChapters.find((c) => String(c.id) === e.target.value);
                if (found) setChapterLabel(`${found.chapter_number}. ${found.title_hi}`);
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none disabled:opacity-50"
            >
              <option value="">{t(lang, '— कोई विशिष्ट अध्याय नहीं —', '— No specific chapter —')}</option>
              {subjectChapters.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.chapter_number}. {t(lang, c.title_hi, c.title_en)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'अध्याय / यूनिट लेबल', 'Chapter / Unit Label')}
            </span>
            <input
              type="text"
              value={chapterLabel}
              onChange={(e) => setChapterLabel(e.target.value)}
              placeholder={t(lang, 'जैसे: इकाई 1 / संपूर्ण पाठ्यक्रम', 'e.g., Unit 1 / Full Syllabus')}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'कठिनाई स्तर (Difficulty Level) *', 'Difficulty Level *')}
            </span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            >
              <option value="easy">{t(lang, 'आसान (Easy)', 'Easy')}</option>
              <option value="medium">{t(lang, 'मध्यम (Medium)', 'Medium')}</option>
              <option value="hard">{t(lang, 'कठिन (Hard)', 'Hard')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'समय सीमा (मिनट में) *', 'Timer Duration (Minutes) *')}
            </span>
            <input
              type="number"
              min={1}
              max={300}
              required
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'कुल अंक (Total Marks) *', 'Total Marks *')}
            </span>
            <input
              type="number"
              min={1}
              max={1000}
              step="0.5"
              required
              value={totalMarks}
              onChange={(e) => setTotalMarks(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 font-mono-tabular text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'नेगेटिव मार्किंग (Negative Marking)', 'Negative Marking')}
            </span>
            <div className="flex items-center gap-2">
              <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]">
                <input
                  type="checkbox"
                  checked={negativeMarking}
                  onChange={(e) => setNegativeMarking(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A93E]"
                />
                <span>{t(lang, 'सक्रिय करें', 'Enable')}</span>
              </label>
              {negativeMarking && (
                <input
                  type="number"
                  min={0.05}
                  max={10}
                  step="0.05"
                  value={negativePenalty}
                  onChange={(e) => setNegativePenalty(e.target.value)}
                  title={t(lang, 'प्रति गलत उत्तर कटौती', 'Marks deducted per wrong answer')}
                  className="min-h-[44px] w-24 rounded-xl border border-rose-500/50 bg-[#071124] px-3 font-mono-tabular text-sm text-rose-200 focus:border-[#D9A93E] focus:outline-none"
                />
              )}
            </div>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#C7C4B8]">
            {t(lang, 'टेस्ट निर्देश / संक्षिप्त विवरण', 'Test Instructions / Short Description')}
          </span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              lang,
              'छात्रों के लिए महत्वपूर्ण परीक्षा निर्देश या पाठ्यक्रम विवरण...',
              'Exam instructions or syllabus scope for students...'
            )}
            className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          />
        </label>

        {/* Authenticity, Publish & Premium Controls */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F1E8]">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
              className="h-4 w-4 accent-emerald-400"
            />
            <span>{t(lang, 'सत्यापित बोर्ड/PYQ टेस्ट (Source अनिवार्य)', 'Verified Board/PYQ Test')}</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F1E8]">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span>{t(lang, 'तुरंत प्रकाशित करें (Published)', 'Publish Immediately')}</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F1E8]">
            <input
              type="checkbox"
              checked={isPremium}
              onChange={(e) => setIsPremium(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span>{t(lang, '₹199 प्रीमियम सदस्यता लॉक', '₹199 Premium Only')}</span>
          </label>

          <input
            type="text"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={
              verified
                ? t(lang, 'आधिकारिक स्रोत * (जैसे UPMSP 2025 Set 824)', 'Official Source * (e.g. UPMSP 2025)')
                : t(lang, 'स्रोत / संदर्भ (वैकल्पिक)', 'Source / Reference (optional)')
            }
            className="min-h-[38px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={savingTest}
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
        >
          <PlusCircle className="h-4 w-4" />
          <span>
            {savingTest
              ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
              : editingTestId
                ? t(lang, 'टेस्ट अपडेट करें', 'Update Test')
                : t(lang, 'टेस्ट बनाएँ व सेव करें', 'Create & Save Test')}
          </span>
        </button>
      </form>

      {/* Active Test Question Bank Manager */}
      {activeQuestionTest && (
        <div className="space-y-5 rounded-2xl border-2 border-[#D9A93E]/55 bg-[#0B1830] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
            <div>
              <p className="text-xs font-semibold text-[#E8BE59]">
                {t(lang, 'प्रश्न प्रबंधन (Add / Edit / Delete Questions)', 'Question Bank Manager')} ·{' '}
                {getOnlineTestCategoryLabel(activeQuestionTest.category, lang)}
              </p>
              <h3 className="mt-0.5 text-lg font-bold text-[#F4F1E8]">
                {activeQuestionTest.title} ({questions.length} {t(lang, 'प्रश्न', 'Questions')} ·{' '}
                {activeQuestionTest.total_marks} {t(lang, 'अंक', 'Marks')})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveQuestionTestId(null);
                setQuestions([]);
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-4 w-4" />
              <span>{t(lang, 'बंद करें', 'Close Questions')}</span>
            </button>
          </div>

          {/* Add / Edit Question Form */}
          <form onSubmit={handleSaveQuestion} className="space-y-4 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-[#E8BE59]">
                {editingQuestionId
                  ? t(lang, 'MCQ प्रश्न संपादित करें', 'Edit MCQ Question')
                  : t(lang, 'नया MCQ प्रश्न जोड़ें (4 विकल्प + सही उत्तर + व्याख्या)', 'Add New MCQ Question (4 Options + Correct Answer + Explanation)')}
              </h4>
              {editingQuestionId && (
                <button
                  type="button"
                  onClick={() =>
                    resetQuestionForm(activeQuestionTest.subject === 'all' ? 'hindi' : activeQuestionTest.subject)
                  }
                  className="text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  {t(lang, 'संपादन रद्द करें', 'Cancel Edit')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्न का विषय', 'Question Subject')}</span>
                <select
                  value={qSubject}
                  onChange={(e) => setQSubject(e.target.value as SubjectId)}
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                >
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(lang, s.name_hi, s.name_en)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#C7C4B8]">
                  {t(lang, 'कठिनाई स्तर (Difficulty) *', 'Difficulty Level *')}
                </span>
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as DifficultyLevel)}
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                >
                  <option value="easy">{t(lang, 'आसान (Easy)', 'Easy')}</option>
                  <option value="medium">{t(lang, 'मध्यम (Medium)', 'Medium')}</option>
                  <option value="hard">{t(lang, 'कठिन (Hard)', 'Hard')}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'सही उत्तर (Correct Option) *', 'Correct Option *')}</span>
                <select
                  value={qCorrect}
                  onChange={(e) => setQCorrect(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="min-h-[42px] w-full rounded-xl border border-emerald-500/40 bg-[#0B1830] px-3 font-mono-tabular text-xs font-bold text-emerald-300"
                >
                  <option value="A">Option A</option>
                  <option value="B">Option B</option>
                  <option value="C">Option C</option>
                  <option value="D">Option D</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'अंक (Marks) *', 'Marks *')}</span>
                <input
                  type="number"
                  min={0.25}
                  max={100}
                  step="0.25"
                  required
                  value={qMarks}
                  onChange={(e) => setQMarks(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 font-mono-tabular text-xs text-[#F4F1E8]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#C7C4B8]">{t(lang, 'प्रश्न लिखें *', 'Question Text *')}</span>
              <textarea
                rows={2}
                required
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder={t(lang, 'स्पष्ट और सटीक बहुविकल्पीय प्रश्न दर्ज करें...', 'Enter clear multiple-choice question...')}
                className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-2 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { key: 'A', val: qOptA, setter: setQOptA },
                { key: 'B', val: qOptB, setter: setQOptB },
                { key: 'C', val: qOptC, setter: setQOptC },
                { key: 'D', val: qOptD, setter: setQOptD },
              ].map((opt) => (
                <label key={opt.key} className="space-y-1">
                  <span className="text-xs font-semibold text-[#E8BE59]">
                    {t(lang, `विकल्प ${opt.key} *`, `Option ${opt.key} *`)}
                  </span>
                  <input
                    type="text"
                    required
                    value={opt.val}
                    onChange={(e) => opt.setter(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
                  />
                </label>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'विस्तृत उत्तर व्याख्या (केवल सबमिट के बाद छात्रों को दिखेगी)', 'Detailed Answer Explanation (revealed only after submission)')}
              </span>
              <textarea
                rows={2}
                value={qExplanation}
                onChange={(e) => setQExplanation(e.target.value)}
                placeholder={t(lang, 'सही उत्तर क्यों सही है, आसान भाषा में समझाएँ...', 'Explain clearly why the correct option is right...')}
                className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 py-2 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F1E8]">
                <input
                  type="checkbox"
                  checked={qVerifiedPyq}
                  onChange={(e) => setQVerifiedPyq(e.target.checked)}
                  className="h-4 w-4 accent-emerald-400"
                />
                <span>{t(lang, 'सत्यापित बोर्ड PYQ प्रश्न है', 'Verified Official Board PYQ')}</span>
              </label>

              <input
                type="text"
                value={qSource}
                onChange={(e) => setQSource(e.target.value)}
                placeholder={
                  qVerifiedPyq
                    ? t(lang, 'बोर्ड परीक्षा वर्ष व सेट * (जैसे UP Board 2024 Set 824-EK)', 'Board Exam Year & Set *')
                    : t(lang, 'स्रोत (वैकल्पिक)', 'Source (optional)')
                }
                className="min-h-[38px] flex-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
              />

              <button
                type="submit"
                disabled={savingQuestion}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {savingQuestion
                    ? t(lang, 'सेव हो रहा है...', 'Saving...')
                    : editingQuestionId
                      ? t(lang, 'प्रश्न अपडेट करें', 'Update Question')
                      : t(lang, 'प्रश्न जोड़ें', 'Add Question')}
                </span>
              </button>
            </div>
          </form>

          {/* Existing Questions List */}
          {loadingQuestions ? (
            <p className="py-4 text-center text-xs text-[#C7C4B8]">{t(lang, 'प्रश्न लोड हो रहे हैं...', 'Loading questions...')}</p>
          ) : questions.length === 0 ? (
            <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#C7C4B8]">
              {t(lang, 'इस टेस्ट में अभी कोई प्रश्न नहीं है। ऊपर दिए फ़ॉर्म से पहला MCQ जोड़ें।', 'No questions in this test yet. Add your first MCQ above.')}
            </p>
          ) : (
            <div className="space-y-3">
              {questions.map((q, idx) => (
                <div key={q.id} className="rounded-xl border border-[#1E3766] bg-[#071124] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono-tabular font-bold text-[#E8BE59]">Q{idx + 1}</span>
                        <span className="text-[#959BB0]">· {t(lang, SUBJECT_MAP[q.subject].name_hi, SUBJECT_MAP[q.subject].name_en)}</span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            getOnlineTestDifficultyBadge(q.difficulty || activeQuestionTest.difficulty || 'medium', lang).cls
                          }`}
                        >
                          {getOnlineTestDifficultyBadge(q.difficulty || activeQuestionTest.difficulty || 'medium', lang).label}
                        </span>
                        <span className="font-mono-tabular text-emerald-300">
                          {t(lang, `सही: ${q.correct_option}`, `Correct: ${q.correct_option}`)} · +{q.marks}
                        </span>
                        {q.is_verified_pyq && (
                          <span className="rounded bg-emerald-950/60 px-1.5 py-0.5 font-semibold text-emerald-300">
                            Verified PYQ
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#F4F1E8]">{q.question}</p>
                      <div className="mt-1 grid grid-cols-1 gap-1 text-xs text-[#C7C4B8] sm:grid-cols-2">
                        <span>A. {q.options[0]}</span>
                        <span>B. {q.options[1]}</span>
                        <span>C. {q.options[2]}</span>
                        <span>D. {q.options[3]}</span>
                      </div>
                      {q.explanation && (
                        <p className="mt-1 text-[11px] text-[#959BB0]">
                          <strong className="text-[#E8BE59]">{t(lang, 'व्याख्या:', 'Exp:')}</strong> {q.explanation}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditQuestion(q)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'संपादित', 'Edit')}</span>
                      </button>

                      {confirmDeleteQId === q.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleDeleteQuestion(q.id)}
                            className="min-h-[34px] rounded-lg bg-rose-600 px-2.5 text-xs font-bold text-white"
                          >
                            {t(lang, 'हटाएँ', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteQId(null)}
                            className="min-h-[34px] rounded-lg border border-[#1E3766] px-2 text-xs text-[#C7C4B8]"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQId(q.id)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Existing Online Tests Catalog */}
      <div className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#F4F1E8]">
            {t(lang, `सभी ऑनलाइन टेस्ट (${filteredTests.length})`, `All Online Tests (${filteredTests.length})`)}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value as any)}
              className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="any">{t(lang, 'सभी विषय', 'All Subjects')}</option>
              <option value="all">{t(lang, 'फुल सिलेबस (All 6)', 'Full Syllabus (All 6)')}</option>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {t(lang, s.name_hi, s.name_en)}
                </option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as any)}
              className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी 6 श्रेणियाँ', 'All 6 Categories')}</option>
              {ONLINE_TEST_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(lang, c.hi, c.en)}
                </option>
              ))}
            </select>

            <select
              value={filterDifficulty}
              onChange={(e) => setFilterDifficulty(e.target.value as any)}
              className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी स्तर', 'All Difficulties')}</option>
              <option value="easy">{t(lang, 'आसान (Easy)', 'Easy')}</option>
              <option value="medium">{t(lang, 'मध्यम (Medium)', 'Medium')}</option>
              <option value="hard">{t(lang, 'कठिन (Hard)', 'Hard')}</option>
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#959BB0]" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t(lang, 'खोजें...', 'Search...')}
                className="min-h-[38px] w-44 rounded-xl border border-[#1E3766] bg-[#071124] pl-8 pr-3 text-xs text-[#F4F1E8]"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-[#C7C4B8]">{t(lang, 'लोड हो रहा है...', 'Loading...')}</p>
        ) : filteredTests.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#C7C4B8]">
            {t(
              lang,
              'अभी कोई ऑनलाइन टेस्ट नहीं बनाया गया है। ऊपर दिए फ़ॉर्म से पहला टेस्ट बनाएँ और उसमें MCQ प्रश्न जोड़ें।',
              'No online tests created yet. Use the form above to create your first test and add MCQs.'
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTests.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                  activeQuestionTestId === item.id
                    ? 'border-[#D9A93E] bg-[#102347]/50'
                    : 'border-[#1E3766] bg-[#071124]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-[#14284C] px-2 py-0.5 font-semibold text-[#F6DC8C]">
                      {getOnlineTestCategoryLabel(item.category, lang)}
                    </span>
                    <span className="font-semibold text-[#E8BE59]">{subjectName(item.subject)}</span>
                    <span
                      className={`rounded border px-2 py-0.5 font-semibold ${
                        getOnlineTestDifficultyBadge(item.difficulty || 'medium', lang).cls
                      }`}
                    >
                      {getOnlineTestDifficultyBadge(item.difficulty || 'medium', lang).label}
                    </span>
                    {item.published ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 px-2 py-0.5 font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Published
                      </span>
                    ) : (
                      <span className="rounded bg-amber-950/60 px-2 py-0.5 font-semibold text-amber-300">
                        Draft (Unpublished)
                      </span>
                    )}
                    {item.verified ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-950/50 px-2 py-0.5 text-emerald-300">
                        <ShieldCheck className="h-3 w-3" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-950/50 px-2 py-0.5 text-sky-300">
                        <Sparkles className="h-3 w-3" /> Practice
                      </span>
                    )}
                    {item.is_premium === 1 && (
                      <span className="rounded bg-[#D9A93E]/20 px-2 py-0.5 font-semibold text-[#E8BE59]">
                        ₹199 Pro
                      </span>
                    )}
                  </div>

                  <h4 className="text-sm font-bold text-[#F4F1E8]">{item.title}</h4>
                  <p className="font-mono-tabular text-xs text-[#959BB0]">
                    {item.question_count} {t(lang, 'प्रश्न', 'Qs')} · {item.total_marks} {t(lang, 'अंक', 'Marks')} ·{' '}
                    {item.duration_minutes} {t(lang, 'मिनट', 'min')}
                    {item.negative_marking && item.negative_marks_per_wrong > 0
                      ? ` · -${item.negative_marks_per_wrong} Neg`
                      : ''}
                    {item.chapter ? ` · ${item.chapter}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openQuestionManager(item)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    <span>
                      {t(lang, `प्रश्न (${item.question_count})`, `Questions (${item.question_count})`)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleTogglePublish(item)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      item.published
                        ? 'border-amber-500/40 bg-amber-950/30 text-amber-200 hover:bg-amber-950/50'
                        : 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200 hover:bg-emerald-950/50'
                    }`}
                  >
                    {item.published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{item.published ? t(lang, 'अनपब्लिश', 'Unpublish') : t(lang, 'पब्लिश करें', 'Publish')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditTest(item)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{t(lang, 'संपादित', 'Edit')}</span>
                  </button>

                  {confirmDeleteTestId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleDeleteTest(item.id)}
                        className="min-h-[36px] rounded-lg bg-rose-600 px-3 text-xs font-bold text-white"
                      >
                        {t(lang, 'पक्का हटाएँ', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTestId(null)}
                        className="min-h-[36px] rounded-lg border border-[#1E3766] px-2 text-xs text-[#C7C4B8]"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTestId(item.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
