import type { SubjectId } from '../types.ts';

export interface OfficialChapterPdfRef {
  chapterNumber: number;
  titleHi: string;
  titleEn: string;
  ncertCode?: string;
  pdfUrl?: string;
  /** True when an authorized direct PDF exists at an official source */
  available: boolean;
  /** For First Flight poems printed inside the corresponding Prose unit PDF */
  sharedWithUnitChapterNumber?: number;
  availabilityNoteHi?: string;
  availabilityNoteEn?: string;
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
  sourceLabel: 'NCERT Official' | 'UPMSP Official';
  /** True only when the authorized textbook itself is officially published online for free */
  officialPdfAvailable: boolean;
  availabilityStatus: 'available' | 'unavailable';
  availabilityNoteHi: string;
  availabilityNoteEn: string;
  /** Authorized portal link to open the official book or UPMSP official website */
  officialPortalUrl: string;
  /** Official NCERT prelims/index PDF if available */
  prelimsUrl?: string;
  /** Official UPMSP Class 10 syllabus PDF (live-verified on www.upmsp.edu.in) */
  officialSyllabusPdfUrl?: string;
  /** Official UPMSP Class 10 model paper PDF (live-verified on www.upmsp.edu.in) */
  officialModelPaperPdfUrl?: string;
  /** Total chapters in this book / syllabus section */
  totalChaptersInBook: number;
  chapters: OfficialChapterPdfRef[];
}

export const UPMSP_OFFICIAL_HOME_URL = 'https://www.upmsp.edu.in/';
export const UPMSP_OFFICIAL_SYLLABUS_PAGE_URL = 'https://www.upmsp.edu.in/Board_Syllabus.aspx';
export const UPMSP_OFFICIAL_MODEL_PAPER_PAGE_URL = 'https://www.upmsp.edu.in/Board_ModelPaper.aspx';
export const NCERT_OFFICIAL_TEXTBOOK_PORTAL_URL = 'https://ncert.nic.in/textbook.php';

export const UPMSP_OFFICIAL_SUBJECT_RESOURCES: Record<
  SubjectId,
  {
    subjectCode: string;
    syllabusPdfUrl: string;
    modelPaperPdfUrl: string;
  }
