import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Bot,
  ChevronRight,
  Compass,
  Eye,
  ListChecks,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SparkyChatMode, SparkyMessage, SparkyMood } from '../types';

export const SPARKY_AVATARS: Record<SparkyMood, string> = {
  idle: '/src/assets/images/sparky_bot_idle_1797683716107.jpg',
  thinking: '/src/assets/images/sparky_bot_thinking_1797683715957.jpg',
  explain: '/src/assets/images/sparky_bot_explain_1797683714523.jpg',
  celebrate: '/src/assets/images/sparky_bot_celebrate_1797683716789.jpg',
};

const MOOD_STATUS: Record<SparkyMood, string> = {
  idle: 'Ready to help',
  thinking: 'Thinking up a clue...',
  explain: 'Walking through steps',
  celebrate: 'Awesome work!',
};

interface SparkyAvatarProps {
  mood: SparkyMood;
  sizeClass?: string;
  alt?: string;
  animated?: boolean;
}

export function SparkyAvatar({
  mood,
  sizeClass = 'w-12 h-12',
  alt = 'Sparky study bot',
  animated = false,
}: SparkyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center shrink-0 ${
          animated ? 'animate-sparky-float' : ''
        }`}
        aria-label={alt}
      >
        <Bot className="w-1/2 h-1/2 text-sky-700" />
      </div>
    );
  }

  return (
    <img
      src={SPARKY_AVATARS[mood]}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${sizeClass} rounded-xl object-cover bg-white border border-slate-200 shrink-0 ${
        animated ? 'animate-sparky-float' : ''
      }`}
    />
  );
}

interface SparkyHintCoachProps {
  mood: SparkyMood;
  messages: SparkyMessage[];
  walkthroughSteps: string[];
  revealedStepCount: number;
  loading: boolean;
  submitted: boolean;
  selectedOptionIndex: number | null;
  maxRungUsed: 0 | 1 | 2 | 3 | 4;
  hasUsedClue: boolean;
  hasUsedStrategy: boolean;
  hasUsedFirstStep: boolean;
  isSpeaking: boolean;
  onRequestMode: (mode: SparkyChatMode, userMessage?: string) => void;
  onRevealNextStep: () => void;
  onToggleSpeakLatest: () => void;
  onClose: () => void;
}

