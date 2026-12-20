import type { AppState } from '../types';

const GUEST_STORAGE_KEY = 'brainspark_grade4_state_v3';

export function getStorageKey(uid?: string | null): string {
  const safeUid = uid ? uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) : '';
  return safeUid ? `${GUEST_STORAGE_KEY}_u_${safeUid}` : GUEST_STORAGE_KEY;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_STATE: AppState = {
  xp: 0,
  totalAnswered: 0,
  totalCorrect: 0,
  streakToGame: 0,
  consecutiveCorrect: 0,
  consecutiveWrong: 0,
  dailyGoal: 15,
  dailyAnswered: 0,
  dailyDate: getTodayIso(),
  dayStreak: 0,
  difficultyBySubject: {
    math: 1,
    english: 1,
    evs: 1,
    custom: 1,
  },
  skillMastery: {},
  customQuizzes: [],
  missedQuestions: [],
  flaggedQuestions: [],
  parentPin: '1234',
  soundEnabled: true,
  highScores: {
    numberBlaster: 0,
    patternDash: 0,
  },
  enrichmentEnabled: {
    math: true,
    english: true,
    evs: true,
  },
  parentUnlockedNodes: [],
  diagnostic: {
    status: 'not_started',
    answers: [],
  },
  leaderboardAvatarId: 'sparky_gold',
  leaderboardVisible: true,
  childProfile: {
    childName: '',
    themeId: 'sparky_gold',
    likes: '',
    dislikes: '',
    parentNotes: '',
  },
};

export function loadAppState(uid?: string | null): AppState {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const today = getTodayIso();
    const isSameDay = parsed.dailyDate === today;

    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      dailyDate: today,
      dailyAnswered: isSameDay ? Number(parsed.dailyAnswered) || 0 : 0,
      difficultyBySubject: {
        ...DEFAULT_STATE.difficultyBySubject,
        ...(parsed.difficultyBySubject ?? {}),
      },
      highScores: {
        ...DEFAULT_STATE.highScores,
        ...(parsed.highScores ?? {}),
      },
      enrichmentEnabled: {
        math: true,
        english: true,
        evs: true,
        ...(parsed.enrichmentEnabled ?? {}),
      },
      parentUnlockedNodes: Array.isArray(parsed.parentUnlockedNodes)
        ? parsed.parentUnlockedNodes
        : [],
      diagnostic: parsed.diagnostic
        ? {
            status: parsed.diagnostic.status ?? 'not_started',
            completedAt: parsed.diagnostic.completedAt,
            answers: Array.isArray(parsed.diagnostic.answers) ? parsed.diagnostic.answers : [],
            recommendedLevels: parsed.diagnostic.recommendedLevels,
            summary: parsed.diagnostic.summary,
          }
        : { status: 'not_started', answers: [] },
      dailyPlan:
        parsed.dailyPlan && parsed.dailyPlan.date === today ? parsed.dailyPlan : undefined,
      recentWritingSamples: Array.isArray(parsed.recentWritingSamples)
        ? parsed.recentWritingSamples.slice(0, 3)
        : [],
      skillMastery: parsed.skillMastery ?? {},
      customQuizzes: Array.isArray(parsed.customQuizzes) ? parsed.customQuizzes : [],
      missedQuestions: Array.isArray(parsed.missedQuestions) ? parsed.missedQuestions : [],
      flaggedQuestions: Array.isArray(parsed.flaggedQuestions) ? parsed.flaggedQuestions : [],
      leaderboardVisible: parsed.leaderboardVisible ?? true,
      leaderboardAvatarId: parsed.leaderboardAvatarId ?? 'sparky_gold',
      studentNickname: typeof parsed.studentNickname === 'string' ? parsed.studentNickname.slice(0, 24) : undefined,
      childProfile: parsed.childProfile
        ? {
            childName: typeof parsed.childProfile.childName === 'string' ? parsed.childProfile.childName.slice(0, 40) : '',
            themeId: parsed.childProfile.themeId ?? 'sparky_gold',
            likes: typeof parsed.childProfile.likes === 'string' ? parsed.childProfile.likes.slice(0, 240) : '',
            dislikes: typeof parsed.childProfile.dislikes === 'string' ? parsed.childProfile.dislikes.slice(0, 240) : '',
            parentNotes: typeof parsed.childProfile.parentNotes === 'string' ? parsed.childProfile.parentNotes.slice(0, 400) : '',
          }
        : structuredClone(DEFAULT_STATE.childProfile),
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveAppState(state: AppState, uid?: string | null): void {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

// Compute SmartScore update (IXL-style: grows faster on streaks, gentle dip on mistakes)
export function calculateNextSmartScore(
  currentScore: number,
  isCorrect: boolean,
  difficulty: 1 | 2 | 3,
  streak: number
): number {
  if (isCorrect) {
    const base = difficulty === 3 ? 16 : difficulty === 2 ? 14 : 11;
    const streakBonus = Math.min(8, streak * 2);
    const taper = currentScore >= 85 ? 0.55 : currentScore >= 65 ? 0.8 : 1;
    const gain = Math.max(4, Math.round((base + streakBonus) * taper));
    return Math.min(100, currentScore + gain);
  }
  const dip = currentScore >= 80 ? 6 : 4;
  return Math.max(0, currentScore - dip);
}
