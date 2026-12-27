import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import type Database from 'better-sqlite3';
import { CLASS12_SUBJECT_MAP } from './src/data/class12/syllabus.ts';
import { getClass12BookMeta, getClass12ChapterPageRange } from './src/data/class12/bookCatalog.ts';
import type { Class12SubjectId } from './src/data/class12/types.ts';

export type PdfLang = 'hi' | 'en';

export interface Class12PdfBlock {
  kind: 'text' | 'qa' | 'callout';
  label?: string;
  title?: string;
  body: string;
}

export interface Class12PdfPage {
  pageNumber: number;
  sectionTitle: string;
  heading: string;
  blocks: Class12PdfBlock[];
}

export interface Class12PdfBookData {
  subject_id: Class12SubjectId;
  chapter_id: number;
  chapter_number: number;
  lang: PdfLang;
  subject_name: string;
  subject_code: string;
  official_book_name: string;
  publisher: string;
  edition: string;
  parts: string;
  total_book_pages: number;
  chapter_page_range: string;
  chapter_title: string;
  unit: string;
  marks_weightage: string;
  total_qa: number;
  total_mcq: number;
  total_pages: number;
  pages: Class12PdfPage[];
}

const FONT_HI_REG = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf';
const FONT_HI_BOLD = '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf';
const FONT_EN_REG = '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf';
const FONT_EN_BOLD = '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf';

function normalizePdfLang(raw: unknown): PdfLang {
  return String(raw || '').trim().toLowerCase() === 'en' ? 'en' : 'hi';
}

export { normalizePdfLang };

function hasDevChars(s: string): boolean {
  return /[\u0900-\u097F]/.test(s);
}

/**
 * Splits a string into contiguous font runs so Devanagari text uses NotoSansDevanagari
 * and Latin/math/bullet/superscript characters use NotoSans — preventing missing tofu boxes.
 */
function splitFontRuns(
  text: string,
  hiFontObj: any,
  enFontObj: any,
  hiName: string,
  enName: string
): Array<{ font: string; text: string }> {
  if (!text) return [];
  const runs: Array<{ font: string; text: string }> = [];
  let curFont = '';
  let buf = '';

  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0) ?? 32;
    let target: string;
    if (ch === ' ' || ch === '\t') {
      target = curFont || (hasDevChars(text) ? hiName : enName);
    } else if (cp >= 0x0900 && cp <= 0x097f) {
      target = hiName;
    } else if (enFontObj.hasGlyphForCodePoint(cp)) {
      target = enName;
    } else if (hiFontObj.hasGlyphForCodePoint(cp)) {
      target = hiName;
    } else {
      target = curFont || enName;
    }
    if (target !== curFont && buf) {
      runs.push({ font: curFont, text: buf });
      buf = '';
    }
    curFont = target;
    buf += ch;
  }
  if (buf) runs.push({ font: curFont || enName, text: buf });
  return runs;
}

function drawMixedText(
  doc: PDFKit.PDFDocument,
  text: string,
  options: {
    bold?: boolean;
    size: number;
    color: string;
    align?: 'left' | 'center' | 'right';
    lineGap?: number;
    x?: number;
    width?: number;
  },
  hiFontObj: any,
  enFontObj: any
): void {
  const hiName = options.bold ? 'HiBold' : 'HiReg';
  const enName = options.bold ? 'EnBold' : 'EnReg';
  const clean = text
    .replace(/\r/g, '')
    .replace(/[→⟶]/g, '->')
    .replace(/[←⟵]/g, '<-')
    .replace(/[⇒⟹]/g, '=>')
    .replace(/[⇄⇌↔]/g, '<->')
    .replace(/√/g, 'sqrt');
  const paragraphs = clean.split('\n');

  paragraphs.forEach((para, pIdx) => {
    const line = para.trimEnd();
    if (!line) {
      doc.moveDown(0.35);
      return;
    }
    const runs = splitFontRuns(line, hiFontObj, enFontObj, hiName, enName);
    if (runs.length === 0) return;

    const baseOpts: PDFKit.Mixins.TextOptions = {
      align: options.align || 'left',
      lineGap: options.lineGap ?? 3,
      width: options.width,
    };

    runs.forEach((run, rIdx) => {
      const isFirst = rIdx === 0;
      const isLast = rIdx === runs.length - 1;
      doc.font(run.font).fontSize(options.size).fillColor(options.color);
      if (isFirst && options.x !== undefined) {
        doc.text(run.text, options.x, doc.y, { ...baseOpts, continued: !isLast });
      } else {
        doc.text(run.text, { ...baseOpts, continued: !isLast });
      }
    });
    if (pIdx < paragraphs.length - 1) {
      doc.moveDown(0.18);
    }
  });
}

