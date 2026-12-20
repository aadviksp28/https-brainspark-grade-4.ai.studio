import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  Compass,
  Flag,
  Home,
  Layers,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Minimize2,
  PenLine,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  AppState,
  ChildProfile,
  CoreSubjectId,
  CustomQuiz,
  DailyPlanItem,
  DiagnosticState,
  DifficultyLevel,
  ExplainResult,
  FlaggedQuestion,
  MissedQuestion,
  PathwayNode,
  QuizQuestion,
  RubricCheckResult,
  SparkyChatMode,
  SparkyMessage,
  SparkyMood,
  SubjectId,
} from './types';
import { FRACTIONS_PATHWAY_NODES, FRACTIONS_PATHWAY_QUESTIONS } from './data/fractionsPathway';
import { MULT_DIV_PATHWAY_NODES, MULT_DIV_PATHWAY_QUESTIONS } from './data/multDivPathway';
import {
  ENGLISH_PATHWAY_NODES,
  ENGLISH_PATHWAY_QUESTIONS,
  STORY_PASSAGE_MAP,
} from './data/englishPathway';
import { SCIENCE_PATHWAY_NODES, SCIENCE_PATHWAY_QUESTIONS } from './data/sciencePathway';
import { GARDEN_PROJECT_ID } from './data/gardenProject';
import { DIFFICULTY_META, FALLBACK_QUESTIONS, SKILL_TREE, SUBJECTS } from './data/questionBank';
import {
  DEFAULT_STATE,
  calculateNextSmartScore,
  getTodayIso,
  loadAppState,
  saveAppState,
} from './utils/storage';
import {
  buildDailyBalancedPlan,
  checkFractionEntry,
  checkNumericEntry,
  checkOrderSteps,
  computeNextRetentionState,
  evaluateRubricWrite,
  isReviewDue,
} from './utils/learning';
import { playSound } from './utils/sound';
import {
  checkServerHealth,
  evaluateExplanation,
  requestAdaptiveQuestion,
  requestSparkyReply,
  setStudyApiStudentId,
} from './services/studyApi';
import {
  auth,
  buildSafeNickname,
  clearCloudCache,
  deleteFlaggedQuestionCloud,
  deleteMissedQuestionCloud,
  deleteWorksheetQuizCloud,
  fetchSharedQuestionBank,
  flagSharedQuestionCloud,
  loadCloudBundle,
  saveChildProfileCloud,
  saveFlaggedQuestionCloud,
  saveMissedQuestionCloud,
  saveParentPinCloud,
  saveSharedQuestionCloud,
  saveUserProgressCloud,
  saveWorksheetQuizCloud,
  signInWithGoogle,
  signOutAccount,
  syncLeaderboardEntryCloud,
  testConnection,
} from './lib/firebase';
import type { SharedQuestionRecord } from './lib/firebase';
import ScratchpadCanvas from './components/ScratchpadCanvas';
import QuestionVisual from './components/QuestionVisual';
import FractionLab from './components/FractionLab';
import ArrayLab from './components/ArrayLab';
import StoryPassageCard from './components/StoryPassageCard';
import OrderStepsCard from './components/OrderStepsCard';
import PlantLab from './components/PlantLab';
import ConceptLessonCard from './components/ConceptLessonCard';
import SkillTreeModal from './components/SkillTreeModal';
import DailyPlanDrawer from './components/DailyPlanDrawer';
import DiagnosticModal from './components/DiagnosticModal';
import RewardMiniGame from './components/RewardMiniGame';
import ParentModeModal from './components/ParentModeModal';
import LeaderboardModal from './components/LeaderboardModal';
import HomeScreen from './components/HomeScreen';
import MiniProjectView from './components/MiniProjectView';
import SparkyHintCoach, { SparkyAvatar } from './components/SparkyHintCoach';

const ALL_PATHWAY_NODES: PathwayNode[] = [
  ...FRACTIONS_PATHWAY_NODES,
  ...MULT_DIV_PATHWAY_NODES,
  ...ENGLISH_PATHWAY_NODES,
  ...SCIENCE_PATHWAY_NODES,
];

