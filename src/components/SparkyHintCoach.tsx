import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Compass,
  Eye,
  ListChecks,
  MessageCircle,
  PenLine,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChildProfile,
  QuizQuestion,
  SparkyChatMode,
  SparkyMessage,
  SparkyMood,
} from '../types';
import { playSound } from '../utils/sound';
import { SPARKY_THEME_META, SparkyAvatar, SparkyRobot } from './SparkyRobot';
import SparkyVisualStage from './SparkyVisualStage';

export { SPARKY_THEME_META, SparkyAvatar, SparkyRobot };

const POKE_LINES = [
  'Beep-boop! Ready to look at the picture together?',
  'Whirr-click! Tap 1. Nudge for a gentle clue!',
  'Boop! Tap me anytime, or try solving solo for bonus stars!',
  'Bleep! Need to draw it out? Open the Scratchpad above.',
];

const MOOD_STATUS: Record<SparkyMood, string> = {
  idle: 'Your robot study friend',
  thinking: 'Scanning the clues...',
  explain: 'Showing how it works',
  celebrate: 'Woohoo! Great thinking!',
};

interface SparkyHintCoachProps {
  question?: QuizQuestion | null;
  childProfile?: ChildProfile;
  mood: SparkyMood;
  messages: SparkyMessage[];
  walkthroughSteps: string[];
  revealedStepCount: number;
  loading: boolean;
  submitted: boolean;
  isCorrect?: boolean;
  selectedOptionIndex: number | null;
  maxRungUsed: 0 | 1 | 2 | 3 | 4;
  hasUsedClue: boolean;
  hasUsedStrategy: boolean;
  hasUsedFirstStep: boolean;
  isSpeaking: boolean;
  soundEnabled?: boolean;
  onRequestMode: (mode: SparkyChatMode, userMessage?: string) => void;
  onRevealNextStep: () => void;
  onToggleSpeakLatest: () => void;
  onSpeakText?: (text: string) => void;
  onOpenScratchpad?: () => void;
  onClose?: () => void;
}

