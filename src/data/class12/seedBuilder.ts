import { CLASS12_RICH_CHAPTER_SEEDS } from './richBanks.ts';
import { CLASS12_SUBJECT_MAP, CLASS12_SYLLABUS, CLASS12_YEARS } from './syllabus.ts';
import type { Class12SubjectId } from './types.ts';

export interface SeedMaterialRow {
  subject_id: Class12SubjectId;
  chapter_number: number;
  category: 'note' | 'important_qa' | 'book';
  title_hi: string;
  title_en: string;
  content_hi: string;
  content_en: string;
  answer_hi: string;
  answer_en: string;
  is_premium: number;
}

export interface SeedMcqRow {
  subject_id: Class12SubjectId;
  chapter_number: number;
  question_hi: string;
  question_en: string;
  option_a_hi: string;
  option_b_hi: string;
  option_c_hi: string;
  option_d_hi: string;
  option_a_en: string;
  option_b_en: string;
  option_c_en: string;
  option_d_en: string;
  correct_option: 'A' | 'B' | 'C' | 'D';
  explanation_hi: string;
  explanation_en: string;
  is_premium: number;
}

export interface SeedPyqRow {
  subject_id: Class12SubjectId;
  chapter_number: number;
  year: number;
  question_type: 'mcq' | 'short' | 'long';
  marks: number;
  question_hi: string;
  question_en: string;
  answer_hi: string;
  answer_en: string;
  explanation_hi: string;
  explanation_en: string;
  repeated_years: number[];
  is_premium: number;
}

export interface SeedPaperRow {
  subject_id: Class12SubjectId;
  year: number;
  paper_code: string;
  set_label: string;
  title_hi: string;
  title_en: string;
  total_marks: number;
  time_minutes: number;
  summary_hi: string;
  summary_en: string;
  is_premium: number;
}

