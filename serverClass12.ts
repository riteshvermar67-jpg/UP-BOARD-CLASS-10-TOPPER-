import crypto from 'node:crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import { CLASS12_SUBJECTS, CLASS12_SUBJECT_MAP } from './src/data/class12/syllabus.ts';
import { getClass12BookMeta, getClass12ChapterPageRange } from './src/data/class12/bookCatalog.ts';
import type { Class12SubjectId } from './src/data/class12/types.ts';
import { initClass12AdminTables, logClass12Activity, registerClass12AdminRoutes } from './serverClass12Admin.ts';
import { syncChapterPdfsFromSupabase } from './serverChapterPdfSync.ts';
import {
  buildClass12BookPagesData,
  generateClass12PdfBuffer,
  normalizePdfLang,
} from './class12Pdf.ts';
import { seedClass12HindiOnce } from './src/data/class12/hindi/hindiSeeder.ts';
import { seedClass12ChemistryOnce } from './src/data/class12/chemistry/chemistrySeeder.ts';
import { seedClass12PhysicsOnce } from './src/data/class12/physics/physicsSeeder.ts';
import { seedClass12MathsOnce } from './src/data/class12/maths/mathsSeeder.ts';
import { seedClass12BiologyOnce } from './src/data/class12/biology/biologySeeder.ts';
import { seedClass12EnglishOnce } from './src/data/class12/english/englishSeeder.ts';
import { seedClass12PyqPapersTestsOnce } from './src/data/class12/pyqPapersTestsSeeder.ts';

interface AuthCtxLike {
  userId: number | null;
  role: 'student' | 'admin';
  user: {
    id: number;
    name: string;
    email: string;
    phone: string;
    role: 'student' | 'admin';
    subscription_status: 'free' | 'active';
    subscription_expires_at: string | null;
    subscription_status_12?: 'free' | 'active';
    subscription_expires_at_12?: string | null;
    payment_request_status_12?: 'free' | 'pending' | 'active';
  };
  hasPremium: boolean;
}

type Middleware = (req: Request, res: Response, next: NextFunction) => void;

const VALID_C12_SUBJECTS = new Set<string>(['hindi', 'english', 'physics', 'chemistry', 'maths', 'biology']);

function isValidC12Subject(id: string): id is Class12SubjectId {
  return VALID_C12_SUBJECTS.has(id);
}

