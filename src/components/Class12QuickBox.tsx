import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types.ts';
import type { Class12SubjectId, Class12SubjectMeta } from '../data/class12/types.ts';
import { CLASS12_SUBJECTS } from '../data/class12/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';

type C12QuickType = 'custom' | 'material' | 'mcq' | 'pyq' | 'chapter' | 'announcement';

interface ChapterOpt {
  id: number;
  subject_id: string;
  chapter_number: number;
  title_hi: string;
}

interface Props {
  isAdmin?: boolean;
  lang: Language;
  subjects?: Class12SubjectMeta[];
  onDataChanged: () => void;
}

const TYPE_OPTIONS: { id: C12QuickType; hi: string; en: string }[] = [
  { id: 'custom', hi: 'Front Page Card / Update (नया बॉक्स / पोस्ट)', en: 'Front Page Card / Update' },
  { id: 'material', hi: 'Notes / Q&A (नोट्स / प्रश्नोत्तर)', en: 'Notes / Q&A' },
  { id: 'mcq', hi: 'MCQ Question (बहुविकल्पीय प्रश्न)', en: 'MCQ Question' },
  { id: 'pyq', hi: 'PYQ (पिछले वर्ष के प्रश्न)', en: 'PYQ Question' },
  { id: 'chapter', hi: 'Chapter (अध्याय)', en: 'Chapter' },
  { id: 'announcement', hi: 'Notice / Alert (सूचना)', en: 'Notice / Alert' },
];

export function Class12QuickBox(props: Props) {
  if (!props.isAdmin) return null;
  return <Class12QuickBoxInner {...props} />;
}

