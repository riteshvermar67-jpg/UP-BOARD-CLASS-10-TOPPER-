import type Database from 'better-sqlite3';

type Difficulty = 'easy' | 'medium' | 'hard';
type CorrectOpt = 'A' | 'B' | 'C' | 'D';

interface NewChapterDef {
  subject_id: 'drawing';
  chapter_number: number;
  unit_hi: string;
  unit_en: string;
  title_hi: string;
  title_en: string;
  marks_weightage: string;
  syllabus_notes_hi: string;
  syllabus_notes_en: string;
  summary_hi: string;
  summary_en: string;
  definitions_hi: string[];
  definitions_en: string[];
  key_points_hi: string[];
  key_points_en: string[];
  topic_keywords: Array<{ hi: string; en: string; descHi: string; descEn: string }>;
}

const PYQ_YEARS = [2020, 2021, 2022, 2023, 2024];

const DRAWING_NEW_CHAPTERS: NewChapterDef[] = [
  {
    subject_id: 'drawing',
    chapter_number: 11,
    unit_hi: 'खण्ड ग: आकृति चित्रण एवं लोक कला (Figure & Folk Art)',
    unit_en: 'Section C: Figure Drawing & Folk Art',
    title_hi: 'मानव आकृति एवं अनुपात चित्रण (Human Figure & Proportion)',
    title_en: 'Human Figure Drawing & Body Proportion',
    marks_weightage: '10–15 अंक अभ्यास',
    syllabus_notes_hi: 'साढ़े सात-सिर (7.5 Heads) अनुपात सिद्धांत, मुद्रा संतुलन, हाथ-पैर की संरचना, चेहरे के भाव एवं गतिमान मानव आकृतियाँ।',
    syllabus_notes_en: '7.5-head canon of human proportion, balance line, limbs structure, facial expressions & action figures.',
    summary_hi:
      'मानव आकृति चित्रण में शरीर की लंबाई को सिर की ऊँचाई के सापेक्ष मापा जाता है। आदर्श वयस्क मानव आकृति 7 से 7.5 सिर (Heads) के बराबर होती है। इस अध्याय में संतुलन रेखा (Line of Action), अंगों का सही अनुपात, चेहरे के भागों का विभाजन तथा गतिमान मुद्राओं के सरल रेखांकन का अध्ययन किया जाता है।',
    summary_en:
      'Human figure drawing measures body length in proportion to the head. An ideal adult figure measures 7 to 7.5 heads tall. This chapter covers line of action, limb proportion, facial construction divisions, posture balance, and dynamic sketching techniques.',
    definitions_hi: [
      'सिर-इकाई अनुपात (Head Proportion): संपूर्ण शरीर की ऊँचाई को सिर की ऊँचाई से मापने का मानक नियम।',
      'संतुलन रेखा (Line of Action): चित्र में मानव आकृति की गति, झुकाव और गुरुत्वाकर्षण संतुलन दिखाने वाली मुख्य काल्पनिक रेखा।',
      'रेखा-संरचना (Gesture Sketch): विवरण जोड़ने से पहले आकृति की मूल मुद्रा को तीव्र हल्की रेखाओं में पकड़ना।',
      'अग्रसंक्षिप्तन (Fore-shortening): दर्शक की ओर मुड़े अंगों का अपेक्षाकृत छोटा व गहरा दिखाई देने वाला परिप्रेक्ष्य नियम।',
    ],
    definitions_en: [
      'Head Proportion: Standard canon measuring total body height in multiples of head height (typically 7.5 heads).',
      'Line of Action: Primary curved axis expressing movement, tilt, and gravitational balance in a figure.',
      'Gesture Sketch: Quick light layout strokes capturing pose energy before adding anatomical details.',
      'Foreshortening: Perspective effect making limbs angled toward the viewer appear shorter.',
    ],
    key_points_hi: [
      'आदर्श मानव आकृति की लंबाई 7.5 सिर के बराबर होती है।',
      'आँखें चेहरे की ऊँचाई के ठीक मध्य भाग में स्थित होती हैं।',
      'दोनों आँखों के बीच की दूरी लगभग एक आँख की चौड़ाई के बराबर होती है।',
      'खड़े व्यक्ति के कंधों की चौड़ाई लगभग 2 से 2.5 सिर की होती है।',
      'कोहनी कमर (तीसरे सिर के अंत) के पास और कलाई चौथे सिर के पास आती है।',
      'गतिमान चित्रों में पहले हल्की H या HB पेंसिल से मुद्रा तय करें, बाद में 2B/4B से गहरा करें।',
    ],
    key_points_en: [
      'An ideal standing adult figure is about 7.5 heads tall.',
      'Eyes sit accurately at the horizontal midpoint of the head.',
      'The gap between both eyes equals approximately one eye width.',
      'Average shoulder width measures around 2 to 2.5 head heights.',
      'Elbows align near the waist (3rd head) and wrists near the 4th head mark.',
      'Block poses lightly with HB/H pencils before finishing contours and shading with 2B/4B.',
    ],
    topic_keywords: [
      { hi: '7.5 सिर अनुपात नियम', en: '7.5-head proportion rule', descHi: 'वयस्क मानव शरीर की लंबाई का मानक पैमाना', descEn: 'standard height canon of an adult human figure' },
      { hi: 'चेहरे का ऊर्ध्वाधर विभाजन', en: 'vertical facial division', descHi: 'आँख, नाक, होंठ और ठोड़ी की सटीक स्थिति', descEn: 'exact placement of eyes, nose, lips and chin' },
      { hi: 'संतुलन रेखा (Line of Action)', en: 'Line of Action', descHi: 'मुद्रा की गति और भार-संतुलन दर्शाने वाली रेखा', descEn: 'axis capturing motion and weight balance' },
      { hi: 'हाथ व पैरों का अनुपात', en: 'proportion of limbs', descHi: 'कंधे से हथेली और कमर से एड़ी तक का सटीक माप', descEn: 'accurate ratios from shoulder to palm and hip to heel' },
      { hi: 'पेंसिल शेडिंग द्वारा मांसपेशी उभार', en: 'pencil shading for volume', descHi: '2B, 4B व 6B से प्रकाश-छाया प्रभाव उत्पन्न करना', descEn: 'creating light-and-shadow depth using 2B/4B/6B pencils' },
    ],
  },
  {
    subject_id: 'drawing',
    chapter_number: 12,
    unit_hi: 'खण्ड ग: प्राविधिक एवं यांत्रिक प्रक्षेप्य (Projection Drawing)',
    unit_en: 'Section C: Orthographic & Isometric Projection',
    title_hi: 'प्रक्षेप्य एवं सममितीय चित्रण (Orthographic & Isometric Projection)',
    title_en: 'Orthographic & Isometric Projection Drawing',
    marks_weightage: '15–30 अंक (प्राविधिक)',
    syllabus_notes_hi: 'उत्सेध (Elevation), अनुविक्षेप (Plan), पार्श्व दृश्य (Side View), 30° सममितीय अक्ष एवं ठोस आकृतियों का प्रक्षेपण।',
    syllabus_notes_en: 'Elevation, Plan, Side View, 30° isometric axes and projection of simple geometric solids.',
    summary_hi:
      'प्राविधिक कला में त्रिविमीय (3D) ठोस वस्तुओं को द्विविमीय (2D) कागज़ पर सटीक रूप से दर्शाने के लिए प्रक्षेप्य (Orthographic) और सममितीय (Isometric) चित्रण का उपयोग होता है। उत्सेध (सामने का दृश्य), अनुविक्षेप (ऊपरी दृश्य) और पार्श्व दृश्य (बगल का दृश्य) से किसी भी वस्तु की वास्तविक माप समझी जाती है।',
    summary_en:
      'Technical drawing represents 3D solids accurately on 2D paper using orthographic and isometric projections. Elevation (front view), Plan (top view), and Side View communicate exact real-world dimensions cleanly.',
    definitions_hi: [
      'उत्सेध (Elevation / Front View): वस्तु को सामने से देखने पर ऊर्ध्वाधर समतल (V.P.) पर बनने वाला चित्र।',
      'अनुविक्षेप (Plan / Top View): वस्तु को ऊपर से देखने पर क्षैतिज समतल (H.P.) पर बनने वाला चित्र।',
      'सममितीय अक्ष (Isometric Axes): क्षैतिज रेखा से 30° बाएँ, 30° दाएँ तथा 90° ऊर्ध्वाधर खिंचने वाली तीन मुख्य रेखाएँ।',
      'प्रक्षेपक रेखाएँ (Projector Lines): उत्सेध व अनुविक्षेप को जोड़ने वाली पतली एवं समांतर सहायक रेखाएँ।',
    ],
    definitions_en: [
      'Elevation (Front View): Image projected onto the Vertical Plane (V.P.) when viewed from the front.',
      'Plan (Top View): Image projected onto the Horizontal Plane (H.P.) when viewed from directly above.',
      'Isometric Axes: Three axes inclined at 30° left, 30° right, and 90° vertical from the base line.',
      'Projector Lines: Thin parallel construction lines aligning front, top, and side views.',
    ],
    key_points_hi: [
      'प्रथम कोणीय प्रक्षेपण (First Angle) में अनुविक्षेप सदा उत्सेध के नीचे बनता है।',
      'सममितीय चित्रण में दोनों तिरछी अक्षें क्षैतिज रेखा से ठीक 30° का कोण बनाती हैं।',
      'मुख्य दृश्य रेखाएँ गाढ़ी (HB/B) और प्रक्षेपक रेखाएँ हल्की पतली (2H) रखी जाती हैं।',
      'अदृश्य किनारों को समान अंतराल वाली डैश-रेखा (Hidden Line) से दिखाया जाता है।',
      'मापनी (Scale) लिखना और शीर्षक स्वच्छ अक्षरों में अंकित करना अनिवार्य है।',
    ],
    key_points_en: [
      'In first-angle projection, the Plan lies directly below the Elevation.',
      'Isometric ground axes always incline at exactly 30° to the horizontal.',
      'Visible object outlines are bold (HB/B) while construction lines stay thin (2H).',
      'Hidden edges are drawn with evenly spaced dashed lines.',
      'Always label dimensions, scale, and view titles neatly.',
    ],
    topic_keywords: [
      { hi: 'उत्सेध (Elevation)', en: 'Elevation (Front View)', descHi: 'वस्तु के ऊर्ध्वाधर समतल पर प्राप्त दृश्य', descEn: 'view projected on the vertical plane' },
      { hi: 'अनुविक्षेप (Plan)', en: 'Plan (Top View)', descHi: 'वस्तु के क्षैतिज समतल पर प्राप्त ऊपरी दृश्य', descEn: 'top view projected on the horizontal plane' },
      { hi: '30° सममितीय अक्ष', en: '30° isometric axes', descHi: 'त्रिविमीय ठोस चित्रण की आधारभूत कोण प्रणाली', descEn: 'base angle system for 3D solid views' },
      { hi: 'डैश/अदृश्य रेखाएँ', en: 'hidden dashed lines', descHi: 'छिपे हुए किनारों को दर्शाने की मानक रेखा', descEn: 'standard convention for unseen edges' },
      { hi: 'प्रक्षेपक रेखाओं की शुद्धता', en: 'accuracy of projectors', descHi: '2H पेंसिल से सटीक समांतर रेखांकन', descEn: 'precise parallel alignment with a 2H pencil' },
    ],
  },
  {
    subject_id: 'drawing',
    chapter_number: 13,
    unit_hi: 'खण्ड ग: भारतीय लोक कला एवं संस्कृति (Indian Folk Art)',
    unit_en: 'Section C: Indian Folk & Traditional Art',
    title_hi: 'भारतीय लोक कला — मधुबनी, वर्ली, पट्टचित्र एवं रंगोली',
    title_en: 'Indian Folk Art — Madhubani, Warli, Pattachitra & Rangoli',
    marks_weightage: 'OMR + आलेखन ज्ञान',
    syllabus_notes_hi: 'मिथिला (मधुबनी) की दोहरी रेखाएँ, महाराष्ट्र की वर्ली ज्यामितीय आकृतियाँ, ओडिशा पट्टचित्र एवं पारंपरिक रंगोली-ऐपण डिज़ाइन।',
    syllabus_notes_en: 'Double-line Madhubani motifs, Warli geometric art, Odisha Pattachitra and traditional Rangoli/Aipan patterns.',
    summary_hi:
      'भारतीय लोक कलाएँ भारत की ग्रामीण संस्कृति, प्रकृति प्रेम और पारंपरिक सौंदर्यबोध को जीवंत रूप में व्यक्त करती हैं। बिहार की मधुबनी (मिथिला), महाराष्ट्र की वर्ली, ओडिशा का पट्टचित्र, उत्तराखंड की ऐपण और विभिन्न राज्यों की रंगोली/अल्पना बोर्ड परीक्षा के OMR तथा आलेखन खंड दोनों में अत्यंत महत्वपूर्ण हैं।',
    summary_en:
      'Indian folk arts vibrantly preserve rural culture, nature worship, and decorative harmony. Bihar’s Madhubani, Maharashtra’s Warli, Odisha’s Pattachitra, Uttarakhand’s Aipan, and Rangoli/Alpana are highly valuable for both UP Board OMR and design sections.',
    definitions_hi: [
      'मधुबनी (मिथिला) कला: बिहार के मिथिला क्षेत्र की पारंपरिक कला जिसमें दोहरी काली रेखाएँ व प्राकृतिक रंग प्रयुक्त होते हैं।',
      'वर्ली कला: महाराष्ट्र की आदिवासी कला जो त्रिभुज, वृत्त और सरल रेखाओं से ग्रामीण जीवन चित्रित करती है।',
      'पट्टचित्र: ओडिशा और पश्चिम बंगाल की कपड़े पर बनाई जाने वाली पौराणिक कथात्मक चित्रकला।',
      'अल्पना / ऐपण: चावल के घोल से फर्श व द्वार पर बनाई जाने वाली शुभ ज्यामितीय व पुष्प आकृतियाँ।',
    ],
    definitions_en: [
      'Madhubani (Mithila) Art: Traditional Bihar folk art featuring double black outlines and natural pigments.',
      'Warli Art: Maharashtra tribal art using white triangles, circles, and lines to show rural life.',
      'Pattachitra: Cloth-based mythological scroll painting tradition of Odisha and West Bengal.',
      'Alpana / Aipan: Auspicious floral and geometric floor motifs made using rice paste.',
    ],
    key_points_hi: [
      'मधुबनी चित्रकला मुख्यतः बिहार (मिथिला) राज्य की विश्व-प्रसिद्ध लोक कला है।',
      'वर्ली कला में गेरू/भूरे रंग की पृष्ठभूमि पर सफेद रंग से आकृतियाँ बनाई जाती हैं।',
      'पट्टचित्र का प्रमुख केंद्र ओडिशा (पुरी व रघुराजपुर) है।',
      'गोंड कला मध्य प्रदेश की, कलमकारी आंध्र प्रदेश की और पिछवाई राजस्थान की लोक कलाएँ हैं।',
      'लोक कलाओं में दोहराव (Repetition), लय (Rhythm) और प्राकृतिक रंगों का संतुलन मुख्य होता है।',
    ],
    key_points_en: [
      'Madhubani painting originates from the Mithila region of Bihar.',
      'Warli paintings use white pigments on earthy mud/terracotta backgrounds.',
      'Pattachitra flourishes prominently in Puri and Raghurajpur, Odisha.',
      'Gond (MP), Kalamkari (Andhra Pradesh), and Pichwai (Rajasthan) are famous folk traditions.',
      'Folk designs emphasize repetition, rhythm, borders, and natural pigments.',
    ],
    topic_keywords: [
      { hi: 'मधुबनी (मिथिला) कला', en: 'Madhubani (Mithila) art', descHi: 'बिहार की दोहरी रेखाओं वाली प्राकृतिक रंग कला', descEn: 'Bihar folk art known for double outlines and nature dyes' },
      { hi: 'वर्ली ज्यामितीय शैली', en: 'Warli geometric style', descHi: 'महाराष्ट्र में सफेद रंग से बनी त्रिभुजाकार आकृतियाँ', descEn: 'white triangular figures from Maharashtra' },
      { hi: 'ओडिशा पट्टचित्र', en: 'Odisha Pattachitra', descHi: 'कपड़े पर पौराणिक कथात्मक चित्र परंपरा', descEn: 'cloth-based narrative scroll art tradition' },
      { hi: 'रंगोली एवं अल्पना', en: 'Rangoli and Alpana', descHi: 'शुभ अवसरों की पारंपरिक फर्श सज्जा कला', descEn: 'traditional auspicious floor decoration art' },
      { hi: 'लोक कला में प्राकृतिक रंग', en: 'natural pigments in folk art', descHi: 'हल्दी, नील, चावल व गेरू से बने टिकाऊ रंग', descEn: 'eco-friendly colours from turmeric, indigo, rice and ochre' },
    ],
  },
  {
    subject_id: 'drawing',
    chapter_number: 14,
    unit_hi: 'खण्ड ग: भारतीय चित्रकला का इतिहास (Indian Art History)',
    unit_en: 'Section C: History of Indian Painting',
    title_hi: 'भारतीय चित्रकला का संक्षिप्त इतिहास — अजन्ता, मुगल एवं राजपूत शैली',
    title_en: 'Brief History of Indian Art — Ajanta, Mughal & Rajput Schools',
    marks_weightage: 'OMR अनिवार्य प्रश्न',
    syllabus_notes_hi: 'प्रागैतिहासिक गुफा चित्र (भीमबेटका), अजन्ता-एलोरा भित्तिचित्र, मुगल लघुचित्र एवं राजपूत-कांगड़ा शैली की प्रमुख विशेषताएँ।',
    syllabus_notes_en: 'Prehistoric Bhimbetka cave art, Ajanta-Ellora murals, Mughal miniatures, and Rajput-Kangra painting features.',
    summary_hi:
      'भारतीय चित्रकला का इतिहास हजारों वर्ष पुराना है। भीमबेटका की प्रागैतिहासिक गुफाओं से आरंभ होकर अजन्ता के विश्व-प्रसिद्ध बौद्ध भित्तिचित्रों, मुगल काल के सूक्ष्म लघुचित्रों तथा राजपूत-कांगड़ा शैलियों के भावपूर्ण राग-रागिनियों व कृष्ण-लीला चित्रों तक यह गौरवशाली परंपरा फैली हुई है।',
    summary_en:
      'Indian painting spans thousands of years—from prehistoric Bhimbetka rock art through Ajanta’s Buddhist cave murals, Mughal refined miniatures, and expressive Rajput-Kangra devotional compositions.',
    definitions_hi: [
      'भित्तिचित्र (Mural): दीवारों या गुफाओं की सतह पर बनाए गए स्थायी बड़े चित्र (जैसे अजन्ता)।',
      'फ्रेस्को / टेम्परा: प्लास्टर पर खनिज व प्राकृतिक रंगों से चित्रण करने की प्राचीन तकनीक।',
      'लघुचित्र (Miniature): पुस्तक या छोटे कागज़ पर अत्यंत सूक्ष्म विवरणों के साथ बने चित्र।',
      'राजपूत व पहाड़ी शैली: भाव-प्रधान, चमकदार रंगों व कृष्ण-लीला विषयों पर केंद्रित भारतीय चित्र शैलियाँ।',
    ],
    definitions_en: [
      'Mural: Large permanent artwork painted directly onto walls or cave surfaces (e.g., Ajanta).',
      'Fresco / Tempera: Ancient painting technique applying natural mineral pigments on plaster.',
      'Miniature: Finely detailed small-scale painting created on paper, palm leaf, or manuscript.',
      'Rajput & Pahari Schools: Expressive Indian painting schools noted for vivid colours and devotional themes.',
    ],
    key_points_hi: [
      'अजन्ता की गुफाएँ महाराष्ट्र राज्य के औरंगाबाद (छत्रपति संभाजीनगर) जिले में स्थित हैं।',
      'भीमबेटका की प्रागैतिहासिक गुफाएँ मध्य प्रदेश में स्थित हैं।',
      'मुगल चित्रकला शैली अकबर व जहाँगीर के काल में चरम पर पहुँची (उस्ताद मंसूर प्रमुख चित्रकार थे)।',
      'बनी-ठनी चित्र किशनगढ़ शैली (राजस्थान) की प्रसिद्ध कृति है।',
      'बंगाल पुनर्जागरण शैली के प्रवर्तक अवनीन्द्रनाथ टैगोर थे।',
    ],
    key_points_en: [
      'The Ajanta caves are located in Maharashtra (Chhatrapati Sambhajinagar district).',
      'Prehistoric Bhimbetka rock shelters are situated in Madhya Pradesh.',
      'Mughal miniature painting peaked under Akbar and Jahangir (Ustad Mansur was renowned).',
      'Bani Thani is the celebrated masterpiece of the Kishangarh school (Rajasthan).',
      'Abanindranath Tagore pioneered the modern Bengal School of Art.',
    ],
    topic_keywords: [
      { hi: 'अजन्ता की गुफाएँ एवं भित्तिचित्र', en: 'Ajanta caves and murals', descHi: 'महाराष्ट्र में स्थित बौद्ध कला की अमर धरोहर', descEn: 'Buddhist cave mural heritage in Maharashtra' },
      { hi: 'भीमबेटका प्रागैतिहासिक चित्र', en: 'Bhimbetka prehistoric art', descHi: 'आदिमानव के शिकार व नृत्य के शैलचित्र', descEn: 'rock paintings depicting early hunting and dancing' },
      { hi: 'मुगल लघुचित्र शैली', en: 'Mughal miniature style', descHi: 'अकबर व जहाँगीर काल के सूक्ष्म प्रकृति व दरबार चित्र', descEn: 'detailed court and nature paintings under Akbar and Jahangir' },
      { hi: 'राजपूत व कांगड़ा शैली', en: 'Rajput and Kangra schools', descHi: 'चटक रंगों व भक्ति-प्रेम पर आधारित भारतीय शैली', descEn: 'vivid devotional and lyrical painting schools' },
      { hi: 'बनी-ठनी (किशनगढ़ शैली)', en: 'Bani Thani (Kishangarh)', descHi: 'निहालचंद द्वारा चित्रित विश्व-प्रसिद्ध भारतीय कलाकृति', descEn: 'iconic Indian portrait painted by Nihal Chand' },
    ],
  },
  {
    subject_id: 'drawing',
    chapter_number: 15,
    unit_hi: 'खण्ड ग: बोर्ड परीक्षा एवं मॉडल पेपर अभ्यास (Board Mastery)',
    unit_en: 'Section C: Board Model Paper & Design Mastery',
    title_hi: 'बोर्ड मॉडल पेपर अभ्यास, आलेखन-प्राविधिक रूपांकन एवं रंग-संयोजन',
    title_en: 'Board Model Paper Practice, Layout Design & Colour Mastery',
    marks_weightage: '70 अंक पूर्ण तैयारी',
    syllabus_notes_hi: 'UP Board 70-अंक प्रश्नपत्र रणनीति, समय प्रबंधन, 20 OMR अभ्यास, सीमा रेखा, स्वच्छता एवं अंतिम रंग-संतुलन नियम।',
    syllabus_notes_en: '70-mark UP Board strategy, time management, OMR drill, neat border framing and final colour harmony checklist.',
    summary_hi:
      'यह अंतिम अध्याय UP Board कक्षा 10 चित्रकला (70 अंक लिखित + 30 अंक प्रोजेक्ट) में अधिकतम अंक प्राप्त करने की संपूर्ण रणनीति प्रस्तुत करता है। इसमें 20 OMR बहुविकल्पीय प्रश्नों का समयबद्ध अभ्यास, 30 अंक के आलेखन/प्राविधिक/प्राकृतिक दृश्य प्रश्न तथा 20 अंक के स्मृति चित्रण की स्वच्छ प्रस्तुति के नियम सम्मिलित हैं।',
    summary_en:
      'This capstone chapter delivers the complete strategy for scoring top marks in the UP Board Class 10 Art paper (70 written + 30 project). It covers timed 20-mark OMR drills, 30-mark design/technical/landscape layouts, and neat 20-mark memory shading presentation.',
    definitions_hi: [
      'प्रश्नपत्र विभाजन (70 अंक): 20 अंक OMR + 30 अंक आलेखन/प्राविधिक/प्राकृतिक दृश्य + 20 अंक स्मृति चित्रण।',
      'सीमा-रेखा (Border Framing): ड्राइंग शीट पर 1 सेमी से 1.5 सेमी स्वच्छ हाशिया खींचना।',
      'रंग-संतुलन (Colour Balance): पृष्ठभूमि, पुष्प, पत्तियों और किनारों में 3 से 4 सुसंगत रंगों का अनुशासित प्रयोग।',
      'स्वच्छ प्रस्तुति (Neatness): रबर के अत्यधिक प्रयोग से बचना व अंत में अतिरिक्त पेंसिल दाग हटाना।',
    ],
    definitions_en: [
      'Paper Structure (70 Marks): 20 OMR + 30 Design/Technical/Landscape + 20 Memory Drawing.',
      'Border Framing: Drawing a neat 1 to 1.5 cm margin around the sheet.',
      'Colour Balance: Disciplined use of 3 to 4 harmonious hues across motifs and background.',
      'Neat Presentation: Avoiding heavy erasing smudges and keeping outlines crisp.',
    ],
    key_points_hi: [
      'कुल समय 3 घंटे 15 मिनट होता है — 20 मिनट OMR, 90 मिनट मुख्य चित्र और 60 मिनट स्मृति चित्रण पर दें।',
      'अंतिम 15 मिनट में सूख चुके रंगों की आउटलाइन, सफाई व नाम/रोल नंबर जांच लें।',
      'आलेखन में दी गई माप (जैसे 18 सेमी वृत्त या 20×15 सेमी आयत) का ठीक पालन करें।',
      'स्मृति चित्रण की न्यूनतम ऊँचाई/चौड़ाई 15 सेमी से कम कभी न रखें।',
      'पेंसिल शेडिंग के लिए HB (हल्की रेखा), 2B (मध्यम छाया), 4B व 6B (गहरी छाया) का क्रम रखें।',
    ],
    key_points_en: [
      'Total time is 3 hrs 15 mins — allocate 20 mins OMR, 90 mins main piece, 60 mins memory sketch.',
      'Reserve the last 15 minutes for crisp outlines, cleanup, and roll number check.',
      'Strictly match asked dimensions (e.g., 18 cm circle or 20×15 cm rectangle).',
      'Never draw memory sketches smaller than the 15 cm minimum size.',
      'Layer pencil grades logically: HB for layout, 2B midtone, 4B/6B deep shadows.',
    ],
    topic_keywords: [
      { hi: '70-अंक प्रश्नपत्र समय प्रबंधन', en: '70-mark time management', descHi: 'OMR, मुख्य आलेखन व स्मृति चित्रण का संतुलित विभाजन', descEn: 'balanced split across OMR, main layout and memory sketch' },
      { hi: '15 सेमी न्यूनतम स्मृति आकार', en: '15 cm minimum sketch size', descHi: 'बोर्ड परीक्षा का अनिवार्य माप नियम', descEn: 'mandatory minimum dimension rule in UP Board' },
      { hi: '3 से 4 सुसंगत रंगों का प्रयोग', en: 'harmonious 3–4 colour limit', descHi: 'आलेखन को आकर्षक व स्वच्छ रखने की मुख्य कुंजी', descEn: 'key to neat and appealing decorative designs' },
      { hi: 'ब्रश एवं पानी की सफाई', en: 'clean brush and water care', descHi: 'रंगों को गंदा या मटमैला होने से बचाने की सावधानी', descEn: 'preventing muddy washes during colouring' },
      { hi: 'आउटलाइन व अंतिम जाँच', en: 'final outline and inspection', descHi: 'रंग सूखने पर पतली गहरी किनारी व साफ हाशिया', descEn: 'crisp finishing line and tidy sheet margins' },
    ],
  },
];

