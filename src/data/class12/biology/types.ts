export interface BioQAItem {
  qHi: string;
  qEn: string;
  year: string; // e.g. '[ 2025, 2023, 2021 में आया ]'
  directHi: string;      // परिभाषा / सीधा उत्तर
  explanationHi: string; // व्याख्या (4–5 पंक्तियों में, बोर्ड परीक्षा में लिखने योग्य)
  exampleHi: string;     // उदाहरण (सही वैज्ञानिक नाम सहित जहाँ लागू हो)
  conclusionHi: string;  // निष्कर्ष
  answerEn?: string;
}

export interface BioMcqItem {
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

export interface BioChapterPack {
  chapterNumber: number;
  unitHi: string;
  unitEn: string;
  titleHi: string;
  titleEn: string;
  marksWeightage: string;
  pageStart: number;
  pageEnd: number;
  keyPointsHi: string[];
  definitionsHi: string[]; // महत्वपूर्ण परिभाषाएँ
  diagramsHi: string[];    // चित्र का वर्णन
  bookExcerptHi: string;
  bookExcerptEn: string;
  noteQas: BioQAItem[]; // exactly 30 unique Q&As
  impQas: BioQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: BioMcqItem[];   // exactly 10 unique MCQs
}

export function formatBioBoardAnswerHi(item: BioQAItem): string {
  return [
    `परिभाषा / सीधा उत्तर: ${item.directHi}`,
    `व्याख्या: ${item.explanationHi}`,
    `उदाहरण: ${item.exampleHi}`,
    `निष्कर्ष: ${item.conclusionHi}`,
  ].join('\n');
}

export function formatBioBoardAnswerEn(item: BioQAItem): string {
  if (item.answerEn) return item.answerEn;
  return formatBioBoardAnswerHi(item);
}
