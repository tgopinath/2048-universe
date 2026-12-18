'use client';
// Original arcade sounds synthesized with WebAudio — no audio files, no licences, works offline.
import { getData } from './store';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: ReturnType<typeof setInterval> | null = null;
let stuckCheck: ReturnType<typeof setTimeout> | null = null;

let musicWanted = false; // the game screen asked for music; it plays whenever sound is allowed

function build(): AudioContext | null {
  const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicGain = null; // re-made on the new context by setMusic
  return ctx;
}

/** The audio context, woken up if the phone paused it. iOS can leave it 'suspended' or
 *  'interrupted' after a screen change, a call, another app's audio or the app going to the
 *  background — so any state other than 'running' gets a resume. */
function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx || ctx.state === 'closed') build();
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

/** Throw the context away and make a fresh one (from a tap) when iOS will not resume it. */
function rebuild() {
  const old = ctx;
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  ctx = null; master = null; musicGain = null;
  try { old?.close(); } catch {}
  ac();
  if (musicWanted) setMusic(true);
}

function vol() {
  const s = getData().settings;
  return s.muted ? 0 : s.sfx;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', gain = 0.2, delay = 0, slide?: number) {
  const c = ac();
  if (!c || !master) return;
  const v = vol();
  if (!v) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain * v, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, gain = 0.08, hp = 2000) {
  const c = ac();
  if (!c || !master) return;
  const v = vol();
  if (!v) return;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = c.createGain();
  g.gain.value = gain * v;
  src.connect(f).connect(g).connect(master);
  src.start();
}

/** A soft piano note: hammer tap + a few slightly stretched partials that ring and fade. */
function piano(freq: number, gain = 0.16, delay = 0, dur = 1.1) {
  const c = ac();
  if (!c || !master) return;
  const v = vol();
  if (!v) return;
  const t = c.currentTime + delay;
  const out = c.createGain();
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(9000, freq * 7), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.5), t + dur); // tone darkens as it fades
  out.connect(lp).connect(master);
  // partial: [multiple, level, decay factor] — upper partials die faster, slight stretch like real strings
  const partials: [number, number, number][] = [[1, 1, 1], [2.003, 0.45, 0.7], [3.01, 0.22, 0.5], [4.02, 0.1, 0.35], [5.04, 0.05, 0.25]];
  for (const [m, lvl, dk] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * m, t);
    const d = dur * dk;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * lvl * v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(gain * lvl * v * 0.35, t + 0.09 + d * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + d + 0.03);
  }
  // hammer: a tiny felt thump
  const len = Math.floor(c.sampleRate * 0.025);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 1.2;
  const hg = c.createGain();
  hg.gain.value = gain * 0.25 * v;
  src.connect(bp).connect(hg).connect(master);
  src.start(t);
}

/** Keys a slide can play: C major pentatonic C4…C6, in semitones from C4. */
const SLIDE_KEYS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
let lastKey = -1;

/** Notes for merges, 2 → C5 rising along a major pentatonic scale so any run sounds musical. */
const PENTA = [0, 2, 4, 7, 9];
function mergeNote(value: number) {
  const step = Math.max(0, Math.round(Math.log2(Math.max(2, value))) - 1); // 2→0, 4→1, 8→2 …
  const semis = 12 * Math.floor(step / 5) + PENTA[step % 5];
  return 523.25 * Math.pow(2, Math.min(semis, 36) / 12);
}

