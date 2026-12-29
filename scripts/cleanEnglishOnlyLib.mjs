const DEVANAGARI_RE = /[\u0900-\u097F]/;
const hasHindi = (s) => DEVANAGARI_RE.test(String(s || ''));

// Accurate English replacements for the 32 fallback rows generated earlier from Hindi intro bullets.
// Keyed by exact match on `${chapterNumber}::${titleSnippet}` (stable across fresh DB reseeds, independent of row ID).
const SPECIAL_ENGLISH_QA_MAP = [
  {
    ch: 3,
    match: 'भाग 1 — His First Flight',
    q: 'Explain Part 1 — "His First Flight" by Liam O’Flaherty.',
    a: 'A young seagull is terrified to fly even though his siblings have already taken wing. His parents leave him hungry on the ledge for a day, and when his mother holds a piece of fish just out of reach, desperate hunger compels him to dive. His wings spread naturally, turning terror into triumph as he flies over the sea and lands beside his family.',
  },
  {
    ch: 3,
    match: 'भाग 2 — The Black Aeroplane',
    q: 'Explain Part 2 — "The Black Aeroplane" by Frederick Forsyth.',
    a: 'A pilot flying his old Dakota DS 088 from France to England enters massive storm clouds and loses his compass, radio, and nearly all fuel. Suddenly, a mysterious black aeroplane without lights appears and guides him safely down to a runway. When the pilot asks the control tower about the other plane, the officer replies that no other aircraft was on radar that night.',
  },
  {
    ch: 4,
    match: 'Mr. Keesing',
    q: 'Who was Mr. Keesing in "From the Diary of Anne Frank"?',
    a: 'Mr. Keesing was Anne Frank’s strict mathematics teacher who grew annoyed by her talking in class and assigned her extra essays as a gentle punishment. Anne’s witty poem about a father swan and three ducklings finally made him laugh and appreciate her spirit.',
  },
  {
    ch: 4,
    match: 'तीन निबंध',
    q: 'What were the three essays assigned to Anne Frank by Mr. Keesing?',
    a: 'The three essays were: (1) A Chatterbox, (2) An Incorrigible Chatterbox, and (3) Quack, Quack, Quack, Said Mistress Chatterbox (which Anne wrote as a humorous poem).',
  },
  {
    ch: 5,
    match: 'Second Flush',
    q: 'What is meant by the "Second Flush" period in Assam tea gardens?',
    a: 'The Second Flush lasts from May to July and yields Assam’s finest quality tea leaves.',
  },
  {
    ch: 5,
    match: 'A Baker from Goa',
    q: 'Describe "A Baker from Goa" by Lucio Rodrigues.',
    a: 'Lucio Rodrigues recalls the Portuguese-era village baker ("pader") of Goa, whose musical bamboo thud ("jhang-jhang") woke the children each morning. Bakers wore a knee-length frock called the kabai, kept accounts in pencil on the wall, and baked essential breads like bol and bolinhas for every festival, wedding, and meal.',
  },
  {
    ch: 5,
    match: 'Coorg',
    q: 'Describe "Coorg" (Kodagu) by Lokesh Abrol.',
    a: 'Coorg is Karnataka’s smallest district, nestled between Mysore and Mangalore like a piece of heaven. Famous for evergreen rainforests, coffee plantations, spices, and the river Kaveri, its fiercely proud people (Kodavus) trace Greek or Arabic ancestry and contribute many brave soldiers to the Indian Army, including General Cariappa.',
  },
  {
    ch: 5,
    match: 'Tea from Assam',
    q: 'Describe "Tea from Assam" by Arup Kumar Datta.',
    a: 'Rajvir visits his friend Pranjol’s father’s tea estate (Dhekiabari) in Assam during the Second Flush season. Over 80 crore cups of tea are drunk worldwide every day. Rajvir shares two famous legends about tea’s origin—the Chinese emperor whose boiling water caught tea leaves, and Bodhidharma’s eyelids growing into tea plants.',
  },
  {
    ch: 6,
    match: 'Mijbil की वैज्ञानिक जाति',
    q: 'What is the scientific name of Mijbil’s otter species?',
    a: 'Lutrogale perspicillata maxwelli (commonly known as Maxwell’s otter).',
  },
  {
    ch: 7,
    match: 'किराया',
    q: 'What were the fare, distance, and travel time for Valli’s bus ride?',
    a: 'The fare was 30 paise one way (60 paise round trip), the distance to town was 6 miles, and the journey took 45 minutes each way.',
  },
  {
    ch: 8,
    match: 'मुख्य उपमाएँ',
    q: 'What are the two main metaphors used by Gautama Buddha to explain mortality?',
    a: 'Ripe fruits (which are always in danger of falling) and earthen vessels (made by a potter, which must eventually break)—both symbolize the impermanence and inevitability of death.',
  },
  {
    ch: 8,
    match: 'किसा गौतमी का प्रसंग',
    q: 'Explain the episode of Kisa Gotami in "The Sermon at Benares".',
    a: 'Grief-stricken after losing her only son, Kisa Gotami begs Gautama Buddha to revive him. Buddha asks her to bring a handful of mustard seeds from a house where no one has ever died. Visiting house after house, she realizes death is universal and learns that sorrow cannot restore the dead; true peace comes from accepting mortality.',
  },
  {
    ch: 9,
    match: 'झगड़े के 2 मुद्दे',
    q: 'What were the two issues over which Lomov and Natalya quarrelled in "The Proposal"?',
    a: 'They argued over (1) the ownership of Oxen Meadows (a piece of land), and (2) which hunting dog was superior—Lomov’s Guess (bought for 125 roubles) or Natalya’s Squeezer (85 roubles).',
  },
  {
    ch: 14,
    match: 'Devices',
    q: 'What key poetic devices are used in "The Ball Poem"?',
    a: 'Symbolism (the ball represents childhood and cherished possessions), Alliteration ("buys a ball back"), and Repetition ("Balls, balls will be lost always").',
  },
  {
    ch: 15,
    match: 'Devices',
    q: 'What key poetic devices are used in "Amanda!"?',
    a: 'Allusion (Mermaid, Rapunzel, Orphan), Metaphor ("Silence is golden"), and Anaphora ("Don’t bite... Don’t hunch...").',
  },
  {
    ch: 17,
    match: 'Haunches',
    q: 'What does the word "haunches" mean in the poem "Fog"?',
    a: 'Sitting with knees bent and weight resting on the hind legs, just like a crouching cat.',
  },
  {
    ch: 20,
    match: 'शीर्षक की विडम्बना',
    q: 'What is the irony in the title "A Triumph of Surgery"?',
    a: 'No actual surgical operation was performed on Tricki; he recovered completely through a disciplined diet, plenty of water, and natural exercise with other dogs.',
  },
  {
    ch: 22,
    match: 'मुख्य शिक्षा',
    q: 'What is the central lesson of "The Midnight Visitor"?',
    a: 'Calm presence of mind and quick wit are far more powerful than physical strength or weapons.',
  },
  {
    ch: 23,
    match: 'कहावत पर व्यंग्य',
    q: 'Which proverb is used ironically in "A Question of Trust"?',
    a: '"Honour among thieves" — Horace Danby grows angry whenever anyone mentions it, especially because a fellow thief (the clever lady in red) outsmarted and betrayed him.',
  },
  {
    ch: 24,
    match: 'मुख्य संदेश',
    q: 'What is the main message of "Footprints Without Feet"?',
    a: 'The misuse of scientific discovery for selfish or unlawful purposes harms both society and the scientist himself.',
  },
  {
    ch: 26,
    match: 'प्रमुख आँकड़े',
    q: 'Mention the key financial figures in "The Necklace".',
    a: 'The new party dress cost 400 francs; the replacement diamond necklace cost 36,000 francs (forcing ten years of hard labour and poverty); yet the original borrowed necklace was fake and worth at most 500 francs.',
  },
  {
    ch: 27,
    match: 'मुख्य संदेश',
    q: 'What is the central message of "Bholi"?',
    a: 'Education and a caring teacher can transform a neglected, timid girl into a confident, self-respecting woman capable of standing up against social evils like dowry.',
  },
  {
    ch: 28,
    match: 'पृथ्वी को बचाने वाली पुस्तक',
    q: 'Which book saved the Earth from the Martian invasion in "The Book That Saved the Earth"?',
    a: '"Mother Goose", a book of English nursery rhymes—especially the rhyme "Humpty Dumpty", which frightened Think-Tank into believing Earthlings planned to capture him.',
  },
  {
    ch: 29,
    match: 'Inference',
    q: 'What is meant by "inference" in Reading Comprehension?',
    a: 'Drawing a logical conclusion based on clues and facts stated in the passage rather than copying a direct line.',
  },
  {
    ch: 29,
    match: 'Section A',
    q: 'What is covered in Section A (Reading Comprehension) of the UP Board Class 10 English paper?',
    a: 'Section A tests Reading Comprehension through unseen passages, carrying 10 assured marks (3 objective OMR questions + 7 descriptive questions).',
  },
  {
    ch: 29,
    match: 'अपठित गद्यांश',
    q: 'Explain the 5-step strategy for solving an Unseen Passage.',
    a: '1. Read all questions first to identify keywords. 2. Skim the passage carefully to grasp its main idea. 3. Locate the exact sentences matching each question. 4. Write brief, accurate answers in your own words without copying blindly. 5. Check vocabulary, synonym/antonym, and title answers against the passage context.',
  },
  {
    ch: 30,
    match: 'Formal Sign-off',
    q: 'Which formal sign-off phrases are used in UP Board letters and applications?',
    a: 'Use "Yours obediently" when writing to a Principal, and "Yours faithfully" or "Yours sincerely" when writing to an Editor or official authority.',
  },
  {
    ch: 30,
    match: 'Article बनाम Report',
    q: 'What is the key difference between an Article and a Report?',
    a: 'An Article expresses opinions or information mostly in the Present Tense, whereas a Report describes an event that has already taken place using the Past Tense.',
  },
  {
    ch: 30,
    match: 'Section B',
    q: 'What is included in Section B (Writing Skills) of the UP Board Class 10 English paper?',
    a: 'Section B carries 10 marks: a Letter or Application (4 marks) plus a Descriptive Paragraph, Article, or Report (6 marks).',
  },
  {
    ch: 30,
    match: 'Formal Application Format',
    q: 'Write the correct format for a Formal Application to the Principal or an official.',
    a: 'To, The Principal, (School Name, City) -> Date -> Subject (concise one line) -> Salutation (Respected Sir/Madam,) -> Body (polite, clear reason & request in 2–3 short paragraphs) -> Complimentary close (Yours obediently / faithfully,) -> X.Y.Z. (avoid real name or roll number in board exams).',
  },
  {
    ch: 30,
    match: 'Informal Letter Format',
    q: 'Write the correct format for an Informal Letter to a parent, sibling, or friend.',
    a: 'Sender’s Address (Examination Hall, City) -> Date -> Salutation (Dear Father / Dear Friend,) -> Body (warm opening, main message, polite closing) -> Subscription (Yours affectionately / Yours sincerely,) -> X.Y.Z.',
  },
  {
    ch: 30,
    match: 'Descriptive Paragraph / Article / Report',
    q: 'Write the standard format for a Descriptive Paragraph, Article, or Report (80–100 words).',
    a: 'Centred Title -> Byline ("By X.Y.Z." for Article/Report) -> Introduction (topic and context) -> Main Body (key facts, causes/effects, or event details) -> Conclusion (balanced summary, suggestion, or takeaway). Keep tense consistent throughout.',
  },
  {
    ch: 31,
    match: 'golden rules for Hindi-to-English translation',
    q: 'Write a concise list of golden rules for Hindi-to-English translation in board exams.',
    a: '1. Identify the correct tense from the verb ending before translating. 2. Use English Subject + Verb + Object word order instead of Hindi word order. 3. Check subject-verb agreement carefully. 4. Use accurate prepositions and articles (a / an / the). 5. Maintain a consistent tense throughout the entire passage.',
  },
  {
    ch: 31,
    match: "Explain briefly about 'Prepositions'",
    q: 'Explain the correct use of common Prepositions in English Grammar.',
    a: 'on (days/dates), in (months/years/large cities/inside a space), at (exact time/small places), since (specific point of time), for (duration of time), into (motion entering inside), between (two persons/things), among (more than two persons/things).',
  },
  {
    ch: 31,
    match: "Explain briefly about 'Reordering क्रम'",
    q: 'Write the standard word order for Sentence Reordering in English Grammar.',
    a: 'Subject + Helping Verb + Main Verb + Object + Place + Time.',
  },
  {
    ch: 31,
    match: "Explain 'Section C'",
    q: 'What is covered in Section C (English Grammar & Translation) of the UP Board Class 10 paper?',
    a: 'Section C carries 15 marks in total (5 objective OMR questions + 10 descriptive marks), covering Parts of Speech, Tenses, Prepositions, Sentence Reordering, Direct & Indirect Speech, Active & Passive Voice, Punctuation, and Hindi-to-English Translation.',
  },
  {
    ch: 31,
    match: "Explain briefly about 'Interrogative'",
    q: 'Explain how Interrogative sentences are changed from Direct to Indirect Speech.',
    a: 'Change "said to" into "asked". Use "if/whether" as the conjunction for yes/no questions (or keep the Wh-word for Wh-questions), remove the question mark, and convert the remaining sentence into Assertive (Subject + Verb) order.',
  },
  {
    ch: 31,
    match: "Explain 'Direct & Indirect Speech",
    q: 'Explain the main tense and time-word change rules for Direct & Indirect Speech (2 Marks).',
    a: 'When the Reporting Verb is in the Past Tense (said / said to), tenses shift back: Present Indefinite -> Past Indefinite; Present Continuous -> Past Continuous; Past Indefinite -> Past Perfect; will -> would; can -> could. Time words change: now -> then; today -> that day; tomorrow -> the next day. Universal truths (e.g., "The sun rises in the east") do not change tense.',
  },
];