const ALL_PATHWAY_QUESTIONS: QuizQuestion[] = [
  ...FRACTIONS_PATHWAY_QUESTIONS,
  ...MULT_DIV_PATHWAY_QUESTIONS,
  ...ENGLISH_PATHWAY_QUESTIONS,
  ...SCIENCE_PATHWAY_QUESTIONS,
];

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [geminiAvailable, setGeminiAvailable] = useState(false);

  // Firebase Auth & Sync state
  const [user, setUser] = useState<User | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const hasHydratedCloudRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const lastSyncedDigestRef = useRef('');
  const activeUidRef = useRef<string | null>(null);
  const userRef = useRef<User | null>(null);
  const pendingSaveStateRef = useRef<AppState | null>(null);

  // Active view & study session
  const [viewMode, setViewMode] = useState<'home' | 'study' | 'project'>('home');
  const [focusReading, setFocusReading] = useState(false);
  const [activeSubject, setActiveSubject] = useState<SubjectId>('math');
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [showingLessonNodeId, setShowingLessonNodeId] = useState<string | null>(null);
  const [topicFocus, setTopicFocus] = useState('');
  const [activeCustomQuizId, setActiveCustomQuizId] = useState<string | null>(null);
  const [customIndex, setCustomIndex] = useState(0);
  const [questionCount, setQuestionCount] = useState(1);

  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const [questionNotice, setQuestionNotice] = useState('');

  // Multi-mode Answer State
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [numericDraft, setNumericDraft] = useState('');
  const [fracNumDraft, setFracNumDraft] = useState('');
  const [fracDenDraft, setFracDenDraft] = useState('');
  const [shadedValue, setShadedValue] = useState(0);
  const [shortExplainDraft, setShortExplainDraft] = useState('');
  const [shortExplainEval, setShortExplainEval] = useState<ExplainResult | null>(null);
  const [checkingShortExplain, setCheckingShortExplain] = useState(false);
  const [selectedEvidenceIdx, setSelectedEvidenceIdx] = useState<number | null>(null);
  const [selectedEvidenceRowId, setSelectedEvidenceRowId] = useState<string | null>(null);
  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [rubricDraft, setRubricDraft] = useState('');
  const [rubricEval, setRubricEval] = useState<RubricCheckResult | null>(null);
  const [labPredictionIdx, setLabPredictionIdx] = useState<number | null>(null);
  const [labSimDone, setLabSimDone] = useState(false);

  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [lastSubmittedDisplay, setLastSubmittedDisplay] = useState('');

  // Sparky Interactive Robot & Optional Scratchpad
  const [sparkyOpen, setSparkyOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [sparkyMood, setSparkyMood] = useState<SparkyMood>('idle');
  const [sparkyMessages, setSparkyMessages] = useState<SparkyMessage[]>([]);
  const [sparkyWalkthroughSteps, setSparkyWalkthroughSteps] = useState<string[]>([]);
  const [sparkyRevealedSteps, setSparkyRevealedSteps] = useState(0);
  const [sparkyLoading, setSparkyLoading] = useState(false);
  const [sparkyMaxRung, setSparkyMaxRung] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [sparkyHasClue, setSparkyHasClue] = useState(false);
  const [sparkyHasStrategy, setSparkyHasStrategy] = useState(false);
  const [sparkyHasFirstStep, setSparkyHasFirstStep] = useState(false);
  const [sparkySpeaking, setSparkySpeaking] = useState(false);

  // Adaptive feedback & Explain-Back bonus
  const [adaptiveNotice, setAdaptiveNotice] = useState('');
  const [workedExampleText, setWorkedExampleText] = useState('');
  const [nudgeMessage, setNudgeMessage] = useState('');
  const [showExplainBox, setShowExplainBox] = useState(false);
  const [explainText, setExplainText] = useState('');
  const [explainBusy, setExplainBusy] = useState(false);
  const [explainResult, setExplainResult] = useState<ExplainResult | null>(null);

  // Audio Read-Aloud & Question Report
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportedIds, setReportedIds] = useState<string[]>([]);

  // Modals
  const [showSkillTree, setShowSkillTree] = useState(false);
  const [showDailyPlan, setShowDailyPlan] = useState(false);
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [showMiniGame, setShowMiniGame] = useState(false);
  const [showParentModal, setShowParentModal] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [guestXpAvailable, setGuestXpAvailable] = useState(0);
  const [sharedQuestions, setSharedQuestions] = useState<SharedQuestionRecord[]>([]);
  const sharedQuestionsRef = useRef<SharedQuestionRecord[]>([]);

  const recentQuestionsRef = useRef<string[]>([]);
  const prefetchQueueRef = useRef<Record<string, QuizQuestion>>({});
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const requestTokenRef = useRef(0);
  const gameUnlockTimerRef = useRef<number | null>(null);
  const appStateRef = useRef(appState);

  const computeSyncDigest = useCallback((s: AppState) => {
    const masterySig = Object.entries(s.skillMastery)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v.smartScore}:${v.attempts}:${v.correct}:${v.retentionStage ?? 0}`)
      .join('|');
    return [
      s.xp,
      s.totalAnswered,
      s.totalCorrect,
      s.streakToGame,
      s.consecutiveCorrect,
      s.consecutiveWrong,
      s.dailyGoal,
      s.dailyAnswered,
      s.dailyDate,
      s.dayStreak,
      s.soundEnabled ? 1 : 0,
      s.highScores.numberBlaster,
      s.highScores.patternDash,
      s.studentNickname ?? '',
      s.leaderboardAvatarId ?? 'sparky_gold',
      s.leaderboardVisible === false ? 0 : 1,
      s.childProfile?.childName ?? '',
      s.childProfile?.themeId ?? 'sparky_gold',
      s.childProfile?.likes ?? '',
      s.childProfile?.dislikes ?? '',
      s.childProfile?.parentNotes ?? '',
      masterySig,
    ].join('#');
  }, []);

  // Persist locally strictly scoped per signed-in UID (zero cross-account bleed!)
  useEffect(() => {
    appStateRef.current = appState;
    userRef.current = user;
    saveAppState(appState, user?.uid ?? null);
  }, [appState, user]);

  // Flush any pending save for the outgoing account before switching/signing out
  const flushCloudProgressSave = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const currentUser = userRef.current;
    const stateToSave = pendingSaveStateRef.current;
    pendingSaveStateRef.current = null;
    if (!currentUser || !stateToSave || !hasHydratedCloudRef.current) return;
    const digest = computeSyncDigest(stateToSave);
    if (digest === lastSyncedDigestRef.current) return;
    lastSyncedDigestRef.current = digest;
    const fallbackName = currentUser.displayName || 'Student';
    try {
      await Promise.all([
        saveUserProgressCloud(currentUser.uid, stateToSave, fallbackName),
        syncLeaderboardEntryCloud(currentUser.uid, stateToSave, fallbackName),
      ]);
    } catch {
      // Logged inside firebase.ts
    }
  }, [computeSyncDigest]);

  // Debounced, digest-deduped cloud progress + leaderboard write (quota-safe: >= 2.5s debounce)
  const scheduleCloudProgressSave = useCallback(
    (nextState: AppState, currentUser: User | null) => {
      if (!currentUser || !hasHydratedCloudRef.current) return;
      const digest = computeSyncDigest(nextState);
      if (digest === lastSyncedDigestRef.current) return;
      pendingSaveStateRef.current = nextState;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        pendingSaveStateRef.current = null;
        if (activeUidRef.current !== currentUser.uid) return;
        const latestDigest = computeSyncDigest(nextState);
        if (latestDigest === lastSyncedDigestRef.current) return;
        lastSyncedDigestRef.current = latestDigest;
        const fallbackName = currentUser.displayName || 'Student';
        Promise.all([
          saveUserProgressCloud(currentUser.uid, nextState, fallbackName),
          syncLeaderboardEntryCloud(currentUser.uid, nextState, fallbackName),
        ]).catch(() => {
          // Allow retry on next state change
          lastSyncedDigestRef.current = '';
        });
      }, 2500);
    },
    [computeSyncDigest]
  );

  const updateState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setAppState((prev) => {
        const next = updater(prev);
        scheduleCloudProgressSave(next, user);
        return next;
      });
    },
    [scheduleCloudProgressSave, user]
  );

  // Startup connectivity probe + Multi-user Auth subscription
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      // Flush or cancel outgoing user's pending writes BEFORE switching activeUid
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      pendingSaveStateRef.current = null;
      hasHydratedCloudRef.current = false;
      lastSyncedDigestRef.current = '';
      clearCloudCache();

      const nextUid = nextUser?.uid ?? null;
      activeUidRef.current = nextUid;
      userRef.current = nextUser;
      setStudyApiStudentId(nextUid);
      setUser(nextUser);

      if (!nextUser) {
        const guestState = loadAppState(null);
        setGuestXpAvailable(guestState.xp);
        setAppState(guestState);
        setSharedQuestions([]);
        sharedQuestionsRef.current = [];
        setSyncMessage('');
        return;
      }

      // Check whether Guest Mode has progress available to optionally import
      const guestState = loadAppState(null);
      setGuestXpAvailable(guestState.xp);

      // Immediately isolate UI state to this exact user's local cache while cloud loads
      const userLocal = loadAppState(nextUser.uid);
      setAppState(userLocal);
      setSyncBusy(true);
      setSyncMessage(`Syncing ${buildSafeNickname(userLocal.studentNickname, nextUser.displayName)}’s progress...`);

      try {
        const bundle = await loadCloudBundle(nextUser.uid);
        // Guard against rapid account switch while network request was in flight
        if (activeUidRef.current !== nextUser.uid) return;

        const today = getTodayIso();
        if (bundle.progress) {
          const merged: AppState = {
            ...structuredClone(DEFAULT_STATE),
            ...userLocal,
            ...bundle.progress,
            dailyDate: today,
            dailyAnswered:
              bundle.progress.dailyDate === today
                ? bundle.progress.dailyAnswered ?? 0
                : 0,
            difficultyBySubject: {
              ...DEFAULT_STATE.difficultyBySubject,
              ...(bundle.progress.difficultyBySubject ?? userLocal.difficultyBySubject),
            },
            highScores: {
              ...DEFAULT_STATE.highScores,
              ...(bundle.progress.highScores ?? userLocal.highScores),
            },
            customQuizzes: bundle.quizzes,
            missedQuestions: bundle.missed,
            flaggedQuestions: bundle.flagged,
          };
          setAppState(merged);
          saveAppState(merged, nextUser.uid);
          lastSyncedDigestRef.current = computeSyncDigest(merged);
          // Ensure leaderboard doc exists once per session if student has opted in
          syncLeaderboardEntryCloud(nextUser.uid, merged, nextUser.displayName || 'Student').catch(() => {});
          setSyncMessage('Synced with Google account.');
        } else {
          // Brand-new Google account: start fresh from userLocal (NEVER inherit another user's/guest's XP!)
          const freshState: AppState = {
            ...userLocal,
            studentNickname:
              userLocal.studentNickname || buildSafeNickname(undefined, nextUser.displayName),
          };
          setAppState(freshState);
          saveAppState(freshState, nextUser.uid);
          await saveUserProgressCloud(
            nextUser.uid,
            freshState,
            nextUser.displayName || 'Student'
          );
          await syncLeaderboardEntryCloud(
            nextUser.uid,
            freshState,
            nextUser.displayName || 'Student'
          );
          lastSyncedDigestRef.current = computeSyncDigest(freshState);
          setSyncMessage('New student profile created in the cloud!');
        }
        hasHydratedCloudRef.current = true;
        // Load shared reusable Question Bank once per session (5-min cache; zero Gemini cost!)
        fetchSharedQuestionBank(false)
          .then((list) => {
            if (activeUidRef.current !== nextUser.uid) return;
            sharedQuestionsRef.current = list;
            setSharedQuestions(list);
          })
          .catch(() => {
            // Optional shared cache; built-in bank always works offline
          });
      } catch {
        setSyncMessage('Offline mode — this account’s progress is saved locally.');
      } finally {
        if (activeUidRef.current === nextUser.uid) {
          setSyncBusy(false);
        }
      }
    });

    const handleBeforeUnload = () => {
      flushCloudProgressSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unsub();
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
      if (gameUnlockTimerRef.current !== null) window.clearTimeout(gameUnlockTimerRef.current);
      prefetchAbortRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [computeSyncDigest, flushCloudProgressSave]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSparkySpeaking(false);
  }, []);

  const handleReadAloud = useCallback(() => {
    if (!currentQuestion || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    const text = [currentQuestion.passage, currentQuestion.question].filter(Boolean).join('. ');
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94;
    utterance.pitch = 1.02;
    utterance.lang = 'en-IN';
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [currentQuestion, isSpeaking, stopSpeaking]);

  const pickBankQuestion = useCallback(
    (
      subject: CoreSubjectId,
      difficulty: DifficultyLevel,
      focusSkillId: string | null = null,
      focusNodeId: string | null = null
    ): QuizQuestion => {
      const enrichOn = appStateRef.current.enrichmentEnabled?.[subject] ?? true;

      if (focusNodeId) {
        const nodePool = ALL_PATHWAY_QUESTIONS.filter(
          (q) => q.nodeId === focusNodeId && (enrichOn || !q.enrichmentTag)
        );
        const safePool =
          nodePool.length > 0
            ? nodePool
            : ALL_PATHWAY_QUESTIONS.filter((q) => q.nodeId === focusNodeId);
        let candidates = safePool.filter(
          (q) =>
            q.difficulty === difficulty &&
            !recentQuestionsRef.current.slice(-5).includes(q.question)
        );
        if (candidates.length === 0) {
          candidates = safePool.filter(
            (q) => !recentQuestionsRef.current.slice(-4).includes(q.question)
          );
        }
        if (candidates.length === 0) candidates = safePool;
        return candidates[Math.floor(Math.random() * candidates.length)];
      }

      const pathwayExtras = ALL_PATHWAY_QUESTIONS.filter((q) => q.subject === subject);
      const sharedExtras = sharedQuestionsRef.current.filter((q) => q.subject === subject);
      const combinedPool = [
        ...FALLBACK_QUESTIONS.filter((q) => q.subject === subject),
        ...pathwayExtras,
        ...sharedExtras,
      ];
      const pool = combinedPool.filter((q) => enrichOn || !q.enrichmentTag);
      const basePool = pool.length > 0 ? pool : combinedPool;

      let candidates = basePool.filter(
        (q) =>
          (!focusSkillId || q.skillId === focusSkillId) &&
          q.difficulty === difficulty &&
          !recentQuestionsRef.current.slice(-8).includes(q.question)
      );
      if (candidates.length === 0 && focusSkillId) {
        candidates = basePool.filter(
          (q) =>
            q.skillId === focusSkillId &&
            !recentQuestionsRef.current.slice(-6).includes(q.question)
        );
      }
      if (candidates.length === 0) {
        candidates = basePool.filter(
          (q) =>
            q.difficulty === difficulty &&
            !recentQuestionsRef.current.slice(-8).includes(q.question)
        );
      }
      if (candidates.length === 0) {
        candidates = basePool.filter((q) => !recentQuestionsRef.current.slice(-5).includes(q.question));
      }
      if (candidates.length === 0) candidates = basePool;
      return candidates[Math.floor(Math.random() * candidates.length)];
    },
    []
  );

  // Spaced repetition: in Smart Mix mode, pick a practised weak skill (< 80) ~35% of the time
  const chooseSpacedRepetitionSkill = useCallback(
    (subject: CoreSubjectId): { skillId: string; name: string } | null => {
      const weakSkills = SKILL_TREE.filter((sk) => {
        if (sk.subject !== subject) return false;
        const stat = appStateRef.current.skillMastery[sk.id];
        return stat && stat.attempts > 0 && stat.smartScore < 80;
      });
      if (weakSkills.length > 0 && Math.random() < 0.35) {
        const chosen = weakSkills[Math.floor(Math.random() * weakSkills.length)];
        return { skillId: chosen.id, name: chosen.name };
      }
      return null;
    },
    []
  );

  // Non-blocking background AI prefetch with strict 3.5s timeout and stale-token guard
  const prefetchAiQuestion = useCallback(
    (params: {
      subject: CoreSubjectId;
      difficulty: DifficultyLevel;
      skillId: string | null;
      topicFocus: string;
    }) => {
      if (!geminiAvailable) return;
      const key = `${params.subject}:${params.skillId ?? 'mix'}:${params.difficulty}`;
      if (prefetchQueueRef.current[key]) return;

      prefetchAbortRef.current?.abort();
      const controller = new AbortController();
      prefetchAbortRef.current = controller;
      const token = ++requestTokenRef.current;
      const timer = window.setTimeout(() => controller.abort(), 3500);

      requestAdaptiveQuestion(
        {
          subject: params.subject,
          difficulty: params.difficulty,
          skillId: params.skillId || undefined,
          topicFocus: params.topicFocus || undefined,
          recentQuestions: recentQuestionsRef.current,
          childProfile: appStateRef.current.childProfile,
        },
        controller.signal
      )
        .then((aiQ) => {
          if (requestTokenRef.current !== token) return;
          prefetchQueueRef.current[key] = {
            ...aiQ,
            skillId: params.skillId || aiQ.skillId,
          };
        })
        .catch(() => {
          // Silently ignore timeouts/aborts — local verified bank guarantees zero wait
        })
        .finally(() => {
          window.clearTimeout(timer);
        });
    },
    [geminiAvailable]
  );

  const resetQuestionUiState = useCallback(() => {
    stopSpeaking();
    setSelectedOption(null);
    setNumericDraft('');
    setFracNumDraft('');
    setFracDenDraft('');
    setShadedValue(0);
    setShortExplainDraft('');
    setShortExplainEval(null);
    setCheckingShortExplain(false);
    setSelectedEvidenceIdx(null);
    setSelectedEvidenceRowId(null);
    setOrderIds([]);
    setRubricDraft('');
    setRubricEval(null);
    setLabPredictionIdx(null);
    setLabSimDone(false);
    setSubmitted(false);
    setIsCorrect(false);
    setLastSubmittedDisplay('');
    setSparkyOpen(false);
    setSparkyMood('idle');
    setSparkyMessages([]);
    setSparkyWalkthroughSteps([]);
    setSparkyRevealedSteps(0);
    setSparkyLoading(false);
    setSparkyMaxRung(0);
    setSparkyHasClue(false);
    setSparkyHasStrategy(false);
    setSparkyHasFirstStep(false);
    setNudgeMessage('');
    setQuestionNotice('');
    setShowExplainBox(false);
    setExplainText('');
    setExplainResult(null);
    setShowReportForm(false);
    setReportReason('');
  }, [stopSpeaking]);

  // Instant local-first load (ALWAYS < 50ms, never blocks on AI)
  const loadQuestion = useCallback(
    (opts: {
      subject: SubjectId;
      difficulty: DifficultyLevel;
      skillId?: string | null;
      nodeId?: string | null;
      focusTopic?: string;
      customQuiz?: CustomQuiz;
      customIdx?: number;
      incrementCounter?: boolean;
      allowPrefetched?: boolean;
    }) => {
      const {
        subject,
        difficulty,
        skillId = activeSkillId,
        nodeId = activeNodeId,
        focusTopic = topicFocus,
        customQuiz,
        customIdx,
        incrementCounter = true,
        allowPrefetched = true,
      } = opts;

      resetQuestionUiState();
      setShowingLessonNodeId(null);

      // Cancel any in-flight AI request belonging to a previous subject/skill
      prefetchAbortRef.current?.abort();
      requestTokenRef.current += 1;

      if (incrementCounter) {
        setQuestionCount((c) => c + 1);
      }

      if (subject === 'custom') {
        const quizObj =
          customQuiz ??
          appStateRef.current.customQuizzes.find((q) => q.id === activeCustomQuizId) ??
          appStateRef.current.customQuizzes[0];
        if (quizObj && quizObj.questions.length > 0) {
          const idx =
            customIdx !== undefined ? customIdx : (customIndex + 1) % quizObj.questions.length;
          setActiveCustomQuizId(quizObj.id);
          setCustomIndex(idx);
          setCurrentQuestion(quizObj.questions[idx]);
          return;
        }
      }

      const coreSubject: CoreSubjectId = subject === 'custom' ? 'math' : subject;
      const spacedTarget = !skillId && !nodeId ? chooseSpacedRepetitionSkill(coreSubject) : null;
      const effectiveSkillId = nodeId ? 'math-fractions' : skillId ?? spacedTarget?.skillId ?? null;
      const effectiveTopic = focusTopic || spacedTarget?.name || '';

      // Consume prefetched AI question if ready (never blocks!)
      const cacheKey = `${coreSubject}:${effectiveSkillId ?? 'mix'}:${difficulty}`;
      if (!nodeId && allowPrefetched && prefetchQueueRef.current[cacheKey]) {
        const queued = prefetchQueueRef.current[cacheKey];
        delete prefetchQueueRef.current[cacheKey];
        recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-10), queued.question];
        setCurrentQuestion(queued);
        if (spacedTarget) {
          setQuestionNotice(`Quick review from ${spacedTarget.name} (spaced repetition)`);
        }
        prefetchAiQuestion({
          subject: coreSubject,
          difficulty,
          skillId: effectiveSkillId,
          topicFocus: effectiveTopic,
        });
        return;
      }

      // Instant verified local question
      const localQ = pickBankQuestion(coreSubject, difficulty, effectiveSkillId, nodeId);
      recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-10), localQ.question];
      setCurrentQuestion(localQ);
      if (spacedTarget && localQ.skillId === spacedTarget.skillId) {
        setQuestionNotice(`Quick review from ${spacedTarget.name} (spaced repetition)`);
      }

      // Prefetch one fresh AI item quietly for next click (only outside curated pathway nodes)
      if (!nodeId) {
        prefetchAiQuestion({
          subject: coreSubject,
          difficulty,
          skillId: effectiveSkillId,
          topicFocus: effectiveTopic,
        });
      }
    },
    [
      activeCustomQuizId,
      activeNodeId,
      activeSkillId,
      chooseSpacedRepetitionSkill,
      customIndex,
      pickBankQuestion,
      prefetchAiQuestion,
      resetQuestionUiState,
      topicFocus,
    ]
  );

  // Initialize order_steps cards whenever a new ordering question appears
  useEffect(() => {
    if (currentQuestion?.answerMode === 'order_steps' && currentQuestion.orderItems) {
      setOrderIds(currentQuestion.orderItems.map((item) => item.id));
    }
  }, [currentQuestion?.id, currentQuestion?.answerMode, currentQuestion?.orderItems]);

  // Instant initial load + daily plan initialization + check server Gemini status
  useEffect(() => {
    const today = getTodayIso();
    if (!appStateRef.current.dailyPlan || appStateRef.current.dailyPlan.date !== today) {
      const freshPlan = buildDailyBalancedPlan(
        today,
        FRACTIONS_PATHWAY_NODES,
        appStateRef.current.skillMastery,
        appStateRef.current.parentUnlockedNodes,
        ENGLISH_PATHWAY_NODES,
        SCIENCE_PATHWAY_NODES,
        MULT_DIV_PATHWAY_NODES
      );
      setAppState((prev) => ({ ...prev, dailyPlan: freshPlan }));
    }
    const first = pickBankQuestion('math', appStateRef.current.difficultyBySubject.math);
    recentQuestionsRef.current = [first.question];
    setCurrentQuestion(first);
    checkServerHealth().then((health) => {
      setGeminiAvailable(health.geminiConfigured);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubjectSwitch = (nextSubject: SubjectId) => {
    setViewMode('study');
    setFocusReading(false);
    setActiveSubject(nextSubject);
    setActiveSkillId(null);
    setActiveNodeId(null);
    setShowingLessonNodeId(null);
    setTopicFocus('');
    setAdaptiveNotice('');
    setWorkedExampleText('');
    setQuestionCount(1);
    const diff = appStateRef.current.difficultyBySubject[nextSubject] ?? 1;
    loadQuestion({
      subject: nextSubject,
      difficulty: diff,
      skillId: null,
      nodeId: null,
      focusTopic: '',
      customIdx: nextSubject === 'custom' ? 0 : undefined,
      incrementCounter: false,
      allowPrefetched: true,
    });
  };

  const handleSelectPathwayNode = useCallback(
    (node: PathwayNode, startWithLesson: boolean) => {
      const defaultSkill =
        node.subject === 'english'
          ? 'eng-comp'
          : node.subject === 'evs'
            ? 'evs-plants'
            : node.id.startsWith('md-')
              ? 'math-ops'
              : 'math-fractions';
      setViewMode('study');
      setFocusReading(false);
      setActiveSubject(node.subject);
      setActiveSkillId(defaultSkill);
      setActiveNodeId(node.id);
      setTopicFocus(`${node.code} · ${node.title}`);
      setAdaptiveNotice('');
      setWorkedExampleText('');
      setQuestionCount(1);
      if (startWithLesson) {
        resetQuestionUiState();
        setShowingLessonNodeId(node.id);
      } else {
        loadQuestion({
          subject: node.subject,
          difficulty: appStateRef.current.difficultyBySubject[node.subject] ?? 1,
          skillId: defaultSkill,
          nodeId: node.id,
          focusTopic: `${node.code} · ${node.title}`,
          incrementCounter: false,
          allowPrefetched: false,
        });
      }
    },
    [loadQuestion, resetQuestionUiState]
  );

  const handleStartDailyItem = useCallback(
    (item: DailyPlanItem) => {
      if (item.type === 'project') {
        setViewMode('project');
        return;
      }
      if (item.targetId) {
        const node = ALL_PATHWAY_NODES.find((n) => n.id === item.targetId);
        if (node) {
          const lessonDone = Boolean(appStateRef.current.skillMastery[node.id]?.lessonCompleted);
          handleSelectPathwayNode(node, item.type !== 'review' && !lessonDone);
          return;
        }
      }
      handleSubjectSwitch(item.subject);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [handleSelectPathwayNode]
  );

  const handleCompleteGardenProject = useCallback(
    (reflection: string, rubricScore: 0 | 1 | 2 | 3) => {
      const today = getTodayIso();
      const nowIso = new Date().toISOString();
      updateState((prev) => {
        const existing = prev.skillMastery[GARDEN_PROJECT_ID] ?? {
          smartScore: 0,
          attempts: 0,
          correct: 0,
          lastPracticed: nowIso,
        };
        const alreadyDone = Boolean(existing.lessonCompleted);
        const nextPlan =
          prev.dailyPlan && prev.dailyPlan.date === today
            ? {
                ...prev.dailyPlan,
                items: prev.dailyPlan.items.map((it) =>
                  it.type === 'project' ? { ...it, completed: true } : it
                ),
              }
            : prev.dailyPlan;
        const sample = {
          id: `ws-garden-${Date.now()}`,
          nodeId: GARDEN_PROJECT_ID,
          prompt: 'Sunny School Garden Mini Project — Observation & Math Connection',
          response: reflection.trim().slice(0, 420),
          score: rubricScore,
          createdAt: nowIso,
        };
        return {
          ...prev,
          xp: prev.xp + (alreadyDone ? 10 : 35),
          dailyAnswered: prev.dailyAnswered + (alreadyDone ? 0 : 1),
          dailyPlan: nextPlan,
          skillMastery: {
            ...prev.skillMastery,
            [GARDEN_PROJECT_ID]: {
              ...existing,
              smartScore: 100,
              attempts: existing.attempts + 1,
              correct: existing.correct + 1,
              independentAttempts: (existing.independentAttempts ?? 0) + 1,
              independentCorrect: (existing.independentCorrect ?? 0) + 1,
              lessonCompleted: true,
              lastPracticed: nowIso,
            },
          },
          recentWritingSamples: reflection.trim()
            ? [sample, ...(prev.recentWritingSamples ?? [])].slice(0, 3)
            : prev.recentWritingSamples,
        };
      });
      playSound('correct', appStateRef.current.soundEnabled);
    },
    [updateState]
  );

  const buildFallbackSparkyReply = useCallback(
    (question: QuizQuestion, mode: SparkyChatMode): { reply: string; mood: SparkyMood; steps: string[] } => {
      const workedLines = question.workedExample
        .split('\n')
        .map((line) => line.replace(/^\d+[.)]\s*/, '').trim())
        .filter(Boolean);
      const rightAnswer =
        question.options[question.correctIndex] ||
        question.acceptedAnswers?.[0] ||
        'check the steps carefully';

      if (mode === 'clue') {
        return {
          reply:
            question.hintLadder?.visualNudge ||
            question.hint ||
            'Look closely at the key words or diagram before choosing!',
          mood: 'thinking',
          steps: [],
        };
      }
      if (mode === 'strategy') {
        return {
          reply:
            question.hintLadder?.strategyClue ||
            question.hint ||
            'Write down what you know and what the question asks on the scratchpad.',
          mood: 'thinking',
          steps: [],
        };
      }
      if (mode === 'first_step') {
        return {
          reply:
            question.hintLadder?.firstStep ||
            workedLines[0] ||
            'Write down the important numbers or words from the question on your scratchpad first.',
          mood: 'explain',
          steps: [],
        };
      }
      if (mode === 'walkthrough') {
        const steps =
          question.hintLadder?.walkthrough && question.hintLadder.walkthrough.length > 0
            ? question.hintLadder.walkthrough
            : workedLines.length > 0
              ? [...workedLines, `Final answer: ${rightAnswer}.`]
              : [
                  question.hint || 'Spot the key clue inside the question.',
                  question.explanation || `Putting it together gives ${rightAnswer}.`,
                  `Final answer: ${rightAnswer}.`,
                ];
        return {
          reply: "No worries! Let's build this solution together, brick by brick.",
          mood: 'explain',
          steps,
        };
      }
      return {
        reply: submitted
          ? `${question.explanation || 'Great try!'} The answer is ${rightAnswer}.`
          : question.hint || 'Try breaking the question into one small step on the scratchpad!',
        mood: 'explain',
        steps: [],
      };
    },
    [submitted]
  );

  const speakSparkyText = useCallback((text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.96;
    utterance.pitch = 1.08;
    utterance.lang = 'en-IN';
    utterance.onend = () => setSparkySpeaking(false);
    utterance.onerror = () => setSparkySpeaking(false);
    setSparkySpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  const handleToggleSpeakSparky = useCallback(() => {
    if (sparkySpeaking) {
      stopSpeaking();
      return;
    }
    const visibleSteps = sparkyWalkthroughSteps.slice(0, sparkyRevealedSteps);
    const latestSparky = [...sparkyMessages].reverse().find((m) => m.role === 'sparky');
    const textToRead =
      visibleSteps.length > 0
        ? visibleSteps[visibleSteps.length - 1]
        : latestSparky?.text || '';
    if (textToRead) {
      speakSparkyText(textToRead);
    }
  }, [
    sparkyMessages,
    sparkyRevealedSteps,
    sparkySpeaking,
    sparkyWalkthroughSteps,
    speakSparkyText,
    stopSpeaking,
  ]);

  const handleSparkyMode = useCallback(
    async (mode: SparkyChatMode, userMessage?: string) => {
      if (!currentQuestion || sparkyLoading) return;
      setSparkyOpen(true);
      setScratchpadOpen(false);
      playSound('hint', appStateRef.current.soundEnabled);

      const historySnapshot = sparkyMessages
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));

      if (mode === 'followup' && userMessage) {
        setSparkyMessages((prev) => [
          ...prev,
          {
            id: `kid-${Date.now()}`,
            role: 'kid',
            text: userMessage,
          },
        ]);
      }

      if (mode === 'clue') {
        setSparkyHasClue(true);
        setSparkyMaxRung((r) => (Math.max(r, 1) as 0 | 1 | 2 | 3 | 4));
      }
      if (mode === 'strategy') {
        setSparkyHasStrategy(true);
        setSparkyMaxRung((r) => (Math.max(r, 2) as 0 | 1 | 2 | 3 | 4));
      }
      if (mode === 'first_step') {
        setSparkyHasFirstStep(true);
        setSparkyMaxRung((r) => (Math.max(r, 3) as 0 | 1 | 2 | 3 | 4));
      }
      if (mode === 'walkthrough' && !submitted) {
        setSparkyMaxRung(4);
      }

      const modeLabel =
        mode === 'clue'
          ? 'Rung 1 · Visual Nudge'
          : mode === 'strategy'
            ? 'Rung 2 · Strategy Clue'
            : mode === 'first_step'
              ? 'Rung 3 · First Step'
              : mode === 'walkthrough'
                ? 'Rung 4 · Walkthrough'
                : undefined;

      setSparkyMood('thinking');

      // Use instant curated 4-rung ladder offline OR when available for Rungs 1-4 on bank questions
      const hasCuratedRung =
        (mode === 'clue' && Boolean(currentQuestion.hintLadder?.visualNudge)) ||
        (mode === 'strategy' && Boolean(currentQuestion.hintLadder?.strategyClue)) ||
        (mode === 'first_step' && Boolean(currentQuestion.hintLadder?.firstStep)) ||
        (mode === 'walkthrough' && Boolean(currentQuestion.hintLadder?.walkthrough?.length));

      if (!geminiAvailable || hasCuratedRung) {
        const fb = buildFallbackSparkyReply(currentQuestion, mode);
        setSparkyMood(fb.mood);
        setSparkyMessages((prev) => [
          ...prev,
          {
            id: `spk-${Date.now()}`,
            role: 'sparky',
            text: fb.reply,
            mood: fb.mood,
            label: modeLabel,
          },
        ]);
        if (mode === 'walkthrough' && fb.steps.length > 0) {
          setSparkyWalkthroughSteps(fb.steps);
          setSparkyRevealedSteps(1);
        }
        return;
      }

      setSparkyLoading(true);
      try {
        const reply = await requestSparkyReply({
          question: currentQuestion,
          mode,
          userMessage,
          history: historySnapshot,
          submitted,
          selectedOptionIndex: selectedOption,
          childProfile: appStateRef.current.childProfile,
        });
        setSparkyMood(reply.mood);
        setSparkyMessages((prev) => [
          ...prev,
          {
            id: `spk-${Date.now()}`,
            role: 'sparky',
            text: reply.reply,
            mood: reply.mood,
            label: modeLabel,
          },
        ]);
        if (mode === 'walkthrough' && reply.steps.length > 0) {
          setSparkyWalkthroughSteps(reply.steps);
          setSparkyRevealedSteps(1);
        }
      } catch {
        const fb = buildFallbackSparkyReply(currentQuestion, mode);
        setSparkyMood(fb.mood);
        setSparkyMessages((prev) => [
          ...prev,
          {
            id: `spk-${Date.now()}`,
            role: 'sparky',
            text: fb.reply,
            mood: fb.mood,
            label: modeLabel,
          },
        ]);
        if (mode === 'walkthrough' && fb.steps.length > 0) {
          setSparkyWalkthroughSteps(fb.steps);
          setSparkyRevealedSteps(1);
        }
      } finally {
        setSparkyLoading(false);
      }
    },
    [
      buildFallbackSparkyReply,
      currentQuestion,
      geminiAvailable,
      selectedOption,
      sparkyLoading,
      sparkyMessages,
      submitted,
    ]
  );

  const handleRequestHint = useCallback(() => {
    if (!currentQuestion || sparkyLoading || showingLessonNodeId) return;
    if (scratchpadOpen) {
      setScratchpadOpen(false);
      setSparkyOpen(true);
      if (sparkyMessages.length === 0) {
        handleSparkyMode(submitted ? 'walkthrough' : 'clue');
      }
      return;
    }
    if (!sparkyOpen) {
      setSparkyOpen(true);
      if (sparkyMessages.length === 0) {
        handleSparkyMode(submitted ? 'walkthrough' : 'clue');
      }
      return;
    }
    if (!submitted && !sparkyHasClue) {
      handleSparkyMode('clue');
    } else if (!submitted && !sparkyHasStrategy) {
      handleSparkyMode('strategy');
    } else if (!submitted && !sparkyHasFirstStep) {
      handleSparkyMode('first_step');
    } else if (sparkyWalkthroughSteps.length === 0) {
      handleSparkyMode('walkthrough');
    } else if (sparkyRevealedSteps < sparkyWalkthroughSteps.length) {
      setSparkyRevealedSteps((n) => Math.min(sparkyWalkthroughSteps.length, n + 1));
    }
  }, [
    currentQuestion,
    handleSparkyMode,
    showingLessonNodeId,
    sparkyHasClue,
    sparkyHasFirstStep,
    sparkyHasStrategy,
    sparkyLoading,
    sparkyMessages.length,
    scratchpadOpen,
    sparkyOpen,
    sparkyRevealedSteps,
    sparkyWalkthroughSteps.length,
    submitted,
  ]);

  const finalizeSubmission = useCallback(
    (correct: boolean, displayCorrectAnswer: string) => {
      if (!currentQuestion) return;
      const prev = appStateRef.current;
      const wasAssisted = sparkyMaxRung > 0;
      const solvedIndependently = correct && !wasAssisted;

      setSubmitted(true);
      setIsCorrect(correct);
      setLastSubmittedDisplay(displayCorrectAnswer);
      setNudgeMessage('');
      setAdaptiveNotice('');
      setWorkedExampleText('');
      setExplainResult(null);
      setSparkyMood(correct ? 'celebrate' : 'explain');

      const subj = activeSubject;
      const currDiff = prev.difficultyBySubject[subj] ?? 1;
      let nextDiff: DifficultyLevel = currDiff;
      let nextConsecCorrect = correct ? prev.consecutiveCorrect + 1 : 0;
      let nextConsecWrong = correct ? 0 : prev.consecutiveWrong + 1;
      let nextStreakToGame = correct ? prev.streakToGame + 1 : prev.streakToGame;

      let unlockedArcade = false;
      let leveledUp = false;

      if (nextConsecCorrect >= 3 && solvedIndependently) {
        if (currDiff < 3) {
          nextDiff = (currDiff + 1) as DifficultyLevel;
          leveledUp = true;
          setAdaptiveNotice(
            `3 solo wins in a row! Difficulty leveled up to ${DIFFICULTY_META[nextDiff].label}.`
          );
        } else {
          setAdaptiveNotice('3 solo wins in a row at Champion level!');
        }
        nextConsecCorrect = 0;
      }

      if (nextConsecWrong >= 2) {
        nextDiff = Math.max(1, currDiff - 1) as DifficultyLevel;
        setAdaptiveNotice(
          'Next question will be simplified. Review the worked example below.'
        );
        setWorkedExampleText(currentQuestion.workedExample);
        nextConsecWrong = 0;
      }

      if (nextStreakToGame >= 5) {
        nextStreakToGame = 0;
        unlockedArcade = true;
      }

      // Show optional Explain-Back bonus prompt on every 3rd correct MCQ/number item
      if (
        correct &&
        currentQuestion.answerMode !== 'short_explain' &&
        !unlockedArcade &&
        (prev.totalCorrect + 1) % 3 === 0
      ) {
        setShowExplainBox(true);
      } else {
        setShowExplainBox(false);
      }

      if (unlockedArcade) {
        playSound('arcadeUnlock', prev.soundEnabled);
      } else if (leveledUp) {
        playSound('levelUp', prev.soundEnabled);
      } else if (correct) {
        playSound('correct', prev.soundEnabled);
      } else {
        playSound('wrong', prev.soundEnabled);
      }

      // Save verified, correctly answered Gemini MCQs into the shared DB for reuse across all accounts.
      // Privacy guard: never upload personalized questions that mention this child's first name.
      const privateChildName = (prev.childProfile?.childName ?? '').trim().toLowerCase();
      const mentionsPrivateName =
        privateChildName.length >= 2 &&
        (currentQuestion.question.toLowerCase().includes(privateChildName) ||
          (currentQuestion.passage ?? '').toLowerCase().includes(privateChildName));

      if (
        correct &&
        currentQuestion.source === 'gemini' &&
        userRef.current &&
        currentQuestion.subject !== 'custom' &&
        !mentionsPrivateName &&
        Array.isArray(currentQuestion.options) &&
        currentQuestion.options.length === 4
      ) {
        saveSharedQuestionCloud(userRef.current.uid, currentQuestion)
          .then((res) => {
            if (res.saved && userRef.current) {
              fetchSharedQuestionBank(true)
                .then((list) => {
                  sharedQuestionsRef.current = list;
                  setSharedQuestions(list);
                })
                .catch(() => {});
            }
          })
          .catch(() => {});
      }

      const today = getTodayIso();
      const prevDaily = prev.dailyDate === today ? prev.dailyAnswered : 0;
      const nextDaily = prevDaily + 1;
      const hitGoalJustNow = prevDaily < prev.dailyGoal && nextDaily >= prev.dailyGoal;

      // Resolve Skill ID & optional Pathway Node ID
      const resolvedSkillId =
        currentQuestion.skillId ||
        SKILL_TREE.find(
          (sk) => sk.name.toLowerCase() === currentQuestion.topic.toLowerCase()
        )?.id ||
        (subj !== 'custom' ? `${subj}-general` : 'custom-worksheet');

      const prevSkill = prev.skillMastery[resolvedSkillId] ?? {
        smartScore: 0,
        attempts: 0,
        correct: 0,
        lastPracticed: new Date().toISOString(),
      };
      const nextSmartScore = calculateNextSmartScore(
        prevSkill.smartScore,
        correct,
        currentQuestion.difficulty,
        correct ? nextConsecCorrect : 0
      );

      const updatedMastery: Record<string, typeof prevSkill> = {
        ...prev.skillMastery,
        [resolvedSkillId]: {
          ...prevSkill,
          smartScore: nextSmartScore,
          attempts: prevSkill.attempts + 1,
          correct: prevSkill.correct + (correct ? 1 : 0),
          independentAttempts: (prevSkill.independentAttempts ?? 0) + (wasAssisted ? 0 : 1),
          independentCorrect: (prevSkill.independentCorrect ?? 0) + (solvedIndependently ? 1 : 0),
          assistedAttempts: (prevSkill.assistedAttempts ?? 0) + (wasAssisted ? 1 : 0),
          lastPracticed: new Date().toISOString(),
          lastIndependentAt: solvedIndependently ? today : prevSkill.lastIndependentAt,
        },
      };

      // Update pathway node mastery + Leitner spaced retention scheduling (+2d -> +4d -> +7d)
      const targetNodeId = currentQuestion.nodeId || activeNodeId;
      if (targetNodeId) {
        const nodeObj = ALL_PATHWAY_NODES.find((n) => n.id === targetNodeId);
        const prevNode = prev.skillMastery[targetNodeId] ?? {
          smartScore: 0,
          attempts: 0,
          correct: 0,
          lastPracticed: new Date().toISOString(),
        };
        const nextIndCorrect =
          (prevNode.independentCorrect ?? 0) + (solvedIndependently ? 1 : 0);
        const nextIndAttempts =
          (prevNode.independentAttempts ?? 0) + (wasAssisted ? 0 : 1);
        const targetMet = nodeObj
          ? nextIndCorrect >= nodeObj.masteryIndependentTarget
          : nextIndCorrect >= 3;
        const shouldSchedule =
          targetMet || isReviewDue(prevNode.nextReviewAt, today) || !correct;
        const retention = shouldSchedule
          ? computeNextRetentionState(prevNode.retentionStage, solvedIndependently, today)
          : {
              retentionStage: prevNode.retentionStage ?? 0,
              nextReviewAt: prevNode.nextReviewAt,
            };

        updatedMastery[targetNodeId] = {
          ...prevNode,
          smartScore: calculateNextSmartScore(
            prevNode.smartScore,
            correct,
            currentQuestion.difficulty,
            correct ? nextConsecCorrect : 0
          ),
          attempts: prevNode.attempts + 1,
          correct: prevNode.correct + (correct ? 1 : 0),
          independentAttempts: nextIndAttempts,
          independentCorrect: nextIndCorrect,
          assistedAttempts: (prevNode.assistedAttempts ?? 0) + (wasAssisted ? 1 : 0),
          retentionStage: retention.retentionStage,
          nextReviewAt: retention.nextReviewAt,
          lastPracticed: new Date().toISOString(),
          lastIndependentAt: solvedIndependently ? today : prevNode.lastIndependentAt,
        };
      }

      // Mark Today's Balanced Plan quest completed when student engages that subject
      let nextPlan = prev.dailyPlan;
      if (nextPlan && nextPlan.date === today) {
        nextPlan = {
          ...nextPlan,
          items: nextPlan.items.map((it) => {
            if (it.completed) return it;
            if (it.type === 'review' && targetNodeId && it.targetId === targetNodeId) {
              return { ...it, completed: true };
            }
            if (it.type === 'pathway' && targetNodeId && it.targetId === targetNodeId && solvedIndependently) {
              return { ...it, completed: true };
            }
            if (it.type === 'english' && subj === 'english' && correct) {
              return { ...it, completed: true };
            }
            if (it.type === 'science' && subj === 'evs' && correct) {
              return { ...it, completed: true };
            }
            return it;
          }),
        };
      }

      // Record missed question for spaced repetition & printable revision sheet
      let newMissedEntry: MissedQuestion | null = null;
      if (!correct) {
        newMissedEntry = {
          id: `miss-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          questionId: currentQuestion.id,
          subject: currentQuestion.subject,
          topic: currentQuestion.topic,
          question: currentQuestion.question,
          correctAnswer: displayCorrectAnswer,
          workedExample: currentQuestion.workedExample || '',
          createdAt: new Date().toISOString(),
        };
        if (user) {
          saveMissedQuestionCloud(user.uid, newMissedEntry).catch(() => {});
        }
      }

      const xpEarned = solvedIndependently ? 12 * currDiff : correct ? 8 * currDiff : 2;
      updateState((s) => ({
        ...s,
        xp: s.xp + xpEarned,
        totalAnswered: s.totalAnswered + 1,
        totalCorrect: s.totalCorrect + (correct ? 1 : 0),
        streakToGame: nextStreakToGame,
        consecutiveCorrect: nextConsecCorrect,
        consecutiveWrong: nextConsecWrong,
        dailyDate: today,
        dailyAnswered: nextDaily,
        dayStreak: hitGoalJustNow ? s.dayStreak + 1 : s.dayStreak,
        difficultyBySubject: {
          ...s.difficultyBySubject,
          [subj]: nextDiff,
        },
        skillMastery: updatedMastery,
        dailyPlan: nextPlan,
        missedQuestions: newMissedEntry
          ? [newMissedEntry, ...s.missedQuestions.filter((m) => m.question !== currentQuestion.question)].slice(0, 40)
          : s.missedQuestions,
      }));

      if (unlockedArcade) {
        gameUnlockTimerRef.current = window.setTimeout(() => {
          setShowMiniGame(true);
        }, 900);
      }
    },
    [activeNodeId, activeSubject, currentQuestion, sparkyMaxRung, updateState, user]
  );

  const handleSubmit = useCallback(async () => {
    if (!currentQuestion || submitted || showingLessonNodeId) return;
    const mode = currentQuestion.answerMode ?? 'mcq';

    if (mode === 'mcq' || mode === 'compare') {
      if (selectedOption === null) {
        setNudgeMessage(
          mode === 'compare'
            ? 'Pick <, =, or > before checking your answer.'
            : 'Select an option (press 1, 2, 3, or 4) before checking your answer.'
        );
        return;
      }
      const correct = selectedOption === currentQuestion.correctIndex;
      finalizeSubmission(correct, currentQuestion.options[currentQuestion.correctIndex] || '');
      return;
    }

    if (mode === 'number') {
      const check = checkNumericEntry(numericDraft, currentQuestion.acceptedAnswers ?? []);
      if (!check.valid) {
        setNudgeMessage(check.feedback || 'Enter a number first.');
        return;
      }
      finalizeSubmission(
        check.correct,
        `${currentQuestion.unitLabel ?? ''}${currentQuestion.acceptedAnswers?.[0] ?? ''}`
      );
      return;
    }

    if (mode === 'fraction') {
      const raw = fracDenDraft.trim()
        ? `${fracNumDraft.trim()}/${fracDenDraft.trim()}`
        : fracNumDraft.trim();
      const check = checkFractionEntry(
        raw,
        currentQuestion.acceptedAnswers ?? [],
        Boolean(currentQuestion.requireSimplified)
      );
      if (!check.valid) {
        setNudgeMessage(check.feedback || 'Type a numerator and denominator.');
        return;
      }
      if (!check.correct && check.feedback) {
        setNudgeMessage(check.feedback);
        return;
      }
      finalizeSubmission(check.correct, currentQuestion.acceptedAnswers?.[0] ?? '');
      return;
    }

    if (mode === 'shade_fraction') {
      const den =
        currentQuestion.fractionModel?.mode === 'bar' ||
        currentQuestion.fractionModel?.mode === 'circle'
          ? currentQuestion.fractionModel.denominator
          : currentQuestion.fractionModel?.mode === 'equivalent_strips'
            ? currentQuestion.fractionModel.compareDen
            : 1;
      const check = checkFractionEntry(
        `${shadedValue}/${den}`,
        currentQuestion.acceptedAnswers ?? []
      );
      finalizeSubmission(check.correct, currentQuestion.acceptedAnswers?.[0] ?? '');
      return;
    }

    if (mode === 'evidence_pick') {
      if (currentQuestion.evidenceRows && currentQuestion.correctEvidenceRowId) {
        if (!selectedEvidenceRowId) {
          setNudgeMessage('Tap one table row as your evidence first.');
          return;
        }
        const ok = selectedEvidenceRowId === currentQuestion.correctEvidenceRowId;
        const targetRow = currentQuestion.evidenceRows.find(
          (r) => r.id === currentQuestion.correctEvidenceRowId
        );
        finalizeSubmission(ok, targetRow ? `${targetRow.plantLabel}: ${targetRow.statusTag}` : '');
        return;
      }
      if (selectedEvidenceIdx === null) {
        setNudgeMessage('Tap a sentence inside the story as your proof first.');
        return;
      }
      const ok = selectedEvidenceIdx === (currentQuestion.evidenceSentenceIndex ?? -1);
      finalizeSubmission(
        ok,
        `Sentence ${(currentQuestion.evidenceSentenceIndex ?? 0) + 1}`
      );
      return;
    }

    if (mode === 'order_steps') {
      const ok = checkOrderSteps(orderIds, currentQuestion.correctOrder ?? []);
      finalizeSubmission(ok, 'Correct order shown in green above.');
      return;
    }

    if (mode === 'predict_observe') {
      if (labPredictionIdx === null) {
        setNudgeMessage('Pick a prediction in Step 1 first (guesses are never punished!).');
        return;
      }
      if (!labSimDone) {
        setNudgeMessage('Click Run 5-Day Simulation in Step 2 to observe what happens!');
        return;
      }
      const ok = labPredictionIdx === (currentQuestion.plantLab?.correctPredictionIndex ?? 0);
      finalizeSubmission(
        ok,
        currentQuestion.plantLab?.predictionOptions[
          currentQuestion.plantLab.correctPredictionIndex
        ] ?? currentQuestion.workedExample
      );
      return;
    }

    if (mode === 'rubric_write') {
      if (!rubricDraft.trim()) {
        setNudgeMessage('Write a sentence or two before checking your 3-star rubric.');
        return;
      }
      if (currentQuestion.rubric) {
        const result = evaluateRubricWrite(rubricDraft, currentQuestion.rubric);
        setRubricEval(result);
        // Save up to 3 recent writing samples locally for Parent Mode celebration
        const sample = {
          id: `ws-${Date.now()}`,
          nodeId: currentQuestion.nodeId || activeNodeId || 'general',
          prompt: currentQuestion.question,
          response: rubricDraft.trim().slice(0, 420),
          score: result.score,
          createdAt: new Date().toISOString(),
        };
        updateState((prev) => ({
          ...prev,
          recentWritingSamples: [sample, ...(prev.recentWritingSamples ?? [])].slice(0, 3),
        }));
        finalizeSubmission(result.passed, currentQuestion.rubric.encouragingModel);
        return;
      }
    }

    if (mode === 'short_explain') {
      if (!shortExplainDraft.trim()) {
        setNudgeMessage('Write one short sentence explaining your thinking first.');
        return;
      }
      if (!geminiAvailable) {
        const lower = shortExplainDraft.toLowerCase();
        const looksThoughtful =
          lower.length >= 12 &&
          (lower.includes('equal') ||
            lower.includes('same') ||
            lower.includes('half') ||
            lower.includes('multiply') ||
            lower.includes('size') ||
            lower.includes('2/6') ||
            lower.includes('because') ||
            lower.includes('food') ||
            lower.includes('oxygen') ||
            lower.includes('safe'));
        setShortExplainEval({
          strongReasoning: looksThoughtful,
          bonusXp: looksThoughtful ? 10 : 0,
          feedback: looksThoughtful
            ? 'Nice clear reasoning in your own words!'
            : `Good try! Key idea: ${currentQuestion.explanation}`,
        });
        finalizeSubmission(looksThoughtful, currentQuestion.workedExample);
        return;
      }
      setCheckingShortExplain(true);
      try {
        const res = await evaluateExplanation({
          question: currentQuestion.question,
          correctAnswer: currentQuestion.workedExample,
          studentExplanation: shortExplainDraft.trim(),
        });
        setShortExplainEval(res);
        finalizeSubmission(res.strongReasoning, currentQuestion.workedExample);
      } catch {
        setShortExplainEval({
          strongReasoning: true,
          bonusXp: 10,
          feedback: 'Great job putting your thinking into words!',
        });
        finalizeSubmission(true, currentQuestion.workedExample);
      } finally {
        setCheckingShortExplain(false);
      }
    }
  }, [
    activeNodeId,
    currentQuestion,
    finalizeSubmission,
    fracDenDraft,
    fracNumDraft,
    geminiAvailable,
    labPredictionIdx,
    labSimDone,
    numericDraft,
    orderIds,
    rubricDraft,
    selectedEvidenceIdx,
    selectedEvidenceRowId,
    selectedOption,
    shadedValue,
    shortExplainDraft,
    showingLessonNodeId,
    submitted,
    updateState,
  ]);

  const handleNext = useCallback(() => {
    const nextDiff = appStateRef.current.difficultyBySubject[activeSubject] ?? 1;
    loadQuestion({
      subject: activeSubject,
      difficulty: nextDiff,
      skillId: activeSkillId,
      nodeId: activeNodeId,
      incrementCounter: true,
    });
  }, [activeNodeId, activeSkillId, activeSubject, loadQuestion]);

  const handleSubmitExplanation = async () => {
    if (!currentQuestion || !explainText.trim() || explainBusy) return;
    setExplainBusy(true);
    try {
      const result = await evaluateExplanation({
        question: currentQuestion.question,
        correctAnswer: currentQuestion.options[currentQuestion.correctIndex] || '',
        studentExplanation: explainText.trim(),
      });
      setExplainResult(result);
      if (result.bonusXp > 0) {
        updateState((prev) => ({ ...prev, xp: prev.xp + result.bonusXp }));
      }
    } catch {
      setExplainResult({
        strongReasoning: true,
        bonusXp: 10,
        feedback: 'Nice effort explaining your thinking! +10 bonus XP.',
      });
      updateState((prev) => ({ ...prev, xp: prev.xp + 10 }));
    } finally {
      setExplainBusy(false);
    }
  };

  const handleFlagQuestion = () => {
    if (!currentQuestion || !reportReason.trim()) return;
    const entry: FlaggedQuestion = {
      id: `flag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      questionId: currentQuestion.id,
      subject: currentQuestion.subject,
      topic: currentQuestion.topic,
      question: currentQuestion.question,
      reason: reportReason.trim().slice(0, 300),
      createdAt: new Date().toISOString(),
    };
    updateState((prev) => ({
      ...prev,
      flaggedQuestions: [entry, ...prev.flaggedQuestions].slice(0, 30),
    }));
    if (user) {
      saveFlaggedQuestionCloud(user.uid, entry).catch(() => {});
      if (currentQuestion.id.startsWith('sq_')) {
        flagSharedQuestionCloud(currentQuestion.id).catch(() => {});
      }
    }
    setReportedIds((prev) => [...prev, currentQuestion.id]);
    setShowReportForm(false);
    setReportReason('');
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showReportForm) setShowReportForm(false);
        else if (scratchpadOpen) setScratchpadOpen(false);
        else if (sparkyOpen) setSparkyOpen(false);
        else if (showDailyPlan) setShowDailyPlan(false);
        else if (showDiagnostic) setShowDiagnostic(false);
        else if (showSkillTree) setShowSkillTree(false);
        else if (showLeaderboard) setShowLeaderboard(false);
        else if (showParentModal) setShowParentModal(false);
        return;
      }
      if (
        viewMode !== 'study' ||
        showMiniGame ||
        showParentModal ||
        showLeaderboard ||
        showSkillTree ||
        showDailyPlan ||
        showDiagnostic ||
        showingLessonNodeId
      )
        return;

      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') {
        if (
          e.key === 'Enter' &&
          !submitted &&
          tag === 'input' &&
          currentQuestion?.answerMode !== 'short_explain' &&
          currentQuestion?.answerMode !== 'rubric_write'
        ) {
          e.preventDefault();
          handleSubmit();
        }
        return;
      }

      const mode = currentQuestion?.answerMode ?? 'mcq';
      if (!submitted && (mode === 'mcq' || mode === 'compare') && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (currentQuestion?.options[idx] !== undefined) {
          e.preventDefault();
          setSelectedOption(idx);
          setNudgeMessage('');
          playSound('select', appStateRef.current.soundEnabled);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (submitted) {
          handleNext();
        } else {
          handleSubmit();
        }
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        handleRequestHint();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentQuestion,
    handleNext,
    handleRequestHint,
    handleSubmit,
    showDailyPlan,
    showDiagnostic,
    showLeaderboard,
    showMiniGame,
    showParentModal,
    showReportForm,
    showSkillTree,
    showingLessonNodeId,
    scratchpadOpen,
    sparkyOpen,
    submitted,
    viewMode,
  ]);

  // Atomic header display derived directly from active selection (never shows stale subject/topic!)
  const activeDiff: DifficultyLevel =
    currentQuestion?.difficulty ?? appState.difficultyBySubject[activeSubject] ?? 1;
  const diffMeta = DIFFICULTY_META[activeDiff];
  const activeCustomQuiz =
    activeSubject === 'custom'
      ? appState.customQuizzes.find((q) => q.id === activeCustomQuizId) ??
        appState.customQuizzes[0] ??
        null
      : null;

  const progressPercent = activeCustomQuiz
    ? Math.round(((customIndex + 1) / activeCustomQuiz.questions.length) * 100)
    : Math.round((appState.streakToGame / 5) * 100);

  const activeSubjectLabel =
    activeSubject === 'custom'
      ? activeCustomQuiz?.title ?? 'Worksheets'
      : SUBJECTS.find((s) => s.id === activeSubject)?.label ?? 'Math & Logic';
  const activeHeaderTopic =
    topicFocus ||
    (currentQuestion && currentQuestion.subject === activeSubject ? currentQuestion.topic : activeSubjectLabel);

  const headerSkillKey = activeNodeId || activeSkillId || (currentQuestion?.subject === activeSubject ? currentQuestion.skillId : undefined);
  const currentSkillScore = headerSkillKey
    ? appState.skillMastery[headerSkillKey]?.smartScore ?? 0
    : null;

  const todayIso = getTodayIso();
  const dailyPlanObj =
    appState.dailyPlan && appState.dailyPlan.date === todayIso
      ? appState.dailyPlan
      : buildDailyBalancedPlan(
          todayIso,
          FRACTIONS_PATHWAY_NODES,
          appState.skillMastery,
          appState.parentUnlockedNodes,
          ENGLISH_PATHWAY_NODES,
          SCIENCE_PATHWAY_NODES,
          MULT_DIV_PATHWAY_NODES
        );
  const dailyDoneCount = dailyPlanObj.items.filter((i) => i.completed).length;
  const hasDueReview = dailyPlanObj.items.some((i) => i.type === 'review' && !i.completed);
  const isEnglishExpanded = activeSubject === 'english' && !scratchpadOpen;
  const nextMission = dailyPlanObj.items.find((i) => !i.completed) ?? null;
  const handleContinueLearning = () => {
    if (nextMission) {
      handleStartDailyItem(nextMission);
      return;
    }
    const nextNode = ALL_PATHWAY_NODES.find(
      (n) => !appState.skillMastery[n.id]?.lessonCompleted
    );
    if (nextNode) {
      handleSelectPathwayNode(nextNode, true);
      return;
    }
    setViewMode('study');
  };
  const lessonNode = showingLessonNodeId
    ? ALL_PATHWAY_NODES.find((n) => n.id === showingLessonNodeId) ?? null
    : null;
  const activePathwayNode = activeNodeId
    ? ALL_PATHWAY_NODES.find((n) => n.id === activeNodeId) ?? null
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa]">
      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setViewMode('home')}
            className="font-display text-xl font-bold tracking-tight text-slate-900 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            BrainSpark
          </button>

          <nav
            aria-label="Study subjects"
            className="flex items-center gap-6 text-sm font-semibold overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'home'
                  ? 'border-blue-600 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </button>
            {SUBJECTS.map((s) => {
              const active = viewMode === 'study' && activeSubject === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSubjectSwitch(s.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-600 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}

            {appState.customQuizzes.length > 0 && (
              <button
                type="button"
                onClick={() => handleSubjectSwitch('custom')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeSubject === 'custom'
                    ? 'border-emerald-600 text-emerald-800'
                    : 'border-transparent text-emerald-700 hover:text-emerald-900'
                }`}
              >
                Worksheets ({appState.customQuizzes.length})
              </button>
            )}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
              {user
                ? buildSafeNickname(appState.studentNickname, user.displayName)
                : 'Friends & Login'}
            </button>
            <button
              type="button"
              onClick={() => setShowParentModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Parent Mode
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 lg:px-8 py-6 flex flex-col gap-5">
        {viewMode === 'home' ? (
          <HomeScreen
            state={appState}
            dailyPlan={dailyPlanObj}
            onContinueLearning={handleContinueLearning}
            onStartMission={handleStartDailyItem}
            onOpenPathwayNode={handleSelectPathwayNode}
            onOpenProject={() => setViewMode('project')}
            onOpenSubject={(subj) => handleSubjectSwitch(subj)}
            onOpenLearningMap={() => setShowSkillTree(true)}
            onOpenDiagnostic={() => setShowDiagnostic(true)}
          />
        ) : viewMode === 'project' ? (
          <MiniProjectView
            childProfile={appState.childProfile}
            alreadyCompleted={Boolean(appState.skillMastery[GARDEN_PROJECT_ID]?.lessonCompleted)}
            onCompleteProject={handleCompleteGardenProject}
            onBackHome={() => setViewMode('home')}
          />
        ) : (
        <>
        {/* Compact Workspace Study Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-slate-600">
            <button
              type="button"
              onClick={() => setShowSkillTree(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Pathway &amp; Skills
            </button>
            <button
              type="button"
              onClick={() => setShowDailyPlan(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                hasDueReview
                  ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                  : 'bg-white border-slate-200 hover:border-blue-400 text-slate-800'
              }`}
            >
              <CalendarCheck2 className={`w-3.5 h-3.5 ${hasDueReview ? 'text-amber-600' : 'text-emerald-600'}`} />
              Plan {dailyDoneCount}/{dailyPlanObj.items.length}
              {hasDueReview ? ' · Review' : ''}
            </button>
            {appState.diagnostic?.status !== 'done' && (
              <button
                type="button"
                onClick={() => setShowDiagnostic(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 hover:bg-blue-100 text-xs font-semibold text-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Compass className="w-3.5 h-3.5" />
                Skill Check
              </button>
            )}
            <span className="font-semibold text-slate-900">{activeHeaderTopic}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${diffMeta.textClass}`}>
              {diffMeta.label}
            </span>
            {currentSkillScore !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  SmartScore {currentSkillScore}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-5 text-sm tabular-nums">
            <span className="text-slate-600">
              Daily:{' '}
              <strong className="text-slate-900">
                {appState.dailyAnswered}/{appState.dailyGoal}
              </strong>
            </span>
            <span className="font-semibold text-slate-900">{appState.xp} XP</span>
            <div
              className="flex items-center gap-1"
              title="Every 5 correct answers unlocks a 60-second arcade game"
            >
              {[0, 1, 2, 3, 4].map((dot) => (
                <Star
                  key={dot}
                  className={`w-4 h-4 ${
                    dot < appState.streakToGame
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-300'
                  }`}
                />
              ))}
              <span className="text-xs font-semibold text-slate-600 ml-1">
                {appState.streakToGame}/5
              </span>
            </div>
            {isEnglishExpanded && (
              <button
                type="button"
                onClick={() => setFocusReading((v) => !v)}
                aria-pressed={focusReading}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  focusReading
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-white border-slate-200 hover:border-blue-400 text-slate-700'
                }`}
              >
                {focusReading ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
                {focusReading ? 'Show Sparky' : 'Focus Reading'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setFocusReading(false);
                setScratchpadOpen((v) => !v);
              }}
              aria-pressed={scratchpadOpen}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                scratchpadOpen
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 hover:border-slate-400 text-slate-700'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" />
              {scratchpadOpen ? 'Hide Scratchpad' : 'Scratchpad'}
            </button>
            <button
              type="button"
              onClick={() => updateState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))}
              aria-label={appState.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
            >
              {appState.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* 2-Column Split Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch lg:h-[calc(100vh-156px)] lg:min-h-[560px] lg:max-h-[820px]">
          {/* LEFT PANEL */}
          <section
            className={`${
              isEnglishExpanded && focusReading
                ? 'lg:col-span-12'
                : isEnglishExpanded
                  ? 'lg:col-span-8'
                  : 'lg:col-span-7'
            } flex flex-col gap-3 min-h-0`}
          >
            <div className="bg-white rounded-2xl border border-slate-200 p-7 lg:p-8 flex-1 min-h-0 flex flex-col justify-between">
              <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                {/* Progress Bar + Read Aloud / Report Controls */}
                <div className="mb-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500 mb-2 tabular-nums">
                    <span>
                      {activeCustomQuiz
                        ? `${activeCustomQuiz.title} · Question ${customIndex + 1} of ${
                            activeCustomQuiz.questions.length
                          }`
                        : `Question ${questionCount} · ${appState.streakToGame}/5 correct to arcade break`}
                    </span>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={handleReadAloud}
                        disabled={!currentQuestion}
                        className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-blue-700 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        {isSpeaking ? 'Stop reading' : 'Read aloud'}
                      </button>

                      {currentQuestion && !reportedIds.includes(currentQuestion.id) && (
                        <button
                          type="button"
                          onClick={() => setShowReportForm((v) => !v)}
                          className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-amber-700 whitespace-nowrap"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          Report
                        </button>
                      )}
                      {currentQuestion && reportedIds.includes(currentQuestion.id) && (
                        <span className="text-amber-700 font-semibold">Reported</span>
                      )}
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${diffMeta.barColor}`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Inline Question Report Popover */}
                {showReportForm && currentQuestion && (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center gap-2 animate-settle">
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="What seems confusing or wrong?"
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs focus:border-amber-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleFlagQuestion}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
                    >
                      Send to Parent
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReportForm(false)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {adaptiveNotice && (
                  <div className="mb-4 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-sm font-semibold text-blue-900 animate-settle">
                    {adaptiveNotice}
                  </div>
                )}

                {workedExampleText && (
                  <div className="mb-5 p-4 rounded-xl bg-amber-50 border border-amber-200 animate-settle">
                    <p className="text-xs font-bold text-amber-800 mb-1.5">
                      Worked example to review
                    </p>
                    <p className="text-sm text-slate-800 whitespace-pre-line font-mono leading-relaxed">
                      {workedExampleText}
                    </p>
                  </div>
                )}

                {questionNotice && (
                  <p className="mb-4 text-xs font-medium text-blue-700">{questionNotice}</p>
                )}

                {lessonNode ? (
                  <ConceptLessonCard
                    node={lessonNode}
                    themeId={appState.childProfile?.themeId}
                    onCompleteLesson={() => {
                      const lessonSkill =
                        lessonNode.subject === 'english'
                          ? 'eng-comp'
                          : lessonNode.subject === 'evs'
                            ? 'evs-plants'
                            : lessonNode.id.startsWith('md-')
                              ? 'math-ops'
                              : 'math-fractions';
                      updateState((prev) => {
                        const existing = prev.skillMastery[lessonNode.id] ?? {
                          smartScore: 0,
                          attempts: 0,
                          correct: 0,
                          lastPracticed: new Date().toISOString(),
                        };
                        return {
                          ...prev,
                          xp: prev.xp + 15,
                          skillMastery: {
                            ...prev.skillMastery,
                            [lessonNode.id]: {
                              ...existing,
                              lessonCompleted: true,
                              lastPracticed: new Date().toISOString(),
                            },
                          },
                        };
                      });
                      loadQuestion({
                        subject: lessonNode.subject,
                        difficulty: 1,
                        skillId: lessonSkill,
                        nodeId: lessonNode.id,
                        focusTopic: `${lessonNode.code} · ${lessonNode.title}`,
                        incrementCounter: false,
                        allowPrefetched: false,
                      });
                    }}
                    onSkipToPractice={() => {
                      const lessonSkill =
                        lessonNode.subject === 'english'
                          ? 'eng-comp'
                          : lessonNode.subject === 'evs'
                            ? 'evs-plants'
                            : lessonNode.id.startsWith('md-')
                              ? 'math-ops'
                              : 'math-fractions';
                      loadQuestion({
                        subject: lessonNode.subject,
                        difficulty: 1,
                        skillId: lessonSkill,
                        nodeId: lessonNode.id,
                        focusTopic: `${lessonNode.code} · ${lessonNode.title}`,
                        incrementCounter: false,
                        allowPrefetched: false,
                      });
                    }}
                  />
                ) : (
                  currentQuestion && (
                    <div className="animate-settle">
                      {activePathwayNode && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-blue-700">
                            {activePathwayNode.code} · {activePathwayNode.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              resetQuestionUiState();
                              setShowingLessonNodeId(activePathwayNode.id);
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-blue-700 underline underline-offset-2"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            Quick Refresher
                          </button>
                        </div>
                      )}

                      {currentQuestion.passageId &&
                        STORY_PASSAGE_MAP[currentQuestion.passageId] &&
                        !(
                          currentQuestion.answerMode === 'evidence_pick' &&
                          !currentQuestion.evidenceRows
                        ) && (
                          <StoryPassageCard
                            passage={STORY_PASSAGE_MAP[currentQuestion.passageId]}
                          />
                        )}

                      {currentQuestion.passage && (
                        <div className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-base leading-relaxed max-w-[68ch]">
                          {currentQuestion.passage}
                        </div>
                      )}

                      {currentQuestion.visual && (
                        <QuestionVisual visual={currentQuestion.visual} />
                      )}

                      {currentQuestion.fractionModel &&
                        currentQuestion.answerMode !== 'shade_fraction' && (
                          <FractionLab spec={currentQuestion.fractionModel} interactive />
                        )}

                      {currentQuestion.arrayModel && (
                        <div className="mb-5">
                          <ArrayLab
                            spec={currentQuestion.arrayModel}
                            themeId={appState.childProfile?.themeId}
                            interactive
                            compact
                          />
                        </div>
                      )}

                      <h1 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 leading-snug mb-6 max-w-[54ch] text-balance">
                        {currentQuestion.question}
                      </h1>

                      {/* Multi-Mode Answer Controls */}
                      {currentQuestion.answerMode === 'shade_fraction' &&
                      currentQuestion.fractionModel ? (
                        <div className="mb-6">
                          <FractionLab
                            spec={currentQuestion.fractionModel}
                            interactive
                            disabled={submitted}
                            valueNum={shadedValue}
                            onChangeNum={(val) => {
                              setShadedValue(val);
                              setNudgeMessage('');
                            }}
                          />
                        </div>
                      ) : currentQuestion.answerMode === 'fraction' ? (
                        <div className="mb-6 p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-5">
                          <div className="flex flex-col items-center gap-1.5">
                            <label htmlFor="frac-num" className="text-[11px] font-semibold text-slate-500">
                              Numerator (top)
                            </label>
                            <input
                              id="frac-num"
                              type="text"
                              inputMode="numeric"
                              disabled={submitted}
                              value={fracNumDraft}
                              onChange={(e) => {
                                setFracNumDraft(e.target.value.replace(/[^0-9-]/g, ''));
                                setNudgeMessage('');
                              }}
                              placeholder="?"
                              className="font-mono text-2xl font-bold text-center w-24 py-2 rounded-xl bg-white border-2 border-slate-300 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                            />
                            <div className="w-28 h-1 bg-slate-900 rounded-full" />
                            <input
                              id="frac-den"
                              type="text"
                              inputMode="numeric"
                              disabled={submitted}
                              value={fracDenDraft}
                              onChange={(e) => {
                                setFracDenDraft(e.target.value.replace(/[^0-9]/g, ''));
                                setNudgeMessage('');
                              }}
                              placeholder="?"
                              className="font-mono text-2xl font-bold text-center w-24 py-2 rounded-xl bg-white border-2 border-slate-300 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                            />
                            <label htmlFor="frac-den" className="text-[11px] font-semibold text-slate-500">
                              Denominator (bottom)
                            </label>
                          </div>
                          <p className="text-xs text-slate-600 max-w-[28ch] leading-relaxed">
                            Type your own answer! For a whole number like <strong>1</strong>, just enter 1 in the top box.
                          </p>
                        </div>
                      ) : currentQuestion.answerMode === 'number' ? (
                        <div className="mb-6 p-5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-3">
                          {currentQuestion.unitLabel && (
                            <span className="font-mono text-xl font-bold text-slate-700">
                              {currentQuestion.unitLabel}
                            </span>
                          )}
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={submitted}
                            value={numericDraft}
                            onChange={(e) => {
                              setNumericDraft(e.target.value.replace(/[^0-9.,-]/g, ''));
                              setNudgeMessage('');
                            }}
                            placeholder="Type answer..."
                            aria-label="Enter numeric answer"
                            className="font-mono text-2xl font-bold w-40 px-4 py-2.5 rounded-xl bg-white border-2 border-slate-300 focus:border-blue-600 focus:outline-none disabled:opacity-60"
                          />
                        </div>
                      ) : currentQuestion.answerMode === 'compare' &&
                        currentQuestion.compareValues ? (
                        <div className="mb-6 space-y-4">
                          <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center gap-5 font-mono text-3xl font-bold text-slate-900">
                            <span>{currentQuestion.compareValues[0]}</span>
                            <span className="w-14 h-14 rounded-xl bg-white border-2 border-dashed border-blue-400 flex items-center justify-center text-blue-700">
                              {selectedOption !== null ? currentQuestion.options[selectedOption] : '?'}
                            </span>
                            <span>{currentQuestion.compareValues[1]}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-3">
                            {currentQuestion.options.map((opt, idx) => {
                              const isSelected = selectedOption === idx;
                              const isRightOpt = idx === currentQuestion.correctIndex;
                              let cls =
                                'bg-slate-50 border-slate-200 hover:border-blue-400 text-slate-900';
                              if (!submitted && isSelected) {
                                cls = 'bg-blue-50 border-blue-600 text-blue-950 ring-1 ring-blue-600';
                              } else if (submitted && isRightOpt) {
                                cls = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                              } else if (submitted && isSelected && !isRightOpt) {
                                cls = 'bg-rose-50 border-rose-500 text-rose-950';
                              }
                              return (
                                <button
                                  key={`${currentQuestion.id}-${idx}`}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() => {
                                    setSelectedOption(idx);
                                    setNudgeMessage('');
                                    playSound('select', appState.soundEnabled);
                                  }}
                                  className={`py-4 rounded-xl border font-mono text-2xl font-bold transition-colors ${cls}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : currentQuestion.answerMode === 'evidence_pick' &&
                        currentQuestion.evidenceRows ? (
                        <div className="mb-6 space-y-2.5">
                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            <table className="w-full text-xs text-left border-collapse">
                              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                                <tr>
                                  <th className="py-2 px-3 font-semibold">Pot</th>
                                  <th className="py-2 px-3 font-semibold">Conditions</th>
                                  <th className="py-2 px-3 font-semibold">Leaf Observation</th>
                                  <th className="py-2 px-3 font-semibold">O₂ Bubbles</th>
                                  <th className="py-2 px-3 font-semibold">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200">
                                {currentQuestion.evidenceRows.map((row) => {
                                  const picked = selectedEvidenceRowId === row.id;
                                  const rightRow = submitted && row.id === currentQuestion.correctEvidenceRowId;
                                  const wrongRow =
                                    submitted && picked && row.id !== currentQuestion.correctEvidenceRowId;
                                  return (
                                    <tr
                                      key={row.id}
                                      tabIndex={submitted ? -1 : 0}
                                      aria-selected={picked}
                                      onClick={() => {
                                        if (submitted) return;
                                        setSelectedEvidenceRowId(row.id);
                                        setNudgeMessage('');
                                        playSound('select', appState.soundEnabled);
                                      }}
                                      onKeyDown={(e) => {
                                        if (submitted) return;
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          setSelectedEvidenceRowId(row.id);
                                          setNudgeMessage('');
                                          playSound('select', appState.soundEnabled);
                                        }
                                      }}
                                      className={`cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 transition-colors ${
                                        rightRow
                                          ? 'bg-emerald-50 text-emerald-950'
                                          : wrongRow
                                            ? 'bg-rose-50 text-rose-950'
                                            : picked
                                              ? 'bg-blue-50 text-blue-950 ring-1 ring-inset ring-blue-600'
                                              : 'bg-white hover:bg-slate-50 text-slate-800'
                                      }`}
                                    >
                                      <td className="py-3 px-3 font-bold">{row.plantLabel}</td>
                                      <td className="py-3 px-3">{row.conditions}</td>
                                      <td className="py-3 px-3">{row.leafState}</td>
                                      <td className="py-3 px-3">{row.oxygenBubbles}</td>
                                      <td className="py-3 px-3 font-mono font-bold">
                                        {row.isHealthy ? '● ' : '▲ '}
                                        {row.statusTag}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Click the row above that matches the question&apos;s evidence.
                          </p>
                        </div>
                      ) : currentQuestion.answerMode === 'evidence_pick' &&
                        currentQuestion.passageId &&
                        STORY_PASSAGE_MAP[currentQuestion.passageId] ? (
                        <StoryPassageCard
                          passage={STORY_PASSAGE_MAP[currentQuestion.passageId]}
                          selectable
                          submitted={submitted}
                          selectedIndex={selectedEvidenceIdx}
                          correctIndex={currentQuestion.evidenceSentenceIndex ?? null}
                          onSelectSentence={(idx) => {
                            setSelectedEvidenceIdx(idx);
                            setNudgeMessage('');
                            playSound('select', appState.soundEnabled);
                          }}
                        />
                      ) : currentQuestion.answerMode === 'order_steps' &&
                        currentQuestion.orderItems ? (
                        <OrderStepsCard
                          items={currentQuestion.orderItems}
                          orderIds={orderIds}
                          correctOrder={currentQuestion.correctOrder}
                          submitted={submitted}
                          disabled={submitted}
                          onChangeOrder={(next) => {
                            setOrderIds(next);
                            setNudgeMessage('');
                          }}
                        />
                      ) : currentQuestion.answerMode === 'predict_observe' &&
                        currentQuestion.plantLab ? (
                        <PlantLab
                          scenario={currentQuestion.plantLab}
                          interactive
                          disabled={submitted}
                          predictionIndex={labPredictionIdx}
                          simulationDone={labSimDone}
                          onSelectPrediction={(idx) => {
                            setLabPredictionIdx(idx);
                            setNudgeMessage('');
                            playSound('select', appState.soundEnabled);
                          }}
                          onSimulationComplete={() => {
                            setLabSimDone(true);
                            setNudgeMessage('');
                          }}
                        />
                      ) : currentQuestion.answerMode === 'rubric_write' ? (
                        <div className="mb-6 space-y-3">
                          <textarea
                            rows={3}
                            disabled={submitted}
                            value={rubricDraft}
                            onChange={(e) => {
                              setRubricDraft(e.target.value);
                              setNudgeMessage('');
                            }}
                            placeholder={
                              currentQuestion.explainStarter ||
                              'Write 1–3 clear sentences with a clue from the passage or lab...'
                            }
                            className="w-full px-4 py-3 rounded-xl bg-slate-50 border-2 border-slate-200 focus:bg-white focus:border-violet-600 text-sm text-slate-900 leading-relaxed focus:outline-none disabled:opacity-60"
                          />
                          {rubricEval && (
                            <div
                              aria-live="polite"
                              className="p-4 rounded-xl bg-violet-50/70 border border-violet-200 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-violet-950">
                                  {rubricEval.headline}
                                </span>
                                <span className="font-mono text-xs font-bold text-violet-800">
                                  {rubricEval.score}/3 stars
                                </span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {rubricEval.items.map((item) => (
                                  <div
                                    key={item.id}
                                    className={`p-2.5 rounded-lg border text-xs ${
                                      item.met
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                                        : 'bg-amber-50 border-amber-200 text-amber-950'
                                    }`}
                                  >
                                    <p className="font-bold">
                                      {item.met ? '★ ' : '○ '}
                                      {item.label}
                                    </p>
                                    <p className="mt-0.5 leading-snug">{item.note}</p>
                                  </div>
                                ))}
                              </div>
                              <p className="text-xs font-medium text-slate-700">
                                {rubricEval.nextStep}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : currentQuestion.answerMode === 'short_explain' ? (
                        <div className="mb-6 space-y-2.5">
                          <textarea
                            rows={3}
                            disabled={submitted || checkingShortExplain}
                            value={shortExplainDraft}
                            onChange={(e) => {
                              setShortExplainDraft(e.target.value);
                              setNudgeMessage('');
                            }}
                            placeholder={
                              currentQuestion.explainStarter ||
                              'Write 1 short sentence explaining your thinking...'
                            }
                            className="w-full px-4 py-3 rounded-xl bg-slate-50 border-2 border-slate-200 focus:bg-white focus:border-blue-600 text-sm text-slate-900 focus:outline-none disabled:opacity-60"
                          />
                          {shortExplainEval && (
                            <p className="text-xs font-medium text-slate-700">
                              {shortExplainEval.feedback}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 mb-6">
                          {currentQuestion.options.map((opt, idx) => {
                            const isSelected = selectedOption === idx;
                            const isRightOpt = idx === currentQuestion.correctIndex;

                            let styleClass =
                              'bg-slate-50/70 border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-slate-900';

                            if (!submitted && isSelected) {
                              styleClass =
                                'bg-blue-50 border-blue-600 text-blue-950 ring-1 ring-blue-600';
                            } else if (submitted && isRightOpt) {
                              styleClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                            } else if (submitted && isSelected && !isRightOpt) {
                              styleClass = 'bg-rose-50 border-rose-500 text-rose-950';
                            }

                            return (
                              <button
                                key={`${currentQuestion.id}-${idx}`}
                                type="button"
                                disabled={submitted}
                                onClick={() => {
                                  setSelectedOption(idx);
                                  setNudgeMessage('');
                                  playSound('select', appState.soundEnabled);
                                }}
                                className={`flex items-center justify-between gap-4 w-full text-left px-4 py-3.5 rounded-xl border text-base sm:text-lg font-medium transition-colors ${styleClass}`}
                              >
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <span
                                    className={`keycap w-8 h-8 rounded-lg flex items-center justify-center text-sm font-semibold shrink-0 border transition-colors ${
                                      isSelected && !submitted
                                        ? 'bg-blue-600 border-blue-600 text-white'
                                        : submitted && isRightOpt
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : submitted && isSelected && !isRightOpt
                                            ? 'bg-rose-600 border-rose-600 text-white'
                                            : 'bg-white border-slate-300 text-slate-700'
                                    }`}
                                  >
                                    {idx + 1}
                                  </span>
                                  <span className="leading-snug">{opt}</span>
                                </div>

                                {submitted && isRightOpt && (
                                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                                )}
                                {submitted && isSelected && !isRightOpt && (
                                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )
                )}

                {scratchpadOpen && (
                  <button
                    type="button"
                    onClick={() => setScratchpadOpen(false)}
                    className="mb-4 w-full text-left p-3 rounded-xl bg-sky-50 hover:bg-sky-100/80 border border-sky-200 flex items-center gap-3 transition-colors animate-settle"
                  >
                    <SparkyAvatar
                      mood={sparkyMood}
                      themeId={appState.childProfile?.themeId}
                      sizeClass="w-9 h-9"
                      alt="Sparky"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-sky-800">Sparky is waiting!</p>
                      <p className="text-[11px] text-slate-700 truncate">
                        Tap here to switch back from Scratchpad to animated hints and graphs.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-sky-700 whitespace-nowrap shrink-0">
                      Show Sparky
                    </span>
                  </button>
                )}

                {nudgeMessage && (
                  <p
                    role="status"
                    className="mb-4 text-sm font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5"
                  >
                    {nudgeMessage}
                  </p>
                )}

                {submitted && currentQuestion && (
                  <div
                    role="status"
                    className={`mb-4 p-4 rounded-xl border animate-settle flex items-start gap-3 ${
                      isCorrect
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-rose-50 border-rose-200 text-rose-950'
                    }`}
                  >
                    <SparkyAvatar
                      mood={isCorrect ? 'celebrate' : 'explain'}
                      themeId={appState.childProfile?.themeId}
                      sizeClass="w-11 h-11"
                      alt={isCorrect ? 'Sparky celebrating' : 'Sparky ready to explain'}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm mb-1 flex items-center gap-2">
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            Correct · +{sparkyMaxRung === 0 ? 12 * activeDiff : 8 * activeDiff} XP
                            {sparkyMaxRung === 0 ? ' (Solo Mastery!)' : ' (Hint-assisted)'}
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            Not quite · Correct answer: “
                            {lastSubmittedDisplay || currentQuestion.options[currentQuestion.correctIndex]}”
                          </>
                        )}
                      </p>
                      <p className="text-sm leading-relaxed opacity-90">
                        {currentQuestion.explanation}
                      </p>
                      <div className="mt-2">
                        <button
                          type="button"
                          onClick={() => handleSparkyMode('walkthrough')}
                          className={`inline-flex items-center gap-1.5 text-xs font-bold underline underline-offset-2 transition-colors ${
                            isCorrect
                              ? 'text-emerald-800 hover:text-emerald-950'
                              : 'text-rose-800 hover:text-rose-950'
                          }`}
                        >
                          {isCorrect
                            ? 'Ask Sparky for a step-by-step recap'
                            : 'Ask Sparky to explain step by step'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Explain-Back Bonus Mode */}
                {submitted && isCorrect && showExplainBox && (
                  <div className="mb-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 animate-settle">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <MessageSquarePlus className="w-4 h-4 text-blue-600" />
                      Bonus XP · Explain why you chose that answer (optional)
                    </p>
                    {!explainResult ? (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={explainText}
                          onChange={(e) => setExplainText(e.target.value)}
                          placeholder="e.g., I multiplied 24 by 10 and then added 24 by 5..."
                          className="flex-1 min-w-[220px] px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={explainBusy || !explainText.trim()}
                          onClick={handleSubmitExplanation}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap"
                        >
                          {explainBusy ? 'Checking...' : 'Earn Bonus XP'}
                        </button>
                      </div>
                    ) : (
                      <p className="text-xs font-medium text-emerald-800">
                        {explainResult.feedback}{' '}
                        {explainResult.bonusXp > 0 && (
                          <strong>(+{explainResult.bonusXp} bonus XP)</strong>
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Action Bar (hidden during Concept Lesson which has its own footer) */}
              {!lessonNode && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleRequestHint}
                    className={`inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-xl border font-semibold text-sm transition-colors whitespace-nowrap ${
                      sparkyOpen
                        ? 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                        : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                    }`}
                  >
                    <SparkyAvatar
                      mood={sparkyLoading ? 'thinking' : sparkyMood}
                      themeId={appState.childProfile?.themeId}
                      sizeClass="w-7 h-7"
                      alt="Sparky"
                    />
                    {sparkyLoading
                      ? 'Thinking...'
                      : scratchpadOpen
                        ? 'Back to Sparky'
                        : submitted
                          ? 'Explain Visually'
                          : sparkyMaxRung > 0 && sparkyMaxRung < 4
                            ? 'Next Clue'
                            : 'Sparky Clue'}
                    <kbd
                      className={`keycap ml-0.5 px-1.5 py-0.5 text-[11px] rounded border ${
                        sparkyOpen
                          ? 'bg-sky-500 border-sky-400 text-white'
                          : 'bg-white border-sky-300 text-sky-800'
                      }`}
                    >
                      H
                    </kbd>
                  </button>

                  {!submitted ? (
                    <button
                      type="button"
                      disabled={checkingShortExplain}
                      onClick={handleSubmit}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                    >
                      {checkingShortExplain ? 'Checking...' : 'Check Answer'}
                      <kbd className="keycap ml-1 px-1.5 py-0.5 text-[11px] rounded bg-blue-500 border border-blue-400 text-white">
                        Enter
                      </kbd>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                    >
                      Next Question
                      <ArrowRight className="w-4 h-4" />
                      <kbd className="keycap ml-1 px-1.5 py-0.5 text-[11px] rounded bg-emerald-500 border border-emerald-400 text-white">
                        Enter
                      </kbd>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs text-slate-500">
              <span>
                <kbd className="keycap px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                  1
                </kbd>
                –
                <kbd className="keycap px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                  4
                </kbd>{' '}
                Select option
              </span>
              <span>
                <kbd className="keycap px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                  H
                </kbd>{' '}
                Ask Sparky
              </span>
              <span>
                <kbd className="keycap px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                  Enter
                </kbd>{' '}
                Check / Next
              </span>
            </div>
          </section>

          {/* RIGHT PANEL: Animated Sparky Robot & Visual Stage (Default) + Optional Scratchpad */}
          <section
            className={`${
              isEnglishExpanded && focusReading
                ? 'hidden'
                : isEnglishExpanded
                  ? 'lg:col-span-4'
                  : 'lg:col-span-5'
            } relative flex flex-col min-h-0`}
          >
            {/* Optional Scratchpad stays mounted while hidden so drawings are never lost */}
            <div className={scratchpadOpen ? 'flex-1 min-h-0 flex flex-col gap-2' : 'hidden'}>
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs shrink-0">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <PenLine className="w-3.5 h-3.5 text-amber-300" />
                  Optional Scratchpad
                </span>
                <button
                  type="button"
                  onClick={() => setScratchpadOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-semibold transition-colors"
                >
                  Back to Sparky
                </button>
              </div>
              <div className="flex-1 min-h-0 flex flex-col">
                <ScratchpadCanvas
                  questionLabel={`Q${questionCount}`}
                  currentQuestion={currentQuestion}
                  submitted={submitted}
                  geminiAvailable={geminiAvailable}
                />
              </div>
            </div>

            {!scratchpadOpen && (
              <div className="flex-1 min-h-0 flex flex-col">
                <SparkyHintCoach
                  question={currentQuestion}
                  childProfile={appState.childProfile}
                  mood={sparkyMood}
                  messages={sparkyMessages}
                  walkthroughSteps={sparkyWalkthroughSteps}
                  revealedStepCount={sparkyRevealedSteps}
                  loading={sparkyLoading}
                  submitted={submitted}
                  isCorrect={isCorrect}
                  selectedOptionIndex={selectedOption}
                  maxRungUsed={sparkyMaxRung}
                  hasUsedClue={sparkyHasClue}
                  hasUsedStrategy={sparkyHasStrategy}
                  hasUsedFirstStep={sparkyHasFirstStep}
                  isSpeaking={sparkySpeaking}
                  soundEnabled={appState.soundEnabled}
                  onRequestMode={handleSparkyMode}
                  onRevealNextStep={() =>
                    setSparkyRevealedSteps((n) => Math.min(sparkyWalkthroughSteps.length, n + 1))
                  }
                  onToggleSpeakLatest={handleToggleSpeakSparky}
                  onSpeakText={speakSparkyText}
                  onOpenScratchpad={() => setScratchpadOpen(true)}
                />
              </div>
            )}
          </section>
        </div>
        </>
        )}
      </main>

      {/* Skill Tree & Pathways Modal */}
      {showSkillTree && (
        <SkillTreeModal
          activeSubject={activeSubject === 'custom' ? 'math' : activeSubject}
          activeSkillId={activeSkillId}
          activeNodeId={activeNodeId}
          skillMastery={appState.skillMastery}
          parentUnlockedNodes={appState.parentUnlockedNodes}
          enrichmentEnabled={appState.enrichmentEnabled}
          onSelectSkill={(subj, skillId, topicName) => {
            setViewMode('study');
            setFocusReading(false);
            setActiveSubject(subj);
            setActiveSkillId(skillId);
            setActiveNodeId(null);
            setShowingLessonNodeId(null);
            setTopicFocus(topicName);
            setAdaptiveNotice('');
            setWorkedExampleText('');
            setQuestionCount(1);
            loadQuestion({
              subject: subj,
              difficulty: appStateRef.current.difficultyBySubject[subj] ?? 1,
              skillId,
              nodeId: null,
              focusTopic: topicName,
              incrementCounter: false,
            });
          }}
          onSelectPathwayNode={handleSelectPathwayNode}
          onOpenProject={() => {
            setShowSkillTree(false);
            setViewMode('project');
          }}
          onClose={() => setShowSkillTree(false)}
        />
      )}

      {/* Today's Balanced Daily Plan */}
      {showDailyPlan && (
        <DailyPlanDrawer
          plan={dailyPlanObj}
          diagnostic={appState.diagnostic}
          onStartItem={handleStartDailyItem}
          onStartDiagnostic={() => setShowDiagnostic(true)}
          onClose={() => setShowDailyPlan(false)}
        />
      )}

      {/* Optional 12-Question Diagnostic Placement Check */}
      {showDiagnostic && (
        <DiagnosticModal
          initialState={appState.diagnostic}
          onSaveProgress={(diag: DiagnosticState) => {
            updateState((prev) => ({ ...prev, diagnostic: diag }));
          }}
          onComplete={(finished, levels) => {
            updateState((prev) => ({
              ...prev,
              diagnostic: finished,
              difficultyBySubject: {
                ...prev.difficultyBySubject,
                math: levels.math,
                english: levels.english,
                evs: levels.evs,
              },
            }));
          }}
          onClose={() => setShowDiagnostic(false)}
        />
      )}

      {/* 60-Second Reward Mini-Game */}
      {showMiniGame && (
        <RewardMiniGame
          highScores={appState.highScores}
          soundEnabled={appState.soundEnabled}
          onComplete={(gameId, earnedScore) => {
            setShowMiniGame(false);
            updateState((prev) => ({
              ...prev,
              xp: prev.xp + Math.round(earnedScore / 2),
              highScores: {
                numberBlaster:
                  gameId === 'blaster'
                    ? Math.max(prev.highScores.numberBlaster, earnedScore)
                    : prev.highScores.numberBlaster,
                patternDash:
                  gameId === 'pattern'
                    ? Math.max(prev.highScores.patternDash, earnedScore)
                    : prev.highScores.patternDash,
              },
            }));
          }}
          onSkip={() => setShowMiniGame(false)}
        />
      )}

      {/* Parent Mode Modal */}
      {showParentModal && (
        <ParentModeModal
          state={appState}
          geminiAvailable={geminiAvailable}
          user={user}
          syncBusy={syncBusy}
          syncMessage={syncMessage}
          onGoogleSignIn={async () => {
            await flushCloudProgressSave();
            setSyncBusy(true);
            setSyncMessage('');
            try {
              await signInWithGoogle();
            } catch (err) {
              setSyncMessage(
                err instanceof Error ? err.message : 'Google Sign-In was cancelled.'
              );
              setSyncBusy(false);
            }
          }}
          onGoogleSignOut={async () => {
            await flushCloudProgressSave();
            await signOutAccount();
            setSyncMessage('Signed out. Each student’s progress stays saved separately.');
          }}
          onClose={() => setShowParentModal(false)}
          onUpdateState={updateState}
          onSaveQuiz={(quiz) => {
            updateState((prev) => ({
              ...prev,
              customQuizzes: [quiz, ...prev.customQuizzes].slice(0, 20),
            }));
            if (user) {
              saveWorksheetQuizCloud(user.uid, quiz).catch(() => {});
            }
          }}
          onDeleteQuiz={(quizId) => {
            updateState((prev) => ({
              ...prev,
              customQuizzes: prev.customQuizzes.filter((q) => q.id !== quizId),
            }));
            if (user) {
              deleteWorksheetQuizCloud(user.uid, quizId).catch(() => {});
            }
            if (activeCustomQuizId === quizId) {
              setActiveCustomQuizId(null);
            }
          }}
          onStartCustomQuiz={(quiz) => {
            setActiveSubject('custom');
            setActiveSkillId(null);
            setActiveNodeId(null);
            setShowingLessonNodeId(null);
            setActiveCustomQuizId(quiz.id);
            setTopicFocus('');
            setAdaptiveNotice('');
            setWorkedExampleText('');
            setQuestionCount(1);
            loadQuestion({
              subject: 'custom',
              difficulty: 1,
              customQuiz: quiz,
              customIdx: 0,
              incrementCounter: false,
            });
          }}
          onPracticeSkill={(subj, skillId, topicName) => {
            setActiveSubject(subj);
            setActiveSkillId(skillId);
            setActiveNodeId(null);
            setShowingLessonNodeId(null);
            setTopicFocus(topicName);
            setAdaptiveNotice('');
            setWorkedExampleText('');
            setQuestionCount(1);
            loadQuestion({
              subject: subj,
              difficulty: appStateRef.current.difficultyBySubject[subj] ?? 1,
              skillId,
              focusTopic: topicName,
              incrementCounter: false,
            });
          }}
          onClearFlagged={(entryId) => {
            updateState((prev) => ({
              ...prev,
              flaggedQuestions: prev.flaggedQuestions.filter((f) => f.id !== entryId),
            }));
            if (user) {
              deleteFlaggedQuestionCloud(user.uid, entryId).catch(() => {});
            }
          }}
          onClearMissed={(entryId) => {
            updateState((prev) => ({
              ...prev,
              missedQuestions: prev.missedQuestions.filter((m) => m.id !== entryId),
            }));
            if (user) {
              deleteMissedQuestionCloud(user.uid, entryId).catch(() => {});
            }
          }}
          onPinUpdated={(pin) => {
            setAppState((prev) => ({ ...prev, parentPin: pin }));
            if (user) {
              saveParentPinCloud(user.uid, pin).catch(() => {});
            }
          }}
          onSaveChildProfile={(profile: ChildProfile) => {
            prefetchQueueRef.current = {};
            setAppState((prev) => ({ ...prev, childProfile: profile }));
            if (user) {
              saveChildProfileCloud(user.uid, profile).catch(() => {});
            }
          }}
          sharedBankCount={{
            math: sharedQuestions.filter((q) => q.subject === 'math').length,
            english: sharedQuestions.filter((q) => q.subject === 'english').length,
            evs: sharedQuestions.filter((q) => q.subject === 'evs').length,
            total: sharedQuestions.length,
          }}
          onRefreshSharedBank={async () => {
            const list = await fetchSharedQuestionBank(true);
            sharedQuestionsRef.current = list;
            setSharedQuestions(list);
          }}
        />
      )}

      {/* Friends Leaderboard & Gmail Student Switcher Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          user={user}
          appState={appState}
          hasImportableGuestXp={guestXpAvailable}
          onSignIn={async () => {
            await flushCloudProgressSave();
            await signInWithGoogle();
          }}
          onSignOut={async () => {
            await flushCloudProgressSave();
            await signOutAccount();
          }}
          onSaveProfile={({ nickname, avatarId, visible }) => {
            updateState((prev) => ({
              ...prev,
              studentNickname: nickname,
              leaderboardAvatarId: avatarId,
              leaderboardVisible: visible,
            }));
          }}
          onImportGuestProgress={() => {
            const guest = loadAppState(null);
            if (guest.xp <= 0 || !user) return;
            updateState((prev) => ({
              ...guest,
              studentNickname:
                prev.studentNickname || buildSafeNickname(undefined, user.displayName),
              leaderboardAvatarId: prev.leaderboardAvatarId ?? 'sparky_gold',
              leaderboardVisible: prev.leaderboardVisible !== false,
            }));
            // Reset guest slot so another friend doesn't import the same XP twice
            saveAppState(structuredClone(DEFAULT_STATE), null);
            setGuestXpAvailable(0);
          }}
          onClose={() => setShowLeaderboard(false)}
        />
      )}
    </div>
  );
}
