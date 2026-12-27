/**
 * Idempotent local SQLite update adding clear, student-friendly 1-line Hindi +
 * 1-line English explanations to the 46 MCQ rows flagged in the audit for having
 * ultra-short/stub explanations (8 Hindi < 10 chars + 42 English < 10 chars = 50).
 *
 * Safety:
 * - Strictly updates ONLY explanation_hi and explanation_en.
 * - Never touches question text, options, correct_option, or any other row/table.
 * - Never deletes any data and never touches Supabase.
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(process.cwd(), 'data/topper.db');
const db = new Database(dbPath);

const EXPLANATIONS = {
  26: {
    hi: 'दिनकर जी के अनुसार ईर्ष्यालु व्यक्ति अपनी कमियाँ सुधारने के बजाय दूसरों की निन्दा करता है, इसलिए निन्दा को ईर्ष्या की बड़ी बेटी कहा गया है।',
    en: 'According to Dinkar, jealous people keep criticising others instead of improving themselves, so slander (ninda) is called jealousy’s elder daughter.',
  },
  34: {
    hi: 'जयप्रकाश भारती बच्चों की लोकप्रिय हिन्दी पत्रिका “नन्दन” के प्रसिद्ध संपादक थे।',
    en: 'Jaiprakash Bharti served as the celebrated editor of the popular children’s Hindi magazine "Nandan".',
  },
  39: {
    hi: 'सूरदास ने भगवान कृष्ण की बाललीला और भक्ति का वर्णन सरल व मधुर ब्रजभाषा में किया है।',
    en: 'Surdas composed his devotional verses on Lord Krishna in sweet, musical Brajbhasha.',
  },
  40: {
    hi: '“साहित्य लहरी”, “सूरसागर” और “सूरसारावली” — ये तीनों प्रमुख ग्रंथ महाकवि सूरदास की रचनाएँ हैं।',
    en: '"Sahitya Lahari" is one of the three major works composed by poet Surdas alongside Sursagar and Sursaravali.',
  },
  43: {
    hi: 'गोस्वामी तुलसीदास ने अपने महाकाव्य “रामचरितमानस” की रचना सरल एवं प्रवाहमय अवधी भाषा में की थी।',
    en: 'Goswami Tulsidas wrote the epic "Ramcharitmanas" in clear and poetic Awadhi.',
  },
  46: {
    hi: '“प्रेमवाटिका” कृष्ण-भक्त कवि रसखान की प्रसिद्ध रचना है, जिसमें उन्होंने शुद्ध प्रेम का वर्णन किया है।',
    en: '"Premvatika" is a famous devotional work composed by the Krishna-bhakti poet Raskhan.',
  },
  48: {
    hi: 'रसखान को सवैया छन्द सर्वाधिक प्रिय था और उनके अधिकांश पद इसी लयबद्ध छन्द में रचे गए हैं।',
    en: 'Raskhan excelled in the melodic Savaiya metre, which became his signature poetic form.',
  },
  49: {
    hi: 'कवि बिहारी रीतिकाल की रीतिसिद्ध काव्यधारा के सर्वश्रेष्ठ कवि माने जाते हैं।',
    en: 'Poet Biharilal is regarded as the foremost representative of the Ritisiddha tradition in the Ritikal era.',
  },
  51: {
    hi: '“बिहारी सतसई” में लगभग 700 से अधिक दोहे संकलित हैं, जिनमें कम शब्दों में गहरा अर्थ भरा है।',
    en: '"Bihari Satsai" consists primarily of concise two-line Doha couplets packed with deep meaning.',
  },
  71: {
    hi: 'माखनलाल चतुर्वेदी की देशभक्ति कविता “पुष्प की अभिलाषा” उनके संग्रह “युगचरण” में संकलित है।',
    en: 'Makhanlal Chaturvedi’s patriotic poem "Pushp ki Abhilasha" appears in his collection "Yugcharan".',
  },
  75: {
    hi: 'अंग्रेज़ों से युद्ध करते हुए रानी लक्ष्मीबाई ने ग्वालियर में वीरगति पाई थी और वहीं उनकी समाधि बनी है।',
    en: 'Rani Lakshmibai fell bravely in battle near Gwalior, where her memorial (samadhi) stands today.',
  },
  80: {
    hi: 'हल्दीघाटी के युद्ध में महाराणा प्रताप के स्वामिभक्त और तेज़ घोड़े का नाम “चेतक” था।',
    en: 'Chetak was Maharana Pratap’s loyal and swift warhorse famed in the Battle of Haldighati.',
  },
  87: {
    hi: 'अशोक वाजपेयी की कविता के अनुसार सांसारिक चीज़ें नष्ट हो जाती हैं, पर भाषा और शब्द सदा जीवित रहते हैं।',
    en: 'In Ashok Vajpeyi’s poem, material things fade away while language remains eternal across generations.',
  },
  90: {
    hi: 'मुगल शहज़ादे दाराशिकोह ने विद्वानों की सहायता से उपनिषदों का अनुवाद फारसी (पारसी) भाषा में कराया था।',
    en: 'Prince Dara Shikoh commissioned scholars to translate the Sanskrit Upanishads into Persian (Farsi).',
  },
  103: {
    hi: '“प्रबुद्धो ग्रामीणः” पाठ में ग्रामीण और घमंडी नागरिक रेलगाड़ी (धूमयानम्) में बैठकर यात्रा कर रहे थे।',
    en: 'The witty conversation between the villager and the city traveller takes place aboard a train (dhoomyan).',
  },
  107: {
    hi: 'ब्रिटिश अदालत में निडर होकर चन्द्रशेखर आज़ाद ने अपना घर “कारागार” (जेल) बताया था।',
    en: 'Before the British magistrate, Chandrashekhar Azad boldly declared prison (karagar) to be his home.',
  },
  113: {
    hi: 'यक्ष-युधिष्ठिर संवाद (“जीवन-सूत्राणि”) में बताया गया है कि मनुष्य का मन हवा से भी अधिक तेज़ चलता है।',
    en: 'In the Yaksha-Yudhishthira dialogue (Jeevan-Sutrani), the human mind is described as faster than the wind.',
  },
  114: {
    hi: 'श्लोक के अनुसार लालच (लोभ) छोड़ देने पर मनुष्य का मन शांत और सुखी हो जाता है।',
    en: 'The Sanskrit verse teaches that giving up greed (lobha) brings true peace and happiness.',
  },
  121: {
    hi: 'किसी प्रिय वस्तु या व्यक्ति के वियोग से मन में उत्पन्न दुःख ही करुण रस का स्थायी भाव “शोक” है।',
    en: 'Karun Ras expresses deep sorrow and compassion, so its permanent emotion (sthayi bhava) is Shok (grief).',
  },
  126: {
    hi: '“अभिमान” शब्द “अभि” उपसर्ग और “मान” मूल शब्द के मिलने से बना है।',
    en: '"Abhiman" is formed by adding the prefix "Abhi" before the root word "Man".',
  },
  127: {
    hi: 'संस्कृत के मूल शब्द (तत्सम) “दधि” से ही हिन्दी का सामान्य शब्द (तद्भव) “दही” बना है।',
    en: 'The Hindi word "Dahi" evolved from the original Sanskrit Tatsam word "Dadhi".',
  },
  145: {
    hi: 'एनी फ्रैंक ने अपनी डायरी को एक सच्ची सहेली मानकर प्यार से “Kitty” नाम दिया था।',
    en: 'Anne Frank treated her diary as a close friend and affectionately named it "Kitty".',
  },
  175: {
    hi: 'लगातार दो पंक्तियों की शुरुआत में “Some say” शब्द दोहराए गए हैं, जो Anaphora अलंकार कहलाता है।',
    en: 'Repeating "Some say" at the start of successive lines is a clear example of Anaphora.',
  },
  181: {
    hi: 'कविता में मज़ाकिया ढंग से कहा गया है कि भालू (Bear) बहुत कसकर गले लगाकर शिकार को दबा देता है।',
    en: 'The poem humorously explains that if a creature hugs you very hard, it is surely a bear ("bear hug").',
  },
  186: {
    hi: 'कवि कहता है कि पैसा बाहरी (External) चीज़ है — वह वस्तु खरीद सकता है, भावनाएँ और यादें नहीं।',
    en: 'The poet calls money "external" because it can replace things, not the emotional value of loss.',
  },
  187: {
    hi: 'कविता की पंक्ति “A dime, another ball, is worthless” के अनुसार नई गेंद की कीमत सिर्फ 1 डाइम (10 सेंट) है।',
    en: 'The line "A dime, another ball, is worthless" directly states a new ball costs just one dime (10 cents).',
  },
  194: {
    hi: 'यहाँ टूटे चाँद की तुलना “like” शब्द के साथ दर्पण (mirror) से की गई है, इसलिए यह Simile (उपमा) है।',
    en: 'Comparing the moon to a mirror using the word "like" makes this poetic device a Simile.',
  },
  197: {
    hi: 'कोहरा बिल्ली (Cat) की तरह चुपचाप आता है और कुछ देर शहर पर बैठकर आगे निकल जाता है।',
    en: 'Carl Sandburg writes "The fog comes on little cat feet", directly comparing fog to a quiet cat.',
  },
  201: {
    hi: 'कविता में बेलिंडा के पीले कुत्ते को तीखी सरसों की तरह “Mustard” नाम दिया गया था।',
    en: 'Belinda’s bright yellow dog is named "Mustard" because of its sharp yellow colour.',
  },
  206: {
    hi: 'कविता के अनुसार इंसान अक्सर बाहरी सुंदरता देखते हैं, केवल ईश्वर ही हमें हमारे सच्चे मन से प्रेम करता है।',
    en: 'An old religious text cited in the poem says only God loves a person for their true inner self alone.',
  },
  223: {
    hi: 'होरेस ने मालिक की तरह सही नाम “Sherry” पुकारा था, इसलिए रखवाला कुत्ता उस पर भौंके बिना शांत रहा।',
    en: 'Calling the watchdog by its real name, Sherry, kept it calm while Horace entered the house.',
  },
  237: {
    hi: 'भोली का असली नाम “सुलेखा” था, लेकिन बचपन में गिरकर मंद पड़ने से सब उसे भोली कहने लगे।',
    en: 'Bholi’s real birth name was Sulekha; she was nicknamed Bholi because people thought her simple-minded.',
  },
  239: {
    hi: 'दो वर्ष की आयु में चेचक (Smallpox) निकलने के कारण भोली के चेहरे पर स्थायी काले दाग पड़ गए थे।',
    en: 'An attack of smallpox when she was two years old left permanent dark pock-marks on Bholi’s face.',
  },
  244: {
    hi: 'नूडल (Noodle) बहुत समझदार व विनम्र सहायक था जो धीरे से थिंक-टैंक की गलतियाँ सुधारता था।',
    en: 'Noodle was Think-Tank’s clever and polite apprentice who gently corrected his foolish ruler.',
  },
  367: {
    hi: 'सन् 1789 ई. में फ्रांस की क्रांति हुई थी, जिसने यूरोप में स्वतंत्रता, समानता और राष्ट्रवाद के विचार फैलाए।',
    en: 'The French Revolution broke out in 1789, spreading liberty, equality, and nationalism across Europe.',
  },
  373: {
    hi: 'वर्ष 1929 में अमेरिका के शेयर बाज़ार के गिरने से विश्वव्यापी आर्थिक महामंदी की शुरुआत हुई थी।',
    en: 'The Great Depression began in 1929 following the Wall Street stock-market crash in the USA.',
  },
  379: {
    hi: 'भारत की पहली जूट मिल वर्ष 1855 में बंगाल (रिशरा, कोलकाता के पास) में स्थापित की गई थी।',
    en: 'India’s first jute mill was established in Bengal (Rishra, near Kolkata) in the year 1855.',
  },
  380: {
    hi: 'उद्योगपति अक्सर एक पुराने विश्वसनीय कर्मचारी (जॉबर) को नए मजदूर गाँवों से भर्ती करने के लिए रखते थे।',
    en: 'Industrialists employed a trusted senior worker called a "jobber" to recruit new labourers for mills.',
  },
  384: {
    hi: 'ब्रिटिश सरकार ने भारतीय भाषाओं के अख़बारों पर नियंत्रण रखने हेतु वर्ष 1878 में वर्नाक्युलर प्रेस एक्ट लागू किया।',
    en: 'The British government passed the Vernacular Press Act in 1878 to censor critical Indian-language newspapers.',
  },
  390: {
    hi: 'लुप्तप्राय वन्यजीवों की सुरक्षा और शिकार रोकने के लिए भारत में वर्ष 1972 में वन्यजीव संरक्षण अधिनियम लागू हुआ।',
    en: 'India enacted the Wildlife (Protection) Act in 1972 to ban poaching and protect endangered habitats.',
  },
  391: {
    hi: 'तेज़ी से घटती बाघों की संख्या बचाने के लिए भारत में वर्ष 1973 में “प्रोजेक्ट टाइगर” शुरू किया गया।',
    en: 'Project Tiger was launched in 1973 to save India’s rapidly declining tiger population.',
  },
  394: {
    hi: 'तमिलनाडु देश का पहला राज्य है जिसने कानून बनाकर हर घर में छत वर्षा जल संग्रहण अनिवार्य किया।',
    en: 'Tamil Nadu became the first Indian state to legally make rooftop rainwater harvesting mandatory for all houses.',
  },
  398: {
    hi: 'चमकीले सुनहरे रंग और ऊँचे आर्थिक मूल्य के कारण जूट (पटसन) को “सुनहरा रेशा” कहा जाता है।',
    en: 'Jute is called the "Golden Fibre" because of its shiny golden-brown colour and high economic value.',
  },
  403: {
    hi: 'झारखंड की कोडरमा-गया-हजारीबाग पेटी भारत में उच्च गुणवत्ता वाले अभ्रक (Mica) के उत्पादन के लिए प्रसिद्ध है।',
    en: 'The Koderma-Gaya-Hazaribagh belt in Jharkhand is India’s leading producer of mica, vital for electronics.',
  },
  410: {
    hi: 'कांडला (दीनदयाल) एक प्रमुख ज्वारीय पत्तन है जो गुजरात राज्य के कच्छ क्षेत्र में स्थित है।',
    en: 'Kandla (Deendayal) is a major tidal seaport located in the Kutch region of Gujarat.',
  },
  412: {
    hi: 'मीनामबक्कम (चेन्नई) अंतर्राष्ट्रीय हवाई अड्डा तमिलनाडु की राजधानी चेन्नई में स्थित है।',
    en: 'Meenambakkam International Airport serves the city of Chennai in Tamil Nadu.',
  },
};

const getRow = db.prepare('SELECT id, explanation_hi, explanation_en FROM mcq_questions WHERE id = ?');
const updateStmt = db.prepare('UPDATE mcq_questions SET explanation_hi = ?, explanation_en = ? WHERE id = ?');

let updated = 0;
let skipped = 0;

const tx = db.transaction(() => {
  for (const [idStr, exp] of Object.entries(EXPLANATIONS)) {
    const id = Number(idStr);
    const row = getRow.get(id);
    if (!row) {
      skipped++;
      continue;
    }
    const needHi = (row.explanation_hi || '').trim().length < 35;
    const needEn = (row.explanation_en || '').trim().length < 35;
    if (!needHi && !needEn) {
      skipped++;
      continue;
    }
    const newHi = needHi ? exp.hi : row.explanation_hi;
    const newEn = needEn ? exp.en : row.explanation_en;
    updateStmt.run(newHi, newEn, id);
    updated++;
  }
});

tx();

const totalMcqs = db.prepare('SELECT COUNT(*) AS c FROM mcq_questions').get().c;
const hiLt10 = db.prepare("SELECT COUNT(*) AS c FROM mcq_questions WHERE length(trim(COALESCE(explanation_hi,''))) < 10").get().c;
const enLt10 = db.prepare("SELECT COUNT(*) AS c FROM mcq_questions WHERE length(trim(COALESCE(explanation_en,''))) < 10").get().c;
const hiLt15 = db.prepare("SELECT COUNT(*) AS c FROM mcq_questions WHERE length(trim(COALESCE(explanation_hi,''))) < 15").get().c;
const enLt15 = db.prepare("SELECT COUNT(*) AS c FROM mcq_questions WHERE length(trim(COALESCE(explanation_en,''))) < 15").get().c;
const otherCounts = Object.fromEntries(
  ['subjects', 'chapters', 'study_materials', 'study_notes', 'cms_pdfs', 'pyq_questions', 'users', 'payment_settings'].map((t) => [
    t,
    db.prepare('SELECT COUNT(*) AS c FROM ' + t).get().c,
  ])
);

console.log(JSON.stringify({ updated, skipped, totalMcqs, hiLt10, enLt10, hiLt15, enLt15, otherCounts }));
db.close();
