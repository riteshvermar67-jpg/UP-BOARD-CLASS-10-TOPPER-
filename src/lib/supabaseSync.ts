import { ensureSupabaseClient, supabase, isSupabaseConfigured } from './supabase.ts';
import type {
  ChapterItem,
  ContentLabel,
  DifficultyLevel,
  MaterialCategory,
  McqQuestion,
  StudyMaterial,
  SubjectId,
  SubjectMeta,
} from '../types.ts';
import { SUBJECT_MAP } from '../data/syllabus.ts';

// Explicit numeric subject_id mapping for UP Board Class 10 Supabase schema
// Hindi = 1, English = 2, Mathematics = 3, Science = 4, Social Science = 5, Art/Drawing = 6
export const SUBJECT_NUMERIC_ID_MAP: Record<SubjectId, number> = {
  hindi: 1,
  english: 2,
  maths: 3,
  science: 4,
  social_science: 5,
  drawing: 6,
};

const NUMERIC_TO_SUBJECT_ID: Record<number, SubjectId> = {
  1: 'hindi',
  2: 'english',
  3: 'maths',
  4: 'science',
  5: 'social_science',
  6: 'drawing',
};

export interface SupabaseStudentProfile {
  id: string;
  auth_user_id: string;
  firebase_uid: string | null;
  full_name: string;
  email: string;
  phone: string;
  class_name: string;
  account_status: 'active' | 'inactive';
  subscription_status: 'free' | 'active';
  subscription_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupabaseSubjectRow {
  id: SubjectId | number | string;
  code?: string;
  name?: string;
  name_hi?: string;
  name_en?: string;
  tagline_hi?: string;
  tagline_en?: string;
  theory_marks?: number;
  internal_marks?: number;
  book_title_hi?: string;
  book_title_en?: string;
  exam_pattern_hi?: string;
  exam_pattern_en?: string;
  updated_at?: string;
}

export interface SupabaseChapterRow {
  id: number | string;
  subject_id: SubjectId | number | string;
  unit_hi?: string;
  unit_en?: string;
  chapter_number?: number;
  title_hi?: string;
  title_en?: string;
  marks_weightage?: string;
  is_official_2026_27?: boolean | number;
  syllabus_notes_hi?: string;
  syllabus_notes_en?: string;
}

export interface SupabaseBookRow {
  id: number;
  subject_id: SubjectId | number | string;
  chapter_id: number | null;
  title: string;
  description: string;
  chapter_label: string;
  content_type: 'book' | 'syllabus' | 'model_paper' | 'board_paper' | 'pyq' | 'notes' | 'practice_sheet';
  exam_year: number | null;
  official_url: string;
  source: string;
  is_premium: boolean;
  published: boolean;
  verified: boolean;
}

export interface SupabaseQuestionRow {
  id?: number;
  subject_id: SubjectId | number | string;
  chapter_id: number | null;
  question_type?: 'mcq' | 'note' | 'important_qa' | 'very_short_answer' | 'short_answer' | 'long_answer';
  content_label?: 'verified' | 'practice';
  difficulty?: 'easy' | 'medium' | 'hard';
  question_hi?: string;
  question_en?: string;
  option_a_hi?: string | null;
  option_b_hi?: string | null;
  option_c_hi?: string | null;
  option_d_hi?: string | null;
  option_a_en?: string | null;
  option_b_en?: string | null;
  option_c_en?: string | null;
  option_d_en?: string | null;
  is_premium?: boolean;
  is_mock_eligible?: boolean;
  published?: boolean;
}

export interface SupabaseAnswerRow {
  id?: number;
  question_id: number;
  correct_option?: 'A' | 'B' | 'C' | 'D' | null;
  answer_hi?: string;
  answer_en?: string;
  explanation_hi?: string;
  explanation_en?: string;
  is_premium?: boolean;
  published?: boolean;
}

export interface SupabasePyqRow {
  id?: number;
  subject_id: SubjectId | number | string;
  chapter_id: number | null;
  exam_year: number;
  question_type: 'mcq' | 'very_short' | 'short' | 'long' | 'important';
  question_hi: string;
  question_en: string;
  answer_hi: string;
  answer_en: string;
  official_pdf_url: string | null;
  source: string;
  verified: boolean;
  is_premium: boolean;
  published: boolean;
}

type RawRow = Record<string, unknown>;

const asStr = (value: unknown, fallback = ''): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
};

