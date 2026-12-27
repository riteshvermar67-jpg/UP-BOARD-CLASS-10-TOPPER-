import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileArchive,
  FileDown,
  FileText,
  HelpCircle,
  Lock,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Language } from '../types.ts';
import type {
  Class12MaterialItem,
  Class12McqItem,
  Class12PaperItem,
  Class12SubjectId,
  Class12SubjectMeta,
} from '../data/class12/types.ts';
import { CLASS12_YEARS } from '../data/class12/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { Class12PdfReaderModal } from './Class12PdfReaderModal.tsx';

function SubjectFilterBar({
  lang,
  subjects,
  selected,
  onChange,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  selected: Class12SubjectId | 'all';
  onChange: (id: Class12SubjectId | 'all') => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onChange('all')}
        className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
          selected === 'all'
            ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
            : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
        }`}
      >
        {t(lang, 'सभी 6 विषय', 'All 6 Subjects')}
      </button>
      {subjects.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onChange(s.id)}
          className={`min-h-[38px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-colors ${
            selected === s.id
              ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
              : 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
          }`}
        >
          {lang === 'en' ? s.name_en : s.name_hi}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Class 12 Complete Digital Book Library                          */
/* ------------------------------------------------------------------ */
export function Class12LibraryView({
  lang,
  subjects,
  hasPremium12,
  onBack,
  onOpenPremium,
  onSelectSubject,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  hasPremium12: boolean;
  onBack: () => void;
  onOpenPremium: () => void;
  onSelectSubject: (subject: Class12SubjectMeta) => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Class12MaterialItem[]>([]);
  const [readerTarget, setReaderTarget] = useState<{ subjectId: string; chapterId: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams({ category: 'book' });
    if (subjectId !== 'all') qs.set('subject_id', subjectId);
    if (query.trim()) qs.set('q', query.trim());
    void apiRequest<{ materials: Class12MaterialItem[] }>(`/api/class12/materials?${qs.toString()}`)
      .then((res) => {
        if (active) setItems(res.materials || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, query, hasPremium12]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F6DC8C] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t(lang, 'Class 12 होम पर वापस जाएँ', 'Back to Class 12 Home')}</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
              <BookOpen className="h-4 w-4" />
              <span>{t(lang, 'संपूर्ण कक्षा 12 डिजिटल लाइब्रेरी', 'Complete Class 12 Digital Library')}</span>
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'सभी 6 विषयों की पुस्तकें व PDF', 'Books & PDFs — All 6 Subjects')}
            </h1>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
            {hasPremium12 ? t(lang, 'सब अनलॉक', 'All Unlocked') : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <SubjectFilterBar lang={lang} subjects={subjects} selected={subjectId} onChange={setSubjectId} />

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'पुस्तक या अध्याय खोजें...', 'Search book or chapter...')}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'पुस्तकें लोड हो रही हैं...', 'Loading books...')}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-lg font-extrabold text-[#F6DC8C]">Adhyayan Samagri Jald Aa Rahi Hai</p>
          <p className="text-xs text-[#C7C4B8]">
            {t(lang, 'नई पुस्तकें व PDF जल्द ही जोड़ी जाएंगी।', 'Fresh books and PDFs are coming soon.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((item) => {
            const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
            const subj = subjects.find((s) => s.id === item.subject_id);
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#E8BE59]">
                      {`${subj ? (lang === 'en' ? subj.name_en : subj.name_hi) : item.subject_id.toUpperCase()} · Ch ${item.chapter_number || ''}`}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                        isLocked ? 'bg-amber-600' : 'bg-emerald-700'
                      }`}
                    >
                      {isLocked ? '₹49 Premium' : 'FREE'}
                    </span>
                  </div>
                  <h3 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8] break-words">
                    {lang === 'en' ? item.title_en : item.title_hi}
                  </h3>
                  {!isLocked && item.content_hi && (
                    <p className="line-clamp-3 font-sans text-xs leading-relaxed text-[#C7C4B8] break-words">
                      {lang === 'en' ? item.content_en : item.content_hi}
                    </p>
                  )}
                </div>
                <div className="space-y-2 pt-2">
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        isLocked
                          ? onOpenPremium()
                          : setReaderTarget({ subjectId: item.subject_id, chapterId: item.chapter_id })
                      }
                      className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold ${
                        isLocked
                          ? 'bg-amber-600 text-white hover:bg-amber-500'
                          : 'bg-[#D9A93E] text-[#071124] hover:bg-[#E8BE59]'
                      }`}
                    >
                      {isLocked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <span aria-hidden="true">📖</span>}
                      <span className="truncate">{isLocked ? t(lang, '₹49 अनलॉक', 'Unlock ₹49') : t(lang, 'PDF खोलो / पढ़ो', 'Open / Read PDF')}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => subj && onSelectSubject(subj)}
                    className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#F6DC8C] hover:border-[#D9A93E]/60"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'विषय खोलें', 'Open Subject')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Class12PdfReaderModal
        open={readerTarget !== null}
        subjectId={readerTarget?.subjectId || 'hindi'}
        chapterId={readerTarget?.chapterId ?? null}
        lang={lang}
        onClose={() => setReaderTarget(null)}
        onOpenPremium={onOpenPremium}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Class 12 Chapter Notes & Study Material                         */
/* ------------------------------------------------------------------ */
export function Class12NotesView({
  lang,
  subjects,
  hasPremium12,
  onBack,
  onOpenPremium,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  hasPremium12: boolean;
  onBack: () => void;
  onOpenPremium: () => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Class12MaterialItem[]>([]);
  const [readerTarget, setReaderTarget] = useState<{ subjectId: string; chapterId: number } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams({ category: 'note' });
    if (subjectId !== 'all') qs.set('subject_id', subjectId);
    if (query.trim()) qs.set('q', query.trim());
    void apiRequest<{ materials: Class12MaterialItem[] }>(`/api/class12/materials?${qs.toString()}`)
      .then((res) => {
        if (active) setItems(res.materials || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, query, hasPremium12]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-6">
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
              <FileText className="h-4 w-4" />
              <span>{t(lang, 'कक्षा 12 अध्याय नोट्स', 'Class 12 Chapter Notes')}</span>
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'अध्याय नोट्स एवं अध्ययन सामग्री', 'Notes & Study Material')}
            </h1>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
            {hasPremium12 ? t(lang, 'सब अनलॉक', 'All Unlocked') : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <SubjectFilterBar lang={lang} subjects={subjects} selected={subjectId} onChange={setSubjectId} />

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, 'नोट्स या अध्याय खोजें...', 'Search notes or chapter...')}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'नोट्स लोड हो रहे हैं...', 'Loading notes...')}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-lg font-extrabold text-[#F6DC8C]">Adhyayan Samagri Jald Aa Rahi Hai</p>
          <p className="text-xs text-[#C7C4B8]">
            {t(lang, 'नए अध्याय नोट्स जल्द ही जोड़े जाएंगे।', 'Fresh chapter notes are coming soon.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
            const subj = subjects.find((s) => s.id === item.subject_id);
            return (
              <div
                key={item.id}
                className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                      {`${subj ? (lang === 'en' ? subj.name_en : subj.name_hi) : item.subject_id.toUpperCase()} · Chapter ${item.chapter_number || ''} · ${isLocked ? 'Premium ₹49' : 'FREE'}`}
                    </p>
                    <h3 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8] break-words">
                      {lang === 'en' ? item.title_en : item.title_hi}
                    </h3>
                  </div>
                  {!isLocked && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setReaderTarget({ subjectId: item.subject_id, chapterId: item.chapter_id })}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1 rounded-xl bg-[#D9A93E] px-3 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                      >
                        <span aria-hidden="true">📖</span>
                        <span>{t(lang, 'PDF खोलो / पढ़ो', 'Open / Read PDF')}</span>
                      </button>
                    </div>
                  )}
                </div>

                {isLocked ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/60 bg-amber-950/90 p-4 text-xs text-amber-50">
                    <span className="inline-flex items-center gap-2 font-semibold leading-relaxed">
                      <Lock className="h-4 w-4 shrink-0 text-amber-300" />
                      {t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा।', 'This is Premium — unlocks for ₹49.')}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenPremium}
                      className="min-h-[38px] shrink-0 whitespace-nowrap rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
                    >
                      {t(lang, '₹49 में खोलें', 'Unlock ₹49')}
                    </button>
                  </div>
                ) : (
                  <pre className="whitespace-pre-wrap break-words rounded-xl border border-[#1E3766] bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8]">
                    {lang === 'en' ? item.content_en : item.content_hi}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Class12PdfReaderModal
        open={readerTarget !== null}
        subjectId={readerTarget?.subjectId || 'hindi'}
        chapterId={readerTarget?.chapterId ?? null}
        lang={lang}
        onClose={() => setReaderTarget(null)}
        onOpenPremium={onOpenPremium}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Class 12 Important Questions Bank (148 Q&A)                     */
/* ------------------------------------------------------------------ */
export function Class12ImportantQuestionsView({
  lang,
  subjects,
  hasPremium12,
  onBack,
  onOpenPremium,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  hasPremium12: boolean;
  onBack: () => void;
  onOpenPremium: () => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>('all');
  const [qaTier, setQaTier] = useState<'very_short_answer' | 'short_answer' | 'long_answer'>('very_short_answer');
  const [items, setItems] = useState<Class12MaterialItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams({ category: qaTier });
    if (subjectId !== 'all') qs.set('subject_id', subjectId);
    void apiRequest<{ materials: Class12MaterialItem[] }>(`/api/class12/materials?${qs.toString()}`)
      .then((res) => {
        if (active) setItems(res.materials || []);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, qaTier, hasPremium12]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-6">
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
              <HelpCircle className="h-4 w-4" />
              <span>{t(lang, 'कक्षा 12 महत्वपूर्ण प्रश्नोत्तर', 'Class 12 Important Q&A')}</span>
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'महत्वपूर्ण प्रश्न बैंक (सभी 6 विषय)', 'Important Questions Bank')}
            </h1>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
            {hasPremium12 ? t(lang, 'सब अनलॉक', 'All Unlocked') : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <SubjectFilterBar lang={lang} subjects={subjects} selected={subjectId} onChange={setSubjectId} />
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'very_short_answer', hi: 'लघु उत्तरीय (2 अंक)', en: 'Short (2M)' },
              { id: 'short_answer', hi: 'मध्यम उत्तरीय (3 अंक)', en: 'Medium (3M)' },
              { id: 'long_answer', hi: 'दीर्घ उत्तरीय (5 अंक)', en: 'Long (5M)' },
            ] as const
          ).map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() => setQaTier(tier.id)}
              className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                qaTier === tier.id
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60'
              }`}
            >
              {t(lang, tier.hi, tier.en)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'महत्वपूर्ण प्रश्न लोड हो रहे हैं...', 'Loading important questions...')}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
          <HelpCircle className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-lg font-extrabold text-[#F6DC8C]">Adhyayan Samagri Jald Aa Rahi Hai</p>
          <p className="text-xs text-[#C7C4B8]">
            {t(lang, 'नए महत्वपूर्ण प्रश्न-उत्तर जल्द ही जोड़े जाएंगे।', 'Fresh important Q&As are coming soon.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item, idx) => {
            const isLocked = Boolean(item.locked) || ((item.chapter_number || 0) > 1 && !hasPremium12);
            const subj = subjects.find((s) => s.id === item.subject_id);
            const isEnCard = lang === 'en' || item.subject_id === 'english';
            const qText = (isEnCard ? item.title_en || item.title_hi : item.title_hi || item.title_en).trim();
            const aText = (isEnCard ? item.answer_en || item.answer_hi : item.answer_hi || item.answer_en).trim();
            const hasQPrefix = /^(प्रश्न|Question|Q)\s*:/i.test(qText);
            const hasAnsPrefix = /^(उत्तर\s*:|Answer\s*:|Ans\s*:)/i.test(aText);
            const hasPyqYear = typeof item.exam_year === 'number' && item.exam_year >= 2000 && item.content_label === 'verified';
            return (
              <div
                key={item.id}
                className="space-y-2.5 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                    {`${isEnCard ? `Q${idx + 1}` : `प्रश्न ${idx + 1}`} · ${subj ? (isEnCard ? subj.name_en : subj.name_hi) : item.subject_id.toUpperCase()} · ${isEnCard ? `Ch ${item.chapter_number || ''}` : `अध्याय ${item.chapter_number || ''}`}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        hasPyqYear
                          ? 'border border-emerald-500/50 bg-emerald-950/70 text-emerald-300'
                          : 'border border-[#D9A93E]/50 bg-[#1B253A] text-[#F6DC8C]'
                      }`}
                    >
                      {hasPyqYear ? `UP Board PYQ (${item.exam_year})` : 'Important Practice'}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                        isLocked ? 'bg-amber-600' : 'bg-emerald-700'
                      }`}
                    >
                      {isLocked ? 'Premium ₹49' : 'FREE'}
                    </span>
                  </div>
                </div>
                <h3 className="font-sans text-sm font-extrabold leading-7 text-[#F4F1E8] break-words sm:text-base">
                  {!hasQPrefix && (
                    <span className="mr-1.5 text-[#F6DC8C]">
                      {isEnCard ? 'Question:' : 'प्रश्न:'}
                    </span>
                  )}
                  {qText}
                </h3>
                {isLocked ? (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock answer for ₹49')}</span>
                  </button>
                ) : (
                  <div className="space-y-1 rounded-xl border border-emerald-500/45 bg-[#071124] p-4 font-sans text-sm leading-7 text-[#F4F1E8] break-words">
                    {!hasAnsPrefix && (
                      <p className="text-xs font-extrabold text-emerald-400">
                        {isEnCard ? 'Answer:' : 'उत्तर:'}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words">{aText}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Class 12 MCQ Practice Bank (154 MCQs)                           */
/* ------------------------------------------------------------------ */
export function Class12McqBankView({
  lang,
  subjects,
  hasPremium12,
  onBack,
  onOpenPremium,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  hasPremium12: boolean;
  onBack: () => void;
  onOpenPremium: () => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>('all');
  const [mcqs, setMcqs] = useState<Class12McqItem[]>([]);
  const [pickedMap, setPickedMap] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPickedMap({});
    const qs = subjectId === 'all' ? '' : `?subject_id=${subjectId}`;
    void apiRequest<{ mcqs: Class12McqItem[] }>(`/api/class12/mcqs${qs}`)
      .then((res) => {
        if (active) setMcqs(res.mcqs || []);
      })
      .catch(() => {
        if (active) setMcqs([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, hasPremium12]);

  const attempted = mcqs.filter((q) => Boolean(pickedMap[q.id])).length;
  const correct = mcqs.reduce((acc, q) => {
    if (pickedMap[q.id] && q.correct_option && pickedMap[q.id] === q.correct_option) return acc + 1;
    return acc;
  }, 0);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-6">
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
              <Sparkles className="h-4 w-4" />
              <span>{t(lang, 'कक्षा 12 बहुविकल्पीय प्रश्न अभ्यास', 'Class 12 MCQ Practice')}</span>
            </p>
            <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
              {t(lang, 'बहुविकल्पीय प्रश्न अभ्यास (MCQ)', 'MCQ Practice Bank')}
            </h1>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
            {hasPremium12 ? t(lang, 'सब अनलॉक', 'All Unlocked') : t(lang, 'सिर्फ अध्याय 1 FREE', 'Only Ch 1 FREE')}
          </span>
        </div>

        <SubjectFilterBar lang={lang} subjects={subjects} selected={subjectId} onChange={setSubjectId} />

        {attempted > 0 && (
          <div className="rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-4 py-2.5 text-sm font-bold text-[#F6DC8C]">
            {t(lang, `लाइव स्कोर: ${correct} / ${attempted} सही`, `Live Score: ${correct} / ${attempted} Correct`)}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'MCQ लोड हो रहे हैं...', 'Loading MCQs...')}
        </div>
      ) : mcqs.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-lg font-extrabold text-[#F6DC8C]">Adhyayan Samagri Jald Aa Rahi Hai</p>
          <p className="text-xs text-[#C7C4B8]">
            {t(lang, 'नए MCQ प्रश्न जल्द ही जोड़े जाएंगे।', 'Fresh MCQs are coming soon.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {mcqs.map((q, idx) => {
            const isLocked = Boolean(q.locked) || ((q.chapter_number || 0) > 1 && !hasPremium12);
            const picked = pickedMap[q.id];
            const subj = subjects.find((s) => s.id === q.subject_id);
            const opts = [
              { k: 'A', hi: q.option_a_hi, en: q.option_a_en },
              { k: 'B', hi: q.option_b_hi, en: q.option_b_en },
              { k: 'C', hi: q.option_c_hi, en: q.option_c_en },
              { k: 'D', hi: q.option_d_hi, en: q.option_d_en },
            ];
            return (
              <div
                key={q.id}
                className="space-y-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold leading-snug text-[#E8BE59]">
                    {`Q${idx + 1} · ${subj ? (lang === 'en' ? subj.name_en : subj.name_hi) : q.subject_id.toUpperCase()} · Ch ${q.chapter_number || ''}`}
                  </p>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                      isLocked ? 'bg-amber-600' : 'bg-emerald-700'
                    }`}
                  >
                    {isLocked ? 'Premium ₹49' : 'FREE'}
                  </span>
                </div>
                <h3 className="font-sans text-sm font-bold leading-7 text-[#F4F1E8] break-words sm:text-base">
                  <span className="mr-1.5 text-[#F6DC8C]">
                    {lang === 'en' || q.subject_id === 'english' ? 'Question:' : 'प्रश्न:'}
                  </span>
                  {lang === 'en' || q.subject_id === 'english'
                    ? q.question_en || q.question_hi
                    : q.question_hi || q.question_en}
                </h3>

                {isLocked ? (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'यह प्रीमियम है, ₹49 में खुलेगा', 'Unlock for ₹49')}</span>
                  </button>
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {opts.map((opt) => {
                        const isPicked = picked === opt.k;
                        const isRight = q.correct_option === opt.k;
                        let cls = 'border-[#1E3766] bg-[#071124] text-[#F4F1E8] hover:border-[#D9A93E]/60';
                        if (picked) {
                          if (isRight) cls = 'border-emerald-600 bg-emerald-700 text-white';
                          else if (isPicked && !isRight) cls = 'border-rose-600 bg-rose-700 text-white';
                        }
                        return (
                          <button
                            key={opt.k}
                            type="button"
                            disabled={Boolean(picked)}
                            onClick={() => setPickedMap((prev) => ({ ...prev, [q.id]: opt.k }))}
                            className={`min-h-[46px] w-full rounded-xl border px-3.5 py-2.5 text-left font-sans text-xs font-semibold leading-relaxed break-words transition-colors sm:text-sm ${cls}`}
                          >
                            <span className="mr-2 font-bold">{opt.k}.</span>
                            {lang === 'en' ? opt.en : opt.hi}
                          </button>
                        );
                      })}
                    </div>
                    {picked && (
                      <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-3.5 font-sans text-xs leading-relaxed text-[#C7C4B8] break-words">
                        <strong className="text-[#F6DC8C]">
                          {picked === q.correct_option
                            ? t(lang, 'सही उत्तर! ', 'Correct! ')
                            : t(lang, `गलत — सही उत्तर: ${q.correct_option}. `, `Wrong — Correct: ${q.correct_option}. `)}
                        </strong>
                        {lang === 'en' ? q.explanation_en : q.explanation_hi}
                      </p>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Class 12 Previous 5 Years Board Papers (2022–2026)              */
/* ------------------------------------------------------------------ */
export function Class12PapersView({
  lang,
  subjects,
  hasPremium12,
  onBack,
  onOpenPremium,
  onOpenPyq,
}: {
  lang: Language;
  subjects: Class12SubjectMeta[];
  hasPremium12: boolean;
  onBack: () => void;
  onOpenPremium: () => void;
  onOpenPyq: (subjectId: Class12SubjectId, year: number) => void;
}) {
  const [subjectId, setSubjectId] = useState<Class12SubjectId | 'all'>('all');
  const [year, setYear] = useState<number | 'all'>('all');
  const [papers, setPapers] = useState<Class12PaperItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = new URLSearchParams();
    if (subjectId !== 'all') qs.set('subject_id', subjectId);
    if (year !== 'all') qs.set('year', String(year));
    void apiRequest<{ papers: Class12PaperItem[] }>(`/api/class12/papers?${qs.toString()}`)
      .then((res) => {
        if (active) setPapers(res.papers || []);
      })
      .catch(() => {
        if (active) setPapers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subjectId, year, hasPremium12]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#0B1830] p-5 sm:p-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F6DC8C] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t(lang, 'Class 12 होम पर वापस जाएँ', 'Back to Class 12 Home')}</span>
        </button>

        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E8BE59]">
            <FileArchive className="h-4 w-4" />
            <span>{t(lang, 'कक्षा 12 बोर्ड प्रश्न-पत्र संग्रह (2022–2026)', 'Class 12 Board Papers (2022–2026)')}</span>
          </p>
          <h1 className="font-sans text-2xl font-extrabold leading-snug text-[#F4F1E8]">
            {t(lang, 'पिछले 5 वर्ष के बोर्ड पेपर', 'Previous 5 Years Board Papers')}
          </h1>
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value as Class12SubjectId | 'all')}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-bold text-[#F4F1E8] sm:w-auto"
          >
            <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'en' ? s.name_en : s.name_hi}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-sm font-bold text-[#F4F1E8] sm:w-auto"
          >
            <option value="all">{t(lang, 'सभी वर्ष (2022–2026)', 'All Years (2022–2026)')}</option>
            {CLASS12_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'बोर्ड पेपर लोड हो रहे हैं...', 'Loading board papers...')}
        </div>
      ) : papers.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center">
          <FileArchive className="mx-auto h-8 w-8 text-[#E8BE59]" />
          <p className="text-lg font-extrabold text-[#F6DC8C]">Adhyayan Samagri Jald Aa Rahi Hai</p>
          <p className="text-xs text-[#C7C4B8]">
            {t(lang, 'पिछले 5 वर्ष के नए बोर्ड पेपर जल्द ही जोड़े जाएंगे।', 'Fresh previous-year board papers are coming soon.')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {papers.map((p) => {
            const subj = subjects.find((s) => s.id === p.subject_id);
            return (
              <div
                key={p.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-[#E8BE59]">
                      {`${p.year} · Code ${p.paper_code} · ${p.set_label}`}
                    </span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold text-white ${
                        p.locked ? 'bg-amber-600' : 'bg-emerald-700'
                      }`}
                    >
                      {p.locked ? '₹49' : 'FREE'}
                    </span>
                  </div>
                  <h3 className="font-sans text-base font-extrabold leading-snug text-[#F4F1E8] break-words">
                    {lang === 'en' ? p.title_en : p.title_hi}
                  </h3>
                  <p className="font-sans text-xs leading-relaxed text-[#C7C4B8] break-words">
                    {lang === 'en' ? p.summary_en : p.summary_hi}
                  </p>
                  <p className="text-[11px] text-[#959BB0]">
                    {`${subj ? (lang === 'en' ? subj.name_en : subj.name_hi) : p.subject_id.toUpperCase()} · ${p.total_marks} Marks · ${p.time_minutes} min`}
                  </p>
                </div>

                {p.locked ? (
                  <button
                    type="button"
                    onClick={onOpenPremium}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 text-xs font-extrabold text-white hover:bg-amber-500"
                  >
                    <Lock className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, '₹49 में अनलॉक करें', 'Unlock ₹49')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenPyq(p.subject_id, p.year)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-600"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{t(lang, 'पेपर प्रश्न व हल देखें', 'View Solved Paper')}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
