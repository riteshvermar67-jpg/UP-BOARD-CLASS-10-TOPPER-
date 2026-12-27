import type Database from 'better-sqlite3';
import {
  formatPhysBoardAnswerEn,
  formatPhysBoardAnswerHi,
  type PhysChapterPack,
} from './types.ts';
import { PHYS_CH1 } from './ch1.ts';
import { PHYS_CH2 } from './ch2.ts';
import { PHYS_CH3 } from './ch3.ts';
import { PHYS_CH4 } from './ch4.ts';
import { PHYS_CH5 } from './ch5.ts';
import { PHYS_CH6 } from './ch6.ts';
import { PHYS_CH7 } from './ch7.ts';
import { PHYS_CH8 } from './ch8.ts';
import { PHYS_CH9 } from './ch9.ts';
import { PHYS_CH10 } from './ch10.ts';
import { PHYS_CH11 } from './ch11.ts';
import { PHYS_CH12 } from './ch12.ts';
import { PHYS_CH13 } from './ch13.ts';
import { PHYS_CH14 } from './ch14.ts';

export const CLASS12_PHYSICS_PACKS: PhysChapterPack[] = [
  PHYS_CH1,
  PHYS_CH2,
  PHYS_CH3,
  PHYS_CH4,
  PHYS_CH5,
  PHYS_CH6,
  PHYS_CH7,
  PHYS_CH8,
  PHYS_CH9,
  PHYS_CH10,
  PHYS_CH11,
  PHYS_CH12,
  PHYS_CH13,
  PHYS_CH14,
];

function buildOverviewContentHi(ch: PhysChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const diagramLines = ch.diagramsHi.map((d, idx) => `${idx + 1}. ${d}`).join('\n');
  return [
    `मुख्य बिंदु:`,
    kpLines,
    '',
    `महत्वपूर्ण सूत्र:`,
    formulaLines,
    '',
    `चित्र का वर्णन:`,
    diagramLines,
  ].join('\n');
}

function buildOverviewContentEn(ch: PhysChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f, idx) => `${idx + 1}. ${f}`).join('\n');
  const diagramLines = ch.diagramsHi.map((d, idx) => `${idx + 1}. ${d}`).join('\n');
  return [
    `Key Points (मुख्य बिंदु):`,
    kpLines,
    '',
    `Important Formulas (महत्वपूर्ण सूत्र):`,
    formulaLines,
    '',
    `Diagram Description (चित्र का वर्णन):`,
    diagramLines,
  ].join('\n');
}

function buildBookContentHi(ch: PhysChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const diagramLines = ch.diagramsHi.map((d) => `• ${d}`).join('\n');
  const partLabel = ch.chapterNumber <= 8 ? 'भाग 1' : 'भाग 2';
  return [
    `NCERT भौतिक विज्ञान कक्षा 12 (${partLabel})`,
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
    `चित्र का वर्णन:`,
    diagramLines,
  ].join('\n');
}

function buildBookContentEn(ch: PhysChapterPack): string {
  const kpLines = ch.keyPointsHi.map((pt) => `• ${pt}`).join('\n');
  const formulaLines = ch.formulasHi.map((f) => `• ${f}`).join('\n');
  const diagramLines = ch.diagramsHi.map((d) => `• ${d}`).join('\n');
  const partLabel = ch.chapterNumber <= 8 ? 'Part 1' : 'Part 2';
  return [
    `NCERT Physics Class 12 (${partLabel})`,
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
    `Diagram Description:`,
    diagramLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 Physics (`subject_id = 'physics'`) once into SQLite.
 * Does NOT touch Class 10th, Class 12th Hindi, Chemistry, or any other Class 12 subject.
 */
export function seedClass12PhysicsOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_physics_v1'")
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
    // Safety: reset ONLY physics rows if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'physics'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'physics'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'physics'").run();

    for (const ch of CLASS12_PHYSICS_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overviewHi = buildOverviewContentHi(ch);
      const overviewEn = buildOverviewContentEn(ch);
      const bookHi = buildBookContentHi(ch);
      const bookEn = buildBookContentEn(ch);

      const chRes = insertChapter.run(
        'physics',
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

      // 1) Overview Note row (मुख्य बिंदु + महत्वपूर्ण सूत्र + चित्र का वर्णन)
      const overviewTitleHi = `पाठ परिचय, मुख्य बिंदु, सूत्र एवं चित्र वर्णन — ${ch.titleHi}`;
      const overviewTitleEn = `Chapter Overview, Key Points, Formulas & Diagrams — ${ch.titleEn}`;
      insertMaterial.run(
        'physics',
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
          'physics',
          chapterId,
          'note',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatPhysBoardAnswerHi(qa),
          formatPhysBoardAnswerEn(qa),
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa')
      for (const qa of ch.impQas) {
        insertMaterial.run(
          'physics',
          chapterId,
          'important_qa',
          qa.qHi,
          qa.qEn,
          qa.year,
          qa.year,
          formatPhysBoardAnswerHi(qa),
          formatPhysBoardAnswerEn(qa),
          isPremium
        );
      }

      // 4) 1 Official NCERT Physics Book/PDF row (category = 'book')
      const partLabelHi = ch.chapterNumber <= 8 ? 'भाग 1' : 'भाग 2';
      const partLabelEn = ch.chapterNumber <= 8 ? 'Part 1' : 'Part 2';
      const bookTitleHi = `NCERT भौतिक विज्ञान कक्षा 12 (${partLabelHi}) — अध्याय ${ch.chapterNumber}: ${ch.titleHi} (पृष्ठ ${ch.pageStart}–${ch.pageEnd})`;
      const bookTitleEn = `NCERT Physics Class 12 (${partLabelEn}) — Chapter ${ch.chapterNumber}: ${ch.titleEn} (Pages ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'physics',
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
          'physics',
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
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_physics_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
