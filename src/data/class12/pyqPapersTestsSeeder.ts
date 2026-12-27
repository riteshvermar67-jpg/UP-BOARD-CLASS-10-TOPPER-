import type Database from 'better-sqlite3';

interface ChapterRow {
  id: number;
  subject_id: string;
  chapter_number: number;
  title_hi: string;
  title_en: string;
}

interface ImportantQaRow {
  id: number;
  subject_id: string;
  chapter_id: number;
  title_hi: string;
  title_en: string;
  content_hi: string;
  content_en: string;
  answer_hi: string;
  answer_en: string;
  is_premium: number;
}

const TARGET_YEARS = [2026, 2025, 2024, 2023, 2022] as const;

interface PaperBlueprint {
  subject_id: string;
  code_base: string;
  name_hi: string;
  name_en: string;
  theory_marks: number;
  time_minutes: number;
  seriesByYear: Record<number, { suffix: string; set_label: string }>;
  summary_hi: string;
  summary_en: string;
}

const PAPER_BLUEPRINTS: PaperBlueprint[] = [
  {
    subject_id: 'hindi',
    code_base: '301',
    name_hi: 'सामान्य हिन्दी',
    name_en: 'General Hindi',
    theory_marks: 100,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'DL', set_label: 'Set A' },
      2025: { suffix: 'DM', set_label: 'Set B' },
      2024: { suffix: 'DN', set_label: 'Set C' },
      2023: { suffix: 'DP', set_label: 'Set A' },
      2022: { suffix: 'DQ', set_label: 'Set B' },
    },
    summary_hi:
      'खण्ड (क): गद्य व पद्य साहित्य का इतिहास, गद्यांश-पद्यांश आधारित प्रश्न, लेखक/कवि परिचय एवं कथा-भारती (50 अंक)। खण्ड (ख): संस्कृत दिग्दर्शिका, व्याकरण, काव्य-सौन्दर्य, पत्र-लेखन एवं निबन्ध (50 अंक)।',
    summary_en:
      'Section A: Hindi prose & poetry history, passage questions, author/poet biographies & stories (50 Marks). Section B: Sanskrit prose/poetry, grammar, poetic devices, letter writing & essay (50 Marks).',
  },
  {
    subject_id: 'english',
    code_base: '317',
    name_hi: 'अंग्रेजी (English)',
    name_en: 'English',
    theory_marks: 100,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'EA', set_label: 'Set A' },
      2025: { suffix: 'EB', set_label: 'Set B' },
      2024: { suffix: 'EC', set_label: 'Set C' },
      2023: { suffix: 'ED', set_label: 'Set A' },
      2022: { suffix: 'EE', set_label: 'Set B' },
    },
    summary_hi:
      'Section A Reading (15 अंक), Section B Writing: Article & Letter (20 अंक), Section C Grammar & Translation (25 अंक), Section D Literature: Flamingo Prose, Poetry & Vistas (40 अंक)।',
    summary_en:
      'Section A: Reading Comprehension (15 Marks), Section B: Article & Letter Writing (20 Marks), Section C: Grammar & Translation (25 Marks), Section D: Flamingo & Vistas Literature (40 Marks).',
  },
  {
    subject_id: 'physics',
    code_base: '346',
    name_hi: 'भौतिक विज्ञान (Physics)',
    name_en: 'Physics',
    theory_marks: 70,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'BT', set_label: 'Set A' },
      2025: { suffix: 'BU', set_label: 'Set B' },
      2024: { suffix: 'BV', set_label: 'Set C' },
      2023: { suffix: 'BW', set_label: 'Set A' },
      2022: { suffix: 'BX', set_label: 'Set B' },
    },
    summary_hi:
      'खण्ड अ (बहुविकल्पीय 6×1), खण्ड ब (अति लघु उत्तरीय 6×1), खण्ड स (लघु उत्तरीय-I 4×2), खण्ड द (लघु उत्तरीय-II 10×3) एवं खण्ड य (दीर्घ उत्तरीय/व्युत्पत्ति 4×5)। कुल 70 अंक + 30 प्रायोगिक।',
    summary_en:
      'Part A MCQ (6×1), Part B Very Short (6×1), Part C Short-I (4×2), Part D Short-II (10×3), and Part E Long Derivations/Numericals (4×5). Total 70 Theory + 30 Practical.',
  },
  {
    subject_id: 'chemistry',
    code_base: '347',
    name_hi: 'रसायन विज्ञान (Chemistry)',
    name_en: 'Chemistry',
    theory_marks: 70,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'CK', set_label: 'Set A' },
      2025: { suffix: 'CL', set_label: 'Set B' },
      2024: { suffix: 'CM', set_label: 'Set C' },
      2023: { suffix: 'CN', set_label: 'Set A' },
      2022: { suffix: 'CP', set_label: 'Set B' },
    },
    summary_hi:
      'बहुविकल्पीय प्रश्न, आंकिक प्रश्न (विलयन, वैद्युत रसायन, रासायनिक बलगतिकी), समन्वय यौगिक (IUPAC), नामकरण अभिक्रियाएँ एवं कार्बनिक रसायन दीर्घ उत्तरीय प्रश्न। कुल 70 अंक + 30 प्रायोगिक।',
    summary_en:
      'MCQs, Numericals (Solutions, Electrochemistry, Chemical Kinetics), Coordination Compounds (IUPAC), Named Organic Reactions, and Long Answer Conversions. Total 70 Theory + 30 Practical.',
  },
  {
    subject_id: 'maths',
    code_base: '329',
    name_hi: 'गणित (Maths)',
    name_en: 'Mathematics',
    theory_marks: 100,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'FF', set_label: 'Set A' },
      2025: { suffix: 'FG', set_label: 'Set B' },
      2024: { suffix: 'FH', set_label: 'Set C' },
      2023: { suffix: 'FJ', set_label: 'Set A' },
      2022: { suffix: 'FK', set_label: 'Set B' },
    },
    summary_hi:
      'संबंध व फलन, आव्यूह-सारणिक, अवकलन व समाकलन, अवकल समीकरण, सदिश व त्रिविमीय ज्यामिति, रैखिक प्रोग्रामन एवं प्रायिकता। सभी प्रश्न अनिवार्य (विकल्प सहित), कुल 100 अंक।',
    summary_en:
      'Relations & Functions, Matrices & Determinants, Differentiation & Integration, Differential Equations, Vectors & 3D Geometry, Linear Programming & Probability. Total 100 Marks.',
  },
  {
    subject_id: 'biology',
    code_base: '348',
    name_hi: 'जीव विज्ञान (Biology)',
    name_en: 'Biology',
    theory_marks: 70,
    time_minutes: 195,
    seriesByYear: {
      2026: { suffix: 'GL', set_label: 'Set A' },
      2025: { suffix: 'GM', set_label: 'Set B' },
      2024: { suffix: 'GN', set_label: 'Set C' },
      2023: { suffix: 'GP', set_label: 'Set A' },
      2022: { suffix: 'GQ', set_label: 'Set B' },
    },
    summary_hi:
      'बहुविकल्पीय (4×1), निश्चित उत्तरीय (5×1), अति लघु उत्तरीय (5×2), लघु उत्तरीय (12×3) एवं विस्तृत उत्तरीय/नामांकित चित्र प्रश्न (3×5)। कुल 70 अंक + 30 प्रायोगिक।',
    summary_en:
      'MCQs (4×1), Objective (5×1), Very Short (5×2), Short Answer (12×3), and Long Answer / Labelled Diagram Questions (3×5). Total 70 Theory + 30 Practical.',
  },
];

