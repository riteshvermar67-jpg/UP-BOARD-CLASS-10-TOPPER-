import type Database from 'better-sqlite3';
import type { Class12SubjectId } from './types.ts';
import { FACTUAL_PART_1, type ChapterFactEntry } from './factualAnswersPart1.ts';
import { FACTUAL_PART_2 } from './factualAnswersPart2.ts';

const ALL_CHAPTER_FACTS: Record<Class12SubjectId, Record<number, ChapterFactEntry>> = {
  hindi: FACTUAL_PART_1.hindi ?? {},
  english: FACTUAL_PART_1.english ?? {},
  physics: FACTUAL_PART_1.physics ?? {},
  chemistry: FACTUAL_PART_2.chemistry ?? {},
  maths: FACTUAL_PART_2.maths ?? {},
  biology: FACTUAL_PART_2.biology ?? {},
};

const BANNED_ADVICE_PATTERNS = [
  'पंक्तियाँ पर्याप्त',
  'उत्तर लिखते समय',
  'अंक प्राप्त',
  'रेखांकित करें',
  'अनावश्यक विस्तार',
  'परीक्षक',
  'Step Marking',
  'नामान्कित रेखाचित्र अवश्य',
  'नामांकित रेखाचित्र अवश्य',
  'इस अध्याय से उत्तर लिखते समय',
  'सही तरीका क्या है',
  'अवश्य लिखें',
  'अवश्य बनाएँ',
  'साफ-सुथरे',
  'सबसे पहले',
  'how to write',
  'avoid filler',
  'step marking',
  'score full',
  'board exam presentation',
  'underline key',
];

interface QaRow {
  id: number;
  subject_id: Class12SubjectId;
  chapter_id: number;
  chapter_number: number;
  chapter_hi: string;
  chapter_en: string;
  title_hi: string;
  title_en: string;
  answer_hi: string;
  answer_en: string;
}

function stripLeadingPrefix(text: string, prefixes: string[]): string {
  let out = text.trim();
  for (const p of prefixes) {
    if (out.toLowerCase().startsWith(p.toLowerCase())) {
      out = out.slice(p.length).trim();
    }
  }
  return out;
}

function extractQuotedSubtopic(title: string, chapterName: string): string | null {
  const cleanedTitle = title.replace(/^\[[^\]]+\]\s*/, '');
  const matches = Array.from(cleanedTitle.matchAll(/"([^"]+)"|“([^”]+)”|‘([^’]+)’/g));
  const normChapter = chapterName.trim().toLowerCase();

  for (const m of matches) {
    const raw = (m[1] || m[2] || m[3] || '').trim().replace(/[.,;:!?]+$/, '');
    if (!raw || raw.length < 2) continue;
    const norm = raw.toLowerCase();
    // Skip matches that simply repeat the chapter title itself
    if (norm === normChapter || normChapter.includes(norm) && raw.length > chapterName.length * 0.65) {
      continue;
    }
    return raw;
  }
  return null;
}

function pickFactLine(facts: string[], index: number): string {
  if (facts.length === 0) return '';
  return facts[((index % facts.length) + facts.length) % facts.length].trim();
}

function pickRotatedFacts(facts: string[], index: number, count: number): string[] {
  if (facts.length === 0) return [];
  const total = Math.min(count, facts.length);
  const picked: string[] = [];
  for (let i = 0; i < total; i++) {
    picked.push(facts[(index + i) % facts.length].trim());
  }
  return picked;
}

function sanitizeSubtopic(subtopic: string | null): string | null {
  if (!subtopic) return null;
  const trimmed = subtopic.trim().replace(/[.,;:!?]+$/, '');
  if (!trimmed || trimmed.length > 60) return null;
  // Repair occasional truncated Hindi word from legacy generated titles
  if (trimmed === 'वैद्युत द्विध्रु') return 'वैद्युत द्विध्रुव';
  return trimmed;
}

function findMatchingFact(facts: string[], subtopic: string | null, fallbackIndex: number): string[] {
  if (!subtopic) {
    return pickRotatedFacts(facts, fallbackIndex, 3);
  }
  const needle = subtopic.toLowerCase().replace(/\s*\([^)]*\)\s*/g, '').trim();
  const hitIdx = facts.findIndex((f) => needle.length >= 3 && f.toLowerCase().includes(needle));
  const startIdx = hitIdx >= 0 ? hitIdx : fallbackIndex;
  const ordered = pickRotatedFacts(facts, startIdx, 4);
  return ordered;
}

