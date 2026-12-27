import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  MessageSquare,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { ChapterItem, Language, SubjectDbRecord } from '../types.ts';
import { SUBJECTS } from '../data/syllabus.ts';
import { apiRequest } from '../lib/api.ts';
import { auth } from '../firebase.ts';
import { syncAllSubjectsAndChaptersToFirestore } from '../lib/firestoreSync.ts';
import { AppControlPanel } from './AppControlPanel.tsx';
import { AdminSupportMessagesPanel } from './AdminSupportMessagesPanel.tsx';
import { AdminAddQuestionModal } from './AdminAddQuestionModal.tsx';
import { AdminPdfCmsManager } from './AdminPdfCmsManager.tsx';
import { AdminQuickActivatePanel } from './AdminQuickActivatePanel.tsx';
import { PdfViewerModal } from './PdfViewerModal.tsx';
import { Class12QuickBox } from './Class12QuickBox.tsx';
import { AdminClass12CmsTabs, Class12AddQuestionModal } from './AdminClass12CmsTabs.tsx';

export type DashboardAdminPanelType = 'app_control' | 'support_messages' | 'pdf_upload' | null;

interface C12StudentRow {
  id: number;
  name: string;
  phone: string;
  email: string;
  computed_status_12: 'ACTIVE' | 'PENDING' | 'FREE';
  completed_chapters_12: number;
  test_count_12: number;
  avg_score_12: number;
}

interface UseDashboardAdminOptions {
  enabled: boolean;
  classLevel: '10' | '12';
  lang: Language;
  fallbackChapterCount?: number;
  onDataChanged?: () => void;
}

export function useDashboardAdminSystem({
  enabled,
  classLevel,
  fallbackChapterCount = 0,
  onDataChanged,
}: UseDashboardAdminOptions) {
  const [activePanel, setActivePanel] = useState<DashboardAdminPanelType>(null);
  const [questionModalMode, setQuestionModalMode] = useState<'single' | 'bulk' | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [previewPdf, setPreviewPdf] = useState<{
    filename: string;
    title: string;
    externalUrl?: string | null;
  } | null>(null);

  // Class 10 isolated state
  const [c10Subjects, setC10Subjects] = useState<SubjectDbRecord[]>([]);
  const [c10Chapters, setC10Chapters] = useState<ChapterItem[]>([]);
  const [c10ChapterCount, setC10ChapterCount] = useState<number>(fallbackChapterCount);

  // Class 12 isolated state
  const [c12Subjects, setC12Subjects] = useState<any[]>([]);
  const [c12ChapterCount, setC12ChapterCount] = useState<number>(fallbackChapterCount);
  const [c12Students, setC12Students] = useState<C12StudentRow[]>([]);
  const [c12StudentsLoading, setC12StudentsLoading] = useState(false);
  const [c12Search, setC12Search] = useState('');

  const firebaseAdminLinked = Boolean(enabled && auth.currentUser?.emailVerified);

  const loadClass10 = useCallback(async () => {
    if (!enabled) return;
    try {
      const [subRes, chRes] = await Promise.all([
        apiRequest<{ subjects: SubjectDbRecord[] }>('/api/subjects'),
        apiRequest<{ chapters: ChapterItem[] }>('/api/admin/chapters'),
      ]);
      const subs = subRes?.subjects || [];
      const chaps = chRes?.chapters || [];
      setC10Subjects(subs);
      setC10Chapters(chaps);
      setC10ChapterCount(chaps.length);
      return { subs, chaps };
    } catch {
      return null;
    }
  }, [enabled]);

  const loadClass12 = useCallback(
    async (query = '') => {
      if (!enabled) return;
      setC12StudentsLoading(true);
      try {
        const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
        const [sumRes, stRes] = await Promise.all([
          apiRequest<{ counts: any; subjects: any[] }>('/api/admin/class12/summary'),
          apiRequest<{ students: C12StudentRow[] }>(`/api/admin/class12/students${qs}`),
        ]);
        const chCount = Number(sumRes?.counts?.chapters ?? 0);
        setC12Subjects(sumRes?.subjects || []);
        setC12ChapterCount(chCount);
        setC12Students(stRes?.students || []);
        return chCount;
      } catch {
        return null;
      } finally {
        setC12StudentsLoading(false);
      }
    },
    [enabled]
  );

  useEffect(() => {
    if (!enabled) return;
    if (classLevel === '12') {
      void loadClass12(c12Search);
    } else {
      void loadClass10();
    }
  }, [enabled, classLevel, loadClass10, loadClass12, c12Search]);

  useEffect(() => {
    if (classLevel === '10' && c10Chapters.length === 0 && fallbackChapterCount > 0) {
      setC10ChapterCount(fallbackChapterCount);
    } else if (classLevel === '12' && c12ChapterCount === 0 && fallbackChapterCount > 0) {
      setC12ChapterCount(fallbackChapterCount);
    }
  }, [classLevel, c10Chapters.length, c12ChapterCount, fallbackChapterCount]);

  const reloadAll = useCallback(async () => {
    if (classLevel === '12') {
      await loadClass12(c12Search);
    } else {
      await loadClass10();
    }
    onDataChanged?.();
  }, [classLevel, loadClass10, loadClass12, c12Search, onDataChanged]);

  const handleSync = useCallback(async () => {
    if (!enabled || syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      if (classLevel === '12') {
        const chCount = await loadClass12(c12Search);
        const shown = chCount ?? c12ChapterCount;
        setFeedback({
          type: 'success',
          text: `✅ Class 12th Sync poora hua! (${shown} Chapters)`,
        });
      } else {
        const res = await loadClass10();
        const chaps = res?.chaps ?? c10Chapters;
        const subs = res?.subs ?? c10Subjects;
        if (firebaseAdminLinked && chaps.length > 0) {
          const liveSubs = subs.length > 0 ? subs : SUBJECTS;
          await syncAllSubjectsAndChaptersToFirestore(liveSubs, chaps);
        }
        setFeedback({
          type: 'success',
          text: `✅ Class 10th Sync poora hua! (${chaps.length} Chapters)`,
        });
      }
      onDataChanged?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Sync fail ho gaya.',
      });
    } finally {
      setSyncing(false);
    }
  }, [
    enabled,
    syncing,
    classLevel,
    loadClass12,
    c12Search,
    c12ChapterCount,
    loadClass10,
    c10Chapters,
    c10Subjects,
    firebaseAdminLinked,
    onDataChanged,
  ]);

  const syncCount = classLevel === '12' ? c12ChapterCount : c10ChapterCount;

  return {
    enabled,
    classLevel,
    activePanel,
    setActivePanel,
    questionModalMode,
    setQuestionModalMode,
    syncing,
    syncCount,
    handleSync,
    feedback,
    setFeedback,
    previewPdf,
    setPreviewPdf,
    firebaseAdminLinked,
    c10Subjects,
    c10Chapters,
    c12Subjects,
    c12Students,
    c12StudentsLoading,
    c12Search,
    setC12Search,
    loadClass12,
    reloadAll,
  };
}

