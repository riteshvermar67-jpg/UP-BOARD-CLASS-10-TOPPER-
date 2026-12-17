import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BookOpen, Download, Eye, FileArchive, Lock, Repeat, ShieldCheck } from 'lucide-react';
import type { ChapterItem, CmsPdfItem, Language, StudyMaterial, SubjectId, SubjectMeta, UserProfile } from '../types.ts';
import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import { apiRequest, downloadPdfSecure, t } from '../lib/api.ts';
import { formatFileSize } from '../lib/firebaseStorage.ts';
import { PdfViewerModal } from './PdfViewerModal.tsx';

const ARCHIVE_YEARS_2016_2025 = [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016] as const;

interface PyqYearStat {
  year: number;
  total: number;
  verified_count: number;
  repeated_count: number;
}

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
  onOpenPyq?: () => void;
}

export function BoardPapersView({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
  onOpenPyq,
}: Props) {
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [selectedChapterId, setSelectedChapterId] = useState<number | 'all'>('all');
  const [groupMode, setGroupMode] = useState<'year' | 'chapter'>('year');
  const [papers, setPapers] = useState<StudyMaterial[]>([]);
  const [paperPdfs, setPaperPdfs] = useState<CmsPdfItem[]>([]);
  const [pyqYearStats, setPyqYearStats] = useState<PyqYearStat[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [pdfModal, setPdfModal] = useState<{ filename: string; externalUrl?: string | null; title: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    Promise.all([
      apiRequest<{ materials: StudyMaterial[] }>('/api/materials?category=board_paper'),
      apiRequest<{ chapters: ChapterItem[] }>('/api/chapters'),
      apiRequest<{ pdfs: CmsPdfItem[] }>('/api/pdfs-library').catch(() => ({ pdfs: [] })),
      apiRequest<{ yearCounts: PyqYearStat[] }>(
        `/api/pyq${selectedSubject !== 'all' ? `?subject=${selectedSubject}` : ''}`
      ).catch(() => ({ yearCounts: [] })),
    ])
      .then(([paperRes, chRes, pdfRes, pyqRes]) => {
        if (!cancelled) {
          setPapers(paperRes.materials || []);
          setChapters(chRes.chapters || []);
          setPaperPdfs(
            (pdfRes.pdfs || []).filter((p) => p.content_type === 'pyq' || p.content_type === 'board_paper')
          );
          setPyqYearStats(pyqRes.yearCounts || []);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(err?.message || t(lang, 'बोर्ड पेपर लोड करने में समस्या आई।', 'Failed to load board papers.'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.subscription_status, user?.role, selectedSubject]);

  const chaptersForSelectedSubject = useMemo(
    () =>
      selectedSubject === 'all'
        ? chapters
        : chapters.filter((c) => c.subject_id === selectedSubject),
    [chapters, selectedSubject]
  );

  const filteredYears = useMemo(
    () => (selectedYear === 'all' ? [...ARCHIVE_YEARS_2016_2025] : [selectedYear]),
    [selectedYear]
  );

  const filteredSubjects = useMemo(
    () => (selectedSubject === 'all' ? subjects : subjects.filter((s) => s.id === selectedSubject)),
    [selectedSubject, subjects]
  );

  const filteredPapers = useMemo(
    () =>
      papers.filter((p) => {
        if (selectedSubject !== 'all' && p.subject_id !== selectedSubject) return false;
        if (selectedYear !== 'all' && p.exam_year !== selectedYear) return false;
        if (selectedChapterId !== 'all' && p.chapter_id !== selectedChapterId) return false;
        return true;
      }),
    [papers, selectedSubject, selectedYear, selectedChapterId]
  );

  const filteredPaperPdfs = useMemo(
    () =>
      paperPdfs.filter((p) => {
        if (selectedSubject !== 'all' && p.subject !== selectedSubject) return false;
        if (selectedYear !== 'all' && p.exam_year !== selectedYear) return false;
        if (selectedChapterId !== 'all' && p.chapter_id !== selectedChapterId) return false;
        return true;
      }),
    [paperPdfs, selectedSubject, selectedYear, selectedChapterId]
  );

  const pyqYearMap = useMemo(() => {
    const map = new Map<number, PyqYearStat>();
    for (const row of pyqYearStats) map.set(row.year, row);
    return map;
  }, [pyqYearStats]);

  const totalUploadedPapers = papers.length + paperPdfs.length;

  const renderPaperCard = (paper: StudyMaterial) => {
    const sub = SUBJECT_MAP[paper.subject_id];
    const open = expandedId === paper.id;
    return (
      <div
        key={paper.id}
        className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
          <span className="font-semibold text-[#E8BE59]">
            {t(lang, sub.name_hi, sub.name_en)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">{paper.exam_year || '—'}</span>
          {paper.chapter_title_hi && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#F6DC8C]">
                {t(lang, paper.chapter_title_hi, paper.chapter_title_en || paper.chapter_title_hi)}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t(lang, 'सत्यापित (Verified)', 'Verified')}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {paper.is_premium
              ? t(lang, 'प्रीमियम', 'Premium')
              : t(lang, 'निःशुल्क', 'Free')}
          </span>
        </div>

        <h3 className="mt-2 text-base font-bold text-[#F4F1E8]">
          {t(lang, paper.title_hi, paper.title_en)}
        </h3>
        {paper.content_hi && (
          <p className="mt-1.5 whitespace-pre-line text-xs leading-6 text-[#C7C4B8]">
            {t(lang, paper.content_hi, paper.content_en)}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-3">
          {paper.locked ? (
            <button
              type="button"
              onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-semibold text-[#071124]"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>
                {!user
                  ? t(lang, 'प्रीमियम हेतु लॉगिन / साइनअप करें', 'Login / Sign Up to Unlock')
                  : t(lang, '₹199 में अनलॉक करें', 'Unlock ₹199')}
              </span>
            </button>
          ) : (
            <>
              {paper.pdf_filename && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setPdfModal({
                        filename: paper.pdf_filename!,
                        title: t(lang, paper.title_hi, paper.title_en),
                      })
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-semibold text-[#071124]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void downloadPdfSecure({
                        filename: paper.pdf_filename!,
                        downloadName: `${t(lang, paper.title_hi, paper.title_en)}.pdf`,
                      }).catch(() => {});
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3.5 py-1.5 text-xs font-semibold text-[#F4F1E8]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t(lang, 'डाउनलोड', 'Download')}</span>
                  </button>
                </>
              )}
              {paper.answer_hi && (
                <button
                  type="button"
                  onClick={() => setExpandedId(open ? null : paper.id)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3.5 py-1.5 text-xs font-semibold text-[#E8BE59]"
                >
                  <span>
                    {t(
                      lang,
                      open ? 'उत्तर व हल छिपाएँ' : 'सत्यापित प्रश्नोत्तर / हल पढ़ें',
                      open ? 'Hide Answer' : 'Read Verified Answer'
                    )}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        {open && !paper.locked && paper.answer_hi && (
          <div className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs leading-6 text-[#E6E2D6] whitespace-pre-line">
            {t(lang, paper.answer_hi, paper.answer_en)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col gap-4 border-b border-[#1E3766] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'UPMSP हाईस्कूल परीक्षा संग्रह · 2016 – 2025', 'UPMSP High School Archive · 2016 – 2025')}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
            {t(lang, 'पिछले 10 वर्षों के बोर्ड प्रश्न-पत्र व अध्यायवार हल', "Previous 10 Years' Board Papers & Solutions")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#C7C4B8]">
            {t(
              lang,
              'विषय, परीक्षा वर्ष, अध्याय और प्रश्न-उत्तर के अनुसार व्यवस्थित। केवल एडमिन (MR. RITESH BABU) द्वारा सत्यापित वास्तविक UP बोर्ड प्रश्न-पत्र यहाँ प्रकाशित होते हैं — कोई भी काल्पनिक ऐतिहासिक प्रश्न नहीं जोड़ा जाता।',
              'Organized by Subject, Examination Year, Chapter, and Question & Answer. Only genuine Admin-verified UP Board questions uploaded by MR. RITESH BABU appear here—never invented.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPyq && (
            <button
              type="button"
              onClick={onOpenPyq}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4" />
              <span>{t(lang, '10 Years PYQ बैंक खोलें', 'Open 10 Years PYQ Bank')}</span>
            </button>
          )}
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D9A93E]/40 bg-[#0B1830] px-4 py-2 text-xs font-semibold text-[#E8BE59] hover:bg-[#14284C] whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t(lang, 'एडमिन पेपर अपलोड', 'Admin Paper Upload')}</span>
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/40 p-4 text-xs text-rose-200">
          {loadError}
        </div>
      )}

      {/* Integrity & Completeness Status Banner */}
      <div className="flex flex-col gap-2 rounded-2xl border border-[#D9A93E]/30 bg-[#0B1830] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs text-[#C7C4B8]">
          <AlertCircle className="mt-0.5 h-4 w-4 text-[#E8BE59] shrink-0" />
          <span>
            {totalUploadedPapers === 0
              ? t(
                  lang,
                  'सामग्री स्थिति (स्थानधारक): अभी 0 सत्यापित पिछले वर्षों के बोर्ड पेपर अपलोड किए गए हैं (2016–2025 सभी 60 विषय×वर्ष स्लॉट सत्यापित एडमिन अपलोड हेतु लंबित हैं)। पुनरावृत्त प्रश्नों की गणना सत्यापित पेपरों की तुलना के बाद स्वतः दिखती है।',
                  'Content Status (Placeholders): 0 verified past-year board papers uploaded yet (all 60 Subject × Year slots from 2016–2025 await genuine Admin upload). Repeated-question counts appear strictly after comparing verified papers.'
                )
              : t(
                  lang,
                  `सत्यापित संग्रह स्थिति: कुल ${totalUploadedPapers} सत्यापित बोर्ड प्रश्न-पत्र / PDF प्रकाशित हैं। शेष वर्ष व अध्याय एडमिन पैनल से जोड़े जा सकते हैं।`,
                  `Archive Status: ${totalUploadedPapers} verified board papers / PDFs published. Remaining years & chapters show placeholders until uploaded by Admin.`
                )}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setGroupMode('year')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              groupMode === 'year'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
            }`}
          >
            {t(lang, 'वर्षवार देखें', 'By Year')}
          </button>
          <button
            type="button"
            onClick={() => setGroupMode('chapter')}
            className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
              groupMode === 'chapter'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
            }`}
          >
            {t(lang, 'अध्यायवार देखें', 'By Chapter')}
          </button>
        </div>
      </div>

      {/* Filters: Subject + Examination Year + Chapter */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedSubject('all');
              setSelectedChapterId('all');
            }}
            className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              selectedSubject === 'all'
                ? 'bg-[#D9A93E] text-[#071124]'
                : 'bg-[#0B1830] text-[#C7C4B8] hover:text-white'
            }`}
          >
            {t(lang, 'सभी 6 विषय', 'All 6 Subjects')}
          </button>
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSubject(s.id);
                setSelectedChapterId('all');
              }}
              className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                selectedSubject === s.id
                  ? 'bg-[#D9A93E] text-[#071124]'
                  : 'bg-[#0B1830] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {t(lang, s.name_hi, s.name_en)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            aria-label={t(lang, 'वर्ष चुनें', 'Filter by Year')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी 10 परीक्षा वर्ष (2016–2025)', 'All 10 Exam Years (2016–2025)')}</option>
            {ARCHIVE_YEARS_2016_2025.map((y) => (
              <option key={y} value={y}>
                {t(lang, `बोर्ड परीक्षा ${y}`, `Board Exam ${y}`)}
              </option>
            ))}
          </select>

          <select
            value={selectedChapterId}
            onChange={(e) =>
              setSelectedChapterId(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            aria-label={t(lang, 'अध्याय चुनें', 'Filter by Chapter')}
            className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          >
            <option value="all">{t(lang, 'सभी अध्याय (All Chapters)', 'All Chapters')}</option>
            {chaptersForSelectedSubject.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {selectedSubject === 'all' ? `[${SUBJECT_MAP[ch.subject_id]?.name_hi}] ` : ''}
                {ch.chapter_number}. {t(lang, ch.title_hi, ch.title_en)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-10 text-center text-sm text-[#C7C4B8]">
          {t(lang, 'बोर्ड प्रश्न-पत्र सूची लोड हो रही है...', 'Loading board papers archive...')}
        </div>
      ) : groupMode === 'year' ? (
        <div className="space-y-8">
          {filteredYears.map((year) => {
            const yearPapers = filteredPapers.filter((p) => p.exam_year === year);
            const yearPdfs = filteredPaperPdfs.filter((p) => p.exam_year === year);
            const yStat = pyqYearMap.get(year);
            const totalForYear = yearPapers.length + yearPdfs.length;
            const verifiedRepeats = yStat && yStat.verified_count > 0 ? yStat.repeated_count : 0;

            return (
              <section key={year} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-mono-tabular text-lg font-bold text-[#E8BE59]">
                    {t(lang, `UP बोर्ड परीक्षा ${year}`, `UP Board Exam ${year}`)}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs">
                    {verifiedRepeats > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-300">
                        <Repeat className="h-3 w-3" />
                        {verifiedRepeats} {t(lang, 'सत्यापित पुनरावृत्त', 'verified repeated')}
                      </span>
                    )}
                    <span className="text-[#959BB0]">
                      {totalForYear} {t(lang, 'सत्यापित पेपर उपलब्ध', 'verified uploaded')}
                    </span>
                  </div>
                </div>

                {totalForYear > 0 ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {yearPapers.map(renderPaperCard)}
                    {yearPdfs.map((pdf) => {
                      const sub = SUBJECT_MAP[pdf.subject];
                      return (
                        <div key={`pdf-${pdf.id}`} className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[#959BB0]">
                            <span className="font-semibold text-[#E8BE59]">{t(lang, sub.name_hi, sub.name_en)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{pdf.exam_year || year}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{formatFileSize(pdf.file_size_bytes)}</span>
                          </div>
                          <h3 className="mt-2 text-base font-bold text-[#F4F1E8]">{pdf.title}</h3>
                          {pdf.description && <p className="mt-1.5 text-xs text-[#C7C4B8]">{pdf.description}</p>}
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#1E3766] pt-3">
                            {pdf.locked ? (
                              <button
                                type="button"
                                onClick={() => (!user ? onOpenAuth() : onOpenSubscription())}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-semibold text-[#071124]"
                              >
                                <Lock className="h-3.5 w-3.5" />
                                <span>{!user ? t(lang, 'लॉगिन करें', 'Login') : t(lang, '₹199 अनलॉक', 'Unlock ₹199')}</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPdfModal({
                                      filename: pdf.pdf_filename || '',
                                      externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                      title: pdf.title,
                                    })
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#D9A93E] px-3.5 py-1.5 text-xs font-semibold text-[#071124]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'PDF देखें', 'View PDF')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void downloadPdfSecure({
                                      filename: pdf.pdf_filename,
                                      externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url : null,
                                      downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
                                    }).catch(() => {});
                                  }}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1E3766] px-3.5 py-1.5 text-xs font-semibold text-[#F4F1E8]"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>{t(lang, 'डाउनलोड', 'Download')}</span>
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    {filteredSubjects.map((sub) => (
                      <div
                        key={sub.id}
                        className="rounded-xl border border-[#1E3766]/80 bg-[#0B1830]/70 p-3.5"
                      >
                        <div className="flex items-center gap-2 text-xs font-semibold text-[#F4F1E8]">
                          <FileArchive className="h-3.5 w-3.5 text-[#959BB0] shrink-0" />
                          <span className="truncate">{t(lang, sub.name_hi, sub.name_en)}</span>
                        </div>
                        <p className="mt-1.5 text-[11px] text-amber-300/80">
                          {t(lang, 'PDF उपलब्ध नहीं (PDF Not Available)', 'PDF Not Available')}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredSubjects.map((sub) => {
            const subChapters = chapters.filter(
              (c) =>
                c.subject_id === sub.id &&
                (selectedChapterId === 'all' || c.id === selectedChapterId)
            );
            const generalSubPapers = filteredPapers.filter(
              (p) => p.subject_id === sub.id && !p.chapter_id
            );

            return (
              <section key={sub.id} className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#1E3766] pb-2">
                  <h2 className="text-lg font-bold text-[#E8BE59]">
                    {t(lang, sub.name_hi, sub.name_en)} ({sub.code})
                  </h2>
                  <span className="font-mono-tabular text-xs text-[#959BB0]">
                    {filteredPapers.filter((p) => p.subject_id === sub.id).length}{' '}
                    {t(lang, 'सत्यापित प्रश्न/पेपर', 'verified items')}
                  </span>
                </div>

                {generalSubPapers.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#C7C4B8]">
                      {t(lang, 'संपूर्ण विषय प्रश्न-पत्र (Full Subject Papers)', 'Full Subject Papers')}
                    </p>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {generalSubPapers.map(renderPaperCard)}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[#1E3766] overflow-hidden rounded-2xl border border-[#1E3766] bg-[#0B1830]">
                  {subChapters.map((ch) => {
                    const chPapers = filteredPapers.filter((p) => p.chapter_id === ch.id);
                    return (
                      <div key={ch.id} className="p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1E8]">
                            <BookOpen className="h-4 w-4 text-[#E8BE59] shrink-0" />
                            <span>
                              {t(lang, `अध्याय ${ch.chapter_number}:`, `Ch ${ch.chapter_number}:`)}{' '}
                              {t(lang, ch.title_hi, ch.title_en)}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-medium ${
                              chPapers.length > 0 ? 'text-emerald-300' : 'text-amber-300/80'
                            }`}
                          >
                            {chPapers.length > 0
                              ? t(lang, `${chPapers.length} सत्यापित प्रश्न उपलब्ध`, `${chPapers.length} Verified PYQ(s)`)
                              : t(lang, 'अपूर्ण · सत्यापित PYQ लंबित', 'Incomplete · Pending Verified PYQ')}
                          </span>
                        </div>
                        {chPapers.length > 0 && (
                          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                            {chPapers.map(renderPaperCard)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {pdfModal && (
        <PdfViewerModal
          filename={pdfModal.filename}
          externalUrl={pdfModal.externalUrl}
          title={pdfModal.title}
          lang={lang}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
}
