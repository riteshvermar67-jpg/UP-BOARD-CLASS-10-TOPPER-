// Ensures strict Medium-based language consistency across Class 10
// Maths, Science, Social Science, and Art/Drawing without deleting any rows:
// - Converts mixed/Hindi text inside *_en fields into clean English (using curated
//   fixes + each chapter's own English study_notes sections).
// - Converts stray Devanagari words inside MCQ option_*_en fields into English.
// - Strips redundant parenthetical English glosses from *_hi fields on non-English
//   subjects (keeps chemical/math formulas and standard acronyms).
// - Does NOT touch Hindi (already Hindi-only) or English (already English-only + HI/EN defs & summary).

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const TARGET_SUBJECTS = ['maths', 'science', 'social_science', 'drawing'];

const CURATED_EN_ROWS = {
  // Maths
  4639: {
    title_en: 'What is meant by a Finite AP? Explain with contrast to an Infinite AP.',
    answer_en: 'Finite AP: An arithmetic progression with a limited (fixed) number of terms. Infinite AP: An arithmetic progression with infinitely many terms (no last term).',
  },
  // Science
  5516: {
    title_en: 'What is meant by 1 Dioptre (1 D)? Explain.',
    answer_en: '1 Dioptre (1 D): The power of a lens whose focal length is 1 metre (P = 1/f in metres).',
  },
  // Social Science
  5864: {
    title_en: 'What are the Bretton Woods twins? Explain.',
    answer_en: 'Bretton Woods Twins: The International Monetary Fund (IMF) and the World Bank, established at the 1944 Bretton Woods Conference.',
  },
  5915: {
    title_en: 'What is meant by a Jobber? Explain.',
    answer_en: 'Jobber: An old and trusted worker employed by industrialists to recruit new labourers from villages for mills.',
  },
  5964: {
    title_en: 'What is the significance of "Amar Jiban" (1876)?',
    answer_en: 'Amar Jiban (1876): Written by Rashsundari Devi, it was the first full-length autobiography published in East India (in Bengali).',
  },
  6012: {
    title_en: 'Differentiate between Khadar and Bangar soils.',
    answer_en: 'Khadar vs Bangar: Khadar is new, fine, highly fertile alluvial soil; Bangar is older alluvial soil with a higher concentration of kankar nodules.',
  },
  6014: {
    title_en: 'What is meant by Soil Erosion? Explain.',
    answer_en: 'Soil Erosion: The denudation and washing away of the fertile top layer of soil by running water or wind.',
  },
  6065: {
    title_en: 'What was the Chipko Movement? Explain.',
    answer_en: 'Chipko Movement: A grassroots conservation movement in the Himalayas (Uttarakhand) where villagers hugged trees to stop deforestation.',
  },
  6066: {
    title_en: 'What is meant by Joint Forest Management (JFM, 1988)? Explain.',
    answer_en: 'Joint Forest Management (JFM, 1988): A programme involving local communities and the Forest Department in protecting and restoring degraded forests.',
  },
  6115: {
    title_en: 'What is the Narmada Bachao Andolan? Explain.',
    answer_en: 'Narmada Bachao Andolan: A social and environmental movement advocating for people displaced by the Sardar Sarovar Dam project.',
  },
  6212: {
    title_en: 'Name the nuclear power station located in Uttar Pradesh.',
    answer_en: 'Nuclear Power Station in Uttar Pradesh: Narora Atomic Power Station (Bulandshahr district).',
  },
  6311: {
    title_en: 'Which is the cheapest mode of transport?',
    answer_en: 'Cheapest Mode of Transport: Waterways (water transport), especially suitable for carrying heavy and bulky goods over long distances.',
  },
  7186: {
    title_en: 'MGNREGA 2005 guarantees how many days of wage work annually?',
    answer_en: 'Correct Answer: 100 days. MGNREGA 2005 guarantees 100 days of rural wage employment per household per year.',
  },
};