function buildFactualAnswerHi(row: QaRow, entry: ChapterFactEntry, rowIndex: number): string {
  const subHi = sanitizeSubtopic(extractQuotedSubtopic(row.title_hi || '', row.chapter_hi || ''));
  const defBody = stripLeadingPrefix(entry.def_hi, ['परिभाषा / नियम:', 'परिभाषा:', 'नियम:']);
  const keyBody = stripLeadingPrefix(entry.key_hi, ['सूत्र / मुख्य बिंदु:', 'मुख्य बिंदु:', 'सूत्र:']);
  const exampleBody = stripLeadingPrefix(entry.example_hi, [
    'निष्कर्ष / उदाहरण:',
    'उदाहरण:',
    'निष्कर्ष:',
  ]);

  const orderedFacts = findMatchingFact(entry.facts_hi, subHi, rowIndex);
  const factLines = orderedFacts.length > 0 ? orderedFacts : [pickFactLine(entry.facts_hi, rowIndex)];

  const defLine =
    subHi && !defBody.toLowerCase().includes(subHi.toLowerCase())
      ? `${subHi} (${row.chapter_hi}) से संबंधित मुख्य तथ्य: ${defBody}`
      : defBody;

  return [
    `परिभाषा / नियम: ${defLine}`,
    `सूत्र / मुख्य बिंदु: ${keyBody}`,
    `व्याख्या: ${factLines.join(' ')}`,
    `निष्कर्ष / उदाहरण: ${exampleBody}`,
  ].join('\n');
}

function buildFactualAnswerEn(row: QaRow, entry: ChapterFactEntry, rowIndex: number): string {
  const subEn = sanitizeSubtopic(extractQuotedSubtopic(row.title_en || '', row.chapter_en || ''));
  const defBody = stripLeadingPrefix(entry.def_en, ['Definition / Law:', 'Definition:', 'Law:']);
  const keyBody = stripLeadingPrefix(entry.key_en, ['Formula / Key Point:', 'Key Point:', 'Formula:']);
  const exampleBody = stripLeadingPrefix(entry.example_en, [
    'Conclusion / Example:',
    'Example:',
    'Conclusion:',
  ]);

  const orderedFacts = findMatchingFact(entry.facts_en, subEn, rowIndex);
  const factLines = orderedFacts.length > 0 ? orderedFacts : [pickFactLine(entry.facts_en, rowIndex)];

  const defLine =
    subEn && !defBody.toLowerCase().includes(subEn.toLowerCase())
      ? `Core fact on ${subEn} (${row.chapter_en}): ${defBody}`
      : defBody;

  return [
    `Definition / Law: ${defLine}`,
    `Formula / Key Point: ${keyBody}`,
    `Explanation: ${factLines.join(' ')}`,
    `Conclusion / Example: ${exampleBody}`,
  ].join('\n');
}

function needsRewrite(row: QaRow): boolean {
  const hi = (row.answer_hi || '').trim();
  const en = (row.answer_en || '').trim();
  if (!hi.startsWith('परिभाषा / नियम:') || !hi.includes('\nसूत्र / मुख्य बिंदु:') || !hi.includes('\nव्याख्या:') || !hi.includes('\nनिष्कर्ष / उदाहरण:')) {
    return true;
  }
  if (!en.startsWith('Definition / Law:') || !en.includes('\nFormula / Key Point:') || !en.includes('\nExplanation:') || !en.includes('\nConclusion / Example:')) {
    return true;
  }
  const combinedLower = `${hi}\n${en}`.toLowerCase();
  for (const banned of BANNED_ADVICE_PATTERNS) {
    if (combinedLower.includes(banned.toLowerCase())) {
      return true;
    }
  }
  return false;
}

/**
 * Rewrites ONLY answer_hi and answer_en for all Class 12 important_qa rows using
 * verified NCERT/UPMSP chapter facts in the strict 4-line board exam format.
 * Never modifies id, subject_id, chapter_id, title_hi, title_en, content_hi,
 * content_en, is_premium, MCQs, chapters, or any Class 10 data.
 */
export function ensureClass12FactualAnswers(db: Database.Database): number {
  const rows = db
    .prepare(
      `SELECT m.id, m.subject_id, m.chapter_id, m.title_hi, m.title_en, m.answer_hi, m.answer_en,
              c.chapter_number, c.title_hi AS chapter_hi, c.title_en AS chapter_en
       FROM c12_materials m
       JOIN c12_chapters c ON c.id = m.chapter_id
       WHERE m.category = 'important_qa'
       ORDER BY m.chapter_id ASC, m.id ASC`
    )
    .all() as QaRow[];

  if (rows.length === 0) return 0;

  const updateStmt = db.prepare(
    'UPDATE c12_materials SET answer_hi = ?, answer_en = ? WHERE id = ?'
  );

  let updatedCount = 0;
  const chapterIndexMap = new Map<number, number>();

  const tx = db.transaction(() => {
    for (const row of rows) {
      const idx = chapterIndexMap.get(row.chapter_id) ?? 0;
      chapterIndexMap.set(row.chapter_id, idx + 1);

      const entry = ALL_CHAPTER_FACTS[row.subject_id]?.[row.chapter_number];
      if (!entry) continue;

      if (!needsRewrite(row)) continue;

      const nextHi = buildFactualAnswerHi(row, entry, idx);
      const nextEn = buildFactualAnswerEn(row, entry, idx);
      updateStmt.run(nextHi, nextEn, row.id);
      updatedCount += 1;
    }
  });

  tx();
  return updatedCount;
}
