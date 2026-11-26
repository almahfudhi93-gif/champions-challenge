// All sounds are synthesised with the Web Audio API — no files, works fully offline.
import { storage } from './storage';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = !!storage.prefs().muted;
let volume = storage.prefs().volume ?? 0.8;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export const audio = {
  unlock: () => void ac(),
  isMuted: () => muted,
  setMuted(m: boolean) {
    muted = m;
    if (master) master.gain.value = m ? 0 : volume;
    storage.savePrefs({ muted: m });
  },
  getVolume: () => volume,
  setVolume(v: number) {
    volume = v;
    if (master && !muted) master.gain.value = v;
    storage.savePrefs({ volume: v });
  },
};

type Osc = OscillatorType;
function tone(freq: number, start: number, dur: number, type: Osc = 'sine', gain = 0.3, endFreq?: number) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

let noiseBuf: AudioBuffer | null = null;
function noise(start: number, dur: number, gain = 0.3, filter: BiquadFilterType = 'bandpass', freq = 1200, q = 1, endFreq?: number) {
  const c = ac();
  if (!c || !master) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + start;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

/** Swelling noise envelope (crowd) */
function crowd(start: number, dur: number, gain = 0.25) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + start;
  [500, 1100, 2400].forEach((fr, i) => {
    if (!noiseBuf) noise(0, 0.01, 0.0001);
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = fr;
    f.Q.value = 0.8;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain / (i + 1), t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  });
}

const SOUNDS: Record<string, () => void> = {
  correct() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.08, 0.35, 'triangle', 0.28));
    tone(1568, 0.32, 0.6, 'sine', 0.12);
    noise(0.3, 0.5, 0.05, 'highpass', 6000);
  },
  wrong() {
    tone(196, 0, 0.55, 'sawtooth', 0.22, 110);
    tone(185, 0, 0.55, 'square', 0.12, 104);
  },
  timeup() {
    [0, 0.18, 0.36].forEach((s) => tone(880, s, 0.12, 'square', 0.15));
    tone(440, 0.56, 0.9, 'sawtooth', 0.22, 220);
  },
  tick() {
    tone(1600, 0, 0.05, 'square', 0.08);
  },
  tickUrgent() {
    tone(2000, 0, 0.07, 'square', 0.14);
    tone(1000, 0, 0.07, 'sine', 0.1);
  },
  bell() {
    // strong game-show buzzer + metallic bell partials
    tone(140, 0, 0.5, 'sawtooth', 0.25);
    tone(147, 0, 0.5, 'square', 0.12);
    [880, 2428, 4750, 7860].forEach((f, i) => tone(f, 0.02, 1.4 - i * 0.25, 'sine', 0.22 / (i + 1)));
    noise(0, 0.12, 0.2, 'highpass', 3000);
  },
  reveal() {
    noise(0, 0.6, 0.12, 'bandpass', 300, 2, 4000);
    [1318, 1760, 2637].forEach((f, i) => tone(f, 0.25 + i * 0.06, 0.4, 'sine', 0.08));
  },
  whoosh() {
    noise(0, 0.9, 0.25, 'bandpass', 200, 1.5, 3500);
    tone(55, 0, 0.9, 'sine', 0.35, 40);
  },
  bid() {
    tone(1200, 0, 0.08, 'triangle', 0.2);
    tone(1800, 0.06, 0.12, 'triangle', 0.18);
  },
  pass() {
    tone(500, 0, 0.18, 'triangle', 0.15, 300);
  },
  click() {
    tone(900, 0, 0.04, 'triangle', 0.1);
  },
  points() {
    [1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.05, 0.15, 'square', 0.06));
  },
  minus() {
    tone(330, 0, 0.25, 'triangle', 0.18, 200);
  },
  clue() {
    tone(660, 0, 0.12, 'sine', 0.2);
    tone(990, 0.1, 0.25, 'sine', 0.18);
  },
  applause() {
    for (let i = 0; i < 140; i++) {
      const s = Math.random() * 3.2;
      noise(s, 0.03 + Math.random() * 0.04, 0.1 + Math.random() * 0.12, 'bandpass', 1200 + Math.random() * 2500, 1.2);
    }
    crowd(0, 3.6, 0.08);
  },
  cheer() {
    crowd(0, 3, 0.3);
    for (let i = 0; i < 60; i++) {
      const s = 0.3 + Math.random() * 2.2;
      noise(s, 0.03, 0.08, 'bandpass', 1500 + Math.random() * 2000, 1.2);
    }
  },
  drumroll() {
    for (let i = 0; i < 48; i++) {
      const s = i * 0.06;
      noise(s, 0.07, 0.08 + (i / 48) * 0.22, 'bandpass', 220, 0.8);
    }
    noise(2.9, 1.8, 0.35, 'highpass', 5000); // cymbal
    tone(65, 2.9, 1, 'sine', 0.5, 40);
  },
  fanfare() {
    const n: [number, number, number][] = [
      [392, 0, 0.18], [523.25, 0.18, 0.18], [659.25, 0.36, 0.18], [783.99, 0.54, 0.5],
      [659.25, 1.06, 0.16], [783.99, 1.22, 0.9],
    ];
    n.forEach(([f, s, d]) => {
      tone(f, s, d, 'sawtooth', 0.12);
      tone(f * 2, s, d, 'triangle', 0.08);
    });
    tone(98, 0.54, 1.6, 'sawtooth', 0.12);
  },
  intro() {
    tone(55, 0, 1.6, 'sine', 0.5, 45);
    noise(0, 1.2, 0.2, 'bandpass', 150, 1, 5000);
    [[261.6, 1.0], [392, 1.0], [523.25, 1.0], [659.25, 1.0]].forEach(([f]) => tone(f, 1.0, 1.6, 'sawtooth', 0.07));
    [130.8, 196].forEach((f) => tone(f, 1.0, 1.8, 'triangle', 0.15));
    noise(1.0, 1.4, 0.18, 'highpass', 6000);
    [0, 0.25, 0.5].forEach((s) => tone(70, s, 0.3, 'sine', 0.5, 45));
  },
  roundIntro() {
    SOUNDS.whoosh();
    [[392, 0.5], [523.25, 0.65], [783.99, 0.8]].forEach(([f, s]) => tone(f, s, 0.5, 'sawtooth', 0.09));
    tone(65, 0.5, 1, 'sine', 0.4, 45);
  },
  pause() {
    tone(660, 0, 0.2, 'sine', 0.15, 440);
  },
};

export function play(name: string) {
  try {
    SOUNDS[name]?.();
  } catch {
    /* audio not available */
  }
}