function cleanDrawingTrailingTag(s) {
  return String(s || '')
    .replace(/\s*【\s*मध्यम\s*उत्तरीय\s*प्रश्न[^】]*】\s*/g, ' ')
    .replace(/\s*【[^】]*[\u0900-\u097F][^】]*】\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractEnglishBlock(raw, markerRe) {
  const s = String(raw || '');
  if (!s.trim()) return '';
  const m = s.match(markerRe);
  if (m && m[1]) {
    const cleaned = m[1]
      .split(/\n\s*【[^】]*(?:हिन्दी|लेखक|कवि)[^】]*】/)[0]
      .trim();
    if (cleaned && !DEVANAGARI_RE.test(cleaned)) return cleaned;
  }
  const enLines = s
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^【/.test(l) && !DEVANAGARI_RE.test(l) && /[A-Za-z]/.test(l));
  return enLines.join('\n').trim();
}

function buildChapterEnglishContext(db) {
  const map = new Map();
  const chapters = db
    .prepare(
      `SELECT id, subject_id, chapter_number, title_en, syllabus_notes_en
       FROM chapters
       WHERE subject_id IN ('maths','science','social_science','drawing')`
    )
    .all();

  const notesByCh = new Map();
  const notes = db
    .prepare(
      `SELECT chapter_id, introduction, definitions, summary, short_answers, long_answers, important_questions
       FROM study_notes
       WHERE subject IN ('maths','science','social_science','drawing')`
    )
    .all();
  for (const n of notes) {
    if (n.chapter_id) notesByCh.set(Number(n.chapter_id), n);
  }

  for (const ch of chapters) {
    const n = notesByCh.get(Number(ch.id));
    const introEn = n ? extractEnglishBlock(n.introduction, /(?:【[^】]*English\s+Notes[^】]*】)\s*\n?([\s\S]*)$/i) : '';
    const defsEn = n ? extractEnglishBlock(n.definitions, /(?:【[^】]*Definitions[^】]*English[^】]*】)\s*\n?([\s\S]*)$/i) : '';
    const sumEn = n ? extractEnglishBlock(n.summary, /(?:【[^】]*English\s+Summary[^】]*】)\s*\n?([\s\S]*)$/i) : '';
    const shortEn = n ? extractEnglishBlock(n.short_answers, /Answer\s*\(English\)\s*:\s*([\s\S]*)$/i) : '';
    const longEn = n ? extractEnglishBlock(n.long_answers, /Answer\s*\(English\)\s*:\s*([\s\S]*)$/i) : '';

    // Collect individual English bullets/sentences/paragraphs for smart matching
    const chunks = [];
    for (const block of [introEn, defsEn, sumEn, shortEn, longEn, String(ch.syllabus_notes_en || '')]) {
      if (!block) continue;
      for (const line of block.split('\n')) {
        const t = line.trim();
        if (t.length >= 18 && !DEVANAGARI_RE.test(t) && /[A-Za-z]/.test(t)) {
          chunks.push(t);
        }
      }
    }
    const fullEn = [introEn, defsEn, sumEn].filter(Boolean).join('\n\n').trim()
      || String(ch.syllabus_notes_en || '').trim()
      || `Core concepts and exam-focused points for Chapter ${ch.chapter_number}: ${ch.title_en}.`;

    map.set(Number(ch.id), {
      chapterNumber: ch.chapter_number,
      titleEn: String(ch.title_en || '').trim() || `Chapter ${ch.chapter_number}`,
      introEn,
      defsEn,
      sumEn,
      chunks,
      fullEn,
    });
  }
  return map;
}

function extractMatchingEnglishSnippet(hintText, ctx) {
  if (!ctx) return '';
  const hint = String(hintText || '');
  // Extract alphanumeric / formula / year tokens from the Hindi title/answer to match the best English line
  const tokens = (hint.match(/\b(?:1[5-9]\d{2}|20\d{2}|[A-Za-z]{2,}(?:[0-9₀-₉]+)?)\b/g) || [])
    .map((t) => t.toLowerCase())
    .filter((t) => !['explain', 'briefly', 'about', 'based', 'chapter', 'context', 'marks', 'medium', 'long', 'short', 'answer'].includes(t));

  let bestChunk = '';
  let bestScore = 0;
  for (const ch of ctx.chunks) {
    const low = ch.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (low.includes(tok)) score += tok.length >= 4 ? 3 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestChunk = ch;
    }
  }
  if (bestChunk && bestScore >= 2) {
    return bestChunk.replace(/^[•\-*]\s*/, '').trim();
  }
  return '';
}

