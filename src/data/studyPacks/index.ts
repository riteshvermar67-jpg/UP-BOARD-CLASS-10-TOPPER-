import type { NoteMcqItem, SubjectId } from '../../types.ts';
import { OFFICIAL_SYLLABUS_2026_27, SUBJECT_MAP, type SeedChapter } from '../syllabus.ts';
import type { SeedMaterialItem, SeedMcqItem } from '../cmsSeedData.ts';
import type { ChapterQaItem, ChapterStudyPack } from './types.ts';
import { SCIENCE_STUDY_PACK } from './sciencePack.ts';
import { MATHS_STUDY_PACK } from './mathsPack.ts';
import { HINDI_STUDY_PACK } from './hindiPack.ts';
import { ENGLISH_STUDY_PACK } from './englishPack.ts';
import { SOCIAL_SCIENCE_STUDY_PACK } from './socialSciencePack.ts';
import { DRAWING_STUDY_PACK } from './drawingPack.ts';

export const STUDY_SYSTEM_SOURCE = 'UPMSP 2026-27 Practice Study System (MR, RITESH BABU)';
export const STUDY_SYSTEM_VERIFIED_BY = 'MR, RITESH BABU (Study System Practice)';

export interface SeedStudyNoteItem {
  subject: SubjectId;
  chapter_number: number;
  chapter: string;
  title: string;
  introduction: string;
  definitions: string;
  short_answers: string;
  long_answers: string;
  important_questions: string;
  mcqs: NoteMcqItem[];
  summary: string;
  source: string;
  verified: number;
  published: number;
  is_premium: number;
}

const AUTHORED_PACKS: ChapterStudyPack[] = [
  ...SCIENCE_STUDY_PACK,
  ...MATHS_STUDY_PACK,
  ...HINDI_STUDY_PACK,
  ...ENGLISH_STUDY_PACK,
  ...SOCIAL_SCIENCE_STUDY_PACK,
  ...DRAWING_STUDY_PACK,
];

const PACK_MAP = new Map<string, ChapterStudyPack>();
for (const pack of AUTHORED_PACKS) {
  PACK_MAP.set(`${pack.subject_id}:${pack.chapter_number}`, pack);
}

export function hasAuthoredStudyPack(subjectId: SubjectId, chapterNumber: number): boolean {
  return PACK_MAP.has(`${subjectId}:${chapterNumber}`);
}

function splitTopics(text: string): string[] {
  return text
    .replace(/।/g, ',')
    .replace(/\./g, ',')
    .replace(/एवं|तथा|व|and/gi, ',')
    .split(/[,;|]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3)
    .slice(0, 6);
}

