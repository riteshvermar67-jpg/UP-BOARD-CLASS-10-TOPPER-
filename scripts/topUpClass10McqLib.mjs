import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_BANKS_DIR = path.join(__dirname, 'mcq_banks');

export const MCQ_TARGETS = {
  easy: 5,
  medium: 10,
  hard: 5,
};
export const MCQ_TOTAL_TARGET = 20;

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, ' ')
    .trim();

const VALID_OPTS = new Set(['A', 'B', 'C', 'D']);
const DIFF_ORDER = ['easy', 'medium', 'hard'];

function normalizeDifficulty(d) {
  const s = String(d || 'medium').trim().toLowerCase();
  return s === 'easy' || s === 'hard' ? s : 'medium';
}

function fixKnownDuplicateHindiMcqs(db, dryRun) {
  // Replace 4 pre-existing duplicate Hindi MCQs in-place so zero count is lost and dupMcq === 0.
  const fixes = [
    {
      id: 670,
      chNum: 10,
      dupContains: 'रसखान का वास्तविक नाम',
      row: [
        'medium',
        'रसखान के काव्य की प्रमुख भाषा कौन-सी थी?',
        'Which was the main poetic language of Raskhan?',
        ['अवधी', 'ब्रजभाषा', 'खड़ी बोली', 'बुंदेली'],
        ['Awadhi', 'Braj Bhasha', 'Khadi Boli', 'Bundeli'],
        'B',
        'रसखान ने अपने सभी सवैये और कवित्त मधुर ब्रजभाषा में रचे थे।',
        'Raskhan composed all his Savaiyas and Kavittas in sweet Braj Bhasha.',
      ],
    },
    {
      id: 718,
      chNum: 19,
      dupContains: 'केदारनाथ सिंह का जन्म किस जिले',
      row: [
        'medium',
        'केदारनाथ सिंह को किस रचना पर साहित्य अकादमी पुरस्कार प्राप्त हुआ था?',
        'For which work did Kedarnath Singh receive the Sahitya Akademi Award?',
        ['अकाल में सारस', 'अभी बिल्कुल अभी', 'ज़मीन पक रही है', 'यहाँ से देखो'],
        ['Akaal Mein Saras', 'Abhi Bilkul Abhi', 'Zameen Pak Rahi Hai', 'Yahan Se Dekho'],
        'A',
        'केदारनाथ सिंह को उनके काव्य-संग्रह "अकाल में सारस" के लिए साहित्य अकादमी पुरस्कार मिला।',
        'Kedarnath Singh received the Sahitya Akademi Award for his poetry collection "Akaal Mein Saras".',
      ],
    },
    {
      id: 725,
      chNum: 21,
      dupContains: 'वाराणसी नगरी किस नदी के तट',
      row: [
        'medium',
        'वाराणसी पाठ के अनुसार संपूर्ण विश्व में किस भाषा के अध्ययन के लिए लोग यहाँ आते हैं?',
        'According to the Varanasi lesson, people come from around the world to study which language?',
        ['पाली', 'प्राकृत', 'संस्कृत', 'अपभ्रंश'],
        ['Pali', 'Prakrit', 'Sanskrit', 'Apabhramsha'],
        'C',
        'प्राचीन काल से वाराणसी में संस्कृत वाङ्मय और भारतीय दर्शन के अध्ययन के लिए विद्वान आते रहे हैं।',
        'Since ancient times scholars have come to Varanasi to study Sanskrit literature and Indian philosophy.',
      ],
    },
    {
      id: 746,
      chNum: 25,
      dupContains: 'चन्द्रशेखर ने अपने पिता का नाम',
      row: [
        'medium',
        'न्यायाधीश के समक्ष चन्द्रशेखर ने अपना निवास स्थान क्या बताया था?',
        'What did Chandrashekhar state as his residence before the judge?',
        ['वाराणसी', 'कारागारः (जेल)', 'प्रयागराज', 'अयोध्या'],
        ['Varanasi', 'Prison (Karagarah)', 'Prayagraj', 'Ayodhya'],
        'B',
        'निर्भीक देशभक्त चन्द्रशेखर ने अपना नाम "आज़ाद", पिता का नाम "स्वतंत्र" और निवास स्थान "कारागारः" बताया था।',
        'Fearless patriot Chandrashekhar gave his name as "Azad", father as "Swatantra", and home as "Prison".',
      ],
    },
  ];

  let fixed = 0;
  for (const fx of fixes) {
    const existing = db
      .prepare('SELECT id, chapter_id, question_hi FROM mcq_questions WHERE id = ?')
      .get(fx.id);
    if (!existing || !String(existing.question_hi || '').includes(fx.dupContains)) continue;
    const already = db
      .prepare(
        'SELECT id FROM mcq_questions WHERE chapter_id = ? AND LOWER(TRIM(question_hi)) = LOWER(TRIM(?)) LIMIT 1'
      )
      .get(existing.chapter_id, fx.row[1]);
    if (already) continue;
    if (!dryRun) {
      const [diff, qHi, qEn, oHi, oEn, correct, eHi, eEn] = fx.row;
      db.prepare(
        `UPDATE mcq_questions
         SET difficulty = ?, question_hi = ?, question_en = ?,
             option_a_hi = ?, option_b_hi = ?, option_c_hi = ?, option_d_hi = ?,
             option_a_en = ?, option_b_en = ?, option_c_en = ?, option_d_en = ?,
             correct_option = ?, explanation_hi = ?, explanation_en = ?,
             content_label = 'practice'
         WHERE id = ?`
      ).run(
        diff,
        qHi,
        qEn,
        oHi[0],
        oHi[1],
        oHi[2],
        oHi[3],
        oEn[0],
        oEn[1],
        oEn[2],
        oEn[3],
        correct,
        eHi,
        eEn,
        fx.id
      );
    }
    fixed++;
  }
  return fixed;
}

