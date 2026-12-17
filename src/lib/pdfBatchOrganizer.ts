import { SUBJECTS, SUBJECT_MAP } from '../data/syllabus.ts';
import type { ChapterItem, CmsPdfContentType, SubjectId } from '../types.ts';

export interface InferredPdfMetadata {
  subject: SubjectId;
  subjectConfidence: 'filename' | 'fallback';
  chapterId: string;
  chapterLabel: string;
  contentType: CmsPdfContentType;
  title: string;
  organizedPath: string;
}

const SUBJECT_KEYWORDS: { id: SubjectId; patterns: RegExp[] }[] = [
  {
    id: 'hindi',
    patterns: [/\bhindi\b/i, /\bhind[iī]\b/i, /हिन्द/i, /हिंदी/i, /\bgadya\b/i, /\bpadya\b/i, /\bsanskrit\b/i, /\bkhandkavya\b/i],
  },
  {
    id: 'english',
    patterns: [/\benglish\b/i, /\beng\b/i, /अंग्रेज/i, /अँग्रेज/i, /first[_\s-]*flight/i, /footprints/i],
  },
  {
    id: 'maths',
    patterns: [/\bmaths?\b/i, /\bmathematics\b/i, /\bganit\b/i, /गणित/i, /\btrigonometry\b/i, /\balgebra\b/i],
  },
  {
    id: 'social_science',
    patterns: [/\bsocial[_\s-]*science\b/i, /\bsst\b/i, /सामाजिक/i, /\bhistory\b/i, /\bgeography\b/i, /\bcivics\b/i, /\beconomics\b/i],
  },
  {
    id: 'science',
    patterns: [/\bscience\b/i, /\bsci\b/i, /\bvigyan\b/i, /विज्ञान/i, /\bphysics\b/i, /\bchem/i, /\bbiology\b/i],
  },
  {
    id: 'drawing',
    patterns: [/\bdrawing\b/i, /\bart\b/i, /\bchitrakala\b/i, /चित्रकला/i, /\balekha?n\b/i, /आलेखन/i],
  },
];

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function cleanDisplayBaseName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferPdfMetadataFromFilename(params: {
  fileName: string;
  defaultSubject: SubjectId | 'auto';
  defaultContentType: CmsPdfContentType;
  allChapters: ChapterItem[];
  isPremium?: boolean;
}): InferredPdfMetadata {
  const { fileName, defaultSubject, defaultContentType, allChapters, isPremium = false } = params;
  const base = cleanDisplayBaseName(fileName);
  const lower = fileName.toLowerCase();

  // 1. Detect Subject from filename if requested or recognizable
  let resolvedSubject: SubjectId = defaultSubject === 'auto' ? 'hindi' : defaultSubject;
  let subjectConfidence: 'filename' | 'fallback' = 'fallback';

  for (const entry of SUBJECT_KEYWORDS) {
    if (entry.patterns.some((rx) => rx.test(base))) {
      resolvedSubject = entry.id;
      subjectConfidence = 'filename';
      break;
    }
  }

  // Also check UPMSP subject codes (901, 917, 928, 931, 932, 936)
  if (subjectConfidence === 'fallback') {
    for (const s of SUBJECTS) {
      if (lower.includes(s.code)) {
        resolvedSubject = s.id;
        subjectConfidence = 'filename';
        break;
      }
    }
  }

  // 2. Detect Content Type
  let contentType: CmsPdfContentType = defaultContentType;
  if (/\b(pyq|previous[_\s-]*year)\b/i.test(base)) {
    contentType = 'pyq';
  } else if (/\b(board[_\s-]*paper|question[_\s-]*paper|set[_\s-]*\d+)\b/i.test(base)) {
    contentType = 'board_paper';
  } else if (/\b(model[_\s-]*paper|sample[_\s-]*paper)\b/i.test(base)) {
    contentType = 'model_paper';
  } else if (/\b(syllabus|curriculum|पाठ्यक्रम)\b/i.test(base)) {
    contentType = 'syllabus';
  } else if (/\b(practice|worksheet|अभ्यास)\b/i.test(base)) {
    contentType = 'practice_sheet';
  } else if (/\b(notes?|handwritten|revision|नोट्स)\b/i.test(base)) {
    contentType = 'notes';
  } else if (/\b(book|textbook|ncert|chapter|ch|lesson|complete|full|पुस्तक|अध्याय|पाठ)\b/i.test(base)) {
    contentType = 'book';
  }

  // 3. Detect Chapter within matched subject
  const subjectChapters = allChapters.filter((c) => c.subject_id === resolvedSubject);
  const isExplicitFullBook = /\b(complete|full[_\s-]*book|all[_\s-]*chapters|sampoorn|संपूर्ण|textbook[_\s-]*all)\b/i.test(
    base
  );

  let matchedChapter: ChapterItem | null = null;
  if (!isExplicitFullBook && subjectChapters.length > 0) {
    // Pass 1: explicit chapter number pattern
    const numMatch =
      base.match(/(?:ch|chap|chapter|lesson|unit|adhyay|अध्याय|पाठ)[.\s_-]*(\d{1,2})\b/i) ||
      base.match(/^(\d{1,2})(?:[.\s_-]+|$)/);
    if (numMatch) {
      const chNum = Number(numMatch[1]);
      matchedChapter = subjectChapters.find((c) => c.chapter_number === chNum) || null;
    }

    // Pass 2: fuzzy title token match if not matched by number
    if (!matchedChapter) {
      const fileTokens = normalizeTokens(fileName);
      let bestScore = 0;
      let bestChapter: ChapterItem | null = null;
      for (const ch of subjectChapters) {
        const chTokens = new Set([
          ...normalizeTokens(ch.title_en),
          ...normalizeTokens(ch.title_hi),
        ]);
        let overlap = 0;
        for (const tok of fileTokens) {
          if (chTokens.has(tok)) overlap += 1;
        }
        if (overlap > bestScore) {
          bestScore = overlap;
          bestChapter = ch;
        }
      }
      if (bestScore >= 1) {
        matchedChapter = bestChapter;
      }
    }
  }

  // 4. Construct clean organized title + Storage path preview
  const subjectMeta = SUBJECT_MAP[resolvedSubject];
  const tier = isPremium ? 'premium' : 'free';
  let title = base.slice(0, 180) || `${subjectMeta.name_en} PDF`;

  if (matchedChapter) {
    const typeTag =
      contentType === 'book'
        ? 'Book PDF'
        : contentType === 'notes'
          ? 'Notes PDF'
          : contentType === 'pyq'
            ? 'PYQ PDF'
            : 'PDF';
    title = `${subjectMeta.name_en} Ch ${matchedChapter.chapter_number}: ${matchedChapter.title_hi} (${typeTag})`;
  } else if (isExplicitFullBook || (contentType === 'book' && subjectConfidence === 'filename')) {
    title = `${subjectMeta.name_hi} (${subjectMeta.name_en}) — Complete Textbook PDF`;
  }

  const chapterSlug = matchedChapter ? `ch_${String(matchedChapter.chapter_number).padStart(2, '0')}` : 'complete_book';
  const organizedPath = `pdfs/${tier}/${contentType}/${resolvedSubject}/${chapterSlug}/${fileName}`;

  return {
    subject: resolvedSubject,
    subjectConfidence,
    chapterId: matchedChapter ? String(matchedChapter.id) : '',
    chapterLabel: matchedChapter ? matchedChapter.title_hi : '',
    contentType,
    title: title.slice(0, 240),
    organizedPath,
  };
}
