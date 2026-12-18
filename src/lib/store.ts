'use client';
// Local-first player store. Everything shown in stats/analytics is derived from real
// sessions recorded here; when the backend is configured it is mirrored to Supabase.
import { useSyncExternalStore } from 'react';
import type { GameConfig, ModeId } from '@/engine';
import { todayKey } from '@/engine';

export type Result = 'won' | 'lost' | 'quit';

export interface Session {
  id: string;
  mode: ModeId;
  title: string;
  config: GameConfig;
  moves: string; // encoded inputs, replayable
  score: number;
  maxTile: number;
  merges: number;
  durationSec: number;
  result: Result;
  ts: number;
  stars?: number;
  undos: number;
  hints: number;
  opponent?: { name: string; score: number; kind: 'ai' | 'ghost' | 'friend' | 'online' };
}

export interface Notice { id: string; ts: number; title: string; body: string; read?: boolean; href?: string }

export interface PlayerData {
  version: 1;
  profile: {
    id: string; name: string; country: string; avatar: number; frame: string; theme: string;
    /** Google profile photo while signed in */
    photo?: string | null;
    /** 'builtin' once the player picks a game avatar over their Google photo */
    avatarSource?: 'google' | 'builtin';
    /** 'user' once the player typed their own name, so Google sign-in won't overwrite it */
    nameSource?: 'google' | 'user';
    tileSkin: string; boardSkin: string; isPublic: boolean; createdAt: number; onboarded: boolean;
  };
  settings: { sfx: number; music: number; muted: boolean; haptics: boolean; reducedMotion: boolean; /** Smooth mode (lighter effects): true/false, undefined = automatic */ smooth?: boolean; light?: boolean; /** voice control language: auto (phone language), en, ta, hi */ voiceLang?: 'auto' | 'en' | 'ta' | 'hi'; /** app theme (look) id */ look?: string; /** slide & merge sounds: an instrument (piano default) or the original glass set */ soundStyle?: 'piano' | 'violin' | 'erhu' | 'pipa' | 'musicbox' | 'guitar' | 'flute' | 'glass' };
  xp: number;
  sessions: Session[];
  totals: {
    games: number; wins: number; losses: number; playSec: number; merges: number; bestScore: number; bestTile: number;
    streak: number; bestStreak: number; bestByMode: Partial<Record<string, number>>;
  };
  activity: Record<string, { games: number; score: number; sec: number; xp: number }>;
  levels: Record<number, { stars: number; best: number }>;
  /** campaign world → time its first level was won; the next world opens a week later */
  worldStart?: Record<number, number>;
  /** Journey streak: days in a row with at least one campaign level cleared */
  journey?: { streak: number; best: number; lastDay: string };
  /** cleared Time Attack / Board Size / Survival levels: key → time */
  cleared?: Record<string, number>;
  achievements: Record<string, number>;
  inventory: string[];
  daily: { attempts: Record<string, number>; best: Record<string, number>; streak: number; lastDay: string };
  login: { lastDay: string; streak: number; claimed: Record<string, boolean> };
  missionsClaimed: Record<string, boolean>;
  tutorialsSeen: Record<string, boolean>;
  notices: Notice[];
  challengesSent: number;
  customBoards: { id: string; code: string; name: string; ts: number }[];
  /** wallet (undefined until the economy first runs) */
  coins?: number;
  gems?: number;
  /** rewarded ads watched: today's count and all-time total */
  ads?: { day: string; n: number; total: number };
}

const KEY = 'u2048:v1';
const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

export const DEFAULT_INVENTORY = ['avatar:0', 'avatar:1', 'avatar:2', 'frame:none', 'frame:cyan', 'theme:cyan', 'tiles:neon', 'board:default'];

function fresh(): PlayerData {
  return {
    version: 1,
    profile: {
      id: uid(), name: 'Player' + Math.floor(1000 + Math.random() * 9000), country: guessCountry(), avatar: 0, frame: 'cyan',
      theme: 'cyan', tileSkin: 'neon', boardSkin: 'default', isPublic: true, createdAt: Date.now(), onboarded: false,
    },
    settings: { sfx: 0.7, music: 0.25, muted: false, haptics: true, reducedMotion: false },
    xp: 0,
    sessions: [],
    totals: { games: 0, wins: 0, losses: 0, playSec: 0, merges: 0, bestScore: 0, bestTile: 0, streak: 0, bestStreak: 0, bestByMode: {} },
    activity: {},
    levels: {},
    achievements: {},
    inventory: [...DEFAULT_INVENTORY],
    daily: { attempts: {}, best: {}, streak: 0, lastDay: '' },
    login: { lastDay: '', streak: 0, claimed: {} },
    missionsClaimed: {},
    tutorialsSeen: {},
    notices: [],
    challengesSent: 0,
    customBoards: [],
  };
}

function guessCountry(): string {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    const region = loc.split('-')[1];
    return region && region.length === 2 ? region.toUpperCase() : 'IN';
  } catch { return 'IN'; }
}

let data: PlayerData | null = null;
const listeners = new Set<() => void>();

function load(): PlayerData {
  if (data) return data;
  if (typeof window === 'undefined') return fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerData;
      const base = fresh();
      data = { ...base, ...parsed, profile: { ...base.profile, ...parsed.profile }, settings: { ...base.settings, ...parsed.settings }, totals: { ...base.totals, ...parsed.totals } };
      return data;
    }
  } catch { /* corrupted storage → start fresh */ }
  data = fresh();
  persist();
  return data;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const afterPersist = new Set<() => void>();
/** Optional hook run after each local save (used by the Baniantree cloud sync). */
/** Run fn after every save to this device (cloud sync hooks). */
export function setAfterPersist(fn: () => void) { afterPersist.add(fn); return () => afterPersist.delete(fn); }
function persist() {
  if (typeof window === 'undefined' || !data) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {
      // quota: trim oldest move logs and retry once
      if (data) { data.sessions = data.sessions.slice(0, 150); try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* give up */ } }
    }
    afterPersist.forEach((fn) => { try { fn(); } catch { /* optional */ } });
  }, 60);
}

export function getData(): PlayerData { return load(); }

export function update(fn: (d: PlayerData) => void) {
  const d = load();
  fn(d);
  data = { ...d };
  persist();
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }

// deterministic snapshot for prerender + hydration (real data loads right after)
const serverSnapshot: PlayerData = (() => { const f = fresh(); f.profile = { ...f.profile, id: '', name: '', country: 'IN', createdAt: 0, onboarded: true }; return f; })();
export function usePlayer(): PlayerData {
  return useSyncExternalStore(subscribe, load, () => serverSnapshot);
}

export function resetAll() {
  if (typeof window !== 'undefined') localStorage.removeItem(KEY);
  data = fresh();
  persist();
  listeners.forEach((l) => l());
}

export function exportData(): string { return JSON.stringify(load()); }

export function pushNotice(n: Omit<Notice, 'id' | 'ts'>) {
  update((d) => { d.notices = [{ ...n, id: uid(), ts: Date.now() }, ...d.notices].slice(0, 50); });
}

export { uid, todayKey };