const asNum = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
};

const asBool = (value: unknown, fallback = false): boolean => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true' || v === '1' || v === 'yes') return true;
    if (v === 'false' || v === '0' || v === 'no') return false;
  }
  return fallback;
};

const normalizeCorrectOption = (raw: unknown): 'A' | 'B' | 'C' | 'D' | undefined => {
  const s = asStr(raw).trim().toUpperCase();
  if (s === 'A' || s === 'B' || s === 'C' || s === 'D') return s;
  if (s === 'OPTION_A' || s === '1') return 'A';
  if (s === 'OPTION_B' || s === '2') return 'B';
  if (s === 'OPTION_C' || s === '3') return 'C';
  if (s === 'OPTION_D' || s === '4') return 'D';
  return undefined;
};

export function inferSubjectIdFromValue(raw: unknown): SubjectId | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return NUMERIC_TO_SUBJECT_ID[raw] || null;
  }
  const s = asStr(raw).trim().toLowerCase();
  if (!s) return null;
  if (/^\d+$/.test(s)) {
    return NUMERIC_TO_SUBJECT_ID[Number(s)] || null;
  }
  if (s === 'hindi' || s.includes('hindi') || s.includes('हिंदी') || s.includes('हिन्दी') || s === '901') {
    return 'hindi';
  }
  if (s === 'english' || s.includes('english') || s.includes('अंग्रेजी') || s.includes('अंग्रेज़ी') || s === '917') {
    return 'english';
  }
  if (
    s === 'maths' ||
    s === 'math' ||
    s.includes('math') ||
    s.includes('गणित') ||
    s === '928'
  ) {
    return 'maths';
  }
  if (s === 'science' || (s.includes('science') && !s.includes('social')) || s === 'विज्ञान' || s === '931') {
    return 'science';
  }
  if (
    s === 'social_science' ||
    s === 'social science' ||
    s === 'sst' ||
    s.includes('social') ||
    s.includes('सामाजिक') ||
    s === '932'
  ) {
    return 'social_science';
  }
  if (
    s === 'drawing' ||
    s === 'art' ||
    s.includes('art') ||
    s.includes('draw') ||
    s.includes('कला') ||
    s.includes('चित्र') ||
    s === '936'
  ) {
    return 'drawing';
  }
  return null;
}

function inferSubjectIdFromRow(row: RawRow): SubjectId | null {
  return (
    inferSubjectIdFromValue(row.subject_id) ||
    inferSubjectIdFromValue(row.id) ||
    inferSubjectIdFromValue(row.slug) ||
    inferSubjectIdFromValue(row.code) ||
    inferSubjectIdFromValue(row.name_en) ||
    inferSubjectIdFromValue(row.name) ||
    inferSubjectIdFromValue(row.title_en) ||
    inferSubjectIdFromValue(row.title) ||
    inferSubjectIdFromValue(row.name_hi) ||
    inferSubjectIdFromValue(row.title_hi)
  );
}

// Cache actual Supabase subjects rows so chapters/questions use exact DB subject_id type (1..6 vs 'hindi'..'drawing')
let cachedRawSubjectKeyMap: Partial<Record<SubjectId, string | number>> | null = null;
let cachedSubjectsList: SubjectMeta[] | null = null;

function buildSubjectKeyCandidates(subjectId: SubjectId): Array<string | number> {
  const candidates: Array<string | number> = [];
  const cachedKey = cachedRawSubjectKeyMap?.[subjectId];
  if (cachedKey !== undefined && cachedKey !== null && cachedKey !== '') {
    candidates.push(cachedKey);
  }
  const numericId = SUBJECT_NUMERIC_ID_MAP[subjectId];
  if (!candidates.includes(numericId)) {
    candidates.push(numericId);
  }
  if (!candidates.includes(subjectId)) {
    candidates.push(subjectId);
  }
  return candidates;
}

