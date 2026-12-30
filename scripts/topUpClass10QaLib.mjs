import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_BANKS_DIR = path.join(__dirname, 'qa_banks');

export const QA_TARGETS = {
  very_short_answer: 20,
  short_answer: 20,
  long_answer: 15,
};

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, ' ')
    .trim();

function splitHiEn(text, enMarker) {
  if (!text) return ['', ''];
  const s = String(text);
  const idx = s.search(enMarker);
  if (idx === -1) return [s.replace(/^【[^】]*】\s*/g, '').trim(), ''];
  return [
    s.slice(0, idx).replace(/^【[^】]*】\s*/g, '').trim(),
    s.slice(idx).replace(/^【[^】]*】\s*/g, '').trim(),
  ];
}

function parseNoteQa(text, preferredCat) {
  if (!text) return [];
  const out = [];
  const parts = String(text).split(/(?=प्रश्न\s*\d+)/g);
  for (const p of parts) {
    if (!/^प्रश्न\s*\d+/.test(p.trim())) continue;
    const mQHi = p.match(/प्रश्न\s*\d+[^:\n]*:\s*([^\n]+)/);
    const mQEn = p.match(/Q\d+\s*:\s*([^\n]+)/);
    const mAHi = p.match(/उत्तर\s*\(हिन्दी\)\s*:\s*([\s\S]*?)(?=Answer\s*\(English\)|$)/i);
    const mAEn = p.match(/Answer\s*\(English\)\s*:\s*([\s\S]*?)$/i);
    if (mQHi && mAHi) {
      const qhi = mQHi[1].trim();
      const qen = mQEn ? mQEn[1].trim() : qhi;
      const ahi = mAHi[1].trim();
      const aen = mAEn ? mAEn[1].trim() : ahi;
      if (qhi.length >= 8 && ahi.length >= 10) {
        out.push({
          preferredCat,
          q_hi: qhi,
          q_en: qen,
          a_hi: ahi,
          a_en: aen,
          content_label: 'practice',
          exam_year: null,
          verified_by: 'UP Board Syllabus (Important Practice)',
        });
      }
    }
  }
  return out;
}

function parseDefs(text) {
  if (!text) return [];
  const [hiBlock, enBlock = ''] = splitHiEn(String(text), /【\s*Important Definitions/i);
  const hiLines = hiBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[•\-*]/.test(l));
  const enLines = enBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[•\-*]/.test(l));
  return hiLines
    .map((hl, i) => {
      const clean = hl.replace(/^[•\-*]\s*/, '').trim();
      const ci = clean.indexOf(':');
      if (ci < 2) return null;
      const term = clean.slice(0, ci).trim();
      const desc = clean.slice(ci + 1).trim();
      if (desc.length < 10) return null;
      const enClean = (enLines[i] || '').replace(/^[•\-*]\s*/, '').trim();
      const eci = enClean.indexOf(':');
      const enTerm = eci > 1 ? enClean.slice(0, eci).trim() : term;
      const enDesc = eci > 1 ? enClean.slice(eci + 1).trim() : desc;
      return {
        preferredCat: 'very_short_answer',
        q_hi: `${term} से क्या तात्पर्य है? स्पष्ट कीजिए।`,
        q_en: `What is meant by ${enTerm}? Explain.`,
        a_hi: `${term}: ${desc}`,
        a_en: `${enTerm}: ${enDesc}`,
        content_label: 'practice',
        exam_year: null,
        verified_by: 'UP Board Syllabus (Important Practice)',
      };
    })
    .filter(Boolean);
}

