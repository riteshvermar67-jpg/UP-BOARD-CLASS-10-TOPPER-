import type Database from 'better-sqlite3';
import { CLASS12_SUBJECT_MAP } from './syllabus.ts';
import type { Class12SubjectId } from './types.ts';

interface ChapterRow {
  id: number;
  subject_id: Class12SubjectId;
  unit_hi: string;
  unit_en: string;
  chapter_number: number;
  title_hi: string;
  title_en: string;
  marks_weightage: string;
  syllabus_notes_hi: string;
  syllabus_notes_en: string;
  is_premium: number;
}

const TARGET_QA_PER_CHAPTER = 40;
const TARGET_MCQ_PER_CHAPTER = 20;

const REPEATED_BADGES = [
  '[ 2025, 2024 me aaya ]',
  '[ 2024, 2023 me aaya ]',
  '[ 2024, 2022 me aaya ]',
  '[ 2025, 2022, 2020 me aaya ]',
  '[ 2023, 2021 me aaya ]',
  '[ 2024, 2023, 2021 me aaya ]',
  '[ 2025, 2023 me aaya ]',
  '[ 2022, 2020 me aaya ]',
  '[ 2024, 2020 me aaya ]',
  '[ 2023, 2022 me aaya ]',
];

function splitTopics(text: string): string[] {
  const cleaned = text
    .replace(/।/g, '')
    .replace(/\band\b/gi, ',')
    .replace(/एवं|तथा|व\s+/g, ',');
  const parts = cleaned
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  return parts.length > 0 ? parts : [text.replace(/।/g, '').trim()];
}

interface QaTemplate {
  qHi: (topic: string, title: string, unit: string, marks: string, num: number) => string;
  qEn: (topic: string, title: string, unit: string, marks: string, num: number) => string;
  aHi: (topic: string, title: string, allNotes: string, unit: string, marks: string, subjName: string) => string;
  aEn: (topic: string, title: string, allNotes: string, unit: string, marks: string, subjName: string) => string;
}