function mapRawSubjectToMeta(row: RawRow): { meta: SubjectMeta; rawKey: string | number } | null {
  const subjectId = inferSubjectIdFromRow(row);
  if (!subjectId) return null;
  const visualDefaults = SUBJECT_MAP[subjectId];
  const rawKey = (typeof row.id === 'number' || typeof row.id === 'string') ? row.id : subjectId;
  const nameHi = asStr(row.name_hi || row.title_hi || row.name || row.title || visualDefaults.name_hi).trim();
  const nameEn = asStr(row.name_en || row.title_en || row.name || row.title || visualDefaults.name_en).trim();

  return {
    rawKey,
    meta: {
      id: subjectId,
      code: asStr(row.code, visualDefaults.code),
      name_hi: nameHi || visualDefaults.name_hi,
      name_en: nameEn || visualDefaults.name_en,
      tagline_hi: asStr(row.tagline_hi || row.description_hi || row.description || visualDefaults.tagline_hi),
      tagline_en: asStr(row.tagline_en || row.description_en || row.description || visualDefaults.tagline_en),
      theory_marks: asNum(row.theory_marks, visualDefaults.theory_marks),
      internal_marks: asNum(row.internal_marks, visualDefaults.internal_marks),
      image_url: visualDefaults.image_url,
      svg_theme: visualDefaults.svg_theme,
      book_title_hi: asStr(row.book_title_hi, visualDefaults.book_title_hi),
      book_title_en: asStr(row.book_title_en, visualDefaults.book_title_en),
      exam_pattern_hi: asStr(row.exam_pattern_hi, visualDefaults.exam_pattern_hi),
      exam_pattern_en: asStr(row.exam_pattern_en, visualDefaults.exam_pattern_en),
    },
  };
}

function mapRawChapterToItem(row: RawRow, fallbackSubjectId?: SubjectId, index = 0): ChapterItem | null {
  const id = asNum(row.id, index + 1);
  if (!Number.isFinite(id) || id <= 0) return null;
  const subjectId = inferSubjectIdFromValue(row.subject_id) || fallbackSubjectId;
  if (!subjectId) return null;

  const titleHi = asStr(
    row.title_hi || row.chapter_name_hi || row.name_hi || row.title || row.chapter_name || row.name
  ).trim();
  const titleEn = asStr(
    row.title_en || row.chapter_name_en || row.name_en || row.english_title || titleHi
  ).trim();

  const unitHi = asStr(row.unit_hi || row.unit || row.section_hi || row.section, '').trim();
  const unitEn = asStr(row.unit_en || row.unit || row.section_en || row.section || unitHi, '').trim();
  const chapterNumber = asNum(row.chapter_number ?? row.order_no ?? row.chapter_no ?? row.number, index + 1);

  return {
    id,
    subject_id: subjectId,
    unit_hi: unitHi || (subjectId === 'drawing' ? 'कला एवं आलेखन' : 'अध्याय सूची'),
    unit_en: unitEn || (subjectId === 'drawing' ? 'Art & Drawing' : 'Chapters'),
    chapter_number: chapterNumber > 0 ? chapterNumber : index + 1,
    title_hi: titleHi || `अध्याय ${chapterNumber}`,
    title_en: titleEn || titleHi || `Chapter ${chapterNumber}`,
    marks_weightage: asStr(row.marks_weightage || row.marks || ''),
    is_official_2026_27: asBool(row.is_official_2026_27, true) ? 1 : 0,
    syllabus_notes_hi: asStr(row.syllabus_notes_hi || row.description_hi || row.description || row.summary || ''),
    syllabus_notes_en: asStr(row.syllabus_notes_en || row.description_en || row.description || row.summary || ''),
    notes_count: 0,
    qa_count: 0,
    mcq_count: 0,
  };
}

