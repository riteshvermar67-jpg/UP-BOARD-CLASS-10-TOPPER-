import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../types.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import {
  deleteAnnouncementFromFirestoreLive,
  deleteQuickItemFromFirestore,
  isCurrentUserOwnerAdminFirebase,
  listAnnouncementsForAdminFromFirestore,
  listChaptersForAdminFromFirestore,
  listQuickItemsForAdminFromFirestore,
  markItemDeletedInFirestore,
} from '../lib/firestoreAdminContent.ts';
import { deleteChapterFromFirestore } from '../lib/firestoreSync.ts';

type ControlMode = 'menu' | 'add' | 'delete';
type DeleteCategory =
  | 'app_control'
  | 'custom'
  | 'announcement'
  | 'pyq_paper'
  | 'material'
  | 'chapter'
  | 'mcq';

interface RemovableRow {
  id: number;
  title: string;
  subtitle?: string;
  extra?: string;
  image_url?: string;
  created_at?: string;
}

const ITEM_TYPE_OPTIONS = [
  { value: 'card', label: 'Card' },
  { value: 'button', label: 'Button' },
  { value: 'notice', label: 'Notice' },
  { value: 'notes', label: 'Notes' },
  { value: 'mcq', label: 'MCQ' },
  { value: 'pyq_paper', label: 'PYQ Paper' },
  { value: 'link', label: 'Link' },
  { value: 'photo', label: 'Photo' },
] as const;

const TARGET_PAGE_OPTIONS = [
  { value: 'home', label: 'Home Page' },
  { value: 'notes', label: 'Notes Page' },
  { value: 'pyq', label: 'PYQ Page' },
  { value: 'mcq', label: 'MCQ Page' },
  { value: 'all', label: 'Sabhi Page' },
] as const;

const BUTTON_COLOR_OPTIONS = [
  { value: 'yellow', label: 'Yellow', swatch: 'bg-[#D9A93E] text-[#071124]' },
  { value: 'green', label: 'Green', swatch: 'bg-emerald-500 text-[#051410]' },
  { value: 'blue', label: 'Blue', swatch: 'bg-sky-500 text-[#041322]' },
  { value: 'red', label: 'Red', swatch: 'bg-rose-500 text-white' },
] as const;

const DELETE_CATEGORIES: Array<{ id: DeleteCategory; label: string }> = [
  { id: 'app_control', label: 'App Control Items' },
  { id: 'custom', label: 'Home Cards / Updates' },
  { id: 'announcement', label: 'Notices' },
  { id: 'pyq_paper', label: 'PYQ Papers' },
  { id: 'material', label: 'Notes / Materials' },
  { id: 'chapter', label: 'Chapters' },
  { id: 'mcq', label: 'MCQs' },
];

const DELETE_ENDPOINT_BY_CATEGORY: Record<DeleteCategory, (id: number) => string> = {
  app_control: (id) => `/api/admin/app-control-items/${id}`,
  custom: (id) => `/api/admin/quick-items/${id}`,
  announcement: (id) => `/api/admin/announcements/${id}`,
  pyq_paper: (id) => `/api/admin/upmsp-papers/${id}`,
  material: (id) => `/api/admin/materials/${id}`,
  chapter: (id) => `/api/admin/chapters/${id}`,
  mcq: (id) => `/api/admin/mcqs/${id}`,
};

function notifyAppControlUpdated() {
  window.dispatchEvent(new CustomEvent('app-control-updated'));
}

