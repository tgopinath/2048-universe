/* Which levels are cleared and unlocked, for every mode that has levels. */
import { SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, type GameConfig } from '@/engine';
import type { PlayerData, Session } from './store';

/** Stars needed in a world before the next world opens. */
export const WORLD_STAR_GATE = 15;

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
/** Campaign: next level after a win; the first level of a world also needs WORLD_STAR_GATE stars in the world before. */
export function levelUnlocked(d: PlayerData, l: number) {
  if (l === 1 || d.levels[l]) return true;
  if (!d.levels[l - 1]) return false;
  if (l % 10 === 1) return worldStars(d, Math.ceil(l / 10) - 1) >= WORLD_STAR_GATE;
  return true;
}