function mapRawQuestionRows(
  rows: RawRow[],
  fallbackSubjectId?: SubjectId
): { mcqs: McqQuestion[]; materials: StudyMaterial[] } {
  const mcqs: McqQuestion[] = [];
  const materials: StudyMaterial[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.published !== undefined && !asBool(row.published, true)) {
      continue;
    }

    const subjectId = inferSubjectIdFromValue(row.subject_id) || fallbackSubjectId;
    if (!subjectId) continue;

    const id = asNum(row.id, i + 1);
    const chapterIdRaw = row.chapter_id;
    const chapterId = chapterIdRaw === null || chapterIdRaw === undefined || chapterIdRaw === ''
      ? null
      : asNum(chapterIdRaw, 0) || null;

    // Resolve linked answer object if joined from `answers(*)`
    const answersField = row.answers;
    const linkedAnswer: RawRow | null = Array.isArray(answersField)
      ? ((answersField[0] as RawRow | undefined) || null)
      : (answersField && typeof answersField === 'object' ? (answersField as RawRow) : null);

    const rawType = asStr(row.question_type || row.type || row.category, '').trim().toLowerCase();
    const rawOptionsArr = Array.isArray(row.options) ? row.options.map((o) => asStr(o)) : null;

    const optAHi = asStr(row.option_a_hi || row.option_a || rawOptionsArr?.[0] || '').trim();
    const optBHi = asStr(row.option_b_hi || row.option_b || rawOptionsArr?.[1] || '').trim();
    const optCHi = asStr(row.option_c_hi || row.option_c || rawOptionsArr?.[2] || '').trim();
    const optDHi = asStr(row.option_d_hi || row.option_d || rawOptionsArr?.[3] || '').trim();

    const optAEn = asStr(row.option_a_en || optAHi).trim();
    const optBEn = asStr(row.option_b_en || optBHi).trim();
    const optCEn = asStr(row.option_c_en || optCHi).trim();
    const optDEn = asStr(row.option_d_en || optDHi).trim();

    const hasMcqOptions = Boolean(optAHi && optBHi);
    const isMcq = rawType === 'mcq' || rawType === 'objective' || (!rawType && hasMcqOptions);

    const questionHi = asStr(
      row.question_hi || row.question_text || row.question || row.title_hi || row.title || ''
    ).trim();
    const questionEn = asStr(row.question_en || questionHi).trim();

    const answerHi = asStr(
      linkedAnswer?.answer_hi || row.answer_hi || row.answer || row.solution || row.content_hi || ''
    ).trim();
    const answerEn = asStr(
      linkedAnswer?.answer_en || row.answer_en || answerHi
    ).trim();
    const explanationHi = asStr(
      linkedAnswer?.explanation_hi || row.explanation_hi || row.explanation || ''
    ).trim();
    const explanationEn = asStr(
      linkedAnswer?.explanation_en || row.explanation_en || explanationHi
    ).trim();

    const correctOpt = normalizeCorrectOption(
      linkedAnswer?.correct_option ?? row.correct_option ?? row.correct_answer ?? row.answer
    );

    const contentLabel: ContentLabel =
      asStr(row.content_label).toLowerCase() === 'practice' ? 'practice' : 'verified';
    const rawDifficulty = asStr(row.difficulty).toLowerCase();
    const difficulty: DifficultyLevel =
      rawDifficulty === 'easy' || rawDifficulty === 'hard' ? rawDifficulty : 'medium';
    const isPremium = asBool(row.is_premium, false) ? 1 : 0;
    const createdAt = asStr(row.created_at, new Date().toISOString());

    if (isMcq && questionHi) {
      mcqs.push({
        id,
        subject_id: subjectId,
        chapter_id: chapterId,
        content_label: contentLabel,
        difficulty,
        question_hi: questionHi,
        question_en: questionEn,
        option_a_hi: optAHi,
        option_b_hi: optBHi,
        option_c_hi: optCHi,
        option_d_hi: optDHi,
        option_a_en: optAEn,
        option_b_en: optBEn,
        option_c_en: optCEn,
        option_d_en: optDEn,
        correct_option: correctOpt,
        explanation_hi: explanationHi,
        explanation_en: explanationEn,
        is_premium: isPremium,
        is_mock_eligible: asBool(row.is_mock_eligible, true) ? 1 : 0,
        published: 1,
        locked: false,
        created_at: createdAt,
      });
    } else if (questionHi || answerHi) {
      const validCategories: MaterialCategory[] = [
        'book',
        'note',
        'important_qa',
        'very_short_answer',
        'short_answer',
        'long_answer',
        'board_paper',
      ];
      const mappedCategory: MaterialCategory = validCategories.includes(rawType as MaterialCategory)
        ? (rawType as MaterialCategory)
        : 'important_qa';

      materials.push({
        id,
        subject_id: subjectId,
        chapter_id: chapterId,
        category: mappedCategory,
        content_label: contentLabel,
        title_hi: questionHi || asStr(row.title_hi || row.title || ''),
        title_en: questionEn || asStr(row.title_en || questionHi || ''),
        content_hi: asStr(row.content_hi || explanationHi || ''),
        content_en: asStr(row.content_en || explanationEn || ''),
        answer_hi: answerHi,
        answer_en: answerEn,
        exam_year: row.exam_year ? asNum(row.exam_year, 0) || null : null,
        pdf_filename: null,
        pdf_original_name: null,
        is_premium: isPremium,
        published: 1,
        locked: false,
        verified_by: 'Supabase',
        created_at: createdAt,
      });
    }
  }

  return { mcqs, materials };
}

