import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementItem,
  AnnouncementPriority,
  ChapterItem,
  CmsPdfContentType,
  CmsPdfItem,
  PyqQuestionItem,
  PyqQuestionType,
  SubjectDbRecord,
  SubjectId,
  UserProfile,
} from '../types.ts';
import { ensureAdminDocInFirestore } from './firestoreSync.ts';

export const OWNER_ADMIN_EMAIL = 'riteshvermar67@gmail.com';

export interface FirestoreQuickCardItem {
  id: number;
  firestoreDocId: string;
  title: string;
  description: string;
  section_label: string;
  button_label: string;
  target_url: string;
  image_url: string;
  pdf_url: string;
  pdf_name: string;
  media_type: 'image' | 'pdf';
  is_premium: number;
  published: number;
  created_at: string;
}

export type DeletableContentType = 'subject' | 'chapter' | 'announcement' | 'cms_pdf' | 'quick_item' | 'pyq';

export function isOwnerAdminUser(user: UserProfile | null | undefined): boolean {
  if (!user || user.role !== 'admin') return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (!email) return false;
  if (email === 'admin@upboardtopper.local') return true;
  return email === OWNER_ADMIN_EMAIL;
}

function clamp(raw: unknown, max: number, fallback = ''): string {
  const s = String(raw ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

function sanitizeSafeUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('/assets/') || s.startsWith('/api/')) {
    return s.slice(0, 1500);
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 1500);
    }
  } catch {
    return '';
  }
  return '';
}

