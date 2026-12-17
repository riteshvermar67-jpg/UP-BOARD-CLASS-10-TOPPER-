import type { ContentLabel, MaterialCategory, SubjectId } from '../types.ts';
import { HINDI_MATERIALS, HINDI_MCQS } from './subjects/hindiContent.ts';
import { ENGLISH_MATERIALS, ENGLISH_MCQS } from './subjects/englishContent.ts';
import { MATHS_MATERIALS, MATHS_MCQS } from './subjects/mathsContent.ts';
import { SCIENCE_MATERIALS, SCIENCE_MCQS } from './subjects/scienceContent.ts';
import { SOCIAL_SCIENCE_MATERIALS, SOCIAL_SCIENCE_MCQS } from './subjects/socialScienceContent.ts';
import { DRAWING_MATERIALS, DRAWING_MCQS } from './subjects/drawingContent.ts';
import {
  remapLegacyChapterNumber,
} from './syllabusContentCoverage.ts';
import {
  buildStudySystemMaterials,
  buildStudySystemMcqs,
  buildStudySystemNotes,
  STUDY_SYSTEM_SOURCE,
  STUDY_SYSTEM_VERIFIED_BY,
  type SeedStudyNoteItem,
} from './studyPacks/index.ts';

export { STUDY_SYSTEM_SOURCE, STUDY_SYSTEM_VERIFIED_BY, type SeedStudyNoteItem };

export interface SeedMaterialItem {
  subject_id: SubjectId;
  chapter_number: number;
  category: Exclude<MaterialCategory, 'board_paper'>;
  content_label: ContentLabel;
  title_hi: string;
  title_en: string;
  content_hi: string;
  content_en: string;
  answer_hi: string;
  answer_en: string;
  is_premium: number;
}