// =============================================================================
// PRIMARY SUPABASE DATA FETCHERS (NO LOCAL / HARDCODED DATA FALLBACK!)
// =============================================================================

export async function fetchSubjectsFromSupabase(): Promise<{
  subjects: SubjectMeta[];
  rawKeyMap: Partial<Record<SubjectId, string | number>>;
  error: string | null;
}> {
  const client = await ensureSupabaseClient();
  if (!client) {
    return {
      subjects: [],
      rawKeyMap: {},
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    const { data, error } = await client
      .from('subjects')
      .select('*')
      .order('id', { ascending: true });

    if (error) {
      return { subjects: [], rawKeyMap: {}, error: error.message };
    }

    const rows = (data || []) as RawRow[];
    const keyMap: Partial<Record<SubjectId, string | number>> = {};
    const mapped: SubjectMeta[] = [];
    const seen = new Set<SubjectId>();

    for (const row of rows) {
      const result = mapRawSubjectToMeta(row);
      if (result && !seen.has(result.meta.id)) {
        seen.add(result.meta.id);
        keyMap[result.meta.id] = result.rawKey;
        mapped.push(result.meta);
      }
    }

    cachedRawSubjectKeyMap = keyMap;
    cachedSubjectsList = mapped;

    return { subjects: mapped, rawKeyMap: keyMap, error: null };
  } catch (err) {
    return {
      subjects: [],
      rawKeyMap: {},
      error: err instanceof Error ? err.message : 'Failed to fetch subjects from Supabase.',
    };
  }
}

export async function fetchChaptersFromSupabase(subjectId?: SubjectId): Promise<{
  chapters: ChapterItem[];
  error: string | null;
}> {
  const client = await ensureSupabaseClient();
  if (!client) {
    return {
      chapters: [],
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    // Ensure we know the exact subject_id key type (1..6 vs 'hindi'..'drawing') when filtering
    if (subjectId && !cachedRawSubjectKeyMap) {
      await fetchSubjectsFromSupabase();
    }

    if (!subjectId) {
      const { data, error } = await client.from('chapters').select('*');
      if (error) {
        return { chapters: [], error: error.message };
      }
      const rows = (data || []) as RawRow[];
      const chapters = rows
        .map((r, i) => mapRawChapterToItem(r, undefined, i))
        .filter((c): c is ChapterItem => c !== null)
        .sort((a, b) =>
          a.subject_id === b.subject_id
            ? a.chapter_number - b.chapter_number || a.id - b.id
            : a.subject_id.localeCompare(b.subject_id)
        );
      return { chapters, error: null };
    }

    const candidates = buildSubjectKeyCandidates(subjectId);
    let lastError: string | null = null;

    for (const candidate of candidates) {
      const { data, error } = await client
        .from('chapters')
        .select('*')
        .eq('subject_id', candidate);

      if (error) {
        // Ignore type-mismatch error (e.g., querying bigint column with 'hindi') and try next candidate
        if (error.code === '22P02' || /invalid input syntax/i.test(error.message)) {
          lastError = error.message;
          continue;
        }
        return { chapters: [], error: error.message };
      }

      const rows = (data || []) as RawRow[];
      if (rows.length > 0) {
        const chapters = rows
          .map((r, i) => mapRawChapterToItem(r, subjectId, i))
          .filter((c): c is ChapterItem => c !== null)
          .sort((a, b) => a.chapter_number - b.chapter_number || a.id - b.id);
        return { chapters, error: null };
      }
    }

    return { chapters: [], error: lastError };
  } catch (err) {
    return {
      chapters: [],
      error: err instanceof Error ? err.message : 'Failed to fetch chapters from Supabase.',
    };
  }
}

export async function fetchQuestionsFromSupabase(params: {
  subjectId?: SubjectId;
  chapterId?: number;
  limit?: number;
} = {}): Promise<{
  mcqs: McqQuestion[];
  materials: StudyMaterial[];
  error: string | null;
}> {
  const client = await ensureSupabaseClient();
  if (!client) {
    return {
      mcqs: [],
      materials: [],
      error: 'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  const maxRows = Math.min(2000, Math.max(1, params.limit || 1000));

  const runSelect = async (
    subjectCandidate: string | number | undefined,
    includeAnswersJoin: boolean
  ) => {
    let query = client
      .from('questions')
      .select(includeAnswersJoin ? '*, answers(*)' : '*')
      .limit(maxRows);
    if (subjectCandidate !== undefined) {
      query = query.eq('subject_id', subjectCandidate);
    }
    if (params.chapterId !== undefined) {
      query = query.eq('chapter_id', params.chapterId);
    }
    return query;
  };

  const fetchWithOptionalJoin = async (subjectCandidate?: string | number) => {
    const joined = await runSelect(subjectCandidate, true);
    if (joined.error && /relationship|answers/i.test(joined.error.message)) {
      return runSelect(subjectCandidate, false);
    }
    return joined;
  };

  try {
    if (params.subjectId && !cachedRawSubjectKeyMap) {
      await fetchSubjectsFromSupabase();
    }

    if (!params.subjectId) {
      const { data, error } = await fetchWithOptionalJoin(undefined);
      if (error) return { mcqs: [], materials: [], error: error.message };
      const mapped = mapRawQuestionRows((data || []) as unknown as RawRow[]);
      return { ...mapped, error: null };
    }

    const candidates = buildSubjectKeyCandidates(params.subjectId);
    let lastError: string | null = null;

    for (const candidate of candidates) {
      const { data, error } = await fetchWithOptionalJoin(candidate);
      if (error) {
        if (error.code === '22P02' || /invalid input syntax/i.test(error.message)) {
          lastError = error.message;
          continue;
        }
        return { mcqs: [], materials: [], error: error.message };
      }
      const rows = (data || []) as unknown as RawRow[];
      if (rows.length > 0) {
        const mapped = mapRawQuestionRows(rows, params.subjectId);
        return { ...mapped, error: null };
      }
    }

    return { mcqs: [], materials: [], error: lastError };
  } catch (err) {
    return {
      mcqs: [],
      materials: [],
      error: err instanceof Error ? err.message : 'Failed to fetch questions from Supabase.',
    };
  }
}

export function enrichChaptersWithSupabaseCounts(
  chapters: ChapterItem[],
  mcqs: McqQuestion[],
  materials: StudyMaterial[]
): ChapterItem[] {
  const mcqMap = new Map<number, number>();
  const qaMap = new Map<number, number>();
  const notesMap = new Map<number, number>();
  const chapterById = new Map<number, ChapterItem>();

  for (const ch of chapters) {
    chapterById.set(ch.id, ch);
  }

  const enrichedMcqs = mcqs.map((m) => {
    if (m.chapter_id !== null) {
      mcqMap.set(m.chapter_id, (mcqMap.get(m.chapter_id) || 0) + 1);
    }
    return m;
  });
  void enrichedMcqs;

  for (const mat of materials) {
    if (mat.chapter_id === null) continue;
    if (mat.category === 'note') {
      notesMap.set(mat.chapter_id, (notesMap.get(mat.chapter_id) || 0) + 1);
    } else if (
      mat.category === 'important_qa' ||
      mat.category === 'very_short_answer' ||
      mat.category === 'short_answer' ||
      mat.category === 'long_answer'
    ) {
      qaMap.set(mat.chapter_id, (qaMap.get(mat.chapter_id) || 0) + 1);
    }
  }

  return chapters.map((ch) => ({
    ...ch,
    mcq_count: mcqMap.get(ch.id) || 0,
    qa_count: qaMap.get(ch.id) || 0,
    notes_count: notesMap.get(ch.id) || 0,
  }));
}

export function getCachedSupabaseSubjects(): SubjectMeta[] | null {
  return cachedSubjectsList;
}

// =============================================================================
// LEGACY COMPATIBILITY WRAPPERS (kept for existing imports)
// =============================================================================

export async function fetchSupabaseSubjects(): Promise<SupabaseSubjectRow[]> {
  const client = await ensureSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.from('subjects').select('*').order('id', { ascending: true });
  if (error || !data) return [];
  return data as SupabaseSubjectRow[];
}

export async function fetchSupabaseChapters(subjectId?: SubjectId): Promise<SupabaseChapterRow[]> {
  const res = await fetchChaptersFromSupabase(subjectId);
  return res.chapters.map((ch) => ({
    id: ch.id,
    subject_id: ch.subject_id,
    unit_hi: ch.unit_hi,
    unit_en: ch.unit_en,
    chapter_number: ch.chapter_number,
    title_hi: ch.title_hi,
    title_en: ch.title_en,
    marks_weightage: ch.marks_weightage,
    is_official_2026_27: ch.is_official_2026_27 === 1,
    syllabus_notes_hi: ch.syllabus_notes_hi,
    syllabus_notes_en: ch.syllabus_notes_en,
  }));
}

export async function fetchSupabaseBooks(subjectId?: SubjectId): Promise<SupabaseBookRow[]> {
  const client = await ensureSupabaseClient();
  if (!client) return [];
  let query = client.from('books').select('*').eq('published', true).order('id', { ascending: false });
  if (subjectId) query = query.eq('subject_id', subjectId);
  const { data, error } = await query;
  if (error || !data) return [];
  return data as SupabaseBookRow[];
}

export async function fetchSupabaseQuestionsWithAnswers(params: {
  subjectId?: SubjectId;
  chapterId?: number;
  questionType?: SupabaseQuestionRow['question_type'];
  limit?: number;
}) {
  const client = await ensureSupabaseClient();
  if (!client) return [];
  let query = client
    .from('questions')
    .select('*, answers(*)')
    .eq('published', true)
    .limit(Math.min(500, Math.max(1, params.limit || 200)));
  if (params.subjectId) query = query.eq('subject_id', params.subjectId);
  if (params.chapterId) query = query.eq('chapter_id', params.chapterId);
  if (params.questionType) query = query.eq('question_type', params.questionType);
  const { data, error } = await query;
  if (error || !data) return [];
  return data;
}

export async function fetchSupabasePyqs(subjectId?: SubjectId, examYear?: number): Promise<SupabasePyqRow[]> {
  const client = await ensureSupabaseClient();
  if (!client) return [];
  let query = client
    .from('previous_year_questions')
    .select('*')
    .eq('published', true)
    .order('exam_year', { ascending: false });
  if (subjectId) query = query.eq('subject_id', subjectId);
  if (examYear) query = query.eq('exam_year', examYear);
  const { data, error } = await query;
  if (error || !data) return [];
  return data as SupabasePyqRow[];
}

// =============================================================================
// STUDENT AUTH BRIDGE (Unused when Firebase Auth is active)
// =============================================================================

export async function signUpStudentInSupabase(params: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  firebaseUid?: string;
}): Promise<{ ok: boolean; userId?: string; needsEmailConfirmation?: boolean; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.fullName.trim().slice(0, 80);
  const cleanPhone = (params.phone || '').trim().slice(0, 24);

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password: params.password,
    options: { data: { full_name: cleanName, phone: cleanPhone } },
  });
  if (error) return { ok: false, error: error.message };
  const user = data.user;
  if (!user) return { ok: false, error: 'No Supabase user returned.' };

  if (data.session) {
    await upsertOwnSupabaseStudentProfile({
      authUserId: user.id,
      email: cleanEmail,
      fullName: cleanName,
      phone: cleanPhone,
      firebaseUid: params.firebaseUid,
    });
    return { ok: true, userId: user.id, needsEmailConfirmation: false };
  }
  return { ok: true, userId: user.id, needsEmailConfirmation: true };
}

export async function signInStudentInSupabase(params: {
  email: string;
  password: string;
  firebaseUid?: string;
}): Promise<{ ok: boolean; userId?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'Supabase is not configured.' };
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: params.email.trim().toLowerCase(),
    password: params.password,
  });
  if (error) return { ok: false, error: error.message };
  if (data.user) {
    await upsertOwnSupabaseStudentProfile({
      authUserId: data.user.id,
      email: data.user.email || params.email.trim().toLowerCase(),
      fullName: String(data.user.user_metadata?.full_name || 'Student').slice(0, 80),
      phone: String(data.user.user_metadata?.phone || '').slice(0, 24),
      firebaseUid: params.firebaseUid,
    });
  }
  return { ok: true, userId: data.user?.id };
}