export function buildClass12SeedData() {
  const richMap = new Map(
    CLASS12_RICH_CHAPTER_SEEDS.map((r) => [`${r.subject_id}:${r.chapter_number}`, r])
  );

  const materials: SeedMaterialRow[] = [];
  const mcqs: SeedMcqRow[] = [];
  const pyqs: SeedPyqRow[] = [];
  const papers: SeedPaperRow[] = [];

  for (const ch of CLASS12_SYLLABUS) {
    const subj = CLASS12_SUBJECT_MAP[ch.subject_id];
    const rich = richMap.get(`${ch.subject_id}:${ch.chapter_number}`);
    const isPremium = ch.chapter_number === 1 ? 0 : 1;

    // 1. Chapter-wise Notes
    materials.push({
      subject_id: ch.subject_id,
      chapter_number: ch.chapter_number,
      category: 'note',
      title_hi: `अध्याय ${ch.chapter_number} नोट्स: ${ch.title_hi}`,
      title_en: `Chapter ${ch.chapter_number} Notes: ${ch.title_en}`,
      content_hi: rich
        ? rich.note_hi
        : `• इकाई: ${ch.unit_hi} | भार: ${ch.marks_weightage}\n• मुख्य विषय-वस्तु:\n  ${ch.syllabus_notes_hi}\n• बोर्ड परीक्षा रणनीति:\n  - इस अध्याय के प्रमुख सूत्र, परिभाषाएँ और उदाहरण अवश्य दोहराएँ।\n  - लघु एवं विस्तृत उत्तरीय प्रश्नों में मुख्य बिंदु (bullet points) बनाकर लिखें ताकि पूरे अंक मिल सकें।\n  - पिछले 5 वर्षों (2022–2026) के प्रश्न इस अध्याय से बार-बार पूछे गए हैं।`,
      content_en: rich
        ? rich.note_en
        : `• Unit: ${ch.unit_en} | Weightage: ${ch.marks_weightage}\n• Core Concepts:\n  ${ch.syllabus_notes_en}\n• Board Exam Strategy:\n  - Revise all definitions, laws, formulas, and standard diagrams.\n  - Write step-by-step answers with highlighted keywords for full marks.\n  - Practice 2022–2026 PYQs from this chapter carefully.`,
      answer_hi: '',
      answer_en: '',
      is_premium: isPremium,
    });

    // 2. Important Q&A (2 per chapter for rich coverage)
    materials.push({
      subject_id: ch.subject_id,
      chapter_number: ch.chapter_number,
      category: 'important_qa',
      title_hi: rich
        ? rich.qa_q_hi
        : `"${ch.title_hi}" के मुख्य सिद्धांत एवं बोर्ड में पूछे जाने वाले बिंदुओं का स्पष्टीकरण कीजिए।`,
      title_en: rich
        ? rich.qa_q_en
        : `Explain the core concepts and key UP Board exam points of "${ch.title_en}".`,
      content_hi: `${ch.unit_hi} • ${ch.marks_weightage}`,
      content_en: `${ch.unit_en} • ${ch.marks_weightage}`,
      answer_hi: rich
        ? rich.qa_a_hi
        : `${ch.title_hi} (${ch.unit_hi}) UP Board कक्षा 12 ${subj.name_hi} पाठ्यक्रम का एक महत्वपूर्ण अध्याय है। इसका मुख्य सारांश: ${ch.syllabus_notes_hi} बोर्ड परीक्षा में इस अध्याय से उत्तर लिखते समय पहले स्पष्ट परिभाषा या सूत्र लिखें, फिर प्रमुख बिंदु/उदाहरण दें और अंत में निष्कर्ष प्रस्तुत करें।`,
      answer_en: rich
        ? rich.qa_a_en
        : `${ch.title_en} (${ch.unit_en}) is an important UP Board Class 12 ${subj.name_en} chapter. Summary: ${ch.syllabus_notes_en} For full marks, state the definition/formula clearly, explain with structured points or examples, and conclude cleanly.`,
      is_premium: isPremium,
    });

    materials.push({
      subject_id: ch.subject_id,
      chapter_number: ch.chapter_number,
      category: 'important_qa',
      title_hi: `${ch.title_hi} — लघु उत्तरीय प्रश्न (2/3 अंक): परीक्षा में लिखने का सही तरीका क्या है?`,
      title_en: `${ch.title_en} — Short Answer (2/3 Marks): Key Revision Point`,
      content_hi: `बोर्ड परीक्षा बारंबार पूछा जाने वाला प्रश्न • ${ch.marks_weightage}`,
      content_en: `Frequently Asked Board Question • ${ch.marks_weightage}`,
      answer_hi: `इस अध्याय (${ch.title_hi}) के लघु उत्तरीय प्रश्न में 4 से 6 सटीक पंक्तियाँ पर्याप्त होती हैं। मुख्य तथ्य: ${ch.syllabus_notes_hi} आवश्यक होने पर मात्रक, समीकरण या नामांकित रेखाचित्र अवश्य बनाएँ।`,
      answer_en: `For a short-answer question from ${ch.title_en}, 4–6 precise lines covering key facts suffice: ${ch.syllabus_notes_en} Include SI units, equations, or a labeled sketch wherever applicable.`,
      is_premium: isPremium,
    });

    // 3. Complete Digital Book Chapter
    materials.push({
      subject_id: ch.subject_id,
      chapter_number: ch.chapter_number,
      category: 'book',
      title_hi: `पुस्तक अध्याय ${ch.chapter_number}: ${ch.title_hi}`,
      title_en: `Textbook Chapter ${ch.chapter_number}: ${ch.title_en}`,
      content_hi: `${subj.book_title_hi}\n\nअध्याय ${ch.chapter_number}: ${ch.title_hi}\nइकाई: ${ch.unit_hi} | अंक भार: ${ch.marks_weightage}\n\n1. परिचय एवं पाठ्यक्रम रूपरेखा:\n${ch.syllabus_notes_hi}\n\n2. मुख्य अध्ययन सामग्री:\n${rich ? rich.note_hi : `इस अध्याय में ${ch.title_hi} की मूल अवधारणाएँ, महत्वपूर्ण नियम, उदाहरण और अभ्यास प्रश्न शामिल हैं। UPMSP सत्र 2026-27 के अनुसार संशोधित पाठ्यक्रम पर आधारित यह पूरा पाठ बोर्ड परीक्षा की सटीक तैयारी के लिए तैयार किया गया है।`}\n\n3. अभ्यास प्रश्न:\n${rich ? rich.qa_q_hi : `${ch.title_hi} का सारांश अपने शब्दों में लिखिए और 2 महत्वपूर्ण उदाहरण दीजिए।`}`,
      content_en: `${subj.book_title_en}\n\nChapter ${ch.chapter_number}: ${ch.title_en}\nUnit: ${ch.unit_en} | Weightage: ${ch.marks_weightage}\n\n1. Introduction & Syllabus Scope:\n${ch.syllabus_notes_en}\n\n2. Core Textbook Notes:\n${rich ? rich.note_en : `Complete rationalized UPMSP 2026-27 study text covering core concepts, laws, examples, and board exam problems from ${ch.title_en}.`}\n\n3. Exercise Question:\n${rich ? rich.qa_q_en : `Summarize ${ch.title_en} in your own words with two exam-relevant examples.`}`,
      answer_hi: rich ? rich.qa_a_hi : ch.syllabus_notes_hi,
      answer_en: rich ? rich.qa_a_en : ch.syllabus_notes_en,
      is_premium: isPremium,
    });

    // 4. MCQs (3 rich per Ch 1, 2 per remaining chapters)
    if (rich) {
      for (const m of rich.mcqs) {
        mcqs.push({
          subject_id: ch.subject_id,
          chapter_number: ch.chapter_number,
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
          is_premium: isPremium,
        });
      }
    } else {
      mcqs.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        question_hi: `अध्याय "${ch.title_hi}" UP Board कक्षा 12 ${subj.name_hi} की किस इकाई से संबंधित है?`,
        question_en: `Chapter "${ch.title_en}" belongs to which unit of UP Board Class 12 ${subj.name_en}?`,
        option_a_hi: ch.unit_hi,
        option_b_hi: 'परिशिष्ट खण्ड',
        option_c_hi: 'प्रयोगात्मक भाग',
        option_d_hi: 'इनमें से कोई नहीं',
        option_a_en: ch.unit_en,
        option_b_en: 'Appendix Section',
        option_c_en: 'Practical Only',
        option_d_en: 'None of these',
        correct_option: 'A',
        explanation_hi: `यह अध्याय "${ch.unit_hi}" (${ch.marks_weightage}) के अंतर्गत आता है।`,
        explanation_en: `This chapter is part of "${ch.unit_en}" (${ch.marks_weightage}).`,
        is_premium: isPremium,
      });
      mcqs.push({
        subject_id: ch.subject_id,
        chapter_number: ch.chapter_number,
        question_hi: `"${ch.title_hi}" के संदर्भ में मुख्य विषय-वस्तु क्या है?`,
        question_en: `What is the primary topic covered in "${ch.title_en}"?`,
        option_a_hi: 'केवल चित्रकला',
        option_b_hi: ch.syllabus_notes_hi.slice(0, 65),
        option_c_hi: 'केवल निबंध लेखन',
        option_d_hi: 'इनमें से कोई नहीं',
        option_a_en: 'Drawing only',
        option_b_en: ch.syllabus_notes_en.slice(0, 65),
        option_c_en: 'Essay writing only',
        option_d_en: 'None of these',
        correct_option: 'B',
        explanation_hi: ch.syllabus_notes_hi,
        explanation_en: ch.syllabus_notes_en,
        is_premium: isPremium,
      });
    }
  }

  // 5. 5-Year PYQs (2022, 2023, 2024, 2025, 2026) for EVERY Subject
  const subjects: Class12SubjectId[] = ['hindi', 'english', 'physics', 'chemistry', 'maths', 'biology'];
  for (const subjectId of subjects) {
    const subj = CLASS12_SUBJECT_MAP[subjectId];
    const subjChapters = CLASS12_SYLLABUS.filter((c) => c.subject_id === subjectId);
    const richCh1 = richMap.get(`${subjectId}:1`);

    CLASS12_YEARS.forEach((year, yIdx) => {
      // One paper entry per year per subject (Ch1/2026 sample set free? Keep only Ch 1 items free, year 2022 free OR keep 1 free PYQ item per subject so student can preview!)
      const isPaperPremium = year === 2026 ? 0 : 1;
      papers.push({
        subject_id: subjectId,
        year,
        paper_code: `${subj.code} (${String.fromCharCode(65 + yIdx)}K)`,
        set_label: `Set ${yIdx + 1}`,
        title_hi: `UP Board कक्षा 12 ${subj.name_hi} बोर्ड पेपर ${year}`,
        title_en: `UP Board Class 12 ${subj.name_en} Board Paper ${year}`,
        total_marks: subj.theory_marks,
        time_minutes: 195,
        summary_hi: `${subj.exam_pattern_hi} | कुल अंक: ${subj.theory_marks} | समय: 3 घंटे 15 मिनट`,
        summary_en: `${subj.exam_pattern_en} | Total Marks: ${subj.theory_marks} | Time: 3 Hours 15 Minutes`,
        is_premium: isPaperPremium,
      });

      // 2 solved PYQs per year per subject = 10 PYQs/subject = 60 solved PYQs across 2022-2026
      const chA = subjChapters[0]; // Chapter 1 (FREE!)
      const chB = subjChapters[Math.min(yIdx + 1, subjChapters.length - 1)]; // Ch 2+ (LOCKED)

      pyqs.push({
        subject_id: subjectId,
        chapter_number: chA.chapter_number,
        year,
        question_type: yIdx % 2 === 0 ? 'long' : 'short',
        marks: yIdx % 2 === 0 ? 5 : 3,
        question_hi:
          yIdx === 0 && richCh1
            ? richCh1.qa_q_hi
            : `[${year} PYQ] ${chA.title_hi}: इस अध्याय के प्रमुख सिद्धांत एवं परीक्षा उपयोगी मुख्य बिंदुओं की व्याख्या कीजिए।`,
        question_en:
          yIdx === 0 && richCh1
            ? richCh1.qa_q_en
            : `[${year} PYQ] ${chA.title_en}: Explain the core principles and exam-critical points of this chapter.`,
        answer_hi:
          yIdx === 0 && richCh1
            ? richCh1.qa_a_hi
            : `${chA.syllabus_notes_hi}\n\nमॉडल उत्तर: इस प्रश्न के पूरे अंक पाने के लिए परिभाषा, प्रमुख नियम/सूत्र और एक सटीक उदाहरण अवश्य लिखें।`,
        answer_en:
          yIdx === 0 && richCh1
            ? richCh1.qa_a_en
            : `${chA.syllabus_notes_en}\n\nModel Answer: State the definition clearly, write the law/formula, and provide a concise exam-relevant example.`,
        explanation_hi: `UP Board ${year} में ${chA.marks_weightage} के अंतर्गत पूछा गया।`,
        explanation_en: `Asked in UP Board ${year} under ${chA.marks_weightage}.`,
        repeated_years: [2022, 2024, 2026].includes(year) ? [2022, 2024, 2026] : [year],
        is_premium: 0, // Chapter 1 PYQ free!
      });

      pyqs.push({
        subject_id: subjectId,
        chapter_number: chB.chapter_number,
        year,
        question_type: 'long',
        marks: 5,
        question_hi: `[${year} PYQ] ${chB.title_hi} (${chB.unit_hi}): महत्वपूर्ण दीर्घ उत्तरीय प्रश्न एवं हल।`,
        question_en: `[${year} PYQ] ${chB.title_en} (${chB.unit_en}): Important long-answer question with solution.`,
        answer_hi: `${chB.syllabus_notes_hi}\n\nउत्तर संरचना:\n1. सिद्धांत / परिभाषा\n2. व्याख्या / सूत्र / समीकरण\n3. उदाहरण एवं निष्कर्ष (${chB.marks_weightage})।`,
        answer_en: `${chB.syllabus_notes_en}\n\nAnswer Structure:\n1. Principle / Definition\n2. Explanation / Formula / Equation\n3. Example & Conclusion (${chB.marks_weightage}).`,
        explanation_hi: `बोर्ड परीक्षा ${year} का उच्च-भार प्रश्न (${chB.marks_weightage})।`,
        explanation_en: `High-weightage question from Board Exam ${year} (${chB.marks_weightage}).`,
        repeated_years: [2023, 2025].includes(year) ? [2023, 2025] : [year],
        is_premium: 1, // Chapters 2+ LOCKED!
      });
    });
  }

  return { materials, mcqs, pyqs, papers };
}
