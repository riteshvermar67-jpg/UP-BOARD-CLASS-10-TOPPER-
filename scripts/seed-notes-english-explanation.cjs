/**
 * Idempotent local SQLite seed to populate study_notes.english_explanation
 * for all 121 UP Board Class 10 chapters (2-3 lines in simple English each).
 *
 * Safety:
 * - Strictly preserves ALL existing Hindi notes (introduction, definitions,
 *   short_answers, long_answers, important_questions, summary, mcqs_json).
 * - Only writes english_explanation when it is currently empty/blank.
 * - Does NOT delete any row and does NOT touch Supabase.
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.resolve(process.cwd(), 'data/topper.db');
const db = new Database(dbPath);

const ENGLISH_EXPLANATIONS = {
  // ======================= HINDI (1–31) =======================
  1: 'Acharya Ramchandra Shukla explains the value of choosing true, trustworthy friends during youth.\nHe warns against bad company (kusangati) and shows how a good friend guides us toward honesty, courage, and success.',
  2: 'This story by Jaishankar Prasad portrays Mamta, a brave widow who values Indian hospitality and compassion above wealth.\nEven when a tired Mughal soldier seeks shelter, she helps him selflessly, teaching the timeless duty of kindness.',
  3: 'In this light essay, Padumlal Punnalal Bakshi shares a writer’s hesitation when asked to write an essay.\nHe explains that good essays combine clear thinking, personal style, and sincere feeling rather than rigid rules.',
  4: 'Dr. Rajendra Prasad highlights unity in diversity as the core strength of Indian culture across centuries.\nDespite different languages, faiths, and customs, shared moral values like tolerance and brotherhood unite India.',
  5: 'Ramdhari Singh Dinkar describes envy (irshya) as a harmful habit that destroys a person’s own peace of mind.\nHe advises focusing on self-improvement, hard work, and positive thinking instead of comparing ourselves with others.',
  6: 'Bhagwatsharan Upadhyay introduces the ancient Buddhist caves of Ajanta in Maharashtra and their rich murals.\nThrough simple vivid prose, he explains how Indian artists brought Jataka tales to life using natural colours and devotion.',
  7: 'Jaiprakash Bharti takes students on an engaging journey through scientific curiosity and human space travel to the Moon.\nThe lesson encourages rational thinking and shows how modern science turns ancient imagination into reality.',
  8: 'Surdas’s devotional verses in Braj Bhasha celebrate deep love and surrender to Lord Krishna.\nRich in bhakti and vatsalya rasa, these pads highlight the power of faith and the humble bond between devotee and God.',
  9: 'Tulsidas describes Lord Rama breaking Shiva’s bow in Awadhi (Ramcharitmanas) and Sita’s tender walk in the forest in Braj Bhasha.\nThe chapter blends courage, humility, devotion, and graceful poetic imagery.',
  10: 'Raskhan’s savaiye and kavitt express pure, selfless love for Lord Krishna and every part of Braj.\nWritten in sweet musical Braj Bhasha, his poems show devotion that chooses Vrindavan over worldly riches.',
  11: 'Biharilal’s concise dohas convey deep meaning in just two lines across devotion (bhakti) and wisdom (neeti).\nHis couplets teach humility, self-control, inner goodness, and the value of true virtues.',
  12: 'Ramnaresh Tripathi inspires love for one’s motherland through vivid praise of India’s rivers, mountains, and heritage.\nThe poem teaches that true patriotism means serving the nation with honesty and selfless effort.',
  13: 'Maithilisharan Gupt imagines India as a sacred temple open to all citizens equally regardless of caste or creed.\nThe poem promotes harmony, unity, mutual respect, and pride in India’s inclusive culture.',
  14: 'Mahadevi Verma uses gentle nature imagery in “Himalaya Se” and “Varsha Sundari” to reflect emotional depth and strength.\nHer Chhayavadi verses encourage living with quiet resilience, compassion, and sensitivity toward nature.',
  15: 'Sumitranandan Pant praises the tiny ant’s discipline and teamwork, then celebrates humanity’s first step on the Moon.\nBoth poems highlight steady effort, scientific progress, and confidence in human potential.',
  16: 'Makhanlal Chaturvedi’s flower wishes not for crowns or garlands, but to lie on the path of brave soldiers.\nBoth poems ignite sacrifice, courage, youthful energy, and dedication to the motherland.',
  17: 'Subhadra Kumari Chauhan pays tribute to Rani Lakshmibai’s fearless fight for India’s freedom.\nHer spirited lines remind students that true honour belongs to those who stand bravely against injustice.',
  18: 'Shyam Narayan Pandey vividly narrates Maharana Pratap’s valour and Chetak’s loyalty in the battle of Haldighati.\nThe heroic poem inspires fearlessness, duty, and unwavering commitment to self-respect.',
  19: 'Kedarnath Singh presents the river as a quiet symbol of patience, continuity, and life-giving energy.\nThe poem teaches us to stay humble, adaptable, and moving forward even through obstacles.',
  20: 'Ashok Vajpeyi reflects on how forests keep memories alive and how language connects human feelings across time.\nThese modern poems celebrate nature, creativity, and the enduring beauty of words.',
  21: 'This Sanskrit prose chapter introduces Varanasi, an ancient centre of learning, art, silk weaving, and spirituality on the Ganga.\nIt teaches students about India’s rich scholarly heritage and cultural harmony.',
  22: 'Through short Sanskrit verses, “Anyoktivilasah” uses metaphors of the well, swan, and cloud to share wise life lessons.\nEach shloka encourages humility, inner strength, and judging others by merit rather than appearance.',
  23: 'This Sanskrit drama portrays King Porus’s fearless dignity after defeat by Alexander.\nIts famous message—“a brave person honours another brave person”—celebrates courage and self-respect.',
  24: 'A witty Sanskrit dialogue on a train teaches that true wisdom does not depend on formal city appearance.\nA simple villager outsmarts a proud city traveller, showing humility wins respect.',
  25: 'This Sanskrit play honours Chandrashekhar Azad’s fearless patriotism before a British court.\nHis bold replies reflect unshakeable devotion to India’s freedom and youthful courage.',
  26: 'This Sanskrit lesson explains the core ideals of Indian culture: truth, peace, tolerance, and respect for all beings.\nIt stresses combining moral values with hard work for a harmonious society.',
  27: 'These Sanskrit verses and the dialogue between Aruni and Shwetaketu share practical wisdom on knowledge, duty, and humility.\nStudents learn that genuine learning begins with curiosity, patience, and self-discipline.',
  28: 'This chapter outlines the key eras of Hindi prose and poetry—from Bharatendu and Dwivedi to Chhayavad and modern literature.\nMemorising major authors, poets, and representative works helps score directly in board MCQs.',
  29: 'Students learn the main poetic tools: Ras (Hasya, Karuna), Alankar (Upama, Rupak, Utpreksha), and Chhand (Soratha, Rola).\nIdentifying definitions and short examples accurately earns full marks in the Hindi exam.',
  30: 'This grammar chapter covers prefixes, samas, tatsam-tadbhav words, synonyms, sentence types, and active/passive voice (vachya).\nRegular practice with short examples ensures quick and accurate marks in the OMR section.',
  31: 'This section prepares students for district-prescribed Khandkavya character sketches, structured essays, and formal applications.\nWriting clear headings, neat paragraphs, and a strong conclusion helps achieve high board scores.',

  // ======================= ENGLISH (32–62) =======================
  32: 'Lencho, a poor farmer with unshakeable faith in God, writes a letter asking for 100 pesos after a hailstorm ruins his crop.\nKind post-office workers collect money for him, creating a gentle irony when Lencho blames them for the missing amount.',
  33: 'Nelson Mandela reflects on his inauguration as South Africa’s first Black president after decades of apartheid.\nHe explains that true courage means overcoming fear and that freedom is incomplete unless everyone lives with dignity.',
  34: 'The first story shows a young seagull conquering his fear of flying through hunger and family encouragement.\nThe second recounts a pilot saved inside a storm by a mysterious black aeroplane, highlighting courage and faith.',
  35: 'Anne Frank introduces her diary “Kitty,” sharing honest thoughts about school, family, and teenage feelings.\nHer witty clash with Mr. Keesing over extra essays shows how humour and intelligence turn strictness into warmth.',
  36: 'This three-part chapter showcases India’s culture: Goan village bakers, the brave scenic land of Coorg, and Assam’s lush tea gardens.\nIt highlights India’s rich heritage, regional pride, and natural beauty.',
  37: 'Gavin Maxwell adopts a lively otter named Mijbil in Iraq and brings him safely to London.\nTheir playful adventures show the deep bond, responsibility, and patience involved in caring for an unusual pet.',
  38: 'Eight-year-old Valli fulfills her dream of taking a solo bus ride to the nearest town using her own savings.\nHer joyful trip turns thoughtful when she sees a dead cow on the road, giving her an early lesson about life and death.',
  39: 'This chapter tells how Prince Siddhartha attained enlightenment to become the Buddha and taught his first sermon at Benares.\nThrough Kisa Gotami’s story, he explains that death is universal and peace comes from accepting reality.',
  40: 'Anton Chekhov’s humorous one-act play follows Lomov arriving to propose to Natalya, only to quarrel over land and dogs.\nDespite petty arguments, marriage proceeds—satirising greed, stubbornness, and pride among wealthy families.',
  41: 'Robert Frost shows how a crow shaking snow from a hemlock tree unexpectedly lifts the poet’s gloomy mood.\nThe tiny poem teaches that even small, ordinary moments in nature can save a bad day.',
  42: 'Frost compares the destructive power of “fire” (human desire) and “ice” (hatred and indifference).\nHe concludes that both unchecked emotions are strong enough to bring the world to an end.',
  43: 'Leslie Norris contrasts a caged tiger pacing silently in a zoo with the fierce beauty of a tiger roaming free in the jungle.\nThe poem urges compassion for wild animals and respect for their natural freedom.',
  44: 'Carolyn Wells playfully explains how to identify dangerous wild animals using exaggerated, humorous traits.\nThe light rhyming poem entertains readers while creating vivid pictures of wildlife.',
  45: 'John Berryman describes a young boy learning his first painful lesson about loss after dropping his favourite ball into water.\nThe poem teaches that accepting loss and moving forward is a vital part of growing up.',
  46: 'Amanda is constantly nagged by her parents to sit straight, finish homework, and behave politely.\nShe escapes into peaceful daydreams of freedom, reminding adults that children need patience and personal space.',
  47: 'Adrienne Rich imagines indoor trees breaking free and marching back to the forest overnight.\nThe poem symbolises nature reclaiming its space and serves as a strong metaphor for freedom and empowerment.',
  48: 'Carl Sandburg compares fog arriving quietly over a harbour and city to a cat sitting on silent haunches before moving on.\nIts brief imagery captures the calm, mysterious beauty of changing weather.',
  49: 'Ogden Nash’s humorous ballad introduces brave-sounding pets who hide in panic when a real pirate breaks in.\nUnexpectedly, “cowardly” Custard the dragon saves everyone, proving true courage shows in action, not boasting.',
  50: 'W.B. Yeats presents a dialogue reminding young Anne Gregory that people often judge beauty only by outward looks.\nTrue love values inner goodness and character—the way God loves every person.',
  51: 'Mrs. Pumphrey overfeeds her pet dog Tricki until he falls dangerously ill.\nDr. Herriot cures him simply through exercise and a balanced diet at his clinic, gently mocking blind pampering.',
  52: 'Hari Singh, a clever young thief, steals money from the trusting writer Anil.\nMoved by Anil’s kindness and promise to teach him to read, Hari returns the money and chooses honesty over crime.',
  53: 'Secret agent Ausable looks ordinary, yet he outsmarts armed rival Max using quick wit alone.\nBy inventing a story about a balcony outside the window, he defeats danger without firing a single shot.',
  54: 'Horace Danby, a polite burglar who steals once a year to buy rare books, is tricked by a clever woman posing as the house owner.\nThe ironic twist proves a thief can easily be deceived by a sharper thief.',
  55: 'Scientist Griffin discovers invisibility but misuses his invention for theft, revenge, and chaos.\nH.G. Wells warns that science without moral responsibility harms society and brings ruin.',
  56: 'Curiosity, encouragement from his mother, and steady hard work turn young Richard Ebright into a top scientist.\nThe story shows that observing nature closely and never quitting leads to real discovery.',
  57: 'Matilda borrows a necklace to look rich at a ball, loses it, and spends ten harsh years repaying its huge cost.\nThe shocking ending reveals it was fake, warning against vanity and valuing honesty instead.',
  58: 'Bholi, a shy girl mocked for her stammer and looks, gains confidence through her supportive schoolteacher.\nWhen her greedy groom demands dowry, she bravely refuses the marriage and chooses self-respect.',
  59: 'In this playful sci-fi play, arrogant Martian ruler Think-Tank plans to invade Earth but misreads a book of nursery rhymes.\nFrightened by “Humpty Dumpty,” he cancels the invasion—proving books can defeat ignorance.',
  60: 'Unseen passages test careful reading, main-idea spotting, vocabulary, and concise answering directly from the text.\nRead the passage twice, underline keywords, and keep answers brief and strictly factual.',
  61: 'This chapter teaches standard formats for formal/informal letters, school applications, factual reports, and short articles.\nNeat layout, clear opening and closing, and simple error-free sentences secure full writing marks.',
  62: 'Students practise core grammar topics: tenses, voice, narration, prepositions, reordering sentences, and Hindi-to-English translation.\nMastering verb forms and sentence structure makes grammar and translation accurate and high-scoring.',

  // ======================= MATHS (63–76) =======================
  63: 'This chapter explains the Fundamental Theorem of Arithmetic (prime factorisation) and how to find HCF and LCM.\nIt also teaches simple contradiction proofs for irrational numbers such as √2, √3, and √5.',
  64: 'Students learn the degree and zeroes of polynomials and understand how zeroes appear as x-intercepts on a graph.\nThe chapter connects zeroes of a quadratic polynomial directly to its coefficients using sum and product formulas.',
  65: 'This chapter teaches solving two linear equations together using graphical, substitution, and elimination methods.\nComparing coefficient ratios quickly tells whether lines intersect (one solution), overlap (infinite), or stay parallel (none).',
  66: 'Quadratic equations take the form ax² + bx + c = 0 and can be solved by factorisation or the quadratic formula.\nThe discriminant (b² − 4ac) clearly determines whether the roots are real and distinct, equal, or non-real.',
  67: 'An Arithmetic Progression (AP) is a number list where each term increases or decreases by a fixed common difference (d).\nTwo core formulas let you calculate the nth term (aₙ) and the sum of the first n terms (Sₙ) effortlessly.',
  68: 'Two triangles are similar when their corresponding angles are equal and corresponding sides stay in proportion.\nUsing Thales’s Basic Proportionality Theorem (BPT) and AA/SSS/SAS criteria solves side-length and proof problems cleanly.',
  69: 'Coordinate geometry represents points as ordered pairs (x, y) on the Cartesian plane.\nThe distance formula finds lengths between two points, while the section and midpoint formulas divide line segments in given ratios.',
  70: 'Trigonometry relates the acute angle of a right triangle to six side ratios: sin, cos, tan, cosec, sec, and cot.\nRemembering standard angle values (0°–90°) and the identity sin²θ + cos²θ = 1 unlocks every board question.',
  71: 'This chapter applies trigonometric ratios to real-life heights and distances using angles of elevation and depression.\nAlways draw a neat right-triangle diagram first, mark known lengths, and solve with tan, sin, or cos.',
  72: 'A tangent touches a circle at exactly one point and is always perpendicular to the radius at that point of contact.\nKey theorems also prove that two tangents drawn from an external point to a circle are always equal in length.',
  73: 'Students learn to compute areas of sectors and segments of a circle using central angle θ and radius r.\nUsing θ/360 × πr² accurately—and subtracting triangle area for segments—solves shaded-region problems quickly.',
  74: 'This chapter combines basic 3D solids such as cones, cylinders, spheres, hemispheres, and cuboids.\nChoose curved or total surface area formulas carefully for painted areas, and add individual volumes for combined shapes.',
  75: 'Statistics summarises grouped data using three central measures: Mean, Median, and Mode.\nPractising step-wise tables for assumed mean, class frequencies, and cumulative frequency ensures error-free board marks.',
  76: 'Probability measures how likely an event is, always lying between 0 (impossible) and 1 (certain).\nUse P(E) = favourable outcomes ÷ total possible outcomes for coins, dice, and playing-card questions.',

  // ======================= SCIENCE (77–89) =======================
  77: 'A chemical reaction transforms reactants into new substances, represented accurately by a balanced chemical equation.\nThe chapter explains combination, decomposition, displacement, double displacement, and redox reactions with examples.',
  78: 'Acids taste sour and turn blue litmus red, bases turn red litmus blue, and the pH scale (0–14) measures their strength.\nStudents also study preparation and everyday uses of baking soda, washing soda, bleaching powder, and Plaster of Paris.',
  79: 'Metals are generally shiny, malleable, ductile, and good conductors, while non-metals show contrasting properties.\nThe reactivity series explains extraction, corrosion, ionic bonding, and prevention methods like galvanisation.',
  80: 'Carbon forms vast numbers of organic compounds through tetravalency and catenation (self-linking).\nThe chapter covers covalent bonding, homologous series, functional groups, soaps and detergents, and key ethanol/ethanoic acid reactions.',
  81: 'Living organisms stay alive through four vital processes: nutrition, respiration, transportation, and excretion.\nStudents learn how digestion, human heart circulation, plant xylem/phloem, and kidney nephrons work.',
  82: 'Animals coordinate fast actions via the nervous system (neurons, brain, reflex arcs) and slower changes through hormones.\nPlants respond to light, gravity, and touch using tropic movements and plant hormones like auxin.',
  83: 'Reproduction preserves a species either asexually (fission, budding, regeneration, vegetative propagation) or sexually.\nThe chapter covers flower pollination, human reproductive health, and safe family-planning awareness.',
  84: 'Heredity explains how traits pass from parents to offspring through genes and DNA.\nGregor Mendel’s pea-plant experiments illustrate dominant and recessive traits as well as human sex determination (XX/XY).',
  85: 'This chapter explains reflection by concave/convex mirrors and refraction through glass slabs and spherical lenses.\nSign conventions, ray diagrams, and mirror/lens formulas solve image position, size, and magnification questions.',
  86: 'The human eye focuses light through the cornea and lens onto the retina; defects like myopia and hypermetropia are corrected with lenses.\nIt also explains prism dispersion, rainbows, atmospheric refraction, and sky colour via scattering.',
  87: 'Electric current flows due to potential difference, following Ohm’s law (V = IR) across conductors and resistors.\nStudents calculate equivalent resistance in series/parallel circuits along with electrical power and heating effects (H = I²Rt).',
  88: 'A current-carrying wire produces a magnetic field around it, shown clearly by right-hand thumb rule and solenoids.\nThe chapter covers electromagnets, Fleming’s left-hand rule for motor force, and safe domestic wiring with earthing and fuse.',
  89: 'Ecosystems balance energy flow from producers (plants) to consumers and decomposers across food chains and webs.\nIt also highlights the 10% energy rule, ozone layer protection, and managing biodegradable vs. non-biodegradable waste.',

  // ======================= SOCIAL SCIENCE (90–111) =======================
  90: 'This history chapter traces how the French Revolution spread ideas of liberty, equality, and nation-states across Europe.\nIt highlights the unification of Italy and Germany and the role of romanticism and liberal movements.',
  91: 'Students study India’s freedom struggle under Mahatma Gandhi—from Non-Cooperation and Civil Disobedience to Salt March and Quit India.\nMap-work practice on key Congress sessions and satyagraha centres is essential for board exams.',
  92: 'The chapter shows how trade, migration, diseases, and colonialism connected continents into one global world.\nIt covers the Silk Routes, the impact of the Great Depression, and the post-war Bretton Woods institutions.',
  93: 'Before giant factories, proto-industrialisation expanded rural home-based production across Europe.\nThe chapter explains how machines, steam power, and colonial markets reshaped Indian weavers and urban workers.',
  94: 'Gutenberg’s printing press made books affordable, accelerating literacy, debate, and social reform worldwide.\nIn India, printed newspapers and vernacular literature united voices during the nationalist movement.',
  95: 'Resources become valuable through technology and planning; sustainable development prevents reckless over-use.\nStudents study soil types (alluvial, black, red, laterite), land degradation, and conservation methods.',
  96: 'India’s rich forests and wildlife face threats from habitat loss, poaching, and overuse.\nConservation laws, Project Tiger, national parks, and community movements like Chipko help protect biodiversity.',
  97: 'Freshwater scarcity calls for careful water management through multi-purpose river dams and rainwater harvesting.\nTraditional techniques like rooftop tanks and johads show sustainable ways to conserve every drop.',
  98: 'Agriculture supports millions of Indians through subsistence, commercial, and plantation farming across Kharif, Rabi, and Zaid seasons.\nStudents learn soil/climate needs for rice, wheat, cotton, sugarcane, and tea plus map locations.',
  99: 'Minerals are finite resources classified into metallic (iron, copper) and non-metallic (limestone, mica) groups.\nThe chapter contrasts conventional fuels (coal, petroleum) with renewable energy like solar, wind, and biogas.',
  100: 'Manufacturing converts raw materials into finished goods, driving jobs, exports, and economic strength.\nStudents study agro-based and mineral-based industries alongside ways to control industrial water and air pollution.',
  101: 'Roadways, railways, pipelines, waterways, airways, and communication networks link producers with markets nationwide.\nThese lifelines support tourism, disaster relief, and international trade across India.',
  102: 'Power sharing distributes authority among government branches, levels, and social groups to avoid conflict.\nCase studies of Belgium (accommodation) and Sri Lanka (majoritarianism) show why sharing power strengthens democracy.',
  103: 'Federalism divides power between the central and state governments under a written constitution.\nIndia’s three-tier system—including Panchayati Raj and municipalities—brings governance closer to citizens.',
  104: 'This civics chapter examines how gender inequality, religion, and caste shape society and politics.\nSecularism, equal rights, and women’s representation ensure democracy stays fair and inclusive.',
  105: 'Political parties contest elections, form governments, shape public opinion, and hold power accountable through opposition.\nThe chapter contrasts national and state parties and discusses reforms to make parties transparent.',
  106: 'Democracy is judged by accountable government, dignity of citizens, equality, and peaceful conflict resolution.\nThough slower than dictatorship in decision-making, democracy stays more legitimate and responsive.',
  107: 'Development means different goals for different people—combining income with health, education, and equality.\nIndices like per-capita income, literacy rate, and HDI give a fuller picture than money alone.',
  108: 'Economic activities divide into primary (agriculture), secondary (manufacturing), and tertiary (services) sectors.\nComparing GDP share with employment highlights disguised unemployment and the growing role of services.',
  109: 'Money replaces barter by acting as a widely accepted medium of exchange backed by the RBI.\nFormal credit (banks, cooperatives) offers fair interest rates and protects borrowers better than informal moneylenders.',
  110: 'Globalisation connects economies through multinational companies (MNCs), foreign trade, and modern technology.\nIt brings wider consumer choice and growth, while calling for fair rules that protect small producers and workers.',
  111: 'Consumers have rights to safety, information, choice, representation, and redressal under the Consumer Protection Act.\nChecking ISI/Agmark labels, keeping bills, and approaching consumer courts protects buyers from fraud.',

  // ======================= ART / DRAWING (112–121) =======================
  112: 'Colour theory explains primary, secondary, and tertiary colours along with warm and cool colour families.\nUsing the Ostwald colour wheel helps students choose balanced, harmonious colour schemes for designs.',
  113: 'Students learn to arrange Indian flowers like lotus, marigold, and rose smoothly inside circles, squares, and rectangles.\nBalanced spacing, flowing stems, and rhythmic curved lines create neat, exam-ready alekhan art.',
  114: 'Decorative design uses repeated floral or geometric motifs to beautify sarees, curtains, textiles, and floor alpana.\nKeeping symmetry, clean outlines, and matching border proportions makes patterns attractive.',
  115: 'Nature landscape drawing teaches perspective—making distant trees, huts, and hills appear smaller and lighter.\nShowing sunrise sky gradients, water reflections, and simple village scenes gives depth and realism.',
  116: 'This chapter compares transparent watercolour washes, bold opaque poster colours, and soft pastel shading.\nPractising light-to-dark layering, clean brush edges, and controlled blending keeps artwork neat.',
  117: 'Technical drawing covers step-by-step compass constructions of angles, triangles, regular polygons, and circles.\nSharp pencils, exact arcs, and light construction lines ensure accurate geometry marks.',
  118: 'Students learn geometric methods to draw tangents to circles and construct plane figures of equal area.\nFollowing each step logically with clean labelling makes technical solutions easy for examiners to check.',
  119: 'Plain and diagonal scales convert large real-world distances into accurate miniature drawings using representative fractions.\nCombining neat scale divisions with clean geometric repeats strengthens drafting precision.',
  120: 'Memory drawing uses 2B, 4B, and 6B pencils to shade everyday items like jugs, mugs, books, and lamps smoothly.\nFixing one light direction creates realistic highlights, soft mid-tones, and cast shadows.',
  121: 'Students draw fruits, vegetables, and simple birds from memory with natural proportions and smooth pencil shading.\nAn overview of basic Indian art styles builds cultural appreciation and prepares for OMR Art questions.',
};

const checkNote = db.prepare('SELECT id, chapter_id, english_explanation FROM study_notes WHERE chapter_id = ?');
const updateStmt = db.prepare("UPDATE study_notes SET english_explanation = ?, updated_at = datetime('now') WHERE id = ?");

let updated = 0;
let skipped = 0;
let missing = 0;

const tx = db.transaction(() => {
  for (const [chIdStr, text] of Object.entries(ENGLISH_EXPLANATIONS)) {
    const chId = Number(chIdStr);
    const row = checkNote.get(chId);
    if (!row) {
      missing++;
      continue;
    }
    if ((row.english_explanation || '').trim().length > 0) {
      skipped++;
      continue;
    }
    updateStmt.run(text.trim(), row.id);
    updated++;
  }
});

tx();

const totalNotes = db.prepare('SELECT COUNT(*) AS c FROM study_notes').get().c;
const filledNotes = db.prepare("SELECT COUNT(*) AS c FROM study_notes WHERE TRIM(COALESCE(english_explanation,'')) <> ''").get().c;
const bySub = db.prepare("SELECT subject, COUNT(*) AS total, SUM(CASE WHEN TRIM(COALESCE(english_explanation,'')) <> '' THEN 1 ELSE 0 END) AS with_en FROM study_notes GROUP BY subject ORDER BY subject").all();
const pyqCount = db.prepare('SELECT COUNT(*) AS c FROM pyq_questions').get().c;
const pdfCount = db.prepare('SELECT COUNT(*) AS c FROM cms_pdfs').get().c;

console.log(JSON.stringify({ updated, skipped, missing, totalNotes, filledNotes, bySub, pyqCount, pdfCount }));
db.close();