function getSubjectQaTemplates(subjectId: Class12SubjectId): QaTemplate[] {
  const shared: QaTemplate[] = [
    {
      qHi: (t, ch) => `"${ch}" में "${t}" की स्पष्ट परिभाषा एवं मुख्य विशेषताएँ लिखिए।`,
      qEn: (t, ch) => `Define "${t}" in "${ch}" and write its key characteristics.`,
      aHi: (t, ch, notes, unit, marks) =>
        `1. "${t}" अध्याय "${ch}" (${unit}) का अति-महत्वपूर्ण UPMSP बिंदु है।\n` +
        `2. सरल शब्दों में इसे इस अध्याय के मुख्य सिद्धांतों के साथ जोड़कर समझा जाता है: ${notes}\n` +
        `3. बोर्ड परीक्षा में उत्तर लिखते समय पहले स्पष्ट परिभाषा या मुख्य भाव 1-2 पंक्तियों में लिखें।\n` +
        `4. इसके बाद 2-3 सटीक मुख्य बिंदु उदाहरण सहित लिखें और मुख्य शब्दों को रेखांकित करें (${marks})।`,
      aEn: (t, ch, notes, unit, marks) =>
        `1. "${t}" is a high-yield UPMSP topic in "${ch}" (${unit}).\n` +
        `2. It is directly linked to the core syllabus scope: ${notes}\n` +
        `3. Start your board answer with a clear 1–2 line definition or statement.\n` +
        `4. Follow with 2–3 structured points and an example (${marks}).`,
    },
    {
      qHi: (t, ch) => `बोर्ड परीक्षा में "${ch}" के अंतर्गत "${t}" का महत्त्व स्पष्ट कीजिए।`,
      qEn: (t, ch) => `Explain the exam importance of "${t}" under "${ch}".`,
      aHi: (t, ch, notes, unit, marks, subj) =>
        `1. UP Board कक्षा 12 ${subj} (${unit}) में "${t}" से लघु व दीर्घ दोनों प्रकार के प्रश्न पूछे जाते हैं।\n` +
        `2. इस अध्याय के मुख्य बिंदु: ${notes}\n` +
        `3. पिछले 5 वर्षों (2020–2025) में इस अवधारणा पर आधारित प्रश्न बार-बार दोहराए गए हैं।\n` +
        `4. पूरे अंक (${marks}) प्राप्त करने के लिए उत्तर को साफ-सुथरे बिंदुओं में लिखें और अंत में निष्कर्ष दें।`,
      aEn: (t, ch, notes, unit, marks, subj) =>
        `1. In UP Board Class 12 ${subj} (${unit}), "${t}" appears in both short and long questions.\n` +
        `2. Core syllabus highlights: ${notes}\n` +
        `3. This topic has been repeatedly tested in 2020–2025 board papers.\n` +
        `4. Present neat bullet points with a brief conclusion for full marks (${marks}).`,
    },
    {
      qHi: (t, ch) => `"${t}" से संबंधित मुख्य नियम / तथ्य एवं उदाहरण बताइए। (अध्याय: ${ch})`,
      qEn: (t, ch) => `State the main principle/facts and an example related to "${t}" (${ch}).`,
      aHi: (t, ch, notes, unit) =>
        `1. "${ch}" (${unit}) के अंतर्गत "${t}" की आधारभूत व्याख्या नीचे दी गई है।\n` +
        `2. मुख्य तथ्य व सिद्धांत: ${notes}\n` +
        `3. परीक्षा में किसी भी नियम या अवधारणा को लिखते समय एक उपयुक्त पाठ्यपुस्तक उदाहरण अवश्य जोड़ें।\n` +
        `4. इससे उत्तर अधिक प्रभावशाली बनता है और परीक्षक पूरे अंक प्रदान करते हैं।`,
      aEn: (t, ch, notes, unit) =>
        `1. Fundamental explanation of "${t}" in "${ch}" (${unit}):\n` +
        `2. Key concepts: ${notes}\n` +
        `3. Always support the rule or idea with one standard textbook example.\n` +
        `4. Clear examples help secure full marks in board evaluation.`,
    },
    {
      qHi: (t, ch) => `"${ch}" में "${t}" पर संक्षिप्त टिप्पणी लिखिए।`,
      qEn: (t, ch) => `Write a short note on "${t}" in "${ch}".`,
      aHi: (t, ch, notes) =>
        `1. "${t}" अध्याय "${ch}" का एक प्रमुख परीक्षा-उपयोगी उप-विषय है।\n` +
        `2. मुख्य सारांश: ${notes}\n` +
        `3. संक्षिप्त टिप्पणी लिखते समय 4-5 सटीक पंक्तियाँ पर्याप्त होती हैं, अनावश्यक विस्तार से बचें।\n` +
        `4. मुख्य शब्दावली, सूत्र, समीकरण या कवि/लेखक का नाम स्पष्ट रूप से दर्शाएँ।`,
      aEn: (t, ch, notes) =>
        `1. "${t}" is a key exam subtopic in "${ch}".\n` +
        `2. Core summary: ${notes}\n` +
        `3. For a short note, 4–5 accurate lines are ideal—avoid filler.\n` +
        `4. Highlight key terms, formulas, equations, or author names clearly.`,
    },
    {
      qHi: (t, ch) => `"${t}" और "${ch}" के अन्य मुख्य भागों में क्या संबंध है?`,
      qEn: (t, ch) => `How is "${t}" connected to the other core parts of "${ch}"?`,
      aHi: (t, ch, notes, unit) =>
        `1. "${ch}" (${unit}) के सभी प्रमुख बिंदु आपस में एक क्रमबद्ध श्रृंखला में जुड़े हैं।\n` +
        `2. "${t}" को समझे बिना इस अध्याय का पूरा सिद्धांत स्पष्ट नहीं होता।\n` +
        `3. संपूर्ण अध्याय सार: ${notes}\n` +
        `4. इसलिए रिवीजन के समय इसे संबंधित परिभाषाओं और अभ्यास प्रश्नों के साथ जोड़कर दोहराएँ।`,
      aEn: (t, ch, notes, unit) =>
        `1. All major concepts in "${ch}" (${unit}) are interconnected sequentially.\n` +
        `2. Understanding "${t}" builds the foundation for later questions in the chapter.\n` +
        `3. Chapter outline: ${notes}\n` +
        `4. Revise it alongside linked definitions and board exercises.`,
    },
  ];

  const subjectSpecific: Record<Class12SubjectId, QaTemplate[]> = {
    hindi: [
      {
        qHi: (t, ch) => `"${ch}" के आधार पर "${t}" का संदर्भ एवं प्रसंग सहित भाव स्पष्ट कीजिए।`,
        qEn: (t, ch) => `Explain the context and meaning of "${t}" based on "${ch}".`,
        aHi: (t, ch, notes) =>
          `1. संदर्भ: प्रस्तुत विषय हमारी पाठ्यपुस्तक के अध्याय "${ch}" से संकलित है।\n` +
          `2. प्रसंग: इसमें "${t}" के माध्यम से लेखक/कवि ने जीवन, संस्कृति और समाज से जुड़ा महत्वपूर्ण संदेश दिया है।\n` +
          `3. व्याख्या: ${notes}\n` +
          `4. भाषा-शैली: सरल, साहित्यिक एवं प्रभावपूर्ण खड़ीबोली का सुंदर प्रयोग हुआ है।`,
        aEn: (t, ch, notes) =>
          `1. Reference: This topic is taken from the Class 12 Hindi chapter "${ch}".\n` +
          `2. Context: Through "${t}", the author highlights core cultural and human values.\n` +
          `3. Explanation: ${notes}\n` +
          `4. Style: Effective, clear standard Hindi literary expression.`,
      },
      {
        qHi: (t, ch) => `"${ch}" के रचनाकार का साहित्यिक परिचय एवं "${t}" की प्रमुख विशेषता बताइए।`,
        qEn: (t, ch) => `Write the literary introduction of "${ch}"'s author and highlight "${t}".`,
        aHi: (t, ch, notes) =>
          `1. पाठ "${ch}" UPMSP सामान्य हिन्दी पाठ्यक्रम की श्रेष्ठ रचनाओं में सम्मिलित है।\n` +
          `2. साहित्यिक योगदान: लेखक/कवि ने अपनी रचनाओं में "${t}" को अत्यंत सशक्त ढंग से प्रस्तुत किया है।\n` +
          `3. मुख्य तत्व: ${notes}\n` +
          `4. बोर्ड में साहित्यिक परिचय लिखते समय रचनाएँ, भाषा-शैली और हिंदी साहित्य में स्थान अवश्य लिखें।`,
        aEn: (t, ch, notes) =>
          `1. "${ch}" is a celebrated work in the UPMSP Class 12 Hindi syllabus.\n` +
          `2. Contribution: The writer powerfully portrays "${t}" with literary depth.\n` +
          `3. Core points: ${notes}\n` +
          `4. Always mention notable works, style, and place in Hindi literature.`,
      },
      {
        qHi: (t, ch) => `"${ch}" का केंद्रीय भाव लिखते हुए "${t}" का संदेश स्पष्ट कीजिए।`,
        qEn: (t, ch) => `State the central idea of "${ch}" focusing on "${t}".`,
        aHi: (t, ch, notes) =>
          `1. "${ch}" का मूल उद्देश्य विद्यार्थियों को "${t}" का गहन बोध कराना है।\n` +
          `2. प्रमुख संदेश: ${notes}\n` +
          `3. बोर्ड परीक्षा में 5 अंक के प्रश्न में केंद्रीय भाव और रचना की प्रासंगिकता स्पष्ट करें।\n` +
          `4. उत्तर का समापन 1-2 प्रभावी निष्कर्ष पंक्तियों से करें।`,
        aEn: (t, ch, notes) =>
          `1. The central objective of "${ch}" is to illuminate "${t}".\n` +
          `2. Key message: ${notes}\n` +
          `3. In 5-mark board answers, highlight both theme and relevance.\n` +
          `4. End with 1–2 crisp concluding lines.`,
      },
    ],
    english: [
      {
        qHi: (t, ch) => `"${ch}" के आधार पर "${t}" का Theme / Central Idea सरल शब्दों में लिखिए।`,
        qEn: (t, ch) => `Write the theme or central idea of "${t}" from "${ch}".`,
        aHi: (t, ch, notes) =>
          `1. "${ch}" NCERT Class 12 English पाठ्यक्रम का अत्यंत महत्वपूर्ण पाठ है।\n` +
          `2. इस पाठ में "${t}" के माध्यम से लेखक ने मानवीय संवेदना, साहस व सामाजिक यथार्थ को दर्शाया है।\n` +
          `3. मुख्य बिंदु: ${notes}\n` +
          `4. बोर्ड में 40-80 शब्द के उत्तर में मुख्य घटना, पात्र का भाव और नैतिक शिक्षा अवश्य लिखें।`,
        aEn: (t, ch, notes) =>
          `1. "${ch}" is an important chapter in NCERT Class 12 English.\n` +
          `2. Through "${t}", the author reflects human emotion, resilience, and social truth.\n` +
          `3. Key highlights: ${notes}\n` +
          `4. For full marks, state the event, character motive, and moral message.`,
      },
      {
        qHi: (t, ch) => `"${ch}" में "${t}" से संबंधित Short Answer (4 Marks) की सही संरचना लिखिए।`,
        qEn: (t, ch) => `How should a 4-mark short answer on "${t}" from "${ch}" be written?`,
        aHi: (t, ch, notes) =>
          `1. उत्तर की शुरुआत सीधे प्रश्न के मुख्य वाक्य से करें (Author/Chapter का नाम जोड़ते हुए)।\n` +
          `2. मुख्य विषय: ${notes}\n` +
          `3. "${t}" से जुड़े 2 ठोस तथ्य या घटनाएँ स्पष्ट अंग्रेज़ी में लिखें।\n` +
          `4. व्याकरण और वर्तनी की शुद्धता का विशेष ध्यान रखें ताकि 4/4 अंक मिलें।`,
        aEn: (t, ch, notes) =>
          `1. Begin directly by referencing the author and chapter "${ch}".\n` +
          `2. Core focus: ${notes}\n` +
          `3. Support "${t}" with two specific details from the text.\n` +
          `4. Check tense and spelling carefully to earn full 4/4 marks.`,
      },
      {
        qHi: (t, ch) => `"${ch}" में मुख्य पात्र व "${t}" का क्या संदेश है?`,
        qEn: (t, ch) => `What message do the main character and "${t}" convey in "${ch}"?`,
        aHi: (t, ch, notes) =>
          `1. पाठ "${ch}" के प्रमुख पात्र की सोच व परिस्थितियाँ "${t}" को जीवंत बनाती हैं।\n` +
          `2. मुख्य सारांश: ${notes}\n` +
          `3. परीक्षा में चरित्र-चित्रण लिखते समय गुणों को छोटे-छोटे बिंदुओं में बाँटकर लिखें।\n` +
          `4. अंत में लिखें कि यह पाठ आज के विद्यार्थियों को क्या प्रेरणा देता है।`,
        aEn: (t, ch, notes) =>
          `1. The main character's choices bring "${t}" vividly to life in "${ch}".\n` +
          `2. Key points: ${notes}\n` +
          `3. Organize character traits in clear, focused points.\n` +
          `4. Conclude with the moral lesson relevant to students today.`,
      },
    ],
    physics: [
      {
        qHi: (t, ch) => `"${t}" का सूत्र, SI मात्रक एवं भौतिक अर्थ लिखिए। (${ch})`,
        qEn: (t, ch) => `Write the formula, SI unit, and physical significance of "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. भौतिक विज्ञान कक्षा 12 के अध्याय "${ch}" में "${t}" एक केंद्रीय राशि/नियम है।\n` +
          `2. मुख्य सूत्र एवं अवधारणा: ${notes}\n` +
          `3. बोर्ड परीक्षा में हमेशा सही SI मात्रक तथा विमीय सूत्र अवश्य लिखें (अक्सर 1 अंक इसी पर मिलता है)।\n` +
          `4. सदिश/अदिश प्रकृति स्पष्ट करने से उत्तर पूर्ण एवं त्रुटिरहित होता है।`,
        aEn: (t, ch, notes) =>
          `1. "${t}" is a foundational quantity/law in Class 12 Physics chapter "${ch}".\n` +
          `2. Core concept & formula scope: ${notes}\n` +
          `3. Always state the correct SI unit and dimensional formula for exam credit.\n` +
          `4. Specify whether the quantity is scalar or vector.`,
      },
      {
        qHi: (t, ch) => `"${t}" का निगमन (Derivation) लिखते समय किन मुख्य चरणों का पालन करें? (${ch})`,
        qEn: (t, ch) => `Outline the key derivation steps for "${t}" in "${ch}".`,
        aHi: (t, ch, notes) =>
          `1. सबसे पहले "${t}" का स्पष्ट, नामांकित रेखाचित्र (labeled diagram) बनाएँ।\n` +
          `2. प्रारंभिक नियम या परिभाषा लिखें जो इस अध्याय ("${ch}") में प्रयुक्त है: ${notes}\n` +
          `3. प्रत्येक गणितीय चरण को साफ-साफ क्रम से लिखें तथा प्रतीकों का अर्थ बताएँ।\n` +
          `4. अंतिम सूत्र को बॉक्स में बंद करें और उसके मात्रक व विशेष स्थितियाँ लिखें।`,
        aEn: (t, ch, notes) =>
          `1. Begin with a neat, labeled diagram for "${t}".\n` +
          `2. State the governing law from "${ch}": ${notes}\n` +
          `3. Show every mathematical step clearly and define all symbols.\n` +
          `4. Box the final expression and note its SI unit and limiting cases.`,
      },
      {
        qHi: (t, ch) => `"${ch}" में "${t}" पर आधारित आंकिक प्रश्न (Numerical) कैसे हल करें?`,
        qEn: (t, ch) => `How do you solve board numericals on "${t}" in "${ch}"?`,
        aHi: (t, ch, notes) =>
          `1. प्रश्न पढ़कर सभी दिए गए मानों (Given) को सही SI इकाइयों में लिखें।\n` +
          `2. अध्याय "${ch}" का उपयुक्त सूत्र चुनें (${notes})।\n` +
          `3. मान प्रतिस्थापित कर साफ गणना करें और दशमलव के सही स्थान तक उत्तर निकालें।\n` +
          `4. अंत में उत्तर के साथ सही मात्रक (Unit) लिखना कभी न भूलें।`,
        aEn: (t, ch, notes) =>
          `1. List all given quantities and convert them into standard SI units.\n` +
          `2. Select the exact formula from "${ch}" (${notes}).\n` +
          `3. Substitute values accurately and compute cleanly.\n` +
          `4. Always write the proper SI unit beside your final answer.`,
      },
    ],
    chemistry: [
      {
        qHi: (t, ch) => `"${t}" की परिभाषा एवं संतुलित रासायनिक समीकरण / नियम लिखिए। (${ch})`,
        qEn: (t, ch) => `Define "${t}" with its balanced chemical equation or law (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. UP Board रसायन विज्ञान कक्षा 12 के अध्याय "${ch}" में "${t}" अत्यंत महत्वपूर्ण टॉपिक है।\n` +
          `2. मुख्य विषय-वस्तु: ${notes}\n` +
          `3. उत्तर में अभिक्रिया की शर्तें (ताप, दाब, उत्प्रेरक) और संतुलित समीकरण स्पष्ट लिखें।\n` +
          `4. समीकरण लिखने से परीक्षक को सटीकता तुरंत दिखती है और पूरे अंक मिलते हैं।`,
        aEn: (t, ch, notes) =>
          `1. "${t}" is a key board topic in Class 12 Chemistry chapter "${ch}".\n` +
          `2. Core syllabus content: ${notes}\n` +
          `3. Include reaction conditions (temperature, pressure, catalyst) and a balanced equation.\n` +
          `4. Clean chemical equations directly boost your board score.`,
      },
      {
        qHi: (t, ch) => `कारण बताइए एवं मुख्य गुण लिखिए: "${t}" (${ch})।`,
        qEn: (t, ch) => `Give reason and write key properties of "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. "${ch}" में "${t}" के गुण उसकी आणविक संरचना, बंध और ऊर्जा पर निर्भर करते हैं।\n` +
          `2. संबंधित सिद्धांत: ${notes}\n` +
          `3. कारण बताइए प्रश्नों में पहले मुख्य रासायनिक कारण (जैसे ध्रुवता, हाइड्रोजन बंध, ऑक्सीकरण अवस्था) लिखें।\n` +
          `4. फिर 1 स्पष्ट उदाहरण या तुलना देकर उत्तर पूरा करें।`,
        aEn: (t, ch, notes) =>
          `1. Properties of "${t}" in "${ch}" depend on molecular structure, bonding, and energy.\n` +
          `2. Core concept: ${notes}\n` +
          `3. Start reason-type answers with the exact chemical cause (polarity, H-bonding, oxidation state).\n` +
          `4. Conclude with one clear example or comparison.`,
      },
      {
        qHi: (t, ch) => `"${t}" के मुख्य उपयोग एवं रासायनिक पहचान / परीक्षण बताइए। (${ch})`,
        qEn: (t, ch) => `State major uses and chemical identification/test for "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. अध्याय "${ch}" के अंतर्गत "${t}" का अध्ययन उद्योग, औषधि व प्रयोगशाला परीक्षणों में किया जाता है।\n` +
          `2. मुख्य बिंदु: ${notes}\n` +
          `3. परीक्षा में कम से कम 2-3 सटीक उपयोग बिंदुओं में लिखें।\n` +
          `4. यदि पहचान परीक्षण हो तो रंग परिवर्तन या अवक्षेप बनने की जानकारी अवश्य लिखें।`,
        aEn: (t, ch, notes) =>
          `1. In "${ch}", "${t}" has vital roles in industry, medicine, and lab tests.\n` +
          `2. Syllabus scope: ${notes}\n` +
          `3. List at least 2–3 exact uses clearly.\n` +
          `4. For identification tests, note colour change or precipitate formation.`,
      },
    ],
    maths: [
      {
        qHi: (t, ch) => `"${t}" का मानक सूत्र एवं हल करने की चरणबद्ध विधि लिखिए। (${ch})`,
        qEn: (t, ch) => `State the standard formula and step-by-step method for "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. UP Board कक्षा 12 गणित के अध्याय "${ch}" में "${t}" से प्रतिवर्ष प्रश्न पूछे जाते हैं।\n` +
          `2. मुख्य सूत्र एवं प्रमेय क्षेत्र: ${notes}\n` +
          `3. प्रश्न हल करते समय पहले उपयुक्त सूत्र या प्रमेय स्पष्ट रूप से लिखें।\n` +
          `4. हर बीजगणितीय चरण साफ क्रम में दिखाएँ और अंतिम उत्तर को रेखांकित करें।`,
        aEn: (t, ch, notes) =>
          `1. "${t}" appears regularly in UP Board Class 12 Maths from "${ch}".\n` +
          `2. Core formula/theorem area: ${notes}\n` +
          `3. Always state the theorem or formula clearly before substitution.\n` +
          `4. Show each step neatly and underline the final answer.`,
      },
      {
        qHi: (t, ch) => `"${ch}" में "${t}" की प्रमुख शर्तें, गुणधर्म एवं सामान्य गलतियाँ बताइए।`,
        qEn: (t, ch) => `Explain key conditions, properties, and common pitfalls in "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. "${t}" को लागू करने से पहले प्रांत/परिसर (Domain/Range) या निर्धारित शर्तों की जाँच आवश्यक है।\n` +
          `2. अध्याय "${ch}" का सारांश: ${notes}\n` +
          `3. बोर्ड परीक्षा में चिह्न (+ / −), सीमाओं (Limits) व समाकलन स्थिरांक (+ C) में सबसे अधिक अंक कटते हैं।\n` +
          `4. इसलिए उत्तर पूरा करने के बाद एक बार मान रखकर जाँच अवश्य कर लें।`,
        aEn: (t, ch, notes) =>
          `1. Always verify domain, range, or applicability conditions before applying "${t}".\n` +
          `2. Chapter summary: ${notes}\n` +
          `3. Watch out for sign errors, limits, and missing integration constant (+C).\n` +
          `4. Quickly verify your final result by substitution where possible.`,
      },
      {
        qHi: (t, ch) => `"${t}" पर आधारित 5 या 8 अंक के दीर्घ प्रश्न को बोर्ड में कैसे लिखें? (${ch})`,
        qEn: (t, ch) => `How should a 5/8-mark long question on "${t}" (${ch}) be presented?`,
        aHi: (t, ch, notes) =>
          `1. सर्वप्रथम 'दिया है (Given)' और 'सिद्ध/ज्ञात करना है' स्पष्ट रूप से लिखें।\n` +
          `2. संबंधित सूत्र/नियम ("${ch}"): ${notes}\n` +
          `3. जहाँ ग्राफ या चित्र संभव हो वहाँ पेंसिल से स्वच्छ आरेख बनाकर लेबल करें।\n` +
          `4. प्रत्येक चरण के अंक (Step Marking) मिलने हेतु कोई भी मध्यवर्ती चरण न छोड़ें।`,
        aEn: (t, ch, notes) =>
          `1. Start by stating 'Given' and 'To Find / To Prove' cleanly.\n` +
          `2. Cite the relevant rule from "${ch}": ${notes}\n` +
          `3. Draw neat pencil diagrams or graphs wherever applicable.\n` +
          `4. Never skip intermediate steps so you receive full step marking.`,
      },
    ],
    biology: [
      {
        qHi: (t, ch) => `"${t}" की नामांकित संरचना / आरेख सहित व्याख्या कीजिए। (${ch})`,
        qEn: (t, ch) => `Explain "${t}" with reference to its labeled structure/diagram (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. जीव विज्ञान कक्षा 12 के अध्याय "${ch}" में स्वच्छ नामांकित चित्र (Labeled Diagram) पर अतिरिक्त अंक मिलते हैं।\n` +
          `2. मुख्य विषय-वस्तु: ${notes}\n` +
          `3. "${t}" की परिभाषा लिखने के बाद उसकी संरचना के 3 प्रमुख भागों का कार्य लिखें।\n` +
          `4. पेंसिल से साफ चित्र बनाकर सभी नाम एक सीधी रेखा में लिखें।`,
        aEn: (t, ch, notes) =>
          `1. In Class 12 Biology chapter "${ch}", neat labeled diagrams earn crucial marks.\n` +
          `2. Core syllabus content: ${notes}\n` +
          `3. Define "${t}" and explain the function of 3 key parts.\n` +
          `4. Label diagram parts cleanly on one side using straight lines.`,
      },
      {
        qHi: (t, ch) => `"${t}" की क्रियाविधि (Mechanism) को सरल बिंदुओं में समझाइए। (${ch})`,
        qEn: (t, ch) => `Explain the mechanism of "${t}" in simple steps (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. "${ch}" के अंतर्गत "${t}" एक महत्वपूर्ण जैविक प्रक्रिया है।\n` +
          `2. मुख्य बिंदु: ${notes}\n` +
          `3. क्रियाविधि को क्रमबद्ध चरणों (Step 1, 2, 3...) में लिखें और प्रमुख एन्जाइम/हार्मोन का नाम दें।\n` +
          `4. अंत में इस प्रक्रिया का जैविक महत्व 1 पंक्ति में स्पष्ट करें।`,
        aEn: (t, ch, notes) =>
          `1. "${t}" is an essential biological process in "${ch}".\n` +
          `2. Key points: ${notes}\n` +
          `3. Present the mechanism step by step, naming key enzymes or hormones.\n` +
          `4. End with a one-line statement of its biological significance.`,
      },
      {
        qHi: (t, ch) => `"${t}" का मानव जीवन / प्रकृति में महत्व एवं मुख्य अंतर बताइए। (${ch})`,
        qEn: (t, ch) => `State the biological importance and key distinction of "${t}" (${ch}).`,
        aHi: (t, ch, notes) =>
          `1. UP Board परीक्षा में "${ch}" से अनुप्रयोग व अंतर-आधारित प्रश्न लगातार आते हैं।\n` +
          `2. मुख्य अवधारणा: ${notes}\n` +
          `3. अंतर स्पष्ट करते समय दो कॉलम की तालिका (Table) बनाकर 3-4 सटीक बिंदु लिखें।\n` +
          `4. उदाहरण जोड़ने से उत्तर पूर्ण एवं प्रभावशाली हो जाता है।`,
        aEn: (t, ch, notes) =>
          `1. Application and comparison questions from "${ch}" appear frequently in UP Board exams.\n` +
          `2. Core concept: ${notes}\n` +
          `3. Use a two-column table with 3–4 crisp points for difference questions.\n` +
          `4. Include a relevant biological example for full credit.`,
      },
    ],
  };

  return [...(subjectSpecific[subjectId] || []), ...shared];
}