export async function signOutFromSupabase(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Non-blocking cleanup alongside Firebase signOut
  }
}

export async function upsertOwnSupabaseStudentProfile(params: {
  authUserId: string;
  email: string;
  fullName: string;
  phone?: string;
  className?: string;
  firebaseUid?: string;
}): Promise<SupabaseStudentProfile | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const safePayload = {
    auth_user_id: params.authUserId,
    firebase_uid: params.firebaseUid || null,
    email: params.email.trim().toLowerCase().slice(0, 160),
    full_name: (params.fullName.trim() || 'Student').slice(0, 80),
    phone: (params.phone || '').trim().slice(0, 24),
    class_name: (params.className || 'Class 10').trim().slice(0, 40),
  };

  const { data, error } = await supabase
    .from('students')
    .upsert(safePayload, { onConflict: 'auth_user_id' })
    .select('*')
    .single();
  if (error) {
    console.warn('[Supabase Profile Sync]', error.message);
    return null;
  }
  return data as SupabaseStudentProfile;
}

export async function getOwnSupabaseStudentProfile(): Promise<SupabaseStudentProfile | null> {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('auth_user_id', userData.user.id)
    .maybeSingle();
  if (error) return null;
  return data as SupabaseStudentProfile | null;
}

// =============================================================================
// ADMIN CONTENT CRUD (Strictly enforced server-side by Supabase RLS is_admin())
// =============================================================================

