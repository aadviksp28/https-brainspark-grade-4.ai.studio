import { useState } from 'react';
import { BookOpen, CheckCircle2, Info } from 'lucide-react';
import type { StoryPassage } from '../types';

const CIRCLED_NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

interface StoryPassageCardProps {
  passage: StoryPassage;
  selectable?: boolean;
  selectedIndex?: number | null;
  highlightIndex?: number | null;
  correctIndex?: number | null;
  submitted?: boolean;
  onSelectSentence?: (index: number) => void;
  compact?: boolean;
}

export default function StoryPassageCard({
  passage,
  selectable = false,
  selectedIndex = null,
  highlightIndex = null,
  correctIndex = null,
  submitted = false,
  onSelectSentence,
  compact = false,
}: StoryPassageCardProps) {
  const [showGlossary, setShowGlossary] = useState(false);
  const glossaryEntries = passage.glossary ? Object.entries(passage.glossary) : [];

  return (
    <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50/70 overflow-hidden">
      <div className={`relative w-full overflow-hidden bg-slate-100 ${compact ? 'h-36' : 'h-44 sm:h-48'}`}>
        <img
          src={passage.illustration}
          alt={passage.altText}
          loading="lazy"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/75 via-slate-950/35 to-transparent px-4 py-2.5 flex items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-200 flex items-center gap-1">
              <BookOpen className="w-3 h-3" />
              {passage.setting}
            </p>
            <h3 className="font-display text-base font-bold text-white leading-tight">
              {passage.title}
            </h3>
          </div>
          <span className="text-[11px] font-mono font-semibold text-white/90 bg-slate-900/55 px-2 py-0.5 rounded">
            {passage.wordCount} words
          </span>
        </div>
      </div>

      <div className="p-4 space-y-2.5">
        {selectable && !submitted && (
          <p className="text-xs font-semibold text-violet-800">
            Click or press Enter on the sentence that gives proof:
          </p>
        )}

        <div className="space-y-1.5 max-w-[64ch]">
          {passage.sentences.map((sentence, idx) => {
            const num = CIRCLED_NUMS[idx] ?? `${idx + 1}.`;
            const isSelected = selectedIndex === idx;
            const isLessonHighlight = highlightIndex === idx;
            const isCorrectTarget = submitted && correctIndex === idx;
            const isWrongPick = submitted && isSelected && correctIndex !== null && idx !== correctIndex;

            if (selectable) {
              let cls =
                'bg-white border-slate-200 text-slate-800 hover:border-violet-400 hover:bg-violet-50/40';
              if (isCorrectTarget) {
                cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-500';
              } else if (isWrongPick) {
                cls = 'bg-rose-50 border-rose-500 text-rose-950';
              } else if (isSelected) {
                cls = 'bg-violet-50 border-violet-600 text-violet-950 ring-1 ring-violet-600';
              }
              return (
                <button
                  key={`${passage.id}-s-${idx}`}
                  type="button"
                  disabled={submitted}
                  aria-pressed={isSelected}
                  onClick={() => onSelectSentence?.(idx)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-[15px] leading-relaxed transition-colors flex items-start gap-2.5 ${cls}`}
                >
                  <span className="font-mono text-xs font-bold text-slate-500 mt-1 shrink-0">
                    {num}
                  </span>
                  <span className="flex-1">{sentence}</span>
                  {isCorrectTarget && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  )}
                </button>
              );
            }

            return (
              <p
                key={`${passage.id}-s-${idx}`}
                className={`text-[15.5px] leading-relaxed px-2 py-1 rounded-lg flex items-start gap-2 ${
                  isLessonHighlight
                    ? 'bg-amber-100/80 border border-amber-300 text-slate-950 font-medium'
                    : 'text-slate-800'
                }`}
              >
                <span className="font-mono text-xs font-bold text-slate-400 mt-1 shrink-0">
                  {num}
                </span>
                <span>{sentence}</span>
              </p>
            );
          })}
        </div>

        {glossaryEntries.length > 0 && (
          <div className="pt-2 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => setShowGlossary((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <Info className="w-3.5 h-3.5 text-violet-600" />
              {showGlossary ? 'Hide Word Box' : `Word Box (${glossaryEntries.length} helper words)`}
            </button>
            {showGlossary && (
              <dl className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                {glossaryEntries.map(([word, meaning]) => (
                  <div
                    key={word}
                    className="p-2 rounded-lg bg-white border border-slate-200"
                  >
                    <dt className="font-bold text-violet-900">{word}</dt>
                    <dd className="text-slate-600 mt-0.5">{meaning}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