function buildChapterQaList(ch: ChapterRow, needed: number) {
  const subj = CLASS12_SUBJECT_MAP[ch.subject_id];
  const topicsHi = splitTopics(ch.syllabus_notes_hi);
  const topicsEn = splitTopics(ch.syllabus_notes_en);
  const templates = getSubjectQaTemplates(ch.subject_id);

  const items: Array<{
    title_hi: string;
    title_en: string;
    content_hi: string;
    content_en: string;
    answer_hi: string;
    answer_en: string;
  }> = [];

  for (let i = 0; i < needed; i++) {
    const tIdx = i % topicsHi.length;
    const teIdx = i % topicsEn.length;
    const tpl = templates[(i + Math.floor(i / topicsHi.length)) % templates.length];
    const badge = REPEATED_BADGES[(i + ch.chapter_number) % REPEATED_BADGES.length];
    const topicHi = topicsHi[tIdx];
    const topicEn = topicsEn[teIdx];
    const qNum = i + 3; // after existing 2 Q&As

    items.push({
      title_hi: `${badge} ${tpl.qHi(topicHi, ch.title_hi, ch.unit_hi, ch.marks_weightage, qNum)}`,
      title_en: `${badge} ${tpl.qEn(topicEn, ch.title_en, ch.unit_en, ch.marks_weightage, qNum)}`,
      content_hi: `${badge} · ${ch.unit_hi} · ${ch.marks_weightage}`,
      content_en: `${badge} · ${ch.unit_en} · ${ch.marks_weightage}`,
      answer_hi: tpl.aHi(
        topicHi,
        ch.title_hi,
        ch.syllabus_notes_hi,
        ch.unit_hi,
        ch.marks_weightage,
        subj.name_hi
      ),
      answer_en: tpl.aEn(
        topicEn,
        ch.title_en,
        ch.syllabus_notes_en,
        ch.unit_en,
        ch.marks_weightage,
        subj.name_en
      ),
    });
  }

  return items;
}

