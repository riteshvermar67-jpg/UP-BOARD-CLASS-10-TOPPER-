import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  ImagePlus,
  List,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Language, SubjectId, SubjectMeta } from '../types.ts';
import { SUBJECTS } from '../data/syllabus.ts';
import { apiRequest, t } from '../lib/api.ts';
import {
  IDLE_UPLOAD_PROGRESS,
  MAX_PDF_UPLOAD_BYTES,
  MAX_PDF_UPLOAD_ERROR,
  uploadFileDirectToSupabase,
  type DirectUploadProgressState,
} from '../lib/supabaseDirectUpload.ts';
import {
  deletePdfRecordFromSupabase,
  getSyntheticSupabasePdfId,
  listPdfRecordsFromSupabaseTable,
  mapSupabasePdfToQuickCard,
  savePdfRecordToSupabaseTable,
  uploadPdfToSupabaseBucket,
} from '../lib/supabasePdfs.ts';
import { DirectUploadProgress } from './DirectUploadProgress.tsx';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../firebase.ts';
import {
  createAnnouncementInFirestore,
  createQuickItemInFirestore,
  deleteAnnouncementFromFirestoreLive,
  deleteQuickItemFromFirestore,
  isCurrentUserOwnerAdminFirebase,
  listAnnouncementsForAdminFromFirestore,
  listChaptersForAdminFromFirestore,
  listCmsPdfsForAdminFromFirestore,
  listDeletedKeysForAdminFromFirestore,
  listQuickItemsForAdminFromFirestore,
  markItemDeletedInFirestore,
  OWNER_ADMIN_EMAIL,
  saveChapterDirectlyToFirestore,
} from '../lib/firestoreAdminContent.ts';
import {
  deleteChapterFromFirestore,
  deleteCmsPdfFromFirestore,
  ensureAdminDocInFirestore,
} from '../lib/firestoreSync.ts';

type QuickItemType =
  | 'custom'
  | 'announcement'
  | 'pyq_paper'
  | 'mcq'
  | 'material'
  | 'mock_test'
  | 'chapter';

type MyUploadCategory =
  | 'custom'
  | 'announcement'
  | 'material'
  | 'mcq'
  | 'pyq_paper'
  | 'cms_pdf'
  | 'mock_test'
  | 'chapter';

interface MyUploadRow {
  key: string;
  id: number;
  type: MyUploadCategory;
  title: string;
  subtitle: string;
  photo_count?: number;
  created_at?: string;
  supabase_pdf_id?: number | string;
  file_url?: string;
  storage_path?: string;
}

const MY_UPLOAD_LABELS: Record<MyUploadCategory, { hi: string; en: string }> = {
  custom: { hi: 'Front Page Card', en: 'Front Page Card' },
  announcement: { hi: 'Notice', en: 'Notice' },
  material: { hi: 'Notes', en: 'Notes' },
  mcq: { hi: 'MCQ', en: 'MCQ' },
  pyq_paper: { hi: 'PYQ Photo', en: 'PYQ Photo' },
  cms_pdf: { hi: 'PDF', en: 'PDF' },
  mock_test: { hi: 'Mock Test', en: 'Mock Test' },
  chapter: { hi: 'Chapter', en: 'Chapter' },
};

const MY_UPLOAD_ORDER: MyUploadCategory[] = [
  'custom',
  'announcement',
  'cms_pdf',
  'material',
  'mcq',
  'pyq_paper',
  'mock_test',
  'chapter',
];

function formatUploadDate(raw?: string, lang: Language = 'hi'): string {
  if (!raw) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)
    ? `${raw.replace(' ', 'T')}Z`
    : raw;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  try {
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return raw.slice(0, 10);
  }
}

interface QuickBoxRow {
  id: number;
  title: string;
  subtitle: string;
  extra?: string;
  photo_count?: number;
  image_url?: string;
  created_at?: string;
  supabase_pdf_id?: number | string;
  file_url?: string;
  storage_path?: string;
}

interface ChapterOption {
  id: number;
  subject_id: string;
  chapter_number: number;
  title_hi: string;
}

interface Props {
  isAdmin?: boolean;
  lang: Language;
  subjects?: SubjectMeta[];
  defaultItemType?: QuickItemType;
  defaultExpanded?: boolean;
  compactBar?: boolean;
  barLabel?: string;
  onDataChanged: () => void;
  onQuickItemAdded?: (item: any) => void;
  onQuickItemDeleted?: (id: number) => void;
}

const TYPE_OPTIONS: { id: QuickItemType; labelHi: string; labelEn: string }[] = [
  { id: 'custom', labelHi: 'Front Page Card / Update (नया बॉक्स / पोस्ट)', labelEn: 'Front Page Card / Update' },
  { id: 'announcement', labelHi: 'Notice / Announcement (सूचना)', labelEn: 'Notice / Announcement' },
  { id: 'pyq_paper', labelHi: 'PYQ Paper & Asli Photos (बोर्ड पेपर / फोटो)', labelEn: 'PYQ Paper & Real Photos' },
  { id: 'mcq', labelHi: 'MCQ Question (बहुविकल्पीय प्रश्न)', labelEn: 'MCQ Question' },
  { id: 'material', labelHi: 'Notes / Q&A (नोट्स / प्रश्नोत्तर)', labelEn: 'Notes / Q&A' },
  { id: 'mock_test', labelHi: 'Mock Test (ऑनलाइन टेस्ट)', labelEn: 'Mock Test' },
  { id: 'chapter', labelHi: 'Chapter (अध्याय)', labelEn: 'Chapter' },
];

export function FrontPageQuickBox(props: Props) {
  if (!props.isAdmin) return null;
  return <FrontPageQuickBoxInner {...props} />;
}

