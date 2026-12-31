import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  AiDoubtAnswerLanguage,
  AiDoubtMessage,
  AiDoubtThread,
  AnnouncementAudience,
  AnnouncementCategory,
  AnnouncementPriority,
  ChapterItem,
  CmsPdfContentType,
  ContentLabel,
  DifficultyLevel,
  ManualUpiPaymentRecord,
  MaterialCategory,
  NoteMcqItem,
  NotificationCategory,
  OnlineTestCategory,
  OnlineTestQuestion,
  PaymentSettings,
  PyqQuestionType,
  StudentNotificationItem,
  StudentTestHistoryItem,
  StudyPlannerConfig,
  StudyPlannerDay,
  StudyPlannerPriority,
  StudyPlannerTask,
  StudyPlannerTaskType,
  StudyTimetableSlot,
  SubjectDbRecord,
  SubjectId,
  UpiAppId,
} from '../types.ts';

const clamp = (val: string | null | undefined, max: number, fallback = ''): string => {
  const str = String(val ?? fallback).trim();
  return str.slice(0, max);
};

export interface FirestoreStudentDoc {
  uid: string;
  name: string;
  email: string;
  phone: string;
  photoUrl?: string;
  className?: string;
  role: 'student';
  accountStatus?: 'active' | 'inactive';
  subscriptionStatus: 'free' | 'active';
  subscriptionExpiresAt?: string;
  razorpayPaymentId?: string;
  completedChaptersCount: number;
  testAttemptsCount: number;
  createdAtIso?: string | null;
  lastLoginAtIso?: string | null;
  updatedAtIso?: string | null;
}