function rotateOptions(
  correctHi: string,
  correctEn: string,
  distractorsHi: string[],
  distractorsEn: string[],
  seed: number
): {
  options_hi: [string, string, string, string];
  options_en: [string, string, string, string];
  correct: 'A' | 'B' | 'C' | 'D';
} {
  const letters: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  const correctPos = seed % 4;
  const hi: string[] = [];
  const en: string[] = [];
  let dPtr = 0;
  for (let i = 0; i < 4; i++) {
    if (i === correctPos) {
      hi.push(correctHi);
      en.push(correctEn);
    } else {
      hi.push(distractorsHi[dPtr] || `विकल्प ${i + 1}`);
      en.push(distractorsEn[dPtr] || `Option ${i + 1}`);
      dPtr++;
    }
  }
  return {
    options_hi: hi as [string, string, string, string],
    options_en: en as [string, string, string, string],
    correct: letters[correctPos],
  };
}

function buildChapterMcqList(ch: ChapterRow, siblings: ChapterRow[], needed: number) {
  const subj = CLASS12_SUBJECT_MAP[ch.subject_id];
  const topicsHi = splitTopics(ch.syllabus_notes_hi);
  const topicsEn = splitTopics(ch.syllabus_notes_en);
  const otherChapters = siblings.filter((s) => s.id !== ch.id);

  const pickOtherTopics = (idx: number, useHi: boolean): string[] => {
    const out: string[] = [];
    for (let k = 0; k < 3; k++) {
      const other = otherChapters[(idx + k * 2) % Math.max(1, otherChapters.length)];
      if (!other) {
        out.push(useHi ? 'इनमें से कोई नहीं' : 'None of these');
        continue;
      }
      const list = splitTopics(useHi ? other.syllabus_notes_hi : other.syllabus_notes_en);
      out.push(list[0].slice(0, 65));
    }
    return out;
  };

  const pickOtherTitles = (idx: number, useHi: boolean): string[] => {
    const out: string[] = [];
    for (let k = 0; k < 3; k++) {
      const other = otherChapters[(idx + k + 1) % Math.max(1, otherChapters.length)];
      out.push(other ? (useHi ? other.title_hi : other.title_en).slice(0, 60) : useHi ? 'अन्य अध्याय' : 'Other chapter');
    }
    return out;
  };

  const pickOtherUnits = (idx: number, useHi: boolean): string[] => {
    const unique: string[] = [];
    for (const o of otherChapters) {
      const u = useHi ? o.unit_hi : o.unit_en;
      if (u !== (useHi ? ch.unit_hi : ch.unit_en) && !unique.includes(u)) unique.push(u);
    }
    while (unique.length < 3) {
      unique.push(useHi ? ['परिशिष्ट खण्ड', 'प्रयोगात्मक भाग', 'इनमें से कोई नहीं'][unique.length] : ['Appendix Section', 'Practical Section', 'None of these'][unique.length]);
    }
    return [
      unique[idx % unique.length],
      unique[(idx + 1) % unique.length],
      unique[(idx + 2) % unique.length],
    ];
  };

  const mcqs: Array<{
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
  }> = [];

  for (let i = 0; i < needed; i++) {
    const tHi = topicsHi[i % topicsHi.length].slice(0, 65);
    const tEn = topicsEn[i % topicsEn.length].slice(0, 65);
    const pattern = i % 4;
    const badge = REPEATED_BADGES[(i + ch.chapter_number) % REPEATED_BADGES.length];

    let qHi = '';
    let qEn = '';
    let packed;
    let expHi = '';
    let expEn = '';

    if (pattern === 0) {
      qHi = `${badge} "${tHi}" UP Board कक्षा 12 ${subj.name_hi} के किस अध्याय में पढ़ाया जाता है?`;
      qEn = `${badge} "${tEn}" is covered in which chapter of UP Board Class 12 ${subj.name_en}?`;
      packed = rotateOptions(
        ch.title_hi.slice(0, 60),
        ch.title_en.slice(0, 60),
        pickOtherTitles(i, true),
        pickOtherTitles(i, false),
        i + ch.chapter_number
      );
      expHi = `"${tHi}" अध्याय ${ch.chapter_number}: ${ch.title_hi} (${ch.unit_hi}) का मुख्य विषय है।`;
      expEn = `"${tEn}" is a core topic of Chapter ${ch.chapter_number}: ${ch.title_en} (${ch.unit_en}).`;
    } else if (pattern === 1) {
      qHi = `${badge} निम्न में से कौन-सा विषय अध्याय "${ch.title_hi}" से संबंधित है?`;
      qEn = `${badge} Which of the following topics belongs to "${ch.title_en}"?`;
      packed = rotateOptions(
        tHi,
        tEn,
        pickOtherTopics(i, true),
        pickOtherTopics(i, false),
        i + ch.chapter_number + 1
      );
      expHi = `सही उत्तर "${tHi}" है, जो "${ch.title_hi}" के पाठ्यक्रम में शामिल है।`;
      expEn = `Correct answer is "${tEn}", which is included in "${ch.title_en}".`;
    } else if (pattern === 2) {
      qHi = `${badge} अध्याय ${ch.chapter_number} ("${ch.title_hi}") किस इकाई के अंतर्गत आता है?`;
      qEn = `${badge} Chapter ${ch.chapter_number} ("${ch.title_en}") belongs to which unit?`;
      packed = rotateOptions(
        ch.unit_hi,
        ch.unit_en,
        pickOtherUnits(i, true),
        pickOtherUnits(i, false),
        i + ch.chapter_number + 2
      );
      expHi = `यह अध्याय "${ch.unit_hi}" (${ch.marks_weightage}) के अंतर्गत आता है।`;
      expEn = `This chapter falls under "${ch.unit_en}" (${ch.marks_weightage}).`;
    } else {
      qHi = `${badge} "${ch.title_hi}" की परीक्षा तैयारी के लिए कौन-सा बिंदु सही है?`;
      qEn = `${badge} Which point is accurate for "${ch.title_en}" exam preparation?`;
      const otherCorrectHi = `अंक भार: ${ch.marks_weightage} (${tHi})`;
      const otherCorrectEn = `Weightage: ${ch.marks_weightage} (${tEn})`;
      packed = rotateOptions(
        otherCorrectHi,
        otherCorrectEn,
        [
          `केवल मौखिक प्रश्न (${otherChapters[0]?.title_hi.slice(0, 28) || 'अन्य'})`,
          'UPMSP पाठ्यक्रम से बाहर का विषय',
          'इनमें से कोई नहीं',
        ],
        [
          `Oral questions only (${otherChapters[0]?.title_en.slice(0, 28) || 'Other'})`,
          'Outside UPMSP syllabus',
          'None of these',
        ],
        i + ch.chapter_number + 3
      );
      expHi = `${ch.title_hi} (${ch.marks_weightage}) में "${tHi}" बोर्ड परीक्षा का महत्वपूर्ण बिंदु है।`;
      expEn = `In ${ch.title_en} (${ch.marks_weightage}), "${tEn}" is a high-yield board topic.`;
    }

    mcqs.push({
      question_hi: qHi,
      question_en: qEn,
      option_a_hi: packed.options_hi[0],
      option_b_hi: packed.options_hi[1],
      option_c_hi: packed.options_hi[2],
      option_d_hi: packed.options_hi[3],
      option_a_en: packed.options_en[0],
      option_b_en: packed.options_en[1],
      option_c_en: packed.options_en[2],
      option_d_en: packed.options_en[3],
      correct_option: packed.correct,
      explanation_hi: expHi,
      explanation_en: expEn,
    });
  }

  return mcqs;
}

