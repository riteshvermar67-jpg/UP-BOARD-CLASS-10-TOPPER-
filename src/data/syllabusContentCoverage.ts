import type { SubjectId } from '../types.ts';
import { OFFICIAL_SYLLABUS_2026_27, SUBJECT_MAP, type SeedChapter } from './syllabus.ts';
import type { SeedMaterialItem, SeedMcqItem } from './cmsSeedData.ts';

/**
 * Maps legacy 73-chapter seed numbers to the expanded 121-chapter official 2026-27 syllabus numbers
 * so all previously authored practice notes, Q&As, and MCQs stay linked to the exact right chapter.
 */
const LEGACY_TO_V2_CHAPTER_MAP: Record<SubjectId, Record<number, number>> = {
  hindi: {
    1: 1,
    2: 2,
    3: 3,
    4: 4,
    5: 6,
    6: 7,
    7: 8,
    8: 9,
    9: 10,
    10: 11,
    11: 12,
    12: 13,
    13: 14,
    14: 15,
    15: 16,
    16: 17,
    17: 18,
    18: 21,
    19: 25,
    20: 26,
    21: 29,
  },
  english: {
    1: 1,
    2: 2,
    3: 3,
    4: 4,
    5: 5,
    6: 6,
    7: 10,
    8: 15,
    9: 20,
    10: 25,
    11: 31,
  },
  maths: {},
  science: {},
  social_science: {
    1: 1,
    2: 2,
    3: 3,
    4: 6,
    5: 8,
    6: 10,
    7: 13,
    8: 15,
    9: 18,
    10: 20,
  },
  drawing: {
    1: 1,
    2: 6,
    3: 9,
    4: 4,
  },
};

