import type { McqQuestion, StudyMaterial, StudyNoteItem, SubjectId } from '../../types';

/**
 * Bundled chapter content stored directly in the application source code.
 * Every chapter is keyed by `subjectId` + `chapterNumber` and dynamically linked
 * to the chapter's live database `id` when rendered.
 */
export interface BundledChapterContent {
  subjectId: SubjectId;
  chapterNumber: number;
  chapterKey: string;
  /** Detailed study note shown inside the Definitions / Summary tab of the Chapter Hub. */
  studyNote: StudyNoteItem;
  /** Full chapter notes shown inside the Notes tab. */
  notes: StudyMaterial[];
  /** Verified Q&A items — every item MUST include a substantive multi-line answer. */
  qa: StudyMaterial[];
  /** Verified MCQ items — every item MUST include all 4 options A-D and a valid correct_option. */
  mcqs: McqQuestion[];
}

export interface VerifiedChapterCounts {
  notesCount: number;
  short2mCount: number;
  medium3mCount: number;
  long5mCount: number;
  importantQaCount: number;
  qaCount: number;
  mcqCount: number;
}

const VALID_OPTIONS = new Set(['A', 'B', 'C', 'D']);

function normalizeText(value?: string | null): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Genuine Note validator:
 * A note counts ONLY if it has a non-empty title AND meaningful body text
 * (at least 40 characters of real written note content).
 */
export function isValidRealNote(item?: Partial<StudyMaterial> | null): boolean {
  if (!item) return false;
  if (item.category !== 'note' && item.category !== 'book') return false;
  if (item.published === 0) return false;
  const title = normalizeText(item.title_hi) || normalizeText(item.title_en);
  if (title.length < 2) return false;
  if (item.category === 'book' && normalizeText(item.pdf_filename).length > 0 && item.pdf_filename !== 'LOCKED_PREMIUM') {
    return true;
  }
  const bodyHi = normalizeText(item.content_hi);
  const bodyEn = normalizeText(item.content_en);
  return bodyHi.length >= 40 || bodyEn.length >= 40;
}

/**
 * Genuine Q&A validator:
 * A Q&A counts ONLY if it has a non-empty question/title AND a real answer
 * (at least 15 characters — question-only rows are NEVER counted).
 */
export function isValidRealQa(item?: Partial<StudyMaterial> | null): boolean {
  if (!item) return false;
  if (
    item.category !== 'very_short_answer' &&
    item.category !== 'short_answer' &&
    item.category !== 'long_answer' &&
    item.category !== 'important_qa'
  ) {
    return false;
  }
  if (item.published === 0) return false;
  const question = normalizeText(item.title_hi) || normalizeText(item.title_en) || normalizeText(item.content_hi) || normalizeText(item.content_en);
  if (question.length < 4) return false;
  const answerHi = normalizeText(item.answer_hi);
  const answerEn = normalizeText(item.answer_en);
  return answerHi.length >= 15 || answerEn.length >= 15;
}

/**
 * Genuine MCQ validator:
 * An MCQ counts ONLY if it has a non-empty question, ALL 4 non-empty options (A/B/C/D),
 * and a valid correct_option ('A' | 'B' | 'C' | 'D').
 */
export function isValidRealMcq(item?: Partial<McqQuestion> | null): boolean {
  if (!item) return false;
  if (item.published === 0) return false;
  const question = normalizeText(item.question_hi) || normalizeText(item.question_en);
  if (question.length < 4) return false;
  const optA = normalizeText(item.option_a_hi) || normalizeText(item.option_a_en);
  const optB = normalizeText(item.option_b_hi) || normalizeText(item.option_b_en);
  const optC = normalizeText(item.option_c_hi) || normalizeText(item.option_c_en);
  const optD = normalizeText(item.option_d_hi) || normalizeText(item.option_d_en);
  if (!optA || !optB || !optC || !optD) return false;
  const correct = String(item.correct_option || '').trim().toUpperCase();
  return VALID_OPTIONS.has(correct);
}

/**
 * Compute strict, real-content-backed counts for a single chapter from loaded materials & MCQs.
 * Zero hardcoded or inflated counts.
 */
export function computeVerifiedChapterCounts(
  chapterMaterials: StudyMaterial[],
  chapterMcqs: McqQuestion[]
): VerifiedChapterCounts {
  let notesCount = 0;
  let short2mCount = 0;
  let medium3mCount = 0;
  let long5mCount = 0;
  let importantQaCount = 0;

  for (const m of chapterMaterials) {
    if (isValidRealNote(m)) {
      notesCount += 1;
    } else if (isValidRealQa(m)) {
      if (m.category === 'very_short_answer') short2mCount += 1;
      else if (m.category === 'short_answer') medium3mCount += 1;
      else if (m.category === 'long_answer') long5mCount += 1;
      else if (m.category === 'important_qa') importantQaCount += 1;
    }
  }

  const mcqCount = chapterMcqs.filter((q) => isValidRealMcq(q)).length;
  const qaCount = short2mCount + medium3mCount + long5mCount + importantQaCount;

  return {
    notesCount,
    short2mCount,
    medium3mCount,
    long5mCount,
    importantQaCount,
    qaCount,
    mcqCount,
  };
}