function buildFallbackPack(ch: SeedChapter): ChapterStudyPack {
  const subj = SUBJECT_MAP[ch.subject_id];
  const topicsHi = splitTopics(ch.syllabus_notes_hi);
  const topicsEn = splitTopics(ch.syllabus_notes_en);
  const safeHi = topicsHi.length > 0 ? topicsHi : [ch.syllabus_notes_hi];
  const safeEn = topicsEn.length > 0 ? topicsEn : [ch.syllabus_notes_en];
  const bulletsHi = safeHi.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const bulletsEn = safeEn.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const firstHi = safeHi[0];
  const secondHi = safeHi[1] || firstHi;
  const firstEn = safeEn[0];
  const secondEn = safeEn[1] || firstEn;

  const sameSubjectChapters = OFFICIAL_SYLLABUS_2026_27.filter((c) => c.subject_id === ch.subject_id);
  const otherChapters = sameSubjectChapters.filter((c) => c.chapter_number !== ch.chapter_number);
  const d1 = otherChapters[(ch.chapter_number + 1) % otherChapters.length] || ch;
  const d2 = otherChapters[(ch.chapter_number + 3) % otherChapters.length] || ch;
  const d3 = otherChapters[(ch.chapter_number + 5) % otherChapters.length] || ch;

  const distinctUnitsHi = Array.from(new Set(sameSubjectChapters.map((c) => c.unit_hi))).filter((u) => u !== ch.unit_hi);
  const distinctUnitsEn = Array.from(new Set(sameSubjectChapters.map((c) => c.unit_en))).filter((u) => u !== ch.unit_en);

  return {
    subject_id: ch.subject_id,
    chapter_number: ch.chapter_number,
    notes_hi:
      `विषय: ${subj.name_hi} (कोड ${subj.code}) · इकाई: ${ch.unit_hi}\n` +
      `अंक भार (UPMSP 2026-27): ${ch.marks_weightage}\n\n` +
      `सरल हिन्दी अध्याय नोट्स:\n${ch.syllabus_notes_hi}\n\n` +
      `मुख्य बिंदु:\n${bulletsHi}\n\n` +
      `बोर्ड तैयारी रणनीति:\n• आधिकारिक पुस्तक (${subj.book_title_hi}) के सभी उदाहरण, परिभाषाएँ और अभ्यास प्रश्न लिखकर दोहराएँ।\n• यह पाठ्यक्रम-आधारित अभ्यास सामग्री (Practice) है; सत्यापित बोर्ड PYQ अलग से एडमिन द्वारा प्रकाशित किए जाते हैं।`,
    notes_en:
      `Subject: ${subj.name_en} (Code ${subj.code}) · Unit: ${ch.unit_en}\n` +
      `Marks Weightage (UPMSP 2026-27): ${ch.marks_weightage}\n\n` +
      `Chapter Study Notes:\n${ch.syllabus_notes_en}\n\n` +
      `Key Topics:\n${bulletsEn}\n\n` +
      `Board Exam Strategy:\n• Revise definitions, rules, and worked examples from ${subj.book_title_en}.\n• Syllabus-aligned practice content (verified past board PYQs are managed separately).`,
    definitions_hi:
      `• ${ch.title_hi}: ${ch.unit_hi} का निर्धारित UPMSP कक्षा 10 अध्याय (${ch.marks_weightage})।\n` +
      `• प्रमुख शब्दावली एवं बिंदु:\n${bulletsHi}`,
    definitions_en:
      `• ${ch.title_en}: Prescribed UPMSP Class 10 chapter under ${ch.unit_en} (${ch.marks_weightage}).\n` +
      `• Core Terms & Concepts:\n${bulletsEn}`,
    short_2m: [
      {
        q_hi: `"${ch.title_hi}" अध्याय में "${firstHi}" का संक्षिप्त परिचय लिखिए।`,
        q_en: `Briefly introduce "${firstEn}" from the chapter "${ch.title_en}".`,
        a_hi: `UPMSP कक्षा 10 (${subj.name_hi}) के अध्याय "${ch.title_hi}" के अंतर्गत "${firstHi}" एक प्रमुख अवधारणा है। बोर्ड परीक्षा में 2 अंक के उत्तर में इसकी सटीक परिभाषा तथा 1 स्पष्ट उदाहरण लिखें।`,
        a_en: `In UPMSP Class 10 (${subj.name_en}), "${firstEn}" is a core concept of "${ch.title_en}". For a 2-mark answer, state the crisp definition with one textbook example.`,
      },
      {
        q_hi: `"${ch.title_hi}" अध्याय किस इकाई के अंतर्गत है तथा इसके दो मुख्य अध्ययन बिंदु लिखिए।`,
        q_en: `Under which unit is "${ch.title_en}" placed, and what are two of its main study points?`,
        a_hi: `यह अध्याय इकाई "${ch.unit_hi}" (${ch.marks_weightage}) के अंतर्गत आता है। इसके दो मुख्य बिंदु हैं: (1) ${firstHi} तथा (2) ${secondHi}।`,
        a_en: `This chapter belongs to "${ch.unit_en}" (${ch.marks_weightage}). Two key study points are: (1) ${firstEn} and (2) ${secondEn}.`,
      },
    ],
    medium_3m: [
      {
        q_hi: `"${ch.title_hi}" के मुख्य पाठ्यक्रम बिंदुओं को उदाहरण सहित स्पष्ट कीजिए।`,
        q_en: `Explain the main syllabus concepts of "${ch.title_en}" with examples.`,
        a_hi: `अध्याय ${ch.chapter_number} ("${ch.title_hi}") के प्रमुख बिंदु:\n${bulletsHi}\n\nसारांश व्याख्या: ${ch.syllabus_notes_hi}\n(3 अंक के प्रश्न में 3 स्पष्ट बिंदु लिखकर मुख्य शब्दों को रेखांकित करें।)`,
        a_en: `Key concepts of Chapter ${ch.chapter_number} ("${ch.title_en}"):\n${bulletsEn}\n\nConceptual summary: ${ch.syllabus_notes_en}\n(Present 3 clear points for full 3-mark credit.)`,
      },
    ],
    long_5m: [
      {
        q_hi: `"${ch.title_hi}" का विस्तृत विश्लेषण, प्रमुख सिद्धांत/तथ्य एवं बोर्ड उत्तर लेखन संरचना समझाइए।`,
        q_en: `Write a comprehensive analysis of "${ch.title_en}" covering key principles, facts, and exam structure.`,
        a_hi:
          `1. परिचय: "${ch.title_hi}" विषय ${subj.name_hi} की इकाई "${ch.unit_hi}" का महत्वपूर्ण अध्याय है (${ch.marks_weightage})।\n\n` +
          `2. प्रमुख अध्ययन बिंदु:\n${bulletsHi}\n\n` +
          `3. विस्तृत व्याख्या:\n${ch.syllabus_notes_hi}\n\n` +
          `4. परीक्षा लेखन सुझाव:\n5 अंक के दीर्घ उत्तर में भूमिका, क्रमांकित उप-शीर्षक, आवश्यक उदाहरण/सूत्र/चित्र तथा संक्षिप्त निष्कर्ष अवश्य लिखें।`,
        a_en:
          `1. Introduction: "${ch.title_en}" is an essential chapter under "${ch.unit_en}" in ${subj.name_en} (${ch.marks_weightage}).\n\n` +
          `2. Detailed Points:\n${bulletsEn}\n\n` +
          `3. Comprehensive Explanation:\n${ch.syllabus_notes_en}\n\n` +
          `4. Exam Presentation:\nStructure 5-mark answers with an introduction, numbered headings, examples/formulas/diagrams, and a crisp conclusion.`,
      },
    ],
    important_board: [
      {
        q_hi: `बोर्ड परीक्षा 2026-27 हेतु अध्याय ${ch.chapter_number} ("${ch.title_hi}") के सर्वाधिक महत्वपूर्ण प्रश्न-क्षेत्र कौन-से हैं?`,
        q_en: `Which high-priority topics from Chapter ${ch.chapter_number} ("${ch.title_en}") are most important for the 2026-27 board exam?`,
        a_hi:
          `इकाई: ${ch.unit_hi} (${ch.marks_weightage})\nमुख्य परीक्षा बिंदु:\n${bulletsHi}\n\nअभ्यास रणनीति: प्रत्येक बिंदु की परिभाषा, 2M/3M/5M उत्तर संरचना और अध्याय के OMR बहुविकल्पीय प्रश्नों का नियमित अभ्यास करें।`,
        a_en:
          `Unit: ${ch.unit_en} (${ch.marks_weightage})\nPriority Exam Topics:\n${bulletsEn}\n\nRevision Strategy: Practice definitions, 2M/3M/5M structured answers, and chapter OMR MCQs.`,
      },
    ],
    mcqs: [
      {
        q_hi: `UPMSP कक्षा 10 (${subj.name_hi}) पाठ्यक्रम 2026-27 में "${ch.title_hi}" किस इकाई/खण्ड के अंतर्गत आता है?`,
        q_en: `Under the UPMSP Class 10 (${subj.name_en}) 2026-27 syllabus, "${ch.title_en}" belongs to which unit/section?`,
        options_hi: [
          ch.unit_hi,
          distinctUnitsHi[0] || 'अन्य इकाई A',
          distinctUnitsHi[1] || 'अन्य इकाई B',
          distinctUnitsHi[2] || 'अन्य इकाई C',
        ],
        options_en: [
          ch.unit_en,
          distinctUnitsEn[0] || 'Other Unit A',
          distinctUnitsEn[1] || 'Other Unit B',
          distinctUnitsEn[2] || 'Other Unit C',
        ],
        correct: 'A',
        exp_hi: `UPMSP 2026-27 पाठ्यक्रम के अनुसार "${ch.title_hi}" इकाई "${ch.unit_hi}" के अंतर्गत है।`,
        exp_en: `Per UPMSP 2026-27 syllabus, "${ch.title_en}" is included in "${ch.unit_en}".`,
      },
      {
        q_hi: `निम्नलिखित में से कौन-सा विषय-बिंदु अध्याय ${ch.chapter_number} ("${ch.title_hi}") का प्रमुख भाग है?`,
        q_en: `Which of the following topics is a core part of Chapter ${ch.chapter_number} ("${ch.title_en}")?`,
        options_hi: [
          splitTopics(d1.syllabus_notes_hi)[0] || d1.title_hi,
          firstHi,
          splitTopics(d2.syllabus_notes_hi)[0] || d2.title_hi,
          splitTopics(d3.syllabus_notes_hi)[0] || d3.title_hi,
        ],
        options_en: [
          splitTopics(d1.syllabus_notes_en)[0] || d1.title_en,
          firstEn,
          splitTopics(d2.syllabus_notes_en)[0] || d2.title_en,
          splitTopics(d3.syllabus_notes_en)[0] || d3.title_en,
        ],
        correct: 'B',
        exp_hi: `"${firstHi}" अध्याय ${ch.chapter_number} ("${ch.title_hi}") का मुख्य पाठ्यक्रम बिंदु है।`,
        exp_en: `"${firstEn}" is a core syllabus topic of Chapter ${ch.chapter_number} ("${ch.title_en}").`,
      },
      {
        q_hi: `${subj.name_hi} (कक्षा 10) में "${secondHi}" का अध्ययन किस अध्याय में किया जाता है?`,
        q_en: `In Class 10 ${subj.name_en}, "${secondEn}" is studied in which chapter?`,
        options_hi: [d1.title_hi, d2.title_hi, ch.title_hi, d3.title_hi],
        options_en: [d1.title_en, d2.title_en, ch.title_en, d3.title_en],
        correct: 'C',
        exp_hi: `"${secondHi}" का अध्ययन अध्याय ${ch.chapter_number} ("${ch.title_hi}") में किया जाता है।`,
        exp_en: `"${secondEn}" is covered in Chapter ${ch.chapter_number} ("${ch.title_en}").`,
      },
      {
        q_hi: `UPMSP कक्षा 10 (${subj.name_hi}, कोड ${subj.code}) की लिखित परीक्षा कितने अंकों की होती है?`,
        q_en: `How many marks is the written theory examination for UPMSP Class 10 ${subj.name_en} (Code ${subj.code})?`,
        options_hi: ['50 अंक', '60 अंक', '80 अंक', `${subj.theory_marks} अंक`],
        options_en: ['50 Marks', '60 Marks', '80 Marks', `${subj.theory_marks} Marks`],
        correct: 'D',
        exp_hi: `UPMSP कक्षा 10 में ${subj.name_hi} की लिखित परीक्षा ${subj.theory_marks} अंक (20 OMR + 50 वर्णनात्मक) तथा आंतरिक मूल्यांकन ${subj.internal_marks} अंक का होता है।`,
        exp_en: `UPMSP Class 10 ${subj.name_en} carries ${subj.theory_marks} marks in written theory and ${subj.internal_marks} marks in internal assessment.`,
      },
    ],
    summary_hi: `अध्याय ${ch.chapter_number} ("${ch.title_hi}") — ${ch.unit_hi} (${ch.marks_weightage}): ${ch.syllabus_notes_hi}`,
    summary_en: `Chapter ${ch.chapter_number} ("${ch.title_en}") — ${ch.unit_en} (${ch.marks_weightage}): ${ch.syllabus_notes_en}`,
  };
}