async function loadMcqBanks(banksDir) {
  const bankMap = new Map();
  if (!fs.existsSync(banksDir)) return bankMap;
  const files = fs
    .readdirSync(banksDir)
    .filter((f) => f.endsWith('.mjs') || f.endsWith('.js'))
    .sort();
  for (const file of files) {
    const mod = await import(pathToFileURL(path.join(banksDir, file)).href);
    const data = mod.default || mod.BANK || {};
    const subj = mod.SUBJECT;
    if (!subj || typeof data !== 'object') continue;
    for (const [chNum, items] of Object.entries(data)) {
      const key = `${subj}:${Number(chNum)}`;
      const arr = bankMap.get(key) || [];
      for (const row of items) {
        if (!Array.isArray(row) || row.length < 7) continue;
        // [diff, q_hi, q_en, opts_hi, opts_en, correct, exp_hi, exp_en]
        const [diffRaw, qHi, qEn, optsHi, optsEn, correctRaw, expHi, expEn] = row;
        if (!Array.isArray(optsHi) || optsHi.length !== 4) continue;
        const correct = String(correctRaw || '').trim().toUpperCase();
        if (!VALID_OPTS.has(correct)) continue;
        const oHi = optsHi.map((x) => String(x).trim());
        const oEn =
          Array.isArray(optsEn) && optsEn.length === 4
            ? optsEn.map((x, idx) => String(x ?? oHi[idx]).trim() || oHi[idx])
            : [...oHi];
        const q_hi = String(qHi || '').trim();
        const q_en = String(qEn || q_hi).trim() || q_hi;
        const explanation_hi = String(expHi || '').trim();
        const explanation_en = String(expEn || explanation_hi).trim() || explanation_hi;
        if (!q_hi || !explanation_hi || oHi.some((x) => !x)) continue;
        arr.push({
          difficulty: normalizeDifficulty(diffRaw),
          q_hi,
          q_en,
          oHi,
          oEn,
          correct,
          explanation_hi,
          explanation_en,
        });
      }
      bankMap.set(key, arr);
    }
  }
  return bankMap;
}

