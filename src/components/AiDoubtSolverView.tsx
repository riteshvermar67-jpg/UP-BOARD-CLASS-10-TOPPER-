import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Camera,
  CheckCircle2,
  CloudCheck,
  History,
  Image as ImageIcon,
  Languages,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AiDoubtAnswerLanguage,
  AiDoubtMessage,
  AiDoubtThread,
  AiDoubtUsageStatus,
  AiDoubtWorkspaceResponse,
  Language,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, fetchDoubtImageBlob, t } from '../lib/api.ts';
import { auth } from '../firebase.ts';
import {
  deleteDoubtThreadFromFirestore,
  isFirebaseStudentReady,
  syncDoubtThreadAndMessagesToFirestore,
} from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  embedded?: boolean;
  onBack?: () => void;
  onOpenAuth: () => void;
  onOpenSubscription?: () => void;
}

const STARTER_PROMPTS: Record<SubjectId, Array<{ hi: string; en: string }>> = {
  maths: [
    {
      hi: 'द्विघात समीकरण 2x² - 7x + 3 = 0 के मूल सूत्र विधि से step-by-step ज्ञात कीजिए।',
      en: 'Solve quadratic equation 2x² - 7x + 3 = 0 step-by-step using the quadratic formula.',
    },
    {
      hi: 'सिद्ध कीजिए कि √5 एक अपरिमेय संख्या है (step-by-step हल)।',
      en: 'Prove step-by-step that √5 is an irrational number.',
    },
  ],
  science: [
    {
      hi: 'ओम का नियम (Ohm’s Law) क्या है? सरल हिन्दी में सूत्र व मात्रक सहित समझाइए।',
      en: 'Explain Ohm’s Law in simple Hindi with formula and SI unit.',
    },
    {
      hi: 'रासायनिक अभिक्रियाओं के प्रकार (संयोजन, वियोजन, विस्थापन) उदाहरण सहित सरल हिन्दी में समझाइए।',
      en: 'Explain types of chemical reactions with examples in simple Hindi.',
    },
  ],
  hindi: [
    {
      hi: 'आचार्य रामचन्द्र शुक्ल के "मित्रता" पाठ का मुख्य उद्देश्य व कुसंगति के दुष्प्रभाव समझाइए।',
      en: 'Explain the core message of the chapter "Mitrata" by Acharya Ramchandra Shukla.',
    },
    {
      hi: 'रोला और सोरठा छन्द की परिभाषा उदाहरण सहित लिखिए।',
      en: 'Define Rola and Sortha Chhand with clear examples.',
    },
  ],
  english: [
    {
      hi: '"A Letter to God" पाठ में लेंचो के चरित्र की मुख्य विशेषताएँ सरल भाषा में बताइए।',
      en: 'Describe the character sketch of Lencho from "A Letter to God" in simple English.',
    },
    {
      hi: 'Active से Passive Voice बदलने के मुख्य नियम उदाहरण सहित समझाइए।',
      en: 'Explain rules for changing Active Voice to Passive Voice with Class 10 examples.',
    },
  ],
  social_science: [
    {
      hi: '1857 या यूरोप में राष्ट्रवाद के उदय के प्रमुख कारण बिंदुओं में समझाइए।',
      en: 'Explain the major causes of the Rise of Nationalism in Europe in bullet points.',
    },
    {
      hi: 'भारत में मृदा के प्रकार और संरक्षण के उपाय लिखिए।',
      en: 'Explain major soil types in India and methods of soil conservation.',
    },
  ],
  drawing: [
    {
      hi: 'ओस्टवाल्ड रंग चक्र में कितने रंग होते हैं? प्राथमिक, द्वितीयक और विरोधी रंग समझाइए।',
      en: 'Explain Ostwald colour wheel: primary, secondary, and complementary colours.',
    },
    {
      hi: 'स्मृति चित्रण में पेंसिल शेडिंग (HB, 2B, 4B, 6B) का सही उपयोग कैसे करें?',
      en: 'How to use HB, 2B, 4B, and 6B pencils properly in memory drawing shading?',
    },
  ],
};

