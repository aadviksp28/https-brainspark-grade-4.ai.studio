export type SubjectId = 'math' | 'english' | 'evs' | 'custom';
export type CoreSubjectId = 'math' | 'english' | 'evs';
export type DifficultyLevel = 1 | 2 | 3;

export interface QuizQuestion {
  id: string;
  subject: SubjectId;
  topic: string;
  difficulty: DifficultyLevel;
  passage?: string;
  question: string;
  options: string[];
  correctIndex: number;
  hint: string;
  workedExample: string;
  explanation: string;
  source?: 'bank' | 'gemini' | 'gemini-worksheet';
}

export interface TopicStat {
  subject: SubjectId;
  attempts: number;
  correct: number;
  lastPracticed: string;
}

export interface CustomQuiz {
  title: string;
  createdAt: string;
  questions: QuizQuestion[];
}

export interface AppState {
  xp: number;
  totalAnswered: number;
  totalCorrect: number;
  streakToGame: number;
  consecutiveCorrect: number;
  consecutiveWrong: number;
  difficultyBySubject: Record<SubjectId, DifficultyLevel>;
  topicStats: Record<string, TopicStat>;
  customQuiz: CustomQuiz | null;
  parentPin: string;
  soundEnabled: boolean;
  highScores: {
    numberBlaster: number;
    patternDash: number;
  };
}