function extractEnglishIntro(text) {
  const s = String(text || '');
  const idx = s.search(/【\s*Easy English Notes\s*】|【\s*English Notes\s*】/i);
  if (idx === -1) return s.trim();
  const body = s.slice(idx).replace(/^【[^】]*】\s*/g, '').trim();
  return `【 Easy English Notes 】\n${body}`;
}

function extractEnglishQaBlocks(text, headerLabel) {
  const s = String(text || '');
  if (!s.trim()) return '';
  const blocks = s.split(/\n?─{3,}\n?/);
  const out = [];
  let qIndex = 1;

  for (const blk of blocks) {
    const trimmed = blk.trim();
    if (!trimmed) continue;

    // Match English question line (Q1: ... or Q.1: ...)
    const mQEn = trimmed.match(/(?:^|\n)\s*Q\s*\d+\s*(?:\([^)\n]*\))?\s*:\s*([^\n]+)/i);
    // Match English answer block
    const mAEn = trimmed.match(/Answer\s*\(English\)\s*:\s*([\s\S]*?)$/i);

    if (mQEn && mAEn) {
      const q = mQEn[1].trim();
      const a = mAEn[1].trim();
      if (q && a) {
        out.push(`Q${qIndex}: ${q}\nAnswer: ${a}`);
        qIndex++;
        continue;
      }
    }

    // Fallback: already pure English block without Devanagari
    if (!hasHindi(trimmed)) {
      const cleaned = trimmed.replace(/^【[^】]*】\s*/g, '').trim();
      if (cleaned) {
        out.push(cleaned);
        qIndex++;
      }
    }
  }

  if (out.length === 0) return s;
  return `${headerLabel}\n\n${out.join('\n\n────────────────────────\n\n')}`;
}