function getMcqAudit(db) {
  const chapters = db
    .prepare(
      'SELECT id, subject_id, chapter_number, title_hi FROM chapters ORDER BY subject_id, chapter_number'
    )
    .all();
  const statsMap = new Map(
    db
      .prepare(
        `SELECT chapter_id,
          COUNT(*) as total,
          SUM(CASE WHEN LOWER(COALESCE(difficulty,'medium')) = 'easy' THEN 1 ELSE 0 END) as easy,
          SUM(CASE WHEN LOWER(COALESCE(difficulty,'medium')) = 'medium' THEN 1 ELSE 0 END) as medium,
          SUM(CASE WHEN LOWER(COALESCE(difficulty,'medium')) = 'hard' THEN 1 ELSE 0 END) as hard
         FROM mcq_questions
         WHERE COALESCE(published, 1) = 1
         GROUP BY chapter_id`
      )
      .all()
      .map((r) => [r.chapter_id, r])
  );

  let under20 = 0;
  let diffMismatchUnder20 = 0;
  let mathsCh1 = null;
  for (const ch of chapters) {
    const s = statsMap.get(ch.id) || { total: 0, easy: 0, medium: 0, hard: 0 };
    if (s.total < MCQ_TOTAL_TARGET) {
      under20++;
    } else if (
      s.total === MCQ_TOTAL_TARGET &&
      (s.easy < MCQ_TARGETS.easy || s.medium < MCQ_TARGETS.medium || s.hard < MCQ_TARGETS.hard)
    ) {
      diffMismatchUnder20++;
    }
    if (ch.subject_id === 'maths' && ch.chapter_number === 1) {
      mathsCh1 = { id: ch.id, title_hi: ch.title_hi, ...s };
    }
  }

  const dupMcq = db
    .prepare(
      `SELECT COUNT(*) as n FROM (
         SELECT chapter_id, LOWER(TRIM(question_hi)) as q, COUNT(*) as c
         FROM mcq_questions
         GROUP BY chapter_id, LOWER(TRIM(question_hi))
         HAVING c > 1
       )`
    )
    .get().n;

  const blankExp = db
    .prepare(
      "SELECT COUNT(*) as n FROM mcq_questions WHERE TRIM(COALESCE(explanation_hi,'')) = ''"
    )
    .get().n;

  const totalMcqs = db
    .prepare('SELECT COUNT(*) as n FROM mcq_questions WHERE COALESCE(published, 1) = 1')
    .get().n;

  return {
    totalChapters: chapters.length,
    under20,
    diffMismatchUnder20,
    dupMcq,
    blankExp,
    totalMcqs,
    mathsCh1,
  };
}

function chooseDiff(preferred, deficit) {
  if (deficit[preferred] > 0) return preferred;
  const fallbacks =
    preferred === 'easy'
      ? ['medium', 'hard']
      : preferred === 'hard'
        ? ['medium', 'easy']
        : ['easy', 'hard'];
  for (const f of fallbacks) {
    if (deficit[f] > 0) return f;
  }
  return null;
}

