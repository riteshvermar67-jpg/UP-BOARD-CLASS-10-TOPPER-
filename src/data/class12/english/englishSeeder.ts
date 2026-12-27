import type Database from 'better-sqlite3';
import { formatEngBoardAnswer, type EngChapterPack } from './types.ts';
import { ENG_CH1 } from './ch01.ts';
import { ENG_CH2 } from './ch02.ts';
import { ENG_CH3 } from './ch03.ts';
import { ENG_CH4 } from './ch04.ts';
import { ENG_CH5 } from './ch05.ts';
import { ENG_CH6 } from './ch06.ts';
import { ENG_CH7 } from './ch07.ts';
import { ENG_CH8 } from './ch08.ts';
import { ENG_CH9 } from './ch09.ts';
import { ENG_CH10 } from './ch10.ts';
import { ENG_CH11 } from './ch11.ts';
import { ENG_CH12 } from './ch12.ts';
import { ENG_CH13 } from './ch13.ts';
import { ENG_CH14 } from './ch14.ts';
import { ENG_CH15 } from './ch15.ts';
import { ENG_CH16 } from './ch16.ts';
import { ENG_CH17 } from './ch17.ts';
import { ENG_CH18 } from './ch18.ts';
import { ENG_CH19 } from './ch19.ts';
import { ENG_CH20 } from './ch20.ts';
import { ENG_CH21 } from './ch21.ts';
import { ENG_CH22 } from './ch22.ts';
import { ENG_CH23 } from './ch23.ts';
import { ENG_CH24 } from './ch24.ts';

export const CLASS12_ENGLISH_PACKS: EngChapterPack[] = [
  ENG_CH1,
  ENG_CH2,
  ENG_CH3,
  ENG_CH4,
  ENG_CH5,
  ENG_CH6,
  ENG_CH7,
  ENG_CH8,
  ENG_CH9,
  ENG_CH10,
  ENG_CH11,
  ENG_CH12,
  ENG_CH13,
  ENG_CH14,
  ENG_CH15,
  ENG_CH16,
  ENG_CH17,
  ENG_CH18,
  ENG_CH19,
  ENG_CH20,
  ENG_CH21,
  ENG_CH22,
  ENG_CH23,
  ENG_CH24,
];

function buildOverviewContent(ch: EngChapterPack): string {
  const kpLines = ch.keyPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join('\n');
  return [
    `Author / Source: ${ch.author}`,
    `Author Introduction:`,
    ch.authorIntro,
    '',
    `Summary:`,
    ch.summary,
    '',
    `Key Points:`,
    kpLines,
  ].join('\n');
}

function buildBookContent(ch: EngChapterPack): string {
  const kpLines = ch.keyPoints.map((pt) => `• ${pt}`).join('\n');
  return [
    `${ch.bookName}`,
    `Chapter ${ch.chapterNumber}: ${ch.title} — ${ch.author}`,
    `Section: ${ch.sectionLabel}  |  Marks Weightage: ${ch.marksWeightage}  |  Pages: ${ch.pageStart}–${ch.pageEnd}`,
    `Publisher: NCERT / UPMSP (English Medium)`,
    '',
    `Textbook Overview Excerpt:`,
    ch.bookExcerpt,
    '',
    `Author Introduction:`,
    ch.authorIntro,
    '',
    `Chapter Summary:`,
    ch.summary,
    '',
    `Key Points:`,
    kpLines,
  ].join('\n');
}

/**
 * Seeds ONLY Class 12 English (`subject_id = 'english'`) once into SQLite.
 * ALL content is stored purely in ENGLISH in both `*_hi` and `*_en` columns
 * so Class 12 English NEVER displays Hindi even if the top language toggle is on Hindi.
 * Does NOT touch Class 10th or Class 12th Hindi, Chemistry, Physics, Maths, or Biology.
 */
export function seedClass12EnglishOnce(db: Database.Database): number {
  const flag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_english_v1'")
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
    // Safety: reset ONLY english rows if partially present prior to flag
    db.prepare("DELETE FROM c12_mcqs WHERE subject_id = 'english'").run();
    db.prepare("DELETE FROM c12_materials WHERE subject_id = 'english'").run();
    db.prepare("DELETE FROM c12_chapters WHERE subject_id = 'english'").run();

    for (const ch of CLASS12_ENGLISH_PACKS) {
      const isPremium = ch.chapterNumber === 1 ? 0 : 1;
      const overview = buildOverviewContent(ch);
      const bookBody = buildBookContent(ch);

      const chRes = insertChapter.run(
        'english',
        ch.sectionLabel,
        ch.sectionLabel,
        ch.chapterNumber,
        ch.title,
        ch.title,
        ch.marksWeightage,
        overview,
        overview,
        isPremium
      );
      const chapterId = Number(chRes.lastInsertRowid);
      insertedChapters++;

      // 1) Overview Note row (Author Introduction, Summary & Key Points)
      const overviewTitle = `Author Introduction, Summary & Key Points — ${ch.title}`;
      insertMaterial.run(
        'english',
        chapterId,
        'note',
        overviewTitle,
        overviewTitle,
        overview,
        overview,
        '',
        '',
        isPremium
      );

      // 2) 30 Unique Notes Q&A rows (category = 'note') — English only in both columns
      for (const qa of ch.noteQas) {
        const formattedAns = formatEngBoardAnswer(qa);
        insertMaterial.run(
          'english',
          chapterId,
          'note',
          qa.q,
          qa.q,
          qa.year,
          qa.year,
          formattedAns,
          formattedAns,
          isPremium
        );
      }

      // 3) 20 Separate Unique Important Q&A rows (category = 'important_qa') — English only in both columns
      for (const qa of ch.impQas) {
        const formattedAns = formatEngBoardAnswer(qa);
        insertMaterial.run(
          'english',
          chapterId,
          'important_qa',
          qa.q,
          qa.q,
          qa.year,
          qa.year,
          formattedAns,
          formattedAns,
          isPremium
        );
      }

      // 4) 1 Official Textbook/Grammar Book/PDF row (category = 'book') — English only
      const bookTitle = `${ch.bookName} — Chapter ${ch.chapterNumber}: ${ch.title} (Page ${ch.pageStart}–${ch.pageEnd})`;
      insertMaterial.run(
        'english',
        chapterId,
        'book',
        bookTitle,
        bookTitle,
        bookBody,
        bookBody,
        '',
        '',
        isPremium
      );

      // 5) 10 Unique MCQs per chapter — English only in both columns
      for (const mcq of ch.mcqs) {
        insertMcq.run(
          'english',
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
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_english_v1', '1')"
    ).run();
  });

  tx();
  return insertedChapters;
}
