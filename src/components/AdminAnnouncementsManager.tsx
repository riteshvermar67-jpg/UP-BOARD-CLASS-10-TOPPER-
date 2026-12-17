import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Megaphone,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementItem,
  AnnouncementPriority,
  Language,
  SubjectId,
} from '../types.ts';
import { SUBJECTS } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  deleteAnnouncementFromFirestore,
  syncAnnouncementToFirestore,
} from '../lib/firestoreSync.ts';

interface Props {
  lang: Language;
  firebaseAdminLinked: boolean;
  onFeedback: (msg: { type: 'success' | 'error'; text: string }) => void;
  onChanged?: () => void;
}

export function AdminAnnouncementsManager({
  lang,
  firebaseAdminLinked,
  onFeedback,
  onChanged,
}: Props) {
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [listFilter, setListFilter] = useState<'all' | AnnouncementCategory>('all');

  // Create / edit form state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [titleHi, setTitleHi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [messageHi, setMessageHi] = useState('');
  const [messageEn, setMessageEn] = useState('');
  const [priority, setPriority] = useState<AnnouncementPriority>('important');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [category, setCategory] = useState<AnnouncementCategory>('announcement');
  const [actionTab, setActionTab] = useState<string>('overview');
  const [subjectId, setSubjectId] = useState<string>('');
  const [published, setPublished] = useState(true);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ announcements: AnnouncementItem[] }>('/api/admin/announcements');
      setAnnouncements(res.announcements || []);
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'सूचनाएँ लोड नहीं हो सकीं।', 'Could not load announcements.'),
      });
    } finally {
      setLoading(false);
    }
  }, [lang, onFeedback]);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  const resetForm = () => {
    setEditingId(null);
    setTitleHi('');
    setTitleEn('');
    setMessageHi('');
    setMessageEn('');
    setPriority('important');
    setAudience('all');
    setCategory('announcement');
    setActionTab('overview');
    setSubjectId('');
    setPublished(true);
  };

  const applyTemplate = (kind: AnnouncementCategory) => {
    setCategory(kind);
    if (kind === 'exam_reminder') {
      setPriority('exam_alert');
      setActionTab('planner');
      setTitleHi('UP बोर्ड परीक्षा समय-सारणी एवं रिवीज़न रिमाइंडर');
      setTitleEn('UP Board Exam Schedule & Revision Reminder');
      setMessageHi('प्रिय छात्रों, सभी 6 विषयों के पिछले 10 वर्षों के PYQ और अध्याय-वार नोट्स की पुनरावृत्ति स्टडी प्लानर के अनुसार प्रतिदिन करें।');
      setMessageEn('Dear Students, revise previous 10-year PYQs and chapter-wise notes daily according to your Study Planner.');
    } else if (kind === 'test_reminder') {
      setPriority('important');
      setActionTab('tests');
      setTitleHi('साप्ताहिक ऑनलाइन OMR टेस्ट अभ्यास रिमाइंडर');
      setTitleEn('Weekly Online OMR Test Practice Reminder');
      setMessageHi('नया ऑनलाइन मॉक टेस्ट लाइव है। अपनी गति व सटीकता जाँचने के लिए आज ही टेस्ट सबमिट करें।');
      setMessageEn('New online mock test is live. Attempt and submit today to evaluate your speed and accuracy.');
    } else if (kind === 'new_notes') {
      setPriority('info');
      setActionTab('notes');
      setTitleHi('नए अध्याय नोट्स और PDF अध्ययन सामग्री जोड़ी गई');
      setTitleEn('New Chapter Notes & PDF Study Material Added');
      setMessageHi('चयनित विषय के नवीनतम अध्याय नोट्स, परिभाषाएँ और महत्वपूर्ण प्रश्नोत्तर अब पढ़ने व डाउनलोड के लिए उपलब्ध हैं।');
      setMessageEn('Latest chapter notes, definitions, and important Q&A are now live for reading and PDF download.');
    } else if (kind === 'new_chapter') {
      setPriority('info');
      setActionTab('subject');
      setTitleHi('सिलेबस में नया अध्याय जोड़ा गया');
      setTitleEn('New Chapter Added to Syllabus');
      setMessageHi('आधिकारिक UP बोर्ड सत्र 2026-27 सिलेबस में नया अध्याय और उसका वेटेज अपडेट कर दिया गया है।');
      setMessageEn('A new syllabus chapter and marks weightage has been added under the 2026-27 syllabus.');
    } else {
      setPriority('important');
      setActionTab('overview');
    }
  };

  const startEdit = (item: AnnouncementItem) => {
    setEditingId(item.id);
    setTitleHi(item.title_hi || '');
    setTitleEn(item.title_en || '');
    setMessageHi(item.message_hi || '');
    setMessageEn(item.message_en || '');
    setPriority(item.priority || 'info');
    setAudience(item.target_audience || 'all');
    setCategory(item.category || 'announcement');
    setActionTab(item.action_tab || 'overview');
    setSubjectId(item.subject_id || '');
    setPublished(item.published === 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleHi.trim() || !messageHi.trim()) {
      onFeedback({
        type: 'error',
        text: t(lang, 'कृपया शीर्षक और संदेश दर्ज करें।', 'Please enter both title and message.'),
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title_hi: titleHi.trim(),
        title_en: titleEn.trim() || titleHi.trim(),
        message_hi: messageHi.trim(),
        message_en: messageEn.trim() || messageHi.trim(),
        priority,
        target_audience: audience,
        category,
        action_tab: actionTab || '',
        subject_id: subjectId || '',
        published,
      };

      if (editingId) {
        const res = await apiRequest<{ ok: boolean; announcement: AnnouncementItem }>(
          `/api/admin/announcements/${editingId}`,
          {
            method: 'PUT',
            body: JSON.stringify(payload),
          }
        );
        if (firebaseAdminLinked && res.announcement) {
          void syncAnnouncementToFirestore(res.announcement.id, {
            titleHi: res.announcement.title_hi,
            titleEn: res.announcement.title_en,
            messageHi: res.announcement.message_hi,
            messageEn: res.announcement.message_en,
            priority: res.announcement.priority,
            targetAudience: res.announcement.target_audience,
            category: res.announcement.category || category,
            actionTab: res.announcement.action_tab || '',
            subjectId: res.announcement.subject_id || '',
            published: res.announcement.published === 1,
            createdBy: res.announcement.created_by,
          }).catch(() => {});
        }
        onFeedback({
          type: 'success',
          text: t(lang, 'सूचना सफलतापूर्वक अपडेट की गई।', 'Announcement updated successfully.'),
        });
      } else {
        const res = await apiRequest<{ id: number; announcement: AnnouncementItem }>(
          '/api/admin/announcements',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        if (firebaseAdminLinked && res.announcement) {
          void syncAnnouncementToFirestore(res.announcement.id, {
            titleHi: res.announcement.title_hi,
            titleEn: res.announcement.title_en,
            messageHi: res.announcement.message_hi,
            messageEn: res.announcement.message_en,
            priority: res.announcement.priority,
            targetAudience: res.announcement.target_audience,
            category: res.announcement.category || category,
            actionTab: res.announcement.action_tab || '',
            subjectId: res.announcement.subject_id || '',
            published: res.announcement.published === 1,
            createdBy: res.announcement.created_by,
          }).catch(() => {});
        }
        onFeedback({
          type: 'success',
          text: published
            ? t(lang, 'नई सूचना छात्रों के Notification Bell और डैशबोर्ड पर भेज दी गई है।', 'Announcement published to Student Notification Bell & Dashboard.')
            : t(lang, 'सूचना ड्राफ्ट के रूप में सहेजी गई।', 'Announcement saved as draft.'),
        });
      }

      resetForm();
      await loadAnnouncements();
      onChanged?.();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'सूचना सहेजने में त्रुटि।', 'Failed to save announcement.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (item: AnnouncementItem) => {
    const nextPublished = item.published !== 1;
    try {
      await apiRequest(`/api/admin/announcements/${item.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published: nextPublished }),
      });
      if (firebaseAdminLinked) {
        void syncAnnouncementToFirestore(item.id, {
          titleHi: item.title_hi,
          titleEn: item.title_en,
          messageHi: item.message_hi,
          messageEn: item.message_en,
          priority: item.priority,
          targetAudience: item.target_audience,
          category: item.category || 'announcement',
          actionTab: item.action_tab || '',
          subjectId: item.subject_id || '',
          published: nextPublished,
          createdBy: item.created_by,
        }).catch(() => {});
      }
      await loadAnnouncements();
      onChanged?.();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'स्थिति बदलने में त्रुटि।', 'Failed to update publish status.'),
      });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      if (firebaseAdminLinked) {
        void deleteAnnouncementFromFirestore(id).catch(() => {});
      }
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      onFeedback({
        type: 'success',
        text: t(lang, 'सूचना हटा दी गई है।', 'Announcement deleted.'),
      });
      await loadAnnouncements();
      onChanged?.();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        text: err.message || t(lang, 'सूचना हटाने में त्रुटि।', 'Failed to delete announcement.'),
      });
    }
  };

  const priorityBadge = (p: AnnouncementPriority) => {
    switch (p) {
      case 'exam_alert':
        return {
          label: t(lang, 'बोर्ड परीक्षा अलर्ट', 'Exam Alert'),
          cls: 'border-rose-500/45 bg-rose-950/60 text-rose-200',
        };
      case 'important':
        return {
          label: t(lang, 'महत्वपूर्ण सूचना', 'Important'),
          cls: 'border-[#D9A93E]/55 bg-[#14284C] text-[#F6DC8C]',
        };
      case 'info':
      default:
        return {
          label: t(lang, 'सामान्य सूचना', 'General Info'),
          cls: 'border-sky-500/40 bg-sky-950/40 text-sky-200',
        };
    }
  };

  const categoryBadge = (c?: AnnouncementCategory) => {
    switch (c) {
      case 'new_chapter':
        return { label: t(lang, 'नया अध्याय', 'New Chapter'), Icon: BookOpen };
      case 'new_notes':
        return { label: t(lang, 'नए नोट्स / PDF', 'New Notes'), Icon: FileText };
      case 'exam_reminder':
        return { label: t(lang, 'परीक्षा रिमाइंडर', 'Exam Reminder'), Icon: CalendarClock };
      case 'test_reminder':
        return { label: t(lang, 'टेस्ट रिमाइंडर', 'Test Reminder'), Icon: ClipboardCheck };
      case 'announcement':
      default:
        return { label: t(lang, 'घोषणा', 'Announcement'), Icon: Megaphone };
    }
  };

  const audienceLabel = (a: AnnouncementAudience) => {
    switch (a) {
      case 'premium':
        return t(lang, 'केवल प्रीमियम छात्र', 'Premium Students Only');
      case 'free':
        return t(lang, 'केवल फ्री प्लान छात्र', 'Free Plan Students');
      case 'all':
      default:
        return t(lang, 'सभी छात्र', 'All Students');
    }
  };

  const publishedCount = announcements.filter((a) => a.published === 1).length;
  const visibleAnnouncements =
    listFilter === 'all'
      ? announcements
      : announcements.filter((a) => (a.category || 'announcement') === listFilter);

  return (
    <div className="space-y-6">
      {/* Compose / Edit Announcement Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-[#D9A93E]/40 bg-[#0B1830] p-4 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E3766] pb-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-[#E8BE59]" />
            <div>
              <h2 className="text-base font-bold text-[#F4F1E8]">
                {editingId
                  ? t(lang, 'सूचना संपादित करें (Edit Announcement)', 'Edit Announcement')
                  : t(lang, 'एडमिन घोषणा एवं नोटिफिकेशन पैनल', 'Admin Announcement & Notification Panel')}
              </h2>
              <p className="text-xs text-[#959BB0]">
                {t(
                  lang,
                  'यहाँ से भेजी गई सूचनाएँ छात्रों के Notification Bell, इनबॉक्स और Firestore में सुरक्षित रूप से सहेजी जाती हैं। नए अध्याय, नोट्स या ऑनलाइन टेस्ट जोड़ने पर भी स्वतः नोटिफिकेशन जाता है।',
                  'Announcements published here appear in the Student Notification Bell, inbox, and Firestore. Publishing chapters, notes, or online tests also notifies students automatically.'
                )}
              </p>
            </div>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t(lang, 'रद्द करें', 'Cancel')}</span>
            </button>
          )}
        </div>

        {/* Quick Editable Templates (Admin-Triggered Only) */}
        {!editingId && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] p-3">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E8BE59]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t(lang, 'त्वरित टेम्पलेट भरें:', 'Quick Editable Templates:')}</span>
            </span>
            {[
              { id: 'exam_reminder' as AnnouncementCategory, hi: 'परीक्षा रिमाइंडर', en: 'Exam Reminder' },
              { id: 'test_reminder' as AnnouncementCategory, hi: 'टेस्ट रिमाइंडर', en: 'Test Reminder' },
              { id: 'new_notes' as AnnouncementCategory, hi: 'नए नोट्स सूचना', en: 'New Notes Alert' },
              { id: 'new_chapter' as AnnouncementCategory, hi: 'नया अध्याय सूचना', en: 'New Chapter Alert' },
            ].map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl.id)}
                className="min-h-[30px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-2.5 text-[11px] font-semibold text-[#C7C4B8] hover:border-[#D9A93E]/60 hover:text-[#F6DC8C]"
              >
                {t(lang, tpl.hi, tpl.en)}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'शीर्षक (हिन्दी) *', 'Title (Hindi) *')}
            </span>
            <input
              type="text"
              required
              maxLength={180}
              value={titleHi}
              onChange={(e) => setTitleHi(e.target.value)}
              placeholder={t(
                lang,
                'जैसे: UP बोर्ड कक्षा 10 मॉडल पेपर व नया ऑनलाइन टेस्ट उपलब्ध',
                'e.g. UP Board Class 10 Model Paper & New Online Test Live'
              )}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'शीर्षक (English — वैकल्पिक)', 'Title (English — Optional)')}
            </span>
            <input
              type="text"
              maxLength={180}
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="Optional English headline..."
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'विस्तृत संदेश (हिन्दी) *', 'Announcement Message (Hindi) *')}
            </span>
            <textarea
              rows={3}
              required
              maxLength={2000}
              value={messageHi}
              onChange={(e) => setMessageHi(e.target.value)}
              placeholder={t(
                lang,
                'छात्रों के लिए महत्वपूर्ण निर्देश, परीक्षा तिथि या नई सामग्री की जानकारी लिखें...',
                'Write instructions, exam schedule updates, or newly added syllabus notes...'
              )}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'विस्तृत संदेश (English — वैकल्पिक)', 'Message (English — Optional)')}
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={messageEn}
              onChange={(e) => setMessageEn(e.target.value)}
              placeholder="Optional English version..."
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] p-3 text-sm text-[#F4F1E8] placeholder-[#959BB0] focus:border-[#D9A93E] focus:outline-none"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'सूचना श्रेणी (Category)', 'Category')}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="announcement">{t(lang, 'आधिकारिक घोषणा (Announcement)', 'Official Announcement')}</option>
              <option value="new_chapter">{t(lang, 'नया अध्याय (New Chapter)', 'New Chapter Alert')}</option>
              <option value="new_notes">{t(lang, 'नए नोट्स / PDF (New Notes)', 'New Notes & PDF')}</option>
              <option value="exam_reminder">{t(lang, 'बोर्ड परीक्षा रिमाइंडर (Exam)', 'Exam Reminder')}</option>
              <option value="test_reminder">{t(lang, 'ऑनलाइन टेस्ट रिमाइंडर (Test)', 'Test Reminder')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'प्राथमिकता (Priority)', 'Priority')}
            </span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="info">{t(lang, 'सामान्य सूचना (Info)', 'General Info')}</option>
              <option value="important">{t(lang, 'महत्वपूर्ण (Highlight)', 'Important (Highlighted)')}</option>
              <option value="exam_alert">{t(lang, 'अत्यावश्यक परीक्षा अलर्ट (Urgent)', 'Urgent Exam Alert')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'लक्षित छात्र (Audience)', 'Target Audience')}
            </span>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="all">{t(lang, 'सभी छात्र (All Students)', 'All Students')}</option>
              <option value="free">{t(lang, 'फ्री प्लान छात्र (Free)', 'Free Plan Students')}</option>
              <option value="premium">{t(lang, 'प्रीमियम छात्र (Premium)', 'Premium Students Only')}</option>
            </select>
          </label>

          <label className="space-y-1.5">
            <span className="text-xs font-semibold text-[#C7C4B8]">
              {t(lang, 'लिंक अनुभाग (Action Shortcut)', 'Shortcut Destination')}
            </span>
            <select
              value={actionTab}
              onChange={(e) => setActionTab(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
            >
              <option value="overview">{t(lang, 'डैशबोर्ड अवलोकन', 'Dashboard Overview')}</option>
              <option value="notes">{t(lang, 'अध्याय नोट्स अनुभाग', 'Study Notes Section')}</option>
              <option value="tests">{t(lang, 'ऑनलाइन टेस्ट सीरीज़', 'Online Test Series')}</option>
              <option value="subject">{t(lang, 'चयनित विषय खोलें', 'Open Specific Subject')}</option>
              <option value="planner">{t(lang, 'स्टडी प्लानर', 'Study Planner')}</option>
              <option value="subscription">{t(lang, '₹199 सदस्यता पृष्ठ', '₹199 Subscription Page')}</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {actionTab === 'subject' && (
            <label className="min-w-[200px] space-y-1">
              <span className="text-xs font-semibold text-[#C7C4B8]">
                {t(lang, 'संबंधित विषय चुनें', 'Select Subject')}
              </span>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value as SubjectId | '')}
                className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3 text-xs text-[#F4F1E8]"
              >
                <option value="">{t(lang, '-- विषय चुनें --', '-- Select Subject --')}</option>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {t(lang, s.name_hi, s.name_en)}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-xs font-semibold text-[#F6DC8C]">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => setPublished(e.target.checked)}
              className="h-4 w-4 accent-[#D9A93E]"
            />
            <span>{t(lang, 'तुरंत प्रकाशित करें (Publish & Notify Now)', 'Publish & Notify Immediately')}</span>
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 py-2.5 text-sm font-bold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          <span>
            {saving
              ? t(lang, 'सहेजा जा रहा है...', 'Saving...')
              : editingId
                ? t(lang, 'सूचना अपडेट करें', 'Update Announcement')
                : t(lang, 'छात्रों को सूचना भेजें', 'Publish & Send Notification')}
          </span>
        </button>
      </form>

      {/* Sent Announcements List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-[#E8BE59]">
            <Bell className="h-4 w-4" />
            <span>
              {t(
                lang,
                `सभी सूचनाएँ (${announcements.length} कुल · ${publishedCount} प्रकाशित)`,
                `All Announcements (${announcements.length} total · ${publishedCount} live)`
              )}
            </span>
          </h3>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all' as const, hi: 'सभी', en: 'All' },
              { id: 'announcement' as const, hi: 'घोषणा', en: 'General' },
              { id: 'new_chapter' as const, hi: 'नया अध्याय', en: 'Chapters' },
              { id: 'new_notes' as const, hi: 'नए नोट्स', en: 'Notes' },
              { id: 'exam_reminder' as const, hi: 'परीक्षा रिमाइंडर', en: 'Exams' },
              { id: 'test_reminder' as const, hi: 'टेस्ट रिमाइंडर', en: 'Tests' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setListFilter(f.id)}
                className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold ${
                  listFilter === f.id
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {t(lang, f.hi, f.en)}
              </button>
            ))}
          </div>
        </div>

        {loading && announcements.length === 0 ? (
          <div className="rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center text-xs text-[#959BB0]">
            {t(lang, 'सूचनाएँ लोड हो रही हैं...', 'Loading announcements...')}
          </div>
        ) : visibleAnnouncements.length === 0 ? (
          <div className="space-y-2 rounded-2xl border border-[#1E3766] bg-[#0B1830] p-8 text-center">
            <Megaphone className="mx-auto h-8 w-8 text-[#E8BE59]/70" />
            <p className="text-sm font-semibold text-[#F4F1E8]">
              {t(lang, 'इस श्रेणी में अभी कोई सूचना नहीं है।', 'No announcements in this category yet.')}
            </p>
            <p className="text-xs text-[#959BB0]">
              {t(
                lang,
                'ऊपर दिए गए फॉर्म से छात्रों को परीक्षा अपडेट, नए PDF नोट्स या टेस्ट सीरीज़ की सूचना भेजें।',
                'Use the form above to notify students about board exam updates, new PDFs, or test schedules.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleAnnouncements.map((item) => {
              const pBadge = priorityBadge(item.priority);
              const cBadge = categoryBadge(item.category);
              const CatIcon = cBadge.Icon;
              const isLive = item.published === 1;
              return (
                <article
                  key={item.id}
                  className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-start sm:justify-between ${
                    item.priority === 'exam_alert'
                      ? 'border-rose-500/45 bg-rose-950/20'
                      : item.priority === 'important'
                        ? 'border-[#D9A93E]/50 bg-[#0E1E3B]'
                        : 'border-[#1E3766] bg-[#0B1830]'
                  }`}
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold ${pBadge.cls}`}>
                        {(item.priority === 'exam_alert' || item.priority === 'important') && (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        <span>{pBadge.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#1E3766] bg-[#071124] px-2 py-0.5 text-[#E8BE59]">
                        <CatIcon className="h-3 w-3" />
                        <span>{cBadge.label}</span>
                      </span>
                      <span className="rounded-md border border-[#1E3766] bg-[#071124] px-2 py-0.5 text-[#C7C4B8]">
                        {audienceLabel(item.target_audience)}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-semibold ${
                          isLive
                            ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                            : 'border-amber-500/40 bg-amber-950/40 text-amber-200'
                        }`}
                      >
                        {isLive ? t(lang, 'प्रकाशित (Live)', 'Published') : t(lang, 'ड्राफ्ट (Hidden)', 'Draft')}
                      </span>
                      <span className="font-mono-tabular text-[#959BB0]">
                        {new Date(item.created_at).toLocaleString('hi-IN')}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-[#F4F1E8]">
                      {t(lang, item.title_hi, item.title_en || item.title_hi)}
                    </h4>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-[#C7C4B8]">
                      {t(lang, item.message_hi, item.message_en || item.message_hi)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1 text-xs font-semibold text-[#E8BE59] hover:border-[#D9A93E]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'संपादित', 'Edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePublish(item)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#1E3766] px-3 py-1 text-xs font-semibold text-[#C7C4B8] hover:text-white"
                    >
                      {isLive ? (
                        <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                      <span>{isLive ? t(lang, 'छुपाएँ', 'Unpublish') : t(lang, 'प्रकाशित करें', 'Publish')}</span>
                    </button>
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="min-h-[36px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        {t(lang, 'हटाने की पुष्टि', 'Confirm Delete')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Delete announcement"
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