export function getStudyPackForChapter(ch: SeedChapter): ChapterStudyPack {
  return PACK_MAP.get(`${ch.subject_id}:${ch.chapter_number}`) || buildFallbackPack(ch);
}

export function getAll121StudyPacks(): { chapter: SeedChapter; pack: ChapterStudyPack; authored: boolean }[] {
  return OFFICIAL_SYLLABUS_2026_27.map((chapter) => ({
    chapter,
    pack: getStudyPackForChapter(chapter),
    authored: hasAuthoredStudyPack(chapter.subject_id, chapter.chapter_number),
  }));
}

function formatQaBlock(
  items: ChapterQaItem[],
  marksLabelHi: string,
  marksLabelEn: string,
  hindiOnly = false
): string {
  return items
    .map((qa, idx) =>
      hindiOnly
        ? `प्रश्न ${idx + 1} (${marksLabelHi}): ${qa.q_hi}\n\nउत्तर: ${qa.a_hi}`
        : `प्रश्न ${idx + 1} (${marksLabelHi} / ${marksLabelEn}): ${qa.q_hi}\n` +
          `Q${idx + 1}: ${qa.q_en}\n\n` +
          `उत्तर (हिन्दी): ${qa.a_hi}\n` +
          `Answer (English): ${qa.a_en}`
    )
    .join('\n\n────────────────────────\n\n');
}

