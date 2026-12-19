import type { CoreSubjectId, DifficultyLevel, QuizQuestion } from '../types';

export const SUBJECTS: Array<{
  id: CoreSubjectId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'math',
    label: 'Math & Logic',
    shortLabel: 'Math',
    description: 'Operations, fractions, patterns & word problems',
  },
  {
    id: 'english',
    label: 'English',
    shortLabel: 'English',
    description: 'Grammar, vocabulary & reading comprehension',
  },
  {
    id: 'evs',
    label: 'Science & EVS',
    shortLabel: 'Science',
    description: 'Plants, human body, matter & solar system',
  },
];

export const DIFFICULTY_META: Record<
  DifficultyLevel,
  { label: string; textClass: string; barColor: string }
> = {
  1: { label: 'Warm-Up', textClass: 'text-emerald-700', barColor: 'bg-emerald-500' },
  2: { label: 'Explorer', textClass: 'text-blue-700', barColor: 'bg-blue-600' },
  3: { label: 'Champion', textClass: 'text-violet-700', barColor: 'bg-violet-600' },
};

export const FALLBACK_QUESTIONS: QuizQuestion[] = [
  // ================= MATH & LOGIC (Level 1) =================
  {
    id: 'm-1-1',
    subject: 'math',
    topic: 'Multi-Digit Operations',
    difficulty: 1,
    source: 'bank',
    question:
      'Aarav has ₹1,245 in his piggy bank. His grandmother gives him ₹350 more for Diwali. How much money does he have now?',
    options: ['₹1,585', '₹1,595', '₹1,695', '₹1,495'],
    correctIndex: 1,
    hint: 'Line up the ones, tens, hundreds, and thousands digits carefully and add from right to left.',
    workedExample:
      '1. Ones: 5 + 0 = 5\n2. Tens: 4 + 5 = 9\n3. Hundreds: 2 + 3 = 5\n4. Thousands: 1 + 0 = 1\nAnswer: ₹1,595',
    explanation: '1,245 + 350 equals ₹1,595.',
  },
  {
    id: 'm-1-2',
    subject: 'math',
    topic: 'Fractions',
    difficulty: 1,
    source: 'bank',
    question:
      'Meera cuts an aloo paratha into 4 equal pieces and eats 1 piece. What fraction of the paratha is left?',
    options: ['1/4', '2/4', '3/4', '4/4'],
    correctIndex: 2,
    hint: 'Count how many pieces remain out of the 4 total equal pieces.',
    workedExample:
      '1. Total pieces = 4 (one whole = 4/4)\n2. Pieces eaten = 1 (1/4)\n3. Pieces left = 4 − 1 = 3 out of 4\nAnswer: 3/4',
    explanation: '3 out of 4 equal pieces remain, which is 3/4.',
  },
  {
    id: 'm-1-3',
    subject: 'math',
    topic: 'Number Patterns',
    difficulty: 1,
    source: 'bank',
    question: 'Look at the pattern: 15, 22, 29, 36, ___. Which number comes next?',
    options: ['41', '42', '43', '45'],
    correctIndex: 2,
    hint: 'Find how much is added to jump from 15 to 22, and check if the same jump works for 22 to 29.',
    workedExample:
      '1. 22 − 15 = 7\n2. 29 − 22 = 7\n3. 36 − 29 = 7\n4. Add 7 to 36: 36 + 7 = 43',
    explanation: 'Each step adds 7, so 36 + 7 = 43.',
  },
  {
    id: 'm-1-4',
    subject: 'math',
    topic: 'Time & Calendar',
    difficulty: 1,
    source: 'bank',
    question: 'Kabir starts cricket practice at 4:15 PM and finishes at 5:00 PM. How long did he practise?',
    options: ['35 minutes', '45 minutes', '50 minutes', '60 minutes'],
    correctIndex: 1,
    hint: 'An hour has 60 minutes. How many minutes are left after 15?',
    workedExample:
      '1. 1 full hour = 60 minutes\n2. From 4:15 to 5:00 is 60 − 15\n3. 60 − 15 = 45 minutes',
    explanation: 'From 4:15 PM to 5:00 PM is exactly 45 minutes.',
  },
  // ================= MATH & LOGIC (Level 2) =================
  {
    id: 'm-2-1',
    subject: 'math',
    topic: 'Multi-Digit Operations',
    difficulty: 2,
    source: 'bank',
    question:
      'A school library in Bengaluru has 24 shelves. Each shelf holds 15 books. How many books are there in total?',
    options: ['340', '350', '360', '390'],
    correctIndex: 2,
    hint: 'Split 15 into 10 + 5. Multiply 24 by 10, then 24 by 5, and add them together.',
    workedExample:
      '1. 24 × 10 = 240\n2. 24 × 5 = 120 (half of 240)\n3. 240 + 120 = 360 books',
    explanation: '24 × 15 = 360 books in total.',
  },
  {
    id: 'm-2-2',
    subject: 'math',
    topic: 'Fractions',
    difficulty: 2,
    source: 'bank',
    question: 'Which of these fractions is equivalent to 1/2?',
    options: ['3/8', '4/8', '5/8', '2/6'],
    correctIndex: 1,
    hint: 'An equivalent fraction to 1/2 has a top number that is exactly half of the bottom number.',
    workedExample:
      '1. Multiply top and bottom of 1/2 by 4\n2. (1 × 4) / (2 × 4) = 4/8\n3. Check: half of 8 is 4!',
    explanation: '4 is half of 8, so 4/8 is equivalent to 1/2.',
  },
  {
    id: 'm-2-3',
    subject: 'math',
    topic: 'Word Problems',
    difficulty: 2,
    source: 'bank',
    question:
      'Rohan bought 3 notebooks for ₹45 each and a geometry box for ₹85. How much did he spend in all?',
    options: ['₹130', '₹210', '₹220', '₹230'],
    correctIndex: 2,
    hint: 'First find the total cost of the 3 notebooks (3 × 45), then add the geometry box.',
    workedExample:
      '1. Cost of 3 notebooks = 3 × 45 = ₹135\n2. Add geometry box = 135 + 85\n3. Total = ₹220',
    explanation: '3 × 45 = ₹135, and ₹135 + ₹85 = ₹220.',
  },
  {
    id: 'm-2-4',
    subject: 'math',
    topic: 'Perimeter & Shapes',
    difficulty: 2,
    source: 'bank',
    question: 'A square carrom board has one side measuring 74 cm. What is its perimeter?',
    options: ['148 cm', '222 cm', '296 cm', '286 cm'],
    correctIndex: 2,
    hint: 'A square has 4 equal sides. Multiply one side length by 4.',
    workedExample:
      '1. Perimeter of a square = 4 × side\n2. 4 × 70 = 280 and 4 × 4 = 16\n3. 280 + 16 = 296 cm',
    explanation: 'All 4 sides are 74 cm, so 4 × 74 = 296 cm.',
  },
  // ================= MATH & LOGIC (Level 3) =================
  {
    id: 'm-3-1',
    subject: 'math',
    topic: 'Multi-Digit Operations',
    difficulty: 3,
    source: 'bank',
    question:
      '2,436 Alphonso mangoes are packed equally into 6 crates. How many mangoes are in each crate?',
    options: ['46', '396', '406', '416'],
    correctIndex: 2,
    hint: 'Watch the tens place! When 3 cannot be divided by 6, remember to write a 0 in the quotient.',
    workedExample:
      '1. 24 hundreds ÷ 6 = 4 hundreds\n2. 3 tens ÷ 6 = 0 tens (write 0!), remainder 3\n3. Bring down 6 to make 36 ones ÷ 6 = 6\nAnswer: 406',
    explanation: '2,436 ÷ 6 = 406 mangoes in each crate.',
  },
  {
    id: 'm-3-2',
    subject: 'math',
    topic: 'Number Patterns',
    difficulty: 3,
    source: 'bank',
    question: 'Find the missing number in the pattern: 3, 6, 12, 24, ___, 96',
    options: ['36', '42', '48', '54'],
    correctIndex: 2,
    hint: 'Check if each number is being multiplied by the same factor to get the next number.',
    workedExample:
      '1. 3 × 2 = 6, 6 × 2 = 12, 12 × 2 = 24\n2. Rule: double the number each time\n3. 24 × 2 = 48 (Check: 48 × 2 = 96!)',
    explanation: 'Each number doubles, so 24 × 2 = 48.',
  },
  {
    id: 'm-3-3',
    subject: 'math',
    topic: 'Perimeter & Shapes',
    difficulty: 3,
    source: 'bank',
    question:
      'A rectangular playground is 45 m long and 25 m wide. If Diya runs 2 full rounds along its boundary, how far does she run?',
    options: ['140 m', '210 m', '280 m', '1,125 m'],
    correctIndex: 2,
    hint: 'Find 1 round first using Perimeter = 2 × (length + width), then double it for 2 rounds.',
    workedExample:
      '1. 1 round = 2 × (45 + 25) = 2 × 70 = 140 m\n2. 2 rounds = 140 × 2 = 280 m',
    explanation: 'One round is 140 m, so two rounds equal 280 m.',
  },

  // ================= ENGLISH (Level 1) =================
  {
    id: 'e-1-1',
    subject: 'english',
    topic: 'Nouns & Pronouns',
    difficulty: 1,
    source: 'bank',
    question:
      'Choose the correct pronoun: "Riya and Kabir love cricket. ___ play every evening."',
    options: ['He', 'She', 'They', 'It'],
    correctIndex: 2,
    hint: 'We are talking about TWO people together (Riya and Kabir). Which plural pronoun fits?',
    workedExample:
      '1. "He" replaces one boy.\n2. "She" replaces one girl.\n3. "They" replaces two or more people.',
    explanation: '"They" replaces plural nouns like Riya and Kabir.',
  },
  {
    id: 'e-1-2',
    subject: 'english',
    topic: 'Articles & Prepositions',
    difficulty: 1,
    source: 'bank',
    question:
      'Fill in the blank: "My uncle gifted me ___ umbrella before the monsoon started."',
    options: ['a', 'an', 'the', 'none'],
    correctIndex: 1,
    hint: 'Say the word "umbrella" aloud and notice its very first sound. Is it a vowel sound?',
    workedExample:
      '1. Words beginning with a vowel sound (a, e, i, o, u) use "an".\n2. "Umbrella" begins with the vowel sound /uh/.\nAnswer: an umbrella',
    explanation: 'Words starting with a vowel sound take the article "an".',
  },
  {
    id: 'e-1-3',
    subject: 'english',
    topic: 'Vocabulary & Synonyms',
    difficulty: 1,
    source: 'bank',
    question: 'Choose the word closest in meaning (synonym) to "brave":',
    options: ['Timid', 'Courageous', 'Sleepy', 'Careless'],
    correctIndex: 1,
    hint: 'Think of a word that describes someone who faces danger without giving up.',
    workedExample:
      '1. Timid means shy or scared (opposite).\n2. Courageous means bold and fearless — just like brave!',
    explanation: '"Courageous" is a synonym for "brave".',
  },
  // ================= ENGLISH (Level 2) =================
  {
    id: 'e-2-1',
    subject: 'english',
    topic: 'Verbs & Tenses',
    difficulty: 2,
    source: 'bank',
    question:
      'Choose the right verb form: "Yesterday, our class ___ to the Science Museum in Kolkata."',
    options: ['go', 'goes', 'went', 'going'],
    correctIndex: 2,
    hint: 'The word "Yesterday" shows the trip already happened in the past.',
    workedExample:
      '1. "Go" is an irregular verb.\n2. Present tense: go / goes\n3. Simple past tense: went',
    explanation: 'The simple past tense of "go" is "went".',
  },
  {
    id: 'e-2-2',
    subject: 'english',
    topic: 'Adjectives & Adverbs',
    difficulty: 2,
    source: 'bank',
    question:
      'Identify the adjective in this sentence: "The clever fox leaped quietly over the wall."',
    options: ['fox', 'clever', 'leaped', 'quietly'],
    correctIndex: 1,
    hint: 'An adjective describes a noun (person, place, animal, or thing). Which word describes the fox?',
    workedExample:
      '1. "fox" is a noun.\n2. "leaped" is a verb.\n3. "quietly" is an adverb (describes how it leaped).\n4. "clever" describes the fox — so it is the adjective!',
    explanation: '"Clever" describes the noun "fox", so it is an adjective.',
  },
  {
    id: 'e-2-3',
    subject: 'english',
    topic: 'Punctuation',
    difficulty: 2,
    source: 'bank',
    question: 'Which sentence uses punctuation and capital letters correctly?',
    options: [
      'where is my blue tiffin box.',
      'Where is my blue tiffin box?',
      'where is My blue tiffin box?',
      'Where is my blue tiffin box!',
    ],
    correctIndex: 1,
    hint: 'Every question starts with a capital letter and ends with a question mark.',
    workedExample:
      '1. Start with a capital letter: "Where"\n2. Only proper nouns get capitals mid-sentence.\n3. End a question with "?"',
    explanation: '"Where is my blue tiffin box?" starts with a capital and ends with a question mark.',
  },
  // ================= ENGLISH (Level 3) =================
  {
    id: 'e-3-1',
    subject: 'english',
    topic: 'Reading Comprehension',
    difficulty: 3,
    source: 'bank',
    passage:
      'Every morning in Jaipur, old banyan trees near the park come alive with green parrots. Unlike crows that eat almost anything, these rose-ringed parakeets prefer fresh guavas, seeds, and tender buds. People leave bowls of clean water on terraces during hot May afternoons to help the birds stay cool.',
    question: 'Why do people leave bowls of water on their terraces in May?',
    options: [
      'To wash the guava fruits',
      'To help the birds stay cool in the summer heat',
      'To keep crows away from the banyan trees',
      'To grow tender buds on the terrace',
    ],
    correctIndex: 1,
    hint: 'Re-read the final sentence of the paragraph carefully for the exact reason.',
    workedExample:
      '1. Scan for "bowls of clean water".\n2. Read the words right after: "...to help the birds stay cool."\n3. Match that clue to the options.',
    explanation: 'The passage states that people leave water to help the birds stay cool.',
  },
  {
    id: 'e-3-2',
    subject: 'english',
    topic: 'Articles & Prepositions',
    difficulty: 3,
    source: 'bank',
    question: 'Choose the sentence with the correct preposition:',
    options: [
      'The cat is hiding between the big sofa.',
      'We will reach Pune at Monday morning.',
      'The train passed through the long tunnel.',
      'She divided the sweets among the two friends.',
    ],
    correctIndex: 2,
    hint: 'Check "on" for days, "between" for 2 things, "among" for 3 or more, and "through" for going inside.',
    workedExample:
      '1. "at Monday" is wrong — days use "on Monday".\n2. "among two" is wrong — two uses "between".\n3. "passed through the long tunnel" is correct!',
    explanation: '"Through" correctly shows movement from one end of the tunnel to the other.',
  },

  // ================= SCIENCE & EVS (Level 1) =================
  {
    id: 's-1-1',
    subject: 'evs',
    topic: 'Plants & Photosynthesis',
    difficulty: 1,
    source: 'bank',
    question: 'Which part of a green plant makes food using sunlight, air, and water?',
    options: ['Roots', 'Stem', 'Leaves', 'Flowers'],
    correctIndex: 2,
    hint: 'This part is called the "kitchen of the plant" because it holds green chlorophyll.',
    workedExample:
      '1. Roots absorb water from soil.\n2. Stems carry water upward.\n3. Leaves use sunlight and chlorophyll to make food!',
    explanation: 'Leaves prepare food for the plant through photosynthesis.',
  },
  {
    id: 's-1-2',
    subject: 'evs',
    topic: 'Human Body & Teeth',
    difficulty: 1,
    source: 'bank',
    question:
      'Which sharp, chisel-shaped teeth in the front of our mouth are used for biting into an apple?',
    options: ['Molars', 'Incisors', 'Premolars', 'Canines'],
    correctIndex: 1,
    hint: 'Think of the 4 flat, sharp teeth right at the front when you smile!',
    workedExample:
      '1. Incisors: front biting and cutting teeth.\n2. Canines: pointed tearing teeth.\n3. Premolars & Molars: flat grinding teeth.',
    explanation: 'Incisors are the sharp front teeth used to bite and cut food.',
  },
  {
    id: 's-1-3',
    subject: 'evs',
    topic: 'Water & Air',
    difficulty: 1,
    source: 'bank',
    question: 'Which gas in the air do human beings need to breathe in to stay alive?',
    options: ['Nitrogen', 'Oxygen', 'Carbon dioxide', 'Smoke'],
    correctIndex: 1,
    hint: 'Green plants release this life-giving gas during the daytime.',
    workedExample:
      '1. Air is a mixture of gases.\n2. Humans and animals breathe in Oxygen.\n3. We breathe out Carbon dioxide.',
    explanation: 'We breathe in oxygen to survive.',
  },
  // ================= SCIENCE & EVS (Level 2) =================
  {
    id: 's-2-1',
    subject: 'evs',
    topic: 'States of Matter',
    difficulty: 2,
    source: 'bank',
    question:
      'When water vapour cools on the outside of a cold steel glass and turns into droplets, what is this process called?',
    options: ['Evaporation', 'Condensation', 'Melting', 'Freezing'],
    correctIndex: 1,
    hint: 'When a gas cools down and turns back into a liquid, the word starts with "C".',
    workedExample:
      '1. Liquid → Gas (heating) = Evaporation\n2. Gas → Liquid (cooling) = Condensation\n3. Clouds and cold-glass droplets form by condensation.',
    explanation: 'Condensation changes water vapour (gas) into liquid droplets.',
  },
  {
    id: 's-2-2',
    subject: 'evs',
    topic: 'Food & Digestion',
    difficulty: 2,
    source: 'bank',
    question: 'In which organ does digestion begin as soon as we chew food with saliva?',
    options: ['Stomach', 'Small intestine', 'Mouth', 'Food pipe'],
    correctIndex: 2,
    hint: 'Saliva starts softening your food the moment your teeth begin chewing!',
    workedExample:
      '1. Digestion begins in the Mouth (teeth + saliva).\n2. Food travels down the Food pipe.\n3. It is churned in the Stomach and absorbed in the Small intestine.',
    explanation: 'Digestion starts right inside the mouth with chewing and saliva.',
  },
  {
    id: 's-2-3',
    subject: 'evs',
    topic: 'Force & Energy',
    difficulty: 2,
    source: 'bank',
    question: 'Which force pulls a cricket ball back down to the ground after you throw it upward?',
    options: ['Friction', 'Magnetic force', 'Gravity', 'Wind force'],
    correctIndex: 2,
    hint: 'It is the invisible pull that the Earth exerts on everything with mass.',
    workedExample:
      '1. Friction slows moving objects touching each other.\n2. Gravity is Earth’s downward pull on objects.\n3. That is why the ball always falls back down!',
    explanation: 'Gravity pulls the cricket ball back down toward Earth.',
  },
  // ================= SCIENCE & EVS (Level 3) =================
  {
    id: 's-3-1',
    subject: 'evs',
    topic: 'Adaptations in Plants',
    difficulty: 3,
    source: 'bank',
    question: 'Why do desert plants like cacti in Rajasthan have spines instead of broad leaves?',
    options: [
      'To attract honeybees for nectar',
      'To reduce water loss in the hot desert',
      'To float easily on water',
      'To absorb extra snow',
    ],
    correctIndex: 1,
    hint: 'Broad leaves lose lots of water into hot, dry air. How do thin spines help in a desert?',
    workedExample:
      '1. Deserts have very little rainfall.\n2. Broad leaves lose water quickly.\n3. Spines cut down water loss and keep animals away!',
    explanation: 'Spines minimize water loss and protect desert plants from grazers.',
  },
  {
    id: 's-3-2',
    subject: 'evs',
    topic: 'Solar System & Earth',
    difficulty: 3,
    source: 'bank',
    question: 'What causes day and night on Earth?',
    options: [
      'The Moon moving around the Earth',
      'The Earth revolving around the Sun once a year',
      'The Earth spinning (rotating) on its own axis',
      'Clouds covering the Sun each evening',
    ],
    correctIndex: 2,
    hint: 'One movement takes 24 hours (one day) and the other takes 365 days (one year).',
    workedExample:
      '1. Rotation = Earth spinning on its axis every 24 hours → Day and Night.\n2. Revolution = Earth orbiting the Sun every 365 days → Seasons.',
    explanation: 'Earth’s rotation on its axis every 24 hours causes day and night.',
  },
];
