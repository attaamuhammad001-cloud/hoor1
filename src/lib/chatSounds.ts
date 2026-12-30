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
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.014);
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
  playTone(680, 0, 0.09, 'sine', 0.065);
  playTone(960, 0.05, 0.11, 'triangle', 0.06);
}

export function playChatReceiveSound(): void {
  if (isChatMuted()) return;
  playTone(587.33, 0, 0.14, 'sine', 0.08);
  playTone(880, 0.09, 0.16, 'sine', 0.075);
  playTone(1174.66, 0.18, 0.22, 'triangle', 0.055);
}

export function playChatOpenSound(): void {
  if (isChatMuted()) return;
  playTone(523.25, 0, 0.09, 'sine', 0.05);
  playTone(783.99, 0.06, 0.14, 'sine', 0.05);
}

export function playChatBlockedSound(): void {
  if (isChatMuted()) return;
  playTone(300, 0, 0.13, 'sawtooth', 0.045);
  playTone(210, 0.12, 0.18, 'sawtooth', 0.045);
}

export function playChatReactSound(): void {
  if (isChatMuted()) return;
  playTone(783.99, 0, 0.08, 'sine', 0.065);
  playTone(1046.5, 0.045, 0.11, 'triangle', 0.07);
  playTone(1318.5, 0.09, 0.13, 'sine', 0.05);
}

export function playChatMenuSound(): void {
  if (isChatMuted()) return;
  playTone(440, 0, 0.06, 'sine', 0.05);
  playTone(660, 0.035, 0.08, 'triangle', 0.045);
}