function PrivateDoubtImage({ src, alt }: { src: string; alt: string }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let localUrl: string | null = null;
    setFailed(false);
    fetchDoubtImageBlob(src)
      .then((blob) => {
        if (!active) return;
        localUrl = URL.createObjectURL(blob);
        setBlobUrl(localUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div className="mb-2 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-[11px] text-[#959BB0]">
        {alt}
      </div>
    );
  }
  if (!blobUrl) {
    return (
      <div className="mb-2 flex h-28 w-44 items-center justify-center rounded-xl border border-[#1E3766] bg-[#0B1830]">
        <Loader2 className="h-4 w-4 animate-spin text-[#E8BE59]" />
      </div>
    );
  }
  return (
    <img
      src={blobUrl}
      alt={alt}
      className="mb-2 max-h-60 w-auto rounded-xl border border-[#D9A93E]/40 object-contain bg-[#071124]"
    />
  );
}

function renderFormattedSolution(content: string) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-[#F4F1E8]">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={index} className="h-1.5" />;
        }
        const isStepOrHeading =
          /^(Step\s*\d+|चरण\s*\d+|दिया है|Given|ज्ञात करना है|To Find|सिद्ध करना है|To Prove|सूत्र|Formula|प्रमेय|अंतिम उत्तर|Final Answer|निष्कर्ष|उदाहरण|परिभाषा)/i.test(
            trimmed
          ) || /^#{1,3}\s+/.test(trimmed);

        const cleanLine = trimmed
          .replace(/^#{1,3}\s+/, '')
          .replace(/\*\*/g, '')
          .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
          .replace(/\$([^$\n]+?)\$/g, '$1');
        if (isStepOrHeading) {
          const isFinal = /^(अंतिम उत्तर|Final Answer|Answer)/i.test(cleanLine);
          return (
            <p
              key={index}
              className={`rounded-lg px-2.5 py-1 font-semibold ${
                isFinal
                  ? 'border border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                  : 'border-l-2 border-[#E8BE59] bg-[#0B1830] text-[#F6DC8C]'
              }`}
            >
              {cleanLine}
            </p>
          );
        }
        return (
          <p key={index} className="whitespace-pre-wrap text-[#ECE9DF]">
            {line
              .replace(/\*\*/g, '')
              .replace(/\$\$([\s\S]+?)\$\$/g, '$1')
              .replace(/\$([^$\n]+?)\$/g, '$1')}
          </p>
        );
      })}
    </div>
  );
}

