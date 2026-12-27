import { useCallback, useEffect, useState } from 'react';
import {
  Edit3,
  ExternalLink,
  FileText,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Language } from '../types.ts';
import type { Class12SubjectId } from '../data/class12/types.ts';
import { CLASS12_SUBJECTS } from '../data/class12/syllabus.ts';
import { apiRequest } from '../lib/api.ts';
import { AdminClass12PyqManageBox } from './AdminClass12PyqManageBox.tsx';
import {
  IDLE_UPLOAD_PROGRESS,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';

export type C12AdminTab =
  | 'overview'
  | 'subjects'
  | 'chapters'
  | 'notes'
  | 'pdfs'
  | 'pyqs'
  | 'books'
  | 'tests'
  | 'notices'
  | 'ai_limits'
  | 'analytics'
  | 'activity';

interface TabProps {
  tab: C12AdminTab;
  lang: Language;
  subjects: any[];
  isAdmin?: boolean;
  onChanged: () => void;
}

const inputCls =
  'min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs sm:text-sm text-[#F4F1E8] placeholder-[#7B8499] focus:border-[#D9A93E] focus:outline-none';

export function AdminClass12CmsTabs(props: TabProps) {
  if (!props.isAdmin) return null;
  return <AdminClass12CmsTabsInner {...props} />;
}

function AdminClass12CmsTabsInner({ tab, lang, subjects, isAdmin = false, onChanged }: TabProps) {
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pdfUploadProgress, setPdfUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);
  const subList = subjects.length ? subjects : CLASS12_SUBJECTS;

  const notify = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    if (type === 'ok') onChanged();
  };

  // --- Shared filter ---
  const [filterSub, setFilterSub] = useState<string>('hindi');
  const [chapters, setChapters] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<{ bySubject: any[]; recentAttempts: any[]; topChapters: any[] } | null>(null);

  // --- Subject Edit ---
  const [editSub, setEditSub] = useState<any | null>(null);

  // --- Chapter Form ---
  const [editChId, setEditChId] = useState<number | null>(null);
  const [chNum, setChNum] = useState('1');
  const [chUnit, setChUnit] = useState('इकाई 1');
  const [chTitleHi, setChTitleHi] = useState('');
  const [chMarks, setChMarks] = useState('5 Marks');
  const [chNotes, setChNotes] = useState('');

  // --- Notes / Books Form ---
  const [editMatId, setEditMatId] = useState<number | null>(null);
  const [matChId, setMatChId] = useState('');
  const [matCat, setMatCat] = useState<'note' | 'important_qa' | 'book'>('note');
  const [matTitle, setMatTitle] = useState('');
  const [matContent, setMatContent] = useState('');
  const [matAnswer, setMatAnswer] = useState('');

  // --- PDF Upload Form ---
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfTitle, setPdfTitle] = useState('');
  const [pdfCat, setPdfCat] = useState('note');
  const [pdfChId, setPdfChId] = useState('');
  const [pdfPrem, setPdfPrem] = useState(true);

  // --- PYQ Form ---
  const [pyqYear, setPyqYear] = useState('2025');
  const [pyqType, setPyqType] = useState<'mcq' | 'short' | 'long'>('short');
  const [pyqMarks, setPyqMarks] = useState('2');
  const [pyqQ, setPyqQ] = useState('');
  const [pyqA, setPyqA] = useState('');

  // --- Paper Form ---
  const [paperYear, setPaperYear] = useState('2025');
  const [paperCode, setPaperCode] = useState('302');
  const [paperSet, setPaperSet] = useState('Set A');
  const [paperTitle, setPaperTitle] = useState('');

  // --- Online Mock Test Form ---
  const [editTestId, setEditTestId] = useState<number | null>(null);
  const [testTitle, setTestTitle] = useState('');
  const [testSub, setTestSub] = useState('all');
  const [testQCount, setTestQCount] = useState('20');
  const [testMins, setTestMins] = useState('30');
  const [testPrem, setTestPrem] = useState(true);

  // --- Notice Form ---
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // --- AI Limits ---
  const [aiFree, setAiFree] = useState('5');
  const [aiPrem, setAiPrem] = useState('100');
  const [aiEnabled, setAiEnabled] = useState(true);

  const loadTabData = useCallback(async () => {
    setMsg(null);
    try {
      if (tab === 'chapters' || tab === 'notes' || tab === 'books' || tab === 'pdfs') {
        const chRes = await apiRequest<{ chapters: any[] }>(`/api/admin/class12/chapters?subject_id=${encodeURIComponent(filterSub)}`);
        setChapters(chRes.chapters || []);
        if (chRes.chapters?.[0]) {
          setMatChId((prev) => (chRes.chapters.some((c: any) => String(c.id) === prev) ? prev : String(chRes.chapters[0].id)));
        }
      }
      if (tab === 'notes') {
        const res = await apiRequest<{ materials: any[] }>(`/api/admin/class12/materials?subject_id=${encodeURIComponent(filterSub)}`);
        setItems((res.materials || []).filter((m) => m.category !== 'book'));
      } else if (tab === 'books') {
        const res = await apiRequest<{ materials: any[] }>(`/api/admin/class12/materials?subject_id=${encodeURIComponent(filterSub)}&category=book`);
        setItems(res.materials || []);
      } else if (tab === 'pdfs') {
        const res = await apiRequest<{ pdfs: any[] }>('/api/admin/class12/pdfs');
        setItems(res.pdfs || []);
      } else if (tab === 'pyqs') {
        const [pRes, bRes] = await Promise.all([
          apiRequest<{ pyqs: any[] }>(`/api/admin/class12/pyqs?subject_id=${encodeURIComponent(filterSub)}`),
          apiRequest<{ papers: any[] }>('/api/admin/class12/papers'),
        ]);
        setItems(pRes.pyqs || []);
        setPapers(bRes.papers || []);
      } else if (tab === 'tests') {
        const res = await apiRequest<{ tests: any[] }>('/api/admin/class12/online-tests');
        setItems(res.tests || []);
      } else if (tab === 'notices') {
        const res = await apiRequest<{ announcements: any[] }>('/api/admin/class12/announcements');
        setItems(res.announcements || []);
      } else if (tab === 'ai_limits') {
        const res = await apiRequest<{ limits: any }>('/api/admin/class12/ai-limits');
        if (res.limits) {
          setAiFree(String(res.limits.daily_free_limit ?? 5));
          setAiPrem(String(res.limits.daily_premium_limit ?? 100));
          setAiEnabled(Boolean(res.limits.enabled));
        }
      } else if (tab === 'analytics') {
        const res = await apiRequest<{ bySubject: any[]; recentAttempts: any[]; topChapters: any[] }>('/api/admin/class12/analytics');
        setAnalytics(res);
      } else if (tab === 'activity') {
        const res = await apiRequest<{ logs: any[] }>('/api/admin/class12/activity');
        setItems(res.logs || []);
      }
    } catch (err: any) {
      notify('err', err?.message || 'Data load nahi hua.');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, filterSub]);

  useEffect(() => {
    void loadTabData();
  }, [loadTabData]);

  const msgBanner = msg ? (
    <div
      className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${
        msg.type === 'ok'
          ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
          : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
      }`}
    >
      {msg.text}
    </div>
  ) : null;

  const subjectSelect = (
    <select value={filterSub} onChange={(e) => setFilterSub(e.target.value)} className={`${inputCls} max-w-xs`}>
      {subList.map((s) => (
        <option key={s.id} value={s.id}>
          {lang === 'en' ? s.name_en : `${s.name_hi} (${s.name_en})`}
        </option>
      ))}
    </select>
  );

  // 1. 6 VISHAY PRABANDHAN
  if (tab === 'subjects') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — 6 विषय प्रबंधन (Subjects)</h2>
        {msgBanner}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subList.map((s) => (
            <div key={s.id} className="space-y-2 rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs">
              <p className="font-bold text-[#E8BE59]">{`Code ${s.code} · ${s.theory_marks ?? 70}+${s.internal_marks ?? 30} Marks`}</p>
              <p className="text-sm font-extrabold text-[#F4F1E8]">{`${s.name_hi} (${s.name_en})`}</p>
              <p className="text-[#959BB0]">{s.book_title_hi || s.tagline_hi}</p>
              <p className="text-[#C7C4B8]">{`${s.chapter_count ?? 0} Ch · ${s.note_count ?? 0} Notes · ${s.mcq_count ?? 0} MCQs · ${s.pyq_count ?? 0} PYQs`}</p>
              <button
                type="button"
                onClick={() => setEditSub({ ...s })}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 px-3 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit Subject</span>
              </button>
            </div>
          ))}
        </div>

        {editSub && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await apiRequest(`/api/admin/class12/subjects/${editSub.id}`, {
                  method: 'PUT',
                  body: JSON.stringify(editSub),
                });
                notify('ok', `✅ ${editSub.name_hi} update ho gaya!`);
                setEditSub(null);
              } catch (err: any) {
                notify('err', err?.message || 'Update fail hua.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3 rounded-xl border border-[#D9A93E]/60 bg-[#071124] p-4"
          >
            <p className="text-xs font-extrabold text-[#E8BE59]">{`Edit: ${editSub.id}`}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input value={editSub.name_hi || ''} onChange={(e) => setEditSub({ ...editSub, name_hi: e.target.value })} placeholder="Hindi Name" className={inputCls} />
              <input value={editSub.name_en || ''} onChange={(e) => setEditSub({ ...editSub, name_en: e.target.value })} placeholder="English Name" className={inputCls} />
              <input value={editSub.book_title_hi || ''} onChange={(e) => setEditSub({ ...editSub, book_title_hi: e.target.value })} placeholder="Book / NCERT Title" className={inputCls} />
              <input value={editSub.tagline_hi || ''} onChange={(e) => setEditSub({ ...editSub, tagline_hi: e.target.value })} placeholder="Tagline" className={inputCls} />
              <input type="number" value={editSub.theory_marks ?? 70} onChange={(e) => setEditSub({ ...editSub, theory_marks: Number(e.target.value) })} placeholder="Theory Marks" className={inputCls} />
              <input type="number" value={editSub.internal_marks ?? 30} onChange={(e) => setEditSub({ ...editSub, internal_marks: Number(e.target.value) })} placeholder="Internal / Practical Marks" className={inputCls} />
            </div>
            <div className="flex gap-2">
              <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-[#051410]">
                <Save className="h-3.5 w-3.5" />
                <span>Save Subject</span>
              </button>
              <button type="button" onClick={() => setEditSub(null)} className="min-h-[38px] rounded-xl border border-[#1E3766] px-4 text-xs font-bold text-[#C7C4B8]">Cancel</button>
            </div>
          </form>
        )}
      </section>
    );
  }

  // 2. ADHYAY PRABANDHAN
  if (tab === 'chapters') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — अध्याय प्रबंधन (Chapters)</h2>
          {subjectSelect}
        </div>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              if (editChId) {
                await apiRequest(`/api/admin/class12/chapters/${editChId}`, {
                  method: 'PUT',
                  body: JSON.stringify({ chapter_number: Number(chNum), unit_hi: chUnit, title_hi: chTitleHi, marks_weightage: chMarks, syllabus_notes_hi: chNotes }),
                });
                notify('ok', '✅ Chapter update ho gaya!');
              } else {
                await apiRequest('/api/admin/class12/chapters', {
                  method: 'POST',
                  body: JSON.stringify({ subject_id: filterSub, chapter_number: Number(chNum), unit_hi: chUnit, title_hi: chTitleHi, marks_weightage: chMarks, syllabus_notes_hi: chNotes }),
                });
                notify('ok', '✅ Naya Chapter ADD ho gaya!');
              }
              setEditChId(null);
              setChTitleHi('');
              setChNotes('');
              await loadTabData();
            } catch (err: any) {
              notify('err', err?.message || 'Save fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <p className="text-xs font-extrabold text-[#E8BE59]">{editChId ? 'Chapter Edit Karein' : 'Naya Chapter Add Karein'}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input type="number" value={chNum} onChange={(e) => setChNum(e.target.value)} placeholder="Ch No." required className={inputCls} />
            <input value={chUnit} onChange={(e) => setChUnit(e.target.value)} placeholder="Unit" className={inputCls} />
            <input value={chTitleHi} onChange={(e) => setChTitleHi(e.target.value)} placeholder="Chapter Title *" required className={inputCls} />
            <input value={chMarks} onChange={(e) => setChMarks(e.target.value)} placeholder="Marks" className={inputCls} />
          </div>
          <textarea value={chNotes} onChange={(e) => setChNotes(e.target.value)} placeholder="Syllabus Notes (optional)" rows={2} className={inputCls} />
          <div className="flex gap-2">
            <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-[#051410]">
              <Plus className="h-4 w-4" />
              <span>{editChId ? 'Update Chapter' : 'Add Chapter'}</span>
            </button>
            {editChId && (
              <button type="button" onClick={() => { setEditChId(null); setChTitleHi(''); setChNotes(''); }} className="min-h-[38px] rounded-xl border border-[#1E3766] px-4 text-xs font-bold text-[#C7C4B8]">Cancel</button>
            )}
          </div>
        </form>

        <div className="space-y-2">
          {chapters.map((c) => (
            <div key={c.id} className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#F4F1E8]">{`Ch ${c.chapter_number}: ${c.title_hi}`}</p>
                <p className="text-[11px] text-[#959BB0]">{`${c.unit_hi} · ${c.marks_weightage} · ${c.chapter_number === 1 ? 'FREE' : '₹49 LOCK'}`}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditChId(c.id);
                    setChNum(String(c.chapter_number));
                    setChUnit(c.unit_hi || 'इकाई 1');
                    setChTitleHi(c.title_hi || '');
                    setChMarks(c.marks_weightage || '5 Marks');
                    setChNotes(c.syllabus_notes_hi || '');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 px-3 text-[11px] font-bold text-[#F6DC8C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/class12/chapters/${c.id}`, { method: 'DELETE' });
                    notify('ok', '🗑️ Chapter delete ho gaya.');
                    await loadTabData();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 3. NOTES STUDIO & 6. BOOKS / NCERT
  if (tab === 'notes' || tab === 'books') {
    const isBook = tab === 'books';
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#F6DC8C]">
            {isBook ? 'Class 12th — पुस्तकें / NCERT (Books)' : 'Class 12th — नोट्स स्टूडियो (Notes & Q&A)'}
          </h2>
          {subjectSelect}
        </div>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const payload = {
                subject_id: filterSub,
                chapter_id: Number(matChId),
                category: isBook ? 'book' : matCat,
                title_hi: matTitle,
                content_hi: matContent,
                answer_hi: matAnswer,
              };
              if (editMatId) {
                await apiRequest(`/api/admin/class12/materials/${editMatId}`, { method: 'PUT', body: JSON.stringify(payload) });
                notify('ok', '✅ Update ho gaya!');
              } else {
                await apiRequest('/api/admin/class12/materials', { method: 'POST', body: JSON.stringify(payload) });
                notify('ok', `✅ ${isBook ? 'Book' : 'Note'} ADD ho gaya!`);
              }
              setEditMatId(null);
              setMatTitle('');
              setMatContent('');
              setMatAnswer('');
              await loadTabData();
            } catch (err: any) {
              notify('err', err?.message || 'Save fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select value={matChId} onChange={(e) => setMatChId(e.target.value)} className={inputCls} disabled={Boolean(editMatId)}>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>{`Ch ${c.chapter_number}: ${c.title_hi}`}</option>
              ))}
            </select>
            {!isBook && (
              <select value={matCat} onChange={(e) => setMatCat(e.target.value as 'note' | 'important_qa')} className={inputCls} disabled={Boolean(editMatId)}>
                <option value="note">Chapter Note</option>
                <option value="important_qa">Important Q&amp;A</option>
              </select>
            )}
          </div>
          <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Title *" required className={inputCls} />
          <textarea value={matContent} onChange={(e) => setMatContent(e.target.value)} placeholder="Content / Question *" rows={3} required className={inputCls} />
          {!isBook && matCat === 'important_qa' && (
            <textarea value={matAnswer} onChange={(e) => setMatAnswer(e.target.value)} placeholder="Answer" rows={2} className={inputCls} />
          )}
          <div className="flex gap-2">
            <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-[#051410]">
              <Plus className="h-4 w-4" />
              <span>{editMatId ? 'Update' : isBook ? 'Add Book' : 'Add Note'}</span>
            </button>
            {editMatId && (
              <button type="button" onClick={() => { setEditMatId(null); setMatTitle(''); setMatContent(''); setMatAnswer(''); }} className="min-h-[38px] rounded-xl border border-[#1E3766] px-4 text-xs font-bold text-[#C7C4B8]">Cancel</button>
            )}
          </div>
        </form>

        <div className="space-y-2">
          {items.map((m) => (
            <div key={m.id} className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold text-[#F4F1E8]">{m.title_hi}</p>
                <p className="truncate text-[11px] text-[#959BB0]">{`Ch ${m.chapter_number ?? '?'} · ${m.category} · ${m.content_hi?.slice(0, 80) || ''}`}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditMatId(m.id);
                    setMatChId(String(m.chapter_id));
                    if (m.category === 'important_qa' || m.category === 'note') setMatCat(m.category);
                    setMatTitle(m.title_hi || '');
                    setMatContent(m.content_hi || '');
                    setMatAnswer(m.answer_hi || '');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 px-3 text-[11px] font-bold text-[#F6DC8C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/class12/materials/${m.id}`, { method: 'DELETE' });
                    notify('ok', '🗑️ Delete ho gaya.');
                    await loadTabData();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 4. PDF UPLOAD CENTER
  if (tab === 'pdfs') {
    return (
      <section id="c12-pdf-studio" className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — PDF Upload Center</h2>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!pdfFile) {
              notify('err', 'Pehle PDF file chunein.');
              return;
            }
            setBusy(true);
            try {
              const up = await uploadFileDirectToSupabase({
                file: pdfFile,
                kind: 'pdf',
                folder: `c12-${filterSub}-${pdfCat}`,
                onProgress: setPdfUploadProgress,
              });
              await apiRequest('/api/admin/class12/pdfs', {
                method: 'POST',
                body: JSON.stringify({
                  subject_id: filterSub,
                  chapter_id: pdfChId || undefined,
                  category: pdfCat,
                  title_hi: pdfTitle || up.originalName,
                  is_premium: pdfPrem ? '1' : '0',
                  pdf_url: up.publicUrl,
                  original_name: up.originalName,
                  size_bytes: up.sizeBytes,
                  mime_type: up.mimeType,
                }),
              });
              setPdfFile(null);
              setPdfTitle('');
              setPdfUploadProgress(IDLE_UPLOAD_PROGRESS);
              notify('ok', '✅ Class 12th PDF Upload ho gaya!');
              await loadTabData();
            } catch (err: any) {
              notify('err', err?.message || 'PDF upload fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {subjectSelect}
            <select value={pdfCat} onChange={(e) => setPdfCat(e.target.value)} className={inputCls}>
              <option value="note">Notes PDF</option>
              <option value="book">Book / NCERT PDF</option>
              <option value="pyq">PYQ PDF</option>
              <option value="paper">Board Paper PDF</option>
              <option value="general">Other PDF</option>
            </select>
            <select value={pdfChId} onChange={(e) => setPdfChId(e.target.value)} className={inputCls}>
              <option value="">All / General Chapter</option>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>{`Ch ${c.chapter_number}: ${c.title_hi}`}</option>
              ))}
            </select>
          </div>
          <input value={pdfTitle} onChange={(e) => setPdfTitle(e.target.value)} placeholder="PDF Title *" className={inputCls} />
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-sky-400/60 bg-[#0B1830] px-4 py-2 text-xs text-sky-200">
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">{pdfFile ? pdfFile.name : 'PDF File Chuno (.pdf — Koi MB limit nahi)'}</span>
            <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} />
          </label>
          <DirectUploadProgress state={pdfUploadProgress} />
          <label className="flex items-center gap-2 text-xs text-[#C7C4B8]">
            <input type="checkbox" checked={pdfPrem} onChange={(e) => setPdfPrem(e.target.checked)} />
            <span>Class 12th Premium (₹49) lock lagao</span>
          </label>
          <button disabled={busy} type="submit" className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-extrabold text-white hover:bg-blue-500">
            <Upload className="h-4 w-4" />
            <span>{busy ? 'Upload ho raha hai...' : 'PDF Upload Karo'}</span>
          </button>
        </form>

        <div className="space-y-2">
          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#959BB0]">Abhi koi Class 12 PDF upload nahi hui hai.</p>
          ) : (
            items.map((p) => (
              <div key={p.id} className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0 text-sky-400" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#F4F1E8]">{p.title_hi}</p>
                    <p className="text-[11px] text-[#959BB0]">{`${p.subject_id} · ${p.category} · ${Math.round((p.size_bytes || 0) / 1024)} KB · ${p.is_premium ? 'LOCKED' : 'FREE'}`}</p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-400/50 px-3 text-[11px] font-bold text-sky-200">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Kholo</span>
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/admin/class12/pdfs/${p.id}`, { method: 'DELETE' });
                      notify('ok', '🗑️ PDF delete ho gaya.');
                      await loadTabData();
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    );
  }

  // 5. PYQ MANAGE KARO (5-YEAR PYQ 2022–2026) & BOARD PAPERS
  if (tab === 'pyqs') {
    return (
      <section className="space-y-6 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <AdminClass12PyqManageBox isAdmin={isAdmin} subjects={subList} onChanged={onChanged} />

        <div className="border-t border-[#1E3766] pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-[#F6DC8C]">Board Papers Management</h3>
            {subjectSelect}
          </div>
          {msgBanner}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await apiRequest('/api/admin/class12/papers', {
                  method: 'POST',
                  body: JSON.stringify({
                    subject_id: filterSub,
                    year: Number(paperYear),
                    paper_code: paperCode,
                    set_label: paperSet,
                    title_hi: paperTitle,
                  }),
                });
                setPaperTitle('');
                notify('ok', '✅ Board Paper ADD ho gaya!');
                await loadTabData();
              } catch (err: any) {
                notify('err', err?.message || 'Paper add fail hua.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
          >
            <p className="text-xs font-extrabold text-[#E8BE59]">Naya Board Paper Add Karein</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input type="number" value={paperYear} onChange={(e) => setPaperYear(e.target.value)} placeholder="Year" className={inputCls} />
              <input value={paperCode} onChange={(e) => setPaperCode(e.target.value)} placeholder="Code" className={inputCls} />
              <input value={paperSet} onChange={(e) => setPaperSet(e.target.value)} placeholder="Set A" className={inputCls} />
              <input value={paperTitle} onChange={(e) => setPaperTitle(e.target.value)} placeholder="Paper Title *" required className={inputCls} />
            </div>
            <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-extrabold text-white">
              <Plus className="h-4 w-4" />
              <span>Add Board Paper</span>
            </button>
          </form>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-[#E8BE59]">{`Board Papers (${papers.length})`}</p>
          {papers.slice(0, 20).map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#F4F1E8]">{b.title_hi}</p>
                <p className="text-[11px] text-[#959BB0]">{`${b.subject_id} · ${b.year} · ${b.set_label}`}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/admin/class12/papers/${b.id}`, { method: 'DELETE' });
                  notify('ok', '🗑️ Paper delete ho gaya.');
                  await loadTabData();
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 7. ONLINE MOCK TEST
  if (tab === 'tests') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — ऑनलाइन मॉक टेस्ट (Online Mock Tests)</h2>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              const payload = {
                title_hi: testTitle,
                subject_id: testSub,
                question_count: Number(testQCount),
                duration_minutes: Number(testMins),
                is_premium: testPrem,
              };
              if (editTestId) {
                await apiRequest(`/api/admin/class12/online-tests/${editTestId}`, { method: 'PUT', body: JSON.stringify(payload) });
                notify('ok', '✅ Test update ho gaya!');
              } else {
                await apiRequest('/api/admin/class12/online-tests', { method: 'POST', body: JSON.stringify(payload) });
                notify('ok', '✅ Mock Test ADD ho gaya!');
              }
              setEditTestId(null);
              setTestTitle('');
              await loadTabData();
            } catch (err: any) {
              notify('err', err?.message || 'Test save fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <input value={testTitle} onChange={(e) => setTestTitle(e.target.value)} placeholder="Mock Test Title *" required className={inputCls} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select value={testSub} onChange={(e) => setTestSub(e.target.value)} className={inputCls}>
              <option value="all">Sabhi 6 Vishay (Full Mock)</option>
              {subList.map((s) => (
                <option key={s.id} value={s.id}>{s.name_hi}</option>
              ))}
            </select>
            <input type="number" value={testQCount} onChange={(e) => setTestQCount(e.target.value)} placeholder="Questions" className={inputCls} />
            <input type="number" value={testMins} onChange={(e) => setTestMins(e.target.value)} placeholder="Minutes" className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs text-[#C7C4B8]">
            <input type="checkbox" checked={testPrem} onChange={(e) => setTestPrem(e.target.checked)} />
            <span>Class 12th Premium (₹49) test</span>
          </label>
          <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-[#051410]">
            <Plus className="h-4 w-4" />
            <span>{editTestId ? 'Update Test' : 'Add Test'}</span>
          </button>
        </form>

        <div className="space-y-2">
          {items.map((t) => (
            <div key={t.id} className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#F4F1E8]">{t.title_hi}</p>
                <p className="text-[11px] text-[#959BB0]">{`${t.subject_id} · ${t.question_count} Qs · ${t.duration_minutes} min · ${t.is_premium ? '₹49' : 'FREE'}`}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditTestId(t.id);
                    setTestTitle(t.title_hi || '');
                    setTestSub(t.subject_id || 'all');
                    setTestQCount(String(t.question_count || 20));
                    setTestMins(String(t.duration_minutes || 30));
                    setTestPrem(Boolean(t.is_premium));
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D9A93E]/60 px-3 text-[11px] font-bold text-[#F6DC8C]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/class12/online-tests/${t.id}`, { method: 'DELETE' });
                    notify('ok', '🗑️ Test delete ho gaya.');
                    await loadTabData();
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 8. NOTICES / SUCHNAYEIN
  if (tab === 'notices') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — सूचनाएँ एवं अलर्ट (Notices)</h2>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await apiRequest('/api/admin/class12/announcements', {
                method: 'POST',
                body: JSON.stringify({ title_hi: noticeTitle, message_hi: noticeMsg }),
              });
              setNoticeTitle('');
              setNoticeMsg('');
              notify('ok', '✅ Class 12th Notice publish ho gaya!');
              await loadTabData();
            } catch (err: any) {
              notify('err', err?.message || 'Notice fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <input value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} placeholder="Notice Title *" required className={inputCls} />
          <textarea value={noticeMsg} onChange={(e) => setNoticeMsg(e.target.value)} placeholder="Notice Message *" rows={3} required className={inputCls} />
          <button disabled={busy} type="submit" className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-extrabold text-[#051410]">
            <Plus className="h-4 w-4" />
            <span>Add Notice</span>
          </button>
        </form>
        <div className="space-y-2">
          {items.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#F4F1E8]">{a.title_hi}</p>
                <p className="mt-0.5 text-[11px] text-[#C7C4B8]">{a.message_hi}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiRequest(`/api/admin/class12/announcements/${a.id}`, { method: 'DELETE' });
                  notify('ok', '🗑️ Notice delete ho gaya.');
                  await loadTabData();
                }}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 9. AI DOUBT SEEMA
  if (tab === 'ai_limits') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — AI Doubt सीमा (Limits)</h2>
        {msgBanner}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await apiRequest('/api/admin/class12/ai-limits', {
                method: 'PUT',
                body: JSON.stringify({
                  daily_free_limit: Number(aiFree),
                  daily_premium_limit: Number(aiPrem),
                  enabled: aiEnabled,
                }),
              });
              notify('ok', '✅ Class 12th AI Doubt Limit save ho gayi!');
            } catch (err: any) {
              notify('err', err?.message || 'Save fail hua.');
            } finally {
              setBusy(false);
            }
          }}
          className="max-w-md space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
        >
          <label className="block space-y-1 text-xs text-[#C7C4B8]">
            <span>Free Student Daily Limit</span>
            <input type="number" value={aiFree} onChange={(e) => setAiFree(e.target.value)} className={inputCls} />
          </label>
          <label className="block space-y-1 text-xs text-[#C7C4B8]">
            <span>Premium Student Daily Limit</span>
            <input type="number" value={aiPrem} onChange={(e) => setAiPrem(e.target.value)} className={inputCls} />
          </label>
          <label className="flex items-center gap-2 text-xs text-[#C7C4B8]">
            <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
            <span>Class 12th AI Doubt Solver ON rakho</span>
          </label>
          <button disabled={busy} type="submit" className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-500 px-5 text-xs font-extrabold text-[#051410]">
            <Save className="h-4 w-4" />
            <span>Save Limit</span>
          </button>
        </form>
      </section>
    );
  }

  // 10. PRADARSHAN ANALYTICS
  if (tab === 'analytics') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — प्रदर्शन Analytics</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(analytics?.bySubject || []).length === 0 ? (
            <p className="col-span-full py-4 text-center text-xs text-[#959BB0]">Abhi Class 12 me koi test attempt nahi hua hai.</p>
          ) : (
            (analytics?.bySubject || []).map((row) => (
              <div key={row.subject_id} className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 text-xs">
                <p className="font-bold uppercase text-[#E8BE59]">{row.subject_id}</p>
                <p className="mt-1 text-lg font-extrabold text-[#F4F1E8]">{`${row.avg_score ?? 0}% Avg`}</p>
                <p className="text-[#959BB0]">{`${row.attempt_count} Attempts · ${row.pass_count} Pass`}</p>
              </div>
            ))
          )}
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-[#E8BE59]">Top Studied Chapters (Class 12)</p>
          {(analytics?.topChapters || []).map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs">
              <span className="truncate text-[#F4F1E8]">{`${c.subject_id} · Ch ${c.chapter_number}: ${c.title_hi}`}</span>
              <span className="shrink-0 font-mono font-bold text-emerald-300">{`${c.learners} learners`}</span>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // 11. GATIVIDHI REPORT (ACTIVITY LOGS)
  if (tab === 'activity') {
    return (
      <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-5">
        <h2 className="text-base font-extrabold text-[#F6DC8C]">Class 12th — गतिविधि रिपोर्ट (Activity Report)</h2>
        <div className="space-y-2">
          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#959BB0]">Abhi koi Class 12 activity record nahi hai.</p>
          ) : (
            items.map((log) => (
              <div key={log.id} className="flex flex-col gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <span className="mr-2 rounded bg-[#D9A93E]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#F6DC8C]">{log.action_type}</span>
                  <span className="font-semibold text-[#F4F1E8]">{`${log.user_name}: `}</span>
                  <span className="text-[#C7C4B8]">{log.detail}</span>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-[#959BB0]">
                  {log.created_at ? new Date(log.created_at).toLocaleString('hi-IN') : ''}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    );
  }

  return null;
}

export function Class12AddQuestionModal({
  mode,
  subjects,
  onClose,
  onAdded,
}: {
  mode: 'single' | 'bulk';
  subjects: any[];
  onClose: () => void;
  onAdded: () => void;
}) {
  const subList = subjects.length ? subjects : CLASS12_SUBJECTS;
  const [sub, setSub] = useState<Class12SubjectId>('hindi');
  const [chapters, setChapters] = useState<any[]>([]);
  const [chId, setChId] = useState('');
  const [q, setQ] = useState('');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [c, setC] = useState('');
  const [d, setD] = useState('');
  const [ans, setAns] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [exp, setExp] = useState('');
  const [bulkMode, setBulkMode] = useState<'mcq' | 'notes'>('mcq');
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    void apiRequest<{ chapters: any[] }>(`/api/admin/class12/chapters?subject_id=${encodeURIComponent(sub)}`)
      .then((res) => {
        setChapters(res.chapters || []);
        setChId(res.chapters?.[0] ? String(res.chapters[0].id) : '');
      })
      .catch(() => setChapters([]));
  }, [sub]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-base font-extrabold text-[#F6DC8C]">
          {mode === 'single' ? 'Class 12th — Add Question (MCQ)' : 'Class 12th — Bulk Upload (MCQ / Notes)'}
        </h3>
        {err && <p className="rounded-xl border border-rose-500/50 bg-rose-950/50 px-3 py-2 text-xs font-bold text-rose-200">{err}</p>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <select value={sub} onChange={(e) => setSub(e.target.value as Class12SubjectId)} className={inputCls}>
            {subList.map((s) => (
              <option key={s.id} value={s.id}>{`${s.name_hi} (${s.name_en})`}</option>
            ))}
          </select>
          <select value={chId} onChange={(e) => setChId(e.target.value)} className={inputCls}>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>{`Ch ${ch.chapter_number}: ${ch.title_hi}`}</option>
            ))}
          </select>
        </div>

        {mode === 'single' ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErr('');
              try {
                await apiRequest('/api/admin/class12/mcqs', {
                  method: 'POST',
                  body: JSON.stringify({
                    subject_id: sub,
                    chapter_id: Number(chId),
                    question_hi: q,
                    option_a_hi: a,
                    option_b_hi: b,
                    option_c_hi: c,
                    option_d_hi: d,
                    correct_option: ans,
                    explanation_hi: exp,
                  }),
                });
                onAdded();
                onClose();
              } catch (er: any) {
                setErr(er?.message || 'Save fail hua.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <textarea value={q} onChange={(e) => setQ(e.target.value)} placeholder="Prashn (Question) *" rows={2} required className={inputCls} />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input value={a} onChange={(e) => setA(e.target.value)} placeholder="Option A *" required className={inputCls} />
              <input value={b} onChange={(e) => setB(e.target.value)} placeholder="Option B *" required className={inputCls} />
              <input value={c} onChange={(e) => setC(e.target.value)} placeholder="Option C *" required className={inputCls} />
              <input value={d} onChange={(e) => setD(e.target.value)} placeholder="Option D *" required className={inputCls} />
            </div>
            <select value={ans} onChange={(e) => setAns(e.target.value as 'A' | 'B' | 'C' | 'D')} className={inputCls}>
              <option value="A">Sahi Option: A</option>
              <option value="B">Sahi Option: B</option>
              <option value="C">Sahi Option: C</option>
              <option value="D">Sahi Option: D</option>
            </select>
            <input value={exp} onChange={(e) => setExp(e.target.value)} placeholder="Explanation (optional)" className={inputCls} />
            <div className="flex gap-2">
              <button disabled={busy} type="submit" className="min-h-[40px] rounded-xl bg-emerald-500 px-5 text-xs font-extrabold text-[#051410]">Add Question</button>
              <button type="button" onClick={onClose} className="min-h-[40px] rounded-xl border border-[#1E3766] px-4 text-xs font-bold text-[#C7C4B8]">Cancel</button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setErr('');
              try {
                await apiRequest('/api/admin/class12/bulk', {
                  method: 'POST',
                  body: JSON.stringify({
                    mode: bulkMode,
                    subject_id: sub,
                    chapter_id: Number(chId),
                    raw_text: rawText,
                  }),
                });
                onAdded();
                onClose();
              } catch (er: any) {
                setErr(er?.message || 'Bulk upload fail hua.');
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setBulkMode('mcq')} className={`min-h-[38px] rounded-xl text-xs font-bold ${bulkMode === 'mcq' ? 'bg-[#D9A93E] text-[#071124]' : 'border border-[#1E3766] text-[#C7C4B8]'}`}>Bulk MCQs</button>
              <button type="button" onClick={() => setBulkMode('notes')} className={`min-h-[38px] rounded-xl text-xs font-bold ${bulkMode === 'notes' ? 'bg-[#D9A93E] text-[#071124]' : 'border border-[#1E3766] text-[#C7C4B8]'}`}>Bulk Notes</button>
            </div>
            <p className="text-[11px] text-[#959BB0]">
              {bulkMode === 'mcq'
                ? 'Har line: Question | Opt A | Opt B | Opt C | Opt D | A | Explanation'
                : 'Har line: Note Title | Note Content'}
            </p>
            <textarea value={rawText} onChange={(e) => setRawText(e.target.value)} rows={6} required placeholder={bulkMode === 'mcq' ? 'Prashn 1 | A1 | B1 | C1 | D1 | A | Vyakhya' : 'Adhyay Saar | Yaha notes likhein...'} className={inputCls} />
            <div className="flex gap-2">
              <button disabled={busy} type="submit" className="min-h-[40px] rounded-xl bg-amber-500 px-5 text-xs font-extrabold text-[#071124]">Bulk Upload</button>
              <button type="button" onClick={onClose} className="min-h-[40px] rounded-xl border border-[#1E3766] px-4 text-xs font-bold text-[#C7C4B8]">Cancel</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