export async function ensureClass10McqCounts(db, options = {}) {
  const {
    dryRun = false,
    banksDir = DEFAULT_BANKS_DIR,
    logger = console,
    verbose = false,
  } = options;

  const fixedDups = fixKnownDuplicateHindiMcqs(db, dryRun);
  const before = getMcqAudit(db);

  if (before.under20 === 0) {
    if (fixedDups && logger) {
      logger.log(`[MCQ Auto-Seed] Fixed ${fixedDups} pre-existing Hindi duplicate MCQs.`);
    }
    if (verbose && logger) {
      logger.log('[MCQ Auto-Seed] All chapters already have >= 20 MCQs:', before);
    }
    return {
      skipped: true,
      inserted: 0,
      fixedDups,
      unresolvedCount: 0,
      unresolved: [],
      audit: before,
      perSubjectSummary: {},
    };
  }

  const banks = await loadMcqBanks(banksDir);
  // Process Maths Chapter 1 first, then all remaining chapters in order.
  const chapters = db
    .prepare(
      `SELECT id, subject_id, chapter_number, title_hi, title_en
       FROM chapters
       ORDER BY
         CASE WHEN subject_id = 'maths' AND chapter_number = 1 THEN 0 ELSE 1 END ASC,
         subject_id ASC,
         chapter_number ASC`
    )
    .all();

  const existingStmt = db.prepare(
    'SELECT id, difficulty, question_hi FROM mcq_questions WHERE chapter_id = ?'
  );

  const toInsert = [];
  const unresolved = [];
  const perSubjectSummary = {};

  for (const ch of chapters) {
    const existingRows = existingStmt.all(ch.id);
    const seenQ = new Set();
    const counts = { easy: 0, medium: 0, hard: 0 };

    for (const r of existingRows) {
      seenQ.add(norm(r.question_hi));
      counts[normalizeDifficulty(r.difficulty)]++;
    }

    const existingTotal = existingRows.length;
    if (!perSubjectSummary[ch.subject_id]) {
      perSubjectSummary[ch.subject_id] = { chs: 0, added: 0, rem: 0, fullChs: 0 };
    }
    const subSum = perSubjectSummary[ch.subject_id];
    subSum.chs++;

    // Keep chapters that already have >= 20 valid MCQs completely intact (Rule #5).
    if (existingTotal >= MCQ_TOTAL_TARGET) {
      subSum.fullChs++;
      continue;
    }

    const needTotal = MCQ_TOTAL_TARGET - existingTotal;
    // Target 5 easy / 10 medium / 5 hard; cap total added strictly to needTotal so final = 20.
    const deficit = {
      easy: Math.max(0, MCQ_TARGETS.easy - counts.easy),
      medium: Math.max(0, MCQ_TARGETS.medium - counts.medium),
      hard: Math.max(0, MCQ_TARGETS.hard - counts.hard),
    };
    let sumDef = deficit.easy + deficit.medium + deficit.hard;
    // If existing chapter already had excess in one bucket (e.g. drawing ch 7 has 10 easy),
    // trim deficits from medium -> easy -> hard? No: preserve remaining hard/medium first,
    // trim from whichever deficit exceeds what's left, keeping total added === needTotal.
    while (sumDef > needTotal) {
      if (deficit.medium > 0) deficit.medium--;
      else if (deficit.easy > 0) deficit.easy--;
      else if (deficit.hard > 0) deficit.hard--;
      sumDef--;
    }
    while (sumDef < needTotal) {
      deficit.medium++;
      sumDef++;
    }

    const bankItems = banks.get(`${ch.subject_id}:${ch.chapter_number}`) || [];
    const deferred = [];
    let added = 0;

    const tryAdd = (cand, diff) => {
      if (deficit[diff] <= 0) return false;
      const nq = norm(cand.q_hi);
      if (nq.length < 4 || seenQ.has(nq)) return false;
      seenQ.add(nq);
      deficit[diff]--;
      added++;
      toInsert.push([
        ch.subject_id,
        ch.id,
        'practice',
        cand.q_hi,
        cand.q_en,
        cand.oHi[0],
        cand.oHi[1],
        cand.oHi[2],
        cand.oHi[3],
        cand.oEn[0],
        cand.oEn[1],
        cand.oEn[2],
        cand.oEn[3],
        cand.correct,
        cand.explanation_hi,
        cand.explanation_en,
        ch.chapter_number === 1 ? 0 : 1,
        1,
        diff,
      ]);
      return true;
    };

    // First pass: exact difficulty match
    for (const c of bankItems) {
      if (deficit[c.difficulty] > 0) {
        tryAdd(c, c.difficulty);
      } else {
        deferred.push(c);
      }
    }

    // Second pass: closest difficulty fallback so chapter reaches exactly 20 unique MCQs
    for (const c of deferred) {
      const diff = chooseDiff(c.difficulty, deficit);
      if (!diff) break;
      tryAdd(c, diff);
    }

    const rem = DIFF_ORDER.reduce((acc, k) => acc + deficit[k], 0);
    subSum.added += added;
    subSum.rem += rem;
    if (rem === 0) subSum.fullChs++;
    else {
      unresolved.push({
        sub: ch.subject_id,
        ch: ch.chapter_number,
        id: ch.id,
        e: deficit.easy,
        m: deficit.medium,
        h: deficit.hard,
        rem,
        title: ch.title_hi,
      });
    }
  }

  if (!dryRun && toInsert.length > 0) {
    const insertStmt = db.prepare(`
      INSERT INTO mcq_questions (
        subject_id, chapter_id, content_label,
        question_hi, question_en,
        option_a_hi, option_b_hi, option_c_hi, option_d_hi,
        option_a_en, option_b_en, option_c_en, option_d_en,
        correct_option, explanation_hi, explanation_en,
        is_premium, is_mock_eligible, difficulty, published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const tx = db.transaction((rows) => {
      for (const r of rows) insertStmt.run(...r);
    });
    tx(toInsert);
  }

  const after = dryRun ? before : getMcqAudit(db);
  if (logger) {
    logger.log(
      `[MCQ Auto-Seed] ${dryRun ? 'DRY-RUN' : 'APPLIED'}: inserted=${toInsert.length}, fixedDups=${fixedDups}, unresolved=${unresolved.length}, mathsCh1=${JSON.stringify(after.mathsCh1)}, under20=${after.under20}/${after.totalChapters}, dupMcq=${after.dupMcq}, blankExp=${after.blankExp}`
    );
  }

  return {
    skipped: false,
    inserted: toInsert.length,
    fixedDups,
    unresolvedCount: unresolved.length,
    unresolved,
    audit: after,
    perSubjectSummary,
  };
}