export default function SparkyHintCoach({
  question = null,
  childProfile,
  mood,
  messages,
  walkthroughSteps,
  revealedStepCount,
  loading,
  submitted,
  isCorrect = false,
  selectedOptionIndex,
  maxRungUsed,
  hasUsedClue,
  hasUsedStrategy,
  hasUsedFirstStep,
  isSpeaking,
  soundEnabled = true,
  onRequestMode,
  onRevealNextStep,
  onToggleSpeakLatest,
  onSpeakText,
  onOpenScratchpad,
  onClose,
}: SparkyHintCoachProps) {
  const [draft, setDraft] = useState('');
  const [askExpanded, setAskExpanded] = useState(false);
  const [pokeIndex, setPokeIndex] = useState(-1);

  const theme = SPARKY_THEME_META[childProfile?.themeId ?? 'sparky_gold'] ?? SPARKY_THEME_META.sparky_gold;
  const kidName = childProfile?.childName?.trim() || '';

  // Reset poke caption when question changes
  useEffect(() => {
    setPokeIndex(-1);
    setAskExpanded(false);
  }, [question?.id]);

  const latestSparky = [...messages].reverse().find((m) => m.role === 'sparky');
  const speechText = loading
    ? `Beep-boop${kidName ? `, ${kidName}` : ''}! Building a picture clue for you...`
    : latestSparky?.text
      ? latestSparky.text
      : pokeIndex >= 0
        ? POKE_LINES[pokeIndex]
        : submitted
          ? isCorrect
            ? `Woohoo${kidName ? `, ${kidName}` : ''}! You nailed it! Tap 4. Explain if you want to replay the visual steps.`
            : `Nice try${kidName ? `, ${kidName}` : ''}! Let’s check the visual board together—tap 4. Explain to see every step.`
          : `Hi ${kidName || 'friend'}! Try solving solo first, or tap 1. Nudge and I will show a picture clue.`;

  const speechLabel = latestSparky?.label || (submitted ? (isCorrect ? 'Celebration' : 'Let’s review') : 'Sparky');

  const handlePoke = () => {
    playSound('hint', soundEnabled);
    setPokeIndex((i) => (i + 1) % POKE_LINES.length);
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || loading) return;
    setDraft('');
    setAskExpanded(false);
    onRequestMode('followup', cleaned);
  };

  const handleListen = () => {
    if (messages.length === 0 && walkthroughSteps.length === 0 && onSpeakText) {
      onSpeakText(speechText);
      return;
    }
    onToggleSpeakLatest();
  };

  const quickChips = submitted
    ? ['Explain simpler!', selectedOptionIndex !== null ? 'Why not my pick?' : 'Show an example']
    : ['Explain simpler!', 'Show an example'];

  return (
    <div
      role="region"
      aria-label="Sparky Interactive Robot Companion"
      className="flex flex-col h-full min-h-0 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm animate-settle"
    >
      {/* Top Interactive Robot Stage */}
      <div className={`px-4 pt-3 pb-3 bg-gradient-to-br ${theme.stageBg} border-b border-slate-200 shrink-0 space-y-2.5`}>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <h2 className="font-display text-sm font-bold text-slate-900 leading-tight truncate">
              Sparky
              <span className="text-slate-500 font-medium"> · {loading ? 'Thinking...' : MOOD_STATUS[mood]}</span>
            </h2>
            {theme.id !== 'sparky_gold' && (
              <span
                className={`hidden xl:inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${theme.chipClass}`}
              >
                {theme.badgeText}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleListen}
              aria-label={isSpeaking ? 'Stop Sparky voice' : 'Hear Sparky speak'}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                isSpeaking
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'bg-white border-slate-200 hover:border-sky-300 text-slate-700 hover:text-sky-800'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-sky-600" />}
              {isSpeaking ? 'Stop' : 'Talk'}
            </button>

            {onOpenScratchpad ? (
              <button
                type="button"
                onClick={onOpenScratchpad}
                aria-label="Open optional scratchpad"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-slate-400 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
              >
                <PenLine className="w-3.5 h-3.5 text-slate-600" />
                Scratchpad
              </button>
            ) : onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Sparky"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
                Close
              </button>
            ) : null}
          </div>
        </div>

        {/* Robot + Comic Speech Bubble */}
        <div className="flex items-center gap-3">
          <SparkyRobot
            mood={mood}
            themeId={childProfile?.themeId}
            isSpeaking={isSpeaking}
            isLoading={loading}
            energyLevel={maxRungUsed}
            size="lg"
            interactive
            onPoke={handlePoke}
          />

          <div className="relative flex-1 min-w-0 bg-white rounded-2xl border-2 border-slate-200 px-3.5 py-2.5 shadow-xs">
            {/* Speech bubble pointer arrow */}
            <span
              aria-hidden="true"
              className="hidden sm:block absolute -left-[9px] top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white border-l-2 border-b-2 border-slate-200 rotate-45"
            />
            <p className="text-[10px] font-bold uppercase tracking-wide text-sky-700 mb-0.5">
              {speechLabel}
            </p>
            <p className="text-xs leading-relaxed text-slate-800 font-medium line-clamp-4">
              {speechText}
            </p>
          </div>
        </div>
      </div>

      {/* Scrollable Visual Projector Stage */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 bg-[#f8fafd]">
        <SparkyVisualStage
          question={question}
          themeId={childProfile?.themeId}
          maxRungUsed={maxRungUsed}
          submitted={submitted}
          isCorrect={isCorrect}
          walkthroughSteps={walkthroughSteps}
          revealedStepCount={revealedStepCount}
          onRevealNextStep={onRevealNextStep}
          onSpeakStep={onSpeakText}
        />
      </div>

      {/* Compact Bottom Hint Ladder & Optional Collapsed Ask Toggle */}
      <div className="px-4 py-3 bg-white border-t border-slate-200 space-y-2.5 shrink-0">
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={loading || !question}
            onClick={() => onRequestMode('clue')}
            className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap disabled:opacity-45 ${
              hasUsedClue
                ? 'bg-sky-50 border-sky-300 text-sky-900'
                : 'bg-white border-slate-200 hover:border-sky-300 text-slate-700'
            }`}
          >
            <Eye className="w-3 h-3 text-sky-600 shrink-0" />
            1. Nudge
          </button>

          <button
            type="button"
            disabled={loading || !question}
            onClick={() => onRequestMode('strategy')}
            className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap disabled:opacity-45 ${
              hasUsedStrategy
                ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
                : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700'
            }`}
          >
            <Sparkles className="w-3 h-3 text-indigo-600 shrink-0" />
            2. Clue
          </button>

          <button
            type="button"
            disabled={loading || !question}
            onClick={() => onRequestMode('first_step')}
            className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap disabled:opacity-45 ${
              hasUsedFirstStep
                ? 'bg-blue-50 border-blue-300 text-blue-900'
                : 'bg-white border-slate-200 hover:border-blue-300 text-slate-700'
            }`}
          >
            <Compass className="w-3 h-3 text-blue-600 shrink-0" />
            3. Step 1
          </button>

          <button
            type="button"
            disabled={loading || !question}
            onClick={() => onRequestMode('walkthrough')}
            className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap disabled:opacity-45 ${
              walkthroughSteps.length > 0
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-white border-slate-200 hover:border-emerald-300 text-slate-700'
            }`}
          >
            <ListChecks className="w-3 h-3 text-emerald-600 shrink-0" />
            4. Explain
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="truncate">
            {maxRungUsed === 0
              ? 'No hints used yet — solo counts as Mastery!'
              : `Clue rung ${maxRungUsed}/4 active — still earns XP!`}
          </span>

          <div className="flex items-center gap-1 shrink-0">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading || !question}
                onClick={() => onRequestMode('followup', chip)}
                className="hidden sm:inline-flex px-2 py-1 rounded-md bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 text-[10px] font-semibold text-slate-700 transition-colors whitespace-nowrap disabled:opacity-45"
              >
                {chip}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAskExpanded((v) => !v)}
              aria-expanded={askExpanded}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold transition-colors whitespace-nowrap ${
                askExpanded
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 hover:border-slate-400 text-slate-700'
              }`}
            >
              <MessageCircle className="w-3 h-3" />
              Type
            </button>
          </div>
        </div>

        {askExpanded && (
          <form onSubmit={handleSend} className="flex items-center gap-2 pt-1 animate-settle">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask Sparky a quick question..."
              maxLength={240}
              autoFocus
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-500 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !draft.trim()}
              aria-label="Send question to Sparky"
              className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