/**
 * Builds strictly language-separated, subject-separated paginated book data
 * for the in-app PDF Reader modal AND the downloadable PDF generator.
 */
export function buildClass12BookPagesData(
  db: Database.Database,
  subjectId: Class12SubjectId,
  chapterId: number,
  lang: PdfLang
): Class12PdfBookData | null {
  const ch = db
    .prepare('SELECT * FROM c12_chapters WHERE id = ? AND subject_id = ?')
    .get(chapterId, subjectId) as any;
  if (!ch) return null;

  const subj = CLASS12_SUBJECT_MAP[subjectId];
  const bookMeta = getClass12BookMeta(subjectId);
  const pageInfo = getClass12ChapterPageRange(subjectId, ch.chapter_number);

  const bookRow = db
    .prepare("SELECT * FROM c12_materials WHERE chapter_id = ? AND category = 'book' LIMIT 1")
    .get(chapterId) as any;
  const noteRowsAll = db
    .prepare(
      "SELECT * FROM c12_materials WHERE chapter_id = ? AND category = 'note' ORDER BY id ASC"
    )
    .all(chapterId) as Array<any>;
  const overviewNoteRow =
    noteRowsAll.find((r) => !String(r.answer_hi || '').trim()) || noteRowsAll[0] || null;
  const noteQaRows = noteRowsAll.filter(
    (r) => r.id !== overviewNoteRow?.id && Boolean(String(r.answer_hi || '').trim())
  );
  const impQaRows = db
    .prepare(
      "SELECT * FROM c12_materials WHERE chapter_id = ? AND category = 'important_qa' ORDER BY id ASC"
    )
    .all(chapterId) as Array<any>;
  const mcqRows = db
    .prepare('SELECT * FROM c12_mcqs WHERE chapter_id = ? ORDER BY id ASC')
    .all(chapterId) as Array<any>;
  const mcqCount = mcqRows.length;

  const isHi = subjectId === 'english' ? false : lang === 'hi' || subjectId === 'hindi';
  const subjectName = isHi ? subj.name_hi : subj.name_en;
  const officialBookName = isHi ? bookMeta.official_book_hi : bookMeta.official_book_en;
  const publisher = isHi ? bookMeta.publisher : 'NCERT / UP Board (UPMSP)';
  const edition = isHi ? bookMeta.edition : 'Revised NCERT/UPMSP Edition 2026-27';
  const parts = isHi ? bookMeta.parts_hi : bookMeta.parts_en;
  const chapterTitle = isHi ? ch.title_hi : ch.title_en;
  const unit = isHi ? ch.unit_hi : ch.unit_en;
  const pageRangeDisplay = isHi
    ? `पृष्ठ ${pageInfo.start}–${pageInfo.end}`
    : pageInfo.label;
  const noteBody = isHi
    ? overviewNoteRow?.content_hi || ch.syllabus_notes_hi
    : overviewNoteRow?.content_en || ch.syllabus_notes_en;
  const bookBody = isHi
    ? bookRow?.content_hi || ch.syllabus_notes_hi
    : bookRow?.content_en || ch.syllabus_notes_en;

  const totalQaCount = noteQaRows.length + impQaRows.length;
  const pages: Class12PdfPage[] = [];

  // Page 1: Official Cover & Textbook Chapter Summary
  pages.push({
    pageNumber: 1,
    sectionTitle: isHi ? 'पाठ्यपुस्तक परिचय एवं सारांश' : 'Textbook Overview & Summary',
    heading: isHi
      ? `अध्याय ${ch.chapter_number}: ${chapterTitle}`
      : `Chapter ${ch.chapter_number}: ${chapterTitle}`,
    blocks: [
      {
        kind: 'callout',
        label: isHi ? 'आधिकारिक पुस्तक (UPMSP)' : 'Official Textbook (UPMSP / NCERT)',
        body: isHi
          ? `${officialBookName}\nविषय: ${subjectName} (कोड ${subj.code})\nखण्ड: ${unit}\nअंक भार: ${ch.marks_weightage}\nपुस्तक पृष्ठ संख्या: ${pageRangeDisplay} (कुल पृष्ठ: ${bookMeta.total_pages})\nभाग: ${parts}\nप्रकाशक: ${publisher}\nसंस्करण: ${edition}`
          : `${officialBookName}\nSubject: ${subjectName} (Code ${subj.code})\nUnit: ${unit}\nWeightage: ${ch.marks_weightage}\nBook Page Range: ${pageRangeDisplay} (Total Book Pages: ${bookMeta.total_pages})\nParts: ${parts}\nPublisher: ${publisher}\nEdition: ${edition}`,
      },
      {
        kind: 'text',
        label: isHi ? 'पाठ्यपुस्तक का मूल अंश एवं अध्याय विवरण' : 'Textbook Chapter Excerpt & Summary',
        body: bookBody,
      },
      {
        kind: 'callout',
        label: isHi ? 'इस PDF में शामिल अध्ययन सामग्री' : 'Included in This Chapter PDF',
        body: isHi
          ? `• लेखक / कवि परिचय, पाठ का सारांश एवं मुख्य बिंदु\n• ${noteQaRows.length} नोट्स प्रश्न-उत्तर (2020–2025 बोर्ड परीक्षा)\n• ${impQaRows.length} अतिरिक्त महत्वपूर्ण प्रश्न-उत्तर\n• ${mcqCount} बहुविकल्पीय प्रश्न (MCQ) उत्तर सहित\n• माध्यम: शुद्ध देवनागरी हिंदी माध्यम`
          : `• Key exam notes & core concepts\n• ${noteQaRows.length} Notes Q&As\n• ${impQaRows.length} Additional Important Board Q&As\n• ${mcqCount} Practice MCQs with answers\n• Medium: English Medium`,
      },
    ],
  });

  // Page 2: Chapter Overview (Author Bio + Summary + Key Points)
  pages.push({
    pageNumber: 2,
    sectionTitle: isHi ? 'अध्याय परिचय एवं मुख्य बिंदु' : 'Chapter Overview & Key Concepts',
    heading: isHi
      ? `पाठ परिचय — ${chapterTitle}`
      : `Overview — ${chapterTitle}`,
    blocks: [
      {
        kind: 'text',
        label: isHi ? 'लेखक / कवि परिचय, सारांश एवं मुख्य बिंदु' : 'Author Overview, Summary & Key Points',
        body: noteBody,
      },
    ],
  });

  // Pages 3+: All 30 Notes Q&As (4 per page)
  const qaPerPage = 4;
  for (let i = 0; i < noteQaRows.length; i += qaPerPage) {
    const slice = noteQaRows.slice(i, i + qaPerPage);
    const startNo = i + 1;
    const endNo = i + slice.length;
    pages.push({
      pageNumber: pages.length + 1,
      sectionTitle: isHi
        ? `नोट्स प्रश्न-उत्तर (${startNo}–${endNo} / ${noteQaRows.length})`
        : `Notes Q&As (${startNo}–${endNo} / ${noteQaRows.length})`,
      heading: isHi
        ? `अध्याय ${ch.chapter_number}: ${chapterTitle}`
        : `Chapter ${ch.chapter_number}: ${chapterTitle}`,
      blocks: slice.map((qa, sIdx) => ({
        kind: 'qa' as const,
        label: isHi
          ? `प्रश्न ${startNo + sIdx} · ${qa.content_hi || qa.content_en || unit}`
          : `Q${startNo + sIdx} · ${qa.content_en || qa.content_hi || unit}`,
        title: (isHi ? qa.title_hi || qa.title_en : qa.title_en || qa.title_hi) || '',
        body: (isHi ? qa.answer_hi || qa.answer_en : qa.answer_en || qa.answer_hi) || '',
      })),
    });
  }

  // Next Pages: All 20 Separate Important Q&As (4 per page)
  for (let i = 0; i < impQaRows.length; i += qaPerPage) {
    const slice = impQaRows.slice(i, i + qaPerPage);
    const startNo = i + 1;
    const endNo = i + slice.length;
    pages.push({
      pageNumber: pages.length + 1,
      sectionTitle: isHi
        ? `महत्वपूर्ण प्रश्नोत्तर (${startNo}–${endNo} / ${impQaRows.length})`
        : `Important Board Q&As (${startNo}–${endNo} / ${impQaRows.length})`,
      heading: isHi
        ? `अध्याय ${ch.chapter_number}: ${chapterTitle}`
        : `Chapter ${ch.chapter_number}: ${chapterTitle}`,
      blocks: slice.map((qa, sIdx) => ({
        kind: 'qa' as const,
        label: isHi
          ? `महत्वपूर्ण प्रश्न ${startNo + sIdx} · ${qa.content_hi || qa.content_en || unit}`
          : `Important Q${startNo + sIdx} · ${qa.content_en || qa.content_hi || unit}`,
        title: (isHi ? qa.title_hi || qa.title_en : qa.title_en || qa.title_hi) || '',
        body: (isHi ? qa.answer_hi || qa.answer_en : qa.answer_en || qa.answer_hi) || '',
      })),
    });
  }

  // Final Pages: All 10 MCQs with Answer Keys (5 per page)
  const mcqPerPage = 5;
  for (let i = 0; i < mcqRows.length; i += mcqPerPage) {
    const slice = mcqRows.slice(i, i + mcqPerPage);
    const startNo = i + 1;
    const endNo = i + slice.length;
    pages.push({
      pageNumber: pages.length + 1,
      sectionTitle: isHi
        ? `बहुविकल्पीय प्रश्न — MCQ (${startNo}–${endNo} / ${mcqRows.length})`
        : `Multiple Choice Questions (${startNo}–${endNo} / ${mcqRows.length})`,
      heading: isHi
        ? `अध्याय ${ch.chapter_number}: ${chapterTitle}`
        : `Chapter ${ch.chapter_number}: ${chapterTitle}`,
      blocks: slice.map((m, sIdx) => ({
        kind: 'qa' as const,
        label: isHi
          ? `MCQ ${startNo + sIdx}`
          : `MCQ ${startNo + sIdx}`,
        title: (isHi ? m.question_hi || m.question_en : m.question_en || m.question_hi) || '',
        body: isHi
          ? `(A) ${m.option_a_hi}   (B) ${m.option_b_hi}\n(C) ${m.option_c_hi}   (D) ${m.option_d_hi}\nसही उत्तर: ${m.correct_option} — ${m.explanation_hi || ''}`
          : `(A) ${m.option_a_en}   (B) ${m.option_b_en}\n(C) ${m.option_c_en}   (D) ${m.option_d_en}\nAnswer: ${m.correct_option} — ${m.explanation_en || ''}`,
      })),
    });
  }

  return {
    subject_id: subjectId,
    chapter_id: chapterId,
    chapter_number: ch.chapter_number,
    lang: isHi ? 'hi' : 'en',
    subject_name: subjectName,
    subject_code: subj.code,
    official_book_name: officialBookName,
    publisher,
    edition,
    parts,
    total_book_pages: bookMeta.total_pages,
    chapter_page_range: pageRangeDisplay,
    chapter_title: chapterTitle,
    unit,
    marks_weightage: ch.marks_weightage,
    total_qa: totalQaCount,
    total_mcq: mcqCount,
    total_pages: pages.length,
    pages,
  };
}

