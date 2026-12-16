import { isSoundMuted } from '@/lib/audio/sound-8bit';

type Note = [hz: number, delay: number, duration: number, endHz?: number, wave?: OscillatorType];
let audio: AudioContext | undefined;
let lastCoin = -Infinity;

function play(notes: Note[], coin = false): void {
  if (typeof window === 'undefined' || isSoundMuted()) return;
  try {
    const Audio = window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Audio) return;
    if (!audio || audio.state === 'closed') audio = new Audio();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    const now = audio.currentTime;
    if (coin && now >= lastCoin && now - lastCoin < 0.035) return;
    if (coin) lastCoin = now;
    for (const [hz, delay, duration, endHz, wave = 'square'] of notes) {
      const start = now + delay + 0.005;
      const end = start + duration;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(hz, start);
      if (endHz) osc.frequency.exponentialRampToValueAtTime(endHz, end);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(wave === 'triangle' ? 0.1 : 0.055, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(end + 0.01);
    }
  } catch {
    // Audio may be blocked by autoplay policy or unavailable on embedded devices.
  }
}

export function playJumpSfx(): void {
  play([[294, 0, 0.15, 820], [392, 0.02, 0.16, 1046, 'triangle']]);
}

export function playDoubleJumpSfx(): void {
  play([[784, 0, 0.11, 1175], [1319, 0.065, 0.19, 1760, 'triangle']]);
}

export function playCoinSfx(): void {
  play([[987.77, 0, 0.07], [1318.51, 0.065, 0.24]], true);
}

export function playPortalSfx(): void {
  play([523, 659, 784, 988, 1047, 1319, 1568].map((hz, i) =>
    [hz, i * 0.044, 0.23, hz * 1.25, 'triangle']));
}

export function playGateOpenSfx(): void {
  play([[1800, 0, 0.09, 140, 'sawtooth'], [523, 0.06, 0.28],
    [659, 0.1, 0.32], [784, 0.14, 0.36], [1047, 0.19, 0.46, 1568, 'triangle']]);
}
