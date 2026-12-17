import type { SubjectId } from '../types.ts';

export interface OfficialChapterPdfRef {
  chapterNumber: number;
  titleHi: string;
  titleEn: string;
  ncertCode?: string;
  pdfUrl?: string;
  /** For First Flight poems printed inside the corresponding Prose unit PDF */
  sharedWithUnitChapterNumber?: number;
}

export interface OfficialTextbookCatalogEntry {
  id: string;
  subject: SubjectId;
  subjectCode: string;
  titleHi: string;
  titleEn: string;
  publisherHi: string;
  publisherEn: string;
  medium: 'Hindi' | 'English' | 'Bilingual';
  roleHi: string;
  roleEn: string;
  officialPdfAvailable: boolean;
  availabilityNoteHi: string;
  availabilityNoteEn: string;
  officialPortalUrl: string;
  prelimsUrl?: string;
  chapters: OfficialChapterPdfRef[];
}

export const NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS: Record<number, number> = {
  10: 1, // Dust of Snow -> Unit 1 (jeff101)
  11: 1, // Fire and Ice -> Unit 1 (jeff101)
  12: 2, // A Tiger in the Zoo -> Unit 2 (jeff102)
  13: 3, // How to Tell Wild Animals -> Unit 3 (jeff103)
  14: 3, // The Ball Poem -> Unit 3 (jeff103)
  15: 4, // Amanda! -> Unit 4 (jeff104)
  16: 5, // The Trees -> Unit 5 (jeff105)
  17: 6, // Fog -> Unit 6 (jeff106)
  18: 7, // The Tale of Custard the Dragon -> Unit 7 (jeff107)
  19: 8, // For Anne Gregory -> Unit 8 (jeff108)
};

