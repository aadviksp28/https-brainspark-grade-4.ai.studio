import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Lock,
  Play,
  RotateCcw,
  Sun,
  Wind,
} from 'lucide-react';
import type {
  AirLevel,
  PlantCondition,
  PlantLabScenario,
  SunlightLevel,
  WaterLevel,
} from '../types';
import { simulatePlantLab } from '../utils/learning';

interface PlantLabProps {
  scenario: PlantLabScenario;
  interactive?: boolean;
  previewOnly?: boolean;
  predictionIndex?: number | null;
  simulationDone?: boolean;
  disabled?: boolean;
  onSelectPrediction?: (idx: number) => void;
  onSimulationComplete?: (testConditions: PlantCondition) => void;
}

const SUN_OPTIONS: Array<{ value: SunlightLevel; label: string }> = [
  { value: 'bright', label: 'Bright' },
  { value: 'shaded', label: 'Shaded' },
  { value: 'dark', label: 'Dark' },
];
const WATER_OPTIONS: Array<{ value: WaterLevel; label: string }> = [
  { value: 'dry', label: 'Dry' },
  { value: 'just_right', label: 'Just Right' },
  { value: 'waterlogged', label: 'Too Much' },
];
const AIR_OPTIONS: Array<{ value: AirLevel; label: string }> = [
  { value: 'open', label: 'Open Air' },
  { value: 'sealed', label: 'Sealed Box' },
];

