import type Database from 'better-sqlite3';
import { formatHindiBoardAnswer, type HindiChapterPack } from './types.ts';
import { HINDI_CH1 } from './ch1.ts';
import { HINDI_CH2 } from './ch2.ts';
import { HINDI_CH3 } from './ch3.ts';
import { HINDI_CH4 } from './ch4.ts';
import { HINDI_CH5 } from './ch5.ts';
import { HINDI_CH6 } from './ch6.ts';
import { HINDI_CH7 } from './ch7.ts';
import { HINDI_CH8 } from './ch8.ts';
import { HINDI_CH9 } from './ch9.ts';
import { HINDI_CH10 } from './ch10.ts';
import { HINDI_CH11 } from './ch11.ts';
import { HINDI_CH12 } from './ch12.ts';

export const CLASS12_HINDI_PACKS: HindiChapterPack[] = [
  HINDI_CH1,
  HINDI_CH2,
  HINDI_CH3,
  HINDI_CH4,
  HINDI_CH5,
  HINDI_CH6,
  HINDI_CH7,
  HINDI_CH8,
  HINDI_CH9,
  HINDI_CH10,
  HINDI_CH11,
  HINDI_CH12,
];

function buildOverviewContent(ch: HindiChapterPack): string {
  const kpLines = ch.keyPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  return [
    `लेखक / कवि परिचय:`,
    ch.authorBio,
    '',
    `पाठ का सारांश:`,
    ch.summary,
    '',
    `मुख्य बिंदु:`,
    kpLines,
  ].join('\n');
}

function buildBookContent(ch: HindiChapterPack): string {
  const kpLines = ch.keyPoints.map((pt, idx) => `• ${pt}`).join('\n');
  return [
    `UPMSP सामान्य हिन्दी कक्षा 12 (गद्य गरिमा, काव्यांजलि, कथा-भारती एवं संस्कृत दिग्दर्शिका)`,
    `अध्याय ${ch.chapterNumber}: ${ch.titleHi}`,
    `खण्ड: ${ch.unitHi}  |  अंक भार: ${ch.marksWeightage}  |  पृष्ठ संख्या: ${ch.pageStart}–${ch.pageEnd}`,
    `प्रकाशक: उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP)`,
    '',
    `पाठ्यपुस्तक का मूल अंश:`,
    ch.bookExcerpt,
    '',
    `लेखक / कवि परिचय:`,
    ch.authorBio,
    '',
    `पाठ का सारांश:`,
    ch.summary,
    '',
    `प्रमुख परीक्षा बिंदु:`,
    kpLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 Samanya Hindi (`subject_id = 'hindi'`) once into SQLite.
 * Does NOT touch Class 10th or any other Class 12 subject.
 */
export function seedClass12HindiOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_hindi_v1'")
    .get() as { value: string } | undefined;
  if (flag?.value === '1') return 0;

  const insertChapter = db.prepare(`
    INSERT INTO c12_chapters
      (subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en, marks_weightage, syllabus_notes_hi, syllabus_notes_en, is_premium)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMaterial = db.prepare(`
    INSERT INTO c12_materials
      (subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, is_premium)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMcq = db.prepare(`
    INSERT INTO c12_mcqs
      (subject_id, chapter_id, question_hi, question_en,
       option_a_hi, option_b_hi, option_c_hi, option_d_hi,
       option_a_en, option_b_en, option_c_en, option_d_en,
       correct_option, explanation_hi, explanation_en, is_premium)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let insertedChapters = 0;

  const tx = db.transaction(() => {
    // Safety: ensure only hindi is reset if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'hindi'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'hindi'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'hindi'").run();

    for (const ch of CLASS12_HINDI_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overviewText = buildOverviewContent(ch);
      const bookText = buildBookContent(ch);

      const chRes = insertChapter.run(
        'hindi',
        ch.unitHi,
        ch.unitHi,
        ch.chapterNumber,
        ch.titleHi,
        ch.titleHi,
        ch.marksWeightage,
        overviewText,
        overviewText,
        isPremium
      );
      const chapterId = Number(chRes.lastInsertRowid);
      insertedChapters++;

      // 1) Overview Note row (लेखक/कवि परिचय + पाठ का सारांश + मुख्य बिंदु)
      const overviewTitle = `पाठ परिचय, सारांश एवं मुख्य बिंदु — ${ch.titleHi}`;
      insertMaterial.run(
        'hindi',
        chapterId,
        'note',
        overviewTitle,
        overviewTitle,
        overviewText,
        overviewText,
        '',
        '',
        isPremium
      );

      // 2) 30 Unique Notes Q&A rows (category = 'note')
      for (const qa of ch.noteQas) {
        const formattedAnswer = formatHindiBoardAnswer(qa);
        insertMaterial.run(
          'hindi',
          chapterId,
          'note',
          qa.q,
          qa.q,
          qa.year,
          qa.year,
          formattedAnswer,
          formattedAnswer,
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa')
      for (const qa of ch.impQas) {
        const formattedAnswer = formatHindiBoardAnswer(qa);
        insertMaterial.run(
          'hindi',
          chapterId,
          'important_qa',
          qa.q,
          qa.q,
          qa.year,
          qa.year,
          formattedAnswer,
          formattedAnswer,
          isPremium
        );
      }

      // 4) 1 Official Devanagari Hindi Book/PDF row (category = 'book')
      const bookTitle = `UPMSP सामान्य हिन्दी कक्षा 12 — अध्याय ${ch.chapterNumber}: ${ch.titleHi} (पृष्ठ ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'hindi',
        chapterId,
        'book',
        bookTitle,
        bookTitle,
        bookText,
        bookText,
        '',
        '',
        isPremium
      );

      // 5) 10 Unique MCQs per chapter
      for (const mcq of ch.mcqs) {
        insertMcq.run(
          'hindi',
          chapterId,
          mcq.q,
          mcq.q,
          mcq.a,
          mcq.b,
          mcq.c,
          mcq.d,
          mcq.a,
          mcq.b,
          mcq.c,
          mcq.d,
          mcq.correct,
          mcq.exp,
          mcq.exp,
          isPremium
        );
      }
    }

    db.prepare(
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_hindi_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