function sanitizeSafeImageUrl(raw: unknown): string {
  const s = sanitizeSafeUrl(raw);
  return s.length <= 1000 ? s : '';
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as any).toDate === 'function') {
    try {
      return (val as any).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

function parseNumericSuffix(docId: string, fallback = 0): number {
  const match = String(docId || '').match(/(\d+)$/);
  if (match) {
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return fallback;
}

export function isCurrentUserOwnerAdminFirebase(): boolean {
  const u = auth.currentUser;
  if (!u || !u.emailVerified || !u.email) return false;
  return u.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

/**
 * Verifies the Owner Admin is signed in via Google Auth and ensures their /admins/{uid}
 * registry document exists so Firestore security rules authorize writes cleanly.
 */
export async function requireOwnerAdminFirebaseUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) {
    throw new Error(
      'Save Nahi Hua: कृपया पहले Google से Owner Admin Login करें (riteshvermar67@gmail.com)।'
    );
  }
  if (user.email.trim().toLowerCase() !== OWNER_ADMIN_EMAIL) {
    throw new Error(
      'Permission Denied: केवल Owner Admin (Google Login) ही ADD / DELETE कर सकते हैं।'
    );
  }
  await ensureAdminDocInFirestore(user);
}

// ============================================================================
// 1. FRONT PAGE CARDS (/quickItems + /quickItems/{id}/private/media)
// ============================================================================

export async function createQuickItemInFirestore(input: {
  title: string;
  description?: string;
  section_label?: string;
  button_label?: string;
  target_url?: string;
  image_url?: string;
  pdf_url?: string;
  pdf_name?: string;
  media_type?: 'image' | 'pdf';
  is_premium?: boolean | number;
}): Promise<FirestoreQuickCardItem> {
  await requireOwnerAdminFirebaseUser();

  const numericId = Date.now();
  const docId = `qi_${numericId}`;
  const title = clamp(input.title, 180);
  if (title.length < 2) {
    throw new Error('कृपया शीर्षक (Title) लिखें।');
  }
  const description = clamp(input.description, 2000);
  const sectionLabel = clamp(input.section_label || 'नया अपडेट', 60, 'नया अपडेट');
  const imageUrl = sanitizeSafeImageUrl(input.image_url);
  const pdfUrl = sanitizeSafeUrl(input.pdf_url);
  const targetUrl = sanitizeSafeUrl(input.target_url);
  const pdfName = clamp(input.pdf_name, 250);
  const mediaType: 'image' | 'pdf' =
    input.media_type === 'pdf' || Boolean(pdfUrl) || Boolean(pdfName) ? 'pdf' : 'image';
  const rawBtnLabel = clamp(input.button_label, 60);
  const buttonLabel = rawBtnLabel || (mediaType === 'pdf' || !targetUrl ? 'PDF Kholo' : '');
  const isPremiumNum = input.is_premium === 0 || input.is_premium === false ? 0 : 1;

  const parentPath = `quickItems/${docId}`;
  const mediaPath = `quickItems/${docId}/private/media`;

  try {
    await setDoc(doc(db, 'quickItems', docId), {
      localId: numericId,
      title,
      description,
      sectionLabel,
      buttonLabel,
      imageUrl,
      pdfName,
      mediaType,
      isPremium: isPremiumNum,
      published: 1,
      createdBy: 'MR, RITESH BABU',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, parentPath);
  }

  try {
    await setDoc(doc(db, 'quickItems', docId, 'private', 'media'), {
      pdfUrl,
      targetUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, mediaPath);
  }

  return {
    id: numericId,
    firestoreDocId: docId,
    title,
    description,
    section_label: sectionLabel,
    button_label: buttonLabel,
    target_url: targetUrl,
    image_url: imageUrl,
    pdf_url: pdfUrl,
    pdf_name: pdfName,
    media_type: mediaType,
    is_premium: isPremiumNum,
    published: 1,
    created_at: new Date().toISOString(),
  };
}

export async function deleteQuickItemFromFirestore(idOrDocId: number | string): Promise<void> {
  await requireOwnerAdminFirebaseUser();
  const str = String(idOrDocId || '').trim();
  const docId = str.startsWith('qi_') ? str : `qi_${str}`;
  const parentPath = `quickItems/${docId}`;

  try {
    await deleteDoc(doc(db, 'quickItems', docId, 'private', 'media')).catch(() => {});
    await deleteDoc(doc(db, 'quickItems', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, parentPath);
  }
}

export async function fetchQuickItemMediaFromFirestore(
  firestoreDocId: string
): Promise<{ pdf_url: string; target_url: string }> {
  if (!firestoreDocId) return { pdf_url: '', target_url: '' };
  try {
    const snap = await getDoc(doc(db, 'quickItems', firestoreDocId, 'private', 'media'));
    if (!snap.exists()) return { pdf_url: '', target_url: '' };
    const data = snap.data() as Record<string, unknown>;
    return {
      pdf_url: typeof data.pdfUrl === 'string' ? data.pdfUrl : '',
      target_url: typeof data.targetUrl === 'string' ? data.targetUrl : '',
    };
  } catch {
    return { pdf_url: '', target_url: '' };
  }
}

export async function listQuickItemsForAdminFromFirestore(
  search = ''
): Promise<FirestoreQuickCardItem[]> {
  await requireOwnerAdminFirebaseUser();
  const path = 'quickItems';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const q = search.trim().toLowerCase();
    const items = snap.docs
      .map((d) => mapQuickDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.section_label.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function mapQuickDoc(docId: string, data: Record<string, unknown>): FirestoreQuickCardItem {
  const numericId =
    typeof data.localId === 'number' && Number.isFinite(data.localId)
      ? data.localId
      : parseNumericSuffix(docId, 0);
  const mediaType: 'image' | 'pdf' =
    data.mediaType === 'pdf' || Boolean(String(data.pdfName || '').trim()) ? 'pdf' : 'image';
  const rawBtn = String(data.buttonLabel || '').trim();
  return {
    id: numericId,
    firestoreDocId: docId,
    title: String(data.title || ''),
    description: String(data.description || ''),
    section_label: String(data.sectionLabel || 'नया अपडेट'),
    button_label: rawBtn || 'PDF Kholo',
    target_url: '',
    image_url: String(data.imageUrl || ''),
    pdf_url: '',
    pdf_name: String(data.pdfName || ''),
    media_type: mediaType,
    is_premium: Number(data.isPremium) === 0 ? 0 : 1,
    published: Number(data.published) === 0 ? 0 : 1,
    created_at: tsToIso(data.createdAt || data.updatedAt),
  };
}

export function subscribeQuickItemsFromFirestore(
  canAccessPremium: boolean,
  onItems: (items: FirestoreQuickCardItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'quickItems';
  const q = query(collection(db, path), where('published', '==', 1), limit(60));
  return onSnapshot(
    q,
    async (snap) => {
      const base = snap.docs
        .map((d) => mapQuickDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      // Hydrate protected media URLs ONLY for Admin / Premium users or Free cards
      const enriched = await Promise.all(
        base.map(async (item) => {
          if (canAccessPremium || item.is_premium === 0) {
            const media = await fetchQuickItemMediaFromFirestore(item.firestoreDocId);
            return { ...item, pdf_url: media.pdf_url, target_url: media.target_url };
          }
          return item;
        })
      );
      onItems(enriched);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('[Firestore quickItems listener]', error);
    }
  );
}

// ============================================================================
// 2. ANNOUNCEMENTS / NOTICES (/announcements)
// ============================================================================

export interface AnnouncementWriteInput {
  title_hi: string;
  title_en?: string;
  message_hi: string;
  message_en?: string;
  priority?: AnnouncementPriority;
  target_audience?: AnnouncementAudience;
  category?: AnnouncementCategory;
  action_tab?: string;
  subject_id?: string;
  published?: boolean;
  created_by?: string;
}

function mapAnnouncementDoc(docId: string, data: Record<string, unknown>): AnnouncementItem & { firestoreDocId: string } {
  const numericId = parseNumericSuffix(docId, 0);
  const priority =
    data.priority === 'exam_alert' || data.priority === 'important' ? data.priority : 'info';
  const targetAudience =
    data.targetAudience === 'free' || data.targetAudience === 'premium' ? data.targetAudience : 'all';
  const rawCat = String(data.category || 'announcement');
  const category = ['announcement', 'new_chapter', 'new_notes', 'exam_reminder', 'test_reminder'].includes(rawCat)
    ? (rawCat as AnnouncementCategory)
    : 'announcement';
  const iso = tsToIso(data.updatedAt);
  return {
    id: numericId,
    firestoreDocId: docId,
    title_hi: String(data.titleHi || ''),
    title_en: String(data.titleEn || data.titleHi || ''),
    message_hi: String(data.messageHi || ''),
    message_en: String(data.messageEn || data.messageHi || ''),
    priority,
    target_audience: targetAudience,
    category,
    action_tab: typeof data.actionTab === 'string' ? data.actionTab : '',
    subject_id: typeof data.subjectId === 'string' ? data.subjectId : '',
    published: data.published === false ? 0 : 1,
    created_by: String(data.createdBy || 'MR, RITESH BABU'),
    created_at: iso,
    updated_at: iso,
  };
}

export async function createAnnouncementInFirestore(
  input: AnnouncementWriteInput
): Promise<AnnouncementItem> {
  await requireOwnerAdminFirebaseUser();
  const id = Date.now();
  const docId = `ann_${id}`;
  const path = `announcements/${docId}`;
  const titleHi = clamp(input.title_hi, 200);
  const messageHi = clamp(input.message_hi, 3000);
  if (titleHi.length < 2 || messageHi.length < 3) {
    throw new Error('कृपया सूचना का शीर्षक और संदेश दर्ज करें।');
  }
  const payload: Record<string, unknown> = {
    titleHi,
    titleEn: clamp(input.title_en || titleHi, 200),
    messageHi,
    messageEn: clamp(input.message_en || messageHi, 3000),
    priority: input.priority || 'info',
    targetAudience: input.target_audience || 'all',
    category: input.category || 'announcement',
    published: input.published !== false,
    createdBy: clamp(input.created_by || 'MR, RITESH BABU', 100, 'MR, RITESH BABU'),
    updatedAt: serverTimestamp(),
  };
  if (input.action_tab) payload.actionTab = clamp(input.action_tab, 40);
  if (input.subject_id) payload.subjectId = clamp(input.subject_id, 40);

  try {
    await setDoc(doc(db, 'announcements', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
  return mapAnnouncementDoc(docId, { ...payload, updatedAt: new Date().toISOString() });
}

export async function updateAnnouncementInFirestore(
  idOrDocId: number | string,
  input: AnnouncementWriteInput
): Promise<AnnouncementItem> {
  await requireOwnerAdminFirebaseUser();
  const str = String(idOrDocId || '').trim();
  const docId = str.startsWith('ann_') ? str : `ann_${str}`;
  const path = `announcements/${docId}`;
  const titleHi = clamp(input.title_hi, 200);
  const messageHi = clamp(input.message_hi, 3000);
  const payload: Record<string, unknown> = {
    titleHi,
    titleEn: clamp(input.title_en || titleHi, 200),
    messageHi,
    messageEn: clamp(input.message_en || messageHi, 3000),
    priority: input.priority || 'info',
    targetAudience: input.target_audience || 'all',
    category: input.category || 'announcement',
    published: input.published !== false,
    createdBy: clamp(input.created_by || 'MR, RITESH BABU', 100, 'MR, RITESH BABU'),
    updatedAt: serverTimestamp(),
  };
  if (input.action_tab) payload.actionTab = clamp(input.action_tab, 40);
  if (input.subject_id) payload.subjectId = clamp(input.subject_id, 40);

  try {
    await setDoc(doc(db, 'announcements', docId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return mapAnnouncementDoc(docId, { ...payload, updatedAt: new Date().toISOString() });
}

export async function deleteAnnouncementFromFirestoreLive(idOrDocId: number | string): Promise<void> {
  await requireOwnerAdminFirebaseUser();
  const str = String(idOrDocId || '').trim();
  const docId = str.startsWith('ann_') ? str : `ann_${str}`;
  const path = `announcements/${docId}`;
  try {
    await deleteDoc(doc(db, 'announcements', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAnnouncementsForAdminFromFirestore(search = ''): Promise<AnnouncementItem[]> {
  await requireOwnerAdminFirebaseUser();
  const path = 'announcements';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const q = search.trim().toLowerCase();
    const list = snap.docs
      .map((d) => mapAnnouncementDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime());
    if (!q) return list;
    return list.filter(
      (a) => a.title_hi.toLowerCase().includes(q) || a.message_hi.toLowerCase().includes(q)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAnnouncementsFromFirestore(
  canAccessPremium: boolean,
  onItems: (items: AnnouncementItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'announcements';
  const audiences = canAccessPremium ? ['all', 'free', 'premium'] : ['all', 'free'];
  const q = query(
    collection(db, path),
    where('published', '==', true),
    where('targetAudience', 'in', audiences),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapAnnouncementDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => new Date(b.updated_at || b.created_at || 0).getTime() - new Date(a.updated_at || a.created_at || 0).getTime());
      onItems(list);
    },
    (error) => {
      if (onError) onError(error);
      else console.warn('[Firestore announcements listener]', error);
    }
  );
}

// ============================================================================
// 3. SUBJECTS, CHAPTERS, CMS PDFS & DELETION TOMBSTONES (LIVE SYNC)
// ============================================================================

export async function markItemDeletedInFirestore(
  itemType: DeletableContentType,
  itemId: string | number
): Promise<void> {
  await requireOwnerAdminFirebaseUser();
  const cleanId = String(itemId).trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const key = `${itemType}_${cleanId}`.slice(0, 128);
  const path = `deletedItems/${key}`;
  try {
    await setDoc(doc(db, 'deletedItems', key), {
      itemType,
      itemId: String(itemId).slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeDeletedItemsFromFirestore(
  onKeys: (deletedKeys: Set<string>) => void
): () => void {
  const q = query(collection(db, 'deletedItems'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const next = new Set<string>();
      for (const d of snap.docs) {
        const data = d.data() as { itemType?: string; itemId?: string };
        if (data.itemType && data.itemId) {
          next.add(`${data.itemType}:${data.itemId}`);
        }
      }
      onKeys(next);
    },
    (err) => {
      console.warn('[Firestore deletedItems listener]', err);
    }
  );
}

export async function saveSubjectDirectlyToFirestore(
  subject: Pick<
    SubjectDbRecord,
    | 'id'
    | 'code'
    | 'name_hi'
    | 'name_en'
    | 'tagline_hi'
    | 'tagline_en'
    | 'theory_marks'
    | 'internal_marks'
    | 'book_title_hi'
    | 'book_title_en'
    | 'exam_pattern_hi'
    | 'exam_pattern_en'
  >,
  totalChapters: number
): Promise<void> {
  await requireOwnerAdminFirebaseUser();
  const path = `subjects/${subject.id}`;
  try {
    await setDoc(doc(db, 'subjects', subject.id), {
      id: subject.id,
      code: clamp(subject.code, 20, '000'),
      nameHi: clamp(subject.name_hi, 120, subject.id),
      nameEn: clamp(subject.name_en, 120, subject.id),
      taglineHi: clamp(subject.tagline_hi, 300),
      taglineEn: clamp(subject.tagline_en, 300),
      theoryMarks: Math.max(0, Math.min(100, Math.round(Number(subject.theory_marks) || 70))),
      internalMarks: Math.max(0, Math.min(100, Math.round(Number(subject.internal_marks) || 30))),
      bookTitleHi: clamp(subject.book_title_hi, 300),
      bookTitleEn: clamp(subject.book_title_en, 300),
      examPatternHi: clamp(subject.exam_pattern_hi, 500),
      examPatternEn: clamp(subject.exam_pattern_en, 500),
      session: '2026-27',
      totalChapters: Math.max(0, Math.min(200, Math.round(totalChapters))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveChapterDirectlyToFirestore(
  chapterId: number,
  payload: {
    subject_id: string;
    unit_hi: string;
    unit_en?: string;
    chapter_number: number;
    title_hi: string;
    title_en?: string;
    marks_weightage?: string;
    syllabus_notes_hi?: string;
    syllabus_notes_en?: string;
  }
): Promise<number> {
  await requireOwnerAdminFirebaseUser();
  const safeId = Number.isInteger(chapterId) && chapterId > 0 ? chapterId : Date.now();
  const docId = `ch_${safeId}`;
  const path = `chapters/${docId}`;
  try {
    await setDoc(doc(db, 'chapters', docId), {
      subjectId: payload.subject_id,
      unitHi: clamp(payload.unit_hi, 200, 'इकाई 1'),
      unitEn: clamp(payload.unit_en || payload.unit_hi, 200, 'Unit 1'),
      chapterNumber: Math.max(1, Math.min(200, Number(payload.chapter_number) || 1)),
      titleHi: clamp(payload.title_hi, 250, 'अध्याय'),
      titleEn: clamp(payload.title_en || payload.title_hi, 250, 'Chapter'),
      marksWeightage: clamp(payload.marks_weightage, 80),
      syllabusNotesHi: clamp(payload.syllabus_notes_hi, 2000),
      syllabusNotesEn: clamp(payload.syllabus_notes_en || payload.syllabus_notes_hi, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return safeId;
}

export async function listChaptersForAdminFromFirestore(
  subjectFilter?: string,
  search = ''
): Promise<ChapterItem[]> {
  const snap = await getDocs(query(collection(db, 'chapters'), limit(400)));
  const q = search.trim().toLowerCase();
  return snap.docs
    .map((d) => mapChapterDoc(d.id, d.data() as Record<string, unknown>))
    .filter((c) => (!subjectFilter || c.subject_id === subjectFilter))
    .filter((c) => !q || c.title_hi.toLowerCase().includes(q) || c.title_en.toLowerCase().includes(q))
    .sort((a, b) => a.chapter_number - b.chapter_number);
}

function mapChapterDoc(docId: string, data: Record<string, unknown>): ChapterItem {
  return {
    id: parseNumericSuffix(docId, 0),
    subject_id: String(data.subjectId || 'hindi') as SubjectId,
    unit_hi: String(data.unitHi || ''),
    unit_en: String(data.unitEn || ''),
    chapter_number: Number(data.chapterNumber || 1),
    title_hi: String(data.titleHi || ''),
    title_en: String(data.titleEn || ''),
    marks_weightage: String(data.marksWeightage || ''),
    is_official_2026_27: 1,
    syllabus_notes_hi: String(data.syllabusNotesHi || ''),
    syllabus_notes_en: String(data.syllabusNotesEn || ''),
    is_premium: Number(data.chapterNumber || 1) === 1 ? 0 : 1,
  };
}

export function subscribeChaptersFromFirestore(
  onItems: (chapters: ChapterItem[]) => void
): () => void {
  const q = query(collection(db, 'chapters'), limit(400));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapChapterDoc(d.id, d.data() as Record<string, unknown>))
        .filter((c) => c.id > 0);
      onItems(list);
    },
    (err) => {
      console.warn('[Firestore chapters listener]', err);
    }
  );
}

export function subscribeCmsPdfsFromFirestore(
  canAccessPremium: boolean,
  onItems: (pdfs: CmsPdfItem[]) => void
): () => void {
  const q = canAccessPremium
    ? query(collection(db, 'cmsPdfs'), where('published', '==', true), limit(250))
    : query(
        collection(db, 'cmsPdfs'),
        where('published', '==', true),
        where('isPremium', '==', false),
        limit(250)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list: CmsPdfItem[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const id = parseNumericSuffix(d.id, 0);
        const chapterId =
          typeof data.chapterId === 'string' ? parseNumericSuffix(data.chapterId, 0) || null : null;
        return {
          id,
          title: String(data.title || ''),
          description: String(data.description || ''),
          subject: String(data.subject || 'hindi') as SubjectId,
          chapter_id: chapterId,
          chapter: String(data.chapter || ''),
          exam_year: typeof data.examYear === 'number' ? data.examYear : null,
          content_type: String(data.contentType || 'book') as CmsPdfContentType,
          storage_provider:
            data.storageProvider === 'supabase'
              ? 'supabase'
              : data.storageProvider === 'firebase'
                ? 'firebase'
                : 'server',
          pdf_filename: typeof data.pdfFilename === 'string' ? data.pdfFilename : null,
          pdf_original_name: String(data.pdfOriginalName || 'document.pdf'),
          storage_path: typeof data.storagePath === 'string' ? data.storagePath : null,
          storage_url: typeof data.storageUrl === 'string' ? data.storageUrl : null,
          file_size_bytes: Number(data.fileSizeBytes || 0),
          file_hash: String(data.fileHash || ''),
          is_premium: data.isPremium === false ? 0 : 1,
          published: data.published !== false,
          source: String(data.source || ''),
          verified: data.verified !== false,
          uploaded_by: 'MR, RITESH BABU',
          is_admin_uploaded: true,
          updated_at: tsToIso(data.updatedAt),
          created_at: tsToIso(data.updatedAt),
        };
      });
      onItems(list.filter((p) => p.id > 0));
    },
    (err) => {
      console.warn('[Firestore cmsPdfs listener]', err);
    }
  );
}

export async function listCmsPdfsForAdminFromFirestore(): Promise<
  Array<{ id: number; title: string; subtitle: string; created_at: string }>
> {
  await requireOwnerAdminFirebaseUser();
  const path = 'cmsPdfs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        const id = parseNumericSuffix(d.id, 0);
        return {
          id,
          title: String(data.title || data.pdfOriginalName || `PDF #${id}`),
          subtitle: `${String(data.subject || '')} · ${String(data.contentType || 'pdf')} · ${data.isPremium === false ? 'Free' : 'Premium'}`,
          created_at: tsToIso(data.updatedAt),
        };
      })
      .filter((p) => p.id > 0);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listDeletedKeysForAdminFromFirestore(): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, 'deletedItems'), limit(300)));
    const next = new Set<string>();
    for (const d of snap.docs) {
      const data = d.data() as { itemType?: string; itemId?: string };
      if (data.itemType && data.itemId) {
        next.add(`${data.itemType}:${data.itemId}`);
      }
    }
    return next;
  } catch {
    return new Set();
  }
}

export function subscribePyqQuestionsFromFirestore(
  subject: SubjectId,
  canAccessPremium: boolean,
  onItems: (items: PyqQuestionItem[]) => void
): () => void {
  const q = canAccessPremium
    ? query(
        collection(db, 'pyqQuestions'),
        where('subject', '==', subject),
        where('published', '==', true),
        limit(250)
      )
    : query(
        collection(db, 'pyqQuestions'),
        where('subject', '==', subject),
        where('published', '==', true),
        where('isPremium', '==', false),
        limit(250)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list: PyqQuestionItem[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const id = parseNumericSuffix(d.id, 0);
          const chapterId =
            typeof data.chapterId === 'string'
              ? parseNumericSuffix(data.chapterId, 0) || null
              : null;
          const qTypeRaw = String(data.questionType || 'short');
          const questionType: PyqQuestionType = ['mcq', 'very_short', 'short', 'long', 'important'].includes(qTypeRaw)
            ? (qTypeRaw as PyqQuestionType)
            : 'short';
          const options = Array.isArray(data.options)
            ? data.options.map((o) => String(o || '')).slice(0, 4)
            : [];
          const repeatedYears = Array.isArray(data.repeatedYears)
            ? data.repeatedYears.map((y) => Number(y)).filter((y) => Number.isFinite(y))
            : [Number(data.year || 2026)];
          return {
            id,
            subject: String(data.subject || subject) as SubjectId,
            year: Number(data.year || 2026),
            chapter_id: chapterId,
            chapter: String(data.chapter || ''),
            questionNumber: String(data.questionNumber || ''),
            question: String(data.question || ''),
            questionEn: String(data.questionEn || data.question || ''),
            questionType,
            marks: Number(data.marks || 1),
            options,
            correctAnswer: String(data.correctAnswer || ''),
            answerEn: String(data.answerEn || data.correctAnswer || ''),
            solutionSteps: String(data.solutionSteps || ''),
            explanation: String(data.explanation || ''),
            explanationEn: String(data.explanationEn || data.explanation || ''),
            source: String(data.source || ''),
            verified: data.verified !== false,
            answerVerified: Boolean(data.answerVerified),
            isImportant: Boolean(data.isImportant),
            published: data.published !== false,
            is_premium: data.isPremium === false ? 0 : 1,
            pdf_filename: typeof data.pdfFilename === 'string' ? data.pdfFilename : null,
            pdf_original_name: typeof data.pdfOriginalName === 'string' ? data.pdfOriginalName : null,
            photo_url: typeof data.photoUrl === 'string' ? data.photoUrl : null,
            storage_provider: (data.storageProvider === 'firebase'
              ? 'firebase'
              : data.storageProvider === 'supabase'
                ? 'supabase'
                : 'server') as 'firebase' | 'server' | 'supabase',
            storage_path: typeof data.storagePath === 'string' ? data.storagePath : null,
            storage_url: typeof data.storageUrl === 'string' ? data.storageUrl : null,
            repeatedYears,
            repeatCount: Number(data.repeatCount || repeatedYears.length || 1),
            created_at: tsToIso(data.createdAt || data.updatedAt),
            updated_at: tsToIso(data.updatedAt),
          };
        })
        .filter((item) => item.id > 0)
        .sort((a, b) => b.year - a.year || b.id - a.id);
      onItems(list);
    },
    (err) => {
      console.warn('[Firestore pyqQuestions listener]', err);
    }
  );
}
