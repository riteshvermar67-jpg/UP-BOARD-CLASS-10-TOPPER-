import type Database from 'better-sqlite3';
import { DRAWING_PART_1 } from './part1.ts';
import { DRAWING_PART_2 } from './part2.ts';
import { DRAWING_PART_3 } from './part3.ts';
import { DRAWING_PART_4 } from './part4.ts';
import { DRAWING_PART_5 } from './part5.ts';
import type { DrawingChapterPack } from './types.ts';

const ALL_DRAWING_PACKS: DrawingChapterPack[] = [
  ...DRAWING_PART_1,
  ...DRAWING_PART_2,
  ...DRAWING_PART_3,
  ...DRAWING_PART_4,
  ...DRAWING_PART_5,
];

function norm(s: string): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * KAMI NO. 4 — Strictly additive & idempotent Class 10 Drawing/Art seeder.
 * - Never deletes or modifies existing rows in other Class 10 subjects or Class 12.
 * - Ensures every Class 10 Drawing chapter (1..15) has:
 *   • Full Chapter Note (Hindi & pure English)
 *   • ≥ 30 Notes Q&A (10 very_short_answer + 10 short_answer + 10 long_answer)
 *   • ≥ 20 Important Q&A (category = 'important_qa')
 *   • ≥ 10 MCQs (mcq_questions)
 *   • PYQs for every year 2022-2026 (specifically fills Chapter 11)
 * - Inserts new items with is_premium = 1 so enforceClass10FreePremiumRules()
 *   applies KAMI NO. 3 uniformly across the entire subject.
 */