export function remapLegacyChapterNumber(subjectId: SubjectId, chapterNumber: number): number {
  const map = LEGACY_TO_V2_CHAPTER_MAP[subjectId];
  return map[chapterNumber] ?? chapterNumber;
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

/**
 * Guarantees every single one of the 121 official 2026-27 UP Board chapters has:
 * - Chapter Notes (note)
 * - Short Questions & Answers (short_answer)
 * - Long Questions & Answers (long_answer)
 * - Important Questions (important_qa)
 * Strictly tagged `content_label: 'practice'` — never claiming to be verified board PYQs.
 */
export function buildCompleteSyllabusPracticeMaterials(
  baseMaterials: SeedMaterialItem[]
): SeedMaterialItem[] {
  const remapped: SeedMaterialItem[] = baseMaterials.map((m) => ({
    ...m,
    chapter_number: remapLegacyChapterNumber(m.subject_id, m.chapter_number),
  }));

  const hasKey = new Set<string>();
  for (const item of remapped) {
    hasKey.add(`${item.subject_id}:${item.chapter_number}:${item.category}`);
  }

  const additions: SeedMaterialItem[] = [];

  for (const ch of OFFICIAL_SYLLABUS_2026_27) {
    const subj = SUBJECT_MAP[ch.subject_id];
    const topicsHi = splitTopics(ch.syllabus_notes_hi);
    const topicsEn = splitTopics(ch.syllabus_notes_en);
    const bulletHi = (topicsHi.length > 0 ? topicsHi : [ch.syllabus_notes_hi])
      .map((t, i) => `${i + 1}. ${t}`)
      .join('\n');
    const bulletEn = (topicsEn.length > 0 ? topicsEn : [ch.syllabus_notes_en])
      .map((t, i) => `${i + 1}. ${t}`)
      .join('\n');

    const keyPrefix = `${ch.subject_id}:${ch.chapter_number}`;

    // 1. Chapter Notes
    if (!hasKey.has(`${keyPrefix}:note`)) {
      additions.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'note',
        content_label: 'practice',
        title_hi: `अध्याय नोट्स (${ch.chapter_number}): ${ch.title_hi}`,
        title_en: `Chapter Notes (Ch ${ch.chapter_number}): ${ch.title_en}`,
        content_hi:
          `विषय: ${subj.name_hi} (कोड ${subj.code}) · इकाई: ${ch.unit_hi}\n` +
          `अंक भार (UPMSP 2026-27): ${ch.marks_weightage}\n\n` +
          `मुख्य पाठ्यक्रम बिंदु (अभ्यास सारांश):\n${bulletHi}\n\n` +
          `अध्ययन रणनीति:\n` +
          `• आधिकारिक पाठ्यपुस्तक (${subj.book_title_hi}) से इस अध्याय की सभी परिभाषाएँ, उदाहरण व मुख्य शब्द रेखांकित करें।\n` +
          `• बोर्ड परीक्षा पैटर्न (${subj.exam_pattern_hi}) के अनुसार OMR बहुविकल्पीय एवं वर्णनात्मक दोनों प्रकार के प्रश्नों का अभ्यास करें।\n` +
          `• नोट: यह पाठ्यक्रम-आधारित अभ्यास सामग्री (Practice) है; सत्यापित बोर्ड प्रश्न-पत्र एडमिन द्वारा अलग से अपलोड किए जाते हैं।`,
        content_en:
          `Subject: ${subj.name_en} (Code ${subj.code}) · Unit: ${ch.unit_en}\n` +
          `Marks Weightage (UPMSP 2026-27): ${ch.marks_weightage}\n\n` +
          `Key Syllabus Topics (Practice Summary):\n${bulletEn}\n\n` +
          `Study Strategy:\n` +
          `• Revise definitions, concepts, and worked examples from ${subj.book_title_en}.\n` +
          `• Practice both OMR objective and descriptive writing per the UPMSP pattern (${subj.exam_pattern_en}).\n` +
          `• Note: Syllabus-aligned practice guide (not an official past board paper).`,
        answer_hi: '',
        answer_en: '',
        is_premium: 0,
      });
    }

    // 2. Short Questions & Answers
    if (!hasKey.has(`${keyPrefix}:short_answer`)) {
      additions.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'short_answer',
        content_label: 'practice',
        title_hi: `"${ch.title_hi}" अध्याय के मुख्य विषय-बिंदु संक्षेप में स्पष्ट कीजिए।`,
        title_en: `Briefly explain the core syllabus concepts of "${ch.title_en}".`,
        content_hi: `लघु उत्तरीय अभ्यास प्रश्न (अध्याय ${ch.chapter_number} · ${ch.unit_hi})`,
        content_en: `Short Answer Practice Question (Chapter ${ch.chapter_number} · ${ch.unit_en})`,
        answer_hi:
          `UPMSP कक्षा 10 पाठ्यक्रम 2026-27 के अंतर्गत "${ch.title_hi}" (${ch.unit_hi}) का प्रमुख अध्ययन क्षेत्र:\n` +
          `${ch.syllabus_notes_hi}\n\n` +
          `संक्षिप्त उत्तर लेखन बिंदु:\n${bulletHi}\n` +
          `(बोर्ड परीक्षा में लघु उत्तरीय प्रश्न का उत्तर 30–50 शब्दों में बिंदुवार एवं स्पष्ट भाषा में लिखें।)`,
        answer_en:
          `Under the UPMSP Class 10 2026-27 syllabus, "${ch.title_en}" (${ch.unit_en}) focuses on:\n` +
          `${ch.syllabus_notes_en}\n\n` +
          `Key Short-Answer Points:\n${bulletEn}\n` +
          `(Write concise 30–50 word structured points in the board examination.)`,
        is_premium: 0,
      });
    }

    // 3. Long Questions & Answers
    if (!hasKey.has(`${keyPrefix}:long_answer`)) {
      additions.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'long_answer',
        content_label: 'practice',
        title_hi: `"${ch.title_hi}" का विस्तृत विश्लेषण, प्रमुख अवधारणाएँ एवं परीक्षा प्रस्तुति लिखिए।`,
        title_en: `Write a detailed analysis of "${ch.title_en}", covering key concepts and exam presentation.`,
        content_hi: `दीर्घ उत्तरीय अभ्यास प्रश्न (अध्याय ${ch.chapter_number} · ${ch.marks_weightage})`,
        content_en: `Long Answer Practice Question (Chapter ${ch.chapter_number} · ${ch.marks_weightage})`,
        answer_hi:
          `1. परिचय एवं पाठ्यक्रम स्थान:\n"${ch.title_hi}" विषय ${subj.name_hi} की इकाई "${ch.unit_hi}" का निर्धारित अध्याय है (अंक भार: ${ch.marks_weightage})।\n\n` +
          `2. विस्तृत मुख्य बिंदु:\n${bulletHi}\n\n` +
          `3. संदर्भ एवं व्याख्या:\n${ch.syllabus_notes_hi}\n\n` +
          `4. निष्कर्ष व बोर्ड उत्तर संरचना:\nदीर्घ उत्तरीय उत्तर को भूमिका, शीर्षकवार मुख्य बिंदु, आवश्यक सूत्र/उदाहरण/चित्र तथा संक्षिप्त निष्कर्ष में बाँटकर लिखें ताकि पूरे अंक प्राप्त हों।`,
        answer_en:
          `1. Introduction & Syllabus Context:\n"${ch.title_en}" is a prescribed chapter under "${ch.unit_en}" in ${subj.name_en} (${ch.marks_weightage}).\n\n` +
          `2. Detailed Key Points:\n${bulletEn}\n\n` +
          `3. Conceptual Explanation:\n${ch.syllabus_notes_en}\n\n` +
          `4. Board Exam Writing Format:\nStructure long answers with an introduction, numbered subheadings, relevant formulas/examples/diagrams, and a concise conclusion.`,
        is_premium: 0,
      });
    }

    // 4. Important Questions
    if (!hasKey.has(`${keyPrefix}:important_qa`)) {
      additions.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        category: 'important_qa',
        content_label: 'practice',
        title_hi: `अध्याय ${ch.chapter_number} (${ch.title_hi}) से परीक्षा के लिए सबसे महत्वपूर्ण अध्ययन बिंदु कौन-से हैं?`,
        title_en: `What are the highest-priority exam preparation points from Chapter ${ch.chapter_number} (${ch.title_en})?`,
        content_hi: `महत्वपूर्ण अभ्यास प्रश्न (अध्याय ${ch.chapter_number} · ${ch.unit_hi})`,
        content_en: `Important Practice Question (Chapter ${ch.chapter_number} · ${ch.unit_en})`,
        answer_hi:
          `"${ch.title_hi}" के लिए उच्च-प्राथमिकता अभ्यास बिंदु (${ch.marks_weightage}):\n` +
          `${bulletHi}\n\n` +
          `अभ्यास सुझाव:\n• प्रत्येक मुख्य परिभाषा, नियम व उदाहरण को लिखकर दोहराएँ।\n• इस अध्याय के MCQ अभ्यास और प्रैक्टिस टेस्ट से अपनी तैयारी की जाँच करें।`,
        answer_en:
          `High-priority exam study points for "${ch.title_en}" (${ch.marks_weightage}):\n` +
          `${bulletEn}\n\n` +
          `Revision Tip:\n• Practice writing key definitions, rules, and textbook examples, then attempt the chapter MCQ practice test.`,
        is_premium: 0,
      });
    }
  }

  return [...remapped, ...additions];
}