export interface SeedMcqItem {
  subject_id: SubjectId;
  chapter_number: number;
  content_label: ContentLabel;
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

/**
 * Syllabus-aligned Practice Materials (Simple Hindi + English) for all 6 UP Board Class 10 subjects.
 * IMPORTANT:
 * - All items below are explicitly tagged `content_label: 'practice'` (अभ्यास सामग्री).
 * - Zero fabricated previous-year board papers are ever seeded here.
 * - Official/Verified materials and genuine 10-year board papers are published by MR. RITESH BABU via Admin CMS.
 */
export const SEED_PRACTICE_MATERIALS: SeedMaterialItem[] = [
  // ===================== 1. HINDI =====================
  {
    subject_id: 'hindi',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: 'आचार्य रामचन्द्र शुक्ल ने कुसंगति की तुलना किससे की है?',
    title_en: 'What has Acharya Ramchandra Shukla compared bad company to?',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: मित्रता)',
    content_en: 'Very Short Answer Practice Question (Chapter 1: Mitrata)',
    answer_hi: 'आचार्य रामचन्द्र शुक्ल ने कुसंगति की तुलना "भयानक ज्वर" से की है, जो व्यक्ति की नीति और सद्वृत्ति का नाश कर देती है।',
    answer_en: 'Acharya Ramchandra Shukla compared bad company to a "severe fever" that destroys moral character and good habits.',
    is_premium: 0,
  },
  {
    subject_id: 'hindi',
    chapter_number: 2,
    category: 'note',
    content_label: 'practice',
    title_hi: 'अध्याय नोट्स (सरल हिन्दी): ममता — जयशंकर प्रसाद',
    title_en: 'Chapter Notes: Mamta — Jaishankar Prasad',
    content_hi:
      'सरल सारांश:\n"ममता" जयशंकर प्रसाद द्वारा रचित प्रसिद्ध ऐतिहासिक कहानी है। ममता रोहतास दुर्ग के मंत्री चूड़ामणि की विधवा पुत्री थी। जब उसके पिता ने शेरशाह से रिश्वत में सोने के थाल लिए, तो ममता ने इसे "अनर्थ" कहकर अस्वीकार कर दिया।\n\nमुख्य अध्ययन बिंदु:\n1. स्वाभिमान एवं कर्तव्यनिष्ठा: ममता ने धन-वैभव की अपेक्षा भारतीय नारी के आदर्श और स्वाभिमान को चुना।\n2. अतिथि सत्कार: चौसा के युद्ध के बाद थके हुए मुगल बादशाह हुमायूँ को उसने अपनी झोपड़ी में आश्रय दिया और धर्म निभाया।\n3. निष्कर्ष: जीवन के अंत में हुमायूँ के पुत्र अकबर ने ममता की झोपड़ी के स्थान पर अष्टकोण मंदिर बनवाया।',
    content_en:
      'Summary:\n"Mamta" by Jaishankar Prasad portrays the dignity, patriotism, and hospitality of Mamta, the widowed daughter of Chudamani, minister of Rohtas fort.\n\nKey Points:\n1. Rejects bribery in gold from Sher Shah.\n2. Shelters a weary Humayun following the ideal of Atithi Devo Bhava.',
    answer_hi: '',
    answer_en: '',
    is_premium: 0,
  },
  {
    subject_id: 'hindi',
    chapter_number: 1,
    category: 'short_answer',
    content_label: 'practice',
    title_hi: 'युवा पुरुष की संगति के विषय में आचार्य शुक्ल का क्या मत है?',
    title_en: 'What is Acharya Shukla’s view on the company kept by young people?',
    content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: मित्रता)',
    content_en: 'Short Answer Practice Question (Chapter 1: Mitrata)',
    answer_hi:
      'आचार्य शुक्ल के अनुसार यदि युवा पुरुष की संगति बुरी होगी तो वह उसके पैरों में बंधी चक्की के समान होगी, जो उसे दिन-रात अवनति के गड्ढे में गिराती जाएगी। इसके विपरीत अच्छी संगति सहारा देने वाली बाहु के समान होती है जो निरंतर उन्नति की ओर ले जाती है।',
    answer_en:
      'According to Acharya Shukla, bad company acts like a millstone dragging a youth downward, whereas good company acts like a supportive arm lifting one toward steady progress.',
    is_premium: 0,
  },
  {
    subject_id: 'hindi',
    chapter_number: 8,
    category: 'long_answer',
    content_label: 'practice',
    title_hi: 'सूरदास के "पद" पाठ का काव्य-सौंदर्य एवं भक्ति भावना स्पष्ट कीजिए।',
    title_en: 'Explain the poetic beauty and devotional spirit in Surdas’s "Pad".',
    content_hi: 'दीर्घ उत्तरीय अभ्यास प्रश्न (काव्य खण्ड: सूरदास — पद)',
    content_en: 'Long Answer Practice Question (Poetry: Surdas — Pad)',
    answer_hi:
      'महाकवि सूरदास कृष्ण-भक्ति शाखा के सर्वश्रेष्ठ कवि हैं। उनके "पद" में निम्नलिखित प्रमुख विशेषताएँ मिलती हैं:\n1. विनय और अनन्य भक्ति: "चरण-कमल बंदौं हरि राई" में कवि ने ईश्वर की कृपा से असंभव कार्य भी संभव होने की बात कही है।\n2. वात्सल्य वर्णन: बालकृष्ण की चेष्टाओं और माता यशोदा के स्नेह का सजीव चित्रण किया गया है।\n3. भाषा व अलंकार: मधुर ब्रजभाषा, गेय पद शैली तथा रूपक, अनुप्रास एवं दृष्टांत अलंकारों का सुंदर प्रयोग हुआ है।',
    answer_en:
      'Surdas’s "Pad" showcases deep devotion to Lord Krishna, tender Vatsalya depiction, lyrical Brajbhasha diction, and graceful metaphors such as Charan-Kamal.',
    is_premium: 1,
  },

  // ===================== 2. ENGLISH =====================
  {
    subject_id: 'english',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: '"A Letter to God" में लेंचो का घर कहाँ स्थित था?',
    title_en: 'Where was Lencho’s house situated in "A Letter to God"?',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (Chapter 1: A Letter to God)',
    content_en: 'Very Short Answer Practice Question (Chapter 1: A Letter to God)',
    answer_hi: 'लेंचो का घर पूरी घाटी में एकमात्र घर था जो एक नीची पहाड़ी की चोटी (crest of a low hill) पर स्थित था।',
    answer_en: 'Lencho’s house was the only one in the entire valley, situated on the crest of a low hill.',
    is_premium: 0,
  },
  {
    subject_id: 'english',
    chapter_number: 1,
    category: 'important_qa',
    content_label: 'practice',
    title_hi: 'पोस्टमास्टर ने लेंचो के पत्र का उत्तर देने का निर्णय क्यों लिया?',
    title_en: 'Why did the postmaster decide to answer Lencho’s letter?',
    content_hi: 'महत्वपूर्ण अभ्यास प्रश्न (First Flight — Chapter 1)',
    content_en: 'Important Practice Question (First Flight — Chapter 1)',
    answer_hi:
      'पोस्टमास्टर लेंचो के ईश्वर के प्रति अटूट विश्वास से अत्यंत प्रभावित हुआ। वह लेखक का ईश्वर पर विश्वास टूटने नहीं देना चाहता था, इसलिए उसने अपने वेतन का हिस्सा और सहकर्मियों से धन एकत्र कर 70 पेसो भेजे।',
    answer_en:
      'The postmaster was deeply moved by Lencho’s unshakeable faith in God. Not wanting to shake the writer’s faith, he collected 70 pesos from his own salary and colleagues and mailed it signed "God".',
    is_premium: 0,
  },
  {
    subject_id: 'english',
    chapter_number: 2,
    category: 'short_answer',
    content_label: 'practice',
    title_hi: 'नेल्सन मंडेला के अनुसार साहस (Courage) का वास्तविक अर्थ क्या है?',
    title_en: 'What does "courage" mean to Nelson Mandela?',
    content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (Chapter 2: Long Walk to Freedom)',
    content_en: 'Short Answer Practice Question (Chapter 2: Long Walk to Freedom)',
    answer_hi:
      'नेल्सन मंडेला के अनुसार साहस का अर्थ भय का न होना (absence of fear) नहीं है, बल्कि भय पर विजय प्राप्त करना (triumph over fear) है। बहादुर व्यक्ति वह है जो डर को जीत लेता है।',
    answer_en:
      'According to Nelson Mandela, courage is not the absence of fear, but the triumph over it. A brave person is not one who feels no fear, but one who conquers that fear.',
    is_premium: 0,
  },
  {
    subject_id: 'english',
    chapter_number: 2,
    category: 'long_answer',
    content_label: 'practice',
    title_hi: 'नेल्सन मंडेला द्वारा बताए गए "Twin Obligations" (दोहरे कर्तव्यों) की व्याख्या कीजिए।',
    title_en: 'Explain the "Twin Obligations" described by Nelson Mandela.',
    content_hi: 'दीर्घ उत्तरीय अभ्यास प्रश्न (Chapter 2: Long Walk to Freedom)',
    content_en: 'Long Answer Practice Question (Chapter 2: Long Walk to Freedom)',
    answer_hi:
      'नेल्सन मंडेला बताते हैं कि प्रत्येक मनुष्य के जीवन में दो प्रमुख कर्तव्य होते हैं:\n1. अपने परिवार, माता-पिता, पत्नी और बच्चों के प्रति कर्तव्य।\n2. अपने समाज, समुदाय और देश के प्रति कर्तव्य।\nदक्षिण अफ्रीका में रंगभेद (Apartheid) की व्यवस्था के कारण किसी अश्वेत व्यक्ति के लिए इन दोनों कर्तव्यों को एक साथ निभाना असंभव था। देश की स्वतंत्रता के संघर्ष में मंडेला को अपने परिवार से दूर रहना पड़ा।',
    answer_en:
      'Mandela states every individual has twin obligations: first to family, parents, wife, and children; second to their people, community, and country. Under Apartheid in South Africa, fulfilling both simultaneously was nearly impossible for a Black citizen.',
    is_premium: 1,
  },

  // ===================== 3. MATHEMATICS =====================
  {
    subject_id: 'maths',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: 'संख्या 140 को अभाज्य गुणनखंडों के गुणनफल के रूप में व्यक्त कीजिए।',
    title_en: 'Express 140 as a product of its prime factors.',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: वास्तविक संख्याएँ)',
    content_en: 'Very Short Answer Practice Question (Chapter 1: Real Numbers)',
    answer_hi: '140 = 2 × 70 = 2 × 2 × 35 = 2 × 2 × 5 × 7 = 2² × 5 × 7।',
    answer_en: '140 = 2 × 2 × 5 × 7 = 2² × 5 × 7.',
    is_premium: 0,
  },
  {
    subject_id: 'maths',
    chapter_number: 2,
    category: 'important_qa',
    content_label: 'practice',
    title_hi: 'द्विघात बहुपद ax² + bx + c के शून्यकों (α, β) और गुणांकों के बीच संबंध लिखिए।',
    title_en: 'Write the relationship between zeroes (α, β) and coefficients of quadratic polynomial ax² + bx + c.',
    content_hi: 'महत्वपूर्ण सूत्र एवं अभ्यास प्रश्न (अध्याय 2: बहुपद)',
    content_en: 'Important Formula & Practice Question (Chapter 2: Polynomials)',
    answer_hi:
      'यदि द्विघात बहुपद P(x) = ax² + bx + c (a ≠ 0) के शून्यक α और β हों, तो:\n• शून्यकों का योगफल: α + β = -b / a = -(x का गुणांक) / (x² का गुणांक)\n• शून्यकों का गुणनफल: α · β = c / a = (अचर पद) / (x² का गुणांक)',
    answer_en:
      'For quadratic polynomial ax² + bx + c (a ≠ 0) with zeroes α and β:\n• Sum of zeroes: α + β = -b / a\n• Product of zeroes: α · β = c / a',
    is_premium: 0,
  },
  {
    subject_id: 'maths',
    chapter_number: 8,
    category: 'short_answer',
    content_label: 'practice',
    title_hi: 'यदि sin A = 3/4 हो, तो cos A और tan A का मान ज्ञात कीजिए।',
    title_en: 'If sin A = 3/4, calculate cos A and tan A.',
    content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (अध्याय 8: त्रिकोणमिति का परिचय)',
    content_en: 'Short Answer Practice Question (Chapter 8: Introduction to Trigonometry)',
    answer_hi:
      'दिया है: sin A = लम्ब / कर्ण = 3 / 4।\nपाइथागोरस प्रमेय से: आधार = √(4² - 3²) = √(16 - 9) = √7।\nअतः:\n• cos A = आधार / कर्ण = √7 / 4\n• tan A = लम्ब / आधार = 3 / √7',
    answer_en:
      'Given sin A = Perpendicular / Hypotenuse = 3 / 4.\nBy Pythagoras theorem, Base = √(4² - 3²) = √7.\nTherefore: cos A = √7 / 4 and tan A = 3 / √7.',
    is_premium: 0,
  },

  // ===================== 4. SCIENCE =====================
  {
    subject_id: 'science',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: 'श्वसन को ऊष्माक्षेपी अभिक्रिया क्यों कहते हैं?',
    title_en: 'Why is respiration considered an exothermic reaction?',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: रासायनिक अभिक्रियाएँ एवं समीकरण)',
    content_en: 'Very Short Answer Practice Question (Chapter 1: Chemical Reactions)',
    answer_hi:
      'श्वसन प्रक्रिया में कोशिकाओं के भीतर ग्लूकोज़ ऑक्सीजन से अभिक्रिया करके कार्बन डाइऑक्साइड, जल तथा ऊर्जा (ऊष्मा) मुक्त करता है, इसलिए इसे ऊष्माक्षेपी अभिक्रिया कहते हैं।',
    answer_en:
      'During respiration, glucose combines with oxygen inside cells to release energy (heat) along with CO₂ and water, making it an exothermic reaction.',
    is_premium: 0,
  },
  {
    subject_id: 'science',
    chapter_number: 2,
    category: 'important_qa',
    content_label: 'practice',
    title_hi: 'बेकिंग सोडा (NaHCO₃) तथा धोने का सोडा (Na₂CO₃·10H₂O) के दो-दो प्रमुख उपयोग लिखिए।',
    title_en: 'Write two important uses each of Baking Soda and Washing Soda.',
    content_hi: 'महत्वपूर्ण अभ्यास प्रश्न (अध्याय 2: अम्ल, क्षारक एवं लवण)',
    content_en: 'Important Practice Question (Chapter 2: Acids, Bases and Salts)',
    answer_hi:
      'बेकिंग सोडा (सोडियम हाइड्रोजनकार्बोनेट, NaHCO₃):\n1. बेकिंग पाउडर बनाने व रसोई में भोजन को मुलायम/स्पंजी बनाने में।\n2. पेट की अम्लता दूर करने (एंटासिड) तथा सोडा-अम्ल अग्निशामक में।\n\nधोने का सोडा (Na₂CO₃·10H₂O):\n1. काँच, साबुन एवं कागज उद्योग में।\n2. जल की स्थायी कठोरता हटाने में।',
    answer_en:
      'Baking Soda (NaHCO₃): Used in baking powder, antacids, and soda-acid fire extinguishers.\nWashing Soda (Na₂CO₃·10H₂O): Used in glass/soap/paper industries and for removing permanent hardness of water.',
    is_premium: 0,
  },
  {
    subject_id: 'science',
    chapter_number: 11,
    category: 'long_answer',
    content_label: 'practice',
    title_hi: 'ओम का नियम (Ohm’s Law) लिखिए तथा श्रेणीक्रम व पार्श्वक्रम प्रतिरोध संयोजन के सूत्र व्युत्पन्न कीजिए।',
    title_en: 'State Ohm’s Law and derive equivalent resistance formulas for series and parallel combinations.',
    content_hi: 'दीर्घ उत्तरीय अभ्यास प्रश्न (अध्याय 11: विद्युत)',
    content_en: 'Long Answer Practice Question (Chapter 11: Electricity)',
    answer_hi:
      'ओम का नियम: स्थिर ताप पर किसी चालक के सिरों के बीच विभवांतर (V) उसमें प्रवाहित विद्युत धारा (I) के समानुपाती होता है: V = I · R।\n\n1. श्रेणीक्रम (Series): धारा समान रहती है, V = V₁ + V₂ + V₃ ⇒ R_s = R₁ + R₂ + R₃।\n2. पार्श्वक्रम (Parallel): विभवांतर समान रहता है, I = I₁ + I₂ + I₃ ⇒ 1/R_p = 1/R₁ + 1/R₂ + 1/R₃।',
    answer_en:
      'Ohm’s Law: At constant temperature, V ∝ I ⇒ V = IR.\nSeries: R_s = R₁ + R₂ + R₃.\nParallel: 1/R_p = 1/R₁ + 1/R₂ + 1/R₃.',
    is_premium: 1,
  },

  // ===================== 5. SOCIAL SCIENCE =====================
  {
    subject_id: 'social_science',
    chapter_number: 1,
    category: 'note',
    content_label: 'practice',
    title_hi: 'अध्याय नोट्स (सरल हिन्दी): यूरोप में राष्ट्रवाद का उदय',
    title_en: 'Chapter Notes: The Rise of Nationalism in Europe',
    content_hi:
      'मुख्य ऐतिहासिक बिंदु:\n1. 1789 की फ्रांसीसी क्रांति: पितृभूमि (La Patrie) और नागरिक (Le Citoyen) की भावना तथा तिरंगे झंडे का उदय।\n2. 1804 की नेपोलियन संहिता: जन्म आधारित विशेषाधिकार समाप्त किए गए और कानून के समक्ष समानता स्थापित हुई।\n3. 1815 की वियना संधि: मेटरनिख की अध्यक्षता में रूढ़िवादी व्यवस्था की वापसी।\n4. जर्मनी का एकीकरण (1871): ऑटो वॉन बिस्मार्क की "रक्त और लौह" नीति द्वारा प्रशा के नेतृत्व में पूर्ण हुआ।\n5. इटली का एकीकरण (1861): मेत्सिनी, काउंट कावूर और गैरीबॉल्डी के प्रयासों से।',
    content_en:
      'Key Historical Milestones:\n1. French Revolution (1789)\n2. Napoleonic Code (1804)\n3. Treaty of Vienna (1815)\n4. Unification of Italy (1861) & Germany (1871).',
    answer_hi: '',
    answer_en: '',
    is_premium: 0,
  },
  {
    subject_id: 'social_science',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: 'जर्मनी के एकीकरण का मुख्य श्रेय किसे दिया जाता है?',
    title_en: 'Who is primarily credited with the unification of Germany?',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (इतिहास — अध्याय 1)',
    content_en: 'Very Short Answer Practice Question (History — Chapter 1)',
    answer_hi: 'जर्मनी के एकीकरण का मुख्य श्रेय प्रशा के मुख्यमंत्री ऑटो वॉन बिस्मार्क (Otto von Bismarck) को दिया जाता है।',
    answer_en: 'Prussian Chief Minister Otto von Bismarck is credited as the chief architect of German unification.',
    is_premium: 0,
  },
  {
    subject_id: 'social_science',
    chapter_number: 2,
    category: 'important_qa',
    content_label: 'practice',
    title_hi: 'असहयोग आंदोलन (1920-22) के मुख्य कारण एवं कार्यक्रम क्या थे?',
    title_en: 'What were the main causes and programmes of the Non-Cooperation Movement (1920-22)?',
    content_hi: 'महत्वपूर्ण अभ्यास प्रश्न (इतिहास — अध्याय 2: भारत में राष्ट्रवाद)',
    content_en: 'Important Practice Question (History — Chapter 2: Nationalism in India)',
    answer_hi:
      'मुख्य कारण: रौलेट एक्ट (1919), जलियाँवाला बाग हत्याकांड (13 अप्रैल 1919) तथा खिलाफत मुद्दा।\nकार्यक्रम: ब्रिटिश उपाधियों का त्याग, सरकारी विद्यालयों, न्यायालयों और विदेशी वस्त्रों का बहिष्कार तथा स्वदेशी व खादी को बढ़ावा देना। फरवरी 1922 की चौरी-चौरा घटना के बाद गांधीजी ने आंदोलन स्थगित कर दिया।',
    answer_en:
      'Causes: Rowlatt Act (1919), Jallianwala Bagh massacre, and Khilafat issue.\nProgrammes: Surrender of titles, boycott of British courts, schools, and foreign cloth, and promotion of Swadeshi.',
    is_premium: 0,
  },
  {
    subject_id: 'social_science',
    chapter_number: 6,
    category: 'short_answer',
    content_label: 'practice',
    title_hi: 'जलोढ़ मृदा (Alluvial Soil) की तीन प्रमुख विशेषताएँ लिखिए।',
    title_en: 'Write three main characteristics of Alluvial Soil.',
    content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (भूगोल: संसाधन एवं विकास)',
    content_en: 'Short Answer Practice Question (Geography: Resources and Development)',
    answer_hi:
      '1. यह भारत के उत्तरी विशाल मैदानों (सिंधु, गंगा, ब्रह्मपुत्र तंत्र) में सर्वाधिक विस्तृत एवं उपजाऊ मृदा है।\n2. इसमें पोटाश, फास्फोरस और चूना पर्याप्त मात्रा में पाया जाता है।\n3. आयु के आधार पर इसे बांगर (पुरानी जलोढ़) और खादर (नई जलोढ़) में बाँटा जाता है।',
    answer_en:
      '1. Most widespread and fertile soil across the Northern Plains.\n2. Rich in potash, phosphoric acid, and lime.\n3. Classified by age into Bangar (old) and Khadar (new).',
    is_premium: 0,
  },
  {
    subject_id: 'social_science',
    chapter_number: 13,
    category: 'long_answer',
    content_label: 'practice',
    title_hi: 'सत्ता की साझेदारी (Power Sharing) लोकतंत्र के लिए क्यों आवश्यक है? युक्तिपरक और नैतिक तर्क दीजिए।',
    title_en: 'Why is Power Sharing desirable in a democracy? Give prudential and moral reasons.',
    content_hi: 'दीर्घ उत्तरीय अभ्यास प्रश्न (नागरिक शास्त्र: सत्ता की साझेदारी)',
    content_en: 'Long Answer Practice Question (Civics: Power Sharing)',
    answer_hi:
      '1. युक्तिपरक तर्क (Prudential Reason): सत्ता की साझेदारी विभिन्न सामाजिक समूहों के बीच टकराव की संभावना कम करती है तथा राजनीतिक व्यवस्था को स्थिरता प्रदान करती है।\n2. नैतिक तर्क (Moral Reason): सत्ता की साझेदारी लोकतंत्र की आत्मा है; वैध सरकार वही है जिसमें सभी नागरिक अपनी भागीदारी के माध्यम से शासन से जुड़ते हैं।',
    answer_en:
      '1. Prudential reason: Reduces the possibility of conflict between social groups and ensures political stability.\n2. Moral reason: Power sharing is the very spirit of democracy where citizens have a right to be consulted.',
    is_premium: 1,
  },

  // ===================== 6. DRAWING =====================
  {
    subject_id: 'drawing',
    chapter_number: 1,
    category: 'very_short_answer',
    content_label: 'practice',
    title_hi: 'तटस्थ (Neutral) रंग कौन-कौन से होते हैं?',
    title_en: 'Which colours are called Neutral colours?',
    content_hi: 'अति लघु उत्तरीय अभ्यास प्रश्न (अध्याय 1: आलेखन कला)',
    content_en: 'Very Short Answer Practice Question (Chapter 1: Design Art)',
    answer_hi: 'काला (Black) और सफेद (White) तटस्थ रंग (Neutral Colours) कहलाते हैं; इनका उपयोग अन्य रंगों की तान (हल्का या गहरा) बनाने में होता है।',
    answer_en: 'Black and White are Neutral colours, used to create tints and shades of other hues.',
    is_premium: 0,
  },
  {
    subject_id: 'drawing',
    chapter_number: 1,
    category: 'important_qa',
    content_label: 'practice',
    title_hi: 'आलेखन के कितने प्रकार होते हैं? बोर्ड परीक्षा में उत्तम आलेखन की शर्तें लिखिए।',
    title_en: 'What are the types of Alekhan (Design)? Write the rules for a high-scoring board drawing.',
    content_hi: 'महत्वपूर्ण अभ्यास प्रश्न (अध्याय 1: आलेखन कला)',
    content_en: 'Important Practice Question (Chapter 1: Design Art)',
    answer_hi:
      'आलेखन चार प्रकार के होते हैं: प्राकृतिक आलेखन, अलंकारिक आलेखन, ज्यामितीय आलेखन तथा सूक्ष्म आलेखन।\nउत्तम आलेखन के नियम: इकाई की पुनरावृत्ति लयबद्ध हो, रेखाएँ स्पष्ट व कोमल हों, तथा कम से कम तीन आकर्षक जल रंगों का स्वच्छ प्रयोग हो।',
    answer_en:
      'Four types: Natural, Decorative, Geometric, and Abstract designs. Ensure rhythmic balance, crisp lines, and clean layering of at least three harmonious watercolours.',
    is_premium: 0,
  },
  {
    subject_id: 'drawing',
    chapter_number: 3,
    category: 'short_answer',
    content_label: 'practice',
    title_hi: 'स्मृति चित्रण (Memory Drawing) में छाया-प्रकाश दर्शाने के लिए किन पेंसिलों का प्रयोग किया जाता है?',
    title_en: 'Which drawing pencils are best suited for shading in Memory Drawing?',
    content_hi: 'लघु उत्तरीय अभ्यास प्रश्न (अध्याय 3: स्मृति चित्रण)',
    content_en: 'Short Answer Practice Question (Chapter 3: Memory Drawing)',
    answer_hi:
      'स्मृति चित्रण में हल्की रूपरेखा के लिए HB या 2B पेंसिल तथा गहरे छाया-प्रकाश (Shading) के लिए 4B व 6B नरम ग्रेफाइट पेंसिलों का प्रयोग किया जाता है। चित्र का आकार कम से कम 15 सेमी होना चाहिए।',
    answer_en:
      'Use HB or 2B for initial outlines and 4B/6B soft graphite pencils for smooth shading and shadows. Keep the drawing at least 15 cm in size as instructed in UP Board exams.',
    is_premium: 0,
  },
  {
    subject_id: 'drawing',
    chapter_number: 2,
    category: 'long_answer',
    content_label: 'practice',
    title_hi: 'प्राविधिक कला में रचना के चरणों और ज्यामितीय शुद्धता के प्रमुख नियम समझाइए।',
    title_en: 'Explain the steps of construction and geometric precision rules in Technical Art.',
    content_hi: 'दीर्घ उत्तरीय अभ्यास प्रश्न (अध्याय 2: प्राविधिक कला)',
    content_en: 'Long Answer Practice Question (Chapter 2: Technical Art)',
    answer_hi:
      '1. रचना रेखाएँ (Construction lines) हल्की तथा बिंदुदार (Dotted) रखें, जबकि अभीष्ट उत्तर रेखाएँ (Required lines) स्पष्ट व गहरी हों।\n2. परकार की नोक व पेंसिल तीक्ष्ण रखें और प्रत्येक कोण व त्रिज्या की शुद्ध माप लिखें।\n3. रचना के अंत में 4–5 पंक्तियों में संक्षिप्त रचना-विधि अवश्य लिखें।',
    answer_en:
      '1. Keep construction lines light/dotted and final required lines bold.\n2. Maintain sharp compass pencils and label all arcs and angles accurately.\n3. Always include concise written construction steps.',
    is_premium: 1,
  },
];

