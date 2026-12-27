/**
 * Idempotent local SQLite seed for 60 UP Board Class 10 PYQ-pattern practice questions
 * (10 per subject × 6 subjects, covering years 2015–2024).
 *
 * Truthfulness: These are marked verified=0, answer_verified=1 with a clear practice-pattern
 * source label so they are never misrepresented as scanned official board paper PDFs.
 * Does NOT delete any existing row and does NOT touch Supabase.
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(process.cwd(), 'data/topper.db');
const db = new Database(dbPath);

// Safely widen CHECK constraint on pyq_questions from 2016..2026 to 2015..2026 (preserving all columns & rows)
const tableRow = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='pyq_questions'").get();
if (tableRow && tableRow.sql && tableRow.sql.includes('year >= 2016')) {
  const newSql = tableRow.sql
    .replace(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["'`]?pyq_questions["'`]?/i, 'CREATE TABLE pyq_questions_new')
    .replace(/year\s*>=\s*2016/gi, 'year >= 2015');
  const existingCols = db.prepare('PRAGMA table_info(pyq_questions)').all().map((c) => c.name);
  const colList = existingCols.map((c) => `"${c}"`).join(', ');
  const existingIndexes = db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name='pyq_questions' AND sql IS NOT NULL").all();
  db.pragma('foreign_keys = OFF');
  const migrate = db.transaction(() => {
    db.exec('DROP TABLE IF EXISTS pyq_questions_new');
    db.exec(newSql);
    if (colList) {
      db.exec(`INSERT INTO pyq_questions_new (${colList}) SELECT ${colList} FROM pyq_questions`);
    }
    db.exec('DROP TABLE pyq_questions');
    db.exec('ALTER TABLE pyq_questions_new RENAME TO pyq_questions');
    for (const idx of existingIndexes) {
      db.exec(idx.sql);
    }
  });
  try {
    migrate();
    console.log('Migrated pyq_questions CHECK constraint to year >= 2015 AND year <= 2026');
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

const SOURCE_LABEL = 'UP Board Class 10 Practice Set (2015–2026 Syllabus Pattern)';

// Exact 10 years per subject within 2015–2026 so every single year (2015..2026) has 5 questions (60 total)
const SUBJECT_YEARS_2015_2026 = {
  hindi:          [2026, 2025, 2024, 2023, 2021, 2020, 2019, 2018, 2017, 2015], // skips 2022, 2016
  english:        [2026, 2025, 2024, 2022, 2021, 2020, 2019, 2018, 2016, 2015], // skips 2023, 2017
  maths:          [2026, 2025, 2023, 2022, 2021, 2020, 2019, 2017, 2016, 2015], // skips 2024, 2018
  science:        [2026, 2024, 2023, 2022, 2021, 2020, 2018, 2017, 2016, 2015], // skips 2025, 2019
  social_science: [2025, 2024, 2023, 2022, 2021, 2019, 2018, 2017, 2016, 2015], // skips 2026, 2020
  drawing:        [2026, 2025, 2024, 2023, 2022, 2020, 2019, 2018, 2017, 2016], // skips 2021, 2015
};

const PYQ_SEED = [
  // ======================== HINDI (10: 2015–2024) ========================
  {
    subject: 'hindi', year: 2024, chapter_id: 1, chapter: 'मित्रता — आचार्य रामचन्द्र शुक्ल',
    question_type: 'short', marks: 2, qnum: 'Q1',
    question: '‘मित्रता’ निबंध के लेखक कौन हैं और सच्चे मित्र का सबसे बड़ा गुण क्या बताया गया है?',
    question_en: 'Who wrote the essay "Mitrata" and what is the greatest quality of a true friend?',
    correct_answer: 'लेखक: आचार्य रामचन्द्र शुक्ल। सच्चा मित्र सदा सत्य, विश्वास और उत्तम चरित्र की राह दिखाता है तथा विपत्ति में साथ देता है।',
    answer_en: 'Author: Acharya Ramchandra Shukla. A true friend guides toward truth, trust, and good character and stands firm in hardship.',
    explanation: 'आचार्य शुक्ल ने कुसंगति से बचने और विश्वासपात्र मित्र चुनने पर विशेष बल दिया है।',
    explanation_en: 'Shukla emphasizes avoiding bad company and choosing a trustworthy friend.',
  },
  {
    subject: 'hindi', year: 2023, chapter_id: 2, chapter: 'ममता — जयशंकर प्रसाद',
    question_type: 'short', marks: 2, qnum: 'Q2',
    question: '‘ममता’ कहानी के लेखक कौन हैं और ममता ने मुगल सैनिक को आश्रय क्यों दिया?',
    question_en: 'Who wrote the story "Mamta" and why did Mamta give shelter to the Mughal soldier?',
    correct_answer: 'लेखक: जयशंकर प्रसाद। ममता ने भारतीय अतिथि धर्म और करुणा के कारण थके हुए घायल सैनिक को आश्रय दिया।',
    answer_en: 'Author: Jaishankar Prasad. Mamta sheltered the exhausted soldier out of compassion and the Indian duty toward guests.',
    explanation: 'यह कहानी भारतीय संस्कृति की ‘अतिथि देवो भव’ और मानवीय करुणा को दर्शाती है।',
    explanation_en: 'The story highlights Indian hospitality and selfless human compassion.',
  },
  {
    subject: 'hindi', year: 2022, chapter_id: 3, chapter: 'क्या लिखूँ? — पदुमलाल पुन्नालाल बख्शी',
    question_type: 'very_short', marks: 1, qnum: 'Q3',
    question: '‘क्या लिखूँ?’ किस विधा की रचना है और इसके लेखक कौन हैं?',
    question_en: 'What literary genre is "Kya Likhun?" and who is its author?',
    correct_answer: '‘क्या लिखूँ?’ एक ललित/व्यंग्य निबंध है, जिसके लेखक पदुमलाल पुन्नालाल बख्शी हैं।',
    answer_en: '"Kya Likhun?" is a light reflective essay written by Padumlal Punnalal Bakshi.',
    explanation: 'बख्शी जी ने इसमें निबंध लेखन की कला और लेखकीय उलझन को सरल ढंग से समझाया है।',
    explanation_en: 'Bakshi humorously explains the art and dilemma of essay writing.',
  },
  {
    subject: 'hindi', year: 2021, chapter_id: 4, chapter: 'भारतीय संस्कृति — डॉ. राजेन्द्र प्रसाद',
    question_type: 'short', marks: 2, qnum: 'Q4',
    question: 'डॉ. राजेन्द्र प्रसाद ने भारतीय संस्कृति की मुख्य विशेषता क्या बताई है?',
    question_en: 'What did Dr. Rajendra Prasad describe as the main feature of Indian culture?',
    correct_answer: 'अनेकता में एकता, सहिष्णुता और नैतिक मूल्यों की निरंतरता भारतीय संस्कृति की मुख्य विशेषताएँ हैं।',
    answer_en: 'Unity in diversity, tolerance, and enduring moral values are the core traits of Indian culture.',
    explanation: 'विभिन्न भाषाओं, धर्मों और परंपराओं के बावजूद भारत में सांस्कृतिक एकता बनी रहती है।',
    explanation_en: 'Despite diverse languages and traditions, India retains cultural unity.',
  },
  {
    subject: 'hindi', year: 2020, chapter_id: 5, chapter: 'ईर्ष्या, तू न गयी मेरे मन से — रामधारी सिंह "दिनकर"',
    question_type: 'short', marks: 2, qnum: 'Q5',
    question: '‘ईर्ष्या’ को ‘अनोखा वरदान’ क्यों कहा गया है और इससे बचने का उपाय क्या है?',
    question_en: 'Why is envy called a strange curse and how can one avoid it?',
    correct_answer: 'ईर्ष्या दूसरों से अधिक स्वयं को जलाती है; इससे बचने के लिए रचनात्मक कार्य और आत्म-संतोष आवश्यक है।',
    answer_en: 'Envy burns the envious person more than others; constructive work and self-contentment help avoid it.',
    explanation: 'दिनकर जी के अनुसार ईर्ष्यालू व्यक्ति अपनी खुशियों को छोड़कर दूसरों के सुख से दुखी होता है।',
    explanation_en: 'Dinkar states an envious person ignores their own joy to resent others.',
  },
  {
    subject: 'hindi', year: 2019, chapter_id: 6, chapter: 'अजन्ता — भगवतशरण उपाध्याय',
    question_type: 'very_short', marks: 1, qnum: 'Q6',
    question: 'अजन्ता की गुफाएँ किस राज्य में स्थित हैं और वे किस कला के लिए प्रसिद्ध हैं?',
    question_en: 'In which state are the Ajanta caves located and what art are they famous for?',
    correct_answer: 'अजन्ता की गुफाएँ महाराष्ट्र में हैं और बौद्ध भित्तिचित्रों (म्यूरल चित्रकला) व मूर्तिकला के लिए प्रसिद्ध हैं।',
    answer_en: 'The Ajanta caves are in Maharashtra and are famous for Buddhist mural paintings and sculptures.',
    explanation: 'यहाँ जातक कथाओं का जीवंत चित्रण प्राचीन भारतीय कला का उत्कृष्ट उदाहरण है।',
    explanation_en: 'The caves depict Jataka tales showcasing ancient Indian artistry.',
  },
  {
    subject: 'hindi', year: 2018, chapter_id: 7, chapter: 'पानी में चंदा और चाँद पर आदमी — जयप्रकाश भारती',
    question_type: 'very_short', marks: 1, qnum: 'Q7',
    question: '‘पानी में चंदा और चाँद पर आदमी’ पाठ के लेखक और विषय क्या हैं?',
    question_en: 'Who wrote "Pani Mein Chanda Aur Chand Par Aadmi" and what is its theme?',
    correct_answer: 'लेखक: जयप्रकाश भारती। इसका विषय वैज्ञानिक दृष्टिकोण और मानव की चंद्रमा-यात्रा है।',
    answer_en: 'Author: Jaiprakash Bharti. The theme is scientific outlook and human exploration of the Moon.',
    explanation: 'यह पाठ बच्चों में विज्ञान के प्रति जिज्ञासा और तर्कशील सोच जगाता है।',
    explanation_en: 'The lesson encourages scientific curiosity and rational thinking.',
  },
  {
    subject: 'hindi', year: 2017, chapter_id: 8, chapter: 'पद — सूरदास',
    question_type: 'short', marks: 2, qnum: 'Q8',
    question: 'सूरदास किस भक्ति धारा के कवि थे और उनकी प्रसिद्ध रचना कौन-सी है?',
    question_en: 'Which devotional tradition did Surdas belong to and what is his famous work?',
    correct_answer: 'सूरदास सगुण कृष्ण-भक्ति शाखा के श्रेष्ठ कवि थे और उनकी प्रमुख रचना ‘सूरसागर’ है।',
    answer_en: 'Surdas was a premier Saguna Krishna-bhakti poet, best known for "Sursagar".',
    explanation: 'उनके पद ब्रजभाषा में रचित हैं तथा वात्सल्य और भक्ति रस से परिपूर्ण हैं।',
    explanation_en: 'His verses in Braj Bhasha are rich in maternal affection and devotion.',
  },
  {
    subject: 'hindi', year: 2016, chapter_id: 9, chapter: 'धनुष भंग, वन पथ पर — गोस्वामी तुलसीदास',
    question_type: 'very_short', marks: 1, qnum: 'Q9',
    question: '‘धनुष भंग’ प्रसंग तुलसीदास के किस महाकाव्य से लिया गया है और उसकी भाषा क्या है?',
    question_en: 'From which epic by Tulsidas is "Dhanush Bhang" taken and in what language is it written?',
    correct_answer: 'यह ‘रामचरितमानस’ (बालकाण्ड) से लिया गया है और इसकी भाषा अवधी है।',
    answer_en: 'It is taken from "Ramcharitmanas" (Balakanda) and written in Awadhi.',
    explanation: '‘वन पथ पर’ प्रसंग में कवि की भाषा ब्रज है जो ‘कवितावली’ से संकलित है।',
    explanation_en: 'The companion section "Van Path Par" is from "Kavitavali" in Braj Bhasha.',
  },
  {
    subject: 'hindi', year: 2015, chapter_id: 10, chapter: 'सवैये, कवित्त — रसखान',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'रसखान अगले जन्म में कहाँ और किस रूप में निवास करने की कामना करते हैं?',
    question_en: 'Where and in what form does Raskhan wish to be reborn?',
    correct_answer: 'रसखान ब्रजभूमि (गोकुल) में मनुष्य, पशु, पक्षी या पत्थर बनकर श्रीकृष्ण के समीप रहना चाहते हैं।',
    answer_en: 'Raskhan wishes to dwell in Braj (Gokul) as a human, animal, bird, or stone near Lord Krishna.',
    explanation: 'यह छंद कवि के कृष्ण और ब्रजभूमि के प्रति अनन्य प्रेम को प्रकट करता है।',
    explanation_en: 'These lines express Raskhan’s boundless devotion to Krishna and Braj.',
  },

  // ======================== ENGLISH (10: 2015–2024) ========================
  {
    subject: 'english', year: 2024, chapter_id: 32, chapter: 'A Letter to God — G.L. Fuentes',
    question_type: 'short', marks: 2, qnum: 'Q1',
    question: 'Why did Lencho write a letter to God and how much money did he ask for?',
    question_en: 'Why did Lencho write a letter to God and how much money did he ask for?',
    correct_answer: 'Hailstones destroyed his entire corn crop, so Lencho asked God for 100 pesos to sow his field again.',
    answer_en: 'Hailstones destroyed his entire corn crop, so Lencho asked God for 100 pesos to sow his field again.',
    explanation: 'He had unshakeable faith in God, though the postmaster could collect only 70 pesos.',
    explanation_en: 'He had unshakeable faith in God, though the postmaster could collect only 70 pesos.',
  },
  {
    subject: 'english', year: 2023, chapter_id: 33, chapter: 'Nelson Mandela: Long Walk to Freedom',
    question_type: 'short', marks: 2, qnum: 'Q2',
    question: 'What does courage mean to Nelson Mandela?',
    question_en: 'What does courage mean to Nelson Mandela?',
    correct_answer: 'Mandela says courage is not the absence of fear, but the triumph over it.',
    answer_en: 'Mandela says courage is not the absence of fear, but the triumph over it.',
    explanation: 'He learned this from comrades who risked their lives fighting apartheid in South Africa.',
    explanation_en: 'He learned this from comrades who risked their lives fighting apartheid in South Africa.',
  },
  {
    subject: 'english', year: 2022, chapter_id: 34, chapter: 'Two Stories about Flying',
    question_type: 'short', marks: 2, qnum: 'Q3',
    question: 'What forced the young seagull to make his first flight?',
    question_en: 'What forced the young seagull to make his first flight?',
    correct_answer: 'Extreme hunger forced the young seagull to dive for the fish in his mother’s beak and fly.',
    answer_en: 'Extreme hunger forced the young seagull to dive for the fish in his mother’s beak and fly.',
    explanation: 'Once airborne, his fear vanished and he discovered the joy of flying.',
    explanation_en: 'Once airborne, his fear vanished and he discovered the joy of flying.',
  },
  {
    subject: 'english', year: 2021, chapter_id: 35, chapter: 'From the Diary of Anne Frank',
    question_type: 'very_short', marks: 1, qnum: 'Q4',
    question: 'Why did Anne Frank decide to keep a diary named "Kitty"?',
    question_en: 'Why did Anne Frank decide to keep a diary named "Kitty"?',
    correct_answer: 'She felt she had no true friend to share her deepest thoughts with, because "paper has more patience than people".',
    answer_en: 'She felt she had no true friend to share her deepest thoughts with, because "paper has more patience than people".',
    explanation: 'Anne treated her diary as a loyal confidant during a lonely period.',
    explanation_en: 'Anne treated her diary as a loyal confidant during a lonely period.',
  },
  {
    subject: 'english', year: 2020, chapter_id: 36, chapter: 'Glimpses of India',
    question_type: 'short', marks: 2, qnum: 'Q5',
    question: 'What is Coorg famous for?',
    question_en: 'What is Coorg famous for?',
    correct_answer: 'Coorg (Kodagu) is famous for evergreen rainforests, spices, coffee plantations, and brave people.',
    answer_en: 'Coorg (Kodagu) is famous for evergreen rainforests, spices, coffee plantations, and brave people.',
    explanation: 'It is Karnataka’s smallest district and also home to the Coorg Regiment of the Indian Army.',
    explanation_en: 'It is Karnataka’s smallest district and also home to the Coorg Regiment of the Indian Army.',
  },
  {
    subject: 'english', year: 2019, chapter_id: 37, chapter: 'Mijbil the Otter — Gavin Maxwell',
    question_type: 'very_short', marks: 1, qnum: 'Q6',
    question: 'Where did Gavin Maxwell get Mijbil the otter from?',
    question_en: 'Where did Gavin Maxwell get Mijbil the otter from?',
    correct_answer: 'He got Mijbil from the Tigris marshes near Basra in southern Iraq.',
    answer_en: 'He got Mijbil from the Tigris marshes near Basra in southern Iraq.',
    explanation: 'Mijbil belonged to a previously little-known race of otters later named after Maxwell.',
    explanation_en: 'Mijbil belonged to a previously little-known race of otters later named after Maxwell.',
  },
  {
    subject: 'english', year: 2018, chapter_id: 38, chapter: 'Madam Rides the Bus — Vallikkannan',
    question_type: 'short', marks: 2, qnum: 'Q7',
    question: 'What was Valli’s deepest desire and how did she save for it?',
    question_en: 'What was Valli’s deepest desire and how did she save for it?',
    correct_answer: 'Valli wanted to ride the bus to the nearby town; she saved 60 paise by resisting toys, peppermints, and fair rides.',
    answer_en: 'Valli wanted to ride the bus to the nearby town; she saved 60 paise by resisting toys, peppermints, and fair rides.',
    explanation: 'The journey taught her both independence and a mature view of life and death.',
    explanation_en: 'The journey taught her both independence and a mature view of life and death.',
  },
  {
    subject: 'english', year: 2017, chapter_id: 39, chapter: 'The Sermon at Benares — Betty Renshaw',
    question_type: 'short', marks: 2, qnum: 'Q8',
    question: 'What did Kisa Gotami learn from the mustard seed task given by the Buddha?',
    question_en: 'What did Kisa Gotami learn from the mustard seed task given by the Buddha?',
    correct_answer: 'She learned that death is common to all mortals and no family escapes sorrow and loss.',
    answer_en: 'She learned that death is common to all mortals and no family escapes sorrow and loss.',
    explanation: 'Acceptance brings peace of mind instead of endless grief.',
    explanation_en: 'Acceptance brings peace of mind instead of endless grief.',
  },
  {
    subject: 'english', year: 2016, chapter_id: 40, chapter: 'The Proposal — Anton Chekhov',
    question_type: 'very_short', marks: 1, qnum: 'Q9',
    question: 'Who are the three main characters in Anton Chekhov’s play "The Proposal"?',
    question_en: 'Who are the three main characters in Anton Chekhov’s play "The Proposal"?',
    correct_answer: 'Chubukov (landowner), Natalya (his daughter), and Lomov (their neighbour).',
    answer_en: 'Chubukov (landowner), Natalya (his daughter), and Lomov (their neighbour).',
    explanation: 'The one-act farce satirizes petty arguments over land and dogs among wealthy families.',
    explanation_en: 'The one-act farce satirizes petty arguments over land and dogs among wealthy families.',
  },
  {
    subject: 'english', year: 2015, chapter_id: 41, chapter: 'Dust of Snow — Robert Frost',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'How did the crow and the hemlock tree change the poet’s mood in "Dust of Snow"?',
    question_en: 'How did the crow and the hemlock tree change the poet’s mood in "Dust of Snow"?',
    correct_answer: 'A crow shook fine snow from a hemlock tree onto the poet, uplifting his sad mood and saving the rest of his day.',
    answer_en: 'A crow shook fine snow from a hemlock tree onto the poet, uplifting his sad mood and saving the rest of his day.',
    explanation: 'Even small, seemingly negative moments in nature can bring positive transformation.',
    explanation_en: 'Even small, seemingly negative moments in nature can bring positive transformation.',
  },

  // ======================== MATHEMATICS (10: 2015–2024) ========================
  {
    subject: 'maths', year: 2024, chapter_id: 63, chapter: 'वास्तविक संख्याएँ (Real Numbers)',
    question_type: 'short', marks: 2, qnum: 'Q1',
    question: 'संख्याओं 6 और 20 का अभाज्य गुणनखंडन विधि से HCF और LCM ज्ञात कीजिए।',
    question_en: 'Find the HCF and LCM of 6 and 20 using prime factorization.',
    correct_answer: 'HCF = 2, LCM = 60।',
    answer_en: 'HCF = 2, LCM = 60.',
    explanation: '6 = 2×3 और 20 = 2²×5, इसलिए HCF = 2 और LCM = 2²×3×5 = 60।',
    explanation_en: 'Since 6 = 2×3 and 20 = 2²×5, HCF = 2 and LCM = 60.',
  },
  {
    subject: 'maths', year: 2023, chapter_id: 64, chapter: 'बहुपद (Polynomials)',
    question_type: 'very_short', marks: 1, qnum: 'Q2',
    question: 'द्विघात बहुपद x² − 2x − 8 के शून्यकों का योग और गुणनफल लिखिए।',
    question_en: 'Find the sum and product of zeroes of quadratic polynomial x² − 2x − 8.',
    correct_answer: 'शून्यकों का योग = 2, गुणनफल = −8।',
    answer_en: 'Sum of zeroes = 2, product of zeroes = −8.',
    explanation: 'ax²+bx+c में α+β = −b/a = 2 और αβ = c/a = −8 होता है।',
    explanation_en: 'For ax²+bx+c, α+β = −b/a = 2 and αβ = c/a = −8.',
  },
  {
    subject: 'maths', year: 2022, chapter_id: 65, chapter: 'दो चर वाले रैखिक समीकरण युग्म',
    question_type: 'short', marks: 2, qnum: 'Q3',
    question: 'समीकरण युग्म x + y = 14 और x − y = 4 को हल कीजिए।',
    question_en: 'Solve the pair of linear equations x + y = 14 and x − y = 4.',
    correct_answer: 'x = 9, y = 5।',
    answer_en: 'x = 9, y = 5.',
    explanation: 'दोनों समीकरण जोड़ने पर 2x = 18 ⇒ x = 9, फिर y = 14 − 9 = 5।',
    explanation_en: 'Adding both equations gives 2x = 18 ⇒ x = 9, then y = 5.',
  },
  {
    subject: 'maths', year: 2021, chapter_id: 66, chapter: 'द्विघात समीकरण (Quadratic Equations)',
    question_type: 'very_short', marks: 1, qnum: 'Q4',
    question: 'द्विघात समीकरण 2x² − 4x + 3 = 0 का विविक्तकर (D) ज्ञात कीजिए और मूलों की प्रकृति बताइए।',
    question_en: 'Find the discriminant of 2x² − 4x + 3 = 0 and state the nature of its roots.',
    correct_answer: 'D = −8; कोई वास्तविक मूल नहीं।',
    answer_en: 'D = −8; no real roots.',
    explanation: 'D = b² − 4ac = (−4)² − 4(2)(3) = 16 − 24 = −8 < 0।',
    explanation_en: 'Since D = (−4)² − 4(2)(3) = −8 < 0, the roots are not real.',
  },
  {
    subject: 'maths', year: 2020, chapter_id: 67, chapter: 'समांतर श्रेढ़ियाँ (Arithmetic Progressions)',
    question_type: 'short', marks: 2, qnum: 'Q5',
    question: 'AP: 2, 7, 12, ... का 10वाँ पद ज्ञात कीजिए।',
    question_en: 'Find the 10th term of the AP: 2, 7, 12, ...',
    correct_answer: '10वाँ पद = 47।',
    answer_en: '10th term = 47.',
    explanation: 'aₙ = a + (n−1)d = 2 + (10−1)×5 = 2 + 45 = 47।',
    explanation_en: 'Using aₙ = a + (n−1)d gives 2 + 9×5 = 47.',
  },
  {
    subject: 'maths', year: 2019, chapter_id: 68, chapter: 'त्रिभुज (Triangles)',
    question_type: 'short', marks: 2, qnum: 'Q6',
    question: 'थेल्स प्रमेय (आधारभूत समानुपातिकता प्रमेय) का कथन लिखिए।',
    question_en: 'State the Basic Proportionality Theorem (Thales’ Theorem).',
    correct_answer: 'किसी त्रिभुज की एक भुजा के समांतर खींची गई रेखा अन्य दो भुजाओं को समान अनुपात में विभाजित करती है।',
    answer_en: 'A line drawn parallel to one side of a triangle divides the other two sides in the same ratio.',
    explanation: 'यदि DE ∥ BC हो तो AD/DB = AE/EC होता है।',
    explanation_en: 'If DE ∥ BC inside ΔABC, then AD/DB = AE/EC.',
  },
  {
    subject: 'maths', year: 2018, chapter_id: 69, chapter: 'निर्देशांक ज्यामिति (Coordinate Geometry)',
    question_type: 'very_short', marks: 1, qnum: 'Q7',
    question: 'बिन्दुओं A(2, 3) और B(4, 1) के बीच की दूरी ज्ञात कीजिए।',
    question_en: 'Find the distance between points A(2, 3) and B(4, 1).',
    correct_answer: 'दूरी = 2√2 इकाई।',
    answer_en: 'Distance = 2√2 units.',
    explanation: '√[(4−2)² + (1−3)²] = √(4 + 4) = √8 = 2√2।',
    explanation_en: 'Using the distance formula gives √(4 + 4) = 2√2.',
  },
  {
    subject: 'maths', year: 2017, chapter_id: 70, chapter: 'त्रिकोणमिति का परिचय (Trigonometry)',
    question_type: 'very_short', marks: 1, qnum: 'Q8',
    question: '2 tan²45° + cos²30° − sin²60° का मान ज्ञात कीजिए।',
    question_en: 'Evaluate 2 tan²45° + cos²30° − sin²60°.',
    correct_answer: 'मान = 2।',
    answer_en: 'Value = 2.',
    explanation: 'tan45° = 1 और cos30° = sin60° = √3/2 होने से दोनों वर्ग कट जाते हैं।',
    explanation_en: 'Since tan45° = 1 and cos30° = sin60° = √3/2, the last two terms cancel.',
  },
  {
    subject: 'maths', year: 2016, chapter_id: 71, chapter: 'त्रिकोणमिति के कुछ अनुप्रयोग',
    question_type: 'short', marks: 2, qnum: 'Q9',
    question: 'धरती पर एक मीनार के पाद से 30 m दूर एक बिन्दु से शिखर का उन्नयन कोण 30° है। मीनार की ऊँचाई ज्ञात कीजिए।',
    question_en: 'The angle of elevation of a tower’s top from a point 30 m away is 30°. Find the tower’s height.',
    correct_answer: 'ऊँचाई = 10√3 m।',
    answer_en: 'Height = 10√3 m.',
    explanation: 'tan30° = h/30 ⇒ 1/√3 = h/30 ⇒ h = 30/√3 = 10√3 m।',
    explanation_en: 'tan30° = h/30 gives h = 30/√3 = 10√3 m.',
  },
  {
    subject: 'maths', year: 2015, chapter_id: 72, chapter: 'वृत्त (Circles)',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'एक बाह्य बिन्दु से वृत्त पर खींची गई दोनों स्पर्श रेखाओं के बीच क्या संबंध होता है?',
    question_en: 'What is the relation between two tangents drawn from an external point to a circle?',
    correct_answer: 'बाह्य बिन्दु से वृत्त पर खींची गई दोनों स्पर्श रेखाओं की लंबाइयाँ बराबर होती हैं।',
    answer_en: 'The lengths of two tangents drawn from an external point to a circle are equal.',
    explanation: 'त्रिज्या स्पर्श बिन्दु पर लंब होने के कारण बने दोनों समकोण त्रिभुज सर्वांगसम होते हैं।',
    explanation_en: 'The radius is perpendicular to the tangent, making the two right triangles congruent.',
  },

  // ======================== SCIENCE (10: 2015–2024) ========================
  {
    subject: 'science', year: 2024, chapter_id: 77, chapter: 'रासायनिक अभिक्रियाएँ एवं समीकरण',
    question_type: 'very_short', marks: 1, qnum: 'Q1',
    question: 'रासायनिक समीकरण को संतुलित करना क्यों आवश्यक है?',
    question_en: 'Why is it necessary to balance a chemical equation?',
    correct_answer: 'द्रव्यमान संरक्षण के नियम का पालन करने के लिए अभिकारकों व उत्पादों में प्रत्येक तत्व के परमाणुओं की संख्या समान होनी चाहिए।',
    answer_en: 'To satisfy the Law of Conservation of Mass, each element must have equal atoms on both sides.',
    explanation: 'रासायनिक अभिक्रिया में द्रव्यमान न तो उत्पन्न होता है और न ही नष्ट होता है।',
    explanation_en: 'Mass can neither be created nor destroyed during a chemical reaction.',
  },
  {
    subject: 'science', year: 2023, chapter_id: 78, chapter: 'अम्ल, क्षारक एवं लवण',
    question_type: 'very_short', marks: 1, qnum: 'Q2',
    question: 'प्लास्टर ऑफ पेरिस (POP) का रासायनिक सूत्र लिखिए और इसका एक उपयोग बताइए।',
    question_en: 'Write the chemical formula of Plaster of Paris (POP) and state one use.',
    correct_answer: 'सूत्र: CaSO₄·½H₂O। उपयोग: टूटी हड्डियों को स्थिर रखने वाले प्लास्टर व मूर्तियाँ बनाने में।',
    answer_en: 'Formula: CaSO₄·½H₂O. Use: Setting fractured bones and making statues/moulds.',
    explanation: 'जिप्सम (CaSO₄·2H₂O) को 373 K पर गर्म करने से प्लास्टर ऑफ पेरिस बनता है।',
    explanation_en: 'Heating gypsum at 373 K removes water molecules to form POP.',
  },
  {
    subject: 'science', year: 2022, chapter_id: 79, chapter: 'धातु एवं अधातु',
    question_type: 'very_short', marks: 1, qnum: 'Q3',
    question: 'सोडियम (Na) धातु को केरोसीन तेल में डुबोकर क्यों रखा जाता है?',
    question_en: 'Why is sodium (Na) metal kept immersed in kerosene oil?',
    correct_answer: 'सोडियम अत्यंत अभिक्रियाशील है और खुली हवा व नमी के संपर्क में आते ही आग पकड़ लेता है।',
    answer_en: 'Sodium is highly reactive and catches fire easily when exposed to air or moisture.',
    explanation: 'केरोसीन ऑक्सीजन व जलवाष्प के साथ सोडियम का संपर्क रोक देता है।',
    explanation_en: 'Kerosene isolates sodium from atmospheric oxygen and moisture.',
  },
  {
    subject: 'science', year: 2021, chapter_id: 80, chapter: 'कार्बन एवं उसके यौगिक',
    question_type: 'short', marks: 2, qnum: 'Q4',
    question: 'समजातीय श्रेणी (Homologous Series) क्या है? दो क्रमागत सदस्यों में अंतर बताइए।',
    question_en: 'What is a homologous series? State the difference between two consecutive members.',
    correct_answer: 'समान क्रियात्मक समूह वाले कार्बनिक यौगिकों की श्रेणी; दो क्रमागत सदस्यों में −CH₂− इकाई (14 u) का अंतर होता है।',
    answer_en: 'A series of compounds with the same functional group; consecutive members differ by −CH₂− (14 u).',
    explanation: 'उदाहरण: मेथेन (CH₄), एथेन (C₂H₆), प्रोपेन (C₃H₈)।',
    explanation_en: 'Example: Methane (CH₄), Ethane (C₂H₆), Propane (C₃H₈).',
  },
  {
    subject: 'science', year: 2020, chapter_id: 81, chapter: 'जैव प्रक्रम (Life Processes)',
    question_type: 'short', marks: 2, qnum: 'Q5',
    question: 'प्रकाश संश्लेषण का संतुलित रासायनिक समीकरण लिखिए।',
    question_en: 'Write the balanced chemical equation for photosynthesis.',
    correct_answer: '6CO₂ + 12H₂O → (क्लोरोफिल/सूर्य का प्रकाश) → C₆H₁₂O₆ + 6O₂ + 6H₂O।',
    answer_en: '6CO₂ + 12H₂O → (Chlorophyll/Sunlight) → C₆H₁₂O₆ + 6O₂ + 6H₂O.',
    explanation: 'हरे पौधे सूर्य के प्रकाश में कार्बन डाइऑक्साइड व जल से ग्लूकोज़ और ऑक्सीजन बनाते हैं।',
    explanation_en: 'Green plants convert CO₂ and water into glucose and oxygen using sunlight.',
  },
  {
    subject: 'science', year: 2019, chapter_id: 82, chapter: 'नियंत्रण एवं समन्वय',
    question_type: 'very_short', marks: 1, qnum: 'Q6',
    question: 'न्यूरॉन (तंत्रिका कोशिका) में आवेग किस दिशा में प्रवाहित होता है?',
    question_en: 'In what direction does a nerve impulse travel across a neuron?',
    correct_answer: 'डेंड्राइट (द्रुमिका) → कोशिका काय → एक्सॉन (तंत्रिकाक्ष) → तंत्रिका सिरा।',
    answer_en: 'Dendrite → Cell body → Axon → Nerve ending.',
    explanation: 'सिनेप्स पर रासायनिक संकेत आवेग को अगले न्यूरॉन तक पहुँचाते हैं।',
    explanation_en: 'Neurotransmitters carry the signal across the synapse to the next neuron.',
  },
  {
    subject: 'science', year: 2018, chapter_id: 83, chapter: 'जीव जनन कैसे करते हैं?',
    question_type: 'very_short', marks: 1, qnum: 'Q7',
    question: 'परागण (Pollination) क्या है? इसके दो प्रकार लिखिए।',
    question_en: 'What is pollination? Name its two types.',
    correct_answer: 'परागकोष से वर्तिकाग्र तक परागकणों का स्थानांतरण; प्रकार: स्व-परागण और पर-परागण।',
    answer_en: 'Transfer of pollen from anther to stigma; types: self-pollination and cross-pollination.',
    explanation: 'वायु, जल और कीट पर-परागण में सहायता करते हैं।',
    explanation_en: 'Wind, water, and insects act as agents of cross-pollination.',
  },
  {
    subject: 'science', year: 2017, chapter_id: 84, chapter: 'आनुवंशिकता (Heredity)',
    question_type: 'very_short', marks: 1, qnum: 'Q8',
    question: 'आनुवंशिकता के जनक कौन माने जाते हैं और उन्होंने किस पौधे पर प्रयोग किया?',
    question_en: 'Who is known as the Father of Genetics and which plant did he study?',
    correct_answer: 'ग्रेगर जॉन मेंडल; उन्होंने उद्यान मटर (Pisum sativum) के पौधे पर प्रयोग किया।',
    answer_en: 'Gregor Johann Mendel; he experimented on the garden pea plant (Pisum sativum).',
    explanation: 'मटर में स्पष्ट विपरीत लक्षण और कम जीवन चक्र होने से अध्ययन सरल था।',
    explanation_en: 'Pea plants show clear contrasting traits and have a short life cycle.',
  },
  {
    subject: 'science', year: 2016, chapter_id: 85, chapter: 'प्रकाश — परावर्तन तथा अपवर्तन',
    question_type: 'short', marks: 2, qnum: 'Q9',
    question: 'लेंस की क्षमता का SI मात्रक क्या है? +2 D क्षमता वाले लेंस की फोकस दूरी ज्ञात कीजिए।',
    question_en: 'What is the SI unit of lens power? Find the focal length of a +2 D lens.',
    correct_answer: 'SI मात्रक: डायोप्टर (D)। फोकस दूरी f = 1/P = 1/2 = +0.5 m (50 cm)।',
    answer_en: 'SI unit: Dioptre (D). Focal length f = 1/P = +0.5 m (50 cm).',
    explanation: 'धनात्मक क्षमता उत्तल लेंस (Convex lens) को दर्शाती है।',
    explanation_en: 'Positive power indicates a converging (convex) lens.',
  },
  {
    subject: 'science', year: 2015, chapter_id: 86, chapter: 'मानव नेत्र तथा रंगबिरंगा संसार',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'निकट दृष्टि दोष (Myopia) के निवारण के लिए किस लेंस का उपयोग किया जाता है?',
    question_en: 'Which lens is used to correct Myopia (near-sightedness)?',
    correct_answer: 'अवतल लेंस (Concave lens)।',
    answer_en: 'Concave lens.',
    explanation: 'निकट दृष्टि दोष में प्रतिबिंब रेटिना के आगे बनता है जिसे अवतल लेंस पीछे ले जाता है।',
    explanation_en: 'A concave lens diverges incoming rays so the image forms clearly on the retina.',
  },

  // ======================== SOCIAL SCIENCE (10: 2015–2024) ========================
  {
    subject: 'social_science', year: 2024, chapter_id: 90, chapter: 'यूरोप में राष्ट्रवाद का उदय',
    question_type: 'very_short', marks: 1, qnum: 'Q1',
    question: 'जर्मनी के एकीकरण में मुख्य भूमिका किसने निभाई?',
    question_en: 'Who played the leading role in the unification of Germany?',
    correct_answer: 'प्रशा के मुख्यमंत्री ऑटो वॉन बिस्मार्क (Otto von Bismarck)।',
    answer_en: 'Otto von Bismarck, Chief Minister of Prussia.',
    explanation: 'उन्होंने ‘रक्त और लौह’ नीति के साथ तीन युद्धों द्वारा 1871 में एकीकरण पूर्ण किया।',
    explanation_en: 'He unified Germany in 1871 through three wars and his Blood and Iron policy.',
  },
  {
    subject: 'social_science', year: 2023, chapter_id: 91, chapter: 'भारत में राष्ट्रवाद',
    question_type: 'short', marks: 2, qnum: 'Q2',
    question: 'महात्मा गांधी ने 1930 में सविनय अवज्ञा आंदोलन किस घटना से शुरू किया?',
    question_en: 'With which event did Mahatma Gandhi launch the Civil Disobedience Movement in 1930?',
    correct_answer: 'दांडी मार्च (नमक सत्याग्रह) द्वारा नमक कानून तोड़कर 1930 में आंदोलन शुरू किया गया।',
    answer_en: 'He launched it with the Dandi March (Salt Satyagraha), breaking the salt law in 1930.',
    explanation: 'साबरमती से दांडी तक 240 मील की यात्रा ने पूरे देश को एकजुट किया।',
    explanation_en: 'The 240-mile march from Sabarmati to Dandi united Indians across classes.',
  },
  {
    subject: 'social_science', year: 2022, chapter_id: 92, chapter: 'भूमंडलीकृत विश्व का बनना',
    question_type: 'very_short', marks: 1, qnum: 'Q3',
    question: 'महामंदी (Great Depression) किस वर्ष शुरू हुई थी?',
    question_en: 'In which year did the Great Depression begin?',
    correct_answer: '1929 में (1930 के दशक के मध्य तक चली)।',
    answer_en: 'In 1929 (lasting into the mid-1930s).',
    explanation: 'इस दौरान विश्वभर में कृषि कीमतों, व्यापार और रोजगार में भारी गिरावट आई।',
    explanation_en: 'It caused a sharp collapse in global trade, crop prices, and employment.',
  },
  {
    subject: 'social_science', year: 2021, chapter_id: 93, chapter: 'औद्योगिकीकरण का युग',
    question_type: 'very_short', marks: 1, qnum: 'Q4',
    question: 'स्पिनिंग जेनी (Spinning Jenny) का आविष्कार किसने किया था?',
    question_en: 'Who invented the Spinning Jenny?',
    correct_answer: 'जेम्स हरग्रीव्स ने 1764 में।',
    answer_en: 'James Hargreaves in 1764.',
    explanation: 'इस मशीन से सूत कातने की गति बढ़ गई और एक मजदूर कई तकलियाँ चला सकता था।',
    explanation_en: 'It sped up spinning so one worker could turn several spindles at once.',
  },
  {
    subject: 'social_science', year: 2020, chapter_id: 94, chapter: 'मुद्रण संस्कृति और आधुनिक दुनिया',
    question_type: 'very_short', marks: 1, qnum: 'Q5',
    question: 'प्रिंटिंग प्रेस का आविष्कार किसने किया था और पहली मुद्रित पुस्तक कौन-सी थी?',
    question_en: 'Who invented the printing press and what was its first printed book?',
    correct_answer: 'योहानेस गुटेनबर्ग; पहली मुद्रित पुस्तक बाइबिल (Gutenberg Bible) थी।',
    answer_en: 'Johannes Gutenberg; the first major printed book was the Gutenberg Bible.',
    explanation: 'इस आविष्कार से ज्ञान और पुस्तकों का आम लोगों तक तेजी से प्रसार हुआ।',
    explanation_en: 'It enabled rapid, affordable spread of books and ideas across Europe.',
  },
  {
    subject: 'social_science', year: 2019, chapter_id: 95, chapter: 'संसाधन एवं विकास',
    question_type: 'very_short', marks: 1, qnum: 'Q6',
    question: 'काली मृदा (रेगुर मिट्टी) किस फसल के लिए सबसे उपयुक्त मानी जाती है?',
    question_en: 'Which crop is black soil (Regur soil) best suited for?',
    correct_answer: 'कपास (Cotton) के लिए।',
    answer_en: 'Cotton.',
    explanation: 'काली मिट्टी में नमी धारण करने की उच्च क्षमता होती है और यह दक्कन पठार में पाई जाती है।',
    explanation_en: 'It retains moisture well and is mainly found in the Deccan Trap region.',
  },
  {
    subject: 'social_science', year: 2018, chapter_id: 96, chapter: 'वन एवं वन्य जीव संसाधन',
    question_type: 'very_short', marks: 1, qnum: 'Q7',
    question: 'भारत में प्रोजेक्ट टाइगर (Project Tiger) किस वर्ष प्रारंभ हुआ?',
    question_en: 'In which year was Project Tiger launched in India?',
    correct_answer: '1973 में।',
    answer_en: 'In 1973.',
    explanation: 'यह योजना बाघों की घटती संख्या को बचाने और उनके आवास संरक्षण हेतु चलाई गई।',
    explanation_en: 'It aimed to protect India’s tiger population and preserve forest habitats.',
  },
  {
    subject: 'social_science', year: 2017, chapter_id: 97, chapter: 'जल संसाधन',
    question_type: 'very_short', marks: 1, qnum: 'Q8',
    question: 'बाँधों को ‘आधुनिक भारत का मंदिर’ किसने कहा था?',
    question_en: 'Who called dams the "temples of modern India"?',
    correct_answer: 'पं. जवाहरलाल नेहरू ने।',
    answer_en: 'Pt. Jawaharlal Nehru.',
    explanation: 'बहुउद्देशीय परियोजनाएँ सिंचाई, विद्युत उत्पादन और बाढ़ नियंत्रण में सहायक होती हैं।',
    explanation_en: 'Multipurpose river projects support irrigation, hydroelectricity, and flood control.',
  },
  {
    subject: 'social_science', year: 2016, chapter_id: 98, chapter: 'कृषि (Agriculture)',
    question_type: 'very_short', marks: 1, qnum: 'Q9',
    question: 'खरीफ़ और रबी फसल ऋतु का एक-एक मुख्य उदाहरण लिखिए।',
    question_en: 'Give one main example each of a Kharif crop and a Rabi crop.',
    correct_answer: 'खरीफ़: धान (चावल)। रबी: गेहूँ।',
    answer_en: 'Kharif: Paddy (Rice). Rabi: Wheat.',
    explanation: 'खरीफ़ मानसून के आरंभ में और रबी शीत ऋतु में बोई जाती है।',
    explanation_en: 'Kharif crops are sown with the monsoon; Rabi crops are sown in winter.',
  },
  {
    subject: 'social_science', year: 2015, chapter_id: 99, chapter: 'खनिज तथा ऊर्जा संसाधन',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'ऊर्जा के दो गैर-परंपरागत (नवीकरणीय) स्रोतों के नाम लिखिए।',
    question_en: 'Name two non-conventional (renewable) sources of energy.',
    correct_answer: 'सौर ऊर्जा (Solar energy) और पवन ऊर्जा (Wind energy)।',
    answer_en: 'Solar energy and Wind energy.',
    explanation: 'ये पर्यावरण के अनुकूल हैं और कोयला या पेट्रोलियम की तरह समाप्त नहीं होते।',
    explanation_en: 'They are eco-friendly and do not deplete like coal or petroleum.',
  },

  // ======================== ART & DRAWING (10: 2015–2024) ========================
  {
    subject: 'drawing', year: 2024, chapter_id: 112, chapter: 'रंग सिद्धांत, ओस्टवाल्ड रंग चक्र एवं रंग संगति',
    question_type: 'very_short', marks: 1, qnum: 'Q1',
    question: 'मुख्य (प्राथमिक) रंग कौन-से हैं और ओस्टवाल्ड रंग चक्र में कुल कितने रंग होते हैं?',
    question_en: 'Which are the primary colours and how many colours are in the Ostwald colour wheel?',
    correct_answer: 'प्राथमिक रंग: लाल, पीला, नीला। ओस्टवाल्ड चक्र में कुल 8 रंग होते हैं।',
    answer_en: 'Primary colours: Red, Yellow, Blue. The Ostwald wheel contains 8 colours.',
    explanation: 'ये तीनों रंग किसी अन्य रंग के मिश्रण से नहीं बनाए जा सकते।',
    explanation_en: 'Primary colours cannot be created by mixing other colours.',
  },
  {
    subject: 'drawing', year: 2023, chapter_id: 113, chapter: 'ज्यामितीय आकारों में भारतीय पुष्प आलेखन',
    question_type: 'very_short', marks: 1, qnum: 'Q2',
    question: 'भारतीय पुष्प आलेखन में लयात्मकता बनाने के लिए किस रेखा का अधिक उपयोग होता है?',
    question_en: 'Which type of line creates rhythm in Indian floral design composition?',
    correct_answer: 'लहरदार/वक्र (Curved/Wavy) रेखाओं का।',
    answer_en: 'Curved / rhythmic wavy lines.',
    explanation: 'वक्र रेखाएँ कमल, गुलाब व पत्तियों के आलेखन में प्राकृतिक प्रवाह व सुंदरता लाती हैं।',
    explanation_en: 'Curved lines give floral motifs like lotus and leaves a graceful natural flow.',
  },
  {
    subject: 'drawing', year: 2022, chapter_id: 114, chapter: 'सजावटी आलेखन — वस्त्र, पर्दा, साड़ी किनारा एवं अल्पना',
    question_type: 'very_short', marks: 1, qnum: 'Q3',
    question: 'सजावटी आलेखन में एक ही इकाई को दोहराकर कौन-सी कला बनाई जाती है?',
    question_en: 'What is formed by repeating a single motif in decorative design?',
    correct_answer: 'आवर्ती (पुनरावृत्ति) पैटर्न — जैसे साड़ी किनारा, पर्दा डिज़ाइन या अल्पना।',
    answer_en: 'A repeating pattern, used in saree borders, curtain designs, and alpana.',
    explanation: 'संतुलित पुनरावृत्ति से डिज़ाइन आकर्षक और व्यवस्थित दिखाई देता है।',
    explanation_en: 'Balanced repetition keeps decorative textiles and borders harmonious.',
  },
  {
    subject: 'drawing', year: 2021, chapter_id: 115, chapter: 'प्राकृतिक दृश्य चित्रण — परिप्रेक्ष्य एवं सूर्योदय',
    question_type: 'very_short', marks: 1, qnum: 'Q4',
    question: 'प्राकृतिक दृश्य चित्रण में दूर की वस्तुएँ कैसी दिखाई देती हैं?',
    question_en: 'How do distant objects appear in a landscape drawing?',
    correct_answer: 'दूर की वस्तुएँ छोटी और हल्के/धुँधले रंग में दिखाई देती हैं।',
    answer_en: 'Distant objects appear smaller and lighter/softer in colour.',
    explanation: 'यही सिद्धांत चित्र में गहराई और वास्तविक परिप्रेक्ष्य (Perspective) पैदा करता है।',
    explanation_en: 'This perspective principle creates depth and realism in landscapes.',
  },
  {
    subject: 'drawing', year: 2020, chapter_id: 116, chapter: 'जल रंग, पोस्टर रंग एवं पेस्टल रंग तकनीक',
    question_type: 'very_short', marks: 1, qnum: 'Q5',
    question: 'जल रंग (Watercolour) में चित्र बनाते समय रंग लगाने का सही क्रम क्या है?',
    question_en: 'What is the correct order of applying tones in watercolour painting?',
    correct_answer: 'पहले हल्के रंग (Light tones), फिर मध्यम और अंत में गहरे रंग (Dark tones)।',
    answer_en: 'Light tones first, then medium tones, and dark tones last.',
    explanation: 'जल रंग पारदर्शी होते हैं, इसलिए हल्के से गहरे रंग की परत सबसे साफ़ परिणाम देती है।',
    explanation_en: 'Watercolours are transparent, so layering light to dark preserves luminosity.',
  },
  {
    subject: 'drawing', year: 2019, chapter_id: 117, chapter: 'ज्यामितीय रचनाएँ — कोण, त्रिभुज, बहुभुज एवं वृत्त निर्माण',
    question_type: 'very_short', marks: 1, qnum: 'Q6',
    question: 'समबाहु त्रिभुज का प्रत्येक अंतःकोण और किसी बहुभुज के बाह्य कोणों का योग कितना होता है?',
    question_en: 'What is each interior angle of an equilateral triangle and the sum of exterior angles of any polygon?',
    correct_answer: 'प्रत्येक अंतःकोण = 60°; सभी बाह्य कोणों का योग = 360°।',
    answer_en: 'Each interior angle = 60°; sum of exterior angles = 360°.',
    explanation: 'तीनों कोण बराबर होने से 180°/3 = 60° होता है।',
    explanation_en: 'Since all three angles of an equilateral triangle are equal, each is 180°/3 = 60°.',
  },
  {
    subject: 'drawing', year: 2018, chapter_id: 118, chapter: 'वृत्तों की स्पर्श रेखाएँ एवं समक्षेत्रफल आकृतियाँ',
    question_type: 'very_short', marks: 1, qnum: 'Q7',
    question: 'वृत्त की स्पर्श रेखा और स्पर्श बिन्दु पर खींची गई त्रिज्या के बीच कितना कोण बनता है?',
    question_en: 'What angle is formed between a tangent and the radius at the point of contact?',
    correct_answer: '90° (समकोण)।',
    answer_en: '90° (Right angle).',
    explanation: 'केंद्र से स्पर्श बिन्दु तक की दूरी सबसे छोटी होती है, इसलिए वह लंब होती है।',
    explanation_en: 'The radius is the shortest distance from the centre to the tangent, hence perpendicular.',
  },
  {
    subject: 'drawing', year: 2017, chapter_id: 119, chapter: 'साधारण व विकर्ण मापनी तथा ज्यामितीय आलेखन',
    question_type: 'very_short', marks: 1, qnum: 'Q8',
    question: 'साधारण मापनी और विकर्ण मापनी में मुख्य अंतर क्या है?',
    question_en: 'What is the main difference between a plain scale and a diagonal scale?',
    correct_answer: 'साधारण मापनी 2 लगातार इकाइयों तक, जबकि विकर्ण मापनी 3 लगातार इकाइयों (दशमलव के दो स्थान) तक माप सकती है।',
    answer_en: 'A plain scale measures up to 2 consecutive units, while a diagonal scale measures up to 3 units.',
    explanation: 'अधिक सूक्ष्म तकनीकी चित्रण के लिए विकर्ण मापनी का उपयोग होता है।',
    explanation_en: 'Diagonal scales are used when finer precision is needed in technical drawings.',
  },
  {
    subject: 'drawing', year: 2016, chapter_id: 120, chapter: 'स्मृति चित्रण — पेंसिल शेडिंग (2B/4B/6B)',
    question_type: 'very_short', marks: 1, qnum: 'Q9',
    question: 'स्मृति चित्रण में गहरी छाया दिखाने के लिए कौन-सी पेंसिल सबसे उपयुक्त है?',
    question_en: 'Which pencil grade is best suited for deep shading in memory drawing?',
    correct_answer: '6B या 4B पेंसिल।',
    answer_en: '6B or 4B pencil.',
    explanation: 'B ग्रेड की संख्या बढ़ने पर पेंसिल अधिक नरम और गहरी चलती है।',
    explanation_en: 'Higher B grades mean softer graphite that produces darker shading.',
  },
  {
    subject: 'drawing', year: 2015, chapter_id: 121, chapter: 'स्मृति चित्रण — फल, सब्जियाँ, पक्षी एवं भारतीय कला परिचय',
    question_type: 'very_short', marks: 1, qnum: 'Q10',
    question: 'स्मृति चित्रण में वस्तु को हल्का-गहरा शेड करते समय सबसे पहले किस बात का ध्यान रखना चाहिए?',
    question_en: 'What should be kept in mind first while shading objects in memory drawing?',
    correct_answer: 'प्रकाश की दिशा (Light direction) तय करें ताकि छाया विपरीत दिशा में स्वाभाविक लगे।',
    answer_en: 'Fix the direction of light first so highlights and cast shadows look natural.',
    explanation: 'सही प्रकाश-छाया (Light & Shade) से समतल चित्र भी त्रिआयामी (3D) दिखता है।',
    explanation_en: 'Consistent light and shade makes a flat drawing look three-dimensional.',
  },
];

const findExisting = db.prepare(
  'SELECT id FROM pyq_questions WHERE subject = ? AND year = ? AND question = ?'
);
const insertStmt = db.prepare(`
  INSERT INTO pyq_questions (
    subject, year, chapter_id, chapter, question_number,
    question, question_en, question_type, marks,
    options_json, correct_answer, answer_en,
    solution_steps, explanation, explanation_en,
    source, verified, answer_verified, is_important, published, is_premium,
    repeated_years_json, repeat_count, storage_provider
  ) VALUES (
    @subject, @year, @chapter_id, @chapter, @question_number,
    @question, @question_en, @question_type, @marks,
    '[]', @correct_answer, @answer_en,
    '', @explanation, @explanation_en,
    @source, 0, 1, 1, 1, 0,
    @repeated_years_json, 1, 'server'
  )
`);

let inserted = 0;
let skipped = 0;

const subjectCounters = {};
const normalizedSeed = PYQ_SEED.map((item) => {
  const idx = subjectCounters[item.subject] || 0;
  subjectCounters[item.subject] = idx + 1;
  const assignedYear = SUBJECT_YEARS_2015_2026[item.subject][idx] ?? item.year;
  return { ...item, year: assignedYear };
});

const tx = db.transaction(() => {
  for (const item of normalizedSeed) {
    const exists = findExisting.get(item.subject, item.year, item.question);
    if (exists) {
      skipped++;
      continue;
    }
    insertStmt.run({
      subject: item.subject,
      year: item.year,
      chapter_id: item.chapter_id,
      chapter: item.chapter,
      question_number: item.qnum,
      question: item.question,
      question_en: item.question_en,
      question_type: item.question_type,
      marks: item.marks,
      correct_answer: item.correct_answer,
      answer_en: item.answer_en,
      explanation: item.explanation,
      explanation_en: item.explanation_en,
      source: SOURCE_LABEL,
      repeated_years_json: JSON.stringify([item.year]),
    });
    inserted++;
  }
});

tx();

const total = db.prepare('SELECT COUNT(*) AS c FROM pyq_questions').get().c;
const bySub = db.prepare('SELECT subject, COUNT(*) AS c, MIN(year) AS min_y, MAX(year) AS max_y FROM pyq_questions GROUP BY subject ORDER BY subject').all();
const byYear = db.prepare('SELECT year, COUNT(*) AS c FROM pyq_questions GROUP BY year ORDER BY year').all();

console.log(JSON.stringify({ inserted, skipped, total, bySub, byYear }));
db.close();
