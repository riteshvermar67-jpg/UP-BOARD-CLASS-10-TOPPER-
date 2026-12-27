export interface HindiQAItem {
  q: string;
  year: string;
  direct: string;
  explain: string;
  conclusion: string;
}

export interface HindiMcqItem {
  q: string;
  a: string;
  b: string;
  c: string;
  d: string;
  correct: 'A' | 'B' | 'C' | 'D';
  exp: string;
}

export interface HindiChapterPack {
  chapterNumber: number;
  unitHi: string;
  unitEn: string;
  titleHi: string;
  titleEn: string;
  marksWeightage: string;
  pageStart: number;
  pageEnd: number;
  authorBio: string;
  summary: string;
  keyPoints: string[];
  bookExcerpt: string;
  noteQas: HindiQAItem[]; // exactly 30 unique Q&As
  impQas: HindiQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: HindiMcqItem[];   // exactly 10 unique MCQs
}

export function formatHindiBoardAnswer(item: HindiQAItem): string {
  return [
    `परिभाषा / सीधा उत्तर: ${item.direct}`,
    `व्याख्या: ${item.explain}`,
    `निष्कर्ष: ${item.conclusion}`,
  ].join('\n');
}
