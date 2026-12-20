import { useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Play } from 'lucide-react';
import type { ChildThemeId, PathwayNode } from '../types';
import { STORY_PASSAGE_MAP } from '../data/englishPathway';
import ArrayLab from './ArrayLab';
import FractionLab from './FractionLab';
import PlantLab from './PlantLab';
import StoryPassageCard from './StoryPassageCard';

interface ConceptLessonCardProps {
  node: PathwayNode;
  themeId?: ChildThemeId;
  onCompleteLesson: () => void;
  onSkipToPractice: () => void;
}

const STAGE_LABEL = {
  concrete: '1 · Real-Life Story',
  pictorial: '2 · Try the Model',
  abstract: '3 · Golden Rule',
};

export default function ConceptLessonCard({
  node,
  themeId = 'sparky_gold',
  onCompleteLesson,
  onSkipToPractice,
}: ConceptLessonCardProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [checkChoice, setCheckChoice] = useState<number | null>(null);
  const [checkSubmitted, setCheckSubmitted] = useState(false);

  const totalSlides = node.lessonSlides.length + 1; // +1 for Guided Check
  const onGuidedCheck = slideIdx === node.lessonSlides.length;
  const slide = !onGuidedCheck ? node.lessonSlides[slideIdx] : null;
  const checkCorrect = checkChoice === node.guidedCheck.correctIndex;

  return (
    <div className="flex flex-col flex-1 min-h-0 justify-between animate-settle">
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {/* Top lesson progress */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700">
            <BookOpen className="w-4 h-4" />
            <span>
              {node.code} Concept Lesson · Step {slideIdx + 1} of {totalSlides}
            </span>
          </div>
          <button
            type="button"
            onClick={onSkipToPractice}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-2"
          >
            Skip to practice
          </button>
        </div>

        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${Math.round(((slideIdx + 1) / totalSlides) * 100)}%` }}
          />
        </div>

        <div className="mb-4 pb-3 border-b border-slate-100">
          <h1 className="font-display text-2xl font-bold text-slate-900 leading-snug">
            {node.code}: {node.title}
          </h1>
          <p className="text-xs text-slate-500 mt-1">{node.cbseGoal}</p>
        </div>

        {!onGuidedCheck && slide ? (
          <div className="space-y-4 animate-settle" key={`slide-${node.id}-${slide.step}`}>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {STAGE_LABEL[slide.kind]}
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900">{slide.title}</h2>
            <p className="text-base text-slate-700 leading-relaxed max-w-[60ch]">{slide.body}</p>

            {slide.exampleCaption && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-sm font-medium text-amber-950">
                {slide.exampleCaption}
              </div>
            )}

            {slide.model && <FractionLab spec={slide.model} interactive />}

            {slide.arrayModel && (
              <ArrayLab spec={slide.arrayModel} themeId={themeId} interactive />
            )}

            {slide.passageId && STORY_PASSAGE_MAP[slide.passageId] && (
              <StoryPassageCard
                passage={STORY_PASSAGE_MAP[slide.passageId]}
                highlightIndex={slide.highlightSentenceIdx ?? null}
              />
            )}

            {slide.plantLabPreview && (
              <PlantLab scenario={slide.plantLabPreview} interactive previewOnly />
            )}

            {slide.ruleHighlight && (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 font-mono text-sm font-bold text-blue-950 text-center">
                {slide.ruleHighlight}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 animate-settle">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              4 · Try One Together
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 leading-snug">
              {node.guidedCheck.prompt}
            </h2>

            <div className="grid grid-cols-1 gap-2.5">
              {node.guidedCheck.options.map((opt, idx) => {
                const picked = checkChoice === idx;
                const isRight = idx === node.guidedCheck.correctIndex;
                let cls =
                  'bg-slate-50 border-slate-200 hover:border-blue-400 text-slate-900';
                if (!checkSubmitted && picked) {
                  cls = 'bg-blue-50 border-blue-600 text-blue-950 ring-1 ring-blue-600';
                } else if (checkSubmitted && isRight) {
                  cls = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                } else if (checkSubmitted && picked && !isRight) {
                  cls = 'bg-rose-50 border-rose-500 text-rose-950';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={checkSubmitted && checkCorrect}
                    onClick={() => {
                      setCheckChoice(idx);
                      setCheckSubmitted(false);
                    }}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-base font-medium transition-colors flex items-center gap-3 ${cls}`}
                  >
                    <span className="keycap w-7 h-7 rounded-md bg-white border border-slate-300 flex items-center justify-center text-xs font-bold text-slate-700 shrink-0">
                      {idx + 1}
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {checkSubmitted && (
              <div
                className={`p-3.5 rounded-xl border text-sm font-medium flex items-start gap-2.5 ${
                  checkCorrect
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                {checkCorrect && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <span>
                  {checkCorrect
                    ? `Nice! ${node.guidedCheck.feedback}`
                    : `Almost! Try looking once more — ${node.guidedCheck.feedback}`}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lesson navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 mt-4">
        <button
          type="button"
          disabled={slideIdx === 0}
          onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        {!onGuidedCheck ? (
          <button
            type="button"
            onClick={() => setSlideIdx((i) => i + 1)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Next Step
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : !checkSubmitted || !checkCorrect ? (
          <button
            type="button"
            disabled={checkChoice === null}
            onClick={() => setCheckSubmitted(true)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Check Warm-Up
          </button>
        ) : (
          <button
            type="button"
            onClick={onCompleteLesson}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4" />
            Start Independent Practice
          </button>
        )}
      </div>
    </div>
  );
}