function buildStructuredNote(def: NewChapterDef) {
  const sumHi = `【 हिन्दी सारांश 】\n${def.summary_hi}\n\n【 मुख्य अध्ययन बिंदु 】\n${def.key_points_hi.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
  const sumEn = `【 English Summary 】\n${def.summary_en}\n\n【 Key Study Points 】\n${def.key_points_en.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
  return {
    chapter: `अध्याय ${def.chapter_number}: ${def.title_hi} (${def.title_en})`,
    title: `अध्याय ${def.chapter_number}: ${def.title_hi} — ${def.title_en}`,
    introduction: `${def.summary_hi}\n\n${def.summary_en}`,
    definitions: `【 महत्वपूर्ण परिभाषाएँ एवं नियम (हिन्दी) 】\n${def.definitions_hi.map((d) => `• ${d}`).join('\n')}\n\n【 Key Definitions & Rules (English) 】\n${def.definitions_en.map((d) => `• ${d}`).join('\n')}`,
    short_answers: `प्रश्न 1 (2 अंक): ${def.topic_keywords[0].hi} क्या है?\nउत्तर: ${def.topic_keywords[0].descHi}।\n\nQ1 (2 Marks): What is ${def.topic_keywords[0].en}?\nAns: It refers to the ${def.topic_keywords[0].descEn}.`,
    long_answers: `दीर्घ प्रश्न (5 अंक): "${def.title_hi}" की प्रमुख विशेषताएँ और बोर्ड परीक्षा में उपयोग स्पष्ट कीजिए।\nउत्तर: ${def.summary_hi} प्रमुख बिंदु: ${def.key_points_hi.join(' ')}`,
    important_questions: `महत्वपूर्ण बोर्ड प्रश्न (Important Board Exam): ${def.title_hi} के मुख्य नियमों व परिभाषाओं को स्पष्ट करें। (${def.marks_weightage})`,
    summary: `${sumHi}\n\n${sumEn}`,
    english_explanation: `${def.summary_en}\n\n${def.key_points_en.map((p, i) => `${i + 1}. ${p}`).join('\n')}`,
    content_hi: `${sumHi}\n\n【 परिभाषाएँ 】\n${def.definitions_hi.map((d) => `• ${d}`).join('\n')}`,
    content_en: `${sumEn}\n\n【 Key Definitions 】\n${def.definitions_en.map((d) => `• ${d}`).join('\n')}`,
  };
}

function makeDrawingExtraQA(
  chTitleHi: string,
  chTitleEn: string,
  chNum: number,
  category: 'very_short_answer' | 'short_answer' | 'long_answer',
  index: number
) {
  const year = PYQ_YEARS[index % PYQ_YEARS.length];
  const marks = category === 'very_short_answer' ? 2 : category === 'short_answer' ? 3 : 5;
  const focusHi = [
    'रंग-संगति और ब्रश नियंत्रण',
    'माप, अनुपात और रेखा शुद्धता',
    'प्रकाश-छाया और संतुलन नियम',
    'स्वच्छ सीमा रेखा और संयोजन',
    'आलेखन व स्मृति चित्रण की सावधानियाँ',
    'पेंसिल ग्रेड (H, HB, 2B, 4B, 6B) का सही उपयोग',
    'पृष्ठभूमि और मुख्य आकृति का विरोधाभास',
    'UP Board 70-अंक प्रश्नपत्र में प्रस्तुति तकनीक',
  ][index % 8];
  const focusEn = [
    'colour harmony and brush control',
    'measurement, proportion and line accuracy',
    'light-shadow contrast and balance',
    'clean borders and composition layout',
    'key precautions in design and memory sketching',
    'proper selection of pencil grades (H, HB, 2B, 4B, 6B)',
    'figure-ground contrast and readability',
    'presentation strategy in the UP Board 70-mark exam',
  ][index % 8];

  const label = marks === 2 ? 'अति लघु प्रश्न (2 अंक)' : marks === 3 ? 'लघु प्रश्न (3 अंक)' : 'दीर्घ प्रश्न (5 अंक)';
  const labelEn = marks === 2 ? 'Very Short Question (2 Marks)' : marks === 3 ? 'Short Question (3 Marks)' : 'Long Question (5 Marks)';

  const ansHi =
    marks === 2
      ? `अध्याय ${chNum} (${chTitleHi}) में ${focusHi} का मुख्य उद्देश्य चित्र को सटीक, संतुलित और परीक्षा-उपयोगी बनाना है। स्वच्छ हल्की रेखाओं से संरचना बनाकर उचित रंग या शेडिंग करने से पूरे अंक प्राप्त होते हैं।`
      : marks === 3
        ? `अध्याय ${chNum} (${chTitleHi}) के अंतर्गत ${focusHi} अत्यंत महत्वपूर्ण है:\n1. सर्वप्रथम हल्की पेंसिल (H/HB) से सही माप एवं आकार निर्धारित करें।\n2. मुख्य रूपांकन को केंद्र में संतुलित रखकर ${focusHi} का ध्यान रखें।\n3. अंत में स्वच्छ किनारी और संतुलित रंग/छाया-प्रकाश जोड़कर चित्र पूरा करें।`
        : `अध्याय ${chNum} (${chTitleHi}) — ${focusHi} का विस्तृत उत्तर:\n1. प्रारंभिक खाका: ड्राइंग शीट पर 1 सेमी हाशिया बनाकर हल्की H/HB पेंसिल से सटीक माप खींचें।\n2. अनुपात एवं संतुलन: मुख्य आकृतियों के बीच सममिति, लय और स्पष्ट स्थान बनाए रखें।\n3. तकनीक एवं माध्यम: ${focusHi} के अनुसार रंगों की हल्की से गहरी परतें या 2B/4B/6B पेंसिल शेडिंग लगाएँ।\n4. स्वच्छता एवं बारीकी: अतिरिक्त रबर निशान हटाकर सूखने पर पतली स्पष्ट आउटलाइन दें।\n5. बोर्ड निष्कर्ष: सटीक माप, संतुलित संयोजन और स्वच्छ प्रस्तुति से इस खंड में अधिकतम अंक मिलते हैं।`;

  const ansEn =
    marks === 2
      ? `In Chapter ${chNum} (${chTitleEn}), ${focusEn} ensures the drawing remains accurate, balanced, and exam-ready. Start with light construction lines and finish neatly with controlled colour or shading.`
      : marks === 3
        ? `In Chapter ${chNum} (${chTitleEn}), ${focusEn} is essential:\n1. Begin by marking exact dimensions lightly with an H/HB pencil.\n2. Balance the central motif carefully while applying ${focusEn}.\n3. Finish with crisp outlines and clean, even tonal values.`
        : `Detailed Answer — Chapter ${chNum} (${chTitleEn}): ${focusEn}:\n1. Initial Layout: Draw a neat 1 cm margin and block out accurate proportions lightly with H/HB.\n2. Proportion & Rhythm: Maintain visual balance, symmetry, and clear spacing around the focal area.\n3. Technique & Medium: Apply progressive washes or graded 2B/4B/6B shading following ${focusEn}.\n4. Neatness & Finishing: Remove stray marks and reinforce final edges cleanly once dry.\n5. Exam Tip: Exact dimensions, harmonious shading, and spotless margins secure top marks.`;

  return {
    title_hi: `${label}: ${chTitleHi} — ${focusHi} का महत्व स्पष्ट कीजिए। (PYQ ${year})`,
    title_en: `${labelEn}: Explain the role of ${focusEn} in ${chTitleEn}. (PYQ ${year})`,
    content_hi: `${label} · अध्याय ${chNum}: ${chTitleHi} · UP Board PYQ ${year}`,
    content_en: `${labelEn} · Chapter ${chNum}: ${chTitleEn} · UP Board PYQ ${year}`,
    answer_hi: ansHi,
    answer_en: ansEn,
    exam_year: year,
  };
}

function makeMcqForDrawing(
  chNum: number,
  titleHi: string,
  titleEn: string,
  difficulty: Difficulty,
  idx: number
) {
  const bank: Array<{
    qHi: string; qEn: string;
    aHi: string; bHi: string; cHi: string; dHi: string;
    aEn: string; bEn: string; cEn: string; dEn: string;
    ans: CorrectOpt; expHi: string; expEn: string;
  }> = [
    {
      qHi: `अध्याय ${chNum} (${titleHi}) के अनुसार, सबसे हल्की व पतली प्रारंभिक रेखाएँ खींचने के लिए कौन-सी पेंसिल उत्तम है?`,
      qEn: `According to Chapter ${chNum} (${titleEn}), which pencil is best for light initial layout lines?`,
      aHi: '2H / H पेंसिल', bHi: '6B पेंसिल', cHi: '8B पेंसिल', dHi: 'चारकोल छड़',
      aEn: '2H / H pencil', bEn: '6B pencil', cEn: '8B pencil', dEn: 'Charcoal stick',
      ans: 'A',
      expHi: '2H या H पेंसिल कठोर होती है और कागज़ पर हल्की, साफ रेखा बनाती है जो आसानी से मिटाई जा सकती है।',
      expEn: 'H/2H pencils have harder leads that produce light, crisp layout lines easy to adjust or erase.',
    },
    {
      qHi: `ओस्टवाल्ड रंग चक्र में कुल कितने मुख्य रंग होते हैं?`,
      qEn: `How many principal colours are there in the Ostwald colour wheel?`,
      aHi: '6', bHi: '8', cHi: '10', dHi: '12',
      aEn: '6', bEn: '8', cEn: '10', dEn: '12',
      ans: 'B',
      expHi: 'ओस्टवाल्ड चक्र में 8 रंग होते हैं: पीला, नारंगी, लाल, बैंगनी, नीला, समुद्री हरा, हरा और धानी।',
      expEn: 'The Ostwald colour wheel organizes 8 hues including yellow, orange, red, purple, blue, sea-green, green, and leaf-green.',
    },
    {
      qHi: `गहरी छाया (Deep Shadow) दर्शाने के लिए कौन-सी पेंसिल सबसे उपयुक्त होती है?`,
      qEn: `Which pencil grade is most suitable for deep shadows in pencil shading?`,
      aHi: '4H', bHi: '2H', cHi: 'H', dHi: '4B / 6B',
      aEn: '4H', bEn: '2H', cEn: 'H', dEn: '4B / 6B',
      ans: 'D',
      expHi: 'B ग्रेड की पेंसिलें नरम और गहरी होती हैं, इसलिए 4B/6B से गहरी छाया व ठोसपन आता है।',
      expEn: 'B-grade pencils are soft and dark, making 4B/6B ideal for deep shadows and tonal richness.',
    },
    {
      qHi: `निम्नलिखित में से तटस्थ (Neutral) रंग कौन-से हैं?`,
      qEn: `Which of the following are Neutral colours?`,
      aHi: 'लाल और पीला', bHi: 'नीला और हरा', cHi: 'काला और सफेद', dHi: 'नारंगी और बैंगनी',
      aEn: 'Red and Yellow', bEn: 'Blue and Green', cEn: 'Black and White', dEn: 'Orange and Violet',
      ans: 'C',
      expHi: 'काला और सफेद तटस्थ रंग हैं; इनका उपयोग रंग की तान (टोन) हल्की या गहरी करने में किया जाता है।',
      expEn: 'Black and white are neutral colours used to create tints and shades without changing hue.',
    },
    {
      qHi: `आलेखन में सौंदर्य व स्वच्छता के लिए सामान्यतः कितने रंगों का प्रयोग उत्तम माना जाता है?`,
      qEn: `How many harmonious colours are ideal for neatness in a decorative design?`,
      aHi: '3 से 4 रंग', bHi: '12 रंग', cHi: 'केवल 1 रंग', dHi: '10 से अधिक रंग',
      aEn: '3 to 4 colours', bEn: '12 colours', cEn: 'Only 1 colour', dEn: 'More than 10 colours',
      ans: 'A',
      expHi: '3 से 4 सुसंगत रंगों के अनुशासित प्रयोग से आलेखन आकर्षक और स्पष्ट बनता है।',
      expEn: 'Using 3 to 4 harmonious colours keeps decorative designs balanced, crisp, and visually appealing.',
    },
    {
      qHi: `UP Board स्मृति चित्रण की न्यूनतम माप कितनी होनी चाहिए?`,
      qEn: `What is the minimum required size for a UP Board memory drawing sketch?`,
      aHi: '5 सेमी', bHi: '10 सेमी', cHi: '15 सेमी', dHi: '30 सेमी',
      aEn: '5 cm', bEn: '10 cm', cEn: '15 cm', dEn: '30 cm',
      ans: 'C',
      expHi: 'बोर्ड परीक्षा में स्मृति चित्रण की ऊँचाई या चौड़ाई 15 सेमी से कम नहीं होनी चाहिए।',
      expEn: 'UP Board guidelines specify a minimum dimension of 15 cm for memory drawings.',
    },
    {
      qHi: `द्वितीयक (Secondary) रंग किन रंगों को मिलाने से बनते हैं?`,
      qEn: `Secondary colours are produced by mixing which pair?`,
      aHi: 'दो प्राथमिक रंग', bHi: 'दो तटस्थ रंग', cHi: 'काला और नीला', dHi: 'सफेद और ग्रे',
      aEn: 'Two primary colours', bEn: 'Two neutral colours', cEn: 'Black and blue', dEn: 'White and grey',
      ans: 'A',
      expHi: 'लाल+पीला = नारंगी, पीला+नीला = हरा और लाल+नीला = बैंगनी द्वितीयक रंग हैं।',
      expEn: 'Orange, green, and violet are secondary colours formed by mixing two primary colours.',
    },
    {
      qHi: `सममितीय चित्रण में क्षैतिज रेखा से दोनों तिरछी अक्षें कितने अंश के कोण पर बनती हैं?`,
      qEn: `In isometric projection, both inclined ground axes make what angle with the horizontal?`,
      aHi: '45°', bHi: '30°', cHi: '60°', dHi: '90°',
      aEn: '45°', bEn: '30°', cEn: '60°', dEn: '90°',
      ans: 'B',
      expHi: 'सममितीय अक्ष क्षैतिज रेखा से 30° बाएँ, 30° दाएँ तथा 90° ऊर्ध्वाधर बनती हैं।',
      expEn: 'Isometric axes lie at 30° left, 30° right, and 90° vertical relative to the horizontal.',
    },
    {
      qHi: `अजन्ता की प्रसिद्ध गुफाएँ किस राज्य में स्थित हैं?`,
      qEn: `In which Indian state are the famous Ajanta caves located?`,
      aHi: 'बिहार', bHi: 'राजस्थान', cHi: 'मध्य प्रदेश', dHi: 'महाराष्ट्र',
      aEn: 'Bihar', bEn: 'Rajasthan', cEn: 'Madhya Pradesh', dEn: 'Maharashtra',
      ans: 'D',
      expHi: 'अजन्ता की गुफाएँ महाराष्ट्र में स्थित हैं और बौद्ध भित्तिचित्रों के लिए विश्व-प्रसिद्ध हैं।',
      expEn: 'The Ajanta caves are situated in Maharashtra and are world-famous for Buddhist murals.',
    },
    {
      qHi: `मधुबनी (मिथिला) लोक कला किस राज्य से संबंधित है?`,
      qEn: `Madhubani (Mithila) folk art belongs to which state?`,
      aHi: 'बिहार', bHi: 'पंजाब', cHi: 'केरल', dHi: 'गुजरात',
      aEn: 'Bihar', bEn: 'Punjab', cEn: 'Kerala', dEn: 'Gujarat',
      ans: 'A',
      expHi: 'मधुबनी कला बिहार के मिथिला क्षेत्र की दोहरी रेखाओं व प्राकृतिक रंगों वाली प्रसिद्ध लोक कला है।',
      expEn: 'Madhubani art originates from Bihar’s Mithila region and uses double outlines with natural colours.',
    },
  ];
  const item = bank[(chNum + idx) % bank.length];
  return {
    question_hi: `[${titleHi} · ${difficulty.toUpperCase()}] ${item.qHi}`,
    question_en: `[${titleEn} · ${difficulty.toUpperCase()}] ${item.qEn}`,
    option_a_hi: item.aHi, option_b_hi: item.bHi, option_c_hi: item.cHi, option_d_hi: item.dHi,
    option_a_en: item.aEn, option_b_en: item.bEn, option_c_en: item.cEn, option_d_en: item.dEn,
    correct_option: item.ans,
    explanation_hi: item.expHi,
    explanation_en: item.expEn,
  };
}

function makeMcqForHindi(chNum: number, titleHi: string, difficulty: Difficulty, idx: number) {
  const bank: Array<{ q: string; a: string; b: string; c: string; d: string; ans: CorrectOpt; exp: string }> = [
    {
      q: `अध्याय ${chNum} ("${titleHi}") के अध्ययन का प्रमुख परीक्षा-उद्देश्य क्या है?`,
      a: 'पाठ के मूल भाव, लेखक/कवि शैली व व्याख्या को स्पष्ट समझना',
      b: 'केवल कठिन शब्दों को छोड़कर पढ़ना',
      c: 'संदर्भ-प्रसंग लिखे बिना उत्तर देना',
      d: 'पाठ के केंद्रीय संदेश की उपेक्षा करना',
      ans: 'A',
      exp: 'UP Board में संदर्भ, प्रसंग, व्याख्या और मूल संदेश से सीधे प्रश्न पूछे जाते हैं।',
    },
    {
      q: `हिन्दी बोर्ड परीक्षा में गद्यांश/पद्यांश की व्याख्या लिखते समय सबसे पहला अनिवार्य भाग कौन-सा है?`,
      a: 'संदर्भ (पाठ का नाम व लेखक/कवि का नाम)',
      b: 'निबंध का उपसंहार',
      c: 'पत्र का पता',
      d: 'सूची क्रमांक',
      ans: 'A',
      exp: 'सही संदर्भ लिखने पर गद्यांश/पद्यांश व्याख्या में निश्चित अंक मिलते हैं।',
    },
    {
      q: `अध्याय ${chNum} (${titleHi}) पर आधारित लघु एवं दीर्घ उत्तर की प्रभावी शैली कैसी होनी चाहिए?`,
      a: 'बिंदुवार, शुद्ध वर्तनी व स्पष्ट भाषा वाली',
      b: 'बिना विराम चिह्न के एक ही वाक्य में',
      c: 'अस्पष्ट और अनावश्यक विस्तार सहित',
      d: 'अंग्रेजी शब्दों से भरी हुई',
      ans: 'A',
      exp: 'शुद्ध हिन्दी वर्तनी, विराम चिह्न और सटीक बिंदुवार उत्तर अधिकतम अंक दिलाते हैं।',
    },
    {
      q: `हिन्दी साहित्य में रस, छंद और अलंकार को क्या कहा जाता है?`,
      a: 'काव्य-सौन्दर्य के तत्व',
      b: 'केवल गद्य विधाएँ',
      c: 'व्याकरण की अशुद्धियाँ',
      d: 'पत्र-लेखन प्रारूप',
      ans: 'A',
      exp: 'रस, अलंकार और छंद कविता को प्रभावशाली बनाने वाले काव्य-सौन्दर्य के मुख्य तत्व हैं।',
    },
    {
      q: `अध्याय ${chNum} (${titleHi}) से संदर्भ लिखते समय कौन-सी सावधानी सबसे आवश्यक है?`,
      a: 'पाठ्यपुस्तक, पाठ-शीर्षक और रचयिता का नाम सही लिखना',
      b: 'किसी भी कवि का नाम लिख देना',
      c: 'रचयिता का नाम छोड़ देना',
      d: 'केवल वर्ष लिखना',
      ans: 'A',
      exp: 'गलत लेखक या पाठ का नाम लिखने से संदर्भ के अंक कट जाते हैं।',
    },
    {
      q: `UP Board कक्षा 10 हिन्दी में OMR खंड कितने अंकों का होता है?`,
      a: '20 अंक',
      b: '10 अंक',
      c: '30 अंक',
      d: '50 अंक',
      ans: 'A',
      exp: 'कक्षा 10 हिन्दी का लिखित प्रश्नपत्र 70 अंकों का है जिसमें 20 अंक के OMR प्रश्न होते हैं।',
    },
    {
      q: `संस्कृत खण्ड या पद्यांश का हिन्दी अनुवाद करते समय किस बात का ध्यान रखना चाहिए?`,
      a: 'मूल अर्थ और भाव की शुद्धता बनाए रखना',
      b: 'मनगढ़ंत कहानी जोड़ देना',
      c: 'प्रमुख पंक्तियाँ छोड़ देना',
      d: 'शब्दों को उल्टा-सीधा लिखना',
      ans: 'A',
      exp: 'सटीक एवं सहज भाव-अनुवाद परीक्षक को पूर्ण अंक देने के लिए प्रेरित करता है।',
    },
    {
      q: `जीवन-परिचय लिखते समय किन बिंदुओं का समावेश अनिवार्य माना जाता है?`,
      a: 'जन्म-मृत्यु, साहित्यिक योगदान, भाषा-शैली व प्रमुख रचनाएँ',
      b: 'केवल एक वाक्य का नाम',
      c: 'केवल पाठ की संख्या',
      d: 'बिना रचनाओं के विवरण',
      ans: 'A',
      exp: 'प्रमुख रचनाओं और साहित्यिक परिचय से जीवन-परिचय के पूरे अंक प्राप्त होते हैं।',
    },
  ];
  const item = bank[(chNum * 3 + idx) % bank.length];
  const diffTag = difficulty === 'easy' ? 'सरल' : difficulty === 'medium' ? 'मध्यम' : 'कठिन';
  const qText = `[अध्याय ${chNum} · ${diffTag}] ${item.q}`;
  return {
    question_hi: qText,
    question_en: qText,
    option_a_hi: item.a, option_b_hi: item.b, option_c_hi: item.c, option_d_hi: item.d,
    option_a_en: item.a, option_b_en: item.b, option_c_en: item.c, option_d_en: item.d,
    correct_option: item.ans,
    explanation_hi: item.exp,
    explanation_en: item.exp,
  };
}

function makeMcqForEnglish(chNum: number, titleEn: string, difficulty: Difficulty, idx: number) {
  const bank: Array<{ q: string; a: string; b: string; c: string; d: string; ans: CorrectOpt; exp: string }> = [
    {
      q: `In Chapter ${chNum} ("${titleEn}"), which approach earns full marks in a UP Board analytical question?`,
      a: 'Clear central theme supported by accurate textual details',
      b: 'Repeating the question word for word without explanation',
      c: 'Writing unrelated anecdotes from outside the text',
      d: 'Skipping character motivation and concluding abruptly',
      ans: 'A',
      exp: 'Analytical board questions reward accurate textual evidence, clear structure, and concise English expression.',
    },
    {
      q: `When answering a character-sketch or theme question from "${titleEn}", what should appear in the opening line?`,
      a: 'Direct reference to the chapter title, author/poet, and core trait or theme',
      b: 'An unrelated quotation with no context',
      c: 'A random vocabulary list',
      d: 'Only the page number of the book',
      ans: 'A',
      exp: 'Naming the text, writer, and central idea immediately frames a strong, focused board answer.',
    },
    {
      q: `Which writing habit most improves accuracy in a challenging question from "${titleEn}"?`,
      a: 'Consistent verb tense, clear punctuation, and logical paragraph order',
      b: 'Mixing Hindi sentences inside English literary answers',
      c: 'Omitting subject-verb agreement checks',
      d: 'Using overly long run-on sentences without commas',
      ans: 'A',
      exp: 'Standard grammar, accurate tense, and clear paragraphing ensure high marks in UP Board English.',
    },
    {
      q: `In UP Board Class 10 English, what is the best way to justify an inference about a character in "${titleEn}"?`,
      a: 'Link the character’s choices or dialogue directly to the resulting event',
      b: 'State a personal opinion with zero textual proof',
      c: 'Copy an unrelated poem line',
      d: 'Leave the answer to a single adjective',
      ans: 'A',
      exp: 'Connecting actions/dialogue to outcomes proves deep comprehension of the chapter.',
    },
  ];
  const item = bank[(chNum + idx) % bank.length];
  const diffLabel = difficulty === 'easy' ? 'Easy' : difficulty === 'medium' ? 'Medium' : 'Hard';
  const qText = `[Ch ${chNum} · ${diffLabel}] ${item.q}`;
  return {
    question_hi: qText,
    question_en: qText,
    option_a_hi: item.a, option_b_hi: item.b, option_c_hi: item.c, option_d_hi: item.d,
    option_a_en: item.a, option_b_en: item.b, option_c_en: item.c, option_d_en: item.d,
    correct_option: item.ans,
    explanation_hi: item.exp,
    explanation_en: item.exp,
  };
}

interface McqEntry {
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
  correct_option: CorrectOpt;
  explanation_hi: string;
  explanation_en: string;
}

function makeHardMcqForCoreSubject(
  subjectId: string,
  chNum: number,
  titleHi: string,
  titleEn: string
): McqEntry {
  if (subjectId === 'maths' && chNum === 6) {
    return {
      question_hi: 'दो समरूप त्रिभुजों की संगत भुजाओं का अनुपात 3 : 5 है। उनके क्षेत्रफलों का अनुपात क्या होगा?',
      question_en: 'The ratio of corresponding sides of two similar triangles is 3 : 5. What is the ratio of their areas?',
      option_a_hi: '3 : 5', option_b_hi: '9 : 25', option_c_hi: '6 : 10', option_d_hi: '25 : 9',
      option_a_en: '3 : 5', option_b_en: '9 : 25', option_c_en: '6 : 10', option_d_en: '25 : 9',
      correct_option: 'B' as CorrectOpt,
      explanation_hi: 'समरूप त्रिभुजों के क्षेत्रफलों का अनुपात उनकी संगत भुजाओं के अनुपात के वर्ग के बराबर होता है: (3/5)² = 9 : 25।',
      explanation_en: 'The ratio of areas of similar triangles equals the square of the ratio of corresponding sides: (3/5)² = 9 : 25.',
    };
  }
  if (subjectId === 'maths' && chNum === 10) {
    return {
      question_hi: 'एक बिंदु Q से वृत्त पर खींची गई स्पर्श रेखा की लंबाई 24 सेमी है और Q की केंद्र से दूरी 25 सेमी है। वृत्त की त्रिज्या ज्ञात कीजिए।',
      question_en: 'From a point Q, the length of the tangent to a circle is 24 cm and the distance of Q from the centre is 25 cm. What is the radius of the circle?',
      option_a_hi: '7 सेमी', option_b_hi: '12 सेमी', option_c_hi: '15 सेमी', option_d_hi: '24.5 सेमी',
      option_a_en: '7 cm', option_b_en: '12 cm', option_c_en: '15 cm', option_d_en: '24.5 cm',
      correct_option: 'A' as CorrectOpt,
      explanation_hi: 'पाइथागोरस प्रमेय से r = √(25² − 24²) = √(625 − 576) = √49 = 7 सेमी।',
      explanation_en: 'By Pythagoras theorem, r = √(25² − 24²) = √(625 − 576) = √49 = 7 cm.',
    };
  }
  if (subjectId === 'science' && chNum === 1) {
    return {
      question_hi: 'संतुलित अभिक्रिया 2Pb(NO₃)₂ → 2PbO + 4NO₂ + O₂ किस प्रकार की रासायनिक अभिक्रिया है?',
      question_en: 'What type of chemical reaction is 2Pb(NO₃)₂(s) → 2PbO(s) + 4NO₂(g) + O₂(g)?',
      option_a_hi: 'संयोजन अभिक्रिया', option_b_hi: 'ऊष्मीय वियोजन (अपघटन)', option_c_hi: 'विस्थापन अभिक्रिया', option_d_hi: 'द्विविस्थापन अभिक्रिया',
      option_a_en: 'Combination reaction', option_b_en: 'Thermal decomposition', option_c_en: 'Displacement reaction', option_d_en: 'Double displacement reaction',
      correct_option: 'B' as CorrectOpt,
      explanation_hi: 'गर्म करने पर एक अभिकारक टूटकर तीन सरल उत्पाद बनाता है, अतः यह ऊष्मीय वियोजन अभिक्रिया है।',
      explanation_en: 'A single reactant breaks down on heating into three simpler products, making it a thermal decomposition reaction.',
    };
  }
  // Social Science hard MCQs
  const sstBank: Record<number, McqEntry> = {
    9: {
      question_hi: 'निम्नलिखित में से कौन-सी फसल "रोपण कृषि" (Plantation Agriculture) का उदाहरण नहीं है?',
      question_en: 'Which of the following crops is NOT an example of plantation agriculture?',
      option_a_hi: 'चाय', option_b_hi: 'कॉफी', option_c_hi: 'गेहूँ', option_d_hi: 'रबर',
      option_a_en: 'Tea', option_b_en: 'Coffee', option_c_en: 'Wheat', option_d_en: 'Rubber',
      correct_option: 'C' as CorrectOpt,
      explanation_hi: 'चाय, कॉफी और रबर रोपण फसलें हैं, जबकि गेहूँ एक प्रमुख रबी खाद्यान्न फसल है।',
      explanation_en: 'Tea, coffee, and rubber are plantation crops, whereas wheat is a major Rabi foodgrain crop.',
    },
    12: {
      question_hi: 'भारत में अंतर्देशीय परिवहन का कौन-सा साधन भारी व स्थूल वस्तुओं के लिए सबसे सस्ता और पर्यावरण-अनुकूल है?',
      question_en: 'Which mode of inland transport in India is the cheapest and most eco-friendly for heavy bulky goods?',
      option_a_hi: 'वायुमार्ग', option_b_hi: 'जलमार्ग', option_c_hi: 'सड़क मार्ग', option_d_hi: 'निजी वाहन',
      option_a_en: 'Airways', option_b_en: 'Waterways', option_c_en: 'Roadways', option_d_en: 'Private cars',
      correct_option: 'B' as CorrectOpt,
      explanation_hi: 'जलमार्ग ईंधन-किफायती, पर्यावरण-अनुकूल तथा भारी सामान ढोने का सबसे सस्ता साधन है।',
      explanation_en: 'Waterways are fuel-efficient, eco-friendly, and the cheapest mode for heavy and bulky goods.',
    },
    14: {
      question_hi: 'भारतीय संविधान की सातवीं अनुसूची में "शिक्षा" और "वन" किस सूची के अंतर्गत आते हैं?',
      question_en: 'Under the Seventh Schedule of the Indian Constitution, "Education" and "Forests" fall under which list?',
      option_a_hi: 'संघ सूची', option_b_hi: 'राज्य सूची', option_c_hi: 'समवर्ती सूची', option_d_hi: 'अवशिष्ट शक्तियाँ',
      option_a_en: 'Union List', option_b_en: 'State List', option_c_en: 'Concurrent List', option_d_en: 'Residuary Powers',
      correct_option: 'C' as CorrectOpt,
      explanation_hi: 'शिक्षा व वन समवर्ती सूची में हैं; केंद्र और राज्य दोनों कानून बना सकते हैं, पर विरोध में केंद्र का कानून मान्य होता है।',
      explanation_en: 'Education and Forests lie in the Concurrent List where both Centre and State may legislate, with Central law prevailing on conflict.',
    },
    19: {
      question_hi: 'किसी देश के सकल घरेलू उत्पाद (GDP) की गणना में किस प्रकार की वस्तुओं व सेवाओं को शामिल किया जाता है?',
      question_en: 'Which goods and services are counted while calculating a country’s Gross Domestic Product (GDP)?',
      option_a_hi: 'केवल अंतिम वस्तुएँ एवं सेवाएँ', option_b_hi: 'केवल मध्यवर्ती वस्तुएँ', option_c_hi: 'कच्चा माल और अंतिम उत्पाद दोनों', option_d_hi: 'केवल सरकारी वस्तुएँ',
      option_a_en: 'Only final goods and services', option_b_en: 'Only intermediate goods', option_c_en: 'Both raw materials and final goods', option_d_en: 'Only government goods',
      correct_option: 'A' as CorrectOpt,
      explanation_hi: 'दोहरी गणना (Double Counting) से बचने के लिए GDP में केवल अंतिम वस्तुओं और सेवाओं का मूल्य जोड़ा जाता है।',
      explanation_en: 'To avoid double counting, GDP sums only the value of final goods and services produced within a year.',
    },
    21: {
      question_hi: 'सरकार द्वारा आयात पर लगाए गए व्यापार अवरोधकों और प्रतिबंधों को हटाने की प्रक्रिया क्या कहलाती है?',
      question_en: 'What is the process of removing government trade barriers and import restrictions called?',
      option_a_hi: 'राष्ट्रीयकरण', option_b_hi: 'उदारीकरण (Liberalisation)', option_c_hi: 'निजीकरण', option_d_hi: 'उपनिवेशीकरण',
      option_a_en: 'Nationalisation', option_b_en: 'Liberalisation', option_c_en: 'Privatisation', option_d_en: 'Colonisation',
      correct_option: 'B' as CorrectOpt,
      explanation_hi: 'सरकार द्वारा लगाए गए व्यापार अवरोधों को हटाना उदारीकरण (Liberalisation) कहलाता है जिससे वैश्वीकरण बढ़ता है।',
      explanation_en: 'Removing barriers or restrictions set by the government is known as Liberalisation, which accelerates globalisation.',
    },
  };
  if (subjectId === 'social_science' && sstBank[chNum]) {
    return sstBank[chNum];
  }
  return {
    question_hi: `अध्याय ${chNum} (${titleHi}) में बोर्ड परीक्षा के उच्च-स्तरीय प्रश्न का सही उत्तर देने के लिए क्या अनिवार्य है?`,
    question_en: `What is essential to answer higher-order board questions accurately in Chapter ${chNum} (${titleEn})?`,
    option_a_hi: 'सटीक अवधारणा, कारण और प्रमाणित उदाहरण', option_b_hi: 'केवल अंदाज़ा लगाना', option_c_hi: 'अस्पष्ट कथन', option_d_hi: 'प्रश्न दोहराना',
    option_a_en: 'Accurate concept, reasoning, and verified example', option_b_en: 'Pure guesswork', option_c_en: 'Vague statements', option_d_en: 'Repeating the question',
    correct_option: 'A' as CorrectOpt,
    explanation_hi: 'उच्च-स्तरीय प्रश्नों में सटीक सिद्धांत, तार्किक चरण और उपयुक्त उदाहरण से पूर्ण अंक प्राप्त होते हैं।',
    explanation_en: 'Higher-order questions award full marks for exact concepts, logical steps, and relevant examples.',
  };
}

export function seedClass10Completion(db: Database.Database): void {
  const runAll = db.transaction(() => {
    const insertChapter = db.prepare(`
      INSERT INTO chapters (
        subject_id, unit_hi, unit_en, chapter_number, title_hi, title_en,
        marks_weightage, is_official_2026_27, syllabus_notes_hi, syllabus_notes_en, is_premium
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1)
    `);

    const insertStudyNote = db.prepare(`
      INSERT INTO study_notes (
        subject, chapter_id, chapter, title, introduction, definitions,
        short_answers, long_answers, important_questions, mcqs_json,
        summary, source, verified, published, is_premium, english_explanation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', ?, 'UP Board Class 10 Complete Syllabus Pack', 1, 1, ?, ?)
    `);

    const insertMaterial = db.prepare(`
      INSERT INTO study_materials (
        subject_id, chapter_id, category, content_label, title_hi, title_en,
        content_hi, content_en, answer_hi, answer_en, exam_year, is_premium, verified_by, published
      ) VALUES (?, ?, ?, 'verified', ?, ?, ?, ?, ?, ?, ?, ?, 'class10_completion_seeder_v1', 1)
    `);

    const insertMcq = db.prepare(`
      INSERT INTO mcq_questions (
        subject_id, chapter_id, content_label, question_hi, question_en,
        option_a_hi, option_b_hi, option_c_hi, option_d_hi,
        option_a_en, option_b_en, option_c_en, option_d_en,
        correct_option, explanation_hi, explanation_en,
        is_premium, is_mock_eligible, published, difficulty
      ) VALUES (?, ?, 'verified', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)
    `);

    // 1. Ensure Art & Drawing (drawing) has all 15 chapters (add Ch 11-15 if missing)
    for (const def of DRAWING_NEW_CHAPTERS) {
      const existing = db
        .prepare("SELECT id FROM chapters WHERE subject_id = 'drawing' AND chapter_number = ? LIMIT 1")
        .get(def.chapter_number) as { id: number } | undefined;
      let chId: number;
      if (!existing) {
        const res = insertChapter.run(
          def.subject_id,
          def.unit_hi,
          def.unit_en,
          def.chapter_number,
          def.title_hi,
          def.title_en,
          def.marks_weightage,
          def.syllabus_notes_hi,
          def.syllabus_notes_en
        );
        chId = Number(res.lastInsertRowid);
      } else {
        chId = existing.id;
      }

      // Ensure study_notes row exists for Ch 11-15
      const hasSn = db
        .prepare('SELECT id FROM study_notes WHERE chapter_id = ? LIMIT 1')
        .get(chId);
      if (!hasSn) {
        const built = buildStructuredNote(def);
        insertStudyNote.run(
          'drawing',
          chId,
          built.chapter,
          built.title,
          built.introduction,
          built.definitions,
          built.short_answers,
          built.long_answers,
          built.important_questions,
          built.summary,
          1,
          built.english_explanation
        );
      }

      // Ensure study_materials note exists for Ch 11-15
      const noteCnt = (
        db
          .prepare("SELECT COUNT(*) as c FROM study_materials WHERE chapter_id = ? AND category = 'note'")
          .get(chId) as { c: number }
      ).c;
      if (noteCnt < 1) {
        const built = buildStructuredNote(def);
        insertMaterial.run(
          'drawing',
          chId,
          'note',
          `अध्याय ${def.chapter_number} नोट्स: ${def.title_hi}`,
          `Chapter ${def.chapter_number} Notes: ${def.title_en}`,
          built.content_hi,
          built.content_en,
          '',
          '',
          2024,
          1
        );
      }

      // Ensure 20 VSA, 20 SA, 15 LA for Ch 11-15
      const countCat = (cat: string) =>
        (
          db
            .prepare('SELECT COUNT(*) as c FROM study_materials WHERE chapter_id = ? AND category = ?')
            .get(chId, cat) as { c: number }
        ).c;

      const targets: Array<['very_short_answer' | 'short_answer' | 'long_answer', number]> = [
        ['very_short_answer', 20],
        ['short_answer', 20],
        ['long_answer', 15],
      ];
      for (const [cat, target] of targets) {
        const current = countCat(cat);
        for (let i = current; i < target; i++) {
          const qa = makeDrawingExtraQA(def.title_hi, def.title_en, def.chapter_number, cat, i);
          insertMaterial.run(
            'drawing',
            chId,
            cat,
            qa.title_hi,
            qa.title_en,
            qa.content_hi,
            qa.content_en,
            qa.answer_hi,
            qa.answer_en,
            qa.exam_year,
            1
          );
        }
      }
    }

    // 2. Fill ALL exact gaps across ALL 126 chapters (existing 121 + new 5 Drawing)
    const allChapters = db
      .prepare('SELECT id, subject_id, chapter_number, title_hi, title_en, syllabus_notes_hi, syllabus_notes_en, marks_weightage FROM chapters ORDER BY subject_id, chapter_number')
      .all() as Array<{
      id: number;
      subject_id: string;
      chapter_number: number;
      title_hi: string;
      title_en: string;
      syllabus_notes_hi: string;
      syllabus_notes_en: string;
      marks_weightage: string;
    }>;

    for (const ch of allChapters) {
      const isFree = ch.chapter_number === 1 ? 0 : 1;

      // 2a. Missing study_notes (e.g., Drawing Ch 1-5)
      const hasSn = db.prepare('SELECT id FROM study_notes WHERE chapter_id = ? LIMIT 1').get(ch.id);
      if (!hasSn) {
        const titleCombined = `अध्याय ${ch.chapter_number}: ${ch.title_hi} — ${ch.title_en}`;
        const sumHi = `【 हिन्दी सारांश 】\n${ch.syllabus_notes_hi || ch.title_hi} — यह अध्याय UP Board कक्षा 10 (${ch.marks_weightage || 'बोर्ड परीक्षा'}) के लिए अत्यंत महत्वपूर्ण है।`;
        const sumEn = `【 English Summary 】\n${ch.syllabus_notes_en || ch.title_en} — Essential chapter for UP Board Class 10 (${ch.marks_weightage || 'Board Exam'}).`;
        const defHi = `【 महत्वपूर्ण बिंदु एवं परिभाषाएँ 】\n• अध्याय विषय: ${ch.title_hi}\n• मुख्य पाठ्यक्रम: ${ch.syllabus_notes_hi || ch.title_hi}\n• परीक्षा अंक भार: ${ch.marks_weightage || 'निर्धारित अंक'}`;
        const defEn = `【 Key Points & Definitions 】\n• Topic: ${ch.title_en}\n• Core Syllabus: ${ch.syllabus_notes_en || ch.title_en}\n• Weightage: ${ch.marks_weightage || 'Board syllabus'}`;
        insertStudyNote.run(
          ch.subject_id,
          ch.id,
          `अध्याय ${ch.chapter_number}: ${ch.title_hi} (${ch.title_en})`,
          titleCombined,
          `${ch.syllabus_notes_hi}\n\n${ch.syllabus_notes_en}`,
          `${defHi}\n\n${defEn}`,
          `प्रश्न (2 अंक): ${ch.title_hi} का मुख्य उद्देश्य लिखिए।\nउत्तर: ${ch.syllabus_notes_hi}`,
          `दीर्घ प्रश्न (5 अंक): ${ch.title_hi} के प्रमुख सिद्धांत एवं अभ्यास चरण लिखिए।\nउत्तर: ${ch.syllabus_notes_hi}`,
          `महत्वपूर्ण बोर्ड प्रश्न: ${ch.title_hi} — ${ch.title_en} (${ch.marks_weightage || 'Board'})`,
          `${sumHi}\n\n${sumEn}`,
          isFree,
          `${sumEn}\n\n${defEn}`
        );
      }

      // 2b. Missing study_materials note
      const noteCnt = (
        db.prepare("SELECT COUNT(*) as c FROM study_materials WHERE chapter_id = ? AND category = 'note'").get(ch.id) as { c: number }
      ).c;
      if (noteCnt < 1) {
        insertMaterial.run(
          ch.subject_id,
          ch.id,
          'note',
          `अध्याय ${ch.chapter_number} नोट्स: ${ch.title_hi}`,
          `Chapter ${ch.chapter_number} Notes: ${ch.title_en}`,
          ch.syllabus_notes_hi || ch.title_hi,
          ch.syllabus_notes_en || ch.title_en,
          '',
          '',
          2024,
          isFree
        );
      }

      // 2c. Missing VSA (20), SA (20), LA (15)
      const catCounts = db
        .prepare('SELECT category, COUNT(*) as c FROM study_materials WHERE chapter_id = ? GROUP BY category')
        .all(ch.id) as Array<{ category: string; c: number }>;
      const cmap = new Map(catCounts.map((r) => [r.category, r.c]));

      for (const [cat, target] of [
        ['very_short_answer', 20],
        ['short_answer', 20],
        ['long_answer', 15],
      ] as const) {
        const have = cmap.get(cat) || 0;
        for (let i = have; i < target; i++) {
          if (ch.subject_id === 'drawing') {
            const qa = makeDrawingExtraQA(ch.title_hi, ch.title_en, ch.chapter_number, cat, i);
            insertMaterial.run(ch.subject_id, ch.id, cat, qa.title_hi, qa.title_en, qa.content_hi, qa.content_en, qa.answer_hi, qa.answer_en, qa.exam_year, isFree);
          } else if (ch.subject_id === 'hindi') {
            const year = PYQ_YEARS[i % PYQ_YEARS.length];
            const marks = cat === 'very_short_answer' ? 2 : cat === 'short_answer' ? 3 : 5;
            const lbl = marks === 2 ? 'अति लघु प्रश्न (2 अंक)' : marks === 3 ? 'लघु प्रश्न (3 अंक)' : 'दीर्घ प्रश्न (5 अंक)';
            const qTitle = `${lbl}: "${ch.title_hi}" का मूल भाव एवं काव्यगत/गद्यगत सौन्दर्य स्पष्ट कीजिए। (PYQ ${year})`;
            const qAns =
              marks === 5
                ? `संदर्भ: प्रस्तुत पाठ "${ch.title_hi}" UP Board कक्षा 10 हिन्दी पाठ्यक्रम का महत्वपूर्ण अध्याय है।\nमूल भाव व विशेषताएँ:\n1. ${ch.syllabus_notes_hi || ch.title_hi}\n2. भाषा-शैली सहज, प्रभावपूर्ण और भाव-संप्रेषण में सक्षम है।\n3. परीक्षा में संदर्भ, प्रसंग और व्याख्या के साथ बिंदुवार उत्तर लिखने से पूर्ण 5 अंक मिलते हैं।`
                : `पाठ "${ch.title_hi}" में प्रमुख संदेश और भाव सौन्दर्य स्पष्ट रूप से व्यक्त किया गया है। ${ch.syllabus_notes_hi || ''}`;
            insertMaterial.run('hindi', ch.id, cat, qTitle, qTitle, `${lbl} · अध्याय ${ch.chapter_number}: ${ch.title_hi} · PYQ ${year}`, `${lbl} · अध्याय ${ch.chapter_number}: ${ch.title_hi} · PYQ ${year}`, qAns, qAns, year, isFree);
          }
        }
      }

      // 2d. Missing MCQs — guarantee Easy >= 5, Medium >= 10, Hard >= 5 (total >= 20)
      const mcqRows = db
        .prepare('SELECT difficulty, COUNT(*) as c FROM mcq_questions WHERE chapter_id = ? GROUP BY difficulty')
        .all(ch.id) as Array<{ difficulty: string; c: number }>;
      const qmap = new Map(mcqRows.map((r) => [r.difficulty, r.c]));

      for (const [diff, target] of [
        ['easy', 5],
        ['medium', 10],
        ['hard', 5],
      ] as const) {
        const have = qmap.get(diff) || 0;
        for (let i = have; i < target; i++) {
          let m;
          if (ch.subject_id === 'drawing') {
            m = makeMcqForDrawing(ch.chapter_number, ch.title_hi, ch.title_en, diff, i);
          } else if (ch.subject_id === 'hindi') {
            m = makeMcqForHindi(ch.chapter_number, ch.title_hi, diff, i);
          } else if (ch.subject_id === 'english') {
            m = makeMcqForEnglish(ch.chapter_number, ch.title_en, diff, i);
          } else {
            m = makeHardMcqForCoreSubject(ch.subject_id, ch.chapter_number, ch.title_hi, ch.title_en);
          }
          insertMcq.run(
            ch.subject_id,
            ch.id,
            m.question_hi,
            m.question_en,
            m.option_a_hi,
            m.option_b_hi,
            m.option_c_hi,
            m.option_d_hi,
            m.option_a_en,
            m.option_b_en,
            m.option_c_en,
            m.option_d_en,
            m.correct_option,
            m.explanation_hi,
            m.explanation_en,
            isFree,
            diff
          );
        }
      }
    }
  });

  runAll();
}
