import type { QuestionVisualSpec } from '../types';

interface QuestionVisualProps {
  visual: QuestionVisualSpec;
}

export default function QuestionVisual({ visual }: QuestionVisualProps) {
  if (visual.type === 'fraction_bar') {
    const total = Math.max(1, Math.min(12, visual.denominator));
    const shaded = Math.max(0, Math.min(total, visual.numerator));
    const barW = 360;
    const cellW = barW / total;

    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 inline-block max-w-full">
        <svg
          viewBox="0 0 380 72"
          className="w-full max-w-[380px] h-auto block"
          role="img"
          aria-label={`Fraction bar showing ${shaded} of ${total} equal parts shaded`}
        >
          {Array.from({ length: total }).map((_, i) => (
            <rect
              key={i}
              x={10 + i * cellW}
              y={10}
              width={cellW}
              height={46}
              fill={i < shaded ? '#2563eb' : '#ffffff'}
              stroke="#334155"
              strokeWidth="2"
            />
          ))}
        </svg>
        {visual.label && (
          <figcaption className="text-xs font-medium text-slate-600 mt-1.5">
            {visual.label}
          </figcaption>
        )}
      </figure>
    );
  }

  if (visual.type === 'analog_clock') {
    const minuteAngle = (visual.minute % 60) * 6;
    const hourAngle = ((visual.hour % 12) + (visual.minute % 60) / 60) * 30;
    const cx = 80;
    const cy = 80;

    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 inline-flex items-center gap-5">
        <svg
          viewBox="0 0 160 160"
          className="w-32 h-32 shrink-0"
          role="img"
          aria-label={`Analog clock showing ${visual.hour}:${String(visual.minute).padStart(2, '0')}`}
        >
          <circle cx={cx} cy={cy} r={70} fill="#ffffff" stroke="#0f172a" strokeWidth="4" />
          {Array.from({ length: 12 }).map((_, i) => {
            const num = i === 0 ? 12 : i;
            const angleRad = ((i * 30 - 90) * Math.PI) / 180;
            const tx = cx + Math.cos(angleRad) * 53;
            const ty = cy + Math.sin(angleRad) * 53;
            const tickIn = 63;
            const tickOut = 69;
            return (
              <g key={i}>
                <line
                  x1={cx + Math.cos(angleRad) * tickIn}
                  y1={cy + Math.sin(angleRad) * tickIn}
                  x2={cx + Math.cos(angleRad) * tickOut}
                  y2={cy + Math.sin(angleRad) * tickOut}
                  stroke="#334155"
                  strokeWidth="2"
                />
                <text
                  x={tx}
                  y={ty}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#0f172a"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {num}
                </text>
              </g>
            );
          })}
          {/* Hour hand */}
          <line
            x1={cx}
            y1={cy}
            x2={cx + Math.cos(((hourAngle - 90) * Math.PI) / 180) * 34}
            y2={cy + Math.sin(((hourAngle - 90) * Math.PI) / 180) * 34}
            stroke="#0f172a"
            strokeWidth="5"
            strokeLinecap="round"
          />
          {/* Minute hand */}
          <line
            x1={cx}
            y1={cy}
            x2={cx + Math.cos(((minuteAngle - 90) * Math.PI) / 180) * 48}
            y2={cy + Math.sin(((minuteAngle - 90) * Math.PI) / 180) * 48}
            stroke="#2563eb"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r={4.5} fill="#0f172a" />
        </svg>
        {visual.label && (
          <figcaption className="text-sm font-medium text-slate-700 max-w-[200px]">
            {visual.label}
          </figcaption>
        )}
      </figure>
    );
  }

  if (visual.type === 'rectangle') {
    return (
      <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200 inline-block max-w-full">
        <svg
          viewBox="0 0 280 140"
          className="w-full max-w-[280px] h-auto block"
          role="img"
          aria-label={`Rectangle with length ${visual.length} ${visual.unit} and width ${visual.width} ${visual.unit}`}
        >
          <rect
            x="40"
            y="30"
            width="180"
            height="86"
            rx="4"
            fill="#dbeafe"
            stroke="#1d4ed8"
            strokeWidth="3"
          />
          <text
            x="130"
            y="20"
            textAnchor="middle"
            fill="#0f172a"
            fontSize="14"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {visual.length} {visual.unit}
          </text>
          <text
            x="232"
            y="77"
            textAnchor="start"
            fill="#0f172a"
            fontSize="14"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {visual.width} {visual.unit}
          </text>
        </svg>
        {visual.label && (
          <figcaption className="text-xs font-medium text-slate-600 mt-1">
            {visual.label}
          </figcaption>
        )}
      </figure>
    );
  }

  // Place Value blocks
  const groups = [
    { label: 'Thousands', count: Math.min(9, visual.thousands), color: '#7c3aed' },
    { label: 'Hundreds', count: Math.min(9, visual.hundreds), color: '#2563eb' },
    { label: 'Tens', count: Math.min(9, visual.tens), color: '#059669' },
    { label: 'Ones', count: Math.min(9, visual.ones), color: '#d97706' },
  ];

  return (
    <figure className="mb-5 p-4 rounded-xl bg-slate-50 border border-slate-200">
      <div className="grid grid-cols-4 gap-3 text-center">
        {groups.map((g) => (
          <div key={g.label}>
            <div className="h-14 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-wrap gap-1 p-1.5">
              {g.count === 0 ? (
                <span className="text-xs text-slate-400">0</span>
              ) : (
                Array.from({ length: g.count }).map((_, i) => (
                  <span
                    key={i}
                    className="w-3 h-3 rounded-xs inline-block"
                    style={{ backgroundColor: g.color }}
                  />
                ))
              )}
            </div>
            <p className="text-xs font-semibold text-slate-700 mt-1 tabular-nums">
              {g.label}
            </p>
          </div>
        ))}
      </div>
    </figure>
  );
}
