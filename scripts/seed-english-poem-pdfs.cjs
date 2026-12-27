/**
 * Idempotent local SQLite seed for the 10 verified NCERT Class 10 First Flight
 * poem chapter PDF mappings (chapter_id 41..50 -> official ncert.nic.in PDFs).
 *
 * Truthfulness:
 * - Only adds verified official NCERT textbook URLs that exist inside First Flight
 *   (https://ncert.nic.in/textbook/pdf/jeff101.pdf .. jeff108.pdf).
 * - Does NOT invent fake links for Hindi (31), Art/Drawing (10), or English
 *   Reading/Writing/Grammar (3) — UPMSP does not publish downloadable textbook PDFs for them.
 * - Does NOT delete any existing row or touch Supabase.
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(process.cwd(), 'data/topper.db');
const db = new Database(dbPath);

const ENGLISH_POEM_PDFS = [
  { chapter_id: 41, ch_num: 10, title: 'English Poem (Ch 10): Dust of Snow — Robert Frost (First Flight Unit 1)', unit: 'Unit 1 (jeff101.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf', file: 'jeff101.pdf' },
  { chapter_id: 42, ch_num: 11, title: 'English Poem (Ch 11): Fire and Ice — Robert Frost (First Flight Unit 1)', unit: 'Unit 1 (jeff101.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf', file: 'jeff101.pdf' },
  { chapter_id: 43, ch_num: 12, title: 'English Poem (Ch 12): A Tiger in the Zoo — Leslie Norris (First Flight Unit 2)', unit: 'Unit 2 (jeff102.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff102.pdf', file: 'jeff102.pdf' },
  { chapter_id: 44, ch_num: 13, title: 'English Poem (Ch 13): How to Tell Wild Animals — Carolyn Wells (First Flight Unit 3)', unit: 'Unit 3 (jeff103.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf', file: 'jeff103.pdf' },
  { chapter_id: 45, ch_num: 14, title: 'English Poem (Ch 14): The Ball Poem — John Berryman (First Flight Unit 3)', unit: 'Unit 3 (jeff103.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf', file: 'jeff103.pdf' },
  { chapter_id: 46, ch_num: 15, title: 'English Poem (Ch 15): Amanda! — Robin Klein (First Flight Unit 4)', unit: 'Unit 4 (jeff104.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff104.pdf', file: 'jeff104.pdf' },
  { chapter_id: 47, ch_num: 16, title: 'English Poem (Ch 16): The Trees — Adrienne Rich (First Flight Unit 5)', unit: 'Unit 5 (jeff105.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff105.pdf', file: 'jeff105.pdf' },
  { chapter_id: 48, ch_num: 17, title: 'English Poem (Ch 17): Fog — Carl Sandburg (First Flight Unit 6)', unit: 'Unit 6 (jeff106.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff106.pdf', file: 'jeff106.pdf' },
  { chapter_id: 49, ch_num: 18, title: 'English Poem (Ch 18): The Tale of Custard the Dragon — Ogden Nash (First Flight Unit 7)', unit: 'Unit 7 (jeff107.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff107.pdf', file: 'jeff107.pdf' },
  { chapter_id: 50, ch_num: 19, title: 'English Poem (Ch 19): For Anne Gregory — William Butler Yeats (First Flight Unit 8)', unit: 'Unit 8 (jeff108.pdf)', url: 'https://ncert.nic.in/textbook/pdf/jeff108.pdf', file: 'jeff108.pdf' },
];

const checkExisting = db.prepare(
  "SELECT id FROM cms_pdfs WHERE subject = 'english' AND chapter_id = ? AND content_type = 'book'"
);
const getChapter = db.prepare('SELECT id, title_hi FROM chapters WHERE id = ?');

const insertStmt = db.prepare(`
  INSERT INTO cms_pdfs (
    title, description, subject, chapter_id, chapter, exam_year,
    content_type, storage_provider, pdf_filename, pdf_original_name,
    storage_path, storage_url, file_size_bytes, file_hash,
    is_premium, published, source, verified, uploaded_by
  ) VALUES (
    @title, @description, 'english', @chapter_id, @chapter, NULL,
    'book', 'firebase', NULL, @pdf_original_name,
    NULL, @storage_url, 0, '',
    0, 1, @source, 1, 'NCERT Official'
  )
`);

let inserted = 0;
let skipped = 0;

const tx = db.transaction(() => {
  for (const item of ENGLISH_POEM_PDFS) {
    const ch = getChapter.get(item.chapter_id);
    if (!ch) continue;
    const exists = checkExisting.get(item.chapter_id);
    if (exists) {
      skipped++;
      continue;
    }
    insertStmt.run({
      title: item.title,
      description: `Official NCERT Class 10 English First Flight textbook PDF (${item.unit}) containing this poem.`,
      chapter_id: item.chapter_id,
      chapter: ch.title_hi,
      pdf_original_name: item.file,
      storage_url: item.url,
      source: `NCERT Official (${item.url})`,
    });
    inserted++;
  }
});

tx();

const totalCms = db.prepare('SELECT COUNT(*) AS c FROM cms_pdfs').get().c;
const linkedChapters = db
  .prepare("SELECT subject, COUNT(DISTINCT chapter_id) AS c FROM cms_pdfs WHERE content_type = 'book' AND chapter_id IS NOT NULL GROUP BY subject ORDER BY subject")
  .all();
const pyqCount = db.prepare('SELECT COUNT(*) AS c FROM pyq_questions').get().c;

console.log(JSON.stringify({ inserted, skipped, totalCms, linkedChapters, pyqCount }));
db.close();