function parseIntroFacts(text, ch) {
  if (!text) return [];
  const [hiBlock, enBlock = ''] = splitHiEn(String(text), /【\s*English Notes/i);
  const enLines = enBlock
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^【/.test(l) && !/[\u0900-\u097F]/.test(l));
  const enSummaryText = enLines.join('\n').trim();
  const out = [];
  const lines = hiBlock
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let curHead = '';
  let curBody = [];
  const flush = () => {
    const b = curBody.join(' ').trim();
    if (b.length >= 30 && curHead && curHead.length >= 3 && curHead.length <= 70) {
      if (!/^(परिचय|सरल हिन्दी नोट्स|मुख्य बिंदु)$/i.test(curHead)) {
        const cleanHead = curHead.replace(/^\d+\.\s*/, '').trim();
        const parenEn = cleanHead.match(/\(([A-Za-z][A-Za-z0-9\s,&.\-–—/]+)\)/);
        const enTopic = parenEn ? parenEn[1].trim() : ch.title_en;
        out.push({
          preferredCat: b.length > 180 ? 'long_answer' : 'short_answer',
          q_hi: `पाठ के आधार पर ‘${cleanHead}’ को स्पष्ट कीजिए।`,
          q_en: `Explain '${enTopic}' based on the chapter ${ch.title_en}.`,
          a_hi: b,
          a_en: enSummaryText || `Key points for ${enTopic} from ${ch.title_en}.`,
          content_label: 'practice',
          exam_year: null,
          verified_by: 'UP Board Syllabus (Important Practice)',
        });
      }
    }
    curBody = [];
  };
  for (const l of lines) {
    if (/^【/.test(l)) continue;
    const mSec = l.match(/^(?:\d+\.\s*)?([^:]{3,65}):\s*(.*)$/);
    if (mSec && !/^[•\-*]/.test(l)) {
      flush();
      curHead = mSec[1].trim();
      if (mSec[2] && mSec[2].trim()) curBody.push(mSec[2].trim());
    } else if (/^[•\-*]/.test(l)) {
      const clean = l.replace(/^[•\-*]\s*/, '').trim();
      const ci = clean.indexOf(':');
      if (ci >= 2 && ci <= 55 && clean.slice(ci + 1).trim().length >= 14) {
        const term = clean.slice(0, ci).trim();
        const desc = clean.slice(ci + 1).trim();
        const parenEn = term.match(/\(([A-Za-z][A-Za-z0-9\s,&.\-–—/]+)\)/);
        const enTopic = parenEn ? parenEn[1].trim() : ch.title_en;
        out.push({
          preferredCat: 'short_answer',
          q_hi: `‘${term}’ के विषय में संक्षेप में समझाइए।`,
          q_en: `Explain briefly about '${enTopic}' in context of ${ch.title_en}.`,
          a_hi: `${term}: ${desc}`,
          a_en: enSummaryText || `Key facts about ${enTopic} from ${ch.title_en}.`,
          content_label: 'practice',
          exam_year: null,
          verified_by: 'UP Board Syllabus (Important Practice)',
        });
      } else if (clean.length >= 20) {
        curBody.push(clean);
      }
    } else {
      curBody.push(l);
    }
  }
  flush();
  return out;
}

function parseExtraField(text, qHi, qEn, preferredCat) {
  const clean = String(text || '').trim();
  if (clean.length < 30) return null;
  const [hi, en] = splitHiEn(clean, /【\s*English/i);
  const aHi = hi.trim() || clean;
  const aEn = (en || aHi).trim();
  if (aHi.length < 25) return null;
  return {
    preferredCat,
    q_hi: qHi,
    q_en: qEn,
    a_hi: aHi,
    a_en: aEn,
    content_label: 'practice',
    exam_year: null,
    verified_by: 'UP Board Syllabus (Important Practice)',
  };
}

function mcqToQa(m) {
  const optMapHi = { A: m.option_a_hi, B: m.option_b_hi, C: m.option_c_hi, D: m.option_d_hi };
  const optMapEn = { A: m.option_a_en, B: m.option_b_en, C: m.option_c_en, D: m.option_d_en };
  const key = String(m.correct_option || '').trim().toUpperCase();
  const ansTextHi = (optMapHi[key] || '').trim();
  const ansTextEn = (optMapEn[key] || ansTextHi).trim();
  if (!ansTextHi || String(m.question_hi || '').trim().length < 10) return null;
  const expHi = String(m.explanation_hi || '').trim();
  const expEn = String(m.explanation_en || '').trim();
  const a_hi = expHi ? `सही उत्तर: ${ansTextHi}। ${expHi}` : `सही उत्तर: ${ansTextHi}।`;
  const a_en = expEn ? `Correct Answer: ${ansTextEn}. ${expEn}` : `Correct Answer: ${ansTextEn}.`;
  return {
    preferredCat: 'very_short_answer',
    q_hi: String(m.question_hi).trim(),
    q_en: String(m.question_en || m.question_hi).trim(),
    a_hi,
    a_en,
    content_label: 'practice',
    exam_year: null,
    verified_by: 'UP Board Syllabus (Important Practice)',
  };
}

