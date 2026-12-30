import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Circle,
  Clock,
  CloudCheck,
  Edit3,
  Flame,
  ListChecks,
  NotebookPen,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  Settings,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ChapterItem,
  Language,
  StudyPlannerConfig,
  StudyPlannerDay,
  StudyPlannerPriority,
  StudyPlannerResponse,
  StudyPlannerTask,
  StudyPlannerTaskType,
  StudyTimetableSlot,
  SubjectId,
  SubjectMeta,
  UserProfile,
} from '../types.ts';
import { SUBJECTS } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import { getSubjectContentLang } from '../lib/langText.ts';
import { auth } from '../firebase.ts';
import {
  deletePlannerTaskFromFirestore,
  deleteTimetableSlotFromFirestore,
  isFirebaseStudentReady,
  loadStudentPlannerFromFirestore,
  syncPlannerConfigToFirestore,
  syncPlannerTaskToFirestore,
  syncTimetableSlotToFirestore,
  type FirestorePlannerCloudSnapshot,
} from '../lib/firestoreSync.ts';

type PlannerSubTab = 'daily' | 'timetable' | 'trackers' | 'weekly';
type TaskStatusFilter = 'all' | 'pending' | 'completed';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile;
  onSelectSubject?: (
    id: SubjectId,
    chapterId?: number | 'all',
    tab?: 'syllabus' | 'books' | 'notes' | 'qa' | 'mcq' | 'papers'
  ) => void;
}

const PLANNER_DAYS: { id: StudyPlannerDay; hi: string; en: string; shortHi: string; shortEn: string }[] = [
  { id: 'daily', hi: 'प्रतिदिन (Daily)', en: 'Every Day', shortHi: 'प्रतिदिन', shortEn: 'Daily' },
  { id: 'mon', hi: 'सोमवार', en: 'Monday', shortHi: 'सोम', shortEn: 'Mon' },
  { id: 'tue', hi: 'मंगलवार', en: 'Tuesday', shortHi: 'मंगल', shortEn: 'Tue' },
  { id: 'wed', hi: 'बुधवार', en: 'Wednesday', shortHi: 'बुध', shortEn: 'Wed' },
  { id: 'thu', hi: 'गुरुवार', en: 'Thursday', shortHi: 'गुरु', shortEn: 'Thu' },
  { id: 'fri', hi: 'शुक्रवार', en: 'Friday', shortHi: 'शुक्र', shortEn: 'Fri' },
  { id: 'sat', hi: 'शनिवार', en: 'Saturday', shortHi: 'शनि', shortEn: 'Sat' },
  { id: 'sun', hi: 'रविवार', en: 'Sunday', shortHi: 'रवि', shortEn: 'Sun' },
];

