import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppState,
  ChildProfile,
  ChildThemeId,
  CoreSubjectId,
  CustomQuiz,
  DifficultyLevel,
  FlaggedQuestion,
  LeaderboardAvatarId,
  LeaderboardEntry,
  MissedQuestion,
  QuizQuestion,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {
    ...(typeof window !== 'undefined'
      ? {
          experimentalForceLongPolling: true,
          experimentalLongPollingOptions: { timeoutSeconds: 8 },
        }
      : {}),
    ignoreUndefinedProperties: true,
  },
  firebaseConfig.firestoreDatabaseId
);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Required startup connectivity probe (deduplicated across StrictMode remounts).
// Probes the exact configured database over HTTPS REST with a short timeout so
// unauthenticated boots never hang on a persistent WebChannel watch stream.
let connectionProbePromise: Promise<void> | null = null;

export async function testConnection(): Promise<void> {
  if (connectionProbePromise) return connectionProbePromise;
  connectionProbePromise = (async () => {
    const dbId = encodeURIComponent(firebaseConfig.firestoreDatabaseId);
    const projectId = encodeURIComponent(firebaseConfig.projectId);
    const apiKey = encodeURIComponent(firebaseConfig.apiKey);
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${dbId}/documents/test/connection?key=${apiKey}`;

    if (typeof fetch !== 'function') {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch {
        // Expected permission-denied or transient offline state.
      }
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
      });
      // 200 or 403 (default-deny rules) both prove the database is live and reachable.
      if (res.status === 404 || res.status === 400) {
        console.error('Please check your Firebase configuration.');
      }
    } catch {
      // Transient offline state or restricted preview network; localStorage remains active.
    } finally {
      clearTimeout(timer);
    }
  })();
  return connectionProbePromise;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

// Track known cloud docs in memory so repeated saves use updateDoc directly (saves 1 read per write!)
const knownUserDocs = new Set<string>();
const knownLeaderboardDocs = new Set<string>();
let leaderboardCache: { fetchedAt: number; entries: LeaderboardEntry[] } | null = null;

export function clearCloudCache(): void {
  leaderboardCache = null;
}

const VALID_AVATAR_IDS: LeaderboardAvatarId[] = [
  'sparky_gold',
  'sparky_sky',
  'sparky_mint',
  'sparky_coral',
  'sparky_violet',
  'sparky_amber',
];

export function buildSafeNickname(preferred?: string | null, fallbackName?: string | null): string {
  const raw = (preferred?.trim() || fallbackName?.trim().split(/\s+/)[0] || 'Explorer')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = raw.slice(0, 24);
  return safe.length > 0 ? safe : 'Explorer';
}

function sanitizeAvatarId(avatarId?: string): LeaderboardAvatarId {
  return VALID_AVATAR_IDS.includes(avatarId as LeaderboardAvatarId)
    ? (avatarId as LeaderboardAvatarId)
    : 'sparky_gold';
}

function buildLeaderboardPayload(userId: string, state: AppState, fallbackName?: string) {
  const totalAnswered = Math.max(0, Math.min(1_000_000, Math.round(state.totalAnswered)));
  const totalCorrect = Math.max(0, Math.min(totalAnswered, Math.round(state.totalCorrect)));
  const masteredSkills = Math.min(
    40,
    Object.values(state.skillMastery).filter((s) => s.smartScore >= 80).length
  );
  const bestArcadeScore = Math.max(
    0,
    Math.min(100_000, Math.round(Math.max(state.highScores.numberBlaster, state.highScores.patternDash)))
  );
  return {
    ownerId: userId,
    displayName: buildSafeNickname(state.studentNickname, fallbackName),
    avatarId: sanitizeAvatarId(state.leaderboardAvatarId),
    xp: Math.max(0, Math.min(10_000_000, Math.round(state.xp))),
    totalCorrect,
    totalAnswered,
    dayStreak: Math.max(0, Math.min(10_000, Math.round(state.dayStreak))),
    masteredSkills,
    bestArcadeScore,
    visible: state.leaderboardVisible !== false,
  };
}

const VALID_CHILD_THEMES: ChildThemeId[] = [
  'sparky_gold',
  'space',
  'dinosaurs',
  'sports',
  'nature',
  'art',
];

function sanitizeChildProfile(profile?: ChildProfile): ChildProfile {
  const themeId: ChildThemeId = VALID_CHILD_THEMES.includes(profile?.themeId as ChildThemeId)
    ? (profile!.themeId as ChildThemeId)
    : 'sparky_gold';
  const out: ChildProfile = {
    themeId,
    likes: String(profile?.likes || '').trim().slice(0, 240),
    dislikes: String(profile?.dislikes || '').trim().slice(0, 240),
    parentNotes: String(profile?.parentNotes || '').trim().slice(0, 400),
  };
  const name = String(profile?.childName || '').trim().slice(0, 40);
  if (name) out.childName = name;
  return out;
}

function buildProgressPayload(userId: string, state: AppState, displayName?: string) {
  const trimmedSkillMap: Record<string, Record<string, unknown>> = {};
  const entries = Object.entries(state.skillMastery).slice(0, 40);
  for (const [k, v] of entries) {
    const item: Record<string, unknown> = {
      smartScore: Math.min(100, Math.max(0, Math.round(v.smartScore))),
      attempts: Math.max(0, Math.round(v.attempts)),
      correct: Math.max(0, Math.round(v.correct)),
      lastPracticed: String(v.lastPracticed || new Date().toISOString()).slice(0, 40),
    };
    if (typeof v.lessonCompleted === 'boolean') item.lessonCompleted = v.lessonCompleted;
    if (typeof v.independentAttempts === 'number') {
      item.independentAttempts = Math.max(0, Math.round(v.independentAttempts));
    }
    if (typeof v.independentCorrect === 'number') {
      item.independentCorrect = Math.max(0, Math.round(v.independentCorrect));
    }
    if (typeof v.assistedAttempts === 'number') {
      item.assistedAttempts = Math.max(0, Math.round(v.assistedAttempts));
    }
    if (v.retentionStage === 0 || v.retentionStage === 1 || v.retentionStage === 2 || v.retentionStage === 3) {
      item.retentionStage = v.retentionStage;
    }
    if (typeof v.nextReviewAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.nextReviewAt)) {
      item.nextReviewAt = v.nextReviewAt;
    }
    if (typeof v.lastIndependentAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.lastIndependentAt)) {
      item.lastIndependentAt = v.lastIndependentAt;
    }
    if (v.diagnosedLevel === 1 || v.diagnosedLevel === 2 || v.diagnosedLevel === 3) {
      item.diagnosedLevel = v.diagnosedLevel;
    }
    trimmedSkillMap[k] = item;
  }

  return {
    ownerId: userId,
    displayName: (displayName || 'Student').slice(0, 80),
    xp: Math.max(0, Math.min(10_000_000, Math.round(state.xp))),
    totalAnswered: Math.max(0, Math.round(state.totalAnswered)),
    totalCorrect: Math.max(0, Math.round(state.totalCorrect)),
    streakToGame: Math.max(0, Math.min(5, Math.round(state.streakToGame))),
    consecutiveCorrect: Math.max(0, Math.round(state.consecutiveCorrect)),
    consecutiveWrong: Math.max(0, Math.round(state.consecutiveWrong)),
    dailyGoal: Math.max(5, Math.min(50, Math.round(state.dailyGoal))),
    dailyAnswered: Math.max(0, Math.round(state.dailyAnswered)),
    dailyDate: /^\d{4}-\d{2}-\d{2}$/.test(state.dailyDate)
      ? state.dailyDate
      : new Date().toISOString().slice(0, 10),
    dayStreak: Math.max(0, Math.round(state.dayStreak)),
    parentPin: /^\d{4}$/.test(state.parentPin) ? state.parentPin : '1234',
    soundEnabled: Boolean(state.soundEnabled),
    difficultyBySubject: {
      math: Math.min(3, Math.max(1, state.difficultyBySubject.math)),
      english: Math.min(3, Math.max(1, state.difficultyBySubject.english)),
      evs: Math.min(3, Math.max(1, state.difficultyBySubject.evs)),
      custom: Math.min(3, Math.max(1, state.difficultyBySubject.custom)),
    },
    highScores: {
      numberBlaster: Math.max(0, Math.min(100_000, Math.round(state.highScores.numberBlaster))),
      patternDash: Math.max(0, Math.min(100_000, Math.round(state.highScores.patternDash))),
    },
    skillMastery: trimmedSkillMap,
    childProfile: sanitizeChildProfile(state.childProfile),
  };
}

export async function loadCloudBundle(userId: string): Promise<{
  progress: Partial<AppState> | null;
  quizzes: CustomQuiz[];
  missed: MissedQuestion[];
  flagged: FlaggedQuestion[];
}> {
  const userPath = `users/${userId}`;
  let progress: Partial<AppState> | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (snap.exists()) {
      knownUserDocs.add(userId);
      const data = snap.data();
      progress = {
        xp: Number(data.xp) || 0,
        totalAnswered: Number(data.totalAnswered) || 0,
        totalCorrect: Number(data.totalCorrect) || 0,
        streakToGame: Number(data.streakToGame) || 0,
        consecutiveCorrect: Number(data.consecutiveCorrect) || 0,
        consecutiveWrong: Number(data.consecutiveWrong) || 0,
        dailyGoal: Number(data.dailyGoal) || 15,
        dailyAnswered: Number(data.dailyAnswered) || 0,
        dailyDate: typeof data.dailyDate === 'string' ? data.dailyDate : new Date().toISOString().slice(0, 10),
        dayStreak: Number(data.dayStreak) || 0,
        parentPin: typeof data.parentPin === 'string' ? data.parentPin : '1234',
        soundEnabled: Boolean(data.soundEnabled),
        difficultyBySubject: data.difficultyBySubject,
        highScores: data.highScores,
        skillMastery: data.skillMastery || {},
        ...(data.childProfile && typeof data.childProfile === 'object'
          ? { childProfile: sanitizeChildProfile(data.childProfile as ChildProfile) }
          : {}),
      };
    } else {
      knownUserDocs.delete(userId);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let quizzes: CustomQuiz[] = [];
  if (progress) {
    const quizzesPath = `users/${userId}/worksheetQuizzes`;
    try {
      const q = query(
        collection(db, 'users', userId, 'worksheetQuizzes'),
        where('ownerId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(20)
      );
      const snap = await getDocs(q);
      quizzes = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'Worksheet Quiz'),
          questionCount: Number(data.questionCount) || (data.questions?.length ?? 0),
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
          questions: Array.isArray(data.questions) ? data.questions : [],
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, quizzesPath);
    }
  }

  let missed: MissedQuestion[] = [];
  if (progress) {
    const missedPath = `users/${userId}/missedQuestions`;
    try {
      const q = query(
        collection(db, 'users', userId, 'missedQuestions'),
        where('ownerId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(40)
      );
      const snap = await getDocs(q);
      missed = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          questionId: String(data.questionId || d.id),
          subject: data.subject,
          topic: String(data.topic || 'General'),
          question: String(data.question || ''),
          correctAnswer: String(data.correctAnswer || ''),
          workedExample: String(data.workedExample || ''),
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, missedPath);
    }
  }

  let flagged: FlaggedQuestion[] = [];
  if (progress) {
    const flaggedPath = `users/${userId}/flaggedQuestions`;
    try {
      const q = query(
        collection(db, 'users', userId, 'flaggedQuestions'),
        where('ownerId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      flagged = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          questionId: String(data.questionId || d.id),
          subject: data.subject,
          topic: String(data.topic || 'General'),
          question: String(data.question || ''),
          reason: String(data.reason || 'Needs review'),
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, flaggedPath);
    }
  }

  return { progress, quizzes, missed, flagged };
}

export async function saveUserProgressCloud(
  userId: string,
  state: AppState,
  displayName?: string
): Promise<void> {
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  const payload = buildProgressPayload(userId, state, displayName);
  try {
    if (!knownUserDocs.has(userId)) {
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        knownUserDocs.add(userId);
        return;
      }
      knownUserDocs.add(userId);
    }
    const { ownerId: _ownerId, parentPin: _pin, ...progressOnly } = payload;
    await updateDoc(ref, {
      ...progressOnly,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncLeaderboardEntryCloud(
  userId: string,
  state: AppState,
  fallbackName?: string
): Promise<void> {
  // Leaderboard create rule enforces hasParentUser(userId), so wait until user doc exists.
  if (!knownUserDocs.has(userId)) return;
  const path = `leaderboard/${userId}`;
  const ref = doc(db, 'leaderboard', userId);
  const payload = buildLeaderboardPayload(userId, state, fallbackName);
  try {
    if (!knownLeaderboardDocs.has(userId)) {
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          ...payload,
          updatedAt: serverTimestamp(),
        });
        knownLeaderboardDocs.add(userId);
        leaderboardCache = null;
        return;
      }
      knownLeaderboardDocs.add(userId);
    }
    const { ownerId: _ownerId, ...updatable } = payload;
    await updateDoc(ref, {
      ...updatable,
      updatedAt: serverTimestamp(),
    });
    leaderboardCache = null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboardEntries(
  forceRefresh = false
): Promise<LeaderboardEntry[]> {
  if (!forceRefresh && leaderboardCache && Date.now() - leaderboardCache.fetchedAt < 30_000) {
    return leaderboardCache.entries;
  }
  const path = 'leaderboard';
  try {
    // Single equality filter avoids composite index requirement; sorted client-side by chosen tab.
    const q = query(
      collection(db, 'leaderboard'),
      where('visible', '==', true),
      limit(30)
    );
    const snap = await getDocs(q);
    const entries: LeaderboardEntry[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        ownerId: String(data.ownerId || d.id),
        displayName: buildSafeNickname(data.displayName),
        avatarId: sanitizeAvatarId(data.avatarId),
        xp: Math.max(0, Number(data.xp) || 0),
        totalCorrect: Math.max(0, Number(data.totalCorrect) || 0),
        totalAnswered: Math.max(0, Number(data.totalAnswered) || 0),
        dayStreak: Math.max(0, Number(data.dayStreak) || 0),
        masteredSkills: Math.max(0, Number(data.masteredSkills) || 0),
        bestArcadeScore: Math.max(0, Number(data.bestArcadeScore) || 0),
        visible: Boolean(data.visible),
        updatedAt: data.updatedAt?.toDate
          ? data.updatedAt.toDate().toISOString()
          : new Date().toISOString(),
      };
    });
    leaderboardCache = { fetchedAt: Date.now(), entries };
    return entries;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveParentPinCloud(userId: string, pin: string): Promise<void> {
  if (!/^\d{4}$/.test(pin)) return;
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      parentPin: pin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveChildProfileCloud(
  userId: string,
  profile: ChildProfile
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      childProfile: sanitizeChildProfile(profile),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveWorksheetQuizCloud(
  userId: string,
  quiz: CustomQuiz
): Promise<void> {
  const safeId = quiz.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `quiz-${Date.now()}`;
  const path = `users/${userId}/worksheetQuizzes/${safeId}`;
  const boundedQuestions = quiz.questions.slice(0, 10);
  try {
    await setDoc(doc(db, 'users', userId, 'worksheetQuizzes', safeId), {
      ownerId: userId,
      title: quiz.title.slice(0, 120),
      questionCount: boundedQuestions.length,
      questions: boundedQuestions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteWorksheetQuizCloud(userId: string, quizId: string): Promise<void> {
  const path = `users/${userId}/worksheetQuizzes/${quizId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'worksheetQuizzes', quizId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMissedQuestionCloud(
  userId: string,
  entry: MissedQuestion
): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `miss-${Date.now()}`;
  const path = `users/${userId}/missedQuestions/${safeId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'missedQuestions', safeId), {
      ownerId: userId,
      questionId: entry.questionId.slice(0, 80),
      subject: entry.subject,
      topic: entry.topic.slice(0, 80),
      question: entry.question.slice(0, 800),
      correctAnswer: entry.correctAnswer.slice(0, 300),
      workedExample: entry.workedExample.slice(0, 1500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMissedQuestionCloud(userId: string, entryId: string): Promise<void> {
  const path = `users/${userId}/missedQuestions/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'missedQuestions', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveFlaggedQuestionCloud(
  userId: string,
  entry: FlaggedQuestion
): Promise<void> {
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `flag-${Date.now()}`;
  const path = `users/${userId}/flaggedQuestions/${safeId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'flaggedQuestions', safeId), {
      ownerId: userId,
      questionId: entry.questionId.slice(0, 80),
      subject: entry.subject,
      topic: entry.topic.slice(0, 80),
      question: entry.question.slice(0, 800),
      reason: entry.reason.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFlaggedQuestionCloud(userId: string, entryId: string): Promise<void> {
  const path = `users/${userId}/flaggedQuestions/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'flaggedQuestions', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SharedQuestionRecord extends QuizQuestion {
  createdBy: string;
  helpfulCount: number;
  flaggedCount: number;
  status: 'active' | 'hidden';
}

let sharedBankCache: { fetchedAt: number; items: SharedQuestionRecord[] } | null = null;
const savedSharedIdsSession = new Set<string>();

export function hashQuestionId(subject: string, questionText: string): string {
  const norm = `${subject}:${questionText.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `sq_${h1.toString(36)}_${h2.toString(36)}`;
}

export async function fetchSharedQuestionBank(
  forceRefresh = false
): Promise<SharedQuestionRecord[]> {
  if (!forceRefresh && sharedBankCache && Date.now() - sharedBankCache.fetchedAt < 300_000) {
    return sharedBankCache.items;
  }
  const path = 'questionBank';
  try {
    // Single equality filter avoids composite index requirement; filtered client-side by subject/difficulty.
    const q = query(
      collection(db, 'questionBank'),
      where('status', '==', 'active'),
      limit(60)
    );
    const snap = await getDocs(q);
    const items: SharedQuestionRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const subj =
        data.subject === 'english' || data.subject === 'evs' ? data.subject : 'math';
      const diff =
        data.difficulty === 2 || data.difficulty === 3 ? data.difficulty : 1;
      const opts = Array.isArray(data.options)
        ? data.options.slice(0, 4).map((o: unknown) => String(o))
        : ['Option A', 'Option B', 'Option C', 'Option D'];
      return {
        id: d.id,
        createdBy: String(data.createdBy || ''),
        subject: subj as CoreSubjectId,
        skillId: typeof data.skillId === 'string' && data.skillId ? data.skillId : undefined,
        topic: String(data.topic || 'General'),
        difficulty: diff as DifficultyLevel,
        passage: typeof data.passage === 'string' && data.passage ? data.passage : undefined,
        question: String(data.question || ''),
        options: opts,
        correctIndex: Math.max(0, Math.min(3, Number(data.correctIndex) || 0)),
        hint: String(data.hint || ''),
        workedExample: String(data.workedExample || ''),
        explanation: String(data.explanation || ''),
        helpfulCount: Math.max(0, Number(data.helpfulCount) || 0),
        flaggedCount: Math.max(0, Number(data.flaggedCount) || 0),
        status: data.status === 'hidden' ? 'hidden' : 'active',
        source: 'bank',
      };
    });
    sharedBankCache = { fetchedAt: Date.now(), items };
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSharedQuestionCloud(
  userId: string,
  question: QuizQuestion
): Promise<{ saved: boolean; id: string }> {
  if (
    !knownUserDocs.has(userId) ||
    question.subject === 'custom' ||
    !Array.isArray(question.options) ||
    question.options.length !== 4
  ) {
    return { saved: false, id: '' };
  }
  const qId = hashQuestionId(question.subject, question.question);
  if (savedSharedIdsSession.has(qId)) {
    return { saved: false, id: qId };
  }
  savedSharedIdsSession.add(qId);

  const path = `questionBank/${qId}`;
  const ref = doc(db, 'questionBank', qId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const curr = existing.data();
      const nextHelpful = Math.min(100_000, (Number(curr.helpfulCount) || 0) + 1);
      await updateDoc(ref, { helpfulCount: nextHelpful });
      return { saved: false, id: qId };
    }

    const payload: Record<string, unknown> = {
      createdBy: userId,
      subject: question.subject,
      topic: (question.topic || 'General').slice(0, 80),
      difficulty:
        question.difficulty === 2 || question.difficulty === 3 ? question.difficulty : 1,
      question: question.question.slice(0, 600),
      options: question.options.slice(0, 4).map((o) => String(o).slice(0, 200)),
      correctIndex: Math.max(0, Math.min(3, Math.round(question.correctIndex))),
      hint: String(question.hint || '').slice(0, 300),
      workedExample: String(question.workedExample || '').slice(0, 1200),
      explanation: String(question.explanation || '').slice(0, 600),
      helpfulCount: 1,
      flaggedCount: 0,
      status: 'active',
      createdAt: serverTimestamp(),
    };
    if (question.skillId) payload.skillId = question.skillId.slice(0, 80);
    if (question.passage) payload.passage = question.passage.slice(0, 800);

    await setDoc(ref, payload);
    sharedBankCache = null;
    return { saved: true, id: qId };
  } catch {
    // Non-blocking community cache write; never disrupt the kid's learning flow.
    return { saved: false, id: qId };
  }
}

export async function flagSharedQuestionCloud(questionId: string): Promise<void> {
  if (!questionId.startsWith('sq_')) return;
  const ref = doc(db, 'questionBank', questionId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const nextFlags = Math.min(100_000, (Number(snap.data().flaggedCount) || 0) + 1);
    if (nextFlags >= 3) {
      await updateDoc(ref, { flaggedCount: nextFlags, status: 'hidden' });
    } else {
      await updateDoc(ref, { flaggedCount: nextFlags });
    }
    sharedBankCache = null;
  } catch {
    // Ignore transient flag write errors
  }
}

export async function hideSharedQuestionCloud(questionId: string): Promise<void> {
  if (!questionId.startsWith('sq_')) return;
  try {
    await updateDoc(doc(db, 'questionBank', questionId), { status: 'hidden' });
    sharedBankCache = null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `questionBank/${questionId}`);
  }
}
