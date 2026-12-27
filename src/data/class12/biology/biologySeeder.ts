import type Database from 'better-sqlite3';
import {
  formatBioBoardAnswerEn,
  formatBioBoardAnswerHi,
  type BioChapterPack,
} from './types.ts';
import { BIO_CH1 } from './ch1.ts';
import { BIO_CH2 } from './ch2.ts';
import { BIO_CH3 } from './ch3.ts';
import { BIO_CH4 } from './ch4.ts';
import { BIO_CH5 } from './ch5.ts';
import { BIO_CH6 } from './ch6.ts';
import { BIO_CH7 } from './ch7.ts';
import { BIO_CH8 } from './ch8.ts';
import { BIO_CH9 } from './ch9.ts';
import { BIO_CH10 } from './ch10.ts';
import { BIO_CH11 } from './ch11.ts';
import { BIO_CH12 } from './ch12.ts';
import { BIO_CH13 } from './ch13.ts';

export const CLASS12_BIOLOGY_PACKS: BioChapterPack[] = [
  BIO_CH1,
  BIO_CH2,
  BIO_CH3,
  BIO_CH4,
  BIO_CH5,
  BIO_CH6,
  BIO_CH7,
  BIO_CH8,
  BIO_CH9,
  BIO_CH10,
  BIO_CH11,
  BIO_CH12,
  BIO_CH13,
];

function buildOverviewContentHi(ch: BioChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const defLines = ch.definitionsHi.map((d, idx) => `${idx + 1}. ${d}`).join('\n');
  const diagLines = ch.diagramsHi.map((dg, idx) => `${idx + 1}. ${dg}`).join('\n');
  return [
    `मुख्य बिंदु:`,
    kpLines,
    '',
    `महत्वपूर्ण परिभाषाएँ:`,
    defLines,
    '',
    `चित्र का वर्णन:`,
    diagLines,
  ].join('\n');
}

function buildOverviewContentEn(ch: BioChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const defLines = ch.definitionsHi.map((d, idx) => `${idx + 1}. ${d}`).join('\n');
  const diagLines = ch.diagramsHi.map((dg, idx) => `${idx + 1}. ${dg}`).join('\n');
  return [
    `Key Points (मुख्य बिंदु):`,
    kpLines,
    '',
    `Important Definitions (महत्वपूर्ण परिभाषाएँ):`,
    defLines,
    '',
    `Diagram Description (चित्र का वर्णन):`,
    diagLines,
  ].join('\n');
}

function buildBookContentHi(ch: BioChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const defLines = ch.definitionsHi.map((d) => `• ${d}`).join('\n');
  const diagLines = ch.diagramsHi.map((dg) => `• ${dg}`).join('\n');
  return [
    `NCERT जीव विज्ञान कक्षा 12 पाठ्यपुस्तक`,
    `अध्याय ${ch.chapterNumber}: ${ch.titleHi} (${ch.titleEn})`,
    `इकाई: ${ch.unitHi}  |  अंक भार: ${ch.marksWeightage}  |  पृष्ठ संख्या: ${ch.pageStart}–${ch.pageEnd}`,
    `प्रकाशक: NCERT / उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP)`,
    '',
    `पाठ्यपुस्तक का मूल अंश:`,
    ch.bookExcerptHi,
    '',
    `मुख्य बिंदु:`,
    kpLines,
    '',
    `महत्वपूर्ण परिभाषाएँ:`,
    defLines,
    '',
    `चित्र का वर्णन:`,
    diagLines,
  ].join('\n');
}

