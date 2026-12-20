export type SubjectId = 'math' | 'english' | 'evs' | 'custom';
export type CoreSubjectId = 'math' | 'english' | 'evs';
export type DifficultyLevel = 1 | 2 | 3;

export type EnrichmentTag =
  | 'singapore_cpa'
  | 'common_core_reasoning'
  | 'ngss_investigation';

export type AnswerMode =
  | 'mcq'
  | 'number'
  | 'fraction'
  | 'shade_fraction'
  | 'compare'
  | 'short_explain'
  | 'evidence_pick'
  | 'order_steps'
  | 'rubric_write'
  | 'predict_observe';

export type QuestionVisualSpec =
  | {
      type: 'fraction_bar';
      numerator: number;
      denominator: number;
      label?: string;
    }
  | {
      type: 'analog_clock';
      hour: number;
      minute: number;
      label?: string;
    }
  | {
      type: 'rectangle';
      length: number;
      width: number;
      unit: string;
      label?: string;
    }
  | {
      type: 'place_value';
      thousands: number;
      hundreds: number;
      tens: number;
      ones: number;
    };

export type FractionModelSpec =
  | {
      mode: 'bar';
      denominator: number;
      initialShaded?: number;
      label?: string;
    }
  | {
      mode: 'circle';
      denominator: number;
      initialShaded?: number;
      label?: string;
    }
  | {
      mode: 'equivalent_strips';
      baseNum: number;
      baseDen: number;
      compareDen: number;
      initialCompareNum?: number;
      label?: string;
    }
  | {
      mode: 'number_line';
      denominator: number;
      markers: Array<{ num: number; label: string; color?: string }>;
      label?: string;
    }
  | {
      mode: 'combine';
      denominator: number;
      firstNum: number;
      secondNum: number;
      operation: 'add' | 'subtract';
      label?: string;
    };

export type ArrayModelSpec =
  | {
      mode: 'array';
      rows: number;
      cols: number;
      itemLabel?: string;
      highlightSplitCol?: number;
      label?: string;
    }
  | {
      mode: 'groups';
      groups: number;
      perGroup: number;
      groupLabel?: string;
      itemLabel?: string;
      label?: string;
    }
  | {
      mode: 'sharing';
      total: number;
      groups: number;
      trayLabel?: string;
      itemLabel?: string;
      label?: string;
    };

export interface HintLadder {
  visualNudge: string;
  strategyClue: string;
  firstStep: string;
  walkthrough: string[];
}

export interface StoryPassage {
  id: string;
  title: string;
  setting: string;
  illustration: string;
  altText: string;
  sentences: string[];
  glossary?: Record<string, string>;
  wordCount: number;
}

export type SunlightLevel = 'bright' | 'shaded' | 'dark';
export type WaterLevel = 'dry' | 'just_right' | 'waterlogged';
export type AirLevel = 'open' | 'sealed';

export interface PlantCondition {
  sunlight: SunlightLevel;
  water: WaterLevel;
  air: AirLevel;
}

export interface EvidenceTableRow {
  id: string;
  plantLabel: string;
  conditions: string;
  leafState: string;
  oxygenBubbles: string;
  statusTag: string;
  isHealthy: boolean;
}

export interface PlantLabScenario {
  id: string;
  title: string;
  controlLabel: string;
  testLabel: string;
  controlConditions: PlantCondition;
  initialTestConditions: PlantCondition;
  lockedVars?: Array<'sunlight' | 'water' | 'air'>;
  goalSummary: string;
  predictionOptions: string[];
  correctPredictionIndex: number;
  observationPrompt?: string;
  evidenceRows?: EvidenceTableRow[];
  correctEvidenceRowId?: string;
  mode?: 'explore' | 'fair_test' | 'evidence_table' | 'full_cer';
}

export interface RubricRule {
  ideaLabel: string;
  ideaHint: string;
  ideaKeywords: string[];
  clueLabel: string;
  clueHint: string;
  clueKeywords: string[];
  sentenceLabel: string;
  sentenceHint: string;
  minWords: number;
  requireCapAndPunctuation: boolean;
  encouragingModel: string;
}

