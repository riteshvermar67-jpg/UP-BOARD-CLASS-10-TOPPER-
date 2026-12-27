import { useState } from 'react';
import { ArrowLeft, Bot, HelpCircle, Loader2, Send, Sparkles } from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import type { Class12SubjectId, Class12SubjectMeta } from '../data/class12/types.ts';
import { getAuthToken, t } from '../lib/api.ts';

const STARTERS: Record<Class12SubjectId, Array<{ hi: string; en: string }>> = {
  physics: [
    { hi: 'गॉस की प्रमेय (Gauss Theorem) क्या है? सूत्र सहित समझाइए।', en: 'State and explain Gauss Theorem with formula.' },
    { hi: 'किरचॉफ के दोनों नियम सरल भाषा में समझाइए।', en: 'Explain both Kirchhoff Laws simply.' },
  ],
  chemistry: [
    { hi: 'राउल्ट का नियम (Raoult’s Law) क्या है? उदाहरण सहित लिखिए।', en: 'Explain Raoult’s Law with an example.' },
    { hi: 'आदर्श और अनादर्श विलयन में अंतर बताइए।', en: 'Differentiate between ideal and non-ideal solutions.' },
  ],
  maths: [
    { hi: 'आव्यूह (Matrix) का व्युत्क्रम निकालने की विधि समझाइए।', en: 'Explain how to find the inverse of a matrix.' },
    { hi: 'संबंध और फलन में तुल्यता संबंध उदाहरण सहित बताइए।', en: 'Explain equivalence relation with an example.' },
  ],
  biology: [
    { hi: 'दोहरा निषेचन (Double Fertilization) क्या है?', en: 'What is double fertilization in flowering plants?' },
    { hi: 'DNA प्रतिकृति (Replication) की मुख्य विशेषताएँ बताइए।', en: 'Describe the main features of DNA replication.' },
  ],
  hindi: [
    { hi: 'पवन दूतिका पाठ का केंद्रीय भाव सरल हिन्दी में लिखिए।', en: 'Explain the central theme of Pawan Dutika.' },
    { hi: 'राष्ट्र का स्वरूप निबंध का सारांश बताइए।', en: 'Summarize the essay Rashtra ka Swaroop.' },
  ],
  english: [
    { hi: 'Summarize "The Last Lesson" in simple English.', en: 'Summarize "The Last Lesson" in simple English.' },
    { hi: 'Write key character traits of M. Hamel.', en: 'Write key character traits of M. Hamel.' },
  ],
};

function mapToBackendSubject(id: Class12SubjectId): string {
  if (id === 'physics' || id === 'chemistry' || id === 'biology') return 'science';
  return id;
}

