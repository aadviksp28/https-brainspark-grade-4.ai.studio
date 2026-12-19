import type { AppState } from '../types';

const STORAGE_KEY = 'brainspark_grade4_state_v2';

export const DEFAULT_STATE: AppState = {
  xp: 0,
  totalAnswered: 0,
  totalCorrect: 0,
  streakToGame: 0,
  consecutiveCorrect: 0,
  consecutiveWrong: 0,
  difficultyBySubject: {
    math: 1,
    english: 1,
    evs: 1,
    custom: 1,
  },
  topicStats: {},
  customQuiz: null,
  parentPin: '1234',
  soundEnabled: true,
  highScores: {
    numberBlaster: 0,
    patternDash: 0,
  },
};

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      difficultyBySubject: {
        ...DEFAULT_STATE.difficultyBySubject,
        ...(parsed.difficultyBySubject ?? {}),
      },
      highScores: {
        ...DEFAULT_STATE.highScores,
        ...(parsed.highScores ?? {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}