function pyqToQa(p) {
  const qhi = String(p.question || '').trim();
  const ahi = String(p.correct_answer || '').trim();
  if (qhi.length < 8 || ahi.length < 5) return null;
  const marks = Number(p.marks || 0);
  const type = String(p.question_type || '');
  let preferredCat = 'short_answer';
  if (type === 'very_short' || marks <= 2) preferredCat = 'very_short_answer';
  else if (type === 'long' || marks >= 5) preferredCat = 'long_answer';
  const yr = Number(p.year || 0);
  const validYear = yr >= 2015 && yr <= 2026 ? yr : null;
  const expHi = String(p.explanation || '').trim();
  const a_hi = expHi && !ahi.includes(expHi) ? `${ahi}\nव्याख्या: ${expHi}` : ahi;
  const a_en = String(p.answer_en || ahi).trim();
  const expEn = String(p.explanation_en || '').trim();
  return {
    preferredCat,
    q_hi: qhi,
    q_en: String(p.question_en || qhi).trim(),
    a_hi,
    a_en: expEn && !a_en.includes(expEn) ? `${a_en}\nExplanation: ${expEn}` : a_en,
    content_label: validYear ? 'verified' : 'practice',
    exam_year: validYear,
    verified_by:
      validYear && validYear >= 2022 && validYear <= 2026
        ? 'UP Board PYQ (2022-2026)'
        : validYear
          ? 'UP Board PYQ'
          : 'UP Board Syllabus (Important Practice)',
  };
}

async function loadBanks(banksDir) {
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
    if (subj && typeof data === 'object') {
      for (const [chNum, items] of Object.entries(data)) {
        const key = `${subj}:${Number(chNum)}`;
        const arr = bankMap.get(key) || [];
        for (const row of items) {
          if (!Array.isArray(row) || row.length < 5) continue;
          const [catCode, col1, col2, col3, col4] = row;
          const [q_hi, q_en, a_hi, a_en] =
            subj === 'english' ? [col2, col1, col4, col3] : [col1, col2, col3, col4];
          const preferredCat =
            catCode === 'v' ? 'very_short_answer' : catCode === 'l' ? 'long_answer' : 'short_answer';
          arr.push({
            preferredCat,
            q_hi: String(q_hi).trim(),
            q_en: String(q_en).trim(),
            a_hi: String(a_hi).trim(),
            a_en: String(a_en).trim(),
            content_label: 'practice',
            exam_year: null,
            verified_by: 'UP Board Syllabus (Important Practice)',
          });
        }
        bankMap.set(key, arr);
      }
    }
  }
  return bankMap;
}

function chooseCategory(preferred, deficit) {
  if (deficit[preferred] > 0) return preferred;
  const fallbacks =
    preferred === 'very_short_answer'
      ? ['short_answer', 'long_answer']
      : preferred === 'long_answer'
        ? ['short_answer', 'very_short_answer']
        : ['very_short_answer', 'long_answer'];
  for (const f of fallbacks) {
    if (deficit[f] > 0) return f;
  }
  return null;
}