export const SEED_PRACTICE_MCQS: SeedMcqItem[] = [
  {
    subject_id: 'hindi',
    chapter_number: 2,
    content_label: 'practice',
    question_hi: '"ममता" कहानी के रचनाकार कौन हैं?',
    question_en: 'Who is the author of the story "Mamta"?',
    option_a_hi: 'प्रेमचंद',
    option_b_hi: 'जयशंकर प्रसाद',
    option_c_hi: 'आचार्य रामचन्द्र शुक्ल',
    option_d_hi: 'रामधारी सिंह दिनकर',
    option_a_en: 'Premchand',
    option_b_en: 'Jaishankar Prasad',
    option_c_en: 'Acharya Ramchandra Shukla',
    option_d_en: 'Ramdhari Singh Dinkar',
    correct_option: 'B',
    explanation_hi: 'ममता कहानी के लेखक छायावाद के प्रमुख स्तंभ जयशंकर प्रसाद हैं।',
    explanation_en: 'Mamta is written by eminent Hindi author Jaishankar Prasad.',
    is_premium: 0,
  },
  {
    subject_id: 'english',
    chapter_number: 2,
    content_label: 'practice',
    question_hi: 'नेल्सन मंडेला दक्षिण अफ्रीका के प्रथम अश्वेत राष्ट्रपति किस वर्ष बने?',
    question_en: 'In which year did Nelson Mandela become South Africa’s first Black President?',
    option_a_hi: '1990',
    option_b_hi: '1992',
    option_c_hi: '1994',
    option_d_hi: '1996',
    option_a_en: '1990',
    option_b_en: '1992',
    option_c_en: '1994',
    option_d_en: '1996',
    correct_option: 'C',
    explanation_hi: '10 मई 1994 को प्रिटोरिया में नेल्सन मंडेला ने राष्ट्रपति पद की शपथ ली थी।',
    explanation_en: 'Nelson Mandela took oath as President on 10 May 1994 in Pretoria.',
    is_premium: 0,
  },
  {
    subject_id: 'maths',
    chapter_number: 4,
    content_label: 'practice',
    question_hi: 'द्विघात समीकरण ax² + bx + c = 0 के मूल बराबर होते हैं यदि विविक्तकर (b² - 4ac) का मान हो:',
    question_en: 'The roots of quadratic equation ax² + bx + c = 0 are equal when the discriminant (b² - 4ac) is:',
    option_a_hi: 'शून्य से अधिक (> 0)',
    option_b_hi: 'शून्य के बराबर (= 0)',
    option_c_hi: 'शून्य से कम (< 0)',
    option_d_hi: '1 के बराबर',
    option_a_en: 'Greater than 0',
    option_b_en: 'Equal to 0',
    option_c_en: 'Less than 0',
    option_d_en: 'Equal to 1',
    correct_option: 'B',
    explanation_hi: 'जब D = b² - 4ac = 0 होता है, तब द्विघात समीकरण के दो समान वास्तविक मूल होते हैं।',
    explanation_en: 'When D = b² - 4ac = 0, the quadratic equation has two equal real roots.',
    is_premium: 0,
  },
  {
    subject_id: 'science',
    chapter_number: 9,
    content_label: 'practice',
    question_hi: 'समतल दर्पण की फोकस दूरी कितनी होती है?',
    question_en: 'What is the focal length of a plane mirror?',
    option_a_hi: 'शून्य (0)',
    option_b_hi: 'अनंत (∞)',
    option_c_hi: '25 सेमी',
    option_d_hi: '-25 सेमी',
    option_a_en: 'Zero (0)',
    option_b_en: 'Infinity (∞)',
    option_c_en: '25 cm',
    option_d_en: '-25 cm',
    correct_option: 'B',
    explanation_hi: 'समतल दर्पण की वक्रता त्रिज्या अनंत होती है, इसलिए इसकी फोकस दूरी भी अनंत (∞) होती है।',
    explanation_en: 'A plane mirror has an infinite radius of curvature, so its focal length is infinity (∞).',
    is_premium: 0,
  },
  {
    subject_id: 'social_science',
    chapter_number: 2,
    content_label: 'practice',
    question_hi: 'महात्मा गांधी ने दांडी यात्रा (नमक सत्याग्रह) किस वर्ष प्रारंभ की थी?',
    question_en: 'In which year did Mahatma Gandhi begin the Dandi March (Salt Satyagraha)?',
    option_a_hi: '1920',
    option_b_hi: '1928',
    option_c_hi: '1930',
    option_d_hi: '1942',
    option_a_en: '1920',
    option_b_en: '1928',
    option_c_en: '1930',
    option_d_en: '1942',
    correct_option: 'C',
    explanation_hi: '12 मार्च 1930 को साबरमती आश्रम से दांडी यात्रा प्रारंभ हुई और 6 अप्रैल 1930 को नमक कानून तोड़ा गया।',
    explanation_en: 'Mahatma Gandhi launched the Dandi March on 12 March 1930.',
    is_premium: 0,
  },
  {
    subject_id: 'drawing',
    chapter_number: 3,
    content_label: 'practice',
    question_hi: 'इनमें से कौन-सी पेंसिल सबसे अधिक गहरी (Dark) रेखा खींचती है?',
    question_en: 'Which of the following pencils draws the darkest line?',
    option_a_hi: '2H',
    option_b_hi: 'HB',
    option_c_hi: '2B',
    option_d_hi: '6B',
    option_a_en: '2H',
    option_b_en: 'HB',
    option_c_en: '2B',
    option_d_en: '6B',
    correct_option: 'D',
    explanation_hi: 'B (Blackness) श्रेणी की संख्या बढ़ने के साथ पेंसिल अधिक नरम और गहरी होती जाती है; अतः 6B सबसे गहरी है।',
    explanation_en: 'Higher B grades contain softer graphite and produce darker tones; 6B is the darkest among these.',
    is_premium: 0,
  },
];

