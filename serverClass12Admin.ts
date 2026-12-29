import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type Database from 'better-sqlite3';
import multer from 'multer';
import type { Class12SubjectId } from './src/data/class12/types.ts';
import { resolveUploadedClass12File } from './serverChunkedUpload.ts';
import {
  deletePdfFromSupabaseTableAndBucket,
  extractPdfsBucketPath,
  insertPdfIntoSupabaseTable,
  invalidateChapterPdfSyncCache,
  streamSupabasePdfInline,
  syncChapterPdfsFromSupabase,
  uploadChapterFileToSupabasePdfsBucket,
  verifyPdfExistsInSupabaseTable,
} from './serverChapterPdfSync.ts';

type Middleware = (req: Request, res: Response, next: NextFunction) => void;

const VALID_C12_SUBJECTS = new Set<string>(['hindi', 'english', 'physics', 'chemistry', 'maths', 'biology']);
const C12_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'class12');
fs.mkdirSync(C12_UPLOAD_DIR, { recursive: true });

function isValidSubject(id: string): id is Class12SubjectId {
  return VALID_C12_SUBJECTS.has(id);
}

function isSafeUrl(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  if (s.startsWith('/') && !s.startsWith('//')) return true;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeText(raw: unknown, maxLen = 4000): string {
  return String(raw ?? '').trim().slice(0, maxLen);
}

function sanitizeFilenameBase(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'file';
}

const c12Upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function detectFileKind(file: Express.Multer.File): 'pdf' | 'image' | null {
  const lower = (file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (
    ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
    /\.(jpe?g|png|webp)$/.test(lower)
  ) {
    return 'image';
  }
  return null;
}

function saveUploadedFile(file: Express.Multer.File, forcedKind?: 'pdf' | 'image'): {
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'pdf' | 'image';
  url: string;
} {
  const kind = detectFileKind(file);
  if (!kind || (forcedKind && kind !== forcedKind)) {
    throw new Error(
      forcedKind === 'pdf'
        ? 'Sirf .pdf file hi upload karein.'
        : forcedKind === 'image'
          ? 'Sirf JPG, PNG, ya WebP photo hi upload karein.'
          : 'Sirf PDF ya JPG/PNG/WebP photo hi upload karein.'
    );
  }
  if (kind === 'image' && file.size > 250 * 1024 * 1024) {
    throw new Error('Photo 250 MB se chhoti honi chahiye.');
  }
  const buf = file.buffer;
  if (kind === 'pdf') {
    if (!buf || buf.length < 5 || buf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error('Invalid PDF file header.');
    }
  } else if (kind === 'image') {
    const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng = buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) {
      throw new Error('Invalid photo file header. Only JPG, PNG, or WebP allowed.');
    }
  }
  const ext = kind === 'pdf' ? '.pdf' : path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
  const safeExt = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : kind === 'pdf' ? '.pdf' : '.jpg';
  const rand = crypto.randomBytes(10).toString('hex');
  const filename = `c12_${Date.now()}_${rand}${safeExt}`;
  const fullPath = path.resolve(C12_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(C12_UPLOAD_DIR)) {
    throw new Error('Invalid upload destination.');
  }
  fs.writeFileSync(fullPath, file.buffer);
  return {
    filename,
    originalName: sanitizeFilenameBase(file.originalname || filename),
    mimeType: file.mimetype || (kind === 'pdf' ? 'application/pdf' : 'image/jpeg'),
    sizeBytes: file.size || file.buffer.length,
    kind,
    url: `/api/class12/files/${encodeURIComponent(filename)}`,
  };
}

function removeUploadedFile(filename: string | null | undefined): void {
  if (!filename) return;
  const base = path.basename(filename);
  const fullPath = path.resolve(C12_UPLOAD_DIR, base);
  if (fullPath.startsWith(C12_UPLOAD_DIR) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore missing/locked file
    }
  }
}

