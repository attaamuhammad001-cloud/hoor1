let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.085,
  endFreq?: number,
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // ignore audio errors
  }
}

/** Crisp outgoing WhatsApp pop + subtle upward whoosh */
export function playChatSendSound(): void {
  playTone(460, 0, 0.075, 'sine', 0.07, 940);
  playTone(1080, 0.04, 0.085, 'triangle', 0.055, 1320);
}

/** Iconic warm double-chime incoming message notification */
export function playChatReceiveSound(): void {
  playTone(698.46, 0, 0.11, 'sine', 0.095);
  playTone(1046.5, 0.075, 0.14, 'sine', 0.09);
  playTone(1396.91, 0.155, 0.19, 'triangle', 0.055);
}

export function playChatOpenSound(): void {
  playTone(523.25, 0, 0.075, 'sine', 0.05);
  playTone(783.99, 0.05, 0.11, 'sine', 0.05);
}

export function playChatBlockedSound(): void {
  playTone(290, 0, 0.13, 'sawtooth', 0.05);
  playTone(205, 0.12, 0.18, 'sawtooth', 0.05);
}

export function playChatReactSound(): void {
  playTone(720, 0, 0.07, 'sine', 0.075, 1220);
  playTone(1567.98, 0.05, 0.11, 'triangle', 0.06);
}

export function playChatLikeSound(): void {
  playTone(587.33, 0, 0.08, 'sine', 0.075, 880);
  playTone(1174.66, 0.055, 0.13, 'triangle', 0.065);
}

export function playChatMenuSound(): void {
  playTone(460, 0, 0.048, 'sine', 0.05);
  playTone(690, 0.028, 0.065, 'triangle', 0.045);
}

export function playChatStatusSound(): void {
  playTone(587.33, 0, 0.1, 'sine', 0.065);
  playTone(880, 0.065, 0.13, 'sine', 0.065);
  playTone(1174.66, 0.13, 0.2, 'triangle', 0.05);
}

export function playChatTickSound(): void {
  playTone(780, 0, 0.045, 'sine', 0.04);
}
