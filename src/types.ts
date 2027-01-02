export type Language = 'hi' | 'en';

export type SubjectId =
  | 'hindi'
  | 'english'
  | 'maths'
  | 'science'
  | 'social_science'
  | 'drawing';

export type MaterialCategory =
  | 'book'
  | 'note'
  | 'important_qa'
  | 'very_short_answer'
  | 'short_answer'
  | 'long_answer'
  | 'board_paper';

export type ContentLabel = 'verified' | 'practice';

export interface SubjectMeta {
  id: SubjectId;
  code: string;
  name_hi: string;
  name_en: string;
  tagline_hi: string;
  tagline_en: string;
  theory_marks: number;
  internal_marks: number;
  image_url: string | null;
  svg_theme: 'literature' | 'english' | 'maths' | 'science' | 'social' | 'drawing';
  book_title_hi: string;
  book_title_en: string;
  exam_pattern_hi: string;
  exam_pattern_en: string;
}

export interface ChapterItem {
  id: number;
  subject_id: SubjectId;
  unit_hi: string;
  unit_en: string;
  chapter_number: number;
  title_hi: string;
  title_en: string;
  marks_weightage: string;
  is_official_2026_27: number;
  syllabus_notes_hi: string;
  syllabus_notes_en: string;
  notes_count?: number;
  short_2m_count?: number;
  medium_3m_count?: number;
  short_qa_count?: number;
  long_qa_count?: number;
  important_qa_count?: number;
  mcq_count?: number;
  qa_count?: number;
  pdf_count?: number;
  board_paper_count?: number;
  verified_pyq_count?: number;
  verified_count?: number;
  study_note_id?: number | null;
  is_premium?: number;
}

export interface ChapterStudyExtrasResponse {
  studyNote: StudyNoteItem | null;
  verifiedPyqs: PyqQuestionItem[];
}

export interface SubjectCompletenessSummary {
  subject_id: SubjectId;
  total_chapters: number;
  chapters_with_notes: number;
  chapters_with_qa: number;
  chapters_with_mcq: number;
  chapters_with_pdf: number;
  chapters_with_board_paper: number;
  total_notes: number;
  total_qa: number;
  total_mcqs: number;
  total_pdfs: number;
  total_board_papers: number;
  verified_items: number;
  practice_items: number;
  pending_pdf_chapters: number;
  pending_pyq_years: number;
}

export interface StudyMaterial {
  id: number;
  subject_id: SubjectId;
  chapter_id: number | null;
  category: MaterialCategory;
  content_label: ContentLabel;
  title_hi: string;
  title_en: string;
  content_hi: string;
  content_en: string;
  answer_hi: string;
  answer_en: string;
  exam_year: number | null;
  pdf_filename: string | null;
  pdf_original_name: string | null;
  is_premium: number;
  published?: number;
  locked?: boolean;
  bookmarked?: boolean;
  verified_by: string;
  created_at: string;
  chapter_title_hi?: string | null;
  chapter_title_en?: string | null;
}

export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type DifficultyFilter = 'all' | DifficultyLevel;
export type ResultDifficultyLevel = DifficultyLevel | 'mixed';

export interface McqQuestion {
  id: number;
  subject_id: SubjectId;
  chapter_id: number | null;
  content_label: ContentLabel;
  difficulty?: DifficultyLevel;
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
  is_mock_eligible: number;
  published?: number;
  locked?: boolean;
  created_at: string;
  chapter_title_hi?: string | null;
  chapter_title_en?: string | null;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  phone: string;
  photo_url?: string | null;
  class_name?: string;
  role: 'student' | 'admin';
  subscription_status: 'free' | 'active';
  payment_request_status?: 'free' | 'pending' | 'active' | 'rejected';
  rejection_reason?: string;
  subscription_started_at?: string | null;
  subscription_expires_at: string | null;
  subscription_status_12?: 'free' | 'active';
  payment_request_status_12?: 'free' | 'pending' | 'active' | 'rejected';
  rejection_reason_12?: string;
  subscription_expires_at_12?: string | null;
  created_at: string;
  firebase_uid?: string | null;
  auth_provider?: 'email' | 'google' | 'phone';
  auth_method?: 'firebase_custom_claim' | 'verified_owner_email' | 'admin_passcode';
  custom_claims_admin?: boolean;
}