/**
 * Guarantees every single one of the 121 official 2026-27 chapters has at least 3 chapter-specific
 * syllabus practice MCQs so both MCQ Practice and Chapter Practice Tests work on every chapter.
 */
export function buildCompleteSyllabusPracticeMcqs(baseMcqs: SeedMcqItem[]): SeedMcqItem[] {
  const remapped: SeedMcqItem[] = baseMcqs.map((q) => ({
    ...q,
    chapter_number: remapLegacyChapterNumber(q.subject_id, q.chapter_number),
  }));

  const seenMcqKey = new Set<string>();
  const dedupedBase: SeedMcqItem[] = [];
  for (const q of remapped) {
    const uniq = `${q.subject_id}:${q.question_hi.trim()}`;
    if (!seenMcqKey.has(uniq)) {
      seenMcqKey.add(uniq);
      dedupedBase.push(q);
    }
  }

  const countByChapter = new Map<string, number>();
  for (const q of dedupedBase) {
    const key = `${q.subject_id}:${q.chapter_number}`;
    countByChapter.set(key, (countByChapter.get(key) || 0) + 1);
  }

  const chaptersBySubject = new Map<SubjectId, SeedChapter[]>();
  for (const ch of OFFICIAL_SYLLABUS_2026_27) {
    const arr = chaptersBySubject.get(ch.subject_id) || [];
    arr.push(ch);
    chaptersBySubject.set(ch.subject_id, arr);
  }

  const additions: SeedMcqItem[] = [];

  for (const ch of OFFICIAL_SYLLABUS_2026_27) {
    const key = `${ch.subject_id}:${ch.chapter_number}`;
    const existingCount = countByChapter.get(key) || 0;
    if (existingCount >= 3) continue;

    const subj = SUBJECT_MAP[ch.subject_id];
    const subjectChapters = chaptersBySubject.get(ch.subject_id) || [];
    const distinctUnits = Array.from(new Set(subjectChapters.map((c) => c.unit_hi)));
    const distinctUnitsEn = Array.from(new Set(subjectChapters.map((c) => c.unit_en)));

    const otherUnitsHi = distinctUnits.filter((u) => u !== ch.unit_hi);
    const otherUnitsEn = distinctUnitsEn.filter((u) => u !== ch.unit_en);
    const fallbackUnitsHi = ['अन्य पाठ्यक्रम इकाई 1', 'अन्य पाठ्यक्रम इकाई 2', 'अन्य पाठ्यक्रम इकाई 3'];
    const fallbackUnitsEn = ['Other Syllabus Unit 1', 'Other Syllabus Unit 2', 'Other Syllabus Unit 3'];

    const unitDistractorsHi = [
      otherUnitsHi[0] || fallbackUnitsHi[0],
      otherUnitsHi[1] || fallbackUnitsHi[1],
      otherUnitsHi[2] || fallbackUnitsHi[2],
    ];
    const unitDistractorsEn = [
      otherUnitsEn[0] || fallbackUnitsEn[0],
      otherUnitsEn[1] || fallbackUnitsEn[1],
      otherUnitsEn[2] || fallbackUnitsEn[2],
    ];

    const otherChapters = subjectChapters.filter((c) => c.chapter_number !== ch.chapter_number);
    const chDistractors = [
      otherChapters[(ch.chapter_number + 1) % otherChapters.length] || ch,
      otherChapters[(ch.chapter_number + 3) % otherChapters.length] || ch,
      otherChapters[(ch.chapter_number + 5) % otherChapters.length] || ch,
    ];

    const topicsHi = splitTopics(ch.syllabus_notes_hi);
    const topicsEn = splitTopics(ch.syllabus_notes_en);
    const mainTopicHi = topicsHi[0] || ch.syllabus_notes_hi.slice(0, 75);
    const mainTopicEn = topicsEn[0] || ch.syllabus_notes_en.slice(0, 75);

    const otherTopicsHi = chDistractors.map(
      (d) => splitTopics(d.syllabus_notes_hi)[0] || d.title_hi
    );
    const otherTopicsEn = chDistractors.map(
      (d) => splitTopics(d.syllabus_notes_en)[0] || d.title_en
    );

    const candidateMcqs: SeedMcqItem[] = [
      {
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        content_label: 'practice',
        question_hi: `UPMSP कक्षा 10 (${subj.name_hi}) पाठ्यक्रम 2026-27 में "${ch.title_hi}" किस खण्ड/इकाई के अंतर्गत आता है?`,
        question_en: `Under the UPMSP Class 10 (${subj.name_en}) 2026-27 syllabus, "${ch.title_en}" belongs to which unit/section?`,
        option_a_hi: ch.unit_hi,
        option_b_hi: unitDistractorsHi[0],
        option_c_hi: unitDistractorsHi[1],
        option_d_hi: unitDistractorsHi[2],
        option_a_en: ch.unit_en,
        option_b_en: unitDistractorsEn[0],
        option_c_en: unitDistractorsEn[1],
        option_d_en: unitDistractorsEn[2],
        correct_option: 'A',
        explanation_hi: `पाठ्यक्रम 2026-27 के अनुसार "${ch.title_hi}" को "${ch.unit_hi}" के अंतर्गत निर्धारित किया गया है।`,
        explanation_en: `According to the 2026-27 UPMSP syllabus, "${ch.title_en}" is placed under "${ch.unit_en}".`,
        is_premium: 0,
      },
      {
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        content_label: 'practice',
        question_hi: `निम्नलिखित में से कौन-सा प्रमुख विषय-बिंदु अध्याय ${ch.chapter_number} ("${ch.title_hi}") से सीधा संबंधित है?`,
        question_en: `Which of the following key syllabus topics directly belongs to Chapter ${ch.chapter_number} ("${ch.title_en}")?`,
        option_a_hi: otherTopicsHi[0],
        option_b_hi: mainTopicHi,
        option_c_hi: otherTopicsHi[1],
        option_d_hi: otherTopicsHi[2],
        option_a_en: otherTopicsEn[0],
        option_b_en: mainTopicEn,
        option_c_en: otherTopicsEn[1],
        option_d_en: otherTopicsEn[2],
        correct_option: 'B',
        explanation_hi: `"${mainTopicHi}" अध्याय ${ch.chapter_number} (${ch.title_hi}) के निर्धारित पाठ्यक्रम बिंदुओं का प्रमुख भाग है।`,
        explanation_en: `"${mainTopicEn}" is a core syllabus topic of Chapter ${ch.chapter_number} (${ch.title_en}).`,
        is_premium: 0,
      },
      {
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        content_label: 'practice',
        question_hi: `UPMSP कक्षा 10 (${subj.name_hi}) अध्याय ${ch.chapter_number} में "${topicsHi[1] || mainTopicHi}" किस पाठ से सम्बद्ध है?`,
        question_en: `In UPMSP Class 10 (${subj.name_en}), the topic "${topicsEn[1] || mainTopicEn}" is studied under which chapter?`,
        option_a_hi: chDistractors[0].title_hi,
        option_b_hi: chDistractors[1].title_hi,
        option_c_hi: ch.title_hi,
        option_d_hi: chDistractors[2].title_hi,
        option_a_en: chDistractors[0].title_en,
        option_b_en: chDistractors[1].title_en,
        option_c_en: ch.title_en,
        option_d_en: chDistractors[2].title_en,
        correct_option: 'C',
        explanation_hi: `"${topicsHi[1] || mainTopicHi}" का अध्ययन अध्याय ${ch.chapter_number} — "${ch.title_hi}" (${ch.unit_hi}) के अंतर्गत किया जाता है।`,
        explanation_en: `"${topicsEn[1] || mainTopicEn}" is covered in Chapter ${ch.chapter_number} — "${ch.title_en}" (${ch.unit_en}).`,
        is_premium: 0,
      },
    ];

    const needed = 3 - existingCount;
    for (let i = 0; i < needed; i++) {
      additions.push(candidateMcqs[i]);
    }
  }

  return [...dedupedBase, ...additions];
}
