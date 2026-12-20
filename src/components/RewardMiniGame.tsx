import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Rocket, Trophy, X, Zap } from 'lucide-react';
import { playSound } from '../utils/sound';
import blasterArt from '../assets/images/arcade_number_blaster_1797678972827.jpg';
import patternArt from '../assets/images/arcade_pattern_dash_1797678972969.jpg';

type GameChoice = 'blaster' | 'pattern';

interface MathChallenge {
  prompt: string;
  answer: number;
  choices: number[];
}

interface PatternChallenge {
  prompt: string;
  answer: number;
  lanes: number[];
}

interface Asteroid {
  x: number;
  y: number;
  vy: number;
  value: number;
  radius: number;
}

interface Laser {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

function makeMathChallenge(): MathChallenge {
  const type = Math.floor(Math.random() * 3);
  let prompt = '';
  let answer = 0;

  if (type === 0) {
    const a = 3 + Math.floor(Math.random() * 9);
    const b = 2 + Math.floor(Math.random() * 8);
    prompt = `${a} × ${b} = ?`;
    answer = a * b;
  } else if (type === 1) {
    const a = 12 + Math.floor(Math.random() * 35);
    const b = 10 + Math.floor(Math.random() * 25);
    prompt = `${a} + ${b} = ?`;
    answer = a + b;
  } else {
    const a = 35 + Math.floor(Math.random() * 45);
    const b = 8 + Math.floor(Math.random() * 22);
    prompt = `${a} − ${b} = ?`;
    answer = a - b;
  }

  const choices = new Set<number>([answer]);
  while (choices.size < 4) {
    const offset = (Math.floor(Math.random() * 5) + 1) * (Math.random() > 0.5 ? 1 : -1);
    const wrong = Math.max(1, answer + offset * (Math.random() > 0.5 ? 2 : 1));
    choices.add(wrong);
  }
  return {
    prompt,
    answer,
    choices: Array.from(choices).sort(() => Math.random() - 0.5),
  };
}

function makePatternChallenge(): PatternChallenge {
  const isDouble = Math.random() > 0.68;
  let seq: number[];
  let answer: number;

  if (isDouble) {
    const base = 2 + Math.floor(Math.random() * 3);
    seq = [base, base * 2, base * 4, base * 8];
    answer = base * 16;
  } else {
    const start = 3 + Math.floor(Math.random() * 11);
    const step = 3 + Math.floor(Math.random() * 8);
    seq = [start, start + step, start + step * 2, start + step * 3];
    answer = start + step * 4;
  }

  const choices = new Set<number>([answer]);
  while (choices.size < 3) {
    const delta = (Math.floor(Math.random() * 4) + 1) * (Math.random() > 0.5 ? 1 : -1);
    choices.add(Math.max(1, answer + delta));
  }
  return {
    prompt: `${seq.join(', ')}, ?`,
    answer,
    lanes: Array.from(choices).sort(() => Math.random() - 0.5),
  };
}

interface RewardMiniGameProps {
  highScores: { numberBlaster: number; patternDash: number };
  soundEnabled: boolean;
  onComplete: (gameId: GameChoice, earnedScore: number) => void;
  onSkip: () => void;
}

export default function RewardMiniGame({
  highScores,
  soundEnabled,
  onComplete,
  onSkip,
}: RewardMiniGameProps) {
  const [selectedGame, setSelectedGame] = useState<GameChoice | null>(null);
  const [timeLeft, setTimeLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [blasterFailedImg, setBlasterFailedImg] = useState(false);
  const [patternFailedImg, setPatternFailedImg] = useState(false);

  const [blasterHud, setBlasterHud] = useState<MathChallenge>(() => makeMathChallenge());
  const [patternHud, setPatternHud] = useState<PatternChallenge>(() => makePatternChallenge());
  const [playerLane, setPlayerLane] = useState(1);
  const [gateProgress, setGateProgress] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const scoreRef = useRef(0);
  const finishedRef = useRef(false);

  const blasterRef = useRef<{
    shipX: number;
    lasers: Laser[];
    asteroids: Asteroid[];
    particles: Particle[];
    challenge: MathChallenge;
    cooldown: number;
  }>({
    shipX: 320,
    lasers: [],
    asteroids: [],
    particles: [],
    challenge: makeMathChallenge(),
    cooldown: 0,
  });

  const patternRef = useRef<{
    lane: number;
    progress: number;
    speed: number;
    challenge: PatternChallenge;
  }>({
    lane: 1,
    progress: 0,
    speed: 9.5,
    challenge: makePatternChallenge(),
  });

  const spawnBlasterWave = useCallback((challenge: MathChallenge) => {
    const xs = [100, 248, 392, 540];
    blasterRef.current.asteroids = challenge.choices.map((val, idx) => ({
      x: xs[idx] + (Math.random() * 24 - 12),
      y: 42 + (idx % 2) * 30,
      vy: 14 + Math.random() * 5,
      value: val,
      radius: 29,
    }));
  }, []);

  const launchGame = useCallback((choice: GameChoice) => {
    setScore(0);
    setTimeLeft(60);
    setFinished(false);
    setFeedback('');
    scoreRef.current = 0;
    finishedRef.current = false;
    setSelectedGame(choice);
  }, []);

  // Countdown timer
  useEffect(() => {
    if (!selectedGame || finished) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishedRef.current = true;
          setFinished(true);
          playSound('finish', soundEnabled);
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedGame, finished, soundEnabled]);

  const handleCloseGame = useCallback(() => {
    if (selectedGame && scoreRef.current > 0) {
      onComplete(selectedGame, scoreRef.current);
    } else {
      onSkip();
    }
  }, [onComplete, onSkip, selectedGame]);

  // Menu, Escape & End shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCloseGame();
        return;
      }
      if (!selectedGame) {
        if (e.key === '1') {
          e.preventDefault();
          launchGame('blaster');
        } else if (e.key === '2') {
          e.preventDefault();
          launchGame('pattern');
        }
        return;
      }
      if (finished && e.key === 'Enter') {
        e.preventDefault();
        onComplete(selectedGame, scoreRef.current);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedGame, finished, launchGame, onComplete, handleCloseGame]);