function fixKnownPreExistingDuplicate(db, dryRun) {
  // Maths Chapter 8 had the same sin A = 3/4 question seeded in both very_short_answer and short_answer.
  const ch8 = db
    .prepare("SELECT id FROM chapters WHERE subject_id = 'maths' AND chapter_number = 8 LIMIT 1")
    .get();
  if (!ch8) return false;

  const dupTitle = 'यदि sin A = 3/4 हो, तो cos A और tan A का मान ज्ञात कीजिए।';
  const replacementTitleHi = 'यदि cos A = 12/13 हो, तो sin A और sec A का मान ज्ञात कीजिए।';
  const replacementTitleEn = 'If cos A = 12/13, find the values of sin A and sec A.';
  const replacementAnsHi =
    'दिया है: cos A = आधार / कर्ण = 12 / 13।\n' +
    'पाइथागोरस प्रमेय से: लम्ब = √(कर्ण² − आधार²) = √(13² − 12²) = √(169 − 144) = √25 = 5।\n' +
    'अतः:\n' +
    '• sin A = लम्ब / कर्ण = 5 / 13\n' +
    '• sec A = 1 / cos A = कर्ण / आधार = 13 / 12';
  const replacementAnsEn =
    'Given: cos A = Base / Hypotenuse = 12 / 13.\n' +
    'By Pythagoras theorem: Perpendicular = √(13² − 12²) = √(169 − 144) = √25 = 5.\n' +
    'Therefore:\n' +
    '• sin A = Perpendicular / Hypotenuse = 5 / 13\n' +
    '• sec A = 1 / cos A = Hypotenuse / Base = 13 / 12';

  const vsaCopy = db
    .prepare(
      "SELECT id FROM study_materials WHERE chapter_id = ? AND category = 'very_short_answer' AND TRIM(title_hi) = ? LIMIT 1"
    )
    .get(ch8.id, dupTitle);
  const saCopy = db
    .prepare(
      "SELECT id FROM study_materials WHERE chapter_id = ? AND category = 'short_answer' AND TRIM(title_hi) = ? LIMIT 1"
    )
    .get(ch8.id, dupTitle);
  const alreadyReplaced = db
    .prepare(
      "SELECT id FROM study_materials WHERE chapter_id = ? AND LOWER(TRIM(title_hi)) = LOWER(TRIM(?)) LIMIT 1"
    )
    .get(ch8.id, replacementTitleHi);

  if (vsaCopy && saCopy && !alreadyReplaced) {
    if (!dryRun) {
      db.prepare(
        `UPDATE study_materials
         SET title_hi = ?, title_en = ?, answer_hi = ?, answer_en = ?,
             content_label = 'practice', verified_by = 'UP Board Syllabus (Important Practice)'
         WHERE id = ?`
      ).run(replacementTitleHi, replacementTitleEn, replacementAnsHi, replacementAnsEn, saCopy.id);
    }
    return true;
  }
  return false;
}

function getAuditSnapshot(db) {
  const chapters = db
    .prepare(
      'SELECT id, subject_id, chapter_number, title_hi FROM chapters ORDER BY subject_id, chapter_number'
    )
    .all();
  const statsMap = new Map(
    db
      .prepare(
        `SELECT chapter_id,
          SUM(CASE WHEN category = 'very_short_answer' THEN 1 ELSE 0 END) as vsa,
          SUM(CASE WHEN category = 'short_answer' THEN 1 ELSE 0 END) as sa,
          SUM(CASE WHEN category = 'long_answer' THEN 1 ELSE 0 END) as la
         FROM study_materials
         WHERE COALESCE(published, 1) = 1
         GROUP BY chapter_id`
      )
      .all()
      .map((r) => [r.chapter_id, r])
  );

  let deficitChapters = 0;
  let mathsCh1 = null;
  for (const ch of chapters) {
    const s = statsMap.get(ch.id) || { vsa: 0, sa: 0, la: 0 };
    if (
      s.vsa < QA_TARGETS.very_short_answer ||
      s.sa < QA_TARGETS.short_answer ||
      s.la < QA_TARGETS.long_answer
    ) {
      deficitChapters++;
    }
    if (ch.subject_id === 'maths' && ch.chapter_number === 1) {
      mathsCh1 = { id: ch.id, title_hi: ch.title_hi, vsa: s.vsa, sa: s.sa, la: s.la };
    }
  }

  const dupQ = db
    .prepare(
      `SELECT COUNT(*) as n FROM (
         SELECT chapter_id, LOWER(TRIM(title_hi)) as q, COUNT(*) as c
         FROM study_materials
         WHERE category IN ('very_short_answer','short_answer','long_answer','important_qa')
         GROUP BY chapter_id, LOWER(TRIM(title_hi))
         HAVING c > 1
       )`
    )
    .get().n;

  const blankA = db
    .prepare(
      `SELECT COUNT(*) as n FROM study_materials
       WHERE category IN ('very_short_answer','short_answer','long_answer')
       AND TRIM(COALESCE(answer_hi, '')) = ''`
    )
    .get().n;

  return { totalChapters: chapters.length, deficitChapters, dupQ, blankA, mathsCh1 };
}

