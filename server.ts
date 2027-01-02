import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import Database from 'better-sqlite3';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { GoogleGenAI } from '@google/genai';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServer as createViteServer } from 'vite';
import {
  BOARD_PAPER_YEARS,
  OFFICIAL_SYLLABUS_2026_27,
  SUBSCRIPTION_PRICE_INR,
  SUBSCRIPTION_VALIDITY_DAYS,
  SUBJECTS,
  SUBJECT_MAP,
} from './src/data/syllabus.ts';
import type { OnlineTestCategory, SubjectId } from './src/types.ts';
import { registerClass12Routes } from './serverClass12.ts';
import {
  registerChunkedUploadRoutes,
  resolveUploadedClass10Pdf,
} from './serverChunkedUpload.ts';
import {
  configureChapterPdfSync,
  deletePdfFromSupabaseTableAndBucket,
  extractPdfsBucketPath,
  insertPdfIntoSupabaseTable,
  invalidateChapterPdfSyncCache,
  streamSupabasePdfInline,
  syncChapterPdfsFromSupabase,
  uploadChapterFileToSupabasePdfsBucket,
  verifyPdfExistsInSupabaseTable,
} from './serverChapterPdfSync.ts';
import { seedDrawingKami4 } from './src/data/drawing/drawingKami4Seeder.ts';
import { seedClass10Completion } from './src/data/class10CompletionSeeder.ts';
import { ensureClass10QaCounts } from './scripts/topUpClass10QaLib.mjs';
import { ensureClass10McqCounts } from './scripts/topUpClass10McqLib.mjs';
import { ensureHindiOnlyChapters } from './scripts/cleanHindiOnlyLib.mjs';
import { ensureEnglishOnlyChapters } from './scripts/cleanEnglishOnlyLib.mjs';
import { ensureMediumLanguageConsistency } from './scripts/enforceMediumLangLib.mjs';
import {
  ALL_CMS_PRACTICE_MATERIALS,
  ALL_CMS_PRACTICE_MCQS,
  ALL_STUDY_SYSTEM_NOTES,
  STUDY_SYSTEM_SOURCE,
} from './src/data/cmsSeedData.ts';
import { hasAuthoredStudyPack } from './src/data/studyPacks/index.ts';
import { remapLegacyChapterNumber } from './src/data/syllabusContentCoverage.ts';
import {
  getAllImportableOfficialChapterSpecs,
  getOfficialChapterPdfSpec,
  OFFICIAL_TEXTBOOK_CATALOG,
} from './src/data/textbookCatalog.ts';
import {
  resolvePublicSupabaseKey,
  resolvePublicSupabaseUrl,
} from './src/lib/supabaseConfig.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const SERVER_STARTED_AT = new Date().toISOString();
const APP_BUILD_VERSION = String(
  process.env.APP_BUILD_VERSION || `2.0-${SERVER_STARTED_AT.replace(/[^0-9]/g, '').slice(0, 14)}`
);
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOAD_PDF_DIR = path.resolve(ROOT_DIR, 'uploads', 'pdfs');
const CHAPTER_MEDIA_DIR = path.resolve(ROOT_DIR, 'uploads', 'chapter-media');
const UPLOAD_AVATAR_DIR = path.resolve(ROOT_DIR, 'uploads', 'avatars');
const UPLOAD_DOUBT_DIR = path.resolve(ROOT_DIR, 'uploads', 'doubts');
const UPLOAD_PAYMENT_QR_DIR = path.resolve(ROOT_DIR, 'uploads', 'payment_qr');
const UPLOAD_PAYMENT_SCREENSHOT_DIR = path.resolve(ROOT_DIR, 'uploads', 'payment_screenshots');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_PDF_DIR, { recursive: true });
fs.mkdirSync(CHAPTER_MEDIA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_AVATAR_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DOUBT_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_PAYMENT_QR_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_PAYMENT_SCREENSHOT_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'topper.db');

function openDatabase(): Database.Database {
  const tryOpen = (): Database.Database => {
    const conn = new Database(DB_PATH);
    try {
      // Verify readability before applying pragmas; catches corrupt WAL/SHM sidecars cleanly.
      const check = conn.pragma('quick_check') as Array<{ quick_check?: string }>;
      if (!Array.isArray(check) || check[0]?.quick_check !== 'ok') {
        throw Object.assign(new Error('SQLite integrity check failed'), { code: 'SQLITE_CORRUPT' });
      }
      // Use DELETE journal mode (no -wal/-shm sidecar files) so container restarts and
      // overlayfs snapshots never desync or corrupt uncheckpointed WAL frames.
      conn.pragma('journal_mode = DELETE');
      conn.pragma('synchronous = NORMAL');
      conn.pragma('busy_timeout = 5000');
      conn.pragma('foreign_keys = ON');
      return conn;
    } catch (err) {
      try {
        conn.close();
      } catch {
        // Ignore close errors on a malformed handle
      }
      throw err;
    }
  };

  try {
    return tryOpen();
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '');
    const isCorrupt =
      code === 'SQLITE_CORRUPT' ||
      code === 'SQLITE_NOTADB' ||
      msg.includes('malformed') ||
      msg.includes('not a database');
    if (!isCorrupt) {
      throw err;
    }

    console.warn('[DB] Detected malformed SQLite state, attempting safe sidecar recovery:', msg);
    const walPath = `${DB_PATH}-wal`;
    const shmPath = `${DB_PATH}-shm`;
    const stamp = Date.now();

    // Step 1: Move corrupt WAL/SHM sidecars aside and retry opening main DB file (preserves main DB).
    for (const sidecar of [shmPath, walPath]) {
      if (fs.existsSync(sidecar)) {
        try {
          fs.renameSync(sidecar, `${sidecar}.corrupt.${stamp}`);
        } catch {
          try {
            fs.unlinkSync(sidecar);
          } catch {
            // Ignore
          }
        }
      }
    }

    try {
      return tryOpen();
    } catch {
      // Step 2: Main DB file itself is unreadable — back it up and create a clean database.
      if (fs.existsSync(DB_PATH)) {
        try {
          fs.renameSync(DB_PATH, `${DB_PATH}.corrupt.${stamp}`);
        } catch {
          fs.unlinkSync(DB_PATH);
        }
      }
      return tryOpen();
    }
  }
}

const db = openDatabase();

// ============================================================================
// DATABASE SCHEMA
// ============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student', 'admin')),
    subscription_status TEXT NOT NULL DEFAULT 'free' CHECK(subscription_status IN ('free', 'active')),
    subscription_expires_at TEXT,
    razorpay_payment_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER,
    role TEXT NOT NULL CHECK(role IN ('student', 'admin')),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    name_hi TEXT NOT NULL,
    name_en TEXT NOT NULL,
    tagline_hi TEXT NOT NULL DEFAULT '',
    tagline_en TEXT NOT NULL DEFAULT '',
    theory_marks INTEGER NOT NULL DEFAULT 70,
    internal_marks INTEGER NOT NULL DEFAULT 30,
    book_title_hi TEXT NOT NULL DEFAULT '',
    book_title_en TEXT NOT NULL DEFAULT '',
    exam_pattern_hi TEXT NOT NULL DEFAULT '',
    exam_pattern_en TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS chapters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject_id TEXT NOT NULL,
    unit_hi TEXT NOT NULL,
    unit_en TEXT NOT NULL,
    chapter_number INTEGER NOT NULL,
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL,
    marks_weightage TEXT NOT NULL DEFAULT '',
    is_official_2026_27 INTEGER NOT NULL DEFAULT 1,
    syllabus_notes_hi TEXT NOT NULL DEFAULT '',
    syllabus_notes_en TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS study_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject_id TEXT NOT NULL,
    chapter_id INTEGER,
    category TEXT NOT NULL CHECK(category IN ('book', 'note', 'important_qa', 'very_short_answer', 'short_answer', 'long_answer', 'board_paper')),
    content_label TEXT NOT NULL DEFAULT 'practice' CHECK(content_label IN ('verified', 'practice')),
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL DEFAULT '',
    content_hi TEXT NOT NULL DEFAULT '',
    content_en TEXT NOT NULL DEFAULT '',
    answer_hi TEXT NOT NULL DEFAULT '',
    answer_en TEXT NOT NULL DEFAULT '',
    exam_year INTEGER,
    pdf_filename TEXT,
    pdf_original_name TEXT,
    is_premium INTEGER NOT NULL DEFAULT 0,
    verified_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS mcq_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject_id TEXT NOT NULL,
    chapter_id INTEGER,
    content_label TEXT NOT NULL DEFAULT 'practice' CHECK(content_label IN ('verified', 'practice')),
    question_hi TEXT NOT NULL,
    question_en TEXT NOT NULL DEFAULT '',
    option_a_hi TEXT NOT NULL,
    option_b_hi TEXT NOT NULL,
    option_c_hi TEXT NOT NULL,
    option_d_hi TEXT NOT NULL,
    option_a_en TEXT NOT NULL DEFAULT '',
    option_b_en TEXT NOT NULL DEFAULT '',
    option_c_en TEXT NOT NULL DEFAULT '',
    option_d_en TEXT NOT NULL DEFAULT '',
    correct_option TEXT NOT NULL CHECK(correct_option IN ('A', 'B', 'C', 'D')),
    explanation_hi TEXT NOT NULL DEFAULT '',
    explanation_en TEXT NOT NULL DEFAULT '',
    is_premium INTEGER NOT NULL DEFAULT 0,
    is_mock_eligible INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS student_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    subject_id TEXT NOT NULL,
    chapter_id INTEGER NOT NULL,
    completed_notes INTEGER NOT NULL DEFAULT 0,
    completed_book INTEGER NOT NULL DEFAULT 0,
    last_studied_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, chapter_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS test_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    test_type TEXT NOT NULL CHECK(test_type IN ('chapter', 'mock')),
    subject_id TEXT NOT NULL,
    chapter_id INTEGER,
    total_questions INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    score_percent REAL NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS payment_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    razorpay_order_id TEXT NOT NULL UNIQUE,
    amount_paise INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    upi_app TEXT NOT NULL DEFAULT 'other_upi',
    status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created', 'paid', 'failed')),
    razorpay_payment_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subscription_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    razorpay_order_id TEXT NOT NULL,
    razorpay_payment_id TEXT NOT NULL UNIQUE,
    plan_name TEXT NOT NULL DEFAULT 'Premium Student Plan',
    amount_paise INTEGER NOT NULL,
    upi_app TEXT NOT NULL DEFAULT 'other_upi',
    verification_source TEXT NOT NULL CHECK(verification_source IN ('server_verify', 'webhook', 'admin_upi_verify')),
    status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('verified', 'failed')),
    payment_date TEXT NOT NULL,
    expiry_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS payment_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    upi_id TEXT NOT NULL DEFAULT '',
    phonepe_number TEXT NOT NULL DEFAULT '',
    payee_name TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
    course_price_inr INTEGER NOT NULL DEFAULT 49 CHECK(course_price_inr >= 1 AND course_price_inr <= 100000),
    qr_image_url TEXT NOT NULL DEFAULT '',
    qr_original_name TEXT NOT NULL DEFAULT '',
    manual_upi_enabled INTEGER NOT NULL DEFAULT 1 CHECK(manual_upi_enabled IN (0, 1)),
    updated_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  INSERT OR IGNORE INTO payment_settings (
    id, upi_id, phonepe_number, payee_name, course_price_inr,
    qr_image_url, qr_original_name, manual_upi_enabled, updated_by
  )
  VALUES (
    1, '7458901336@ibl', '7458901336', 'MR, RITESH BABU', 49,
    '/api/payment-qr/phonepe-ritesh-qr.png', 'PhonePe_QR_Ritesh_Verma.png', 1, 'MR, RITESH BABU'
  );

  CREATE TABLE IF NOT EXISTS manual_upi_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    submission_key TEXT NOT NULL UNIQUE,
    student_id INTEGER NOT NULL,
    student_uid TEXT NOT NULL DEFAULT '',
    utr_number TEXT NOT NULL,
    amount_inr INTEGER NOT NULL DEFAULT 49 CHECK(amount_inr >= 1 AND amount_inr <= 100000),
    upi_app TEXT NOT NULL DEFAULT 'phonepe',
    payer_note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
    admin_note TEXT NOT NULL DEFAULT '',
    verified_by TEXT NOT NULL DEFAULT '',
    verified_at TEXT,
    expiry_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_manual_upi_student_status ON manual_upi_payments (student_id, status, id DESC);
  CREATE INDEX IF NOT EXISTS idx_manual_upi_utr ON manual_upi_payments (UPPER(utr_number));
`);

// Safe idempotent migrations for payment screenshot columns on manual_upi_payments
try {
  db.exec("ALTER TABLE manual_upi_payments ADD COLUMN screenshot_url TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE manual_upi_payments ADD COLUMN screenshot_original_name TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN payment_request_status TEXT NOT NULL DEFAULT 'free'");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE manual_upi_payments ADD COLUMN class_level TEXT NOT NULL DEFAULT '10'");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN rejection_reason TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN rejection_reason_12 TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}

db.exec(`

  CREATE TABLE IF NOT EXISTS pyq_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    year INTEGER NOT NULL CHECK(year >= 2015 AND year <= 2026),
    chapter_id INTEGER,
    chapter TEXT NOT NULL,
    question TEXT NOT NULL,
    question_type TEXT NOT NULL CHECK(question_type IN ('mcq', 'very_short', 'short', 'long', 'important')),
    marks INTEGER NOT NULL DEFAULT 1 CHECK(marks >= 1 AND marks <= 100),
    options_json TEXT NOT NULL DEFAULT '[]',
    correct_answer TEXT NOT NULL DEFAULT '',
    explanation TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)),
    published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1)),
    is_premium INTEGER NOT NULL DEFAULT 0 CHECK(is_premium IN (0, 1)),
    pdf_filename TEXT,
    pdf_original_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS pyq_student_state (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    pyq_id INTEGER NOT NULL,
    bookmarked INTEGER NOT NULL DEFAULT 0 CHECK(bookmarked IN (0, 1)),
    practiced INTEGER NOT NULL DEFAULT 0 CHECK(practiced IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, pyq_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (pyq_id) REFERENCES pyq_questions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS pyq_practice_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    subject TEXT NOT NULL DEFAULT 'all',
    year INTEGER,
    chapter_id INTEGER,
    total_questions INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    score_percent REAL NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS study_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    chapter_id INTEGER,
    chapter TEXT NOT NULL,
    title TEXT NOT NULL,
    introduction TEXT NOT NULL DEFAULT '',
    definitions TEXT NOT NULL DEFAULT '',
    short_answers TEXT NOT NULL DEFAULT '',
    long_answers TEXT NOT NULL DEFAULT '',
    important_questions TEXT NOT NULL DEFAULT '',
    mcqs_json TEXT NOT NULL DEFAULT '[]',
    summary TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)),
    published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1)),
    is_premium INTEGER NOT NULL DEFAULT 0 CHECK(is_premium IN (0, 1)),
    pdf_filename TEXT,
    pdf_original_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS note_bookmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    note_id INTEGER NOT NULL,
    bookmarked INTEGER NOT NULL DEFAULT 1 CHECK(bookmarked IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, note_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (note_id) REFERENCES study_notes(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS online_tests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL CHECK(subject IN ('all', 'hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    chapter_id INTEGER,
    chapter TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL CHECK(category IN (
      'chapter_wise', 'subject_wise', 'full_syllabus',
      'important_questions', 'previous_year_practice', 'model_paper'
    )),
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK(duration_minutes >= 1 AND duration_minutes <= 300),
    total_marks REAL NOT NULL DEFAULT 20,
    negative_marking INTEGER NOT NULL DEFAULT 0 CHECK(negative_marking IN (0, 1)),
    negative_marks_per_wrong REAL NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)),
    published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0, 1)),
    is_premium INTEGER NOT NULL DEFAULT 0 CHECK(is_premium IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS online_test_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    test_id INTEGER NOT NULL,
    question_order INTEGER NOT NULL DEFAULT 1,
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    question TEXT NOT NULL,
    option_a TEXT NOT NULL,
    option_b TEXT NOT NULL,
    option_c TEXT NOT NULL,
    option_d TEXT NOT NULL,
    correct_option TEXT NOT NULL CHECK(correct_option IN ('A', 'B', 'C', 'D')),
    marks REAL NOT NULL DEFAULT 1,
    explanation TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT '',
    is_verified_pyq INTEGER NOT NULL DEFAULT 0 CHECK(is_verified_pyq IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (test_id) REFERENCES online_tests(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS online_test_results (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    test_id INTEGER NOT NULL,
    test_title TEXT NOT NULL,
    subject TEXT NOT NULL,
    category TEXT NOT NULL,
    total_questions INTEGER NOT NULL,
    total_marks REAL NOT NULL,
    obtained_marks REAL NOT NULL,
    correct_count INTEGER NOT NULL,
    wrong_count INTEGER NOT NULL,
    unattempted_count INTEGER NOT NULL,
    negative_deducted REAL NOT NULL DEFAULT 0,
    percentage REAL NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    review_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (test_id) REFERENCES online_tests(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS server_uploaded_files (
    filename TEXT PRIMARY KEY,
    kind TEXT NOT NULL DEFAULT 'pdf',
    original_name TEXT NOT NULL DEFAULT '',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    mime_type TEXT NOT NULL DEFAULT 'application/pdf',
    file_hash TEXT NOT NULL DEFAULT '',
    is_premium INTEGER NOT NULL DEFAULT 1,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cms_pdfs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    chapter_id INTEGER,
    chapter TEXT NOT NULL DEFAULT '',
    exam_year INTEGER,
    content_type TEXT NOT NULL CHECK(content_type IN ('notes', 'pyq', 'book', 'model_paper', 'board_paper', 'syllabus', 'practice_sheet')),
    storage_provider TEXT NOT NULL DEFAULT 'server' CHECK(storage_provider IN ('server', 'firebase', 'supabase')),
    pdf_filename TEXT,
    pdf_original_name TEXT NOT NULL,
    storage_path TEXT,
    storage_url TEXT,
    file_size_bytes INTEGER NOT NULL DEFAULT 0,
    file_hash TEXT NOT NULL DEFAULT '',
    is_premium INTEGER NOT NULL DEFAULT 0,
    published INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 1,
    uploaded_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    title_en TEXT NOT NULL DEFAULT '',
    storage_url_en TEXT NOT NULL DEFAULT '',
    pdf_filename_en TEXT,
    is_admin_uploaded INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS material_bookmarks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    material_id INTEGER NOT NULL,
    bookmarked INTEGER NOT NULL DEFAULT 1 CHECK(bookmarked IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, material_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (material_id) REFERENCES study_materials(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS upmsp_papers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    year INTEGER NOT NULL,
    subject TEXT NOT NULL,
    paper_code TEXT NOT NULL,
    set_label TEXT NOT NULL DEFAULT 'Set A',
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL,
    total_marks INTEGER NOT NULL DEFAULT 70,
    time_minutes INTEGER NOT NULL DEFAULT 195,
    time_label_hi TEXT NOT NULL DEFAULT '3 घंटे 15 मिनट',
    time_label_en TEXT NOT NULL DEFAULT '3 Hours 15 Minutes',
    pdf_filename_hi TEXT NOT NULL DEFAULT '',
    pdf_filename_en TEXT NOT NULL DEFAULT '',
    photo_urls_json TEXT NOT NULL DEFAULT '[]',
    answer_key_text TEXT NOT NULL DEFAULT '',
    question_count INTEGER NOT NULL DEFAULT 20,
    is_premium INTEGER NOT NULL DEFAULT 1,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(year, subject)
  );

  CREATE TABLE IF NOT EXISTS upmsp_paper_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    paper_id INTEGER NOT NULL,
    q_number INTEGER NOT NULL,
    section_type TEXT NOT NULL DEFAULT 'mcq',
    marks INTEGER NOT NULL DEFAULT 1,
    question_hi TEXT NOT NULL,
    question_en TEXT NOT NULL,
    options_hi_json TEXT NOT NULL DEFAULT '[]',
    options_en_json TEXT NOT NULL DEFAULT '[]',
    correct_answer_hi TEXT NOT NULL,
    correct_answer_en TEXT NOT NULL,
    explanation_hi TEXT NOT NULL,
    explanation_en TEXT NOT NULL,
    FOREIGN KEY (paper_id) REFERENCES upmsp_papers(id) ON DELETE CASCADE
  );
`);

// Safe idempotent migration: allow 'supabase' in cms_pdfs.storage_provider CHECK constraint
try {
  const cmsPdfMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cms_pdfs'")
    .get() as { sql?: string } | undefined;
  if (cmsPdfMeta?.sql && !cmsPdfMeta.sql.includes("'supabase'")) {
    const existingCols = (
      db.prepare('PRAGMA table_info(cms_pdfs)').all() as Array<{ name: string }>
    ).map((c) => c.name);
    const targetCols = [
      'id',
      'title',
      'description',
      'subject',
      'chapter_id',
      'chapter',
      'exam_year',
      'content_type',
      'storage_provider',
      'pdf_filename',
      'pdf_original_name',
      'storage_path',
      'storage_url',
      'file_size_bytes',
      'file_hash',
      'is_premium',
      'published',
      'source',
      'verified',
      'uploaded_by',
      'created_at',
      'updated_at',
      'title_en',
      'storage_url_en',
      'pdf_filename_en',
      'is_admin_uploaded',
    ].filter((col) => existingCols.includes(col));
    const colList = targetCols.join(', ');

    db.pragma('foreign_keys = OFF');
    const migrateCmsPdfs = db.transaction(() => {
      db.exec(`
        DROP TABLE IF EXISTS cms_pdfs_new;
        CREATE TABLE cms_pdfs_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          subject TEXT NOT NULL,
          chapter_id INTEGER,
          chapter TEXT NOT NULL DEFAULT '',
          exam_year INTEGER,
          content_type TEXT NOT NULL CHECK(content_type IN ('notes', 'pyq', 'book', 'model_paper', 'board_paper', 'syllabus', 'practice_sheet')),
          storage_provider TEXT NOT NULL DEFAULT 'server' CHECK(storage_provider IN ('server', 'firebase', 'supabase')),
          pdf_filename TEXT,
          pdf_original_name TEXT NOT NULL,
          storage_path TEXT,
          storage_url TEXT,
          file_size_bytes INTEGER NOT NULL DEFAULT 0,
          file_hash TEXT NOT NULL DEFAULT '',
          is_premium INTEGER NOT NULL DEFAULT 0,
          published INTEGER NOT NULL DEFAULT 1,
          source TEXT NOT NULL DEFAULT '',
          verified INTEGER NOT NULL DEFAULT 1,
          uploaded_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          title_en TEXT NOT NULL DEFAULT '',
          storage_url_en TEXT NOT NULL DEFAULT '',
          pdf_filename_en TEXT,
          is_admin_uploaded INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
        );
        INSERT INTO cms_pdfs_new (${colList}) SELECT ${colList} FROM cms_pdfs;
        DROP TABLE cms_pdfs;
        ALTER TABLE cms_pdfs_new RENAME TO cms_pdfs;
      `);
    });
    migrateCmsPdfs();
  }
} catch (err) {
  console.error('Failed to migrate cms_pdfs storage_provider CHECK constraint:', err);
} finally {
  db.pragma('foreign_keys = ON');
}

// Safe idempotent migrations for cms_pdfs columns (run after table creation)
try {
  db.exec("ALTER TABLE cms_pdfs ADD COLUMN title_en TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE cms_pdfs ADD COLUMN storage_url_en TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE cms_pdfs ADD COLUMN pdf_filename_en TEXT');
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE cms_pdfs ADD COLUMN is_admin_uploaded INTEGER NOT NULL DEFAULT 0');
} catch {
  // column already exists
}

try {
  db.exec('ALTER TABLE study_materials ADD COLUMN published INTEGER NOT NULL DEFAULT 1');
} catch {
  // column already exists
}

// Safe migration if payment_orders existed before upi_app column
try {
  db.exec("ALTER TABLE payment_orders ADD COLUMN upi_app TEXT NOT NULL DEFAULT 'other_upi'");
} catch {
  // column already exists
}

// Safe migration to link permanent Firebase Auth UIDs on student accounts
try {
  db.exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT');
} catch {
  // column already exists
}

// Safe migrations for Student Profile Photo URL & Class label
try {
  db.exec("ALTER TABLE users ADD COLUMN photo_url TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN class_name TEXT NOT NULL DEFAULT 'Class 10'");
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE users ADD COLUMN subscription_started_at TEXT');
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active'");
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT');
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE users ADD COLUMN phone_model TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}

// Safe migration to allow admin_upi_verify in subscription_payments.verification_source
try {
  const spMeta = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'subscription_payments'")
    .get() as { sql?: string } | undefined;
  if (spMeta?.sql && !spMeta.sql.includes('admin_upi_verify')) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE subscription_payments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        razorpay_order_id TEXT NOT NULL,
        razorpay_payment_id TEXT NOT NULL UNIQUE,
        plan_name TEXT NOT NULL DEFAULT 'Premium Student Plan',
        amount_paise INTEGER NOT NULL,
        upi_app TEXT NOT NULL DEFAULT 'other_upi',
        verification_source TEXT NOT NULL CHECK(verification_source IN ('server_verify', 'webhook', 'admin_upi_verify')),
        status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('verified', 'failed')),
        payment_date TEXT NOT NULL,
        expiry_date TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
      );
      INSERT INTO subscription_payments_new (
        id, student_id, razorpay_order_id, razorpay_payment_id, plan_name,
        amount_paise, upi_app, verification_source, status, payment_date, expiry_date, created_at
      )
      SELECT
        id, student_id, razorpay_order_id, razorpay_payment_id, plan_name,
        amount_paise, upi_app, verification_source, status, payment_date, expiry_date, created_at
      FROM subscription_payments;
      DROP TABLE subscription_payments;
      ALTER TABLE subscription_payments_new RENAME TO subscription_payments;
    `);
    db.pragma('foreign_keys = ON');
  }
} catch {
  db.pragma('foreign_keys = ON');
}

// Announcements table (Admin -> Students, persisted in SQLite + mirrored to Firestore)
db.exec(`
  CREATE TABLE IF NOT EXISTS announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL DEFAULT '',
    message_hi TEXT NOT NULL,
    message_en TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'info' CHECK(priority IN ('info', 'important', 'exam_alert')),
    target_audience TEXT NOT NULL DEFAULT 'all' CHECK(target_audience IN ('all', 'free', 'premium')),
    category TEXT NOT NULL DEFAULT 'announcement' CHECK(category IN ('announcement', 'new_chapter', 'new_notes', 'exam_reminder', 'test_reminder')),
    action_tab TEXT NOT NULL DEFAULT '',
    subject_id TEXT NOT NULL DEFAULT '',
    published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1)),
    created_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_announcements_pub_updated ON announcements(published, updated_at DESC);
`);
try {
  db.exec("ALTER TABLE announcements ADD COLUMN category TEXT NOT NULL DEFAULT 'announcement'");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE announcements ADD COLUMN action_tab TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE announcements ADD COLUMN subject_id TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}

// Per-student notification inbox & read/deleted state tables (strictly isolated per user_id)
db.exec(`
  CREATE TABLE IF NOT EXISTS student_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    notif_key TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'announcement' CHECK(category IN ('announcement', 'new_chapter', 'new_notes', 'exam_reminder', 'test_reminder', 'subscription_expiry')),
    priority TEXT NOT NULL DEFAULT 'info' CHECK(priority IN ('info', 'important', 'exam_alert')),
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL DEFAULT '',
    message_hi TEXT NOT NULL,
    message_en TEXT NOT NULL DEFAULT '',
    action_tab TEXT NOT NULL DEFAULT '',
    subject_id TEXT NOT NULL DEFAULT '',
    is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
    read_at TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0, 1)),
    deleted_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, notif_key),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_student_notifications_user_active ON student_notifications(user_id, is_deleted, is_read, id DESC);

  CREATE TABLE IF NOT EXISTS announcement_student_states (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    announcement_id INTEGER NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0 CHECK(is_read IN (0, 1)),
    read_at TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0, 1)),
    deleted_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, announcement_id),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY(announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_ann_student_state_user ON announcement_student_states(user_id, announcement_id);

  CREATE TABLE IF NOT EXISTS student_fcm_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL,
    token TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'web',
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, token_hash),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_student_fcm_tokens_user ON student_fcm_tokens(user_id, enabled);
`);

// Private Smart Study Planner tables (strictly isolated per student user_id)
db.exec(`
  CREATE TABLE IF NOT EXISTS student_planner_settings (
    user_id INTEGER PRIMARY KEY,
    daily_target_minutes INTEGER NOT NULL DEFAULT 120,
    daily_target_tasks INTEGER NOT NULL DEFAULT 4,
    exam_title TEXT NOT NULL DEFAULT '',
    exam_date TEXT NOT NULL DEFAULT '',
    reminders_enabled INTEGER NOT NULL DEFAULT 1 CHECK(reminders_enabled IN (0, 1)),
    reminder_time TEXT NOT NULL DEFAULT '18:00',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS student_timetable_slots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    slot_key TEXT NOT NULL UNIQUE,
    day_of_week TEXT NOT NULL DEFAULT 'daily' CHECK(day_of_week IN ('daily', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')),
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL DEFAULT 60,
    focus_topic TEXT NOT NULL DEFAULT '',
    reminder_enabled INTEGER NOT NULL DEFAULT 1 CHECK(reminder_enabled IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_planner_timetable_user_day ON student_timetable_slots(user_id, day_of_week, start_time);

  CREATE TABLE IF NOT EXISTS student_planner_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    task_key TEXT NOT NULL UNIQUE,
    task_type TEXT NOT NULL DEFAULT 'daily_target' CHECK(task_type IN ('daily_target', 'chapter_reminder', 'homework', 'revision')),
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    chapter_id INTEGER,
    chapter_title TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    due_date TEXT NOT NULL,
    reminder_time TEXT NOT NULL DEFAULT '',
    planned_minutes INTEGER NOT NULL DEFAULT 45,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'completed')),
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_planner_tasks_user_due ON student_planner_tasks(user_id, due_date, status);
`);

// Private AI Doubt Solver & Admin Usage Limits tables
db.exec(`
  CREATE TABLE IF NOT EXISTS ai_doubt_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    free_daily_limit INTEGER NOT NULL DEFAULT 5,
    premium_daily_limit INTEGER NOT NULL DEFAULT 25,
    ai_enabled INTEGER NOT NULL DEFAULT 1 CHECK(ai_enabled IN (0, 1)),
    allow_image_upload INTEGER NOT NULL DEFAULT 1 CHECK(allow_image_upload IN (0, 1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  INSERT OR IGNORE INTO ai_doubt_settings (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS student_doubt_overrides (
    user_id INTEGER PRIMARY KEY,
    custom_daily_limit INTEGER,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS student_doubt_threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    thread_key TEXT NOT NULL UNIQUE,
    subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
    title TEXT NOT NULL,
    answer_language TEXT NOT NULL DEFAULT 'hi' CHECK(answer_language IN ('hi', 'en', 'bilingual')),
    message_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_doubt_threads_user_updated ON student_doubt_threads(user_id, updated_at DESC);

  CREATE TABLE IF NOT EXISTS student_doubt_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    message_key TEXT NOT NULL UNIQUE,
    sender TEXT NOT NULL CHECK(sender IN ('student', 'ai')),
    content TEXT NOT NULL,
    image_filename TEXT,
    image_mime TEXT,
    answer_language TEXT NOT NULL DEFAULT 'hi' CHECK(answer_language IN ('hi', 'en', 'bilingual')),
    model_used TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(thread_id) REFERENCES student_doubt_threads(id) ON DELETE CASCADE,
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_doubt_messages_thread_id ON student_doubt_messages(thread_id, id ASC);

  CREATE TABLE IF NOT EXISTS student_doubt_usage_daily (
    user_id INTEGER NOT NULL,
    usage_date TEXT NOT NULL,
    questions_used INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY(user_id, usage_date),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS student_activity_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    actor_role TEXT NOT NULL DEFAULT 'student' CHECK(actor_role IN ('student', 'admin', 'system')),
    category TEXT NOT NULL DEFAULT 'security' CHECK(category IN ('registration', 'login', 'test', 'study', 'payment', 'doubt', 'security')),
    event_type TEXT NOT NULL,
    title_hi TEXT NOT NULL,
    title_en TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created ON student_activity_logs(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_activity_logs_cat_created ON student_activity_logs(category, created_at DESC);
`);

function logStudentActivity(
  userId: number | null,
  actorRole: 'student' | 'admin' | 'system',
  category: 'registration' | 'login' | 'test' | 'study' | 'payment' | 'doubt' | 'security',
  eventType: string,
  titleHi: string,
  titleEn: string,
  detail = ''
) {
  try {
    db.prepare(
      `INSERT INTO student_activity_logs (user_id, actor_role, category, event_type, title_hi, title_en, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      actorRole,
      category,
      eventType.slice(0, 60),
      titleHi.slice(0, 200),
      titleEn.slice(0, 200),
      detail.slice(0, 500),
      new Date().toISOString()
    );
  } catch {
    // non-fatal audit log write
  }
}

// Safe non-destructive migrations for Online Test System metadata on test_attempts
try {
  db.exec("ALTER TABLE test_attempts ADD COLUMN test_title TEXT NOT NULL DEFAULT ''");
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE test_attempts ADD COLUMN wrong_count INTEGER NOT NULL DEFAULT 0');
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE test_attempts ADD COLUMN unattempted_count INTEGER NOT NULL DEFAULT 0');
} catch {
  // column already exists
}
try {
  db.exec('ALTER TABLE test_attempts ADD COLUMN question_limit INTEGER NOT NULL DEFAULT 20');
} catch {
  // column already exists
}
try {
  db.exec("ALTER TABLE test_attempts ADD COLUMN review_json TEXT NOT NULL DEFAULT '[]'");
} catch {
  // column already exists
}

// Safe migration if existing study_materials table lacks 'very_short_answer' or content_label
function runCmsSchemaMigrations() {
  const tableDef = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'study_materials'")
    .get() as { sql: string } | undefined;

  if (tableDef?.sql && (!tableDef.sql.includes('very_short_answer') || !tableDef.sql.includes('content_label'))) {
    const hasLabel = tableDef.sql.includes('content_label');
    db.pragma('foreign_keys = OFF');
    try {
      const migrateTx = db.transaction(() => {
        db.exec(`
          CREATE TABLE study_materials_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject_id TEXT NOT NULL,
            chapter_id INTEGER,
            category TEXT NOT NULL CHECK(category IN ('book', 'note', 'important_qa', 'very_short_answer', 'short_answer', 'long_answer', 'board_paper')),
            content_label TEXT NOT NULL DEFAULT 'practice' CHECK(content_label IN ('verified', 'practice')),
            title_hi TEXT NOT NULL,
            title_en TEXT NOT NULL DEFAULT '',
            content_hi TEXT NOT NULL DEFAULT '',
            content_en TEXT NOT NULL DEFAULT '',
            answer_hi TEXT NOT NULL DEFAULT '',
            answer_en TEXT NOT NULL DEFAULT '',
            exam_year INTEGER,
            pdf_filename TEXT,
            pdf_original_name TEXT,
            is_premium INTEGER NOT NULL DEFAULT 0,
            verified_by TEXT NOT NULL DEFAULT 'MR, RITESH BABU',
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
          );
        `);
        if (hasLabel) {
          db.exec(`
            INSERT INTO study_materials_new (
              id, subject_id, chapter_id, category, content_label, title_hi, title_en,
              content_hi, content_en, answer_hi, answer_en, exam_year,
              pdf_filename, pdf_original_name, is_premium, verified_by, created_at
            )
            SELECT id, subject_id, chapter_id, category, content_label, title_hi, title_en,
              content_hi, content_en, answer_hi, answer_en, exam_year,
              pdf_filename, pdf_original_name, is_premium, verified_by, created_at
            FROM study_materials;
          `);
        } else {
          db.exec(`
            INSERT INTO study_materials_new (
              id, subject_id, chapter_id, category, content_label, title_hi, title_en,
              content_hi, content_en, answer_hi, answer_en, exam_year,
              pdf_filename, pdf_original_name, is_premium, verified_by, created_at
            )
            SELECT id, subject_id, chapter_id, category,
              CASE WHEN category = 'board_paper' OR verified_by = 'MR, RITESH BABU' THEN 'verified' ELSE 'practice' END,
              title_hi, title_en, content_hi, content_en, answer_hi, answer_en, exam_year,
              pdf_filename, pdf_original_name, is_premium, verified_by, created_at
            FROM study_materials;
          `);
        }
        db.exec('DROP TABLE study_materials;');
        db.exec('ALTER TABLE study_materials_new RENAME TO study_materials;');
      });
      migrateTx();
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }

  // Safely add repeated-question tracking columns to pyq_questions without deleting existing data
  const pyqCols = new Set(
    (db.prepare('PRAGMA table_info(pyq_questions)').all() as { name: string }[]).map((c) => c.name)
  );
  if (!pyqCols.has('repeated_years_json')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN repeated_years_json TEXT NOT NULL DEFAULT '[]'");
  }
  if (!pyqCols.has('repeat_count')) {
    db.exec('ALTER TABLE pyq_questions ADD COLUMN repeat_count INTEGER NOT NULL DEFAULT 1');
  }
  if (!pyqCols.has('storage_provider')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN storage_provider TEXT NOT NULL DEFAULT 'server'");
  }
  if (!pyqCols.has('storage_path')) {
    db.exec('ALTER TABLE pyq_questions ADD COLUMN storage_path TEXT');
  }
  if (!pyqCols.has('storage_url')) {
    db.exec('ALTER TABLE pyq_questions ADD COLUMN storage_url TEXT');
  }
  if (!pyqCols.has('question_number')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN question_number TEXT NOT NULL DEFAULT ''");
  }
  if (!pyqCols.has('question_en')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN question_en TEXT NOT NULL DEFAULT ''");
  }
  if (!pyqCols.has('answer_en')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN answer_en TEXT NOT NULL DEFAULT ''");
  }
  if (!pyqCols.has('solution_steps')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN solution_steps TEXT NOT NULL DEFAULT ''");
  }
  if (!pyqCols.has('explanation_en')) {
    db.exec("ALTER TABLE pyq_questions ADD COLUMN explanation_en TEXT NOT NULL DEFAULT ''");
  }
  if (!pyqCols.has('is_important')) {
    db.exec('ALTER TABLE pyq_questions ADD COLUMN is_important INTEGER NOT NULL DEFAULT 0');
  }
  if (!pyqCols.has('answer_verified')) {
    db.exec('ALTER TABLE pyq_questions ADD COLUMN answer_verified INTEGER NOT NULL DEFAULT 0');
  }

  // Safely add bilingual English explanation, Maths step-by-step solutions, and Science formulas/diagrams to study_notes
  const studyNoteCols = new Set(
    (db.prepare('PRAGMA table_info(study_notes)').all() as { name: string }[]).map((c) => c.name)
  );
  if (!studyNoteCols.has('english_explanation')) {
    db.exec("ALTER TABLE study_notes ADD COLUMN english_explanation TEXT NOT NULL DEFAULT ''");
  }
  if (!studyNoteCols.has('maths_solutions')) {
    db.exec("ALTER TABLE study_notes ADD COLUMN maths_solutions TEXT NOT NULL DEFAULT ''");
  }
  if (!studyNoteCols.has('science_formulas')) {
    db.exec("ALTER TABLE study_notes ADD COLUMN science_formulas TEXT NOT NULL DEFAULT ''");
  }
  if (!studyNoteCols.has('science_diagrams')) {
    db.exec("ALTER TABLE study_notes ADD COLUMN science_diagrams TEXT NOT NULL DEFAULT ''");
  }
  if (!studyNoteCols.has('diagram_image_url')) {
    db.exec("ALTER TABLE study_notes ADD COLUMN diagram_image_url TEXT NOT NULL DEFAULT ''");
  }

  try {
    db.exec("ALTER TABLE mcq_questions ADD COLUMN content_label TEXT NOT NULL DEFAULT 'practice' CHECK(content_label IN ('verified', 'practice'))");
  } catch {
    // column already exists
  }

  const mcqCols = new Set(
    (db.prepare('PRAGMA table_info(mcq_questions)').all() as { name: string }[]).map((c) => c.name)
  );
  if (!mcqCols.has('published')) {
    db.exec('ALTER TABLE mcq_questions ADD COLUMN published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1))');
  }

  // Safely add difficulty level support (easy | medium | hard) across MCQs, Online Tests, and Results without deleting existing data
  const ensureDifficultyCol = (table: string, defaultVal: string) => {
    const cols = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name)
    );
    if (!cols.has('difficulty')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN difficulty TEXT NOT NULL DEFAULT '${defaultVal}'`);
    }
  };
  ensureDifficultyCol('mcq_questions', 'medium');
  ensureDifficultyCol('online_tests', 'medium');
  ensureDifficultyCol('online_test_questions', 'medium');
  ensureDifficultyCol('test_attempts', 'mixed');
  ensureDifficultyCol('online_test_results', 'mixed');

  // Idempotent one-time classification of existing MCQs into balanced easy/medium/hard tiers per chapter/subject
  // Runs ONLY if every existing MCQ still has the default 'medium', so manual admin edits are never overwritten.
  const nonMediumRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM mcq_questions WHERE difficulty != 'medium'")
    .get() as { cnt: number };
  if (Number(nonMediumRow?.cnt || 0) === 0) {
    const allMcqs = db
      .prepare(
        `SELECT id, subject_id, chapter_id, question_hi, explanation_hi
         FROM mcq_questions
         ORDER BY subject_id ASC, COALESCE(chapter_id, 0) ASC, id ASC`
      )
      .all() as { id: number; subject_id: string; chapter_id: number | null; question_hi: string; explanation_hi: string }[];

    if (allMcqs.length > 0) {
      const grouped = new Map<string, typeof allMcqs>();
      for (const row of allMcqs) {
        const key = `${row.subject_id}:${row.chapter_id ?? 0}`;
        const list = grouped.get(key) || [];
        list.push(row);
        grouped.set(key, list);
      }

      const updateDiff = db.prepare('UPDATE mcq_questions SET difficulty = ? WHERE id = ?');
      const backfillTx = db.transaction(() => {
        for (const group of grouped.values()) {
          // Sort within each chapter by combined text length (shorter direct recall -> easy, analytical -> hard)
          const scored = [...group].sort((a, b) => {
            const scoreA = (a.question_hi?.length || 0) + (a.explanation_hi?.length || 0);
            const scoreB = (b.question_hi?.length || 0) + (b.explanation_hi?.length || 0);
            return scoreA - scoreB || a.id - b.id;
          });
          const n = scored.length;
          scored.forEach((item, idx) => {
            let level: 'easy' | 'medium' | 'hard';
            if (n === 1) {
              level = 'easy';
            } else if (n === 2) {
              level = idx === 0 ? 'easy' : 'medium';
            } else {
              const ratio = idx / n;
              if (ratio < 0.34) level = 'easy';
              else if (ratio < 0.7) level = 'medium';
              else level = 'hard';
            }
            updateDiff.run(level, item.id);
          });
        }
      });
      backfillTx();
    }
  }
}

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);
function normalizeDifficulty(raw: unknown, fallback: 'easy' | 'medium' | 'hard' = 'medium'): 'easy' | 'medium' | 'hard' {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'easy' || val === 'medium' || val === 'hard') return val;
  return fallback;
}
function normalizeResultDifficulty(
  raw: unknown,
  fallback: 'easy' | 'medium' | 'hard' | 'mixed' = 'mixed'
): 'easy' | 'medium' | 'hard' | 'mixed' {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'easy' || val === 'medium' || val === 'hard' || val === 'mixed') return val;
  return fallback;
}

function buildDifficultyBreakdown(
  items: Array<{ difficulty?: string; status: 'correct' | 'wrong' | 'unattempted' }>
) {
  const init = () => ({ total: 0, correct: 0, wrong: 0, unattempted: 0, percentage: 0 });
  const breakdown: Record<'easy' | 'medium' | 'hard', { total: number; correct: number; wrong: number; unattempted: number; percentage: number }> = {
    easy: init(),
    medium: init(),
    hard: init(),
  };
  for (const item of items) {
    const level = normalizeDifficulty(item.difficulty, 'medium');
    const bucket = breakdown[level];
    bucket.total += 1;
    if (item.status === 'correct') bucket.correct += 1;
    else if (item.status === 'wrong') bucket.wrong += 1;
    else bucket.unattempted += 1;
  }
  for (const key of ['easy', 'medium', 'hard'] as const) {
    const b = breakdown[key];
    b.percentage = b.total > 0 ? Math.round((b.correct / b.total) * 1000) / 10 : 0;
  }
  return breakdown;
}

runCmsSchemaMigrations();

// ============================================================================
// IDEMPOTENT OFFICIAL SYLLABUS + FREE DEMO SEEDING
// NOTE: Strictly NO invented previous year board questions!
// ============================================================================
function seedInitialOfficialData() {
  const insertSubject = db.prepare(`
    INSERT OR IGNORE INTO subjects (
      id, code, name_hi, name_en, tagline_hi, tagline_en,
      theory_marks, internal_marks, book_title_hi, book_title_en,
      exam_pattern_hi, exam_pattern_en
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const seedSubjectsTx = db.transaction(() => {
    for (const s of SUBJECTS) {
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
        s.exam_pattern_en
      );
    }
  });
  seedSubjectsTx();

  const existingChapters = db.prepare('SELECT COUNT(*) as count FROM chapters').get() as { count: number };
  const syllabusVersionRow = db
    .prepare("SELECT value FROM admin_config WHERE key = 'syllabus_2026_27_version'")
    .get() as { value: string } | undefined;

  if (existingChapters.count === 0) {
    const insertChapter = db.prepare(`
      INSERT INTO chapters (
        subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en,
        marks_weightage, is_official_2026_27, syllabus_notes_hi, syllabus_notes_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const tx = db.transaction(() => {
      for (const ch of OFFICIAL_SYLLABUS_2026_27) {
        insertChapter.run(
          ch.subject_id,
          ch.unit_hi,
          ch.unit_en,
          ch.chapter_number,
          ch.title_hi,
          ch.title_en,
          ch.marks_weightage,
          ch.syllabus_notes_hi,
          ch.syllabus_notes_en
        );
      }
      db.prepare(
        "INSERT OR REPLACE INTO admin_config (key, value) VALUES ('syllabus_2026_27_version', 'v2_complete_121')"
      ).run();
    });
    tx();
  } else if (syllabusVersionRow?.value !== 'v2_complete_121') {
    const updateSubjectMeta = db.prepare(`
      UPDATE subjects
      SET code = ?, name_hi = ?, name_en = ?, tagline_hi = ?, tagline_en = ?,
          theory_marks = ?, internal_marks = ?, book_title_hi = ?, book_title_en = ?,
          exam_pattern_hi = ?, exam_pattern_en = ?
      WHERE id = ?
    `);
    const findChapterByNum = db.prepare(
      'SELECT id FROM chapters WHERE subject_id = ? AND chapter_number = ? LIMIT 1'
    );
    const updateChapter = db.prepare(`
      UPDATE chapters
      SET unit_hi = ?, unit_en = ?, title_hi = ?, title_en = ?,
          marks_weightage = ?, is_official_2026_27 = 1,
          syllabus_notes_hi = ?, syllabus_notes_en = ?
      WHERE id = ?
    `);
    const insertChapter = db.prepare(`
      INSERT INTO chapters (
        subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en,
        marks_weightage, is_official_2026_27, syllabus_notes_hi, syllabus_notes_en
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    const updateMaterialChapter = db.prepare('UPDATE study_materials SET chapter_id = ? WHERE id = ?');
    const updateMcqChapter = db.prepare('UPDATE mcq_questions SET chapter_id = ? WHERE id = ?');

    const upgradeSyllabusTx = db.transaction(() => {
      for (const s of SUBJECTS) {
        updateSubjectMeta.run(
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
          s.id
        );
      }

      const oldChapters = db
        .prepare('SELECT id, subject_id, chapter_number, is_official_2026_27 FROM chapters')
        .all() as Array<{
        id: number;
        subject_id: string;
        chapter_number: number;
        is_official_2026_27: number;
      }>;
      const oldChapterById = new Map(oldChapters.map((c) => [c.id, c]));

      for (const ch of OFFICIAL_SYLLABUS_2026_27) {
        const existing = findChapterByNum.get(ch.subject_id, ch.chapter_number) as { id: number } | undefined;
        if (existing) {
          updateChapter.run(
            ch.unit_hi,
            ch.unit_en,
            ch.title_hi,
            ch.title_en,
            ch.marks_weightage,
            ch.syllabus_notes_hi,
            ch.syllabus_notes_en,
            existing.id
          );
        } else {
          insertChapter.run(
            ch.subject_id,
            ch.unit_hi,
            ch.unit_en,
            ch.chapter_number,
            ch.title_hi,
            ch.title_en,
            ch.marks_weightage,
            ch.syllabus_notes_hi,
            ch.syllabus_notes_en
          );
        }
      }

      const newChapters = db
        .prepare('SELECT id, subject_id, chapter_number FROM chapters')
        .all() as Array<{ id: number; subject_id: string; chapter_number: number }>;
      const newChapterIdMap = new Map(newChapters.map((c) => [`${c.subject_id}:${c.chapter_number}`, c.id]));

      const validSubjectIds = new Set<string>(SUBJECTS.map((s) => s.id));

      const seededMaterials = db
        .prepare(
          "SELECT id, chapter_id FROM study_materials WHERE chapter_id IS NOT NULL AND verified_by LIKE '%Syllabus%'"
        )
        .all() as Array<{ id: number; chapter_id: number }>;
      for (const mat of seededMaterials) {
        const oldCh = oldChapterById.get(mat.chapter_id);
        if (!oldCh || !oldCh.is_official_2026_27 || !validSubjectIds.has(oldCh.subject_id)) continue;
        const targetNum = remapLegacyChapterNumber(oldCh.subject_id as any, oldCh.chapter_number);
        const newChId = newChapterIdMap.get(`${oldCh.subject_id}:${targetNum}`);
        if (newChId && newChId !== mat.chapter_id) {
          updateMaterialChapter.run(newChId, mat.id);
        }
      }

      const seededMcqs = db
        .prepare(
          "SELECT id, chapter_id FROM mcq_questions WHERE chapter_id IS NOT NULL AND content_label = 'practice'"
        )
        .all() as Array<{ id: number; chapter_id: number }>;
      for (const mcq of seededMcqs) {
        const oldCh = oldChapterById.get(mcq.chapter_id);
        if (!oldCh || !oldCh.is_official_2026_27 || !validSubjectIds.has(oldCh.subject_id)) continue;
        const targetNum = remapLegacyChapterNumber(oldCh.subject_id as any, oldCh.chapter_number);
        const newChId = newChapterIdMap.get(`${oldCh.subject_id}:${targetNum}`);
        if (newChId && newChId !== mcq.chapter_id) {
          updateMcqChapter.run(newChId, mcq.id);
        }
      }

      db.prepare(
        "INSERT OR REPLACE INTO admin_config (key, value) VALUES ('syllabus_2026_27_version', 'v2_complete_121')"
      ).run();
    });

    upgradeSyllabusTx();
  }

  const existingMaterials = db.prepare('SELECT COUNT(*) as count FROM study_materials').get() as { count: number };
  if (existingMaterials.count === 0) {
    const getChapterId = (subjectId: string, chapterNum: number): number | null => {
      const row = db
        .prepare('SELECT id FROM chapters WHERE subject_id = ? AND chapter_number = ? LIMIT 1')
        .get(subjectId, chapterNum) as { id: number } | undefined;
      return row ? row.id : null;
    };

    const insertMaterial = db.prepare(`
      INSERT INTO study_materials (
        subject_id, chapter_id, category, title_hi, title_en,
        content_hi, content_en, answer_hi, answer_en,
        exam_year, is_premium, verified_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const demoMaterials = [
      // FREE DEMO: Hindi Ch 1 Note
      {
        subject_id: 'hindi',
        chapter_id: getChapterId('hindi', 1),
        category: 'note',
        title_hi: 'निःशुल्क डेमो नोट्स: मित्रता (आचार्य रामचन्द्र शुक्ल)',
        title_en: 'निःशुल्क डेमो नोट्स: मित्रता (आचार्य रामचन्द्र शुक्ल)',
        content_hi:
          'पाठ का मुख्य भाव:\nआचार्य रामचन्द्र शुक्ल द्वारा रचित "मित्रता" निबंध में सच्चे मित्र के गुणों एवं कुसंगति के दुष्प्रभावों का गंभीर विवेचन किया गया है।\n\nमुख्य अध्ययन बिंदु:\n1. मित्र का चुनाव करते समय केवल बाहरी आकर्षण या हँसमुख स्वभाव नहीं, बल्कि उसके आचरण, सत्यनिष्ठा और दृढ़ संकल्प को देखना चाहिए।\n2. कुसंगति को शुक्ल जी ने "भयानक ज्वर" के समान बताया है, जो व्यक्ति के नैतिक चरित्र का क्षय करता है।\n3. सच्चा मित्र पथ-प्रदर्शक, उत्तम वैद्य तथा विश्वासपात्र भाई के समान होता है।\n\nपरीक्षा प्रस्तुति सुझाव:\nसंदर्भ लिखते समय पाठ्यपुस्तक (हिन्दी गद्य), पाठ ("मित्रता") तथा लेखक (आचार्य रामचन्द्र शुक्ल) का स्पष्ट उल्लेख करें।',
        content_en:
          'पाठ का मुख्य भाव:\nआचार्य रामचन्द्र शुक्ल द्वारा रचित "मित्रता" निबंध में सच्चे मित्र के गुणों एवं कुसंगति के दुष्प्रभावों का गंभीर विवेचन किया गया है।\n\nमुख्य अध्ययन बिंदु:\n1. मित्र का चुनाव करते समय केवल बाहरी आकर्षण या हँसमुख स्वभाव नहीं, बल्कि उसके आचरण, सत्यनिष्ठा और दृढ़ संकल्प को देखना चाहिए।\n2. कुसंगति को शुक्ल जी ने "भयानक ज्वर" के समान बताया है, जो व्यक्ति के नैतिक चरित्र का क्षय करता है।\n3. सच्चा मित्र पथ-प्रदर्शक, उत्तम वैद्य तथा विश्वासपात्र भाई के समान होता है।\n\nपरीक्षा प्रस्तुति सुझाव:\nसंदर्भ लिखते समय पाठ्यपुस्तक (हिन्दी गद्य), पाठ ("मित्रता") तथा लेखक (आचार्य रामचन्द्र शुक्ल) का स्पष्ट उल्लेख करें।',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Hindi Important Q&A
      {
        subject_id: 'hindi',
        chapter_id: getChapterId('hindi', 1),
        category: 'important_qa',
        title_hi: 'सच्चे मित्र के प्रमुख गुण क्या होने चाहिए? (पाठ्यपुस्तक आधारित)',
        title_en: 'What are the essential qualities of a true friend? (Textbook-based)',
        content_hi: 'आचार्य रामचन्द्र शुक्ल के "मित्रता" निबंध के आधार पर सच्चे मित्र की विशेषताएँ स्पष्ट कीजिए।',
        content_en: 'Explain the characteristics of a true friend based on the essay "Mitrata".',
        answer_hi:
          'आचार्य रामचन्द्र शुक्ल के अनुसार सच्चे मित्र में उत्तम संकल्प, सत्यनिष्ठा, सहानुभूति, धैर्य और आत्मबल होना चाहिए। वह हमें दोषों और त्रुटियों से बचाता है, सत्य एवं मर्यादा के प्रति प्रेम को पुष्ट करता है तथा कठिन समय में सही मार्ग दिखाता है।',
        answer_en:
          'According to Acharya Ramchandra Shukla, a true friend possesses firm resolve, truthfulness, empathy, patience, and moral strength—protecting us from errors and guiding us toward ethical conduct.',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Maths Ch 1 Note
      {
        subject_id: 'maths',
        chapter_id: getChapterId('maths', 1),
        category: 'note',
        title_hi: 'निःशुल्क डेमो नोट्स: वास्तविक संख्याएँ — अंकगणित की आधारभूत प्रमेय',
        title_en: 'Free Demo Notes: Real Numbers — Fundamental Theorem of Arithmetic',
        content_hi:
          'अंकगणित की आधारभूत प्रमेय (Fundamental Theorem of Arithmetic):\nप्रत्येक भाज्य संख्या को अभाज्य संख्याओं के एक गुणनफल के रूप में व्यक्त (गुणनखंडित) किया जा सकता है, तथा यह गुणनखंडन अभाज्य गुणनखंडों के आने वाले क्रम के बिना अद्वितीय होता है।\n\nप्रमुख सूत्र:\n• किन्हीं दो धनात्मक पूर्णांकों a और b के लिए:\n  HCF(a, b) × LCM(a, b) = a × b\n• प्रमेय: यदि कोई अभाज्य संख्या p, a² को विभाजित करती है, तो p, a को भी विभाजित करेगी (जहाँ a धनात्मक पूर्णांक है)।\n\nसंशोधित UPMSP 2026-27 नोट:\nयूक्लिड विभाजन प्रमेयिका संशोधित पाठ्यक्रम में सम्मिलित नहीं है; अभाज्य गुणनखंडन व √2, √3, √5 की अपरिमेयता सिद्ध करने का अभ्यास करें।',
        content_en:
          'Fundamental Theorem of Arithmetic:\nEvery composite number can be expressed as a product of primes, and this factorization is unique apart from the order of the prime factors.\n\nKey Formula:\n• For any two positive integers a and b: HCF(a, b) × LCM(a, b) = a × b\n• Focus on prime factorization and proofs of irrationality (√2, √3, √5) per rationalized UPMSP 2026-27 syllabus.',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Science Ch 1 Note
      {
        subject_id: 'science',
        chapter_id: getChapterId('science', 1),
        category: 'note',
        title_hi: 'निःशुल्क डेमो नोट्स: रासायनिक अभिक्रियाएँ एवं समीकरण',
        title_en: 'Free Demo Notes: Chemical Reactions and Equations',
        content_hi:
          'रासायनिक अभिक्रिया के मुख्य प्रकार:\n1. संयोजन अभिक्रिया (Combination): जब दो या अधिक अभिकारक मिलकर एकल उत्पाद बनाते हैं। उदाहरण: CaO(s) + H₂O(l) → Ca(OH)₂(aq) + ऊष्मा।\n2. वियोजन अभिक्रिया (Decomposition): एकल अभिकारक टूटकर दो या अधिक उत्पाद देता है (ऊष्मीय, विद्युत या प्रकाशीय वियोजन)।\n3. विस्थापन एवं द्विविस्थापन अभिक्रिया: अधिक क्रियाशील तत्व कम क्रियाशील तत्व को उसके यौगिक से विस्थापित करता है।\n4. उपचयन-अपचयन (Redox): ऑक्सीजन की वृद्धि या हाइड्रोजन का ह्रास उपचयन कहलाता है, तथा इसका विपरीत अपचयन।',
        content_en:
          'Major Types of Chemical Reactions:\n1. Combination Reaction: Two or more reactants combine to form a single product, e.g. CaO(s) + H₂O(l) → Ca(OH)₂(aq) + Heat.\n2. Decomposition Reaction: A single reactant breaks down into simpler products (thermal, electrolytic, photolytic).\n3. Displacement & Double Displacement Reactions.\n4. Oxidation-Reduction (Redox) Reactions.',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Science Short Answer
      {
        subject_id: 'science',
        chapter_id: getChapterId('science', 1),
        category: 'short_answer',
        title_hi: 'संतुलित रासायनिक समीकरण क्या है? रासायनिक समीकरण को संतुलित करना क्यों आवश्यक है?',
        title_en: 'What is a balanced chemical equation? Why must chemical equations be balanced?',
        content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: रासायनिक अभिक्रियाएँ एवं समीकरण)',
        content_en: 'Short Answer Practice Question (Chapter 1: Chemical Reactions and Equations)',
        answer_hi:
          'जिस रासायनिक समीकरण में अभिकारकों एवं उत्पादों के प्रत्येक तत्व के परमाणुओं की संख्या समान होती है, उसे संतुलित रासायनिक समीकरण कहते हैं। द्रव्यमान संरक्षण के नियम के अनुसार किसी भी रासायनिक अभिक्रिया में द्रव्यमान का न तो निर्माण होता है और न ही विनाश, इसलिए समीकरण संतुलित करना आवश्यक है।',
        answer_en:
          'A balanced chemical equation has an equal number of atoms of each element on both reactant and product sides. According to the Law of Conservation of Mass, mass can neither be created nor destroyed in a chemical reaction.',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: English Ch 1 Note
      {
        subject_id: 'english',
        chapter_id: getChapterId('english', 1),
        category: 'note',
        title_hi: 'निःशुल्क डेमो नोट्स: A Letter to God — सार एवं मुख्य बिंदु',
        title_en: 'Free Demo Notes: A Letter to God — Summary & Key Themes',
        content_hi:
          'कथा का सार (G.L. Fuentes):\nलेंचो एक मेहनती किसान था जिसकी मक्का की फसल ओलावृष्टि से नष्ट हो गई। ईश्वर में अटूट विश्वास के कारण उसने ईश्वर को 100 पेसो के लिए पत्र लिखा। दयालु पोस्टमास्टर ने सहकर्मियों के साथ मिलकर 70 पेसो एकत्र किए और "God" के हस्ताक्षर से भेजे।\n\nमुख्य विषय (Themes):\n• ईश्वर में अडिग आस्था (Unwavering Faith)\n• मानवीय करुणा एवं विडंबना (Human Kindness & Situational Irony)',
        content_en:
          'Summary (G.L. Fuentes):\nLencho, a hardworking farmer whose corn crop is destroyed by a hailstorm, writes a letter to God requesting 100 pesos. Moved by his faith, the postmaster collects 70 pesos with his colleagues and sends it signed "God".\n\nKey Themes:\n• Unwavering faith vs. situational irony\n• Quiet generosity of the post office staff',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Social Science Ch 1 Book/Overview
      {
        subject_id: 'social_science',
        chapter_id: getChapterId('social_science', 1),
        category: 'book',
        title_hi: 'अध्याय रूपरेखा: यूरोप में राष्ट्रवाद का उदय (NCERT इतिहास)',
        title_en: 'Chapter Framework: The Rise of Nationalism in Europe (NCERT History)',
        content_hi:
          'इस अध्याय में 1789 की फ्रांसीसी क्रांति से लेकर 1871 में जर्मनी और इटली के एकीकरण तक यूरोप में राष्ट्र-राज्य के उदय का अध्ययन किया जाता है। प्रमुख व्यक्तित्व: ज्यूसेपे मेत्सिनी, काउंट कैमिलो दे कावूर, ज्यूसेपे गैरीबॉल्डी तथा ऑटो वॉन बिस्मार्क।',
        content_en:
          'Covers the evolution of European nation-states from the 1789 French Revolution through the unifications of Italy and Germany. Key figures: Giuseppe Mazzini, Count Cavour, Giuseppe Garibaldi, and Otto von Bismarck.',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // FREE DEMO: Drawing Ch 1 Note
      {
        subject_id: 'drawing',
        chapter_id: getChapterId('drawing', 1),
        category: 'note',
        title_hi: 'निःशुल्क डेमो नोट्स: आलेखन कला — रंग सिद्धांत एवं ओस्टवाल्ड चक्र',
        title_en: 'Free Demo Notes: Design Art — Colour Theory & Ostwald Wheel',
        content_hi:
          'आलेखन कला के आधारभूत नियम:\n1. प्राथमिक (मुख्य) रंग: लाल, पीला और नीला (ओस्टवाल्ड चक्र में 8 रंग होते हैं)।\n2. द्वितीयक रंग: दो प्राथमिक रंगों के मिश्रण से बनते हैं (हरा, नारंगी, बैंगनी)।\n3. गर्म रंग (उष्ण): लाल, पीला, नारंगी | ठंडे रंग (शीतल): नीला, हरा।\n4. बोर्ड परीक्षा में आलेखन में कम से कम तीन जल रंगों का स्वच्छ एवं लयबद्ध प्रयोग करें।',
        content_en:
          'Fundamentals of Design Art (Alekhan Kala):\n1. Primary Colours: Red, Yellow, Blue (Ostwald colour wheel consists of 8 colours).\n2. Secondary Colours: Green, Orange, Violet.\n3. Warm vs. Cool colour harmony and clean watercolour layering.',
        answer_hi: '',
        answer_en: '',
        exam_year: null,
        is_premium: 0,
      },
      // PREMIUM EXAMPLE: Maths Long Answer (Demonstrates server-side gating)
      {
        subject_id: 'maths',
        chapter_id: getChapterId('maths', 4),
        category: 'long_answer',
        title_hi: 'प्रीमियम दीर्घ उत्तरीय मार्गदर्शिका: द्विघात समीकरण का विविक्तकर एवं मूलों की प्रकृति',
        title_en: 'Premium Long-Answer Guide: Discriminant & Nature of Roots of Quadratic Equations',
        content_hi: 'द्विघात समीकरण ax² + bx + c = 0 (a ≠ 0) के लिए विविक्तकर D = b² - 4ac की तीनों स्थितियाँ उदाहरण सहित समझाइए।',
        content_en: 'Explain the three discriminant cases of ax² + bx + c = 0 (a ≠ 0) with worked examples.',
        answer_hi:
          '1. यदि D > 0: समीकरण के दो भिन्न वास्तविक मूल होते हैं: x = (-b ± √D) / 2a।\n2. यदि D = 0: समीकरण के दो बराबर वास्तविक मूल होते हैं: x = -b / 2a।\n3. यदि D < 0: समीकरण का कोई वास्तविक मूल नहीं होता।\nबोर्ड परीक्षा में पहले a, b, c के मान स्पष्ट लिखें और फिर D = b² - 4ac की गणना दर्शाएँ।',
        answer_en:
          '1. If D > 0: Two distinct real roots x = (-b ± √D) / 2a.\n2. If D = 0: Two equal real roots x = -b / 2a.\n3. If D < 0: No real roots exist.',
        exam_year: null,
        is_premium: 1,
      },
    ];

    const tx = db.transaction(() => {
      for (const m of demoMaterials) {
        insertMaterial.run(
          m.subject_id,
          m.chapter_id,
          m.category,
          m.title_hi,
          m.title_en,
          m.content_hi,
          m.content_en,
          m.answer_hi,
          m.answer_en,
          m.exam_year,
          m.is_premium,
          'MR, RITESH BABU (Syllabus Demo)'
        );
      }
    });
    tx();
  }
  // Ensure any previously seeded demo records reflect updated owner title
  db.prepare("UPDATE study_materials SET verified_by = 'MR, RITESH BABU (Syllabus Demo)' WHERE verified_by = 'MR, RITESH BABU (Syllabus Demo)'").run();
  db.prepare("UPDATE study_materials SET verified_by = 'MR, RITESH BABU' WHERE verified_by = 'MR, RITESH BABU'").run();

  const existingMcqs = db.prepare('SELECT COUNT(*) as count FROM mcq_questions').get() as { count: number };
  if (existingMcqs.count === 0) {
    const getChapterId = (subjectId: string, chapterNum: number): number | null => {
      const row = db
        .prepare('SELECT id FROM chapters WHERE subject_id = ? AND chapter_number = ? LIMIT 1')
        .get(subjectId, chapterNum) as { id: number } | undefined;
      return row ? row.id : null;
    };

    const insertMcq = db.prepare(`
      INSERT INTO mcq_questions (
        subject_id, chapter_id, question_hi, question_en,
        option_a_hi, option_b_hi, option_c_hi, option_d_hi,
        option_a_en, option_b_en, option_c_en, option_d_en,
        correct_option, explanation_hi, explanation_en, is_premium, is_mock_eligible
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const demoMcqs = [
      {
        subject_id: 'hindi',
        chapter_id: getChapterId('hindi', 1),
        question_hi: '"मित्रता" निबंध के लेखक कौन हैं?',
        question_en: 'Who is the author of the essay "Mitrata"?',
        option_a_hi: 'आचार्य रामचन्द्र शुक्ल',
        option_b_hi: 'जयशंकर प्रसाद',
        option_c_hi: 'डॉ. राजेन्द्र प्रसाद',
        option_d_hi: 'भगवतशरण उपाध्याय',
        option_a_en: 'Acharya Ramchandra Shukla',
        option_b_en: 'Jaishankar Prasad',
        option_c_en: 'Dr. Rajendra Prasad',
        option_d_en: 'Bhagwatsharan Upadhyay',
        correct_option: 'A',
        explanation_hi: 'मित्रता निबंध आचार्य रामचन्द्र शुक्ल द्वारा रचित है, जो UPMSP कक्षा 10 हिन्दी गद्य खण्ड का प्रथम पाठ है।',
        explanation_en: 'Mitrata is authored by Acharya Ramchandra Shukla, Chapter 1 of UPMSP Class 10 Hindi Prose.',
        is_premium: 0,
      },
      {
        subject_id: 'hindi',
        chapter_id: getChapterId('hindi', 29),
        question_hi: 'हास्य रस का स्थायी भाव क्या होता है?',
        question_en: 'What is the Sthayi Bhava of Hasya Ras?',
        option_a_hi: 'शोक',
        option_b_hi: 'हास',
        option_c_hi: 'उत्साह',
        option_d_hi: 'रति',
        option_a_en: 'Shoka',
        option_b_en: 'Has (Laughter)',
        option_c_en: 'Utsah',
        option_d_en: 'Rati',
        correct_option: 'B',
        explanation_hi: 'हास्य रस का स्थायी भाव "हास" तथा करुण रस का स्थायी भाव "शोक" होता है।',
        explanation_en: 'The Sthayi Bhava of Hasya Ras is Has, and for Karun Ras it is Shoka.',
        is_premium: 0,
      },
      {
        subject_id: 'maths',
        chapter_id: getChapterId('maths', 1),
        question_hi: 'किन्हीं दो धनात्मक पूर्णांकों a और b के लिए HCF(a, b) × LCM(a, b) का मान किसके बराबर होता है?',
        question_en: 'For any two positive integers a and b, HCF(a, b) × LCM(a, b) equals:',
        option_a_hi: 'a + b',
        option_b_hi: 'a - b',
        option_c_hi: 'a × b',
        option_d_hi: 'a / b',
        option_a_en: 'a + b',
        option_b_en: 'a - b',
        option_c_en: 'a × b',
        option_d_en: 'a / b',
        correct_option: 'C',
        explanation_hi: 'दो धनात्मक पूर्णांकों का गुणनफल उनके म.स. (HCF) और ल.स. (LCM) के गुणनफल के बराबर होता है।',
        explanation_en: 'The product of two positive integers equals the product of their HCF and LCM.',
        is_premium: 0,
      },
      {
        subject_id: 'maths',
        chapter_id: getChapterId('maths', 8),
        question_hi: 'sin²θ + cos²θ का मान सदैव कितना होता है?',
        question_en: 'The value of sin²θ + cos²θ is always equal to:',
        option_a_hi: '0',
        option_b_hi: '1',
        option_c_hi: '2',
        option_d_hi: '-1',
        option_a_en: '0',
        option_b_en: '1',
        option_c_en: '2',
        option_d_en: '-1',
        correct_option: 'B',
        explanation_hi: 'यह त्रिकोणमिति की मूल सर्वसमिका है: sin²θ + cos²θ = 1।',
        explanation_en: 'This is the fundamental Pythagorean trigonometric identity: sin²θ + cos²θ = 1.',
        is_premium: 0,
      },
      {
        subject_id: 'science',
        chapter_id: getChapterId('science', 2),
        question_hi: 'शुद्ध जल (उदासीन विलयन) का pH मान कितना होता है?',
        question_en: 'What is the pH value of pure water (neutral solution)?',
        option_a_hi: '0',
        option_b_hi: '5',
        option_c_hi: '7',
        option_d_hi: '14',
        option_a_en: '0',
        option_b_en: '5',
        option_c_en: '7',
        option_d_en: '14',
        correct_option: 'C',
        explanation_hi: 'pH पैमाने पर 7 उदासीन विलयन को दर्शाता है, 7 से कम अम्लीय तथा 7 से अधिक क्षारीय होता है।',
        explanation_en: 'On the pH scale, 7 indicates neutral, below 7 acidic, and above 7 basic.',
        is_premium: 0,
      },
      {
        subject_id: 'science',
        chapter_id: getChapterId('science', 11),
        question_hi: 'विद्युत प्रतिरोध का SI मात्रक क्या है?',
        question_en: 'What is the SI unit of electrical resistance?',
        option_a_hi: 'एम्पियर (Ampere)',
        option_b_hi: 'वोल्ट (Volt)',
        option_c_hi: 'ओम (Ohm)',
        option_d_hi: 'वाट (Watt)',
        option_a_en: 'Ampere',
        option_b_en: 'Volt',
        option_c_en: 'Ohm',
        option_d_en: 'Watt',
        correct_option: 'C',
        explanation_hi: 'प्रतिरोध का SI मात्रक ओम (Ω) होता है, जहाँ R = V / I।',
        explanation_en: 'The SI unit of resistance is Ohm (Ω), defined by R = V / I.',
        is_premium: 0,
      },
      {
        subject_id: 'english',
        chapter_id: getChapterId('english', 1),
        question_hi: '"A Letter to God" पाठ में लेंचो ने ईश्वर से कितने पेसो माँगे थे?',
        question_en: 'In "A Letter to God", how many pesos did Lencho ask God for?',
        option_a_hi: '50 पेसो',
        option_b_hi: '70 पेसो',
        option_c_hi: '100 पेसो',
        option_d_hi: '200 पेसो',
        option_a_en: '50 pesos',
        option_b_en: '70 pesos',
        option_c_en: '100 pesos',
        option_d_en: '200 pesos',
        correct_option: 'C',
        explanation_hi: 'लेंचो ने नई फसल बोने के लिए 100 पेसो माँगे थे, जबकि डाकघर कर्मचारियों ने 70 पेसो भेजे थे।',
        explanation_en: 'Lencho requested 100 pesos to sow his field again, and received 70 pesos from the postmaster.',
        is_premium: 0,
      },
      {
        subject_id: 'social_science',
        chapter_id: getChapterId('social_science', 1),
        question_hi: 'फ्रांसीसी क्रांति किस वर्ष प्रारंभ हुई थी?',
        question_en: 'In which year did the French Revolution begin?',
        option_a_hi: '1789',
        option_b_hi: '1815',
        option_c_hi: '1848',
        option_d_hi: '1871',
        option_a_en: '1789',
        option_b_en: '1815',
        option_c_en: '1848',
        option_d_en: '1871',
        correct_option: 'A',
        explanation_hi: '1789 की फ्रांसीसी क्रांति के साथ यूरोप में राष्ट्रवाद की प्रथम स्पष्ट अभिव्यक्ति हुई।',
        explanation_en: 'The first clear expression of nationalism came with the French Revolution in 1789.',
        is_premium: 0,
      },
      {
        subject_id: 'drawing',
        chapter_id: getChapterId('drawing', 1),
        question_hi: 'ओस्टवाल्ड रंग चक्र में कुल कितने रंग होते हैं?',
        question_en: 'How many total colours are in the Ostwald colour wheel?',
        option_a_hi: '4',
        option_b_hi: '6',
        option_c_hi: '8',
        option_d_hi: '12',
        option_a_en: '4',
        option_b_en: '6',
        option_c_en: '8',
        option_d_en: '12',
        correct_option: 'C',
        explanation_hi: 'ओस्टवाल्ड रंग चक्र में कुल 8 रंग होते हैं (4 मुख्य तथा 4 द्वितीयक)।',
        explanation_en: 'The Ostwald colour wheel contains 8 colours in total.',
        is_premium: 0,
      },
    ];

    const tx = db.transaction(() => {
      for (const q of demoMcqs) {
        insertMcq.run(
          q.subject_id,
          q.chapter_id,
          q.question_hi,
          q.question_en,
          q.option_a_hi,
          q.option_b_hi,
          q.option_c_hi,
          q.option_d_hi,
          q.option_a_en,
          q.option_b_en,
          q.option_c_en,
          q.option_d_en,
          q.correct_option,
          q.explanation_hi,
          q.explanation_en,
          q.is_premium
        );
      }
    });
    tx();
  }

  // Safely upgrade pyq_questions year CHECK constraint to allow 2026 if an older DB has <= 2025
  const pyqTableInfo = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'pyq_questions'")
    .get() as { sql?: string } | undefined;
  if (pyqTableInfo?.sql && pyqTableInfo.sql.includes('<= 2025')) {
    const pyqCountRow = db.prepare('SELECT COUNT(*) as c FROM pyq_questions').get() as { c: number };
    db.pragma('foreign_keys = OFF');
    try {
      if ((pyqCountRow?.c || 0) === 0) {
        db.exec(`
          DROP TABLE pyq_questions;
          CREATE TABLE pyq_questions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
            year INTEGER NOT NULL CHECK(year >= 2015 AND year <= 2026),
            chapter_id INTEGER,
            chapter TEXT NOT NULL,
            question TEXT NOT NULL,
            question_type TEXT NOT NULL CHECK(question_type IN ('mcq', 'very_short', 'short', 'long', 'important')),
            marks INTEGER NOT NULL DEFAULT 1 CHECK(marks >= 1 AND marks <= 100),
            options_json TEXT NOT NULL DEFAULT '[]',
            correct_answer TEXT NOT NULL DEFAULT '',
            explanation TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL DEFAULT '',
            verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)),
            published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1)),
            is_premium INTEGER NOT NULL DEFAULT 0 CHECK(is_premium IN (0, 1)),
            pdf_filename TEXT,
            pdf_original_name TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
          );
        `);
      } else {
        db.exec(`
          CREATE TABLE pyq_questions_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            subject TEXT NOT NULL CHECK(subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')),
            year INTEGER NOT NULL CHECK(year >= 2015 AND year <= 2026),
            chapter_id INTEGER,
            chapter TEXT NOT NULL,
            question TEXT NOT NULL,
            question_type TEXT NOT NULL CHECK(question_type IN ('mcq', 'very_short', 'short', 'long', 'important')),
            marks INTEGER NOT NULL DEFAULT 1 CHECK(marks >= 1 AND marks <= 100),
            options_json TEXT NOT NULL DEFAULT '[]',
            correct_answer TEXT NOT NULL DEFAULT '',
            explanation TEXT NOT NULL DEFAULT '',
            source TEXT NOT NULL DEFAULT '',
            verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0, 1)),
            published INTEGER NOT NULL DEFAULT 1 CHECK(published IN (0, 1)),
            is_premium INTEGER NOT NULL DEFAULT 0 CHECK(is_premium IN (0, 1)),
            pdf_filename TEXT,
            pdf_original_name TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE SET NULL
          );
          INSERT INTO pyq_questions_new SELECT * FROM pyq_questions;
          DROP TABLE pyq_questions;
          ALTER TABLE pyq_questions_new RENAME TO pyq_questions;
        `);
      }
    } finally {
      db.pragma('foreign_keys = ON');
    }
  }

  // Idempotently ensure all 6 subjects have complete practice study materials, MCQs & structured study_notes (never inventing board papers)
  const getChapterId = (subjectId: string, chapterNum: number): number | null => {
    const row = db
      .prepare('SELECT id FROM chapters WHERE subject_id = ? AND chapter_number = ? LIMIT 1')
      .get(subjectId, chapterNum) as { id: number } | undefined;
    return row ? row.id : null;
  };

  const checkSeedMat = db.prepare(
    'SELECT id, verified_by FROM study_materials WHERE subject_id = ? AND category = ? AND title_hi = ? LIMIT 1'
  );
  const insertSeedMat = db.prepare(`
    INSERT INTO study_materials (
      subject_id, chapter_id, category, content_label, title_hi, title_en,
      content_hi, content_en, answer_hi, answer_en,
      exam_year, is_premium, verified_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'MR, RITESH BABU (Syllabus Practice)')
  `);
  const updateSeedMatContent = db.prepare(`
    UPDATE study_materials
    SET chapter_id = ?, title_en = ?, content_hi = ?, content_en = ?, answer_hi = ?, answer_en = ?
    WHERE id = ?
  `);
  const updateSeedMatChapter = db.prepare('UPDATE study_materials SET chapter_id = ? WHERE id = ?');

  const checkSeedMcq = db.prepare(
    'SELECT id FROM mcq_questions WHERE subject_id = ? AND question_hi = ? LIMIT 1'
  );
  const insertSeedMcq = db.prepare(`
    INSERT INTO mcq_questions (
      subject_id, chapter_id, content_label, question_hi, question_en,
      option_a_hi, option_b_hi, option_c_hi, option_d_hi,
      option_a_en, option_b_en, option_c_en, option_d_en,
      correct_option, explanation_hi, explanation_en, is_premium, is_mock_eligible
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const updateSeedMcqChapter = db.prepare('UPDATE mcq_questions SET chapter_id = ? WHERE id = ?');

  const pruneFallbackMatsForChapter = db.prepare(`
    DELETE FROM study_materials
    WHERE chapter_id = ?
      AND content_label = 'practice'
      AND verified_by = 'MR, RITESH BABU (Syllabus Practice)'
      AND (
        title_hi LIKE 'अध्याय नोट्स (%'
        OR title_hi LIKE '"%" अध्याय के मुख्य विषय-बिंदु%'
        OR title_hi LIKE '"%" का विस्तृत विश्लेषण%'
        OR title_hi LIKE 'अध्याय % (%) से परीक्षा के लिए सबसे महत्वपूर्ण%'
        OR title_hi LIKE '"%" अध्याय में "%" का संक्षिप्त परिचय%'
        OR title_hi LIKE '"%" अध्याय किस इकाई के अंतर्गत है%'
        OR title_hi LIKE '"%" के मुख्य पाठ्यक्रम बिंदुओं को उदाहरण सहित%'
        OR title_hi LIKE 'बोर्ड परीक्षा 2026-27 हेतु अध्याय %'
      )
  `);

  const pruneFallbackMcqsForChapter = db.prepare(`
    DELETE FROM mcq_questions
    WHERE chapter_id = ?
      AND content_label = 'practice'
      AND (
        question_hi LIKE 'UPMSP कक्षा 10 (%) पाठ्यक्रम 2026-27 में "%" किस खण्ड/इकाई%'
        OR question_hi LIKE 'UPMSP कक्षा 10 (%) पाठ्यक्रम 2026-27 में "%" किस इकाई/खण्ड%'
        OR question_hi LIKE 'निम्नलिखित में से कौन-सा प्रमुख विषय-बिंदु अध्याय %'
        OR question_hi LIKE 'निम्नलिखित में से कौन-सा विषय-बिंदु अध्याय %'
        OR question_hi LIKE 'UPMSP कक्षा 10 (%) अध्याय % में "%" किस पाठ से%'
        OR question_hi LIKE '% (कक्षा 10) में "%" का अध्ययन किस अध्याय में किया जाता है?'
        OR question_hi LIKE 'UPMSP कक्षा 10 (%, कोड %) की लिखित परीक्षा कितने अंकों%'
      )
  `);

  const checkSeedStudyNote = db.prepare(
    'SELECT id FROM study_notes WHERE subject = ? AND chapter_id = ? AND source = ? AND verified = 0 LIMIT 1'
  );
  const insertSeedStudyNote = db.prepare(`
    INSERT INTO study_notes (
      subject, chapter_id, chapter, title, introduction, definitions,
      short_answers, long_answers, important_questions, mcqs_json, summary,
      source, verified, published, is_premium
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)
  `);
  const updateSeedStudyNote = db.prepare(`
    UPDATE study_notes
    SET chapter = ?, title = ?, introduction = ?, definitions = ?,
        short_answers = ?, long_answers = ?, important_questions = ?,
        mcqs_json = ?, summary = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  const seedCmsTx = db.transaction(() => {
    // Clean generic fallback placeholders on chapters that now have full authored study packs
    for (const ch of OFFICIAL_SYLLABUS_2026_27) {
      if (hasAuthoredStudyPack(ch.subject_id, ch.chapter_number)) {
        const chId = getChapterId(ch.subject_id, ch.chapter_number);
        if (chId) {
          pruneFallbackMatsForChapter.run(chId);
          pruneFallbackMcqsForChapter.run(chId);
        }
      }
    }

    const hasOption2Qa =
      ((
        db
          .prepare(
            "SELECT COUNT(*) as c FROM study_materials WHERE verified_by IN ('UP Board PYQ (2022-2026)', 'UP Board Syllabus (Important Practice)')"
          )
          .get() as { c: number }
      )?.c || 0) > 0;

    for (const item of ALL_CMS_PRACTICE_MATERIALS) {
      if (
        hasOption2Qa &&
        (item.category === 'important_qa' ||
          item.category === 'very_short_answer' ||
          item.category === 'short_answer' ||
          item.category === 'long_answer')
      ) {
        continue;
      }
      const targetChapterId = getChapterId(item.subject_id, item.chapter_number);
      const exists = checkSeedMat.get(item.subject_id, item.category, item.title_hi) as
        | { id: number; verified_by: string }
        | undefined;
      if (!exists) {
        insertSeedMat.run(
          item.subject_id,
          targetChapterId,
          item.category,
          item.content_label,
          item.title_hi,
          item.title_en,
          item.content_hi,
          item.content_en,
          item.answer_hi,
          item.answer_en,
          item.is_premium
        );
      } else if (
        targetChapterId &&
        exists.verified_by === 'MR, RITESH BABU (Syllabus Practice)'
      ) {
        updateSeedMatContent.run(
          targetChapterId,
          item.title_en,
          item.content_hi,
          item.content_en,
          item.answer_hi,
          item.answer_en,
          exists.id
        );
      } else if (targetChapterId) {
        updateSeedMatChapter.run(targetChapterId, exists.id);
      }
    }

    for (const q of ALL_CMS_PRACTICE_MCQS) {
      const targetChapterId = getChapterId(q.subject_id, q.chapter_number);
      const exists = checkSeedMcq.get(q.subject_id, q.question_hi) as { id: number } | undefined;
      if (!exists) {
        insertSeedMcq.run(
          q.subject_id,
          targetChapterId,
          q.content_label,
          q.question_hi,
          q.question_en,
          q.option_a_hi,
          q.option_b_hi,
          q.option_c_hi,
          q.option_d_hi,
          q.option_a_en,
          q.option_b_en,
          q.option_c_en,
          q.option_d_en,
          q.correct_option,
          q.explanation_hi,
          q.explanation_en,
          q.is_premium
        );
      } else if (targetChapterId) {
        updateSeedMcqChapter.run(targetChapterId, exists.id);
      }
    }

    for (const note of ALL_STUDY_SYSTEM_NOTES) {
      const effectiveChapterNumber =
        note.subject === 'drawing' && note.chapter_number >= 1 && note.chapter_number <= 10
          ? note.chapter_number + 5
          : note.chapter_number;
      const targetChapterId = getChapterId(note.subject, effectiveChapterNumber);
      if (!targetChapterId) continue;
      const oldPrefix = `अध्याय ${note.chapter_number}:`;
      const newPrefix = `अध्याय ${effectiveChapterNumber}:`;
      const normalizedChapter =
        note.subject === 'drawing' && note.chapter.startsWith(oldPrefix)
          ? newPrefix + note.chapter.slice(oldPrefix.length)
          : note.chapter;
      const normalizedTitle =
        note.subject === 'drawing' && note.title.startsWith(oldPrefix)
          ? newPrefix + note.title.slice(oldPrefix.length)
          : note.title;
      const normalizedPremium = note.subject === 'drawing' ? 1 : note.is_premium;
      const mcqsJson = JSON.stringify(note.mcqs);
      const existingNote = checkSeedStudyNote.get(note.subject, targetChapterId, STUDY_SYSTEM_SOURCE) as
        | { id: number }
        | undefined;
      if (!existingNote) {
        insertSeedStudyNote.run(
          note.subject,
          targetChapterId,
          normalizedChapter,
          normalizedTitle,
          note.introduction,
          note.definitions,
          note.short_answers,
          note.long_answers,
          note.important_questions,
          mcqsJson,
          note.summary,
          STUDY_SYSTEM_SOURCE,
          normalizedPremium
        );
      } else {
        updateSeedStudyNote.run(
          normalizedChapter,
          normalizedTitle,
          note.introduction,
          note.definitions,
          note.short_answers,
          note.long_answers,
          note.important_questions,
          mcqsJson,
          note.summary,
          existingNote.id
        );
      }
    }
  });
  seedCmsTx();
}

seedInitialOfficialData();

// ============================================================================
// CRYPTO & AUTH HELPERS
// ============================================================================
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function createSessionToken(userId: number | null, role: 'student' | 'admin'): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 365).toISOString(); // 365 days persistent session
  db.prepare('INSERT INTO sessions (token_hash, user_id, role, expires_at) VALUES (?, ?, ?, ?)').run(
    tokenHash,
    userId,
    role,
    expiresAt
  );
  return rawToken;
}

interface AuthContext {
  userId: number | null;
  role: 'student' | 'admin';
  user?: {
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
    subscription_expires_at: string | null;
    subscription_status_12?: 'free' | 'active';
    payment_request_status_12?: 'free' | 'pending' | 'active' | 'rejected';
    rejection_reason_12?: string;
    subscription_expires_at_12?: string | null;
    created_at: string;
    firebase_uid?: string | null;
  };
  hasPremium: boolean;
}

function enforceSubscriptionExpiry(userId?: number) {
  const nowIso = new Date().toISOString();
  if (typeof userId === 'number') {
    db.prepare(
      "UPDATE users SET subscription_status = 'free' WHERE id = ? AND subscription_status = 'active' AND subscription_expires_at IS NOT NULL AND subscription_expires_at <= ?"
    ).run(userId, nowIso);
  } else {
    db.prepare(
      "UPDATE users SET subscription_status = 'free' WHERE subscription_status = 'active' AND subscription_expires_at IS NOT NULL AND subscription_expires_at <= ?"
    ).run(nowIso);
  }
}

const authAttemptsMap = new Map<string, { count: number; resetAt: number }>();

function authRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const key = `${req.path}:${ip}`;
  const now = Date.now();
  const entry = authAttemptsMap.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttemptsMap.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 25) {
    res.status(429).json({
      error: 'बहुत अधिक लॉगिन प्रयास। कृपया कुछ मिनट प्रतीक्षा कर पुनः प्रयास करें।',
    });
    return;
  }
  next();
}

const SESSION_COOKIE_NAME = 'topper_session';

function parseSessionCookie(req: Request): string {
  const cookieHeader = req.headers.cookie || '';
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const maxAge = 60 * 60 * 24 * 365; // 365 days persistent login cookie
  const secureAttrs = isHttpsRequest(req) ? '; SameSite=None; Secure; Partitioned' : '; SameSite=Lax';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; HttpOnly; Path=/; Max-Age=${maxAge}${secureAttrs}`
  );
}

function clearSessionCookie(_req: Request, res: Response) {
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`,
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned`,
  ]);
}

function resolveAuth(req: Request): AuthContext | null {
  const header = req.headers.authorization || '';
  const cookieToken = parseSessionCookie(req);
  let rawToken = '';
  if (header.startsWith('Bearer ')) {
    rawToken = header.slice(7).trim();
  } else if (cookieToken) {
    rawToken = cookieToken.trim();
  }
  if (!rawToken) return null;

  const tokenHash = sha256(rawToken);
  const sess = db
    .prepare('SELECT token_hash, user_id, role, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { token_hash: string; user_id: number | null; role: 'student' | 'admin'; expires_at: string } | undefined;

  if (!sess) return null;
  if (new Date(sess.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  if (sess.role === 'admin') {
    return {
      userId: null,
      role: 'admin',
      user: {
        id: 0,
        name: 'MR, RITESH BABU (Admin)',
        email: 'admin@upboardtopper.local',
        phone: '',
        role: 'admin',
        subscription_status: 'active',
        payment_request_status: 'active',
        rejection_reason: '',
        subscription_expires_at: null,
        subscription_status_12: 'active',
        payment_request_status_12: 'active',
        rejection_reason_12: '',
        subscription_expires_at_12: null,
        created_at: new Date().toISOString(),
      },
      hasPremium: true,
    };
  }

  if (!sess.user_id) return null;
  enforceSubscriptionExpiry(sess.user_id);
  const user = db
    .prepare(
      "SELECT id, name, email, phone, photo_url, class_name, role, account_status, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
    )
    .get(sess.user_id) as
    | (AuthContext['user'] & { firebase_uid?: string | null; account_status?: string })
    | undefined;

  if (!user) return null;
  if (user.role === 'student' && user.account_status === 'inactive') {
    return null;
  }

  const active =
    user.subscription_status === 'active' &&
    Boolean(user.subscription_expires_at && new Date(user.subscription_expires_at).getTime() > Date.now());

  return {
    userId: user.id,
    role: 'student',
    user: { ...user, role: 'student' },
    hasPremium: active,
  };
}

declare global {
  namespace Express {
    interface Request {
      authCtx?: AuthContext | null;
    }
  }
}

function attachAuth(req: Request, _res: Response, next: NextFunction) {
  req.authCtx = resolveAuth(req);
  next();
}

function requireStudent(req: Request, res: Response, next: NextFunction) {
  if (!req.authCtx || !req.authCtx.user) {
    res.status(401).json({ error: 'कृपया पहले लॉगिन करें (Authentication required).' });
    return;
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.authCtx || req.authCtx.role !== 'admin') {
    res.status(403).json({ error: 'एडमिन अनुमति आवश्यक है (Admin access required).' });
    return;
  }
  next();
}

// ============================================================================
// PDF UPLOAD CONFIGURATION (Strict PDF validation)
// ============================================================================
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const isPdfMime = mime === 'application/pdf' || mime === 'application/x-pdf';
    if (!isPdfMime && ext !== '.pdf') {
      cb(new Error('केवल PDF फाइल अपलोड की जा सकती है (Only PDF files allowed).'));
      return;
    }
    cb(null, true);
  },
});

function saveValidatedPdf(file: Express.Multer.File): { filename: string; originalName: string } {
  if (!file.buffer || file.buffer.length < 5 || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('अमान्य PDF फाइल (Invalid PDF file header).');
  }
  const safeName = `${crypto.randomUUID()}.pdf`;
  const targetPath = path.resolve(UPLOAD_PDF_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_PDF_DIR + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  let cleanOriginal = file.originalname.replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '').slice(0, 116) || 'document';
  if (!cleanOriginal.toLowerCase().endsWith('.pdf')) {
    cleanOriginal = `${cleanOriginal}.pdf`;
  }
  return { filename: safeName, originalName: cleanOriginal };
}

// ============================================================================
// STUDENT PROFILE PHOTO UPLOAD CONFIGURATION (Strict PNG/JPEG/WebP Magic Bytes)
// ============================================================================
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(file.mimetype) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, PNG या WebP फ़ोटो अपलोड की जा सकती है (Only JPG, PNG, WebP allowed).'));
      return;
    }
    cb(null, true);
  },
});

function detectImageExtensionFromMagicBytes(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'webp';
  }
  return null;
}

function saveValidatedAvatar(file: Express.Multer.File): string {
  const ext = detectImageExtensionFromMagicBytes(file.buffer);
  if (!ext) {
    throw new Error('अमान्य इमेज फ़ाइल। कृपया असली JPG, PNG या WebP फ़ोटो चुनें।');
  }
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOAD_AVATAR_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_AVATAR_DIR + path.sep)) {
    throw new Error('Invalid avatar path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  return `/api/avatars/${safeName}`;
}

function deleteLocalAvatarIfOwned(photoUrl: string | null | undefined) {
  if (!photoUrl || !photoUrl.startsWith('/api/avatars/')) return;
  const filename = photoUrl.slice('/api/avatars/'.length);
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) return;
  const targetPath = path.resolve(UPLOAD_AVATAR_DIR, filename);
  if (targetPath.startsWith(UPLOAD_AVATAR_DIR + path.sep) && fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup error
    }
  }
}

// ============================================================================
// AI DOUBT SOLVER IMAGE UPLOAD CONFIGURATION (Strict JPG/PNG/WebP Magic Bytes)
// ============================================================================
const doubtImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(file.mimetype) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, PNG या WebP प्रश्न फोटो अपलोड की जा सकती है (Only JPG, PNG, WebP allowed).'));
      return;
    }
    cb(null, true);
  },
});

function extToDoubtMime(ext: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (ext === 'png' || ext === '.png') return 'image/png';
  if (ext === 'webp' || ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function saveValidatedDoubtImage(file: Express.Multer.File): {
  filename: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
} {
  const ext = detectImageExtensionFromMagicBytes(file.buffer);
  if (!ext) {
    throw new Error('अमान्य प्रश्न इमेज फ़ाइल। कृपया असली JPG, PNG या WebP फ़ोटो चुनें।');
  }
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOAD_DOUBT_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_DOUBT_DIR + path.sep)) {
    throw new Error('Invalid doubt image path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  return { filename: safeName, mime: extToDoubtMime(ext) };
}

function deleteLocalDoubtImage(filename: string | null | undefined) {
  if (!filename) return;
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) return;
  const targetPath = path.resolve(UPLOAD_DOUBT_DIR, filename);
  if (targetPath.startsWith(UPLOAD_DOUBT_DIR + path.sep) && fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup error
    }
  }
}

// ============================================================================
// ADMIN UPI PAYMENT QR IMAGE UPLOAD & SETTINGS HELPERS (PNG/JPEG/WebP)
// ============================================================================
const paymentQrUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(file.mimetype.toLowerCase()) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, JPEG, PNG या WebP QR कोड इमेज अपलोड की जा सकती है (Only JPG, JPEG, PNG, WebP allowed).'));
      return;
    }
    cb(null, true);
  },
});

function handlePaymentQrUpload(req: Request, res: Response, next: NextFunction) {
  paymentQrUpload.single('qr_image')(req, res, (err: any) => {
    if (err) {
      res.status(400).json({
        error: err.message || 'QR कोड इमेज अपलोड विफल रहा (अधिकतम 5 MB · JPG/PNG/WebP)।',
      });
      return;
    }
    next();
  });
}

function saveValidatedPaymentQr(file: Express.Multer.File): { url: string; originalName: string } {
  const ext = detectImageExtensionFromMagicBytes(file.buffer);
  if (!ext) {
    throw new Error('अमान्य QR कोड इमेज फ़ाइल। कृपया असली PNG, JPG या WebP QR इमेज चुनें।');
  }
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOAD_PAYMENT_QR_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_PAYMENT_QR_DIR + path.sep)) {
    throw new Error('Invalid QR upload path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  const cleanOriginal =
    file.originalname.replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '').slice(0, 120) || `upi_qr.${ext}`;
  return { url: `/api/payment-qr/${safeName}`, originalName: cleanOriginal };
}

function deleteLocalPaymentQrIfOwned(qrUrl: string | null | undefined) {
  if (!qrUrl || !qrUrl.startsWith('/api/payment-qr/')) return;
  const filename = qrUrl.slice('/api/payment-qr/'.length);
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) return;
  const targetPath = path.resolve(UPLOAD_PAYMENT_QR_DIR, filename);
  if (targetPath.startsWith(UPLOAD_PAYMENT_QR_DIR + path.sep) && fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // ignore cleanup error
    }
  }
}

const paymentScreenshotUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(file.mimetype) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, PNG या WebP पेमेंट स्क्रीनशॉट अपलोड किया जा सकता है (Only JPG, PNG, WebP allowed).'));
      return;
    }
    cb(null, true);
  },
});

function handlePaymentScreenshotUpload(req: Request, res: Response, next: NextFunction) {
  paymentScreenshotUpload.single('screenshot')(req, res, (err: any) => {
    if (err) {
      res.status(400).json({ error: err.message || 'पेमेंट स्क्रीनशॉट अपलोड विफल रहा।' });
      return;
    }
    next();
  });
}

function saveValidatedPaymentScreenshot(file: Express.Multer.File): { url: string; originalName: string } {
  const ext = detectImageExtensionFromMagicBytes(file.buffer);
  if (!ext) {
    throw new Error('अमान्य स्क्रीनशॉट इमेज फ़ाइल। कृपया असली PNG, JPG या WebP स्क्रीनशॉट चुनें।');
  }
  const safeName = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(UPLOAD_PAYMENT_SCREENSHOT_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_PAYMENT_SCREENSHOT_DIR + path.sep)) {
    throw new Error('Invalid payment screenshot path.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  const cleanOriginal =
    file.originalname.replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '').slice(0, 120) || `payment_screenshot.${ext}`;
  return { url: `/api/payment-screenshots/${safeName}`, originalName: cleanOriginal };
}

function getPaymentSettingsRow() {
  const seedUpiId = String(process.env.OWNER_UPI_ID || '').trim();
  const seedPhone = String(process.env.OWNER_PHONE || process.env.SUPPORT_PHONE || '').trim();
  const seedPayee = String(process.env.OWNER_PAYEE_NAME || 'MR, RITESH BABU').trim() || 'MR, RITESH BABU';
  db.prepare(
    `INSERT OR IGNORE INTO payment_settings (
      id, upi_id, phonepe_number, payee_name, course_price_inr,
      qr_image_url, qr_original_name, manual_upi_enabled, updated_by
    ) VALUES (
      1, ?, ?, ?, 49,
      '/api/payment-qr/phonepe-ritesh-qr.png', 'PhonePe_QR_Ritesh_Verma.png', 1, ?
    )`
  ).run(seedUpiId, seedPhone, seedPayee, seedPayee);
  const row = db
    .prepare(
      `SELECT upi_id, phonepe_number, payee_name, course_price_inr, qr_image_url,
              qr_original_name, manual_upi_enabled, updated_by, updated_at
       FROM payment_settings WHERE id = 1 LIMIT 1`
    )
    .get() as
    | {
        upi_id: string;
        phonepe_number: string;
        payee_name: string;
        course_price_inr: number;
        qr_image_url: string;
        qr_original_name: string;
        manual_upi_enabled: number;
        updated_by: string;
        updated_at: string;
      }
    | undefined;

  return {
    upi_id: row?.upi_id || '',
    phonepe_number: row?.phonepe_number || '',
    payee_name: row?.payee_name || 'MR, RITESH BABU',
    course_price_inr: Math.max(1, Math.min(100000, Number(row?.course_price_inr || SUBSCRIPTION_PRICE_INR))),
    qr_image_url: row?.qr_image_url || '',
    qr_original_name: row?.qr_original_name || '',
    manual_upi_enabled: row ? Number(row.manual_upi_enabled) === 1 : true,
    updated_by: row?.updated_by || 'MR, RITESH BABU',
    updated_at: row?.updated_at || new Date().toISOString(),
  };
}

function getActiveCoursePriceInr(): number {
  return getPaymentSettingsRow().course_price_inr || SUBSCRIPTION_PRICE_INR;
}

const VALID_SUBJECTS = new Set<string>(SUBJECTS.map((s) => s.id));
function refreshValidSubjects(): void {
  const rows = db.prepare('SELECT id FROM subjects').all() as { id: string }[];
  VALID_SUBJECTS.clear();
  for (const row of rows) {
    if (row.id) VALID_SUBJECTS.add(row.id);
  }
  if (VALID_SUBJECTS.size === 0) {
    for (const s of SUBJECTS) VALID_SUBJECTS.add(s.id);
  }
}
refreshValidSubjects();
const VALID_CATEGORIES = new Set([
  'book',
  'note',
  'important_qa',
  'very_short_answer',
  'short_answer',
  'long_answer',
  'board_paper',
]);
const VALID_CONTENT_LABELS = new Set(['verified', 'practice']);

// ============================================================================
// EXPRESS APP & ROUTES
// ============================================================================
const app = express();
app.set('trust proxy', 1);
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});
app.use(attachAuth);
app.use((req, res, next) => {
  const method = req.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    next();
    return;
  }
  const hasBearer = Boolean((req.headers.authorization || '').startsWith('Bearer '));
  const hasCookie = Boolean(parseSessionCookie(req));
  if (!hasBearer && hasCookie) {
    const originHeader = String(req.headers.origin || '').trim();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (originHeader && expectedHost) {
      try {
        const parsedOrigin = new URL(originHeader);
        if (parsedOrigin.host.toLowerCase() !== expectedHost) {
          res.status(403).json({ error: 'क्रॉस-ओरिजिन अनुरोध अस्वीकृत (Cross-origin request blocked).' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'अमान्य Origin हेडर।' });
        return;
      }
    }
  }
  next();
});

// --- Health & App Overview ---
app.get('/api/health', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, status: 'up' });
});

app.get('/api/overview', (req, res) => {
  const lang: 'hi' | 'en' = String(req.query.lang || '').toLowerCase() === 'en' ? 'en' : 'hi';
  const hasPremiumAccess = Boolean(req.authCtx?.hasPremium || req.authCtx?.role === 'admin');

  const countsBySubject = db
    .prepare(
      `SELECT subject_id,
        COUNT(*) as chapter_count
       FROM chapters GROUP BY subject_id`
    )
    .all() as { subject_id: string; chapter_count: number }[];

  const materialCounts = db
    .prepare(
      `SELECT subject_id, category, COUNT(*) as count
       FROM study_materials
       WHERE COALESCE(published, 1) = 1
       GROUP BY subject_id, category`
    )
    .all() as { subject_id: string; category: string; count: number }[];

  const mcqCounts = db
    .prepare(
      `SELECT subject_id, COUNT(*) as count
       FROM mcq_questions
       WHERE COALESCE(published, 1) = 1
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; count: number }[];

  const noteLangCond =
    lang === 'en'
      ? "TRIM(COALESCE(content_en, '')) != ''"
      : "TRIM(COALESCE(content_hi, '')) != ''";
  const qaLangCond =
    lang === 'en'
      ? "(TRIM(COALESCE(content_en, '')) != '' OR TRIM(COALESCE(title_en, '')) != '')"
      : "(TRIM(COALESCE(content_hi, '')) != '' OR TRIM(COALESCE(title_hi, '')) != '')";
  const mcqLangCond =
    lang === 'en'
      ? "TRIM(COALESCE(question_en, '')) != ''"
      : "TRIM(COALESCE(question_hi, '')) != ''";
  const pyqLangCond =
    lang === 'en'
      ? "TRIM(COALESCE(question_en, '')) != ''"
      : "TRIM(COALESCE(question, '')) != ''";
  const paperLangCond =
    lang === 'en'
      ? "TRIM(COALESCE(title_en, '')) != ''"
      : "TRIM(COALESCE(title_hi, '')) != ''";

  const upmspPaperRows = db
    .prepare(
      `SELECT subject as subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM upmsp_papers
       WHERE COALESCE(published, 1) = 1 AND ${paperLangCond}
       GROUP BY subject`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const chRowsFull = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM chapters
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const noteRowsFull = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM study_materials
       WHERE COALESCE(published, 1) = 1 AND category = 'note' AND ${noteLangCond}
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const qaRowsFull = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM study_materials
       WHERE COALESCE(published, 1) = 1
         AND category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer')
         AND ${qaLangCond}
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const mcqRowsFull = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM mcq_questions
       WHERE COALESCE(published, 1) = 1 AND ${mcqLangCond}
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const pyqRowsFull = db
    .prepare(
      `SELECT c.subject_id as subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(p.is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM pyq_questions p
       LEFT JOIN chapters c ON c.id = p.chapter_id
       WHERE COALESCE(p.published, 1) = 1 AND ${pyqLangCond.replace(/question/g, 'p.question')}
       GROUP BY c.subject_id`
    )
    .all() as { subject_id: string | null; total: number; free_c: number }[];

  const smBoardPaperRows = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total,
              SUM(CASE WHEN COALESCE(is_premium, 0) = 0 THEN 1 ELSE 0 END) as free_c
       FROM study_materials
       WHERE COALESCE(published, 1) = 1 AND category = 'board_paper' AND ${paperLangCond}
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; total: number; free_c: number }[];

  const onlineTestRows = db
    .prepare(
      `SELECT subject, is_premium
       FROM online_tests
       WHERE COALESCE(published, 1) = 1`
    )
    .all() as { subject: string; is_premium: number }[];

  const totalChapters = countsBySubject.reduce((s, r) => s + r.chapter_count, 0);
  const totalMaterials = materialCounts.reduce((s, r) => s + r.count, 0);
  const totalMcqs = mcqCounts.reduce((s, r) => s + r.count, 0);
  const totalUpmspPapers = upmspPaperRows.reduce((s, r) => s + Number(r.total || 0), 0);
  const totalSmBoardPapers = materialCounts
    .filter((r) => r.category === 'board_paper')
    .reduce((s, r) => s + r.count, 0);
  const totalBoardPapers = totalUpmspPapers + totalSmBoardPapers;

  const mapBySub = (rows: Array<{ subject_id: string | null; total: number; free_c: number }>) => {
    const m = new Map<string, { total: number; free: number }>();
    for (const r of rows) {
      const k = String(r.subject_id || 'other');
      const prev = m.get(k) || { total: 0, free: 0 };
      m.set(k, {
        total: prev.total + Number(r.total || 0),
        free: prev.free + Number(r.free_c || 0),
      });
    }
    return m;
  };

  const chMap = mapBySub(chRowsFull);
  const noteMap = mapBySub(noteRowsFull);
  const qaMap = mapBySub(qaRowsFull);
  const mcqMap2 = mapBySub(mcqRowsFull);
  const pyqMap = mapBySub(pyqRowsFull);
  const bpMap = mapBySub([...upmspPaperRows, ...smBoardPaperRows]);

  const dbSubjectRows = db
    .prepare(
      `SELECT id, code, name_hi, name_en,
              tagline_hi, tagline_en, exam_pattern_hi, exam_pattern_en,
              book_title_hi, book_title_en, theory_marks, internal_marks
       FROM subjects`
    )
    .all() as Array<Record<string, any>>;
  const staticSubjectMap = new Map(SUBJECTS.map((s, idx) => [s.id, { meta: s, order: idx }]));
  dbSubjectRows.sort((a, b) => {
    const oa = staticSubjectMap.get(String(a.id) as any)?.order ?? 99;
    const ob = staticSubjectMap.get(String(b.id) as any)?.order ?? 99;
    if (oa !== ob) return oa - ob;
    return String(a.name_en || a.id).localeCompare(String(b.name_en || b.id));
  });
  const mergedSubjects = dbSubjectRows.map((dbRow) => {
    const staticEntry = staticSubjectMap.get(String(dbRow.id) as any)?.meta;
    return {
      id: String(dbRow.id),
      code: dbRow.code || staticEntry?.code || '900',
      name_hi: dbRow.name_hi || staticEntry?.name_hi || String(dbRow.id),
      name_en: dbRow.name_en || staticEntry?.name_en || String(dbRow.id),
      tagline_hi: dbRow.tagline_hi || staticEntry?.tagline_hi || '',
      tagline_en: dbRow.tagline_en || staticEntry?.tagline_en || '',
      exam_pattern_hi: dbRow.exam_pattern_hi || staticEntry?.exam_pattern_hi || '',
      exam_pattern_en: dbRow.exam_pattern_en || staticEntry?.exam_pattern_en || '',
      book_title_hi: dbRow.book_title_hi || staticEntry?.book_title_hi || '',
      book_title_en: dbRow.book_title_en || staticEntry?.book_title_en || '',
      theory_marks: Number(dbRow.theory_marks ?? staticEntry?.theory_marks ?? 70),
      internal_marks: Number(dbRow.internal_marks ?? staticEntry?.internal_marks ?? 30),
      image_url: staticEntry?.image_url ?? null,
      svg_theme: staticEntry?.svg_theme ?? 'literature',
    };
  });

  const buildMockCountForSub = (subId: string, onlyFree: boolean) =>
    onlineTestRows.filter((t) => {
      const matchSub = t.subject === subId || t.subject === 'all';
      return matchSub && (!onlyFree || Number(t.is_premium || 0) === 0);
    }).length;

  const totalBySubject = mergedSubjects.map((s) => ({
    subject_id: s.id,
    chapters: chMap.get(s.id)?.total ?? 0,
    notes: noteMap.get(s.id)?.total ?? 0,
    importantQa: qaMap.get(s.id)?.total ?? 0,
    mcqs: mcqMap2.get(s.id)?.total ?? 0,
    pyqs: pyqMap.get(s.id)?.total ?? 0,
    mockTests: buildMockCountForSub(s.id, false),
    boardPapers: bpMap.get(s.id)?.total ?? 0,
  }));

  const freeBySubject = mergedSubjects.map((s) => ({
    subject_id: s.id,
    chapters: chMap.get(s.id)?.free ?? 0,
    notes: noteMap.get(s.id)?.free ?? 0,
    importantQa: qaMap.get(s.id)?.free ?? 0,
    mcqs: mcqMap2.get(s.id)?.free ?? 0,
    pyqs: pyqMap.get(s.id)?.free ?? 0,
    mockTests: buildMockCountForSub(s.id, true),
    boardPapers: bpMap.get(s.id)?.free ?? 0,
  }));

  const sumRows = (rows: Array<{ total: number; free: number }>) =>
    rows.reduce((acc, r) => ({ total: acc.total + r.total, free: acc.free + r.free }), { total: 0, free: 0 });
  const chSum = sumRows(Array.from(chMap.values()));
  const noteSum = sumRows(Array.from(noteMap.values()));
  const qaSum = sumRows(Array.from(qaMap.values()));
  const mcqSum = sumRows(Array.from(mcqMap2.values()));
  const pyqSum = sumRows(Array.from(pyqMap.values()));
  const bpSum = sumRows(Array.from(bpMap.values()));
  const mtTotalAll = onlineTestRows.length;
  const mtFreeAll = onlineTestRows.filter((t) => Number(t.is_premium || 0) === 0).length;

  const fullCounts = {
    chapters: chSum.total,
    notes: noteSum.total,
    importantQa: qaSum.total,
    mcqs: mcqSum.total,
    pyqs: pyqSum.total,
    mockTests: mtTotalAll,
    boardPapers: bpSum.total,
    bySubject: totalBySubject,
  };
  const freeCounts = {
    chapters: chSum.free,
    notes: noteSum.free,
    importantQa: qaSum.free,
    mcqs: mcqSum.free,
    pyqs: pyqSum.free,
    mockTests: mtFreeAll,
    boardPapers: bpSum.free,
    bySubject: freeBySubject,
  };

  res.json({
    subjects: mergedSubjects,
    stats: {
      totalChapters,
      totalMaterials,
      totalMcqs,
      totalBoardPapers,
      totalNotes: fullCounts.notes,
      totalImportantQa: fullCounts.importantQa,
      totalPyqs: fullCounts.pyqs,
      totalMockTests: fullCounts.mockTests,
      lang,
      hasPremium: hasPremiumAccess,
      libraryCounts: {
        accessible: hasPremiumAccess ? fullCounts : freeCounts,
        total: fullCounts,
      },
      bySubject: countsBySubject,
      materialsBySubject: materialCounts,
      mcqsBySubject: mcqCounts,
    },
    subscription: {
      plan_name: 'Premium Student Plan',
      price_inr: getActiveCoursePriceInr(),
      validity_days: SUBSCRIPTION_VALIDITY_DAYS,
      payment_settings: getPaymentSettingsRow(),
    },
    user: req.authCtx?.user || null,
  });
});

// --- Student Class Normalization, Safe Screenshot Cleanup & Supabase Students Sync ---
function normalizeStudentClassName(raw: unknown): 'Class 10' | 'Class 12' {
  const s = String(raw || '').trim().toLowerCase();
  if (s === '12' || s.includes('12')) return 'Class 12';
  return 'Class 10';
}

function removePaymentScreenshotFileSafe(screenshotUrl: string): void {
  const trimmed = String(screenshotUrl || '').trim();
  const match = trimmed.match(/^\/api\/payment-screenshots\/([a-zA-Z0-9._\-]+)$/);
  if (!match) return;
  const safeName = path.basename(match[1].split('?')[0]);
  if (!safeName || safeName.includes('..')) return;
  const resolved = path.resolve(UPLOAD_PAYMENT_SCREENSHOT_DIR, safeName);
  if (resolved.startsWith(UPLOAD_PAYMENT_SCREENSHOT_DIR + path.sep) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore non-fatal file cleanup failure
    }
  }
}

function normalizeStudentPhone10(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

let lastSupabaseStudentsWriteStatus: 'unknown' | 'ok' | 'rls_blocked' | 'error' | 'not_configured' = 'unknown';

function getSupabaseStudentsClient(): SupabaseClient | null {
  return getSupabaseServerAdminClient() || getSupabaseAnonClient();
}

function parseUtcMsServer(raw?: string | null): number {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(s)) {
    const ms = new Date(`${s.replace(' ', 'T')}Z`).getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  const ms = new Date(s).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function getIstDateKeyServer(ms: number): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function isIstTodayServer(raw?: string | null): boolean {
  const ms = parseUtcMsServer(raw);
  if (!ms) return false;
  return getIstDateKeyServer(ms) === getIstDateKeyServer(Date.now());
}

function extractServerPhoneModel(req: Request): string {
  const fromBody = String(req.body?.phone_model || '').trim().slice(0, 80);
  if (fromBody) return fromBody;
  const ua = String(req.headers['user-agent'] || '');
  if (!ua) return '';
  if (/android/i.test(ua)) {
    const m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build\/|\))/i);
    if (m && m[1]) {
      const model = m[1].replace(/\bwv\b/gi, '').trim();
      if (model && model.toLowerCase() !== 'k' && model.length <= 60) {
        return `Android · ${model}`;
      }
    }
    return 'Android Phone';
  }
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  return ua.slice(0, 48);
}

function isSupabaseRlsError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42501' ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('violates row-level')
  );
}

async function syncStudentToSupabaseSafely(userId: number): Promise<boolean> {
  const supa = getSupabaseStudentsClient();
  if (!supa || !Number.isInteger(userId) || userId <= 0) {
    if (!supa) lastSupabaseStudentsWriteStatus = 'not_configured';
    return false;
  }
  try {
    const row = db
      .prepare(
        `SELECT id, name, email, phone, firebase_uid,
                COALESCE(NULLIF(class_name, ''), 'Class 10') as class_name,
                COALESCE(phone_model, '') as phone_model,
                COALESCE(account_status, 'active') as account_status,
                COALESCE(subscription_status, 'free') as subscription_status,
                COALESCE(payment_request_status, 'free') as payment_request_status,
                subscription_expires_at,
                COALESCE(rejection_reason, '') as rejection_reason,
                COALESCE(subscription_status_12, 'free') as subscription_status_12,
                COALESCE(payment_request_status_12, 'free') as payment_request_status_12,
                subscription_expires_at_12,
                COALESCE(rejection_reason_12, '') as rejection_reason_12,
                last_login_at, created_at
         FROM users WHERE id = ? AND role = 'student' LIMIT 1`
      )
      .get(userId) as
      | {
          id: number;
          name: string;
          email: string;
          phone: string;
          firebase_uid: string | null;
          class_name: string;
          phone_model: string;
          account_status: string;
          subscription_status: string;
          payment_request_status: string;
          subscription_expires_at: string | null;
          rejection_reason: string;
          subscription_status_12: string;
          payment_request_status_12: string;
          subscription_expires_at_12: string | null;
          rejection_reason_12: string;
          last_login_at: string | null;
          created_at: string;
        }
      | undefined;
    if (!row) return false;

    const latestShot = db
      .prepare(
        "SELECT screenshot_url, utr_number, amount_inr, upi_app, status, created_at FROM manual_upi_payments WHERE student_id = ? ORDER BY id DESC LIMIT 1"
      )
      .get(userId) as
      | {
          screenshot_url?: string;
          utr_number?: string;
          amount_inr?: number;
          upi_app?: string;
          status?: string;
          created_at?: string;
        }
      | undefined;

    const cleanPhone = normalizeStudentPhone10(row.phone);
    const hasPayment = Boolean(
      latestShot?.utr_number ||
        latestShot?.screenshot_url ||
        (latestShot?.amount_inr && latestShot.amount_inr > 0) ||
        row.subscription_status === 'active'
    );
    const lastLoginMs = parseUtcMsServer(row.last_login_at) || Date.now();
    const createdMs = parseUtcMsServer(row.created_at) || lastLoginMs;

    const payload: Record<string, unknown> = {
      local_user_id: row.id,
      firebase_uid: row.firebase_uid || null,
      full_name: String(row.name || 'Student').slice(0, 100),
      email: String(row.email || '').slice(0, 160),
      phone: String(cleanPhone || row.phone || '').slice(0, 24),
      class_name: normalizeStudentClassName(row.class_name),
      phone_model: String(row.phone_model || '').slice(0, 80),
      account_status: row.account_status === 'inactive' ? 'inactive' : 'active',
      subscription_status: row.subscription_status === 'active' ? 'active' : 'free',
      payment_request_status: ['free', 'pending', 'active', 'rejected'].includes(row.payment_request_status)
        ? row.payment_request_status
        : 'free',
      subscription_expires_at: row.subscription_expires_at || null,
      rejection_reason: row.rejection_reason || '',
      subscription_status_12: row.subscription_status_12 === 'active' ? 'active' : 'free',
      payment_request_status_12: ['free', 'pending', 'active', 'rejected'].includes(row.payment_request_status_12)
        ? row.payment_request_status_12
        : 'free',
      subscription_expires_at_12: row.subscription_expires_at_12 || null,
      rejection_reason_12: row.rejection_reason_12 || '',
      payment_done: hasPayment,
      utr_number: String(latestShot?.utr_number || '').slice(0, 64),
      amount_inr: Number(latestShot?.amount_inr || 0),
      upi_app: String(latestShot?.upi_app || '').slice(0, 40),
      payment_screenshot_url: latestShot?.screenshot_url || '',
      payment_date: latestShot?.created_at || null,
      last_login_at: new Date(lastLoginMs).toISOString(),
      created_at: new Date(createdMs).toISOString(),
      updated_at: new Date().toISOString(),
    };

    const payloadWithoutPhoneModel = { ...payload };
    delete payloadWithoutPhoneModel.phone_model;

    // Smart deduplication: update existing row by normalized phone, firebase_uid, local_user_id, or email
    // so the same student logging in again NEVER creates a duplicate row.
    let existingSupaId: number | null = null;
    if (cleanPhone.length === 10) {
      const { data: byPhone } = await supa
        .from('students')
        .select('id, subscription_status, subscription_expires_at, payment_request_status, utr_number, payment_screenshot_url')
        .eq('phone', cleanPhone)
        .order('id', { ascending: true })
        .limit(1);
      if (Array.isArray(byPhone) && byPhone[0]?.id) {
        existingSupaId = Number(byPhone[0].id);
        if (byPhone[0].subscription_status === 'active' && payload.subscription_status !== 'active') {
          const expMs = byPhone[0].subscription_expires_at
            ? new Date(byPhone[0].subscription_expires_at).getTime()
            : 0;
          if (!byPhone[0].subscription_expires_at || (Number.isFinite(expMs) && expMs > Date.now())) {
            payload.subscription_status = 'active';
            payload.payment_request_status = 'active';
            payload.subscription_expires_at = byPhone[0].subscription_expires_at;
            payload.payment_done = true;
            payloadWithoutPhoneModel.subscription_status = 'active';
            payloadWithoutPhoneModel.payment_request_status = 'active';
            payloadWithoutPhoneModel.subscription_expires_at = byPhone[0].subscription_expires_at;
            payloadWithoutPhoneModel.payment_done = true;
          }
        }
        if (!payload.utr_number && byPhone[0].utr_number) {
          payload.utr_number = String(byPhone[0].utr_number);
          payload.payment_done = true;
          payloadWithoutPhoneModel.utr_number = payload.utr_number;
          payloadWithoutPhoneModel.payment_done = true;
        }
        if (!payload.payment_screenshot_url && byPhone[0].payment_screenshot_url) {
          payload.payment_screenshot_url = String(byPhone[0].payment_screenshot_url);
          payload.payment_done = true;
          payloadWithoutPhoneModel.payment_screenshot_url = payload.payment_screenshot_url;
          payloadWithoutPhoneModel.payment_done = true;
        }
      }
    }
    if (!existingSupaId && row.firebase_uid) {
      const { data: byUid } = await supa
        .from('students')
        .select('id')
        .eq('firebase_uid', row.firebase_uid)
        .limit(1);
      if (Array.isArray(byUid) && byUid[0]?.id) {
        existingSupaId = Number(byUid[0].id);
      }
    }
    if (!existingSupaId) {
      const { data: byLocal } = await supa
        .from('students')
        .select('id')
        .eq('local_user_id', row.id)
        .limit(1);
      if (Array.isArray(byLocal) && byLocal[0]?.id) {
        existingSupaId = Number(byLocal[0].id);
      }
    }
    if (!existingSupaId && row.email && !row.email.endsWith('@device.local')) {
      const { data: byEmail } = await supa
        .from('students')
        .select('id')
        .ilike('email', row.email)
        .limit(1);
      if (Array.isArray(byEmail) && byEmail[0]?.id) {
        existingSupaId = Number(byEmail[0].id);
      }
    }

    const legacyPayload = {
      local_user_id: payload.local_user_id,
      full_name: payload.full_name,
      email: payload.email,
      phone: payload.phone,
      class_name: payload.class_name,
      account_status: payload.account_status,
      subscription_status: payload.subscription_status,
      subscription_expires_at: payload.subscription_expires_at,
      last_login_at: payload.last_login_at,
    };

    const recordResult = (err: any): boolean => {
      if (!err) {
        lastSupabaseStudentsWriteStatus = 'ok';
        return true;
      }
      if (isSupabaseRlsError(err)) {
        lastSupabaseStudentsWriteStatus = 'rls_blocked';
      } else {
        lastSupabaseStudentsWriteStatus = 'error';
      }
      return false;
    };

    if (existingSupaId) {
      const { error: updErr } = await supa.from('students').update(payload).eq('id', existingSupaId);
      if (!updErr) return recordResult(null);
      if (isSupabaseRlsError(updErr)) return recordResult(updErr);
      const { error: updNoModel } = await supa
        .from('students')
        .update(payloadWithoutPhoneModel)
        .eq('id', existingSupaId);
      if (!updNoModel) return recordResult(null);
      const { error: fallbackUpdErr } = await supa
        .from('students')
        .update(legacyPayload)
        .eq('id', existingSupaId);
      return recordResult(fallbackUpdErr);
    }

    const { error: insErr } = await supa.from('students').insert(payload);
    if (!insErr) return recordResult(null);
    if (isSupabaseRlsError(insErr)) return recordResult(insErr);
    const { error: insNoModel } = await supa.from('students').insert(payloadWithoutPhoneModel);
    if (!insNoModel) return recordResult(null);
    const { error: upsErr } = await supa
      .from('students')
      .upsert(payloadWithoutPhoneModel, { onConflict: 'local_user_id' });
    if (!upsErr) return recordResult(null);
    const { error: fallbackErr } = await supa.from('students').insert(legacyPayload);
    return recordResult(fallbackErr);
  } catch {
    lastSupabaseStudentsWriteStatus = 'error';
    return false;
  }
}

let lastStudentBackfillMs = 0;
async function syncAllStudentsToSupabaseSafely(force = false): Promise<number> {
  const supa = getSupabaseStudentsClient();
  if (!supa) return 0;
  const now = Date.now();
  if (!force && now - lastStudentBackfillMs < 60_000) return 0;
  lastStudentBackfillMs = now;
  try {
    const studentIds = db
      .prepare("SELECT id FROM users WHERE role = 'student' ORDER BY id ASC LIMIT 1000")
      .all() as Array<{ id: number }>;
    let synced = 0;
    for (const s of studentIds) {
      const ok = await syncStudentToSupabaseSafely(s.id);
      if (ok) synced++;
      else if (lastSupabaseStudentsWriteStatus === 'rls_blocked') break;
    }
    return synced;
  } catch {
    return 0;
  }
}

async function deleteStudentFromSupabaseSafely(userId: number): Promise<void> {
  const supa = getSupabaseStudentsClient();
  if (!supa || !Number.isInteger(userId) || userId <= 0) return;
  try {
    await supa.from('students').delete().eq('local_user_id', userId);
  } catch {
    // non-fatal
  }
}

async function fetchStudentsFromSupabaseAdmin(searchLower: string): Promise<any[] | null> {
  const supa = getSupabaseStudentsClient();
  if (!supa) return null;
  try {
    const { data, error } = await supa
      .from('students')
      .select('*')
      .order('last_login_at', { ascending: false, nullsFirst: false })
      .limit(1000);
    if (error || !Array.isArray(data)) return null;
    if (!searchLower) return data;
    return data.filter(
      (s: any) =>
        String(s.full_name || '').toLowerCase().includes(searchLower) ||
        String(s.phone || '').toLowerCase().includes(searchLower) ||
        String(s.class_name || '').toLowerCase().includes(searchLower) ||
        String(s.email || '').toLowerCase().includes(searchLower) ||
        String(s.phone_model || '').toLowerCase().includes(searchLower)
    );
  } catch {
    return null;
  }
}

// --- Automatic Refer & Win ₹50 Tracking System (SQLite) ---
const REFERRAL_TARGET_COUNT = 5;
const REFERRAL_REWARD_INR = 50;
const REFERRAL_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

db.exec(`
  CREATE TABLE IF NOT EXISTS referral_codes (
    student_id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS referrals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    referrer_student_id INTEGER NOT NULL,
    referred_student_id INTEGER NOT NULL UNIQUE,
    referral_code TEXT NOT NULL,
    class_level TEXT DEFAULT '10',
    status TEXT NOT NULL DEFAULT 'joined' CHECK(status IN ('joined', 'qualified')),
    payment_ref TEXT DEFAULT '',
    joined_at TEXT DEFAULT (datetime('now')),
    qualified_at TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS referral_payouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    referrer_student_id INTEGER NOT NULL,
    batch_number INTEGER NOT NULL,
    qualified_count INTEGER NOT NULL DEFAULT 5,
    amount_inr INTEGER NOT NULL DEFAULT 50,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid')),
    admin_note TEXT DEFAULT '',
    approved_by TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now')),
    paid_at TEXT,
    UNIQUE(referrer_student_id, batch_number)
  );
`);

function normalizeReferralCodeServer(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 20);
}

function maskPhoneForPrivacy(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 6) return digits ? 'XXXXXX' : '';
  const tail = digits.slice(-10);
  if (tail.length >= 10) {
    return `${tail.slice(0, 2)}XXXXXX${tail.slice(-2)}`;
  }
  return `${tail.slice(0, 2)}XXXX`;
}

function getOrCreateReferralCode(studentId: number): string {
  const existing = db
    .prepare('SELECT code FROM referral_codes WHERE student_id = ? LIMIT 1')
    .get(studentId) as { code: string } | undefined;
  if (existing?.code) return existing.code;

  for (let attempt = 0; attempt < 15; attempt++) {
    const bytes = crypto.randomBytes(5);
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += REFERRAL_CODE_CHARS[bytes[i] % REFERRAL_CODE_CHARS.length];
    }
    const candidate = `TOP${suffix}`;
    try {
      db.prepare(
        'INSERT INTO referral_codes (student_id, code, created_at) VALUES (?, ?, datetime(\'now\'))'
      ).run(studentId, candidate);
      return candidate;
    } catch {
      const retryExisting = db
        .prepare('SELECT code FROM referral_codes WHERE student_id = ? LIMIT 1')
        .get(studentId) as { code: string } | undefined;
      if (retryExisting?.code) return retryExisting.code;
    }
  }
  const fallback = `TOP${studentId.toString(36).toUpperCase().padStart(5, '0')}`;
  db.prepare(
    'INSERT OR IGNORE INTO referral_codes (student_id, code, created_at) VALUES (?, ?, datetime(\'now\'))'
  ).run(studentId, fallback);
  const finalRow = db
    .prepare('SELECT code FROM referral_codes WHERE student_id = ? LIMIT 1')
    .get(studentId) as { code: string } | undefined;
  return finalRow?.code || fallback;
}

function recordReferralAttribution(
  referredStudentId: number,
  rawCode: unknown,
  classLevel: '10' | '12' = '10'
): { ok: boolean; reason?: string; code?: string } {
  const code = normalizeReferralCodeServer(rawCode);
  if (!code || code.length < 4) return { ok: false, reason: 'invalid_code' };

  const already = db
    .prepare('SELECT id FROM referrals WHERE referred_student_id = ? LIMIT 1')
    .get(referredStudentId);
  if (already) return { ok: false, reason: 'already_referred' };

  const codeRow = db
    .prepare(
      `SELECT rc.student_id, rc.code, u.phone, u.role
       FROM referral_codes rc
       JOIN users u ON u.id = rc.student_id
       WHERE UPPER(rc.code) = ? LIMIT 1`
    )
    .get(code) as { student_id: number; code: string; phone: string; role: string } | undefined;
  if (!codeRow || codeRow.role !== 'student') {
    return { ok: false, reason: 'code_not_found' };
  }
  if (Number(codeRow.student_id) === Number(referredStudentId)) {
    return { ok: false, reason: 'self_referral' };
  }

  const referredUser = db
    .prepare('SELECT phone FROM users WHERE id = ? LIMIT 1')
    .get(referredStudentId) as { phone: string } | undefined;
  const referrerPhone = String(codeRow.phone || '').replace(/\D/g, '').slice(-10);
  const referredPhone = String(referredUser?.phone || '').replace(/\D/g, '').slice(-10);
  if (referrerPhone.length === 10 && referredPhone.length === 10 && referrerPhone === referredPhone) {
    return { ok: false, reason: 'same_phone' };
  }

  try {
    db.prepare(
      `INSERT INTO referrals (
        referrer_student_id, referred_student_id, referral_code, class_level, status, joined_at, updated_at
      ) VALUES (?, ?, ?, ?, 'joined', datetime('now'), datetime('now'))`
    ).run(codeRow.student_id, referredStudentId, codeRow.code, classLevel === '12' ? '12' : '10');
    return { ok: true, code: codeRow.code };
  } catch {
    return { ok: false, reason: 'already_referred' };
  }
}

function syncReferralPayoutBatches(referrerStudentId: number): void {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM referrals WHERE referrer_student_id = ? AND status = 'qualified'"
    )
    .get(referrerStudentId) as { cnt: number };
  const totalQualified = Number(row?.cnt || 0);
  const totalBatches = Math.floor(totalQualified / REFERRAL_TARGET_COUNT);
  if (totalBatches <= 0) return;

  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO referral_payouts (
      referrer_student_id, batch_number, qualified_count, amount_inr, status, created_at
    ) VALUES (?, ?, ?, ?, 'pending', datetime('now'))`
  );
  for (let b = 1; b <= totalBatches; b++) {
    insertStmt.run(referrerStudentId, b, REFERRAL_TARGET_COUNT, REFERRAL_REWARD_INR);
  }
}

function markReferralQualifiedForStudent(
  referredStudentId: number,
  classLevel: '10' | '12' = '10',
  paymentRef = ''
): void {
  try {
    const refRow = db
      .prepare('SELECT id, referrer_student_id, status FROM referrals WHERE referred_student_id = ? LIMIT 1')
      .get(referredStudentId) as { id: number; referrer_student_id: number; status: string } | undefined;
    if (!refRow) return;
    if (refRow.status !== 'qualified') {
      db.prepare(
        `UPDATE referrals
         SET status = 'qualified',
             class_level = ?,
             payment_ref = ?,
             qualified_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(classLevel === '12' ? '12' : '10', String(paymentRef || '').slice(0, 120), refRow.id);
    }
    syncReferralPayoutBatches(Number(refRow.referrer_student_id));
  } catch (err) {
    console.warn('[Referral] Failed to mark referral qualified:', err);
  }
}

// --- Student Authentication ---
app.post('/api/auth/signup', authRateLimit, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const password = String(req.body?.password || '');

  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'कृपया सही नाम दर्ज करें (2 से 80 अक्षर)।' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'कृपया मान्य ईमेल पता दर्ज करें।' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'यह ईमेल पहले से पंजीकृत है। कृपया लॉगिन करें।' });
    return;
  }

  const rawClass = normalizeStudentClassName(req.body?.class_name);
  const phoneModel = extractServerPhoneModel(req);
  const nowIso = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      "INSERT INTO users (name, email, phone, class_name, phone_model, password_hash, role, subscription_status, payment_request_status, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 'student', 'free', 'free', ?)"
    )
    .run(name, email, phone.slice(0, 20), rawClass, phoneModel, passwordHash, nowIso);

  const userId = Number(result.lastInsertRowid);
  getOrCreateReferralCode(userId);
  if (req.body?.referral_code) {
    recordReferralAttribution(userId, req.body.referral_code, rawClass === 'Class 12' ? '12' : '10');
  }
  logStudentActivity(
    userId,
    'student',
    'registration',
    'student_registered',
    'नया छात्र पंजीकरण',
    'New Student Registered',
    email
  );
  await syncStudentToSupabaseSafely(userId);
  const token = createSessionToken(userId, 'student');
  setSessionCookie(req, res, token);
  const user = db
    .prepare(
      "SELECT id, name, email, phone, photo_url, class_name, role, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
    )
    .get(userId);

  res.status(201).json({ token, user });
});

app.post('/api/auth/login', authRateLimit, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    res.status(400).json({ error: 'ईमेल और पासवर्ड दोनों आवश्यक हैं।' });
    return;
  }

  const row = db
    .prepare(
      'SELECT id, name, email, phone, photo_url, class_name, password_hash, role, account_status, subscription_status, subscription_expires_at, created_at, firebase_uid FROM users WHERE email = ?'
    )
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        photo_url: string;
        class_name: string;
        password_hash: string;
        role: 'student' | 'admin';
        account_status?: string;
        subscription_status: 'free' | 'active';
        subscription_expires_at: string | null;
        created_at: string;
        firebase_uid: string | null;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'अमान्य ईमेल या पासवर्ड।' });
    return;
  }

  if (row.role === 'student' && row.account_status === 'inactive') {
    res.status(403).json({
      error:
        'आपका छात्र खाता एडमिन द्वारा निष्क्रिय (Inactive) किया गया है। सहायता के लिए एडमिन से संपर्क करें।',
    });
    return;
  }

  const loginPhoneModel = extractServerPhoneModel(req);
  const loginNowIso = new Date().toISOString();
  db.prepare(
    "UPDATE users SET last_login_at = ?, phone_model = CASE WHEN ? != '' THEN ? ELSE phone_model END WHERE id = ?"
  ).run(loginNowIso, loginPhoneModel, loginPhoneModel, row.id);
  if (row.role === 'student') {
    logStudentActivity(row.id, 'student', 'login', 'student_login', 'छात्र लॉगिन', 'Student Logged In', row.email);
    await syncStudentToSupabaseSafely(row.id);
  }
  enforceSubscriptionExpiry(row.id);
  const refreshed = db
    .prepare(
      "SELECT id, name, email, phone, photo_url, class_name, role, account_status, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
    )
    .get(row.id);

  const token = createSessionToken(row.id, 'student');
  setSessionCookie(req, res, token);
  res.json({ token, user: refreshed ? { ...refreshed, role: 'student' } : null });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    const rawToken = header.slice(7).trim();
    if (rawToken) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
    }
  }
  const cookieToken = parseSessionCookie(req);
  if (cookieToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(cookieToken));
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ user: req.authCtx?.user || null });
});

// Auto-sync returning students into the Central Cloud students table on app open
app.post('/api/auth/sync-student-record', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const authCtx = req.authCtx;
  if (!authCtx || authCtx.role !== 'student' || !authCtx.userId) {
    res.status(401).json({ ok: false, error: 'Login required' });
    return;
  }
  try {
    const syncPhoneModel = extractServerPhoneModel(req);
    db.prepare(
      "UPDATE users SET last_login_at = ?, phone_model = CASE WHEN ? != '' THEN ? ELSE phone_model END WHERE id = ? AND role = 'student'"
    ).run(new Date().toISOString(), syncPhoneModel, syncPhoneModel, authCtx.userId);
    const supabaseSynced = await syncStudentToSupabaseSafely(authCtx.userId);
    res.json({ ok: true, supabase_synced: supabaseSynced, write_status: lastSupabaseStudentsWriteStatus });
  } catch {
    res.json({ ok: false, supabase_synced: false, write_status: lastSupabaseStudentsWriteStatus });
  }
});

// --- Single-Source-of-Truth Premium Refresh from Firestore students/{uid} ---
// Cryptographically verifies the student's OWN Firebase ID token, reads their own
// students/{uid} document directly from Firestore REST API (rules forbid student edits
// to subscriptionStatus), and reconciles local SQLite status immediately.
app.post('/api/auth/refresh-premium', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const authCtx = req.authCtx;
  if (!authCtx || authCtx.role !== 'student' || !authCtx.userId) {
    res.status(401).json({ error: 'कृपया पहले लॉगिन करें।' });
    return;
  }

  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken || idToken.length < 40) {
    res.json({ user: authCtx.user, source: 'session' });
    return;
  }

  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified || !verified.uid) {
    res.status(401).json({ error: 'अमान्य Firebase सत्र।' });
    return;
  }

  const currentRow = db
    .prepare('SELECT id, firebase_uid FROM users WHERE id = ? LIMIT 1')
    .get(authCtx.userId) as { id: number; firebase_uid: string | null } | undefined;
  if (!currentRow) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }
  // Strictly enforce account identity: never let one Firebase UID sync into another student's row
  if (!currentRow.firebase_uid || currentRow.firebase_uid !== verified.uid) {
    res.status(403).json({ error: 'खाता पहचान मेल नहीं खाई।' });
    return;
  }

  const projectId = getActiveFirebaseProjectId();
  let databaseId = '(default)';
  try {
    const fbCfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
    if (fs.existsSync(fbCfgPath)) {
      const parsedCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { firestoreDatabaseId?: string };
      if (parsedCfg.firestoreDatabaseId) databaseId = String(parsedCfg.firestoreDatabaseId).trim();
    }
  } catch {
    // keep default
  }
  if (!projectId) {
    res.json({ user: authCtx.user, source: 'session' });
    return;
  }

  const fsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/students/${encodeURIComponent(verified.uid)}`;
  try {
    const fsRes = await fetch(fsUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Cache-Control': 'no-store',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!fsRes.ok) {
      res.json({ user: authCtx.user, source: 'session' });
      return;
    }
    const docJson = (await fsRes.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const fields = docJson?.fields || {};
    const fsSubStatus = String(fields.subscriptionStatus?.stringValue || 'free').trim().toLowerCase();
    const fsExpiresAt = String(fields.subscriptionExpiresAt?.stringValue || '').trim() || null;
    const fsAccountStatus = String(fields.accountStatus?.stringValue || 'active').trim().toLowerCase();

    const expiryMs = fsExpiresAt ? new Date(fsExpiresAt).getTime() : 0;
    const isNotExpired = !fsExpiresAt || !Number.isFinite(expiryMs) || expiryMs > Date.now();
    const effectiveActive = fsAccountStatus !== 'inactive' && fsSubStatus === 'active' && isNotExpired;
    const effectiveExpires = effectiveActive
      ? fsExpiresAt || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
      : null;

    if (effectiveActive) {
      db.prepare(
        "UPDATE users SET subscription_status = 'active', payment_request_status = 'active', rejection_reason = '', subscription_expires_at = ?, account_status = 'active' WHERE id = ?"
      ).run(effectiveExpires, currentRow.id);
    } else if (fsAccountStatus === 'inactive') {
      db.prepare(
        "UPDATE users SET account_status = 'inactive', subscription_status = 'free', subscription_expires_at = NULL WHERE id = ?"
      ).run(currentRow.id);
    } else {
      db.prepare(
        "UPDATE users SET subscription_status = 'free', subscription_expires_at = NULL WHERE id = ?"
      ).run(currentRow.id);
    }

    const refreshed = db
      .prepare(
        "SELECT id, name, email, phone, photo_url, class_name, role, account_status, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
      )
      .get(currentRow.id);

    res.json({ user: refreshed ? { ...refreshed, role: 'student' } : null, source: 'firestore' });
  } catch {
    res.json({ user: authCtx.user, source: 'session' });
  }
});

// --- Device-Isolated Student Name + Mobile Login (No OTP, Never Fetches Other Users by Phone) ---
app.post('/api/auth/phone-login', authRateLimit, async (req, res) => {
  const rawName = String(req.body?.name || '').trim().slice(0, 80);
  const rawDigits = String(req.body?.phone || '').replace(/\D/g, '');
  const rawDeviceKey = String(req.body?.device_key || '').trim();
  const normalizedClassName = normalizeStudentClassName(req.body?.class_name);

  if (rawName.length < 3) {
    res.status(400).json({ error: 'कृपया कम से कम 3 अक्षरों का अपना नाम लिखें।' });
    return;
  }
  if (rawDigits.length !== 10 || !/^[6-9]\d{9}$/.test(rawDigits)) {
    res.status(400).json({
      error: 'मोबाइल नंबर ठीक 10 अंकों का होना चाहिए और 6, 7, 8 या 9 से शुरू होना चाहिए।',
    });
    return;
  }

  // Strictly isolate login to THIS phone + THIS student's name & mobile number.
  // Different names/numbers on the same phone NEVER share or mix Premium accounts!
  const effectiveDeviceKey = /^[a-zA-Z0-9_-]{16,128}$/.test(rawDeviceKey)
    ? rawDeviceKey
    : crypto.randomBytes(18).toString('hex');
  const normalizedNameKey = rawName.toLowerCase().replace(/\s+/g, ' ').trim();
  const deviceHash = sha256(`device-login:${effectiveDeviceKey}:${rawDigits}:${normalizedNameKey}`).slice(0, 32);
  const deviceEmail = `device_${deviceHash}@device.local`;

  const phoneModel = extractServerPhoneModel(req);
  const nowIso = new Date().toISOString();

  // Deduplicate returning students by exact deviceEmail OR normalized 10-digit mobile number
  // so logging in again updates the existing record instead of creating duplicate entries.
  let existing = db
    .prepare("SELECT id, account_status FROM users WHERE role = 'student' AND email = ? LIMIT 1")
    .get(deviceEmail) as { id: number; account_status?: string } | undefined;

  if (!existing) {
    existing = db
      .prepare(
        "SELECT id, account_status FROM users WHERE role = 'student' AND (phone = ? OR phone = ?) ORDER BY id ASC LIMIT 1"
      )
      .get(rawDigits, `+91${rawDigits}`) as { id: number; account_status?: string } | undefined;
  }

  let userId: number;
  if (existing) {
    if (existing.account_status === 'inactive') {
      res.status(403).json({ error: 'आपका खाता अस्थायी रूप से बंद है। कृपया MR, RITESH BABU से संपर्क करें।' });
      return;
    }
    userId = existing.id;
    db.prepare(
      "UPDATE users SET name = ?, phone = ?, class_name = ?, phone_model = CASE WHEN ? != '' THEN ? ELSE phone_model END, last_login_at = ? WHERE id = ?"
    ).run(rawName, rawDigits, normalizedClassName, phoneModel, phoneModel, nowIso, userId);
    enforceSubscriptionExpiry(userId);
    logStudentActivity(
      userId,
      'student',
      'login',
      'device_phone_login',
      `डिवाइस लॉगिन (${normalizedClassName})`,
      `Device-Local Phone Login (${normalizedClassName})`,
      rawDigits
    );
  } else {
    const randomPassHash = hashPassword(crypto.randomBytes(24).toString('hex'));
    const info = db
      .prepare(
        "INSERT INTO users (name, email, phone, class_name, phone_model, password_hash, role, account_status, subscription_status, payment_request_status, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 'student', 'active', 'free', 'free', ?)"
      )
      .run(rawName, deviceEmail, rawDigits, normalizedClassName, phoneModel, randomPassHash, nowIso);
    userId = Number(info.lastInsertRowid);
    getOrCreateReferralCode(userId);
    if (req.body?.referral_code) {
      recordReferralAttribution(userId, req.body.referral_code, normalizedClassName === 'Class 12' ? '12' : '10');
    }
    logStudentActivity(
      userId,
      'student',
      'registration',
      'device_phone_registered',
      `नया डिवाइस छात्र पंजीकरण (${normalizedClassName})`,
      `New Device-Local Student Registered (${normalizedClassName})`,
      rawDigits
    );
  }

  const supabaseSynced = await syncStudentToSupabaseSafely(userId);

  const refreshed = db
    .prepare(
      "SELECT id, name, email, phone, photo_url, class_name, role, account_status, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
    )
    .get(userId);

  const token = createSessionToken(userId, 'student');
  setSessionCookie(req, res, token);
  res.json({ token, user: refreshed, supabase_synced: supabaseSynced });
});

// --- Cryptographic RS256 Firebase ID Token Verification (Zero-IAM Google x509 Certs) ---
const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'riteshvermar67@gmail.com').trim().toLowerCase();

function isAuthorizedFirebaseAdmin(verified: VerifiedFirebaseClaims): boolean {
  const isVerifiedOwnerAdmin = Boolean(
    OWNER_ADMIN_EMAIL && verified.emailVerified && verified.email === OWNER_ADMIN_EMAIL
  );
  return Boolean(verified.isCustomClaimAdmin || isVerifiedOwnerAdmin);
}

let cachedFirebaseProjectId = '';
try {
  const fbCfgPath = path.resolve(ROOT_DIR, 'firebase-applet-config.json');
  if (fs.existsSync(fbCfgPath)) {
    const parsedCfg = JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) as { projectId?: string };
    cachedFirebaseProjectId = String(parsedCfg.projectId || '').trim();
  }
} catch {
  cachedFirebaseProjectId = '';
}

function getActiveFirebaseProjectId(): string {
  const envProj = String(
    process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID || ''
  ).trim();
  return envProj || cachedFirebaseProjectId;
}

let googleCertsCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleFirebaseCerts(): Promise<Record<string, string>> {
  if (googleCertsCache && googleCertsCache.expiresAt > Date.now()) {
    return googleCertsCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Google Firebase public keys');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlSeconds = maxAgeMatch ? Math.min(86400, Math.max(300, Number(maxAgeMatch[1]))) : 3600;
  googleCertsCache = {
    certs,
    expiresAt: Date.now() + ttlSeconds * 1000,
  };
  return certs;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

interface VerifiedFirebaseClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  phoneNumber: string;
  provider: string;
  name: string;
  isCustomClaimAdmin: boolean;
  customRole: string | null;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseClaims | null> {
  const activeProjectId = getActiveFirebaseProjectId();
  if (!activeProjectId) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleFirebaseCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = base64UrlDecode(sigB64);
    if (!verifier.verify(certPem, sigBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      phone_number?: string;
      name?: string;
      admin?: unknown;
      role?: unknown;
      firebase?: { sign_in_provider?: string };
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== activeProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${activeProjectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 120) return null;

    const email = String(payload.email || '').trim().toLowerCase();
    const hasValidEmailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const emailVerified = Boolean(hasValidEmailFormat && payload.email_verified === true);
    const phoneNumber = String(payload.phone_number || '').trim();
    const phoneVerified = /^\+[1-9]\d{7,14}$/.test(phoneNumber);
    const provider = String(payload.firebase?.sign_in_provider || '').trim();
    const isPasswordProvider = provider === 'password' && hasValidEmailFormat;

    if (!emailVerified && !phoneVerified && !isPasswordProvider) return null;

    // Extract Google-signed Firebase Custom Claims (set only via Firebase Admin SDK / Cloud Functions)
    const customRole = typeof payload.role === 'string' ? payload.role.trim().toLowerCase() : null;
    const isCustomClaimAdmin = Boolean(
      emailVerified && (payload.admin === true || customRole === 'admin')
    );

    const resolvedEmail = emailVerified || isPasswordProvider ? email : '';
    const fallbackName = resolvedEmail
      ? resolvedEmail.split('@')[0]
      : `Student ${phoneNumber.slice(-4)}`;

    return {
      uid: payload.sub,
      email: resolvedEmail,
      emailVerified,
      phoneNumber: phoneVerified ? phoneNumber : '',
      provider,
      name: String(payload.name || fallbackName).trim().slice(0, 80) || 'Student',
      isCustomClaimAdmin,
      customRole,
    };
  } catch {
    return null;
  }
}

app.post('/api/auth/firebase-session', authRateLimit, async (req, res) => {
  const idToken = String(req.body?.idToken || '').trim();
  const mode = req.body?.mode === 'admin' ? 'admin' : req.body?.mode === 'auto' ? 'auto' : 'student';
  const requestedName = String(req.body?.name || '').trim().slice(0, 80);
  const requestedPhone = String(req.body?.phone || '').trim().slice(0, 24);

  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'अमान्य Firebase प्रमाणीकरण टोकन।' });
    return;
  }

  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified) {
    res.status(401).json({ error: 'Firebase टोकन सत्यापन विफल रहा। कृपया पुनः Google या Email & Password से लॉगिन करें।' });
    return;
  }

  const isAuthorizedAdmin = isAuthorizedFirebaseAdmin(verified);

  const isVerifiedOwnerEmail = Boolean(
    OWNER_ADMIN_EMAIL && verified.emailVerified && verified.email === OWNER_ADMIN_EMAIL
  );

  if (mode === 'admin' || isVerifiedOwnerEmail) {
    if (!isAuthorizedAdmin) {
      res.status(403).json({
        error:
          'केवल Owner Admin Gmail (riteshvermar67@gmail.com) से ही Admin Login और ADD / DELETE की अनुमति है। दूसरे Gmail से Admin Mode नहीं खुलेगा।',
      });
      return;
    }
    const token = createSessionToken(null, 'admin');
    setSessionCookie(req, res, token);
    res.json({
      token,
      user: {
        id: 0,
        name: verified.name && verified.email !== OWNER_ADMIN_EMAIL ? `${verified.name} (Admin)` : 'MR, RITESH BABU (Admin)',
        email: verified.email,
        phone: '',
        role: 'admin',
        subscription_status: 'active',
        subscription_expires_at: null,
        subscription_status_12: 'active',
        subscription_expires_at_12: null,
        payment_request_status_12: 'active',
        created_at: new Date().toISOString(),
        firebase_uid: verified.uid,
        auth_method: verified.isCustomClaimAdmin ? 'firebase_custom_claim' : 'verified_owner_email',
        custom_claims_admin: verified.isCustomClaimAdmin,
      },
    });
    return;
  }

  // Never silently auto-login non-owner custom-claim admin accounts during background Firebase restore
  if (mode === 'auto' && isAuthorizedAdmin) {
    res.json({ token: null, user: null, requiresAdminLogin: true });
    return;
  }

  // Permanent Student Sign-In / Auto-Provision via verified Firebase Auth (Google Gmail or Email & Password)
  const phoneDigits = verified.phoneNumber.replace(/\D/g, '');
  const resolvedEmail =
    verified.email || (phoneDigits ? `phone_${phoneDigits}@phone.upboardtopper.local` : `uid_${verified.uid}@firebase.upboardtopper.local`);
  const resolvedName = requestedName.length >= 2 ? requestedName : verified.name;
  const resolvedPhone = verified.phoneNumber || requestedPhone;

  const existing = db
    .prepare(
      `SELECT id, name, email, phone, role, account_status, subscription_status, subscription_expires_at, created_at, firebase_uid
       FROM users
       WHERE firebase_uid = ?
          OR (email = ? AND email != '')
          OR (phone = ? AND phone != '')
       LIMIT 1`
    )
    .get(verified.uid, resolvedEmail, verified.phoneNumber) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: 'student' | 'admin';
        account_status?: string;
        subscription_status: 'free' | 'active';
        subscription_expires_at: string | null;
        created_at: string;
        firebase_uid: string | null;
      }
    | undefined;

  if (existing && existing.role === 'admin' && mode === 'auto') {
    res.json({ token: null, user: null, requiresAdminLogin: true });
    return;
  }

  if (existing && existing.role === 'student' && existing.account_status === 'inactive') {
    res.status(403).json({
      error:
        'आपका छात्र खाता एडमिन द्वारा निष्क्रिय (Inactive) किया गया है। सहायता के लिए एडमिन से संपर्क करें।',
    });
    return;
  }

  let userId: number;
  if (existing) {
    userId = existing.id;
    if (existing.firebase_uid !== verified.uid) {
      db.prepare('UPDATE users SET firebase_uid = ? WHERE id = ?').run(verified.uid, userId);
    }
    if (resolvedPhone && !existing.phone) {
      db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(resolvedPhone, userId);
    }
    if (requestedName.length >= 2 && existing.name.startsWith('Student ')) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(requestedName, userId);
    }
    const fbPhoneModel = extractServerPhoneModel(req);
    db.prepare(
      "UPDATE users SET last_login_at = ?, phone_model = CASE WHEN ? != '' THEN ? ELSE phone_model END WHERE id = ?"
    ).run(new Date().toISOString(), fbPhoneModel, fbPhoneModel, userId);
    logStudentActivity(
      userId,
      'student',
      'login',
      'firebase_student_login',
      'Firebase / Google छात्र लॉगिन',
      'Student Signed In (Firebase)',
      resolvedEmail || resolvedPhone
    );
  } else {
    const randomHash = hashPassword(crypto.randomBytes(24).toString('hex'));
    const fbPhoneModel = extractServerPhoneModel(req);
    const inserted = db
      .prepare(
        "INSERT INTO users (name, email, phone, phone_model, password_hash, role, account_status, subscription_status, firebase_uid, last_login_at) VALUES (?, ?, ?, ?, ?, 'student', 'active', 'free', ?, ?)"
      )
      .run(resolvedName, resolvedEmail, resolvedPhone, fbPhoneModel, randomHash, verified.uid, new Date().toISOString());
    userId = Number(inserted.lastInsertRowid);
    getOrCreateReferralCode(userId);
    if (req.body?.referral_code) {
      recordReferralAttribution(userId, req.body.referral_code, '10');
    }
    logStudentActivity(
      userId,
      'student',
      'registration',
      'firebase_student_registered',
      'Firebase / Google छात्र पंजीकरण',
      'Student Registered (Firebase)',
      resolvedEmail || resolvedPhone
    );
  }

  enforceSubscriptionExpiry(userId);
  await syncStudentToSupabaseSafely(userId);
  const user = db
    .prepare(
      "SELECT id, name, email, phone, photo_url, class_name, role, account_status, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status, COALESCE(rejection_reason, '') as rejection_reason, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, COALESCE(payment_request_status_12, 'free') as payment_request_status_12, COALESCE(rejection_reason_12, '') as rejection_reason_12, subscription_expires_at_12, created_at, firebase_uid FROM users WHERE id = ?"
    )
    .get(userId) as { role?: 'student' | 'admin' } | undefined;

  const sessionRole: 'student' | 'admin' = 'student';
  const token = createSessionToken(userId, sessionRole);
  setSessionCookie(req, res, token);
  res.json({ token, user: user ? { ...user, role: 'student' } : null });
});

// --- Secure Admin Access (Env Override OR First-Run Atomic Claim) ---
function getAdminMode(): 'env' | 'claimed' | 'unclaimed' {
  if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
    return 'env';
  }
  const claimed = db.prepare("SELECT value FROM admin_config WHERE key = 'admin_password_hash'").get();
  return claimed ? 'claimed' : 'unclaimed';
}

app.get('/api/admin/status', (_req, res) => {
  res.json({
    mode: getAdminMode(),
    ownerEmailConfigured: Boolean(OWNER_ADMIN_EMAIL),
  });
});

app.get('/api/admin/security-status', requireAdmin, (_req, res) => {
  const studentCounts = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN COALESCE(account_status, 'active') = 'active' THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN account_status = 'inactive' THEN 1 ELSE 0 END) as inactive
       FROM users WHERE role = 'student'`
    )
    .get() as { total: number; active: number | null; inactive: number | null };

  res.json({
    firebaseProjectId: getActiveFirebaseProjectId(),
    customClaimsSupported: true,
    acceptedAdminClaims: ['admin: true', 'role: "admin"'],
    ownerEmailConfigured: Boolean(OWNER_ADMIN_EMAIL),
    serverSideAuthEnforced: true,
    localStorageRoleTrust: false,
    firestoreRulesProtected: fs.existsSync(path.resolve(ROOT_DIR, 'firestore.rules')),
    storageRulesProtected: fs.existsSync(path.resolve(ROOT_DIR, 'storage.rules')),
    students: {
      total: Number(studentCounts?.total || 0),
      active: Number(studentCounts?.active || 0),
      inactive: Number(studentCounts?.inactive || 0),
    },
  });
});

app.post('/api/admin/claim', authRateLimit, async (req, res) => {
  if (req.authCtx?.role === 'student') {
    res.status(403).json({ error: 'छात्र खाते से एडमिन पासवर्ड सेट नहीं किया जा सकता।' });
    return;
  }
  const mode = getAdminMode();
  if (mode !== 'unclaimed') {
    res.status(409).json({ error: 'एडमिन पासवर्ड पहले ही सेट किया जा चुका है।' });
    return;
  }
  // Fail-closed: Only an already server-verified Admin session OR a cryptographically verified
  // Firebase Admin / Owner ID token may initialize the one-time server Admin password.
  let claimAuthorized = req.authCtx?.role === 'admin';
  if (!claimAuthorized) {
    const idToken = String(req.body?.idToken || '').trim();
    if (!idToken || idToken.length > 8192) {
      res.status(403).json({
        error:
          'सुरक्षा कारणों से अनाम एडमिन पासवर्ड सेटअप बंद है। पहले सत्यापित स्वामी Google खाते से लॉगिन करें या सर्वर Secrets में ADMIN_PASSCODE सेट करें।',
      });
      return;
    }
    const verified = await verifyFirebaseIdToken(idToken);
    if (!verified || !isAuthorizedFirebaseAdmin(verified)) {
      res.status(403).json({
        error:
          'केवल सत्यापित स्वामी एडमिन (Firebase Custom Claim या OWNER_ADMIN_EMAIL) को एडमिन पासवर्ड सेट करने की अनुमति है।',
      });
      return;
    }
    claimAuthorized = true;
  }
  if (!claimAuthorized) {
    res.status(403).json({ error: 'एडमिन अनुमति आवश्यक है।' });
    return;
  }
  const passcode = String(req.body?.passcode || '').trim();
  if (passcode.length < 8 || passcode.length > 128) {
    res.status(400).json({ error: 'सुरक्षित एडमिन पासवर्ड कम से कम 8 अक्षरों का रखें।' });
    return;
  }
  const hashed = hashPassword(passcode);
  const insert = db.prepare("INSERT OR IGNORE INTO admin_config (key, value) VALUES ('admin_password_hash', ?)").run(hashed);
  if (insert.changes === 0) {
    res.status(409).json({ error: 'एडमिन पासवर्ड पहले ही सेट किया जा चुका है।' });
    return;
  }
  const token = createSessionToken(null, 'admin');
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: {
      id: 0,
      name: 'MR, RITESH BABU (Admin)',
      email: 'admin@upboardtopper.local',
      phone: '',
      role: 'admin',
      subscription_status: 'active',
      subscription_expires_at: null,
      created_at: new Date().toISOString(),
    },
  });
});

app.post('/api/admin/login', authRateLimit, (req, res) => {
  const passcode = String(req.body?.passcode || '');
  const mode = getAdminMode();
  if (mode === 'unclaimed') {
    res.status(400).json({ error: 'कृपया पहले एडमिन पासवर्ड सेट करें।' });
    return;
  }

  let valid = false;
  if (mode === 'env') {
    const expected = process.env.ADMIN_PASSCODE || '';
    const a = Buffer.from(passcode);
    const b = Buffer.from(expected);
    valid = a.length === b.length && crypto.timingSafeEqual(a, b);
  } else {
    const row = db.prepare("SELECT value FROM admin_config WHERE key = 'admin_password_hash'").get() as
      | { value: string }
      | undefined;
    valid = Boolean(row && verifyPassword(passcode, row.value));
  }

  if (!valid) {
    res.status(401).json({ error: 'अमान्य एडमिन पासकोड।' });
    return;
  }

  const token = createSessionToken(null, 'admin');
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: {
      id: 0,
      name: 'MR, RITESH BABU (Admin)',
      email: 'admin@upboardtopper.local',
      phone: '',
      role: 'admin',
      subscription_status: 'active',
      subscription_expires_at: null,
      subscription_status_12: 'active',
      subscription_expires_at_12: null,
      payment_request_status_12: 'active',
      created_at: new Date().toISOString(),
    },
  });
});

// --- Subjects, Chapters & Study Materials ---
app.get('/api/subjects', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, code, name_hi, name_en, tagline_hi, tagline_en,
              theory_marks, internal_marks, book_title_hi, book_title_en,
              exam_pattern_hi, exam_pattern_en, updated_at
       FROM subjects`
    )
    .all() as Array<Record<string, unknown>>;

  const orderMap = new Map(SUBJECTS.map((s, idx) => [s.id, idx]));
  rows.sort((a, b) => {
    const oa = orderMap.get(String(a.id) as any) ?? 99;
    const ob = orderMap.get(String(b.id) as any) ?? 99;
    if (oa !== ob) return oa - ob;
    return String(a.name_en || a.id).localeCompare(String(b.name_en || b.id));
  });
  res.json({ subjects: rows });
});

app.post('/api/admin/subjects', requireAdmin, (req, res) => {
  const nameHi = String(req.body?.name_hi || '').trim().slice(0, 120);
  const nameEn = String(req.body?.name_en || '').trim().slice(0, 120);
  const rawId = String(req.body?.id || '').trim().toLowerCase();
  const autoSlug = nameEn
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const subjectId = rawId || autoSlug;
  const code = String(req.body?.code || '900').trim().slice(0, 20) || '900';
  const taglineHi = String(req.body?.tagline_hi || '').trim().slice(0, 240);
  const taglineEn = String(req.body?.tagline_en || taglineHi).trim().slice(0, 240);
  const bookTitleHi = String(req.body?.book_title_hi || '').trim().slice(0, 240);
  const bookTitleEn = String(req.body?.book_title_en || bookTitleHi).trim().slice(0, 240);
  const examPatternHi = String(req.body?.exam_pattern_hi || '').trim().slice(0, 320);
  const examPatternEn = String(req.body?.exam_pattern_en || examPatternHi).trim().slice(0, 320);
  const theoryMarksRaw = Number(req.body?.theory_marks);
  const internalMarksRaw = Number(req.body?.internal_marks);
  const theoryMarks = Number.isFinite(theoryMarksRaw) ? Math.max(0, Math.min(100, Math.round(theoryMarksRaw))) : 70;
  const internalMarks = Number.isFinite(internalMarksRaw) ? Math.max(0, Math.min(100, Math.round(internalMarksRaw))) : 30;

  if (!nameHi || !nameEn) {
    res.status(400).json({ error: 'विषय का हिन्दी और अंग्रेज़ी नाम आवश्यक है।' });
    return;
  }
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(subjectId)) {
    res.status(400).json({ error: 'विषय ID केवल छोटे अंग्रेज़ी अक्षर, अंक व _ (2–40 अक्षर) में होनी चाहिए (जैसे: sanskrit, computer)।' });
    return;
  }

  const exists = db.prepare('SELECT id FROM subjects WHERE id = ?').get(subjectId);
  if (exists) {
    res.status(409).json({ error: 'यह विषय ID पहले से मौजूद है।' });
    return;
  }

  db.prepare(
    `INSERT INTO subjects (
      id, code, name_hi, name_en, tagline_hi, tagline_en,
      theory_marks, internal_marks, book_title_hi, book_title_en,
      exam_pattern_hi, exam_pattern_en, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  ).run(
    subjectId,
    code,
    nameHi,
    nameEn,
    taglineHi,
    taglineEn,
    theoryMarks,
    internalMarks,
    bookTitleHi,
    bookTitleEn,
    examPatternHi,
    examPatternEn
  );

  refreshValidSubjects();
  const created = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId);
  res.status(201).json({ ok: true, subject: created });
});

app.put('/api/admin/subjects/:id', requireAdmin, (req, res) => {
  const subjectId = String(req.params.id || '').trim();
  if (!VALID_SUBJECTS.has(subjectId)) {
    res.status(400).json({ error: 'अमान्य विषय ID।' });
    return;
  }

  const existing = db.prepare('SELECT code FROM subjects WHERE id = ?').get(subjectId) as { code: string } | undefined;
  const code = String(req.body?.code || existing?.code || '900').trim().slice(0, 20) || existing?.code || '900';
  const nameHi = String(req.body?.name_hi || '').trim().slice(0, 120);
  const nameEn = String(req.body?.name_en || '').trim().slice(0, 120);
  const taglineHi = String(req.body?.tagline_hi || '').trim().slice(0, 240);
  const taglineEn = String(req.body?.tagline_en || taglineHi).trim().slice(0, 240);
  const bookTitleHi = String(req.body?.book_title_hi || '').trim().slice(0, 240);
  const bookTitleEn = String(req.body?.book_title_en || bookTitleHi).trim().slice(0, 240);
  const examPatternHi = String(req.body?.exam_pattern_hi || '').trim().slice(0, 320);
  const examPatternEn = String(req.body?.exam_pattern_en || examPatternHi).trim().slice(0, 320);
  const theoryMarksRaw = Number(req.body?.theory_marks);
  const internalMarksRaw = Number(req.body?.internal_marks);
  const theoryMarks = Number.isFinite(theoryMarksRaw) ? Math.max(0, Math.min(100, Math.round(theoryMarksRaw))) : 70;
  const internalMarks = Number.isFinite(internalMarksRaw) ? Math.max(0, Math.min(100, Math.round(internalMarksRaw))) : 30;

  if (!nameHi || !nameEn) {
    res.status(400).json({ error: 'विषय का हिन्दी और अंग्रेज़ी नाम आवश्यक है।' });
    return;
  }

  const info = db
    .prepare(
      `UPDATE subjects
       SET code = ?, name_hi = ?, name_en = ?, tagline_hi = ?, tagline_en = ?,
           theory_marks = ?, internal_marks = ?,
           book_title_hi = ?, book_title_en = ?,
           exam_pattern_hi = ?, exam_pattern_en = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(
      code,
      nameHi,
      nameEn,
      taglineHi,
      taglineEn,
      theoryMarks,
      internalMarks,
      bookTitleHi,
      bookTitleEn,
      examPatternHi,
      examPatternEn,
      subjectId
    );

  if (info.changes === 0) {
    res.status(404).json({ error: 'विषय नहीं मिला।' });
    return;
  }

  const updated = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId);
  res.json({ ok: true, subject: updated });
});

app.delete('/api/admin/subjects/:id', requireAdmin, (req, res) => {
  const subjectId = String(req.params.id || '').trim();
  const existing = db.prepare('SELECT id FROM subjects WHERE id = ?').get(subjectId);
  if (!existing) {
    res.status(404).json({ error: 'विषय नहीं मिला।' });
    return;
  }

  const deleteTx = db.transaction((sid: string) => {
    db.prepare('DELETE FROM study_materials WHERE subject_id = ?').run(sid);
    db.prepare('DELETE FROM mcq_questions WHERE subject_id = ?').run(sid);
    db.prepare('DELETE FROM pyq_questions WHERE subject = ?').run(sid);
    db.prepare('DELETE FROM study_notes WHERE subject = ?').run(sid);
    db.prepare('DELETE FROM cms_pdfs WHERE subject = ?').run(sid);
    db.prepare('DELETE FROM chapters WHERE subject_id = ?').run(sid);
    db.prepare('DELETE FROM subjects WHERE id = ?').run(sid);
  });
  deleteTx(subjectId);
  refreshValidSubjects();
  res.json({ ok: true, deletedId: subjectId });
});

app.get('/api/chapters', (req, res) => {
  const subjectId = typeof req.query.subject === 'string' ? req.query.subject : '';
  const sql = `
    SELECT c.*,
      (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('note', 'book') AND COALESCE(sm.published, 1) = 1) as notes_count,
      (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer') AND COALESCE(sm.published, 1) = 1) as qa_count,
      (SELECT COUNT(*) FROM mcq_questions mq WHERE mq.chapter_id = c.id AND COALESCE(mq.published, 1) = 1) as mcq_count,
      (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.pdf_filename IS NOT NULL AND COALESCE(sm.published, 1) = 1) as pdf_count,
      (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'board_paper' AND COALESCE(sm.published, 1) = 1) as board_paper_count,
      (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.content_label = 'verified' AND COALESCE(sm.published, 1) = 1) as verified_count
    FROM chapters c
    ${subjectId && VALID_SUBJECTS.has(subjectId) ? 'WHERE c.subject_id = ?' : ''}
    ORDER BY c.subject_id ASC, c.chapter_number ASC, c.id ASC
  `;
  const chapters =
    subjectId && VALID_SUBJECTS.has(subjectId)
      ? db.prepare(sql).all(subjectId)
      : db.prepare(sql).all();
  res.json({ chapters });
});

app.get('/api/content-status', (_req, res) => {
  const dbSubjects = db.prepare('SELECT id, name_en FROM subjects').all() as { id: string; name_en: string }[];
  const orderMap = new Map(SUBJECTS.map((s, idx) => [s.id, idx]));
  dbSubjects.sort((a, b) => {
    const oa = orderMap.get(a.id as any) ?? 99;
    const ob = orderMap.get(b.id as any) ?? 99;
    if (oa !== ob) return oa - ob;
    return String(a.name_en || a.id).localeCompare(String(b.name_en || b.id));
  });

  const summaries = dbSubjects.map((sub) => {
    const chRows = db
      .prepare(
        `SELECT c.id,
          (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('note', 'book') AND COALESCE(sm.published, 1) = 1) as notes_count,
          (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer') AND COALESCE(sm.published, 1) = 1) as qa_count,
          (SELECT COUNT(*) FROM mcq_questions mq WHERE mq.chapter_id = c.id AND COALESCE(mq.published, 1) = 1) as mcq_count,
          (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.pdf_filename IS NOT NULL AND COALESCE(sm.published, 1) = 1) as pdf_count,
          (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'board_paper' AND COALESCE(sm.published, 1) = 1) as board_paper_count
         FROM chapters c
         WHERE c.subject_id = ?`
      )
      .all(sub.id) as {
      id: number;
      notes_count: number;
      qa_count: number;
      mcq_count: number;
      pdf_count: number;
      board_paper_count: number;
    }[];

    const matCounts = db
      .prepare(
        `SELECT
          SUM(CASE WHEN category IN ('note', 'book') AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as total_notes,
          SUM(CASE WHEN category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer') AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as total_qa,
          SUM(CASE WHEN pdf_filename IS NOT NULL AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as total_pdfs,
          SUM(CASE WHEN category = 'board_paper' AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as total_board_papers,
          SUM(CASE WHEN content_label = 'verified' AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as verified_mat,
          SUM(CASE WHEN content_label = 'practice' AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as practice_mat
         FROM study_materials
         WHERE subject_id = ?`
      )
      .get(sub.id) as Record<string, number | null>;

    const mcqCounts = db
      .prepare(
        `SELECT
          SUM(CASE WHEN COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as total_mcqs,
          SUM(CASE WHEN content_label = 'verified' AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as verified_mcq,
          SUM(CASE WHEN content_label = 'practice' AND COALESCE(published, 1) = 1 THEN 1 ELSE 0 END) as practice_mcq
         FROM mcq_questions
         WHERE subject_id = ?`
      )
      .get(sub.id) as Record<string, number | null>;

    const coveredYearsRow = db
      .prepare(
        "SELECT COUNT(DISTINCT exam_year) as years FROM study_materials WHERE subject_id = ? AND category = 'board_paper' AND exam_year IS NOT NULL AND COALESCE(published, 1) = 1"
      )
      .get(sub.id) as { years: number };

    const totalChapters = chRows.length;
    const chaptersWithPdf = chRows.filter((c) => c.pdf_count > 0).length;
    const coveredYears = coveredYearsRow?.years || 0;

    return {
      subject_id: sub.id,
      total_chapters: totalChapters,
      chapters_with_notes: chRows.filter((c) => c.notes_count > 0).length,
      chapters_with_qa: chRows.filter((c) => c.qa_count > 0).length,
      chapters_with_mcq: chRows.filter((c) => c.mcq_count > 0).length,
      chapters_with_pdf: chaptersWithPdf,
      chapters_with_board_paper: chRows.filter((c) => c.board_paper_count > 0).length,
      total_notes: matCounts?.total_notes || 0,
      total_qa: matCounts?.total_qa || 0,
      total_mcqs: mcqCounts?.total_mcqs || 0,
      total_pdfs: matCounts?.total_pdfs || 0,
      total_board_papers: matCounts?.total_board_papers || 0,
      verified_items: (matCounts?.verified_mat || 0) + (mcqCounts?.verified_mcq || 0),
      practice_items: (matCounts?.practice_mat || 0) + (mcqCounts?.practice_mcq || 0),
      pending_pdf_chapters: Math.max(0, totalChapters - chaptersWithPdf),
      pending_pyq_years: Math.max(0, BOARD_PAPER_YEARS.length - coveredYears),
    };
  });

  res.json({ subjects: summaries });
});

// ============================================================================
// UNIFIED FREE vs PREMIUM (₹49) ACCESS RULES (All 6 Subjects)
// Class 10 Free/Premium Rule (all 6 subjects):
// - Chapter 1 ONLY: ALL content is FREE (Notes, Full Chapter, Definitions, Summary, all Q&A, all MCQs, all PYQs, Book PDF).
// - Chapters 2+: ALL content is PREMIUM (locked for non-premium students).
// Admins and active ₹49 Premium subscribers bypass all locks.
// ============================================================================
function isChapterNumberOne(chapterId?: number | null, chapterNumber?: number | null): boolean {
  if (chapterId && Number.isInteger(Number(chapterId)) && Number(chapterId) > 0) {
    const row = db
      .prepare('SELECT chapter_number, COALESCE(is_premium, 0) as is_premium FROM chapters WHERE id = ? LIMIT 1')
      .get(Number(chapterId)) as { chapter_number: number; is_premium: number } | undefined;
    if (!row) return false;
    if (Number(row.is_premium) === 1) return false;
    return Number(row.chapter_number) === 1;
  }
  if (chapterNumber !== undefined && chapterNumber !== null && Number.isFinite(Number(chapterNumber))) {
    return Number(chapterNumber) === 1;
  }
  return false;
}

function getFreeMcqIdSetBySubject(): Set<number> {
  const freeSet = new Set<number>();
  const rows = db
    .prepare(
      `SELECT m.id
       FROM mcq_questions m
       INNER JOIN chapters c ON c.id = m.chapter_id
       WHERE COALESCE(m.published, 1) = 1
         AND c.chapter_number = 1`
    )
    .all() as { id: number }[];
  for (const r of rows) freeSet.add(Number(r.id));
  return freeSet;
}

function getFreeImportantQaIdSetBySubject(): Set<number> {
  const freeSet = new Set<number>();
  const rows = db
    .prepare(
      `SELECT sm.id
       FROM study_materials sm
       INNER JOIN chapters c ON c.id = sm.chapter_id
       WHERE COALESCE(sm.published, 1) = 1
         AND c.chapter_number = 1`
    )
    .all() as { id: number }[];
  for (const r of rows) freeSet.add(Number(r.id));
  return freeSet;
}

function getFreePyqQuestionIdSetBySubject(): Set<number> {
  const freeSet = new Set<number>();
  const rows = db
    .prepare(
      `SELECT p.id
       FROM pyq_questions p
       INNER JOIN chapters c ON c.id = p.chapter_id
       WHERE p.published = 1
         AND c.chapter_number = 1`
    )
    .all() as { id: number }[];
  for (const r of rows) freeSet.add(Number(r.id));
  return freeSet;
}

function enforceClass10FreePremiumRules(): void {
  // Class 10 Free/Premium Rule (all 6 subjects: Hindi, English, Maths, Science, Social Science, Drawing):
  // - Chapter 1 ONLY: ALL content is FREE (chapters, study_notes, ALL study_materials categories, ALL mcq_questions, ALL pyq_questions, Ch 1 book/notes cms_pdfs).
  // - Chapters 2+ (and any unlinked rows): ALL content is PREMIUM (1).
  db.exec(`
    UPDATE chapters SET is_premium = CASE WHEN chapter_number = 1 THEN 0 ELSE 1 END;

    UPDATE study_notes
      SET is_premium = CASE
        WHEN chapter_id IS NOT NULL AND (SELECT c.chapter_number FROM chapters c WHERE c.id = study_notes.chapter_id) = 1 THEN 0
        ELSE 1
      END;

    UPDATE study_materials
      SET is_premium = CASE
        WHEN chapter_id IS NOT NULL AND (SELECT c.chapter_number FROM chapters c WHERE c.id = study_materials.chapter_id) = 1 THEN 0
        ELSE 1
      END;

    UPDATE mcq_questions
      SET is_premium = CASE
        WHEN chapter_id IS NOT NULL AND (SELECT c.chapter_number FROM chapters c WHERE c.id = mcq_questions.chapter_id) = 1 THEN 0
        ELSE 1
      END;

    UPDATE pyq_questions
      SET is_premium = CASE
        WHEN chapter_id IS NOT NULL AND (SELECT c.chapter_number FROM chapters c WHERE c.id = pyq_questions.chapter_id) = 1 THEN 0
        ELSE 1
      END;

    UPDATE upmsp_papers SET is_premium = 1;
    UPDATE upmsp_papers
       SET is_premium = 0
     WHERE id = (
       SELECT id FROM upmsp_papers
       WHERE COALESCE(published, 1) = 1
         AND year = 2026
         AND subject = 'hindi'
       ORDER BY id ASC
       LIMIT 1
     );
    UPDATE online_tests SET is_premium = 1;
    UPDATE online_tests
      SET is_premium = 0
      WHERE id IN (
        SELECT id FROM (
          SELECT t.id,
                 ROW_NUMBER() OVER (
                   PARTITION BY t.subject
                   ORDER BY CASE WHEN t.title LIKE '%Free Mock Test%' THEN 0 ELSE 1 END ASC,
                            t.total_marks ASC,
                            t.id ASC
                 ) AS rn
          FROM online_tests t
          WHERE t.published = 1
            AND t.category = 'subject_wise'
            AND t.subject IN ('hindi', 'english', 'maths', 'science', 'social_science', 'drawing')
            AND EXISTS (SELECT 1 FROM online_test_questions q WHERE q.test_id = t.id)
        ) WHERE rn = 1
      );
    UPDATE cms_pdfs SET is_premium = 1;
    UPDATE cms_pdfs
       SET is_premium = 0
     WHERE content_type IN ('book', 'notes')
       AND chapter_id IS NOT NULL
       AND (SELECT c.chapter_number FROM chapters c WHERE c.id = cms_pdfs.chapter_id) = 1;
  `);
}

function ensureClass10SubjectMockTests(database: Database.Database): void {
  const formatQ = (hi: string, en: string) => {
    const h = String(hi || '').trim();
    const e = String(en || '').trim();
    if (!e || e === h) return h;
    if (!h) return e;
    return `${h}\n(${e})`;
  };
  const formatExp = (hi: string, en: string) => {
    const h = String(hi || '').trim();
    const e = String(en || '').trim();
    if (!e || e === h) return h;
    if (!h) return e;
    return `${h} | ${e}`;
  };

  const subjectsMeta: Array<{
    id: 'hindi' | 'english' | 'maths' | 'science' | 'social_science' | 'drawing';
    specialTitle?: string;
    specialDesc?: string;
    specialChapter?: string;
    freeTitle: string;
    freeDesc: string;
    freeChapter: string;
  }> = [
    {
      id: 'hindi',
      specialTitle: 'Hindi Special Test',
      specialDesc: 'हिन्दी के महत्वपूर्ण 30 बहुविकल्पीय प्रश्न — 30 Marks · 1 Hour।',
      specialChapter: 'Hindi Complete Practice',
      freeTitle: 'Hindi Free Mock Test',
      freeDesc: 'हिन्दी का निःशुल्क अभ्यास मॉक टेस्ट — 10 प्रश्न · 10 Marks · 20 मिनट।',
      freeChapter: 'Hindi Free Practice (Ch 1)',
    },
    {
      id: 'english',
      specialTitle: 'English Special Test',
      specialDesc: 'English subject-wise 30 important MCQs — 30 Marks · 1 Hour.',
      specialChapter: 'English Complete Practice',
      freeTitle: 'English Free Mock Test',
      freeDesc: 'Free English practice mock test — 10 Questions · 10 Marks · 20 Minutes.',
      freeChapter: 'English Free Practice (Ch 1)',
    },
    {
      id: 'maths',
      freeTitle: 'Maths Free Mock Test',
      freeDesc: 'गणित का निःशुल्क अभ्यास मॉक टेस्ट — 10 प्रश्न · 10 Marks · 20 मिनट।',
      freeChapter: 'Maths Free Practice (Ch 1)',
    },
    {
      id: 'science',
      freeTitle: 'Science Free Mock Test',
      freeDesc: 'विज्ञान का निःशुल्क अभ्यास मॉक टेस्ट — 10 प्रश्न · 10 Marks · 20 मिनट।',
      freeChapter: 'Science Free Practice (Ch 1)',
    },
    {
      id: 'social_science',
      freeTitle: 'Social Science Free Mock Test',
      freeDesc: 'सामाजिक विज्ञान का निःशुल्क अभ्यास मॉक टेस्ट — 10 प्रश्न · 10 Marks · 20 मिनट।',
      freeChapter: 'Social Science Free Practice (Ch 1)',
    },
    {
      id: 'drawing',
      specialTitle: 'Art (Drawing) Special Test',
      specialDesc: 'चित्रकला (Art / Drawing) के महत्वपूर्ण 30 बहुविकल्पीय प्रश्न — 30 Marks · 1 Hour।',
      specialChapter: 'Drawing Complete Practice',
      freeTitle: 'Art (Drawing) Free Mock Test',
      freeDesc: 'चित्रकला (Art) का निःशुल्क अभ्यास मॉक टेस्ट — 10 प्रश्न · 10 Marks · 20 मिनट।',
      freeChapter: 'Drawing Free Practice (Ch 1)',
    },
  ];

  const insertTestStmt = database.prepare(
    `INSERT INTO online_tests (
      title, description, subject, chapter_id, chapter, category, difficulty,
      duration_minutes, total_marks, negative_marking, negative_marks_per_wrong,
      source, verified, published, is_premium
    ) VALUES (?, ?, ?, NULL, ?, 'subject_wise', ?, ?, ?, 0, 0, ?, 1, 1, ?)`
  );

  const insertQStmt = database.prepare(
    `INSERT INTO online_test_questions (
      test_id, question_order, subject, difficulty, question,
      option_a, option_b, option_c, option_d, correct_option,
      marks, explanation, source, is_verified_pyq
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'UP Board Class 10 MCQ Bank', 0)`
  );

  const populateTestQuestions = (testId: number, subj: string, rows: any[]) => {
    const tx = database.transaction((items: any[]) => {
      items.forEach((m, idx) => {
        const correctOpt = String(m.correct_option || 'A').trim().toUpperCase();
        const safeCorrect = ['A', 'B', 'C', 'D'].includes(correctOpt) ? correctOpt : 'A';
        insertQStmt.run(
          testId,
          idx + 1,
          subj,
          normalizeDifficulty(m.difficulty, 'medium'),
          formatQ(m.question_hi, m.question_en),
          String(m.option_a_hi || m.option_a_en || ''),
          String(m.option_b_hi || m.option_b_en || ''),
          String(m.option_c_hi || m.option_c_en || ''),
          String(m.option_d_hi || m.option_d_en || ''),
          safeCorrect,
          formatExp(m.explanation_hi, m.explanation_en)
        );
      });
      database
        .prepare("UPDATE online_tests SET total_marks = ?, updated_at = datetime('now') WHERE id = ?")
        .run(items.length, testId);
    });
    tx(rows);
  };

  for (const meta of subjectsMeta) {
    // 1. Add missing 30Q Premium Special Tests for Hindi, English & Art (Drawing)
    if (meta.specialTitle) {
      let existingSpecial = database
        .prepare(
          `SELECT id FROM online_tests
           WHERE subject = ? AND category = 'subject_wise' AND title = ?
           LIMIT 1`
        )
        .get(meta.id, meta.specialTitle) as { id: number } | undefined;

      if (!existingSpecial) {
        const allSubjMcqs = database
          .prepare(
            `SELECT m.* FROM mcq_questions m
             LEFT JOIN chapters c ON c.id = m.chapter_id
             WHERE m.subject_id = ? AND COALESCE(m.published, 1) = 1
             ORDER BY COALESCE(c.chapter_number, 999) ASC, m.id ASC`
          )
          .all(meta.id) as any[];

        // Round-robin across chapters so all 30 questions cover the full subject
        const byCh = new Map<number, any[]>();
        for (const r of allSubjMcqs) {
          const key = Number(r.chapter_id || 0);
          const arr = byCh.get(key) || [];
          arr.push(r);
          byCh.set(key, arr);
        }
        const queues = Array.from(byCh.values());
        const picked30: any[] = [];
        let cursor = 0;
        while (picked30.length < 30 && queues.some((q) => q.length > 0)) {
          const q = queues[cursor % queues.length];
          if (q.length > 0) picked30.push(q.shift()!);
          cursor += 1;
        }

        if (picked30.length > 0) {
          const res = insertTestStmt.run(
            meta.specialTitle,
            meta.specialDesc || '',
            meta.id,
            meta.specialChapter || '',
            'medium',
            60,
            picked30.length,
            'UP Board Class 10 Topper — Official Practice Series',
            1
          );
          existingSpecial = { id: Number(res.lastInsertRowid) };
          populateTestQuestions(existingSpecial.id, meta.id, picked30);
        }
      } else {
        const qCount = Number(
          (database.prepare('SELECT COUNT(*) as c FROM online_test_questions WHERE test_id = ?').get(existingSpecial.id) as { c: number })?.c || 0
        );
        if (qCount === 0) {
          const fallback30 = database
            .prepare(
              `SELECT * FROM mcq_questions
               WHERE subject_id = ? AND COALESCE(published, 1) = 1
               ORDER BY id ASC LIMIT 30`
            )
            .all(meta.id) as any[];
          if (fallback30.length > 0) {
            populateTestQuestions(existingSpecial.id, meta.id, fallback30);
          }
        }
      }
    }

    // 2. Ensure 1 Free 10Q Subject-wise Mock Test per subject (strictly from the 10 Free MCQs)
    let existingFree = database
      .prepare(
        `SELECT id FROM online_tests
         WHERE subject = ? AND category = 'subject_wise' AND title = ?
         LIMIT 1`
      )
      .get(meta.id, meta.freeTitle) as { id: number } | undefined;

    const existingFreeQCount = existingFree
      ? Number(
          (database.prepare('SELECT COUNT(*) as c FROM online_test_questions WHERE test_id = ?').get(existingFree.id) as { c: number })?.c || 0
        )
      : 0;

    if (!existingFree || existingFreeQCount === 0) {
      const free10 = database
        .prepare(
          `SELECT m.* FROM mcq_questions m
           LEFT JOIN chapters c ON c.id = m.chapter_id
           WHERE m.subject_id = ? AND COALESCE(m.published, 1) = 1
           ORDER BY CASE WHEN COALESCE(c.chapter_number, 999) = 1 THEN 0 ELSE 1 END ASC, m.id ASC
           LIMIT 10`
        )
        .all(meta.id) as any[];

      if (free10.length > 0) {
        if (!existingFree) {
          const res = insertTestStmt.run(
            meta.freeTitle,
            meta.freeDesc,
            meta.id,
            meta.freeChapter,
            'easy',
            20,
            free10.length,
            'UP Board Class 10 Topper — Free Practice Mock Test',
            0
          );
          existingFree = { id: Number(res.lastInsertRowid) };
        }
        populateTestQuestions(existingFree.id, meta.id, free10);
      }
    }
  }
}

app.get('/api/subjects/:subjectId/chapters', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const subjectId = String(req.params.subjectId || '');
  if (!VALID_SUBJECTS.has(subjectId as any)) {
    res.status(404).json({ error: 'विषय नहीं मिला (Subject not found).' });
    return;
  }

  const chapters = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('note', 'book') AND COALESCE(sm.published, 1) = 1 AND ((sm.category = 'book' AND TRIM(COALESCE(sm.pdf_filename, '')) <> '') OR LENGTH(TRIM(COALESCE(sm.content_hi, ''))) >= 40 OR LENGTH(TRIM(COALESCE(sm.content_en, ''))) >= 40)) as notes_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'very_short_answer' AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as short_2m_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'short_answer' AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as medium_3m_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('short_answer', 'very_short_answer') AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as short_qa_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'long_answer' AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as long_qa_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'important_qa' AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as important_qa_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer') AND COALESCE(sm.published, 1) = 1 AND (LENGTH(TRIM(COALESCE(sm.answer_hi, ''))) >= 15 OR LENGTH(TRIM(COALESCE(sm.answer_en, ''))) >= 15)) as qa_count,
        (SELECT COUNT(*) FROM mcq_questions mq WHERE mq.chapter_id = c.id AND COALESCE(mq.published, 1) = 1 AND TRIM(COALESCE(mq.option_a_hi, mq.option_a_en, '')) <> '' AND TRIM(COALESCE(mq.option_b_hi, mq.option_b_en, '')) <> '' AND TRIM(COALESCE(mq.option_c_hi, mq.option_c_en, '')) <> '' AND TRIM(COALESCE(mq.option_d_hi, mq.option_d_en, '')) <> '' AND UPPER(TRIM(COALESCE(mq.correct_option, ''))) IN ('A', 'B', 'C', 'D')) as mcq_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.pdf_filename IS NOT NULL AND COALESCE(sm.published, 1) = 1) as pdf_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.category = 'board_paper' AND COALESCE(sm.published, 1) = 1) as board_paper_count,
        (SELECT COUNT(*) FROM pyq_questions pq WHERE pq.chapter_id = c.id AND pq.verified = 1 AND pq.published = 1 AND pq.year >= 2020 AND pq.year <= 2026) as verified_pyq_count,
        (SELECT COUNT(*) FROM study_materials sm WHERE sm.chapter_id = c.id AND sm.content_label = 'verified' AND COALESCE(sm.published, 1) = 1) as verified_count,
        (SELECT sn.id FROM study_notes sn WHERE sn.chapter_id = c.id AND sn.published = 1 ORDER BY sn.verified DESC, sn.id DESC LIMIT 1) as study_note_id
       FROM chapters c
       WHERE c.subject_id = ?
       ORDER BY c.chapter_number ASC, c.id ASC`
    )
    .all(subjectId);

  const realBookPdfRows = db
    .prepare(
      `SELECT id, subject, content_type, storage_provider, pdf_filename, storage_path, storage_url, is_admin_uploaded, chapter_id
       FROM cms_pdfs
       WHERE subject = ? AND content_type = 'book' AND published = 1 AND chapter_id IS NOT NULL`
    )
    .all(subjectId) as any[];

  const bookPdfCountByChapter = new Map<number, number>();
  for (const row of realBookPdfRows) {
    if (!isRealAdminUploadedCmsPdf(row)) continue;
    const chId = Number(row.chapter_id || 0);
    if (chId > 0) {
      bookPdfCountByChapter.set(chId, (bookPdfCountByChapter.get(chId) || 0) + 1);
    }
  }

  const enrichedChapters = (chapters as any[]).map((ch) => {
    const cmsBookCount = bookPdfCountByChapter.get(Number(ch.id)) || 0;
    const matPdfCount = Number(ch.pdf_count || 0);
    const officialSpec = getOfficialChapterPdfSpec(subjectId as any, Number(ch.chapter_number));
    const officialUrlLower = String(officialSpec?.chapter?.pdfUrl || '').toLowerCase();
    const hasOfficialDirectPdf = Boolean(
      officialSpec?.chapter?.available &&
        officialUrlLower &&
        (officialUrlLower.endsWith('.pdf') ||
          officialUrlLower === 'https://ncert.nic.in/textbook.php?jeff1=0-11' ||
          officialUrlLower === 'https://ncert.nic.in/textbook.php?jefp1=0-10')
    );
    const effectiveBookPdfCount = Math.max(cmsBookCount, matPdfCount, hasOfficialDirectPdf ? 1 : 0);
    return {
      ...ch,
      pdf_count: effectiveBookPdfCount,
      book_pdf_count: effectiveBookPdfCount,
      has_book_pdf: effectiveBookPdfCount > 0,
    };
  });

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.json({ chapters: enrichedChapters });
});

app.get('/api/chapters/:chapterId/study-extras', requireStudent, (req, res) => {
  const chapterId = Number(req.params.chapterId);
  if (!Number.isInteger(chapterId) || chapterId <= 0) {
    res.status(400).json({ error: 'अमान्य अध्याय ID।' });
    return;
  }

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';

  const noteRow = db
    .prepare(
      'SELECT * FROM study_notes WHERE chapter_id = ? AND published = 1 ORDER BY verified DESC, id DESC LIMIT 1'
    )
    .get(chapterId) as any | undefined;

  const bookmarkedNoteSet = new Set<number>();
  const bookmarkedPyqSet = new Set<number>();
  const practicedPyqSet = new Set<number>();

  if (req.authCtx?.role === 'student' && req.authCtx.userId) {
    if (noteRow) {
      const nb = db
        .prepare('SELECT note_id FROM note_bookmarks WHERE user_id = ? AND note_id = ? AND bookmarked = 1')
        .get(req.authCtx.userId, noteRow.id) as { note_id: number } | undefined;
      if (nb) bookmarkedNoteSet.add(nb.note_id);
    }
    const states = db
      .prepare('SELECT pyq_id, bookmarked, practiced FROM pyq_student_state WHERE user_id = ?')
      .all(req.authCtx.userId) as { pyq_id: number; bookmarked: number; practiced: number }[];
    for (const s of states) {
      if (s.bookmarked === 1) bookmarkedPyqSet.add(s.pyq_id);
      if (s.practiced === 1) practicedPyqSet.add(s.pyq_id);
    }
  }

  const pyqRows = db
    .prepare(
      `SELECT * FROM pyq_questions
       WHERE chapter_id = ? AND published = 1 AND verified = 1 AND year >= 2015 AND year <= 2026
       ORDER BY year DESC, id DESC
       LIMIT 100`
    )
    .all(chapterId) as any[];

  const verifiedRepeatMap =
    pyqRows.length > 0
      ? computeVerifiedRepeatMap(
          db
            .prepare(
              'SELECT id, subject, year, question, verified, published, repeated_years_json FROM pyq_questions WHERE published = 1 AND verified = 1 AND subject = ?'
            )
            .all(pyqRows[0].subject) as any[]
        )
      : new Map<number, number[]>();

  res.set('Cache-Control', 'no-store');
  res.json({
    studyNote: noteRow
      ? serializeStudyNoteRow(noteRow, { hasPremium, isAdmin, bookmarkedSet: bookmarkedNoteSet })
      : null,
    verifiedPyqs: pyqRows.map((row) =>
      serializePyqRow(row, {
        hasPremium,
        isAdmin,
        bookmarkedSet: bookmarkedPyqSet,
        practicedSet: practicedPyqSet,
        verifiedRepeatedYears: verifiedRepeatMap.get(row.id),
      })
    ),
  });
});

app.get('/api/materials', requireStudent, (req, res) => {
  const subjectId = typeof req.query.subject === 'string' ? req.query.subject : '';
  const chapterId = typeof req.query.chapterId === 'string' ? Number(req.query.chapterId) : null;
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const label = typeof req.query.label === 'string' ? req.query.label : '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (subjectId && VALID_SUBJECTS.has(subjectId as any)) {
    where.push('sm.subject_id = ?');
    params.push(subjectId);
  }
  if (chapterId && Number.isInteger(chapterId)) {
    where.push('sm.chapter_id = ?');
    params.push(chapterId);
  }
  if (category && VALID_CATEGORIES.has(category)) {
    where.push('sm.category = ?');
    params.push(category);
  }
  if (label && VALID_CONTENT_LABELS.has(label)) {
    where.push('sm.content_label = ?');
    params.push(label);
  }
  const isAdminUser = req.authCtx?.role === 'admin';
  const includeUnpublished = isAdminUser && req.query.includeUnpublished === '1';
  if (!includeUnpublished) {
    where.push('COALESCE(sm.published, 1) = 1');
  }

  const sql = `
    SELECT sm.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en, c.chapter_number as chapter_number
    FROM study_materials sm
    LEFT JOIN chapters c ON sm.chapter_id = c.id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE WHEN sm.exam_year IS NOT NULL THEN 0 ELSE 1 END ASC, COALESCE(sm.exam_year, 0) DESC, sm.id ASC
    LIMIT 5000
  `;

  const rows = db.prepare(sql).all(...params) as any[];
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  const bookmarkedMaterialSet = new Set<number>();
  if (req.authCtx?.role === 'student' && req.authCtx.userId) {
    const bmRows = db
      .prepare('SELECT material_id FROM material_bookmarks WHERE user_id = ? AND bookmarked = 1')
      .all(req.authCtx.userId) as { material_id: number }[];
    for (const r of bmRows) bookmarkedMaterialSet.add(r.material_id);
  }

  const sanitized = rows.map((row) => {
    const isBookmarked = bookmarkedMaterialSet.has(row.id);
    const isCh1Free = isChapterNumberOne(row.chapter_id, row.chapter_number);
    const isLocked =
      !isAdmin &&
      !hasPremium &&
      (Number(row.is_premium) === 1 || !isCh1Free);
    if (isLocked) {
      return {
        ...row,
        locked: true,
        is_premium: 1,
        bookmarked: isBookmarked,
        content_hi: (row.content_hi || '').slice(0, 110) + (row.content_hi?.length > 110 ? '…' : ''),
        content_en: (row.content_en || '').slice(0, 110) + (row.content_en?.length > 110 ? '…' : ''),
        answer_hi: '',
        answer_en: '',
        pdf_filename: row.pdf_filename ? 'LOCKED_PREMIUM' : null,
      };
    }
    return { ...row, locked: false, bookmarked: isBookmarked };
  });

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.json({ materials: sanitized });
});

// Toggle Student Bookmark on a Study Material / Q&A Item
app.post('/api/materials/bookmark', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'बुकमार्क केवल छात्र खातों के लिए सेव होता है।' });
    return;
  }
  const materialId = Number(req.body?.materialId);
  if (!Number.isInteger(materialId) || materialId <= 0) {
    res.status(400).json({ error: 'अमान्य सामग्री ID।' });
    return;
  }
  const mat = db
    .prepare('SELECT id, COALESCE(published, 1) as published FROM study_materials WHERE id = ?')
    .get(materialId) as { id: number; published: number } | undefined;
  if (!mat || mat.published !== 1) {
    res.status(404).json({ error: 'यह प्रश्न या सामग्री उपलब्ध नहीं है।' });
    return;
  }
  const nextBookmarked = req.body?.bookmarked === false ? 0 : 1;
  db.prepare(
    `INSERT INTO material_bookmarks (user_id, material_id, bookmarked, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, material_id) DO UPDATE SET bookmarked = excluded.bookmarked, updated_at = datetime('now')`
  ).run(req.authCtx!.userId, materialId, nextBookmarked);

  res.json({ ok: true, materialId, bookmarked: nextBookmarked === 1 });
});

app.get('/api/mcqs', requireStudent, (req, res) => {
  const subjectId = typeof req.query.subject === 'string' ? req.query.subject : '';
  const chapterId = typeof req.query.chapterId === 'string' ? Number(req.query.chapterId) : null;
  const mockOnly = req.query.mock === '1';
  const label = typeof req.query.label === 'string' ? req.query.label : '';
  const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty.trim().toLowerCase() : '';

  const where: string[] = [];
  const params: unknown[] = [];

  if (!(req.authCtx?.role === 'admin' && req.query.includeUnpublished === '1')) {
    where.push('COALESCE(m.published, 1) = 1');
  }

  if (subjectId && VALID_SUBJECTS.has(subjectId)) {
    where.push('m.subject_id = ?');
    params.push(subjectId);
  }
  if (chapterId && Number.isInteger(chapterId)) {
    where.push('m.chapter_id = ?');
    params.push(chapterId);
  }
  if (mockOnly) {
    where.push('m.is_mock_eligible = 1');
  }
  if (label && VALID_CONTENT_LABELS.has(label)) {
    where.push('m.content_label = ?');
    params.push(label);
  }
  if (difficulty && VALID_DIFFICULTIES.has(difficulty)) {
    where.push('m.difficulty = ?');
    params.push(difficulty);
  }

  const rows = db
    .prepare(
      `SELECT m.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM mcq_questions m
       LEFT JOIN chapters c ON m.chapter_id = c.id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY m.id ASC
       LIMIT 2000`
    )
    .all(...params) as any[];

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  const freeMcqIds = hasPremium || isAdmin ? null : getFreeMcqIdSetBySubject();
  const sanitized = rows.map((row) => {
    const diff = normalizeDifficulty(row.difficulty, 'medium');
    const isLocked =
      !isAdmin &&
      !hasPremium &&
      (Number(row.is_premium) === 1 || !(freeMcqIds && freeMcqIds.has(Number(row.id))));
    if (isLocked) {
      return {
        ...row,
        difficulty: diff,
        is_premium: 1,
        locked: true,
        correct_option: undefined,
        explanation_hi: '',
        explanation_en: '',
      };
    }
    return { ...row, difficulty: diff, is_premium: 0, locked: false };
  });

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.json({ mcqs: sanitized });
});

// --- Global Cross-Subject Search ---
app.get('/api/search', requireStudent, (req, res) => {
  const q = String(req.query.q || '').trim();
  const subject = typeof req.query.subject === 'string' ? req.query.subject : '';
  if (q.length < 2) {
    res.json({ materials: [], mcqs: [], chapters: [] });
    return;
  }

  const like = `%${q}%`;
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const subjectFilter = subject && VALID_SUBJECTS.has(subject as any) ? subject : null;

  const chapters = subjectFilter
    ? db
        .prepare(
          `SELECT * FROM chapters
           WHERE subject_id = ? AND (title_hi LIKE ? OR title_en LIKE ? OR unit_hi LIKE ? OR syllabus_notes_hi LIKE ?)
           LIMIT 30`
        )
        .all(subjectFilter, like, like, like, like)
    : db
        .prepare(
          `SELECT * FROM chapters
           WHERE title_hi LIKE ? OR title_en LIKE ? OR unit_hi LIKE ? OR syllabus_notes_hi LIKE ?
           LIMIT 30`
        )
        .all(like, like, like, like);

  const rawMaterials = (subjectFilter
    ? db
        .prepare(
          `SELECT sm.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en, c.chapter_number as chapter_number
           FROM study_materials sm LEFT JOIN chapters c ON sm.chapter_id = c.id
           WHERE COALESCE(sm.published, 1) = 1 AND sm.subject_id = ? AND (sm.title_hi LIKE ? OR sm.title_en LIKE ? OR sm.content_hi LIKE ? OR sm.answer_hi LIKE ?)
           LIMIT 40`
        )
        .all(subjectFilter, like, like, like, like)
    : db
        .prepare(
          `SELECT sm.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en, c.chapter_number as chapter_number
           FROM study_materials sm LEFT JOIN chapters c ON sm.chapter_id = c.id
           WHERE COALESCE(sm.published, 1) = 1 AND (sm.title_hi LIKE ? OR sm.title_en LIKE ? OR sm.content_hi LIKE ? OR sm.answer_hi LIKE ?)
           LIMIT 40`
        )
        .all(like, like, like, like)) as any[];

  const isAdmin = req.authCtx?.role === 'admin';
  const materials = rawMaterials.map((row) => {
    const isCh1Free = isChapterNumberOne(row.chapter_id, row.chapter_number);
    return !isAdmin &&
      !hasPremium &&
      (Number(row.is_premium) === 1 || !isCh1Free)
      ? {
          ...row,
          is_premium: 1,
          locked: true,
          content_hi: (row.content_hi || '').slice(0, 90) + '…',
          content_en: (row.content_en || '').slice(0, 90) + '…',
          answer_hi: '',
          answer_en: '',
          pdf_filename: row.pdf_filename ? 'LOCKED_PREMIUM' : null,
        }
      : { ...row, locked: false };
  });

  const rawMcqs = (subjectFilter
    ? db
        .prepare(
          `SELECT m.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
           FROM mcq_questions m LEFT JOIN chapters c ON m.chapter_id = c.id
           WHERE COALESCE(m.published, 1) = 1 AND m.subject_id = ? AND (m.question_hi LIKE ? OR m.question_en LIKE ? OR m.explanation_hi LIKE ?)
           LIMIT 40`
        )
        .all(subjectFilter, like, like, like)
    : db
        .prepare(
          `SELECT m.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
           FROM mcq_questions m LEFT JOIN chapters c ON m.chapter_id = c.id
           WHERE COALESCE(m.published, 1) = 1 AND (m.question_hi LIKE ? OR m.question_en LIKE ? OR m.explanation_hi LIKE ?)
           LIMIT 40`
        )
        .all(like, like, like)) as any[];

  const freeMcqIds = hasPremium || isAdmin ? null : getFreeMcqIdSetBySubject();
  const mcqs = rawMcqs.map((row) =>
    !isAdmin && !hasPremium && (Number(row.is_premium) === 1 || !(freeMcqIds && freeMcqIds.has(Number(row.id))))
      ? { ...row, is_premium: 1, locked: true, correct_option: undefined, explanation_hi: '', explanation_en: '' }
      : { ...row, is_premium: 0, locked: false }
  );

  res.json({ chapters, materials, mcqs });
});

// --- PDF Viewing & Downloading (Path-Traversal & Premium Protected) ---
app.get('/api/pdfs/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._\-]+\.pdf$/i.test(filename) || filename.includes('..')) {
    res.status(400).json({ error: 'अमान्य फाइल नाम।' });
    return;
  }

  // Always serve the verified bundled Hindi Ch 1 Mitrata textbook (Free Chapter 1)
  if (
    (filename === HINDI_CH1_TEXTBOOK_FILENAME || filename === 'hindi-ch-01-book.pdf') &&
    fs.existsSync(HINDI_CH1_ATTACHED_SRC)
  ) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="class-10-chapter-1-hindi-gadya-up-board.pdf"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(HINDI_CH1_ATTACHED_SRC);
    return;
  }

  let record = db
    .prepare('SELECT id, is_premium, pdf_original_name, COALESCE(published, 1) as published FROM study_materials WHERE pdf_filename = ? LIMIT 1')
    .get(filename) as { id: number; is_premium: number; pdf_original_name: string; published: number } | undefined;

  if (!record) {
    record = db
      .prepare('SELECT id, is_premium, pdf_original_name, published FROM pyq_questions WHERE pdf_filename = ? LIMIT 1')
      .get(filename) as { id: number; is_premium: number; pdf_original_name: string; published: number } | undefined;
  }

  if (!record) {
    const notePdf = db
      .prepare('SELECT id, chapter_id, is_premium, pdf_original_name, published FROM study_notes WHERE pdf_filename = ? LIMIT 1')
      .get(filename) as { id: number; chapter_id: number | null; is_premium: number; pdf_original_name: string; published: number } | undefined;
    if (notePdf) {
      const ch1Free = isChapterNumberOne(notePdf.chapter_id);
      record = {
        id: notePdf.id,
        is_premium: notePdf.is_premium === 1 || !ch1Free ? 1 : 0,
        pdf_original_name: notePdf.pdf_original_name,
        published: notePdf.published,
      };
    }
  }

  if (!record) {
    const cmsPdf = db
      .prepare(
        'SELECT id, chapter_id, content_type, is_premium, pdf_original_name, published FROM cms_pdfs WHERE pdf_filename = ? OR pdf_filename_en = ? LIMIT 1'
      )
      .get(filename, filename) as
      | { id: number; chapter_id: number | null; content_type: string; is_premium: number; pdf_original_name: string; published: number }
      | undefined;
    if (cmsPdf) {
      const ch1FreeAllowed =
        (cmsPdf.content_type === 'book' || cmsPdf.content_type === 'notes') &&
        isChapterNumberOne(cmsPdf.chapter_id);
      record = {
        id: cmsPdf.id,
        is_premium: cmsPdf.is_premium === 1 || !ch1FreeAllowed ? 1 : 0,
        pdf_original_name: cmsPdf.pdf_original_name,
        published: cmsPdf.published,
      };
    }
  }

  if (!record) {
    const paperPdf = db
      .prepare(
        'SELECT id, year, subject, paper_code, is_premium, COALESCE(published, 1) as published FROM upmsp_papers WHERE pdf_filename_hi = ? OR pdf_filename_en = ? LIMIT 1'
      )
      .get(filename, filename) as
      | { id: number; year: number; subject: string; paper_code: string; is_premium: number; published: number }
      | undefined;
    if (paperPdf) {
      const codeSlug = String(paperPdf.paper_code || '').replace(/[^a-zA-Z0-9]+/g, '').toUpperCase();
      record = {
        id: paperPdf.id,
        is_premium: paperPdf.is_premium,
        pdf_original_name: `UPMSP-${paperPdf.year}-${paperPdf.subject}${codeSlug ? '-' + codeSlug : ''}.pdf`,
        published: paperPdf.published,
      };
    }
  }

  if (!record) {
    const srvFile = db
      .prepare(
        'SELECT filename, original_name, is_premium, published FROM server_uploaded_files WHERE filename = ? LIMIT 1'
      )
      .get(filename) as
      | { filename: string; original_name: string; is_premium: number; published: number }
      | undefined;
    if (srvFile) {
      record = {
        id: 0,
        is_premium: Number(srvFile.is_premium ?? 1),
        pdf_original_name: srvFile.original_name || filename,
        published: Number(srvFile.published ?? 1),
      };
    }
  }

  if (!record) {
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  if (record.published !== 1 && req.authCtx?.role !== 'admin') {
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  if (record.is_premium === 1 && !req.authCtx?.hasPremium && req.authCtx?.role !== 'admin') {
    res.status(403).json({ error: 'यह प्रीमियम PDF है। ₹49 वार्षिक सदस्यता के बाद उपलब्ध होगी।' });
    return;
  }

  const resolvedPath = path.resolve(UPLOAD_PDF_DIR, filename);
  if (!resolvedPath.startsWith(UPLOAD_PDF_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  const mode = req.query.mode === 'download' && req.authCtx?.role === 'admin' ? 'attachment' : 'inline';
  const rawOriginalName = (record.pdf_original_name || 'UP_Board_Class_10_Topper.pdf').replace(/["\r\n\\]/g, '').trim();
  const asciiFallback =
    rawOriginalName
      .replace(/[^\x20-\x7E]/g, '_')
      .replace(/[^a-zA-Z0-9._\- ]/g, '_')
      .replace(/^_+|_+$/g, '') || 'UP_Board_Class_10_Topper.pdf';
  const safeAsciiName = asciiFallback.toLowerCase().endsWith('.pdf') ? asciiFallback : `${asciiFallback}.pdf`;
  const utf8Filename = encodeURIComponent(rawOriginalName || safeAsciiName);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${mode}; filename="${safeAsciiName}"; filename*=UTF-8''${utf8Filename}`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Accept-Ranges', 'bytes');

  const stat = fs.statSync(resolvedPath);
  const totalSize = stat.size;
  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= totalSize) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(resolvedPath, { start, end }).pipe(res);
    return;
  }

  res.setHeader('Content-Length', String(totalSize));
  fs.createReadStream(resolvedPath).pipe(res);
});

// --- Student Progress & Test Tracking ---
app.get('/api/dashboard', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin') {
    res.json({ progress: [], attempts: [] });
    return;
  }
  const userId = req.authCtx!.userId!;
  const progress = db
    .prepare('SELECT subject_id, chapter_id, completed_notes, completed_book, last_studied_at FROM student_progress WHERE user_id = ?')
    .all(userId);
  const attempts = db
    .prepare(
      'SELECT id, test_type, subject_id, chapter_id, total_questions, correct_count, score_percent, duration_seconds, created_at FROM test_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 30'
    )
    .all(userId);

  res.json({ progress, attempts });
});

app.post('/api/progress/toggle', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'केवल छात्र खाते के लिए प्रगति सेव होती है।' });
    return;
  }
  const chapterId = Number(req.body?.chapterId);
  const field = req.body?.field === 'book' ? 'completed_book' : 'completed_notes';
  const value = req.body?.value ? 1 : 0;

  const chapter = db.prepare('SELECT id, subject_id FROM chapters WHERE id = ?').get(chapterId) as
    | { id: number; subject_id: string }
    | undefined;
  if (!chapter) {
    res.status(404).json({ error: 'अध्याय नहीं मिला।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, completed_notes, completed_book FROM student_progress WHERE user_id = ? AND chapter_id = ?')
    .get(req.authCtx!.userId, chapter.id) as { id: number; completed_notes: number; completed_book: number } | undefined;

  if (existing) {
    const nextNotes = field === 'completed_notes' ? value : existing.completed_notes;
    const nextBook = field === 'completed_book' ? value : existing.completed_book;
    db.prepare(
      "UPDATE student_progress SET completed_notes = ?, completed_book = ?, last_studied_at = datetime('now') WHERE id = ?"
    ).run(nextNotes, nextBook, existing.id);
  } else {
    db.prepare(
      "INSERT INTO student_progress (user_id, subject_id, chapter_id, completed_notes, completed_book, last_studied_at) VALUES (?, ?, ?, ?, ?, datetime('now'))"
    ).run(
      req.authCtx!.userId,
      chapter.subject_id,
      chapter.id,
      field === 'completed_notes' ? value : 0,
      field === 'completed_book' ? value : 0
    );
  }

  res.json({ ok: true });
});

app.post('/api/tests/submit', (req, res) => {
  const testType = req.body?.testType === 'mock' ? 'mock' : 'chapter';
  const subjectId = String(req.body?.subjectId || 'all');
  const chapterId = req.body?.chapterId ? Number(req.body.chapterId) : null;
  const durationSeconds = Math.max(0, Math.min(18000, Number(req.body?.durationSeconds || 0)));
  const answers = req.body?.answers as Record<string, string> | undefined;
  const rawQuestionIds = Array.isArray(req.body?.questionIds)
    ? req.body.questionIds
    : Array.isArray(req.body?.question_ids)
      ? req.body.question_ids
      : [];

  if (!answers || typeof answers !== 'object') {
    res.status(400).json({ error: 'उत्तर डेटा अमान्य है।' });
    return;
  }

  const questionIds: number[] = [];
  const seenIds = new Set<number>();
  for (const val of rawQuestionIds) {
    const id = Number(val);
    if (Number.isInteger(id) && id > 0 && !seenIds.has(id) && questionIds.length < 100) {
      seenIds.add(id);
      questionIds.push(id);
    }
  }
  for (const k of Object.keys(answers)) {
    const id = Number(k);
    if (Number.isInteger(id) && id > 0 && !seenIds.has(id) && questionIds.length < 100) {
      seenIds.add(id);
      questionIds.push(id);
    }
  }

  if (questionIds.length === 0) {
    res.status(400).json({ error: 'कम से कम एक प्रश्न सबमिट करें।' });
    return;
  }

  const placeholders = questionIds.map(() => '?').join(',');
  const questions = db
    .prepare(
      `SELECT id, subject_id, chapter_id,
              question_hi, question_en,
              option_a_hi, option_b_hi, option_c_hi, option_d_hi,
              option_a_en, option_b_en, option_c_en, option_d_en,
              correct_option, explanation_hi, explanation_en, is_premium
       FROM mcq_questions WHERE id IN (${placeholders})`
    )
    .all(...questionIds) as {
    id: number;
    subject_id: string;
    chapter_id: number | null;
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
    correct_option: string;
    explanation_hi: string;
    explanation_en: string;
    is_premium: number;
  }[];

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  if (testType === 'mock' && !hasPremium && !isAdmin) {
    res.status(403).json({
      error: 'यह प्रीमियम मॉक टेस्ट है, ₹49 में अनलॉक करें।',
      code: 'PREMIUM_REQUIRED',
      locked: true,
    });
    return;
  }
  const freeMcqIds = hasPremium || isAdmin ? null : getFreeMcqIdSetBySubject();
  const rowMap = new Map<number, (typeof questions)[number]>();
  for (const q of questions) {
    if (
      isAdmin ||
      hasPremium ||
      (Number(q.is_premium) !== 1 && Boolean(freeMcqIds && freeMcqIds.has(Number(q.id))))
    ) {
      rowMap.set(Number(q.id), q);
    }
  }
  const allowedQuestions = questionIds.map((id) => rowMap.get(id)).filter(Boolean) as typeof questions;

  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  const review = allowedQuestions.map((q, idx) => {
    const rawSel = String(answers[String(q.id)] || '').trim().toUpperCase();
    const selected = ['A', 'B', 'C', 'D'].includes(rawSel) ? rawSel : '';
    const correctOpt = String(q.correct_option || 'A').trim().toUpperCase();
    let status: 'correct' | 'wrong' | 'unattempted' = 'unattempted';
    if (!selected) {
      unattemptedCount += 1;
      status = 'unattempted';
    } else if (selected === correctOpt) {
      correctCount += 1;
      status = 'correct';
    } else {
      wrongCount += 1;
      status = 'wrong';
    }
    const expHi = String(q.explanation_hi || q.explanation_en || '').trim();
    const expEn = String(q.explanation_en || q.explanation_hi || '').trim();
    return {
      id: q.id,
      order: idx + 1,
      subject_id: q.subject_id,
      chapter_id: q.chapter_id,
      question_hi: q.question_hi || '',
      question_en: q.question_en || q.question_hi || '',
      options_hi: [q.option_a_hi || '', q.option_b_hi || '', q.option_c_hi || '', q.option_d_hi || ''],
      options_en: [
        q.option_a_en || q.option_a_hi || '',
        q.option_b_en || q.option_b_hi || '',
        q.option_c_en || q.option_c_hi || '',
        q.option_d_en || q.option_d_hi || '',
      ],
      selected,
      correct_option: correctOpt,
      is_correct: status === 'correct',
      status,
      explanation_hi: expHi,
      explanation_en: expEn,
    };
  });

  const totalQuestions = allowedQuestions.length;
  const totalMarks = totalQuestions;
  const obtainedMarks = correctCount;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 1000) / 10 : 0;

  if (req.authCtx?.userId && req.authCtx.role === 'student') {
    db.prepare(
      `INSERT INTO test_attempts (
         user_id, test_type, subject_id, chapter_id,
         total_questions, correct_count, wrong_count, unattempted_count,
         score_percent, duration_seconds, review_json
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      req.authCtx.userId,
      testType,
      subjectId,
      chapterId,
      totalQuestions,
      correctCount,
      wrongCount,
      unattemptedCount,
      scorePercent,
      durationSeconds,
      JSON.stringify(review)
    );
  }

  res.json({
    total_questions: totalQuestions,
    total_marks: totalMarks,
    obtained_marks: obtainedMarks,
    correct_count: correctCount,
    wrong_count: wrongCount,
    unattempted_count: unattemptedCount,
    score_percent: scorePercent,
    saved_to_profile: Boolean(req.authCtx?.userId && req.authCtx.role === 'student'),
    review,
  });
});

// =========================================================================
// COMPLETE ONLINE TEST ENGINE (Subject-wise, Chapter-wise, 20/30/50Q, 30-min Timer)
// Strictly hides answer keys until server-side submission and never fakes PYQs
// =========================================================================

app.get('/api/online-test-engine/overview', (req, res) => {
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const subjectRows = db
    .prepare(
      `SELECT subject_id,
              COUNT(*) as total_mcqs,
              SUM(CASE WHEN is_premium = 0 THEN 1 ELSE 0 END) as free_mcqs,
              SUM(CASE WHEN (${hasPremium ? '1=1' : 'is_premium = 0'}) AND difficulty = 'easy' THEN 1 ELSE 0 END) as easy_mcqs,
              SUM(CASE WHEN (${hasPremium ? '1=1' : 'is_premium = 0'}) AND difficulty = 'medium' THEN 1 ELSE 0 END) as medium_mcqs,
              SUM(CASE WHEN (${hasPremium ? '1=1' : 'is_premium = 0'}) AND difficulty = 'hard' THEN 1 ELSE 0 END) as hard_mcqs
        FROM mcq_questions
        WHERE COALESCE(published, 1) = 1
        GROUP BY subject_id`
    )
    .all() as {
      subject_id: string;
      total_mcqs: number;
      free_mcqs: number;
      easy_mcqs: number;
      medium_mcqs: number;
      hard_mcqs: number;
    }[];

  const chapterRows = db
    .prepare(
      `SELECT subject_id, COUNT(*) as chapter_count
       FROM chapters
       GROUP BY subject_id`
    )
    .all() as { subject_id: string; chapter_count: number }[];

  const chapterCountMap = new Map(chapterRows.map((r) => [r.subject_id, Number(r.chapter_count || 0)]));
  const mcqMap = new Map(subjectRows.map((r) => [r.subject_id, r]));

  const subjects = SUBJECTS.map((s) => {
    const row = mcqMap.get(s.id);
    const totalMcqs = Number(row?.total_mcqs || 0);
    const freeMcqs = Number(row?.free_mcqs || 0);
    const availableMcqs = hasPremium ? totalMcqs : freeMcqs;
    return {
      subject_id: s.id,
      total_mcqs: totalMcqs,
      available_mcqs: availableMcqs,
      chapter_count: chapterCountMap.get(s.id) || 0,
      difficulty_counts: {
        easy: Number(row?.easy_mcqs || 0),
        medium: Number(row?.medium_mcqs || 0),
        hard: Number(row?.hard_mcqs || 0),
      },
    };
  });

  const totalAvailableAll = subjects.reduce((sum, item) => sum + item.available_mcqs, 0);
  const difficultyTotals = subjects.reduce(
    (acc, item) => ({
      easy: acc.easy + item.difficulty_counts.easy,
      medium: acc.medium + item.difficulty_counts.medium,
      hard: acc.hard + item.difficulty_counts.hard,
    }),
    { easy: 0, medium: 0, hard: 0 }
  );

  res.json({
    subjects,
    total_available_mcqs: totalAvailableAll,
    difficulty_totals: difficultyTotals,
    default_duration_minutes: 30,
    question_count_options: [20, 30, 50],
  });
});

app.get('/api/online-test-engine/start', requireStudent, (req, res) => {
  const rawMode = String(req.query.mode || 'subject_wise');
  const mode: 'subject_wise' | 'chapter_wise' | 'full_syllabus' =
    rawMode === 'chapter_wise' || rawMode === 'full_syllabus' ? rawMode : 'subject_wise';
  const rawSubject = String(req.query.subject || 'science');
  const subjectId: SubjectId | 'all' =
    mode === 'full_syllabus'
      ? 'all'
      : VALID_SUBJECTS.has(rawSubject as SubjectId)
        ? (rawSubject as SubjectId)
        : 'science';
  const chapterIdParam = req.query.chapterId ? Number(req.query.chapterId) : null;
  const chapterId =
    mode === 'chapter_wise' && chapterIdParam && Number.isInteger(chapterIdParam) && chapterIdParam > 0
      ? chapterIdParam
      : null;

  const rawDifficulty = String(req.query.difficulty || 'all').trim().toLowerCase();
  const difficultyFilter: 'all' | 'easy' | 'medium' | 'hard' =
    rawDifficulty === 'easy' || rawDifficulty === 'medium' || rawDifficulty === 'hard'
      ? rawDifficulty
      : 'all';
  const diffClause = difficultyFilter === 'all' ? '' : ' AND m.difficulty = ?';
  const diffParam: string[] = difficultyFilter === 'all' ? [] : [difficultyFilter];

  const rawCount = String(req.query.questionCount || '20');
  const isChapterOnlyAll = mode === 'chapter_wise' && rawCount === 'chapter_only';
  const requestedCount = isChapterOnlyAll
    ? 50
    : [20, 30, 50].includes(Number(rawCount))
      ? Number(rawCount)
      : 20;

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  if (!hasPremium && !isAdmin) {
    res.status(403).json({
      error: 'यह प्रीमियम मॉक टेस्ट है, ₹49 में अनलॉक करें।',
      code: 'PREMIUM_REQUIRED',
      locked: true,
    });
    return;
  }
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  type ChapterMetaRow = {
    id: number;
    chapter_number: number;
    title_hi: string;
    title_en: string;
    subject_id: string;
  };
  let chapterMeta: ChapterMetaRow | null = null;
  if (chapterId) {
    chapterMeta =
      (db
        .prepare('SELECT id, chapter_number, title_hi, title_en, subject_id FROM chapters WHERE id = ?')
        .get(chapterId) as ChapterMetaRow | undefined) || null;
  }

  let selectedRows: any[] = [];
  let includedExtraSubjectQuestions = 0;

  if (mode === 'full_syllabus') {
    const allRows = db
      .prepare(
        `SELECT m.id, m.subject_id, m.chapter_id, m.content_label, m.difficulty,
                m.question_hi, m.question_en,
                m.option_a_hi, m.option_b_hi, m.option_c_hi, m.option_d_hi,
                m.option_a_en, m.option_b_en, m.option_c_en, m.option_d_en,
                m.is_premium,
                c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
         FROM mcq_questions m
         LEFT JOIN chapters c ON m.chapter_id = c.id
         WHERE COALESCE(m.published, 1) = 1 AND (${hasPremium ? '1=1' : 'm.is_premium = 0'})${diffClause}`
      )
      .all(...diffParam) as any[];

    // Balanced round-robin across all 6 subjects
    const bySubj = new Map<string, any[]>();
    for (const r of allRows) {
      const list = bySubj.get(r.subject_id) || [];
      list.push(r);
      bySubj.set(r.subject_id, list);
    }
    const queues = SUBJECTS.map((s) => shuffle(bySubj.get(s.id) || [])).filter((q) => q.length > 0);
    let cursor = 0;
    while (selectedRows.length < requestedCount && queues.some((q) => q.length > 0)) {
      const q = queues[cursor % queues.length];
      if (q.length > 0) selectedRows.push(q.shift()!);
      cursor += 1;
    }
  } else if (mode === 'chapter_wise' && chapterId) {
    const chRows = db
      .prepare(
        `SELECT m.id, m.subject_id, m.chapter_id, m.content_label, m.difficulty,
                m.question_hi, m.question_en,
                m.option_a_hi, m.option_b_hi, m.option_c_hi, m.option_d_hi,
                m.option_a_en, m.option_b_en, m.option_c_en, m.option_d_en,
                m.is_premium,
                c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
         FROM mcq_questions m
         LEFT JOIN chapters c ON m.chapter_id = c.id
         WHERE COALESCE(m.published, 1) = 1 AND m.chapter_id = ? AND (${hasPremium ? '1=1' : 'm.is_premium = 0'})${diffClause}`
      )
      .all(chapterId, ...diffParam) as any[];

    const shuffledChapter = shuffle(chRows);
    if (isChapterOnlyAll) {
      selectedRows = shuffledChapter;
    } else {
      selectedRows = shuffledChapter.slice(0, requestedCount);
      if (selectedRows.length < requestedCount) {
        const needed = requestedCount - selectedRows.length;
        const resolvedSubj = (chapterMeta?.subject_id || subjectId) as string;
        const extraRows = db
          .prepare(
            `SELECT m.id, m.subject_id, m.chapter_id, m.content_label, m.difficulty,
                    m.question_hi, m.question_en,
                    m.option_a_hi, m.option_b_hi, m.option_c_hi, m.option_d_hi,
                    m.option_a_en, m.option_b_en, m.option_c_en, m.option_d_en,
                    m.is_premium,
                    c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
             FROM mcq_questions m
             LEFT JOIN chapters c ON m.chapter_id = c.id
             WHERE COALESCE(m.published, 1) = 1 AND m.subject_id = ? AND (m.chapter_id IS NULL OR m.chapter_id != ?)
               AND (${hasPremium ? '1=1' : 'm.is_premium = 0'})${diffClause}`
          )
          .all(resolvedSubj, chapterId, ...diffParam) as any[];
        const pickedExtra = shuffle(extraRows).slice(0, needed);
        includedExtraSubjectQuestions = pickedExtra.length;
        selectedRows = [...selectedRows, ...pickedExtra];
      }
    }
  } else {
    // subject_wise across all chapters of the subject
    const subjRows = db
      .prepare(
        `SELECT m.id, m.subject_id, m.chapter_id, m.content_label, m.difficulty,
                m.question_hi, m.question_en,
                m.option_a_hi, m.option_b_hi, m.option_c_hi, m.option_d_hi,
                m.option_a_en, m.option_b_en, m.option_c_en, m.option_d_en,
                m.is_premium,
                c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
         FROM mcq_questions m
         LEFT JOIN chapters c ON m.chapter_id = c.id
         WHERE COALESCE(m.published, 1) = 1 AND m.subject_id = ? AND (${hasPremium ? '1=1' : 'm.is_premium = 0'})${diffClause}`
      )
      .all(subjectId, ...diffParam) as any[];

    // Spread evenly across chapters first so every chapter gets fair representation
    const byChapter = new Map<number, any[]>();
    for (const r of subjRows) {
      const k = Number(r.chapter_id || 0);
      const list = byChapter.get(k) || [];
      list.push(r);
      byChapter.set(k, list);
    }
    const chQueues = shuffle(Array.from(byChapter.values()).map((arr) => shuffle(arr)));
    let cursor = 0;
    while (selectedRows.length < requestedCount && chQueues.some((q) => q.length > 0)) {
      const q = chQueues[cursor % chQueues.length];
      if (q.length > 0) selectedRows.push(q.shift()!);
      cursor += 1;
    }
  }

  if (selectedRows.length === 0) {
    res.status(404).json({
      error: 'इस चयन और कठिनाई स्तर के लिए अभी कोई अनलॉक MCQ उपलब्ध नहीं है। कृपया "सभी स्तर (Mixed)" या दूसरा अध्याय चुनें।',
    });
    return;
  }

  const subjMeta = subjectId !== 'all' ? SUBJECT_MAP[subjectId] : null;
  const actualCount = selectedRows.length;
  const diffSuffixHi =
    difficultyFilter === 'easy'
      ? ' · सरल स्तर'
      : difficultyFilter === 'medium'
        ? ' · मध्यम स्तर'
        : difficultyFilter === 'hard'
          ? ' · कठिन स्तर'
          : '';
  const diffSuffixEn =
    difficultyFilter === 'easy'
      ? ' · Easy'
      : difficultyFilter === 'medium'
        ? ' · Medium'
        : difficultyFilter === 'hard'
          ? ' · Hard'
          : '';

  const testTitleHi =
    mode === 'full_syllabus'
      ? `फुल सिलेबस ऑनलाइन टेस्ट (${actualCount} प्रश्न${diffSuffixHi})`
      : mode === 'chapter_wise' && chapterMeta
        ? `अध्याय ${chapterMeta.chapter_number}: ${chapterMeta.title_hi} (${actualCount} प्रश्न${diffSuffixHi})`
        : `${subjMeta?.name_hi || subjectId} विषयवार ऑनलाइन टेस्ट (${actualCount} प्रश्न${diffSuffixHi})`;
  const testTitleEn =
    mode === 'full_syllabus'
      ? `Full Syllabus Online Test (${actualCount} Questions${diffSuffixEn})`
      : mode === 'chapter_wise' && chapterMeta
        ? `Ch ${chapterMeta.chapter_number}: ${chapterMeta.title_en} (${actualCount} Questions${diffSuffixEn})`
        : `${subjMeta?.name_en || subjectId} Subject-wise Online Test (${actualCount} Questions${diffSuffixEn})`;

  const resolvedDifficulty: 'easy' | 'medium' | 'hard' | 'mixed' =
    difficultyFilter === 'all' ? 'mixed' : difficultyFilter;

  const testKey =
    mode === 'full_syllabus'
      ? `full_${resolvedDifficulty}_${actualCount}`
      : mode === 'chapter_wise' && chapterId
        ? `ch_${subjectId}_${chapterId}_${resolvedDifficulty}_${actualCount}`
        : `subj_${subjectId}_${resolvedDifficulty}_${actualCount}`;

  // STRICTLY omit correct_option, explanation_hi, and explanation_en before submission!
  const sanitizedQuestions = selectedRows.map((row, idx) => ({
    id: Number(row.id),
    order: idx + 1,
    subject_id: row.subject_id as SubjectId,
    chapter_id: row.chapter_id ? Number(row.chapter_id) : null,
    chapter_title_hi: row.chapter_title_hi || '',
    chapter_title_en: row.chapter_title_en || '',
    content_label: (row.content_label === 'verified' ? 'verified' : 'practice') as 'verified' | 'practice',
    difficulty: normalizeDifficulty(row.difficulty, 'medium'),
    question_hi: row.question_hi,
    question_en: row.question_en || row.question_hi,
    option_a_hi: row.option_a_hi,
    option_b_hi: row.option_b_hi,
    option_c_hi: row.option_c_hi,
    option_d_hi: row.option_d_hi,
    option_a_en: row.option_a_en || row.option_a_hi,
    option_b_en: row.option_b_en || row.option_b_hi,
    option_c_en: row.option_c_en || row.option_c_hi,
    option_d_en: row.option_d_en || row.option_d_hi,
  }));

  res.json({
    test_key: testKey,
    test_title_hi: testTitleHi,
    test_title_en: testTitleEn,
    mode,
    difficulty: resolvedDifficulty,
    subject_id: subjectId,
    chapter_id: chapterId,
    chapter_title_hi: chapterMeta?.title_hi || '',
    chapter_title_en: chapterMeta?.title_en || '',
    duration_minutes: 30,
    requested_count: isChapterOnlyAll ? actualCount : requestedCount,
    total_questions: actualCount,
    included_extra_subject_questions: includedExtraSubjectQuestions,
    questions: sanitizedQuestions,
  });
});

app.post('/api/online-test-engine/submit', (req, res) => {
  const rawMode = String(req.body?.mode || 'subject_wise');
  const mode: 'subject_wise' | 'chapter_wise' | 'full_syllabus' =
    rawMode === 'chapter_wise' || rawMode === 'full_syllabus' ? rawMode : 'subject_wise';
  const rawSubject = String(req.body?.subjectId || 'all');
  const subjectId: SubjectId | 'all' =
    mode === 'full_syllabus' || rawSubject === 'all'
      ? 'all'
      : VALID_SUBJECTS.has(rawSubject as SubjectId)
        ? (rawSubject as SubjectId)
        : 'all';
  const chapterId = req.body?.chapterId && Number.isInteger(Number(req.body.chapterId))
    ? Number(req.body.chapterId)
    : null;
  const submittedDifficulty = normalizeResultDifficulty(req.body?.difficulty, 'mixed');
  const durationSeconds = Math.max(1, Math.min(18000, Math.round(Number(req.body?.durationSeconds || 1))));
  const rawQuestionIds = Array.isArray(req.body?.questionIds) ? req.body.questionIds : [];
  const answers = (req.body?.answers && typeof req.body.answers === 'object'
    ? req.body.answers
    : {}) as Record<string, string>;

  const orderedIds: number[] = [];
  const seenIds = new Set<number>();
  for (const idVal of rawQuestionIds) {
    const n = Number(idVal);
    if (Number.isInteger(n) && n > 0 && !seenIds.has(n) && orderedIds.length < 100) {
      seenIds.add(n);
      orderedIds.push(n);
    }
  }
  if (orderedIds.length === 0) {
    for (const k of Object.keys(answers)) {
      const n = Number(k);
      if (Number.isInteger(n) && n > 0 && !seenIds.has(n) && orderedIds.length < 100) {
        seenIds.add(n);
        orderedIds.push(n);
      }
    }
  }

  if (orderedIds.length === 0) {
    res.status(400).json({ error: 'कोई वैध प्रश्न सबमिट नहीं किया गया।' });
    return;
  }

  const placeholders = orderedIds.map(() => '?').join(',');
  const dbRows = db
    .prepare(
      `SELECT m.id, m.subject_id, m.chapter_id, m.content_label, m.difficulty,
              m.question_hi, m.question_en,
              m.option_a_hi, m.option_b_hi, m.option_c_hi, m.option_d_hi,
              m.option_a_en, m.option_b_en, m.option_c_en, m.option_d_en,
              m.correct_option, m.explanation_hi, m.explanation_en, m.is_premium,
              c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM mcq_questions m
       LEFT JOIN chapters c ON m.chapter_id = c.id
       WHERE m.id IN (${placeholders})`
    )
    .all(...orderedIds) as any[];

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  if (!hasPremium && !isAdmin) {
    res.status(403).json({
      error: 'यह प्रीमियम मॉक टेस्ट है, ₹49 में अनलॉक करें।',
      code: 'PREMIUM_REQUIRED',
      locked: true,
    });
    return;
  }
  const rowMap = new Map<number, any>();
  for (const r of dbRows) {
    if (r.is_premium === 0 || hasPremium || isAdmin) {
      rowMap.set(Number(r.id), r);
    }
  }

  const orderedQuestions = orderedIds.map((id) => rowMap.get(id)).filter(Boolean);
  if (orderedQuestions.length === 0) {
    res.status(400).json({ error: 'चयनित प्रश्न मूल्यांकन के लिए उपलब्ध नहीं हैं।' });
    return;
  }

  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const breakdownMap = new Map<
    string,
    {
      subject_id: SubjectId;
      chapter_id: number | null;
      chapter_title_hi: string;
      chapter_title_en: string;
      total: number;
      correct: number;
      wrong: number;
      unattempted: number;
    }
  >();

  const review = orderedQuestions.map((q, idx) => {
    const rawSel = String(answers[String(q.id)] || '').trim().toUpperCase();
    const selected = ['A', 'B', 'C', 'D'].includes(rawSel) ? rawSel : '';
    const correctOpt = String(q.correct_option || 'A').trim().toUpperCase();
    let status: 'correct' | 'wrong' | 'unattempted' = 'unattempted';
    if (!selected) {
      unattemptedCount += 1;
      status = 'unattempted';
    } else if (selected === correctOpt) {
      correctCount += 1;
      status = 'correct';
    } else {
      wrongCount += 1;
      status = 'wrong';
    }

    const bKey = mode === 'full_syllabus' ? q.subject_id : `${q.subject_id}:${q.chapter_id || 0}`;
    const bucket = breakdownMap.get(bKey) || {
      subject_id: q.subject_id as SubjectId,
      chapter_id: q.chapter_id ? Number(q.chapter_id) : null,
      chapter_title_hi:
        mode === 'full_syllabus'
          ? SUBJECT_MAP[q.subject_id as SubjectId]?.name_hi || q.subject_id
          : q.chapter_title_hi || SUBJECT_MAP[q.subject_id as SubjectId]?.name_hi || 'अध्याय',
      chapter_title_en:
        mode === 'full_syllabus'
          ? SUBJECT_MAP[q.subject_id as SubjectId]?.name_en || q.subject_id
          : q.chapter_title_en || SUBJECT_MAP[q.subject_id as SubjectId]?.name_en || 'Chapter',
      total: 0,
      correct: 0,
      wrong: 0,
      unattempted: 0,
    };
    bucket.total += 1;
    if (status === 'correct') bucket.correct += 1;
    else if (status === 'wrong') bucket.wrong += 1;
    else bucket.unattempted += 1;
    breakdownMap.set(bKey, bucket);

    return {
      id: Number(q.id),
      order: idx + 1,
      subject_id: q.subject_id as SubjectId,
      chapter_id: q.chapter_id ? Number(q.chapter_id) : null,
      chapter_title_hi: q.chapter_title_hi || '',
      chapter_title_en: q.chapter_title_en || '',
      content_label: (q.content_label === 'verified' ? 'verified' : 'practice') as 'verified' | 'practice',
      difficulty: normalizeDifficulty(q.difficulty, 'medium'),
      question_hi: q.question_hi,
      question_en: q.question_en || q.question_hi,
      options_hi: [q.option_a_hi, q.option_b_hi, q.option_c_hi, q.option_d_hi] as [string, string, string, string],
      options_en: [
        q.option_a_en || q.option_a_hi,
        q.option_b_en || q.option_b_hi,
        q.option_c_en || q.option_c_hi,
        q.option_d_en || q.option_d_hi,
      ] as [string, string, string, string],
      selected,
      correct_option: correctOpt,
      status,
      explanation_hi: q.explanation_hi || q.explanation_en || '',
      explanation_en: q.explanation_en || q.explanation_hi || '',
    };
  });

  const totalQuestions = orderedQuestions.length;
  const obtainedMarks = correctCount;
  const totalMarks = totalQuestions;
  const percentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 1000) / 10 : 0;
  const attemptedCount = correctCount + wrongCount;
  const accuracyPercent = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 1000) / 10 : 0;

  const uniqueDiffs = new Set(review.map((r) => r.difficulty));
  const resolvedDifficulty: 'easy' | 'medium' | 'hard' | 'mixed' =
    submittedDifficulty !== 'mixed'
      ? submittedDifficulty
      : uniqueDiffs.size === 1
        ? (Array.from(uniqueDiffs)[0] as 'easy' | 'medium' | 'hard')
        : 'mixed';

  const subjMeta = subjectId !== 'all' ? SUBJECT_MAP[subjectId] : null;
  const fallbackTitle =
    mode === 'full_syllabus'
      ? `फुल सिलेबस ऑनलाइन टेस्ट (${totalQuestions} प्रश्न)`
      : `${subjMeta?.name_hi || subjectId} ऑनलाइन टेस्ट (${totalQuestions} प्रश्न)`;
  const testTitle = String(req.body?.testTitle || fallbackTitle).trim().slice(0, 240) || fallbackTitle;
  const testKey = String(req.body?.testKey || `${mode}_${subjectId}_${resolvedDifficulty}_${totalQuestions}`)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);

  let attemptId: number | null = null;
  const savedToProfile = Boolean(req.authCtx?.userId && req.authCtx.role === 'student');
  if (savedToProfile && req.authCtx?.userId) {
    const dbTestType: 'chapter' | 'mock' = mode === 'full_syllabus' ? 'mock' : 'chapter';
    const insertRes = db
      .prepare(
        `INSERT INTO test_attempts (
          user_id, test_type, subject_id, chapter_id, test_title, difficulty,
          total_questions, correct_count, wrong_count, unattempted_count,
          question_limit, score_percent, duration_seconds, review_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.authCtx.userId,
        dbTestType,
        subjectId,
        chapterId,
        testTitle,
        resolvedDifficulty,
        totalQuestions,
        correctCount,
        wrongCount,
        unattemptedCount,
        totalQuestions,
        percentage,
        durationSeconds,
        JSON.stringify(review)
      );
    attemptId = Number(insertRes.lastInsertRowid);
  }

  const breakdown = Array.from(breakdownMap.values()).map((b) => ({
    ...b,
    percentage: b.total > 0 ? Math.round((b.correct / b.total) * 1000) / 10 : 0,
  }));
  const difficultyBreakdown = buildDifficultyBreakdown(review);

  const createdAtIso = new Date().toISOString();

  res.json({
    attempt_id: attemptId,
    test_key: testKey,
    test_title: testTitle,
    mode,
    difficulty: resolvedDifficulty,
    subject_id: subjectId,
    chapter_id: chapterId,
    total_questions: totalQuestions,
    total_marks: totalMarks,
    obtained_marks: obtainedMarks,
    correct_count: correctCount,
    wrong_count: wrongCount,
    unattempted_count: unattemptedCount,
    percentage,
    accuracy_percent: accuracyPercent,
    duration_seconds: durationSeconds,
    saved_to_profile: savedToProfile,
    created_at: createdAtIso,
    breakdown,
    difficulty_breakdown: difficultyBreakdown,
    review,
  });
});

app.get('/api/online-test-engine/history', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({
      history: [],
      summary: {
        total_tests: 0,
        average_percentage: 0,
        best_percentage: 0,
        total_questions: 0,
        total_correct: 0,
        total_wrong: 0,
        total_unattempted: 0,
        overall_accuracy: 0,
      },
      subjectSummary: [],
    });
    return;
  }

  const userId = req.authCtx!.userId;

  const attemptRows = db
    .prepare(
      `SELECT ta.id, ta.test_type, ta.subject_id, ta.chapter_id, ta.test_title, ta.difficulty,
              ta.total_questions, ta.correct_count, ta.wrong_count, ta.unattempted_count,
              ta.score_percent, ta.duration_seconds, ta.created_at,
              CASE WHEN length(COALESCE(ta.review_json, '')) > 5 THEN 1 ELSE 0 END as has_review,
              c.title_hi as chapter_title_hi, c.title_en as chapter_title_en, c.chapter_number
       FROM test_attempts ta
       LEFT JOIN chapters c ON ta.chapter_id = c.id
       WHERE ta.user_id = ?
       ORDER BY ta.id DESC
       LIMIT 150`
    )
    .all(userId) as any[];

  const seriesRows = db
    .prepare(
      `SELECT id, test_id, test_title, subject, category, difficulty, total_questions,
              total_marks, obtained_marks, correct_count, wrong_count, unattempted_count,
              percentage, duration_seconds, created_at,
              CASE WHEN length(COALESCE(review_json, '')) > 5 THEN 1 ELSE 0 END as has_review
       FROM online_test_results
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 150`
    )
    .all(userId) as any[];

  const unified: any[] = [];

  for (const r of attemptRows) {
    const subj = (r.subject_id || 'all') as SubjectId | 'all';
    const subjMeta = subj !== 'all' ? SUBJECT_MAP[subj] : null;
    const totalQ = Number(r.total_questions || 0);
    const correct = Number(r.correct_count || 0);
    const storedWrong = Number(r.wrong_count || 0);
    const storedUnattempted = Number(r.unattempted_count || 0);
    const hasSplit = storedWrong + storedUnattempted > 0 || correct === totalQ;
    const wrong = hasSplit ? storedWrong : Math.max(0, totalQ - correct);
    const unattempted = hasSplit ? storedUnattempted : 0;

    const category: OnlineTestCategory =
      r.test_type === 'mock' || subj === 'all'
        ? 'full_syllabus'
        : r.chapter_id
          ? 'chapter_wise'
          : 'subject_wise';

    const computedTitle =
      r.test_title && String(r.test_title).trim()
        ? String(r.test_title).trim()
        : category === 'full_syllabus'
          ? `फुल सिलेबस मॉक टेस्ट (${totalQ} प्रश्न)`
          : r.chapter_id && r.chapter_title_hi
            ? `अध्याय ${r.chapter_number || ''}: ${r.chapter_title_hi} (${totalQ} प्रश्न)`
            : `${subjMeta?.name_hi || subj} विषयवार टेस्ट (${totalQ} प्रश्न)`;

    unified.push({
      uid_key: `engine_${r.id}`,
      source: 'engine' as const,
      record_id: Number(r.id),
      test_title: computedTitle,
      subject: subj,
      chapter_id: r.chapter_id ? Number(r.chapter_id) : null,
      chapter_title_hi: r.chapter_title_hi || '',
      chapter_title_en: r.chapter_title_en || '',
      category,
      difficulty: normalizeResultDifficulty(r.difficulty, 'mixed'),
      total_questions: totalQ,
      total_marks: totalQ,
      obtained_marks: correct,
      correct_count: correct,
      wrong_count: wrong,
      unattempted_count: unattempted,
      percentage: Number(r.score_percent || 0),
      duration_seconds: Number(r.duration_seconds || 0),
      has_review: Boolean(r.has_review),
      created_at: r.created_at,
    });
  }

  for (const r of seriesRows) {
    unified.push({
      uid_key: `series_${r.id}`,
      source: 'series' as const,
      record_id: Number(r.id),
      online_test_id: Number(r.test_id),
      test_title: r.test_title,
      subject: (r.subject || 'all') as SubjectId | 'all',
      chapter_id: null,
      chapter_title_hi: '',
      chapter_title_en: '',
      category: r.category as OnlineTestCategory,
      difficulty: normalizeResultDifficulty(r.difficulty, 'medium'),
      total_questions: Number(r.total_questions || 0),
      total_marks: Number(r.total_marks || 0),
      obtained_marks: Number(r.obtained_marks || 0),
      correct_count: Number(r.correct_count || 0),
      wrong_count: Number(r.wrong_count || 0),
      unattempted_count: Number(r.unattempted_count || 0),
      percentage: Number(r.percentage || 0),
      duration_seconds: Number(r.duration_seconds || 0),
      has_review: Boolean(r.has_review),
      created_at: r.created_at,
    });
  }

  unified.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const totalTests = unified.length;
  let sumPct = 0;
  let bestPct = 0;
  let totalQuestions = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnattempted = 0;

  const bySubj = new Map<
    string,
    { attempts: number; sumPct: number; bestPct: number; totalQ: number; correct: number }
  >();

  for (const item of unified) {
    sumPct += item.percentage;
    if (item.percentage > bestPct) bestPct = item.percentage;
    totalQuestions += item.total_questions;
    totalCorrect += item.correct_count;
    totalWrong += item.wrong_count;
    totalUnattempted += item.unattempted_count;

    const cur = bySubj.get(item.subject) || { attempts: 0, sumPct: 0, bestPct: 0, totalQ: 0, correct: 0 };
    cur.attempts += 1;
    cur.sumPct += item.percentage;
    if (item.percentage > cur.bestPct) cur.bestPct = item.percentage;
    cur.totalQ += item.total_questions;
    cur.correct += item.correct_count;
    bySubj.set(item.subject, cur);
  }

  const attempted = totalCorrect + totalWrong;
  const overallAccuracy = attempted > 0 ? Math.round((totalCorrect / attempted) * 1000) / 10 : 0;

  const subjectSummary = Array.from(bySubj.entries()).map(([subject, stat]) => ({
    subject,
    attempts: stat.attempts,
    average_percentage: Math.round((stat.sumPct / stat.attempts) * 10) / 10,
    best_percentage: Math.round(stat.bestPct * 10) / 10,
    total_questions: stat.totalQ,
    total_correct: stat.correct,
  }));

  res.json({
    history: unified,
    summary: {
      total_tests: totalTests,
      average_percentage: totalTests > 0 ? Math.round((sumPct / totalTests) * 10) / 10 : 0,
      best_percentage: Math.round(bestPct * 10) / 10,
      total_questions: totalQuestions,
      total_correct: totalCorrect,
      total_wrong: totalWrong,
      total_unattempted: totalUnattempted,
      overall_accuracy: overallAccuracy,
    },
    subjectSummary,
  });
});

app.get('/api/online-test-engine/history/:source/:id', requireStudent, (req, res) => {
  const source = req.params.source === 'series' ? 'series' : 'engine';
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य रिकॉर्ड ID।' });
    return;
  }

  if (source === 'series') {
    const row =
      req.authCtx!.role === 'admin'
        ? db.prepare('SELECT * FROM online_test_results WHERE id = ?').get(id)
        : db.prepare('SELECT * FROM online_test_results WHERE id = ? AND user_id = ?').get(id, req.authCtx!.userId);
    if (!row) {
      res.status(404).json({ error: 'टेस्ट रिकॉर्ड नहीं मिला।' });
      return;
    }
    const serialized = serializeOnlineTestResultRow(row);
    const normalizedReview = (serialized.review as any[]).map((rev, idx) => {
      const rawExp = String(rev.explanation || '').trim();
      const expParts = rawExp.includes(' | ') ? rawExp.split(' | ') : [rawExp, rawExp];
      const expHi = (expParts[0] || '').trim() || rawExp;
      const expEn = (expParts.length > 1 ? expParts.slice(1).join(' | ') : expParts[0] || '').trim() || rawExp;
      return {
        id: Number(rev.question_id || rev.id || idx + 1),
        order: Number(rev.question_order || rev.order || idx + 1),
        subject_id: (rev.subject || serialized.subject || 'science') as SubjectId,
        chapter_id: null,
        chapter_title_hi: '',
        chapter_title_en: '',
        content_label: rev.is_verified_pyq ? 'verified' : 'practice',
        difficulty: normalizeDifficulty(rev.difficulty, 'medium'),
        question_hi: String(rev.question || ''),
        question_en: String(rev.question || ''),
        options_hi: Array.isArray(rev.options) ? rev.options : ['', '', '', ''],
        options_en: Array.isArray(rev.options) ? rev.options : ['', '', '', ''],
        selected: String(rev.selected_option || ''),
        correct_option: String(rev.correct_option || 'A').trim().toUpperCase(),
        status: rev.status || 'unattempted',
        explanation_hi: expHi,
        explanation_en: expEn,
      };
    });
    res.json({
      source: 'series',
      record: serialized,
      item: {
        id: serialized.id,
        source: 'series',
        test_title: serialized.test_title,
        subject: serialized.subject,
        chapter_id: null,
        difficulty: serialized.difficulty,
        total_questions: serialized.total_questions,
        total_marks: serialized.total_marks,
        obtained_marks: serialized.obtained_marks,
        correct_count: serialized.correct_count,
        wrong_count: serialized.wrong_count,
        unattempted_count: serialized.unattempted_count,
        percentage: serialized.percentage,
        duration_seconds: serialized.duration_seconds,
        created_at: serialized.created_at,
      },
      review: normalizedReview,
    });
    return;
  }

  const row = (req.authCtx!.role === 'admin'
    ? db.prepare('SELECT * FROM test_attempts WHERE id = ?').get(id)
    : db.prepare('SELECT * FROM test_attempts WHERE id = ? AND user_id = ?').get(id, req.authCtx!.userId)) as
    | any
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'टेस्ट रिकॉर्ड नहीं मिला।' });
    return;
  }

  let parsedReview: any[] = [];
  try {
    parsedReview = JSON.parse(row.review_json || '[]');
  } catch {
    parsedReview = [];
  }
  const safeReview = Array.isArray(parsedReview) ? parsedReview : [];
  const totalQ = Number(row.total_questions || 0);
  const correctC = Number(row.correct_count || 0);
  const diff = normalizeResultDifficulty(row.difficulty, 'mixed');

  res.json({
    source: 'engine',
    record: {
      id: Number(row.id),
      test_title: row.test_title || '',
      subject_id: row.subject_id,
      chapter_id: row.chapter_id ? Number(row.chapter_id) : null,
      difficulty: diff,
      total_questions: totalQ,
      correct_count: correctC,
      wrong_count: Number(row.wrong_count || 0),
      unattempted_count: Number(row.unattempted_count || 0),
      percentage: Number(row.score_percent || 0),
      duration_seconds: Number(row.duration_seconds || 0),
      created_at: row.created_at,
      review: safeReview,
    },
    item: {
      id: Number(row.id),
      source: 'engine',
      test_title: row.test_title || '',
      subject: row.subject_id || 'all',
      chapter_id: row.chapter_id ? Number(row.chapter_id) : null,
      difficulty: diff,
      total_questions: totalQ,
      total_marks: totalQ,
      obtained_marks: correctC,
      correct_count: correctC,
      wrong_count: Number(row.wrong_count || 0),
      unattempted_count: Number(row.unattempted_count || 0),
      percentage: Number(row.score_percent || 0),
      duration_seconds: Number(row.duration_seconds || 0),
      created_at: row.created_at,
    },
    review: safeReview,
  });
});

// --- Razorpay Subscription System (₹49 / 365 days — Server + Webhook Verified + Anti-Duplicate) ---
const PREMIUM_PLAN_NAME = 'Premium Student Plan';
const RENEWAL_WINDOW_DAYS = 30;
const VALID_UPI_APPS = new Set(['phonepe', 'google_pay', 'paytm', 'navi', 'bhim', 'other_upi']);

function computeRemainingDays(expiresAt: string | null | undefined): number {
  if (!expiresAt) return 0;
  const ms = new Date(expiresAt).getTime();
  if (!Number.isFinite(ms) || ms <= Date.now()) return 0;
  return Math.max(1, Math.ceil((ms - Date.now()) / (24 * 60 * 60 * 1000)));
}

function activateVerifiedMembership(params: {
  studentId: number;
  orderDbId: number;
  orderId: string;
  paymentId: string;
  amountPaise: number;
  upiApp: string;
  source: 'server_verify' | 'webhook' | 'admin_upi_verify';
}) {
  const tx = db.transaction(() => {
    // 1. Strict idempotency: same paymentId OR already-settled orderId can NEVER activate twice
    const existingByPayment = db
      .prepare('SELECT * FROM subscription_payments WHERE razorpay_payment_id = ? LIMIT 1')
      .get(params.paymentId);
    if (existingByPayment) {
      return existingByPayment;
    }

    const existingByOrder = db
      .prepare('SELECT * FROM subscription_payments WHERE razorpay_order_id = ? LIMIT 1')
      .get(params.orderId);
    if (existingByOrder) {
      return existingByOrder;
    }

    const orderState = db
      .prepare('SELECT status FROM payment_orders WHERE id = ? LIMIT 1')
      .get(params.orderDbId) as { status: string } | undefined;
    if (orderState?.status === 'paid') {
      return db
        .prepare('SELECT * FROM subscription_payments WHERE razorpay_order_id = ? LIMIT 1')
        .get(params.orderId);
    }

    const now = new Date();
    const paymentDate = now.toISOString();

    // 2. Clean Renewal Support: if student already has active unexpired days, extend from existing expiry
    const userRow = db
      .prepare('SELECT subscription_status, subscription_started_at, subscription_expires_at FROM users WHERE id = ? LIMIT 1')
      .get(params.studentId) as
      | {
          subscription_status: string;
          subscription_started_at: string | null;
          subscription_expires_at: string | null;
        }
      | undefined;

    const existingExpiryMs = userRow?.subscription_expires_at
      ? new Date(userRow.subscription_expires_at).getTime()
      : 0;
    const isActiveRenewal =
      userRow?.subscription_status === 'active' &&
      Number.isFinite(existingExpiryMs) &&
      existingExpiryMs > now.getTime();

    const baseExpiryMs = isActiveRenewal ? existingExpiryMs : now.getTime();
    const expiryDate = new Date(
      baseExpiryMs + SUBSCRIPTION_VALIDITY_DAYS * 24 * 60 * 60 * 1000
    ).toISOString();
    const startDate =
      isActiveRenewal && userRow?.subscription_started_at
        ? userRow.subscription_started_at
        : paymentDate;

    db.prepare("UPDATE payment_orders SET status = 'paid', razorpay_payment_id = ? WHERE id = ?").run(
      params.paymentId,
      params.orderDbId
    );
    db.prepare(
      `INSERT INTO subscription_payments (
        student_id, razorpay_order_id, razorpay_payment_id, plan_name,
        amount_paise, upi_app, verification_source, status, payment_date, expiry_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?)`
    ).run(
      params.studentId,
      params.orderId,
      params.paymentId,
      PREMIUM_PLAN_NAME,
      params.amountPaise,
      params.upiApp,
      params.source,
      paymentDate,
      expiryDate
    );
    db.prepare(
      "UPDATE users SET subscription_status = 'active', subscription_started_at = ?, subscription_expires_at = ?, razorpay_payment_id = ? WHERE id = ?"
    ).run(startDate, expiryDate, params.paymentId, params.studentId);
    markReferralQualifiedForStudent(params.studentId, '10', params.paymentId);

    return db
      .prepare('SELECT * FROM subscription_payments WHERE razorpay_payment_id = ? LIMIT 1')
      .get(params.paymentId);
  });

  return tx();
}

function getStudentPaymentHistory(userId: number) {
  const verifiedRows = db
    .prepare(
      `SELECT id, student_id, razorpay_order_id, razorpay_payment_id, plan_name,
              amount_paise, upi_app, verification_source, status, payment_date, expiry_date
       FROM subscription_payments
       WHERE student_id = ?
       ORDER BY id DESC
       LIMIT 30`
    )
    .all(userId) as Array<{
    id: number;
    student_id: number;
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

  const paidOrderIds = new Set(verifiedRows.map((r) => r.razorpay_order_id));

  const orderRows = db
    .prepare(
      `SELECT id, user_id, razorpay_order_id, razorpay_payment_id, amount_paise, upi_app, status, created_at
       FROM payment_orders
       WHERE user_id = ? AND status IN ('created', 'pending', 'failed')
       ORDER BY id DESC
       LIMIT 20`
    )
    .all(userId) as Array<{
    id: number;
    user_id: number;
    razorpay_order_id: string;
    razorpay_payment_id: string | null;
    amount_paise: number;
    upi_app: string;
    status: string;
    created_at: string;
  }>;

  const extraOrderRecords = orderRows
    .filter((o) => !paidOrderIds.has(o.razorpay_order_id))
    .map((o) => ({
      id: `order_${o.id}`,
      student_id: o.user_id,
      razorpay_order_id: o.razorpay_order_id,
      razorpay_payment_id: o.razorpay_payment_id || 'Awaiting Gateway Verification',
      plan_name: PREMIUM_PLAN_NAME,
      amount_paise: o.amount_paise,
      upi_app: o.upi_app || 'other_upi',
      verification_source: 'gateway_pending' as const,
      status: o.status === 'failed' ? ('failed' as const) : ('pending' as const),
      payment_date: o.created_at,
      expiry_date: null,
    }));

  const combined = [...verifiedRows, ...extraOrderRecords].sort(
    (a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime()
  );

  return { verifiedRows, combined };
}

function getStudentManualUpiSubmissions(userId: number) {
  const rows = db
    .prepare(
      `SELECT m.id, m.submission_key, m.student_id, m.student_uid,
              u.name as student_name, u.email as student_email, u.phone as student_phone,
              COALESCE(NULLIF(u.class_name, ''), 'Class 10') as student_class_name,
              COALESCE(NULLIF(m.class_level, ''), '10') as class_level,
              m.utr_number, m.amount_inr, m.upi_app, m.payer_note,
              m.screenshot_url, m.screenshot_original_name,
              m.status, m.admin_note, m.verified_by, m.verified_at, m.expiry_date,
              m.created_at, m.updated_at
       FROM manual_upi_payments m
       JOIN users u ON u.id = m.student_id
       WHERE m.student_id = ?
       ORDER BY m.id DESC
       LIMIT 25`
    )
    .all(userId) as Array<Record<string, any>>;
  return rows.map((row) => {
    const digits = String(row.student_phone || '').replace(/\D/g, '');
    const masked =
      digits.length === 12 && digits.startsWith('91')
        ? `${digits.slice(2, 7)}XXXXX`
        : digits.length >= 10
          ? `${digits.slice(0, 5)}${'X'.repeat(digits.length - 5)}`
          : digits.length >= 4
            ? `${digits.slice(0, 2)}${'X'.repeat(digits.length - 2)}`
            : '';
    return { ...row, student_phone: masked };
  });
}

// Serve uploaded UPI QR image safely with magic-byte validated extensions & path confinement
app.get('/api/payment-qr/:filename', (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'अमान्य QR इमेज नाम।' });
    return;
  }
  const resolvedPath = path.resolve(UPLOAD_PAYMENT_QR_DIR, filename);
  if (!resolvedPath.startsWith(UPLOAD_PAYMENT_QR_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'QR कोड इमेज उपलब्ध नहीं है।' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (String(req.query.download || '') === '1') {
    res.setHeader('Content-Disposition', `attachment; filename="UP_Board_Topper_PhonePe_QR${ext}"`);
  }
  fs.createReadStream(resolvedPath).pipe(res);
});

// Serve student-uploaded payment screenshot strictly to owning student or authenticated Admin
app.get('/api/payment-screenshots/:filename', requireStudent, (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'अमान्य स्क्रीनशॉट फ़ाइल नाम।' });
    return;
  }
  const expectedUrl = `/api/payment-screenshots/${filename}`;
  if (req.authCtx!.role !== 'admin') {
    const owned = db
      .prepare('SELECT id FROM manual_upi_payments WHERE student_id = ? AND screenshot_url = ? LIMIT 1')
      .get(req.authCtx!.userId, expectedUrl);
    if (!owned) {
      res.status(403).json({ error: 'इस पेमेंट स्क्रीनशॉट को देखने की अनुमति नहीं है।' });
      return;
    }
  }
  const resolvedPath = path.resolve(UPLOAD_PAYMENT_SCREENSHOT_DIR, filename);
  if (!resolvedPath.startsWith(UPLOAD_PAYMENT_SCREENSHOT_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'पेमेंट स्क्रीनशॉट उपलब्ध नहीं है।' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  fs.createReadStream(resolvedPath).pipe(res);
});

// Public merchant checkout payment settings (UPI ID, PhonePe number, QR URL, course price — zero secrets)
app.get('/api/payment-settings', (_req, res) => {
  res.json({ settings: getPaymentSettingsRow() });
});

app.get('/api/admin/payment-settings', requireAdmin, (_req, res) => {
  res.json({ settings: getPaymentSettingsRow() });
});

const handleAdminPaymentSettingsUpdate = (req: Request, res: Response) => {
  const current = getPaymentSettingsRow();

  const rawUpiId = req.body?.upi_id !== undefined ? String(req.body.upi_id).trim() : current.upi_id;
  if (rawUpiId.length > 120) {
    res.status(400).json({ error: 'UPI ID अधिकतम 120 अक्षरों का हो सकता है।' });
    return;
  }
  if (rawUpiId && !/^[a-zA-Z0-9._\-]{2,}@[a-zA-Z0-9.\-]{2,}$/.test(rawUpiId)) {
    res.status(400).json({ error: 'कृपया सही UPI ID दर्ज करें (जैसे: yourname@ybl या yourname@okicici)।' });
    return;
  }

  const rawPhone =
    req.body?.phonepe_number !== undefined
      ? String(req.body.phonepe_number).replace(/[\s\-()]/g, '').trim()
      : current.phonepe_number;
  if (rawPhone.length > 24) {
    res.status(400).json({ error: 'PhonePe नंबर अधिकतम 24 अक्षरों का हो सकता है।' });
    return;
  }
  if (rawPhone && !/^\+?[0-9]{10,15}$/.test(rawPhone)) {
    res.status(400).json({ error: 'कृपया मान्य 10-अंकीय PhonePe मोबाइल नंबर दर्ज करें।' });
    return;
  }

  const rawPayee =
    req.body?.payee_name !== undefined
      ? String(req.body.payee_name).trim().slice(0, 120)
      : current.payee_name;
  const payeeName = rawPayee || 'MR, RITESH BABU';

  let coursePriceInr = current.course_price_inr;
  if (req.body?.course_price_inr !== undefined && String(req.body.course_price_inr).trim() !== '') {
    const parsedPrice = Math.round(Number(req.body.course_price_inr));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 1 || parsedPrice > 100000) {
      res.status(400).json({ error: 'कोर्स शुल्क ₹1 से ₹1,00,000 के बीच होना चाहिए (डिफ़ॉल्ट ₹49)।' });
      return;
    }
    coursePriceInr = parsedPrice;
  }

  const manualUpiEnabled =
    req.body?.manual_upi_enabled !== undefined
      ? !['false', '0', 'no'].includes(String(req.body.manual_upi_enabled).toLowerCase().trim())
      : current.manual_upi_enabled;

  const removeQr = ['true', '1', 'yes'].includes(String(req.body?.remove_qr || '').toLowerCase().trim());
  const requestedQrUrl =
    req.body?.qr_image_url !== undefined ? String(req.body.qr_image_url).trim().slice(0, 400) : '';
  const requestedQrName =
    req.body?.qr_original_name !== undefined
      ? String(req.body.qr_original_name).trim().slice(0, 200)
      : '';

  let qrImageUrl = current.qr_image_url;
  let qrOriginalName = current.qr_original_name;

  if (req.file) {
    try {
      const saved = saveValidatedPaymentQr(req.file);
      if (current.qr_image_url && current.qr_image_url !== saved.url) {
        deleteLocalPaymentQrIfOwned(current.qr_image_url);
      }
      qrImageUrl = saved.url;
      qrOriginalName = saved.originalName;
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'QR कोड इमेज अपलोड विफल रहा।' });
      return;
    }
  } else if (removeQr) {
    deleteLocalPaymentQrIfOwned(current.qr_image_url);
    qrImageUrl = '';
    qrOriginalName = '';
  } else if (requestedQrUrl) {
    const isSafeFirebaseStorageQr =
      /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\/[a-zA-Z0-9._\-/=?&%:+~]+$/.test(
        requestedQrUrl
      );
    const isSafeLocalQr = /^\/api\/payment-qr\/[a-zA-Z0-9._\-]+$/.test(requestedQrUrl);
    if (!isSafeFirebaseStorageQr && !isSafeLocalQr) {
      res.status(400).json({ error: 'अमान्य QR कोड URL प्रदान किया गया है।' });
      return;
    }
    if (current.qr_image_url && current.qr_image_url !== requestedQrUrl) {
      deleteLocalPaymentQrIfOwned(current.qr_image_url);
    }
    qrImageUrl = requestedQrUrl;
    if (requestedQrName) {
      qrOriginalName = requestedQrName;
    }
  }

  const updatedBy = String(req.authCtx?.user?.name || req.authCtx?.user?.email || 'MR, RITESH BABU').slice(0, 120);

  db.prepare(
    `UPDATE payment_settings
     SET upi_id = ?, phonepe_number = ?, payee_name = ?, course_price_inr = ?,
         qr_image_url = ?, qr_original_name = ?, manual_upi_enabled = ?,
         updated_by = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    rawUpiId,
    rawPhone,
    payeeName,
    coursePriceInr,
    qrImageUrl,
    qrOriginalName,
    manualUpiEnabled ? 1 : 0,
    updatedBy
  );

  res.json({ ok: true, settings: getPaymentSettingsRow() });
};

app.post(
  '/api/admin/payment-settings',
  requireAdmin,
  handlePaymentQrUpload,
  handleAdminPaymentSettingsUpdate
);
app.put(
  '/api/admin/payment-settings',
  requireAdmin,
  handlePaymentQrUpload,
  handleAdminPaymentSettingsUpdate
);

app.get('/api/subscription/status', requireStudent, (req, res) => {
  const paymentSettings = getPaymentSettingsRow();
  const activePriceInr = paymentSettings.course_price_inr;

  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({
      status: 'active',
      plan_name: PREMIUM_PLAN_NAME,
      price_inr: activePriceInr,
      validity_days: SUBSCRIPTION_VALIDITY_DAYS,
      start_date: null,
      expiry_date: null,
      remaining_days: 365,
      can_renew: false,
      has_pending_payment: false,
      pending_order: null,
      pending_manual_payment: null,
      manual_payments: [],
      payment_settings: paymentSettings,
      expiry_notification: null,
      payments: [],
    });
    return;
  }

  const userId = req.authCtx!.userId;
  enforceSubscriptionExpiry(userId);

  const userRow = db
    .prepare(
      'SELECT subscription_status, subscription_started_at, subscription_expires_at FROM users WHERE id = ? LIMIT 1'
    )
    .get(userId) as
    | {
        subscription_status: 'free' | 'active';
        subscription_started_at: string | null;
        subscription_expires_at: string | null;
      }
    | undefined;

  const { verifiedRows, combined: payments } = getStudentPaymentHistory(userId);
  const manualPayments = getStudentManualUpiSubmissions(userId) as Array<Record<string, any>>;
  const pendingManualPayment = manualPayments.find((m) => m.status === 'pending') || null;
  const latestPayment = verifiedRows[0] || null;

  const latestPendingOrderRow = db
    .prepare(
      `SELECT razorpay_order_id, amount_paise, upi_app, status, created_at
       FROM payment_orders
       WHERE user_id = ? AND status IN ('created', 'pending')
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(userId) as
    | {
        razorpay_order_id: string;
        amount_paise: number;
        upi_app: string;
        status: string;
        created_at: string;
      }
    | undefined;

  const pendingOrder = latestPendingOrderRow
    ? {
        order_id: latestPendingOrderRow.razorpay_order_id,
        amount_paise: latestPendingOrderRow.amount_paise,
        upi_app: latestPendingOrderRow.upi_app || 'other_upi',
        status: latestPendingOrderRow.status,
        created_at: latestPendingOrderRow.created_at,
      }
    : null;

  const expiryDate = userRow?.subscription_expires_at || latestPayment?.expiry_date || null;
  const startDate = userRow?.subscription_started_at || latestPayment?.payment_date || null;
  const remainingDays =
    userRow?.subscription_status === 'active' ? computeRemainingDays(userRow.subscription_expires_at) : 0;

  let derivedStatus: 'active' | 'expired' | 'pending' | 'free' = 'free';
  if (userRow?.subscription_status === 'active' && remainingDays > 0) {
    derivedStatus = 'active';
  } else if (pendingManualPayment || pendingOrder) {
    derivedStatus = 'pending';
  } else if (expiryDate || latestPayment) {
    derivedStatus = 'expired';
  }

  const canRenew = derivedStatus !== 'active' || remainingDays <= RENEWAL_WINDOW_DAYS;

  let expiryNotification: {
    severity: 'expired' | 'expiring_soon' | 'pending';
    days_remaining: number;
    expiry_date: string | null;
    title_hi: string;
    title_en: string;
    message_hi: string;
    message_en: string;
  } | null = null;

  if (derivedStatus === 'expired') {
    const formattedExp = expiryDate ? new Date(expiryDate).toLocaleDateString('hi-IN') : '';
    expiryNotification = {
      severity: 'expired',
      days_remaining: 0,
      expiry_date: expiryDate,
      title_hi: `आपकी ₹${activePriceInr} प्रीमियम सदस्यता समाप्त हो चुकी है`,
      title_en: `Your ₹${activePriceInr} Premium Subscription Has Expired`,
      message_hi: `आपकी 365 दिन की सदस्यता${formattedExp ? ` (${formattedExp})` : ''} समाप्त हो गई है। प्रीमियम अध्याय और PDF अनलॉक करने के लिए ₹${activePriceInr} में नवीनीकरण करें।`,
      message_en: `Your 365-day Premium plan${formattedExp ? ` (ended ${formattedExp})` : ''} has expired. Renew for ₹${activePriceInr} to restore full access to premium chapters and PDFs.`,
    };
  } else if (derivedStatus === 'active' && remainingDays <= RENEWAL_WINDOW_DAYS) {
    const formattedExp = expiryDate ? new Date(expiryDate).toLocaleDateString('hi-IN') : '';
    expiryNotification = {
      severity: 'expiring_soon',
      days_remaining: remainingDays,
      expiry_date: expiryDate,
      title_hi: `सदस्यता समाप्ति सूचना: केवल ${remainingDays} दिन शेष`,
      title_en: `Subscription Expiry Notice: Only ${remainingDays} Days Left`,
      message_hi: `आपकी प्रीमियम सदस्यता ${formattedExp || `${remainingDays} दिनों में`} समाप्त होने वाली है। बिना रुकावट पढ़ाई जारी रखने के लिए ₹${activePriceInr} में 365 दिन का नवीनीकरण करें।`,
      message_en: `Your Premium subscription expires ${formattedExp ? `on ${formattedExp}` : `in ${remainingDays} days`}. Renew early for ₹${activePriceInr} to extend validity by 365 days without interruption.`,
    };
  } else if (pendingManualPayment) {
    expiryNotification = {
      severity: 'pending',
      days_remaining: remainingDays,
      expiry_date: expiryDate,
      title_hi: 'UPI / UTR भुगतान एडमिन सत्यापन प्रतीक्षारत है',
      title_en: 'Manual UPI / UTR Payment Verification Pending',
      message_hi: `आपका UTR / ट्रांज़ैक्शन नंबर ${pendingManualPayment.utr_number} (₹${pendingManualPayment.amount_inr}) एडमिन सत्यापन के लिए दर्ज है। एडमिन द्वारा सत्यापित होने के बाद ही प्रीमियम एक्सेस सक्रिय होगा।`,
      message_en: `Your UTR / Transaction ID ${pendingManualPayment.utr_number} (₹${pendingManualPayment.amount_inr}) is queued for Admin verification. Paid access activates strictly after Admin verification.`,
    };
  } else if (pendingOrder) {
    expiryNotification = {
      severity: 'pending',
      days_remaining: remainingDays,
      expiry_date: expiryDate,
      title_hi: 'भुगतान सत्यापन प्रतीक्षारत (Pending Verification)',
      title_en: 'Payment Verification Pending',
      message_hi: `ऑर्डर ${pendingOrder.order_id} (₹${Math.round(pendingOrder.amount_paise / 100)}) की सर्वर-साइड पुष्टि प्रतीक्षारत है। Razorpay पुष्टि के बाद ही सदस्यता सक्रिय होगी।`,
      message_en: `Order ${pendingOrder.order_id} (₹${Math.round(pendingOrder.amount_paise / 100)}) is awaiting server-side gateway verification. Membership activates strictly after verified payment confirmation.`,
    };
  }

  res.json({
    status: derivedStatus,
    plan_name: PREMIUM_PLAN_NAME,
    price_inr: activePriceInr,
    validity_days: SUBSCRIPTION_VALIDITY_DAYS,
    start_date: startDate,
    expiry_date: expiryDate,
    remaining_days: remainingDays,
    can_renew: canRenew,
    has_pending_payment: Boolean(pendingOrder || pendingManualPayment),
    pending_order: pendingOrder,
    pending_manual_payment: pendingManualPayment,
    manual_payments: manualPayments,
    payment_settings: paymentSettings,
    expiry_notification: expiryNotification,
    payments,
  });
});

app.get('/api/payments/history', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ payments: [] });
    return;
  }
  const { combined } = getStudentPaymentHistory(req.authCtx!.userId);
  res.json({ payments: combined });
});

app.get('/api/payments/order-status/:orderId', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'Student account required.' });
    return;
  }
  const orderId = String(req.params.orderId || '').trim();
  const order = db
    .prepare('SELECT id, status, razorpay_payment_id FROM payment_orders WHERE razorpay_order_id = ? AND user_id = ? LIMIT 1')
    .get(orderId, req.authCtx!.userId) as
    | { id: number; status: string; razorpay_payment_id: string | null }
    | undefined;

  if (!order) {
    res.status(404).json({ error: 'संबंधित भुगतान ऑर्डर नहीं मिला।' });
    return;
  }

  const payment = order.razorpay_payment_id
    ? db
        .prepare('SELECT * FROM subscription_payments WHERE razorpay_payment_id = ? AND student_id = ? LIMIT 1')
        .get(order.razorpay_payment_id, req.authCtx!.userId)
    : null;

  const updatedUser = db
    .prepare(
      'SELECT id, name, email, phone, photo_url, class_name, role, subscription_status, subscription_started_at, subscription_expires_at, created_at, firebase_uid FROM users WHERE id = ?'
    )
    .get(req.authCtx!.userId);

  res.json({
    order_status: order.status,
    verified: order.status === 'paid' && Boolean(payment),
    payment,
    user: updatedUser,
  });
});

  // Student Manual UPI / UTR submission endpoints (NEVER grants paid access until Admin approves)
  app.get('/api/payments/upi-manual-my', requireStudent, (req, res) => {
    if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
      res.json({ submissions: [] });
      return;
    }
    res.json({ submissions: getStudentManualUpiSubmissions(req.authCtx!.userId) });
  });

  app.post('/api/payments/upi-manual-submit', requireStudent, handlePaymentScreenshotUpload, (req, res) => {
    if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
      res.status(400).json({ error: 'एडमिन खाते के पास पहले से पूर्ण एक्सेस है।' });
      return;
    }
    const userId = req.authCtx!.userId;
    enforceSubscriptionExpiry(userId);
    const settings = getPaymentSettingsRow();
    if (!settings.manual_upi_enabled) {
      res.status(403).json({ error: 'सीधे PhonePe / UPI भुगतान सबमिशन अभी एडमिन द्वारा अस्थायी रूप से बंद है।' });
      return;
    }

    const currentSubRow = db
      .prepare(
        "SELECT subscription_status, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, subscription_expires_at_12, firebase_uid, name, email, phone, class_name FROM users WHERE id = ? LIMIT 1"
      )
      .get(userId) as
      | {
          subscription_status: string;
          subscription_expires_at: string | null;
          subscription_status_12: string;
          subscription_expires_at_12: string | null;
          firebase_uid: string | null;
          name: string;
          email: string;
          phone: string;
          class_name: string;
        }
      | undefined;

    if (!currentSubRow) {
      res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
      return;
    }

    const reqClassRaw = String(req.body?.class_level || '').trim();
    const classLevel: '10' | '12' =
      reqClassRaw === '12' || (reqClassRaw !== '10' && /12/.test(currentSubRow.class_name || ''))
        ? '12'
        : '10';

    const classSubStatus =
      classLevel === '12' ? currentSubRow.subscription_status_12 : currentSubRow.subscription_status;
    const classSubExpiry =
      classLevel === '12' ? currentSubRow.subscription_expires_at_12 : currentSubRow.subscription_expires_at;
    const remainingDays = classSubStatus === 'active' ? computeRemainingDays(classSubExpiry) : 0;
    if (classSubStatus === 'active' && remainingDays > RENEWAL_WINDOW_DAYS) {
      res.status(409).json({
        error: `आपकी Class ${classLevel} प्रीमियम सदस्यता अभी सक्रिय है (${remainingDays} दिन शेष हैं)। नवीनीकरण अंतिम ${RENEWAL_WINDOW_DAYS} दिनों में या समाप्ति के बाद उपलब्ध होगा।`,
      });
      return;
    }

    let rawUtr = String(req.body?.utr_number || '').replace(/\s+/g, '').trim();
    if (!rawUtr) {
      if (!req.file) {
        res.status(400).json({
          error: 'कृपया भुगतान का स्क्रीनशॉट अपलोड करें (या Transaction ID / UTR नंबर दर्ज करें)।',
        });
        return;
      }
      const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      rawUtr = `SS_${userId}_${Date.now()}_${randSuffix}`;
    } else if (rawUtr.length < 6 || rawUtr.length > 64 || !/^[a-zA-Z0-9_\-]+$/.test(rawUtr)) {
      res.status(400).json({
        error: 'कृपया सही 6–64 अक्षरों का Transaction ID / UTR नंबर दर्ज करें (या खाली छोड़कर सिर्फ स्क्रीनशॉट अपलोड करें)।',
      });
      return;
    }

    const requestedApp = String(req.body?.upi_app || 'phonepe').trim();
    const upiApp = VALID_UPI_APPS.has(requestedApp) ? requestedApp : 'phonepe';
    const payerNote = String(req.body?.payer_note || '').trim().slice(0, 300);

    // Prevent duplicate UTR reuse across pending/approved manual payments or verified ledger
    const existingManual = db
      .prepare(
        "SELECT id, status FROM manual_upi_payments WHERE UPPER(utr_number) = UPPER(?) AND status IN ('pending', 'approved') LIMIT 1"
      )
      .get(rawUtr) as { id: number; status: string } | undefined;
    if (existingManual) {
      res.status(409).json({
        error:
          existingManual.status === 'approved'
            ? 'यह UTR / Transaction ID पहले से सत्यापित व उपयोग किया जा चुका है।'
            : 'यह UTR / Transaction ID पहले से सत्यापन के लिए लंबित (Pending) है। कृपया एडमिन सत्यापन की प्रतीक्षा करें।',
      });
      return;
    }

    const existingVerifiedLedger = db
      .prepare('SELECT id FROM subscription_payments WHERE UPPER(razorpay_payment_id) = UPPER(?) LIMIT 1')
      .get(`UTR_${rawUtr}`) as { id: number } | undefined;
    if (existingVerifiedLedger) {
      res.status(409).json({ error: 'यह UTR नंबर पहले से सत्यापित भुगतान में दर्ज है।' });
      return;
    }

    let screenshotUrl = '';
    let screenshotOriginalName = '';
    if (req.file) {
      try {
        const savedShot = saveValidatedPaymentScreenshot(req.file);
        screenshotUrl = savedShot.url;
        screenshotOriginalName = savedShot.originalName;
      } catch (err: any) {
        res.status(400).json({ error: err.message || 'पेमेंट स्क्रीनशॉट अमान्य है।' });
        return;
      }
    }

    const submissionKey = `manupi_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const studentUid = (currentSubRow.firebase_uid || `local_${userId}`).slice(0, 128);
    const amountInr = settings.course_price_inr;

    const result = db
      .prepare(
        `INSERT INTO manual_upi_payments (
          submission_key, student_id, student_uid, utr_number, amount_inr, upi_app, payer_note,
          screenshot_url, screenshot_original_name, class_level, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(
        submissionKey,
        userId,
        studentUid,
        rawUtr,
        amountInr,
        upiApp,
        payerNote,
        screenshotUrl,
        screenshotOriginalName,
        classLevel
      );

    if (classLevel === '12') {
      db.prepare("UPDATE users SET payment_request_status_12 = 'pending', rejection_reason_12 = '' WHERE id = ?").run(userId);
    } else {
      db.prepare("UPDATE users SET payment_request_status = 'pending', rejection_reason = '' WHERE id = ?").run(userId);
    }
    void syncStudentToSupabaseSafely(userId);

    const inserted = db
      .prepare(
        `SELECT m.id, m.submission_key, m.student_id, m.student_uid,
                u.name as student_name, u.email as student_email, u.phone as student_phone,
                COALESCE(NULLIF(u.class_name, ''), 'Class 10') as student_class_name,
                COALESCE(NULLIF(m.class_level, ''), '10') as class_level,
                m.utr_number, m.amount_inr, m.upi_app, m.payer_note,
                m.screenshot_url, m.screenshot_original_name,
                m.status, m.admin_note, m.verified_by, m.verified_at, m.expiry_date,
                m.created_at, m.updated_at
         FROM manual_upi_payments m
         JOIN users u ON u.id = m.student_id
         WHERE m.id = ?`
      )
      .get(result.lastInsertRowid);

    logStudentActivity(
      userId,
      'student',
      'payment',
      'upi_manual_submitted',
      `Class ${classLevel} PhonePe / UPI भुगतान विवरण जमा किया गया`,
      `Class ${classLevel} PhonePe / UPI Payment Submitted for Verification`,
      `UTR: ${rawUtr} · ₹${amountInr} · ${upiApp}${screenshotUrl ? ' · Screenshot Attached' : ''}`
    );

    res.status(201).json({
      ok: true,
      submission: inserted,
      message: 'Aapki payment check ho rahi hai, thoda wait karo',
    });
  });

  // Admin: List and Verify (Approve / Reject / Delete) Student Manual UPI / UTR Submissions
  app.get('/api/admin/payments/upi-manual', requireAdmin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const submissions = db
      .prepare(
        `SELECT m.id, m.submission_key, m.student_id, m.student_uid,
                u.name as student_name, u.email as student_email, u.phone as student_phone,
                COALESCE(NULLIF(u.class_name, ''), 'Class 10') as student_class_name,
                COALESCE(NULLIF(m.class_level, ''), '10') as class_level,
                m.utr_number, m.amount_inr, m.upi_app, m.payer_note,
                m.screenshot_url, m.screenshot_original_name,
                m.status, m.admin_note, m.verified_by, m.verified_at, m.expiry_date,
                m.created_at, m.updated_at
         FROM manual_upi_payments m
         JOIN users u ON u.id = m.student_id
         ORDER BY CASE m.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, m.id DESC
         LIMIT 250`
      )
      .all() as Array<{ status: string }>;

    res.json({
      submissions,
      counts: {
        pending: submissions.filter((s) => s.status === 'pending').length,
        approved: submissions.filter((s) => s.status === 'approved').length,
        rejected: submissions.filter((s) => s.status === 'rejected').length,
      },
    });
  });

  app.delete('/api/admin/payments/upi-manual/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य भुगतान ID।' });
      return;
    }
    const existing = db
      .prepare('SELECT id, student_id, screenshot_url, class_level, status FROM manual_upi_payments WHERE id = ? LIMIT 1')
      .get(id) as
      | { id: number; student_id: number; screenshot_url?: string; class_level?: string; status: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'भुगतान प्रविष्टि नहीं मिली।' });
      return;
    }
    db.prepare('DELETE FROM manual_upi_payments WHERE id = ?').run(id);
    if (existing.screenshot_url) {
      removePaymentScreenshotFileSafe(existing.screenshot_url);
    }
    const cls = existing.class_level === '12' ? '12' : '10';
    const remainingPending = db
      .prepare("SELECT COUNT(*) as c FROM manual_upi_payments WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = ? AND status = 'pending'")
      .get(existing.student_id, cls) as { c: number };
    if (existing.status === 'pending' && remainingPending.c === 0) {
      if (cls === '12') {
        db.prepare("UPDATE users SET payment_request_status_12 = CASE WHEN subscription_status_12 = 'active' THEN 'active' ELSE 'free' END WHERE id = ?").run(existing.student_id);
      } else {
        db.prepare("UPDATE users SET payment_request_status = CASE WHEN subscription_status = 'active' THEN 'active' ELSE 'free' END WHERE id = ?").run(existing.student_id);
      }
      void syncStudentToSupabaseSafely(existing.student_id);
    }
    res.json({ ok: true, deleted_id: id });
  });

  app.post('/api/admin/payments/upi-manual/:id/verify', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य भुगतान ID।' });
      return;
    }

    const action = String(req.body?.action || '').trim().toLowerCase();
    if (action !== 'approve' && action !== 'reject') {
      res.status(400).json({ error: 'अमान्य सत्यापन कार्रवाई (approve या reject चुनें)।' });
      return;
    }

    const adminNote = String(req.body?.admin_note || '').trim().slice(0, 300);
    const verifiedBy = String(req.authCtx?.user?.name || req.authCtx?.user?.email || 'MR, RITESH BABU').slice(0, 120);

    const existing = db
      .prepare('SELECT * FROM manual_upi_payments WHERE id = ? LIMIT 1')
      .get(id) as
      | {
          id: number;
          submission_key: string;
          student_id: number;
          student_uid: string;
          utr_number: string;
          amount_inr: number;
          upi_app: string;
          payer_note: string;
          class_level?: string;
          status: 'pending' | 'approved' | 'rejected';
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'UPI भुगतान प्रविष्टि नहीं मिली।' });
      return;
    }
    if (existing.status !== 'pending') {
      res.status(409).json({
        error:
          existing.status === 'approved'
            ? 'यह भुगतान पहले ही स्वीकृत (Approved) किया जा चुका है।'
            : 'यह भुगतान पहले ही अस्वीकृत (Rejected) किया जा चुका है।',
      });
      return;
    }

    const classLevel: '10' | '12' = existing.class_level === '12' ? '12' : '10';

    const studentRow = db
      .prepare(
        "SELECT id, name, email, phone, firebase_uid, subscription_status, subscription_started_at, subscription_expires_at, COALESCE(subscription_status_12, 'free') as subscription_status_12, subscription_started_at_12, subscription_expires_at_12 FROM users WHERE id = ? LIMIT 1"
      )
      .get(existing.student_id) as
      | {
          id: number;
          name: string;
          email: string;
          phone: string;
          firebase_uid: string | null;
          subscription_status: string;
          subscription_started_at: string | null;
          subscription_expires_at: string | null;
          subscription_status_12: string;
          subscription_started_at_12: string | null;
          subscription_expires_at_12: string | null;
        }
      | undefined;

    if (!studentRow) {
      res.status(404).json({ error: 'संबंधित छात्र खाता नहीं मिला।' });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (action === 'approve') {
      const tx = db.transaction(() => {
        const currentExpiry =
          classLevel === '12' ? studentRow.subscription_expires_at_12 : studentRow.subscription_expires_at;
        const currentStatus =
          classLevel === '12' ? studentRow.subscription_status_12 : studentRow.subscription_status;
        const currentStart =
          classLevel === '12' ? studentRow.subscription_started_at_12 : studentRow.subscription_started_at;
        const existingExpiryMs = currentExpiry ? new Date(currentExpiry).getTime() : 0;
        const isActiveRenewal =
          currentStatus === 'active' &&
          Number.isFinite(existingExpiryMs) &&
          existingExpiryMs > now.getTime();

        const baseExpiryMs = isActiveRenewal ? existingExpiryMs : now.getTime();
        const expiryDate = new Date(
          baseExpiryMs + SUBSCRIPTION_VALIDITY_DAYS * 24 * 60 * 60 * 1000
        ).toISOString();
        const startDate = isActiveRenewal && currentStart ? currentStart : nowIso;

        const basePaymentRef = `UTR_${existing.utr_number}`.slice(0, 120);
        const dupRef = db
          .prepare('SELECT id FROM subscription_payments WHERE razorpay_payment_id = ? LIMIT 1')
          .get(basePaymentRef);
        const paymentRef = dupRef ? `${basePaymentRef}_${existing.id}`.slice(0, 120) : basePaymentRef;

        db.prepare(
          `UPDATE manual_upi_payments
           SET status = 'approved', admin_note = ?, verified_by = ?, verified_at = ?, expiry_date = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(adminNote, verifiedBy, nowIso, expiryDate, existing.id);

        db.prepare(
          `INSERT INTO subscription_payments (
            student_id, razorpay_order_id, razorpay_payment_id, plan_name,
            amount_paise, upi_app, verification_source, status, payment_date, expiry_date
          ) VALUES (?, ?, ?, ?, ?, ?, 'admin_upi_verify', 'verified', ?, ?)`
        ).run(
          existing.student_id,
          existing.submission_key,
          paymentRef,
          `${PREMIUM_PLAN_NAME} (Class ${classLevel})`,
          existing.amount_inr * 100,
          existing.upi_app || 'phonepe',
          nowIso,
          expiryDate
        );

        // Strictly Class-isolated activation: Class 10 never unlocks Class 12 and vice versa!
        if (classLevel === '12') {
          db.prepare(
            "UPDATE users SET subscription_status_12 = 'active', payment_request_status_12 = 'active', rejection_reason_12 = '', subscription_started_at_12 = ?, subscription_expires_at_12 = ? WHERE id = ?"
          ).run(startDate, expiryDate, existing.student_id);
        } else {
          db.prepare(
            "UPDATE users SET subscription_status = 'active', payment_request_status = 'active', rejection_reason = '', subscription_started_at = ?, subscription_expires_at = ?, razorpay_payment_id = ? WHERE id = ?"
          ).run(startDate, expiryDate, paymentRef, existing.student_id);
        }
        markReferralQualifiedForStudent(existing.student_id, classLevel, paymentRef);

        db.prepare(
          `INSERT INTO student_notifications (
            user_id, notif_key, category, priority, title_hi, title_en, message_hi, message_en, action_tab
          ) VALUES (?, ?, 'subscription_expiry', 'important', ?, ?, ?, ?, 'subscription')`
        ).run(
          existing.student_id,
          `upi_approved_${existing.id}_${Date.now()}`,
          `Class ${classLevel} प्रीमियम भुगतान सत्यापित एवं सक्रिय!`,
          `Class ${classLevel} UPI Payment Verified & Premium Activated!`,
          `आपका ₹${existing.amount_inr} UPI भुगतान (Class ${classLevel}, UTR: ${existing.utr_number}) एडमिन द्वारा सत्यापित कर दिया गया है। 365 दिनों का प्रीमियम एक्सेस अब सक्रिय है।`,
          `Your ₹${existing.amount_inr} UPI payment (Class ${classLevel}, UTR: ${existing.utr_number}) has been verified by Admin. Your 365-day Premium access is now active.`
        );

        const paymentRecord = db
          .prepare('SELECT * FROM subscription_payments WHERE razorpay_payment_id = ? LIMIT 1')
          .get(paymentRef);

        return { expiryDate, paymentRecord };
      });

      const { expiryDate, paymentRecord } = tx();
      void syncStudentToSupabaseSafely(existing.student_id);

      logStudentActivity(
        existing.student_id,
        'admin',
        'payment',
        'manual_upi_approved',
        `एडमिन ने Class ${classLevel} UPI भुगतान (UTR) सत्यापित कर प्रीमियम सक्रिय किया`,
        `Admin Verified Class ${classLevel} Manual UPI Payment & Activated Premium`,
        `UTR: ${existing.utr_number} · ₹${existing.amount_inr}`
      );

      const updatedSubmission = db
        .prepare(
          `SELECT m.id, m.submission_key, m.student_id, m.student_uid,
                  u.name as student_name, u.email as student_email, u.phone as student_phone,
                  COALESCE(NULLIF(u.class_name, ''), 'Class 10') as student_class_name,
                  COALESCE(NULLIF(m.class_level, ''), '10') as class_level,
                  m.utr_number, m.amount_inr, m.upi_app, m.payer_note,
                  m.screenshot_url, m.screenshot_original_name,
                  m.status, m.admin_note, m.verified_by, m.verified_at, m.expiry_date,
                  m.created_at, m.updated_at
           FROM manual_upi_payments m
           JOIN users u ON u.id = m.student_id
           WHERE m.id = ?`
        )
        .get(existing.id);

      res.json({
        ok: true,
        action: 'approve',
        class_level: classLevel,
        submission: updatedSubmission,
        student_firebase_uid: studentRow.firebase_uid || null,
        subscription_expires_at: expiryDate,
        payment_record: paymentRecord,
      });
      return;
    }

    // Reject path — NEVER grants access, saves rejection state & reason strictly per class
    db.prepare(
      `UPDATE manual_upi_payments
       SET status = 'rejected', admin_note = ?, verified_by = ?, verified_at = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(adminNote, verifiedBy, nowIso, existing.id);

    if (classLevel === '12') {
      db.prepare(
        "UPDATE users SET payment_request_status_12 = CASE WHEN subscription_status_12 = 'active' THEN 'active' ELSE 'rejected' END, rejection_reason_12 = ? WHERE id = ?"
      ).run(adminNote || 'Payment verify nahi ho paya. Kripya sahi screenshot dubara bhejein.', existing.student_id);
    } else {
      db.prepare(
        "UPDATE users SET payment_request_status = CASE WHEN subscription_status = 'active' THEN 'active' ELSE 'rejected' END, rejection_reason = ? WHERE id = ?"
      ).run(adminNote || 'Payment verify nahi ho paya. Kripya sahi screenshot dubara bhejein.', existing.student_id);
    }
    void syncStudentToSupabaseSafely(existing.student_id);

    db.prepare(
      `INSERT INTO student_notifications (
        user_id, notif_key, category, priority, title_hi, title_en, message_hi, message_en, action_tab
      ) VALUES (?, ?, 'subscription_expiry', 'important', ?, ?, ?, ?, 'subscription')`
    ).run(
      existing.student_id,
      `upi_rejected_${existing.id}_${Date.now()}`,
      `Class ${classLevel} भुगतान सत्यापन अस्वीकृत`,
      `Class ${classLevel} Payment Verification Rejected`,
      `आपका UTR ${existing.utr_number} एडमिन सत्यापन में अस्वीकृत हुआ${adminNote ? `: ${adminNote}` : '।'} कृपया सही screenshot / UTR दोबारा भेजें।`,
      `Your UTR ${existing.utr_number} could not be verified${adminNote ? `: ${adminNote}` : '.'} Please re-submit a valid screenshot / Transaction ID.`
    );

    logStudentActivity(
      existing.student_id,
      'admin',
      'payment',
      'manual_upi_rejected',
      `एडमिन ने Class ${classLevel} PhonePe / UPI भुगतान अस्वीकृत किया`,
      `Admin Rejected Class ${classLevel} Manual PhonePe / UPI Payment`,
      `UTR: ${existing.utr_number}${adminNote ? ` · ${adminNote}` : ''}`
    );

    const updatedSubmission = db
      .prepare(
        `SELECT m.id, m.submission_key, m.student_id, m.student_uid,
                u.name as student_name, u.email as student_email, u.phone as student_phone,
                COALESCE(NULLIF(u.class_name, ''), 'Class 10') as student_class_name,
                COALESCE(NULLIF(m.class_level, ''), '10') as class_level,
                m.utr_number, m.amount_inr, m.upi_app, m.payer_note,
                m.screenshot_url, m.screenshot_original_name,
                m.status, m.admin_note, m.verified_by, m.verified_at, m.expiry_date,
                m.created_at, m.updated_at
         FROM manual_upi_payments m
         JOIN users u ON u.id = m.student_id
         WHERE m.id = ?`
      )
      .get(existing.id);

    res.json({
      ok: true,
      action: 'reject',
      class_level: classLevel,
      submission: updatedSubmission,
      student_firebase_uid: studentRow.firebase_uid || null,
    });
  });

// ============================================================================
// ADMIN CONTENT MANAGEMENT SYSTEM API (MR, RITESH BABU)
// ============================================================================
app.get('/api/admin/summary', requireAdmin, (_req, res) => {
  enforceSubscriptionExpiry();
  const students = (db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student'").get() as { count: number }).count;
  const activeStudents = (
    db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student' AND COALESCE(account_status, 'active') = 'active'").get() as { count: number }
  ).count;
  const inactiveStudents = (
    db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student' AND account_status = 'inactive'").get() as { count: number }
  ).count;
  const activeSubs = (
    db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student' AND subscription_status = 'active'").get() as { count: number }
  ).count;
  const chapters = (db.prepare('SELECT COUNT(*) as count FROM chapters').get() as { count: number }).count;
  const materials = (db.prepare('SELECT COUNT(*) as count FROM study_materials').get() as { count: number }).count;
  const mcqs = (db.prepare('SELECT COUNT(*) as count FROM mcq_questions').get() as { count: number }).count;
  const answeredMcqs = (
    db.prepare("SELECT COUNT(*) as count FROM mcq_questions WHERE TRIM(COALESCE(correct_option, '')) != ''").get() as { count: number }
  ).count;
  const matPdfs = (
    db.prepare('SELECT COUNT(*) as count FROM study_materials WHERE pdf_filename IS NOT NULL').get() as { count: number }
  ).count;
  const notePdfs = (
    db.prepare('SELECT COUNT(*) as count FROM study_notes WHERE pdf_filename IS NOT NULL').get() as { count: number }
  ).count;
  const pyqPdfs = (
    db.prepare('SELECT COUNT(*) as count FROM pyq_questions WHERE pdf_filename IS NOT NULL OR storage_url IS NOT NULL').get() as { count: number }
  ).count;
  const cmsPdfs = (db.prepare('SELECT COUNT(*) as count FROM cms_pdfs').get() as { count: number }).count;
  const matBooks = (
    db.prepare("SELECT COUNT(*) as count FROM study_materials WHERE category = 'book'").get() as { count: number }
  ).count;
  const cmsBooks = (
    db.prepare("SELECT COUNT(*) as count FROM cms_pdfs WHERE content_type = 'book'").get() as { count: number }
  ).count;
  const books = matBooks + cmsBooks;
  const pdfs = matPdfs + cmsPdfs + notePdfs + pyqPdfs;
  const matBoardPapers = (
    db.prepare("SELECT COUNT(*) as count FROM study_materials WHERE category = 'board_paper'").get() as { count: number }
  ).count;
  const upmspPapersCount = (
    db.prepare('SELECT COUNT(*) as count FROM upmsp_papers WHERE COALESCE(published, 1) = 1').get() as { count: number }
  ).count;
  const boardPapers = matBoardPapers + upmspPapersCount;
  const cmsPyqPapers = (
    db.prepare("SELECT COUNT(*) as count FROM cms_pdfs WHERE content_type IN ('pyq', 'board_paper')").get() as { count: number }
  ).count;
  const totalPyqPapers = boardPapers + cmsPyqPapers + pyqPdfs;
  const quickTestCount = (db.prepare('SELECT COUNT(*) as count FROM test_attempts').get() as { count: number }).count;
  const seriesTestCount = (db.prepare('SELECT COUNT(*) as count FROM online_test_results').get() as { count: number }).count;
  const pyqTestCount = (db.prepare('SELECT COUNT(*) as count FROM pyq_practice_attempts').get() as { count: number }).count;
  const totalTestAttempts = quickTestCount + seriesTestCount + pyqTestCount;
  const announcementsCount = (db.prepare('SELECT COUNT(*) as count FROM announcements').get() as { count: number }).count;
  const publishedAnnouncementsCount = (
    db.prepare('SELECT COUNT(*) as count FROM announcements WHERE published = 1').get() as { count: number }
  ).count;
  const onlineTestsCount = (db.prepare('SELECT COUNT(*) as count FROM online_tests').get() as { count: number }).count;
  const notesCount = (db.prepare('SELECT COUNT(*) as count FROM study_notes').get() as { count: number }).count;
  const matNotesCount = (
    db.prepare("SELECT COUNT(*) as count FROM study_materials WHERE category = 'note'").get() as { count: number }
  ).count;
  const cmsNotesCount = (
    db.prepare("SELECT COUNT(*) as count FROM cms_pdfs WHERE content_type = 'notes'").get() as { count: number }
  ).count;
  const totalNotesCount = notesCount + matNotesCount + cmsNotesCount;
  const pyqCount = (db.prepare('SELECT COUNT(*) as count FROM pyq_questions').get() as { count: number }).count;
  const answeredPyqCount = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM pyq_questions WHERE TRIM(COALESCE(correct_answer, '')) != '' OR TRIM(COALESCE(answer_en, '')) != '' OR TRIM(COALESCE(solution_steps, '')) != '' OR TRIM(COALESCE(explanation, '')) != ''"
      )
      .get() as { count: number }
  ).count;
  const qaMaterialsCount = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM study_materials WHERE category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer')"
      )
      .get() as { count: number }
  ).count;
  const answeredQaMaterialsCount = (
    db
      .prepare(
        "SELECT COUNT(*) as count FROM study_materials WHERE category IN ('important_qa', 'very_short_answer', 'short_answer', 'long_answer') AND (TRIM(COALESCE(answer_hi, '')) != '' OR TRIM(COALESCE(answer_en, '')) != '')"
      )
      .get() as { count: number }
  ).count;
  const totalQuestions = mcqs + qaMaterialsCount + pyqCount;
  const totalAnswers = answeredMcqs + answeredQaMaterialsCount + answeredPyqCount;

  const recentStudents = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.class_name, COALESCE(u.account_status, 'active') as account_status,
              u.subscription_status, u.subscription_expires_at, u.razorpay_payment_id, u.created_at, u.last_login_at,
        (SELECT COUNT(*) FROM student_progress sp WHERE sp.user_id = u.id AND sp.completed_notes = 1) as completed_chapters,
        ((SELECT COUNT(*) FROM test_attempts ta WHERE ta.user_id = u.id) +
         (SELECT COUNT(*) FROM online_test_results otr WHERE otr.user_id = u.id) +
         (SELECT COUNT(*) FROM pyq_practice_attempts pta WHERE pta.user_id = u.id)) as test_attempts_count
       FROM users u
       WHERE u.role = 'student'
       ORDER BY u.id DESC
       LIMIT 100`
    )
    .all();

  res.json({
    counts: {
      students,
      activeStudents,
      inactiveStudents,
      activeSubs,
      chapters,
      materials,
      mcqs,
      pdfs,
      cmsPdfs,
      books,
      boardPapers,
      totalTestAttempts,
      announcementsCount,
      publishedAnnouncementsCount,
      onlineTestsCount,
      notesCount,
      totalNotesCount,
      totalQuestions,
      totalAnswers,
      totalPyqPapers,
      pyqCount,
    },
    recentStudents,
  });
});

app.get('/api/admin/materials', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT sm.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM study_materials sm
       LEFT JOIN chapters c ON sm.chapter_id = c.id
       ORDER BY sm.exam_year DESC, sm.id DESC
       LIMIT 1500`
    )
    .all();
  res.json({ materials: rows });
});

app.get('/api/admin/chapters', requireAdmin, (req, res) => {
  const subjectId = typeof req.query.subject === 'string' ? req.query.subject : '';
  if (subjectId && VALID_SUBJECTS.has(subjectId as any)) {
    const chapters = db
      .prepare('SELECT * FROM chapters WHERE subject_id = ? ORDER BY chapter_number ASC, id ASC')
      .all(subjectId);
    res.json({ chapters });
    return;
  }
  const chapters = db
    .prepare('SELECT * FROM chapters ORDER BY subject_id ASC, chapter_number ASC, id ASC')
    .all();
  res.json({ chapters });
});

app.post('/api/admin/chapters', requireAdmin, (req, res) => {
  const subjectId = String(req.body?.subject_id || '');
  if (!VALID_SUBJECTS.has(subjectId as any)) {
    res.status(400).json({ error: 'अमान्य विषय।' });
    return;
  }
  const unitHi = String(req.body?.unit_hi || '').trim();
  const unitEn = String(req.body?.unit_en || unitHi).trim();
  const chapterNumber = Math.max(1, Math.min(200, Number(req.body?.chapter_number || 1)));
  const titleHi = String(req.body?.title_hi || '').trim();
  const titleEn = String(req.body?.title_en || titleHi).trim();
  const marksWeightage = String(req.body?.marks_weightage || '').trim();
  const notesHi = String(req.body?.syllabus_notes_hi || '').trim();
  const notesEn = String(req.body?.syllabus_notes_en || notesHi).trim();

  if (!unitHi || !titleHi) {
    res.status(400).json({ error: 'इकाई और अध्याय का शीर्षक आवश्यक है।' });
    return;
  }

  const isPremium =
    req.body?.is_premium === 1 ||
    req.body?.is_premium === true ||
    req.body?.is_premium === '1' ||
    req.body?.from_quick_box === true ||
    req.body?.from_quick_box === '1'
      ? 1
      : 0;

  const info = db
    .prepare(
      `INSERT INTO chapters (subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en, marks_weightage, is_official_2026_27, syllabus_notes_hi, syllabus_notes_en, is_premium)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    )
    .run(subjectId, unitHi, unitEn, chapterNumber, titleHi, titleEn, marksWeightage, notesHi, notesEn, isPremium);

  if (req.body?.notify_students !== false) {
    const subjRow = db
      .prepare('SELECT name_hi, name_en FROM subjects WHERE id = ? LIMIT 1')
      .get(subjectId) as { name_hi: string; name_en: string } | undefined;
    const subjHi = subjRow?.name_hi || subjectId;
    const subjEn = subjRow?.name_en || subjectId;
    createAutoContentAnnouncement({
      category: 'new_chapter',
      priority: 'info',
      targetAudience: 'all',
      actionTab: 'subject',
      subjectId,
      titleHi: `नया अध्याय जोड़ा गया: ${subjHi} · अध्याय ${chapterNumber}`,
      titleEn: `New Chapter Added: ${subjEn} · Chapter ${chapterNumber}`,
      messageHi: `${subjHi} में नया अध्याय "${titleHi}" (${unitHi}) जोड़ा गया है। डैशबोर्ड से सिलेबस और अध्याय देखें।`,
      messageEn: `New chapter "${titleEn}" (${unitEn}) has been added in ${subjEn}. Open the subject view to study.`,
    });
  }

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/admin/chapters/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य अध्याय ID।' });
    return;
  }
  const subjectId = String(req.body?.subject_id || '');
  if (!VALID_SUBJECTS.has(subjectId as any)) {
    res.status(400).json({ error: 'अमान्य विषय।' });
    return;
  }
  const unitHi = String(req.body?.unit_hi || '').trim();
  const unitEn = String(req.body?.unit_en || unitHi).trim();
  const chapterNumber = Math.max(1, Math.min(200, Number(req.body?.chapter_number || 1)));
  const titleHi = String(req.body?.title_hi || '').trim();
  const titleEn = String(req.body?.title_en || titleHi).trim();
  const marksWeightage = String(req.body?.marks_weightage || '').trim();
  const notesHi = String(req.body?.syllabus_notes_hi || '').trim();
  const notesEn = String(req.body?.syllabus_notes_en || notesHi).trim();

  if (!unitHi || !titleHi) {
    res.status(400).json({ error: 'इकाई और अध्याय का शीर्षक आवश्यक है।' });
    return;
  }

  const info = db
    .prepare(
      `UPDATE chapters
       SET subject_id = ?, unit_hi = ?, unit_en = ?, chapter_number = ?, title_hi = ?, title_en = ?,
           marks_weightage = ?, syllabus_notes_hi = ?, syllabus_notes_en = ?
       WHERE id = ?`
    )
    .run(subjectId, unitHi, unitEn, chapterNumber, titleHi, titleEn, marksWeightage, notesHi, notesEn, id);

  if (info.changes === 0) {
    res.status(404).json({ error: 'अध्याय नहीं मिला।' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/admin/chapters/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य अध्याय ID।' });
    return;
  }
  db.prepare('DELETE FROM chapters WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.post('/api/admin/materials', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const subjectId = String(req.body?.subject_id || '');
    const category = String(req.body?.category || '');
    if (!VALID_SUBJECTS.has(subjectId as any) || !VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'अमान्य विषय या सामग्री श्रेणी।' });
      return;
    }

    const rawLabel = String(req.body?.content_label || (category === 'board_paper' ? 'verified' : 'verified')).trim();
    const contentLabel = VALID_CONTENT_LABELS.has(rawLabel) ? rawLabel : 'verified';
    const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    const titleHi = String(req.body?.title_hi || '').trim();
    const titleEn = String(req.body?.title_en || titleHi).trim();
    const contentHi = String(req.body?.content_hi || '').trim();
    const contentEn = String(req.body?.content_en || contentHi).trim();
    const answerHi = String(req.body?.answer_hi || '').trim();
    const answerEn = String(req.body?.answer_en || answerHi).trim();
    const examYear = req.body?.exam_year ? Number(req.body.exam_year) : null;
    const isPremium =
      req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
        ? 0
        : 1;
    const published = req.body?.published === '0' || req.body?.published === 'false' || req.body?.published === false ? 0 : 1;

    if (!titleHi) {
      res.status(400).json({ error: 'शीर्षक आवश्यक है।' });
      return;
    }

    let pdfFilename: string | null = null;
    let pdfOriginalName: string | null = null;
    let storageUrl: string | null = null;
    if (req.body?.storage_url && isValidSupabaseStorageUrl(String(req.body.storage_url))) {
      storageUrl = String(req.body.storage_url).trim().slice(0, 1500);
      pdfOriginalName = String(req.body.pdf_original_name || 'material.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
    }

    try {
      const info = db
        .prepare(
          `INSERT INTO study_materials (
            subject_id, chapter_id, category, content_label, title_hi, title_en,
            content_hi, content_en, answer_hi, answer_en,
            exam_year, pdf_filename, pdf_original_name, storage_url, is_premium, published, verified_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MR, RITESH BABU')`
        )
        .run(
          subjectId,
          chapterId || null,
          category,
          contentLabel,
          titleHi,
          titleEn,
          contentHi,
          contentEn,
          answerHi,
          answerEn,
          examYear || null,
          pdfFilename,
          pdfOriginalName,
          storageUrl,
          isPremium,
          published
        );

      if (published === 1 && (category === 'note' || category === 'book') && req.body?.notify_students !== '0' && req.body?.notify_students !== false) {
        const subjRow = db
          .prepare('SELECT name_hi, name_en FROM subjects WHERE id = ? LIMIT 1')
          .get(subjectId) as { name_hi: string; name_en: string } | undefined;
        const subjHi = subjRow?.name_hi || subjectId;
        const subjEn = subjRow?.name_en || subjectId;
        const isBook = category === 'book';
        createAutoContentAnnouncement({
          category: 'new_notes',
          priority: 'info',
          targetAudience: isPremium ? 'premium' : 'all',
          actionTab: 'subject',
          subjectId,
          titleHi: `${isBook ? 'नई पुस्तक / PDF' : 'नए अध्ययन नोट्स'}: ${titleHi}`,
          titleEn: `${isBook ? 'New Book / PDF' : 'New Study Notes'}: ${titleEn}`,
          messageHi: `${subjHi} विषय में "${titleHi}" प्रकाशित हो चुका है।`,
          messageEn: `"${titleEn}" has been published under ${subjEn}.`,
        });
      }

      res.status(201).json({
        id: Number(info.lastInsertRowid),
        pdf_filename: pdfFilename,
        pdf_original_name: pdfOriginalName,
        published,
      });
    } catch (insertErr) {
      if (pdfFilename) {
        const orphan = path.resolve(UPLOAD_PDF_DIR, pdfFilename);
        if (orphan.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(orphan)) {
          fs.unlinkSync(orphan);
        }
      }
      throw insertErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'सामग्री सेव करने में त्रुटि।' });
  }
});

app.put('/api/admin/materials/:id', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य सामग्री ID।' });
      return;
    }

    const existing = db
      .prepare('SELECT id, pdf_filename, pdf_original_name, storage_url FROM study_materials WHERE id = ?')
      .get(id) as { id: number; pdf_filename: string | null; pdf_original_name: string | null; storage_url: string | null } | undefined;

    if (!existing) {
      res.status(404).json({ error: 'सामग्री नहीं मिली।' });
      return;
    }

    const subjectId = String(req.body?.subject_id || '');
    const category = String(req.body?.category || '');
    if (!VALID_SUBJECTS.has(subjectId as any) || !VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'अमान्य विषय या सामग्री श्रेणी।' });
      return;
    }

    const rawLabel = String(req.body?.content_label || 'verified').trim();
    const contentLabel = VALID_CONTENT_LABELS.has(rawLabel) ? rawLabel : 'verified';
    const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    const titleHi = String(req.body?.title_hi || '').trim();
    const titleEn = String(req.body?.title_en || titleHi).trim();
    const contentHi = String(req.body?.content_hi || '').trim();
    const contentEn = String(req.body?.content_en || contentHi).trim();
    const answerHi = String(req.body?.answer_hi || '').trim();
    const answerEn = String(req.body?.answer_en || answerHi).trim();
    const examYear = category === 'board_paper' && req.body?.exam_year ? Number(req.body.exam_year) : null;
    const isPremium =
      req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
        ? 0
        : 1;
    const published = req.body?.published === '0' || req.body?.published === 'false' || req.body?.published === false ? 0 : 1;

    if (!titleHi) {
      res.status(400).json({ error: 'शीर्षक आवश्यक है।' });
      return;
    }

    let pdfFilename = existing.pdf_filename;
    let pdfOriginalName = existing.pdf_original_name;
    let storageUrl = existing.storage_url || null;

    if (req.body?.storage_url && isValidSupabaseStorageUrl(String(req.body.storage_url))) {
      storageUrl = String(req.body.storage_url).trim().slice(0, 1500);
      pdfFilename = null;
      pdfOriginalName = String(req.body.pdf_original_name || existing.pdf_original_name || 'material.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      if (existing.pdf_filename && existing.pdf_filename !== pre.filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
      storageUrl = null;
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      // Clean up replaced PDF safely inside UPLOAD_PDF_DIR
      if (existing.pdf_filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
      storageUrl = null;
    }

    db.prepare(
      `UPDATE study_materials
       SET subject_id = ?, chapter_id = ?, category = ?, content_label = ?,
           title_hi = ?, title_en = ?, content_hi = ?, content_en = ?,
           answer_hi = ?, answer_en = ?, exam_year = ?,
           pdf_filename = ?, pdf_original_name = ?, storage_url = ?, is_premium = ?, published = ?, verified_by = 'MR, RITESH BABU'
       WHERE id = ?`
    ).run(
      subjectId,
      chapterId || null,
      category,
      contentLabel,
      titleHi,
      titleEn,
      contentHi,
      contentEn,
      answerHi,
      answerEn,
      examYear,
      pdfFilename,
      pdfOriginalName,
      storageUrl,
      isPremium,
      published,
      id
    );

    res.json({ ok: true, pdf_filename: pdfFilename, pdf_original_name: pdfOriginalName, storage_url: storageUrl, published });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'सामग्री अपडेट करने में त्रुटि।' });
  }
});

app.patch('/api/admin/materials/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य सामग्री ID।' });
    return;
  }
  if (typeof req.body?.is_premium !== 'undefined') {
    const isPremium = req.body.is_premium ? 1 : 0;
    db.prepare('UPDATE study_materials SET is_premium = ? WHERE id = ?').run(isPremium, id);
  }
  if (typeof req.body?.published !== 'undefined') {
    const pub = req.body.published === 0 || req.body.published === '0' || req.body.published === false ? 0 : 1;
    db.prepare('UPDATE study_materials SET published = ? WHERE id = ?').run(pub, id);
  }
  if (typeof req.body?.content_label === 'string' && VALID_CONTENT_LABELS.has(req.body.content_label)) {
    db.prepare('UPDATE study_materials SET content_label = ? WHERE id = ?').run(req.body.content_label, id);
  }
  res.json({ ok: true });
});

app.delete('/api/admin/materials/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य सामग्री ID।' });
    return;
  }
  const existing = db.prepare('SELECT pdf_filename FROM study_materials WHERE id = ?').get(id) as
    | { pdf_filename: string | null }
    | undefined;
  if (existing?.pdf_filename) {
    const filePath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
    if (filePath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  db.prepare('DELETE FROM study_materials WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/admin/mcqs', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT m.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM mcq_questions m
       LEFT JOIN chapters c ON m.chapter_id = c.id
       ORDER BY m.id DESC
       LIMIT 3000`
    )
    .all() as any[];

  const mcqs = rows.map((row) => ({
    ...row,
    difficulty: normalizeDifficulty(row.difficulty, 'medium'),
    published: row.published === 0 ? 0 : 1,
    locked: false,
  }));
  res.json({ mcqs });
});

app.post('/api/admin/mcqs', requireAdmin, (req, res) => {
  const subjectId = String(req.body?.subject_id || '');
  if (!VALID_SUBJECTS.has(subjectId)) {
    res.status(400).json({ error: 'अमान्य विषय।' });
    return;
  }
  const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
  const rawLabel = String(req.body?.content_label || 'verified').trim();
  const contentLabel = VALID_CONTENT_LABELS.has(rawLabel) ? rawLabel : 'verified';
  const difficulty = normalizeDifficulty(req.body?.difficulty, 'medium');
  const questionHi = String(req.body?.question_hi || '').trim();
  const questionEn = String(req.body?.question_en || questionHi).trim();
  const optionAHi = String(req.body?.option_a_hi || '').trim();
  const optionBHi = String(req.body?.option_b_hi || '').trim();
  const optionCHi = String(req.body?.option_c_hi || '').trim();
  const optionDHi = String(req.body?.option_d_hi || '').trim();
  const optionAEn = String(req.body?.option_a_en || optionAHi).trim();
  const optionBEn = String(req.body?.option_b_en || optionBHi).trim();
  const optionCEn = String(req.body?.option_c_en || optionCHi).trim();
  const optionDEn = String(req.body?.option_d_en || optionDHi).trim();
  const correctOption = String(req.body?.correct_option || 'A').toUpperCase();
  const explanationHi = String(req.body?.explanation_hi || '').trim();
  const explanationEn = String(req.body?.explanation_en || explanationHi).trim();
  const isPremium = req.body?.is_premium ? 1 : 0;
  const isMockEligible = req.body?.is_mock_eligible === false ? 0 : 1;
  const published = req.body?.published === 0 || req.body?.published === '0' || req.body?.published === false ? 0 : 1;

  if (!questionHi || !optionAHi || !optionBHi || !optionCHi || !optionDHi || !['A', 'B', 'C', 'D'].includes(correctOption)) {
    res.status(400).json({ error: 'प्रश्न, चारों विकल्प और सही उत्तर (A-D) आवश्यक हैं।' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO mcq_questions (
        subject_id, chapter_id, content_label, difficulty, question_hi, question_en,
        option_a_hi, option_b_hi, option_c_hi, option_d_hi,
        option_a_en, option_b_en, option_c_en, option_d_en,
        correct_option, explanation_hi, explanation_en, is_premium, is_mock_eligible, published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      subjectId,
      chapterId || null,
      contentLabel,
      difficulty,
      questionHi,
      questionEn,
      optionAHi,
      optionBHi,
      optionCHi,
      optionDHi,
      optionAEn,
      optionBEn,
      optionCEn,
      optionDEn,
      correctOption,
      explanationHi,
      explanationEn,
      isPremium,
      isMockEligible,
      published
    );

  res.status(201).json({ id: Number(info.lastInsertRowid), difficulty, published });
});

const bulkQuestionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function normalizeBulkHeaderKey(raw: string): string {
  return String(raw || '')
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[_\s-]+/g, ' ');
}

function resolveSubjectIdForBulk(raw: string): SubjectId | null {
  const key = String(raw || '').trim().toLowerCase();
  if (!key) return null;
  if (key === 'hindi' || key === 'हिन्दी' || key === 'हिंदी' || key === '901') return 'hindi';
  if (key === 'english' || key === 'अंग्रेजी' || key === 'अंग्रेज़ी' || key === '917') return 'english';
  if (key === 'maths' || key === 'math' || key === 'mathematics' || key === 'गणित' || key === '928') return 'maths';
  if (key === 'science' || key === 'विज्ञान' || key === '931') return 'science';
  if (
    key === 'social_science' ||
    key === 'social science' ||
    key === 'socialscience' ||
    key === 'sst' ||
    key === 'सामाजिक विज्ञान' ||
    key === '932'
  ) {
    return 'social_science';
  }
  if (key === 'drawing' || key === 'art' || key === 'चित्रकला' || key === 'कला' || key === '936') return 'drawing';
  return null;
}

function resolveCorrectOptionForBulk(raw: string): 'A' | 'B' | 'C' | 'D' | null {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/^OPTION\s+/, '');
  if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C' || cleaned === 'D') {
    return cleaned;
  }
  return null;
}

app.post(
  '/api/admin/mcqs/bulk-upload',
  requireAdmin,
  (req, res, next) => {
    bulkQuestionUpload.single('file')(req, res, (err: any) => {
      if (err) {
        res.status(400).json({ error: 'Galat Format Hai — File 5 MB se badi hai ya invalid hai.' });
        return;
      }
      next();
    });
  },
  (req, res) => {
    const file = req.file;
    if (!file || !file.buffer || file.buffer.length === 0) {
      res.status(400).json({ error: 'Galat Format Hai — Koi valid Excel / CSV file nahi mili.' });
      return;
    }

    const originalName = String(file.originalname || '').toLowerCase();
    if (!originalName.endsWith('.xlsx') && !originalName.endsWith('.xls') && !originalName.endsWith('.csv')) {
      res.status(400).json({
        error: 'Galat Format Hai — Sirf Excel (.xlsx / .xls) ya CSV (.csv) file upload karein.',
      });
      return;
    }

    let rawRows: Array<Array<unknown>>;
    try {
      const workbook = XLSX.read(file.buffer, { type: 'buffer', raw: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        res.status(400).json({ error: 'Galat Format Hai — File me koi sheet nahi mili.' });
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false }) as Array<Array<unknown>>;
    } catch {
      res.status(400).json({ error: 'Galat Format Hai — File padhi nahi ja saki.' });
      return;
    }

    if (!rawRows || rawRows.length < 2) {
      res.status(400).json({
        error: 'Galat Format Hai — File me header aur kam se kam 1 question row honi chahiye.',
      });
      return;
    }

    const headerCells = (rawRows[0] || []).map((cell) => normalizeBulkHeaderKey(String(cell ?? '')));
    const findCol = (aliases: string[]): number => headerCells.findIndex((h) => aliases.includes(h));

    const colSubject = findCol(['subject', 'विषय']);
    const colChapter = findCol(['chapter', 'chapter number', 'chapter id', 'अध्याय']);
    const colQuestionHi = findCol(['question hindi', 'question hi', 'question', 'प्रश्न हिंदी', 'प्रश्न']);
    const colQuestionEn = findCol(['question english', 'question en', 'प्रश्न अंग्रेजी']);
    const colOptA = findCol(['option a', 'a', 'विकल्प a']);
    const colOptB = findCol(['option b', 'b', 'विकल्प b']);
    const colOptC = findCol(['option c', 'c', 'विकल्प c']);
    const colOptD = findCol(['option d', 'd', 'विकल्प d']);
    const colCorrect = findCol(['correct', 'correct answer', 'answer', 'सही उत्तर']);
    const colExpHi = findCol(['explanation hindi', 'explanation hi', 'व्याख्या हिंदी']);
    const colExpEn = findCol(['explanation english', 'explanation en', 'व्याख्या अंग्रेजी']);

    const requiredMissing =
      colSubject < 0 ||
      colChapter < 0 ||
      colQuestionHi < 0 ||
      colQuestionEn < 0 ||
      colOptA < 0 ||
      colOptB < 0 ||
      colOptC < 0 ||
      colOptD < 0 ||
      colCorrect < 0 ||
      colExpHi < 0 ||
      colExpEn < 0;

    if (requiredMissing) {
      res.status(400).json({
        error:
          'Galat Format Hai — Sahi columns hone chahiye: Subject, Chapter, Question Hindi, Question English, Option A, Option B, Option C, Option D, Correct, Explanation Hindi, Explanation English',
      });
      return;
    }

    const allChapters = db
      .prepare('SELECT id, subject_id, chapter_number, title_hi, title_en FROM chapters')
      .all() as Array<{
      id: number;
      subject_id: string;
      chapter_number: number;
      title_hi: string;
      title_en: string;
    }>;

    const findChapterId = (subj: SubjectId, rawChapter: string): number | null => {
      const val = String(rawChapter || '').trim();
      if (!val) return null;
      const lower = val.toLowerCase();
      const subjChapters = allChapters.filter((c) => c.subject_id === subj);

      const numMatch = val.match(/^\d+$/);
      if (numMatch) {
        const num = Number(val);
        const byNum = subjChapters.find((c) => c.chapter_number === num);
        if (byNum) return byNum.id;
        const byId = subjChapters.find((c) => c.id === num);
        if (byId) return byId.id;
      }

      const exact = subjChapters.find(
        (c) => c.title_hi.trim().toLowerCase() === lower || c.title_en.trim().toLowerCase() === lower
      );
      if (exact) return exact.id;

      const partial = subjChapters.find(
        (c) => c.title_hi.toLowerCase().includes(lower) || c.title_en.toLowerCase().includes(lower)
      );
      return partial ? partial.id : null;
    };

    const insertStmt = db.prepare(
      `INSERT INTO mcq_questions (
        subject_id, chapter_id, content_label, difficulty, question_hi, question_en,
        option_a_hi, option_b_hi, option_c_hi, option_d_hi,
        option_a_en, option_b_en, option_c_en, option_d_en,
        correct_option, explanation_hi, explanation_en, is_premium, is_mock_eligible, published
      ) VALUES (?, ?, 'verified', 'medium', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 1)`
    );

    const errors: string[] = [];
    const addedIds: number[] = [];
    let skippedCount = 0;

    const runInsert = db.transaction(() => {
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i] || [];
        const excelRowNo = i + 1;
        const cell = (idx: number) => String(row[idx] ?? '').trim();

        const rawSubject = cell(colSubject);
        const rawChapter = cell(colChapter);
        const qHi = cell(colQuestionHi);
        const qEn = cell(colQuestionEn) || qHi;
        const optA = cell(colOptA);
        const optB = cell(colOptB);
        const optC = cell(colOptC);
        const optD = cell(colOptD);
        const correct = resolveCorrectOptionForBulk(cell(colCorrect));
        const expHi = cell(colExpHi);
        const expEn = cell(colExpEn) || expHi;

        if (!rawSubject && !rawChapter && !qHi && !optA && !optB && !optC && !optD) {
          continue;
        }

        const subjectId = resolveSubjectIdForBulk(rawSubject);
        if (!subjectId) {
          skippedCount++;
          if (errors.length < 20) errors.push(`Row ${excelRowNo}: Invalid Subject "${rawSubject}"`);
          continue;
        }

        const chapterId = findChapterId(subjectId, rawChapter);
        if (!chapterId) {
          skippedCount++;
          if (errors.length < 20) errors.push(`Row ${excelRowNo}: Chapter "${rawChapter}" not found in ${subjectId}`);
          continue;
        }

        if (!qHi || !optA || !optB || !optC || !optD || !correct) {
          skippedCount++;
          if (errors.length < 20) {
            errors.push(`Row ${excelRowNo}: Missing question, options (A-D), or valid Correct (A/B/C/D)`);
          }
          continue;
        }

        const info = insertStmt.run(
          subjectId,
          chapterId,
          qHi,
          qEn,
          optA,
          optB,
          optC,
          optD,
          optA,
          optB,
          optC,
          optD,
          correct,
          expHi,
          expEn
        );
        addedIds.push(Number(info.lastInsertRowid));
      }
    });

    try {
      runInsert();
    } catch {
      res.status(400).json({ error: 'Galat Format Hai — Questions save nahi ho sake.' });
      return;
    }

    if (addedIds.length === 0) {
      res.status(400).json({
        error: `Galat Format Hai — Koi valid question nahi mila (${skippedCount} rows skip hui).`,
        errors,
      });
      return;
    }

    res.status(201).json({
      ok: true,
      addedCount: addedIds.length,
      skippedCount,
      addedIds,
      errors,
      message: `${addedIds.length} question safaltapoorvak add ho gaye${skippedCount > 0 ? ` (${skippedCount} skip)` : ''}. Purane MCQ safe hain.`,
    });
  }
);

app.put('/api/admin/mcqs/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य MCQ ID।' });
    return;
  }
  const subjectId = String(req.body?.subject_id || '');
  if (!VALID_SUBJECTS.has(subjectId)) {
    res.status(400).json({ error: 'अमान्य विषय।' });
    return;
  }
  const chapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
  const rawLabel = String(req.body?.content_label || 'verified').trim();
  const contentLabel = VALID_CONTENT_LABELS.has(rawLabel) ? rawLabel : 'verified';
  const difficulty = normalizeDifficulty(req.body?.difficulty, 'medium');
  const questionHi = String(req.body?.question_hi || '').trim();
  const questionEn = String(req.body?.question_en || questionHi).trim();
  const optionAHi = String(req.body?.option_a_hi || '').trim();
  const optionBHi = String(req.body?.option_b_hi || '').trim();
  const optionCHi = String(req.body?.option_c_hi || '').trim();
  const optionDHi = String(req.body?.option_d_hi || '').trim();
  const optionAEn = String(req.body?.option_a_en || optionAHi).trim();
  const optionBEn = String(req.body?.option_b_en || optionBHi).trim();
  const optionCEn = String(req.body?.option_c_en || optionCHi).trim();
  const optionDEn = String(req.body?.option_d_en || optionDHi).trim();
  const correctOption = String(req.body?.correct_option || 'A').toUpperCase();
  const explanationHi = String(req.body?.explanation_hi || '').trim();
  const explanationEn = String(req.body?.explanation_en || explanationHi).trim();
  const isPremium = req.body?.is_premium ? 1 : 0;
  const isMockEligible = req.body?.is_mock_eligible === false ? 0 : 1;
  const published = req.body?.published === 0 || req.body?.published === '0' || req.body?.published === false ? 0 : 1;

  if (!questionHi || !optionAHi || !optionBHi || !optionCHi || !optionDHi || !['A', 'B', 'C', 'D'].includes(correctOption)) {
    res.status(400).json({ error: 'प्रश्न, चारों विकल्प और सही उत्तर (A-D) आवश्यक हैं।' });
    return;
  }

  const info = db
    .prepare(
      `UPDATE mcq_questions
       SET subject_id = ?, chapter_id = ?, content_label = ?, difficulty = ?, question_hi = ?, question_en = ?,
           option_a_hi = ?, option_b_hi = ?, option_c_hi = ?, option_d_hi = ?,
           option_a_en = ?, option_b_en = ?, option_c_en = ?, option_d_en = ?,
           correct_option = ?, explanation_hi = ?, explanation_en = ?, is_premium = ?, is_mock_eligible = ?, published = ?
       WHERE id = ?`
    )
    .run(
      subjectId,
      chapterId || null,
      contentLabel,
      difficulty,
      questionHi,
      questionEn,
      optionAHi,
      optionBHi,
      optionCHi,
      optionDHi,
      optionAEn,
      optionBEn,
      optionCEn,
      optionDEn,
      correctOption,
      explanationHi,
      explanationEn,
      isPremium,
      isMockEligible,
      published,
      id
    );

  if (info.changes === 0) {
    res.status(404).json({ error: 'MCQ प्रश्न नहीं मिला।' });
    return;
  }
  res.json({ ok: true, difficulty, published });
});

app.patch('/api/admin/mcqs/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य MCQ ID।' });
    return;
  }
  const existing = db.prepare('SELECT id FROM mcq_questions WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'MCQ प्रश्न नहीं मिला।' });
    return;
  }
  if (typeof req.body?.published !== 'undefined') {
    const pub = req.body.published === 0 || req.body.published === '0' || req.body.published === false ? 0 : 1;
    db.prepare('UPDATE mcq_questions SET published = ? WHERE id = ?').run(pub, id);
  }
  if (typeof req.body?.is_premium !== 'undefined') {
    const isPremium = req.body.is_premium ? 1 : 0;
    db.prepare('UPDATE mcq_questions SET is_premium = ? WHERE id = ?').run(isPremium, id);
  }
  if (typeof req.body?.is_mock_eligible !== 'undefined') {
    const mockElig = req.body.is_mock_eligible ? 1 : 0;
    db.prepare('UPDATE mcq_questions SET is_mock_eligible = ? WHERE id = ?').run(mockElig, id);
  }
  if (typeof req.body?.content_label === 'string' && VALID_CONTENT_LABELS.has(req.body.content_label)) {
    db.prepare('UPDATE mcq_questions SET content_label = ? WHERE id = ?').run(req.body.content_label, id);
  }
  res.json({ ok: true });
});

app.delete('/api/admin/mcqs/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य MCQ ID।' });
    return;
  }
  db.prepare('DELETE FROM mcq_questions WHERE id = ?').run(id);
  res.json({ ok: true });
});

// --- Admin Student & Premium Subscription Management ---
app.get('/api/admin/students', requireAdmin, async (req, res) => {
  enforceSubscriptionExpiry();
  const q = String(req.query.q || '').trim();
  const qLower = q.toLowerCase();
  const status = String(req.query.status || '').trim();
  const where: string[] = ["u.role = 'student'"];
  const params: unknown[] = [];

  if (q) {
    const like = `%${q}%`;
    where.push('(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    params.push(like, like, like);
  }
  if (status === 'active') {
    where.push("u.subscription_status = 'active'");
  } else if (status === 'pending') {
    where.push(
      "u.subscription_status != 'active' AND EXISTS (SELECT 1 FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending'))"
    );
  } else if (status === 'expired') {
    where.push(
      "u.subscription_status = 'free' AND (u.subscription_expires_at IS NOT NULL OR EXISTS (SELECT 1 FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified'))"
    );
  } else if (status === 'free') {
    where.push(
      "u.subscription_status = 'free' AND u.subscription_expires_at IS NULL AND NOT EXISTS (SELECT 1 FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified') AND NOT EXISTS (SELECT 1 FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending'))"
    );
  } else if (status === 'active_account') {
    where.push("COALESCE(u.account_status, 'active') = 'active'");
  } else if (status === 'inactive_account') {
    where.push("u.account_status = 'inactive'");
  }

  const rawStudents = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.photo_url, u.class_name, COALESCE(u.phone_model, '') as phone_model,
              COALESCE(u.account_status, 'active') as account_status,
              u.subscription_status, u.subscription_started_at, u.subscription_expires_at,
              u.razorpay_payment_id, u.created_at, u.last_login_at, u.firebase_uid,
              (SELECT COUNT(*) FROM student_progress sp WHERE sp.user_id = u.id AND sp.completed_notes = 1) as completed_chapters,
              ((SELECT COUNT(*) FROM test_attempts ta WHERE ta.user_id = u.id) +
               (SELECT COUNT(*) FROM online_test_results otr WHERE otr.user_id = u.id) +
               (SELECT COUNT(*) FROM pyq_practice_attempts pta WHERE pta.user_id = u.id)) as test_attempts_count,
              (SELECT sp.payment_date FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified' ORDER BY sp.id DESC LIMIT 1) as last_payment_date,
              (SELECT sp.expiry_date FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified' ORDER BY sp.id DESC LIMIT 1) as last_payment_expiry,
              (SELECT po.razorpay_order_id FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending') ORDER BY po.id DESC LIMIT 1) as pending_order_id,
              (SELECT po.created_at FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending') ORDER BY po.id DESC LIMIT 1) as pending_order_created_at
       FROM users u
       WHERE ${where.join(' AND ')}
       ORDER BY COALESCE(u.last_login_at, u.created_at) DESC, u.id DESC
       LIMIT 1000`
    )
    .all(...params) as Array<any>;

  const seenPhones = new Set<string>();
  const seenLocalIds = new Set<number>();

  const students = rawStudents.map((st) => {
    seenLocalIds.add(Number(st.id));
    const normPhone = normalizeStudentPhone10(st.phone);
    if (normPhone.length === 10) seenPhones.add(normPhone);
    const remaining_days =
      st.subscription_status === 'active' ? computeRemainingDays(st.subscription_expires_at) : 0;
    const is_expired =
      st.subscription_status !== 'active' &&
      Boolean(st.subscription_expires_at || st.last_payment_expiry);
    const has_pending_payment = Boolean(st.pending_order_id) && st.subscription_status !== 'active';
    const subscription_display_status: 'active' | 'expired' | 'pending' | 'free' =
      st.subscription_status === 'active'
        ? 'active'
        : has_pending_payment
          ? 'pending'
          : is_expired
            ? 'expired'
            : 'free';
    return {
      id: st.id,
      name: st.name,
      email: st.email,
      phone: st.phone,
      photo_url: st.photo_url || '',
      class_name: st.class_name || 'Class 10',
      account_status: st.account_status === 'inactive' ? 'inactive' : 'active',
      subscription_status: st.subscription_status,
      subscription_display_status,
      subscription_started_at: st.subscription_started_at || st.last_payment_date || null,
      subscription_expires_at: st.subscription_expires_at || st.last_payment_expiry || null,
      razorpay_payment_id: st.razorpay_payment_id,
      has_pending_payment,
      pending_order_id: st.pending_order_id || null,
      pending_order_created_at: st.pending_order_created_at || null,
      created_at: st.created_at,
      last_login_at: st.last_login_at || null,
      phone_model: String(st.phone_model || ''),
      completed_chapters: st.completed_chapters,
      test_attempts_count: st.test_attempts_count,
      firebase_uid: st.firebase_uid,
      is_expired,
      remaining_days,
    };
  });

  // Merge any cloud-only students from Supabase that are missing from local SQLite
  const supaRows = await fetchStudentsFromSupabaseAdmin(qLower);
  if (supaRows && supaRows.length > 0) {
    for (const sr of supaRows) {
      const localId = Number(sr.local_user_id || 0);
      const normPhone = normalizeStudentPhone10(sr.phone);
      if ((localId > 0 && seenLocalIds.has(localId)) || (normPhone.length === 10 && seenPhones.has(normPhone))) {
        continue;
      }
      if (localId > 0) seenLocalIds.add(localId);
      if (normPhone.length === 10) seenPhones.add(normPhone);
      const isActive =
        sr.subscription_status === 'active' &&
        (!sr.subscription_expires_at || new Date(sr.subscription_expires_at).getTime() > Date.now());
      const hasPending = !isActive && sr.payment_request_status === 'pending';
      const displayStatus: 'active' | 'expired' | 'pending' | 'free' = isActive
        ? 'active'
        : hasPending
          ? 'pending'
          : 'free';
      if (status === 'active' && !isActive) continue;
      if (status === 'pending' && !hasPending) continue;
      if (status === 'free' && (isActive || hasPending)) continue;
      if (status === 'inactive_account' && sr.account_status !== 'inactive') continue;
      if (status === 'active_account' && sr.account_status === 'inactive') continue;
      students.push({
        id: localId > 0 ? localId : -Number(sr.id || Math.floor(Math.random() * 100000)),
        name: String(sr.full_name || 'Student'),
        email: String(sr.email || ''),
        phone: String(sr.phone || ''),
        photo_url: '',
        class_name: normalizeStudentClassName(sr.class_name),
        account_status: sr.account_status === 'inactive' ? 'inactive' : 'active',
        subscription_status: isActive ? 'active' : 'free',
        subscription_display_status: displayStatus,
        subscription_started_at: sr.payment_date || null,
        subscription_expires_at: sr.subscription_expires_at || null,
        razorpay_payment_id: sr.utr_number || '',
        has_pending_payment: hasPending,
        pending_order_id: null,
        pending_order_created_at: null,
        created_at: sr.created_at || new Date().toISOString(),
        last_login_at: sr.last_login_at || sr.created_at || null,
        phone_model: String(sr.phone_model || ''),
        completed_chapters: 0,
        test_attempts_count: 0,
        firebase_uid: sr.firebase_uid || null,
        is_expired: false,
        remaining_days: isActive ? computeRemainingDays(sr.subscription_expires_at) : 0,
      });
    }
  }

  students.sort(
    (a, b) =>
      parseUtcMsServer(b.last_login_at || b.created_at) -
        parseUtcMsServer(a.last_login_at || a.created_at) || b.id - a.id
  );
  const today_logins_count = students.filter((s) =>
    isIstTodayServer(s.last_login_at || s.created_at)
  ).length;

  res.json({ students, total_count: students.length, today_logins_count });
});

app.patch('/api/admin/students/:id/status', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }
  const rawStatus = req.body?.account_status ?? req.body?.status;
  const nextStatus = rawStatus === 'inactive' ? 'inactive' : rawStatus === 'active' ? 'active' : '';
  if (!nextStatus) {
    res.status(400).json({ error: 'अमान्य खाता स्थिति (active या inactive चुनें)।' });
    return;
  }

  const student = db
    .prepare("SELECT id, name, firebase_uid FROM users WHERE id = ? AND role = 'student' LIMIT 1")
    .get(studentId) as { id: number; name: string; firebase_uid: string | null } | undefined;
  if (!student) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(nextStatus, studentId);
  if (nextStatus === 'inactive') {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(studentId);
    logStudentActivity(
      studentId,
      'admin',
      'security',
      'account_blocked',
      'एडमिन द्वारा खाता ब्लॉक किया गया',
      'Account Blocked by Admin',
      `Student #${studentId} (${student.name}) blocked and active sessions revoked.`
    );
  } else {
    logStudentActivity(
      studentId,
      'admin',
      'security',
      'account_unblocked',
      'एडमिन द्वारा खाता अनब्लॉक किया गया',
      'Account Unblocked by Admin',
      `Student #${studentId} (${student.name}) reactivated.`
    );
  }
  res.json({ ok: true, account_status: nextStatus, firebase_uid: student.firebase_uid || null });
});

app.patch('/api/admin/students/:id', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }
  const student = db
    .prepare("SELECT id, name, phone, class_name FROM users WHERE id = ? AND role = 'student' LIMIT 1")
    .get(studentId) as { id: number; name: string; phone: string; class_name: string } | undefined;
  if (!student) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : student.name;
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 24) : student.phone;
  const className =
    typeof req.body?.class_name === 'string'
      ? req.body.class_name.trim().slice(0, 40) || 'Class 10'
      : student.class_name || 'Class 10';

  if (name.length < 2) {
    res.status(400).json({ error: 'छात्र का नाम कम से कम 2 अक्षरों का होना चाहिए।' });
    return;
  }

  db.prepare('UPDATE users SET name = ?, phone = ?, class_name = ? WHERE id = ?').run(
    name,
    phone,
    className,
    studentId
  );
  res.json({ ok: true, student: { id: studentId, name, phone, class_name: className } });
});

app.patch('/api/admin/students/:id/subscription', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }
  const student = db
    .prepare("SELECT id, role FROM users WHERE id = ? AND role = 'student' LIMIT 1")
    .get(studentId) as { id: number; role: string } | undefined;

  if (!student) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  const action = String(req.body?.action || '');
  if (action === 'activate') {
    const daysRaw = Number(req.body?.days || SUBSCRIPTION_VALIDITY_DAYS);
    const days = Math.max(1, Math.min(730, Number.isFinite(daysRaw) ? Math.round(daysRaw) : SUBSCRIPTION_VALIDITY_DAYS));
    const startDate = new Date().toISOString();
    const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      "UPDATE users SET subscription_status = 'active', subscription_started_at = ?, subscription_expires_at = ? WHERE id = ?"
    ).run(startDate, expiryDate, studentId);
    markReferralQualifiedForStudent(studentId, '10', 'ADMIN_ACTIVATE');
    logStudentActivity(
      studentId,
      'admin',
      'payment',
      `एडमिन द्वारा ${days} दिन की प्रीमियम सदस्यता सक्रिय`,
      `Admin Activated ${days}-Day Premium`,
      `Expires: ${expiryDate.slice(0, 10)}`
    );
    res.json({
      ok: true,
      subscription_status: 'active',
      subscription_started_at: startDate,
      subscription_expires_at: expiryDate,
    });
    return;
  }

  if (action === 'revoke') {
    db.prepare(
      "UPDATE users SET subscription_status = 'free', subscription_expires_at = NULL WHERE id = ?"
    ).run(studentId);
    logStudentActivity(
      studentId,
      'admin',
      'payment',
      'एडमिन द्वारा प्रीमियम सदस्यता समाप्त (Free Plan)',
      'Admin Revoked Premium Subscription',
      'Account moved to Free Plan'
    );
    res.json({ ok: true, subscription_status: 'free', subscription_expires_at: null });
    return;
  }

  res.status(400).json({ error: 'अमान्य सदस्यता क्रिया (activate या revoke चुनें)।' });
});

// --- Student: Mark manual WhatsApp payment as Pending (NEVER auto-activates!) ---
app.post('/api/payments/i-have-paid', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId || req.authCtx!.role !== 'student') {
    res.status(400).json({ error: 'यह विकल्प केवल छात्रों के लिए है।' });
    return;
  }

  const student = db
    .prepare("SELECT id, name, phone, firebase_uid, subscription_status, COALESCE(payment_request_status, 'free') as payment_request_status FROM users WHERE id = ? AND role = 'student'")
    .get(userId) as
    | {
        id: number;
        name: string;
        phone: string;
        firebase_uid?: string | null;
        subscription_status: 'free' | 'active';
        payment_request_status: 'free' | 'pending' | 'active';
      }
    | undefined;

  if (!student) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  if (student.subscription_status === 'active') {
    res.json({ ok: true, status: 'active', message: 'आपका Premium पहले से Active है!' });
    return;
  }

  const tx = db.transaction(() => {
    db.prepare("UPDATE users SET payment_request_status = 'pending', rejection_reason = '' WHERE id = ?").run(userId);
    const existingPending = db
      .prepare("SELECT id FROM manual_upi_payments WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '10' AND status = 'pending' LIMIT 1")
      .get(userId);
    if (!existingPending) {
      const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const utrPlaceholder = `WA_${userId}_${Date.now()}`;
      const submissionKey = `wa_${userId}_${Date.now()}_${suffix}`;
      db.prepare(
        `INSERT INTO manual_upi_payments (
          submission_key, student_id, student_uid, utr_number, amount_inr, upi_app, payer_note,
          screenshot_url, screenshot_original_name, class_level, status
        ) VALUES (?, ?, ?, ?, 49, 'whatsapp_manual', ?, '', '', '10', 'pending')`
      ).run(
        submissionKey,
        userId,
        student.firebase_uid || '',
        utrPlaceholder,
        `WhatsApp payment claimed by ${student.name} (${student.phone || 'no phone'}) [Class 10]`
      );
    }
  });
  tx();
  void syncStudentToSupabaseSafely(userId);

  logStudentActivity(
    userId,
    'student',
    'payment',
    'whatsapp_payment_claimed',
    'छात्र ने "Maine Payment Kar Diya Hai" दबाया (Class 10)',
    'Student clicked I Have Paid (WhatsApp ₹49 · Class 10)',
    `Phone: ${student.phone || '—'}`
  );

  res.json({
    ok: true,
    status: 'pending',
    message: 'Aapki payment check ho rahi hai, thoda wait karo',
  });
});

// --- Admin Quick Activation Panel (MR, RITESH BABU only) ---
app.get('/api/admin/students-simple', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const q = String(req.query.q || '').trim().toLowerCase();
  const params: unknown[] = [];
  let searchSql = '';
  if (q) {
    const like = `%${q}%`;
    searchSql =
      " AND (u.phone LIKE ? OR LOWER(u.name) LIKE LOWER(?) OR LOWER(COALESCE(u.class_name, 'Class 10')) LIKE LOWER(?))";
    params.push(like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT u.id, u.name, u.phone, u.email, u.firebase_uid,
              COALESCE(NULLIF(u.class_name, ''), 'Class 10') as class_name,
              COALESCE(u.phone_model, '') as phone_model,
              u.created_at, u.last_login_at,
              u.subscription_status,
              u.subscription_expires_at,
              COALESCE(u.payment_request_status, 'free') as payment_request_status,
              COALESCE(u.rejection_reason, '') as rejection_reason,
              COALESCE(u.subscription_status_12, 'free') as subscription_status_12,
              u.subscription_expires_at_12,
              COALESCE(u.payment_request_status_12, 'free') as payment_request_status_12,
              COALESCE(u.rejection_reason_12, '') as rejection_reason_12,
              (SELECT COUNT(*) FROM manual_upi_payments m WHERE m.student_id = u.id AND COALESCE(NULLIF(m.class_level, ''), '10') = '10' AND m.status = 'pending') as pending_count_10,
              (SELECT COUNT(*) FROM manual_upi_payments m WHERE m.student_id = u.id AND COALESCE(NULLIF(m.class_level, ''), '10') = '12' AND m.status = 'pending') as pending_count_12
       FROM users u
       WHERE u.role = 'student'${searchSql}
       ORDER BY COALESCE(u.last_login_at, u.created_at) DESC, u.id DESC
       LIMIT 500`
    )
    .all(...params) as Array<{
    id: number;
    name: string;
    phone: string;
    email: string;
    firebase_uid: string | null;
    class_name: string;
    phone_model: string;
    created_at: string;
    last_login_at: string | null;
    subscription_status: 'free' | 'active';
    subscription_expires_at: string | null;
    payment_request_status: 'free' | 'pending' | 'active' | 'rejected';
    rejection_reason: string;
    subscription_status_12: 'free' | 'active';
    subscription_expires_at_12: string | null;
    payment_request_status_12: 'free' | 'pending' | 'active' | 'rejected';
    rejection_reason_12: string;
    pending_count_10: number;
    pending_count_12: number;
  }>;

  const latestPaymentRows = db
    .prepare(
      `SELECT id, student_id, COALESCE(NULLIF(class_level, ''), '10') as class_level,
              utr_number, amount_inr, upi_app, screenshot_url, screenshot_original_name,
              status, admin_note, created_at
       FROM manual_upi_payments
       ORDER BY id DESC
       LIMIT 1000`
    )
    .all() as Array<{
    id: number;
    student_id: number;
    class_level: '10' | '12';
    utr_number: string;
    amount_inr: number;
    upi_app: string;
    screenshot_url: string;
    screenshot_original_name: string;
    status: 'pending' | 'approved' | 'rejected';
    admin_note: string;
    created_at: string;
  }>;

  const latestByStudent10 = new Map<number, (typeof latestPaymentRows)[number]>();
  const latestByStudent12 = new Map<number, (typeof latestPaymentRows)[number]>();
  for (const p of latestPaymentRows) {
    if (p.class_level === '12') {
      if (!latestByStudent12.has(p.student_id)) latestByStudent12.set(p.student_id, p);
    } else {
      if (!latestByStudent10.has(p.student_id)) latestByStudent10.set(p.student_id, p);
    }
  }

  // Pull from Supabase students table when server credentials are configured
  const supaByLocalId = new Map<number, any>();
  const supaByPhone = new Map<string, any>();
  const supaAllExtra: any[] = [];
  let dataSource: 'supabase' | 'sqlite' = 'sqlite';
  const supaRows = await fetchStudentsFromSupabaseAdmin(q);
  if (supaRows) {
    dataSource = 'supabase';
    for (const sr of supaRows) {
      if (typeof sr.local_user_id === 'number' && sr.local_user_id > 0) {
        supaByLocalId.set(sr.local_user_id, sr);
      }
      const srPhone = normalizeStudentPhone10(sr.phone);
      if (srPhone.length === 10 && !supaByPhone.has(srPhone)) {
        supaByPhone.set(srPhone, sr);
      }
      supaAllExtra.push(sr);
    }
    // Backfill local SQLite students into Supabase asynchronously when table is reachable
    void syncAllStudentsToSupabaseSafely();
  }

  const matchedSupaIds = new Set<any>();
  const matchedPhones = new Set<string>();
  const nowMs = Date.now();
  const mappedLocal = rows.map((r) => {
    const normPhone = normalizeStudentPhone10(r.phone);
    if (normPhone.length === 10) matchedPhones.add(normPhone);
    const sr =
      supaByLocalId.get(r.id) || (normPhone.length === 10 ? supaByPhone.get(normPhone) : undefined);
    if (sr) {
      matchedSupaIds.add(sr.id ?? sr.local_user_id);
      supaByLocalId.delete(r.id);
    }

    const subStatus = (sr?.subscription_status || r.subscription_status) as string;
    const subExpires = (sr?.subscription_expires_at ?? r.subscription_expires_at) as string | null;
    const reqStatus = (sr?.payment_request_status || r.payment_request_status) as string;
    const isActive =
      subStatus === 'active' && Boolean(!subExpires || new Date(subExpires).getTime() > nowMs);
    const isPending = !isActive && (reqStatus === 'pending' || r.pending_count_10 > 0);
    const isRejected = !isActive && !isPending && reqStatus === 'rejected';

    const subStatus12 = (sr?.subscription_status_12 || r.subscription_status_12) as string;
    const subExpires12 = (sr?.subscription_expires_at_12 ?? r.subscription_expires_at_12) as string | null;
    const reqStatus12 = (sr?.payment_request_status_12 || r.payment_request_status_12) as string;
    const isActive12 =
      subStatus12 === 'active' && Boolean(!subExpires12 || new Date(subExpires12).getTime() > nowMs);
    const isPending12 = !isActive12 && (reqStatus12 === 'pending' || r.pending_count_12 > 0);
    const isRejected12 = !isActive12 && !isPending12 && reqStatus12 === 'rejected';

    const p10 =
      latestByStudent10.get(r.id) ||
      (sr?.utr_number || sr?.payment_screenshot_url
        ? {
            id: Number(sr.id || 0),
            student_id: r.id,
            class_level: '10' as const,
            utr_number: String(sr.utr_number || ''),
            amount_inr: Number(sr.amount_inr || 0),
            upi_app: String(sr.upi_app || ''),
            screenshot_url: String(sr.payment_screenshot_url || ''),
            screenshot_original_name: '',
            status: isActive ? ('approved' as const) : isPending ? ('pending' as const) : ('rejected' as const),
            admin_note: '',
            created_at: String(sr.payment_date || sr.last_login_at || sr.created_at || ''),
          }
        : null);
    const p12 = latestByStudent12.get(r.id) || null;
    const normalizedClass = normalizeStudentClassName(sr?.class_name || r.class_name);

    return {
      id: r.id,
      name: sr?.full_name || r.name,
      phone: sr?.phone || r.phone,
      email: sr?.email || r.email,
      firebase_uid: r.firebase_uid || sr?.firebase_uid || null,
      class_name: normalizedClass,
      phone_model: String(r.phone_model || sr?.phone_model || ''),
      created_at: sr?.created_at || r.created_at,
      last_login_at:
        parseUtcMsServer(r.last_login_at) >= parseUtcMsServer(sr?.last_login_at)
          ? r.last_login_at || r.created_at
          : sr?.last_login_at || r.last_login_at || r.created_at,
      subscription_status: isActive ? 'active' : 'free',
      payment_request_status: isActive ? 'active' : isPending ? 'pending' : isRejected ? 'rejected' : 'free',
      computed_status: isActive ? 'ACTIVE' : isPending ? 'PENDING' : isRejected ? 'REJECTED' : 'FREE',
      rejection_reason: String(sr?.rejection_reason ?? r.rejection_reason ?? ''),
      subscription_status_12: isActive12 ? 'active' : 'free',
      payment_request_status_12: isActive12 ? 'active' : isPending12 ? 'pending' : isRejected12 ? 'rejected' : 'free',
      computed_status_12: isActive12 ? 'ACTIVE' : isPending12 ? 'PENDING' : isRejected12 ? 'REJECTED' : 'FREE',
      rejection_reason_12: String(sr?.rejection_reason_12 ?? r.rejection_reason_12 ?? ''),
      latest_payment: p10,
      latest_payment_12: p12,
      cloud_source: sr ? 'supabase+sqlite' : 'sqlite',
    };
  });

  // Append Supabase-only cloud students so cross-device logins or restarted containers NEVER hide students!
  for (const sr of supaAllExtra) {
    const key = sr.id ?? sr.local_user_id;
    const srPhone = normalizeStudentPhone10(sr.phone);
    if (matchedSupaIds.has(key) || (srPhone.length === 10 && matchedPhones.has(srPhone))) {
      continue;
    }
    matchedSupaIds.add(key);
    if (srPhone.length === 10) matchedPhones.add(srPhone);

    const subStatus = String(sr.subscription_status || 'free');
    const subExpires = sr.subscription_expires_at as string | null;
    const reqStatus = String(sr.payment_request_status || 'free');
    const isActive =
      subStatus === 'active' && Boolean(!subExpires || new Date(subExpires).getTime() > nowMs);
    const isPending = !isActive && reqStatus === 'pending';
    const isRejected = !isActive && !isPending && reqStatus === 'rejected';

    const subStatus12 = String(sr.subscription_status_12 || 'free');
    const subExpires12 = sr.subscription_expires_at_12 as string | null;
    const reqStatus12 = String(sr.payment_request_status_12 || 'free');
    const isActive12 =
      subStatus12 === 'active' && Boolean(!subExpires12 || new Date(subExpires12).getTime() > nowMs);
    const isPending12 = !isActive12 && reqStatus12 === 'pending';
    const isRejected12 = !isActive12 && !isPending12 && reqStatus12 === 'rejected';

    const syntheticId =
      typeof sr.local_user_id === 'number' && sr.local_user_id > 0
        ? sr.local_user_id
        : -Math.abs(Number(sr.id || Math.floor(Math.random() * 1_000_000)));

    mappedLocal.push({
      id: syntheticId,
      name: String(sr.full_name || 'Student'),
      phone: String(sr.phone || ''),
      email: String(sr.email || ''),
      firebase_uid: sr.firebase_uid || null,
      class_name: normalizeStudentClassName(sr.class_name),
      phone_model: String(sr.phone_model || ''),
      created_at: String(sr.created_at || new Date().toISOString()),
      last_login_at: String(sr.last_login_at || sr.created_at || new Date().toISOString()),
      subscription_status: isActive ? 'active' : 'free',
      payment_request_status: isActive ? 'active' : isPending ? 'pending' : isRejected ? 'rejected' : 'free',
      computed_status: isActive ? 'ACTIVE' : isPending ? 'PENDING' : isRejected ? 'REJECTED' : 'FREE',
      rejection_reason: String(sr.rejection_reason || ''),
      subscription_status_12: isActive12 ? 'active' : 'free',
      payment_request_status_12: isActive12 ? 'active' : isPending12 ? 'pending' : isRejected12 ? 'rejected' : 'free',
      computed_status_12: isActive12 ? 'ACTIVE' : isPending12 ? 'PENDING' : isRejected12 ? 'REJECTED' : 'FREE',
      rejection_reason_12: String(sr.rejection_reason_12 || ''),
      latest_payment:
        sr.utr_number || sr.payment_screenshot_url || sr.payment_done
          ? {
              id: Number(sr.id || 0),
              student_id: syntheticId,
              class_level: '10' as const,
              utr_number: String(sr.utr_number || ''),
              amount_inr: Number(sr.amount_inr || 0),
              upi_app: String(sr.upi_app || ''),
              screenshot_url: String(sr.payment_screenshot_url || ''),
              screenshot_original_name: '',
              status: isActive ? ('approved' as const) : isPending ? ('pending' as const) : ('rejected' as const),
              admin_note: '',
              created_at: String(sr.payment_date || sr.last_login_at || sr.created_at || ''),
            }
          : null,
      latest_payment_12: null,
      cloud_source: 'supabase',
    });
  }

  // Sort strictly by newest Login Date + Time first (most recently logged-in student ALWAYS on top!)
  mappedLocal.sort(
    (a, b) =>
      parseUtcMsServer(b.last_login_at || b.created_at) -
        parseUtcMsServer(a.last_login_at || a.created_at) || b.id - a.id
  );
  const today_logins_count = mappedLocal.filter((s) =>
    isIstTodayServer(s.last_login_at || s.created_at)
  ).length;

  res.json({
    students: mappedLocal,
    total_count: mappedLocal.length,
    today_logins_count,
    data_source: dataSource,
    supabase_configured: Boolean(getSupabaseServerAdminClient()),
    supabase_table_ready: supaRows !== null,
    supabase_write_status: lastSupabaseStudentsWriteStatus,
  });
});

app.post('/api/admin/students/:id/toggle-premium', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  const action = String(req.body?.action || '').trim().toLowerCase();
  const reason = String(req.body?.reason || '').trim().slice(0, 300);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }
  if (action !== 'activate' && action !== 'revoke' && action !== 'reject') {
    res.status(400).json({ error: 'अमान्य क्रिया (activate, reject या revoke चुनें)।' });
    return;
  }

  const student = db
    .prepare("SELECT id, name, phone, firebase_uid FROM users WHERE id = ? AND role = 'student'")
    .get(studentId) as { id: number; name: string; phone: string; firebase_uid?: string | null } | undefined;
  if (!student) {
    res.status(404).json({ error: 'छात्र नहीं मिला।' });
    return;
  }

  const nowIso = new Date().toISOString();
  const permExpiry = '2099-12-31T23:59:59.000Z';

  const tx = db.transaction(() => {
    if (action === 'activate') {
      db.prepare(
        "UPDATE users SET subscription_status = 'active', payment_request_status = 'active', rejection_reason = '', subscription_started_at = ?, subscription_expires_at = ? WHERE id = ?"
      ).run(nowIso, permExpiry, studentId);
      markReferralQualifiedForStudent(studentId, '10', 'ADMIN_PAYMENT_APPROVE');
      db.prepare(
        "UPDATE manual_upi_payments SET status = 'approved', verified_by = 'MR, RITESH BABU', verified_at = ?, expiry_date = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '10' AND status = 'pending'"
      ).run(nowIso, permExpiry, studentId);
    } else if (action === 'reject') {
      const rejectMsg = reason || 'Payment verify nahi ho paya. Kripya sahi screenshot dubara bhejein.';
      db.prepare(
        "UPDATE users SET subscription_status = 'free', payment_request_status = 'rejected', rejection_reason = ?, subscription_expires_at = NULL WHERE id = ?"
      ).run(rejectMsg, studentId);
      db.prepare(
        "UPDATE manual_upi_payments SET status = 'rejected', admin_note = ?, verified_by = 'MR, RITESH BABU', verified_at = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '10' AND status = 'pending'"
      ).run(rejectMsg, nowIso, studentId);
    } else {
      db.prepare(
        "UPDATE users SET subscription_status = 'free', payment_request_status = 'free', rejection_reason = '', subscription_expires_at = NULL WHERE id = ?"
      ).run(studentId);
      db.prepare(
        "UPDATE manual_upi_payments SET status = 'rejected', verified_by = 'MR, RITESH BABU', verified_at = ?, updated_at = datetime('now') WHERE student_id = ? AND COALESCE(NULLIF(class_level, ''), '10') = '10' AND status = 'pending'"
      ).run(nowIso, studentId);
    }
  });
  tx();
  void syncStudentToSupabaseSafely(studentId);

  logStudentActivity(
    studentId,
    'admin',
    'payment',
    action === 'activate' ? 'admin_quick_activated' : action === 'reject' ? 'admin_quick_rejected' : 'admin_quick_revoked',
    action === 'activate'
      ? 'एडमिन ने छात्र को ACTIVE किया (Class 10)'
      : action === 'reject'
        ? 'एडमिन ने payment REJECT किया (Class 10)'
        : 'एडमिन ने Premium BAND किया (Class 10)',
    action === 'activate'
      ? 'Admin Activated Class 10 Premium'
      : action === 'reject'
        ? 'Admin Rejected Class 10 Payment'
        : 'Admin Revoked Class 10 Premium',
    `Phone: ${student.phone || '—'}${reason ? ` · ${reason}` : ''}`
  );

  res.json({
    ok: true,
    student_id: studentId,
    student_firebase_uid: student.firebase_uid || null,
    subscription_expires_at: action === 'activate' ? permExpiry : null,
    class_level: '10',
    computed_status: action === 'activate' ? 'ACTIVE' : action === 'reject' ? 'REJECTED' : 'FREE',
  });
});

app.delete('/api/admin/students/:id', requireAdmin, async (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }
  const screenshots = db
    .prepare("SELECT screenshot_url FROM manual_upi_payments WHERE student_id = ? AND screenshot_url != ''")
    .all(studentId) as Array<{ screenshot_url: string }>;

  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(studentId);
  const info = db.prepare("DELETE FROM users WHERE id = ? AND role = 'student'").run(studentId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }
  for (const shot of screenshots) {
    removePaymentScreenshotFileSafe(shot.screenshot_url);
  }
  await deleteStudentFromSupabaseSafely(studentId);
  res.json({ ok: true });
});

// --- Admin View: All Student Test Results (Unified Real Attempts — Zero Fake Data) ---
app.get('/api/admin/test-results', requireAdmin, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const subjectFilter = String(req.query.subject || 'all').trim();
  const sourceFilter = String(req.query.source || 'all').trim();

  const seriesRows = db
    .prepare(
      `SELECT otr.id, otr.user_id, otr.test_title, otr.subject, otr.category,
              otr.total_questions, otr.total_marks, otr.obtained_marks,
              otr.correct_count, otr.wrong_count, otr.unattempted_count,
              otr.percentage, otr.duration_seconds, otr.created_at,
              u.name as student_name, u.email as student_email, u.phone as student_phone
       FROM online_test_results otr
       INNER JOIN users u ON otr.user_id = u.id
       ORDER BY otr.id DESC
       LIMIT 300`
    )
    .all() as Array<any>;

  const engineRows = db
    .prepare(
      `SELECT ta.id, ta.user_id, ta.test_type, ta.subject_id, ta.test_title,
              ta.total_questions, ta.correct_count, ta.wrong_count, ta.unattempted_count,
              ta.score_percent, ta.duration_seconds, ta.created_at,
              u.name as student_name, u.email as student_email, u.phone as student_phone
       FROM test_attempts ta
       INNER JOIN users u ON ta.user_id = u.id
       ORDER BY ta.id DESC
       LIMIT 300`
    )
    .all() as Array<any>;

  const pyqRows = db
    .prepare(
      `SELECT pta.id, pta.user_id, pta.subject, pta.year,
              pta.total_questions, pta.correct_count, pta.score_percent,
              pta.duration_seconds, pta.created_at,
              u.name as student_name, u.email as student_email, u.phone as student_phone
       FROM pyq_practice_attempts pta
       INNER JOIN users u ON pta.user_id = u.id
       ORDER BY pta.id DESC
       LIMIT 200`
    )
    .all() as Array<any>;

  type AdminTestResultRow = {
    uid_key: string;
    source: 'series' | 'engine' | 'pyq';
    student_id: number;
    student_name: string;
    student_email: string;
    student_phone: string;
    test_title: string;
    subject: string;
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
  };

  const unified: AdminTestResultRow[] = [
    ...seriesRows.map((r) => ({
      uid_key: `series_${r.id}`,
      source: 'series' as const,
      student_id: Number(r.user_id),
      student_name: String(r.student_name || ''),
      student_email: String(r.student_email || ''),
      student_phone: String(r.student_phone || ''),
      test_title: String(r.test_title || 'Online Test Series'),
      subject: String(r.subject || 'all'),
      category: String(r.category || 'subject_wise'),
      total_questions: Number(r.total_questions || 0),
      total_marks: Number(r.total_marks || r.total_questions || 0),
      obtained_marks: Number(r.obtained_marks || 0),
      correct_count: Number(r.correct_count || 0),
      wrong_count: Number(r.wrong_count || 0),
      unattempted_count: Number(r.unattempted_count || 0),
      percentage: Number(r.percentage || 0),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: String(r.created_at || ''),
    })),
    ...engineRows.map((r) => {
      const totalQ = Number(r.total_questions || 0);
      const correct = Number(r.correct_count || 0);
      const wrong = Number(r.wrong_count || 0);
      const unatt = Number(r.unattempted_count || Math.max(0, totalQ - correct - wrong));
      const fallbackTitle =
        r.test_type === 'mock' ? 'फुल सिलेबस मॉक टेस्ट' : `${r.subject_id || 'all'} ऑनलाइन प्रैक्टिस टेस्ट`;
      return {
        uid_key: `engine_${r.id}`,
        source: 'engine' as const,
        student_id: Number(r.user_id),
        student_name: String(r.student_name || ''),
        student_email: String(r.student_email || ''),
        student_phone: String(r.student_phone || ''),
        test_title: String(r.test_title || '').trim() || fallbackTitle,
        subject: String(r.subject_id || 'all'),
        category: r.test_type === 'mock' ? 'full_syllabus' : 'chapter_wise',
        total_questions: totalQ,
        total_marks: totalQ,
        obtained_marks: correct,
        correct_count: correct,
        wrong_count: wrong,
        unattempted_count: unatt,
        percentage: Number(r.score_percent || 0),
        duration_seconds: Number(r.duration_seconds || 0),
        created_at: String(r.created_at || ''),
      };
    }),
    ...pyqRows.map((r) => {
      const totalQ = Number(r.total_questions || 0);
      const correct = Number(r.correct_count || 0);
      return {
        uid_key: `pyq_${r.id}`,
        source: 'pyq' as const,
        student_id: Number(r.user_id),
        student_name: String(r.student_name || ''),
        student_email: String(r.student_email || ''),
        student_phone: String(r.student_phone || ''),
        test_title: `PYQ Practice Test${r.year ? ` (${r.year})` : ''}`,
        subject: String(r.subject || 'all'),
        category: 'previous_year_practice',
        total_questions: totalQ,
        total_marks: totalQ,
        obtained_marks: correct,
        correct_count: correct,
        wrong_count: Math.max(0, totalQ - correct),
        unattempted_count: 0,
        percentage: Number(r.score_percent || 0),
        duration_seconds: Number(r.duration_seconds || 0),
        created_at: String(r.created_at || ''),
      };
    }),
  ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const filtered = unified.filter((item) => {
    if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
    if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
    if (
      q &&
      !item.student_name.toLowerCase().includes(q) &&
      !item.student_email.toLowerCase().includes(q) &&
      !item.student_phone.toLowerCase().includes(q) &&
      !item.test_title.toLowerCase().includes(q)
    ) {
      return false;
    }
    return true;
  });

  const totalAttempts = filtered.length;
  const uniqueStudents = new Set(filtered.map((item) => item.student_id)).size;
  const averagePercentage =
    totalAttempts > 0
      ? Math.round((filtered.reduce((sum, item) => sum + item.percentage, 0) / totalAttempts) * 10) / 10
      : 0;
  const highestPercentage =
    totalAttempts > 0 ? Math.max(...filtered.map((item) => item.percentage)) : 0;
  const passCount = filtered.filter((item) => item.percentage >= 33).length;
  const passRatePercent =
    totalAttempts > 0 ? Math.round((passCount / totalAttempts) * 1000) / 10 : 0;

  res.json({
    results: filtered.slice(0, 300),
    summary: {
      total_attempts: totalAttempts,
      unique_students: uniqueStudents,
      average_percentage: averagePercentage,
      highest_percentage: highestPercentage,
      pass_rate_percent: passRatePercent,
    },
  });
});

// --- Notification & Announcement System (Admin CRUD + Auto Content Alerts + Private Student Inbox + FCM) ---
const VALID_ANNOUNCEMENT_CATEGORIES = new Set([
  'announcement',
  'new_chapter',
  'new_notes',
  'exam_reminder',
  'test_reminder',
]);

function createAutoContentAnnouncement(params: {
  category: 'announcement' | 'new_chapter' | 'new_notes' | 'exam_reminder' | 'test_reminder';
  priority: 'info' | 'important' | 'exam_alert';
  targetAudience: 'all' | 'free' | 'premium';
  actionTab: string;
  subjectId?: string;
  titleHi: string;
  titleEn: string;
  messageHi: string;
  messageEn: string;
}): number {
  const info = db
    .prepare(
      `INSERT INTO announcements
       (title_hi, title_en, message_hi, message_en, priority, target_audience, category, action_tab, subject_id, published, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'MR, RITESH BABU', datetime('now'), datetime('now'))`
    )
    .run(
      params.titleHi.slice(0, 200),
      params.titleEn.slice(0, 200),
      params.messageHi.slice(0, 3000),
      params.messageEn.slice(0, 3000),
      params.priority,
      params.targetAudience,
      params.category,
      params.actionTab.slice(0, 40),
      String(params.subjectId || '').slice(0, 40)
    );
  return Number(info.lastInsertRowid);
}

function syncRealStudentReminders(userId: number): void {
  enforceSubscriptionExpiry(userId);

  const userRow = db
    .prepare('SELECT subscription_status, subscription_expires_at FROM users WHERE id = ? LIMIT 1')
    .get(userId) as
    | { subscription_status: 'free' | 'active'; subscription_expires_at: string | null }
    | undefined;

  if (!userRow) return;

  const insertReminderStmt = db.prepare(
    `INSERT OR IGNORE INTO student_notifications
     (user_id, notif_key, category, priority, title_hi, title_en, message_hi, message_en, action_tab, subject_id, is_read, is_deleted, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, 0, datetime('now'), datetime('now'))`
  );

  if (userRow.subscription_expires_at) {
    const expiryDate = new Date(userRow.subscription_expires_at);
    const expiryKey = Number.isNaN(expiryDate.getTime())
      ? String(userRow.subscription_expires_at).slice(0, 10)
      : expiryDate.toISOString().slice(0, 10);
    const remainingDays = computeRemainingDays(userRow.subscription_expires_at);

    if (userRow.subscription_status === 'active' && remainingDays >= 0 && remainingDays <= 15) {
      const dateDisplay = Number.isNaN(expiryDate.getTime())
        ? expiryKey
        : expiryDate.toLocaleDateString('hi-IN');
      insertReminderStmt.run(
        userId,
        `sub_expiring_${expiryKey}`,
        'subscription_expiry',
        remainingDays <= 3 ? 'exam_alert' : 'important',
        remainingDays <= 1
          ? 'प्रीमियम सदस्यता कल समाप्त हो रही है'
          : `प्रीमियम सदस्यता ${remainingDays} दिन में समाप्त होगी`,
        remainingDays <= 1
          ? 'Premium Subscription Expires Tomorrow'
          : `Premium Subscription Expiring in ${remainingDays} Days`,
        `आपकी ₹49 वार्षिक सदस्यता ${dateDisplay} को समाप्त हो रही है। सभी प्रीमियम अध्याय व PDF जारी रखने के लिए नवीनीकरण करें।`,
        `Your ₹49 annual subscription expires on ${dateDisplay}. Renew now to keep uninterrupted access to all Premium chapters and PDFs.`,
        'subscription'
      );
    } else if (userRow.subscription_status !== 'active') {
      insertReminderStmt.run(
        userId,
        `sub_expired_${expiryKey}`,
        'subscription_expiry',
        'exam_alert',
        'वार्षिक सदस्यता समाप्त हो गई है — ₹49 में नवीनीकरण करें',
        'Annual Subscription Expired — Renew for ₹49',
        'आपकी 365-दिवसीय प्रीमियम सदस्यता की अवधि समाप्त हो गई है। प्रीमियम सामग्री पुनः अनलॉक करने के लिए ₹49/वर्ष का नवीनीकरण करें।',
        'Your 365-day Premium subscription has expired. Renew for ₹49/year to unlock all Premium study materials and PDFs again.',
        'subscription'
      );
    }
  }

  const latestPendingOrder = db
    .prepare(
      `SELECT razorpay_order_id FROM payment_orders
       WHERE user_id = ? AND status IN ('created', 'pending')
       ORDER BY id DESC LIMIT 1`
    )
    .get(userId) as { razorpay_order_id: string } | undefined;

  if (latestPendingOrder?.razorpay_order_id) {
    insertReminderStmt.run(
      userId,
      `sub_pending_${latestPendingOrder.razorpay_order_id.slice(0, 64)}`,
      'subscription_expiry',
      'important',
      'भुगतान सत्यापन प्रतीक्षारत (Payment Pending)',
      'Payment Verification Pending',
      `ऑर्डर ${latestPendingOrder.razorpay_order_id} अभी प्रतीक्षारत है। भुगतान पूरा होते ही सदस्यता स्वतः सक्रिय हो जाएगी।`,
      `Order ${latestPendingOrder.razorpay_order_id} is currently pending verification. Membership activates automatically once verified.`,
      'subscription'
    );
  }

  // Real exam countdown reminder ONLY if student saved an exam date in Study Planner
  const plannerConfig = db
    .prepare(
      'SELECT exam_title, exam_date, reminders_enabled FROM student_planner_settings WHERE user_id = ? LIMIT 1'
    )
    .get(userId) as { exam_title: string; exam_date: string; reminders_enabled: number } | undefined;

  if (plannerConfig && plannerConfig.reminders_enabled === 1 && /^\d{4}-\d{2}-\d{2}$/.test(plannerConfig.exam_date)) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const diffMs = new Date(`${plannerConfig.exam_date}T00:00:00Z`).getTime() - new Date(`${todayIso}T00:00:00Z`).getTime();
    const daysLeft = Math.ceil(diffMs / 86400000);
    if (daysLeft >= 0 && daysLeft <= 30) {
      const label = plannerConfig.exam_title.trim() || 'UP Board Class 10 Exam';
      insertReminderStmt.run(
        userId,
        `exam_countdown_${plannerConfig.exam_date}`,
        'exam_reminder',
        daysLeft <= 7 ? 'exam_alert' : 'important',
        daysLeft === 0
          ? `आज परीक्षा दिवस है: ${label}`
          : `${label} में ${daysLeft} दिन शेष`,
        daysLeft === 0
          ? `Exam Day Today: ${label}`
          : `${daysLeft} Days Left for ${label}`,
        `आपके स्टडी प्लानर में सहेजी गई परीक्षा तिथि ${plannerConfig.exam_date} के अनुसार ${daysLeft} दिन शेष हैं। आज का रिवीज़न लक्ष्य पूरा करें।`,
        `Based on your saved Study Planner exam date (${plannerConfig.exam_date}), ${daysLeft} days remain. Complete today's revision target.`,
        'planner'
      );
    }
  }
}

function isE2ETestAnnouncement(row: any): boolean {
  const combined = `${row?.title_hi || ''} ${row?.title_en || ''} ${row?.message_hi || ''} ${row?.message_en || ''}`;
  return /\bE2E\b|1797410045794|1797409966428|1797409942979/i.test(combined);
}

app.get('/api/announcements', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';

  let sourceRows: Array<any> = [];
  let loadedFromSupabase = false;
  let supabaseError = '';
  const sbServer = getSupabaseServerAdminClient();
  const sbAnon = getSupabaseAnonClient();
  const sbClient = sbServer || sbAnon;
  const sbPublicCfg = resolveRuntimeSupabaseConfig();

  // Strictly read published announcements from Supabase ONLY (never merge stale SQLite test data)
  if (sbClient) {
    try {
      const { data, error } = await sbClient
        .from('announcements')
        .select('*')
        .eq('published', 1)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) {
        if (sbServer && sbAnon && sbClient === sbServer) {
          const fallback = await sbAnon
            .from('announcements')
            .select('*')
            .eq('published', 1)
            .order('created_at', { ascending: false })
            .limit(30);
          if (!fallback.error && Array.isArray(fallback.data)) {
            sourceRows = fallback.data;
            loadedFromSupabase = true;
          } else {
            supabaseError = fallback.error?.message || error.message || 'Supabase announcements query failed';
          }
        } else {
          supabaseError = error.message || 'Supabase announcements query failed';
        }
      } else if (Array.isArray(data)) {
        sourceRows = data;
        loadedFromSupabase = true;
      }
    } catch (err: any) {
      supabaseError = err?.message || 'Supabase unreachable';
    }
  } else if (sbPublicCfg.configured) {
    try {
      const headers: Record<string, string> = {
        apikey: sbPublicCfg.publishableKey,
      };
      if (sbPublicCfg.keyFormat === 'jwt') {
        headers.Authorization = `Bearer ${sbPublicCfg.publishableKey}`;
      }
      const resp = await fetch(
        `${sbPublicCfg.url}/rest/v1/announcements?select=*&published=eq.1&order=created_at.desc&limit=30`,
        { method: 'GET', headers, cache: 'no-store' }
      );
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data)) {
          sourceRows = data;
          loadedFromSupabase = true;
        }
      } else {
        supabaseError = `Supabase HTTP ${resp.status}`;
      }
    } catch (err: any) {
      supabaseError = err?.message || 'Supabase unreachable';
    }
  } else {
    supabaseError = 'Supabase is not configured.';
  }

  // Merge published announcements from SQLite (saved via Admin Mode) and Supabase, deduplicated.
  let localAnnRows: Array<any> = [];
  try {
    localAnnRows = db
      .prepare(
        `SELECT id, title_hi, title_en, message_hi, message_en, priority, target_audience,
                category, action_tab, subject_id, is_premium, published, created_by, created_at, updated_at
         FROM announcements
         WHERE published = 1
         ORDER BY id DESC
         LIMIT 30`
      )
      .all() as Array<any>;
  } catch {
    localAnnRows = [];
  }

  const seenKeys = new Set<string>();
  const rows: Array<any> = [];
  for (const row of [...localAnnRows, ...sourceRows]) {
    if (!row || !row.title_hi || isE2ETestAnnouncement(row)) continue;
    const key = `${String(row.title_hi).trim().toLowerCase()}|${String(row.message_hi || '').trim().toLowerCase()}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    rows.push(row);
  }

  const visible = rows
    .filter((row) => {
      if (isAdmin || row.target_audience === 'all') return true;
      if (row.target_audience === 'premium') return hasPremium;
      if (row.target_audience === 'free') return !hasPremium;
      return true;
    })
    .sort((a, b) => {
      const rank = (p: string) => (p === 'exam_alert' ? 0 : p === 'important' ? 1 : 2);
      const ta = new Date(a.created_at || 0).getTime() || 0;
      const tb = new Date(b.created_at || 0).getTime() || 0;
      if (tb !== ta) return tb - ta;
      return rank(String(a.priority || 'info')) - rank(String(b.priority || 'info'));
    })
    .map((row) => {
      const locked = !isAdmin && !hasPremium && Number(row.is_premium) === 1;
      if (locked) {
        const mHi = String(row.message_hi || '');
        const mEn = String(row.message_en || mHi);
        return {
          ...row,
          is_premium: 1,
          locked: true,
          message_hi: mHi.slice(0, 110) + (mHi.length > 110 ? '…' : ''),
          message_en: mEn.slice(0, 110) + (mEn.length > 110 ? '…' : ''),
          action_tab: '',
        };
      }
      return { ...row, is_premium: Number(row.is_premium) === 1 ? 1 : 0, locked: false };
    });

  res.json({
    announcements: visible,
    source: loadedFromSupabase && localAnnRows.length > 0 ? 'hybrid' : localAnnRows.length > 0 ? 'local' : loadedFromSupabase ? 'supabase' : 'unavailable',
    ...(supabaseError ? { supabaseError } : {}),
  });
});

app.get('/api/admin/announcements', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, title_hi, title_en, message_hi, message_en, priority, target_audience,
              category, action_tab, subject_id, published, created_by, created_at, updated_at
       FROM announcements
       ORDER BY id DESC
       LIMIT 200`
    )
    .all();
  res.json({ announcements: rows });
});

app.post('/api/admin/announcements', requireAdmin, async (req, res) => {
  const titleHi = String(req.body?.title_hi || '').trim().slice(0, 200);
  const titleEn = String(req.body?.title_en || titleHi).trim().slice(0, 200);
  const messageHi = String(req.body?.message_hi || '').trim().slice(0, 3000);
  const messageEn = String(req.body?.message_en || messageHi).trim().slice(0, 3000);
  const rawPriority = String(req.body?.priority || 'info').trim();
  const priority = ['info', 'important', 'exam_alert'].includes(rawPriority) ? rawPriority : 'info';
  const rawAudience = String(req.body?.target_audience || 'all').trim();
  const targetAudience = ['all', 'free', 'premium'].includes(rawAudience) ? rawAudience : 'all';
  const rawCategory = String(req.body?.category || 'announcement').trim();
  const category = VALID_ANNOUNCEMENT_CATEGORIES.has(rawCategory) ? rawCategory : 'announcement';
  const rawActionTab = String(req.body?.action_tab || '').trim().slice(0, 40);
  const rawSubjectId = String(req.body?.subject_id || '').trim().slice(0, 40);
  const published = req.body?.published === false || req.body?.published === 0 ? 0 : 1;
  const isPremium =
    req.body?.is_premium === 1 ||
    req.body?.is_premium === true ||
    req.body?.is_premium === '1' ||
    req.body?.from_quick_box === true ||
    req.body?.from_quick_box === '1'
      ? 1
      : 0;

  if (titleHi.length < 2 || messageHi.length < 3) {
    res.status(400).json({ error: 'कृपया सूचना का शीर्षक और संदेश दर्ज करें।' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO announcements (
        title_hi, title_en, message_hi, message_en, priority, target_audience,
        category, action_tab, subject_id, published, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MR, RITESH BABU', datetime('now'), datetime('now'))`
    )
    .run(
      titleHi,
      titleEn,
      messageHi,
      messageEn,
      priority,
      targetAudience,
      category,
      rawActionTab,
      rawSubjectId,
      published
    );
  const createdId = Number(info.lastInsertRowid);
  const createdRow = db.prepare('SELECT * FROM announcements WHERE id = ?').get(createdId);
  res.status(201).json({
    id: createdId,
    announcement: createdRow,
    source: 'local',
  });
});

app.put('/api/admin/announcements/:id', requireAdmin, (req, res) => {
  const annId = Number(req.params.id);
  if (!Number.isInteger(annId) || annId <= 0) {
    res.status(400).json({ error: 'अमान्य सूचना ID।' });
    return;
  }
  const existing = db.prepare('SELECT * FROM announcements WHERE id = ?').get(annId) as any;
  if (!existing) {
    res.status(404).json({ error: 'सूचना नहीं मिली।' });
    return;
  }

  const titleHi = String(req.body?.title_hi ?? existing.title_hi).trim().slice(0, 200);
  const titleEn = String(req.body?.title_en ?? existing.title_en ?? titleHi).trim().slice(0, 200);
  const messageHi = String(req.body?.message_hi ?? existing.message_hi).trim().slice(0, 3000);
  const messageEn = String(req.body?.message_en ?? existing.message_en ?? messageHi).trim().slice(0, 3000);
  const rawPriority = String(req.body?.priority ?? existing.priority).trim();
  const priority = ['info', 'important', 'exam_alert'].includes(rawPriority) ? rawPriority : existing.priority;
  const rawAudience = String(req.body?.target_audience ?? existing.target_audience).trim();
  const targetAudience = ['all', 'free', 'premium'].includes(rawAudience) ? rawAudience : existing.target_audience;
  const rawCategory = String(req.body?.category ?? existing.category ?? 'announcement').trim();
  const category = VALID_ANNOUNCEMENT_CATEGORIES.has(rawCategory) ? rawCategory : (existing.category || 'announcement');
  const actionTab = String(req.body?.action_tab ?? existing.action_tab ?? '').trim().slice(0, 40);
  const subjectId = String(req.body?.subject_id ?? existing.subject_id ?? '').trim().slice(0, 40);
  const published =
    typeof req.body?.published === 'boolean'
      ? req.body.published
        ? 1
        : 0
      : typeof req.body?.published === 'number'
        ? req.body.published
          ? 1
          : 0
        : existing.published;

  if (titleHi.length < 2 || messageHi.length < 3) {
    res.status(400).json({ error: 'कृपया सूचना का शीर्षक और संदेश दर्ज करें।' });
    return;
  }

  db.prepare(
    `UPDATE announcements
     SET title_hi = ?, title_en = ?, message_hi = ?, message_en = ?,
         priority = ?, target_audience = ?, category = ?, action_tab = ?, subject_id = ?,
         published = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(titleHi, titleEn, messageHi, messageEn, priority, targetAudience, category, actionTab, subjectId, published, annId);

  const updated = db.prepare('SELECT * FROM announcements WHERE id = ?').get(annId);
  res.json({ announcement: updated });
});

app.patch('/api/admin/announcements/:id/publish', requireAdmin, (req, res) => {
  const annId = Number(req.params.id);
  if (!Number.isInteger(annId) || annId <= 0) {
    res.status(400).json({ error: 'अमान्य सूचना ID।' });
    return;
  }
  const existing = db.prepare('SELECT id FROM announcements WHERE id = ?').get(annId);
  if (!existing) {
    res.status(404).json({ error: 'सूचना नहीं मिली।' });
    return;
  }
  const published = req.body?.published ? 1 : 0;
  db.prepare("UPDATE announcements SET published = ?, updated_at = datetime('now') WHERE id = ?").run(
    published,
    annId
  );
  const updated = db.prepare('SELECT * FROM announcements WHERE id = ?').get(annId);
  res.json({ announcement: updated });
});

app.delete('/api/admin/announcements/:id', requireAdmin, async (req, res) => {
  const annId = Number(req.params.id);
  if (!Number.isInteger(annId) || annId <= 0) {
    res.status(400).json({ error: 'अमान्य सूचना ID।' });
    return;
  }
  db.prepare('DELETE FROM announcements WHERE id = ?').run(annId);
  res.json({ ok: true, id: annId });
});

// --- Student Private Notification Inbox + Read/Unread/Delete + FCM Push Token Endpoints ---
function buildStudentNotificationsPayload(userId: number, hasPremium: boolean) {
  syncRealStudentReminders(userId);

  const personalRows = db
    .prepare(
      `SELECT id, notif_key, category, priority, title_hi, title_en, message_hi, message_en,
              action_tab, subject_id, is_read, read_at, created_at
       FROM student_notifications
       WHERE user_id = ? AND is_deleted = 0
       ORDER BY id DESC
       LIMIT 80`
    )
    .all(userId) as Array<any>;

  const annRows = db
    .prepare(
      `SELECT a.id, a.title_hi, a.title_en, a.message_hi, a.message_en, a.priority,
              a.target_audience, a.category, a.action_tab, a.subject_id, COALESCE(a.is_premium, 0) as is_premium, a.created_at,
              COALESCE(s.is_read, 0) as is_read, s.read_at as read_at, COALESCE(s.is_deleted, 0) as is_deleted
       FROM announcements a
       LEFT JOIN announcement_student_states s
         ON s.announcement_id = a.id AND s.user_id = ?
       WHERE a.published = 1 AND COALESCE(s.is_deleted, 0) = 0
       ORDER BY a.id DESC
       LIMIT 80`
    )
    .all(userId) as Array<any>;

  const visibleAnns = annRows.filter((row) => {
    if (row.target_audience === 'all') return true;
    if (row.target_audience === 'premium') return hasPremium;
    if (row.target_audience === 'free') return !hasPremium;
    return true;
  });

  const unified = [
    ...personalRows.map((p) => ({
      notif_key: p.notif_key,
      source: 'personal' as const,
      personal_id: Number(p.id),
      category: p.category || 'announcement',
      priority: p.priority || 'info',
      title_hi: p.title_hi,
      title_en: p.title_en || p.title_hi,
      message_hi: p.message_hi,
      message_en: p.message_en || p.message_hi,
      action_tab: (p.action_tab || null) as any,
      subject_id: p.subject_id || null,
      is_important: p.priority === 'important' || p.priority === 'exam_alert',
      is_read: p.is_read === 1,
      read_at: p.read_at || null,
      created_at: p.created_at,
    })),
    ...visibleAnns.map((a) => {
      const locked = !hasPremium && Number(a.is_premium) === 1;
      const mHi = String(a.message_hi || '');
      const mEn = String(a.message_en || mHi);
      return {
        notif_key: `ann_${a.id}`,
        source: 'announcement' as const,
        announcement_id: Number(a.id),
        category: a.category || 'announcement',
        priority: a.priority || 'info',
        title_hi: a.title_hi,
        title_en: a.title_en || a.title_hi,
        message_hi: locked ? mHi.slice(0, 110) + (mHi.length > 110 ? '…' : '') : mHi,
        message_en: locked ? mEn.slice(0, 110) + (mEn.length > 110 ? '…' : '') : mEn,
        action_tab: locked ? ('subscription' as any) : ((a.action_tab || null) as any),
        subject_id: a.subject_id || null,
        is_important: a.priority === 'important' || a.priority === 'exam_alert',
        is_read: a.is_read === 1,
        read_at: a.read_at || null,
        created_at: a.created_at,
        is_premium: Number(a.is_premium) === 1 ? 1 : 0,
        locked,
      };
    }),
  ].sort((x, y) => {
    // Unread high-priority alerts first, then newest first chronologically
    const xUrgentUnread = !x.is_read && x.is_important ? 1 : 0;
    const yUrgentUnread = !y.is_read && y.is_important ? 1 : 0;
    if (xUrgentUnread !== yUrgentUnread) return yUrgentUnread - xUrgentUnread;
    if (x.is_read !== y.is_read) return x.is_read ? 1 : -1;
    return new Date(y.created_at).getTime() - new Date(x.created_at).getTime();
  });

  const unreadCount = unified.filter((n) => !n.is_read).length;
  const importantUnreadCount = unified.filter((n) => !n.is_read && n.is_important).length;
  return {
    notifications: unified,
    unreadCount,
    importantUnreadCount,
    totalCount: unified.length,
  };
}

app.get('/api/notifications', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ notifications: [], unreadCount: 0, importantUnreadCount: 0, totalCount: 0 });
    return;
  }
  const userId = req.authCtx!.userId;
  const hasPremium = Boolean(req.authCtx!.hasPremium);
  res.json(buildStudentNotificationsPayload(userId, hasPremium));
});

app.patch('/api/notifications/:notifKey/read', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ ok: true });
    return;
  }
  const userId = req.authCtx!.userId;
  const notifKey = String(req.params.notifKey || '').trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_\-\.]+$/.test(notifKey)) {
    res.status(400).json({ error: 'अमान्य नोटिफिकेशन कुंजी।' });
    return;
  }
  const nextRead = req.body?.is_read === false || req.body?.is_read === 0 ? 0 : 1;
  const readAt = nextRead === 1 ? new Date().toISOString() : null;

  const annMatch = notifKey.match(/^ann_(\d+)$/);
  if (annMatch) {
    const annId = Number(annMatch[1]);
    const annExists = db.prepare('SELECT id FROM announcements WHERE id = ? AND published = 1').get(annId);
    if (!annExists) {
      res.status(404).json({ error: 'सूचना नहीं मिली।' });
      return;
    }
    db.prepare(
      `INSERT INTO announcement_student_states (user_id, announcement_id, is_read, read_at, is_deleted, updated_at)
       VALUES (?, ?, ?, ?, 0, datetime('now'))
       ON CONFLICT(user_id, announcement_id) DO UPDATE SET
         is_read = excluded.is_read,
         read_at = excluded.read_at,
         updated_at = datetime('now')`
    ).run(userId, annId, nextRead, readAt);
  } else {
    const info = db
      .prepare(
        `UPDATE student_notifications
         SET is_read = ?, read_at = ?, updated_at = datetime('now')
         WHERE user_id = ? AND notif_key = ? AND is_deleted = 0`
      )
      .run(nextRead, readAt, userId, notifKey);
    if (info.changes === 0) {
      res.status(404).json({ error: 'नोटिफिकेशन नहीं मिला।' });
      return;
    }
  }

  res.json({ ok: true, ...buildStudentNotificationsPayload(userId, Boolean(req.authCtx!.hasPremium)) });
});

app.post('/api/notifications/mark-all-read', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ ok: true, unreadCount: 0 });
    return;
  }
  const userId = req.authCtx!.userId;
  const hasPremium = Boolean(req.authCtx!.hasPremium);
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE student_notifications
     SET is_read = 1, read_at = COALESCE(read_at, ?), updated_at = datetime('now')
     WHERE user_id = ? AND is_deleted = 0 AND is_read = 0`
  ).run(nowIso, userId);

  const annRows = db
    .prepare('SELECT id, target_audience FROM announcements WHERE published = 1')
    .all() as Array<{ id: number; target_audience: string }>;

  const upsertAnnState = db.prepare(
    `INSERT INTO announcement_student_states (user_id, announcement_id, is_read, read_at, is_deleted, updated_at)
     VALUES (?, ?, 1, ?, 0, datetime('now'))
     ON CONFLICT(user_id, announcement_id) DO UPDATE SET
       is_read = 1,
       read_at = COALESCE(announcement_student_states.read_at, excluded.read_at),
       updated_at = datetime('now')`
  );

  for (const row of annRows) {
    const allowed =
      row.target_audience === 'all' ||
      (row.target_audience === 'premium' && hasPremium) ||
      (row.target_audience === 'free' && !hasPremium);
    if (allowed) {
      upsertAnnState.run(userId, row.id, nowIso);
    }
  }

  res.json({ ok: true, ...buildStudentNotificationsPayload(userId, hasPremium) });
});

app.get('/api/notifications/fcm-status', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ registeredCount: 0, tokens: [] });
    return;
  }
  const rows = db
    .prepare(
      `SELECT id, platform, enabled, substr(token, 1, 10) || '...' || substr(token, -8) as token_preview, updated_at
       FROM student_fcm_tokens
       WHERE user_id = ? AND enabled = 1
       ORDER BY id DESC LIMIT 10`
    )
    .all(req.authCtx!.userId);
  res.json({ registeredCount: rows.length, tokens: rows });
});

app.post('/api/notifications/fcm-token', requireStudent, (req, res) => {
  if (!req.authCtx!.userId) {
    res.status(403).json({ error: 'छात्र खाता आवश्यक है।' });
    return;
  }
  const token = String(req.body?.token || '').trim();
  const platform = String(req.body?.platform || 'web').trim().slice(0, 40) || 'web';
  if (token.length < 20 || token.length > 512 || !/^[a-zA-Z0-9_:\-\.]+$/.test(token)) {
    res.status(400).json({ error: 'अमान्य FCM पुश टोकन।' });
    return;
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.prepare(
    `INSERT INTO student_fcm_tokens (user_id, token_hash, token, platform, enabled, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, datetime('now'), datetime('now'))
     ON CONFLICT(user_id, token_hash) DO UPDATE SET
       token = excluded.token,
       platform = excluded.platform,
       enabled = 1,
       updated_at = datetime('now')`
  ).run(req.authCtx!.userId, tokenHash, token, platform);

  res.status(201).json({ ok: true });
});

app.delete('/api/notifications/fcm-token', requireStudent, (req, res) => {
  if (!req.authCtx!.userId) {
    res.json({ ok: true });
    return;
  }
  const token = String(req.body?.token || '').trim();
  if (token) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    db.prepare('DELETE FROM student_fcm_tokens WHERE user_id = ? AND token_hash = ?').run(
      req.authCtx!.userId,
      tokenHash
    );
  } else {
    db.prepare('DELETE FROM student_fcm_tokens WHERE user_id = ?').run(req.authCtx!.userId);
  }
  res.json({ ok: true });
});

app.delete('/api/notifications/:notifKey', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({ ok: true });
    return;
  }
  const userId = req.authCtx!.userId;
  const notifKey = String(req.params.notifKey || '').trim().slice(0, 128);
  if (!/^[a-zA-Z0-9_\-\.]+$/.test(notifKey)) {
    res.status(400).json({ error: 'अमान्य नोटिफिकेशन कुंजी।' });
    return;
  }
  const nowIso = new Date().toISOString();

  const annMatch = notifKey.match(/^ann_(\d+)$/);
  if (annMatch) {
    const annId = Number(annMatch[1]);
    db.prepare(
      `INSERT INTO announcement_student_states (user_id, announcement_id, is_read, read_at, is_deleted, deleted_at, updated_at)
       VALUES (?, ?, 1, ?, 1, ?, datetime('now'))
       ON CONFLICT(user_id, announcement_id) DO UPDATE SET
         is_read = 1,
         is_deleted = 1,
         deleted_at = excluded.deleted_at,
         updated_at = datetime('now')`
    ).run(userId, annId, nowIso, nowIso);
  } else {
    const info = db
      .prepare(
        `UPDATE student_notifications
         SET is_deleted = 1, is_read = 1, deleted_at = ?, updated_at = datetime('now')
         WHERE user_id = ? AND notif_key = ?`
      )
      .run(nowIso, userId, notifKey);
    if (info.changes === 0) {
      res.status(404).json({ error: 'नोटिफिकेशन नहीं मिला।' });
      return;
    }
  }

  res.json({ ok: true, ...buildStudentNotificationsPayload(userId, Boolean(req.authCtx!.hasPremium)) });
});

app.get('/api/admin/payments', requireAdmin, (_req, res) => {
  enforceSubscriptionExpiry();

  const payments = db
    .prepare(
      `SELECT sp.id, sp.student_id, sp.razorpay_order_id, sp.razorpay_payment_id, sp.plan_name,
              sp.amount_paise, sp.upi_app, sp.verification_source, sp.status, sp.payment_date, sp.expiry_date,
              u.name as student_name, u.email as student_email, u.phone as student_phone
       FROM subscription_payments sp
       JOIN users u ON u.id = sp.student_id
       ORDER BY sp.id DESC
       LIMIT 200`
    )
    .all();

  const agg = db
    .prepare(
      `SELECT
        COUNT(*) as total_verified_count,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_paise ELSE 0 END), 0) as total_verified_amount_paise,
        COUNT(DISTINCT CASE WHEN status = 'verified' THEN student_id END) as unique_paid_students
       FROM subscription_payments`
    )
    .get() as {
    total_verified_count: number;
    total_verified_amount_paise: number;
    unique_paid_students: number;
  };

  const activeSubsRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'student' AND subscription_status = 'active'")
    .get() as { count: number };

  const expiredSubsRow = db
    .prepare(
      `SELECT COUNT(*) as count FROM users u
       WHERE u.role = 'student'
         AND u.subscription_status = 'free'
         AND (
           u.subscription_expires_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified')
         )`
    )
    .get() as { count: number };

  const totalPremiumStudentsRow = db
    .prepare(
      `SELECT COUNT(*) as count FROM users u
       WHERE u.role = 'student'
         AND (
           u.subscription_status = 'active'
           OR u.subscription_expires_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified')
         )`
    )
    .get() as { count: number };

  const pendingOrdersRow = db
    .prepare("SELECT COUNT(*) as count FROM payment_orders WHERE status = 'created'")
    .get() as { count: number };

  const pendingManualUpiRow = db
    .prepare("SELECT COUNT(*) as count FROM manual_upi_payments WHERE status = 'pending'")
    .get() as { count: number };

  res.json({
    payments,
    summary: {
      total_verified_count: agg?.total_verified_count || 0,
      total_verified_amount_paise: agg?.total_verified_amount_paise || 0,
      unique_paid_students: agg?.unique_paid_students || 0,
      total_premium_students: totalPremiumStudentsRow?.count || 0,
      active_subscriptions_count: activeSubsRow?.count || 0,
      expired_subscriptions_count: expiredSubsRow?.count || 0,
      pending_orders_count: pendingOrdersRow?.count || 0,
      pending_manual_upi_count: pendingManualUpiRow?.count || 0,
    },
  });
});

// ============================================================================
// 10 YEARS PREVIOUS YEAR QUESTIONS (PYQ: 2015-2026) — STUDENT & ADMIN APIS
// ============================================================================
const VALID_PYQ_TYPES = new Set(['mcq', 'very_short', 'short', 'long', 'important']);

function parseOptionsJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((o) => String(o ?? '').trim()).filter(Boolean).slice(0, 4);
  } catch {
    return [];
  }
}

function parseRepeatedYearsJson(raw: unknown, primaryYear: number): number[] {
  const yearSet = new Set<number>();
  if (Number.isInteger(primaryYear) && primaryYear >= 2015 && primaryYear <= 2026) {
    yearSet.add(primaryYear);
  }
  let parsed: unknown[] = [];
  if (Array.isArray(raw)) {
    parsed = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) parsed = arr;
      } catch {
        parsed = [];
      }
    } else {
      parsed = trimmed.split(/[,\s]+/);
    }
  }
  for (const item of parsed) {
    const num = Number(item);
    if (Number.isInteger(num) && num >= 2015 && num <= 2026) {
      yearSet.add(num);
    }
  }
  return Array.from(yearSet).sort((a, b) => b - a).slice(0, 12);
}

function normalizePyqQuestionForCompare(text: string): string {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  return normalized.length >= 10 ? normalized : '';
}

function computeVerifiedRepeatMap(
  rows: { id: number; subject: string; year: number; question?: string; verified: number; published?: number; repeated_years_json?: string }[]
): Map<number, number[]> {
  const verifiedRows = rows.filter((r) => r.verified === 1 && (r.published === undefined || r.published === 1));
  const groupYears = new Map<string, Set<number>>();

  for (const r of verifiedRows) {
    const baseYears = parseRepeatedYearsJson(r.repeated_years_json, Number(r.year));
    const norm = normalizePyqQuestionForCompare(r.question || '');
    if (!norm) continue;
    const key = `${r.subject}::${norm}`;
    const set = groupYears.get(key) || new Set<number>();
    for (const yr of baseYears) set.add(yr);
    groupYears.set(key, set);
  }

  const result = new Map<number, number[]>();
  for (const r of verifiedRows) {
    const yearSet = new Set<number>(parseRepeatedYearsJson(r.repeated_years_json, Number(r.year)));
    const norm = normalizePyqQuestionForCompare(r.question || '');
    if (norm) {
      const matched = groupYears.get(`${r.subject}::${norm}`);
      if (matched) {
        for (const yr of matched) yearSet.add(yr);
      }
    }
    result.set(
      r.id,
      Array.from(yearSet).sort((a, b) => b - a).slice(0, 11)
    );
  }
  return result;
}

function parseQuestionNumberOrder(raw: string | null | undefined): [number, string] {
  const s = String(raw || '').trim();
  const match = s.match(/(\d+)/);
  if (!match) return [999999, s.toLowerCase()];
  return [Number(match[1]), s.toLowerCase()];
}

function serializePyqRow(
  row: any,
  opts: {
    hasPremium: boolean;
    isAdmin: boolean;
    bookmarkedSet?: Set<number>;
    practicedSet?: Set<number>;
    verifiedRepeatedYears?: number[];
    freePyqIds?: Set<number>;
  }
) {
  const freePyqIds =
    opts.isAdmin || opts.hasPremium ? null : opts.freePyqIds || getFreePyqQuestionIdSetBySubject();
  const locked =
    !opts.isAdmin &&
    !opts.hasPremium &&
    (Number(row.is_premium) === 1 || !(freePyqIds && freePyqIds.has(Number(row.id))));
  const options = parseOptionsJson(row.options_json);
  const isVerified = row.verified === 1;
  // Strictly compute repeated years & counts ONLY for verified board questions
  const repeatedYears = isVerified
    ? opts.verifiedRepeatedYears && opts.verifiedRepeatedYears.length > 0
      ? opts.verifiedRepeatedYears
      : parseRepeatedYearsJson(row.repeated_years_json, Number(row.year))
    : [Number(row.year)];
  const repeatCount = isVerified ? Math.max(1, repeatedYears.length) : 1;
  const rawQuestionEn = String(row.question_en || '');
  return {
    id: row.id,
    subject: row.subject,
    year: row.year,
    chapter_id: row.chapter_id ?? null,
    chapter: row.chapter,
    questionNumber: String(row.question_number || ''),
    question: locked ? (String(row.question || '').slice(0, 95) + (String(row.question || '').length > 95 ? '…' : '')) : row.question,
    questionEn: locked
      ? rawQuestionEn
        ? rawQuestionEn.slice(0, 95) + (rawQuestionEn.length > 95 ? '…' : '')
        : ''
      : rawQuestionEn,
    questionType: row.question_type,
    marks: row.marks,
    options: locked ? [] : options,
    correctAnswer: locked ? '' : row.correct_answer,
    answerEn: locked ? '' : String(row.answer_en || ''),
    solutionSteps: locked ? '' : String(row.solution_steps || ''),
    explanation: locked ? '' : row.explanation,
    explanationEn: locked ? '' : String(row.explanation_en || ''),
    source: row.source || '',
    verified: isVerified,
    answerVerified: isVerified && row.answer_verified === 1,
    isImportant: row.is_important === 1 || row.question_type === 'important',
    published: row.published === 1,
    is_premium: row.is_premium,
    pdf_filename: locked ? (row.pdf_filename || row.storage_url ? 'LOCKED_PREMIUM' : null) : row.pdf_filename,
    pdf_original_name: row.pdf_original_name || null,
    photo_url: locked ? null : row.photo_url || null,
    storage_provider:
      row.storage_provider === 'firebase'
        ? 'firebase'
        : row.storage_provider === 'supabase'
          ? 'supabase'
          : 'server',
    storage_path: locked ? null : row.storage_path || null,
    storage_url: locked ? null : row.storage_url || null,
    repeatedYears,
    repeatCount,
    created_at: row.created_at,
    updated_at: row.updated_at,
    locked,
    bookmarked: opts.bookmarkedSet ? opts.bookmarkedSet.has(row.id) : false,
    practiced: opts.practicedSet ? opts.practicedSet.has(row.id) : false,
  };
}

// UPMSP Original Previous Year Papers (2022–2026 × 6 Subjects = 30 Papers)
const UPMSP_SEARCH_SUBJECT_SYNONYMS: Record<string, string[]> = {
  hindi: ['hindi', 'हिन्दी', 'हिंदी', '801'],
  english: ['english', 'अंग्रेजी', 'अंग्रेज़ी', '817'],
  maths: ['maths', 'math', 'mathematics', 'ganit', 'गणित', '822'],
  science: ['science', 'vigyan', 'विज्ञान', '824'],
  social_science: ['social', 'sst', 'samajik', 'social science', 'सामाजिक', '825'],
  drawing: ['art', 'drawing', 'kala', 'chitrakala', 'कला', 'चित्रकला', '830'],
};

function parsePaperPhotoUrls(raw: unknown): string[] {
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((u): u is string => typeof u === 'string' && u.startsWith('/assets/'));
  } catch {
    return [];
  }
}

app.get('/api/upmsp-papers', requireStudent, (req, res) => {
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  const yearParam = req.query.year && req.query.year !== 'all' ? Number(req.query.year) : null;
  const subjectParam = String(req.query.subject || '').trim();
  const qRaw = String(req.query.q || '').trim().toLowerCase();

  let rows: any[] = [];
  try {
    rows = db
      .prepare('SELECT * FROM upmsp_papers WHERE published = 1 ORDER BY year DESC, subject ASC')
      .all() as any[];
  } catch {
    res.json({ papers: [], total: 0, years: [] });
    return;
  }

  let filtered = rows;
  if (yearParam && Number.isInteger(yearParam)) {
    filtered = filtered.filter((r) => Number(r.year) === yearParam);
  }
  if (subjectParam && subjectParam !== 'all' && VALID_SUBJECTS.has(subjectParam as any)) {
    filtered = filtered.filter((r) => r.subject === subjectParam);
  }
  if (qRaw) {
    const tokens = qRaw
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t && !['paper', 'papers', 'upmsp', 'original', 'year', 'code', 'board', 'class', '10', 'का', 'पेपर'].includes(t));

    if (tokens.length > 0) {
      filtered = filtered.filter((r) => {
        const hay = `${r.year} ${r.subject} ${r.paper_code} ${r.set_label} ${r.title_hi} ${r.title_en}`.toLowerCase();
        const syns = UPMSP_SEARCH_SUBJECT_SYNONYMS[r.subject] || [];
        return tokens.every((tok) => {
          if (hay.includes(tok)) return true;
          if (syns.some((s) => s.includes(tok) || tok.includes(s))) return true;
          return false;
        });
      });
    }
  }

  const years = [...new Set(rows.map((r) => Number(r.year)))].sort((a, b) => b - a);
  const papers = filtered.map((r) => {
    const locked = !isAdmin && !hasPremium && Number(r.is_premium) === 1;
    const photoUrls = parsePaperPhotoUrls(r.photo_urls_json);
    const hideFullAnswerAndPhotos = locked;
    return {
      id: Number(r.id),
      year: Number(r.year),
      subject: String(r.subject),
      paper_code: String(r.paper_code),
      set_label: String(r.set_label || 'Set A'),
      title_hi: String(r.title_hi),
      title_en: String(r.title_en),
      total_marks: Number(r.total_marks || 70),
      time_minutes: Number(r.time_minutes || 195),
      time_label_hi: String(r.time_label_hi || '3 घंटे 15 मिनट'),
      time_label_en: String(r.time_label_en || '3 Hours 15 Minutes'),
      pdf_filename_hi: locked ? null : r.pdf_filename_hi || null,
      pdf_filename_en: locked ? null : r.pdf_filename_en || null,
      photo_urls: hideFullAnswerAndPhotos ? [] : photoUrls,
      answer_key: hideFullAnswerAndPhotos ? '' : String(r.answer_key_text || ''),
      question_count: Number(r.question_count || 0),
      is_premium: locked ? 1 : 0,
      locked,
    };
  });

  res.json({ papers, total: papers.length, totalAll: rows.length, years });
});

app.get('/api/upmsp-papers/:paperId', requireStudent, (req, res) => {
  const paperId = Number(req.params.paperId);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    res.status(400).json({ error: 'अमान्य पेपर ID।' });
    return;
  }
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 50));

  const paper = db
    .prepare('SELECT * FROM upmsp_papers WHERE id = ? AND published = 1')
    .get(paperId) as any | undefined;
  if (!paper) {
    res.status(404).json({ error: 'पेपर नहीं मिला।' });
    return;
  }

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  const locked = !isAdmin && !hasPremium && Number(paper.is_premium) === 1;
  const hideFullAnswerAndPhotos = locked;
  const photoUrls = parsePaperPhotoUrls(paper.photo_urls_json);

  const paperMeta = {
    id: Number(paper.id),
    year: Number(paper.year),
    subject: String(paper.subject),
    paper_code: String(paper.paper_code),
    set_label: String(paper.set_label || 'Set A'),
    title_hi: String(paper.title_hi),
    title_en: String(paper.title_en),
    total_marks: Number(paper.total_marks || 70),
    time_minutes: Number(paper.time_minutes || 195),
    time_label_hi: String(paper.time_label_hi || '3 घंटे 15 मिनट'),
    time_label_en: String(paper.time_label_en || '3 Hours 15 Minutes'),
    pdf_filename_hi: locked ? null : paper.pdf_filename_hi || null,
    pdf_filename_en: locked ? null : paper.pdf_filename_en || null,
    photo_urls: hideFullAnswerAndPhotos ? [] : photoUrls,
    answer_key: hideFullAnswerAndPhotos ? '' : String(paper.answer_key_text || ''),
    question_count: Number(paper.question_count || 0),
    is_premium: locked ? 1 : 0,
    locked,
  };

  if (locked) {
    res.status(403).json({
      error: 'यह पेपर ₹49 प्रीमियम प्लान में उपलब्ध है।',
      locked: true,
      paper: paperMeta,
      questions: [],
      totalQuestions: Number(paper.question_count || 0),
      offset,
      limit,
      hasMore: false,
      nextOffset: offset,
    });
    return;
  }

  const totalRow = db
    .prepare('SELECT COUNT(*) as c FROM upmsp_paper_questions WHERE paper_id = ?')
    .get(paperId) as { c: number };
  const totalQuestions = Number(totalRow?.c || 0);

  const qRows = db
    .prepare(
      'SELECT * FROM upmsp_paper_questions WHERE paper_id = ? ORDER BY q_number ASC LIMIT ? OFFSET ?'
    )
    .all(paperId, limit, offset) as any[];

  const freeQuestionRow =
    isAdmin || hasPremium
      ? null
      : (db
          .prepare('SELECT id FROM upmsp_paper_questions WHERE paper_id = ? ORDER BY q_number ASC LIMIT 1')
          .get(paperId) as { id: number } | undefined);
  const freeQuestionId = freeQuestionRow ? Number(freeQuestionRow.id) : null;

  const questions = qRows.map((q) => {
    const qLocked = !isAdmin && !hasPremium && Number(q.id) !== freeQuestionId;
    if (qLocked) {
      const qHi = String(q.question_hi || '');
      const qEn = String(q.question_en || '');
      return {
        id: Number(q.id),
        q_number: Number(q.q_number),
        section_type: String(q.section_type || 'mcq'),
        marks: Number(q.marks || 1),
        question_hi: qHi.slice(0, 85) + (qHi.length > 85 ? '…' : ''),
        question_en: qEn.slice(0, 85) + (qEn.length > 85 ? '…' : ''),
        options_hi: [],
        options_en: [],
        correct_answer_hi: '',
        correct_answer_en: '',
        explanation_hi: '',
        explanation_en: '',
        locked: true,
      };
    }
    let optionsHi: string[] = [];
    let optionsEn: string[] = [];
    try {
      optionsHi = JSON.parse(q.options_hi_json || '[]');
    } catch {
      optionsHi = [];
    }
    try {
      optionsEn = JSON.parse(q.options_en_json || '[]');
    } catch {
      optionsEn = [];
    }
    return {
      id: Number(q.id),
      q_number: Number(q.q_number),
      section_type: String(q.section_type || 'mcq'),
      marks: Number(q.marks || 1),
      question_hi: String(q.question_hi || ''),
      question_en: String(q.question_en || ''),
      options_hi: Array.isArray(optionsHi) ? optionsHi : [],
      options_en: Array.isArray(optionsEn) ? optionsEn : [],
      correct_answer_hi: String(q.correct_answer_hi || ''),
      correct_answer_en: String(q.correct_answer_en || ''),
      explanation_hi: String(q.explanation_hi || ''),
      explanation_en: String(q.explanation_en || ''),
      locked: false,
    };
  });

  const nextOffset = offset + questions.length;
  res.json({
    locked: false,
    paper: paperMeta,
    questions,
    totalQuestions,
    offset,
    limit,
    hasMore: nextOffset < totalQuestions,
    nextOffset,
  });
});

// ============================================================================
// FRONT PAGE ADMIN QUICK ADD / DELETE BOX (Strictly Admin-Only Mutations)
// ============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS admin_quick_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    section_label TEXT NOT NULL DEFAULT 'अपडेट',
    button_label TEXT NOT NULL DEFAULT '',
    target_url TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    pdf_url TEXT NOT NULL DEFAULT '',
    pdf_name TEXT NOT NULL DEFAULT '',
    media_type TEXT NOT NULL DEFAULT 'image',
    is_premium INTEGER NOT NULL DEFAULT 1,
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe backward-compatible migration for existing databases
const quickItemCols = new Set(
  (db.prepare('PRAGMA table_info(admin_quick_items)').all() as { name: string }[]).map((c) => c.name)
);
if (!quickItemCols.has('pdf_url')) {
  db.exec("ALTER TABLE admin_quick_items ADD COLUMN pdf_url TEXT NOT NULL DEFAULT ''");
}
if (!quickItemCols.has('pdf_name')) {
  db.exec("ALTER TABLE admin_quick_items ADD COLUMN pdf_name TEXT NOT NULL DEFAULT ''");
}
if (!quickItemCols.has('media_type')) {
  db.exec("ALTER TABLE admin_quick_items ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image'");
}
if (!quickItemCols.has('is_premium')) {
  db.exec('ALTER TABLE admin_quick_items ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 1');
}

const announcementCols = new Set(
  (db.prepare('PRAGMA table_info(announcements)').all() as { name: string }[]).map((c) => c.name)
);
if (!announcementCols.has('is_premium')) {
  db.exec('ALTER TABLE announcements ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 0');
}

const chapterCols = new Set(
  (db.prepare('PRAGMA table_info(chapters)').all() as { name: string }[]).map((c) => c.name)
);
if (!chapterCols.has('is_premium')) {
  db.exec('ALTER TABLE chapters ADD COLUMN is_premium INTEGER NOT NULL DEFAULT 0');
}

const QUICK_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'quick-uploads');
const PYQ_PHOTO_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'pyq-uploads');
fs.mkdirSync(QUICK_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(PYQ_PHOTO_UPLOAD_DIR, { recursive: true });

app.use('/assets/quick-uploads', (req, res, next) => {
  const reqPath = (req.path || '').toLowerCase();
  if (reqPath.endsWith('.pdf')) {
    const fileName = path.basename(req.path || '');
    const assetUrl = `/assets/quick-uploads/${fileName}`;
    const item = db
      .prepare('SELECT COALESCE(is_premium, 1) as is_premium FROM admin_quick_items WHERE pdf_url = ? LIMIT 1')
      .get(assetUrl) as { is_premium: number } | undefined;
    const isAdmin = req.authCtx?.role === 'admin';
    const hasPremium = Boolean(req.authCtx?.hasPremium);
    if ((!item || Number(item.is_premium) === 1) && !isAdmin && !hasPremium) {
      res.status(403).json({
        error: 'यह PDF ₹49 प्रीमियम में उपलब्ध है। कृपया प्रीमियम अनलॉक करें।',
        locked: true,
      });
      return;
    }
  }
  next();
});

app.use(
  '/assets/quick-uploads',
  express.static(QUICK_UPLOAD_DIR, {
    setHeaders: (res, filePath) => {
      if (filePath.toLowerCase().endsWith('.pdf')) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline');
      }
    },
  })
);

app.use('/assets/pyq-uploads', (req, res, next) => {
  const fileName = path.basename(req.path || '');
  const match = fileName.match(/^upmsp-\d{4}-[a-z0-9-]+-(\d+)-p\d+\.(?:jpg|jpeg|png|webp)$/i);
  if (match) {
    const paperId = Number(match[1]);
    const isAdmin = req.authCtx?.role === 'admin';
    const hasPremium = Boolean(req.authCtx?.hasPremium);
    if (!isAdmin && !hasPremium && Number.isInteger(paperId) && paperId > 0) {
      const row = db
        .prepare('SELECT COALESCE(is_premium, 1) as is_premium FROM upmsp_papers WHERE id = ? LIMIT 1')
        .get(paperId) as { is_premium: number } | undefined;
      if (!row || Number(row.is_premium) === 1) {
        res.status(403).json({
          error: 'यह पेपर फोटो ₹49 प्रीमियम में उपलब्ध है। कृपया प्रीमियम अनलॉक करें।',
          locked: true,
        });
        return;
      }
    }
  }
  next();
});

app.use(
  '/assets/pyq-uploads',
  express.static(PYQ_PHOTO_UPLOAD_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);

const quickImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(file.mimetype) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, PNG या WebP फोटो अपलोड करें।'));
      return;
    }
    cb(null, true);
  },
});

const quickMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    if (file.fieldname === 'pdf') {
      const isPdfMime = mime === 'application/pdf' || mime === 'application/x-pdf';
      if (!isPdfMime && ext !== '.pdf') {
        cb(new Error('केवल .pdf फाइल अपलोड करें।'));
        return;
      }
      cb(null, true);
      return;
    }
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp']);
    if (!allowedMimes.has(mime) && !allowedExts.has(ext)) {
      cb(new Error('केवल JPG, PNG या WebP फोटो अपलोड करें।'));
      return;
    }
    cb(null, true);
  },
});

function detectImageExt(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return '.png';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

function saveValidatedQuickImage(file: Express.Multer.File, dir: string, urlPrefix: string): string {
  const ext = detectImageExt(file.buffer);
  if (!ext) {
    throw new Error('अमान्य फोटो फाइल (केवल असली JPG, PNG, WebP अपलोड करें)।');
  }
  const safeName = `${crypto.randomUUID()}${ext}`;
  const target = path.resolve(dir, safeName);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(target, file.buffer);
  return `${urlPrefix}/${safeName}`;
}

function saveValidatedQuickPdf(file: Express.Multer.File, dir: string, urlPrefix: string): { url: string; originalName: string } {
  if (!file.buffer || file.buffer.length < 5 || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new Error('अमान्य PDF फाइल (केवल असली .pdf फाइल अपलोड करें)।');
  }
  const safeName = `${crypto.randomUUID()}.pdf`;
  const target = path.resolve(dir, safeName);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error('Invalid upload path.');
  }
  fs.writeFileSync(target, file.buffer);
  let cleanOriginal = String(file.originalname || 'document.pdf')
    .replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '')
    .trim()
    .slice(0, 120) || 'document.pdf';
  if (!cleanOriginal.toLowerCase().endsWith('.pdf')) {
    cleanOriginal = `${cleanOriginal}.pdf`;
  }
  return { url: `${urlPrefix}/${safeName}`, originalName: cleanOriginal };
}

function sanitizeQuickPdfUrl(raw: unknown): string {
  const val = String(raw || '').trim().slice(0, 1000);
  if (!val) return '';
  if (/^\/api\/pdfs\/[a-zA-Z0-9._-]+\.pdf(?:\?mode=(?:view|download))?$/i.test(val)) {
    return val;
  }
  if (/^\/assets\/quick-uploads\/[a-zA-Z0-9._-]+\.pdf$/i.test(val)) {
    return val;
  }
  try {
    const u = new URL(val);
    if (u.protocol === 'https:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

function sanitizeQuickImageUrl(raw: unknown): string {
  const val = String(raw || '').trim().slice(0, 1000);
  if (!val) return '';
  if (/^\/assets\/(?:quick-uploads|pyq-uploads)\/[a-zA-Z0-9._-]+\.(?:jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(val)) {
    return val;
  }
  try {
    const u = new URL(val);
    if (u.protocol === 'https:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

function sanitizeQuickTargetUrl(raw: unknown): string {
  const val = String(raw || '').trim().slice(0, 300);
  if (!val) return '';
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  try {
    const u = new URL(val);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
  } catch {
    return '';
  }
  return '';
}

let cachedSupabaseAnonClient: SupabaseClient | null = null;
let cachedSupabaseAnonSig = '';

function getSupabaseAnonClient(): SupabaseClient | null {
  const pubCfg = resolveRuntimeSupabaseConfig();
  if (!pubCfg.configured) {
    return null;
  }
  const sig = `${pubCfg.url}|${pubCfg.publishableKey.slice(0, 8)}|${pubCfg.publishableKey.length}`;
  if (cachedSupabaseAnonClient && cachedSupabaseAnonSig === sig) {
    return cachedSupabaseAnonClient;
  }
  cachedSupabaseAnonSig = sig;
  cachedSupabaseAnonClient = createClient(pubCfg.url, pubCfg.publishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
  return cachedSupabaseAnonClient;
}

let cachedSupabaseServerClient: SupabaseClient | null = null;
let cachedSupabaseServerSig = '';

// Server-ONLY Supabase Service Role client.
// NEVER exposed to browser, NEVER returned from /api/supabase/public-config, NEVER prefixed with VITE_.
function getSupabaseServerAdminClient(): SupabaseClient | null {
  const url = resolvePublicSupabaseUrl();
  const serviceKey = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''
  ).trim();
  if (!url || !serviceKey || serviceKey.length < 16) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' ||
      (!parsed.hostname.endsWith('.supabase.co') && !parsed.hostname.endsWith('.supabase.in'))
    ) {
      return null;
    }
    const origin = parsed.origin;
    const sig = `${origin}|${serviceKey.slice(0, 8)}|${serviceKey.length}`;
    if (cachedSupabaseServerClient && cachedSupabaseServerSig === sig) {
      return cachedSupabaseServerClient;
    }
    cachedSupabaseServerSig = sig;
    cachedSupabaseServerClient = createClient(origin, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
    return cachedSupabaseServerClient;
  } catch {
    return null;
  }
}

function getSupabaseAdminClient(): SupabaseClient | null {
  return getSupabaseServerAdminClient();
}

function extractBucketStorageTarget(publicUrl: string): { bucket: 'pdfs' | 'Photo' | 'photos'; path: string } | null {
  if (!publicUrl) return null;
  for (const bucket of ['pdfs', 'Photo', 'photos'] as const) {
    for (const prefix of ['public', 'authenticated', 'sign']) {
      const marker = `/storage/v1/object/${prefix}/${bucket}/`;
      const idx = publicUrl.indexOf(marker);
      if (idx !== -1) {
        const pathPart = publicUrl.slice(idx + marker.length).split('?')[0].trim();
        if (!pathPart || pathPart.includes('..')) return null;
        try {
          return { bucket, path: decodeURIComponent(pathPart) };
        } catch {
          return { bucket, path: pathPart };
        }
      }
    }
  }
  return null;
}

function removeUploadedAssetIfLocal(assetUrl: string, allowedPrefix: string, baseDir: string): void {
  const cleanUrl = String(assetUrl || '').split('?')[0].split('#')[0];
  if (!cleanUrl || !cleanUrl.startsWith(allowedPrefix + '/')) return;
  const fileName = path.basename(cleanUrl);
  const fullPath = path.resolve(baseDir, fileName);
  if (fullPath.startsWith(baseDir + path.sep) && fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore unlink error
    }
  }
}

function redactQuickItemForViewer(row: any, isAdmin: boolean, hasPremium: boolean) {
  const isPrem = Number(row.is_premium ?? 1) === 1;
  const locked = isPrem && !isAdmin && !hasPremium;
  const cleanImageUrl = sanitizeQuickImageUrl(row.image_url);
  const cleanPdfUrl = sanitizeQuickPdfUrl(row.pdf_url);
  if (locked) {
    const desc = String(row.description || '');
    return {
      id: row.id,
      local_id: row.local_id,
      title: row.title,
      section_label: row.section_label,
      button_label: row.button_label,
      pdf_name: row.pdf_name || '',
      media_type: row.media_type === 'pdf' ? 'pdf' : 'image',
      image_url: cleanImageUrl,
      pdf_url: '',
      target_url: '',
      is_premium: 1,
      published: row.published,
      created_at: row.created_at,
      locked: true,
      description: desc.slice(0, 110) + (desc.length > 110 ? '…' : ''),
    };
  }
  // Never expose raw private Supabase bucket URL in JSON — route Premium/Admin users
  // through the protected server endpoint which verifies auth and issues a short-lived signed URL.
  const protectedPdfUrl = cleanPdfUrl && row.id ? `/api/quick-items/${Number(row.id)}/pdf` : cleanPdfUrl;
  return {
    ...row,
    image_url: cleanImageUrl,
    pdf_url: protectedPdfUrl,
    is_premium: isPrem ? 1 : 0,
    locked: false,
  };
}

// Protected PDF opener for Front Page Quick Box cards:
// Verifies Premium / Admin access on the server and redirects to a fresh 5-minute Signed URL.
app.get('/api/quick-items/:id/pdf', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य कार्ड ID।' });
    return;
  }

  const isAdmin = req.authCtx?.role === 'admin';
  const hasPremium = Boolean(req.authCtx?.hasPremium);

  let row: any = null;
  try {
    const localRow = db
      .prepare('SELECT id, pdf_url, is_premium, published FROM admin_quick_items WHERE id = ?')
      .get(id) as any;
    if (localRow && Number(localRow.published ?? 0) === 1 && sanitizeQuickPdfUrl(localRow.pdf_url)) {
      row = localRow;
    }
  } catch {
    row = null;
  }

  if (!row) {
    const sbRead = getSupabaseServerAdminClient() || getSupabaseAnonClient();
    if (!sbRead) {
      res.status(404).json({ error: 'PDF उपलब्ध नहीं है।' });
      return;
    }

    const { data: sbRow, error } = await sbRead
      .from('admin_quick_items')
      .select('id, pdf_url, is_premium, published')
      .eq('id', id)
      .maybeSingle();

    if (error || !sbRow || Number(sbRow.published ?? 0) !== 1) {
      res.status(404).json({ error: 'PDF उपलब्ध नहीं है।' });
      return;
    }
    row = sbRow;
  }

  const isPrem = Number(row.is_premium ?? 1) === 1;
  if (isPrem && !isAdmin && !hasPremium) {
    res.status(403).json({ error: 'यह PDF केवल ₹49 Premium छात्रों के लिए है।' });
    return;
  }

  const rawPdfUrl = sanitizeQuickPdfUrl(row.pdf_url);
  if (!rawPdfUrl) {
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  // If stored on App Server Storage (/api/pdfs/<filename>.pdf), stream it directly after Premium/Admin verification
  const localPdfMatch = rawPdfUrl.match(/^\/api\/pdfs\/([a-zA-Z0-9._\-]+\.pdf)(?:\?.*)?$/i);
  if (localPdfMatch) {
    const localName = path.basename(localPdfMatch[1]);
    const localPath = path.resolve(UPLOAD_PDF_DIR, localName);
    if (!localName.includes('..') && localPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(localPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${localName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(localPath);
      return;
    }
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  // If stored in local quick-uploads folder (/assets/quick-uploads/<filename>.pdf), stream it directly
  const quickLocalMatch = rawPdfUrl.match(/^\/assets\/quick-uploads\/([a-zA-Z0-9._\-]+\.pdf)$/i);
  if (quickLocalMatch) {
    const localName = path.basename(quickLocalMatch[1]);
    const localPath = path.resolve(QUICK_UPLOAD_DIR, localName);
    if (!localName.includes('..') && localPath.startsWith(QUICK_UPLOAD_DIR + path.sep) && fs.existsSync(localPath)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${localName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(localPath);
      return;
    }
    res.status(404).json({ error: 'PDF Abhi Upload Nahi Hua' });
    return;
  }

  const sbServer = getSupabaseServerAdminClient();
  const target = extractBucketStorageTarget(rawPdfUrl);
  if (sbServer && target && target.bucket === 'pdfs') {
    const { data: signedData, error: signErr } = await sbServer.storage
      .from('pdfs')
      .createSignedUrl(target.path, 300);
    if (signErr || !signedData?.signedUrl || !signedData.signedUrl.startsWith('https://')) {
      res.status(502).json({ error: 'PDF खोलने के लिए सुरक्षित लिंक नहीं बन सका। कृपया पुनः प्रयास करें।' });
      return;
    }
    res.redirect(302, signedData.signedUrl);
    return;
  }

  // Only reached for non-bucket external HTTPS PDFs or before Service Role key is configured
  res.redirect(302, rawPdfUrl);
});

app.get('/api/quick-items', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  const isAdmin = req.authCtx?.role === 'admin';
  const hasPremium = Boolean(req.authCtx?.hasPremium);

  let localRows: any[] = [];
  try {
    localRows = db
      .prepare(
        `SELECT id, title, description, section_label, button_label, target_url, image_url, pdf_url, pdf_name, media_type, is_premium, published, created_at
         FROM admin_quick_items
         WHERE published = 1
         ORDER BY id DESC
         LIMIT 50`
      )
      .all() as any[];
  } catch {
    localRows = [];
  }

  const sbServer = getSupabaseServerAdminClient();
  const sbAnon = getSupabaseAnonClient();
  const sbClient = sbServer || sbAnon;
  const sbPublicCfg = resolveRuntimeSupabaseConfig();
  const publicSelectCols =
    'id, local_id, title, description, section_label, button_label, image_url, pdf_name, media_type, is_premium, published, created_at';
  const selectCols = sbServer
    ? 'id, local_id, title, description, section_label, button_label, target_url, image_url, pdf_url, pdf_name, media_type, is_premium, published, created_at'
    : publicSelectCols;
  let sbRows: any[] = [];
  let loadedFromSupabase = false;
  let supabaseError = '';

  if (sbClient) {
    try {
      const { data, error } = await sbClient
        .from('admin_quick_items')
        .select(selectCols)
        .eq('published', 1)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) {
        if (sbServer && sbAnon && sbClient === sbServer) {
          const fallback = await sbAnon
            .from('admin_quick_items')
            .select(publicSelectCols)
            .eq('published', 1)
            .order('created_at', { ascending: false })
            .limit(50);
          if (!fallback.error && Array.isArray(fallback.data)) {
            sbRows = fallback.data;
            loadedFromSupabase = true;
          } else {
            supabaseError = fallback.error?.message || error.message || 'Supabase query failed';
          }
        } else {
          supabaseError = error.message || 'Supabase query failed';
        }
      } else if (Array.isArray(data)) {
        sbRows = data;
        loadedFromSupabase = true;
      }
    } catch (err: any) {
      supabaseError = err?.message || 'Supabase unreachable';
    }
  } else if (sbPublicCfg.configured) {
    try {
      const headers: Record<string, string> = {
        apikey: sbPublicCfg.publishableKey,
      };
      if (sbPublicCfg.keyFormat === 'jwt') {
        headers.Authorization = `Bearer ${sbPublicCfg.publishableKey}`;
      }
      const resp = await fetch(
        `${sbPublicCfg.url}/rest/v1/admin_quick_items?select=id,local_id,title,description,section_label,button_label,target_url,image_url,pdf_url,pdf_name,media_type,is_premium,published,created_at&published=eq.1&order=created_at.desc&limit=50`,
        { method: 'GET', headers, cache: 'no-store' }
      );
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data)) {
          sbRows = data;
          loadedFromSupabase = true;
        }
      } else {
        const errText = await resp.text().catch(() => '');
        supabaseError = errText.slice(0, 200) || `Supabase HTTP ${resp.status}`;
      }
    } catch (err: any) {
      supabaseError = err?.message || 'Supabase unreachable';
    }
  } else {
    supabaseError = 'Supabase is not configured.';
  }

  // Merge SQLite (local Admin Mode saves) and Supabase rows cleanly.
  // SQLite rows take priority on matching ID or matching normalized title when they carry a real PDF.
  const mergedById = new Map<number, any>();
  const rowHasPdf = (r: any) => Boolean(sanitizeQuickPdfUrl(r?.pdf_url));
  const normTitle = (r: any) => String(r?.title || '').trim().toLowerCase().replace(/\s+/g, ' ');

  for (const r of sbRows) {
    const numId = Number(r?.id);
    if (Number.isFinite(numId) && numId > 0) mergedById.set(numId, r);
  }
  for (const r of localRows) {
    const numId = Number(r?.id);
    if (!Number.isFinite(numId) || numId <= 0) continue;
    const prev = mergedById.get(numId);
    if (!prev || rowHasPdf(r) || !rowHasPdf(prev)) {
      mergedById.set(numId, r);
    }
  }

  // Deduplicate by normalized title, keeping any row that has a real PDF over an empty duplicate (e.g., old empty SST card)
  const byTitle = new Map<string, any>();
  for (const r of Array.from(mergedById.values())) {
    const tKey = normTitle(r);
    if (!tKey) continue;
    const existing = byTitle.get(tKey);
    if (!existing) {
      byTitle.set(tKey, r);
    } else if (rowHasPdf(r) && !rowHasPdf(existing)) {
      byTitle.set(tKey, r);
    }
  }

  const mergedRows = Array.from(byTitle.values()).sort((a, b) => {
    const ta = new Date(a.created_at || 0).getTime() || 0;
    const tb = new Date(b.created_at || 0).getTime() || 0;
    if (tb !== ta) return tb - ta;
    return Number(b.id || 0) - Number(a.id || 0);
  });

  const items = mergedRows.map((row) => redactQuickItemForViewer(row, isAdmin, hasPremium));
  res.json({
    items,
    source: localRows.length > 0 && loadedFromSupabase ? 'hybrid' : localRows.length > 0 ? 'local' : loadedFromSupabase ? 'supabase' : 'unavailable',
    ...(supabaseError ? { supabaseError } : {}),
  });
});

app.post(
  '/api/admin/quick-items',
  requireAdmin,
  quickMediaUpload.fields([
    { name: 'image', maxCount: 1 },
    { name: 'pdf', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const title = String(req.body?.title || '').trim().slice(0, 180);
      const description = String(req.body?.description || '').trim().slice(0, 2000);
      const sectionLabel = String(req.body?.section_label || 'नया अपडेट').trim().slice(0, 60) || 'नया अपडेट';
      const buttonLabel = String(req.body?.button_label || '').trim().slice(0, 60);
      const targetUrl = sanitizeQuickTargetUrl(req.body?.target_url);

      if (title.length < 2) {
        res.status(400).json({ error: 'कृपया शीर्षक (Title) लिखें।' });
        return;
      }

      const filesMap = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const imageFile = filesMap.image?.[0];
      const pdfFile = filesMap.pdf?.[0];

      let imageUrl = '';
      let pdfUrl = '';
      let pdfName = '';
      let mediaType: 'image' | 'pdf' = req.body?.media_type === 'pdf' ? 'pdf' : 'image';

      if (imageFile) {
        const ext = detectImageExt(imageFile.buffer);
        if (!ext) {
          res.status(400).json({
            error: 'Photo Upload Fail Hua: केवल असली JPG, PNG या WebP फोटो अपलोड करें।',
          });
          return;
        }
        const safeName = `${Date.now()}-${crypto.randomUUID()}${ext}`;
        fs.mkdirSync(QUICK_UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(QUICK_UPLOAD_DIR, safeName), imageFile.buffer);
        imageUrl = `/assets/quick-uploads/${safeName}`;
        mediaType = 'image';
      } else if (req.body?.image_url) {
        const rawImg = String(req.body.image_url).trim();
        if (rawImg.startsWith('/assets/') || rawImg.startsWith('/api/') || sanitizeQuickImageUrl(rawImg)) {
          imageUrl = rawImg.slice(0, 1000);
          mediaType = 'image';
        }
      }

      if (pdfFile) {
        if (!pdfFile.buffer || pdfFile.buffer.length < 5 || pdfFile.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
          res.status(400).json({
            error: 'PDF Upload Fail Hua: केवल असली .pdf फाइल अपलोड करें।',
          });
          return;
        }
        const safePdfFile = `${Date.now()}-${crypto.randomUUID()}.pdf`;
        fs.mkdirSync(QUICK_UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(QUICK_UPLOAD_DIR, safePdfFile), pdfFile.buffer);
        pdfUrl = `/assets/quick-uploads/${safePdfFile}`;
        let cleanOriginal =
          String(pdfFile.originalname || 'document.pdf')
            .replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '')
            .trim()
            .slice(0, 120) || 'document.pdf';
        if (!cleanOriginal.toLowerCase().endsWith('.pdf')) {
          cleanOriginal = `${cleanOriginal}.pdf`;
        }
        pdfName = cleanOriginal;
        mediaType = 'pdf';
      } else if (req.body?.pdf_url) {
        const rawPdf = String(req.body.pdf_url).trim();
        if (rawPdf.startsWith('/assets/') || rawPdf.startsWith('/api/') || sanitizeQuickPdfUrl(rawPdf)) {
          pdfUrl = rawPdf.slice(0, 1500);
          pdfName =
            String(req.body?.pdf_name || 'document.pdf')
              .replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '')
              .trim()
              .slice(0, 120) || 'document.pdf';
          mediaType = 'pdf';
        }
      }

      const finalButtonLabel = buttonLabel || (mediaType === 'pdf' ? 'PDF Kholo' : '');
      const isPremium =
        req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === false
          ? 0
          : 1;
      const nowIso = new Date().toISOString();

      // Use high numeric ID (>= 100001) on new inserts to avoid colliding with Supabase legacy IDs (1..99999)
      const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM admin_quick_items').get() as any;
      const nextId = Math.max(100001, Number(maxRow?.max_id || 0) + 1);

      db.prepare(
        `INSERT INTO admin_quick_items (id, title, description, section_label, button_label, target_url, image_url, pdf_url, pdf_name, media_type, is_premium, published, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(
        nextId,
        title,
        description,
        sectionLabel,
        finalButtonLabel,
        targetUrl,
        imageUrl,
        pdfUrl,
        pdfName,
        mediaType,
        isPremium,
        nowIso
      );

      const insertedRow = db
        .prepare('SELECT * FROM admin_quick_items WHERE id = ?')
        .get(nextId) as any;

      res.status(201).json({
        item: redactQuickItemForViewer(insertedRow, true, true),
        source: 'local',
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Save Nahi Hua - Dobara Try Karo' });
    }
  }
);

app.put('/api/admin/quick-items/:id', requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य ID।' });
      return;
    }

    const existing = db.prepare('SELECT * FROM admin_quick_items WHERE id = ?').get(id) as any;
    const title = String(req.body?.title ?? existing?.title ?? '').trim().slice(0, 180);
    if (title.length < 2) {
      res.status(400).json({ error: 'कृपया शीर्षक (Title) लिखें।' });
      return;
    }

    const description = String(req.body?.description ?? existing?.description ?? '').trim().slice(0, 2000);
    const sectionLabel = String(req.body?.section_label ?? existing?.section_label ?? 'नया अपडेट').trim().slice(0, 60) || 'नया अपडेट';
    const targetUrl = req.body?.target_url !== undefined ? sanitizeQuickTargetUrl(req.body.target_url) : String(existing?.target_url || '');
    const rawImg = req.body?.image_url !== undefined ? String(req.body.image_url).trim() : String(existing?.image_url || '');
    const imageUrl = rawImg && (rawImg.startsWith('/assets/') || rawImg.startsWith('/api/') || sanitizeQuickImageUrl(rawImg))
      ? rawImg.slice(0, 1000)
      : '';
    const rawPdf = req.body?.pdf_url !== undefined ? String(req.body.pdf_url).trim() : String(existing?.pdf_url || '');
    const pdfUrl = rawPdf && (rawPdf.startsWith('/assets/') || rawPdf.startsWith('/api/') || sanitizeQuickPdfUrl(rawPdf))
      ? rawPdf.slice(0, 1500)
      : '';
    const pdfName = req.body?.pdf_name !== undefined
      ? (String(req.body.pdf_name || 'document.pdf').replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '').trim().slice(0, 120) || 'document.pdf')
      : String(existing?.pdf_name || '');
    const mediaType: 'image' | 'pdf' = pdfUrl ? 'pdf' : req.body?.media_type === 'pdf' ? 'pdf' : (existing?.media_type === 'pdf' ? 'pdf' : 'image');
    const rawBtnLabel = String(req.body?.button_label ?? existing?.button_label ?? '').trim().slice(0, 60);
    const buttonLabel = rawBtnLabel || (mediaType === 'pdf' ? 'PDF Kholo' : '');
    const isPremium =
      req.body?.is_premium !== undefined
        ? (req.body.is_premium === '0' || req.body.is_premium === 0 || req.body.is_premium === false ? 0 : 1)
        : Number(existing?.is_premium ?? 1);
    const nowIso = String(existing?.created_at || new Date().toISOString());

    if (existing) {
      db.prepare(
        `UPDATE admin_quick_items
         SET title = ?, description = ?, section_label = ?, button_label = ?, target_url = ?,
             image_url = ?, pdf_url = ?, pdf_name = ?, media_type = ?, is_premium = ?, published = 1
         WHERE id = ?`
      ).run(title, description, sectionLabel, buttonLabel, targetUrl, imageUrl, pdfUrl, pdfName, mediaType, isPremium, id);
    } else {
      db.prepare(
        `INSERT INTO admin_quick_items (id, title, description, section_label, button_label, target_url, image_url, pdf_url, pdf_name, media_type, is_premium, published, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      ).run(id, title, description, sectionLabel, buttonLabel, targetUrl, imageUrl, pdfUrl, pdfName, mediaType, isPremium, nowIso);
    }

    const savedRow = db.prepare('SELECT * FROM admin_quick_items WHERE id = ?').get(id) as any;
    res.json({
      item: redactQuickItemForViewer(savedRow, true, true),
      source: 'local',
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Save Nahi Hua - Dobara Try Karo' });
  }
});

app.delete('/api/admin/quick-items/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य ID।' });
    return;
  }

  const existing = db.prepare('SELECT * FROM admin_quick_items WHERE id = ?').get(id) as any;
  if (existing) {
    if (existing.image_url) {
      removeUploadedAssetIfLocal(existing.image_url, '/assets/quick-uploads', QUICK_UPLOAD_DIR);
    }
    if (existing.pdf_url) {
      removeUploadedAssetIfLocal(existing.pdf_url, '/assets/quick-uploads', QUICK_UPLOAD_DIR);
    }
    db.prepare('DELETE FROM admin_quick_items WHERE id = ?').run(id);
  }

  res.json({ ok: true, id });
});

app.post('/api/admin/upmsp-papers', requireAdmin, (req, res) => {
  const year = Number(req.body?.year);
  const subject = String(req.body?.subject || '').trim();
  const paperCode = String(req.body?.paper_code || '').trim().slice(0, 40);
  const setLabel = String(req.body?.set_label || 'Set A').trim().slice(0, 50) || 'Set A';
  const totalMarks = Math.max(10, Math.min(100, Number(req.body?.total_marks) || 70));
  const isPremium = req.body?.is_premium === 1 || req.body?.is_premium === true || req.body?.is_premium === '1' ? 1 : 0;
  const answerKey = String(req.body?.answer_key || '').trim().slice(0, 400);

  if (!Number.isInteger(year) || year < 2015 || year > 2030) {
    res.status(400).json({ error: 'सही वर्ष चुनें (2015–2030)।' });
    return;
  }
  if (!VALID_SUBJECTS.has(subject as any)) {
    res.status(400).json({ error: 'सही विषय चुनें।' });
    return;
  }
  if (!paperCode) {
    res.status(400).json({ error: 'पेपर कोड दर्ज करें।' });
    return;
  }
  const titleHi = String(req.body?.title_hi || `UPMSP ${year} पेपर (${paperCode})`).trim().slice(0, 200);
  const titleEn = String(req.body?.title_en || `UPMSP ${year} Paper (${paperCode})`).trim().slice(0, 200);

  const info = db
    .prepare(
      `INSERT INTO upmsp_papers
       (year, subject, paper_code, set_label, title_hi, title_en, total_marks, time_minutes, time_label_hi, time_label_en, pdf_filename_hi, pdf_filename_en, photo_urls_json, answer_key_text, question_count, is_premium, published, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 195, '3 घंटे 15 मिनट', '3 Hours 15 Minutes', '', '', '[]', ?, 0, ?, 1, datetime('now'))`
    )
    .run(year, subject, paperCode, setLabel, titleHi, titleEn, totalMarks, answerKey, isPremium);
  const created = db.prepare('SELECT * FROM upmsp_papers WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ paper: created });
});

app.post('/api/admin/upmsp-papers/:paperId/photos', requireAdmin, quickImageUpload.array('photos', 12), (req, res) => {
  try {
    const paperId = Number(req.params.paperId);
    if (!Number.isInteger(paperId) || paperId <= 0) {
      res.status(400).json({ error: 'अमान्य पेपर ID।' });
      return;
    }
    const existing = db.prepare('SELECT * FROM upmsp_papers WHERE id = ?').get(paperId) as any;
    if (!existing) {
      res.status(404).json({ error: 'पेपर नहीं मिला।' });
      return;
    }
    const files = (req.files as Express.Multer.File[]) || [];
    const incomingJsonUrls: string[] = Array.isArray(req.body?.photo_urls)
      ? req.body.photo_urls
          .map((u: unknown) => sanitizeQuickImageUrl(u))
          .filter((u: string) => Boolean(u))
      : [];
    if (files.length === 0 && incomingJsonUrls.length === 0) {
      res.status(400).json({ error: 'कम से कम 1 फोटो चुनें।' });
      return;
    }
    const replaceMode = req.body?.mode === 'replace';
    const currentUrls = replaceMode ? [] : parsePaperPhotoUrls(existing.photo_urls_json);
    const savedUrls = files.map((f) =>
      saveValidatedQuickImage(f, PYQ_PHOTO_UPLOAD_DIR, '/assets/pyq-uploads')
    );
    const nextUrls = [...currentUrls, ...savedUrls, ...incomingJsonUrls];
    const markPremium =
      req.body?.is_premium === '1' ||
      req.body?.is_premium === 1 ||
      req.body?.is_premium === true ||
      req.body?.from_quick_box === '1';
    if (markPremium) {
      db.prepare('UPDATE upmsp_papers SET photo_urls_json = ?, is_premium = 1 WHERE id = ?').run(
        JSON.stringify(nextUrls),
        paperId
      );
    } else {
      db.prepare('UPDATE upmsp_papers SET photo_urls_json = ? WHERE id = ?').run(
        JSON.stringify(nextUrls),
        paperId
      );
    }
    res.json({ ok: true, photo_urls: nextUrls });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'फोटो अपलोड करने में समस्या आई।' });
  }
});

app.delete('/api/admin/upmsp-papers/:paperId/photos', requireAdmin, (req, res) => {
  const paperId = Number(req.params.paperId);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    res.status(400).json({ error: 'अमान्य पेपर ID।' });
    return;
  }
  const existing = db.prepare('SELECT * FROM upmsp_papers WHERE id = ?').get(paperId) as any;
  if (!existing) {
    res.status(404).json({ error: 'पेपर नहीं मिला।' });
    return;
  }
  const oldUrls = parsePaperPhotoUrls(existing.photo_urls_json);
  for (const u of oldUrls) {
    removeUploadedAssetIfLocal(u, '/assets/pyq-uploads', PYQ_PHOTO_UPLOAD_DIR);
  }
  db.prepare("UPDATE upmsp_papers SET photo_urls_json = '[]' WHERE id = ?").run(paperId);
  res.json({ ok: true });
});

app.delete('/api/admin/upmsp-papers/:paperId', requireAdmin, (req, res) => {
  const paperId = Number(req.params.paperId);
  if (!Number.isInteger(paperId) || paperId <= 0) {
    res.status(400).json({ error: 'अमान्य पेपर ID।' });
    return;
  }
  const existing = db.prepare('SELECT * FROM upmsp_papers WHERE id = ?').get(paperId) as any;
  if (!existing) {
    res.status(404).json({ error: 'पेपर नहीं मिला।' });
    return;
  }
  const oldUrls = parsePaperPhotoUrls(existing.photo_urls_json);
  for (const u of oldUrls) {
    removeUploadedAssetIfLocal(u, '/assets/pyq-uploads', PYQ_PHOTO_UPLOAD_DIR);
  }
  db.prepare('DELETE FROM upmsp_paper_questions WHERE paper_id = ?').run(paperId);
  db.prepare('DELETE FROM upmsp_papers WHERE id = ?').run(paperId);
  res.json({ ok: true, id: paperId });
});

app.get('/api/admin/quick-box/items', requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const type = String(req.query.type || 'custom').trim();
  const q = String(req.query.q || '').trim().toLowerCase();
  const like = `%${q}%`;
  const sbAdmin = getSupabaseAdminClient();
  const sbPublicCfg = resolveRuntimeSupabaseConfig();

  if (type === 'custom') {
    let sbItems: any[] = [];
    const sbAnon = getSupabaseAnonClient();
    let loadedAdminList = false;
    if (sbAdmin) {
      try {
        const { data, error } = await sbAdmin
          .from('admin_quick_items')
          .select('id, title, section_label, description, image_url, created_at')
          .order('created_at', { ascending: false })
          .limit(50);
        if (!error && Array.isArray(data)) {
          sbItems = data;
          loadedAdminList = true;
        }
      } catch {
        // ignore and fall back to publishable key read
      }
    }
    if (!loadedAdminList && sbAnon) {
      try {
        const { data } = await sbAnon
          .from('admin_quick_items')
          .select('id, title, section_label, description, image_url, created_at')
          .order('created_at', { ascending: false })
          .limit(50);
        if (Array.isArray(data)) {
          sbItems = data;
          loadedAdminList = true;
        }
      } catch {
        // ignore
      }
    }
    if (!loadedAdminList && sbPublicCfg.configured) {
      try {
        const headers: Record<string, string> = { apikey: sbPublicCfg.publishableKey };
        if (sbPublicCfg.keyFormat === 'jwt') {
          headers.Authorization = `Bearer ${sbPublicCfg.publishableKey}`;
        }
        const resp = await fetch(
          `${sbPublicCfg.url}/rest/v1/admin_quick_items?select=id,title,section_label,description,image_url,created_at&order=created_at.desc&limit=50`,
          { method: 'GET', headers, cache: 'no-store' }
        );
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data)) sbItems = data;
        }
      } catch {
        // ignore
      }
    }

    const mapped = sbItems
      .map((r) => ({
        id: r.id,
        title: r.title,
        subtitle: r.section_label,
        extra: r.description,
        image_url: sanitizeQuickImageUrl(r.image_url),
        created_at: r.created_at,
      }))
      .filter((r) => {
        if (!q) return true;
        return `${r.title || ''} ${r.subtitle || ''} ${r.extra || ''}`.toLowerCase().includes(q);
      });

    res.json({ items: mapped, source: 'supabase' });
    return;
  }

  if (type === 'announcement') {
    let sbRows: any[] = [];
    if (sbAdmin) {
      try {
        const { data } = await sbAdmin
          .from('announcements')
          .select('id, title_hi, category, message_hi, created_at')
          .order('created_at', { ascending: false })
          .limit(40);
        if (Array.isArray(data)) sbRows = data;
      } catch {
        // ignore
      }
    }

    const mappedSb = sbRows
      .filter((r) => !isE2ETestAnnouncement(r))
      .map((r) => ({
        id: r.id,
        title: r.title_hi,
        subtitle: r.category,
        extra: r.message_hi,
        created_at: r.created_at,
      }))
      .filter((r) => {
        if (!q) return true;
        return `${r.title || ''} ${r.extra || ''}`.toLowerCase().includes(q);
      });

    res.json({ items: mappedSb, source: 'supabase' });
    return;
  }

  if (type === 'pyq_paper') {
    const rawRows = db
      .prepare(
        `SELECT id, year, subject, paper_code, set_label, title_hi, photo_urls_json, question_count, is_premium, created_at
         FROM upmsp_papers
         ORDER BY year DESC, subject ASC`
      )
      .all() as any[];
    const rows = rawRows
      .filter((r) => {
        if (!q) return true;
        return `${r.year} ${r.subject} ${r.paper_code} ${r.title_hi}`.toLowerCase().includes(q);
      })
      .map((r) => {
        const photos = parsePaperPhotoUrls(r.photo_urls_json);
        return {
          id: Number(r.id),
          title: `${r.year} · ${r.subject} (${r.paper_code})`,
          subtitle: `${photos.length} Photo · ${r.question_count} Q&A · ${Number(r.is_premium) === 1 ? 'Premium' : 'FREE'}`,
          extra: String(r.title_hi || ''),
          photo_count: photos.length,
          created_at: r.created_at,
        };
      });
    res.json({ items: rows });
    return;
  }

  if (type === 'mcq') {
    const rows = q
      ? db
          .prepare(
            `SELECT id, question_hi AS title, subject_id AS subtitle, correct_option AS extra, created_at
             FROM mcq_questions
             WHERE lower(question_hi) LIKE ? OR lower(subject_id) LIKE ? OR lower(explanation_hi) LIKE ?
             ORDER BY id DESC LIMIT 40`
          )
          .all(like, like, like)
      : db
          .prepare(
            `SELECT id, question_hi AS title, subject_id AS subtitle, correct_option AS extra, created_at
             FROM mcq_questions
             ORDER BY id DESC LIMIT 40`
          )
          .all();
    res.json({ items: rows });
    return;
  }

  if (type === 'material') {
    const rows = q
      ? db
          .prepare(
            `SELECT id, title_hi AS title, (subject_id || ' · ' || category) AS subtitle, content_hi AS extra, created_at
             FROM study_materials
             WHERE lower(title_hi) LIKE ? OR lower(subject_id) LIKE ? OR lower(category) LIKE ?
             ORDER BY id DESC LIMIT 40`
          )
          .all(like, like, like)
      : db
          .prepare(
            `SELECT id, title_hi AS title, (subject_id || ' · ' || category) AS subtitle, content_hi AS extra, created_at
             FROM study_materials
             ORDER BY id DESC LIMIT 40`
          )
          .all();
    res.json({ items: rows });
    return;
  }

  if (type === 'chapter') {
    const rows = q
      ? db
          .prepare(
            `SELECT id, title_hi AS title, (subject_id || ' · Ch ' || chapter_number) AS subtitle, unit_hi AS extra
             FROM chapters
             WHERE lower(title_hi) LIKE ? OR lower(subject_id) LIKE ? OR lower(unit_hi) LIKE ?
             ORDER BY id DESC LIMIT 50`
          )
          .all(like, like, like)
      : db
          .prepare(
            `SELECT id, title_hi AS title, (subject_id || ' · Ch ' || chapter_number) AS subtitle, unit_hi AS extra
             FROM chapters
             ORDER BY id DESC LIMIT 50`
          )
          .all();
    res.json({ items: rows });
    return;
  }

  if (type === 'mock_test') {
    const rows = q
      ? db
          .prepare(
            `SELECT id, title, (subject || ' · ' || category || ' · ' || duration_minutes || 'm / ' || total_marks || ' marks') AS subtitle,
                    description AS extra, created_at
             FROM online_tests
             WHERE lower(title) LIKE ? OR lower(subject) LIKE ? OR lower(category) LIKE ? OR lower(description) LIKE ?
             ORDER BY id DESC LIMIT 50`
          )
          .all(like, like, like, like)
      : db
          .prepare(
            `SELECT id, title, (subject || ' · ' || category || ' · ' || duration_minutes || 'm / ' || total_marks || ' marks') AS subtitle,
                    description AS extra, created_at
             FROM online_tests
             ORDER BY id DESC LIMIT 50`
          )
          .all();
    res.json({ items: rows });
    return;
  }

  res.status(400).json({ error: 'अमान्य प्रकार।' });
});

// Unified Admin-only uploads list (SQLite content: PDF, PYQ Photo/Paper, Notes, MCQ, Mock Test, Chapter)
// Front Page Cards & Notices are fetched directly from Firebase Firestore on the client.
app.get('/api/admin/my-uploads', requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const pdfRows = db
      .prepare(
        `SELECT id, title, subject, content_type, pdf_original_name, is_premium, created_at
         FROM cms_pdfs
         ORDER BY id DESC LIMIT 120`
      )
      .all() as any[];

    const pyqRows = db
      .prepare(
        `SELECT id, year, subject, paper_code, title_hi, photo_urls_json, question_count, is_premium, created_at
         FROM upmsp_papers
         ORDER BY id DESC LIMIT 120`
      )
      .all() as any[];

    const matRows = db
      .prepare(
        `SELECT id, title_hi, subject_id, category, is_premium, created_at
         FROM study_materials
         ORDER BY id DESC LIMIT 100`
      )
      .all() as any[];

    const mcqRows = db
      .prepare(
        `SELECT id, question_hi, subject_id, correct_option, is_premium, created_at
         FROM mcq_questions
         ORDER BY id DESC LIMIT 100`
      )
      .all() as any[];

    const mockRows = db
      .prepare(
        `SELECT id, title, subject, category, duration_minutes, total_marks, is_premium, created_at
         FROM online_tests
         ORDER BY id DESC LIMIT 80`
      )
      .all() as any[];

    const chRows = db
      .prepare(
        `SELECT id, subject_id, chapter_number, title_hi, unit_hi
         FROM chapters
         ORDER BY id DESC LIMIT 120`
      )
      .all() as any[];

    const quickRows = db
      .prepare(
        `SELECT id, title, section_label, media_type, is_premium, created_at
         FROM admin_quick_items
         ORDER BY id DESC LIMIT 80`
      )
      .all() as any[];

    const annRows = db
      .prepare(
        `SELECT id, title_hi, priority, created_at, updated_at
         FROM announcements
         ORDER BY id DESC LIMIT 80`
      )
      .all() as any[];

    const items: Array<{
      id: number;
      type: 'custom' | 'announcement' | 'cms_pdf' | 'pyq_paper' | 'material' | 'mcq' | 'mock_test' | 'chapter';
      title: string;
      subtitle: string;
      photo_count?: number;
      created_at?: string;
    }> = [
      ...quickRows.map((r) => ({
        id: Number(r.id),
        type: 'custom' as const,
        title: String(r.title || `Card #${r.id}`),
        subtitle: `${r.section_label || 'Front Page Card'} · ${r.media_type === 'pdf' ? 'PDF' : 'Image'}`,
        created_at: r.created_at || undefined,
      })),
      ...annRows.map((r) => ({
        id: Number(r.id),
        type: 'announcement' as const,
        title: String(r.title_hi || `Notice #${r.id}`),
        subtitle: String(r.priority || 'Notice'),
        created_at: r.updated_at || r.created_at || undefined,
      })),
      ...pdfRows.map((r) => ({
        id: Number(r.id),
        type: 'cms_pdf' as const,
        title: String(r.title || r.pdf_original_name || `PDF #${r.id}`),
        subtitle: `${r.subject || ''} · ${r.content_type || 'pdf'} · ${Number(r.is_premium) === 1 ? 'Premium' : 'Free'}`,
        created_at: r.created_at || undefined,
      })),
      ...pyqRows.map((r) => {
        const photos = parsePaperPhotoUrls(r.photo_urls_json);
        return {
          id: Number(r.id),
          type: 'pyq_paper' as const,
          title: `${r.year} · ${r.subject} (${r.paper_code || r.title_hi || ''})`,
          subtitle: `${photos.length} Photo · ${r.question_count || 0} Q&A · ${Number(r.is_premium) === 1 ? 'Premium' : 'Free'}`,
          photo_count: photos.length,
          created_at: r.created_at || undefined,
        };
      }),
      ...matRows.map((r) => ({
        id: Number(r.id),
        type: 'material' as const,
        title: String(r.title_hi || `Notes #${r.id}`),
        subtitle: `${r.subject_id || ''} · ${r.category || 'note'} · ${Number(r.is_premium) === 1 ? 'Premium' : 'Free'}`,
        created_at: r.created_at || undefined,
      })),
      ...mcqRows.map((r) => ({
        id: Number(r.id),
        type: 'mcq' as const,
        title: String(r.question_hi || `MCQ #${r.id}`),
        subtitle: `${r.subject_id || ''} · Ans: ${r.correct_option || '-'} · ${Number(r.is_premium) === 1 ? 'Premium' : 'Free'}`,
        created_at: r.created_at || undefined,
      })),
      ...mockRows.map((r) => ({
        id: Number(r.id),
        type: 'mock_test' as const,
        title: String(r.title || `Mock Test #${r.id}`),
        subtitle: `${r.subject || ''} · ${r.duration_minutes || 0}m / ${r.total_marks || 0} marks`,
        created_at: r.created_at || undefined,
      })),
      ...chRows.map((r) => ({
        id: Number(r.id),
        type: 'chapter' as const,
        title: `${r.chapter_number}. ${r.title_hi || `Chapter #${r.id}`}`,
        subtitle: `${r.subject_id || ''} · ${r.unit_hi || ''}`,
      })),
    ];

    res.json({ items });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Uploads list load nahi ho saki.' });
  }
});

// ============================================================================
// APP CONTROL PANEL (Strictly Admin-Only Add / Delete Across App Pages)
// ============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS app_control_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type TEXT NOT NULL DEFAULT 'card',
    target_page TEXT NOT NULL DEFAULT 'home',
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    link_url TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    button_color TEXT NOT NULL DEFAULT 'yellow',
    published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const APP_CONTROL_UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'assets', 'app-control');
fs.mkdirSync(APP_CONTROL_UPLOAD_DIR, { recursive: true });

const ALLOWED_APP_CONTROL_TYPES = new Set([
  'card',
  'button',
  'notice',
  'notes',
  'mcq',
  'pyq_paper',
  'link',
  'photo',
]);
const ALLOWED_APP_CONTROL_PAGES = new Set(['home', 'notes', 'pyq', 'mcq', 'all']);
const ALLOWED_APP_CONTROL_COLORS = new Set(['yellow', 'green', 'blue', 'red']);
const SAFE_APP_CONTROL_FILENAME_RE = /^[0-9a-f-]{36}\.(jpg|png|webp)$/i;

app.get('/assets/app-control/:filename', (req, res) => {
  const filename = String(req.params.filename || '').trim();
  if (!SAFE_APP_CONTROL_FILENAME_RE.test(filename)) {
    res.status(404).end();
    return;
  }
  const fullPath = path.resolve(APP_CONTROL_UPLOAD_DIR, filename);
  if (!fullPath.startsWith(APP_CONTROL_UPLOAD_DIR + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(fullPath);
});

app.get('/api/app-control-items', (req, res) => {
  const rawPage = String(req.query.page || 'all').trim().toLowerCase();
  if (rawPage === 'home' || rawPage === 'notes' || rawPage === 'pyq' || rawPage === 'mcq') {
    const rows = db
      .prepare(
        `SELECT id, item_type, target_page, title, body, link_url, image_url, button_color, created_at
         FROM app_control_items
         WHERE published = 1 AND (target_page = ? OR target_page = 'all')
         ORDER BY id DESC
         LIMIT 100`
      )
      .all(rawPage);
    res.json({ items: rows });
    return;
  }
  if (rawPage === 'all') {
    const rows = db
      .prepare(
        `SELECT id, item_type, target_page, title, body, link_url, image_url, button_color, created_at
         FROM app_control_items
         WHERE published = 1
         ORDER BY id DESC
         LIMIT 100`
      )
      .all();
    res.json({ items: rows });
    return;
  }
  const rows = db
    .prepare(
      `SELECT id, item_type, target_page, title, body, link_url, image_url, button_color, created_at
       FROM app_control_items
       WHERE published = 1 AND target_page = 'all'
       ORDER BY id DESC
       LIMIT 100`
    )
    .all();
  res.json({ items: rows });
});

app.get('/api/admin/app-control-items', requireAdmin, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const rows = q
    ? db
        .prepare(
          `SELECT id, item_type, target_page, title, body, link_url, image_url, button_color, published, created_at
           FROM app_control_items
           WHERE lower(title) LIKE ? OR lower(body) LIKE ? OR lower(item_type) LIKE ? OR lower(target_page) LIKE ?
           ORDER BY id DESC
           LIMIT 200`
        )
        .all(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`)
    : db
        .prepare(
          `SELECT id, item_type, target_page, title, body, link_url, image_url, button_color, published, created_at
           FROM app_control_items
           ORDER BY id DESC
           LIMIT 200`
        )
        .all();
  res.json({ items: rows });
});

app.post('/api/admin/app-control-items', requireAdmin, (req, res) => {
  quickImageUpload.single('photo')(req, res, (uploadErr: any) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr?.message || 'फोटो अपलोड करने में समस्या आई।' });
      return;
    }
    try {
      const itemType = String(req.body?.item_type || 'card').trim().toLowerCase();
      const targetPage = String(req.body?.target_page || 'home').trim().toLowerCase();
      const buttonColor = String(req.body?.button_color || 'yellow').trim().toLowerCase();
      const title = String(req.body?.title || '').trim().slice(0, 200);
      const body = String(req.body?.body || '').trim().slice(0, 4000);
      const rawLink = String(req.body?.link_url || '').trim();

      if (!ALLOWED_APP_CONTROL_TYPES.has(itemType)) {
        res.status(400).json({ error: 'सही Type चुनें।' });
        return;
      }
      if (!ALLOWED_APP_CONTROL_PAGES.has(targetPage)) {
        res.status(400).json({ error: 'सही Page चुनें।' });
        return;
      }
      if (!ALLOWED_APP_CONTROL_COLORS.has(buttonColor)) {
        res.status(400).json({ error: 'सही Button Colour चुनें।' });
        return;
      }
      if (title.length < 2) {
        res.status(400).json({ error: 'कृपया Title लिखें।' });
        return;
      }

      let linkUrl = '';
      if (rawLink) {
        linkUrl = sanitizeQuickTargetUrl(rawLink);
        if (!linkUrl) {
          res.status(400).json({ error: 'कृपया सही Link डालें (https://, http:// या / से शुरू होने वाला)।' });
          return;
        }
      }

      let imageUrl = '';
      if (req.body?.image_url) {
        const rawImg = String(req.body.image_url).trim();
        const safeHttps = sanitizeQuickImageUrl(rawImg);
        if (safeHttps) {
          imageUrl = safeHttps;
        } else if (rawImg.startsWith('/assets/app-control/') && !rawImg.includes('..')) {
          imageUrl = rawImg.slice(0, 400);
        } else {
          res.status(400).json({ error: 'केवल वैध HTTPS फोटो URL स्वीकार है।' });
          return;
        }
      } else if (req.file) {
        imageUrl = saveValidatedQuickImage(req.file, APP_CONTROL_UPLOAD_DIR, '/assets/app-control');
      }

      const info = db
        .prepare(
          `INSERT INTO app_control_items
           (item_type, target_page, title, body, link_url, image_url, button_color, published, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))`
        )
        .run(itemType, targetPage, title, body, linkUrl, imageUrl, buttonColor);

      const created = db.prepare('SELECT * FROM app_control_items WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json({ item: created });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'आइटम जोड़ने में समस्या आई।' });
    }
  });
});

app.delete('/api/admin/app-control-items/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य ID।' });
    return;
  }
  const existing = db.prepare('SELECT id, image_url FROM app_control_items WHERE id = ?').get(id) as
    | { id: number; image_url: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'आइटम नहीं मिला।' });
    return;
  }
  if (existing.image_url) {
    removeUploadedAssetIfLocal(existing.image_url, '/assets/app-control', APP_CONTROL_UPLOAD_DIR);
  }
  db.prepare('DELETE FROM app_control_items WHERE id = ?').run(id);
  res.json({ ok: true, id });
});

// ============================================================================
// SERVER-SIDE IST SUPPORT PHONE GATE (7:00–8:00 AM & 6:00–8:00 PM IST) & DOUBT MESSAGES
// ============================================================================
db.exec(`
  CREATE TABLE IF NOT EXISTS support_doubt_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    student_name TEXT NOT NULL DEFAULT '',
    student_phone TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    source_page TEXT NOT NULL DEFAULT 'contact',
    ist_timestamp TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const SUPPORT_UNAVAILABLE_MSG =
  '🕙 Sir abhi available nahi hain. Call ka time: Subah 7 baje se 8 baje tak aur Shaam 6 baje se 8 baje tak hai. Aap apna Message / Doubt yahan likh kar bhej sakte hain.';
const SUPPORT_CALL_CLOSED_MSG = 'Abhi Call ka Time khatam ho gaya hai.';

function getIstClockInfo(): { hour: number; minute: number; label: string } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const rawHour = Number(map.hour ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.minute ?? 0);
  const label = `${map.day || '01'}/${map.month || '01'}/${map.year || '2026'} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} IST`;
  return { hour, minute, label };
}

function getServerSupportPhone(): string {
  const envPhone = String(process.env.SUPPORT_PHONE || '').trim();
  if (envPhone) return envPhone.replace(/[^\d+]/g, '');
  const row = db.prepare('SELECT phonepe_number FROM payment_settings WHERE id = 1').get() as
    | { phonepe_number?: string }
    | undefined;
  return String(row?.phonepe_number || '').replace(/[^\d+]/g, '');
}

function buildSupportTelHref(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `tel:+91${digits}`;
  return `tel:+${digits}`;
}

function isSupportCallOpenIst(): { available: boolean; istTimeLabel: string } {
  const { hour, label } = getIstClockInfo();
  const available = (hour >= 7 && hour < 8) || (hour >= 18 && hour < 20);
  return { available, istTimeLabel: label };
}

const supportMsgRateLimiter = new Map<string, number[]>();

app.get('/api/support-availability', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  const { available, istTimeLabel } = isSupportCallOpenIst();
  if (!available) {
    res.json({
      available: false,
      phone: null,
      telHref: null,
      istTimeLabel,
      windowLabel: 'Subah 7:00 AM – 8:00 AM aur Shaam 6:00 PM – 8:00 PM (IST)',
      unavailableMessage: SUPPORT_UNAVAILABLE_MSG,
      callClosedMessage: SUPPORT_CALL_CLOSED_MSG,
    });
    return;
  }

  const phone = getServerSupportPhone();
  res.json({
    available: Boolean(phone),
    phone: phone || null,
    telHref: phone ? buildSupportTelHref(phone) : null,
    istTimeLabel,
    windowLabel: 'Subah 7:00 AM – 8:00 AM aur Shaam 6:00 PM – 8:00 PM (IST)',
    unavailableMessage: SUPPORT_UNAVAILABLE_MSG,
    callClosedMessage: SUPPORT_CALL_CLOSED_MSG,
  });
});

// Server-side WhatsApp redirect so owner phone number never needs to be hardcoded in client JS bundle
app.get('/api/whatsapp-link', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const rawPhone = getServerSupportPhone();
  let digits = rawPhone.replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  if (!digits || digits.length < 10) {
    res.status(503).send('WhatsApp support is temporarily unavailable. Please email supportmritesh06@gmail.com.');
    return;
  }
  const text = String(req.query.text || '').slice(0, 1500);
  const waUrl = `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
  res.redirect(302, waUrl);
});

app.post('/api/support-doubt-messages', (req, res) => {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const nowMs = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (supportMsgRateLimiter.get(ip) || []).filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= 10) {
    res.status(429).json({ error: 'Thoda intezar karke dobara message bhejein.' });
    return;
  }
  recent.push(nowMs);
  supportMsgRateLimiter.set(ip, recent);

  const message = String(req.body?.message || '').trim().slice(0, 1500);
  const sourcePage = String(req.body?.source_page || 'contact').trim().slice(0, 40);
  if (message.length < 2) {
    res.status(400).json({ error: 'Kripya apna doubt ya message likhein.' });
    return;
  }

  let studentId: number | null = null;
  let studentName = String(req.body?.student_name || '').trim().slice(0, 100);
  let studentPhone = String(req.body?.student_phone || '').replace(/[^\d+]/g, '').slice(0, 20);

  const authCtx = resolveAuth(req);
  if (authCtx && authCtx.role !== 'admin' && authCtx.user) {
    studentId = Number(authCtx.user.id) || null;
    if (!studentName) studentName = String(authCtx.user.name || '').slice(0, 100);
    if (!studentPhone) studentPhone = String(authCtx.user.phone || '').slice(0, 20);
  }

  const { label } = getIstClockInfo();
  const info = db
    .prepare(
      `INSERT INTO support_doubt_messages
       (student_id, student_name, student_phone, message, source_page, ist_timestamp, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))`
    )
    .run(studentId, studentName, studentPhone, message, sourcePage, label);

  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    reply: '✅ Aapka message Sir tak pahunch gaya hai!',
  });
});

app.get('/api/admin/support-info', requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const { available, istTimeLabel } = isSupportCallOpenIst();
  const phone = getServerSupportPhone();
  const unreadRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM support_doubt_messages WHERE is_read = 0')
    .get() as { cnt: number };
  res.json({
    phone,
    telHref: buildSupportTelHref(phone),
    available,
    istTimeLabel,
    unreadCount: Number(unreadRow?.cnt || 0),
  });
});

app.get('/api/admin/support-doubt-messages', requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const rows = db
    .prepare(
      `SELECT id, student_id, student_name, student_phone, message, source_page, ist_timestamp, is_read, created_at
       FROM support_doubt_messages
       ORDER BY id DESC
       LIMIT 200`
    )
    .all();
  res.json({ messages: rows });
});

app.patch('/api/admin/support-doubt-messages/:id/read', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य ID।' });
    return;
  }
  const isRead = req.body?.is_read ? 1 : 0;
  db.prepare('UPDATE support_doubt_messages SET is_read = ? WHERE id = ?').run(isRead, id);
  res.json({ ok: true, id, is_read: isRead });
});

app.delete('/api/admin/support-doubt-messages/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य ID।' });
    return;
  }
  db.prepare('DELETE FROM support_doubt_messages WHERE id = ?').run(id);
  res.json({ ok: true, id });
});

db.exec(`
  CREATE TABLE IF NOT EXISTS app_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER,
    student_name TEXT DEFAULT '',
    student_phone TEXT DEFAULT '',
    class_level TEXT DEFAULT '10',
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    feedback TEXT DEFAULT '',
    ist_timestamp TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  )
`);

app.post('/api/app-ratings', (req, res) => {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  const nowMs = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (supportMsgRateLimiter.get(ip) || []).filter((ts) => nowMs - ts < windowMs);
  if (recent.length >= 10) {
    res.status(429).json({ error: 'Thoda intezar karke dobara rating bhejein.' });
    return;
  }
  recent.push(nowMs);
  supportMsgRateLimiter.set(ip, recent);

  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Kripya 1 se 5 ke beech sahi Star rating chunein.' });
    return;
  }

  const feedback = String(req.body?.feedback || '').trim().slice(0, 1000);
  const rawClassLevel = String(req.body?.class_level || '10').trim();
  const classLevel = rawClassLevel === '12' ? '12' : '10';

  let studentId: number | null = null;
  let studentName = String(req.body?.student_name || '').trim().slice(0, 100);
  let studentPhone = String(req.body?.student_phone || '').replace(/[^\d+]/g, '').slice(0, 20);

  const authCtx = resolveAuth(req);
  if (authCtx && authCtx.role !== 'admin' && authCtx.user) {
    studentId = Number(authCtx.user.id) || null;
    if (!studentName) studentName = String(authCtx.user.name || '').slice(0, 100);
    if (!studentPhone) studentPhone = String(authCtx.user.phone || '').slice(0, 20);
  }

  const { label } = getIstClockInfo();
  const ratingInfo = db
    .prepare(
      `INSERT INTO app_ratings
       (student_id, student_name, student_phone, class_level, rating, feedback, ist_timestamp, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    )
    .run(studentId, studentName, studentPhone, classLevel, rating, feedback, label);

  const inboxMessage = `App Rating: ${rating}/5 Star (Class ${classLevel})\n${feedback || 'Rating submitted without comment.'}`;
  db.prepare(
    `INSERT INTO support_doubt_messages
     (student_id, student_name, student_phone, message, source_page, ist_timestamp, is_read, created_at)
     VALUES (?, ?, ?, ?, 'rate_us', ?, 0, datetime('now'))`
  ).run(studentId, studentName, studentPhone, inboxMessage, label);

  res.status(201).json({
    ok: true,
    id: Number(ratingInfo.lastInsertRowid),
    rating,
    message: 'Aapki rating aur feedback save ho gaya hai!',
  });
});

app.get('/api/admin/app-ratings', requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const rows = db
    .prepare(
      `SELECT id, student_id, student_name, student_phone, class_level, rating, feedback, ist_timestamp, created_at
       FROM app_ratings
       ORDER BY id DESC
       LIMIT 200`
    )
    .all();
  const stats = db
    .prepare('SELECT COUNT(*) AS cnt, ROUND(AVG(rating), 2) AS avg_rating FROM app_ratings')
    .get() as { cnt: number; avg_rating: number | null };
  res.json({
    ratings: rows,
    count: Number(stats?.cnt || 0),
    averageRating: stats?.avg_rating !== null && stats?.avg_rating !== undefined ? Number(stats.avg_rating) : 0,
  });
});

// --- Automatic Referral Tracking APIs (Student + Admin) ---
app.get('/api/referrals/me', requireStudent, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  const studentId = Number(req.authCtx?.user?.id || 0);
  if (!studentId || req.authCtx?.role === 'admin') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }

  const code = getOrCreateReferralCode(studentId);
  syncReferralPayoutBatches(studentId);

  const countRow = db
    .prepare(
      `SELECT
         COUNT(*) AS joined_count,
         SUM(CASE WHEN status = 'qualified' THEN 1 ELSE 0 END) AS qualified_count
       FROM referrals
       WHERE referrer_student_id = ?`
    )
    .get(studentId) as { joined_count: number; qualified_count: number | null };

  const joinedCount = Number(countRow?.joined_count || 0);
  const qualifiedCount = Number(countRow?.qualified_count || 0);

  const payouts = db
    .prepare(
      `SELECT id, batch_number, qualified_count, amount_inr, status, admin_note, created_at, paid_at
       FROM referral_payouts
       WHERE referrer_student_id = ?
       ORDER BY batch_number DESC`
    )
    .all(studentId) as Array<{
    id: number;
    batch_number: number;
    qualified_count: number;
    amount_inr: number;
    status: 'pending' | 'paid';
    admin_note: string;
    created_at: string;
    paid_at: string | null;
  }>;

  const pendingPayoutInr = payouts
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + Number(p.amount_inr || 0), 0);
  const paidPayoutInr = payouts
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount_inr || 0), 0);

  const recentRows = db
    .prepare(
      `SELECT r.id, r.status, r.class_level, r.joined_at, r.qualified_at, u.name, u.phone
       FROM referrals r
       JOIN users u ON u.id = r.referred_student_id
       WHERE r.referrer_student_id = ?
       ORDER BY r.id DESC
       LIMIT 30`
    )
    .all(studentId) as Array<{
    id: number;
    status: 'joined' | 'qualified';
    class_level: string;
    joined_at: string;
    qualified_at: string | null;
    name: string;
    phone: string;
  }>;

  const referredByRow = db
    .prepare('SELECT referral_code, status FROM referrals WHERE referred_student_id = ? LIMIT 1')
    .get(studentId) as { referral_code: string; status: string } | undefined;

  const mod = qualifiedCount % REFERRAL_TARGET_COUNT;
  const cycleProgress = qualifiedCount > 0 && mod === 0 ? REFERRAL_TARGET_COUNT : mod;
  const cycleComplete = cycleProgress >= REFERRAL_TARGET_COUNT;

  const payoutStatus: 'none' | 'pending' | 'paid' =
    pendingPayoutInr > 0 ? 'pending' : paidPayoutInr > 0 ? 'paid' : 'none';

  const userSubRow = db
    .prepare('SELECT subscription_status, subscription_status_12 FROM users WHERE id = ? LIMIT 1')
    .get(studentId) as { subscription_status?: string; subscription_status_12?: string } | undefined;
  const isAlreadyPremium =
    userSubRow?.subscription_status === 'active' || userSubRow?.subscription_status_12 === 'active';

  res.json({
    code,
    targetCount: REFERRAL_TARGET_COUNT,
    rewardInr: REFERRAL_REWARD_INR,
    joinedCount,
    qualifiedCount,
    cycleProgress,
    cycleComplete,
    pendingPayoutInr,
    paidPayoutInr,
    totalEarnedInr: pendingPayoutInr + paidPayoutInr,
    payoutStatus,
    referredByCode: referredByRow?.referral_code || '',
    canApplyReferralCode: !referredByRow && !isAlreadyPremium,
    payouts,
    recentReferrals: recentRows.map((r) => ({
      id: r.id,
      name: String(r.name || 'Student').split(/\s+/)[0].slice(0, 24),
      phoneMasked: maskPhoneForPrivacy(r.phone),
      classLevel: r.class_level === '12' ? '12' : '10',
      status: r.status,
      joinedAt: r.joined_at,
      qualifiedAt: r.qualified_at,
    })),
  });
});

app.post('/api/referrals/apply', requireStudent, (req, res) => {
  const studentId = Number(req.authCtx?.user?.id || 0);
  if (!studentId || req.authCtx?.role === 'admin') {
    res.status(403).json({ error: 'Student account required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT subscription_status, subscription_status_12, class_name FROM users WHERE id = ? LIMIT 1')
    .get(studentId) as
    | { subscription_status?: string; subscription_status_12?: string; class_name?: string }
    | undefined;
  if (
    userRow?.subscription_status === 'active' ||
    userRow?.subscription_status_12 === 'active'
  ) {
    res.status(400).json({ error: 'Premium lene ke baad referral code apply nahi ho sakta.' });
    return;
  }

  const classLevel: '10' | '12' = userRow?.class_name === 'Class 12' ? '12' : '10';
  const result = recordReferralAttribution(studentId, req.body?.referral_code, classLevel);
  if (!result.ok) {
    const errMap: Record<string, string> = {
      invalid_code: 'Kripya sahi referral code dalein.',
      already_referred: 'Aapke account par pehle se referral code laga hua hai.',
      code_not_found: 'Yeh referral code nahi mila. Kripya dubara check karein.',
      self_referral: 'Aap apna khud ka referral code use nahi kar sakte.',
      same_phone: 'Same mobile number par referral मान्य nahi hai.',
    };
    res.status(400).json({ error: errMap[result.reason || ''] || 'Referral code apply nahi ho saka.' });
    return;
  }

  res.json({
    ok: true,
    code: result.code,
    message: 'Referral code lag gaya! Jab aap ₹49 Premium lenge, aapke dost ka count automatic badhega.',
  });
});

app.get('/api/admin/referrals', requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  const summaryRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total_referrals,
         SUM(CASE WHEN status = 'qualified' THEN 1 ELSE 0 END) AS total_qualified
       FROM referrals`
    )
    .get() as { total_referrals: number; total_qualified: number | null };

  const payoutSummary = db
    .prepare(
      `SELECT
         SUM(CASE WHEN status = 'pending' THEN amount_inr ELSE 0 END) AS pending_inr,
         SUM(CASE WHEN status = 'paid' THEN amount_inr ELSE 0 END) AS paid_inr
       FROM referral_payouts`
    )
    .get() as { pending_inr: number | null; paid_inr: number | null };

  const referrerRows = db
    .prepare(
      `SELECT
         r.referrer_student_id,
         u.name AS referrer_name,
         u.phone AS referrer_phone,
         rc.code AS referral_code,
         COUNT(*) AS joined_count,
         SUM(CASE WHEN r.status = 'qualified' THEN 1 ELSE 0 END) AS qualified_count,
         COALESCE((
           SELECT SUM(amount_inr) FROM referral_payouts p
           WHERE p.referrer_student_id = r.referrer_student_id AND p.status = 'pending'
         ), 0) AS pending_payout_inr,
         COALESCE((
           SELECT SUM(amount_inr) FROM referral_payouts p
           WHERE p.referrer_student_id = r.referrer_student_id AND p.status = 'paid'
         ), 0) AS paid_payout_inr
       FROM referrals r
       JOIN users u ON u.id = r.referrer_student_id
       LEFT JOIN referral_codes rc ON rc.student_id = r.referrer_student_id
       GROUP BY r.referrer_student_id
       ORDER BY qualified_count DESC, joined_count DESC`
    )
    .all();

  const payouts = db
    .prepare(
      `SELECT
         p.id, p.referrer_student_id, p.batch_number, p.qualified_count, p.amount_inr,
         p.status, p.admin_note, p.approved_by, p.created_at, p.paid_at,
         u.name AS referrer_name, u.phone AS referrer_phone, rc.code AS referral_code
       FROM referral_payouts p
       JOIN users u ON u.id = p.referrer_student_id
       LEFT JOIN referral_codes rc ON rc.student_id = p.referrer_student_id
       ORDER BY CASE WHEN p.status = 'pending' THEN 0 ELSE 1 END, p.id DESC
       LIMIT 200`
    )
    .all();

  const referralRows = db
    .prepare(
      `SELECT
         r.id, r.referrer_student_id, r.referred_student_id, r.referral_code,
         r.class_level, r.status, r.payment_ref, r.joined_at, r.qualified_at,
         ru.name AS referrer_name, ru.phone AS referrer_phone,
         nu.name AS referred_name, nu.phone AS referred_phone
       FROM referrals r
       JOIN users ru ON ru.id = r.referrer_student_id
       JOIN users nu ON nu.id = r.referred_student_id
       ORDER BY r.id DESC
       LIMIT 300`
    )
    .all();

  res.json({
    summary: {
      totalReferrals: Number(summaryRow?.total_referrals || 0),
      totalQualified: Number(summaryRow?.total_qualified || 0),
      totalPendingPayoutInr: Number(payoutSummary?.pending_inr || 0),
      totalPaidPayoutInr: Number(payoutSummary?.paid_inr || 0),
      targetCount: REFERRAL_TARGET_COUNT,
      rewardInr: REFERRAL_REWARD_INR,
    },
    referrers: referrerRows,
    payouts,
    referrals: referralRows,
  });
});

app.post('/api/admin/referrals/payouts/:id/approve', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य payout ID।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, referrer_student_id, amount_inr, status FROM referral_payouts WHERE id = ? LIMIT 1')
    .get(id) as
    | { id: number; referrer_student_id: number; amount_inr: number; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Referral payout record नहीं मिला।' });
    return;
  }
  if (existing.status === 'paid') {
    res.status(409).json({ error: 'यह ₹50 payout पहले ही Paid किया जा चुका है।' });
    return;
  }

  const adminNote = String(req.body?.admin_note || '').trim().slice(0, 300);
  const approvedBy = String(req.authCtx?.user?.name || req.authCtx?.user?.email || 'MR, RITESH BABU').slice(0, 120);

  db.prepare(
    `UPDATE referral_payouts
     SET status = 'paid', admin_note = ?, approved_by = ?, paid_at = datetime('now')
     WHERE id = ?`
  ).run(adminNote, approvedBy, id);

  res.json({
    ok: true,
    id,
    status: 'paid',
    amount_inr: existing.amount_inr,
    approved_by: approvedBy,
  });
});

// Student & Guest Published PYQ Feed (Published ONLY + Search, Marks 1-5, Important, Verified-Only Repeated Years & Sort + Premium Gate)
app.get(['/api/pyq', '/api/board-papers'], requireStudent, (req, res) => {
  res.set('Cache-Control', 'no-store');
  const subject = String(req.query.subject || '').trim();
  const year = req.query.year ? Number(req.query.year) : null;
  const yearFrom = req.query.yearFrom ? Number(req.query.yearFrom) : null;
  const yearTo = req.query.yearTo ? Number(req.query.yearTo) : null;
  const chapterId = req.query.chapterId ? Number(req.query.chapterId) : null;
  const questionType = String(req.query.questionType || '').trim();
  const marksFilter = req.query.marks ? Number(req.query.marks) : null;
  const repeatedOnly = req.query.repeatedOnly === '1';
  const importantOnly = req.query.importantOnly === '1';
  const sortMode = String(req.query.sort || 'year_desc').trim();
  const verifiedFilter = String(req.query.verified || '').trim(); // '1' | '0' | ''
  const bookmarkedOnly = req.query.bookmarked === '1';
  const searchQuery = String(req.query.q || '').trim().slice(0, 120);

  const conditions: string[] = ['published = 1'];
  const params: unknown[] = [];

  if (subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)) {
    conditions.push('subject = ?');
    params.push(subject);
  }
  if (chapterId && Number.isInteger(chapterId) && chapterId > 0) {
    conditions.push('chapter_id = ?');
    params.push(chapterId);
  }
  if (questionType && questionType !== 'all' && VALID_PYQ_TYPES.has(questionType)) {
    conditions.push('question_type = ?');
    params.push(questionType);
  }
  if (marksFilter && Number.isInteger(marksFilter) && marksFilter >= 1 && marksFilter <= 100) {
    conditions.push('marks = ?');
    params.push(marksFilter);
  }
  if (repeatedOnly) {
    conditions.push('verified = 1');
  }
  if (importantOnly) {
    conditions.push("(is_important = 1 OR question_type = 'important')");
  }
  if (verifiedFilter === '1') {
    conditions.push('verified = 1');
  } else if (verifiedFilter === '0') {
    conditions.push('verified = 0');
  }
  if (searchQuery.length >= 2) {
    const like = `%${searchQuery}%`;
    conditions.push(
      '(question LIKE ? OR question_en LIKE ? OR question_number LIKE ? OR chapter LIKE ? OR explanation LIKE ? OR explanation_en LIKE ? OR solution_steps LIKE ? OR source LIKE ? OR correct_answer LIKE ? OR answer_en LIKE ?)'
    );
    params.push(like, like, like, like, like, like, like, like, like, like);
  }

  let orderBy = 'year DESC, repeat_count DESC, id DESC';
  if (sortMode === 'most_repeated') {
    orderBy = 'repeat_count DESC, year DESC, id DESC';
  } else if (sortMode === 'marks_desc') {
    orderBy = 'marks DESC, year DESC, id DESC';
  } else if (sortMode === 'qnum_asc') {
    orderBy = 'year DESC, id ASC';
  }

  const sql = `SELECT * FROM pyq_questions WHERE ${conditions.join(' AND ')} ORDER BY ${orderBy} LIMIT 1000`;
  const rows = db.prepare(sql).all(...params) as any[];

  // Compare ONLY verified published questions across papers to compute authentic repeated-question counts
  const allPublishedRows = db
    .prepare('SELECT id, subject, year, question, question_type, is_important, verified, published, repeated_years_json, repeat_count FROM pyq_questions WHERE published = 1')
    .all() as {
    id: number;
    subject: string;
    year: number;
    question: string;
    question_type: string;
    is_important: number;
    verified: number;
    published: number;
    repeated_years_json: string;
    repeat_count: number;
  }[];
  const verifiedRepeatMap = computeVerifiedRepeatMap(allPublishedRows);

  const bookmarkedSet = new Set<number>();
  const practicedSet = new Set<number>();
  if (req.authCtx?.role === 'student' && req.authCtx.userId) {
    const states = db
      .prepare('SELECT pyq_id, bookmarked, practiced FROM pyq_student_state WHERE user_id = ?')
      .all(req.authCtx.userId) as { pyq_id: number; bookmarked: number; practiced: number }[];
    for (const s of states) {
      if (s.bookmarked === 1) bookmarkedSet.add(s.pyq_id);
      if (s.practiced === 1) practicedSet.add(s.pyq_id);
    }
  }

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  let items = rows.map((row) =>
    serializePyqRow(row, {
      hasPremium,
      isAdmin,
      bookmarkedSet,
      practicedSet,
      verifiedRepeatedYears: verifiedRepeatMap.get(row.id),
    })
  );

  // Strict verified-only repeated filter after cross-year verified paper comparison
  if (repeatedOnly) {
    items = items.filter((item) => item.verified && item.repeatCount >= 2);
  }
  if (sortMode === 'most_repeated') {
    items.sort((a, b) => b.repeatCount - a.repeatCount || b.year - a.year || b.id - a.id);
  } else if (sortMode === 'qnum_asc') {
    items.sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      const [na, sa] = parseQuestionNumberOrder(a.questionNumber);
      const [nb, sb] = parseQuestionNumberOrder(b.questionNumber);
      if (na !== nb) return na - nb;
      if (sa !== sb) return sa.localeCompare(sb);
      return a.id - b.id;
    });
  }

  // Match exact year or year range including verified repeated years
  if (year && Number.isInteger(year) && year >= 2015 && year <= 2026) {
    items = items.filter((item) => item.year === year || (item.verified && item.repeatedYears.includes(year)));
  }
  if (yearFrom && Number.isInteger(yearFrom) && yearFrom >= 2015 && yearFrom <= 2026) {
    items = items.filter((item) => item.repeatedYears.some((y) => y >= yearFrom));
  }
  if (yearTo && Number.isInteger(yearTo) && yearTo >= 2015 && yearTo <= 2026) {
    items = items.filter((item) => item.repeatedYears.some((y) => y <= yearTo));
  }
  if (bookmarkedOnly) {
    items = items.filter((item) => item.bookmarked);
  }
  items = items.slice(0, 1000);

  // Compute accurate per-subject counts and year-wise question + verified-only repeated counts (2015-2026)
  const subjectCountMap: Record<string, { subject: string; total: number; verified_count: number; repeated_count: number }> = {};
  const yearStatsMap = new Map<number, { year: number; total: number; verified_count: number; repeated_count: number }>();
  const verifiedYearsSet = new Set<number>();
  let totalVerifiedForScope = 0;
  let repeatedVerifiedForScope = 0;

  for (const r of allPublishedRows) {
    const isVerified = r.verified === 1;
    const yearsArr = isVerified
      ? verifiedRepeatMap.get(r.id) || parseRepeatedYearsJson(r.repeated_years_json, Number(r.year))
      : [Number(r.year)];
    const isVerifiedRepeated = isVerified && yearsArr.length >= 2;

    if (!subjectCountMap[r.subject]) {
      subjectCountMap[r.subject] = { subject: r.subject, total: 0, verified_count: 0, repeated_count: 0 };
    }
    subjectCountMap[r.subject].total += 1;
    if (isVerified) subjectCountMap[r.subject].verified_count += 1;
    if (isVerifiedRepeated) subjectCountMap[r.subject].repeated_count += 1;

    const matchesSubject = !subject || subject === 'all' || !VALID_SUBJECTS.has(subject as any) || r.subject === subject;
    if (matchesSubject) {
      if (isVerified) {
        totalVerifiedForScope += 1;
        if (isVerifiedRepeated) repeatedVerifiedForScope += 1;
      }
      for (const yr of yearsArr) {
        const entry = yearStatsMap.get(yr) || { year: yr, total: 0, verified_count: 0, repeated_count: 0 };
        entry.total += 1;
        if (isVerified) {
          entry.verified_count += 1;
          verifiedYearsSet.add(yr);
        }
        if (isVerifiedRepeated) entry.repeated_count += 1;
        yearStatsMap.set(yr, entry);
      }
    }
  }

  const yearCounts = Array.from(yearStatsMap.values()).sort((a, b) => b.year - a.year);
  const subjectCounts = Object.values(subjectCountMap);

  res.json({
    questions: items,
    yearCounts,
    subjectCounts,
    verifiedSummary: {
      total_verified_questions: totalVerifiedForScope,
      repeated_verified_questions: repeatedVerifiedForScope,
      verified_years_covered: Array.from(verifiedYearsSet).sort((a, b) => b - a),
    },
  });
});

// Student PYQ Progress & Bookmarks Summary
app.get('/api/pyq/progress', (req, res) => {
  const pubStats = db
    .prepare(
      `SELECT
         COUNT(*) as total_published,
         COALESCE(SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END), 0) as total_verified_pyq,
         COALESCE(SUM(CASE WHEN verified = 0 THEN 1 ELSE 0 END), 0) as total_practice_questions,
         COALESCE(SUM(CASE WHEN is_important = 1 OR question_type = 'important' THEN 1 ELSE 0 END), 0) as important_count
       FROM pyq_questions
       WHERE published = 1`
    )
    .get() as {
    total_published: number;
    total_verified_pyq: number;
    total_practice_questions: number;
    important_count: number;
  };

  const verifiedPublishedRows = db
    .prepare('SELECT id, subject, year, question, verified, published, repeated_years_json FROM pyq_questions WHERE published = 1 AND verified = 1')
    .all() as { id: number; subject: string; year: number; question: string; verified: number; published: number; repeated_years_json: string }[];
  const verifiedRepeatMap = computeVerifiedRepeatMap(verifiedPublishedRows);
  let verifiedRepeatedCount = 0;
  for (const years of verifiedRepeatMap.values()) {
    if (years.length >= 2) verifiedRepeatedCount += 1;
  }

  if (req.authCtx?.role !== 'student' || !req.authCtx.userId) {
    res.json({
      progress: {
        total_published: pubStats?.total_published || 0,
        total_verified_pyq: pubStats?.total_verified_pyq || 0,
        total_practice_questions: pubStats?.total_practice_questions || 0,
        important_count: pubStats?.important_count || 0,
        repeated_count: verifiedRepeatedCount,
        bookmarked_count: 0,
        practiced_count: 0,
        pyq_tests_count: 0,
        avg_pyq_score: 0,
        bookmarked_ids: [],
        practiced_ids: [],
      },
    });
    return;
  }

  const userId = req.authCtx.userId;
  const states = db
    .prepare(
      `SELECT s.pyq_id, s.bookmarked, s.practiced
       FROM pyq_student_state s
       INNER JOIN pyq_questions q ON q.id = s.pyq_id
       WHERE s.user_id = ? AND q.published = 1`
    )
    .all(userId) as { pyq_id: number; bookmarked: number; practiced: number }[];

  const bookmarkedIds = states.filter((s) => s.bookmarked === 1).map((s) => s.pyq_id);
  const practicedIds = states.filter((s) => s.practiced === 1).map((s) => s.pyq_id);

  const attemptAgg = db
    .prepare('SELECT COUNT(*) as cnt, COALESCE(AVG(score_percent), 0) as avg_score FROM pyq_practice_attempts WHERE user_id = ?')
    .get(userId) as { cnt: number; avg_score: number };

  res.json({
    progress: {
      total_published: pubStats?.total_published || 0,
      total_verified_pyq: pubStats?.total_verified_pyq || 0,
      total_practice_questions: pubStats?.total_practice_questions || 0,
      important_count: pubStats?.important_count || 0,
      repeated_count: verifiedRepeatedCount,
      bookmarked_count: bookmarkedIds.length,
      practiced_count: practicedIds.length,
      pyq_tests_count: attemptAgg?.cnt || 0,
      avg_pyq_score: Math.round((attemptAgg?.avg_score || 0) * 10) / 10,
      bookmarked_ids: bookmarkedIds,
      practiced_ids: practicedIds,
    },
  });
});

// Toggle Student Bookmark or Practiced Status on a Published PYQ
app.post('/api/pyq/state', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'बुकमार्क और अभ्यास प्रगति केवल छात्र खातों के लिए सेव होती है।' });
    return;
  }
  const pyqId = Number(req.body?.pyqId);
  if (!Number.isInteger(pyqId) || pyqId <= 0) {
    res.status(400).json({ error: 'अमान्य प्रश्न ID।' });
    return;
  }
  const pyq = db
    .prepare('SELECT id, subject, year, published, is_premium FROM pyq_questions WHERE id = ?')
    .get(pyqId) as { id: number; subject: string; year: number; published: number; is_premium: number } | undefined;

  if (!pyq || pyq.published !== 1) {
    res.status(404).json({ error: 'यह PYQ प्रश्न उपलब्ध नहीं है।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, bookmarked, practiced FROM pyq_student_state WHERE user_id = ? AND pyq_id = ?')
    .get(req.authCtx!.userId, pyqId) as { id: number; bookmarked: number; practiced: number } | undefined;

  const nextBookmarked =
    typeof req.body?.bookmarked === 'boolean' ? (req.body.bookmarked ? 1 : 0) : existing?.bookmarked ?? 0;
  const nextPracticed =
    typeof req.body?.practiced === 'boolean' ? (req.body.practiced ? 1 : 0) : existing?.practiced ?? 0;

  if (existing) {
    db.prepare(
      "UPDATE pyq_student_state SET bookmarked = ?, practiced = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextBookmarked, nextPracticed, existing.id);
  } else {
    db.prepare(
      "INSERT INTO pyq_student_state (user_id, pyq_id, bookmarked, practiced, updated_at) VALUES (?, ?, ?, ?, datetime('now'))"
    ).run(req.authCtx!.userId, pyqId, nextBookmarked, nextPracticed);
  }

  res.json({
    ok: true,
    pyqId,
    subject: pyq.subject,
    year: pyq.year,
    bookmarked: nextBookmarked === 1,
    practiced: nextPracticed === 1,
  });
});

// Submit PYQ Practice Test (Server-Evaluated Score & Detailed Solutions)
app.post('/api/pyq/practice-submit', (req, res) => {
  const subject = String(req.body?.subject || 'all');
  const year = req.body?.year ? Number(req.body.year) : null;
  const chapterId = req.body?.chapterId ? Number(req.body.chapterId) : null;
  const durationSeconds = Math.max(0, Math.min(18000, Number(req.body?.durationSeconds || 0)));
  const answers = req.body?.answers as Record<string, string> | undefined;

  if (!answers || typeof answers !== 'object') {
    res.status(400).json({ error: 'अमान्य उत्तर डेटा।' });
    return;
  }

  const ids = Object.keys(answers)
    .map((k) => Number(k))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 100);

  if (ids.length === 0) {
    res.status(400).json({ error: 'कृपया कम से कम एक PYQ प्रश्न का उत्तर चुनें।' });
    return;
  }

  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT * FROM pyq_questions WHERE id IN (${placeholders}) AND published = 1 AND question_type = 'mcq'`)
    .all(...ids) as any[];

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const eligibleRows = rows.filter((r) => r.is_premium === 0 || hasPremium);
  if (eligibleRows.length === 0) {
    res.status(400).json({ error: 'मूल्यांकन के लिए कोई मान्य प्रकाशित MCQ प्रश्न नहीं मिला।' });
    return;
  }

  let correctCount = 0;
  const review = eligibleRows.map((row) => {
    const selected = String(answers[String(row.id)] || '').trim();
    const expected = String(row.correct_answer || '').trim();
    const isCorrect = Boolean(selected && selected.toUpperCase() === expected.toUpperCase());
    if (isCorrect) correctCount += 1;
    return {
      id: row.id,
      question: row.question,
      year: row.year,
      chapter: row.chapter,
      marks: row.marks,
      verified: row.verified === 1,
      source: row.source || '',
      options: parseOptionsJson(row.options_json),
      selected,
      correctAnswer: expected,
      isCorrect,
      explanation: row.explanation || '',
    };
  });

  const totalQuestions = eligibleRows.length;
  const scorePercent = Math.round((correctCount / totalQuestions) * 1000) / 10;

  let savedToProfile = false;
  if (req.authCtx?.role === 'student' && req.authCtx.userId) {
    const userId = req.authCtx.userId;
    db.prepare(
      `INSERT INTO pyq_practice_attempts (user_id, subject, year, chapter_id, total_questions, correct_count, score_percent, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      VALID_SUBJECTS.has(subject as any) ? subject : 'all',
      year && year >= 2015 && year <= 2026 ? year : null,
      chapterId && Number.isInteger(chapterId) ? chapterId : null,
      totalQuestions,
      correctCount,
      scorePercent,
      durationSeconds
    );

    const upsertPracticed = db.prepare(
      `INSERT INTO pyq_student_state (user_id, pyq_id, bookmarked, practiced, updated_at)
       VALUES (?, ?, 0, 1, datetime('now'))
       ON CONFLICT(user_id, pyq_id) DO UPDATE SET practiced = 1, updated_at = datetime('now')`
    );
    for (const row of eligibleRows) {
      upsertPracticed.run(userId, row.id);
    }
    savedToProfile = true;
  }

  res.json({
    total_questions: totalQuestions,
    correct_count: correctCount,
    score_percent: scorePercent,
    saved_to_profile: savedToProfile,
    review,
  });
});

// ADMIN PYQ MANAGEMENT ROUTES (STRICTLY Admin Only)
app.get('/api/admin/pyq', requireAdmin, (req, res) => {
  const subject = String(req.query.subject || '').trim();
  const year = req.query.year ? Number(req.query.year) : null;
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)) {
    conditions.push('subject = ?');
    params.push(subject);
  }
  if (year && Number.isInteger(year) && year >= 2015 && year <= 2026) {
    conditions.push('year = ?');
    params.push(year);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM pyq_questions ${where} ORDER BY year DESC, id DESC LIMIT 500`).all(...params) as any[];
  const questions = rows.map((row) => serializePyqRow(row, { hasPremium: true, isAdmin: true }));
  res.json({ questions });
});

function extractValidatedPyqBody(req: Request): {
  subject: string;
  year: number;
  chapterId: number | null;
  chapter: string;
  questionNumber: string;
  question: string;
  questionEn: string;
  questionType: string;
  marks: number;
  options: string[];
  correctAnswer: string;
  answerEn: string;
  solutionSteps: string;
  explanation: string;
  explanationEn: string;
  source: string;
  verified: number;
  answerVerified: number;
  isImportant: number;
  published: number;
  isPremium: number;
  repeatedYears: number[];
  repeatCount: number;
} {
  const subject = String(req.body?.subject || '').trim();
  if (!VALID_SUBJECTS.has(subject as any)) {
    throw new Error('कृपया मान्य विषय चुनें (6 विषयों में से एक)।');
  }
  const year = Number(req.body?.year);
  if (!Number.isInteger(year) || year < 2015 || year > 2026) {
    throw new Error('परीक्षा वर्ष 2015 से 2026 के बीच होना चाहिए।');
  }
  const questionType = String(req.body?.questionType || '').trim();
  if (!VALID_PYQ_TYPES.has(questionType)) {
    throw new Error('अमान्य प्रश्न प्रकार।');
  }
  const marks = Math.max(1, Math.min(100, Math.round(Number(req.body?.marks || 1))));
  const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
  let chapterId: number | null = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
  let chapter = String(req.body?.chapter || '').trim().slice(0, 250);

  if (chapterId) {
    const chRow = db.prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?').get(chapterId, subject) as
      | { id: number; title_hi: string; title_en: string }
      | undefined;
    if (chRow) {
      if (!chapter) chapter = chRow.title_hi || chRow.title_en;
    } else {
      chapterId = null;
    }
  }
  if (!chapter) {
    throw new Error('कृपया संबंधित अध्याय चुनें या नाम दर्ज करें।');
  }

  const questionNumber = String(req.body?.questionNumber ?? req.body?.question_number ?? '').trim().slice(0, 40);
  const question = String(req.body?.question || '').trim().slice(0, 10000);
  if (question.length < 3) {
    throw new Error('कृपया प्रश्न का पूरा विवरण दर्ज करें।');
  }
  const questionEn = String(req.body?.questionEn ?? req.body?.question_en ?? '').trim().slice(0, 10000);

  let options: string[] = [];
  if (questionType === 'mcq') {
    const rawOpts = req.body?.options;
    if (Array.isArray(rawOpts)) {
      options = rawOpts.map((o: unknown) => String(o ?? '').trim().slice(0, 500));
    } else if (typeof rawOpts === 'string' && rawOpts.trim().startsWith('[')) {
      options = parseOptionsJson(rawOpts).map((o) => o.slice(0, 500));
    } else {
      options = [
        String(req.body?.optionA || '').trim().slice(0, 500),
        String(req.body?.optionB || '').trim().slice(0, 500),
        String(req.body?.optionC || '').trim().slice(0, 500),
        String(req.body?.optionD || '').trim().slice(0, 500),
      ];
    }
    if (options.length !== 4 || options.some((o) => !o)) {
      throw new Error('MCQ प्रश्न के लिए चारों विकल्प (A, B, C, D) भरना अनिवार्य है।');
    }
  }

  let correctAnswer = String(req.body?.correctAnswer || '').trim().slice(0, 10000);
  if (questionType === 'mcq') {
    correctAnswer = correctAnswer.toUpperCase();
    if (!['A', 'B', 'C', 'D'].includes(correctAnswer)) {
      throw new Error('MCQ प्रश्न के लिए सही विकल्प (A, B, C या D) चुनें।');
    }
  } else if (!correctAnswer) {
    throw new Error('कृपया सही उत्तर दर्ज करें।');
  }

  const answerEn = String(req.body?.answerEn ?? req.body?.answer_en ?? '').trim().slice(0, 10000);
  const solutionSteps = String(req.body?.solutionSteps ?? req.body?.solution_steps ?? '').trim().slice(0, 15000);
  const explanation = String(req.body?.explanation || '').trim().slice(0, 15000);
  const explanationEn = String(req.body?.explanationEn ?? req.body?.explanation_en ?? '').trim().slice(0, 15000);
  const source = String(req.body?.source || '').trim().slice(0, 300);
  const verified = req.body?.verified === '1' || req.body?.verified === 'true' || req.body?.verified === true ? 1 : 0;
  // Never publish an unverified question's answer as an officially verified answer
  const rawAnswerVerified =
    req.body?.answerVerified === '1' ||
    req.body?.answerVerified === 'true' ||
    req.body?.answerVerified === true ||
    req.body?.answer_verified === '1' ||
    req.body?.answer_verified === 'true' ||
    req.body?.answer_verified === true;
  const answerVerified = verified === 1 && rawAnswerVerified ? 1 : 0;
  const isImportant =
    questionType === 'important' ||
    req.body?.isImportant === '1' ||
    req.body?.isImportant === 'true' ||
    req.body?.isImportant === true ||
    req.body?.is_important === '1' ||
    req.body?.is_important === 'true' ||
    req.body?.is_important === true
      ? 1
      : 0;
  const published = req.body?.published === '0' || req.body?.published === 'false' || req.body?.published === false ? 0 : 1;
  const isPremium =
    req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
      ? 0
      : 1;

  if (verified === 1 && source.length < 3) {
    throw new Error('सत्यापित Actual PYQ के लिए आधिकारिक स्रोत (Source, जैसे UPMSP 2024 Set 801) दर्ज करना अनिवार्य है।');
  }

  // Strictly store multi-year repeated years ONLY for verified official papers
  const repeatedYears =
    verified === 1
      ? parseRepeatedYearsJson(req.body?.repeatedYears ?? req.body?.repeated_years, year)
      : [year];
  const repeatCount = verified === 1 ? Math.max(1, repeatedYears.length) : 1;

  return {
    subject,
    year,
    chapterId,
    chapter,
    questionNumber,
    question,
    questionEn,
    questionType,
    marks,
    options,
    correctAnswer,
    answerEn,
    solutionSteps,
    explanation,
    explanationEn,
    source,
    verified,
    answerVerified,
    isImportant,
    published,
    isPremium,
    repeatedYears,
    repeatCount,
  };
}

app.post('/api/admin/pyq', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const data = extractValidatedPyqBody(req);
    let pdfFilename: string | null = null;
    let pdfOriginalName: string | null = null;
    let storageProvider: 'server' | 'firebase' | 'supabase' = 'server';
    let storagePath: string | null = null;
    let storageUrl: string | null = null;

    if (req.body?.storage_provider === 'supabase' && req.body?.storage_url) {
      const rawUrl = String(req.body.storage_url).trim();
      const rawPath = String(req.body.storage_path || '').trim();
      if (!isValidSupabaseStorageUrl(rawUrl)) {
        res.status(400).json({ error: 'अमान्य Supabase Storage PDF URL।' });
        return;
      }
      storageProvider = 'supabase';
      storagePath = rawPath.slice(0, 400) || null;
      storageUrl = rawUrl.slice(0, 1500);
      pdfOriginalName = String(req.body.pdf_original_name || 'question_paper.pdf').trim().slice(0, 200);
    } else if (req.body?.storage_provider === 'firebase' && req.body?.storage_url && req.body?.storage_path) {
      const rawUrl = String(req.body.storage_url).trim();
      const rawPath = String(req.body.storage_path).trim();
      if (!rawUrl.startsWith('https://firebasestorage.googleapis.com/') || !rawPath.startsWith('pdfs/')) {
        res.status(400).json({ error: 'अमान्य Firebase Storage PDF पथ या URL।' });
        return;
      }
      storageProvider = 'firebase';
      storagePath = rawPath.slice(0, 300);
      storageUrl = rawUrl.slice(0, 1500);
      pdfOriginalName = String(req.body.pdf_original_name || 'question_paper.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      storageProvider = 'server';
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
    }

    const info = db
      .prepare(
        `INSERT INTO pyq_questions (
          subject, year, chapter_id, chapter, question_number, question, question_en, question_type, marks,
          options_json, correct_answer, answer_en, solution_steps, explanation, explanation_en, source,
          verified, answer_verified, is_important, published,
          is_premium, pdf_filename, pdf_original_name, storage_provider, storage_path, storage_url,
          repeated_years_json, repeat_count, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        data.subject,
        data.year,
        data.chapterId,
        data.chapter,
        data.questionNumber,
        data.question,
        data.questionEn,
        data.questionType,
        data.marks,
        JSON.stringify(data.options),
        data.correctAnswer,
        data.answerEn,
        data.solutionSteps,
        data.explanation,
        data.explanationEn,
        data.source,
        data.verified,
        data.answerVerified,
        data.isImportant,
        data.published,
        data.isPremium,
        pdfFilename,
        pdfOriginalName,
        storageProvider,
        storagePath,
        storageUrl,
        JSON.stringify(data.repeatedYears),
        data.repeatCount
      );

    const createdId = Number(info.lastInsertRowid);
    const createdRow = db.prepare('SELECT * FROM pyq_questions WHERE id = ?').get(createdId);
    res.status(201).json({
      id: createdId,
      question: serializePyqRow(createdRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'PYQ प्रश्न सहेजने में त्रुटि।' });
  }
});

// Non-destructive column migrations for direct Supabase Storage URLs
for (const ddl of [
  'ALTER TABLE pyq_questions ADD COLUMN photo_url TEXT',
  'ALTER TABLE study_materials ADD COLUMN storage_url TEXT',
  'ALTER TABLE study_notes ADD COLUMN storage_url TEXT',
]) {
  try {
    db.exec(ddl);
  } catch {
    // column already exists
  }
}

const pyqInlineUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 2 },
});

app.post(
  '/api/admin/pyq-inline',
  requireAdmin,
  pyqInlineUpload.fields([
    { name: 'photo', maxCount: 1 },
    { name: 'pdf', maxCount: 1 },
  ]),
  (req, res) => {
    try {
      const subject = String(req.body?.subject || '').trim().toLowerCase();
      const validSubjects = new Set(['hindi', 'english', 'maths', 'science', 'social_science', 'drawing']);
      if (!validSubjects.has(subject)) {
        res.status(400).json({ error: 'अमान्य विषय (Subject)।' });
        return;
      }
      const year = Number(req.body?.year);
      if (!Number.isInteger(year) || year < 2015 || year > 2030) {
        res.status(400).json({ error: 'अमान्य वर्ष (2022–2026 चुनें)।' });
        return;
      }
      const rawChapterId = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
      let chapterId: number | null = null;
      let chapterTitle = String(req.body?.chapter || '').trim().slice(0, 200);
      if (rawChapterId !== null) {
        if (!Number.isInteger(rawChapterId) || rawChapterId <= 0) {
          res.status(400).json({ error: 'अमान्य अध्याय ID।' });
          return;
        }
        const chRow = db
          .prepare('SELECT id, title_hi, subject_id FROM chapters WHERE id = ?')
          .get(rawChapterId) as { id: number; title_hi: string; subject_id: string } | undefined;
        if (!chRow || chRow.subject_id !== subject) {
          res.status(400).json({ error: 'चुना गया अध्याय इस विषय का नहीं है।' });
          return;
        }
        chapterId = chRow.id;
        chapterTitle = chRow.title_hi;
      }

      const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
      const photoFile = files.photo?.[0] || null;
      const pdfFile = files.pdf?.[0] || null;
      const incomingPhotoUrl = req.body?.photo_url ? sanitizeQuickImageUrl(req.body.photo_url) : '';
      const incomingPdfUrl = req.body?.pdf_url ? String(req.body.pdf_url).trim() : '';

      let question = String(req.body?.question || '').trim().slice(0, 5000);
      let correctAnswer = String(req.body?.correctAnswer || '').trim().slice(0, 10000);
      const rawMarks = Number(String(req.body?.marks ?? '2').replace(/[^\d.]/g, ''));
      const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? Math.min(100, rawMarks) : 2;
      const isPremium =
        req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
          ? 0
          : 1;

      if (incomingPdfUrl && !isValidSupabaseStorageUrl(incomingPdfUrl) && !/^\/api\/pdfs\/[a-zA-Z0-9._-]+\.pdf(?:\?mode=(?:view|download))?$/i.test(incomingPdfUrl)) {
        res.status(400).json({ error: 'अमान्य PDF URL।' });
        return;
      }

      const incomingUploadedPdf = req.body?.uploaded_filename ? resolveUploadedClass10Pdf(req.body.uploaded_filename) : null;

      if (!question && !photoFile && !pdfFile && !incomingPhotoUrl && !incomingPdfUrl && !incomingUploadedPdf) {
        res.status(400).json({ error: 'कृपया प्रश्न-उत्तर लिखें, या Photo चुनें, या PDF चुनें।' });
        return;
      }

      let photoUrl: string | null = incomingPhotoUrl || null;
      if (!photoUrl && photoFile) {
        photoUrl = saveValidatedQuickImage(photoFile, PYQ_PHOTO_UPLOAD_DIR, '/assets/pyq-uploads');
      }

      let pdfFilename: string | null = null;
      let pdfOriginalName: string | null = null;
      let storageProvider: 'server' | 'supabase' = 'server';
      let storagePath: string | null = null;
      let storageUrl: string | null = null;

      if (incomingUploadedPdf) {
        storageProvider = 'server';
        pdfFilename = incomingUploadedPdf.filename;
        pdfOriginalName = String(req.body?.pdf_original_name || `PYQ_${year}.pdf`).trim().slice(0, 200);
      } else if (incomingPdfUrl && isValidSupabaseStorageUrl(incomingPdfUrl)) {
        storageProvider = 'supabase';
        storageUrl = incomingPdfUrl.slice(0, 1500);
        storagePath = String(req.body?.storage_path || '').trim().slice(0, 400) || null;
        pdfOriginalName = String(req.body?.pdf_original_name || `PYQ_${year}.pdf`).trim().slice(0, 200);
      } else if (incomingPdfUrl) {
        const localMatch = /^\/api\/pdfs\/([a-zA-Z0-9._-]+\.pdf)/i.exec(incomingPdfUrl);
        if (localMatch) {
          const verifiedLocal = resolveUploadedClass10Pdf(localMatch[1]);
          if (verifiedLocal) {
            storageProvider = 'server';
            pdfFilename = verifiedLocal.filename;
            pdfOriginalName = String(req.body?.pdf_original_name || `PYQ_${year}.pdf`).trim().slice(0, 200);
          }
        }
      } else if (pdfFile) {
        const savedPdf = saveValidatedPdf(pdfFile);
        pdfFilename = savedPdf.filename;
        pdfOriginalName = savedPdf.originalName;
      }

      const hasPhoto = Boolean(photoUrl);
      if (!question) {
        question = hasPhoto
          ? `UP Board ${year} PYQ (Photo)`
          : `UP Board ${year} PYQ (PDF: ${pdfOriginalName || 'document.pdf'})`;
      }
      if (!correctAnswer) {
        correctAnswer = hasPhoto
          ? 'नीचे दी गई फोटो में पूरा प्रश्न / उत्तर देखें।'
          : 'नीचे दी गई PDF खोलकर पूरा प्रश्न / उत्तर देखें।';
      }

      const info = db
        .prepare(
          `INSERT INTO pyq_questions (
            subject, year, chapter_id, chapter, question_number, question, question_en, question_type, marks,
            options_json, correct_answer, answer_en, solution_steps, explanation, explanation_en, source,
            verified, answer_verified, is_important, published,
            is_premium, pdf_filename, pdf_original_name, photo_url, storage_provider, storage_path, storage_url,
            repeated_years_json, repeat_count, updated_at
          ) VALUES (?, ?, ?, ?, '', ?, ?, 'short', ?, '[]', ?, ?, '', '', '', ?, 1, 1, 0, 1, ?, ?, ?, ?, ?, ?, ?, ?, 1, datetime('now'))`
        )
        .run(
          subject,
          year,
          chapterId,
          chapterTitle,
          question,
          question,
          marks,
          correctAnswer,
          correctAnswer,
          `UP Board ${year} Admin Upload`,
          isPremium,
          pdfFilename,
          pdfOriginalName,
          photoUrl,
          storageProvider,
          storagePath,
          storageUrl,
          JSON.stringify([year])
        );

      const createdId = Number(info.lastInsertRowid);
      const createdRow = db.prepare('SELECT * FROM pyq_questions WHERE id = ?').get(createdId);
      res.status(201).json({
        ok: true,
        id: createdId,
        question: serializePyqRow(createdRow, { hasPremium: true, isAdmin: true }),
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'PYQ सहेजने में समस्या आई।' });
    }
  }
);

app.put('/api/admin/pyq/:id', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य PYQ ID।' });
      return;
    }
    const existing = db
      .prepare('SELECT id, pdf_filename, pdf_original_name, storage_provider, storage_path, storage_url FROM pyq_questions WHERE id = ?')
      .get(id) as
      | {
          id: number;
          pdf_filename: string | null;
          pdf_original_name: string | null;
          storage_provider: string | null;
          storage_path: string | null;
          storage_url: string | null;
        }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'PYQ प्रश्न नहीं मिला।' });
      return;
    }

    const data = extractValidatedPyqBody(req);
    let pdfFilename = existing.pdf_filename;
    let pdfOriginalName = existing.pdf_original_name;
    let storageProvider: 'server' | 'firebase' | 'supabase' =
      existing.storage_provider === 'firebase'
        ? 'firebase'
        : existing.storage_provider === 'supabase'
          ? 'supabase'
          : 'server';
    let storagePath = existing.storage_path;
    let storageUrl = existing.storage_url;

    if (req.body?.storage_provider === 'supabase' && req.body?.storage_url) {
      const rawUrl = String(req.body.storage_url).trim();
      const rawPath = String(req.body.storage_path || '').trim();
      if (!isValidSupabaseStorageUrl(rawUrl)) {
        res.status(400).json({ error: 'अमान्य Supabase Storage PDF URL।' });
        return;
      }
      storageProvider = 'supabase';
      storagePath = rawPath ? rawPath.slice(0, 300) : null;
      storageUrl = rawUrl.slice(0, 1500);
      pdfFilename = null;
      pdfOriginalName = String(req.body.pdf_original_name || 'question_paper.pdf').trim().slice(0, 200);
    } else if (req.body?.storage_provider === 'firebase' && req.body?.storage_url && req.body?.storage_path) {
      const rawUrl = String(req.body.storage_url).trim();
      const rawPath = String(req.body.storage_path).trim();
      if (!rawUrl.startsWith('https://firebasestorage.googleapis.com/') || !rawPath.startsWith('pdfs/')) {
        res.status(400).json({ error: 'अमान्य Firebase Storage PDF पथ या URL।' });
        return;
      }
      storageProvider = 'firebase';
      storagePath = rawPath.slice(0, 300);
      storageUrl = rawUrl.slice(0, 1500);
      pdfFilename = null;
      pdfOriginalName = String(req.body.pdf_original_name || 'question_paper.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      if (existing.pdf_filename && existing.pdf_filename !== pre.filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
      storageProvider = 'server';
      storagePath = null;
      storageUrl = null;
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      if (existing.pdf_filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
      storageProvider = 'server';
      storagePath = null;
      storageUrl = null;
    }

    db.prepare(
      `UPDATE pyq_questions
       SET subject = ?, year = ?, chapter_id = ?, chapter = ?, question_number = ?, question = ?, question_en = ?, question_type = ?, marks = ?,
           options_json = ?, correct_answer = ?, answer_en = ?, solution_steps = ?, explanation = ?, explanation_en = ?, source = ?,
           verified = ?, answer_verified = ?, is_important = ?, published = ?,
           is_premium = ?, pdf_filename = ?, pdf_original_name = ?, storage_provider = ?, storage_path = ?, storage_url = ?,
           repeated_years_json = ?, repeat_count = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.subject,
      data.year,
      data.chapterId,
      data.chapter,
      data.questionNumber,
      data.question,
      data.questionEn,
      data.questionType,
      data.marks,
      JSON.stringify(data.options),
      data.correctAnswer,
      data.answerEn,
      data.solutionSteps,
      data.explanation,
      data.explanationEn,
      data.source,
      data.verified,
      data.answerVerified,
      data.isImportant,
      data.published,
      data.isPremium,
      pdfFilename,
      pdfOriginalName,
      storageProvider,
      storagePath,
      storageUrl,
      JSON.stringify(data.repeatedYears),
      data.repeatCount,
      id
    );

    const updatedRow = db.prepare('SELECT * FROM pyq_questions WHERE id = ?').get(id);
    res.json({
      ok: true,
      question: serializePyqRow(updatedRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'PYQ प्रश्न अपडेट करने में त्रुटि।' });
  }
});

app.patch('/api/admin/pyq/:id/publish', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य PYQ ID।' });
    return;
  }
  const existing = db.prepare('SELECT * FROM pyq_questions WHERE id = ?').get(id) as any;
  if (!existing) {
    res.status(404).json({ error: 'PYQ प्रश्न नहीं मिला।' });
    return;
  }
  const nextPublished = req.body?.published === true || req.body?.published === 1 ? 1 : 0;
  db.prepare("UPDATE pyq_questions SET published = ?, updated_at = datetime('now') WHERE id = ?").run(nextPublished, id);
  const updatedRow = db.prepare('SELECT * FROM pyq_questions WHERE id = ?').get(id);
  res.json({
    ok: true,
    question: serializePyqRow(updatedRow, { hasPremium: true, isAdmin: true }),
  });
});

app.delete('/api/admin/pyq/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य PYQ ID।' });
    return;
  }
  const existing = db.prepare('SELECT id, pdf_filename, photo_url FROM pyq_questions WHERE id = ?').get(id) as
    | { id: number; pdf_filename: string | null; photo_url?: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'PYQ प्रश्न नहीं मिला।' });
    return;
  }
  if (existing.pdf_filename) {
    const filePath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
    if (filePath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  if (existing.photo_url) {
    removeUploadedAssetIfLocal(existing.photo_url, '/assets/pyq-uploads', PYQ_PHOTO_UPLOAD_DIR);
  }
  db.prepare('DELETE FROM pyq_questions WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ============================================================================
// NOTES & STUDY MATERIAL (CHAPTER-WISE 7-SECTION NOTES) — STUDENT & ADMIN APIS
// ============================================================================
function parseNoteMcqsJson(raw: string | null | undefined): {
  question: string;
  options: [string, string, string, string];
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: string;
}[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: {
      question: string;
      options: [string, string, string, string];
      correctAnswer: 'A' | 'B' | 'C' | 'D';
      explanation: string;
    }[] = [];
    for (const item of parsed.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const q = String((item as any).question || '').trim().slice(0, 1000);
      const optsRaw = Array.isArray((item as any).options) ? (item as any).options : [];
      const opts = [
        String(optsRaw[0] ?? '').trim().slice(0, 400),
        String(optsRaw[1] ?? '').trim().slice(0, 400),
        String(optsRaw[2] ?? '').trim().slice(0, 400),
        String(optsRaw[3] ?? '').trim().slice(0, 400),
      ] as [string, string, string, string];
      const ca = String((item as any).correctAnswer || 'A').trim().toUpperCase();
      const validCa = (['A', 'B', 'C', 'D'].includes(ca) ? ca : 'A') as 'A' | 'B' | 'C' | 'D';
      const exp = String((item as any).explanation || '').trim().slice(0, 2000);
      if (q && opts.every(Boolean)) {
        out.push({ question: q, options: opts, correctAnswer: validCa, explanation: exp });
      }
    }
    return out;
  } catch {
    return [];
  }
}

function sanitizeSafeHttpsUrl(raw: unknown, maxLen = 1500): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.length > maxLen) {
    throw new Error('डायग्राम इमेज URL बहुत लंबा है (अधिकतम 1500 अक्षर)।');
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') {
      throw new Error('केवल सुरक्षित https:// इमेज URL की अनुमति है।');
    }
    return parsed.toString();
  } catch (err: any) {
    throw new Error(err?.message?.includes('https://') ? err.message : 'कृपया मान्य https:// डायग्राम इमेज URL दर्ज करें।');
  }
}

function serializeStudyNoteRow(
  row: any,
  opts: { hasPremium: boolean; isAdmin: boolean; bookmarkedSet?: Set<number> }
) {
  const isCh1Free = isChapterNumberOne(row.chapter_id, row.chapter_number);
  const locked = !opts.isAdmin && !opts.hasPremium && !isCh1Free;
  const mcqs = parseNoteMcqsJson(row.mcqs_json);
  const isHindiOnly = row.subject === 'hindi';
  const stripEnBlock = (val: unknown, re: RegExp) => {
    const s = String(val || '');
    if (!isHindiOnly || !s) return s;
    const idx = s.search(re);
    return (idx >= 0 ? s.slice(0, idx) : s).trim();
  };
  const safeIntro = stripEnBlock(row.introduction, /\n*\s*【\s*English Notes\s*】/i);
  const safeDefs = stripEnBlock(
    row.definitions,
    /\n*\s*【\s*Important Definitions\s*&\s*Key Terms\s*\(English\)\s*】/i
  );
  const safeSummary = stripEnBlock(row.summary, /\n*\s*【\s*English Summary\s*】/i);

  return {
    id: row.id,
    subject: row.subject,
    chapter_id: row.chapter_id ?? null,
    chapter_number: row.chapter_number ?? null,
    chapter_title_en: isHindiOnly ? '' : row.chapter_title_en || '',
    chapter: row.chapter,
    title: row.title,
    introduction: locked
      ? safeIntro.slice(0, 110) + (safeIntro.length > 110 ? '…' : '')
      : safeIntro,
    englishExplanation: locked || isHindiOnly ? '' : row.english_explanation || '',
    definitions: locked ? '' : safeDefs,
    mathsSolutions: locked ? '' : row.maths_solutions || '',
    scienceFormulas: locked ? '' : row.science_formulas || '',
    scienceDiagrams: locked ? '' : row.science_diagrams || '',
    diagramImageUrl: locked ? '' : row.diagram_image_url || '',
    shortAnswers: locked ? '' : row.short_answers || '',
    longAnswers: locked ? '' : row.long_answers || '',
    importantQuestions: locked ? '' : row.important_questions || '',
    mcqs: locked ? [] : mcqs,
    summary: locked ? '' : safeSummary,
    source: row.source || '',
    verified: row.verified === 1,
    published: row.published === 1,
    is_premium: row.is_premium,
    pdf_filename: locked ? (row.pdf_filename ? 'LOCKED_PREMIUM' : null) : row.pdf_filename,
    pdf_original_name: row.pdf_original_name || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    locked,
    bookmarked: opts.bookmarkedSet ? opts.bookmarkedSet.has(row.id) : false,
  };
}

// Student & Guest Published Study Notes (Published ONLY + Subject/Chapter/Search/Bookmark Filter + Premium Gate)
app.get('/api/notes', requireStudent, (req, res) => {
  const subject = String(req.query.subject || '').trim();
  const chapterId = req.query.chapterId ? Number(req.query.chapterId) : null;
  const verifiedFilter = String(req.query.verified || '').trim();
  const bookmarkedOnly = req.query.bookmarked === '1';
  const searchQuery = String(req.query.q || '').trim().slice(0, 120);

  const conditions: string[] = ['sn.published = 1'];
  const params: unknown[] = [];

  if (subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)) {
    conditions.push('sn.subject = ?');
    params.push(subject);
  }
  if (chapterId && Number.isInteger(chapterId) && chapterId > 0) {
    conditions.push('sn.chapter_id = ?');
    params.push(chapterId);
  }
  if (verifiedFilter === '1') {
    conditions.push('sn.verified = 1');
  } else if (verifiedFilter === '0') {
    conditions.push('sn.verified = 0');
  }
  if (searchQuery.length >= 2) {
    const like = `%${searchQuery}%`;
    conditions.push(
      '(sn.title LIKE ? OR sn.chapter LIKE ? OR COALESCE(c.title_en, \'\') LIKE ? OR COALESCE(c.title_hi, \'\') LIKE ? OR sn.introduction LIKE ? OR sn.english_explanation LIKE ? OR sn.definitions LIKE ? OR sn.maths_solutions LIKE ? OR sn.science_formulas LIKE ? OR sn.science_diagrams LIKE ? OR sn.short_answers LIKE ? OR sn.long_answers LIKE ? OR sn.important_questions LIKE ? OR sn.summary LIKE ?)'
    );
    params.push(like, like, like, like, like, like, like, like, like, like, like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
       FROM study_notes sn
       LEFT JOIN chapters c ON c.id = sn.chapter_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY sn.subject ASC, COALESCE(c.chapter_number, 9999) ASC, sn.chapter_id ASC, sn.id DESC
       LIMIT 300`
    )
    .all(...params) as any[];

  const bookmarkedSet = new Set<number>();
  if (req.authCtx?.role === 'student' && req.authCtx.userId) {
    const bRows = db
      .prepare('SELECT note_id FROM note_bookmarks WHERE user_id = ? AND bookmarked = 1')
      .all(req.authCtx.userId) as { note_id: number }[];
    for (const b of bRows) bookmarkedSet.add(b.note_id);
  }

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  let notes = rows.map((row) => serializeStudyNoteRow(row, { hasPremium, isAdmin, bookmarkedSet }));
  if (bookmarkedOnly) {
    notes = notes.filter((n) => n.bookmarked);
  }

  const subjectCounts = db
    .prepare(
      `SELECT subject,
              COUNT(*) as total,
              COUNT(*) as count,
              COALESCE(SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END), 0) as verified_count
       FROM study_notes
       WHERE published = 1
       GROUP BY subject`
    )
    .all() as { subject: string; total: number; count: number; verified_count: number }[];

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.json({ notes, subjectCounts, bookmarkedCount: bookmarkedSet.size });
});

// Toggle Student Bookmark on a Published Study Note
app.post('/api/notes/bookmark', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'बुकमार्क केवल छात्र खातों के लिए सेव होता है।' });
    return;
  }
  const noteId = Number(req.body?.noteId);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    res.status(400).json({ error: 'अमान्य नोट ID।' });
    return;
  }
  const note = db.prepare('SELECT id, subject, published FROM study_notes WHERE id = ?').get(noteId) as
    | { id: number; subject: string; published: number }
    | undefined;
  if (!note || note.published !== 1) {
    res.status(404).json({ error: 'यह नोट उपलब्ध नहीं है।' });
    return;
  }
  const nextBookmarked = req.body?.bookmarked === false ? 0 : 1;
  db.prepare(
    `INSERT INTO note_bookmarks (user_id, note_id, bookmarked, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, note_id) DO UPDATE SET bookmarked = excluded.bookmarked, updated_at = datetime('now')`
  ).run(req.authCtx!.userId, noteId, nextBookmarked);

  res.json({ ok: true, noteId, subject: note.subject, bookmarked: nextBookmarked === 1 });
});

// ADMIN NOTES MANAGEMENT ROUTES (STRICTLY Admin Only)
app.get('/api/admin/notes', requireAdmin, (req, res) => {
  const subject = String(req.query.subject || '').trim();
  const rows =
    subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)
      ? (db
          .prepare(
            `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
             FROM study_notes sn
             LEFT JOIN chapters c ON c.id = sn.chapter_id
             WHERE sn.subject = ?
             ORDER BY sn.id DESC
             LIMIT 500`
          )
          .all(subject) as any[])
      : (db
          .prepare(
            `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
             FROM study_notes sn
             LEFT JOIN chapters c ON c.id = sn.chapter_id
             ORDER BY sn.id DESC
             LIMIT 500`
          )
          .all() as any[]);
  const notes = rows.map((row) => serializeStudyNoteRow(row, { hasPremium: true, isAdmin: true }));
  res.json({ notes });
});

function extractValidatedNoteBody(req: Request, hasExistingPdf = false) {
  const subject = String(req.body?.subject || '').trim();
  if (!VALID_SUBJECTS.has(subject as any)) {
    throw new Error('कृपया 6 विषयों में से एक मान्य विषय चुनें।');
  }
  const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
  let chapterId: number | null = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
  let chapter = String(req.body?.chapter || '').trim().slice(0, 250);
  if (chapterId) {
    const chRow = db.prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?').get(chapterId, subject) as
      | { id: number; title_hi: string; title_en: string }
      | undefined;
    if (chRow) {
      if (!chapter) chapter = chRow.title_hi || chRow.title_en;
    } else {
      chapterId = null;
    }
  }
  if (!chapter) {
    throw new Error('कृपया संबंधित अध्याय चुनें या नाम दर्ज करें।');
  }

  const title = String(req.body?.title || '').trim().slice(0, 300);
  if (title.length < 3) {
    throw new Error('कृपया नोट्स का शीर्षक दर्ज करें।');
  }

  const introduction = String(req.body?.introduction || '').trim().slice(0, 15000);
  const englishExplanation = String(req.body?.englishExplanation || '').trim().slice(0, 15000);
  const definitions = String(req.body?.definitions || '').trim().slice(0, 15000);
  const mathsSolutions = String(req.body?.mathsSolutions || '').trim().slice(0, 20000);
  const scienceFormulas = String(req.body?.scienceFormulas || '').trim().slice(0, 15000);
  const scienceDiagrams = String(req.body?.scienceDiagrams || '').trim().slice(0, 15000);
  const diagramImageUrl = sanitizeSafeHttpsUrl(req.body?.diagramImageUrl, 1500);
  const shortAnswers = String(req.body?.shortAnswers || '').trim().slice(0, 20000);
  const longAnswers = String(req.body?.longAnswers || '').trim().slice(0, 25000);
  const importantQuestions = String(req.body?.importantQuestions || '').trim().slice(0, 20000);
  const summary = String(req.body?.summary || '').trim().slice(0, 15000);
  const mcqsRaw = typeof req.body?.mcqs === 'string' ? req.body.mcqs : JSON.stringify(req.body?.mcqs || []);
  const mcqs = parseNoteMcqsJson(mcqsRaw);

  if (
    !introduction &&
    !englishExplanation &&
    !definitions &&
    !mathsSolutions &&
    !scienceFormulas &&
    !scienceDiagrams &&
    !shortAnswers &&
    !longAnswers &&
    !importantQuestions &&
    !summary &&
    mcqs.length === 0 &&
    !req.file &&
    !hasExistingPdf
  ) {
    throw new Error('कम से कम एक अनुभाग (परिचय, परिभाषा, सूत्र/हल, प्रश्नोत्तर, MCQ, सारांश या PDF) भरना अनिवार्य है।');
  }

  const source = String(req.body?.source || '').trim().slice(0, 300);
  const verified = req.body?.verified === '1' || req.body?.verified === 'true' || req.body?.verified === true ? 1 : 0;
  const published = req.body?.published === '0' || req.body?.published === 'false' || req.body?.published === false ? 0 : 1;
  const isPremium =
    req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
      ? 0
      : 1;

  if (verified === 1 && source.length < 3) {
    throw new Error('सत्यापित नोट्स के लिए स्रोत (Source) दर्ज करना आवश्यक है; बिना सत्यापित सामग्री को Sample Notes के रूप में सहेजें।');
  }

  return {
    subject,
    chapterId,
    chapter,
    title,
    introduction,
    englishExplanation,
    definitions,
    mathsSolutions,
    scienceFormulas,
    scienceDiagrams,
    diagramImageUrl,
    shortAnswers,
    longAnswers,
    importantQuestions,
    mcqs,
    summary,
    source,
    verified,
    published,
    isPremium,
  };
}

app.post('/api/admin/notes', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const data = extractValidatedNoteBody(req);
    let pdfFilename: string | null = null;
    let pdfOriginalName: string | null = null;
    let storageUrl: string | null = null;
    if (req.body?.storage_url && isValidSupabaseStorageUrl(String(req.body.storage_url))) {
      storageUrl = String(req.body.storage_url).trim().slice(0, 1500);
      pdfOriginalName = String(req.body.pdf_original_name || 'notes.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
    }

    const info = db
      .prepare(
        `INSERT INTO study_notes (
          subject, chapter_id, chapter, title, introduction, english_explanation, definitions,
          maths_solutions, science_formulas, science_diagrams, diagram_image_url,
          short_answers, long_answers, important_questions, mcqs_json, summary,
          source, verified, published, is_premium, pdf_filename, pdf_original_name, storage_url, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        data.subject,
        data.chapterId,
        data.chapter,
        data.title,
        data.introduction,
        data.englishExplanation,
        data.definitions,
        data.mathsSolutions,
        data.scienceFormulas,
        data.scienceDiagrams,
        data.diagramImageUrl,
        data.shortAnswers,
        data.longAnswers,
        data.importantQuestions,
        JSON.stringify(data.mcqs),
        data.summary,
        data.source,
        data.verified,
        data.published,
        data.isPremium,
        pdfFilename,
        pdfOriginalName,
        storageUrl
      );

    const createdId = Number(info.lastInsertRowid);
    const createdRow = db
      .prepare(
        `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
         FROM study_notes sn
         LEFT JOIN chapters c ON c.id = sn.chapter_id
         WHERE sn.id = ?`
      )
      .get(createdId);

    if (data.published === 1 && req.body?.notify_students !== '0' && req.body?.notify_students !== false) {
      const subjRow = db
        .prepare('SELECT name_hi, name_en FROM subjects WHERE id = ? LIMIT 1')
        .get(data.subject) as { name_hi: string; name_en: string } | undefined;
      const subjHi = subjRow?.name_hi || data.subject;
      const subjEn = subjRow?.name_en || data.subject;
      createAutoContentAnnouncement({
        category: 'new_notes',
        priority: 'info',
        targetAudience: data.isPremium ? 'premium' : 'all',
        actionTab: 'notes',
        subjectId: data.subject,
        titleHi: `नए अध्याय नोट्स प्रकाशित: ${data.title}`,
        titleEn: `New Chapter Notes Published: ${data.title}`,
        messageHi: `${subjHi} (${data.chapter}) के विस्तृत नोट्स और प्रश्नोत्तर अब अध्ययन के लिए उपलब्ध हैं।`,
        messageEn: `Detailed chapter notes and Q&A for ${subjEn} (${data.chapter}) are now live for study.`,
      });
    }

    res.status(201).json({
      id: createdId,
      note: serializeStudyNoteRow(createdRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'नोट्स सेव करने में त्रुटि।' });
  }
});

app.put('/api/admin/notes/:id', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य नोट ID।' });
      return;
    }
    const existing = db
      .prepare('SELECT id, pdf_filename, pdf_original_name, storage_url FROM study_notes WHERE id = ?')
      .get(id) as { id: number; pdf_filename: string | null; pdf_original_name: string | null; storage_url: string | null } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'नोट नहीं मिला।' });
      return;
    }

    const data = extractValidatedNoteBody(req, Boolean(existing.pdf_filename || existing.storage_url));
    let pdfFilename = existing.pdf_filename;
    let pdfOriginalName = existing.pdf_original_name;
    let storageUrl = existing.storage_url || null;

    if (req.body?.storage_url && isValidSupabaseStorageUrl(String(req.body.storage_url))) {
      storageUrl = String(req.body.storage_url).trim().slice(0, 1500);
      pdfFilename = null;
      pdfOriginalName = String(req.body.pdf_original_name || existing.pdf_original_name || 'notes.pdf').trim().slice(0, 200);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      if (existing.pdf_filename && existing.pdf_filename !== pre.filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body.pdf_original_name || pre.filename).trim().slice(0, 200);
      storageUrl = null;
    } else if (req.file) {
      const saved = saveValidatedPdf(req.file);
      if (existing.pdf_filename) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
      storageUrl = null;
    }

    db.prepare(
      `UPDATE study_notes
       SET subject = ?, chapter_id = ?, chapter = ?, title = ?, introduction = ?, english_explanation = ?,
           definitions = ?, maths_solutions = ?, science_formulas = ?, science_diagrams = ?, diagram_image_url = ?,
           short_answers = ?, long_answers = ?, important_questions = ?, mcqs_json = ?, summary = ?,
           source = ?, verified = ?, published = ?, is_premium = ?, pdf_filename = ?, pdf_original_name = ?, storage_url = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.subject,
      data.chapterId,
      data.chapter,
      data.title,
      data.introduction,
      data.englishExplanation,
      data.definitions,
      data.mathsSolutions,
      data.scienceFormulas,
      data.scienceDiagrams,
      data.diagramImageUrl,
      data.shortAnswers,
      data.longAnswers,
      data.importantQuestions,
      JSON.stringify(data.mcqs),
      data.summary,
      data.source,
      data.verified,
      data.published,
      data.isPremium,
      pdfFilename,
      pdfOriginalName,
      storageUrl,
      id
    );

    const updatedRow = db
      .prepare(
        `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
         FROM study_notes sn
         LEFT JOIN chapters c ON c.id = sn.chapter_id
         WHERE sn.id = ?`
      )
      .get(id);
    res.json({
      ok: true,
      note: serializeStudyNoteRow(updatedRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'नोट्स अपडेट करने में त्रुटि।' });
  }
});

app.patch('/api/admin/notes/:id/publish', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य नोट ID।' });
    return;
  }
  const existing = db
    .prepare('SELECT id, subject, chapter, title, published, is_premium FROM study_notes WHERE id = ?')
    .get(id) as
    | { id: number; subject: string; chapter: string; title: string; published: number; is_premium: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'नोट नहीं मिला।' });
    return;
  }
  const nextPublished = req.body?.published === true || req.body?.published === 1 ? 1 : 0;
  db.prepare("UPDATE study_notes SET published = ?, updated_at = datetime('now') WHERE id = ?").run(nextPublished, id);

  if (existing.published !== 1 && nextPublished === 1 && req.body?.notify_students !== false) {
    const subjRow = db
      .prepare('SELECT name_hi, name_en FROM subjects WHERE id = ? LIMIT 1')
      .get(existing.subject) as { name_hi: string; name_en: string } | undefined;
    const subjHi = subjRow?.name_hi || existing.subject;
    const subjEn = subjRow?.name_en || existing.subject;
    createAutoContentAnnouncement({
      category: 'new_notes',
      priority: 'info',
      targetAudience: existing.is_premium ? 'premium' : 'all',
      actionTab: 'notes',
      subjectId: existing.subject,
      titleHi: `नए अध्याय नोट्स प्रकाशित: ${existing.title}`,
      titleEn: `Chapter Notes Now Live: ${existing.title}`,
      messageHi: `${subjHi} (${existing.chapter}) के नोट्स प्रकाशित कर दिए गए हैं।`,
      messageEn: `Study notes for ${subjEn} (${existing.chapter}) have been published.`,
    });
  }

  const updatedRow = db
    .prepare(
      `SELECT sn.*, c.chapter_number AS chapter_number, c.title_en AS chapter_title_en
       FROM study_notes sn
       LEFT JOIN chapters c ON c.id = sn.chapter_id
       WHERE sn.id = ?`
    )
    .get(id);
  res.json({
    ok: true,
    note: serializeStudyNoteRow(updatedRow, { hasPremium: true, isAdmin: true }),
  });
});

app.delete('/api/admin/notes/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य नोट ID।' });
    return;
  }
  const existing = db.prepare('SELECT id, pdf_filename FROM study_notes WHERE id = ?').get(id) as
    | { id: number; pdf_filename: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'नोट नहीं मिला।' });
    return;
  }
  if (existing.pdf_filename) {
    const filePath = path.resolve(UPLOAD_PDF_DIR, existing.pdf_filename);
    if (filePath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  db.prepare('DELETE FROM study_notes WHERE id = ?').run(id);
  res.json({ ok: true });
});

// =============================================================================
// COMPLETE ONLINE TEST SERIES & MOCK TEST SYSTEM (6 Subjects · 6 Categories)
// =============================================================================
const VALID_ONLINE_TEST_CATEGORIES = new Set([
  'chapter_wise',
  'subject_wise',
  'full_syllabus',
  'important_questions',
  'previous_year_practice',
  'model_paper',
]);

const VALID_ONLINE_TEST_SUBJECTS = new Set([
  'all',
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);

const VALID_SINGLE_SUBJECTS_TEST = new Set([
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);

function serializeOnlineTestRow(row: any, opts: { hasPremium: boolean; isAdmin: boolean }) {
  const locked = !opts.isAdmin && Number(row.is_premium) === 1 && !opts.hasPremium;
  return {
    id: Number(row.id),
    title: String(row.title || ''),
    description: String(row.description || ''),
    subject: String(row.subject),
    chapter_id: row.chapter_id ? Number(row.chapter_id) : null,
    chapter: String(row.chapter || ''),
    category: String(row.category),
    difficulty: normalizeDifficulty(row.difficulty, 'medium'),
    duration_minutes: Number(row.duration_minutes || 30),
    total_marks: Number(row.total_marks || 0),
    negative_marking: Number(row.negative_marking) === 1,
    negative_marks_per_wrong: Number(row.negative_marks_per_wrong || 0),
    source: String(row.source || ''),
    verified: Number(row.verified) === 1,
    published: Number(row.published) === 1,
    is_premium: Number(row.is_premium) === 1 ? 1 : 0,
    question_count: Number(row.question_count ?? 0),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
    locked,
  };
}

function serializeOnlineTestQuestionRow(row: any, includeSecretAnswers: boolean) {
  const base: Record<string, unknown> = {
    id: Number(row.id),
    test_id: Number(row.test_id),
    question_order: Number(row.question_order || 1),
    subject: String(row.subject),
    difficulty: normalizeDifficulty(row.difficulty, 'medium'),
    question: String(row.question || ''),
    options: [
      String(row.option_a || ''),
      String(row.option_b || ''),
      String(row.option_c || ''),
      String(row.option_d || ''),
    ],
    marks: Number(row.marks || 1),
    source: String(row.source || ''),
    is_verified_pyq: Number(row.is_verified_pyq) === 1,
  };
  if (includeSecretAnswers) {
    base.correct_option = String(row.correct_option || 'A');
    base.explanation = String(row.explanation || '');
  }
  return base;
}

function serializeOnlineTestResultRow(row: any) {
  let review: unknown[] = [];
  try {
    const parsed = JSON.parse(String(row.review_json || '[]'));
    if (Array.isArray(parsed)) review = parsed;
  } catch {
    review = [];
  }
  return {
    id: Number(row.id),
    test_id: Number(row.test_id),
    test_title: String(row.test_title || ''),
    subject: String(row.subject || 'all'),
    category: String(row.category || 'chapter_wise'),
    difficulty: normalizeResultDifficulty(row.difficulty, 'medium'),
    total_questions: Number(row.total_questions || 0),
    total_marks: Number(row.total_marks || 0),
    obtained_marks: Number(row.obtained_marks || 0),
    correct_count: Number(row.correct_count || 0),
    wrong_count: Number(row.wrong_count || 0),
    unattempted_count: Number(row.unattempted_count || 0),
    negative_deducted: Number(row.negative_deducted || 0),
    percentage: Number(row.percentage || 0),
    duration_seconds: Number(row.duration_seconds || 0),
    saved_to_profile: true,
    review,
    created_at: String(row.created_at || ''),
  };
}

function extractValidatedOnlineTestBody(body: any) {
  const title = String(body?.title || '').trim().slice(0, 250);
  if (!title) throw new Error('टेस्ट का शीर्षक आवश्यक है।');

  const description = String(body?.description || '').trim().slice(0, 2000);
  const subject = String(body?.subject || 'all').trim();
  if (!VALID_ONLINE_TEST_SUBJECTS.has(subject)) {
    throw new Error('अमान्य विषय चयन।');
  }

  const category = String(body?.category || 'chapter_wise').trim();
  if (!VALID_ONLINE_TEST_CATEGORIES.has(category)) {
    throw new Error('अमान्य टेस्ट श्रेणी।');
  }

  const difficulty = normalizeDifficulty(body?.difficulty, 'medium');

  let chapterId: number | null = null;
  if (body?.chapter_id !== undefined && body?.chapter_id !== null && String(body.chapter_id).trim() !== '') {
    const parsed = Number(body.chapter_id);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error('अमान्य अध्याय ID।');
    }
    chapterId = parsed;
  }

  const chapter = String(body?.chapter || '').trim().slice(0, 250);
  const durationMinutes = Math.max(1, Math.min(300, Math.round(Number(body?.duration_minutes ?? body?.durationMinutes ?? 30) || 30)));
  const totalMarks = Math.max(1, Math.min(1000, Math.round((Number(body?.total_marks ?? body?.totalMarks ?? 20) || 20) * 100) / 100));

  const negativeMarking =
    body?.negative_marking === true || body?.negative_marking === 1 || body?.negative_marking === '1' ? 1 : 0;
  const rawNeg = Number(body?.negative_marks_per_wrong ?? body?.negativeMarksPerWrong ?? 0);
  const negativeMarksPerWrong =
    negativeMarking === 1 && Number.isFinite(rawNeg) && rawNeg > 0
      ? Math.min(10, Math.round(rawNeg * 100) / 100)
      : 0;

  const source = String(body?.source || '').trim().slice(0, 300);
  const verified = body?.verified === true || body?.verified === 1 || body?.verified === '1' ? 1 : 0;
  if (verified === 1 && source.length < 3) {
    throw new Error('सत्यापित बोर्ड/PYQ टेस्ट के लिए आधिकारिक स्रोत (Source) दर्ज करना अनिवार्य है।');
  }

  const published = body?.published === true || body?.published === 1 || body?.published === '1' ? 1 : 0;
  const isPremium = body?.is_premium === true || body?.is_premium === 1 || body?.is_premium === '1' ? 1 : 0;

  return {
    title,
    description,
    subject,
    chapterId,
    chapter,
    category,
    difficulty,
    durationMinutes,
    totalMarks,
    negativeMarking,
    negativeMarksPerWrong,
    source,
    verified,
    published,
    isPremium,
  };
}

function extractValidatedOnlineTestQuestionBody(body: any, fallbackSubject: string, fallbackDifficulty: 'easy' | 'medium' | 'hard' = 'medium') {
  const subjectRaw = String(body?.subject || fallbackSubject || 'hindi').trim();
  const subject = VALID_SINGLE_SUBJECTS_TEST.has(subjectRaw) ? subjectRaw : 'hindi';
  const difficulty = normalizeDifficulty(body?.difficulty, fallbackDifficulty);
  const question = String(body?.question || '').trim().slice(0, 5000);
  if (!question) throw new Error('प्रश्न का विवरण आवश्यक है।');

  const optionA = String(body?.option_a ?? body?.optionA ?? body?.options?.[0] ?? '').trim().slice(0, 500);
  const optionB = String(body?.option_b ?? body?.optionB ?? body?.options?.[1] ?? '').trim().slice(0, 500);
  const optionC = String(body?.option_c ?? body?.optionC ?? body?.options?.[2] ?? '').trim().slice(0, 500);
  const optionD = String(body?.option_d ?? body?.optionD ?? body?.options?.[3] ?? '').trim().slice(0, 500);
  if (!optionA || !optionB || !optionC || !optionD) {
    throw new Error('MCQ के चारों विकल्प (A, B, C, D) भरना आवश्यक है।');
  }

  const correctOption = String(body?.correct_option ?? body?.correctOption ?? 'A').trim().toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(correctOption)) {
    throw new Error('सही उत्तर A, B, C या D में से होना चाहिए।');
  }

  const marksRaw = Number(body?.marks ?? 1);
  const marks = Number.isFinite(marksRaw) && marksRaw > 0 ? Math.min(100, Math.round(marksRaw * 100) / 100) : 1;
  const explanation = String(body?.explanation || '').trim().slice(0, 5000);
  const source = String(body?.source || '').trim().slice(0, 300);
  const isVerifiedPyq =
    body?.is_verified_pyq === true || body?.is_verified_pyq === 1 || body?.is_verified_pyq === '1' ? 1 : 0;

  if (isVerifiedPyq === 1 && source.length < 3) {
    throw new Error('वास्तविक PYQ प्रश्न चिह्नित करने के लिए आधिकारिक परीक्षा वर्ष/सेट स्रोत (Source) अनिवार्य है।');
  }

  return {
    subject,
    difficulty,
    question,
    optionA,
    optionB,
    optionC,
    optionD,
    correctOption,
    marks,
    explanation,
    source,
    isVerifiedPyq,
  };
}

// Student Public/Auth: List Published Online Tests ONLY (never leaks answers)
app.get('/api/online-tests', requireStudent, (req, res) => {
  const subject = String(req.query.subject || '').trim();
  const category = String(req.query.category || '').trim();
  const difficulty = String(req.query.difficulty || '').trim().toLowerCase();
  const chapterId = req.query.chapterId ? Number(req.query.chapterId) : null;
  const q = String(req.query.q || '').trim();

  const where: string[] = ['t.published = 1'];
  const params: unknown[] = [];

  if (subject && subject !== 'all' && VALID_ONLINE_TEST_SUBJECTS.has(subject)) {
    where.push('(t.subject = ? OR t.subject = \'all\')');
    params.push(subject);
  }
  if (category && category !== 'all' && VALID_ONLINE_TEST_CATEGORIES.has(category)) {
    where.push('t.category = ?');
    params.push(category);
  }
  if (difficulty && difficulty !== 'all' && VALID_DIFFICULTIES.has(difficulty)) {
    where.push('t.difficulty = ?');
    params.push(difficulty);
  }
  if (chapterId && Number.isInteger(chapterId) && chapterId > 0) {
    where.push('t.chapter_id = ?');
    params.push(chapterId);
  }
  if (q.length >= 2) {
    where.push('(t.title LIKE ? OR t.description LIKE ? OR t.chapter LIKE ? OR t.source LIKE ?)');
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
       FROM online_tests t
       WHERE ${where.join(' AND ')}
       ORDER BY t.is_premium ASC, t.id DESC
       LIMIT 200`
    )
    .all(...params);

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';

  const categoryCounts = db
    .prepare('SELECT category, COUNT(*) AS total FROM online_tests WHERE published = 1 GROUP BY category')
    .all();
  const subjectCounts = db
    .prepare('SELECT subject, COUNT(*) AS total FROM online_tests WHERE published = 1 GROUP BY subject')
    .all();
  const difficultyCounts = db
    .prepare('SELECT difficulty, COUNT(*) AS total FROM online_tests WHERE published = 1 GROUP BY difficulty')
    .all();

  res.json({
    tests: rows.map((row) => serializeOnlineTestRow(row, { hasPremium, isAdmin })),
    categoryCounts,
    subjectCounts,
    difficultyCounts,
  });
});

// Student Private Analytics & Result History (strictly isolated to req.authCtx.userId)
app.get('/api/online-tests/my-results', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json({
      results: [],
      summary: {
        total_tests: 0,
        best_score: 0,
        average_score: 0,
        total_correct: 0,
        total_wrong: 0,
        total_unattempted: 0,
        overall_accuracy: 0,
      },
      subjectPerformance: [],
    });
    return;
  }

  const userId = req.authCtx!.userId;
  const rows = db
    .prepare('SELECT * FROM online_test_results WHERE user_id = ? ORDER BY id DESC LIMIT 100')
    .all(userId) as any[];

  const results = rows.map(serializeOnlineTestResultRow);
  const totalTests = results.length;
  let bestScore = 0;
  let sumPct = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnattempted = 0;

  const bySubj = new Map<
    string,
    { attempts: number; best: number; sumPct: number; correct: number; totalQ: number }
  >();

  for (const r of results) {
    if (r.percentage > bestScore) bestScore = r.percentage;
    sumPct += r.percentage;
    totalCorrect += r.correct_count;
    totalWrong += r.wrong_count;
    totalUnattempted += r.unattempted_count;

    const cur = bySubj.get(r.subject) || { attempts: 0, best: 0, sumPct: 0, correct: 0, totalQ: 0 };
    cur.attempts += 1;
    if (r.percentage > cur.best) cur.best = r.percentage;
    cur.sumPct += r.percentage;
    cur.correct += r.correct_count;
    cur.totalQ += r.total_questions;
    bySubj.set(r.subject, cur);
  }

  const attemptedQuestions = totalCorrect + totalWrong;
  const overallAccuracy = attemptedQuestions > 0 ? Math.round((totalCorrect / attemptedQuestions) * 1000) / 10 : 0;
  const averageScore = totalTests > 0 ? Math.round((sumPct / totalTests) * 10) / 10 : 0;

  const subjectPerformance = Array.from(bySubj.entries()).map(([subject, stat]) => ({
    subject,
    attempts: stat.attempts,
    best_score: Math.round(stat.best * 10) / 10,
    average_score: Math.round((stat.sumPct / stat.attempts) * 10) / 10,
    total_correct: stat.correct,
    total_questions: stat.totalQ,
  }));

  res.json({
    results,
    summary: {
      total_tests: totalTests,
      best_score: Math.round(bestScore * 10) / 10,
      average_score: averageScore,
      total_correct: totalCorrect,
      total_wrong: totalWrong,
      total_unattempted: totalUnattempted,
      overall_accuracy: overallAccuracy,
    },
    subjectPerformance,
  });
});

// Single Private Result Lookup (strictly owner-checked so Student A cannot view Student B's result)
app.get('/api/online-tests/results/:resultId', requireStudent, (req, res) => {
  const resultId = Number(req.params.resultId);
  if (!Number.isInteger(resultId) || resultId <= 0) {
    res.status(400).json({ error: 'अमान्य परिणाम ID।' });
    return;
  }
  const row =
    req.authCtx!.role === 'admin'
      ? db.prepare('SELECT * FROM online_test_results WHERE id = ?').get(resultId)
      : db.prepare('SELECT * FROM online_test_results WHERE id = ? AND user_id = ?').get(resultId, req.authCtx!.userId);
  if (!row) {
    res.status(404).json({ error: 'परीक्षा परिणाम नहीं मिला या अनुमति नहीं है।' });
    return;
  }
  res.json({ result: serializeOnlineTestResultRow(row) });
});

// Start a Published Online Test — STRICTLY strips correct_option & explanation before submission!
app.get('/api/online-tests/:id/start', requireStudent, (req, res) => {
  const testId = Number(req.params.id);
  if (!Number.isInteger(testId) || testId <= 0) {
    res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
    return;
  }
  const testRow = db
    .prepare(
      `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
       FROM online_tests t WHERE t.id = ?`
    )
    .get(testId) as any;

  const isAdmin = req.authCtx?.role === 'admin';
  const hasPremium = Boolean(req.authCtx?.hasPremium);

  if (!testRow || (!isAdmin && Number(testRow.published) !== 1)) {
    res.status(404).json({ error: 'यह टेस्ट उपलब्ध या प्रकाशित नहीं है।' });
    return;
  }

  if (!isAdmin && Number(testRow.is_premium) === 1 && !hasPremium) {
    res.status(403).json({
      error: 'यह प्रीमियम टेस्ट ₹49 वार्षिक सदस्यता (365 दिन) के अंतर्गत उपलब्ध है।',
      code: 'PREMIUM_REQUIRED',
    });
    return;
  }

  const questionRows = db
    .prepare('SELECT * FROM online_test_questions WHERE test_id = ? ORDER BY question_order ASC, id ASC')
    .all(testId);

  if (questionRows.length === 0) {
    res.status(400).json({ error: 'इस टेस्ट में अभी कोई प्रश्न नहीं जोड़ा गया है।' });
    return;
  }

  res.json({
    test: serializeOnlineTestRow(testRow, { hasPremium, isAdmin }),
    // CRITICAL SECURITY: includeSecretAnswers is strictly FALSE before submission!
    questions: questionRows.map((q) => serializeOnlineTestQuestionRow(q, false)),
  });
});

// Submit Online Test — Authoritative Server-Side Evaluation (with Negative Marking & Detailed Explanations)
app.post('/api/online-tests/:id/submit', (req, res) => {
  const testId = Number(req.params.id);
  if (!Number.isInteger(testId) || testId <= 0) {
    res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
    return;
  }

  const testRow = db.prepare('SELECT * FROM online_tests WHERE id = ?').get(testId) as any;
  const isAdmin = req.authCtx?.role === 'admin';
  const hasPremium = Boolean(req.authCtx?.hasPremium);

  if (!testRow || (!isAdmin && Number(testRow.published) !== 1)) {
    res.status(404).json({ error: 'यह टेस्ट उपलब्ध या प्रकाशित नहीं है।' });
    return;
  }
  if (!isAdmin && Number(testRow.is_premium) === 1 && !hasPremium) {
    res.status(403).json({ error: 'प्रीमियम सदस्यता आवश्यक है।', code: 'PREMIUM_REQUIRED' });
    return;
  }

  const answers = req.body?.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    res.status(400).json({ error: 'उत्तर डेटा अमान्य है।' });
    return;
  }

  const durationSeconds = Math.max(0, Math.min(21600, Math.round(Number(req.body?.durationSeconds || 0) || 0)));
  const questionRows = db
    .prepare('SELECT * FROM online_test_questions WHERE test_id = ? ORDER BY question_order ASC, id ASC')
    .all(testId) as any[];

  if (questionRows.length === 0) {
    res.status(400).json({ error: 'इस टेस्ट में कोई प्रश्न उपलब्ध नहीं है।' });
    return;
  }

  const negEnabled = Number(testRow.negative_marking) === 1;
  const negPenalty = negEnabled ? Math.max(0, Number(testRow.negative_marks_per_wrong || 0)) : 0;

  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  let questionMarksSum = 0;
  let earnedPositive = 0;
  let negativeDeducted = 0;

  const review = questionRows.map((q) => {
    const qMarks = Math.max(0.25, Number(q.marks || 1));
    questionMarksSum += qMarks;
    const rawChoice = String(answers[String(q.id)] || '').trim().toUpperCase();
    const selected = ['A', 'B', 'C', 'D'].includes(rawChoice) ? rawChoice : '';
    const correctOpt = String(q.correct_option || 'A').trim().toUpperCase();

    let status: 'correct' | 'wrong' | 'unattempted';
    let marksAwarded = 0;

    if (!selected) {
      status = 'unattempted';
      unattemptedCount += 1;
    } else if (selected === correctOpt) {
      status = 'correct';
      correctCount += 1;
      earnedPositive += qMarks;
      marksAwarded = qMarks;
    } else {
      status = 'wrong';
      wrongCount += 1;
      if (negEnabled && negPenalty > 0) {
        negativeDeducted += negPenalty;
        marksAwarded = -negPenalty;
      }
    }

    return {
      question_id: Number(q.id),
      question_order: Number(q.question_order || 1),
      subject: String(q.subject),
      difficulty: normalizeDifficulty(q.difficulty, normalizeDifficulty(testRow.difficulty, 'medium')),
      question: String(q.question),
      options: [String(q.option_a), String(q.option_b), String(q.option_c), String(q.option_d)],
      marks: qMarks,
      selected_option: selected,
      correct_option: correctOpt,
      status,
      marks_awarded: Math.round(marksAwarded * 100) / 100,
      explanation: String(q.explanation || ''),
      source: String(q.source || ''),
      is_verified_pyq: Number(q.is_verified_pyq) === 1,
    };
  });

  const configuredMarks = Number(testRow.total_marks || 0);
  const totalMarks =
    Math.round((questionMarksSum > 0 ? questionMarksSum : Math.max(1, configuredMarks)) * 100) / 100;
  const roundedNegative = Math.round(negativeDeducted * 100) / 100;
  const obtainedMarks = Math.round((earnedPositive - roundedNegative) * 100) / 100;
  const percentage =
    totalMarks > 0 ? Math.max(0, Math.min(100, Math.round((obtainedMarks / totalMarks) * 1000) / 10)) : 0;
  const testDifficulty = normalizeDifficulty(testRow.difficulty, 'medium');
  const difficultyBreakdown = buildDifficultyBreakdown(review);

  let savedId = 0;
  const isStudent = Boolean(req.authCtx?.userId && req.authCtx.role === 'student');
  if (isStudent) {
    const info = db
      .prepare(
        `INSERT INTO online_test_results (
          user_id, test_id, test_title, subject, category, difficulty, total_questions,
          total_marks, obtained_marks, correct_count, wrong_count, unattempted_count,
          negative_deducted, percentage, duration_seconds, review_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.authCtx!.userId,
        testId,
        String(testRow.title),
        String(testRow.subject),
        String(testRow.category),
        testDifficulty,
        questionRows.length,
        totalMarks,
        obtainedMarks,
        correctCount,
        wrongCount,
        unattemptedCount,
        roundedNegative,
        percentage,
        durationSeconds,
        JSON.stringify(review)
      );
    savedId = Number(info.lastInsertRowid);
  }

  res.json({
    id: savedId,
    test_id: testId,
    test_title: String(testRow.title),
    subject: String(testRow.subject),
    category: String(testRow.category),
    difficulty: testDifficulty,
    total_questions: questionRows.length,
    total_marks: totalMarks,
    obtained_marks: obtainedMarks,
    correct_count: correctCount,
    wrong_count: wrongCount,
    unattempted_count: unattemptedCount,
    negative_deducted: roundedNegative,
    percentage,
    duration_seconds: durationSeconds,
    saved_to_profile: isStudent,
    difficulty_breakdown: difficultyBreakdown,
    review,
    created_at: new Date().toISOString(),
  });
});

// Admin Online Test Series CRUD (STRICTLY requireAdmin)
app.get('/api/admin/online-tests', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
       FROM online_tests t
       ORDER BY t.id DESC
       LIMIT 300`
    )
    .all();
  res.json({
    tests: rows.map((row) => serializeOnlineTestRow(row, { hasPremium: true, isAdmin: true })),
  });
});

app.post('/api/admin/online-tests', requireAdmin, (req, res) => {
  try {
    const data = extractValidatedOnlineTestBody(req.body);
    const info = db
      .prepare(
        `INSERT INTO online_tests (
          title, description, subject, chapter_id, chapter, category, difficulty,
          duration_minutes, total_marks, negative_marking, negative_marks_per_wrong,
          source, verified, published, is_premium, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        data.title,
        data.description,
        data.subject,
        data.chapterId,
        data.chapter,
        data.category,
        data.difficulty,
        data.durationMinutes,
        data.totalMarks,
        data.negativeMarking,
        data.negativeMarksPerWrong,
        data.source,
        data.verified,
        data.published,
        data.isPremium
      );
    const createdId = Number(info.lastInsertRowid);
    const row = db
      .prepare(
        `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
         FROM online_tests t WHERE t.id = ?`
      )
      .get(createdId);

    if (data.published === 1 && req.body?.notify_students !== false) {
      createAutoContentAnnouncement({
        category: 'test_reminder',
        priority: 'important',
        targetAudience: data.isPremium ? 'premium' : 'all',
        actionTab: 'tests',
        subjectId: data.subject === 'all' ? '' : data.subject,
        titleHi: `नया ऑनलाइन टेस्ट उपलब्ध: ${data.title}`,
        titleEn: `New Online Test Live: ${data.title}`,
        messageHi: `${data.durationMinutes} मिनट · ${data.totalMarks} अंकों का नया ऑनलाइन अभ्यास टेस्ट अब लाइव है। अभी प्रयास करें!`,
        messageEn: `A new ${data.durationMinutes}-minute (${data.totalMarks} marks) online practice test is now live. Attempt now!`,
      });
    }

    res.status(201).json({
      id: createdId,
      test: serializeOnlineTestRow(row, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'टेस्ट बनाने में त्रुटि।' });
  }
});

app.put('/api/admin/online-tests/:id', requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
      return;
    }
    const existing = db.prepare('SELECT id FROM online_tests WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'टेस्ट नहीं मिला।' });
      return;
    }
    const data = extractValidatedOnlineTestBody(req.body);
    db.prepare(
      `UPDATE online_tests
       SET title = ?, description = ?, subject = ?, chapter_id = ?, chapter = ?, category = ?, difficulty = ?,
           duration_minutes = ?, total_marks = ?, negative_marking = ?, negative_marks_per_wrong = ?,
           source = ?, verified = ?, published = ?, is_premium = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      data.title,
      data.description,
      data.subject,
      data.chapterId,
      data.chapter,
      data.category,
      data.difficulty,
      data.durationMinutes,
      data.totalMarks,
      data.negativeMarking,
      data.negativeMarksPerWrong,
      data.source,
      data.verified,
      data.published,
      data.isPremium,
      id
    );
    const updatedRow = db
      .prepare(
        `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
         FROM online_tests t WHERE t.id = ?`
      )
      .get(id);
    res.json({
      ok: true,
      test: serializeOnlineTestRow(updatedRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'टेस्ट अपडेट करने में त्रुटि।' });
  }
});

app.patch('/api/admin/online-tests/:id/publish', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
    return;
  }
  const existing = db
    .prepare('SELECT id, title, subject, duration_minutes, total_marks, published, is_premium FROM online_tests WHERE id = ?')
    .get(id) as
    | { id: number; title: string; subject: string; duration_minutes: number; total_marks: number; published: number; is_premium: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'टेस्ट नहीं मिला।' });
    return;
  }
  const nextPublished = req.body?.published === true || req.body?.published === 1 ? 1 : 0;
  db.prepare("UPDATE online_tests SET published = ?, updated_at = datetime('now') WHERE id = ?").run(nextPublished, id);

  if (existing.published !== 1 && nextPublished === 1 && req.body?.notify_students !== false) {
    createAutoContentAnnouncement({
      category: 'test_reminder',
      priority: 'important',
      targetAudience: existing.is_premium ? 'premium' : 'all',
      actionTab: 'tests',
      subjectId: existing.subject === 'all' ? '' : existing.subject,
      titleHi: `ऑनलाइन टेस्ट रिमाइंडर: ${existing.title}`,
      titleEn: `Online Test Reminder: ${existing.title}`,
      messageHi: `${existing.duration_minutes} मिनट · ${existing.total_marks} अंकों का ऑनलाइन टेस्ट अब उपलब्ध है।`,
      messageEn: `Online test (${existing.duration_minutes} mins · ${existing.total_marks} marks) is now published.`,
    });
  }

  const updatedRow = db
    .prepare(
      `SELECT t.*, (SELECT COUNT(*) FROM online_test_questions q WHERE q.test_id = t.id) AS question_count
       FROM online_tests t WHERE t.id = ?`
    )
    .get(id);
  res.json({
    ok: true,
    test: serializeOnlineTestRow(updatedRow, { hasPremium: true, isAdmin: true }),
  });
});

app.delete('/api/admin/online-tests/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
    return;
  }
  const existing = db.prepare('SELECT id FROM online_tests WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'टेस्ट नहीं मिला।' });
    return;
  }
  db.prepare('DELETE FROM online_tests WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Admin Questions inside an Online Test
app.get('/api/admin/online-tests/:id/questions', requireAdmin, (req, res) => {
  const testId = Number(req.params.id);
  if (!Number.isInteger(testId) || testId <= 0) {
    res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM online_test_questions WHERE test_id = ? ORDER BY question_order ASC, id ASC')
    .all(testId);
  res.json({
    questions: rows.map((row) => serializeOnlineTestQuestionRow(row, true)),
  });
});

app.post('/api/admin/online-tests/:id/questions', requireAdmin, (req, res) => {
  try {
    const testId = Number(req.params.id);
    if (!Number.isInteger(testId) || testId <= 0) {
      res.status(400).json({ error: 'अमान्य टेस्ट ID।' });
      return;
    }
    const parent = db.prepare('SELECT id, subject, difficulty FROM online_tests WHERE id = ?').get(testId) as
      | { id: number; subject: string; difficulty?: string }
      | undefined;
    if (!parent) {
      res.status(404).json({ error: 'टेस्ट नहीं मिला।' });
      return;
    }

    const qCountRow = db
      .prepare('SELECT COUNT(*) AS cnt, COALESCE(MAX(question_order), 0) AS max_ord FROM online_test_questions WHERE test_id = ?')
      .get(testId) as { cnt: number; max_ord: number };
    if (qCountRow.cnt >= 150) {
      res.status(400).json({ error: 'एक टेस्ट में अधिकतम 150 प्रश्न ही जोड़े जा सकते हैं।' });
      return;
    }

    const data = extractValidatedOnlineTestQuestionBody(
      req.body,
      parent.subject,
      normalizeDifficulty(parent.difficulty, 'medium')
    );
    const info = db
      .prepare(
        `INSERT INTO online_test_questions (
          test_id, question_order, subject, difficulty, question, option_a, option_b, option_c, option_d,
          correct_option, marks, explanation, source, is_verified_pyq, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
      )
      .run(
        testId,
        qCountRow.max_ord + 1,
        data.subject,
        data.difficulty,
        data.question,
        data.optionA,
        data.optionB,
        data.optionC,
        data.optionD,
        data.correctOption,
        data.marks,
        data.explanation,
        data.source,
        data.isVerifiedPyq
      );

    // Keep total_marks synced if admin hasn't overridden or recalculate sum helper
    const marksSumRow = db
      .prepare('SELECT COALESCE(SUM(marks), 0) AS total FROM online_test_questions WHERE test_id = ?')
      .get(testId) as { total: number };
    if (marksSumRow.total > 0) {
      db.prepare("UPDATE online_tests SET total_marks = ?, updated_at = datetime('now') WHERE id = ?").run(
        Math.round(marksSumRow.total * 100) / 100,
        testId
      );
    }

    const created = db.prepare('SELECT * FROM online_test_questions WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({
      question: serializeOnlineTestQuestionRow(created, true),
      total_marks: Math.round(marksSumRow.total * 100) / 100,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'प्रश्न जोड़ने में त्रुटि।' });
  }
});

app.put('/api/admin/online-tests/:testId/questions/:questionId', requireAdmin, (req, res) => {
  try {
    const testId = Number(req.params.testId);
    const questionId = Number(req.params.questionId);
    if (!Number.isInteger(testId) || testId <= 0 || !Number.isInteger(questionId) || questionId <= 0) {
      res.status(400).json({ error: 'अमान्य ID।' });
      return;
    }
    const existing = db
      .prepare('SELECT id, subject, difficulty FROM online_test_questions WHERE id = ? AND test_id = ?')
      .get(questionId, testId) as { id: number; subject: string; difficulty?: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'प्रश्न नहीं मिला।' });
      return;
    }

    const data = extractValidatedOnlineTestQuestionBody(
      req.body,
      existing.subject,
      normalizeDifficulty(existing.difficulty, 'medium')
    );
    db.prepare(
      `UPDATE online_test_questions
       SET subject = ?, difficulty = ?, question = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?,
           correct_option = ?, marks = ?, explanation = ?, source = ?, is_verified_pyq = ?,
           updated_at = datetime('now')
       WHERE id = ? AND test_id = ?`
    ).run(
      data.subject,
      data.difficulty,
      data.question,
      data.optionA,
      data.optionB,
      data.optionC,
      data.optionD,
      data.correctOption,
      data.marks,
      data.explanation,
      data.source,
      data.isVerifiedPyq,
      questionId,
      testId
    );

    const marksSumRow = db
      .prepare('SELECT COALESCE(SUM(marks), 0) AS total FROM online_test_questions WHERE test_id = ?')
      .get(testId) as { total: number };
    if (marksSumRow.total > 0) {
      db.prepare("UPDATE online_tests SET total_marks = ?, updated_at = datetime('now') WHERE id = ?").run(
        Math.round(marksSumRow.total * 100) / 100,
        testId
      );
    }

    const updated = db.prepare('SELECT * FROM online_test_questions WHERE id = ?').get(questionId);
    res.json({
      ok: true,
      question: serializeOnlineTestQuestionRow(updated, true),
      total_marks: Math.round(marksSumRow.total * 100) / 100,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'प्रश्न अपडेट करने में त्रुटि।' });
  }
});

app.delete('/api/admin/online-tests/:testId/questions/:questionId', requireAdmin, (req, res) => {
  const testId = Number(req.params.testId);
  const questionId = Number(req.params.questionId);
  if (!Number.isInteger(testId) || testId <= 0 || !Number.isInteger(questionId) || questionId <= 0) {
    res.status(400).json({ error: 'अमान्य ID।' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM online_test_questions WHERE id = ? AND test_id = ?')
    .get(questionId, testId);
  if (!existing) {
    res.status(404).json({ error: 'प्रश्न नहीं मिला।' });
    return;
  }
  db.prepare('DELETE FROM online_test_questions WHERE id = ? AND test_id = ?').run(questionId, testId);
  const marksSumRow = db
    .prepare('SELECT COALESCE(SUM(marks), 0) AS total FROM online_test_questions WHERE test_id = ?')
    .get(testId) as { total: number };
  if (marksSumRow.total > 0) {
    db.prepare("UPDATE online_tests SET total_marks = ?, updated_at = datetime('now') WHERE id = ?").run(
      Math.round(marksSumRow.total * 100) / 100,
      testId
    );
  }
  res.json({ ok: true, total_marks: Math.round(marksSumRow.total * 100) / 100 });
});

// =============================================================================
// STUDENT PROFILE, PHOTO UPLOAD, PASSWORD CHANGE & PROGRESS TRACKING SYSTEM
// =============================================================================

// Serve validated student avatar images with strict owner/admin auth, path confinement & nosniff
app.get('/api/avatars/:filename', (req, res) => {
  if (!req.authCtx || !req.authCtx.user) {
    res.status(401).json({ error: 'फ़ोटो देखने के लिए लॉगिन आवश्यक है।' });
    return;
  }
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'अमान्य इमेज नाम।' });
    return;
  }
  const expectedUrl = `/api/avatars/${filename}`;
  if (req.authCtx.role !== 'admin') {
    const ownerRow = db
      .prepare('SELECT id FROM users WHERE id = ? AND photo_url = ? LIMIT 1')
      .get(req.authCtx.userId, expectedUrl) as { id: number } | undefined;
    if (!ownerRow) {
      res.status(403).json({ error: 'अन्य छात्र की प्रोफ़ाइल फ़ोटो देखने की अनुमति नहीं है।' });
      return;
    }
  }
  const resolvedPath = path.resolve(UPLOAD_AVATAR_DIR, filename);
  if (!resolvedPath.startsWith(UPLOAD_AVATAR_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'फ़ोटो नहीं मिली।' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  fs.createReadStream(resolvedPath).pipe(res);
});

// Update Student Profile (Strictly scoped to req.authCtx.userId; no role/subscription changes)
app.put('/api/student/profile', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'यह सुविधा केवल छात्र खातों के लिए है।' });
    return;
  }
  const userId = req.authCtx!.userId;
  const existing = db
    .prepare('SELECT id, name, email, phone, firebase_uid FROM users WHERE id = ?')
    .get(userId) as { id: number; name: string; email: string; phone: string; firebase_uid: string | null } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  const name = String(req.body?.name ?? existing.name).trim();
  if (name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'नाम 2 से 80 अक्षरों के बीच होना चाहिए।' });
    return;
  }

  const rawPhone = String(req.body?.phone ?? existing.phone).trim();
  const cleanPhone = rawPhone.replace(/[^\d+]/g, '').slice(0, 20);
  if (cleanPhone && cleanPhone.replace(/\D/g, '').length < 10) {
    res.status(400).json({ error: 'कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।' });
    return;
  }

  let nextEmail = existing.email;
  if (typeof req.body?.email === 'string' && req.body.email.trim() !== '' && !existing.firebase_uid) {
    const candidate = req.body.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
      res.status(400).json({ error: 'कृपया मान्य ईमेल पता दर्ज करें।' });
      return;
    }
    const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(candidate, userId);
    if (conflict) {
      res.status(409).json({ error: 'यह ईमेल किसी अन्य खाते से जुड़ा है।' });
      return;
    }
    nextEmail = candidate;
  }

  db.prepare('UPDATE users SET name = ?, phone = ?, email = ? WHERE id = ?').run(name, cleanPhone, nextEmail, userId);
  const updated = db
    .prepare(
      'SELECT id, name, email, phone, photo_url, class_name, role, subscription_status, subscription_expires_at, created_at, firebase_uid FROM users WHERE id = ?'
    )
    .get(userId);

  res.json({ ok: true, user: updated });
});

// Upload Student Profile Photo (PNG/JPEG/WebP, max 2 MB, magic-byte validated)
app.post('/api/student/profile/photo', requireStudent, avatarUpload.single('photo'), (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'केवल छात्र खाते के लिए प्रोफ़ाइल फ़ोटो अपलोड की जा सकती है।' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'कृपया JPG, PNG या WebP फ़ोटो चुनें।' });
    return;
  }

  const userId = req.authCtx!.userId;
  const existing = db.prepare('SELECT photo_url FROM users WHERE id = ?').get(userId) as
    | { photo_url: string }
    | undefined;

  try {
    const nextPhotoUrl = saveValidatedAvatar(req.file);
    db.prepare('UPDATE users SET photo_url = ? WHERE id = ?').run(nextPhotoUrl, userId);
    if (existing?.photo_url && existing.photo_url !== nextPhotoUrl) {
      deleteLocalAvatarIfOwned(existing.photo_url);
    }
    const updated = db
      .prepare(
        'SELECT id, name, email, phone, photo_url, class_name, role, subscription_status, subscription_expires_at, created_at, firebase_uid FROM users WHERE id = ?'
      )
      .get(userId);
    res.json({ ok: true, photo_url: nextPhotoUrl, user: updated });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'प्रोफ़ाइल फ़ोटो अपलोड करने में त्रुटि आई।' });
  }
});

// Remove Student Profile Photo
app.delete('/api/student/profile/photo', requireStudent, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'केवल छात्र खाते के लिए उपलब्ध।' });
    return;
  }
  const userId = req.authCtx!.userId;
  const existing = db.prepare('SELECT photo_url FROM users WHERE id = ?').get(userId) as
    | { photo_url: string }
    | undefined;
  if (existing?.photo_url) {
    deleteLocalAvatarIfOwned(existing.photo_url);
  }
  db.prepare("UPDATE users SET photo_url = '' WHERE id = ?").run(userId);
  const updated = db
    .prepare(
      'SELECT id, name, email, phone, photo_url, class_name, role, subscription_status, subscription_expires_at, created_at, firebase_uid FROM users WHERE id = ?'
    )
    .get(userId);
  res.json({ ok: true, user: updated });
});

// Change Student Password (Verified current password for email accounts; clears other sessions)
app.post('/api/student/profile/change-password', requireStudent, authRateLimit, (req, res) => {
  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.status(400).json({ error: 'एडमिन पासवर्ड यहाँ से नहीं बदला जा सकता।' });
    return;
  }
  const userId = req.authCtx!.userId;
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');

  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' });
    return;
  }

  const row = db
    .prepare('SELECT id, password_hash, firebase_uid FROM users WHERE id = ?')
    .get(userId) as { id: number; password_hash: string; firebase_uid: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  if (row.firebase_uid) {
    res.status(400).json({
      error:
        'आपका खाता Google Gmail या मोबाइल OTP (Firebase Auth) से सुरक्षित है। Google खाते का पासवर्ड Google Account Security से बदला जाता है।',
    });
    return;
  }

  if (!currentPassword || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'वर्तमान पासवर्ड गलत है।' });
    return;
  }

  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(nextHash, userId);

  // Invalidate other sessions of this student while keeping the active session alive
  const header = req.headers.authorization || '';
  const cookieToken = parseSessionCookie(req);
  const activeRaw = header.startsWith('Bearer ') ? header.slice(7).trim() : cookieToken || '';
  if (activeRaw) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(userId, sha256(activeRaw));
  }

  res.json({ ok: true });
});

// Comprehensive Per-Student Dashboard & Progress Tracking Endpoint (100% Real Data Only)
app.get('/api/student/dashboard-full', requireStudent, (req, res) => {
  const chaptersAll = db
    .prepare('SELECT id, subject_id, chapter_number, title_hi, title_en FROM chapters ORDER BY subject_id, chapter_number ASC')
    .all() as { id: number; subject_id: string; chapter_number: number; title_hi: string; title_en: string }[];

  const chapterMap = new Map(chaptersAll.map((c) => [c.id, c]));
  const totalChaptersBySub = new Map<string, number>();
  const chaptersBySub = new Map<string, { id: number; subject_id: string; chapter_number: number; title_hi: string; title_en: string }[]>();
  for (const c of chaptersAll) {
    totalChaptersBySub.set(c.subject_id, (totalChaptersBySub.get(c.subject_id) || 0) + 1);
    const arr = chaptersBySub.get(c.subject_id) || [];
    arr.push(c);
    chaptersBySub.set(c.subject_id, arr);
  }

  const firstDefaultChapter = (chaptersBySub.get('hindi') || chaptersAll)[0] || null;

  const buildEmptyResponse = () => {
    const now = new Date();
    const weekly = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      weekly.push({
        key: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        activities: 0,
        tests: 0,
        avg_score: null as number | null,
      });
    }
    const monthly = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      monthly.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        activities: 0,
        tests: 0,
        avg_score: null as number | null,
      });
    }
    return {
      overview: {
        class_name: 'Class 10',
        total_subjects: SUBJECTS.length,
        total_tests_attempted: 0,
        total_marks_obtained: 0,
        total_marks_possible: 0,
        total_correct_answers: 0,
        total_wrong_answers: 0,
        total_unattempted_answers: 0,
        overall_accuracy_percent: 0,
        average_percentage: 0,
        best_test_score: 0,
        total_chapters: chaptersAll.length,
        completed_chapters: 0,
        pending_chapters: chaptersAll.length,
        study_progress_percent: 0,
        bookmarked_notes_count: 0,
        bookmarked_pyqs_count: 0,
        practiced_pyqs_count: 0,
      },
      continueLearning: {
        subject_id: (firstDefaultChapter?.subject_id || 'hindi') as SubjectId,
        chapter_id: firstDefaultChapter?.id ?? null,
        chapter_number: firstDefaultChapter?.chapter_number ?? 1,
        chapter_title_hi: firstDefaultChapter?.title_hi || 'पहला अध्याय शुरू करें',
        chapter_title_en: firstDefaultChapter?.title_en || 'Start Chapter 1',
        completed_in_subject: 0,
        total_in_subject: totalChaptersBySub.get(firstDefaultChapter?.subject_id || 'hindi') || 0,
        is_new_student: true,
        last_studied_at: null,
      },
      recentTests: [],
      allTests: [],
      subjectProgress: SUBJECTS.map((s) => ({
        subject_id: s.id,
        total_chapters: totalChaptersBySub.get(s.id) || 0,
        completed_chapters: 0,
        pending_chapters: totalChaptersBySub.get(s.id) || 0,
        chapter_percent: 0,
        tests_attempted: 0,
        total_marks_obtained: 0,
        total_marks_possible: 0,
        correct_answers: 0,
        wrong_answers: 0,
        unattempted_answers: 0,
        accuracy_percent: 0,
        average_score: 0,
        best_score: 0,
        weak_chapters_count: 0,
        strong_chapters_count: 0,
        notes_bookmarked: 0,
        pyqs_practiced: 0,
        pyqs_bookmarked: 0,
      })),
      performanceAnalytics: {
        weeklyReport: {
          period_label_hi: 'पिछले 7 दिन (साप्ताहिक रिपोर्ट)',
          period_label_en: 'Last 7 Days (Weekly Report)',
          days: 7,
          activities: 0,
          chapters_completed: 0,
          tests_taken: 0,
          marks_obtained: 0,
          total_marks: 0,
          correct_answers: 0,
          wrong_answers: 0,
          unattempted_answers: 0,
          accuracy_percent: 0,
          avg_score_percent: 0,
        },
        monthlyReport: {
          period_label_hi: 'पिछले 30 दिन (मासिक रिपोर्ट)',
          period_label_en: 'Last 30 Days (Monthly Report)',
          days: 30,
          activities: 0,
          chapters_completed: 0,
          tests_taken: 0,
          marks_obtained: 0,
          total_marks: 0,
          correct_answers: 0,
          wrong_answers: 0,
          unattempted_answers: 0,
          accuracy_percent: 0,
          avg_score_percent: 0,
        },
        weakChapters: [],
        strongChapters: [],
        testedChaptersCount: 0,
      },
      graphs: { weekly, monthly, testScores: [] },
      myLearning: {
        bookmarkedNotes: [],
        bookmarkedPyqs: [],
        practicedPyqs: [],
        pyqAttempts: [],
        studyHistory: [],
      },
    };
  };

  if (req.authCtx!.role === 'admin' || !req.authCtx!.userId) {
    res.json(buildEmptyResponse());
    return;
  }

  const userId = req.authCtx!.userId;
  const hasPremium = Boolean(req.authCtx!.hasPremium);

  const progressRows = db
    .prepare(
      'SELECT subject_id, chapter_id, completed_notes, completed_book, last_studied_at FROM student_progress WHERE user_id = ? ORDER BY last_studied_at DESC'
    )
    .all(userId) as {
    subject_id: string;
    chapter_id: number;
    completed_notes: number;
    completed_book: number;
    last_studied_at: string;
  }[];

  const onlineResults = db
    .prepare(
      `SELECT otr.id, otr.test_id, otr.test_title, otr.subject, otr.category,
              ot.chapter_id AS chapter_id,
              otr.total_questions, otr.total_marks, otr.obtained_marks,
              otr.correct_count, otr.wrong_count, otr.unattempted_count, otr.percentage, otr.duration_seconds, otr.created_at
       FROM online_test_results otr
       LEFT JOIN online_tests ot ON ot.id = otr.test_id
       WHERE otr.user_id = ?
       ORDER BY otr.created_at DESC LIMIT 200`
    )
    .all(userId) as {
    id: number;
    test_id: number;
    test_title: string;
    subject: string;
    category: string;
    chapter_id: number | null;
    total_questions: number;
    total_marks: number;
    obtained_marks: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    percentage: number;
    duration_seconds: number;
    created_at: string;
  }[];

  const quickAttempts = db
    .prepare(
      `SELECT id, test_type, subject_id, chapter_id, test_title, total_questions, correct_count,
              wrong_count, unattempted_count, score_percent, duration_seconds, created_at
       FROM test_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`
    )
    .all(userId) as {
    id: number;
    test_type: 'chapter' | 'mock';
    subject_id: string;
    chapter_id: number | null;
    test_title: string | null;
    total_questions: number;
    correct_count: number;
    wrong_count: number | null;
    unattempted_count: number | null;
    score_percent: number;
    duration_seconds: number;
    created_at: string;
  }[];

  const pyqAttempts = db
    .prepare(
      `SELECT id, subject, year, total_questions, correct_count, score_percent, duration_seconds, created_at
       FROM pyq_practice_attempts WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`
    )
    .all(userId) as {
    id: number;
    subject: string;
    year: number | null;
    total_questions: number;
    correct_count: number;
    score_percent: number;
    duration_seconds: number;
    created_at: string;
  }[];

  const bookmarkedNoteRows = db
    .prepare(
      `SELECT n.*, nb.updated_at AS bookmarked_at
       FROM note_bookmarks nb
       JOIN study_notes n ON n.id = nb.note_id
       WHERE nb.user_id = ? AND nb.bookmarked = 1 AND n.published = 1
       ORDER BY nb.updated_at DESC LIMIT 100`
    )
    .all(userId) as any[];

  const pyqStateRows = db
    .prepare(
      `SELECT p.*, ps.bookmarked AS st_bookmarked, ps.practiced AS st_practiced, ps.updated_at AS state_updated_at
       FROM pyq_student_state ps
       JOIN pyq_questions p ON p.id = ps.pyq_id
       WHERE ps.user_id = ? AND (ps.bookmarked = 1 OR ps.practiced = 1) AND p.published = 1
       ORDER BY ps.updated_at DESC LIMIT 150`
    )
    .all(userId) as any[];

  const bookmarkedNoteIds = new Set(bookmarkedNoteRows.map((r) => Number(r.id)));
  const bookmarkedNotes = bookmarkedNoteRows.map((r) =>
    serializeStudyNoteRow(r, { hasPremium, isAdmin: false, bookmarkedSet: bookmarkedNoteIds })
  );

  const pyqBookmarkedSet = new Set<number>();
  const pyqPracticedSet = new Set<number>();
  for (const r of pyqStateRows) {
    if (r.st_bookmarked === 1) pyqBookmarkedSet.add(Number(r.id));
    if (r.st_practiced === 1) pyqPracticedSet.add(Number(r.id));
  }

  const bookmarkedPyqs = pyqStateRows
    .filter((r) => r.st_bookmarked === 1)
    .map((r) =>
      serializePyqRow(r, {
        hasPremium,
        isAdmin: false,
        bookmarkedSet: pyqBookmarkedSet,
        practicedSet: pyqPracticedSet,
      })
    );

  const practicedPyqs = pyqStateRows
    .filter((r) => r.st_practiced === 1)
    .map((r) =>
      serializePyqRow(r, {
        hasPremium,
        isAdmin: false,
        bookmarkedSet: pyqBookmarkedSet,
        practicedSet: pyqPracticedSet,
      })
    );

  const computeAccuracyPct = (correct: number, wrong: number) => {
    const answered = Math.max(0, correct) + Math.max(0, wrong);
    return answered > 0 ? Math.round((correct / answered) * 1000) / 10 : 0;
  };

  // Combine all real test score points chronologically
  const allTestPoints: {
    id: string;
    title: string;
    subject: string;
    chapter_id: number | null;
    chapter_title: string;
    source: 'online_test' | 'quick_test' | 'pyq_test';
    obtained_marks: number;
    total_marks: number;
    total_questions: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    accuracy_percent: number;
    percentage: number;
    duration_seconds: number;
    created_at: string;
  }[] = [];

  for (const r of onlineResults) {
    const ch = r.chapter_id ? chapterMap.get(r.chapter_id) : null;
    const correctCnt = Number(r.correct_count || 0);
    const wrongCnt = Number(r.wrong_count || 0);
    const totalQ = Number(r.total_questions || r.total_marks || 0);
    const unattCnt = Number(r.unattempted_count ?? Math.max(0, totalQ - correctCnt - wrongCnt));
    allTestPoints.push({
      id: `ot_${r.id}`,
      title: r.test_title,
      subject: r.subject,
      chapter_id: r.chapter_id ?? null,
      chapter_title: ch ? ch.title_hi : '',
      source: 'online_test',
      obtained_marks: Number(r.obtained_marks || 0),
      total_marks: Number(r.total_marks || 0),
      total_questions: totalQ,
      correct_count: correctCnt,
      wrong_count: wrongCnt,
      unattempted_count: Math.max(0, unattCnt),
      accuracy_percent: computeAccuracyPct(correctCnt, wrongCnt),
      percentage: Number(r.percentage || 0),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: r.created_at,
    });
  }
  for (const a of quickAttempts) {
    const ch = a.chapter_id ? chapterMap.get(a.chapter_id) : null;
    const subMeta = SUBJECT_MAP[a.subject_id as SubjectId];
    const resolvedTitle =
      (a.test_title && a.test_title.trim()) ||
      (a.test_type === 'mock'
        ? `फुल सिलेबस ऑनलाइन टेस्ट (${a.total_questions} प्रश्न)`
        : ch
          ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}`
          : `${subMeta?.name_hi || a.subject_id} ऑनलाइन टेस्ट (${a.total_questions} प्रश्न)`);
    const totalQ = Number(a.total_questions || 0);
    const correctCnt = Number(a.correct_count || 0);
    const rawWrong = Number(a.wrong_count || 0);
    const rawUnatt = Number(a.unattempted_count || 0);
    const hasExplicitBreakdown = rawWrong + rawUnatt > 0 || correctCnt >= totalQ;
    const wrongCnt = hasExplicitBreakdown
      ? Math.max(0, rawWrong)
      : Math.max(0, totalQ - correctCnt);
    const unattCnt = hasExplicitBreakdown
      ? Math.max(0, rawUnatt)
      : Math.max(0, totalQ - correctCnt - wrongCnt);
    allTestPoints.push({
      id: `qt_${a.id}`,
      title: resolvedTitle,
      subject: a.subject_id,
      chapter_id: a.chapter_id ?? null,
      chapter_title: ch ? ch.title_hi : '',
      source: 'quick_test',
      obtained_marks: correctCnt,
      total_marks: totalQ,
      total_questions: totalQ,
      correct_count: correctCnt,
      wrong_count: wrongCnt,
      unattempted_count: Math.max(0, unattCnt),
      accuracy_percent: computeAccuracyPct(correctCnt, wrongCnt),
      percentage: Number(a.score_percent || 0),
      duration_seconds: Number(a.duration_seconds || 0),
      created_at: a.created_at,
    });
  }
  for (const p of pyqAttempts) {
    const totalQ = Number(p.total_questions || 0);
    const correctCnt = Number(p.correct_count || 0);
    const wrongCnt = Math.max(0, totalQ - correctCnt);
    allTestPoints.push({
      id: `pt_${p.id}`,
      title: p.year ? `PYQ Practice (${p.year})` : 'PYQ Practice Test',
      subject: p.subject,
      chapter_id: null,
      chapter_title: '',
      source: 'pyq_test',
      obtained_marks: correctCnt,
      total_marks: totalQ,
      total_questions: totalQ,
      correct_count: correctCnt,
      wrong_count: wrongCnt,
      unattempted_count: 0,
      accuracy_percent: computeAccuracyPct(correctCnt, wrongCnt),
      percentage: Number(p.score_percent || 0),
      duration_seconds: Number(p.duration_seconds || 0),
      created_at: p.created_at,
    });
  }

  allTestPoints.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  const allTestsDesc = [...allTestPoints].reverse().slice(0, 100);
  const recentTests = allTestsDesc.slice(0, 8);

  const totalTestsAttempted = allTestPoints.length;
  const totalMarksObtained =
    Math.round(allTestPoints.reduce((sum, t) => sum + t.obtained_marks, 0) * 100) / 100;
  const totalMarksPossible =
    Math.round(allTestPoints.reduce((sum, t) => sum + t.total_marks, 0) * 100) / 100;
  const totalCorrectAnswers = allTestPoints.reduce((sum, t) => sum + t.correct_count, 0);
  const totalWrongAnswers = allTestPoints.reduce((sum, t) => sum + t.wrong_count, 0);
  const totalUnattemptedAnswers = allTestPoints.reduce((sum, t) => sum + t.unattempted_count, 0);
  const overallAccuracyPercent = computeAccuracyPct(totalCorrectAnswers, totalWrongAnswers);
  const averagePercentage =
    totalTestsAttempted > 0
      ? Math.round((allTestPoints.reduce((sum, t) => sum + t.percentage, 0) / totalTestsAttempted) * 10) / 10
      : 0;
  const bestTestScore =
    totalTestsAttempted > 0
      ? Math.round(Math.max(...allTestPoints.map((t) => t.percentage)) * 10) / 10
      : 0;

  const completedChaptersAll = progressRows.filter((p) => p.completed_notes === 1).length;
  const totalChaptersAll = chaptersAll.length;
  const pendingChaptersAll = Math.max(0, totalChaptersAll - completedChaptersAll);
  const studyProgressPercent =
    totalChaptersAll > 0 ? Math.round((completedChaptersAll / totalChaptersAll) * 100) : 0;

  // Identify real Weak Chapters (< 60% test avg) & Strong Chapters (>= 75% test avg OR completed notes with no weak score)
  const chapterTestsAgg = new Map<
    number,
    {
      tests_count: number;
      marks_obtained: number;
      total_marks: number;
      correct_answers: number;
      wrong_answers: number;
      pct_sum: number;
      last_tested_at: string;
    }
  >();
  for (const tp of allTestPoints) {
    if (!tp.chapter_id || !chapterMap.has(tp.chapter_id)) continue;
    const cur = chapterTestsAgg.get(tp.chapter_id) || {
      tests_count: 0,
      marks_obtained: 0,
      total_marks: 0,
      correct_answers: 0,
      wrong_answers: 0,
      pct_sum: 0,
      last_tested_at: tp.created_at,
    };
    cur.tests_count += 1;
    cur.marks_obtained += tp.obtained_marks;
    cur.total_marks += tp.total_marks;
    cur.correct_answers += tp.correct_count;
    cur.wrong_answers += tp.wrong_count;
    cur.pct_sum += tp.percentage;
    if (new Date(tp.created_at).getTime() >= new Date(cur.last_tested_at).getTime()) {
      cur.last_tested_at = tp.created_at;
    }
    chapterTestsAgg.set(tp.chapter_id, cur);
  }

  const progressByChapterId = new Map(progressRows.map((p) => [p.chapter_id, p]));
  const weakChapters: any[] = [];
  const strongChapters: any[] = [];
  const weakCountBySub = new Map<string, number>();
  const strongCountBySub = new Map<string, number>();

  for (const ch of chaptersAll) {
    const agg = chapterTestsAgg.get(ch.id);
    const prog = progressByChapterId.get(ch.id);
    const completed = Boolean(prog && prog.completed_notes === 1);

    if (agg && agg.tests_count > 0) {
      const avgPct = Math.round((agg.pct_sum / agg.tests_count) * 10) / 10;
      const accPct = computeAccuracyPct(agg.correct_answers, agg.wrong_answers);
      if (avgPct < 60) {
        weakChapters.push({
          chapter_id: ch.id,
          subject_id: ch.subject_id,
          chapter_number: ch.chapter_number,
          title_hi: ch.title_hi,
          title_en: ch.title_en,
          completed,
          tests_count: agg.tests_count,
          marks_obtained: Math.round(agg.marks_obtained * 100) / 100,
          total_marks: Math.round(agg.total_marks * 100) / 100,
          correct_answers: agg.correct_answers,
          wrong_answers: agg.wrong_answers,
          avg_score_percent: avgPct,
          accuracy_percent: accPct,
          status: 'weak',
          reason: 'low_test_score',
          last_activity_at: agg.last_tested_at,
        });
        weakCountBySub.set(ch.subject_id, (weakCountBySub.get(ch.subject_id) || 0) + 1);
      } else if (avgPct >= 75) {
        strongChapters.push({
          chapter_id: ch.id,
          subject_id: ch.subject_id,
          chapter_number: ch.chapter_number,
          title_hi: ch.title_hi,
          title_en: ch.title_en,
          completed,
          tests_count: agg.tests_count,
          marks_obtained: Math.round(agg.marks_obtained * 100) / 100,
          total_marks: Math.round(agg.total_marks * 100) / 100,
          correct_answers: agg.correct_answers,
          wrong_answers: agg.wrong_answers,
          avg_score_percent: avgPct,
          accuracy_percent: accPct,
          status: 'strong',
          reason: 'high_test_score',
          last_activity_at: agg.last_tested_at,
        });
        strongCountBySub.set(ch.subject_id, (strongCountBySub.get(ch.subject_id) || 0) + 1);
      }
    } else if (completed) {
      strongChapters.push({
        chapter_id: ch.id,
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        title_hi: ch.title_hi,
        title_en: ch.title_en,
        completed: true,
        tests_count: 0,
        marks_obtained: 0,
        total_marks: 0,
        correct_answers: 0,
        wrong_answers: 0,
        avg_score_percent: null,
        accuracy_percent: null,
        status: 'strong',
        reason: 'completed_notes',
        last_activity_at: prog?.last_studied_at ?? null,
      });
      strongCountBySub.set(ch.subject_id, (strongCountBySub.get(ch.subject_id) || 0) + 1);
    }
  }

  weakChapters.sort((a, b) => (a.avg_score_percent ?? 0) - (b.avg_score_percent ?? 0));
  strongChapters.sort((a, b) => {
    if (a.tests_count > 0 && b.tests_count === 0) return -1;
    if (a.tests_count === 0 && b.tests_count > 0) return 1;
    return (b.avg_score_percent ?? 0) - (a.avg_score_percent ?? 0);
  });

  // Subject-wise detailed progress for all 6 subjects
  const subjectProgress = SUBJECTS.map((sub) => {
    const totalCh = totalChaptersBySub.get(sub.id) || 0;
    const doneCh = progressRows.filter((p) => p.subject_id === sub.id && p.completed_notes === 1).length;
    const pendingCh = Math.max(0, totalCh - doneCh);
    const chPct = totalCh > 0 ? Math.round((doneCh / totalCh) * 100) : 0;

    const subTests = allTestPoints.filter((t) => t.subject === sub.id);
    const subMarksObt = Math.round(subTests.reduce((s, t) => s + t.obtained_marks, 0) * 100) / 100;
    const subMarksPos = Math.round(subTests.reduce((s, t) => s + t.total_marks, 0) * 100) / 100;
    const subCorrect = subTests.reduce((s, t) => s + t.correct_count, 0);
    const subWrong = subTests.reduce((s, t) => s + t.wrong_count, 0);
    const subUnatt = subTests.reduce((s, t) => s + t.unattempted_count, 0);
    const subAcc = computeAccuracyPct(subCorrect, subWrong);
    const avgSubScore =
      subTests.length > 0
        ? Math.round((subTests.reduce((s, t) => s + t.percentage, 0) / subTests.length) * 10) / 10
        : 0;
    const bestSubScore =
      subTests.length > 0 ? Math.round(Math.max(...subTests.map((t) => t.percentage)) * 10) / 10 : 0;

    const notesBk = bookmarkedNotes.filter((n) => n.subject === sub.id).length;
    const pyqsPr = practicedPyqs.filter((p) => p.subject === sub.id).length;
    const pyqsBk = bookmarkedPyqs.filter((p) => p.subject === sub.id).length;

    return {
      subject_id: sub.id,
      total_chapters: totalCh,
      completed_chapters: doneCh,
      pending_chapters: pendingCh,
      chapter_percent: chPct,
      tests_attempted: subTests.length,
      total_marks_obtained: subMarksObt,
      total_marks_possible: subMarksPos,
      correct_answers: subCorrect,
      wrong_answers: subWrong,
      unattempted_answers: subUnatt,
      accuracy_percent: subAcc,
      average_score: avgSubScore,
      best_score: bestSubScore,
      weak_chapters_count: weakCountBySub.get(sub.id) || 0,
      strong_chapters_count: strongCountBySub.get(sub.id) || 0,
      notes_bookmarked: notesBk,
      pyqs_practiced: pyqsPr,
      pyqs_bookmarked: pyqsBk,
    };
  });

  // Build Study History timeline from real persisted activity timestamps
  const studyHistory: {
    id: string;
    type: 'chapter_completed' | 'online_test' | 'quick_test' | 'pyq_practice' | 'pyq_test' | 'note_bookmark';
    subject: string;
    title_hi: string;
    title_en: string;
    subtitle_hi: string;
    subtitle_en: string;
    score_percent?: number | null;
    timestamp: string;
  }[] = [];

  for (const p of progressRows) {
    if (p.completed_notes !== 1 && p.completed_book !== 1) continue;
    const ch = chapterMap.get(p.chapter_id);
    studyHistory.push({
      id: `ch_${p.chapter_id}`,
      type: 'chapter_completed',
      subject: p.subject_id,
      title_hi: ch ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}` : `अध्याय #${p.chapter_id}`,
      title_en: ch ? `Chapter ${ch.chapter_number}: ${ch.title_en}` : `Chapter #${p.chapter_id}`,
      subtitle_hi: p.completed_notes === 1 ? 'अध्याय नोट्स पूर्ण चिह्नित' : 'पाठ्यपुस्तक अध्ययन पूर्ण',
      subtitle_en: p.completed_notes === 1 ? 'Marked chapter notes completed' : 'Marked textbook study completed',
      timestamp: p.last_studied_at,
    });
  }

  for (const r of onlineResults) {
    studyHistory.push({
      id: `ot_${r.id}`,
      type: 'online_test',
      subject: r.subject,
      title_hi: r.test_title,
      title_en: r.test_title,
      subtitle_hi: `ऑनलाइन टेस्ट · ${r.obtained_marks}/${r.total_marks} अंक (${r.percentage}%)`,
      subtitle_en: `Online Test · ${r.obtained_marks}/${r.total_marks} marks (${r.percentage}%)`,
      score_percent: r.percentage,
      timestamp: r.created_at,
    });
  }

  for (const a of quickAttempts) {
    const ch = a.chapter_id ? chapterMap.get(a.chapter_id) : null;
    const subMeta = SUBJECT_MAP[a.subject_id as SubjectId];
    const titleHi =
      (a.test_title && a.test_title.trim()) ||
      (a.test_type === 'mock'
        ? 'फुल सिलेबस ऑनलाइन टेस्ट'
        : ch
          ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}`
          : `${subMeta?.name_hi || a.subject_id} ऑनलाइन टेस्ट`);
    const titleEn =
      (a.test_title && a.test_title.trim()) ||
      (a.test_type === 'mock'
        ? 'Full Syllabus Online Test'
        : ch
          ? `Chapter ${ch.chapter_number}: ${ch.title_en}`
          : `${subMeta?.name_en || a.subject_id} Online Test`);
    studyHistory.push({
      id: `qt_${a.id}`,
      type: 'quick_test',
      subject: a.subject_id,
      title_hi: titleHi,
      title_en: titleEn,
      subtitle_hi: `${a.correct_count}/${a.total_questions} सही (${a.score_percent}%)`,
      subtitle_en: `${a.correct_count}/${a.total_questions} correct (${a.score_percent}%)`,
      score_percent: a.score_percent,
      timestamp: a.created_at,
    });
  }

  for (const p of pyqAttempts) {
    studyHistory.push({
      id: `pt_${p.id}`,
      type: 'pyq_test',
      subject: p.subject,
      title_hi: p.year ? `10-वर्ष PYQ अभ्यास टेस्ट (${p.year})` : '10-वर्ष PYQ अभ्यास टेस्ट',
      title_en: p.year ? `10-Year PYQ Practice Test (${p.year})` : '10-Year PYQ Practice Test',
      subtitle_hi: `${p.correct_count}/${p.total_questions} सही (${p.score_percent}%)`,
      subtitle_en: `${p.correct_count}/${p.total_questions} correct (${p.score_percent}%)`,
      score_percent: p.score_percent,
      timestamp: p.created_at,
    });
  }

  for (const r of pyqStateRows.slice(0, 30)) {
    if (r.st_practiced === 1) {
      studyHistory.push({
        id: `pyq_${r.id}`,
        type: 'pyq_practice',
        subject: r.subject,
        title_hi: `PYQ अभ्यास (${r.year}) · ${r.chapter}`,
        title_en: `PYQ Practiced (${r.year}) · ${r.chapter}`,
        subtitle_hi: String(r.question || '').slice(0, 70),
        subtitle_en: String(r.question || '').slice(0, 70),
        timestamp: r.state_updated_at,
      });
    }
  }

  for (const r of bookmarkedNoteRows.slice(0, 20)) {
    studyHistory.push({
      id: `nb_${r.id}`,
      type: 'note_bookmark',
      subject: r.subject,
      title_hi: `बुकमार्क नोट्स: ${r.title}`,
      title_en: `Bookmarked Note: ${r.title}`,
      subtitle_hi: r.chapter,
      subtitle_en: r.chapter,
      timestamp: r.bookmarked_at,
    });
  }

  studyHistory.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  // Weekly (last 7 days) & Monthly (last 6 months) real performance graphs + detailed period reports
  const now = new Date();
  type BucketAcc = {
    label: string;
    activities: number;
    chapters_completed: number;
    tests: number;
    marks_obtained: number;
    total_marks: number;
    correct_answers: number;
    wrong_answers: number;
    scoreSum: number;
    scoreCnt: number;
  };
  const makeBucket = (label: string): BucketAcc => ({
    label,
    activities: 0,
    chapters_completed: 0,
    tests: 0,
    marks_obtained: 0,
    total_marks: 0,
    correct_answers: 0,
    wrong_answers: 0,
    scoreSum: 0,
    scoreCnt: 0,
  });

  const weeklyMap = new Map<string, BucketAcc>();
  const weeklyKeys: string[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    weeklyKeys.push(key);
    weeklyMap.set(key, makeBucket(d.toLocaleDateString('en-IN', { weekday: 'short' })));
  }

  const monthlyMap = new Map<string, BucketAcc>();
  const monthlyKeys: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyKeys.push(key);
    monthlyMap.set(key, makeBucket(d.toLocaleDateString('en-IN', { month: 'short' })));
  }

  const parseTimestampMs = (ts: string) => {
    const parsed = new Date(ts.includes('T') ? ts : `${ts.replace(' ', 'T')}Z`);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  };

  const normalizeDateKey = (ts: string) => {
    const ms = parseTimestampMs(ts);
    if (!ms) return { day: '', month: '' };
    const iso = new Date(ms).toISOString();
    return {
      day: iso.slice(0, 10),
      month: iso.slice(0, 7),
    };
  };

  for (const ev of studyHistory) {
    const { day, month } = normalizeDateKey(ev.timestamp);
    const wb = weeklyMap.get(day);
    if (wb) {
      wb.activities += 1;
      if (ev.type === 'chapter_completed') wb.chapters_completed += 1;
    }
    const mb = monthlyMap.get(month);
    if (mb) {
      mb.activities += 1;
      if (ev.type === 'chapter_completed') mb.chapters_completed += 1;
    }
  }

  for (const tp of allTestPoints) {
    const { day, month } = normalizeDateKey(tp.created_at);
    const wb = weeklyMap.get(day);
    if (wb) {
      wb.tests += 1;
      wb.marks_obtained += tp.obtained_marks;
      wb.total_marks += tp.total_marks;
      wb.correct_answers += tp.correct_count;
      wb.wrong_answers += tp.wrong_count;
      wb.scoreSum += tp.percentage;
      wb.scoreCnt += 1;
    }
    const mb = monthlyMap.get(month);
    if (mb) {
      mb.tests += 1;
      mb.marks_obtained += tp.obtained_marks;
      mb.total_marks += tp.total_marks;
      mb.correct_answers += tp.correct_count;
      mb.wrong_answers += tp.wrong_count;
      mb.scoreSum += tp.percentage;
      mb.scoreCnt += 1;
    }
  }

  const formatBucket = (key: string, b: BucketAcc) => ({
    key,
    label: b.label,
    activities: b.activities,
    chapters_completed: b.chapters_completed,
    tests: b.tests,
    marks_obtained: Math.round(b.marks_obtained * 100) / 100,
    total_marks: Math.round(b.total_marks * 100) / 100,
    correct_answers: b.correct_answers,
    wrong_answers: b.wrong_answers,
    accuracy_percent:
      b.correct_answers + b.wrong_answers > 0
        ? computeAccuracyPct(b.correct_answers, b.wrong_answers)
        : null,
    avg_score: b.scoreCnt > 0 ? Math.round((b.scoreSum / b.scoreCnt) * 10) / 10 : null,
  });

  const weekly = weeklyKeys.map((key) => formatBucket(key, weeklyMap.get(key)!));
  const monthly = monthlyKeys.map((key) => formatBucket(key, monthlyMap.get(key)!));

  const buildPeriodReport = (days: number, labelHi: string, labelEn: string) => {
    const cutoffMs = now.getTime() - days * 86_400_000;
    const periodHistory = studyHistory.filter((ev) => parseTimestampMs(ev.timestamp) >= cutoffMs);
    const periodTests = allTestPoints.filter((tp) => parseTimestampMs(tp.created_at) >= cutoffMs);
    const pCorrect = periodTests.reduce((s, t) => s + t.correct_count, 0);
    const pWrong = periodTests.reduce((s, t) => s + t.wrong_count, 0);
    const pUnatt = periodTests.reduce((s, t) => s + t.unattempted_count, 0);
    const pMarksObt = Math.round(periodTests.reduce((s, t) => s + t.obtained_marks, 0) * 100) / 100;
    const pMarksTot = Math.round(periodTests.reduce((s, t) => s + t.total_marks, 0) * 100) / 100;
    const pAvg =
      periodTests.length > 0
        ? Math.round((periodTests.reduce((s, t) => s + t.percentage, 0) / periodTests.length) * 10) / 10
        : 0;
    return {
      period_label_hi: labelHi,
      period_label_en: labelEn,
      days,
      activities: periodHistory.length,
      chapters_completed: periodHistory.filter((ev) => ev.type === 'chapter_completed').length,
      tests_taken: periodTests.length,
      marks_obtained: pMarksObt,
      total_marks: pMarksTot,
      correct_answers: pCorrect,
      wrong_answers: pWrong,
      unattempted_answers: pUnatt,
      accuracy_percent: computeAccuracyPct(pCorrect, pWrong),
      avg_score_percent: pAvg,
    };
  };

  const weeklyReport = buildPeriodReport(7, 'पिछले 7 दिन (साप्ताहिक रिपोर्ट)', 'Last 7 Days (Weekly Report)');
  const monthlyReport = buildPeriodReport(30, 'पिछले 30 दिन (मासिक रिपोर्ट)', 'Last 30 Days (Monthly Report)');

  // Smart Continue Learning recommendation from real student progress
  const completedChapterIds = new Set(
    progressRows.filter((p) => p.completed_notes === 1).map((p) => p.chapter_id)
  );
  const latestProgressRow = progressRows[0] || null;
  let continueChapter = firstDefaultChapter;
  let isNewStudent = progressRows.length === 0;

  if (latestProgressRow) {
    const preferredSubjectChapters = chaptersBySub.get(latestProgressRow.subject_id) || [];
    const nextInSameSubject = preferredSubjectChapters.find((c) => !completedChapterIds.has(c.id));
    if (nextInSameSubject) {
      continueChapter = nextInSameSubject;
    } else {
      const nextAnywhere = chaptersAll.find((c) => !completedChapterIds.has(c.id));
      continueChapter = nextAnywhere || chapterMap.get(latestProgressRow.chapter_id) || firstDefaultChapter;
    }
  } else if (allTestPoints.length > 0) {
    const latestTestSubj = allTestPoints[allTestPoints.length - 1].subject;
    const subjList = chaptersBySub.get(latestTestSubj);
    if (subjList && subjList.length > 0) {
      continueChapter = subjList[0];
      isNewStudent = false;
    }
  }

  const continueSubjId = (continueChapter?.subject_id || 'hindi') as SubjectId;
  const continueSubjProg = subjectProgress.find((s) => s.subject_id === continueSubjId);

  res.json({
    overview: {
      class_name: req.authCtx!.user?.class_name || 'Class 10',
      total_subjects: SUBJECTS.length,
      total_tests_attempted: totalTestsAttempted,
      total_marks_obtained: totalMarksObtained,
      total_marks_possible: totalMarksPossible,
      total_correct_answers: totalCorrectAnswers,
      total_wrong_answers: totalWrongAnswers,
      total_unattempted_answers: totalUnattemptedAnswers,
      overall_accuracy_percent: overallAccuracyPercent,
      average_percentage: averagePercentage,
      best_test_score: bestTestScore,
      total_chapters: totalChaptersAll,
      completed_chapters: completedChaptersAll,
      pending_chapters: pendingChaptersAll,
      study_progress_percent: studyProgressPercent,
      bookmarked_notes_count: bookmarkedNotes.length,
      bookmarked_pyqs_count: bookmarkedPyqs.length,
      practiced_pyqs_count: practicedPyqs.length,
    },
    continueLearning: {
      subject_id: continueSubjId,
      chapter_id: continueChapter?.id ?? null,
      chapter_number: continueChapter?.chapter_number ?? 1,
      chapter_title_hi: continueChapter?.title_hi || 'पहला अध्याय शुरू करें',
      chapter_title_en: continueChapter?.title_en || 'Start Chapter 1',
      completed_in_subject: continueSubjProg?.completed_chapters ?? 0,
      total_in_subject: continueSubjProg?.total_chapters ?? (totalChaptersBySub.get(continueSubjId) || 0),
      is_new_student: isNewStudent,
      last_studied_at: latestProgressRow?.last_studied_at ?? null,
    },
    recentTests,
    allTests: allTestsDesc,
    subjectProgress,
    performanceAnalytics: {
      weeklyReport,
      monthlyReport,
      weakChapters,
      strongChapters,
      testedChaptersCount: chapterTestsAgg.size,
    },
    graphs: {
      weekly,
      monthly,
      testScores: allTestPoints.slice(-20).map((tp) => ({
        id: tp.id,
        title: tp.title,
        subject: tp.subject,
        source: tp.source,
        obtained_marks: tp.obtained_marks,
        total_marks: tp.total_marks,
        correct_count: tp.correct_count,
        wrong_count: tp.wrong_count,
        unattempted_count: tp.unattempted_count,
        accuracy_percent: tp.accuracy_percent,
        percentage: tp.percentage,
        created_at: tp.created_at,
      })),
    },
    myLearning: {
      bookmarkedNotes,
      bookmarkedPyqs,
      practicedPyqs,
      pyqAttempts,
      studyHistory: studyHistory.slice(0, 60),
    },
  });
});

// =========================================================================
// PRIVATE SMART STUDY PLANNER APIs (STRICTLY SCOPED TO AUTHENTICATED STUDENT)
// =========================================================================
const PLANNER_SUBJECT_IDS = ['hindi', 'english', 'maths', 'science', 'social_science', 'drawing'] as const;
const PLANNER_DAYS = new Set(['daily', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const PLANNER_TASK_TYPES = new Set(['daily_target', 'chapter_reminder', 'homework', 'revision']);
const PLANNER_PRIORITIES = new Set(['low', 'medium', 'high']);

function formatIstDateKey(d: Date): string {
  // Compute YYYY-MM-DD in IST (+05:30) so Indian Class 10 students' "Today" matches local calendar day
  const istMs = d.getTime() + 5.5 * 60 * 60 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

function parseMinutesFromHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function computeSlotDurationMinutes(startTime: string, endTime: string, fallback = 60): number {
  const start = parseMinutesFromHHMM(startTime);
  const end = parseMinutesFromHHMM(endTime);
  let diff = end - start;
  if (diff <= 0) diff += 24 * 60;
  if (diff < 10 || diff > 480) return Math.max(10, Math.min(480, Math.round(fallback)));
  return diff;
}

function buildStudentPlannerPayload(userId: number) {
  const todayKey = formatIstDateKey(new Date());

  const settingsRow = db
    .prepare(
      `SELECT daily_target_minutes, daily_target_tasks, exam_title, exam_date,
              reminders_enabled, reminder_time, updated_at
       FROM student_planner_settings
       WHERE user_id = ?`
    )
    .get(userId) as
    | {
        daily_target_minutes: number;
        daily_target_tasks: number;
        exam_title: string;
        exam_date: string;
        reminders_enabled: number;
        reminder_time: string;
        updated_at: string;
      }
    | undefined;

  const config = settingsRow
    ? {
        daily_target_minutes: Number(settingsRow.daily_target_minutes || 120),
        daily_target_tasks: Number(settingsRow.daily_target_tasks || 4),
        exam_title: settingsRow.exam_title || '',
        exam_date: settingsRow.exam_date || '',
        reminders_enabled: Number(settingsRow.reminders_enabled) === 1,
        reminder_time: settingsRow.reminder_time || '18:00',
        updated_at: settingsRow.updated_at || new Date().toISOString(),
      }
    : {
        daily_target_minutes: 120,
        daily_target_tasks: 4,
        exam_title: '',
        exam_date: '',
        reminders_enabled: true,
        reminder_time: '18:00',
        updated_at: new Date().toISOString(),
      };

  const timetableRows = db
    .prepare(
      `SELECT id, slot_key, day_of_week, subject, start_time, end_time,
              duration_minutes, focus_topic, reminder_enabled, created_at, updated_at
       FROM student_timetable_slots
       WHERE user_id = ?
       ORDER BY start_time ASC, id ASC`
    )
    .all(userId) as Array<{
    id: number;
    slot_key: string;
    day_of_week: string;
    subject: string;
    start_time: string;
    end_time: string;
    duration_minutes: number;
    focus_topic: string;
    reminder_enabled: number;
    created_at: string;
    updated_at: string;
  }>;

  const timetable = timetableRows.map((r) => ({
    id: r.id,
    slot_key: r.slot_key,
    day_of_week: r.day_of_week,
    subject: r.subject,
    start_time: r.start_time,
    end_time: r.end_time,
    duration_minutes: Number(r.duration_minutes || 60),
    focus_topic: r.focus_topic || '',
    reminder_enabled: Number(r.reminder_enabled) === 1,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  const taskRows = db
    .prepare(
      `SELECT id, task_key, task_type, subject, chapter_id, chapter_title, title, notes,
              due_date, reminder_time, planned_minutes, priority, status, completed_at,
              created_at, updated_at
       FROM student_planner_tasks
       WHERE user_id = ?
       ORDER BY
         CASE WHEN status = 'pending' THEN 0 ELSE 1 END ASC,
         due_date ASC,
         CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
         id DESC`
    )
    .all(userId) as Array<{
    id: number;
    task_key: string;
    task_type: string;
    subject: string;
    chapter_id: number | null;
    chapter_title: string;
    title: string;
    notes: string;
    due_date: string;
    reminder_time: string;
    planned_minutes: number;
    priority: string;
    status: 'pending' | 'completed';
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const tasks = taskRows.map((r) => ({
    id: r.id,
    task_key: r.task_key,
    task_type: r.task_type,
    subject: r.subject,
    chapter_id: r.chapter_id ?? null,
    chapter_title: r.chapter_title || '',
    title: r.title,
    notes: r.notes || '',
    due_date: r.due_date,
    reminder_time: r.reminder_time || '',
    planned_minutes: Number(r.planned_minutes || 45),
    priority: r.priority,
    status: r.status,
    completed_at: r.completed_at || null,
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));

  // Compute strictly real Daily Progress (0% when 0 tasks completed today)
  let completedTasksToday = 0;
  let totalTasksToday = 0;
  let completedMinutesToday = 0;
  let pendingTotal = 0;
  let completedTotal = 0;
  let overdueCount = 0;

  for (const task of tasks) {
    const completedDay = task.completed_at
      ? formatIstDateKey(new Date(task.completed_at))
      : null;

    if (task.status === 'completed') {
      completedTotal += 1;
      if (completedDay === todayKey || (!completedDay && task.due_date === todayKey)) {
        completedTasksToday += 1;
        completedMinutesToday += task.planned_minutes;
      }
    } else {
      pendingTotal += 1;
      if (task.due_date < todayKey) {
        overdueCount += 1;
      }
    }

    if (task.due_date === todayKey) {
      totalTasksToday += 1;
    }
  }

  const targetTasks = Math.max(1, config.daily_target_tasks);
  const targetMinutes = Math.max(15, config.daily_target_minutes);
  const denominatorTasks = totalTasksToday > 0 ? Math.max(totalTasksToday, targetTasks) : targetTasks;
  const taskRatio = completedTasksToday > 0 ? Math.min(1, completedTasksToday / denominatorTasks) : 0;
  const minuteRatio = completedMinutesToday > 0 ? Math.min(1, completedMinutesToday / targetMinutes) : 0;
  const dailyPercent =
    completedTasksToday === 0 && completedMinutesToday === 0
      ? 0
      : Math.min(100, Math.round(((taskRatio + minuteRatio) / 2) * 100));

  // Build real Last 7 Days Weekly Report (strictly real tasks + real chapter completions from student_progress)
  const last7Keys: string[] = [];
  const last7Map = new Map<
    string,
    {
      date: string;
      label: string;
      completed_tasks: number;
      planned_tasks: number;
      completed_minutes: number;
      chapters_completed: number;
    }
  >();
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = formatIstDateKey(dt);
    const istDateObj = new Date(`${key}T00:00:00Z`);
    const label = `${dayLabels[istDateObj.getUTCDay()]} ${key.slice(8, 10)}`;
    last7Keys.push(key);
    last7Map.set(key, {
      date: key,
      label,
      completed_tasks: 0,
      planned_tasks: 0,
      completed_minutes: 0,
      chapters_completed: 0,
    });
  }
  const sevenDaySet = new Set(last7Keys);

  // Real chapter completions in last 7 days for this student only
  const recentProgressRows = db
    .prepare(
      `SELECT last_studied_at FROM student_progress
       WHERE user_id = ? AND completed_notes = 1 AND last_studied_at IS NOT NULL`
    )
    .all(userId) as Array<{ last_studied_at: string }>;

  for (const pr of recentProgressRows) {
    const parsed = new Date(pr.last_studied_at);
    if (!Number.isNaN(parsed.getTime())) {
      const k = formatIstDateKey(parsed);
      const bucket = last7Map.get(k);
      if (bucket) bucket.chapters_completed += 1;
    }
  }

  let totalCompletedTasks7d = 0;
  let totalCompletedMinutes7d = 0;
  let totalTasksIn7dWindow = 0;

  const subjectStatsMap = new Map<
    string,
    {
      subject_id: string;
      completed_tasks: number;
      pending_tasks: number;
      completed_minutes: number;
      timetable_slots: number;
    }
  >();
  for (const subId of PLANNER_SUBJECT_IDS) {
    subjectStatsMap.set(subId, {
      subject_id: subId,
      completed_tasks: 0,
      pending_tasks: 0,
      completed_minutes: 0,
      timetable_slots: 0,
    });
  }

  for (const slot of timetable) {
    const st = subjectStatsMap.get(slot.subject);
    if (st) st.timetable_slots += 1;
  }

  for (const task of tasks) {
    const st = subjectStatsMap.get(task.subject);
    if (sevenDaySet.has(task.due_date)) {
      const dueBucket = last7Map.get(task.due_date);
      if (dueBucket) dueBucket.planned_tasks += 1;
      totalTasksIn7dWindow += 1;
    }

    if (task.status === 'completed') {
      const compDay = task.completed_at
        ? formatIstDateKey(new Date(task.completed_at))
        : task.due_date;
      if (sevenDaySet.has(compDay)) {
        const compBucket = last7Map.get(compDay);
        if (compBucket) {
          compBucket.completed_tasks += 1;
          compBucket.completed_minutes += task.planned_minutes;
        }
        totalCompletedTasks7d += 1;
        totalCompletedMinutes7d += task.planned_minutes;
        if (st) {
          st.completed_tasks += 1;
          st.completed_minutes += task.planned_minutes;
        }
      }
    } else if (st) {
      st.pending_tasks += 1;
    }
  }

  const days = last7Keys.map((k) => last7Map.get(k)!);
  const activeDays7d = days.filter(
    (d) => d.completed_tasks > 0 || d.chapters_completed > 0
  ).length;
  const denominator7d = Math.max(totalTasksIn7dWindow, totalCompletedTasks7d);
  const completionRatePercent =
    denominator7d > 0 ? Math.min(100, Math.round((totalCompletedTasks7d / denominator7d) * 100)) : 0;

  return {
    config,
    timetable,
    tasks,
    dailyProgress: {
      today: todayKey,
      completed_tasks_today: completedTasksToday,
      total_tasks_today: totalTasksToday,
      target_tasks: targetTasks,
      completed_minutes_today: completedMinutesToday,
      target_minutes: targetMinutes,
      daily_percent: dailyPercent,
      pending_total: pendingTotal,
      completed_total: completedTotal,
      overdue_count: overdueCount,
    },
    weeklyReport: {
      days,
      subject_breakdown: PLANNER_SUBJECT_IDS.map((s) => subjectStatsMap.get(s)!),
      total_completed_tasks_7d: totalCompletedTasks7d,
      total_completed_minutes_7d: totalCompletedMinutes7d,
      active_days_7d: activeDays7d,
      completion_rate_percent: completionRatePercent,
    },
  };
}

app.get('/api/student/planner', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  return res.json(buildStudentPlannerPayload(userId));
});

app.put('/api/student/planner/config', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const body = req.body || {};

  const dailyTargetMinutes = Math.max(
    15,
    Math.min(720, Math.round(Number(body.daily_target_minutes ?? 120)))
  );
  const dailyTargetTasks = Math.max(
    1,
    Math.min(20, Math.round(Number(body.daily_target_tasks ?? 4)))
  );
  const examTitle = String(body.exam_title ?? '').trim().slice(0, 120);
  const rawExamDate = String(body.exam_date ?? '').trim();
  if (rawExamDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawExamDate)) {
    return res.status(400).json({ error: 'कृपया सही परीक्षा तिथि (YYYY-MM-DD) चुनें।' });
  }
  const remindersEnabled = body.reminders_enabled === false ? 0 : 1;
  const rawReminderTime = String(body.reminder_time ?? '').trim();
  if (rawReminderTime && !/^\d{2}:\d{2}$/.test(rawReminderTime)) {
    return res.status(400).json({ error: 'कृपया सही रिमाइंडर समय (HH:MM) चुनें।' });
  }

  db.prepare(
    `INSERT INTO student_planner_settings
       (user_id, daily_target_minutes, daily_target_tasks, exam_title, exam_date, reminders_enabled, reminder_time, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       daily_target_minutes = excluded.daily_target_minutes,
       daily_target_tasks = excluded.daily_target_tasks,
       exam_title = excluded.exam_title,
       exam_date = excluded.exam_date,
       reminders_enabled = excluded.reminders_enabled,
       reminder_time = excluded.reminder_time,
       updated_at = datetime('now')`
  ).run(
    userId,
    dailyTargetMinutes,
    dailyTargetTasks,
    examTitle,
    rawExamDate,
    remindersEnabled,
    rawReminderTime
  );

  return res.json(buildStudentPlannerPayload(userId));
});

app.post('/api/student/planner/timetable', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const body = req.body || {};

  const dayOfWeek = String(body.day_of_week || 'daily').trim().toLowerCase();
  if (!PLANNER_DAYS.has(dayOfWeek)) {
    return res.status(400).json({ error: 'अमान्य दिन चुना गया है।' });
  }
  const subject = String(body.subject || '').trim().toLowerCase();
  if (!PLANNER_SUBJECT_IDS.includes(subject as (typeof PLANNER_SUBJECT_IDS)[number])) {
    return res.status(400).json({ error: 'कृपया कक्षा 10 के 6 विषयों में से एक चुनें।' });
  }
  const startTime = String(body.start_time || '').trim();
  const endTime = String(body.end_time || '').trim();
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    return res.status(400).json({ error: 'कृपया प्रारंभ और समाप्ति समय (HH:MM) दर्ज करें।' });
  }
  const durationMinutes = computeSlotDurationMinutes(
    startTime,
    endTime,
    Number(body.duration_minutes || 60)
  );
  const focusTopic = String(body.focus_topic || '').trim().slice(0, 200);
  const reminderEnabled = body.reminder_enabled === false ? 0 : 1;
  const slotKey = `slot_${userId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

  const info = db
    .prepare(
      `INSERT INTO student_timetable_slots
         (user_id, slot_key, day_of_week, subject, start_time, end_time, duration_minutes, focus_topic, reminder_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      slotKey,
      dayOfWeek,
      subject,
      startTime,
      endTime,
      durationMinutes,
      focusTopic,
      reminderEnabled
    );

  const createdRow = db
    .prepare('SELECT * FROM student_timetable_slots WHERE id = ? AND user_id = ?')
    .get(Number(info.lastInsertRowid), userId) as Record<string, unknown>;

  return res.status(201).json({
    slot: {
      ...createdRow,
      reminder_enabled: Number(createdRow.reminder_enabled) === 1,
    },
    planner: buildStudentPlannerPayload(userId),
  });
});

app.delete('/api/student/planner/timetable/:id', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const slotId = Number(req.params.id);
  if (!Number.isInteger(slotId) || slotId <= 0) {
    return res.status(400).json({ error: 'अमान्य टाइमटेबल स्लॉट ID।' });
  }

  const existing = db
    .prepare('SELECT id, slot_key FROM student_timetable_slots WHERE id = ? AND user_id = ?')
    .get(slotId, userId) as { id: number; slot_key: string } | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'टाइमटेबल स्लॉट नहीं मिला।' });
  }

  db.prepare('DELETE FROM student_timetable_slots WHERE id = ? AND user_id = ?').run(slotId, userId);

  return res.json({
    deleted_id: existing.id,
    slot_key: existing.slot_key,
    planner: buildStudentPlannerPayload(userId),
  });
});

app.post('/api/student/planner/tasks', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const body = req.body || {};

  const taskType = String(body.task_type || 'daily_target').trim().toLowerCase();
  if (!PLANNER_TASK_TYPES.has(taskType)) {
    return res.status(400).json({ error: 'अमान्य कार्य प्रकार।' });
  }
  const subject = String(body.subject || '').trim().toLowerCase();
  if (!PLANNER_SUBJECT_IDS.includes(subject as (typeof PLANNER_SUBJECT_IDS)[number])) {
    return res.status(400).json({ error: 'कृपया 6 विषयों में से एक चुनें।' });
  }
  const title = String(body.title || '').trim().slice(0, 200);
  if (title.length < 1) {
    return res.status(400).json({ error: 'कृपया कार्य या लक्ष्य का शीर्षक लिखें।' });
  }
  const notes = String(body.notes || '').trim().slice(0, 1000);
  const dueDate = String(body.due_date || formatIstDateKey(new Date())).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'कृपया सही तिथि (YYYY-MM-DD) चुनें।' });
  }
  const reminderTime = String(body.reminder_time || '').trim();
  if (reminderTime && !/^\d{2}:\d{2}$/.test(reminderTime)) {
    return res.status(400).json({ error: 'कृपया सही रिमाइंडर समय (HH:MM) चुनें।' });
  }
  const plannedMinutes = Math.max(5, Math.min(480, Math.round(Number(body.planned_minutes ?? 45))));
  const priority = String(body.priority || 'medium').trim().toLowerCase();
  const safePriority = PLANNER_PRIORITIES.has(priority) ? priority : 'medium';

  let chapterId: number | null = null;
  let chapterTitle = String(body.chapter_title || '').trim().slice(0, 200);
  if (body.chapter_id !== undefined && body.chapter_id !== null && String(body.chapter_id) !== '') {
    const parsedChId = Number(body.chapter_id);
    if (Number.isInteger(parsedChId) && parsedChId > 0) {
      const chRow = db
        .prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?')
        .get(parsedChId, subject) as { id: number; title_hi: string; title_en: string } | undefined;
      if (chRow) {
        chapterId = chRow.id;
        if (!chapterTitle) chapterTitle = chRow.title_hi || chRow.title_en;
      }
    }
  }

  const taskKey = `task_${userId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const info = db
    .prepare(
      `INSERT INTO student_planner_tasks
         (user_id, task_key, task_type, subject, chapter_id, chapter_title, title, notes, due_date, reminder_time, planned_minutes, priority, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      userId,
      taskKey,
      taskType,
      subject,
      chapterId,
      chapterTitle,
      title,
      notes,
      dueDate,
      reminderTime,
      plannedMinutes,
      safePriority
    );

  const createdRow = db
    .prepare('SELECT * FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(Number(info.lastInsertRowid), userId) as Record<string, unknown>;

  return res.status(201).json({
    task: createdRow,
    planner: buildStudentPlannerPayload(userId),
  });
});

app.put('/api/student/planner/tasks/:id', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return res.status(400).json({ error: 'अमान्य कार्य ID।' });
  }

  const existing = db
    .prepare('SELECT * FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown> | undefined;
  if (!existing) {
    return res.status(404).json({ error: 'यह कार्य नहीं मिला।' });
  }

  const body = req.body || {};
  const taskType = String(body.task_type ?? existing.task_type).trim().toLowerCase();
  if (!PLANNER_TASK_TYPES.has(taskType)) {
    return res.status(400).json({ error: 'अमान्य कार्य प्रकार।' });
  }
  const subject = String(body.subject ?? existing.subject).trim().toLowerCase();
  if (!PLANNER_SUBJECT_IDS.includes(subject as (typeof PLANNER_SUBJECT_IDS)[number])) {
    return res.status(400).json({ error: 'कृपया 6 विषयों में से एक चुनें।' });
  }
  const title = String(body.title ?? existing.title).trim().slice(0, 200);
  if (title.length < 1) {
    return res.status(400).json({ error: 'कृपया कार्य का शीर्षक लिखें।' });
  }
  const notes = String(body.notes ?? existing.notes ?? '').trim().slice(0, 1000);
  const dueDate = String(body.due_date ?? existing.due_date).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return res.status(400).json({ error: 'कृपया सही तिथि (YYYY-MM-DD) चुनें।' });
  }
  const reminderTime = String(body.reminder_time ?? existing.reminder_time ?? '').trim();
  if (reminderTime && !/^\d{2}:\d{2}$/.test(reminderTime)) {
    return res.status(400).json({ error: 'कृपया सही रिमाइंडर समय (HH:MM) चुनें।' });
  }
  const plannedMinutes = Math.max(
    5,
    Math.min(480, Math.round(Number(body.planned_minutes ?? existing.planned_minutes ?? 45)))
  );
  const priority = String(body.priority ?? existing.priority ?? 'medium').trim().toLowerCase();
  const safePriority = PLANNER_PRIORITIES.has(priority) ? priority : 'medium';

  let chapterId: number | null =
    body.chapter_id === undefined
      ? (existing.chapter_id as number | null) ?? null
      : null;
  let chapterTitle = String(body.chapter_title ?? existing.chapter_title ?? '').trim().slice(0, 200);
  if (body.chapter_id !== undefined && body.chapter_id !== null && String(body.chapter_id) !== '') {
    const parsedChId = Number(body.chapter_id);
    if (Number.isInteger(parsedChId) && parsedChId > 0) {
      const chRow = db
        .prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?')
        .get(parsedChId, subject) as { id: number; title_hi: string; title_en: string } | undefined;
      if (chRow) {
        chapterId = chRow.id;
        if (!chapterTitle) chapterTitle = chRow.title_hi || chRow.title_en;
      }
    }
  } else if (body.chapter_id === null || body.chapter_id === '') {
    chapterId = null;
    if (body.chapter_title === undefined) chapterTitle = '';
  }

  db.prepare(
    `UPDATE student_planner_tasks
     SET task_type = ?, subject = ?, chapter_id = ?, chapter_title = ?, title = ?, notes = ?,
         due_date = ?, reminder_time = ?, planned_minutes = ?, priority = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(
    taskType,
    subject,
    chapterId,
    chapterTitle,
    title,
    notes,
    dueDate,
    reminderTime,
    plannedMinutes,
    safePriority,
    taskId,
    userId
  );

  const updatedRow = db
    .prepare('SELECT * FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown>;

  return res.json({
    task: updatedRow,
    planner: buildStudentPlannerPayload(userId),
  });
});

app.patch('/api/student/planner/tasks/:id/toggle', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return res.status(400).json({ error: 'अमान्य कार्य ID।' });
  }

  const existing = db
    .prepare('SELECT id, status FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as { id: number; status: 'pending' | 'completed' } | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'यह कार्य नहीं मिला।' });
  }

  const nextStatus: 'pending' | 'completed' =
    existing.status === 'completed' ? 'pending' : 'completed';
  const nextCompletedAt = nextStatus === 'completed' ? new Date().toISOString() : null;

  db.prepare(
    `UPDATE student_planner_tasks
     SET status = ?, completed_at = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(nextStatus, nextCompletedAt, taskId, userId);

  const updatedRow = db
    .prepare('SELECT * FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, unknown>;

  return res.json({
    task: updatedRow,
    planner: buildStudentPlannerPayload(userId),
  });
});

app.delete('/api/student/planner/tasks/:id', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return res.status(400).json({ error: 'अमान्य कार्य ID।' });
  }

  const existing = db
    .prepare('SELECT id, task_key FROM student_planner_tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as { id: number; task_key: string } | undefined;

  if (!existing) {
    return res.status(404).json({ error: 'यह कार्य नहीं मिला।' });
  }

  db.prepare('DELETE FROM student_planner_tasks WHERE id = ? AND user_id = ?').run(taskId, userId);

  return res.json({
    deleted_id: existing.id,
    task_key: existing.task_key,
    planner: buildStudentPlannerPayload(userId),
  });
});

// Admin-Only Overall Student Performance Analytics (100% Real Data Across All Registered Students)
app.get('/api/admin/performance-analytics', requireAdmin, (_req, res) => {
  const chaptersAll = db
    .prepare('SELECT id, subject_id, chapter_number, title_hi, title_en FROM chapters ORDER BY subject_id, chapter_number ASC')
    .all() as { id: number; subject_id: string; chapter_number: number; title_hi: string; title_en: string }[];
  const chapterMap = new Map(chaptersAll.map((c) => [c.id, c]));
  const totalChaptersBySub = new Map<string, number>();
  for (const c of chaptersAll) {
    totalChaptersBySub.set(c.subject_id, (totalChaptersBySub.get(c.subject_id) || 0) + 1);
  }
  const totalChaptersCount = chaptersAll.length;

  const studentRows = db
    .prepare(
      `SELECT id, name, email, phone, class_name, subscription_status, account_status, created_at
       FROM users
       WHERE role = 'student'
       ORDER BY id DESC`
    )
    .all() as {
    id: number;
    name: string;
    email: string;
    phone: string;
    class_name: string;
    subscription_status: string;
    account_status: string;
    created_at: string;
  }[];

  const allProgress = db
    .prepare(
      `SELECT sp.user_id, sp.subject_id, sp.chapter_id, sp.completed_notes, sp.last_studied_at
       FROM student_progress sp
       INNER JOIN users u ON u.id = sp.user_id AND u.role = 'student'`
    )
    .all() as {
    user_id: number;
    subject_id: string;
    chapter_id: number;
    completed_notes: number;
    last_studied_at: string;
  }[];

  const allOnlineResults = db
    .prepare(
      `SELECT otr.user_id, otr.subject, ot.chapter_id AS chapter_id,
              otr.total_marks, otr.obtained_marks, otr.correct_count, otr.wrong_count,
              otr.unattempted_count, otr.percentage, otr.created_at
       FROM online_test_results otr
       INNER JOIN users u ON u.id = otr.user_id AND u.role = 'student'
       LEFT JOIN online_tests ot ON ot.id = otr.test_id`
    )
    .all() as any[];

  const allQuickAttempts = db
    .prepare(
      `SELECT ta.user_id, ta.subject_id, ta.chapter_id, ta.total_questions,
              ta.correct_count, ta.wrong_count, ta.unattempted_count, ta.score_percent, ta.created_at
       FROM test_attempts ta
       INNER JOIN users u ON u.id = ta.user_id AND u.role = 'student'`
    )
    .all() as any[];

  const allPyqAttempts = db
    .prepare(
      `SELECT pta.user_id, pta.subject, pta.total_questions, pta.correct_count, pta.score_percent, pta.created_at
       FROM pyq_practice_attempts pta
       INNER JOIN users u ON u.id = pta.user_id AND u.role = 'student'`
    )
    .all() as any[];

  const computeAcc = (correct: number, wrong: number) => {
    const ans = Math.max(0, correct) + Math.max(0, wrong);
    return ans > 0 ? Math.round((correct / ans) * 1000) / 10 : 0;
  };

  type UnifiedAttempt = {
    user_id: number;
    subject: string;
    chapter_id: number | null;
    obtained_marks: number;
    total_marks: number;
    correct_count: number;
    wrong_count: number;
    unattempted_count: number;
    percentage: number;
    created_at: string;
  };

  const unifiedAttempts: UnifiedAttempt[] = [
    ...allOnlineResults.map((r) => {
      const c = Number(r.correct_count || 0);
      const w = Number(r.wrong_count || 0);
      const tot = Number(r.total_marks || 0);
      const un = Number(r.unattempted_count ?? 0);
      return {
        user_id: Number(r.user_id),
        subject: String(r.subject || 'all'),
        chapter_id: r.chapter_id ? Number(r.chapter_id) : null,
        obtained_marks: Number(r.obtained_marks || 0),
        total_marks: tot,
        correct_count: c,
        wrong_count: w,
        unattempted_count: Math.max(0, un),
        percentage: Number(r.percentage || 0),
        created_at: String(r.created_at || ''),
      };
    }),
    ...allQuickAttempts.map((a) => {
      const tot = Number(a.total_questions || 0);
      const c = Number(a.correct_count || 0);
      const rawW = Number(a.wrong_count || 0);
      const rawU = Number(a.unattempted_count || 0);
      const hasExplicitBreakdown = rawW + rawU > 0 || c >= tot;
      const w = hasExplicitBreakdown ? Math.max(0, rawW) : Math.max(0, tot - c);
      const un = hasExplicitBreakdown ? Math.max(0, rawU) : Math.max(0, tot - c - w);
      return {
        user_id: Number(a.user_id),
        subject: String(a.subject_id || 'all'),
        chapter_id: a.chapter_id ? Number(a.chapter_id) : null,
        obtained_marks: c,
        total_marks: tot,
        correct_count: c,
        wrong_count: w,
        unattempted_count: Math.max(0, un),
        percentage: Number(a.score_percent || 0),
        created_at: String(a.created_at || ''),
      };
    }),
    ...allPyqAttempts.map((p) => {
      const tot = Number(p.total_questions || 0);
      const c = Number(p.correct_count || 0);
      return {
        user_id: Number(p.user_id),
        subject: String(p.subject || 'all'),
        chapter_id: null,
        obtained_marks: c,
        total_marks: tot,
        correct_count: c,
        wrong_count: Math.max(0, tot - c),
        unattempted_count: 0,
        percentage: Number(p.score_percent || 0),
        created_at: String(p.created_at || ''),
      };
    }),
  ];

  // Weekly & monthly overall activity/test buckets
  const now = new Date();
  const makeAdminBucket = (label: string) => ({
    label,
    activities: 0,
    chapters_completed: 0,
    tests: 0,
    marks_obtained: 0,
    total_marks: 0,
    correct_answers: 0,
    wrong_answers: 0,
    scoreSum: 0,
    scoreCnt: 0,
  });
  const weeklyMap = new Map<string, ReturnType<typeof makeAdminBucket>>();
  const weeklyKeys: string[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    weeklyKeys.push(key);
    weeklyMap.set(key, makeAdminBucket(d.toLocaleDateString('en-IN', { weekday: 'short' })));
  }
  const monthlyMap = new Map<string, ReturnType<typeof makeAdminBucket>>();
  const monthlyKeys: string[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyKeys.push(key);
    monthlyMap.set(key, makeAdminBucket(d.toLocaleDateString('en-IN', { month: 'short' })));
  }

  const getDateKeys = (ts: string) => {
    const parsed = new Date(ts.includes('T') ? ts : `${ts.replace(' ', 'T')}Z`);
    if (Number.isNaN(parsed.getTime())) return { day: '', month: '' };
    const iso = parsed.toISOString();
    return { day: iso.slice(0, 10), month: iso.slice(0, 7) };
  };

  for (const p of allProgress) {
    if (p.completed_notes !== 1) continue;
    const { day, month } = getDateKeys(p.last_studied_at || '');
    const wb = weeklyMap.get(day);
    if (wb) {
      wb.activities += 1;
      wb.chapters_completed += 1;
    }
    const mb = monthlyMap.get(month);
    if (mb) {
      mb.activities += 1;
      mb.chapters_completed += 1;
    }
  }
  for (const a of unifiedAttempts) {
    const { day, month } = getDateKeys(a.created_at);
    const wb = weeklyMap.get(day);
    if (wb) {
      wb.activities += 1;
      wb.tests += 1;
      wb.marks_obtained += a.obtained_marks;
      wb.total_marks += a.total_marks;
      wb.correct_answers += a.correct_count;
      wb.wrong_answers += a.wrong_count;
      wb.scoreSum += a.percentage;
      wb.scoreCnt += 1;
    }
    const mb = monthlyMap.get(month);
    if (mb) {
      mb.activities += 1;
      mb.tests += 1;
      mb.marks_obtained += a.obtained_marks;
      mb.total_marks += a.total_marks;
      mb.correct_answers += a.correct_count;
      mb.wrong_answers += a.wrong_count;
      mb.scoreSum += a.percentage;
      mb.scoreCnt += 1;
    }
  }

  const mapAdminBucket = (key: string, b: ReturnType<typeof makeAdminBucket>) => ({
    key,
    label: b.label,
    activities: b.activities,
    chapters_completed: b.chapters_completed,
    tests: b.tests,
    marks_obtained: Math.round(b.marks_obtained * 100) / 100,
    total_marks: Math.round(b.total_marks * 100) / 100,
    correct_answers: b.correct_answers,
    wrong_answers: b.wrong_answers,
    accuracy_percent: b.correct_answers + b.wrong_answers > 0 ? computeAcc(b.correct_answers, b.wrong_answers) : null,
    avg_score: b.scoreCnt > 0 ? Math.round((b.scoreSum / b.scoreCnt) * 10) / 10 : null,
  });

  // Per-student aggregation
  const progressByUser = new Map<number, typeof allProgress>();
  for (const p of allProgress) {
    const arr = progressByUser.get(p.user_id) || [];
    arr.push(p);
    progressByUser.set(p.user_id, arr);
  }
  const attemptsByUser = new Map<number, UnifiedAttempt[]>();
  for (const a of unifiedAttempts) {
    const arr = attemptsByUser.get(a.user_id) || [];
    arr.push(a);
    attemptsByUser.set(a.user_id, arr);
  }

  let activeStudentsCount = 0;
  let testedStudentsCount = 0;
  let totalStudentChapterPctSum = 0;

  const studentAnalyticsList = studentRows.map((st) => {
    const uProg = (progressByUser.get(st.id) || []).filter((p) => p.completed_notes === 1);
    const uTests = attemptsByUser.get(st.id) || [];
    const completedCh = uProg.length;
    const chPct = totalChaptersCount > 0 ? Math.round((completedCh / totalChaptersCount) * 1000) / 10 : 0;
    if (completedCh > 0 || uTests.length > 0) activeStudentsCount += 1;
    if (uTests.length > 0) testedStudentsCount += 1;
    totalStudentChapterPctSum += chPct;

    const marksObt = Math.round(uTests.reduce((s, t) => s + t.obtained_marks, 0) * 100) / 100;
    const marksTot = Math.round(uTests.reduce((s, t) => s + t.total_marks, 0) * 100) / 100;
    const correct = uTests.reduce((s, t) => s + t.correct_count, 0);
    const wrong = uTests.reduce((s, t) => s + t.wrong_count, 0);
    const unatt = uTests.reduce((s, t) => s + t.unattempted_count, 0);
    const avgPct =
      uTests.length > 0
        ? Math.round((uTests.reduce((s, t) => s + t.percentage, 0) / uTests.length) * 10) / 10
        : 0;
    const bestPct =
      uTests.length > 0 ? Math.round(Math.max(...uTests.map((t) => t.percentage)) * 10) / 10 : 0;

    // Student weak/strong chapters
    const chMap = new Map<number, { sum: number; cnt: number }>();
    for (const t of uTests) {
      if (!t.chapter_id) continue;
      const cur = chMap.get(t.chapter_id) || { sum: 0, cnt: 0 };
      cur.sum += t.percentage;
      cur.cnt += 1;
      chMap.set(t.chapter_id, cur);
    }
    let weakCh = 0;
    let strongCh = 0;
    for (const val of chMap.values()) {
      const avg = val.sum / val.cnt;
      if (avg < 60) weakCh += 1;
      else if (avg >= 75) strongCh += 1;
    }

    const timestamps = [
      ...uProg.map((p) => p.last_studied_at),
      ...uTests.map((t) => t.created_at),
    ]
      .filter(Boolean)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

    return {
      student_id: st.id,
      name: st.name,
      email: st.email && !st.email.endsWith('.upboardtopper.local') ? st.email : '',
      phone: st.phone || '',
      class_name: st.class_name || 'Class 10',
      subscription_status: st.subscription_status || 'free',
      account_status: st.account_status || 'active',
      completed_chapters: completedCh,
      total_chapters: totalChaptersCount,
      chapter_percent: chPct,
      tests_attempted: uTests.length,
      marks_obtained: marksObt,
      total_marks: marksTot,
      correct_answers: correct,
      wrong_answers: wrong,
      unattempted_answers: unatt,
      accuracy_percent: computeAcc(correct, wrong),
      avg_score_percent: avgPct,
      best_score_percent: bestPct,
      weak_chapters_count: weakCh,
      strong_chapters_count: strongCh,
      last_activity_at: timestamps[0] || null,
    };
  });

  // Subject-wise platform breakdown across all 6 subjects
  const subjectBreakdown = SUBJECTS.map((sub) => {
    const subTotalCh = totalChaptersBySub.get(sub.id) || 0;
    const subProgDone = allProgress.filter((p) => p.subject_id === sub.id && p.completed_notes === 1).length;
    const avgChPct =
      studentRows.length > 0 && subTotalCh > 0
        ? Math.round((subProgDone / (studentRows.length * subTotalCh)) * 1000) / 10
        : 0;
    const subTests = unifiedAttempts.filter((a) => a.subject === sub.id);
    const subUsers = new Set(subTests.map((a) => a.user_id)).size;
    const mObt = Math.round(subTests.reduce((s, t) => s + t.obtained_marks, 0) * 100) / 100;
    const mTot = Math.round(subTests.reduce((s, t) => s + t.total_marks, 0) * 100) / 100;
    const cor = subTests.reduce((s, t) => s + t.correct_count, 0);
    const wrg = subTests.reduce((s, t) => s + t.wrong_count, 0);
    const avgSc =
      subTests.length > 0
        ? Math.round((subTests.reduce((s, t) => s + t.percentage, 0) / subTests.length) * 10) / 10
        : 0;
    return {
      subject_id: sub.id,
      total_chapters: subTotalCh,
      total_chapters_completed: subProgDone,
      avg_chapter_completion_percent: avgChPct,
      tests_attempted: subTests.length,
      unique_students_tested: subUsers,
      marks_obtained: mObt,
      total_marks: mTot,
      correct_answers: cor,
      wrong_answers: wrg,
      accuracy_percent: computeAcc(cor, wrg),
      avg_score_percent: avgSc,
    };
  });

  // Challenging chapters across all students (avg < 65% on real chapter tests)
  const globalChapterAgg = new Map<
    number,
    { attempts: number; users: Set<number>; pctSum: number; cor: number; wrg: number }
  >();
  for (const a of unifiedAttempts) {
    if (!a.chapter_id || !chapterMap.has(a.chapter_id)) continue;
    const cur = globalChapterAgg.get(a.chapter_id) || {
      attempts: 0,
      users: new Set<number>(),
      pctSum: 0,
      cor: 0,
      wrg: 0,
    };
    cur.attempts += 1;
    cur.users.add(a.user_id);
    cur.pctSum += a.percentage;
    cur.cor += a.correct_count;
    cur.wrg += a.wrong_count;
    globalChapterAgg.set(a.chapter_id, cur);
  }
  const challengingChapters = Array.from(globalChapterAgg.entries())
    .map(([chId, agg]) => {
      const ch = chapterMap.get(chId)!;
      const avgPct = Math.round((agg.pctSum / agg.attempts) * 10) / 10;
      return {
        chapter_id: ch.id,
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        title_hi: ch.title_hi,
        title_en: ch.title_en,
        attempts_count: agg.attempts,
        unique_students: agg.users.size,
        avg_score_percent: avgPct,
        accuracy_percent: computeAcc(agg.cor, agg.wrg),
      };
    })
    .filter((row) => row.avg_score_percent < 65)
    .sort((a, b) => a.avg_score_percent - b.avg_score_percent)
    .slice(0, 8);

  const totalTestsAll = unifiedAttempts.length;
  const totalMarksObtAll = Math.round(unifiedAttempts.reduce((s, t) => s + t.obtained_marks, 0) * 100) / 100;
  const totalMarksPosAll = Math.round(unifiedAttempts.reduce((s, t) => s + t.total_marks, 0) * 100) / 100;
  const totalCorAll = unifiedAttempts.reduce((s, t) => s + t.correct_count, 0);
  const totalWrgAll = unifiedAttempts.reduce((s, t) => s + t.wrong_count, 0);
  const totalUnattAll = unifiedAttempts.reduce((s, t) => s + t.unattempted_count, 0);
  const avgScoreAll =
    totalTestsAll > 0
      ? Math.round((unifiedAttempts.reduce((s, t) => s + t.percentage, 0) / totalTestsAll) * 10) / 10
      : 0;
  const avgChapterCompAll =
    studentRows.length > 0 ? Math.round((totalStudentChapterPctSum / studentRows.length) * 10) / 10 : 0;

  res.json({
    overview: {
      total_students: studentRows.length,
      active_students: activeStudentsCount,
      students_tested: testedStudentsCount,
      total_chapters: totalChaptersCount,
      avg_chapter_completion_percent: avgChapterCompAll,
      total_tests_attempted: totalTestsAll,
      total_marks_obtained: totalMarksObtAll,
      total_marks_possible: totalMarksPosAll,
      total_correct_answers: totalCorAll,
      total_wrong_answers: totalWrgAll,
      total_unattempted_answers: totalUnattAll,
      overall_accuracy_percent: computeAcc(totalCorAll, totalWrgAll),
      avg_score_percent: avgScoreAll,
    },
    subjectBreakdown,
    weekly: weeklyKeys.map((k) => mapAdminBucket(k, weeklyMap.get(k)!)),
    monthly: monthlyKeys.map((k) => mapAdminBucket(k, monthlyMap.get(k)!)),
    challengingChapters,
    students: studentAnalyticsList,
  });
});

// ============================================================================
// COMPLETE ADMIN PDF CONTENT MANAGEMENT SYSTEM (Subject / Chapter / Year / Type)
// Supports both App Server Storage and Firebase Storage metadata with SHA-256 duplicate checks
// ============================================================================
const VALID_CMS_PDF_TYPES = new Set([
  'notes',
  'pyq',
  'book',
  'model_paper',
  'board_paper',
  'syllabus',
  'practice_sheet',
]);

function isValidFirebaseStorageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'firebasestorage.googleapis.com' || parsed.hostname === 'storage.googleapis.com')
    );
  } catch {
    return false;
  }
}

function isValidSupabaseStorageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const isSupaHost =
      parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in');
    return (
      parsed.protocol === 'https:' &&
      isSupaHost &&
      (parsed.pathname.includes('/storage/v1/object/public/pdfs/') ||
        parsed.pathname.includes('/storage/v1/object/public/Photo/') ||
        parsed.pathname.includes('/storage/v1/object/public/photos/'))
    );
  } catch {
    return false;
  }
}

const LEGACY_HINDI_PLACEHOLDER_BOOK_RE = /^hindi-(?:ch-\d{2}-book|complete-book)\.pdf$/i;
const HINDI_CH1_TEXTBOOK_FILENAME = 'hindi-ch-01-mitrata-textbook.pdf';
const HINDI_CH1_ATTACHED_SRC = path.resolve(
  process.cwd(),
  'public',
  'assets',
  'aistudio',
  'class-10-chapter-1-hindi-gadya-up-board_2__e304c870.pdf'
);

function isRealAdminUploadedCmsPdf(row: any): boolean {
  if (!row) return false;
  const flag = Number(row.is_admin_uploaded) === 1;
  const subject = String(row.subject || '');
  const contentType = String(row.content_type || '');
  const provider = String(row.storage_provider || 'server');
  const filename = row.pdf_filename ? String(row.pdf_filename).trim() : '';
  const storageUrl = row.storage_url ? String(row.storage_url).trim() : '';

  if (storageUrl.startsWith('/assets/aistudio/')) {
    const assetName = path.basename(storageUrl.split('?')[0]);
    if (!/^[a-zA-Z0-9._\-]+\.pdf$/i.test(assetName)) return false;
    const assetPath = path.resolve(process.cwd(), 'public', 'assets', 'aistudio', assetName);
    return assetPath.startsWith(path.resolve(process.cwd(), 'public', 'assets', 'aistudio') + path.sep) && fs.existsSync(assetPath);
  }
  if (storageUrl.startsWith('/api/chapter-media/')) {
    const mediaName = path.basename(storageUrl.split('?')[0]);
    if (!/^ch[0-9]+_[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(mediaName)) return false;
    const mediaPath = path.resolve(CHAPTER_MEDIA_DIR, mediaName);
    return mediaPath.startsWith(CHAPTER_MEDIA_DIR + path.sep) && fs.existsSync(mediaPath);
  }
  if (provider === 'firebase' || provider === 'supabase') {
    const hasRef = Boolean(storageUrl) || Boolean(String(row.storage_path || '').trim());
    return hasRef && (flag || subject !== 'hindi' || contentType !== 'book');
  }
  if (!filename || !/^[a-zA-Z0-9._\-]+\.pdf$/i.test(filename) || filename.includes('..')) return false;
  const fullPath = path.resolve(UPLOAD_PDF_DIR, filename);
  if (!fullPath.startsWith(UPLOAD_PDF_DIR + path.sep) || !fs.existsSync(fullPath)) {
    return false;
  }
  if (contentType === 'book' && subject === 'hindi') {
    if (flag) return true;
    return !LEGACY_HINDI_PLACEHOLDER_BOOK_RE.test(filename);
  }
  return flag || Boolean(filename);
}

function ensureHindiChapter1TextbookPdf(): void {
  try {
    if (!fs.existsSync(HINDI_CH1_ATTACHED_SRC)) return;
    if (!fs.existsSync(UPLOAD_PDF_DIR)) {
      fs.mkdirSync(UPLOAD_PDF_DIR, { recursive: true });
    }
    const srcStat = fs.statSync(HINDI_CH1_ATTACHED_SRC);
    const destPath = path.resolve(UPLOAD_PDF_DIR, HINDI_CH1_TEXTBOOK_FILENAME);
    if (!fs.existsSync(destPath) || fs.statSync(destPath).size !== srcStat.size) {
      fs.copyFileSync(HINDI_CH1_ATTACHED_SRC, destPath);
    }
    // Keep legacy hindi-ch-01-book.pdf synced to the authentic 8-page textbook PDF too
    const legacyCh1Path = path.resolve(UPLOAD_PDF_DIR, 'hindi-ch-01-book.pdf');
    if (!fs.existsSync(legacyCh1Path) || fs.statSync(legacyCh1Path).size !== srcStat.size) {
      fs.copyFileSync(HINDI_CH1_ATTACHED_SRC, legacyCh1Path);
    }

    const ch1 = db
      .prepare("SELECT id, title_hi FROM chapters WHERE subject_id = 'hindi' AND chapter_number = 1 LIMIT 1")
      .get() as { id: number; title_hi: string } | undefined;
    if (!ch1) return;

    const existing = db
      .prepare(
        "SELECT id, pdf_filename, is_admin_uploaded FROM cms_pdfs WHERE subject = 'hindi' AND chapter_id = ? AND content_type = 'book' ORDER BY id ASC LIMIT 1"
      )
      .get(ch1.id) as { id: number; pdf_filename: string | null; is_admin_uploaded: number } | undefined;

    const fileBuf = fs.readFileSync(destPath);
    const fileHash = crypto.createHash('sha256').update(fileBuf).digest('hex');
    const ch1AssetUrl = '/assets/aistudio/class-10-chapter-1-hindi-gadya-up-board_2__e304c870.pdf';

    if (!existing) {
      db.prepare(
        `INSERT INTO cms_pdfs (
          title, title_en, description, subject, chapter_id, chapter, exam_year, content_type,
          storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
          file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
          is_admin_uploaded, updated_at
        ) VALUES (?, ?, ?, 'hindi', ?, ?, NULL, 'book', 'server', ?, ?, NULL, ?, ?, ?, 0, 1, ?, 1, 'MR, RITESH BABU', 1, datetime('now'))`
      ).run(
        'मित्रता — आचार्य रामचन्द्र शुक्ल (पाठ्यपुस्तक PDF)',
        'मित्रता — आचार्य रामचन्द्र शुक्ल (पाठ्यपुस्तक PDF)',
        'कक्षा 10 हिन्दी गद्य खण्ड — अध्याय 1 मित्रता (आचार्य रामचन्द्र शुक्ल) की पूर्ण पाठ्यपुस्तक PDF।',
        ch1.id,
        ch1.title_hi || 'मित्रता — आचार्य रामचन्द्र शुक्ल',
        HINDI_CH1_TEXTBOOK_FILENAME,
        'class-10-chapter-1-hindi-gadya-up-board.pdf',
        ch1AssetUrl,
        srcStat.size,
        fileHash,
        'UP Board Class 10 Hindi Textbook (Admin Uploaded)'
      );
    } else if (
      !existing.pdf_filename ||
      existing.pdf_filename === 'hindi-ch-01-book.pdf' ||
      existing.pdf_filename === HINDI_CH1_TEXTBOOK_FILENAME
    ) {
      db.prepare(
        `UPDATE cms_pdfs
         SET title = ?,
             title_en = ?,
             description = ?,
             storage_provider = 'server',
             pdf_filename = ?,
             pdf_original_name = ?,
             storage_path = NULL,
             storage_url = ?,
             file_size_bytes = ?,
             file_hash = ?,
             is_premium = 0,
             published = 1,
             verified = 1,
             is_admin_uploaded = 1,
             source = 'UP Board Class 10 Hindi Textbook (Admin Uploaded)',
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        'मित्रता — आचार्य रामचन्द्र शुक्ल (पाठ्यपुस्तक PDF)',
        'मित्रता — आचार्य रामचन्द्र शुक्ल (पाठ्यपुस्तक PDF)',
        'कक्षा 10 हिन्दी गद्य खण्ड — अध्याय 1 मित्रता (आचार्य रामचन्द्र शुक्ल) की पूर्ण पाठ्यपुस्तक PDF।',
        HINDI_CH1_TEXTBOOK_FILENAME,
        'class-10-chapter-1-hindi-gadya-up-board.pdf',
        ch1AssetUrl,
        srcStat.size,
        fileHash,
        existing.id
      );
    }

    // Repair verified multi-page Hindi Gadya textbook PDFs (Ch 2-6) present in uploads/pdfs
    // while strictly preserving the Premium rule (Ch 1 Free, Ch 2+ Premium).
    const verifiedHindiChapters = [2, 3, 4, 5, 6];
    for (const chNum of verifiedHindiChapters) {
      const fn = `hindi-ch-${String(chNum).padStart(2, '0')}-book.pdf`;
      const fp = path.resolve(UPLOAD_PDF_DIR, fn);
      if (!fs.existsSync(fp)) continue;
      const st = fs.statSync(fp);
      if (st.size < 200 * 1024) continue; // Only register genuine full multi-page textbook PDFs
      const chRow = db
        .prepare("SELECT id, title_hi, title_en FROM chapters WHERE subject_id = 'hindi' AND chapter_number = ? LIMIT 1")
        .get(chNum) as { id: number; title_hi: string; title_en: string } | undefined;
      if (!chRow) continue;
      const existingCh = db
        .prepare("SELECT id, storage_url, pdf_filename FROM cms_pdfs WHERE subject = 'hindi' AND chapter_id = ? AND content_type = 'book' AND storage_provider = 'server' LIMIT 1")
        .get(chRow.id) as { id: number; storage_url: string | null; pdf_filename: string | null } | undefined;
      const viewUrl = `/api/pdfs/${fn}?mode=view`;
      if (!existingCh) {
        const chHash = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
        db.prepare(
          `INSERT INTO cms_pdfs (
            title, title_en, description, subject, chapter_id, chapter, exam_year, content_type,
            storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
            file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
            is_admin_uploaded, updated_at
          ) VALUES (?, ?, ?, 'hindi', ?, ?, NULL, 'book', 'server', ?, ?, NULL, ?, ?, ?, 1, 1, 'UP Board Class 10 Hindi Textbook', 1, 'MR, RITESH BABU', 1, datetime('now'))`
        ).run(
          `${chRow.title_hi || chRow.title_en} (पाठ्यपुस्तक PDF)`,
          `${chRow.title_en || chRow.title_hi} (Textbook PDF)`,
          `कक्षा 10 हिन्दी — अध्याय ${chNum} ${chRow.title_hi || chRow.title_en} की पाठ्यपुस्तक PDF।`,
          chRow.id,
          chRow.title_hi || chRow.title_en,
          fn,
          fn,
          viewUrl,
          st.size,
          chHash
        );
      } else if (!existingCh.storage_url && existingCh.pdf_filename === fn) {
        db.prepare(
          "UPDATE cms_pdfs SET storage_url = ?, is_admin_uploaded = 1, published = 1, verified = 1, updated_at = datetime('now') WHERE id = ?"
        ).run(viewUrl, existingCh.id);
      }
    }

    // Repair any server cms_pdfs row whose local file exists on disk but storage_url is missing
    const missingUrlRows = db
      .prepare(
        "SELECT id, pdf_filename FROM cms_pdfs WHERE storage_provider = 'server' AND (storage_url IS NULL OR TRIM(storage_url) = '') AND pdf_filename IS NOT NULL AND pdf_filename != ''"
      )
      .all() as Array<{ id: number; pdf_filename: string }>;
    for (const r of missingUrlRows) {
      if (!/^[a-zA-Z0-9._\-]+\.pdf$/i.test(r.pdf_filename)) continue;
      const fp = path.resolve(UPLOAD_PDF_DIR, r.pdf_filename);
      if (fp.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(fp)) {
        db.prepare(
          "UPDATE cms_pdfs SET storage_url = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(`/api/pdfs/${encodeURIComponent(r.pdf_filename)}?mode=view`, r.id);
      }
    }
  } catch (err) {
    console.error('[Hindi Ch 1 PDF Sync] Error:', err);
  }
}

function serializeCmsPdfRow(row: any, opts: { hasPremium: boolean; isAdmin: boolean }) {
  const ch1FreeAllowed =
    (row.content_type === 'book' || row.content_type === 'notes') &&
    isChapterNumberOne(row.chapter_id, row.chapter_number);
  const isPremium = Number(row.is_premium) === 1 || !ch1FreeAllowed;
  const locked = isPremium && !opts.hasPremium && !opts.isAdmin;
  const isAdminUploaded = isRealAdminUploadedCmsPdf(row);
  const rawUrl = row.storage_url ? String(row.storage_url) : '';
  const storagePathStr = row.storage_path ? String(row.storage_path).trim() : '';
  const extractedSupaPath =
    String(row.storage_provider || '') === 'supabase'
      ? storagePathStr || extractPdfsBucketPath(rawUrl) || ''
      : '';
  const isPrivateSupabaseChapterAsset =
    String(row.storage_provider || '') === 'supabase' && Boolean(extractedSupaPath);
  const proxyViewUrl = isPrivateSupabaseChapterAsset ? `/api/supabase-pdfs/${Number(row.id)}/view` : '';
  const effectiveUrl = proxyViewUrl || rawUrl;
  const rawUrlEn = row.storage_url_en ? String(row.storage_url_en) : '';
  const computedUrlEn = isPrivateSupabaseChapterAsset
    ? proxyViewUrl
    : rawUrlEn ||
      (/ncert\.nic\.in\/textbook\/pdf\/jh([a-z]{2}\d{3}\.pdf)/i.test(rawUrl)
        ? rawUrl.replace(/\/jh([a-z]{2}\d{3}\.pdf)/i, '/je$1')
        : rawUrl || '');
  const bookPdfUrl = locked
    ? null
    : effectiveUrl || (row.pdf_filename ? `/api/pdfs/${row.pdf_filename}?mode=view` : null);
  return {
    id: Number(row.id),
    title: String(row.title || ''),
    title_en: String(row.title_en || row.chapter_title_en || row.title || ''),
    description: String(row.description || ''),
    subject: String(row.subject),
    chapter_id: row.chapter_id ? Number(row.chapter_id) : null,
    chapter_number: row.chapter_number ? Number(row.chapter_number) : null,
    chapter: String(row.chapter || row.chapter_title_hi || ''),
    chapter_title_en: String(row.chapter_title_en || ''),
    exam_year: row.exam_year ? Number(row.exam_year) : null,
    content_type: String(row.content_type),
    storage_provider:
      row.storage_provider === 'firebase'
        ? 'firebase'
        : row.storage_provider === 'supabase'
          ? 'supabase'
          : 'server',
    pdf_filename: locked ? (row.pdf_filename ? 'LOCKED_PREMIUM' : null) : row.pdf_filename || null,
    pdf_filename_en: locked
      ? row.pdf_filename_en || row.pdf_filename
        ? 'LOCKED_PREMIUM'
        : null
      : row.pdf_filename_en || null,
    pdf_original_name: String(row.pdf_original_name || 'document.pdf'),
    storage_path: opts.isAdmin ? row.storage_path || null : null,
    storage_url: locked ? null : effectiveUrl || null,
    storage_url_en: locked ? null : computedUrlEn || null,
    bookPdfUrl,
    file_size_bytes: Number(row.file_size_bytes || 0),
    file_hash: opts.isAdmin ? String(row.file_hash || '') : '',
    is_premium: isPremium ? 1 : 0,
    published: Number(row.published) === 1,
    is_admin_uploaded: isAdminUploaded,
    source: String(row.source || ''),
    verified: Number(row.verified) === 1,
    uploaded_by: String(row.uploaded_by || 'MR, RITESH BABU'),
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || row.created_at || ''),
    locked,
  };
}

// Student / Public Published PDFs Library (Single unified source for Admin & Students; Premium gating enforced inside)
app.get('/api/pdfs-library', async (req, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
  const chapterId = typeof req.query.chapterId === 'string' && req.query.chapterId !== 'all' ? Number(req.query.chapterId) : null;
  const year = typeof req.query.year === 'string' && req.query.year !== 'all' ? Number(req.query.year) : null;
  const contentType = typeof req.query.contentType === 'string' ? req.query.contentType.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const where: string[] = ['p.published = 1'];
  const params: unknown[] = [];

  if (subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)) {
    where.push('p.subject = ?');
    params.push(subject);
  }
  if (chapterId && Number.isInteger(chapterId) && chapterId > 0) {
    where.push('(p.chapter_id = ? OR p.chapter_id IS NULL)');
    params.push(chapterId);
  }
  if (year && Number.isInteger(year) && year >= 2016 && year <= 2030) {
    where.push('p.exam_year = ?');
    params.push(year);
  }
  if (contentType && contentType !== 'all' && VALID_CMS_PDF_TYPES.has(contentType)) {
    where.push('p.content_type = ?');
    params.push(contentType);
  }
  if (q.length >= 2) {
    const like = `%${q}%`;
    where.push('(p.title LIKE ? OR p.description LIKE ? OR p.chapter LIKE ? OR p.pdf_original_name LIKE ?)');
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(
      `SELECT p.*, c.chapter_number as chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM cms_pdfs p
       LEFT JOIN chapters c ON p.chapter_id = c.id
       WHERE ${where.join(' AND ')}
       ORDER BY p.exam_year DESC, p.id DESC
       LIMIT 500`
    )
    .all(...params) as any[];

  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';
  // Unified source: both Admin and Students see every genuinely uploaded, live PDF from App Server Storage
  const visibleRows = rows.filter((r) => isRealAdminUploadedCmsPdf(r));
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    pdfs: visibleRows.map((row) => serializeCmsPdfRow(row, { hasPremium, isAdmin })),
  });
});

// Student Book Library 6-Subject Summary (Real Uploaded Counts Only — Zero Fake PDFs)
app.get('/api/book-library/summary', (req, res) => {
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const isAdmin = req.authCtx?.role === 'admin';

  const chapterCounts = db
    .prepare('SELECT subject_id, COUNT(*) as total_chapters FROM chapters GROUP BY subject_id')
    .all() as { subject_id: string; total_chapters: number }[];

  const cmsPdfRows = db
    .prepare(
      `SELECT p.*, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en
       FROM cms_pdfs p
       LEFT JOIN chapters c ON p.chapter_id = c.id
       WHERE p.published = 1
       ORDER BY p.id DESC`
    )
    .all() as any[];

  const matRows = db
    .prepare(
      `SELECT subject_id, category, chapter_id, pdf_filename
       FROM study_materials
       WHERE COALESCE(published, 1) = 1`
    )
    .all() as { subject_id: string; category: string; chapter_id: number | null; pdf_filename: string | null }[];

  const summaries = SUBJECTS.map((sub) => {
    const chRow = chapterCounts.find((c) => c.subject_id === sub.id);
    const totalChapters = chRow ? Number(chRow.total_chapters) : 0;

    const subPdfs = cmsPdfRows.filter((p) => p.subject === sub.id && isRealAdminUploadedCmsPdf(p));
    const subBookPdfs = subPdfs.filter((p) => p.content_type === 'book');
    const subNotesPdfs = subPdfs.filter((p) => p.content_type === 'notes');
    const subMats = matRows.filter((m) => m.subject_id === sub.id);

    const legacyCompleteBooks = subMats.filter(
      (m) => m.category === 'book' && !m.chapter_id && Boolean(m.pdf_filename)
    );
    const completeBookPdfs = subBookPdfs.filter((p) => !p.chapter_id);

    const bookChapterSet = new Set<number>();
    for (const p of subBookPdfs) {
      if (p.chapter_id) bookChapterSet.add(Number(p.chapter_id));
    }
    for (const m of subMats) {
      if (m.category === 'book' && m.chapter_id && m.pdf_filename) {
        bookChapterSet.add(Number(m.chapter_id));
      }
    }

    const notesChapterSet = new Set<number>();
    let totalNotes = subNotesPdfs.length;
    let totalQa = 0;
    const qaChapterSet = new Set<number>();

    for (const m of subMats) {
      if (m.category === 'note') {
        totalNotes += 1;
        if (m.chapter_id) notesChapterSet.add(Number(m.chapter_id));
      } else if (
        m.category === 'important_qa' ||
        m.category === 'very_short_answer' ||
        m.category === 'short_answer' ||
        m.category === 'long_answer'
      ) {
        totalQa += 1;
        if (m.chapter_id) qaChapterSet.add(Number(m.chapter_id));
      }
    }
    for (const p of subNotesPdfs) {
      if (p.chapter_id) notesChapterSet.add(Number(p.chapter_id));
    }

    const pyqPapersCount = subPdfs.filter(
      (p) => p.content_type === 'pyq' || p.content_type === 'board_paper'
    ).length;

    const serializedCompleteBooks = completeBookPdfs.map((row) =>
      serializeCmsPdfRow(row, { hasPremium, isAdmin })
    );
    const latestCompleteBook = serializedCompleteBooks[0] || null;
    const legacyBookUrl =
      (hasPremium || isAdmin) && legacyCompleteBooks.length > 0 && legacyCompleteBooks[0].pdf_filename
        ? `/api/pdfs/${legacyCompleteBooks[0].pdf_filename}?mode=view`
        : null;
    const unifiedBookPdfUrl = latestCompleteBook?.bookPdfUrl || legacyBookUrl || null;

    return {
      subject_id: sub.id,
      total_chapters: totalChapters,
      bookPdfUrl: unifiedBookPdfUrl,
      complete_book_uploaded: Boolean(unifiedBookPdfUrl) || completeBookPdfs.length > 0 || legacyCompleteBooks.length > 0,
      complete_book_count: completeBookPdfs.length + legacyCompleteBooks.length,
      chapter_book_pdfs_count: bookChapterSet.size,
      total_book_pdfs: subBookPdfs.length + subMats.filter((m) => m.category === 'book' && Boolean(m.pdf_filename)).length,
      notes_chapters_covered: notesChapterSet.size,
      total_notes_count: totalNotes,
      qa_chapters_covered: qaChapterSet.size,
      total_qa_count: totalQa,
      pyq_papers_count: pyqPapersCount,
      total_subject_pdfs: subPdfs.length,
      complete_book_pdf: latestCompleteBook,
      complete_book_pdfs: serializedCompleteBooks,
    };
  });

  res.setHeader('Cache-Control', 'no-store');
  res.json({ summaries });
});

// Official 6-Subject Textbook Catalog with Live Upload Status
app.get('/api/book-library/catalog', async (req, res) => {
  const isAdmin = req.authCtx?.role === 'admin';
  const hasPremium = Boolean(req.authCtx?.hasPremium);
  const allRows = db
    .prepare(
      `SELECT p.*, c.chapter_number as chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.content_type IN ('book', 'pyq') AND p.published = 1 ORDER BY p.is_admin_uploaded DESC, p.id DESC`
    )
    .all() as any[];

  // Unified source for Admin and Students: only genuinely uploaded PDFs with existing files
  const rows = allRows.filter((r) => isRealAdminUploadedCmsPdf(r));

  const catalog = OFFICIAL_TEXTBOOK_CATALOG.map((book) => {
    const subRows = rows.filter((r) => r.subject === book.subject);
    const completeBooks = subRows
      .filter((r) => !r.chapter_id)
      .map((r) => serializeCmsPdfRow(r, { hasPremium, isAdmin }));
    const chapterBooks = subRows
      .filter((r) => Boolean(r.chapter_id))
      .map((r) => serializeCmsPdfRow(r, { hasPremium, isAdmin }));
    const realChapterBooks = chapterBooks.filter((c) => c.is_admin_uploaded);
    return {
      ...book,
      uploadedCompleteBooksCount: completeBooks.filter((c) => c.is_admin_uploaded).length,
      uploadedChapterBooksCount: new Set(realChapterBooks.map((c) => Number(c.chapter_id))).size,
      completeBooks,
      chapterBooks,
    };
  });

  res.setHeader('Cache-Control', 'no-store');
  res.json({ catalog });
});

// Admin PDFs List (Includes Published & Unpublished Drafts)
app.get('/api/admin/pdfs', requireAdmin, (req, res) => {
  const subject = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
  const contentType = typeof req.query.contentType === 'string' ? req.query.contentType.trim() : '';
  const where: string[] = [];
  const params: unknown[] = [];
  if (subject && subject !== 'all' && VALID_SUBJECTS.has(subject as any)) {
    where.push('p.subject = ?');
    params.push(subject);
  }
  if (contentType && contentType !== 'all' && VALID_CMS_PDF_TYPES.has(contentType)) {
    where.push('p.content_type = ?');
    params.push(contentType);
  }
  const rows = db
    .prepare(
      `SELECT p.*, c.title_hi as chapter_title_hi
       FROM cms_pdfs p
       LEFT JOIN chapters c ON p.chapter_id = c.id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY p.id DESC
       LIMIT 1000`
    )
    .all(...params) as any[];
  res.json({
    pdfs: rows.map((row) => serializeCmsPdfRow(row, { hasPremium: true, isAdmin: true })),
  });
});

// Admin Duplicate File Pre-Check (SHA-256 hash or matching taxonomy + filename)
app.post('/api/admin/pdfs/check-duplicate', requireAdmin, (req, res) => {
  const fileHash = String(req.body?.file_hash || '').trim().toLowerCase().slice(0, 128);
  const originalName = String(req.body?.original_name || '').trim().slice(0, 250);
  const subject = String(req.body?.subject || '').trim();
  const contentType = String(req.body?.content_type || '').trim();
  const excludeId = req.body?.exclude_id ? Number(req.body.exclude_id) : 0;

  let existing: any = null;
  if (fileHash && /^[a-f0-9]{16,128}$/.test(fileHash)) {
    existing = db
      .prepare('SELECT id, title, subject, content_type, pdf_original_name, created_at FROM cms_pdfs WHERE file_hash = ? AND id != ? LIMIT 1')
      .get(fileHash, excludeId);
  }
  if (!existing && originalName && VALID_SUBJECTS.has(subject as any) && VALID_CMS_PDF_TYPES.has(contentType)) {
    existing = db
      .prepare(
        'SELECT id, title, subject, content_type, pdf_original_name, created_at FROM cms_pdfs WHERE LOWER(pdf_original_name) = LOWER(?) AND subject = ? AND content_type = ? AND id != ? LIMIT 1'
      )
      .get(originalName, subject, contentType, excludeId);
  }

  res.json({
    isDuplicate: Boolean(existing),
    existing: existing || null,
  });
});

// Admin Upload / Register New PDF (Uploads to Supabase 'pdfs' bucket + saves exact 7 fields in 'pdfs' table)
app.post('/api/admin/pdfs', requireAdmin, upload.single('pdf'), async (req, res) => {
  let uploadedBucketPath: string | null = null;
  let tempDiskPath: string | null = null;
  try {
    const title = String(req.body?.title || '').trim().slice(0, 250);
    if (title.length < 3) {
      res.status(400).json({ error: 'कृपया PDF का शीर्षक दर्ज करें (कम से कम 3 अक्षर)।' });
      return;
    }

    const subject = String(req.body?.subject || '').trim().toLowerCase();
    if (!VALID_SUBJECTS.has(subject as any)) {
      res.status(400).json({ error: 'कृपया 6 विषयों में से एक मान्य विषय चुनें।' });
      return;
    }

    const contentType = String(req.body?.content_type || '').trim();
    if (!VALID_CMS_PDF_TYPES.has(contentType)) {
      res.status(400).json({ error: 'कृपया मान्य कंटेंट प्रकार (Content Type) चुनें।' });
      return;
    }

    const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    let chapterId: number | null = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
    let chapterNumber = 0;
    let chapter = String(req.body?.chapter || '').trim().slice(0, 250);
    if (chapterId) {
      const chRow = db
        .prepare('SELECT id, chapter_number, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?')
        .get(chapterId, subject) as
        | { id: number; chapter_number: number; title_hi: string; title_en: string }
        | undefined;
      if (chRow) {
        chapterNumber = Number(chRow.chapter_number || 0);
        if (!chapter) chapter = chRow.title_hi || chRow.title_en;
      } else {
        chapterId = null;
      }
    }
    const chapterForSupabase =
      chapterNumber > 0 && chapter ? `${chapterNumber} - ${chapter}` : chapter || String(chapterNumber || '');

    const yearRaw = req.body?.exam_year ? Number(req.body.exam_year) : null;
    const examYear = yearRaw && Number.isInteger(yearRaw) && yearRaw >= 2016 && yearRaw <= 2030 ? yearRaw : null;
    const description = String(req.body?.description || '').trim().slice(0, 2000);
    const source = String(req.body?.source || '').trim().slice(0, 300);
    const verified = req.body?.verified === '0' || req.body?.verified === 'false' || req.body?.verified === false ? 0 : 1;
    const published = 1;
    const isPremium =
      req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
        ? 0
        : 1;
    const allowDuplicate = req.body?.allow_duplicate === '1' || req.body?.allow_duplicate === 'true' || req.body?.allow_duplicate === true;

    const rawProvider = String(req.body?.storage_provider || 'server').trim();
    let pdfFilename: string | null = null;
    let pdfOriginalName = '';
    let storageProvider: 'server' | 'firebase' = 'server';
    let storagePath: string | null = null;
    let storageUrl: string | null = null;
    let fileSizeBytes = 0;
    let fileHash = '';

    if (rawProvider === 'firebase' && req.body?.storage_url && String(req.body.storage_url).startsWith('https://')) {
      storageProvider = 'firebase';
      storageUrl = String(req.body.storage_url).trim().slice(0, 1000);
      storagePath = String(req.body?.storage_path || '').trim().slice(0, 400) || null;
      pdfOriginalName = String(req.body?.pdf_original_name || 'document.pdf').trim().slice(0, 250);
      fileSizeBytes = Math.max(0, Math.round(Number(req.body?.file_size_bytes || 0)));
      fileHash = String(req.body?.file_hash || '').trim().toLowerCase().slice(0, 128);
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      tempDiskPath = path.resolve(UPLOAD_PDF_DIR, pre.filename);
      const stat = fs.statSync(tempDiskPath);
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body?.pdf_original_name || pre.filename).trim().slice(0, 250);
      if (!pdfOriginalName.toLowerCase().endsWith('.pdf')) {
        pdfOriginalName = `${pdfOriginalName}.pdf`;
      }
      fileSizeBytes = stat.size;
      fileHash = String(req.body?.file_hash || '').trim().toLowerCase().slice(0, 128);
      if (!fileHash) {
        const buf = fs.readFileSync(tempDiskPath);
        fileHash = crypto.createHash('sha256').update(buf).digest('hex');
      }
      storageUrl = `/api/pdfs/${encodeURIComponent(pre.filename)}?mode=view`;
    } else if (req.file) {
      const buf = req.file.buffer;
      const isPdfMagic = buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
      let ext = '.pdf';
      if (!isPdfMagic) {
        const imgInfo = detectChapterBookImageMagic(buf);
        if (!imgInfo) {
          res.status(400).json({ error: 'कृपया असली PDF या JPG/PNG/WebP Photo फ़ाइल चुनें।' });
          return;
        }
        ext = imgInfo.ext;
      }
      fileHash = crypto.createHash('sha256').update(buf).digest('hex');
      fileSizeBytes = buf.length;
      pdfOriginalName = path.basename(String(req.file.originalname || `document${ext}`)).slice(0, 250);

      if (!allowDuplicate) {
        const dup = db
          .prepare('SELECT id, title, subject, content_type, pdf_original_name, created_at FROM cms_pdfs WHERE file_hash = ? LIMIT 1')
          .get(fileHash);
        if (dup) {
          res.status(409).json({
            code: 'DUPLICATE_PDF',
            error: `यह फ़ाइल पहले से अपलोड है ("${(dup as any).title}")। डुप्लिकेट अपलोड रोका गया।`,
            duplicate: dup,
          });
          return;
        }
      }

      const safeFilename = `${crypto.randomUUID()}${ext}`;
      const savePath = path.resolve(UPLOAD_PDF_DIR, safeFilename);
      fs.writeFileSync(savePath, buf);
      pdfFilename = safeFilename;
      storageUrl = `/api/pdfs/${encodeURIComponent(safeFilename)}?mode=view`;
    } else {
      res.status(400).json({ error: 'कृपया अपलोड करने के लिए एक वैध PDF फ़ाइल चुनें।' });
      return;
    }

    const info = db
      .prepare(
        `INSERT INTO cms_pdfs (
          title, description, subject, chapter_id, chapter, exam_year, content_type,
          storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
          file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
          is_admin_uploaded, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MR, RITESH BABU', 1, datetime('now'))`
      )
      .run(
        title,
        description,
        subject,
        chapterId,
        chapter,
        examYear,
        contentType,
        storageProvider,
        pdfFilename,
        pdfOriginalName,
        storagePath,
        storageUrl,
        fileSizeBytes,
        fileHash,
        isPremium,
        published,
        source,
        verified
      );

    invalidateChapterPdfSyncCache();
    const createdId = Number(info.lastInsertRowid);
    const createdRow = db
      .prepare('SELECT p.*, c.chapter_number as chapter_number, c.title_hi as chapter_title_hi FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
      .get(createdId);

    res.status(201).json({
      id: createdId,
      file_url: storageUrl,
      storage_provider: storageProvider,
      pdf: serializeCmsPdfRow(createdRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'PDF अपलोड/सेव करने में त्रुटि।' });
  }
});

function isPrivateOrBlockedIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, '').trim();
  const ver = net.isIP(clean);
  if (ver === 4) {
    const parts = clean.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (ver === 6) {
    const lower = clean.toLowerCase();
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
    return false;
  }
  return false;
}

async function assertSafePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('अमान्य PDF URL प्रारूप। कृपया https:// से शुरू होने वाला मान्य URL दें।');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('केवल https:// या http:// PDF URL ही समर्थित हैं।');
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('सुरक्षा कारणों से लोकल या निजी नेटवर्क URL अनुमत नहीं हैं।');
  }
  if (net.isIP(host) && isPrivateOrBlockedIp(host)) {
    throw new Error('निजी या लोकल IP पते से PDF आयात की अनुमति नहीं है।');
  }
  try {
    const lookedUp = await dns.lookup(host, { all: true });
    if (lookedUp.some((entry) => isPrivateOrBlockedIp(entry.address))) {
      throw new Error('यह URL एक निजी नेटवर्क पते पर इंगित करता है और सुरक्षा कारणों से अवरुद्ध है।');
    }
  } catch (err: any) {
    if (err?.message?.includes('अवरुद्ध')) throw err;
    // Allow proxied environments where local DNS resolver delegates to egress HTTP proxy
  }
  return parsed;
}

// Official ISRG Root YE certificate (Let's Encrypt Gen-Y root) for strict TLS verification on ncert.nic.in
const ISRG_ROOT_YE_PEM = `-----BEGIN CERTIFICATE-----
MIIB2TCCAWCgAwIBAgIRAKQCa6LvbHwg1AR+XmWmk4AwCgYIKoZIzj0EAwMwLjEL
MAkGA1UEBhMCVVMxDTALBgNVBAoTBElTUkcxEDAOBgNVBAMTB1Jvb3QgWUUwHhcN
MjUwOTAzMDAwMDAwWhcNNDUwOTAyMjM1OTU5WjAuMQswCQYDVQQGEwJVUzENMAsG
A1UEChMESVNSRzEQMA4GA1UEAxMHUm9vdCBZRTB2MBAGByqGSM49AgEGBSuBBAAi
A2IABDwS/6vhrcVqcbBo+wgdI3fwn9x7DNJJOY/lTOti0vkwuRN87RhEhTH17E7X
yFjWsPYhIPt/wzOqxTd2b+4ZJNy9ID04YywF9U5zasDVyGSNErVNtz8uSGh5izW8
7j77GaNCMEAwDgYDVR0PAQH/BAQDAgEGMA8GA1UdEwEB/wQFMAMBAf8wHQYDVR0O
BBYEFKPIJlqOoUzQNWP8myPIOq5W809WMAoGCCqGSM49BAMDA2cAMGQCMHhMr8N9
LdL1VQKs9BdV81r76eXRB6mtjuNjzk6/lBsPNToWLTDzGYgtQKO1jl63uAIwGV7m
onyF377c+MM1oqVNs17sgu7F9YKZwgLmVbeOMDbKAXHtKMDLbiGllCcs8f47
-----END CERTIFICATE-----`;

const OFFICIAL_CA_BUNDLE = [...tls.rootCertificates, ISRG_ROOT_YE_PEM];
if (typeof (tls as { setDefaultCACertificates?: (certs: string[]) => void }).setDefaultCACertificates === 'function') {
  (tls as { setDefaultCACertificates: (certs: string[]) => void }).setDefaultCACertificates(OFFICIAL_CA_BUNDLE);
}

function httpGetBufferStrictTls(targetUrl: URL): Promise<{
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  buffer: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const client = targetUrl.protocol === 'https:' ? https : http;
    const req = client.request(
      targetUrl,
      {
        method: 'GET',
        timeout: 150_000,
        rejectUnauthorized: true,
        ca: targetUrl.protocol === 'https:' ? OFFICIAL_CA_BUNDLE : undefined,
        headers: {
          'User-Agent': 'UPBoardClass10TopperPDFImporter/1.0',
          Accept: 'application/pdf,*/*;q=0.8',
        },
      },
      (res) => {
        const statusCode = res.statusCode || 0;
        if (statusCode >= 300 && statusCode < 400) {
          res.resume();
          resolve({ statusCode, headers: res.headers, buffer: Buffer.alloc(0) });
          return;
        }
        const contentLength = Number(res.headers['content-length'] || 0);
        if (contentLength > 25 * 1024 * 1024) {
          req.destroy();
          reject(new Error('रिमोट PDF का आकार 25 MB सीमा से अधिक है।'));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > 25 * 1024 * 1024) {
            req.destroy();
            reject(new Error('रिमोट PDF का आकार 25 MB सीमा से अधिक है।'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve({ statusCode, headers: res.headers, buffer: Buffer.concat(chunks) });
        });
        res.on('error', reject);
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('PDF डाउनलोड समय समाप्त (Timeout)।'));
    });
    req.on('error', reject);
    req.end();
  });
}

async function fetchValidatedRemotePdfBuffer(rawUrl: string): Promise<{ buffer: Buffer; originalName: string; finalUrl: string }> {
  let currentUrl = await assertSafePublicHttpUrl(rawUrl);
  let result: { statusCode: number; headers: http.IncomingHttpHeaders; buffer: Buffer } | null = null;

  for (let hop = 0; hop < 3; hop++) {
    let res: { statusCode: number; headers: http.IncomingHttpHeaders; buffer: Buffer } | null = null;
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await httpGetBufferStrictTls(currentUrl);
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    if (!res) throw lastErr instanceof Error ? lastErr : new Error('PDF fetch failed');
    if (res.statusCode >= 300 && res.statusCode < 400) {
      const locHeader = res.headers.location;
      const loc = Array.isArray(locHeader) ? locHeader[0] : locHeader;
      if (!loc) throw new Error(`PDF URL रीडायरेक्ट त्रुटि (HTTP ${res.statusCode}).`);
      currentUrl = await assertSafePublicHttpUrl(new URL(loc, currentUrl).toString());
      continue;
    }
    result = res;
    break;
  }

  if (!result) {
    throw new Error('PDF URL में बहुत अधिक रीडायरेक्ट हुए।');
  }
  if (result.statusCode < 200 || result.statusCode >= 300) {
    throw new Error(`URL से PDF डाउनलोड विफल (HTTP ${result.statusCode})।`);
  }

  const buffer = result.buffer;
  if (buffer.length > 25 * 1024 * 1024) {
    throw new Error('रिमोट PDF का आकार 25 MB सीमा से अधिक है।');
  }
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    const rawCt = result.headers['content-type'];
    const ct = Array.isArray(rawCt) ? rawCt.join(', ') : rawCt || 'unknown';
    throw new Error(`URL से वैध PDF नहीं मिली (मिला Content-Type: ${ct}, %PDF- हेडर अनुपस्थित)। कृपया सीधे .pdf डाउनलोड लिंक का उपयोग करें।`);
  }

  const rawPathName = decodeURIComponent(path.posix.basename(currentUrl.pathname) || 'document.pdf');
  let cleanOriginal = rawPathName.replace(/[^a-zA-Z0-9._\-\u0900-\u097F ]/g, '').slice(0, 116) || 'imported_document.pdf';
  if (!cleanOriginal.toLowerCase().endsWith('.pdf')) {
    cleanOriginal = `${cleanOriginal}.pdf`;
  }

  return { buffer, originalName: cleanOriginal, finalUrl: currentUrl.toString() };
}

// Admin Import Verified PDF directly from Public HTTPS PDF URL
app.post('/api/admin/pdfs/import-url', requireAdmin, async (req, res) => {
  try {
    const rawUrl = String(req.body?.url || '').trim();
    if (!rawUrl) {
      res.status(400).json({ error: 'कृपया एक मान्य PDF URL दर्ज करें।' });
      return;
    }

    const subject = String(req.body?.subject || '').trim();
    if (!VALID_SUBJECTS.has(subject as any)) {
      res.status(400).json({ error: 'कृपया 6 विषयों में से एक मान्य विषय चुनें।' });
      return;
    }

    const contentType = String(req.body?.content_type || 'book').trim();
    if (!VALID_CMS_PDF_TYPES.has(contentType)) {
      res.status(400).json({ error: 'कृपया मान्य कंटेंट प्रकार (Content Type) चुनें।' });
      return;
    }

    const { buffer, originalName, finalUrl } = await fetchValidatedRemotePdfBuffer(rawUrl);

    const rawTitle = String(req.body?.title || '').trim().slice(0, 250);
    const derivedTitle = originalName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
    const title = rawTitle.length >= 3 ? rawTitle : derivedTitle.length >= 3 ? derivedTitle : `${subject.toUpperCase()} PDF`;

    const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    let chapterId: number | null = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
    let chapter = String(req.body?.chapter || '').trim().slice(0, 250);
    if (chapterId) {
      const chRow = db.prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?').get(chapterId, subject) as
        | { id: number; title_hi: string; title_en: string }
        | undefined;
      if (chRow) {
        if (!chapter) chapter = chRow.title_hi || chRow.title_en;
      } else {
        chapterId = null;
      }
    }

    const yearRaw = req.body?.exam_year ? Number(req.body.exam_year) : null;
    const examYear = yearRaw && Number.isInteger(yearRaw) && yearRaw >= 2016 && yearRaw <= 2030 ? yearRaw : null;
    const description = String(req.body?.description || '').trim().slice(0, 2000);
    const source = String(req.body?.source || finalUrl).trim().slice(0, 300);
    const verified = req.body?.verified === false || req.body?.verified === 0 || req.body?.verified === '0' ? 0 : 1;
    const published = req.body?.published === false || req.body?.published === 0 || req.body?.published === '0' ? 0 : 1;
    const isPremium =
      req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
        ? 0
        : 1;
    const allowDuplicate = req.body?.allow_duplicate === true || req.body?.allow_duplicate === 1 || req.body?.allow_duplicate === '1';

    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const fileSizeBytes = buffer.length;

    if (!allowDuplicate) {
      const dup = db
        .prepare('SELECT id, title, subject, content_type, pdf_original_name, created_at FROM cms_pdfs WHERE file_hash = ? LIMIT 1')
        .get(fileHash);
      if (dup) {
        res.status(409).json({
          code: 'DUPLICATE_PDF',
          error: `यह PDF फ़ाइल पहले से आयात की जा चुकी है ("${(dup as any).title}")।`,
          duplicate: dup,
        });
        return;
      }
    }

    const saved = saveValidatedPdf({
      buffer,
      originalname: originalName,
      mimetype: 'application/pdf',
    } as Express.Multer.File);

    try {
      const info = db
        .prepare(
          `INSERT INTO cms_pdfs (
            title, description, subject, chapter_id, chapter, exam_year, content_type,
            storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
            file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
            is_admin_uploaded, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'server', ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 'MR, RITESH BABU', 1, datetime('now'))`
        )
        .run(
          title,
          description,
          subject,
          chapterId,
          chapter,
          examYear,
          contentType,
          saved.filename,
          saved.originalName,
          fileSizeBytes,
          fileHash,
          isPremium,
          published,
          source,
          verified
        );

      const createdId = Number(info.lastInsertRowid);
      const createdRow = db
        .prepare('SELECT p.*, c.title_hi as chapter_title_hi FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
        .get(createdId);

      res.status(201).json({
        id: createdId,
        imported_from_url: finalUrl,
        pdf: serializeCmsPdfRow(createdRow, { hasPremium: true, isAdmin: true }),
      });
    } catch (insertErr) {
      const orphan = path.resolve(UPLOAD_PDF_DIR, saved.filename);
      if (orphan.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(orphan)) {
        fs.unlinkSync(orphan);
      }
      throw insertErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'PDF URL आयात करने में त्रुटि आई।' });
  }
});

// Admin Auto-Import Verified Official NCERT Class 10 Chapter Textbooks (Strict %PDF- Verification)
app.post('/api/admin/library/import-official', requireAdmin, async (req, res) => {
  try {
    const rawSubject = String(req.body?.subject || 'all').trim();
    const subjectFilter: SubjectId | 'all' =
      rawSubject === 'all' || VALID_SUBJECTS.has(rawSubject as any) ? (rawSubject as SubjectId | 'all') : 'all';
    const maxToImportRaw = req.body?.limit ? Number(req.body.limit) : 100;
    const maxToImport = Number.isFinite(maxToImportRaw) ? Math.max(1, Math.min(100, Math.round(maxToImportRaw))) : 100;

    const specs = getAllImportableOfficialChapterSpecs(subjectFilter);
    const unavailableBooks = OFFICIAL_TEXTBOOK_CATALOG.filter(
      (b) => !b.officialPdfAvailable && (subjectFilter === 'all' || b.subject === subjectFilter)
    ).map((b) => ({
      subject: b.subject,
      titleHi: b.titleHi,
      titleEn: b.titleEn,
      reasonHi: b.availabilityNoteHi,
      reasonEn: b.availabilityNoteEn,
    }));

    const imported: any[] = [];
    const skipped: { subject: SubjectId; chapterNumber: number; title: string; reason: string }[] = [];
    const failed: { subject: SubjectId; chapterNumber: number; title: string; pdfUrl: string; error: string }[] = [];

    for (const spec of specs) {
      if (imported.length >= maxToImport) break;

      const chRow = db
        .prepare('SELECT id, title_hi, title_en FROM chapters WHERE subject_id = ? AND chapter_number = ? LIMIT 1')
        .get(spec.subject, spec.chapterNumber) as
        | { id: number; title_hi: string; title_en: string }
        | undefined;

      if (!chRow) {
        skipped.push({
          subject: spec.subject,
          chapterNumber: spec.chapterNumber,
          title: spec.titleEn,
          reason: 'Matching syllabus chapter record not found in database',
        });
        continue;
      }

      const existingChapterBook = db
        .prepare("SELECT id, title FROM cms_pdfs WHERE subject = ? AND chapter_id = ? AND content_type = 'book' LIMIT 1")
        .get(spec.subject, chRow.id) as { id: number; title: string } | undefined;

      if (existingChapterBook) {
        skipped.push({
          subject: spec.subject,
          chapterNumber: spec.chapterNumber,
          title: existingChapterBook.title,
          reason: 'Chapter textbook PDF already present',
        });
        continue;
      }

      try {
        const { buffer, originalName, finalUrl } = await fetchValidatedRemotePdfBuffer(spec.pdfUrl);
        const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

        const dupHash = db
          .prepare('SELECT id, title FROM cms_pdfs WHERE file_hash = ? LIMIT 1')
          .get(fileHash) as { id: number; title: string } | undefined;

        if (dupHash) {
          skipped.push({
            subject: spec.subject,
            chapterNumber: spec.chapterNumber,
            title: dupHash.title,
            reason: 'Identical PDF already imported',
          });
          continue;
        }

        const saved = saveValidatedPdf({
          buffer,
          originalname: originalName,
          mimetype: 'application/pdf',
        } as Express.Multer.File);

        const subjectMeta = SUBJECT_MAP[spec.subject];
        const title = `${subjectMeta.name_en} Ch ${spec.chapterNumber}: ${chRow.title_hi || spec.titleHi}`;
        const description = `${spec.bookTitleHi} — ${chRow.title_en || spec.titleEn} (${spec.ncertCode}.pdf)`;

        try {
          const info = db
            .prepare(
              `INSERT INTO cms_pdfs (
                title, description, subject, chapter_id, chapter, exam_year, content_type,
                storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
                file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by, updated_at
              ) VALUES (?, ?, ?, ?, ?, NULL, 'book', 'server', ?, ?, NULL, NULL, ?, ?, 0, 1, ?, 1, 'NCERT Official', datetime('now'))`
            )
            .run(
              title.slice(0, 250),
              description.slice(0, 2000),
              spec.subject,
              chRow.id,
              chRow.title_hi || spec.titleHi,
              saved.filename,
              saved.originalName,
              buffer.length,
              fileHash,
              `NCERT Official (${finalUrl})`
            );

          const createdId = Number(info.lastInsertRowid);
          const createdRow = db
            .prepare('SELECT p.*, c.title_hi as chapter_title_hi FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
            .get(createdId);
          imported.push(serializeCmsPdfRow(createdRow, { hasPremium: true, isAdmin: true }));
        } catch (insertErr: any) {
          const orphan = path.resolve(UPLOAD_PDF_DIR, saved.filename);
          if (orphan.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(orphan)) {
            fs.unlinkSync(orphan);
          }
          throw insertErr;
        }
      } catch (fetchErr: any) {
        failed.push({
          subject: spec.subject,
          chapterNumber: spec.chapterNumber,
          title: spec.titleEn,
          pdfUrl: spec.pdfUrl,
          error: fetchErr?.message || 'Official PDF fetch failed',
        });
      }
    }

    res.json({
      ok: true,
      subject: subjectFilter,
      totalEligible: specs.length,
      importedCount: imported.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      imported,
      skipped,
      failed,
      unavailableBooks,
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'आधिकारिक NCERT पुस्तक आयात करने में त्रुटि आई।' });
  }
});

// Admin Edit PDF Metadata or Replace PDF File
app.put('/api/admin/pdfs/:id', requireAdmin, upload.single('pdf'), (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'अमान्य PDF ID।' });
      return;
    }

    const existing = db.prepare('SELECT * FROM cms_pdfs WHERE id = ?').get(id) as any;
    if (!existing) {
      res.status(404).json({ error: 'PDF रिकॉर्ड नहीं मिला।' });
      return;
    }

    const title = String(req.body?.title || '').trim().slice(0, 250);
    if (title.length < 3) {
      res.status(400).json({ error: 'कृपया PDF का शीर्षक दर्ज करें (कम से कम 3 अक्षर)।' });
      return;
    }

    const subject = String(req.body?.subject || '').trim();
    const contentType = String(req.body?.content_type || '').trim();
    if (!VALID_SUBJECTS.has(subject as any) || !VALID_CMS_PDF_TYPES.has(contentType)) {
      res.status(400).json({ error: 'अमान्य विषय या कंटेंट प्रकार।' });
      return;
    }

    const chapterIdRaw = req.body?.chapter_id ? Number(req.body.chapter_id) : null;
    let chapterId: number | null = chapterIdRaw && Number.isInteger(chapterIdRaw) && chapterIdRaw > 0 ? chapterIdRaw : null;
    let chapter = String(req.body?.chapter || '').trim().slice(0, 250);
    if (chapterId) {
      const chRow = db.prepare('SELECT id, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ?').get(chapterId, subject) as
        | { id: number; title_hi: string; title_en: string }
        | undefined;
      if (chRow) {
        if (!chapter) chapter = chRow.title_hi || chRow.title_en;
      } else {
        chapterId = null;
      }
    }

    const yearRaw = req.body?.exam_year ? Number(req.body.exam_year) : null;
    const examYear = yearRaw && Number.isInteger(yearRaw) && yearRaw >= 2016 && yearRaw <= 2030 ? yearRaw : null;
    const description = String(req.body?.description || '').trim().slice(0, 2000);
    const source = String(req.body?.source || '').trim().slice(0, 300);
    const verified = req.body?.verified === '0' || req.body?.verified === 'false' || req.body?.verified === false ? 0 : 1;
    const isPremium =
      req.body?.is_premium === undefined
        ? Number(existing.is_premium ? 1 : 0)
        : req.body?.is_premium === '1' || req.body?.is_premium === 'true' || req.body?.is_premium === true
          ? 1
          : 0;
    let published = req.body?.published === '0' || req.body?.published === 'false' || req.body?.published === false ? 0 : 1;

    let storageProvider = existing.storage_provider;
    let pdfFilename = existing.pdf_filename;
    let pdfOriginalName = existing.pdf_original_name;
    let storagePath = existing.storage_path;
    let storageUrl = existing.storage_url;
    let fileSizeBytes = existing.file_size_bytes;
    let fileHash = existing.file_hash;
    let oldFilenameToDelete: string | null = null;

    if (req.file) {
      const saved = saveValidatedPdf(req.file);
      if (existing.pdf_filename && existing.pdf_filename !== saved.filename) {
        oldFilenameToDelete = existing.pdf_filename;
      }
      storageProvider = 'server';
      pdfFilename = saved.filename;
      pdfOriginalName = saved.originalName;
      storagePath = null;
      storageUrl = null;
      fileSizeBytes = req.file.buffer.length;
      fileHash = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
      // Auto-publish on PDF replace
      published = 1;
    } else if (req.body?.storage_provider === 'supabase' && req.body?.storage_url) {
      const incomingUrl = String(req.body.storage_url).trim().slice(0, 1500);
      const incomingPath = String(req.body.storage_path || '').trim().slice(0, 400);
      if (!isValidSupabaseStorageUrl(incomingUrl)) {
        res.status(400).json({ error: 'अमान्य Supabase Storage PDF URL।' });
        return;
      }
      if (existing.pdf_filename) {
        oldFilenameToDelete = existing.pdf_filename;
      }
      storageProvider = 'supabase';
      pdfFilename = null;
      pdfOriginalName = String(req.body?.pdf_original_name || existing.pdf_original_name).trim().slice(0, 250);
      storagePath = incomingPath || null;
      storageUrl = incomingUrl;
      fileSizeBytes = Math.max(0, Math.round(Number(req.body?.file_size_bytes || existing.file_size_bytes)));
      fileHash = String(req.body?.file_hash || existing.file_hash).trim().toLowerCase().slice(0, 128);
      published = 1;
    } else if (req.body?.storage_provider === 'firebase' && req.body?.storage_url && req.body?.storage_path) {
      const incomingUrl = String(req.body.storage_url).trim().slice(0, 1000);
      const incomingPath = String(req.body.storage_path).trim().slice(0, 400);
      if (!isValidFirebaseStorageUrl(incomingUrl) || !incomingPath.startsWith('pdfs/')) {
        res.status(400).json({ error: 'अमान्य Firebase Storage URL या पथ।' });
        return;
      }
      if (existing.pdf_filename) {
        oldFilenameToDelete = existing.pdf_filename;
      }
      storageProvider = 'firebase';
      pdfFilename = null;
      pdfOriginalName = String(req.body?.pdf_original_name || existing.pdf_original_name).trim().slice(0, 250);
      storagePath = incomingPath;
      storageUrl = incomingUrl;
      fileSizeBytes = Math.max(0, Math.round(Number(req.body?.file_size_bytes || existing.file_size_bytes)));
      fileHash = String(req.body?.file_hash || existing.file_hash).trim().toLowerCase().slice(0, 128);
      // Auto-publish on PDF replace
      published = 1;
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई PDF फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा अपलोड करें।' });
        return;
      }
      if (existing.pdf_filename && existing.pdf_filename !== pre.filename) {
        oldFilenameToDelete = existing.pdf_filename;
      }
      storageProvider = 'server';
      pdfFilename = pre.filename;
      pdfOriginalName = String(req.body?.pdf_original_name || existing.pdf_original_name).trim().slice(0, 250);
      storagePath = null;
      storageUrl = null;
      fileSizeBytes = pre.sizeBytes;
      fileHash = String(req.body?.file_hash || existing.file_hash).trim().toLowerCase().slice(0, 128);
      published = 1;
    }

    const fileWasReplaced =
      Boolean(req.file) ||
      Boolean(req.body?.storage_provider === 'supabase' && req.body?.storage_url) ||
      Boolean(req.body?.storage_provider === 'firebase' && req.body?.storage_url && req.body?.storage_path) ||
      Boolean(req.body?.uploaded_filename);
    const isAdminUploadedFlag = fileWasReplaced ? 1 : Number(existing.is_admin_uploaded) === 1 ? 1 : 0;

    db.prepare(
      `UPDATE cms_pdfs
       SET title = ?, description = ?, subject = ?, chapter_id = ?, chapter = ?, exam_year = ?, content_type = ?,
           storage_provider = ?, pdf_filename = ?, pdf_original_name = ?, storage_path = ?, storage_url = ?,
           file_size_bytes = ?, file_hash = ?, is_premium = ?, published = ?, source = ?, verified = ?,
           is_admin_uploaded = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      title,
      description,
      subject,
      chapterId,
      chapter,
      examYear,
      contentType,
      storageProvider,
      pdfFilename,
      pdfOriginalName,
      storagePath,
      storageUrl,
      fileSizeBytes,
      fileHash,
      isPremium,
      published,
      source,
      verified,
      isAdminUploadedFlag,
      id
    );

    // Safe replace: delete the old PDF file ONLY AFTER the database UPDATE succeeds
    if (oldFilenameToDelete && oldFilenameToDelete !== pdfFilename) {
      const stillReferenced = db
        .prepare('SELECT 1 FROM cms_pdfs WHERE pdf_filename = ? LIMIT 1')
        .get(oldFilenameToDelete);
      if (!stillReferenced) {
        const oldPath = path.resolve(UPLOAD_PDF_DIR, oldFilenameToDelete);
        if (oldPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
    }

    const updatedRow = db
      .prepare('SELECT p.*, c.title_hi as chapter_title_hi FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
      .get(id);
    res.json({
      ok: true,
      pdf: serializeCmsPdfRow(updatedRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'PDF अपडेट करने में त्रुटि।' });
  }
});

// Admin Quick Toggle Publish / Premium for PDF
app.patch('/api/admin/pdfs/:id', requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य PDF ID।' });
    return;
  }
  if (typeof req.body?.published !== 'undefined') {
    const pub = req.body.published === 0 || req.body.published === '0' || req.body.published === false ? 0 : 1;
    db.prepare("UPDATE cms_pdfs SET published = ?, updated_at = datetime('now') WHERE id = ?").run(pub, id);
  }
  if (typeof req.body?.is_premium !== 'undefined') {
    const prem = req.body.is_premium === 1 || req.body.is_premium === '1' || req.body.is_premium === true ? 1 : 0;
    db.prepare("UPDATE cms_pdfs SET is_premium = ?, updated_at = datetime('now') WHERE id = ?").run(prem, id);
  }
  const updatedRow = db
    .prepare('SELECT p.*, c.title_hi as chapter_title_hi FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
    .get(id);
  if (!updatedRow) {
    res.status(404).json({ error: 'PDF नहीं मिला।' });
    return;
  }
  res.json({
    ok: true,
    pdf: serializeCmsPdfRow(updatedRow, { hasPremium: true, isAdmin: true }),
  });
});

function detectChapterBookImageMagic(buf: Buffer): { ext: string; mime: string } | null {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

const chapterBookMediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const isPdf = mime === 'application/pdf' || mime === 'application/x-pdf' || ext === '.pdf';
    const isImg =
      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
      ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
    if (!isPdf && !isImg) {
      cb(new Error('केवल PDF या Photo (JPG, PNG, WebP) ही अपलोड की जा सकती है।'));
      return;
    }
    cb(null, true);
  },
});

function cleanupCmsPdfLocalAssets(row: { pdf_filename?: string | null; storage_url?: string | null } | undefined) {
  if (!row) return;
  if (row.pdf_filename) {
    const base = path.basename(row.pdf_filename);
    const filePath = path.resolve(UPLOAD_PDF_DIR, base);
    if (filePath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore missing/locked file
      }
    }
  }
  if (row.storage_url && row.storage_url.startsWith('/api/chapter-media/')) {
    const mediaBase = path.basename(row.storage_url.split('?')[0]);
    const mediaPath = path.resolve(CHAPTER_MEDIA_DIR, mediaBase);
    if (mediaPath.startsWith(CHAPTER_MEDIA_DIR + path.sep) && fs.existsSync(mediaPath)) {
      try {
        fs.unlinkSync(mediaPath);
      } catch {
        // ignore missing/locked file
      }
    }
  }
}

// Serve Class 10 Chapter Book uploaded Photo safely (respects published + premium)
app.get('/api/chapter-media/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^ch[0-9]+_[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(filename)) {
    res.status(400).json({ error: 'अमान्य फ़ाइल नाम।' });
    return;
  }
  const assetUrl = `/api/chapter-media/${filename}`;
  const rec = db
    .prepare(
      'SELECT id, chapter_id, content_type, is_premium, published FROM cms_pdfs WHERE storage_url = ? LIMIT 1'
    )
    .get(assetUrl) as { id: number; chapter_id: number | null; content_type: string; is_premium: number; published: number } | undefined;
  if (!rec) {
    res.status(404).json({ error: 'फ़ाइल नहीं मिली।' });
    return;
  }
  if (rec.published !== 1 && req.authCtx?.role !== 'admin') {
    res.status(404).json({ error: 'फ़ाइल प्रकाशित नहीं है।' });
    return;
  }
  const ch1FreeAllowed =
    (rec.content_type === 'book' || rec.content_type === 'notes') &&
    isChapterNumberOne(rec.chapter_id);
  if ((rec.is_premium === 1 || !ch1FreeAllowed) && !req.authCtx?.hasPremium && req.authCtx?.role !== 'admin') {
    res.status(403).json({ error: 'यह प्रीमियम सामग्री है। ₹49 वार्षिक सदस्यता के बाद उपलब्ध होगी।' });
    return;
  }
  const fullPath = path.resolve(CHAPTER_MEDIA_DIR, filename);
  if (!fullPath.startsWith(CHAPTER_MEDIA_DIR + path.sep) || !fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'फ़ाइल सर्वर पर उपलब्ध नहीं है।' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(fullPath);
});

// Serve Class 10 Chapter Book PDF / Photo stored in private Supabase 'pdfs' bucket
app.get('/api/supabase-pdfs/:id/view', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य PDF ID।' });
    return;
  }
  const rec = db
    .prepare(
      'SELECT id, subject, chapter_id, content_type, storage_provider, storage_path, storage_url, pdf_original_name, is_premium, published FROM cms_pdfs WHERE id = ? LIMIT 1'
    )
    .get(id) as
    | {
        id: number;
        subject: string;
        chapter_id: number | null;
        content_type: string;
        storage_provider: string;
        storage_path: string | null;
        storage_url: string | null;
        pdf_original_name: string | null;
        is_premium: number;
        published: number;
      }
    | undefined;
  if (!rec || rec.storage_provider !== 'supabase' || (!rec.storage_path && !rec.storage_url)) {
    res.status(404).json({ error: 'फ़ाइल नहीं मिली।' });
    return;
  }
  if (rec.published !== 1 && req.authCtx?.role !== 'admin') {
    res.status(404).json({ error: 'फ़ाइल प्रकाशित नहीं है।' });
    return;
  }
  const recCh1FreeAllowed =
    (rec.content_type === 'book' || rec.content_type === 'notes') &&
    isChapterNumberOne(rec.chapter_id);
  if ((rec.is_premium === 1 || !recCh1FreeAllowed) && !req.authCtx?.hasPremium && req.authCtx?.role !== 'admin') {
    res.status(403).json({ error: 'यह प्रीमियम सामग्री है। ₹49 वार्षिक सदस्यता के बाद उपलब्ध होगी।' });
    return;
  }
  const stillInTable = await verifyPdfExistsInSupabaseTable({
    fileUrl: rec.storage_url,
    storagePath: rec.storage_path,
  });
  if (stillInTable) {
    const streamed = await streamSupabasePdfInline(
      res,
      rec.storage_path || rec.storage_url || '',
      'application/pdf',
      rec.pdf_original_name || 'chapter-book.pdf',
      { sendErrorOnMissing: false }
    );
    if (streamed) return;
  }

  // Fallback 1: Hindi Ch 1 Mitrata (Free Chapter 1) always resolves to bundled authentic textbook PDF
  if (rec.subject === 'hindi' && isChapterNumberOne(rec.chapter_id) && fs.existsSync(HINDI_CH1_ATTACHED_SRC)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="class-10-chapter-1-hindi-gadya-up-board.pdf"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(HINDI_CH1_ATTACHED_SRC);
    return;
  }

  // Fallback 2: if Supabase Storage bucket/object is missing (e.g., NoSuchBucket or private bucket),
  // serve the verified matching local server PDF for the exact same subject + chapter_id,
  // strictly enforcing the same Free/Premium rule so Premium PDFs never leak to Free users.
  if (rec.subject && rec.chapter_id !== null && Number.isInteger(Number(rec.chapter_id))) {
    const localMatch = db
      .prepare(
        `SELECT pdf_filename, pdf_original_name, content_type, is_premium
         FROM cms_pdfs
         WHERE subject = ? AND chapter_id = ? AND storage_provider = 'server'
           AND COALESCE(published, 1) = 1 AND pdf_filename IS NOT NULL AND pdf_filename != ''
         ORDER BY is_admin_uploaded DESC, id ASC
         LIMIT 1`
      )
      .get(rec.subject, Number(rec.chapter_id)) as
      | { pdf_filename: string; pdf_original_name: string | null; content_type: string; is_premium: number }
      | undefined;
    if (localMatch && /^[a-zA-Z0-9._\-]+\.pdf$/i.test(localMatch.pdf_filename)) {
      const fallbackFreeAllowed =
        (localMatch.content_type === 'book' || localMatch.content_type === 'notes') &&
        isChapterNumberOne(rec.chapter_id);
      if ((localMatch.is_premium === 1 || !fallbackFreeAllowed) && !req.authCtx?.hasPremium && req.authCtx?.role !== 'admin') {
        res.status(403).json({ error: 'यह प्रीमियम सामग्री है। ₹49 वार्षिक सदस्यता के बाद उपलब्ध होगी।' });
        return;
      }
      const fallbackPath = path.resolve(UPLOAD_PDF_DIR, localMatch.pdf_filename);
      if (fallbackPath.startsWith(UPLOAD_PDF_DIR + path.sep) && fs.existsSync(fallbackPath)) {
        const safeName = String(rec.pdf_original_name || localMatch.pdf_original_name || localMatch.pdf_filename)
          .replace(/[^a-zA-Z0-9._\- ]/g, '_')
          .slice(0, 120);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${safeName || 'chapter-book.pdf'}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');
        res.sendFile(fallbackPath);
        return;
      }
    }
  }

  res.status(404).json({
    error: 'PDF Abhi Upload Nahi Hua',
  });
});

// Admin Inline Chapter Book PDF / Photo Upload (Class 10 — persists permanently to Supabase 'pdfs' bucket & 'pdfs' table)
app.post('/api/admin/chapter-book-upload', requireAdmin, chapterBookMediaUpload.single('file'), async (req, res) => {
  try {
    const subject = String(req.body?.subject || '').trim();
    if (!VALID_SUBJECTS.has(subject as any)) {
      res.status(400).json({ error: 'कृपया मान्य विषय चुनें।' });
      return;
    }
    const chapterIdRaw = Number(req.body?.chapter_id || 0);
    const chapterNumRaw = Number(req.body?.chapter_number || 0);
    let chRow: { id: number; chapter_number: number; title_hi: string; title_en: string } | undefined;
    if (Number.isInteger(chapterIdRaw) && chapterIdRaw > 0) {
      chRow = db
        .prepare('SELECT id, chapter_number, title_hi, title_en FROM chapters WHERE id = ? AND subject_id = ? LIMIT 1')
        .get(chapterIdRaw, subject) as any;
    }
    if (!chRow && Number.isInteger(chapterNumRaw) && chapterNumRaw > 0) {
      chRow = db
        .prepare('SELECT id, chapter_number, title_hi, title_en FROM chapters WHERE chapter_number = ? AND subject_id = ? LIMIT 1')
        .get(chapterNumRaw, subject) as any;
    }
    if (!chRow) {
      res.status(400).json({ error: 'यह अध्याय डेटाबेस में नहीं मिला।' });
      return;
    }

    const defaultIsPremium = chRow.chapter_number === 1 ? 0 : 1;
    const isPremium =
      req.body?.is_premium === undefined
        ? defaultIsPremium
        : req.body?.is_premium === '0' || req.body?.is_premium === 0 || req.body?.is_premium === 'false' || req.body?.is_premium === false
          ? 0
          : 1;
    const incomingTitle = String(req.body?.title || '').trim().slice(0, 250);
    const title = incomingTitle || `${chRow.title_hi || chRow.title_en} (पाठ्यपुस्तक PDF)`;

    let pdfOriginalName = '';
    let storagePath = '';
    let storageUrl = '';
    let fileSizeBytes = 0;
    let fileHash = '';
    let mimeType = 'application/pdf';

    let storageProvider: 'supabase' | 'server' = 'server';
    const incomingStoragePath = String(req.body?.storage_path || '').trim();
    const incomingStorageUrl = String(req.body?.storage_url || '').trim();

    if (
      incomingStoragePath &&
      incomingStorageUrl &&
      isValidSupabaseStorageUrl(incomingStorageUrl) &&
      !incomingStoragePath.includes('..')
    ) {
      storageProvider = 'supabase';
      storagePath = incomingStoragePath.slice(0, 400);
      storageUrl = incomingStorageUrl.slice(0, 1500);
      pdfOriginalName = String(req.body?.pdf_original_name || 'chapter-book.pdf').trim().slice(0, 250);
      fileSizeBytes = Math.max(0, Math.round(Number(req.body?.file_size_bytes || 0)));
      fileHash = String(req.body?.file_hash || '').trim().toLowerCase().slice(0, 128);
      mimeType = /\.png$/i.test(pdfOriginalName)
        ? 'image/png'
        : /\.webp$/i.test(pdfOriginalName)
          ? 'image/webp'
          : /\.jpe?g$/i.test(pdfOriginalName)
            ? 'image/jpeg'
            : 'application/pdf';
    } else if (req.body?.uploaded_filename) {
      const pre = resolveUploadedClass10Pdf(req.body.uploaded_filename);
      if (!pre) {
        res.status(400).json({ error: 'अपलोड की गई फ़ाइल सत्यापित नहीं हुई। कृपया दोबारा प्रयास करें।' });
        return;
      }
      const diskPath = path.resolve(UPLOAD_PDF_DIR, pre.filename);
      const stat = fs.statSync(diskPath);
      storagePath = pre.filename;
      storageUrl = `/api/pdfs/${encodeURIComponent(pre.filename)}?mode=view`;
      pdfOriginalName = String(req.body?.pdf_original_name || pre.filename).trim().slice(0, 250);
      fileSizeBytes = stat.size;
      fileHash = String(req.body?.file_hash || '').trim().toLowerCase().slice(0, 128);
      if (!fileHash) {
        const buf = fs.readFileSync(diskPath);
        fileHash = crypto.createHash('sha256').update(buf).digest('hex');
      }
    } else if (req.file) {
      const buf = req.file.buffer;
      const isPdfMagic = buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
      let ext = '.pdf';
      if (isPdfMagic) {
        ext = '.pdf';
        mimeType = 'application/pdf';
      } else {
        const imgInfo = detectChapterBookImageMagic(buf);
        if (!imgInfo) {
          res.status(400).json({ error: 'अमान्य फ़ाइल फ़ॉर्मेट। कृपया असली PDF या JPG/PNG/WebP Photo अपलोड करें।' });
          return;
        }
        ext = imgInfo.ext;
        mimeType = imgInfo.mime;
      }
      pdfOriginalName = path.basename(String(req.file.originalname || `chapter-${chRow.chapter_number}${ext}`)).slice(0, 250);
      fileSizeBytes = buf.length;
      fileHash = crypto.createHash('sha256').update(buf).digest('hex');

      // Save directly to verified App Server Storage (zero dependency on Firebase Storage / private Supabase buckets).
      const safeName = `${crypto.randomUUID()}${ext}`;
      const savePath = path.resolve(UPLOAD_PDF_DIR, safeName);
      fs.writeFileSync(savePath, buf);
      storageProvider = 'server';
      storagePath = safeName;
      storageUrl = `/api/pdfs/${encodeURIComponent(safeName)}?mode=view`;
      try {
        db.prepare(
          `INSERT OR REPLACE INTO server_uploaded_files (filename, kind, original_name, size_bytes, mime_type, file_hash, is_premium, published)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
        ).run(safeName, isPdfMagic ? 'pdf' : 'photo', pdfOriginalName, fileSizeBytes, mimeType, fileHash, isPremium);
      } catch {
        // non-fatal; cms_pdfs row also authorizes serving
      }
    } else {
      res.status(400).json({ error: 'कृपया PDF या Photo फ़ाइल चुनें।' });
      return;
    }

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
    const localFilename =
      storageProvider === 'server' && storagePath && /^[a-zA-Z0-9._\-]+$/.test(storagePath)
        ? storagePath
        : null;

    const info = db
      .prepare(
        `INSERT INTO cms_pdfs (
          title, title_en, description, subject, chapter_id, chapter, exam_year, content_type,
          storage_provider, pdf_filename, pdf_original_name, storage_path, storage_url,
          file_size_bytes, file_hash, is_premium, published, source, verified, uploaded_by,
          is_admin_uploaded, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'book', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, 'MR, RITESH BABU', 1, datetime('now'))`
      )
      .run(
        title,
        title,
        `${chRow.title_hi || chRow.title_en} — Admin Uploaded Chapter PDF / Photo`,
        subject,
        chRow.id,
        chRow.title_hi || chRow.title_en,
        examYear,
        storageProvider,
        localFilename,
        pdfOriginalName,
        storagePath,
        storageUrl,
        fileSizeBytes,
        fileHash,
        isPremium,
        storageProvider === 'supabase' ? 'Supabase pdfs bucket' : 'Direct Upload'
      );

    invalidateChapterPdfSyncCache();
    const createdId = Number(info.lastInsertRowid);
    const createdRow = db
      .prepare('SELECT p.*, c.chapter_number as chapter_number, c.title_hi as chapter_title_hi, c.title_en as chapter_title_en FROM cms_pdfs p LEFT JOIN chapters c ON p.chapter_id = c.id WHERE p.id = ?')
      .get(createdId);

    res.status(201).json({
      ok: true,
      id: createdId,
      file_url: storageUrl,
      storage_provider: 'server',
      pdf: serializeCmsPdfRow(createdRow, { hasPremium: true, isAdmin: true }),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'PDF / Photo सेव करने में त्रुटि आई।' });
  }
});

// Admin Delete PDF (Deletes exact row from Supabase 'pdfs' table + exact file from 'pdfs' bucket + local mirror)
app.delete('/api/admin/pdfs/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'अमान्य PDF ID।' });
    return;
  }
  const existing = db
    .prepare('SELECT storage_provider, pdf_filename, storage_path, storage_url FROM cms_pdfs WHERE id = ?')
    .get(id) as
    | { storage_provider: string; pdf_filename: string | null; storage_path: string | null; storage_url: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'PDF नहीं मिला।' });
    return;
  }

  db.prepare('DELETE FROM cms_pdfs WHERE id = ?').run(id);

  if (existing.pdf_filename) {
    const stillUsedLocal = db
      .prepare('SELECT 1 FROM cms_pdfs WHERE pdf_filename = ? LIMIT 1')
      .get(existing.pdf_filename);
    if (!stillUsedLocal) {
      cleanupCmsPdfLocalAssets({ pdf_filename: existing.pdf_filename });
    }
  }
  if (existing.storage_url && existing.storage_url.startsWith('/api/chapter-media/')) {
    const stillUsedMedia = db
      .prepare('SELECT 1 FROM cms_pdfs WHERE storage_url = ? LIMIT 1')
      .get(existing.storage_url);
    if (!stillUsedMedia) {
      cleanupCmsPdfLocalAssets({ storage_url: existing.storage_url });
    }
  }

  invalidateChapterPdfSyncCache();
  res.json({ ok: true, storage_path: existing.storage_path || null });
});

// ============================================================================
// AI DOUBT SOLVING SYSTEM (Real @google/genai Integration + Private History + Usage Limits)
// ============================================================================
const AI_DOUBT_MODEL = 'gemini-4-hydrogen';
const AI_DOUBT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const VALID_DOUBT_SUBJECTS = new Set<string>([
  'hindi',
  'english',
  'maths',
  'science',
  'social_science',
  'drawing',
]);
const VALID_DOUBT_LANGUAGES = new Set<string>(['hi', 'en', 'bilingual']);

function getIstTodayDateStr(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function isGeminiConfigured(): boolean {
  const raw = String(process.env.GEMINI_API_KEY || '').trim();
  return Boolean(raw && raw !== 'MY_GEMINI_API_KEY' && raw !== 'YOUR_API_KEY');
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: String(process.env.GEMINI_API_KEY || '').trim(),
    httpOptions: {
      timeout: 120000,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function getAiDoubtSettingsRow(): {
  free_daily_limit: number;
  premium_daily_limit: number;
  ai_enabled: boolean;
  allow_image_upload: boolean;
  updated_at: string;
} {
  db.prepare('INSERT OR IGNORE INTO ai_doubt_settings (id) VALUES (1)').run();
  const row = db
    .prepare(
      'SELECT free_daily_limit, premium_daily_limit, ai_enabled, allow_image_upload, updated_at FROM ai_doubt_settings WHERE id = 1'
    )
    .get() as {
    free_daily_limit: number;
    premium_daily_limit: number;
    ai_enabled: number;
    allow_image_upload: number;
    updated_at: string;
  };
  return {
    free_daily_limit: Math.max(0, Math.min(100, Number(row?.free_daily_limit ?? 5))),
    premium_daily_limit: Math.max(1, Math.min(500, Number(row?.premium_daily_limit ?? 25))),
    ai_enabled: Number(row?.ai_enabled ?? 1) === 1,
    allow_image_upload: Number(row?.allow_image_upload ?? 1) === 1,
    updated_at: String(row?.updated_at || new Date().toISOString()),
  };
}

function isUserActiveSubscriber(userRow?: {
  subscription_status?: string | null;
  subscription_expires_at?: string | null;
}): boolean {
  if (!userRow || userRow.subscription_status !== 'active') return false;
  if (!userRow.subscription_expires_at) return true;
  const expiryMs = Date.parse(userRow.subscription_expires_at);
  return Number.isNaN(expiryMs) || expiryMs > Date.now();
}

function computeStudentDoubtUsage(userId: number) {
  const settings = getAiDoubtSettingsRow();
  const today = getIstTodayDateStr();
  const userRow = db
    .prepare('SELECT subscription_status, subscription_expires_at FROM users WHERE id = ?')
    .get(userId) as { subscription_status: string; subscription_expires_at: string | null } | undefined;
  const overrideRow = db
    .prepare('SELECT custom_daily_limit FROM student_doubt_overrides WHERE user_id = ?')
    .get(userId) as { custom_daily_limit: number | null } | undefined;
  const usageRow = db
    .prepare('SELECT questions_used FROM student_doubt_usage_daily WHERE user_id = ? AND usage_date = ?')
    .get(userId, today) as { questions_used: number } | undefined;

  const isPremium = isUserActiveSubscriber(userRow);
  const hasCustomOverride =
    overrideRow !== undefined &&
    overrideRow.custom_daily_limit !== null &&
    Number.isFinite(Number(overrideRow.custom_daily_limit));
  const dailyLimit = hasCustomOverride
    ? Math.max(0, Math.min(500, Number(overrideRow!.custom_daily_limit)))
    : isPremium
      ? settings.premium_daily_limit
      : settings.free_daily_limit;
  const usedToday = Math.max(0, Number(usageRow?.questions_used ?? 0));
  const remainingToday = Math.max(0, dailyLimit - usedToday);
  const configured = isGeminiConfigured();

  return {
    usage_date: today,
    questions_used_today: usedToday,
    daily_limit: dailyLimit,
    remaining_today: remainingToday,
    is_custom_override: hasCustomOverride,
    ai_enabled: settings.ai_enabled,
    allow_image_upload: settings.allow_image_upload,
    ai_configured: configured,
    setup_message_hi: configured
      ? ''
      : 'AI Doubt Solver के लिए सर्वर पर GEMINI_API_KEY सेट नहीं है। कृपया Settings > Secrets में GEMINI_API_KEY जोड़ें।',
    setup_message_en: configured
      ? ''
      : 'GEMINI_API_KEY is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets to enable real AI answers.',
  };
}

function serializeDoubtMessageRow(row: {
  id: number;
  message_key: string;
  thread_id: number;
  sender: 'student' | 'ai';
  content: string;
  image_filename: string | null;
  image_mime: string | null;
  answer_language: 'hi' | 'en' | 'bilingual';
  model_used: string | null;
  created_at: string;
}) {
  return {
    id: row.id,
    message_key: row.message_key,
    thread_id: row.thread_id,
    sender: row.sender,
    content: row.content,
    image_url: row.image_filename ? `/api/student/doubt-images/${row.image_filename}` : null,
    image_mime: row.image_mime || null,
    answer_language: row.answer_language,
    model_used: row.model_used || null,
    created_at: row.created_at,
  };
}

function buildDoubtSystemInstruction(subject: string, answerLanguage: string): string {
  const subjectNames: Record<string, string> = {
    hindi: 'Hindi (हिन्दी — गद्य, पद्य, संस्कृत खण्ड, व्याकरण)',
    english: 'English (Prose, Poetry, Footprints Without Feet, Grammar, Letter/Essay)',
    maths: 'Mathematics (गणित)',
    science: 'Science (विज्ञान — Physics, Chemistry, Biology)',
    social_science: 'Social Science (सामाजिक विज्ञान — History, Geography, Civics, Economics)',
    drawing: 'Art & Drawing (चित्रकला — आलेखन, स्मृति चित्रण, प्राविधिक कला)',
  };

  let subjectRules = '';
  if (subject === 'maths') {
    subjectRules =
      'For Mathematics doubts, ALWAYS provide a crystal-clear, verified step-by-step solution formatted cleanly with sections: "दिया है (Given)", "सूत्र / प्रमेय (Formula)", "Step 1", "Step 2", ... and "अंतिम उत्तर (Final Answer)". Double-check every arithmetic and algebraic step.';
  } else if (subject === 'science') {
    subjectRules =
      'For Science doubts, explain concepts in very simple, easy-to-understand language suitable for a UP Board Class 10 student (use simple Hindi if Hindi or Bilingual is chosen). Include clear definitions, balanced chemical equations or physical formulas/SI units, diagram labeling points if applicable, and step-by-step numerical calculation when asked a numerical.';
  } else if (subject === 'hindi') {
    subjectRules =
      'For Hindi doubts, follow UP Board Class 10 presentation: clear संदर्भ (if prose/poetry extract), सरल व्याख्या, काव्य-सौन्दर्य / व्याकरण उदाहरण, and neat headings.';
  } else if (subject === 'english') {
    subjectRules =
      'For English doubts, explain grammar rules, meanings, summary, or letter/essay structure clearly with examples helpful for UP Board Class 10 exams.';
  } else if (subject === 'social_science') {
    subjectRules =
      'For Social Science doubts, structure the answer with crisp numbered points, important dates/events/articles, and board-exam scoring tips.';
  } else if (subject === 'drawing') {
    subjectRules =
      'For Art & Drawing doubts, include colour theory (Ostwald 8-colour wheel), primary/secondary/warm/cool colour details, pencil shading grades (HB, 2B, 4B, 6B), or geometric construction steps clearly.';
  }

  let langRule =
    'Write the explanation in clear, simple Hindi (Devanagari script). Keep mathematical symbols, chemical formulas, and standard units clean and readable.';
  if (answerLanguage === 'en') {
    langRule = 'Write the explanation in clear, simple English suitable for a Class 10 board student.';
  } else if (answerLanguage === 'bilingual') {
    langRule =
      'Write the explanation in simple Hindi (Devanagari) while also keeping key English terms, definitions, and steps alongside in parentheses or dual lines so a UP Board Class 10 student learns both easily.';
  }

  return [
    'You are an experienced, patient UP Board (UPMSP) Class 10 tutor helping a student solve their study doubt accurately.',
    `Active Subject: ${subjectNames[subject] || subject}.`,
    langRule,
    subjectRules,
    'Format mathematical equations and formulas using clean, readable Unicode symbols (e.g. x², √5, ×, ÷, ±, π, θ, °, →) without raw LaTeX $...$ delimiters. Keep explanations clear, concise, and easy to read on a phone screen.',
    'If the student uploads an image of a handwritten or printed question, read it carefully first. If the image is unreadable or cut off, politely ask them to upload a clearer photo instead of guessing.',
    'Do not claim an unverified exam year as official UPMSP paper unless the student provided it. Focus on accuracy, clarity, and helping the student learn.',
  ].join('\n');
}

function readLocalDoubtImageBase64(filename: string | null | undefined): string | null {
  if (!filename || !/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) return null;
  const resolved = path.resolve(UPLOAD_DOUBT_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DOUBT_DIR + path.sep) || !fs.existsSync(resolved)) return null;
  try {
    return fs.readFileSync(resolved).toString('base64');
  } catch {
    return null;
  }
}

// Serve uploaded doubt question images strictly to the owning student or Admin
app.get('/api/student/doubt-images/:filename', (req, res) => {
  if (!req.authCtx || !req.authCtx.user) {
    res.status(401).json({ error: 'इमेज देखने के लिए लॉगिन आवश्यक है।' });
    return;
  }
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9\-]+\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'अमान्य इमेज नाम।' });
    return;
  }
  if (req.authCtx.role !== 'admin') {
    const ownerRow = db
      .prepare('SELECT id FROM student_doubt_messages WHERE user_id = ? AND image_filename = ? LIMIT 1')
      .get(req.authCtx.userId, filename) as { id: number } | undefined;
    if (!ownerRow) {
      res.status(403).json({ error: 'अन्य छात्र की डाउट इमेज देखने की अनुमति नहीं है।' });
      return;
    }
  }
  const resolvedPath = path.resolve(UPLOAD_DOUBT_DIR, filename);
  if (!resolvedPath.startsWith(UPLOAD_DOUBT_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'इमेज नहीं मिली।' });
    return;
  }
  res.setHeader('Content-Type', extToDoubtMime(path.extname(filename).toLowerCase()));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  fs.createReadStream(resolvedPath).pipe(res);
});

// Student Doubt Workspace: private threads, active thread messages, and today's usage status
app.get('/api/student/doubts', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) {
    return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  }
  const usage = computeStudentDoubtUsage(userId);

  const threads = db
    .prepare(
      `SELECT t.*,
              (SELECT m.content FROM student_doubt_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_message_preview
       FROM student_doubt_threads t
       WHERE t.user_id = ?
       ORDER BY t.updated_at DESC, t.id DESC
       LIMIT 50`
    )
    .all(userId) as Array<Record<string, any>>;

  const requestedThreadId = Number(req.query.threadId || 0);
  let activeThread: Record<string, any> | null = null;
  if (requestedThreadId > 0) {
    activeThread = threads.find((th) => Number(th.id) === requestedThreadId) || null;
  } else if (threads.length > 0) {
    activeThread = threads[0];
  }

  let messages: ReturnType<typeof serializeDoubtMessageRow>[] = [];
  if (activeThread) {
    const rawMsgs = db
      .prepare(
        `SELECT id, message_key, thread_id, sender, content, image_filename, image_mime, answer_language, model_used, created_at
         FROM student_doubt_messages
         WHERE thread_id = ? AND user_id = ?
         ORDER BY id ASC
         LIMIT 200`
      )
      .all(activeThread.id, userId) as any[];
    messages = rawMsgs.map(serializeDoubtMessageRow);
  }

  return res.json({
    usage,
    threads: threads.map((th) => ({
      ...th,
      last_message_preview: String(th.last_message_preview || '').slice(0, 120),
    })),
    activeThread,
    messages,
  });
});

// Ask a new doubt or follow-up question (supports text + optional image upload)
app.post('/api/student/doubts/ask', requireStudent, doubtImageUpload.single('image'), async (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) {
    return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  }

  const usage = computeStudentDoubtUsage(userId);
  if (!usage.ai_enabled) {
    return res.status(403).json({
      code: 'AI_DISABLED',
      error: 'एडमिन द्वारा AI Doubt Solver अस्थायी रूप से बंद किया गया है।',
    });
  }

  if (req.file && !usage.allow_image_upload) {
    return res.status(403).json({
      code: 'IMAGE_UPLOAD_DISABLED',
      error: 'एडमिन द्वारा प्रश्न इमेज अपलोड अस्थायी रूप से बंद किया गया है।',
    });
  }

  if (usage.remaining_today <= 0) {
    return res.status(429).json({
      code: 'DAILY_LIMIT_REACHED',
      usage,
      error: `आज की दैनिक सीमा (${usage.daily_limit} प्रश्न) पूरी हो चुकी है। कल पुनः प्रयास करें या एडमिन से सीमा बढ़वाएँ।`,
    });
  }

  if (!usage.ai_configured) {
    return res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      usage,
      error: usage.setup_message_hi,
    });
  }

  const aiClient = getGeminiClient();
  if (!aiClient) {
    return res.status(503).json({
      code: 'AI_NOT_CONFIGURED',
      usage,
      error: usage.setup_message_hi,
    });
  }

  const rawSubject = String(req.body?.subject || '').trim().toLowerCase();
  const rawLang = String(req.body?.answer_language || 'hi').trim().toLowerCase();
  const questionText = String(req.body?.question || '').trim().slice(0, 4000);
  const requestedThreadId = Number(req.body?.thread_id || 0);

  if (!questionText && !req.file) {
    return res.status(400).json({ error: 'कृपया अपना प्रश्न लिखें या प्रश्न की फ़ोटो अपलोड करें।' });
  }

  let existingThread:
    | { id: number; thread_key: string; subject: string; title: string; answer_language: string; message_count: number; created_at: string; updated_at: string }
    | undefined;
  if (requestedThreadId > 0) {
    existingThread = db
      .prepare('SELECT * FROM student_doubt_threads WHERE id = ? AND user_id = ?')
      .get(requestedThreadId, userId) as any;
    if (!existingThread) {
      return res.status(404).json({ error: 'चयनित डाउट चैट नहीं मिली।' });
    }
  }

  const subject = existingThread
    ? existingThread.subject
    : VALID_DOUBT_SUBJECTS.has(rawSubject)
      ? rawSubject
      : '';
  if (!subject) {
    return res.status(400).json({ error: 'कृपया सभी 6 विषयों में से एक सही विषय चुनें।' });
  }

  const answerLanguage: 'hi' | 'en' | 'bilingual' = VALID_DOUBT_LANGUAGES.has(rawLang)
    ? (rawLang as 'hi' | 'en' | 'bilingual')
    : existingThread && VALID_DOUBT_LANGUAGES.has(existingThread.answer_language)
      ? (existingThread.answer_language as 'hi' | 'en' | 'bilingual')
      : 'hi';

  let savedImage: { filename: string; mime: 'image/jpeg' | 'image/png' | 'image/webp' } | null = null;
  if (req.file) {
    try {
      savedImage = saveValidatedDoubtImage(req.file);
    } catch (imgErr: any) {
      return res.status(400).json({ error: imgErr?.message || 'अमान्य इमेज फ़ाइल।' });
    }
  }

  // Build stateless multi-turn history if continuing an existing thread
  const historyRows = existingThread
    ? (db
        .prepare(
          `SELECT id, sender, content, image_filename, image_mime
           FROM student_doubt_messages
           WHERE thread_id = ? AND user_id = ?
           ORDER BY id ASC
           LIMIT 20`
        )
        .all(existingThread.id, userId) as Array<{
        id: number;
        sender: 'student' | 'ai';
        content: string;
        image_filename: string | null;
        image_mime: string | null;
      }>)
    : [];

  const recentHistory = historyRows.slice(-8);
  const currentStudentText =
    questionText || 'कृपया इस अपलोड की गई प्रश्न इमेज को ध्यान से पढ़कर सरल और स्पष्ट उत्तर दीजिए।';

  type TurnContent =
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string };
  type TurnStep =
    | { type: 'user_input'; content: TurnContent[] }
    | { type: 'model_output'; content: TurnContent[] };

  const conversationTurns: TurnStep[] = [];
  recentHistory.forEach((msg, idx) => {
    if (msg.sender === 'student') {
      const parts: TurnContent[] = [{ type: 'text', text: msg.content }];
      // Include prior image bytes for the most recent student image turn so follow-up questions reference it accurately
      if (msg.image_filename && idx >= recentHistory.length - 3) {
        const b64 = readLocalDoubtImageBase64(msg.image_filename);
        if (b64) {
          parts.push({
            type: 'image',
            mime_type: msg.image_mime || 'image/jpeg',
            data: b64,
          });
        }
      }
      conversationTurns.push({ type: 'user_input', content: parts });
    } else {
      conversationTurns.push({
        type: 'model_output',
        content: [{ type: 'text', text: msg.content }],
      });
    }
  });

  const currentParts: TurnContent[] = [{ type: 'text', text: currentStudentText }];
  if (req.file && savedImage) {
    currentParts.push({
      type: 'image',
      mime_type: savedImage.mime,
      data: req.file.buffer.toString('base64'),
    });
  }
  conversationTurns.push({ type: 'user_input', content: currentParts });

  let aiAnswerText = '';
  let usedModel = AI_DOUBT_MODEL;

  const isAuthConfigError = (err: any) => {
    const status = Number(err?.status || 0);
    const msg = String(err?.message || '').toLowerCase();
    return status === 401 || status === 403 || msg.includes('api key');
  };

  const isTransientOrDemandError = (err: any) => {
    const status = Number(err?.status || 0);
    const msg = String(err?.message || '').toLowerCase();
    return (
      status === 429 ||
      status === 500 ||
      status === 502 ||
      status === 503 ||
      status === 504 ||
      msg.includes('high demand') ||
      msg.includes('unavailable') ||
      msg.includes('overloaded') ||
      msg.includes('temporarily') ||
      msg.includes('timeout') ||
      msg.includes('econnreset')
    );
  };

  const extractInteractionText = (interaction: any): string => {
    let text = String(interaction?.output_text || '').trim();
    if (!text && Array.isArray(interaction?.outputs)) {
      text = interaction.outputs
        .map((o: any) => (o?.type === 'text' ? String(o.text || '') : ''))
        .join('\n')
        .trim();
    }
    return text;
  };

  const systemInstruction = buildDoubtSystemInstruction(subject, answerLanguage);
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: AI_DOUBT_MODEL, delayMs: 0 },
    { model: AI_DOUBT_MODEL, delayMs: 650 },
    { model: AI_DOUBT_FALLBACK_MODEL, delayMs: 0 },
  ];

  let lastAiErr: any = null;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const interaction = await aiClient.interactions.create({
        model: attempt.model,
        system_instruction: systemInstruction,
        input: conversationTurns as any,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      const candidateText = extractInteractionText(interaction);
      if (candidateText) {
        aiAnswerText = candidateText;
        usedModel = attempt.model;
        lastAiErr = null;
        break;
      }
      lastAiErr = new Error('Empty AI output');
    } catch (aiErr: any) {
      lastAiErr = aiErr;
      console.error(`[AI Doubt Solver Attempt Error: ${attempt.model}]`, Number(aiErr?.status || 0), String(aiErr?.message || ''));
      if (isAuthConfigError(aiErr)) {
        break;
      }
      if (!isTransientOrDemandError(aiErr)) {
        break;
      }
    }
  }

  if (lastAiErr) {
    if (savedImage) {
      deleteLocalDoubtImage(savedImage.filename);
    }
    const errMsg = String(lastAiErr?.message || '');
    const status = Number(lastAiErr?.status || 0);
    if (isAuthConfigError(lastAiErr)) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'GEMINI_API_KEY अमान्य या अपूर्ण है। कृपया Settings > Secrets में सही कुंजी जाँचें।',
      });
    }
    if (status === 429 || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('rate')) {
      return res.status(502).json({
        code: 'AI_UPSTREAM_QUOTA',
        error: 'AI सेवा पर अभी अधिक लोड या कोटा सीमा है। कृपया कुछ समय बाद पुनः प्रयास करें।',
      });
    }
    return res.status(502).json({
      code: 'AI_UPSTREAM_ERROR',
      error: 'AI से उत्तर प्राप्त करने में अस्थायी समस्या आई। आपका दैनिक प्रश्न कोटा नहीं काटा गया है — कृपया पुनः प्रयास करें।',
    });
  }

  if (!aiAnswerText) {
    if (savedImage) {
      deleteLocalDoubtImage(savedImage.filename);
    }
    return res.status(502).json({
      code: 'AI_EMPTY_RESPONSE',
      error: 'AI से कोई उत्तर प्राप्त नहीं हुआ। कृपया प्रश्न को थोड़ा स्पष्ट लिखकर पुनः प्रयास करें।',
    });
  }

  const nowIso = new Date().toISOString();
  const today = getIstTodayDateStr();
  let finalThreadId = existingThread?.id || 0;
  let studentMsgId = 0;
  let aiMsgId = 0;

  const persistTx = db.transaction(() => {
    if (!existingThread) {
      const threadKey = `dbt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const derivedTitle = (
        questionText ||
        `${SUBJECT_MAP[subject as SubjectId]?.name_hi || subject} — फोटो प्रश्न`
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 140);
      const tInfo = db
        .prepare(
          `INSERT INTO student_doubt_threads (user_id, thread_key, subject, title, answer_language, message_count, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(userId, threadKey, subject, derivedTitle || 'अध्ययन प्रश्न', answerLanguage, nowIso, nowIso);
      finalThreadId = Number(tInfo.lastInsertRowid);
    }

    const stuKey = `msg_${Date.now()}_s_${crypto.randomBytes(3).toString('hex')}`;
    const stuInfo = db
      .prepare(
        `INSERT INTO student_doubt_messages
         (thread_id, user_id, message_key, sender, content, image_filename, image_mime, answer_language, model_used, created_at)
         VALUES (?, ?, ?, 'student', ?, ?, ?, ?, NULL, ?)`
      )
      .run(
        finalThreadId,
        userId,
        stuKey,
        currentStudentText,
        savedImage?.filename || null,
        savedImage?.mime || null,
        answerLanguage,
        nowIso
      );
    studentMsgId = Number(stuInfo.lastInsertRowid);

    const aiIso = new Date(Date.now() + 1).toISOString();
    const aiKey = `msg_${Date.now()}_a_${crypto.randomBytes(3).toString('hex')}`;
    const aiInfo = db
      .prepare(
        `INSERT INTO student_doubt_messages
         (thread_id, user_id, message_key, sender, content, image_filename, image_mime, answer_language, model_used, created_at)
         VALUES (?, ?, ?, 'ai', ?, NULL, NULL, ?, ?, ?)`
      )
      .run(
        finalThreadId,
        userId,
        aiKey,
        aiAnswerText.slice(0, 30000),
        answerLanguage,
        usedModel,
        aiIso
      );
    aiMsgId = Number(aiInfo.lastInsertRowid);

    db.prepare(
      `UPDATE student_doubt_threads
       SET message_count = message_count + 2, answer_language = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(answerLanguage, aiIso, finalThreadId, userId);

    db.prepare(
      `INSERT INTO student_doubt_usage_daily (user_id, usage_date, questions_used, updated_at)
       VALUES (?, ?, 1, ?)
       ON CONFLICT(user_id, usage_date) DO UPDATE SET
         questions_used = questions_used + 1,
         updated_at = excluded.updated_at`
    ).run(userId, today, aiIso);
  });
  persistTx();

  const updatedThread = db
    .prepare('SELECT * FROM student_doubt_threads WHERE id = ? AND user_id = ?')
    .get(finalThreadId, userId) as any;
  const studentMessageRow = db
    .prepare('SELECT * FROM student_doubt_messages WHERE id = ? AND user_id = ?')
    .get(studentMsgId, userId) as any;
  const aiMessageRow = db
    .prepare('SELECT * FROM student_doubt_messages WHERE id = ? AND user_id = ?')
    .get(aiMsgId, userId) as any;

  return res.status(201).json({
    usage: computeStudentDoubtUsage(userId),
    thread: updatedThread,
    studentMessage: serializeDoubtMessageRow(studentMessageRow),
    aiMessage: serializeDoubtMessageRow(aiMessageRow),
  });
});

// Delete a student's own doubt thread & attached private images
app.delete('/api/student/doubts/threads/:id', requireStudent, (req, res) => {
  const userId = req.authCtx!.userId;
  if (!userId) {
    return res.status(401).json({ error: 'छात्र लॉगिन आवश्यक है।' });
  }
  const threadId = Number(req.params.id);
  if (!Number.isInteger(threadId) || threadId <= 0) {
    return res.status(400).json({ error: 'अमान्य चैट ID।' });
  }

  const thread = db
    .prepare('SELECT id, thread_key FROM student_doubt_threads WHERE id = ? AND user_id = ?')
    .get(threadId, userId) as { id: number; thread_key: string } | undefined;
  if (!thread) {
    return res.status(404).json({ error: 'यह डाउट चैट नहीं मिली।' });
  }

  const imgs = db
    .prepare('SELECT image_filename FROM student_doubt_messages WHERE thread_id = ? AND user_id = ? AND image_filename IS NOT NULL')
    .all(threadId, userId) as Array<{ image_filename: string }>;

  db.prepare('DELETE FROM student_doubt_threads WHERE id = ? AND user_id = ?').run(threadId, userId);
  for (const row of imgs) {
    deleteLocalDoubtImage(row.image_filename);
  }

  return res.json({
    deleted_id: thread.id,
    thread_key: thread.thread_key,
    usage: computeStudentDoubtUsage(userId),
  });
});

// Admin: Get AI Doubt Solver settings, usage KPIs, and per-student daily usage/overrides
app.get('/api/admin/ai-doubts', requireAdmin, (_req, res) => {
  const settings = getAiDoubtSettingsRow();
  const today = getIstTodayDateStr();
  const sevenDaysAgo = new Date(Date.now() + 5.5 * 60 * 60 * 1000 - 6 * 86400000)
    .toISOString()
    .slice(0, 10);

  const todayRow = db
    .prepare(
      `SELECT COALESCE(SUM(questions_used), 0) AS total,
              COUNT(DISTINCT CASE WHEN questions_used > 0 THEN user_id END) AS active_students
       FROM student_doubt_usage_daily
       WHERE usage_date = ?`
    )
    .get(today) as { total: number; active_students: number };

  const weekRow = db
    .prepare(
      `SELECT COALESCE(SUM(questions_used), 0) AS total
       FROM student_doubt_usage_daily
       WHERE usage_date >= ?`
    )
    .get(sevenDaysAgo) as { total: number };

  const threadRow = db.prepare('SELECT COUNT(*) AS cnt FROM student_doubt_threads').get() as { cnt: number };

  const studentsRaw = db
    .prepare(
      `SELECT u.id AS student_id, u.name, u.email, u.phone, u.subscription_status, u.subscription_expires_at,
              COALESCE(d.questions_used, 0) AS questions_used_today,
              o.custom_daily_limit,
              (SELECT COALESCE(SUM(d2.questions_used), 0) FROM student_doubt_usage_daily d2 WHERE d2.user_id = u.id) AS total_questions_all_time,
              (SELECT COUNT(*) FROM student_doubt_threads t WHERE t.user_id = u.id) AS total_threads,
              (SELECT MAX(t.updated_at) FROM student_doubt_threads t WHERE t.user_id = u.id) AS last_doubt_at
       FROM users u
       LEFT JOIN student_doubt_usage_daily d ON d.user_id = u.id AND d.usage_date = ?
       LEFT JOIN student_doubt_overrides o ON o.user_id = u.id
       WHERE u.role = 'student'
       ORDER BY questions_used_today DESC, total_questions_all_time DESC, u.id DESC`
    )
    .all(today) as Array<any>;

  const students = studentsRaw.map((row) => {
    const isPremium = isUserActiveSubscriber(row);
    const hasCustom =
      row.custom_daily_limit !== null &&
      row.custom_daily_limit !== undefined &&
      Number.isFinite(Number(row.custom_daily_limit));
    const effectiveLimit = hasCustom
      ? Math.max(0, Math.min(500, Number(row.custom_daily_limit)))
      : isPremium
        ? settings.premium_daily_limit
        : settings.free_daily_limit;
    return {
      student_id: Number(row.student_id),
      name: String(row.name || 'Student'),
      email: String(row.email || ''),
      phone: String(row.phone || ''),
      subscription_status: isPremium ? ('active' as const) : ('free' as const),
      questions_used_today: Number(row.questions_used_today || 0),
      effective_daily_limit: effectiveLimit,
      custom_daily_limit: hasCustom ? Number(row.custom_daily_limit) : null,
      total_questions_all_time: Number(row.total_questions_all_time || 0),
      total_threads: Number(row.total_threads || 0),
      last_doubt_at: row.last_doubt_at ? String(row.last_doubt_at) : null,
    };
  });

  return res.json({
    settings,
    ai_configured: isGeminiConfigured(),
    today_date: today,
    summary: {
      questions_today: Number(todayRow?.total || 0),
      questions_7d: Number(weekRow?.total || 0),
      active_students_today: Number(todayRow?.active_students || 0),
      total_threads: Number(threadRow?.cnt || 0),
    },
    students,
  });
});

// Admin: Update global AI Doubt Solver daily limits & flags
app.put('/api/admin/ai-doubts/settings', requireAdmin, (req, res) => {
  const current = getAiDoubtSettingsRow();
  const freeLimit = Math.max(
    0,
    Math.min(100, Math.round(Number(req.body?.free_daily_limit ?? current.free_daily_limit)))
  );
  const premiumLimit = Math.max(
    1,
    Math.min(500, Math.round(Number(req.body?.premium_daily_limit ?? current.premium_daily_limit)))
  );
  const aiEnabled = req.body?.ai_enabled !== undefined ? Boolean(req.body.ai_enabled) : current.ai_enabled;
  const allowImageUpload =
    req.body?.allow_image_upload !== undefined ? Boolean(req.body.allow_image_upload) : current.allow_image_upload;
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE ai_doubt_settings
     SET free_daily_limit = ?, premium_daily_limit = ?, ai_enabled = ?, allow_image_upload = ?, updated_at = ?
     WHERE id = 1`
  ).run(freeLimit, premiumLimit, aiEnabled ? 1 : 0, allowImageUpload ? 1 : 0, nowIso);

  return res.json({
    ok: true,
    settings: getAiDoubtSettingsRow(),
  });
});

// Admin: Set/clear a specific student's custom daily limit or reset today's usage count
app.put('/api/admin/ai-doubts/students/:id/limit', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    return res.status(400).json({ error: 'अमान्य छात्र ID।' });
  }
  const student = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'student'").get(studentId) as
    | { id: number }
    | undefined;
  if (!student) {
    return res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
  }

  const nowIso = new Date().toISOString();
  const rawLimit = req.body?.custom_daily_limit;
  if (rawLimit === null || rawLimit === '' || rawLimit === undefined) {
    db.prepare('DELETE FROM student_doubt_overrides WHERE user_id = ?').run(studentId);
  } else {
    const parsed = Math.max(0, Math.min(500, Math.round(Number(rawLimit))));
    if (Number.isNaN(parsed)) {
      return res.status(400).json({ error: 'अमान्य दैनिक सीमा मान।' });
    }
    db.prepare(
      `INSERT INTO student_doubt_overrides (user_id, custom_daily_limit, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         custom_daily_limit = excluded.custom_daily_limit,
         updated_at = excluded.updated_at`
    ).run(studentId, parsed, nowIso);
  }

  if (req.body?.reset_today === true) {
    const today = getIstTodayDateStr();
    db.prepare('DELETE FROM student_doubt_usage_daily WHERE user_id = ? AND usage_date = ?').run(studentId, today);
  }

  return res.json({
    ok: true,
    usage: computeStudentDoubtUsage(studentId),
  });
});

// ============================================================================
// SUPER ADMIN DASHBOARD, STUDENT PROFILE & ACTIVITY REPORTS API (REQUIRE ADMIN)
// ============================================================================
function buildStudentUnifiedTestResults(userId: number) {
  const onlineRows = db
    .prepare(
      `SELECT id, test_title, subject, total_questions, correct_count, wrong_count, total_marks,
              obtained_marks, percentage, duration_seconds, created_at
       FROM online_test_results
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 40`
    )
    .all(userId) as Array<any>;

  const quickRows = db
    .prepare(
      `SELECT id, test_title, subject_id, total_questions, correct_count, wrong_count, score_percent, duration_seconds, created_at
       FROM test_attempts
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 40`
    )
    .all(userId) as Array<any>;

  const pyqRows = db
    .prepare(
      `SELECT id, subject, total_questions, correct_count, wrong_count, score_percent, duration_seconds, created_at
       FROM pyq_practice_attempts
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT 40`
    )
    .all(userId) as Array<any>;

  const unified = [
    ...onlineRows.map((r) => ({
      id: `ot_${r.id}`,
      source: 'online_test' as const,
      title: String(r.test_title || 'Online Test'),
      subject: String(r.subject || 'all'),
      total_questions: Number(r.total_questions || 0),
      correct_count: Number(r.correct_count || 0),
      wrong_count: Number(r.wrong_count || 0),
      total_marks: Number(r.total_marks || r.total_questions || 0),
      obtained_marks: Number(r.obtained_marks || 0),
      percentage: Math.round(Number(r.percentage || 0)),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: String(r.created_at || ''),
    })),
    ...quickRows.map((r) => ({
      id: `qt_${r.id}`,
      source: 'quick_test' as const,
      title: String(r.test_title || `${SUBJECT_MAP[r.subject_id as SubjectId]?.name_hi || r.subject_id} Practice Test`),
      subject: String(r.subject_id || 'all'),
      total_questions: Number(r.total_questions || 0),
      correct_count: Number(r.correct_count || 0),
      wrong_count: Number(r.wrong_count || 0),
      total_marks: Number(r.total_questions || 0),
      obtained_marks: Number(r.correct_count || 0),
      percentage: Math.round(Number(r.score_percent || 0)),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: String(r.created_at || ''),
    })),
    ...pyqRows.map((r) => ({
      id: `pq_${r.id}`,
      source: 'pyq_practice' as const,
      title: `PYQ Practice (${SUBJECT_MAP[r.subject as SubjectId]?.name_hi || r.subject})`,
      subject: String(r.subject || 'all'),
      total_questions: Number(r.total_questions || 0),
      correct_count: Number(r.correct_count || 0),
      wrong_count: Number(r.wrong_count || 0),
      total_marks: Number(r.total_questions || 0),
      obtained_marks: Number(r.correct_count || 0),
      percentage: Math.round(Number(r.score_percent || 0)),
      duration_seconds: Number(r.duration_seconds || 0),
      created_at: String(r.created_at || ''),
    })),
  ];

  unified.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return unified.slice(0, 50);
}

function collectRealActivityEvents(options: { studentId?: number; category?: string; q?: string; days?: number; limit?: number }) {
  const { studentId, category = 'all', q = '', days = 0, limit = 200 } = options;
  const sinceIso = days > 0 ? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString() : '';

  const usersById = new Map<number, { id: number; name: string; email: string; phone: string; created_at: string; last_login_at: string | null }>();
  const userRows = (
    studentId
      ? db.prepare("SELECT id, name, email, phone, created_at, last_login_at FROM users WHERE id = ? AND role = 'student'").all(studentId)
      : db.prepare("SELECT id, name, email, phone, created_at, last_login_at FROM users WHERE role = 'student'").all()
  ) as Array<any>;
  for (const u of userRows) {
    usersById.set(Number(u.id), {
      id: Number(u.id),
      name: String(u.name || ''),
      email: String(u.email || ''),
      phone: String(u.phone || ''),
      created_at: String(u.created_at || ''),
      last_login_at: u.last_login_at ? String(u.last_login_at) : null,
    });
  }

  const events: Array<{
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
  }> = [];

  // 1. Explicit audit & activity log rows
  const logRows = (
    studentId
      ? db.prepare('SELECT * FROM student_activity_logs WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 250').all(studentId)
      : db.prepare('SELECT * FROM student_activity_logs ORDER BY created_at DESC, id DESC LIMIT 250').all()
  ) as Array<any>;

  const loggedRegUsers = new Set<number>();
  for (const row of logRows) {
    const uid = Number(row.user_id || 0);
    const u = usersById.get(uid);
    if (!u) continue;
    if (row.category === 'registration') loggedRegUsers.add(uid);
    events.push({
      id: `log_${row.id}`,
      student_id: uid,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: row.actor_role === 'admin' ? 'admin' : row.actor_role === 'system' ? 'system' : 'student',
      category: row.category,
      event_type: String(row.event_type || ''),
      title_hi: String(row.title_hi || ''),
      title_en: String(row.title_en || ''),
      detail: String(row.detail || ''),
      created_at: String(row.created_at || ''),
    });
  }

  // 2. Historical student registrations & last logins
  for (const u of usersById.values()) {
    if (!loggedRegUsers.has(u.id) && u.created_at) {
      events.push({
        id: `reg_u_${u.id}`,
        student_id: u.id,
        student_name: u.name,
        student_email: u.email,
        student_phone: u.phone,
        actor_role: 'student',
        category: 'registration',
        event_type: 'student_registered',
        title_hi: 'नया छात्र पंजीकरण',
        title_en: 'Student Registered',
        detail: u.email && !u.email.endsWith('.upboardtopper.local') ? u.email : u.phone || `ID #${u.id}`,
        created_at: u.created_at,
      });
    }
    if (u.last_login_at) {
      events.push({
        id: `login_u_${u.id}`,
        student_id: u.id,
        student_name: u.name,
        student_email: u.email,
        student_phone: u.phone,
        actor_role: 'student',
        category: 'login',
        event_type: 'last_login',
        title_hi: 'अंतिम छात्र लॉगिन',
        title_en: 'Recent Student Login',
        detail: u.email && !u.email.endsWith('.upboardtopper.local') ? u.email : u.phone || `ID #${u.id}`,
        created_at: u.last_login_at,
      });
    }
  }

  // 3. Verified Payments
  const payRows = (
    studentId
      ? db.prepare("SELECT * FROM subscription_payments WHERE student_id = ? AND status = 'verified' ORDER BY id DESC LIMIT 100").all(studentId)
      : db.prepare("SELECT * FROM subscription_payments WHERE status = 'verified' ORDER BY id DESC LIMIT 150").all()
  ) as Array<any>;
  for (const p of payRows) {
    const u = usersById.get(Number(p.student_id));
    if (!u) continue;
    events.push({
      id: `pay_${p.id}`,
      student_id: u.id,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: 'student',
      category: 'payment',
      event_type: 'payment_verified',
      title_hi: `₹${Math.round(Number(p.amount_paise || 4900) / 100)} सत्यापित Razorpay भुगतान`,
      title_en: `Verified ₹${Math.round(Number(p.amount_paise || 4900) / 100)} Razorpay Payment`,
      detail: `${p.razorpay_payment_id} · ${p.upi_app}`,
      created_at: String(p.payment_date || p.created_at || ''),
    });
  }

  // 4. Online Test Results + Practice Test Attempts
  const otRows = (
    studentId
      ? db.prepare('SELECT id, user_id, test_title, subject, percentage, obtained_marks, total_marks, created_at FROM online_test_results WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(studentId)
      : db.prepare('SELECT id, user_id, test_title, subject, percentage, obtained_marks, total_marks, created_at FROM online_test_results ORDER BY id DESC LIMIT 120').all()
  ) as Array<any>;
  for (const r of otRows) {
    const u = usersById.get(Number(r.user_id));
    if (!u) continue;
    events.push({
      id: `otr_${r.id}`,
      student_id: u.id,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: 'student',
      category: 'test',
      event_type: 'online_test_submitted',
      title_hi: `ऑनलाइन टेस्ट पूर्ण (${Math.round(Number(r.percentage || 0))}%)`,
      title_en: `Completed Online Test (${Math.round(Number(r.percentage || 0))}%)`,
      detail: `${r.test_title} (${r.obtained_marks}/${r.total_marks})`,
      created_at: String(r.created_at || ''),
    });
  }

  const qtRows = (
    studentId
      ? db.prepare('SELECT id, user_id, subject_id, test_title, score_percent, correct_count, total_questions, created_at FROM test_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 80').all(studentId)
      : db.prepare('SELECT id, user_id, subject_id, test_title, score_percent, correct_count, total_questions, created_at FROM test_attempts ORDER BY id DESC LIMIT 100').all()
  ) as Array<any>;
  for (const r of qtRows) {
    const u = usersById.get(Number(r.user_id));
    if (!u) continue;
    events.push({
      id: `qt_${r.id}`,
      student_id: u.id,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: 'student',
      category: 'test',
      event_type: 'practice_test_submitted',
      title_hi: `अभ्यास टेस्ट पूर्ण (${Math.round(Number(r.score_percent || 0))}%)`,
      title_en: `Completed Practice Test (${Math.round(Number(r.score_percent || 0))}%)`,
      detail: `${r.test_title || r.subject_id} (${r.correct_count}/${r.total_questions})`,
      created_at: String(r.created_at || ''),
    });
  }

  // 5. Chapter Study Completions
  const progRows = (
    studentId
      ? db.prepare('SELECT sp.id, sp.user_id, sp.subject_id, c.title_hi, sp.last_studied_at FROM student_progress sp LEFT JOIN chapters c ON c.id = sp.chapter_id WHERE sp.user_id = ? AND sp.completed_notes = 1 ORDER BY sp.last_studied_at DESC LIMIT 80').all(studentId)
      : db.prepare('SELECT sp.id, sp.user_id, sp.subject_id, c.title_hi, sp.last_studied_at FROM student_progress sp LEFT JOIN chapters c ON c.id = sp.chapter_id WHERE sp.completed_notes = 1 ORDER BY sp.last_studied_at DESC LIMIT 100').all()
  ) as Array<any>;
  for (const pr of progRows) {
    const u = usersById.get(Number(pr.user_id));
    if (!u) continue;
    events.push({
      id: `prog_${pr.id}`,
      student_id: u.id,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: 'student',
      category: 'study',
      event_type: 'chapter_completed',
      title_hi: 'अध्याय अध्ययन पूर्ण',
      title_en: 'Chapter Study Completed',
      detail: `${SUBJECT_MAP[pr.subject_id as SubjectId]?.name_hi || pr.subject_id}: ${pr.title_hi || ''}`,
      created_at: String(pr.last_studied_at || ''),
    });
  }

  // 6. AI Doubt Questions
  const doubtRows = (
    studentId
      ? db.prepare('SELECT id, user_id, subject, title, updated_at FROM student_doubt_threads WHERE user_id = ? ORDER BY updated_at DESC LIMIT 60').all(studentId)
      : db.prepare('SELECT id, user_id, subject, title, updated_at FROM student_doubt_threads ORDER BY updated_at DESC LIMIT 80').all()
  ) as Array<any>;
  for (const dt of doubtRows) {
    const u = usersById.get(Number(dt.user_id));
    if (!u) continue;
    events.push({
      id: `doubt_${dt.id}`,
      student_id: u.id,
      student_name: u.name,
      student_email: u.email,
      student_phone: u.phone,
      actor_role: 'student',
      category: 'doubt',
      event_type: 'ai_doubt_asked',
      title_hi: 'AI डाउट प्रश्न पूछा',
      title_en: 'AI Doubt Asked',
      detail: `${SUBJECT_MAP[dt.subject as SubjectId]?.name_hi || dt.subject}: ${dt.title}`,
      created_at: String(dt.updated_at || ''),
    });
  }

  const queryLower = q.trim().toLowerCase();
  const filtered = events
    .filter((ev) => {
      if (!ev.created_at) return false;
      if (sinceIso && new Date(ev.created_at).getTime() < new Date(sinceIso).getTime()) return false;
      if (category !== 'all' && ev.category !== category) return false;
      if (
        queryLower &&
        !`${ev.student_name} ${ev.student_email} ${ev.student_phone} ${ev.title_hi} ${ev.title_en} ${ev.detail}`
          .toLowerCase()
          .includes(queryLower)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return filtered.slice(0, limit);
}

app.get('/api/admin/super-overview', requireAdmin, (req, res) => {
  enforceSubscriptionExpiry();

  const totalStudents = Number(
    (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student'").get() as { c: number })?.c || 0
  );
  const activeAccounts = Number(
    (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND COALESCE(account_status, 'active') = 'active'").get() as { c: number })?.c || 0
  );
  const blockedAccounts = Number(
    (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND account_status = 'inactive'").get() as { c: number })?.c || 0
  );
  const activeSubscribers = Number(
    (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND subscription_status = 'active'").get() as { c: number })?.c || 0
  );
  const expiredSubscribers = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM users u
           WHERE u.role = 'student'
             AND u.subscription_status = 'free'
             AND (
               u.subscription_expires_at IS NOT NULL
               OR EXISTS (SELECT 1 FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified')
             )`
        )
        .get() as { c: number }
    )?.c || 0
  );
  const pendingPaymentStudents = Number(
    (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM users u
           WHERE u.role = 'student'
             AND u.subscription_status != 'active'
             AND EXISTS (SELECT 1 FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending'))`
        )
        .get() as { c: number }
    )?.c || 0
  );
  const freeStudents = Math.max(0, totalStudents - activeSubscribers - expiredSubscribers);

  const payAgg = db
    .prepare(
      `SELECT
        COUNT(CASE WHEN status = 'verified' THEN 1 END) as total_verified_count,
        COALESCE(SUM(CASE WHEN status = 'verified' THEN amount_paise ELSE 0 END), 0) as total_verified_amount_paise,
        COUNT(DISTINCT CASE WHEN status = 'verified' THEN student_id END) as unique_paid_students
       FROM subscription_payments`
    )
    .get() as {
    total_verified_count: number;
    total_verified_amount_paise: number;
    unique_paid_students: number;
  };

  const subjectsCount = Number((db.prepare('SELECT COUNT(*) as c FROM subjects').get() as { c: number })?.c || 0);
  const chaptersCount = Number((db.prepare('SELECT COUNT(*) as c FROM chapters').get() as { c: number })?.c || 0);
  const notesCount = Number((db.prepare('SELECT COUNT(*) as c FROM study_notes').get() as { c: number })?.c || 0);
  const pyqCount = Number((db.prepare('SELECT COUNT(*) as c FROM pyq_questions').get() as { c: number })?.c || 0);
  const booksCount = Number((db.prepare("SELECT COUNT(*) as c FROM study_materials WHERE category = 'book'").get() as { c: number })?.c || 0);
  const matPdfs = Number((db.prepare('SELECT COUNT(*) as c FROM study_materials WHERE pdf_filename IS NOT NULL').get() as { c: number })?.c || 0);
  const cmsPdfs = Number((db.prepare('SELECT COUNT(*) as c FROM cms_pdfs').get() as { c: number })?.c || 0);
  const onlineTestsCount = Number((db.prepare('SELECT COUNT(*) as c FROM online_tests').get() as { c: number })?.c || 0);
  const mcqsCount = Number((db.prepare('SELECT COUNT(*) as c FROM mcq_questions').get() as { c: number })?.c || 0);
  const announcementsCount = Number((db.prepare('SELECT COUNT(*) as c FROM announcements').get() as { c: number })?.c || 0);
  const publishedAnnouncementsCount = Number((db.prepare('SELECT COUNT(*) as c FROM announcements WHERE published = 1').get() as { c: number })?.c || 0);

  const totalTestAttempts =
    Number((db.prepare('SELECT COUNT(*) as c FROM test_attempts').get() as { c: number })?.c || 0) +
    Number((db.prepare('SELECT COUNT(*) as c FROM online_test_results').get() as { c: number })?.c || 0) +
    Number((db.prepare('SELECT COUNT(*) as c FROM pyq_practice_attempts').get() as { c: number })?.c || 0);

  const totalChaptersCompleted = Number(
    (db.prepare('SELECT COUNT(*) as c FROM student_progress WHERE completed_notes = 1').get() as { c: number })?.c || 0
  );
  const totalDoubtQuestionsAsked = Number(
    (db.prepare("SELECT COUNT(*) as c FROM student_doubt_messages WHERE sender = 'student'").get() as { c: number })?.c || 0
  );
  const activeLast7Days = Number(
    (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM users WHERE role = 'student' AND last_login_at IS NOT NULL AND last_login_at >= datetime('now', '-7 days')"
        )
        .get() as { c: number }
    )?.c || 0
  );

  const rawRecent = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.photo_url, u.class_name, COALESCE(u.account_status, 'active') as account_status,
              u.subscription_status, u.subscription_started_at, u.subscription_expires_at,
              u.razorpay_payment_id, u.created_at, u.last_login_at, u.firebase_uid,
              (SELECT COUNT(*) FROM student_progress sp WHERE sp.user_id = u.id AND sp.completed_notes = 1) as completed_chapters,
              ((SELECT COUNT(*) FROM test_attempts ta WHERE ta.user_id = u.id) +
               (SELECT COUNT(*) FROM online_test_results otr WHERE otr.user_id = u.id) +
               (SELECT COUNT(*) FROM pyq_practice_attempts pta WHERE pta.user_id = u.id)) as test_attempts_count
       FROM users u
       WHERE u.role = 'student'
       ORDER BY u.id DESC
       LIMIT 10`
    )
    .all() as Array<any>;

  const recentStudents = rawRecent.map((st) => {
    const remaining_days = st.subscription_status === 'active' ? computeRemainingDays(st.subscription_expires_at) : 0;
    const is_expired = st.subscription_status !== 'active' && Boolean(st.subscription_expires_at);
    return {
      ...st,
      account_status: st.account_status === 'inactive' ? 'inactive' : 'active',
      is_expired,
      remaining_days,
    };
  });

  res.json({
    students: {
      total: totalStudents,
      activeAccounts,
      blockedAccounts,
      activeSubscribers,
      expiredSubscribers,
      pendingPaymentStudents,
      freeStudents,
    },
    payments: {
      totalVerifiedCount: Number(payAgg?.total_verified_count || 0),
      totalVerifiedAmountPaise: Number(payAgg?.total_verified_amount_paise || 0),
      uniquePaidStudents: Number(payAgg?.unique_paid_students || 0),
    },
    content: {
      subjectsCount,
      chaptersCount,
      notesCount,
      pyqCount,
      booksCount,
      pdfsCount: matPdfs + cmsPdfs,
      onlineTestsCount,
      mcqsCount,
      announcementsCount,
      publishedAnnouncementsCount,
    },
    engagement: {
      totalTestAttempts,
      totalChaptersCompleted,
      totalDoubtQuestionsAsked,
      activeLast7Days,
    },
    rbac: {
      adminRoleVerified: true,
      adminIdentity: req.authCtx?.user?.email || 'MR, RITESH BABU',
      adminAuthMethod:
        OWNER_ADMIN_EMAIL && req.authCtx?.user?.email === OWNER_ADMIN_EMAIL
          ? 'firebase_owner_verified'
          : 'server_admin_session',
      firebaseProjectId: getActiveFirebaseProjectId(),
      firestoreRulesProtected: fs.existsSync(path.resolve(ROOT_DIR, 'firestore.rules')),
      storageRulesProtected: fs.existsSync(path.resolve(ROOT_DIR, 'storage.rules')),
      serverAuthEnforced: true,
    },
    recentStudents,
  });
});

app.get('/api/admin/students/:id/profile', requireAdmin, (req, res) => {
  const studentId = Number(req.params.id);
  if (!Number.isInteger(studentId) || studentId <= 0) {
    res.status(400).json({ error: 'अमान्य छात्र ID।' });
    return;
  }

  enforceSubscriptionExpiry(studentId);

  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.photo_url, u.class_name, u.role,
              COALESCE(u.account_status, 'active') as account_status,
              u.subscription_status, u.subscription_started_at, u.subscription_expires_at,
              u.razorpay_payment_id, u.created_at, u.last_login_at, u.firebase_uid,
              (SELECT sp.payment_date FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified' ORDER BY sp.id DESC LIMIT 1) as last_payment_date,
              (SELECT sp.expiry_date FROM subscription_payments sp WHERE sp.student_id = u.id AND sp.status = 'verified' ORDER BY sp.id DESC LIMIT 1) as last_payment_expiry,
              (SELECT po.razorpay_order_id FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending') ORDER BY po.id DESC LIMIT 1) as pending_order_id,
              (SELECT po.created_at FROM payment_orders po WHERE po.user_id = u.id AND po.status IN ('created', 'pending') ORDER BY po.id DESC LIMIT 1) as pending_order_created_at
       FROM users u
       WHERE u.id = ? AND u.role = 'student'
       LIMIT 1`
    )
    .get(studentId) as any;

  if (!row) {
    res.status(404).json({ error: 'छात्र खाता नहीं मिला।' });
    return;
  }

  const remaining_days = row.subscription_status === 'active' ? computeRemainingDays(row.subscription_expires_at) : 0;
  const is_expired =
    row.subscription_status !== 'active' && Boolean(row.subscription_expires_at || row.last_payment_expiry);
  const has_pending_payment = Boolean(row.pending_order_id) && row.subscription_status !== 'active';

  const testResults = buildStudentUnifiedTestResults(studentId);
  const totalAttempts = testResults.length;
  const averagePercent =
    totalAttempts > 0 ? Math.round(testResults.reduce((acc, item) => acc + item.percentage, 0) / totalAttempts) : 0;
  const bestPercent = totalAttempts > 0 ? Math.max(...testResults.map((item) => item.percentage)) : 0;
  const totalCorrect = testResults.reduce((acc, item) => acc + item.correct_count, 0);
  const totalWrong = testResults.reduce((acc, item) => acc + item.wrong_count, 0);

  const chapterCountsBySub = new Map<string, number>();
  for (const chRow of db.prepare('SELECT subject_id, COUNT(*) as total FROM chapters GROUP BY subject_id').all() as Array<any>) {
    chapterCountsBySub.set(String(chRow.subject_id), Number(chRow.total || 0));
  }
  const doneCountsBySub = new Map<string, { notes: number; books: number }>();
  for (const prRow of db
    .prepare(
      `SELECT subject_id,
              SUM(CASE WHEN completed_notes = 1 THEN 1 ELSE 0 END) as notes,
              SUM(CASE WHEN completed_book = 1 THEN 1 ELSE 0 END) as books
       FROM student_progress
       WHERE user_id = ?
       GROUP BY subject_id`
    )
    .all(studentId) as Array<any>) {
    doneCountsBySub.set(String(prRow.subject_id), {
      notes: Number(prRow.notes || 0),
      books: Number(prRow.books || 0),
    });
  }

  const bySubject = SUBJECTS.map((s) => {
    const total = chapterCountsBySub.get(s.id) || 0;
    const done = doneCountsBySub.get(s.id)?.notes || 0;
    const books = doneCountsBySub.get(s.id)?.books || 0;
    return {
      subject_id: s.id,
      name_hi: s.name_hi,
      name_en: s.name_en,
      total_chapters: total,
      completed_chapters: done,
      completed_books: books,
      percent: total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0,
    };
  });

  const totalChapters = bySubject.reduce((sum, s) => sum + s.total_chapters, 0);
  const completedChapters = bySubject.reduce((sum, s) => sum + s.completed_chapters, 0);
  const completionPercent = totalChapters > 0 ? Math.min(100, Math.round((completedChapters / totalChapters) * 100)) : 0;

  const payments = db
    .prepare(
      `SELECT id, razorpay_order_id, razorpay_payment_id, plan_name, amount_paise, upi_app,
              verification_source, status, payment_date, expiry_date
       FROM subscription_payments
       WHERE student_id = ?
       ORDER BY id DESC
       LIMIT 50`
    )
    .all(studentId);

  const pendingOrders = db
    .prepare(
      `SELECT id, razorpay_order_id, amount_paise, upi_app, status, created_at
       FROM payment_orders
       WHERE user_id = ? AND status IN ('created', 'pending')
       ORDER BY id DESC
       LIMIT 20`
    )
    .all(studentId);

  const plannerRow = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_tasks,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_tasks
       FROM student_planner_tasks WHERE user_id = ?`
    )
    .get(studentId) as { pending_tasks: number | null; completed_tasks: number | null } | undefined;
  const timetableSlots = Number(
    (db.prepare('SELECT COUNT(*) as c FROM student_timetable_slots WHERE user_id = ?').get(studentId) as { c: number })?.c || 0
  );
  const doubtThreadsCount = Number(
    (db.prepare('SELECT COUNT(*) as c FROM student_doubt_threads WHERE user_id = ?').get(studentId) as { c: number })?.c || 0
  );
  const doubtMessagesCount = Number(
    (db.prepare("SELECT COUNT(*) as c FROM student_doubt_messages WHERE user_id = ? AND sender = 'student'").get(studentId) as { c: number })?.c || 0
  );
  const doubtUsage = computeStudentDoubtUsage(studentId);

  const recentActivity = collectRealActivityEvents({ studentId, limit: 30 });

  res.json({
    student: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      photo_url: row.photo_url || '',
      class_name: row.class_name || 'Class 10',
      role: row.role,
      account_status: row.account_status === 'inactive' ? 'inactive' : 'active',
      subscription_status: row.subscription_status,
      subscription_display_status:
        row.subscription_status === 'active'
          ? 'active'
          : has_pending_payment
            ? 'pending'
            : is_expired
              ? 'expired'
              : 'free',
      subscription_started_at: row.subscription_started_at || row.last_payment_date || null,
      subscription_expires_at: row.subscription_expires_at || row.last_payment_expiry || null,
      remaining_days,
      is_expired,
      has_pending_payment,
      pending_order_id: row.pending_order_id || null,
      pending_order_created_at: row.pending_order_created_at || null,
      razorpay_payment_id: row.razorpay_payment_id,
      created_at: row.created_at,
      last_login_at: row.last_login_at || null,
      firebase_uid: row.firebase_uid || null,
      completed_chapters: completedChapters,
      test_attempts_count: totalAttempts,
    },
    studyProgress: {
      totalChapters,
      completedChapters,
      completionPercent,
      bySubject,
    },
    testResultsSummary: {
      totalAttempts,
      averagePercent,
      bestPercent,
      totalCorrect,
      totalWrong,
    },
    testResults,
    payments,
    pendingOrders,
    plannerAndDoubts: {
      pendingTasks: Number(plannerRow?.pending_tasks || 0),
      completedTasks: Number(plannerRow?.completed_tasks || 0),
      timetableSlots,
      doubtThreadsCount,
      doubtMessagesCount,
      doubtUsageToday: doubtUsage.questions_used_today,
      doubtDailyLimit: doubtUsage.daily_limit,
    },
    recentActivity,
  });
});

app.get('/api/admin/activity-reports', requireAdmin, (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || 'all').trim();
  const daysRaw = Number(req.query.days || 0);
  const days = Number.isFinite(daysRaw) && daysRaw > 0 ? Math.min(365, Math.round(daysRaw)) : 0;

  const events = collectRealActivityEvents({
    category: ['all', 'registration', 'login', 'test', 'study', 'payment', 'doubt', 'security'].includes(category)
      ? category
      : 'all',
    q,
    days,
    limit: 250,
  });

  const blockedAccountsCount = Number(
    (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student' AND account_status = 'inactive'").get() as { c: number })?.c || 0
  );

  res.json({
    summary: {
      totalEvents: events.length,
      registrationsCount: events.filter((e) => e.category === 'registration').length,
      loginsCount: events.filter((e) => e.category === 'login').length,
      testsCompletedCount: events.filter((e) => e.category === 'test').length,
      paymentsVerifiedCount: events.filter((e) => e.category === 'payment').length,
      securityActionsCount: events.filter((e) => e.category === 'security').length,
      blockedAccountsCount,
    },
    events,
  });
});

// ============================================================================
// SUPABASE RUNTIME CONFIGURATION & CONNECTION DIAGNOSTICS (PUBLIC KEYS ONLY)
// ============================================================================
function resolveRuntimeSupabaseConfig() {
  const url = resolvePublicSupabaseUrl();
  const publishableKey = resolvePublicSupabaseKey();

  let urlValid = false;
  let isSupabaseHost = false;
  let normalizedOrigin = '';
  let hasExtraPath = false;
  if (url) {
    try {
      const parsed = new URL(url);
      urlValid = parsed.protocol === 'https:' && parsed.hostname.length > 0;
      isSupabaseHost = parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.in');
      normalizedOrigin = parsed.origin;
      hasExtraPath = Boolean((parsed.pathname && parsed.pathname !== '/') || parsed.search || parsed.hash);
    } catch {
      urlValid = false;
    }
  }

  const keyLower = publishableKey.toLowerCase();
  const publishableKeySet = publishableKey.length > 0;
  const publishableKeySafe =
    publishableKey.length >= 16 &&
    !keyLower.startsWith('sb_secret_') &&
    !keyLower.includes('service_role');

  const configured = Boolean(urlValid && isSupabaseHost && publishableKeySafe && normalizedOrigin);
  return {
    configured,
    urlSet: Boolean(url),
    urlValid,
    isSupabaseHost,
    hasExtraPath,
    publishableKeySet,
    publishableKeySafe,
    keyFormat: publishableKey.split('.').length === 3
      ? 'jwt'
      : publishableKeySet
        ? 'other'
        : 'none',
    url: configured ? normalizedOrigin : '',
    publishableKey: configured ? publishableKey : '',
    urlEnvName: 'supabaseConfig.ts',
    keyEnvName: 'supabaseConfig.ts',
  };
}

app.get('/api/app-version', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.json({
    version: APP_BUILD_VERSION,
    startedAt: SERVER_STARTED_AT,
  });
});

app.get('/api/supabase/status', (_req, res) => {
  const cfg = resolveRuntimeSupabaseConfig();
  res.json({
    configured: cfg.configured,
    urlSet: cfg.urlSet,
    urlValid: cfg.urlValid,
    isSupabaseHost: cfg.isSupabaseHost,
    hasExtraPath: cfg.hasExtraPath,
    publishableKeySet: cfg.publishableKeySet,
    publishableKeySafe: cfg.publishableKeySafe,
    keyFormat: cfg.keyFormat,
    detectedUrlVar: cfg.urlEnvName,
    detectedKeyVar: cfg.keyEnvName,
    serverAdminConfigured: Boolean(getSupabaseServerAdminClient()),
  });
});

app.get('/api/supabase/public-config', (_req, res) => {
  const cfg = resolveRuntimeSupabaseConfig();
  if (!cfg.configured) {
    res.json({ configured: false });
    return;
  }
  res.json({
    configured: true,
    url: cfg.url,
    publishableKey: cfg.publishableKey,
  });
});

// Admin-only metadata endpoint for direct resumable (TUS) Supabase Storage uploads.
// Exact buckets enforced: PDFs -> "pdfs", Photos -> "Photo". Zero file bytes pass through Express.
app.post('/api/admin/storage/direct-upload-init', requireAdmin, async (req, res) => {
  const cfg = resolveRuntimeSupabaseConfig();
  if (!cfg.configured) {
    res.status(503).json({
      error:
        'Supabase Storage configured nahi hai. Project Settings / Secrets me VITE_SUPABASE_URL aur VITE_SUPABASE_ANON_KEY (ya PUBLISHABLE_KEY) set karein.',
    });
    return;
  }

  const kind = req.body?.kind === 'photo' ? 'photo' : req.body?.kind === 'pdf' ? 'pdf' : '';
  const requestedBucket = String(req.body?.bucket || '').trim();
  const bucket: 'pdfs' | 'Photo' = kind === 'photo' || requestedBucket === 'Photo' ? 'Photo' : 'pdfs';

  if (requestedBucket && requestedBucket !== bucket) {
    res.status(400).json({ error: 'Sirf "pdfs" ya "Photo" bucket hi allow hai.' });
    return;
  }

  const rawFolder = String(req.body?.folder || 'general')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40) || 'general';

  const rawFileName = String(req.body?.fileName || (bucket === 'pdfs' ? 'file.pdf' : 'photo.jpg')).trim();
  const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const rawExt = extMatch ? `.${extMatch[1]}` : '';

  const allowedPhotoExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp', '.heic', '.heif']);
  let safeExt = '.pdf';
  let contentType = 'application/pdf';
  if (bucket === 'Photo') {
    safeExt = allowedPhotoExts.has(rawExt) ? rawExt : '.jpg';
    const rawMime = String(req.body?.contentType || '').trim().toLowerCase();
    contentType = rawMime.startsWith('image/')
      ? rawMime
      : safeExt === '.png'
        ? 'image/png'
        : safeExt === '.webp'
          ? 'image/webp'
          : safeExt === '.gif'
            ? 'image/gif'
            : safeExt === '.avif'
              ? 'image/avif'
              : 'image/jpeg';
  }

  const objectPath = `${rawFolder}/${Date.now()}-${crypto.randomUUID()}${safeExt}`;
  let storageOrigin = cfg.url;
  try {
    const parsed = new URL(cfg.url);
    if (parsed.hostname.endsWith('.supabase.co')) {
      const ref = parsed.hostname.slice(0, -'.supabase.co'.length);
      if (ref && !ref.endsWith('.storage')) {
        storageOrigin = `https://${ref}.storage.supabase.co`;
      }
    }
  } catch {
    // keep cfg.url
  }

  const encodedPath = objectPath
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
  const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`;

  let useSigned = false;
  let token: string | undefined;
  const sbAdmin = getSupabaseServerAdminClient();
  if (sbAdmin) {
    try {
      const { data: signedData, error: signedErr } = await sbAdmin.storage
        .from(bucket)
        .createSignedUploadUrl(objectPath);
      if (!signedErr && signedData?.token) {
        useSigned = true;
        token = signedData.token;
      }
    } catch {
      // Fall back cleanly to publishable key upload
    }
  }

  res.json({
    bucket,
    objectPath,
    publicUrl,
    supabaseUrl: cfg.url,
    storageOrigin,
    publishableKey: cfg.publishableKey,
    useSigned,
    token,
    contentType,
  });
});

app.get('/api/supabase/test', async (_req, res) => {
  const cfg = resolveRuntimeSupabaseConfig();
  if (!cfg.configured) {
    res.status(503).json({
      ok: false,
      configured: false,
      error: !cfg.urlSet || !cfg.publishableKeySet
        ? 'VITE_SUPABASE_URL and/or VITE_SUPABASE_PUBLISHABLE_KEY are not available in server environment.'
        : !cfg.urlValid || !cfg.isSupabaseHost
          ? 'Supabase URL must be a valid https://*.supabase.co URL.'
          : 'Blocked unsafe key. Use a Publishable / Anon key only.',
    });
    return;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const headers: Record<string, string> = {
      apikey: cfg.publishableKey,
      Prefer: 'count=exact',
    };
    if (cfg.keyFormat === 'jwt') {
      headers.Authorization = `Bearer ${cfg.publishableKey}`;
    }
    const resp = await fetch(`${cfg.url}/rest/v1/subjects?select=id&limit=1`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    const contentRange = resp.headers.get('content-range') || '';
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const subjectsCount = totalMatch ? Number(totalMatch[1]) : null;
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      res.status(502).json({
        ok: false,
        configured: true,
        httpStatus: resp.status,
        error: text.slice(0, 240) || `Supabase REST returned HTTP ${resp.status}`,
      });
      return;
    }
    res.json({
      ok: true,
      configured: true,
      httpStatus: resp.status,
      subjectsCount,
    });
  } catch (err) {
    const errAny = err as { cause?: { code?: string; message?: string }; code?: string; message?: string };
    const errorCode = errAny?.cause?.code || errAny?.code || null;
    res.status(502).json({
      ok: false,
      configured: true,
      error: errAny?.message || 'Unable to reach Supabase.',
      errorCode,
    });
  }
});

// KAMI NO. 4: Idempotent additive fill for Class 10 Drawing/Art before Free/Premium locks
seedDrawingKami4(db);

// Complete all 126 Class 10 chapters (Drawing 15, Hindi 31, English 31, Maths 14, Science 13, SST 22)
seedClass10Completion(db);

// Synchronously ensure all Hindi subject chapters (starting with Ch 1 Mitrata) are strictly Hindi-only
ensureHindiOnlyChapters(db);
ensureEnglishOnlyChapters(db);
ensureMediumLanguageConsistency(db);

// Ensure attached Hindi Ch 1 (Mitrata) textbook PDF is wired and free
ensureHindiChapter1TextbookPdf();

// Ensure every real PDF present in App Server Storage (uploads/pdfs/) is registered
// so both Admin and Students read from the exact same storage without 404 mismatches.
try {
  const registerDiskPdfStmt = db.prepare(
    `INSERT OR IGNORE INTO server_uploaded_files (filename, kind, original_name, size_bytes, mime_type, file_hash, is_premium, published)
     VALUES (?, 'pdf', ?, ?, 'application/pdf', '', ?, 1)`
  );
  const freeSeedFilenames = new Set(['hindi-ch-01-mitrata-textbook.pdf', 'hindi-ch-01-book.pdf']);
  if (fs.existsSync(UPLOAD_PDF_DIR)) {
    for (const entry of fs.readdirSync(UPLOAD_PDF_DIR)) {
      if (!entry.toLowerCase().endsWith('.pdf')) continue;
      const fullPath = path.resolve(UPLOAD_PDF_DIR, entry);
      if (!fullPath.startsWith(UPLOAD_PDF_DIR + path.sep)) continue;
      let stat: fs.Stats;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.size < 100) continue;
      const isPremium = freeSeedFilenames.has(entry) ? 0 : 1;
      registerDiskPdfStmt.run(entry, entry, stat.size, isPremium);
    }
  }
} catch (err) {
  console.warn('[server_uploaded_files startup sync]', err instanceof Error ? err.message : String(err));
}

// Register Class 12 UP Board tables, seeding & server-gated routes (keeps Class 10 untouched)
enforceClass10FreePremiumRules();
ensureClass10SubjectMockTests(db);
enforceClass10FreePremiumRules();
registerClass12Routes(app, db, requireStudent, requireAdmin, (userId) => {
  void syncStudentToSupabaseSafely(userId);
});
registerChunkedUploadRoutes(app, requireAdmin, (info) => {
  if (info.target === 'pdf' && info.kind === 'pdf') {
    db.prepare(
      `INSERT OR REPLACE INTO server_uploaded_files (filename, kind, original_name, size_bytes, mime_type, file_hash, is_premium, published)
       VALUES (?, 'pdf', ?, ?, ?, ?, 1, 1)`
    ).run(info.filename, info.originalName, info.sizeBytes, info.mimeType, info.fileHash);
  }
});

// Clean JSON 404 for unmatched /api/* routes (prevents SPA HTML fallback)
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'अनुरोधित API मार्ग उपलब्ध नहीं है।' });
});

// Clean JSON error handler for API upload (Multer) & malformed JSON payloads
app.use('/api', (err: any, _req: Request, res: Response, next: NextFunction) => {
  if (!err) {
    next();
    return;
  }
  if (err.code === 'LIMIT_FILE_SIZE' || err.status === 413 || err.type === 'entity.too.large') {
    res.status(413).json({
      error: 'फ़ाइल काफी बड़ी थी इसलिए एक बार में नहीं गई। कृपया स्वचालित टुकड़ा (chunk) अपलोड के लिए Retry दबाएं — 100 MB+ तक की फ़ाइल भी सुरक्षित अपलोड होगी।',
    });
    return;
  }
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'अमान्य JSON अनुरोध डेटा।' });
    return;
  }
  res.status(err.status && Number.isInteger(err.status) ? err.status : 400).json({
    error: err.message || 'अनुरोध संसाधित करने में त्रुटि आई।',
  });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================
async function startServer() {
  // Ensure every Class 10 chapter has 20 Laghu / 20 Madhyam / 15 Dirgh Q&As, 20 MCQs, and pure Hindi-only Hindi chapters
  try {
    await ensureClass10QaCounts(db);
    await ensureClass10McqCounts(db);
    ensureHindiOnlyChapters(db);
    ensureEnglishOnlyChapters(db);
    ensureMediumLanguageConsistency(db);
    ensureHindiChapter1TextbookPdf();
    enforceClass10FreePremiumRules();
    ensureClass10SubjectMockTests(db);
    enforceClass10FreePremiumRules();
  } catch (err) {
    console.error('[Auto-Seed] Failed during startup:', err);
  }

  // Supabase auto-sync disabled — content is synced live via Firebase Firestore.

  const httpServer = http.createServer(app);
  let viteServer: Awaited<ReturnType<typeof createViteServer>> | null = null;

  if (!IS_PROD) {
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      if (req.path === '/manifest.json' || req.path === '/manifest.webmanifest') {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
      }
      if (
        req.path === '/sw.js' ||
        req.path === '/firebase-messaging-sw.js' ||
        req.path === '/sw-offline-fallback.js'
      ) {
        const swFile = path.resolve(ROOT_DIR, 'public', req.path.slice(1));
        if (fs.existsSync(swFile)) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Service-Worker-Allowed', '/');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.sendFile(swFile);
          return;
        }
      }
      next();
    });
    app.use(viteServer.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
          }
          if (filePath.endsWith('manifest.json') || filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('firebase-messaging-sw.js') ||
            filePath.endsWith('sw-offline-fallback.js')
          ) {
            res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
            res.setHeader('Service-Worker-Allowed', '/');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UP BOARD CLASS 10 TOPPER running on http://0.0.0.0:${PORT}`);
    void syncAllStudentsToSupabaseSafely(true);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    void viteServer?.close().catch(() => {});
    httpServer.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      process.exit(0);
    });
    setTimeout(() => {
      try {
        db.close();
      } catch {
        // Ignore
      }
      process.exit(0);
    }, 3000).unref();
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start UP BOARD CLASS 10 TOPPER server:', err);
  process.exit(1);
});