export interface RubricCheckItem {
  id: 'idea' | 'clue' | 'sentence';
  label: string;
  met: boolean;
  note: string;
}

export interface RubricCheckResult {
  score: 0 | 1 | 2 | 3;
  passed: boolean;
  headline: string;
  nextStep: string;
  items: RubricCheckItem[];
}

export interface WritingSample {
  id: string;
  nodeId: string;
  prompt: string;
  response: string;
  score: 0 | 1 | 2 | 3;
  createdAt: string;
}

export interface PathwayLessonSlide {
  step: 1 | 2 | 3;
  kind: 'concrete' | 'pictorial' | 'abstract';
  title: string;
  body: string;
  exampleCaption?: string;
  model?: FractionModelSpec;
  arrayModel?: ArrayModelSpec;
  passageId?: string;
  highlightSentenceIdx?: number;
  plantLabPreview?: PlantLabScenario;
  ruleHighlight?: string;
}

export interface PathwayNode {
  id: string;
  subject: CoreSubjectId;
  order: number;
  code: string;
  title: string;
  shortDesc: string;
  prerequisites: string[];
  cbseGoal: string;
  enrichmentTag?: EnrichmentTag;
  enrichmentLabel?: string;
  lessonSlides: PathwayLessonSlide[];
  guidedCheck: {
    prompt: string;
    options: string[];
    correctIndex: number;
    feedback: string;
  };
  masteryIndependentTarget: number;
  requiresSpecialMode?: AnswerMode;
}

export interface SkillDefinition {
  id: string;
  subject: CoreSubjectId;
  name: string;
  shortDesc: string;
}

export interface SkillMastery {
  smartScore: number; // 0-100 IXL-style mastery score
  attempts: number;
  correct: number;
  lastPracticed: string;
  // Additive learning-release metrics (optional for v3 backward compatibility)
  lessonCompleted?: boolean;
  independentAttempts?: number;
  independentCorrect?: number;
  assistedAttempts?: number;
  retentionStage?: 0 | 1 | 2 | 3; // 0=learning, 1=+2d, 2=+4d, 3=+7d retained
  nextReviewAt?: string; // YYYY-MM-DD
  lastIndependentAt?: string; // YYYY-MM-DD
  diagnosedLevel?: DifficultyLevel;
}

export interface QuizQuestion {
  id: string;
  subject: SubjectId;
  skillId?: string;
  nodeId?: string;
  topic: string;
  difficulty: DifficultyLevel;
  passage?: string;
  passageId?: string;
  evidenceSentenceIndex?: number; // 0-based index in StoryPassage.sentences
  evidenceRows?: EvidenceTableRow[];
  correctEvidenceRowId?: string;
  orderItems?: Array<{ id: string; text: string }>;
  correctOrder?: string[];
  rubric?: RubricRule;
  plantLab?: PlantLabScenario;
  visual?: QuestionVisualSpec;
  fractionModel?: FractionModelSpec;
  arrayModel?: ArrayModelSpec;
  question: string;
  options: string[];
  correctIndex: number;
  answerMode?: AnswerMode;
  acceptedAnswers?: string[]; // normalized strings e.g. ['1/2', '2/4'] or ['36']
  requireSimplified?: boolean;
  unitLabel?: string;
  compareValues?: [string, string]; // for 'compare' mode (<, =, >)
  explainStarter?: string;
  hint: string;
  hintLadder?: HintLadder;
  workedExample: string;
  explanation: string;
  enrichmentTag?: EnrichmentTag;
  source?: 'bank' | 'gemini' | 'gemini-worksheet';
}

export interface CustomQuiz {
  id: string;
  title: string;
  questionCount: number;
  createdAt: string;
  questions: QuizQuestion[];
}

export interface MissedQuestion {
  id: string;
  questionId: string;
  subject: SubjectId;
  topic: string;
  question: string;
  correctAnswer: string;
  workedExample: string;
  createdAt: string;
}

