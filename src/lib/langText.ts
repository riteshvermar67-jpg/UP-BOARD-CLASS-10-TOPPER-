import type { CmsPdfItem, Language } from '../types.ts';

/**
 * Convert an official NCERT Hindi-medium Class 10 textbook URL (jh*.pdf)
 * to its corresponding English-medium NCERT textbook URL (je*.pdf).
 * Leaves non-NCERT URLs and already-English URLs unchanged.
 */
export function toNcertEnglishUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const s = url.trim();
  if (!s) return null;
  if (/ncert\.nic\.in\/textbook\/pdf\/jh([a-z]{2}\d{3}\.pdf)/i.test(s)) {
    return s.replace(/\/jh([a-z]{2}\d{3}\.pdf)/i, '/je$1');
  }
  return s;
}

/**
 * Pick the correct PDF filename / external URL / title based on the active Medium (hi | en).
 * - Hindi Medium (hi): returns untouched Hindi PDF fields.
 * - English Medium (en): prefers pdf_filename_en / storage_url_en / title_en,
 *   with an automatic jh*.pdf -> je*.pdf safety conversion for NCERT textbook URLs.
 */
export function pickPdfForLang(
  pdf: Pick<
    CmsPdfItem,
    | 'title'
    | 'title_en'
    | 'pdf_filename'
    | 'pdf_filename_en'
    | 'storage_provider'
    | 'storage_url'
    | 'storage_url_en'
    | 'pdf_original_name'
    | 'locked'
  >,
  lang: Language
): {
  title: string;
  filename: string | null;
  externalUrl: string | null;
  downloadName: string;
} {
  if (lang === 'en') {
    const enTitle = (pdf.title_en && pdf.title_en.trim()) || pdf.title;
    if (pdf.locked) {
      return {
        title: enTitle,
        filename: pdf.pdf_filename_en || pdf.pdf_filename || null,
        externalUrl: null,
        downloadName: pdf.pdf_original_name || `${enTitle}.pdf`,
      };
    }
    const enFile =
      pdf.pdf_filename_en && pdf.pdf_filename_en !== 'LOCKED_PREMIUM'
        ? pdf.pdf_filename_en
        : null;
    const safeSameOriginUrl =
      pdf.storage_url && (pdf.storage_url.startsWith('/api/') || pdf.storage_url.startsWith('/assets/'))
        ? pdf.storage_url
        : null;
    const isRemoteProvider =
      pdf.storage_provider === 'firebase' || pdf.storage_provider === 'supabase';
    const enUrl =
      pdf.storage_url_en ||
      (isRemoteProvider ? toNcertEnglishUrl(pdf.storage_url) : null);

    if (enUrl) {
      return {
        title: enTitle,
        filename: pdf.pdf_filename || null,
        externalUrl: enUrl,
        downloadName: `${enTitle}.pdf`,
      };
    }
    if (enFile) {
      return {
        title: enTitle,
        filename: enFile,
        externalUrl: null,
        downloadName: enFile,
      };
    }
    return {
      title: enTitle,
      filename: pdf.pdf_filename || null,
      externalUrl: isRemoteProvider
        ? toNcertEnglishUrl(pdf.storage_url)
        : safeSameOriginUrl,
      downloadName: pdf.pdf_original_name || `${enTitle}.pdf`,
    };
  }

  const sameOriginUrl =
    pdf.storage_url && (pdf.storage_url.startsWith('/api/') || pdf.storage_url.startsWith('/assets/'))
      ? pdf.storage_url
      : null;
  const isRemote =
    pdf.storage_provider === 'firebase' || pdf.storage_provider === 'supabase';

  return {
    title: pdf.title,
    filename: pdf.pdf_filename || null,
    externalUrl: isRemote ? pdf.storage_url || sameOriginUrl : sameOriginUrl,
    downloadName: pdf.pdf_original_name || `${pdf.title}.pdf`,
  };
}

/**
 * Check whether text contains Devanagari characters.
 */