export interface AdminStudentRecord {
  id: number;
  name: string;
  email: string;
  phone: string;
  class_name?: string;
  account_status?: 'active' | 'inactive';
  subscription_status: 'free' | 'active';
  subscription_display_status?: 'active' | 'expired' | 'pending' | 'free';
  subscription_started_at?: string | null;
  subscription_expires_at: string | null;
  razorpay_payment_id: string | null;
  has_pending_payment?: boolean;
  pending_order_id?: string | null;
  pending_order_created_at?: string | null;
  created_at: string;
  last_login_at?: string | null;
  phone_model?: string;
  completed_chapters: number;
  test_attempts_count: number;
  firebase_uid?: string | null;
  is_expired?: boolean;
  remaining_days?: number;
}

export interface SubjectDbRecord {
  id: SubjectId;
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
  updated_at?: string;
}

export interface AdminPaymentRecord extends PaymentRecord {
  student_name: string;
  student_email: string;
  student_phone: string;
}

export interface AdminPaymentsSummary {
  total_verified_count: number;
  total_verified_amount_paise: number;
  unique_paid_students: number;
  total_premium_students?: number;
  active_subscriptions_count?: number;
  expired_subscriptions_count?: number;
  pending_orders_count: number;
  pending_manual_upi_count?: number;
}

export interface ProgressEntry {
  subject_id: SubjectId;
  chapter_id: number;
  completed_notes: number;
  completed_book: number;
  last_studied_at: string;
}

export interface TestAttempt {
  id: number;
  test_type: 'chapter' | 'mock';
  subject_id: SubjectId | 'all';
  chapter_id: number | null;
  total_questions: number;
  correct_count: number;
  score_percent: number;
  duration_seconds: number;
  created_at: string;
}

export type UpiAppId = 'phonepe' | 'google_pay' | 'paytm' | 'navi' | 'bhim' | 'other_upi';

export interface PaymentSettings {
  upi_id: string;
  phonepe_number: string;
  payee_name: string;
  course_price_inr: number;
  qr_image_url: string;
  qr_original_name: string;
  manual_upi_enabled: boolean;
  updated_by: string;
  updated_at: string;
}