/**
 * Generates a real downloadable multi-page PDF buffer with embedded NotoSansDevanagari
 * (for Hindi medium) and NotoSans (for English / Latin / math symbols).
 */
export async function generateClass12PdfBuffer(
  data: Class12PdfBookData
): Promise<Buffer> {
  const isHi = data.lang === 'hi';
  const fontsAvailable =
    fs.existsSync(FONT_HI_REG) &&
    fs.existsSync(FONT_HI_BOLD) &&
    fs.existsSync(FONT_EN_REG) &&
    fs.existsSync(FONT_EN_BOLD);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 44, bottom: 44, left: 40, right: 40 },
      autoFirstPage: true,
      bufferPages: true,
      info: {
        Title: `${data.subject_name} - Ch ${data.chapter_number}: ${data.chapter_title}`,
        Author: 'UP Board Class 10 & 12 Topper - MR, RITESH BABU',
        Subject: data.official_book_name,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    if (fontsAvailable) {
      doc.registerFont('HiReg', FONT_HI_REG);
      doc.registerFont('HiBold', FONT_HI_BOLD);
      doc.registerFont('EnReg', FONT_EN_REG);
      doc.registerFont('EnBold', FONT_EN_BOLD);
    }

    const hiFontObj = fontsAvailable ? (doc as any)._registeredFonts['HiReg']?.font || (doc.font('HiReg') as any)._font.font : null;
    doc.font(fontsAvailable ? 'HiReg' : 'Helvetica');
    const hiActualFont = fontsAvailable ? (doc as any)._font.font : null;
    doc.font(fontsAvailable ? 'EnReg' : 'Helvetica');
    const enActualFont = fontsAvailable ? (doc as any)._font.font : null;
    void hiFontObj;

    const writeText = (
      text: string,
      opts: {
        bold?: boolean;
        size: number;
        color: string;
        align?: 'left' | 'center' | 'right';
        lineGap?: number;
        x?: number;
        width?: number;
      }
    ) => {
      if (fontsAvailable && hiActualFont && enActualFont) {
        drawMixedText(doc, text, opts, hiActualFont, enActualFont);
      } else {
        doc
          .font(opts.bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(opts.size)
          .fillColor(opts.color)
          .text(text.replace(/[^\x20-\x7E\n]/g, ' '), opts.x ?? doc.x, doc.y, {
            align: opts.align || 'left',
            lineGap: opts.lineGap ?? 3,
            width: opts.width,
          });
      }
    };

    const pageWidth = doc.page.width;
    const contentLeft = 40;
    const contentWidth = pageWidth - 80;

    data.pages.forEach((pg, pageIdx) => {
      if (pageIdx > 0) doc.addPage();

      // Top navy banner bar
      doc.save();
      doc.rect(0, 0, pageWidth, 62).fill('#071124');
      doc.rect(0, 58, pageWidth, 4).fill('#D9A93E');
      doc.restore();

      doc.y = 14;
      writeText(
        isHi
          ? `UP बोर्ड कक्षा 12 टॉपर · ${data.subject_name} (${data.subject_code}) · हिंदी माध्यम`
          : `UP BOARD CLASS 12 TOPPER · ${data.subject_name.toUpperCase()} (${data.subject_code}) · ENGLISH MEDIUM`,
        { bold: true, size: 10.5, color: '#F6DC8C', x: contentLeft, width: contentWidth }
      );
      doc.y = 33;
      writeText(
        `${data.official_book_name}  |  ${data.chapter_page_range}`,
        { bold: false, size: 8.5, color: '#E2E8F0', x: contentLeft, width: contentWidth }
      );

      // Section pill + Page heading
      doc.y = 76;
      writeText(pg.sectionTitle, {
        bold: true,
        size: 9.5,
        color: '#92400E',
        x: contentLeft,
        width: contentWidth,
      });
      doc.moveDown(0.15);
      writeText(pg.heading, {
        bold: true,
        size: 14.5,
        color: '#071124',
        x: contentLeft,
        width: contentWidth,
        lineGap: 2,
      });

      // Gold underline
      doc.moveDown(0.25);
      doc.save();
      doc.moveTo(contentLeft, doc.y).lineTo(contentLeft + contentWidth, doc.y).lineWidth(1).strokeColor('#D9A93E').stroke();
      doc.restore();
      doc.moveDown(0.6);

      // Blocks
      for (const blk of pg.blocks) {
        const breakThreshold = blk.kind === 'qa' ? doc.page.height - 155 : doc.page.height - 110;
        if (doc.y > breakThreshold) {
          doc.addPage();
          doc.y = 44;
        }

        if (blk.kind === 'callout') {
          const boxTop = doc.y;
          doc.save();
          doc.rect(contentLeft, boxTop, contentWidth, 4).fill('#D9A93E');
          doc.restore();
          doc.y = boxTop + 10;
          if (blk.label) {
            writeText(blk.label, {
              bold: true,
              size: 10,
              color: '#0B1830',
              x: contentLeft + 10,
              width: contentWidth - 20,
            });
            doc.moveDown(0.2);
          }
          writeText(blk.body, {
            bold: false,
            size: 10,
            color: '#1E293B',
            x: contentLeft + 10,
            width: contentWidth - 20,
            lineGap: 3.5,
          });
          const boxBottom = doc.y + 8;
          doc.save();
          doc
            .rect(contentLeft, boxTop, contentWidth, boxBottom - boxTop)
            .lineWidth(0.75)
            .strokeColor('#CBD5E1')
            .stroke();
          doc.restore();
          doc.y = boxBottom + 12;
        } else if (blk.kind === 'qa') {
          if (blk.label) {
            writeText(blk.label, {
              bold: true,
              size: 8.5,
              color: '#B45309',
              x: contentLeft,
              width: contentWidth,
            });
            doc.moveDown(0.1);
          }
          const rawTitle = (blk.title || '').trim();
          if (rawTitle) {
            const hasQPrefix = /^(प्रश्न|Question|Q)\s*:/i.test(rawTitle);
            const fullQuestionLine = hasQPrefix
              ? rawTitle
              : isHi
                ? `प्रश्न: ${rawTitle}`
                : `Question: ${rawTitle}`;
            writeText(fullQuestionLine, {
              bold: true,
              size: 10.5,
              color: '#071124',
              x: contentLeft,
              width: contentWidth,
              lineGap: 2.5,
            });
            doc.moveDown(0.18);
          }
          const rawBody = (blk.body || '').trim();
          const isMcqBody = rawBody.startsWith('(A)');
          const hasAnsPrefix = /^(परिभाषा|सीधा उत्तर|मुख्य उत्तर|उत्तर\s*:|Direct Answer|Answer\s*:|Ans\s*:)/i.test(
            rawBody
          );
          const formattedBody = isMcqBody
            ? rawBody
            : hasAnsPrefix
              ? rawBody
              : isHi
                ? `उत्तर: ${rawBody}`
                : `Answer: ${rawBody}`;
          if (!isMcqBody && hasAnsPrefix && !/^(उत्तर|Answer|Ans)\s*:/i.test(rawBody)) {
            writeText(isHi ? 'उत्तर:' : 'Answer:', {
              bold: true,
              size: 9.2,
              color: '#065F46',
              x: contentLeft + 8,
              width: contentWidth - 8,
              lineGap: 1.5,
            });
          }
          writeText(formattedBody, {
            bold: false,
            size: 9.5,
            color: '#1F2937',
            x: contentLeft + 8,
            width: contentWidth - 8,
            lineGap: 3,
          });
          doc.moveDown(0.35);
          doc.save();
          doc.moveTo(contentLeft, doc.y).lineTo(contentLeft + contentWidth, doc.y).lineWidth(0.5).strokeColor('#E2E8F0').stroke();
          doc.restore();
          doc.moveDown(0.5);
        } else {
          if (blk.label) {
            writeText(blk.label, {
              bold: true,
              size: 11,
              color: '#0B1830',
              x: contentLeft,
              width: contentWidth,
            });
            doc.moveDown(0.25);
          }
          writeText(blk.body, {
            bold: false,
            size: 10,
            color: '#1E293B',
            x: contentLeft,
            width: contentWidth,
            lineGap: 4,
          });
          doc.moveDown(0.7);
        }
      }
    });

    // Stamp real page footer across all generated PDF pages (zero bottom-margin overflow)
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = doc.page.height - 28;
      doc.save();
      doc.moveTo(contentLeft, footerY - 6).lineTo(contentLeft + contentWidth, footerY - 6).lineWidth(0.5).strokeColor('#CBD5E1').stroke();
      doc.restore();
      const footerLeft = isHi
        ? `MR, RITESH BABU · UP बोर्ड कक्षा 12 (${data.subject_name})`
        : `MR, RITESH BABU · UP Board Class 12 (${data.subject_name})`;
      const footerRight = isHi
        ? `पृष्ठ ${i + 1} / ${range.count}`
        : `Page ${i + 1} / ${range.count}`;
      doc.y = footerY;
      writeText(footerLeft, {
        bold: false,
        size: 8,
        color: '#64748B',
        align: 'left',
        x: contentLeft,
        width: contentWidth - 90,
      });
      doc.y = footerY;
      writeText(footerRight, {
        bold: false,
        size: 8,
        color: '#64748B',
        align: 'left',
        x: contentLeft + contentWidth - 65,
        width: 65,
      });
      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  });
}
