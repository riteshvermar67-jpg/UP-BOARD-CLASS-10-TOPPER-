import type { Class12SubjectId } from './types.ts';

export interface Class12BookMeta {
  subject_id: Class12SubjectId;
  official_book_hi: string;
  official_book_en: string;
  publisher: string;
  edition: string;
  total_pages: number;
  parts_hi: string;
  parts_en: string;
}

export const CLASS12_BOOK_CATALOG: Record<Class12SubjectId, Class12BookMeta> = {
  hindi: {
    subject_id: 'hindi',
    official_book_hi: 'UPMSP सामान्य हिन्दी कक्षा 12 (गद्य गरिमा, काव्यांजलि, कथा-भारती एवं संस्कृत दिग्दर्शिका)',
    official_book_en: 'UPMSP General Hindi Class 12 Textbook (Prose, Poetry, Stories & Sanskrit)',
    publisher: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP)',
    edition: 'संशोधित NCERT/UPMSP पाठ्यक्रम 2026-27',
    total_pages: 256,
    parts_hi: 'एकल संपूर्ण पुस्तक (खण्ड क + खण्ड ख)',
    parts_en: 'Complete Single Volume (Section A + Section B)',
  },
  english: {
    subject_id: 'english',
    official_book_hi: 'NCERT Flamingo & Vistas Class 12 English Textbooks (+ Grammar & Writing)',
    official_book_en: 'NCERT Flamingo & Vistas Class 12 English Textbooks (+ Grammar & Writing)',
    publisher: 'NCERT / UP Board (UPMSP)',
    edition: 'Rationalized UPMSP Edition 2026-27',
    total_pages: 268,
    parts_hi: 'Flamingo (Prose + Poetry) + Vistas + Grammar & Writing',
    parts_en: 'Flamingo (Prose + Poetry) + Vistas + Grammar & Writing',
  },
  physics: {
    subject_id: 'physics',
    official_book_hi: 'NCERT भौतिक विज्ञान कक्षा 12 (भाग 1 एवं भाग 2)',
    official_book_en: 'NCERT Physics Class 12 Textbook (Part 1 & Part 2)',
    publisher: 'NCERT / UPMSP',
    edition: 'संशोधित UPMSP संस्करण 2026-27',
    total_pages: 384,
    parts_hi: 'भाग 1 (अध्याय 1–8) + भाग 2 (अध्याय 9–14)',
    parts_en: 'Part 1 (Ch 1–8) + Part 2 (Ch 9–14)',
  },
  chemistry: {
    subject_id: 'chemistry',
    official_book_hi: 'NCERT रसायन विज्ञान कक्षा 12 (भाग 1 एवं भाग 2)',
    official_book_en: 'NCERT Chemistry Class 12 Textbook (Part 1 & Part 2)',
    publisher: 'NCERT / UPMSP',
    edition: 'संशोधित UPMSP संस्करण 2026-27',
    total_pages: 310,
    parts_hi: 'भाग 1 (अध्याय 1–5) + भाग 2 (अध्याय 6–10)',
    parts_en: 'Part 1 (Ch 1–5) + Part 2 (Ch 6–10)',
  },
  maths: {
    subject_id: 'maths',
    official_book_hi: 'NCERT गणित कक्षा 12 (भाग 1 एवं भाग 2)',
    official_book_en: 'NCERT Mathematics Class 12 Textbook (Part 1 & Part 2)',
    publisher: 'NCERT / UPMSP',
    edition: 'संशोधित UPMSP संस्करण 2026-27',
    total_pages: 416,
    parts_hi: 'भाग 1 (अध्याय 1–6) + भाग 2 (अध्याय 7–13)',
    parts_en: 'Part 1 (Ch 1–6) + Part 2 (Ch 7–13)',
  },
  biology: {
    subject_id: 'biology',
    official_book_hi: 'NCERT जीव विज्ञान कक्षा 12 पाठ्यपुस्तक',
    official_book_en: 'NCERT Biology Class 12 Textbook',
    publisher: 'NCERT / UPMSP',
    edition: 'संशोधित UPMSP संस्करण 2026-27',
    total_pages: 274,
    parts_hi: 'एकल संपूर्ण पुस्तक (5 इकाइयाँ, 13 अध्याय)',
    parts_en: 'Complete Volume (5 Units, 13 Chapters)',
  },
};

const CHAPTER_PAGE_RANGES: Record<Class12SubjectId, Array<[number, number]>> = {
  hindi: [
    [1, 22], [23, 44], [45, 64], [65, 84], [85, 106], [107, 128],
    [129, 150], [151, 170], [171, 190], [191, 210], [211, 232], [233, 256],
  ],
  english: [
    [1, 10], [11, 22], [23, 32], [33, 46], [47, 58], [59, 69], [70, 77], [78, 88],
    [89, 92], [93, 97], [98, 101], [102, 106], [107, 110],
    [111, 120], [121, 132], [133, 142], [143, 162], [163, 178], [179, 192],
    [193, 208], [209, 222], [223, 238], [239, 252], [253, 268],
  ],
  physics: [
    [1, 32], [33, 62], [63, 94], [95, 126], [127, 150], [151, 176],
    [177, 204], [205, 224], [225, 258], [259, 286], [287, 310], [311, 332],
    [333, 356], [357, 384],
  ],
  chemistry: [
    [1, 32], [33, 64], [65, 96], [97, 126], [127, 156],
    [157, 188], [189, 222], [223, 256], [257, 282], [283, 310],
  ],
  maths: [
    [1, 28], [29, 52], [53, 84], [85, 120], [121, 160], [161, 198],
    [199, 246], [247, 272], [273, 306], [307, 336], [337, 366], [367, 388], [389, 416],
  ],
  biology: [
    [1, 24], [25, 48], [49, 68], [69, 94], [95, 120], [121, 142],
    [143, 166], [167, 186], [187, 208], [209, 226], [227, 244], [245, 258], [259, 274],
  ],
};

export function getClass12BookMeta(subjectId: Class12SubjectId): Class12BookMeta {
  return CLASS12_BOOK_CATALOG[subjectId];
}

export function getClass12ChapterPageRange(
  subjectId: Class12SubjectId,
  chapterNumber: number
): { start: number; end: number; label: string } {
  const ranges = CHAPTER_PAGE_RANGES[subjectId] || [];
  const idx = Math.max(0, chapterNumber - 1);
  if (ranges[idx]) {
    const [start, end] = ranges[idx];
    return { start, end, label: `Page ${start}–${end}` };
  }
  const start = idx * 20 + 1;
  const end = start + 19;
  return { start, end, label: `Page ${start}–${end}` };
}