function PlantSvg({
  label,
  cond,
  day,
}: {
  label: string;
  cond: PlantCondition;
  day: number;
}) {
  const outcome = simulatePlantLab(cond);
  const progress = Math.min(1, day / 5);
  const leafFill = progress >= 0.4 ? outcome.leafColor : '#22C55E';
  const tilt = outcome.stemDroop && progress >= 0.4 ? 14 : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col items-center">
      <div className="w-full flex items-center justify-between gap-2 mb-1">
        <span className="text-[11px] font-bold text-slate-800 truncate">{label}</span>
        <span className="text-[10px] font-mono font-semibold text-slate-500">Day {day}/5</span>
      </div>

      <svg
        viewBox="0 0 180 140"
        className="w-full max-w-[190px] h-[126px]"
        role="img"
        aria-label={`${label} on day ${day}: ${outcome.statusTag}`}
      >
        {/* Background light wash */}
        <rect
          x="2"
          y="2"
          width="176"
          height="136"
          rx="10"
          fill={
            cond.sunlight === 'dark'
              ? '#1E293B'
              : cond.sunlight === 'shaded'
                ? '#E2E8F0'
                : '#F0F9FF'
          }
        />

        {/* Sun rays */}
        {cond.sunlight === 'bright' && (
          <g>
            <circle cx="28" cy="24" r="11" fill="#FBBF24" />
            <line x1="42" y1="30" x2="64" y2="48" stroke="#F59E0B" strokeWidth="2" strokeDasharray="3 3" />
            <line x1="44" y1="22" x2="72" y2="30" stroke="#F59E0B" strokeWidth="2" strokeDasharray="3 3" />
          </g>
        )}
        {cond.sunlight === 'shaded' && (
          <g>
            <circle cx="28" cy="24" r="9" fill="#FCD34D" opacity="0.7" />
            <ellipse cx="38" cy="29" rx="14" ry="7" fill="#94A3B8" opacity="0.85" />
          </g>
        )}
        {cond.sunlight === 'dark' && (
          <text x="16" y="24" fontSize="10" fontWeight="700" fill="#CBD5E1">
            DARK
          </text>
        )}

        {/* Sealed box outline */}
        {cond.air === 'sealed' && (
          <rect
            x="40"
            y="14"
            width="100"
            height="112"
            rx="6"
            fill="#FFFFFF"
            fillOpacity="0.16"
            stroke="#64748B"
            strokeWidth="2"
            strokeDasharray="5 3"
          />
        )}

        {/* Oxygen bubbles (only when healthy or low) */}
        {progress >= 0.4 && outcome.oxygenLevel !== 'none' && (
          <g fill="#0284C7">
            <circle cx="122" cy="40" r="3.5" opacity="0.9" />
            <text x="128" y="43" fontSize="8.5" fontWeight="700" fill={cond.sunlight === 'dark' ? '#E2E8F0' : '#0369A1'}>
              O₂
            </text>
            {outcome.oxygenLevel === 'high' && (
              <>
                <circle cx="114" cy="26" r="3" opacity="0.8" />
                <circle cx="136" cy="54" r="2.5" opacity="0.75" />
              </>
            )}
          </g>
        )}

        {/* Terracotta pot */}
        <polygon points="62,98 118,98 110,128 70,128" fill="#C2410C" />
        <rect x="57" y="92" width="66" height="8" rx="2" fill="#EA580C" />
        {/* Soil strip */}
        <rect
          x="64"
          y="96"
          width="52"
          height="5"
          rx="1"
          fill={cond.water === 'dry' ? '#A89172' : cond.water === 'waterlogged' ? '#334155' : '#573B26'}
        />

        {/* Plant stem & leaves */}
        <g transform={`rotate(${tilt} 90 94)`}>
          <path
            d="M90 94 L90 50"
            stroke={leafFill}
            strokeWidth="5"
            strokeLinecap="round"
          />
          {outcome.waterFlow && progress >= 0.2 && (
            <g fill="#0EA5E9">
              <circle cx="90" cy={84 - progress * 8} r="2" />
              <circle cx="90" cy={70 - progress * 8} r="2" />
            </g>
          )}
          <ellipse cx="70" cy="68" rx="18" ry="8" transform="rotate(-22 70 68)" fill={leafFill} />
          <ellipse cx="110" cy="64" rx="18" ry="8" transform="rotate(20 110 64)" fill={leafFill} />
          <ellipse cx="90" cy="42" rx="11" ry="14" fill={leafFill} />
        </g>

        {/* Water puddle icon for waterlogged */}
        {cond.water === 'waterlogged' && (
          <ellipse cx="90" cy="95" rx="24" ry="3" fill="#0EA5E9" opacity="0.8" />
        )}
      </svg>

      {/* Dual-coded status readout (icon + text, never colour alone) */}
      <div
        className={`mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold tracking-wide px-2 py-0.5 rounded border ${
          day < 5
            ? 'bg-slate-50 border-slate-200 text-slate-600'
            : outcome.health === 'healthy'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
              : outcome.health === 'struggling'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
        }`}
      >
        {day < 5 ? (
          <span>READY · SET TEST</span>
        ) : outcome.health === 'healthy' ? (
          <>
            <CheckCircle2 className="w-3 h-3" />
            <span>{outcome.statusTag}</span>
          </>
        ) : (
          <>
            <AlertTriangle className="w-3 h-3" />
            <span>{outcome.statusTag}</span>
          </>
        )}
      </div>
    </div>
  );
}

