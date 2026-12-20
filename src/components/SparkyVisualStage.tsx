import { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Eye,
  Leaf,
  Lightbulb,
  Pause,
  Play,
  Sparkles,
  Sun,
  Wind,
} from 'lucide-react';
import type { ChildThemeId, FractionModelSpec, QuizQuestion } from '../types';
import { STORY_PASSAGE_MAP } from '../data/englishPathway';
import { simulatePlantLab } from '../utils/learning';
import ArrayLab from './ArrayLab';

interface SparkyVisualStageProps {
  question: QuizQuestion | null;
  themeId?: ChildThemeId;
  maxRungUsed: 0 | 1 | 2 | 3 | 4;
  submitted: boolean;
  isCorrect: boolean;
  walkthroughSteps: string[];
  revealedStepCount: number;
  onRevealNextStep: () => void;
  onSpeakStep?: (text: string) => void;
}

function parseSimpleFraction(raw?: string): { n: number; d: number } | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d+)\s*\/\s*(\d+)$/);
  if (!m) return null;
  const n = Number(m[1]);
  const d = Number(m[2]);
  if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0 || d > 24) return null;
  return { n, d };
}

function extractNumbersForGraph(text: string): number[] {
  const matches = text.match(/\b\d+(?:\.\d+)?\b/g);
  if (!matches) return [];
  const nums = matches
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 10000);
  // Deduplicate keeping order, cap at 3 bars so chart stays readable for an 8-year-old
  const out: number[] = [];
  for (const n of nums) {
    if (!out.includes(n)) out.push(n);
    if (out.length === 3) break;
  }
  return out;
}