export function AppControlPanel({
  onBack,
  lang = 'hi',
}: {
  onBack?: () => void;
  lang?: Language;
}) {
  const [mode, setMode] = useState<ControlMode>('menu');

  // Add form state
  const [itemType, setItemType] = useState<string>('card');
  const [targetPage, setTargetPage] = useState<string>('home');
  const [title, setTitle] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [linkUrl, setLinkUrl] = useState<string>('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string>('');
  const [buttonColor, setButtonColor] = useState<string>('yellow');
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);

  // Delete view state
  const [deleteCategory, setDeleteCategory] = useState<DeleteCategory>('app_control');
  const [searchQuery, setSearchQuery] = useState('');
  const [rows, setRows] = useState<RemovableRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Feedback banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl('');
      return;
    }
    const objUrl = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [photoFile]);

  const loadDeleteRows = useCallback(async (category: DeleteCategory, query: string) => {
    setLoadingRows(true);
    try {
      if (category === 'app_control') {
        const res = await apiRequest<{ items: any[] }>(
          `/api/admin/app-control-items?q=${encodeURIComponent(query.trim())}`
        );
        const mapped: RemovableRow[] = (res?.items || []).map((r) => ({
          id: Number(r.id),
          title: String(r.title || ''),
          subtitle: `${String(r.item_type || '').toUpperCase()} · ${String(r.target_page || '').toUpperCase()} · ${String(r.button_color || '').toUpperCase()}`,
          extra: String(r.body || r.link_url || ''),
          image_url: String(r.image_url || ''),
          created_at: r.created_at,
        }));
        setRows(mapped);
      } else if (category === 'custom') {
        const needle = query.trim().toLowerCase();
        const [srvRes, fsItems] = await Promise.all([
          apiRequest<{ items?: Array<any> }>(`/api/quick-items?t=${Date.now()}`, { cache: 'no-store' }).catch(
            () => ({ items: [] })
          ),
          isCurrentUserOwnerAdminFirebase()
            ? listQuickItemsForAdminFromFirestore(query).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, RemovableRow>();
        for (const r of [...(srvRes.items || []), ...fsItems]) {
          const numId = Number(r?.id);
          if (!numId || byId.has(numId)) continue;
          const title = String(r.title || '');
          const subtitle = `${String(r.section_label || '')} · ${r.is_premium ? 'Premium' : 'Free'}`;
          const extra = String(r.description || r.pdf_name || '');
          if (needle && !`${title} ${subtitle} ${extra}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra,
            image_url: r.image_url,
            created_at: r.created_at,
          });
        }
        setRows(Array.from(byId.values()));
      } else if (category === 'announcement') {
        const needle = query.trim().toLowerCase();
        const [srvRes, fsItems] = await Promise.all([
          apiRequest<{ announcements?: Array<any> }>(`/api/admin/announcements?t=${Date.now()}`, {
            cache: 'no-store',
          }).catch(() => ({ announcements: [] })),
          isCurrentUserOwnerAdminFirebase()
            ? listAnnouncementsForAdminFromFirestore(query).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, RemovableRow>();
        for (const r of [...(srvRes.announcements || []), ...fsItems]) {
          const numId = Number(r?.id);
          if (!numId || byId.has(numId)) continue;
          const title = String(r.title_hi || r.title_en || '');
          const subtitle = `${String(r.priority || 'info').toUpperCase()} · ${r.published === 1 ? 'Live' : 'Draft'}`;
          const extra = String(r.message_hi || r.message_en || '');
          if (needle && !`${title} ${subtitle} ${extra}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra,
            created_at: r.created_at,
          });
        }
        setRows(Array.from(byId.values()));
      } else if (category === 'chapter') {
        const needle = query.trim().toLowerCase();
        const [srvRes, fsItems] = await Promise.all([
          apiRequest<{ chapters?: Array<any> }>(`/api/admin/chapters?t=${Date.now()}`, {
            cache: 'no-store',
          }).catch(() => ({ chapters: [] })),
          isCurrentUserOwnerAdminFirebase()
            ? listChaptersForAdminFromFirestore(undefined, query).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, RemovableRow>();
        for (const r of [...(srvRes.chapters || []), ...fsItems]) {
          const numId = Number(r?.id);
          if (!numId || byId.has(numId)) continue;
          const title = `${r.chapter_number}. ${r.title_hi}`;
          const subtitle = `${String(r.subject_id || '').toUpperCase()} · ${String(r.unit_hi || '')}`;
          const extra = String(r.title_en || '');
          if (needle && !`${title} ${subtitle} ${extra}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra,
          });
        }
        setRows(Array.from(byId.values()));
      } else {
        const res = await apiRequest<{ items: RemovableRow[] }>(
          `/api/admin/quick-box/items?type=${encodeURIComponent(category)}&q=${encodeURIComponent(query.trim())}`
        );
        setRows(Array.isArray(res?.items) ? res.items : []);
      }
    } catch (err: any) {
      setNotice({
        type: 'error',
        text:
          err?.message ||
          t(lang, 'लिस्ट लोड करने में समस्या आई।', 'Failed to load items list.'),
      });
    } finally {
      setLoadingRows(false);
    }
  }, [lang]);

  useEffect(() => {
    if (mode !== 'delete') return;
    const timer = window.setTimeout(() => {
      loadDeleteRows(deleteCategory, searchQuery);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [mode, deleteCategory, searchQuery, loadDeleteRows]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (title.trim().length < 2) {
      setNotice({
        type: 'error',
        text: t(lang, 'कृपया Title लिखें।', 'Please enter a Title.'),
      });
      return;
    }

    setSubmitting(true);
    try {
      let uploadedImageUrl = '';
      if (photoFile) {
        const up = await uploadFileDirectToSupabase({
          file: photoFile,
          kind: 'photo',
          folder: 'app-control',
          onProgress: setUploadProgress,
        });
        uploadedImageUrl = up.publicUrl;
      }

      await apiRequest('/api/admin/app-control-items', {
        method: 'POST',
        body: JSON.stringify({
          item_type: itemType,
          target_page: targetPage,
          title: title.trim(),
          body: body.trim(),
          link_url: linkUrl.trim(),
          button_color: buttonColor,
          image_url: uploadedImageUrl || undefined,
        }),
      });
      setUploadProgress(IDLE_UPLOAD_PROGRESS);

      const rawPageLabel =
        TARGET_PAGE_OPTIONS.find((p) => p.value === targetPage)?.label || targetPage;
      const pageLabel =
        targetPage === 'all' ? t(lang, 'Sabhi Page', 'All Pages') : rawPageLabel;
      setNotice({
        type: 'success',
        text: t(
          lang,
          `✅ "${title.trim()}" ab ${pageLabel} par turant dikh raha hai!`,
          `✅ "${title.trim()}" is now live on ${pageLabel}!`
        ),
      });
      setTitle('');
      setBody('');
      setLinkUrl('');
      setPhotoFile(null);
      notifyAppControlUpdated();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || t(lang, 'Jodne me samasya aayi.', 'Failed to add item.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (id: number) => {
    setDeletingId(id);
    setNotice(null);
    try {
      if (deleteCategory === 'custom') {
        await apiRequest(`/api/admin/quick-items/${id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteQuickItemFromFirestore(id).catch(() => {});
          await markItemDeletedInFirestore('quick_item', id).catch(() => {});
        }
      } else if (deleteCategory === 'announcement') {
        await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteAnnouncementFromFirestoreLive(id).catch(() => {});
          await markItemDeletedInFirestore('announcement', id).catch(() => {});
        }
      } else if (deleteCategory === 'chapter') {
        await apiRequest(`/api/admin/chapters/${id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteChapterFromFirestore(id).catch(() => {});
          await markItemDeletedInFirestore('chapter', id).catch(() => {});
        }
      } else {
        await apiRequest(DELETE_ENDPOINT_BY_CATEGORY[deleteCategory](id), {
          method: 'DELETE',
        });
      }
      setRows((prev) => prev.filter((r) => r.id !== id));
      setConfirmDeleteId(null);
      setNotice({
        type: 'success',
        text: t(
          lang,
          '🗑️ Item app se hamesha ke liye hata diya gaya.',
          '🗑️ Item permanently deleted from the app.'
        ),
      });
      notifyAppControlUpdated();
    } catch (err: any) {
      setNotice({
        type: 'error',
        text: err?.message || t(lang, 'Hatane me samasya aayi.', 'Failed to delete item.'),
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[#D9A93E]/50 bg-[#0B1830] p-5 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-[#1E3766] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#E8BE59]">
            {t(lang, 'Sirf Admin Ke Liye', 'Admin Only')}
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#F4F1E8]">App Control Panel</h2>
          <p className="mt-1 text-xs text-[#959BB0]">
            {t(
              lang,
              'Yahan se aap bina code badle app me naya Card, Button, Notice, Notes, MCQ, PYQ Paper, Link ya Photo turant jod ya hata sakte hain.',
              'Add or remove Cards, Buttons, Notices, Notes, MCQs, PYQ Papers, Links, or Photos instantly without changing code.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {mode !== 'menu' && (
            <button
              type="button"
              onClick={() => {
                setMode('menu');
                setNotice(null);
                setConfirmDeleteId(null);
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t(lang, 'Wapas', 'Back')}</span>
            </button>
          )}
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#1E3766] bg-[#071124] px-4 py-2 text-xs font-semibold text-[#C7C4B8] hover:text-white"
            >
              <span>Admin Dashboard</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            notice.type === 'success'
              ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-200'
              : 'border-rose-500/50 bg-rose-950/40 text-rose-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            aria-label="Close message"
            onClick={() => setNotice(null)}
            className="text-current opacity-80 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 2 Large Buttons Menu */}
      {mode === 'menu' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMode('add');
              setNotice(null);
            }}
            className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#D9A93E] bg-[#D9A93E] px-6 py-6 text-center text-[#071124] transition-colors hover:bg-[#E8BE59]"
          >
            <Plus className="h-7 w-7" />
            <span className="text-lg font-extrabold">{t(lang, '➕ Naya Kuch Jodo', '➕ Add New Item')}</span>
            <span className="text-xs font-semibold opacity-90">
              {t(
                lang,
                'Card, Button, Notice, Notes, MCQ, PYQ Paper, Link ya Photo',
                'Card, Button, Notice, Notes, MCQ, PYQ Paper, Link, or Photo'
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('delete');
              setNotice(null);
              setConfirmDeleteId(null);
            }}
            className="flex min-h-[120px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-rose-500 bg-rose-600 px-6 py-6 text-center text-white transition-colors hover:bg-rose-500"
          >
            <Trash2 className="h-7 w-7" />
            <span className="text-lg font-extrabold">{t(lang, '🗑️ Kisi Cheez Ko Hatao', '🗑️ Delete Item')}</span>
            <span className="text-xs font-semibold opacity-90">
              {t(
                lang,
                'Home Card, Notice, PYQ, Notes, Chapter ya MCQ turant hatao',
                'Remove any Home Card, Notice, PYQ, Notes, Chapter, or MCQ'
              )}
            </span>
          </button>
        </div>
      )}

      {/* ADD FORM */}
      {mode === 'add' && (
        <form onSubmit={handleAddSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="acp-item-type"
                className="mb-1.5 block text-xs font-bold text-[#F6DC8C]"
              >
                {t(lang, '1. Kya Jodna Hai?', '1. What to Add?')}
              </label>
              <select
                id="acp-item-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                {ITEM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="acp-target-page"
                className="mb-1.5 block text-xs font-bold text-[#F6DC8C]"
              >
                {t(lang, '2. Kahan Dikhana Hai?', '2. Where to Show?')}
              </label>
              <select
                id="acp-target-page"
                value={targetPage}
                onChange={(e) => setTargetPage(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] outline-none focus:border-[#D9A93E]"
              >
                {TARGET_PAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.value === 'all' ? t(lang, 'Sabhi Page', 'All Pages') : opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="acp-title" className="mb-1.5 block text-xs font-bold text-[#F6DC8C]">
              {t(lang, '3. Title Kya Likhu?', '3. Title')}
            </label>
            <input
              id="acp-title"
              type="text"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(
                lang,
                'Jaise: 2026 Maths Paper aa gaya!',
                'e.g. 2026 Maths Paper is live!'
              )}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 text-sm text-[#F4F1E8] placeholder-[#6B7694] outline-none focus:border-[#D9A93E]"
            />
          </div>

          <div>
            <label htmlFor="acp-body" className="mb-1.5 block text-xs font-bold text-[#F6DC8C]">
              {t(lang, '4. Uske Neeche Kya Likhu?', '4. Description / Message')}
            </label>
            <textarea
              id="acp-body"
              rows={4}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t(
                lang,
                'Yahan poora message, note, question ya jaankari likhein...',
                'Write the full message, note, question, or details here...'
              )}
              className="w-full rounded-xl border border-[#1E3766] bg-[#071124] px-3.5 py-3 text-sm text-[#F4F1E8] placeholder-[#6B7694] outline-none focus:border-[#D9A93E]"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124] p-4">
            <p className="text-xs font-bold text-[#F6DC8C]">
              {t(lang, '5. Photo / Link Hai To Yahan Dalo', '5. Photo / Link (Optional)')}
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D9A93E]/60 bg-[#0B1830] px-4 py-2 text-xs font-bold text-[#F6DC8C] hover:border-[#E8BE59] hover:bg-[#102347]">
                  <ImageIcon className="h-4 w-4 text-[#E8BE59]" />
                  <span>
                    {photoFile
                      ? t(lang, 'Dusri Photo Chuno', 'Change Photo')
                      : t(lang, 'Photo Upload Karo (JPG / PNG / WebP)', 'Upload Photo (JPG / PNG / WebP)')}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setPhotoFile(file);
                    }}
                  />
                </label>
                {photoFile && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-xs text-[#C7C4B8]">
                    <span className="truncate">{photoFile.name}</span>
                    <button
                      type="button"
                      onClick={() => setPhotoFile(null)}
                      className="font-bold text-rose-300 hover:text-rose-200 shrink-0"
                    >
                      {t(lang, 'Hatao', 'Remove')}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <input
                  type="text"
                  maxLength={300}
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder={t(lang, 'Link URL (https://... ya /pyq)', 'Link URL (https://... or /pyq)')}
                  className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3.5 text-sm text-[#F4F1E8] placeholder-[#6B7694] outline-none focus:border-[#D9A93E]"
                />
              </div>
            </div>

            {photoPreviewUrl && (
              <div className="overflow-hidden rounded-xl border border-[#1E3766] bg-[#0B1830]">
                <img
                  src={photoPreviewUrl}
                  alt="Preview"
                  className="max-h-52 w-full object-contain"
                />
              </div>
            )}
            <DirectUploadProgress
              state={uploadProgress}
              onRetry={() => {
                const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
                void handleAddSubmit(fakeEvent);
              }}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[#F6DC8C]">
              {t(lang, '6. Button Ka Colour Kya Rakhu?', '6. Button Color')}
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {BUTTON_COLOR_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setButtonColor(opt.value)}
                  className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-extrabold transition-all ${
                    opt.swatch
                  } ${
                    buttonColor === opt.value
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0B1830]'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-base font-extrabold text-[#051410] transition-colors hover:bg-emerald-400 disabled:opacity-60"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>
              {submitting
                ? t(lang, 'Jod raha hai...', 'Adding...')
                : t(lang, '✅ App Me Jod Do', '✅ Add to App')}
            </span>
          </button>
        </form>
      )}

      {/* DELETE VIEW */}
      {mode === 'delete' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {DELETE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setDeleteCategory(cat.id);
                  setConfirmDeleteId(null);
                }}
                className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  deleteCategory === cat.id
                    ? 'bg-[#D9A93E] text-[#071124]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t(
                lang,
                'Search karo (naam, subject ya shabd likhein)...',
                'Search (name, subject, or keyword)...'
              )}
              className="min-h-[44px] w-full rounded-xl border border-[#1E3766] bg-[#071124] pl-10 pr-4 text-sm text-[#F4F1E8] placeholder-[#6B7694] outline-none focus:border-[#D9A93E]"
            />
          </div>

          {loadingRows ? (
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-sm text-[#959BB0]">
              {t(lang, 'Load ho raha hai...', 'Loading...')}
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-[#1E3766] bg-[#071124] p-6 text-center text-sm text-[#959BB0]">
              {t(lang, 'Is list me abhi koi item nahi mila.', 'No items found in this list.')}
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {rows.map((row) => (
                <div
                  key={`${deleteCategory}-${row.id}`}
                  className="rounded-xl border border-[#1E3766] bg-[#071124] p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#F4F1E8] break-words">{row.title}</p>
                      {row.subtitle && (
                        <p className="mt-0.5 text-xs font-semibold text-[#E8BE59] break-words">
                          {row.subtitle}
                        </p>
                      )}
                      {row.extra && (
                        <p className="mt-1 line-clamp-2 text-xs text-[#959BB0] break-words">
                          {row.extra}
                        </p>
                      )}
                    </div>

                    {confirmDeleteId === row.id ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0 rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-2">
                        <span className="text-xs font-bold text-rose-200">
                          {t(lang, 'Pakka Hatana Hai?', 'Confirm Delete?')}
                        </span>
                        <button
                          type="button"
                          disabled={deletingId === row.id}
                          onClick={() => handleConfirmDelete(row.id)}
                          className="min-h-[34px] rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                        >
                          {deletingId === row.id
                            ? t(lang, 'Hat raha hai...', 'Deleting...')
                            : t(lang, 'Haan', 'Yes')}
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === row.id}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 py-1 text-xs font-bold text-[#C7C4B8] hover:text-white"
                        >
                          {t(lang, 'Nahi', 'No')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(row.id)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t(lang, '🗑️ Hatao', '🗑️ Delete')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
