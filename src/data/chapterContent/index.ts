import type { ChapterItem, McqQuestion, StudyMaterial, StudyNoteItem, SubjectId } from '../../types';
import { HINDI_CH1_MITRATA } from './hindiCh1Mitrata';
import {
  type BundledChapterContent,
  type VerifiedChapterCounts,
  computeVerifiedChapterCounts,
  isValidRealMcq,
  isValidRealNote,
  isValidRealQa,
} from './types';

export type { BundledChapterContent, VerifiedChapterCounts };
export { computeVerifiedChapterCounts, isValidRealMcq, isValidRealNote, isValidRealQa };

/**
 * Registry of real bundled chapter content stored directly in the app code.
 * Keyed by `${subjectId}:${chapterNumber}`.
 */
export const BUNDLED_CHAPTER_CONTENT: Record<string, BundledChapterContent> = {
  [HINDI_CH1_MITRATA.chapterKey]: HINDI_CH1_MITRATA,
};

export function getBundledChapterContent(
  subjectId: SubjectId | string,
  chapterNumber: number
): BundledChapterContent | null {
  return BUNDLED_CHAPTER_CONTENT[`${subjectId}:${chapterNumber}`] || null;
}

export function getBundledStudyNoteForChapter(
  subjectId: SubjectId | string,
  chapterNumber: number,
  chapterId: number | null
): StudyNoteItem | null {
  const entry = getBundledChapterContent(subjectId, chapterNumber);
  if (!entry) return null;
  return {
    ...entry.studyNote,
    chapter_id: chapterId,
  };
}

function normalizeDedupeKey(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Merge API materials with bundled code-data materials for a subject's chapters.
 * Bundled items are bound to each chapter's real `chapter.id`, deduplicated cleanly
 * against API rows by title/question + category, and strictly filtered by real-content validity
 * so fake/empty rows never inflate counts or render empty stubs.
 */
export function mergeMaterialsWithBundled(
  subjectId: SubjectId,
  chapters: ChapterItem[],
  apiMaterials: StudyMaterial[]
): StudyMaterial[] {
  const result: StudyMaterial[] = [];
  const seenKeys = new Set<string>();

  for (const ch of chapters) {
    const entry = getBundledChapterContent(subjectId, ch.chapter_number);
    if (!entry) continue;
    for (const item of [...entry.notes, ...entry.qa]) {
      const bound: StudyMaterial = {
        ...item,
        chapter_id: ch.id,
        chapter_title_hi: ch.title_hi,
        chapter_title_en: ch.title_en,
      };
      if (!isValidRealNote(bound) && !isValidRealQa(bound)) continue;
      const dedupeKey = `${bound.chapter_id}|${bound.category}|${normalizeDedupeKey(bound.title_hi || bound.title_en)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      result.push(bound);
    }
  }

  for (const apiItem of apiMaterials) {
    if (apiItem.subject_id !== subjectId) continue;
    if (apiItem.category === 'board_paper') {
      result.push(apiItem);
      continue;
    }
    if (!isValidRealNote(apiItem) && !isValidRealQa(apiItem)) continue;
    const dedupeKey = `${apiItem.chapter_id ?? 'null'}|${apiItem.category}|${normalizeDedupeKey(apiItem.title_hi || apiItem.title_en)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    result.push(apiItem);
  }

  return result;
}

/**
 * Merge API MCQs with bundled code-data MCQs for a subject's chapters.
 * Bundled MCQs are bound to each chapter's real `chapter.id`, deduplicated cleanly
 * against API rows by normalized question text, and strictly validated.
 */
export function mergeMcqsWithBundled(
  subjectId: SubjectId,
  chapters: ChapterItem[],
  apiMcqs: McqQuestion[]
): McqQuestion[] {
  const result: McqQuestion[] = [];
  const seenKeys = new Set<string>();

  for (const ch of chapters) {
    const entry = getBundledChapterContent(subjectId, ch.chapter_number);
    if (!entry) continue;
    for (const item of entry.mcqs) {
      const bound: McqQuestion = {
        ...item,
        chapter_id: ch.id,
        chapter_title_hi: ch.title_hi,
        chapter_title_en: ch.title_en,
      };
      if (!isValidRealMcq(bound)) continue;
      const dedupeKey = `${bound.chapter_id}|${normalizeDedupeKey(bound.question_hi || bound.question_en)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      result.push(bound);
    }
  }

  for (const apiItem of apiMcqs) {
    if (apiItem.subject_id !== subjectId) continue;
    if (!isValidRealMcq(apiItem)) continue;
    const dedupeKey = `${apiItem.chapter_id ?? 'null'}|${normalizeDedupeKey(apiItem.question_hi || apiItem.question_en)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    result.push(apiItem);
  }

  return result;
}
