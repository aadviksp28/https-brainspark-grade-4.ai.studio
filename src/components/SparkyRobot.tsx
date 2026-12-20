import { useEffect, useRef, useState } from 'react';
import type { ChildThemeId, SparkyMood } from '../types';

export interface SparkyThemeMeta {
  id: ChildThemeId;
  label: string;
  badgeText: string;
  description: string;
  bodyTop: string;
  bodyMid: string;
  bodyBot: string;
  bezel: string;
  stroke: string;
  rivet: string;
  accent: string;
  swatch: string;
  stageBg: string;
  chipClass: string;
}

export const SPARKY_THEME_META: Record<ChildThemeId, SparkyThemeMeta> = {
  sparky_gold: {
    id: 'sparky_gold',
    label: 'Classic Gold',
    badgeText: 'Robot Lab',
    description: 'Sunny vintage-yellow Sparky',
    bodyTop: '#fde068',
    bodyMid: '#f5b935',
    bodyBot: '#d98c1f',
    bezel: '#fef08a',
    stroke: '#451a03',
    rivet: '#92400e',
    accent: '#38bdf8',
    swatch: 'from-amber-300 to-amber-500',
    stageBg: 'from-amber-50/85 via-sky-50/60 to-white',
    chipClass: 'bg-amber-100/90 text-amber-900 border-amber-200',
  },
  space: {
    id: 'space',
    label: 'Space Explorer',
    badgeText: 'Space Mode',
    description: 'Rocket-blue hull & starry visor',
    bodyTop: '#93c5fd',
    bodyMid: '#3b82f6',
    bodyBot: '#1d4ed8',
    bezel: '#dbeafe',
    stroke: '#172554',
    rivet: '#1e3a8a',
    accent: '#38bdf8',
    swatch: 'from-sky-400 to-indigo-600',
    stageBg: 'from-indigo-50/90 via-sky-50/75 to-white',
    chipClass: 'bg-indigo-100/90 text-indigo-900 border-indigo-200',
  },
  dinosaurs: {
    id: 'dinosaurs',
    label: 'Dino Expedition',
    badgeText: 'Dino Mode',
    description: 'Jungle-teal explorer armor',
    bodyTop: '#6ee7b7',
    bodyMid: '#10b981',
    bodyBot: '#047857',
    bezel: '#d1fae5',
    stroke: '#064e3b',
    rivet: '#065f46',
    accent: '#facc15',
    swatch: 'from-emerald-400 to-teal-700',
    stageBg: 'from-emerald-50/90 via-lime-50/65 to-white',
    chipClass: 'bg-emerald-100/90 text-emerald-900 border-emerald-200',
  },
  sports: {
    id: 'sports',
    label: 'Sports Captain',
    badgeText: 'Sports Mode',
    description: 'Energetic coral-orange team gear',
    bodyTop: '#fdba74',
    bodyMid: '#f97316',
    bodyBot: '#c2410c',
    bezel: '#ffedd5',
    stroke: '#431407',
    rivet: '#9a3412',
    accent: '#38bdf8',
    swatch: 'from-orange-400 to-rose-500',
    stageBg: 'from-orange-50/90 via-amber-50/60 to-white',
    chipClass: 'bg-orange-100/90 text-orange-900 border-orange-200',
  },
  nature: {
    id: 'nature',
    label: 'Nature Ranger',
    badgeText: 'Nature Mode',
    description: 'Leafy mint & sky-pond Sparky',
    bodyTop: '#a7f3d0',
    bodyMid: '#14b8a6',
    bodyBot: '#0f766e',
    bezel: '#ccfbf1',
    stroke: '#134e4a',
    rivet: '#115e59',
    accent: '#fde047',
    swatch: 'from-teal-300 to-emerald-600',
    stageBg: 'from-teal-50/90 via-sky-50/65 to-white',
    chipClass: 'bg-teal-100/90 text-teal-900 border-teal-200',
  },
  art: {
    id: 'art',
    label: 'Art & Music Studio',
    badgeText: 'Studio Mode',
    description: 'Creative violet paintbox chassis',
    bodyTop: '#c4b5fd',
    bodyMid: '#8b5cf6',
    bodyBot: '#6d28d9',
    bezel: '#ede9fe',
    stroke: '#2e1065',
    rivet: '#4c1d95',
    accent: '#f472b6',
    swatch: 'from-violet-400 to-fuchsia-600',
    stageBg: 'from-violet-50/90 via-fuchsia-50/60 to-white',
    chipClass: 'bg-violet-100/90 text-violet-900 border-violet-200',
  },
};