export async function isCurrentSupabaseUserAdmin(): Promise<boolean> {
  const client = await ensureSupabaseClient();
  if (!client) return false;
  const { data, error } = await client.rpc('is_admin');
  if (error) return false;
  return data === true;
}

export async function adminUpsertSupabaseSubject(row: SupabaseSubjectRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('subjects').upsert(row, { onConflict: 'id' }).select('*').single();
}

export async function adminUpsertSupabaseChapter(row: SupabaseChapterRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('chapters').upsert(row, { onConflict: 'id' }).select('*').single();
}

export async function adminUpsertSupabaseBook(row: SupabaseBookRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('books').upsert(row, { onConflict: 'id' }).select('*').single();
}

export async function adminUpsertSupabaseQuestion(row: SupabaseQuestionRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('questions').upsert(row).select('*').single();
}

export async function adminUpsertSupabaseAnswer(row: SupabaseAnswerRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('answers').upsert(row).select('*').single();
}

export async function adminUpsertSupabasePyq(row: SupabasePyqRow) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from('previous_year_questions').upsert(row).select('*').single();
}

export async function adminDeleteSupabaseRow(
  table: 'subjects' | 'chapters' | 'books' | 'questions' | 'answers' | 'previous_year_questions',
  id: string | number
) {
  const client = await ensureSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  return client.from(table).delete().eq('id', id);
}