export const sfx = {
  /** slide: a random piano key each time, never the same one twice in a row. Keys come from the
   *  C major pentatonic (C D E G A over two octaves) so any random run still sounds musical. */
  pianoKey: () => {
    let k = Math.floor(Math.random() * SLIDE_KEYS.length);
    if (k === lastKey) k = (k + 1 + Math.floor(Math.random() * (SLIDE_KEYS.length - 1))) % SLIDE_KEYS.length;
    lastKey = k;
    piano(261.63 * Math.pow(2, SLIDE_KEYS[k] / 12), 0.15, 0, 0.9);
  },
  /** One move's sound, by the chosen style.
   *  piano: a random piano key per slide, merges are felt (haptic) not heard.
   *  glass: the original set — a soft swish per slide, a glass clink per merge, a whoosh from 256. */
  slide: (bestMerge = 0) => {
    if ((getData().settings.soundStyle ?? 'piano') === 'piano') { sfx.pianoKey(); return; }
    if (bestMerge >= 256) { sfx.bigMerge(bestMerge); sfx.glassMerge(bestMerge); }
    else if (bestMerge) sfx.glassMerge(bestMerge);
    else noise(0.05, 0.05, 3000);
  },
  /** the original merge: a bright struck glass tone with inharmonic overtones, rising with the tile value */
  glassMerge: (value: number) => {
    const n = Math.log2(Math.max(2, value));
    const f = 1050 * Math.pow(2, n / 12);
    tone(f, 0.22, 'sine', 0.13);
    tone(f * 2.76, 0.12, 'sine', 0.05, 0.004);
    tone(f * 5.4, 0.06, 'sine', 0.025, 0.006);
    noise(0.018, 0.03, 7000);
  },
  /** forget the last key (new game) */
  resetKeys: () => { lastKey = -1; },
  /** merge: one piano note per merge, higher for bigger tiles (2+2 → C5, 4+4 → D5, 8+8 → E5 …) */
  merge: (value: number) => {
    const f = mergeNote(value);
    piano(f, 0.17);
    if (value >= 128) piano(f / 2, 0.07, 0.004); // big tiles get an octave underneath
  },
  /** many panes breaking: a crash of high noise and falling tinkles */
  shatter: () => {
    noise(0.28, 0.16, 3500);
    [2400, 3100, 1900, 2750, 2200, 3500].forEach((f, i) => tone(f, 0.16, 'sine', 0.06, 0.04 + i * 0.045));
  },
  bigMerge: (value: number) => {
    const n = Math.log2(value);
    const f = 260 * Math.pow(2, (n - 6) / 3);
    tone(f, 0.35, 'sawtooth', 0.1, 0, f * 2);
    tone(f * 2, 0.3, 'triangle', 0.12, 0.05);
    noise(0.2, 0.05, 6000);
  },
  milestone: () => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.16, i * 0.09));
    tone(130, 1.2, 'sawtooth', 0.08, 0, 520);
  },
  blast: () => { noise(0.35, 0.25, 200); tone(90, 0.3, 'square', 0.12, 0, 40); },
  invalid: () => tone(110, 0.08, 'square', 0.06),
  tick: () => tone(1200, 0.05, 'square', 0.06),
  warn: () => { tone(880, 0.12, 'square', 0.1); tone(880, 0.12, 'square', 0.1, 0.18); },
  countdown: (final = false) => tone(final ? 1320 : 660, final ? 0.35 : 0.15, 'square', 0.12),
  victory: () => [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.16, i * 0.11)),
  defeat: () => [440, 349, 294, 220].forEach((f, i) => tone(f, 0.32, 'sawtooth', 0.07, i * 0.14)),
  achievement: () => { tone(988, 0.15, 'sine', 0.15); tone(1319, 0.35, 'sine', 0.15, 0.12); },
  click: () => tone(700, 0.03, 'sine', 0.06),
  /** Call from every tap: iOS only lets audio start inside a user gesture. Creates/resumes the
   *  context and plays one silent sample. If iOS still keeps it stopped a moment later, the
   *  context is rebuilt. Returns true when audio is running. */
  unlock: (): boolean => {
    if (typeof navigator !== 'undefined') {
      // iPhone: play game sounds even when the ringer switch is on silent
      const as = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (as) try { if (as.type !== 'playback') as.type = 'playback'; } catch {}
    }
    const c = ac();
    if (!c || !master) return false;
    if (c.state === 'running') return true;
    try {
      const b = c.createBuffer(1, 1, 22050);
      const src = c.createBufferSource();
      src.buffer = b; src.connect(master); src.start(0);
    } catch {}
    if (!stuckCheck) {
      stuckCheck = setTimeout(() => {
        stuckCheck = null;
        if (ctx && ctx.state !== 'running' && !document.hidden) rebuild();
      }, 500);
    }
    return false;
  },
  /** App came back to the front: wake the context (a tap will finish the job on iOS). */
  wake: () => { if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); },
};

/** Gentle generative synthwave pad + arpeggio. */
export function setMusic(on: boolean) {
  musicWanted = on;
  const c = ac();
  if (!c || !master) return;
  const s = getData().settings;
  if (!musicGain) { musicGain = c.createGain(); musicGain.connect(master); }
  musicGain.gain.value = s.muted ? 0 : s.music * 0.35;
  if (!on || !s.music || s.muted) {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    return;
  }
  if (musicTimer) return;
  const chords = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [196, 246.9, 329.6]];
  let step = 0;
  const play = () => {
    if (!ctx || !musicGain) return;
    const chord = chords[Math.floor(step / 8) % chords.length];
    const t = ctx.currentTime;
    if (step % 8 === 0) {
      for (const f of chord) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.value = f / 2;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
        o.connect(lp).connect(g).connect(musicGain); o.start(t); o.stop(t + 3.8);
      }
    }
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = chord[step % 3] * 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.04, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(musicGain); o.start(t); o.stop(t + 0.45);
    step++;
  };
  play();
  musicTimer = setInterval(play, 450);
}
/** Call after changing music volume or mute: applies it, and starts or stops the music. */
export function refreshMusicVolume() {
  const s = getData().settings;
  if (musicGain) musicGain.gain.value = s.muted ? 0 : s.music * 0.35;
  if (musicWanted) setMusic(true);
}