export function buildStudySystemMaterials(): SeedMaterialItem[] {
  const items: SeedMaterialItem[] = [];

  for (const { chapter: ch, pack } of getAll121StudyPacks()) {
    const isHindiOnly = ch.subject_id === 'hindi';
    const noteBodyHi =
      `${pack.notes_hi}\n\n` +
      `━━━ महत्वपूर्ण परिभाषाएँ एवं मुख्य बिंदु ━━━\n${pack.definitions_hi}\n\n` +
      `━━━ त्वरित रिवीजन सारांश ━━━\n${pack.summary_hi}`;
    // 1. Complete Chapter Notes (Hindi-only for Hindi subject; bilingual for others)
    items.push({
      subject_id: ch.subject_id,
      chapter_number: ch.chapter_number,
      category: 'note',
      content_label: 'practice',
      title_hi: `संपूर्ण अध्याय नोट्स (${ch.chapter_number}): ${ch.title_hi}`,
      title_en: isHindiOnly
        ? `संपूर्ण अध्याय नोट्स (${ch.chapter_number}): ${ch.title_hi}`
        : `Complete Chapter Notes (Ch ${ch.chapter_number}): ${ch.title_en}`,
      content_hi: noteBodyHi,
      content_en: isHindiOnly
        ? noteBodyHi
        : `${pack.notes_en}\n\n` +
          `━━━ Important Definitions & Key Terms ━━━\n${pack.definitions_en}\n\n` +
          `━━━ Quick Revision Summary ━━━\n${pack.summary_en}`,
      answer_hi: '',
      answer_en: '',
      is_premium: 0,
    });

    // 2. Short Q&A (2 Marks) -> stored in `very_short_answer`
    for (const qa of pack.short_2m) {
      items.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'very_short_answer',
        content_label: 'practice',
        title_hi: qa.q_hi,
        title_en: qa.q_en,
        content_hi: `लघु प्रश्न (2 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`,
        content_en: `Short Question (2 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`,
        answer_hi: qa.a_hi,
        answer_en: qa.a_en,
        is_premium: 0,
      });
    }

    // 3. Medium Q&A (3 Marks) -> stored in `short_answer`
    for (const qa of pack.medium_3m) {
      items.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'short_answer',
        content_label: 'practice',
        title_hi: qa.q_hi,
        title_en: qa.q_en,
        content_hi: `मध्यम उत्तरीय प्रश्न (3 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`,
        content_en: `Medium Answer Question (3 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`,
        answer_hi: qa.a_hi,
        answer_en: qa.a_en,
        is_premium: 0,
      });
    }

    // 4. Long Q&A (5 Marks) -> stored in `long_answer`
    for (const qa of pack.long_5m) {
      items.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'long_answer',
        content_label: 'practice',
        title_hi: qa.q_hi,
        title_en: qa.q_en,
        content_hi: `दीर्घ उत्तरीय प्रश्न (5 अंक) · अध्याय ${ch.chapter_number}: ${ch.title_hi}`,
        content_en: `Long Answer Question (5 Marks) · Chapter ${ch.chapter_number}: ${ch.title_en}`,
        answer_hi: qa.a_hi,
        answer_en: qa.a_en,
        is_premium: 0,
      });
    }

    // 5. Important Board Examination Questions -> stored in `important_qa`
    for (const qa of pack.important_board) {
      items.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'important_qa',
        content_label: 'practice',
        title_hi: qa.q_hi,
        title_en: qa.q_en,
        content_hi: `महत्वपूर्ण बोर्ड परीक्षा प्रश्न · अध्याय ${ch.chapter_number}: ${ch.title_hi}`,
        content_en: `Important Board Exam Question · Chapter ${ch.chapter_number}: ${ch.title_en}`,
        answer_hi: qa.a_hi,
        answer_en: qa.a_en,
        is_premium: 0,
      });
    }
  }

  return items;
}