export function Class12AiDoubtView({
  lang,
  subjects,
  user,
  onBack,
  onOpenImportantQa,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  user: UserProfile | null;
  onBack: () => void;
  onOpenImportantQa: () => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId>('physics');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<Array<{ q: string; a: string; subject: string }>>([]);

  const handleAsk = async (rawQ?: string) => {
    const cleanQ = (rawQ ?? question).trim();
    if (!cleanQ || busy) return;
    setErrorMsg('');
    setBusy(true);
    try {
      const token = getAuthToken();
      const subj = subjects.find((s) => s.id === subjectId);
      const fd = new FormData();
      fd.append('subject', mapToBackendSubject(subjectId));
      fd.append('answer_language', lang === 'en' ? 'en' : 'hi');
      fd.append('question', `[UP Board Class 12th - ${subj?.name_en || subjectId}] ${cleanQ}`);

      const res = await fetch('/api/student/doubts/ask', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(
          data?.error ||
            t(
              lang,
              'AI उत्तर अभी उपलब्ध नहीं है। आप नीचे "महत्वपूर्ण प्रश्न बैंक" में सभी 6 विषयों के तैयार उत्तर पढ़ सकते हैं।',
              'AI answer is currently unavailable. You can browse ready answers in the Important Questions Bank below.'
            )
        );
        return;
      }
      const replyText =
        data?.assistantMessage?.content ||
        data?.answer ||
        t(lang, 'उत्तर प्राप्त हुआ।', 'Answer received.');
      setHistory((prev) => [{ q: cleanQ, a: replyText, subject: subj?.name_hi || subjectId }, ...prev]);
      setQuestion('');
    } catch {
      setErrorMsg(
        t(
          lang,
          'नेटवर्क समस्या। कृपया दोबारा प्रयास करें या महत्वपूर्ण प्रश्न बैंक देखें।',
          'Network error. Please retry or browse the Important Questions Bank.'
        )
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F6DC8C] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t(lang, 'Class 12 होम पर वापस जाएँ', 'Back to Class 12 Home')}</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
              <Bot className="h-4 w-4" />
              <span>{t(lang, '24×7 AI सहायक · कक्षा 12', '24×7 AI Tutor · Class 12th')}</span>
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'AI डाउट सॉल्वर (Class 12th)', 'AI Doubt Solver (Class 12th)')}
            </h1>
            <p className="text-xs leading-relaxed text-[#C7C4B8] sm:text-sm">
              {t(
                lang,
                'Physics, Chemistry, Maths, Biology, Hindi व English का कोई भी प्रश्न पूछें और Step-by-Step हल पाएँ।',
                'Ask any Class 12 question across all 6 subjects for a step-by-step explanation.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenImportantQa}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-bold text-[#F6DC8C] hover:border-[#D9A93E]/60"
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>{t(lang, 'महत्वपूर्ण प्रश्न बैंक', 'Important Q&A Bank')}</span>
          </button>
        </div>

        {/* Class 12 Subject Selector */}
        <div className="flex flex-wrap gap-2">
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSubjectId(s.id)}
              className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                subjectId === s.id
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
              }`}
            >
              {lang === 'en' ? s.name_en : s.name_hi}
            </button>
          ))}
        </div>

        {/* Quick Starter Prompts */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(STARTERS[subjectId] || []).map((item, i) => (
            <button
              key={i}
              type="button"
              disabled={busy}
              onClick={() => void handleAsk(lang === 'en' ? item.en : item.hi)}
              className="flex items-start gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left text-xs font-semibold leading-relaxed text-[#F4F1E8] transition-colors hover:border-[#D9A93E]/60 disabled:opacity-60"
            >
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
              <span>{lang === 'en' ? item.en : item.hi}</span>
            </button>
          ))}
        </div>

        {/* Ask Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAsk();
          }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t(
              lang,
              'अपना कक्षा 12 का प्रश्न यहाँ लिखें...',
              'Type your Class 12 question here...'
            )}
            className="min-h-[48px] flex-1 rounded-xl border border-[#1E3766] bg-[#071124] px-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !question.trim()}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 text-sm font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>{t(lang, 'हल पाएँ', 'Get Answer')}</span>
          </button>
        </form>

        {!user && (
          <p className="text-xs leading-relaxed text-[#C7C4B8]">
            {t(
              lang,
              'नोट: लाइव AI हल के लिए छात्र लॉगिन आवश्यक हो सकता है। आप ऊपर दिए गए "महत्वपूर्ण प्रश्न बैंक" से भी सभी तैयार उत्तर पढ़ सकते हैं।',
              'Note: Live AI answers may require student login. You can also read solved answers inside the Important Q&A Bank.'
            )}
          </p>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-amber-500/60 bg-amber-950/90 p-3.5 text-xs font-semibold leading-relaxed text-amber-50">
            {errorMsg}
          </div>
        )}
      </div>

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-4">
          {history.map((h, i) => (
            <div key={i} className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <p className="text-[11px] font-bold text-[#E8BE59]">{h.subject}</p>
              <h3 className="font-sans text-sm font-extrabold leading-relaxed text-[#F4F1E8] sm:text-base">
                {`Q: ${h.q}`}
              </h3>
              <div className="whitespace-pre-wrap break-words rounded-xl border border-emerald-500/45 bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8]">
                {h.a}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