export function hasDevanagari(text: string | null | undefined): boolean {
  return /[\u0900-\u097F]/.test(String(text || ''));
}

/**
 * Strict Medium-based content language per subject:
 * - Hindi subject: ALWAYS 'hi' (in both Hindi & English Medium modes).
 * - English subject: ALWAYS 'en' (Definitions & Summary get 'both' in Hindi Medium mode via getNoteFieldMode).
 * - Maths, Science, Social Science, Art/Drawing: follow the active Medium ('hi' or 'en').
 */
export function getSubjectContentLang(
  subject: string | null | undefined,
  appLang: Language
): Language {
  const s = String(subject || '').trim().toLowerCase();
  if (s === 'hindi') return 'hi';
  if (s === 'english') return 'en';
  return appLang === 'en' ? 'en' : 'hi';
}

/**
 * Strict Medium-based mode for study_notes fields:
 * - Hindi subject: ALWAYS 'hi'.
 * - English subject: Definitions & Summary are 'both' in Hindi Medium mode and 'en' in English Medium mode;
 *   all other sections (title, introduction, short/long/important answers, MCQs) are ALWAYS 'en'.
 * - Maths, Science, Social Science, Art/Drawing: strictly 'hi' or 'en' matching appLang.
 */
export function getNoteFieldMode(
  subject: string | null | undefined,
  appLang: Language,
  field: 'definitions' | 'summary' | 'other'
): 'hi' | 'en' | 'both' {
  const s = String(subject || '').trim().toLowerCase();
  if (s === 'hindi') return 'hi';
  if (s === 'english') {
    if (appLang === 'hi' && (field === 'definitions' || field === 'summary')) return 'both';
    return 'en';
  }
  return appLang === 'en' ? 'en' : 'hi';
}

/**
 * Extract pure Hindi or pure English title from a bilingual study-note title like:
 * "अध्याय 1: वास्तविक संख्याएँ — Real Numbers"
 */
export function pickNoteTitleForLang(
  title: string | null | undefined,
  chapterNumber: number | null | undefined,
  chapterTitleHi: string | null | undefined,
  chapterTitleEn: string | null | undefined,
  mode: 'hi' | 'en' | 'both'
): string {
  const raw = String(title || '').trim();
  if (mode === 'both') return raw;
  if (mode === 'hi') {
    if (raw.includes(' — ')) {
      const parts = raw.split(' — ').map((p) => p.trim()).filter(Boolean);
      const hiPart = parts.find((p) => hasDevanagari(p));
      if (hiPart) return hiPart;
    }
    if (chapterTitleHi && String(chapterTitleHi).trim()) {
      return `${chapterNumber ? `अध्याय ${chapterNumber}: ` : ''}${String(chapterTitleHi).trim()}`;
    }
    return raw;
  }
  // mode === 'en'
  if (chapterTitleEn && String(chapterTitleEn).trim() && !hasDevanagari(chapterTitleEn)) {
    return `${chapterNumber ? `Chapter ${chapterNumber}: ` : ''}${String(chapterTitleEn).trim()}`;
  }
  if (raw.includes(' — ')) {
    const parts = raw.split(' — ').map((p) => p.trim()).filter(Boolean);
    const enPart = [...parts].reverse().find((p) => !hasDevanagari(p) && /[a-zA-Z]/.test(p));
    if (enPart) return enPart;
  }
  return !hasDevanagari(raw) ? raw : `${chapterNumber ? `Chapter ${chapterNumber}` : raw}`;
}

/**
 * Strip English blocks & English-only prose lines from a bilingual study_notes field
 * while preserving all Hindi text, formulas, numbers, symbols, and short acronyms (e.g. CO₂, DNA, OMR, ATP).
 */
