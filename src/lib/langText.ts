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
    const enUrl =
      pdf.storage_url_en || (pdf.storage_provider === 'firebase' ? toNcertEnglishUrl(pdf.storage_url) : null);

    if (enUrl) {
      return {
        title: enTitle,
        filename: null,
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
      externalUrl: pdf.storage_provider === 'firebase' ? toNcertEnglishUrl(pdf.storage_url) : null,
      downloadName: pdf.pdf_original_name || `${enTitle}.pdf`,
    };
  }

  return {
    title: pdf.title,
    filename: pdf.pdf_filename || null,
    externalUrl: pdf.storage_provider === 'firebase' ? pdf.storage_url || null : null,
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
 * For bilingual study_notes fields containing both Hindi and English blocks
 * (marked by headers like "【 English ... 】" or "English Summary"),
 * return strictly the English section when mode === 'en'.
 * When mode === 'hi' or 'both', returns the original untouched text.
 */
export function extractNoteSectionForLang(
  raw: string | null | undefined,
  mode: 'hi' | 'en' | 'both',
  englishFallback?: string | null
): string {
  const text = String(raw || '');
  if (mode !== 'en') return text;
  if (!text.trim()) return englishFallback || '';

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
  if (!s || mode !== 'en' || !hasDevanagari(s)) return s;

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
