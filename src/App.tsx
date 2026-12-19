import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  Flag,
  Layers,
  Lock,
  MessageSquarePlus,
  Star,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  AppState,
  CoreSubjectId,
  CustomQuiz,
  DifficultyLevel,
  ExplainResult,
  FlaggedQuestion,
  MissedQuestion,
  QuizQuestion,
  SparkyChatMode,
  SparkyMessage,
  SparkyMood,
  SubjectId,
} from './types';
import { DIFFICULTY_META, FALLBACK_QUESTIONS, SKILL_TREE, SUBJECTS } from './data/questionBank';
import {
  calculateNextSmartScore,
  getTodayIso,
  loadAppState,
  saveAppState,
} from './utils/storage';
import { playSound } from './utils/sound';
import {
  checkServerHealth,
  evaluateExplanation,
  requestAdaptiveQuestion,
  requestSparkyReply,
} from './services/studyApi';
import {
  auth,
  deleteFlaggedQuestionCloud,
  deleteMissedQuestionCloud,
  deleteWorksheetQuizCloud,
  loadCloudBundle,
  saveFlaggedQuestionCloud,
  saveMissedQuestionCloud,
  saveParentPinCloud,
  saveUserProgressCloud,
  saveWorksheetQuizCloud,
  signInWithGoogle,
  signOutAccount,
  testConnection,
} from './lib/firebase';
import ScratchpadCanvas from './components/ScratchpadCanvas';
import QuestionVisual from './components/QuestionVisual';
import SkillTreeModal from './components/SkillTreeModal';
import RewardMiniGame from './components/RewardMiniGame';
import ParentModeModal from './components/ParentModeModal';
import SparkyHintCoach, { SparkyAvatar } from './components/SparkyHintCoach';

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [geminiAvailable, setGeminiAvailable] = useState(false);

  // Firebase Auth & Sync state
  const [user, setUser] = useState<User | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const hasHydratedCloudRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);

  // Active study session
  const [activeSubject, setActiveSubject] = useState<SubjectId>('math');
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [topicFocus, setTopicFocus] = useState('');
  const [activeCustomQuizId, setActiveCustomQuizId] = useState<string | null>(null);
  const [customIndex, setCustomIndex] = useState(0);
  const [questionCount, setQuestionCount] = useState(1);

  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [questionNotice, setQuestionNotice] = useState('');

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  // Sparky Blocky Bot Hint Coach
  const [sparkyOpen, setSparkyOpen] = useState(false);
  const [sparkyMood, setSparkyMood] = useState<SparkyMood>('idle');
  const [sparkyMessages, setSparkyMessages] = useState<SparkyMessage[]>([]);
  const [sparkyWalkthroughSteps, setSparkyWalkthroughSteps] = useState<string[]>([]);
  const [sparkyRevealedSteps, setSparkyRevealedSteps] = useState(0);
  const [sparkyLoading, setSparkyLoading] = useState(false);
  const [sparkyHasClue, setSparkyHasClue] = useState(false);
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
  const [showMiniGame, setShowMiniGame] = useState(false);
  const [showParentModal, setShowParentModal] = useState(false);

  const recentQuestionsRef = useRef<string[]>([]);
  const gameUnlockTimerRef = useRef<number | null>(null);
  const appStateRef = useRef(appState);

  // Persist locally on change
  useEffect(() => {
    appStateRef.current = appState;
    saveAppState(appState);
  }, [appState]);

  // Debounced cloud progress write when signed in (quota-safe: >= 1.8s debounce)
  const scheduleCloudProgressSave = useCallback((nextState: AppState, currentUser: User | null) => {
    if (!currentUser || !hasHydratedCloudRef.current) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      saveUserProgressCloud(
        currentUser.uid,
        nextState,
        currentUser.displayName || 'Student'
      ).catch(() => {
        // Error logged structurally inside firebase.ts
      });
    }, 1800);
  }, []);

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

  // Startup connectivity probe + Auth subscription
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        hasHydratedCloudRef.current = false;
        return;
      }
      setSyncBusy(true);
      setSyncMessage('Syncing cloud progress...');
      try {
        const bundle = await loadCloudBundle(nextUser.uid);
        if (bundle.progress) {
          setAppState((prev) => ({
            ...prev,
            ...bundle.progress,
            dailyDate: getTodayIso(),
            dailyAnswered:
              bundle.progress?.dailyDate === getTodayIso()
                ? bundle.progress.dailyAnswered ?? prev.dailyAnswered
                : 0,
            customQuizzes: bundle.quizzes,
            missedQuestions: bundle.missed,
            flaggedQuestions: bundle.flagged,
          }));
          setSyncMessage('Synced from your Google account.');
        } else {
          // First-time cloud user: seed cloud doc with current local progress
          await saveUserProgressCloud(
            nextUser.uid,
            appStateRef.current,
            nextUser.displayName || 'Student'
          );
          setSyncMessage('Cloud backup created and synced.');
        }
        hasHydratedCloudRef.current = true;
      } catch {
        setSyncMessage('Could not sync right now. Local progress is still safe.');
      } finally {
        setSyncBusy(false);
      }
    });
    return () => {
      unsub();
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
      if (gameUnlockTimerRef.current !== null) window.clearTimeout(gameUnlockTimerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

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
      focusSkillId: string | null = null
    ): QuizQuestion => {
      const pool = FALLBACK_QUESTIONS.filter((q) => q.subject === subject);
      let candidates = pool.filter(
        (q) =>
          (!focusSkillId || q.skillId === focusSkillId) &&
          q.difficulty === difficulty &&
          !recentQuestionsRef.current.slice(-5).includes(q.question)
      );
      if (candidates.length === 0 && focusSkillId) {
        candidates = pool.filter(
          (q) =>
            q.skillId === focusSkillId &&
            !recentQuestionsRef.current.slice(-4).includes(q.question)
        );
      }
      if (candidates.length === 0) {
        candidates = pool.filter(
          (q) =>
            q.difficulty === difficulty &&
            !recentQuestionsRef.current.slice(-5).includes(q.question)
        );
      }
      if (candidates.length === 0) {
        candidates = pool.filter((q) => !recentQuestionsRef.current.slice(-3).includes(q.question));
      }
      if (candidates.length === 0) candidates = pool;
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

  const loadQuestion = useCallback(
    async (opts: {
      subject: SubjectId;
      difficulty: DifficultyLevel;
      skillId?: string | null;
      focusTopic?: string;
      customQuiz?: CustomQuiz;
      customIdx?: number;
      useGemini?: boolean;
      incrementCounter?: boolean;
    }) => {
      const {
        subject,
        difficulty,
        skillId = activeSkillId,
        focusTopic = topicFocus,
        customQuiz,
        customIdx,
        useGemini = geminiAvailable,
        incrementCounter = true,
      } = opts;

      stopSpeaking();
      setSelectedOption(null);
      setSubmitted(false);
      setIsCorrect(false);
      setSparkyOpen(false);
      setSparkyMood('idle');
      setSparkyMessages([]);
      setSparkyWalkthroughSteps([]);
      setSparkyRevealedSteps(0);
      setSparkyLoading(false);
      setSparkyHasClue(false);
      setSparkyHasFirstStep(false);
      setNudgeMessage('');
      setQuestionNotice('');
      setShowExplainBox(false);
      setExplainText('');
      setExplainResult(null);
      setShowReportForm(false);
      setReportReason('');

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
      const spacedTarget = !skillId ? chooseSpacedRepetitionSkill(coreSubject) : null;
      const effectiveSkillId = skillId ?? spacedTarget?.skillId ?? null;
      const effectiveTopic = focusTopic || spacedTarget?.name || '';

      if (useGemini) {
        setLoadingQuestion(true);
        try {
          const aiQ = await requestAdaptiveQuestion({
            subject: coreSubject,
            difficulty,
            skillId: effectiveSkillId || undefined,
            topicFocus: effectiveTopic || undefined,
            recentQuestions: recentQuestionsRef.current,
          });
          recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-8), aiQ.question];
          setCurrentQuestion({
            ...aiQ,
            skillId: effectiveSkillId || aiQ.skillId,
          });
          if (spacedTarget) {
            setQuestionNotice(`Quick review from ${spacedTarget.name} (spaced repetition)`);
          }
          setLoadingQuestion(false);
          return;
        } catch (err) {
          setQuestionNotice(
            err instanceof Error
              ? `${err.message} Showing a curated Grade 4 question instead.`
              : 'Showing a curated Grade 4 question.'
          );
        }
        setLoadingQuestion(false);
      }

      const fallback = pickBankQuestion(coreSubject, difficulty, effectiveSkillId);
      recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-8), fallback.question];
      setCurrentQuestion(fallback);
      if (spacedTarget && fallback.skillId === spacedTarget.skillId) {
        setQuestionNotice(`Quick review from ${spacedTarget.name} (spaced repetition)`);
      }
    },
    [
      activeCustomQuizId,
      activeSkillId,
      chooseSpacedRepetitionSkill,
      customIndex,
      geminiAvailable,
      pickBankQuestion,
      stopSpeaking,
      topicFocus,
    ]
  );

  // Instant initial load + check server Gemini status
  useEffect(() => {
    const first = pickBankQuestion('math', appStateRef.current.difficultyBySubject.math);
    recentQuestionsRef.current = [first.question];
    setCurrentQuestion(first);
    checkServerHealth().then((health) => {
      setGeminiAvailable(health.geminiConfigured);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubjectSwitch = (nextSubject: SubjectId) => {
    setActiveSubject(nextSubject);
    setActiveSkillId(null);
    setTopicFocus('');
    setAdaptiveNotice('');
    setWorkedExampleText('');
    setQuestionCount(1);
    const diff = appStateRef.current.difficultyBySubject[nextSubject] ?? 1;
    loadQuestion({
      subject: nextSubject,
      difficulty: diff,
      skillId: null,
      focusTopic: '',
      customIdx: nextSubject === 'custom' ? 0 : undefined,
      incrementCounter: false,
    });
  };

  const buildFallbackSparkyReply = useCallback(
    (question: QuizQuestion, mode: SparkyChatMode): { reply: string; mood: SparkyMood; steps: string[] } => {
      const workedLines = question.workedExample
        .split('\n')
        .map((line) => line.replace(/^\d+[.)]\s*/, '').trim())
        .filter(Boolean);
      const rightAnswer = question.options[question.correctIndex] || '';

      if (mode === 'clue') {
        return {
          reply: question.hint || 'Read each clue in the question carefully — you can spot the pattern!',
          mood: 'thinking',
          steps: [],
        };
      }
      if (mode === 'first_step') {
        return {
          reply:
            workedLines[0] ||
            'Write down the important numbers or words from the question on your scratchpad first.',
          mood: 'explain',
          steps: [],
        };
      }
      if (mode === 'walkthrough') {
        const steps =
          workedLines.length > 0
            ? [...workedLines, `So the correct answer is: ${rightAnswer}.`]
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
          ? `${question.explanation || 'Great try!'} The correct answer is "${rightAnswer}".`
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

      if (mode === 'clue') setSparkyHasClue(true);
      if (mode === 'first_step') setSparkyHasFirstStep(true);

      const modeLabel =
        mode === 'clue'
          ? 'Clue'
          : mode === 'first_step'
            ? 'First Step'
            : mode === 'walkthrough'
              ? 'Step-by-Step Walkthrough'
              : undefined;

      setSparkyMood('thinking');

      if (!geminiAvailable) {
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
    if (!currentQuestion || sparkyLoading) return;
    if (!sparkyOpen) {
      setSparkyOpen(true);
      if (sparkyMessages.length === 0) {
        handleSparkyMode(submitted ? 'walkthrough' : 'clue');
      }
      return;
    }
    if (!submitted && !sparkyHasClue) {
      handleSparkyMode('clue');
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
    sparkyHasClue,
    sparkyHasFirstStep,
    sparkyLoading,
    sparkyMessages.length,
    sparkyOpen,
    sparkyRevealedSteps,
    sparkyWalkthroughSteps.length,
    submitted,
  ]);

  const handleSubmit = useCallback(() => {
    if (!currentQuestion || submitted || loadingQuestion) return;
    if (selectedOption === null) {
      setNudgeMessage('Select an option (press 1, 2, 3, or 4) before checking your answer.');
      return;
    }

    const prev = appStateRef.current;
    const correct = selectedOption === currentQuestion.correctIndex;
    setSubmitted(true);
    setIsCorrect(correct);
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

    if (nextConsecCorrect >= 3) {
      if (currDiff < 3) {
        nextDiff = (currDiff + 1) as DifficultyLevel;
        leveledUp = true;
        setAdaptiveNotice(
          `3 correct in a row. Difficulty leveled up to ${DIFFICULTY_META[nextDiff].label}.`
        );
      } else {
        setAdaptiveNotice('3 correct in a row at Champion level.');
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

    // Show optional Explain-Back bonus prompt on every 3rd total correct answer
    if (correct && !unlockedArcade && (prev.totalCorrect + 1) % 3 === 0) {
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

    const today = getTodayIso();
    const prevDaily = prev.dailyDate === today ? prev.dailyAnswered : 0;
    const nextDaily = prevDaily + 1;
    const hitGoalJustNow = prevDaily < prev.dailyGoal && nextDaily >= prev.dailyGoal;

    // Resolve Skill ID for SmartScore tracking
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

    // Record missed question for spaced repetition & printable revision sheet
    let newMissedEntry: MissedQuestion | null = null;
    if (!correct) {
      newMissedEntry = {
        id: `miss-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        questionId: currentQuestion.id,
        subject: currentQuestion.subject,
        topic: currentQuestion.topic,
        question: currentQuestion.question,
        correctAnswer: currentQuestion.options[currentQuestion.correctIndex] || '',
        workedExample: currentQuestion.workedExample || '',
        createdAt: new Date().toISOString(),
      };
      if (user) {
        saveMissedQuestionCloud(user.uid, newMissedEntry).catch(() => {});
      }
    }

    const xpEarned = correct ? 10 * currDiff : 2;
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
      skillMastery: {
        ...s.skillMastery,
        [resolvedSkillId]: {
          smartScore: nextSmartScore,
          attempts: prevSkill.attempts + 1,
          correct: prevSkill.correct + (correct ? 1 : 0),
          lastPracticed: new Date().toISOString(),
        },
      },
      missedQuestions: newMissedEntry
        ? [newMissedEntry, ...s.missedQuestions.filter((m) => m.question !== currentQuestion.question)].slice(0, 40)
        : s.missedQuestions,
    }));

    if (unlockedArcade) {
      gameUnlockTimerRef.current = window.setTimeout(() => {
        setShowMiniGame(true);
      }, 900);
    }
  }, [activeSubject, currentQuestion, loadingQuestion, selectedOption, submitted, updateState, user]);

  const handleNext = useCallback(() => {
    const nextDiff = appStateRef.current.difficultyBySubject[activeSubject] ?? 1;
    loadQuestion({
      subject: activeSubject,
      difficulty: nextDiff,
      incrementCounter: true,
    });
  }, [activeSubject, loadQuestion]);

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
        else if (sparkyOpen) setSparkyOpen(false);
        else if (showSkillTree) setShowSkillTree(false);
        else if (showParentModal) setShowParentModal(false);
        return;
      }
      if (showMiniGame || showParentModal || showSkillTree) return;

      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      if (!submitted && ['1', '2', '3', '4'].includes(e.key)) {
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
    showMiniGame,
    showParentModal,
    showReportForm,
    showSkillTree,
    sparkyOpen,
    submitted,
  ]);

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

  const currentSkillScore =
    currentQuestion?.skillId ? appState.skillMastery[currentQuestion.skillId]?.smartScore ?? 0 : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa]">
      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BrainSpark
          </span>

          <nav
            aria-label="Study subjects"
            className="flex items-center gap-6 text-sm font-semibold overflow-x-auto"
          >
            {SUBJECTS.map((s) => {
              const active = activeSubject === s.id;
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

          <button
            type="button"
            onClick={() => setShowParentModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            Parent Mode
          </button>
        </div>
      </header>

      {/* Main Split-Screen Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 lg:px-8 py-6 flex flex-col gap-5">
        {/* Compact Workspace Study Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-slate-600">
            <button
              type="button"
              onClick={() => setShowSkillTree(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-400 text-xs font-semibold text-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              Skills
            </button>
            <span className="font-semibold text-slate-900">
              {currentQuestion?.topic ?? 'Ready'}
            </span>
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
          <section className="lg:col-span-7 flex flex-col gap-3 min-h-0">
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

                {loadingQuestion ? (
                  <div className="py-20 text-center">
                    <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-sm font-medium text-slate-600">
                      Preparing your next Grade 4 question...
                    </p>
                  </div>
                ) : (
                  currentQuestion && (
                    <div className="animate-settle">
                      {currentQuestion.passage && (
                        <div className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 text-base leading-relaxed max-w-[68ch]">
                          {currentQuestion.passage}
                        </div>
                      )}

                      {currentQuestion.visual && (
                        <QuestionVisual visual={currentQuestion.visual} />
                      )}

                      <h1 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 leading-snug mb-6 max-w-[54ch] text-balance">
                        {currentQuestion.question}
                      </h1>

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
                    </div>
                  )
                )}

                {sparkyMessages.length > 0 && !sparkyOpen && (
                  <button
                    type="button"
                    onClick={() => setSparkyOpen(true)}
                    className="mb-4 w-full text-left p-3.5 rounded-xl bg-sky-50 hover:bg-sky-100/80 border border-sky-200 flex items-center gap-3 transition-colors animate-settle"
                  >
                    <SparkyAvatar mood={sparkyMood} sizeClass="w-10 h-10" alt="Sparky" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-sky-800">Sparky · Study Bot</p>
                      <p className="text-xs text-slate-700 truncate">
                        {[...sparkyMessages].reverse().find((m) => m.role === 'sparky')?.text}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-sky-700 whitespace-nowrap shrink-0">
                      Open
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
                      sizeClass="w-11 h-11"
                      alt={isCorrect ? 'Sparky celebrating' : 'Sparky ready to explain'}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm mb-1 flex items-center gap-2">
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            Correct · +{10 * activeDiff} XP
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            Not quite · Correct answer: “
                            {currentQuestion.options[currentQuestion.correctIndex]}”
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

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-100">
                <button
                  type="button"
                  disabled={loadingQuestion}
                  onClick={handleRequestHint}
                  className={`inline-flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-xl border disabled:opacity-45 font-semibold text-sm transition-colors whitespace-nowrap ${
                    sparkyOpen
                      ? 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                      : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
                  }`}
                >
                  <SparkyAvatar mood={sparkyLoading ? 'thinking' : sparkyMood} sizeClass="w-7 h-7" alt="Sparky" />
                  {sparkyLoading
                    ? 'Thinking...'
                    : sparkyOpen
                      ? 'Sparky Open'
                      : submitted
                        ? 'Explain with Sparky'
                        : 'Ask Sparky'}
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
                    disabled={loadingQuestion}
                    onClick={handleSubmit}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                  >
                    Check Answer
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

          {/* RIGHT PANEL: Digital Scratchpad with Sparky Hint Coach Overlay */}
          <section className="lg:col-span-5 relative flex flex-col min-h-0">
            <div className="flex-1 min-h-0 flex flex-col">
              <ScratchpadCanvas
                questionLabel={`Q${questionCount}`}
                currentQuestion={currentQuestion}
                submitted={submitted}
                geminiAvailable={geminiAvailable}
              />
            </div>

            {sparkyOpen && (
              <div className="fixed inset-3 z-50 lg:absolute lg:inset-0 lg:z-20">
                <SparkyHintCoach
                  mood={sparkyMood}
                  messages={sparkyMessages}
                  walkthroughSteps={sparkyWalkthroughSteps}
                  revealedStepCount={sparkyRevealedSteps}
                  loading={sparkyLoading}
                  submitted={submitted}
                  selectedOptionIndex={selectedOption}
                  hasUsedClue={sparkyHasClue}
                  hasUsedFirstStep={sparkyHasFirstStep}
                  isSpeaking={sparkySpeaking}
                  onRequestMode={handleSparkyMode}
                  onRevealNextStep={() =>
                    setSparkyRevealedSteps((n) => Math.min(sparkyWalkthroughSteps.length, n + 1))
                  }
                  onToggleSpeakLatest={handleToggleSpeakSparky}
                  onClose={() => {
                    stopSpeaking();
                    setSparkyOpen(false);
                  }}
                />
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Skill Tree Modal */}
      {showSkillTree && (
        <SkillTreeModal
          activeSubject={activeSubject === 'custom' ? 'math' : activeSubject}
          activeSkillId={activeSkillId}
          skillMastery={appState.skillMastery}
          onSelectSkill={(subj, skillId, topicName) => {
            setActiveSubject(subj);
            setActiveSkillId(skillId);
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
          onClose={() => setShowSkillTree(false)}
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
            await signOutAccount();
            setSyncMessage('Signed out. Local progress remains on this device.');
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
        />
      )}
    </div>
  );
}