export const OFFICIAL_TEXTBOOK_CATALOG: OfficialTextbookCatalogEntry[] = [
  // 1. HINDI (UPMSP 901)
  {
    id: 'hindi_upmsp_901',
    subject: 'hindi',
    subjectCode: '901',
    titleHi: 'हिन्दी कक्षा 10 — गद्य, पद्य एवं संस्कृत परिचायिका (UPMSP)',
    titleEn: 'Hindi Class 10 — Gadya, Padya & Sanskrit Parichayika (UPMSP)',
    publisherHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP), प्रयागराज',
    publisherEn: 'Uttar Pradesh Madhyamik Shiksha Parishad (UPMSP), Prayagraj',
    medium: 'Hindi',
    roleHi: 'मुख्य निर्धारित पाठ्यपुस्तक (31 अध्याय)',
    roleEn: 'Prescribed Main Textbook (31 Chapters)',
    officialPdfAvailable: false,
    availabilityNoteHi:
      'UPMSP द्वारा हिन्दी (901) की निःशुल्क अध्यायवार टेक्स्टबुक PDF पोर्टल पर उपलब्ध नहीं कराई गई है (आधिकारिक पाठ्यक्रम व मॉडल पेपर PDF उपलब्ध हैं)।',
    availabilityNoteEn:
      'UPMSP does not host free chapter-wise textbook PDFs for Hindi (901). Official UPMSP Syllabus and Model Paper PDFs are available; textbook PDFs show PDF Not Available until uploaded by Admin.',
    officialPortalUrl: 'https://upmsp.edu.in/Syllabus.html',
    chapters: [],
  },

  // 2. ENGLISH (UPMSP 917 / NCERT First Flight + Footprints Without Feet)
  {
    id: 'english_first_flight',
    subject: 'english',
    subjectCode: '917',
    titleHi: 'First Flight — Text Book in English for Class X (NCERT / UPMSP)',
    titleEn: 'First Flight — Textbook in English for Class X (NCERT / UPMSP)',
    publisherHi: 'NCERT / UPMSP (आधिकारिक संस्करण)',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'English',
    roleHi: 'मुख्य पुस्तक (Prose Ch 1–9 + Poems Ch 10–19)',
    roleEn: 'Main Textbook (Prose Ch 1–9 + Poems Ch 10–19)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'NCERT पोर्टल से सभी 9 यूनिट (Prose + Paired Poems) PDF आधिकारिक रूप से उपलब्ध हैं।',
    availabilityNoteEn: 'All 9 First Flight unit PDFs (including paired poems) are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jeff1=0-9',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jeff1ps.pdf',
    chapters: [
      { chapterNumber: 1, titleHi: 'Unit 1: A Letter to God (+ Dust of Snow, Fire and Ice)', titleEn: 'Unit 1: A Letter to God (+ Poems)', ncertCode: 'jeff101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf' },
      { chapterNumber: 2, titleHi: 'Unit 2: Nelson Mandela (+ A Tiger in the Zoo)', titleEn: 'Unit 2: Nelson Mandela (+ Poem)', ncertCode: 'jeff102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff102.pdf' },
      { chapterNumber: 3, titleHi: 'Unit 3: Two Stories about Flying (+ Poems)', titleEn: 'Unit 3: Two Stories about Flying (+ Poems)', ncertCode: 'jeff103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf' },
      { chapterNumber: 4, titleHi: 'Unit 4: From the Diary of Anne Frank (+ Amanda!)', titleEn: 'Unit 4: From the Diary of Anne Frank (+ Poem)', ncertCode: 'jeff104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff104.pdf' },
      { chapterNumber: 5, titleHi: 'Unit 5: Glimpses of India (+ The Trees)', titleEn: 'Unit 5: Glimpses of India (+ Poem)', ncertCode: 'jeff105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff105.pdf' },
      { chapterNumber: 6, titleHi: 'Unit 6: Mijbil the Otter (+ Fog)', titleEn: 'Unit 6: Mijbil the Otter (+ Poem)', ncertCode: 'jeff106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff106.pdf' },
      { chapterNumber: 7, titleHi: 'Unit 7: Madam Rides the Bus (+ Custard the Dragon)', titleEn: 'Unit 7: Madam Rides the Bus (+ Poem)', ncertCode: 'jeff107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff107.pdf' },
      { chapterNumber: 8, titleHi: 'Unit 8: The Sermon at Benares (+ For Anne Gregory)', titleEn: 'Unit 8: The Sermon at Benares (+ Poem)', ncertCode: 'jeff108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff108.pdf' },
      { chapterNumber: 9, titleHi: 'Unit 9: The Proposal', titleEn: 'Unit 9: The Proposal', ncertCode: 'jeff109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff109.pdf' },
      ...Object.entries(NCERT_CHAPTER_UNIT_TITLES_FIRST_FLIGHT_POEMS).map(([poemCh, unitCh]) => ({
        chapterNumber: Number(poemCh),
        titleHi: `Poetry Ch ${poemCh} (First Flight Unit ${unitCh} में संकलित)`,
        titleEn: `Poetry Ch ${poemCh} (Included in First Flight Unit ${unitCh})`,
        sharedWithUnitChapterNumber: unitCh,
      })),
    ],
  },
  {
    id: 'english_footprints',
    subject: 'english',
    subjectCode: '917',
    titleHi: 'Footprints Without Feet — Supplementary Reader Class X (NCERT / UPMSP)',
    titleEn: 'Footprints Without Feet — Supplementary Reader Class X (NCERT / UPMSP)',
    publisherHi: 'NCERT / UPMSP (आधिकारिक संस्करण)',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'English',
    roleHi: 'पूरक पाठ्यपुस्तक (Ch 20–28)',
    roleEn: 'Supplementary Reader (Ch 20–28)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'NCERT पोर्टल से सभी 9 पूरक अध्याय आधिकारिक रूप से उपलब्ध हैं।',
    availabilityNoteEn: 'All 9 supplementary chapters are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jefp1=0-9',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jefp1ps.pdf',
    chapters: [
      { chapterNumber: 20, titleHi: 'A Triumph of Surgery', titleEn: 'A Triumph of Surgery', ncertCode: 'jefp101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp101.pdf' },
      { chapterNumber: 21, titleHi: "The Thief's Story", titleEn: "The Thief's Story", ncertCode: 'jefp102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp102.pdf' },
      { chapterNumber: 22, titleHi: 'The Midnight Visitor', titleEn: 'The Midnight Visitor', ncertCode: 'jefp103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp103.pdf' },
      { chapterNumber: 23, titleHi: 'A Question of Trust', titleEn: 'A Question of Trust', ncertCode: 'jefp104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp104.pdf' },
      { chapterNumber: 24, titleHi: 'Footprints Without Feet', titleEn: 'Footprints Without Feet', ncertCode: 'jefp105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp105.pdf' },
      { chapterNumber: 25, titleHi: 'The Making of a Scientist', titleEn: 'The Making of a Scientist', ncertCode: 'jefp106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp106.pdf' },
      { chapterNumber: 26, titleHi: 'The Necklace', titleEn: 'The Necklace', ncertCode: 'jefp107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp107.pdf' },
      { chapterNumber: 27, titleHi: 'Bholi', titleEn: 'Bholi', ncertCode: 'jefp108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp108.pdf' },
      { chapterNumber: 28, titleHi: 'The Book That Saved the Earth', titleEn: 'The Book That Saved the Earth', ncertCode: 'jefp109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp109.pdf' },
    ],
  },

  // 3. MATHEMATICS (UPMSP 928 / NCERT Class 10)
  {
    id: 'maths_ncert_hi',
    subject: 'maths',
    subjectCode: '928',
    titleHi: 'गणित — कक्षा 10 (NCERT / UPMSP हिन्दी माध्यम)',
    titleEn: 'Ganit (Mathematics) — Class 10 (NCERT Hindi Medium)',
    publisherHi: 'NCERT / उत्तर प्रदेश माध्यमिक शिक्षा परिषद',
    publisherEn: 'NCERT / UPMSP Official Rationalized Edition',
    medium: 'Hindi',
    roleHi: 'मुख्य पाठ्यपुस्तक (अध्याय 1–14)',
    roleEn: 'Main Textbook (Chapters 1–14)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'सभी 14 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 14 chapters are officially available as verified NCERT PDFs.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhmh1=0-14',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhmh1ps.pdf',
    chapters: [
      { chapterNumber: 1, titleHi: 'वास्तविक संख्याएँ', titleEn: 'Real Numbers', ncertCode: 'jhmh101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh101.pdf' },
      { chapterNumber: 2, titleHi: 'बहुपद', titleEn: 'Polynomials', ncertCode: 'jhmh102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh102.pdf' },
      { chapterNumber: 3, titleHi: 'दो चर वाले रैखिक समीकरण युग्म', titleEn: 'Pair of Linear Equations in Two Variables', ncertCode: 'jhmh103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh103.pdf' },
      { chapterNumber: 4, titleHi: 'द्विघात समीकरण', titleEn: 'Quadratic Equations', ncertCode: 'jhmh104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh104.pdf' },
      { chapterNumber: 5, titleHi: 'समांतर श्रेढ़ियाँ', titleEn: 'Arithmetic Progressions', ncertCode: 'jhmh105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh105.pdf' },
      { chapterNumber: 6, titleHi: 'त्रिभुज', titleEn: 'Triangles', ncertCode: 'jhmh106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh106.pdf' },
      { chapterNumber: 7, titleHi: 'निर्देशांक ज्यामिति', titleEn: 'Coordinate Geometry', ncertCode: 'jhmh107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh107.pdf' },
      { chapterNumber: 8, titleHi: 'त्रिकोणमिति का परिचय', titleEn: 'Introduction to Trigonometry', ncertCode: 'jhmh108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh108.pdf' },
      { chapterNumber: 9, titleHi: 'त्रिकोणमिति के कुछ अनुप्रयोग', titleEn: 'Some Applications of Trigonometry', ncertCode: 'jhmh109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh109.pdf' },
      { chapterNumber: 10, titleHi: 'वृत्त', titleEn: 'Circles', ncertCode: 'jhmh110', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh110.pdf' },
      { chapterNumber: 11, titleHi: 'वृत्तों से संबंधित क्षेत्रफल', titleEn: 'Areas Related to Circles', ncertCode: 'jhmh111', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh111.pdf' },
      { chapterNumber: 12, titleHi: 'पृष्ठीय क्षेत्रफल और आयतन', titleEn: 'Surface Areas and Volumes', ncertCode: 'jhmh112', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh112.pdf' },
      { chapterNumber: 13, titleHi: 'सांख्यिकी', titleEn: 'Statistics', ncertCode: 'jhmh113', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh113.pdf' },
      { chapterNumber: 14, titleHi: 'प्रायिकता', titleEn: 'Probability', ncertCode: 'jhmh114', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh114.pdf' },
    ],
  },

  // 4. SCIENCE (UPMSP 931 / NCERT Class 10)
  {
    id: 'science_ncert_hi',
    subject: 'science',
    subjectCode: '931',
    titleHi: 'विज्ञान — कक्षा 10 (NCERT / UPMSP हिन्दी माध्यम)',
    titleEn: 'Vigyan (Science) — Class 10 (NCERT Hindi Medium)',
    publisherHi: 'NCERT / उत्तर प्रदेश माध्यमिक शिक्षा परिषद',
    publisherEn: 'NCERT / UPMSP Official Rationalized Edition',
    medium: 'Hindi',
    roleHi: 'मुख्य पाठ्यपुस्तक (अध्याय 1–13)',
    roleEn: 'Main Textbook (Chapters 1–13)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'रसायन, जीव व भौतिक विज्ञान के सभी 13 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 13 Science chapters are officially available as verified NCERT PDFs.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhsc1=0-13',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhsc1ps.pdf',
    chapters: [
      { chapterNumber: 1, titleHi: 'रासायनिक अभिक्रियाएँ एवं समीकरण', titleEn: 'Chemical Reactions and Equations', ncertCode: 'jhsc101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc101.pdf' },
      { chapterNumber: 2, titleHi: 'अम्ल, क्षारक एवं लवण', titleEn: 'Acids, Bases and Salts', ncertCode: 'jhsc102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc102.pdf' },
      { chapterNumber: 3, titleHi: 'धातु एवं अधातु', titleEn: 'Metals and Non-metals', ncertCode: 'jhsc103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc103.pdf' },
      { chapterNumber: 4, titleHi: 'कार्बन एवं उसके यौगिक', titleEn: 'Carbon and its Compounds', ncertCode: 'jhsc104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc104.pdf' },
      { chapterNumber: 5, titleHi: 'जैव प्रक्रम', titleEn: 'Life Processes', ncertCode: 'jhsc105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc105.pdf' },
      { chapterNumber: 6, titleHi: 'नियंत्रण एवं समन्वय', titleEn: 'Control and Coordination', ncertCode: 'jhsc106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc106.pdf' },
      { chapterNumber: 7, titleHi: 'जीव जनन कैसे करते हैं?', titleEn: 'How do Organisms Reproduce?', ncertCode: 'jhsc107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc107.pdf' },
      { chapterNumber: 8, titleHi: 'आनुवंशिकता', titleEn: 'Heredity', ncertCode: 'jhsc108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc108.pdf' },
      { chapterNumber: 9, titleHi: 'प्रकाश — परावर्तन तथा अपवर्तन', titleEn: 'Light — Reflection and Refraction', ncertCode: 'jhsc109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc109.pdf' },
      { chapterNumber: 10, titleHi: 'मानव नेत्र तथा रंगबिरंगा संसार', titleEn: 'The Human Eye and the Colourful World', ncertCode: 'jhsc110', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc110.pdf' },
      { chapterNumber: 11, titleHi: 'विद्युत', titleEn: 'Electricity', ncertCode: 'jhsc111', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc111.pdf' },
      { chapterNumber: 12, titleHi: 'विद्युत धारा के चुंबकीय प्रभाव', titleEn: 'Magnetic Effects of Electric Current', ncertCode: 'jhsc112', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc112.pdf' },
      { chapterNumber: 13, titleHi: 'हमारा पर्यावरण', titleEn: 'Our Environment', ncertCode: 'jhsc113', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc113.pdf' },
    ],
  },

  // 5. SOCIAL SCIENCE (UPMSP 932 / NCERT 4-Book Suite)
  {
    id: 'sst_history_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'इतिहास: भारत और समकालीन विश्व - II (NCERT)',
    titleEn: 'History: India and the Contemporary World - II (NCERT)',
    publisherHi: 'NCERT / UPMSP',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'Hindi',
    roleHi: 'खंड 1: इतिहास (अध्याय 1–5)',
    roleEn: 'Book 1: History (Chapters 1–5)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'इतिहास के सभी 5 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 History chapters are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhss3=0-5',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss3ps.pdf',
    chapters: [
      { chapterNumber: 1, titleHi: 'यूरोप में राष्ट्रवाद का उदय', titleEn: 'The Rise of Nationalism in Europe', ncertCode: 'jhss301', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss301.pdf' },
      { chapterNumber: 2, titleHi: 'भारत में राष्ट्रवाद', titleEn: 'Nationalism in India', ncertCode: 'jhss302', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss302.pdf' },
      { chapterNumber: 3, titleHi: 'भूमंडलीकृत विश्व का बनना', titleEn: 'The Making of a Global World', ncertCode: 'jhss303', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss303.pdf' },
      { chapterNumber: 4, titleHi: 'औद्योगिकीकरण का युग', titleEn: 'The Age of Industrialisation', ncertCode: 'jhss304', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss304.pdf' },
      { chapterNumber: 5, titleHi: 'मुद्रण संस्कृति और आधुनिक दुनिया', titleEn: 'Print Culture and the Modern World', ncertCode: 'jhss305', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss305.pdf' },
    ],
  },
  {
    id: 'sst_geography_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'भूगोल: समकालीन भारत - II (NCERT)',
    titleEn: 'Geography: Contemporary India - II (NCERT)',
    publisherHi: 'NCERT / UPMSP',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'Hindi',
    roleHi: 'खंड 2: भूगोल (अध्याय 6–12)',
    roleEn: 'Book 2: Geography (Chapters 6–12)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'भूगोल के सभी 7 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 7 Geography chapters are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhss1=0-7',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss1ps.pdf',
    chapters: [
      { chapterNumber: 6, titleHi: 'संसाधन एवं विकास', titleEn: 'Resources and Development', ncertCode: 'jhss101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss101.pdf' },
      { chapterNumber: 7, titleHi: 'वन एवं वन्य जीव संसाधन', titleEn: 'Forest and Wildlife Resources', ncertCode: 'jhss102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss102.pdf' },
      { chapterNumber: 8, titleHi: 'जल संसाधन', titleEn: 'Water Resources', ncertCode: 'jhss103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss103.pdf' },
      { chapterNumber: 9, titleHi: 'कृषि', titleEn: 'Agriculture', ncertCode: 'jhss104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss104.pdf' },
      { chapterNumber: 10, titleHi: 'खनिज तथा ऊर्जा संसाधन', titleEn: 'Minerals and Energy Resources', ncertCode: 'jhss105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss105.pdf' },
      { chapterNumber: 11, titleHi: 'विनिर्माण उद्योग', titleEn: 'Manufacturing Industries', ncertCode: 'jhss106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss106.pdf' },
      { chapterNumber: 12, titleHi: 'राष्ट्रीय अर्थव्यवस्था की जीवन रेखाएँ', titleEn: 'Lifelines of National Economy', ncertCode: 'jhss107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss107.pdf' },
    ],
  },
  {
    id: 'sst_civics_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'नागरिक शास्त्र: लोकतांत्रिक राजनीति - II (NCERT)',
    titleEn: 'Civics: Democratic Politics - II (NCERT)',
    publisherHi: 'NCERT / UPMSP',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'Hindi',
    roleHi: 'खंड 3: नागरिक शास्त्र (अध्याय 13–17)',
    roleEn: 'Book 3: Civics (Chapters 13–17)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'नागरिक शास्त्र के सभी 5 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 Civics chapters are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhss4=0-5',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss4ps.pdf',
    chapters: [
      { chapterNumber: 13, titleHi: 'सत्ता की साझेदारी', titleEn: 'Power Sharing', ncertCode: 'jhss401', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss401.pdf' },
      { chapterNumber: 14, titleHi: 'संघवाद', titleEn: 'Federalism', ncertCode: 'jhss402', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss402.pdf' },
      { chapterNumber: 15, titleHi: 'जाति, धर्म और लैंगिक मसले', titleEn: 'Gender, Religion and Caste', ncertCode: 'jhss403', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss403.pdf' },
      { chapterNumber: 16, titleHi: 'राजनीतिक दल', titleEn: 'Political Parties', ncertCode: 'jhss404', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss404.pdf' },
      { chapterNumber: 17, titleHi: 'लोकतंत्र के परिणाम', titleEn: 'Outcomes of Democracy', ncertCode: 'jhss405', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss405.pdf' },
    ],
  },
  {
    id: 'sst_economics_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'अर्थशास्त्र: आर्थिक विकास की समझ (NCERT)',
    titleEn: 'Economics: Understanding Economic Development (NCERT)',
    publisherHi: 'NCERT / UPMSP',
    publisherEn: 'NCERT / UPMSP Official Edition',
    medium: 'Hindi',
    roleHi: 'खंड 4: अर्थशास्त्र (अध्याय 18–22)',
    roleEn: 'Book 4: Economics (Chapters 18–22)',
    officialPdfAvailable: true,
    availabilityNoteHi: 'अर्थशास्त्र के सभी 5 अध्याय आधिकारिक NCERT PDF में उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 Economics chapters are officially available from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook.php?jhss2=0-5',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss2ps.pdf',
    chapters: [
      { chapterNumber: 18, titleHi: 'विकास', titleEn: 'Development', ncertCode: 'jhss201', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss201.pdf' },
      { chapterNumber: 19, titleHi: 'भारतीय अर्थव्यवस्था के क्षेत्रक', titleEn: 'Sectors of the Indian Economy', ncertCode: 'jhss202', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss202.pdf' },
      { chapterNumber: 20, titleHi: 'मुद्रा और साख', titleEn: 'Money and Credit', ncertCode: 'jhss203', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss203.pdf' },
      { chapterNumber: 21, titleHi: 'वैश्वीकरण और भारतीय अर्थव्यवस्था', titleEn: 'Globalisation and the Indian Economy', ncertCode: 'jhss204', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss204.pdf' },
      { chapterNumber: 22, titleHi: 'उपभोक्ता अधिकार', titleEn: 'Consumer Rights', ncertCode: 'jhss205', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss205.pdf' },
    ],
  },

  // 6. ART & DRAWING (UPMSP 936)
  {
    id: 'drawing_upmsp_936',
    subject: 'drawing',
    subjectCode: '936',
    titleHi: 'चित्रकला — आलेखन, प्राविधिक कला एवं स्मृति चित्रण (UPMSP)',
    titleEn: 'Art & Drawing — Aalekhan, Geometrical & Memory Drawing (UPMSP)',
    publisherHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP), प्रयागराज',
    publisherEn: 'Uttar Pradesh Madhyamik Shiksha Parishad (UPMSP), Prayagraj',
    medium: 'Bilingual',
    roleHi: 'मुख्य निर्धारित पाठ्यक्रम एवं कला पुस्तक (10 अध्याय)',
    roleEn: 'Prescribed Syllabus & Art Manual (10 Chapters)',
    officialPdfAvailable: false,
    availabilityNoteHi:
      'UPMSP द्वारा चित्रकला (936) की आधिकारिक टेक्स्टबुक PDF पोर्टल पर निःशुल्क प्रकाशित नहीं की गई है (पाठ्यक्रम व मॉडल पेपर PDF उपलब्ध हैं)।',
    availabilityNoteEn:
      'No official textbook PDF is published by UPMSP/NCERT for Art & Drawing (936). Syllabus & Model Paper PDFs are available; textbook PDFs show PDF Not Available until uploaded by Admin.',
    officialPortalUrl: 'https://upmsp.edu.in/Syllabus.html',
    chapters: [],
  },
];

export function getOfficialBooksForSubject(subjectId: SubjectId): OfficialTextbookCatalogEntry[] {
  return OFFICIAL_TEXTBOOK_CATALOG.filter((b) => b.subject === subjectId);
}

export function getOfficialChapterPdfSpec(
  subjectId: SubjectId,
  chapterNumber: number
): { book: OfficialTextbookCatalogEntry; chapter: OfficialChapterPdfRef } | null {
  for (const book of OFFICIAL_TEXTBOOK_CATALOG) {
    if (book.subject !== subjectId) continue;
    const found = book.chapters.find((c) => c.chapterNumber === chapterNumber);
    if (found) return { book, chapter: found };
  }
  return null;
}

export function getAllImportableOfficialChapterSpecs(subjectFilter?: SubjectId | 'all') {
  const list: {
    subject: SubjectId;
    bookId: string;
    bookTitleEn: string;
    bookTitleHi: string;
    chapterNumber: number;
    titleHi: string;
    titleEn: string;
    ncertCode: string;
    pdfUrl: string;
  }[] = [];

  for (const book of OFFICIAL_TEXTBOOK_CATALOG) {
    if (!book.officialPdfAvailable) continue;
    if (subjectFilter && subjectFilter !== 'all' && book.subject !== subjectFilter) continue;
    for (const ch of book.chapters) {
      if (!ch.pdfUrl || !ch.ncertCode || ch.sharedWithUnitChapterNumber) continue;
      list.push({
        subject: book.subject,
        bookId: book.id,
        bookTitleEn: book.titleEn,
        bookTitleHi: book.titleHi,
        chapterNumber: ch.chapterNumber,
        titleHi: ch.titleHi,
        titleEn: ch.titleEn,
        ncertCode: ch.ncertCode,
        pdfUrl: ch.pdfUrl,
      });
    }
  }
  return list;
}
