export type SubjectId = 'math' | 'english' | 'evs' | 'custom';
export type CoreSubjectId = 'math' | 'english' | 'evs';
export type DifficultyLevel = 1 | 2 | 3;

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
}

export interface QuizQuestion {
  id: string;
  subject: SubjectId;
  skillId?: string;
  topic: string;
  difficulty: DifficultyLevel;
  passage?: string;
  visual?: QuestionVisualSpec;
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
  workedExample: string;
  explanation: string;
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
export type SparkyChatMode = 'clue' | 'first_step' | 'walkthrough' | 'followup';

export interface SparkyMessage {
  id: string;
  role: 'sparky' | 'kid';
  text: string;
  mood?: SparkyMood;
  label?: string;
}

export interface SparkyReply {
  reply: string;
  mood: SparkyMood;
  steps: string[];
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
}