function cleanEnglishOption(opt) {
  let s = String(opt || '').trim();
  if (!hasHindi(s)) {
    // Also collapse accidental exact duplicates like "(G.L. Fuentes) (G.L. Fuentes)" -> "G.L. Fuentes"
    const mDup = s.match(/^([^(]+?)\s*\(\s*\1\s*\)$/i);
    return mDup ? mDup[1].trim() : s;
  }
  // Extract last balanced parenthetical group containing English (e.g. "मक्का (Corn) (Corn)" -> "Corn")
  const parenMatches = [...s.matchAll(/\(([^()]*[A-Za-z][^()]*)\)/g)];
  if (parenMatches.length > 0) {
    const candidate = parenMatches[parenMatches.length - 1][1].trim();
    if (!hasHindi(candidate)) return candidate;
  }
  // Try splitting on " / "
  const slashParts = s.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean);
  for (let i = slashParts.length - 1; i >= 0; i--) {
    if (!hasHindi(slashParts[i])) return slashParts[i];
  }
  return s.replace(/[\u0900-\u097F]+/g, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim() || s;
}

function cleanEnglishMcqsJson(rawJson) {
  let arr;
  try {
    arr = JSON.parse(rawJson || '[]');
  } catch {
    return rawJson || '[]';
  }
  if (!Array.isArray(arr)) return rawJson || '[]';

  const cleaned = arr.map((item) => {
    let q = String(item?.question || '').trim();
    if (hasHindi(q)) {
      const parts = q.split(/\s+\/\s+/);
      const enPart = parts.find((p) => p.trim() && !hasHindi(p));
      if (enPart) q = enPart.trim();
      else if (parts.length > 1) q = parts[parts.length - 1].trim();
    }

    const opts = Array.isArray(item?.options)
      ? item.options.map((o) => cleanEnglishOption(o))
      : [];

    let exp = String(item?.explanation || '').trim();
    if (hasHindi(exp)) {
      const lines = exp.split('\n').map((l) => l.trim()).filter(Boolean);
      const enLine = [...lines].reverse().find((l) => !hasHindi(l));
      if (enLine) exp = enLine;
      else {
        const pipeParts = exp.split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
        const enPipe = [...pipeParts].reverse().find((p) => !hasHindi(p));
        if (enPipe) exp = enPipe;
      }
    }

    return {
      ...item,
      question: q,
      options: opts,
      explanation: exp,
    };
  });

  return JSON.stringify(cleaned);
}

function normalizeTextForMatch(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickEnglishSide(hiVal, enVal) {
  const hi = String(hiVal || '').trim();
  const en = String(enVal || '').trim();
  if (en && !hasHindi(en)) return en;
  if (hi && !hasHindi(hi)) return hi;
  return null;
}

export function ensureEnglishOnlyChapters(db, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const logger = options.logger || console;

  const chRows = db
    .prepare(
      `SELECT id, chapter_number, title_hi, title_en, unit_hi, unit_en, syllabus_notes_hi, syllabus_notes_en
       FROM chapters
       WHERE subject_id = 'english'
       ORDER BY chapter_number ASC`
    )
    .all();

  const chById = new Map(chRows.map((c) => [c.id, c]));
  let chaptersUpdated = 0;
  let notesUpdated = 0;
  let materialsUpdated = 0;
  let mcqsUpdated = 0;
  let testQsUpdated = 0;

  // Build English intro summary/author helper map per chapter from study_notes
  const noteRows = db
    .prepare("SELECT * FROM study_notes WHERE subject = 'english' ORDER BY chapter_id ASC, id ASC")
    .all();
  const enIntroByChapterId = new Map();
  for (const n of noteRows) {
    const cleanIntro = extractEnglishIntro(n.introduction || '');
    const body = cleanIntro.replace(/^【[^】]*】\s*/g, '').trim();
    const lines = body.split('\n').map((l) => l.trim()).filter(Boolean);
    const authorLine = lines[0] || '';
    const summaryText = lines.slice(1).join('\n').trim() || body;
    enIntroByChapterId.set(n.chapter_id, { authorLine, summaryText, full: body });
  }

  const runTx = db.transaction(() => {
    // 1. Chapters table (31 English chapters): titles, units, syllabus notes -> pure English
    const updChapter = db.prepare(
      `UPDATE chapters
       SET title_hi = ?, unit_hi = ?, syllabus_notes_hi = ?
       WHERE id = ?`
    );
    for (const ch of chRows) {
      const nextTitleHi = ch.title_en && !hasHindi(ch.title_en) ? ch.title_en : ch.title_hi;
      const nextUnitHi = ch.unit_en && !hasHindi(ch.unit_en) ? ch.unit_en : ch.unit_hi;
      const nextSylHi =
        ch.syllabus_notes_en && !hasHindi(ch.syllabus_notes_en)
          ? ch.syllabus_notes_en
          : ch.syllabus_notes_hi;
      if (
        nextTitleHi !== ch.title_hi ||
        nextUnitHi !== ch.unit_hi ||
        nextSylHi !== ch.syllabus_notes_hi
      ) {
        if (!dryRun) updChapter.run(nextTitleHi, nextUnitHi, nextSylHi, ch.id);
        chaptersUpdated++;
      }
    }

    // 2. study_notes (31 English chapters):
    //    - chapter, title, introduction, short_answers, long_answers, important_questions, mcqs_json -> English ONLY
    //    - definitions & summary -> KEEP Hindi FIRST, then English underneath!
    const updNote = db.prepare(
      `UPDATE study_notes
       SET chapter = ?, title = ?, introduction = ?, short_answers = ?, long_answers = ?,
           important_questions = ?, mcqs_json = ?, updated_at = datetime('now')
       WHERE id = ?`
    );
    for (const n of noteRows) {
      const ch = chById.get(n.chapter_id);
      const chNum = ch?.chapter_number || 0;
      const chTitleEn = String(ch?.title_en || n.title || '').trim();
      const nextChapterLabel = chNum ? `Chapter ${chNum}: ${chTitleEn}` : chTitleEn;
      const nextTitle = nextChapterLabel;
      const nextIntro = extractEnglishIntro(n.introduction);
      const nextShort = extractEnglishQaBlocks(
        n.short_answers,
        '【 2 Marks — Short Answer Questions 】'
      );
      const nextLong = extractEnglishQaBlocks(
        n.long_answers,
        '【 5 Marks — Long Answer Questions 】'
      );
      const nextImp = extractEnglishQaBlocks(
        n.important_questions,
        '【 Important Board Exam Questions 】'
      );
      const nextMcqsJson = cleanEnglishMcqsJson(n.mcqs_json);

      if (
        nextChapterLabel !== n.chapter ||
        nextTitle !== n.title ||
        nextIntro !== n.introduction ||
        nextShort !== n.short_answers ||
        nextLong !== n.long_answers ||
        nextImp !== n.important_questions ||
        nextMcqsJson !== n.mcqs_json
      ) {
        if (!dryRun) {
          updNote.run(
            nextChapterLabel,
            nextTitle,
            nextIntro,
            nextShort,
            nextLong,
            nextImp,
            nextMcqsJson,
            n.id
          );
        }
        notesUpdated++;
      }
    }

    // 3. study_materials (English): Notes + ALL Q&A categories -> English ONLY
    //    (Handles swapped english_*.mjs bank rows, normal rows, and the 32 Hindi-intro fallbacks.)
    const matRows = db
      .prepare(
        `SELECT id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en
         FROM study_materials
         WHERE subject_id = 'english'`
      )
      .all();

    const updMat = db.prepare(
      `UPDATE study_materials
       SET title_hi = ?, title_en = ?, content_hi = ?, content_en = ?, answer_hi = ?, answer_en = ?
       WHERE id = ?`
    );

    for (const m of matRows) {
      const ch = chById.get(m.chapter_id);
      const chNum = ch?.chapter_number || 0;
      const chTitleEn = String(ch?.title_en || 'this chapter').trim();
      const introInfo = enIntroByChapterId.get(m.chapter_id);

      let nextTitleHi = m.title_hi || '';
      let nextTitleEn = m.title_en || '';
      let nextContentHi = m.content_hi || '';
      let nextContentEn = m.content_en || '';
      let nextAnswerHi = m.answer_hi || '';
      let nextAnswerEn = m.answer_en || '';

      if (m.category === 'note') {
        const enTitle = pickEnglishSide(m.title_hi, m.title_en);
        const enContent = pickEnglishSide(m.content_hi, m.content_en);
        if (enTitle) {
          nextTitleHi = enTitle;
          nextTitleEn = enTitle;
        }
        if (enContent) {
          nextContentHi = enContent;
          nextContentEn = enContent;
        }
      } else {
        // Check special map first for the 32 Hindi-intro fallback items (Ch 3–30)
        const special = SPECIAL_ENGLISH_QA_MAP.find(
          (item) => item.ch === chNum && String(m.title_en || '').includes(item.match)
        );
        if (special) {
          nextTitleHi = special.q;
          nextTitleEn = special.q;
          nextContentHi = special.q;
          nextContentEn = special.q;
          nextAnswerHi = special.a;
          nextAnswerEn = special.a;
        } else if (
          chNum !== 31 &&
          /Explain '(लेखक|लेखिका|कवि|कवयित्री)'/.test(String(m.title_en || '')) &&
          introInfo?.authorLine
        ) {
          const isPoem = /(कवि|कवयित्री)/.test(String(m.title_en || ''));
          const q = isPoem
            ? `Who is the poet of "${chTitleEn}"? Write a short note.`
            : `Who is the author of "${chTitleEn}"? Write a short note.`;
          nextTitleHi = q;
          nextTitleEn = q;
          nextContentHi = q;
          nextContentEn = q;
          nextAnswerHi = introInfo.authorLine;
          nextAnswerEn = introInfo.authorLine;
        } else if (
          chNum !== 31 &&
          /Explain 'सरल हिन्दी सार'/.test(String(m.title_en || '')) &&
          introInfo?.summaryText
        ) {
          const q = `Summarize the chapter "${chTitleEn}" in simple English.`;
          nextTitleHi = q;
          nextTitleEn = q;
          nextContentHi = q;
          nextContentEn = q;
          nextAnswerHi = introInfo.summaryText;
          nextAnswerEn = introInfo.summaryText;
        } else {
          // Standard swap/pick: keep whichever side has pure English (zero Devanagari).
          const enTitle = pickEnglishSide(m.title_hi, m.title_en);
          if (enTitle) {
            nextTitleHi = enTitle;
            nextTitleEn = enTitle;
          } else if (chNum === 31) {
            // Grammar translation prompts ("Translate into English: \"<Hindi sentence>\"")
            // Always prefer the English instruction side.
            const instr = /^Translate\b/i.test(String(m.title_hi || '').trim())
              ? m.title_hi
              : /^Translate\b/i.test(String(m.title_en || '').trim())
                ? m.title_en
                : m.title_en || m.title_hi;
            nextTitleHi = instr;
            nextTitleEn = instr;
          }

          const enAnswer = pickEnglishSide(m.answer_hi, m.answer_en);
          if (enAnswer) {
            nextAnswerHi = enAnswer;
            nextAnswerEn = enAnswer;
          }

          const enContent = pickEnglishSide(m.content_hi, m.content_en);
          if (enContent) {
            nextContentHi = enContent;
            nextContentEn = enContent;
          } else if (enTitle && hasHindi(m.content_hi) && hasHindi(m.content_en)) {
            nextContentHi = enTitle;
            nextContentEn = enTitle;
          } else if (chNum === 31 && !hasHindi(nextAnswerEn) && hasHindi(nextContentEn)) {
            nextContentHi = nextTitleEn;
            nextContentEn = nextTitleEn;
          }
        }
      }

      if (
        nextTitleHi !== (m.title_hi || '') ||
        nextTitleEn !== (m.title_en || '') ||
        nextContentHi !== (m.content_hi || '') ||
        nextContentEn !== (m.content_en || '') ||
        nextAnswerHi !== (m.answer_hi || '') ||
        nextAnswerEn !== (m.answer_en || '')
      ) {
        if (!dryRun) {
          updMat.run(
            nextTitleHi,
            nextTitleEn,
            nextContentHi,
            nextContentEn,
            nextAnswerHi,
            nextAnswerEn,
            m.id
          );
        }
        materialsUpdated++;
      }
    }

    // 4. mcq_questions (English): mirror pure English *_en into *_hi
    const mcqRows = db
      .prepare("SELECT * FROM mcq_questions WHERE subject_id = 'english'")
      .all();
    const updMcq = db.prepare(
      `UPDATE mcq_questions
       SET question_hi = ?, option_a_hi = ?, option_b_hi = ?, option_c_hi = ?, option_d_hi = ?, explanation_hi = ?
       WHERE id = ?`
    );
    const mcqLookupByEnQ = new Map();
    for (const q of mcqRows) {
      const nQ = String(q.question_en || '').trim();
      const nA = String(q.option_a_en || '').trim();
      const nB = String(q.option_b_en || '').trim();
      const nC = String(q.option_c_en || '').trim();
      const nD = String(q.option_d_en || '').trim();
      const nExp = String(q.explanation_en || '').trim();
      if (nQ && !hasHindi(nQ)) {
        mcqLookupByEnQ.set(normalizeTextForMatch(nQ), q);
      }
      if (
        nQ &&
        !hasHindi(nQ) &&
        (nQ !== q.question_hi ||
          nA !== q.option_a_hi ||
          nB !== q.option_b_hi ||
          nC !== q.option_c_hi ||
          nD !== q.option_d_hi ||
          nExp !== q.explanation_hi)
      ) {
        if (!dryRun) updMcq.run(nQ, nA, nB, nC, nD, nExp, q.id);
        mcqsUpdated++;
      }
    }

    // 5. online_test_questions (English): replace bilingual "Hindi\n(English)" & Hindi options with pure English
    const testQRows = db
      .prepare("SELECT * FROM online_test_questions WHERE subject = 'english'")
      .all();
    const updTestQ = db.prepare(
      `UPDATE online_test_questions
       SET question = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?, explanation = ?
       WHERE id = ?`
    );
    for (const tq of testQRows) {
      const rawQ = String(tq.question || '').trim();
      const mParen = rawQ.match(/\(([^()]*[A-Za-z][^()]*)\)\s*$/);
      const enQFromRaw = mParen ? mParen[1].trim() : '';
      const matched = enQFromRaw ? mcqLookupByEnQ.get(normalizeTextForMatch(enQFromRaw)) : null;

      let nextQ = rawQ;
      let nextA = tq.option_a;
      let nextB = tq.option_b;
      let nextC = tq.option_c;
      let nextD = tq.option_d;
      let nextExp = tq.explanation;

      if (matched) {
        nextQ = matched.question_en;
        nextA = matched.option_a_en;
        nextB = matched.option_b_en;
        nextC = matched.option_c_en;
        nextD = matched.option_d_en;
        nextExp = matched.explanation_en;
      } else {
        if (hasHindi(nextQ) && enQFromRaw && !hasHindi(enQFromRaw)) nextQ = enQFromRaw;
        if (hasHindi(nextExp)) {
          const parts = String(nextExp || '').split(/\s*\|\s*/).map((p) => p.trim()).filter(Boolean);
          const enPart = [...parts].reverse().find((p) => !hasHindi(p));
          if (enPart) nextExp = enPart;
        }
        nextA = cleanEnglishOption(nextA);
        nextB = cleanEnglishOption(nextB);
        nextC = cleanEnglishOption(nextC);
        nextD = cleanEnglishOption(nextD);
      }

      if (
        nextQ !== tq.question ||
        nextA !== tq.option_a ||
        nextB !== tq.option_b ||
        nextC !== tq.option_c ||
        nextD !== tq.option_d ||
        nextExp !== tq.explanation
      ) {
        if (!dryRun) updTestQ.run(nextQ, nextA, nextB, nextC, nextD, nextExp, tq.id);
        testQsUpdated++;
      }
    }
  });

  runTx();

  const summary = {
    chaptersUpdated,
    notesUpdated,
    materialsUpdated,
    mcqsUpdated,
    testQsUpdated,
  };
  if (chaptersUpdated || notesUpdated || materialsUpdated || mcqsUpdated || testQsUpdated) {
    logger.log(`[English-Only] APPLIED: ${JSON.stringify(summary)}`);
  }
  return summary;
}
