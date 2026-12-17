import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  CloudCheck,
  Crown,
  ExternalLink,
  FileText,
  Megaphone,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Language,
  NotificationCategory,
  StudentNotificationItem,
  StudentNotificationsResponse,
  SubjectId,
} from '../types.ts';
import { auth } from '../firebase.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  inspectFcmCapability,
  registerStudentFcmPush,
  subscribeForegroundFcmMessages,
  type FcmSupportStatus,
} from '../lib/fcm.ts';
import {
  deleteNotificationFromFirestore,
  isFirebaseStudentReady,
  markNotificationReadInFirestore,
  syncFcmTokenToFirestore,
  syncStudentNotificationsToFirestore,
} from '../lib/firestoreSync.ts';

type InboxFilter =
  | 'all'
  | 'unread'
  | 'important'
  | 'content'
  | 'reminders'
  | 'subscription';

interface Props {
  lang: Language;
  studentId?: number | null;
  subscriptionStatus?: 'free' | 'active';
  onNavigate?: (
    target: 'overview' | 'subject' | 'notes' | 'tests' | 'subscription' | 'planner',
    subjectId?: SubjectId | null
  ) => void;
  externalOpenSignal?: number;
  onUnreadCountChange?: (unreadCount: number) => void;
}

export function StudentNotificationBell({
  lang,
  studentId,
  subscriptionStatus,
  onNavigate,
  externalOpenSignal = 0,
  onUnreadCountChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<StudentNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [importantUnreadCount, setImportantUnreadCount] = useState(0);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [firestoreSynced, setFirestoreSynced] = useState(false);

  // FCM Push state
  const [fcmCap, setFcmCap] = useState<FcmSupportStatus | null>(null);
  const [fcmRegisteredCount, setFcmRegisteredCount] = useState(0);
  const [fcmBusy, setFcmBusy] = useState(false);
  const [fcmBanner, setFcmBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [foregroundBanner, setForegroundBanner] = useState<{ title: string; body: string } | null>(null);

  const loadNotifications = useCallback(
    async (syncCloud = true) => {
      if (!studentId) return;
      setLoading(true);
      try {
        const res = await apiRequest<StudentNotificationsResponse>('/api/notifications');
        const list = res.notifications || [];
        setItems(list);
        setUnreadCount(Number(res.unreadCount || 0));
        setImportantUnreadCount(Number(res.importantUnreadCount || 0));
        onUnreadCountChange?.(Number(res.unreadCount || 0));

        const fbUser = auth.currentUser;
        if (syncCloud && fbUser && isFirebaseStudentReady(fbUser) && list.length > 0) {
          void syncStudentNotificationsToFirestore(fbUser.uid, list)
            .then((ok) => {
              if (ok) setFirestoreSynced(true);
            })
            .catch(() => {});
        }
      } catch {
        // Keep previous state cleanly on transient offline errors
      } finally {
        setLoading(false);
      }
    },
    [onUnreadCountChange, studentId]
  );

  const refreshFcmStatus = useCallback(async () => {
    const cap = await inspectFcmCapability();
    setFcmCap(cap);
    if (!studentId) return;
    try {
      const res = await apiRequest<{ registeredCount: number }>('/api/notifications/fcm-status');
      setFcmRegisteredCount(Number(res.registeredCount || 0));
    } catch {
      // ignore optional push status error
    }
  }, [studentId]);

  useEffect(() => {
    void loadNotifications(true);
    void refreshFcmStatus();
  }, [loadNotifications, refreshFcmStatus, subscriptionStatus]);

  useEffect(() => {
    if (externalOpenSignal > 0) {
      setOpen(true);
      void loadNotifications(false);
    }
  }, [externalOpenSignal, loadNotifications]);

  useEffect(() => {
    let cleanup: (() => void) | null = null;
    let active = true;
    void subscribeForegroundFcmMessages((payload) => {
      if (!active) return;
      const title =
        payload.notification?.title ||
        (typeof payload.data?.title === 'string' ? payload.data.title : '') ||
        t(lang, 'नई सूचना प्राप्त हुई', 'New Notification Received');
      const body =
        payload.notification?.body ||
        (typeof payload.data?.body === 'string' ? payload.data.body : '') ||
        '';
      setForegroundBanner({ title, body });
      void loadNotifications(true);
    }).then((unsub) => {
      if (active) cleanup = unsub;
      else if (unsub) unsub();
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, [lang, loadNotifications]);

  const handleMarkRead = async (item: StudentNotificationItem, nextRead = true) => {
    setBusyKey(item.notif_key);
    try {
      const res = await apiRequest<StudentNotificationsResponse & { ok: boolean }>(
        `/api/notifications/${encodeURIComponent(item.notif_key)}/read`,
        {
          method: 'PATCH',
          body: JSON.stringify({ is_read: nextRead }),
        }
      );
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
      setImportantUnreadCount(Number(res.importantUnreadCount || 0));
      onUnreadCountChange?.(Number(res.unreadCount || 0));

      const fbUser = auth.currentUser;
      if (fbUser && isFirebaseStudentReady(fbUser)) {
        void markNotificationReadInFirestore(fbUser.uid, item.notif_key, nextRead).catch(() => {});
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const prevUnreadKeys = items.filter((n) => !n.is_read).map((n) => n.notif_key);
      const res = await apiRequest<StudentNotificationsResponse & { ok: boolean }>(
        '/api/notifications/mark-all-read',
        { method: 'POST' }
      );
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
      setImportantUnreadCount(Number(res.importantUnreadCount || 0));
      onUnreadCountChange?.(Number(res.unreadCount || 0));

      const fbUser = auth.currentUser;
      if (fbUser && isFirebaseStudentReady(fbUser)) {
        for (const k of prevUnreadKeys.slice(0, 30)) {
          void markNotificationReadInFirestore(fbUser.uid, k, true).catch(() => {});
        }
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (item: StudentNotificationItem) => {
    setBusyKey(item.notif_key);
    try {
      const res = await apiRequest<StudentNotificationsResponse & { ok: boolean }>(
        `/api/notifications/${encodeURIComponent(item.notif_key)}`,
        { method: 'DELETE' }
      );
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
      setImportantUnreadCount(Number(res.importantUnreadCount || 0));
      onUnreadCountChange?.(Number(res.unreadCount || 0));

      const fbUser = auth.currentUser;
      if (fbUser && isFirebaseStudentReady(fbUser)) {
        void deleteNotificationFromFirestore(fbUser.uid, item.notif_key).catch(() => {});
      }
    } finally {
      setBusyKey(null);
    }
  };

  const handleEnablePush = async () => {
    setFcmBusy(true);
    setFcmBanner(null);
    try {
      const result = await registerStudentFcmPush();
      if (!result.ok || !result.token) {
        setFcmBanner({
          type: result.errorCode === 'missing_vapid_key' || result.errorCode === 'browser_unsupported' ? 'info' : 'error',
          text:
            result.errorMessage ||
            t(lang, 'पुश नोटिफिकेशन सक्रिय नहीं हो सका।', 'Could not enable push notifications.'),
        });
        await refreshFcmStatus();
        return;
      }

      await apiRequest('/api/notifications/fcm-token', {
        method: 'POST',
        body: JSON.stringify({ token: result.token, platform: 'web' }),
      });

      const fbUser = auth.currentUser;
      if (fbUser && isFirebaseStudentReady(fbUser)) {
        void syncFcmTokenToFirestore(fbUser.uid, result.token, 'web').catch(() => {});
      }

      setFcmBanner({
        type: 'success',
        text: t(
          lang,
          'Firebase Cloud Messaging पुश नोटिफिकेशन इस डिवाइस पर सक्रिय हो गया है।',
          'Firebase Cloud Messaging push notifications are now active on this device.'
        ),
      });
      await refreshFcmStatus();
    } catch (err: any) {
      setFcmBanner({
        type: 'error',
        text: err?.message || t(lang, 'FCM पंजीकरण विफल।', 'FCM registration failed.'),
      });
    } finally {
      setFcmBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setFcmBusy(true);
    try {
      await apiRequest('/api/notifications/fcm-token', { method: 'DELETE' });
      setFcmRegisteredCount(0);
      setFcmBanner({
        type: 'info',
        text: t(lang, 'इस डिवाइस से पुश नोटिफिकेशन हटाया गया।', 'Push notifications disabled for this device.'),
      });
    } finally {
      setFcmBusy(false);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filter === 'unread') return !item.is_read;
      if (filter === 'important') return item.is_important;
      if (filter === 'content') return item.category === 'new_chapter' || item.category === 'new_notes';
      if (filter === 'reminders') return item.category === 'exam_reminder' || item.category === 'test_reminder';
      if (filter === 'subscription') return item.category === 'subscription_expiry';
      return true;
    });
  }, [filter, items]);

  const getCategoryMeta = (cat: NotificationCategory) => {
    switch (cat) {
      case 'new_chapter':
        return {
          label: t(lang, 'नया अध्याय', 'New Chapter'),
          Icon: BookOpen,
          cls: 'border-sky-500/40 bg-sky-950/40 text-sky-200',
        };
      case 'new_notes':
        return {
          label: t(lang, 'नए नोट्स / PDF', 'New Notes / PDF'),
          Icon: FileText,
          cls: 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200',
        };
      case 'test_reminder':
        return {
          label: t(lang, 'टेस्ट रिमाइंडर', 'Test Reminder'),
          Icon: ClipboardCheck,
          cls: 'border-indigo-500/40 bg-indigo-950/40 text-indigo-200',
        };
      case 'exam_reminder':
        return {
          label: t(lang, 'परीक्षा रिमाइंडर', 'Exam Reminder'),
          Icon: CalendarClock,
          cls: 'border-rose-500/45 bg-rose-950/45 text-rose-200',
        };
      case 'subscription_expiry':
        return {
          label: t(lang, 'सदस्यता अलर्ट', 'Subscription Alert'),
          Icon: Crown,
          cls: 'border-amber-500/45 bg-amber-950/45 text-amber-200',
        };
      case 'announcement':
      default:
        return {
          label: t(lang, 'आधिकारिक सूचना', 'Announcement'),
          Icon: Megaphone,
          cls: 'border-[#D9A93E]/45 bg-[#14284C] text-[#F6DC8C]',
        };
    }
  };

  const handleActionClick = (item: StudentNotificationItem) => {
    if (!item.is_read) {
      void handleMarkRead(item, true);
    }
    if (item.action_tab && onNavigate) {
      setOpen(false);
      onNavigate(item.action_tab, item.subject_id || null);
    }
  };

  const actionButtonLabel = (tab: StudentNotificationItem['action_tab']) => {
    switch (tab) {
      case 'notes':
        return t(lang, 'नोट्स खोलें', 'Open Notes');
      case 'tests':
        return t(lang, 'ऑनलाइन टेस्ट खोलें', 'Open Tests');
      case 'subject':
        return t(lang, 'विषय खोलें', 'Open Subject');
      case 'subscription':
        return t(lang, '₹199 प्लान देखें', 'View Subscription');
      case 'planner':
        return t(lang, 'स्टडी प्लानर खोलें', 'Open Planner');
      default:
        return t(lang, 'देखें', 'Open');
    }
  };

  return (
    <>
      {/* Header Notification Bell Button */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void loadNotifications(false);
        }}
        aria-label={t(lang, 'सूचना इनबॉक्स खोलें', 'Open Notification Inbox')}
        className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          importantUnreadCount > 0
            ? 'border-[#D9A93E]/70 bg-[#14284C] text-[#F6DC8C] hover:border-[#E8BE59]'
            : unreadCount > 0
              ? 'border-sky-400/50 bg-[#0F203F] text-sky-100 hover:border-sky-300'
              : 'border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
        }`}
      >
        {importantUnreadCount > 0 ? (
          <BellRing className="h-4 w-4 text-[#E8BE59]" />
        ) : (
          <Bell className="h-4 w-4 text-[#E8BE59]" />
        )}
        <span className="hidden sm:inline">{t(lang, 'सूचनाएँ', 'Alerts')}</span>
        {unreadCount > 0 && (
          <span
            className={`inline-flex min-w-[20px] items-center justify-center rounded-md px-1.5 py-0.5 font-mono-tabular text-[11px] font-bold leading-none ${
              importantUnreadCount > 0
                ? 'bg-rose-500 text-white'
                : 'bg-[#D9A93E] text-[#071124]'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Responsive Slide-over / Modal Notification Inbox & History */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={t(lang, 'सूचना और घोषणा इनबॉक्स', 'Notifications & Announcements Inbox')}
        >
          <div className="flex h-full w-full max-w-xl flex-col border-l border-[#1E3766] bg-[#071124] text-[#F4F1E8] shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#1E3766] bg-[#0B1830] px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BellRing className="h-5 w-5 text-[#E8BE59]" />
                  <h2 className="truncate text-base font-bold text-[#F4F1E8]">
                    {t(lang, 'सूचना इनबॉक्स एवं इतिहास', 'Notification Inbox & History')}
                  </h2>
                  {unreadCount > 0 && (
                    <span className="rounded-md bg-[#D9A93E] px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-[#071124]">
                      {unreadCount} {t(lang, 'अपठित', 'Unread')}
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#959BB0]">
                  <span>
                    {t(
                      lang,
                      'अध्याय, नोट्स, टेस्ट, परीक्षा व सदस्यता सूचनाएँ',
                      'Chapters, notes, tests, exams & subscription alerts'
                    )}
                  </span>
                  {firestoreSynced && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <CloudCheck className="h-3 w-3" />
                      <span>Firestore Synced</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadNotifications(true)}
                  disabled={loading}
                  title={t(lang, 'रीफ्रेश करें', 'Refresh')}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t(lang, 'बंद करें', 'Close')}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Foreground FCM Arrival Toast */}
            {foregroundBanner && (
              <div className="mx-4 mt-3 flex items-start justify-between gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#14284C] p-3 text-xs">
                <div>
                  <p className="font-bold text-[#F6DC8C]">{foregroundBanner.title}</p>
                  {foregroundBanner.body && <p className="mt-0.5 text-[#E8E4D8]">{foregroundBanner.body}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setForegroundBanner(null)}
                  className="rounded p-1 text-[#C7C4B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* FCM Web Push Integration Strip */}
            <div className="border-b border-[#1E3766] bg-[#0A162B] px-4 py-2.5 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-[11px]">
                  <p className="font-semibold text-[#F4F1E8]">
                    {t(lang, 'मोबाइल / ब्राउज़र पुश अलर्ट (FCM)', 'Push Notifications (Firebase Cloud Messaging)')}
                  </p>
                  <p className="text-[#959BB0]">
                    {!fcmCap?.supported
                      ? t(
                          lang,
                          'इस ब्राउज़र/फ्रेम में पुश सपोर्ट सीमित है — इन-ऐप बेल और Firestore सिंक चालू हैं।',
                          'Push notifications are unsupported in this view — in-app Bell & Firestore sync stay live.'
                        )
                      : !fcmCap.configured
                        ? t(
                            lang,
                            'पुश टोकन हेतु VITE_FIREBASE_VAPID_KEY आवश्यक है (इन-ऐप बेल पूरी तरह सक्रिय है)।',
                            'Set VITE_FIREBASE_VAPID_KEY for Web Push tokens (in-app alerts remain active).'
                          )
                        : fcmRegisteredCount > 0
                          ? t(
                              lang,
                              `${fcmRegisteredCount} डिवाइस Firebase Cloud Messaging से जुड़ा है।`,
                              `${fcmRegisteredCount} device registered with Firebase Cloud Messaging.`
                            )
                          : t(
                              lang,
                              'नई सूचनाओं के लिए ब्राउज़र पुश अलर्ट चालू करें।',
                              'Enable instant browser push alerts for new announcements.'
                            )}
                  </p>
                </div>

                {fcmCap?.supported && fcmCap.configured && (
                  fcmRegisteredCount > 0 ? (
                    <button
                      type="button"
                      disabled={fcmBusy}
                      onClick={() => void handleDisablePush()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-3 text-[11px] font-semibold text-[#C7C4B8] hover:text-white disabled:opacity-50"
                    >
                      <BellOff className="h-3.5 w-3.5 text-amber-300" />
                      <span>{t(lang, 'पुश बंद करें', 'Disable Push')}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={fcmBusy}
                      onClick={() => void handleEnablePush()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-50"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span>{fcmBusy ? t(lang, 'चालू हो रहा है...', 'Enabling...') : t(lang, 'पुश चालू करें', 'Enable Push')}</span>
                    </button>
                  )
                )}
              </div>

              {fcmBanner && (
                <p
                  className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    fcmBanner.type === 'success'
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                      : fcmBanner.type === 'error'
                        ? 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                        : 'border-sky-500/40 bg-sky-950/40 text-sky-200'
                  }`}
                >
                  {fcmBanner.text}
                </p>
              )}
            </div>

            {/* Category Filters & Mark All Read Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {[
                  { id: 'all' as InboxFilter, hi: `सभी (${items.length})`, en: `All (${items.length})` },
                  { id: 'unread' as InboxFilter, hi: `अपठित (${unreadCount})`, en: `Unread (${unreadCount})` },
                  { id: 'important' as InboxFilter, hi: 'महत्वपूर्ण', en: 'Important' },
                  { id: 'content' as InboxFilter, hi: 'अध्याय व नोट्स', en: 'Chapters & Notes' },
                  { id: 'reminders' as InboxFilter, hi: 'परीक्षा व टेस्ट', en: 'Exams & Tests' },
                  { id: 'subscription' as InboxFilter, hi: 'सदस्यता', en: 'Subscription' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-semibold transition-colors ${
                      filter === f.id
                        ? 'bg-[#D9A93E] text-[#071124]'
                        : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                    }`}
                  >
                    {t(lang, f.hi, f.en)}
                  </button>
                ))}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#D9A93E]/45 bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#F6DC8C] hover:bg-[#14284C] disabled:opacity-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>{t(lang, 'सभी पढ़ा चिह्नित करें', 'Mark All Read')}</span>
                </button>
              )}
            </div>

            {/* Notification List */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
              {loading && items.length === 0 ? (
                <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#959BB0]">
                  {t(lang, 'सूचना इतिहास लोड हो रहा है...', 'Loading notification history...')}
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
                  <Bell className="mx-auto h-8 w-8 text-[#E8BE59]/60" />
                  <p className="text-sm font-semibold text-[#F4F1E8]">
                    {t(lang, 'इस श्रेणी में कोई सूचना नहीं है।', 'No notifications in this view.')}
                  </p>
                  <p className="text-xs text-[#959BB0]">
                    {t(
                      lang,
                      'जब एडमिन नया अध्याय, नोट्स, ऑनलाइन टेस्ट या आधिकारिक सूचना प्रकाशित करेंगे, तो वह यहाँ दिखेगी।',
                      'Real announcements, new chapters, study notes, test alerts, and subscription notices appear here.'
                    )}
                  </p>
                </div>
              ) : (
                filteredItems.map((item) => {
                  const cat = getCategoryMeta(item.category);
                  const CatIcon = cat.Icon;
                  const isBusy = busyKey === item.notif_key;
                  const isExamAlert = item.priority === 'exam_alert';
                  const isImportantNotice = item.priority === 'important';

                  return (
                    <article
                      key={item.notif_key}
                      className={`rounded-2xl border p-4 transition-colors ${
                        isExamAlert
                          ? 'border-rose-500/55 bg-rose-950/30'
                          : isImportantNotice
                            ? 'border-[#D9A93E]/60 bg-[#0E1E3B]'
                            : item.is_read
                              ? 'border-[#1E3766] bg-[#0B1830]/75 opacity-90'
                              : 'border-sky-500/45 bg-[#0C1D3A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {!item.is_read && (
                            <span
                              title={t(lang, 'अपठित सूचना', 'Unread')}
                              className="inline-flex items-center gap-1 rounded-md bg-[#D9A93E] px-1.5 py-0.5 text-[10px] font-bold text-[#071124]"
                            >
                              {t(lang, 'नया', 'NEW')}
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${cat.cls}`}>
                            <CatIcon className="h-3 w-3" />
                            <span>{cat.label}</span>
                          </span>
                          {(isExamAlert || isImportantNotice) && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${
                                isExamAlert
                                  ? 'border-rose-400/50 bg-rose-900/50 text-rose-100'
                                  : 'border-[#D9A93E]/50 bg-[#14284C] text-[#F6DC8C]'
                              }`}
                            >
                              <AlertTriangle className="h-3 w-3" />
                              <span>
                                {isExamAlert
                                  ? t(lang, 'अत्यावश्यक अलर्ट', 'Urgent Alert')
                                  : t(lang, 'महत्वपूर्ण', 'Important')}
                              </span>
                            </span>
                          )}
                        </div>

                        <span className="shrink-0 font-mono-tabular text-[10px] text-[#959BB0]">
                          {new Date(item.created_at).toLocaleDateString('hi-IN', {
                            day: '2-digit',
                            month: 'short',
                          })}
                        </span>
                      </div>

                      <h3 className={`mt-2 text-sm font-bold ${item.is_read ? 'text-[#E5E1D6]' : 'text-white'}`}>
                        {t(lang, item.title_hi, item.title_en || item.title_hi)}
                      </h3>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8]">
                        {t(lang, item.message_hi, item.message_en || item.message_hi)}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.action_tab && onNavigate && (
                            <button
                              type="button"
                              onClick={() => handleActionClick(item)}
                              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#D9A93E] px-3 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                            >
                              <span>{actionButtonLabel(item.action_tab)}</span>
                              <ExternalLink className="h-3 w-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkRead(item, !item.is_read)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white disabled:opacity-50"
                          >
                            <CheckCheck className={`h-3.5 w-3.5 ${item.is_read ? 'text-emerald-400' : 'text-[#E8BE59]'}`} />
                            <span>
                              {item.is_read
                                ? t(lang, 'अपठित रखें', 'Mark Unread')
                                : t(lang, 'पढ़ा चिह्नित करें', 'Mark Read')}
                            </span>
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(item)}
                          title={t(lang, 'मेरे इनबॉक्स से हटाएँ', 'Delete from my inbox')}
                          aria-label={t(lang, 'सूचना हटाएँ', 'Delete notification')}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-950/30 px-2.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-950/60 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'हटाएँ', 'Delete')}</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
