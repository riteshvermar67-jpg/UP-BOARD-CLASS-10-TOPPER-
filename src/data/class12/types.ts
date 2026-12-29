export type Class12SubjectId =
  | 'hindi'
  | 'english'
  | 'physics'
  | 'chemistry'
  | 'maths'
  | 'biology';

export interface Class12SubjectMeta {
  id: Class12SubjectId;
  code: string;
  name_hi: string;
  name_en: string;
  tagline_hi: string;
  tagline_en: string;
  theory_marks: number;
  internal_marks: number;
  book_title_hi: string;
  book_title_en: string;
  exam_pattern_hi: string;
  exam_pattern_en: string;
  accent: string;
}

export interface Class12ChapterItem {
  id: number;
  subject_id: Class12SubjectId;
  unit_hi: string;
  unit_en: string;
  chapter_number: number;
  title_hi: string;
  title_en: string;
  marks_weightage: string;
  syllabus_notes_hi: string;
  syllabus_notes_en: string;
  is_premium: number;
  notes_count?: number;
  qa_count?: number;
  short_2m_count?: number;
  medium_3m_count?: number;
  long_5m_count?: number;
  mcq_count?: number;
  pyq_count?: number;
  book_count?: number;
  page_range?: string;
  book_name_hi?: string;
  book_name_en?: string;
  uploaded_pdf?: Class12UploadedPdfInfo | null;
}

export interface Class12UploadedPdfInfo {
  id: number;
  category: string;
  title_hi: string;
  title_en: string;
  filename: string | null;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  is_premium: number;
  locked: boolean;
  url: string | null;
}

export interface Class12MaterialItem {
  id: number;
  subject_id: Class12SubjectId;
  chapter_id: number;
  category: 'note' | 'important_qa' | 'very_short_answer' | 'short_answer' | 'long_answer' | 'book';
  title_hi: string;
  title_en: string;
  content_hi: string;
  content_en: string;
  answer_hi: string;
  answer_en: string;
  exam_year?: number | null;
  content_label?: 'verified' | 'practice';
  is_premium: number;
  locked?: boolean;
  bookmarked?: boolean;
  chapter_number?: number;
  chapter_title_hi?: string;
  chapter_title_en?: string;
}

export interface Class12McqItem {
  id: number;
  subject_id: Class12SubjectId;
  chapter_id: number;
  question_hi: string;
  question_en: string;
  option_a_hi: string;
  option_b_hi: string;
  option_c_hi: string;
  option_d_hi: string;
  option_a_en: string;
  option_b_en: string;
  option_c_en: string;
  option_d_en: string;
  correct_option?: 'A' | 'B' | 'C' | 'D';
  explanation_hi?: string;
  explanation_en?: string;
  is_premium: number;
  locked?: boolean;
  chapter_number?: number;
  chapter_title_hi?: string;
  chapter_title_en?: string;
}

export interface Class12PyqItem {
  id: number;
  subject_id: Class12SubjectId;
  chapter_id: number | null;
  year: number;
  question_type: 'mcq' | 'short' | 'long';
  marks: number;
  question_hi: string;
  question_en: string;
  answer_hi: string;
  answer_en: string;
  explanation_hi: string;
  explanation_en: string;
  repeated_years: number[];
  is_premium: number;
  locked?: boolean;
  photo_url?: string | null;
  pdf_filename?: string | null;
  pdf_original_name?: string | null;
  pdf_url?: string | null;
  chapter_title_hi?: string;
  chapter_title_en?: string;
}

export interface Class12PaperItem {
  id: number;
  subject_id: Class12SubjectId;
  year: number;
  paper_code: string;
  set_label: string;
  title_hi: string;
  title_en: string;
  total_marks: number;
  time_minutes: number;
  summary_hi: string;
  summary_en: string;
  is_premium: number;
  locked?: boolean;
}

export interface Class12ProgressItem {
  subject_id: Class12SubjectId;
  chapter_id: number;
  completed_notes: number;
  completed_book: number;
  last_studied_at: string;
}

export interface Class12TestAttempt {
  id: number;
  test_title: string;
  subject_id: Class12SubjectId | 'all';
  chapter_id: number | null;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  score_percent: number;
  duration_seconds: number;
  created_at: string;
}

export interface Class12OverviewResponse {
  subjects: Class12SubjectMeta[];
  stats: {
    totalChapters: number;
    totalNotes: number;
    totalQa: number;
    totalBooks: number;
    totalMcqs: number;
    totalPyqs: number;
    totalPapers: number;
    totalMockTests?: number;
    lang?: 'hi' | 'en';
    hasPremium?: boolean;
    libraryCounts?: {
      accessible: {
        chapters: number;
        notes: number;
        importantQa: number;
        mcqs: number;
        pyqs: number;
        mockTests: number;
        boardPapers: number;
        bySubject: Array<{
          subject_id: string;
          chapters: number;
          notes: number;
          importantQa: number;
          mcqs: number;
          pyqs: number;
          mockTests: number;
          boardPapers: number;
        }>;
      };
      total: {
        chapters: number;
        notes: number;
        importantQa: number;
        mcqs: number;
        pyqs: number;
        mockTests: number;
        boardPapers: number;
        bySubject: Array<{
          subject_id: string;
          chapters: number;
          notes: number;
          importantQa: number;
          mcqs: number;
          pyqs: number;
          mockTests: number;
          boardPapers: number;
        }>;
      };
    };
    bySubject: Array<{
      subject_id: Class12SubjectId;
      chapter_count: number;
      mcq_count: number;
      pyq_count: number;
      note_count: number;
      qa_count?: number;
      paper_count?: number;
      mock_test_count?: number;
    }>;
  };
  subscription_price_inr: number;
  has_premium_12: boolean;
  subscription_status_12: 'free' | 'active';
  payment_request_status_12: 'free' | 'pending' | 'active';
  subscription_expires_at_12: string | null;
}