export default function SparkyHintCoach({
  mood,
  messages,
  walkthroughSteps,
  revealedStepCount,
  loading,
  submitted,
  selectedOptionIndex,
  maxRungUsed,
  hasUsedClue,
  hasUsedStrategy,
  hasUsedFirstStep,
  isSpeaking,
  onRequestMode,
  onRevealNextStep,
  onToggleSpeakLatest,
  onClose,
}: SparkyHintCoachProps) {
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, revealedStepCount, loading]);

  const hasRemainingSteps = walkthroughSteps.length > 0 && revealedStepCount < walkthroughSteps.length;
  const visibleSteps = walkthroughSteps.slice(0, revealedStepCount);

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || loading) return;
    setDraft('');
    onRequestMode('followup', cleaned);
  };

  const quickChips = submitted
    ? [
        'Explain simpler!',
        selectedOptionIndex !== null ? 'Why not my pick?' : 'Show a tiny example',
        'How to check next time?',
      ]
    : ['Explain simpler!', 'Show a tiny example', 'What should I draw?'];

  return (
    <div
      role="region"
      aria-label="Sparky Study Bot Hint Coach"
      className="flex flex-col h-full min-h-0 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm animate-settle"
    >
      {/* Header with Sparky Portrait */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-sky-50 via-white to-indigo-50/70 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <SparkyAvatar
              mood={loading ? 'thinking' : mood}
              sizeClass="w-14 h-14"
              alt={`Sparky bot looking ${mood}`}
              animated
            />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900 leading-tight truncate">
              Sparky · Study Bot
            </h2>
            <p className="text-xs font-medium text-sky-700 truncate mt-0.5">
              {loading ? 'Sparky is building an answer...' : MOOD_STATUS[mood]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSpeakLatest}
            disabled={messages.length === 0 && visibleSteps.length === 0}
            aria-label={isSpeaking ? 'Stop reading Sparky reply' : 'Read Sparky reply aloud'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-sky-300 text-xs font-semibold text-slate-700 hover:text-sky-800 disabled:opacity-40 transition-colors whitespace-nowrap"
          >
            {isSpeaking ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-sky-700" />
                Stop
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                Listen
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Back to scratchpad"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            Scratchpad
          </button>
        </div>
      </div>

      {/* 4-Rung Progressive Hint Ladder */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2 shrink-0">
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            disabled={loading}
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
            disabled={loading}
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
            disabled={loading}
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
            disabled={loading}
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

        <p className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
          <span>
            {maxRungUsed === 0
              ? 'No hints used yet — solving solo counts toward Independent Mastery!'
              : `Hint rung ${maxRungUsed}/4 used — still earns XP! Try the next one solo.`}
          </span>
        </p>
      </div>

      {/* Scrollable Chat & Step-by-Step Walkthrough */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3 bg-[#f8fafd]">
        {messages.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center text-center py-6 px-4">
            <SparkyAvatar mood="idle" sizeClass="w-24 h-24" alt="Sparky waving hello" animated />
            <p className="font-display text-base font-bold text-slate-900 mt-3">
              Stuck? I can help brick by brick!
            </p>
            <p className="text-xs text-slate-600 mt-1 max-w-[34ch] leading-relaxed">
              Tap <strong>1. Clue</strong> for a tiny nudge, <strong>2. First Step</strong> to start on your scratchpad, or <strong>3. Explain It</strong> for the full walkthrough.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-end gap-2.5 animate-settle ${
              msg.role === 'kid' ? 'justify-end' : 'justify-start'
            }`}
          >
            {msg.role === 'sparky' && (
              <SparkyAvatar
                mood={msg.mood ?? mood}
                sizeClass="w-8 h-8"
                alt="Sparky"
              />
            )}
            <div
              className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                msg.role === 'kid'
                  ? 'bg-slate-900 text-white rounded-br-sm'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
              }`}
            >
              {msg.label && msg.role === 'sparky' && (
                <p className="text-[11px] font-bold text-sky-700 mb-0.5">{msg.label}</p>
              )}
              <p className="whitespace-pre-line">{msg.text}</p>
            </div>
          </div>
        ))}

        {/* Progressive Brick-by-Brick Solution Walkthrough */}
        {visibleSteps.length > 0 && (
          <div className="space-y-2 pt-1">
            {visibleSteps.map((stepText, idx) => {
              const isFinalStep =
                idx === walkthroughSteps.length - 1 && !hasRemainingSteps;
              return (
                <div
                  key={`step-${idx}`}
                  className={`p-3 rounded-xl border flex items-start gap-2.5 animate-settle ${
                    isFinalStep
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-white border-sky-200 text-slate-800'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-md text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      isFinalStep
                        ? 'bg-emerald-600 text-white'
                        : 'bg-sky-600 text-white'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <p className="text-sm leading-relaxed pt-0.5">{stepText}</p>
                </div>
              );
            })}

            {hasRemainingSteps && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onRevealNextStep}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  Next step ({revealedStepCount + 1} of {walkthroughSteps.length})
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {loading && (
          <div className="flex items-center gap-2.5 animate-settle">
            <SparkyAvatar mood="thinking" sizeClass="w-8 h-8" alt="Sparky thinking" />
            <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 text-xs font-medium text-slate-600 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse [animation-delay:240ms]" />
              <span>Thinking...</span>
            </div>
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Quick Follow-Up Chips + Mini Question Box */}
      <div className="px-4 py-3 bg-white border-t border-slate-200 space-y-2.5 shrink-0">
        <div className="flex flex-wrap gap-1.5">
          {quickChips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => onRequestMode('followup', chip)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-800 border border-slate-200 hover:border-sky-200 text-[11px] font-semibold text-slate-700 transition-colors whitespace-nowrap disabled:opacity-45"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask Sparky anything about this question..."
            maxLength={240}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-sky-500 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !draft.trim()}
            aria-label="Send question to Sparky"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white shrink-0 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