  // NUMBER BLASTER loop
  useEffect(() => {
    if (selectedGame !== 'blaster') return;
    const first = makeMathChallenge();
    blasterRef.current = {
      shipX: 320,
      lasers: [],
      asteroids: [],
      particles: [],
      challenge: first,
      cooldown: 0,
    };
    setBlasterHud(first);
    spawnBlasterWave(first);

    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.key] = true;
      if ((e.key === ' ' || e.key === 'ArrowUp') && !finishedRef.current) {
        e.preventDefault();
        if (blasterRef.current.cooldown <= 0) {
          blasterRef.current.lasers.push({ x: blasterRef.current.shipX, y: 312 });
          blasterRef.current.cooldown = 0.22;
          playSound('laser', soundEnabled);
        }
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.key] = false;
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      if (finishedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const st = blasterRef.current;
      if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);

      if (keysRef.current.ArrowLeft || keysRef.current.a || keysRef.current.A) {
        st.shipX = Math.max(42, st.shipX - 240 * dt);
      }
      if (keysRef.current.ArrowRight || keysRef.current.d || keysRef.current.D) {
        st.shipX = Math.min(598, st.shipX + 240 * dt);
      }

      st.lasers = st.lasers
        .map((l) => ({ ...l, y: l.y - 520 * dt }))
        .filter((l) => l.y > -12);

      st.particles = st.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * (dt * 60),
          y: p.y + p.vy * (dt * 60),
          life: p.life - 2.2 * dt,
        }))
        .filter((p) => p.life > 0);

      let resetWave = false;
      for (const a of st.asteroids) {
        a.y += a.vy * dt;
        if (a.y > 332) resetWave = true;
      }

      let hitRight = false;
      for (let li = st.lasers.length - 1; li >= 0; li -= 1) {
        const l = st.lasers[li];
        for (let ai = st.asteroids.length - 1; ai >= 0; ai -= 1) {
          const a = st.asteroids[ai];
          if (Math.hypot(l.x - a.x, l.y - a.y) < a.radius + 7) {
            st.lasers.splice(li, 1);
            const burstColor = a.value === st.challenge.answer ? '#34d399' : '#fb7185';
            for (let k = 0; k < 10; k += 1) {
              const angle = (Math.PI * 2 * k) / 10;
              st.particles.push({
                x: a.x,
                y: a.y,
                vx: Math.cos(angle) * (2 + Math.random() * 2.5),
                vy: Math.sin(angle) * (2 + Math.random() * 2.5),
                life: 1,
                color: burstColor,
              });
            }
            if (a.value === st.challenge.answer) {
              hitRight = true;
            } else {
              scoreRef.current = Math.max(0, scoreRef.current - 2);
              setScore(scoreRef.current);
              setFeedback('Missed target (−2 pts)');
              playSound('miss', soundEnabled);
              st.asteroids.splice(ai, 1);
            }
            break;
          }
        }
      }

      if (hitRight || resetWave) {
        if (hitRight) {
          scoreRef.current += 10;
          setScore(scoreRef.current);
          setFeedback('Direct hit! +10 pts');
          playSound('hit', soundEnabled);
        } else {
          setFeedback('New wave incoming');
        }
        const next = makeMathChallenge();
        st.challenge = next;
        st.lasers = [];
        setBlasterHud(next);
        spawnBlasterWave(next);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, 640, 360);

          // Starfield
          ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
          for (let s = 0; s < 32; s += 1) {
            ctx.fillRect((s * 89) % 640, (s * 53) % 340, 2, 2);
          }

          // Particles
          for (const p of st.particles) {
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;

          // Lasers
          ctx.fillStyle = '#38bdf8';
          for (const l of st.lasers) {
            ctx.fillRect(l.x - 3, l.y - 14, 6, 18);
          }

          // Asteroids
          for (const a of st.asteroids) {
            ctx.beginPath();
            ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2);
            ctx.fillStyle = '#1e293b';
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.strokeStyle = '#f59e0b';
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.font = '700 18px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(a.value), a.x, a.y);
          }

          // Ship
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.moveTo(st.shipX, 310);
          ctx.lineTo(st.shipX - 20, 344);
          ctx.lineTo(st.shipX, 336);
          ctx.lineTo(st.shipX + 20, 344);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(st.shipX, 326, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current = {};
    };
  }, [selectedGame, spawnBlasterWave, soundEnabled]);

  // PATTERN DASH loop
  useEffect(() => {
    if (selectedGame !== 'pattern') return;
    const first = makePatternChallenge();
    patternRef.current = {
      lane: 1,
      progress: 0,
      speed: 9.5,
      challenge: first,
    };
    setPatternHud(first);
    setPlayerLane(1);
    setGateProgress(0);

    const onDown = (e: KeyboardEvent) => {
      if (finishedRef.current) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        patternRef.current.lane = Math.max(0, patternRef.current.lane - 1);
        setPlayerLane(patternRef.current.lane);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        patternRef.current.lane = Math.min(2, patternRef.current.lane + 1);
        setPlayerLane(patternRef.current.lane);
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        patternRef.current.lane = Number(e.key) - 1;
        setPlayerLane(patternRef.current.lane);
      }
    };
    window.addEventListener('keydown', onDown);

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      if (finishedRef.current) return;
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const st = patternRef.current;
      st.progress += st.speed * dt;

      if (st.progress >= 88) {
        const chosen = st.challenge.lanes[st.lane];
        if (chosen === st.challenge.answer) {
          scoreRef.current += 10;
          st.speed = Math.min(15, st.speed + 0.5);
          setFeedback('Right gate! +10 pts');
          playSound('hit', soundEnabled);
        } else {
          scoreRef.current = Math.max(0, scoreRef.current - 2);
          setFeedback(`Answer was ${st.challenge.answer} (−2 pts)`);
          playSound('miss', soundEnabled);
        }
        setScore(scoreRef.current);
        const next = makePatternChallenge();
        st.challenge = next;
        st.progress = 0;
        setPatternHud(next);
      }

      setGateProgress(st.progress);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onDown);
    };
  }, [selectedGame, soundEnabled]);

  // Game Selector Screen
  if (!selectedGame) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-3xl w-full p-8 border border-slate-200 shadow-2xl animate-settle">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-amber-700 mb-1">
                5 correct answers reached · 60-second break
              </p>
              <h2 className="text-3xl font-bold text-slate-900 tracking-tight">
                Choose your reward game
              </h2>
              <p className="text-slate-600 mt-1 text-sm">
                Play calmly for 60 seconds, or close anytime to return straight to your lesson.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCloseGame}
              aria-label="Skip game and return to study"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <X className="w-4 h-4" />
              Skip
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            <button
              type="button"
              onClick={() => launchGame('blaster')}
              className="group flex flex-col text-left rounded-xl border border-slate-200 hover:border-blue-500 overflow-hidden bg-slate-50 hover:bg-blue-50/40 transition-colors"
            >
              <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
                {!blasterFailedImg ? (
                  <img
                    src={blasterArt}
                    alt="Emerald starship blasting golden math asteroids"
                    referrerPolicy="no-referrer"
                    onError={() => setBlasterFailedImg(true)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-blue-950">
                    <Rocket className="w-12 h-12 text-amber-400" />
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-lg font-bold text-slate-900">Number Blaster</h3>
                    <kbd className="keycap px-2 py-0.5 text-xs font-semibold rounded bg-white border border-slate-300 text-slate-700">
                      1
                    </kbd>
                  </div>
                  <p className="text-sm text-slate-600">
                    Move with Arrow Left / Right and press Space to blast the matching math asteroid.
                  </p>
                </div>
                <p className="text-xs font-semibold text-slate-500 tabular-nums">
                  Best score: {highScores.numberBlaster} pts
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => launchGame('pattern')}
              className="group flex flex-col text-left rounded-xl border border-slate-200 hover:border-emerald-500 overflow-hidden bg-slate-50 hover:bg-emerald-50/40 transition-colors"
            >
              <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
                {!patternFailedImg ? (
                  <img
                    src={patternArt}
                    alt="Space rover racing through glowing number pattern gates"
                    referrerPolicy="no-referrer"
                    onError={() => setPatternFailedImg(true)}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-emerald-950">
                    <Zap className="w-12 h-12 text-emerald-400" />
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h3 className="text-lg font-bold text-slate-900">Pattern Dash</h3>
                    <kbd className="keycap px-2 py-0.5 text-xs font-semibold rounded bg-white border border-slate-300 text-slate-700">
                      2
                    </kbd>
                  </div>
                  <p className="text-sm text-slate-600">
                    Switch lanes with Arrow Up / Down (or 1–3) to steer into the next number in the sequence.
                  </p>
                </div>
                <p className="text-xs font-semibold text-slate-500 tabular-nums">
                  Best score: {highScores.patternDash} pts
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 text-slate-100 rounded-2xl max-w-3xl w-full p-6 border border-slate-700 shadow-2xl">
        {/* Top Game HUD */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white whitespace-nowrap">
              {selectedGame === 'blaster' ? 'Number Blaster' : 'Pattern Dash'}
            </h2>
            {feedback && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-sm font-medium text-sky-300">{feedback}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold tabular-nums">
            <span className="text-emerald-400">Score: {score}</span>
            <span className={timeLeft <= 10 ? 'text-rose-400' : 'text-amber-300'}>
              Time: {timeLeft}s
            </span>
            <button
              type="button"
              onClick={handleCloseGame}
              aria-label="Close game and return to study"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Close
            </button>
          </div>
        </div>

        {/* Time progress bar */}
        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden mb-5">
          <div
            className="h-full bg-amber-400 transition-transform duration-1000 origin-left"
            style={{ transform: `scaleX(${Math.max(0, timeLeft / 60)})` }}
          />
        </div>

        {finished ? (
          <div className="py-12 text-center">
            <Trophy className="w-14 h-14 text-amber-400 mx-auto mb-3" />
            <h3 className="text-3xl font-bold text-white mb-2">Time is up</h3>
            <p className="text-slate-300 text-base mb-6 tabular-nums">
              You scored <strong className="text-amber-300">{score} points</strong> and earned{' '}
              <strong className="text-emerald-400">+{Math.round(score / 2)} bonus XP</strong>.
            </p>
            <button
              type="button"
              onClick={() => onComplete(selectedGame, score)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap"
            >
              Return to Study
              <ArrowRight className="w-4 h-4" />
              <kbd className="keycap ml-1 px-1.5 py-0.5 rounded bg-slate-950/15 text-xs">
                Enter
              </kbd>
            </button>
          </div>
        ) : selectedGame === 'blaster' ? (
          <div>
            <div className="flex items-center justify-between px-4 py-3 mb-3 rounded-xl bg-slate-800 border border-slate-700">
              <span className="text-sm text-slate-300">Blast the correct answer</span>
              <span className="text-2xl font-bold text-amber-300 font-mono tabular-nums">
                {blasterHud.prompt}
              </span>
            </div>
            <canvas
              ref={canvasRef}
              width={640}
              height={360}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 block"
            />
            <p className="text-center text-xs text-slate-400 mt-3">
              Move: Arrow Left / Right (or A / D) · Fire: Space or Arrow Up
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between px-4 py-3 mb-4 rounded-xl bg-slate-800 border border-slate-700">
              <span className="text-sm text-slate-300">Steer into the next number</span>
              <span className="text-2xl font-bold text-emerald-300 font-mono tabular-nums">
                {patternHud.prompt}
              </span>
            </div>

            <div className="bg-slate-950 rounded-xl border border-slate-700 p-4 space-y-3">
              {[0, 1, 2].map((laneIdx) => (
                <button
                  key={laneIdx}
                  type="button"
                  onClick={() => {
                    patternRef.current.lane = laneIdx;
                    setPlayerLane(laneIdx);
                  }}
                  className={`relative w-full h-20 rounded-lg border flex items-center px-4 text-left overflow-hidden transition-colors ${
                    playerLane === laneIdx
                      ? 'bg-emerald-950/60 border-emerald-400'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span className="keycap text-xs font-semibold text-slate-400 mr-4">
                    Lane {laneIdx + 1}
                  </span>

                  {playerLane === laneIdx && (
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs">
                      <Rocket className="w-4 h-4" />
                      Rover
                    </span>
                  )}

                  <div
                    className="absolute top-2 bottom-2 w-20 rounded-lg bg-amber-400 text-slate-950 font-mono font-bold text-xl flex items-center justify-center border-2 border-amber-200 tabular-nums"
                    style={{ right: `${gateProgress * 0.8}%` }}
                  >
                    {patternHud.lanes[laneIdx]}
                  </div>
                </button>
              ))}
            </div>

            <p className="text-center text-xs text-slate-400 mt-3">
              Switch lanes: Arrow Up / Down (or W / S, or keys 1–3)
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
