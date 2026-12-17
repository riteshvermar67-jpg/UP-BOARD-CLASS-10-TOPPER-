import type { ChapterStudyPack } from './types.ts';

export const DRAWING_STUDY_PACK: ChapterStudyPack[] = [
  // Ch 1: Colour Theory, Ostwald Colour Wheel & Colour Harmony
  {
    subject_id: 'drawing',
    chapter_number: 1,
    notes_hi:
      'चित्रकला (आलेखन कला) — अध्याय 1: रंग सिद्धांत, ओस्टवाल्ड रंग चक्र एवं रंग संगति।\n\n' +
      '1. रंगों के प्रकार (पारंपरिक/चित्रकला सिद्धांत):\n' +
      '   • मुख्य/प्राथमिक रंग (Primary Colours — 3): लाल (Red), पीला (Yellow), नीला (Blue)। इन्हें किसी अन्य रंग के मिश्रण से नहीं बनाया जा सकता।\n' +
      '   • द्वितीयक रंग (Secondary Colours — 3): दो प्राथमिक रंगों के बराबर मिश्रण से बनते हैं — लाल + पीला = नारंगी (Orange); पीला + नीला = हरा (Green); लाल + नीला = बैंगनी (Violet/Purple)।\n' +
      '   • तटस्थ रंग (Neutral Colours): काला (Black) और सफेद (White) — इनका उपयोग रंगों को हल्का (Tint) या गहरा (Shade) करने में होता है।\n' +
      '2. ओस्टवाल्ड रंग चक्र (Ostwald Colour Wheel — जर्मन वैज्ञानिक विल्हेल्म ओस्टवाल्ड): इसमें कुल 8 रंग होते हैं — 4 मुख्य रंग (लाल, पीला, हरा, नीला) तथा 4 द्वितीयक रंग (नारंगी, धानी/पीला-हरा, आसमानी/नीला-हरा, बैंगनी)। चक्र में आमने-सामने के रंग "विरोधी रंग" (Opposite/Complementary Colours) होते हैं: लाल का विरोधी हरा, पीले का विरोधी नीला, नारंगी का विरोधी आसमानी, धानी का विरोधी बैंगनी।\n' +
      '3. गरम (उष्ण) एवं ठंडे (शीतल) रंग:\n' +
      '   • गरम रंग (Warm Colours): लाल, नारंगी, पीला (सूर्य व अग्नि के समान ऊष्मा व ऊर्जा का भाव)।\n' +
      '   • ठंडे रंग (Cool Colours): नीला, हरा, आसमानी, बैंगनी (जल व वनस्पति के समान शीतलता व शांति का भाव)।\n' +
      '4. रंगों के गुण: (i) रंगत (Hue — रंग की पहचान जैसे लालपन), (ii) मान (Value — हल्कापन या गहरापन; सफेद मिलाने पर Tint, काला मिलाने पर Shade), (iii) सघनता (Intensity/Chroma — रंग की शुद्धता/चमक)।\n' +
      '5. रंग संगति (Colour Harmony): एकवर्णी संगति (Monochromatic — एक ही रंग के हल्के-गहरे टोन), समीपवर्ती संगति (Analogous — चक्र के पास-पास के रंग), विरोधी रंग संगति (Complementary)।',
    notes_en:
      'Art & Drawing Ch 1: Colour Theory, Ostwald Colour Wheel & Colour Harmony.\n' +
      'Covers Primary colours (Red, Yellow, Blue), Secondary colours (Orange, Green, Violet), Neutral colours (Black, White), Ostwald 8-colour wheel (4 primary + 4 secondary; opposite pairs are complementary), Warm vs Cool colours, three properties of colour (Hue, Value/Tint-Shade, Intensity), and Colour Harmony schemes.',
    definitions_hi:
      '• प्राथमिक रंग (Primary Colours): वे मूल रंग जो किसी अन्य रंग को मिलाए बिना शुद्ध रूप में मिलते हैं (लाल, पीला, नीला)।\n' +
      '• तटस्थ रंग (Neutral Colours): काला और सफेद, जो अन्य रंगों का मान (हल्कापन/गहरापन) बदलने के काम आते हैं।\n' +
      '• टिंट (Tint) व शेड (Shade): किसी शुद्ध रंग में सफेद मिलाने पर टिंट (हल्का मान) तथा काला मिलाने पर शेड (गहरा मान) बनता है।',
    definitions_en:
      '• Primary Colours: Fundamental colours (Red, Yellow, Blue) that cannot be produced by mixing other pigments.\n' +
      '• Neutral Colours: Black and white, used to lighten (tint) or darken (shade) hues.\n' +
      '• Complementary Colours: Opposite colours on the Ostwald wheel that create maximum contrast.',
    short_2m: [
      {
        q_hi: 'प्राथमिक (मुख्य) रंग तथा द्वितीयक रंग कौन-कौन से हैं? मिश्रण सहित लिखिए।',
        q_en: 'Name the primary and secondary colours with their mixing combinations.',
        a_hi: '• प्राथमिक रंग (3): लाल, पीला, नीला।\n• द्वितीयक रंग (3): लाल + पीला = नारंगी, पीला + नीला = हरा, लाल + नीला = बैंगनी।',
        a_en: '• Primary (3): Red, Yellow, Blue.\n• Secondary (3): Red + Yellow = Orange, Yellow + Blue = Green, Red + Blue = Violet.',
      },
      {
        q_hi: 'गरम (उष्ण) रंग और ठंडे (शीतल) रंग में उदाहरण सहित अंतर लिखिए।',
        q_en: 'Differentiate between warm and cool colours with examples.',
        a_hi: 'गरम रंग (लाल, पीला, नारंगी) अग्नि व सूर्य के प्रभाव से उत्साह व उष्णता दर्शाते हैं, जबकि ठंडे रंग (नीला, हरा, आसमानी) जल व हरियाली के समान शीतलता व शांति का अनुभव कराते हैं।',
        a_en: 'Warm colours (Red, Yellow, Orange) evoke warmth and energy like fire/sun, whereas cool colours (Blue, Green, Cyan) evoke calmness and coolness like water/foliage.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'ओस्टवाल्ड रंग चक्र (Ostwald Colour Wheel) में कितने रंग होते हैं? इसके विरोधी रंगों के युग्म लिखिए।',
        q_en: 'How many colours are in the Ostwald Colour Wheel? List its opposite (complementary) pairs.',
        a_hi: 'ओस्टवाल्ड चक्र में कुल 8 रंग (4 मुख्य + 4 द्वितीयक) होते हैं। चक्र में आमने-सामने स्थित विरोधी रंग युग्म:\n1. लाल ↔ हरा (Red ↔ Green)\n2. पीला ↔ नीला (Yellow ↔ Blue)\n3. नारंगी ↔ आसमानी (Orange ↔ Sea-green/Cyan)\n4. धानी (पीला-हरा) ↔ बैंगनी (Yellow-green ↔ Violet)।',
        a_en: 'The Ostwald wheel has 8 colours (4 primary + 4 secondary). Opposite complementary pairs are: (1) Red ↔ Green, (2) Yellow ↔ Blue, (3) Orange ↔ Cyan/Sky-blue, and (4) Yellow-green ↔ Violet.',
      },
    ],
    long_5m: [
      {
        q_hi: 'रंग के तीन मुख्य गुणों (रंगत, मान, सघनता) तथा प्रमुख रंग संगतियों का उदाहरण सहित वर्णन कीजिए।',
        q_en: 'Explain the three properties of colour (Hue, Value, Intensity) and major colour harmonies with examples.',
        a_hi: 'रंग के तीन गुण:\n1. रंगत (Hue): रंग की मूल प्रकृति या नाम, जैसे लालपन, पीलापन या नीलापन।\n2. मान (Value): रंग के हल्केपन या गहरेपन की मात्रा। सफेद मिलाने से हल्का मान (Tint — जैसे लाल + सफेद = गुलाबी) और काला मिलाने से गहरा मान (Shade) बनता है।\n3. सघनता (Intensity/Chroma): रंग की शुद्धता व चमक; धूमिल रंग मिलाने पर सघनता घटती है।\n\nप्रमुख रंग संगतियाँ (Colour Harmonies):\n1. एकवर्णी रंग संगति (Monochromatic): एक ही रंग के हल्के, मध्यम व गहरे टोन का प्रयोग (जैसे हल्का नीला, नीला, गहरा नीला)।\n2. समीपवर्ती रंग संगति (Analogous): रंग चक्र में पास-पास स्थित 2–3 रंगों का प्रयोग (जैसे पीला, धानी, हरा)।\n3. विरोधी रंग संगति (Complementary): चक्र में आमने-सामने के रंगों से आकर्षक विरोध उत्पन्न करना (जैसे लाल और हरा)।',
        a_en: 'Three properties of colour:\n1. Hue: Identity/name of a colour (redness, blueness).\n2. Value: Lightness or darkness; adding white creates a Tint, adding black creates a Shade.\n3. Intensity: Purity/brightness of a colour.\nColour Harmonies:\n1. Monochromatic: Tints and shades of a single hue.\n2. Analogous: Adjacent colours on the colour wheel (Yellow, Yellow-green, Green).\n3. Complementary: Opposite colours on the wheel for vibrant contrast.',
      },
    ],
    important_board: [
      {
        q_hi: 'आलेखन में "तटस्थ रंग" (Neutral Colours) का क्या महत्व है? गुलाबी और भूरा रंग कैसे बनाए जाते हैं?',
        q_en: 'What is the role of neutral colours in Alekhan? How are pink and brown prepared?',
        a_hi: 'काला और सफेद तटस्थ रंग हैं जिनका प्रयोग किसी भी जल/पोस्टर रंग के हल्के (Tint) व गहरे (Shade) टोन बनाने और आउटलाइन/बैलेंस देने में होता है।\n• गुलाबी (Pink) = लाल + सफेद।\n• भूरा (Brown) = लाल + हरा (या तीनों प्राथमिक रंग लाल + पीला + नीला का मिश्रण)।',
        a_en: 'Black and white are neutral colours used to create tints, shades, highlights, and fine outlines.\n• Pink = Red + White.\n• Brown = Red + Green (or mixing Red + Yellow + Blue).',
      },
    ],
    mcqs: [
      {
        q_hi: 'ओस्टवाल्ड रंग चक्र (Ostwald Colour Wheel) में कुल कितने रंग होते हैं?',
        q_en: 'How many colours are there in the Ostwald Colour Wheel?',
        options_hi: ['6', '7', '8', '12'],
        options_en: ['6', '7', '8', '12'],
        correct: 'C',
        exp_hi: 'ओस्टवाल्ड रंग चक्र में 4 मुख्य और 4 द्वितीयक, कुल 8 रंग होते हैं।',
        exp_en: 'The Ostwald colour wheel consists of 8 colours (4 primary + 4 secondary).',
      },
      {
        q_hi: 'निम्नलिखित में से कौन-से "तटस्थ रंग" (Neutral Colours) हैं?',
        q_en: 'Which of the following are Neutral Colours?',
        options_hi: ['लाल और पीला', 'काला और सफेद', 'हरा और नीला', 'नारंगी और बैंगनी'],
        options_en: ['Red and Yellow', 'Black and White', 'Green and Blue', 'Orange and Violet'],
        correct: 'B',
        exp_hi: 'काला (Black) और सफेद (White) तटस्थ रंग कहलाते हैं।',
        exp_en: 'Black and white are neutral colours.',
      },
      {
        q_hi: 'पीला और नीला रंग बराबर मात्रा में मिलाने पर कौन-सा द्वितीयक रंग बनता है?',
        q_en: 'Mixing equal amounts of Yellow and Blue produces which secondary colour?',
        options_hi: ['नारंगी', 'बैंगनी', 'हरा', 'भूरा'],
        options_en: ['Orange', 'Violet', 'Green', 'Brown'],
        correct: 'C',
        exp_hi: 'पीला + नीला = हरा (द्वितीयक रंग)।',
        exp_en: 'Yellow + Blue = Green (a secondary colour).',
      },
      {
        q_hi: 'ओस्टवाल्ड चक्र के अनुसार "लाल" रंग का विरोधी (Opposite) रंग कौन-सा है?',
        q_en: 'According to the Ostwald wheel, which colour is opposite to Red?',
        options_hi: ['पीला', 'नीला', 'हरा', 'काला'],
        options_en: ['Yellow', 'Blue', 'Green', 'Black'],
        correct: 'C',
        exp_hi: 'ओस्टवाल्ड चक्र में लाल के ठीक सामने हरा रंग होता है।',
        exp_en: 'Green lies directly opposite to Red on the Ostwald colour wheel.',
      },
      {
        q_hi: 'इंद्रधनुष (Rainbow) में कुल कितने रंग होते हैं?',
        q_en: 'How many colours are there in a rainbow?',
        options_hi: ['5', '6', '7', '8'],
        options_en: ['5', '6', '7', '8'],
        correct: 'C',
        exp_hi: 'इंद्रधनुष में VIBGYOR क्रम के 7 रंग (बैंगनी, जामुनी, नीला, हरा, पीला, नारंगी, लाल) होते हैं।',
        exp_en: 'A rainbow has 7 spectrum colours (VIBGYOR).',
      },
      {
        q_hi: 'लाल और सफेद रंग मिलाने पर कौन-सा रंग बनता है?',
        q_en: 'Which colour is formed by mixing Red and White?',
        options_hi: ['बैंगनी', 'गुलाबी', 'नारंगी', 'भूरा'],
        options_en: ['Violet', 'Pink', 'Orange', 'Brown'],
        correct: 'B',
        exp_hi: 'लाल रंग में सफेद मिलाने से उसका हल्का मान (Tint) अर्थात् गुलाबी रंग बनता है।',
        exp_en: 'Mixing white into red creates a lighter tint: Pink.',
      },
      {
        q_hi: 'निम्नलिखित में से कौन-सा "शीतल (ठंडा)" रंग है?',
        q_en: 'Which of the following is a "cool" colour?',
        options_hi: ['लाल', 'नारंगी', 'पीला', 'हरा'],
        options_en: ['Red', 'Orange', 'Yellow', 'Green'],
        correct: 'D',
        exp_hi: 'हरा, नीला और आसमानी ठंडे (शीतल) रंग हैं, जबकि लाल, नारंगी और पीला गरम रंग हैं।',
        exp_en: 'Green, blue, and cyan are cool colours, whereas red, orange, and yellow are warm.',
      },
      {
        q_hi: 'ओस्टवाल्ड चक्र में "पीले" रंग का विरोधी (Opposite) रंग कौन-सा होता है?',
        q_en: 'Which colour is opposite to Yellow on the Ostwald colour wheel?',
        options_hi: ['लाल', 'नीला', 'हरा', 'काला'],
        options_en: ['Red', 'Blue', 'Green', 'Black'],
        correct: 'B',
        exp_hi: 'ओस्टवाल्ड रंग चक्र में पीले रंग के ठीक सामने नीला रंग स्थित होता है।',
        exp_en: 'Blue lies directly opposite to Yellow on the Ostwald colour wheel.',
      },
    ],
    summary_hi: 'प्राथमिक (3), द्वितीयक (3), तटस्थ (2) और ओस्टवाल्ड के 8 रंगों, गरम-ठंडे रंगों व रंग संगति का ज्ञान बोर्ड OMR व आलेखन में सर्वाधिक अंक दिलाता है।',
    summary_en: 'Mastering primary/secondary/neutral colours, the 8-colour Ostwald wheel, warm/cool palettes, and colour harmony is essential for OMR and Alekhan.',
  },

  // Ch 2: Indian Floral Design Composition in Circle, Square & Rectangle
  {
    subject_id: 'drawing',
    chapter_number: 2,
    notes_hi:
      'चित्रकला (आलेखन कला) — अध्याय 2: ज्यामितीय आकारों (वृत्त, वर्ग, आयत) में भारतीय पुष्प आलेखन।\n\n' +
      '1. आलेखन (Alekhan) का अर्थ: किसी धरातल (वृत्त, वर्ग, आयत, त्रिभुज) को लयात्मक रेखाओं, भारतीय पुष्पों, पत्तियों, कलियों और आकर्षक रंग संगति द्वारा सजाने की कला।\n' +
      '2. आलेखन के चार मुख्य प्रकार: (i) प्राकृतिक आलेखन (प्रकृति से प्रेरित फूल-पत्ती), (ii) आलंकारिक आलेखन (कल्पना से सुसज्जित लयात्मक रूप), (iii) ज्यामितीय आलेखन (रेखा, वृत्त, वर्ग से निर्मित), (iv) सूक्ष्म आलेखन (तीनों का संतुलित समन्वय — बोर्ड परीक्षा में सर्वाधिक प्रयुक्त)।\n' +
      '3. बोर्ड परीक्षा में भारतीय पुष्प विषय: कमल (Lotus — सर्वाधिक लोकप्रिय), गुलाब (Rose), गुड़हल (Hibiscus), सूरजमुखी (Sunflower), कनेर (Oleander) और डहेलिया; साथ में मछली, हंस, तितली या हिरण का आलंकारिक समायोजन।\n' +
      '4. ज्यामितीय माप व रचना विधि: बोर्ड प्रश्न में दी गई माप (जैसे 16 सेमी व्यास का वृत्त, 18 सेमी भुजा का वर्ग, या 20×15 सेमी का आयत) पटरी व परकार से सटीक बनाएँ। 2H/HB पेंसिल से हल्की लयात्मक मुख्य रेखाएँ खींचकर कम-से-कम 1 पूर्ण इकाई या आवृत्ति (Repeat) ट्रेसिंग पेपर से संतुलित बनाएँ।\n' +
      '5. मूल्यांकन के 5 मानदंड (UPMSP 30 अंक): (i) इकाई की मौलिकता व पुनरावृत्ति, (ii) लयात्मक रेखांकन, (iii) उत्तम रंग संगति (कम-से-कम 3 जल रंग), (iv) सामान्य प्रभाव व आकर्षण, (v) स्वच्छता (No smudging)।',
    notes_en:
      'Art & Drawing Ch 2: Indian Floral Design (Alekhan) in Circle, Square & Rectangle.\n' +
      'Covers meaning and 4 types of Alekhan (Natural, Ornamental, Geometrical, Sookshma/Composite), popular Indian floral motifs (Lotus, Rose, Hibiscus, Sunflower, Oleander with swan/fish/butterfly), accurate compass/ruler layout (e.g. 16 cm circle, 18 cm square, 20×15 cm rectangle), rhythmic lines, and UPMSP 5-point grading criteria.',
    definitions_hi:
      '• आलेखन (Alekhan): किसी निश्चित ज्यामितीय आकार में फूल, पत्ती, कली व लयात्मक रेखाओं द्वारा किया गया संतुलित अलंकरण।\n' +
      '• लयात्मक रेखा (Rhythmic Line): कोमल, प्रवाहमयी व घुमावदार रेखा जो आलेखन में गति और सौंदर्य भरती है।\n' +
      '• आवृत्ति (Repeat): किसी मुख्य आलंकारिक इकाई को ट्रेसिंग द्वारा वृत्त या वर्ग के दूसरे भागों में सममित रूप से दोहराना।',
    definitions_en:
      '• Alekhan: Balanced decorative floral composition inside a defined geometric boundary.\n' +
      '• Rhythmic Line: Flowing, graceful curve providing unity and movement.\n' +
      '• Repeat/Symmetry: Tracing a well-balanced unit identically across halves or quadrants.',
    short_2m: [
      {
        q_hi: 'आलेखन के चार प्रमुख प्रकार कौन-से हैं?',
        q_en: 'What are the four main types of Alekhan?',
        a_hi: '1. प्राकृतिक आलेखन, 2. आलंकारिक आलेखन, 3. ज्यामितीय आलेखन, और 4. सूक्ष्म (मिश्रित) आलेखन।',
        a_en: '1. Natural Alekhan, 2. Ornamental/Decorative Alekhan, 3. Geometrical Alekhan, and 4. Composite (Sookshma) Alekhan.',
      },
      {
        q_hi: 'वृत्त या वर्ग में आलेखन बनाते समय "संतुलन" और "लय" का क्या महत्व है?',
        q_en: 'Why are balance and rhythm important while composing an Alekhan in a circle or square?',
        a_hi: 'संतुलन से पूरे आकार में खाली व भरे स्थानों का समान वितरण रहता है तथा लयात्मक घुमावदार रेखाएँ फूल, कली व पत्तियों को आपस में जोड़कर आलेखन को आकर्षक बनाती हैं।',
        a_en: 'Balance distributes filled and empty space harmoniously across the shape, while rhythmic curves connect flowers, buds, and leaves seamlessly.',
      },
    ],
    medium_3m: [
      {
        q_hi: '16 सेमी व्यास के वृत्त में भारतीय पुष्प "कमल" का आलेखन बनाने के चरण लिखिए।',
        q_en: 'Write the step-by-step method to compose a Lotus Alekhan inside a 16 cm diameter circle.',
        a_hi: '1. माप: परकार में 8 सेमी त्रिज्या भरकर 16 सेमी व्यास का स्वच्छ वृत्त खींचें।\n2. रेखांकन: हल्की HB पेंसिल से लयात्मक S-आकार की मुख्य डंठल बनाएँ; मुख्य कमल का पुष्प, 2 कलियाँ, मुड़ी हुई पत्तियाँ तथा जल-तरंग या मछली का आलंकारिक संयोजन करें।\n3. रंगांकन: पृष्ठभूमि में हल्का पीला/आसमानी सपाट टोन भरें, कमल में गुलाबी-लाल व पत्तियों में हरे के 2–3 टोन देकर 0 या 1 नंबर ब्रश से बारीक गहरी आउटलाइन करें।',
        a_en: '1. Set compass to 8 cm radius to draw a neat 16 cm diameter circle.\n2. Sketch flowing S-curves with light HB pencil; compose a lotus bloom, buds, curling leaves, and stylized ripples/fish.\n3. Apply flat light background wash, paint lotus in pink/crimson tones and leaves in green shades, and finish with crisp 0/1-size brush outlines.',
      },
    ],
    long_5m: [
      {
        q_hi: 'UP बोर्ड परीक्षा में आलेखन कला के अंतर्गत अच्छे अंक प्राप्त करने हेतु प्रमुख रचना सिद्धांतों व 5 सावधानियों का वर्णन कीजिए।',
        q_en: 'Describe the core composition principles and 5 key precautions to score high in UP Board Alekhan.',
        a_hi: 'आलेखन रचना के सिद्धांत:\n1. सटीक ज्यामितीय आधार: प्रश्न में दिए गए व्यास/भुजा से 1 मिमी भी कम-ज्यादा न हो; रबर का न्यूनतम प्रयोग करें।\n2. उपयुक्त इकाई चयन: भारतीय पुष्प (कमल, गुलाब, गुड़हल, कनेर) के साथ उसकी ही असली पत्ती व कली बनाएँ—कभी कमल के साथ गुलाब की पत्ती न जोड़ें।\n3. लयात्मकता एवं भराव: धरातल का लगभग 60–70% भाग आकृतियों से और 30–40% भाग पृष्ठभूमि से संतुलित रहे।\n4. तीन जल रंगों की संगति: पृष्ठभूमि सदैव हल्की (Tint) और मुख्य पुष्प चटक या गहरे टोन में हों ताकि उभार आए।\n5. स्वच्छता व बारीक आउटलाइन: पृष्ठभूमि सूखने के बाद ही फूलों में रंग भरें; अंत में 0/1 नंबर गोल ब्रश से समान मोटाई की गहरी आउटलाइन करें।',
        a_en: 'Principles & Precautions for High Scores:\n1. Exact measurements using ruler and compass with minimal erasing.\n2. Botanical consistency: pair each Indian flower (Lotus/Rose/Hibiscus) with its authentic buds and leaves.\n3. Balanced fill: maintain ~65% motifs and ~35% negative background space.\n4. Harmonious 3-colour scheme: keep background light so the focal flower stands out vividly.\n5. Clean execution: let washes dry completely before detailing, and outline neatly with a fine No. 0/1 round brush.',
      },
    ],
    important_board: [
      {
        q_hi: 'आलेखन के किस हिस्से को सबसे पहले रंगना चाहिए और बारीक रेखा खींचने के लिए किस नंबर का ब्रश सबसे उपयुक्त है?',
        q_en: 'Which part of an Alekhan should be painted first, and which brush size is best for fine outlines?',
        a_hi: 'आलेखन में सदैव सबसे पहले "पृष्ठभूमि (Background / धरातल)" को हल्के सपाट रंग से चौड़े ब्रश (नंबर 4–6) द्वारा रंगना चाहिए। बारीक रेखा व आउटलाइन के लिए "0 नंबर" या "1 नंबर" का गोल ब्रश (Round Sable Brush) सर्वोत्तम होता है।',
        a_en: 'Always paint the background first using a flat light wash with a No. 4–6 brush. For fine lines and outlines, a No. 0 or No. 1 round brush is ideal.',
      },
    ],
    mcqs: [
      {
        q_hi: 'आलेखन में बारीक रेखा (आउटलाइन) खींचने के लिए किस नंबर के ब्रश का उपयोग सबसे उपयुक्त होता है?',
        q_en: 'Which brush number is most suitable for drawing fine outlines in Alekhan?',
        options_hi: ['नंबर 0 या 1', 'नंबर 6', 'नंबर 8', 'नंबर 12'],
        options_en: ['No. 0 or 1', 'No. 6', 'No. 8', 'No. 12'],
        correct: 'A',
        exp_hi: 'नंबर 0 और 1 के पतले गोल ब्रश से आलेखन की बारीक आउटलाइन और नसें स्पष्ट खींची जाती हैं।',
        exp_en: 'Thin round brushes No. 0 and No. 1 provide precision for crisp outlines and vein details.',
      },
      {
        q_hi: 'आलेखन का सर्वाधिक महत्वपूर्ण गुण कौन-सा माना जाता है?',
        q_en: 'Which is considered the most important quality of a good Alekhan?',
        options_hi: ['अत्यधिक गहरे काले रंग', 'लयबद्धता, संतुलन एवं आकर्षण', 'केवल सीधी रेखाएँ', 'बहुत छोटे अक्षर'],
        options_en: ['Heavy black patches', 'Rhythm, balance, and visual appeal', 'Only straight lines', 'Tiny text'],
        correct: 'B',
        exp_hi: 'लयात्मक रेखाएँ, संतुलित संयोजन और उत्तम रंग संगति आलेखन को आकर्षक बनाती हैं।',
        exp_en: 'Rhythmic lines, visual balance, and pleasing colour harmony make an Alekhan appealing.',
      },
      {
        q_hi: 'आलेखन की किस श्रेणी में प्राकृतिक, आलंकारिक और ज्यामितीय तीनों रूपों का समन्वय होता है?',
        q_en: 'Which type of Alekhan combines natural, ornamental, and geometric elements?',
        options_hi: ['प्राकृतिक आलेखन', 'ज्यामितीय आलेखन', 'सूक्ष्म आलेखन', 'रेखीय आलेखन'],
        options_en: ['Natural Alekhan', 'Geometrical Alekhan', 'Sookshma (Composite) Alekhan', 'Linear Alekhan'],
        correct: 'C',
        exp_hi: 'सूक्ष्म आलेखन में प्राकृतिक, आलंकारिक तथा ज्यामितीय तीनों का सुंदर समन्वय रहता है।',
        exp_en: 'Sookshma Alekhan blends natural motifs, decorative flair, and geometric structure.',
      },
      {
        q_hi: 'आलेखन में रंग भरने का सही क्रम क्या है?',
        q_en: 'What is the correct order for colouring an Alekhan?',
        options_hi: ['पहले आउटलाइन फिर धरातल', 'पहले धरातल (पृष्ठभूमि) फिर मुख्य आकृतियाँ और अंत में आउटलाइन', 'केवल पेंसिल से छाया', 'कहीं से भी शुरू करना'],
        options_en: ['Outline first then background', 'Background first, then motifs, and outline last', 'Only pencil shading', 'Random order'],
        correct: 'B',
        exp_hi: 'पहले हल्की पृष्ठभूमि, फिर फूल-पत्ती के रंग और सबसे अंत में गहरी बारीक आउटलाइन की जाती है।',
        exp_en: 'Paint the background wash first, colour the flowers/leaves next, and apply crisp outlines last.',
      },
    ],
    summary_hi: 'सटीक ज्यामितीय माप, भारतीय पुष्प की लयात्मक रचना, हल्की पृष्ठभूमि पर 3 जल रंगों की संगति और 0/1 नंबर ब्रश की स्वच्छ आउटलाइन श्रेष्ठ आलेखन की कुंजी है।',
    summary_en: 'Exact geometric framing, rhythmic Indian floral motifs, 3-colour harmony over a light ground, and crisp No. 0/1 outlines define top-scoring Alekhan.',
  },

  // Ch 3: Decorative Patterns — Textiles, Curtains, Saree Borders & Alpana
  {
    subject_id: 'drawing',
    chapter_number: 3,
    notes_hi:
      'चित्रकला (आलेखन कला) — अध्याय 3: सजावटी आलेखन — वस्त्र, पर्दा, साड़ी किनारा एवं फर्श अल्पना।\n\n' +
      '1. उपयोगिता के अनुसार आलेखन का डिज़ाइन:\n' +
      '   • साड़ी का किनारा (Saree Border) व आंचल: लंबाई में आयताकार पट्टी (जैसे 20×8 सेमी या 24×10 सेमी) जिसमें बेल-बूटे, कैरी (आंबी/Paisley), कमल या मोर की निरंतर आवृत्ति (Continuous Repeat) होती है।\n' +
      '   • खिड़की/दरवाज़े का पर्दा (Curtain) व चादर: ऊर्ध्वाधर (लंबे) आयत में नीचे की ओर भारी तथा ऊपर की ओर हल्का लयात्मक विस्तार।\n' +
      '   • मेज़पोश (Tablecloth) व तकिये का गिलाफ: वर्ग या आयत के चारों कोनों अथवा केंद्र में सममित पुष्प-सज्जा।\n' +
      '   • फर्श की अल्पना / रंगोली व छत का केंद्र: वृत्त, अष्टभुज या षट्भुज में केंद्र से बाहर की ओर खिलने वाला सममित आलेखन (4 या 8 आवृत्तियाँ)।\n' +
      '2. आवृत्ति (Repeat) तकनीक: ट्रेसिंग पेपर (बटर पेपर) पर एक चौथाई (1/4) या आधी (1/2) इकाई बनाकर कार्बन/पेंसिल से पलटकर (Mirror Flip) छापने से पूर्ण सममिति और समय की बचत होती है।\n' +
      '3. रंग चयन: फर्श अल्पना में उज्ज्वल व पारंपरिक रंग (लाल, पीला, सफेद, हरा); पर्दे व चादर में आँखों को सुहाने वाले कोमल व शीतल रंग संगति; साड़ी किनारे में चटक विरोधी या समीपवर्ती रंग संगति।',
    notes_en:
      'Art & Drawing Ch 3: Decorative Patterns — Textiles, Curtains, Saree Borders & Alpana.\n' +
      'Covers functional layout adaptations for Saree Borders (continuous linear repeat with paisley/floral vines), Curtains & Bedsheets (vertical rhythm), Tablecloths/Cushions (corner/centre symmetry), and Floor Alpana/Ceiling centres (radial symmetry in circles/polygons), plus tracing-paper mirror-repeat technique.',
    definitions_hi:
      '• किनारी आलेखन (Border Design): साड़ी, दुपट्टा या चादर के किनारों पर दो समांतर रेखाओं के मध्य लगातार दोहराया जाने वाला अलंकरण।\n' +
      '• अल्पना / रंगोली: शुभ अवसरों पर फर्श पर वृत्ताकार या ज्यामितीय रूप में बनाया जाने वाला पारंपरिक भारतीय लोक आलेखन।\n' +
      '• कैरी (आंबी / Paisley): भारतीय वस्त्र कला में प्रयुक्त आम के आकार का अत्यंत लोकप्रिय आलंकारिक रूपांकन।',
    definitions_en:
      '• Border Design: Repeating decorative band running between parallel edges of a saree or fabric.\n' +
      '• Alpana/Rangoli: Traditional Indian floor decoration with radial floral and geometric motifs.\n' +
      '• Paisley (Kairi): Iconic Indian mango-shaped ornamental motif widely used in textiles.',
    short_2m: [
      {
        q_hi: 'साड़ी के किनारे (Border) और फर्श के केंद्र (Alpana) के आलेखन की बनावट में क्या मूल अंतर होता है?',
        q_en: 'What is the basic structural difference between a Saree Border design and a Floor Alpana design?',
        a_hi: 'साड़ी के किनारे का आलेखन दो समांतर रेखाओं के बीच लंबाई में "रेखीय आवृत्ति" (Linear Repeat) में बनता है, जबकि फर्श की अल्पना वृत्त/वर्ग में केंद्र से चारों ओर "केंद्रीय सममिति" (Radial Symmetry) में बनती है।',
        a_en: 'A saree border uses linear horizontal repetition between parallel lines, whereas a floor Alpana uses radial symmetry radiating outward from the centre of a circle or square.',
      },
      {
        q_hi: 'आलेखन में ट्रेसिंग पेपर (Tracing Paper) का क्या उपयोग है?',
        q_en: 'What is the use of tracing paper in decorative Alekhan?',
        a_hi: 'ट्रेसिंग पेपर की मदद से आलेखन की एक मूल इकाई को बिना आकार बिगड़े दूसरी, तीसरी व चौथी आवृत्ति में पूर्णतः समान (सममित) रूप से छापा जा सकता है।',
        a_en: 'Tracing paper lets an artist transfer and mirror a single drafted motif accurately across symmetrical halves or quadrants.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'फर्श के मध्य भाग हेतु 18 सेमी व्यास के वृत्त में भारतीय पुष्प व हंस/मछली आधारित अल्पना आलेखन की योजना बनाइए।',
        q_en: 'Plan a floor Alpana composition with Indian flowers and swan/fish inside an 18 cm circle.',
        a_hi: '1. 9 सेमी त्रिज्या का वृत्त खींचकर उसे दो लंबवत व्यासों से 4 बराबर चतुर्थांशों (या 2 अर्द्धवृत्तों) में हल्की रेखा से बाँटें।\n2. एक इकाई में मध्य कमल, घुमावदार बेल, कलियाँ तथा किनारे के समांतर अलंकृत हंस/मछली बनाएँ और ट्रेसिंग द्वारा अन्य भागों में दोहराएँ।\n3. पारंपरिक उज्ज्वल रंग संगति (लाल/गेरुआ धरातल पर पीला, सफेद व हरा) भरकर स्वच्छ आउटलाइन करें।',
        a_en: '1. Draw a 9 cm radius circle and lightly divide it into 4 quadrants (or 2 halves).\n2. Compose a central lotus, curling stems, buds, and a stylized swan/fish in one unit and repeat symmetrically.\n3. Colour in traditional festive tones (terracotta/red ground with yellow, white, and green accents) and outline cleanly.',
      },
    ],
    long_5m: [
      {
        q_hi: 'विभिन्न उपयोगी वस्तुओं—साड़ी किनारा, पर्दा, मेज़पोश और छत का केंद्र—के लिए आलेखन तैयार करते समय आकार, इकाई और रंग चयन में किन बातों का ध्यान रखना चाहिए?',
        q_en: 'Explain how shape, motif placement, and colour selection vary when designing Alekhan for a saree border, curtain, tablecloth, and ceiling centre.',
        a_hi: '1. साड़ी का किनारा (Border): आयताकार पट्टी में ऊपर-नीचे दो पतली बॉर्डर पट्टियाँ छोड़ें; बीच में बेल, कैरी, छोटे फूल व पत्तियों की निरंतर लय बनाएँ। रंग चटक व सुरुचिपूर्ण हों।\n2. खिड़की/दरवाज़े का पर्दा (Curtain): ऊँचे आयत में नीचे की ओर घने बड़े फूल व ऊपर की ओर पतली लहराती बेलें बनाएँ ताकि ऊँचाई का सौंदर्य दिखे। कमरे के अनुकूल शीतल व हल्के रंग (आसमानी, हल्का हरा, क्रीम) चुनें।\n3. मेज़पोश व तकिया (Tablecloth/Cushion): वर्ग या आयत के चारों कोनों में सममित पुष्प गुच्छ या केंद्र में अंडाकार पुष्प रचना करें।\n4. छत का केंद्र व फर्श अल्पना: वृत्त या अष्टभुज के बीच में मुख्य फूल रखकर चारों दिशाओं में समान आवृत्तियाँ बनाएँ; छत के लिए हल्के आकर्षक रंग तथा फर्श के लिए चटक पारंपरिक रंग उपयुक्त रहते हैं।',
        a_en: '1. Saree Border: Frame top/bottom edges with fine bands and repeat paisley/floral vines continuously in vibrant tones.\n2. Curtain: Use a tall rectangle with heavier motifs at the bottom tapering upward in flowing vines using cool, soothing colours.\n3. Tablecloth/Cushion: Place symmetrical corner bouquets or a neat central medallion inside a square/rectangle.\n4. Ceiling Centre & Floor Alpana: Use radial symmetry inside a circle/octagon—soft airy shades for ceilings and rich traditional colours for floors.',
      },
    ],
    important_board: [
      {
        q_hi: 'आलेखन में "इकाई की आवृत्ति" (Repeat of Unit) क्यों आवश्यक मानी जाती है?',
        q_en: 'Why is repetition of a unit considered essential in decorative textile/border Alekhan?',
        a_hi: 'इकाई की आवृत्ति से वस्त्र, पर्दे, साड़ी किनारी या फर्श के बड़े क्षेत्र पर एकरूपता, सममिति और लयात्मक निरंतरता बनी रहती है, जिससे डिज़ाइन व्यवस्थित व व्यावसायिक दिखता है।',
        a_en: 'Repeating a unit ensures uniformity, symmetry, and rhythmic continuity across fabrics, borders, and floor designs.',
      },
    ],
    mcqs: [
      {
        q_hi: 'फर्श के मध्य भाग को सजाने के लिए किस ज्यामितीय आकार में आलेखन बनाना सर्वाधिक उपयुक्त होता है?',
        q_en: 'Which geometric shape is most suitable for decorating the centre of a floor (Alpana)?',
        options_hi: ['पतली रेखा', 'वृत्त या अष्टभुज', 'विषमबाहु त्रिभुज', 'खुला कोण'],
        options_en: ['Thin line', 'Circle or Octagon', 'Scalene triangle', 'Open angle'],
        correct: 'B',
        exp_hi: 'फर्श या छत के मध्य भाग में वृत्त, वर्ग या अष्टभुज में केंद्रीय सममित आलेखन सर्वाधिक सुंदर लगता है।',
        exp_en: 'Circular or octagonal radial designs best suit the centre of a floor or ceiling.',
      },
      {
        q_hi: 'निम्नलिखित में से कौन-सा रूपांकन (Motif) भारतीय साड़ी किनारे के आलेखन में अत्यंत प्रसिद्ध है?',
        q_en: 'Which motif is traditionally famous in Indian saree border designs?',
        options_hi: ['कैरी (आंबी) एवं कमल बेल', 'बिजली का खंभा', 'मशीन का पहिया', 'सीधी ग्रिड'],
        options_en: ['Paisley (Kairi) and Lotus vine', 'Electric pole', 'Machine gear', 'Plain grid'],
        correct: 'A',
        exp_hi: 'कैरी (आंबी), कमल, मोर और पुष्प बेलें भारतीय वस्त्र व साड़ी किनारी की पहचान हैं।',
        exp_en: 'Paisley (Kairi), lotus, peacock, and floral vines are hallmark motifs of Indian textiles.',
      },
      {
        q_hi: 'किनारी आलेखन (Border Design) किस आकृति में तैयार किया जाता है?',
        q_en: 'In which geometric form is a Border Design composed?',
        options_hi: ['वृत्त', 'समांतर आयताकार पट्टी', 'अर्द्धवृत्त', 'पंचभुज'],
        options_en: ['Circle', 'Parallel rectangular strip', 'Semicircle', 'Pentagon'],
        correct: 'B',
        exp_hi: 'किनारी आलेखन दो समांतर रेखाओं के बीच आयताकार पट्टी में बनाया जाता है।',
        exp_en: 'Border designs are created along a rectangular strip bounded by parallel lines.',
      },
      {
        q_hi: 'आलेखन में किसी इकाई को हूबहू दोहराने के लिए किस सामग्री की सहायता ली जाती है?',
        q_en: 'Which material helps repeat a drafted Alekhan unit identically?',
        options_hi: ['रेगमाल', 'ट्रेसिंग पेपर (बटर पेपर)', 'लोहे की चादर', 'गोंद'],
        options_en: ['Sandpaper', 'Tracing paper (Butter paper)', 'Iron sheet', 'Glue'],
        correct: 'B',
        exp_hi: 'ट्रेसिंग पेपर से मूल इकाई को दूसरे भागों में बिल्कुल समान सममिति के साथ उतारा जाता है।',
        exp_en: 'Tracing paper allows accurate symmetrical transfer of a design unit.',
      },
    ],
    summary_hi: 'साड़ी किनारी (रेखीय आवृत्ति), पर्दा (ऊर्ध्वाधर लय), मेज़पोश (कोने/केंद्र) और अल्पना (वृत्ताकार सममिति) के अनुसार इकाई व रंग संगति चुनना सजावटी आलेखन की विशेषता है।',
    summary_en: 'Adapting linear repeats for borders, vertical flow for curtains, corner symmetry for table linen, and radial symmetry for Alpana defines decorative design.',
  },

  // Ch 4: Nature Landscape — Perspective, Village Scene & Sunrise
  {
    subject_id: 'drawing',
    chapter_number: 4,
    notes_hi:
      'चित्रकला (प्राकृतिक दृश्य चित्रण) — अध्याय 4: प्राकृतिक दृश्य चित्रण — परिप्रेक्ष्य, ग्रामीण परिवेश एवं सूर्योदय।\n\n' +
      '1. प्राकृतिक दृश्य चित्रण (Landscape Painting): प्रकृति के खुले दृश्यों—सूर्योदय/सूर्यास्त, नदी का किनारा, नाव, झोपड़ियाँ, वृक्ष, खेत, पर्वत, मंदिर व ग्रामीण जनजीवन—का सजीव और संतुलित चित्रण।\n' +
      '2. परिप्रेक्ष्य (Perspective / दृष्टि-क्रम) के नियम:\n' +
      '   • रैखिक परिप्रेक्ष्य (Linear Perspective): दर्शक के पास की वस्तुएँ बड़ी व स्पष्ट तथा दूर की वस्तुएँ क्रमशः छोटी दिखती हैं; समांतर सड़क/नदी की रेखाएँ दूर "विलोपन बिंदु" (Vanishing Point) पर मिलती प्रतीत होती हैं।\n' +
      '   • वायवीय परिप्रेक्ष्य (Aerial Perspective): वायुमंडल की धुंध के कारण दूर के पर्वत व वृक्ष हल्के, धुंधले व नीलाभ (शीतल) दिखते हैं, जबकि पास की वस्तुएँ गहरे व स्पष्ट रंगों में दिखती हैं।\n' +
      '3. क्षितिज रेखा (Horizon Line): वह काल्पनिक रेखा जहाँ आकाश और पृथ्वी मिलते प्रतीत होते हैं। संतुलित दृश्य हेतु इसे कागज़ के ठीक बीच में न खींचकर 1/3 ऊपर या 1/3 नीचे (Rule of Thirds) रखना श्रेष्ठ होता है।\n' +
      '4. दृश्य के तीन धरातल (Three Planes): (i) अग्रभूमि (Foreground — पास के बड़े पेड़, घास, मानव/पशु आकृति, पगडंडी), (ii) मध्यभूमि (Midground — झोपड़ियाँ, नदी, नाव, खेत), (iii) पृष्ठभूमि (Background — दूर के पहाड़, क्षितिज, आकाश व उगता सूर्य)।\n' +
      '5. सूर्योदय व सूर्यास्त के रंग: उगते सूर्य के आसपास पीला, हल्का नारंगी व सिंदूरी आभा तथा आकाश के ऊपरी हिस्से में हल्का नीला/बैंगनी रंग; पानी में सूर्य व झोपड़ी का हल्का परावर्तन (Reflection) दृश्य को जीवंत बनाता है।',
    notes_en:
      'Art & Drawing Ch 4: Nature Landscape — Perspective, Village Scene & Sunrise.\n' +
      'Explains Linear Perspective (vanishing point, diminishing size) and Aerial Perspective (distant mountains softer & cooler), Horizon Line & Rule of Thirds, three depth planes (Foreground, Midground, Background), village elements (huts, trees, river, boat, human figures), and warm sunrise/sunset colour washes with water reflections.',
    definitions_hi:
      '• क्षितिज रेखा (Horizon Line): वह काल्पनिक क्षैतिज रेखा जहाँ दूर आकाश और धरती मिलते हुए दिखाई देते हैं।\n' +
      '• परिप्रेक्ष्य (Perspective): द्वि-आयामी कागज़ पर त्रि-आयामी दूरी और गहराई का आभास उत्पन्न करने का सिद्धांत।\n' +
      '• अग्रभूमि (Foreground): दृश्य का दर्शक के सबसे निकट वाला भाग, जहाँ वस्तुएँ बड़ी, स्पष्ट व गहरे रंग की होती हैं।',
    definitions_en:
      '• Horizon Line: Imaginary eye-level line where sky appears to meet earth.\n' +
      '• Perspective: Technique of creating 3D depth and distance on a 2D sheet.\n' +
      '• Aerial Perspective: Softening and cooling of distant colours due to atmospheric haze.',
    short_2m: [
      {
        q_hi: 'प्राकृतिक दृश्य चित्रण में "रैखिक परिप्रेक्ष्य" और "वायवीय परिप्रेक्ष्य" में क्या अंतर है?',
        q_en: 'Distinguish between Linear Perspective and Aerial Perspective in landscape painting.',
        a_hi: 'रैखिक परिप्रेक्ष्य में दूर जाने पर वस्तुओं का आकार छोटा होता जाता है और रेखाएँ विलोपन बिंदु पर मिलती हैं, जबकि वायवीय परिप्रेक्ष्य में दूर की वस्तुओं के रंग हल्के, धुंधले व नीलाभ हो जाते हैं।',
        a_en: 'Linear perspective makes objects appear smaller with distance toward a vanishing point, while aerial perspective makes distant forms lighter, softer, and cooler in colour.',
      },
      {
        q_hi: 'क्षितिज रेखा (Horizon Line) क्या है? इसे चित्र में कहाँ बनाना उचित रहता है?',
        q_en: 'What is the Horizon Line? Where is it best placed in a landscape?',
        a_hi: 'जहाँ आकाश और धरती मिलते प्रतीत होते हैं, उसे क्षितिज रेखा कहते हैं। सुंदर संयोजन के लिए इसे आयत के ठीक बीच में न बनाकर लगभग एक-तिहाई ऊपर या नीचे बनाना चाहिए।',
        a_en: 'The horizon line is where sky meets earth. For strong composition, place it roughly one-third from the top or bottom rather than dead centre.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'प्राकृतिक दृश्य के तीन धरातलों (अग्रभूमि, मध्यभूमि, पृष्ठभूमि) को ग्रामीण सूर्योदय के उदाहरण से समझाइए।',
        q_en: 'Explain Foreground, Midground, and Background using a rural sunrise scene.',
        a_hi: '1. पृष्ठभूमि (Background): आकाश में उगता सूर्य, उड़ते पक्षी और क्षितिज पर हल्के नीले-बैंगनी रंग की दूर की पहाड़ियाँ।\n2. मध्यभूमि (Midground): बहती नदी, नदी में चलती नाव, किनारे पर बनी ग्रामीण झोपड़ियाँ और खेत।\n3. अग्रभूमि (Foreground): पास का एक बड़ा घना वृक्ष, पगडंडी, हरी घास-झाड़ियाँ और सिर पर घड़ा ले जाती ग्रामीण महिला/किसान की आकृति।',
        a_en: '1. Background: Rising sun, warm sky wash, distant birds, and pale bluish hills along the horizon.\n2. Midground: Flowing river with a boat, thatched village huts, and fields.\n3. Foreground: Large detailed tree, footpath, dark grasses, and human/cattle figures.',
      },
    ],
    long_5m: [
      {
        q_hi: '20×15 सेमी के आयत में "प्रातःकालीन ग्रामीण नदी किनारे का दृश्य" चित्रित करने की संपूर्ण रचना व रंग योजना का वर्णन कीजिए।',
        q_en: 'Describe the complete composition and colour scheme for a 20×15 cm "Morning Rural Riverside Scene".',
        a_hi: '1. रेखांकन (2H/HB पेंसिल): 20×15 सेमी का स्वच्छ आयत बनाएँ। ऊपर से लगभग 1/3 स्थान पर क्षितिज रेखा खींचें। पृष्ठभूमि में हल्के पहाड़ व उगता सूर्य, मध्यभूमि में वक्र आकार में बहती नदी, किनारे पर 2 झोपड़ियाँ व नाव तथा अग्रभूमि में एक ओर बड़ा वृक्ष व सिर पर टोकरी/घड़ा लिए ग्रामीण आकृति बनाएँ।\n2. रंग क्रम (पीछे से आगे की ओर — Back to Front):\n   • आकाश: गीले कागज़ पर ऊपर हल्का नीला और सूर्य के पास पीला व हल्का नारंगी मिलाएँ (सूर्य को कागज़ का सफेद/हल्का पीला छोड़ें)।\n   • दूर के पहाड़: हल्का बैंगनी-नीला।\n   • नदी का जल: आकाश के रंगों की क्षैतिज लकीरों से परावर्तन दिखाएँ।\n   • झोपड़ियाँ व पेड़: छप्पर में गेरुआ/पीला-भूरा, दीवारों पर हल्का मटमैला व छाया में गहरा भूरा; पेड़ों में प्रकाश की ओर धानी-पीला तथा छाया की ओर गहरा हरा-नीला।\n3. सावधानी: मानव आकृति व झोपड़ी में परिप्रेक्ष्य का सही अनुपात रखें तथा रंगों को पारदर्शी व सजीव बनाए रखें।',
        a_en: '1. Sketch: Draw a neat 20×15 cm rectangle, place horizon at upper one-third, sketch distant hills & rising sun (background), curving river, boat & two huts (midground), and a large tree plus villager figure (foreground).\n2. Painting Order (Back to Front): Apply wet-on-wet yellow-orange-blue sunrise sky; paint distant hills pale violet-blue; paint water with horizontal reflections; colour huts in ochre/brown with cast shadows; build foliage from bright yellow-green highlights to deep blue-green shadows.\n3. Ensure realistic perspective proportions and clean brushwork.',
      },
    ],
    important_board: [
      {
        q_hi: 'प्राकृतिक दृश्य चित्रण में रंग भरने की शुरुआत किस भाग से की जाती है और क्यों?',
        q_en: 'Which part of a landscape painting is coloured first and why?',
        a_hi: 'रंग भरने की शुरुआत सदैव सबसे दूर के भाग—आकाश (पृष्ठभूमि)—से की जाती है और फिर क्रमशः पहाड़, नदी, मध्यभूमि तथा अंत में अग्रभूमि (पास के पेड़ व आकृतियाँ) रंगी जाती हैं, ताकि गहरे रंग हल्के आकाश को गंदा न करें।',
        a_en: 'Always paint from back to front—starting with the sky/background, then hills, midground, and finally dark foreground details—so dark pigments do not muddy the light sky.',
      },
    ],
    mcqs: [
      {
        q_hi: 'जिस काल्पनिक रेखा पर आकाश और पृथ्वी मिलते हुए प्रतीत होते हैं, उसे क्या कहते हैं?',
        q_en: 'The imaginary line where the sky and earth appear to meet is called:',
        options_hi: ['लंब रेखा', 'क्षितिज रेखा (Horizon Line)', 'स्पर्श रेखा', 'कर्ण रेखा'],
        options_en: ['Perpendicular line', 'Horizon Line', 'Tangent line', 'Diagonal line'],
        correct: 'B',
        exp_hi: 'आकाश और धरती के मिलन की काल्पनिक रेखा को क्षितिज रेखा (Horizon Line) कहते हैं।',
        exp_en: 'The meeting line of sky and earth is called the Horizon Line.',
      },
      {
        q_hi: 'प्राकृतिक दृश्य में दूर की पहाड़ियों और वृक्षों को किस प्रकार के रंगों से दिखाया जाता है?',
        q_en: 'How should distant hills and trees be painted in a landscape?',
        options_hi: ['गाढ़े काले रंग से', 'हल्के, धुंधले एवं नीलाभ (शीतल) रंगों से', 'चमकीले लाल रंग से', 'बिना रंग के'],
        options_en: ['Thick black', 'Light, soft, bluish (cool) tones', 'Bright crimson', 'Uncoloured'],
        correct: 'B',
        exp_hi: 'वायवीय परिप्रेक्ष्य के कारण दूर की वस्तुएँ हल्के, धुंधले व नीलाभ रंगों में दिखाई देती हैं।',
        exp_en: 'Aerial perspective makes distant hills appear lighter, softer, and cooler (bluish).',
      },
      {
        q_hi: 'सूर्योदय के आकाश का चित्रण करने के लिए मुख्यतः किन रंगों का प्रयोग किया जाता है?',
        q_en: 'Which colours are primarily used to paint a sunrise sky?',
        options_hi: ['काला और गहरा भूरा', 'पीला, हल्का नारंगी, गुलाबी व हल्का नीला', 'केवल गहरा हरा', 'सफेद और काला'],
        options_en: ['Black and dark brown', 'Yellow, soft orange, pink, and pale blue', 'Only dark green', 'Black and white'],
        correct: 'B',
        exp_hi: 'सूर्योदय की आभा के लिए सूर्य के पास पीला-नारंगी और ऊपरी आकाश में हल्का नीला-गुलाबी टोन श्रेष्ठ होता है।',
        exp_en: 'Yellow and soft orange near the sun blending into pale blue/pink above depicts sunrise naturally.',
      },
      {
        q_hi: 'परिप्रेक्ष्य (Perspective) के नियम के अनुसार दर्शक से दूर जाती हुई रेल की पटरियाँ या सड़क कैसी प्रतीत होती हैं?',
        q_en: 'According to linear perspective, parallel road edges or railway tracks receding into the distance appear to:',
        options_hi: ['चौड़ी होती जाती हैं', 'संकीर्ण होकर एक बिंदु पर मिलती प्रतीत होती हैं', 'ऊपर उठती हैं', 'समान चौड़ी रहती हैं'],
        options_en: ['Widen apart', 'Converge toward a vanishing point', 'Curve upward', 'Stay equal width'],
        correct: 'B',
        exp_hi: 'रैखिक परिप्रेक्ष्य में समांतर रेखाएँ दूर क्षितिज के विलोपन बिंदु (Vanishing Point) पर मिलती प्रतीत होती हैं।',
        exp_en: 'Parallel receding lines appear to converge at a vanishing point on the horizon.',
      },
    ],
    summary_hi: 'सफल प्राकृतिक दृश्य में क्षितिज रेखा, रैखिक-वायवीय परिप्रेक्ष्य, तीन धरातल (पृष्ठभूमि → मध्यभूमि → अग्रभूमि) और सजीव प्रकाश-छाया आवश्यक हैं।',
    summary_en: 'Effective landscapes rely on proper horizon placement, linear & aerial perspective, back-to-front painting across three planes, and realistic light-shadow.',
  },

  // Ch 5: Watercolour, Poster Colour & Pastel Shading Techniques
  {
    subject_id: 'drawing',
    chapter_number: 5,
    notes_hi:
      'चित्रकला — अध्याय 5: जल रंग, पोस्टर रंग एवं पेस्टल रंग तकनीक।\n\n' +
      '1. जल रंग (Watercolour — पारदर्शी माध्यम / Transparent Medium):\n' +
      '   • जल रंग पारदर्शी होते हैं; इनमें सफेद रंग का प्रयोग कम करके कागज़ की सफेदी से प्रकाश दिखाया जाता है। सदैव "हल्के से गहरे" (Light to Dark) की ओर रंगते हैं।\n' +
      '   • तकनीकें: (क) वॉश तकनीक (Flat Wash & Graded Wash — आकाश व जल हेतु), (ख) गीले पर गीला (Wet-on-Wet — बादल, सूर्योदय व कोमल मिश्रण), (ग) गीले पर सूखा (Wet-on-Dry — स्पष्ट किनारे व विवरण), (घ) ड्राई ब्रश (Dry Brush — घास, वृक्ष की छाल व जल की चमक)।\n' +
      '2. पोस्टर रंग (Poster Colour — अपारदर्शी माध्यम / Opaque Medium):\n' +
      '   • पोस्टर रंग गाढ़े व अपारदर्शी होते हैं; इनमें सफेद रंग मिलाकर हल्के टोन (Tint) बनाए जाते हैं और गहरे रंग के ऊपर हल्का रंग चढ़ाया जा सकता है। यह आलेखन (Alekhan) के लिए अत्यंत लोकप्रिय है क्योंकि धरातल सपाट व चटक बनता है।\n' +
      '3. पेस्टल रंग (Pastel Colours — सूखा माध्यम / Dry Medium):\n' +
      '   • दो प्रकार: (i) सूखे/सॉफ्ट पेस्टल (खुरदुरे कागज़ पर उँगली या रुई से कोमल मिश्रण; अंत में फिक्सेटिव स्प्रे), (ii) ऑयल पेस्टल (चटक व मोमी प्रभाव; स्क्रैपिंग व लेयरिंग)।\n' +
      '4. ब्रश व कागज़ की देखभाल: जल/पोस्टर रंग हेतु मोटा दानेदार कार्ट्रिज या हैंडमेड पेपर; गोल ब्रश (0–12) बारीक व सामान्य कार्य के लिए और चपटा (Flat) ब्रश बड़े धरातल/आकाश के लिए। काम के बाद ब्रश को स्वच्छ पानी में धोकर ऊपर की ओर मुँह रखकर सुखाएँ।',
    notes_en:
      'Art & Drawing Ch 5: Watercolour, Poster Colour & Pastel Shading Techniques.\n' +
      'Distinguishes transparent Watercolour (Light-to-Dark; Flat/Graded Wash, Wet-on-Wet, Wet-on-Dry, Dry Brush) from opaque Poster Colour (flat opaque coverage ideal for Alekhan) and dry/oil Pastels (blending on textured paper), plus paper selection and brush maintenance.',
    definitions_hi:
      '• पारदर्शी रंग (Transparent Colour): ऐसे रंग जिनसे नीचे का कागज़ व पूर्व परत झलकती है (जैसे जल रंग / Watercolour)।\n' +
      '• अपारदर्शी रंग (Opaque Colour): गाढ़े रंग जो नीचे की सतह को पूरी तरह ढक लेते हैं (जैसे पोस्टर रंग व ऐक्रेलिक रंग)।\n' +
      '• वॉश तकनीक (Wash Technique): कागज़ पर पानी की सहायता से रंग की हल्की, समतल या क्रमिक (हल्के से गहरे) परत फैलाना।',
    definitions_en:
      '• Transparent Medium: Pigment allowing underlying paper/layers to glow through (Watercolour).\n' +
      '• Opaque Medium: Thick pigment that covers layers underneath completely (Poster Colour).\n' +
      '• Graded Wash: Smooth transition of a watercolour tone from dark to light.',
    short_2m: [
      {
        q_hi: 'जल रंग (Watercolour) और पोस्टर रंग (Poster Colour) में दो मुख्य अंतर लिखिए।',
        q_en: 'State two key differences between Watercolour and Poster Colour.',
        a_hi: '1. जल रंग पारदर्शी (Transparent) होते हैं और इनमें हल्के से गहरे की ओर रंग भरा जाता है।\n2. पोस्टर रंग अपारदर्शी (Opaque) होते हैं; इनमें सफेद रंग मिलाकर हल्के टोन बनाए जाते हैं और ये सपाट धरातल (आलेखन) के लिए उत्तम होते हैं।',
        a_en: '1. Watercolours are transparent and painted light-to-dark without white pigment.\n2. Poster colours are opaque, mixed with white for tints, and give smooth flat finishes ideal for Alekhan.',
      },
      {
        q_hi: '"गीले पर गीला" (Wet-on-Wet) तकनीक क्या है? यह कहाँ उपयोगी है?',
        q_en: 'What is the "Wet-on-Wet" technique and where is it used?',
        a_hi: 'पहले से गीले किए गए कागज़ पर गीला रंग लगाना Wet-on-Wet तकनीक है। इससे रंग स्वाभाविक रूप से घुलते हैं—यह आकाश, बादल, सूर्योदय और नदी की पृष्ठभूमि में अत्यंत उपयोगी है।',
        a_en: 'Applying wet pigment onto dampened paper so colours blend softly is Wet-on-Wet—ideal for skies, clouds, sunrises, and soft backgrounds.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'पेस्टल रंगों के प्रकार बताइए तथा पेस्टल रंग का प्रयोग करते समय बरती जाने वाली तीन सावधानियाँ लिखिए।',
        q_en: 'Name the types of pastel colours and state three precautions while working with pastels.',
        a_hi: 'पेस्टल रंग दो प्रकार के होते हैं: (1) सूखे (Soft/Dry) पेस्टल, और (2) ऑयल (Oil) पेस्टल।\nतीन सावधानियाँ:\n1. चिकने कागज़ की बजाय हल्का खुरदुरा (दानेदार) कार्ट्रिज या टिंटेड पेपर उपयोग करें।\n2. पहले हल्के रंग लगाएँ फिर गहरे रंगों से छाया दें ताकि रंग गंदे न हों।\n3. सूखे पेस्टल चित्र को खराब होने से बचाने हेतु बटर पेपर से ढकें या फिक्सेटिव (Fixative) का हल्का छिड़काव करें।',
        a_en: 'Types: Soft (Dry) Pastels and Oil Pastels.\nPrecautions: (1) Use slightly textured paper to hold pigment, (2) apply light shades before dark ones to avoid muddiness, and (3) protect finished dry pastel work with fixative or butter paper.',
      },
    ],
    long_5m: [
      {
        q_hi: 'जल रंग (Watercolour) की चार प्रमुख तकनीकों (वॉश, गीले पर गीला, गीले पर सूखा, ड्राई ब्रश) का उपयोग सहित विस्तार से वर्णन कीजिए।',
        q_en: 'Explain four major watercolour techniques (Wash, Wet-on-Wet, Wet-on-Dry, Dry Brush) with their artistic uses.',
        a_hi: '1. वॉश तकनीक (Flat & Graded Wash): चपटे या मोटे गोल ब्रश से एकसमान (Flat) या ऊपर से नीचे धीरे-धीरे हल्का होता (Graded) रंग फैलाना। उपयोग—आलेखन की पृष्ठभूमि, खुला आकाश और शांत झील।\n2. गीले पर गीला (Wet-on-Wet): कागज़ को साफ पानी से नम कर उस पर रंग छोड़ना ताकि किनारे कोमल व धुंधले बनें। उपयोग—बादल, कोहरा, सूर्योदय की लालिमा व दूर के पर्वत।\n3. गीले पर सूखा (Wet-on-Dry): सूखे कागज़ या सूखी परत पर गीले रंग से स्पष्ट आकार बनाना। उपयोग—झोपड़ी की छत, नाव, पेड़ के तने, फूलों की पंखुड़ियाँ व बारीक विवरण।\n4. ड्राई ब्रश (Dry Brush): ब्रश में कम पानी व गाढ़ा रंग लेकर खुरदुरे कागज़ पर हल्के हाथ से चलाना जिससे दानेदार प्रभाव (Texture) आता है। उपयोग—वृक्ष की छाल, घास के तिनके और जल पर धूप की चमक।',
        a_en: '1. Flat & Graded Wash: Evenly spreading or smoothly fading pigment across damp paper—used for skies and Alekhan backgrounds.\n2. Wet-on-Wet: Dropping wet colour onto damp paper for soft, diffused blends—ideal for clouds, mist, and sunrises.\n3. Wet-on-Dry: Painting onto dry paper for sharp, crisp edges—used for huts, boats, petals, and outlines.\n4. Dry Brush: Dragging a nearly dry brush over textured paper to create broken texture—ideal for tree bark, grass, and water sparkles.',
      },
    ],
    important_board: [
      {
        q_hi: 'जल रंग (Watercolour) में रंग भरते समय किन दो जल पात्रों (Water Bowls) का प्रयोग करने की सलाह दी जाती है?',
        q_en: 'Why is it advisable to keep two water bowls while painting with watercolours?',
        a_hi: 'एक पात्र का पानी ब्रश से गंदा रंग धोने के लिए और दूसरे पात्र का स्वच्छ पानी नए हल्के रंग घोलने व वॉश लगाने के लिए रखा जाता है। इससे रंग मटमैले नहीं होते और चित्र में चमक बनी रहती है।',
        a_en: 'One bowl is used to rinse dirty pigment off brushes and the second stays clean for mixing fresh tints and clear washes, keeping colours bright and unmuddied.',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से कौन-सा रंग माध्यम "पारदर्शी" (Transparent) होता है?',
        q_en: 'Which of the following colour media is transparent?',
        options_hi: ['पोस्टर रंग', 'जल रंग (Watercolour)', 'तैल रंग (गाढ़ा)', 'पेस्टल रंग'],
        options_en: ['Poster colour', 'Watercolour', 'Thick oil colour', 'Pastel colour'],
        correct: 'B',
        exp_hi: 'जल रंग (Watercolour) पारदर्शी माध्यम है जिसमें कागज़ की सफेदी नीचे से झलकती है।',
        exp_en: 'Watercolour is a transparent medium letting white paper glow through.',
      },
      {
        q_hi: 'पोस्टर रंग (Poster Colour) किस प्रकृति के होते हैं?',
        q_en: 'What is the nature of Poster Colours?',
        options_hi: ['पारदर्शी (Transparent)', 'अपारदर्शी (Opaque)', 'रंगहीन', 'तैलीय'],
        options_en: ['Transparent', 'Opaque', 'Colourless', 'Oily'],
        correct: 'B',
        exp_hi: 'पोस्टर रंग अपारदर्शी (Opaque) होते हैं और आलेखन में सपाट व गाढ़ा प्रभाव देते हैं।',
        exp_en: 'Poster colours are opaque and give flat, solid coverage.',
      },
      {
        q_hi: 'पेस्टल रंग से चित्रण के लिए किस प्रकार का कागज़ सबसे उपयुक्त होता है?',
        q_en: 'Which type of paper is best suited for pastel drawing?',
        options_hi: ['चिकना प्लास्टिक पेपर', 'हल्का खुरदुरा (दानेदार) कागज़', 'अखबारी कागज़', 'चिकना बटर पेपर'],
        options_en: ['Glossy plastic sheet', 'Slightly rough/textured paper', 'Newsprint', 'Smooth butter paper'],
        correct: 'B',
        exp_hi: 'खुरदुरे कागज़ के दानों में सूखे व ऑयल पेस्टल रंग अच्छी तरह पकड़ बनाते हैं।',
        exp_en: 'Textured paper tooth holds pastel pigment effectively.',
      },
      {
        q_hi: 'जल रंग से आकाश या बड़ा धरातल रंगने के लिए किस प्रकार का ब्रश अधिक उपयोगी है?',
        q_en: 'Which brush is most useful for painting large skies or washes in watercolour?',
        options_hi: ['नंबर 0 गोल ब्रश', 'चौड़ा चपटा (Flat) या मोटा गोल ब्रश', 'केवल पेंसिल', 'टूथपिक'],
        options_en: ['No. 0 round brush', 'Broad flat or large round brush', 'Only pencil', 'Toothpick'],
        correct: 'B',
        exp_hi: 'चौड़े चपटे (Flat) या मोटे गोल ब्रश (नंबर 8–12) से वॉश बिना धब्बे के एकसमान लगता है।',
        exp_en: 'A broad flat or large round brush applies smooth, streak-free washes.',
      },
    ],
    summary_hi: 'पारदर्शी जल रंग (हल्के से गहरे वॉश), अपारदर्शी पोस्टर रंग (सपाट आलेखन) और खुरदुरे कागज़ पर पेस्टल तकनीक का सही चुनाव चित्र में निखार लाता है।',
    summary_en: 'Choosing transparent watercolours for landscapes, opaque poster colours for Alekhan, and textured paper for pastels elevates artwork quality.',
  },

  // Ch 6: Geometric Constructions — Angles, Triangles, Polygons & Circles
  {
    subject_id: 'drawing',
    chapter_number: 6,
    notes_hi:
      'चित्रकला (प्राविधिक कला) — अध्याय 6: ज्यामितीय रचनाएँ — कोण, त्रिभुज, बहुभुज एवं वृत्त निर्माण।\n\n' +
      '1. प्राविधिक कला के मुख्य उपकरण: पटरी (Scale), परकार (Compass), चाँदा (Protractor), सेट-स्क्वायर (Set-squares 30°-60°-90° व 45°-45°-90°) और 2H/HB पेंसिल। रचना रेखाएँ सदैव हल्की (बिंदुदार) और अभीष्ट आकृति गहरी व स्पष्ट होनी चाहिए।\n' +
      '2. कोण व रेखा के मूल तथ्य:\n' +
      '   • समकोण = 90°, सरल/ऋजु कोण = 180°, संपूर्ण कोण = 360°, न्यूनकोण (< 90°), अधिककोण (90° से 180° के बीच)।\n' +
      '   • परकार से बिना चाँदे के बनाए जाने वाले कोण: 60°, 120°, 30°, 90°, 45°, 75°, 105°, 135°, 15° आदि।\n' +
      '3. त्रिभुज व वृत्त रचनाएँ:\n' +
      '   • त्रिभुज के तीनों अंतःकोणों का योग = 180°; समबाहु त्रिभुज का प्रत्येक कोण = 60°।\n' +
      '   • परिवृत्त (Circumcircle): त्रिभुज की दो भुजाओं के लंब समद्विभाजक (Perpendicular Bisectors) के कटान बिंदु (परिकेंद्र) से तीनों शीर्षों को छूता हुआ वृत्त।\n' +
      '   • अंतःवृत्त (Incircle): त्रिभुज के दो कोणों के कोण-समद्विभाजक (Angle Bisectors) के कटान बिंदु (अंतःकेंद्र) से तीनों भुजाओं को स्पर्श करता हुआ वृत्त।\n' +
      '4. समबहुभुज (Regular Polygons — समपंचभुज, समषट्भुज, समअष्टभुज):\n' +
      '   • n भुजाओं वाले समबहुभुज के प्रत्येक अंतःकोण का मान = [(n − 2) × 180°] / n।\n' +
      '   • वर्ग (n=4) → 90°; समपंचभुज (n=5) → 108°; समषट्भुज (n=6) → 120° (वृत्त की त्रिज्या से परिधि को 6 बराबर भागों में बाँटकर बनता है); समअष्टभुज (n=8) → 135°।',
    notes_en:
      'Technical Drawing Ch 6: Geometric Constructions — Angles, Triangles, Polygons & Circles.\n' +
      'Covers drafting tools (compass, ruler, set-squares, 2H/HB pencils), angle classification and compass-constructed angles (60°, 90°, 45°, 30°, 75°, 120°), Triangle Circumcircle (perpendicular bisectors of sides) vs Incircle (angle bisectors), and Regular Polygons using interior angle formula [(n−2)×180°]/n (Pentagon 108°, Hexagon 120°, Octagon 135°).',
    definitions_hi:
      '• परिवृत्त (Circumcircle): वह वृत्त जो किसी त्रिभुज या बहुभुज के सभी शीर्षों (Vertices) से होकर गुजरता है।\n' +
      '• अंतःवृत्त (Incircle): वह वृत्त जो किसी त्रिभुज की तीनों भुजाओं को अंदर से स्पर्श करता है।\n' +
      '• समबहुभुज (Regular Polygon): ऐसी बंद आकृति जिसकी सभी भुजाएँ बराबर तथा सभी अंतःकोण समान हों।',
    definitions_en:
      '• Circumcircle: Circle passing through all vertices of a triangle/polygon.\n' +
      '• Incircle: Circle tangent internally to all sides of a triangle.\n' +
      '• Regular Polygon: Closed plane figure with all sides and interior angles equal.',
    short_2m: [
      {
        q_hi: 'समपंचभुज (Regular Pentagon) और समषट्भुज (Regular Hexagon) के प्रत्येक अंतःकोण का मान ज्ञात कीजिए।',
        q_en: 'Find the measure of each interior angle of a regular pentagon and a regular hexagon.',
        a_hi: 'सूत्र: प्रत्येक अंतःकोण = [(n − 2) × 180°] / n\n• समपंचभुज (n = 5): [(5 − 2) × 180°] / 5 = 540° / 5 = 108°।\n• समषट्भुज (n = 6): [(6 − 2) × 180°] / 6 = 720° / 6 = 120°।',
        a_en: 'Formula: [(n − 2) × 180°] / n\n• Regular Pentagon (n = 5): 540° / 5 = 108°.\n• Regular Hexagon (n = 6): 720° / 6 = 120°.',
      },
      {
        q_hi: 'किसी त्रिभुज का परिवृत्त (Circumcircle) और अंतःवृत्त (Incircle) खींचने के लिए केंद्र कैसे ज्ञात किया जाता है?',
        q_en: 'How are the centres located to construct the circumcircle and incircle of a triangle?',
        a_hi: '• परिवृत्त का केंद्र (परिकेंद्र): किन्हीं दो भुजाओं के लंब समद्विभाजकों के प्रतिच्छेद बिंदु से मिलता है।\n• अंतःवृत्त का केंद्र (अंतःकेंद्र): किन्हीं दो अंतःकोणों के कोण-समद्विभाजकों के प्रतिच्छेद बिंदु से मिलता है।',
        a_en: '• Circumcentre: Intersection of perpendicular bisectors of any two sides.\n• Incentre: Intersection of angle bisectors of any two interior angles.',
      },
    ],
    medium_3m: [
      {
        q_hi: '4 सेमी भुजा के एक समषट्भुज (Regular Hexagon) की रचना परकार व पटरी की सहायता से करने की विधि लिखिए।',
        q_en: 'Write the steps to construct a regular hexagon of side 4 cm using compass and ruler.',
        a_hi: '1. परकार में 4 सेमी त्रिज्या भरकर केंद्र O से एक वृत्त खींचिए।\n2. वृत्त की परिधि पर कोई बिंदु A अंकित कीजिए।\n3. उसी 4 सेमी त्रिज्या से A से शुरू करते हुए परिधि पर क्रमशः 6 चाप B, C, D, E, F काटिए (क्योंकि समषट्भुज की भुजा परिवृत्त की त्रिज्या के बराबर होती है)।\n4. रेखाखण्डों AB, BC, CD, DE, EF तथा FA को गहरी रेखा से मिलाइए। अभीष्ट समषट्भुज ABCDEF तैयार है।',
        a_en: '1. Draw a circle of radius 4 cm with centre O.\n2. Mark a starting point A on the circumference.\n3. Keeping the same 4 cm radius, step off 6 successive arcs B, C, D, E, F around the circle.\n4. Join AB, BC, CD, DE, EF, FA cleanly to obtain regular hexagon ABCDEF.',
      },
    ],
    long_5m: [
      {
        q_hi: 'एक त्रिभुज ABC की रचना कीजिए जिसमें BC = 6 सेमी, AB = 5 सेमी तथा AC = 4.5 सेमी हो। इसके अंतर्गत एक अंतःवृत्त (Incircle) खींचने की संपूर्ण रचना विधि लिखिए।',
        q_en: 'Write the complete construction steps for triangle ABC with BC = 6 cm, AB = 5 cm, AC = 4.5 cm, and its incircle.',
        a_hi: 'रचना विधि:\n1. पटरी से आधार रेखाखंड BC = 6 सेमी खींचिए।\n2. B को केंद्र मानकर 5 सेमी त्रिज्या का चाप और C को केंद्र मानकर 4.5 सेमी त्रिज्या का चाप खींचिए जो बिंदु A पर काटते हैं। AB तथा AC को मिलाइए।\n3. कोण B तथा कोण C के कोण-समद्विभाजक (Angle Bisectors) परकार से खींचिए जो बिंदु I (अंतःकेंद्र) पर मिलते हैं।\n4. बिंदु I से भुजा BC पर एक लंब IM खींचिए।\n5. I को केंद्र मानकर IM त्रिज्या लेकर एक वृत्त खींचिए। यह वृत्त त्रिभुज की तीनों भुजाओं AB, BC और CA को अंदर से स्पर्श करता है—यही अभीष्ट अंतःवृत्त है।\n(सावधानी: सभी रचना रेखाएँ बिंदुदार/हल्की तथा त्रिभुज व अंतःवृत्त गहरे व स्वच्छ हों।)',
        a_en: 'Steps of Construction:\n1. Draw base BC = 6 cm.\n2. With centres B (radius 5 cm) and C (radius 4.5 cm), strike intersecting arcs at A; join AB and AC.\n3. Construct angle bisectors of ∠B and ∠C meeting at incentre I.\n4. Drop perpendicular IM from I onto BC.\n5. With centre I and radius IM, draw the incircle touching all three sides internally.',
      },
    ],
    important_board: [
      {
        q_hi: 'प्राविधिक कला में 2H, HB तथा 2B पेंसिल का उपयोग क्रमशः किन रेखाओं के लिए किया जाता है?',
        q_en: 'What are 2H, HB, and 2B pencils respectively used for in Technical Drawing?',
        a_hi: '• 2H (कठोर पेंसिल): हल्की व महीन रचना रेखाएँ (Construction lines) खींचने हेतु।\n• HB (मध्यम पेंसिल): सामान्य रेखांकन और अक्षरांकन हेतु।\n• 2B (मुलायम पेंसिल): अभीष्ट उत्तर आकृति को स्पष्ट व गहरा (Dark) दिखाने हेतु।',
        a_en: '• 2H (Hard): Light, sharp construction lines.\n• HB (Medium): Standard sketching and lettering.\n• 2B (Soft): Darkening the final required figure clearly.',
      },
    ],
    mcqs: [
      {
        q_hi: 'समबाहु त्रिभुज (Equilateral Triangle) का प्रत्येक अंतःकोण कितने अंश का होता है?',
        q_en: 'What is the measure of each interior angle of an equilateral triangle?',
        options_hi: ['45°', '60°', '90°', '120°'],
        options_en: ['45°', '60°', '90°', '120°'],
        correct: 'B',
        exp_hi: 'त्रिभुज के तीनों कोणों का योग 180° होता है; समबाहु त्रिभुज में तीनों बराबर अतः 180° ÷ 3 = 60°।',
        exp_en: 'All three angles are equal: 180° ÷ 3 = 60°.',
      },
      {
        q_hi: 'एक वर्ग (Square) के चारों अंतःकोणों का योग कितना होता है?',
        q_en: 'What is the sum of all four interior angles of a square?',
        options_hi: ['180°', '270°', '360°', '540°'],
        options_en: ['180°', '270°', '360°', '540°'],
        correct: 'C',
        exp_hi: 'वर्ग के चारों कोण 90° के होते हैं, अतः कुल योग 4 × 90° = 360°।',
        exp_en: 'Each angle of a square is 90°, so 4 × 90° = 360°.',
      },
      {
        q_hi: 'समषट्भुज (Regular Hexagon) का प्रत्येक अंतःकोण कितने डिग्री का होता है?',
        q_en: 'What is the measure of each interior angle of a regular hexagon?',
        options_hi: ['90°', '108°', '120°', '135°'],
        options_en: ['90°', '108°', '120°', '135°'],
        correct: 'C',
        exp_hi: '[(6 − 2) × 180°] / 6 = 720° / 6 = 120°।',
        exp_en: '[(6 − 2) × 180°] / 6 = 120°.',
      },
      {
        q_hi: '180° के कोण को ज्यामिति में क्या कहा जाता है?',
        q_en: 'What is an angle of 180° called in geometry?',
        options_hi: ['समकोण', 'न्यूनकोण', 'सरल कोण (ऋजु कोण)', 'वृहत्कोण'],
        options_en: ['Right angle', 'Acute angle', 'Straight angle', 'Reflex angle'],
        correct: 'C',
        exp_hi: '180° का कोण एक सीधी रेखा बनाता है जिसे सरल कोण या ऋजु कोण (Straight Angle) कहते हैं।',
        exp_en: 'An angle measuring exactly 180° is a straight angle.',
      },
      {
        q_hi: 'संपूर्ण कोण (Complete Angle) कितने अंश का होता है?',
        q_en: 'What is the measure of a complete angle?',
        options_hi: ['90°', '180°', '270°', '360°'],
        options_en: ['90°', '180°', '270°', '360°'],
        correct: 'D',
        exp_hi: 'एक बिंदु के चारों ओर बना संपूर्ण कोण 360° का होता है।',
        exp_en: 'A full rotation around a point measures 360°.',
      },
      {
        q_hi: 'समकोण (Right Angle) का मान कितने अंश होता है?',
        q_en: 'What is the measure of a right angle?',
        options_hi: ['45°', '60°', '90°', '120°'],
        options_en: ['45°', '60°', '90°', '120°'],
        correct: 'C',
        exp_hi: 'दो लंबवत रेखाओं के बीच बना समकोण सदैव 90° का होता है।',
        exp_en: 'Two perpendicular lines meet at a 90° right angle.',
      },
      {
        q_hi: 'एक वर्ग (Square) की चारों भुजाओं की लंबाई आपस में कैसी होती है?',
        q_en: 'How are the four sides of a square related in length?',
        options_hi: ['केवल दो बराबर', 'सभी चारों बराबर', 'सभी असमान', 'तीन बराबर'],
        options_en: ['Only two equal', 'All four equal', 'All unequal', 'Three equal'],
        correct: 'B',
        exp_hi: 'वर्ग की चारों भुजाएँ समान लंबाई की और प्रत्येक अंतःकोण 90° का होता है।',
        exp_en: 'A square has all four sides equal and all four interior angles equal to 90°.',
      },
      {
        q_hi: 'समपंचभुज (Regular Pentagon) का प्रत्येक अंतःकोण कितने अंश का होता है?',
        q_en: 'What is each interior angle of a regular pentagon?',
        options_hi: ['90°', '108°', '120°', '135°'],
        options_en: ['90°', '108°', '120°', '135°'],
        correct: 'B',
        exp_hi: 'समपंचभुज के अंतःकोण = [(5 − 2) × 180°] / 5 = 540° / 5 = 108°।',
        exp_en: 'Each interior angle of a regular pentagon is [(5 − 2) × 180°] / 5 = 108°.',
      },
    ],
    summary_hi: 'सटीक कोण निर्माण, परिवृत्त (भुजा लंब समद्विभाजक), अंतःवृत्त (कोण समद्विभाजक) और समबहुभुज (108°, 120°, 135°) प्राविधिक कला के मूल आधार हैं।',
    summary_en: 'Precise angle drafting, circumcircle vs incircle constructions, and regular polygon angles form the foundation of Technical Drawing.',
  },

  // Ch 7: Tangents to Circles & Equal-Area Plane Figures
  {
    subject_id: 'drawing',
    chapter_number: 7,
    notes_hi:
      'चित्रकला (प्राविधिक कला) — अध्याय 7: वृत्तों की स्पर्श रेखाएँ एवं समक्षेत्रफल आकृतियाँ।\n\n' +
      '1. स्पर्श रेखा (Tangent): वह सरल रेखा जो किसी वृत्त की परिधि को ठीक एक बिंदु (स्पर्श बिंदु) पर छूकर निकल जाती है। स्पर्श बिंदु से केंद्र को मिलाने वाली त्रिज्या स्पर्श रेखा पर सदैव लंब (90°) होती है।\n' +
      '2. स्पर्श रेखाओं की प्रमुख रचनाएँ:\n' +
      '   • वृत्त की परिधि पर स्थित बिंदु P से स्पर्श रेखा: त्रिज्या OP खींचकर P पर 90° का कोण बनाती रेखा खींचें।\n' +
      '   • बाह्य बिंदु P से वृत्त पर दो स्पर्श रेखाएँ: केंद्र O को P से मिलाएँ → OP का मध्यबिंदु M निकालें → M को केंद्र व OM त्रिज्या से अर्द्धवृत्त/वृत्त खींचें जो दिए वृत्त को T₁ व T₂ पर काटे → PT₁ व PT₂ अभीष्ट स्पर्श रेखाएँ हैं (PT₁ = PT₂)।\n' +
      '   • दो असमान वृत्तों (त्रिज्याएँ R व r) की उभयनिष्ठ स्पर्श रेखाएँ: (क) अनुस्पर्शी (Direct Common Tangent — बड़े वृत्त के अंदर R − r त्रिज्या का सहायक वृत्त), (ख) तिर्यक स्पर्शी (Transverse Common Tangent — बड़े वृत्त के बाहर R + r त्रिज्या का सहायक वृत्त)।\n' +
      '3. समक्षेत्रफल आकृतियाँ (Area Conversion / Equal-Area Figures):\n' +
      '   • मूल प्रमेय: एक ही आधार (Same Base) और दो समांतर रेखाओं के बीच बने सभी त्रिभुजों का क्षेत्रफल बराबर होता है।\n' +
      '   • त्रिभुज का क्षेत्रफल = ½ × आधार × ऊँचाई; समांतर चतुर्भुज/आयत का क्षेत्रफल = आधार × ऊँचाई। अतः किसी त्रिभुज के बराबर क्षेत्रफल का आयत बनाने के लिए आधार समान व ऊँचाई आधी (या ऊँचाई समान व आधार आधा) रखते हैं।\n' +
      '   • आयत (भुजाएँ a व b) के बराबर क्षेत्रफल का वर्ग: ज्यामितीय माध्य √(ab) अर्द्धवृत्त विधि द्वारा ज्ञात कर उस भुजा का वर्ग बनाते हैं।',
    notes_en:
      'Technical Drawing Ch 7: Tangents to Circles & Equal-Area Plane Figures.\n' +
      'Covers tangent-radius perpendicularity (90°), tangents from a point on/outside a circle, Direct Common Tangent (auxiliary circle R − r) and Transverse Common Tangent (auxiliary circle R + r) for two unequal circles, and equal-area transformations (triangle to triangle/rectangle/parallelogram, rectangle to square via semicircle geometric mean √ab).',
    definitions_hi:
      '• स्पर्श रेखा (Tangent): वृत्त की परिधि को केवल एक बिंदु पर स्पर्श करने वाली रेखा, जो त्रिज्या पर 90° का कोण बनाती है।\n' +
      '• अनुस्पर्शी रेखा (Direct Common Tangent): वह स्पर्श रेखा जो दो वृत्तों को एक ही ओर से स्पर्श करती है (केंद्रों को मिलाने वाली रेखा को नहीं काटती)।\n' +
      '• तिर्यक स्पर्शी रेखा (Transverse Common Tangent): वह स्पर्श रेखा जो दो वृत्तों के केंद्रों को मिलाने वाले रेखाखण्ड को बीच में काटती हुई दोनों को विपरीत ओर स्पर्श करती है।',
    definitions_en:
      '• Tangent: Line touching a circle at exactly one point, perpendicular to the radius there.\n' +
      '• Direct Common Tangent: Common tangent keeping both circles on the same side.\n' +
      '• Transverse Common Tangent: Common tangent crossing the line joining the centres.',
    short_2m: [
      {
        q_hi: 'दो असमान वृत्तों (त्रिज्याएँ R और r, जहाँ R > r) की अनुस्पर्शी तथा तिर्यक स्पर्शी रेखा खींचने में सहायक वृत्त की त्रिज्या कितनी ली जाती है?',
        q_en: 'What auxiliary circle radii are used for constructing Direct and Transverse common tangents to two unequal circles (R > r)?',
        a_hi: '• बाह्य अनुस्पर्शी (Direct Common Tangent) हेतु सहायक वृत्त की त्रिज्या = R − r (अंतर)।\n• तिर्यक स्पर्शी (Transverse Common Tangent) हेतु सहायक वृत्त की त्रिज्या = R + r (योग)।',
        a_en: '• Direct Common Tangent: auxiliary circle radius = R − r.\n• Transverse Common Tangent: auxiliary circle radius = R + r.',
      },
      {
        q_hi: 'वृत्त के बाहर स्थित किसी बिंदु से उस वृत्त पर अधिकतम कितनी स्पर्श रेखाएँ खींची जा सकती हैं? उनकी लंबाइयों में क्या संबंध होता है?',
        q_en: 'How many tangents can be drawn from an external point to a circle, and how are their lengths related?',
        a_hi: 'बाह्य बिंदु से वृत्त पर अधिकतम 2 स्पर्श रेखाएँ खींची जा सकती हैं तथा दोनों स्पर्श रेखाखंडों की लंबाइयाँ सदैव आपस में बराबर होती हैं।',
        a_en: 'At most 2 tangents can be drawn from an external point, and both tangent segments are always equal in length.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'किसी दिए गए आयत (लंबाई 6 सेमी, चौड़ाई 3 सेमी) के क्षेत्रफल के बराबर एक वर्ग की रचना विधि लिखिए।',
        q_en: 'Write the construction steps to draw a square equal in area to a rectangle of 6 cm × 3 cm.',
        a_hi: '1. आयत ABCD बनाएँ जहाँ AB = 6 सेमी तथा BC = 3 सेमी।\n2. भुजा AB को आगे बढ़ाकर BE = BC (= 3 सेमी) काटें जिससे AE = 9 सेमी हो जाए।\n3. AE का मध्यबिंदु O ज्ञात कर AE को व्यास मानकर एक अर्द्धवृत्त खींचें।\n4. बिंदु B से AE पर लंब खींचें जो अर्द्धवृत्त को F पर काटे। यही BF = √(6×3) = √18 सेमी अभीष्ट वर्ग की भुजा है।\n5. भुजा BF पर वर्ग BFGH बनाएँ; इसका क्षेत्रफल आयत ABCD (18 वर्ग सेमी) के ठीक बराबर होगा।',
        a_en: '1. Draw rectangle ABCD (AB = 6 cm, BC = 3 cm) and extend AB to E so BE = BC = 3 cm (AE = 9 cm).\n2. Draw a semicircle with diameter AE.\n3. Erect perpendicular at B meeting the semicircle at F; BF = √(6×3) is the required side.\n4. Construct square BFGH on side BF (area = 18 cm² = area of rectangle).',
      },
    ],
    long_5m: [
      {
        q_hi: 'दो असमान वृत्तों (त्रिज्याएँ 3.5 सेमी व 2 सेमी, केंद्रों के बीच दूरी 7 सेमी) की बाह्य उभयनिष्ठ अनुस्पर्शी रेखा (Direct Common Tangent) खींचने की संपूर्ण विधि लिखिए।',
        q_en: 'Write the complete steps to construct a Direct Common Tangent to two unequal circles of radii 3.5 cm and 2 cm whose centres are 7 cm apart.',
        a_hi: 'रचना विधि:\n1. केंद्रों के बीच की दूरी OO′ = 7 सेमी खींचिए।\n2. O को केंद्र मानकर R = 3.5 सेमी तथा O′ को केंद्र मानकर r = 2 सेमी त्रिज्या के दो वृत्त खींचिए।\n3. O को केंद्र मानकर (R − r) = (3.5 − 2) = 1.5 सेमी त्रिज्या का एक सहायक वृत्त खींचिए।\n4. रेखाखण्ड OO′ का लंब समद्विभाजक खींचकर मध्यबिंदु M ज्ञात कीजिए। M को केंद्र व OM त्रिज्या लेकर एक अर्द्धवृत्त खींचिए जो 1.5 सेमी वाले सहायक वृत्त को बिंदु K पर काटता है।\n5. O से K को मिलाकर आगे बढ़ाइए जो बड़े वृत्त की परिधि को बिंदु P पर काटे।\n6. बिंदु O′ से OP के समांतर त्रिज्या O′Q खींचिए जो छोटे वृत्त की परिधि को बिंदु Q पर मिले।\n7. बिंदु P और Q को मिलाइए। रेखा PQ अभीष्ट बाह्य अनुस्पर्शी रेखा है।',
        a_en: 'Construction Steps:\n1. Draw line OO′ = 7 cm.\n2. Draw circles with centres O (R = 3.5 cm) and O′ (r = 2 cm).\n3. With centre O, draw an auxiliary circle of radius R − r = 1.5 cm.\n4. Find midpoint M of OO′ and draw a semicircle on OO′ cutting the auxiliary circle at K.\n5. Join OK and extend to meet the larger circle at P.\n6. Draw radius O′Q parallel to OP meeting the smaller circle at Q.\n7. Join PQ — this is the required Direct Common Tangent.',
      },
    ],
    important_board: [
      {
        q_hi: 'एक ही आधार और एक ही समांतर रेखाओं के बीच बने त्रिभुज और आयत के क्षेत्रफल में क्या संबंध होता है?',
        q_en: 'What is the relation between the areas of a triangle and a rectangle standing on the same base and between the same parallels?',
        a_hi: 'एक ही आधार और उन्हीं दो समांतर रेखाओं के बीच बने त्रिभुज का क्षेत्रफल आयत (या समांतर चतुर्भुज) के क्षेत्रफल का ठीक आधा (½) होता है। इसी सिद्धांत से त्रिभुज को समक्षेत्रफल आयत में बदला जाता है।',
        a_en: 'The area of the triangle is exactly half the area of the rectangle/parallelogram on the same base and between the same parallels.',
      },
    ],
    mcqs: [
      {
        q_hi: 'वृत्त के स्पर्श बिंदु पर खींची गई त्रिज्या और स्पर्श रेखा के बीच कितने अंश का कोण बनता है?',
        q_en: 'What angle is formed between the radius and the tangent at the point of contact on a circle?',
        options_hi: ['45°', '60°', '90°', '180°'],
        options_en: ['45°', '60°', '90°', '180°'],
        correct: 'C',
        exp_hi: 'स्पर्श बिंदु पर त्रिज्या सदैव स्पर्श रेखा पर लंब (90°) होती है।',
        exp_en: 'The radius at the point of contact is always perpendicular (90°) to the tangent.',
      },
      {
        q_hi: 'दो वृत्तों (त्रिज्याएँ 4 सेमी और 2 सेमी) की तिर्यक स्पर्शी (Transverse Tangent) खींचने हेतु सहायक वृत्त की त्रिज्या क्या होगी?',
        q_en: 'What auxiliary circle radius is used to draw a transverse common tangent to circles of radii 4 cm and 2 cm?',
        options_hi: ['2 सेमी', '4 सेमी', '6 सेमी', '8 सेमी'],
        options_en: ['2 cm', '4 cm', '6 cm', '8 cm'],
        correct: 'C',
        exp_hi: 'तिर्यक स्पर्शी के लिए सहायक वृत्त की त्रिज्या = R + r = 4 + 2 = 6 सेमी।',
        exp_en: 'For a transverse common tangent, auxiliary radius = R + r = 4 + 2 = 6 cm.',
      },
      {
        q_hi: 'यदि दो वृत्त परस्पर बाह्य स्पर्श (External Touch) करते हैं, तो उनके केंद्रों के बीच की दूरी क्या होती है?',
        q_en: 'If two circles touch each other externally, what is the distance between their centres?',
        options_hi: ['त्रिज्याओं का अंतर (R − r)', 'त्रिज्याओं का योग (R + r)', 'केवल R', '2R'],
        options_en: ['Difference of radii (R − r)', 'Sum of radii (R + r)', 'Only R', '2R'],
        correct: 'B',
        exp_hi: 'बाह्य स्पर्श करने वाले दो वृत्तों के केंद्रों के बीच की दूरी उनकी त्रिज्याओं के योग (R + r) के बराबर होती है।',
        exp_en: 'For externally touching circles, distance between centres equals R + r.',
      },
      {
        q_hi: 'एक ही आधार और दो समांतर रेखाओं के बीच बने दो त्रिभुजों का क्षेत्रफल कैसा होता है?',
        q_en: 'How do the areas of two triangles on the same base and between the same parallels compare?',
        options_hi: ['दोगुना', 'आधा', 'आपस में बराबर', 'असमान'],
        options_en: ['Double', 'Half', 'Equal to each other', 'Unequal'],
        correct: 'C',
        exp_hi: 'समान आधार व समान ऊँचाई होने के कारण दोनों त्रिभुजों का क्षेत्रफल बराबर होता है।',
        exp_en: 'Sharing the same base and equal altitude, both triangles have identical area.',
      },
    ],
    summary_hi: 'स्पर्श रेखा त्रिज्या पर 90° बनाती है; अनुस्पर्शी में (R−r), तिर्यक स्पर्शी में (R+r) तथा समक्षेत्रफल वर्ग निर्माण में अर्द्धवृत्त (√ab) प्रमेय का उपयोग होता है।',
    summary_en: 'Tangents meet radii at 90°; Direct tangents use (R−r), Transverse tangents use (R+r), and rectangle-to-square conversion uses the semicircle geometric mean.',
  },

  // Ch 8: Plain & Diagonal Scales and Geometrical Patterns
  {
    subject_id: 'drawing',
    chapter_number: 8,
    notes_hi:
      'चित्रकला (प्राविधिक कला) — अध्याय 8: साधारण व विकर्ण मापनी तथा ज्यामितीय आलेखन।\n\n' +
      '1. मापनी (Scale) का अर्थ: किसी बड़ी वास्तविक दूरी (मीटर, किलोमीटर) को कागज़ पर निश्चित अनुपात में छोटा करके दर्शाने का पैमाना।\n' +
      '2. निरूपक भिन्न (R.F. — Representative Fraction):\n' +
      '   • सूत्र: निरूपक भिन्न (R.F.) = चित्र पर माप (Drawing Length) ÷ वास्तविक माप (Actual Length) — दोनों समान इकाई में! R.F. की कोई इकाई नहीं होती (यह सदैव भिन्न जैसे 1/100 या 1:50 में होता है)।\n' +
      '   • मीट्रिक इकाइयाँ: 1 किलोमीटर = 10 हेक्टोमीटर = 100 डेकामीटर = 1000 मीटर; 1 मीटर = 10 डेसीमीटर = 100 सेंटीमीटर = 1000 मिलीमीटर।\n' +
      '3. साधारण मापनी (Plain Scale): इससे केवल "दो इकाइयाँ" पढ़ी जा सकती हैं — जैसे मीटर व डेसीमीटर, या किलोमीटर व हेक्टोमीटर। मुख्य भाग (दाईं ओर) व पहला उपभाग (बाईं ओर 10 बराबर भागों में, शून्य पहले भाग के बाद लिखा जाता है)।\n' +
      '4. विकर्ण मापनी (Diagonal Scale): इससे "तीन इकाइयाँ" (दशमलव के दो स्थान तक) पढ़ी जा सकती हैं — जैसे मीटर, डेसीमीटर और सेंटीमीटर (या किमी, हेक्टोमीटर, डेकामीटर)। पहले मुख्य भाग को क्षैतिज 10 भागों में व ऊँचाई को 10 भागों में बाँटकर तिरछी (विकर्ण) रेखाएँ खींची जाती हैं।\n' +
      '5. ज्यामितीय आलेखन: वृत्त, वर्ग, आयत, समषट्भुज या त्रिभुज के भीतर परकार व पटरी से सममित तारे, जाली, कमल-रेखाएँ या स्वस्तिक जैसी आकृतियाँ बनाना (बिना मुक्तहस्त रेखा के)।',
    notes_en:
      'Technical Drawing Ch 8: Plain & Diagonal Scales and Geometrical Patterns.\n' +
      'Covers Representative Fraction (R.F. = Drawing Length / Actual Length in identical units; unitless), Metric conversion table (km → hm → dam → m → dm → cm → mm), Plain Scale (reads 2 consecutive units), Diagonal Scale (reads 3 consecutive units via diagonal subdivisions), and Compass-Ruler Geometrical Patterns.',
    definitions_hi:
      '• निरूपक भिन्न (R.F.): चित्र पर प्रदर्शित दूरी और वस्तु की वास्तविक दूरी के अनुपात को निरूपक भिन्न कहते हैं; इसकी कोई इकाई नहीं होती।\n' +
      '• साधारण मापनी (Plain Scale): वह मापनी जिससे एक साथ दो क्रमागत इकाइयाँ (जैसे मीटर व डेसीमीटर) मापी जा सकें।\n' +
      '• विकर्ण मापनी (Diagonal Scale): वह मापनी जिससे एक साथ तीन क्रमागत इकाइयाँ (जैसे मीटर, डेसीमीटर व सेंटीमीटर) मापी जा सकें।',
    definitions_en:
      '• Representative Fraction (R.F.): Unitless ratio of length on drawing to actual length in the same unit.\n' +
      '• Plain Scale: Linear scale measuring two consecutive units (e.g., metres and decimetres).\n' +
      '• Diagonal Scale: Scale using diagonal subdivisions to read three consecutive units (e.g., m, dm, cm).',
    short_2m: [
      {
        q_hi: 'यदि 1 सेंटीमीटर की रेखा 2 मीटर की वास्तविक दूरी को प्रदर्शित करती है, तो निरूपक भिन्न (R.F.) ज्ञात कीजिए।',
        q_en: 'If a 1 cm line on a drawing represents an actual distance of 2 metres, find the Representative Fraction (R.F.).',
        a_hi: '1 मीटर = 100 सेमी ⇒ 2 मीटर = 200 सेमी।\nनिरूपक भिन्न (R.F.) = चित्र पर माप / वास्तविक माप = 1 सेमी / 200 सेमी = 1/200 (या 1 : 200)।',
        a_en: '2 metres = 200 cm.\nR.F. = Drawing length / Actual length = 1 cm / 200 cm = 1/200 (or 1 : 200).',
      },
      {
        q_hi: 'साधारण मापनी और विकर्ण मापनी में मुख्य अंतर क्या है?',
        q_en: 'What is the main difference between a Plain Scale and a Diagonal Scale?',
        a_hi: 'साधारण मापनी से केवल 2 क्रमागत इकाइयाँ (जैसे मीटर और डेसीमीटर) पढ़ी जाती हैं, जबकि विकर्ण मापनी से 3 क्रमागत इकाइयाँ (जैसे मीटर, डेसीमीटर और सेंटीमीटर) अत्यंत सूक्ष्मता से पढ़ी जाती हैं।',
        a_en: 'A Plain Scale reads two consecutive units (e.g., m & dm), whereas a Diagonal Scale reads three consecutive units (e.g., m, dm & cm).',
      },
    ],
    medium_3m: [
      {
        q_hi: '1 मीटर में कितने सेंटीमीटर, डेसीमीटर और मिलीमीटर होते हैं? 1 किलोमीटर में कितने डेकामीटर होते हैं?',
        q_en: 'How many centimetres, decimetres, and millimetres make 1 metre? How many decametres make 1 kilometre?',
        a_hi: '• 1 मीटर = 10 डेसीमीटर (dm) = 100 सेंटीमीटर (cm) = 1000 मिलीमीटर (mm)।\n• 1 किलोमीटर (km) = 10 हेक्टोमीटर (hm) = 100 डेकामीटर (dam) = 1000 मीटर (m)।\n(याद रखने की ट्रिक: किमी → हेमी → डेमी → मी → डेसी → सेमी → मिमी — हर कदम पर ×10)।',
        a_en: '• 1 m = 10 dm = 100 cm = 1000 mm.\n• 1 km = 10 hm = 100 dam = 1000 m.\n(Metric ladder: km → hm → dam → m → dm → cm → mm, each step ×10).',
      },
    ],
    long_5m: [
      {
        q_hi: 'एक साधारण मापनी (Plain Scale) की रचना विधि लिखिए जिसका निरूपक भिन्न 1/50 है, जो 6 मीटर तक पढ़ सके तथा जिस पर 4 मीटर 6 डेसीमीटर की दूरी अंकित हो।',
        q_en: 'Write the construction steps for a Plain Scale with R.F. = 1/50 to measure up to 6 metres and show 4 m 6 dm.',
        a_hi: 'गणना:\n• निरूपक भिन्न (R.F.) = 1/50\n• अधिकतम दूरी = 6 मीटर = 600 सेमी\n• मापनी की लंबाई (LOS) = R.F. × अधिकतम दूरी = (1/50) × 600 सेमी = 12 सेमी।\n\nरचना विधि:\n1. 12 सेमी लंबी व 1 सेमी चौड़ी आयताकार पट्टी खींचिए।\n2. इसे 6 बराबर मुख्य भागों (प्रत्येक 2 सेमी = 1 मीटर) में बाँटिए।\n3. पहले भाग के दाएँ छोर पर 0 (शून्य) तथा दाईं ओर क्रमशः 1, 2, 3, 4, 5 मीटर लिखिए।\n4. शून्य के बाईं ओर के पहले मुख्य भाग (2 सेमी) को 10 बराबर उपभागों में बाँटिए—प्रत्येक उपभाग 1 डेसीमीटर दर्शाएगा (बाईं ओर 0 से 10 लिखें)।\n5. दूरी अंकन: शून्य के दाईं ओर 4 मीटर के निशान से बाईं ओर 6 डेसीमीटर के निशान तक ऊपर तीरदार रेखा खींचकर "4 मीटर 6 डेसीमीटर" स्वच्छ अक्षरों में लिखिए।',
        a_en: 'Calculation: Length of Scale (LOS) = (1/50) × 600 cm = 12 cm.\nSteps:\n1. Draw a 12 cm × 1 cm rectangular strip and divide into 6 equal primary parts (each = 1 m).\n2. Mark 0 at the end of the first division and 1, 2, 3, 4, 5 m to the right.\n3. Subdivide the leftmost division into 10 equal parts (each = 1 dm) numbered 0 to 10 leftward.\n4. Mark the distance from 4 m on the right to 6 dm on the left with a crisp dimension line labelled "4 m 6 dm".',
      },
    ],
    important_board: [
      {
        q_hi: 'मापनी की लंबाई (Length of Scale) ज्ञात करने का सूत्र लिखिए तथा बताएँ कि मापनी में "0" (शून्य) कहाँ लिखा जाता है?',
        q_en: 'State the formula for Length of Scale and specify where "0" is marked on a scale.',
        a_hi: '• सूत्र: मापनी की लंबाई = निरूपक भिन्न (R.F.) × मापी जाने वाली अधिकतम वास्तविक दूरी।\n• शून्य (0) सदैव बाएँ छोर पर नहीं, बल्कि "पहले मुख्य भाग के अंत" में लिखा जाता है ताकि दाईं ओर मुख्य इकाइयाँ (मीटर) तथा बाईं ओर उप-इकाइयाँ (डेसीमीटर) सीधे पढ़ी जा सकें।',
        a_en: '• Formula: Length of Scale = R.F. × Maximum Actual Distance.\n• "0" is placed at the end of the first primary division so main units read rightward and sub-units read leftward.',
      },
    ],
    mcqs: [
      {
        q_hi: '1 मीटर में कितने सेंटीमीटर होते हैं?',
        q_en: 'How many centimetres are there in 1 metre?',
        options_hi: ['10 सेमी', '100 सेमी', '1000 सेमी', '50 सेमी'],
        options_en: ['10 cm', '100 cm', '1000 cm', '50 cm'],
        correct: 'B',
        exp_hi: '1 मीटर = 10 डेसीमीटर = 100 सेंटीमीटर।',
        exp_en: '1 metre equals 100 centimetres.',
      },
      {
        q_hi: 'विकर्ण मापनी (Diagonal Scale) द्वारा एक साथ कितनी इकाइयाँ पढ़ी जा सकती हैं?',
        q_en: 'How many consecutive units can be read simultaneously on a Diagonal Scale?',
        options_hi: ['1 इकाई', '2 इकाइयाँ', '3 इकाइयाँ', '5 इकाइयाँ'],
        options_en: ['1 unit', '2 units', '3 units', '5 units'],
        correct: 'C',
        exp_hi: 'विकर्ण मापनी से 3 क्रमागत इकाइयाँ (जैसे मीटर, डेसीमीटर व सेंटीमीटर) पढ़ी जा सकती हैं।',
        exp_en: 'A diagonal scale reads three consecutive units (e.g., m, dm, cm).',
      },
      {
        q_hi: 'निरूपक भिन्न (R.F.) की इकाई क्या होती है?',
        q_en: 'What is the unit of Representative Fraction (R.F.)?',
        options_hi: ['सेंटीमीटर', 'मीटर', 'किलोमीटर', 'इसकी कोई इकाई नहीं होती'],
        options_en: ['Centimetre', 'Metre', 'Kilometre', 'It has no unit (unitless)'],
        correct: 'D',
        exp_hi: 'अंश व हर दोनों समान इकाई में होने से वे कट जाते हैं, अतः R.F. एक शुद्ध इकाई-रहित अनुपात है।',
        exp_en: 'Since numerator and denominator share the same unit, R.F. is a unitless ratio.',
      },
      {
        q_hi: 'यदि 1 सेमी = 5 मीटर हो, तो निरूपक भिन्न (R.F.) क्या होगा?',
        q_en: 'If 1 cm represents 5 metres, what is the R.F.?',
        options_hi: ['1/5', '1/50', '1/500', '1/5000'],
        options_en: ['1/5', '1/50', '1/500', '1/5000'],
        correct: 'C',
        exp_hi: '5 मीटर = 500 सेमी, अतः R.F. = 1 / 500।',
        exp_en: '5 m = 500 cm, so R.F. = 1/500.',
      },
    ],
    summary_hi: 'R.F. = चित्र माप ÷ वास्तविक माप (इकाई-रहित), साधारण मापनी (2 इकाइयाँ), विकर्ण मापनी (3 इकाइयाँ) व मीट्रिक परिवर्तन प्राविधिक कला में पूर्ण अंक दिलाते हैं।',
    summary_en: 'R.F. calculations, Plain Scales (2 units), Diagonal Scales (3 units), and metric conversions ensure top accuracy in Technical Drawing.',
  },

  // Ch 9: Memory Drawing — Pencil Shading (2B/4B/6B) & Everyday Objects
  {
    subject_id: 'drawing',
    chapter_number: 9,
    notes_hi:
      'चित्रकला (स्मृति चित्रण) — अध्याय 9: स्मृति चित्रण — पेंसिल शेडिंग (2B/4B/6B) एवं दैनिक उपयोग की वस्तुएँ।\n\n' +
      '1. स्मृति चित्रण (Memory Drawing) का अर्थ: किसी परिचित वस्तु को सामने रखे बिना केवल अपनी स्मृति (याददाश्त) के आधार पर सही अनुपात, आकार व प्रकाश-छाया (Light & Shade) सहित पेंसिल से चित्रित करना।\n' +
      '2. पेंसिल के ग्रेड (Grades of Pencils):\n' +
      '   • H श्रेणी (H, 2H, 4H — Hard): ग्रेफाइट कठोर व रेखा हल्की (ज्यामितीय रचना व हल्के शुरुआती स्केच के लिए)।\n' +
      '   • HB (Hard-Black): मध्यम कठोरता — सामान्य लेखन व मुख्य रेखांकन हेतु।\n' +
      '   • B श्रेणी (2B, 4B, 6B, 8B — Black/Soft): ग्रेफाइट मुलायम व रेखा गहरी काली — 2B (हल्की छाया), 4B (मध्यम छाया), 6B (गहरी छाया व कास्ट शैडो)। जैसे-जैसे B की संख्या बढ़ती है, पेंसिल अधिक मुलायम व गहरी होती जाती है।\n' +
      '3. बोर्ड परीक्षा के अनिवार्य नियम (20 अंक): चित्र की लंबाई "कम-से-कम 15 सेमी" होनी चाहिए। इसमें रंग नहीं भरना है—केवल पेंसिल से स्वच्छ रेखा व सजीव छाया-प्रकाश दिखाना है।\n' +
      '4. प्रमुख दैनिक वस्तुएँ (UP Board): सुराही, बाल्टी व मग, लोटा व गिलास, कप-प्लेट, जग, केतली, बंद/खुला छाता, लालटेन, खुली पुस्तक, बैट-बॉल व हॉकी-गेंद। बेलनाकार/गोलाकार वस्तुओं (बाल्टी, कप, सुराही) के ऊपर व नीचे का मुंह सदैव "दीर्घवृत्त" (Ellipse) में बनता है—सीधी रेखा में नहीं!\n' +
      '5. प्रकाश-छाया के 4 भाग: (i) उच्च प्रकाश (Highlight — सफेद छोड़ा गया चमकीला हिस्सा), (ii) मध्य टोन (Midtone — 2B), (iii) गहरी छाया (Core Shadow — 4B/6B), (iv) ज़मीन पर पड़ती छाया (Cast Shadow — वस्तु के विपरीत दिशा में)।',
    notes_en:
      'Art & Drawing Ch 9: Memory Drawing — Pencil Shading (2B/4B/6B) & Everyday Objects.\n' +
      'Covers Memory Drawing principles, Pencil grading scale (H/2H hard & light → HB medium → 2B/4B/6B soft & dark), UP Board minimum 15 cm drawing size rule, elliptical mouths for cylindrical objects (surahi, bucket, cup-saucer, jug, kettle, umbrella, lantern, open book), and four-zone shading (Highlight, Midtone, Core Shadow, Cast Shadow).',
    definitions_hi:
      '• स्मृति चित्रण (Memory Drawing): बिना मॉडल देखे याददाश्त के आधार पर किसी वस्तु का यथार्थ व अनुपातिक पेंसिल चित्रण।\n' +
      '• छाया-प्रकाश (Chiaroscuro / Light & Shade): पेंसिल की हल्की-गहरी टोन (2B/4B/6B) द्वारा द्वि-आयामी चित्र में त्रि-आयामी गोलाई व उभार दिखाना।\n' +
      '• दीर्घवृत्त (Ellipse): वृत्ताकार मुंह वाली वस्तु (गिलास, बाल्टी, कप) को सामने से देखने पर दिखने वाला अंडाकार रूप।',
    definitions_en:
      '• Memory Drawing: Realistic, proportionate pencil sketching of familiar objects from memory.\n' +
      '• Shading (Light & Shade): Using tonal gradations (2B/4B/6B) to give 3D volume to 2D forms.\n' +
      '• Ellipse: Oval perspective appearance of a circular rim when viewed from an angle.',
    short_2m: [
      {
        q_hi: 'पेंसिल पर लिखे "H" और "B" अक्षरों का क्या अर्थ है? सबसे गहरी रेखा किस पेंसिल से खिंचती है?',
        q_en: 'What do the letters "H" and "B" on drawing pencils stand for? Which pencil gives the darkest line?',
        a_hi: '"H" का अर्थ Hard (कठोर व हल्की रेखा) तथा "B" का अर्थ Black/Soft (मुलायम व गहरी काली रेखा) होता है। दिए गए विकल्पों में सबसे अधिक संख्या वाली B पेंसिल (जैसे 2B < 4B < 6B < 8B) सबसे गहरी रेखा खींचती है।',
        a_en: '"H" stands for Hard (light line) and "B" stands for Black/Soft (dark line). Higher B numbers (6B, 8B) produce the darkest lines.',
      },
      {
        q_hi: 'स्मृति चित्रण में बाल्टी, गिलास या सुराही का ऊपरी व निचला किनारा सीधी रेखा में न बनाकर अंडाकार (दीर्घवृत्त) क्यों बनाया जाता है?',
        q_en: 'Why are the top and bottom rims of a bucket, glass, or pitcher drawn as ellipses rather than straight lines?',
        a_hi: 'क्योंकि आँख के स्तर (Eye Level) से नीचे स्थित वृत्ताकार वस्तु का गोलाकार मुंह परिप्रेक्ष्य के कारण अंडाकार (दीर्घवृत्त) दिखाई देता है। इससे वस्तु में वास्तविक गहराई व गोलाई आती है।',
        a_en: 'Due to perspective below eye level, circular rims appear oval (elliptical), which gives cylindrical objects realistic 3D depth.',
      },
    ],
    medium_3m: [
      {
        q_hi: '15 सेमी ऊँचाई की "सुराही" या "कप और प्लेट" बनाने तथा 2B/4B/6B पेंसिल से छाया-प्रकाश देने की चरणबद्ध विधि लिखिए।',
        q_en: 'Write the step-by-step method to draw a 15 cm "Surahi (Pitcher)" or "Cup and Saucer" with 2B/4B/6B shading.',
        a_hi: '1. मध्य रेखा व अनुपात: हल्की HB पेंसिल से 15 सेमी की ऊर्ध्वाधर केंद्रीय रेखा खींचकर सुराही की गर्दन, गोल पेट व आधार (या कप व प्लेट का दीर्घवृत्त) दोनों ओर सममित बनाएँ।\n2. प्रकाश की दिशा तय करना: माना प्रकाश बाईं ओर से आ रहा है, तो बाएँ उभार पर थोड़ा सफेद "हाइलाइट" छोड़ें।\n3. क्रमिक शेडिंग: मध्य भाग में 2B से कोमल शेडिंग, दाएँ हिस्से में 4B से मध्यम-गहरी गोलाई और सबसे दाएँ किनारे व नीचे ज़मीन की छाया (Cast Shadow) पर 6B पेंसिल का प्रयोग करें।',
        a_en: '1. Draw a light 15 cm vertical centre axis with HB pencil and construct symmetrical contours and elliptical rims.\n2. Fix light direction (e.g., from left), leaving a crisp white highlight on the left curve.\n3. Shade smoothly with 2B midtones, 4B curved core shadow on the right, and 6B for deepest accents and ground cast shadow.',
      },
    ],
    long_5m: [
      {
        q_hi: 'स्मृति चित्रण (Memory Drawing) में पूर्ण अंक प्राप्त करने हेतु प्रमुख सिद्धांतों (माप, सममिति, शेडिंग तकनीक व स्वच्छता) का विस्तार से वर्णन कीजिए।',
        q_en: 'Explain the essential principles (size, symmetry, shading techniques, and neatness) to score full marks in Memory Drawing.',
        a_hi: '1. न्यूनतम आकार (15 सेमी): UP बोर्ड निर्देशानुसार चित्र 15 सेमी से छोटा कदापि न बनाएँ; इससे आकृति प्रभावशाली दिखती है।\n2. सममिति एवं सही अनुपात: सुराही, जग, लालटेन, छाता व कप जैसी सममित वस्तुओं के लिए पहले हल्की केंद्रीय अक्ष रेखा (Centre Line) खींचें ताकि बायाँ और दायाँ भाग बिल्कुल बराबर बने।\n3. शेडिंग तकनीकें: (क) हैचिंग व क्रॉस-हैचिंग (समांतर व आड़ी रेखाओं से छाया), (ख) स्मूद ब्लेंडिंग (2B→4B→6B का क्रमिक प्रयोग व रुई/ब्लेंडिंग स्टंप से कोमलता), (ग) स्टिपलिंग (बिंदुओं से छाया)।\n4. त्रि-आयामी उभार: Highlight (सफेद प्रकाश), Midtone, Core Shadow, Reflected Light तथा Cast Shadow (ज़मीन पर छाया) अवश्य दर्शाएँ।\n5. स्वच्छता: शेडिंग करते समय हाथ के नीचे साफ कागज़ रखें ताकि पेंसिल का ग्रेफाइट शीट पर न फैले।',
        a_en: '1. Minimum Size: Always draw at least 15 cm tall/wide as instructed by UP Board.\n2. Symmetry & Proportion: Use a light vertical axis line for symmetrical objects (surahi, lantern, cup, umbrella).\n3. Shading Techniques: Hatching, Cross-hatching, and smooth tonal gradation using 2B → 4B → 6B pencils.\n4. 3D Realism: Show Highlight, Midtone, Core Shadow, Reflected Light, and Cast Shadow consistently from one light source.\n5. Neatness: Place a clean scrap sheet beneath your drawing hand to prevent graphite smudging.',
      },
    ],
    important_board: [
      {
        q_hi: 'स्मृति चित्रण में छाया-प्रकाश दर्शाते समय "रबर (Eraser)" का उपयोग कैसे हाइलाइट बनाने में किया जा सकता है?',
        q_en: 'How can an eraser be used creatively to create highlights during pencil shading?',
        a_hi: 'मुलायम शेडिंग करने के बाद चमकदार सतह (जैसे गिलास, कप, सेब या सुराही के उभरे हिस्से) पर साफ नोकदार रबर (Kneaded/Sharp Eraser) को हल्के से चलाकर चमकता हुआ सफेद "हाइलाइट" (Highlight) उभारा जाता है।',
        a_en: 'Gently lifting graphite with the clean edge of a soft/kneaded eraser on a glossy curved area (glass, cup, apple) creates a crisp luminous highlight.',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से किस ग्रेड की पेंसिल से खींची गई रेखा सबसे अधिक गहरी (काली) होती है?',
        q_en: 'Which of the following pencil grades produces the darkest line?',
        options_hi: ['2H', 'HB', '2B', '6B'],
        options_en: ['2H', 'HB', '2B', '6B'],
        correct: 'D',
        exp_hi: 'B ग्रेड में संख्या बढ़ने पर ग्रेफाइट अधिक मुलायम व काला होता है; अतः 6B सबसे गहरी रेखा देती है।',
        exp_en: 'Higher B numbers are softer and darker; 6B gives the darkest line among the options.',
      },
      {
        q_hi: 'निम्नलिखित में से किस पेंसिल की रेखा सबसे अधिक हल्की होती है?',
        q_en: 'Which of the following pencils produces the lightest line?',
        options_hi: ['2H', 'HB', '2B', '4B'],
        options_en: ['2H', 'HB', '2B', '4B'],
        correct: 'A',
        exp_hi: 'H (Hard) श्रेणी की पेंसिल कठोर होती है और सबसे हल्की रेखा खींचती है (2H)।',
        exp_en: 'H-grade pencils have harder lead and draw the lightest lines (2H).',
      },
      {
        q_hi: 'UP बोर्ड परीक्षा में स्मृति चित्रण की आकृति कम-से-कम कितनी लंबी होनी चाहिए?',
        q_en: 'What is the minimum recommended size for a Memory Drawing in the UP Board exam?',
        options_hi: ['5 सेमी', '8 सेमी', '15 सेमी', '30 सेमी'],
        options_en: ['5 cm', '8 cm', '15 cm', '30 cm'],
        correct: 'C',
        exp_hi: 'UP बोर्ड के प्रश्न-पत्र निर्देशानुसार स्मृति चित्रण का आकार कम-से-कम 15 सेमी होना चाहिए।',
        exp_en: 'UP Board exam guidelines specify a minimum size of 15 cm for memory drawings.',
      },
      {
        q_hi: 'पेंसिल शेडिंग में वस्तु के नीचे ज़मीन पर पड़ने वाली गहरी छाया को क्या कहते हैं?',
        q_en: 'What is the shadow thrown by an object onto the ground/table called?',
        options_hi: ['हाइलाइट', 'कास्ट शैडो (आधारित छाया)', 'क्षितिज', 'आउटलाइन'],
        options_en: ['Highlight', 'Cast Shadow', 'Horizon', 'Outline'],
        correct: 'B',
        exp_hi: 'प्रकाश के विपरीत दिशा में वस्तु के आधार पर पड़ने वाली छाया को कास्ट शैडो (Cast Shadow) कहते हैं।',
        exp_en: 'The shadow projected by an object onto a surface away from the light source is the Cast Shadow.',
      },
    ],
    summary_hi: 'स्मृति चित्रण में न्यूनतम 15 सेमी आकार, दीर्घवृत्ताकार मुंह, सममिति रेखा और 2B/4B/6B पेंसिल द्वारा प्रकाश-छाया (Highlight से Cast Shadow) सजीवता लाते हैं।',
    summary_en: 'Memory Drawing thrives on 15 cm scale, symmetrical axes, proper elliptical rims, and smooth 2B/4B/6B tonal shading.',
  },

  // Ch 10: Memory Drawing — Fruits, Vegetables, Birds & Indian Art Basics
  {
    subject_id: 'drawing',
    chapter_number: 10,
    notes_hi:
      'चित्रकला (स्मृति चित्रण एवं भारतीय कला परिचय) — अध्याय 10: फल, सब्जियाँ, पक्षी एवं भारतीय कला परिचय।\n\n' +
      '1. फल एवं सब्जियों का स्मृति चित्रण (पत्तियों सहित): आम (पत्तियों सहित), अनार, सेब, पपीता, अमरूद, अंगूर का गुच्छा, गाजर, मूली, लौकी, बैंगन व भिंडी।\n' +
      '   • प्रमुख ध्यान: फल की डंठल, पत्ती की मध्य शिरा (Midrib) व छोटी नसें स्पष्ट बनाएँ; गोलाकार फलों (आम, सेब, अमरूद) में घुमावदार शेडिंग (Curved Strokes) करें तथा अंगूर के प्रत्येक दाने में अलग-अलग छोटा हाइलाइट व छाया दिखाएँ।\n' +
      '2. पक्षी व पशु चित्रण: तोता, मोर, बत्तख, चिड़िया व हिरण। सिर (छोटा अंडाकार), धड़ (बड़ा अंडाकार), पंख की परतें, चोंच व पंजों का सही अनुपात रखें और पंखों की दिशा में हल्के-गहरे पेंसिल स्ट्रोक्स लगाएँ।\n' +
      '3. भारतीय कला व चित्रकला के महत्वपूर्ण OMR तथ्य:\n' +
      '   • अजंता की गुफाएँ (महाराष्ट्र — औरंगाबाद/छत्रपति संभाजीनगर): बौद्ध धर्म से संबंधित विश्व प्रसिद्ध भित्ति चित्र (कुल 30 गुफाएँ; गुफा संख्या 16 का "मरणासन्न राजकुमारी" व गुफा 1 का "पद्मपाणि बोधिसत्व" प्रसिद्ध)।\n' +
      '   • बाघ की गुफाएँ (मध्य प्रदेश), एलोरा की गुफाएँ (महाराष्ट्र — कैलाश मंदिर), भीमबेटका (मध्य प्रदेश — प्रागैतिहासिक शैलचित्र)।\n' +
      '   • भारतीय लोक कलाएँ: मधुबनी चित्रकला (बिहार), वर्ली कला (महाराष्ट्र), कलमकारी (आंध्र प्रदेश), पट्टचित्र (ओडिशा), सांझी व चौक पूरना (उत्तर प्रदेश)।\n' +
      '   • कला शब्द की उत्पत्ति: संस्कृत की "कल्" धातु से। "कला" के दो मुख्य वर्ग — ललित कला (चित्रकला, मूर्तिकला, स्थापत्य, संगीत, काव्य) तथा उपयोगी कला। राजा रवि वर्मा आधुनिक भारतीय चित्रकला के अग्रदूत माने जाते हैं।',
    notes_en:
      'Art & Drawing Ch 10: Memory Drawing — Fruits, Vegetables, Birds & Indian Art Basics.\n' +
      'Covers drawing fruits/vegetables with leaves (mango, apple, pomegranate, papaya, guava, grapes, radish, brinjal, gourd) using curved shading strokes, bird anatomy proportions (parrot, peacock, duck), and key Indian Art Heritage facts for OMR (Ajanta caves in Maharashtra, Bhimbetka prehistoric rock art in MP, Madhubani of Bihar, Warli of Maharashtra, Sanskrit root of Kala, Raja Ravi Varma).',
    definitions_hi:
      '• भित्ति चित्र (Mural / Fresco): गुफाओं या भवनों की दीवारों पर बनाए जाने वाले चित्र (जैसे अजंता की गुफाओं के चित्र)।\n' +
      '• ललित कला (Fine Arts): सौंदर्य और आनंद की अनुभूति कराने वाली पाँच कलाएँ — चित्रकला, मूर्तिकला, वास्तुकला, संगीत और काव्य।\n' +
      '• लोक कला (Folk Art): किसी क्षेत्र विशेष की पारंपरिक जन-संस्कृति से जुड़ी कला (जैसे बिहार की मधुबनी, महाराष्ट्र की वर्ली, यूपी की चौक पूरना)।',
    definitions_en:
      '• Mural/Fresco: Paintings executed directly on cave or building walls (e.g., Ajanta Caves).\n' +
      '• Fine Arts (Lalit Kala): Aesthetic arts—Painting, Sculpture, Architecture, Music, and Poetry.\n' +
      '• Folk Art: Regional traditional art forms like Madhubani (Bihar) and Warli (Maharashtra).',
    short_2m: [
      {
        q_hi: 'अजंता की गुफाएँ किस राज्य में स्थित हैं और उनके चित्र किस धर्म से संबंधित हैं?',
        q_en: 'In which state are the Ajanta Caves located, and which religion do their paintings depict?',
        a_hi: 'अजंता की गुफाएँ महाराष्ट्र राज्य (छत्रपति संभाजीनगर/औरंगाबाद जिला) में स्थित हैं और इनके विश्व प्रसिद्ध भित्ति चित्र मुख्यतः बौद्ध धर्म (जातक कथाओं व बुद्ध के जीवन) से संबंधित हैं।',
        a_en: 'The Ajanta Caves are located in Maharashtra, and their world-famous murals primarily depict Buddhism and Jataka tales.',
      },
      {
        q_hi: 'भारत की किन्हीं दो प्रमुख लोक कलाओं और उनके राज्यों के नाम लिखिए।',
        q_en: 'Name any two famous Indian folk arts and their respective states.',
        a_hi: '1. मधुबनी चित्रकला — बिहार।\n2. वर्ली चित्रकला — महाराष्ट्र।\n(अन्य: कलमकारी — आंध्र प्रदेश, पट्टचित्र — ओडिशा, चौक पूरना — उत्तर प्रदेश)।',
        a_en: '1. Madhubani painting — Bihar.\n2. Warli painting — Maharashtra.\n(Others: Kalamkari — Andhra Pradesh, Pattachitra — Odisha).',
      },
    ],
    medium_3m: [
      {
        q_hi: 'पत्तियों सहित "आम" या "अमरूद" का 15 सेमी स्मृति चित्रण बनाते समय किन तीन बातों का विशेष ध्यान रखना चाहिए?',
        q_en: 'What three key points should be followed while drawing a 15 cm "Mango" or "Guava" with leaves in Memory Drawing?',
        a_hi: '1. स्वाभाविक आकार व अनुपात: आम के ऊपरी गोल उभार, निचले हल्के नुकीले मोड़ (चोंच) तथा 2–3 लंबी नुकीली पत्तियों का सही अनुपात रखें।\n2. घुमावदार शेडिंग: फल के उभार के अनुसार गोल दिशा में 2B→4B→6B से छाया दें और एक ओर प्रकाश का सफेद हाइलाइट छोड़ें।\n3. पत्ती का विवरण: पत्ती की मध्य शिरा (Midrib) व छोटी नसों को उभारकर छाया दें ताकि फल ताज़ा व सजीव लगे।',
        a_en: '1. Natural contour & proportion: capture the curved fullness and tapered tip of the mango along with authentic elongated leaves.\n2. Curved tonal strokes: shade following the fruit’s 3D contour with 2B→4B→6B leaving a clean highlight.\n3. Leaf detailing: define the midrib, side veins, and slight cast shadow of the leaf on the fruit.',
      },
    ],
    long_5m: [
      {
        q_hi: 'फल-सब्जियों व पक्षियों के स्मृति चित्रण की प्रमुख तकनीकें समझाइए तथा भारतीय कला के प्रमुख ऐतिहासिक केंद्रों (अजंता, भीमबेटका व लोक कलाओं) का संक्षिप्त परिचय दीजिए।',
        q_en: 'Explain memory drawing techniques for fruits, vegetables, and birds, and briefly introduce major Indian art centres (Ajanta, Bhimbetka, and Folk Arts).',
        a_hi: 'फल, सब्जी व पक्षी चित्रण तकनीक:\n1. ज्यामितीय आधार: किसी भी फल (सेब/अमरूद → वृत्त; आम/पपीता → अंडाकार; मूली/गाजर → शंकु) और पक्षी (सिर व धड़ के दो अंडाकार) का प्रारंभिक ढाँचा हल्की HB पेंसिल से बनाएँ।\n2. बनावट (Texture): अंगूर के हर दाने पर अलग प्रकाश बिंदु, बैंगन पर चिकना उभार, गाजर-मूली पर हल्की आड़ी धारियाँ तथा तोता/मोर के पंखों पर मुलायम परतों वाली शेडिंग करें।\n3. छाया-प्रकाश: 2B, 4B व 6B पेंसिल का क्रमिक उपयोग करें और डंठल/पत्ती को सजीव बनाएँ।\n\nभारतीय कला परिचय:\n• प्रागैतिहासिक कला: मध्य प्रदेश के "भीमबेटका" की गुफाओं में आदिमानव के प्राचीन शैलचित्र मिलते हैं।\n• अजंता के भित्ति चित्र (महाराष्ट्र): बौद्ध जातक कथाओं का अनुपम रेखा व रंग सौंदर्य।\n• भारतीय लोक कलाएँ: बिहार की मधुबनी, महाराष्ट्र की वर्ली, ओडिशा की पट्टचित्र और उत्तर प्रदेश की सांझी व चौक पूरना भारतीय सांस्कृतिक विविधता की धरोहर हैं।',
        a_en: 'Drawing Techniques:\n1. Basic geometric scaffolding: circles for apple/guava, ovals for mango/birds, cones for carrot/radish.\n2. Surface texture: glossy highlights on brinjal/grapes, subtle ridges on radish/carrot, layered feather strokes on parrot/peacock.\n3. Graduated shading using 2B, 4B, and 6B pencils.\nIndian Art Heritage:\n• Bhimbetka (Madhya Pradesh): Prehistoric rock paintings.\n• Ajanta Caves (Maharashtra): World-renowned Buddhist murals.\n• Folk Traditions: Madhubani (Bihar), Warli (Maharashtra), Pattachitra (Odisha), and Chowk Poorna/Sanjhi (Uttar Pradesh).',
      },
    ],
    important_board: [
      {
        q_hi: 'तटस्थ व प्राथमिक रंगों के अलावा भारतीय कला से जुड़े 4 सर्वाधिक संभावित OMR तथ्य लिखिए।',
        q_en: 'List 4 high-priority Indian Art facts frequently tested in UP Board Drawing OMR questions.',
        a_hi: '1. अजंता की गुफाएँ महाराष्ट्र में हैं (बौद्ध धर्म के भित्ति चित्र)।\n2. भीमबेटका (मध्य प्रदेश) प्रागैतिहासिक शैलचित्रों के लिए प्रसिद्ध है।\n3. मधुबनी लोक कला बिहार राज्य से तथा वर्ली कला महाराष्ट्र राज्य से संबंधित है।\n4. "कला" शब्द संस्कृत भाषा की "कल्" धातु से बना है और ललित कलाएँ 5 होती हैं।',
        a_en: '1. Ajanta Caves are in Maharashtra (Buddhist murals).\n2. Bhimbetka (Madhya Pradesh) is famous for prehistoric rock paintings.\n3. Madhubani folk art belongs to Bihar and Warli to Maharashtra.\n4. The word "Kala" originates from Sanskrit, and there are 5 Fine Arts.',
      },
    ],
    mcqs: [
      {
        q_hi: 'विश्व प्रसिद्ध "अजंता की गुफाएँ" भारत के किस राज्य में स्थित हैं?',
        q_en: 'In which Indian state are the world-famous Ajanta Caves located?',
        options_hi: ['उत्तर प्रदेश', 'मध्य प्रदेश', 'महाराष्ट्र', 'राजस्थान'],
        options_en: ['Uttar Pradesh', 'Madhya Pradesh', 'Maharashtra', 'Rajasthan'],
        correct: 'C',
        exp_hi: 'अजंता की गुफाएँ महाराष्ट्र राज्य में स्थित हैं।',
        exp_en: 'The Ajanta Caves are located in Maharashtra.',
      },
      {
        q_hi: 'प्रसिद्ध "मधुबनी चित्रकला" (Madhubani Painting) भारत के किस राज्य की लोक कला है?',
        q_en: 'Famous Madhubani Painting is a traditional folk art of which Indian state?',
        options_hi: ['गुजरात', 'बिहार', 'पंजाब', 'केरल'],
        options_en: ['Gujarat', 'Bihar', 'Punjab', 'Kerala'],
        correct: 'B',
        exp_hi: 'मधुबनी (मिथिला) चित्रकला बिहार राज्य की विश्व प्रसिद्ध लोक कला है।',
        exp_en: 'Madhubani (Mithila) painting is a renowned folk art of Bihar.',
      },
      {
        q_hi: '"कला" शब्द मूलतः किस भाषा का शब्द है?',
        q_en: 'The word "Kala" (Art) originally belongs to which language?',
        options_hi: ['फारसी', 'अंग्रेजी', 'संस्कृत', 'फ्रेंच'],
        options_en: ['Persian', 'English', 'Sanskrit', 'French'],
        correct: 'C',
        exp_hi: '"कला" शब्द की उत्पत्ति संस्कृत भाषा से हुई है।',
        exp_en: 'The word "Kala" is derived from Sanskrit.',
      },
      {
        q_hi: 'प्रागैतिहासिक शैलचित्रों के लिए प्रसिद्ध "भीमबेटका" की गुफाएँ किस राज्य में स्थित हैं?',
        q_en: 'In which state are the prehistoric Bhimbetka rock shelters located?',
        options_hi: ['मध्य प्रदेश', 'तमिलनाडु', 'असम', 'उत्तराखंड'],
        options_en: ['Madhya Pradesh', 'Tamil Nadu', 'Assam', 'Uttarakhand'],
        correct: 'A',
        exp_hi: 'भीमबेटका की प्रागैतिहासिक गुफाएँ मध्य प्रदेश के रायसेन जिले में स्थित हैं।',
        exp_en: 'Bhimbetka prehistoric rock shelters are located in Madhya Pradesh.',
      },
      {
        q_hi: 'प्रसिद्ध "वर्ली लोक चित्रकला" (Warli Painting) भारत के किस राज्य से संबंधित है?',
        q_en: 'Traditional Warli folk painting belongs to which Indian state?',
        options_hi: ['बिहार', 'महाराष्ट्र', 'असम', 'पंजाब'],
        options_en: ['Bihar', 'Maharashtra', 'Assam', 'Punjab'],
        correct: 'B',
        exp_hi: 'वर्ली (Warli) महाराष्ट्र की प्राचीन जनजातीय लोक चित्रकला है।',
        exp_en: 'Warli is a renowned tribal folk painting tradition of Maharashtra.',
      },
      {
        q_hi: 'बाघ की गुफाएँ (Bagh Caves) भारत के किस राज्य में स्थित हैं?',
        q_en: 'In which Indian state are the Bagh Caves located?',
        options_hi: ['मध्य प्रदेश', 'केरल', 'हिमाचल प्रदेश', 'बिहार'],
        options_en: ['Madhya Pradesh', 'Kerala', 'Himachal Pradesh', 'Bihar'],
        correct: 'A',
        exp_hi: 'बाघ की बौद्ध गुफाएँ मध्य प्रदेश के धार जिले में स्थित हैं।',
        exp_en: 'The Bagh Caves are located in Dhar district, Madhya Pradesh.',
      },
      {
        q_hi: 'आधुनिक भारतीय चित्रकला के अग्रदूत और "भारतमाता/पौराणिक तैलचित्रों" के लिए प्रसिद्ध चित्रकार कौन हैं?',
        q_en: 'Who is celebrated as a pioneer of modern Indian oil painting for mythological portraits?',
        options_hi: ['राजा रवि वर्मा', 'कालिदास', 'तुलसीदास', 'प्रेमचंद'],
        options_en: ['Raja Ravi Varma', 'Kalidasa', 'Tulsidas', 'Premchand'],
        correct: 'A',
        exp_hi: 'राजा रवि वर्मा आधुनिक भारतीय चित्रकला के प्रमुख अग्रदूत माने जाते हैं।',
        exp_en: 'Raja Ravi Varma is widely regarded as a pioneer of modern Indian painting.',
      },
      {
        q_hi: 'भारतीय परंपरा में ललित कलाओं (Fine Arts) की कुल संख्या कितनी मानी जाती है?',
        q_en: 'How many Fine Arts (Lalit Kala) are traditionally recognized in Indian aesthetics?',
        options_hi: ['3', '5', '7', '9'],
        options_en: ['3', '5', '7', '9'],
        correct: 'B',
        exp_hi: 'पाँच ललित कलाएँ मानी जाती हैं: चित्रकला, मूर्तिकला, स्थापत्यकला, संगीत और काव्य।',
        exp_en: 'There are 5 Fine Arts: Painting, Sculpture, Architecture, Music, and Poetry.',
      },
    ],
    summary_hi: 'फल, सब्जियों व पक्षियों के प्राकृतिक अनुपात, घुमावदार 2B/4B/6B शेडिंग और भारतीय कला धरोहर (अजंता, भीमबेटका, मधुबनी, वर्ली) से स्मृति चित्रण व OMR दोनों में श्रेष्ठ प्रदर्शन होता है।',
    summary_en: 'Natural contours, curved 2B/4B/6B shading for fruits/birds, and Indian art heritage knowledge ensure high scores in both sketching and OMR.',
  },
];
