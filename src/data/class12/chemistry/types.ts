export interface ChemQAItem {
  qHi: string;
  qEn: string;
  year: string; // e.g. '[ 2025, 2023, 2021 में आया ]'
  directHi: string;
  formulaHi: string;
  explainHi: string;
  conclusionHi: string;
  answerEn?: string;
}

export interface ChemMcqItem {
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

export interface ChemChapterPack {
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
  reactionsHi: string[];
  bookExcerptHi: string;
  bookExcerptEn: string;
  noteQas: ChemQAItem[]; // exactly 30 unique Q&As
  impQas: ChemQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: ChemMcqItem[];   // exactly 10 unique MCQs
}

export function formatChemBoardAnswerHi(item: ChemQAItem): string {
  return [
    `परिभाषा / सीधा उत्तर: ${item.directHi}`,
    `सूत्र / अभिक्रिया: ${item.formulaHi}`,
    `व्याख्या: ${item.explainHi}`,
    `निष्कर्ष: ${item.conclusionHi}`,
  ].join('\n');
}

export function formatChemBoardAnswerEn(item: ChemQAItem): string {
  if (item.answerEn) return item.answerEn;
  return formatChemBoardAnswerHi(item);
}