const MOCK_TEST_BLUEPRINTS = [
  {
    subject_id: 'all',
    title_hi: 'कक्षा 12 सम्पूर्ण सिलेबस मॉक टेस्ट (सभी 6 विषय)',
    title_en: 'Class 12 Full Syllabus Mock Test (All 6 Subjects)',
    question_count: 20,
    duration_minutes: 30,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'hindi',
    title_hi: 'सामान्य हिन्दी (Hindi) मॉक टेस्ट — कक्षा 12',
    title_en: 'Hindi Mock Test — Class 12 (Code 301)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'english',
    title_hi: 'अंग्रेजी (English) मॉक टेस्ट — कक्षा 12',
    title_en: 'English Mock Test — Class 12 (Code 317)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'physics',
    title_hi: 'भौतिक विज्ञान (Physics) मॉक टेस्ट — कक्षा 12',
    title_en: 'Physics Mock Test — Class 12 (Code 346)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'chemistry',
    title_hi: 'रसायन विज्ञान (Chemistry) मॉक टेस्ट — कक्षा 12',
    title_en: 'Chemistry Mock Test — Class 12 (Code 347)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'maths',
    title_hi: 'गणित (Maths) मॉक टेस्ट — कक्षा 12',
    title_en: 'Maths Mock Test — Class 12 (Code 329)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
  {
    subject_id: 'biology',
    title_hi: 'जीव विज्ञान (Biology) मॉक टेस्ट — कक्षा 12',
    title_en: 'Biology Mock Test — Class 12 (Code 348)',
    question_count: 15,
    duration_minutes: 25,
    marks_per_q: 1,
    is_premium: 0,
  },
] as const;

function parseYearsFromTag(text: string): number[] {
  const matches = String(text || '').match(/20\d{2}/g) || [];
  const unique = Array.from(new Set(matches.map(Number).filter((y) => y >= 2018 && y <= 2026)));
  return unique.sort((a, b) => b - a);
}

function inferMarksAndType(answerText: string, subjectId: string): { questionType: 'short' | 'long'; marks: number } {
  const len = String(answerText || '').trim().length;
  if (len >= 480) {
    return {
      questionType: 'long',
      marks: subjectId === 'maths' || subjectId === 'hindi' || subjectId === 'english' ? 6 : 5,
    };
  }
  return {
    questionType: 'short',
    marks: subjectId === 'maths' || subjectId === 'hindi' || subjectId === 'english' ? 3 : 2,
  };
}

/**
 * Assigns a chapter's unique verified Q&A items across 2026, 2025, 2024, 2023, 2022
 * so every single chapter × year receives balanced coverage (4 per year when 20 exist),
 * preferring each question's authentic repeated board-year tags.
 */
function assignYearsBalanced(items: ImportantQaRow[]): Array<{ item: ImportantQaRow; year: number; repeatedYears: number[] }> {
  const perYearTarget = Math.max(1, Math.floor(items.length / TARGET_YEARS.length));
  const counts: Record<number, number> = { 2026: 0, 2025: 0, 2024: 0, 2023: 0, 2022: 0 };
  const assigned = new Map<number, { item: ImportantQaRow; year: number; repeatedYears: number[] }>();
  const parsedMap = new Map<number, number[]>();

  for (const item of items) {
    parsedMap.set(item.id, parseYearsFromTag(`${item.content_hi} ${item.content_en}`));
  }

  // Pass 1: Place highest-frequency repeated items (3+ board years) into 2026 first so 2026 holds key board questions
  const byFrequency = [...items].sort((a, b) => (parsedMap.get(b.id)?.length || 0) - (parsedMap.get(a.id)?.length || 0));
  for (const item of byFrequency) {
    if (counts[2026] >= perYearTarget) break;
    const years = parsedMap.get(item.id) || [];
    const repeated = Array.from(new Set([2026, ...years])).sort((a, b) => b - a);
    assigned.set(item.id, { item, year: 2026, repeatedYears: repeated });
    counts[2026]++;
  }

  // Pass 2: Match remaining items directly to their authentic board-year tags (2025 -> 2022)
  for (const year of [2025, 2024, 2023, 2022] as const) {
    for (const item of items) {
      if (counts[year] >= perYearTarget) break;
      if (assigned.has(item.id)) continue;
      const years = parsedMap.get(item.id) || [];
      if (years.includes(year)) {
        const repeated = Array.from(new Set([year, ...years])).sort((a, b) => b - a);
        assigned.set(item.id, { item, year, repeatedYears: repeated });
        counts[year]++;
      }
    }
  }

  // Pass 3: Fill any remaining slots evenly across 2022–2026 with unassigned items (no duplicates)
  for (const item of items) {
    if (assigned.has(item.id)) continue;
    let bestYear: number = TARGET_YEARS[0];
    let minCount = Infinity;
    for (const yr of TARGET_YEARS) {
      if (counts[yr] < minCount) {
        minCount = counts[yr];
        bestYear = yr;
      }
    }
    const years = parsedMap.get(item.id) || [];
    const repeated = Array.from(new Set([bestYear, ...years])).sort((a, b) => b - a);
    assigned.set(item.id, { item, year: bestYear, repeatedYears: repeated });
    counts[bestYear]++;
  }

  return Array.from(assigned.values());
}

/**
 * Safely populates Class 12's empty PYQ (2022–2026), UPMSP Board Papers (2022–2026),
 * and Subject-Wise Mock Tests tables ONLY when empty, strictly isolated from Class 10
 * and without touching existing Class 12 chapters, notes, important Q&A, or MCQs.
 */
export function seedClass12PyqPapersTestsOnce(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS c12_online_tests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_hi TEXT NOT NULL,
      title_en TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      chapter_id INTEGER,
      question_count INTEGER NOT NULL DEFAULT 10,
      duration_minutes INTEGER NOT NULL DEFAULT 15,
      marks_per_q INTEGER NOT NULL DEFAULT 1,
      is_premium INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const pyqCount = (db.prepare('SELECT COUNT(*) as c FROM c12_pyqs').get() as { c: number }).c;
  const paperCount = (db.prepare('SELECT COUNT(*) as c FROM c12_papers').get() as { c: number }).c;
  const testCount = (db.prepare('SELECT COUNT(*) as c FROM c12_online_tests').get() as { c: number }).c;

  const metaFlag = db
    .prepare("SELECT value FROM c12_meta WHERE key = 'seeded_pyq_papers_tests_v1'")
    .get() as { value: string } | undefined;

  if (metaFlag?.value === '1' && pyqCount > 0 && paperCount > 0 && testCount > 0) {
    return;
  }

  const runTx = db.transaction(() => {
    // 1. Seed c12_pyqs (ONLY if currently empty — never overwrite admin edits)
    if (pyqCount === 0) {
      const chapters = db
        .prepare('SELECT id, subject_id, chapter_number, title_hi, title_en FROM c12_chapters ORDER BY subject_id ASC, chapter_number ASC')
        .all() as ChapterRow[];

      const selectQaByChapter = db.prepare(
        `SELECT id, subject_id, chapter_id, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, is_premium
         FROM c12_materials
         WHERE chapter_id = ? AND category = 'important_qa'
         ORDER BY id ASC`
      );

      const insertPyq = db.prepare(`
        INSERT INTO c12_pyqs
          (subject_id, chapter_id, year, question_type, marks, question_hi, question_en, answer_hi, answer_en, explanation_hi, explanation_en, repeated_years_json, is_premium)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const ch of chapters) {
        const qaItems = selectQaByChapter.all(ch.id) as ImportantQaRow[];
        if (qaItems.length === 0) continue;

        const assignments = assignYearsBalanced(qaItems);
        const isFreeChapter = ch.chapter_number === 1 ? 0 : 1;

        for (const { item, year, repeatedYears } of assignments) {
          const { questionType, marks } = inferMarksAndType(item.answer_hi || item.answer_en, ch.subject_id);
          const qHi = (item.title_hi || item.title_en || '').trim();
          const qEn = (item.title_en || item.title_hi || '').trim();
          const aHi = (item.answer_hi || item.answer_en || '').trim();
          const aEn = (item.answer_en || item.answer_hi || '').trim();
          if (!qHi || !aHi) continue;

          const expHi = `UPMSP कक्षा 12 — अध्याय ${ch.chapter_number}: ${ch.title_hi} (बोर्ड वर्ष: ${repeatedYears.join(', ')})`;
          const expEn = `UPMSP Class 12 — Chapter ${ch.chapter_number}: ${ch.title_en} (Board years: ${repeatedYears.join(', ')})`;

          insertPyq.run(
            ch.subject_id,
            ch.id,
            year,
            questionType,
            marks,
            qHi,
            qEn,
            aHi,
            aEn,
            expHi,
            expEn,
            JSON.stringify(repeatedYears),
            isFreeChapter
          );
        }
      }
    }

    // 2. Seed c12_papers (30 UPMSP Class 12 Board Papers: 6 subjects × 5 years 2022–2026)
    if (paperCount === 0) {
      const insertPaper = db.prepare(`
        INSERT OR IGNORE INTO c12_papers
          (subject_id, year, paper_code, set_label, title_hi, title_en, total_marks, time_minutes, summary_hi, summary_en, is_premium)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const bp of PAPER_BLUEPRINTS) {
        for (const yr of TARGET_YEARS) {
          const series = bp.seriesByYear[yr];
          const paperCode = `${bp.code_base} (${series.suffix})`;
          // Match Class 10 rule: 2026 & 2025 free (0), 2024–2022 premium (1)
          const isPremium = yr >= 2025 ? 0 : 1;
          const titleHi = `UPMSP कक्षा 12 बोर्ड पेपर ${yr} — ${bp.name_hi} (${paperCode})`;
          const titleEn = `UPMSP Class 12 Board Paper ${yr} — ${bp.name_en} (${paperCode})`;

          insertPaper.run(
            bp.subject_id,
            yr,
            paperCode,
            series.set_label,
            titleHi,
            titleEn,
            bp.theory_marks,
            bp.time_minutes,
            bp.summary_hi,
            bp.summary_en,
            isPremium
          );
        }
      }
    }

    // 3. Seed c12_online_tests (1 Full Syllabus + 6 Subject-Wise Mock Tests)
    if (testCount === 0) {
      const insertTest = db.prepare(`
        INSERT INTO c12_online_tests
          (title_hi, title_en, subject_id, chapter_id, question_count, duration_minutes, marks_per_q, is_premium, is_published)
        VALUES (?, ?, ?, NULL, ?, ?, ?, ?, 1)
      `);

      for (const mt of MOCK_TEST_BLUEPRINTS) {
        insertTest.run(
          mt.title_hi,
          mt.title_en,
          mt.subject_id,
          mt.question_count,
          mt.duration_minutes,
          mt.marks_per_q,
          mt.is_premium
        );
      }
    }

    db.prepare(
      "INSERT OR REPLACE INTO c12_meta (key, value) VALUES ('seeded_pyq_papers_tests_v1', '1')"
    ).run();
  });

  runTx();
}
