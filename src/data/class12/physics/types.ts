export interface PhysQAItem {
  qHi: string;
  qEn: string;
  year: string; // e.g. '[ 2025, 2023, 2021 में आया ]'
  directHi: string;
  formulaHi: string;
  explainHi: string;
  conclusionHi: string;
  answerEn?: string;
}

export interface PhysMcqItem {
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

export interface PhysChapterPack {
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
  diagramsHi: string[]; // चित्र का वर्णन (Chitra ka Varnan)
  bookExcerptHi: string;
  bookExcerptEn: string;
  noteQas: PhysQAItem[]; // exactly 30 unique Q&As
  impQas: PhysQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: PhysMcqItem[];   // exactly 10 unique MCQs
}

export function formatPhysBoardAnswerHi(item: PhysQAItem): string {
  return [
    `परिभाषा / सीधा उत्तर: ${item.directHi}`,
    `सूत्र: ${item.formulaHi}`,
    `व्याख्या: ${item.explainHi}`,
    `निष्कर्ष: ${item.conclusionHi}`,
  ].join('\n');
}

export function formatPhysBoardAnswerEn(item: PhysQAItem): string {
  if (item.answerEn) return item.answerEn;
  return formatPhysBoardAnswerHi(item);
}
