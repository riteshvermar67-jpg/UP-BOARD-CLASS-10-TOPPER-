import type { ChapterStudyPack } from './types.ts';

export const MATHS_STUDY_PACK: ChapterStudyPack[] = [
  // Chapter 1: Real Numbers
  {
    subject_id: 'maths',
    chapter_number: 1,
    notes_hi:
      'वास्तविक संख्याएँ (Real Numbers) परिमेय और अपरिमेय संख्याओं का संग्रह हैं।\n\n' +
      '1. अंकगणित की आधारभूत प्रमेय (Fundamental Theorem of Arithmetic):\n' +
      'प्रत्येक भाज्य संख्या को अभाज्य संख्याओं के एक गुणनफल के रूप में अद्वितीय रूप से (गुणनखंडों के क्रम को छोड़कर) व्यक्त किया जा सकता है।\n' +
      '• दो धनात्मक पूर्णांकों a और b के लिए: HCF(a, b) × LCM(a, b) = a × b।\n' +
      '• HCF = उभयनिष्ठ अभाज्य गुणनखंडों की सबसे छोटी घात का गुणनफल।\n' +
      '• LCM = सभी अभाज्य गुणनखंडों की सबसे बड़ी घात का गुणनफल।\n\n' +
      '2. अपरिमेय संख्याओं का पुनर्भ्रमण:\n' +
      '• यदि कोई अभाज्य संख्या p, a² को विभाजित करती है, तो p, a को भी विभाजित करेगी (जहाँ a धनात्मक पूर्णांक है)।\n' +
      '• विरोधाभास विधि (Proof by Contradiction) से √2, √3, √5 तथा 3 + 2√5 जैसी संख्याओं को अपरिमेय सिद्ध किया जाता है।',
    notes_en:
      'Real Numbers consist of both rational and irrational numbers.\n\n' +
      '1. Fundamental Theorem of Arithmetic:\n' +
      'Every composite number can be expressed uniquely as a product of prime numbers, apart from the order of factors.\n' +
      '• For any two positive integers a and b: HCF(a, b) × LCM(a, b) = a × b.\n' +
      '• HCF = Product of smallest powers of common prime factors.\n' +
      '• LCM = Product of greatest powers of all prime factors involved.\n\n' +
      '2. Irrational Numbers:\n' +
      '• If a prime p divides a², then p divides a (for positive integer a).\n' +
      '• Proof by contradiction is used to prove √2, √3, √5, and expressions like 5 − √3 are irrational.',
    definitions_hi:
      '• अभाज्य संख्या (Prime Number): 1 से बड़ी वह संख्या जिसके केवल दो गुणनखंड (1 और स्वयं) हों (जैसे 2, 3, 5, 7)।\n' +
      '• भाज्य संख्या (Composite Number): जिसके दो से अधिक गुणनखंड हों (जैसे 4, 6, 8, 9)।\n' +
      '• सह-अभाज्य संख्याएँ (Co-prime): जिनका HCF = 1 हो।\n' +
      '• मुख्य सूत्र: HCF(a, b) × LCM(a, b) = a × b (केवल दो संख्याओं के लिए)।',
    definitions_en:
      '• Prime Number: An integer > 1 with exactly two factors, 1 and itself (2, 3, 5, 7...).\n' +
      '• Composite Number: An integer > 1 with more than two factors (4, 6, 8, 9...).\n' +
      '• Co-prime Numbers: Two integers whose HCF is 1.\n' +
      '• Key Formula: HCF(a, b) × LCM(a, b) = a × b (valid for two positive integers).',
    short_2m: [
      {
        q_hi: 'अभाज्य गुणनखंड विधि से 26 और 91 का HCF तथा LCM ज्ञात कीजिए।',
        q_en: 'Find the HCF and LCM of 26 and 91 by prime factorisation.',
        a_hi: '26 = 2 × 13 तथा 91 = 7 × 13।\nउभयनिष्ठ गुणनखंड = 13 ⇒ HCF(26, 91) = 13।\nLCM(26, 91) = 2 × 7 × 13 = 182।\nजाँच: 13 × 182 = 2366 = 26 × 91।',
        a_en: '26 = 2 × 13 and 91 = 7 × 13.\nHCF(26, 91) = 13.\nLCM(26, 91) = 2 × 7 × 13 = 182.\nCheck: 13 × 182 = 2366 = 26 × 91.',
      },
      {
        q_hi: 'यदि HCF(306, 657) = 9 है, तो LCM(306, 657) ज्ञात कीजिए।',
        q_en: 'Given HCF(306, 657) = 9, find LCM(306, 657).',
        a_hi: 'LCM = (306 × 657) / HCF = (306 × 657) / 9 = 34 × 657 = 22338।',
        a_en: 'LCM = (306 × 657) / 9 = 34 × 657 = 22338.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'जाँच कीजिए कि क्या किसी प्राकृत संख्या n के लिए 6ⁿ अंक 0 पर समाप्त हो सकती है?',
        q_en: 'Check whether 6ⁿ can end with the digit 0 for any natural number n.',
        a_hi: 'कोई संख्या अंक 0 पर तभी समाप्त होती है जब वह 10 से विभाजित हो, अर्थात् उसके अभाज्य गुणनखंडों में 2 और 5 दोनों हों।\n6ⁿ = (2 × 3)ⁿ = 2ⁿ × 3ⁿ।\nयहाँ 5 गुणनखंड नहीं है। अंकगणित की आधारभूत प्रमेय की अद्वितीयता के कारण 6ⁿ कभी 0 पर समाप्त नहीं हो सकती।',
        a_en: 'A number ends in 0 only if it is divisible by 10, i.e., has both 2 and 5 as prime factors.\n6ⁿ = (2 × 3)ⁿ = 2ⁿ × 3ⁿ has no factor 5.\nBy uniqueness of Fundamental Theorem of Arithmetic, 6ⁿ can never end with digit 0.',
      },
    ],
    long_5m: [
      {
        q_hi: 'सिद्ध कीजिए कि √5 एक अपरिमेय संख्या है। इसके आधार पर दर्शाइए कि 3 + 2√5 भी अपरिमेय है।',
        q_en: 'Prove that √5 is an irrational number. Hence show that 3 + 2√5 is also irrational.',
        a_hi:
          'भाग 1: माना √5 परिमेय है ⇒ √5 = a/b (a, b सह-अभाज्य पूर्णांक, b ≠ 0)।\nवर्ग करने पर 5b² = a² ⇒ 5, a² को विभाजित करता है ⇒ 5, a को भी विभाजित करेगा।\nमाना a = 5c ⇒ 5b² = 25c² ⇒ b² = 5c² ⇒ 5, b को भी विभाजित करेगा।\nअतः a और b में उभयनिष्ठ गुणनखंड 5 है, जो सह-अभाज्य होने का विरोधाभास है। अतः √5 अपरिमेय है।\n\nभाग 2: माना 3 + 2√5 = p/q परिमेय है ⇒ √5 = (p − 3q)/(2q), जो परिमेय है। यह विरोधाभास है क्योंकि √5 अपरिमेय है। अतः 3 + 2√5 अपरिमेय है।',
        a_en:
          'Part 1: Assume √5 = a/b where a, b are co-prime integers (b ≠ 0).\nSquaring: 5b² = a² ⇒ 5 divides a² ⇒ 5 divides a. Let a = 5c.\nThen 5b² = 25c² ⇒ b² = 5c² ⇒ 5 divides b.\nThus 5 is a common factor of a and b, contradicting co-primality. Hence √5 is irrational.\n\nPart 2: Assume 3 + 2√5 = p/q (rational) ⇒ √5 = (p − 3q)/(2q) is rational — contradiction! Therefore 3 + 2√5 is irrational.',
      },
    ],
    important_board: [
      {
        q_hi: 'व्याख्या कीजिए कि 7 × 11 × 13 + 13 एक भाज्य संख्या क्यों है?',
        q_en: 'Explain why 7 × 11 × 13 + 13 is a composite number.',
        a_hi: '7 × 11 × 13 + 13 = 13(7 × 11 + 1) = 13 × 78 = 13 × 2 × 3 × 13।\nचूँकि इसके 1 और स्वयं के अतिरिक्त अन्य गुणनखंड (2, 3, 13) हैं, अतः यह भाज्य संख्या है।',
        a_en: '7 × 11 × 13 + 13 = 13(77 + 1) = 13 × 78 = 2 × 3 × 13².\nSince it has prime factors other than 1 and itself, it is composite.',
      },
    ],
    mcqs: [
      {
        q_hi: 'सबसे छोटी अभाज्य संख्या और सबसे छोटी भाज्य संख्या का HCF क्या है?',
        q_en: 'What is the HCF of the smallest prime number and the smallest composite number?',
        options_hi: ['1', '2', '4', '6'],
        options_en: ['1', '2', '4', '6'],
        correct: 'B',
        exp_hi: 'सबसे छोटी अभाज्य संख्या = 2 तथा सबसे छोटी भाज्य संख्या = 4। अतः HCF(2, 4) = 2।',
        exp_en: 'Smallest prime = 2 and smallest composite = 4; hence HCF(2, 4) = 2.',
      },
      {
        q_hi: '140 के अभाज्य गुणनखंड हैं:',
        q_en: 'The prime factorisation of 140 is:',
        options_hi: ['2 × 5 × 7', '2² × 5 × 7', '2² × 3 × 7', '2 × 5² × 7'],
        options_en: ['2 × 5 × 7', '2² × 5 × 7', '2² × 3 × 7', '2 × 5² × 7'],
        correct: 'B',
        exp_hi: '140 = 4 × 35 = 2² × 5 × 7।',
        exp_en: '140 = 4 × 35 = 2² × 5 × 7.',
      },
      {
        q_hi: 'यदि p और q दो अभाज्य संख्याएँ हैं, तो उनका LCM होगा:',
        q_en: 'If p and q are two distinct prime numbers, then their LCM is:',
        options_hi: ['1', 'p + q', 'pq', 'p/q'],
        options_en: ['1', 'p + q', 'pq', 'p/q'],
        correct: 'C',
        exp_hi: 'दो भिन्न अभाज्य संख्याओं का HCF = 1 होता है, अतः LCM = p × q = pq।',
        exp_en: 'Distinct primes have HCF = 1, so LCM(p, q) = pq.',
      },
      {
        q_hi: 'निम्नलिखित में से कौन-सी अपरिमेय संख्या है?',
        q_en: 'Which of the following is an irrational number?',
        options_hi: ['√4', '22/7', '3 + √2', '0.25'],
        options_en: ['√4', '22/7', '3 + √2', '0.25'],
        correct: 'C',
        exp_hi: 'एक परिमेय (3) और अपरिमेय (√2) का योग सदैव अपरिमेय होता है।',
        exp_en: 'The sum of a rational number (3) and an irrational number (√2) is irrational.',
      },
    ],
    summary_hi: 'अंकगणित की आधारभूत प्रमेय से HCF-LCM ज्ञात करना, HCF × LCM = a × b सूत्र तथा विरोधाभास विधि से √2, √3, √5 की अपरिमेयता सिद्ध करना इस अध्याय के स्तंभ हैं।',
    summary_en: 'Fundamental Theorem of Arithmetic, HCF × LCM = a × b, and proving irrationality by contradiction form the core of Real Numbers.',
  },

  // Chapter 2: Polynomials
  {
    subject_id: 'maths',
    chapter_number: 2,
    notes_hi:
      'बहुपद (Polynomial) चर x की अऋणात्मक पूर्णांक घातों वाला बीजीय व्यंजक है।\n\n' +
      '1. शून्यकों का ज्यामितीय अर्थ:\n' +
      'किसी बहुपद y = p(x) का आलेख x-अक्ष को जितने बिंदुओं पर प्रतिच्छेद करता है, उतने ही उसके वास्तविक शून्यक होते हैं।\n\n' +
      '2. द्विघात बहुपद p(x) = ax² + bx + c (a ≠ 0) के शून्यक α और β:\n' +
      '• शून्यकों का योग: α + β = −b/a\n' +
      '• शून्यकों का गुणनफल: αβ = c/a\n' +
      '• दिए गए शून्यकों से द्विघात बहुपद: k [x² − (α + β)x + αβ], जहाँ k ≠ 0 कोई वास्तविक संख्या है।',
    notes_en:
      'A polynomial p(x) is an algebraic expression with non-negative integer powers of x.\n\n' +
      '1. Geometrical Meaning of Zeroes:\n' +
      'The number of real zeroes of y = p(x) equals the number of times its graph intersects the x-axis.\n\n' +
      '2. Relationship for Quadratic Polynomial ax² + bx + c (a ≠ 0) with zeroes α and β:\n' +
      '• Sum of zeroes: α + β = −b/a\n' +
      '• Product of zeroes: αβ = c/a\n' +
      '• Forming polynomial: k [x² − (α + β)x + αβ].',
    definitions_hi:
      '• बहुपद की घात (Degree): चर x की अधिकतम घात।\n' +
      '• रैखिक बहुपद (घात 1), द्विघात (घात 2), त्रिघात (घात 3)।\n' +
      '• शून्यक (Zero): x का वह मान जिस पर p(x) = 0 हो।\n' +
      '• द्विघात बहुपद का आलेख सदैव परवलय (Parabola) होता है।',
    definitions_en:
      '• Degree: Highest exponent of the variable in a polynomial.\n' +
      '• Linear (deg 1), Quadratic (deg 2), Cubic (deg 3).\n' +
      '• Zero of p(x): A value k such that p(k) = 0.\n' +
      '• The graph of a quadratic polynomial is always a parabola.',
    short_2m: [
      {
        q_hi: 'एक द्विघात बहुपद ज्ञात कीजिए जिसके शून्यकों का योग −3 और गुणनफल 2 है।',
        q_en: 'Find a quadratic polynomial whose sum and product of zeroes are −3 and 2 respectively.',
        a_hi: 'सूत्र: x² − (α + β)x + αβ = x² − (−3)x + 2 = x² + 3x + 2।',
        a_en: 'Using x² − (α + β)x + αβ = x² − (−3)x + 2 = x² + 3x + 2.',
      },
      {
        q_hi: 'बहुपद x² − 3 के शून्यक ज्ञात कीजिए।',
        q_en: 'Find the zeroes of the polynomial x² − 3.',
        a_hi: 'x² − 3 = (x − √3)(x + √3) = 0 ⇒ x = √3, −√3।',
        a_en: 'x² − 3 = (x − √3)(x + √3) = 0 ⇒ zeroes are √3 and −√3.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'बहुपद 6x² − 3 − 7x के शून्यक ज्ञात कीजिए तथा शून्यकों और गुणांकों के बीच संबंध की सत्यता की जाँच कीजिए।',
        q_en: 'Find the zeroes of 6x² − 3 − 7x and verify the relationship between zeroes and coefficients.',
        a_hi: 'p(x) = 6x² − 7x − 3 = 6x² − 9x + 2x − 3 = (3x + 1)(2x − 3) = 0 ⇒ α = −1/3, β = 3/2।\nयोग: α + β = −1/3 + 3/2 = 7/6 = −(−7)/6 = −b/a।\nगुणनफल: αβ = (−1/3)(3/2) = −1/2 = −3/6 = c/a। सत्यापित।',
        a_en: '6x² − 7x − 3 = (3x + 1)(2x − 3) ⇒ α = −1/3, β = 3/2.\nSum = 7/6 = −b/a; Product = −1/2 = −3/6 = c/a. Verified.',
      },
    ],
    long_5m: [
      {
        q_hi: 'यदि α और β द्विघात बहुपद p(x) = 2x² − 5x + 7 के शून्यक हों, तो (i) α² + β², (ii) 1/α + 1/β तथा (iii) वह द्विघात बहुपद ज्ञात कीजिए जिसके शून्यक 2α + 3β और 3α + 2β हों।',
        q_en: 'If α and β are zeroes of 2x² − 5x + 7, find (i) α² + β², (ii) 1/α + 1/β, and (iii) the quadratic polynomial with zeroes 2α + 3β and 3α + 2β.',
        a_hi:
          'दिया है: α + β = 5/2 तथा αβ = 7/2।\n' +
          '(i) α² + β² = (α + β)² − 2αβ = 25/4 − 7 = −3/4।\n' +
          '(ii) 1/α + 1/β = (α + β)/(αβ) = (5/2)/(7/2) = 5/7।\n' +
          '(iii) नए शून्यकों का योग S = 5(α + β) = 25/2।\nगुणनफल P = (2α + 3β)(3α + 2β) = 6(α² + β²) + 13αβ = 6(−3/4) + 13(7/2) = −9/2 + 91/2 = 41।\nअतः अभीष्ट बहुपद = k(x² − (25/2)x + 41) या 2x² − 25x + 82।',
        a_en:
          'Given α + β = 5/2 and αβ = 7/2.\n' +
          '(i) α² + β² = (5/2)² − 2(7/2) = −3/4.\n' +
          '(ii) 1/α + 1/β = (α + β)/(αβ) = 5/7.\n' +
          '(iii) New sum S = 5(α + β) = 25/2; New product P = 6(α² + β²) + 13αβ = −9/2 + 91/2 = 41.\nPolynomial: 2x² − 25x + 82.',
      },
    ],
    important_board: [
      {
        q_hi: 'यदि द्विघात बहुपद (k − 1)x² + kx + 1 का एक शून्यक −3 हो, तो k का मान ज्ञात कीजिए।',
        q_en: 'If one zero of the quadratic polynomial (k − 1)x² + kx + 1 is −3, find the value of k.',
        a_hi: 'p(−3) = 0 रखने पर: (k − 1)(9) + k(−3) + 1 = 0 ⇒ 9k − 9 − 3k + 1 = 0 ⇒ 6k = 8 ⇒ k = 4/3।',
        a_en: 'Put x = −3: 9(k − 1) − 3k + 1 = 0 ⇒ 6k = 8 ⇒ k = 4/3.',
      },
    ],
    mcqs: [
      {
        q_hi: 'द्विघात बहुपद x² + 7x + 10 के शून्यक हैं:',
        q_en: 'The zeroes of the quadratic polynomial x² + 7x + 10 are:',
        options_hi: ['2 और 5', '−2 और −5', '−2 और 5', '2 और −5'],
        options_en: ['2 and 5', '−2 and −5', '−2 and 5', '2 and −5'],
        correct: 'B',
        exp_hi: 'x² + 7x + 10 = (x + 2)(x + 5) = 0 ⇒ x = −2, −5।',
        exp_en: 'x² + 7x + 10 = (x + 2)(x + 5) = 0 ⇒ x = −2, −5.',
      },
      {
        q_hi: 'यदि बहुपद ax² + bx + c के शून्यक बराबर परन्तु विपरीत चिह्न के हों, तो:',
        q_en: 'If zeroes of ax² + bx + c are equal in magnitude but opposite in sign, then:',
        options_hi: ['a = 0', 'b = 0', 'c = 0', 'a = c'],
        options_en: ['a = 0', 'b = 0', 'c = 0', 'a = c'],
        correct: 'B',
        exp_hi: 'योग α + (−α) = 0 = −b/a ⇒ b = 0।',
        exp_en: 'Sum α + (−α) = 0 = −b/a ⇒ b = 0.',
      },
      {
        q_hi: 'यदि किसी बहुपद का आलेख x-अक्ष को 3 बिंदुओं पर काटता है, तो शून्यकों की संख्या होगी:',
        q_en: 'If the graph of y = p(x) intersects the x-axis at 3 points, the number of zeroes is:',
        options_hi: ['1', '2', '3', '0'],
        options_en: ['1', '2', '3', '0'],
        correct: 'C',
        exp_hi: 'x-अक्ष के प्रतिच्छेदन बिंदुओं की संख्या ही वास्तविक शून्यकों की संख्या होती है।',
        exp_en: 'Number of x-intercepts equals the number of real zeroes.',
      },
      {
        q_hi: 'शून्यकों का योग 1/4 तथा गुणनफल −1 वाला द्विघात बहुपद है:',
        q_en: 'A quadratic polynomial with sum of zeroes 1/4 and product −1 is:',
        options_hi: ['4x² − x − 4', '4x² + x − 4', 'x² − 4x − 1', '4x² − x + 4'],
        options_en: ['4x² − x − 4', '4x² + x − 4', 'x² − 4x − 1', '4x² − x + 4'],
        correct: 'A',
        exp_hi: 'k(x² − (1/4)x − 1) में k = 4 लेने पर 4x² − x − 4 प्राप्त होता है।',
        exp_en: '4(x² − (1/4)x − 1) = 4x² − x − 4.',
      },
    ],
    summary_hi: 'शून्यकों का ज्यामितीय अर्थ, α + β = −b/a, αβ = c/a तथा शून्यकों से द्विघात बहुपद निर्माण बोर्ड में निश्चित अंक दिलाते हैं।',
    summary_en: 'Geometrical zeroes, α + β = −b/a, αβ = c/a, and polynomial construction from zeroes are key exam scorers.',
  },

  // Chapter 3: Pair of Linear Equations in Two Variables
  {
    subject_id: 'maths',
    chapter_number: 3,
    notes_hi:
      'दो चर x और y वाले रैखिक समीकरण युग्म का मानक रूप: a₁x + b₁y + c₁ = 0 तथा a₂x + b₂y + c₂ = 0।\n\n' +
      '1. संगतता एवं ग्राफीय निरूपण (Consistency Conditions):\n' +
      '• a₁/a₂ ≠ b₁/b₂ ⇒ प्रतिच्छेदी रेखाएँ, अद्वितीय हल (संगत)।\n' +
      '• a₁/a₂ = b₁/b₂ = c₁/c₂ ⇒ संपाती रेखाएँ, अपरिमित रूप से अनेक हल (संगत/आश्रित)।\n' +
      '• a₁/a₂ = b₁/b₂ ≠ c₁/c₂ ⇒ समांतर रेखाएँ, कोई हल नहीं (असंगत)।\n\n' +
      '2. बीजगणितीय विधियाँ:\n' +
      '• प्रतिस्थापन विधि (Substitution Method): एक समीकरण से x या y का मान निकालकर दूसरे में रखना।\n' +
      '• विलोपन विधि (Elimination Method): किसी एक चर के गुणांक समान बनाकर जोड़ना या घटाना।',
    notes_en:
      'Standard form of a pair of linear equations: a₁x + b₁y + c₁ = 0 and a₂x + b₂y + c₂ = 0.\n\n' +
      '1. Consistency & Graphical Conditions:\n' +
      '• a₁/a₂ ≠ b₁/b₂ ⇒ Intersecting lines, unique solution (Consistent).\n' +
      '• a₁/a₂ = b₁/b₂ = c₁/c₂ ⇒ Coincident lines, infinitely many solutions (Consistent/Dependent).\n' +
      '• a₁/a₂ = b₁/b₂ ≠ c₁/c₂ ⇒ Parallel lines, no solution (Inconsistent).\n\n' +
      '2. Algebraic Methods:\n' +
      '• Substitution Method and Elimination Method.',
    definitions_hi:
      '• संगत युग्म (Consistent Pair): जिसका कम से कम एक हल हो।\n' +
      '• असंगत युग्म (Inconsistent Pair): जिसका कोई हल न हो (समांतर रेखाएँ)।\n' +
      '• दो अंकों की संख्या = 10x + y (दहाई अंक x, इकाई अंक y); अंक पलटने पर = 10y + x।',
    definitions_en:
      '• Consistent Pair: Has at least one solution.\n' +
      '• Inconsistent Pair: Has no solution (parallel lines).\n' +
      '• Two-digit number = 10x + y (tens digit x, units digit y); reversed = 10y + x.',
    short_2m: [
      {
        q_hi: 'k के किस मान के लिए 2x + 3y = 5 और 4x + ky = 10 के अपरिमित रूप से अनेक हल होंगे?',
        q_en: 'For what value of k will 2x + 3y = 5 and 4x + ky = 10 have infinitely many solutions?',
        a_hi: 'अपरिमित हल हेतु a₁/a₂ = b₁/b₂ = c₁/c₂ ⇒ 2/4 = 3/k = 5/10 ⇒ 1/2 = 3/k ⇒ k = 6।',
        a_en: 'For infinite solutions: 2/4 = 3/k = 5/10 ⇒ 1/2 = 3/k ⇒ k = 6.',
      },
      {
        q_hi: 'विलोपन विधि से x + y = 5 और 2x − 3y = 4 को हल कीजिए।',
        q_en: 'Solve x + y = 5 and 2x − 3y = 4 by elimination method.',
        a_hi: 'समीकरण (1) को 3 से गुणा कर (2) में जोड़ने पर: 5x = 19 ⇒ x = 19/5।\ny = 5 − 19/5 = 6/5।',
        a_en: 'Multiply eq(1) by 3 and add to eq(2): 5x = 19 ⇒ x = 19/5; y = 5 − 19/5 = 6/5.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'यदि किसी भिन्न के अंश और हर दोनों में 2 जोड़ दिया जाए तो वह 9/11 हो जाती है। यदि दोनों में 3 जोड़ दिया जाए तो वह 5/6 हो जाती है। भिन्न ज्ञात कीजिए।',
        q_en: 'A fraction becomes 9/11 if 2 is added to both numerator and denominator. If 3 is added to both, it becomes 5/6. Find the fraction.',
        a_hi: 'माना भिन्न = x/y।\n(x + 2)/(y + 2) = 9/11 ⇒ 11x − 9y = −4 ...(1)\n(x + 3)/(y + 3) = 5/6 ⇒ 6x − 5y = −3 ...(2)\nहल करने पर x = 7, y = 9। अतः भिन्न = 7/9।',
        a_en: 'Let fraction be x/y. Then 11x − 9y = −4 and 6x − 5y = −3.\nSolving gives x = 7, y = 9. Fraction = 7/9.',
      },
    ],
    long_5m: [
      {
        q_hi: 'दो अंकों की संख्या के अंकों का योग 9 है। इस संख्या का नौ गुना, संख्या के अंकों को पलटने से बनी संख्या का दो गुना है। वह संख्या ज्ञात कीजिए।',
        q_en: 'The sum of the digits of a two-digit number is 9. Also, nine times this number is twice the number obtained by reversing the order of the digits. Find the number.',
        a_hi:
          'माना दहाई का अंक = x तथा इकाई का अंक = y ⇒ संख्या = 10x + y, पलटी संख्या = 10y + x।\n' +
          'शर्त 1: x + y = 9 ...(1)\n' +
          'शर्त 2: 9(10x + y) = 2(10y + x) ⇒ 90x + 9y = 20y + 2x ⇒ 88x − 11y = 0 ⇒ 8x − y = 0 ...(2)\n' +
          '(1) और (2) को जोड़ने पर: 9x = 9 ⇒ x = 1।\n' +
          'y = 9 − 1 = 8। अतः अभीष्ट संख्या = 10(1) + 8 = 18।',
        a_en:
          'Let tens digit = x, units digit = y ⇒ number = 10x + y, reversed = 10y + x.\n' +
          'x + y = 9 ...(1)\n' +
          '9(10x + y) = 2(10y + x) ⇒ 88x = 11y ⇒ y = 8x ...(2)\n' +
          'Substituting in (1): 9x = 9 ⇒ x = 1, y = 8. Hence the number is 18.',
      },
    ],
    important_board: [
      {
        q_hi: 'पाँच वर्ष बाद जैकब की आयु उसके पुत्र की आयु से तीन गुनी हो जाएगी। पाँच वर्ष पूर्व जैकब की आयु उसके पुत्र की आयु की सात गुनी थी। उनकी वर्तमान आयु ज्ञात कीजिए।',
        q_en: 'Five years hence, the age of Jacob will be three times that of his son. Five years ago, Jacob’s age was seven times that of his son. Find their present ages.',
        a_hi: 'माना जैकब = x वर्ष, पुत्र = y वर्ष।\nx + 5 = 3(y + 5) ⇒ x − 3y = 10 ...(1)\nx − 5 = 7(y − 5) ⇒ x − 7y = −30 ...(2)\nघटाने पर 4y = 40 ⇒ y = 10 वर्ष, x = 40 वर्ष।',
        a_en: 'x − 3y = 10 and x − 7y = −30 ⇒ 4y = 40 ⇒ y = 10 years, x = 40 years.',
      },
    ],
    mcqs: [
      {
        q_hi: 'यदि a₁/a₂ = b₁/b₂ ≠ c₁/c₂ हो, तो रेखाएँ कैसी होंगी?',
        q_en: 'If a₁/a₂ = b₁/b₂ ≠ c₁/c₂, then the lines are:',
        options_hi: ['प्रतिच्छेदी', 'संपाती', 'समांतर', 'लम्बवत्'],
        options_en: ['Intersecting', 'Coincident', 'Parallel', 'Perpendicular'],
        correct: 'C',
        exp_hi: 'a₁/a₂ = b₁/b₂ ≠ c₁/c₂ की स्थिति में रेखाएँ समांतर होती हैं और कोई हल नहीं होता।',
        exp_en: 'When a₁/a₂ = b₁/b₂ ≠ c₁/c₂, lines are parallel with no solution.',
      },
      {
        q_hi: 'समीकरण x + y = 14 और x − y = 4 का हल है:',
        q_en: 'The solution of x + y = 14 and x − y = 4 is:',
        options_hi: ['x = 9, y = 5', 'x = 5, y = 9', 'x = 10, y = 4', 'x = 8, y = 6'],
        options_en: ['x = 9, y = 5', 'x = 5, y = 9', 'x = 10, y = 4', 'x = 8, y = 6'],
        correct: 'A',
        exp_hi: 'जोड़ने पर 2x = 18 ⇒ x = 9, तथा y = 14 − 9 = 5।',
        exp_en: 'Adding gives 2x = 18 ⇒ x = 9 and y = 5.',
      },
      {
        q_hi: 'k के किस मान के लिए kx + 2y = 5 और 3x + y = 1 का अद्वितीय हल होगा?',
        q_en: 'For what value of k will kx + 2y = 5 and 3x + y = 1 have a unique solution?',
        options_hi: ['k = 6', 'k ≠ 6', 'k = 3', 'k = 0'],
        options_en: ['k = 6', 'k ≠ 6', 'k = 3', 'k = 0'],
        correct: 'B',
        exp_hi: 'अद्वितीय हल हेतु k/3 ≠ 2/1 ⇒ k ≠ 6।',
        exp_en: 'Unique solution requires k/3 ≠ 2/1 ⇒ k ≠ 6.',
      },
      {
        q_hi: 'रेखाओं x = 2 और y = −3 का प्रतिच्छेदन बिंदु है:',
        q_en: 'The point of intersection of lines x = 2 and y = −3 is:',
        options_hi: ['(−3, 2)', '(2, −3)', '(2, 3)', '(0, 0)'],
        options_en: ['(−3, 2)', '(2, −3)', '(2, 3)', '(0, 0)'],
        correct: 'B',
        exp_hi: 'x = 2 तथा y = −3 पर प्रतिच्छेदन बिंदु (2, −3) होता है।',
        exp_en: 'The intersection of x = 2 and y = −3 is (2, −3).',
      },
    ],
    summary_hi: 'संगतता की तीन शर्तें (a₁/a₂, b₁/b₂, c₁/c₂), प्रतिस्थापन व विलोपन विधि तथा आयु/भिन्न/अंकों वाले इबारती प्रश्न इस अध्याय की कुंजी हैं।',
    summary_en: 'Consistency ratios, substitution/elimination methods, and word problems on ages, fractions, and digits dominate this chapter.',
  },

  // Chapter 4: Quadratic Equations
  {
    subject_id: 'maths',
    chapter_number: 4,
    notes_hi:
      'द्विघात समीकरण (Quadratic Equation) का मानक रूप: ax² + bx + c = 0, जहाँ a ≠ 0।\n\n' +
      '1. हल करने की विधियाँ:\n' +
      '• गुणनखंड विधि (Factorisation): मध्य पद को दो भागों में बाँटकर।\n' +
      '• द्विघाती सूत्र (श्रीधराचार्य सूत्र): x = [−b ± √(b² − 4ac)] / (2a)।\n\n' +
      '2. विविक्तकर (Discriminant) D = b² − 4ac एवं मूलों की प्रकृति:\n' +
      '• D > 0 ⇒ दो भिन्न वास्तविक मूल।\n' +
      '• D = 0 ⇒ दो बराबर वास्तविक मूल (x = −b/2a)।\n' +
      '• D < 0 ⇒ कोई वास्तविक मूल नहीं।',
    notes_en:
      'Standard quadratic equation: ax² + bx + c = 0 (a ≠ 0).\n\n' +
      '1. Solution Methods:\n' +
      '• Factorisation (splitting the middle term).\n' +
      '• Quadratic Formula: x = [−b ± √(b² − 4ac)] / (2a).\n\n' +
      '2. Nature of Roots via Discriminant D = b² − 4ac:\n' +
      '• D > 0 ⇒ Two distinct real roots.\n' +
      '• D = 0 ⇒ Two equal real roots.\n' +
      '• D < 0 ⇒ No real roots.',
    definitions_hi:
      '• विविक्तकर (Discriminant): D = b² − 4ac।\n' +
      '• श्रीधराचार्य सूत्र: x = (−b ± √D)/(2a)।\n' +
      '• चाल, दूरी, समय सूत्र: समय = दूरी / चाल।',
    definitions_en:
      '• Discriminant: D = b² − 4ac.\n' +
      '• Quadratic Formula: x = (−b ± √D)/(2a).\n' +
      '• Motion relation: Time = Distance / Speed.',
    short_2m: [
      {
        q_hi: 'समीकरण 2x² − 4x + 3 = 0 का विविक्तकर ज्ञात कीजिए और मूलों की प्रकृति बताइए।',
        q_en: 'Find the discriminant of 2x² − 4x + 3 = 0 and state the nature of its roots.',
        a_hi: 'a = 2, b = −4, c = 3।\nD = b² − 4ac = (−4)² − 4(2)(3) = 16 − 24 = −8 < 0।\nअतः कोई वास्तविक मूल नहीं है।',
        a_en: 'D = (−4)² − 4(2)(3) = 16 − 24 = −8 < 0. Hence, no real roots.',
      },
      {
        q_hi: 'k का मान ज्ञात कीजिए यदि 2x² + kx + 3 = 0 के दोनों मूल बराबर हों।',
        q_en: 'Find k if 2x² + kx + 3 = 0 has two equal real roots.',
        a_hi: 'बराबर मूल हेतु D = 0 ⇒ k² − 4(2)(3) = 0 ⇒ k² = 24 ⇒ k = ±2√6।',
        a_en: 'For equal roots, D = 0 ⇒ k² − 24 = 0 ⇒ k = ±2√6.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'दो क्रमागत धनात्मक पूर्णांक ज्ञात कीजिए जिनके वर्गों का योग 365 हो।',
        q_en: 'Find two consecutive positive integers, sum of whose squares is 365.',
        a_hi: 'माना पूर्णांक x और x + 1 हैं।\nx² + (x + 1)² = 365 ⇒ 2x² + 2x − 364 = 0 ⇒ x² + x − 182 = 0।\n(x + 14)(x − 13) = 0 ⇒ x = 13 (धनात्मक)। अतः पूर्णांक 13 और 14 हैं।',
        a_en: 'x² + (x + 1)² = 365 ⇒ x² + x − 182 = 0 ⇒ (x + 14)(x − 13) = 0 ⇒ x = 13. Integers are 13 and 14.',
      },
    ],
    long_5m: [
      {
        q_hi: 'एक रेलगाड़ी एकसमान चाल से 360 km की दूरी तय करती है। यदि यह चाल 5 km/h अधिक होती, तो वह उसी यात्रा में 1 घंटा कम समय लेती। रेलगाड़ी की चाल ज्ञात कीजिए।',
        q_en: 'A train travels 360 km at a uniform speed. If the speed had been 5 km/h more, it would have taken 1 hour less for the same journey. Find the speed of the train.',
        a_hi:
          'माना रेलगाड़ी की चाल = x km/h। बढ़ी हुई चाल = (x + 5) km/h।\n' +
          'प्रश्नानुसार: 360/x − 360/(x + 5) = 1\n' +
          '⇒ 360(x + 5 − x) / [x(x + 5)] = 1\n' +
          '⇒ x² + 5x − 1800 = 0\n' +
          '⇒ (x + 45)(x − 40) = 0 ⇒ x = 40 (चाल ऋणात्मक नहीं हो सकती)।\n' +
          'अतः रेलगाड़ी की चाल = 40 km/h।',
        a_en:
          'Let speed be x km/h. Then 360/x − 360/(x + 5) = 1\n' +
          '⇒ 1800 = x² + 5x ⇒ x² + 5x − 1800 = 0\n' +
          '⇒ (x + 45)(x − 40) = 0 ⇒ x = 40 km/h (rejecting negative speed).',
      },
    ],
    important_board: [
      {
        q_hi: 'समीकरण 1/(x + 4) − 1/(x − 7) = 11/30 (x ≠ −4, 7) के मूल ज्ञात कीजिए।',
        q_en: 'Find the roots of 1/(x + 4) − 1/(x − 7) = 11/30 (x ≠ −4, 7).',
        a_hi: '[(x − 7) − (x + 4)] / [(x + 4)(x − 7)] = 11/30 ⇒ −11/(x² − 3x − 28) = 11/30 ⇒ x² − 3x − 28 = −30 ⇒ x² − 3x + 2 = 0 ⇒ (x − 1)(x − 2) = 0 ⇒ x = 1, 2।',
        a_en: '−11/(x² − 3x − 28) = 11/30 ⇒ x² − 3x + 2 = 0 ⇒ x = 1, 2.',
      },
    ],
    mcqs: [
      {
        q_hi: 'समीकरण 3x² − 2x + 1/3 = 0 का विविक्तकर है:',
        q_en: 'The discriminant of 3x² − 2x + 1/3 = 0 is:',
        options_hi: ['0', '4', '−4', '1'],
        options_en: ['0', '4', '−4', '1'],
        correct: 'A',
        exp_hi: 'D = (−2)² − 4(3)(1/3) = 4 − 4 = 0।',
        exp_en: 'D = (−2)² − 4(3)(1/3) = 4 − 4 = 0.',
      },
      {
        q_hi: 'निम्न में से कौन-सा द्विघात समीकरण है?',
        q_en: 'Which of the following is a quadratic equation?',
        options_hi: ['x² + 2x + 1 = x² + 5', '(x + 1)² = 2(x − 3)', 'x³ − x² = (x − 1)³ + x³', 'x + 1/x = x²'],
        options_en: ['x² + 2x + 1 = x² + 5', '(x + 1)² = 2(x − 3)', 'x³ − x² = (x − 1)³ + x³', 'x + 1/x = x²'],
        correct: 'B',
        exp_hi: '(x + 1)² = 2(x − 3) ⇒ x² + 7 = 0, जिसकी घात 2 है।',
        exp_en: '(x + 1)² = 2(x − 3) simplifies to x² + 7 = 0 (degree 2).',
      },
      {
        q_hi: 'यदि द्विघात समीकरण के मूल वास्तविक और समान हों, तो:',
        q_en: 'If a quadratic equation has real and equal roots, then:',
        options_hi: ['b² − 4ac > 0', 'b² − 4ac < 0', 'b² − 4ac = 0', 'b = 0'],
        options_en: ['b² − 4ac > 0', 'b² − 4ac < 0', 'b² − 4ac = 0', 'b = 0'],
        correct: 'C',
        exp_hi: 'समान वास्तविक मूलों की शर्त D = b² − 4ac = 0 होती है।',
        exp_en: 'Equal real roots occur precisely when D = b² − 4ac = 0.',
      },
      {
        q_hi: 'समीकरण x² − 5x + 6 = 0 के मूल हैं:',
        q_en: 'The roots of x² − 5x + 6 = 0 are:',
        options_hi: ['2, 3', '−2, −3', '1, 6', '−1, 6'],
        options_en: ['2, 3', '−2, −3', '1, 6', '−1, 6'],
        correct: 'A',
        exp_hi: '(x − 2)(x − 3) = 0 ⇒ x = 2, 3।',
        exp_en: '(x − 2)(x − 3) = 0 ⇒ x = 2, 3.',
      },
    ],
    summary_hi: 'द्विघाती सूत्र, विविक्तकर D = b² − 4ac द्वारा मूलों की प्रकृति तथा चाल-समय व संख्या-आधारित शब्द-प्रश्न बोर्ड परीक्षा में अत्यधिक महत्वपूर्ण हैं।',
    summary_en: 'Quadratic formula, discriminant analysis for nature of roots, and speed/number word problems are core exam areas.',
  },

  // Chapter 5: Arithmetic Progressions
  {
    subject_id: 'maths',
    chapter_number: 5,
    notes_hi:
      'समांतर श्रेढ़ी (Arithmetic Progression - AP) संख्याओं की वह सूची है जिसमें प्रत्येक पद (प्रथम पद को छोड़कर) अपने पूर्व पद में एक निश्चित संख्या d (सार्व अंतर) जोड़ने पर प्राप्त होता है।\n\n' +
      'प्रमुख सूत्र:\n' +
      '1. सार्व अंतर: d = a₂ − a₁ = aₙ − aₙ₋₁\n' +
      '2. nवाँ पद (व्यापक पद): aₙ = a + (n − 1)d\n' +
      '3. अंतिम पद l से अंत से nवाँ पद: l − (n − 1)d\n' +
      '4. प्रथम n पदों का योग:\n' +
      '   Sₙ = (n/2)[2a + (n − 1)d]  अथवा  Sₙ = (n/2)(a + l)\n' +
      '5. प्रथम n प्राकृत संख्याओं का योग = n(n + 1)/2\n' +
      '6. यदि a, b, c समांतर श्रेढ़ी में हैं, तो 2b = a + c।',
    notes_en:
      'An Arithmetic Progression (AP) is a sequence where each term after the first is obtained by adding a fixed common difference d.\n\n' +
      'Key Formulas:\n' +
      '1. Common difference: d = a₂ − a₁\n' +
      '2. nth term: aₙ = a + (n − 1)d\n' +
      '3. Sum of first n terms: Sₙ = (n/2)[2a + (n − 1)d] = (n/2)(a + l)\n' +
      '4. Relation between aₙ and Sₙ: aₙ = Sₙ − Sₙ₋₁\n' +
      '5. If a, b, c are in AP, then 2b = a + c.',
    definitions_hi:
      '• प्रथम पद = a, सार्व अंतर = d (धनात्मक, ऋणात्मक या शून्य हो सकता है)।\n' +
      '• परिमित AP: जिसमें पदों की संख्या सीमित हो; अपरिमित AP: जिसमें अनंत पद हों।\n' +
      '• aₙ = Sₙ − Sₙ₋₁।',
    definitions_en:
      '• First term = a; Common difference = d (positive, negative, or zero).\n' +
      '• Finite AP has a last term l; Infinite AP continues endlessly.\n' +
      '• nth term from sum: aₙ = Sₙ − Sₙ₋₁.',
    short_2m: [
      {
        q_hi: 'AP: 2, 7, 12, ... का 10वाँ पद ज्ञात कीजिए।',
        q_en: 'Find the 10th term of the AP: 2, 7, 12, ...',
        a_hi: 'a = 2, d = 7 − 2 = 5, n = 10।\na₁₀ = a + 9d = 2 + 9(5) = 2 + 45 = 47।',
        a_en: 'a = 2, d = 5 ⇒ a₁₀ = 2 + 9(5) = 47.',
      },
      {
        q_hi: 'दो अंकों वाली कितनी संख्याएँ 3 से विभाज्य हैं?',
        q_en: 'How many two-digit numbers are divisible by 3?',
        a_hi: 'AP: 12, 15, 18, ..., 99। यहाँ a = 12, d = 3, aₙ = 99।\n99 = 12 + (n − 1)3 ⇒ 87 = 3(n − 1) ⇒ n − 1 = 29 ⇒ n = 30।',
        a_en: 'AP: 12, 15, ..., 99 ⇒ 99 = 12 + 3(n − 1) ⇒ n = 30 numbers.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'उस AP का 31वाँ पद ज्ञात कीजिए जिसका 11वाँ पद 38 है और 16वाँ पद 73 है।',
        q_en: 'Find the 31st term of an AP whose 11th term is 38 and the 16th term is 73.',
        a_hi: 'a + 10d = 38 ...(1) तथा a + 15d = 73 ...(2)।\n(2) − (1) ⇒ 5d = 35 ⇒ d = 7।\nसमीकरण (1) से a = 38 − 70 = −32।\na₃₁ = a + 30d = −32 + 210 = 178।',
        a_en: 'a + 10d = 38 and a + 15d = 73 ⇒ 5d = 35 ⇒ d = 7, a = −32.\na₃₁ = −32 + 30(7) = 178.',
      },
    ],
    long_5m: [
      {
        q_hi: 'यदि किसी AP के प्रथम n पदों का योग 4n − n² है, तो इसका प्रथम पद, प्रथम दो पदों का योग, दूसरा पद, 10वाँ पद तथा nवाँ पद ज्ञात कीजिए।',
        q_en: 'If the sum of the first n terms of an AP is 4n − n², find the first term, sum of first two terms, second term, 10th term, and the nth term.',
        a_hi:
          'दिया है: Sₙ = 4n − n²।\n' +
          '• प्रथम पद a₁ = S₁ = 4(1) − 1² = 3।\n' +
          '• प्रथम दो पदों का योग S₂ = 4(2) − 2² = 8 − 4 = 4।\n' +
          '• दूसरा पद a₂ = S₂ − S₁ = 4 − 3 = 1। अतः d = 1 − 3 = −2।\n' +
          '• nवाँ पद aₙ = a + (n − 1)d = 3 + (n − 1)(−2) = 5 − 2n।\n' +
          '• 10वाँ पद a₁₀ = 5 − 2(10) = −15।',
        a_en:
          'Sₙ = 4n − n².\n' +
          '• a₁ = S₁ = 3; S₂ = 4(2) − 4 = 4; a₂ = S₂ − S₁ = 1 ⇒ d = −2.\n' +
          '• aₙ = 3 + (n − 1)(−2) = 5 − 2n.\n' +
          '• a₁₀ = 5 − 20 = −15.',
      },
    ],
    important_board: [
      {
        q_hi: 'AP: 3, 8, 13, ..., 253 में अंतिम पद से 20वाँ पद ज्ञात कीजिए।',
        q_en: 'Find the 20th term from the last term of the AP: 3, 8, 13, ..., 253.',
        a_hi: 'उल्टी AP: 253, 248, ..., 3 (यहाँ प्रथम पद l = 253, नया सार्व अंतर = −5)।\nअंत से 20वाँ पद = 253 + 19(−5) = 253 − 95 = 158।',
        a_en: 'Reversing the AP: first term = 253, d = −5.\n20th term from end = 253 + 19(−5) = 158.',
      },
    ],
    mcqs: [
      {
        q_hi: 'AP: 10, 7, 4, ... का 30वाँ पद है:',
        q_en: 'The 30th term of the AP: 10, 7, 4, ... is:',
        options_hi: ['97', '77', '−77', '−87'],
        options_en: ['97', '77', '−77', '−87'],
        correct: 'C',
        exp_hi: 'a = 10, d = −3 ⇒ a₃₀ = 10 + 29(−3) = 10 − 87 = −77।',
        exp_en: 'a₃₀ = 10 + 29(−3) = −77.',
      },
      {
        q_hi: 'प्रथम 100 प्राकृत संख्याओं का योग है:',
        q_en: 'The sum of the first 100 natural numbers is:',
        options_hi: ['5000', '5050', '5100', '4950'],
        options_en: ['5000', '5050', '5100', '4950'],
        correct: 'B',
        exp_hi: 'S₁₀₀ = 100 × 101 / 2 = 5050।',
        exp_en: 'n(n + 1)/2 = 100 × 101 / 2 = 5050.',
      },
      {
        q_hi: 'यदि 2k, 3k + 1, 5k AP में हों, तो k का मान है:',
        q_en: 'If 2k, 3k + 1, 5k are in AP, then k equals:',
        options_hi: ['1', '2', '−2', '3'],
        options_en: ['1', '2', '−2', '3'],
        correct: 'B',
        exp_hi: '2(3k + 1) = 2k + 5k ⇒ 6k + 2 = 7k ⇒ k = 2।',
        exp_en: '2(3k + 1) = 7k ⇒ k = 2.',
      },
      {
        q_hi: 'AP: −3, −1/2, 2, ... का सार्व अंतर d है:',
        q_en: 'The common difference of AP: −3, −1/2, 2, ... is:',
        options_hi: ['−5/2', '5/2', '2', '−2'],
        options_en: ['−5/2', '5/2', '2', '−2'],
        correct: 'B',
        exp_hi: 'd = −1/2 − (−3) = 5/2।',
        exp_en: 'd = −1/2 − (−3) = 5/2.',
      },
    ],
    summary_hi: 'aₙ = a + (n − 1)d तथा Sₙ = (n/2)[2a + (n − 1)d] दोनों सूत्रों पर सीधा और व्यावहारिक अभ्यास पूरे अंक दिलाता है।',
    summary_en: 'Mastering the nth-term and sum-of-n-terms formulas covers all UP Board AP questions.',
  },

  // Chapter 6: Triangles
  {
    subject_id: 'maths',
    chapter_number: 6,
    notes_hi:
      'दो बहुभुज समरूप (Similar) होते हैं यदि उनके संगत कोण बराबर हों और संगत भुजाएँ समानुपाती हों।\n\n' +
      '1. आधारभूत समानुपातिकता प्रमेय (थेल्स प्रमेय / BPT):\n' +
      'यदि किसी त्रिभुज की एक भुजा के समांतर अन्य दो भुजाओं को भिन्न बिंदुओं पर प्रतिच्छेद करने के लिए रेखा खींची जाए, तो अन्य दो भुजाएँ एक ही अनुपात में विभाजित होती हैं। (DE ∥ BC ⇒ AD/DB = AE/EC)\n' +
      '• विलोम (Converse of BPT): यदि AD/DB = AE/EC हो, तो DE ∥ BC।\n\n' +
      '2. त्रिभुजों की समरूपता कसौटियाँ:\n' +
      '• AAA / AA समरूपता कसौटी\n' +
      '• SSS समरूपता कसौटी (तीनों संगत भुजाएँ समानुपाती)\n' +
      '• SAS समरूपता कसौटी (दो भुजाएँ समानुपाती व उनके बीच का कोण बराबर)।',
    notes_en:
      'Two polygons are similar if their corresponding angles are equal and corresponding sides are in the same ratio.\n\n' +
      '1. Basic Proportionality Theorem (Thales Theorem / BPT):\n' +
      'If a line is drawn parallel to one side of a triangle to intersect the other two sides at distinct points, the other two sides are divided in the same ratio (DE ∥ BC ⇒ AD/DB = AE/EC).\n' +
      '• Converse of BPT: If AD/DB = AE/EC, then DE ∥ BC.\n\n' +
      '2. Criteria for Similarity of Triangles:\n' +
      '• AAA / AA Similarity Criterion\n' +
      '• SSS Similarity Criterion\n' +
      '• SAS Similarity Criterion.',
    definitions_hi:
      '• समरूप आकृतियाँ (~): समान आकार (Shape), परंतु माप (Size) समान होना आवश्यक नहीं। सभी वृत्त, सभी वर्ग और सभी समबाहु त्रिभुज समरूप होते हैं।\n' +
      '• सर्वांगसम आकृतियाँ (≅): समान आकार और समान माप। प्रत्येक सर्वांगसम आकृति समरूप होती है, परंतु विलोम सत्य नहीं।',
    definitions_en:
      '• Similar figures (~): Same shape, not necessarily same size (all circles, squares, equilateral triangles).\n' +
      '• Congruent figures (≅): Same shape and same size. All congruent figures are similar, but not vice versa.',
    short_2m: [
      {
        q_hi: 'ΔABC में DE ∥ BC है। यदि AD = 1.5 cm, DB = 3 cm और AE = 1 cm हो, तो EC ज्ञात कीजिए।',
        q_en: 'In ΔABC, DE ∥ BC. If AD = 1.5 cm, DB = 3 cm, and AE = 1 cm, find EC.',
        a_hi: 'थेल्स प्रमेय (BPT) से: AD/DB = AE/EC ⇒ 1.5/3 = 1/EC ⇒ 1/2 = 1/EC ⇒ EC = 2 cm।',
        a_en: 'By BPT: AD/DB = AE/EC ⇒ 1.5/3 = 1/EC ⇒ EC = 2 cm.',
      },
      {
        q_hi: 'यदि ΔABC ~ ΔPQR, ∠A = 47° तथा ∠Q = 83° हो, तो ∠C ज्ञात कीजिए।',
        q_en: 'If ΔABC ~ ΔPQR, ∠A = 47° and ∠Q = 83°, find ∠C.',
        a_hi: 'समरूपता से ∠B = ∠Q = 83°।\nΔABC में ∠C = 180° − (47° + 83°) = 180° − 130° = 50°।',
        a_en: '∠B = ∠Q = 83°. In ΔABC, ∠C = 180° − (47° + 83°) = 50°.',
      },
    ],
    medium_3m: [
      {
        q_hi: '90 cm लंबाई वाली एक लड़की बल्ब लगे खंभे के आधार से 1.2 m/s की चाल से दूर जा रही है। यदि बल्ब भूमि से 3.6 m ऊँचा है, तो 4 सेकंड बाद छाया की लंबाई ज्ञात कीजिए।',
        q_en: 'A girl of height 90 cm walks away from the base of a 3.6 m lamp-post at 1.2 m/s. Find the length of her shadow after 4 seconds.',
        a_hi: '4 सेकंड में चली दूरी = 1.2 × 4 = 4.8 m। लड़की की ऊँचाई = 0.9 m। माना छाया = x m।\nसमरूप त्रिभुजों (AA कसौटी) से: 3.6 / 0.9 = (4.8 + x) / x ⇒ 4x = 4.8 + x ⇒ 3x = 4.8 ⇒ x = 1.6 m।',
        a_en: 'Distance in 4 s = 4.8 m, girl height = 0.9 m, shadow = x.\nBy AA similarity: 3.6/0.9 = (4.8 + x)/x ⇒ 3x = 4.8 ⇒ x = 1.6 m.',
      },
    ],
    long_5m: [
      {
        q_hi: 'आधारभूत समानुपातिकता प्रमेय (थेल्स प्रमेय) का कथन लिखिए और सिद्ध कीजिए।',
        q_en: 'State and prove the Basic Proportionality Theorem (Thales Theorem).',
        a_hi:
          'कथन: यदि किसी त्रिभुज की एक भुजा के समांतर अन्य दो भुजाओं को काटती रेखा खींची जाए, तो वह उन्हें समान अनुपात में विभाजित करती है।\n' +
          'दिया है: ΔABC में DE ∥ BC। सिद्ध करना है: AD/DB = AE/EC।\n' +
          'रचना: BE और CD को मिलाइए; DM ⊥ AC तथा EN ⊥ AB खींचिए।\n' +
          'उपपत्ति:\nar(ΔADE)/ar(ΔBDE) = (½ × AD × EN)/(½ × DB × EN) = AD/DB ...(1)\n' +
          'ar(ΔADE)/ar(ΔDEC) = (½ × AE × DM)/(½ × EC × DM) = AE/EC ...(2)\n' +
          'चूँकि ΔBDE और ΔDEC एक ही आधार DE तथा समांतर रेखाओं DE व BC के बीच हैं, अतः ar(ΔBDE) = ar(ΔDEC)।\n' +
          '(1) और (2) से: AD/DB = AE/EC। इति सिद्धम्।',
        a_en:
          'Statement: A line parallel to one side of a triangle divides the other two sides in the same ratio.\n' +
          'Given: ΔABC with DE ∥ BC. To prove: AD/DB = AE/EC.\n' +
          'Construction: Join BE, CD; draw EN ⊥ AB and DM ⊥ AC.\n' +
          'Proof: ar(ΔADE)/ar(ΔBDE) = AD/DB and ar(ΔADE)/ar(ΔDEC) = AE/EC.\n' +
          'Since ΔBDE and ΔDEC share base DE between parallels DE and BC, ar(ΔBDE) = ar(ΔDEC).\n' +
          'Hence AD/DB = AE/EC. Q.E.D.',
      },
    ],
    important_board: [
      {
        q_hi: 'एक समलंब ABCD जिसमें AB ∥ DC है, के विकर्ण AC और BD परस्पर O पर प्रतिच्छेद करते हैं। दर्शाइए कि OA/OB = OC/OD।',
        q_en: 'Diagonals AC and BD of a trapezium ABCD with AB ∥ DC intersect at O. Show that OA/OB = OC/OD.',
        a_hi: 'ΔOAB और ΔOCD में: ∠OAB = ∠OCD (एकांतर कोण), ∠OBA = ∠ODC (एकांतर कोण), ∠AOB = ∠COD (शीर्षाभिमुख कोण)।\nAA समरूपता से ΔOAB ~ ΔOCD ⇒ OA/OC = OB/OD ⇒ OA/OB = OC/OD।',
        a_en: 'In ΔOAB and ΔOCD, alternate angles are equal since AB ∥ DC ⇒ ΔOAB ~ ΔOCD (AA) ⇒ OA/OC = OB/OD ⇒ OA/OB = OC/OD.',
      },
    ],
    mcqs: [
      {
        q_hi: 'सभी समबाहु त्रिभुज सदैव होते हैं:',
        q_en: 'All equilateral triangles are always:',
        options_hi: ['सर्वांगसम', 'समरूप', 'समकोण', 'इनमें से कोई नहीं'],
        options_en: ['Congruent', 'Similar', 'Right-angled', 'None of these'],
        correct: 'B',
        exp_hi: 'प्रत्येक समबाहु त्रिभुज के तीनों कोण 60° होते हैं, अतः वे सदैव AA कसौटी से समरूप होते हैं।',
        exp_en: 'All angles are 60°, so all equilateral triangles are similar by AA.',
      },
      {
        q_hi: 'ΔABC में DE ∥ BC, AD = 2 cm, DB = 6 cm, AE = 3 cm तो AC का मान है:',
        q_en: 'In ΔABC with DE ∥ BC, AD = 2 cm, DB = 6 cm, AE = 3 cm, then AC is:',
        options_hi: ['9 cm', '12 cm', '6 cm', '8 cm'],
        options_en: ['9 cm', '12 cm', '6 cm', '8 cm'],
        correct: 'B',
        exp_hi: 'AD/DB = AE/EC ⇒ 2/6 = 3/EC ⇒ EC = 9 cm। अतः AC = AE + EC = 3 + 9 = 12 cm।',
        exp_en: 'EC = 9 cm, so AC = 3 + 9 = 12 cm.',
      },
      {
        q_hi: 'यदि ΔABC ~ ΔDEF तथा AB/DE = 2/3, तो परिमाप(ΔABC) : परिमाप(ΔDEF) होगा:',
        q_en: 'If ΔABC ~ ΔDEF and AB/DE = 2/3, then Perimeter(ΔABC) : Perimeter(ΔDEF) is:',
        options_hi: ['4:9', '2:3', '3:2', '9:4'],
        options_en: ['4:9', '2:3', '3:2', '9:4'],
        correct: 'B',
        exp_hi: 'समरूप त्रिभुजों के परिमापों का अनुपात संगत भुजाओं के अनुपात के बराबर होता है (2:3)।',
        exp_en: 'Ratio of perimeters of similar triangles equals the ratio of corresponding sides (2:3).',
      },
      {
        q_hi: 'निम्न में से कौन-सी त्रिभुज समरूपता की कसौटी नहीं है?',
        q_en: 'Which of the following is NOT a similarity criterion for triangles?',
        options_hi: ['AA', 'SSS', 'SAS', 'SSA'],
        options_en: ['AA', 'SSS', 'SAS', 'SSA'],
        correct: 'D',
        exp_hi: 'त्रिभुजों की समरूपता कसौटियाँ AAA/AA, SSS तथा SAS हैं; SSA कसौटी नहीं है।',
        exp_en: 'Valid criteria are AA/AAA, SSS, and SAS; SSA is not a similarity criterion.',
      },
    ],
    summary_hi: 'थेल्स प्रमेय (BPT) की उपपत्ति तथा AA, SSS, SAS समरूपता कसौटियों के अनुप्रयोग ज्यामिति में सर्वाधिक पूछे जाते हैं।',
    summary_en: 'Thales Theorem (BPT) proof and applications of AA, SSS, and SAS similarity criteria are high-scoring board topics.',
  },

  // Chapter 7: Coordinate Geometry
  {
    subject_id: 'maths',
    chapter_number: 7,
    notes_hi:
      'निर्देशांक ज्यामिति (Coordinate Geometry) में कार्तीय तल के बिंदुओं (x, y) के बीच संबंध सूत्र द्वारा ज्ञात किए जाते हैं।\n\n' +
      'प्रमुख सूत्र:\n' +
      '1. दूरी सूत्र (Distance Formula):\n' +
      '   P(x₁, y₁) और Q(x₂, y₂) के बीच दूरी PQ = √[(x₂ − x₁)² + (y₂ − y₁)²]\n' +
      '   • मूल बिंदु (0, 0) से बिंदु (x, y) की दूरी = √(x² + y²)।\n\n' +
      '2. विभाजन सूत्र (Section Formula — अंतः विभाजन):\n' +
      '   बिंदु (x₁, y₁) और (x₂, y₂) को m₁ : m₂ के अनुपात में विभाजित करने वाला बिंदु:\n' +
      '   P(x, y) = ( (m₁x₂ + m₂x₁)/(m₁ + m₂),  (m₁y₂ + m₂y₁)/(m₁ + m₂) )\n\n' +
      '3. मध्य-बिंदु सूत्र (Midpoint Formula):\n' +
      '   M = ( (x₁ + x₂)/2,  (y₁ + y₂)/2 )।\n' +
      '4. संरेखी बिंदु (Collinear): AB + BC = AC होने पर A, B, C एक रेखा में होते हैं।',
    notes_en:
      'Coordinate Geometry connects algebraic equations with geometric points (x, y) on the Cartesian plane.\n\n' +
      'Key Formulas:\n' +
      '1. Distance Formula: PQ = √[(x₂ − x₁)² + (y₂ − y₁)²]\n' +
      '   • Distance of (x, y) from origin (0, 0) = √(x² + y²).\n' +
      '2. Section Formula (Internal division in ratio m₁ : m₂):\n' +
      '   P(x, y) = ( (m₁x₂ + m₂x₁)/(m₁ + m₂),  (m₁y₂ + m₂y₁)/(m₁ + m₂) )\n' +
      '3. Midpoint Formula: M = ( (x₁ + x₂)/2,  (y₁ + y₂)/2 ).',
    definitions_hi:
      '• भुज (Abscissa): x-निर्देशांक (y-अक्ष से दूरी)।\n' +
      '• कोटि (Ordinate): y-निर्देशांक (x-अक्ष से दूरी)।\n' +
      '• x-अक्ष पर कोई बिंदु (x, 0) तथा y-अक्ष पर कोई बिंदु (0, y) होता है।',
    definitions_en:
      '• Abscissa: x-coordinate (perpendicular distance from y-axis).\n' +
      '• Ordinate: y-coordinate (perpendicular distance from x-axis).\n' +
      '• Point on x-axis: (x, 0); Point on y-axis: (0, y).',
    short_2m: [
      {
        q_hi: 'बिंदुओं (−5, 7) और (−1, 3) के बीच की दूरी ज्ञात कीजिए।',
        q_en: 'Find the distance between the points (−5, 7) and (−1, 3).',
        a_hi: 'd = √[(−1 − (−5))² + (3 − 7)²] = √[4² + (−4)²] = √(16 + 16) = √32 = 4√2 मात्रक।',
        a_en: 'd = √[(−1 + 5)² + (3 − 7)²] = √(16 + 16) = 4√2 units.',
      },
      {
        q_hi: 'यदि वृत्त के व्यास AB के केंद्र (2, −3) तथा B(1, 4) हैं, तो A के निर्देशांक ज्ञात कीजिए।',
        q_en: 'Find coordinates of A if AB is a diameter of a circle with centre (2, −3) and B(1, 4).',
        a_hi: 'मध्य-बिंदु सूत्र से: (x + 1)/2 = 2 ⇒ x = 3; (y + 4)/2 = −3 ⇒ y = −10।\nअतः A = (3, −10)।',
        a_en: '(x + 1)/2 = 2 ⇒ x = 3; (y + 4)/2 = −3 ⇒ y = −10. Thus A(3, −10).',
      },
    ],
    medium_3m: [
      {
        q_hi: 'x-अक्ष पर वह बिंदु ज्ञात कीजिए जो (2, −5) और (−2, 9) से समदूरस्थ है।',
        q_en: 'Find the point on the x-axis which is equidistant from (2, −5) and (−2, 9).',
        a_hi: 'माना बिंदु P(x, 0) है। PA² = PB²।\n(x − 2)² + (0 + 5)² = (x + 2)² + (0 − 9)²\n⇒ x² − 4x + 4 + 25 = x² + 4x + 4 + 81 ⇒ −8x = 56 ⇒ x = −7।\nअभीष्ट बिंदु = (−7, 0)।',
        a_en: 'Let P(x, 0). (x − 2)² + 25 = (x + 2)² + 81 ⇒ −8x = 56 ⇒ x = −7. Point is (−7, 0).',
      },
    ],
    long_5m: [
      {
        q_hi: 'वह अनुपात ज्ञात कीजिए जिसमें बिंदुओं A(1, −5) और B(−4, 5) को मिलाने वाला रेखाखंड x-अक्ष से विभाजित होता है। इस विभाजन बिंदु के निर्देशांक भी ज्ञात कीजिए।',
        q_en: 'Find the ratio in which the line segment joining A(1, −5) and B(−4, 5) is divided by the x-axis. Also find the coordinates of the point of division.',
        a_hi:
          'माना x-अक्ष रेखाखंड AB को k : 1 के अनुपात में बिंदु P(x, 0) पर विभाजित करता है।\n' +
          'विभाजन सूत्र से y-निर्देशांक: (5k + (−5)(1)) / (k + 1) = 0\n' +
          '⇒ 5k − 5 = 0 ⇒ k = 1। अतः अनुपात = 1 : 1।\n' +
          'x-निर्देशांक = (−4(1) + 1(1)) / (1 + 1) = −3/2।\n' +
          'अतः विभाजन बिंदु के निर्देशांक = (−3/2, 0)।',
        a_en:
          'Let ratio be k : 1 at P(x, 0).\n' +
          'y-coordinate = (5k − 5)/(k + 1) = 0 ⇒ k = 1 (ratio 1 : 1).\n' +
          'x-coordinate = (−4 + 1)/2 = −3/2.\n' +
          'Point of division is (−3/2, 0).',
      },
    ],
    important_board: [
      {
        q_hi: 'बिंदुओं (4, −1) और (−2, −3) को जोड़ने वाले रेखाखंड को समत्रिभाजित करने वाले बिंदुओं के निर्देशांक ज्ञात कीजिए।',
        q_en: 'Find the coordinates of the points of trisection of the line segment joining (4, −1) and (−2, −3).',
        a_hi: 'प्रथम बिंदु P (1:2 अनुपात में): ((1(−2)+2(4))/3, (1(−3)+2(−1))/3) = (2, −5/3)।\nद्वितीय बिंदु Q (2:1 अनुपात में): ((2(−2)+1(4))/3, (2(−3)+1(−1))/3) = (0, −7/3)।',
        a_en: 'P (ratio 1:2) = (2, −5/3); Q (ratio 2:1) = (0, −7/3).',
      },
    ],
    mcqs: [
      {
        q_hi: 'बिंदु (3, 4) की मूल बिंदु से दूरी है:',
        q_en: 'The distance of point (3, 4) from the origin is:',
        options_hi: ['3', '4', '5', '7'],
        options_en: ['3', '4', '5', '7'],
        correct: 'C',
        exp_hi: '√(3² + 4²) = √25 = 5 मात्रक।',
        exp_en: '√(3² + 4²) = 5 units.',
      },
      {
        q_hi: 'बिंदु (−3, 5) की x-अक्ष से लम्बवत् दूरी है:',
        q_en: 'The perpendicular distance of (−3, 5) from the x-axis is:',
        options_hi: ['−3', '3', '5', '8'],
        options_en: ['−3', '3', '5', '8'],
        correct: 'C',
        exp_hi: 'x-अक्ष से दूरी = |y-निर्देशांक| = 5।',
        exp_en: 'Distance from x-axis = |y| = 5.',
      },
      {
        q_hi: 'बिंदुओं (2, 3) और (4, 1) का मध्य-बिंदु है:',
        q_en: 'The midpoint of (2, 3) and (4, 1) is:',
        options_hi: ['(3, 2)', '(2, 3)', '(6, 4)', '(1, 1)'],
        options_en: ['(3, 2)', '(2, 3)', '(6, 4)', '(1, 1)'],
        correct: 'A',
        exp_hi: '((2+4)/2, (3+1)/2) = (3, 2)।',
        exp_en: '((2+4)/2, (3+1)/2) = (3, 2).',
      },
      {
        q_hi: 'यदि A(1, 2), B(4, y), C(x, 6), D(3, 5) समांतर चतुर्भुज के शीर्ष हों, तो (x, y) है:',
        q_en: 'If A(1, 2), B(4, y), C(x, 6), D(3, 5) form a parallelogram, then (x, y) is:',
        options_hi: ['(6, 3)', '(3, 6)', '(5, 4)', '(6, 4)'],
        options_en: ['(6, 3)', '(3, 6)', '(5, 4)', '(6, 4)'],
        correct: 'A',
        exp_hi: 'विकर्णों के मध्य-बिंदु समान होते हैं: (1+x)/2 = 7/2 ⇒ x = 6; (2+6)/2 = (y+5)/2 ⇒ y = 3।',
        exp_en: 'Midpoints of diagonals coincide: 1+x = 7 ⇒ x = 6; 8 = y+5 ⇒ y = 3.',
      },
    ],
    summary_hi: 'दूरी सूत्र, मध्य-बिंदु सूत्र तथा विभाजन सूत्र (k:1 विधि सहित) से इस अध्याय के प्रत्येक बोर्ड प्रश्न को आसानी से हल किया जा सकता है।',
    summary_en: 'Distance, midpoint, and section formulas (including the k:1 ratio trick) cover every board question from Coordinate Geometry.',
  },

  // Chapter 8: Introduction to Trigonometry
  {
    subject_id: 'maths',
    chapter_number: 8,
    notes_hi:
      'त्रिकोणमिति में समकोण त्रिभुज की भुजाओं (लम्ब P, आधार B, कर्ण H) और न्यूनकोण θ के बीच 6 अनुपात परिभाषित हैं।\n\n' +
      '1. त्रिकोणमितीय अनुपात (लम्ब/कर्ण/आधार):\n' +
      '• sin θ = P/H,  cos θ = B/H,  tan θ = P/B = sin θ / cos θ\n' +
      '• cosec θ = 1/sin θ,  sec θ = 1/cos θ,  cot θ = 1/tan θ\n\n' +
      '2. मानक कोणों (0°, 30°, 45°, 60°, 90°) के मान:\n' +
      '• sin: 0, 1/2, 1/√2, √3/2, 1\n' +
      '• cos: 1, √3/2, 1/√2, 1/2, 0\n' +
      '• tan: 0, 1/√3, 1, √3, अपरिभाषित\n\n' +
      '3. तीन प्रमुख त्रिकोणमितीय सर्वसमिकाएँ:\n' +
      '• sin²θ + cos²θ = 1\n' +
      '• 1 + tan²θ = sec²θ\n' +
      '• 1 + cot²θ = cosec²θ।',
    notes_en:
      'Trigonometry relates the acute angle θ of a right triangle to ratios of its Perpendicular (P), Base (B), and Hypotenuse (H).\n\n' +
      '1. Ratios: sin θ = P/H, cos θ = B/H, tan θ = P/B; cosec θ = 1/sin θ, sec θ = 1/cos θ, cot θ = 1/tan θ.\n' +
      '2. Standard Angles: 0°, 30°, 45°, 60°, 90° table.\n' +
      '3. Fundamental Identities:\n' +
      '• sin²θ + cos²θ = 1\n' +
      '• 1 + tan²θ = sec²θ\n' +
      '• 1 + cot²θ = cosec²θ.',
    definitions_hi:
      '• पाइथागोरस प्रमेय: H² = P² + B²।\n' +
      '• सर्वसमिका (Identity): ऐसा समीकरण जो चर के सभी अनुमत मानों के लिए सत्य हो।\n' +
      '• याद रखने की ट्रिक: लाल / कका (LAL/KKA) या SOH-CAH-TOA।',
    definitions_en:
      '• Pythagoras Theorem: H² = P² + B².\n' +
      '• Trigonometric Identity: Equation true for all permissible angle values.\n' +
      '• Mnemonic: SOH-CAH-TOA.',
    short_2m: [
      {
        q_hi: 'यदि sin A = 3/4 हो, तो cos A और tan A का मान ज्ञात कीजिए।',
        q_en: 'If sin A = 3/4, calculate cos A and tan A.',
        a_hi: 'लम्ब = 3k, कर्ण = 4k ⇒ आधार = √(16k² − 9k²) = √7 k।\nअतः cos A = √7/4 तथा tan A = 3/√7।',
        a_en: 'P = 3k, H = 4k ⇒ B = √7 k. Hence cos A = √7/4 and tan A = 3/√7.',
      },
      {
        q_hi: 'मान ज्ञात कीजिए: 2 tan²45° + cos²30° − sin²60°।',
        q_en: 'Evaluate: 2 tan²45° + cos²30° − sin²60°.',
        a_hi: '2(1)² + (√3/2)² − (√3/2)² = 2 + 3/4 − 3/4 = 2।',
        a_en: '2(1)² + (√3/2)² − (√3/2)² = 2.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'यदि tan(A + B) = √3 और tan(A − B) = 1/√3 (0° < A + B ≤ 90°, A > B), तो A और B ज्ञात कीजिए।',
        q_en: 'If tan(A + B) = √3 and tan(A − B) = 1/√3 (0° < A + B ≤ 90°, A > B), find A and B.',
        a_hi: 'A + B = 60° ...(1) तथा A − B = 30° ...(2)।\nजोड़ने पर 2A = 90° ⇒ A = 45°; घटाने पर B = 15°।',
        a_en: 'A + B = 60° and A − B = 30° ⇒ A = 45°, B = 15°.',
      },
    ],
    long_5m: [
      {
        q_hi: 'सिद्ध कीजिए: √[(1 + sin A)/(1 − sin A)] = sec A + tan A।',
        q_en: 'Prove that: √[(1 + sin A)/(1 − sin A)] = sec A + tan A.',
        a_hi:
          'LHS = √[(1 + sin A)/(1 − sin A)]\n' +
          'अंश और हर में (1 + sin A) से गुणा करने पर:\n' +
          '= √[(1 + sin A)² / (1 − sin²A)]\n' +
          '= √[(1 + sin A)² / cos²A]   (चूँकि 1 − sin²A = cos²A)\n' +
          '= (1 + sin A) / cos A\n' +
          '= 1/cos A + sin A/cos A = sec A + tan A = RHS। इति सिद्धम्।',
        a_en:
          'LHS = √[(1 + sin A)/(1 − sin A)]\n' +
          'Multiply numerator & denominator by (1 + sin A):\n' +
          '= √[(1 + sin A)² / cos²A] = (1 + sin A)/cos A = sec A + tan A = RHS.',
      },
    ],
    important_board: [
      {
        q_hi: 'सिद्ध कीजिए: (sin A + cosec A)² + (cos A + sec A)² = 7 + tan²A + cot²A।',
        q_en: 'Prove that: (sin A + cosec A)² + (cos A + sec A)² = 7 + tan²A + cot²A.',
        a_hi: 'LHS = (sin²A + cos²A) + 2 sin A cosec A + 2 cos A sec A + cosec²A + sec²A\n= 1 + 2 + 2 + (1 + cot²A) + (1 + tan²A) = 7 + tan²A + cot²A = RHS।',
        a_en: 'Expanding and using sin·cosec = 1, cos·sec = 1, cosec² = 1+cot², sec² = 1+tan² gives 7 + tan²A + cot²A.',
      },
    ],
    mcqs: [
      {
        q_hi: '9 sec²A − 9 tan²A का मान है:',
        q_en: 'The value of 9 sec²A − 9 tan²A is:',
        options_hi: ['1', '9', '8', '0'],
        options_en: ['1', '9', '8', '0'],
        correct: 'B',
        exp_hi: '9(sec²A − tan²A) = 9(1) = 9।',
        exp_en: '9(sec²A − tan²A) = 9(1) = 9.',
      },
      {
        q_hi: '2 tan 30° / (1 + tan²30°) बराबर है:',
        q_en: '2 tan 30° / (1 + tan²30°) equals:',
        options_hi: ['sin 60°', 'cos 60°', 'tan 60°', 'sin 30°'],
        options_en: ['sin 60°', 'cos 60°', 'tan 60°', 'sin 30°'],
        correct: 'A',
        exp_hi: '(2/√3) / (1 + 1/3) = (2/√3)/(4/3) = √3/2 = sin 60°।',
        exp_en: '(2/√3)/(4/3) = √3/2 = sin 60°.',
      },
      {
        q_hi: 'sin 2A = 2 sin A सत्य है जब A बराबर है:',
        q_en: 'sin 2A = 2 sin A is true when A equals:',
        options_hi: ['0°', '30°', '45°', '60°'],
        options_en: ['0°', '30°', '45°', '60°'],
        correct: 'A',
        exp_hi: 'A = 0° पर sin 0° = 0 तथा 2 sin 0° = 0।',
        exp_en: 'At A = 0°, sin 0° = 0 = 2 sin 0°.',
      },
      {
        q_hi: '(1 + tan²A)/(1 + cot²A) बराबर है:',
        q_en: '(1 + tan²A)/(1 + cot²A) equals:',
        options_hi: ['sec²A', '−1', 'cot²A', 'tan²A'],
        options_en: ['sec²A', '−1', 'cot²A', 'tan²A'],
        correct: 'D',
        exp_hi: 'sec²A / cosec²A = sin²A / cos²A = tan²A।',
        exp_en: 'sec²A / cosec²A = tan²A.',
      },
    ],
    summary_hi: 'त्रिकोणमितीय अनुपात, 0° से 90° की मान सारणी तथा तीनों मूल सर्वसमिकाओं पर सिद्ध करने वाले प्रश्न बोर्ड में अनिवार्य रूप से आते हैं।',
    summary_en: 'Standard angle table and proving identities using the three Pythagorean identities are must-master board topics.',
  },

  // Chapter 9: Some Applications of Trigonometry
  {
    subject_id: 'maths',
    chapter_number: 9,
    notes_hi:
      'ऊँचाई और दूरी (Heights and Distances) में बिना प्रत्यक्ष मापे मीनार, भवन, वृक्ष या हवाई जहाज की ऊँचाई और दूरी त्रिकोणमिति से ज्ञात की जाती है।\n\n' +
      '• दृष्टि रेखा (Line of Sight): प्रेक्षक की आँख से वस्तु को मिलाने वाली रेखा।\n' +
      '• उन्नयन कोण (Angle of Elevation): जब वस्तु क्षैतिज स्तर से ऊपर हो।\n' +
      '• अवनमन कोण (Angle of Depression): जब वस्तु क्षैतिज स्तर से नीचे हो। एकांतर कोण नियम से अवनमन कोण = उन्नयन कोण।\n' +
      '• हल करने का नियम: पहले स्वच्छ नामांकित समकोण त्रिभुज का चित्र बनाएँ, फिर tan 30° = 1/√3, tan 45° = 1, tan 60° = √3, sin 30° = 1/2 आदि का प्रयोग करें।',
    notes_en:
      'Applications of Trigonometry solve real-world height and distance problems using right triangles.\n\n' +
      '• Line of Sight: Line joining the observer’s eye to the object viewed.\n' +
      '• Angle of Elevation: Angle above horizontal when looking up.\n' +
      '• Angle of Depression: Angle below horizontal when looking down (equals alternate interior angle of elevation).\n' +
      '• Key step: Always draw a labelled diagram before applying tan, sin, or cos ratios for 30°, 45°, 60°.',
    definitions_hi:
      '• tan 30° = 1/√3, tan 45° = 1, tan 60° = √3।\n' +
      '• √3 ≈ 1.732, √2 ≈ 1.414।\n' +
      '• जब किसी खंभे की छाया उसकी ऊँचाई के बराबर हो, तो सूर्य का उन्नयन कोण 45° होता है।',
    definitions_en:
      '• tan 30° = 1/√3, tan 45° = 1, tan 60° = √3.\n' +
      '• When shadow length equals height, sun’s angle of elevation is 45°.',
    short_2m: [
      {
        q_hi: 'भूमि के एक बिंदु से, जो मीनार के पाद से 30 m दूर है, मीनार के शिखर का उन्नयन कोण 30° है। मीनार की ऊँचाई ज्ञात कीजिए।',
        q_en: 'From a point 30 m away from the foot of a tower, the angle of elevation of its top is 30°. Find the height of the tower.',
        a_hi: 'tan 30° = h / 30 ⇒ 1/√3 = h/30 ⇒ h = 30/√3 = 10√3 m।',
        a_en: 'tan 30° = h/30 ⇒ h = 30/√3 = 10√3 m.',
      },
      {
        q_hi: 'यदि एक ऊर्ध्वाधर स्तंभ की छाया की लंबाई स्तंभ की ऊँचाई की √3 गुनी है, तो सूर्य का उन्नयन कोण ज्ञात कीजिए।',
        q_en: 'If the shadow of a vertical pole is √3 times its height, find the sun’s angle of elevation.',
        a_hi: 'tan θ = h / (√3 h) = 1/√3 = tan 30° ⇒ θ = 30°।',
        a_en: 'tan θ = h/(√3 h) = 1/√3 ⇒ θ = 30°.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'आँधी आने से एक पेड़ टूट जाता है और टूटा भाग भूमि को 30° कोण पर छूता है। पेड़ के पाद से छूने वाले बिंदु की दूरी 8 m है। पेड़ की कुल ऊँचाई ज्ञात कीजिए।',
        q_en: 'A tree breaks due to storm so the broken top touches the ground at 30° at a distance of 8 m from its foot. Find the original height of the tree.',
        a_hi: 'खड़ा भाग h₁: tan 30° = h₁/8 ⇒ h₁ = 8/√3 m।\nटूटा भाग (कर्ण) h₂: cos 30° = 8/h₂ ⇒ √3/2 = 8/h₂ ⇒ h₂ = 16/√3 m।\nकुल ऊँचाई = 8/√3 + 16/√3 = 24/√3 = 8√3 m।',
        a_en: 'Standing part = 8/√3 m; broken part = 16/√3 m. Total height = 24/√3 = 8√3 m.',
      },
    ],
    long_5m: [
      {
        q_hi: '7 m ऊँचे भवन के शिखर से एक केबल टॉवर के शिखर का उन्नयन कोण 60° है और इसके पाद का अवनमन कोण 45° है। टॉवर की ऊँचाई ज्ञात कीजिए।',
        q_en: 'From the top of a 7 m high building, the angle of elevation of the top of a cable tower is 60° and the angle of depression of its foot is 45°. Determine the height of the tower.',
        a_hi:
          'माना भवन AB = 7 m तथा टॉवर CD है। क्षैतिज दूरी BD = AE = x।\n' +
          'समकोण ΔABD में: tan 45° = 7/x ⇒ 1 = 7/x ⇒ x = 7 m।\n' +
          'समकोण ΔACE में (जहाँ CE = h − 7): tan 60° = CE / AE ⇒ √3 = CE / 7 ⇒ CE = 7√3 m।\n' +
          'अतः टॉवर की कुल ऊँचाई CD = 7 + 7√3 = 7(√3 + 1) m।',
        a_en:
          'Let building AB = 7 m, distance = x.\n' +
          'In lower right triangle: tan 45° = 7/x ⇒ x = 7 m.\n' +
          'In upper right triangle: tan 60° = CE/7 ⇒ CE = 7√3 m.\n' +
          'Total height of tower = 7 + 7√3 = 7(√3 + 1) m.',
      },
    ],
    important_board: [
      {
        q_hi: 'एक 80 m चौड़ी सड़क के दोनों ओर समान ऊँचाई के दो खंभे लगे हैं। सड़क पर एक बिंदु से इनके शिखरों के उन्नयन कोण 60° और 30° हैं। खंभों की ऊँचाई तथा बिंदु की दूरी ज्ञात कीजिए।',
        q_en: 'Two poles of equal height stand on opposite sides of an 80 m wide road. From a point between them, angles of elevation of their tops are 60° and 30°. Find the height of the poles and distances of the point.',
        a_hi: 'माना ऊँचाई h और दूरियाँ x व (80 − x) हैं।\nh = x√3 तथा h = (80 − x)/√3 ⇒ 3x = 80 − x ⇒ 4x = 80 ⇒ x = 20 m।\nदूसरी दूरी = 60 m तथा ऊँचाई h = 20√3 m।',
        a_en: 'h = x√3 = (80 − x)/√3 ⇒ 4x = 80 ⇒ x = 20 m, other distance = 60 m, height h = 20√3 m.',
      },
    ],
    mcqs: [
      {
        q_hi: 'यदि किसी मीनार की ऊँचाई और उसकी छाया की लंबाई समान हो, तो सूर्य का उन्नयन कोण होगा:',
        q_en: 'If the height of a tower equals the length of its shadow, the sun’s angle of elevation is:',
        options_hi: ['30°', '45°', '60°', '90°'],
        options_en: ['30°', '45°', '60°', '90°'],
        correct: 'B',
        exp_hi: 'tan θ = h/h = 1 ⇒ θ = 45°।',
        exp_en: 'tan θ = h/h = 1 ⇒ θ = 45°.',
      },
      {
        q_hi: 'मीनार की ओर बढ़ने पर उसके शिखर का उन्नयन कोण:',
        q_en: 'On walking towards a tower, the angle of elevation of its top:',
        options_hi: ['बढ़ता है', 'घटता है', 'समान रहता है', 'शून्य हो जाता है'],
        options_en: ['Increases', 'Decreases', 'Remains constant', 'Becomes zero'],
        correct: 'A',
        exp_hi: 'दूरी घटने पर tan θ = h/d बढ़ता है, अतः उन्नयन कोण बढ़ता है।',
        exp_en: 'As distance decreases, tan θ = h/d increases, so elevation angle increases.',
      },
      {
        q_hi: '20 m लंबी डोरी से उड़ती पतंग भूमि के साथ 30° का कोण बनाती है। पतंग की ऊँचाई है:',
        q_en: 'A kite flying on a 20 m taut string makes 30° with the ground. Its height is:',
        options_hi: ['10 m', '10√3 m', '20√3 m', '5 m'],
        options_en: ['10 m', '10√3 m', '20√3 m', '5 m'],
        correct: 'A',
        exp_hi: 'sin 30° = h/20 ⇒ 1/2 = h/20 ⇒ h = 10 m।',
        exp_en: 'h = 20 sin 30° = 10 m.',
      },
      {
        q_hi: 'अवनमन कोण सदैव बराबर होता है:',
        q_en: 'Angle of depression is always equal to:',
        options_hi: ['90°', 'एकांतर उन्नयन कोण के', '0°', '180° − उन्नयन कोण'],
        options_en: ['90°', 'Alternate angle of elevation', '0°', '180° − elevation'],
        correct: 'B',
        exp_hi: 'क्षैतिज रेखाएँ समांतर होती हैं, अतः एकांतर अंतः कोण बराबर होते हैं।',
        exp_en: 'Horizontal lines are parallel, so alternate interior angles are equal.',
      },
    ],
    summary_hi: 'स्वच्छ चित्र बनाकर दो समकोण त्रिभुजों में tan 30°, tan 45°, tan 60° लगाने से 5 अंक का दीर्घ प्रश्न आसानी से हल होता है।',
    summary_en: 'Drawing neat right-triangle diagrams and applying tan 30°, 45°, 60° secures full 5-mark credit.',
  },

  // Chapter 10: Circles
  {
    subject_id: 'maths',
    chapter_number: 10,
    notes_hi:
      'वृत्त की स्पर्श रेखा (Tangent) वह रेखा है जो वृत्त को केवल एक बिंदु (स्पर्श बिंदु) पर प्रतिच्छेद करती है।\n\n' +
      'दो प्रमुख प्रमेय:\n' +
      '1. प्रमेय 10.1: वृत्त के किसी बिंदु पर स्पर्श रेखा स्पर्श बिंदु से जाने वाली त्रिज्या पर लम्ब होती है (OP ⊥ XY)।\n' +
      '2. प्रमेय 10.2: बाह्य बिंदु से वृत्त पर खींची गई दोनों स्पर्श रेखाओं की लंबाइयाँ बराबर होती हैं (PA = PB)।\n\n' +
      'महत्वपूर्ण तथ्य:\n' +
      '• वृत्त के अंदर स्थित बिंदु से 0, वृत्त पर स्थित बिंदु से 1 तथा बाह्य बिंदु से ठीक 2 स्पर्श रेखाएँ खींची जा सकती हैं।\n' +
      '• एक वृत्त की अधिकतम 2 समांतर स्पर्श रेखाएँ हो सकती हैं।\n' +
      '• बाह्य बिंदु से स्पर्श रेखाओं के बीच का कोण और केंद्र पर अंतरित कोण संपूरक (योग 180°) होते हैं।',
    notes_en:
      'A tangent to a circle is a line that intersects the circle at exactly one point (point of contact).\n\n' +
      'Two Key Theorems:\n' +
      '1. Theorem 10.1: The tangent at any point of a circle is perpendicular to the radius through the point of contact.\n' +
      '2. Theorem 10.2: The lengths of tangents drawn from an external point to a circle are equal (PA = PB).\n\n' +
      'Key Facts: 0 tangents from interior point, 1 from a point on circle, 2 from external point; at most 2 parallel tangents.',
    definitions_hi:
      '• छेदक रेखा (Secant): वृत्त को दो भिन्न बिंदुओं पर काटने वाली रेखा।\n' +
      '• स्पर्श रेखा (Tangent): वृत्त को केवल एक बिंदु पर स्पर्श करने वाली रेखा।\n' +
      '• स्पर्श बिंदु (Point of Contact): वृत्त और स्पर्श रेखा का उभयनिष्ठ बिंदु।',
    definitions_en:
      '• Secant: A line intersecting a circle at two distinct points.\n' +
      '• Tangent: A line touching a circle at exactly one point.\n' +
      '• Point of Contact: The single common point of tangent and circle.',
    short_2m: [
      {
        q_hi: 'एक बिंदु Q से वृत्त पर स्पर्श रेखा की लंबाई 24 cm तथा केंद्र से Q की दूरी 25 cm है। वृत्त की त्रिज्या ज्ञात कीजिए।',
        q_en: 'From point Q, the tangent length to a circle is 24 cm and distance from centre is 25 cm. Find the radius.',
        a_hi: 'प्रमेय 10.1 से OP ⊥ PQ। पाइथागोरस प्रमेय से: r = √(25² − 24²) = √(625 − 576) = √49 = 7 cm।',
        a_en: 'By Pythagoras theorem: r = √(25² − 24²) = √49 = 7 cm.',
      },
      {
        q_hi: 'यदि केंद्र O वाले वृत्त पर स्पर्श रेखाएँ TP और TQ इस प्रकार हैं कि ∠POQ = 110°, तो ∠PTQ ज्ञात कीजिए।',
        q_en: 'If tangents TP and TQ to a circle with centre O satisfy ∠POQ = 110°, find ∠PTQ.',
        a_hi: '∠POQ + ∠PTQ = 180° ⇒ ∠PTQ = 180° − 110° = 70°।',
        a_en: '∠PTQ = 180° − 110° = 70°.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'दो संकेंद्रीय वृत्तों की त्रिज्याएँ 5 cm तथा 3 cm हैं। बड़े वृत्त की उस जीवा की लंबाई ज्ञात कीजिए जो छोटे वृत्त को स्पर्श करती हो।',
        q_en: 'Two concentric circles have radii 5 cm and 3 cm. Find the length of the chord of the larger circle which touches the smaller circle.',
        a_hi: 'जीवा AB छोटे वृत्त को P पर स्पर्श करती है ⇒ OP ⊥ AB तथा P, AB का मध्य-बिंदु है।\nसमकोण ΔOPA में AP = √(5² − 3²) = √16 = 4 cm।\nजीवा AB = 2 × AP = 8 cm।',
        a_en: 'Half-chord AP = √(5² − 3²) = 4 cm ⇒ chord AB = 2 × 4 = 8 cm.',
      },
    ],
    long_5m: [
      {
        q_hi: 'सिद्ध कीजिए कि बाह्य बिंदु से वृत्त पर खींची गई स्पर्श रेखाओं की लंबाइयाँ बराबर होती हैं। इसका उपयोग कर सिद्ध कीजिए कि वृत्त के परिगत चतुर्भुज ABCD में AB + CD = AD + BC।',
        q_en: 'Prove that lengths of tangents drawn from an external point to a circle are equal. Use it to prove that for a quadrilateral ABCD circumscribing a circle, AB + CD = AD + BC.',
        a_hi:
          'भाग 1: केंद्र O से OA, OB, OP मिलाएँ। ∠OAP = ∠OBP = 90° (प्रमेय 10.1), OA = OB (त्रिज्या), OP = OP (उभयनिष्ठ)।\nRHS सर्वांगसमता से ΔOAP ≅ ΔOBP ⇒ PA = PB।\n\n' +
          'भाग 2: माना स्पर्श बिंदु P (AB पर), Q (BC पर), R (CD पर), S (DA पर) हैं।\nबाह्य बिंदुओं से स्पर्श रेखाएँ बराबर होती हैं: AP = AS, BP = BQ, CR = CQ, DR = DS।\nसभी को जोड़ने पर: (AP + BP) + (CR + DR) = (AS + DS) + (BQ + CQ) ⇒ AB + CD = AD + BC। इति सिद्धम्।',
        a_en:
          'Part 1: In right ΔOAP and ΔOBP, OA = OB (radii), OP = OP ⇒ ΔOAP ≅ ΔOBP (RHS) ⇒ PA = PB.\n\n' +
          'Part 2: AP = AS, BP = BQ, CR = CQ, DR = DS. Adding all four: (AP + BP) + (CR + DR) = (AS + DS) + (BQ + CQ) ⇒ AB + CD = AD + BC.',
      },
    ],
    important_board: [
      {
        q_hi: 'सिद्ध कीजिए कि किसी वृत्त के परिगत समांतर चतुर्भुज समचतुर्भुज होता है।',
        q_en: 'Prove that the parallelogram circumscribing a circle is a rhombus.',
        a_hi: 'परिगत चतुर्भुज में AB + CD = AD + BC। समांतर चतुर्भुज में AB = CD और AD = BC ⇒ 2AB = 2BC ⇒ AB = BC = CD = DA। अतः यह समचतुर्भुज है।',
        a_en: 'AB + CD = AD + BC and AB = CD, AD = BC ⇒ 2AB = 2BC ⇒ all four sides are equal, hence a rhombus.',
      },
    ],
    mcqs: [
      {
        q_hi: 'एक वृत्त की कितनी स्पर्श रेखाएँ हो सकती हैं?',
        q_en: 'How many tangents can a circle have?',
        options_hi: ['1', '2', '4', 'अपरिमित रूप से अनेक'],
        options_en: ['1', '2', '4', 'Infinitely many'],
        correct: 'D',
        exp_hi: 'वृत्त पर अनंत बिंदु होते हैं और प्रत्येक बिंदु पर एक स्पर्श रेखा खींची जा सकती है।',
        exp_en: 'A circle has infinitely many points, each having one tangent.',
      },
      {
        q_hi: 'एक वृत्त की अधिकतम कितनी समांतर स्पर्श रेखाएँ हो सकती हैं?',
        q_en: 'At most how many parallel tangents can a circle have?',
        options_hi: ['1', '2', '3', 'अनंत'],
        options_en: ['1', '2', '3', 'Infinite'],
        correct: 'B',
        exp_hi: 'किसी व्यास के दोनों सिरों पर केवल 2 समांतर स्पर्श रेखाएँ हो सकती हैं।',
        exp_en: 'Only two parallel tangents can exist at opposite ends of a diameter.',
      },
      {
        q_hi: 'स्पर्श बिंदु से जाने वाली त्रिज्या स्पर्श रेखा के साथ कितना कोण बनाती है?',
        q_en: 'The angle between a tangent and the radius through the point of contact is:',
        options_hi: ['45°', '60°', '90°', '180°'],
        options_en: ['45°', '60°', '90°', '180°'],
        correct: 'C',
        exp_hi: 'प्रमेय 10.1 के अनुसार त्रिज्या स्पर्श रेखा पर लम्ब (90°) होती है।',
        exp_en: 'By Theorem 10.1, radius is perpendicular (90°) to the tangent.',
      },
      {
        q_hi: 'यदि बाह्य बिंदु P से स्पर्श रेखाएँ PA और PB परस्पर 80° कोण पर झुकी हों, तो ∠POA बराबर है:',
        q_en: 'If tangents PA and PB from P are inclined at 80°, then ∠POA equals:',
        options_hi: ['50°', '60°', '70°', '80°'],
        options_en: ['50°', '60°', '70°', '80°'],
        correct: 'A',
        exp_hi: '∠AOB = 180° − 80° = 100°, तथा OP इसे समद्विभाजित करती है ⇒ ∠POA = 50°।',
        exp_en: '∠AOB = 100°, and OP bisects it ⇒ ∠POA = 50°.',
      },
    ],
    summary_hi: 'प्रमेय 10.1 (त्रिज्या ⊥ स्पर्श रेखा) और प्रमेय 10.2 (PA = PB) के प्रमाण तथा परिगत चतुर्भुज वाले प्रश्न बोर्ड के प्रिय प्रश्न हैं।',
    summary_en: 'Theorems 10.1 & 10.2 proofs and circumscribed quadrilateral/parallelogram problems are top board questions.',
  },

  // Chapter 11: Areas Related to Circles
  {
    subject_id: 'maths',
    chapter_number: 11,
    notes_hi:
      'त्रिज्या r तथा केंद्रीय कोण θ (अंश में) वाले वृत्त से संबंधित सभी प्रमुख क्षेत्रफल और लंबाई सूत्र:\n\n' +
      '1. वृत्त की परिधि = 2πr, वृत्त का क्षेत्रफल = πr²\n' +
      '2. त्रिज्यखंड (Sector) का क्षेत्रफल = (θ / 360°) × πr²\n' +
      '3. त्रिज्यखंड के संगत चाप की लंबाई (l) = (θ / 360°) × 2πr\n' +
      '   (संबंध: त्रिज्यखंड का क्षेत्रफल = ½ × l × r)\n' +
      '4. दीर्घ त्रिज्यखंड का क्षेत्रफल = πr² − लघु त्रिज्यखंड का क्षेत्रफल\n' +
      '5. लघु वृत्तखंड (Minor Segment) का क्षेत्रफल = त्रिज्यखंड का क्षेत्रफल − संगत त्रिभुज का क्षेत्रफल\n' +
      '   = (θ/360°)πr² − ½ r² sin θ\n' +
      '6. घड़ी की मिनट की सुई 1 मिनट में 6° का कोण बनाती है।',
    notes_en:
      'Key formulas for a circle of radius r and central angle θ (in degrees):\n\n' +
      '1. Circumference = 2πr; Area of circle = πr²\n' +
      '2. Area of sector = (θ / 360°) × πr²\n' +
      '3. Length of arc l = (θ / 360°) × 2πr  (Area of sector = ½ l r)\n' +
      '4. Area of minor segment = Area of sector − Area of corresponding triangle = (θ/360°)πr² − ½ r² sin θ\n' +
      '5. Area of major segment = πr² − Area of minor segment\n' +
      '6. Minute hand of a clock sweeps 6° per minute (30° in 5 minutes).',
    definitions_hi:
      '• त्रिज्यखंड (Sector): दो त्रिज्याओं और संगत चाप से घिरा क्षेत्र।\n' +
      '• वृत्तखंड (Segment): जीवा और संगत चाप से घिरा क्षेत्र।\n' +
      '• चतुर्थांश (Quadrant): θ = 90° वाला त्रिज्यखंड, क्षेत्रफल = ¼ πr²।',
    definitions_en:
      '• Sector: Region bounded by two radii and the corresponding arc.\n' +
      '• Segment: Region bounded by a chord and its corresponding arc.\n' +
      '• Quadrant: One-fourth of a circle (θ = 90°, area = ¼ πr²).',
    short_2m: [
      {
        q_hi: '6 cm त्रिज्या वाले वृत्त के एक त्रिज्यखंड का क्षेत्रफल ज्ञात कीजिए जिसका कोण 60° है।',
        q_en: 'Find the area of a sector of a circle of radius 6 cm with angle 60°.',
        a_hi: 'क्षेत्रफल = (60/360) × (22/7) × 6 × 6 = 132/7 cm²।',
        a_en: 'Area = (60/360) × (22/7) × 36 = 132/7 cm².',
      },
      {
        q_hi: 'एक वृत्त के चतुर्थांश का क्षेत्रफल ज्ञात कीजिए जिसकी परिधि 22 cm है।',
        q_en: 'Find the area of a quadrant of a circle whose circumference is 22 cm.',
        a_hi: '2πr = 22 ⇒ 2 × (22/7) × r = 22 ⇒ r = 7/2 cm।\nचतुर्थांश का क्षेत्रफल = ¼ × (22/7) × (7/2)² = 77/8 cm² = 9.625 cm²।',
        a_en: 'r = 7/2 cm ⇒ Area of quadrant = ¼ πr² = 77/8 = 9.625 cm².',
      },
    ],
    medium_3m: [
      {
        q_hi: 'एक घड़ी की मिनट की सुई की लंबाई 14 cm है। इस सुई द्वारा 5 मिनट में रचित क्षेत्रफल ज्ञात कीजिए।',
        q_en: 'The length of the minute hand of a clock is 14 cm. Find the area swept by it in 5 minutes.',
        a_hi: '5 मिनट में कोण θ = (360°/60) × 5 = 30°।\nक्षेत्रफल = (30/360) × (22/7) × 14 × 14 = 154/3 cm² ≈ 51.33 cm²।',
        a_en: 'Angle in 5 min = 30°. Area = (30/360) × (22/7) × 14² = 154/3 cm².',
      },
    ],
    long_5m: [
      {
        q_hi: '10 cm त्रिज्या वाले वृत्त की कोई जीवा केंद्र पर समकोण (90°) अंतरित करती है। (i) संगत लघु वृत्तखंड तथा (ii) संगत दीर्घ त्रिज्यखंड का क्षेत्रफल ज्ञात कीजिए (π = 3.14)।',
        q_en: 'A chord of a circle of radius 10 cm subtends a right angle at the centre. Find the areas of (i) minor segment and (ii) major sector (use π = 3.14).',
        a_hi:
          'r = 10 cm, θ = 90°।\n' +
          '(i) लघु त्रिज्यखंड का क्षेत्रफल = (90/360) × 3.14 × 100 = 78.5 cm²।\n' +
          'समकोण ΔOAB का क्षेत्रफल = ½ × 10 × 10 = 50 cm²।\n' +
          'लघु वृत्तखंड का क्षेत्रफल = 78.5 − 50 = 28.5 cm²।\n\n' +
          '(ii) दीर्घ त्रिज्यखंड का कोण = 360° − 90° = 270°।\n' +
          'दीर्घ त्रिज्यखंड का क्षेत्रफल = (270/360) × 3.14 × 100 = 235.5 cm²।',
        a_en:
          '(i) Minor sector area = ¼ × 3.14 × 100 = 78.5 cm²; Triangle area = ½ × 10 × 10 = 50 cm².\nMinor segment = 78.5 − 50 = 28.5 cm².\n' +
          '(ii) Major sector = (270/360) × 3.14 × 100 = 235.5 cm².',
      },
    ],
    important_board: [
      {
        q_hi: 'त्रिज्या 21 cm वाले वृत्त का एक चाप केंद्र पर 60° का कोण अंतरित करता है। चाप की लंबाई तथा संगत त्रिज्यखंड का क्षेत्रफल ज्ञात कीजिए।',
        q_en: 'An arc of a circle of radius 21 cm subtends 60° at the centre. Find arc length and sector area.',
        a_hi: 'चाप की लंबाई = (60/360) × 2 × (22/7) × 21 = 22 cm।\nत्रिज्यखंड का क्षेत्रफल = (60/360) × (22/7) × 21 × 21 = 231 cm²।',
        a_en: 'Arc length = 22 cm; Sector area = 231 cm².',
      },
    ],
    mcqs: [
      {
        q_hi: 'यदि वृत्त का परिमाप और क्षेत्रफल संख्यात्मक रूप से बराबर हों, तो त्रिज्या होगी:',
        q_en: 'If the perimeter and area of a circle are numerically equal, its radius is:',
        options_hi: ['2 मात्रक', 'π मात्रक', '4 मात्रक', '7 मात्रक'],
        options_en: ['2 units', 'π units', '4 units', '7 units'],
        correct: 'A',
        exp_hi: '2πr = πr² ⇒ r = 2 मात्रक।',
        exp_en: '2πr = πr² ⇒ r = 2 units.',
      },
      {
        q_hi: 'त्रिज्या R और कोण p° वाले त्रिज्यखंड का क्षेत्रफल है:',
        q_en: 'Area of a sector of angle p° of a circle with radius R is:',
        options_hi: ['(p/180) × 2πR', '(p/180) × πR²', '(p/360) × 2πR', '(p/720) × 2πR²'],
        options_en: ['(p/180) × 2πR', '(p/180) × πR²', '(p/360) × 2πR', '(p/720) × 2πR²'],
        correct: 'D',
        exp_hi: '(p/720) × 2πR² सरल होकर (p/360) × πR² बनता है।',
        exp_en: '(p/720) × 2πR² simplifies to (p/360) × πR².',
      },
      {
        q_hi: 'घड़ी की मिनट की सुई 10 मिनट में कितना कोण बनाती है?',
        q_en: 'What angle does a minute hand sweep in 10 minutes?',
        options_hi: ['30°', '45°', '60°', '90°'],
        options_en: ['30°', '45°', '60°', '90°'],
        correct: 'C',
        exp_hi: '1 मिनट में 6°, अतः 10 मिनट में 60°।',
        exp_en: '6° per minute × 10 = 60°.',
      },
      {
        q_hi: 'अर्धवृत्त का परिमाप (त्रिज्या r) होता है:',
        q_en: 'Perimeter of a semicircle of radius r is:',
        options_hi: ['πr', 'πr + 2r', '2πr', '½ πr²'],
        options_en: ['πr', 'πr + 2r', '2πr', '½ πr²'],
        correct: 'B',
        exp_hi: 'अर्धवृत्त का परिमाप = अर्धपरिधि + व्यास = πr + 2r।',
        exp_en: 'Semicircle perimeter = curved arc + diameter = πr + 2r.',
      },
    ],
    summary_hi: 'चाप की लंबाई, त्रिज्यखंड व वृत्तखंड के क्षेत्रफल तथा घड़ी की सुई वाले प्रश्न इस अध्याय से सीधे पूछे जाते हैं।',
    summary_en: 'Arc length, sector/segment area formulas, and clock-hand problems make up this chapter.',
  },

  // Chapter 12: Surface Areas and Volumes
  {
    subject_id: 'maths',
    chapter_number: 12,
    notes_hi:
      'इस अध्याय में दो या अधिक मूल ठोसों (घन, घनाभ, बेलन, शंकु, गोला, अर्धगोला) के संयोजन से बने ठोसों का पृष्ठीय क्षेत्रफल और आयतन ज्ञात किया जाता है।\n\n' +
      'सभी आवश्यक सूत्र:\n' +
      '• घनाभ: TSA = 2(lb + bh + hl), आयतन = lbh\n' +
      '• घन (भुजा a): TSA = 6a², आयतन = a³\n' +
      '• बेलन (r, h): CSA = 2πrh, TSA = 2πr(r + h), आयतन = πr²h\n' +
      '• शंकु (r, h, l = √(r² + h²)): CSA = πrl, TSA = πr(l + r), आयतन = (1/3)πr²h\n' +
      '• गोला (r): पृष्ठीय क्षेत्रफल = 4πr², आयतन = (4/3)πr³\n' +
      '• अर्धगोला (r): CSA = 2πr², TSA = 3πr², आयतन = (2/3)πr³।\n\n' +
      'महत्वपूर्ण नियम: संयोजित ठोस का कुल पृष्ठीय क्षेत्रफल = केवल बाहर से दिखाई देने वाले पृष्ठों के क्षेत्रफलों का योग।',
    notes_en:
      'Combinations of basic solids (cube, cuboid, cylinder, cone, sphere, hemisphere) are solved for surface area and volume.\n\n' +
      'Formulas:\n' +
      '• Cylinder: CSA = 2πrh, Vol = πr²h\n' +
      '• Cone (l = √(r² + h²)): CSA = πrl, Vol = (1/3)πr²h\n' +
      '• Sphere: SA = 4πr², Vol = (4/3)πr³\n' +
      '• Hemisphere: CSA = 2πr², TSA = 3πr², Vol = (2/3)πr³.\n\n' +
      'Key Rule: Total surface area of a combined solid equals the sum of only the visible exposed surfaces.',
    definitions_hi:
      '• तिर्यक ऊँचाई (Slant Height): l = √(r² + h²)।\n' +
      '• 1 m³ = 1000 लीटर; 1000 cm³ = 1 लीटर।\n' +
      '• संयुक्त ठोस का आयतन = सभी घटक ठोसों के आयतनों का योग (खोखला करने पर अंतर)।',
    definitions_en:
      '• Slant height of cone: l = √(r² + h²).\n' +
      '• 1 m³ = 1000 litres; 1000 cm³ = 1 litre.\n' +
      '• Volume of combined solid = sum of component volumes.',
    short_2m: [
      {
        q_hi: 'दो घनों, जिनमें से प्रत्येक का आयतन 64 cm³ है, के संलग्न फलकों को मिलाकर एक घनाभ बनाया जाता है। इसका पृष्ठीय क्षेत्रफल ज्ञात कीजिए।',
        q_en: 'Two cubes each of volume 64 cm³ are joined end to end. Find the surface area of the resulting cuboid.',
        a_hi: 'a³ = 64 ⇒ a = 4 cm। नए घनाभ की विमाएँ: l = 8 cm, b = 4 cm, h = 4 cm।\nTSA = 2(8×4 + 4×4 + 4×8) = 2(32 + 16 + 32) = 160 cm²।',
        a_en: 'a = 4 cm; cuboid dimensions 8 × 4 × 4 cm. TSA = 2(32 + 16 + 32) = 160 cm².',
      },
      {
        q_hi: 'एक ठोस अर्धगोले की त्रिज्या 7 cm है। इसका संपूर्ण पृष्ठीय क्षेत्रफल ज्ञात कीजिए।',
        q_en: 'Find the total surface area of a solid hemisphere of radius 7 cm.',
        a_hi: 'TSA = 3πr² = 3 × (22/7) × 7 × 7 = 462 cm²।',
        a_en: 'TSA = 3πr² = 3 × (22/7) × 49 = 462 cm².',
      },
    ],
    medium_3m: [
      {
        q_hi: 'एक खिलौना त्रिज्या 3.5 cm वाले शंकु के आकार का है जो उसी त्रिज्या के अर्धगोले पर अध्यारोपित है। खिलौने की कुल ऊँचाई 15.5 cm है। इसका संपूर्ण पृष्ठीय क्षेत्रफल ज्ञात कीजिए।',
        q_en: 'A toy is in the form of a cone of radius 3.5 cm mounted on a hemisphere of the same radius. Total height is 15.5 cm. Find its total surface area.',
        a_hi: 'शंकु की ऊँचाई h = 15.5 − 3.5 = 12 cm। l = √(12² + 3.5²) = √156.25 = 12.5 cm।\nTSA = πrl + 2πr² = πr(l + 2r) = (22/7) × 3.5 × (12.5 + 7) = 11 × 19.5 = 214.5 cm²।',
        a_en: 'h = 12 cm, l = 12.5 cm. TSA = πr(l + 2r) = 11 × 19.5 = 214.5 cm².',
      },
    ],
    long_5m: [
      {
        q_hi: 'दवा का एक कैप्सूल बेलन के आकार का है जिसके दोनों सिरों पर एक-एक अर्धगोला लगा है। पूरे कैप्सूल की लंबाई 14 mm और व्यास 5 mm है। इसका पृष्ठीय क्षेत्रफल तथा आयतन ज्ञात कीजिए।',
        q_en: 'A medicine capsule is a cylinder with two hemispheres stuck to each end. Total length is 14 mm and diameter is 5 mm. Find its surface area and volume.',
        a_hi:
          'त्रिज्या r = 5/2 = 2.5 mm। बेलनाकार भाग की लंबाई h = 14 − 2(2.5) = 9 mm।\n' +
          '1. पृष्ठीय क्षेत्रफल = बेलन का CSA + 2 × अर्धगोले का CSA = 2πrh + 4πr² = 2πr(h + 2r)\n' +
          '= 2 × (22/7) × (5/2) × (9 + 5) = (110/7) × 14 = 220 mm²।\n\n' +
          '2. आयतन = πr²h + (4/3)πr³ = πr²(h + 4r/3)\n' +
          '= (22/7) × (25/4) × (9 + 10/3) = (275/14) × (37/3) ≈ 242.26 mm³।',
        a_en:
          'r = 2.5 mm, cylindrical height h = 14 − 5 = 9 mm.\n' +
          '1. Surface Area = 2πr(h + 2r) = 2 × (22/7) × 2.5 × 14 = 220 mm².\n' +
          '2. Volume = πr²(h + 4r/3) ≈ 242.26 mm³.',
      },
    ],
    important_board: [
      {
        q_hi: 'त्रिज्या 1 cm वाले अर्धगोले पर उसी त्रिज्या का एक शंकु खड़ा है और शंकु की ऊँचाई उसकी त्रिज्या के बराबर है। इस ठोस का आयतन π के पदों में ज्ञात कीजिए।',
        q_en: 'A cone of height equal to its radius stands on a hemisphere of radius 1 cm. Find the volume of the solid in terms of π.',
        a_hi: 'V = (1/3)πr²h + (2/3)πr³ = (1/3)π(1)³ + (2/3)π(1)³ = π cm³।',
        a_en: 'V = (1/3)π(1)³ + (2/3)π(1)³ = π cm³.',
      },
    ],
    mcqs: [
      {
        q_hi: 'समान त्रिज्या और समान ऊँचाई वाले बेलन और शंकु के आयतनों का अनुपात है:',
        q_en: 'The ratio of volumes of a cylinder and a cone of equal radius and height is:',
        options_hi: ['1:3', '3:1', '2:3', '3:2'],
        options_en: ['1:3', '3:1', '2:3', '3:2'],
        correct: 'B',
        exp_hi: 'πr²h : (1/3)πr²h = 3 : 1।',
        exp_en: 'πr²h : (1/3)πr²h = 3 : 1.',
      },
      {
        q_hi: 'त्रिज्या r वाले ठोस अर्धगोले का संपूर्ण पृष्ठीय क्षेत्रफल है:',
        q_en: 'Total surface area of a solid hemisphere of radius r is:',
        options_hi: ['2πr²', '3πr²', '4πr²', 'πr²'],
        options_en: ['2πr²', '3πr²', '4πr²', 'πr²'],
        correct: 'B',
        exp_hi: 'वक्र पृष्ठ (2πr²) + वृत्तीय आधार (πr²) = 3πr²।',
        exp_en: 'CSA (2πr²) + circular base (πr²) = 3πr².',
      },
      {
        q_hi: 'एक शंकु की त्रिज्या 3 cm और ऊँचाई 4 cm है, तो उसकी तिर्यक ऊँचाई है:',
        q_en: 'A cone has radius 3 cm and height 4 cm; its slant height is:',
        options_hi: ['5 cm', '7 cm', '6 cm', '25 cm'],
        options_en: ['5 cm', '7 cm', '6 cm', '25 cm'],
        correct: 'A',
        exp_hi: 'l = √(3² + 4²) = 5 cm।',
        exp_en: 'l = √(3² + 4²) = 5 cm.',
      },
      {
        q_hi: 'गिल्ली-डंडे या पेंसिल का आकार किस संयोजन का उदाहरण है?',
        q_en: 'A sharpened pencil is a combination of:',
        options_hi: ['शंकु और बेलन', 'गोला और घन', 'दो शंकु', 'बेलन और अर्धगोला'],
        options_en: ['Cone and cylinder', 'Sphere and cube', 'Two cones', 'Cylinder and hemisphere'],
        correct: 'A',
        exp_hi: 'छिली हुई पेंसिल में बेलनाकार शरीर और आगे शंक्वाकार नोक होती है।',
        exp_en: 'A sharpened pencil combines a cylinder with a cone.',
      },
    ],
    summary_hi: 'सभी ठोसों के CSA, TSA, आयतन सूत्र याद रखें और गणना के अंत में π का मान रखकर कैलकुलेशन सरल बनाएँ।',
    summary_en: 'Memorise solid formulas, sum only exposed surfaces for TSA, and substitute π at the end for cleaner calculations.',
  },

  // Chapter 13: Statistics
  {
    subject_id: 'maths',
    chapter_number: 13,
    notes_hi:
      'वर्गीकृत आँकड़ों (Grouped Data) के लिए केंद्रीय प्रवृत्ति के तीन माप — माध्य, बहुलक और माध्यक — बोर्ड में हर वर्ष दीर्घ उत्तरीय प्रश्न के रूप में आते हैं।\n\n' +
      '1. माध्य (Mean x̄):\n' +
      '• प्रत्यक्ष विधि: x̄ = Σ(fᵢxᵢ) / Σfᵢ  (जहाँ वर्ग चिह्न xᵢ = (ऊपरी सीमा + निचली सीमा)/2)\n' +
      '• कल्पित माध्य विधि: x̄ = a + [Σ(fᵢdᵢ) / Σfᵢ], जहाँ dᵢ = xᵢ − a\n' +
      '• पग-विचलन विधि: x̄ = a + [Σ(fᵢuᵢ) / Σfᵢ] × h, जहाँ uᵢ = (xᵢ − a)/h\n\n' +
      '2. बहुलक (Mode):\n' +
      '   Mode = l + [(f₁ − f₀) / (2f₁ − f₀ − f₂)] × h\n' +
      '   (f₁ = बहुलक वर्ग की अधिकतम बारंबारता, f₀ = पूर्व वर्ग की, f₂ = अगले वर्ग की)\n\n' +
      '3. माध्यक (Median):\n' +
      '   Median = l + [((n/2) − cf) / f] × h\n' +
      '   (cf = माध्यक वर्ग से ठीक पहले वाले वर्ग की संचयी बारंबारता)\n\n' +
      '4. आनुभविक संबंध (Empirical Relation):\n' +
      '   3 माध्यक = बहुलक + 2 माध्य।',
    notes_en:
      'Three measures of central tendency for grouped data:\n\n' +
      '1. Mean: Direct x̄ = Σfᵢxᵢ / Σfᵢ; Assumed mean x̄ = a + Σfᵢdᵢ / Σfᵢ; Step-deviation x̄ = a + (Σfᵢuᵢ / Σfᵢ)h.\n' +
      '2. Mode = l + [(f₁ − f₀) / (2f₁ − f₀ − f₂)] × h.\n' +
      '3. Median = l + [(n/2 − cf) / f] × h.\n' +
      '4. Empirical Formula: 3 Median = Mode + 2 Mean.',
    definitions_hi:
      '• वर्ग चिह्न (Class Mark): xᵢ = (निचली सीमा + ऊपरी सीमा)/2।\n' +
      '• बहुलक वर्ग (Modal Class): सर्वाधिक बारंबारता वाला वर्ग अंतराल।\n' +
      '• माध्यक वर्ग (Median Class): वह पहला वर्ग जिसकी संचयी बारंबारता n/2 से बड़ी या बराबर हो।',
    definitions_en:
      '• Class Mark: Midpoint = (Lower limit + Upper limit)/2.\n' +
      '• Modal Class: Class interval with highest frequency.\n' +
      '• Median Class: First class whose cumulative frequency ≥ n/2.',
    short_2m: [
      {
        q_hi: 'यदि किसी बंटन का माध्य 20 और बहुलक 26 हो, तो माध्यक ज्ञात कीजिए।',
        q_en: 'If the mean of a distribution is 20 and mode is 26, find its median.',
        a_hi: '3 माध्यक = बहुलक + 2 माध्य = 26 + 2(20) = 66 ⇒ माध्यक = 66/3 = 22।',
        a_en: '3 Median = 26 + 40 = 66 ⇒ Median = 22.',
      },
      {
        q_hi: 'वर्ग अंतराल 15–25 का वर्ग चिह्न और वर्ग माप लिखिए।',
        q_en: 'Write the class mark and class size of the interval 15–25.',
        a_hi: 'वर्ग चिह्न = (15 + 25)/2 = 20; वर्ग माप h = 25 − 15 = 10।',
        a_en: 'Class mark = 20; Class size = 10.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'निम्न बंटन का बहुलक ज्ञात कीजिए: वर्ग 0-20 (f=6), 20-40 (f=8), 40-60 (f=10), 60-80 (f=12), 80-100 (f=6), 100-120 (f=3)।',
        q_en: 'Find the mode for classes 0-20 (6), 20-40 (8), 40-60 (10), 60-80 (12), 80-100 (6), 100-120 (3).',
        a_hi: 'अधिकतम बारंबारता f₁ = 12 ⇒ बहुलक वर्ग = 60–80, l = 60, h = 20, f₀ = 10, f₂ = 6।\nबहुलक = 60 + [(12 − 10)/(24 − 10 − 6)] × 20 = 60 + (2/8) × 20 = 65।',
        a_en: 'Modal class 60–80: l = 60, h = 20, f₁ = 12, f₀ = 10, f₂ = 6.\nMode = 60 + (2/8)×20 = 65.',
      },
    ],
    long_5m: [
      {
        q_hi: 'यदि निम्न बंटन का माध्यक 28.5 और कुल बारंबारता n = 60 हो, तो लुप्त बारंबारताएँ x और y ज्ञात कीजिए: 0-10(5), 10-20(x), 20-30(20), 30-40(15), 40-50(y), 50-60(5)।',
        q_en: 'If the median of the distribution 0-10(5), 10-20(x), 20-30(20), 30-40(15), 40-50(y), 50-60(5) is 28.5 and n = 60, find x and y.',
        a_hi:
          'कुल बारंबारता: 45 + x + y = 60 ⇒ x + y = 15 ...(1)\n' +
          'चूँकि माध्यक 28.5 है, माध्यक वर्ग = 20–30 ⇒ l = 20, h = 10, f = 20, cf = 5 + x, n/2 = 30।\n' +
          'माध्यक सूत्र से: 28.5 = 20 + [(30 − (5 + x)) / 20] × 10\n' +
          '⇒ 8.5 = (25 − x) / 2 ⇒ 17 = 25 − x ⇒ x = 8।\n' +
          'समीकरण (1) से y = 15 − 8 = 7। अतः x = 8, y = 7।',
        a_en:
          '45 + x + y = 60 ⇒ x + y = 15.\n' +
          'Median class = 20–30 (l = 20, f = 20, cf = 5 + x, h = 10).\n' +
          '28.5 = 20 + [(30 − 5 − x)/20] × 10 ⇒ 8.5 = (25 − x)/2 ⇒ x = 8, y = 7.',
      },
    ],
    important_board: [
      {
        q_hi: 'निम्न आँकड़ों का माध्य प्रत्यक्ष विधि से ज्ञात कीजिए: वर्ग 0-10(3), 10-20(5), 20-30(9), 30-40(5), 40-50(3)।',
        q_en: 'Find the mean by direct method: 0-10(3), 10-20(5), 20-30(9), 30-40(5), 40-50(3).',
        a_hi: 'वर्ग चिह्न xᵢ = 5, 15, 25, 35, 45; fᵢxᵢ = 15, 75, 225, 175, 135।\nΣfᵢ = 25, Σfᵢxᵢ = 625 ⇒ माध्य x̄ = 625 / 25 = 25।',
        a_en: 'Σfᵢ = 25, Σfᵢxᵢ = 625 ⇒ Mean = 625/25 = 25.',
      },
    ],
    mcqs: [
      {
        q_hi: 'माध्य, माध्यक और बहुलक में सही आनुभविक संबंध है:',
        q_en: 'The correct empirical relation among mean, median, and mode is:',
        options_hi: ['बहुलक = 3 माध्यक − 2 माध्य', 'माध्य = 3 माध्यक − 2 बहुलक', '3 बहुलक = माध्यक + 2 माध्य', 'माध्यक = 3 बहुलक − 2 माध्य'],
        options_en: ['Mode = 3 Median − 2 Mean', 'Mean = 3 Median − 2 Mode', '3 Mode = Median + 2 Mean', 'Median = 3 Mode − 2 Mean'],
        correct: 'A',
        exp_hi: '3 माध्यक = बहुलक + 2 माध्य ⇒ बहुलक = 3 माध्यक − 2 माध्य।',
        exp_en: '3 Median = Mode + 2 Mean ⇒ Mode = 3 Median − 2 Mean.',
      },
      {
        q_hi: 'आँकड़ों 2, 3, 4, 3, 5, 3, 6 का बहुलक है:',
        q_en: 'The mode of 2, 3, 4, 3, 5, 3, 6 is:',
        options_hi: ['2', '3', '4', '5'],
        options_en: ['2', '3', '4', '5'],
        correct: 'B',
        exp_hi: '3 सबसे अधिक बार (3 बार) आया है, अतः बहुलक = 3।',
        exp_en: '3 occurs with the highest frequency (3 times).',
      },
      {
        q_hi: 'संचयी बारंबारता सारणी का उपयोग मुख्यतः किसे ज्ञात करने में होता है?',
        q_en: 'Cumulative frequency table is primarily used to find:',
        options_hi: ['माध्य', 'बहुलक', 'माध्यक', 'परिसर'],
        options_en: ['Mean', 'Mode', 'Median', 'Range'],
        correct: 'C',
        exp_hi: 'माध्यक वर्ग और cf ज्ञात करने के लिए संचयी बारंबारता सारणी बनाई जाती है।',
        exp_en: 'Cumulative frequency locates the median class and cf.',
      },
      {
        q_hi: 'प्रथम 5 विषम प्राकृत संख्याओं का माध्य है:',
        q_en: 'The mean of the first 5 odd natural numbers is:',
        options_hi: ['3', '4', '5', '6'],
        options_en: ['3', '4', '5', '6'],
        correct: 'C',
        exp_hi: '(1 + 3 + 5 + 7 + 9)/5 = 25/5 = 5।',
        exp_en: '(1 + 3 + 5 + 7 + 9)/5 = 5.',
      },
    ],
    summary_hi: 'माध्य, बहुलक, माध्यक के तीनों सूत्र और लुप्त बारंबारता (x, y) वाले प्रश्न बोर्ड में 5 अंक लगभग निश्चित रूप से दिलाते हैं।',
    summary_en: 'Mean, mode, median formulas and missing-frequency problems reliably secure 5-mark board questions.',
  },

  // Chapter 14: Probability
  {
    subject_id: 'maths',
    chapter_number: 14,
    notes_hi:
      'प्रायिकता (Probability) किसी घटना के घटित होने की संभावना का गणितीय माप है।\n\n' +
      'प्रमुख सूत्र एवं नियम:\n' +
      '1. सैद्धांतिक प्रायिकता: P(E) = (E के अनुकूल परिणामों की संख्या) / (सभी संभावित परिणामों की कुल संख्या)\n' +
      '2. किसी भी घटना की प्रायिकता सदैव 0 और 1 के बीच होती है: 0 ≤ P(E) ≤ 1।\n' +
      '3. पूरक घटना (Complementary Event): P(E) + P(Ē) = 1 ⇒ P(Ē) = 1 − P(E)।\n' +
      '4. निश्चित घटना की प्रायिकता = 1; असंभव घटना की प्रायिकता = 0।\n\n' +
      'महत्वपूर्ण प्रतिदर्श समष्टि:\n' +
      '• 1 सिक्का: 2 परिणाम; 2 सिक्के: 4 परिणाम (HH, HT, TH, TT)।\n' +
      '• 1 पासा: 6 परिणाम (1–6); 2 पासे: 36 परिणाम।\n' +
      '• ताश की गड्डी: कुल 52 पत्ते (26 लाल: पान 13, ईंट 13; 26 काले: हुकुम 13, चिड़ी 13; 12 फेस कार्ड: 4 बादशाह, 4 बेगम, 4 गुलाम; 4 इक्के)।',
    notes_en:
      'Probability measures the likelihood of an event E mathematically.\n\n' +
      'Key Formulas & Facts:\n' +
      '1. P(E) = Number of outcomes favourable to E / Total number of equally likely outcomes.\n' +
      '2. 0 ≤ P(E) ≤ 1 (never negative, never > 1).\n' +
      '3. P(E) + P(not E) = 1.\n' +
      '4. Sure event = 1; Impossible event = 0.\n' +
      '5. Standard sample spaces: 1 die = 6, 2 dice = 36; deck of cards = 52 (26 red, 26 black, 12 face cards, 4 aces).',
    definitions_hi:
      '• प्रारंभिक घटना (Elementary Event): जिसका केवल एक परिणाम हो; सभी प्रारंभिक घटनाओं की प्रायिकताओं का योग = 1।\n' +
      '• असंभव घटना: जो घटित न हो सके, P = 0।\n' +
      '• फेस कार्ड (तस्वीर वाला पत्ता): बादशाह (K), बेगम (Q), गुलाम (J) — कुल 12 पत्ते।',
    definitions_en:
      '• Elementary Event: Event with a single outcome; sum of probabilities of all elementary events is 1.\n' +
      '• Impossible Event: Cannot occur, P = 0.\n' +
      '• Face Cards: King, Queen, Jack (3 × 4 = 12 cards in a deck).',
    short_2m: [
      {
        q_hi: 'यदि P(E) = 0.05 है, तो "E नहीं" की प्रायिकता क्या है?',
        q_en: 'If P(E) = 0.05, what is the probability of "not E"?',
        a_hi: 'P(Ē) = 1 − P(E) = 1 − 0.05 = 0.95।',
        a_en: 'P(not E) = 1 − 0.05 = 0.95.',
      },
      {
        q_hi: 'एक पासे को एक बार फेंका जाता है। (i) एक अभाज्य संख्या और (ii) एक सम संख्या आने की प्रायिकता ज्ञात कीजिए।',
        q_en: 'A die is thrown once. Find the probability of getting (i) a prime number and (ii) an even number.',
        a_hi: 'कुल परिणाम = 6 ({1,2,3,4,5,6})।\n(i) अभाज्य संख्याएँ {2, 3, 5} = 3 ⇒ P = 3/6 = 1/2।\n(ii) सम संख्याएँ {2, 4, 6} = 3 ⇒ P = 3/6 = 1/2।',
        a_en: '(i) Primes {2,3,5}: P = 3/6 = 1/2. (ii) Evens {2,4,6}: P = 3/6 = 1/2.',
      },
    ],
    medium_3m: [
      {
        q_hi: 'एक थैले में 3 लाल और 5 काली गेंदें हैं। यादृच्छया एक गेंद निकाली जाती है। इसके (i) लाल होने तथा (ii) लाल नहीं होने की प्रायिकता ज्ञात कीजिए।',
        q_en: 'A bag contains 3 red and 5 black balls. A ball is drawn at random. Find the probability that it is (i) red and (ii) not red.',
        a_hi: 'कुल गेंदें = 3 + 5 = 8।\n(i) P(लाल) = 3/8।\n(ii) P(लाल नहीं) = 1 − 3/8 = 5/8।',
        a_en: 'Total = 8 balls. (i) P(red) = 3/8; (ii) P(not red) = 5/8.',
      },
    ],
    long_5m: [
      {
        q_hi: 'अच्छी प्रकार फेंटी गई 52 पत्तों की ताश की गड्डी से एक पत्ता निकाला जाता है। प्रायिकता ज्ञात कीजिए कि पत्ता: (i) लाल रंग का बादशाह, (ii) एक फेस कार्ड, (iii) लाल रंग का फेस कार्ड, (iv) पान का गुलाम, (v) हुकुम का पत्ता होगा।',
        q_en: 'One card is drawn from a well-shuffled deck of 52 cards. Find the probability of getting (i) a king of red colour, (ii) a face card, (iii) a red face card, (iv) the jack of hearts, (v) a spade.',
        a_hi:
          'कुल परिणाम = 52।\n' +
          '(i) लाल बादशाह = 2 ⇒ P = 2/52 = 1/26।\n' +
          '(ii) कुल फेस कार्ड = 12 ⇒ P = 12/52 = 3/13।\n' +
          '(iii) लाल फेस कार्ड = 6 ⇒ P = 6/52 = 3/26।\n' +
          '(iv) पान का गुलाम = 1 ⇒ P = 1/52।\n' +
          '(v) हुकुम के पत्ते = 13 ⇒ P = 13/52 = 1/4।',
        a_en:
          'Total outcomes = 52.\n' +
          '(i) Red kings = 2 ⇒ 1/26.\n' +
          '(ii) Face cards = 12 ⇒ 3/13.\n' +
          '(iii) Red face cards = 6 ⇒ 3/26.\n' +
          '(iv) Jack of hearts = 1 ⇒ 1/52.\n' +
          '(v) Spades = 13 ⇒ 1/4.',
      },
    ],
    important_board: [
      {
        q_hi: 'दो पासों को एक साथ फेंका जाता है। दोनों संख्याओं का योग (i) 8 तथा (ii) 13 आने की प्रायिकता ज्ञात कीजिए।',
        q_en: 'Two dice are thrown simultaneously. Find the probability that the sum of numbers is (i) 8 and (ii) 13.',
        a_hi: 'कुल परिणाम = 36।\n(i) योग 8 के अनुकूल परिणाम = {(2,6),(3,5),(4,4),(5,3),(6,2)} = 5 ⇒ P = 5/36।\n(ii) अधिकतम योग 12 होता है, अतः योग 13 असंभव घटना है ⇒ P = 0।',
        a_en: 'Total = 36. (i) Sum 8 has 5 pairs ⇒ P = 5/36. (ii) Sum 13 is impossible ⇒ P = 0.',
      },
    ],
    mcqs: [
      {
        q_hi: 'निम्नलिखित में से कौन किसी घटना की प्रायिकता नहीं हो सकती?',
        q_en: 'Which of the following cannot be the probability of an event?',
        options_hi: ['2/3', '−1.5', '15%', '0.7'],
        options_en: ['2/3', '−1.5', '15%', '0.7'],
        correct: 'B',
        exp_hi: 'प्रायिकता कभी ऋणात्मक नहीं हो सकती (0 ≤ P(E) ≤ 1)।',
        exp_en: 'Probability can never be negative (0 ≤ P(E) ≤ 1).',
      },
      {
        q_hi: 'किसी असंभव घटना की प्रायिकता होती है:',
        q_en: 'The probability of an impossible event is:',
        options_hi: ['0', '1', '1/2', '−1'],
        options_en: ['0', '1', '1/2', '−1'],
        correct: 'A',
        exp_hi: 'असंभव घटना के अनुकूल परिणाम 0 होते हैं, अतः प्रायिकता 0 होती है।',
        exp_en: 'An impossible event has 0 favourable outcomes, so P = 0.',
      },
      {
        q_hi: 'दो सिक्के एक साथ उछालने पर कम से कम एक चित (Head) आने की प्रायिकता है:',
        q_en: 'When two coins are tossed together, the probability of getting at least one head is:',
        options_hi: ['1/4', '1/2', '3/4', '1'],
        options_en: ['1/4', '1/2', '3/4', '1'],
        correct: 'C',
        exp_hi: 'कुल 4 परिणाम {HH, HT, TH, TT} में 3 में कम से कम एक H है ⇒ 3/4।',
        exp_en: '3 out of 4 outcomes {HH, HT, TH} have at least one head ⇒ 3/4.',
      },
      {
        q_hi: 'ताश की गड्डी में कुल कितने इक्के (Aces) होते हैं?',
        q_en: 'How many aces are there in a standard deck of 52 cards?',
        options_hi: ['2', '4', '12', '13'],
        options_en: ['2', '4', '12', '13'],
        correct: 'B',
        exp_hi: 'प्रत्येक 4 रंग/सूट में 1 इक्का होता है, अतः कुल 4 इक्के होते हैं।',
        exp_en: 'There is 1 ace in each of the 4 suits, totaling 4 aces.',
      },
    ],
    summary_hi: '0 ≤ P(E) ≤ 1, पूरक घटना नियम, पासे, सिक्के, गेंदें और 52 पत्तों के ताश वाले प्रश्न इस अध्याय में 100% सटीक अंक दिलाते हैं।',
    summary_en: 'Mastering 0 ≤ P(E) ≤ 1, complementary events, dice, coins, balls, and 52-card decks guarantees full marks.',
  },
];
