import { useCallback, useEffect, useRef, useState } from 'react';
import { Edit3, Plus, Save, Trash2, X } from 'lucide-react';
import { CLASS12_SUBJECTS } from '../data/class12/syllabus.ts';
import { apiRequest } from '../lib/api.ts';

interface ChapterOption {
  id: number;
  subject_id: string;
  chapter_number: number;
  title_hi: string;
  title_en: string;
}

interface PyqRow {
  id: number;
  subject_id: string;
  chapter_id: number | null;
  chapter_number?: number | null;
  chapter_title_hi?: string | null;
  chapter_title_en?: string | null;
  year: number;
  question_type: string;
  marks: number;
  question_hi: string;
  answer_hi: string;
  is_premium: number;
}

interface Props {
  isAdmin?: boolean;
  subjects?: any[];
  onChanged?: () => void;
}

const PYQ_YEARS = [2026, 2025, 2024, 2023, 2022] as const;

const SUBJECT_ORDER = [
  { id: 'hindi', label: 'Hindi' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'physics', label: 'Physics' },
  { id: 'maths', label: 'Maths' },
  { id: 'biology', label: 'Biology' },
  { id: 'english', label: 'English' },
] as const;

const fieldCls =
  'min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2.5 text-sm text-[#F4F1E8] placeholder-[#7B8499] focus:border-[#D9A93E] focus:outline-none';

const labelCls = 'mb-1.5 block text-xs font-bold tracking-wide text-[#E8BE59]';

export function AdminClass12PyqManageBox(props: Props) {
  if (!props.isAdmin) return null;
  return <AdminClass12PyqManageBoxInner {...props} />;
}

