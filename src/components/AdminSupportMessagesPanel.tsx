import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageSquare, Phone, RefreshCw, Trash2 } from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';

interface AdminSupportInfo {
  phone: string;
  telHref: string;
  available: boolean;
  istTimeLabel: string;
  unreadCount: number;
}

interface DoubtMessageRow {
  id: number;
  student_id: number | null;
  student_name: string;
  student_phone: string;
  message: string;
  source_page: string;
  ist_timestamp: string;
  is_read: number;
  created_at: string;
}

export function AdminSupportMessagesPanel({
  onBack,
  onUnreadChange,
  lang = 'hi',
}: {
  onBack?: () => void;
  onUnreadChange?: (count: number) => void;
  lang?: Language;
}) {
  const [info, setInfo] = useState<AdminSupportInfo | null>(null);
  const [messages, setMessages] = useState<DoubtMessageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [infoRes, msgRes] = await Promise.all([
        apiRequest<AdminSupportInfo>('/api/admin/support-info'),
        apiRequest<{ messages: DoubtMessageRow[] }>('/api/admin/support-doubt-messages'),
      ]);
      setInfo(infoRes);
      setMessages(Array.isArray(msgRes?.messages) ? msgRes.messages : []);
      if (onUnreadChange) onUnreadChange(Number(infoRes?.unreadCount || 0));
    } catch (err: any) {
      setError(
        err?.message ||
          t(lang, 'Messages load karne me samasya aayi.', 'Failed to load messages.')
      );
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange, lang]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleRead = async (row: DoubtMessageRow) => {
    const nextRead = row.is_read ? 0 : 1;
    try {
      await apiRequest(`/api/admin/support-doubt-messages/${row.id}/read`, {
        method: 'PATCH',
        body: JSON.stringify({ is_read: nextRead }),
      });
      setMessages((prev) => {
        const updated = prev.map((m) => (m.id === row.id ? { ...m, is_read: nextRead } : m));
        if (onUnreadChange) {
          onUnreadChange(updated.filter((m) => m.is_read === 0).length);
        }
        return updated;
      });
    } catch (err: any) {
      setError(err?.message || t(lang, 'Status update nahi hua.', 'Failed to update status.'));
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/support-doubt-messages/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      setMessages((prev) => {
        const updated = prev.filter((m) => m.id !== id);
        if (onUnreadChange) {
          onUnreadChange(updated.filter((m) => m.is_read === 0).length);
        }
        return updated;
      });
    } catch (err: any) {
      setError(
        err?.message ||
          t(lang, 'Message hatane me samasya aayi.', 'Failed to delete message.')
      );
    }
  };

  return (
    <div className="space-y-5 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-[#1E3766] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'Sirf Admin Ke Liye (24×7 Visible)', 'Admin Only (Visible 24×7)')}
          </p>
          <h2 className="mt-1 flex items-center gap-2 text-xl font-bold text-[#F4F1E8] sm:text-2xl">
            <MessageSquare className="h-5 w-5 text-[#E8BE59]" />
            <span>Student Doubt / Call-Time Messages</span>
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t(lang, 'Wapas', 'Back')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Always-visible Admin Phone Number Card */}
      {info && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Phone className="h-5 w-5 text-[#E8BE59]" />
            <div>
              <p className="text-xs text-[#959BB0]">
                {t(
                  lang,
                  'Aapka Support Number (Admin ko hamesha dikhta hai)',
                  'Your Support Number (always visible to Admin)'
                )}
              </p>
              <p className="font-mono-tabular text-lg font-bold text-[#F6DC8C]">{info.phone}</p>
            </div>
          </div>
          <div className="text-xs sm:text-right">
            <p
              className={`font-bold ${
                info.available ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {info.available
                ? t(
                    lang,
                    'Abhi Students ko Number DIKH raha hai (7–8 AM & 6–8 PM IST)',
                    'Number is currently VISIBLE to students (7–8 AM & 6–8 PM IST)'
                  )
                : t(
                    lang,
                    'Abhi Students ko Number CHHUPA hua hai',
                    'Number is currently HIDDEN from students'
                  )}
            </p>
            <p className="mt-0.5 text-[#959BB0]">Server IST: {info.istTimeLabel}</p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-3 text-xs font-semibold text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-sm text-[#959BB0]">
          {t(lang, 'Load ho raha hai...', 'Loading...')}
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-sm text-[#959BB0]">
          {t(lang, 'Abhi kisi bachche ka message nahi aaya hai.', 'No student messages yet.')}
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-xl border p-4 ${
                m.is_read === 0
                  ? 'border-[#D9A93E]/60 bg-[#0F2142]/70'
                  : 'border-[#1E3766] bg-[#071124]'
              }`}
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#F6DC8C]">
                      {m.student_name || 'Student'}
                    </span>
                    {m.student_phone && (
                      <span className="font-mono-tabular text-[#C7C4B8]">{m.student_phone}</span>
                    )}
                    <span className="text-[#959BB0]">· {m.ist_timestamp}</span>
                    <span className="text-[#959BB0]">· {m.source_page}</span>
                    {m.is_read === 0 && (
                      <span className="rounded bg-[#D9A93E] px-1.5 py-0.5 text-[10px] font-bold text-[#071124]">
                        {t(lang, 'NAYA', 'NEW')}
                      </span>
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-[#F4F1E8] whitespace-pre-wrap break-words">
                    {m.message}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRead(m)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{m.is_read ? t(lang, 'Unread', 'Mark Unread') : t(lang, 'Padh Liya', 'Mark Read')}</span>
                  </button>

                  {confirmDeleteId === m.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="min-h-[36px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500"
                      >
                        {t(lang, 'Haan', 'Yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-bold text-[#C7C4B8]"
                      >
                        {t(lang, 'Nahi', 'No')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-rose-600/90 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'Hatao', 'Delete')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
