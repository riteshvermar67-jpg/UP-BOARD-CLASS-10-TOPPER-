import type { SubjectId } from '../../types.ts';

export interface ChapterQaItem {
  q_hi: string;
  q_en: string;
  a_hi: string;
  a_en: string;
}

export interface ChapterMcqItem {
  q_hi: string;
  q_en: string;
  options_hi: [string, string, string, string];
  options_en: [string, string, string, string];
  correct: 'A' | 'B' | 'C' | 'D';
  exp_hi: string;
  exp_en: string;
}

export interface ChapterStudyPack {
  subject_id: SubjectId;
  chapter_number: number;
  notes_hi: string;
  notes_en: string;
  definitions_hi: string;
  definitions_en: string;
  short_2m: ChapterQaItem[];
  medium_3m: ChapterQaItem[];
  long_5m: ChapterQaItem[];
  important_board: ChapterQaItem[];
  mcqs: ChapterMcqItem[];
  summary_hi: string;
  summary_en: string;
}