export async function ensureClass10QaCounts(db, options = {}) {
  const {
    dryRun = false,
    banksDir = DEFAULT_BANKS_DIR,
    logger = console,
    verbose = false,
  } = options;

  const fixedCh8Dup = fixKnownPreExistingDuplicate(db, dryRun);
  const before = getAuditSnapshot(db);

  if (before.deficitChapters === 0) {
    if (fixedCh8Dup && logger) {
      logger.log('[QA Auto-Seed] Fixed Maths Ch 8 duplicate Q&A.');
    }
    if (verbose && logger) {
      logger.log('[QA Auto-Seed] All chapters already complete:', before);
    }
    return {
      skipped: true,
      inserted: 0,
      fixedCh8Dup,
      unresolvedCount: 0,
      audit: before,
      perSubjectSummary: {},
    };
  }

  const banks = await loadBanks(banksDir);
  // Process Maths Chapter 1 first, then all remaining chapters cleanly in order.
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
    "SELECT id, category, title_hi, answer_hi FROM study_materials WHERE chapter_id = ? AND category IN ('very_short_answer','short_answer','long_answer','important_qa')"
  );
  const pyqStmt = db.prepare(
    "SELECT * FROM pyq_questions WHERE chapter_id = ? AND question_type != 'mcq' ORDER BY year DESC, id ASC"
  );
  const noteStmt = db.prepare('SELECT * FROM study_notes WHERE chapter_id = ? LIMIT 1');
  const mcqStmt = db.prepare('SELECT * FROM mcq_questions WHERE chapter_id = ? ORDER BY id ASC');

  const toInsert = [];
  const unresolved = [];
  const perSubjectSummary = {};

  for (const ch of chapters) {
    const existingRows = existingStmt.all(ch.id);
    const seenQ = new Set();
    const seenA = new Set();
    const counts = { very_short_answer: 0, short_answer: 0, long_answer: 0 };

    for (const r of existingRows) {
      seenQ.add(norm(r.title_hi));
      if (r.answer_hi && norm(r.answer_hi).length > 10) seenA.add(norm(r.answer_hi));
      if (r.category in counts) counts[r.category]++;
    }

    const deficit = {
      very_short_answer: Math.max(0, QA_TARGETS.very_short_answer - counts.very_short_answer),
      short_answer: Math.max(0, QA_TARGETS.short_answer - counts.short_answer),
      long_answer: Math.max(0, QA_TARGETS.long_answer - counts.long_answer),
    };

    if (
      deficit.very_short_answer === 0 &&
      deficit.short_answer === 0 &&
      deficit.long_answer === 0
    ) {
      if (!perSubjectSummary[ch.subject_id]) {
        perSubjectSummary[ch.subject_id] = { chs: 0, added: 0, remV: 0, remS: 0, remL: 0, fullChs: 0 };
      }
      perSubjectSummary[ch.subject_id].chs++;
      perSubjectSummary[ch.subject_id].fullChs++;
      continue;
    }

    const note = noteStmt.get(ch.id) || {};
    const bankItems = banks.get(`${ch.subject_id}:${ch.chapter_number}`) || [];

    const candidates = [
      ...pyqStmt.all(ch.id).map(pyqToQa).filter(Boolean),
      ...bankItems,
      ...parseNoteQa(note.long_answers, 'long_answer'),
      ...parseNoteQa(note.short_answers, 'very_short_answer'),
      ...parseNoteQa(note.important_questions, 'short_answer'),
      ...parseDefs(note.definitions),
      ...parseIntroFacts(note.introduction, ch),
      parseExtraField(
        note.maths_solutions,
        `अध्याय ‘${ch.title_hi}’ के प्रमुख सूत्र एवं हल विधि उदाहरण सहित स्पष्ट कीजिए।`,
        `Explain the key formulas and worked solution steps of '${ch.title_en}' with examples.`,
        'long_answer'
      ),
      parseExtraField(
        note.science_formulas,
        `अध्याय ‘${ch.title_hi}’ में प्रयुक्त सभी प्रमुख सूत्र एवं रासायनिक समीकरण लिखिए।`,
        `Write all major formulas and chemical equations used in '${ch.title_en}'.`,
        'short_answer'
      ),
      parseExtraField(
        note.science_diagrams,
        `अध्याय ‘${ch.title_hi}’ के मुख्य नामांकित चित्र/आरेख की मुख्य विशेषताओं का वर्णन कीजिए।`,
        `Describe the main labelled diagram/illustration features in '${ch.title_en}'.`,
        'long_answer'
      ),
      parseExtraField(
        note.summary,
        `अध्याय ‘${ch.title_hi}’ का संपूर्ण सारांश और बोर्ड परीक्षा की दृष्टि से मुख्य शिक्षा लिखिए।`,
        `Write a complete summary and key UP Board exam takeaways of '${ch.title_en}'.`,
        'long_answer'
      ),
      ...mcqStmt.all(ch.id).map(mcqToQa).filter(Boolean),
    ].filter(Boolean);

    const deferred = [];
    let added = 0;

    const tryAdd = (cand, cat) => {
      if (deficit[cat] <= 0) return false;
      const nq = norm(cand.q_hi);
      const na = norm(cand.a_hi);
      if (nq.length < 6 || na.length < 6 || nq === na) return false;
      if (seenQ.has(nq) || seenA.has(na)) return false;
      seenQ.add(nq);
      seenA.add(na);
      deficit[cat]--;
      added++;
      const catHintHi =
        cat === 'very_short_answer'
          ? `लघु उत्तरीय (2 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`
          : cat === 'short_answer'
            ? `मध्यम उत्तरीय (3 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`
            : `दीर्घ उत्तरीय (5 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`;
      const catHintEn =
        cat === 'very_short_answer'
          ? `Short Answer (2 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`
          : cat === 'short_answer'
            ? `Medium Answer (3 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`
            : `Long Answer (5 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`;

      toInsert.push([
        ch.subject_id,
        ch.id,
        cat,
        cand.content_label,
        cand.q_hi,
        cand.q_en,
        catHintHi,
        catHintEn,
        cand.a_hi,
        cand.a_en,
        cand.exam_year,
        ch.chapter_number === 1 ? 0 : 1,
        cand.verified_by,
      ]);
      return true;
    };

    for (const c of candidates) {
      if (deficit[c.preferredCat] > 0) {
        tryAdd(c, c.preferredCat);
      } else {
        deferred.push(c);
      }
    }

    for (const c of deferred) {
      const cat = chooseCategory(c.preferredCat, deficit);
      if (!cat) break;
      tryAdd(c, cat);
    }

    const remTotal = deficit.very_short_answer + deficit.short_answer + deficit.long_answer;
    if (!perSubjectSummary[ch.subject_id]) {
      perSubjectSummary[ch.subject_id] = { chs: 0, added: 0, remV: 0, remS: 0, remL: 0, fullChs: 0 };
    }
    const s = perSubjectSummary[ch.subject_id];
    s.chs++;
    s.added += added;
    s.remV += deficit.very_short_answer;
    s.remS += deficit.short_answer;
    s.remL += deficit.long_answer;
    if (remTotal === 0) s.fullChs++;
    else {
      unresolved.push({
        sub: ch.subject_id,
        ch: ch.chapter_number,
        id: ch.id,
        v: deficit.very_short_answer,
        s: deficit.short_answer,
        l: deficit.long_answer,
        title: ch.title_hi,
      });
    }
  }

  if (!dryRun && toInsert.length > 0) {
    const insertStmt = db.prepare(`
      INSERT INTO study_materials (
        subject_id, chapter_id, category, content_label,
        title_hi, title_en, content_hi, content_en,
        answer_hi, answer_en, exam_year,
        pdf_filename, pdf_original_name, is_premium,
        verified_by, published
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, 1)
    `);
    const tx = db.transaction((rows) => {
      for (const r of rows) insertStmt.run(...r);
    });
    tx(toInsert);
  }

  const after = dryRun ? before : getAuditSnapshot(db);
  if (logger) {
    logger.log(
      `[QA Auto-Seed] ${dryRun ? 'DRY-RUN' : 'APPLIED'}: inserted=${toInsert.length}, fixedCh8Dup=${fixedCh8Dup}, unresolved=${unresolved.length}, mathsCh1=${JSON.stringify(after.mathsCh1)}, deficitChapters=${after.deficitChapters}/${after.totalChapters}, dupQ=${after.dupQ}, blankA=${after.blankA}`
    );
  }

  return {
    skipped: false,
    inserted: toInsert.length,
    fixedCh8Dup,
    unresolvedCount: unresolved.length,
    unresolved,
    audit: after,
    perSubjectSummary,
  };
}
