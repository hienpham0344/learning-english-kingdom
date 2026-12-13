'use client';

const SOUND_MUTE_STORAGE_KEY = 'pt_sound_muted';
export const SOUND_MUTE_EVENT = 'pt-sound-mute-changed';

type OscWave = OscillatorType;

interface ToneNote {
  freq: number;
  endFreq?: number;
  startOffset: number;
  duration: number;
  type?: OscWave;
  gain?: number;
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function isSoundMuted(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(SOUND_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(SOUND_MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    window.dispatchEvent(
      new CustomEvent<boolean>(SOUND_MUTE_EVENT, { detail: muted }),
    );
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    playClick();
  }
  return next;
}

function playSequence(notes: ToneNote[]): void {
  if (isSoundMuted()) {
    return;
  }
  const ctx = getAudioContext();
  if (!ctx) {
    return;
  }

  const baseTime = ctx.currentTime + 0.005;

  for (const note of notes) {
    try {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = note.type ?? 'square';
      const startTime = baseTime + note.startOffset;
      const stopTime = startTime + note.duration;
      const peakGain = note.gain ?? 0.09;

      osc.frequency.setValueAtTime(Math.max(20, note.freq), startTime);
      if (note.endFreq && note.endFreq !== note.freq) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, note.endFreq),
          stopTime,
        );
      }

      gainNode.gain.setValueAtTime(0.0001, startTime);
      gainNode.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, stopTime);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(stopTime + 0.01);
    } catch {
      // Never throw on WebAudio quirks
    }
  }
}

/** Crisp 8-bit menu cursor click */
export function playClick(): void {
  playSequence([
    { freq: 880, endFreq: 1175, startOffset: 0, duration: 0.042, type: 'square', gain: 0.055 },
  ]);
}

/** 16-bit RPG sword slash + bright monster hit impact */
export function playSwordHit(): void {
  playSequence([
    // Whoosh slash sweep
    { freq: 920, endFreq: 240, startOffset: 0, duration: 0.075, type: 'sawtooth', gain: 0.08 },
    // Crisp retro hit chord
    { freq: 523.25, startOffset: 0.055, duration: 0.065, type: 'square', gain: 0.085 },
    { freq: 783.99, startOffset: 0.1, duration: 0.075, type: 'square', gain: 0.085 },
    { freq: 1046.5, startOffset: 0.145, duration: 0.12, type: 'triangle', gain: 0.11 },
  ]);
}

/** Rising 8-bit combo fire streak power-up arpeggio */
export function playComboUp(): void {
  playSequence([
    { freq: 659.25, startOffset: 0, duration: 0.06, type: 'square', gain: 0.07 },
    { freq: 830.61, startOffset: 0.055, duration: 0.06, type: 'square', gain: 0.075 },
    { freq: 987.77, startOffset: 0.11, duration: 0.065, type: 'square', gain: 0.08 },
    { freq: 1318.51, startOffset: 0.165, duration: 0.15, type: 'square', gain: 0.09 },
  ]);
}

/** Retro heart-loss / monster counter-attack thud */
export function playHurt(): void {
  playSequence([
    { freq: 260, endFreq: 135, startOffset: 0, duration: 0.11, type: 'sawtooth', gain: 0.1 },
    { freq: 185, endFreq: 92, startOffset: 0.1, duration: 0.18, type: 'square', gain: 0.095 },
  ]);
}

/** Classic 8-bit RPG stage-clear victory fanfare */
export function playVictoryFanfare(): void {
  playSequence([
    // Triplet fanfare lead: C5 - C5 - C5 - C5 - Ab4 - Bb4 - C5 - Bb4 - C5!
    { freq: 523.25, startOffset: 0.0, duration: 0.09, type: 'square', gain: 0.09 },
    { freq: 523.25, startOffset: 0.11, duration: 0.09, type: 'square', gain: 0.09 },
    { freq: 523.25, startOffset: 0.22, duration: 0.09, type: 'square', gain: 0.09 },
    { freq: 523.25, startOffset: 0.33, duration: 0.24, type: 'square', gain: 0.1 },
    { freq: 415.3, startOffset: 0.6, duration: 0.2, type: 'square', gain: 0.095 },
    { freq: 466.16, startOffset: 0.82, duration: 0.2, type: 'square', gain: 0.095 },
    { freq: 523.25, startOffset: 1.04, duration: 0.13, type: 'square', gain: 0.1 },
    { freq: 466.16, startOffset: 1.2, duration: 0.11, type: 'square', gain: 0.09 },
    { freq: 523.25, startOffset: 1.33, duration: 0.48, type: 'square', gain: 0.11 },
    // Harmony support
    { freq: 329.63, startOffset: 0.33, duration: 0.24, type: 'triangle', gain: 0.08 },
    { freq: 392.0, startOffset: 1.33, duration: 0.48, type: 'triangle', gain: 0.09 },
  ]);
}

/** Impact, a short rest, then a descending phrase on the upward pop. */
export function playMarioDeath(): void {
  playSequence([
    { freq: 493.88, endFreq: 698.46, startOffset: 0, duration: 0.09, type: 'square', gain: 0.095 },
    { freq: 698.46, startOffset: 0.33, duration: 0.08, type: 'square', gain: 0.09 },
    { freq: 698.46, startOffset: 0.43, duration: 0.07, type: 'square', gain: 0.075 },
    { freq: 698.46, startOffset: 0.53, duration: 0.14, type: 'square', gain: 0.09 },
    { freq: 659.25, startOffset: 0.69, duration: 0.09, type: 'square', gain: 0.085 },
    { freq: 587.33, startOffset: 0.8, duration: 0.09, type: 'square', gain: 0.08 },
    { freq: 523.25, startOffset: 0.91, duration: 0.12, type: 'square', gain: 0.085 },
    { freq: 329.63, startOffset: 1.05, duration: 0.09, type: 'square', gain: 0.075 },
    { freq: 261.63, startOffset: 1.16, duration: 0.22, type: 'square', gain: 0.085 },
    { freq: 174.61, startOffset: 0.33, duration: 0.16, type: 'triangle', gain: 0.09 },
    { freq: 261.63, startOffset: 0.53, duration: 0.14, type: 'triangle', gain: 0.075 },
    { freq: 196, startOffset: 0.69, duration: 0.19, type: 'triangle', gain: 0.08 },
    { freq: 164.81, startOffset: 0.91, duration: 0.12, type: 'triangle', gain: 0.08 },
    { freq: 130.81, startOffset: 1.16, duration: 0.22, type: 'triangle', gain: 0.1 },
  ]);
}

/** Sympathetic 8-bit defeat motif when 0 hearts remain */
export function playDefeat(): void {
  playSequence([
    { freq: 392.0, startOffset: 0.0, duration: 0.18, type: 'triangle', gain: 0.11 },
    { freq: 369.99, startOffset: 0.2, duration: 0.18, type: 'triangle', gain: 0.11 },
    { freq: 349.23, startOffset: 0.4, duration: 0.18, type: 'triangle', gain: 0.11 },
    { freq: 329.63, endFreq: 293.66, startOffset: 0.6, duration: 0.44, type: 'sawtooth', gain: 0.075 },
  ]);
}
