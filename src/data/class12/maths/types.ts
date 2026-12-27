export interface MathQAItem {
  qHi: string;
  qEn: string;
  year: string; // e.g. '[ 2025, 2023, 2021 में आया ]'
  directHi: string;
  formulaHi: string;
  stepsHi: string;
  answerHi: string;
  answerEn?: string;
}

export interface MathMcqItem {
  qHi: string;
  qEn: string;
  a: string;
  b: string;
  c: string;
  d: string;
  aEn?: string;
  bEn?: string;
  cEn?: string;
  dEn?: string;
  correct: 'A' | 'B' | 'C' | 'D';
  expHi: string;
  expEn?: string;
}

export interface MathChapterPack {
  chapterNumber: number;
  unitHi: string;
  unitEn: string;
  titleHi: string;
  titleEn: string;
  marksWeightage: string;
  pageStart: number;
  pageEnd: number;
  keyPointsHi: string[];
  formulasHi: string[];
  theoremsHi: string[]; // प्रमुख प्रमेय (Pramey)
  bookExcerptHi: string;
  bookExcerptEn: string;
  noteQas: MathQAItem[]; // exactly 30 unique Q&As
  impQas: MathQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: MathMcqItem[];   // exactly 10 unique MCQs
}

export function formatMathBoardAnswerHi(item: MathQAItem): string {
  return [
    `परिभाषा / सीधा उत्तर: ${item.directHi}`,
    `सूत्र / नियम: ${item.formulaHi}`,
    `चरणबद्ध हल: ${item.stepsHi}`,
    `उत्तर: ${item.answerHi}`,
  ].join('\n');
}

export function formatMathBoardAnswerEn(item: MathQAItem): string {
  if (item.answerEn) return item.answerEn;
  return formatMathBoardAnswerHi(item);
}
