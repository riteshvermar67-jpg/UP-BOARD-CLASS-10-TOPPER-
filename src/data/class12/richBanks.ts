import type { Class12SubjectId } from './types.ts';

export interface RichChapterSeed {
  subject_id: Class12SubjectId;
  chapter_number: number;
  note_hi: string;
  note_en: string;
  qa_q_hi: string;
  qa_q_en: string;
  qa_a_hi: string;
  qa_a_en: string;
  mcqs: Array<{
    q_hi: string;
    q_en: string;
    options_hi: [string, string, string, string];
    options_en: [string, string, string, string];
    correct: 'A' | 'B' | 'C' | 'D';
    exp_hi: string;
    exp_en: string;
  }>;
}

/**
 * High-priority UP Board Class 12 chapter banks (Chapter 1 of every subject + key board chapters).
 * Paired with syllabus metadata in seedBuilder.ts so all 74 chapters receive complete notes, Q&A,
 * MCQs, book sections, and 2022-2026 PYQs.
 */
export const CLASS12_RICH_CHAPTER_SEEDS: RichChapterSeed[] = [
  // ================= HINDI =================
  {
    subject_id: 'hindi',
    chapter_number: 1,
    note_hi:
      '• लेखक परिचय: डॉ. वासुदेवशरण अग्रवाल (जन्म: 1904, मृत्यु: 1967) भारतीय संस्कृति और पुरातत्व के प्रकांड विद्वान थे।\n• राष्ट्र के तीन प्रमुख अंग:\n  1. भूमि (मातृभूमि): भौतिक स्वरूप, नदियाँ, पर्वत, वन और प्राकृतिक संसाधन।\n  2. जन (निवासी): भूमि पर रहने वाले लोग — "माता भूमिः पुत्रोऽहं पृथिव्याः"।\n  3. संस्कृति: ज्ञान, कला, साहित्य, आचार-विचार और जीवन-मूल्यों की समष्टि।\n• मुख्य संदेश: इन तीनों के समन्वय से ही एक समृद्ध और सशक्त राष्ट्र का निर्माण होता है।',
    note_en:
      '• Author: Dr. Vasudevsharan Agrawal (1904–1967), renowned scholar of Indian culture and archaeology.\n• Three essential pillars of a nation:\n  1. Land (Bhumi): Rivers, mountains, forests, and natural resources.\n  2. People (Jan): Citizens who cherish the land — "Mata Bhumih Putroham Prithivyah".\n  3. Culture (Sanskriti): Knowledge, literature, art, and moral values.\n• Core message: Harmony of land, people, and culture builds a strong nation.',
    qa_q_hi: 'डॉ. वासुदेवशरण अग्रवाल के अनुसार राष्ट्र के तीन प्रमुख अंग कौन-से हैं? विस्तार से स्पष्ट कीजिए।',
    qa_q_en: 'According to Dr. Vasudevsharan Agrawal, what are the three main elements of a nation?',
    qa_a_hi:
      'डॉ. वासुदेवशरण अग्रवाल के अनुसार राष्ट्र तीन प्रमुख अंगों से बनता है: (1) भूमि — जिस धरती पर हम निवास करते हैं और जो हमें संसाधन देती है; (2) जन — वह समाज जो भूमि को माता मानकर उसकी रक्षा और विकास करता है; तथा (3) संस्कृति — जन का जीवन-दर्शन, कला, ज्ञान और साहित्य। यदि इन तीनों में से एक का भी अभाव हो जाए तो राष्ट्र की संकल्पना अधूरी रह जाती है।',
    qa_a_en:
      'According to Dr. Agrawal, a nation rests on three pillars: (1) Land (Bhumi) providing resources and shelter, (2) People (Jan) who nurture and protect the land with devotion, and (3) Culture (Sanskriti) representing the collective thought, art, and values of the people. Without any one of these, the concept of a nation remains incomplete.',
    mcqs: [
      {
        q_hi: '"राष्ट्र का स्वरूप" निबंध के लेखक कौन हैं?',
        q_en: 'Who is the author of the essay "Rashtra Ka Swaroop"?',
        options_hi: ['हजारी प्रसाद द्विवेदी', 'वासुदेवशरण अग्रवाल', 'महादेवी वर्मा', 'रामचन्द्र शुक्ल'],
        options_en: ['Hazari Prasad Dwivedi', 'Vasudevsharan Agrawal', 'Mahadevi Verma', 'Ramchandra Shukla'],
        correct: 'B',
        exp_hi: '"राष्ट्र का स्वरूप" निबंध डॉ. वासुदेवशरण अग्रवाल द्वारा रचित है (पृथ्वीपुत्र संग्रह से)।',
        exp_en: '"Rashtra Ka Swaroop" was written by Dr. Vasudevsharan Agrawal.',
      },
      {
        q_hi: 'राष्ट्र का तीसरा प्रमुख अंग किसे माना गया है?',
        q_en: 'Which is considered the third pillar of a nation?',
        options_hi: ['संसद', 'संस्कृति', 'उद्योग', 'व्यापार'],
        options_en: ['Parliament', 'Culture (Sanskriti)', 'Industry', 'Trade'],
        correct: 'B',
        exp_hi: 'भूमि, जन और संस्कृति — संस्कृति को राष्ट्र का तीसरा प्रमुख अंग बताया गया है।',
        exp_en: 'Land, people, and culture — culture is the third essential pillar.',
      },
      {
        q_hi: '"माता भूमिः पुत्रोऽहं पृथिव्याः" सूत्र किस वेद से लिया गया है?',
        q_en: 'The motto "Mata Bhumih Putroham Prithivyah" comes from which Veda?',
        options_hi: ['ऋग्वेद', 'यजुर्वेद', 'सामवेद', 'अथर्ववेद'],
        options_en: ['Rigveda', 'Yajurveda', 'Samaveda', 'Atharvaveda'],
        correct: 'D',
        exp_hi: 'यह प्रसिद्ध सूत्र अथर्ववेद के पृथ्वी सूक्त से उद्धृत है।',
        exp_en: 'It is taken from the Prithvi Sukta of the Atharvaveda.',
      },
    ],
  },
  // ================= ENGLISH =================
  {
    subject_id: 'english',
    chapter_number: 1,
    note_hi:
      '• लेखक: Alphonse Daudet | पृष्ठभूमि: 1870 के फ्रेंको-प्रशिया युद्ध के बाद Alsace और Lorraine पर जर्मनी का अधिकार।\n• मुख्य पात्र: M. Hamel (फ्रेंच शिक्षक, 40 वर्षों की सेवा) और Franz (छात्र)।\n• मुख्य बिंदु:\n  - बर्लिन से आदेश आया कि अब स्कूलों में फ्रेंच नहीं, केवल जर्मन पढ़ाई जाएगी।\n  - M. Hamel ने कहा: "मातृभाषा ही गुलाम लोगों के लिए उनकी जेल की चाबी होती है।"\n  - ब्लैकबोर्ड पर अंतिम शब्द लिखे गए: "Vive La France!" (फ्रांस अमर रहे)।',
    note_en:
      '• Author: Alphonse Daudet | Context: Franco-Prussian War (1870); Prussia annexed Alsace and Lorraine.\n• Key Characters: M. Hamel (40 years of teaching French) and Franz (young student).\n• Key Points:\n  - Order from Berlin banned French; only German was to be taught.\n  - M. Hamel reminds them: "When a people are enslaved, as long as they hold fast to their language it is as if they had the key to their prison."\n  - Ending message on blackboard: "Vive La France!" (Long Live France!).',
    qa_q_hi: 'M. Hamel ने फ्रेंच भाषा के बारे में अंतिम दिन क्या कहा? पाठ के आधार पर लिखिए।',
    qa_q_en: 'What did M. Hamel say about the French language on the day of the last lesson?',
    qa_a_hi:
      'M. Hamel ने कहा कि फ्रेंच संसार की सबसे सुंदर, स्पष्ट और तार्किक भाषा है। उन्होंने सभी लोगों से इसे कभी न भूलने का आग्रह किया क्योंकि जब कोई राष्ट्र गुलाम होता है, तो अपनी मातृभाषा से जुड़ाव ही उसकी स्वतंत्रता की चाबी होता है।',
    qa_a_en:
      'M. Hamel called French the most beautiful, clearest, and most logical language in the world. He urged everyone to guard it among themselves because holding fast to one’s mother tongue acts like the key to freedom from enslavement.',
    mcqs: [
      {
        q_hi: 'Who is the author of "The Last Lesson"?',
        q_en: 'Who is the author of "The Last Lesson"?',
        options_hi: ['Anees Jung', 'Alphonse Daudet', 'William Douglas', 'Louis Fischer'],
        options_en: ['Anees Jung', 'Alphonse Daudet', 'William Douglas', 'Louis Fischer'],
        correct: 'B',
        exp_hi: '"The Last Lesson" was written by French novelist Alphonse Daudet.',
        exp_en: '"The Last Lesson" was written by French novelist Alphonse Daudet.',
      },
      {
        q_hi: 'M. Hamel had been teaching in the school for how many years?',
        q_en: 'For how many years had M. Hamel taught in the school?',
        options_hi: ['20 years', '30 years', '40 years', '25 years'],
        options_en: ['20 years', '30 years', '40 years', '25 years'],
        correct: 'C',
        exp_hi: 'M. Hamel had faithfully served the school for forty years.',
        exp_en: 'M. Hamel had faithfully served the school for forty years.',
      },
      {
        q_hi: 'What did M. Hamel write on the blackboard at the end?',
        q_en: 'What did M. Hamel write on the blackboard at the end?',
        options_hi: ['Goodbye France', 'Vive La France!', 'Learn German', 'Long Live School'],
        options_en: ['Goodbye France', 'Vive La France!', 'Learn German', 'Long Live School'],
        correct: 'B',
        exp_hi: 'Overcome with emotion, he wrote "Vive La France!" in large letters.',
        exp_en: 'Overcome with emotion, he wrote "Vive La France!" in large letters.',
      },
    ],
  },
  // ================= PHYSICS =================
  {
    subject_id: 'physics',
    chapter_number: 1,
    note_hi:
      '• आवेश का क्वाण्टमीकरण: q = ±ne (जहाँ e = 1.6 × 10⁻¹⁹ C)\n• कूलॉम का नियम: F = (1 / 4πε₀) · (q₁q₂ / r²), जहाँ 1/4πε₀ = 9 × 10⁹ N·m²/C²\n• ε₀ का मान: 8.85 × 10⁻¹² C²/(N·m²)\n• वैद्युत क्षेत्र की तीव्रता: E = F / q₀ (मात्रक: N/C या V/m)\n• वैद्युत द्विध्रुव आघूर्ण: p = q × 2l (सदिश राशि, दिशा ऋण से धन आवेश की ओर)\n  - अक्षीय स्थिति में: E = (1/4πε₀) · (2p / r³)\n  - निरक्षीय स्थिति में: E = (1/4πε₀) · (p / r³)\n• गॉस की प्रमेय: Φ = ∮ E·dA = q_in / ε₀',
    note_en:
      '• Quantization of Charge: q = ±ne (e = 1.6 × 10⁻¹⁹ C)\n• Coulomb’s Law: F = (1 / 4πε₀) · (q₁q₂ / r²), where 1/4πε₀ = 9 × 10⁹ N·m²/C²\n• Permittivity of free space: ε₀ = 8.85 × 10⁻¹² C²/(N·m²)\n• Electric Field Intensity: E = F / q₀ (Unit: N/C or V/m)\n• Electric Dipole Moment: p = q × 2l (vector from -q to +q)\n  - Axial line: E = (1/4πε₀) · (2p / r³)\n  - Equatorial line: E = (1/4πε₀) · (p / r³)\n• Gauss’s Theorem: Φ = ∮ E·dA = q_in / ε₀',
    qa_q_hi: 'गॉस की प्रमेय (Gauss’s Theorem) का कथन एवं सूत्र लिखिए। इसका मात्रक भी बताइए।',
    qa_q_en: 'State Gauss’s theorem in electrostatics with its mathematical formula and SI unit of electric flux.',
    qa_a_hi:
      'गॉस की प्रमेय के अनुसार, किसी बंद पृष्ठ (गॉसियन पृष्ठ) से होकर गुजरने वाला कुल वैद्युत फ्लक्स Φ उस पृष्ठ द्वारा परिबद्ध कुल आवेश (q) का 1/ε₀ गुना होता है।\nसूत्र: Φ = ∮ E·dA = q / ε₀\nयहाँ ε₀ निर्वात की वैद्युतशीलता है जिसका मान 8.85 × 10⁻¹² C²/N·m² होता है।\nवैद्युत फ्लक्स का SI मात्रक: N·m²/C (या V·m)।',
    qa_a_en:
      'Gauss’s theorem states that the total electric flux Φ through any closed Gaussian surface equals 1/ε₀ times the net charge q enclosed by that surface.\nFormula: Φ = ∮ E·dA = q / ε₀\nWhere ε₀ = 8.85 × 10⁻¹² C²/N·m².\nSI unit of electric flux: N·m²/C (or V·m).',
    mcqs: [
      {
        q_hi: 'निर्वात की वैद्युतशीलता (ε₀) का मात्रक क्या होता है?',
        q_en: 'What is the SI unit of permittivity of free space (ε₀)?',
        options_hi: ['N·m²/C²', 'C²/(N·m²)', 'N/C', 'J/C'],
        options_en: ['N·m²/C²', 'C²/(N·m²)', 'N/C', 'J/C'],
        correct: 'B',
        exp_hi: 'कूलॉम नियम से ε₀ = q₁q₂ / (4πFr²), इसलिए मात्रक C²/(N·m²) होता है।',
        exp_en: 'From Coulomb’s law, ε₀ = q₁q₂ / (4πFr²), giving unit C²/(N·m²).',
      },
      {
        q_hi: 'वैद्युत फ्लक्स (Electric Flux) का SI मात्रक है:',
        q_en: 'The SI unit of electric flux is:',
        options_hi: ['वेबर (Wb)', 'वोल्ट × मीटर (V·m)', 'कूलॉम/मीटर', 'टेस्ला'],
        options_en: ['Weber (Wb)', 'Volt × meter (V·m)', 'Coulomb/meter', 'Tesla'],
        correct: 'B',
        exp_hi: 'Φ = E·A = (V/m) × m² = V·m (या N·m²/C)।',
        exp_en: 'Φ = E·A = (V/m) × m² = V·m (equivalent to N·m²/C).',
      },
      {
        q_hi: 'अक्षीय और निरक्षीय स्थिति में वैद्युत द्विध्रुव के कारण वैद्युत क्षेत्र का अनुपात है:',
        q_en: 'The ratio of electric field on axial to equatorial line of a short dipole is:',
        options_hi: ['1 : 2', '2 : 1', '1 : 1', '4 : 1'],
        options_en: ['1 : 2', '2 : 1', '1 : 1', '4 : 1'],
        correct: 'B',
        exp_hi: 'E_axial = 2kp/r³ और E_equatorial = kp/r³, इसलिए अनुपात 2 : 1 होता है।',
        exp_en: 'E_axial = 2kp/r³ and E_equatorial = kp/r³, so the ratio is 2 : 1.',
      },
    ],
  },
  // ================= CHEMISTRY =================
  {
    subject_id: 'chemistry',
    chapter_number: 1,
    note_hi:
      '• मोलरता (M): विलेय के मोल / विलयन का आयतन (लीटर में) — ताप पर निर्भर करती है।\n• मोललता (m): विलेय के मोल / विलायक का द्रव्यमान (kg में) — ताप से स्वतंत्र।\n• हेनरी का नियम: p = K_H · x (दाब बढ़ने पर गैस की घुलनशीलता बढ़ती है)।\n• राउल्ट का नियम: p_A = p_A° · x_A\n• चार अणुसंख्य गुणधर्म (Colligative Properties):\n  1. वाष्प दाब का आपेक्षिक अवनमन: (p° − p)/p° = x₂\n  2. क्वथनांक का उन्नयन: ΔT_b = K_b · m\n  3. हिमांक का अवनमन: ΔT_f = K_f · m\n  4. परासरण दाब: π = CRT (या π = iCRT)',
    note_en:
      '• Molarity (M): moles of solute / volume of solution in L (temperature dependent).\n• Molality (m): moles of solute / mass of solvent in kg (temperature independent).\n• Henry’s Law: p = K_H · x.\n• Raoult’s Law: p_A = p_A° · x_A.\n• Four Colligative Properties:\n  1. Relative lowering of vapour pressure: (p° − p)/p° = x₂\n  2. Elevation in boiling point: ΔT_b = K_b · m\n  3. Depression in freezing point: ΔT_f = K_f · m\n  4. Osmotic pressure: π = iCRT',
    qa_q_hi: 'मोलरता एवं मोललता में अंतर स्पष्ट कीजिए। कौन-सी ताप से स्वतंत्र है?',
    qa_q_en: 'Distinguish between Molarity and Molality. Which one is independent of temperature?',
    qa_a_hi:
      'मोलरता (M) 1 लीटर विलयन में घुले विलेय के मोलों की संख्या होती है (मात्रक: mol/L)। चूँकि आयतन ताप बदलने पर बदलता है, इसलिए मोलरता ताप पर निर्भर करती है।\nमोललता (m) 1 किलोग्राम विलायक में घुले विलेय के मोलों की संख्या होती है (मात्रक: mol/kg)। चूँकि द्रव्यमान ताप से नहीं बदलता, इसलिए मोललता ताप से स्वतंत्र रहती है।',
    qa_a_en:
      'Molarity (M) is the number of moles of solute per litre of solution (mol/L); it depends on temperature because volume changes with temperature. Molality (m) is the number of moles of solute per kilogram of solvent (mol/kg); it is independent of temperature because mass does not change with temperature.',
    mcqs: [
      {
        q_hi: 'निम्न में से कौन-सा अणुसंख्य गुणधर्म (Colligative Property) है?',
        q_en: 'Which of the following is a colligative property?',
        options_hi: ['श्यानता', 'पृष्ठ तनाव', 'परासरण दाब', 'प्रकाशिक सक्रियता'],
        options_en: ['Viscosity', 'Surface tension', 'Osmotic pressure', 'Optical activity'],
        correct: 'C',
        exp_hi: 'परासरण दाब (π = CRT) विलेय कणों की संख्या पर निर्भर करता है, अतः यह अणुसंख्य गुणधर्म है।',
        exp_en: 'Osmotic pressure depends only on the number of solute particles.',
      },
      {
        q_hi: 'निम्न में से कौन-सी सांद्रता इकाई ताप से स्वतंत्र होती है?',
        q_en: 'Which concentration unit is independent of temperature?',
        options_hi: ['मोलरता (M)', 'मोललता (m)', 'नॉर्मलता (N)', 'आयतन प्रतिशत'],
        options_en: ['Molarity (M)', 'Molality (m)', 'Normality (N)', 'Volume %'],
        correct: 'B',
        exp_hi: 'मोललता में केवल द्रव्यमान प्रयुक्त होता है जो ताप से अपरिवर्तित रहता है।',
        exp_en: 'Molality involves mass only, which is unaffected by temperature.',
      },
      {
        q_hi: 'शुद्ध जल की मोलरता कितनी होती है?',
        q_en: 'What is the molarity of pure water?',
        options_hi: ['18 M', '55.56 M', '100 M', '1 M'],
        options_en: ['18 M', '55.56 M', '100 M', '1 M'],
        correct: 'B',
        exp_hi: '1000 g जल / 18 g·mol⁻¹ = 55.56 mol/L = 55.56 M।',
        exp_en: '1000 g / 18 g·mol⁻¹ = 55.56 M.',
      },
    ],
  },
  // ================= MATHS =================
  {
    subject_id: 'maths',
    chapter_number: 1,
    note_hi:
      '• संबंध (Relation): समुच्चय A पर संबंध R, A × A का उपसमुच्चय है।\n• तुल्यता संबंध (Equivalence Relation) होने के लिए 3 शर्तें आवश्यक हैं:\n  1. स्वतुल्य (Reflexive): प्रत्येक a ∈ A के लिए (a, a) ∈ R\n  2. सममित (Symmetric): यदि (a, b) ∈ R तो (b, a) ∈ R\n  3. संक्रामक (Transitive): यदि (a, b) ∈ R और (b, c) ∈ R तो (a, c) ∈ R\n• फलन के प्रकार:\n  - एकैकी (One-One / Injective): f(x₁) = f(x₂) ⇒ x₁ = x₂\n  - आच्छादक (Onto / Surjective): परिसर = सहप्रांत (Range = Codomain)\n  - एकैकी-आच्छादक (Bijective): दोनों गुण एक साथ।',
    note_en:
      '• Relation: A relation R on set A is a subset of A × A.\n• Equivalence Relation requires 3 conditions:\n  1. Reflexive: (a, a) ∈ R for every a ∈ A\n  2. Symmetric: (a, b) ∈ R ⇒ (b, a) ∈ R\n  3. Transitive: (a, b) ∈ R and (b, c) ∈ R ⇒ (a, c) ∈ R\n• Types of Functions:\n  - One-One (Injective): f(x₁) = f(x₂) ⇒ x₁ = x₂\n  - Onto (Surjective): Range = Codomain\n  - Bijective: Both injective and surjective.',
    qa_q_hi: 'सिद्ध कीजिए कि पूर्णांकों के समुच्चय Z में संबंध R = {(a, b) : 2, (a − b) को विभाजित करता है} एक तुल्यता संबंध है।',
    qa_q_en: 'Prove that the relation R = {(a, b) : 2 divides (a − b)} on Z is an equivalence relation.',
    qa_a_hi:
      '1. स्वतुल्य: प्रत्येक a ∈ Z के लिए a − a = 0, जो 2 से विभाज्य है ⇒ (a, a) ∈ R।\n2. सममित: यदि 2 | (a − b), तो a − b = 2k ⇒ b − a = −2k, जो 2 से विभाज्य है ⇒ (b, a) ∈ R।\n3. संक्रामक: यदि a − b = 2k और b − c = 2m, तो a − c = 2(k + m), जो 2 से विभाज्य है ⇒ (a, c) ∈ R।\nचूँकि R स्वतुल्य, सममित और संक्रामक तीनों है, अतः यह एक तुल्यता संबंध है।',
    qa_a_en:
      '1. Reflexive: a − a = 0 is divisible by 2 ⇒ (a, a) ∈ R.\n2. Symmetric: If a − b = 2k, then b − a = −2k is divisible by 2 ⇒ (b, a) ∈ R.\n3. Transitive: If a − b = 2k and b − c = 2m, then a − c = 2(k + m) is divisible by 2 ⇒ (a, c) ∈ R.\nHence R is an equivalence relation.',
    mcqs: [
      {
        q_hi: 'यदि f(x) = 3x (R → R) हो, तो f किस प्रकार का फलन है?',
        q_en: 'If f : R → R is defined by f(x) = 3x, then f is:',
        options_hi: ['केवल एकैकी', 'केवल आच्छादक', 'एकैकी एवं आच्छादक', 'न एकैकी न आच्छादक'],
        options_en: ['Only one-one', 'Only onto', 'One-one and onto', 'Neither'],
        correct: 'C',
        exp_hi: 'f(x₁) = f(x₂) ⇒ x₁ = x₂ (एकैकी), और हर y ∈ R के लिए x = y/3 ∈ R (आच्छादक)।',
        exp_en: '3x₁ = 3x₂ ⇒ x₁ = x₂ (injective), and x = y/3 exists for all y ∈ R (surjective).',
      },
      {
        q_hi: 'समुच्चय A = {1, 2, 3} पर कितने स्वतुल्य संबंध बनाए जा सकते हैं? (सामान्य सूत्र)',
        q_en: 'Number of reflexive relations on a set of n elements is:',
        options_hi: ['2^(n²)', '2^(n(n−1))', '2^n', 'n!'],
        options_en: ['2^(n²)', '2^(n(n−1))', '2^n', 'n!'],
        correct: 'B',
        exp_hi: 'n विकर्ण युग्म अनिवार्य होते हैं; शेष n² − n युग्मों के लिए 2^(n(n−1)) विकल्प होते हैं।',
        exp_en: 'All n diagonal pairs are fixed, leaving 2^(n(n−1)) choices.',
      },
      {
        q_hi: 'यदि समुच्चय A में 3 अवयव और B में 2 अवयव हैं, तो A × B में कितने अवयव होंगे?',
        q_en: 'If n(A) = 3 and n(B) = 2, then n(A × B) equals:',
        options_hi: ['5', '6', '8', '9'],
        options_en: ['5', '6', '8', '9'],
        correct: 'B',
        exp_hi: 'n(A × B) = n(A) × n(B) = 3 × 2 = 6।',
        exp_en: 'n(A × B) = 3 × 2 = 6.',
      },
    ],
  },
  // ================= BIOLOGY =================
  {
    subject_id: 'biology',
    chapter_number: 1,
    note_hi:
      '• पुष्प के चार भाग: बाह्यदलपुंज (Calyx), दलपुंज (Corolla), पुमंग (Androecium — नर), जायांग (Gynoecium — मादा)।\n• लघुबीजाणुजनन: परागकोष में परागकणों (नर युग्मकोद्भिद) का निर्माण।\n• गुरुबीजाणुजनन: बीजांड में 7-कोशिकीय एवं 8-केन्द्रकीय भ्रूणकोष का निर्माण।\n• दोहरा निषेचन (Double Fertilization — खोजकर्ता: नवाशिन):\n  1. युग्मक संलयन (Syngamy): 1 नर युग्मक + अंड कोशिका → युग्मनज (2n)\n  2. त्रिसंलयन (Triple Fusion): दूसरा नर युग्मक + द्वितीयक केन्द्रक (2n) → भ्रूणपोष (3n)\n• असंगजनन (Apomixis): बिना निषेचन के बीज का बनना।',
    note_en:
      '• Four floral whorls: Calyx, Corolla, Androecium (male), Gynoecium (female).\n• Microsporogenesis: Formation of pollen grains inside anther.\n• Megasporogenesis: Formation of 7-celled, 8-nucleate embryo sac.\n• Double Fertilization (discovered by Nawaschin):\n  1. Syngamy: 1st male gamete + egg cell → Zygote (2n)\n  2. Triple Fusion: 2nd male gamete + secondary nucleus (2n) → Endosperm (3n)\n• Apomixis: Seed formation without fertilization.',
    qa_q_hi: 'दोहरा निषेचन (Double Fertilization) किसे कहते हैं? इसका महत्व लिखिए।',
    qa_q_en: 'What is Double Fertilization in angiosperms? State its biological significance.',
    qa_a_hi:
      'आवृतबीजी (पुष्पी) पौधों के भ्रूणकोष में निषेचन दो बार होता है, इसे दोहरा निषेचन कहते हैं। प्रथम नर युग्मक अंड कोशिका से जुड़कर द्विगुणित युग्मनज (2n) बनाता है (युग्मक संलयन)। दूसरा नर युग्मक ध्रुवीय केन्द्रकों (2n) से जुड़कर त्रिगुणित प्राथमिक भ्रूणपोष केन्द्रक (3n) बनाता है (त्रिसंलयन)। भ्रूणपोष विकसित होते हुए भ्रूण को पोषण प्रदान करता है।',
    qa_a_en:
      'In flowering plants, fertilization occurs twice inside the embryo sac. The first male gamete fuses with the egg cell to form the diploid zygote (2n, syngamy), while the second fuses with two polar nuclei to form the triploid primary endosperm nucleus (3n, triple fusion). The endosperm nourishes the developing embryo.',
    mcqs: [
      {
        q_hi: 'दोहरा निषेचन (Double Fertilization) किसका विशिष्ट लक्षण है?',
        q_en: 'Double fertilization is a characteristic feature of:',
        options_hi: ['ब्रायोफाइटा', 'टेरिडोफाइटा', 'अनावृतबीजी (Gymnosperms)', 'आवृतबीजी (Angiosperms)'],
        options_en: ['Bryophytes', 'Pteridophytes', 'Gymnosperms', 'Angiosperms'],
        correct: 'D',
        exp_hi: 'दोहरा निषेचन केवल आवृतबीजी (पुष्पी) पौधों में पाया जाता है।',
        exp_en: 'Double fertilization occurs uniquely in angiosperms (flowering plants).',
      },
      {
        q_hi: 'परिपक्व भ्रूणकोष (Embryo Sac) में कितनी कोशिकाएँ और केन्द्रक होते हैं?',
        q_en: 'A typical mature embryo sac is:',
        options_hi: ['8-कोशिकीय, 7-केन्द्रकीय', '7-कोशिकीय, 8-केन्द्रकीय', '6-कोशिकीय, 6-केन्द्रकीय', '4-कोशिकीय, 8-केन्द्रकीय'],
        options_en: ['8-celled, 7-nucleate', '7-celled, 8-nucleate', '6-celled, 6-nucleate', '4-celled, 8-nucleate'],
        correct: 'B',
        exp_hi: 'भ्रूणकोष 7 कोशिकीय एवं 8 केन्द्रकीय (3 प्रतिमुखी + 1 केंद्रीय + 2 सहायक + 1 अंड) होता है।',
        exp_en: 'Polygonum type embryo sac is 7-celled and 8-nucleate.',
      },
      {
        q_hi: 'आवृतबीजी पौधों में भ्रूणपोष (Endosperm) की गुणता (Ploidy) होती है:',
        q_en: 'What is the ploidy of endosperm in angiosperms?',
        options_hi: ['अगुणित (n)', 'द्विगुणित (2n)', 'त्रिगुणित (3n)', 'चतुर्गुणित (4n)'],
        options_en: ['Haploid (n)', 'Diploid (2n)', 'Triploid (3n)', 'Tetraploid (4n)'],
        correct: 'C',
        exp_hi: 'त्रिसंलयन से बनने के कारण भ्रूणपोष त्रिगुणित (3n) होता है।',
        exp_en: 'Formed by triple fusion (n + n + n), endosperm is triploid (3n).',
      },
    ],
  },
];