function AdminClass12PyqManageBoxInner({ subjects, onChanged }: Props) {
  const formRef = useRef<HTMLDivElement | null>(null);
  const [selectedClass, setSelectedClass] = useState<'12'>('12');
  const [subjectId, setSubjectId] = useState<string>('hindi');
  const [chapterId, setChapterId] = useState<string>('');
  const [year, setYear] = useState<string>('2025');
  const [question, setQuestion] = useState<string>('');
  const [answer, setAnswer] = useState<string>('');
  const [marks, setMarks] = useState<string>('2 Marks');

  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [pendingChapterId, setPendingChapterId] = useState<string | null>(null);

  const [pyqs, setPyqs] = useState<PyqRow[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [listFilterSubject, setListFilterSubject] = useState<string>('all');
  const [listFilterYear, setListFilterYear] = useState<string>('all');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const subjectName = (id: string) => {
    const found =
      (subjects || []).find((s: any) => s.id === id) ||
      CLASS12_SUBJECTS.find((s) => s.id === id) ||
      SUBJECT_ORDER.find((s) => s.id === id);
    return found?.name_en || found?.label || id.toUpperCase();
  };

  const loadChapters = useCallback(async (sid: string, selectId?: string | null) => {
    setChaptersLoading(true);
    try {
      const res = await apiRequest<{ chapters: ChapterOption[] }>(
        `/api/admin/class12/chapters?subject_id=${encodeURIComponent(sid)}`
      );
      const list = res.chapters || [];
      setChapters(list);
      if (selectId && list.some((c) => String(c.id) === selectId)) {
        setChapterId(selectId);
      } else if (list.length > 0) {
        setChapterId((prev) => (list.some((c) => String(c.id) === prev) ? prev : String(list[0].id)));
      } else {
        setChapterId('');
      }
    } catch {
      setChapters([]);
      setChapterId('');
    } finally {
      setChaptersLoading(false);
    }
  }, []);

  const loadPyqs = useCallback(async () => {
    setListLoading(true);
    try {
      const qs = new URLSearchParams();
      if (listFilterSubject !== 'all') qs.set('subject_id', listFilterSubject);
      if (listFilterYear !== 'all') qs.set('year', listFilterYear);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await apiRequest<{ pyqs: PyqRow[] }>(`/api/admin/class12/pyqs${query}`);
      setPyqs(res.pyqs || []);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'PYQ list load nahi ho saki.' });
    } finally {
      setListLoading(false);
    }
  }, [listFilterSubject, listFilterYear]);

  useEffect(() => {
    const target = pendingChapterId;
    if (pendingChapterId !== null) setPendingChapterId(null);
    void loadChapters(subjectId, target);
  }, [subjectId, loadChapters]);

  useEffect(() => {
    void loadPyqs();
  }, [loadPyqs]);

  const parseNumericMarks = (raw: string): number => {
    const n = Number(String(raw || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) && n > 0 ? Math.min(100, n) : 2;
  };

  const resetFormFields = () => {
    setQuestion('');
    setAnswer('');
    setMarks('2 Marks');
    setEditingId(null);
  };

  const buildPayload = () => ({
    subject_id: subjectId,
    chapter_id: chapterId ? Number(chapterId) : null,
    year: Number(year),
    question_type: parseNumericMarks(marks) >= 4 ? 'long' : 'short',
    marks: parseNumericMarks(marks),
    question_hi: question.trim(),
    answer_hi: answer.trim(),
  });

  const handleAddNew = async () => {
    if (!question.trim() || !answer.trim()) {
      setNotice({ type: 'err', text: 'Kripya Prashn aur Uttar dono likhein.' });
      return;
    }
    if (!chapterId) {
      setNotice({ type: 'err', text: 'Kripya Chapter chunein.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest('/api/admin/class12/pyqs', {
        method: 'POST',
        body: JSON.stringify(buildPayload()),
      });
      resetFormFields();
      setNotice({
        type: 'ok',
        text: 'PYQ safalta se ADD ho gaya aur baccho wale app me dikhne laga!',
      });
      await loadPyqs();
      window.dispatchEvent(
        new CustomEvent('topper:pyq-updated', {
          detail: { classLevel: '12', subjectId, year: Number(year) },
        })
      );
      onChanged?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'PYQ add nahi ho saka.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (editingId === null) {
      await handleAddNew();
      return;
    }
    if (!question.trim() || !answer.trim()) {
      setNotice({ type: 'err', text: 'Kripya Prashn aur Uttar dono likhein.' });
      return;
    }
    if (!chapterId) {
      setNotice({ type: 'err', text: 'Kripya Chapter chunein.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/class12/pyqs/${editingId}`, {
        method: 'PUT',
        body: JSON.stringify(buildPayload()),
      });
      resetFormFields();
      setNotice({
        type: 'ok',
        text: 'PYQ badlav ke saath SAVE ho gaya!',
      });
      await loadPyqs();
      window.dispatchEvent(
        new CustomEvent('topper:pyq-updated', {
          detail: { classLevel: '12', subjectId, year: Number(year) },
        })
      );
      onChanged?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'PYQ save nahi ho saka.' });
    } finally {
      setBusy(false);
    }
  };

  const handleEditClick = (row: PyqRow) => {
    setEditingId(row.id);
    setConfirmDeleteId(null);
    setNotice(null);
    setSelectedClass('12');
    const chStr = row.chapter_id ? String(row.chapter_id) : '';
    if (row.subject_id !== subjectId) {
      setPendingChapterId(chStr);
      setSubjectId(row.subject_id);
    } else if (chStr) {
      setChapterId(chStr);
    }
    setYear(String(row.year));
    setQuestion(row.question_hi || '');
    setAnswer(row.answer_hi || '');
    setMarks(`${row.marks} Marks`);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmDelete = async (id: number) => {
    setBusy(true);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/class12/pyqs/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      if (editingId === id) resetFormFields();
      setNotice({ type: 'ok', text: 'Sirf chuna hua PYQ delete ho gaya.' });
      await loadPyqs();
      window.dispatchEvent(
        new CustomEvent('topper:pyq-updated', {
          detail: { classLevel: '12', subjectId, year: Number(year) },
        })
      );
      onChanged?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'PYQ delete nahi ho saka.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="c12-pyq-manage-box" ref={formRef} className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold tracking-wide text-[#F6DC8C]">
            PYQ MANAGE KARO
          </h2>
          <p className="text-xs text-[#959BB0]">
            Sirf Admin ke liye · Yahan se Class 12th ke 5 Varsh PYQ (2022–2026) Add, Edit aur Delete karein.
          </p>
        </div>
        <span className="rounded-lg border border-[#D9A93E]/50 bg-[#071124] px-3 py-1.5 font-mono text-xs font-extrabold text-[#F6DC8C]">
          {`Total PYQ: ${pyqs.length}`}
        </span>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            notice.type === 'ok'
              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 7-Box Form */}
      <div className="space-y-4 rounded-2xl border border-[#D9A93E]/45 bg-[#071124] p-4 sm:p-5">
        {editingId !== null && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-950/40 px-3.5 py-2">
            <span className="text-xs font-bold text-amber-200">
              {`PYQ ID #${editingId} Edit ho raha hai — Badal kar "SAVE" dabayein`}
            </span>
            <button
              type="button"
              onClick={resetFormFields}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-slate-700 px-2.5 text-[11px] font-bold text-white hover:bg-slate-600"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        )}

        {/* Box 1: Class Chuno */}
        <div>
          <label className={labelCls}>Box 1 — Class Chuno</label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value as '12')}
            className={fieldCls}
          >
            <option value="12">Class 12th</option>
          </select>
        </div>

        {/* Box 2: Subject Chuno */}
        <div>
          <label className={labelCls}>Box 2 — Subject Chuno</label>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className={fieldCls}
          >
            {SUBJECT_ORDER.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        {/* Box 3: Chapter Chuno */}
        <div>
          <label className={labelCls}>Box 3 — Chapter Chuno</label>
          <select
            value={chapterId}
            onChange={(e) => setChapterId(e.target.value)}
            disabled={chaptersLoading || chapters.length === 0}
            className={fieldCls}
          >
            {chaptersLoading ? (
              <option value="">Chapters load ho rahe hain...</option>
            ) : chapters.length === 0 ? (
              <option value="">Koi chapter nahi mila</option>
            ) : (
              chapters.map((ch) => (
                <option key={ch.id} value={String(ch.id)}>
                  {`Ch ${ch.chapter_number}: ${ch.title_hi || ch.title_en}`}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Box 4: Varsh (Year) Chuno */}
        <div>
          <label className={labelCls}>Box 4 — Varsh (Year) Chuno</label>
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className={fieldCls}
          >
            {PYQ_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Box 5: Prashn Likho */}
        <div>
          <label className={labelCls}>Box 5 — Prashn Likho</label>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={4}
            placeholder="Yahan pura Prashn likhein..."
            className={fieldCls}
          />
        </div>

        {/* Box 6: Uttar Likho */}
        <div>
          <label className={labelCls}>Box 6 — Uttar Likho</label>
          <textarea
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={5}
            placeholder="Yahan pura Uttar likhein (Paribhasha / Sutra / Vyakhya / Nishkarsh)..."
            className={fieldCls}
          />
        </div>

        {/* Box 7: Kitne Marks Ka Tha */}
        <div className="max-w-[220px]">
          <label className={labelCls}>Box 7 — Kitne Marks Ka Tha</label>
          <input
            type="text"
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            placeholder="jaise 2 Marks / 4 Marks"
            className={fieldCls}
          />
        </div>

        {/* 2 Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAddNew()}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-500 disabled:opacity-60 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>PYQ ADD KARO</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSave()}
            className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#E8BE59] disabled:opacity-60 sm:text-sm"
          >
            <Save className="h-4 w-4" />
            <span>SAVE</span>
          </button>
        </div>
      </div>

      {/* Full PYQ List with Filters, EDIT & DELETE (HAAN/NAHI confirm) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h3 className="text-sm font-extrabold text-[#F6DC8C]">
            {`Sabhi PYQ Ki List (${pyqs.length})`}
          </h3>
          <div className="flex flex-wrap gap-2">
            <select
              value={listFilterSubject}
              onChange={(e) => setListFilterSubject(e.target.value)}
              className="min-h-[36px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#F4F1E8]"
            >
              <option value="all">Sabhi Subject</option>
              {SUBJECT_ORDER.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={listFilterYear}
              onChange={(e) => setListFilterYear(e.target.value)}
              className="min-h-[36px] rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#F4F1E8]"
            >
              <option value="all">Sabhi Varsh</option>
              {PYQ_YEARS.map((y) => (
                <option key={y} value={String(y)}>
                  {`${y} PYQ`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {listLoading ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
            PYQ list load ho rahi hai...
          </div>
        ) : pyqs.length === 0 ? (
          <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-8 text-center">
            <p className="text-sm font-bold text-[#F6DC8C]">Abhi koi PYQ nahi dala gaya hai</p>
            <p className="mt-1 text-xs text-[#959BB0]">
              Upar diye gaye box bhar kar &quot;PYQ ADD KARO&quot; button dabayein.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pyqs.map((row) => (
              <div
                key={row.id}
                className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded-md bg-[#1E3766] px-2 py-0.5 text-[#F4F1E8]">
                        Class 12th
                      </span>
                      <span className="rounded-md bg-blue-900/70 px-2 py-0.5 text-blue-200">
                        {subjectName(row.subject_id)}
                      </span>
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">
                        {row.chapter_number
                          ? `Ch ${row.chapter_number}: ${row.chapter_title_hi || row.chapter_title_en || ''}`
                          : 'General Chapter'}
                      </span>
                      <span className="rounded-md border border-[#D9A93E]/50 bg-[#0B1830] px-2 py-0.5 text-[#F6DC8C]">
                        {`${row.year} PYQ`}
                      </span>
                      <span className="rounded-md bg-emerald-900/60 px-2 py-0.5 text-emerald-200">
                        {`${row.marks} Marks`}
                      </span>
                    </div>
                    <p className="text-sm font-bold leading-relaxed text-[#F4F1E8] break-words">
                      {`Prashn: ${row.question_hi}`}
                    </p>
                    <p className="text-xs leading-relaxed text-[#C7C4B8] whitespace-pre-wrap break-words">
                      {`Uttar: ${row.answer_hi}`}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleEditClick(row)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-extrabold text-white hover:bg-blue-500 disabled:opacity-60"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>EDIT</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(row.id)}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>DELETE</span>
                    </button>
                  </div>
                </div>

                {confirmDeleteId === row.id && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/60 bg-rose-950/50 px-4 py-3">
                    <p className="text-xs font-extrabold text-rose-200">
                      Kya aap pakke hai? Delete kare?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleConfirmDelete(row.id)}
                        className="min-h-[34px] cursor-pointer rounded-lg bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
                      >
                        HAAN
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] cursor-pointer rounded-lg bg-slate-700 px-4 text-xs font-extrabold text-white hover:bg-slate-600"
                      >
                        NAHI
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