export function seedDrawingKami4(db: Database.Database): void {
  const getChapterStmt = db.prepare(
    `SELECT id, title_hi, title_en FROM chapters WHERE subject_id = 'drawing' AND chapter_number = ? LIMIT 1`
  );

  const existingMatStmt = db.prepare(
    `SELECT category, title_hi FROM study_materials WHERE subject_id = 'drawing' AND chapter_id = ?`
  );

  const insertMatStmt = db.prepare(
    `INSERT INTO study_materials (
      subject_id, chapter_id, category, content_label,
      title_hi, title_en, content_hi, content_en,
      answer_hi, answer_en, exam_year, is_premium, verified_by, published
    ) VALUES ('drawing', ?, ?, 'practice', ?, ?, ?, ?, ?, ?, ?, 1, 'MR. RITESH BABU', 1)`
  );

  const existingMcqStmt = db.prepare(
    `SELECT question_hi FROM mcq_questions WHERE subject_id = 'drawing' AND chapter_id = ?`
  );

  const insertMcqStmt = db.prepare(
    `INSERT INTO mcq_questions (
      subject_id, chapter_id, content_label,
      question_hi, question_en,
      option_a_hi, option_b_hi, option_c_hi, option_d_hi,
      option_a_en, option_b_en, option_c_en, option_d_en,
      correct_option, explanation_hi, explanation_en,
      is_premium, is_mock_eligible, difficulty, published
    ) VALUES ('drawing', ?, 'practice', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, 1)`
  );

  const existingPyqStmt = db.prepare(
    `SELECT year, question FROM pyq_questions WHERE subject = 'drawing' AND chapter_id = ?`
  );

  const insertPyqStmt = db.prepare(
    `INSERT INTO pyq_questions (
      subject, year, chapter_id, chapter, question, question_type, marks,
      options_json, correct_answer, explanation, source, verified, published,
      is_premium, repeated_years_json, repeat_count, question_number,
      question_en, answer_en, solution_steps, explanation_en, is_important, answer_verified
    ) VALUES ('drawing', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 1, ?, 1, ?, ?, ?, '', ?, ?, 1)`
  );

  const fixNoteTitleStmt = db.prepare(
    `UPDATE study_notes SET title = ? WHERE subject = 'drawing' AND chapter_id = ? AND title LIKE ?`
  );

  const run = db.transaction(() => {
    for (const pack of ALL_DRAWING_PACKS) {
      const ch = getChapterStmt.get(pack.chapterNumber) as
        | { id: number; title_hi: string; title_en: string }
        | undefined;
      if (!ch) continue;

      const chapterId = Number(ch.id);

      // Fix misnumbered chapter prefix on existing Ch 11-15 study_notes rows (e.g., "अध्याय 6:" -> "अध्याय 11:")
      if (pack.chapterNumber >= 11 && pack.chapterNumber <= 15) {
        const oldNum = pack.chapterNumber - 5;
        const oldPrefix = `अध्याय ${oldNum}:`;
        const newTitle = `अध्याय ${pack.chapterNumber}: ${ch.title_hi} — ${ch.title_en}`;
        fixNoteTitleStmt.run(newTitle, chapterId, `${oldPrefix}%`);
      }

      // 1) Existing materials index for idempotency
      const existingMats = existingMatStmt.all(chapterId) as Array<{
        category: string;
        title_hi: string;
      }>;
      const matTitleSet = new Set(existingMats.map((m) => `${m.category}::${norm(m.title_hi)}`));

      // Ensure comprehensive Full Chapter Note (category = 'note')
      const noteKey = `note::${norm(pack.noteTitle_hi)}`;
      if (!matTitleSet.has(noteKey)) {
        insertMatStmt.run(
          chapterId,
          'note',
          pack.noteTitle_hi,
          pack.noteTitle_en,
          pack.noteContent_hi,
          pack.noteContent_en,
          '',
          '',
          null
        );
        matTitleSet.add(noteKey);
      }

      const hasOption2Qa =
        ((
          db
            .prepare(
              "SELECT COUNT(*) as c FROM study_materials WHERE verified_by IN ('UP Board PYQ (2022-2026)', 'UP Board Syllabus (Important Practice)')"
            )
            .get() as { c: number }
        )?.c || 0) > 0;

      // 2) Insert 30 Notes Q&A (only when Option 2 20/20/15 QA bank has not been populated yet)
      if (!hasOption2Qa) {
        for (const qa of pack.notesQa) {
          const key = `${qa.category}::${norm(qa.q_hi)}`;
          if (matTitleSet.has(key)) continue;
          insertMatStmt.run(
            chapterId,
            qa.category,
            qa.q_hi,
            qa.q_en,
            `अध्याय ${pack.chapterNumber}: ${ch.title_hi}`,
            `Chapter ${pack.chapterNumber}: ${ch.title_en}`,
            qa.a_hi,
            qa.a_en,
            qa.exam_year ?? null
          );
          matTitleSet.add(key);
        }

        // 3) Insert 20 Important Q&A (category = 'important_qa')
        for (const qa of pack.importantQa) {
          const key = `important_qa::${norm(qa.q_hi)}`;
          if (matTitleSet.has(key)) continue;
          insertMatStmt.run(
            chapterId,
            'important_qa',
            qa.q_hi,
            qa.q_en,
            `महत्वपूर्ण बोर्ड प्रश्न · अध्याय ${pack.chapterNumber}: ${ch.title_hi}`,
            `Important Board Exam Question · Chapter ${pack.chapterNumber}: ${ch.title_en}`,
            qa.a_hi,
            qa.a_en,
            qa.exam_year ?? null
          );
          matTitleSet.add(key);
        }
      }

      // 4) Insert 10 MCQs (mcq_questions)
      const existingMcqs = existingMcqStmt.all(chapterId) as Array<{ question_hi: string }>;
      const mcqSet = new Set(existingMcqs.map((m) => norm(m.question_hi)));
      for (const mcq of pack.mcqs) {
        const key = norm(mcq.q_hi);
        if (mcqSet.has(key)) continue;
        insertMcqStmt.run(
          chapterId,
          mcq.q_hi,
          mcq.q_en,
          mcq.a_hi,
          mcq.b_hi,
          mcq.c_hi,
          mcq.d_hi,
          mcq.a_en,
          mcq.b_en,
          mcq.c_en,
          mcq.d_en,
          mcq.correct,
          mcq.exp_hi,
          mcq.exp_en,
          mcq.difficulty
        );
        mcqSet.add(key);
      }

      // 5) Insert verified UPMSP PYQs (e.g., Chapter 11 for 2022-2026)
      if (pack.pyqs && pack.pyqs.length > 0) {
        const existingPyqs = existingPyqStmt.all(chapterId) as Array<{
          year: number;
          question: string;
        }>;
        const pyqSet = new Set(existingPyqs.map((p) => `${p.year}::${norm(p.question)}`));
        for (const p of pack.pyqs) {
          const key = `${p.year}::${norm(p.q_hi)}`;
          if (pyqSet.has(key)) continue;
          insertPyqStmt.run(
            p.year,
            chapterId,
            ch.title_hi,
            p.q_hi,
            p.question_type,
            p.marks,
            JSON.stringify(p.options ?? []),
            p.a_hi,
            p.exp_hi,
            p.source,
            JSON.stringify([p.year]),
            p.question_number,
            p.q_en,
            p.a_en,
            p.exp_en,
            p.is_important ?? 1
          );
          pyqSet.add(key);
        }
      }
    }
  });

  run();
}