function Class12QuickBoxInner({ lang, subjects = CLASS12_SUBJECTS, onDataChanged }: Props) {
  const [expanded, setExpanded] = useState(true);
  const [mode, setMode] = useState<'add' | 'delete'>('add');
  const [itemType, setItemType] = useState<C12QuickType>('custom');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [subjectId, setSubjectId] = useState<Class12SubjectId>('hindi');
  const [chapters, setChapters] = useState<ChapterOpt[]>([]);
  const [chapterId, setChapterId] = useState('');

  // Custom Front Page Card fields
  const [cardTitle, setCardTitle] = useState('');
  const [cardDesc, setCardDesc] = useState('');
  const [cardSection, setCardSection] = useState('नया अपडेट');
  const [cardBtn, setCardBtn] = useState('');
  const [cardLink, setCardLink] = useState('');
  const [cardPremium, setCardPremium] = useState(false);
  const [cardPhoto, setCardPhoto] = useState<File | null>(null);
  const [cardPdf, setCardPdf] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);

  // Notes / Material
  const [matTitle, setMatTitle] = useState('');
  const [matContent, setMatContent] = useState('');
  const [matCategory, setMatCategory] = useState<'note' | 'important_qa' | 'book'>('note');

  // MCQ
  const [mcqQ, setMcqQ] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B' | 'C' | 'D'>('A');

  // PYQ
  const [pyqYear, setPyqYear] = useState('2025');
  const [pyqQ, setPyqQ] = useState('');
  const [pyqA, setPyqA] = useState('');

  // Chapter
  const [chNum, setChNum] = useState('15');
  const [chTitle, setChTitle] = useState('');
  const [chUnit, setChUnit] = useState('इकाई 1');

  // Notice
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // Delete list
  const [listRows, setListRows] = useState<Array<{ id: number; title: string; subtitle: string }>>([]);
  const [loadingList, setLoadingList] = useState(false);

  const loadChapters = useCallback(async (sub: Class12SubjectId) => {
    try {
      const res = await apiRequest<{ chapters: ChapterOpt[] }>(
        `/api/admin/class12/chapters?subject_id=${encodeURIComponent(sub)}`
      );
      setChapters(res.chapters || []);
      setChapterId(res.chapters?.[0] ? String(res.chapters[0].id) : '');
    } catch {
      setChapters([]);
      setChapterId('');
    }
  }, []);

  const loadDeleteList = useCallback(async (type: C12QuickType) => {
    setLoadingList(true);
    try {
      if (type === 'custom') {
        const res = await apiRequest<{ items: any[] }>('/api/admin/class12/quick-items');
        setListRows((res.items || []).map((i) => ({ id: i.id, title: i.title, subtitle: `${i.section_label} · ${i.media_type || 'card'}` })));
      } else if (type === 'material') {
        const res = await apiRequest<{ materials: any[] }>('/api/admin/class12/materials');
        setListRows((res.materials || []).map((m) => ({ id: m.id, title: m.title_hi, subtitle: `${m.subject_id} · ${m.category}` })));
      } else if (type === 'mcq') {
        const res = await apiRequest<{ mcqs: any[] }>('/api/admin/class12/mcqs');
        setListRows((res.mcqs || []).map((m) => ({ id: m.id, title: m.question_hi, subtitle: `${m.subject_id} · Ans: ${m.correct_option}` })));
      } else if (type === 'pyq') {
        const res = await apiRequest<{ pyqs: any[] }>('/api/admin/class12/pyqs');
        setListRows((res.pyqs || []).map((p) => ({ id: p.id, title: p.question_hi, subtitle: `${p.subject_id} · ${p.year}` })));
      } else if (type === 'chapter') {
        const res = await apiRequest<{ chapters: any[] }>('/api/admin/class12/chapters');
        setListRows((res.chapters || []).map((c) => ({ id: c.id, title: `Ch ${c.chapter_number}: ${c.title_hi}`, subtitle: c.subject_id })));
      } else {
        const res = await apiRequest<{ announcements: any[] }>('/api/admin/class12/announcements');
        setListRows((res.announcements || []).map((a) => ({ id: a.id, title: a.title_hi, subtitle: a.message_hi.slice(0, 70) })));
      }
    } catch {
      setListRows([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    if (itemType === 'material' || itemType === 'mcq') {
      void loadChapters(subjectId);
    }
  }, [itemType, subjectId, loadChapters]);

  useEffect(() => {
    if (mode === 'delete') {
      void loadDeleteList(itemType);
    }
  }, [mode, itemType, loadDeleteList]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      if (itemType === 'custom') {
        if (!cardTitle.trim()) throw new Error('Title likhein.');
        let uploadedPdfUrl = '';
        let uploadedPdfName = '';
        let uploadedPhotoUrl = '';
        if (cardPdf) {
          const res = await uploadFileDirectToSupabase({
            file: cardPdf,
            kind: 'pdf',
            folder: 'c12-quick-pdfs',
            onProgress: setUploadProgress,
          });
          uploadedPdfUrl = res.publicUrl;
          uploadedPdfName = res.originalName;
        } else if (cardPhoto) {
          const res = await uploadFileDirectToSupabase({
            file: cardPhoto,
            kind: 'photo',
            folder: 'c12-quick-photos',
            onProgress: setUploadProgress,
          });
          uploadedPhotoUrl = res.publicUrl;
        }
        await apiRequest('/api/admin/class12/quick-items', {
          method: 'POST',
          body: JSON.stringify({
            title: cardTitle.trim(),
            description: cardDesc.trim(),
            section_label: cardSection.trim() || 'नया अपडेट',
            button_label: cardBtn.trim() || 'PDF Kholo',
            target_url: cardLink.trim(),
            is_premium: cardPremium ? '1' : '0',
            pdf_url: uploadedPdfUrl || undefined,
            pdf_name: uploadedPdfName || undefined,
            image_url: uploadedPhotoUrl || undefined,
          }),
        });
        setCardTitle('');
        setCardDesc('');
        setCardBtn('');
        setCardLink('');
        setCardPhoto(null);
        setCardPdf(null);
        setUploadProgress(IDLE_UPLOAD_PROGRESS);
      } else if (itemType === 'material') {
        await apiRequest('/api/admin/class12/materials', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            chapter_id: Number(chapterId),
            category: matCategory,
            title_hi: matTitle,
            content_hi: matContent,
          }),
        });
        setMatTitle('');
        setMatContent('');
      } else if (itemType === 'mcq') {
        await apiRequest('/api/admin/class12/mcqs', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            chapter_id: Number(chapterId),
            question_hi: mcqQ,
            option_a_hi: optA,
            option_b_hi: optB,
            option_c_hi: optC,
            option_d_hi: optD,
            correct_option: correctOpt,
          }),
        });
        setMcqQ('');
        setOptA('');
        setOptB('');
        setOptC('');
        setOptD('');
      } else if (itemType === 'pyq') {
        await apiRequest('/api/admin/class12/pyqs', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            year: Number(pyqYear),
            question_hi: pyqQ,
            answer_hi: pyqA,
          }),
        });
        setPyqQ('');
        setPyqA('');
      } else if (itemType === 'chapter') {
        await apiRequest('/api/admin/class12/chapters', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            chapter_number: Number(chNum),
            title_hi: chTitle,
            unit_hi: chUnit,
          }),
        });
        setChTitle('');
      } else {
        await apiRequest('/api/admin/class12/announcements', {
          method: 'POST',
          body: JSON.stringify({
            title_hi: noticeTitle,
            message_hi: noticeMsg,
          }),
        });
        setNoticeTitle('');
        setNoticeMsg('');
      }
      setMsg({ type: 'ok', text: '✅ Class 12th me turant ADD ho gaya!' });
      onDataChanged();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Save nahi ho saka.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setSaving(true);
    setMsg(null);
    try {
      const endpointMap: Record<C12QuickType, string> = {
        custom: `/api/admin/class12/quick-items/${id}`,
        material: `/api/admin/class12/materials/${id}`,
        mcq: `/api/admin/class12/mcqs/${id}`,
        pyq: `/api/admin/class12/pyqs/${id}`,
        chapter: `/api/admin/class12/chapters/${id}`,
        announcement: `/api/admin/class12/announcements/${id}`,
      };
      await apiRequest(endpointMap[itemType], { method: 'DELETE' });
      setListRows((prev) => prev.filter((r) => r.id !== id));
      setMsg({ type: 'ok', text: '🗑️ Class 12th se DELETE ho gaya!' });
      onDataChanged();
    } catch (err: any) {
      setMsg({ type: 'err', text: err?.message || 'Delete nahi ho saka.' });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs sm:text-sm text-[#F4F1E8] placeholder-[#7B8499] focus:border-[#D9A93E] focus:outline-none';

  return (
    <section className="rounded-2xl border-2 border-[#D9A93E]/65 bg-[#0B1830] shadow-xl">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#E8BE59]" />
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
              {t(
                lang,
                'Admin Quick Add / Delete Box — Class 12th (सिर्फ आपको दिखता है)',
                'Admin Quick Add / Delete Box — Class 12th (Admin Only)'
              )}
            </h2>
            <p className="text-[11px] text-[#959BB0]">
              Class 12th me jo bhi Add / Delete karoge, wo sirf Class 12th me hi dikhega.
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="h-5 w-5 shrink-0 text-[#E8BE59]" />
        ) : (
          <ChevronDown className="h-5 w-5 shrink-0 text-[#E8BE59]" />
        )}
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-[#1E3766] p-4 sm:p-5">
          {/* ADD / DELETE Toggle */}
          <div className="grid grid-cols-2 gap-2.5 sm:max-w-sm">
            <button
              type="button"
              onClick={() => {
                setMode('add');
                setMsg(null);
              }}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold ${
                mode === 'add'
                  ? 'bg-emerald-500 text-[#051410]'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>ADD KARO</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('delete');
                setMsg(null);
              }}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold ${
                mode === 'delete'
                  ? 'bg-rose-600 text-white'
                  : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
              }`}
            >
              <Trash2 className="h-4 w-4" />
              <span>DELETE KARO</span>
            </button>
          </div>

          {/* Section Picker */}
          <div>
            <label className="mb-1 block text-xs font-bold text-[#E8BE59]">
              Section Chuno (Class 12th)
            </label>
            <select
              value={itemType}
              onChange={(e) => setItemType(e.target.value as C12QuickType)}
              className={inputCls}
            >
              {TYPE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {lang === 'en' ? o.en : o.hi}
                </option>
              ))}
            </select>
          </div>

          {msg && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                msg.type === 'ok'
                  ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                  : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{msg.text}</span>
            </div>
          )}

          {mode === 'add' ? (
            <form onSubmit={handleAdd} className="space-y-3">
              {itemType === 'custom' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={cardSection}
                      onChange={(e) => setCardSection(e.target.value)}
                      placeholder="Badge (e.g. नया अपडेट)"
                      className={inputCls}
                    />
                    <input
                      value={cardTitle}
                      onChange={(e) => setCardTitle(e.target.value)}
                      placeholder="Title *"
                      required
                      className={inputCls}
                    />
                  </div>
                  <textarea
                    value={cardDesc}
                    onChange={(e) => setCardDesc(e.target.value)}
                    placeholder="Details / Description"
                    rows={3}
                    className={inputCls}
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={cardBtn}
                      onChange={(e) => setCardBtn(e.target.value)}
                      placeholder="Button Text (e.g. अभी देखें)"
                      className={inputCls}
                    />
                    <input
                      value={cardLink}
                      onChange={(e) => setCardLink(e.target.value)}
                      placeholder="Link URL (https://...)"
                      className={inputCls}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/60 bg-[#071124] px-3 py-2 text-xs text-[#F6DC8C]">
                      <ImagePlus className="h-4 w-4 shrink-0" />
                      <span className="truncate">{cardPhoto ? cardPhoto.name : 'Photo Chuno (JPG/PNG)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          setCardPhoto(e.target.files?.[0] || null);
                          if (e.target.files?.[0]) setCardPdf(null);
                        }}
                      />
                    </label>
                    <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-sky-400/60 bg-[#071124] px-3 py-2 text-xs text-sky-200">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate">{cardPdf ? cardPdf.name : 'PDF Chuno (.pdf)'}</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          setCardPdf(e.target.files?.[0] || null);
                          if (e.target.files?.[0]) setCardPhoto(null);
                        }}
                      />
                    </label>
                  </div>
                  <DirectUploadProgress
                    state={uploadProgress}
                    onRetry={() => {
                      const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
                      void handleAdd(fakeEvent);
                    }}
                  />
                  <label className="flex items-center gap-2 text-xs text-[#C7C4B8]">
                    <input
                      type="checkbox"
                      checked={cardPremium}
                      onChange={(e) => setCardPremium(e.target.checked)}
                    />
                    <span>Sirf Class 12th Premium (₹49) baccho ke liye lock rakho</span>
                  </label>
                </>
              )}

              {(itemType === 'material' || itemType === 'mcq' || itemType === 'pyq' || itemType === 'chapter') && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value as Class12SubjectId)}
                    className={inputCls}
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {`${s.name_hi} (${s.name_en})`}
                      </option>
                    ))}
                  </select>
                  {(itemType === 'material' || itemType === 'mcq') && (
                    <select
                      value={chapterId}
                      onChange={(e) => setChapterId(e.target.value)}
                      className={inputCls}
                    >
                      {chapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {`Ch ${c.chapter_number}: ${c.title_hi}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {itemType === 'material' && (
                <>
                  <select
                    value={matCategory}
                    onChange={(e) => setMatCategory(e.target.value as 'note' | 'important_qa' | 'book')}
                    className={inputCls}
                  >
                    <option value="note">Notes</option>
                    <option value="important_qa">Important Q&amp;A</option>
                    <option value="book">Book / NCERT</option>
                  </select>
                  <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Title *" required className={inputCls} />
                  <textarea value={matContent} onChange={(e) => setMatContent(e.target.value)} placeholder="Notes Content *" rows={3} required className={inputCls} />
                </>
              )}

              {itemType === 'mcq' && (
                <>
                  <textarea value={mcqQ} onChange={(e) => setMcqQ(e.target.value)} placeholder="Prashn (Question) *" rows={2} required className={inputCls} />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A *" required className={inputCls} />
                    <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B *" required className={inputCls} />
                    <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C *" required className={inputCls} />
                    <input value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D *" required className={inputCls} />
                  </div>
                  <select value={correctOpt} onChange={(e) => setCorrectOpt(e.target.value as 'A' | 'B' | 'C' | 'D')} className={inputCls}>
                    <option value="A">Sahi Uttar: A</option>
                    <option value="B">Sahi Uttar: B</option>
                    <option value="C">Sahi Uttar: C</option>
                    <option value="D">Sahi Uttar: D</option>
                  </select>
                </>
              )}

              {itemType === 'pyq' && (
                <>
                  <input type="number" value={pyqYear} onChange={(e) => setPyqYear(e.target.value)} placeholder="Year (2016-2026)" required className={inputCls} />
                  <textarea value={pyqQ} onChange={(e) => setPyqQ(e.target.value)} placeholder="PYQ Question *" rows={2} required className={inputCls} />
                  <textarea value={pyqA} onChange={(e) => setPyqA(e.target.value)} placeholder="Answer *" rows={2} required className={inputCls} />
                </>
              )}

              {itemType === 'chapter' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input type="number" value={chNum} onChange={(e) => setChNum(e.target.value)} placeholder="Ch No." required className={inputCls} />
                  <input value={chUnit} onChange={(e) => setChUnit(e.target.value)} placeholder="Unit" className={inputCls} />
                  <input value={chTitle} onChange={(e) => setChTitle(e.target.value)} placeholder="Chapter Title *" required className={inputCls} />
                </div>
              )}

              {itemType === 'announcement' && (
                <>
                  <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Notice Title *" required className={inputCls} />
                  <textarea value={noticeMsg} onChange={(e) => setNoticeMsg(e.target.value)} placeholder="Notice Message *" rows={3} required className={inputCls} />
                </>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 text-sm font-extrabold text-[#051410] hover:bg-emerald-400 disabled:opacity-60 sm:w-auto"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                <span>Save / ADD Karo</span>
              </button>
            </form>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {loadingList ? (
                <p className="py-4 text-center text-xs text-[#959BB0]">Loading...</p>
              ) : listRows.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#959BB0]">Koi record nahi mila.</p>
              ) : (
                listRows.map((row) => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#F4F1E8]">{row.title}</p>
                      <p className="truncate text-[11px] text-[#959BB0]">{row.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete(row.id)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