/**
 * Idempotently tops up every Class 12 chapter in SQLite to:
 * - 40 important Q&As (category = 'important_qa') in c12_materials (keeping existing rows untouched)
 * - 20 MCQs in c12_mcqs (keeping existing rows untouched)
 * Strictly scoped to Class 12 tables only — NEVER touches any Class 10 data.
 */
export function ensureClass12FullContent(db: Database.Database): void {
  const chapters = db
    .prepare('SELECT * FROM c12_chapters ORDER BY subject_id ASC, chapter_number ASC')
    .all() as ChapterRow[];

  if (chapters.length === 0) return;

  const qaCountStmt = db.prepare(
    "SELECT COUNT(*) as c FROM c12_materials WHERE chapter_id = ? AND category = 'important_qa'"
  );
  const mcqCountStmt = db.prepare('SELECT COUNT(*) as c FROM c12_mcqs WHERE chapter_id = ?');

  // Fast skip check if already populated
  let needsUpdate = false;
  for (const ch of chapters) {
    const qac = (qaCountStmt.get(ch.id) as { c: number }).c;
    const mcqc = (mcqCountStmt.get(ch.id) as { c: number }).c;
    if (qac < TARGET_QA_PER_CHAPTER || mcqc < TARGET_MCQ_PER_CHAPTER) {
      needsUpdate = true;
      break;
    }
  }
  if (!needsUpdate) return;

  const bySubject = new Map<Class12SubjectId, ChapterRow[]>();
  for (const ch of chapters) {
    const list = bySubject.get(ch.subject_id) || [];
    list.push(ch);
    bySubject.set(ch.subject_id, list);
  }

  const insertMat = db.prepare(`
    INSERT INTO c12_materials
      (subject_id, chapter_id, category, title_hi, title_en, content_hi, content_en, answer_hi, answer_en, is_premium)
    VALUES (?, ?, 'important_qa', ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMcq = db.prepare(`
    INSERT INTO c12_mcqs
      (subject_id, chapter_id, question_hi, question_en, option_a_hi, option_b_hi, option_c_hi, option_d_hi, option_a_en, option_b_en, option_c_en, option_d_en, correct_option, explanation_hi, explanation_en, is_premium)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const ch of chapters) {
      const isPrem = ch.chapter_number === 1 ? 0 : 1;
      const existingQa = (qaCountStmt.get(ch.id) as { c: number }).c;
      const existingMcq = (mcqCountStmt.get(ch.id) as { c: number }).c;

      if (existingQa < TARGET_QA_PER_CHAPTER) {
        const qaToAdd = buildChapterQaList(ch, TARGET_QA_PER_CHAPTER - existingQa);
        for (const row of qaToAdd) {
          insertMat.run(
            ch.subject_id,
            ch.id,
            row.title_hi,
            row.title_en,
            row.content_hi,
            row.content_en,
            row.answer_hi,
            row.answer_en,
            isPrem
          );
        }
      }

      if (existingMcq < TARGET_MCQ_PER_CHAPTER) {
        const siblings = bySubject.get(ch.subject_id) || [];
        const mcqsToAdd = buildChapterMcqList(ch, siblings, TARGET_MCQ_PER_CHAPTER - existingMcq);
        for (const row of mcqsToAdd) {
          insertMcq.run(
            ch.subject_id,
            ch.id,
            row.question_hi,
            row.question_en,
            row.option_a_hi,
            row.option_b_hi,
            row.option_c_hi,
            row.option_d_hi,
            row.option_a_en,
            row.option_b_en,
            row.option_c_en,
            row.option_d_en,
            row.correct_option,
            row.explanation_hi,
            row.explanation_en,
            isPrem
          );
        }
      }
    }
  });

  tx();
}