export type DashboardAdminSystemHandle = ReturnType<typeof useDashboardAdminSystem>;

export function DashboardAdminTopButtons({ system }: { system: DashboardAdminSystemHandle }) {
  if (!system.enabled) return null;

  const togglePanel = (panel: DashboardAdminPanelType) => {
    system.setFeedback(null);
    system.setActivePanel((prev) => (prev === panel ? null : panel));
  };

  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <button
        type="button"
        onClick={() => togglePanel('app_control')}
        className={`flex min-h-[54px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-sm font-extrabold shadow-md transition-colors sm:text-base ${
          system.activePanel === 'app_control'
            ? 'border-blue-300 bg-blue-500 text-white'
            : 'border-blue-400 bg-blue-600 text-white hover:bg-blue-500'
        }`}
      >
        <span>+ App Me Kuch Bhi Jodo / Hatao</span>
      </button>

      <button
        type="button"
        onClick={() => togglePanel('support_messages')}
        className={`flex min-h-[54px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-sm font-extrabold shadow-md transition-colors ${
          system.activePanel === 'support_messages'
            ? 'border-[#D9A93E] bg-slate-100 text-slate-950'
            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
        }`}
      >
        <MessageSquare className="h-4 w-4 shrink-0 text-blue-600" />
        <span>Doubt Messages / My Number</span>
      </button>
    </div>
  );
}

export function DashboardAdminActionButtons({ system }: { system: DashboardAdminSystemHandle }) {
  if (!system.enabled) return null;

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
      <button
        type="button"
        onClick={() => {
          system.setFeedback(null);
          system.setQuestionModalMode('single');
        }}
        className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-center text-xs font-extrabold leading-snug text-white shadow-sm transition-colors hover:bg-emerald-500"
      >
        <PlusCircle className="h-4 w-4 shrink-0" />
        <span>Add Question</span>
      </button>

      <button
        type="button"
        onClick={() => {
          system.setFeedback(null);
          system.setQuestionModalMode('bulk');
        }}
        className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-center text-xs font-extrabold leading-snug text-slate-900 shadow-sm transition-colors hover:bg-slate-100"
      >
        <Upload className="h-4 w-4 shrink-0 text-blue-600" />
        <span>Bulk Upload</span>
      </button>

      <button
        type="button"
        onClick={() => {
          system.setFeedback(null);
          system.setActivePanel((prev) => (prev === 'pdf_upload' ? null : 'pdf_upload'));
        }}
        className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2.5 text-center text-xs font-extrabold leading-snug text-white shadow-sm transition-colors hover:bg-blue-500"
      >
        <Upload className="h-4 w-4 shrink-0" />
        <span>PDF Upload</span>
      </button>

      <button
        type="button"
        disabled={system.syncing}
        onClick={() => void system.handleSync()}
        className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-center text-xs font-extrabold leading-snug text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:opacity-60"
      >
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>{system.syncing ? 'Syncing...' : `Sync (${system.syncCount})`}</span>
      </button>
    </div>
  );
}