function firestoreTimestampToIso(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    if (typeof maybeTs.seconds === 'number') {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

function mapStudentSnapshot(uid: string, raw: Record<string, unknown>): FirestoreStudentDoc {
  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : uid,
    name: typeof raw.name === 'string' ? raw.name : 'Student',
    email: typeof raw.email === 'string' ? raw.email : '',
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    photoUrl: typeof raw.photoUrl === 'string' && raw.photoUrl ? raw.photoUrl : undefined,
    className: typeof raw.className === 'string' && raw.className ? raw.className : 'Class 10',
    role: 'student',
    accountStatus: raw.accountStatus === 'inactive' ? 'inactive' : 'active',
    subscriptionStatus: raw.subscriptionStatus === 'active' ? 'active' : 'free',
    subscriptionExpiresAt:
      typeof raw.subscriptionExpiresAt === 'string' ? raw.subscriptionExpiresAt : undefined,
    razorpayPaymentId:
      typeof raw.razorpayPaymentId === 'string' ? raw.razorpayPaymentId : undefined,
    completedChaptersCount: Number(raw.completedChaptersCount || 0),
    testAttemptsCount: Number(raw.testAttemptsCount || 0),
    createdAtIso: firestoreTimestampToIso(raw.createdAt),
    lastLoginAtIso: firestoreTimestampToIso(raw.lastLoginAt) || firestoreTimestampToIso(raw.updatedAt),
    updatedAtIso: firestoreTimestampToIso(raw.updatedAt),
  };
}

export async function ensureAdminDocInFirestore(fbUser: FirebaseUser): Promise<boolean> {
  const email = (fbUser.email || '').trim().toLowerCase();
  if (!fbUser.emailVerified || email !== 'riteshvermar67@gmail.com') {
    return false;
  }
  const path = `admins/${fbUser.uid}`;
  const ref = doc(db, 'admins', fbUser.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: fbUser.uid,
        email: clamp(email, 160),
        ownerName: clamp(fbUser.displayName || 'MR, RITESH BABU', 100, 'MR, RITESH BABU'),
        createdAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function isFirebaseStudentReady(fbUser: FirebaseUser | null | undefined): boolean {
  if (!fbUser) return false;
  const hasVerifiedEmail = Boolean(fbUser.email && fbUser.emailVerified);
  const hasVerifiedPhone = Boolean(fbUser.phoneNumber);
  const isPasswordEmailUser = Boolean(
    fbUser.email && fbUser.providerData.some((p) => p.providerId === 'password')
  );
  return hasVerifiedEmail || hasVerifiedPhone || isPasswordEmailUser;
}

export async function loadStudentProfileFromFirestore(
  uid: string
): Promise<FirestoreStudentDoc | null> {
  const cleanUid = clamp(uid, 128);
  if (!cleanUid) return null;
  const path = `students/${cleanUid}`;
  try {
    const ref = doc(db, 'students', cleanUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return null;
    }
    return mapStudentSnapshot(cleanUid, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function isFirestoreStudentPremiumActive(
  profile: Pick<FirestoreStudentDoc, 'subscriptionStatus' | 'subscriptionExpiresAt' | 'accountStatus'> | null | undefined
): boolean {
  if (!profile) return false;
  if (profile.accountStatus === 'inactive') return false;
  if (profile.subscriptionStatus !== 'active') return false;
  if (!profile.subscriptionExpiresAt) return true;
  const expiryMs = new Date(profile.subscriptionExpiresAt).getTime();
  return !Number.isFinite(expiryMs) || expiryMs > Date.now();
}

export async function loadFreshStudentProfileFromFirestore(
  uid: string
): Promise<FirestoreStudentDoc | null> {
  const cleanUid = clamp(uid, 128);
  if (!cleanUid) return null;
  const path = `students/${cleanUid}`;
  try {
    const ref = doc(db, 'students', cleanUid);
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) {
      return null;
    }
    return mapStudentSnapshot(cleanUid, snap.data() as Record<string, unknown>);
  } catch (err) {
    // Fallback to standard getDoc only when offline/transient network issue
    try {
      const ref = doc(db, 'students', cleanUid);
      const snap = await getDoc(ref);
      if (!snap.exists()) return null;
      return mapStudentSnapshot(cleanUid, snap.data() as Record<string, unknown>);
    } catch {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }
}

export function subscribeStudentProfileFromFirestore(
  uid: string,
  onProfile: (profile: FirestoreStudentDoc | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const cleanUid = clamp(uid, 128);
  if (!cleanUid) return () => {};
  const ref = doc(db, 'students', cleanUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onProfile(null);
        return;
      }
      onProfile(mapStudentSnapshot(cleanUid, snap.data() as Record<string, unknown>));
    },
    (err) => {
      console.warn('[Firestore student live listener]', err);
      onError?.(err);
    }
  );
}

export async function ensureStudentDocInFirestore(
  fbUser: FirebaseUser,
  phone = '',
  studentName = ''
): Promise<FirestoreStudentDoc | null> {
  if (!isFirebaseStudentReady(fbUser)) {
    return null;
  }

  const hasEmail = Boolean(fbUser.email);
  const path = `students/${fbUser.uid}`;
  const ref = doc(db, 'students', fbUser.uid);
  const resolvedPhone = clamp(fbUser.phoneNumber || phone, 24);
  const resolvedEmail = hasEmail ? clamp((fbUser.email || '').toLowerCase(), 160) : '';
  const fallbackName = hasEmail
    ? (fbUser.email || '').split('@')[0]
    : `Student ${resolvedPhone.slice(-4)}`;
  const resolvedName = clamp(studentName || fbUser.displayName || fallbackName, 100, 'Student');
  const safeGooglePhotoUrl =
    fbUser.photoURL && /^https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+$/.test(fbUser.photoURL)
      ? clamp(fbUser.photoURL, 300)
      : '';

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = mapStudentSnapshot(fbUser.uid, snap.data() as Record<string, unknown>);
      // Always record genuine server lastLoginAt & updatedAt on login without touching immutable/protected fields
      const updates: Record<string, unknown> = {
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (studentName.trim().length >= 2 && existingData.name.startsWith('Student ')) {
        updates.name = clamp(studentName, 100, existingData.name);
      } else if (!existingData.name && resolvedName) {
        updates.name = resolvedName;
      }
      if (!existingData.photoUrl && safeGooglePhotoUrl) {
        updates.photoUrl = safeGooglePhotoUrl;
      }
      await updateDoc(ref, updates);
      const refreshed = await getDoc(ref);
      if (refreshed.exists()) {
        return mapStudentSnapshot(fbUser.uid, refreshed.data() as Record<string, unknown>);
      }
      return {
        ...existingData,
        name: typeof updates.name === 'string' ? updates.name : existingData.name,
        photoUrl: typeof updates.photoUrl === 'string' ? updates.photoUrl : existingData.photoUrl,
        lastLoginAtIso: new Date().toISOString(),
      };
    }

    const baseDoc: Record<string, unknown> = {
      uid: fbUser.uid,
      name: resolvedName,
      email: resolvedEmail,
      phone: resolvedPhone,
      className: 'Class 10',
      role: 'student' as const,
      subscriptionStatus: 'free' as const,
      completedChaptersCount: 0,
      testAttemptsCount: 0,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeGooglePhotoUrl) {
      baseDoc.photoUrl = safeGooglePhotoUrl;
    }
    await setDoc(ref, baseDoc);
    const createdSnap = await getDoc(ref);
    if (createdSnap.exists()) {
      return mapStudentSnapshot(fbUser.uid, createdSnap.data() as Record<string, unknown>);
    }
    return {
      uid: fbUser.uid,
      name: resolvedName,
      email: resolvedEmail,
      phone: resolvedPhone,
      photoUrl: safeGooglePhotoUrl || undefined,
      className: 'Class 10',
      role: 'student',
      subscriptionStatus: 'free',
      completedChaptersCount: 0,
      testAttemptsCount: 0,
      createdAtIso: new Date().toISOString(),
      lastLoginAtIso: new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncStudentProfileToFirestore(params: {
  uid: string;
  name?: string;
  phone?: string;
  photoUrl?: string | null;
  className?: string;
}): Promise<FirestoreStudentDoc | null> {
  const path = `students/${params.uid}`;
  try {
    const ref = doc(db, 'students', params.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    // Strictly permitted student self-update fields only (never role, subscriptionStatus, uid, email, or createdAt)
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof params.name === 'string' && params.name.trim().length >= 1) {
      updates.name = clamp(params.name, 100);
    }
    if (typeof params.phone === 'string') {
      updates.phone = clamp(params.phone, 24);
    }
    if (params.photoUrl !== undefined) {
      const cleaned = clamp(params.photoUrl || '', 300);
      if (
        cleaned === '' ||
        /^(\/api\/avatars\/[a-zA-Z0-9._\-]+|https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+)$/.test(cleaned)
      ) {
        updates.photoUrl = cleaned;
      }
    }
    if (typeof params.className === 'string' && params.className.trim().length >= 1) {
      updates.className = clamp(params.className, 40);
    }
    await updateDoc(ref, updates);
    const updatedSnap = await getDoc(ref);
    return updatedSnap.exists()
      ? mapStudentSnapshot(params.uid, updatedSnap.data() as Record<string, unknown>)
      : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function ensureStudentParentDoc(uid: string): Promise<void> {
  const studentRef = doc(db, 'students', uid);
  const studentSnap = await getDoc(studentRef);
  if (!studentSnap.exists() && auth.currentUser && auth.currentUser.uid === uid) {
    await ensureStudentDocInFirestore(auth.currentUser);
  }
}

export async function syncProgressToFirestore(params: {
  uid: string;
  subjectId: SubjectId;
  chapterId: number;
  completedNotes: boolean;
  completedBook: boolean;
  totalCompletedChapters: number;
}): Promise<void> {
  const chDocId = `ch_${params.chapterId}`;
  const progressPath = `students/${params.uid}/progress/${chDocId}`;
  const studentPath = `students/${params.uid}`;
  try {
    await ensureStudentParentDoc(params.uid);
    const ref = doc(db, 'students', params.uid, 'progress', chDocId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        subjectId: params.subjectId,
        chapterId: chDocId,
        completedNotes: params.completedNotes,
        completedBook: params.completedBook,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        completedNotes: params.completedNotes,
        completedBook: params.completedBook,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }

  try {
    await updateDoc(doc(db, 'students', params.uid), {
      completedChaptersCount: Math.max(0, Math.min(500, params.totalCompletedChapters)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, studentPath);
  }
}

export async function syncTestAttemptToFirestore(params: {
  uid: string;
  testType: 'chapter' | 'mock';
  subjectId: SubjectId | 'all';
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  durationSeconds: number;
}): Promise<void> {
  const attemptId = `att_${Date.now()}`;
  const attemptPath = `students/${params.uid}/testAttempts/${attemptId}`;
  const studentPath = `students/${params.uid}`;

  const totalQ = Math.max(1, Math.min(200, Math.round(params.totalQuestions)));
  const correct = Math.max(0, Math.min(totalQ, Math.round(params.correctCount)));
  const pct = Math.max(0, Math.min(100, Number(params.scorePercent) || 0));
  const dur = Math.max(0, Math.min(18000, Math.round(params.durationSeconds)));

  try {
    await ensureStudentParentDoc(params.uid);
    await setDoc(doc(db, 'students', params.uid, 'testAttempts', attemptId), {
      uid: params.uid,
      testType: params.testType,
      subjectId: params.subjectId,
      totalQuestions: totalQ,
      correctCount: correct,
      scorePercent: pct,
      durationSeconds: dur,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, attemptPath);
  }

  try {
    await updateDoc(doc(db, 'students', params.uid), {
      testAttemptsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, studentPath);
  }
}

export async function syncSubjectToFirestore(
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

export async function deleteSubjectFromFirestore(subjectId: string): Promise<void> {
  const path = `subjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'subjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAllSubjectsAndChaptersToFirestore(
  subjects: Array<
    Pick<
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
    >
  >,
  chapters: ChapterItem[]
): Promise<{ syncedSubjects: number; syncedChapters: number }> {
  const countsBySubject = new Map<string, number>();
  for (const ch of chapters) {
    countsBySubject.set(ch.subject_id, (countsBySubject.get(ch.subject_id) || 0) + 1);
  }

  try {
    // Batch write subjects + chapters in safe chunks (< 400 operations per Firestore batch)
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const s of subjects) {
      ops.push((batch) => {
        batch.set(doc(db, 'subjects', s.id), {
          id: s.id,
          code: clamp(s.code, 20, '000'),
          nameHi: clamp(s.name_hi, 120, s.id),
          nameEn: clamp(s.name_en, 120, s.id),
          taglineHi: clamp(s.tagline_hi, 300),
          taglineEn: clamp(s.tagline_en, 300),
          theoryMarks: Math.max(0, Math.min(100, Math.round(Number(s.theory_marks) || 70))),
          internalMarks: Math.max(0, Math.min(100, Math.round(Number(s.internal_marks) || 30))),
          bookTitleHi: clamp(s.book_title_hi, 300),
          bookTitleEn: clamp(s.book_title_en, 300),
          examPatternHi: clamp(s.exam_pattern_hi, 500),
          examPatternEn: clamp(s.exam_pattern_en, 500),
          session: '2026-27',
          totalChapters: Math.max(0, Math.min(200, countsBySubject.get(s.id) || 0)),
          updatedAt: serverTimestamp(),
        });
      });
    }

    for (const ch of chapters) {
      ops.push((batch) => {
        batch.set(doc(db, 'chapters', `ch_${ch.id}`), {
          subjectId: ch.subject_id,
          unitHi: clamp(ch.unit_hi, 200, 'इकाई'),
          unitEn: clamp(ch.unit_en || ch.unit_hi, 200, 'Unit'),
          chapterNumber: Math.max(1, Math.min(200, Number(ch.chapter_number) || 1)),
          titleHi: clamp(ch.title_hi, 250, 'अध्याय'),
          titleEn: clamp(ch.title_en || ch.title_hi, 250, 'Chapter'),
          marksWeightage: clamp(ch.marks_weightage, 80),
          syllabusNotesHi: clamp(ch.syllabus_notes_hi, 2000),
          syllabusNotesEn: clamp(ch.syllabus_notes_en || ch.syllabus_notes_hi, 2000),
          updatedAt: serverTimestamp(),
        });
      });
    }

    const CHUNK_SIZE = 350;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const applyOp of ops.slice(i, i + CHUNK_SIZE)) {
        applyOp(batch);
      }
      await batch.commit();
    }

    return { syncedSubjects: subjects.length, syncedChapters: chapters.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'subjects_and_chapters_batch');
  }
}

export async function syncChapterToFirestore(
  chapterId: number,
  payload: {
    subjectId: string;
    unitHi: string;
    unitEn: string;
    chapterNumber: number;
    titleHi: string;
    titleEn: string;
    marksWeightage: string;
    syllabusNotesHi: string;
    syllabusNotesEn: string;
  }
): Promise<void> {
  const docId = `ch_${chapterId}`;
  const path = `chapters/${docId}`;
  try {
    await setDoc(doc(db, 'chapters', docId), {
      subjectId: payload.subjectId,
      unitHi: clamp(payload.unitHi, 200, 'इकाई'),
      unitEn: clamp(payload.unitEn || payload.unitHi, 200, 'Unit'),
      chapterNumber: Math.max(1, Math.min(200, Number(payload.chapterNumber) || 1)),
      titleHi: clamp(payload.titleHi, 250, 'अध्याय'),
      titleEn: clamp(payload.titleEn || payload.titleHi, 250, 'Chapter'),
      marksWeightage: clamp(payload.marksWeightage, 80),
      syllabusNotesHi: clamp(payload.syllabusNotesHi, 2000),
      syllabusNotesEn: clamp(payload.syllabusNotesEn || payload.syllabusNotesHi, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteChapterFromFirestore(chapterId: number): Promise<void> {
  const docId = `ch_${chapterId}`;
  const path = `chapters/${docId}`;
  try {
    await deleteDoc(doc(db, 'chapters', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncMaterialToFirestore(
  materialId: number,
  payload: {
    subjectId: string;
    chapterId?: number | null;
    category: MaterialCategory;
    contentLabel: ContentLabel;
    titleHi: string;
    titleEn?: string;
    contentHi: string;
    contentEn?: string;
    answerHi?: string;
    answerEn?: string;
    examYear?: number | null;
    pdfFilename?: string | null;
    pdfOriginalName?: string | null;
    isPremium: boolean;
    published?: boolean;
    verifiedBy?: string;
  }
): Promise<void> {
  const docId = `mat_${materialId}`;
  const path = `materials/${docId}`;
  const data: Record<string, unknown> = {
    subjectId: payload.subjectId,
    category: payload.category,
    contentLabel: payload.contentLabel,
    titleHi: clamp(payload.titleHi, 300, 'अध्ययन सामग्री'),
    titleEn: clamp(payload.titleEn || payload.titleHi, 300),
    contentHi: clamp(payload.contentHi, 25000),
    contentEn: clamp(payload.contentEn || payload.contentHi, 25000),
    answerHi: clamp(payload.answerHi || '', 25000),
    answerEn: clamp(payload.answerEn || payload.answerHi || '', 25000),
    isPremium: Boolean(payload.isPremium),
    published: payload.published !== false,
    verifiedBy: clamp(payload.verifiedBy || 'MR, RITESH BABU', 120, 'MR, RITESH BABU'),
    updatedAt: serverTimestamp(),
  };

  if (payload.chapterId) {
    data.chapterId = `ch_${payload.chapterId}`;
  }
  if (payload.examYear && payload.examYear >= 2010 && payload.examYear <= 2035) {
    data.examYear = Number(payload.examYear);
  }
  if (payload.pdfFilename) {
    data.pdfFilename = clamp(payload.pdfFilename, 200);
  }
  if (payload.pdfOriginalName) {
    data.pdfOriginalName = clamp(payload.pdfOriginalName, 200);
  }

  try {
    await setDoc(doc(db, 'materials', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMaterialFromFirestore(materialId: number): Promise<void> {
  const docId = `mat_${materialId}`;
  const path = `materials/${docId}`;
  try {
    await deleteDoc(doc(db, 'materials', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncMcqToFirestore(
  mcqId: number,
  payload: {
    subjectId: string;
    chapterId?: number | null;
    contentLabel: ContentLabel;
    difficulty?: DifficultyLevel;
    questionHi: string;
    questionEn?: string;
    optionAHi: string;
    optionBHi: string;
    optionCHi: string;
    optionDHi: string;
    correctOption: 'A' | 'B' | 'C' | 'D';
    explanationHi?: string;
    isPremium: boolean;
    isMockEligible: boolean;
    published?: boolean;
  }
): Promise<void> {
  const docId = `mcq_${mcqId}`;
  const path = `mcqs/${docId}`;
  const normalizedDifficulty: DifficultyLevel =
    payload.difficulty === 'easy' || payload.difficulty === 'hard' ? payload.difficulty : 'medium';
  const data: Record<string, unknown> = {
    subjectId: payload.subjectId,
    contentLabel: payload.contentLabel,
    difficulty: normalizedDifficulty,
    questionHi: clamp(payload.questionHi, 1000, 'प्रश्न'),
    questionEn: clamp(payload.questionEn || payload.questionHi, 1000),
    optionAHi: clamp(payload.optionAHi, 300, 'A'),
    optionBHi: clamp(payload.optionBHi, 300, 'B'),
    optionCHi: clamp(payload.optionCHi, 300, 'C'),
    optionDHi: clamp(payload.optionDHi, 300, 'D'),
    correctOption: payload.correctOption,
    explanationHi: clamp(payload.explanationHi || '', 2000),
    isPremium: Boolean(payload.isPremium),
    isMockEligible: Boolean(payload.isMockEligible),
    published: payload.published !== false,
    updatedAt: serverTimestamp(),
  };

  if (payload.chapterId) {
    data.chapterId = `ch_${payload.chapterId}`;
  }

  try {
    await setDoc(doc(db, 'mcqs', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMcqFromFirestore(mcqId: number): Promise<void> {
  const docId = `mcq_${mcqId}`;
  const path = `mcqs/${docId}`;
  try {
    await deleteDoc(doc(db, 'mcqs', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncStudentSubToFirestore(
  firebaseUid: string | null | undefined,
  action: 'activate' | 'revoke',
  expiresAt?: string | null
): Promise<boolean> {
  if (!firebaseUid) return false;
  const path = `students/${firebaseUid}`;
  try {
    const ref = doc(db, 'students', firebaseUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const updates: Record<string, unknown> = {
      subscriptionStatus: action === 'activate' ? 'active' : 'free',
      updatedAt: serverTimestamp(),
    };
    if (action === 'activate' && expiresAt) {
      updates.subscriptionExpiresAt = clamp(expiresAt, 64);
    }
    await updateDoc(ref, updates);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncStudentAccountStatusToFirestore(
  firebaseUid: string | null | undefined,
  accountStatus: 'active' | 'inactive'
): Promise<void> {
  if (!firebaseUid) return;
  const path = `students/${firebaseUid}`;
  try {
    const ref = doc(db, 'students', firebaseUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      accountStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudentFromFirestore(firebaseUid: string | null | undefined): Promise<void> {
  if (!firebaseUid) return;
  const path = `students/${firebaseUid}`;
  try {
    await deleteDoc(doc(db, 'students', firebaseUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadAllStudentsFromFirestore(): Promise<FirestoreStudentDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'students'), limit(500)));
    return snap.docs.map((d) => mapStudentSnapshot(d.id, d.data() as Record<string, unknown>));
  } catch {
    return [];
  }
}

export interface FirestoreCloudStats {
  subjectsCount: number;
  studentsCount: number;
  chaptersCount: number;
  materialsCount: number;
  mcqsCount: number;
  paymentsCount: number;
  pyqCount: number;
  notesCount: number;
  onlineTestsCount: number;
  cmsPdfsCount: number;
  announcementsCount: number;
}

export async function syncPyqToFirestore(
  pyqId: number,
  payload: {
    subject: SubjectId;
    year: number;
    chapter: string;
    chapterId?: number | null;
    questionNumber?: string;
    question: string;
    questionEn?: string;
    questionType: PyqQuestionType;
    marks: number;
    options: string[];
    correctAnswer: string;
    answerEn?: string;
    solutionSteps?: string;
    explanation: string;
    explanationEn?: string;
    source: string;
    verified: boolean;
    answerVerified?: boolean;
    isImportant?: boolean;
    published: boolean;
    isPremium: boolean;
    pdfFilename?: string | null;
    pdfOriginalName?: string | null;
    photoUrl?: string | null;
    storageProvider?: 'server' | 'firebase' | 'supabase';
    storagePath?: string | null;
    storageUrl?: string | null;
    repeatedYears?: number[];
    repeatCount?: number;
  }
): Promise<void> {
  const docId = `pyq_${pyqId}`;
  const path = `pyqQuestions/${docId}`;
  const primaryYear = Math.max(2016, Math.min(2026, Math.round(Number(payload.year) || 2026)));
  const normalizedYears = Array.from(
    new Set(
      [primaryYear, ...(Array.isArray(payload.repeatedYears) ? payload.repeatedYears : [])]
        .map((y) => Math.round(Number(y)))
        .filter((y) => Number.isInteger(y) && y >= 2016 && y <= 2026)
    )
  )
    .sort((a, b) => b - a)
    .slice(0, 11);

  const isVerified = Boolean(payload.verified);
  const data: Record<string, unknown> = {
    subject: payload.subject,
    year: primaryYear,
    chapter: clamp(payload.chapter, 250, 'अध्याय'),
    question: clamp(payload.question, 10000, 'प्रश्न'),
    questionType: payload.questionType,
    marks: Math.max(1, Math.min(100, Math.round(Number(payload.marks) || 1))),
    options: (payload.options || []).slice(0, 4).map((o) => clamp(o, 500)),
    correctAnswer: clamp(payload.correctAnswer, 10000),
    explanation: clamp(payload.explanation, 15000),
    source: clamp(payload.source, 300),
    verified: isVerified,
    answerVerified: isVerified && Boolean(payload.answerVerified),
    isImportant: Boolean(payload.isImportant || payload.questionType === 'important'),
    published: Boolean(payload.published),
    isPremium: Boolean(payload.isPremium),
    repeatedYears: isVerified ? normalizedYears : [primaryYear],
    repeatCount: isVerified ? Math.max(1, Math.min(11, payload.repeatCount ?? normalizedYears.length)) : 1,
    updatedAt: serverTimestamp(),
  };

  if (payload.chapterId) {
    data.chapterId = `ch_${payload.chapterId}`;
  }
  if (payload.questionNumber && payload.questionNumber.trim()) {
    data.questionNumber = clamp(payload.questionNumber, 40);
  }
  if (payload.questionEn && payload.questionEn.trim()) {
    data.questionEn = clamp(payload.questionEn, 10000);
  }
  if (payload.answerEn && payload.answerEn.trim()) {
    data.answerEn = clamp(payload.answerEn, 10000);
  }
  if (payload.solutionSteps && payload.solutionSteps.trim()) {
    data.solutionSteps = clamp(payload.solutionSteps, 15000);
  }
  if (payload.explanationEn && payload.explanationEn.trim()) {
    data.explanationEn = clamp(payload.explanationEn, 15000);
  }
  if (payload.pdfFilename) {
    data.pdfFilename = clamp(payload.pdfFilename, 200);
  }
  if (payload.pdfOriginalName) {
    data.pdfOriginalName = clamp(payload.pdfOriginalName, 200);
  }
  const safePhotoUrl = String(payload.photoUrl || '').trim();
  if (
    safePhotoUrl &&
    /^(\/assets\/[a-zA-Z0-9._\-/]+|\/api\/[a-zA-Z0-9._\-/=?&%:+~]+|https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+)$/.test(safePhotoUrl)
  ) {
    data.photoUrl = clamp(safePhotoUrl, 1000);
  }
  if (payload.storageProvider === 'server' || payload.storageProvider === 'firebase') {
    data.storageProvider = payload.storageProvider;
  }
  if (payload.storagePath) {
    data.storagePath = clamp(payload.storagePath, 300);
  }
  const safeStorageUrl = String(payload.storageUrl || '').trim();
  if (
    safeStorageUrl &&
    /^(\/assets\/[a-zA-Z0-9._\-/]+|\/api\/[a-zA-Z0-9._\-/=?&%:+~]+|https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+)$/.test(safeStorageUrl)
  ) {
    data.storageUrl = clamp(safeStorageUrl, 1500);
  }

  try {
    await setDoc(doc(db, 'pyqQuestions', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePyqFromFirestore(pyqId: number): Promise<void> {
  const docId = `pyq_${pyqId}`;
  const path = `pyqQuestions/${docId}`;
  try {
    await deleteDoc(doc(db, 'pyqQuestions', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncPyqBookmarkToFirestore(params: {
  uid: string;
  pyqId: number;
  subject: SubjectId;
  year: number;
  bookmarked: boolean;
  practiced: boolean;
}): Promise<void> {
  const docId = `pyq_${params.pyqId}`;
  const path = `students/${params.uid}/pyqBookmarks/${docId}`;
  try {
    await ensureStudentParentDoc(params.uid);
    const ref = doc(db, 'students', params.uid, 'pyqBookmarks', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        pyqId: docId,
        subject: params.subject,
        year: Math.max(2016, Math.min(2026, Math.round(params.year))),
        bookmarked: Boolean(params.bookmarked),
        practiced: Boolean(params.practiced),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        bookmarked: Boolean(params.bookmarked),
        practiced: Boolean(params.practiced),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncStudyNoteToFirestore(
  noteId: number,
  payload: {
    subject: SubjectId;
    chapter: string;
    chapterId?: number | null;
    title: string;
    introduction: string;
    englishExplanation?: string;
    definitions: string;
    mathsSolutions?: string;
    scienceFormulas?: string;
    scienceDiagrams?: string;
    diagramImageUrl?: string;
    shortAnswers: string;
    longAnswers: string;
    importantQuestions: string;
    mcqs: NoteMcqItem[];
    summary: string;
    source: string;
    verified: boolean;
    published: boolean;
    isPremium: boolean;
    pdfFilename?: string | null;
    pdfOriginalName?: string | null;
  }
): Promise<void> {
  const docId = `note_${noteId}`;
  const path = `studyNotes/${docId}`;
  const cleanMcqs = (payload.mcqs || []).slice(0, 30).map((m) => ({
    question: clamp(m.question, 1000),
    options: (m.options || []).slice(0, 4).map((o) => clamp(o, 400)),
    correctAnswer: m.correctAnswer,
    explanation: clamp(m.explanation, 2000),
  }));

  const data: Record<string, unknown> = {
    subject: payload.subject,
    chapter: clamp(payload.chapter, 250, 'अध्याय'),
    title: clamp(payload.title, 300, 'अध्याय नोट्स'),
    introduction: clamp(payload.introduction, 15000),
    englishExplanation: clamp(payload.englishExplanation || '', 15000),
    definitions: clamp(payload.definitions, 15000),
    mathsSolutions: clamp(payload.mathsSolutions || '', 20000),
    scienceFormulas: clamp(payload.scienceFormulas || '', 15000),
    scienceDiagrams: clamp(payload.scienceDiagrams || '', 15000),
    shortAnswers: clamp(payload.shortAnswers, 20000),
    longAnswers: clamp(payload.longAnswers, 25000),
    importantQuestions: clamp(payload.importantQuestions, 20000),
    mcqs: cleanMcqs,
    summary: clamp(payload.summary, 15000),
    source: clamp(payload.source, 300),
    verified: Boolean(payload.verified),
    published: Boolean(payload.published),
    isPremium: Boolean(payload.isPremium),
    updatedAt: serverTimestamp(),
  };

  const safeDiagramUrl = String(payload.diagramImageUrl || '').trim();
  if (safeDiagramUrl && safeDiagramUrl.startsWith('https://') && safeDiagramUrl.length <= 1500) {
    data.diagramImageUrl = safeDiagramUrl;
  }

  if (payload.chapterId) {
    data.chapterId = `ch_${payload.chapterId}`;
  }
  if (payload.pdfFilename) {
    data.pdfFilename = clamp(payload.pdfFilename, 200);
  }
  if (payload.pdfOriginalName) {
    data.pdfOriginalName = clamp(payload.pdfOriginalName, 200);
  }

  try {
    await setDoc(doc(db, 'studyNotes', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteStudyNoteFromFirestore(noteId: number): Promise<void> {
  const docId = `note_${noteId}`;
  const path = `studyNotes/${docId}`;
  try {
    await deleteDoc(doc(db, 'studyNotes', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncNoteBookmarkToFirestore(params: {
  uid: string;
  noteId: number;
  subject: SubjectId;
  bookmarked: boolean;
}): Promise<void> {
  const docId = `note_${params.noteId}`;
  const path = `students/${params.uid}/noteBookmarks/${docId}`;
  try {
    await ensureStudentParentDoc(params.uid);
    const ref = doc(db, 'students', params.uid, 'noteBookmarks', docId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: params.uid,
        noteId: docId,
        subject: params.subject,
        bookmarked: Boolean(params.bookmarked),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        bookmarked: Boolean(params.bookmarked),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncOnlineTestToFirestore(
  testId: number,
  payload: {
    title: string;
    description: string;
    subject: SubjectId | 'all';
    chapter: string;
    chapterId?: number | null;
    category: OnlineTestCategory;
    difficulty?: 'easy' | 'medium' | 'hard';
    durationMinutes: number;
    totalMarks: number;
    questionCount: number;
    negativeMarking: boolean;
    negativeMarksPerWrong: number;
    source: string;
    verified: boolean;
    published: boolean;
    isPremium: boolean;
  }
): Promise<void> {
  const docId = `test_${testId}`;
  const path = `onlineTests/${docId}`;
  const safeDifficulty =
    payload.difficulty === 'easy' || payload.difficulty === 'hard' ? payload.difficulty : 'medium';
  const data: Record<string, unknown> = {
    title: clamp(payload.title, 250, 'ऑनलाइन टेस्ट'),
    description: clamp(payload.description, 2000),
    subject: payload.subject,
    chapter: clamp(payload.chapter, 250),
    category: payload.category,
    difficulty: safeDifficulty,
    durationMinutes: Math.max(1, Math.min(300, Math.round(Number(payload.durationMinutes) || 30))),
    totalMarks: Math.max(1, Math.min(1000, Number(payload.totalMarks) || 20)),
    questionCount: Math.max(0, Math.min(150, Math.round(Number(payload.questionCount) || 0))),
    negativeMarking: Boolean(payload.negativeMarking),
    negativeMarksPerWrong: payload.negativeMarking
      ? Math.max(0, Math.min(10, Number(payload.negativeMarksPerWrong) || 0))
      : 0,
    source: clamp(payload.source, 300),
    verified: Boolean(payload.verified),
    published: Boolean(payload.published),
    isPremium: Boolean(payload.isPremium),
    updatedAt: serverTimestamp(),
  };
  if (payload.chapterId) {
    data.chapterId = `ch_${payload.chapterId}`;
  }
  try {
    await setDoc(doc(db, 'onlineTests', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncOnlineTestAnswerKeyToFirestore(
  testId: number,
  questions: OnlineTestQuestion[]
): Promise<void> {
  const docId = `test_${testId}`;
  const path = `onlineTestAnswerKeys/${docId}`;
  const cleanQuestions = (questions || []).slice(0, 150).map((q) => ({
    id: q.id,
    subject: q.subject,
    difficulty: q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium',
    question: clamp(q.question, 1000),
    correctOption: q.correct_option || 'A',
    marks: Math.max(0.25, Math.min(100, Number(q.marks) || 1)),
    explanation: clamp(q.explanation, 2000),
    source: clamp(q.source, 300),
    isVerifiedPyq: Boolean(q.is_verified_pyq),
  }));
  try {
    await setDoc(doc(db, 'onlineTestAnswerKeys', docId), {
      testId: docId,
      questionCount: cleanQuestions.length,
      questions: cleanQuestions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOnlineTestFromFirestore(testId: number): Promise<void> {
  const docId = `test_${testId}`;
  try {
    await deleteDoc(doc(db, 'onlineTests', docId));
    await deleteDoc(doc(db, 'onlineTestAnswerKeys', docId)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `onlineTests/${docId}`);
  }
}

const VALID_SUBJECT_SET = new Set<string>([
  'all',
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);

const VALID_TEST_CATEGORY_SET = new Set<string>([
  'chapter_wise',
  'subject_wise',
  'full_syllabus',
  'important_questions',
  'previous_year_practice',
  'model_paper',
]);

function sanitizeFirestoreTestId(raw: string | number): string {
  const base = typeof raw === 'number' ? `test_${raw}` : String(raw || 'online_test');
  const cleaned = base.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : 'online_test';
}

export async function syncOnlineTestResultToFirestore(params: {
  uid: string;
  resultId?: number | string | null;
  testId: number | string;
  testTitle: string;
  subject: SubjectId | 'all';
  category: OnlineTestCategory;
  difficulty?: 'easy' | 'medium' | 'hard' | 'mixed';
  totalQuestions: number;
  totalMarks: number;
  obtainedMarks: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  negativeDeducted: number;
  percentage: number;
  durationSeconds: number;
}): Promise<{ saved: boolean; docId: string }> {
  const safeUid = clamp(params.uid, 128);
  const idPart = String(params.resultId ?? Date.now()).replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 48);
  const docId = `res_${idPart}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `students/${safeUid}/onlineTestResults/${docId}`;
  try {
    // Ensure parent student document exists before creating subcollection document (required by firestore.rules)
    const studentRef = doc(db, 'students', safeUid);
    const studentSnap = await getDoc(studentRef);
    if (!studentSnap.exists() && auth.currentUser && auth.currentUser.uid === safeUid) {
      await ensureStudentDocInFirestore(auth.currentUser);
    }

    const totalQuestions = Math.max(1, Math.min(200, Math.round(params.totalQuestions)));
    const totalMarks = Math.max(1, Math.min(1000, Number(params.totalMarks) || 1));
    const safeSubject = VALID_SUBJECT_SET.has(params.subject) ? params.subject : 'all';
    const safeCategory: OnlineTestCategory = VALID_TEST_CATEGORY_SET.has(params.category)
      ? params.category
      : 'subject_wise';
    const safeDifficulty: 'easy' | 'medium' | 'hard' | 'mixed' =
      params.difficulty === 'easy' ||
      params.difficulty === 'medium' ||
      params.difficulty === 'hard' ||
      params.difficulty === 'mixed'
        ? params.difficulty
        : 'mixed';

    await setDoc(doc(db, 'students', safeUid, 'onlineTestResults', docId), {
      uid: safeUid,
      testId: sanitizeFirestoreTestId(params.testId),
      testTitle: clamp(params.testTitle, 250, 'ऑनलाइन टेस्ट'),
      subject: safeSubject,
      category: safeCategory,
      difficulty: safeDifficulty,
      totalQuestions,
      totalMarks,
      obtainedMarks: Math.max(-500, Math.min(totalMarks, Number(params.obtainedMarks) || 0)),
      correctCount: Math.max(0, Math.min(totalQuestions, Math.round(params.correctCount))),
      wrongCount: Math.max(0, Math.min(totalQuestions, Math.round(params.wrongCount))),
      unattemptedCount: Math.max(0, Math.min(totalQuestions, Math.round(params.unattemptedCount))),
      negativeDeducted: Math.max(0, Math.min(500, Number(params.negativeDeducted) || 0)),
      percentage: Math.max(0, Math.min(100, Number(params.percentage) || 0)),
      durationSeconds: Math.max(0, Math.min(21600, Math.round(params.durationSeconds))),
      createdAt: serverTimestamp(),
    });
    await updateDoc(studentRef, {
      testAttemptsCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {
      // Keep result saved even if counter increment hits a transient error
    });
    return { saved: true, docId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadStudentTestHistoryFromFirestore(
  uid: string
): Promise<StudentTestHistoryItem[]> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) return [];

  const items: StudentTestHistoryItem[] = [];
  const resultsPath = `students/${safeUid}/onlineTestResults`;
  try {
    const resultsSnap = await getDocs(
      query(
        collection(db, 'students', safeUid, 'onlineTestResults'),
        orderBy('createdAt', 'desc'),
        limit(100)
      )
    );
    resultsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const rawSubject = typeof data.subject === 'string' && VALID_SUBJECT_SET.has(data.subject)
        ? (data.subject as SubjectId | 'all')
        : 'all';
      const rawCategory =
        typeof data.category === 'string' && VALID_TEST_CATEGORY_SET.has(data.category)
          ? (data.category as OnlineTestCategory)
          : 'subject_wise';
      const rawDifficulty =
        data.difficulty === 'easy' ||
        data.difficulty === 'medium' ||
        data.difficulty === 'hard' ||
        data.difficulty === 'mixed'
          ? data.difficulty
          : 'mixed';
      const testIdKey = typeof data.testId === 'string' ? data.testId : '';
      let parsedChapterId: number | null = null;
      const chMatch = testIdKey.match(/^ch_[a-z_]+_(\d+)_/);
      if (chMatch) {
        parsedChapterId = Number(chMatch[1]);
      }
      const createdAtIso = firestoreTimestampToIso(data.createdAt) || new Date().toISOString();
      items.push({
        uid_key: `fs_online_${docSnap.id}`,
        source: 'firestore',
        firestore_doc_id: docSnap.id,
        test_id_key: testIdKey,
        test_title: typeof data.testTitle === 'string' && data.testTitle ? data.testTitle : 'ऑनलाइन टेस्ट',
        subject: rawSubject,
        chapter_id: parsedChapterId,
        chapter_title_hi: '',
        chapter_title_en: '',
        category: rawCategory,
        difficulty: rawDifficulty,
        total_questions: Number(data.totalQuestions || 0),
        total_marks: Number(data.totalMarks || data.totalQuestions || 0),
        obtained_marks: Number(data.obtainedMarks ?? data.correctCount ?? 0),
        correct_count: Number(data.correctCount || 0),
        wrong_count: Number(data.wrongCount || 0),
        unattempted_count: Number(data.unattemptedCount || 0),
        percentage: Number(data.percentage || 0),
        duration_seconds: Number(data.durationSeconds || 0),
        has_review: false,
        synced_firebase: true,
        created_at: createdAtIso,
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, resultsPath);
  }

  // Also read legacy testAttempts subcollection gracefully without failing if empty
  try {
    const legacySnap = await getDocs(
      query(
        collection(db, 'students', safeUid, 'testAttempts'),
        orderBy('createdAt', 'desc'),
        limit(50)
      )
    );
    legacySnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const rawSubject = typeof data.subjectId === 'string' && VALID_SUBJECT_SET.has(data.subjectId)
        ? (data.subjectId as SubjectId | 'all')
        : 'all';
      const totalQ = Number(data.totalQuestions || 0);
      const correct = Number(data.correctCount || 0);
      const testType = data.testType === 'mock' ? 'full_syllabus' : 'chapter_wise';
      const createdAtIso = firestoreTimestampToIso(data.createdAt) || new Date().toISOString();
      items.push({
        uid_key: `fs_legacy_${docSnap.id}`,
        source: 'firestore',
        firestore_doc_id: docSnap.id,
        test_title:
          testType === 'full_syllabus'
            ? 'फुल सिलेबस मॉक टेस्ट'
            : `${rawSubject === 'all' ? 'सभी विषय' : rawSubject} OMR प्रैक्टिस टेस्ट`,
        subject: rawSubject,
        chapter_id: null,
        chapter_title_hi: '',
        chapter_title_en: '',
        category: testType,
        total_questions: totalQ,
        total_marks: totalQ,
        obtained_marks: correct,
        correct_count: correct,
        wrong_count: Math.max(0, totalQ - correct),
        unattempted_count: 0,
        percentage: Number(data.scorePercent || 0),
        duration_seconds: Number(data.durationSeconds || 0),
        has_review: false,
        synced_firebase: true,
        created_at: createdAtIso,
      });
    });
  } catch {
    // Ignore optional legacy subcollection read error
  }

  items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return items;
}

export interface FirestoreStudentProgressRecord {
  chapterId: number;
  subjectId: SubjectId;
  completedNotes: boolean;
  completedBook: boolean;
  updatedAtIso: string;
}

export interface FirestoreStudentDashboardCloudData {
  progress: FirestoreStudentProgressRecord[];
  testResults: StudentTestHistoryItem[];
  bookmarkedNoteIds: number[];
  bookmarkedPyqIds: number[];
  practicedPyqIds: number[];
  syncedAtIso: string;
}

export async function loadStudentDashboardCloudDataFromFirestore(
  uid: string
): Promise<FirestoreStudentDashboardCloudData> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) {
    return {
      progress: [],
      testResults: [],
      bookmarkedNoteIds: [],
      bookmarkedPyqIds: [],
      practicedPyqIds: [],
      syncedAtIso: new Date().toISOString(),
    };
  }

  const [progressSnapRes, noteBkSnapRes, pyqBkSnapRes, testResultsRes] = await Promise.allSettled([
    getDocs(query(collection(db, 'students', safeUid, 'progress'), limit(200))),
    getDocs(query(collection(db, 'students', safeUid, 'noteBookmarks'), limit(150))),
    getDocs(query(collection(db, 'students', safeUid, 'pyqBookmarks'), limit(150))),
    loadStudentTestHistoryFromFirestore(safeUid),
  ]);

  const progress: FirestoreStudentProgressRecord[] = [];
  if (progressSnapRes.status === 'fulfilled') {
    progressSnapRes.value.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const rawCh = typeof data.chapterId === 'string' ? data.chapterId : docSnap.id;
      const chMatch = rawCh.match(/(\d+)/);
      const chId = chMatch ? Number(chMatch[1]) : 0;
      const subj = typeof data.subjectId === 'string' && VALID_SUBJECT_SET.has(data.subjectId) && data.subjectId !== 'all'
        ? (data.subjectId as SubjectId)
        : null;
      if (chId > 0 && subj) {
        progress.push({
          chapterId: chId,
          subjectId: subj,
          completedNotes: Boolean(data.completedNotes),
          completedBook: Boolean(data.completedBook),
          updatedAtIso: firestoreTimestampToIso(data.updatedAt) || new Date().toISOString(),
        });
      }
    });
  }

  const bookmarkedNoteIds: number[] = [];
  if (noteBkSnapRes.status === 'fulfilled') {
    noteBkSnapRes.value.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (data.bookmarked === true) {
        const raw = typeof data.noteId === 'string' ? data.noteId : docSnap.id;
        const m = raw.match(/(\d+)/);
        if (m) bookmarkedNoteIds.push(Number(m[1]));
      }
    });
  }

  const bookmarkedPyqIds: number[] = [];
  const practicedPyqIds: number[] = [];
  if (pyqBkSnapRes.status === 'fulfilled') {
    pyqBkSnapRes.value.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const raw = typeof data.pyqId === 'string' ? data.pyqId : docSnap.id;
      const m = raw.match(/(\d+)/);
      if (!m) return;
      const idNum = Number(m[1]);
      if (data.bookmarked === true) bookmarkedPyqIds.push(idNum);
      if (data.practiced === true) practicedPyqIds.push(idNum);
    });
  }

  const testResults = testResultsRes.status === 'fulfilled' ? testResultsRes.value : [];

  return {
    progress,
    testResults,
    bookmarkedNoteIds,
    bookmarkedPyqIds,
    practicedPyqIds,
    syncedAtIso: new Date().toISOString(),
  };
}

export async function syncCmsPdfToFirestore(
  pdfId: number,
  payload: {
    title: string;
    description?: string;
    subject: SubjectId;
    chapterId?: number | null;
    chapter?: string;
    examYear?: number | null;
    contentType: CmsPdfContentType;
    storageProvider: 'server' | 'firebase' | 'supabase';
    pdfFilename?: string | null;
    pdfOriginalName: string;
    storagePath?: string | null;
    storageUrl?: string | null;
    fileSizeBytes: number;
    fileHash: string;
    source?: string;
    verified?: boolean;
    published?: boolean;
    isPremium?: boolean;
  }
): Promise<void> {
  const docId = `pdf_${pdfId}`;
  const path = `cmsPdfs/${docId}`;
  try {
    const docData: Record<string, unknown> = {
      title: clamp(payload.title, 250, 'PDF दस्तावेज़'),
      description: clamp(payload.description, 2000),
      subject: payload.subject,
      chapter: clamp(payload.chapter, 250),
      contentType: payload.contentType,
      storageProvider: payload.storageProvider,
      pdfOriginalName: clamp(payload.pdfOriginalName, 250, 'document.pdf'),
      fileSizeBytes: Math.max(0, Math.min(262144000, Math.round(Number(payload.fileSizeBytes) || 0))),
      fileHash: clamp(payload.fileHash, 128),
      source: clamp(payload.source, 300),
      verified: Boolean(payload.verified),
      published: payload.published !== false,
      isPremium: Boolean(payload.isPremium),
      updatedAt: serverTimestamp(),
    };
    if (payload.chapterId) docData.chapterId = `ch_${payload.chapterId}`;
    if (payload.examYear && payload.examYear >= 2016 && payload.examYear <= 2030) {
      docData.examYear = Math.round(payload.examYear);
    }
    if (payload.pdfFilename) docData.pdfFilename = clamp(payload.pdfFilename, 160);
    if (payload.storagePath) docData.storagePath = clamp(payload.storagePath, 400);
    if (payload.storageUrl) docData.storageUrl = clamp(payload.storageUrl, 1000);

    await setDoc(doc(db, 'cmsPdfs', docId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCmsPdfFromFirestore(pdfId: number): Promise<void> {
  const docId = `pdf_${pdfId}`;
  const path = `cmsPdfs/${docId}`;
  try {
    await deleteDoc(doc(db, 'cmsPdfs', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAnnouncementToFirestore(
  announcementId: number,
  payload: {
    titleHi: string;
    titleEn?: string;
    messageHi: string;
    messageEn?: string;
    priority: AnnouncementPriority;
    targetAudience: AnnouncementAudience;
    category?: AnnouncementCategory;
    actionTab?: string;
    subjectId?: string;
    published: boolean;
    createdBy?: string;
  }
): Promise<void> {
  const docId = `ann_${announcementId}`;
  const path = `announcements/${docId}`;
  try {
    const data: Record<string, unknown> = {
      titleHi: clamp(payload.titleHi, 200, 'सूचना'),
      titleEn: clamp(payload.titleEn || payload.titleHi, 200),
      messageHi: clamp(payload.messageHi, 3000, 'संदेश'),
      messageEn: clamp(payload.messageEn || payload.messageHi, 3000),
      priority: payload.priority,
      targetAudience: payload.targetAudience,
      category: payload.category || 'announcement',
      published: Boolean(payload.published),
      createdBy: clamp(payload.createdBy || 'MR, RITESH BABU', 100, 'MR, RITESH BABU'),
      updatedAt: serverTimestamp(),
    };
    if (payload.actionTab) {
      data.actionTab = clamp(payload.actionTab, 40);
    }
    if (payload.subjectId) {
      data.subjectId = clamp(payload.subjectId, 40);
    }
    await setDoc(doc(db, 'announcements', docId), data);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAnnouncementFromFirestore(announcementId: number): Promise<void> {
  const docId = `ann_${announcementId}`;
  const path = `announcements/${docId}`;
  try {
    await deleteDoc(doc(db, 'announcements', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadFirestoreCloudSummary(): Promise<FirestoreCloudStats> {
  try {
    const [
      subjectsSnap,
      studentsSnap,
      chaptersSnap,
      materialsSnap,
      mcqsSnap,
      paymentsSnap,
      pyqSnap,
      notesSnap,
      testsSnap,
      cmsPdfsSnap,
      announcementsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'subjects'), limit(20))),
      getDocs(query(collection(db, 'students'), limit(300))),
      getDocs(query(collection(db, 'chapters'), limit(300))),
      getDocs(query(collection(db, 'materials'), limit(300))),
      getDocs(query(collection(db, 'mcqs'), limit(300))),
      getDocs(query(collection(db, 'payments'), limit(300))),
      getDocs(query(collection(db, 'pyqQuestions'), limit(300))),
      getDocs(query(collection(db, 'studyNotes'), limit(300))),
      getDocs(query(collection(db, 'onlineTests'), limit(300))),
      getDocs(query(collection(db, 'cmsPdfs'), limit(300))),
      getDocs(query(collection(db, 'announcements'), limit(100))),
    ]);
    return {
      subjectsCount: subjectsSnap.size,
      studentsCount: studentsSnap.size,
      chaptersCount: chaptersSnap.size,
      materialsCount: materialsSnap.size,
      mcqsCount: mcqsSnap.size,
      paymentsCount: paymentsSnap.size,
      pyqCount: pyqSnap.size,
      notesCount: notesSnap.size,
      onlineTestsCount: testsSnap.size,
      cmsPdfsCount: cmsPdfsSnap.size,
      announcementsCount: announcementsSnap.size,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_cloud_summary');
  }
}

const VALID_PLANNER_SUBJECTS = new Set<SubjectId>([
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);

const VALID_PLANNER_DAYS = new Set<StudyPlannerDay>([
  'daily',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
]);

const VALID_PLANNER_TASK_TYPES = new Set<StudyPlannerTaskType>([
  'daily_target',
  'chapter_reminder',
  'homework',
  'revision',
]);

const VALID_PLANNER_PRIORITIES = new Set<StudyPlannerPriority>(['low', 'medium', 'high']);

function sanitizePlannerDocId(raw: string, prefix: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `${prefix}_${Date.now()}`;
}

function sanitizeIsoDate(raw: string | null | undefined, allowEmpty: boolean): string {
  const s = String(raw || '').trim();
  if (!s && allowEmpty) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return allowEmpty ? '' : new Date().toISOString().slice(0, 10);
}

function sanitizeTimeHHMM(raw: string | null | undefined, allowEmpty: boolean, fallback = '07:00'): string {
  const s = String(raw || '').trim();
  if (!s && allowEmpty) return '';
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  return allowEmpty ? '' : fallback;
}

export async function syncPlannerConfigToFirestore(
  uid: string,
  config: Pick<
    StudyPlannerConfig,
    'daily_target_minutes' | 'daily_target_tasks' | 'exam_title' | 'exam_date' | 'reminders_enabled' | 'reminder_time'
  >
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) return false;
  const path = `students/${safeUid}/plannerConfig/main`;
  try {
    await ensureStudentParentDoc(safeUid);
    const ref = doc(db, 'students', safeUid, 'plannerConfig', 'main');
    const snap = await getDoc(ref);
    const mutableFields = {
      dailyTargetMinutes: Math.max(15, Math.min(720, Math.round(Number(config.daily_target_minutes) || 120))),
      dailyTargetTasks: Math.max(1, Math.min(20, Math.round(Number(config.daily_target_tasks) || 4))),
      examTitle: clamp(config.exam_title, 120),
      examDate: sanitizeIsoDate(config.exam_date, true),
      remindersEnabled: Boolean(config.reminders_enabled),
      reminderTime: sanitizeTimeHHMM(config.reminder_time, true, ''),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        ...mutableFields,
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncTimetableSlotToFirestore(
  uid: string,
  slot: StudyTimetableSlot
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) return false;
  const slotId = sanitizePlannerDocId(slot.slot_key || `slot_${slot.id}`, 'slot');
  const path = `students/${safeUid}/plannerTimetable/${slotId}`;
  try {
    await ensureStudentParentDoc(safeUid);
    const ref = doc(db, 'students', safeUid, 'plannerTimetable', slotId);
    const snap = await getDoc(ref);
    const dayOfWeek: StudyPlannerDay = VALID_PLANNER_DAYS.has(slot.day_of_week)
      ? slot.day_of_week
      : 'daily';
    const subject: SubjectId = VALID_PLANNER_SUBJECTS.has(slot.subject) ? slot.subject : 'hindi';
    const mutableFields = {
      dayOfWeek,
      subject,
      startTime: sanitizeTimeHHMM(slot.start_time, false, '06:00'),
      endTime: sanitizeTimeHHMM(slot.end_time, false, '07:00'),
      durationMinutes: Math.max(10, Math.min(480, Math.round(Number(slot.duration_minutes) || 60))),
      focusTopic: clamp(slot.focus_topic, 200),
      reminderEnabled: Boolean(slot.reminder_enabled),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        slotId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTimetableSlotFromFirestore(
  uid: string,
  slotKey: string
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  const slotId = sanitizePlannerDocId(slotKey, 'slot');
  if (!safeUid || !slotId) return false;
  const path = `students/${safeUid}/plannerTimetable/${slotId}`;
  try {
    await deleteDoc(doc(db, 'students', safeUid, 'plannerTimetable', slotId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncPlannerTaskToFirestore(
  uid: string,
  task: StudyPlannerTask
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) return false;
  const taskId = sanitizePlannerDocId(task.task_key || `task_${task.id}`, 'task');
  const path = `students/${safeUid}/plannerTasks/${taskId}`;
  try {
    await ensureStudentParentDoc(safeUid);
    const ref = doc(db, 'students', safeUid, 'plannerTasks', taskId);
    const snap = await getDoc(ref);
    const taskType: StudyPlannerTaskType = VALID_PLANNER_TASK_TYPES.has(task.task_type)
      ? task.task_type
      : 'daily_target';
    const subject: SubjectId = VALID_PLANNER_SUBJECTS.has(task.subject) ? task.subject : 'hindi';
    const priority: StudyPlannerPriority = VALID_PLANNER_PRIORITIES.has(task.priority)
      ? task.priority
      : 'medium';
    const status: 'pending' | 'completed' = task.status === 'completed' ? 'completed' : 'pending';
    const chapterIdStr = task.chapter_id ? `ch_${task.chapter_id}` : '';
    const mutableFields = {
      taskType,
      subject,
      chapterId: clamp(chapterIdStr, 64),
      chapterTitle: clamp(task.chapter_title, 200),
      title: clamp(task.title, 200, 'अध्ययन लक्ष्य'),
      notes: clamp(task.notes, 1000),
      dueDate: sanitizeIsoDate(task.due_date, false),
      reminderTime: sanitizeTimeHHMM(task.reminder_time, true, ''),
      plannedMinutes: Math.max(5, Math.min(480, Math.round(Number(task.planned_minutes) || 45))),
      priority,
      status,
      completedAt: status === 'completed' ? clamp(task.completed_at || new Date().toISOString(), 64) : '',
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        taskId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePlannerTaskFromFirestore(
  uid: string,
  taskKey: string
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  const taskId = sanitizePlannerDocId(taskKey, 'task');
  if (!safeUid || !taskId) return false;
  const path = `students/${safeUid}/plannerTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'students', safeUid, 'plannerTasks', taskId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface FirestorePlannerCloudSnapshot {
  hasConfig: boolean;
  timetableCount: number;
  tasksCount: number;
  syncedAtIso: string;
}

export async function loadStudentPlannerFromFirestore(
  uid: string
): Promise<FirestorePlannerCloudSnapshot | null> {
  const safeUid = clamp(uid, 128);
  if (!safeUid) return null;
  const path = `students/${safeUid}/plannerConfig/main`;
  try {
    const [configSnap, timetableSnap, tasksSnap] = await Promise.all([
      getDoc(doc(db, 'students', safeUid, 'plannerConfig', 'main')),
      getDocs(query(collection(db, 'students', safeUid, 'plannerTimetable'), limit(100))),
      getDocs(query(collection(db, 'students', safeUid, 'plannerTasks'), limit(200))),
    ]);
    return {
      hasConfig: configSnap.exists(),
      timetableCount: timetableSnap.size,
      tasksCount: tasksSnap.size,
      syncedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const VALID_DOUBT_LANGS = new Set<AiDoubtAnswerLanguage>(['hi', 'en', 'bilingual']);

export async function syncDoubtThreadAndMessagesToFirestore(
  uid: string,
  thread: AiDoubtThread,
  messages: AiDoubtMessage[]
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  if (!safeUid || !thread) return false;
  const threadId = sanitizePlannerDocId(thread.thread_key || `dbt_${thread.id}`, 'dbt');
  const threadPath = `students/${safeUid}/doubtThreads/${threadId}`;

  try {
    await ensureStudentParentDoc(safeUid);
    const threadRef = doc(db, 'students', safeUid, 'doubtThreads', threadId);
    const existingThreadSnap = await getDoc(threadRef);
    const safeSubject: SubjectId = VALID_PLANNER_SUBJECTS.has(thread.subject) ? thread.subject : 'hindi';
    const safeLang: AiDoubtAnswerLanguage = VALID_DOUBT_LANGS.has(thread.answer_language)
      ? thread.answer_language
      : 'hi';
    const mutableFields = {
      subject: safeSubject,
      title: clamp(thread.title, 200, 'अध्ययन प्रश्न'),
      answerLanguage: safeLang,
      messageCount: Math.max(0, Math.min(200, Math.round(Number(thread.message_count) || messages.length))),
      updatedAt: serverTimestamp(),
    };

    if (!existingThreadSnap.exists()) {
      await setDoc(threadRef, {
        uid: safeUid,
        threadId,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(threadRef, mutableFields);
    }

    for (const msg of messages) {
      const messageId = sanitizePlannerDocId(msg.message_key || `msg_${msg.id}`, 'msg');
      const msgRef = doc(db, 'students', safeUid, 'doubtThreads', threadId, 'messages', messageId);
      const msgSnap = await getDoc(msgRef);
      if (!msgSnap.exists()) {
        const msgLang: AiDoubtAnswerLanguage = VALID_DOUBT_LANGS.has(msg.answer_language)
          ? msg.answer_language
          : safeLang;
        await setDoc(msgRef, {
          uid: safeUid,
          threadId,
          messageId,
          sender: msg.sender === 'ai' ? 'ai' : 'student',
          content: clamp(msg.content, 30000, ''),
          hasImage: Boolean(msg.image_url),
          answerLanguage: msgLang,
          createdAt: serverTimestamp(),
        });
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, threadPath);
  }
}

export async function deleteDoubtThreadFromFirestore(
  uid: string,
  threadKey: string
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  const threadId = sanitizePlannerDocId(threadKey, 'dbt');
  if (!safeUid || !threadId) return false;
  const threadPath = `students/${safeUid}/doubtThreads/${threadId}`;

  try {
    const msgsSnap = await getDocs(
      query(collection(db, 'students', safeUid, 'doubtThreads', threadId, 'messages'), limit(200))
    );
    if (!msgsSnap.empty) {
      const batch = writeBatch(db);
      msgsSnap.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
    }
    await deleteDoc(doc(db, 'students', safeUid, 'doubtThreads', threadId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, threadPath);
  }
}

export async function syncDoubtSettingsToFirestore(settings: {
  free_daily_limit: number;
  premium_daily_limit: number;
  ai_enabled: boolean;
  allow_image_upload: boolean;
}): Promise<boolean> {
  const path = 'doubtSettings/main';
  try {
    await setDoc(doc(db, 'doubtSettings', 'main'), {
      freeDailyLimit: Math.max(0, Math.min(100, Math.round(Number(settings.free_daily_limit) || 0))),
      premiumDailyLimit: Math.max(1, Math.min(500, Math.round(Number(settings.premium_daily_limit) || 25))),
      aiEnabled: Boolean(settings.ai_enabled),
      allowImageUpload: Boolean(settings.allow_image_upload),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_NOTIF_CATEGORIES = new Set<NotificationCategory>([
  'announcement',
  'new_chapter',
  'new_notes',
  'exam_reminder',
  'test_reminder',
  'subscription_expiry',
]);

function sanitizeNotifDocId(notifKey: string): string {
  const cleaned = String(notifKey || 'notif').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 120);
  return cleaned || 'notif_item';
}

export async function syncStudentNotificationsToFirestore(
  uid: string,
  notifications: StudentNotificationItem[]
): Promise<boolean> {
  const safeUid = clamp(uid, 128);
  if (!safeUid || notifications.length === 0) return false;
  const basePath = `students/${safeUid}/notifications`;
  try {
    await ensureStudentParentDoc(safeUid);
    const items = notifications.slice(0, 40);
    for (const item of items) {
      const notifId = sanitizeNotifDocId(item.notif_key);
      const ref = doc(db, 'students', safeUid, 'notifications', notifId);
      const snap = await getDoc(ref);
      const safeCategory: NotificationCategory = VALID_NOTIF_CATEGORIES.has(item.category)
        ? item.category
        : 'announcement';
      const safePriority: AnnouncementPriority =
        item.priority === 'exam_alert' || item.priority === 'important' ? item.priority : 'info';

      if (!snap.exists()) {
        const payload: Record<string, unknown> = {
          uid: safeUid,
          notifId,
          sourceType: item.source === 'personal' ? 'personal' : 'announcement',
          category: safeCategory,
          priority: safePriority,
          titleHi: clamp(item.title_hi, 200, 'सूचना'),
          titleEn: clamp(item.title_en || item.title_hi, 200),
          messageHi: clamp(item.message_hi, 3000, 'संदेश'),
          messageEn: clamp(item.message_en || item.message_hi, 3000),
          isRead: Boolean(item.is_read),
          isDeleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (item.action_tab) payload.actionTab = clamp(item.action_tab, 40);
        if (item.subject_id) payload.subjectId = clamp(item.subject_id, 40);
        if (item.read_at) payload.readAt = clamp(item.read_at, 64);
        await setDoc(ref, payload);
      } else {
        const existing = snap.data() as Record<string, unknown>;
        const updates: Record<string, unknown> = {
          titleHi: clamp(item.title_hi, 200, 'सूचना'),
          titleEn: clamp(item.title_en || item.title_hi, 200),
          messageHi: clamp(item.message_hi, 3000, 'संदेश'),
          messageEn: clamp(item.message_en || item.message_hi, 3000),
          priority: safePriority,
          isRead: Boolean(item.is_read),
          isDeleted: Boolean(existing.isDeleted === true),
          updatedAt: serverTimestamp(),
        };
        if (item.read_at) updates.readAt = clamp(item.read_at, 64);
        await updateDoc(ref, updates);
      }
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, basePath);
  }
}

export async function markNotificationReadInFirestore(
  uid: string,
  notifKey: string,
  isRead: boolean
): Promise<void> {
  const safeUid = clamp(uid, 128);
  const notifId = sanitizeNotifDocId(notifKey);
  if (!safeUid || !notifId) return;
  const path = `students/${safeUid}/notifications/${notifId}`;
  try {
    const ref = doc(db, 'students', safeUid, 'notifications', notifId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      isRead: Boolean(isRead),
      readAt: isRead ? new Date().toISOString() : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNotificationFromFirestore(
  uid: string,
  notifKey: string
): Promise<void> {
  const safeUid = clamp(uid, 128);
  const notifId = sanitizeNotifDocId(notifKey);
  if (!safeUid || !notifId) return;
  const path = `students/${safeUid}/notifications/${notifId}`;
  try {
    const ref = doc(db, 'students', safeUid, 'notifications', notifId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        isRead: true,
        isDeleted: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncFcmTokenToFirestore(
  uid: string,
  token: string,
  platform = 'web'
): Promise<void> {
  const safeUid = clamp(uid, 128);
  const cleanToken = clamp(token, 512);
  if (!safeUid || cleanToken.length < 20) return;

  // Deterministic safe tokenId from prefix + suffix without non-id chars
  const safeIdBase = cleanToken.replace(/[^a-zA-Z0-9_\-]/g, '_');
  const tokenId = `fcm_${safeIdBase.slice(0, 24)}_${safeIdBase.slice(-16)}`;
  const path = `students/${safeUid}/fcmTokens/${tokenId}`;

  try {
    await ensureStudentParentDoc(safeUid);
    const ref = doc(db, 'students', safeUid, 'fcmTokens', tokenId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        tokenId,
        token: cleanToken,
        platform: clamp(platform, 40, 'web'),
        enabled: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        token: cleanToken,
        platform: clamp(platform, 40, 'web'),
        enabled: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const VALID_PAYMENT_UPI_APPS = new Set<UpiAppId>([
  'phonepe',
  'google_pay',
  'paytm',
  'navi',
  'bhim',
  'other_upi',
]);

function normalizeQrUrlForFirestore(rawUrl: string | null | undefined): string {
  const cleaned = clamp(rawUrl, 400);
  if (!cleaned) return '';
  if (
    /^\/api\/payment-qr\/[a-zA-Z0-9._\-]+$/.test(cleaned) ||
    /^https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+$/.test(cleaned)
  ) {
    return cleaned;
  }
  return '';
}

export async function savePaymentSettingsToFirestore(settings: PaymentSettings): Promise<boolean> {
  const path = 'settings/payment';
  const rawUpiId = clamp(settings.upi_id, 120);
  const safeUpiId = /^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(rawUpiId) ? rawUpiId : '';
  const rawPhone = String(settings.phonepe_number || '').replace(/[\s\-()]/g, '').trim().slice(0, 24);
  const safePhone = /^\+?[0-9]{10,15}$/.test(rawPhone) ? rawPhone : '';
  const safePrice = Math.max(1, Math.min(100000, Math.round(Number(settings.course_price_inr) || 49)));
  const safePayee = clamp(settings.payee_name, 120, 'MR, RITESH BABU');
  const safeQrUrl = normalizeQrUrlForFirestore(settings.qr_image_url);
  const safeQrName = clamp(settings.qr_original_name, 200);
  const safeUpdatedBy = clamp(settings.updated_by, 120, 'MR, RITESH BABU');

  try {
    await setDoc(doc(db, 'settings', 'payment'), {
      upiId: safeUpiId,
      phonePeNumber: safePhone,
      payeeName: safePayee,
      coursePriceInr: safePrice,
      qrImageUrl: safeQrUrl,
      qrOriginalName: safeQrName,
      manualUpiEnabled: Boolean(settings.manual_upi_enabled),
      updatedBy: safeUpdatedBy,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadPaymentSettingsFromFirestore(): Promise<PaymentSettings | null> {
  const path = 'settings/payment';
  try {
    const snap = await getDoc(doc(db, 'settings', 'payment'));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    return {
      upi_id: typeof raw.upiId === 'string' ? raw.upiId : '',
      phonepe_number: typeof raw.phonePeNumber === 'string' ? raw.phonePeNumber : '',
      payee_name: typeof raw.payeeName === 'string' && raw.payeeName ? raw.payeeName : 'MR, RITESH BABU',
      course_price_inr: Math.max(1, Math.min(100000, Number(raw.coursePriceInr) || 49)),
      qr_image_url: typeof raw.qrImageUrl === 'string' ? raw.qrImageUrl : '',
      qr_original_name: typeof raw.qrOriginalName === 'string' ? raw.qrOriginalName : '',
      manual_upi_enabled: raw.manualUpiEnabled !== false,
      updated_by: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'MR, RITESH BABU',
      updatedAt: firestoreTimestampToIso(raw.updatedAt) || new Date().toISOString(),
      updated_at: firestoreTimestampToIso(raw.updatedAt) || new Date().toISOString(),
    } as PaymentSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function normalizeScreenshotUrlForFirestore(rawUrl: string | null | undefined): string {
  const cleaned = clamp(rawUrl, 400);
  if (!cleaned) return '';
  if (
    /^\/api\/payment-screenshots\/[a-zA-Z0-9._\-]+$/.test(cleaned) ||
    /^https:\/\/[a-zA-Z0-9._\-/=?&%:+~]+$/.test(cleaned)
  ) {
    return cleaned;
  }
  return '';
}

export async function syncManualUpiSubmissionToFirestore(
  submission: ManualUpiPaymentRecord,
  firebaseUid: string
): Promise<boolean> {
  const safeUid = clamp(firebaseUid, 128);
  const submissionId = sanitizePlannerDocId(submission.submission_key || `manupi_${submission.id}`, 'manupi');
  if (!safeUid || !submissionId) return false;
  const path = `manualPayments/${submissionId}`;

  const safeUtr = String(submission.utr_number || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 64);
  if (safeUtr.length < 6) return false;

  const safeApp: UpiAppId = VALID_PAYMENT_UPI_APPS.has(submission.upi_app)
    ? submission.upi_app
    : 'phonepe';
  const safeScreenshotUrl = normalizeScreenshotUrlForFirestore(submission.screenshot_url);

  try {
    await ensureStudentParentDoc(safeUid);
    const ref = doc(db, 'manualPayments', submissionId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        submissionId,
        studentUid: safeUid,
        studentName: clamp(submission.student_name, 100, 'Student'),
        studentEmail: clamp(submission.student_email, 160),
        studentPhone: clamp(submission.student_phone, 24),
        utrNumber: safeUtr,
        amountInr: Math.max(1, Math.min(100000, Math.round(Number(submission.amount_inr) || 49))),
        upiApp: safeApp,
        payerNote: clamp(submission.payer_note, 300),
        screenshotUrl: safeScreenshotUrl,
        status: 'pending',
        adminNote: '',
        verifiedBy: '',
        expiryDate: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyManualUpiSubmissionInFirestore(params: {
  submission: ManualUpiPaymentRecord;
  action: 'approve' | 'reject';
  adminNote?: string;
  verifiedBy?: string;
  expiryDate?: string | null;
  studentFirebaseUid?: string | null;
}): Promise<boolean> {
  const { submission, action } = params;
  const submissionId = sanitizePlannerDocId(submission.submission_key || `manupi_${submission.id}`, 'manupi');
  const path = `manualPayments/${submissionId}`;
  const safeUid = clamp(params.studentFirebaseUid || submission.student_uid || `local_${submission.student_id}`, 128);
  const safeStatus = action === 'approve' ? 'approved' : 'rejected';
  const safeAdminNote = clamp(params.adminNote ?? submission.admin_note, 300);
  const safeVerifiedBy = clamp(params.verifiedBy || submission.verified_by || 'MR, RITESH BABU', 120, 'MR, RITESH BABU');
  const safeExpiry = action === 'approve' ? clamp(params.expiryDate || submission.expiry_date || '', 64) : '';
  const safeApp: UpiAppId = VALID_PAYMENT_UPI_APPS.has(submission.upi_app)
    ? submission.upi_app
    : 'phonepe';
  const safeUtr = String(submission.utr_number || '')
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 64) || `UTR${submission.id}`;
  const safeScreenshotUrl = normalizeScreenshotUrlForFirestore(submission.screenshot_url);

  try {
    const ref = doc(db, 'manualPayments', submissionId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: safeStatus,
        adminNote: safeAdminNote,
        verifiedBy: safeVerifiedBy,
        expiryDate: safeExpiry,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        submissionId,
        studentUid: safeUid,
        studentName: clamp(submission.student_name, 100, 'Student'),
        studentEmail: clamp(submission.student_email, 160),
        studentPhone: clamp(submission.student_phone, 24),
        utrNumber: safeUtr,
        amountInr: Math.max(1, Math.min(100000, Math.round(Number(submission.amount_inr) || 49))),
        upiApp: safeApp,
        payerNote: clamp(submission.payer_note, 300),
        screenshotUrl: safeScreenshotUrl,
        status: safeStatus,
        adminNote: safeAdminNote,
        verifiedBy: safeVerifiedBy,
        expiryDate: safeExpiry,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (action === 'approve' && params.studentFirebaseUid && safeExpiry) {
      await syncStudentSubToFirestore(params.studentFirebaseUid, 'activate', safeExpiry);
      const paymentDocId = `man_${submission.id}`;
      await setDoc(doc(db, 'payments', paymentDocId), {
        studentUid: params.studentFirebaseUid,
        razorpayOrderId: submissionId,
        razorpayPaymentId: `UTR_${safeUtr}`.slice(0, 120),
        planName: 'Premium Student Plan',
        amountPaise: Math.max(100, Math.min(1000000, Math.round((Number(submission.amount_inr) || 49) * 100))),
        upiApp: safeApp,
        status: 'verified',
        paymentDate: new Date().toISOString(),
        expiryDate: safeExpiry,
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}