export interface SparkyRobotProps {
  mood: SparkyMood;
  themeId?: ChildThemeId;
  isSpeaking?: boolean;
  isLoading?: boolean;
  energyLevel?: 0 | 1 | 2 | 3 | 4;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onPoke?: () => void;
  ariaLabel?: string;
}

/**
 * Original compact tracked study robot ("Sparky"):
 * twin tilted binocular visor eyes with cursor tracking & natural blinking,
 * articulated pincer arms, solar chest battery meter, and animated talking LED bars.
 */
export function SparkyRobot({
  mood,
  themeId = 'sparky_gold',
  isSpeaking = false,
  isLoading = false,
  energyLevel = 0,
  size = 'lg',
  interactive = true,
  onPoke,
  ariaLabel = 'Sparky interactive study robot',
}: SparkyRobotProps) {
  const theme = SPARKY_THEME_META[themeId] ?? SPARKY_THEME_META.sparky_gold;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const [poking, setPoking] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const pokeTimerRef = useRef<number | null>(null);

  const effectiveMood: SparkyMood = isLoading ? 'thinking' : mood;

  useEffect(() => {
    if (!interactive || typeof window === 'undefined') return;
    const onMove = (e: PointerEvent) => {
      const el = wrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.36;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const maxShift = 2.8;
      const factor = Math.min(1, dist / 220) * maxShift;
      setLook({
        x: (dx / dist) * factor,
        y: (dy / dist) * factor,
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [interactive]);

  useEffect(() => {
    return () => {
      if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
    };
  }, []);

  const handleClick = () => {
    if (!interactive) return;
    setPoking(false);
    // Force animation restart cleanly
    requestAnimationFrame(() => {
      setPoking(true);
      setBurstKey((k) => k + 1);
    });
    if (pokeTimerRef.current) window.clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = window.setTimeout(() => setPoking(false), 620);
    onPoke?.();
  };

  const sizeClass =
    size === 'sm' ? 'w-14 h-14' : size === 'md' ? 'w-20 h-20' : 'w-28 h-28';

  const bodyAnim = poking
    ? 'animate-sparky-wiggle'
    : effectiveMood === 'celebrate'
      ? 'animate-sparky-bounce'
      : 'animate-sparky-bob';

  const pupilOffset =
    effectiveMood === 'thinking'
      ? { x: -1.6 + look.x * 0.35, y: -1.8 + look.y * 0.3 }
      : effectiveMood === 'explain'
        ? { x: 1.5 + look.x * 0.4, y: 0.4 + look.y * 0.3 }
        : look;

  const leftEyeTilt =
    effectiveMood === 'thinking'
      ? -12
      : effectiveMood === 'celebrate'
        ? -6
        : effectiveMood === 'explain'
          ? -5
          : -8;
  const rightEyeTilt =
    effectiveMood === 'thinking'
      ? 14
      : effectiveMood === 'celebrate'
        ? 6
        : effectiveMood === 'explain'
          ? 5
          : 8;

  const leftArmClass =
    effectiveMood === 'celebrate'
      ? 'animate-sparky-arm-cel-l'
      : poking
        ? 'animate-sparky-arm-cel-l'
        : 'animate-sparky-wave';

  const rightArmClass =
    effectiveMood === 'celebrate'
      ? 'animate-sparky-arm-cel-r'
      : effectiveMood === 'explain'
        ? 'animate-sparky-point'
        : '';

  const showSparkles = poking || effectiveMood === 'celebrate';
  const chargeBars = Math.max(0, Math.min(4, energyLevel));

  return (
    <div ref={wrapRef} className={`relative shrink-0 select-none ${sizeClass}`}>
      {/* Gentle soundwave rings while talking */}
      {isSpeaking && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full border-2 border-sky-400/70 animate-sparky-ring"
        />
      )}

      {/* Floating pop reaction when poked or celebrating */}
      {showSparkles && (
        <div
          key={burstKey}
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-0 right-0 flex justify-between px-1 z-10"
        >
          <span className="text-amber-500 text-xs font-bold animate-sparky-pop">★</span>
          <span className="text-sky-500 text-xs font-bold animate-sparky-pop [animation-delay:120ms]">
            ✦
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={handleClick}
        aria-label={ariaLabel}
        title={interactive ? 'Tap Sparky for a friendly beep!' : undefined}
        className={`w-full h-full block focus-visible:outline-2 focus-visible:outline-sky-500 rounded-2xl transition-transform ${
          interactive ? 'cursor-pointer hover:scale-[1.03] active:scale-[0.96]' : 'cursor-default'
        }`}
      >
        <svg
          viewBox="0 0 140 140"
          className={`w-full h-full overflow-visible ${bodyAnim}`}
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="spkBodyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={theme.bodyTop} />
              <stop offset="55%" stopColor={theme.bodyMid} />
              <stop offset="100%" stopColor={theme.bodyBot} />
            </linearGradient>
            <linearGradient id="spkNeckGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <linearGradient id="spkVisorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e3a4c" />
              <stop offset="100%" stopColor="#09151e" />
            </linearGradient>
            <linearGradient id="spkTreadGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#475569" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>

          {/* Ground shadow */}
          <ellipse cx="70" cy="126" rx="44" ry="6" fill="rgba(15, 23, 42, 0.14)" />

          {/* Tiny Antenna on head back */}
          <g>
            <line
              x1="70"
              y1="26"
              x2="70"
              y2="13"
              stroke="#475569"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle
              cx="70"
              cy="11"
              r="5"
              fill={
                isSpeaking
                  ? '#0ea5e9'
                  : effectiveMood === 'celebrate'
                    ? '#10b981'
                    : effectiveMood === 'thinking'
                      ? '#f97316'
                      : theme.accent
              }
              className={isSpeaking || isLoading ? 'animate-pulse' : ''}
            />
            <circle cx="68.5" cy="9.5" r="1.6" fill="#e0f2fe" />
          </g>

          {/* Left Rubber Tank Tread */}
          <g>
            <path
              d="M25 100 L42 100 L48 122 L20 122 Z"
              fill="url(#spkTreadGrad)"
              stroke="#0f172a"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="29" cy="112" r="5" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
            <circle cx="40" cy="114" r="4.5" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
            <rect x="23" y="103" width="6" height="2" rx="1" fill="#334155" />
            <rect x="33" y="103" width="6" height="2" rx="1" fill="#334155" />
          </g>

          {/* Right Rubber Tank Tread */}
          <g>
            <path
              d="M98 100 L115 100 L120 122 L92 122 Z"
              fill="url(#spkTreadGrad)"
              stroke="#0f172a"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="100" cy="114" r="4.5" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
            <circle cx="111" cy="112" r="5" fill="#64748b" stroke="#0f172a" strokeWidth="1.8" />
            <rect x="101" y="103" width="6" height="2" rx="1" fill="#334155" />
            <rect x="111" y="103" width="6" height="2" rx="1" fill="#334155" />
          </g>

          {/* Left Articulated Arm */}
          <g className={leftArmClass}>
            <rect
              x="16"
              y="72"
              width="22"
              height="10"
              rx="4.5"
              fill="#64748b"
              stroke="#1e293b"
              strokeWidth="2"
            />
            {/* Pincer Hand */}
            <path
              d="M17 70 L9 66 L10 73 L16 74 M17 83 L9 87 L10 80 L16 79"
              fill="#cbd5e1"
              stroke="#1e293b"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="29" cy="77" r="2.8" fill={theme.bodyTop} stroke="#1e293b" strokeWidth="1.4" />
          </g>

          {/* Right Articulated Arm */}
          <g className={rightArmClass}>
            <rect
              x="102"
              y="72"
              width="22"
              height="10"
              rx="4.5"
              fill="#64748b"
              stroke="#1e293b"
              strokeWidth="2"
            />
            {/* Pincer Hand */}
            <path
              d="M123 70 L131 66 L130 73 L124 74 M123 83 L131 87 L130 80 L124 79"
              fill="#cbd5e1"
              stroke="#1e293b"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="111" cy="77" r="2.8" fill={theme.bodyTop} stroke="#1e293b" strokeWidth="1.4" />
          </g>

          {/* Compact Boxy Solar Chassis */}
          <g>
            {/* Top collar */}
            <rect
              x="36"
              y="62"
              width="68"
              height="49"
              rx="10"
              fill="url(#spkBodyGrad)"
              stroke={theme.stroke}
              strokeWidth="2.8"
            />
            {/* Top metallic bezel */}
            <rect
              x="38"
              y="64"
              width="64"
              height="11"
              rx="6"
              fill={theme.bezel}
              fillOpacity="0.55"
            />
            {/* Side rivets */}
            <circle cx="43" cy="71" r="1.6" fill={theme.rivet} />
            <circle cx="97" cy="71" r="1.6" fill={theme.rivet} />
            <circle cx="43" cy="103" r="1.6" fill={theme.rivet} />
            <circle cx="97" cy="103" r="1.6" fill={theme.rivet} />

            {/* Chest Screen: Speaking Equalizer OR Solar Hint Gauge */}
            <rect
              x="47"
              y="76"
              width="46"
              height="24"
              rx="5"
              fill="#0f172a"
              stroke="#334155"
              strokeWidth="1.8"
            />

            {isSpeaking ? (
              <g>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <rect
                    key={i}
                    x={52 + i * 6.5}
                    y="81"
                    width="4"
                    height="14"
                    rx="2"
                    fill="#38bdf8"
                    className="animate-sparky-talk-bar"
                    style={{ animationDelay: `${i * 75}ms` }}
                  />
                ))}
              </g>
            ) : (
              <g>
                {/* Solar charge / energy bars */}
                {[0, 1, 2, 3].map((i) => {
                  const lit = effectiveMood === 'celebrate' || i < Math.max(1, chargeBars);
                  const fill =
                    effectiveMood === 'celebrate'
                      ? '#34d399'
                      : i < chargeBars
                        ? '#facc15'
                        : i === 0
                          ? '#38bdf8'
                          : '#1e293b';
                  return (
                    <rect
                      key={i}
                      x={52 + i * 9.5}
                      y="81"
                      width="7"
                      height="9"
                      rx="1.8"
                      fill={lit ? fill : '#1e293b'}
                    />
                  );
                })}
                {/* Tiny spark line label */}
                <rect x="52" y="93.5" width="22" height="2.6" rx="1.3" fill="#38bdf8" fillOpacity="0.65" />
                <circle
                  cx="84"
                  cy="94.8"
                  r="2.2"
                  fill={
                    effectiveMood === 'celebrate'
                      ? '#34d399'
                      : effectiveMood === 'thinking'
                        ? '#fb923c'
                        : '#38bdf8'
                  }
                />
              </g>
            )}
          </g>

          {/* Neck Stem */}
          <rect
            x="61"
            y="49"
            width="18"
            height="16"
            rx="4"
            fill="url(#spkNeckGrad)"
            stroke="#1e293b"
            strokeWidth="2.2"
          />
          <line x1="64" y1="56" x2="76" y2="56" stroke="#1e293b" strokeWidth="1.6" />

          {/* Binocular Tilted Eyes Assembly */}
          <g>
            {/* Bridge connector */}
            <rect
              x="59"
              y="34"
              width="22"
              height="10"
              rx="4"
              fill="#64748b"
              stroke="#1e293b"
              strokeWidth="2"
            />

            {/* Left Eye Pod */}
            <g transform={`translate(50 38) rotate(${leftEyeTilt})`}>
              <rect
                x="-21"
                y="-17"
                width="36"
                height="30"
                rx="11"
                fill="#cbd5e1"
                stroke="#1e293b"
                strokeWidth="2.4"
              />
              <rect x="-17" y="-13" width="28" height="22" rx="8" fill="url(#spkVisorGrad)" />
              <g className={effectiveMood === 'celebrate' || poking ? '' : 'animate-sparky-blink'}>
                {effectiveMood === 'celebrate' || poking ? (
                  <path
                    d="M -10 1 Q -3 -8 4 1"
                    fill="none"
                    stroke="#67e8f9"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />
                ) : (
                  <g transform={`translate(${pupilOffset.x} ${pupilOffset.y})`}>
                    <circle cx="-3" cy="-1.5" r="7" fill="#38bdf8" fillOpacity="0.28" />
                    <circle cx="-3" cy="-1.5" r="4.8" fill="#7dd3fc" />
                    <circle cx="-1.3" cy="-3.2" r="1.8" fill="#ffffff" />
                  </g>
                )}
              </g>
              {/* Glass reflection */}
              <path
                d="M -13 -8 L -5 -10"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.45"
              />
            </g>

            {/* Right Eye Pod */}
            <g transform={`translate(90 38) rotate(${rightEyeTilt})`}>
              <rect
                x="-15"
                y="-17"
                width="36"
                height="30"
                rx="11"
                fill="#cbd5e1"
                stroke="#1e293b"
                strokeWidth="2.4"
              />
              <rect x="-11" y="-13" width="28" height="22" rx="8" fill="url(#spkVisorGrad)" />
              <g className={effectiveMood === 'celebrate' || poking ? '' : 'animate-sparky-blink'}>
                {effectiveMood === 'celebrate' || poking ? (
                  <path
                    d="M -4 1 Q 3 -8 10 1"
                    fill="none"
                    stroke="#67e8f9"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                  />
                ) : (
                  <g transform={`translate(${pupilOffset.x} ${pupilOffset.y})`}>
                    <circle cx="3" cy="-1.5" r="7" fill="#38bdf8" fillOpacity="0.28" />
                    <circle cx="3" cy="-1.5" r="4.8" fill="#7dd3fc" />
                    <circle cx="4.7" cy="-3.2" r="1.8" fill="#ffffff" />
                  </g>
                )}
              </g>
              {/* Glass reflection */}
              <path
                d="M 5 -10 L 13 -8"
                stroke="#ffffff"
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.45"
              />
            </g>
          </g>
        </svg>
      </button>
    </div>
  );
}

interface SparkyAvatarProps {
  mood: SparkyMood;
  themeId?: ChildThemeId;
  sizeClass?: string;
  alt?: string;
  animated?: boolean;
}

/**
 * Compact square robot face badge for buttons, banners, and inline indicators.
 */
export function SparkyAvatar({
  mood,
  themeId = 'sparky_gold',
  sizeClass = 'w-11 h-11',
  alt = 'Sparky study robot',
  animated = false,
}: SparkyAvatarProps) {
  const theme = SPARKY_THEME_META[themeId] ?? SPARKY_THEME_META.sparky_gold;
  const isHappy = mood === 'celebrate';
  const isThinking = mood === 'thinking';
  const bgClass =
    mood === 'celebrate'
      ? 'bg-emerald-50 border-emerald-200'
      : mood === 'thinking'
        ? 'bg-amber-50 border-amber-200'
        : 'bg-sky-50 border-sky-200';

  return (
    <div
      className={`${sizeClass} rounded-xl border ${bgClass} flex items-center justify-center shrink-0 overflow-hidden ${
        animated ? 'animate-sparky-float' : ''
      }`}
      role="img"
      aria-label={alt}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full p-0.5" aria-hidden="true">
        {/* Antenna */}
        <line x1="32" y1="15" x2="32" y2="7" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
        <circle
          cx="32"
          cy="6"
          r="3.2"
          fill={isHappy ? '#10b981' : isThinking ? '#f97316' : theme.accent}
        />
        {/* Neck */}
        <rect x="27" y="34" width="10" height="8" rx="2" fill="#64748b" stroke="#1e293b" strokeWidth="1.6" />
        {/* Compact Themed Chassis */}
        <rect
          x="16"
          y="40"
          width="32"
          height="18"
          rx="5"
          fill={theme.bodyMid}
          stroke={theme.stroke}
          strokeWidth="2"
        />
        <rect x="23" y="45" width="18" height="8" rx="2" fill="#0f172a" />
        <rect x="25.5" y="47" width="4" height="4" rx="1" fill={isHappy ? '#34d399' : '#facc15'} />
        <rect x="31" y="47" width="4" height="4" rx="1" fill={isHappy ? '#34d399' : '#38bdf8'} />
        <rect x="36.5" y="47" width="2.5" height="4" rx="1" fill={isHappy ? '#34d399' : '#64748b'} />
        {/* Left Eye Pod */}
        <g transform={`translate(21 26) rotate(${isThinking ? -12 : -7})`}>
          <rect x="-12" y="-10" width="22" height="19" rx="7" fill="#cbd5e1" stroke="#1e293b" strokeWidth="2" />
          <rect x="-9.5" y="-7.5" width="17" height="14" rx="5" fill="#0f293a" />
          {isHappy ? (
            <path d="M -5 1 Q -1 -5 3 1" fill="none" stroke="#67e8f9" strokeWidth="2.6" strokeLinecap="round" />
          ) : (
            <>
              <circle cx={isThinking ? -2.5 : -1} cy={isThinking ? -2 : -0.5} r="3.4" fill="#7dd3fc" />
              <circle cx={isThinking ? -1.5 : 0.2} cy={isThinking ? -3 : -1.5} r="1.2" fill="#fff" />
            </>
          )}
        </g>
        {/* Right Eye Pod */}
        <g transform={`translate(43 26) rotate(${isThinking ? 13 : 7})`}>
          <rect x="-10" y="-10" width="22" height="19" rx="7" fill="#cbd5e1" stroke="#1e293b" strokeWidth="2" />
          <rect x="-7.5" y="-7.5" width="17" height="14" rx="5" fill="#0f293a" />
          {isHappy ? (
            <path d="M -3 1 Q 1 -5 5 1" fill="none" stroke="#67e8f9" strokeWidth="2.6" strokeLinecap="round" />
          ) : (
            <>
              <circle cx={isThinking ? -0.5 : 1} cy={isThinking ? -2 : -0.5} r="3.4" fill="#7dd3fc" />
              <circle cx={isThinking ? 0.5 : 2.2} cy={isThinking ? -3 : -1.5} r="1.2" fill="#fff" />
            </>
          )}
        </g>
      </svg>
    </div>
  );
}
