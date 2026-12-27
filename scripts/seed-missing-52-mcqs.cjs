/**
 * Idempotent local SQLite seed adding exactly 1 unique bilingual (Hindi + English)
 * MCQ to each of the 52 chapters currently having 4 MCQs, bringing all 121 chapters
 * to >= 5 MCQs (total: 571 -> 623).
 *
 * Safety:
 * - Never deletes or modifies any existing MCQ row.
 * - Never touches Step 1 PYQ (60), Step 2 PDFs (89), Step 3 Notes English Explanation (121),
 *   or Supabase.
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(process.cwd(), 'data/topper.db');
const db = new Database(dbPath);

const MCQS_52 = [
  // ======================= HINDI (11) =======================
  {
    ch: 1, sub: 'hindi',
    q_hi: 'आचार्य रामचन्द्र शुक्ल के अनुसार "मित्रता" निबंध किस प्रसिद्ध निबंध संग्रह में संकलित है?',
    q_en: 'According to Acharya Ramchandra Shukla, the essay "Mitrata" is collected in which famous anthology?',
    a_hi: 'चिन्तामणि', b_hi: 'अशोक के फूल', c_hi: 'निहार', d_hi: 'गोदान',
    a_en: 'Chintamani', b_en: 'Ashok Ke Phool', c_en: 'Nihar', d_en: 'Godan',
    ans: 'A',
    exp_hi: '“मित्रता” निबंध आचार्य शुक्ल के प्रसिद्ध संग्रह “चिन्तामणि” में संकलित है।',
    exp_en: '"Mitrata" is included in Acharya Shukla’s celebrated essay collection "Chintamani".',
  },
  {
    ch: 5, sub: 'hindi',
    q_hi: 'रामधारी सिंह “दिनकर” ने “ईर्ष्या, तू न गयी मेरे मन से” में ईर्ष्या का सबसे बड़ा दुश्मन किसे बताया है?',
    q_en: 'In "Irshya, Tu Na Gayi Mere Man Se", Dinkar calls envy the biggest enemy of which person?',
    a_hi: 'स्वयं ईर्ष्यालु व्यक्ति का', b_hi: 'केवल पड़ोसियों का', c_hi: 'राजा का', d_hi: 'यात्रियों का',
    a_en: 'The envious person themselves', b_en: 'Only neighbours', c_en: 'The king', d_en: 'Travellers',
    ans: 'A',
    exp_hi: 'दिनकर के अनुसार ईर्ष्या दूसरों को कम और ईर्ष्या करने वाले के अपने मन को अधिक जलाती है।',
    exp_en: 'Dinkar explains envy harms the envious person’s own peace more than anyone else.',
  },
  {
    ch: 19, sub: 'hindi',
    q_hi: '“नदी” कविता के रचनाकार केदारनाथ सिंह किस प्रमुख काव्य-प्रवृत्ति से जुड़े कवि हैं?',
    q_en: 'Kedarnath Singh, poet of "Nadi", is primarily associated with which Hindi poetic movement?',
    a_hi: 'नई कविता / तीसरा सप्तक', b_hi: 'रीतिकाल', c_hi: 'आदिकाल', d_hi: 'भक्तिकाल',
    a_en: 'Nai Kavita / Teesra Saptak', b_en: 'Ritikal', c_en: 'Adikal', d_en: 'Bhaktikal',
    ans: 'A',
    exp_hi: 'केदारनाथ सिंह तीसरा सप्तक व नई कविता के प्रमुख आधुनिक कवि हैं।',
    exp_en: 'Kedarnath Singh is a noted modern poet linked with Teesra Saptak and Nai Kavita.',
  },
  {
    ch: 20, sub: 'hindi',
    q_hi: '“युवा जंगल” और “भाषा एकमात्र अनन्त है” कविताओं के कवि कौन हैं?',
    q_en: 'Who is the poet of "Yuva Jungle" and "Bhasha Ekmatra Anant Hai"?',
    a_hi: 'अशोक वाजपेयी', b_hi: 'सूरदास', c_hi: 'बिहारीलाल', d_hi: 'रसखान',
    a_en: 'Ashok Vajpeyi', b_en: 'Surdas', c_en: 'Biharilal', d_en: 'Raskhan',
    ans: 'A',
    exp_hi: 'दोनों आधुनिक कविताएँ प्रसिद्ध कवि अशोक वाजपेयी द्वारा रचित हैं।',
    exp_en: 'Both modern poems are written by Ashok Vajpeyi.',
  },
  {
    ch: 22, sub: 'hindi',
    q_hi: 'संस्कृत पाठ “अन्योक्तिविलासः” में “अन्योक्ति” शब्द का मुख्य अर्थ क्या है?',
    q_en: 'In the Sanskrit chapter "Anyoktivilasah", what does "Anyokti" mean?',
    a_hi: 'किसी अन्य माध्यम से कही गई शिक्षाप्रद बात', b_hi: 'युद्ध का आदेश', c_hi: 'गणित का सूत्र', d_hi: 'केवल नामसूची',
    a_en: 'A lesson conveyed indirectly via metaphor', b_en: 'A war command', c_en: 'A math formula', d_en: 'Only a list of names',
    ans: 'A',
    exp_hi: 'अन्योक्ति में कूप, हंस, कोकिल आदि के माध्यम से मनुष्य को नैतिक शिक्षा दी जाती है।',
    exp_en: 'Anyokti uses symbols like wells, swans, or clouds to give moral wisdom indirectly.',
  },
  {
    ch: 23, sub: 'hindi',
    q_hi: '“वीरः वीरेण पूज्यते” संवाद में बंदी बनाए गए भारतीय राजा कौन हैं?',
    q_en: 'In "Veerah Veerena Pujyate", who is the brave Indian king captured by Alexander?',
    a_hi: 'पुरुराज (पोरस)', b_hi: 'अशोक', c_hi: 'हर्षवर्धन', d_hi: 'पृथ्वीराज',
    a_en: 'Pururaj (Porus)', b_en: 'Ashoka', c_en: 'Harshavardhana', d_en: 'Prithviraj',
    ans: 'A',
    exp_hi: 'यह प्रसिद्ध संवाद सिकन्दर (अलक्षेन्द्र) और राजा पुरुराज के बीच हुआ था।',
    exp_en: 'This famous dialogue takes place between Alexander and King Pururaj (Porus).',
  },
  {
    ch: 24, sub: 'hindi',
    q_hi: '“प्रबुद्धो ग्रामीणः” पाठ की पहेली का सटीक उत्तर “पत्रम्” किस भाषा के श्लोक से जुड़ा है?',
    q_en: 'In "Prabuddho Graminah", which riddle answer literally means "Letter" (having no feet yet travelling far)?',
    a_hi: 'पत्रम् (चिट्ठी)', b_hi: 'वृक्षः', c_hi: 'मेघः', d_hi: 'पर्वतः',
    a_en: 'Patram (Letter)', b_en: 'Tree', c_en: 'Cloud', d_en: 'Mountain',
    ans: 'A',
    exp_hi: '“अपदो दूरगामी च साक्षरो न च पण्डितः” पहेली का उत्तर “पत्रम्” (चिट्ठी) है।',
    exp_en: 'The Sanskrit riddle "footless yet travels far, literate yet not a scholar" describes a letter.',
  },
  {
    ch: 27, sub: 'hindi',
    q_hi: 'आरुणि-श्वेतकेतु संवाद में पिता ने ज्ञान का मूल आधार क्या बताया है?',
    q_en: 'In the Aruni-Shwetaketu dialogue, what does the father describe as the essence of true reality?',
    a_hi: 'सत् (सूक्ष्म तत्व) — “तत् त्वम् असि”', b_hi: 'केवल धन संग्रह', c_hi: 'युद्ध कौशल', d_hi: 'आलस्य',
    a_en: 'Sat (subtle universal truth) — "Tat Tvam Asi"', b_en: 'Only wealth', c_en: 'Warfare', d_en: 'Laziness',
    ans: 'A',
    exp_hi: 'उपनिषद् संवाद में सूक्ष्म ‘सत्’ तत्व को सम्पूर्ण जगत् का मूल बताया गया है।',
    exp_en: 'The Upanishadic dialogue teaches that subtle universal truth underlies all existence.',
  },
  {
    ch: 28, sub: 'hindi',
    q_hi: '“हिन्दी साहित्य का इतिहास” में “गोदान” किस लेखक का प्रसिद्ध उपन्यास है?',
    q_en: 'In Hindi literary history, "Godan" is the famous novel written by whom?',
    a_hi: 'मुंशी प्रेमचन्द', b_hi: 'रामचन्द्र शुक्ल', c_hi: 'बिहारीलाल', d_hi: 'सूरदास',
    a_en: 'Munshi Premchand', b_en: 'Ramchandra Shukla', c_en: 'Biharilal', d_en: 'Surdas',
    ans: 'A',
    exp_hi: '“गोदान” मुंशी प्रेमचन्द का कालजयी उपन्यास है जो ग्रामीण जीवन पर आधारित है।',
    exp_en: '"Godan" is Munshi Premchand’s classic novel depicting Indian rural life.',
  },
  {
    ch: 30, sub: 'hindi',
    q_hi: '“राजपुत्र” शब्द में कौन-सा समास प्रयुक्त हुआ है?',
    q_en: 'Which Samas (compound) is used in the Hindi word "Rajputra" (king’s son)?',
    a_hi: 'तत्पुरुष समास', b_hi: 'द्वन्द्व समास', c_hi: 'द्विगु समास', d_hi: 'कर्मधारय समास',
    a_en: 'Tatpurush Samas', b_en: 'Dvandva Samas', c_en: 'Dvigu Samas', d_en: 'Karmadharaya Samas',
    ans: 'A',
    exp_hi: '“राजपुत्र” = राजा का पुत्र (सम्बन्ध तत्पुरुष समास)।',
    exp_en: '"Rajputra" expands to "Raja ka putra", which is Tatpurush Samas.',
  },
  {
    ch: 31, sub: 'hindi',
    q_hi: 'औपचारिक पत्र (जैसे प्रधानाचार्य को प्रार्थना-पत्र) में समापन के समय क्या लिखा जाता है?',
    q_en: 'In a formal Hindi application letter to the Principal, what closing is standard?',
    a_hi: 'आपका आज्ञाकारी शिष्य / शिष्या', b_hi: 'तुम्हारा यार', c_hi: 'अरे मित्र', d_hi: 'कोई पता नहीं',
    a_en: 'Your obedient student (Aapka Aagyakari Shishya)', b_en: 'Your buddy', c_en: 'Hey friend', d_en: 'No closing',
    ans: 'A',
    exp_hi: 'प्रधानाचार्य को लिखे पत्र में “आपका आज्ञाकारी शिष्य/शिष्या” और कक्षा व दिनांक लिखना अनिवार्य है।',
    exp_en: 'Formal school applications close politely with "Your obedient student", name, class, and date.',
  },

  // ======================= ENGLISH (20) =======================
  {
    ch: 38, sub: 'english',
    q_hi: '“Madam Rides the Bus” कहानी में वल्ली ने बस के किराये (आने-जाने) के लिए कितने पैसे बचाए थे?',
    q_en: 'In "Madam Rides the Bus", how much money did Valli save for the round-trip bus fare?',
    a_hi: '60 पैसे', b_hi: '30 पैसे', c_hi: '100 पैसे', d_hi: '25 पैसे',
    a_en: '60 paise', b_en: '30 paise', c_en: '100 paise', d_en: '25 paise',
    ans: 'A',
    exp_hi: 'एक तरफ का किराया 30 पैसे था, इसलिए आने-जाने के लिए वल्ली ने 60 पैसे बचाए थे।',
    exp_en: 'The one-way fare was 30 paise, so Valli saved 60 paise for both ways.',
  },
  {
    ch: 39, sub: 'english',
    q_hi: '“The Sermon at Benares” में गौतम बुद्ध ने कीसा गौतमी से किस घर से सरसों के दाने लाने को कहा था?',
    q_en: 'In "The Sermon at Benares", from which house did Buddha ask Kisa Gotami to bring mustard seeds?',
    a_hi: 'जहाँ किसी की मृत्यु न हुई हो', b_hi: 'जो सबसे अमीर हो', c_hi: 'जो सबसे बड़ा हो', d_hi: 'जो मंदिर के पास हो',
    a_en: 'Where no one had ever died', b_en: 'The richest house', c_en: 'The biggest house', d_en: 'Near the temple',
    ans: 'A',
    exp_hi: 'बुद्ध ने मृत्यु की सार्वभौमिक सच्चाई समझाने के लिए ऐसी शर्त रखी थी।',
    exp_en: 'Buddha asked for seeds from a home untouched by death to teach that loss is universal.',
  },
  {
    ch: 40, sub: 'english',
    q_hi: '“The Proposal” नाटक में लोमोव और नताल्या के झगड़े का पहला मुद्दा क्या था?',
    q_en: 'In "The Proposal", what was the first subject of quarrel between Lomov and Natalya?',
    a_hi: 'ऑक्सेन मीडोज़ (ज़मीन)', b_hi: 'एक कार', c_hi: 'एक घड़ी', d_hi: 'किताबों की दुकान',
    a_en: 'Oxen Meadows (land)', b_en: 'A car', c_en: 'A watch', d_en: 'A bookstore',
    ans: 'A',
    exp_hi: 'दोनों के बीच पहला विवाद ऑक्सेन मीडोज़ की मालिकी को लेकर हुआ और फिर कुत्तों पर।',
    exp_en: 'They first argued over ownership of Oxen Meadows, then later over their dogs.',
  },
  {
    ch: 42, sub: 'english',
    q_hi: '“Fire and Ice” कविता में रॉबर्ट फ्रॉस्ट के अनुसार “Ice” किस मानवीय भावना का प्रतीक है?',
    q_en: 'In Robert Frost’s poem "Fire and Ice", what human emotion does "Ice" symbolize?',
    a_hi: 'घृणा / नफ़रत (Hatred)', b_hi: 'दया (Kindness)', c_hi: 'हँसी (Laughter)', d_hi: 'आशा (Hope)',
    a_en: 'Hatred', b_en: 'Kindness', c_en: 'Laughter', d_en: 'Hope',
    ans: 'A',
    exp_hi: 'कविता में “Fire” तीव्र इच्छा (desire) और “Ice” घृणा (hatred) का प्रतीक है।',
    exp_en: '"Fire" represents unchecked desire, while "Ice" stands for cold hatred.',
  },
  {
    ch: 43, sub: 'english',
    q_hi: '“A Tiger in the Zoo” कविता में बाघ रात को किसकी आवाज़ सुनता है?',
    q_en: 'In "A Tiger in the Zoo", what last voice does the caged tiger hear at night?',
    a_hi: 'गश्त लगाने वाली कारों की (Patrolling cars)', b_hi: 'मोरों की', c_hi: 'बारिश की', d_hi: 'नदी की',
    a_en: 'Patrolling cars', b_en: 'Peacocks', c_en: 'Rain', d_en: 'A river',
    ans: 'A',
    exp_hi: 'रात में बाघ गश्त लगाती गाड़ियों की आवाज़ सुनकर चुपचाप चमकीले तारों को ताकता है।',
    exp_en: 'At night the tiger hears the sound of patrolling cars and stares silently at the stars.',
  },
  {
    ch: 44, sub: 'english',
    q_hi: '“How to Tell Wild Animals” कविता के अनुसार कौन-सा जानवर अपने शिकार को गले लगाकर (hug) पहचान कराता है?',
    q_en: 'In "How to Tell Wild Animals", which animal is humorously said to hug its prey very hard?',
    a_hi: 'भालू (Bear)', b_hi: 'खरगोश (Rabbit)', c_hi: 'हिरण (Deer)', d_hi: 'हाथी (Elephant)',
    a_en: 'Bear', b_en: 'Rabbit', c_en: 'Deer', d_en: 'Elephant',
    ans: 'A',
    exp_hi: 'कवयित्री कैरोलिन वेल्स ने मज़ाकिया ढंग से कहा है कि भालू कसकर गले लगाता है।',
    exp_en: 'Carolyn Wells playfully describes a bear giving a tight, fatal "bear hug".',
  },
  {
    ch: 45, sub: 'english',
    q_hi: '“The Ball Poem” में कवि लड़के को नई गेंद खरीदकर देने का प्रस्ताव क्यों नहीं रखता?',
    q_en: 'In "The Ball Poem", why does the poet not offer to buy the boy a new ball?',
    a_hi: 'ताकि वह नुकसान को सहना व ज़िम्मेदारी सीख सके', b_hi: 'क्योंकि दुकान बंद थी', c_hi: 'क्योंकि लड़का रो रहा था', d_hi: 'क्योंकि गेंद बहुत महँगी थी',
    a_en: 'So the boy learns to cope with loss and responsibility', b_en: 'Because shops were closed', c_en: 'Because he was crying', d_en: 'Because balls cost too much',
    ans: 'A',
    exp_hi: 'कवि चाहता है कि बच्चा जीवन में खोने के दर्द को स्वीकार कर आगे बढ़ना सीखे।',
    exp_en: 'The poet believes the boy must learn the epistemology of loss on his own.',
  },
  {
    ch: 47, sub: 'english',
    q_hi: '“The Trees” कविता में पेड़ कहाँ से निकलकर बाहर जंगल की ओर बढ़ रहे हैं?',
    q_en: 'In Adrienne Rich’s poem "The Trees", where are the trees moving out from?',
    a_hi: 'घर के अंदर से (Inside the house)', b_hi: 'समुद्र से', c_hi: 'रेगिस्तान से', d_hi: 'स्टेशन से',
    a_en: 'From inside the house', b_en: 'From the ocean', c_en: 'From a desert', d_en: 'From a station',
    ans: 'A',
    exp_hi: 'घर में कैद पेड़ रात में आज़ाद होकर पुनः जंगल की ओर लौट रहे हैं।',
    exp_en: 'The indoor trees break free at night to return to the empty forest.',
  },
  {
    ch: 48, sub: 'english',
    q_hi: '“Fog” कविता में कार्ल सैंडबर्ग ने कोहरे की तुलना किस जानवर से की है?',
    q_en: 'In Carl Sandburg’s poem "Fog", which animal is the fog compared to?',
    a_hi: 'बिल्ली (Cat)', b_hi: 'घोड़ा (Horse)', c_hi: 'कुत्ता (Dog)', d_hi: 'शेर (Lion)',
    a_en: 'Cat', b_en: 'Horse', c_en: 'Dog', d_en: 'Lion',
    ans: 'A',
    exp_hi: 'कोहरा छोटी बिल्ली की तरह चुपचाप आता है, बैठता है और आगे बढ़ जाता है।',
    exp_en: 'The fog arrives silently "on little cat feet", observes, and moves on.',
  },
  {
    ch: 49, sub: 'english',
    q_hi: '“The Tale of Custard the Dragon” में अंत में डाकू (Pirate) से सबको किसने बचाया?',
    q_en: 'In "The Tale of Custard the Dragon", who actually defeated the pirate?',
    a_hi: 'कस्टर्ड ड्रैगन (Custard)', b_hi: 'इंक बिल्ली', c_hi: 'ब्लिंक चूहा', d_hi: 'मस्टर्ड कुत्ता',
    a_en: 'Custard the dragon', b_en: 'Ink the kitten', c_en: 'Blink the mouse', d_en: 'Mustard the dog',
    ans: 'A',
    exp_hi: 'सभी बहादुर बनने का दावा करने वाले पालतू छिप गए और “डरपोक” कस्टर्ड ने सबको बचाया।',
    exp_en: 'While all boastful pets hid, seemingly timid Custard bravely fought and beat the pirate.',
  },
  {
    ch: 50, sub: 'english',
    q_hi: '“For Anne Gregory” कविता में बूढ़े धार्मिक व्यक्ति ने क्या कहा था?',
    q_en: 'In "For Anne Gregory", who alone can love a person for who they truly are?',
    a_hi: 'केवल ईश्वर (God)', b_hi: 'केवल राजा', c_hi: 'केवल दोस्त', d_hi: 'केवल कवि',
    a_en: 'Only God', b_en: 'Only kings', c_en: 'Only friends', d_en: 'Only poets',
    ans: 'A',
    exp_hi: 'कविता के अनुसार इंसान बाहरी रूप देखते हैं, पर केवल ईश्वर आंतरिक आत्मा से प्रेम करता है।',
    exp_en: 'The poem says only God loves people for their inner self rather than outward yellow hair.',
  },
  {
    ch: 52, sub: 'english',
    q_hi: '“The Thief’s Story” में चोर लड़के हरि सिंह ने पैसे क्यों लौटा दिए?',
    q_en: 'In "The Thief’s Story", why did Hari Singh return the stolen money to Anil?',
    a_hi: 'अनिल के विश्वास और पढ़ना सीखने की इच्छा के कारण', b_hi: 'पुलिस को देखकर', c_hi: 'पैसे नकली थे', d_hi: 'ट्रेन टूट गई थी',
    a_en: 'Because of Anil’s trust and his desire to get educated', b_en: 'He saw police', c_en: 'The notes were fake', d_en: 'The train broke',
    ans: 'A',
    exp_hi: 'हरि सिंह ने समझा कि शिक्षा चोरी से कहीं अधिक कीमती है और वह अनिल का भरोसा नहीं तोड़ना चाहता था।',
    exp_en: 'Hari realised education mattered more than theft and valued Anil’s kindness and trust.',
  },
  {
    ch: 53, sub: 'english',
    q_hi: '“The Midnight Visitor” में ऑसेबल ने किस झूठी कहानी से मैक्स को मात दी?',
    q_en: 'In "The Midnight Visitor", what imaginary thing did Ausable invent to outsmart Max?',
    a_hi: 'खिड़की के बाहर एक बालकनी (Balcony)', b_hi: 'एक गुप्त सुरंग', c_hi: 'बंदूक का डिब्बा', d_hi: 'टेलीफ़ोन कोड',
    a_en: 'A balcony outside the window', b_en: 'A secret tunnel', c_en: 'A gun box', d_en: 'A phone code',
    ans: 'A',
    exp_hi: 'बाहर कोई बालकनी नहीं थी; मैक्स घबराकर छलांग लगाने से नीचे गिर पड़ा।',
    exp_en: 'There was no balcony; Max stepped out believing Ausable’s story and fell.',
  },
  {
    ch: 54, sub: 'english',
    q_hi: '“A Question of Trust” में होरेस डैनबी साल में एक बार चोरी किसलिए करता था?',
    q_en: 'In "A Question of Trust", why did Horace Danby commit a robbery once every year?',
    a_hi: 'दुर्लभ व महँगी किताबें खरीदने के लिए', b_hi: 'गाड़ियाँ खरीदने के लिए', c_hi: 'विदेश यात्रा के लिए', d_hi: 'मकान बनवाने के लिए',
    a_en: 'To buy rare, expensive books', b_en: 'To buy cars', c_en: 'For foreign trips', d_en: 'To build a house',
    ans: 'A',
    exp_hi: 'होरेस को दुर्लभ किताबों का बहुत शौक था और वह उन्हीं के लिए साल में एक तिजोरी तोड़ता था।',
    exp_en: 'Horace loved rare books and stole once a year solely to fund his reading habit.',
  },
  {
    ch: 55, sub: 'english',
    q_hi: '“Footprints Without Feet” में ग्रिफिन किस वैज्ञानिक खोज के कारण अदृश्य हुआ था?',
    q_en: 'In "Footprints Without Feet", what did scientist Griffin discover?',
    a_hi: 'मानव शरीर को पारदर्शी/अदृश्य बनाने की दवा', b_hi: 'उड़ने वाला विमान', c_hi: 'टाइम मशीन', d_hi: 'सोने की खान',
    a_en: 'A rare drug that made the human body invisible', b_en: 'A flying plane', c_en: 'A time machine', d_en: 'A gold mine',
    ans: 'A',
    exp_hi: 'ग्रिफिन ने दुर्लभ दवा निगलकर अपना शरीर काँच जैसा पारदर्शी बना लिया था।',
    exp_en: 'Griffin swallowed rare drugs that rendered his body transparent like glass.',
  },
  {
    ch: 57, sub: 'english',
    q_hi: '“The Necklace” में मटिल्डा द्वारा खोया गया हार वास्तव में कितने फ्रैंक का था?',
    q_en: 'In "The Necklace", what was the real cost of Madame Forestier’s lost necklace?',
    a_hi: 'अधिकतम 500 फ्रैंक (नकली हार)', b_hi: '36,000 फ्रैंक', c_hi: '1,00,000 फ्रैंक', d_hi: '50,000 फ्रैंक',
    a_en: 'At most 500 francs (it was imitation)', b_en: '36,000 francs', c_en: '100,000 francs', d_en: '50,000 francs',
    ans: 'A',
    exp_hi: 'कहानी के अंत में पता चला कि नकली हार केवल 500 फ्रैंक का था, जिसके लिए उन्होंने 10 वर्ष बर्बाद कर दिए।',
    exp_en: 'The shocking twist reveals the necklace was fake and worth at most 500 francs.',
  },
  {
    ch: 58, sub: 'english',
    q_hi: '“Bholi” कहानी में भोली ने किस कारण अपनी शादी से साफ़ इंकार कर दिया?',
    q_en: 'In "Bholi", why did Bholi boldly refuse to marry Bishamber?',
    a_hi: 'क्योंकि उसने उसके पिता से दहेज में 5000 रुपये माँगे', b_hi: 'क्योंकि वह पढ़ना भूल गई थी', c_hi: 'क्योंकि गाँव दूर था', d_hi: 'क्योंकि उसके दोस्त नहीं आए थे',
    a_en: 'Because he greedily demanded 5,000 rupees as dowry', b_en: 'She forgot her studies', c_en: 'The village was far', d_en: 'Friends did not arrive',
    ans: 'A',
    exp_hi: 'शिक्षा से आत्मविश्वास पाकर भोली ने लालची दहेज माँगने वाले दूल्हे को ठुकरा दिया।',
    exp_en: 'Empowered by education, Bholi rejected the greedy groom demanding dowry.',
  },
  {
    ch: 59, sub: 'english',
    q_hi: '“The Book That Saved the Earth” में किस किताब ने पृथ्वी को मंगल ग्रह के आक्रमण से बचाया?',
    q_en: 'In "The Book That Saved the Earth", which book scared Think-Tank into calling off the invasion?',
    a_hi: 'Mother Goose (नर्सरी राइम्स की किताब)', b_hi: 'अंग्रेजी शब्दकोश', c_hi: 'इतिहास की किताब', d_hi: 'गणित गाइड',
    a_en: 'Mother Goose (book of nursery rhymes)', b_en: 'English dictionary', c_en: 'History book', d_en: 'Maths guide',
    ans: 'A',
    exp_hi: 'थिंग-टैंक ने “Humpty Dumpty” कविता का गलत अर्थ निकालकर डर के मारे आक्रमण रद्द कर दिया।',
    exp_en: 'Think-Tank misread the nursery rhymes in Mother Goose and panicked.',
  },
  {
    ch: 60, sub: 'english',
    q_hi: 'Unseen Passage (Reading Comprehension) हल करते समय उत्तर कहाँ से लिखने चाहिए?',
    q_en: 'While answering an Unseen Passage, where should your answers strictly come from?',
    a_hi: 'केवल दिए गए गद्यांश (Passage) के तथ्यों से', b_hi: 'अपनी मनगढ़ंत कहानी से', c_hi: 'दूसरे अध्याय से', d_hi: 'केवल शीर्षक से',
    a_en: 'Strictly from facts given in the passage', b_en: 'Invented stories', c_en: 'Another chapter', d_en: 'Only the title',
    ans: 'A',
    exp_hi: 'अपठित गद्यांश के उत्तर हमेशा संक्षिप्त, सटीक और गद्यांश पर आधारित होने चाहिए।',
    exp_en: 'Always base comprehension answers directly on the text without adding outside guesses.',
  },
  {
    ch: 61, sub: 'english',
    q_hi: 'प्रधानाचार्य को लिखे जाने वाले Leave Application का सही Salutation क्या होता है?',
    q_en: 'What is the proper salutation for a formal school Leave Application to the Principal?',
    a_hi: 'Respected Sir / Madam', b_hi: 'Dear Pal', c_hi: 'Hey Bro', d_hi: 'Hello Dude',
    a_en: 'Respected Sir / Madam', b_en: 'Dear Pal', c_en: 'Hey Bro', d_en: 'Hello Dude',
    ans: 'A',
    exp_hi: 'औपचारिक आवेदन-पत्र में सम्मानजनक अभिवादन (Respected Sir/Madam) लिखना ज़रूरी है।',
    exp_en: 'Formal school applications always use polite salutations like "Respected Sir / Madam".',
  },

  // ======================= MATHS (2) =======================
  {
    ch: 68, sub: 'maths',
    q_hi: 'यदि दो समरूप त्रिभुजों की संगत भुजाओं का अनुपात 2 : 3 है, तो उनके क्षेत्रफलों का अनुपात क्या होगा?',
    q_en: 'If the ratio of corresponding sides of two similar triangles is 2 : 3, what is the ratio of their areas?',
    a_hi: '4 : 9', b_hi: '2 : 3', c_hi: '8 : 27', d_hi: '3 : 2',
    a_en: '4 : 9', b_en: '2 : 3', c_en: '8 : 27', d_en: '3 : 2',
    ans: 'A',
    exp_hi: 'समरूप त्रिभुजों के क्षेत्रफलों का अनुपात भुजाओं के अनुपात के वर्ग के बराबर होता है: 2² : 3² = 4 : 9।',
    exp_en: 'Area ratio equals square of side ratio: 2² : 3² = 4 : 9.',
  },
  {
    ch: 72, sub: 'maths',
    q_hi: 'किसी वृत्त के एक बाह्य बिंदु से वृत्त पर अधिकतम कितनी स्पर्श रेखाएँ खींची जा सकती हैं?',
    q_en: 'How many tangents can be drawn to a circle from an external point?',
    a_hi: '2', b_hi: '1', c_hi: '3', d_hi: 'अनंत (Infinite)',
    a_en: '2', b_en: '1', c_en: '3', d_en: 'Infinite',
    ans: 'A',
    exp_hi: 'किसी बाह्य बिंदु से वृत्त पर ठीक दो स्पर्श रेखाएँ खींची जा सकती हैं और दोनों की लंबाई बराबर होती है।',
    exp_en: 'Exactly two tangents can be drawn from an outside point, and they are equal in length.',
  },

  // ======================= SCIENCE (2) =======================
  {
    ch: 77, sub: 'science',
    q_hi: 'अभिक्रिया CaCO₃ → CaO + CO₂ (ऊष्मा देने पर) किस प्रकार की रासायनिक अभिक्रिया है?',
    q_en: 'The reaction CaCO₃ → CaO + CO₂ (on heating) is which type of reaction?',
    a_hi: 'वियोजन (Decomposition)', b_hi: 'संयोजन (Combination)', c_hi: 'विस्थापन (Displacement)', d_hi: 'उदासीनीकरण (Neutralisation)',
    a_en: 'Decomposition reaction', b_en: 'Combination reaction', c_en: 'Displacement reaction', d_en: 'Neutralisation reaction',
    ans: 'A',
    exp_hi: 'एकल अभिकारक CaCO₃ ऊष्मा से टूटकर दो उत्पाद CaO और CO₂ बनाता है, इसलिए यह ऊष्मीय वियोजन है।',
    exp_en: 'One reactant breaks down on heating into two simpler products—thermal decomposition.',
  },
  {
    ch: 82, sub: 'science',
    q_hi: 'निम्न में से कौन-सा एक पादप हार्मोन (Plant hormone) है जो पौधों की लंबाई बढ़ाता है?',
    q_en: 'Which of the following is a plant hormone that promotes cell elongation and growth?',
    a_hi: 'ऑक्सिन (Auxin)', b_hi: 'इंसुलिन (Insulin)', c_hi: 'थायरॉक्सिन (Thyroxine)', d_hi: 'एड्रेनेलिन (Adrenaline)',
    a_en: 'Auxin', b_en: 'Insulin', c_en: 'Thyroxine', d_en: 'Adrenaline',
    ans: 'A',
    exp_hi: 'ऑक्सिन पादप हार्मोन है; बाकी तीनों जंतु हार्मोन हैं।',
    exp_en: 'Auxin is a plant growth hormone, while the other three are human/animal hormones.',
  },

  // ======================= SOCIAL SCIENCE (12) =======================
  {
    ch: 93, sub: 'social_science',
    q_hi: 'स्पिनिंग जेनी (Spinning Jenny) मशीन का आविष्कार किसने किया था?',
    q_en: 'Who invented the Spinning Jenny machine?',
    a_hi: 'जेम्स हरग्रीव्ज़ (James Hargreaves)', b_hi: 'जेम्स वॉट', c_hi: 'गुटेनबर्ग', d_hi: 'एडिसन',
    a_en: 'James Hargreaves', b_en: 'James Watt', c_en: 'Gutenberg', d_en: 'Edison',
    ans: 'A',
    exp_hi: 'जेम्स हरग्रीव्ज़ ने 1764 में स्पिनिंग जेनी बनाई जिससे कताई की गति कई गुना बढ़ गई।',
    exp_en: 'James Hargreaves invented the Spinning Jenny in 1764, speeding up yarn spinning.',
  },
  {
    ch: 94, sub: 'social_science',
    q_hi: '“गुलामगिरी” पुस्तक किस महान समाज सुधारक द्वारा लिखी गई थी?',
    q_en: 'Which social reformer wrote the famous book "Gulamgiri"?',
    a_hi: 'ज्योतिबा फुले (Jyotiba Phule)', b_hi: 'राजा राममोहन राय', c_hi: 'दादाभाई नौरोजी', d_hi: 'तिलक',
    a_en: 'Jyotiba Phule', b_en: 'Raja Ram Mohan Roy', c_en: 'Dadabhai Naoroji', d_en: 'Tilak',
    ans: 'A',
    exp_hi: 'ज्योतिबा फुले ने 1871 में जाति प्रथा के विरुद्ध “गुलामगिरी” लिखी थी।',
    exp_en: 'Jyotiba Phule authored "Gulamgiri" in 1871 against caste injustice.',
  },
  {
    ch: 96, sub: 'social_science',
    q_hi: 'भारत में “प्रोजेक्ट टाइगर” (Project Tiger) किस वर्ष शुरू किया गया था?',
    q_en: 'In which year was "Project Tiger" launched in India?',
    a_hi: '1973', b_hi: '1950', c_hi: '1991', d_hi: '2005',
    a_en: '1973', b_en: '1950', c_en: '1991', d_en: '2005',
    ans: 'A',
    exp_hi: 'बाघों के संरक्षण के लिए भारत सरकार ने 1973 में प्रोजेक्ट टाइगर आरंभ किया।',
    exp_en: 'Project Tiger was launched in 1973 to conserve India’s declining tiger population.',
  },
  {
    ch: 98, sub: 'social_science',
    q_hi: 'निम्न में से कौन-सी फसल एक खरीफ (Kharif) फसल है?',
    q_en: 'Which of the following is a Kharif crop in India?',
    a_hi: 'धान / चावल (Rice)', b_hi: 'गेहूँ (Wheat)', c_hi: 'चना (Gram)', d_hi: 'सरसों (Mustard)',
    a_en: 'Rice (Paddy)', b_en: 'Wheat', c_en: 'Gram', d_en: 'Mustard',
    ans: 'A',
    exp_hi: 'धान मानसून के आरंभ में बोई जाने वाली मुख्य खरीफ फसल है; गेहूँ, चना और सरसों रबी फसलें हैं।',
    exp_en: 'Rice is sown with the monsoon (Kharif), while wheat, gram, and mustard are Rabi crops.',
  },
  {
    ch: 100, sub: 'social_science',
    q_hi: 'चीनी उद्योग (Sugar industry) किस श्रेणी का उद्योग है?',
    q_en: 'The sugar industry belongs to which category of manufacturing?',
    a_hi: 'कृषि आधारित उद्योग (Agro-based)', b_hi: 'खनिज आधारित', c_hi: 'रसायन आधारित', d_hi: 'आईटी उद्योग',
    a_en: 'Agro-based industry', b_en: 'Mineral-based', c_en: 'Chemical-based', d_en: 'IT industry',
    ans: 'A',
    exp_hi: 'चीनी उद्योग कच्चे माल के रूप में गन्ना (कृषि उत्पाद) प्रयोग करता है।',
    exp_en: 'Sugar mills depend directly on sugarcane, making it an agro-based industry.',
  },
  {
    ch: 101, sub: 'social_science',
    q_hi: 'भारत में परिवहन का सबसे सस्ता माध्यम (भारी व स्थूल सामान के लिए) कौन-सा है?',
    q_en: 'Which is the cheapest mode of transport for heavy and bulky goods in India?',
    a_hi: 'जल परिवहन (Waterways)', b_hi: 'वायु परिवहन', c_hi: 'सड़क परिवहन', d_hi: 'रोपवे',
    a_en: 'Waterways', b_en: 'Airways', c_en: 'Roadways', d_en: 'Ropeway',
    ans: 'A',
    exp_hi: 'जलमार्ग कम ईंधन में भारी माल ले जाने के कारण सबसे सस्ता व पर्यावरण-अनुकूल साधन है।',
    exp_en: 'Waterways carry heavy cargo at the lowest fuel cost and are eco-friendly.',
  },
  {
    ch: 103, sub: 'social_science',
    q_hi: 'भारतीय संविधान में “शिक्षा” (Education) किस सूची का विषय है?',
    q_en: 'Under the Indian Constitution, "Education" falls in which list?',
    a_hi: 'समवर्ती सूची (Concurrent List)', b_hi: 'संघ सूची', c_hi: 'केवल राज्य सूची', d_hi: 'विदेश सूची',
    a_en: 'Concurrent List', b_en: 'Union List', c_en: 'Only State List', d_en: 'Foreign List',
    ans: 'A',
    exp_hi: 'समवर्ती सूची पर केंद्र और राज्य दोनों सरकारें कानून बना सकती हैं।',
    exp_en: 'Both Central and State governments can legislate on Concurrent List subjects like education.',
  },
  {
    ch: 105, sub: 'social_science',
    q_hi: 'भारत में राजनीतिक दलों को मान्यता और चुनाव चिह्न कौन प्रदान करता है?',
    q_en: 'Who recognises political parties and allots election symbols in India?',
    a_hi: 'भारत निर्वाचन आयोग (Election Commission)', b_hi: 'सर्वोच्च न्यायालय', c_hi: 'भारतीय रिज़र्व बैंक', d_hi: 'नीति आयोग',
    a_en: 'Election Commission of India', b_en: 'Supreme Court', c_en: 'Reserve Bank of India', d_en: 'NITI Aayog',
    ans: 'A',
    exp_hi: 'भारत निर्वाचन आयोग राष्ट्रीय व राज्य दलों को मान्यता व चुनाव चिह्न आवंटित करता है।',
    exp_en: 'The Election Commission regulates party recognition and assigns election symbols.',
  },
  {
    ch: 106, sub: 'social_science',
    q_hi: 'लोकतंत्र को तानाशाही से बेहतर मानने का सबसे बड़ा आधार क्या है?',
    q_en: 'What is the strongest reason democracy is preferred over dictatorship?',
    a_hi: 'उत्तरदायी सरकार व नागरिकों की गरिमा/समानता', b_hi: 'केवल एक व्यक्ति का आदेश', c_hi: 'चुनाव का न होना', d_hi: 'प्रेस पर पूर्ण रोक',
    a_en: 'Accountable government and citizen dignity/equality', b_en: 'One-person rule', c_en: 'No elections', d_en: 'Banned press',
    ans: 'A',
    exp_hi: 'लोकतंत्र जनता के प्रति जवाबदेह होता है और सभी नागरिकों को समान अधिकार देता है।',
    exp_en: 'Democracy ensures accountability, regular elections, and equal dignity for citizens.',
  },
  {
    ch: 108, sub: 'social_science',
    q_hi: 'बैंकिंग, परिवहन और शिक्षा किस आर्थिक क्षेत्रक (Sector) में आते हैं?',
    q_en: 'Banking, transport, and education belong to which economic sector?',
    a_hi: 'तृतीयक क्षेत्रक (Tertiary / Service Sector)', b_hi: 'प्राथमिक क्षेत्रक', c_hi: 'द्वितीयक क्षेत्रक', d_hi: 'खनन क्षेत्रक',
    a_en: 'Tertiary (Service) sector', b_en: 'Primary sector', c_en: 'Secondary sector', d_en: 'Mining sector',
    ans: 'A',
    exp_hi: 'ये सेवाएँ प्रदान करते हैं, इसलिए इन्हें तृतीयक या सेवा क्षेत्रक कहा जाता है।',
    exp_en: 'They provide essential services rather than goods, placing them in the tertiary sector.',
  },
  {
    ch: 110, sub: 'social_science',
    q_hi: 'एक से अधिक देशों में उत्पादन पर नियंत्रण रखने वाली कंपनियाँ क्या कहलाती हैं?',
    q_en: 'Companies that own or control production in more than one country are called:',
    a_hi: 'बहुराष्ट्रीय कंपनियाँ (MNCs)', b_hi: 'स्थानीय दुकानें', c_hi: 'सहकारी समिति', d_hi: 'ग्राम पंचायत',
    a_en: 'Multinational Corporations (MNCs)', b_en: 'Local shops', c_en: 'Cooperatives', d_en: 'Gram Panchayats',
    ans: 'A',
    exp_hi: 'MNCs कई देशों में फैक्ट्रियाँ व दफ़्तर लगाकर वैश्वीकरण को आगे बढ़ाती हैं।',
    exp_en: 'MNCs operate production and trade across borders, driving globalisation.',
  },
  {
    ch: 111, sub: 'social_science',
    q_hi: 'भारत में “राष्ट्रीय उपभोक्ता दिवस” कब मनाया जाता है?',
    q_en: 'When is "National Consumers Day" observed in India?',
    a_hi: '24 दिसम्बर', b_hi: '15 अगस्त', c_hi: '26 जनवरी', d_hi: '2 अक्टूबर',
    a_en: '24 December', b_en: '15 August', c_en: '26 January', d_en: '2 October',
    ans: 'A',
    exp_hi: 'उपभोक्ता संरक्षण अधिनियम 24 दिसम्बर 1986 को पारित हुआ था, इसलिए इसे राष्ट्रीय उपभोक्ता दिवस मनाया जाता है।',
    exp_en: 'The Consumer Protection Act (COPRA) was enacted on 24 December 1986.',
  },

  // ======================= DRAWING / ART (5) =======================
  {
    ch: 113, sub: 'drawing',
    q_hi: 'भारतीय पुष्प आलेखन में लयात्मकता (Rhythm) बढ़ाने के लिए किस प्रकार की रेखाएँ सबसे उपयुक्त मानी जाती हैं?',
    q_en: 'Which type of lines work best to create rhythm in Indian floral alekhan designs?',
    a_hi: 'कोमल वक्र (घुमावदार) रेखाएँ', b_hi: 'केवल कटी-फटी टूटी रेखाएँ', c_hi: 'केवल मोटी काली रेखाएँ', d_hi: 'तिरछी डॉटेड रेखाएँ',
    a_en: 'Graceful curved lines', b_en: 'Broken jagged lines', c_en: 'Only thick black bars', d_en: 'Random dotted lines',
    ans: 'A',
    exp_hi: 'वक्र और प्रवाहमय रेखाओं से कमल, गुलाब और पत्तियों का आलेखन सुंदर व संतुलित दिखता है।',
    exp_en: 'Smooth curved lines give flowers, stems, and leaves a balanced rhythmic flow.',
  },
  {
    ch: 114, sub: 'drawing',
    q_hi: 'साड़ी के किनारे या पर्दे की डिज़ाइन के लिए कौन-सा आलेखन सर्वाधिक उपयुक्त है?',
    q_en: 'Which style of design is best suited for saree borders and curtains?',
    a_hi: 'आवर्ती / सजावटी आलेखन (Repeating Decorative)', b_hi: 'केवल ज्यामितीय त्रिकोण', c_hi: 'केवल अक्षर लेखन', d_hi: 'ग्राफ़ चार्ट',
    a_en: 'Repeating decorative pattern', b_en: 'Single triangle', c_en: 'Only lettering', d_en: 'Bar chart',
    ans: 'A',
    exp_hi: 'एक ही सुंदर इकाई की संतुलित पुनरावृत्ति वस्त्र किनारों व अल्पना को आकर्षक बनाती है।',
    exp_en: 'Balanced repetition of a single motif fits borders, textiles, and alpana cleanly.',
  },
  {
    ch: 116, sub: 'drawing',
    q_hi: 'जल रंग (Watercolour) से चित्र बनाते समय हल्के से गहरे (Light to Dark) रंग लगाने का मुख्य लाभ क्या है?',
    q_en: 'What is the main advantage of painting light-to-dark in watercolours?',
    a_hi: 'पारदर्शिता व चमक (Highlights) सुरक्षित रहती है', b_hi: 'कागज़ फट जाता है', c_hi: 'रंग सूखते नहीं', d_hi: 'केवल काला रंग दिखता है',
    a_en: 'Transparency and bright highlights stay preserved', b_en: 'Paper tears faster', c_en: 'Paint never dries', d_en: 'Only black shows',
    ans: 'A',
    exp_hi: 'जल रंग पारदर्शी होते हैं; पहले हल्के रंग लगाने से सफ़ेद चमक और प्राकृतिक छटा बची रहती है।',
    exp_en: 'Because watercolours are transparent, layering light to dark keeps highlights crisp.',
  },
  {
    ch: 118, sub: 'drawing',
    q_hi: 'वृत्त के किसी बिंदु पर खींची गई स्पर्श रेखा उस बिंदु से जाने वाली त्रिज्या के साथ कितना कोण बनाती है?',
    q_en: 'What angle does a tangent to a circle make with the radius at the point of contact?',
    a_hi: '90° (समकोण)', b_hi: '45°', c_hi: '60°', d_hi: '180°',
    a_en: '90° (Right angle)', b_en: '45°', c_en: '60°', d_en: '180°',
    ans: 'A',
    exp_hi: 'प्राविधिक कला व ज्यामिति के अनुसार स्पर्श बिंदु पर त्रिज्या स्पर्श रेखा पर लम्ब (90°) होती है।',
    exp_en: 'A tangent is always perpendicular (90°) to the radius at the point of contact.',
  },
  {
    ch: 119, sub: 'drawing',
    q_hi: 'साधारण व विकर्ण मापनी में “निरूपक भिन्न” (R.F. / Representative Fraction) का सही सूत्र क्या है?',
    q_en: 'What is the correct formula for Representative Fraction (R.F.) in scale drawing?',
    a_hi: 'चित्र पर दूरी ÷ वास्तविक दूरी', b_hi: 'वास्तविक दूरी × चित्र पर दूरी', c_hi: 'केवल कागज़ की लंबाई', d_hi: 'वास्तविक दूरी + 100',
    a_en: 'Distance on drawing ÷ Actual distance', b_en: 'Actual × Drawing distance', c_en: 'Only paper length', d_en: 'Actual + 100',
    ans: 'A',
    exp_hi: 'R.F. में दोनों दूरियों को एक ही इकाई (जैसे सेमी) में बदलकर भाग दिया जाता है।',
    exp_en: 'R.F. divides drawing length by actual length using the same unit.',
  },
];

const countForChapter = db.prepare('SELECT COUNT(*) AS c FROM mcq_questions WHERE chapter_id = ?');
const dupCheck = db.prepare('SELECT id FROM mcq_questions WHERE chapter_id = ? AND question_hi = ?');

const insertStmt = db.prepare(`
  INSERT INTO mcq_questions (
    subject_id, chapter_id, content_label,
    question_hi, question_en,
    option_a_hi, option_b_hi, option_c_hi, option_d_hi,
    option_a_en, option_b_en, option_c_en, option_d_en,
    correct_option, explanation_hi, explanation_en,
    is_premium, is_mock_eligible, difficulty, published
  ) VALUES (
    @subject_id, @chapter_id, 'practice',
    @question_hi, @question_en,
    @option_a_hi, @option_b_hi, @option_c_hi, @option_d_hi,
    @option_a_en, @option_b_en, @option_c_en, @option_d_en,
    @correct_option, @explanation_hi, @explanation_en,
    0, 1, 'medium', 1
  )
`);

let inserted = 0;
let skipped = 0;

const LETTERS = ['A', 'B', 'C', 'D'];
const tx = db.transaction(() => {
  for (const m of MCQS_52) {
    const cnt = countForChapter.get(m.ch).c;
    const dup = dupCheck.get(m.ch, m.q_hi);
    if (dup || cnt >= 5) {
      skipped++;
      continue;
    }
    const optsHi = [m.a_hi, m.b_hi, m.c_hi, m.d_hi];
    const optsEn = [m.a_en, m.b_en, m.c_en, m.d_en];
    const targetIdx = m.ch % 4;
    const curIdx = LETTERS.indexOf(m.ans);
    if (curIdx >= 0 && curIdx !== targetIdx) {
      [optsHi[curIdx], optsHi[targetIdx]] = [optsHi[targetIdx], optsHi[curIdx]];
      [optsEn[curIdx], optsEn[targetIdx]] = [optsEn[targetIdx], optsEn[curIdx]];
    }
    insertStmt.run({
      subject_id: m.sub,
      chapter_id: m.ch,
      question_hi: m.q_hi,
      question_en: m.q_en,
      option_a_hi: optsHi[0],
      option_b_hi: optsHi[1],
      option_c_hi: optsHi[2],
      option_d_hi: optsHi[3],
      option_a_en: optsEn[0],
      option_b_en: optsEn[1],
      option_c_en: optsEn[2],
      option_d_en: optsEn[3],
      correct_option: LETTERS[targetIdx],
      explanation_hi: m.exp_hi,
      explanation_en: m.exp_en,
    });
    inserted++;
  }
});

tx();

const totalMcqs = db.prepare('SELECT COUNT(*) AS c FROM mcq_questions').get().c;
const under5 = db.prepare('SELECT COUNT(*) AS c FROM (SELECT c.id, COUNT(m.id) AS cnt FROM chapters c LEFT JOIN mcq_questions m ON m.chapter_id = c.id GROUP BY c.id HAVING cnt < 5)').get().c;
const dist = db.prepare('SELECT cnt, COUNT(*) AS chapters FROM (SELECT c.id, COUNT(m.id) AS cnt FROM chapters c LEFT JOIN mcq_questions m ON m.chapter_id = c.id GROUP BY c.id) GROUP BY cnt ORDER BY cnt').all();
const otherCounts = Object.fromEntries(
  ['subjects', 'chapters', 'study_materials', 'study_notes', 'cms_pdfs', 'pyq_questions', 'users', 'payment_settings'].map((t) => [
    t,
    db.prepare('SELECT COUNT(*) AS c FROM ' + t).get().c,
  ])
);

console.log(JSON.stringify({ inserted, skipped, totalMcqs, chaptersUnder5: under5, dist, otherCounts }));
db.close();
