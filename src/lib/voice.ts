'use client';
/* Voice control for the whole app (paid unlock: 'mode:voice').
   Native: @capacitor-community/speech-recognition (on-device speech services on iOS / Android).
   Web: the browser's SpeechRecognition where it exists.
   Words are acted on as soon as they are heard, so moves feel instant. */
import { isNative } from './platform';
import { getData } from './store';
import { owns } from './economy';

export const VOICE_ITEM = 'mode:voice';
export const hasVoice = () => owns(getData(), VOICE_ITEM);

export { interpret, describe, type VoiceCmd } from './voice-words';
import { interpret, describe, needsName, type VoiceCmd } from './voice-words';

// ── shared state (one listener for the whole app) ──
type State = { on: boolean; last: string; error: string };
let state: State = { on: false, last: '', error: '' };
const subs = new Set<(s: State) => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f(state)); };
export const voiceState = () => state;
/** show a short message in the listening bar */
export const voiceSay = (msg: string) => set({ last: msg });
export const subscribeVoice = (f: (s: State) => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Commands go out as a window event so any screen can react (the game listens for moves). */
export const VOICE_EVENT = 'u2048-voice';
/** True while a game screen is open: it takes bare directions and game actions. */
export const voiceCtx = { game: false };
let done = 0; // commands already acted on in the current utterance
let latest = '';
let settleTimer: ReturnType<typeof setTimeout> | null = null;
const fire = (c: VoiceCmd) => {
  set({ last: describe(c) });
  window.dispatchEvent(new CustomEvent<VoiceCmd>(VOICE_EVENT, { detail: c }));
};
/** Act on every new command; one that takes a name ("click …") waits until the words stop. */
function heard(text: string) {
  latest = text;
  const cmds = interpret(text);
  let i = done;
  for (; i < cmds.length; i++) {
    if (i === cmds.length - 1 && needsName(cmds[i])) break;
    fire(cmds[i]);
  }
  done = i;
  if (settleTimer) clearTimeout(settleTimer);
  if (done < cmds.length) settleTimer = setTimeout(settle, 750);
}
function settle() {
  settleTimer = null;
  const cmds = interpret(latest);
  cmds.slice(done).forEach(fire);
  done = cmds.length;
}
/** a new utterance begins: finish any waiting command first */
function resetUtterance() {
  if (settleTimer) { clearTimeout(settleTimer); settle(); }
  done = 0; latest = '';
}

let stopFn: (() => void) | null = null;

export const VOICE_LANGS = [{ id: 'auto', name: 'Phone language' }, { id: 'en', name: 'English' }, { id: 'ta', name: 'தமிழ்' }, { id: 'hi', name: 'हिन्दी' }] as const;
/** speech-engine locale for the chosen language (auto follows the phone) */
function speechLang(): string {
  let l: string = getData().settings.voiceLang ?? 'auto';
  if (l === 'auto') { const n = (typeof navigator !== 'undefined' ? navigator.language : 'en').toLowerCase(); l = n.startsWith('ta') ? 'ta' : n.startsWith('hi') ? 'hi' : 'en'; }
  return { ta: 'ta-IN', hi: 'hi-IN', en: 'en-IN' }[l] ?? 'en-IN';
}
/** restart listening in a new language */
export async function restartVoice() { if (state.on) { stopVoice(); await startVoice(); } }

async function startNative(): Promise<string | null> {
  const { SpeechRecognition } = await import('@capacitor-community/speech-recognition');
  const { available } = await SpeechRecognition.available().catch(() => ({ available: false }));
  if (!available) return 'Speech recognition is not available on this phone.';
  let perm = await SpeechRecognition.checkPermissions().catch(() => null);
  if (perm?.speechRecognition !== 'granted') perm = await SpeechRecognition.requestPermissions().catch(() => null);
  if (perm?.speechRecognition !== 'granted') return 'Allow microphone and speech recognition to use voice control.';
  let active = true;
  const begin = () => { resetUtterance(); SpeechRecognition.start({ language: speechLang(), partialResults: true, popup: false, maxResults: 1 }).catch(() => {}); };
  const h1 = await SpeechRecognition.addListener('partialResults', (d) => { if (d.matches?.[0]) heard(d.matches[0]); });
  // the engine stops after a pause or a time limit: start it again while voice is on
  const h2 = await SpeechRecognition.addListener('listeningState', (d) => { if (d.status === 'stopped' && active) setTimeout(() => active && begin(), 250); });
  begin();
  stopFn = () => { active = false; h1.remove(); h2.remove(); SpeechRecognition.stop().catch(() => {}); };
  return null;
}

function startWeb(): string | null {
  type SR = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; stop: () => void; onresult: (e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void; onend: () => void; onerror: (e: { error: string }) => void };
  const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!C) return 'This browser has no speech recognition. Use the app, or Chrome or Safari.';
  const r = new C();
  r.continuous = true; r.interimResults = true; r.lang = speechLang();
  let active = true, idx = -1;
  r.onresult = (e) => {
    const res = e.results[e.results.length - 1];
    const i = e.results.length - 1;
    if (i !== idx) { idx = i; resetUtterance(); }
    heard(res[0].transcript);
  };
  r.onerror = (e) => { if (e.error === 'not-allowed') { active = false; set({ on: false, error: 'Microphone access was blocked.' }); } };
  r.onend = () => { if (active) { idx = -1; try { r.start(); } catch {} } };
  try { r.start(); } catch { return 'Could not start the microphone.'; }
  stopFn = () => { active = false; try { r.stop(); } catch {} };
  return null;
}

export async function startVoice(): Promise<string | null> {
  if (state.on) return null;
  const err = isNative() ? await startNative() : startWeb();
  set(err ? { on: false, error: err } : { on: true, error: '', last: '' });
  return err;
}

export function stopVoice() {
  stopFn?.(); stopFn = null;
  set({ on: false, last: '' });
}

export const VOICE_HELP = 'In a game say up, down, left or right. Anywhere: "click" + a button name, "scroll down", "move to" + a name, up/down/left/right to move the highlight, "ok" to press it, "pay" to buy, or a screen name like home or shop.';
