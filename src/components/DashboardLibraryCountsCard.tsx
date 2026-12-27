import { useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  FileText,
  HelpCircle,
  History,
  Layers,
  ListChecks,
  Lock,
} from 'lucide-react';
import type { Language, UserProfile } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface SubjectLibraryCounts {
  subject_id: string;
  chapters: number;
  notes: number;
  importantQa: number;
  mcqs: number;
  pyqs: number;
  mockTests: number;
  boardPapers: number;
}

interface LibraryCountsBucket {
  chapters: number;
  notes: number;
  importantQa: number;
  mcqs: number;
  pyqs: number;
  mockTests: number;
  boardPapers: number;
  bySubject: SubjectLibraryCounts[];
}

interface OverviewPayload {
  stats?: {
    hasPremium?: boolean;
    lang?: 'hi' | 'en';
    libraryCounts?: {
      accessible: LibraryCountsBucket;
      total: LibraryCountsBucket;
    };
  };
}

interface SubjectOption {
  id: string;
  name_hi: string;
  name_en: string;
}

interface Props {
  classLevel: '10' | '12';
  lang: Language;
  subjects: SubjectOption[];
  user: UserProfile | null;
  onOpenPremium?: () => void;
}

export function DashboardLibraryCountsCard({
  classLevel,
  lang,
  subjects,
  user,
  onOpenPremium,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<OverviewPayload['stats'] | null>(null);

  useEffect(() => {
    setSelectedSubject('all');
  }, [classLevel]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const base = classLevel === '12' ? '/api/class12/overview' : '/api/overview';
    apiRequest<OverviewPayload>(`${base}?lang=${lang}`)
      .then((res) => {
        if (active) setPayload(res?.stats ?? null);
      })
      .catch(() => {
        if (active) setPayload(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [classLevel, lang, user?.role, user?.subscription_status, user?.subscription_status_12]);

  const isPremium = Boolean(
    payload?.hasPremium ??
      (user?.role === 'admin' ||
        (classLevel === '12'
          ? user?.subscription_status_12 === 'active'
          : user?.subscription_status === 'active'))
  );

  const accessibleBucket = payload?.libraryCounts?.accessible;
  const totalBucket = payload?.libraryCounts?.total;

  const pickCounts = (bucket: LibraryCountsBucket | undefined) => {
    if (!bucket) return null;
    if (selectedSubject === 'all') {
      return {
        chapters: bucket.chapters,
        notes: bucket.notes,
        mcqs: bucket.mcqs,
        pyqs: bucket.pyqs,
        importantQa: bucket.importantQa,
        mockTests: bucket.mockTests,
        boardPapers: bucket.boardPapers,
      };
    }
    const found = bucket.bySubject.find((s) => s.subject_id === selectedSubject);
    return {
      chapters: found?.chapters ?? 0,
      notes: found?.notes ?? 0,
      mcqs: found?.mcqs ?? 0,
      pyqs: found?.pyqs ?? 0,
      importantQa: found?.importantQa ?? 0,
      mockTests: found?.mockTests ?? 0,
      boardPapers: found?.boardPapers ?? 0,
    };
  };

  const shown = pickCounts(accessibleBucket);
  const full = pickCounts(totalBucket);

  const cards = [
    {
      key: 'chapters',
      label: t(lang, 'कुल अध्याय', 'Total Chapters'),
      val: shown?.chapters ?? 0,
      fullVal: full?.chapters ?? 0,
      icon: Layers,
      tone: 'text-[#F6DC8C]',
    },
    {
      key: 'notes',
      label: t(lang, 'कुल नोट्स', 'Total Notes'),
      val: shown?.notes ?? 0,
      fullVal: full?.notes ?? 0,
      icon: BookOpen,
      tone: 'text-emerald-300',
    },
    {
      key: 'mcqs',
      label: t(lang, 'कुल MCQ', 'Total MCQs'),
      val: shown?.mcqs ?? 0,
      fullVal: full?.mcqs ?? 0,
      icon: ListChecks,
      tone: 'text-sky-300',
    },
    {
      key: 'pyqs',
      label: t(lang, 'कुल PYQ', 'Total PYQ'),
      val: shown?.pyqs ?? 0,
      fullVal: full?.pyqs ?? 0,
      icon: History,
      tone: 'text-amber-300',
    },
    {
      key: 'importantQa',
      label: t(lang, 'महत्वपूर्ण Q&A', 'Important Q&A'),
      val: shown?.importantQa ?? 0,
      fullVal: full?.importantQa ?? 0,
      icon: HelpCircle,
      tone: 'text-[#E8BE59]',
    },
    {
      key: 'mockTests',
      label: t(lang, 'कुल मॉक टेस्ट', 'Total Mock Tests'),
      val: shown?.mockTests ?? 0,
      fullVal: full?.mockTests ?? 0,
      icon: ClipboardCheck,
      tone: 'text-emerald-300',
    },
    {
      key: 'boardPapers',
      label: t(lang, 'कुल बोर्ड पेपर', 'Total Board Papers'),
      val: shown?.boardPapers ?? 0,
      fullVal: full?.boardPapers ?? 0,
      icon: FileText,
      tone: 'text-sky-300',
    },
  ];

  return (
    <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="text-xs font-bold text-[#E8BE59]">
            {t(
              lang,
              `कक्षा ${classLevel} लाइव लाइब्रेरी सारांश (${lang === 'en' ? 'English Medium' : 'हिन्दी माध्यम'})`,
              `Class ${classLevel} Live Library Counts (${lang === 'en' ? 'English Medium' : 'Hindi Medium'})`
            )}
          </p>
          <p className="text-[11px] text-[#959BB0]">
            {isPremium
              ? t(
                  lang,
                  'आपका पूरा कंटेंट अनलॉक है — नीचे वास्तविक संख्या दिखाई गई है।',
                  'Full access unlocked — showing all live database counts.'
                )
              : t(
                  lang,
                  'Free प्लान में उपलब्ध संख्या दिख रही है; पूरा कंटेंट ₹49 Premium में अनलॉक होगा।',
                  'Showing counts available on Free plan; unlock full access in ₹49 Premium.'
                )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            aria-label={t(lang, 'विषय चुनें', 'Select Subject')}
            className="min-h-[38px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">
              {t(lang, `सभी ${subjects.length} विषय`, `All ${subjects.length} Subjects`)}
            </option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === 'en' ? s.name_en : s.name_hi}
              </option>
            ))}
          </select>

          {!isPremium && onOpenPremium && (
            <button
              type="button"
              onClick={onOpenPremium}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-3.5 text-xs font-extrabold text-[#071124] hover:bg-[#E8BE59]"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t(lang, '₹49 अनलॉक', 'Unlock ₹49')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {cards.map((c) => {
          const Icon = c.icon;
          const isLockedPartial = !isPremium && c.fullVal > c.val;
          return (
            <div
              key={c.key}
              className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-left"
            >
              <p className="flex items-center gap-1 text-[11px] font-semibold text-[#959BB0]">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#E8BE59]" />
                <span className="truncate">{c.label}</span>
              </p>
              <p className={`mt-1.5 font-mono-tabular text-xl font-extrabold ${c.tone}`}>
                {loading && !payload ? '—' : c.val.toLocaleString('en-IN')}
              </p>
              {isLockedPartial ? (
                <p className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                  <Lock className="h-2.5 w-2.5 shrink-0" />
                  <span>
                    {t(
                      lang,
                      `कुल ${c.fullVal.toLocaleString('en-IN')} (₹49)`,
                      `Total ${c.fullVal.toLocaleString('en-IN')} (₹49)`
                    )}
                  </span>
                </p>
              ) : (
                <p className="mt-0.5 text-[10px] text-[#959BB0]">
                  {isPremium
                    ? t(lang, 'अनलॉक', 'Unlocked')
                    : c.val > 0
                      ? t(lang, 'Free उपलब्ध', 'Free')
                      : t(lang, '₹49 Premium', '₹49 Premium')}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
