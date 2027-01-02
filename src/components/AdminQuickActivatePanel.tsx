import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';
import { loadAllStudentsFromFirestore, syncStudentSubToFirestore } from '../lib/firestoreSync.ts';
import { AuthProtectedImage } from './AuthProtectedImage.tsx';
import { formatIstDateTime, isIstToday, parseUtcDateMs } from '../lib/deviceModel.ts';

interface StudentPaymentSummary {
  id: number;
  class_level: '10' | '12';
  utr_number: string;
  amount_inr: number;
  upi_app: string;
  screenshot_url: string;
  screenshot_original_name: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
}

interface AdminSimpleStudent {
  id: number;
  name: string;
  phone: string;
  email: string;
  firebase_uid?: string | null;
  class_name?: string;
  phone_model?: string;
  created_at: string;
  last_login_at?: string;
  subscription_status: 'free' | 'active';
  payment_request_status: 'free' | 'pending' | 'active' | 'rejected';
  computed_status: 'ACTIVE' | 'PENDING' | 'REJECTED' | 'FREE';
  rejection_reason?: string;
  subscription_status_12?: 'free' | 'active';
  payment_request_status_12?: 'free' | 'pending' | 'active' | 'rejected';
  computed_status_12?: 'ACTIVE' | 'PENDING' | 'REJECTED' | 'FREE';
  rejection_reason_12?: string;
  latest_payment?: StudentPaymentSummary | null;
  latest_payment_12?: StudentPaymentSummary | null;
  cloud_source?: 'sqlite' | 'supabase' | 'supabase+sqlite' | 'firestore';
}

type FilterId = 'ALL' | 'CLASS_10' | 'CLASS_12' | 'PENDING' | 'ACTIVE' | 'REJECTED' | 'FREE';

interface Props {
  lang: Language;
  firebaseAdminLinked?: boolean;
  onStatusChanged: () => void;
}

function formatDateTime(value?: string | null): string {
  return formatIstDateTime(value);
}