export function buildStudySystemMcqs(): SeedMcqItem[] {
  const items: SeedMcqItem[] = [];
  for (const { chapter: ch, pack } of getAll121StudyPacks()) {
    for (const m of pack.mcqs) {
      items.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        content_label: 'practice',
        question_hi: m.q_hi,
        question_en: m.q_en,
        option_a_hi: m.options_hi[0],
        option_b_hi: m.options_hi[1],
        option_c_hi: m.options_hi[2],
        option_d_hi: m.options_hi[3],
        option_a_en: m.options_en[0],
        option_b_en: m.options_en[1],
        option_c_en: m.options_en[2],
        option_d_en: m.options_en[3],
        correct_option: m.correct,
        explanation_hi: m.exp_hi,
        explanation_en: m.exp_en,
        is_premium: 0,
      });
    }
  }
  return items;
}

export function buildStudySystemNotes(): SeedStudyNoteItem[] {
  return getAll121StudyPacks().map(({ chapter: ch, pack }) => {
    const isHindiOnly = ch.subject_id === 'hindi';
    const shortCombined = [
      isHindiOnly
        ? '【 2 अंक — लघु उत्तरीय प्रश्न 】'
        : '【 2 अंक — लघु उत्तरीय प्रश्न / Short Questions (2 Marks) 】',
      formatQaBlock(pack.short_2m, '2 अंक', '2 Marks', isHindiOnly),
      '',
      isHindiOnly
        ? '【 3 अंक — मध्यम उत्तरीय प्रश्न 】'
        : '【 3 अंक — मध्यम उत्तरीय प्रश्न / Medium Questions (3 Marks) 】',
      formatQaBlock(pack.medium_3m, '3 अंक', '3 Marks', isHindiOnly),
    ].join('\n\n');

    const longCombined = formatQaBlock(pack.long_5m, '5 अंक', '5 Marks', isHindiOnly);
    const importantCombined = formatQaBlock(
      pack.important_board,
      'महत्वपूर्ण बोर्ड प्रश्न',
      'Important Board Exam',
      isHindiOnly
    );

    const mcqs: NoteMcqItem[] = pack.mcqs.map((m) =>
      isHindiOnly
        ? {
            question: m.q_hi,
            options: [
              m.options_hi[0],
              m.options_hi[1],
              m.options_hi[2],
              m.options_hi[3],
            ] as [string, string, string, string],
            correctAnswer: m.correct,
            explanation: m.exp_hi,
          }
        : {
            question: `${m.q_hi} / ${m.q_en}`,
            options: [
              `${m.options_hi[0]} (${m.options_en[0]})`,
              `${m.options_hi[1]} (${m.options_en[1]})`,
              `${m.options_hi[2]} (${m.options_en[2]})`,
              `${m.options_hi[3]} (${m.options_en[3]})`,
            ] as [string, string, string, string],
            correctAnswer: m.correct,
            explanation: `${m.exp_hi}\n${m.exp_en}`,
          }
    );

    return {
      subject: ch.subject_id,
      chapter_number: ch.chapter_number,
      chapter: isHindiOnly
        ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}`
        : `अध्याय ${ch.chapter_number}: ${ch.title_hi} (${ch.title_en})`,
      title: isHindiOnly
        ? `अध्याय ${ch.chapter_number}: ${ch.title_hi}`
        : `अध्याय ${ch.chapter_number}: ${ch.title_hi} — ${ch.title_en}`,
      introduction: isHindiOnly
        ? `【 सरल हिन्दी नोट्स 】\n${pack.notes_hi}`
        : `【 सरल हिन्दी नोट्स 】\n${pack.notes_hi}\n\n【 English Notes 】\n${pack.notes_en}`,
      definitions: isHindiOnly
        ? `【 महत्वपूर्ण परिभाषाएँ एवं मुख्य बिंदु 】\n${pack.definitions_hi}`
        : `【 महत्वपूर्ण परिभाषाएँ एवं सूत्र (हिन्दी) 】\n${pack.definitions_hi}\n\n【 Important Definitions & Key Terms (English) 】\n${pack.definitions_en}`,
      short_answers: shortCombined,
      long_answers: longCombined,
      important_questions: importantCombined,
      mcqs,
      summary: isHindiOnly
        ? `【 हिन्दी सारांश 】\n${pack.summary_hi}`
        : `【 हिन्दी सारांश 】\n${pack.summary_hi}\n\n【 English Summary 】\n${pack.summary_en}`,
      source: STUDY_SYSTEM_SOURCE,
      verified: 0,
      published: 1,
      is_premium: 0,
    };
  });
}