export const ALL_STUDY_SYSTEM_MATERIALS: SeedMaterialItem[] = buildStudySystemMaterials();

export const ALL_STUDY_SYSTEM_MCQS: SeedMcqItem[] = buildStudySystemMcqs();

export const ALL_STUDY_SYSTEM_NOTES: SeedStudyNoteItem[] = buildStudySystemNotes();

const REMAPPED_LEGACY_MATERIALS: SeedMaterialItem[] = [
  ...SEED_PRACTICE_MATERIALS,
  ...HINDI_MATERIALS,
  ...ENGLISH_MATERIALS,
  ...MATHS_MATERIALS,
  ...SCIENCE_MATERIALS,
  ...SOCIAL_SCIENCE_MATERIALS,
  ...DRAWING_MATERIALS,
].map((m) => ({
  ...m,
  chapter_number: remapLegacyChapterNumber(m.subject_id, m.chapter_number),
}));

export const ALL_CMS_PRACTICE_MATERIALS: SeedMaterialItem[] = [
  ...ALL_STUDY_SYSTEM_MATERIALS,
  ...REMAPPED_LEGACY_MATERIALS,
];

const REMAPPED_LEGACY_MCQS: SeedMcqItem[] = [
  ...SEED_PRACTICE_MCQS,
  ...HINDI_MCQS,
  ...ENGLISH_MCQS,
  ...MATHS_MCQS,
  ...SCIENCE_MCQS,
  ...SOCIAL_SCIENCE_MCQS,
  ...DRAWING_MCQS,
].map((q) => ({
  ...q,
  chapter_number: remapLegacyChapterNumber(q.subject_id, q.chapter_number),
}));

function dedupeMcqs(list: SeedMcqItem[]): SeedMcqItem[] {
  const seen = new Set<string>();
  const out: SeedMcqItem[] = [];
  for (const q of list) {
    const key = `${q.subject_id}:${q.question_hi.trim()}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(q);
    }
  }
  return out;
}

export const ALL_CMS_PRACTICE_MCQS: SeedMcqItem[] = dedupeMcqs([
  ...ALL_STUDY_SYSTEM_MCQS,
  ...REMAPPED_LEGACY_MCQS,
]);