export interface FlaggedQuestion {
  id: string;
  questionId: string;
  subject: SubjectId;
  topic: string;
  question: string;
  reason: string;
  createdAt: string;
}

export interface WorkCheckResult {
  readSteps: string;
  status: 'on_track' | 'small_mistake' | 'unclear';
  feedback: string;
}

export interface ExplainResult {
  strongReasoning: boolean;
  bonusXp: number;
  feedback: string;
}

export type SparkyMood = 'idle' | 'thinking' | 'explain' | 'celebrate';
export type SparkyChatMode =
  | 'clue'
  | 'strategy'
  | 'first_step'
  | 'walkthrough'
  | 'followup';

export interface SparkyMessage {
  id: string;
  role: 'sparky' | 'kid';
  text: string;
  mood?: SparkyMood;
  label?: string;
  rung?: 1 | 2 | 3 | 4;
}

export interface SparkyReply {
  reply: string;
  mood: SparkyMood;
  steps: string[];
}

export interface DiagnosticAnswerRecord {
  questionId: string;
  subject: CoreSubjectId;
  skillId?: string;
  correct: boolean;
}

export interface DiagnosticState {
  status: 'not_started' | 'in_progress' | 'done';
  completedAt?: string;
  answers: DiagnosticAnswerRecord[];
  recommendedLevels?: Record<CoreSubjectId, DifficultyLevel>;
  summary?: string;
}

export interface DailyPlanItem {
  id: string;
  type: 'pathway' | 'review' | 'english' | 'science' | 'project';
  subject: CoreSubjectId;
  targetId: string | null;
  label: string;
  subtitle: string;
  completed: boolean;
}

export interface DailyPlanState {
  date: string; // YYYY-MM-DD
  items: DailyPlanItem[];
}

export type LeaderboardAvatarId =
  | 'sparky_gold'
  | 'sparky_sky'
  | 'sparky_mint'
  | 'sparky_coral'
  | 'sparky_violet'
  | 'sparky_amber';

export interface LeaderboardEntry {
  ownerId: string;
  displayName: string;
  avatarId: LeaderboardAvatarId;
  xp: number;
  totalCorrect: number;
  totalAnswered: number;
  dayStreak: number;
  masteredSkills: number;
  bestArcadeScore: number;
  visible: boolean;
  updatedAt: string;
}

export type ChildThemeId =
  | 'sparky_gold'
  | 'space'
  | 'dinosaurs'
  | 'sports'
  | 'nature'
  | 'art';

export interface ChildProfile {
  childName?: string;
  themeId: ChildThemeId;
  likes: string;
  dislikes: string;
  parentNotes: string;
}

export interface AppState {
  xp: number;
  totalAnswered: number;
  totalCorrect: number;
  streakToGame: number;
  consecutiveCorrect: number;
  consecutiveWrong: number;
  dailyGoal: number;
  dailyAnswered: number;
  dailyDate: string; // YYYY-MM-DD
  dayStreak: number;
  difficultyBySubject: Record<SubjectId, DifficultyLevel>;
  skillMastery: Record<string, SkillMastery>;
  customQuizzes: CustomQuiz[];
  missedQuestions: MissedQuestion[];
  flaggedQuestions: FlaggedQuestion[];
  parentPin: string;
  soundEnabled: boolean;
  highScores: {
    numberBlaster: number;
    patternDash: number;
  };
  // Additive learning-release preferences (kept local safely; skillMastery syncs to cloud)
  enrichmentEnabled?: Record<CoreSubjectId, boolean>;
  parentUnlockedNodes?: string[];
  diagnostic?: DiagnosticState;
  dailyPlan?: DailyPlanState;
  recentWritingSamples?: WritingSample[];
  // Optional student competition profile (local prefs; synced safely to PII-free /leaderboard)
  studentNickname?: string;
  leaderboardAvatarId?: LeaderboardAvatarId;
  leaderboardVisible?: boolean;
  // Private parent personalization profile (synced strictly inside /users/{userId})
  childProfile?: ChildProfile;
}
