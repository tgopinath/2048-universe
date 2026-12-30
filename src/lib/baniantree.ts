'use client';
/* ---------- Baniantree account (games.baniantreee.com) ----------
   When 2048 Universe runs inside the games site, the SDK sends trophies, the best
   Classic (endless) score and a small progress snapshot to the player's account.
   On its own, the SDK keeps them in this browser. Everything is optional: if the
   script is missing, blocked or offline, nothing here does anything. */
import { keepUsedModes } from './economy';
import { getData, update, setAfterPersist, type PlayerData } from './store';
import { LEVEL_COUNT } from '@/engine';

interface BtSdk {
  ready(): Promise<{ embedded: boolean }>;
  trophy(id: string, title: string, emoji: string): Promise<unknown>;
  score(n: number): Promise<unknown>;
  save(data: unknown): Promise<unknown>;
  load(): Promise<unknown>;
}
const sdk = (): BtSdk | undefined => (typeof window !== 'undefined' ? (window as unknown as { Baniantree?: BtSdk }).Baniantree : undefined);

const sent = new Set<string>();
function award(id: string, title: string, emoji: string) {
  if (sent.has(id)) return;
  try { const b = sdk(); if (b) { sent.add(id); b.trophy(id, title, emoji); } } catch { /* optional */ }
}
function btScore(n: number) { try { if (n > 0) sdk()?.score(n); } catch { /* optional */ } }

// Trophies follow the game's own achievements (same ids and names), plus the 8192 tile.
const TROPHIES: { id: string; title: string; emoji: string; has: (d: PlayerData) => boolean }[] = [
  { id: 'tile-1024', title: '1024 Reactor', emoji: '⚡', has: (d) => d.totals.bestTile >= 1024 },
  { id: 'tile-2048', title: '2048 Master', emoji: '🏆', has: (d) => d.totals.bestTile >= 2048 },
  { id: 'tile-4096', title: 'Beyond Limits', emoji: '🚀', has: (d) => d.totals.bestTile >= 4096 },
  { id: 'tile-8192', title: '8192 Singularity', emoji: '🌌', has: (d) => d.totals.bestTile >= 8192 },
  { id: 'world-1', title: 'Genesis Complete', emoji: '🗺️', has: (d) => !!d.achievements['world-1'] },
  { id: 'world-5', title: 'Wild Card', emoji: '🃏', has: (d) => !!d.achievements['world-5'] },
  { id: 'level-master', title: 'Level Master', emoji: '👑', has: (d) => !!d.achievements['level-master'] },
  { id: 'boss-slayer', title: 'Boss Slayer', emoji: '🐉', has: (d) => !!d.achievements['boss-slayer'] },
  { id: 'ai-legend', title: 'Machine Slayer', emoji: '🤖', has: (d) => !!d.achievements['ai-legend'] },
  { id: 'mp-champion', title: 'Multiplayer Champion', emoji: '⚔️', has: (d) => !!d.achievements['mp-champion'] },
];

/** Call after a game is recorded: awards reached trophies and posts the best Classic score. */
export function btAfterGame(mode?: string) {
  try {
    if (!sdk()) return;
    const d = getData();
    for (const t of TROPHIES) if (t.has(d)) award(t.id, t.title, t.emoji);
    if (!mode || mode === 'classic') btScore(d.totals.bestByMode.classic ?? 0);
  } catch { /* optional */ }
}

// ---- cloud save: compact progress snapshot, merged by max on load ----
const NUM_TOTALS = ['games', 'wins', 'losses', 'playSec', 'merges', 'bestScore', 'bestTile', 'bestStreak'] as const;
export interface Snap {
  v: 1; xp: number; stars: string;
  totals: Partial<Record<(typeof NUM_TOTALS)[number], number>>;
  best: Record<string, number>; ach: string[]; inv: string[]; c?: number; g?: number;
  /** campaign world start times (the weekly world timer) */
  ws?: Record<string, number>;
}
export function snapshot(): Snap {
  const d = getData();
  let stars = '';
  for (let l = 1; l <= LEVEL_COUNT; l++) stars += String(Math.min(9, d.levels[l]?.stars ?? 0));
  const totals: Snap['totals'] = {};
  for (const k of NUM_TOTALS) totals[k] = d.totals[k];
  const best: Record<string, number> = {};
  for (const [k, v] of Object.entries(d.totals.bestByMode)) if (typeof v === 'number') best[k] = v;
  return { v: 1, xp: d.xp, stars: stars.replace(/0+$/, ''), totals, best, ach: Object.keys(d.achievements), inv: d.inventory, c: d.coins ?? 0, g: d.gems ?? 0, ws: d.worldStart };
}

let cloudReady = false;
let cloudTimer: ReturnType<typeof setTimeout> | null = null;
function cloudSave() {
  if (!cloudReady) return;
  if (cloudTimer) clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => { try { sdk()?.save(snapshot()); } catch { /* optional */ } }, 1500);
}

const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
async function cloudLoad() {
  try {
    const b = sdk();
    if (!b || !(await b.ready()).embedded) return;
    mergeSnapshot((await b.load()) as Partial<Snap> | null);
    cloudReady = true;
    setAfterPersist(cloudSave);
    cloudSave();
    btAfterGame();
  } catch { /* optional */ }
}

/** Fold a cloud snapshot into this device's progress, keeping the higher of each value. */
export function mergeSnapshot(s: Partial<Snap> | null | undefined) {
    if (s && s.v === 1) {
      update((d) => {
        if (num(s.xp)) d.xp = Math.max(d.xp, s.xp);
        if (num(s.c)) d.coins = Math.max(d.coins ?? 0, s.c);
        if (num(s.g)) d.gems = Math.max(d.gems ?? 0, s.g);
        if (typeof s.stars === 'string') {
          for (let i = 0; i < Math.min(LEVEL_COUNT, s.stars.length); i++) {
            const st = Number(s.stars[i]) || 0;
            const prev = d.levels[i + 1];
            if (st > (prev?.stars ?? 0)) d.levels[i + 1] = { stars: st, best: prev?.best ?? 0 };
          }
        }
        for (const k of NUM_TOTALS) { const v = s.totals?.[k]; if (num(v)) d.totals[k] = Math.max(d.totals[k], v); }
        // keep the earliest start of each world, so a new device can't skip the weekly wait
        if (s.ws && typeof s.ws === 'object') for (const [w, t] of Object.entries(s.ws)) if (num(t)) { const ws = (d.worldStart ??= {}); ws[+w] = Math.min(ws[+w] ?? t, t); }
        for (const [k, v] of Object.entries(s.best ?? {})) if (num(v)) d.totals.bestByMode[k] = Math.max(d.totals.bestByMode[k] ?? 0, v);
        if (Array.isArray(s.ach)) for (const id of s.ach) if (typeof id === 'string' && !d.achievements[id]) d.achievements[id] = Date.now();
        if (Array.isArray(s.inv)) for (const id of s.inv) if (typeof id === 'string' && !d.inventory.includes(id)) d.inventory.push(id);
      });
      keepUsedModes(); // a restored save may be older than the coin locks
    }
}

/** True when the game runs inside games.baniantreee.com (that site handles the account). */
export async function isEmbedded() {
  try { const b = sdk(); return !!b && (await b.ready()).embedded; } catch { return false; }
}

let started = false;
/** Start once on the client; waits for the async SDK script if it hasn't loaded yet. */
export function initBaniantree() {
  if (started || typeof window === 'undefined') return;
  started = true;
  if (sdk()) cloudLoad();
  else document.getElementById('btsdk')?.addEventListener('load', cloudLoad);
}