function StatusBadge({ status }: { status: 'ACTIVE' | 'PENDING' | 'REJECTED' | 'FREE' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
        status === 'ACTIVE'
          ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-300'
          : status === 'PENDING'
            ? 'border-amber-400/45 bg-amber-950/45 text-amber-200'
            : status === 'REJECTED'
              ? 'border-rose-500/45 bg-rose-950/45 text-rose-300'
              : 'border-[#1E3766] bg-[#0B1830] text-[#959BB0]'
      }`}
    >
      {status === 'ACTIVE' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : status === 'PENDING' ? (
        <Clock className="h-3 w-3" />
      ) : (
        <XCircle className="h-3 w-3" />
      )}
      {status}
    </span>
  );
}

export function AdminQuickActivatePanel({ lang, firebaseAdminLinked = false, onStatusChanged }: Props) {
  const [students, setStudents] = useState<AdminSimpleStudent[]>([]);
  const [dataSource, setDataSource] = useState<'supabase' | 'sqlite'>('sqlite');
  const [supabaseConfigured, setSupabaseConfigured] = useState(false);
  const [supabaseTableReady, setSupabaseTableReady] = useState(false);
  const [supabaseWriteStatus, setSupabaseWriteStatus] = useState<'unknown' | 'ok' | 'rls_blocked' | 'error' | 'not_configured'>('unknown');
  const [firestoreCount, setFirestoreCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterId>('ALL');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Inline confirmations (iframe-safe, zero window.confirm)
  const [confirmReject, setConfirmReject] = useState<{
    student: AdminSimpleStudent;
    classLevel: '10' | '12';
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<AdminSimpleStudent | null>(null);

  // Zoomable screenshot modal
  const [previewShot, setPreviewShot] = useState<{
    url: string;
    studentName: string;
    classLabel: string;
    utr: string;
  } | null>(null);
  const [zoom, setZoom] = useState(1);

  const loadStudents = useCallback(async (q: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = q.trim()
        ? `?q=${encodeURIComponent(q.trim())}&t=${Date.now()}`
        : `?t=${Date.now()}`;
      const res = await apiRequest<{
        students: AdminSimpleStudent[];
        total_count?: number;
        today_logins_count?: number;
        data_source?: 'supabase' | 'sqlite';
        supabase_configured?: boolean;
        supabase_table_ready?: boolean;
        supabase_write_status?: 'unknown' | 'ok' | 'rls_blocked' | 'error' | 'not_configured';
      }>(`/api/admin/students-simple${qs}`, { cache: 'no-store' });

      const merged: AdminSimpleStudent[] = [...(res.students || [])];

      // Also merge Firestore cloud students when Owner Admin is linked, so zero cloud records are ever hidden
      if (firebaseAdminLinked) {
        const fsStudents = await loadAllStudentsFromFirestore().catch(() => []);
        setFirestoreCount(fsStudents.length);
        if (fsStudents.length > 0) {
          const seenUids = new Set(
            merged.map((s) => s.firebase_uid).filter((u): u is string => Boolean(u))
          );
          const seenPhones = new Set(
            merged
              .map((s) => String(s.phone || '').replace(/\D/g, '').slice(-10))
              .filter((p) => p.length === 10)
          );
          const qLower = q.trim().toLowerCase();
          let syntheticIdx = -900_000;
          for (const fsDoc of fsStudents) {
            const normPhone = String(fsDoc.phone || '').replace(/\D/g, '').slice(-10);
            if (seenUids.has(fsDoc.uid) || (normPhone.length === 10 && seenPhones.has(normPhone))) {
              continue;
            }
            if (
              qLower &&
              !String(fsDoc.name || '').toLowerCase().includes(qLower) &&
              !String(fsDoc.phone || '').toLowerCase().includes(qLower) &&
              !String(fsDoc.className || '').toLowerCase().includes(qLower) &&
              !String(fsDoc.email || '').toLowerCase().includes(qLower)
            ) {
              continue;
            }
            seenUids.add(fsDoc.uid);
            if (normPhone.length === 10) seenPhones.add(normPhone);
            const isActive = fsDoc.subscriptionStatus === 'active';
            merged.push({
              id: syntheticIdx--,
              name: fsDoc.name || 'Student',
              phone: fsDoc.phone || '',
              email: fsDoc.email || '',
              firebase_uid: fsDoc.uid,
              class_name: fsDoc.className || 'Class 10',
              created_at: fsDoc.createdAtIso || new Date().toISOString(),
              last_login_at: fsDoc.lastLoginAtIso || fsDoc.updatedAtIso || fsDoc.createdAtIso || new Date().toISOString(),
              subscription_status: isActive ? 'active' : 'free',
              payment_request_status: isActive ? 'active' : 'free',
              computed_status: isActive ? 'ACTIVE' : 'FREE',
              subscription_status_12: 'free',
              payment_request_status_12: 'free',
              computed_status_12: 'FREE',
              latest_payment: null,
              latest_payment_12: null,
              cloud_source: 'firestore',
            });
          }
        }
      }

      // Always keep newest login student at the very top (including merged Firestore cloud records)
      merged.sort(
        (a, b) =>
          parseUtcDateMs(b.last_login_at || b.created_at) -
            parseUtcDateMs(a.last_login_at || a.created_at) || b.id - a.id
      );

      setStudents(merged);
      if (res.data_source) setDataSource(res.data_source);
      setSupabaseConfigured(Boolean(res.supabase_configured));
      setSupabaseTableReady(Boolean(res.supabase_table_ready));
      if (res.supabase_write_status) setSupabaseWriteStatus(res.supabase_write_status);
    } catch (err: any) {
      if (!silent) {
        setFeedback({
          type: 'error',
          text: err?.message || t(lang, 'Student list load nahi ho saki.', 'Failed to load student list.'),
        });
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [lang, firebaseAdminLinked]);

  useEffect(() => {
    void loadStudents(search);
  }, [loadStudents, search]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadStudents(search, true);
      }
    }, 5000);
    return () => window.clearInterval(interval);
  }, [loadStudents, search]);

  const handleAction = async (
    student: AdminSimpleStudent,
    classLevel: '10' | '12',
    action: 'activate' | 'reject' | 'revoke',
    reason = ''
  ) => {
    setBusyId(student.id);
    setFeedback(null);
    try {
      const endpoint =
        classLevel === '12'
          ? `/api/admin/class12/students/${student.id}/toggle-premium`
          : `/api/admin/students/${student.id}/toggle-premium`;
      const res = await apiRequest<{
        ok?: boolean;
        student_firebase_uid?: string | null;
        subscription_expires_at?: string | null;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ action, reason }),
      });
      if (firebaseAdminLinked && classLevel === '10') {
        const targetUid = res?.student_firebase_uid || student.firebase_uid || null;
        if (targetUid) {
          await syncStudentSubToFirestore(
            targetUid,
            action === 'activate' ? 'activate' : 'revoke',
            res?.subscription_expires_at || null
          ).catch((syncErr) => {
            console.warn('[QuickActivate Firestore sync]', syncErr);
          });
        }
      }
      setConfirmReject(null);
      setRejectReason('');
      setFeedback({
        type: 'success',
        text:
          action === 'activate'
            ? t(
                lang,
                `✅ ${student.name} (Class ${classLevel}) ko ACTIVE kar diya gaya! Turant Premium khul gaya hai.`,
                `✅ ${student.name} (Class ${classLevel}) is now ACTIVE! Premium unlocked immediately.`
              )
            : action === 'reject'
              ? t(
                  lang,
                  `❌ ${student.name} (Class ${classLevel}) ka payment REJECT kar diya gaya.`,
                  `❌ Payment rejected for ${student.name} (Class ${classLevel}).`
                )
              : t(
                  lang,
                  `Class ${classLevel} Premium BAND kar diya gaya: ${student.name}.`,
                  `Class ${classLevel} Premium revoked for ${student.name}.`
                ),
      });
      await loadStudents(search);
      onStatusChanged();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || t(lang, 'Action fail ho gaya.', 'Action failed.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (student: AdminSimpleStudent) => {
    setBusyId(student.id);
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/students/${student.id}`, { method: 'DELETE' });
      setConfirmDeleteStudent(null);
      setFeedback({
        type: 'success',
        text: t(
          lang,
          `🗑️ ${student.name} ki entry delete kar di gayi.`,
          `🗑️ Entry deleted for ${student.name}.`
        ),
      });
      await loadStudents(search);
      onStatusChanged();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || t(lang, 'Delete fail ho gaya.', 'Delete failed.'),
      });
    } finally {
      setBusyId(null);
    }
  };

  const isClass12Student = (s: AdminSimpleStudent) =>
    /12/.test(s.class_name || '') ||
    s.computed_status_12 === 'PENDING' ||
    s.computed_status_12 === 'ACTIVE';

  const getPrimaryClass = (s: AdminSimpleStudent): '10' | '12' =>
    /12/.test(s.class_name || '') ? '12' : '10';

  const todayLoginCount = students.filter((s) =>
    isIstToday(s.last_login_at || s.created_at)
  ).length;
  const class10Count = students.filter((s) => !/12/.test(s.class_name || '')).length;
  const class12Count = students.filter((s) => isClass12Student(s)).length;
  const pendingCount = students.filter(
    (s) => s.computed_status === 'PENDING' || s.computed_status_12 === 'PENDING'
  ).length;
  const activeCount = students.filter(
    (s) => s.computed_status === 'ACTIVE' || s.computed_status_12 === 'ACTIVE'
  ).length;
  const rejectedCount = students.filter(
    (s) => s.computed_status === 'REJECTED' || s.computed_status_12 === 'REJECTED'
  ).length;
  const freeCount = students.filter(
    (s) => s.computed_status === 'FREE' && (s.computed_status_12 || 'FREE') === 'FREE'
  ).length;

  const visible = students.filter((s) => {
    if (filter === 'ALL') return true;
    if (filter === 'CLASS_10') return !/12/.test(s.class_name || '');
    if (filter === 'CLASS_12') return isClass12Student(s);
    if (filter === 'PENDING') {
      return s.computed_status === 'PENDING' || s.computed_status_12 === 'PENDING';
    }
    if (filter === 'ACTIVE') {
      return s.computed_status === 'ACTIVE' || s.computed_status_12 === 'ACTIVE';
    }
    if (filter === 'REJECTED') {
      return s.computed_status === 'REJECTED' || s.computed_status_12 === 'REJECTED';
    }
    return s.computed_status === 'FREE' && (s.computed_status_12 || 'FREE') === 'FREE';
  });

  const openZoomScreenshot = (
    shot: StudentPaymentSummary,
    studentName: string
  ) => {
    setZoom(1);
    setPreviewShot({
      url: shot.screenshot_url,
      studentName,
      classLabel: shot.class_level === '12' ? 'Class 12' : 'Class 10',
      utr: shot.utr_number,
    });
  };

  return (
    <section className="space-y-4 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E3766] pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#E8BE59] sm:text-xl">
            {t(lang, 'Sabhi Bachhe / Students List', 'All Students List')}
          </h2>
          <p className="mt-0.5 text-xs text-[#959BB0]">
            {lang === 'en' ? (
              <>
                Filter by Class 10 / 12, Pending, Active, or Free. Search by name, mobile, or class. Approve unlocks immediately for that class only.
              </>
            ) : (
              <>
                Sabhi login kiye hue bachhon ki list — Naam, Mobile Number, Date aur Premium / Free status. <strong>APPROVE</strong> dabate hi usi second Premium khul jayega.
              </>
            )}
          </p>
          {supabaseWriteStatus === 'rls_blocked' && !supabaseConfigured && (
            <p className="mt-1 text-[11px] text-amber-300/90">
              {t(
                lang,
                `Live database active hai${firestoreCount > 0 ? ` + Cloud Backup (${firestoreCount})` : ''}. Supabase "students" table me RLS policy write rok rahi hai — SUPABASE_SERVICE_ROLE_KEY set karein ya students table policy open karein.`,
                `Live database active${firestoreCount > 0 ? ` + Cloud Backup (${firestoreCount})` : ''}. Supabase "students" RLS policy is blocking anonymous writes — add SUPABASE_SERVICE_ROLE_KEY or allow table policy.`
              )}
            </p>
          )}
          {supabaseWriteStatus !== 'rls_blocked' && (!supabaseConfigured || !supabaseTableReady) && (
            <p className="mt-1 text-[11px] text-amber-300/90">
              {t(
                lang,
                !supabaseConfigured
                  ? `Live database active hai${firestoreCount > 0 ? ` + Cloud Backup (${firestoreCount})` : ''}. Full cloud sync ke liye SUPABASE_SERVICE_ROLE_KEY set karein.`
                  : `Live database active hai. Supabase "students" table abhi bana nahi hai (supabase/schema.sql run karein).`,
                !supabaseConfigured
                  ? `Serving from live server database${firestoreCount > 0 ? ` + Cloud Backup (${firestoreCount})` : ''}. Set SUPABASE_SERVICE_ROLE_KEY for full cloud table access.`
                  : `Serving from live server database. Create the Supabase "students" table (see supabase/schema.sql) to enable cloud table sync.`
              )}
            </p>
          )}
          {supabaseTableReady && dataSource === 'supabase' && supabaseWriteStatus === 'ok' && (
            <p className="mt-1 text-[11px] text-emerald-300">
              {t(lang, 'Central Supabase "students" table connected hai.', 'Synced with Central Supabase "students" table.')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-3.5 text-xs font-bold text-emerald-200">
            <span>{t(lang, 'Aaj Login Hue', 'Today Logins')}:</span>
            <span className="font-mono text-sm text-emerald-300">{todayLoginCount}</span>
          </div>
          <div className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#D9A93E]/55 bg-[#071124] px-3.5 text-xs font-bold text-[#F6DC8C]">
            <span>{t(lang, 'Total Bachhe', 'Total Students')}:</span>
            <span className="font-mono text-sm text-[#E8BE59]">{students.length}</span>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadStudents(search)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#E8BE59] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`rounded-xl border p-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-100'
              : 'border-rose-500/45 bg-rose-950/45 text-rose-100'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Search + Filter */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: `ALL (${students.length})` },
              { id: 'CLASS_10', label: `Class 10 (${class10Count})` },
              { id: 'CLASS_12', label: `Class 12 (${class12Count})` },
              { id: 'PENDING', label: `Pending (${pendingCount})` },
              { id: 'ACTIVE', label: `Active (${activeCount})` },
              { id: 'REJECTED', label: `Reject (${rejectedCount})` },
              { id: 'FREE', label: `FREE (${freeCount})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                filter === chip.id
                  ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                  : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(lang, 'Naam, Mobile Number ya Class khojein...', 'Search Name, Mobile, or Class...')}
            className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-9 pr-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-[#959BB0]">Loading students...</div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-xs text-[#959BB0]">
          {t(lang, 'Is filter me koi student nahi mila.', 'No students found for this filter.')}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((s) => {
            const busy = busyId === s.id;
            const primaryClass = getPrimaryClass(s);
            const activeStatus =
              primaryClass === '12' ? s.computed_status_12 || 'FREE' : s.computed_status;
            const latestShot =
              primaryClass === '12'
                ? s.latest_payment_12 || s.latest_payment
                : s.latest_payment || s.latest_payment_12;
            const otherClass: '10' | '12' = primaryClass === '12' ? '10' : '12';
            const otherStatus =
              otherClass === '12' ? s.computed_status_12 || 'FREE' : s.computed_status;
            const isRejectConfirmOpen =
              confirmReject?.student.id === s.id && confirmReject.classLevel === primaryClass;
            const isDeleteConfirmOpen = confirmDeleteStudent?.id === s.id;

            return (
              <div
                key={s.id}
                className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5 lg:items-center">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase text-[#959BB0]">{t(lang, 'Naam / Class', 'Name / Class')}</p>
                      <p className="truncate font-bold text-[#F4F1E8]">{s.name}</p>
                      <span className="mt-1 inline-flex rounded-md border border-[#D9A93E]/45 bg-[#14284C] px-2 py-0.5 text-[10px] font-bold text-[#F6DC8C]">
                        {s.class_name || `Class ${primaryClass}`}
                      </span>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase text-[#959BB0]">Mobile Number</p>
                      <p className="font-mono font-bold text-[#E8BE59]">{s.phone || '—'}</p>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase text-[#959BB0]">{t(lang, 'Login Date / Time', 'Login Date / Time')}</p>
                      <p className="font-mono text-[11px] text-[#C7C4B8]">
                        {formatDateTime(s.last_login_at || s.created_at)}
                      </p>
                      {s.phone_model && (
                        <p className="truncate text-[10px] text-sky-300/90">
                          {s.phone_model}
                        </p>
                      )}
                      {latestShot?.utr_number && (
                        <p className="truncate text-[10px] text-[#959BB0]">
                          UTR: {latestShot.utr_number}
                        </p>
                      )}
                      {s.cloud_source === 'firestore' && (
                        <span className="mt-0.5 inline-flex rounded border border-sky-400/40 bg-sky-950/40 px-1.5 py-0.5 text-[9px] font-bold text-sky-200">
                          Cloud Backup
                        </span>
                      )}
                      {s.cloud_source === 'supabase' && (
                        <span className="mt-0.5 inline-flex rounded border border-emerald-400/40 bg-emerald-950/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200">
                          Supabase Cloud
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="text-[10px] uppercase text-[#959BB0]">
                        {t(lang, `Premium / Free (C${primaryClass})`, `Premium / Free (C${primaryClass})`)}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={activeStatus} />
                        {otherStatus !== 'FREE' && (
                          <span className="text-[10px] text-[#959BB0]">
                            C{otherClass}: {otherStatus}
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase text-[#959BB0]">Screenshot</p>
                      {latestShot?.screenshot_url ? (
                        <button
                          type="button"
                          onClick={() => openZoomScreenshot(latestShot, s.name)}
                          className="mt-0.5 inline-flex items-center gap-1.5 rounded-lg border border-[#D9A93E]/55 bg-[#0B1830] px-2 py-1 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                        >
                          <AuthProtectedImage
                            src={latestShot.screenshot_url}
                            alt="Payment screenshot"
                            className="h-7 w-7 rounded object-cover"
                          />
                          <ZoomIn className="h-3.5 w-3.5" />
                          <span>{t(lang, 'Zoom Dekho', 'View / Zoom')}</span>
                        </button>
                      ) : (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
                          <ImageIcon className="h-3.5 w-3.5" />
                          {t(lang, 'Nahi bheja', 'None')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 3 Required Buttons: APPROVE / ACTIVATE, REJECT, DELETE */}
                  {s.id > 0 ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy || activeStatus === 'ACTIVE'}
                        onClick={() => void handleAction(s, primaryClass, 'activate')}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 text-xs font-bold text-[#051410] hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t(lang, 'APPROVE / ACTIVATE', 'APPROVE / ACTIVATE')}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmDeleteStudent(null);
                          setRejectReason('');
                          setConfirmReject({ student: s, classLevel: primaryClass });
                        }}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-amber-400/55 bg-amber-950/40 px-3 text-xs font-bold text-amber-200 hover:bg-amber-950/70 disabled:opacity-40 whitespace-nowrap"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>REJECT</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmReject(null);
                          setConfirmDeleteStudent(s);
                        }}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/55 bg-rose-950/45 px-3 text-xs font-bold text-rose-200 hover:bg-rose-950/75 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>DELETE</span>
                      </button>
                    </div>
                  ) : (
                    <div className="shrink-0 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-[11px] font-semibold text-[#C7C4B8]">
                      {t(lang, 'Cloud Record (Safe)', 'Cloud Record (Safe)')}
                    </div>
                  )}
                </div>

                {/* Optional quick secondary class toggle (strictly isolated) */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1E3766]/60 pt-2 text-[11px] text-[#959BB0]">
                  <span>
                    {(() => {
                      const note =
                        primaryClass === '12' ? s.rejection_reason_12 : s.rejection_reason;
                      return note
                        ? `Reject note: ${note}`
                        : `Joined: ${formatDateTime(s.created_at)}`;
                    })()}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeStatus === 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction(s, primaryClass, 'revoke')}
                        className="rounded-lg border border-rose-500/45 bg-rose-950/30 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-950/60"
                      >
                        Class {primaryClass} Band Karo
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleAction(
                          s,
                          otherClass,
                          otherStatus === 'ACTIVE' ? 'revoke' : 'activate'
                        )
                      }
                      className="rounded-lg border border-sky-400/45 bg-sky-950/35 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900/55"
                    >
                      {otherStatus === 'ACTIVE'
                        ? `Class ${otherClass} Band Karo`
                        : `Class ${otherClass} Active Karo`}
                    </button>
                  </div>
                </div>

                {/* Inline Confirm: Reject */}
                {isRejectConfirmOpen && (
                  <div className="space-y-2 rounded-xl border border-amber-400/60 bg-amber-950/35 p-3 text-xs">
                    <p className="font-bold text-amber-200">
                      Kya aap pakke hai? {s.name} (Class {primaryClass}) ka payment Reject kare?
                    </p>
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder={t(lang, 'Reject karne ka karan (optional)...', 'Rejection reason (optional)...')}
                      className="min-h-[36px] w-full rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleAction(s, primaryClass, 'reject', rejectReason)}
                        className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#071124] hover:bg-amber-400"
                      >
                        {t(lang, 'Haan, Reject Karo', 'Yes, Reject')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmReject(null);
                          setRejectReason('');
                        }}
                        className="rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8]"
                      >
                        {t(lang, 'Cancel', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Confirm: Delete */}
                {isDeleteConfirmOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/60 bg-rose-950/40 p-3 text-xs">
                    <p className="font-bold text-rose-200">
                      Kya aap pakke hai? {s.name} ki entry hamesha ke liye Delete kare?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(s)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                      >
                        {t(lang, 'Haan, Delete Karo', 'Yes, Delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStudent(null)}
                        className="rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1.5 text-xs font-semibold text-[#C7C4B8]"
                      >
                        {t(lang, 'Cancel', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Zoomable Payment Screenshot Modal */}
      {previewShot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewShot(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col gap-3 rounded-2xl border border-[#D9A93E]/60 bg-[#0B1830] p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#F6DC8C]">
                  {previewShot.studentName} · {previewShot.classLabel}
                </p>
                <p className="truncate text-[11px] text-[#959BB0]">UTR: {previewShot.utr}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-[46px] text-center font-mono text-xs text-[#E8BE59]">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F4F1E8]"
                  aria-label="Reset zoom"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewShot(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex max-h-[75vh] flex-1 items-center justify-center overflow-auto rounded-xl border border-[#1E3766] bg-[#071124] p-2">
              <div style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }} className="transition-transform">
                <AuthProtectedImage
                  src={previewShot.url}
                  alt="Payment screenshot zoom preview"
                  className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
