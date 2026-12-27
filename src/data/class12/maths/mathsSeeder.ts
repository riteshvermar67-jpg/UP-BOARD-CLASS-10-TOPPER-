import type Database from 'better-sqlite3';
import {
  formatMathBoardAnswerEn,
  formatMathBoardAnswerHi,
  type MathChapterPack,
} from './types.ts';
import { MATH_CH1 } from './ch1.ts';
import { MATH_CH2 } from './ch2.ts';
import { MATH_CH3 } from './ch3.ts';
import { MATH_CH4 } from './ch4.ts';
import { MATH_CH5 } from './ch5.ts';
import { MATH_CH6 } from './ch6.ts';
import { MATH_CH7 } from './ch7.ts';
import { MATH_CH8 } from './ch8.ts';
import { MATH_CH9 } from './ch9.ts';
import { MATH_CH10 } from './ch10.ts';
import { MATH_CH11 } from './ch11.ts';
import { MATH_CH12 } from './ch12.ts';
import { MATH_CH13 } from './ch13.ts';

export const CLASS12_MATHS_PACKS: MathChapterPack[] = [
  MATH_CH1,
  MATH_CH2,
  MATH_CH3,
  MATH_CH4,
  MATH_CH5,
  MATH_CH6,
  MATH_CH7,
  MATH_CH8,
  MATH_CH9,
  MATH_CH10,
  MATH_CH11,
  MATH_CH12,
  MATH_CH13,
];

function buildOverviewContentHi(ch: MathChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const theoremLines = ch.theoremsHi.map((t, idx) => `${idx + 1}. ${t}`).join('\n');
  return [
    `मुख्य बिंदु:`,
    kpLines,
    '',
    `महत्वपूर्ण सूत्र:`,
    formulaLines,
    '',
    `प्रमुख प्रमेय:`,
    theoremLines,
  ].join('\n');
}

function buildOverviewContentEn(ch: MathChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const theoremLines = ch.theoremsHi.map((t, idx) => `${idx + 1}. ${t}`).join('\n');
  return [
    `Key Points (मुख्य बिंदु):`,
    kpLines,
    '',
    `Important Formulas (महत्वपूर्ण सूत्र):`,
    formulaLines,
    '',
    `Key Theorems (प्रमुख प्रमेय):`,
    theoremLines,
  ].join('\n');
}

function buildBookContentHi(ch: MathChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const theoremLines = ch.theoremsHi.map((t) => `• ${t}`).join('\n');
  const partLabel = ch.chapterNumber <= 6 ? 'भाग 1' : 'भाग 2';
  return [
    `NCERT गणित कक्षा 12 (${partLabel})`,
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
    `महत्वपूर्ण सूत्र:`,
    formulaLines,
    '',
    `प्रमुख प्रमेय:`,
    theoremLines,
  ].join('\n');
}

function buildBookContentEn(ch: MathChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const theoremLines = ch.theoremsHi.map((t) => `• ${t}`).join('\n');
  const partLabel = ch.chapterNumber <= 6 ? 'Part 1' : 'Part 2';
  return [
    `NCERT Mathematics Class 12 (${partLabel})`,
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
    `Important Formulas:`,
    formulaLines,
    '',
    `Key Theorems:`,
    theoremLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 Maths (`subject_id = 'maths'`) once into SQLite.
 * Does NOT touch Class 10th, Class 12th Hindi, Chemistry, Physics, English, or Biology.
 */
export function seedClass12MathsOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_maths_v1'")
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
    // Safety: reset ONLY maths rows if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'maths'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'maths'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'maths'").run();

    for (const ch of CLASS12_MATHS_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overviewHi = buildOverviewContentHi(ch);
      const overviewEn = buildOverviewContentEn(ch);
      const bookHi = buildBookContentHi(ch);
      const bookEn = buildBookContentEn(ch);

      const chRes = insertChapter.run(
        'maths',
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

      // 1) Overview Note row (मुख्य बिंदु + महत्वपूर्ण सूत्र + प्रमुख प्रमेय)
      const overviewTitleHi = `पाठ परिचय, मुख्य बिंदु, सूत्र एवं प्रमुख प्रमेय — ${ch.titleHi}`;
      const overviewTitleEn = `Chapter Overview, Key Points, Formulas & Theorems — ${ch.titleEn}`;
      insertMaterial.run(
        'maths',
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
          'maths',
          chapterId,
          'note',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatMathBoardAnswerHi(qa),
          formatMathBoardAnswerEn(qa),
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa')
      for (const qa of ch.impQas) {
        insertMaterial.run(
          'maths',
          chapterId,
          'important_qa',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatMathBoardAnswerHi(qa),
          formatMathBoardAnswerEn(qa),
          isPremium
        );
      }

      // 4) 1 Official NCERT Maths Book/PDF row (category = 'book')
      const partLabelHi = ch.chapterNumber <= 6 ? 'भाग 1' : 'भाग 2';
      const partLabelEn = ch.chapterNumber <= 6 ? 'Part 1' : 'Part 2';
      const bookTitleHi = `NCERT गणित कक्षा 12 (${partLabelHi}) — अध्याय ${ch.chapterNumber}: ${ch.titleHi} (पृष्ठ ${ch.pageStart}–${ch.pageEnd})`;
      const bookTitleEn = `NCERT Mathematics Class 12 (${partLabelEn}) — Chapter ${ch.chapterNumber}: ${ch.titleEn} (Pages ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'maths',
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
          'maths',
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
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_maths_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