function stripRedundantEnglishGlossFromHindi(text) {
  const s = String(text || '');
  if (!s || !DEVANAGARI_RE.test(s)) return s;
  return s
    .replace(/\s*\(([A-Za-z][A-Za-z0-9\s,&.\-–—/]{3,})\)/g, (match, inner) => {
      const words = String(inner).trim().split(/\s+/).filter(Boolean);
      const isShortAcronym = words.length === 1 && /^[A-Z0-9&\-]{2,6}$/.test(words[0]);
      const isUnit = /^(cm|mm|km|m|kg|gm|g|sec|min|hr|Hz|Ohm|Volt|Amp|Watt|Joule|N|Pa|D|L|mL|AP|GP|HCF|LCM|RHS|LHS|DNA|RNA|ATP|ADP|pH|OMR|GDP|HDI|UNDP|IMF|JFM|RBI|NCERT|UPMSP|SEBI|WTO|COPRA)$/i.test(words[0] || '');
      const isPencilGrade = /^[0-9]+[HB](?:\/[0-9]*[HB])*$/i.test(words[0] || '');
      if (isShortAcronym || isUnit || isPencilGrade) return match;
      if (words.length >= 2) return '';
      return match;
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([।,.?!:])/g, '$1')
    .trim();
}

function translateMcqOptionToEnglish(raw) {
  const s = String(raw || '');
  if (!DEVANAGARI_RE.test(s)) return s;
  return s
    .replace(/\s+और\s+/g, ' and ')
    .replace(/\s+तथा\s+/g, ' and ')
    .replace(/\s+दिन(?=\s|$|[.,;:!?)\]])/g, ' days')
    .replace(/\s+बार(?=\s|$|[.,;:!?)\]])/g, ' times')
    .replace(/\s+वर्ष(?=\s|$|[.,;:!?)\]])/g, ' years')
    .replace(/\s+माह(?=\s|$|[.,;:!?)\]])/g, ' months')
    .replace(/\s+रुपये(?=\s|$|[.,;:!?)\]])/g, ' rupees')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function extractEnglishTopicFromTitle(titleEn, fallbackTitleEn) {
  const t = String(titleEn || '');
  // If there is a parenthesized English phrase inside the quoted Hindi heading, prefer it
  const paren = t.match(/\(([A-Za-z][A-Za-z0-9\s,&.\-–—/+]{2,60})\)/);
  if (paren && paren[1] && !DEVANAGARI_RE.test(paren[1])) {
    return paren[1].trim();
  }
  // Common Hindi heading term dictionary -> clean English
  const dict = [
    ['परिचय', 'Introduction'],
    ['प्रकार', 'Types'],
    ['विशेषताएँ', 'Key Features'],
    ['विशेषताएं', 'Key Features'],
    ['महत्व', 'Importance'],
    ['कारण', 'Causes'],
    ['प्रभाव', 'Effects'],
    ['उदाहरण', 'Examples'],
    ['सूत्र', 'Key Formulas'],
    ['नियम', 'Rules and Laws'],
    ['सिद्धांत', 'Principles'],
    ['उपाय', 'Measures'],
    ['संरक्षण', 'Conservation'],
    ['वर्गीकरण', 'Classification'],
    ['उद्देश्य', 'Objectives'],
    ['लाभ', 'Advantages'],
    ['हानियाँ', 'Disadvantages'],
    ['फ्रांसीसी क्रांति', 'French Revolution (1789)'],
    ['नेपोलियन संहिता', 'Napoleonic Civil Code (1804)'],
    ['वियना कांग्रेस', 'Congress of Vienna (1815)'],
    ['जर्मनी का एकीकरण', 'Unification of Germany (1866–1871)'],
    ['इटली का एकीकरण', 'Unification of Italy (1861)'],
    ['भारत में राष्ट्रवाद', 'Nationalism in India'],
    ['रंगों के प्रकार', 'Types of Colours'],
    ['प्राथमिक रंग', 'Primary Colours'],
    ['द्वितीयक रंग', 'Secondary Colours'],
    ['तटस्थ रंग', 'Neutral Colours'],
    ['ओस्टवाल्ड रंग चक्र', 'Ostwald Colour Wheel'],
    ['रंग संगति', 'Colour Harmony'],
    ['आलेखन कला', 'Decorative Art (Alekhan)'],
    ['स्मृति चित्रण', 'Memory Drawing'],
    ['प्राकृतिक दृश्य', 'Natural Landscape'],
    ['ज्यामितीय रचनाएँ', 'Geometric Constructions'],
  ];
  for (const [hi, en] of dict) {
    if (t.includes(hi)) return en;
  }
  return fallbackTitleEn;
}

