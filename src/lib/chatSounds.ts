const CHAT_MUTE_STORAGE_KEY = 'hoor_chat_sounds_muted';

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

export function isChatMuted(): boolean {
  try {
    return localStorage.getItem(CHAT_MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setChatMuted(muted: boolean): void {
  try {
    localStorage.setItem(CHAT_MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  peakGain = 0.08,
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
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    // ignore audio errors
  }
}

export function playChatSendSound(): void {
  if (isChatMuted()) return;
  playTone(540, 0, 0.085, 'sine', 0.065, 920);
  playTone(1040, 0.045, 0.09, 'triangle', 0.05);
}

export function playChatReceiveSound(): void {
  if (isChatMuted()) return;
  playTone(659.25, 0, 0.12, 'sine', 0.085);
  playTone(987.77, 0.08, 0.15, 'sine', 0.08);
  playTone(1318.51, 0.17, 0.2, 'triangle', 0.05);
}

export function playChatOpenSound(): void {
  if (isChatMuted()) return;
  playTone(523.25, 0, 0.08, 'sine', 0.045);
  playTone(783.99, 0.055, 0.12, 'sine', 0.045);
}

export function playChatBlockedSound(): void {
  if (isChatMuted()) return;
  playTone(300, 0, 0.13, 'sawtooth', 0.045);
  playTone(210, 0.12, 0.18, 'sawtooth', 0.045);
}

export function playChatReactSound(): void {
  if (isChatMuted()) return;
  playTone(740, 0, 0.075, 'sine', 0.065, 1180);
  playTone(1479.98, 0.055, 0.12, 'triangle', 0.055);
}

export function playChatMenuSound(): void {
  if (isChatMuted()) return;
  playTone(430, 0, 0.05, 'sine', 0.045);
  playTone(650, 0.03, 0.065, 'triangle', 0.04);
}

export function playChatStatusSound(): void {
  if (isChatMuted()) return;
  playTone(587.33, 0, 0.11, 'sine', 0.06);
  playTone(880, 0.07, 0.14, 'sine', 0.06);
  playTone(1174.66, 0.14, 0.22, 'triangle', 0.045);
}

export function playChatTickSound(): void {
  if (isChatMuted()) return;
  playTone(760, 0, 0.045, 'sine', 0.032);
}