export default function PlantLab({
  scenario,
  interactive = true,
  previewOnly = false,
  predictionIndex = null,
  simulationDone = false,
  disabled = false,
  onSelectPrediction,
  onSimulationComplete,
}: PlantLabProps) {
  const [testCond, setTestCond] = useState<PlantCondition>(scenario.initialTestConditions);
  const [day, setDay] = useState<number>(previewOnly ? 5 : simulationDone ? 5 : 1);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setTestCond(scenario.initialTestConditions);
    setDay(previewOnly ? 5 : simulationDone ? 5 : 1);
    setRunning(false);
  }, [scenario.id, previewOnly, simulationDone, scenario.initialTestConditions]);

  const locked = scenario.lockedVars ?? [];
  const outcome = simulatePlantLab(testCond);
  const canRun = previewOnly || predictionIndex !== null;

  const runSimulation = () => {
    if (running || disabled || !canRun) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setDay(5);
      onSimulationComplete?.(testCond);
      return;
    }

    setRunning(true);
    setDay(1);
    let current = 1;
    const timer = window.setInterval(() => {
      current += 1;
      setDay(current);
      if (current >= 5) {
        window.clearInterval(timer);
        setRunning(false);
        onSimulationComplete?.(testCond);
      }
    }, 280);
  };

  return (
    <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{scenario.title}</h3>
          <p className="text-xs text-slate-600">{scenario.goalSummary}</p>
        </div>
        <span className="text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
          SAFE VIRTUAL LAB
        </span>
      </div>

      {/* Step 1: Prediction (only in full question mode) */}
      {!previewOnly && (
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
          <p className="text-xs font-bold text-slate-800">
            Step 1 · Make a Prediction (guesses are never punished!)
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            {scenario.predictionOptions.map((opt, idx) => {
              const picked = predictionIndex === idx;
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectPrediction?.(idx)}
                  className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center gap-2 ${
                    picked
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-400'
                  }`}
                >
                  <span className="font-mono font-bold">{idx + 1}.</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Side-by-side Plant Stage */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <PlantSvg
          label={scenario.controlLabel}
          cond={scenario.controlConditions}
          day={day}
        />
        <PlantSvg label={scenario.testLabel} cond={testCond} day={day} />
      </div>

      {/* Controls Deck */}
      {interactive && (
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
          <p className="text-xs font-bold text-slate-800">
            {previewOnly ? 'Try changing Plant B:' : 'Step 2 · Adjust Plant B Conditions & Run'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  Sunlight
                </span>
                {locked.includes('sunlight') && (
                  <Lock className="w-3 h-3 text-slate-400" aria-label="Locked for fair test" />
                )}
              </div>
              <div className="flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                {SUN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled || running || locked.includes('sunlight')}
                    onClick={() => {
                      setTestCond((c) => ({ ...c, sunlight: opt.value }));
                      if (!previewOnly) setDay(1);
                    }}
                    className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors ${
                      testCond.sunlight === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 disabled:opacity-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-sky-500" />
                  Water
                </span>
                {locked.includes('water') && (
                  <Lock className="w-3 h-3 text-slate-400" aria-label="Locked for fair test" />
                )}
              </div>
              <div className="flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                {WATER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled || running || locked.includes('water')}
                    onClick={() => {
                      setTestCond((c) => ({ ...c, water: opt.value }));
                      if (!previewOnly) setDay(1);
                    }}
                    className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors ${
                      testCond.water === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 disabled:opacity-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3.5 h-3.5 text-emerald-600" />
                  Air (CO₂)
                </span>
                {locked.includes('air') && (
                  <Lock className="w-3 h-3 text-slate-400" aria-label="Locked for fair test" />
                )}
              </div>
              <div className="flex rounded-lg bg-slate-100 p-0.5 gap-0.5">
                {AIR_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={disabled || running || locked.includes('air')}
                    onClick={() => {
                      setTestCond((c) => ({ ...c, air: opt.value }));
                      if (!previewOnly) setDay(1);
                    }}
                    className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors ${
                      testCond.air === opt.value
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 disabled:opacity-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={disabled || running || !canRun}
              onClick={runSimulation}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-xs font-semibold transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? `Running Day ${day}/5...` : 'Run 5-Day Simulation'}
            </button>

            <button
              type="button"
              disabled={disabled || running}
              onClick={() => {
                setTestCond(scenario.initialTestConditions);
                setDay(1);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      )}

      {/* Day 5 Observation Summary */}
      {day >= 5 && (
        <div
          aria-live="polite"
          className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-800 flex items-start gap-2"
        >
          {outcome.health === 'healthy' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div>
            <p className="font-bold text-slate-900">
              Day 5 Observation · Plant B: {outcome.statusTag}
            </p>
            <p className="text-slate-600 mt-0.5">{outcome.summary}</p>
          </div>
        </div>
      )}
    </div>
  );
}