export interface ManualUpiPaymentRecord {
  id: number;
  submission_key: string;
  student_id: number;
  student_uid: string;
  student_name: string;
  student_email: string;
  student_phone: string;
  student_class_name?: string;
  class_level?: '10' | '12';
  utr_number: string;
  amount_inr: number;
  upi_app: UpiAppId;
  payer_note: string;
  screenshot_url?: string;
  screenshot_original_name?: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  verified_by: string;
  verified_at: string | null;
  expiry_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionConfig {
  plan_name: string;
  price_inr: number;
  validity_days: number;
  payment_settings?: PaymentSettings;
}

export interface PaymentRecord {
  id: number | string;
  student_id: number;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  plan_name: string;
  amount_paise: number;
  upi_app: UpiAppId;
  verification_source: 'server_verify' | 'webhook' | 'gateway_pending' | 'admin_upi_verify';
  status: 'verified' | 'pending' | 'failed';
  payment_date: string;
  expiry_date: string | null;
}

export interface PendingPaymentOrderInfo {
  order_id: string;
  amount_paise: number;
  upi_app: UpiAppId;
  status: string;
  created_at: string;
}

export interface SubscriptionExpiryNotification {
  severity: 'expired' | 'expiring_soon' | 'pending';
  days_remaining: number;
  expiry_date: string | null;
  title_hi: string;
  title_en: string;
  message_hi: string;
  message_en: string;
}

export interface StudentSubscriptionStatusResponse {
  status: 'active' | 'expired' | 'pending' | 'free';
  plan_name: string;
  price_inr: number;
  validity_days: number;
  start_date: string | null;
  expiry_date: string | null;
  remaining_days: number;
  can_renew: boolean;
  has_pending_payment: boolean;
  pending_order: PendingPaymentOrderInfo | null;
  pending_manual_payment?: ManualUpiPaymentRecord | null;
  manual_payments?: ManualUpiPaymentRecord[];
  payment_settings?: PaymentSettings;
  expiry_notification: SubscriptionExpiryNotification | null;
  payments: PaymentRecord[];
}

export interface AdminStatus {
  mode: 'env' | 'claimed' | 'unclaimed';
}

export type PyqQuestionType = 'mcq' | 'very_short' | 'short' | 'long' | 'important';

export interface PyqQuestionItem {
  id: number;
  subject: SubjectId;
  year: number;
  chapter_id: number | null;
  chapter: string;
  questionNumber?: string;
  question: string;
  questionEn?: string;
  questionType: PyqQuestionType;
  marks: number;
  options: string[];
  correctAnswer: string;
  answerEn?: string;
  solutionSteps?: string;
  explanation: string;
  explanationEn?: string;
  source: string;
  verified: boolean;
  answerVerified?: boolean;
  isImportant?: boolean;
  published: boolean;
  is_premium: number;
  pdf_filename: string | null;
  pdf_original_name: string | null;
  photo_url?: string | null;
  storage_provider?: 'server' | 'firebase' | 'supabase';
  storage_path?: string | null;
  storage_url?: string | null;
  repeatedYears: number[];
  repeatCount: number;
  created_at: string;
  updated_at?: string;
  locked?: boolean;
  bookmarked?: boolean;
  practiced?: boolean;
}

export interface PyqStudentProgressSummary {
  total_published: number;
  total_verified_pyq: number;
  total_practice_questions: number;
  important_count?: number;
  repeated_count?: number;
  bookmarked_count: number;
  practiced_count: number;
  pyq_tests_count: number;
  avg_pyq_score: number;
  bookmarked_ids: number[];
  practiced_ids: number[];
}

export interface UpmspPaperItem {
  id: number;
  year: number;
  subject: SubjectId;
  paper_code: string;
  set_label: string;
  title_hi: string;
  title_en: string;
  total_marks: number;
  time_minutes: number;
  time_label_hi: string;
  time_label_en: string;
  pdf_filename_hi: string | null;
  pdf_filename_en: string | null;
  photo_urls: string[];
  answer_key: string;
  question_count: number;
  is_premium: number;
  locked: boolean;
}

export interface UpmspPaperQuestionItem {
  id: number;
  q_number: number;
  section_type: 'mcq' | 'short' | 'long' | string;
  marks: number;
  question_hi: string;
  question_en: string;
  options_hi: string[];
  options_en: string[];
  correct_answer_hi: string;
  correct_answer_en: string;
  explanation_hi: string;
  explanation_en: string;
  locked?: boolean;
}

export interface NoteMcqItem {
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
}

export interface StudyNoteItem {
  id: number;
  subject: SubjectId;
  chapter_id: number | null;
  chapter_number?: number | null;
  chapter_title_en?: string;
  chapter: string;
  title: string;
  introduction: string;
  englishExplanation?: string;
  definitions: string;
  mathsSolutions?: string;
  scienceFormulas?: string;
  scienceDiagrams?: string;
  diagramImageUrl?: string;
  shortAnswers: string;
  longAnswers: string;
  importantQuestions: string;
  mcqs: NoteMcqItem[];
  summary: string;
  source: string;
  verified: boolean;
  published: boolean;
  is_premium: number;
  pdf_filename: string | null;
  pdf_original_name: string | null;
  created_at: string;
  updated_at?: string;
  locked?: boolean;
  bookmarked?: boolean;
}

export type OnlineTestCategory =
  | 'chapter_wise'
  | 'subject_wise'
  | 'full_syllabus'
  | 'important_questions'
  | 'previous_year_practice'
  | 'model_paper';

export interface OnlineTestItem {
  id: number;
  title: string;
  description: string;
  subject: SubjectId | 'all';
  chapter_id: number | null;
  chapter: string;
  category: OnlineTestCategory;
  difficulty?: DifficultyLevel;
  duration_minutes: number;
  total_marks: number;
  negative_marking: boolean;
  negative_marks_per_wrong: number;
  source: string;
  verified: boolean;
  published: boolean;
  is_premium: number;
  question_count: number;
  created_at: string;
  updated_at?: string;
  locked?: boolean;
}

export interface OnlineTestQuestion {
  id: number;
  test_id: number;
  question_order: number;
  subject: SubjectId;
  difficulty?: DifficultyLevel;
  question: string;
  options: [string, string, string, string];
  marks: number;
  source: string;
  is_verified_pyq: boolean;
  // Strictly omitted on student exam start; only returned to Admin or after server-side submission
  correct_option?: 'A' | 'B' | 'C' | 'D';
  explanation?: string;
}

export interface OnlineTestReviewItem {
  question_id: number;
  question_order: number;
  subject: SubjectId;
  difficulty?: DifficultyLevel;
  question: string;
  options: [string, string, string, string];
  marks: number;
  selected_option: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  status: 'correct' | 'wrong' | 'unattempted';
  marks_awarded: number;
  explanation: string;
  source: string;
  is_verified_pyq: boolean;
}

export interface DifficultyBreakdownBucket {
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  percentage: number;
}

export interface OnlineTestResultRecord {
  id: number;
  test_id: number;
  test_title: string;
  subject: SubjectId | 'all';
  category: OnlineTestCategory;
  difficulty?: ResultDifficultyLevel;
  total_questions: number;
  total_marks: number;
  obtained_marks: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  negative_deducted: number;
  percentage: number;
  duration_seconds: number;
  saved_to_profile?: boolean;
  difficulty_breakdown?: Record<DifficultyLevel, DifficultyBreakdownBucket>;
  review: OnlineTestReviewItem[];
  created_at: string;
}

export interface SubjectTestPerformance {
  subject: SubjectId | 'all';
  attempts: number;
  best_score: number;
  average_score: number;
  total_correct: number;
  total_questions: number;
}

export interface StudentTestAnalyticsResponse {
  results: OnlineTestResultRecord[];
  summary: {
    total_tests: number;
    best_score: number;
    average_score: number;
    total_correct: number;
    total_wrong: number;
    total_unattempted: number;
    overall_accuracy: number;
  };
  subjectPerformance: SubjectTestPerformance[];
}

export interface StudyHistoryItem {
  id: string;
  type: 'chapter_completed' | 'online_test' | 'quick_test' | 'pyq_practice' | 'pyq_test' | 'note_bookmark';
  subject: SubjectId | 'all';
  title_hi: string;
  title_en: string;
  subtitle_hi: string;
  subtitle_en: string;
  score_percent?: number | null;
  timestamp: string;
}

export interface ProgressGraphBucket {
  label: string;
  key: string;
  activities: number;
  chapters_completed?: number;
  tests: number;
  marks_obtained?: number;
  total_marks?: number;
  correct_answers?: number;
  wrong_answers?: number;
  accuracy_percent?: number | null;
  avg_score: number | null;
}

export interface PeriodPerformanceSummary {
  period_label_hi: string;
  period_label_en: string;
  days: number;
  activities: number;
  chapters_completed: number;
  tests_taken: number;
  marks_obtained: number;
  total_marks: number;
  correct_answers: number;
  wrong_answers: number;
  unattempted_answers: number;
  accuracy_percent: number;
  avg_score_percent: number;
}

export interface ChapterPerformanceItem {
  chapter_id: number;
  subject_id: SubjectId;
  chapter_number: number;
  title_hi: string;
  title_en: string;
  completed: boolean;
  tests_count: number;
  marks_obtained: number;
  total_marks: number;
  correct_answers: number;
  wrong_answers: number;
  avg_score_percent: number | null;
  accuracy_percent: number | null;
  status: 'weak' | 'moderate' | 'strong';
  reason: 'low_test_score' | 'high_test_score' | 'completed_notes';
  last_activity_at: string | null;
}

export interface TestScorePoint {
  id: string;
  title: string;
  subject: SubjectId | 'all';
  source: 'online_test' | 'quick_test' | 'pyq_test';
  obtained_marks: number;
  total_marks: number;
  correct_count?: number;
  wrong_count?: number;
  unattempted_count?: number;
  accuracy_percent?: number;
  percentage: number;
  created_at: string;
}

export interface SubjectDashboardProgress {
  subject_id: SubjectId;
  total_chapters: number;
  completed_chapters: number;
  pending_chapters: number;
  chapter_percent: number;
  tests_attempted: number;
  total_marks_obtained?: number;
  total_marks_possible?: number;
  correct_answers?: number;
  wrong_answers?: number;
  unattempted_answers?: number;
  accuracy_percent?: number;
  average_score: number;
  best_score: number;
  weak_chapters_count?: number;
  strong_chapters_count?: number;
  notes_bookmarked: number;
  pyqs_practiced: number;
  pyqs_bookmarked: number;
}

export interface StudentContinueLearningTarget {
  subject_id: SubjectId;
  chapter_id: number | null;
  chapter_number: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  completed_in_subject: number;
  total_in_subject: number;
  is_new_student: boolean;
  last_studied_at: string | null;
}

export interface StudentRecentTestItem {
  id: string;
  title: string;
  subject: SubjectId | 'all';
  chapter_id?: number | null;
  chapter_title?: string;
  source: 'online_test' | 'quick_test' | 'pyq_test' | 'firestore';
  obtained_marks: number;
  total_marks: number;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count?: number;
  accuracy_percent?: number;
  percentage: number;
  duration_seconds: number;
  created_at: string;
  synced_firebase?: boolean;
}

export interface StudentDashboardFullResponse {
  overview: {
    class_name: string;
    total_subjects: number;
    total_tests_attempted: number;
    total_marks_obtained: number;
    total_marks_possible: number;
    total_correct_answers?: number;
    total_wrong_answers?: number;
    total_unattempted_answers?: number;
    overall_accuracy_percent?: number;
    average_percentage: number;
    best_test_score: number;
    total_chapters: number;
    completed_chapters: number;
    pending_chapters: number;
    study_progress_percent: number;
    bookmarked_notes_count: number;
    bookmarked_pyqs_count: number;
    practiced_pyqs_count: number;
  };
  continueLearning: StudentContinueLearningTarget;
  recentTests: StudentRecentTestItem[];
  allTests?: StudentRecentTestItem[];
  subjectProgress: SubjectDashboardProgress[];
  performanceAnalytics?: {
    weeklyReport: PeriodPerformanceSummary;
    monthlyReport: PeriodPerformanceSummary;
    weakChapters: ChapterPerformanceItem[];
    strongChapters: ChapterPerformanceItem[];
    testedChaptersCount: number;
  };
  graphs: {
    weekly: ProgressGraphBucket[];
    monthly: ProgressGraphBucket[];
    testScores: TestScorePoint[];
  };
  myLearning: {
    bookmarkedNotes: StudyNoteItem[];
    bookmarkedPyqs: PyqQuestionItem[];
    practicedPyqs: PyqQuestionItem[];
    pyqAttempts: {
      id: number;
      subject: SubjectId | 'all';
      year: number | null;
      total_questions: number;
      correct_count: number;
      score_percent: number;
      duration_seconds: number;
      created_at: string;
    }[];
    studyHistory: StudyHistoryItem[];
  };
}

export interface AdminOverallSubjectPerformance {
  subject_id: SubjectId;
  total_chapters: number;
  total_chapters_completed: number;
  avg_chapter_completion_percent: number;
  tests_attempted: number;
  unique_students_tested: number;
  marks_obtained: number;
  total_marks: number;
  correct_answers: number;
  wrong_answers: number;
  accuracy_percent: number;
  avg_score_percent: number;
}

export interface AdminStudentPerformanceRow {
  student_id: number;
  name: string;
  email: string;
  phone: string;
  class_name: string;
  subscription_status: string;
  account_status: string;
  completed_chapters: number;
  total_chapters: number;
  chapter_percent: number;
  tests_attempted: number;
  marks_obtained: number;
  total_marks: number;
  correct_answers: number;
  wrong_answers: number;
  unattempted_answers: number;
  accuracy_percent: number;
  avg_score_percent: number;
  best_score_percent: number;
  weak_chapters_count: number;
  strong_chapters_count: number;
  last_activity_at: string | null;
}

export interface AdminChallengingChapterRow {
  chapter_id: number;
  subject_id: SubjectId;
  chapter_number: number;
  title_hi: string;
  title_en: string;
  attempts_count: number;
  unique_students: number;
  avg_score_percent: number;
  accuracy_percent: number;
}

export interface AdminPerformanceAnalyticsResponse {
  overview: {
    total_students: number;
    active_students: number;
    students_tested: number;
    total_chapters: number;
    avg_chapter_completion_percent: number;
    total_tests_attempted: number;
    total_marks_obtained: number;
    total_marks_possible: number;
    total_correct_answers: number;
    total_wrong_answers: number;
    total_unattempted_answers: number;
    overall_accuracy_percent: number;
    avg_score_percent: number;
  };
  subjectBreakdown: AdminOverallSubjectPerformance[];
  weekly: ProgressGraphBucket[];
  monthly: ProgressGraphBucket[];
  challengingChapters: AdminChallengingChapterRow[];
  students: AdminStudentPerformanceRow[];
}

export type CmsPdfContentType =
  | 'notes'
  | 'pyq'
  | 'book'
  | 'model_paper'
  | 'board_paper'
  | 'syllabus'
  | 'practice_sheet';

export interface CmsPdfItem {
  id: number;
  title: string;
  title_en?: string;
  description: string;
  subject: SubjectId;
  chapter_id: number | null;
  chapter_number?: number | null;
  chapter: string;
  chapter_title_en?: string;
  exam_year: number | null;
  content_type: CmsPdfContentType;
  storage_provider: 'server' | 'firebase' | 'supabase';
  pdf_filename: string | null;
  pdf_filename_en?: string | null;
  pdf_original_name: string;
  storage_path: string | null;
  storage_url: string | null;
  storage_url_en?: string | null;
  bookPdfUrl?: string | null;
  file_size_bytes: number;
  file_hash: string;
  is_premium: number;
  published: boolean;
  is_admin_uploaded?: boolean;
  source: string;
  verified: boolean;
  uploaded_by: string;
  created_at: string;
  updated_at?: string;
  locked?: boolean;
  supabase_pdf_id?: number | string | null;
}

export interface AdminPdfUploadPreset {
  subject: SubjectId;
  chapterId: number | '';
  contentType: CmsPdfContentType;
  mode: 'single' | 'bulk';
  nonce: number;
}

export type OnlineTestEngineMode = 'subject_wise' | 'chapter_wise' | 'full_syllabus';

export interface OnlineTestEngineSubjectInfo {
  subject_id: SubjectId;
  total_mcqs: number;
  available_mcqs: number;
  chapter_count: number;
  difficulty_counts?: Record<DifficultyLevel, number>;
}

export interface OnlineTestEngineQuestion {
  id: number;
  order: number;
  subject_id: SubjectId;
  chapter_id: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  content_label: ContentLabel;
  difficulty?: DifficultyLevel;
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
}

export interface OnlineTestEngineStartResponse {
  test_key: string;
  test_title_hi: string;
  test_title_en: string;
  mode: OnlineTestEngineMode;
  difficulty?: ResultDifficultyLevel;
  subject_id: SubjectId | 'all';
  chapter_id: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  duration_minutes: number;
  requested_count: number;
  total_questions: number;
  included_extra_subject_questions: number;
  questions: OnlineTestEngineQuestion[];
}

export interface OnlineTestEngineReviewItem {
  id: number;
  order: number;
  subject_id: SubjectId;
  chapter_id: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  content_label: ContentLabel;
  difficulty?: DifficultyLevel;
  question_hi: string;
  question_en: string;
  options_hi: [string, string, string, string];
  options_en: [string, string, string, string];
  selected: string;
  correct_option: string;
  status: 'correct' | 'wrong' | 'unattempted';
  explanation_hi: string;
  explanation_en: string;
}

export interface OnlineTestEngineBreakdownItem {
  subject_id: SubjectId;
  chapter_id: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  total: number;
  correct: number;
  wrong: number;
  unattempted: number;
  percentage: number;
}

export interface OnlineTestEngineSubmitResponse {
  attempt_id: number | null;
  test_key: string;
  test_title: string;
  mode: OnlineTestEngineMode;
  difficulty?: ResultDifficultyLevel;
  subject_id: SubjectId | 'all';
  chapter_id: number | null;
  total_questions: number;
  total_marks: number;
  obtained_marks: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  percentage: number;
  accuracy_percent: number;
  duration_seconds: number;
  saved_to_profile: boolean;
  created_at: string;
  breakdown: OnlineTestEngineBreakdownItem[];
  difficulty_breakdown?: Record<DifficultyLevel, DifficultyBreakdownBucket>;
  review: OnlineTestEngineReviewItem[];
}

export interface StudentTestHistoryItem {
  uid_key: string;
  source: 'engine' | 'series' | 'firestore';
  record_id?: number;
  firestore_doc_id?: string;
  online_test_id?: number;
  test_id_key?: string;
  test_title: string;
  subject: SubjectId | 'all';
  chapter_id: number | null;
  chapter_title_hi: string;
  chapter_title_en: string;
  category: OnlineTestCategory;
  difficulty?: ResultDifficultyLevel;
  total_questions: number;
  total_marks: number;
  obtained_marks: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  percentage: number;
  duration_seconds: number;
  has_review: boolean;
  synced_firebase?: boolean;
  created_at: string;
}

export type AnnouncementPriority = 'info' | 'important' | 'exam_alert';
export type AnnouncementAudience = 'all' | 'free' | 'premium';
export type AnnouncementCategory =
  | 'announcement'
  | 'new_chapter'
  | 'new_notes'
  | 'exam_reminder'
  | 'test_reminder';

export type NotificationCategory =
  | AnnouncementCategory
  | 'subscription_expiry';

export interface AnnouncementItem {
  id: number;
  title_hi: string;
  title_en: string;
  message_hi: string;
  message_en: string;
  priority: AnnouncementPriority;
  target_audience: AnnouncementAudience;
  category?: AnnouncementCategory;
  action_tab?: string;
  subject_id?: string;
  published: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  is_premium?: number;
  locked?: boolean;
}

export interface StudentNotificationItem {
  notif_key: string;
  source: 'announcement' | 'personal';
  announcement_id?: number;
  personal_id?: number;
  category: NotificationCategory;
  priority: AnnouncementPriority;
  title_hi: string;
  title_en: string;
  message_hi: string;
  message_en: string;
  action_tab: 'overview' | 'subject' | 'notes' | 'tests' | 'subscription' | 'planner' | null;
  subject_id?: SubjectId | null;
  is_important: boolean;
  is_read: boolean;
  read_at: string | null;
  synced_firebase?: boolean;
  created_at: string;
}

export interface StudentNotificationsResponse {
  notifications: StudentNotificationItem[];
  unreadCount: number;
  importantUnreadCount: number;
  totalCount: number;
}

export interface AdminTestResultItem {
  uid_key: string;
  source: 'series' | 'engine' | 'pyq';
  student_id: number;
  student_name: string;
  student_email: string;
  student_phone: string;
  test_title: string;
  subject: SubjectId | 'all';
  category: string;
  total_questions: number;
  total_marks: number;
  obtained_marks: number;
  correct_count: number;
  wrong_count: number;
  unattempted_count: number;
  percentage: number;
  duration_seconds: number;
  created_at: string;
}

export interface AdminTestResultsSummary {
  total_attempts: number;
  unique_students: number;
  average_percentage: number;
  highest_percentage: number;
  pass_rate_percent: number;
}

export type StudyPlannerTaskType =
  | 'daily_target'
  | 'chapter_reminder'
  | 'homework'
  | 'revision';

export type StudyPlannerPriority = 'low' | 'medium' | 'high';

export type StudyPlannerDay =
  | 'daily'
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu'
  | 'fri'
  | 'sat'
  | 'sun';

export interface StudyPlannerConfig {
  daily_target_minutes: number;
  daily_target_tasks: number;
  exam_title: string;
  exam_date: string;
  reminders_enabled: boolean;
  reminder_time: string;
  updated_at: string;
}

export interface StudyTimetableSlot {
  id: number;
  slot_key: string;
  day_of_week: StudyPlannerDay;
  subject: SubjectId;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  focus_topic: string;
  reminder_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudyPlannerTask {
  id: number;
  task_key: string;
  task_type: StudyPlannerTaskType;
  subject: SubjectId;
  chapter_id: number | null;
  chapter_title: string;
  title: string;
  notes: string;
  due_date: string;
  reminder_time: string;
  planned_minutes: number;
  priority: StudyPlannerPriority;
  status: 'pending' | 'completed';
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudyPlannerWeeklyDayStat {
  date: string;
  label: string;
  completed_tasks: number;
  planned_tasks: number;
  completed_minutes: number;
  chapters_completed: number;
}

export interface StudyPlannerSubjectWeeklyStat {
  subject_id: SubjectId;
  completed_tasks: number;
  pending_tasks: number;
  completed_minutes: number;
  timetable_slots: number;
}

export interface StudyPlannerDailyProgress {
  today: string;
  completed_tasks_today: number;
  total_tasks_today: number;
  target_tasks: number;
  completed_minutes_today: number;
  target_minutes: number;
  daily_percent: number;
  pending_total: number;
  completed_total: number;
  overdue_count: number;
}

export interface StudyPlannerWeeklyReport {
  days: StudyPlannerWeeklyDayStat[];
  subject_breakdown: StudyPlannerSubjectWeeklyStat[];
  total_completed_tasks_7d: number;
  total_completed_minutes_7d: number;
  active_days_7d: number;
  completion_rate_percent: number;
}

export interface StudyPlannerResponse {
  config: StudyPlannerConfig;
  timetable: StudyTimetableSlot[];
  tasks: StudyPlannerTask[];
  dailyProgress: StudyPlannerDailyProgress;
  weeklyReport: StudyPlannerWeeklyReport;
}

export type AiDoubtAnswerLanguage = 'hi' | 'en' | 'bilingual';

export interface AiDoubtMessage {
  id: number;
  message_key: string;
  thread_id: number;
  sender: 'student' | 'ai';
  content: string;
  image_url: string | null;
  image_mime: string | null;
  answer_language: AiDoubtAnswerLanguage;
  model_used: string | null;
  created_at: string;
}

export interface AiDoubtThread {
  id: number;
  thread_key: string;
  subject: SubjectId;
  title: string;
  answer_language: AiDoubtAnswerLanguage;
  message_count: number;
  last_message_preview?: string;
  created_at: string;
  updated_at: string;
}

export interface AiDoubtUsageStatus {
  usage_date: string;
  questions_used_today: number;
  daily_limit: number;
  remaining_today: number;
  is_custom_override: boolean;
  ai_enabled: boolean;
  allow_image_upload: boolean;
  ai_configured: boolean;
  setup_message_hi: string;
  setup_message_en: string;
}

export interface AiDoubtWorkspaceResponse {
  usage: AiDoubtUsageStatus;
  threads: AiDoubtThread[];
  activeThread: AiDoubtThread | null;
  messages: AiDoubtMessage[];
}

export interface AdminAiDoubtStudentUsage {
  student_id: number;
  name: string;
  email: string;
  phone: string;
  subscription_status: 'free' | 'active';
  questions_used_today: number;
  effective_daily_limit: number;
  custom_daily_limit: number | null;
  total_questions_all_time: number;
  total_threads: number;
  last_doubt_at: string | null;
}

export interface AdminAiDoubtOverviewResponse {
  settings: {
    free_daily_limit: number;
    premium_daily_limit: number;
    ai_enabled: boolean;
    allow_image_upload: boolean;
    updated_at: string;
  };
  ai_configured: boolean;
  today_date: string;
  summary: {
    questions_today: number;
    questions_7d: number;
    active_students_today: number;
    total_threads: number;
  };
  students: AdminAiDoubtStudentUsage[];
}

export interface SuperAdminOverviewResponse {
  students: {
    total: number;
    activeAccounts: number;
    blockedAccounts: number;
    activeSubscribers: number;
    expiredSubscribers: number;
    pendingPaymentStudents: number;
    freeStudents: number;
  };
  payments: {
    totalVerifiedCount: number;
    totalVerifiedAmountPaise: number;
    uniquePaidStudents: number;
  };
  content: {
    subjectsCount: number;
    chaptersCount: number;
    notesCount: number;
    pyqCount: number;
    booksCount: number;
    pdfsCount: number;
    onlineTestsCount: number;
    mcqsCount: number;
    announcementsCount: number;
    publishedAnnouncementsCount: number;
  };
  engagement: {
    totalTestAttempts: number;
    totalChaptersCompleted: number;
    totalDoubtQuestionsAsked: number;
    activeLast7Days: number;
  };
  rbac: {
    adminRoleVerified: boolean;
    adminIdentity: string;
    adminAuthMethod: string;
    firebaseProjectId: string;
    firestoreRulesProtected: boolean;
    storageRulesProtected: boolean;
    serverAuthEnforced: boolean;
  };
  recentStudents: AdminStudentRecord[];
}

export interface AdminStudentProfileSubjectProgress {
  subject_id: SubjectId;
  name_hi: string;
  name_en: string;
  total_chapters: number;
  completed_chapters: number;
  completed_books: number;
  percent: number;
}

export interface AdminStudentUnifiedTestResult {
  id: string;
  source: 'online_test' | 'quick_test' | 'pyq_practice';
  title: string;
  subject: string;
  total_questions: number;
  correct_count: number;
  wrong_count: number;
  total_marks: number;
  obtained_marks: number;
  percentage: number;
  duration_seconds: number;
  created_at: string;
}

export interface AdminStudentActivityEvent {
  id: string;
  student_id: number;
  student_name: string;
  student_email: string;
  student_phone: string;
  actor_role: 'student' | 'admin' | 'system';
  category: 'registration' | 'login' | 'test' | 'study' | 'payment' | 'doubt' | 'security';
  event_type: string;
  title_hi: string;
  title_en: string;
  detail: string;
  created_at: string;
}

export interface AdminStudentProfileDetailResponse {
  student: AdminStudentRecord & {
    photo_url?: string | null;
    role: 'student' | 'admin';
  };
  studyProgress: {
    totalChapters: number;
    completedChapters: number;
    completionPercent: number;
    bySubject: AdminStudentProfileSubjectProgress[];
  };
  testResultsSummary: {
    totalAttempts: number;
    averagePercent: number;
    bestPercent: number;
    totalCorrect: number;
    totalWrong: number;
  };
  testResults: AdminStudentUnifiedTestResult[];
  payments: Array<{
    id: number;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    plan_name: string;
    amount_paise: number;
    upi_app: string;
    verification_source: string;
    status: string;
    payment_date: string;
    expiry_date: string;
  }>;
  pendingOrders: Array<{
    id: number;
    razorpay_order_id: string;
    amount_paise: number;
    upi_app: string;
    status: string;
    created_at: string;
  }>;
  plannerAndDoubts: {
    pendingTasks: number;
    completedTasks: number;
    timetableSlots: number;
    doubtThreadsCount: number;
    doubtMessagesCount: number;
    doubtUsageToday: number;
    doubtDailyLimit: number;
  };
  recentActivity: AdminStudentActivityEvent[];
}

export interface AdminActivityReportResponse {
  summary: {
    totalEvents: number;
    registrationsCount: number;
    loginsCount: number;
    testsCompletedCount: number;
    paymentsVerifiedCount: number;
    securityActionsCount: number;
    blockedAccountsCount: number;
  };
  events: AdminStudentActivityEvent[];
}


