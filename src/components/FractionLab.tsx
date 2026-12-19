import { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { FractionModelSpec } from '../types';

interface FractionLabProps {
  spec: FractionModelSpec;
  interactive?: boolean;
  disabled?: boolean;
  valueNum?: number;
  onChangeNum?: (num: number) => void;
}

export default function FractionLab({
  spec,
  interactive = true,
  disabled = false,
  valueNum,
  onChangeNum,
}: FractionLabProps) {
  const initialCount =
    spec.mode === 'bar' || spec.mode === 'circle'
      ? spec.initialShaded ?? 0
      : spec.mode === 'equivalent_strips'
        ? spec.initialCompareNum ?? 0
        : 0;

  const [localNum, setLocalNum] = useState(initialCount);
  const activeNum = valueNum !== undefined ? valueNum : localNum;

  useEffect(() => {
    setLocalNum(initialCount);
  }, [initialCount, spec]);

  const setCount = (next: number, max: number) => {
    if (!interactive || disabled) return;
    const clamped = Math.max(0, Math.min(max, next));
    setLocalNum(clamped);
    onChangeNum?.(clamped);
  };

  if (spec.mode === 'bar') {
    const den = Math.max(2, Math.min(12, spec.denominator));
    const width = 420;
    const cellW = width / den;
    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold text-slate-700">
            Interactive Fraction Bar
          </span>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-blue-700 tabular-nums">
              {activeNum}/{den} shaded
            </span>
            {interactive && !disabled && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Remove one shaded part"
                  onClick={() => setCount(activeNum - 1, den)}
                  className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Add one shaded part"
                  onClick={() => setCount(activeNum + 1, den)}
                  className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Reset shaded parts"
                  onClick={() => setCount(0, den)}
                  className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        <svg
          viewBox={`0 0 ${width + 16} 76`}
          className="w-full max-w-[440px] h-auto block"
          role="group"
          aria-label={`Fraction bar showing ${activeNum} of ${den} equal parts shaded`}
        >
          {Array.from({ length: den }).map((_, i) => {
            const isShaded = i < activeNum;
            return (
              <g
                key={i}
                className={interactive && !disabled ? 'cursor-pointer' : ''}
                onClick={() => setCount(isShaded && i === activeNum - 1 ? i : i + 1, den)}
              >
                <rect
                  x={8 + i * cellW}
                  y={10}
                  width={cellW}
                  height={52}
                  rx={den <= 6 ? 3 : 1}
                  fill={isShaded ? '#2563eb' : '#ffffff'}
                  stroke="#334155"
                  strokeWidth="2"
                />
                <text
                  x={8 + i * cellW + cellW / 2}
                  y={36}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={isShaded ? '#ffffff' : '#64748b'}
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  1/{den}
                </text>
              </g>
            );
          })}
        </svg>

        {spec.label && (
          <figcaption className="text-xs text-slate-600 mt-2">{spec.label}</figcaption>
        )}
      </figure>
    );
  }

  if (spec.mode === 'circle') {
    const den = Math.max(2, Math.min(12, spec.denominator));
    const cx = 86;
    const cy = 86;
    const r = 70;

    const slicePath = (idx: number) => {
      const startAngle = ((idx / den) * 360 - 90) * (Math.PI / 180);
      const endAngle = (((idx + 1) / den) * 360 - 90) * (Math.PI / 180);
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = 360 / den > 180 ? 1 : 0;
      return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    };

    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-5">
        <svg
          viewBox="0 0 172 172"
          className="w-40 h-40 shrink-0"
          role="group"
          aria-label={`Fraction circle showing ${activeNum} of ${den} equal slices shaded`}
        >
          {Array.from({ length: den }).map((_, i) => {
            const isShaded = i < activeNum;
            return (
              <path
                key={i}
                d={slicePath(i)}
                fill={isShaded ? '#2563eb' : '#ffffff'}
                stroke="#334155"
                strokeWidth="2.5"
                className={interactive && !disabled ? 'cursor-pointer transition-colors' : ''}
                onClick={() => setCount(isShaded && i === activeNum - 1 ? i : i + 1, den)}
              />
            );
          })}
          <circle cx={cx} cy={cy} r={3.5} fill="#0f172a" />
        </svg>

        <div className="space-y-2 min-w-[160px] flex-1">
          <p className="text-xs font-bold text-slate-700">Interactive Roti / Circle Model</p>
          <p className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
            {activeNum}/{den}
          </p>
          <p className="text-xs text-slate-600">
            {activeNum} of {den} equal slices shaded
          </p>
          {interactive && !disabled && (
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setCount(activeNum - 1, den)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                − 1 slice
              </button>
              <button
                type="button"
                onClick={() => setCount(activeNum + 1, den)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                + 1 slice
              </button>
              <button
                type="button"
                onClick={() => setCount(0, den)}
                className="px-2 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs text-slate-600"
              >
                Reset
              </button>
            </div>
          )}
          {spec.label && <p className="text-xs text-slate-500">{spec.label}</p>}
        </div>
      </figure>
    );
  }

  if (spec.mode === 'equivalent_strips') {
    const width = 420;
    const baseCell = width / spec.baseDen;
    const compCell = width / spec.compareDen;
    const baseRatio = spec.baseNum / spec.baseDen;
    const compRatio = activeNum / spec.compareDen;
    const aligned = Math.abs(baseRatio - compRatio) < 0.0001;

    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700">
            Stacked Equivalent Fraction Strips
          </span>
          <span
            className={`text-xs font-mono font-bold tabular-nums ${
              aligned ? 'text-emerald-700' : 'text-blue-700'
            }`}
          >
            {spec.baseNum}/{spec.baseDen} {aligned ? '=' : 'vs'} {activeNum}/{spec.compareDen}
            {aligned ? ' (Matched!)' : ''}
          </span>
        </div>

        <svg
          viewBox={`0 0 ${width + 16} 118`}
          className="w-full max-w-[440px] h-auto block"
          role="img"
          aria-label={`Comparing ${spec.baseNum}/${spec.baseDen} with ${activeNum}/${spec.compareDen}`}
        >
          {/* Top reference strip */}
          {Array.from({ length: spec.baseDen }).map((_, i) => (
            <rect
              key={`top-${i}`}
              x={8 + i * baseCell}
              y={8}
              width={baseCell}
              height={40}
              fill={i < spec.baseNum ? '#0f172a' : '#ffffff'}
              stroke="#334155"
              strokeWidth="2"
            />
          ))}
          {/* Reference alignment guide */}
          <line
            x1={8 + spec.baseNum * baseCell}
            y1={4}
            x2={8 + spec.baseNum * baseCell}
            y2={112}
            stroke={aligned ? '#059669' : '#94a3b8'}
            strokeWidth="2"
            strokeDasharray="4 4"
          />

          {/* Bottom interactive comparison strip */}
          {Array.from({ length: spec.compareDen }).map((_, i) => {
            const isShaded = i < activeNum;
            return (
              <rect
                key={`bot-${i}`}
                x={8 + i * compCell}
                y={64}
                width={compCell}
                height={42}
                fill={isShaded ? (aligned ? '#059669' : '#2563eb') : '#ffffff'}
                stroke="#334155"
                strokeWidth="2"
                className={interactive && !disabled ? 'cursor-pointer' : ''}
                onClick={() =>
                  setCount(isShaded && i === activeNum - 1 ? i : i + 1, spec.compareDen)
                }
              />
            );
          })}
        </svg>

        {interactive && !disabled && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCount(activeNum - 1, spec.compareDen)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                − 1/{spec.compareDen}
              </button>
              <button
                type="button"
                onClick={() => setCount(activeNum + 1, spec.compareDen)}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                + 1/{spec.compareDen}
              </button>
            </div>
            {spec.label && <figcaption className="text-xs text-slate-600">{spec.label}</figcaption>}
          </div>
        )}
      </figure>
    );
  }

  if (spec.mode === 'number_line') {
    const den = Math.max(2, spec.denominator);
    const left = 24;
    const lineW = 380;

    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
        <p className="text-xs font-bold text-slate-700 mb-2">Fraction Number Line (0 to 1)</p>
        <svg
          viewBox="0 0 428 96"
          className="w-full max-w-[440px] h-auto block"
          role="img"
          aria-label={`Number line from 0 to 1 divided into ${den} equal parts`}
        >
          <line x1={left} y1={52} x2={left + lineW} y2={52} stroke="#0f172a" strokeWidth="3" />
          {Array.from({ length: den + 1 }).map((_, i) => {
            const x = left + (i / den) * lineW;
            const isEnd = i === 0 || i === den;
            return (
              <g key={i}>
                <line
                  x1={x}
                  y1={isEnd ? 38 : 44}
                  x2={x}
                  y2={isEnd ? 66 : 60}
                  stroke="#334155"
                  strokeWidth={isEnd ? 3 : 1.5}
                />
                {isEnd && (
                  <text
                    x={x}
                    y={84}
                    textAnchor="middle"
                    fill="#0f172a"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {i === 0 ? '0' : '1'}
                  </text>
                )}
              </g>
            );
          })}
          {spec.markers.map((m, idx) => {
            const x = left + (Math.max(0, Math.min(den, m.num)) / den) * lineW;
            const color = m.color || '#2563eb';
            return (
              <g key={`${m.label}-${idx}`}>
                <circle cx={x} cy={52} r={8} fill={color} stroke="#ffffff" strokeWidth="2.5" />
                <text
                  x={x}
                  y={26}
                  textAnchor="middle"
                  fill={color}
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>
        {spec.label && <figcaption className="text-xs text-slate-600 mt-1">{spec.label}</figcaption>}
      </figure>
    );
  }

  // Combine / Subtract bar model
  const den = Math.max(2, Math.min(12, spec.denominator));
  const width = 420;
  const cellW = width / den;
  return (
    <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <span className="text-xs font-bold text-slate-700">
          {spec.operation === 'add' ? 'Combine Fractions Model' : 'Subtract from Whole Model'}
        </span>
        <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
          {spec.operation === 'add'
            ? `${spec.firstNum}/${den} + ${spec.secondNum}/${den}`
            : `1 − ${spec.secondNum}/${den}`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width + 16} 72`}
        className="w-full max-w-[440px] h-auto block"
        role="img"
        aria-label={spec.label || 'Fraction combine model'}
      >
        {Array.from({ length: den }).map((_, i) => {
          let fill = '#ffffff';
          let crossOut = false;
          if (spec.operation === 'add') {
            if (i < spec.firstNum) fill = '#2563eb';
            else if (i < spec.firstNum + spec.secondNum) fill = '#f59e0b';
          } else {
            if (i < spec.firstNum - spec.secondNum) fill = '#2563eb';
            else if (i < spec.firstNum) {
              fill = '#fef3c7';
              crossOut = true;
            }
          }
          return (
            <g key={i}>
              <rect
                x={8 + i * cellW}
                y={10}
                width={cellW}
                height={48}
                fill={fill}
                stroke="#334155"
                strokeWidth="2"
              />
              {crossOut && (
                <line
                  x1={12 + i * cellW}
                  y1={14}
                  x2={4 + (i + 1) * cellW}
                  y2={54}
                  stroke="#d97706"
                  strokeWidth="2.5"
                />
              )}
            </g>
          );
        })}
      </svg>
      {spec.label && <figcaption className="text-xs text-slate-600 mt-1.5">{spec.label}</figcaption>}
    </figure>
  );
}
