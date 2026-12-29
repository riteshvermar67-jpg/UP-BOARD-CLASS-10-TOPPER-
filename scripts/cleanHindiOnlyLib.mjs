const hasDev = (s) => /[\u0900-\u097F]/.test(String(s || ''));

function stripEnglishBlock(raw, markerRegex, replaceHeader) {
  const text = String(raw || '').trim();
  if (!text) return '';
  const idx = text.search(markerRegex);
  let out = idx >= 0 ? text.slice(0, idx).trim() : text;
  if (replaceHeader) {
    out = out.replace(replaceHeader[0], replaceHeader[1]);
  }
  return out.trim();
}

function cleanHindiQaBlock(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  const out = [];
  for (const rawLine of text.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }
    if (/^[─━═\-]{4,}$/.test(trimmed)) {
      if (out.length > 0 && out[out.length - 1] !== trimmed) out.push(trimmed);
      continue;
    }
    // Drop pure English Q&A lines
    if (/^Q\d+\s*:/i.test(trimmed)) continue;
    if (/^Answer\s*\(\s*English\s*\)\s*:/i.test(trimmed)) continue;
    if (!hasDev(trimmed) && /[A-Za-z]/.test(trimmed)) continue;

    let line = rawLine
      .replace(/\s*\/\s*Short Questions\s*\(\s*2 Marks\s*\)/gi, '')
      .replace(/\s*\/\s*Medium Questions\s*\(\s*3 Marks\s*\)/gi, '')
      .replace(/\s*\/\s*Long Questions\s*\(\s*5 Marks\s*\)/gi, '')
      .replace(/\s*\/\s*Important Board Exam\b/gi, '')
      .replace(/\s*\/\s*2 Marks\b/gi, '')
      .replace(/\s*\/\s*3 Marks\b/gi, '')
      .replace(/\s*\/\s*5 Marks\b/gi, '')
      .replace(/^उत्तर\s*\(\s*हिन्दी\s*\)\s*:/, 'उत्तर:');
    out.push(line);
  }
  while (out.length > 0 && (out[out.length - 1] === '' || /^[─━═\-]{4,}$/.test(out[out.length - 1]))) {
    out.pop();
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function cleanInlineHindi(raw) {
  let s = String(raw || '').trim();
  if (!s) return s;

  // Multi-line explanation: keep Hindi lines
  if (s.includes('\n')) {
    const hiLines = s
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && (hasDev(l) || !/[A-Za-z]/.test(l)));
    if (hiLines.length > 0) s = hiLines.join('\n');
  }

  // Slash-separated: "Hindi / English"
  if (s.includes(' / ')) {
    const parts = s.split(' / ').map((p) => p.trim()).filter(Boolean);
    const hiParts = parts.filter((p) => hasDev(p) || !/[A-Za-z]/.test(p));
    if (hiParts.length > 0) s = hiParts.join(' / ');
  }

  // Remove trailing parenthetical English translation like "बाबर (Babur)" or "वाच्य (Voice)"
  s = s.replace(/\s*\([A-Za-z][A-Za-z0-9\s,\-.'&/]*\)/g, '').trim();
  return s;
}

function cleanHindiMcqsJson(raw) {
  if (!raw) return raw;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return raw;
    const cleaned = parsed.map((m) => ({
      ...m,
      question: cleanInlineHindi(m.question),
      options: Array.isArray(m.options) ? m.options.map((o) => cleanInlineHindi(o)) : m.options,
      explanation: cleanInlineHindi(m.explanation),
    }));
    return JSON.stringify(cleaned);
  } catch {
    return raw;
  }
}

export function ensureHindiOnlyChapters(db, options = {}) {
  const { dryRun = false, logger = console } = options;

  const chMap = new Map(
    db
      .prepare("SELECT id, chapter_number, title_hi FROM chapters WHERE subject_id = 'hindi'")
      .all()
      .map((c) => [c.id, c])
  );

  // Process Hindi Chapter 1 (मित्रता) first, then all remaining Hindi chapters.
  const rows = db
    .prepare(
      `SELECT id, chapter_id, chapter, title, introduction, english_explanation,
              definitions, short_answers, long_answers, important_questions,
              mcqs_json, summary
       FROM study_notes
       WHERE subject = 'hindi'
       ORDER BY CASE WHEN chapter_id = 1 THEN 0 WHEN chapter_id = 2 THEN 1 ELSE 2 END ASC, chapter_id ASC, id ASC`
    )
    .all();

  const updateStmt = db.prepare(`
    UPDATE study_notes
    SET chapter = ?, title = ?, introduction = ?, english_explanation = '',
        definitions = ?, short_answers = ?, long_answers = ?,
        important_questions = ?, mcqs_json = ?, summary = ?
    WHERE id = ?
  `);

  const noteMatRows = db
    .prepare(
      `SELECT id, title_hi, title_en, content_hi, content_en
       FROM study_materials
       WHERE subject_id = 'hindi' AND category = 'note'`
    )
    .all();
  const updateNoteMatStmt = db.prepare(
    `UPDATE study_materials SET title_en = ?, content_en = ? WHERE id = ?`
  );

  let updated = 0;
  let updatedMats = 0;
  let ch1Before = null;
  let ch1After = null;

  const tx = db.transaction(() => {
    for (const r of rows) {
      const ch = chMap.get(r.chapter_id);
      const nextChapter = ch ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}` : cleanInlineHindi(r.chapter);
      const nextTitle = ch ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}` : cleanInlineHindi(r.title);
      const nextIntro = stripEnglishBlock(r.introduction, /\n*\s*【\s*English Notes\s*】/i);
      const nextDefs = stripEnglishBlock(
        r.definitions,
        /\n*\s*【\s*Important Definitions\s*&\s*Key Terms\s*\(English\)\s*】/i,
        [/【\s*महत्वपूर्ण परिभाषाएँ एवं सूत्र\s*\(हिन्दी\)\s*】/, '【 महत्वपूर्ण परिभाषाएँ एवं मुख्य बिंदु 】']
      );
      const nextSummary = stripEnglishBlock(r.summary, /\n*\s*【\s*English Summary\s*】/i);
      const nextShort = cleanHindiQaBlock(r.short_answers);
      const nextLong = cleanHindiQaBlock(r.long_answers);
      const nextImp = cleanHindiQaBlock(r.important_questions);
      const nextMcqs = cleanHindiMcqsJson(r.mcqs_json);

      const changed =
        nextChapter !== r.chapter ||
        nextTitle !== r.title ||
        nextIntro !== r.introduction ||
        String(r.english_explanation || '') !== '' ||
        nextDefs !== r.definitions ||
        nextShort !== r.short_answers ||
        nextLong !== r.long_answers ||
        nextImp !== r.important_questions ||
        nextMcqs !== r.mcqs_json ||
        nextSummary !== r.summary;

      if (r.chapter_id === 1 && !ch1Before) {
        ch1Before = {
          chapter: r.chapter,
          title: r.title,
          hasEnglishNotes: /English Notes/i.test(r.introduction || ''),
          hasEnglishDefs: /Key Terms \(English\)/i.test(r.definitions || ''),
          hasEnglishSummary: /English Summary/i.test(r.summary || ''),
          hasEnglishExpl: Boolean((r.english_explanation || '').trim()),
        };
        ch1After = {
          chapter: nextChapter,
          title: nextTitle,
          hasEnglishNotes: /English Notes/i.test(nextIntro),
          hasEnglishDefs: /Key Terms \(English\)/i.test(nextDefs),
          hasEnglishSummary: /English Summary/i.test(nextSummary),
          hasEnglishExpl: false,
        };
      }

      if (changed) {
        if (!dryRun) {
          updateStmt.run(
            nextChapter,
            nextTitle,
            nextIntro,
            nextDefs,
            nextShort,
            nextLong,
            nextImp,
            nextMcqs,
            nextSummary,
            r.id
          );
        }
        updated++;
      }
    }

    for (const m of noteMatRows) {
      if (m.title_en !== m.title_hi || m.content_en !== m.content_hi) {
        if (!dryRun) {
          updateNoteMatStmt.run(m.title_hi, m.content_hi, m.id);
        }
        updatedMats++;
      }
    }
  });

  tx();

  if (logger && (updated > 0 || updatedMats > 0 || dryRun)) {
    logger.log(
      `[Hindi-Only] ${dryRun ? 'DRY-RUN' : 'APPLIED'}: scanned=${rows.length}, updated=${updated}, updatedNoteMats=${updatedMats}, ch1=${JSON.stringify(ch1After)}`
    );
  }

  return { scanned: rows.length, updated, updatedMats, ch1Before, ch1After };
}
