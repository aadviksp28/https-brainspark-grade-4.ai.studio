import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Leaf,
  Sparkles,
} from 'lucide-react';
import type { ChildProfile, RubricCheckResult } from '../types';
import {
  GARDEN_MATH_PART_A,
  GARDEN_MATH_PART_B,
  GARDEN_PLANT_LAB,
  GARDEN_REFLECTION_RUBRIC,
  GARDEN_READING_CHECK,
  GARDEN_STORY_PASSAGE,
} from '../data/gardenProject';
import { evaluateRubricWrite } from '../utils/learning';
import { getThemeFlavor } from '../utils/themeFlavor';
import StoryPassageCard from './StoryPassageCard';
import ArrayLab from './ArrayLab';
import PlantLab from './PlantLab';
import { SparkyRobot } from './SparkyRobot';

interface MiniProjectViewProps {
  childProfile?: ChildProfile;
  alreadyCompleted?: boolean;
  onCompleteProject: (reflection: string, rubricScore: 0 | 1 | 2 | 3) => void;
  onBackHome: () => void;
}

const STEPS = [
  { id: 0, label: 'Read', icon: BookOpen },
  { id: 1, label: 'Math', icon: Calculator },
  { id: 2, label: 'Science', icon: Leaf },
] as const;

export default function MiniProjectView({
  childProfile,
  alreadyCompleted = false,
  onCompleteProject,
  onBackHome,
}: MiniProjectViewProps) {
  const flavor = getThemeFlavor(childProfile);
  const kidName = childProfile?.childName?.trim() || '';

  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [done, setDone] = useState(false);

  // Step 1: Reading
  const [selectedSentence, setSelectedSentence] = useState<number | null>(null);
  const [readingChecked, setReadingChecked] = useState(false);
  const readingOk = selectedSentence === GARDEN_READING_CHECK.evidenceSentenceIndex;

  // Step 2: Math (array multiply + equal sharing divide)
  const [mathA, setMathA] = useState<number | null>(null);
  const [mathB, setMathB] = useState<number | null>(null);
  const [mathChecked, setMathChecked] = useState(false);
  const mathAOk = mathA === GARDEN_MATH_PART_A.correctIndex;
  const mathBOk = mathB === GARDEN_MATH_PART_B.correctIndex;
  const mathOk = mathAOk && mathBOk;

  // Step 3: Science + 1-sentence reflection
  const [labPred, setLabPred] = useState<number | null>(null);
  const [labDone, setLabDone] = useState(false);
  const [reflection, setReflection] = useState('');
  const [rubricEval, setRubricEval] = useState<RubricCheckResult | null>(null);

  const handleFinishProject = () => {
    const result = evaluateRubricWrite(reflection, GARDEN_REFLECTION_RUBRIC);
    setRubricEval(result);
    if (result.score >= 1 && labPred !== null) {
      setDone(true);
      onCompleteProject(reflection.trim(), result.score);
    }
  };

  if (done) {
    return (
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 sm:p-10 text-center space-y-5 animate-settle">
        <div className="flex justify-center">
          <SparkyRobot
            mood="celebrate"
            themeId={childProfile?.themeId}
            size="lg"
            energyLevel={4}
            interactive
          />
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Project Complete · +35 XP
          </p>
          <h1 className="font-display text-3xl font-bold text-slate-900">
            Amazing work{kidName ? `, ${kidName}` : ''}!
          </h1>
          <p className="text-sm text-slate-600 max-w-[46ch] mx-auto leading-relaxed">
            You read for clues, multiplied rows and shared watering cans fairly, and checked sunlight in the Plant Lab—all in one garden plan!
          </p>
        </div>

        {rubricEval && (
          <div className="max-w-lg mx-auto text-left p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
              <span>Your Garden Note ({rubricEval.score}/3 stars)</span>
              <Sparkles className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-sm text-emerald-950 italic">“{reflection.trim()}”</p>
            <p className="text-xs text-emerald-800">{rubricEval.nextStep}</p>
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5 animate-settle">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Sunny School Garden
          </h1>
          <p className="text-xs text-slate-600">
            Short 3-step project combining Reading, Math &amp; Science · {flavor.worldLine}
            {alreadyCompleted ? ' · Completed once (replay anytime!)' : ''}
          </p>
        </div>

        {/* Clean Step Switcher */}
        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const completed =
              (s.id === 0 && readingChecked && readingOk) ||
              (s.id === 1 && mathChecked && mathOk);
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : completed
                      ? 'text-emerald-700 hover:bg-emerald-50'
                      : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {completed && !active ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Icon className="w-3.5 h-3.5" />
                )}
                {s.id + 1}. {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-violet-700">
                Step 1 of 3 · Reading Clue
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {GARDEN_READING_CHECK.prompt}
              </h2>
            </div>

            <StoryPassageCard
              passage={GARDEN_STORY_PASSAGE}
              selectable
              submitted={readingChecked && readingOk}
              selectedIndex={selectedSentence}
              correctIndex={readingChecked && readingOk ? GARDEN_READING_CHECK.evidenceSentenceIndex : null}
              onSelectSentence={(idx) => {
                setSelectedSentence(idx);
                setReadingChecked(false);
              }}
            />

            {readingChecked && (
              <p
                role="status"
                className={`text-sm font-medium p-3.5 rounded-xl border ${
                  readingOk
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}
              >
                {readingOk
                  ? `Spot on! ${GARDEN_READING_CHECK.explanation}`
                  : 'Good try! Look for the sentence that talks about checking bright sunlight first.'}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              {!(readingChecked && readingOk) ? (
                <button
                  type="button"
                  disabled={selectedSentence === null}
                  onClick={() => setReadingChecked(true)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold transition-colors"
                >
                  Check Clue
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                >
                  Next: Math Plan
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-7">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Step 2 of 3 · Multiply &amp; Share
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Plan the garden beds and watering cans
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Part A: Multiplication Array */}
              <div className="space-y-3">
                <p className="text-sm font-bold text-slate-900">{GARDEN_MATH_PART_A.prompt}</p>
                <ArrayLab
                  spec={{
                    mode: 'array',
                    rows: GARDEN_MATH_PART_A.rows,
                    cols: GARDEN_MATH_PART_A.cols,
                    itemLabel: 'saplings',
                    label: '3 rows of 4 saplings',
                  }}
                  themeId={childProfile?.themeId}
                  compact
                />
                <div className="grid grid-cols-4 gap-2">
                  {GARDEN_MATH_PART_A.options.map((opt, idx) => {
                    const picked = mathA === idx;
                    const right = mathChecked && idx === GARDEN_MATH_PART_A.correctIndex;
                    const wrong = mathChecked && picked && !right;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setMathA(idx);
                          setMathChecked(false);
                        }}
                        className={`py-2.5 rounded-xl border text-sm font-bold transition-colors ${
                          right
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : wrong
                              ? 'bg-rose-50 border-rose-500 text-rose-950'
                              : picked
                                ? 'bg-blue-50 border-blue-600 text-blue-950'
                                : 'bg-white border-slate-200 hover:border-blue-400 text-slate-900'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {mathChecked && (
                  <p className={`text-xs font-medium ${mathAOk ? 'text-emerald-700' : 'text-amber-800'}`}>
                    {mathAOk ? GARDEN_MATH_PART_A.explanation : 'Try counting all 3 rows of 4 together.'}
                  </p>
                )}
              </div>

              {/* Part B: Equal Sharing Division */}
              <div className="space-y-3">
                <p className="text-sm font-bold text-slate-900">{GARDEN_MATH_PART_B.prompt}</p>
                <ArrayLab
                  spec={{
                    mode: 'sharing',
                    total: GARDEN_MATH_PART_B.total,
                    groups: GARDEN_MATH_PART_B.groups,
                    trayLabel: 'Bed',
                    itemLabel: 'watering cans',
                    label: 'Share 12 cans into 3 beds',
                  }}
                  themeId={childProfile?.themeId}
                  compact
                />
                <div className="grid grid-cols-4 gap-2">
                  {GARDEN_MATH_PART_B.options.map((opt, idx) => {
                    const picked = mathB === idx;
                    const right = mathChecked && idx === GARDEN_MATH_PART_B.correctIndex;
                    const wrong = mathChecked && picked && !right;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setMathB(idx);
                          setMathChecked(false);
                        }}
                        className={`py-2.5 rounded-xl border text-sm font-bold transition-colors ${
                          right
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                            : wrong
                              ? 'bg-rose-50 border-rose-500 text-rose-950'
                              : picked
                                ? 'bg-blue-50 border-blue-600 text-blue-950'
                                : 'bg-white border-slate-200 hover:border-blue-400 text-slate-900'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {mathChecked && (
                  <p className={`text-xs font-medium ${mathBOk ? 'text-emerald-700' : 'text-amber-800'}`}>
                    {mathBOk ? GARDEN_MATH_PART_B.explanation : 'Use “Deal 1 Each” until the pile hits 0!'}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              {!(mathChecked && mathOk) ? (
                <button
                  type="button"
                  disabled={mathA === null || mathB === null}
                  onClick={() => setMathChecked(true)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 text-white text-sm font-semibold"
                >
                  Check Math
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                >
                  Next: Science Check
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                Step 3 of 3 · Plant Lab &amp; Garden Note
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Test sunlight and write your 1-sentence garden plan
              </h2>
            </div>

            <PlantLab
              scenario={GARDEN_PLANT_LAB}
              interactive
              predictionIndex={labPred}
              simulationDone={labDone}
              onSelectPrediction={(idx) => setLabPred(idx)}
              onSimulationComplete={() => setLabDone(true)}
            />

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <label htmlFor="garden-reflection" className="block text-sm font-bold text-slate-900">
                Write 1 neat sentence explaining your garden bed choice:
              </label>
              <textarea
                id="garden-reflection"
                rows={2}
                value={reflection}
                onChange={(e) => {
                  setReflection(e.target.value);
                  setRubricEval(null);
                }}
                placeholder="Example: I will pick the sunny bed with 3 rows of 4 plants and give equal water."
                className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-300 focus:bg-white focus:border-emerald-600 text-sm text-slate-900 focus:outline-none"
              />
              {rubricEval && !done && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                  <p className="font-bold">{rubricEval.headline}</p>
                  <p>{rubricEval.nextStep}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                type="button"
                disabled={labPred === null || reflection.trim().split(/\s+/).filter(Boolean).length < 4}
                onClick={handleFinishProject}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-semibold"
              >
                Complete Project (+35 XP)
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