> = {
  hindi: {
    subjectCode: '901',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/901-Hindi-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/901-Hindi.pdf',
  },
  english: {
    subjectCode: '917',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/917-English-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/917-English.pdf',
  },
  maths: {
    subjectCode: '928',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/928-Maths-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/928-Math.pdf',
  },
  science: {
    subjectCode: '931',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/931-Science-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/931-Science.pdf',
  },
  social_science: {
    subjectCode: '932',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/932-Social-Science-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/932-Social-Science.pdf',
  },
  drawing: {
    subjectCode: '936',
    syllabusPdfUrl: 'https://www.upmsp.edu.in/Downloads/Syllabus/Class10/936-Art(drawing)-Class-10.pdf',
    modelPaperPdfUrl: 'https://www.upmsp.edu.in/Downloads/ModelPaper/class10/936-Drawing.pdf',
  },
};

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
  // =========================================================================
  // 1. HINDI (UPMSP 901) — State-prescribed textbook (NOT NCERT Kshitij)
  // =========================================================================
  {
    id: 'hindi_upmsp_901',
    subject: 'hindi',
    subjectCode: '901',
    titleHi: 'हिन्दी कक्षा 10 — गद्य खण्ड, पद्य खण्ड एवं संस्कृत परिचायिका (UPMSP)',
    titleEn: 'Hindi Class 10 — Gadya, Padya & Sanskrit Parichayika (UPMSP)',
    publisherHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP), प्रयागराज — अधिकृत प्रकाशक',
    publisherEn: 'Uttar Pradesh Madhyamik Shiksha Parishad (UPMSP), Prayagraj — Authorized Publishers',
    medium: 'Hindi',
    roleHi: 'मुख्य निर्धारित पाठ्यपुस्तक (31 अध्याय एवं व्याकरण खंड)',
    roleEn: 'Prescribed Main Textbook (31 Chapters & Grammar Section)',
    sourceLabel: 'UPMSP Official',
    officialPdfAvailable: false,
    availabilityStatus: 'unavailable',
    availabilityNoteHi:
      'UPMSP या NCERT द्वारा हिन्दी (901) की निःशुल्क आधिकारिक पाठ्यपुस्तक PDF ऑनलाइन उपलब्ध नहीं है (कॉपीराइट सुरक्षित अधिकृत मुद्रित पुस्तक)। नीचे UPMSP की आधिकारिक वेबसाइट, पाठ्यक्रम PDF एवं मॉडल पेपर PDF के सत्यापित लिंक दिए गए हैं।',
    availabilityNoteEn:
      'No free official textbook PDF is published by UPMSP or NCERT for Hindi (901) — authorized print textbook only. Verified links to the official UPMSP portal, Class 10 Syllabus PDF, and Model Paper PDF are provided below.',
    officialPortalUrl: UPMSP_OFFICIAL_HOME_URL,
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.hindi.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.hindi.modelPaperPdfUrl,
    totalChaptersInBook: 31,
    chapters: [
      { chapterNumber: 1, titleHi: 'मित्रता — आचार्य रामचन्द्र शुक्ल', titleEn: 'Mitrata — Acharya Ramchandra Shukla', available: false },
      { chapterNumber: 2, titleHi: 'ममता — जयशंकर प्रसाद', titleEn: 'Mamta — Jaishankar Prasad', available: false },
      { chapterNumber: 3, titleHi: 'क्या लिखूँ? — पदुमलाल पुन्नालाल बख्शी', titleEn: 'Kya Likhun? — Padumlal Punnalal Bakshi', available: false },
      { chapterNumber: 4, titleHi: 'भारतीय संस्कृति — डॉ. राजेन्द्र प्रसाद', titleEn: 'Bharatiya Sanskriti — Dr. Rajendra Prasad', available: false },
      { chapterNumber: 5, titleHi: 'ईर्ष्या, तू न गयी मेरे मन से — रामधारी सिंह "दिनकर"', titleEn: 'Irshya, Tu Na Gayi Mere Man Se — Ramdhari Singh Dinkar', available: false },
      { chapterNumber: 6, titleHi: 'अजन्ता — भगवतशरण उपाध्याय', titleEn: 'Ajanta — Bhagwatsharan Upadhyay', available: false },
      { chapterNumber: 7, titleHi: 'पानी में चंदा और चाँद पर आदमी — जयप्रकाश भारती', titleEn: 'Pani Mein Chanda Aur Chand Par Aadmi — Jaiprakash Bharti', available: false },
      { chapterNumber: 8, titleHi: 'पद — सूरदास', titleEn: 'Pad — Surdas', available: false },
      { chapterNumber: 9, titleHi: 'धनुष भंग, वन पथ पर — गोस्वामी तुलसीदास', titleEn: 'Dhanush Bhang, Van Path Par — Goswami Tulsidas', available: false },
      { chapterNumber: 10, titleHi: 'सवैये, कवित्त — रसखान', titleEn: 'Savaiye, Kavitt — Raskhan', available: false },
      { chapterNumber: 11, titleHi: 'भक्ति, नीति — बिहारीलाल', titleEn: 'Bhakti, Neeti — Biharilal', available: false },
      { chapterNumber: 12, titleHi: 'स्वदेश प्रेम — रामनरेश त्रिपाठी', titleEn: 'Swadesh Prem — Ramnaresh Tripathi', available: false },
      { chapterNumber: 13, titleHi: 'भारतमाता का मंदिर यह — मैथिलीशरण गुप्त', titleEn: 'Bharatmata Ka Mandir Yah — Maithilisharan Gupt', available: false },
      { chapterNumber: 14, titleHi: 'हिमालय से, वर्षा सुन्दरी के प्रति — महादेवी वर्मा', titleEn: 'Himalaya Se, Varsha Sundari Ke Prati — Mahadevi Verma', available: false },
      { chapterNumber: 15, titleHi: 'चींटी, चन्द्रलोक में प्रथम बार — सुमित्रानंदन पंत', titleEn: 'Cheenti, Chandralok Mein Pratham Bar — Sumitranandan Pant', available: false },
      { chapterNumber: 16, titleHi: 'पुष्प की अभिलाषा, जवानी — माखनलाल चतुर्वेदी', titleEn: 'Pushp Ki Abhilasha, Jawani — Makhanlal Chaturvedi', available: false },
      { chapterNumber: 17, titleHi: 'झाँसी की रानी की समाधि पर — सुभद्रा कुमारी चौहान', titleEn: 'Jhansi Ki Rani Ki Samadhi Par — Subhadra Kumari Chauhan', available: false },
      { chapterNumber: 18, titleHi: 'हल्दीघाटी — श्याम नारायण पाण्डेय', titleEn: 'Haldighati — Shyam Narayan Pandey', available: false },
      { chapterNumber: 19, titleHi: 'नदी — केदारनाथ सिंह', titleEn: 'Nadi — Kedarnath Singh', available: false },
      { chapterNumber: 20, titleHi: 'युवा जंगल, भाषा एकमात्र अनन्त है — अशोक वाजपेयी', titleEn: 'Yuva Jungle, Bhasha Ekmatra Anant Hai — Ashok Vajpeyi', available: false },
      { chapterNumber: 21, titleHi: 'वाराणसीः (संस्कृत खण्ड)', titleEn: 'Varanasi (Sanskrit)', available: false },
      { chapterNumber: 22, titleHi: 'अन्योक्तिविलासः (संस्कृत खण्ड)', titleEn: 'Anyoktivilasah (Sanskrit)', available: false },
      { chapterNumber: 23, titleHi: 'वीरः वीरेण पूज्यते (संस्कृत खण्ड)', titleEn: 'Veerah Veerena Pujyate (Sanskrit)', available: false },
      { chapterNumber: 24, titleHi: 'प्रबुद्धो ग्रामीणः (संस्कृत खण्ड)', titleEn: 'Prabuddho Graminah (Sanskrit)', available: false },
      { chapterNumber: 25, titleHi: 'देशभक्तः चन्द्रशेखरः (संस्कृत खण्ड)', titleEn: 'Deshbhaktah Chandrashekharah (Sanskrit)', available: false },
      { chapterNumber: 26, titleHi: 'भारतीय संस्कृतिः (संस्कृत खण्ड)', titleEn: 'Bharatiya Sanskritih (Sanskrit)', available: false },
      { chapterNumber: 27, titleHi: 'जीवन-सूत्राणि एवं आरुणि-श्वेतकेतु संवादः', titleEn: 'Jeevan-Sutrani & Aruni-Shwetaketu Samvadah', available: false },
      { chapterNumber: 28, titleHi: 'हिन्दी गद्य एवं पद्य साहित्य का संक्षिप्त इतिहास', titleEn: 'Brief History of Hindi Prose & Poetry Literature', available: false },
      { chapterNumber: 29, titleHi: 'काव्य-सौन्दर्य के तत्व — रस, अलंकार एवं छन्द', titleEn: 'Elements of Poetic Beauty — Ras, Alankar & Chhand', available: false },
      { chapterNumber: 30, titleHi: 'हिन्दी व्याकरण — उपसर्ग, समास, तत्सम-तद्भव, पर्यायवाची, वाक्य व वाच्य', titleEn: 'Hindi Grammar — Prefixes, Samas, Tatsam-Tadbhav, Synonyms, Sentence & Voice', available: false },
      { chapterNumber: 31, titleHi: 'जिलावार खण्डकाव्य, निबंध रचना एवं पत्र-लेखन', titleEn: 'District-Prescribed Khandkavya, Essay & Formal Letter Writing', available: false },
    ],
  },

  // =========================================================================
  // 2. ENGLISH (UPMSP 917 / NCERT First Flight + Footprints Without Feet)
  // =========================================================================
  {
    id: 'english_first_flight',
    subject: 'english',
    subjectCode: '917',
    titleHi: 'First Flight — Textbook in English for Class X (NCERT / UPMSP)',
    titleEn: 'First Flight — Textbook in English for Class X (NCERT / UPMSP)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'English',
    roleHi: 'मुख्य पुस्तक (Prose Ch 1–9 + Paired Poems Ch 10–19)',
    roleEn: 'Main Textbook (Prose Ch 1–9 + Paired Poems Ch 10–19)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'सभी 9 यूनिट (गद्य व सम्बद्ध कविताएँ) सीधे आधिकारिक NCERT पोर्टल पर पढ़ने हेतु उपलब्ध हैं।',
    availabilityNoteEn: 'All 9 First Flight unit PDFs (including all 10 paired poems) are live and available directly from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jeff1ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.modelPaperPdfUrl,
    totalChaptersInBook: 19,
    chapters: [
      { chapterNumber: 1, titleHi: 'Unit 1: A Letter to God (+ Dust of Snow, Fire and Ice)', titleEn: 'Unit 1: A Letter to God (+ Poems)', ncertCode: 'jeff101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf', available: true },
      { chapterNumber: 2, titleHi: 'Unit 2: Nelson Mandela (+ A Tiger in the Zoo)', titleEn: 'Unit 2: Nelson Mandela (+ Poem)', ncertCode: 'jeff102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff102.pdf', available: true },
      { chapterNumber: 3, titleHi: 'Unit 3: Two Stories about Flying (+ Poems)', titleEn: 'Unit 3: Two Stories about Flying (+ Poems)', ncertCode: 'jeff103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf', available: true },
      { chapterNumber: 4, titleHi: 'Unit 4: From the Diary of Anne Frank (+ Amanda!)', titleEn: 'Unit 4: From the Diary of Anne Frank (+ Poem)', ncertCode: 'jeff104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff104.pdf', available: true },
      { chapterNumber: 5, titleHi: 'Unit 5: Glimpses of India (+ The Trees)', titleEn: 'Unit 5: Glimpses of India (+ Poem)', ncertCode: 'jeff105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff105.pdf', available: true },
      { chapterNumber: 6, titleHi: 'Unit 6: Mijbil the Otter (+ Fog)', titleEn: 'Unit 6: Mijbil the Otter (+ Poem)', ncertCode: 'jeff106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff106.pdf', available: true },
      { chapterNumber: 7, titleHi: 'Unit 7: Madam Rides the Bus (+ Custard the Dragon)', titleEn: 'Unit 7: Madam Rides the Bus (+ Poem)', ncertCode: 'jeff107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff107.pdf', available: true },
      { chapterNumber: 8, titleHi: 'Unit 8: The Sermon at Benares (+ For Anne Gregory)', titleEn: 'Unit 8: The Sermon at Benares (+ Poem)', ncertCode: 'jeff108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff108.pdf', available: true },
      { chapterNumber: 9, titleHi: 'Unit 9: The Proposal', titleEn: 'Unit 9: The Proposal', ncertCode: 'jeff109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff109.pdf', available: true },
      { chapterNumber: 10, titleHi: 'Dust of Snow — Robert Frost (Unit 1 PDF में)', titleEn: 'Dust of Snow — Robert Frost (In Unit 1 PDF)', ncertCode: 'jeff101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf', available: true, sharedWithUnitChapterNumber: 1 },
      { chapterNumber: 11, titleHi: 'Fire and Ice — Robert Frost (Unit 1 PDF में)', titleEn: 'Fire and Ice — Robert Frost (In Unit 1 PDF)', ncertCode: 'jeff101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff101.pdf', available: true, sharedWithUnitChapterNumber: 1 },
      { chapterNumber: 12, titleHi: 'A Tiger in the Zoo — Leslie Norris (Unit 2 PDF में)', titleEn: 'A Tiger in the Zoo — Leslie Norris (In Unit 2 PDF)', ncertCode: 'jeff102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff102.pdf', available: true, sharedWithUnitChapterNumber: 2 },
      { chapterNumber: 13, titleHi: 'How to Tell Wild Animals — Carolyn Wells (Unit 3 PDF में)', titleEn: 'How to Tell Wild Animals — Carolyn Wells (In Unit 3 PDF)', ncertCode: 'jeff103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf', available: true, sharedWithUnitChapterNumber: 3 },
      { chapterNumber: 14, titleHi: 'The Ball Poem — John Berryman (Unit 3 PDF में)', titleEn: 'The Ball Poem — John Berryman (In Unit 3 PDF)', ncertCode: 'jeff103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff103.pdf', available: true, sharedWithUnitChapterNumber: 3 },
      { chapterNumber: 15, titleHi: 'Amanda! — Robin Klein (Unit 4 PDF में)', titleEn: 'Amanda! — Robin Klein (In Unit 4 PDF)', ncertCode: 'jeff104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff104.pdf', available: true, sharedWithUnitChapterNumber: 4 },
      { chapterNumber: 16, titleHi: 'The Trees — Adrienne Rich (Unit 5 PDF में)', titleEn: 'The Trees — Adrienne Rich (In Unit 5 PDF)', ncertCode: 'jeff105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff105.pdf', available: true, sharedWithUnitChapterNumber: 5 },
      { chapterNumber: 17, titleHi: 'Fog — Carl Sandburg (Unit 6 PDF में)', titleEn: 'Fog — Carl Sandburg (In Unit 6 PDF)', ncertCode: 'jeff106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff106.pdf', available: true, sharedWithUnitChapterNumber: 6 },
      { chapterNumber: 18, titleHi: 'The Tale of Custard the Dragon — Ogden Nash (Unit 7 PDF में)', titleEn: 'The Tale of Custard the Dragon — Ogden Nash (In Unit 7 PDF)', ncertCode: 'jeff107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff107.pdf', available: true, sharedWithUnitChapterNumber: 7 },
      { chapterNumber: 19, titleHi: 'For Anne Gregory — W.B. Yeats (Unit 8 PDF में)', titleEn: 'For Anne Gregory — W.B. Yeats (In Unit 8 PDF)', ncertCode: 'jeff108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jeff108.pdf', available: true, sharedWithUnitChapterNumber: 8 },
    ],
  },
  {
    id: 'english_footprints',
    subject: 'english',
    subjectCode: '917',
    titleHi: 'Footprints Without Feet — Supplementary Reader Class X (NCERT / UPMSP)',
    titleEn: 'Footprints Without Feet — Supplementary Reader Class X (NCERT / UPMSP)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'English',
    roleHi: 'पूरक पाठ्यपुस्तक (Ch 20–28)',
    roleEn: 'Supplementary Reader (Ch 20–28)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'सभी 9 पूरक अध्याय सीधे आधिकारिक NCERT पोर्टल से पढ़ने व डाउनलोड करने हेतु उपलब्ध हैं।',
    availabilityNoteEn: 'All 9 supplementary reader chapters are live and available directly from NCERT.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jefp101.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jefp1ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.modelPaperPdfUrl,
    totalChaptersInBook: 9,
    chapters: [
      { chapterNumber: 20, titleHi: 'A Triumph of Surgery — James Herriot', titleEn: 'A Triumph of Surgery — James Herriot', ncertCode: 'jefp101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp101.pdf', available: true },
      { chapterNumber: 21, titleHi: "The Thief's Story — Ruskin Bond", titleEn: "The Thief's Story — Ruskin Bond", ncertCode: 'jefp102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp102.pdf', available: true },
      { chapterNumber: 22, titleHi: 'The Midnight Visitor — Robert Arthur', titleEn: 'The Midnight Visitor — Robert Arthur', ncertCode: 'jefp103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp103.pdf', available: true },
      { chapterNumber: 23, titleHi: 'A Question of Trust — Victor Canning', titleEn: 'A Question of Trust — Victor Canning', ncertCode: 'jefp104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp104.pdf', available: true },
      { chapterNumber: 24, titleHi: 'Footprints Without Feet — H.G. Wells', titleEn: 'Footprints Without Feet — H.G. Wells', ncertCode: 'jefp105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp105.pdf', available: true },
      { chapterNumber: 25, titleHi: 'The Making of a Scientist — Robert W. Peterson', titleEn: 'The Making of a Scientist — Robert W. Peterson', ncertCode: 'jefp106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp106.pdf', available: true },
      { chapterNumber: 26, titleHi: 'The Necklace — Guy de Maupassant', titleEn: 'The Necklace — Guy de Maupassant', ncertCode: 'jefp107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp107.pdf', available: true },
      { chapterNumber: 27, titleHi: 'Bholi — K.A. Abbas', titleEn: 'Bholi — K.A. Abbas', ncertCode: 'jefp108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp108.pdf', available: true },
      { chapterNumber: 28, titleHi: 'The Book That Saved the Earth — Claire Boiko', titleEn: 'The Book That Saved the Earth — Claire Boiko', ncertCode: 'jefp109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jefp109.pdf', available: true },
    ],
  },
  {
    id: 'english_grammar_upmsp_917',
    subject: 'english',
    subjectCode: '917',
    titleHi: 'English Reading, Writing & Grammar (UPMSP 917)',
    titleEn: 'English Reading, Writing & Grammar (UPMSP 917)',
    publisherHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP) पाठ्यक्रम निर्देशिका',
    publisherEn: 'UPMSP Syllabus Guide (No Separate NCERT Textbook)',
    medium: 'English',
    roleHi: 'व्याकरण व रचना खंड (Ch 29–31)',
    roleEn: 'Reading, Writing & Grammar Section (Ch 29–31)',
    sourceLabel: 'UPMSP Official',
    officialPdfAvailable: false,
    availabilityStatus: 'unavailable',
    availabilityNoteHi:
      'इस खंड के लिए कोई पृथक NCERT टेक्स्टबुक नहीं है। आधिकारिक UPMSP पाठ्यक्रम PDF व मॉडल पेपर PDF उपलब्ध हैं।',
    availabilityNoteEn:
      'No separate NCERT textbook exists for Reading, Writing & Grammar. Official UPMSP Syllabus & Model Paper PDFs are linked below.',
    officialPortalUrl: UPMSP_OFFICIAL_SYLLABUS_PAGE_URL,
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.english.modelPaperPdfUrl,
    totalChaptersInBook: 3,
    chapters: [
      { chapterNumber: 29, titleHi: 'Reading Comprehension — Unseen Passages', titleEn: 'Reading Comprehension — Unseen Passages', available: false },
      { chapterNumber: 30, titleHi: 'Writing Skills — Letter, Application, Report & Article', titleEn: 'Writing Skills — Letter, Application, Report & Article', available: false },
      { chapterNumber: 31, titleHi: 'English Grammar & Hindi-to-English Translation', titleEn: 'English Grammar & Hindi-to-English Translation', available: false },
    ],
  },

  // =========================================================================
  // 3. MATHEMATICS (UPMSP 928 / NCERT Class 10 Hindi Medium)
  // =========================================================================
  {
    id: 'maths_ncert_hi',
    subject: 'maths',
    subjectCode: '928',
    titleHi: 'गणित — कक्षा 10 (NCERT / UPMSP हिन्दी माध्यम)',
    titleEn: 'Ganit (Mathematics) — Class 10 (NCERT Hindi Medium)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Rationalized Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'मुख्य पाठ्यपुस्तक (अध्याय 1–14)',
    roleEn: 'Main Textbook (Chapters 1–14)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'सभी 14 अध्याय सीधे आधिकारिक NCERT पोर्टल से पढ़ने हेतु उपलब्ध हैं।',
    availabilityNoteEn: 'All 14 chapters are live and verified directly on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhmh101.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhmh1ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.maths.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.maths.modelPaperPdfUrl,
    totalChaptersInBook: 14,
    chapters: [
      { chapterNumber: 1, titleHi: 'वास्तविक संख्याएँ', titleEn: 'Real Numbers', ncertCode: 'jhmh101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh101.pdf', available: true },
      { chapterNumber: 2, titleHi: 'बहुपद', titleEn: 'Polynomials', ncertCode: 'jhmh102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh102.pdf', available: true },
      { chapterNumber: 3, titleHi: 'दो चर वाले रैखिक समीकरण युग्म', titleEn: 'Pair of Linear Equations in Two Variables', ncertCode: 'jhmh103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh103.pdf', available: true },
      { chapterNumber: 4, titleHi: 'द्विघात समीकरण', titleEn: 'Quadratic Equations', ncertCode: 'jhmh104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh104.pdf', available: true },
      { chapterNumber: 5, titleHi: 'समांतर श्रेढ़ियाँ', titleEn: 'Arithmetic Progressions', ncertCode: 'jhmh105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh105.pdf', available: true },
      { chapterNumber: 6, titleHi: 'त्रिभुज', titleEn: 'Triangles', ncertCode: 'jhmh106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh106.pdf', available: true },
      { chapterNumber: 7, titleHi: 'निर्देशांक ज्यामिति', titleEn: 'Coordinate Geometry', ncertCode: 'jhmh107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh107.pdf', available: true },
      { chapterNumber: 8, titleHi: 'त्रिकोणमिति का परिचय', titleEn: 'Introduction to Trigonometry', ncertCode: 'jhmh108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh108.pdf', available: true },
      { chapterNumber: 9, titleHi: 'त्रिकोणमिति के कुछ अनुप्रयोग', titleEn: 'Some Applications of Trigonometry', ncertCode: 'jhmh109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh109.pdf', available: true },
      { chapterNumber: 10, titleHi: 'वृत्त', titleEn: 'Circles', ncertCode: 'jhmh110', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh110.pdf', available: true },
      { chapterNumber: 11, titleHi: 'वृत्तों से संबंधित क्षेत्रफल', titleEn: 'Areas Related to Circles', ncertCode: 'jhmh111', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh111.pdf', available: true },
      { chapterNumber: 12, titleHi: 'पृष्ठीय क्षेत्रफल और आयतन', titleEn: 'Surface Areas and Volumes', ncertCode: 'jhmh112', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh112.pdf', available: true },
      { chapterNumber: 13, titleHi: 'सांख्यिकी', titleEn: 'Statistics', ncertCode: 'jhmh113', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh113.pdf', available: true },
      { chapterNumber: 14, titleHi: 'प्रायिकता', titleEn: 'Probability', ncertCode: 'jhmh114', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhmh114.pdf', available: true },
    ],
  },

  // =========================================================================
  // 4. SCIENCE (UPMSP 931 / NCERT Class 10 Hindi Medium)
  // =========================================================================
  {
    id: 'science_ncert_hi',
    subject: 'science',
    subjectCode: '931',
    titleHi: 'विज्ञान — कक्षा 10 (NCERT / UPMSP हिन्दी माध्यम)',
    titleEn: 'Vigyan (Science) — Class 10 (NCERT Hindi Medium)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Rationalized Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'मुख्य पाठ्यपुस्तक (अध्याय 1–13)',
    roleEn: 'Main Textbook (Chapters 1–13)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'रसायन, जीव व भौतिक विज्ञान के सभी 13 अध्याय सीधे आधिकारिक NCERT पोर्टल पर उपलब्ध हैं।',
    availabilityNoteEn: 'All 13 Science chapters are live and verified directly on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhsc101.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhsc1ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.science.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.science.modelPaperPdfUrl,
    totalChaptersInBook: 13,
    chapters: [
      { chapterNumber: 1, titleHi: 'रासायनिक अभिक्रियाएँ एवं समीकरण', titleEn: 'Chemical Reactions and Equations', ncertCode: 'jhsc101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc101.pdf', available: true },
      { chapterNumber: 2, titleHi: 'अम्ल, क्षारक एवं लवण', titleEn: 'Acids, Bases and Salts', ncertCode: 'jhsc102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc102.pdf', available: true },
      { chapterNumber: 3, titleHi: 'धातु एवं अधातु', titleEn: 'Metals and Non-metals', ncertCode: 'jhsc103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc103.pdf', available: true },
      { chapterNumber: 4, titleHi: 'कार्बन एवं उसके यौगिक', titleEn: 'Carbon and its Compounds', ncertCode: 'jhsc104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc104.pdf', available: true },
      { chapterNumber: 5, titleHi: 'जैव प्रक्रम', titleEn: 'Life Processes', ncertCode: 'jhsc105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc105.pdf', available: true },
      { chapterNumber: 6, titleHi: 'नियंत्रण एवं समन्वय', titleEn: 'Control and Coordination', ncertCode: 'jhsc106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc106.pdf', available: true },
      { chapterNumber: 7, titleHi: 'जीव जनन कैसे करते हैं?', titleEn: 'How do Organisms Reproduce?', ncertCode: 'jhsc107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc107.pdf', available: true },
      { chapterNumber: 8, titleHi: 'आनुवंशिकता', titleEn: 'Heredity', ncertCode: 'jhsc108', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc108.pdf', available: true },
      { chapterNumber: 9, titleHi: 'प्रकाश — परावर्तन तथा अपवर्तन', titleEn: 'Light — Reflection and Refraction', ncertCode: 'jhsc109', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc109.pdf', available: true },
      { chapterNumber: 10, titleHi: 'मानव नेत्र तथा रंगबिरंगा संसार', titleEn: 'The Human Eye and the Colourful World', ncertCode: 'jhsc110', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc110.pdf', available: true },
      { chapterNumber: 11, titleHi: 'विद्युत', titleEn: 'Electricity', ncertCode: 'jhsc111', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc111.pdf', available: true },
      { chapterNumber: 12, titleHi: 'विद्युत धारा के चुंबकीय प्रभाव', titleEn: 'Magnetic Effects of Electric Current', ncertCode: 'jhsc112', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc112.pdf', available: true },
      { chapterNumber: 13, titleHi: 'हमारा पर्यावरण', titleEn: 'Our Environment', ncertCode: 'jhsc113', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhsc113.pdf', available: true },
    ],
  },

  // =========================================================================
  // 5. SOCIAL SCIENCE (UPMSP 932 / NCERT 4-Book Suite)
  // =========================================================================
  {
    id: 'sst_history_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'इतिहास: भारत और समकालीन विश्व - II (NCERT)',
    titleEn: 'History: India and the Contemporary World - II (NCERT)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'खंड 1: इतिहास (अध्याय 1–5)',
    roleEn: 'Book 1: History (Chapters 1–5)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'इतिहास के सभी 5 अध्याय आधिकारिक NCERT पोर्टल पर उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 History chapters are live and verified on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhss301.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss3ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.modelPaperPdfUrl,
    totalChaptersInBook: 5,
    chapters: [
      { chapterNumber: 1, titleHi: 'यूरोप में राष्ट्रवाद का उदय', titleEn: 'The Rise of Nationalism in Europe', ncertCode: 'jhss301', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss301.pdf', available: true },
      { chapterNumber: 2, titleHi: 'भारत में राष्ट्रवाद', titleEn: 'Nationalism in India', ncertCode: 'jhss302', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss302.pdf', available: true },
      { chapterNumber: 3, titleHi: 'भूमंडलीकृत विश्व का बनना', titleEn: 'The Making of a Global World', ncertCode: 'jhss303', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss303.pdf', available: true },
      { chapterNumber: 4, titleHi: 'औद्योगिकीकरण का युग', titleEn: 'The Age of Industrialisation', ncertCode: 'jhss304', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss304.pdf', available: true },
      { chapterNumber: 5, titleHi: 'मुद्रण संस्कृति और आधुनिक दुनिया', titleEn: 'Print Culture and the Modern World', ncertCode: 'jhss305', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss305.pdf', available: true },
    ],
  },
  {
    id: 'sst_geography_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'भूगोल: समकालीन भारत - II (NCERT)',
    titleEn: 'Geography: Contemporary India - II (NCERT)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'खंड 2: भूगोल (अध्याय 6–12)',
    roleEn: 'Book 2: Geography (Chapters 6–12)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'भूगोल के सभी 7 अध्याय आधिकारिक NCERT पोर्टल पर उपलब्ध हैं।',
    availabilityNoteEn: 'All 7 Geography chapters are live and verified on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhss101.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss1ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.modelPaperPdfUrl,
    totalChaptersInBook: 7,
    chapters: [
      { chapterNumber: 6, titleHi: 'संसाधन एवं विकास', titleEn: 'Resources and Development', ncertCode: 'jhss101', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss101.pdf', available: true },
      { chapterNumber: 7, titleHi: 'वन एवं वन्य जीव संसाधन', titleEn: 'Forest and Wildlife Resources', ncertCode: 'jhss102', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss102.pdf', available: true },
      { chapterNumber: 8, titleHi: 'जल संसाधन', titleEn: 'Water Resources', ncertCode: 'jhss103', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss103.pdf', available: true },
      { chapterNumber: 9, titleHi: 'कृषि', titleEn: 'Agriculture', ncertCode: 'jhss104', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss104.pdf', available: true },
      { chapterNumber: 10, titleHi: 'खनिज तथा ऊर्जा संसाधन', titleEn: 'Minerals and Energy Resources', ncertCode: 'jhss105', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss105.pdf', available: true },
      { chapterNumber: 11, titleHi: 'विनिर्माण उद्योग', titleEn: 'Manufacturing Industries', ncertCode: 'jhss106', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss106.pdf', available: true },
      { chapterNumber: 12, titleHi: 'राष्ट्रीय अर्थव्यवस्था की जीवन रेखाएँ', titleEn: 'Lifelines of National Economy', ncertCode: 'jhss107', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss107.pdf', available: true },
    ],
  },
  {
    id: 'sst_civics_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'नागरिक शास्त्र: लोकतांत्रिक राजनीति - II (NCERT)',
    titleEn: 'Civics: Democratic Politics - II (NCERT)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'खंड 3: नागरिक शास्त्र (अध्याय 13–17)',
    roleEn: 'Book 3: Civics (Chapters 13–17)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'नागरिक शास्त्र के सभी 5 अध्याय आधिकारिक NCERT पोर्टल पर उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 Civics chapters are live and verified on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhss401.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss4ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.modelPaperPdfUrl,
    totalChaptersInBook: 5,
    chapters: [
      { chapterNumber: 13, titleHi: 'सत्ता की साझेदारी', titleEn: 'Power Sharing', ncertCode: 'jhss401', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss401.pdf', available: true },
      { chapterNumber: 14, titleHi: 'संघवाद', titleEn: 'Federalism', ncertCode: 'jhss402', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss402.pdf', available: true },
      { chapterNumber: 15, titleHi: 'जाति, धर्म और लैंगिक मसले', titleEn: 'Gender, Religion and Caste', ncertCode: 'jhss403', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss403.pdf', available: true },
      { chapterNumber: 16, titleHi: 'राजनीतिक दल', titleEn: 'Political Parties', ncertCode: 'jhss404', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss404.pdf', available: true },
      { chapterNumber: 17, titleHi: 'लोकतंत्र के परिणाम', titleEn: 'Outcomes of Democracy', ncertCode: 'jhss405', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss405.pdf', available: true },
    ],
  },
  {
    id: 'sst_economics_hi',
    subject: 'social_science',
    subjectCode: '932',
    titleHi: 'अर्थशास्त्र: आर्थिक विकास की समझ (NCERT)',
    titleEn: 'Economics: Understanding Economic Development (NCERT)',
    publisherHi: 'राष्ट्रीय शैक्षिक अनुसंधान और प्रशिक्षण परिषद (NCERT)',
    publisherEn: 'NCERT Official Edition (Prescribed by UPMSP)',
    medium: 'Hindi',
    roleHi: 'खंड 4: अर्थशास्त्र (अध्याय 18–22)',
    roleEn: 'Book 4: Economics (Chapters 18–22)',
    sourceLabel: 'NCERT Official',
    officialPdfAvailable: true,
    availabilityStatus: 'available',
    availabilityNoteHi: 'अर्थशास्त्र के सभी 5 अध्याय आधिकारिक NCERT पोर्टल पर उपलब्ध हैं।',
    availabilityNoteEn: 'All 5 Economics chapters are live and verified on the official NCERT portal.',
    officialPortalUrl: 'https://ncert.nic.in/textbook/pdf/jhss201.pdf',
    prelimsUrl: 'https://ncert.nic.in/textbook/pdf/jhss2ps.pdf',
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.social_science.modelPaperPdfUrl,
    totalChaptersInBook: 5,
    chapters: [
      { chapterNumber: 18, titleHi: 'विकास', titleEn: 'Development', ncertCode: 'jhss201', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss201.pdf', available: true },
      { chapterNumber: 19, titleHi: 'भारतीय अर्थव्यवस्था के क्षेत्रक', titleEn: 'Sectors of the Indian Economy', ncertCode: 'jhss202', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss202.pdf', available: true },
      { chapterNumber: 20, titleHi: 'मुद्रा और साख', titleEn: 'Money and Credit', ncertCode: 'jhss203', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss203.pdf', available: true },
      { chapterNumber: 21, titleHi: 'वैश्वीकरण और भारतीय अर्थव्यवस्था', titleEn: 'Globalisation and the Indian Economy', ncertCode: 'jhss204', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss204.pdf', available: true },
      { chapterNumber: 22, titleHi: 'उपभोक्ता अधिकार', titleEn: 'Consumer Rights', ncertCode: 'jhss205', pdfUrl: 'https://ncert.nic.in/textbook/pdf/jhss205.pdf', available: true },
    ],
  },

  // =========================================================================
  // 6. ART & DRAWING (UPMSP 936) — State-prescribed subject (No NCERT book)
  // =========================================================================
  {
    id: 'drawing_upmsp_936',
    subject: 'drawing',
    subjectCode: '936',
    titleHi: 'चित्रकला — आलेखन, प्राविधिक कला एवं स्मृति चित्रण (UPMSP)',
    titleEn: 'Art & Drawing — Aalekhan, Geometrical & Memory Drawing (UPMSP)',
    publisherHi: 'उत्तर प्रदेश माध्यमिक शिक्षा परिषद (UPMSP), प्रयागराज — अधिकृत प्रकाशक',
    publisherEn: 'Uttar Pradesh Madhyamik Shiksha Parishad (UPMSP), Prayagraj — Authorized Publishers',
    medium: 'Bilingual',
    roleHi: 'मुख्य निर्धारित पाठ्यक्रम एवं कला पुस्तक (15 अध्याय)',
    roleEn: 'Prescribed Syllabus & Art Manual (15 Chapters)',
    sourceLabel: 'UPMSP Official',
    officialPdfAvailable: false,
    availabilityStatus: 'unavailable',
    availabilityNoteHi:
      'UPMSP या NCERT द्वारा चित्रकला (936) की कोई निःशुल्क आधिकारिक टेक्स्टबुक PDF ऑनलाइन प्रकाशित नहीं की गई है। नीचे आधिकारिक UPMSP वेबसाइट, पाठ्यक्रम PDF एवं मॉडल पेपर PDF के सत्यापित लिंक दिए गए हैं।',
    availabilityNoteEn:
      'No free official textbook PDF is published by UPMSP or NCERT for Art & Drawing (936). Verified links to the official UPMSP website, Class 10 Syllabus PDF, and Model Paper PDF are provided below.',
    officialPortalUrl: UPMSP_OFFICIAL_HOME_URL,
    officialSyllabusPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.drawing.syllabusPdfUrl,
    officialModelPaperPdfUrl: UPMSP_OFFICIAL_SUBJECT_RESOURCES.drawing.modelPaperPdfUrl,
    totalChaptersInBook: 15,
    chapters: [
      { chapterNumber: 1, titleHi: 'रंग सिद्धांत, ओस्टवाल्ड रंग चक्र एवं रंग संगति', titleEn: 'Colour Theory, Ostwald Colour Wheel & Colour Harmony', available: false },
      { chapterNumber: 2, titleHi: 'ज्यामितीय आकारों (वृत्त, वर्ग, आयत) में भारतीय पुष्प आलेखन', titleEn: 'Indian Floral Design Composition in Circle, Square & Rectangle', available: false },
      { chapterNumber: 3, titleHi: 'सजावटी आलेखन — वस्त्र, पर्दा, साड़ी किनारा एवं फर्श अल्पना', titleEn: 'Decorative Patterns — Textiles, Curtains, Saree Borders & Alpana', available: false },
      { chapterNumber: 4, titleHi: 'प्राकृतिक दृश्य चित्रण — परिप्रेक्ष्य, ग्रामीण परिवेश एवं सूर्योदय', titleEn: 'Nature Landscape — Perspective, Village Scene & Sunrise', available: false },
      { chapterNumber: 5, titleHi: 'जल रंग, पोस्टर रंग एवं पेस्टल रंग तकनीक', titleEn: 'Watercolour, Poster Colour & Pastel Shading Techniques', available: false },
      { chapterNumber: 6, titleHi: 'ज्यामितीय रचनाएँ — कोण, त्रिभुज, बहुभुज एवं वृत्त निर्माण', titleEn: 'Geometric Constructions — Angles, Triangles, Polygons & Circles', available: false },
      { chapterNumber: 7, titleHi: 'वृत्तों की स्पर्श रेखाएँ एवं समक्षेत्रफल आकृतियाँ', titleEn: 'Tangents to Circles & Equal-Area Plane Figures', available: false },
      { chapterNumber: 8, titleHi: 'साधारण व विकर्ण मापनी तथा ज्यामितीय आलेखन', titleEn: 'Plain & Diagonal Scales and Geometrical Patterns', available: false },
      { chapterNumber: 9, titleHi: 'स्मृति चित्रण — पेंसिल शेडिंग (2B/4B/6B) एवं दैनिक उपयोग की वस्तुएँ', titleEn: 'Memory Drawing — Pencil Shading (2B/4B/6B) & Everyday Objects', available: false },
      { chapterNumber: 10, titleHi: 'स्मृति चित्रण — फल, सब्जियाँ, पक्षी एवं भारतीय कला परिचय', titleEn: 'Memory Drawing — Fruits, Vegetables, Birds & Indian Art Basics', available: false },
      { chapterNumber: 11, titleHi: 'मानव आकृति एवं अनुपात चित्रण (Human Figure & Proportion)', titleEn: 'Human Figure Drawing & Body Proportion', available: false },
      { chapterNumber: 12, titleHi: 'प्रक्षेप्य एवं सममितीय चित्रण (Orthographic & Isometric Projection)', titleEn: 'Orthographic & Isometric Projection Drawing', available: false },
      { chapterNumber: 13, titleHi: 'भारतीय लोक कला — मधुबनी, वर्ली, पट्टचित्र एवं रंगोली', titleEn: 'Indian Folk Art — Madhubani, Warli, Pattachitra & Rangoli', available: false },
      { chapterNumber: 14, titleHi: 'भारतीय चित्रकला का संक्षिप्त इतिहास — अजन्ता, मुगल एवं राजपूत शैली', titleEn: 'Brief History of Indian Art — Ajanta, Mughal & Rajput Schools', available: false },
      { chapterNumber: 15, titleHi: 'बोर्ड मॉडल पेपर अभ्यास, आलेखन-प्राविधिक रूपांकन एवं रंग-संयोजन', titleEn: 'Board Model Paper Practice, Layout Design & Colour Mastery', available: false },
    ],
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

/** Returns true for half-blank NCERT portal pages (textbook.php) instead of direct .pdf files. */
export function isBlankNcertPortalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const low = url.toLowerCase().trim();
  if (low.includes('.pdf')) return false;
  return low.includes('ncert.nic.in/textbook') || low.includes('ncert.in/textbook');
}

/** Validates authorized official textbook/portal URLs before rendering anchor links. */
export function isAuthorizedOfficialUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'ncert.nic.in' ||
      parsed.hostname === 'www.ncert.nic.in' ||
      parsed.hostname === 'upmsp.edu.in' ||
      parsed.hostname === 'www.upmsp.edu.in'
    );
  } catch {
    return false;
  }
}

export function getOfficialCatalogueStats() {
  const totalBooks = OFFICIAL_TEXTBOOK_CATALOG.length;
  const availableBooks = OFFICIAL_TEXTBOOK_CATALOG.filter((b) => b.officialPdfAvailable).length;
  const unavailableBooks = totalBooks - availableBooks;
  let totalChapters = 0;
  let availableChapters = 0;
  for (const book of OFFICIAL_TEXTBOOK_CATALOG) {
    totalChapters += book.chapters.length;
    availableChapters += book.chapters.filter((c) => c.available && isAuthorizedOfficialUrl(c.pdfUrl)).length;
  }
  return {
    totalBooks,
    availableBooks,
    unavailableBooks,
    totalChapters,
    availableChapters,
    unavailableChapters: totalChapters - availableChapters,
  };
}