export function DashboardAdminInlinePanels({
  system,
  lang,
}: {
  system: DashboardAdminSystemHandle;
  lang: Language;
}) {
  if (!system.enabled) return null;

  return (
    <>
      {system.feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-bold ${
            system.feedback.type === 'success'
              ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          <span>{system.feedback.text}</span>
          <button
            type="button"
            onClick={() => system.setFeedback(null)}
            aria-label="Close"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {system.activePanel === 'app_control' && (
        <div className="space-y-3 rounded-2xl border-2 border-blue-500/60 bg-[#0B1830] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
              {system.classLevel === '12'
                ? 'Class 12th — App Me Kuch Bhi Jodo / Hatao'
                : 'Class 10th — App Me Kuch Bhi Jodo / Hatao'}
            </h2>
            <button
              type="button"
              onClick={() => system.setActivePanel(null)}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Band Karo</span>
            </button>
          </div>
          {system.classLevel === '12' ? (
            <Class12QuickBox
              isAdmin={system.enabled}
              lang={lang}
              subjects={system.c12Subjects}
              onDataChanged={() => void system.reloadAll()}
            />
          ) : (
            <AppControlPanel
              lang={lang}
              onBack={() => system.setActivePanel(null)}
            />
          )}
        </div>
      )}

      {system.activePanel === 'support_messages' && (
        <div className="space-y-3 rounded-2xl border-2 border-slate-300/70 bg-[#0B1830] p-4 sm:p-5">
          <AdminSupportMessagesPanel
            lang={lang}
            onBack={() => system.setActivePanel(null)}
          />
        </div>
      )}

      {system.activePanel === 'pdf_upload' && (
        <div className="space-y-3 rounded-2xl border-2 border-blue-500/60 bg-[#0B1830] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
            <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
              {system.classLevel === '12'
                ? 'Class 12th — PDF Upload Center'
                : 'Class 10th — PDF Upload Center'}
            </h2>
            <button
              type="button"
              onClick={() => system.setActivePanel(null)}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-bold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Band Karo</span>
            </button>
          </div>
          {system.classLevel === '12' ? (
            <AdminClass12CmsTabs
              tab="pdfs"
              lang={lang}
              subjects={system.c12Subjects}
              isAdmin={system.enabled}
              onChanged={() => void system.reloadAll()}
            />
          ) : (
            <AdminPdfCmsManager
              lang={lang}
              allChapters={system.c10Chapters}
              firebaseAdminLinked={system.firebaseAdminLinked}
              onPreviewPdf={(pdf) => system.setPreviewPdf(pdf)}
              onFeedback={(msg) => system.setFeedback(msg)}
              onContentChanged={() => void system.reloadAll()}
            />
          )}
        </div>
      )}

      {/* Class-specific Add Question / Bulk Upload Modals */}
      {system.classLevel === '12' ? (
        system.questionModalMode && (
          <Class12AddQuestionModal
            mode={system.questionModalMode}
            subjects={system.c12Subjects}
            onClose={() => system.setQuestionModalMode(null)}
            onAdded={() => {
              system.setFeedback({
                type: 'success',
                text:
                  system.questionModalMode === 'single'
                    ? '✅ Class 12th MCQ ADD ho gaya!'
                    : '✅ Class 12th Bulk Upload poora hua!',
              });
              void system.reloadAll();
            }}
          />
        )
      ) : (
        <AdminAddQuestionModal
          open={system.questionModalMode !== null}
          initialMode={system.questionModalMode || 'single'}
          lang={lang}
          subjects={system.c10Subjects}
          chapters={system.c10Chapters}
          onClose={() => system.setQuestionModalMode(null)}
          onQuestionsAdded={() => {
            system.setFeedback({
              type: 'success',
              text:
                system.questionModalMode === 'single'
                  ? '✅ Class 10th Question ADD ho gaya!'
                  : '✅ Class 10th Bulk Upload poora hua!',
            });
            void system.reloadAll();
          }}
        />
      )}

      {system.previewPdf && (
        <PdfViewerModal
          filename={system.previewPdf.filename}
          externalUrl={system.previewPdf.externalUrl}
          title={system.previewPdf.title}
          lang={lang}
          onClose={() => system.setPreviewPdf(null)}
        />
      )}
    </>
  );
}

export function DashboardAdminBottomSection({
  system,
  lang,
  onLogout,
}: {
  system: DashboardAdminSystemHandle;
  lang: Language;
  onLogout: () => void;
}) {
  const [c12Filter, setC12Filter] = useState<'ALL' | 'PENDING' | 'ACTIVE' | 'FREE'>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [listFeedback, setListFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!system.enabled) return null;

  const handleToggle12 = async (student: C12StudentRow, action: 'activate' | 'revoke') => {
    setBusyId(student.id);
    setListFeedback(null);
    try {
      await apiRequest(`/api/admin/class12/students/${student.id}/toggle-premium`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setListFeedback({
        type: 'success',
        text:
          action === 'activate'
            ? `✅ ${student.name} ka Class 12th Premium ACTIVE ho gaya!`
            : `❌ ${student.name} ka Class 12th Premium band kar diya gaya.`,
      });
      await system.reloadAll();
    } catch (err: any) {
      setListFeedback({ type: 'error', text: err?.message || 'Action fail ho gaya.' });
    } finally {
      setBusyId(null);
    }
  };

  const visibleC12Students = system.c12Students.filter((s) =>
    c12Filter === 'ALL' ? true : s.computed_status_12 === c12Filter
  );

  return (
    <div className="space-y-5">
      {system.classLevel === '10' ? (
        <AdminQuickActivatePanel
          lang={lang}
          onStatusChanged={() => void system.reloadAll()}
        />
      ) : (
        <section className="space-y-4 rounded-2xl border border-pink-500/45 bg-[#0B1830] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-pink-400" />
              <h2 className="text-base font-extrabold text-[#F4F1E8]">
                Class 12th — Student Activation List (₹49)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'PENDING', 'ACTIVE', 'FREE'] as const).map((f) => {
                const cnt =
                  f === 'ALL'
                    ? system.c12Students.length
                    : system.c12Students.filter((s) => s.computed_status_12 === f).length;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setC12Filter(f)}
                    className={`min-h-[34px] cursor-pointer rounded-xl border px-3 text-xs font-bold ${
                      c12Filter === f
                        ? 'border-pink-500 bg-pink-600 text-white'
                        : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                    }`}
                  >
                    {`${f} (${cnt})`}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={system.c12StudentsLoading}
                onClick={() => void system.loadClass12(system.c12Search)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${system.c12StudentsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {listFeedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-bold ${
                listFeedback.type === 'success'
                  ? 'border-emerald-500/50 bg-emerald-950/50 text-emerald-200'
                  : 'border-rose-500/50 bg-rose-950/50 text-rose-200'
              }`}
            >
              {listFeedback.text}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="search"
              value={system.c12Search}
              onChange={(e) => system.setC12Search(e.target.value)}
              placeholder="Class 12 student naam ya mobile khojein..."
              className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-pink-500 focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            {visibleC12Students.length === 0 ? (
              <p className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
                {system.c12StudentsLoading ? 'Loading Class 12 students...' : 'Koi student nahi mila.'}
              </p>
            ) : (
              visibleC12Students.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="break-words text-sm font-extrabold text-[#F4F1E8]">{s.name}</p>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold text-white ${
                          s.computed_status_12 === 'ACTIVE'
                            ? 'bg-emerald-700'
                            : s.computed_status_12 === 'PENDING'
                              ? 'bg-amber-600'
                              : 'bg-slate-600'
                        }`}
                      >
                        {`12th: ${s.computed_status_12}`}
                      </span>
                    </div>
                    <p className="text-xs text-[#959BB0]">
                      {`${s.phone || s.email} · ${s.completed_chapters_12} Ch · ${s.test_count_12} Tests (${s.avg_score_12}% Avg)`}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {s.computed_status_12 !== 'ACTIVE' ? (
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => void handleToggle12(s, 'activate')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-500 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Activate 12th</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => void handleToggle12(s, 'revoke')}
                        className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Revoke 12th</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Big Clear Admin Logout Button at Very Bottom */}
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-sm font-extrabold text-white transition-colors hover:bg-rose-500"
        >
          <LogOut className="h-5 w-5 shrink-0" />
          <span>Admin Logout</span>
        </button>
      </div>
    </div>
  );
}
