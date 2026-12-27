export interface EngQAItem {
  q: string;
  year: string;        // e.g. '[ Asked in 2025, 2023, 2021 ]'
  direct: string;      // First line: Direct Answer
  explanation: string; // 4-5 line exam-ready explanation
  conclusion: string;  // Final line: Conclusion
}

export interface EngMcqItem {
  q: string;
  a: string;
  b: string;
  c: string;
  d: string;
  correct: 'A' | 'B' | 'C' | 'D';
  exp: string;
}

export interface EngChapterPack {
  chapterNumber: number;
  sectionLabel: string; // e.g. 'Flamingo — Prose', 'Flamingo — Poetry', 'Vistas — Supplementary Reader', 'Grammar & Writing Section'
  bookName: string;     // e.g. 'NCERT Flamingo Class 12', 'NCERT Vistas Class 12', 'UPMSP Class 12 English Grammar & Writing'
  title: string;        // e.g. 'The Last Lesson'
  author: string;       // e.g. 'Alphonse Daudet'
  marksWeightage: string;
  pageStart: number;
  pageEnd: number;
  authorIntro: string;  // Author Introduction (Lekhak Parichay)
  summary: string;      // Chapter Summary (Paath Ka Saaransh)
  keyPoints: string[];  // Key Points (Mukhya Bindu)
  bookExcerpt: string;  // Official textbook excerpt / overview
  noteQas: EngQAItem[]; // exactly 30 unique Q&As
  impQas: EngQAItem[];  // exactly 20 unique Q&As (separate from noteQas)
  mcqs: EngMcqItem[];   // exactly 10 unique MCQs
}

export function formatEngBoardAnswer(item: EngQAItem): string {
  return [
    `Direct Answer: ${item.direct}`,
    `Explanation: ${item.explanation}`,
    `Conclusion: ${item.conclusion}`,
  ].join('\n');
}
