export interface DrawingQaItem {
  category: 'very_short_answer' | 'short_answer' | 'long_answer' | 'important_qa';
  q_hi: string;
  q_en: string;
  a_hi: string;
  a_en: string;
  exam_year?: number;
}

export interface DrawingMcqItem {
  q_hi: string;
  q_en: string;
  a_hi: string;
  b_hi: string;
  c_hi: string;
  d_hi: string;
  a_en: string;
  b_en: string;
  c_en: string;
  d_en: string;
  correct: 'A' | 'B' | 'C' | 'D';
  exp_hi: string;
  exp_en: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface DrawingPyqItem {
  year: 2022 | 2023 | 2024 | 2025 | 2026;
  question_number: string;
  question_type: 'mcq' | 'very_short' | 'short' | 'long';
  marks: number;
  q_hi: string;
  q_en: string;
  options?: string[];
  a_hi: string;
  a_en: string;
  exp_hi: string;
  exp_en: string;
  source: string;
  is_important?: number;
}

export interface DrawingChapterPack {
  chapterId: number;
  chapterNumber: number;
  noteTitle_hi: string;
  noteTitle_en: string;
  noteContent_hi: string;
  noteContent_en: string;
  notesQa: DrawingQaItem[]; // 10 very_short_answer + 10 short_answer + 10 long_answer = 30
  importantQa: DrawingQaItem[]; // 20 important_qa
  mcqs: DrawingMcqItem[]; // 10 mcqs
  pyqs?: DrawingPyqItem[];
}