function extractHindiOnlyFromBilingual(text: string): string {
  if (!text.trim()) return '';

  // Remove explicit trailing English section blocks (【 English Notes 】, 【 Important Definitions ... (English) 】, 【 English Summary 】, etc.)
  let cleaned = text.replace(
    /\n*\s*(?:【[^】]*English[^】]*】|\[[^\]]*English[^\]]*\]|\nEnglish\s+(?:Notes|Summary|Explanation|Definitions|Key Terms)[^\n]*)[\s\S]*?(?=\n\s*【[^】]*(?:हिन्दी|लेखक|कवि|पाठ|महत्वपूर्ण)[^】]*】|$)/gi,
    ''
  );

  // Split into lines and drop English-only Q/A/sentence lines
  const lines = cleaned.split('\n');
  const kept: string[] = [];
  let skippingEnglishBlock = false;

  for (const rawLine of lines) {
    const l = rawLine.trim();
    if (!l) {
      if (skippingEnglishBlock) continue;
      if (kept.length > 0 && kept[kept.length - 1] !== '') kept.push('');
      continue;
    }

    // Check section markers
    if (/^【[^】]*English[^】]*】/i.test(l) || /^\[[^\]]*English[^\]]*\]/i.test(l)) {
      skippingEnglishBlock = true;
      continue;
    }
    if (/^【/.test(l)) {
      skippingEnglishBlock = false;
      // Clean bilingual slash header like "【 2 अंक — लघु उत्तरीय प्रश्न / Short Questions (2 Marks) 】"
      const headerClean = l.replace(/\s*\/\s*[A-Za-z][^】]*/g, '').replace(/\s{2,}/g, ' ').trim();
      kept.push(headerClean);
      continue;
    }

    // Explicit English answer block starts
    if (/^(?:Answer\s*\(English\)|English\s+Answer|English\s+Summary|English\s+Notes)\s*:/i.test(l)) {
      skippingEnglishBlock = true;
      continue;
    }

    // Hindi question/answer headers always end an English skip block
    if (/^(?:प्रश्न|उत्तर|व्याख्या|सूत्र|उदाहरण|हल|निष्कर्ष)\b/.test(l) || hasDevanagari(l)) {
      skippingEnglishBlock = false;
    }

    if (skippingEnglishBlock) continue;

    // Drop standalone English question line ("Q1: ...", "Q.1 ...") without Devanagari
    if (!hasDevanagari(l) && /^Q\.?\s*\d*\s*(\([^)]*\))?\s*[:.]/i.test(l)) {
      continue;
    }

    // Drop pure English prose lines (no Devanagari AND 3+ alphabetic English words)
    if (!hasDevanagari(l)) {
      const enWords = l.match(/[A-Za-z]{3,}/g) || [];
      if (enWords.length >= 3) continue;
      // Drop pure English bullet label line without math/formula
      if (enWords.length >= 2 && !/[=+\-×÷√²³°±≈≠≤≥∞∑θπ]/.test(l)) continue;
    }

    // Clean bilingual label prefixes like "(2 अंक / 2 Marks)" -> "(2 अंक)"
    let outLine = rawLine
      .replace(/\((\d+\s*अंक)\s*\/\s*\d+\s*Marks?\)/gi, '($1)')
      .replace(/\(महत्वपूर्ण बोर्ड प्रश्न\s*\/\s*Important Board Exam\)/gi, '(महत्वपूर्ण बोर्ड प्रश्न)');

    // Strip bilingual English parenthetical after Hindi terms on non-English subjects (keeps short symbols/acronyms/formulas like (1815), (CO₂), (GDP), (1 D), (x))
    outLine = outLine.replace(/\s*\(([A-Za-z][A-Za-z\s,&.\-–—/]{3,})\)/g, (match, inner) => {
      const words = String(inner).trim().split(/\s+/).filter(Boolean);
      const isShortAcronym = words.length === 1 && /^[A-Z0-9&\-]{2,6}$/.test(words[0]);
      const isFormulaUnit = /^(cm|mm|km|m|kg|gm|g|sec|min|hr|Hz|Ohm|Volt|Amp|Watt|Joule|N|Pa|D|L|mL|AP|GP|HCF|LCM|RHS|LHS|DNA|RNA|ATP|ADP|pH|OMR|GDP|HDI|UNDP|IMF|JFM|RBI|NCERT|UPMSP|SEBI|WTO)$/i.test(words[0] || '');
      if (isShortAcronym || isFormulaUnit) return match;
      // Drop multi-word or long English translation glosses in Hindi Medium Mode
      if (words.length >= 2 || /^[A-Z][a-z]{3,}$/.test(words[0] || '')) return '';
      return match;
    });

    kept.push(outLine.replace(/\s{2,}/g, ' ').trimEnd());
  }

  while (kept.length > 0 && kept[kept.length - 1] === '') kept.pop();
  return kept.join('\n').trim();
}

