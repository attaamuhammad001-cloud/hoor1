// Procedural Web Audio API synthesizer for the 3D Grand Lucky Draw (zero external audio files)

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/** Crystalline chime when switching 3D prize models */
export function playPrizeSelectSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    playTone(ctx, 587.33, 0, 0.22, 0.08, 'triangle');
    playTone(ctx, 880.0, 0.055, 0.28, 0.07, 'sine');
    playTone(ctx, 1318.51, 0.11, 0.34, 0.045, 'sine');
  } catch {
    // ignore
  }
}

/** Subtle precision detent tick for zoom / reset camera controls */
export function playZoomTickSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    playTone(ctx, 740, 0, 0.06, 0.035, 'triangle');
  } catch {
    // ignore
  }
}

/** Triumphant gold-coin arpeggio when tickets are purchased */
export function playBuyTicketSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      playTone(ctx, f, idx * 0.065, 0.42, 0.085, idx % 2 === 0 ? 'triangle' : 'sine');
    });
    // Sparkle tail
    playTone(ctx, 1567.98, 0.35, 0.55, 0.05, 'sine');
    playTone(ctx, 2093.0, 0.42, 0.65, 0.035, 'sine');
  } catch {
    // ignore
  }
}

/** Regal fanfare chord when opening announced winners */
export function playWinnerFanfareSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    playTone(ctx, 392.0, 0, 0.45, 0.06, 'triangle');
    playTone(ctx, 523.25, 0.09, 0.5, 0.07, 'triangle');
    playTone(ctx, 659.25, 0.18, 0.55, 0.07, 'triangle');
    playTone(ctx, 783.99, 0.27, 0.72, 0.085, 'sine');
    playTone(ctx, 1046.5, 0.27, 0.85, 0.065, 'sine');
  } catch {
    // ignore
  }
}

/** Soft low thud when an action fails (e.g. insufficient balance) */
export function playLuckyErrorSound() {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // ignore
  }
}
