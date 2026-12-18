/* Which levels are cleared and unlocked, for every mode that has levels. */
import { SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, type GameConfig } from '@/engine';
import type { PlayerData, Session } from './store';

/** Stars (of 30) needed in a world before the next world opens. */
export const WORLD_STAR_GATE = 24;
/** Wait before world w can open, counted from when the world before it was started:
 *  a day for the 10 starter worlds, a week for the 250 sectors after them (about five years in all). */
export const worldWaitMs = (w: number) => (w <= 10 ? 1 : 7) * 864e5;
/** When world w opens by time (0 = no wait). */
export const worldOpensAt = (d: PlayerData, w: number) => (w <= 1 ? 0 : (d.worldStart?.[w - 1] ?? 0) + worldWaitMs(w));

/** Stable id of a cleared level ("time-30", "size-5-2048", "survival-100"), or null for modes without levels. */
export function clearKey(s: { mode: string; config: GameConfig }): string | null {
  const c = s.config;
  if (s.mode === 'time' && c.timeLimit) return `time-${c.timeLimit}`;
  if ((s.mode === 'size' || s.mode === 'classic') && c.objective.type === 'tile') return `size-${c.rules.size}-${c.objective.target}`;
  if (s.mode === 'survival' && c.objective.type === 'survive') return `survival-${c.objective.target}`;
  return null;
}

export function isCleared(d: PlayerData, key: string): boolean {
  return !!d.cleared?.[key] || d.sessions.some((s: Session) => s.result === 'won' && clearKey(s) === key);
}

/** Time Attack: each level opens when the one before it is cleared. */
export const timeUnlocked = (d: PlayerData, i: number) => i === 0 || isCleared(d, `time-${TIME_OPTIONS[i - 1].sec}`) || isCleared(d, `time-${TIME_OPTIONS[i].sec}`);
/** Board sizes: the tiers of one board open in order; every board starts open. */
export const sizeUnlocked = (d: PlayerData, n: number, t: number) => {
  const tiers = SIZE_TIERS[n] ?? [];
  const i = tiers.indexOf(t);
  return i <= 0 || isCleared(d, `size-${n}-${tiers[i - 1]}`) || isCleared(d, `size-${n}-${t}`);
};
export const survivalUnlocked = (d: PlayerData, i: number) => i === 0 || isCleared(d, `survival-${SURVIVAL_LEVELS[i - 1]}`) || isCleared(d, `survival-${SURVIVAL_LEVELS[i]}`);

export function worldStars(d: PlayerData, w: number) {
  let n = 0;
  for (let l = (w - 1) * 10 + 1; l <= w * 10; l++) n += d.levels[l]?.stars ?? 0;
  return n;
}
/** Campaign: next level after a win; the first level of a world also needs WORLD_STAR_GATE stars in the world before, and its week to have come. */
export function levelUnlocked(d: PlayerData, l: number) {
  if (l === 1 || d.levels[l]) return true;
  if (!d.levels[l - 1]) return false;
  if (l % 10 === 1) { const w = Math.ceil(l / 10); return worldStars(d, w - 1) >= WORLD_STAR_GATE && Date.now() >= worldOpensAt(d, w); }
  return true;
}

/** "3 days 4 h", "5 h 10 min", "2 min" */
export function fmtWait(ms: number): string {
  const m = Math.max(1, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d} day${d > 1 ? 's' : ''}${h ? ` ${h} h` : ''}` : h ? `${h} h${mm ? ` ${mm} min` : ''}` : `${mm} min`;
}