/**
 * For bilingual study_notes fields containing both Hindi and English blocks
 * (marked by headers like "【 English ... 】" or "English Summary"):
 * - mode === 'en': return strictly the English section (zero Devanagari).
 * - mode === 'hi': return strictly the Hindi section (strips English blocks/prose).
 * - mode === 'both': returns the original untouched text (used for English Definitions & Summary in Hindi Medium mode).
 */
export function extractNoteSectionForLang(
  raw: string | null | undefined,
  mode: 'hi' | 'en' | 'both',
  englishFallback?: string | null
): string {
  const text = String(raw || '');
  if (mode === 'both') return text;
  if (mode === 'hi') return extractHindiOnlyFromBilingual(text);
  if (!text.trim()) return englishFallback || '';

  // For interleaved Q&A sections (short_answers / long_answers / important_questions)
  if (/Answer\s*\(English\)\s*:/i.test(text) || /^Q\d+\s*:/im.test(text)) {
    const enLines = text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => {
        if (!l) return false;
        if (/^[─━═\-]{4,}$/.test(l)) return true;
        if (/^【/.test(l)) {
          return false;
        }
        return !hasDevanagari(l) && /[a-zA-Z0-9]/.test(l);
      });
    if (enLines.length > 0 && enLines.some((l) => /[a-zA-Z]/.test(l))) {
      return enLines.join('\n').trim();
    }
  }

  // Try matching an explicit English block inside bilingual notes
  const markerMatch = text.match(
    /(?:【[^】]*English[^】]*】|\[[^\]]*English[^\]]*\]|\nEnglish\s+(?:Notes|Summary|Explanation|Definitions|Key Terms)[^\n]*)\s*\n?([\s\S]*)$/i
  );
  if (markerMatch && markerMatch[1] && markerMatch[1].trim().length > 15) {
    const cleaned = markerMatch[1]
      .split(/\n(?:【[^】]*(?:हिन्दी|लेखक|कवि)[^】]*】|पाठ का सारांश)/)[0]
      .trim();
    if (cleaned && !hasDevanagari(cleaned)) {
      return cleaned;
    }
  }

  // Fallback for interleaved bilingual Q&A / formulas / guides: keep non-Devanagari English lines
  const englishLines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^[─━═\-]{4,}$/.test(l)) return true;
      return !hasDevanagari(l) && /[a-zA-Z]/.test(l);
    });

  // Collapse repeated separator lines
  const deduped: string[] = [];
  for (const line of englishLines) {
    const isSep = /^[─━═\-]{4,}$/.test(line);
    if (isSep && (deduped.length === 0 || /^[─━═\-]{4,}$/.test(deduped[deduped.length - 1]))) {
      continue;
    }
    deduped.push(line);
  }
  while (deduped.length > 0 && /^[─━═\-]{4,}$/.test(deduped[deduped.length - 1])) {
    deduped.pop();
  }

  if (deduped.length > 0 && deduped.some((l) => /[a-zA-Z]/.test(l))) {
    return deduped.join('\n');
  }

  if (englishFallback && englishFallback.trim() && !hasDevanagari(englishFallback)) {
    return englishFallback.trim();
  }

  return '';
}

