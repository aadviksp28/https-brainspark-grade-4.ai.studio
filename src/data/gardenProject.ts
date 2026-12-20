import gardenImg from '../assets/images/sunny_school_garden_1797776538136.jpg';
import type { PlantLabScenario, RubricRule, StoryPassage } from '../types';

export const GARDEN_PROJECT_ID = 'proj-garden';

export const GARDEN_STORY_PASSAGE: StoryPassage = {
  id: 'story-sunny-garden',
  title: 'The Sunny School Garden',
  setting: 'Class 4 Courtyard Project',
  illustration: gardenImg,
  altText:
    'Two Class 4 students smile while watering three raised wooden beds of marigold and herb saplings arranged in neat rows across a sunny school courtyard.',
  wordCount: 94,
  glossary: {
    sapling: 'a young, small plant ready to grow in soil',
    evenly: 'the same exact amount for every bed or group',
    thrive: 'grow strong, bright, and healthy',
  },
  sentences: [
    'Class 4 built three raised wooden beds along the warm courtyard wall to start a school garden.',
    'Meera checked which corner stayed in bright morning sunlight before anyone picked up a trowel.',
    'Together, the friends planted neat rows of marigold and mint saplings so every plant had breathing room.',
    'Kabir brought 12 small watering cans of fresh water to share evenly among the three beds.',
    'By week two, the sunny beds burst with green leaves, while one shaded corner stayed pale and slow.',
  ],
};

export const GARDEN_READING_CHECK = {
  prompt: 'Which sentence proves the students picked the sunny spot BEFORE planting?',
  evidenceSentenceIndex: 1,
  explanation: 'Sentence ② shows Meera checked the bright morning sunlight before anyone started planting.',
};

export const GARDEN_MATH_PART_A = {
  prompt: 'Meera planted 3 neat rows with 4 marigold saplings in each row. How many saplings are in that bed?',
  rows: 3,
  cols: 4,
  options: ['7', '10', '12', '16'],
  correctIndex: 2,
  explanation: '3 rows × 4 saplings = 12 saplings (4 + 4 + 4 = 12).',
};

export const GARDEN_MATH_PART_B = {
  prompt: 'Kabir shares 12 watering cans evenly among the 3 raised beds. How many cans does each bed get?',
  total: 12,
  groups: 3,
  options: ['3', '4', '5', '9'],
  correctIndex: 1,
  explanation: '12 ÷ 3 = 4 watering cans for each raised bed!',
};

export const GARDEN_PLANT_LAB: PlantLabScenario = {
  id: 'garden-proj-lab',
  title: 'Check the Best Courtyard Bed',
  controlLabel: 'Sunny Bed (A)',
  testLabel: 'Shaded Bed (B)',
  controlConditions: { sunlight: 'bright', water: 'just_right', air: 'open' },
  initialTestConditions: { sunlight: 'shaded', water: 'just_right', air: 'open' },
  lockedVars: ['water', 'air'],
  goalSummary: 'Keep water and air fair. Compare bright sunlight with shade for your garden bed.',
  predictionOptions: [
    'The bright sunny bed will grow greener leaves and more oxygen bubbles.',
    'Both beds will grow identically with zero difference.',
    'The shaded bed will make much more sugar food.',
  ],
  correctPredictionIndex: 0,
  mode: 'fair_test',
};

export const GARDEN_REFLECTION_RUBRIC: RubricRule = {
  ideaLabel: '1. Garden Plan',
  ideaHint: 'Tell which bed or spot you would choose for your garden.',
  ideaKeywords: ['sunny', 'bright', 'light', 'sun', 'bed', 'plant', 'garden', 'row'],
  clueLabel: '2. Clue / Fact',
  clueHint: 'Mention water, air, rows, sharing, or sunlight.',
  clueKeywords: ['water', 'air', 'sunlight', 'sun', '12', '4', '3', 'equal', 'share', 'rows', 'healthy', 'oxygen', 'food'],
  sentenceLabel: '3. Neat Sentence',
  sentenceHint: 'Write at least 6 words with a capital start and full stop.',
  minWords: 6,
  requireCapAndPunctuation: true,
  encouragingModel: 'I would pick the sunny bed with 3 rows of 4 plants and share water equally so every leaf stays healthy.',
};