const JS_DAY_TO_PLANNER: StudyPlannerDay[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeMinutesBetween(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (![sh, sm, eh, em].every(Number.isFinite)) return 60;
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  return Math.max(10, Math.min(480, diff));
}

function formatDuration(mins: number, lang: Language): string {
  if (mins <= 0) return t(lang, '0 मिनट', '0 min');
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return t(lang, `${m} मिनट`, `${m}m`);
  if (m === 0) return t(lang, `${h} घंटे`, `${h}h`);
  return t(lang, `${h} घं ${m} मि`, `${h}h ${m}m`);
}

function formatCountdown(examDateStr: string, nowMs: number) {
  if (!examDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(examDateStr)) return null;
  const targetMs = new Date(`${examDateStr}T09:00:00+05:30`).getTime();
  if (Number.isNaN(targetMs)) return null;
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return { isPast: true, days: 0, hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return { isPast: false, days, hours, minutes };
}

export function StudentStudyPlannerView({
  lang,
  subjects = SUBJECTS,
  user,
  onSelectSubject,
}: Props) {
  const [subTab, setSubTab] = useState<PlannerSubTab>('daily');
  const [planner, setPlanner] = useState<StudyPlannerResponse | null>(null);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [cloudSnapshot, setCloudSnapshot] = useState<FirestorePlannerCloudSnapshot | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  // Live clock tick for Exam Countdown and Reminder Highlighting
  const [nowMs, setNowMs] = useState(() => Date.now());
  const notifiedKeysRef = useRef<Set<string>>(new Set());
  const [browserNotifPermission, setBrowserNotifPermission] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return window.Notification.permission;
  });

  // Settings / Exam Countdown Editor
  const [editingSettings, setEditingSettings] = useState(false);
  const [cfgTargetMins, setCfgTargetMins] = useState(120);
  const [cfgTargetTasks, setCfgTargetTasks] = useState(4);
  const [cfgExamTitle, setCfgExamTitle] = useState('');
  const [cfgExamDate, setCfgExamDate] = useState('');
  const [cfgRemindersEnabled, setCfgRemindersEnabled] = useState(true);
  const [cfgReminderTime, setCfgReminderTime] = useState('18:00');

  // Task Form (Create & Edit)
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [taskType, setTaskType] = useState<StudyPlannerTaskType>('daily_target');
  const [taskSubject, setTaskSubject] = useState<SubjectId>('maths');
  const [taskChapterId, setTaskChapterId] = useState<string>('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(() => getTodayIsoLocal());
  const [taskReminderTime, setTaskReminderTime] = useState('');
  const [taskPlannedMinutes, setTaskPlannedMinutes] = useState(45);
  const [taskPriority, setTaskPriority] = useState<StudyPlannerPriority>('medium');

  // Task Filters
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [typeFilter, setTypeFilter] = useState<StudyPlannerTaskType | 'all'>('all');
  const [subjectFilter, setSubjectFilter] = useState<SubjectId | 'all'>('all');

  // Timetable Form & Filter
  const [selectedDay, setSelectedDay] = useState<StudyPlannerDay | 'all'>('all');
  const [slotDay, setSlotDay] = useState<StudyPlannerDay>('daily');
  const [slotSubject, setSlotSubject] = useState<SubjectId>('maths');
  const [slotStart, setSlotStart] = useState('06:00');
  const [slotEnd, setSlotEnd] = useState('07:00');
  const [slotTopic, setSlotTopic] = useState('');
  const [slotReminder, setSlotReminder] = useState(true);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const hydrateConfigForm = useCallback((cfg: StudyPlannerConfig) => {
    setCfgTargetMins(cfg.daily_target_minutes);
    setCfgTargetTasks(cfg.daily_target_tasks);
    setCfgExamTitle(cfg.exam_title);
    setCfgExamDate(cfg.exam_date);
    setCfgRemindersEnabled(cfg.reminders_enabled);
    setCfgReminderTime(cfg.reminder_time || '18:00');
  }, []);

  const fetchPlanner = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [plannerRes, chaptersRes] = await Promise.all([
        apiRequest<StudyPlannerResponse>('/api/student/planner'),
        apiRequest<{ chapters: ChapterItem[] }>('/api/chapters').catch(() => ({ chapters: [] })),
      ]);
      setPlanner(plannerRes);
      hydrateConfigForm(plannerRes.config);
      setChapters(chaptersRes.chapters || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t(lang, 'स्टडी प्लानर लोड नहीं हो सका।', 'Could not load Study Planner.')
      );
    } finally {
      setLoading(false);
    }
  }, [hydrateConfigForm, lang]);

  useEffect(() => {
    fetchPlanner();
  }, [fetchPlanner, user.id]);

  // Load real Firebase Cloud Planner snapshot for owning student
  useEffect(() => {
    const fbUser = auth.currentUser;
    if (!fbUser || !isFirebaseStudentReady(fbUser)) {
      setCloudSnapshot(null);
      return;
    }
    let active = true;
    loadStudentPlannerFromFirestore(fbUser.uid)
      .then((snap) => {
        if (active && snap) setCloudSnapshot(snap);
      })
      .catch(() => {
        // Non-blocking: server API still persists everything securely
      });
    return () => {
      active = false;
    };
  }, [user.id, user.firebase_uid]);

  // Live 30s ticker for Exam Countdown & Reminder Check
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const sixSubjects = useMemo(() => {
    const allowed = new Set<SubjectId>([
      'hindi',
      'english',
      'maths',
      'science',
      'social_science',
      'drawing',
    ]);
    const filtered = subjects.filter((s) => allowed.has(s.id));
    return filtered.length === 6 ? filtered : SUBJECTS;
  }, [subjects]);

  const subjectName = useCallback(
    (id: SubjectId) => {
      const found = sixSubjects.find((s) => s.id === id);
      if (!found) return id;
      return t(lang, found.name_hi, found.name_en);
    },
    [sixSubjects, lang]
  );

  const taskTypeMeta = useCallback(
    (tp: StudyPlannerTaskType) => {
      switch (tp) {
        case 'daily_target':
          return {
            label: t(lang, 'दैनिक लक्ष्य', 'Daily Target'),
            badge: 'border-[#D9A93E]/50 bg-[#1A2D54] text-[#F6DC8C]',
          };
        case 'chapter_reminder':
          return {
            label: t(lang, 'अध्याय रिमाइंडर', 'Chapter Reminder'),
            badge: 'border-sky-500/40 bg-sky-950/50 text-sky-300',
          };
        case 'homework':
          return {
            label: t(lang, 'गृहकार्य (Homework)', 'Homework'),
            badge: 'border-amber-500/40 bg-amber-950/50 text-amber-300',
          };
        case 'revision':
          return {
            label: t(lang, 'रिवीजन शेड्यूल', 'Revision'),
            badge: 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300',
          };
      }
    },
    [lang]
  );

  const priorityMeta = useCallback(
    (p: StudyPlannerPriority) => {
      if (p === 'high') {
        return {
          label: t(lang, 'उच्च प्राथमिकता', 'High'),
          cls: 'text-rose-300 border-rose-500/40 bg-rose-950/40',
        };
      }
      if (p === 'low') {
        return {
          label: t(lang, 'सामान्य', 'Low'),
          cls: 'text-[#959BB0] border-[#1E3766] bg-[#071124]',
        };
      }
      return {
        label: t(lang, 'मध्यम', 'Medium'),
        cls: 'text-amber-300 border-amber-500/35 bg-amber-950/30',
      };
    },
    [lang]
  );

  const chaptersForTaskSubject = useMemo(
    () => chapters.filter((c) => c.subject_id === taskSubject),
    [chapters, taskSubject]
  );

  const todayKey = planner?.dailyProgress.today || getTodayIsoLocal();
  const todayDayCode: StudyPlannerDay = JS_DAY_TO_PLANNER[new Date(nowMs).getDay()] || 'mon';

  // Live Reminders (Today's Timetable Slots + Due Today / Overdue Tasks)
  const activeReminders = useMemo(() => {
    if (!planner) return [];
    const items: Array<{
      key: string;
      kind: 'timetable' | 'overdue' | 'due_today';
      timeLabel: string;
      subject: SubjectId;
      title: string;
      subtitle: string;
    }> = [];

    if (planner.config.reminders_enabled) {
      for (const slot of planner.timetable) {
        if (!slot.reminder_enabled) continue;
        if (slot.day_of_week === 'daily' || slot.day_of_week === todayDayCode) {
          items.push({
            key: `slot_${slot.id}`,
            kind: 'timetable',
            timeLabel: `${slot.start_time}–${slot.end_time}`,
            subject: slot.subject,
            title: slot.focus_topic || subjectName(slot.subject),
            subtitle: t(
              lang,
              `आज का टाइमटेबल सत्र · ${formatDuration(slot.duration_minutes, lang)}`,
              `Today's Timetable Session · ${formatDuration(slot.duration_minutes, lang)}`
            ),
          });
        }
      }

      for (const task of planner.tasks) {
        if (task.status === 'completed') continue;
        if (task.due_date < todayKey) {
          items.push({
            key: `overdue_${task.id}`,
            kind: 'overdue',
            timeLabel: task.due_date,
            subject: task.subject,
            title: task.title,
            subtitle: t(lang, 'अवधि समाप्त (लंबित कार्य)', 'Overdue Pending Task'),
          });
        } else if (task.due_date === todayKey) {
          items.push({
            key: `today_${task.id}`,
            kind: 'due_today',
            timeLabel: task.reminder_time || planner.config.reminder_time || t(lang, 'आज', 'Today'),
            subject: task.subject,
            title: task.title,
            subtitle: taskTypeMeta(task.task_type).label,
          });
        }
      }
    }

    return items;
  }, [planner, todayDayCode, todayKey, subjectName, taskTypeMeta, lang]);

  // Fire optional Web Browser Notification when a scheduled reminder time arrives
  useEffect(() => {
    if (
      browserNotifPermission !== 'granted' ||
      !planner?.config.reminders_enabled ||
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      return;
    }
    const d = new Date(nowMs);
    const currentHHMM = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

    for (const slot of planner.timetable) {
      if (
        slot.reminder_enabled &&
        (slot.day_of_week === 'daily' || slot.day_of_week === todayDayCode) &&
        slot.start_time === currentHHMM
      ) {
        const key = `notif_slot_${slot.id}_${todayKey}_${currentHHMM}`;
        if (!notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          try {
            new window.Notification(
              t(lang, 'स्टडी टाइमटेबल रिमाइंडर', 'Study Timetable Reminder'),
              {
                body: `${subjectName(slot.subject)} (${slot.start_time}–${slot.end_time})${
                  slot.focus_topic ? ` — ${slot.focus_topic}` : ''
                }`,
              }
            );
          } catch {
            // Safe ignore in restricted iframe contexts
          }
        }
      }
    }

    for (const task of planner.tasks) {
      if (
        task.status === 'pending' &&
        task.due_date === todayKey &&
        task.reminder_time === currentHHMM
      ) {
        const key = `notif_task_${task.id}_${todayKey}_${currentHHMM}`;
        if (!notifiedKeysRef.current.has(key)) {
          notifiedKeysRef.current.add(key);
          try {
            new window.Notification(
              t(lang, 'अध्ययन कार्य रिमाइंडर', 'Study Task Reminder'),
              {
                body: `${subjectName(task.subject)}: ${task.title}`,
              }
            );
          } catch {
            // Safe ignore in restricted iframe contexts
          }
        }
      }
    }
  }, [nowMs, browserNotifPermission, planner, todayDayCode, todayKey, subjectName, lang]);

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserNotifPermission('unsupported');
      showToast(
        t(
          lang,
          'इस ब्राउज़र में सिस्टम नोटिफिकेशन समर्थित नहीं है; इन-ऐप रिमाइंडर सक्रिय हैं।',
          'Browser push alerts are unavailable here; in-app study reminders remain active.'
        )
      );
      return;
    }
    try {
      const perm = await window.Notification.requestPermission();
      setBrowserNotifPermission(perm);
      if (perm === 'granted') {
        showToast(t(lang, 'स्टडी रिमाइंडर नोटिफिकेशन चालू हो गए हैं।', 'Study reminder notifications enabled.'));
      } else {
        showToast(
          t(
            lang,
            'ब्राउज़र अलर्ट अवरुद्ध हैं; इन-ऐप रिमाइंडर पैनल सक्रिय रहेगा।',
            'Browser alerts are blocked; the in-app reminder center will keep reminding you.'
          )
        );
      }
    } catch {
      setBrowserNotifPermission('unsupported');
    }
  };

  // Helper to mirror to Firebase Firestore when authenticated via Firebase
  const mirrorToFirebase = useCallback(async (action: (uid: string) => Promise<unknown>) => {
    const fbUser = auth.currentUser;
    if (!fbUser || !isFirebaseStudentReady(fbUser)) return;
    setCloudSyncing(true);
    try {
      await action(fbUser.uid);
      const snap = await loadStudentPlannerFromFirestore(fbUser.uid).catch(() => null);
      if (snap) setCloudSnapshot(snap);
    } catch {
      // Do not break student planner UX if offline; SQLite already saved
    } finally {
      setCloudSyncing(false);
    }
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = {
        daily_target_minutes: Math.max(15, Math.min(720, Number(cfgTargetMins) || 120)),
        daily_target_tasks: Math.max(1, Math.min(20, Number(cfgTargetTasks) || 4)),
        exam_title: cfgExamTitle.trim(),
        exam_date: cfgExamDate.trim(),
        reminders_enabled: cfgRemindersEnabled,
        reminder_time: cfgReminderTime.trim(),
      };
      const updated = await apiRequest<StudyPlannerResponse>('/api/student/planner/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setPlanner(updated);
      hydrateConfigForm(updated.config);
      setEditingSettings(false);
      showToast(t(lang, 'दैनिक लक्ष्य व परीक्षा काउंटडाउन सुरक्षित किया गया।', 'Daily targets & exam countdown saved.'));
      void mirrorToFirebase((uid) => syncPlannerConfigToFirestore(uid, updated.config));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'सेटिंग्स सेव नहीं हो सकीं।', 'Could not save settings.'));
    } finally {
      setSaving(false);
    }
  };

  const resetTaskForm = (defaultType: StudyPlannerTaskType = 'daily_target') => {
    setEditingTaskId(null);
    setTaskType(defaultType);
    setTaskSubject('maths');
    setTaskChapterId('');
    setTaskTitle('');
    setTaskNotes('');
    setTaskDueDate(getTodayIsoLocal());
    setTaskReminderTime('');
    setTaskPlannedMinutes(45);
    setTaskPriority('medium');
  };

  const openNewTaskForm = (defaultType: StudyPlannerTaskType = 'daily_target') => {
    resetTaskForm(defaultType);
    setShowTaskForm(true);
  };

  const openEditTaskForm = (task: StudyPlannerTask) => {
    setEditingTaskId(task.id);
    setTaskType(task.task_type);
    setTaskSubject(task.subject);
    setTaskChapterId(task.chapter_id ? String(task.chapter_id) : '');
    setTaskTitle(task.title);
    setTaskNotes(task.notes);
    setTaskDueDate(task.due_date);
    setTaskReminderTime(task.reminder_time || '');
    setTaskPlannedMinutes(task.planned_minutes);
    setTaskPriority(task.priority);
    setShowTaskForm(true);
    setSubTab('daily');
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setErrorMsg(t(lang, 'कृपया कार्य या लक्ष्य का शीर्षक लिखें।', 'Please enter a task or target title.'));
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const selectedChapter = chaptersForTaskSubject.find((c) => String(c.id) === taskChapterId);
      const bodyPayload = {
        task_type: taskType,
        subject: taskSubject,
        chapter_id: selectedChapter ? selectedChapter.id : null,
        chapter_title: selectedChapter
          ? t(getSubjectContentLang(selectedChapter.subject_id, lang), selectedChapter.title_hi, selectedChapter.title_en || selectedChapter.title_hi)
          : '',
        title: taskTitle.trim(),
        notes: taskNotes.trim(),
        due_date: taskDueDate,
        reminder_time: taskReminderTime.trim(),
        planned_minutes: Math.max(5, Math.min(480, Number(taskPlannedMinutes) || 45)),
        priority: taskPriority,
      };

      const res = editingTaskId
        ? await apiRequest<{ task: StudyPlannerTask; planner: StudyPlannerResponse }>(
            `/api/student/planner/tasks/${editingTaskId}`,
            { method: 'PUT', body: JSON.stringify(bodyPayload) }
          )
        : await apiRequest<{ task: StudyPlannerTask; planner: StudyPlannerResponse }>(
            '/api/student/planner/tasks',
            { method: 'POST', body: JSON.stringify(bodyPayload) }
          );

      setPlanner(res.planner);
      setShowTaskForm(false);
      resetTaskForm();
      showToast(
        editingTaskId
          ? t(lang, 'कार्य अपडेट किया गया।', 'Task updated.')
          : t(lang, 'नया अध्ययन कार्य जोड़ा गया।', 'New study task added.')
      );
      void mirrorToFirebase((uid) => syncPlannerTaskToFirestore(uid, res.task));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'कार्य सेव नहीं हो सका।', 'Could not save task.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTask = async (task: StudyPlannerTask) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ task: StudyPlannerTask; planner: StudyPlannerResponse }>(
        `/api/student/planner/tasks/${task.id}/toggle`,
        { method: 'PATCH' }
      );
      setPlanner(res.planner);
      showToast(
        res.task.status === 'completed'
          ? t(lang, 'कार्य पूर्ण चिह्नित किया गया!', 'Task marked as completed!')
          : t(lang, 'कार्य पुनः लंबित सूची में जोड़ा गया।', 'Task moved back to pending.')
      );
      void mirrorToFirebase((uid) => syncPlannerTaskToFirestore(uid, res.task));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'स्थिति अपडेट नहीं हो सकी।', 'Could not update status.'));
    }
  };

  const handleDeleteTask = async (task: StudyPlannerTask) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ deleted_id: number; task_key: string; planner: StudyPlannerResponse }>(
        `/api/student/planner/tasks/${task.id}`,
        { method: 'DELETE' }
      );
      setPlanner(res.planner);
      showToast(t(lang, 'कार्य हटा दिया गया।', 'Task removed.'));
      void mirrorToFirebase((uid) => deletePlannerTaskFromFirestore(uid, res.task_key));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t(lang, 'कार्य हटाया नहीं जा सका।', 'Could not delete task.'));
    }
  };

  const handleAddTimetableSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const durationMinutes = computeMinutesBetween(slotStart, slotEnd);
      const res = await apiRequest<{ slot: StudyTimetableSlot; planner: StudyPlannerResponse }>(
        '/api/student/planner/timetable',
        {
          method: 'POST',
          body: JSON.stringify({
            day_of_week: slotDay,
            subject: slotSubject,
            start_time: slotStart,
            end_time: slotEnd,
            duration_minutes: durationMinutes,
            focus_topic: slotTopic.trim(),
            reminder_enabled: slotReminder,
          }),
        }
      );
      setPlanner(res.planner);
      setSlotTopic('');
      showToast(t(lang, 'टाइमटेबल स्लॉट जोड़ा गया।', 'Timetable slot added.'));
      void mirrorToFirebase((uid) => syncTimetableSlotToFirestore(uid, res.slot));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t(lang, 'टाइमटेबल स्लॉट सेव नहीं हो सका।', 'Could not save timetable slot.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTimetableSlot = async (slot: StudyTimetableSlot) => {
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ deleted_id: number; slot_key: string; planner: StudyPlannerResponse }>(
        `/api/student/planner/timetable/${slot.id}`,
        { method: 'DELETE' }
      );
      setPlanner(res.planner);
      showToast(t(lang, 'टाइमटेबल स्लॉट हटाया गया।', 'Timetable slot deleted.'));
      void mirrorToFirebase((uid) => deleteTimetableSlotFromFirestore(uid, res.slot_key));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : t(lang, 'स्लॉट हटाया नहीं जा सका।', 'Could not delete slot.')
      );
    }
  };

  const filteredTasks = useMemo(() => {
    const list = planner?.tasks || [];
    return list.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.task_type !== typeFilter) return false;
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      return true;
    });
  }, [planner?.tasks, statusFilter, typeFilter, subjectFilter]);

  const pendingTasks = useMemo(
    () => filteredTasks.filter((tItem) => tItem.status === 'pending'),
    [filteredTasks]
  );
  const completedTasks = useMemo(
    () => filteredTasks.filter((tItem) => tItem.status === 'completed'),
    [filteredTasks]
  );

  const filteredTimetable = useMemo(() => {
    const list = planner?.timetable || [];
    if (selectedDay === 'all') return list;
    if (selectedDay === 'daily') return list.filter((s) => s.day_of_week === 'daily');
    return list.filter((s) => s.day_of_week === selectedDay || s.day_of_week === 'daily');
  }, [planner?.timetable, selectedDay]);

  const countdown = useMemo(
    () => formatCountdown(planner?.config.exam_date || '', nowMs),
    [planner?.config.exam_date, nowMs]
  );

  const daily = planner?.dailyProgress;
  const weekly = planner?.weeklyReport;

  const maxWeeklyMinutes = useMemo(() => {
    if (!weekly) return 60;
    const peak = Math.max(...weekly.days.map((d) => d.completed_minutes), 0);
    return peak > 0 ? peak : 60;
  }, [weekly]);

  const renderTaskCard = (task: StudyPlannerTask) => {
    const isCompleted = task.status === 'completed';
    const isOverdue = !isCompleted && task.due_date < todayKey;
    const tMeta = taskTypeMeta(task.task_type);
    const pMeta = priorityMeta(task.priority);

    return (
      <div
        key={task.id}
        className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-start sm:justify-between ${
          isCompleted
            ? 'border-emerald-500/30 bg-emerald-950/15'
            : isOverdue
              ? 'border-rose-500/40 bg-rose-950/20'
              : 'border-[#1E3766] bg-[#071124] hover:border-[#D9A93E]/45'
        }`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={() => handleToggleTask(task)}
            aria-label={
              isCompleted
                ? t(lang, 'लंबित चिह्नित करें', 'Mark pending')
                : t(lang, 'पूर्ण चिह्नित करें', 'Mark completed')
            }
            className="mt-0.5 shrink-0 text-[#E8BE59] transition-transform hover:scale-105"
          >
            {isCompleted ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <Circle className="h-5 w-5 text-[#959BB0] hover:text-[#E8BE59]" />
            )}
          </button>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className={`rounded border px-2 py-0.5 font-semibold ${tMeta.badge}`}>
                {tMeta.label}
              </span>
              <span className="rounded border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 font-semibold text-[#E8BE59]">
                {subjectName(task.subject)}
              </span>
              <span className={`rounded border px-2 py-0.5 font-semibold ${pMeta.cls}`}>
                {pMeta.label}
              </span>
              {isOverdue && (
                <span className="rounded border border-rose-500/40 bg-rose-950/50 px-2 py-0.5 font-bold text-rose-300">
                  {t(lang, 'अवधि समाप्त', 'Overdue')}
                </span>
              )}
            </div>

            <p
              className={`text-sm font-bold leading-snug ${
                isCompleted ? 'text-[#959BB0] line-through' : 'text-[#F4F1E8]'
              }`}
            >
              {task.title}
            </p>

            {task.chapter_title && (
              <p className="flex items-center gap-1.5 text-xs text-sky-300">
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{task.chapter_title}</span>
              </p>
            )}

            {task.notes && (
              <p className="text-xs leading-relaxed text-[#C7C4B8]">{task.notes}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-[#959BB0]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{task.due_date}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-[#E8BE59]" />
                <span>{formatDuration(task.planned_minutes, lang)}</span>
              </span>
              {task.reminder_time && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Bell className="h-3.5 w-3.5" />
                  <span>{task.reminder_time}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-start">
          {task.chapter_id && onSelectSubject && (
            <button
              type="button"
              onClick={() => onSelectSubject(task.subject, task.chapter_id ?? 'all', 'notes')}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-950/35 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>{t(lang, 'अध्याय पढ़ें', 'Open')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openEditTaskForm(task)}
            aria-label={t(lang, 'संपादित करें', 'Edit task')}
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-white"
          >
            <Edit3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleDeleteTask(task)}
            aria-label={t(lang, 'हटाएँ', 'Delete task')}
            className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  if (loading && !planner) {
    return (
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-sm text-[#959BB0]">
        {t(lang, 'आपका निजी स्मार्ट स्टडी प्लानर लोड हो रहा है...', 'Loading your private Smart Study Planner...')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner with Private Firebase Sync Status */}
      <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9A93E]/40 bg-[#071124] px-2.5 py-1 text-[11px] font-bold text-[#E8BE59]">
                <CalendarCheck className="h-3.5 w-3.5" />
                <span>{t(lang, 'स्मार्ट स्टडी प्लानर · कक्षा 10', 'Smart Study Planner · Class 10')}</span>
              </span>
              {isFirebaseStudentReady(auth.currentUser) && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <CloudCheck className="h-3.5 w-3.5" />
                  <span>
                    {cloudSyncing
                      ? t(lang, 'Firebase सिंक हो रहा है...', 'Syncing to Firebase...')
                      : t(
                          lang,
                          `Firebase सुरक्षित (निजी)${
                            cloudSnapshot
                              ? ` · ${cloudSnapshot.tasksCount} कार्य`
                              : ''
                          }`,
                          `Saved in Firebase (Private)${
                            cloudSnapshot
                              ? ` · ${cloudSnapshot.tasksCount} tasks`
                              : ''
                          }`
                        )}
                  </span>
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-[#F4F1E8] sm:text-2xl">
              {t(
                lang,
                `${user.name} का निजी दैनिक स्टडी प्लानर`,
                `${user.name}'s Private Study Planner`
              )}
            </h2>
            <p className="text-xs text-[#959BB0]">
              {t(
                lang,
                'अपना टाइमटेबल बनाएँ, दैनिक लक्ष्य, गृहकार्य, अध्याय रिमाइंडर, रिवीजन और बोर्ड परीक्षा काउंटडाउन ट्रैक करें।',
                'Create your timetable, track daily targets, homework, chapter completion reminders, revision schedules, and exam countdown.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openNewTaskForm('daily_target')}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
            >
              <Plus className="h-4 w-4" />
              <span>{t(lang, 'नया कार्य / लक्ष्य जोड़ें', 'Add Task / Target')}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingSettings((prev) => !prev)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8] hover:border-[#D9A93E]/60"
            >
              <Settings className="h-4 w-4 text-[#E8BE59]" />
              <span>{t(lang, 'लक्ष्य व परीक्षा तिथि', 'Targets & Exam Date')}</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation Bar */}
        <div className="mt-5 flex items-center gap-2 overflow-x-auto border-t border-[#1E3766] pt-4">
          {[
            {
              id: 'daily' as PlannerSubTab,
              label: t(lang, 'दैनिक प्लानर व कार्य', 'Daily Planner & Tasks'),
              icon: ListChecks,
            },
            {
              id: 'timetable' as PlannerSubTab,
              label: t(lang, 'मेरा टाइमटेबल', 'Study Timetable'),
              icon: Clock,
            },
            {
              id: 'trackers' as PlannerSubTab,
              label: t(lang, 'गृहकार्य, अध्याय व रिवीजन', 'Homework, Chapters & Revision'),
              icon: NotebookPen,
            },
            {
              id: 'weekly' as PlannerSubTab,
              label: t(lang, 'साप्ताहिक रिपोर्ट', 'Weekly Study Report'),
              icon: BarChart3,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:border-[#D9A93E]/50 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Status Toast & Error Alert */}
      {statusToast && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            {statusToast}
          </span>
          <button type="button" onClick={() => setStatusToast(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-2.5 text-xs font-semibold text-rose-200">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            {errorMsg}
          </span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Collapsible Daily Targets, Exam Countdown & Reminder Settings Panel */}
      {editingSettings && (
        <form
          onSubmit={handleSaveConfig}
          className="space-y-4 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-4 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#F4F1E8]">
              {t(lang, 'दैनिक लक्ष्य, परीक्षा काउंटडाउन व रिमाइंडर सेटिंग्स', 'Daily Targets, Exam Countdown & Reminder Settings')}
            </h3>
            <button
              type="button"
              onClick={() => setEditingSettings(false)}
              className="rounded-lg border border-[#1E3766] bg-[#071124] p-1.5 text-[#959BB0] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'आगामी परीक्षा का नाम', 'Upcoming Exam Title')}
              </span>
              <input
                type="text"
                maxLength={120}
                placeholder={t(lang, 'जैसे: UP Board कक्षा 10 बोर्ड परीक्षा', 'e.g. UP Board Class 10 Board Exam')}
                value={cfgExamTitle}
                onChange={(e) => setCfgExamTitle(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'परीक्षा तिथि (Countdown के लिए)', 'Exam Date (For Countdown)')}
              </span>
              <input
                type="date"
                value={cfgExamDate}
                onChange={(e) => setCfgExamDate(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'दैनिक अध्ययन लक्ष्य (मिनट)', 'Daily Study Target (Minutes)')}
              </span>
              <input
                type="number"
                min={15}
                max={720}
                step={15}
                value={cfgTargetMins}
                onChange={(e) => setCfgTargetMins(Number(e.target.value))}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'दैनिक कार्य लक्ष्य (संख्या)', 'Daily Task Target (Count)')}
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={cfgTargetTasks}
                onChange={(e) => setCfgTargetTasks(Number(e.target.value))}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'दैनिक स्टडी रिमाइंडर समय', 'Daily Study Reminder Time')}
              </span>
              <input
                type="time"
                value={cfgReminderTime}
                onChange={(e) => setCfgReminderTime(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <div className="flex items-end">
              <label className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-2 text-xs font-semibold text-[#F4F1E8]">
                <span className="inline-flex items-center gap-2">
                  {cfgRemindersEnabled ? (
                    <Bell className="h-4 w-4 text-[#E8BE59]" />
                  ) : (
                    <BellOff className="h-4 w-4 text-[#959BB0]" />
                  )}
                  <span>{t(lang, 'स्टडी रिमाइंडर चालू रखें', 'Enable Study Reminders')}</span>
                </span>
                <input
                  type="checkbox"
                  checked={cfgRemindersEnabled}
                  onChange={(e) => setCfgRemindersEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#D9A93E]"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingSettings(false)}
              className="rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8]"
            >
              {t(lang, 'रद्द करें', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? t(lang, 'सेव हो रहा है...', 'Saving...') : t(lang, 'सेटिंग्स सेव करें', 'Save Settings')}</span>
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Task Modal-Style Inline Card */}
      {showTaskForm && (
        <form
          onSubmit={handleSaveTask}
          className="space-y-4 rounded-2xl border border-[#D9A93E]/55 bg-[#0B1830] p-4 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#F4F1E8]">
              {editingTaskId
                ? t(lang, 'अध्ययन कार्य संपादित करें', 'Edit Study Task')
                : t(lang, 'नया अध्ययन लक्ष्य / कार्य जोड़ें', 'Add New Study Target / Task')}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowTaskForm(false);
                resetTaskForm();
              }}
              className="rounded-lg border border-[#1E3766] bg-[#071124] p-1.5 text-[#959BB0] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">{t(lang, 'कार्य का प्रकार', 'Task Category')}</span>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as StudyPlannerTaskType)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                <option value="daily_target">{t(lang, 'दैनिक अध्ययन लक्ष्य (Daily Target)', 'Daily Study Target')}</option>
                <option value="chapter_reminder">{t(lang, 'अध्याय पूर्णता रिमाइंडर (Chapter Reminder)', 'Chapter Completion Reminder')}</option>
                <option value="homework">{t(lang, 'गृहकार्य ट्रैकिंग (Homework)', 'Homework Tracking')}</option>
                <option value="revision">{t(lang, 'रिवीजन शेड्यूल (Revision Schedule)', 'Revision Schedule')}</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">{t(lang, 'विषय (सभी 6 विषय)', 'Subject (All 6 Subjects)')}</span>
              <select
                value={taskSubject}
                onChange={(e) => {
                  setTaskSubject(e.target.value as SubjectId);
                  setTaskChapterId('');
                }}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                {sixSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(lang, s.name_hi, s.name_en)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'अध्याय चुनें (वैकल्पिक)', 'Link Chapter (Optional)')}
              </span>
              <select
                value={taskChapterId}
                onChange={(e) => {
                  setTaskChapterId(e.target.value);
                  const found = chaptersForTaskSubject.find((c) => String(c.id) === e.target.value);
                  if (found && !taskTitle.trim()) {
                    setTaskTitle(
                      t(
                        lang,
                        `अध्याय ${found.chapter_number}: ${found.title_hi}`,
                        `Chapter ${found.chapter_number}: ${found.title_en || found.title_hi}`
                      )
                    );
                  }
                }}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                <option value="">{t(lang, '-- कोई अध्याय नहीं --', '-- No specific chapter --')}</option>
                {chaptersForTaskSubject.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.chapter_number}. {t(getSubjectContentLang(ch.subject_id, lang), ch.title_hi, ch.title_en || ch.title_hi)}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs sm:col-span-2">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'लक्ष्य / कार्य का शीर्षक *', 'Task / Target Title *')}
              </span>
              <input
                type="text"
                required
                maxLength={200}
                placeholder={t(
                  lang,
                  'जैसे: द्विघात समीकरण प्रश्नावली 4.1 हल करना / प्रकाश परावर्तन रिवीजन',
                  'e.g. Solve Quadratic Equations Exercise 4.1 / Revise Light Reflection'
                )}
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">{t(lang, 'प्राथमिकता', 'Priority')}</span>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as StudyPlannerPriority)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                <option value="high">{t(lang, 'उच्च (High)', 'High Priority')}</option>
                <option value="medium">{t(lang, 'मध्यम (Medium)', 'Medium Priority')}</option>
                <option value="low">{t(lang, 'सामान्य (Low)', 'Low Priority')}</option>
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">{t(lang, 'नियत तिथि (Due Date)', 'Due Date')}</span>
              <input
                type="date"
                required
                value={taskDueDate}
                onChange={(e) => setTaskDueDate(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'रिमाइंडर समय (वैकल्पिक)', 'Reminder Time (Optional)')}
              </span>
              <input
                type="time"
                value={taskReminderTime}
                onChange={(e) => setTaskReminderTime(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'अनुमानित समय (मिनट)', 'Planned Study Time (Mins)')}
              </span>
              <input
                type="number"
                min={5}
                max={480}
                step={5}
                value={taskPlannedMinutes}
                onChange={(e) => setTaskPlannedMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>

            <label className="space-y-1.5 text-xs sm:col-span-2 lg:col-span-3">
              <span className="font-semibold text-[#C7C4B8]">
                {t(lang, 'विवरण / नोट्स (वैकल्पिक)', 'Details / Notes (Optional)')}
              </span>
              <textarea
                rows={2}
                maxLength={1000}
                placeholder={t(
                  lang,
                  'महत्वपूर्ण सूत्र, पृष्ठ संख्या या याद रखने योग्य बिंदु लिखें...',
                  'Add formulas, page numbers, or key revision points...'
                )}
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowTaskForm(false);
                resetTaskForm();
              }}
              className="rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8]"
            >
              {t(lang, 'रद्द करें', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#D9A93E] px-5 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? t(lang, 'सेव हो रहा है...', 'Saving...')
                  : editingTaskId
                    ? t(lang, 'बदलाव सेव करें', 'Save Changes')
                    : t(lang, 'कार्य जोड़ें', 'Add Task')}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* =================================================================
          SUB-TAB 1: DAILY STUDY PLANNER, EXAM COUNTDOWN & TASK LISTS
          ================================================================= */}
      {subTab === 'daily' && planner && daily && (
        <div className="space-y-6">
          {/* Top 2 Hero Cards: Exam Countdown + Daily Progress Tracking */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Upcoming Exam Countdown Card */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#D9A93E]/45 bg-gradient-to-br from-[#0E1E3B] via-[#0B1830] to-[#081429] p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <Flame className="h-4 w-4" />
                    <span>{t(lang, 'आगामी परीक्षा काउंटडाउन', 'Upcoming Exam Countdown')}</span>
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[#F4F1E8]">
                    {planner.config.exam_title ||
                      t(lang, 'अपनी बोर्ड / प्री-बोर्ड परीक्षा तिथि सेट करें', 'Set Your Board / Pre-Board Exam Date')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingSettings(true)}
                  className="shrink-0 rounded-lg border border-[#D9A93E]/45 bg-[#071124] px-2.5 py-1 text-[11px] font-bold text-[#F6DC8C] hover:bg-[#14284C]"
                >
                  {planner.config.exam_date ? t(lang, 'बदलें', 'Edit') : t(lang, 'तिथि सेट करें', 'Set Date')}
                </button>
              </div>

              {countdown ? (
                countdown.isPast ? (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/30 p-3.5 text-xs text-emerald-200">
                    {t(
                      lang,
                      `चयनित परीक्षा तिथि (${planner.config.exam_date}) पूरी हो चुकी है। नई परीक्षा तिथि सेट करें।`,
                      `Selected exam date (${planner.config.exam_date}) has arrived. Update for your next exam.`
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-center">
                        <p className="font-mono-tabular text-2xl font-bold text-[#E8BE59] sm:text-3xl">
                          {countdown.days}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#959BB0]">{t(lang, 'दिन शेष', 'Days Left')}</p>
                      </div>
                      <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-center">
                        <p className="font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                          {countdown.hours}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#959BB0]">{t(lang, 'घंटे', 'Hours')}</p>
                      </div>
                      <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-center">
                        <p className="font-mono-tabular text-2xl font-bold text-[#F4F1E8] sm:text-3xl">
                          {countdown.minutes}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#959BB0]">{t(lang, 'मिनट', 'Minutes')}</p>
                      </div>
                    </div>
                    <p className="font-mono-tabular text-[11px] text-[#959BB0]">
                      {t(lang, 'लक्ष्य परीक्षा तिथि:', 'Target Exam Date:')}{' '}
                      <span className="font-semibold text-[#F6DC8C]">{planner.config.exam_date}</span>
                    </p>
                  </div>
                )
              ) : (
                <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124]/80 p-4 text-xs leading-relaxed text-[#959BB0]">
                  {t(
                    lang,
                    'अभी कोई परीक्षा तिथि सेट नहीं की गई है। ऊपर "तिथि सेट करें" पर क्लिक करके अपनी UP Board कक्षा 10 या स्कूल परीक्षा की तारीख जोड़ें।',
                    'No exam date set yet. Click "Set Date" above to enter your UP Board Class 10 or school exam date for a live countdown.'
                  )}
                </div>
              )}
            </div>

            {/* Daily Progress Tracking Card (100% Real, 0% When Empty) */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                    <Target className="h-4 w-4" />
                    <span>{t(lang, 'आज की दैनिक प्रगति (Daily Progress)', "Today's Daily Progress")}</span>
                  </p>
                  <h3 className="mt-1 font-mono-tabular text-base font-bold text-[#F4F1E8]">
                    {daily.today}
                  </h3>
                </div>
                <span className="font-mono-tabular text-2xl font-bold text-[#E8BE59] sm:text-3xl">
                  {daily.daily_percent}%
                </span>
              </div>

              <div className="space-y-3">
                <div className="h-3 w-full overflow-hidden rounded-full bg-[#071124]">
                  <div
                    className="h-full rounded-full bg-[#D9A93E] transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, daily.daily_percent))}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, 'आज पूर्ण कार्य', 'Done Today')}</p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-emerald-300">
                      {daily.completed_tasks_today} / {daily.target_tasks}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, 'आज का समय', 'Study Time')}</p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-[#E8BE59]">
                      {daily.completed_minutes_today} / {daily.target_minutes}m
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, 'कुल लंबित', 'Pending')}</p>
                    <p className="mt-0.5 font-mono-tabular text-sm font-bold text-amber-300">
                      {daily.pending_total}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-2.5">
                    <p className="text-[10px] text-[#959BB0]">{t(lang, 'अवधि समाप्त', 'Overdue')}</p>
                    <p
                      className={`mt-0.5 font-mono-tabular text-sm font-bold ${
                        daily.overdue_count > 0 ? 'text-rose-400' : 'text-[#959BB0]'
                      }`}
                    >
                      {daily.overdue_count}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Study Reminder Notification Center */}
          <section className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8BE59]">
                  <Bell className="h-4 w-4" />
                  <span>{t(lang, 'स्टडी रिमाइंडर एवं नोटिफिकेशन', 'Study Reminders & Notifications')}</span>
                </p>
                <p className="mt-0.5 text-xs text-[#959BB0]">
                  {planner.config.reminders_enabled
                    ? t(
                        lang,
                        `आज के ${activeReminders.length} सक्रिय रिमाइंडर (दैनिक रिमाइंडर समय: ${planner.config.reminder_time || '18:00'})`,
                        `${activeReminders.length} active reminder(s) for today (Daily reminder time: ${planner.config.reminder_time || '18:00'})`
                      )
                    : t(lang, 'स्टडी रिमाइंडर बंद हैं। सेटिंग्स से चालू करें।', 'Study reminders are paused. Enable them in settings.')}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRequestBrowserNotifications}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                  browserNotifPermission === 'granted'
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
                    : 'border-[#D9A93E]/50 bg-[#071124] text-[#F6DC8C] hover:bg-[#14284C]'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>
                  {browserNotifPermission === 'granted'
                    ? t(lang, 'ब्राउज़र अलर्ट सक्रिय', 'Browser Alerts Active')
                    : t(lang, 'ब्राउज़र अलर्ट चालू करें', 'Enable Browser Alerts')}
                </span>
              </button>
            </div>

            {activeReminders.length === 0 ? (
              <p className="mt-3 rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-xs text-[#959BB0]">
                {t(
                  lang,
                  'आज के लिए कोई लंबित रिमाइंडर नहीं है। टाइमटेबल स्लॉट या कार्य जोड़ने पर यहाँ अलर्ट दिखेंगे।',
                  'No pending reminders right now. Add timetable slots or tasks with due dates to see study alerts here.'
                )}
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {activeReminders.slice(0, 6).map((rem) => (
                  <div
                    key={rem.key}
                    className={`rounded-xl border p-3 ${
                      rem.kind === 'overdue'
                        ? 'border-rose-500/40 bg-rose-950/20'
                        : rem.kind === 'timetable'
                          ? 'border-sky-500/35 bg-sky-950/20'
                          : 'border-[#D9A93E]/40 bg-[#071124]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-bold text-[#E8BE59]">{subjectName(rem.subject)}</span>
                      <span className="font-mono-tabular font-semibold text-[#C7C4B8]">
                        {rem.timeLabel}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-bold text-[#F4F1E8]">{rem.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#959BB0]">{rem.subtitle}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Task Filter Strip + Completed / Pending Task Lists */}
          <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-base font-bold text-[#F4F1E8]">
                  {t(lang, 'लंबित व पूर्ण अध्ययन कार्य सूची', 'Pending & Completed Task Lists')}
                </h3>
                <p className="text-xs text-[#959BB0]">
                  {t(
                    lang,
                    `लंबित: ${pendingTasks.length} · पूर्ण: ${completedTasks.length}`,
                    `Pending: ${pendingTasks.length} · Completed: ${completedTasks.length}`
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'pending', 'completed'] as TaskStatusFilter[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold ${
                      statusFilter === st
                        ? 'bg-[#D9A93E] text-[#071124]'
                        : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                    }`}
                  >
                    {st === 'all'
                      ? t(lang, 'सभी', 'All')
                      : st === 'pending'
                        ? t(lang, 'लंबित', 'Pending')
                        : t(lang, 'पूर्ण', 'Completed')}
                  </button>
                ))}

                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as StudyPlannerTaskType | 'all')}
                  aria-label={t(lang, 'प्रकार फ़िल्टर', 'Filter by type')}
                  className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs text-[#F4F1E8] outline-none"
                >
                  <option value="all">{t(lang, 'सभी प्रकार', 'All Categories')}</option>
                  <option value="daily_target">{t(lang, 'दैनिक लक्ष्य', 'Daily Target')}</option>
                  <option value="chapter_reminder">{t(lang, 'अध्याय रिमाइंडर', 'Chapter Reminder')}</option>
                  <option value="homework">{t(lang, 'गृहकार्य', 'Homework')}</option>
                  <option value="revision">{t(lang, 'रिवीजन', 'Revision')}</option>
                </select>

                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value as SubjectId | 'all')}
                  aria-label={t(lang, 'विषय फ़िल्टर', 'Filter by subject')}
                  className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 py-1 text-xs text-[#F4F1E8] outline-none"
                >
                  <option value="all">{t(lang, 'सभी 6 विषय', 'All 6 Subjects')}</option>
                  {sixSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(lang, s.name_hi, s.name_en)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-7 text-center">
                <p className="text-sm font-bold text-[#F4F1E8]">
                  {t(lang, 'अभी कोई अध्ययन कार्य नहीं जोड़ा गया है', 'No Study Tasks Added Yet')}
                </p>
                <p className="mt-1 text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'अपना पहला दैनिक लक्ष्य, गृहकार्य, अध्याय रिमाइंडर या रिवीजन कार्य जोड़ें।',
                    'Add your first daily target, homework, chapter completion reminder, or revision task.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => openNewTaskForm('daily_target')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59]"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t(lang, 'पहला कार्य जोड़ें', 'Add First Task')}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {(statusFilter === 'all' || statusFilter === 'pending') && pendingTasks.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-amber-300">
                      {t(lang, `लंबित कार्य (${pendingTasks.length})`, `Pending Tasks (${pendingTasks.length})`)}
                    </h4>
                    <div className="space-y-2.5">{pendingTasks.map(renderTaskCard)}</div>
                  </div>
                )}

                {(statusFilter === 'all' || statusFilter === 'completed') && completedTasks.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                      {t(lang, `पूर्ण कार्य (${completedTasks.length})`, `Completed Tasks (${completedTasks.length})`)}
                    </h4>
                    <div className="space-y-2.5">{completedTasks.map(renderTaskCard)}</div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================
          SUB-TAB 2: CUSTOM STUDY TIMETABLE CREATOR
          ================================================================= */}
      {subTab === 'timetable' && planner && (
        <div className="space-y-6">
          {/* Create Timetable Slot Form */}
          <form
            onSubmit={handleAddTimetableSlot}
            className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6"
          >
            <div>
              <h3 className="text-base font-bold text-[#F4F1E8]">
                {t(lang, 'अपना व्यक्तिगत स्टडी टाइमटेबल बनाएँ', 'Build Your Personal Study Timetable')}
              </h3>
              <p className="text-xs text-[#959BB0]">
                {t(
                  lang,
                  'कक्षा 10 के सभी 6 विषयों के लिए प्रतिदिन या दिनवार समय स्लॉट जोड़ें।',
                  'Add daily or weekday study slots across all 6 UP Board Class 10 subjects.'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold text-[#C7C4B8]">{t(lang, 'दिन चुनें', 'Day of Week')}</span>
                <select
                  value={slotDay}
                  onChange={(e) => setSlotDay(e.target.value as StudyPlannerDay)}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
                >
                  {PLANNER_DAYS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {t(lang, d.hi, d.en)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-semibold text-[#C7C4B8]">{t(lang, 'विषय', 'Subject')}</span>
                <select
                  value={slotSubject}
                  onChange={(e) => setSlotSubject(e.target.value as SubjectId)}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
                >
                  {sixSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t(lang, s.name_hi, s.name_en)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-[#C7C4B8]">{t(lang, 'प्रारंभ समय', 'Start')}</span>
                  <input
                    type="time"
                    required
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-2.5 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
                  />
                </label>
                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-[#C7C4B8]">{t(lang, 'समाप्ति समय', 'End')}</span>
                  <input
                    type="time"
                    required
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-2.5 py-2.5 font-mono-tabular text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
                  />
                </label>
              </div>

              <label className="space-y-1.5 text-xs sm:col-span-2">
                <span className="font-semibold text-[#C7C4B8]">
                  {t(lang, 'अध्ययन विषय / फोकस टॉपिक', 'Focus Topic / Activity')}
                </span>
                <input
                  type="text"
                  maxLength={200}
                  placeholder={t(
                    lang,
                    'जैसे: गणित प्रमेय अभ्यास, विज्ञान सूत्र याद करना, हिंदी निबंध लेखन',
                    'e.g. Maths theorem practice, Science formulas, Hindi essay writing'
                  )}
                  value={slotTopic}
                  onChange={(e) => setSlotTopic(e.target.value)}
                  className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2.5 text-xs text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="flex min-h-[42px] flex-1 cursor-pointer items-center justify-between rounded-xl border border-[#1E3766] bg-[#071124] px-3 py-2 text-xs font-semibold text-[#F4F1E8]">
                  <span>{t(lang, 'रिमाइंडर', 'Reminder')}</span>
                  <input
                    type="checkbox"
                    checked={slotReminder}
                    onChange={(e) => setSlotReminder(e.target.checked)}
                    className="h-4 w-4 accent-[#D9A93E]"
                  />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t(lang, 'जोड़ें', 'Add')}</span>
                </button>
              </div>
            </div>
            <p className="font-mono-tabular text-[11px] text-[#959BB0]">
              {t(lang, 'अनुमानित सत्र अवधि:', 'Calculated session duration:')}{' '}
              <span className="font-semibold text-[#E8BE59]">
                {formatDuration(computeMinutesBetween(slotStart, slotEnd), lang)}
              </span>
            </p>
          </form>

          {/* Day Filter + Timetable Schedule Cards */}
          <section className="space-y-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedDay('all')}
                className={`min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold ${
                  selectedDay === 'all'
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                }`}
              >
                {t(lang, 'सभी दिन', 'All Days')}
              </button>
              {PLANNER_DAYS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDay(d.id)}
                  className={`min-h-[34px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold ${
                    selectedDay === d.id
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : d.id === todayDayCode
                        ? 'border border-[#D9A93E]/55 bg-[#0E1E3B] text-[#F6DC8C]'
                        : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8]'
                  }`}
                >
                  {t(lang, d.shortHi, d.shortEn)}
                  {d.id === todayDayCode ? (lang === 'hi' ? ' (आज)' : ' (Today)') : ''}
                </button>
              ))}
            </div>

            {filteredTimetable.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-7 text-center text-xs text-[#959BB0]">
                {t(
                  lang,
                  'इस दिन के लिए अभी कोई टाइमटेबल स्लॉट नहीं है। ऊपर फॉर्म से अपना अध्ययन समय जोड़ें।',
                  'No study timetable slots scheduled for this day yet. Add a slot above.'
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredTimetable.map((slot) => {
                  const dayMeta = PLANNER_DAYS.find((d) => d.id === slot.day_of_week);
                  return (
                    <div
                      key={slot.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded border border-[#D9A93E]/40 bg-[#0B1830] px-2 py-0.5 font-mono-tabular font-bold text-[#E8BE59]">
                            {slot.start_time} – {slot.end_time}
                          </span>
                          <span className="rounded border border-[#1E3766] bg-[#0B1830] px-2 py-0.5 font-semibold text-[#C7C4B8]">
                            {dayMeta ? t(lang, dayMeta.hi, dayMeta.en) : slot.day_of_week}
                          </span>
                          <span className="rounded border border-sky-500/35 bg-sky-950/40 px-2 py-0.5 font-semibold text-sky-300">
                            {formatDuration(slot.duration_minutes, lang)}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-[#F4F1E8]">
                          {subjectName(slot.subject)}
                        </h4>
                        {slot.focus_topic && (
                          <p className="text-xs text-[#C7C4B8]">{slot.focus_topic}</p>
                        )}
                        <p className="inline-flex items-center gap-1 text-[11px] text-[#959BB0]">
                          {slot.reminder_enabled ? (
                            <>
                              <Bell className="h-3 w-3 text-emerald-400" />
                              <span>{t(lang, 'रिमाइंडर चालू', 'Reminder On')}</span>
                            </>
                          ) : (
                            <>
                              <BellOff className="h-3 w-3 text-[#959BB0]" />
                              <span>{t(lang, 'रिमाइंडर बंद', 'Reminder Off')}</span>
                            </>
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteTimetableSlot(slot)}
                        aria-label={t(lang, 'स्लॉट हटाएँ', 'Delete slot')}
                        className="inline-flex min-h-[34px] min-w-[34px] shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:border-rose-400/50 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================
          SUB-TAB 3: HOMEWORK TRACKING, CHAPTER REMINDERS & REVISION SCHEDULES
          ================================================================= */}
      {subTab === 'trackers' && planner && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {(
            [
              {
                type: 'homework' as StudyPlannerTaskType,
                title: t(lang, 'गृहकार्य ट्रैकर (Homework)', 'Homework Tracker'),
                subtitle: t(
                  lang,
                  'स्कूल व कोचिंग का रोज़ाना गृहकार्य ट्रैक करें',
                  'Track daily school and coaching homework'
                ),
                icon: NotebookPen,
                accent: 'text-amber-300',
              },
              {
                type: 'chapter_reminder' as StudyPlannerTaskType,
                title: t(lang, 'अध्याय पूर्णता रिमाइंडर', 'Chapter Completion Reminders'),
                subtitle: t(
                  lang,
                  'प्रत्येक विषय के अध्याय समय पर पूरा करने की याद दिलाएँ',
                  'Set due dates to finish syllabus chapters on time'
                ),
                icon: BookOpen,
                accent: 'text-sky-300',
              },
              {
                type: 'revision' as StudyPlannerTaskType,
                title: t(lang, 'रिवीजन शेड्यूल (Revision)', 'Revision Schedules'),
                subtitle: t(
                  lang,
                  'पढ़े हुए अध्यायों, सूत्रों व PYQ का नियमित दोहराव करें',
                  'Schedule regular revision of chapters, formulas & PYQs'
                ),
                icon: Repeat,
                accent: 'text-emerald-300',
              },
            ] as const
          ).map((col) => {
            const Icon = col.icon;
            const colTasks = planner.tasks.filter((item) => item.task_type === col.type);
            const colPending = colTasks.filter((item) => item.status === 'pending').length;
            const colDone = colTasks.filter((item) => item.status === 'completed').length;
            return (
              <section
                key={col.type}
                className="flex flex-col gap-4 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className={`inline-flex items-center gap-1.5 text-xs font-bold ${col.accent}`}>
                      <Icon className="h-4 w-4" />
                      <span>{col.title}</span>
                    </p>
                    <p className="mt-1 text-[11px] text-[#959BB0]">{col.subtitle}</p>
                    <p className="mt-1.5 font-mono-tabular text-[11px] text-[#C7C4B8]">
                      {t(lang, `लंबित: ${colPending} · पूर्ण: ${colDone}`, `Pending: ${colPending} · Done: ${colDone}`)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewTaskForm(col.type)}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-[#D9A93E] px-2.5 py-1 text-[11px] font-bold text-[#071124] hover:bg-[#E8BE59]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t(lang, 'जोड़ें', 'Add')}</span>
                  </button>
                </div>

                {colTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#1E3766] bg-[#071124] p-5 text-center text-xs text-[#959BB0]">
                    {t(lang, 'अभी 0 आइटम जुड़े हैं।', '0 items added yet.')}
                  </div>
                ) : (
                  <div className="space-y-2.5">{colTasks.map(renderTaskCard)}</div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* =================================================================
          SUB-TAB 4: WEEKLY STUDY REPORTS (100% REAL ACTIVITY)
          ================================================================= */}
      {subTab === 'weekly' && planner && weekly && (
        <div className="space-y-6">
          {/* 4 Weekly KPI Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, '7 दिनों में पूर्ण कार्य', 'Tasks Completed (7d)')}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-300">
                {weekly.total_completed_tasks_7d}
              </p>
            </div>
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'साप्ताहिक अध्ययन समय', 'Weekly Study Time')}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#E8BE59]">
                {formatDuration(weekly.total_completed_minutes_7d, lang)}
              </p>
            </div>
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'सक्रिय अध्ययन दिन', 'Active Study Days')}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#F4F1E8]">
                {weekly.active_days_7d} / 7
              </p>
            </div>
            <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4">
              <p className="text-xs text-[#959BB0]">{t(lang, 'साप्ताहिक पूर्णता दर', 'Completion Rate')}</p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-sky-300">
                {weekly.completion_rate_percent}%
              </p>
            </div>
          </div>

          {/* 7-Day Study Minutes & Completed Tasks Bar Chart */}
          <section className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#F4F1E8]">
                  {t(lang, 'पिछले 7 दिनों की साप्ताहिक अध्ययन रिपोर्ट', 'Last 7 Days Weekly Study Report')}
                </h3>
                <p className="text-xs text-[#959BB0]">
                  {t(
                    lang,
                    'केवल आपके पूर्ण किए गए वास्तविक कार्यों व अध्यायों पर आधारित (कोई नकली डेटा नहीं)',
                    'Calculated strictly from your real completed tasks and chapters (zero fake progress)'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={fetchPlanner}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#071124] px-3 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{t(lang, 'रीफ़्रेश', 'Refresh')}</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-2 sm:gap-3">
              {weekly.days.map((day) => {
                const barHeightPct =
                  day.completed_minutes > 0
                    ? Math.max(12, Math.round((day.completed_minutes / maxWeeklyMinutes) * 100))
                    : 0;
                const isToday = day.date === todayKey;
                return (
                  <div key={day.date} className="flex flex-col items-center gap-2">
                    <div className="flex h-36 w-full flex-col justify-end rounded-xl border border-[#1E3766] bg-[#071124] p-1.5">
                      {barHeightPct > 0 ? (
                        <div
                          className={`w-full rounded-lg transition-all duration-500 ${
                            isToday ? 'bg-[#E8BE59]' : 'bg-[#D9A93E]/80'
                          }`}
                          style={{ height: `${barHeightPct}%` }}
                          title={`${day.date}: ${day.completed_minutes}m · ${day.completed_tasks} tasks`}
                        />
                      ) : (
                        <div className="h-1 w-full rounded bg-[#1E3766]/60" />
                      )}
                    </div>
                    <div className="text-center font-mono-tabular">
                      <p className={`text-[10px] font-bold ${isToday ? 'text-[#E8BE59]' : 'text-[#F4F1E8]'}`}>
                        {day.label}
                      </p>
                      <p className="text-[10px] text-[#959BB0]">
                        {day.completed_minutes}m · {day.completed_tasks}✓
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* All 6 Subjects Weekly Breakdown */}
          <section className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-4 sm:p-6">
            <h3 className="text-base font-bold text-[#F4F1E8]">
              {t(lang, 'विषयवार साप्ताहिक अध्ययन सारांश (सभी 6 विषय)', 'Subject-Wise Weekly Summary (All 6 Subjects)')}
            </h3>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sixSubjects.map((sub) => {
                const st = weekly.subject_breakdown.find((item) => item.subject_id === sub.id) ?? {
                  subject_id: sub.id,
                  completed_tasks: 0,
                  pending_tasks: 0,
                  completed_minutes: 0,
                  timetable_slots: 0,
                };
                return (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-[#1E3766] bg-[#071124] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#F4F1E8]">
                        {t(lang, sub.name_hi, sub.name_en)}
                      </h4>
                      <span className="font-mono-tabular text-xs font-bold text-[#E8BE59]">
                        {formatDuration(st.completed_minutes, lang)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center font-mono-tabular text-[11px]">
                      <div className="rounded-lg border border-[#1E3766] bg-[#0B1830] p-2">
                        <p className="text-[#959BB0]">{t(lang, 'पूर्ण', 'Done')}</p>
                        <p className="mt-0.5 font-bold text-emerald-300">{st.completed_tasks}</p>
                      </div>
                      <div className="rounded-lg border border-[#1E3766] bg-[#0B1830] p-2">
                        <p className="text-[#959BB0]">{t(lang, 'लंबित', 'Pending')}</p>
                        <p className="mt-0.5 font-bold text-amber-300">{st.pending_tasks}</p>
                      </div>
                      <div className="rounded-lg border border-[#1E3766] bg-[#0B1830] p-2">
                        <p className="text-[#959BB0]">{t(lang, 'स्लॉट', 'Slots')}</p>
                        <p className="mt-0.5 font-bold text-sky-300">{st.timetable_slots}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
