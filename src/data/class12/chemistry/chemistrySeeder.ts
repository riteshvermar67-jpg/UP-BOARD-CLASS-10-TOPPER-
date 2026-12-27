import type Database from 'better-sqlite3';
import {
  formatChemBoardAnswerEn,
  formatChemBoardAnswerHi,
  type ChemChapterPack,
} from './types.ts';
import { CHEM_CH1 } from './ch1.ts';
import { CHEM_CH2 } from './ch2.ts';
import { CHEM_CH3 } from './ch3.ts';
import { CHEM_CH4 } from './ch4.ts';
import { CHEM_CH5 } from './ch5.ts';
import { CHEM_CH6 } from './ch6.ts';
import { CHEM_CH7 } from './ch7.ts';
import { CHEM_CH8 } from './ch8.ts';
import { CHEM_CH9 } from './ch9.ts';
import { CHEM_CH10 } from './ch10.ts';

export const CLASS12_CHEMISTRY_PACKS: ChemChapterPack[] = [
  CHEM_CH1,
  CHEM_CH2,
  CHEM_CH3,
  CHEM_CH4,
  CHEM_CH5,
  CHEM_CH6,
  CHEM_CH7,
  CHEM_CH8,
  CHEM_CH9,
  CHEM_CH10,
];

function buildOverviewContentHi(ch: ChemChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const rxnLines = ch.reactionsHi.map((r, idx) => `${idx + 1}. ${r}`).join('\n');
  return [
    `मुख्य बिंदु:`,
    kpLines,
    '',
    `महत्वपूर्ण सूत्र:`,
    formulaLines,
    '',
    `प्रमुख अभिक्रियाएँ:`,
    rxnLines,
  ].join('\n');
}

function buildOverviewContentEn(ch: ChemChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const rxnLines = ch.reactionsHi.map((r, idx) => `${idx + 1}. ${r}`).join('\n');
  return [
    `Key Points (मुख्य बिंदु):`,
    kpLines,
    '',
    `Important Formulas (महत्वपूर्ण सूत्र):`,
    formulaLines,
    '',
    `Key Reactions (प्रमुख अभिक्रियाएँ):`,
    rxnLines,
  ].join('\n');
}

function buildBookContentHi(ch: ChemChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const rxnLines = ch.reactionsHi.map((r) => `• ${r}`).join('\n');
  const partLabel = ch.chapterNumber <= 5 ? 'भाग 1' : 'भाग 2';
  return [
    `NCERT रसायन विज्ञान कक्षा 12 (${partLabel})`,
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
    `प्रमुख अभिक्रियाएँ:`,
    rxnLines,
  ].join('\n');
}

function buildBookContentEn(ch: ChemChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const rxnLines = ch.reactionsHi.map((r) => `• ${r}`).join('\n');
  const partLabel = ch.chapterNumber <= 5 ? 'Part 1' : 'Part 2';
  return [
    `NCERT Chemistry Class 12 (${partLabel})`,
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
    `Key Reactions:`,
    rxnLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 Chemistry (`subject_id = 'chemistry'`) once into SQLite.
 * Does NOT touch Class 10th, Class 12th Hindi, or any other Class 12 subject.
 */
export function seedClass12ChemistryOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_chemistry_v1'")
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
    // Safety: reset ONLY chemistry rows if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'chemistry'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'chemistry'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'chemistry'").run();

    for (const ch of CLASS12_CHEMISTRY_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overviewHi = buildOverviewContentHi(ch);
      const overviewEn = buildOverviewContentEn(ch);
      const bookHi = buildBookContentHi(ch);
      const bookEn = buildBookContentEn(ch);

      const chRes = insertChapter.run(
        'chemistry',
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

      // 1) Overview Note row (मुख्य बिंदु + महत्वपूर्ण सूत्र + प्रमुख अभिक्रियाएँ)
      const overviewTitleHi = `पाठ परिचय, मुख्य बिंदु, सूत्र एवं अभिक्रियाएँ — ${ch.titleHi}`;
      const overviewTitleEn = `Chapter Overview, Key Points, Formulas & Reactions — ${ch.titleEn}`;
      insertMaterial.run(
        'chemistry',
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
          'chemistry',
          chapterId,
          'note',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatChemBoardAnswerHi(qa),
          formatChemBoardAnswerEn(qa),
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa')
      for (const qa of ch.impQas) {
        insertMaterial.run(
          'chemistry',
          chapterId,
          'important_qa',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatChemBoardAnswerHi(qa),
          formatChemBoardAnswerEn(qa),
          isPremium
        );
      }

      // 4) 1 Official NCERT Chemistry Book/PDF row (category = 'book')
      const bookTitleHi = `NCERT रसायन विज्ञान कक्षा 12 — अध्याय ${ch.chapterNumber}: ${ch.titleHi} (पृष्ठ ${ch.pageStart}–${ch.pageEnd})`;
      const bookTitleEn = `NCERT Chemistry Class 12 — Chapter ${ch.chapterNumber}: ${ch.titleEn} (Pages ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'chemistry',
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
          'chemistry',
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
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_chemistry_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