function FrontPageQuickBoxInner({
  lang,
  subjects = SUBJECTS,
  defaultItemType = 'custom',
  defaultExpanded = true,
  compactBar = false,
  barLabel,
  onDataChanged,
  onQuickItemAdded,
  onQuickItemDeleted,
}: Props) {
  const submittingRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const [expanded, setExpanded] = useState(compactBar ? false : defaultExpanded);
  const [mode, setMode] = useState<'add' | 'delete' | 'my_uploads'>('add');
  const [itemType, setItemType] = useState<QuickItemType>(defaultItemType);
  const [saving, setSaving] = useState(false);
  const [googleLinking, setGoogleLinking] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Shared subjects & chapters for dropdowns
  const [subjectId, setSubjectId] = useState<SubjectId>('hindi');
  const [chapters, setChapters] = useState<ChapterOption[]>([]);
  const [chapterId, setChapterId] = useState('');
  const [isPremium, setIsPremium] = useState(true);

  // Custom Front Page Card fields
  const [customTitle, setCustomTitle] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [customSection, setCustomSection] = useState(lang === 'en' ? 'New Update' : 'नया अपडेट');
  const [customBtnLabel, setCustomBtnLabel] = useState('');
  const [customTargetUrl, setCustomTargetUrl] = useState('');
  const [customImage, setCustomImage] = useState<File | null>(null);
  const [customMediaTab, setCustomMediaTab] = useState<'photo' | 'pdf'>('photo');
  const [customPdf, setCustomPdf] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState<DirectUploadProgressState>(IDLE_UPLOAD_PROGRESS);

  // Announcement fields
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');

  // PYQ Paper / Photo fields
  const [pyqMode, setPyqMode] = useState<'upload_photos' | 'new_paper'>('upload_photos');
  const [pyqPapers, setPyqPapers] = useState<QuickBoxRow[]>([]);
  const [selectedPaperId, setSelectedPaperId] = useState('');
  const [pyqFiles, setPyqFiles] = useState<File[]>([]);
  const [pyqReplacePhotos, setPyqReplacePhotos] = useState(false);
  const [newPyqYear, setNewPyqYear] = useState('2026');
  const [newPyqCode, setNewPyqCode] = useState('');
  const [newPyqSet, setNewPyqSet] = useState('Set A');
  const [newPyqMarks, setNewPyqMarks] = useState('70');
  const [newPyqAnswerKey, setNewPyqAnswerKey] = useState('');

  // MCQ fields
  const [mcqQ, setMcqQ] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOpt, setCorrectOpt] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [mcqExp, setMcqExp] = useState('');

  // Material fields
  const [matCategory, setMatCategory] = useState('note');
  const [matTitle, setMatTitle] = useState('');
  const [matContent, setMatContent] = useState('');
  const [matAnswer, setMatAnswer] = useState('');

  // Chapter fields
  const [chUnit, setChUnit] = useState(lang === 'en' ? 'Unit 1' : 'इकाई 1');
  const [chNumber, setChNumber] = useState('1');
  const [chTitle, setChTitle] = useState('');

  // Mock Test fields (Class 10 online_tests only)
  const [mockTitle, setMockTitle] = useState('');
  const [mockDesc, setMockDesc] = useState('');
  const [mockSubject, setMockSubject] = useState<string>('all');
  const [mockCategory, setMockCategory] = useState<
    'chapter_wise' | 'subject_wise' | 'full_syllabus' | 'important_questions' | 'previous_year_practice' | 'model_paper'
  >('full_syllabus');
  const [mockDuration, setMockDuration] = useState('30');
  const [mockMarks, setMockMarks] = useState('20');

  // Delete / Manage list state
  const [searchQuery, setSearchQuery] = useState('');
  const [listItems, setListItems] = useState<QuickBoxRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Unified "Mere Uploads Dekho" state (Admin only)
  const [myUploads, setMyUploads] = useState<MyUploadRow[]>([]);
  const [myUploadsLoading, setMyUploadsLoading] = useState(false);
  const [myUploadsFilter, setMyUploadsFilter] = useState<'all' | MyUploadCategory>('all');
  const [myUploadsSearch, setMyUploadsSearch] = useState('');
  const [confirmMyUploadKey, setConfirmMyUploadKey] = useState<string | null>(null);
  const [deletingMyUploadKey, setDeletingMyUploadKey] = useState<string | null>(null);

  const fetchChapters = useCallback(async (sub: SubjectId) => {
    try {
      const res = await apiRequest<{ chapters: ChapterOption[] }>(
        `/api/admin/chapters?subject_id=${encodeURIComponent(sub)}`
      );
      setChapters(res.chapters || []);
      setChapterId(res.chapters?.[0] ? String(res.chapters[0].id) : '');
    } catch {
      setChapters([]);
      setChapterId('');
    }
  }, []);

  const fetchList = useCallback(async (type: QuickItemType, q: string) => {
    setLoadingList(true);
    try {
      const needle = q.trim().toLowerCase();
      if (type === 'custom') {
        const [sbPdfs, srvRes, fsItems] = await Promise.all([
          listPdfRecordsFromSupabaseTable({ excludeSection: 'chapter_book' }).catch(() => []),
          apiRequest<{ items?: Array<any> }>(`/api/quick-items?t=${Date.now()}`, { cache: 'no-store' }).catch(
            () => ({ items: [] })
          ),
          isCurrentUserOwnerAdminFirebase()
            ? listQuickItemsForAdminFromFirestore(q).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, QuickBoxRow>();
        for (const p of sbPdfs) {
          const synId = getSyntheticSupabasePdfId(p.id);
          const title = String(p.title || '');
          const subtitle = String(p.section || 'नया अपडेट');
          const extra = String(p.description || '');
          if (needle && !`${title} ${subtitle} ${extra} ${p.file_name}`.toLowerCase().includes(needle)) continue;
          byId.set(synId, {
            id: synId,
            title,
            subtitle,
            extra,
            created_at: p.created_at,
            supabase_pdf_id: p.id,
            file_url: p.file_url,
            storage_path: p.storage_path,
          });
        }
        for (const x of [...(srvRes.items || []), ...fsItems]) {
          const numId = Number(x?.id);
          if (!numId || byId.has(numId)) continue;
          const title = String(x.title || '');
          const subtitle = String(x.section_label || '');
          const extra = String(x.description || '');
          if (needle && !`${title} ${subtitle} ${extra}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra,
            image_url: x.image_url,
            created_at: x.created_at,
          });
        }
        setListItems(Array.from(byId.values()));
        return;
      }
      if (type === 'announcement') {
        const [srvRes, fsItems] = await Promise.all([
          apiRequest<{ announcements?: Array<any> }>(`/api/admin/announcements?t=${Date.now()}`, {
            cache: 'no-store',
          }).catch(() => ({ announcements: [] })),
          isCurrentUserOwnerAdminFirebase()
            ? listAnnouncementsForAdminFromFirestore(q).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, QuickBoxRow>();
        for (const x of [...(srvRes.announcements || []), ...fsItems]) {
          const numId = Number(x?.id);
          if (!numId || byId.has(numId)) continue;
          const title = String(x.title_hi || x.title_en || '');
          const subtitle = String(x.priority || 'info');
          const extra = String(x.message_hi || x.message_en || '');
          if (needle && !`${title} ${subtitle} ${extra}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra,
            created_at: x.updated_at || x.created_at,
          });
        }
        setListItems(Array.from(byId.values()));
        return;
      }
      if (type === 'chapter') {
        const [srvRes, fsItems] = await Promise.all([
          apiRequest<{ chapters?: Array<any> }>(`/api/admin/chapters?t=${Date.now()}`, {
            cache: 'no-store',
          }).catch(() => ({ chapters: [] })),
          isCurrentUserOwnerAdminFirebase()
            ? listChaptersForAdminFromFirestore(undefined, q).catch(() => [])
            : Promise.resolve([]),
        ]);
        const byId = new Map<number, QuickBoxRow>();
        for (const x of [...(srvRes.chapters || []), ...fsItems]) {
          const numId = Number(x?.id);
          if (!numId || byId.has(numId)) continue;
          const title = `${x.chapter_number}. ${x.title_hi}`;
          const subtitle = `${x.subject_id} · ${x.unit_hi}`;
          if (needle && !`${title} ${subtitle}`.toLowerCase().includes(needle)) continue;
          byId.set(numId, {
            id: numId,
            title,
            subtitle,
            extra: x.marks_weightage,
          });
        }
        if (byId.size > 0) {
          setListItems(Array.from(byId.values()));
          return;
        }
      }
      const res = await apiRequest<{ items: QuickBoxRow[] }>(
        `/api/admin/quick-box/items?type=${encodeURIComponent(type)}&q=${encodeURIComponent(q.trim())}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      setListItems(res.items || []);
      if (type === 'pyq_paper') {
        setPyqPapers(res.items || []);
        setSelectedPaperId((prev) => prev || (res.items?.[0] ? String(res.items[0].id) : ''));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'लिस्ट लोड नहीं हो सकी।', 'Failed to load list.'));
      setListItems([]);
    } finally {
      setLoadingList(false);
    }
  }, [lang]);

  const fetchMyUploads = useCallback(async () => {
    setMyUploadsLoading(true);
    setErrorMsg('');
    try {
      const [sbPdfsRes, deletedKeys, fsCardsRes, fsNoticesRes, fsPdfsRes, fsChaptersRes, srvRes] =
        await Promise.all([
          listPdfRecordsFromSupabaseTable().catch(() => []),
          listDeletedKeysForAdminFromFirestore().catch(() => new Set<string>()),
          listQuickItemsForAdminFromFirestore('').catch(() => []),
          listAnnouncementsForAdminFromFirestore('').catch(() => []),
          listCmsPdfsForAdminFromFirestore().catch(() => []),
          listChaptersForAdminFromFirestore(undefined, '').catch(() => []),
          apiRequest<{
            items: Array<{
              id: number;
              type: MyUploadCategory;
              title: string;
              subtitle: string;
              photo_count?: number;
              created_at?: string;
            }>;
          }>(`/api/admin/my-uploads?t=${Date.now()}`, { cache: 'no-store' }).catch(() => ({
            items: [],
          })),
        ]);

      const merged = new Map<string, MyUploadRow>();

      const addRow = (row: MyUploadRow) => {
        if (deletedKeys.has(`${row.type}:${row.id}`)) return;
        if (!merged.has(row.key)) merged.set(row.key, row);
      };

      for (const sp of sbPdfsRes) {
        const isChapter = sp.section.toLowerCase() === 'chapter_book';
        const synId = getSyntheticSupabasePdfId(sp.id);
        addRow({
          key: `supabase_pdf:${sp.id}`,
          id: synId,
          type: isChapter ? 'cms_pdf' : 'custom',
          title: sp.title,
          subtitle: isChapter ? `${sp.subject} · Chapter PDF` : sp.section || 'Front Page Card',
          created_at: sp.created_at,
          supabase_pdf_id: sp.id,
          file_url: sp.file_url,
          storage_path: sp.storage_path,
        });
      }
      for (const c of fsCardsRes) {
        addRow({
          key: `custom:${c.id}`,
          id: c.id,
          type: 'custom',
          title: c.title,
          subtitle: c.section_label || 'Front Page Card',
          created_at: c.created_at,
        });
      }
      for (const n of fsNoticesRes) {
        addRow({
          key: `announcement:${n.id}`,
          id: n.id,
          type: 'announcement',
          title: n.title_hi,
          subtitle: n.priority || 'Notice',
          created_at: n.updated_at || n.created_at,
        });
      }
      for (const p of fsPdfsRes) {
        addRow({
          key: `cms_pdf:${p.id}`,
          id: p.id,
          type: 'cms_pdf',
          title: p.title,
          subtitle: p.subtitle,
          created_at: p.created_at,
        });
      }
      for (const ch of fsChaptersRes) {
        addRow({
          key: `chapter:${ch.id}`,
          id: ch.id,
          type: 'chapter',
          title: `${ch.chapter_number}. ${ch.title_hi}`,
          subtitle: `${ch.subject_id} · ${ch.unit_hi}`,
        });
      }
      for (const s of srvRes.items || []) {
        addRow({
          key: `${s.type}:${s.id}`,
          id: s.id,
          type: s.type,
          title: s.title,
          subtitle: s.subtitle,
          photo_count: s.photo_count,
          created_at: s.created_at,
        });
      }

      const sorted = Array.from(merged.values()).sort((a, b) => {
        const ta = a.created_at
          ? new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(a.created_at) ? `${a.created_at.replace(' ', 'T')}Z` : a.created_at).getTime()
          : 0;
        const tb = b.created_at
          ? new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(b.created_at) ? `${b.created_at.replace(' ', 'T')}Z` : b.created_at).getTime()
          : 0;
        return tb - ta;
      });
      setMyUploads(sorted);
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'Uploads list load nahi ho saki.', 'Failed to load uploads list.'));
      setMyUploads([]);
    } finally {
      setMyUploadsLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    if (itemType === 'mcq' || itemType === 'material') {
      void fetchChapters(subjectId);
    }
  }, [itemType, subjectId, fetchChapters]);

  useEffect(() => {
    if (mode === 'delete' || itemType === 'pyq_paper') {
      void fetchList(itemType, searchQuery);
    }
  }, [mode, itemType, searchQuery, fetchList]);

  useEffect(() => {
    if (expanded && mode === 'my_uploads') {
      void fetchMyUploads();
    }
  }, [expanded, mode, fetchMyUploads]);

  const showSuccess = (msg: string) => {
    setErrorMsg('');
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleInlineGoogleLogin = async () => {
    if (googleLinking) return;
    setGoogleLinking(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = String(cred.user?.email || '').trim().toLowerCase();
      if (email !== OWNER_ADMIN_EMAIL) {
        setErrorMsg(
          t(
            lang,
            `केवल Owner Admin (${OWNER_ADMIN_EMAIL}) से Login करें।`,
            `Please sign in with Owner Admin (${OWNER_ADMIN_EMAIL}).`
          )
        );
        return;
      }
      await ensureAdminDocInFirestore(cred.user).catch(() => {});
      showSuccess(
        t(
          lang,
          'Google Owner Login हो गया! अब Save या Delete करें।',
          'Google Owner Login complete! You can save or delete now.'
        )
      );
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          t(
            lang,
            'Google Login पूरा नहीं हो सका। कृपया दोबारा प्रयास करें।',
            'Google login did not complete. Please try again.'
          )
      );
    } finally {
      setGoogleLinking(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode !== 'add' || submittingRef.current || saving) return;
    submittingRef.current = true;
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');

    try {
      if (itemType === 'custom') {
        if (!customTitle.trim()) throw new Error(t(lang, 'कृपया शीर्षक (Title) लिखें।', 'Please enter a title.'));
        const wasPdf = customMediaTab === 'pdf' && Boolean(customPdf);
        const wasPhoto = customMediaTab === 'photo' && Boolean(customImage);

        if (wasPdf && customPdf) {
          const lowerName = customPdf.name.toLowerCase();
          if (!lowerName.endsWith('.pdf') && customPdf.type !== 'application/pdf') {
            throw new Error(t(lang, 'PDF Upload Fail Hua - कृपया केवल .pdf फाइल चुनें।', 'PDF upload failed — please select only a .pdf file.'));
          }
          if (customPdf.size > MAX_PDF_UPLOAD_BYTES) {
            throw new Error(MAX_PDF_UPLOAD_ERROR);
          }
        }
        if (wasPhoto && customImage) {
          const lowerImg = customImage.name.toLowerCase();
          const okImg =
            ['image/jpeg', 'image/png', 'image/webp'].includes(customImage.type) ||
            /\.(jpe?g|png|webp)$/.test(lowerImg);
          if (!okImg) {
            throw new Error(t(lang, 'Photo Upload Fail Hua - कृपया केवल JPG, PNG या WebP फोटो चुनें।', 'Photo upload failed — please select only JPG, PNG, or WebP images.'));
          }
        }

        const finalBtnLabel = customBtnLabel.trim() || 'PDF Kholo';
        const finalSectionLabel = customSection.trim() || t(lang, 'नया अपडेट', 'New Update');

        if (wasPdf && customPdf) {
          setStatusMsg('PDF upload ho raha hai... 0%');
          setUploadProgress({
            status: 'uploading',
            percent: 0,
            bytesUploaded: 0,
            bytesTotal: customPdf.size,
            bytesRemaining: customPdf.size,
            fileName: customPdf.name,
            bucket: 'pdfs',
            mode: customPdf.size > 5 * 1024 * 1024 ? 'chunked' : 'supabase',
            saving: false,
          });

          const uploaded = await uploadPdfToSupabaseBucket({
            file: customPdf,
            folder: 'quick-pdfs',
            onStage: (stage, percent, loaded, total) => {
              const isSaving = stage === 'saving' || percent >= 98;
              setStatusMsg(isSaving ? 'Save ho raha hai...' : `PDF upload ho raha hai... ${percent}%`);
              setUploadProgress({
                status: 'uploading',
                percent,
                bytesUploaded: Math.min(loaded, customPdf.size),
                bytesTotal: Math.max(total, customPdf.size, 1),
                bytesRemaining: isSaving ? 0 : Math.max(0, customPdf.size - loaded),
                fileName: customPdf.name,
                bucket: 'pdfs',
                mode: customPdf.size > 5 * 1024 * 1024 ? 'chunked' : 'supabase',
                saving: isSaving,
              });
            },
          });

          setStatusMsg('Save ho raha hai...');
          setUploadProgress({
            status: 'uploading',
            percent: 99,
            bytesUploaded: customPdf.size,
            bytesTotal: customPdf.size,
            bytesRemaining: 0,
            fileName: uploaded.file_name,
            bucket: uploaded.provider === 'server' ? 'Server' : 'pdfs',
            mode: uploaded.provider === 'server' ? 'chunked' : 'supabase',
            saving: true,
          });

          const hay = `${customTitle} ${finalSectionLabel} ${customPdf.name}`.toLowerCase();
          const detectedSubject = /(social\s*science|sst|सामाजिक)/.test(hay)
            ? 'social_science'
            : /(science|विज्ञान)/.test(hay)
              ? 'science'
              : /(maths?|गणित)/.test(hay)
                ? 'maths'
                : /(english|अंग्रेजी|अंग्रेज़ी)/.test(hay)
                  ? 'english'
                  : /(drawing|kala|art|कला|चित्रकला)/.test(hay)
                    ? 'drawing'
                    : /(hindi|हिन्दी|हिंदी)/.test(hay)
                      ? 'hindi'
                      : 'general';

          const savedRecord = await savePdfRecordToSupabaseTable({
            file_url: uploaded.file_url,
            storage_path: uploaded.storage_path,
            title: customTitle.trim(),
            section: finalSectionLabel,
            subject: detectedSubject,
            class_level: '10',
            file_name: uploaded.file_name,
            button_label: finalBtnLabel,
            description: customDesc.trim(),
            is_premium: 1,
          });

          setUploadProgress({
            status: 'success',
            percent: 100,
            bytesUploaded: customPdf.size,
            bytesTotal: customPdf.size,
            bytesRemaining: 0,
            fileName: uploaded.file_name,
            bucket: 'pdfs',
            mode: 'supabase',
          });

          const mappedCard = mapSupabasePdfToQuickCard(savedRecord, true);
          onQuickItemAdded?.(mappedCard);

          setCustomTitle('');
          setCustomDesc('');
          setCustomBtnLabel('');
          setCustomTargetUrl('');
          setCustomImage(null);
          setCustomPdf(null);
          setUploadProgress(IDLE_UPLOAD_PROGRESS);
          if (photoInputRef.current) photoInputRef.current.value = '';
          if (pdfInputRef.current) pdfInputRef.current.value = '';

          showSuccess('PDF Save Ho Gaya');
          onDataChanged();
          return;
        }

        // Photo or text/link card flow (unchanged)
        let uploadedImageUrl = '';
        if (wasPhoto && customImage) {
          const up = await uploadFileDirectToSupabase({
            file: customImage,
            kind: 'photo',
            folder: 'quick-images',
            onProgress: setUploadProgress,
          });
          uploadedImageUrl = up.publicUrl;
        }

        const payload = {
          title: customTitle.trim(),
          description: customDesc.trim(),
          section_label: finalSectionLabel,
          button_label: finalBtnLabel,
          target_url: customTargetUrl.trim(),
          media_type: 'image',
          is_premium: 1,
          image_url: uploadedImageUrl || '',
          pdf_url: '',
          pdf_name: '',
        };

        const srvRes = await apiRequest<{ item?: any }>('/api/admin/quick-items', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const savedItem = srvRes?.item;
        if (!savedItem || !savedItem.id) {
          throw new Error('Upload Fail - Dobara Try Karo');
        }

        if (isCurrentUserOwnerAdminFirebase()) {
          void createQuickItemInFirestore({
            ...payload,
            media_type: 'image',
          }).catch(() => {});
        }

        onQuickItemAdded?.(savedItem);

        setCustomTitle('');
        setCustomDesc('');
        setCustomBtnLabel('');
        setCustomTargetUrl('');
        setCustomImage(null);
        setCustomPdf(null);
        setUploadProgress(IDLE_UPLOAD_PROGRESS);
        if (photoInputRef.current) photoInputRef.current.value = '';
        if (pdfInputRef.current) pdfInputRef.current.value = '';

        showSuccess(
          t(lang, 'Save Ho Gaya! Front Page Card Home Page par dikh raha hai!', 'Saved! Front Page Card is now live on the Home Page!')
        );
      } else if (itemType === 'announcement') {
        if (!annTitle.trim() || !annMsg.trim()) {
          throw new Error(t(lang, 'कृपया सूचना का शीर्षक और संदेश लिखें।', 'Please enter the announcement title and message.'));
        }
        await apiRequest('/api/admin/announcements', {
          method: 'POST',
          body: JSON.stringify({
            title_hi: annTitle.trim(),
            title_en: annTitle.trim(),
            message_hi: annMsg.trim(),
            message_en: annMsg.trim(),
            priority: 'important',
            target_audience: 'all',
            category: 'announcement',
            published: true,
          }),
        });
        if (isCurrentUserOwnerAdminFirebase()) {
          void createAnnouncementInFirestore({
            title_hi: annTitle.trim(),
            title_en: annTitle.trim(),
            message_hi: annMsg.trim(),
            message_en: annMsg.trim(),
            priority: 'important',
            target_audience: 'all',
            category: 'announcement',
            published: true,
          }).catch(() => {});
        }
        setAnnTitle('');
        setAnnMsg('');
        showSuccess(t(lang, 'Save Ho Gaya! Notice Home Page par Save ho gaya!', 'Saved! Notice is now live on the Home Page!'));
      } else if (itemType === 'pyq_paper') {
        if (pyqMode === 'upload_photos') {
          if (!selectedPaperId) throw new Error(t(lang, 'कृपया पेपर चुनें।', 'Please select a paper.'));
          if (pyqFiles.length === 0) throw new Error(t(lang, 'कृपया कम से कम 1 फोटो चुनें।', 'Please select at least 1 photo.'));
          const uploadedUrls: string[] = [];
          for (const f of pyqFiles) {
            const up = await uploadFileDirectToSupabase({
              file: f,
              kind: 'photo',
              folder: `pyq-papers-${selectedPaperId}`,
              onProgress: setUploadProgress,
            });
            uploadedUrls.push(up.publicUrl);
          }
          const data = await apiRequest<{ photo_urls?: string[] }>(
            `/api/admin/upmsp-papers/${selectedPaperId}/photos`,
            {
              method: 'POST',
              body: JSON.stringify({
                mode: pyqReplacePhotos ? 'replace' : 'append',
                is_premium: 1,
                from_quick_box: '1',
                photo_urls: uploadedUrls,
              }),
            }
          );
          setPyqFiles([]);
          setUploadProgress(IDLE_UPLOAD_PROGRESS);
          await fetchList('pyq_paper', '');
          showSuccess(
            t(
              lang,
              `Asli Paper photo upload ho gayi! (Total: ${data.photo_urls?.length || 0} pages)`,
              `Real paper photos uploaded! (Total: ${data.photo_urls?.length || 0} pages)`
            )
          );
        } else {
          if (!newPyqCode.trim()) throw new Error(t(lang, 'कृपया Paper Code दर्ज करें (जैसे 822 (AB))।', 'Please enter the Paper Code (e.g. 822 (AB)).'));
          await apiRequest('/api/admin/upmsp-papers', {
            method: 'POST',
            body: JSON.stringify({
              year: Number(newPyqYear),
              subject: subjectId,
              paper_code: newPyqCode.trim(),
              set_label: newPyqSet.trim() || 'Set A',
              total_marks: Number(newPyqMarks) || 70,
              is_premium: isPremium ? 1 : 0,
              answer_key: newPyqAnswerKey.trim(),
            }),
          });
          setNewPyqCode('');
          setNewPyqAnswerKey('');
          await fetchList('pyq_paper', '');
          showSuccess(t(lang, 'Naya PYQ Paper ADD ho gaya!', 'New PYQ Paper added!'));
        }
      } else if (itemType === 'mcq') {
        if (!mcqQ.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) {
          throw new Error(t(lang, 'कृपया प्रश्न और चारों विकल्प (A, B, C, D) लिखें।', 'Please enter the question and all four options (A, B, C, D).'));
        }
        await apiRequest('/api/admin/mcqs', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            chapter_id: chapterId ? Number(chapterId) : null,
            question_hi: mcqQ.trim(),
            question_en: mcqQ.trim(),
            option_a_hi: optA.trim(),
            option_b_hi: optB.trim(),
            option_c_hi: optC.trim(),
            option_d_hi: optD.trim(),
            option_a_en: optA.trim(),
            option_b_en: optB.trim(),
            option_c_en: optC.trim(),
            option_d_en: optD.trim(),
            correct_option: correctOpt,
            explanation_hi: mcqExp.trim(),
            explanation_en: mcqExp.trim(),
            is_premium: isPremium ? 1 : 0,
            published: 1,
          }),
        });
        setMcqQ('');
        setOptA('');
        setOptB('');
        setOptC('');
        setOptD('');
        setMcqExp('');
        showSuccess(t(lang, 'Naya MCQ Question ADD ho gaya!', 'New MCQ Question added!'));
      } else if (itemType === 'material') {
        if (!matTitle.trim()) throw new Error(t(lang, 'कृपया शीर्षक (Title) लिखें।', 'Please enter a title.'));
        await apiRequest('/api/admin/materials', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            chapter_id: chapterId ? Number(chapterId) : null,
            category: matCategory,
            title_hi: matTitle.trim(),
            title_en: matTitle.trim(),
            content_hi: matContent.trim(),
            content_en: matContent.trim(),
            answer_hi: matAnswer.trim(),
            answer_en: matAnswer.trim(),
            is_premium: isPremium ? 1 : 0,
            published: 1,
          }),
        });
        setMatTitle('');
        setMatContent('');
        setMatAnswer('');
        showSuccess(t(lang, 'Notes / Study Material ADD ho gaya!', 'Notes / Study Material added!'));
      } else if (itemType === 'chapter') {
        if (!chTitle.trim()) throw new Error(t(lang, 'कृपया अध्याय का नाम लिखें।', 'Please enter a chapter name.'));
        const unitLabel = chUnit.trim() || 'इकाई 1';
        const chNum = Number(chNumber) || 1;
        const sqlRes = await apiRequest<{ id?: number }>('/api/admin/chapters', {
          method: 'POST',
          body: JSON.stringify({
            subject_id: subjectId,
            unit_hi: unitLabel,
            unit_en: unitLabel,
            chapter_number: chNum,
            title_hi: chTitle.trim(),
            title_en: chTitle.trim(),
            is_premium: 1,
            from_quick_box: true,
          }),
        });
        const createdId = sqlRes?.id ? Number(sqlRes.id) : Date.now();
        if (isCurrentUserOwnerAdminFirebase()) {
          void saveChapterDirectlyToFirestore(createdId, {
            subject_id: subjectId,
            unit_hi: unitLabel,
            unit_en: unitLabel,
            chapter_number: chNum,
            title_hi: chTitle.trim(),
            title_en: chTitle.trim(),
          }).catch(() => {});
        }
        setChTitle('');
        showSuccess(t(lang, 'Save Ho Gaya! Naya Chapter Save ho gaya!', 'Saved! New Chapter saved!'));
      } else if (itemType === 'mock_test') {
        if (!mockTitle.trim()) {
          throw new Error(t(lang, 'कृपया Mock Test का नाम लिखें।', 'Please enter a mock test title.'));
        }
        await apiRequest('/api/admin/online-tests', {
          method: 'POST',
          body: JSON.stringify({
            title: mockTitle.trim(),
            description: mockDesc.trim(),
            subject: mockSubject,
            category: mockCategory,
            difficulty: 'medium',
            duration_minutes: Math.max(1, Number(mockDuration) || 30),
            total_marks: Math.max(1, Number(mockMarks) || 20),
            published: 1,
            is_premium: isPremium ? 1 : 0,
            verified: 1,
          }),
        });
        setMockTitle('');
        setMockDesc('');
        showSuccess(t(lang, 'Class 10 Mock Test ADD ho gaya!', 'Class 10 Mock Test added!'));
      }

      onDataChanged();
    } catch (err: any) {
      setStatusMsg('');
      const isPdfFlow = itemType === 'custom' && customMediaTab === 'pdf';
      const raw = err?.message || '';
      if (isPdfFlow) {
        setUploadProgress((prev) => ({
          ...prev,
          status: 'error',
          error: 'Upload Fail - Dobara Try Karo',
        }));
        setErrorMsg('Upload Fail - Dobara Try Karo');
      } else {
        setErrorMsg(
          raw.includes('Upload Fail')
            ? raw
            : t(
                lang,
                `Upload Fail - Dobara Try Karo${raw ? ` (${raw})` : ''}`,
                `Upload Failed - Please Try Again${raw ? ` (${raw})` : ''}`
              )
        );
      }
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id: number) => {
    if (mode !== 'delete') return;
    setDeletingId(id);
    setErrorMsg('');
    try {
      if (itemType === 'custom') {
        const targetRow = listItems.find((x) => x.id === id);
        if (targetRow?.supabase_pdf_id != null) {
          await deletePdfRecordFromSupabase({
            id: targetRow.supabase_pdf_id,
            file_url: targetRow.file_url,
            storage_path: targetRow.storage_path,
          });
        } else {
          await apiRequest(`/api/admin/quick-items/${id}`, { method: 'DELETE' });
          if (isCurrentUserOwnerAdminFirebase()) {
            await deleteQuickItemFromFirestore(id).catch(() => {});
            await markItemDeletedInFirestore('quick_item', id).catch(() => {});
          }
        }
        onQuickItemDeleted?.(id);
      } else if (itemType === 'announcement') {
        await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteAnnouncementFromFirestoreLive(id).catch(() => {});
          await markItemDeletedInFirestore('announcement', id).catch(() => {});
        }
      } else if (itemType === 'chapter') {
        await apiRequest(`/api/admin/chapters/${id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteChapterFromFirestore(id).catch(() => {});
          await markItemDeletedInFirestore('chapter', id).catch(() => {});
        }
      } else {
        const endpointMap: Record<Exclude<QuickItemType, 'custom' | 'announcement' | 'chapter'>, string> = {
          pyq_paper: `/api/admin/upmsp-papers/${id}`,
          mcq: `/api/admin/mcqs/${id}`,
          material: `/api/admin/materials/${id}`,
          mock_test: `/api/admin/online-tests/${id}`,
        };
        await apiRequest(endpointMap[itemType], { method: 'DELETE' });
      }
      setConfirmDeleteId(null);
      setListItems((prev) => prev.filter((x) => x.id !== id));
      if (itemType === 'pyq_paper') {
        setPyqPapers((prev) => prev.filter((x) => x.id !== id));
      }
      showSuccess(t(lang, 'Item safely DELETE ho gaya!', 'Item deleted safely!'));
      onDataChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'Delete करने में समस्या आई।', 'Failed to delete item.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteMyUpload = async (row: MyUploadRow) => {
    setDeletingMyUploadKey(row.key);
    setErrorMsg('');
    try {
      if (row.supabase_pdf_id != null) {
        await deletePdfRecordFromSupabase({
          id: row.supabase_pdf_id,
          file_url: row.file_url,
          storage_path: row.storage_path,
        });
        if (row.type === 'custom') {
          onQuickItemDeleted?.(row.id);
        }
      } else if (row.type === 'custom') {
        await apiRequest(`/api/admin/quick-items/${row.id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteQuickItemFromFirestore(row.id).catch(() => {});
          await markItemDeletedInFirestore('quick_item', row.id).catch(() => {});
        }
        onQuickItemDeleted?.(row.id);
      } else if (row.type === 'announcement') {
        await apiRequest(`/api/admin/announcements/${row.id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteAnnouncementFromFirestoreLive(row.id).catch(() => {});
          await markItemDeletedInFirestore('announcement', row.id).catch(() => {});
        }
      } else if (row.type === 'chapter') {
        await apiRequest(`/api/admin/chapters/${row.id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteChapterFromFirestore(row.id).catch(() => {});
          await markItemDeletedInFirestore('chapter', row.id).catch(() => {});
        }
      } else if (row.type === 'cms_pdf') {
        await apiRequest(`/api/admin/pdfs/${row.id}`, { method: 'DELETE' });
        if (isCurrentUserOwnerAdminFirebase()) {
          await deleteCmsPdfFromFirestore(row.id).catch(() => {});
          await markItemDeletedInFirestore('cms_pdf', row.id).catch(() => {});
        }
      } else {
        const endpointMap: Record<'pyq_paper' | 'mcq' | 'material' | 'mock_test', string> = {
          pyq_paper: `/api/admin/upmsp-papers/${row.id}`,
          mcq: `/api/admin/mcqs/${row.id}`,
          material: `/api/admin/materials/${row.id}`,
          mock_test: `/api/admin/online-tests/${row.id}`,
        };
        await apiRequest(endpointMap[row.type], { method: 'DELETE' });
      }
      setConfirmMyUploadKey(null);
      setMyUploads((prev) => prev.filter((item) => item.key !== row.key));
      showSuccess(t(lang, 'Upload safely DELETE ho gaya!', 'Upload deleted safely!'));
      onDataChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'Delete करने में समस्या आई।', 'Failed to delete upload.'));
    } finally {
      setDeletingMyUploadKey(null);
    }
  };

  const handleClearPaperPhotos = async (paperId: number) => {
    setDeletingId(paperId);
    setErrorMsg('');
    try {
      await apiRequest(`/api/admin/upmsp-papers/${paperId}/photos`, { method: 'DELETE' });
      await fetchList('pyq_paper', searchQuery);
      showSuccess(t(lang, 'Paper ki photos hata di gayi hain!', 'Paper photos removed!'));
      onDataChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || t(lang, 'Photos हटाने में समस्या आई।', 'Failed to remove photos.'));
    } finally {
      setDeletingId(null);
    }
  };

  const visibleMyUploads = myUploads.filter((row) => {
    if (myUploadsFilter !== 'all' && row.type !== myUploadsFilter) return false;
    const q = myUploadsSearch.trim().toLowerCase();
    if (!q) return true;
    const typeLabel = MY_UPLOAD_LABELS[row.type].hi.toLowerCase();
    return (
      row.title.toLowerCase().includes(q) ||
      row.subtitle.toLowerCase().includes(q) ||
      typeLabel.includes(q)
    );
  });

  return (
    <section className="rounded-2xl border-2 border-[#D9A93E]/60 bg-gradient-to-br from-[#0B1830] via-[#09152B] to-[#071124] shadow-xl">
      {/* Header Bar */}
      {compactBar ? (
        <div className="flex flex-col gap-2.5 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#F6DC8C]">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#E8BE59]" />
            <span>
              {barLabel || t(lang, 'Class 10th — ADD / DELETE', 'Class 10th — ADD / DELETE')}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:w-auto sm:min-w-[280px]">
            <button
              type="button"
              onClick={() => {
                setItemType(defaultItemType);
                setErrorMsg('');
                setConfirmDeleteId(null);
                if (expanded && mode === 'add') {
                  setExpanded(false);
                } else {
                  setMode('add');
                  setExpanded(true);
                }
              }}
              className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors ${
                expanded && mode === 'add'
                  ? 'bg-emerald-500 text-[#051410]'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              <Plus className="h-4 w-4" />
              <span>ADD KARO</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setItemType(defaultItemType);
                setErrorMsg('');
                setConfirmDeleteId(null);
                if (expanded && mode === 'delete') {
                  setExpanded(false);
                } else {
                  setMode('delete');
                  setExpanded(true);
                }
              }}
              className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors ${
                expanded && mode === 'delete'
                  ? 'bg-rose-600 text-white ring-2 ring-rose-300'
                  : 'bg-rose-600 text-white hover:bg-rose-500'
              }`}
            >
              <Trash2 className="h-4 w-4" />
              <span>DELETE KARO</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-6"
        >
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D9A93E] text-[#071124]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-[#F6DC8C] sm:text-base">
                {t(lang, 'Admin Quick Add / Delete Box (सिर्फ आपको दिखता है)', 'Admin Quick Add / Delete Box (Visible only to you)')}
              </h2>
              <p className="text-[11px] text-[#C7C4B8]">
                {t(
                  lang,
                  'यहीं से कुछ भी ADD करें या DELETE करें — Card, Notice, PYQ Photo, MCQ, Notes, Mock Test, Chapter',
                  'Add or delete anything right here — Cards, Notices, PYQ Photos, MCQs, Notes, Mock Tests, Chapters'
                )}
              </p>
            </div>
          </div>
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#F6DC8C]">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </button>
      )}

      {expanded && (
        <div className="space-y-4 border-t border-[#1E3766] p-4 sm:p-6">
          {/* Top Button inside Admin Quick Add / Delete Box */}
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setConfirmDeleteId(null);
              setConfirmMyUploadKey(null);
              if (mode === 'my_uploads') {
                void fetchMyUploads();
              } else {
                setMode('my_uploads');
              }
            }}
            className={`inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-4 text-sm font-extrabold transition-colors ${
              mode === 'my_uploads'
                ? 'border-[#E8BE59] bg-[#D9A93E] text-[#071124]'
                : 'border-[#D9A93E]/70 bg-[#14284C] text-[#F6DC8C] hover:bg-[#1B3461]'
            }`}
          >
            <List className="h-4 w-4 shrink-0" />
            <span>Mere Uploads Dekho</span>
          </button>

          {/* Top Switch: ADD KARO / DELETE KARO + Section Selector */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="grid grid-cols-2 gap-2.5 sm:max-w-sm">
              <button
                type="button"
                onClick={() => {
                  setMode('add');
                  setErrorMsg('');
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors sm:text-sm ${
                  mode === 'add'
                    ? 'bg-emerald-500 text-[#051410]'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                <Plus className="h-4 w-4" />
                <span>ADD KARO</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('delete');
                  setErrorMsg('');
                  setConfirmDeleteId(null);
                }}
                className={`inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition-colors sm:text-sm ${
                  mode === 'delete'
                    ? 'bg-rose-600 text-white'
                    : 'border border-[#1E3766] bg-[#071124] text-[#C7C4B8] hover:text-white'
                }`}
              >
                <Trash2 className="h-4 w-4" />
                <span>DELETE KARO</span>
              </button>
            </div>

            <div className="flex flex-1 items-center gap-2 md:max-w-md">
              <label htmlFor="quick-box-type" className="shrink-0 text-xs font-bold text-[#F6DC8C]">
                Section:
              </label>
              <select
                id="quick-box-type"
                value={itemType}
                onChange={(e) => {
                  setItemType(e.target.value as QuickItemType);
                  setErrorMsg('');
                  setConfirmDeleteId(null);
                  setSearchQuery('');
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#D9A93E]/50 bg-[#071124] px-3 text-xs font-semibold text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none sm:text-sm"
              >
                {TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {lang === 'hi' ? opt.labelHi : opt.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Feedback messages */}
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-2.5 text-xs font-bold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-2.5 text-xs font-bold text-rose-200">
              <div className="flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button type="button" onClick={() => setErrorMsg('')} aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {/google|owner admin|login/i.test(errorMsg) && (
                <button
                  type="button"
                  disabled={googleLinking}
                  onClick={() => void handleInlineGoogleLogin()}
                  className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-4 py-2 text-xs font-extrabold text-[#071124] shadow hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  {googleLinking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {googleLinking
                      ? t(lang, 'Login ho raha hai...', 'Signing in...')
                      : t(
                          lang,
                          `Google se Login Karo (${OWNER_ADMIN_EMAIL})`,
                          `Sign in with Google (${OWNER_ADMIN_EMAIL})`
                        )}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* ======================== ADD MODE ======================== */}
          {mode === 'add' && (
            <form onSubmit={handleAddSubmit} className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124]/80 p-4">
              {itemType === 'custom' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder={t(lang, 'Title / Heading (जैसे: 2026 Maths Paper Aa Gaya!)', 'Title / Heading (e.g. 2026 Maths Paper is Live!)')}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={customSection}
                      onChange={(e) => setCustomSection(e.target.value)}
                      placeholder={t(lang, 'Tag (जैसे: नया अपडेट / जरूरी सूचना)', 'Tag (e.g. New Update / Important Notice)')}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={customDesc}
                    onChange={(e) => setCustomDesc(e.target.value)}
                    placeholder={t(lang, 'Details / Message (Hindi ya English me likhein)...', 'Details / Message (write in Hindi or English)...')}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      value={customBtnLabel}
                      onChange={(e) => setCustomBtnLabel(e.target.value)}
                      placeholder={t(lang, 'Button Text (khali chhodne par "PDF Kholo" dikhega)', 'Button Text (defaults to "PDF Kholo")')}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={customTargetUrl}
                      onChange={(e) => setCustomTargetUrl(e.target.value)}
                      placeholder="Link URL (optional, https://...)"
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                    />
                    <div className="flex flex-col gap-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomMediaTab('photo')}
                          className={`inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition-colors ${
                            customMediaTab === 'photo'
                              ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                              : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                          }`}
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomMediaTab('pdf')}
                          className={`inline-flex min-h-[30px] items-center justify-center gap-1 rounded-lg border text-[11px] font-bold transition-colors ${
                            customMediaTab === 'pdf'
                              ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                              : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </button>
                      </div>
                      {customMediaTab === 'photo' ? (
                        <label className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/50 bg-[#0B1830] px-3 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]">
                          <ImagePlus className="h-4 w-4 shrink-0" />
                          <span className="truncate">{customImage ? customImage.name : t(lang, 'Photo Jodein (optional)', 'Attach Photo (optional)')}</span>
                          <input
                            ref={photoInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => setCustomImage(e.target.files?.[0] || null)}
                            className="hidden"
                          />
                        </label>
                      ) : (
                        <label className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/50 bg-[#0B1830] px-3 text-xs font-semibold text-[#F6DC8C] hover:border-[#D9A93E]">
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="truncate">{customPdf ? customPdf.name : t(lang, 'PDF Jodein (.pdf)', 'Attach PDF (.pdf)')}</span>
                          <input
                            ref={pdfInputRef}
                            type="file"
                            accept=".pdf,application/pdf"
                            onChange={(e) => {
                              const picked = e.target.files?.[0] || null;
                              if (picked && !picked.name.toLowerCase().endsWith('.pdf') && picked.type !== 'application/pdf') {
                                setErrorMsg(t(lang, 'PDF Upload Fail Hua - कृपया केवल .pdf फाइल चुनें।', 'PDF upload failed — please select only a .pdf file.'));
                                e.target.value = '';
                                return;
                              }
                              setErrorMsg('');
                              setCustomPdf(picked);
                            }}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </>
              )}

              {itemType === 'announcement' && (
                <>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder={t(lang, 'सूचना का शीर्षक (Title)...', 'Announcement Title...')}
                    className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    value={annMsg}
                    onChange={(e) => setAnnMsg(e.target.value)}
                    placeholder={t(lang, 'सूचना का पूरा संदेश (Message)...', 'Full Announcement Message...')}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-sm text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none"
                  />
                </>
              )}

              {itemType === 'pyq_paper' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPyqMode('upload_photos')}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        pyqMode === 'upload_photos'
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8]'
                      }`}
                    >
                      {t(lang, 'Asli Paper Photo Upload Karo', 'Upload Real Paper Photos')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPyqMode('new_paper')}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                        pyqMode === 'new_paper'
                          ? 'border-[#D9A93E] bg-[#D9A93E] text-[#071124]'
                          : 'border-[#1E3766] bg-[#0B1830] text-[#C7C4B8]'
                      }`}
                    >
                      {t(lang, 'Naya Paper Entry Banao', 'Create New Paper Entry')}
                    </button>
                  </div>

                  {pyqMode === 'upload_photos' ? (
                    <>
                      <select
                        value={selectedPaperId}
                        onChange={(e) => setSelectedPaperId(e.target.value)}
                        className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] focus:border-[#D9A93E] focus:outline-none sm:text-sm"
                      >
                        {pyqPapers.map((p) => (
                          <option key={p.id} value={String(p.id)}>
                            {`${p.title} — ${p.subtitle}`}
                          </option>
                        ))}
                      </select>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <label className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9A93E]/60 bg-[#0B1830] px-4 text-xs font-bold text-[#F6DC8C] hover:border-[#D9A93E]">
                          <ImagePlus className="h-4 w-4" />
                          <span>
                            {pyqFiles.length > 0
                              ? t(lang, `${pyqFiles.length} Photo chuni gayi hain`, `${pyqFiles.length} photo(s) selected`)
                              : t(lang, 'Gallery se Paper Photos chunein (max 12)', 'Select paper photos from gallery (max 12)')}
                          </span>
                          <input
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            onChange={(e) => setPyqFiles(Array.from(e.target.files || []))}
                            className="hidden"
                          />
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs text-[#C7C4B8]">
                          <input
                            type="checkbox"
                            checked={pyqReplacePhotos}
                            onChange={(e) => setPyqReplacePhotos(e.target.checked)}
                            className="h-4 w-4 accent-[#D9A93E]"
                          />
                          <span>{t(lang, 'Purani photos replace karein', 'Replace existing photos')}</span>
                        </label>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <input
                          type="number"
                          value={newPyqYear}
                          onChange={(e) => setNewPyqYear(e.target.value)}
                          placeholder="Year (2026)"
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]"
                        />
                        <select
                          value={subjectId}
                          onChange={(e) => setSubjectId(e.target.value as SubjectId)}
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {lang === 'hi' ? `${s.name_hi} (${s.name_en})` : s.name_en}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={newPyqCode}
                          onChange={(e) => setNewPyqCode(e.target.value)}
                          placeholder="Code (e.g. 822 (AB))"
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]"
                        />
                        <input
                          type="text"
                          value={newPyqSet}
                          onChange={(e) => setNewPyqSet(e.target.value)}
                          placeholder="Set A"
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <input
                          type="number"
                          value={newPyqMarks}
                          onChange={(e) => setNewPyqMarks(e.target.value)}
                          placeholder="Marks (70)"
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]"
                        />
                        <input
                          type="text"
                          value={newPyqAnswerKey}
                          onChange={(e) => setNewPyqAnswerKey(e.target.value)}
                          placeholder="Answer Key (optional: Q1-B, Q2-A...)"
                          className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8] sm:col-span-2"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-xs text-[#C7C4B8]">
                        <input
                          type="checkbox"
                          checked={isPremium}
                          onChange={(e) => setIsPremium(e.target.checked)}
                          className="h-4 w-4 accent-[#D9A93E]"
                        />
                        <span>Premium Lock (₹49)</span>
                      </label>
                    </>
                  )}
                </div>
              )}

              {itemType === 'mcq' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={subjectId}
                      onChange={(e) => setSubjectId(e.target.value as SubjectId)}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'hi' ? `${s.name_hi} (${s.name_en})` : s.name_en}
                        </option>
                      ))}
                    </select>
                    <select
                      value={chapterId}
                      onChange={(e) => setChapterId(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    >
                      <option value="">{t(lang, '-- Chapter chunein (optional) --', '-- Select Chapter (optional) --')}</option>
                      {chapters.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {`Ch ${c.chapter_number}: ${c.title_hi}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={mcqQ}
                    onChange={(e) => setMcqQ(e.target.value)}
                    placeholder={t(lang, 'Question likhein...', 'Enter question...')}
                    className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-sm text-[#F4F1E8]"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input value={optA} onChange={(e) => setOptA(e.target.value)} placeholder="Option A" className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                    <input value={optB} onChange={(e) => setOptB(e.target.value)} placeholder="Option B" className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                    <input value={optC} onChange={(e) => setOptC(e.target.value)} placeholder="Option C" className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                    <input value={optD} onChange={(e) => setOptD(e.target.value)} placeholder="Option D" className="min-h-[40px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={correctOpt}
                      onChange={(e) => setCorrectOpt(e.target.value as 'A' | 'B' | 'C' | 'D')}
                      className="min-h-[40px] rounded-xl border border-[#D9A93E]/50 bg-[#0B1830] px-3 text-xs font-bold text-[#F6DC8C]"
                    >
                      <option value="A">{t(lang, 'Sahi Answer: A', 'Correct Answer: A')}</option>
                      <option value="B">{t(lang, 'Sahi Answer: B', 'Correct Answer: B')}</option>
                      <option value="C">{t(lang, 'Sahi Answer: C', 'Correct Answer: C')}</option>
                      <option value="D">{t(lang, 'Sahi Answer: D', 'Correct Answer: D')}</option>
                    </select>
                    <input
                      value={mcqExp}
                      onChange={(e) => setMcqExp(e.target.value)}
                      placeholder={t(lang, '1-line Vyakhya (optional)', '1-line Explanation (optional)')}
                      className="min-h-[40px] flex-1 rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    />
                    <label className="inline-flex items-center gap-2 text-xs text-[#C7C4B8]">
                      <input type="checkbox" checked={isPremium} onChange={(e) => setIsPremium(e.target.checked)} className="h-4 w-4 accent-[#D9A93E]" />
                      <span>Premium</span>
                    </label>
                  </div>
                </div>
              )}

              {itemType === 'material' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <select value={subjectId} onChange={(e) => setSubjectId(e.target.value as SubjectId)} className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]">
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>{lang === 'hi' ? `${s.name_hi} (${s.name_en})` : s.name_en}</option>
                      ))}
                    </select>
                    <select value={chapterId} onChange={(e) => setChapterId(e.target.value)} className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]">
                      <option value="">{t(lang, '-- Chapter chunein --', '-- Select Chapter --')}</option>
                      {chapters.map((c) => (
                        <option key={c.id} value={String(c.id)}>{`Ch ${c.chapter_number}: ${c.title_hi}`}</option>
                      ))}
                    </select>
                    <select value={matCategory} onChange={(e) => setMatCategory(e.target.value)} className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]">
                      <option value="note">Notes</option>
                      <option value="important_qa">Important Q&A</option>
                      <option value="short_answer">Short Answer</option>
                      <option value="long_answer">Long Answer</option>
                    </select>
                  </div>
                  <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder={t(lang, 'Title / Question likhein...', 'Enter Title / Question...')} className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]" />
                  <textarea rows={3} value={matContent} onChange={(e) => setMatContent(e.target.value)} placeholder={t(lang, 'Notes / Main Content likhein...', 'Enter Notes / Main Content...')} className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-sm text-[#F4F1E8]" />
                  <textarea rows={2} value={matAnswer} onChange={(e) => setMatAnswer(e.target.value)} placeholder={t(lang, 'Answer (optional, Q&A ke liye)...', 'Answer (optional, for Q&A)...')} className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 py-2 text-sm text-[#F4F1E8]" />
                  <label className="inline-flex items-center gap-2 text-xs text-[#C7C4B8]">
                    <input type="checkbox" checked={isPremium} onChange={(e) => setIsPremium(e.target.checked)} className="h-4 w-4 accent-[#D9A93E]" />
                    <span>Premium Lock (₹49)</span>
                  </label>
                </div>
              )}

              {itemType === 'chapter' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <select value={subjectId} onChange={(e) => setSubjectId(e.target.value as SubjectId)} className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]">
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>{lang === 'hi' ? `${s.name_hi} (${s.name_en})` : s.name_en}</option>
                    ))}
                  </select>
                  <input value={chUnit} onChange={(e) => setChUnit(e.target.value)} placeholder={t(lang, 'Unit (e.g. इकाई 1)', 'Unit (e.g. Unit 1)')} className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                  <input type="number" value={chNumber} onChange={(e) => setChNumber(e.target.value)} placeholder="Ch No." className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]" />
                  <input value={chTitle} onChange={(e) => setChTitle(e.target.value)} placeholder="Chapter Name..." className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]" />
                </div>
              )}

              {itemType === 'mock_test' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      value={mockTitle}
                      onChange={(e) => setMockTitle(e.target.value)}
                      placeholder="Mock Test Title (e.g. Science Full Test 1)..."
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-sm text-[#F4F1E8]"
                    />
                    <select
                      value={mockSubject}
                      onChange={(e) => setMockSubject(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    >
                      <option value="all">Sabhi Subjects (All)</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'hi' ? `${s.name_hi} (${s.name_en})` : s.name_en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <select
                      value={mockCategory}
                      onChange={(e) => setMockCategory(e.target.value as any)}
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    >
                      <option value="full_syllabus">Full Syllabus</option>
                      <option value="subject_wise">Subject Wise</option>
                      <option value="chapter_wise">Chapter Wise</option>
                      <option value="important_questions">Important Q&A</option>
                      <option value="previous_year_practice">PYQ Practice</option>
                      <option value="model_paper">Model Paper</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={mockDuration}
                      onChange={(e) => setMockDuration(e.target.value)}
                      placeholder="Time (minutes)"
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={mockMarks}
                      onChange={(e) => setMockMarks(e.target.value)}
                      placeholder="Total Marks"
                      className="min-h-[42px] rounded-xl border border-[#1E3766] bg-[#0B1830] px-3 text-xs text-[#F4F1E8]"
                    />
                  </div>
                  <textarea
                    value={mockDesc}
                    onChange={(e) => setMockDesc(e.target.value)}
                    rows={2}
                    placeholder="Description (optional)..."
                    className="w-full rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 text-xs text-[#F4F1E8]"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#E8BE59]">
                    <input
                      type="checkbox"
                      checked={isPremium}
                      onChange={(e) => setIsPremium(e.target.checked)}
                      className="h-4 w-4 accent-[#D9A93E]"
                    />
                    <span>Premium Test (₹49 lock)</span>
                  </label>
                </div>
              )}

              <DirectUploadProgress
                state={uploadProgress}
                onRetry={() => {
                  const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
                  void handleAddSubmit(fakeEvent);
                }}
              />

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#D9A93E] px-6 text-sm font-extrabold text-[#071124] hover:bg-[#E8BE59] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>
                    {saving && itemType === 'custom' && customMediaTab === 'pdf'
                      ? 'PDF upload ho raha hai...'
                      : t(lang, 'Save / ADD Karo', 'Save / Add')}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* ======================== DELETE MODE ======================== */}
          {mode === 'delete' && (
            <div className="space-y-3 rounded-xl border border-[#1E3766] bg-[#071124]/80 p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(lang, 'Naam / title likh kar khojein aur 1 click me DELETE karein...', 'Search by name / title and delete in 1 click...')}
                  className="min-h-[42px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none sm:text-sm"
                />
              </div>

              {loadingList ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#C7C4B8]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E8BE59]" />
                  <span>Loading...</span>
                </div>
              ) : listItems.length === 0 ? (
                <p className="py-5 text-center text-xs text-[#959BB0]">
                  {t(lang, 'Is section me abhi koi item nahi mila.', 'No items found in this section yet.')}
                </p>
              ) : (
                <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                  {listItems.map((row) => {
                    const confirming = confirmDeleteId === row.id;
                    return (
                      <div
                        key={row.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#F4F1E8] sm:text-sm">
                            {row.title}
                          </p>
                          <p className="truncate text-[11px] text-[#959BB0]">
                            {`ID #${row.id} · ${row.subtitle || ''}`}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {itemType === 'pyq_paper' && (row.photo_count || 0) > 0 && (
                            <button
                              type="button"
                              disabled={deletingId === row.id}
                              onClick={() => void handleClearPaperPhotos(row.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/40"
                            >
                              <span>{t(lang, 'Sirf Photo Hatao', 'Remove Photos Only')}</span>
                            </button>
                          )}
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingId === row.id}
                                onClick={() => void handleDeleteItem(row.id)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                              >
                                {deletingId === row.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                <span>{t(lang, 'Pakka Delete', 'Confirm Delete')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[34px] rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-[#C7C4B8]"
                              >
                                {t(lang, 'Nahi', 'Cancel')}
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(row.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-900/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ======================== MERE UPLOADS DEKHO (ADMIN ONLY) ======================== */}
          {mode === 'my_uploads' && (
            <div className="space-y-3 rounded-xl border border-[#D9A93E]/45 bg-[#071124]/85 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#F6DC8C]">
                    Mere Uploads ({visibleMyUploads.length})
                  </h3>
                  <p className="text-[11px] text-[#959BB0]">
                    Sirf Admin ko dikhne wali list — har upload ke saamne Title, Date aur DELETE button.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={myUploadsLoading}
                  onClick={() => void fetchMyUploads()}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#1E3766] bg-[#0B1830] px-3 text-[11px] font-bold text-[#F6DC8C] hover:border-[#D9A93E] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${myUploadsLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setMyUploadsFilter('all')}
                  className={`min-h-[30px] cursor-pointer rounded-lg px-2.5 text-[11px] font-bold ${
                    myUploadsFilter === 'all'
                      ? 'bg-[#D9A93E] text-[#071124]'
                      : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                  }`}
                >
                  Sabhi ({myUploads.length})
                </button>
                {MY_UPLOAD_ORDER.map((cat) => {
                  const count = myUploads.filter((u) => u.type === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMyUploadsFilter(cat)}
                      className={`min-h-[30px] cursor-pointer rounded-lg px-2.5 text-[11px] font-bold ${
                        myUploadsFilter === cat
                          ? 'bg-[#D9A93E] text-[#071124]'
                          : 'border border-[#1E3766] bg-[#0B1830] text-[#C7C4B8] hover:text-white'
                      }`}
                    >
                      {`${MY_UPLOAD_LABELS[cat].hi} (${count})`}
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#959BB0]" />
                <input
                  type="search"
                  value={myUploadsSearch}
                  onChange={(e) => setMyUploadsSearch(e.target.value)}
                  placeholder="Title ya type se khojein..."
                  className="min-h-[40px] w-full rounded-xl border border-[#1E3766] bg-[#0B1830] pl-9 pr-3 text-xs text-[#F4F1E8] placeholder:text-[#6E7790] focus:border-[#D9A93E] focus:outline-none sm:text-sm"
                />
              </div>

              {myUploadsLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#C7C4B8]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#E8BE59]" />
                  <span>Uploads list load ho rahi hai...</span>
                </div>
              ) : visibleMyUploads.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#959BB0]">
                  Is filter me abhi koi upload nahi mila.
                </p>
              ) : (
                <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                  {visibleMyUploads.map((row) => {
                    const confirming = confirmMyUploadKey === row.key;
                    const deleting = deletingMyUploadKey === row.key;
                    return (
                      <div
                        key={row.key}
                        className="flex flex-col gap-2 rounded-xl border border-[#1E3766] bg-[#0B1830] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-bold text-[#E8BE59]">
                              {MY_UPLOAD_LABELS[row.type].hi}
                            </span>
                            <span className="text-[#6E7790]">·</span>
                            <span className="font-mono-tabular text-[#C7C4B8]">
                              {formatUploadDate(row.created_at, lang)}
                            </span>
                          </div>
                          <p className="break-words text-xs font-bold text-[#F4F1E8] sm:text-sm">
                            {row.title}
                          </p>
                          {row.subtitle && (
                            <p className="truncate text-[11px] text-[#959BB0]">{row.subtitle}</p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {confirming ? (
                            <>
                              <button
                                type="button"
                                disabled={deleting}
                                onClick={() => void handleDeleteMyUpload(row)}
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                              >
                                {deleting ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                                <span>Pakka Delete</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmMyUploadKey(null)}
                                className="min-h-[34px] cursor-pointer rounded-lg border border-[#1E3766] bg-[#071124] px-2.5 text-[11px] font-semibold text-[#C7C4B8]"
                              >
                                Nahi
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmMyUploadKey(row.key)}
                              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 text-[11px] font-bold text-rose-200 hover:bg-rose-900/50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>DELETE</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
