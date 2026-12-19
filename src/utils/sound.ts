let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.08,
  delay = 0,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const start = ctx.currentTime + delay;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playSound(
  cue: 'select' | 'correct' | 'wrong' | 'hint' | 'levelUp' | 'arcadeUnlock' | 'laser' | 'hit' | 'miss' | 'finish',
  enabled: boolean
): void {
  if (!enabled) return;
  switch (cue) {
    case 'select':
      playTone(460, 0.06, 'sine', 0.04);
      break;
    case 'correct':
      playTone(523.25, 0.14, 'triangle', 0.09, 0);
      playTone(659.25, 0.16, 'triangle', 0.09, 0.08);
      playTone(783.99, 0.24, 'triangle', 0.08, 0.16);
      break;
    case 'wrong':
      playTone(260, 0.16, 'sine', 0.07, 0, 210);
      playTone(200, 0.22, 'sine', 0.06, 0.11, 175);
      break;
    case 'hint':
      playTone(587.33, 0.12, 'sine', 0.06, 0);
      playTone(880, 0.18, 'sine', 0.05, 0.07);
      break;
    case 'levelUp':
      playTone(523.25, 0.12, 'triangle', 0.09, 0);
      playTone(659.25, 0.12, 'triangle', 0.09, 0.09);
      playTone(783.99, 0.12, 'triangle', 0.09, 0.18);
      playTone(1046.5, 0.28, 'triangle', 0.1, 0.27);
      break;
    case 'arcadeUnlock':
      playTone(440, 0.1, 'square', 0.04, 0);
      playTone(554.37, 0.1, 'square', 0.04, 0.08);
      playTone(659.25, 0.1, 'square', 0.04, 0.16);
      playTone(880, 0.25, 'triangle', 0.08, 0.24);
      break;
    case 'laser':
      playTone(880, 0.09, 'sawtooth', 0.03, 0, 260);
      break;
    case 'hit':
      playTone(620, 0.09, 'triangle', 0.07, 0, 960);
      break;
    case 'miss':
      playTone(190, 0.15, 'sawtooth', 0.035, 0, 120);
      break;
    case 'finish':
      playTone(523.25, 0.15, 'triangle', 0.08, 0);
      playTone(659.25, 0.15, 'triangle', 0.08, 0.11);
      playTone(783.99, 0.15, 'triangle', 0.08, 0.22);
      playTone(1046.5, 0.35, 'triangle', 0.09, 0.33);
      break;
  }
}