export function initClass12AdminTables(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS c12_pdfs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER,
      category TEXT NOT NULL DEFAULT 'note',
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL DEFAULT 'application/pdf',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      is_premium INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS c12_online_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      subject_id TEXT NOT NULL DEFAULT 'all',
      chapter_id INTEGER,
      question_count INTEGER NOT NULL DEFAULT 20,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      marks_per_q INTEGER NOT NULL DEFAULT 1,
      is_premium INTEGER NOT NULL DEFAULT 1,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS c12_announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      message_hi TEXT NOT NULL,
      message_en TEXT NOT NULL DEFAULT '',
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS c12_quick_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      section_label TEXT NOT NULL DEFAULT 'नया अपडेट',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      button_label TEXT NOT NULL DEFAULT '',
      target_url TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'none',
      image_url TEXT NOT NULL DEFAULT '',
      image_filename TEXT NOT NULL DEFAULT '',
      pdf_url TEXT NOT NULL DEFAULT '',
      pdf_filename TEXT NOT NULL DEFAULT '',
      pdf_name TEXT NOT NULL DEFAULT '',
      is_premium INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS c12_ai_limits (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      daily_free_limit INTEGER NOT NULL DEFAULT 5,
      daily_premium_limit INTEGER NOT NULL DEFAULT 100,
      enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS c12_activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      user_name TEXT NOT NULL DEFAULT 'Admin',
      action_type TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.prepare(
    `INSERT OR IGNORE INTO c12_ai_limits (id, daily_free_limit, daily_premium_limit, enabled)
     VALUES (1, 5, 100, 1)`
  ).run();

  // Non-destructive column migrations for Class 12 PYQ photo & PDF attachments
  for (const colDef of [
    "ALTER TABLE c12_pyqs ADD COLUMN photo_url TEXT DEFAULT ''",
    "ALTER TABLE c12_pyqs ADD COLUMN pdf_filename TEXT DEFAULT ''",
    "ALTER TABLE c12_pyqs ADD COLUMN pdf_original_name TEXT DEFAULT ''",
    "ALTER TABLE c12_pyqs ADD COLUMN pdf_url TEXT DEFAULT ''",
    "ALTER TABLE c12_pdfs ADD COLUMN storage_path TEXT DEFAULT ''",
    "ALTER TABLE c12_pdfs ADD COLUMN storage_provider TEXT DEFAULT 'server'",
    "ALTER TABLE c12_pdfs ADD COLUMN file_hash TEXT DEFAULT ''",
  ]) {
    try {
      db.exec(colDef);
    } catch {
      // column already exists
    }
  }
}

export function logClass12Activity(
  db: Database.Database,
  userId: number | null,
  userName: string,
  actionType: string,
  detail: string
): void {
  try {
    db.prepare(
      `INSERT INTO c12_activity_logs (user_id, user_name, action_type, detail)
       VALUES (?, ?, ?, ?)`
    ).run(userId, sanitizeText(userName || 'System', 100), sanitizeText(actionType, 60), sanitizeText(detail, 500));
  } catch {
    // non-fatal logging
  }
}

export function registerClass12AdminRoutes(
  app: Express,
  db: Database.Database,
  requireAdmin: Middleware,
  hasClass12PremiumFn: (db: Database.Database, authCtx: any) => boolean
): void {
  initClass12AdminTables(db);

  // --- Safe Static Serve for Uploaded Class 12 Files (PDFs & Photos) ---
  app.get('/api/class12/files/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    const safeName = path.basename(rawName);
    if (!safeName || safeName !== rawName || !safeName.startsWith('c12_')) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const fullPath = path.resolve(C12_UPLOAD_DIR, safeName);
    if (!fullPath.startsWith(C12_UPLOAD_DIR) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const ext = path.extname(safeName).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    res.sendFile(fullPath);
  });

  // --- Public/Student Class 12 Isolated Read Routes ---
  app.get('/api/class12/announcements', (_req, res) => {
    const announcements = db
      .prepare('SELECT * FROM c12_announcements WHERE is_published = 1 ORDER BY id DESC LIMIT 30')
      .all();
    res.json({ announcements });
  });

  app.get('/api/class12/quick-items', (req, res) => {
    const hasPrem = hasClass12PremiumFn(db, (req as any).authCtx);
    const rows = db.prepare('SELECT * FROM c12_quick_items ORDER BY id DESC LIMIT 100').all() as Array<any>;
    const items = rows.map((row) => ({
      id: row.id,
      section_label: row.section_label,
      title: row.title,
      description: row.description,
      button_label: row.button_label,
      target_url: row.target_url,
      media_type: row.media_type,
      image_url: row.image_url,
      pdf_url: row.is_premium && !hasPrem ? '' : row.pdf_url,
      pdf_name: row.pdf_name,
      is_premium: Boolean(row.is_premium),
      locked: Boolean(row.is_premium && !hasPrem),
      created_at: row.created_at,
    }));
    res.json({ items, has_premium_12: hasPrem });
  });

  app.get('/api/class12/online-tests', (req, res) => {
    const hasPrem = hasClass12PremiumFn(db, (req as any).authCtx);
    const rows = db
      .prepare('SELECT * FROM c12_online_tests WHERE is_published = 1 ORDER BY id DESC')
      .all() as Array<any>;
    res.json({
      tests: rows.map((t) => ({
        ...t,
        locked: Boolean(t.is_premium && !hasPrem),
      })),
      has_premium_12: hasPrem,
    });
  });

  app.get('/api/class12/pdfs', (req, res) => {
    const hasPrem = hasClass12PremiumFn(db, (req as any).authCtx);
    const subjectId = sanitizeText(req.query.subject_id, 40);
    const where: string[] = [];
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all' && isValidSubject(subjectId)) {
      where.push('subject_id = ?');
      params.push(subjectId);
    }
    const sql = `SELECT id, subject_id, chapter_id, category, title_hi, title_en, filename, original_name, size_bytes, is_premium, COALESCE(storage_url, '') as storage_url, created_at
                 FROM c12_pdfs ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC`;
    const rows = db.prepare(sql).all(...params) as Array<any>;
    res.json({
      pdfs: rows.map((p) => {
        const locked = Boolean(p.is_premium && !hasPrem);
        const resolvedUrl =
          p.storage_url ||
          (p.filename ? `/api/class12/files/${encodeURIComponent(p.filename)}` : null);
        return {
          ...p,
          locked,
          url: locked ? null : resolvedUrl,
        };
      }),
      has_premium_12: hasPrem,
    });
  });

  // --- Admin Summary (STRICTLY Class 12 counts only!) ---
  app.get('/api/admin/class12/summary', requireAdmin, (_req, res) => {
    const nowMs = Date.now();
    const studentRows = db
      .prepare(
        `SELECT id, subscription_status_12, subscription_expires_at_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12
         FROM users WHERE role = 'student'`
      )
      .all() as Array<{
      id: number;
      subscription_status_12: string | null;
      subscription_expires_at_12: string | null;
      payment_request_status_12: string;
    }>;

    let active12 = 0;
    let pending12 = 0;
    let expiredOrFree12 = 0;
    for (const st of studentRows) {
      const isAct =
        st.subscription_status_12 === 'active' &&
        Boolean(st.subscription_expires_at_12 && new Date(st.subscription_expires_at_12).getTime() > nowMs);
      if (isAct) active12 += 1;
      else if (st.payment_request_status_12 === 'pending') pending12 += 1;
      else expiredOrFree12 += 1;
    }

    const totalChapters = (db.prepare('SELECT COUNT(*) as c FROM c12_chapters').get() as { c: number }).c;
    const totalNotes = (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE category = 'note'").get() as { c: number }).c;
    const totalImportantQa = (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE category = 'important_qa'").get() as { c: number }).c;
    const totalBooks = (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE category = 'book'").get() as { c: number }).c;
    const totalMcqs = (db.prepare('SELECT COUNT(*) as c FROM c12_mcqs').get() as { c: number }).c;
    const totalPyqs = (db.prepare('SELECT COUNT(*) as c FROM c12_pyqs').get() as { c: number }).c;
    const totalPapers = (db.prepare('SELECT COUNT(*) as c FROM c12_papers').get() as { c: number }).c;
    const totalPdfs = (db.prepare('SELECT COUNT(*) as c FROM c12_pdfs').get() as { c: number }).c;
    const totalTests = (db.prepare('SELECT COUNT(*) as c FROM c12_online_tests').get() as { c: number }).c;
    const totalAttempts = (db.prepare('SELECT COUNT(*) as c FROM c12_test_attempts').get() as { c: number }).c;
    const totalAnnouncements = (db.prepare('SELECT COUNT(*) as c FROM c12_announcements').get() as { c: number }).c;
    const totalQuickItems = (db.prepare('SELECT COUNT(*) as c FROM c12_quick_items').get() as { c: number }).c;

    const subjects = db.prepare('SELECT * FROM c12_subjects ORDER BY code ASC').all() as Array<any>;
    const subjectBreakdown = subjects.map((s) => ({
      ...s,
      chapter_count: (db.prepare('SELECT COUNT(*) as c FROM c12_chapters WHERE subject_id = ?').get(s.id) as { c: number }).c,
      note_count: (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND category = 'note'").get(s.id) as { c: number }).c,
      book_count: (db.prepare("SELECT COUNT(*) as c FROM c12_materials WHERE subject_id = ? AND category = 'book'").get(s.id) as { c: number }).c,
      mcq_count: (db.prepare('SELECT COUNT(*) as c FROM c12_mcqs WHERE subject_id = ?').get(s.id) as { c: number }).c,
      pyq_count: (db.prepare('SELECT COUNT(*) as c FROM c12_pyqs WHERE subject_id = ?').get(s.id) as { c: number }).c,
      pdf_count: (db.prepare('SELECT COUNT(*) as c FROM c12_pdfs WHERE subject_id = ?').get(s.id) as { c: number }).c,
    }));

    const aiLimits = db.prepare('SELECT * FROM c12_ai_limits WHERE id = 1').get();

    res.json({
      counts: {
        totalRegisteredStudents: studentRows.length,
        activeSubscribers12: active12,
        pendingSubscribers12: pending12,
        expiredOrFree12,
        totalPaymentsInr12: active12 * 49,
        chapters: totalChapters,
        notes: totalNotes,
        importantQa: totalImportantQa,
        books: totalBooks,
        mcqs: totalMcqs,
        pyqs: totalPyqs,
        papers: totalPapers,
        pdfs: totalPdfs,
        onlineTests: totalTests,
        testAttempts: totalAttempts,
        announcements: totalAnnouncements,
        quickItems: totalQuickItems,
      },
      subjects: subjectBreakdown,
      aiLimits,
    });
  });

  // --- Admin: Class 12 Student List (Strictly Class 12th status & activity) ---
  app.get('/api/admin/class12/students', requireAdmin, (req, res) => {
    const q = sanitizeText(req.query.q, 80).toLowerCase();
    const nowMs = Date.now();
    const rows = db
      .prepare(
        `SELECT u.id, u.name, u.phone, u.email, u.created_at,
                COALESCE(u.subscription_status_12, 'free') as subscription_status_12,
                u.subscription_expires_at_12,
                COALESCE(u.payment_request_status_12, 'free') as payment_request_status_12,
                (SELECT COUNT(*) FROM c12_progress p WHERE p.user_id = u.id AND (p.completed_notes = 1 OR p.completed_book = 1)) as completed_chapters_12,
                (SELECT COUNT(*) FROM c12_test_attempts a WHERE a.user_id = u.id) as test_count_12,
                (SELECT ROUND(AVG(a.score_percent)) FROM c12_test_attempts a WHERE a.user_id = u.id) as avg_score_12
         FROM users u
         WHERE u.role = 'student'
         ORDER BY u.id DESC`
      )
      .all() as Array<any>;

    const students = rows
      .map((r) => {
        const isAct =
          r.subscription_status_12 === 'active' &&
          Boolean(r.subscription_expires_at_12 && new Date(r.subscription_expires_at_12).getTime() > nowMs);
        const computed_status_12: 'ACTIVE' | 'PENDING' | 'FREE' = isAct
          ? 'ACTIVE'
          : r.payment_request_status_12 === 'pending'
            ? 'PENDING'
            : 'FREE';
        return {
          ...r,
          computed_status_12,
          avg_score_12: r.avg_score_12 ?? 0,
        };
      })
      .filter((s) => {
        if (!q) return true;
        return (
          String(s.name || '').toLowerCase().includes(q) ||
          String(s.phone || '').toLowerCase().includes(q) ||
          String(s.email || '').toLowerCase().includes(q)
        );
      });

    res.json({ students });
  });

  // --- Admin: 6 Subjects Management (Class 12) ---
  app.put('/api/admin/class12/subjects/:id', requireAdmin, (req, res) => {
    const id = sanitizeText(req.params.id, 40);
    if (!isValidSubject(id)) {
      res.status(400).json({ error: 'Invalid Class 12 subject.' });
      return;
    }
    const nameHi = sanitizeText(req.body?.name_hi, 120);
    const nameEn = sanitizeText(req.body?.name_en, 120);
    const taglineHi = sanitizeText(req.body?.tagline_hi, 200);
    const taglineEn = sanitizeText(req.body?.tagline_en, 200);
    const bookTitleHi = sanitizeText(req.body?.book_title_hi, 200);
    const bookTitleEn = sanitizeText(req.body?.book_title_en, 200);
    const theoryMarks = Number(req.body?.theory_marks ?? 70);
    const internalMarks = Number(req.body?.internal_marks ?? 30);
    const examPatternHi = sanitizeText(req.body?.exam_pattern_hi, 400);
    if (!nameHi) {
      res.status(400).json({ error: 'Subject name zaroori hai.' });
      return;
    }
    db.prepare(
      `UPDATE c12_subjects
       SET name_hi = ?, name_en = ?, tagline_hi = ?, tagline_en = ?,
           book_title_hi = ?, book_title_en = ?, theory_marks = ?, internal_marks = ?, exam_pattern_hi = ?
       WHERE id = ?`
    ).run(
      nameHi,
      nameEn || nameHi,
      taglineHi,
      taglineEn || taglineHi,
      bookTitleHi,
      bookTitleEn || bookTitleHi,
      Number.isFinite(theoryMarks) ? theoryMarks : 70,
      Number.isFinite(internalMarks) ? internalMarks : 30,
      examPatternHi,
      id
    );
    logClass12Activity(db, null, 'Admin', 'subject_update', `Updated Class 12 subject: ${nameHi}`);
    res.json({ ok: true });
  });

  // --- Admin: Chapters CRUD (Class 12) ---
  app.get('/api/admin/class12/chapters', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.query.subject_id, 40);
    const rows =
      subjectId && subjectId !== 'all' && isValidSubject(subjectId)
        ? db.prepare('SELECT * FROM c12_chapters WHERE subject_id = ? ORDER BY chapter_number ASC').all(subjectId)
        : db.prepare('SELECT * FROM c12_chapters ORDER BY subject_id ASC, chapter_number ASC').all();
    res.json({ chapters: rows });
  });

  app.post('/api/admin/class12/chapters', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.body?.subject_id, 40);
    const chapterNumber = Number(req.body?.chapter_number);
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const titleEn = sanitizeText(req.body?.title_en, 200) || titleHi;
    const unitHi = sanitizeText(req.body?.unit_hi, 120) || 'इकाई 1';
    const unitEn = sanitizeText(req.body?.unit_en, 120) || unitHi;
    const marksWeightage = sanitizeText(req.body?.marks_weightage, 60) || '5 Marks';
    const syllabusNotesHi = sanitizeText(req.body?.syllabus_notes_hi, 2000);
    const syllabusNotesEn = sanitizeText(req.body?.syllabus_notes_en, 2000) || syllabusNotesHi;

    if (!isValidSubject(subjectId) || !Number.isInteger(chapterNumber) || chapterNumber <= 0 || !titleHi) {
      res.status(400).json({ error: 'Valid subject, chapter number, aur title zaroori hai.' });
      return;
    }
    const isPremium = chapterNumber === 1 ? 0 : 1;
    try {
      const info = db
        .prepare(
          `INSERT INTO c12_chapters
           (subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en, marks_weightage, syllabus_notes_hi, syllabus_notes_en, is_premium)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(subjectId, unitHi, unitEn, chapterNumber, titleHi, titleEn, marksWeightage, syllabusNotesHi, syllabusNotesEn, isPremium);
      logClass12Activity(db, null, 'Admin', 'chapter_add', `Added Ch ${chapterNumber}: ${titleHi} (${subjectId})`);
      res.json({ ok: true, id: Number(info.lastInsertRowid) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Ye chapter number pehle se maujood ho sakta hai.' });
    }
  });

  app.put('/api/admin/class12/chapters/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid chapter ID.' });
      return;
    }
    const chapterNumber = Number(req.body?.chapter_number);
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const titleEn = sanitizeText(req.body?.title_en, 200) || titleHi;
    const unitHi = sanitizeText(req.body?.unit_hi, 120) || 'इकाई 1';
    const unitEn = sanitizeText(req.body?.unit_en, 120) || unitHi;
    const marksWeightage = sanitizeText(req.body?.marks_weightage, 60) || '5 Marks';
    const syllabusNotesHi = sanitizeText(req.body?.syllabus_notes_hi, 2000);
    const syllabusNotesEn = sanitizeText(req.body?.syllabus_notes_en, 2000) || syllabusNotesHi;

    if (!Number.isInteger(chapterNumber) || chapterNumber <= 0 || !titleHi) {
      res.status(400).json({ error: 'Valid chapter number aur title zaroori hai.' });
      return;
    }
    const isPremium = chapterNumber === 1 ? 0 : 1;
    db.prepare(
      `UPDATE c12_chapters
       SET unit_hi = ?, unit_en = ?, chapter_number = ?, title_hi = ?, title_en = ?,
           marks_weightage = ?, syllabus_notes_hi = ?, syllabus_notes_en = ?, is_premium = ?
       WHERE id = ?`
    ).run(unitHi, unitEn, chapterNumber, titleHi, titleEn, marksWeightage, syllabusNotesHi, syllabusNotesEn, isPremium, id);
    logClass12Activity(db, null, 'Admin', 'chapter_edit', `Edited Ch ${chapterNumber}: ${titleHi}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/class12/chapters/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid chapter ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_chapters WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'chapter_delete', `Deleted chapter ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: Notes / Important Q&A / Books CRUD (Class 12) ---
  app.get('/api/admin/class12/materials', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.query.subject_id, 40);
    const category = sanitizeText(req.query.category, 30);
    const where: string[] = [];
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all' && isValidSubject(subjectId)) {
      where.push('m.subject_id = ?');
      params.push(subjectId);
    }
    if (['note', 'important_qa', 'book'].includes(category)) {
      where.push('m.category = ?');
      params.push(category);
    }
    const rows = db
      .prepare(
        `SELECT m.*, c.chapter_number, c.title_hi as chapter_title_hi
         FROM c12_materials m
         LEFT JOIN c12_chapters c ON c.id = m.chapter_id
         ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY m.id DESC LIMIT 300`
      )
      .all(...params);
    res.json({ materials: rows });
  });

  app.post('/api/admin/class12/materials', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.body?.subject_id, 40);
    const chapterId = Number(req.body?.chapter_id);
    const category = ['note', 'important_qa', 'book'].includes(req.body?.category) ? req.body.category : 'note';
    const titleHi = sanitizeText(req.body?.title_hi, 250);
    const titleEn = sanitizeText(req.body?.title_en, 250) || titleHi;
    const contentHi = sanitizeText(req.body?.content_hi, 12000);
    const contentEn = sanitizeText(req.body?.content_en, 12000) || contentHi;
    const answerHi = sanitizeText(req.body?.answer_hi, 8000);
    const answerEn = sanitizeText(req.body?.answer_en, 8000) || answerHi;

    if (!isValidSubject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0 || !titleHi || !contentHi) {
      res.status(400).json({ error: 'Subject, Chapter, Title aur Content zaroori hai.' });
      return;
    }
    const ch = db.prepare('SELECT chapter_number FROM c12_chapters WHERE id = ?').get(chapterId) as { chapter_number: number } | undefined;
    if (!ch) {
      res.status(400).json({ error: 'Selected chapter nahi mila.' });
      return;
    }
    const isPremium = ch.chapter_number === 1 ? 0 : 1;
    const info = db
      .prepare(
        `INSERT INTO c12_materials (subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, is_premium)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(subjectId, chapterId, category, titleHi, titleEn, contentHi, contentEn, answerHi, answerEn, isPremium);
    logClass12Activity(db, null, 'Admin', `${category}_add`, `Added Class 12 ${category}: ${titleHi}`);
    res.json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  app.put('/api/admin/class12/materials/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const titleHi = sanitizeText(req.body?.title_hi, 250);
    const titleEn = sanitizeText(req.body?.title_en, 250) || titleHi;
    const contentHi = sanitizeText(req.body?.content_hi, 12000);
    const contentEn = sanitizeText(req.body?.content_en, 12000) || contentHi;
    const answerHi = sanitizeText(req.body?.answer_hi, 8000);
    const answerEn = sanitizeText(req.body?.answer_en, 8000) || answerHi;
    if (!titleHi || !contentHi) {
      res.status(400).json({ error: 'Title aur Content zaroori hai.' });
      return;
    }
    db.prepare(
      `UPDATE c12_materials SET title_hi = ?, title_en = ?, content_hi = ?, content_en = ?, answer_hi = ?, answer_en = ? WHERE id = ?`
    ).run(titleHi, titleEn, contentHi, contentEn, answerHi, answerEn, id);
    logClass12Activity(db, null, 'Admin', 'material_edit', `Updated Class 12 material: ${titleHi}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/class12/materials/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_materials WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'material_delete', `Deleted Class 12 material ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: MCQs CRUD & Bulk Upload (Class 12) ---
  app.get('/api/admin/class12/mcqs', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.query.subject_id, 40);
    const rows =
      subjectId && subjectId !== 'all' && isValidSubject(subjectId)
        ? db
            .prepare(
              `SELECT m.*, c.chapter_number, c.title_hi as chapter_title_hi
               FROM c12_mcqs m LEFT JOIN c12_chapters c ON c.id = m.chapter_id
               WHERE m.subject_id = ? ORDER BY m.id DESC LIMIT 300`
            )
            .all(subjectId)
        : db
            .prepare(
              `SELECT m.*, c.chapter_number, c.title_hi as chapter_title_hi
               FROM c12_mcqs m LEFT JOIN c12_chapters c ON c.id = m.chapter_id
               ORDER BY m.id DESC LIMIT 300`
            )
            .all();
    res.json({ mcqs: rows });
  });

  app.post('/api/admin/class12/mcqs', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.body?.subject_id, 40);
    const chapterId = Number(req.body?.chapter_id);
    const qHi = sanitizeText(req.body?.question_hi, 1200);
    const qEn = sanitizeText(req.body?.question_en, 1200) || qHi;
    const oA = sanitizeText(req.body?.option_a_hi, 400);
    const oB = sanitizeText(req.body?.option_b_hi, 400);
    const oC = sanitizeText(req.body?.option_c_hi, 400);
    const oD = sanitizeText(req.body?.option_d_hi, 400);
    const correct = String(req.body?.correct_option || 'A').toUpperCase();
    const expHi = sanitizeText(req.body?.explanation_hi, 1500);

    if (!isValidSubject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0 || !qHi || !oA || !oB || !oC || !oD || !['A', 'B', 'C', 'D'].includes(correct)) {
      res.status(400).json({ error: 'Sabhi MCQ fields aur sahi option (A/B/C/D) zaroori hain.' });
      return;
    }
    const ch = db.prepare('SELECT chapter_number FROM c12_chapters WHERE id = ?').get(chapterId) as { chapter_number: number } | undefined;
    if (!ch) {
      res.status(400).json({ error: 'Selected chapter nahi mila.' });
      return;
    }
    const isPremium = ch.chapter_number === 1 ? 0 : 1;
    const info = db
      .prepare(
        `INSERT INTO c12_mcqs (subject_id, chapter_id, question_hi, question_en, option_a_hi, option_b_hi, option_c_hi, option_d_hi, option_a_en, option_b_en, option_c_en, option_d_en, correct_option, explanation_hi, explanation_en, is_premium)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(subjectId, chapterId, qHi, qEn, oA, oB, oC, oD, oA, oB, oC, oD, correct, expHi, expHi, isPremium);
    logClass12Activity(db, null, 'Admin', 'mcq_add', `Added Class 12 MCQ (${subjectId})`);
    res.json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  app.post('/api/admin/class12/bulk', requireAdmin, (req, res) => {
    const mode = req.body?.mode === 'notes' ? 'notes' : 'mcq';
    const subjectId = sanitizeText(req.body?.subject_id, 40);
    const chapterId = Number(req.body?.chapter_id);
    const rawText = String(req.body?.raw_text || '').trim();

    if (!isValidSubject(subjectId) || !Number.isInteger(chapterId) || chapterId <= 0 || !rawText) {
      res.status(400).json({ error: 'Subject, Chapter aur bulk data text zaroori hai.' });
      return;
    }
    const ch = db.prepare('SELECT chapter_number FROM c12_chapters WHERE id = ?').get(chapterId) as { chapter_number: number } | undefined;
    if (!ch) {
      res.status(400).json({ error: 'Selected chapter nahi mila.' });
      return;
    }
    const isPremium = ch.chapter_number === 1 ? 0 : 1;
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let inserted = 0;

    if (mode === 'mcq') {
      const stmt = db.prepare(
        `INSERT INTO c12_mcqs (subject_id, chapter_id, question_hi, question_en, option_a_hi, option_b_hi, option_c_hi, option_d_hi, option_a_en, option_b_en, option_c_en, option_d_en, correct_option, explanation_hi, explanation_en, is_premium)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const tx = db.transaction(() => {
        for (const line of lines) {
          const parts = line.split('|').map((p) => p.trim());
          if (parts.length < 6) continue;
          const [q, a, b, c, d, ansRaw, exp = ''] = parts;
          const ans = ansRaw.toUpperCase().slice(0, 1);
          if (!q || !a || !b || !c || !d || !['A', 'B', 'C', 'D'].includes(ans)) continue;
          stmt.run(subjectId, chapterId, q, q, a, b, c, d, a, b, c, d, ans, exp, exp, isPremium);
          inserted += 1;
        }
      });
      tx();
    } else {
      const stmt = db.prepare(
        `INSERT INTO c12_materials (subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, is_premium)
         VALUES (?, ?, 'note', ?, ?, ?, ?, '', '', ?)`
      );
      const tx = db.transaction(() => {
        for (const line of lines) {
          const parts = line.split('|').map((p) => p.trim());
          if (parts.length < 2) continue;
          const [title, ...rest] = parts;
          const content = rest.join(' | ').trim();
          if (!title || !content) continue;
          stmt.run(subjectId, chapterId, title, title, content, content, isPremium);
          inserted += 1;
        }
      });
      tx();
    }

    if (inserted === 0) {
      res.status(400).json({
        error:
          mode === 'mcq'
            ? 'Format galat hai. Har line aise likhein: Question | Option A | Option B | Option C | Option D | A | Explanation'
            : 'Format galat hai. Har line aise likhein: Note Title | Note Content',
      });
      return;
    }
    logClass12Activity(db, null, 'Admin', 'bulk_upload', `Bulk uploaded ${inserted} Class 12 ${mode}`);
    res.json({ ok: true, inserted });
  });

  app.delete('/api/admin/class12/mcqs/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid MCQ ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_mcqs WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'mcq_delete', `Deleted Class 12 MCQ ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: PDF Upload Center (Class 12) ---
  app.get('/api/admin/class12/pdfs', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, c.chapter_number, c.title_hi as chapter_title_hi
         FROM c12_pdfs p LEFT JOIN c12_chapters c ON c.id = p.chapter_id
         ORDER BY p.id DESC`
      )
      .all() as Array<any>;
    res.json({
      pdfs: rows.map((p) => ({
        ...p,
        url:
          p.storage_url ||
          (p.filename ? `/api/class12/files/${encodeURIComponent(p.filename)}` : null),
      })),
    });
  });

  for (const ddl of [
    'ALTER TABLE c12_pyqs ADD COLUMN pdf_url TEXT NOT NULL DEFAULT \'\'',
    'ALTER TABLE c12_pdfs ADD COLUMN storage_url TEXT NOT NULL DEFAULT \'\'',
  ]) {
    try {
      db.exec(ddl);
    } catch {
      // column already exists
    }
  }

  // Serve Class 12 Chapter Book PDF / Photo stored in private Supabase 'pdfs' bucket
  app.get('/api/class12/supabase-pdfs/:id/view', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PDF ID.' });
      return;
    }
    await syncChapterPdfsFromSupabase(db);
    const rec = db
      .prepare('SELECT id, storage_path, storage_url, storage_provider, mime_type, original_name, is_premium FROM c12_pdfs WHERE id = ? LIMIT 1')
      .get(id) as
      | {
          id: number;
          storage_path: string | null;
          storage_url: string | null;
          storage_provider: string | null;
          mime_type: string | null;
          original_name: string | null;
          is_premium: number;
        }
      | undefined;
    if (!rec || rec.storage_provider !== 'supabase' || (!rec.storage_path && !rec.storage_url)) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const hasPrem = hasClass12PremiumFn(db, (req as any).authCtx);
    if (rec.is_premium === 1 && !hasPrem) {
      res.status(403).json({ error: 'Yeh premium content hai. Class 12 ₹49 plan ke baad khulega.' });
      return;
    }
    const stillInTable = await verifyPdfExistsInSupabaseTable({
      fileUrl: rec.storage_url,
      storagePath: rec.storage_path,
    });
    if (!stillInTable) {
      res.status(404).json({ error: 'Yeh PDF ab Supabase pdfs table me nahi hai.' });
      return;
    }
    await streamSupabasePdfInline(
      res,
      rec.storage_path || rec.storage_url || '',
      rec.mime_type || 'application/pdf',
      rec.original_name || 'chapter-book.pdf'
    );
  });

  app.post('/api/admin/class12/pdfs', requireAdmin, c12Upload.single('pdf'), async (req, res) => {
    try {
      const file = req.file;
      const incomingPdfUrl = sanitizeText(req.body?.pdf_url || req.body?.storage_url, 1500);
      if (!file && !incomingPdfUrl && !req.body?.uploaded_filename) {
        res.status(400).json({ error: 'Kripya PDF file chunein.' });
        return;
      }
      if (incomingPdfUrl && !isSafeUrl(incomingPdfUrl)) {
        res.status(400).json({ error: 'Valid HTTPS Supabase Storage PDF URL chahiye.' });
        return;
      }
      const subjectId = sanitizeText(req.body?.subject_id, 40);
      const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
      const category = ['note', 'book', 'pyq', 'paper', 'general'].includes(req.body?.category)
        ? req.body.category
        : 'note';
      const origName = file
        ? file.originalname
        : sanitizeText(req.body?.original_name || req.body?.pdf_original_name, 200) || 'document.pdf';
      const titleHi = sanitizeText(req.body?.title_hi, 200) || sanitizeFilenameBase(origName);
      const titleEn = sanitizeText(req.body?.title_en, 200) || titleHi;
      const isPremium = req.body?.is_premium === '0' || req.body?.is_premium === 'false' ? 0 : 1;

      if (!isValidSubject(subjectId)) {
        res.status(400).json({ error: 'Valid Class 12 subject chunein.' });
        return;
      }

      const safeChapterId = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
      let chapterNumber = 0;
      let chapterTitle = '';
      if (safeChapterId) {
        const chRow = db
          .prepare('SELECT chapter_number, title_hi, title_en FROM c12_chapters WHERE id = ? LIMIT 1')
          .get(safeChapterId) as { chapter_number: number; title_hi: string; title_en: string } | undefined;
        if (chRow) {
          chapterNumber = Number(chRow.chapter_number || 0);
          chapterTitle = String(chRow.title_hi || chRow.title_en || '');
        }
      }

      let filename = '';
      let originalName = origName;
      let mimeType = 'application/pdf';
      let sizeBytes = Math.max(0, Math.round(Number(req.body?.size_bytes || 0)));
      let storageUrl = '';
      let storagePath = sanitizeText(req.body?.storage_path, 400);
      let storageProvider: 'server' | 'supabase' = 'server';
      let fileHash = sanitizeText(req.body?.file_hash, 128).toLowerCase();
      let responseUrl = '';

      const uploadedPre = req.body?.uploaded_filename
        ? resolveUploadedClass12File(req.body.uploaded_filename)
        : null;

      if (category === 'book' && (file || uploadedPre)) {
        let buf: Buffer;
        let ext = '.pdf';
        if (file) {
          buf = file.buffer;
          const isPdfMagic = buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
          if (isPdfMagic) {
            ext = '.pdf';
            mimeType = 'application/pdf';
          } else if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
            ext = '.jpg';
            mimeType = 'image/jpeg';
          } else if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
            ext = '.png';
            mimeType = 'image/png';
          } else if (
            buf.length >= 12 &&
            buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buf.subarray(8, 12).toString('ascii') === 'WEBP'
          ) {
            ext = '.webp';
            mimeType = 'image/webp';
          } else {
            res.status(400).json({ error: 'Invalid file format. Sirf asli PDF ya JPG/PNG/WebP Photo upload karein.' });
            return;
          }
          originalName = sanitizeText(file.originalname || `chapter-${chapterNumber}${ext}`, 200);
        } else {
          const diskPath = path.resolve(C12_UPLOAD_DIR, uploadedPre!.filename);
          buf = fs.readFileSync(diskPath);
          ext = path.extname(uploadedPre!.filename).toLowerCase() || '.pdf';
          mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'application/pdf';
          originalName = sanitizeText(origName || uploadedPre!.filename, 200);
          try {
            if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
          } catch {
            // non-fatal
          }
        }
        sizeBytes = buf.length;
        fileHash = crypto.createHash('sha256').update(buf).digest('hex');

        const uploaded = await uploadChapterFileToSupabasePdfsBucket({
          classLevel: '12',
          subject: subjectId,
          chapterNumber,
          buffer: buf,
          ext,
          mimeType,
        });
        storagePath = uploaded.storagePath;
        storageUrl = uploaded.publicUrl;
        storageProvider = 'supabase';
      } else if (uploadedPre) {
        filename = uploadedPre.filename;
        sizeBytes = uploadedPre.sizeBytes;
        responseUrl = `/api/class12/files/${encodeURIComponent(uploadedPre.filename)}`;
      } else if (incomingPdfUrl) {
        const localMatch = /^\/api\/class12\/files\/([^/?#]+)/i.exec(incomingPdfUrl);
        if (localMatch) {
          const decoded = decodeURIComponent(localMatch[1]);
          const localVerified = resolveUploadedClass12File(decoded);
          if (localVerified) {
            filename = localVerified.filename;
            sizeBytes = localVerified.sizeBytes;
            responseUrl = `/api/class12/files/${encodeURIComponent(localVerified.filename)}`;
          } else {
            storageUrl = incomingPdfUrl;
            responseUrl = incomingPdfUrl;
          }
        } else {
          storageUrl = incomingPdfUrl;
          responseUrl = incomingPdfUrl;
          if (storagePath && incomingPdfUrl.includes('supabase.')) {
            storageProvider = 'supabase';
          }
        }
      } else if (file) {
        const saved = saveUploadedFile(file);
        filename = saved.filename;
        originalName = saved.originalName;
        mimeType = saved.mimeType;
        sizeBytes = saved.sizeBytes;
        responseUrl = saved.url;
      }

      const uploadedNewBucketPath = storageProvider === 'supabase' && storagePath && (file || uploadedPre) ? storagePath : null;
      const incomingYearRaw = req.body?.year ?? req.body?.exam_year;
      const examYear =
        incomingYearRaw !== undefined &&
        incomingYearRaw !== null &&
        String(incomingYearRaw).trim() !== '' &&
        Number.isFinite(Number(incomingYearRaw)) &&
        Number(incomingYearRaw) >= 2016 &&
        Number(incomingYearRaw) <= 2030
          ? Math.round(Number(incomingYearRaw))
          : null;
      const chapterLabel =
        chapterNumber > 0 && chapterTitle
          ? `${chapterNumber} - ${chapterTitle}`
          : chapterTitle || String(chapterNumber || '');

      if (storageProvider === 'supabase' && storageUrl) {
        await insertPdfIntoSupabaseTable(
          {
            class_level: '12',
            subject: subjectId,
            chapter: chapterLabel,
            year: examYear,
            file_name: originalName,
            file_url: storageUrl,
            storage_provider: 'supabase',
          },
          uploadedNewBucketPath
        );
      }

      // Never auto-delete any previous or other chapter's PDF on upload.
      // Deletion ONLY happens when Admin explicitly clicks DELETE -> Haan on that exact chapter.
      const info = db
        .prepare(
          `INSERT INTO c12_pdfs (subject_id, chapter_id, category, title_hi, title_en, filename, original_name, mime_type, size_bytes, is_premium, storage_url, storage_path, storage_provider, file_hash)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          subjectId,
          safeChapterId,
          category,
          titleHi,
          titleEn,
          filename,
          originalName,
          mimeType,
          sizeBytes,
          isPremium,
          storageUrl,
          storagePath || extractPdfsBucketPath(storageUrl) || '',
          storageProvider,
          fileHash
        );

      const newId = Number(info.lastInsertRowid);
      if (storageProvider === 'supabase' && (storagePath || storageUrl)) {
        responseUrl = `/api/class12/supabase-pdfs/${newId}/view`;
      }
      invalidateChapterPdfSyncCache();
      logClass12Activity(db, null, 'Admin', 'pdf_upload', `Uploaded Class 12 PDF/Photo: ${titleHi}`);
      res.json({
        ok: true,
        id: newId,
        url: responseUrl,
        file_url: storageUrl,
        storage_provider: storageProvider,
        mime_type: mimeType,
        original_name: originalName,
        title_hi: titleHi,
        savedToSupabaseBucket: storageProvider === 'supabase',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'PDF / Photo upload fail hua.' });
    }
  });

  app.delete('/api/admin/class12/pdfs/:id', requireAdmin, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PDF ID.' });
      return;
    }
    const row = db
      .prepare('SELECT filename, storage_path, storage_url, storage_provider FROM c12_pdfs WHERE id = ?')
      .get(id) as
      | { filename: string; storage_path?: string; storage_url?: string; storage_provider?: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'PDF not found.' });
      return;
    }

    if (row.storage_provider === 'supabase' && (row.storage_path || row.storage_url)) {
      const sbDel = await deletePdfFromSupabaseTableAndBucket({
        fileUrl: row.storage_url,
        storagePath: row.storage_path,
      });
      if (!sbDel.ok) {
        res.status(502).json({ error: `Supabase delete fail hua: ${sbDel.error || 'Unknown error'}` });
        return;
      }
    }

    db.prepare('DELETE FROM c12_pdfs WHERE id = ?').run(id);

    if (row.filename) {
      const stillUsed = db.prepare('SELECT 1 FROM c12_pdfs WHERE filename = ? LIMIT 1').get(row.filename);
      if (!stillUsed) removeUploadedFile(row.filename);
    }
    invalidateChapterPdfSyncCache();
    logClass12Activity(db, null, 'Admin', 'pdf_delete', `Deleted Class 12 PDF ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: 10-Year PYQ (2016–2025/2026) CRUD (Class 12) ---
  app.get('/api/admin/class12/pyqs', requireAdmin, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const subjectId = sanitizeText(req.query.subject_id, 40);
    const chapterId = req.query.chapter_id ? Number(req.query.chapter_id) : 0;
    const year = req.query.year ? Number(req.query.year) : 0;

    let sql = `
      SELECT p.*, c.chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
      FROM c12_pyqs p
      LEFT JOIN c12_chapters c ON c.id = p.chapter_id
      WHERE 1=1
    `;
    const params: unknown[] = [];
    if (subjectId && subjectId !== 'all' && isValidSubject(subjectId)) {
      sql += ' AND p.subject_id = ?';
      params.push(subjectId);
    }
    if (Number.isInteger(chapterId) && chapterId > 0) {
      sql += ' AND p.chapter_id = ?';
      params.push(chapterId);
    }
    if (Number.isInteger(year) && year >= 2010 && year <= 2030) {
      sql += ' AND p.year = ?';
      params.push(year);
    }
    sql += ' ORDER BY p.year DESC, p.subject_id ASC, c.chapter_number ASC, p.id DESC LIMIT 1000';
    const rows = db.prepare(sql).all(...params);
    res.json({ pyqs: rows });
  });

  app.post(
    '/api/admin/class12/pyqs',
    requireAdmin,
    c12Upload.fields([
      { name: 'photo', maxCount: 1 },
      { name: 'pdf', maxCount: 1 },
    ]),
    (req, res) => {
      try {
        const subjectId = sanitizeText(req.body?.subject_id, 40);
        const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
        const year = Number(req.body?.year);
        const qType = ['mcq', 'short', 'long'].includes(req.body?.question_type) ? req.body.question_type : 'short';
        const rawMarks = Number(String(req.body?.marks ?? '2').replace(/[^\d.]/g, ''));
        const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? Math.min(100, rawMarks) : 2;
        let qHi = sanitizeText(req.body?.question_hi, 3000);
        let aHi = sanitizeText(req.body?.answer_hi, 6000);
        const expHi = sanitizeText(req.body?.explanation_hi, 1500);

        const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
        const photoFile = files.photo?.[0] || null;
        const pdfFile = files.pdf?.[0] || null;
        const incomingPhotoUrl = sanitizeText(req.body?.photo_url, 1500);
        const incomingPdfUrl = sanitizeText(req.body?.pdf_url, 1500);

        if (!isValidSubject(subjectId) || !Number.isInteger(year) || year < 2010 || year > 2030) {
          res.status(400).json({ error: 'Sahi Subject aur Year (2022-2026) chunein.' });
          return;
        }
        if (incomingPhotoUrl && !isSafeUrl(incomingPhotoUrl)) {
          res.status(400).json({ error: 'Valid HTTPS Photo URL chahiye.' });
          return;
        }
        if (incomingPdfUrl && !isSafeUrl(incomingPdfUrl)) {
          res.status(400).json({ error: 'Valid HTTPS PDF URL chahiye.' });
          return;
        }
        if ((!qHi || !aHi) && !photoFile && !pdfFile && !incomingPhotoUrl && !incomingPdfUrl) {
          res.status(400).json({ error: 'Prashn-Uttar likhein, ya Photo chunein, ya PDF chunein.' });
          return;
        }

        let photoUrl = incomingPhotoUrl || '';
        if (!photoUrl && photoFile) {
          const savedPhoto = saveUploadedFile(photoFile, 'image');
          photoUrl = savedPhoto.url;
        }

        const uploadedPre = req.body?.uploaded_filename
          ? resolveUploadedClass12File(req.body.uploaded_filename)
          : null;

        let pdfFilename = '';
        let pdfOriginalName = '';
        let pdfUrl = incomingPdfUrl || '';
        if (uploadedPre) {
          pdfFilename = uploadedPre.filename;
          pdfOriginalName = sanitizeText(req.body?.pdf_original_name, 200) || `PYQ_${year}.pdf`;
          pdfUrl = `/api/class12/files/${encodeURIComponent(uploadedPre.filename)}`;
        } else if (incomingPdfUrl) {
          pdfOriginalName = sanitizeText(req.body?.pdf_original_name, 200) || `PYQ_${year}.pdf`;
        } else if (pdfFile) {
          if (!pdfFile.buffer || pdfFile.buffer.length < 5 || pdfFile.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
            res.status(400).json({ error: 'Sirf asli .pdf file hi upload karein.' });
            return;
          }
          const savedPdf = saveUploadedFile(pdfFile, 'pdf');
          pdfFilename = savedPdf.filename;
          pdfOriginalName = savedPdf.originalName;
        }

        const hasPhoto = Boolean(photoUrl);
        if (!qHi) {
          qHi = hasPhoto
            ? `UP Board ${year} PYQ (Photo)`
            : `UP Board ${year} PYQ (PDF: ${pdfOriginalName || 'paper.pdf'})`;
        }
        if (!aHi) {
          aHi = hasPhoto
            ? 'Neeche di gayi photo me poora prashn / uttar dekhein.'
            : 'Neeche di gayi PDF kholkar poora prashn / uttar dekhein.';
        }

        let isPremium = 1;
        let validChapterId: number | null = null;
        if (chapterId !== null) {
          if (!Number.isInteger(chapterId) || chapterId <= 0) {
            res.status(400).json({ error: 'Invalid Chapter ID.' });
            return;
          }
          const ch = db
            .prepare('SELECT id, chapter_number, subject_id FROM c12_chapters WHERE id = ?')
            .get(chapterId) as { id: number; chapter_number: number; subject_id: string } | undefined;
          if (!ch || ch.subject_id !== subjectId) {
            res.status(400).json({ error: 'Chuna gaya Chapter is Subject ka nahi hai.' });
            return;
          }
          validChapterId = ch.id;
          if (ch.chapter_number === 1) isPremium = 0;
        }
        const info = db
          .prepare(
            `INSERT INTO c12_pyqs (
               subject_id, chapter_id, year, question_type, marks,
               question_hi, question_en, answer_hi, answer_en,
               explanation_hi, explanation_en, repeated_years_json, is_premium,
               photo_url, pdf_filename, pdf_original_name, pdf_url
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`
          )
          .run(
            subjectId,
            validChapterId,
            year,
            qType,
            marks,
            qHi,
            qHi,
            aHi,
            aHi,
            expHi,
            expHi,
            isPremium,
            photoUrl,
            pdfFilename,
            pdfOriginalName,
            pdfUrl
          );
        logClass12Activity(db, null, 'Admin', 'pyq_add', `Added Class 12 PYQ (${year}, ${subjectId})`);
        res.json({
          ok: true,
          id: Number(info.lastInsertRowid),
          photo_url: photoUrl || null,
          pdf_filename: pdfFilename || null,
          pdf_original_name: pdfOriginalName || null,
          pdf_url: pdfUrl || null,
        });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'PYQ save karne me samasya aayi.' });
      }
    }
  );

  app.put('/api/admin/class12/pyqs/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PYQ ID.' });
      return;
    }
    const existing = db.prepare('SELECT * FROM c12_pyqs WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'PYQ nahi mila.' });
      return;
    }
    const subjectId = sanitizeText(req.body?.subject_id || existing.subject_id, 40);
    const chapterIdRaw = req.body?.chapter_id !== undefined ? req.body.chapter_id : existing.chapter_id;
    const chapterId = chapterIdRaw ? Number(chapterIdRaw) : null;
    const year = Number(req.body?.year ?? existing.year);
    const qType = ['mcq', 'short', 'long'].includes(req.body?.question_type)
      ? req.body.question_type
      : existing.question_type || 'short';
    const rawMarks = Number(String(req.body?.marks ?? existing.marks ?? '2').replace(/[^\d.]/g, ''));
    const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? Math.min(100, rawMarks) : 2;
    const qHi = sanitizeText(req.body?.question_hi, 3000);
    const aHi = sanitizeText(req.body?.answer_hi, 6000);
    const expHi = req.body?.explanation_hi !== undefined ? sanitizeText(req.body.explanation_hi, 1500) : (existing.explanation_hi || '');

    if (!isValidSubject(subjectId) || !Number.isInteger(year) || year < 2010 || year > 2030 || !qHi || !aHi) {
      res.status(400).json({ error: 'Subject, Year (2022-2026), Prashn aur Uttar zaroori hain.' });
      return;
    }
    let isPremium = 1;
    let validChapterId: number | null = null;
    if (chapterId !== null) {
      if (!Number.isInteger(chapterId) || chapterId <= 0) {
        res.status(400).json({ error: 'Invalid Chapter ID.' });
        return;
      }
      const ch = db
        .prepare('SELECT id, chapter_number, subject_id FROM c12_chapters WHERE id = ?')
        .get(chapterId) as { id: number; chapter_number: number; subject_id: string } | undefined;
      if (!ch || ch.subject_id !== subjectId) {
        res.status(400).json({ error: 'Chuna gaya Chapter is Subject ka nahi hai.' });
        return;
      }
      validChapterId = ch.id;
      if (ch.chapter_number === 1) isPremium = 0;
    }
    db.prepare(
      `UPDATE c12_pyqs
       SET subject_id = ?, chapter_id = ?, year = ?, question_type = ?, marks = ?,
           question_hi = ?, question_en = ?, answer_hi = ?, answer_en = ?,
           explanation_hi = ?, explanation_en = ?, is_premium = ?
       WHERE id = ?`
    ).run(subjectId, validChapterId, year, qType, marks, qHi, qHi, aHi, aHi, expHi, expHi, isPremium, id);
    logClass12Activity(db, null, 'Admin', 'pyq_edit', `Edited Class 12 PYQ ID ${id} (${year}, ${subjectId})`);
    res.json({ ok: true, id });
  });

  app.delete('/api/admin/class12/pyqs/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid PYQ ID.' });
      return;
    }
    const existing = db
      .prepare('SELECT photo_url, pdf_filename, pdf_url FROM c12_pyqs WHERE id = ?')
      .get(id) as { photo_url?: string; pdf_filename?: string; pdf_url?: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'PYQ nahi mila.' });
      return;
    }
    if (existing.pdf_filename) removeUploadedFile(existing.pdf_filename);
    if (existing.pdf_url && existing.pdf_url.startsWith('/api/class12/files/')) {
      const pdfBase = decodeURIComponent(
        existing.pdf_url.replace('/api/class12/files/', '').split('?')[0]
      );
      if (pdfBase && pdfBase !== existing.pdf_filename) removeUploadedFile(pdfBase);
    }
    if (existing.photo_url && existing.photo_url.startsWith('/api/class12/files/')) {
      const base = decodeURIComponent(
        existing.photo_url.replace('/api/class12/files/', '').split('?')[0]
      );
      removeUploadedFile(base);
    }
    db.prepare('DELETE FROM c12_pyqs WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'pyq_delete', `Deleted Class 12 PYQ ID ${id}`);
    res.json({ ok: true, deletedId: id });
  });

  // --- Admin: Board Papers CRUD (Class 12) ---
  app.get('/api/admin/class12/papers', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM c12_papers ORDER BY year DESC, id DESC').all();
    res.json({ papers: rows });
  });

  app.post('/api/admin/class12/papers', requireAdmin, (req, res) => {
    const subjectId = sanitizeText(req.body?.subject_id, 40);
    const year = Number(req.body?.year);
    const paperCode = sanitizeText(req.body?.paper_code, 40) || '302';
    const setLabel = sanitizeText(req.body?.set_label, 40) || 'Set A';
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const totalMarks = Number(req.body?.total_marks ?? 70);
    const timeMinutes = Number(req.body?.time_minutes ?? 195);
    const summaryHi = sanitizeText(req.body?.summary_hi, 1000);
    if (!isValidSubject(subjectId) || !Number.isInteger(year) || !titleHi) {
      res.status(400).json({ error: 'Subject, Year aur Title zaroori hain.' });
      return;
    }
    try {
      const info = db
        .prepare(
          `INSERT INTO c12_papers (subject_id, year, paper_code, set_label, title_hi, title_en, total_marks, time_minutes, summary_hi, summary_en, is_premium)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
        )
        .run(subjectId, year, paperCode, setLabel, titleHi, titleHi, totalMarks, timeMinutes, summaryHi, summaryHi);
      logClass12Activity(db, null, 'Admin', 'paper_add', `Added Class 12 Paper: ${titleHi}`);
      res.json({ ok: true, id: Number(info.lastInsertRowid) });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Paper pehle se maujood ho sakta hai.' });
    }
  });

  app.delete('/api/admin/class12/papers/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid Paper ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_papers WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // --- Admin: Online Mock Tests CRUD (Class 12) ---
  app.get('/api/admin/class12/online-tests', requireAdmin, (_req, res) => {
    const tests = db.prepare('SELECT * FROM c12_online_tests ORDER BY id DESC').all();
    res.json({ tests });
  });

  app.post('/api/admin/class12/online-tests', requireAdmin, (req, res) => {
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const titleEn = sanitizeText(req.body?.title_en, 200) || titleHi;
    const subjectId = sanitizeText(req.body?.subject_id, 40) || 'all';
    const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    const questionCount = Math.max(5, Math.min(100, Number(req.body?.question_count ?? 20)));
    const durationMinutes = Math.max(5, Math.min(180, Number(req.body?.duration_minutes ?? 30)));
    const marksPerQ = Math.max(1, Math.min(10, Number(req.body?.marks_per_q ?? 1)));
    const isPremium = req.body?.is_premium === false || req.body?.is_premium === 0 ? 0 : 1;
    const isPublished = req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1;

    if (!titleHi) {
      res.status(400).json({ error: 'Test title zaroori hai.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO c12_online_tests (title_hi, title_en, subject_id, chapter_id, question_count, duration_minutes, marks_per_q, is_premium, is_published)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(titleHi, titleEn, subjectId === 'all' || isValidSubject(subjectId) ? subjectId : 'all', chapterId || null, questionCount, durationMinutes, marksPerQ, isPremium, isPublished);
    logClass12Activity(db, null, 'Admin', 'test_add', `Created Class 12 Mock Test: ${titleHi}`);
    res.json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  app.put('/api/admin/class12/online-tests/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid Test ID.' });
      return;
    }
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const subjectId = sanitizeText(req.body?.subject_id, 40) || 'all';
    const questionCount = Math.max(5, Math.min(100, Number(req.body?.question_count ?? 20)));
    const durationMinutes = Math.max(5, Math.min(180, Number(req.body?.duration_minutes ?? 30)));
    const isPremium = req.body?.is_premium === false || req.body?.is_premium === 0 ? 0 : 1;
    const isPublished = req.body?.is_published === false || req.body?.is_published === 0 ? 0 : 1;
    if (!titleHi) {
      res.status(400).json({ error: 'Test title zaroori hai.' });
      return;
    }
    db.prepare(
      `UPDATE c12_online_tests
       SET title_hi = ?, title_en = ?, subject_id = ?, question_count = ?, duration_minutes = ?, is_premium = ?, is_published = ?
       WHERE id = ?`
    ).run(titleHi, titleHi, subjectId === 'all' || isValidSubject(subjectId) ? subjectId : 'all', questionCount, durationMinutes, isPremium, isPublished, id);
    logClass12Activity(db, null, 'Admin', 'test_edit', `Updated Class 12 Mock Test: ${titleHi}`);
    res.json({ ok: true });
  });

  app.delete('/api/admin/class12/online-tests/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid Test ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_online_tests WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'test_delete', `Deleted Class 12 Mock Test ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: Announcements / Notices CRUD (Class 12) ---
  app.get('/api/admin/class12/announcements', requireAdmin, (_req, res) => {
    const announcements = db.prepare('SELECT * FROM c12_announcements ORDER BY id DESC').all();
    res.json({ announcements });
  });

  app.post('/api/admin/class12/announcements', requireAdmin, (req, res) => {
    const titleHi = sanitizeText(req.body?.title_hi, 200);
    const titleEn = sanitizeText(req.body?.title_en, 200) || titleHi;
    const messageHi = sanitizeText(req.body?.message_hi, 2000);
    const messageEn = sanitizeText(req.body?.message_en, 2000) || messageHi;
    if (!titleHi || !messageHi) {
      res.status(400).json({ error: 'Notice Title aur Message zaroori hai.' });
      return;
    }
    const info = db
      .prepare(
        `INSERT INTO c12_announcements (title_hi, title_en, message_hi, message_en, is_published)
         VALUES (?, ?, ?, ?, 1)`
      )
      .run(titleHi, titleEn, messageHi, messageEn);
    logClass12Activity(db, null, 'Admin', 'notice_add', `Published Class 12 notice: ${titleHi}`);
    res.json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  app.delete('/api/admin/class12/announcements/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid Notice ID.' });
      return;
    }
    db.prepare('DELETE FROM c12_announcements WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'notice_delete', `Deleted Class 12 notice ID ${id}`);
    res.json({ ok: true });
  });

  // --- Admin: AI Doubt Limits (Class 12) ---
  app.get('/api/admin/class12/ai-limits', requireAdmin, (_req, res) => {
    const limits = db.prepare('SELECT * FROM c12_ai_limits WHERE id = 1').get();
    res.json({ limits });
  });

  app.put('/api/admin/class12/ai-limits', requireAdmin, (req, res) => {
    const dailyFree = Math.max(0, Math.min(500, Number(req.body?.daily_free_limit ?? 5)));
    const dailyPrem = Math.max(1, Math.min(2000, Number(req.body?.daily_premium_limit ?? 100)));
    const enabled = req.body?.enabled === false || req.body?.enabled === 0 ? 0 : 1;
    db.prepare(
      `UPDATE c12_ai_limits
       SET daily_free_limit = ?, daily_premium_limit = ?, enabled = ?, updated_at = datetime('now')
       WHERE id = 1`
    ).run(dailyFree, dailyPrem, enabled);
    logClass12Activity(db, null, 'Admin', 'ai_limit_update', `Updated Class 12 AI limits: Free=${dailyFree}, Premium=${dailyPrem}`);
    res.json({ ok: true, limits: db.prepare('SELECT * FROM c12_ai_limits WHERE id = 1').get() });
  });

  // --- Admin: Performance Analytics & Activity Report (Class 12) ---
  app.get('/api/admin/class12/analytics', requireAdmin, (_req, res) => {
    const bySubject = db
      .prepare(
        `SELECT subject_id, COUNT(*) as attempt_count, ROUND(AVG(score_percent)) as avg_score,
                SUM(CASE WHEN score_percent >= 33 THEN 1 ELSE 0 END) as pass_count
         FROM c12_test_attempts
         GROUP BY subject_id
         ORDER BY attempt_count DESC`
      )
      .all();

    const recentAttempts = db
      .prepare(
        `SELECT a.*, u.name as student_name, u.phone as student_phone
         FROM c12_test_attempts a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT 30`
      )
      .all();

    const topChapters = db
      .prepare(
        `SELECT c.id, c.subject_id, c.chapter_number, c.title_hi, COUNT(p.user_id) as learners
         FROM c12_chapters c
         LEFT JOIN c12_progress p ON p.chapter_id = c.id AND (p.completed_notes = 1 OR p.completed_book = 1)
         GROUP BY c.id
         ORDER BY learners DESC, c.id ASC
         LIMIT 10`
      )
      .all();

    res.json({ bySubject, recentAttempts, topChapters });
  });

  app.get('/api/admin/class12/activity', requireAdmin, (_req, res) => {
    const logs = db.prepare('SELECT * FROM c12_activity_logs ORDER BY id DESC LIMIT 100').all();
    res.json({ logs });
  });

  // --- Admin: Class 12 Front Page Quick Add / Delete Box ---
  app.get('/api/admin/class12/quick-items', requireAdmin, (_req, res) => {
    const items = db.prepare('SELECT * FROM c12_quick_items ORDER BY id DESC LIMIT 100').all();
    res.json({ items });
  });

  app.post(
    '/api/admin/class12/quick-items',
    requireAdmin,
    c12Upload.fields([
      { name: 'image', maxCount: 1 },
      { name: 'pdf', maxCount: 1 },
    ]),
    (req, res) => {
      try {
        const title = sanitizeText(req.body?.title, 200);
        const description = sanitizeText(req.body?.description, 3000);
        const sectionLabel = sanitizeText(req.body?.section_label, 80) || 'नया अपडेट';
        const buttonLabel = sanitizeText(req.body?.button_label, 80);
        const targetUrl = sanitizeText(req.body?.target_url, 600);
        const isPremium =
          req.body?.is_premium === '0' ||
          req.body?.is_premium === 0 ||
          req.body?.is_premium === 'false' ||
          req.body?.is_premium === false
            ? 0
            : 1;

        if (!title) {
          res.status(400).json({ error: 'Kripya Title likhein.' });
          return;
        }
        if (targetUrl && !isSafeUrl(targetUrl)) {
          res.status(400).json({ error: 'Sirf valid https://, http:// ya / link hi allow hai.' });
          return;
        }

        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const imgFile = files?.image?.[0];
        const pdfFile = files?.pdf?.[0];

        let mediaType: 'none' | 'image' | 'pdf' = 'none';
        let imageUrl = '';
        let imageFilename = '';
        let pdfUrl = '';
        let pdfFilename = '';
        let pdfName = '';
        const incomingImgUrl = sanitizeText(req.body?.image_url, 1500);
        const incomingPdfUrl = sanitizeText(req.body?.pdf_url, 1500);

        if (incomingPdfUrl && isSafeUrl(incomingPdfUrl)) {
          mediaType = 'pdf';
          pdfUrl = incomingPdfUrl;
          pdfName = sanitizeText(req.body?.pdf_name || req.body?.pdf_original_name, 200) || 'document.pdf';
        } else if (pdfFile) {
          const savedPdf = saveUploadedFile(pdfFile, 'pdf');
          mediaType = 'pdf';
          pdfUrl = savedPdf.url;
          pdfFilename = savedPdf.filename;
          pdfName = savedPdf.originalName;
        } else if (incomingImgUrl && isSafeUrl(incomingImgUrl)) {
          mediaType = 'image';
          imageUrl = incomingImgUrl;
        } else if (imgFile) {
          const savedImg = saveUploadedFile(imgFile, 'image');
          mediaType = 'image';
          imageUrl = savedImg.url;
          imageFilename = savedImg.filename;
        }

        const info = db
          .prepare(
            `INSERT INTO c12_quick_items
             (section_label, title, description, button_label, target_url, media_type, image_url, image_filename, pdf_url, pdf_filename, pdf_name, is_premium)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            sectionLabel,
            title,
            description,
            buttonLabel,
            targetUrl,
            mediaType,
            imageUrl,
            imageFilename,
            pdfUrl,
            pdfFilename,
            pdfName,
            isPremium
          );
        const item = db.prepare('SELECT * FROM c12_quick_items WHERE id = ?').get(Number(info.lastInsertRowid));
        logClass12Activity(db, null, 'Admin', 'quick_card_add', `Added Class 12 Home card: ${title}`);
        res.json({ ok: true, item });
      } catch (err: any) {
        res.status(400).json({ error: err?.message || 'Quick item save nahi ho saka.' });
      }
    }
  );

  app.delete('/api/admin/class12/quick-items/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }
    const row = db
      .prepare('SELECT image_filename, pdf_filename FROM c12_quick_items WHERE id = ?')
      .get(id) as { image_filename: string; pdf_filename: string } | undefined;
    if (row) {
      removeUploadedFile(row.image_filename);
      removeUploadedFile(row.pdf_filename);
    }
    db.prepare('DELETE FROM c12_quick_items WHERE id = ?').run(id);
    logClass12Activity(db, null, 'Admin', 'quick_card_delete', `Deleted Class 12 Home card ID ${id}`);
    res.json({ ok: true });
  });
}