function buildBookContentEn(ch: BioChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const defLines = ch.definitionsHi.map((d) => `• ${d}`).join('\n');
  const diagLines = ch.diagramsHi.map((dg) => `• ${dg}`).join('\n');
  return [
    `NCERT Biology Class 12 Textbook`,
    `Chapter ${ch.chapterNumber}: ${ch.titleEn} (${ch.titleHi})`,
    `Unit: ${ch.unitEn}  |  Marks Weightage: ${ch.marksWeightage}  |  Pages: ${ch.pageStart}–${ch.pageEnd}`,
    `Publisher: NCERT / UPMSP`,
    '',
    `Textbook Summary Excerpt:`,
    ch.bookExcerptEn,
    '',
    `Key Points:`,
    kpLines,
    '',
    `Important Definitions:`,
    defLines,
    '',
    `Diagram Description:`,
    diagLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 Biology (`subject_id = 'biology'`) once into SQLite.
 * Does NOT touch Class 10th, Class 12th Hindi, Chemistry, Physics, Maths, or English.
 */
export function seedClass12BiologyOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_biology_v1'")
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
    // Safety: reset ONLY biology rows if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'biology'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'biology'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'biology'").run();

    for (const ch of CLASS12_BIOLOGY_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overviewHi = buildOverviewContentHi(ch);
      const overviewEn = buildOverviewContentEn(ch);
      const bookHi = buildBookContentHi(ch);
      const bookEn = buildBookContentEn(ch);

      const chRes = insertChapter.run(
        'biology',
        ch.unitHi,
        ch.unitEn,
        ch.chapterNumber,
        ch.titleHi,
        ch.titleEn,
        ch.marksWeightage,
        overviewHi,
        overviewEn,
        isPremium
      );
      const chapterId = Number(chRes.lastInsertRowid);
      insertedChapters++;

      // 1) Overview Note row (मुख्य बिंदु + महत्वपूर्ण परिभाषाएँ + चित्र का वर्णन)
      const overviewTitleHi = `पाठ परिचय, मुख्य बिंदु, महत्वपूर्ण परिभाषाएँ एवं चित्र वर्णन — ${ch.titleHi}`;
      const overviewTitleEn = `Chapter Overview, Key Points, Definitions & Diagrams — ${ch.titleEn}`;
      insertMaterial.run(
        'biology',
        chapterId,
        'note',
        overviewTitleHi,
        overviewTitleEn,
        overviewHi,
        overviewEn,
        '',
        '',
        isPremium
      );

      // 2) 30 Unique Notes Q&A rows (category = 'note')
      for (const qa of ch.noteQas) {
        insertMaterial.run(
          'biology',
          chapterId,
          'note',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatBioBoardAnswerHi(qa),
          formatBioBoardAnswerEn(qa),
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa')
      for (const qa of ch.impQas) {
        insertMaterial.run(
          'biology',
          chapterId,
          'important_qa',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatBioBoardAnswerHi(qa),
          formatBioBoardAnswerEn(qa),
          isPremium
        );
      }

      // 4) 1 Official NCERT Biology Book/PDF row (category = 'book')
      const bookTitleHi = `NCERT जीव विज्ञान कक्षा 12 पाठ्यपुस्तक — अध्याय ${ch.chapterNumber}: ${ch.titleHi} (पृष्ठ ${ch.pageStart}–${ch.pageEnd})`;
      const bookTitleEn = `NCERT Biology Class 12 Textbook — Chapter ${ch.chapterNumber}: ${ch.titleEn} (Pages ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'biology',
        chapterId,
        'book',
        bookTitleHi,
        bookTitleEn,
        bookHi,
        bookEn,
        '',
        '',
        isPremium
      );

      // 5) 10 Unique MCQs per chapter
      for (const mcq of ch.mcqs) {
        insertMcq.run(
          'biology',
          chapterId,
          mcq.qHi,
          mcq.qEn,
          mcq.a,
          mcq.b,
          mcq.c,
          mcq.d,
          mcq.aEn ?? mcq.a,
          mcq.bEn ?? mcq.b,
          mcq.cEn ?? mcq.c,
          mcq.dEn ?? mcq.d,
          mcq.correct,
          mcq.expHi,
          mcq.expEn ?? mcq.expHi,
          isPremium
        );
      }
    }

    db.prepare(
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_biology_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