/**
 * Swap a local Hindi study-note PDF filename (e.g. hindi-ch-01-book.pdf)
 * to its matching English PDF filename (hindi-ch-01-en.pdf) when in English mode.
 */
export function pickNotePdfFilename(
  filename: string | null | undefined,
  lang: Language
): string | null {
  if (!filename) return null;
  if (lang === 'en' && /^(hindi|drawing)-ch-\d{2}-book\.pdf$/i.test(filename)) {
    return filename.replace(/-book\.pdf$/i, '-en.pdf');
  }
  return filename;
}

/**
 * Extract pure English text from inline bilingual strings such as:
 * - "हिन्दी प्रश्न? / English question?" -> "English question?"
 * - "संयोजन अभिक्रिया (Combination reaction)" -> "Combination reaction"
 * - "हिन्दी व्याख्या।\nEnglish explanation." -> "English explanation."
 * When mode !== 'en', returns the original string untouched.
 */
export function pickBilingualTextForLang(
  raw: string | null | undefined,
  mode: 'hi' | 'en' | 'both'
): string {
  const s = String(raw || '').trim();
  if (!s || mode === 'both') return s;

  if (mode === 'hi') {
    if (!/[a-zA-Z]{2,}/.test(s)) return s;
    // Multi-line: keep lines with Devanagari or formulas
    if (s.includes('\n')) {
      const hiLines = s
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && (hasDevanagari(l) || !/[a-zA-Z]{3,}\s+[a-zA-Z]{3,}/.test(l)));
      if (hiLines.length > 0) return hiLines.join('\n');
    }
    // Slash-separated: "Hindi / English"
    if (s.includes(' / ')) {
      const parts = s.split(' / ').map((p) => p.trim()).filter(Boolean);
      const hiPart = parts.find((p) => hasDevanagari(p));
      if (hiPart) return hiPart;
    }
    // Strip trailing bilingual English gloss: "हिन्दी शब्द (English Term)"
    const cleaned = s.replace(/\s*\(([A-Za-z][A-Za-z\s,&.\-–—/]{3,})\)\s*$/g, (m, inner) => {
      const w = String(inner).trim();
      if (/^[A-Z0-9&\-]{2,6}$/.test(w)) return m;
      return '';
    });
    return cleaned.trim() || s;
  }

  // mode === 'en'
  if (!hasDevanagari(s)) return s;

  // Multi-line: keep lines with English and no Devanagari
  if (s.includes('\n')) {
    const enLines = s
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !hasDevanagari(l) && /[a-zA-Z]/.test(l));
    if (enLines.length > 0) return enLines.join('\n');
  }

  // Slash-separated: "Hindi / English"
  if (s.includes(' / ')) {
    const parts = s.split(' / ').map((p) => p.trim()).filter(Boolean);
    const enPart = [...parts].reverse().find((p) => !hasDevanagari(p) && /[a-zA-Z]/.test(p));
    if (enPart) return enPart;
  }

  // Parenthesized English label: "हिन्दी शब्द (English Term)"
  const parenMatch = s.match(/\(([^()]*[a-zA-Z][^()]*)\)\s*$/);
  if (parenMatch && parenMatch[1] && !hasDevanagari(parenMatch[1])) {
    return parenMatch[1].trim();
  }

  // Inline dash-separated: "हिन्दी — English"
  if (s.includes(' — ')) {
    const parts = s.split(' — ').map((p) => p.trim()).filter(Boolean);
    const enPart = [...parts].reverse().find((p) => !hasDevanagari(p) && /[a-zA-Z]/.test(p));
    if (enPart) return enPart;
  }

  // Last resort: strip Devanagari words while keeping symbols/formulas/English
  const stripped = s.replace(/[\u0900-\u097F]+/g, '').replace(/\s{2,}/g, ' ').replace(/^[\s/\-—:,।]+|[\s/\-—:,।]+$/g, '').trim();
  return stripped || s;
}
