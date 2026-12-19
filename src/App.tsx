import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Lock,
  Star,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { AppState, CoreSubjectId, DifficultyLevel, QuizQuestion, SubjectId } from './types';
import { DIFFICULTY_META, FALLBACK_QUESTIONS, SUBJECTS } from './data/questionBank';
import { loadAppState, saveAppState } from './utils/storage';
import { playSound } from './utils/sound';
import { checkServerHealth, requestAdaptiveQuestion, requestHintFromCoach } from './services/studyApi';
import ScratchpadCanvas from './components/ScratchpadCanvas';
import RewardMiniGame from './components/RewardMiniGame';
import ParentModeModal from './components/ParentModeModal';

export default function App() {
  const [appState, setAppState] = useState<AppState>(() => loadAppState());
  const [geminiAvailable, setGeminiAvailable] = useState(false);

  const [activeSubject, setActiveSubject] = useState<SubjectId>('math');
  const [topicFocus, setTopicFocus] = useState('');
  const [customIndex, setCustomIndex] = useState(0);
  const [questionCount, setQuestionCount] = useState(1);

  const [currentQuestion, setCurrentQuestion] = useState<QuizQuestion | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [questionNotice, setQuestionNotice] = useState('');

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);

  const [hintLevel, setHintLevel] = useState(0);
  const [hintText, setHintText] = useState('');
  const [loadingHint, setLoadingHint] = useState(false);

  const [adaptiveNotice, setAdaptiveNotice] = useState('');
  const [workedExampleText, setWorkedExampleText] = useState('');
  const [nudgeMessage, setNudgeMessage] = useState('');

  const [showMiniGame, setShowMiniGame] = useState(false);
  const [showParentModal, setShowParentModal] = useState(false);

  const recentQuestionsRef = useRef<string[]>([]);
  const gameUnlockTimerRef = useRef<number | null>(null);
  const appStateRef = useRef(appState);

  useEffect(() => {
    appStateRef.current = appState;
    saveAppState(appState);
  }, [appState]);

  useEffect(() => {
    return () => {
      if (gameUnlockTimerRef.current !== null) {
        window.clearTimeout(gameUnlockTimerRef.current);
      }
    };
  }, []);

  const pickBankQuestion = useCallback(
    (subject: CoreSubjectId, difficulty: DifficultyLevel, focusTopic = ''): QuizQuestion => {
      const pool = FALLBACK_QUESTIONS.filter((q) => q.subject === subject);
      let candidates = pool.filter(
        (q) =>
          q.difficulty === difficulty &&
          (!focusTopic || q.topic === focusTopic) &&
          !recentQuestionsRef.current.slice(-5).includes(q.question)
      );
      if (candidates.length === 0) {
        candidates = pool.filter(
          (q) =>
            (!focusTopic || q.topic === focusTopic) &&
            !recentQuestionsRef.current.slice(-4).includes(q.question)
        );
      }
      if (candidates.length === 0) {
        candidates = pool.filter((q) => q.difficulty === difficulty);
      }
      if (candidates.length === 0) {
        candidates = pool;
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    },
    []
  );

  const loadQuestion = useCallback(
    async (opts: {
      subject: SubjectId;
      difficulty: DifficultyLevel;
      focusTopic?: string;
      customIdx?: number;
      useGemini?: boolean;
      incrementCounter?: boolean;
    }) => {
      const {
        subject,
        difficulty,
        focusTopic = '',
        customIdx,
        useGemini = geminiAvailable,
        incrementCounter = true,
      } = opts;

      setSelectedOption(null);
      setSubmitted(false);
      setIsCorrect(false);
      setHintLevel(0);
      setHintText('');
      setNudgeMessage('');
      setQuestionNotice('');

      if (incrementCounter) {
        setQuestionCount((c) => c + 1);
      }

      const customQuiz = appStateRef.current.customQuiz;
      if (subject === 'custom' && customQuiz?.questions.length) {
        const nextIdx =
          customIdx !== undefined ? customIdx : (customIndex + 1) % customQuiz.questions.length;
        setCustomIndex(nextIdx);
        setCurrentQuestion(customQuiz.questions[nextIdx]);
        return;
      }

      const coreSubject: CoreSubjectId = subject === 'custom' ? 'math' : subject;

      if (useGemini) {
        setLoadingQuestion(true);
        try {
          const aiQ = await requestAdaptiveQuestion({
            subject: coreSubject,
            difficulty,
            topicFocus: focusTopic || undefined,
            recentQuestions: recentQuestionsRef.current,
          });
          recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-8), aiQ.question];
          setCurrentQuestion(aiQ);
          setLoadingQuestion(false);
          return;
        } catch (err) {
          setQuestionNotice(
            err instanceof Error
              ? `${err.message} Showing a practice question from the Grade 4 bank instead.`
              : 'Loaded a question from the Grade 4 practice bank.'
          );
        }
        setLoadingQuestion(false);
      }

      const fallback = pickBankQuestion(coreSubject, difficulty, focusTopic);
      recentQuestionsRef.current = [...recentQuestionsRef.current.slice(-8), fallback.question];
      setCurrentQuestion(fallback);
    },
    [customIndex, geminiAvailable, pickBankQuestion]
  );

  // Initial load: show instant Grade 4 question immediately while checking server Gemini status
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
    setTopicFocus('');
    setAdaptiveNotice('');
    setWorkedExampleText('');
    setQuestionCount(1);
    const diff = appStateRef.current.difficultyBySubject[nextSubject] ?? 1;
    loadQuestion({
      subject: nextSubject,
      difficulty: diff,
      customIdx: nextSubject === 'custom' ? 0 : undefined,
      incrementCounter: false,
    });
  };

  const handleRequestHint = useCallback(async () => {
    if (!currentQuestion || submitted || loadingHint) return;
    const nextLevel: 1 | 2 = hintLevel === 0 ? 1 : 2;
    playSound('hint', appStateRef.current.soundEnabled);

    if (!geminiAvailable) {
      const firstStep =
        currentQuestion.workedExample.split('\n').filter(Boolean)[0] ||
        'Break the problem into small steps on the scratchpad.';
      setHintLevel(nextLevel);
      setHintText(nextLevel === 1 ? currentQuestion.hint : `First step to try: ${firstStep}`);
      return;
    }

    setLoadingHint(true);
    try {
      const coachHint = await requestHintFromCoach({
        question: currentQuestion,
        hintLevel: nextLevel,
      });
      setHintLevel(nextLevel);
      setHintText(coachHint);
    } catch {
      const firstStep =
        currentQuestion.workedExample.split('\n').filter(Boolean)[0] || currentQuestion.hint;
      setHintLevel(nextLevel);
      setHintText(nextLevel === 1 ? currentQuestion.hint : `First step to try: ${firstStep}`);
    } finally {
      setLoadingHint(false);
    }
  }, [currentQuestion, geminiAvailable, hintLevel, loadingHint, submitted]);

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
        'Next question will be simplified. Review this worked example before moving on.'
      );
      setWorkedExampleText(currentQuestion.workedExample);
      nextConsecWrong = 0;
    }

    if (nextStreakToGame >= 5) {
      nextStreakToGame = 0;
      unlockedArcade = true;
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

    const xpEarned = correct ? 10 * currDiff : 2;
    const topicName = currentQuestion.topic || 'General';
    const prevTopic = prev.topicStats[topicName] ?? {
      subject: subj,
      attempts: 0,
      correct: 0,
      lastPracticed: new Date().toISOString(),
    };

    setAppState((s) => ({
      ...s,
      xp: s.xp + xpEarned,
      totalAnswered: s.totalAnswered + 1,
      totalCorrect: s.totalCorrect + (correct ? 1 : 0),
      streakToGame: nextStreakToGame,
      consecutiveCorrect: nextConsecCorrect,
      consecutiveWrong: nextConsecWrong,
      difficultyBySubject: {
        ...s.difficultyBySubject,
        [subj]: nextDiff,
      },
      topicStats: {
        ...s.topicStats,
        [topicName]: {
          subject: subj,
          attempts: prevTopic.attempts + 1,
          correct: prevTopic.correct + (correct ? 1 : 0),
          lastPracticed: new Date().toISOString(),
        },
      },
    }));

    if (unlockedArcade) {
      gameUnlockTimerRef.current = window.setTimeout(() => {
        setShowMiniGame(true);
      }, 850);
    }
  }, [activeSubject, currentQuestion, loadingQuestion, selectedOption, submitted]);

  const handleNext = useCallback(() => {
    const nextDiff = appStateRef.current.difficultyBySubject[activeSubject] ?? 1;
    loadQuestion({
      subject: activeSubject,
      difficulty: nextDiff,
      focusTopic: topicFocus,
      incrementCounter: true,
    });
  }, [activeSubject, loadQuestion, topicFocus]);

  // Laptop-first keyboard controls: 1-4 select, H hint, Enter submit/next, Escape close parent modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showParentModal) {
        setShowParentModal(false);
        return;
      }
      if (showMiniGame || showParentModal) return;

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
      } else if ((e.key === 'h' || e.key === 'H') && !submitted) {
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
    submitted,
  ]);

  const activeDiff: DifficultyLevel =
    currentQuestion?.difficulty ?? appState.difficultyBySubject[activeSubject] ?? 1;
  const diffMeta = DIFFICULTY_META[activeDiff];
  const progressPercent =
    activeSubject === 'custom' && appState.customQuiz
      ? Math.round(((customIndex + 1) / appState.customQuiz.questions.length) * 100)
      : Math.round((appState.streakToGame / 5) * 100);

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6fa]">
      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BrainSpark
          </span>

          {/* Zone 2: Concise Single-Line Subject Links */}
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

            {appState.customQuiz && (
              <button
                type="button"
                onClick={() => handleSubjectSwitch('custom')}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeSubject === 'custom'
                    ? 'border-emerald-600 text-emerald-800'
                    : 'border-transparent text-emerald-700 hover:text-emerald-900'
                }`}
              >
                Worksheet Quiz
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action */}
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

      {/* Main Split-Screen Laptop Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 lg:px-8 py-6 flex flex-col gap-5">
        {/* Compact Workspace Study Strip (unboxed metadata) */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">Grade 4 CBSE / ICSE</span>
            <span aria-hidden="true">·</span>
            <span>{currentQuestion?.topic ?? 'Ready'}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${diffMeta.textClass}`}>
              Level {activeDiff} ({diffMeta.label})
            </span>
            {topicFocus && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setTopicFocus('');
                    loadQuestion({
                      subject: activeSubject,
                      difficulty: activeDiff,
                      focusTopic: '',
                      incrementCounter: false,
                    });
                  }}
                  className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                >
                  Clear focus: {topicFocus}
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-5 text-sm tabular-nums">
            <span className="font-semibold text-slate-900">{appState.xp} XP</span>
            <span className="text-slate-600">
              Streak: <strong className="text-slate-900">{appState.consecutiveCorrect}</strong>
            </span>
            <div
              className="flex items-center gap-1.5"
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
                {appState.streakToGame}/5 game
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setAppState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
              }
              aria-label={appState.soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              title={appState.soundEnabled ? 'Sound on' : 'Sound muted'}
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
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* LEFT PANEL: Question Card + Hint Coach */}
          <section className="lg:col-span-7 flex flex-col gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-7 lg:p-8 flex-1 flex flex-col justify-between">
              <div>
                {/* Progress Bar */}
                <div className="mb-6">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-2 tabular-nums">
                    <span>
                      {activeSubject === 'custom' && appState.customQuiz
                        ? `${appState.customQuiz.title} — Question ${customIndex + 1} of ${
                            appState.customQuiz.questions.length
                          }`
                        : `Question ${questionCount} · Progress to 60s arcade break`}
                    </span>
                    <span>
                      {activeSubject === 'custom' && appState.customQuiz
                        ? `${progressPercent}%`
                        : `${appState.streakToGame} / 5 correct`}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${diffMeta.barColor}`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Adaptive Level Up / Simplify Notice */}
                {adaptiveNotice && (
                  <div className="mb-4 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-sm font-semibold text-blue-900 animate-settle">
                    {adaptiveNotice}
                  </div>
                )}

                {/* Worked Example after 2 consecutive wrong answers */}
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

                {/* Quiet notice if live generation fell back to bank */}
                {questionNotice && (
                  <p className="mb-4 text-xs text-slate-500">{questionNotice}</p>
                )}

                {/* Question Body */}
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

                      <h1 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 leading-snug mb-6 max-w-[54ch] text-balance">
                        {currentQuestion.question}
                      </h1>

                      {/* Multiple-Choice Options */}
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

                {/* Hint Coach Output */}
                {hintText && (
                  <div className="mb-4 p-4 rounded-xl bg-sky-50 border border-sky-200 flex items-start gap-3 animate-settle">
                    <Lightbulb className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-sky-800 mb-0.5">
                        Hint Coach · Step {hintLevel} of 2
                      </p>
                      <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                        {hintText}
                      </p>
                    </div>
                  </div>
                )}

                {/* Selection nudge */}
                {nudgeMessage && (
                  <p
                    role="status"
                    className="mb-4 text-sm font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5"
                  >
                    {nudgeMessage}
                  </p>
                )}

                {/* Answer Feedback */}
                {submitted && currentQuestion && (
                  <div
                    role="status"
                    className={`mb-4 p-4 rounded-xl border animate-settle ${
                      isCorrect
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-rose-50 border-rose-200 text-rose-950'
                    }`}
                  >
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
                  </div>
                )}
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-5 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitted || loadingHint || loadingQuestion}
                  onClick={handleRequestHint}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 disabled:opacity-45 text-sky-900 font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  <Lightbulb className="w-4 h-4 text-sky-700" />
                  {loadingHint
                    ? 'Thinking...'
                    : hintLevel === 0
                      ? 'Hint Coach'
                      : hintLevel === 1
                        ? 'Next Clue'
                        : 'Show Clue Again'}
                  <kbd className="keycap ml-1 px-1.5 py-0.5 text-[11px] rounded bg-white border border-sky-300 text-sky-800">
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

            {/* Quiet Keyboard Legend */}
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
                Hint Coach
              </span>
              <span>
                <kbd className="keycap px-1.5 py-0.5 bg-white border border-slate-300 rounded text-slate-700">
                  Enter
                </kbd>{' '}
                Check / Next
              </span>
            </div>
          </section>

          {/* RIGHT PANEL: Digital Scratchpad */}
          <section className="lg:col-span-5 flex flex-col">
            <ScratchpadCanvas questionLabel={`Q${questionCount}`} />
          </section>
        </div>
      </main>

      {/* 60-Second Reward Mini-Game */}
      {showMiniGame && (
        <RewardMiniGame
          highScores={appState.highScores}
          soundEnabled={appState.soundEnabled}
          onComplete={(gameId, earnedScore) => {
            setShowMiniGame(false);
            setAppState((prev) => ({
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
          onClose={() => setShowParentModal(false)}
          onUpdateState={setAppState}
          onStartCustomQuiz={() => {
            setActiveSubject('custom');
            setTopicFocus('');
            setAdaptiveNotice('');
            setWorkedExampleText('');
            setQuestionCount(1);
            loadQuestion({
              subject: 'custom',
              difficulty: 1,
              customIdx: 0,
              incrementCounter: false,
            });
          }}
          onPracticeTopic={(subject, topic) => {
            setActiveSubject(subject);
            setTopicFocus(topic);
            setAdaptiveNotice('');
            setWorkedExampleText('');
            setQuestionCount(1);
            loadQuestion({
              subject,
              difficulty: appStateRef.current.difficultyBySubject[subject] ?? 1,
              focusTopic: topic,
              incrementCounter: false,
            });
          }}
        />
      )}
    </div>
  );
}