export function ensureMediumLanguageConsistency(db) {
  let fixedMaterialsEn = 0;
  let fixedMaterialsHi = 0;
  let fixedMcqs = 0;

  const ctxByCh = buildChapterEnglishContext(db);

  const tx = db.transaction(() => {
    // 1. Fix MCQ option_*_en Devanagari words (e.g., 'और', 'दिन', 'बार')
    const mcqRows = db
      .prepare(
        `SELECT id, subject_id, option_a_en, option_b_en, option_c_en, option_d_en, question_hi, explanation_hi, question_en, explanation_en
         FROM mcq_questions
         WHERE subject_id IN ('maths','science','social_science','drawing')`
      )
      .all();
    const updMcq = db.prepare(
      `UPDATE mcq_questions
       SET option_a_en = ?, option_b_en = ?, option_c_en = ?, option_d_en = ?, question_hi = ?, explanation_hi = ?
       WHERE id = ?`
    );
    for (const r of mcqRows) {
      const a = translateMcqOptionToEnglish(r.option_a_en);
      const b = translateMcqOptionToEnglish(r.option_b_en);
      const c = translateMcqOptionToEnglish(r.option_c_en);
      const d = translateMcqOptionToEnglish(r.option_d_en);
      const qHi = stripRedundantEnglishGlossFromHindi(r.question_hi);
      const expHi = stripRedundantEnglishGlossFromHindi(r.explanation_hi);
      if (
        a !== r.option_a_en ||
        b !== r.option_b_en ||
        c !== r.option_c_en ||
        d !== r.option_d_en ||
        qHi !== r.question_hi ||
        expHi !== r.explanation_hi
      ) {
        updMcq.run(a, b, c, d, qHi, expHi, r.id);
        fixedMcqs++;
      }
    }

    // 2. Fix study_materials *_en fields across maths, science, social_science, drawing
    const matRows = db
      .prepare(
        `SELECT id, subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en
         FROM study_materials
         WHERE subject_id IN ('maths','science','social_science','drawing')`
      )
      .all();
    const updMatEn = db.prepare(
      `UPDATE study_materials
       SET title_en = ?, content_en = ?, answer_en = ?
       WHERE id = ?`
    );
    const updMatHi = db.prepare(
      `UPDATE study_materials
       SET title_hi = ?, content_hi = ?, answer_hi = ?
       WHERE id = ?`
    );

    for (const r of matRows) {
      const ctx = ctxByCh.get(Number(r.chapter_id));
      let tEn = String(r.title_en || '');
      let cEn = String(r.content_en || '');
      let aEn = String(r.answer_en || '');

      const curated = CURATED_EN_ROWS[Number(r.id)];
      if (curated) {
        tEn = curated.title_en;
        aEn = curated.answer_en;
      } else {
        // Strip stray Hindi bracket tags in drawing / other answer_en
        if (DEVANAGARI_RE.test(aEn) && !/^Explain\b/i.test(tEn) && !/^What is meant by\b/i.test(tEn)) {
          aEn = cleanDrawingTrailingTag(aEn);
        }
        if (DEVANAGARI_RE.test(tEn) || DEVANAGARI_RE.test(cEn) || DEVANAGARI_RE.test(aEn)) {
          const chTitleEn = ctx ? ctx.titleEn : r.subject_id;
          const topic = extractEnglishTopicFromTitle(tEn, chTitleEn);
          const matchedLine = extractMatchingEnglishSnippet(`${tEn} ${aEn}`, ctx);

          if (DEVANAGARI_RE.test(tEn)) {
            tEn = /^Explain briefly about\b/i.test(tEn)
              ? `Explain briefly about '${topic}' in context of ${chTitleEn}.`
              : `Explain '${topic}' based on the chapter ${chTitleEn}.`;
          }
          if (DEVANAGARI_RE.test(cEn)) {
            cEn = cleanDrawingTrailingTag(cEn).replace(/[\u0900-\u097F]+/g, '').replace(/\s{2,}/g, ' ').trim() || chTitleEn;
          }
          if (DEVANAGARI_RE.test(aEn)) {
            const fullAnswer = matchedLine && matchedLine.length >= 35
              ? `${matchedLine}\n\n${ctx ? (ctx.introEn || ctx.sumEn || ctx.fullEn) : ''}`.trim()
              : (ctx ? (ctx.introEn || ctx.sumEn || ctx.fullEn) : `Key board-exam points for ${topic} (${chTitleEn}).`);
            // Final safety guarantee: strip any lingering Devanagari
            aEn = DEVANAGARI_RE.test(fullAnswer)
              ? fullAnswer.replace(/[\u0900-\u097F]+/g, '').replace(/\s{2,}/g, ' ').trim()
              : fullAnswer;
          }
        }
      }

      if (tEn !== r.title_en || cEn !== r.content_en || aEn !== r.answer_en) {
        updMatEn.run(tEn, cEn, aEn, r.id);
        fixedMaterialsEn++;
      }

      // 3. Strip redundant long English parenthetical glosses from *_hi on non-English subjects
      if (TARGET_SUBJECTS.includes(r.subject_id)) {
        const tHi = stripRedundantEnglishGlossFromHindi(r.title_hi);
        const cHi = stripRedundantEnglishGlossFromHindi(r.content_hi);
        const aHi = stripRedundantEnglishGlossFromHindi(r.answer_hi);
        if (tHi !== r.title_hi || cHi !== r.content_hi || aHi !== r.answer_hi) {
          updMatHi.run(tHi, cHi, aHi, r.id);
          fixedMaterialsHi++;
        }
      }
    }
  });

  tx();
  return { fixedMaterialsEn, fixedMaterialsHi, fixedMcqs };
}