export function AiDoubtSolverView({
  lang,
  subjects = SUBJECTS,
  user,
  embedded = false,
  onBack,
  onOpenAuth,
  onOpenSubscription,
}: Props) {
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [usage, setUsage] = useState<AiDoubtUsageStatus | null>(null);
  const [threads, setThreads] = useState<AiDoubtThread[]>([]);
  const [activeThread, setActiveThread] = useState<AiDoubtThread | null>(null);
  const [messages, setMessages] = useState<AiDoubtMessage[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<SubjectId>('maths');
  const [answerLanguage, setAnswerLanguage] = useState<AiDoubtAnswerLanguage>(
    lang === 'en' ? 'en' : 'hi'
  );
  const [questionInput, setQuestionInput] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachedPreviewUrl, setAttachedPreviewUrl] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingThreadId, setDeletingThreadId] = useState<number | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadWorkspace = useCallback(
    async (threadId?: number | null) => {
      if (!user || user.role === 'admin') return;
      setLoadingWorkspace(true);
      setErrorMsg(null);
      try {
        const qs = threadId ? `?threadId=${encodeURIComponent(String(threadId))}` : '';
        const res = await apiRequest<AiDoubtWorkspaceResponse>(`/api/student/doubts${qs}`);
        setUsage(res.usage);
        setThreads(res.threads || []);
        setActiveThread(res.activeThread || null);
        setMessages(res.messages || []);
        if (res.activeThread) {
          setSelectedSubject(res.activeThread.subject);
          setAnswerLanguage(res.activeThread.answer_language);
        }
      } catch (err: any) {
        setErrorMsg(
          err?.message ||
            t(lang, 'डाउट सॉल्वर डेटा लोड नहीं हो सका।', 'Could not load AI Doubt Solver workspace.')
        );
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [user?.id, user?.role, lang]
  );

  useEffect(() => {
    if (user && user.role !== 'admin') {
      void loadWorkspace();
    }
  }, [user?.id, user?.role, loadWorkspace]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, asking]);

  useEffect(() => {
    return () => {
      if (attachedPreviewUrl) {
        URL.revokeObjectURL(attachedPreviewUrl);
      }
    };
  }, [attachedPreviewUrl]);

  const clearAttachment = () => {
    setAttachedFile(null);
    if (attachedPreviewUrl) {
      URL.revokeObjectURL(attachedPreviewUrl);
    }
    setAttachedPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setErrorMsg(
        t(
          lang,
          'केवल JPG, PNG या WebP फ़ोटो अपलोड करें।',
          'Please select a valid JPG, PNG, or WebP question image.'
        )
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg(
        t(
          lang,
          'इमेज फ़ाइल 5 MB से कम होनी चाहिए।',
          'Question image must be smaller than 5 MB.'
        )
      );
      return;
    }
    if (attachedPreviewUrl) {
      URL.revokeObjectURL(attachedPreviewUrl);
    }
    setAttachedFile(file);
    setAttachedPreviewUrl(URL.createObjectURL(file));
  };

  const handleStartNewDoubt = () => {
    setActiveThread(null);
    setMessages([]);
    setQuestionInput('');
    clearAttachment();
    setErrorMsg(null);
    setShowMobileHistory(false);
  };

  const handleSelectThread = (threadId: number) => {
    setShowMobileHistory(false);
    void loadWorkspace(threadId);
  };

  const handleDeleteThread = async (thread: AiDoubtThread) => {
    setDeletingThreadId(thread.id);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ deleted_id: number; thread_key: string; usage: AiDoubtUsageStatus }>(
        `/api/student/doubts/threads/${thread.id}`,
        { method: 'DELETE' }
      );
      setUsage(res.usage);
      const remaining = threads.filter((item) => item.id !== thread.id);
      setThreads(remaining);
      if (activeThread?.id === thread.id) {
        if (remaining.length > 0) {
          void loadWorkspace(remaining[0].id);
        } else {
          setActiveThread(null);
          setMessages([]);
        }
      }
      if (auth.currentUser && isFirebaseStudentReady(auth.currentUser)) {
        void deleteDoubtThreadFromFirestore(auth.currentUser.uid, thread.thread_key).catch(() => {});
      }
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'डाउट हटाने में त्रुटि।', 'Failed to delete doubt thread.'));
    } finally {
      setDeletingThreadId(null);
    }
  };

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (asking) return;
    if (!questionInput.trim() && !attachedFile) {
      setErrorMsg(
        t(
          lang,
          'कृपया अपना प्रश्न लिखें या प्रश्न की फ़ोटो अपलोड करें।',
          'Please type your question or attach a question photo.'
        )
      );
      return;
    }

    setAsking(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('subject', activeThread ? activeThread.subject : selectedSubject);
      formData.append('answer_language', answerLanguage);
      if (questionInput.trim()) {
        formData.append('question', questionInput.trim());
      }
      if (activeThread) {
        formData.append('thread_id', String(activeThread.id));
      }
      if (attachedFile) {
        formData.append('image', attachedFile);
      }

      const res = await apiRequest<{
        usage: AiDoubtUsageStatus;
        thread: AiDoubtThread;
        studentMessage: AiDoubtMessage;
        aiMessage: AiDoubtMessage;
      }>('/api/student/doubts/ask', {
        method: 'POST',
        body: formData,
      });

      setUsage(res.usage);
      setActiveThread(res.thread);
      const nextMessages = [...messages, res.studentMessage, res.aiMessage];
      setMessages(nextMessages);

      setThreads((prev) => {
        const updatedItem: AiDoubtThread = {
          ...res.thread,
          last_message_preview: res.aiMessage.content.slice(0, 120),
        };
        const others = prev.filter((item) => item.id !== res.thread.id);
        return [updatedItem, ...others];
      });

      setQuestionInput('');
      clearAttachment();

      if (auth.currentUser && isFirebaseStudentReady(auth.currentUser)) {
        void syncDoubtThreadAndMessagesToFirestore(auth.currentUser.uid, res.thread, [
          res.studentMessage,
          res.aiMessage,
        ])
          .then((ok) => {
            if (ok) setCloudSynced(true);
          })
          .catch(() => {});
      }
    } catch (err: any) {
      if (err?.code === 'AI_NOT_CONFIGURED') {
        setUsage((prev) => (prev ? { ...prev, ai_configured: false } : prev));
      }
      setErrorMsg(
        err?.message ||
          t(
            lang,
            'AI से उत्तर प्राप्त करने में समस्या आई। कृपया पुनः प्रयास करें।',
            'Could not get a response from AI. Please try again.'
          )
      );
    } finally {
      setAsking(false);
    }
  };

  const activeSubjectId: SubjectId = activeThread ? activeThread.subject : selectedSubject;
  const activeSubjectMeta = SUBJECT_MAP[activeSubjectId] || SUBJECTS[0];

  const subjectStarters = useMemo(
    () => STARTER_PROMPTS[activeSubjectId] || STARTER_PROMPTS.maths,
    [activeSubjectId]
  );

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
        <Bot className="mx-auto h-11 w-11 text-[#E8BE59]" />
        <h1 className="mt-4 text-2xl font-bold text-[#F4F1E8]">
          {t(lang, 'AI डाउट सॉल्वर (Class 10 Tutor)', 'AI Doubt Solver (Class 10 Tutor)')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'गणित के step-by-step हल, विज्ञान की सरल हिन्दी व्याख्या, प्रश्न फ़ोटो अपलोड और अपनी निजी डाउट चैट सहेजने के लिए छात्र लॉगिन करें।',
            'Sign in as a student to ask doubts across all 6 subjects, upload question photos, and save your private doubt history.'
          )}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!embedded && onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t(lang, 'वापस जाएँ', 'Back')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[44px] rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59]"
          >
            {t(lang, 'छात्र लॉगिन / साइनअप करें', 'Student Login / Sign Up')}
          </button>
        </div>
      </div>
    );
  }

  if (user.role === 'admin') {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-[#E8BE59]" />
        <h2 className="mt-3 text-xl font-bold text-[#F4F1E8]">
          {t(lang, 'छात्र खाता आवश्यक है', 'Student Account Required')}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#C7C4B8]">
          {t(
            lang,
            'आप एडमिन के रूप में लॉगिन हैं। छात्रों की दैनिक AI सीमा व उपयोग रिपोर्ट एडमिन पोर्टल के "14. AI डाउट लिमिट" अनुभाग से प्रबंधित करें।',
            'You are signed in as Admin. Manage student daily AI limits and usage statistics from Admin Portal -> AI Limits.'
          )}
        </p>
      </div>
    );
  }

  const quotaReached = Boolean(usage && usage.remaining_today <= 0);
  const setupMissing = Boolean(usage && !usage.ai_configured);
  const aiDisabled = Boolean(usage && !usage.ai_enabled);

  return (
    <div className="space-y-5">
      {/* Top Header & Daily Usage Status Bar */}
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {!embedded && onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t(lang, 'वापस', 'Back')}</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-0.5 text-[11px] font-bold text-[#F6DC8C]">
                <Sparkles className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{t(lang, 'UP बोर्ड कक्षा 10 AI शिक्षक', 'UP Board Class 10 AI Tutor')}</span>
              </span>
              {cloudSynced && (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <CloudCheck className="h-3 w-3" />
                  <span>{t(lang, 'निजी चैट सिंक', 'Private Sync')}</span>
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
              {t(lang, 'AI डाउट सॉल्वर (24×7 शंका समाधान)', 'AI Doubt Solver (24×7 Study Help)')}
            </h1>
            <p className="text-xs text-[#C7C4B8]">
              {t(
                lang,
                'सभी 6 विषय · गणित Step-by-Step हल · विज्ञान सरल हिन्दी में · प्रश्न फोटो अपलोड व फॉलो-अप प्रश्न',
                'All 6 subjects · Step-by-step Maths · Simple Hindi Science · Photo upload & follow-up questions'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {usage && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-xs ${
                  quotaReached
                    ? 'border-rose-500/50 bg-rose-950/35 text-rose-200'
                    : 'border-[#D9A93E]/45 bg-[#071124] text-[#F6DC8C]'
                }`}
              >
                <p className="font-mono-tabular font-bold">
                  {t(
                    lang,
                    `आज शेष प्रश्न: ${usage.remaining_today} / ${usage.daily_limit}`,
                    `Remaining Today: ${usage.remaining_today} / ${usage.daily_limit}`
                  )}
                </p>
                <p className="text-[10px] text-[#959BB0]">
                  {usage.is_custom_override
                    ? t(lang, 'कस्टम एडमिन सीमा सक्रिय', 'Custom Admin Limit')
                    : user.subscription_status === 'active'
                      ? t(lang, 'प्रीमियम दैनिक कोटा', 'Premium Daily Quota')
                      : t(lang, 'निःशुल्क दैनिक कोटा', 'Free Daily Quota')}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMobileHistory((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50 lg:hidden"
            >
              <History className="h-4 w-4 text-[#E8BE59]" />
              <span>
                {t(lang, 'इतिहास', 'History')} ({threads.length})
              </span>
            </button>

            <button
              type="button"
              onClick={handleStartNewDoubt}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>{t(lang, 'नया डाउट पूछें', 'New Doubt')}</span>
            </button>
          </div>
        </div>

        {/* Setup Missing / Admin Disabled / Quota Reached Banners */}
        {setupMissing && usage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-amber-400/50 bg-amber-950/35 p-3.5 text-xs text-amber-100"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-1">
              <p className="font-bold text-amber-200">
                {t(lang, 'AI सेवा कॉन्फ़िगरेशन आवश्यक (Setup Required)', 'AI Service Setup Required')}
              </p>
              <p className="leading-relaxed">
                {t(lang, usage.setup_message_hi, usage.setup_message_en)}
              </p>
            </div>
          </div>
        )}

        {aiDisabled && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-rose-500/45 bg-rose-950/35 p-3.5 text-xs text-rose-100"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
            <p>
              {t(
                lang,
                'एडमिन द्वारा AI Doubt Solver अस्थायी रूप से रोका गया है। कृपया बाद में प्रयास करें।',
                'AI Doubt Solver is temporarily paused by Admin. Please check back later.'
              )}
            </p>
          </div>
        )}

        {quotaReached && !aiDisabled && !setupMissing && (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-2.5 rounded-xl border border-rose-500/45 bg-rose-950/35 p-3.5 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between"
          >
            <p>
              {t(
                lang,
                `आपकी आज की ${usage?.daily_limit} प्रश्नों की दैनिक सीमा पूरी हो गई है। आप अपने पुराने हल पढ़ सकते हैं या कल पुनः पूछ सकते हैं।`,
                `You have reached your daily limit of ${usage?.daily_limit} questions for today. You can still review past threads or ask again tomorrow.`
              )}
            </p>
            {user.subscription_status !== 'active' && onOpenSubscription && (
              <button
                type="button"
                onClick={onOpenSubscription}
                className="shrink-0 rounded-lg bg-[#D9A93E] px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
              >
                {t(lang, '₹199 प्रीमियम से अधिक सीमा पाएँ', 'Upgrade ₹199 for Higher Limit')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Workspace Grid: Private Thread Sidebar + Conversation Panel */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Private Doubt History Sidebar */}
        <aside
          className={`${
            showMobileHistory ? 'block' : 'hidden'
          } space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 lg:col-span-4 lg:block`}
        >
          <div className="flex items-center justify-between border-b border-[#1E3766] pb-3">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#F4F1E8]">
                <History className="h-4 w-4 text-[#E8BE59]" />
                <span>{t(lang, 'मेरा निजी डाउट इतिहास', 'My Private Doubt History')}</span>
              </h2>
              <p className="text-[11px] text-[#959BB0]">
                {t(lang, 'केवल आपके खाते में सुरक्षित', 'Saved privately to your account')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMobileHistory(false)}
              className="rounded-lg border border-[#1E3766] p-1 text-[#959BB0] hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {loadingWorkspace && threads.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-xs text-[#959BB0]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E8BE59]" />
              <span>{t(lang, 'चैट लोड हो रही हैं...', 'Loading history...')}</span>
            </div>
          ) : threads.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#959BB0]">
              <p className="font-semibold text-[#F4F1E8]">
                {t(lang, 'अभी कोई पिछला डाउट नहीं है', 'No doubt threads yet')}
              </p>
              <p className="mt-1">
                {t(
                  lang,
                  'अपना पहला प्रश्न पूछने पर वह यहाँ सुरक्षित रहेगा ताकि आप परीक्षा से पहले दोहरा सकें।',
                  'Ask your first question and your conversation will be saved privately here for revision.'
                )}
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {threads.map((th) => {
                const subMeta = SUBJECT_MAP[th.subject];
                const isActive = activeThread?.id === th.id;
                return (
                  <div
                    key={th.id}
                    className={`group flex items-start justify-between gap-2 rounded-xl border p-3 transition-colors ${
                      isActive
                        ? 'border-[#D9A93E] bg-[#14284C]'
                        : 'border-[#1E3766] bg-[#071124] hover:border-[#D9A93E]/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectThread(th.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded bg-[#0B1830] px-1.5 py-0.5 font-bold text-[#E8BE59]">
                          {subMeta ? t(lang, subMeta.name_hi, subMeta.name_en) : th.subject}
                        </span>
                        <span className="font-mono-tabular text-[#959BB0]">
                          {th.message_count} {t(lang, 'संदेश', 'msgs')}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-bold text-[#F4F1E8]">{th.title}</p>
                      {th.last_message_preview && (
                        <p className="mt-0.5 truncate text-[11px] text-[#959BB0]">
                          {th.last_message_preview}
                        </p>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(th)}
                      disabled={deletingThreadId === th.id}
                      title={t(lang, 'डाउट हटाएँ', 'Delete thread')}
                      className="shrink-0 rounded-lg border border-transparent p-1.5 text-[#959BB0] hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-40"
                    >
                      {deletingThreadId === th.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Active Conversation & Doubt Composer */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830] lg:col-span-8">
          {/* Controls Strip: Subject + Answer Language */}
          <div className="space-y-3 border-b border-[#1E3766] bg-[#09152B] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#F6DC8C]">
                <Bot className="h-4 w-4 text-[#E8BE59]" />
                <span>
                  {activeThread
                    ? `${t(lang, 'विषय:', 'Subject:')} ${t(lang, activeSubjectMeta.name_hi, activeSubjectMeta.name_en)}`
                    : t(lang, 'विषय चुनें (सभी 6 विषय)', 'Select Subject (All 6 Subjects)')}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                <Languages className="h-3.5 w-3.5 text-[#E8BE59]" />
                <div className="inline-flex rounded-lg border border-[#1E3766] bg-[#071124] p-0.5">
                  {(
                    [
                      { id: 'hi' as AiDoubtAnswerLanguage, label: 'हिंदी' },
                      { id: 'en' as AiDoubtAnswerLanguage, label: 'English' },
                      { id: 'bilingual' as AiDoubtAnswerLanguage, label: 'हिन्दी + Eng' },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAnswerLanguage(opt.id)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        answerLanguage === opt.id
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'text-[#C7C4B8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {!activeThread && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
                {subjects.map((sub) => {
                  const active = selectedSubject === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setSelectedSubject(sub.id)}
                      className={`min-h-[38px] rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
                      }`}
                    >
                      {t(lang, sub.name_hi, sub.name_en)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Messages Stream */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5" style={{ minHeight: '320px', maxHeight: '520px' }}>
            {messages.length === 0 ? (
              <div className="space-y-5 py-4">
                <div className="rounded-2xl border border-[#1E3766] bg-[#071124] p-5 text-center">
                  <Sparkles className="mx-auto h-8 w-8 text-[#E8BE59]" />
                  <h3 className="mt-2.5 text-base font-bold text-[#F4F1E8]">
                    {t(
                      lang,
                      `${activeSubjectMeta.name_hi} का कोई भी प्रश्न पूछें`,
                      `Ask Any Doubt in ${activeSubjectMeta.name_en}`
                    )}
                  </h3>
                  <p className="mx-auto mt-1 max-w-lg text-xs leading-relaxed text-[#C7C4B8]">
                    {t(
                      lang,
                      'अपना प्रश्न नीचे टाइप करें या कॉपी/किताब के प्रश्न की फ़ोटो अपलोड करें। उत्तर मिलने के बाद आप उसी चैट में फॉलो-अप प्रश्न भी पूछ सकते हैं।',
                      'Type your question below or attach a photo of a question from your notebook/textbook. You can ask unlimited follow-up questions in the same chat within your daily limit.'
                    )}
                  </p>
                </div>

                {/* Clickable Question Starters (populates textarea cleanly, never generates fake AI) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-[#959BB0]">
                    {t(lang, 'उदाहरण प्रश्न (क्लिक करके संपादित करें व पूछें):', 'Sample Prompts (Tap to fill and send):')}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {subjectStarters.map((starter, i) => {
                      const promptText = lang === 'hi' ? starter.hi : starter.en;
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setQuestionInput(promptText)}
                          className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left text-xs text-[#C7C4B8] transition-colors hover:border-[#D9A93E]/60 hover:text-white"
                        >
                          {promptText}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isStudent = msg.sender === 'student';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isStudent ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isStudent && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/50 bg-[#071124] text-[#E8BE59]">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[88%] rounded-2xl border p-3.5 sm:max-w-[80%] sm:p-4 ${
                        isStudent
                          ? 'border-[#D9A93E]/45 bg-[#14284C] text-[#F4F1E8]'
                          : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8]'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] text-[#959BB0]">
                        <span className="font-bold text-[#E8BE59]">
                          {isStudent
                            ? t(lang, 'आपका प्रश्न', 'Your Question')
                            : t(lang, 'AI शिक्षक हल', 'AI Tutor Solution')}
                        </span>
                        <span className="font-mono-tabular">
                          {new Date(msg.created_at).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>

                      {msg.image_url && (
                        <PrivateDoubtImage
                          src={msg.image_url}
                          alt={t(lang, 'अपलोड की गई प्रश्न फ़ोटो', 'Uploaded question image')}
                        />
                      )}

                      {isStudent ? (
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#F4F1E8]">
                          {msg.content}
                        </p>
                      ) : (
                        renderFormattedSolution(msg.content)
                      )}
                    </div>

                    {isStudent && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8]">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {asking && (
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#D9A93E]/50 bg-[#071124] text-[#E8BE59]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="rounded-2xl border border-[#1E3766] bg-[#071124] px-4 py-3 text-xs text-[#C7C4B8]">
                  {t(
                    lang,
                    'AI शिक्षक आपके प्रश्न का step-by-step हल तैयार कर रहा है...',
                    'AI Tutor is preparing your clear step-by-step solution...'
                  )}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer Area */}
          <form onSubmit={handleAskSubmit} className="space-y-3 border-t border-[#1E3766] bg-[#09152B] p-4">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
              >
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => setErrorMsg(null)}
                  className="shrink-0 text-rose-300 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {attachedPreviewUrl && attachedFile && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D9A93E]/45 bg-[#071124] p-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={attachedPreviewUrl}
                    alt={attachedFile.name}
                    className="h-12 w-12 rounded-lg border border-[#1E3766] object-cover"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="truncate font-semibold text-[#F4F1E8]">{attachedFile.name}</p>
                    <p className="text-[10px] text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{(attachedFile.size / 1024).toFixed(0)} KB · {t(lang, 'अपलोड के लिए तैयार', 'Ready to send')}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAttachment}
                  className="rounded-lg border border-[#1E3766] p-1.5 text-[#C7C4B8] hover:text-white"
                  title={t(lang, 'इमेज हटाएँ', 'Remove image')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <div className="flex-1">
                <textarea
                  rows={2}
                  value={questionInput}
                  onChange={(e) => setQuestionInput(e.target.value)}
                  disabled={asking || aiDisabled}
                  placeholder={
                    activeThread
                      ? t(
                          lang,
                          'इसी प्रश्न पर अगला फॉलो-अप प्रश्न लिखें (जैसे: Step 2 दोबारा समझाएँ)...',
                          'Ask a follow-up question on this doubt (e.g., Explain Step 2 again)...'
                        )
                      : t(
                          lang,
                          'अपना प्रश्न यहाँ लिखें या प्रश्न की फ़ोटो अपलोड करें...',
                          'Type your Class 10 question here or upload a question photo...'
                        )
                  }
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      void handleAskSubmit(e);
                    }
                  }}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                {usage?.allow_image_upload !== false && (
                  <button
                    type="button"
                    disabled={asking || aiDisabled}
                    onClick={() => fileInputRef.current?.click()}
                    title={t(lang, 'प्रश्न की फ़ोटो अपलोड करें', 'Upload question image')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]/60 disabled:opacity-50"
                  >
                    {attachedFile ? <ImageIcon className="h-4 w-4 text-emerald-300" /> : <Camera className="h-4 w-4 text-[#E8BE59]" />}
                    <span className="sm:hidden lg:inline">{t(lang, 'फ़ोटो', 'Photo')}</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={asking || quotaReached || setupMissing || aiDisabled}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] transition-colors hover:bg-[#E8BE59] disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
                >
                  {asking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    {asking
                      ? t(lang, 'हल बन रहा है...', 'Solving...')
                      : activeThread
                        ? t(lang, 'फॉलो-अप पूछें', 'Send Follow-up')
                        : t(lang, 'AI से हल पूछें', 'Ask AI Tutor')}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