/** Ensures safe, minimal per-class subscription columns exist on users table without touching Class 10 data. */
export function ensureClass12UserColumns(db: Database.Database): void {
  const cols = new Set(
    (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  if (!cols.has('subscription_status_12')) {
    db.exec("ALTER TABLE users ADD COLUMN subscription_status_12 TEXT NOT NULL DEFAULT 'free'");
  }
  if (!cols.has('subscription_expires_at_12')) {
    db.exec('ALTER TABLE users ADD COLUMN subscription_expires_at_12 TEXT');
  }
  if (!cols.has('subscription_started_at_12')) {
    db.exec('ALTER TABLE users ADD COLUMN subscription_started_at_12 TEXT');
  }
  if (!cols.has('payment_request_status_12')) {
    db.exec("ALTER TABLE users ADD COLUMN payment_request_status_12 TEXT NOT NULL DEFAULT 'free'");
  }
}

export function hasClass12Premium(db: Database.Database, authCtx?: AuthCtxLike | null): boolean {
  if (!authCtx) return false;
  if (authCtx.role === 'admin') return true;
  if (!authCtx.userId) return false;
  const row = db
    .prepare(
      "SELECT subscription_status_12, subscription_expires_at_12 FROM users WHERE id = ?"
    )
    .get(authCtx.userId) as
    | { subscription_status_12: string | null; subscription_expires_at_12: string | null }
    | undefined;
  if (!row || row.subscription_status_12 !== 'active') return false;
  if (!row.subscription_expires_at_12) return false;
  return new Date(row.subscription_expires_at_12).getTime() > Date.now();
}

function getClass12UserSubState(db: Database.Database, authCtx?: AuthCtxLike | null) {
  if (!authCtx) {
    return {
      has_premium_12: false,
      subscription_status_12: 'free' as const,
      payment_request_status_12: 'free' as const,
      subscription_expires_at_12: null as string | null,
    };
  }
  if (authCtx.role === 'admin') {
    return {
      has_premium_12: true,
      subscription_status_12: 'active' as const,
      payment_request_status_12: 'active' as const,
      subscription_expires_at_12: null as string | null,
    };
  }
  if (!authCtx.userId) {
    return {
      has_premium_12: false,
      subscription_status_12: 'free' as const,
      payment_request_status_12: 'free' as const,
      subscription_expires_at_12: null as string | null,
    };
  }
  const row = db
    .prepare(
      "SELECT subscription_status_12, subscription_expires_at_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12 FROM users WHERE id = ?"
    )
    .get(authCtx.userId) as
    | {
        subscription_status_12: 'free' | 'active';
        subscription_expires_at_12: string | null;
        payment_request_status_12: 'free' | 'pending' | 'active';
      }
    | undefined;

  if (!row) {
    return {
      has_premium_12: false,
      subscription_status_12: 'free' as const,
      payment_request_status_12: 'free' as const,
      subscription_expires_at_12: null as string | null,
    };
  }
  const isActive =
    row.subscription_status_12 === 'active' &&
    Boolean(row.subscription_expires_at_12 && new Date(row.subscription_expires_at_12).getTime() > Date.now());
  return {
    has_premium_12: isActive,
    subscription_status_12: isActive ? ('active' as const) : ('free' as const),
    payment_request_status_12: isActive
      ? ('active' as const)
      : row.payment_request_status_12 === 'pending'
        ? ('pending' as const)
        : ('free' as const),
    subscription_expires_at_12: isActive ? row.subscription_expires_at_12 : null,
  };
}

function initClass12Database(db: Database.Database): void {
  ensureClass12UserColumns(db);

  db.exec(`
    CREATE TABLE IF NOT EXISTS c12_subjects (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name_hi TEXT NOT NULL,
      name_en TEXT NOT NULL,
      tagline_hi TEXT NOT NULL,
      tagline_en TEXT NOT NULL,
      theory_marks INTEGER NOT NULL,
      internal_marks INTEGER NOT NULL,
      book_title_hi TEXT NOT NULL,
      book_title_en TEXT NOT NULL,
      exam_pattern_hi TEXT NOT NULL,
      exam_pattern_en TEXT NOT NULL,
      accent TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS c12_chapters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      unit_hi TEXT NOT NULL,
      unit_en TEXT NOT NULL,
      chapter_number INTEGER NOT NULL,
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL,
      marks_weightage TEXT NOT NULL,
      syllabus_notes_hi TEXT NOT NULL,
      syllabus_notes_en TEXT NOT NULL,
      is_premium INTEGER NOT NULL DEFAULT 1,
      UNIQUE(subject_id, chapter_number)
    );

    CREATE TABLE IF NOT EXISTS c12_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('note', 'important_qa', 'very_short_answer', 'short_answer', 'long_answer', 'book')),
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL,
      content_hi TEXT NOT NULL,
      content_en TEXT NOT NULL,
      answer_hi TEXT NOT NULL DEFAULT '',
      answer_en TEXT NOT NULL DEFAULT '',
      exam_year INTEGER DEFAULT NULL,
      content_label TEXT NOT NULL DEFAULT 'practice',
      is_premium INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (chapter_id) REFERENCES c12_chapters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS c12_mcqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER NOT NULL,
      question_hi TEXT NOT NULL,
      question_en TEXT NOT NULL,
      option_a_hi TEXT NOT NULL,
      option_b_hi TEXT NOT NULL,
      option_c_hi TEXT NOT NULL,
      option_d_hi TEXT NOT NULL,
      option_a_en TEXT NOT NULL,
      option_b_en TEXT NOT NULL,
      option_c_en TEXT NOT NULL,
      option_d_en TEXT NOT NULL,
      correct_option TEXT NOT NULL CHECK(correct_option IN ('A', 'B', 'C', 'D')),
      explanation_hi TEXT NOT NULL DEFAULT '',
      explanation_en TEXT NOT NULL DEFAULT '',
      is_premium INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (chapter_id) REFERENCES c12_chapters(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS c12_pyqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER,
      year INTEGER NOT NULL,
      question_type TEXT NOT NULL CHECK(question_type IN ('mcq', 'short', 'long')),
      marks INTEGER NOT NULL,
      question_hi TEXT NOT NULL,
      question_en TEXT NOT NULL,
      answer_hi TEXT NOT NULL,
      answer_en TEXT NOT NULL,
      explanation_hi TEXT NOT NULL DEFAULT '',
      explanation_en TEXT NOT NULL DEFAULT '',
      repeated_years_json TEXT NOT NULL DEFAULT '[]',
      is_premium INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS c12_papers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      year INTEGER NOT NULL,
      paper_code TEXT NOT NULL,
      set_label TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL,
      total_marks INTEGER NOT NULL,
      time_minutes INTEGER NOT NULL,
      summary_hi TEXT NOT NULL,
      summary_en TEXT NOT NULL,
      is_premium INTEGER NOT NULL DEFAULT 1,
      UNIQUE(subject_id, year, set_label)
    );

    CREATE TABLE IF NOT EXISTS c12_progress (
      user_id INTEGER NOT NULL,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER NOT NULL,
      completed_notes INTEGER NOT NULL DEFAULT 0,
      completed_book INTEGER NOT NULL DEFAULT 0,
      last_studied_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(user_id, chapter_id)
    );

    CREATE TABLE IF NOT EXISTS c12_test_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      test_title TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER,
      total_questions INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      wrong_count INTEGER NOT NULL,
      unattempted_count INTEGER NOT NULL,
      score_percent REAL NOT NULL,
      duration_seconds INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS c12_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const insertSubject = db.prepare(`
    INSERT OR IGNORE INTO c12_subjects
      (id, code, name_hi, name_en, tagline_hi, tagline_en, theory_marks, internal_marks, book_title_hi, book_title_en, exam_pattern_hi, exam_pattern_en, accent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedSubjectsTx = db.transaction(() => {
    for (const s of CLASS12_SUBJECTS) {
      insertSubject.run(
        s.id,
        s.code,
        s.name_hi,
        s.name_en,
        s.tagline_hi,
        s.tagline_en,
        s.theory_marks,
        s.internal_marks,
        s.book_title_hi,
        s.book_title_en,
        s.exam_pattern_hi,
        s.exam_pattern_en,
        s.accent
      );
    }
  });

  seedSubjectsTx();
  migrateClass12MaterialsSchema(db);
}

function migrateClass12MaterialsSchema(db: Database.Database): void {
  const tbl = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'c12_materials'")
    .get() as { sql: string } | undefined;
  const cols = new Set(
    (db.prepare('PRAGMA table_info(c12_materials)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  const needsRebuild =
    !tbl?.sql?.includes("'very_short_answer'") ||
    !cols.has('exam_year') ||
    !cols.has('content_label');
  if (!needsRebuild) return;

  const hasYear = cols.has('exam_year');
  const hasLabel = cols.has('content_label');
  const migrateTx = db.transaction(() => {
    db.exec(`
      CREATE TABLE c12_materials_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subject_id TEXT NOT NULL,
        chapter_id INTEGER NOT NULL,
        category TEXT NOT NULL CHECK(category IN ('note', 'important_qa', 'very_short_answer', 'short_answer', 'long_answer', 'book')),
        title_hi TEXT NOT NULL,
        title_en TEXT NOT NULL,
        content_hi TEXT NOT NULL,
        content_en TEXT NOT NULL,
        answer_hi TEXT NOT NULL DEFAULT '',
        answer_en TEXT NOT NULL DEFAULT '',
        exam_year INTEGER DEFAULT NULL,
        content_label TEXT NOT NULL DEFAULT 'practice',
        is_premium INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (chapter_id) REFERENCES c12_chapters(id) ON DELETE CASCADE
      );
      INSERT INTO c12_materials_new
        (id, subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, exam_year, content_label, is_premium)
      SELECT
        id, subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en,
        ${hasYear ? 'exam_year' : 'NULL'},
        ${hasLabel ? "COALESCE(content_label, 'practice')" : "'practice'"},
        is_premium
      FROM c12_materials;
      DROP TABLE c12_materials;
      ALTER TABLE c12_materials_new RENAME TO c12_materials;
    `);
  });
  migrateTx();
}

function wipeOldClass12ContentOnce(db: Database.Database): void {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'wiped_old_content_v1'")
    .get() as { value: string } | undefined;
  if (flag?.value === '1') return;

  const wipeTx = db.transaction(() => {
    // Delete all old Class 12 subject content ONLY; keep c12_subjects & Class 10 untouched
    db.exec(`
      DELETE FROM c12_progress;
      DELETE FROM c12_pdfs;
      DELETE FROM c12_papers;
      DELETE FROM c12_pyqs;
      DELETE FROM c12_mcqs;
      DELETE FROM c12_materials;
      DELETE FROM c12_chapters;
    `);
    db.prepare(
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('wiped_old_content_v1', '1')"
    ).run();
  });

  wipeTx();
}

function enforceClass12ChapterLockRule(db: Database.Database): void {
  // Unified Free/Premium Rule (identical to Class 10):
  // Per subject Free ONLY:
  // - Chapter 1 (Notes + Book)
  // - 10 MCQs (Ch 1 first, id ASC)
  // - 1 PYQ across 5 years (Ch 1 first, year DESC, id ASC)
  // - 10 Most-Important Q&A (Ch 1 first, id ASC)
  // Everything else — Ch 2+, remaining Q&A/MCQs/PYQs, ALL Board Papers, ALL Mock Tests — is Premium (1).
  db.exec(`
    UPDATE c12_chapters SET is_premium = CASE WHEN chapter_number = 1 THEN 0 ELSE 1 END;

    UPDATE c12_materials SET is_premium = 1;
    UPDATE c12_materials
      SET is_premium = 0
      WHERE category IN ('note', 'book')
        AND (SELECT c.chapter_number FROM c12_chapters c WHERE c.id = c12_materials.chapter_id) = 1;
    UPDATE c12_materials
      SET is_premium = 0
      WHERE id IN (
        SELECT id FROM (
          SELECT m.id,
                 ROW_NUMBER() OVER (
                   PARTITION BY m.subject_id
                   ORDER BY CASE WHEN COALESCE(c.chapter_number, 999) = 1 THEN 0 ELSE 1 END ASC,
                            CASE WHEN m.category = 'very_short_answer' THEN 0 WHEN m.category = 'important_qa' THEN 1 ELSE 2 END ASC,
                            CASE WHEN m.exam_year IS NOT NULL THEN 0 ELSE 1 END ASC,
                            COALESCE(m.exam_year, 0) DESC,
                            m.id ASC
                 ) AS rn
          FROM c12_materials m
          LEFT JOIN c12_chapters c ON c.id = m.chapter_id
          WHERE m.category IN ('very_short_answer', 'important_qa')
        ) WHERE rn <= 10
      );

    UPDATE c12_mcqs SET is_premium = 1;
    UPDATE c12_mcqs
      SET is_premium = 0
      WHERE id IN (
        SELECT id FROM (
          SELECT q.id,
                 ROW_NUMBER() OVER (
                   PARTITION BY q.subject_id
                   ORDER BY CASE WHEN COALESCE(c.chapter_number, 999) = 1 THEN 0 ELSE 1 END ASC, q.id ASC
                 ) AS rn
          FROM c12_mcqs q
          LEFT JOIN c12_chapters c ON c.id = q.chapter_id
        ) WHERE rn <= 10
      );

    UPDATE c12_pyqs SET is_premium = 1;
    UPDATE c12_pyqs
      SET is_premium = 0
      WHERE id IN (
        SELECT id FROM (
          SELECT p.id,
                 ROW_NUMBER() OVER (
                   PARTITION BY p.subject_id
                   ORDER BY CASE WHEN COALESCE(c.chapter_number, 999) = 1 THEN 0 ELSE 1 END ASC, p.year DESC, p.id ASC
                 ) AS rn
          FROM c12_pyqs p
          LEFT JOIN c12_chapters c ON c.id = p.chapter_id
        ) WHERE rn = 1
      );

    UPDATE c12_papers SET is_premium = 1;
    UPDATE c12_online_tests SET is_premium = 1;
  `);
}

export function registerClass12Routes(
  app: Express,
  db: Database.Database,
  requireStudent: Middleware,
  requireAdmin: Middleware,
  onStudentSync?: (userId: number) => void
): void {
  initClass12Database(db);
  initClass12AdminTables(db);
  wipeOldClass12ContentOnce(db);
  seedClass12HindiOnce(db);
  seedClass12ChemistryOnce(db);
  seedClass12PhysicsOnce(db);
  seedClass12MathsOnce(db);
  seedClass12BiologyOnce(db);
  seedClass12EnglishOnce(db);
  seedClass12PyqPapersTestsOnce(db);
  enforceClass12ChapterLockRule(db);
  registerClass12AdminRoutes(app, db, requireAdmin, hasClass12Premium);

  // --- Overview ---
  app.get('/api/class12/overview', (req, res) => {
    const authCtx = req.authCtx as AuthCtxLike | null | undefined;
    const subState = getClass12UserSubState(db, authCtx);
    const hasPremAccess = Boolean(hasClass12Premium(db, authCtx));
    const lang: 'hi' | 'en' = String(req.query.lang || '').toLowerCase() === 'en' ? 'en' : 'hi';
    const subjects = db.prepare('SELECT * FROM c12_subjects ORDER BY rowid ASC').all();

    const noteLangCond = lang === 'en' ? "TRIM(COALESCE(content_en, '')) != ''" : "TRIM(COALESCE(content_hi, '')) != ''";
    const qaLangCond = lang === 'en' ? "TRIM(COALESCE(content_en, '')) != ''" : "TRIM(COALESCE(content_hi, '')) != ''";
    const mcqLangCond = lang === 'en' ? "TRIM(COALESCE(question_en, '')) != ''" : "TRIM(COALESCE(question_hi, '')) != ''";
    const pyqLangCond = lang === 'en' ? "TRIM(COALESCE(question_en, '')) != ''" : "TRIM(COALESCE(question_hi, '')) != ''";
    const paperLangCond = lang === 'en' ? "TRIM(COALESCE(title_en, '')) != ''" : "TRIM(COALESCE(title_hi, '')) != ''";

    const totalChapters = (db.prepare('SELECT COUNT(*) as c FROM c12_chapters').get() as { c: number }).c;
    const totalNotes = (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE category = 'note' AND ${noteLangCond}`).get() as { c: number }).c;
    const qaCatFilter = "category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer')";
    const totalQa = (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE ${qaCatFilter} AND ${qaLangCond}`).get() as { c: number }).c;
    const totalBooks = (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE category = 'book'").get() as { c: number }).c;
    const totalMcqs = (db.prepare(`SELECT COUNT(*) as c FROM c12_mcqs WHERE ${mcqLangCond}`).get() as { c: number }).c;
    const totalPyqs = (db.prepare(`SELECT COUNT(*) as c FROM c12_pyqs WHERE ${pyqLangCond}`).get() as { c: number }).c;
    const totalPapers = (db.prepare(`SELECT COUNT(*) as c FROM c12_papers WHERE ${paperLangCond}`).get() as { c: number }).c;
    const mockTestRows = db
      .prepare('SELECT subject_id, is_premium FROM c12_online_tests WHERE COALESCE(is_published, 1) = 1')
      .all() as { subject_id: string; is_premium: number }[];
    const totalMockTests = mockTestRows.length;
    const freeMockTests = mockTestRows.filter((t) => Number(t.is_premium || 0) === 0).length;

    const bySubject = CLASS12_SUBJECTS.map((s) => {
      const mtTotal = mockTestRows.filter((t) => t.subject_id === s.id || t.subject_id === 'all').length;
      const mtFree = mockTestRows.filter(
        (t) => (t.subject_id === s.id || t.subject_id === 'all') && Number(t.is_premium || 0) === 0
      ).length;
      return {
        subject_id: s.id,
        chapter_count: (db.prepare('SELECT COUNT(*) as c FROM c12_chapters WHERE subject_id = ?').get(s.id) as { c: number }).c,
        free_chapter_count: (db.prepare('SELECT COUNT(*) as c FROM c12_chapters WHERE subject_id = ? AND COALESCE(is_premium, 0) = 0').get(s.id) as { c: number }).c,
        mcq_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_mcqs WHERE subject_id = ? AND ${mcqLangCond}`).get(s.id) as { c: number }).c,
        free_mcq_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_mcqs WHERE subject_id = ? AND COALESCE(is_premium, 0) = 0 AND ${mcqLangCond}`).get(s.id) as { c: number }).c,
        pyq_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_pyqs WHERE subject_id = ? AND ${pyqLangCond}`).get(s.id) as { c: number }).c,
        free_pyq_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_pyqs WHERE subject_id = ? AND COALESCE(is_premium, 0) = 0 AND ${pyqLangCond}`).get(s.id) as { c: number }).c,
        note_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND category = 'note' AND ${noteLangCond}`).get(s.id) as { c: number }).c,
        free_note_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND category = 'note' AND COALESCE(is_premium, 0) = 0 AND ${noteLangCond}`).get(s.id) as { c: number }).c,
        qa_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND ${qaCatFilter} AND ${qaLangCond}`).get(s.id) as { c: number }).c,
        free_qa_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND ${qaCatFilter} AND COALESCE(is_premium, 0) = 0 AND ${qaLangCond}`).get(s.id) as { c: number }).c,
        paper_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_papers WHERE subject_id = ? AND ${paperLangCond}`).get(s.id) as { c: number }).c,
        free_paper_count: (db.prepare(`SELECT COUNT(*) as c FROM c12_papers WHERE subject_id = ? AND COALESCE(is_premium, 0) = 0 AND ${paperLangCond}`).get(s.id) as { c: number }).c,
        mock_test_count: mtTotal,
        free_mock_test_count: mtFree,
      };
    });

    const fullCounts = {
      chapters: totalChapters,
      notes: totalNotes,
      importantQa: totalQa,
      mcqs: totalMcqs,
      pyqs: totalPyqs,
      mockTests: totalMockTests,
      boardPapers: totalPapers,
      bySubject: bySubject.map((b) => ({
        subject_id: b.subject_id,
        chapters: b.chapter_count,
        notes: b.note_count,
        importantQa: b.qa_count,
        mcqs: b.mcq_count,
        pyqs: b.pyq_count,
        mockTests: b.mock_test_count,
        boardPapers: b.paper_count,
      })),
    };

    const freeCounts = {
      chapters: bySubject.reduce((s, b) => s + b.free_chapter_count, 0),
      notes: bySubject.reduce((s, b) => s + b.free_note_count, 0),
      importantQa: bySubject.reduce((s, b) => s + b.free_qa_count, 0),
      mcqs: bySubject.reduce((s, b) => s + b.free_mcq_count, 0),
      pyqs: bySubject.reduce((s, b) => s + b.free_pyq_count, 0),
      mockTests: freeMockTests,
      boardPapers: bySubject.reduce((s, b) => s + b.free_paper_count, 0),
      bySubject: bySubject.map((b) => ({
        subject_id: b.subject_id,
        chapters: b.free_chapter_count,
        notes: b.free_note_count,
        importantQa: b.free_qa_count,
        mcqs: b.free_mcq_count,
        pyqs: b.free_pyq_count,
        mockTests: b.free_mock_test_count,
        boardPapers: b.free_paper_count,
      })),
    };

    res.json({
      subjects,
      stats: {
        totalChapters,
        totalNotes,
        totalQa,
        totalBooks,
        totalMcqs,
        totalPyqs,
        totalPapers,
        totalMockTests,
        lang,
        hasPremium: hasPremAccess,
        libraryCounts: {
          accessible: hasPremAccess ? fullCounts : freeCounts,
          total: fullCounts,
        },
        bySubject,
      },
      subscription_price_inr: 49,
      ...subState,
    });
  });

  // --- Chapters by Subject ---
  app.get('/api/class12/subjects/:subjectId/chapters', async (req, res) => {
    const subjectId = String(req.params.subjectId || '');
    if (!isValidC12Subject(subjectId)) {
      res.status(400).json({ error: 'Invalid Class 12 subject.' });
      return;
    }
    const bookMeta = getClass12BookMeta(subjectId);
    const chaptersRaw = db
      .prepare(
        `SELECT c.*,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category = 'note' AND TRIM(COALESCE(m.answer_hi, '')) <> '') as notes_count,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer')) as qa_count,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category = 'very_short_answer') as short_2m_count,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category = 'short_answer') as medium_3m_count,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category = 'long_answer') as long_5m_count,
           (SELECT COUNT(*) FROM c12_materials m WHERE m.chapter_id = c.id AND m.category = 'book') as book_count,
           (SELECT COUNT(*) FROM c12_mcqs q WHERE q.chapter_id = c.id) as mcq_count,
           (SELECT COUNT(*) FROM c12_pyqs p WHERE p.chapter_id = c.id) as pyq_count
         FROM c12_chapters c
         WHERE c.subject_id = ?
         ORDER BY c.chapter_number ASC`
      )
      .all(subjectId) as Array<any>;
    const isAdmin = req.authCtx?.role === 'admin';
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);
    await syncChapterPdfsFromSupabase(db);
    let pdfRows: Array<any> = [];
    try {
      pdfRows = db
        .prepare(
          isAdmin
            ? `SELECT id, subject_id, chapter_id, category, title_hi, title_en, filename, original_name, mime_type, size_bytes, is_premium,
                      COALESCE(storage_url, '') as storage_url,
                      COALESCE(storage_path, '') as storage_path,
                      COALESCE(storage_provider, 'server') as storage_provider
               FROM c12_pdfs
               WHERE subject_id = ? AND chapter_id IS NOT NULL
               ORDER BY CASE WHEN storage_provider = 'supabase' THEN 0 ELSE 1 END, CASE WHEN category = 'book' THEN 0 ELSE 1 END, id DESC`
            : `SELECT id, subject_id, chapter_id, category, title_hi, title_en, filename, original_name, mime_type, size_bytes, is_premium,
                      COALESCE(storage_url, '') as storage_url,
                      COALESCE(storage_path, '') as storage_path,
                      COALESCE(storage_provider, 'server') as storage_provider
               FROM c12_pdfs
               WHERE subject_id = ? AND chapter_id IS NOT NULL AND storage_provider = 'supabase'
               ORDER BY CASE WHEN category = 'book' THEN 0 ELSE 1 END, id DESC`
        )
        .all(subjectId) as Array<any>;
    } catch {
      pdfRows = [];
    }
    const pdfByChapter = new Map<number, any>();
    for (const p of pdfRows) {
      const chId = Number(p.chapter_id || 0);
      if (!chId || pdfByChapter.has(chId)) continue;
      const locked = Boolean(p.is_premium === 1 && !hasPrem);
      const isPrivateSupa =
        String(p.storage_provider || '') === 'supabase' &&
        Boolean(String(p.storage_path || '').trim() || String(p.storage_url || '').trim());
      const url = isPrivateSupa
        ? `/api/class12/supabase-pdfs/${Number(p.id)}/view`
        : p.storage_url || (p.filename ? `/api/class12/files/${encodeURIComponent(p.filename)}` : null);
      pdfByChapter.set(chId, {
        id: Number(p.id),
        category: String(p.category || 'book'),
        title_hi: String(p.title_hi || ''),
        title_en: String(p.title_en || p.title_hi || ''),
        filename: locked ? null : String(p.filename || ''),
        original_name: String(p.original_name || ''),
        mime_type: String(p.mime_type || 'application/pdf'),
        size_bytes: Number(p.size_bytes || 0),
        is_premium: Number(p.is_premium) === 1 ? 1 : 0,
        locked,
        url: locked ? null : url,
      });
    }

    const chapters = chaptersRaw.map((ch) => {
      const pageRangeObj = getClass12ChapterPageRange(subjectId, ch.chapter_number);
      return {
        ...ch,
        page_range:
          subjectId === 'hindi' || subjectId === 'chemistry' || subjectId === 'physics' || subjectId === 'maths' || subjectId === 'biology'
            ? `पृष्ठ ${pageRangeObj.start}–${pageRangeObj.end}`
            : pageRangeObj.label,
        book_name_hi: bookMeta.official_book_hi,
        book_name_en: bookMeta.official_book_en,
        uploaded_pdf: pdfByChapter.get(Number(ch.id)) || null,
      };
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      chapters,
      book_meta: bookMeta,
      has_premium_12: hasPrem,
    });
  });

  // --- Materials (Notes / Important Q&A / Book) with Server-Side Locking ---
  app.get('/api/class12/subjects/:subjectId/materials', (req, res) => {
    const subjectId = String(req.params.subjectId || '');
    if (!isValidC12Subject(subjectId)) {
      res.status(400).json({ error: 'Invalid Class 12 subject.' });
      return;
    }
    const category = String(req.query.category || '').trim();
    const chapterId = Number(req.query.chapter_id || 0);
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    let sql = `
      SELECT m.*, c.chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_materials m
      JOIN c12_chapters c ON c.id = m.chapter_id
      WHERE m.subject_id = ?
    `;
    const params: unknown[] = [subjectId];
    if (
      category === 'note' ||
      category === 'important_qa' ||
      category === 'very_short_answer' ||
      category === 'short_answer' ||
      category === 'long_answer' ||
      category === 'book'
    ) {
      sql += ' AND m.category = ?';
      params.push(category);
    }
    if (Number.isInteger(chapterId) && chapterId > 0) {
      sql += ' AND m.chapter_id = ?';
      params.push(chapterId);
    }
    sql += ' ORDER BY c.chapter_number ASC, CASE WHEN m.exam_year IS NOT NULL THEN 0 ELSE 1 END ASC, COALESCE(m.exam_year, 0) DESC, m.id ASC';

    const rows = db.prepare(sql).all(...params) as Array<any>;
    const materials = rows.map((row) => {
      const locked = row.is_premium === 1 && !hasPrem;
      if (locked) {
        return {
          id: row.id,
          subject_id: row.subject_id,
          chapter_id: row.chapter_id,
          category: row.category,
          title_hi: row.title_hi,
          title_en: row.title_en,
          content_hi: '',
          content_en: '',
          answer_hi: '',
          answer_en: '',
          exam_year: row.exam_year ?? null,
          content_label: row.content_label || 'practice',
          is_premium: 1,
          locked: true,
          chapter_number: row.chapter_number,
          chapter_title_hi: row.chapter_title_hi,
          chapter_title_en: row.chapter_title_en,
        };
      }
      return { ...row, locked: false };
    });
    res.json({ materials, has_premium_12: hasPrem });
  });

  // --- All Materials Across All 6 Class 12 Subjects (Server-Side Locking) ---
  app.get('/api/class12/materials', (req, res) => {
    const subjectId = String(req.query.subject_id || '').trim();
    const category = String(req.query.category || '').trim();
    const q = String(req.query.q || '').trim().slice(0, 100);
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    let sql = `
      SELECT m.*, c.chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_materials m
      JOIN c12_chapters c ON c.id = m.chapter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all') {
      if (!isValidC12Subject(subjectId)) {
        res.status(400).json({ error: 'Invalid Class 12 subject.' });
        return;
      }
      sql += ' AND m.subject_id = ?';
      params.push(subjectId);
    }
    if (
      category === 'note' ||
      category === 'important_qa' ||
      category === 'very_short_answer' ||
      category === 'short_answer' ||
      category === 'long_answer' ||
      category === 'book'
    ) {
      sql += ' AND m.category = ?';
      params.push(category);
    }
    if (q) {
      const like = `%${q}%`;
      sql += ' AND (m.title_hi LIKE ? OR m.title_en LIKE ? OR c.title_hi LIKE ? OR c.title_en LIKE ?)';
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY m.subject_id ASC, c.chapter_number ASC, CASE WHEN m.exam_year IS NOT NULL THEN 0 ELSE 1 END ASC, COALESCE(m.exam_year, 0) DESC, m.id ASC';

    const rows = db.prepare(sql).all(...params) as Array<any>;
    const materials = rows.map((row) => {
      const locked = (row.is_premium === 1 || Number(row.chapter_number || 0) > 1) && !hasPrem;
      if (locked) {
        return {
          id: row.id,
          subject_id: row.subject_id,
          chapter_id: row.chapter_id,
          category: row.category,
          title_hi: row.title_hi,
          title_en: row.title_en,
          content_hi: '',
          content_en: '',
          answer_hi: '',
          answer_en: '',
          exam_year: row.exam_year ?? null,
          content_label: row.content_label || 'practice',
          is_premium: 1,
          locked: true,
          chapter_number: row.chapter_number,
          chapter_title_hi: row.chapter_title_hi,
          chapter_title_en: row.chapter_title_en,
        };
      }
      return { ...row, locked: false };
    });
    res.json({ materials, has_premium_12: hasPrem });
  });

  // --- MCQs with Server-Side Locking ---
  app.get('/api/class12/mcqs', (req, res) => {
    const subjectId = String(req.query.subject_id || '').trim();
    const chapterId = Number(req.query.chapter_id || 0);
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    let sql = `
      SELECT q.*, c.chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_mcqs q
      JOIN c12_chapters c ON c.id = q.chapter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all') {
      if (!isValidC12Subject(subjectId)) {
        res.status(400).json({ error: 'Invalid subject filter.' });
        return;
      }
      sql += ' AND q.subject_id = ?';
      params.push(subjectId);
    }
    if (Number.isInteger(chapterId) && chapterId > 0) {
      sql += ' AND q.chapter_id = ?';
      params.push(chapterId);
    }
    sql += ' ORDER BY q.subject_id ASC, c.chapter_number ASC, q.id ASC';

    const rows = db.prepare(sql).all(...params) as Array<any>;
    const mcqs = rows.map((row) => {
      const locked = row.is_premium === 1 && !hasPrem;
      if (locked) {
        return {
          id: row.id,
          subject_id: row.subject_id,
          chapter_id: row.chapter_id,
          question_hi: row.question_hi,
          question_en: row.question_en,
          option_a_hi: 'प्रीमियम सामग्री (₹49 में अनलॉक करें)',
          option_b_hi: 'प्रीमियम सामग्री',
          option_c_hi: 'प्रीमियम सामग्री',
          option_d_hi: 'प्रीमियम सामग्री',
          option_a_en: 'Premium content (Unlock for ₹49)',
          option_b_en: 'Premium content',
          option_c_en: 'Premium content',
          option_d_en: 'Premium content',
          is_premium: 1,
          locked: true,
          chapter_number: row.chapter_number,
          chapter_title_hi: row.chapter_title_hi,
          chapter_title_en: row.chapter_title_en,
        };
      }
      return { ...row, locked: false };
    });
    res.json({ mcqs, has_premium_12: hasPrem });
  });

  // --- 5-Year PYQs (2022–2026) with Server-Side Locking ---
  app.get('/api/class12/pyqs', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const subjectId = String(req.query.subject_id || '').trim();
    const year = Number(req.query.year || 0);
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    let sql = `
      SELECT p.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_pyqs p
      LEFT JOIN c12_chapters c ON c.id = p.chapter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all') {
      if (!isValidC12Subject(subjectId)) {
        res.status(400).json({ error: 'Invalid subject filter.' });
        return;
      }
      sql += ' AND p.subject_id = ?';
      params.push(subjectId);
    }
    if (Number.isInteger(year) && year >= 2022 && year <= 2026) {
      sql += ' AND p.year = ?';
      params.push(year);
    }
    sql += ' ORDER BY p.year DESC, p.subject_id ASC, p.is_premium ASC, p.id ASC';

    const rows = db.prepare(sql).all(...params) as Array<any>;
    const pyqs = rows.map((row) => {
      const locked = row.is_premium === 1 && !hasPrem;
      let repeatedYears: number[] = [];
      try {
        repeatedYears = JSON.parse(row.repeated_years_json || '[]');
      } catch {
        repeatedYears = [row.year];
      }
      if (locked) {
        return {
          id: row.id,
          subject_id: row.subject_id,
          chapter_id: row.chapter_id,
          year: row.year,
          question_type: row.question_type,
          marks: row.marks,
          question_hi: row.question_hi,
          question_en: row.question_en,
          answer_hi: '',
          answer_en: '',
          explanation_hi: '',
          explanation_en: '',
          repeated_years: repeatedYears,
          is_premium: 1,
          locked: true,
          chapter_title_hi: row.chapter_title_hi,
          chapter_title_en: row.chapter_title_en,
        };
      }
      return {
        id: row.id,
        subject_id: row.subject_id,
        chapter_id: row.chapter_id,
        year: row.year,
        question_type: row.question_type,
        marks: row.marks,
        question_hi: row.question_hi,
        question_en: row.question_en,
        answer_hi: row.answer_hi,
        answer_en: row.answer_en,
        explanation_hi: row.explanation_hi,
        explanation_en: row.explanation_en,
        photo_url: row.photo_url || null,
        pdf_filename: row.pdf_filename || null,
        pdf_original_name: row.pdf_original_name || null,
        pdf_url:
          row.pdf_url || (row.pdf_filename ? `/api/class12/files/${encodeURIComponent(row.pdf_filename)}` : null),
        repeated_years: repeatedYears,
        is_premium: row.is_premium,
        locked: false,
        chapter_title_hi: row.chapter_title_hi,
        chapter_title_en: row.chapter_title_en,
      };
    });
    res.json({ pyqs, has_premium_12: hasPrem });
  });

  // --- Board Papers (2022–2026) ---
  app.get('/api/class12/papers', (req, res) => {
    const subjectId = String(req.query.subject_id || '').trim();
    const year = Number(req.query.year || 0);
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    let sql = 'SELECT * FROM c12_papers WHERE 1=1';
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all') {
      if (!isValidC12Subject(subjectId)) {
        res.status(400).json({ error: 'Invalid subject filter.' });
        return;
      }
      sql += ' AND subject_id = ?';
      params.push(subjectId);
    }
    if (Number.isInteger(year) && year >= 2022 && year <= 2026) {
      sql += ' AND year = ?';
      params.push(year);
    }
    sql += ' ORDER BY year DESC, subject_id ASC';

    const rows = db.prepare(sql).all(...params) as Array<any>;
    const papers = rows.map((row) => ({
      ...row,
      locked: row.is_premium === 1 && !hasPrem,
    }));
    res.json({ papers, has_premium_12: hasPrem });
  });

  // --- In-App Book / PDF Reader Pages (Strict Language & Subject Isolation + Server-Gated) ---
  app.get('/api/class12/pdf-pages/:subjectId/:chapterId', (req, res) => {
    const subjectId = String(req.params.subjectId || '');
    const chapterId = Number(req.params.chapterId || 0);
    const lang = normalizePdfLang(req.query.lang);
    if (!isValidC12Subject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0) {
      res.status(400).json({ error: 'Invalid PDF parameters.' });
      return;
    }
    const ch = db
      .prepare('SELECT id, is_premium, chapter_number FROM c12_chapters WHERE id = ? AND subject_id = ?')
      .get(chapterId, subjectId) as { id: number; is_premium: number; chapter_number: number } | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Chapter not found.' });
      return;
    }
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);
    if ((ch.is_premium === 1 || ch.chapter_number > 1) && !hasPrem) {
      res.status(403).json({ error: 'This is Premium — unlocks for Rs 49 (Class 12).' });
      return;
    }
    const data = buildClass12BookPagesData(db, subjectId, chapterId, lang);
    if (!data) {
      res.status(404).json({ error: 'Chapter book data not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(data);
  });

  // --- Generated Book / Chapter PDF (Real Devanagari Hindi & English, Server-Gated) ---
  app.get('/api/class12/pdf/:subjectId/:chapterId', async (req, res) => {
    try {
      const subjectId = String(req.params.subjectId || '');
      const chapterId = Number(req.params.chapterId || 0);
      const lang = normalizePdfLang(req.query.lang);
      const forceDownload = String(req.query.download || '') === '1';

      if (!isValidC12Subject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0) {
        res.status(400).json({ error: 'Invalid PDF parameters.' });
        return;
      }
      const ch = db
        .prepare('SELECT id, is_premium, chapter_number FROM c12_chapters WHERE id = ? AND subject_id = ?')
        .get(chapterId, subjectId) as { id: number; is_premium: number; chapter_number: number } | undefined;
      if (!ch) {
        res.status(404).json({ error: 'Chapter not found.' });
        return;
      }
      const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);
      if ((ch.is_premium === 1 || ch.chapter_number > 1) && !hasPrem) {
        res.status(403).json({ error: 'This is Premium — unlocks for Rs 49 (Class 12).' });
        return;
      }

      const bookData = buildClass12BookPagesData(db, subjectId, chapterId, lang);
      if (!bookData) {
        res.status(404).json({ error: 'Chapter book data not found.' });
        return;
      }

      const pdfBuffer = await generateClass12PdfBuffer(bookData);
      void forceDownload;
      const disposition = 'inline';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `${disposition}; filename="class12-${subjectId}-ch${bookData.chapter_number}-${lang}.pdf"`
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdfBuffer);
    } catch (err) {
      console.error('Class 12 PDF generation error:', err);
      res.status(500).json({ error: 'Failed to generate PDF.' });
    }
  });

  // --- Search across Class 12 chapters, notes, PYQs ---
  app.get('/api/class12/search', (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    if (!q) {
      res.json({ chapters: [], pyqs: [], materials: [] });
      return;
    }
    const like = `%${q}%`;
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);

    const chapters = db
      .prepare(
        `SELECT * FROM c12_chapters
         WHERE title_hi LIKE ? OR title_en LIKE ? OR syllabus_notes_hi LIKE ? OR syllabus_notes_en LIKE ? OR unit_hi LIKE ? OR unit_en LIKE ?
         ORDER BY chapter_number ASC LIMIT 30`
      )
      .all(like, like, like, like, like, like);

    const pyqRows = db
      .prepare(
        `SELECT * FROM c12_pyqs
         WHERE question_hi LIKE ? OR question_en LIKE ? OR answer_hi LIKE ? OR answer_en LIKE ?
         ORDER BY year DESC LIMIT 20`
      )
      .all(like, like, like, like) as Array<any>;

    const pyqs = pyqRows.map((row) => ({
      ...row,
      locked: row.is_premium === 1 && !hasPrem,
      answer_hi: row.is_premium === 1 && !hasPrem ? '' : row.answer_hi,
      answer_en: row.is_premium === 1 && !hasPrem ? '' : row.answer_en,
    }));

    const matRows = db
      .prepare(
        `SELECT m.*, c.chapter_number FROM c12_materials m
         JOIN c12_chapters c ON c.id = m.chapter_id
         WHERE m.title_hi LIKE ? OR m.title_en LIKE ? OR m.content_hi LIKE ? OR m.content_en LIKE ?
         ORDER BY c.chapter_number ASC LIMIT 25`
      )
      .all(like, like, like, like) as Array<any>;

    const materials = matRows.map((row) => ({
      ...row,
      locked: row.is_premium === 1 && !hasPrem,
      content_hi: row.is_premium === 1 && !hasPrem ? '' : row.content_hi,
      content_en: row.is_premium === 1 && !hasPrem ? '' : row.content_en,
      answer_hi: row.is_premium === 1 && !hasPrem ? '' : row.answer_hi,
      answer_en: row.is_premium === 1 && !hasPrem ? '' : row.answer_en,
    }));

    res.json({ chapters, pyqs, materials, has_premium_12: hasPrem });
  });

  // --- Mock Test Start (strips correct_option!) ---
  app.post('/api/class12/tests/start', (req, res) => {
    const subjectId = String(req.body?.subject_id || 'all').trim();
    const chapterId = Number(req.body?.chapter_id || 0);
    const countRaw = Number(req.body?.count || 10);
    const count = Math.min(30, Math.max(3, Number.isFinite(countRaw) ? countRaw : 10));
    const hasPrem = hasClass12Premium(db, req.authCtx as AuthCtxLike | null);
    if (!hasPrem) {
      res.status(403).json({
        error: 'यह प्रीमियम मॉक टेस्ट है, ₹49 में अनलॉक करें।',
        locked: true,
      });
      return;
    }

    let sql = `
      SELECT q.id, q.subject_id, q.chapter_id, q.question_hi, q.question_en,
             q.option_a_hi, q.option_b_hi, q.option_c_hi, q.option_d_hi,
             q.option_a_en, q.option_b_en, q.option_c_en, q.option_d_en,
             q.is_premium, c.chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_mcqs q
      JOIN c12_chapters c ON c.id = q.chapter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (subjectId !== 'all') {
      if (!isValidC12Subject(subjectId)) {
        res.status(400).json({ error: 'Invalid subject.' });
        return;
      }
      sql += ' AND q.subject_id = ?';
      params.push(subjectId);
    }
    if (Number.isInteger(chapterId) && chapterId > 0) {
      sql += ' AND q.chapter_id = ?';
      params.push(chapterId);
    }
    if (!hasPrem) {
      sql += ' AND q.is_premium = 0';
    }
    sql += ' ORDER BY RANDOM() LIMIT ?';
    params.push(count);

    const questions = db.prepare(sql).all(...params) as Array<any>;
    if (questions.length === 0) {
      res.status(403).json({
        error: hasPrem
          ? 'Is selection me koi MCQ nahi mila.'
          : 'Ye Premium hai, ₹49 me khulega.',
        locked: !hasPrem,
      });
      return;
    }

    const subjLabel =
      subjectId === 'all'
        ? 'Class 12 Full Syllabus Mock Test'
        : `Class 12 ${CLASS12_SUBJECT_MAP[subjectId as Class12SubjectId].name_en} Mock Test`;

    res.json({
      test_title: subjLabel,
      subject_id: subjectId,
      chapter_id: chapterId || null,
      duration_minutes: Math.max(5, Math.ceil(questions.length * 1.5)),
      questions,
    });
  });

  // --- Mock Test Submit (Server-side grading + save attempt) ---
  app.post('/api/class12/tests/submit', (req, res) => {
    const authCtx = req.authCtx as AuthCtxLike | null | undefined;
    const answers = (req.body?.answers || {}) as Record<string, string>;
    const rawQuestionIds = Array.isArray(req.body?.question_ids)
      ? (req.body.question_ids as unknown[]).map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const seenIds = new Set<number>();
    const questionIds: number[] = [];
    for (const n of rawQuestionIds) {
      if (!seenIds.has(n)) {
        seenIds.add(n);
        questionIds.push(n);
      }
    }
    const durationSeconds = Math.max(1, Math.min(18000, Number(req.body?.duration_seconds || 0)));
    const subjectId = String(req.body?.subject_id || 'all');
    const chapterId = Number(req.body?.chapter_id || 0) || null;
    const testTitle = String(req.body?.test_title || 'Class 12 Mock Test').slice(0, 120);

    if (questionIds.length === 0) {
      res.status(400).json({ error: 'No questions submitted.' });
      return;
    }

    const hasPrem = hasClass12Premium(db, authCtx);
    if (!hasPrem) {
      res.status(403).json({
        error: 'यह प्रीमियम मॉक टेस्ट है, ₹49 में अनलॉक करें।',
        locked: true,
      });
      return;
    }

    const placeholders = questionIds.map(() => '?').join(',');
    const rows = db
      .prepare(`SELECT * FROM c12_mcqs WHERE id IN (${placeholders})`)
      .all(...questionIds) as Array<any>;

    const byId = new Map(rows.map((r) => [r.id, r]));
    let correct = 0;
    let wrong = 0;
    let unattempted = 0;
    const review: Array<any> = [];

    for (const qid of questionIds) {
      const q = byId.get(qid);
      if (!q) continue;
      if (q.is_premium === 1 && !hasPrem) continue;
      const rawSelected = String(answers[String(qid)] || '').trim().toUpperCase();
      const selected = ['A', 'B', 'C', 'D'].includes(rawSelected) ? rawSelected : '';
      const correctOpt = String(q.correct_option || 'A').trim().toUpperCase();
      let status: 'correct' | 'wrong' | 'unattempted' = 'unattempted';
      if (!selected) {
        unattempted++;
      } else if (selected === correctOpt) {
        correct++;
        status = 'correct';
      } else {
        wrong++;
        status = 'wrong';
      }
      review.push({
        id: q.id,
        question_hi: q.question_hi || q.question_en || '',
        question_en: q.question_en || q.question_hi || '',
        option_a_hi: q.option_a_hi || q.option_a_en || '',
        option_b_hi: q.option_b_hi || q.option_b_en || '',
        option_c_hi: q.option_c_hi || q.option_c_en || '',
        option_d_hi: q.option_d_hi || q.option_d_en || '',
        option_a_en: q.option_a_en || q.option_a_hi || '',
        option_b_en: q.option_b_en || q.option_b_hi || '',
        option_c_en: q.option_c_en || q.option_c_hi || '',
        option_d_en: q.option_d_en || q.option_d_hi || '',
        selected,
        correct_option: correctOpt,
        status,
        explanation_hi: q.explanation_hi || q.explanation_en || '',
        explanation_en: q.explanation_en || q.explanation_hi || '',
      });
    }

    const total = review.length;
    const marksPerQ = 1;
    const totalMarks = total * marksPerQ;
    const obtainedMarks = correct * marksPerQ;
    const scorePercent = total > 0 ? Math.round((correct / total) * 100) : 0;

    if (authCtx?.userId && authCtx.role === 'student') {
      db.prepare(
        `INSERT INTO c12_test_attempts
          (user_id, test_title, subject_id, chapter_id, total_questions, correct_count, wrong_count, unattempted_count, score_percent, duration_seconds)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        authCtx.userId,
        testTitle,
        subjectId,
        chapterId,
        total,
        correct,
        wrong,
        unattempted,
        scorePercent,
        durationSeconds
      );
    }

    res.json({
      total_questions: total,
      marks_per_q: marksPerQ,
      total_marks: totalMarks,
      obtained_marks: obtainedMarks,
      correct_count: correct,
      wrong_count: wrong,
      unattempted_count: unattempted,
      score_percent: scorePercent,
      duration_seconds: durationSeconds,
      review,
    });
  });

  // --- Class 12 Progress Dashboard ---
  app.get('/api/class12/dashboard', requireStudent, (req, res) => {
    const authCtx = req.authCtx as AuthCtxLike;
    const userId = authCtx.userId;
    if (!userId) {
      res.json({ progress: [], attempts: [], ...getClass12UserSubState(db, authCtx) });
      return;
    }
    const progress = db
      .prepare('SELECT * FROM c12_progress WHERE user_id = ? ORDER BY last_studied_at DESC')
      .all(userId);
    const attempts = db
      .prepare('SELECT * FROM c12_test_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 50')
      .all(userId);
    res.json({ progress, attempts, ...getClass12UserSubState(db, authCtx) });
  });

  app.post('/api/class12/progress/toggle', requireStudent, (req, res) => {
    const authCtx = req.authCtx as AuthCtxLike;
    const userId = authCtx.userId;
    if (!userId) {
      res.json({ ok: true });
      return;
    }
    const subjectId = String(req.body?.subject_id || '');
    const chapterId = Number(req.body?.chapter_id || 0);
    const field = req.body?.field === 'book' ? 'completed_book' : 'completed_notes';
    if (!isValidC12Subject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0) {
      res.status(400).json({ error: 'Invalid progress request.' });
      return;
    }
    const existing = db
      .prepare('SELECT completed_notes, completed_book FROM c12_progress WHERE user_id = ? AND chapter_id = ?')
      .get(userId, chapterId) as { completed_notes: number; completed_book: number } | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO c12_progress (user_id, subject_id, chapter_id, completed_notes, completed_book)
         VALUES (?, ?, ?, ?, ?)`
      ).run(userId, subjectId, chapterId, field === 'completed_notes' ? 1 : 0, field === 'completed_book' ? 1 : 0);
    } else {
      const nextVal = existing[field] ? 0 : 1;
      db.prepare(
        `UPDATE c12_progress SET ${field} = ?, last_studied_at = datetime('now') WHERE user_id = ? AND chapter_id = ?`
      ).run(nextVal, userId, chapterId);
    }
    logClass12Activity(db, userId, authCtx.user?.name || 'Student', 'progress', `Studied ${subjectId} chapter #${chapterId} (${field})`);
    res.json({ ok: true });
  });

  // --- Class 12 Payment Request (NEVER auto-activates!) ---
  app.post('/api/class12/payments/i-have-paid', requireStudent, (req, res) => {
    const authCtx = req.authCtx as AuthCtxLike;
    if (!authCtx.userId || authCtx.role !== 'student') {
      res.json({ ok: true, payment_request_status_12: 'active' });
      return;
    }
    const sub = getClass12UserSubState(db, authCtx);
    if (sub.has_premium_12) {
      res.json({ ok: true, payment_request_status_12: 'active' });
      return;
    }
    const userRow = db
      .prepare('SELECT id, name, phone, firebase_uid FROM users WHERE id = ? LIMIT 1')
      .get(authCtx.userId) as
      | { id: number; name: string; phone: string; firebase_uid?: string | null }
      | undefined;
    db.transaction(() => {
      db.prepare("UPDATE users SET payment_request_status_12 = 'pending', rejection_reason_12 = '' WHERE id = ?").run(authCtx.userId);
      const existingPending = db
        .prepare("SELECT id FROM manual_upi_payments WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '12' AND status = 'pending' LIMIT 1")
        .get(authCtx.userId);
      if (!existingPending && userRow) {
        const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
        db.prepare(
          `INSERT INTO manual_upi_payments (
            submission_key, student_id, student_uid, utr_number, amount_inr, upi_app, payer_note,
            screenshot_url, screenshot_original_name, class_level, status
          ) VALUES (?, ?, ?, ?, 49, 'whatsapp_manual', ?, '', '', '12', 'pending')`
        ).run(
          `wa12_${authCtx.userId}_${Date.now()}_${suffix}`,
          authCtx.userId,
          userRow.firebase_uid || '',
          `WA12_${authCtx.userId}_${Date.now()}`,
          `WhatsApp payment claimed by ${userRow.name} (${userRow.phone || 'no phone'}) [Class 12]`
        );
      }
    })();
    logClass12Activity(db, authCtx.userId, authCtx.user?.name || 'Student', 'payment_request', 'Requested Class 12 ₹49 Premium activation');
    if (onStudentSync) onStudentSync(authCtx.userId);
    res.json({
      ok: true,
      payment_request_status_12: 'pending',
      message: 'Aapki payment check ho rahi hai, thoda wait karo',
    });
  });

  // --- Admin: Class 12 Student Toggle (Strictly Admin Only & Class 12 Isolated) ---
  app.post('/api/admin/class12/students/:id/toggle-premium', requireAdmin, (req, res) => {
    const studentId = Number(req.params.id);
    const action = String(req.body?.action || '').trim().toLowerCase();
    const reason = String(req.body?.reason || '').trim().slice(0, 300);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }
    if (action !== 'activate' && action !== 'revoke' && action !== 'reject') {
      res.status(400).json({ error: 'Action must be activate, reject, or revoke.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const permExpiry = '2099-12-31T23:59:59.000Z';
    db.transaction(() => {
      if (action === 'activate') {
        db.prepare(
          "UPDATE users SET subscription_status_12 = 'active', payment_request_status_12 = 'active', rejection_reason_12 = '', subscription_started_at_12 = ?, subscription_expires_at_12 = ? WHERE id = ? AND role = 'student'"
        ).run(nowIso, permExpiry, studentId);
        db.prepare(
          "UPDATE manual_upi_payments SET status = 'approved', verified_by = 'MR, RITESH BABU', verified_at = ?, expiry_date = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '12' AND status = 'pending'"
        ).run(nowIso, permExpiry, studentId);
      } else if (action === 'reject') {
        const rejectMsg = reason || 'Payment verify nahi ho paya. Kripya sahi screenshot dubara bhejein.';
        db.prepare(
          "UPDATE users SET subscription_status_12 = 'free', payment_request_status_12 = 'rejected', rejection_reason_12 = ?, subscription_expires_at_12 = NULL WHERE id = ? AND role = 'student'"
        ).run(rejectMsg, studentId);
        db.prepare(
          "UPDATE manual_upi_payments SET status = 'rejected', admin_note = ?, verified_by = 'MR, RITESH BABU', verified_at = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '12' AND status = 'pending'"
        ).run(rejectMsg, nowIso, studentId);
      } else {
        db.prepare(
          "UPDATE users SET subscription_status_12 = 'free', payment_request_status_12 = 'free', rejection_reason_12 = '', subscription_expires_at_12 = NULL WHERE id = ? AND role = 'student'"
        ).run(studentId);
        db.prepare(
          "UPDATE manual_upi_payments SET status = 'rejected', verified_by = 'MR, RITESH BABU', verified_at = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '12' AND status = 'pending'"
        ).run(nowIso, studentId);
      }
    })();
    if (onStudentSync) onStudentSync(studentId);
    res.json({
      ok: true,
      student_id: studentId,
      class_level: '12',
      status: action === 'activate' ? 'ACTIVE' : action === 'reject' ? 'REJECTED' : 'FREE',
    });
  });
}