function MiniFractionBar({
  num,
  den,
  label,
  color = '#0284c7',
  revealShaded,
}: {
  num: number;
  den: number;
  label: string;
  color?: string;
  revealShaded: boolean;
}) {
  const safeDen = Math.max(2, Math.min(12, den));
  const safeNum = Math.max(0, Math.min(safeDen, num));
  const width = 260;
  const cellW = width / safeDen;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
        <span>{label}</span>
        <span className="font-mono text-slate-600 tabular-nums">
          {revealShaded ? `${safeNum}/${safeDen}` : `?/${safeDen}`}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} 36`} className="w-full h-9 overflow-visible" role="img" aria-label={label}>
        {Array.from({ length: safeDen }).map((_, i) => {
          const filled = revealShaded && i < safeNum;
          return (
            <g key={i}>
              <rect
                x={i * cellW + 1.5}
                y="3"
                width={cellW - 3}
                height="30"
                rx="5"
                fill={filled ? color : '#f1f5f9'}
                stroke={filled ? '#0f172a' : '#94a3b8'}
                strokeWidth="1.5"
                className={filled ? 'animate-sparky-bar-grow' : ''}
                style={filled ? { animationDelay: `${i * 70}ms` } : undefined}
              />
              {filled && (
                <text
                  x={i * cellW + cellW / 2}
                  y="22"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  1
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function FractionProjector({
  model,
  revealLevel,
}: {
  model: FractionModelSpec;
  revealLevel: 'structure' | 'step' | 'full';
}) {
  const showFill = revealLevel !== 'structure';
  const showFull = revealLevel === 'full';

  if (model.mode === 'circle') {
    const den = Math.max(2, Math.min(12, model.denominator));
    const shaded = model.initialShaded ?? Math.ceil(den / 2);
    const cx = 64;
    const cy = 54;
    const r = 42;
    return (
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 128 108" className="w-28 h-24 shrink-0" role="img" aria-label="Fraction circle diagram">
          {Array.from({ length: den }).map((_, i) => {
            const a0 = (i / den) * Math.PI * 2 - Math.PI / 2;
            const a1 = ((i + 1) / den) * Math.PI * 2 - Math.PI / 2;
            const x0 = cx + r * Math.cos(a0);
            const y0 = cy + r * Math.sin(a0);
            const x1 = cx + r * Math.cos(a1);
            const y1 = cy + r * Math.sin(a1);
            const large = a1 - a0 > Math.PI ? 1 : 0;
            const isFilled = showFill && i < shaded;
            return (
              <path
                key={i}
                d={`M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`}
                fill={isFilled ? '#0284c7' : '#f8fafc'}
                stroke="#334155"
                strokeWidth="1.6"
                className={isFilled ? 'transition-colors duration-300' : ''}
              />
            );
          })}
          <circle cx={cx} cy={cy} r="3" fill="#0f172a" />
        </svg>
        <div className="space-y-1.5 text-xs text-slate-700 min-w-0">
          <p className="font-bold text-slate-900">{model.label || 'Fraction Pie'}</p>
          <p>
            Whole cut into <strong>{den} equal slices</strong>.
          </p>
          <p className="text-sky-800 font-semibold">
            {showFill
              ? `Count the blue slices: ${shaded} out of ${den}.`
              : 'Count the total equal slices first!'}
          </p>
        </div>
      </div>
    );
  }

  if (model.mode === 'equivalent_strips') {
    const targetNum = Math.round((model.baseNum / model.baseDen) * model.compareDen);
    return (
      <div className="space-y-3">
        <MiniFractionBar
          num={model.baseNum}
          den={model.baseDen}
          label="Top Strip"
          color="#0284c7"
          revealShaded
        />
        <MiniFractionBar
          num={showFull ? targetNum : model.initialCompareNum ?? 0}
          den={model.compareDen}
          label="Matching Strip"
          color="#10b981"
          revealShaded={showFull || (showFill && (model.initialCompareNum ?? 0) > 0)}
        />
        <p className="text-[11px] font-medium text-slate-600">
          {showFull
            ? `Same length! ${model.baseNum}/${model.baseDen} lines up with ${targetNum}/${model.compareDen}.`
            : `Line up the edges: how many /${model.compareDen} pieces match ${model.baseNum}/${model.baseDen}?`}
        </p>
      </div>
    );
  }

  if (model.mode === 'combine') {
    const totalNum =
      model.operation === 'add'
        ? model.firstNum + model.secondNum
        : Math.max(0, model.firstNum - model.secondNum);
    return (
      <div className="space-y-2.5">
        <MiniFractionBar
          num={model.firstNum}
          den={model.denominator}
          label="First part"
          color="#0284c7"
          revealShaded
        />
        <div className="flex items-center justify-center text-xs font-bold text-slate-500">
          {model.operation === 'add' ? '＋ Add together (keep denominator same!)' : '－ Take away from first part'}
        </div>
        <MiniFractionBar
          num={model.secondNum}
          den={model.denominator}
          label="Second part"
          color={model.operation === 'add' ? '#f59e0b' : '#f43f5e'}
          revealShaded
        />
        {showFull && (
          <div className="pt-1 border-t border-slate-200">
            <MiniFractionBar
              num={totalNum}
              den={model.denominator}
              label="Combined Result"
              color="#10b981"
              revealShaded
            />
          </div>
        )}
      </div>
    );
  }

  if (model.mode === 'number_line') {
    const den = Math.max(2, Math.min(12, model.denominator));
    const xStart = 20;
    const xEnd = 248;
    const span = xEnd - xStart;
    return (
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold text-slate-700">{model.label || 'Fraction Number Line'}</p>
        <svg viewBox="0 0 268 72" className="w-full h-18" role="img" aria-label="Fraction number line">
          <line x1={xStart} y1="38" x2={xEnd} y2="38" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
          {Array.from({ length: den + 1 }).map((_, i) => {
            const x = xStart + (i / den) * span;
            return (
              <g key={i}>
                <line x1={x} y1="30" x2={x} y2="46" stroke="#334155" strokeWidth="1.8" />
                <text x={x} y="60" textAnchor="middle" fontSize="9.5" fill="#475569" fontWeight="600">
                  {i === 0 ? '0' : i === den ? '1' : `${i}/${den}`}
                </text>
              </g>
            );
          })}
          {model.markers.map((mk, idx) => {
            const x = xStart + (mk.num / den) * span;
            if (!showFill && idx > 0) return null;
            return (
              <g key={`${mk.label}-${idx}`} className="animate-settle">
                <circle cx={x} cy="22" r="7" fill={mk.color || '#0284c7'} />
                <text x={x} y="10" textAnchor="middle" fontSize="9" fontWeight="700" fill="#0f172a">
                  {mk.label}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="text-[11px] text-slate-600">
          Count the <strong>{den} equal hops</strong> between 0 and 1!
        </p>
      </div>
    );
  }

  return (
    <MiniFractionBar
      num={model.initialShaded ?? 1}
      den={model.denominator}
      label={model.label || 'Fraction Bar'}
      revealShaded={showFill}
    />
  );
}

function PlantScienceProjector({
  question,
  revealFull,
}: {
  question: QuizQuestion;
  revealFull: boolean;
}) {
  const [tab, setTab] = useState<'graph' | 'flow'>(question.plantLab ? 'graph' : 'flow');

  const control = question.plantLab?.controlConditions ?? {
    sunlight: 'bright',
    water: 'just_right',
    air: 'open',
  };
  const test = question.plantLab?.initialTestConditions ?? {
    sunlight: 'dark',
    water: 'just_right',
    air: 'open',
  };

  const simA = simulatePlantLab(control);
  const simB = simulatePlantLab(test);

  const healthPct = (h: 'healthy' | 'struggling' | 'wilting') =>
    h === 'healthy' ? 95 : h === 'struggling' ? 52 : 20;
  const levelPct = (l: 'high' | 'full' | 'low' | 'none') =>
    l === 'high' || l === 'full' ? 92 : l === 'low' ? 38 : 8;

  const metrics = [
    { label: 'Leaf Health', a: healthPct(simA.health), b: healthPct(simB.health), max: 100 },
    { label: 'O₂ Bubbles', a: levelPct(simA.oxygenLevel), b: levelPct(simB.oxygenLevel), max: 100 },
    { label: 'Sugar Food', a: levelPct(simA.sugarLevel), b: levelPct(simB.sugarLevel), max: 100 },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900">
          <Leaf className="w-3.5 h-3.5 text-emerald-600" />
          Science Visualizer
        </span>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('graph')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
              tab === 'graph' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            <BarChart3 className="w-3 h-3" />
            Bar Graph
          </button>
          <button
            type="button"
            onClick={() => setTab('flow')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
              tab === 'flow' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Sun className="w-3 h-3" />
            Leaf Flow
          </button>
        </div>
      </div>

      {tab === 'graph' ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              {question.plantLab?.controlLabel || 'Plant A (Healthy)'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
              {question.plantLab?.testLabel || 'Plant B (Test)'}
            </span>
          </div>

          <svg viewBox="0 0 280 108" className="w-full h-[108px]" role="img" aria-label="Plant comparison bar chart">
            {/* Grid lines */}
            {[20, 50, 80].map((y) => (
              <line key={y} x1="12" y1={y} x2="268" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" strokeWidth="1" />
            ))}
            <line x1="12" y1="86" x2="268" y2="86" stroke="#94a3b8" strokeWidth="1.5" />

            {metrics.map((m, idx) => {
              const gx = 32 + idx * 82;
              const hA = Math.max(4, (m.a / m.max) * 62);
              const hB = Math.max(4, ((revealFull ? m.b : Math.min(m.b, 55)) / m.max) * 62);
              return (
                <g key={m.label}>
                  <rect
                    x={gx}
                    y={86 - hA}
                    width="22"
                    height={hA}
                    rx="4"
                    fill="#10b981"
                    className="animate-sparky-bar-rise"
                    style={{ animationDelay: `${idx * 90}ms` }}
                  />
                  <text x={gx + 11} y={82 - hA} textAnchor="middle" fontSize="9" fontWeight="700" fill="#065f46">
                    {m.a}%
                  </text>
                  <rect
                    x={gx + 26}
                    y={86 - hB}
                    width="22"
                    height={hB}
                    rx="4"
                    fill="#f59e0b"
                    className="animate-sparky-bar-rise"
                    style={{ animationDelay: `${idx * 90 + 120}ms` }}
                  />
                  <text x={gx + 37} y={82 - hB} textAnchor="middle" fontSize="9" fontWeight="700" fill="#92400e">
                    {revealFull ? `${m.b}%` : '?'}
                  </text>
                  <text x={gx + 24} y="100" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
                    {m.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <div className="space-y-1.5">
          <svg viewBox="0 0 280 96" className="w-full h-24" role="img" aria-label="Photosynthesis animated flow diagram">
            {/* Inputs */}
            <g>
              <rect x="6" y="8" width="76" height="22" rx="7" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1.4" />
              <text x="44" y="22.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400e">
                Sunlight
              </text>
              <rect x="6" y="36" width="76" height="22" rx="7" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.4" />
              <text x="44" y="50.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#075985">
                Water
              </text>
              <rect x="6" y="64" width="76" height="22" rx="7" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.4" />
              <text x="44" y="78.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
                Air (CO₂)
              </text>
            </g>

            {/* Animated Flow Arrows In */}
            <path
              d="M 84 19 L 114 42 M 84 47 L 112 47 M 84 75 L 114 52"
              stroke="#0ea5e9"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              fill="none"
              className="animate-sparky-dash"
            />

            {/* Leaf Factory Center */}
            <g>
              <rect x="114" y="26" width="60" height="44" rx="14" fill="#10b981" stroke="#065f46" strokeWidth="2" />
              <text x="144" y="45" textAnchor="middle" fontSize="10" fontWeight="800" fill="#ffffff">
                LEAF
              </text>
              <text x="144" y="58" textAnchor="middle" fontSize="8" fontWeight="600" fill="#d1fae5">
                Factory
              </text>
            </g>

            {/* Animated Flow Arrows Out */}
            <path
              d="M 176 42 L 200 30 M 176 52 L 200 66"
              stroke="#10b981"
              strokeWidth="2.2"
              strokeDasharray="5 4"
              fill="none"
              className="animate-sparky-dash"
            />

            {/* Outputs */}
            <rect x="202" y="18" width="72" height="24" rx="7" fill="#dcfce7" stroke="#16a34a" strokeWidth="1.4" />
            <text x="238" y="33.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#166534">
              Sugar Food
            </text>
            <rect x="202" y="54" width="72" height="24" rx="7" fill="#ecfeff" stroke="#0891b2" strokeWidth="1.4" />
            <text x="238" y="69.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#155e75">
              O₂ Oxygen
            </text>
            {/* Rising bubbles */}
            <circle cx="268" cy="52" r="2.8" fill="#67e8f9" className="animate-sparky-bubble" />
            <circle cx="260" cy="48" r="2" fill="#22d3ee" className="animate-sparky-bubble [animation-delay:700ms]" />
          </svg>
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1"><Sun className="w-3 h-3 text-amber-500" />Light</span>
            <span className="inline-flex items-center gap-1"><Droplets className="w-3 h-3 text-sky-500" />Water</span>
            <span className="inline-flex items-center gap-1"><Wind className="w-3 h-3 text-slate-500" />Air</span>
            <span className="text-emerald-700 font-bold">→ Makes Food + Oxygen!</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SparkyVisualStage({
  question,
  themeId = 'sparky_gold',
  maxRungUsed,
  submitted,
  isCorrect,
  walkthroughSteps,
  revealedStepCount,
  onRevealNextStep,
  onSpeakStep,
}: SparkyVisualStageProps) {
  const [stepCursor, setStepCursor] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);

  // Follow newly revealed walkthrough steps automatically
  useEffect(() => {
    if (revealedStepCount > 0) {
      setStepCursor(revealedStepCount - 1);
    } else {
      setStepCursor(0);
      setAutoPlaying(false);
    }
  }, [revealedStepCount, question?.id]);

  // Animated step-by-step playback (respects prefers-reduced-motion)
  useEffect(() => {
    if (!autoPlaying) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAutoPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setStepCursor((cur) => {
        if (cur < revealedStepCount - 1) return cur + 1;
        if (revealedStepCount < walkthroughSteps.length) {
          onRevealNextStep();
          return cur;
        }
        setAutoPlaying(false);
        return cur;
      });
    }, 1800);
    return () => window.clearInterval(timer);
  }, [autoPlaying, onRevealNextStep, revealedStepCount, walkthroughSteps.length]);

  const revealFull = submitted || maxRungUsed >= 4;
  const revealLevel: 'structure' | 'step' | 'full' = revealFull
    ? 'full'
    : maxRungUsed >= 2 || revealedStepCount > 0
      ? 'step'
      : 'structure';

  const passage = question?.passageId ? STORY_PASSAGE_MAP[question.passageId] : undefined;
  const evidenceSentence =
    passage && question?.evidenceSentenceIndex !== undefined
      ? passage.sentences[question.evidenceSentenceIndex]
      : undefined;

  const visibleSteps = walkthroughSteps.slice(0, revealedStepCount);
  const activeStepText = visibleSteps[stepCursor] ?? '';
  const hasMoreLockedSteps = walkthroughSteps.length > revealedStepCount;

  // Render the richest subject-appropriate visual diagram / graph / illustration
  const renderVisual = () => {
    if (!question) {
      return (
        <div className="flex flex-col items-center justify-center py-6 text-center space-y-2">
          <Sparkles className="w-8 h-8 text-amber-500" />
          <p className="text-xs font-bold text-slate-800">Visual Board Ready</p>
          <p className="text-[11px] text-slate-600 max-w-[26ch]">
            Start a question and I will project animated graphs, diagrams, and story clues right here!
          </p>
        </div>
      );
    }

    // 1. Fraction lab model
    if (question.fractionModel) {
      return <FractionProjector model={question.fractionModel} revealLevel={revealLevel} />;
    }

    // 1b. Animated Multiplication Array / Equal Groups / Fair Sharing Projector
    if (question.arrayModel) {
      const animCount =
        revealFull
          ? null
          : question.arrayModel.mode === 'array'
            ? Math.min(question.arrayModel.rows, Math.max(1, stepCursor + 1 + (maxRungUsed >= 2 ? 1 : 0)))
            : question.arrayModel.mode === 'groups'
              ? Math.min(question.arrayModel.groups, Math.max(1, stepCursor + 1 + (maxRungUsed >= 2 ? 1 : 0)))
              : Math.min(
                  Math.floor(question.arrayModel.total / question.arrayModel.groups),
                  stepCursor + (maxRungUsed >= 2 ? 1 : 0)
                );
      return (
        <ArrayLab
          spec={question.arrayModel}
          themeId={themeId}
          interactive={false}
          compact
          highlightCount={animCount}
        />
      );
    }

    // 2. Compare fractions visual
    if (question.answerMode === 'compare' && question.compareValues) {
      const f1 = parseSimpleFraction(question.compareValues[0]);
      const f2 = parseSimpleFraction(question.compareValues[1]);
      if (f1 && f2) {
        return (
          <div className="space-y-2.5">
            <MiniFractionBar
              num={f1.n}
              den={f1.d}
              label={`Left: ${question.compareValues[0]}`}
              color="#0284c7"
              revealShaded={revealLevel !== 'structure'}
            />
            <MiniFractionBar
              num={f2.n}
              den={f2.d}
              label={`Right: ${question.compareValues[1]}`}
              color="#f59e0b"
              revealShaded={revealLevel !== 'structure'}
            />
            <p className="text-[11px] font-medium text-slate-600">
              {revealFull
                ? 'Compare the colored lengths side by side!'
                : 'Same-size whole bar makes comparing super easy.'}
            </p>
          </div>
        );
      }
    }

    // 3. Built-in question visual specs (fraction_bar, rectangle, analog_clock, place_value)
    if (question.visual?.type === 'fraction_bar') {
      return (
        <MiniFractionBar
          num={question.visual.numerator}
          den={question.visual.denominator}
          label={question.visual.label || 'Fraction Picture'}
          revealShaded={revealLevel !== 'structure'}
        />
      );
    }

    if (question.visual?.type === 'rectangle') {
      const { length, width, unit, label } = question.visual;
      const perim = 2 * (length + width);
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
            <span>{label || 'Animated Shape Walk'}</span>
            <span className="font-mono text-sky-800">
              {revealFull ? `P = ${perim} ${unit}` : `Sides: ${length}, ${width}`}
            </span>
          </div>
          <svg viewBox="0 0 260 92" className="w-full h-24" role="img" aria-label="Animated perimeter rectangle">
            <rect x="64" y="20" width="132" height="52" rx="4" fill="#e0f2fe" stroke="#94a3b8" strokeWidth="1.5" />
            <rect
              x="64"
              y="20"
              width="132"
              height="52"
              rx="4"
              fill="none"
              stroke="#0284c7"
              strokeWidth="3.5"
              className="animate-sparky-perimeter"
            />
            <text x="130" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0f172a">
              {length} {unit}
            </text>
            <text x="130" y="86" textAnchor="middle" fontSize="10" fontWeight="700" fill={revealLevel !== 'structure' ? '#0284c7' : '#64748b'}>
              {revealLevel !== 'structure' ? `${length} ${unit}` : '?'}
            </text>
            <text x="56" y="50" textAnchor="end" fontSize="10" fontWeight="700" fill={revealLevel !== 'structure' ? '#0284c7' : '#64748b'}>
              {revealLevel !== 'structure' ? `${width} ${unit}` : '?'}
            </text>
            <text x="204" y="50" textAnchor="start" fontSize="10" fontWeight="700" fill="#0f172a">
              {width} {unit}
            </text>
            <text x="130" y="50" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0369a1">
              {revealFull ? `${length}+${width}+${length}+${width}` : 'Walk all 4 sides'}
            </text>
          </svg>
        </div>
      );
    }

    if (question.visual?.type === 'analog_clock') {
      const { hour, minute, label } = question.visual;
      const minAngle = (minute / 60) * 360 - 90;
      const hrAngle = (((hour % 12) + minute / 60) / 12) * 360 - 90;
      const cx = 64;
      const cy = 54;
      const rad = (deg: number) => (deg * Math.PI) / 180;
      return (
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 128 108" className="w-28 h-24 shrink-0" role="img" aria-label="Animated clock face">
            <circle cx={cx} cy={cy} r="44" fill="#ffffff" stroke="#0f172a" strokeWidth="2.8" />
            {[12, 3, 6, 9].map((n, i) => {
              const a = rad(i * 90 - 90);
              return (
                <text
                  key={n}
                  x={cx + 32 * Math.cos(a)}
                  y={cy + 32 * Math.sin(a) + 3.5}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#334155"
                >
                  {n}
                </text>
              );
            })}
            <line
              x1={cx}
              y1={cy}
              x2={cx + 21 * Math.cos(rad(hrAngle))}
              y2={cy + 21 * Math.sin(rad(hrAngle))}
              stroke="#0f172a"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            <line
              x1={cx}
              y1={cy}
              x2={cx + 31 * Math.cos(rad(minAngle))}
              y2={cy + 31 * Math.sin(rad(minAngle))}
              stroke="#0284c7"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="3.2" fill="#f59e0b" />
          </svg>
          <div className="text-xs text-slate-700 space-y-1">
            <p className="font-bold text-slate-900">{label || 'Clock Skip-Counter'}</p>
            <p>Short hand = <strong>Hour</strong></p>
            <p>Long blue hand = <strong>Minutes (×5)</strong></p>
          </div>
        </div>
      );
    }

    if (question.visual?.type === 'place_value') {
      const cols = [
        { k: 'Th', v: question.visual.thousands, c: '#7c3aed' },
        { k: 'H', v: question.visual.hundreds, c: '#0284c7' },
        { k: 'T', v: question.visual.tens, c: '#10b981' },
        { k: 'O', v: question.visual.ones, c: '#f59e0b' },
      ];
      return (
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-slate-700">Place-Value Column Chart</p>
          <svg viewBox="0 0 260 98" className="w-full h-24" role="img" aria-label="Place value bar chart">
            <line x1="16" y1="80" x2="244" y2="80" stroke="#94a3b8" strokeWidth="1.5" />
            {cols.map((col, i) => {
              const h = Math.max(4, (col.v / 9) * 58);
              const x = 32 + i * 54;
              return (
                <g key={col.k}>
                  <rect
                    x={x}
                    y={80 - h}
                    width="34"
                    height={h}
                    rx="5"
                    fill={col.c}
                    className="animate-sparky-bar-rise"
                    style={{ animationDelay: `${i * 80}ms` }}
                  />
                  <text x={x + 17} y={76 - h} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0f172a">
                    {col.v}
                  </text>
                  <text x={x + 17} y="94" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
                    {col.k}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      );
    }

    // 4. English Story Illustration + Reading Radar / Writing Rubric Bars
    if (passage) {
      return (
        <div className="space-y-2.5">
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/9]">
            <img
              src={passage.illustration}
              alt={passage.altText}
              loading="lazy"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-900/75 via-slate-900/35 to-transparent px-3 py-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white truncate">
                <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                {passage.title}
              </span>
              <span className="text-[10px] font-semibold text-amber-100 whitespace-nowrap shrink-0">
                {passage.setting}
              </span>
            </div>
          </div>

          {question.rubric ? (
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-800">3-Star Writing Meter</p>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: '1. Idea', color: 'bg-sky-500' },
                  { label: '2. Clue', color: 'bg-indigo-500' },
                  { label: '3. Sentence', color: 'bg-emerald-500' },
                ].map((bar, idx) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${bar.color} animate-sparky-bar-grow`}
                        style={{ animationDelay: `${idx * 140}ms` }}
                      />
                    </div>
                    <p className="text-[10px] font-bold text-slate-600 text-center">{bar.label}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : revealFull && evidenceSentence ? (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2 animate-settle">
              <Eye className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-amber-900">Story Clue Spotlight</p>
                <p className="italic mt-0.5">“{evidenceSentence}”</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-slate-600 px-1">
              <span className="px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800">1. Read clue</span>
              <span aria-hidden="true">→</span>
              <span className={`px-2 py-1 rounded-lg border ${maxRungUsed >= 2 ? 'bg-indigo-50 border-indigo-200 text-indigo-800' : 'bg-slate-50 border-slate-200'}`}>
                2. Connect
              </span>
              <span aria-hidden="true">→</span>
              <span className={`px-2 py-1 rounded-lg border ${revealFull ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-200'}`}>
                3. Prove it
              </span>
            </div>
          )}
        </div>
      );
    }

    // 5. Science Plant Lab Graph & Photosynthesis Flow
    if (question.plantLab || question.evidenceRows || question.subject === 'evs') {
      return <PlantScienceProjector question={question} revealFull={revealFull} />;
    }

    // 6. General Math Bar Graph (when question has 2-3 clear numbers)
    const nums = extractNumbersForGraph(question.question);
    if (question.subject === 'math' && nums.length >= 2) {
      const maxVal = Math.max(...nums, 1);
      const colors = ['#0284c7', '#f59e0b', '#10b981'];
      return (
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
            <BarChart3 className="w-3.5 h-3.5 text-sky-600" />
            Number Comparison Bar Model
          </p>
          <div className="space-y-2">
            {nums.map((n, i) => {
              const pct = Math.max(12, Math.round((n / maxVal) * 100));
              return (
                <div key={`${n}-${i}`} className="flex items-center gap-2">
                  <span className="w-11 text-right font-mono text-xs font-bold text-slate-800 tabular-nums shrink-0">
                    {n}
                  </span>
                  <div className="flex-1 h-6 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden p-0.5">
                    <div
                      className="h-full rounded-md animate-sparky-bar-grow"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: colors[i % colors.length],
                        animationDelay: `${i * 110}ms`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-[10px] font-medium text-slate-600">
            Compare the bar sizes: are we combining them, taking away, or making equal groups?
          </p>
        </div>
      );
    }

    // 7. Universal Strategy / Option Visual Board (zero spoilers until Rung 4 / submitted)
    return (
      <div className="space-y-2">
        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
          <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
          Clue Map
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {question.options.slice(0, 4).map((opt, idx) => {
            const isAnswer = idx === question.correctIndex;
            const highlight = revealFull && isAnswer;
            return (
              <div
                key={`${idx}-${opt.slice(0, 12)}`}
                className={`p-2 rounded-xl border text-[11px] flex items-center gap-2 transition-colors ${
                  highlight
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
                    : revealFull
                      ? 'bg-slate-50 border-slate-200 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    highlight ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span className="truncate">{opt}</span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 pt-0.5">
          <span>
            {revealFull
              ? isCorrect
                ? 'Awesome! Check why that tile matched.'
                : 'Spot the highlighted green tile!'
              : 'Tap 1. Nudge or 2. Clue to unlock visual hints.'}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Main Holo-Projector Visual Frame */}
      <div className="rounded-2xl bg-gradient-to-b from-slate-50 via-white to-sky-50/40 border-2 border-slate-200/90 p-3.5 shadow-inner relative overflow-hidden">
        <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-slate-200/80">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-800">
            <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
            Sparky Visual Board
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {revealFull
              ? 'Full picture'
              : maxRungUsed > 0
                ? `Clue ${maxRungUsed}/4`
                : 'Ready'}
          </span>
        </div>
        {renderVisual()}
      </div>

      {/* Animated Step-by-Step Slide Card (when Walkthrough unlocked) */}
      {visibleSteps.length > 0 && (
        <div className="rounded-2xl bg-white border border-sky-200 p-3.5 space-y-2.5 shadow-xs animate-settle">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-900">
              <span className="w-5 h-5 rounded-md bg-sky-600 text-white text-[10px] flex items-center justify-center tabular-nums">
                {stepCursor + 1}
              </span>
              Step {stepCursor + 1} of {walkthroughSteps.length}
            </span>
            <div className="flex items-center gap-1">
              {walkthroughSteps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={idx >= revealedStepCount}
                  onClick={() => setStepCursor(idx)}
                  aria-label={`Show step ${idx + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    idx === stepCursor
                      ? 'w-5 bg-sky-600'
                      : idx < revealedStepCount
                        ? 'w-2 bg-sky-300 hover:bg-sky-400'
                        : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-800 font-medium min-h-[38px]">
            {activeStepText}
          </p>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={stepCursor === 0}
                onClick={() => setStepCursor((c) => Math.max(0, c - 1))}
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-35 text-[11px] font-semibold text-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              {onSpeakStep && (
                <button
                  type="button"
                  onClick={() => onSpeakStep(activeStepText)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800"
                >
                  <Play className="w-3 h-3" />
                  Say
                </button>
              )}
              {walkthroughSteps.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (!autoPlaying && stepCursor >= walkthroughSteps.length - 1) {
                      setStepCursor(0);
                    }
                    setAutoPlaying((v) => !v);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold ${
                    autoPlaying
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {autoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {autoPlaying ? 'Pause' : 'Animate'}
                </button>
              )}
            </div>

            {stepCursor < revealedStepCount - 1 ? (
              <button
                type="button"
                onClick={() => setStepCursor((c) => Math.min(revealedStepCount - 1, c + 1))}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : hasMoreLockedSteps ? (
              <button
                type="button"
                onClick={onRevealNextStep}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
              >
                Reveal step {revealedStepCount + 1}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[10px] font-bold text-emerald-700">All steps shown!</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
