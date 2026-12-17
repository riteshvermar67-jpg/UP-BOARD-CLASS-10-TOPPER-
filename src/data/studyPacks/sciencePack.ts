import type { ChapterStudyPack } from './types.ts';

/**
 * Complete Chapter-Wise Study Pack for Subject 1: SCIENCE (विज्ञान — Code 931)
 * Covers all 13 rationalized UPMSP 2026-27 chapters with:
 * - Simple Hindi Notes & English Notes
 * - Important Definitions & Formulas
 * - Short Q&A (2 Marks), Medium Q&A (3 Marks), Long Q&A (5 Marks)
 * - Important Board Examination Questions
 * - 4 Authentic Conceptual MCQs per chapter (strictly practice, never fake PYQs)
 */
export const SCIENCE_STUDY_PACK: ChapterStudyPack[] = [
  {
    subject_id: 'science',
    chapter_number: 1,
    notes_hi:
      '1. परिचय:\nजब एक या अधिक पदार्थ आपस में क्रिया करके नए गुणधर्मों वाले नए पदार्थ बनाते हैं, तो इसे रासायनिक अभिक्रिया कहते हैं। उदाहरण: मैग्नीशियम रिबन का वायु में जलकर MgO बनाना (2Mg + O₂ → 2MgO)।\n\n2. रासायनिक समीकरण व संतुलन:\nद्रव्यमान संरक्षण के नियम के अनुसार अभिकारकों एवं उत्पादों में प्रत्येक तत्व के परमाणुओं की संख्या समान होनी चाहिए।\n\n3. अभिक्रिया के मुख्य प्रकार:\n• संयोजन (Combination): CaO + H₂O → Ca(OH)₂ + ऊष्मा\n• वियोजन (Decomposition): CaCO₃ → CaO + CO₂ (ऊष्मीय), 2AgCl → 2Ag + Cl₂ (प्रकाशीय)\n• विस्थापन (Displacement): Fe + CuSO₄ → FeSO₄ + Cu\n• द्विविस्थापन (Double Displacement): Na₂SO₄ + BaCl₂ → BaSO₄↓ + 2NaCl\n• उपचयन-अपचयन (Redox): CuO + H₂ → Cu + H₂O\n\n4. दैनिक जीवन में उपचयन के प्रभाव:\n• संक्षारण (Corrosion): लोहे पर जंग लगना (Fe₂O₃·xH₂O), चाँदी का काला पड़ना।\n• विकृतगंधिता (Rancidity): तेल-वसा युक्त भोजन का ऑक्सीकरण होकर दुर्गंध देना; इसे रोकने हेतु चिप्स की थैली में नाइट्रोजन (N₂) गैस भरी जाती है।',
    notes_en:
      '1. Introduction:\nA chemical reaction transforms reactants into new products with distinct properties, e.g. burning magnesium ribbon: 2Mg + O₂ → 2MgO.\n\n2. Balanced Chemical Equations:\nFollowing the Law of Conservation of Mass, the number of atoms of each element must be equal on both sides.\n\n3. Types of Chemical Reactions:\n• Combination: CaO + H₂O → Ca(OH)₂ + Heat (exothermic)\n• Decomposition: Thermal (CaCO₃ → CaO + CO₂), Electrolytic (2H₂O → 2H₂ + O₂), Photolytic (2AgBr → 2Ag + Br₂)\n• Displacement: Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s)\n• Double Displacement (Precipitation): Na₂SO₄ + BaCl₂ → BaSO₄↓ + 2NaCl\n• Redox: Simultaneous oxidation (gain of O / loss of H) and reduction (loss of O / gain of H).\n\n4. Effects of Oxidation:\n• Corrosion (rusting of iron, tarnishing of silver/copper)\n• Rancidity (oxidation of fats/oils; prevented by flushing food packets with Nitrogen gas).',
    definitions_hi:
      '• रासायनिक अभिक्रिया: वह प्रक्रिया जिसमें नए गुणधर्मों वाले नए पदार्थ बनते हैं।\n• संतुलित समीकरण: वह समीकरण जिसमें दोनों पक्षों में प्रत्येक तत्व के परमाणुओं की संख्या बराबर हो।\n• ऊष्माक्षेपी अभिक्रिया (Exothermic): जिनमें उत्पाद के साथ ऊष्मा उत्सर्जित होती है (जैसे श्वसन)।\n• ऊष्माशोषी अभिक्रिया (Endothermic): जिनमें ऊष्मा का अवशोषण होता है (जैसे CaCO₃ का वियोजन)।\n• उपचयन (Oxidation): ऑक्सीजन की वृद्धि या हाइड्रोजन का ह्रास।\n• अपचयन (Reduction): ऑक्सीजन का ह्रास या हाइड्रोजन की वृद्धि।\n• संक्षारण (Corrosion): नमी व अम्ल के संपर्क से धातु की सतह का धीरे-धीरे क्षरण।\n• विकृतगंधिता (Rancidity): वसायुक्त भोजन के ऑक्सीकरण से स्वाद व गंध का बदलना।',
    definitions_en:
      '• Chemical Reaction: Process forming new substances with new properties.\n• Balanced Equation: Equal number of atoms of each element on reactant and product sides.\n• Exothermic Reaction: Releases heat along with products (e.g. respiration).\n• Endothermic Reaction: Absorbs heat energy to proceed.\n• Oxidation: Gain of oxygen or loss of hydrogen.\n• Reduction: Loss of oxygen or gain of hydrogen.\n• Corrosion: Gradual degradation of metals by moisture, air, or acids.\n• Rancidity: Aerial oxidation of oils and fats causing foul smell and taste.',
    short_2m: [
      {
        q_hi: 'वायु में जलाने से पहले मैग्नीशियम रिबन को रेगमाल से साफ क्यों किया जाता है? (2 अंक)',
        q_en: 'Why is a magnesium ribbon cleaned with sandpaper before burning in air? (2 Marks)',
        a_hi: 'मैग्नीशियम रिबन की सतह पर वायुमंडलीय ऑक्सीजन से क्रिया के कारण मैग्नीशियम ऑक्साइड (MgO) की एक सुरक्षात्मक परत जम जाती है, जो इसके जलने में बाधा डालती है। इस परत को हटाने के लिए रिबन को रेगमाल से साफ किया जाता है।',
        a_en: 'A protective layer of magnesium oxide (MgO) forms on its surface due to reaction with air, hindering ignition. Sandpaper removes this oxide layer so magnesium burns smoothly.',
      },
      {
        q_hi: 'चिप्स की थैलियों में नाइट्रोजन गैस क्यों भरी जाती है? (2 अंक)',
        q_en: 'Why are packets of potato chips flushed with nitrogen gas? (2 Marks)',
        a_hi: 'नाइट्रोजन एक कम क्रियाशील (अक्रिय) गैस है। यह थैली के भीतर ऑक्सीजन को हटाकर तेल व वसा के ऑक्सीकरण (विकृतगंधिता) को रोकती है, जिससे चिप्स लंबे समय तक ताजे रहते हैं।',
        a_en: 'Nitrogen is an unreactive gas that displaces oxygen inside the packet, preventing oxidation (rancidity) of oils and fats so the chips stay fresh.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'विस्थापन एवं द्विविस्थापन अभिक्रिया में अंतर उदाहरण सहित स्पष्ट कीजिए। (3 अंक)',
        q_en: 'Differentiate between displacement and double displacement reactions with balanced examples. (3 Marks)',
        a_hi: '1. विस्थापन अभिक्रिया: अधिक क्रियाशील तत्व कम क्रियाशील तत्व को उसके यौगिक के विलयन से विस्थापित कर देता है। उदाहरण: Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s)।\n2. द्विविस्थापन अभिक्रिया: दो यौगिकों के बीच आयनों का परस्पर आदान-प्रदान होता है और प्रायः अविलेय अवक्षेप बनता है। उदाहरण: Na₂SO₄(aq) + BaCl₂(aq) → BaSO₄(s)↓ + 2NaCl(aq)।',
        a_en: '1. Displacement Reaction: A more reactive element displaces a less reactive element from its salt solution. Example: Fe(s) + CuSO₄(aq) → FeSO₄(aq) + Cu(s).\n2. Double Displacement Reaction: Two compounds exchange ions to form new compounds, often forming a precipitate. Example: Na₂SO₄(aq) + BaCl₂(aq) → BaSO₄(s)↓ + 2NaCl(aq).',
      },
    ],
    long_5m: [
      {
        q_hi: 'रासायनिक अभिक्रियाओं के पाँच प्रमुख प्रकारों (संयोजन, वियोजन, विस्थापन, द्विविस्थापन तथा रेडॉक्स) का संतुलित समीकरण सहित वर्णन कीजिए। (5 अंक)',
        q_en: 'Explain the five major types of chemical reactions (Combination, Decomposition, Displacement, Double Displacement, and Redox) with balanced equations. (5 Marks)',
        a_hi: '1. संयोजन अभिक्रिया: दो या अधिक अभिकारक मिलकर एकल उत्पाद बनाते हैं। समीकरण: CaO(s) + H₂O(l) → Ca(OH)₂(aq) + ऊष्मा।\n2. वियोजन अभिक्रिया: एकल अभिकारक टूटकर दो या अधिक सरल उत्पाद देता है (ऊष्मा, विद्युत या प्रकाश द्वारा)। समीकरण: CaCO₃(s) —(ऊष्मा)→ CaO(s) + CO₂(g)।\n3. विस्थापन अभिक्रिया: अधिक क्रियाशील धातु कम क्रियाशील धातु को हटाती है। समीकरण: Zn(s) + CuSO₄(aq) → ZnSO₄(aq) + Cu(s)।\n4. द्विविस्थापन अभिक्रिया: अभिकारकों के बीच आयनों का आदान-प्रदान होता है। समीकरण: AgNO₃(aq) + NaCl(aq) → AgCl(s)↓ + NaNO₃(aq)।\n5. रेडॉक्स (उपचयन-अपचयन) अभिक्रिया: जिसमें एक पदार्थ का उपचयन तथा दूसरे का अपचयन साथ-साथ होता है। समीकरण: CuO + H₂ —(ऊष्मा)→ Cu + H₂O (यहाँ H₂ का उपचयन तथा CuO का अपचयन हुआ है)।',
        a_en: '1. Combination: Two or more reactants form one product: CaO(s) + H₂O(l) → Ca(OH)₂(aq) + Heat.\n2. Decomposition: A single reactant breaks into simpler products: CaCO₃(s) —(Heat)→ CaO(s) + CO₂(g).\n3. Displacement: More reactive element displaces a less reactive one: Zn(s) + CuSO₄(aq) → ZnSO₄(aq) + Cu(s).\n4. Double Displacement: Exchange of ions between two reactants: AgNO₃(aq) + NaCl(aq) → AgCl(s)↓ + NaNO₃(aq).\n5. Redox: Simultaneous oxidation and reduction: CuO + H₂ → Cu + H₂O (H₂ is oxidised; CuO is reduced).',
      },
    ],
    important_board: [
      {
        q_hi: 'श्वसन को ऊष्माक्षेपी अभिक्रिया क्यों कहते हैं? संतुलित रासायनिक समीकरण लिखिए।',
        q_en: 'Why is respiration considered an exothermic reaction? Write its balanced equation.',
        a_hi: 'श्वसन प्रक्रिया में कोशिकाओं के भीतर ग्लूकोज का ऑक्सीजन से संयोग होकर कार्बन डाइऑक्साइड, जल तथा ऊर्जा (ऊष्मा) मुक्त होती है, इसलिए यह ऊष्माक्षेपी अभिक्रिया है।\nसमीकरण: C₆H₁₂O₆(aq) + 6O₂(aq) → 6CO₂(aq) + 6H₂O(l) + ऊर्जा।',
        a_en: 'During respiration, glucose reacts with oxygen inside cells to form CO₂, water, and release heat energy:\nC₆H₁₂O₆(aq) + 6O₂(aq) → 6CO₂(aq) + 6H₂O(l) + Energy.',
      },
    ],
    mcqs: [
      {
        q_hi: 'Fe₂O₃ + 2Al → Al₂O₃ + 2Fe किस प्रकार की रासायनिक अभिक्रिया है?',
        q_en: 'The reaction Fe₂O₃ + 2Al → Al₂O₃ + 2Fe is an example of:',
        options_hi: ['संयोजन अभिक्रिया', 'द्विविस्थापन अभिक्रिया', 'वियोजन अभिक्रिया', 'विस्थापन अभिक्रिया'],
        options_en: ['Combination reaction', 'Double displacement reaction', 'Decomposition reaction', 'Displacement reaction'],
        correct: 'D',
        exp_hi: 'अधिक क्रियाशील एल्युमिनियम (Al) कम क्रियाशील लोहे (Fe) को उसके ऑक्साइड से विस्थापित कर रहा है।',
        exp_en: 'More reactive Aluminium displaces Iron from iron oxide, making it a displacement reaction.',
      },
      {
        q_hi: 'श्याम-श्वेत फोटोग्राफी में किस यौगिक का प्रकाशीय वियोजन प्रयुक्त होता है?',
        q_en: 'Which compound undergoes photolytic decomposition in black-and-white photography?',
        options_hi: ['AgBr (सिल्वर ब्रोमाइड)', 'CaCO₃', 'NaCl', 'CuSO₄'],
        options_en: ['AgBr (Silver bromide)', 'CaCO₃', 'NaCl', 'CuSO₄'],
        correct: 'A',
        exp_hi: 'सूर्य के प्रकाश में 2AgBr → 2Ag + Br₂ प्रकाशीय वियोजन होता है।',
        exp_en: 'Silver bromide decomposes in sunlight (2AgBr → 2Ag + Br₂), used in black-and-white photography.',
      },
      {
        q_hi: 'लोहे की कील को कॉपर सल्फेट के नीले विलयन में डुबोने पर विलयन का रंग कैसा हो जाता है?',
        q_en: 'When an iron nail is dipped in blue copper sulphate solution, the solution turns:',
        options_hi: ['लाल', 'हल्का हरा', 'काला', 'रंगहीन'],
        options_en: ['Red', 'Pale green', 'Black', 'Colourless'],
        correct: 'B',
        exp_hi: 'Fe + CuSO₄ → FeSO₄ + Cu में फेरस सल्फेट (FeSO₄) बनने के कारण विलयन हल्का हरा हो जाता है।',
        exp_en: 'Formation of ferrous sulphate (FeSO₄) changes the blue colour to pale green.',
      },
      {
        q_hi: 'रासायनिक समीकरण को संतुलित करना किस नियम पर आधारित है?',
        q_en: 'Balancing a chemical equation is based on which law?',
        options_hi: ['ओम का नियम', 'द्रव्यमान संरक्षण का नियम', 'परावर्तन का नियम', 'गुरुत्वाकर्षण का नियम'],
        options_en: ["Ohm's Law", 'Law of Conservation of Mass', 'Law of Reflection', 'Law of Gravitation'],
        correct: 'B',
        exp_hi: 'द्रव्यमान संरक्षण के नियम के अनुसार रासायनिक अभिक्रिया में द्रव्यमान न बनता है और न नष्ट होता है।',
        exp_en: 'Mass is neither created nor destroyed during a chemical reaction.',
      },
    ],
    summary_hi: 'अभिक्रिया संतुलन (द्रव्यमान संरक्षण), 5 प्रकार की अभिक्रियाएँ (संयोजन, वियोजन, विस्थापन, द्विविस्थापन, रेडॉक्स), संक्षारण एवं विकृतगंधिता।',
    summary_en: 'Balanced equations, 5 reaction types (Combination, Decomposition, Displacement, Double Displacement, Redox), corrosion, and rancidity.',
  },
  {
    subject_id: 'science',
    chapter_number: 2,
    notes_hi:
      '1. अम्ल व क्षारक:\n• अम्ल स्वाद में खट्टे होते हैं, नीले लिटमस को लाल करते हैं तथा जलीय विलयन में H⁺ आयन देते हैं (जैसे HCl, H₂SO₄, CH₃COOH)।\n• क्षारक स्वाद में कड़वे होते हैं, लाल लिटमस को नीला करते हैं तथा जलीय विलयन में OH⁻ आयन देते हैं (जैसे NaOH, KOH)।\n\n2. प्रमुख अभिक्रियाएँ:\n• अम्ल + धातु → लवण + H₂↑ (Zn + H₂SO₄ → ZnSO₄ + H₂↑)\n• उदासीनीकरण: अम्ल + क्षारक → लवण + जल (HCl + NaOH → NaCl + H₂O)\n\n3. pH स्केल (0 से 14):\n• pH = 7 उदासीन (शुद्ध जल), pH < 7 अम्लीय, pH > 7 क्षारीय।\n• मुँह का pH 5.5 से कम होने पर दंत क्षय प्रारंभ होता है। वर्षा जल का pH 5.6 से कम हो तो अम्लीय वर्षा कहलाती है।\n\n4. पाँच प्रमुख लवण व सूत्र:\n• विरंजक चूर्ण: CaOCl₂ (जल को जीवाणुरहित करना)\n• बेकिंग सोडा: NaHCO₃ (बेकरी व प्रतिअम्ल)\n• धावन सोडा: Na₂CO₃·10H₂O (जल की स्थायी कठोरता हटाना)\n• प्लास्टर ऑफ पेरिस (POP): CaSO₄·½H₂O (टूटी हड्डी जोड़ना व मूर्तियाँ बनाना)।',
    notes_en:
      '1. Acids & Bases:\n• Acids are sour, turn blue litmus red, and release H⁺(aq) ions in water.\n• Bases are bitter, soapy, turn red litmus blue, and release OH⁻(aq) ions.\n\n2. Key Reactions:\n• Acid + Metal → Salt + H₂↑\n• Neutralisation: Acid + Base → Salt + Water (HCl + NaOH → NaCl + H₂O)\n• Acid + Metal Carbonate → Salt + CO₂↑ + H₂O\n\n3. pH Scale (0 to 14):\n• pH = 7 Neutral, pH < 7 Acidic, pH > 7 Basic.\n• Tooth decay starts below pH 5.5; acid rain occurs below pH 5.6.\n\n4. Important Salts:\n• Bleaching Powder (CaOCl₂): Disinfecting drinking water.\n• Baking Soda (NaHCO₃): Cooking, antacid, soda-acid fire extinguisher.\n• Washing Soda (Na₂CO₃·10H₂O): Removing permanent hardness of water.\n• Plaster of Paris (CaSO₄·½H₂O): Setting fractured bones and making casts.',
    definitions_hi:
      '• सूचक (Indicator): वे पदार्थ जो रंग या गंध बदलकर अम्ल व क्षारक की पहचान कराते हैं (लिटमस, हल्दी, मेथिल ऑरेंज, फिनॉल्फ्थेलिन)।\n• उदासीनीकरण अभिक्रिया: अम्ल एवं क्षारक की क्रिया से लवण और जल बनना।\n• pH स्केल: किसी विलयन में हाइड्रोजन आयन (H⁺) की सांद्रता मापने का पैमाना (0 से 14)।\n• क्रिस्टलन का जल: लवण के एक सूत्र इकाई में जल के निश्चित अणुओं की संख्या (जैसे CuSO₄·5H₂O में 5 अणु)।\n• क्लोर-क्षार प्रक्रिया: NaCl के जलीय विलयन के विद्युत अपघटन से NaOH, Cl₂ व H₂ प्राप्त करना।',
    definitions_en:
      '• Indicator: Substance showing acidic or basic nature via colour/odour change.\n• Neutralisation: Reaction of an acid with a base forming salt and water.\n• pH Scale: Scale (0–14) measuring H⁺ ion concentration in a solution.\n• Water of Crystallisation: Fixed number of water molecules in one formula unit of a salt (e.g., Na₂CO₃·10H₂O).\n• Chlor-Alkali Process: Electrolysis of brine (aq. NaCl) yielding NaOH, Cl₂, and H₂.',
    short_2m: [
      {
        q_hi: 'पीतल एवं ताँबे के बर्तनों में दही एवं खट्टे पदार्थ क्यों नहीं रखने चाहिए? (2 अंक)',
        q_en: 'Why should curd and sour substances not be kept in brass and copper vessels? (2 Marks)',
        a_hi: 'दही व खट्टे पदार्थों में अम्ल होता है जो पीतल और ताँबे की धातुओं से अभिक्रिया करके विषैले धात्विक लवण बनाता है, जिससे भोजन स्वास्थ्य के लिए हानिकारक हो जाता है।',
        a_en: 'Curd and sour foods contain acids that react with brass and copper to form toxic metallic salts, making the food unfit for consumption.',
      },
      {
        q_hi: 'प्लास्टर ऑफ पेरिस (POP) को आर्द्रता-रोधी बर्तन में क्यों रखा जाता है? समीकरण लिखिए। (2 अंक)',
        q_en: 'Why should Plaster of Paris be stored in a moisture-proof container? Give equation. (2 Marks)',
        a_hi: 'आर्द्रता (जल) के संपर्क में आने पर प्लास्टर ऑफ पेरिस कठोर जिप्सम में बदलकर जम जाता है।\nसमीकरण: CaSO₄·½H₂O + 1½H₂O → CaSO₄·2H₂O (जिप्सम)।',
        a_en: 'In presence of moisture, Plaster of Paris absorbs water and sets into hard solid gypsum:\nCaSO₄·½H₂O + 1½H₂O → CaSO₄·2H₂O (Gypsum).',
      },
    ],
    medium_3m: [
      {
        q_hi: 'बेकिंग सोडा (NaHCO₃) बनाने की विधि, रासायनिक समीकरण तथा इसके तीन उपयोग लिखिए। (3 अंक)',
        q_en: 'Write the preparation equation and three uses of Baking Soda (NaHCO₃). (3 Marks)',
        a_hi: 'निर्माण समीकरण: NaCl + H₂O + CO₂ + NH₃ → NH₄Cl + NaHCO₃ (सोडियम हाइड्रोजनकार्बोनेट)।\nउपयोग:\n1. बेकिंग पाउडर बनाने में (केक व डबलरोटी को मुलायम व स्पंजी बनाने हेतु)।\n2. पेट की अम्लता दूर करने में प्रतिअम्ल (Antacid) के रूप में।\n3. सोडा-अम्ल अग्निशामक यंत्रों में।',
        a_en: 'Preparation: NaCl + H₂O + CO₂ + NH₃ → NH₄Cl + NaHCO₃.\nUses:\n1. Making baking powder to make cakes soft and spongy.\n2. As an antacid to neutralise excess stomach acid.\n3. In soda-acid fire extinguishers.',
      },
    ],
    long_5m: [
      {
        q_hi: 'विरंजक चूर्ण (CaOCl₂) तथा धावन सोडा (Na₂CO₃·10H₂O) के रासायनिक नाम, निर्माण के समीकरण एवं प्रमुख उपयोग लिखिए। (5 अंक)',
        q_en: 'Write chemical names, preparation equations, and major uses of Bleaching Powder and Washing Soda. (5 Marks)',
        a_hi: '1. विरंजक चूर्ण (कैल्सियम ऑक्सीक्लोराइड — CaOCl₂):\nनिर्माण: शुष्क बुझे हुए चूने पर क्लोरीन गैस प्रवाहित करने पर बनता है — Ca(OH)₂ + Cl₂ → CaOCl₂ + H₂O।\nउपयोग: (i) पीने के जल को जीवाणुरहित करने में, (ii) वस्त्र व कागज उद्योग में विरंजन हेतु, (iii) रासायनिक उद्योग में उपचायक के रूप में।\n\n2. धावन सोडा (सोडियम कार्बोनेट डेकाहाइड्रेट — Na₂CO₃·10H₂O):\nनिर्माण: बेकिंग सोडा को गर्म करके सोडियम कार्बोनेट प्राप्त कर उसका पुनः क्रिस्टलीकरण किया जाता है — Na₂CO₃ + 10H₂O → Na₂CO₃·10H₂O।\nउपयोग: (i) काँच, साबुन व कागज उद्योग में, (ii) जल की स्थायी कठोरता हटाने में, (iii) घरों में सफाई अभिकर्मक के रूप में।',
        a_en: '1. Bleaching Powder (Calcium Oxychloride — CaOCl₂):\nPreparation: Ca(OH)₂ + Cl₂ → CaOCl₂ + H₂O.\nUses: Disinfecting drinking water, bleaching cotton/linen/wood pulp, oxidising agent in chemical industries.\n\n2. Washing Soda (Sodium Carbonate Decahydrate — Na₂CO₃·10H₂O):\nPreparation: Recrystallisation of sodium carbonate: Na₂CO₃ + 10H₂O → Na₂CO₃·10H₂O.\nUses: Glass/soap/paper manufacture, removing permanent hardness of water, domestic cleaning agent.',
      },
    ],
    important_board: [
      {
        q_hi: 'दैनिक जीवन में pH का महत्व चार उदाहरणों सहित स्पष्ट कीजिए।',
        q_en: 'Explain the importance of pH in everyday life with four examples.',
        a_hi: '1. हमारा शरीर 7.0 से 7.8 pH परास में कार्य करता है।\n2. आमाशय में HCl पाचन में सहायता करता है; अधिक अम्लता पर Mg(OH)₂ (मिल्क ऑफ मैग्नीशिया) प्रतिअम्ल दिया जाता है।\n3. मुँह का pH 5.5 से कम होने पर दाँत का इनेमल क्षय होने लगता है।\n4. मधुमक्खी के डंक में मेथेनॉइक अम्ल होता है, जिस पर बेकिंग सोडा लगाने से आराम मिलता है।',
        a_en: '1. Human body functions within pH 7.0–7.8.\n2. Stomach produces HCl for digestion; antacids like Mg(OH)₂ relieve acidity.\n3. Tooth enamel corrodes when mouth pH falls below 5.5.\n4. Bee sting injects methanoic acid, relieved by applying mild base like baking soda.',
      },
    ],
    mcqs: [
      {
        q_hi: 'कोई विलयन लाल लिटमस को नीला कर देता है, इसका संभावित pH मान क्या होगा?',
        q_en: 'A solution turns red litmus blue; its pH is likely to be:',
        options_hi: ['1', '4', '5', '10'],
        options_en: ['1', '4', '5', '10'],
        correct: 'D',
        exp_hi: 'क्षारीय विलयन लाल लिटमस को नीला करते हैं और उनका pH मान 7 से अधिक (जैसे 10) होता है।',
        exp_en: 'Basic solutions turn red litmus blue and have pH greater than 7.',
      },
      {
        q_hi: 'विरंजक चूर्ण का सही रासायनिक सूत्र कौन-सा है?',
        q_en: 'What is the correct chemical formula of Bleaching Powder?',
        options_hi: ['CaCO₃', 'CaOCl₂', 'NaHCO₃', 'CaSO₄·½H₂O'],
        options_en: ['CaCO₃', 'CaOCl₂', 'NaHCO₃', 'CaSO₄·½H₂O'],
        correct: 'B',
        exp_hi: 'विरंजक चूर्ण का सूत्र CaOCl₂ (कैल्सियम ऑक्सीक्लोराइड) होता है।',
        exp_en: 'Bleaching powder is calcium oxychloride with formula CaOCl₂.',
      },
      {
        q_hi: 'जल की स्थायी कठोरता हटाने के लिए किस सोडियम यौगिक का उपयोग होता है?',
        q_en: 'Which sodium compound is used for softening hard water?',
        options_hi: ['धावन सोडा (Na₂CO₃·10H₂O)', 'साधारण नमक (NaCl)', 'कास्टिक सोडा (NaOH)', 'सोडियम सल्फेट'],
        options_en: ['Washing soda (Na₂CO₃·10H₂O)', 'Common salt (NaCl)', 'Caustic soda (NaOH)', 'Sodium sulphate'],
        correct: 'A',
        exp_hi: 'धावन सोडा जल में उपस्थित कैल्सियम व मैग्नीशियम आयनों को अवक्षेपित कर कठोरता हटाता है।',
        exp_en: 'Washing soda removes permanent hardness of water.',
      },
      {
        q_hi: 'दंत क्षय (Tooth decay) किस pH मान से कम होने पर प्रारंभ हो जाता है?',
        q_en: 'Tooth decay starts when the pH of the mouth falls below:',
        options_hi: ['7.0', '6.5', '5.5', '8.2'],
        options_en: ['7.0', '6.5', '5.5', '8.2'],
        correct: 'C',
        exp_hi: 'मुँह का pH 5.5 से कम होने पर कैल्सियम हाइड्रॉक्सीएपेटाइट से बना इनेमल संक्षारित होने लगता है।',
        exp_en: 'Below pH 5.5, tooth enamel begins to corrode.',
      },
    ],
    summary_hi: 'अम्ल-क्षारक गुण, उदासीनीकरण, pH स्केल (0–14) व दैनिक जीवन में महत्व, तथा NaOH, CaOCl₂, NaHCO₃, Na₂CO₃·10H₂O, POP के सूत्र व उपयोग।',
    summary_en: 'Acids & bases, neutralisation, pH scale (0–14), and preparation/uses of Bleaching Powder, Baking Soda, Washing Soda, and Plaster of Paris.',
  },
  {
    subject_id: 'science',
    chapter_number: 3,
    notes_hi:
      '1. भौतिक गुण:\n• धातुएँ चमकदार, आघातवर्ध्य (चादर बनाई जा सके), तन्य (तार खींचा जा सके) तथा ऊष्मा व विद्युत की सुचालक होती हैं। अपवाद: पारा (Hg) कमरे के ताप पर द्रव है।\n• अधातुएँ भंगुर व कुचालक होती हैं। अपवाद: आयोडीन चमकीला है, ग्रेफाइट विद्युत का सुचालक है, ब्रोमीन (Br) द्रव अधातु है।\n\n2. रासायनिक गुण व सक्रियता श्रेणी:\n• उभयधर्मी ऑक्साइड (Amphoteric): Al₂O₃ तथा ZnO अम्ल व क्षारक दोनों से क्रिया करते हैं।\n• सक्रियता श्रेणी: K > Na > Ca > Mg > Al > Zn > Fe > Pb > [H] > Cu > Hg > Ag > Au।\n\n3. आयनिक यौगिक (जैसे NaCl):\nइलेक्ट्रॉन स्थानांतरण से बनते हैं; गलनांक उच्च होता है; जल में विलेय तथा गलित/जलीय अवस्था में विद्युत के सुचालक होते हैं।\n\n4. धातुकर्म व संक्षारण निवारण:\n• भर्जन (Roasting): सल्फाइड अयस्क को वायु की उपस्थिति में गर्म करना (2ZnS + 3O₂ → 2ZnO + 2SO₂)।\n• निस्तापन (Calcination): कार्बोनेट अयस्क को सीमित वायु में गर्म करना (ZnCO₃ → ZnO + CO₂)।\n• यशदलेपन (Galvanisation): लोहे पर जिंक (Zn) की परत चढ़ाना; मिश्रधातु: पीतल (Cu+Zn), काँसा (Cu+Sn), सोल्डर (Pb+Sn)।',
    notes_en:
      '1. Physical Properties:\n• Metals are lustrous, malleable, ductile, sonorous, and good conductors (Exception: Mercury is liquid).\n• Non-metals are brittle and poor conductors (Exceptions: Graphite conducts electricity; Iodine is lustrous; Bromine is liquid).\n\n2. Chemical Properties & Reactivity Series:\n• Amphoteric oxides (Al₂O₃, ZnO) react with both acids and bases.\n• Reactivity Series: K > Na > Ca > Mg > Al > Zn > Fe > Pb > [H] > Cu > Hg > Ag > Au.\n\n3. Ionic Compounds:\nFormed by electron transfer (e.g. NaCl, MgCl₂); high melting points, soluble in water, conduct electricity in molten/aqueous state.\n\n4. Metallurgy & Corrosion Prevention:\n• Roasting (sulphide ores in excess air) vs Calcination (carbonate ores in limited air).\n• Electrolytic refining of copper; Galvanisation (zinc coating on iron); Alloys like Brass (Cu+Zn) and Bronze (Cu+Sn).',
    definitions_hi:
      '• आघातवर्ध्यता (Malleability): धातुओं को पीटकर पतली चादर बनाने का गुण।\n• तन्यता (Ductility): धातुओं को खींचकर पतले तार बनाने का गुण (सोना सर्वाधिक तन्य है)।\n• उभयधर्मी ऑक्साइड: वे धात्विक ऑक्साइड जो अम्ल व क्षारक दोनों से क्रिया कर लवण व जल बनाते हैं (Al₂O₃, ZnO)।\n• अयस्क (Ore): वे खनिज जिनसे धातु का निष्कर्षण आर्थिक रूप से लाभदायक हो।\n• भर्जन (Roasting): सल्फाइड अयस्क को वायु की अधिकता में गर्म कर ऑक्साइड में बदलना।\n• निस्तापन (Calcination): कार्बोनेट अयस्क को सीमित वायु में गर्म कर ऑक्साइड में बदलना।\n• मिश्रधातु (Alloy): दो या अधिक धातुओं (या धातु व अधातु) का समांगी मिश्रण।',
    definitions_en:
      '• Malleability: Property of metals to be beaten into thin sheets.\n• Ductility: Property of metals to be drawn into thin wires (gold is most ductile).\n• Amphoteric Oxides: Oxides reacting with both acids and bases (Al₂O₃, ZnO).\n• Ore: Mineral from which a metal can be profitably extracted.\n• Roasting: Heating sulphide ores strongly in excess air.\n• Calcination: Heating carbonate ores strongly in limited air.\n• Alloy: Homogeneous mixture of two or more metals (or a metal and a non-metal).',
    short_2m: [
      {
        q_hi: 'सोडियम (Na) को केरोसिन तेल में डुबोकर क्यों रखा जाता है? (2 अंक)',
        q_en: 'Why is sodium kept immersed in kerosene oil? (2 Marks)',
        a_hi: 'सोडियम अत्यंत क्रियाशील धातु है जो खुली वायु में ऑक्सीजन व नमी से तुरंत अभिक्रिया कर आग पकड़ लेती है। वायु व नमी से संपर्क रोकने हेतु इसे केरोसिन में डुबोकर रखा जाता है।',
        a_en: 'Sodium is highly reactive and catches fire vigorously when exposed to air and moisture. Immersing it in kerosene prevents contact with air and water.',
      },
      {
        q_hi: 'उभयधर्मी ऑक्साइड किसे कहते हैं? दो उदाहरण दीजिए। (2 अंक)',
        q_en: 'What are amphoteric oxides? Give two examples. (2 Marks)',
        a_hi: 'वे धातु ऑक्साइड जो अम्ल एवं क्षारक दोनों के साथ अभिक्रिया करके लवण और जल बनाते हैं, उभयधर्मी ऑक्साइड कहलाते हैं। उदाहरण: एल्युमिनियम ऑक्साइड (Al₂O₃) तथा जिंक ऑक्साइड (ZnO)।',
        a_en: 'Metal oxides that react with both acids and bases to produce salt and water are amphoteric oxides, e.g. Al₂O₃ and ZnO.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'भर्जन (Roasting) तथा निस्तापन (Calcination) में अंतर समीकरण सहित लिखिए। (3 अंक)',
        q_en: 'Distinguish between Roasting and Calcination with chemical equations. (3 Marks)',
        a_hi: '1. भर्जन: सल्फाइड अयस्क को वायु की अधिकता में अधिक ताप पर गर्म किया जाता है और SO₂ गैस निकलती है। समीकरण: 2ZnS + 3O₂ → 2ZnO + 2SO₂।\n2. निस्तापन: कार्बोनेट अयस्क को सीमित वायु में गर्म किया जाता है और CO₂ गैस निकलती है। समीकरण: ZnCO₃ → ZnO + CO₂।',
        a_en: '1. Roasting: Sulphide ores are heated in excess air releasing SO₂: 2ZnS + 3O₂ → 2ZnO + 2SO₂.\n2. Calcination: Carbonate ores are heated in limited air releasing CO₂: ZnCO₃ → ZnO + CO₂.',
      },
    ],
    long_5m: [
      {
        q_hi: 'आयनिक यौगिक कैसे बनते हैं? NaCl का इलेक्ट्रॉन-बिंदु निर्माण दर्शाइए तथा आयनिक यौगिकों के चार प्रमुख गुणधर्म लिखिए। (5 अंक)',
        q_en: 'How are ionic compounds formed? Show the formation of NaCl and list four properties of ionic compounds. (5 Marks)',
        a_hi: 'निर्माण: सोडियम (Na: 2,8,1) एक इलेक्ट्रॉन त्यागकर धनायन (Na⁺) बनाता है और क्लोरीन (Cl: 2,8,7) वह इलेक्ट्रॉन ग्रहण कर ऋणायन (Cl⁻) बनता है। विपरीत आवेशों के प्रबल स्थिरवैद्युत आकर्षण से NaCl बनता है।\n\nआयनिक यौगिकों के चार गुणधर्म:\n1. भौतिक प्रकृति: प्रबल अंतर-आयनिक आकर्षण के कारण ठोस व कठोर (किंतु भंगुर) होते हैं।\n2. उच्च गलनांक एवं क्वथनांक: प्रबल आयनिक बंध तोड़ने हेतु अधिक ऊर्जा चाहिए।\n3. घुलनशीलता: जल में घुलनशील, परंतु केरोसिन/पेट्रोल जैसे कार्बनिक विलायकों में अघुलनशील।\n4. विद्युत चालकता: ठोस अवस्था में कुचालक, परंतु गलित या जलीय विलयन में मुक्त आयनों के कारण सुचालक।',
        a_en: 'Formation: Sodium (2,8,1) loses 1 electron to form Na⁺, while Chlorine (2,8,7) gains 1 electron to form Cl⁻. Electrostatic attraction holds them together as NaCl.\n\nProperties:\n1. Hard, brittle solids due to strong inter-ionic forces.\n2. High melting and boiling points.\n3. Soluble in water, insoluble in organic solvents like kerosene.\n4. Conduct electricity in molten or aqueous state (free ions), not in solid state.',
      },
    ],
    important_board: [
      {
        q_hi: 'मिश्रधातु किसे कहते हैं? पीतल, काँसा और सोल्डर के अवयव व उपयोग लिखिए।',
        q_en: 'What is an alloy? State the composition and uses of Brass, Bronze, and Solder.',
        a_hi: 'दो या अधिक धातुओं (या धातु व अधातु) के समांगी मिश्रण को मिश्रधातु कहते हैं।\n• पीतल (Brass): ताँबा + जिंक (Cu + Zn) — बर्तन व सजावटी वस्तुएँ।\n• काँसा (Bronze): ताँबा + टिन (Cu + Sn) — मूर्तियाँ व पदक।\n• सोल्डर (Solder): सीसा + टिन (Pb + Sn) — गलनांक कम होने से विद्युत तारों की वेल्डिंग में।',
        a_en: 'An alloy is a homogeneous mixture of two or more metals (or a metal and non-metal).\n• Brass (Cu + Zn): Utensils.\n• Bronze (Cu + Sn): Statues and medals.\n• Solder (Pb + Sn): Low melting point, used for welding electrical wires.',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से कौन-सी धातु कमरे के ताप पर द्रव अवस्था में पाई जाती है?',
        q_en: 'Which metal exists in liquid state at room temperature?',
        options_hi: ['लोहा', 'पारा (Mercury)', 'ताँबा', 'एल्युमिनियम'],
        options_en: ['Iron', 'Mercury', 'Copper', 'Aluminium'],
        correct: 'B',
        exp_hi: 'पारा (Hg) एकमात्र धातु है जो सामान्य ताप पर द्रव अवस्था में होती है।',
        exp_en: 'Mercury (Hg) is the only metal that is liquid at room temperature.',
      },
      {
        q_hi: 'विद्युत का सुचालक होने वाली अधातु कौन-सी है?',
        q_en: 'Which non-metal is a good conductor of electricity?',
        options_hi: ['सल्फर', 'ग्रेफाइट', 'फॉस्फोरस', 'क्लोरीन'],
        options_en: ['Sulphur', 'Graphite', 'Phosphorus', 'Chlorine'],
        correct: 'B',
        exp_hi: 'कार्बन का अपरूप ग्रेफाइट मुक्त इलेक्ट्रॉनों के कारण विद्युत का सुचालक है।',
        exp_en: 'Graphite, an allotrope of carbon, conducts electricity due to free electrons.',
      },
      {
        q_hi: 'लोहे को जंग से बचाने के लिए उस पर किस धातु की परत (यशदलेपन) चढ़ाई जाती है?',
        q_en: 'Which metal is coated on iron during galvanisation to prevent rusting?',
        options_hi: ['जिंक (Zn)', 'सीसा (Pb)', 'पारा (Hg)', 'सोना (Au)'],
        options_en: ['Zinc (Zn)', 'Lead (Pb)', 'Mercury (Hg)', 'Gold (Au)'],
        correct: 'A',
        exp_hi: 'लोहे व इस्पात पर जिंक की पतली परत चढ़ाना यशदलेपन (Galvanisation) कहलाता है।',
        exp_en: 'Galvanisation protects iron and steel by coating them with a thin layer of zinc.',
      },
      {
        q_hi: 'खाद्य पदार्थों के डिब्बों पर जिंक के बजाय टिन का लेप क्यों होता है?',
        q_en: 'Food cans are coated with tin and not with zinc because:',
        options_hi: ['टिन महँगा है', 'जिंक का गलनांक अधिक है', 'जिंक टिन की अपेक्षा अधिक अभिक्रियाशील है', 'जिंक टिन से कम अभिक्रियाशील है'],
        options_en: ['Tin is costlier', 'Zinc has higher melting point', 'Zinc is more reactive than tin', 'Zinc is less reactive than tin'],
        correct: 'C',
        exp_hi: 'जिंक अधिक क्रियाशील होने के कारण खाद्य पदार्थों के अम्लों से अभिक्रिया कर सकता है।',
        exp_en: 'Zinc is more reactive than tin and can react with acids present in food.',
      },
    ],
    summary_hi: 'धातु-अधातु के गुण व अपवाद, उभयधर्मी ऑक्साइड, सक्रियता श्रेणी, आयनिक बंध, भर्जन-निस्तापन, संक्षारण व मिश्रधातु।',
    summary_en: 'Properties & exceptions of metals/non-metals, amphoteric oxides, reactivity series, ionic bonding, roasting/calcination, corrosion & alloys.',
  },
  {
    subject_id: 'science',
    chapter_number: 4,
    notes_hi:
      '1. कार्बन की सर्वतोमुखी प्रकृति:\n• चतुःसंयोजकता (Tetravalency): परमाणु क्रमांक 6, संयोजकता 4, सहसंयोजी बंध बनाता है।\n• शृंखलन (Catenation): कार्बन परमाणुओं का आपस में जुड़कर लंबी शृंखला व वलय बनाने का गुण।\n\n2. हाइड्रोकार्बन व समजातीय श्रेणी:\n• एल्केन (एकल बंध): CₙH₂ₙ₊₂ (मेथेन CH₄, एथेन C₂H₆)\n• एल्कीन (द्विबंध): CₙH₂ₙ (एथीन C₂H₄)\n• एल्काइन (त्रिबंध): CₙH₂ₙ₋₂ (एथाइन C₂H₂)\n• समजातीय श्रेणी में दो क्रमागत सदस्यों के बीच -CH₂- (14 u) का अंतर होता है।\n\n3. प्रमुख प्रकार्यात्मक समूह (IUPAC):\n• -OH (अल्कोहॉल — -ol), -CHO (एल्डिहाइड — -al), >C=O (कीटोन — -one), -COOH (कार्बोक्सिलिक अम्ल — -oic acid)।\n\n4. महत्वपूर्ण यौगिक व अभिक्रियाएँ:\n• एथेनॉल (C₂H₅OH) व एथेनॉइक अम्ल (CH₃COOH) की अभिक्रिया से एस्टर (मीठी गंध) बनता है — एस्टरीकरण।\n• साबुन लंबी शृंखला वाले कार्बोक्सिलिक अम्लों के सोडियम/पोटैशियम लवण हैं जो मिसेल बनाकर मैल साफ करते हैं; कठोर जल में अपमार्जक (Detergents) अधिक प्रभावी हैं।',
    notes_en:
      '1. Versatile Nature of Carbon:\n• Tetravalency (4 valence electrons forming covalent bonds).\n• Catenation (self-linking ability forming chains, branches, and rings).\n\n2. Hydrocarbons & Homologous Series:\n• Alkanes (single bond): CₙH₂ₙ₊₂ | Alkenes (double): CₙH₂ₙ | Alkynes (triple): CₙH₂ₙ₋₂.\n• Consecutive members of a homologous series differ by -CH₂- (14 u).\n\n3. Functional Groups & IUPAC Naming:\n• -OH (-ol), -CHO (-al), >C=O (-one), -COOH (-oic acid), -Cl/-Br (halo-).\n\n4. Key Compounds & Reactions:\n• Esterification: CH₃COOH + C₂H₅OH —(Acid)→ CH₃COOC₂H₅ + H₂O.\n• Saponification, combustion, oxidation, addition (hydrogenation of oils), and substitution.\n• Cleansing action of soap via micelle formation; detergents work effectively even in hard water.',
    definitions_hi:
      '• सहसंयोजी बंध (Covalent Bond): दो परमाणुओं के बीच इलेक्ट्रॉनों की साझेदारी से बना बंध।\n• शृंखलन (Catenation): कार्बन परमाणुओं द्वारा आपस में जुड़कर लंबी शृंखला बनाने की प्रवृत्ति।\n• समजातीय श्रेणी (Homologous Series): समान प्रकार्यात्मक समूह वाले यौगिकों की श्रेणी जिनमें क्रमागत सदस्यों में -CH₂- का अंतर हो।\n• एस्टरीकरण (Esterification): अम्ल व अल्कोहॉल की क्रिया से सुगंधित एस्टर बनना।\n• साबुनीकरण (Saponification): एस्टर की NaOH से क्रिया द्वारा साबुन व अल्कोहॉल बनना।\n• मिसेल (Micelle): साबुन के अणुओं का गोलाकार गुच्छा जिसका जलरागी सिरा बाहर व जलविरागी सिरा मैल की ओर होता है।',
    definitions_en:
      '• Covalent Bond: Chemical bond formed by sharing of electron pairs between atoms.\n• Catenation: Unique property of carbon atoms to bond with each other forming long chains/rings.\n• Homologous Series: Series of organic compounds with same functional group differing by -CH₂-.\n• Esterification: Reaction between a carboxylic acid and an alcohol forming an ester.\n• Saponification: Alkaline hydrolysis of an ester to produce soap and alcohol.\n• Micelle: Spherical cluster of soap molecules trapping oily dirt in the hydrophobic centre.',
    short_2m: [
      {
        q_hi: 'समजातीय श्रेणी किसे कहते हैं? अल्कोहॉल श्रेणी के प्रथम दो सदस्य लिखिए। (2 अंक)',
        q_en: 'What is a homologous series? Write the first two members of the alcohol series. (2 Marks)',
        a_hi: 'समान प्रकार्यात्मक समूह व समान रासायनिक गुणों वाले कार्बनिक यौगिकों की श्रेणी, जिसके दो क्रमागत सदस्यों में -CH₂- (14 u) का अंतर होता है, समजातीय श्रेणी कहलाती है। प्रथम दो सदस्य: मेथेनॉल (CH₃OH) एवं एथेनॉल (C₂H₅OH)।',
        a_en: 'A series of organic compounds having the same functional group and chemical properties where successive members differ by a -CH₂- unit. First two alcohols: Methanol (CH₃OH) and Ethanol (C₂H₅OH).',
      },
      {
        q_hi: 'एस्टरीकरण अभिक्रिया का रासायनिक समीकरण लिखिए। (2 अंक)',
        q_en: 'Write the chemical equation for esterification reaction. (2 Marks)',
        a_hi: 'सांद्र H₂SO₄ की उपस्थिति में एथेनॉइक अम्ल और एथेनॉल की क्रिया से मीठी गंध वाला एथिल एथेनोएट (एस्टर) बनता है:\nCH₃COOH + C₂H₅OH —(सांद्र H₂SO₄)→ CH₃COOC₂H₅ + H₂O।',
        a_en: 'Ethanoic acid reacts with ethanol in presence of conc. H₂SO₄ to form sweet-smelling ethyl ethanoate:\nCH₃COOH + C₂H₅OH —(conc. H₂SO₄)→ CH₃COOC₂H₅ + H₂O.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'संतृप्त एवं असंतृप्त हाइड्रोकार्बन में अंतर उदाहरण सहित लिखिए। (3 अंक)',
        q_en: 'Differentiate between saturated and unsaturated hydrocarbons with examples. (3 Marks)',
        a_hi: '1. संतृप्त हाइड्रोकार्बन (एल्केन): कार्बन परमाणुओं के बीच केवल एकल सहसंयोजी बंध (C–C) होता है। सामान्य सूत्र: CₙH₂ₙ₊₂। उदाहरण: मेथेन (CH₄), एथेन (C₂H₆)। ये स्वच्छ नीली ज्वाला से जलते हैं।\n2. असंतृप्त हाइड्रोकार्बन (एल्कीन/एल्काइन): कार्बन परमाणुओं के बीच कम-से-कम एक द्विबंध (C=C) या त्रिबंध (C≡C) होता है। उदाहरण: एथीन (C₂H₄), एथाइन (C₂H₂)। ये संकलन अभिक्रिया देते हैं।',
        a_en: '1. Saturated Hydrocarbons (Alkanes): Contain only single C–C bonds (CₙH₂ₙ₊₂), e.g., Methane (CH₄), Ethane (C₂H₆); burn with clean blue flame.\n2. Unsaturated Hydrocarbons (Alkenes/Alkynes): Contain at least one C=C or C≡C bond, e.g., Ethene (C₂H₄), Ethyne (C₂H₂); undergo addition reactions.',
      },
    ],
    long_5m: [
      {
        q_hi: 'साबुन की सफाई प्रक्रिया (मिसेल निर्माण) को समझाइए तथा साबुन व अपमार्जक (Detergent) में तीन अंतर लिखिए। (5 अंक)',
        q_en: 'Explain the cleansing action of soap (micelle formation) and state three differences between soaps and detergents. (5 Marks)',
        a_hi: 'मिसेल निर्माण व सफाई प्रक्रिया:\nसाबुन के अणु के दो सिरे होते हैं — आयनिक जलरागी (hydrophilic) सिरा जो जल में घुलता है, तथा लंबी हाइड्रोकार्बन पूँछ वाला जलविरागी (hydrophobic) सिरा जो तेल/मैल में घुलता है। जल में डालने पर अणु गोलाकार मिसेल बनाते हैं जिसमें मैल केंद्र में फँस जाता है और पानी से धोने पर बाहर निकल जाता है।\n\nसाबुन व अपमार्जक में अंतर:\n1. साबुन कार्बोक्सिलिक अम्लों के Na/K लवण हैं, जबकि अपमार्जक सल्फोनिक अम्लों के सोडियम लवण होते हैं।\n2. साबुन कठोर जल में Ca²⁺/Mg²⁺ से अविलेय अवक्षेप (स्कम) बनाता है, जबकि अपमार्जक कठोर जल में भी झाग देता है।\n3. साबुन जैव-निम्नीकरणीय होते हैं, जबकि कुछ अपमार्जक कम जैव-निम्नीकरणीय हो सकते हैं।',
        a_en: 'Micelle Formation:\nA soap molecule has a hydrophilic ionic head (water-loving) and a hydrophobic hydrocarbon tail (oil-loving). In water, molecules cluster into micelles trapping oily dirt at the centre, which rinses away with water.\n\nDifferences:\n1. Soaps are Na/K salts of fatty acids; detergents are sodium salts of sulphonic acids.\n2. Soaps form insoluble scum with hard water (Ca²⁺/Mg²⁺); detergents work well in hard water.\n3. Soaps are biodegradable; synthetic detergents may cause water pollution.',
      },
    ],
    important_board: [
      {
        q_hi: 'हाइड्रोजनीकरण अभिक्रिया क्या है? इसका औद्योगिक उपयोग लिखिए।',
        q_en: 'What is hydrogenation reaction? State its industrial application.',
        a_hi: 'निकेल (Ni) या पैलेडियम (Pd) उत्प्रेरक की उपस्थिति में असंतृप्त हाइड्रोकार्बन में हाइड्रोजन का जुड़कर संतृप्त हाइड्रोकार्बन बनना हाइड्रोजनीकरण कहलाता है। औद्योगिक उपयोग: वनस्पति तेल (असंतृप्त) से वनस्पति घी (संतृप्त) बनाने में।',
        a_en: 'Addition of hydrogen to unsaturated hydrocarbons in presence of Ni/Pd catalyst to form saturated hydrocarbons. Industrial use: Converting vegetable oils into vanaspati ghee.',
      },
    ],
    mcqs: [
      {
        q_hi: 'एथेन (C₂H₆) के एक अणु में कुल कितने सहसंयोजी आबंध होते हैं?',
        q_en: 'How many covalent bonds are present in one molecule of Ethane (C₂H₆)?',
        options_hi: ['6 सहसंयोजी बंध', '7 सहसंयोजी बंध', '8 सहसंयोजी बंध', '9 सहसंयोजी बंध'],
        options_en: ['6 covalent bonds', '7 covalent bonds', '8 covalent bonds', '9 covalent bonds'],
        correct: 'B',
        exp_hi: 'एथेन में 1 C–C बंध तथा 6 C–H बंध मिलाकर कुल 7 सहसंयोजी बंध होते हैं।',
        exp_en: 'Ethane has 1 C–C bond and 6 C–H bonds, making 7 covalent bonds in total.',
      },
      {
        q_hi: 'ब्यूटेनॉन (Butanone) चार कार्बन वाला यौगिक है जिसका प्रकार्यात्मक समूह है:',
        q_en: 'Butanone is a four-carbon compound with the functional group:',
        options_hi: ['कार्बोक्सिलिक अम्ल', 'एल्डिहाइड', 'कीटोन', 'अल्कोहॉल'],
        options_en: ['Carboxylic acid', 'Aldehyde', 'Ketone', 'Alcohol'],
        correct: 'C',
        exp_hi: '“-one” प्रत्यय कीटोन (>C=O) प्रकार्यात्मक समूह को दर्शाता है।',
        exp_en: 'The suffix "-one" represents the ketone (>C=O) functional group.',
      },
      {
        q_hi: 'एल्काइन (Alkyne) श्रेणी का सामान्य सूत्र क्या है?',
        q_en: 'What is the general formula of the Alkyne homologous series?',
        options_hi: ['CₙH₂ₙ₊₂', 'CₙH₂ₙ', 'CₙH₂ₙ₋₂', 'CₙH₂ₙ₊₁OH'],
        options_en: ['CₙH₂ₙ₊₂', 'CₙH₂ₙ', 'CₙH₂ₙ₋₂', 'CₙH₂ₙ₊₁OH'],
        correct: 'C',
        exp_hi: 'त्रिबंध वाले एल्काइन का सामान्य सूत्र CₙH₂ₙ₋₂ होता है (जैसे एथाइन C₂H₂)।',
        exp_en: 'Alkynes contain a triple bond and follow the formula CₙH₂ₙ₋₂.',
      },
      {
        q_hi: 'निम्नलिखित में से किस यौगिक का उपयोग सिरका (Vinegar) बनाने में होता है?',
        q_en: 'Which compound is used in making Vinegar (5–8% aqueous solution)?',
        options_hi: ['एथेनॉइक अम्ल (CH₃COOH)', 'मेथेनॉल', 'एथीन', 'बेंजीन'],
        options_en: ['Ethanoic acid (CH₃COOH)', 'Methanol', 'Ethene', 'Benzene'],
        correct: 'A',
        exp_hi: 'एथेनॉइक अम्ल (एसिटिक अम्ल) के 5–8% जलीय विलयन को सिरका कहते हैं।',
        exp_en: 'A 5–8% solution of ethanoic (acetic) acid in water is called vinegar.',
      },
    ],
    summary_hi: 'कार्बन के सहसंयोजी बंध, शृंखलन, एल्केन-एल्कीन-एल्काइन, IUPAC नामकरण, एस्टरीकरण, हाइड्रोजनीकरण व साबुन की मिसेल क्रिया।',
    summary_en: 'Covalent bonding, catenation, homologous series, IUPAC naming, ethanol & ethanoic acid reactions, and soap micelles.',
  },
  {
    subject_id: 'science',
    chapter_number: 5,
    notes_hi:
      '1. पोषण (Nutrition):\n• स्वपोषी पोषण (प्रकाश संश्लेषण): 6CO₂ + 12H₂O —(क्लोरोफिल/सूर्य प्रकाश)→ C₆H₁₂O₆ + 6O₂ + 6H₂O।\n• मानव पाचन तंत्र: मुख (लार एमाइलेज) → आमाशय (HCl, पेप्सिन, श्लेष्मा) → क्षुद्रांत्र (पित्त रस वसा का इमल्सीकरण, अग्न्याशय रस, दीर्घरोम द्वारा अवशोषण) → बृहदांत्र।\n\n2. श्वसन (Respiration):\n• वायवीय श्वसन (ऑक्सीजन की उपस्थिति में माइटोकॉन्ड्रिया में): ग्लूकोज → CO₂ + H₂O + अधिक ऊर्जा (ATP)।\n• अवायवीय श्वसन (ऑक्सीजन की अनुपस्थिति में): यीस्ट में एथेनॉल + CO₂; पेशियों में लैक्टिक अम्ल (ऐंठन का कारण)।\n\n3. वहन (Transportation):\n• मानव हृदय में 4 कोष्ठ (दो अलिंद, दो निलय) तथा दोहरा परिसंचरण होता है। धमनी ऑक्सीजनित रक्त हृदय से शरीर तक व शिरा वापस हृदय तक ले जाती है।\n• पौधों में जाइलम (जल व खनिज का ऊर्ध्व वहन) तथा फ्लोएम (भोजन का स्थानांतरण)।\n\n4. उत्सर्जन (Excretion):\nमानव वृक्क की संरचनात्मक व क्रियात्मक इकाई नेफ्रॉन (वृक्काणु) है जो रक्त को छानकर मूत्र निर्माण करता है।',
    notes_en:
      '1. Nutrition:\n• Photosynthesis: 6CO₂ + 12H₂O —(Chlorophyll/Sunlight)→ C₆H₁₂O₆ + 6O₂ + 6H₂O.\n• Human Digestion: Mouth (salivary amylase), Stomach (HCl, pepsin, mucus), Small intestine (bile emulsifies fats, pancreatic enzymes, villi absorb nutrients).\n\n2. Respiration:\n• Aerobic (mitochondria, with O₂): Complete breakdown yielding CO₂, H₂O, and high ATP.\n• Anaerobic (without O₂): Yeast forms ethanol + CO₂; human muscles form lactic acid during lack of O₂.\n\n3. Transportation:\n• 4-chambered human heart with double circulation separating oxygenated and deoxygenated blood.\n• Plants: Xylem transports water/minerals upward; Phloem translocates food.\n\n4. Excretion:\n• Nephrons are the structural and functional filtration units of human kidneys.',
    definitions_hi:
      '• जैव प्रक्रम: वे सभी प्रक्रम जो सम्मिलित रूप से जीवों के अनुरक्षण का कार्य करते हैं (पोषण, श्वसन, वहन, उत्सर्जन)।\n• प्रकाश संश्लेषण: हरे पौधों द्वारा सूर्य के प्रकाश व क्लोरोफिल की उपस्थिति में CO₂ व जल से भोजन निर्माण।\n• दोहरा परिसंचरण: प्रत्येक चक्र में रक्त का हृदय से दो बार गुजरना (फुफ्फुसीय एवं दैहिक परिसंचरण)।\n• वाष्पोत्सर्जन: पौधों के वायवीय भागों से रंध्रों द्वारा जल का वाष्प के रूप में निकलना।\n• नेफ्रॉन (वृक्काणु): वृक्क की संरचनात्मक एवं क्रियात्मक इकाई जो रक्त का निस्यंदन करती है।',
    definitions_en:
      '• Life Processes: Essential maintenance processes (nutrition, respiration, transport, excretion).\n• Photosynthesis: Process by which green plants synthesise glucose from CO₂ and water using sunlight.\n• Double Circulation: Blood passes through the heart twice during one complete cycle.\n• Transpiration: Loss of water vapour from aerial parts of plants through stomata.\n• Nephron: Structural and functional filtration unit of the kidney.',
    short_2m: [
      {
        q_hi: 'आमाशय में हाइड्रोक्लोरिक अम्ल (HCl) की क्या भूमिका है? (2 अंक)',
        q_en: 'What is the role of hydrochloric acid (HCl) in our stomach? (2 Marks)',
        a_hi: '1. यह अम्लीय माध्यम तैयार करता है जो पेप्सिन एंजाइम की क्रिया (प्रोटीन पाचन) में सहायक है।\n2. यह भोजन के साथ आए हानिकारक जीवाणुओं को नष्ट करता है।',
        a_en: '1. Creates an acidic medium required for pepsin enzyme to digest proteins.\n2. Kills harmful bacteria entering with food.',
      },
      {
        q_hi: 'जाइलम तथा फ्लोएम में पदार्थों के वहन में क्या अंतर है? (2 अंक)',
        q_en: 'State two differences between transport in Xylem and Phloem. (2 Marks)',
        a_hi: '• जाइलम जड़ों से पत्तियों तक जल व खनिज लवणों का केवल ऊपर की ओर (एकदिशीय) वहन करता है।\n• फ्लोएम पत्तियों में बने भोजन का पौधे के सभी भागों में ऊपर व नीचे दोनों दिशाओं (द्विदिशीय) में स्थानांतरण करता है।',
        a_en: '• Xylem transports water and minerals unidirectionally upward from roots to leaves.\n• Phloem translocates prepared food bidirectionally (up and down) using ATP energy.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'वायवीय एवं अवायवीय श्वसन में तीन प्रमुख अंतर लिखिए। (3 अंक)',
        q_en: 'Write three key differences between Aerobic and Anaerobic respiration. (3 Marks)',
        a_hi: '1. ऑक्सीजन: वायवीय श्वसन ऑक्सीजन की उपस्थिति में होता है; अवायवीय ऑक्सीजन की अनुपस्थिति में।\n2. अंतिम उत्पाद: वायवीय में CO₂ और जल बनते हैं; अवायवीय में एथेनॉल + CO₂ (यीस्ट) या लैक्टिक अम्ल (पेशियाँ) बनते हैं।\n3. ऊर्जा: वायवीय श्वसन में अधिक ऊर्जा (लगभग 38 ATP) मुक्त होती है; अवायवीय में बहुत कम (2 ATP)।',
        a_en: '1. Oxygen: Aerobic requires O₂; anaerobic occurs without O₂.\n2. End products: Aerobic yields CO₂ + H₂O; anaerobic yields ethanol + CO₂ or lactic acid.\n3. Energy: Aerobic releases large energy (~38 ATP); anaerobic releases very little (2 ATP).',
      },
    ],
    long_5m: [
      {
        q_hi: 'मानव में दोहरे परिसंचरण की प्रक्रिया समझाइए। यह स्तनधारियों व पक्षियों के लिए क्यों आवश्यक है? (5 अंक)',
        q_en: 'Explain double circulation in human beings. Why is it necessary in mammals and birds? (5 Marks)',
        a_hi: 'दोहरा परिसंचरण:\nमानव हृदय चार कोष्ठों (दायाँ अलिंद, दायाँ निलय, बायाँ अलिंद, बायाँ निलय) में बँटा है। एक पूर्ण चक्र में रक्त हृदय से दो बार गुजरता है:\n1. फुफ्फुसीय परिसंचरण: शरीर से आया विऑक्सीजनित रक्त दाएँ अलिंद → दाएँ निलय से फुफ्फुस धमनी द्वारा फेफड़ों में जाता है और ऑक्सीजनित होकर फुफ्फुस शिरा द्वारा बाएँ अलिंद में लौटता है।\n2. दैहिक परिसंचरण: बाएँ अलिंद से बाएँ निलय में आया ऑक्सीजनित रक्त महाधमनी द्वारा पूरे शरीर में पंप किया जाता है।\n\nआवश्यकता:\nस्तनधारियों व पक्षियों को शरीर का तापमान स्थिर रखने हेतु उच्च ऊर्जा की आवश्यकता होती है। दोहरा परिसंचरण शुद्ध व अशुद्ध रक्त को मिलने से रोकता है, जिससे कोशिकाओं को अधिक ऑक्सीजन मिलती है।',
        a_en: 'Double Circulation:\nThe 4-chambered human heart pumps blood twice per complete cycle:\n1. Pulmonary Circulation: Deoxygenated blood moves from right atrium → right ventricle → lungs via pulmonary artery, returning oxygenated via pulmonary vein to left atrium.\n2. Systemic Circulation: Oxygenated blood moves from left atrium → left ventricle → entire body via aorta.\n\nNecessity:\nMammals and birds are warm-blooded with high energy demands; separating oxygenated and deoxygenated blood ensures highly efficient oxygen supply.',
      },
    ],
    important_board: [
      {
        q_hi: 'वृक्काणु (नेफ्रॉन) की रचना तथा मूत्र निर्माण की क्रियाविधि का संक्षिप्त वर्णन कीजिए।',
        q_en: 'Describe the structure and functioning of a nephron in urine formation.',
        a_hi: 'प्रत्येक नेफ्रॉन में बोमन संपुट (जिसमें केशिकागुच्छ/ग्लोमेरुलस होता है), नलिकाकार भाग व संग्राहक वाहिनी होती है।\n1. अतिसूक्ष्म निस्यंदन: ग्लोमेरुलस रक्त से जल, ग्लूकोज, अमीनो अम्ल व यूरिया को छानता है।\n2. चयनात्मक पुनरावशोषण: नलिका ग्लूकोज, अमीनो अम्ल व आवश्यक जल को वापस रक्त में अवशोषित करती है।\n3. स्रावण व उत्सर्जन: शेष यूरियायुक्त द्रव (मूत्र) संग्राहक वाहिनी से मूत्राशय में जाता है।',
        a_en: 'Each nephron has a Bowman’s capsule with glomerulus, coiled tubule, and collecting duct.\n1. Ultrafiltration filters water, glucose, salts, and urea.\n2. Selective reabsorption reclaims useful glucose, amino acids, and water.\n3. Remaining urea-rich fluid passes as urine to the urinary bladder.',
      },
    ],
    mcqs: [
      {
        q_hi: 'पादपों में जाइलम (Xylem) मुख्य रूप से किसके वहन के लिए उत्तरदायी है?',
        q_en: 'Xylem in plants is primarily responsible for transport of:',
        options_hi: ['जल एवं खनिज का वहन', 'भोजन का वहन', 'अमीनो अम्ल का वहन', 'ऑक्सीजन का वहन'],
        options_en: ['Water and minerals', 'Food', 'Amino acids', 'Oxygen'],
        correct: 'A',
        exp_hi: 'जाइलम जड़ों से पत्तियों तक जल व खनिज लवणों का वहन करता है, जबकि फ्लोएम भोजन का।',
        exp_en: 'Xylem conducts water and minerals from roots to leaves; phloem transports food.',
      },
      {
        q_hi: 'स्वपोषी पोषण (प्रकाश संश्लेषण) के लिए क्या आवश्यक है?',
        q_en: 'Autotrophic nutrition (photosynthesis) requires:',
        options_hi: ['कार्बन डाइऑक्साइड और जल', 'क्लोरोफिल', 'सूर्य का प्रकाश', 'उपरोक्त सभी'],
        options_en: ['Carbon dioxide and water', 'Chlorophyll', 'Sunlight', 'All of the above'],
        correct: 'D',
        exp_hi: 'प्रकाश संश्लेषण हेतु CO₂, जल, क्लोरोफिल और सूर्य का प्रकाश चारों अनिवार्य हैं।',
        exp_en: 'CO₂, water, chlorophyll, and sunlight are all essential for photosynthesis.',
      },
      {
        q_hi: 'पायरुवेट के विखंडन से CO₂, जल तथा ऊर्जा किस कोशिकांग में बनती है?',
        q_en: 'Breakdown of pyruvate to give CO₂, water, and energy takes place in:',
        options_hi: ['कोशिकाद्रव्य', 'माइटोकॉन्ड्रिया', 'हरितलवक', 'केंद्रक'],
        options_en: ['Cytoplasm', 'Mitochondria', 'Chloroplast', 'Nucleus'],
        correct: 'B',
        exp_hi: 'ऑक्सीजन की उपस्थिति में पायरुवेट का पूर्ण विखंडन माइटोकॉन्ड्रिया में होता है।',
        exp_en: 'Aerobic breakdown of pyruvate occurs inside mitochondria.',
      },
      {
        q_hi: 'मनुष्य में वृक्क (Kidney) किस तंत्र का एक मुख्य भाग है?',
        q_en: 'Kidneys in human beings are a part of the system for:',
        options_hi: ['पोषण', 'श्वसन', 'उत्सर्जन', 'परिवहन'],
        options_en: ['Nutrition', 'Respiration', 'Excretion', 'Transportation'],
        correct: 'C',
        exp_hi: 'वृक्क रक्त से नाइट्रोजनी अपशिष्ट (यूरिया) को छानकर उत्सर्जन का कार्य करते हैं।',
        exp_en: 'Kidneys filter nitrogenous wastes like urea as part of the excretory system.',
      },
    ],
    summary_hi: 'प्रकाश संश्लेषण, मानव पाचन तंत्र, वायवीय-अवायवीय श्वसन, दोहरा परिसंचरण (हृदय), जाइलम-फ्लोएम तथा नेफ्रॉन द्वारा उत्सर्जन।',
    summary_en: 'Photosynthesis, human digestion, aerobic/anaerobic respiration, double circulation, xylem/phloem transport, and nephron excretion.',
  },
  {
    subject_id: 'science',
    chapter_number: 6,
    notes_hi:
      '1. तंत्रिका तंत्र व न्यूरॉन:\nतंत्रिका कोशिका (न्यूरॉन) तंत्रिका तंत्र की संरचनात्मक इकाई है (द्रुमिका → कोशिकाकाय → तंत्रिकाक्ष → सिनेप्स)।\n\n2. प्रतिवर्ती क्रिया व प्रतिवर्ती चाप:\nकिसी उद्दीपन के प्रति अचानक व अनैच्छिक अनुक्रिया (जैसे गर्म वस्तु से हाथ हटाना) मेरुरज्जु द्वारा नियंत्रित होती है।\n\n3. मानव मस्तिष्क के तीन मुख्य भाग:\n• अग्रमस्तिष्क (प्रमस्तिष्क/Cerebrum): सोचने, स्मृति, सुनने-देखने का प्रमुख केंद्र।\n• मध्यमस्तिष्क: अनैच्छिक दृष्टि व श्रवण प्रतिवर्त।\n• पश्चमस्तिष्क: अनुमस्तिष्क (शरीर का संतुलन व मुद्रा), पॉन्स, मेडुला (रक्तदाब, लार, वमन जैसी अनैच्छिक क्रियाएँ)।\n\n4. पादप हार्मोन:\nऑक्सिन (कोशिका वृद्धि), जिबरेलिन (तने की वृद्धि), साइटोकाइनिन (कोशिका विभाजन), एब्सिसिक अम्ल (वृद्धि संदमन/पत्तियों का मुरझाना)।\n\n5. जंतु हार्मोन (अंतःस्रावी ग्रंथियाँ):\n• थायरॉइड (थायरॉक्सिन — आयोडीन आवश्यक, कमी से घेंघा रोग)\n• अग्न्याशय (इंसुलिन — रक्त शर्करा नियंत्रण, कमी से मधुमेह)\n• एड्रीनल (एड्रीनेलिन — आपातकालीन हार्मोन)\n• पीयूष ग्रंथि (वृद्धि हार्मोन)।',
    notes_en:
      '1. Nervous System & Neuron:\nNeurons transmit electrical impulses (Dendrite → Cell body → Axon → Synapse).\n\n2. Reflex Action & Reflex Arc:\nRapid, automatic response to a stimulus controlled by the spinal cord (Receptor → Sensory neuron → Spinal cord → Motor neuron → Effector).\n\n3. Human Brain:\n• Forebrain (Cerebrum): Thinking, memory, voluntary actions.\n• Midbrain: Visual/auditory reflexes.\n• Hindbrain: Cerebellum (posture & balance), Pons, Medulla (blood pressure, salivation, vomiting).\n\n4. Plant Hormones:\nAuxin (cell elongation), Gibberellin (stem growth), Cytokinin (cell division), Abscisic acid (growth inhibitor).\n\n5. Animal Hormones:\nThyroxine (metabolism; iodine prevents goitre), Insulin (regulates blood sugar; deficiency causes diabetes), Adrenaline (fight-or-flight), Growth hormone (pituitary).',
    definitions_hi:
      '• सिनेप्स (Synapse): दो तंत्रिका कोशिकाओं के बीच का सूक्ष्म रिक्त स्थान जहाँ विद्युत आवेग रासायनिक संकेत में बदलता है।\n• प्रतिवर्ती क्रिया: उद्दीपन के प्रति मेरुरज्जु द्वारा नियंत्रित तीव्र अनैच्छिक अनुक्रिया।\n• अनुवर्तन (Tropism): उद्दीपन (प्रकाश, गुरुत्व, जल, रसायन) की दिशा में पौधे की गति।\n• हार्मोन: अंतःस्रावी ग्रंथियों द्वारा सीधे रक्त में स्रावित रासायनिक संदेशवाहक।',
    definitions_en:
      '• Synapse: Microscopic gap between two neurons where impulse transfers chemically via neurotransmitters.\n• Reflex Action: Sudden, involuntary response mediated by the spinal cord.\n• Tropism: Directional growth movement of plants in response to external stimuli.\n• Hormone: Chemical messenger secreted by endocrine glands directly into the bloodstream.',
    short_2m: [
      {
        q_hi: 'आयोडीन युक्त नमक के उपयोग की सलाह क्यों दी जाती है? (2 अंक)',
        q_en: 'Why is the use of iodised salt advisable? (2 Marks)',
        a_hi: 'थायरॉइड ग्रंथि को थायरॉक्सिन हार्मोन बनाने के लिए आयोडीन आवश्यक है। आयोडीन की कमी से घेंघा (Goitre) रोग हो जाता है, इसलिए आयोडीन युक्त नमक खाने की सलाह दी जाती है।',
        a_en: 'Iodine is essential for the thyroid gland to synthesise thyroxine hormone. Deficiency of iodine causes goitre (swollen neck).',
      },
      {
        q_hi: 'मधुमेह (Diabetes) के कुछ रोगियों की चिकित्सा इंसुलिन का इंजेक्शन देकर क्यों की जाती है? (2 अंक)',
        q_en: 'Why are some diabetes patients treated with insulin injections? (2 Marks)',
        a_hi: 'अग्न्याशय द्वारा पर्याप्त इंसुलिन न बनने पर रक्त में शर्करा (ग्लूकोज) का स्तर बढ़ जाता है। इंसुलिन का इंजेक्शन रक्त शर्करा को सामान्य स्तर पर बनाए रखता है।',
        a_en: 'Insufficient insulin secretion by the pancreas raises blood sugar levels; insulin injections regulate and lower blood glucose safely.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'पादप हार्मोन ऑक्सिन, जिबरेलिन, साइटोकाइनिन तथा एब्सिसिक अम्ल के एक-एक कार्य लिखिए। (3 अंक)',
        q_en: 'State one function each of Auxin, Gibberellin, Cytokinin, and Abscisic acid. (3 Marks)',
        a_hi: '1. ऑक्सिन: प्ररोह के अग्रभाग में कोशिका की लंबाई बढ़ाने व प्रकाशानुवर्तन में सहायक।\n2. जिबरेलिन: तने की वृद्धि में सहायक।\n3. साइटोकाइनिन: कोशिका विभाजन को तीव्र करता है (फल व बीज में अधिक)।\n4. एब्सिसिक अम्ल: वृद्धि का संदमन करता है तथा पत्तियों के मुरझाने का कारण बनता है।',
        a_en: '1. Auxin: Promotes cell elongation and phototropism.\n2. Gibberellin: Helps in growth of the stem.\n3. Cytokinin: Promotes cell division in fruits and seeds.\n4. Abscisic acid: Inhibits growth and causes wilting of leaves.',
      },
    ],
    long_5m: [
      {
        q_hi: 'मानव मस्तिष्क के तीन मुख्य भागों (अग्र, मध्य एवं पश्च मस्तिष्क) की संरचना और कार्यों का वर्णन कीजिए। (5 अंक)',
        q_en: 'Describe the three main parts of the human brain and their functions. (5 Marks)',
        a_hi: 'मानव मस्तिष्क कपाल (खोपड़ी) के भीतर सुरक्षित रहता है और इसके तीन प्रमुख भाग हैं:\n1. अग्रमस्तिष्क (Forebrain): प्रमस्तिष्क (Cerebrum) इसका मुख्य सोचने वाला भाग है। यह दृष्टि, श्रवण, गंध, स्मृति, बुद्धि तथा सभी ऐच्छिक क्रियाओं (चलना, लिखना) का नियंत्रण करता है। भूख का केंद्र भी यहीं होता है।\n2. मध्यमस्तिष्क (Midbrain): यह अग्र व पश्च मस्तिष्क को जोड़ता है तथा सिर, गर्दन व आँखों की पुतली की अनैच्छिक प्रतिवर्ती क्रियाओं को नियंत्रित करता है।\n3. पश्चमस्तिष्क (Hindbrain): इसके तीन भाग हैं —\n• अनुमस्तिष्क (Cerebellum): शरीर की मुद्रा, संतुलन तथा सीधी रेखा में चलने जैसी ऐच्छिक क्रियाओं की परिशुद्धता बनाए रखता है।\n• पॉन्स (Pons): श्वसन के नियमन में सहायक।\n• मेडुला (Medulla): रक्तदाब, लार आना, हृदय गति व वमन जैसी अनैच्छिक क्रियाओं का नियंत्रण करता है।',
        a_en: 'The human brain is protected inside the cranium and has three parts:\n1. Forebrain (Cerebrum): Main thinking part; controls intelligence, memory, sensory reception (sight, hearing, smell), hunger, and voluntary actions.\n2. Midbrain: Controls involuntary reflex movements of head, neck, and eye pupils.\n3. Hindbrain: Comprises Cerebellum (maintains posture, balance, precision of voluntary actions), Pons (regulates breathing), and Medulla (controls involuntary actions like blood pressure, salivation, and vomiting).',
      },
    ],
    important_board: [
      {
        q_hi: 'प्रतिवर्ती क्रिया और टहलने में क्या अंतर है? प्रतिवर्ती चाप का मार्ग लिखिए।',
        q_en: 'How does a reflex action differ from walking? Trace the reflex arc.',
        a_hi: 'प्रतिवर्ती क्रिया अचानक होने वाली अनैच्छिक क्रिया है जिसे मेरुरज्जु नियंत्रित करता है, जबकि टहलना एक ऐच्छिक क्रिया है जिसे मस्तिष्क सोच-समझकर नियंत्रित करता है।\nप्रतिवर्ती चाप: ग्राही अंग → संवेदी न्यूरॉन → मेरुरज्जु → प्रेरक न्यूरॉन → कार्यकर (पेशी)।',
        a_en: 'Reflex action is an automatic involuntary response controlled by the spinal cord, whereas walking is a voluntary action controlled by the brain.\nReflex Arc: Receptor → Sensory neuron → Spinal cord → Motor neuron → Effector.',
      },
    ],
    mcqs: [
      {
        q_hi: 'दो तंत्रिका कोशिकाओं (न्यूरॉन) के मध्य के खाली स्थान को क्या कहते हैं?',
        q_en: 'The gap between two neurons is called a:',
        options_hi: ['द्रुमिका (Dendrite)', 'सिनेप्स (Synapse)', 'एक्सॉन (Axon)', 'आवेग (Impulse)'],
        options_en: ['Dendrite', 'Synapse', 'Axon', 'Impulse'],
        correct: 'B',
        exp_hi: 'दो न्यूरॉन के बीच के सूक्ष्म स्थान को सिनेप्स कहते हैं।',
        exp_en: 'The functional junction/gap between two neurons is called a synapse.',
      },
      {
        q_hi: 'निम्नलिखित में से कौन-सा पादप हार्मोन है?',
        q_en: 'Which of the following is a plant hormone?',
        options_hi: ['इंसुलिन', 'थायरॉक्सिन', 'एस्ट्रोजन', 'साइटोकाइनिन'],
        options_en: ['Insulin', 'Thyroxine', 'Oestrogen', 'Cytokinin'],
        correct: 'D',
        exp_hi: 'साइटोकाइनिन पादप हार्मोन है जो कोशिका विभाजन को प्रेरित करता है।',
        exp_en: 'Cytokinin is a plant hormone promoting cell division.',
      },
      {
        q_hi: 'शरीर की मुद्रा एवं संतुलन बनाए रखने के लिए मस्तिष्क का कौन-सा भाग उत्तरदायी है?',
        q_en: 'Which part of the brain maintains posture and balance of the body?',
        options_hi: ['अनुमस्तिष्क (Cerebellum)', 'मेडुला', 'पॉन्स', 'हाइपोथैलेमस'],
        options_en: ['Cerebellum', 'Medulla', 'Pons', 'Hypothalamus'],
        correct: 'A',
        exp_hi: 'पश्चमस्तिष्क का अनुमस्तिष्क (Cerebellum) शरीर के संतुलन व मुद्रा का नियंत्रण करता है।',
        exp_en: 'The cerebellum in the hindbrain maintains posture and equilibrium.',
      },
      {
        q_hi: 'रक्त में शर्करा (ग्लूकोज) का स्तर नियंत्रित करने वाला हार्मोन कौन-सा है?',
        q_en: 'Which hormone regulates blood sugar level in the human body?',
        options_hi: ['एड्रीनेलिन', 'इंसुलिन', 'थायरॉक्सिन', 'टेस्टोस्टेरोन'],
        options_en: ['Adrenaline', 'Insulin', 'Thyroxine', 'Testosterone'],
        correct: 'B',
        exp_hi: 'अग्न्याशय से स्रावित इंसुलिन रक्त शर्करा का नियमन करता है।',
        exp_en: 'Insulin secreted by the pancreas regulates blood glucose levels.',
      },
    ],
    summary_hi: 'न्यूरॉन व सिनेप्स, प्रतिवर्ती चाप, मानव मस्तिष्क के भाग, पादप अनुवर्तन व हार्मोन, तथा अंतःस्रावी ग्रंथियाँ।',
    summary_en: 'Neuron & synapse, reflex arc, human brain regions, plant tropisms & phytohormones, and endocrine glands.',
  },
  {
    subject_id: 'science',
    chapter_number: 7,
    notes_hi:
      '1. अलैंगिक जनन की विधियाँ:\n• विखंडन: अमीबा (द्विखंडन), प्लाज्मोडियम (बहुखंडन)\n• खंडन: स्पाइरोगाइरा | पुनरुद्भवन: प्लेनेरिया, हाइड्रा\n• मुकुलन (Budding): हाइड्रा एवं यीस्ट\n• कायिक प्रवर्धन: गुलाब, गन्ना, ब्रायोफिलम की पत्ती\n• बीजाणु समासंघ: राइजोपस (ब्रेड मोल्ड)।\n\n2. पुष्पी पौधों में लैंगिक जनन:\n• पुंकेसर (नर जननांग — परागकोष व तंतु) एवं स्त्रीकेसर (मादा जननांग — वर्तिकाग्र, वर्तिका, अंडाशय)।\n• परागण (स्वपरागण व परपरागण) के बाद निषेचन होकर बीजांड से बीज तथा अंडाशय से फल बनता है।\n\n3. मानव जनन तंत्र व जनन स्वास्थ्य:\n• नर: वृषण (शुक्राणु व टेस्टोस्टेरोन निर्माण), शुक्रवाहिका।\n• मादा: अंडाशय (अंडाणु व एस्ट्रोजन), अंडवाहिका (निषेचन स्थल), गर्भाशय (भ्रूण को प्लेसेंटा/अपरा द्वारा पोषण)।\n• गर्भनिरोधन की विधियाँ: यांत्रिक अवरोध (कंडोम), रासायनिक (मौखिक गोलियाँ), IUCD (कॉपर-T), शल्यक्रिया (नसबंदी)।',
    notes_en:
      '1. Modes of Asexual Reproduction:\n• Fission: Binary (Amoeba), Multiple (Plasmodium).\n• Fragmentation (Spirogyra), Regeneration (Planaria), Budding (Hydra, Yeast), Vegetative propagation (Bryophyllum), Spore formation (Rhizopus).\n\n2. Sexual Reproduction in Flowering Plants:\n• Stamen (male) and Pistil/Carpel (female).\n• Pollination (self & cross) followed by fertilisation: ovule becomes seed and ovary develops into fruit.\n\n3. Human Reproduction & Reproductive Health:\n• Male: Testes (sperm & testosterone), vas deferens.\n• Female: Ovaries (ova & oestrogen), fallopian tube (site of fertilisation), uterus (placenta nourishes embryo).\n• Contraception: Barrier, hormonal pills, Copper-T (IUCD), and surgical methods (vasectomy/tubectomy).',
    definitions_hi:
      '• डीएनए (DNA) प्रतिकृति: जनन के दौरान कोशिका द्वारा अपने आनुवंशिक पदार्थ की प्रतिलिपि बनाना।\n• परागण (Pollination): परागकोष से परागकणों का वर्तिकाग्र तक स्थानांतरण।\n• निषेचन (Fertilisation): नर और मादा युग्मकों का संलयन होकर युग्मनज (Zygote) बनना।\n• अपरा (Placenta): गर्भाशय की भित्ति में तश्तरीनुमा ऊतक जो माँ के रक्त से भ्रूण को पोषण व ऑक्सीजन देता है।\n• कायिक प्रवर्धन: पौधे की जड़, तना या पत्ती से नया पौधा उगाना।',
    definitions_en:
      '• DNA Copying: Replication of genetic blueprint before cell division.\n• Pollination: Transfer of pollen grains from anther to stigma.\n• Fertilisation: Fusion of male and female gametes to form a zygote.\n• Placenta: Disc-like special tissue in uterine wall transferring nutrients and oxygen from mother to embryo.\n• Vegetative Propagation: Growing new plants from vegetative parts like root, stem, or leaf.',
    short_2m: [
      {
        q_hi: 'परागण एवं निषेचन में दो अंतर लिखिए। (2 अंक)',
        q_en: 'State two differences between pollination and fertilisation. (2 Marks)',
        a_hi: '1. परागण में परागकण परागकोष से वर्तिकाग्र तक पहुँचते हैं (बाह्य भौतिक प्रक्रिया), जबकि निषेचन में नर व मादा युग्मक संलयित होकर युग्मनज बनाते हैं।\n2. परागण के लिए वायु, जल या कीट की आवश्यकता हो सकती है; निषेचन अंडाशय के बीजांड के भीतर होता है।',
        a_en: '1. Pollination is transfer of pollen to stigma, while fertilisation is fusion of male and female gametes.\n2. Pollination precedes fertilisation and may need wind/insects; fertilisation forms the zygote inside the ovule.',
      },
      {
        q_hi: 'गर्भाशय में भ्रूण को पोषण कैसे मिलता है? (2 अंक)',
        q_en: 'How does the embryo get nourishment inside the mother’s body? (2 Marks)',
        a_hi: 'भ्रूण को माँ के रुधिर से पोषण "प्लेसेंटा (अपरा)" नामक विशेष तश्तरीनुमा ऊतक द्वारा मिलता है। इसी के माध्यम से ग्लूकोज व ऑक्सीजन भ्रूण तक पहुँचते हैं और अपशिष्ट बाहर निकलते हैं।',
        a_en: 'The embryo receives glucose and oxygen from the mother’s blood via a specialised disc-shaped tissue called the placenta, which also removes foetal wastes.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'अलैंगिक जनन की तीन विधियों (द्विखंडन, मुकुलन तथा बीजाणु समासंघ) को उदाहरण सहित समझाइए। (3 अंक)',
        q_en: 'Explain three modes of asexual reproduction (Binary Fission, Budding, Spore Formation) with examples. (3 Marks)',
        a_hi: '1. द्विखंडन: जनक कोशिका दो समान संतति कोशिकाओं में विभाजित हो जाती है (जैसे अमीबा)।\n2. मुकुलन: शरीर के किसी स्थान पर बार-बार कोशिका विभाजन से उभार (मुकुल) बनता है जो विकसित होकर अलग जीव बन जाता है (जैसे हाइड्रा, यीस्ट)।\n3. बीजाणु समासंघ: बीजाणुधानी में अनेक सूक्ष्म बीजाणु बनते हैं जो अनुकूल नमी मिलने पर नए जीव में विकसित होते हैं (जैसे राइजोपस)।',
        a_en: '1. Binary Fission: Parent cell divides into two identical daughter cells (Amoeba).\n2. Budding: Repeated cell division forms an outgrowth (bud) that detaches as a new individual (Hydra, Yeast).\n3. Spore Formation: Sporangia release thick-walled spores that germinate in moist conditions (Rhizopus).',
      },
    ],
    long_5m: [
      {
        q_hi: 'पुष्प की अनुदैर्ध्य काट में जननांगों की संरचना समझाइए तथा निषेचन के पश्चात पुष्प में होने वाले परिवर्तनों को लिखिए। (5 अंक)',
        q_en: 'Explain the reproductive parts of a flower and the post-fertilisation changes in a flowering plant. (5 Marks)',
        a_hi: 'पुष्प के चार मुख्य भाग:\n1. बाह्यदलपुंज (Sepals): कली अवस्था में रक्षा करते हैं।\n2. दलपुंज (Petals): रंगीन होकर परागण हेतु कीटों को आकर्षित करते हैं।\n3. पुंकेसर (Stamen — नर जननांग): परागकोष में परागकण बनते हैं जिनमें नर युग्मक होते हैं।\n4. स्त्रीकेसर (Pistil — मादा जननांग): वर्तिकाग्र, वर्तिका व अंडाशय (जिसमें बीजांड व अंड कोशिका होती है)।\n\nनिषेचन व उसके पश्चात परिवर्तन:\nवर्तिकाग्र पर अंकुरित परागकण से परागनलिका निकलकर बीजांड तक जाती है और नर युग्मक अंड कोशिका से संलयित होकर युग्मनज बनाता है।\n• युग्मनज → भ्रूण में विकसित होता है।\n• बीजांड → कठोर आवरण के साथ बीज बनता है।\n• अंडाशय → फूलकर फल बन जाता है।\n• बाह्यदल, दल व पुंकेसर प्रायः मुरझाकर झड़ जाते हैं।',
        a_en: 'Parts of a flower:\n1. Sepals protect the bud; 2. Petals attract pollinators; 3. Stamens (anther + filament) produce pollen grains; 4. Pistil (stigma, style, ovary with ovules) is the female organ.\n\nPost-Fertilisation Changes:\nPollen tube delivers male gamete to the ovule forming a zygote.\n• Zygote develops into embryo.\n• Ovule develops a tough coat and becomes the seed.\n• Ovary grows rapidly and ripens into the fruit.\n• Sepals, petals, and stamens usually wither and fall off.',
      },
    ],
    important_board: [
      {
        q_hi: 'गर्भनिरोधन की विभिन्न विधियाँ कौन-सी हैं? जनन स्वास्थ्य क्यों महत्वपूर्ण है?',
        q_en: 'What are the different methods of contraception? Why is reproductive health important?',
        a_hi: 'विधियाँ:\n1. यांत्रिक अवरोध (कंडोम) — यौन संचरित रोगों (STD) से भी सुरक्षा।\n2. हार्मोनल गोलियाँ — अंडोत्सर्ग रोकना।\n3. अंतर्गर्भाशयी युक्तियाँ (कॉपर-T)।\n4. शल्यक्रिया (पुरुष नसबंदी व महिला नसबंदी)।\nमहत्व: जनसंख्या नियंत्रण, माता के स्वास्थ्य की रक्षा तथा HIV-AIDS जैसे रोगों से बचाव।',
        a_en: 'Methods: Barrier (condoms — also prevent STDs), Oral pills (hormonal), Copper-T (IUCD), and Surgical (vasectomy/tubectomy). Importance: Family planning, maternal health, and STD prevention.',
      },
    ],
    mcqs: [
      {
        q_hi: 'अलैंगिक जनन में "मुकुलन" (Budding) किस जीव में होता है?',
        q_en: 'Asexual reproduction takes place through budding in:',
        options_hi: ['अमीबा', 'यीस्ट (Yeast)', 'प्लाज्मोडियम', 'लेश्मानिया'],
        options_en: ['Amoeba', 'Yeast', 'Plasmodium', 'Leishmania'],
        correct: 'B',
        exp_hi: 'यीस्ट एवं हाइड्रा में मुकुलन द्वारा अलैंगिक जनन होता है।',
        exp_en: 'Yeast and Hydra reproduce asexually by budding.',
      },
      {
        q_hi: 'परागकोष (Anther) में क्या पाए जाते हैं?',
        q_en: 'The anther contains:',
        options_hi: ['बाह्यदल', 'अंडाशय', 'अंडप', 'परागकण (Pollen grains)'],
        options_en: ['Sepals', 'Ovules', 'Pistil', 'Pollen grains'],
        correct: 'D',
        exp_hi: 'पुंकेसर के परागकोष में परागकण बनते हैं।',
        exp_en: 'Anthers produce pollen grains containing male gametes.',
      },
      {
        q_hi: 'निम्नलिखित में से कौन मानव मादा जनन तंत्र का भाग नहीं है?',
        q_en: 'Which of the following is NOT a part of the female reproductive system in humans?',
        options_hi: ['अंडाशय', 'गर्भाशय', 'शुक्रवाहिका (Vas deferens)', 'डिंबवाहिनी (Fallopian tube)'],
        options_en: ['Ovary', 'Uterus', 'Vas deferens', 'Fallopian tube'],
        correct: 'C',
        exp_hi: 'शुक्रवाहिका मानव नर जनन तंत्र का अंग है।',
        exp_en: 'Vas deferens belongs to the male reproductive system.',
      },
      {
        q_hi: 'निषेचन के पश्चात पुष्प का अंडाशय (Ovary) किसमें परिवर्तित होता है?',
        q_en: 'After fertilisation, the ovary of a flower develops into a:',
        options_hi: ['बीज', 'फल', 'परागकण', 'जड़'],
        options_en: ['Seed', 'Fruit', 'Pollen', 'Root'],
        correct: 'B',
        exp_hi: 'अंडाशय फल बनता है और बीजांड (Ovule) बीज में बदलता है।',
        exp_en: 'The ovary matures into a fruit while ovules form seeds.',
      },
    ],
    summary_hi: 'अलैंगिक जनन विधियाँ, पुष्पी पौधों में परागण व निषेचन, मानव जनन तंत्र, प्लेसेंटा व गर्भनिरोधन।',
    summary_en: 'Asexual reproduction modes, flowering plant pollination & fertilisation, human reproduction, placenta & contraception.',
  },
  {
    subject_id: 'science',
    chapter_number: 8,
    notes_hi:
      '1. आनुवंशिकता एवं विभिन्नता:\nमाता-पिता से संतानों में लक्षणों का संचरण आनुवंशिकता कहलाता है। लैंगिक जनन में डीएनए संयोग से विभिन्नताएँ उत्पन्न होती हैं जो जाति के अस्तित्व हेतु उपयोगी हैं।\n\n2. मेंडल के प्रयोग (उद्यान मटर — Pisum sativum):\n• एकसंकर क्रॉस (लंबा TT × बौना tt): F₁ पीढ़ी में सभी लंबे (Tt); F₂ पीढ़ी में लक्षणप्ररूप (Phenotype) अनुपात = 3:1 तथा जीनप्ररूप (Genotype) अनुपात = 1:2:1।\n• द्विसंकर क्रॉस (गोल-पीला RRYY × झुर्रीदार-हरा rryy): F₂ पीढ़ी में लक्षणप्ररूप अनुपात = 9:3:3:1 (स्वतंत्र अपव्यूहन का नियम)।\n\n3. मानव में लिंग निर्धारण:\nमनुष्य में 23 जोड़ी (46) गुणसूत्र होते हैं — 22 जोड़ी अलिंग गुणसूत्र तथा 1 जोड़ी लिंग गुणसूत्र। स्त्री में XX और पुरुष में XY होते हैं। यदि पिता का X गुणसूत्र अंडाणु से मिले तो पुत्री (XX), और Y गुणसूत्र मिले तो पुत्र (XY) का जन्म होता है। (50%–50% संभावना)।',
    notes_en:
      '1. Heredity & Variation:\nTransmission of traits from parents to offspring is heredity. Sexual reproduction generates variations vital for species survival.\n\n2. Mendel’s Experiments (Garden Pea — Pisum sativum):\n• Monohybrid Cross (TT × tt): F₁ all tall (Tt); F₂ phenotypic ratio = 3:1, genotypic ratio = 1:2:1.\n• Dihybrid Cross (RRYY × rryy): F₂ phenotypic ratio = 9:3:3:1 (Law of Independent Assortment).\n\n3. Sex Determination in Humans:\nHumans have 23 pairs (46) of chromosomes. Females are XX and males are XY. Offspring sex depends on whether the sperm contributes X (girl, XX) or Y (boy, XY) — 50% probability each.',
    definitions_hi:
      '• जीन (Gene): डीएनए का वह क्रियात्मक खंड जो किसी विशिष्ट प्रोटीन व लक्षण को नियंत्रित करता है।\n• प्रभावी लक्षण (Dominant): वह लक्षण जो F₁ पीढ़ी में स्वयं को प्रकट करता है (जैसे लंबापन T)।\n• अप्रभावी लक्षण (Recessive): वह लक्षण जो केवल समयुग्मजी अवस्था (tt) में प्रकट होता है।\n• लक्षणप्ररूप (Phenotype): जीव के बाहरी दृश्य लक्षण (जैसे लंबा या बौना)।\n• जीनप्ररूप (Genotype): जीव की आनुवंशिक संरचना (जैसे TT, Tt, tt)।',
    definitions_en:
      '• Gene: Functional segment of DNA coding for a specific protein/trait.\n• Dominant Trait: Trait expressed even in heterozygous state (F₁ generation, e.g. Tt).\n• Recessive Trait: Trait expressed only in homozygous condition (tt).\n• Phenotype: Observable physical characteristics.\n• Genotype: Genetic constitution of an organism (TT, Tt, tt).',
    short_2m: [
      {
        q_hi: 'मेंडल ने अपने प्रयोगों के लिए मटर के पौधे (Pisum sativum) को क्यों चुना? दो कारण लिखिए। (2 अंक)',
        q_en: 'Why did Mendel choose the garden pea plant for his experiments? Give two reasons. (2 Marks)',
        a_hi: '1. मटर में स्पष्ट विपर्यासी लक्षण (लंबा/बौना, गोल/झुर्रीदार बीज) आसानी से उपलब्ध हैं।\n2. इसका जीवन चक्र छोटा होता है तथा इसमें स्वपरागण और कृत्रिम परपरागण दोनों संभव हैं।',
        a_en: '1. Pea plants show clear contrasting traits (tall/dwarf, round/wrinkled).\n2. Short life cycle and easy self- or cross-pollination.',
      },
      {
        q_hi: 'एकसंकर तथा द्विसंकर क्रॉस की F₂ पीढ़ी का लक्षणप्ररूप अनुपात लिखिए। (2 अंक)',
        q_en: 'Write the F₂ phenotypic ratios of monohybrid and dihybrid crosses. (2 Marks)',
        a_hi: '• एकसंकर क्रॉस (F₂ लक्षणप्ररूप अनुपात): 3 : 1 (3 लंबे : 1 बौना)।\n• द्विसंकर क्रॉस (F₂ लक्षणप्ररूप अनुपात): 9 : 3 : 3 : 1।',
        a_en: '• Monohybrid F₂ phenotypic ratio: 3 : 1.\n• Dihybrid F₂ phenotypic ratio: 9 : 3 : 3 : 1.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'मेंडल के प्रयोगों से यह कैसे पता चला कि लक्षण प्रभावी अथवा अप्रभावी होते हैं? (3 अंक)',
        q_en: 'How did Mendel’s experiments show that traits may be dominant or recessive? (3 Marks)',
        a_hi: 'मेंडल ने शुद्ध लंबे (TT) और शुद्ध बौने (tt) मटर के पौधों का संकरण कराया। F₁ पीढ़ी में सभी पौधे लंबे (Tt) प्राप्त हुए — कोई भी मध्यम ऊँचाई का नहीं था। F₁ पौधों के स्वपरागण से प्राप्त F₂ पीढ़ी में 3 लंबे और 1 बौना पौधा मिला। इससे सिद्ध हुआ कि लंबापन (T) प्रभावी तथा बौनापन (t) अप्रभावी लक्षण है।',
        a_en: 'Crossing pure tall (TT) and pure dwarf (tt) pea plants produced all tall (Tt) plants in F₁. Self-pollinating F₁ yielded 3 tall : 1 dwarf in F₂. Thus, tallness (T) is dominant and dwarfness (t) is recessive.',
      },
    ],
    long_5m: [
      {
        q_hi: 'मानव में बच्चे का लिंग निर्धारण कैसे होता है? आरेख (क्रॉस) द्वारा स्पष्ट कीजिए। (5 अंक)',
        q_en: 'Explain how the sex of a child is determined in human beings with a clear genetic cross. (5 Marks)',
        a_hi: 'मनुष्य की प्रत्येक कोशिका में 23 जोड़ी (46) गुणसूत्र होते हैं। इनमें 22 जोड़ी अलिंग गुणसूत्र (Autosomes) तथा 1 जोड़ी लिंग गुणसूत्र होते हैं:\n• माता (स्त्री) में दोनों लिंग गुणसूत्र समान होते हैं: XX। अतः सभी अंडाणुओं में X गुणसूत्र होता है।\n• पिता (पुरुष) में एक X तथा एक छोटा Y गुणसूत्र होता है: XY। अतः 50% शुक्राणु X वाले तथा 50% शुक्राणु Y वाले होते हैं।\n\nआरेख (क्रॉस):\nमाता (XX) × पिता (XY)\nयुग्मक: (X, X) × (X, Y)\nसंतानें:\n• X (माता) + X (पिता) → XX (पुत्री / लड़की)\n• X (माता) + Y (पिता) → XY (पुत्र / लड़का)\n\nनिष्कर्ष: शिशु का लिंग पिता से प्राप्त होने वाले गुणसूत्र (X या Y) पर निर्भर करता है, तथा लड़का या लड़की होने की संभावना सदैव 50%–50% होती है।',
        a_en: 'Humans possess 23 pairs (46) of chromosomes: 22 pairs autosomes + 1 pair sex chromosomes.\n• Mother (Female): XX (all eggs carry X).\n• Father (Male): XY (50% sperm carry X, 50% carry Y).\n\nCross: XX × XY → XX (Female), XX (Female), XY (Male), XY (Male).\nConclusion: The sex of the child depends entirely on the chromosome inherited from the father (X or Y), with an equal 50% chance for a girl or a boy.',
      },
    ],
    important_board: [
      {
        q_hi: 'मेंडल के आनुवंशिकता के तीन प्रमुख नियमों के नाम व संक्षिप्त कथन लिखिए।',
        q_en: 'State Mendel’s three laws of inheritance briefly.',
        a_hi: '1. प्रभाविता का नियम: विपरीत लक्षणों के क्रॉस में F₁ पीढ़ी में केवल प्रभावी लक्षण प्रकट होता है।\n2. पृथक्करण का नियम (युग्मकों की शुद्धता): युग्मक बनते समय युग्मविकल्पी (alleles) अलग हो जाते हैं।\n3. स्वतंत्र अपव्यूहन का नियम: दो या अधिक लक्षणों की वंशागति एक-दूसरे से स्वतंत्र होती है।',
        a_en: '1. Law of Dominance: Dominant allele masks the recessive allele in F₁.\n2. Law of Segregation: Allele pairs separate during gamete formation.\n3. Law of Independent Assortment: Different pairs of traits assort independently.',
      },
    ],
    mcqs: [
      {
        q_hi: 'आनुवंशिकी (Genetics) का जनक किसे कहा जाता है?',
        q_en: 'Who is known as the Father of Genetics?',
        options_hi: ['चार्ल्स डार्विन', 'ग्रेगर जॉन मेंडल', 'लैमार्क', 'रॉबर्ट हुक'],
        options_en: ['Charles Darwin', 'Gregor Johann Mendel', 'Lamarck', 'Robert Hooke'],
        correct: 'B',
        exp_hi: 'ग्रेगर जॉन मेंडल ने मटर के पौधे पर प्रयोग करके आनुवंशिकता के नियम प्रतिपादित किए।',
        exp_en: 'Gregor Johann Mendel formulated the fundamental laws of heredity.',
      },
      {
        q_hi: 'मेंडल के द्विसंकर क्रॉस की F₂ पीढ़ी का लक्षणप्ररूप अनुपात कितना होता है?',
        q_en: 'What is the F₂ phenotypic ratio of Mendel’s dihybrid cross?',
        options_hi: ['3 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1', '2 : 1'],
        options_en: ['3 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1', '2 : 1'],
        correct: 'C',
        exp_hi: 'द्विसंकर क्रॉस की F₂ पीढ़ी में चार लक्षणप्ररूप 9:3:3:1 अनुपात में प्राप्त होते हैं।',
        exp_en: 'A dihybrid cross produces a 9:3:3:1 phenotypic ratio in F₂.',
      },
      {
        q_hi: 'मानव पुरुष की कोशिकाओं में लिंग गुणसूत्रों का कौन-सा युग्म होता है?',
        q_en: 'Which pair of sex chromosomes is found in human males?',
        options_hi: ['XX', 'XY', 'YY', 'XO'],
        options_en: ['XX', 'XY', 'YY', 'XO'],
        correct: 'B',
        exp_hi: 'मानव पुरुष में XY तथा स्त्री में XX लिंग गुणसूत्र होते हैं।',
        exp_en: 'Human males have XY sex chromosomes; females have XX.',
      },
      {
        q_hi: 'मनुष्य की प्रत्येक दैहिक कोशिका में कुल कितने गुणसूत्र होते हैं?',
        q_en: 'How many total chromosomes are present in a human somatic cell?',
        options_hi: ['23', '44', '46 (23 जोड़ी)', '48'],
        options_en: ['23', '44', '46 (23 pairs)', '48'],
        correct: 'C',
        exp_hi: 'मनुष्य में 23 जोड़ी अर्थात् कुल 46 गुणसूत्र होते हैं।',
        exp_en: 'Human cells contain 23 pairs (46) of chromosomes.',
      },
    ],
    summary_hi: 'आनुवंशिकता, विभिन्नता, मेंडल के एकसंकर (3:1) व द्विसंकर (9:3:3:1) प्रयोग, नियम तथा मानव में XX/XY लिंग निर्धारण।',
    summary_en: 'Heredity, variations, Mendel’s monohybrid (3:1) & dihybrid (9:3:3:1) crosses, and human XX/XY sex determination.',
  },
  {
    subject_id: 'science',
    chapter_number: 9,
    notes_hi:
      '1. प्रकाश का परावर्तन:\n• आपतन कोण (i) = परावर्तन कोण (r); आपतित किरण, परावर्तित किरण व अभिलंब एक ही तल में होते हैं।\n• गोलीय दर्पण: अवतल (दंत चिकित्सक, हेडलाइट, शेविंग दर्पण) व उत्तल (वाहनों का पश्च-दृश्य दर्पण क्योंकि सदैव सीधा व छोटा प्रतिबिंब और विस्तृत दृष्टि क्षेत्र देता है)।\n\n2. दर्पण सूत्र व आवर्धन:\n• 1/f = 1/v + 1/u | f = R/2 | m = h\'/h = -v/u\n\n3. प्रकाश का अपवर्तन व स्नेल का नियम:\n• sin i / sin r = नियतांक (अपवर्तनांक n) | n = c / v (जहाँ c = 3 × 10⁸ m/s)।\n\n4. लेंस सूत्र व क्षमता:\n• 1/f = 1/v - 1/u | m = h\'/h = +v/u\n• लेंस की क्षमता P = 1 / f(मीटर में); SI मात्रक = डाइऑप्टर (D)। उत्तल लेंस की क्षमता धनात्मक (+) तथा अवतल लेंस की ऋणात्मक (-) होती है।',
    notes_en:
      '1. Reflection of Light:\n• Angle of incidence = Angle of reflection (∠i = ∠r).\n• Concave mirror: Headlights, dentist mirror, solar furnace.\n• Convex mirror: Rear-view mirror in vehicles (always erect, diminished image, wide field of view).\n\n2. Mirror Formula & Magnification:\n• 1/f = 1/v + 1/u | f = R/2 | m = h\'/h = -v/u\n\n3. Refraction & Snell’s Law:\n• sin i / sin r = constant (refractive index n) | n = c / v (c = 3 × 10⁸ m/s).\n\n4. Lens Formula & Power:\n• 1/f = 1/v - 1/u | m = +v/u\n• Power P = 1/f (in metres), SI unit: Dioptre (D). Convex lens: +P; Concave lens: -P.',
    definitions_hi:
      '• मुख्य फोकस (F): मुख्य अक्ष के समांतर किरणें परावर्तन/अपवर्तन के बाद जिस बिंदु पर मिलती हैं या मिलती प्रतीत होती हैं।\n• वक्रता त्रिज्या (R): R = 2f।\n• अपवर्तनांक (n): निर्वात में प्रकाश की चाल (c) तथा माध्यम में प्रकाश की चाल (v) का अनुपात (n = c/v)।\n• आवर्धन (m): प्रतिबिंब की ऊँचाई (h\') व बिंब की ऊँचाई (h) का अनुपात।\n• 1 डाइऑप्टर (1 D): उस लेंस की क्षमता जिसकी फोकस दूरी 1 मीटर हो।',
    definitions_en:
      '• Principal Focus (F): Point where parallel rays converge or appear to diverge after reflection/refraction.\n• Refractive Index (n): Ratio of speed of light in vacuum to speed in medium (n = c/v).\n• Magnification (m): Ratio of image height to object height (h\'/h).\n• 1 Dioptre (1 D): Power of a lens whose focal length is 1 metre.',
    short_2m: [
      {
        q_hi: 'वाहनों में पश्च-दृश्य दर्पण के रूप में उत्तल दर्पण को प्राथमिकता क्यों दी जाती है? (2 अंक)',
        q_en: 'Why do we prefer a convex mirror as a rear-view mirror in vehicles? (2 Marks)',
        a_hi: '1. उत्तल दर्पण सदैव सीधा तथा छोटा प्रतिबिंब बनाता है।\n2. बाहर की ओर वक्रित होने के कारण इसका दृष्टि क्षेत्र बहुत विस्तृत होता है, जिससे चालक पीछे के बड़े क्षेत्र को देख पाता है।',
        a_en: '1. It always forms an erect, diminished image.\n2. Its outward curve gives a wider field of view of traffic behind.',
      },
      {
        q_hi: 'एक गोलीय दर्पण की वक्रता त्रिज्या 20 cm है। इसकी फोकस दूरी ज्ञात कीजिए। (2 अंक)',
        q_en: 'The radius of curvature of a spherical mirror is 20 cm. What is its focal length? (2 Marks)',
        a_hi: 'दिया है: R = 20 cm। सूत्र f = R / 2 से, f = 20 / 2 = 10 cm।',
        a_en: 'Given R = 20 cm. Using f = R/2, focal length f = 20/2 = 10 cm.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'प्रकाश के अपवर्तन के दो नियम लिखिए तथा हीरे के अपवर्तनांक 2.42 का क्या अर्थ है? (3 अंक)',
        q_en: 'State the two laws of refraction of light. What does refractive index of diamond = 2.42 mean? (3 Marks)',
        a_hi: 'नियम:\n1. आपतित किरण, अपवर्तित किरण तथा अभिलंब तीनों एक ही तल में होते हैं।\n2. स्नेल का नियम: किसी निश्चित रंग के प्रकाश व माध्यम युग्म के लिए sin i / sin r = नियतांक (n)।\n\nअर्थ: हीरे का अपवर्तनांक 2.42 होने का अर्थ है कि निर्वात में प्रकाश की चाल और हीरे में प्रकाश की चाल का अनुपात 2.42 है (हीरे में प्रकाश की चाल 1/2.42 गुना हो जाती है)।',
        a_en: 'Laws:\n1. Incident ray, refracted ray, and normal lie in the same plane.\n2. Snell’s Law: sin i / sin r = constant (n).\n\nMeaning: Ratio of speed of light in vacuum to speed of light in diamond is 2.42.',
      },
    ],
    long_5m: [
      {
        q_hi: '15 cm फोकस दूरी वाले अवतल लेंस से 10 cm दूरी पर प्रतिबिंब बनता है। बिंब लेंस से कितनी दूरी पर स्थित है तथा आवर्धन ज्ञात कीजिए। लेंस की क्षमता भी बताइए। (5 अंक)',
        q_en: 'A concave lens has focal length 15 cm. At what distance should an object be placed so that it forms an image at 10 cm from the lens? Find magnification and power. (5 Marks)',
        a_hi: 'दिया है (चिह्न परिपाटी अनुसार): अवतल लेंस की फोकस दूरी f = -15 cm, प्रतिबिंब दूरी v = -10 cm।\n\n1. लेंस सूत्र से: 1/f = 1/v - 1/u\n⇒ 1/u = 1/v - 1/f = 1/(-10) - 1/(-15) = -1/10 + 1/15 = (-3 + 2)/30 = -1/30\n⇒ u = -30 cm (अतः बिंब लेंस के सामने 30 cm दूरी पर स्थित है)।\n\n2. आवर्धन m = v / u = (-10) / (-30) = +1/3 = +0.33 (धनात्मक चिह्न दर्शाता है कि प्रतिबिंब आभासी और सीधा है)।\n\n3. क्षमता P = 100 / f(cm) = 100 / (-15) = -6.67 D।',
        a_en: 'Given: f = -15 cm, v = -10 cm.\n1. Lens formula: 1/u = 1/v - 1/f = -1/10 - (-1/15) = -1/30 ⇒ u = -30 cm.\n2. Magnification: m = v/u = (-10)/(-30) = +0.33 (virtual, erect, diminished).\n3. Power: P = 1/(-0.15 m) = -6.67 D.',
      },
    ],
    important_board: [
      {
        q_hi: 'अवतल दर्पण के सामने विभिन्न स्थितियों पर रखे बिंब के प्रतिबिंब की प्रकृति बताइए तथा इसके दो उपयोग लिखिए।',
        q_en: 'Summarise image nature for a concave mirror and write two practical uses.',
        a_hi: 'जब बिंब F के बाहर होता है तो प्रतिबिंब वास्तविक व उल्टा बनता है (C पर समान आकार का)। जब बिंब P व F के बीच होता है तो प्रतिबिंब आभासी, सीधा व बड़ा बनता है।\nउपयोग: 1. वाहनों की हेडलाइट व टॉर्च में। 2. दंत चिकित्सक द्वारा दाँतों का बड़ा प्रतिबिंब देखने में।',
        a_en: 'Forms real & inverted images for objects beyond F (same size at C), and virtual, erect & magnified image between P and F.\nUses: Vehicle headlights/torches and dentists’ mirrors.',
      },
    ],
    mcqs: [
      {
        q_hi: 'लेंस की क्षमता का SI मात्रक क्या है?',
        q_en: 'What is the SI unit of power of a lens?',
        options_hi: ['मीटर', 'डाइऑप्टर (D)', 'वाट', 'ओम'],
        options_en: ['Metre', 'Dioptre (D)', 'Watt', 'Ohm'],
        correct: 'B',
        exp_hi: 'लेंस की क्षमता P = 1/f(m) का SI मात्रक डाइऑप्टर (D) है।',
        exp_en: 'Power of a lens is measured in Dioptres (D).',
      },
      {
        q_hi: 'किसी बिंब का वास्तविक तथा समान साइज का प्रतिबिंब प्राप्त करने के लिए उसे उत्तल लेंस के सामने कहाँ रखें?',
        q_en: 'Where should an object be placed in front of a convex lens to get a real image of the same size?',
        options_hi: ['फोकस पर', 'फोकस दूरी की दोगुनी दूरी (2F₁) पर', 'अनंत पर', 'प्रकाशिक केंद्र व F₁ के बीच'],
        options_en: ['At focus', 'At twice the focal length (2F₁)', 'At infinity', 'Between optical centre and F₁'],
        correct: 'B',
        exp_hi: '2F₁ पर रखे बिंब का प्रतिबिंब 2F₂ पर वास्तविक, उल्टा व समान आकार का बनता है।',
        exp_en: 'An object at 2F₁ forms a real, inverted, same-size image at 2F₂.',
      },
      {
        q_hi: 'एक उत्तल लेंस की फोकस दूरी +50 cm है। इसकी क्षमता कितनी होगी?',
        q_en: 'A convex lens has focal length +50 cm. Its power is:',
        options_hi: ['+2 D', '-2 D', '+0.5 D', '+5 D'],
        options_en: ['+2 D', '-2 D', '+0.5 D', '+5 D'],
        correct: 'A',
        exp_hi: 'f = +0.5 m ⇒ P = 1 / 0.5 = +2 D।',
        exp_en: 'P = 1 / f(m) = 1 / 0.5 = +2 D.',
      },
      {
        q_hi: 'गोलीय दर्पण के लिए सही दर्पण सूत्र कौन-सा है?',
        q_en: 'Which is the correct mirror formula?',
        options_hi: ['1/f = 1/v - 1/u', '1/f = 1/v + 1/u', 'f = u + v', '1/f = u/v'],
        options_en: ['1/f = 1/v - 1/u', '1/f = 1/v + 1/u', 'f = u + v', '1/f = u/v'],
        correct: 'B',
        exp_hi: 'दर्पण सूत्र 1/f = 1/v + 1/u तथा लेंस सूत्र 1/f = 1/v - 1/u होता है।',
        exp_en: 'Mirror formula is 1/f = 1/v + 1/u.',
      },
    ],
    summary_hi: 'परावर्तन-अपवर्तन के नियम, दर्पण सूत्र (1/f=1/v+1/u), लेंस सूत्र (1/f=1/v-1/u), आवर्धन व लेंस क्षमता (डाइऑप्टर)।',
    summary_en: 'Laws of reflection & refraction, mirror formula, lens formula, magnification, refractive index, and lens power (D).',
  },
  {
    subject_id: 'science',
    chapter_number: 10,
    notes_hi:
      '1. मानव नेत्र की संरचना व समंजन क्षमता:\n• कॉर्निया (प्रकाश प्रवेश), परितारिका/आइरिस (पुतली का आकार नियंत्रण), अभिनेत्र लेंस (उत्तल), दृष्टिपटल/रेटिना (वास्तविक व उल्टा प्रतिबिंब)।\n• सामान्य आँख का निकट बिंदु = 25 cm तथा दूर बिंदु = अनंत (∞)।\n\n2. दृष्टि दोष एवं निवारण:\n• निकट-दृष्टि दोष (Myopia): पास का साफ, दूर का धुँधला (प्रतिबिंब रेटिना से पहले बनता है) → निवारण: उपयुक्त क्षमता का अवतल लेंस।\n• दीर्घ-दृष्टि दोष (Hypermetropia): दूर का साफ, पास का धुँधला (प्रतिबिंब रेटिना के पीछे) → निवारण: उत्तल लेंस।\n• जरा-दूरदृष्टिता (Presbyopia): आयु बढ़ने से समंजन क्षमता घटना → निवारण: द्विफोकसी लेंस।\n\n3. प्रिज्म व प्रकाश की घटनाएँ:\n• विक्षेपण (Dispersion): श्वेत प्रकाश का 7 रंगों (VIBGYOR) में बँटना; बैंगनी सबसे अधिक व लाल सबसे कम मुड़ता है।\n• वायुमंडलीय अपवर्तन: तारों का टिमटिमाना, अग्रिम सूर्योदय व विलंबित सूर्यास्त (2 मिनट)।\n• प्रकीर्णन व टिंडल प्रभाव: स्वच्छ आकाश का नीला रंग (नीले रंग का अधिक प्रकीर्णन); खतरे का सिग्नल लाल (कम प्रकीर्णन, अधिक तरंगदैर्घ्य)।',
    notes_en:
      '1. Human Eye & Power of Accommodation:\n• Cornea, Iris (controls pupil size), Crystalline convex lens, Retina (real & inverted image).\n• Near point = 25 cm; Far point = Infinity (∞).\n\n2. Defects of Vision & Correction:\n• Myopia (Near-sightedness): Image forms in front of retina → Corrected by Concave lens.\n• Hypermetropia (Far-sightedness): Image forms behind retina → Corrected by Convex lens.\n• Presbyopia: Weakening of ciliary muscles with age → Corrected by Bifocal lens.\n\n3. Optical Phenomena:\n• Dispersion through prism (VIBGYOR: violet deviates most, red least).\n• Atmospheric refraction: Twinkling of stars, advance sunrise & delayed sunset.\n• Scattering & Tyndall effect: Blue sky (shorter wavelength blue scatters strongly); Red danger signals (least scattered).',
    definitions_hi:
      '• समंजन क्षमता (Power of Accommodation): अभिनेत्र लेंस की वह क्षमता जिससे वह अपनी फोकस दूरी समायोजित कर पास व दूर की वस्तुएँ स्पष्ट देख सके।\n• स्पष्ट दर्शन की न्यूनतम दूरी: सामान्य मानव नेत्र के लिए 25 cm।\n• वर्ण विक्षेपण (Dispersion): प्रिज्म से गुजरने पर श्वेत प्रकाश का अपने सात अवयवी रंगों (VIBGYOR) में विभाजित होना।\n• टिंडल प्रभाव: कोलॉइडी कणों द्वारा प्रकाश के प्रकीर्णन से प्रकाश पुंज का मार्ग दिखाई देना।',
    definitions_en:
      '• Power of Accommodation: Ability of the eye lens to adjust its focal length.\n• Least Distance of Distinct Vision: 25 cm for a normal young adult eye.\n• Dispersion: Splitting of white light into its 7 component colours (VIBGYOR) through a prism.\n• Tyndall Effect: Scattering of light by colloidal particles making the light beam visible.',
    short_2m: [
      {
        q_hi: 'तारे क्यों टिमटिमाते हैं, जबकि ग्रह नहीं टिमटिमाते? (2 अंक)',
        q_en: 'Why do stars twinkle whereas planets do not? (2 Marks)',
        a_hi: 'तारे बहुत दूर होने से बिंदु-स्रोत जैसे हैं; वायुमंडलीय अपवर्तनांक के निरंतर बदलने से उनकी आभासी स्थिति व चमक बदलती है जिससे वे टिमटिमाते हैं। ग्रह पास होने से विस्तृत स्रोत हैं, इसलिए उनका कुल प्रकाश परिवर्तन औसत होकर शून्य हो जाता है।',
        a_en: 'Stars act as point sources far away, so fluctuating atmospheric refraction causes twinkling. Planets are much closer (extended sources), averaging out variations in light.',
      },
      {
        q_hi: 'खतरे के संकेत का रंग लाल क्यों रखा जाता है? (2 अंक)',
        q_en: 'Why is red colour used for danger signals? (2 Marks)',
        a_hi: 'लाल रंग की तरंगदैर्घ्य सर्वाधिक होने से कोहरे या धुएँ के कणों द्वारा इसका प्रकीर्णन सबसे कम होता है, जिससे यह बहुत दूर से भी स्पष्ट दिखाई देता है।',
        a_en: 'Red light has the longest wavelength, so it is scattered the least by fog or smoke and remains clearly visible from long distances.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'स्वच्छ आकाश का रंग नीला क्यों दिखाई देता है? अंतरिक्ष यात्री को आकाश कैसा दिखाई देता है? (3 अंक)',
        q_en: 'Why does the clear sky appear blue? How does it appear to an astronaut? (3 Marks)',
        a_hi: 'वायुमंडल के सूक्ष्म अणु छोटी तरंगदैर्घ्य वाले नीले प्रकाश का लाल प्रकाश की तुलना में बहुत अधिक प्रकीर्णन करते हैं। यह प्रकीर्णित नीला प्रकाश हमारी आँखों तक पहुँचता है, जिससे आकाश नीला दिखता है। अंतरिक्ष में वायुमंडल न होने से प्रकीर्णन नहीं होता, अतः अंतरिक्ष यात्री को आकाश काला दिखाई देता है।',
        a_en: 'Fine air molecules scatter shorter-wavelength blue light much more strongly than red light, making the sky appear blue. In space, there is no atmosphere to scatter light, so the sky appears dark/black to astronauts.',
      },
    ],
    long_5m: [
      {
        q_hi: 'निकट-दृष्टि दोष (Myopia) तथा दीर्घ-दृष्टि दोष (Hypermetropia) के कारण एवं लेंस द्वारा निवारण स्पष्ट कीजिए। (5 अंक)',
        q_en: 'Explain Myopia and Hypermetropia — their causes and correction using suitable lenses. (5 Marks)',
        a_hi: '1. निकट-दृष्टि दोष (Myopia):\n• लक्षण: पास की वस्तुएँ स्पष्ट, परंतु दूर की वस्तुएँ धुँधली दिखाई देती हैं।\n• कारण: (i) अभिनेत्र लेंस की वक्रता अत्यधिक बढ़ जाना, (ii) नेत्र गोलक का लंबा हो जाना। इससे दूर की वस्तु का प्रतिबिंब रेटिना के सामने ही बन जाता है।\n• निवारण: उपयुक्त क्षमता का अवतल (अपसारी) लेंस लगाकर प्रतिबिंब को पुनः रेटिना पर फोकस किया जाता है।\n\n2. दीर्घ-दृष्टि दोष (Hypermetropia):\n• लक्षण: दूर की वस्तुएँ स्पष्ट, परंतु पास की वस्तुएँ धुँधली दिखती हैं।\n• कारण: (i) अभिनेत्र लेंस की फोकस दूरी अधिक हो जाना, (ii) नेत्र गोलक का छोटा हो जाना। प्रतिबिंब रेटिना के पीछे बनता है।\n• निवारण: उपयुक्त क्षमता का उत्तल (अभिसारी) लेंस उपयोग किया जाता है।',
        a_en: '1. Myopia (Near-sightedness):\n• Defect: Can see nearby objects clearly, distant objects appear blurred (image forms before retina).\n• Causes: Excessive curvature of eye lens or elongation of eyeball.\n• Correction: Concave lens of suitable negative power.\n\n2. Hypermetropia (Far-sightedness):\n• Defect: Can see distant objects clearly, nearby objects appear blurred (image forms behind retina).\n• Causes: Focal length too long or eyeball too small.\n• Correction: Convex lens of suitable positive power.',
      },
    ],
    important_board: [
      {
        q_hi: 'प्रिज्म से श्वेत प्रकाश का वर्ण विक्षेपण समझाइए। इंद्रधनुष कैसे बनता है?',
        q_en: 'Explain dispersion of white light by a glass prism and formation of a rainbow.',
        a_hi: 'काँच के प्रिज्म में विभिन्न रंगों के प्रकाश की चाल भिन्न होने से वे अलग-अलग कोणों पर मुड़ते हैं और श्वेत प्रकाश 7 रंगों (बैंगनी, जामुनी, नीला, हरा, पीला, नारंगी, लाल — VIBGYOR) में बँट जाता है। वर्षा के बाद वायुमंडल में निलंबित जल की बूँदें छोटे प्रिज्म की तरह कार्य कर अपवर्तन, विक्षेपण व आंतरिक परावर्तन द्वारा सूर्य की विपरीत दिशा में इंद्रधनुष बनाती हैं।',
        a_en: 'Different colours bend at different angles inside a prism, splitting white light into VIBGYOR. After rain, tiny water droplets act like prisms causing refraction, dispersion, and internal reflection to form a rainbow opposite the Sun.',
      },
    ],
    mcqs: [
      {
        q_hi: 'सामान्य मानव नेत्र के लिए स्पष्ट दर्शन की अल्पतम दूरी (निकट बिंदु) कितनी होती है?',
        q_en: 'The least distance of distinct vision for a normal young adult eye is:',
        options_hi: ['25 m', '2.5 cm', '25 cm', '2.5 m'],
        options_en: ['25 m', '2.5 cm', '25 cm', '2.5 m'],
        correct: 'C',
        exp_hi: 'सामान्य स्वस्थ आँख का निकट बिंदु 25 cm तथा दूर बिंदु अनंत होता है।',
        exp_en: 'The near point of a normal human eye is 25 cm.',
      },
      {
        q_hi: 'निकट-दृष्टि दोष (Myopia) के निवारण के लिए किस लेंस का उपयोग किया जाता है?',
        q_en: 'Which lens is used to correct Myopia?',
        options_hi: ['उत्तल लेंस', 'अवतल लेंस', 'बेलनाकार लेंस', 'समतल काँच'],
        options_en: ['Convex lens', 'Concave lens', 'Cylindrical lens', 'Plane glass'],
        correct: 'B',
        exp_hi: 'अवतल लेंस किरणों को थोड़ा अपसारित कर प्रतिबिंब को रेटिना पर बनाता है।',
        exp_en: 'A concave (diverging) lens focuses distant images back onto the retina.',
      },
      {
        q_hi: 'मानव नेत्र जिस भाग पर किसी वस्तु का प्रतिबिंब बनाता है, वह है:',
        q_en: 'The human eye forms the image of an object at its:',
        options_hi: ['कॉर्निया', 'परितारिका', 'पुतली', 'दृष्टिपटल (रेटिना)'],
        options_en: ['Cornea', 'Iris', 'Pupil', 'Retina'],
        correct: 'D',
        exp_hi: 'वस्तु का वास्तविक व उल्टा प्रतिबिंब रेटिना (दृष्टिपटल) पर बनता है।',
        exp_en: 'A real, inverted image is formed on the retina.',
      },
      {
        q_hi: 'प्रिज्म से गुजरने पर श्वेत प्रकाश के किस रंग का विचलन सबसे अधिक होता है?',
        q_en: 'Which colour deviates the most when white light passes through a glass prism?',
        options_hi: ['लाल', 'पीला', 'हरा', 'बैंगनी (Violet)'],
        options_en: ['Red', 'Yellow', 'Green', 'Violet'],
        correct: 'D',
        exp_hi: 'सबसे कम तरंगदैर्घ्य होने के कारण बैंगनी रंग का विचलन सर्वाधिक और लाल का सबसे कम होता है।',
        exp_en: 'Violet has the shortest wavelength and deviates the most; red deviates the least.',
      },
    ],
    summary_hi: 'मानव नेत्र, समंजन क्षमता, निकट/दीर्घ/जरा दृष्टि दोष व निवारण, प्रिज्म विक्षेपण (VIBGYOR), वायुमंडलीय अपवर्तन व प्रकीर्णन।',
    summary_en: 'Human eye, accommodation, myopia/hypermetropia/presbyopia, prism dispersion, atmospheric refraction & scattering.',
  },
  {
    subject_id: 'science',
    chapter_number: 11,
    notes_hi:
      '1. विद्युत धारा व विभवांतर:\n• धारा I = Q / t (SI मात्रक: एम्पियर A; एमीटर श्रेणीक्रम में जुड़ता है)।\n• विभवांतर V = W / Q (SI मात्रक: वोल्ट V; वोल्टमीटर पार्श्वक्रम में जुड़ता है)।\n\n2. ओम का नियम व प्रतिरोध:\n• नियत ताप पर V ∝ I ⇒ V = I × R (प्रतिरोध R का मात्रक: ओम Ω)।\n• प्रतिरोध की निर्भरता: R = ρ (l / A) — लंबाई के समानुपाती, अनुप्रस्थ काट के व्युत्क्रमानुपाती, पदार्थ की प्रकृति व ताप पर निर्भर (प्रतिरोधकता ρ का मात्रक: Ω·m)।\n\n3. प्रतिरोधों का संयोजन:\n• श्रेणीक्रम (Series): Rₛ = R₁ + R₂ + R₃ (धारा समान रहती है)।\n• पार्श्वक्रम (Parallel): 1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃ (विभवांतर समान रहता है; घरों की वायरिंग पार्श्वक्रम में होती है)।\n\n4. जूल का तापन नियम व विद्युत शक्ति:\n• ऊष्मा H = I²Rt = VIt = (V²/R)t (बल्ब तंतु: टंगस्टन, हीटर: नाइक्रोम, फ्यूज सुरक्षा हेतु)।\n• शक्ति P = VI = I²R = V²/R (मात्रक: वाट W) | व्यावसायिक ऊर्जा मात्रक: 1 kWh (1 यूनिट) = 3.6 × 10⁶ J।',
    notes_en:
      '1. Current & Potential Difference:\n• Electric Current I = Q/t (SI unit: Ampere A, measured by ammeter in series).\n• Potential Difference V = W/Q (SI unit: Volt V, measured by voltmeter in parallel).\n\n2. Ohm’s Law & Resistance:\n• At constant temperature, V = IR (unit: Ohm Ω).\n• R = ρ(l/A) where ρ is resistivity (unit: Ω·m).\n\n3. Combination of Resistors:\n• Series: Rₛ = R₁ + R₂ + R₃ | Parallel: 1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃ (used in domestic circuits).\n\n4. Joule’s Law of Heating & Power:\n• Heat H = I²Rt = VIt (used in electric iron, toaster, bulb tungsten filament, fuse).\n• Electric Power P = VI = I²R = V²/R (Watt). Commercial energy unit: 1 kWh = 3.6 × 10⁶ J.',
    definitions_hi:
      '• 1 एम्पियर (1 A): किसी चालक से प्रति सेकंड 1 कूलॉम आवेश प्रवाहित होने पर धारा 1 A कहलाती है।\n• 1 वोल्ट (1 V): 1 कूलॉम आवेश को एक बिंदु से दूसरे बिंदु तक ले जाने में 1 जूल कार्य हो।\n• ओम का नियम: नियत ताप पर चालक के सिरों का विभवांतर प्रवाहित धारा के समानुपाती होता है (V = IR)।\n• प्रतिरोधकता (ρ): इकाई लंबाई व इकाई अनुप्रस्थ काट क्षेत्रफल वाले चालक का प्रतिरोध (मात्रक Ω·m)।\n• 1 किलोवाट-घंटा (1 kWh): 1000 W शक्ति का उपकरण 1 घंटे तक चलने पर व्यय ऊर्जा = 3.6 × 10⁶ J।',
    definitions_en:
      '• 1 Ampere: Flow of 1 coulomb charge per second (1 A = 1 C/s).\n• 1 Volt: 1 joule of work done in moving 1 coulomb charge (1 V = 1 J/C).\n• Ohm’s Law: V ∝ I at constant temperature (V = IR).\n• Resistivity (ρ): Resistance of a conductor of unit length and unit cross-sectional area (Ω·m).\n• 1 kWh (1 Unit): Commercial unit of electrical energy equal to 3.6 × 10⁶ J.',
    short_2m: [
      {
        q_hi: 'विद्युत बल्बों के तंतु बनाने में टंगस्टन का उपयोग क्यों किया जाता है? (2 अंक)',
        q_en: 'Why is tungsten used almost exclusively for filaments of electric lamps? (2 Marks)',
        a_hi: 'टंगस्टन का गलनांक अत्यंत उच्च (लगभग 3380°C) तथा प्रतिरोधकता अधिक होती है। इससे अत्यधिक गर्म होकर श्वेत-तप्त प्रकाश देने पर भी यह पिघलता नहीं है।',
        a_en: 'Tungsten has a very high melting point (~3380°C) and high resistivity, so it glows white-hot to emit light without melting.',
      },
      {
        q_hi: 'घरेलू विद्युत परिपथों में उपकरणों को पार्श्वक्रम (Parallel) में क्यों जोड़ा जाता है? (2 अंक)',
        q_en: 'Why are domestic electrical appliances connected in parallel? (2 Marks)',
        a_hi: '1. प्रत्येक उपकरण को पूरा 220 V विभवांतर मिलता है और अलग स्विच से चलाया जा सकता है।\n2. एक उपकरण खराब होने पर बाकी उपकरण सामान्य रूप से काम करते रहते हैं।',
        a_en: '1. Each appliance receives full 220 V and can be operated independently.\n2. Failure of one appliance does not stop the others.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'जूल का तापन नियम लिखिए। किसी 4 Ω प्रतिरोधक से प्रति सेकंड 100 J ऊष्मा उत्पन्न हो रही है, तो इसके सिरों पर विभवांतर ज्ञात कीजिए। (3 अंक)',
        q_en: 'State Joule’s law of heating. If 100 J of heat is produced each second in a 4 Ω resistor, find the potential difference across it. (3 Marks)',
        a_hi: 'जूल का नियम: किसी प्रतिरोधक में उत्पन्न ऊष्मा H = I²Rt होती है।\nगणना: दिया है H = 100 J, R = 4 Ω, t = 1 s।\nH = I²Rt ⇒ I² = H / (Rt) = 100 / (4 × 1) = 25 ⇒ I = 5 A।\nविभवांतर V = I × R = 5 × 4 = 20 V।',
        a_en: 'Joule’s Law: Heat produced H = I²Rt.\nCalculation: I² = 100 / (4 × 1) = 25 ⇒ I = 5 A. Potential difference V = IR = 5 × 4 = 20 V.',
      },
    ],
    long_5m: [
      {
        q_hi: 'श्रेणीक्रम तथा पार्श्वक्रम में जुड़े तीन प्रतिरोधों R₁, R₂, R₃ के तुल्य प्रतिरोध का सूत्र व्युत्पन्न कीजिए तथा 2 Ω, 3 Ω व 6 Ω के प्रतिरोधों को पार्श्वक्रम में जोड़ने पर तुल्य प्रतिरोध निकालिए। (5 अंक)',
        q_en: 'Derive the equivalent resistance formulas for three resistors in series and parallel, and compute the parallel combination of 2 Ω, 3 Ω, and 6 Ω. (5 Marks)',
        a_hi: '1. श्रेणीक्रम (Series): तीनों में समान धारा I प्रवाहित होती है और कुल विभवांतर V = V₁ + V₂ + V₃।\nओम के नियम से: IRₛ = IR₁ + IR₂ + IR₃ ⇒ Rₛ = R₁ + R₂ + R₃।\n\n2. पार्श्वक्रम (Parallel): तीनों पर समान विभवांतर V होता है और कुल धारा I = I₁ + I₂ + I₃।\nओम के नियम से: V/Rₚ = V/R₁ + V/R₂ + V/R₃ ⇒ 1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃।\n\nआंकिक हल (2 Ω, 3 Ω, 6 Ω पार्श्वक्रम):\n1/Rₚ = 1/2 + 1/3 + 1/6 = (3 + 2 + 1)/6 = 6/6 = 1 ⇒ Rₚ = 1 Ω।',
        a_en: '1. Series: Same current I flows; V = V₁ + V₂ + V₃ ⇒ IRₛ = IR₁ + IR₂ + IR₃ ⇒ Rₛ = R₁ + R₂ + R₃.\n2. Parallel: Same voltage V across each; I = I₁ + I₂ + I₃ ⇒ 1/Rₚ = 1/R₁ + 1/R₂ + 1/R₃.\nNumerical: 1/Rₚ = 1/2 + 1/3 + 1/6 = 6/6 = 1 ⇒ Rₚ = 1 Ω.',
      },
    ],
    important_board: [
      {
        q_hi: 'किसी चालक का प्रतिरोध किन-किन कारकों पर निर्भर करता है? प्रतिरोधकता की परिभाषा व मात्रक लिखिए।',
        q_en: 'On what factors does the resistance of a conductor depend? Define resistivity with its SI unit.',
        a_hi: 'प्रतिरोध (R) निर्भर करता है: (1) चालक की लंबाई (R ∝ l), (2) अनुप्रस्थ काट क्षेत्रफल (R ∝ 1/A), (3) पदार्थ की प्रकृति पर, (4) तापमान पर। सूत्र: R = ρl/A। प्रतिरोधकता (ρ) पदार्थ का अभिलाक्षणिक गुण है जिसका SI मात्रक ओम-मीटर (Ω·m) है।',
        a_en: 'Resistance depends on length (R ∝ l), area of cross-section (R ∝ 1/A), nature of material, and temperature: R = ρl/A. SI unit of resistivity ρ is Ω·m.',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से कौन-सा पद विद्युत परिपथ में विद्युत शक्ति को निरूपित नहीं करता?',
        q_en: 'Which of the following terms does NOT represent electrical power in a circuit?',
        options_hi: ['I²R', 'IR²', 'VI', 'V²/R'],
        options_en: ['I²R', 'IR²', 'VI', 'V²/R'],
        correct: 'B',
        exp_hi: 'विद्युत शक्ति के सही सूत्र P = VI = I²R = V²/R हैं; IR² शक्ति का सूत्र नहीं है।',
        exp_en: 'Power is P = VI = I²R = V²/R, not IR².',
      },
      {
        q_hi: '1 किलोवाट-घंटा (1 kWh) कितने जूल के बराबर होता है?',
        q_en: '1 kilowatt-hour (1 kWh) is equal to how many joules?',
        options_hi: ['3.6 × 10⁴ J', '3.6 × 10⁵ J', '3.6 × 10⁶ J', '3.6 × 10⁷ J'],
        options_en: ['3.6 × 10⁴ J', '3.6 × 10⁵ J', '3.6 × 10⁶ J', '3.6 × 10⁷ J'],
        correct: 'C',
        exp_hi: '1 kWh = 1000 W × 3600 s = 3.6 × 10⁶ J।',
        exp_en: '1 kWh = 1000 J/s × 3600 s = 3.6 × 10⁶ J.',
      },
      {
        q_hi: 'विद्युत प्रतिरोधकता (Resistivity) का SI मात्रक क्या है?',
        q_en: 'What is the SI unit of electrical resistivity?',
        options_hi: ['ओम (Ω)', 'ओम-मीटर (Ω·m)', 'वोल्ट/मीटर', 'वाट'],
        options_en: ['Ohm (Ω)', 'Ohm-metre (Ω·m)', 'Volt/metre', 'Watt'],
        correct: 'B',
        exp_hi: 'ρ = RA / l ⇒ मात्रक Ω × m² / m = Ω·m।',
        exp_en: 'From ρ = RA/l, the SI unit of resistivity is Ω·m.',
      },
      {
        q_hi: '220 V पर 100 W के बल्ब को 110 V पर चलाने पर व्यय शक्ति कितनी होगी?',
        q_en: 'An electric bulb rated 220 V, 100 W is operated on 110 V. The power consumed will be:',
        options_hi: ['100 W', '75 W', '50 W', '25 W'],
        options_en: ['100 W', '75 W', '50 W', '25 W'],
        correct: 'D',
        exp_hi: 'R = V²/P = 220²/100 = 484 Ω; नई शक्ति P\' = 110² / 484 = 25 W।',
        exp_en: 'Resistance R = 484 Ω; at 110 V, power P = 110²/484 = 25 W.',
      },
    ],
    summary_hi: 'I=Q/t, V=W/Q, ओम का नियम (V=IR), R=ρl/A, श्रेणी व पार्श्व संयोजन, जूल तापन (H=I²Rt), शक्ति (P=VI) तथा 1 kWh = 3.6×10⁶ J।',
    summary_en: 'Current, voltage, Ohm’s law, resistivity, series/parallel resistors, Joule’s heating law, power, and 1 kWh = 3.6×10⁶ J.',
  },
  {
    subject_id: 'science',
    chapter_number: 12,
    notes_hi:
      '1. चुंबकीय क्षेत्र व क्षेत्र रेखाएँ:\nचुंबकीय क्षेत्र रेखाएँ बाहर उत्तरी ध्रुव (N) से दक्षिणी ध्रुव (S) तथा भीतर S से N की ओर बंद वक्र बनाती हैं। दो क्षेत्र रेखाएँ कभी एक-दूसरे को प्रतिच्छेद नहीं करतीं।\n\n2. धारावाही चालक के कारण चुंबकीय क्षेत्र:\n• दक्षिण-हस्त अंगुष्ठ नियम (मैक्सवेल): अंगूठा धारा की दिशा में हो, तो मुड़ी अँगुलियाँ चुंबकीय क्षेत्र रेखाओं की दिशा दर्शाती हैं।\n• परिनालिका (Solenoid): भीतर एकसमान चुंबकीय क्षेत्र बनता है; नर्म लोहे का क्रोड रखने पर विद्युत चुंबक बनता है।\n\n3. चुंबकीय क्षेत्र में धारावाही चालक पर बल:\n• फ्लेमिंग का वामहस्त नियम: बाएँ हाथ के अंगूठे, तर्जनी व मध्यमा को परस्पर लंबवत रखने पर तर्जनी = चुंबकीय क्षेत्र (B), मध्यमा = धारा (I), अंगूठा = बल/गति (F)।\n\n4. घरेलू विद्युत परिपथ:\n• विद्युन्मय तार (लाल — Live), उदासीन तार (काला — Neutral), भूसंपर्क तार (हरा — Earth, झटके से सुरक्षा हेतु)।\n• भारत में घरेलू AC आपूर्ति: 220 V एवं आवृत्ति 50 Hz। लघुपथन (Short-circuit) व अतिभारण (Overloading) से बचाव हेतु फ्यूज/MCB उपयोग होते हैं।',
    notes_en:
      '1. Magnetic Field & Field Lines:\nClosed curves emerging from North pole and merging at South pole outside the magnet. Two magnetic field lines never intersect.\n\n2. Magnetic Field due to Current:\n• Right-Hand Thumb Rule: Thumb along current → curled fingers show magnetic field direction.\n• Solenoid: Uniform magnetic field inside; soft iron core inside creates an electromagnet.\n\n3. Force on Current-Carrying Conductor:\n• Fleming’s Left-Hand Rule: Forefinger = Field (B), Middle finger = Current (I), Thumb = Force/Motion (F).\n\n4. Domestic Electric Circuits:\n• Live wire (red), Neutral wire (black), Earth wire (green — prevents electric shock on metallic appliances).\n• Domestic AC in India: 220 V, 50 Hz. Electric fuse/MCB protects against short-circuiting and overloading.',
    definitions_hi:
      '• चुंबकीय क्षेत्र रेखाएँ: वे काल्पनिक बंद वक्र जो किसी बिंदु पर चुंबकीय क्षेत्र की दिशा दर्शाते हैं।\n• परिनालिका (Solenoid): पास-पास लिपटे विद्युतरोधी ताँबे के तार की बेलनाकार कुंडली।\n• विद्युत चुंबक: परिनालिका के भीतर नर्म लोहे का क्रोड रखकर धारा प्रवाहित करने से बना अस्थायी प्रबल चुंबक।\n• अतिभारण (Overloading): एक ही सॉकेट में कई उच्च शक्ति के उपकरण जोड़ने से धारा का सुरक्षित सीमा से अधिक हो जाना।\n• लघुपथन (Short-circuit): विद्युन्मय व उदासीन तारों के सीधे संपर्क में आने से प्रतिरोध शून्य होकर अत्यधिक धारा बहना।',
    definitions_en:
      '• Magnetic Field Lines: Closed loops showing magnetic field direction.\n• Solenoid: Cylindrical coil of many circular turns of insulated copper wire.\n• Electromagnet: Temporary strong magnet formed by placing a soft iron core inside a current-carrying solenoid.\n• Overloading: Drawing current beyond safe circuit rating by connecting too many appliances.\n• Short-circuiting: Direct contact of live and neutral wires causing sudden massive current surge.',
    short_2m: [
      {
        q_hi: 'दो चुंबकीय क्षेत्र रेखाएँ एक-दूसरे को प्रतिच्छेद क्यों नहीं करतीं? (2 अंक)',
        q_en: 'Why do two magnetic field lines never intersect each other? (2 Marks)',
        a_hi: 'यदि दो चुंबकीय क्षेत्र रेखाएँ किसी बिंदु पर प्रतिच्छेद करें, तो उस बिंदु पर दिक्सूची की सुई दो अलग-अलग दिशाओं की ओर संकेत करेगी, जो असंभव है।',
        a_en: 'If they intersected, a compass needle placed at the intersection point would point in two directions simultaneously, which is impossible.',
      },
      {
        q_hi: 'घरेलू परिपथों में भूसंपर्क (Earth) तार का क्या कार्य है? (2 अंक)',
        q_en: 'What is the function of an earth wire in domestic circuits? (2 Marks)',
        a_hi: 'धात्विक आवरण वाले उपकरणों (प्रेस, फ्रिज) में धारा का क्षरण होने पर भूसंपर्क तार धारा को अल्प-प्रतिरोध मार्ग से पृथ्वी में भेज देता है और उपयोगकर्ता को तीव्र विद्युत आघात से बचाता है।',
        a_en: 'It provides a low-resistance path to the ground if current leaks to the metallic body of an appliance, protecting the user from severe electric shock.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'फ्लेमिंग का वामहस्त नियम लिखिए तथा दक्षिण-हस्त अंगुष्ठ नियम समझाइए। (3 अंक)',
        q_en: 'State Fleming’s Left-Hand Rule and the Right-Hand Thumb Rule. (3 Marks)',
        a_hi: '1. फ्लेमिंग का वामहस्त नियम: बाएँ हाथ की तर्जनी, मध्यमा व अंगूठे को परस्पर लंबवत फैलाने पर यदि तर्जनी चुंबकीय क्षेत्र की दिशा और मध्यमा विद्युत धारा की दिशा दर्शाए, तो अंगूठा चालक पर लगने वाले बल (गति) की दिशा दर्शाता है।\n2. दक्षिण-हस्त अंगुष्ठ नियम: दाएँ हाथ में धारावाही चालक को ऐसे पकड़ें कि अंगूठा धारा की दिशा में हो, तो मुड़ी अँगुलियाँ चुंबकीय क्षेत्र रेखाओं की दिशा बताती हैं।',
        a_en: '1. Fleming’s Left-Hand Rule: Stretch thumb, forefinger, and middle finger mutually perpendicular — Forefinger = Magnetic Field, Middle finger = Current, Thumb = Force/Motion.\n2. Right-Hand Thumb Rule: Hold conductor with right thumb along current; curled fingers indicate magnetic field lines.',
      },
    ],
    long_5m: [
      {
        q_hi: 'घरेलू विद्युत परिपथ की संरचना समझाइए तथा अतिभारण (Overloading), लघुपथन (Short-circuit) व विद्युत फ्यूज की सुरक्षा भूमिका लिखिए। (5 अंक)',
        q_en: 'Describe domestic electric circuits and explain Overloading, Short-circuiting, and the safety role of an electric fuse. (5 Marks)',
        a_hi: 'घरेलू परिपथ में तीन तार आते हैं — लाल (विद्युन्मय/Live), काला (उदासीन/Neutral) जिनके बीच 220 V, 50 Hz विभवांतर होता है, तथा हरा (भूसंपर्क/Earth)। घर में दो पृथक परिपथ होते हैं: 15 A (गीजर, कूलर) तथा 5 A (बल्ब, पंखे) और सभी उपकरण पार्श्वक्रम में जुड़े होते हैं।\n\n• अतिभारण: एक ही सॉकेट में कई उच्च शक्ति उपकरण चलाने या वोल्टता वृद्धि से अत्यधिक धारा बहना।\n• लघुपथन: विद्युतरोधन खराब होने से लाइव और न्यूट्रल तार का सीधे जुड़ जाना जिससे आग लग सकती है।\n• विद्युत फ्यूज: कम गलनांक वाले मिश्रधातु का पतला तार जो लाइव तार के श्रेणीक्रम में जुड़ा होता है; अत्यधिक धारा बहते ही जूल तापन से पिघलकर परिपथ तोड़ देता है।',
        a_en: 'Domestic supply has Live (red), Neutral (black) at 220 V, 50 Hz, and Earth (green) wires, split into 15 A (heavy appliances) and 5 A (lights/fans) parallel circuits.\n• Overloading: Exceeding safe current limit by connecting too many appliances.\n• Short-circuiting: Direct live-neutral contact causing massive surge.\n• Electric Fuse: Low-melting-point wire connected in series with the live wire that melts via Joule heating during surge, breaking the circuit safely.',
      },
    ],
    important_board: [
      {
        q_hi: 'प्रत्यावर्ती धारा (AC) तथा दिष्ट धारा (DC) में तीन अंतर लिखिए। भारत में AC की आवृत्ति कितनी होती है?',
        q_en: 'Write three differences between AC and DC. What is the frequency of AC in India?',
        a_hi: '1. दिष्ट धारा (DC) सदैव एक ही दिशा में प्रवाहित होती है (बैटरी), जबकि प्रत्यावर्ती धारा (AC) निश्चित समय बाद अपनी दिशा बदलती रहती है।\n2. AC को कम ऊर्जा हानि के साथ दूर स्थानों तक भेजा जा सकता है।\n3. भारत में घरेलू AC की आवृत्ति 50 Hz होती है (प्रत्येक सेकंड 100 बार दिशा बदलती है)।',
        a_en: '1. DC flows unidirectionally (cells/batteries); AC reverses direction periodically.\n2. AC can be transmitted over long distances with minimal power loss.\n3. In India, domestic AC frequency is 50 Hz (reverses direction 100 times per second).',
      },
    ],
    mcqs: [
      {
        q_hi: 'किसी लंबी सीधी धारावाही परिनालिका के भीतर चुंबकीय क्षेत्र कैसा होता है?',
        q_en: 'The magnetic field inside a long straight solenoid carrying current:',
        options_hi: ['शून्य होता है', 'सिरों की ओर घटता है', 'सिरों की ओर बढ़ता है', 'सभी बिंदुओं पर समान होता है'],
        options_en: ['Is zero', 'Decreases towards ends', 'Increases towards ends', 'Is the same at all points'],
        correct: 'D',
        exp_hi: 'परिनालिका के भीतर क्षेत्र रेखाएँ समांतर व समदूरस्थ होती हैं, अतः चुंबकीय क्षेत्र एकसमान होता है।',
        exp_en: 'Field lines inside a solenoid are parallel and equidistant, indicating a uniform magnetic field.',
      },
      {
        q_hi: 'लघुपथन (Short-circuit) के समय परिपथ में विद्युत धारा का मान:',
        q_en: 'At the time of short-circuit, the current in the circuit:',
        options_hi: ['बहुत कम हो जाता है', 'परिवर्तित नहीं होता', 'बहुत अधिक बढ़ जाता है', 'निरंतर घटता है'],
        options_en: ['Reduces substantially', 'Does not change', 'Increases heavily', 'Continuously decreases'],
        correct: 'C',
        exp_hi: 'प्रतिरोध अचानक लगभग शून्य हो जाने से धारा अत्यधिक बढ़ जाती है।',
        exp_en: 'Resistance drops almost to zero, causing current to increase heavily.',
      },
      {
        q_hi: 'भारत में घरेलू प्रत्यावर्ती धारा (AC) की आवृत्ति कितनी होती है?',
        q_en: 'What is the frequency of domestic AC supply in India?',
        options_hi: ['25 Hz', '50 Hz', '60 Hz', '100 Hz'],
        options_en: ['25 Hz', '50 Hz', '60 Hz', '100 Hz'],
        correct: 'B',
        exp_hi: 'भारत में मानक घरेलू AC आपूर्ति 220 V एवं 50 Hz होती है।',
        exp_en: 'Standard domestic AC in India is 220 V at 50 Hz.',
      },
      {
        q_hi: 'घरेलू परिपथ में भूसंपर्क तार (Earth wire) पर किस रंग का विद्युतरोधी आवरण होता है?',
        q_en: 'What is the standard insulation colour of the earth wire?',
        options_hi: ['लाल', 'काला', 'हरा', 'नीला'],
        options_en: ['Red', 'Black', 'Green', 'Blue'],
        correct: 'C',
        exp_hi: 'भूसंपर्क तार (Earth wire) हरा, विद्युन्मय तार लाल तथा उदासीन तार काला होता है।',
        exp_en: 'Earth wire has green insulation (Live = Red, Neutral = Black).',
      },
    ],
    summary_hi: 'चुंबकीय क्षेत्र रेखाएँ, दक्षिण-हस्त अंगुष्ठ नियम, परिनालिका, फ्लेमिंग वामहस्त नियम, AC/DC तथा घरेलू परिपथ सुरक्षा (फ्यूज व अर्थिंग)।',
    summary_en: 'Magnetic field lines, Right-Hand Thumb Rule, solenoid, Fleming’s Left-Hand Rule, AC/DC, and domestic circuit safety.',
  },
  {
    subject_id: 'science',
    chapter_number: 13,
    notes_hi:
      '1. पारितंत्र (Ecosystem) के घटक:\n• जैव घटक (Biotic): उत्पादक (हरे पौधे), उपभोक्ता (शाकाहारी, मांसाहारी, सर्वाहारी) एवं अपघटक (जीवाणु व कवक)।\n• अजैव घटक (Abiotic): ताप, वर्षा, वायु, मृदा, खनिज।\n\n2. आहार शृंखला, पोषी स्तर व 10% नियम:\n• हरे पौधे सूर्य ऊर्जा का लगभग 1% भोजन में बदलते हैं।\n• लिंडमान का 10% नियम: एक पोषी स्तर से अगले पोषी स्तर में केवल 10% ऊर्जा स्थानांतरित होती है; ऊर्जा का प्रवाह सदैव एकदिशीय होता है।\n• जैव आवर्धन (Biological Magnification): हानिकारक रसायनों (जैसे DDT) की सांद्रता प्रत्येक उच्च पोषी स्तर में बढ़ती जाती है (मनुष्य में सर्वाधिक)।\n\n3. ओजोन परत (O₃) व कचरा प्रबंधन:\n• समताप मंडल में ओजोन परत सूर्य की हानिकारक पराबैंगनी (UV) किरणों (त्वचा कैंसर का कारण) से रक्षा करती है। क्लोरोफ्लोरोकार्बन (CFC) ओजोन क्षय का मुख्य कारण है।\n• जैव निम्नीकरणीय कचरा (सब्जी छिलके, कागज) बनाम अजैव निम्नीकरणीय (प्लास्टिक, काँच)।',
    notes_en:
      '1. Ecosystem Components:\n• Biotic: Producers (green plants), Consumers (herbivores, carnivores, omnivores), Decomposers (bacteria, fungi).\n• Abiotic: Temperature, rainfall, air, soil, minerals.\n\n2. Food Chain, Trophic Levels & 10% Law:\n• Green plants capture ~1% of solar energy.\n• 10% Law: Only 10% of energy passes from one trophic level to the next; energy flow is unidirectional.\n• Biological Magnification: Progressive accumulation of non-biodegradable toxins (like pesticides) along trophic levels, peaking in humans.\n\n3. Ozone Layer & Waste Management:\n• Ozone (O₃) shields Earth from harmful UV radiation (which causes skin cancer). CFCs deplete ozone.\n• Biodegradable wastes (peels, paper) vs Non-biodegradable wastes (plastics, glass).',
    definitions_hi:
      '• पारितंत्र (Ecosystem): किसी क्षेत्र के सभी जीव (जैव) व भौतिक पर्यावरण (अजैव) की परस्पर अन्योन्यक्रिया से बना तंत्र।\n• आहार शृंखला: जीवों की क्रमबद्ध शृंखला जिसमें एक जीव दूसरे को भोजन के रूप में ग्रहण कर ऊर्जा स्थानांतरित करता है।\n• 10% ऊर्जा नियम: एक पोषी स्तर से अगले पोषी स्तर में केवल 10% ऊर्जा ही आगे पहुँचती है।\n• जैव आवर्धन: आहार शृंखला के प्रत्येक अगले पोषी स्तर पर हानिकारक अजैव निम्नीकरणीय रसायनों की सांद्रता में वृद्धि।\n• अपघटक (Decomposers): मृत जीवों के जटिल कार्बनिक पदार्थों को सरल अकार्बनिक पदार्थों में तोड़ने वाले सूक्ष्मजीव।',
    definitions_en:
      '• Ecosystem: Self-sustaining unit of interacting biotic organisms and abiotic environment.\n• Food Chain: Sequence of organisms through which food energy flows.\n• 10% Law: Only 10% of available energy transfers to the next trophic level.\n• Biological Magnification: Increase in concentration of harmful non-biodegradable chemicals at higher trophic levels.\n• Decomposers: Microorganisms breaking down dead organic matter into simple inorganic nutrients.',
    short_2m: [
      {
        q_hi: 'पारितंत्र में अपघटकों (Decomposers) की क्या भूमिका है? (2 अंक)',
        q_en: 'What is the role of decomposers in an ecosystem? (2 Marks)',
        a_hi: '1. अपघटक (जीवाणु व कवक) मृत पौधों व जंतुओं के अवशेषों का अपघटन कर पर्यावरण को स्वच्छ रखते हैं।\n2. वे जटिल कार्बनिक पदार्थों को सरल पोषक तत्वों में बदलकर मिट्टी की उर्वरता पुनः लौटाते हैं।',
        a_en: '1. Decomposers break down dead remains and clean the environment.\n2. They recycle essential inorganic nutrients back into the soil for plants.',
      },
      {
        q_hi: 'ओजोन (O₃) क्या है तथा यह पारितंत्र को कैसे प्रभावित करती है? (2 अंक)',
        q_en: 'What is ozone and how does it affect any ecosystem? (2 Marks)',
        a_hi: 'ओजोन ऑक्सीजन के तीन परमाणुओं (O₃) से बना अणु है। ऊपरी वायुमंडल में यह सूर्य की घातक पराबैंगनी (UV) किरणों को अवशोषित कर पृथ्वी के जीवों को त्वचा कैंसर व मोतियाबिंद से बचाती है।',
        a_en: 'Ozone (O₃) is a molecule of three oxygen atoms. In the upper atmosphere, it absorbs harmful UV radiation, protecting organisms from skin cancer and cataracts.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'जैव निम्नीकरणीय तथा अजैव निम्नीकरणीय पदार्थों में अंतर उदाहरण सहित लिखिए। (3 अंक)',
        q_en: 'Differentiate between biodegradable and non-biodegradable substances with examples. (3 Marks)',
        a_hi: '1. जैव निम्नीकरणीय: वे पदार्थ जो सूक्ष्मजीवों के एंजाइमों द्वारा सरल हानिरहित पदार्थों में अपघटित हो जाते हैं (जैसे फलों-सब्जियों के छिलके, कागज, सूती कपड़ा)।\n2. अजैव निम्नीकरणीय: वे पदार्थ जिनका सूक्ष्मजीवों द्वारा अपघटन नहीं होता और जो लंबे समय तक प्रदूषण फैलाते हैं (जैसे प्लास्टिक, पॉलीथिन, DDT, काँच)।',
        a_en: '1. Biodegradable: Broken down naturally by microbial enzymes into harmless substances (peels, paper, cotton).\n2. Non-biodegradable: Cannot be decomposed by microbes and persist causing pollution (plastics, DDT, glass).',
      },
    ],
    long_5m: [
      {
        q_hi: 'आहार शृंखला में ऊर्जा प्रवाह के 10% नियम को उदाहरण सहित समझाइए तथा जैव आवर्धन पर टिप्पणी लिखिए। (5 अंक)',
        q_en: 'Explain the 10% law of energy flow in a food chain with a numerical example and write a note on biological magnification. (5 Marks)',
        a_hi: 'ऊर्जा प्रवाह का 10% नियम:\nसूर्य से प्राप्त ऊर्जा का लगभग 1% भाग हरे पौधे भोजन में संचित करते हैं। इसके बाद प्रत्येक पोषी स्तर पर 90% ऊर्जा जीव की जैविक क्रियाओं व ऊष्मा में व्यय हो जाती है और केवल 10% ऊर्जा अगले पोषी स्तर में जाती है। यही कारण है कि आहार शृंखला में सामान्यतः 3 या 4 ही पोषी स्तर होते हैं।\n\nउदाहरण: घास (10,000 J) → हिरण (1,000 J) → शेर (100 J)।\n\nजैव आवर्धन (Biological Magnification):\nफसलों को कीटों से बचाने हेतु छिड़के गए अजैव निम्नीकरणीय कीटनाशक मिट्टी व जल से पौधों में प्रवेश करते हैं। चूँकि इनका अपघटन नहीं होता, प्रत्येक अगले पोषी स्तर में इनकी सांद्रता बढ़ती जाती है। आहार शृंखला के शीर्ष पर होने के कारण मनुष्य के शरीर में इन रसायनों की मात्रा सर्वाधिक संचित होती है।',
        a_en: '10% Law of Energy Transfer:\nProducers capture ~1% of solar energy. At each trophic transfer, 90% is lost as heat/metabolic work and only 10% reaches the next level, limiting food chains to 3–4 levels.\nExample: Grass (10,000 J) → Deer (1,000 J) → Lion (100 J).\n\nBiological Magnification:\nNon-biodegradable pesticides enter crops from soil/water and accumulate progressively at each higher trophic level, reaching maximum concentration in humans at the top.',
      },
    ],
    important_board: [
      {
        q_hi: 'ओजोन परत के क्षय का मुख्य कारण क्या है? कचरा निपटान की समस्या कम करने के तीन व्यावहारिक उपाय लिखिए।',
        q_en: 'What is the main cause of ozone depletion? Suggest three practical ways to reduce waste disposal problems.',
        a_hi: 'ओजोन क्षय का मुख्य कारण रेफ्रिजरेटर व अग्निशामक में प्रयुक्त क्लोरोफ्लोरोकार्बन (CFC) रसायन हैं (1987 के मॉन्ट्रियल प्रोटोकॉल द्वारा नियंत्रित)।\nकचरा कम करने के उपाय: (1) गीले व सूखे कचरे का पृथक्करण व कंपोस्ट बनाना, (2) प्लास्टिक के बजाय कपड़े के थैले का उपयोग, (3) 3R सिद्धांत — Reduce, Reuse, Recycle।',
        a_en: 'Main cause: Chlorofluorocarbons (CFCs) from refrigerants/aerosols.\nMeasures: (1) Segregate biodegradable and non-biodegradable waste for composting, (2) Avoid single-use plastics, (3) Follow Reduce, Reuse, Recycle (3Rs).',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से कौन एक सही आहार शृंखला का निर्माण करते हैं?',
        q_en: 'Which of the following constitute a valid food chain?',
        options_hi: ['घास, गेहूँ तथा आम', 'घास, बकरी तथा मानव', 'बकरी, गाय तथा हाथी', 'घास, मछली तथा बकरी'],
        options_en: ['Grass, wheat and mango', 'Grass, goat and human', 'Goat, cow and elephant', 'Grass, fish and goat'],
        correct: 'B',
        exp_hi: 'घास (उत्पादक) → बकरी (प्राथमिक उपभोक्ता) → मानव (द्वितीयक उपभोक्ता) एक सही आहार शृंखला है।',
        exp_en: 'Grass (producer) → Goat (herbivore) → Human (omnivore) forms a valid food chain.',
      },
      {
        q_hi: 'एक पोषी स्तर से अगले पोषी स्तर में लगभग कितनी प्रतिशत ऊर्जा स्थानांतरित होती है?',
        q_en: 'Approximately what percentage of energy transfers from one trophic level to the next?',
        options_hi: ['1%', '10%', '50%', '90%'],
        options_en: ['1%', '10%', '50%', '90%'],
        correct: 'B',
        exp_hi: 'लिंडमान के 10% नियम के अनुसार केवल 10% ऊर्जा अगले पोषी स्तर में जाती है।',
        exp_en: 'According to the 10% law, only 10% of energy moves to the next trophic level.',
      },
      {
        q_hi: 'ओजोन परत के अपक्षय (Depletion) के लिए मुख्य रूप से कौन-सा रसायन उत्तरदायी है?',
        q_en: 'Which chemical is primarily responsible for depletion of the ozone layer?',
        options_hi: ['ऑक्सीजन', 'नाइट्रोजन', 'क्लोरोफ्लोरोकार्बन (CFC)', 'जलवाष्प'],
        options_en: ['Oxygen', 'Nitrogen', 'Chlorofluorocarbons (CFCs)', 'Water vapour'],
        correct: 'C',
        exp_hi: 'CFC रसायन समताप मंडल में ओजोन (O₃) अणुओं को तोड़ते हैं।',
        exp_en: 'CFCs break down stratospheric ozone molecules.',
      },
      {
        q_hi: 'किसी पारितंत्र में ऊर्जा का प्रवाह कैसा होता है?',
        q_en: 'The flow of energy in an ecosystem is always:',
        options_hi: ['एकदिशीय (Unidirectional)', 'द्विदिशीय', 'चक्रीय', 'अनिश्चित'],
        options_en: ['Unidirectional', 'Bidirectional', 'Cyclic', 'Random'],
        correct: 'A',
        exp_hi: 'ऊर्जा उत्पादक से उपभोक्ता की ओर सदैव एक ही दिशा में प्रवाहित होती है, वापस सूर्य में नहीं लौटती।',
        exp_en: 'Energy flows unidirectionally from producers to consumers and never reverts back.',
      },
    ],
    summary_hi: 'पारितंत्र के जैव-अजैव घटक, आहार शृंखला व 10% नियम, जैव आवर्धन, ओजोन परत (O₃ व CFC) तथा जैव/अजैव निम्नीकरणीय कचरा प्रबंधन।',
    summary_en: 'Ecosystem components, food chains & 10% energy law, biological magnification, ozone layer & CFCs, and waste management.',
  },
];
