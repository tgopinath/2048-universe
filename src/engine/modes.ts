import type { GameState, Rules } from './types';
import { DEFAULT_RULES } from './types';
import { hashSeed } from './rng';

export type ModeId =
  | 'classic' | 'size' | 'time' | 'level' | 'survival' | 'daily' | 'challenge' | 'ai' | 'battle' | 'tournament' | 'custom' | 'boss';

export type Objective =
  | { type: 'tile'; target: number }
  | { type: 'score'; target: number }
  | { type: 'merges'; target: number }
  | { type: 'locks'; target: number }
  | { type: 'survive'; target: number }
  | { type: 'endless' };

export interface GameConfig {
  mode: ModeId;
  title: string;
  rules: Rules;
  objective: Objective;
  seed: number;
  /** seconds; counts down when set */
  timeLimit?: number;
  moveLimit?: number;
  undo: number;
  hints: number;
  /** campaign level number */
  level?: number;
  /** keep playing after the objective (classic) */
  continueAfterWin?: boolean;
  /** competitive: no undo, no hints, results validated */
  ranked?: boolean;
  /** tournament slug when played as an event entry */
  tournament?: string;
}

export type Status = 'playing' | 'won' | 'lost';

export function objectiveProgress(o: Objective, s: GameState): { value: number; target: number; label: string } {
  switch (o.type) {
    case 'tile': return { value: s.maxTile, target: o.target, label: `Reach ${o.target}` };
    case 'score': return { value: s.score, target: o.target, label: `Score ${o.target.toLocaleString()}` };
    case 'merges': return { value: s.merges, target: o.target, label: `${o.target} merges` };
    case 'locks': return { value: s.locksBroken, target: o.target, label: `Break ${o.target} locks` };
    case 'survive': return { value: s.moves, target: o.target, label: `Survive ${o.target} moves` };
    default: return { value: s.score, target: 0, label: 'Survive' };
  }
}

export function objectiveMet(o: Objective, s: GameState): boolean {
  const p = objectiveProgress(o, s);
  return o.type !== 'endless' && p.value >= p.target;
}

export function status(cfg: GameConfig, s: GameState, elapsedSec: number): Status {
  if (objectiveMet(cfg.objective, s) && !cfg.continueAfterWin) return 'won';
  if (s.over) return 'lost';
  if (cfg.timeLimit && elapsedSec >= cfg.timeLimit) return 'lost';
  if (cfg.moveLimit && s.moves >= cfg.moveLimit) return 'lost';
  return 'playing';
}

/** Stars for a won level: fewer moves / more time left = more stars. */
export function stars(cfg: GameConfig, s: GameState, elapsedSec: number): number {
  let ratio = 1;
  if (cfg.moveLimit) ratio = 1 - s.moves / cfg.moveLimit;
  else if (cfg.timeLimit) ratio = 1 - elapsedSec / cfg.timeLimit;
  else ratio = Math.max(0, 1 - s.moves / ((cfg.objective.type === 'tile' ? cfg.objective.target : 200) * 0.9));
  return ratio > 0.4 ? 3 : ratio > 0.15 ? 2 : 1;
}

// ---------- presets ----------

export function classicConfig(seed: number): GameConfig {
  return { mode: 'classic', title: 'Classic', rules: { ...DEFAULT_RULES }, objective: { type: 'tile', target: 2048 }, seed, undo: 3, hints: 3, continueAfterWin: true };
}

/** Classic on other board sizes, square and rectangle. Targets grow with the board; you can keep playing after them. */
export interface SizeOption {
  /** "5" for 5×5, "4x6" for 4 wide × 6 tall — used in links, bests and cleared levels */
  key: string;
  /** columns (width) */
  w: number;
  /** rows (height) */
  h: number;
  target: number;
  note: string;
}
const sq = (n: number, target: number, note: string): SizeOption => ({ key: String(n), w: n, h: n, target, note });
const rect = (w: number, h: number, target: number, note: string): SizeOption => ({ key: `${w}x${h}`, w, h, target, note });
/** Smallest board first (by cell count); squares and rectangles mixed. */
export const SIZE_OPTIONS: SizeOption[] = [
  sq(3, 256, 'Tiny and tense'),
  rect(3, 4, 512, 'One row more'),
  sq(4, 2048, 'The original'),
  rect(4, 5, 2048, 'A little taller'),
  rect(4, 6, 4096, 'Tall and narrow'),
  sq(5, 4096, 'Room to plan'),
  rect(5, 6, 8192, 'Wide lanes'),
  rect(5, 7, 8192, 'Tower'),
  sq(6, 8192, 'Long game'),
  rect(6, 8, 16384, 'Big tower'),
  sq(7, 16384, 'Marathon'),
  rect(7, 9, 32768, 'Giant tower'),
  sq(8, 32768, 'Huge board'),
];
/** Three target levels per board, easiest first. Keyed by board key ("5", "4x6"). */
export const SIZE_TIERS: Record<string, number[]> = {
  3: [64, 128, 256], '3x4': [128, 256, 512], 4: [512, 1024, 2048], '4x5': [512, 1024, 2048], '4x6': [1024, 2048, 4096],
  5: [1024, 2048, 4096], '5x6': [2048, 4096, 8192], '5x7': [2048, 4096, 8192], 6: [2048, 4096, 8192], '6x8': [4096, 8192, 16384],
  7: [4096, 8192, 16384], '7x9': [8192, 16384, 32768], 8: [8192, 16384, 32768],
};
/** The board option for a key ("5", "4x6"), or null. */
export const sizeOption = (key: string | number) => SIZE_OPTIONS.find((o) => o.key === String(key).toLowerCase().replace('×', 'x')) ?? null;
/** Big Boards (bought separately): 36 cells and up — 6×6, 6×8, 7×7, 7×9, 8×8. */
export const isBigBoard = (o: { w: number; h: number }) => o.w * o.h >= 36;

export function sizeConfig(seed: number, key: number | string, target?: number): GameConfig {
  const opt = sizeOption(key) ?? sizeOption(4)!;
  const tiers = SIZE_TIERS[opt.key];
  const goal = target && tiers.includes(target) ? target : opt.target;
  const cells = opt.w * opt.h;
  return {
    mode: 'size', title: `${opt.w}×${opt.h} · Level ${tiers.indexOf(goal) + 1}`,
    rules: { ...DEFAULT_RULES, size: opt.h, ...(opt.w !== opt.h ? { cols: opt.w } : {}), startTiles: cells >= 36 ? 3 : 2 },
    objective: { type: 'tile', target: goal }, seed, undo: 3, hints: cells <= 30 ? 3 : 0, continueAfterWin: true,
  };
}

/** Time Attack levels, easiest first. `sec` is unique: it keys bests and links. */
export const TIME_OPTIONS = [
  { sec: 20, target: 32 },
  { sec: 30, target: 64 },
  { sec: 25, target: 64 },
  { sec: 60, target: 128 },
  { sec: 45, target: 128 },
  { sec: 40, target: 128 },
  { sec: 120, target: 256 },
  { sec: 90, target: 256 },
  { sec: 75, target: 256 },
  { sec: 300, target: 512 },
  { sec: 210, target: 512 },
  { sec: 180, target: 512 },
  { sec: 420, target: 1024 },
  { sec: 360, target: 1024 },
  { sec: 600, target: 2048 },
];

export function timeAttackConfig(seed: number, sec: number): GameConfig {
  const opt = TIME_OPTIONS.find((o) => o.sec === sec) ?? TIME_OPTIONS[1];
  return { mode: 'time', title: `Time Attack · Level ${TIME_OPTIONS.indexOf(opt) + 1}`, rules: { ...DEFAULT_RULES }, objective: { type: 'tile', target: opt.target }, seed, timeLimit: opt.sec, undo: 0, hints: 1 };
}

/** Survival levels: last this many moves under rising pressure. */
export const SURVIVAL_LEVELS = [50, 100, 150, 200, 275, 350, 450, 550, 700, 900];

export function survivalConfig(seed: number, target?: number): GameConfig {
  const lv = target ? SURVIVAL_LEVELS.indexOf(target) : -1;
  return {
    mode: 'survival', title: lv >= 0 ? `Survival · Level ${lv + 1}` : 'Survival · Endless', seed, undo: 0, hints: 0,
    objective: lv >= 0 ? { type: 'survive', target: SURVIVAL_LEVELS[lv] } : { type: 'endless' }, continueAfterWin: lv >= 0,
    rules: { ...DEFAULT_RULES, rampEvery: 45, lockEvery: 30, spawn4: 0.2 },
  };
}

/** Time-attack bonus: 10 pts per second left. */
export const timeBonus = (cfg: GameConfig, elapsed: number) =>
  cfg.timeLimit ? Math.max(0, Math.round((cfg.timeLimit - elapsed) * 10)) : 0;

export function fmtSec(sec: number) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

// ---------- daily ----------

export function todayKey(d = new Date()): string {
  return d.toISOString().slice(0, 10); // UTC — the same board worldwide
}

const DAILY_TWISTS: { name: string; rules: Partial<Rules>; objective: Objective }[] = [
  { name: 'Pure Classic', rules: {}, objective: { type: 'tile', target: 512 } },
  { name: 'Wild Night', rules: { special: { wild: 0.06 } }, objective: { type: 'tile', target: 512 } },
  { name: 'Lockdown', rules: { special: { lock: 0.05 } }, objective: { type: 'locks', target: 6 } },
  { name: 'Deep Freeze', rules: { special: { ice: 0.08 } }, objective: { type: 'tile', target: 256 } },
  { name: 'Gravity Day', rules: { gravity: true }, objective: { type: 'tile', target: 256 } },
  { name: 'Blast Radius', rules: { special: { bomb: 0.05, lock: 0.04 } }, objective: { type: 'score', target: 4000 } },
  { name: 'Mirror Monday', rules: { reverse: true }, objective: { type: 'tile', target: 256 } },
];

export function dailyConfig(date = todayKey()): GameConfig {
  const seed = hashSeed(`2048U-daily-${date}`);
  const twist = DAILY_TWISTS[seed % DAILY_TWISTS.length];
  return {
    mode: 'daily', title: `Daily · ${twist.name}`, seed, undo: 0, hints: 0, ranked: true,
    rules: { ...DEFAULT_RULES, ...twist.rules }, objective: twist.objective, moveLimit: 300,
  };
}
export const DAILY_ATTEMPTS = 3;

// ---------- campaign ----------

export interface World {
  id: number;
  name: string;
  tier: string;
  mechanic: string;
  tutorial?: TutorialId;
  hue: string; // CSS color for world theme
  blurb: string;
}

export type TutorialId = 'ice' | 'lock' | 'small' | 'wild' | 'bomb' | 'reverse' | 'gravity' | 'mystery' | 'x2' | 'boss';

export const WORLDS: World[] = [
  { id: 1, name: 'Neon Genesis', tier: 'Beginner', mechanic: 'Classic merges', hue: '#00F5FF', blurb: 'Learn the grid. Slide, merge, ascend.' },
  { id: 2, name: 'Glacier Grid', tier: 'Easy', mechanic: 'Frozen tiles', tutorial: 'ice', hue: '#7FDBFF', blurb: 'Ice tiles block the lane until they thaw.' },
  { id: 3, name: 'Lockdown City', tier: 'Medium', mechanic: 'Locked tiles', tutorial: 'lock', hue: '#9D4EDD', blurb: 'Merge next to locks to crack them open.' },
  { id: 4, name: 'Pocket Dimension', tier: 'Medium Hard', mechanic: '3×3 board', tutorial: 'small', hue: '#276BFF', blurb: 'Nine cells. Zero room for error.' },
  { id: 5, name: 'Wild Circuit', tier: 'Hard', mechanic: 'Wildcards + move limits', tutorial: 'wild', hue: '#39FF14', blurb: 'Wildcards double anything — but moves are rationed.' },
  { id: 6, name: 'Blast Zone', tier: 'Expert', mechanic: 'Bomb tiles', tutorial: 'bomb', hue: '#FF8A00', blurb: 'Bombs clear space. Locks keep falling.' },
  { id: 7, name: 'Mirror Realm', tier: 'Advanced', mechanic: 'Reverse controls', tutorial: 'reverse', hue: '#FF2E93', blurb: 'Every swipe goes the other way.' },
  { id: 8, name: 'Gravity Well', tier: 'Master', mechanic: 'Gravity', tutorial: 'gravity', hue: '#C77DFF', blurb: 'Tiles always fall to the floor.' },
  { id: 9, name: 'Enigma Sector', tier: 'Legendary', mechanic: 'Mystery + ×2 tiles, 5×5', tutorial: 'mystery', hue: '#FFD700', blurb: 'Hidden values and score multipliers on a wide grid.' },
  { id: 10, name: 'Singularity', tier: 'Ultimate', mechanic: 'Everything at once', tutorial: 'boss', hue: '#FFFFFF', blurb: 'All mechanics. Timers. The final boss.' },
];

/** 260 worlds × 10 levels. With one new world a week at most, finishing takes about five years. */
export const WORLD_COUNT = 260;
export const LEVEL_COUNT = WORLD_COUNT * 10;

const SECTOR_A = ['Nova', 'Quasar', 'Nebula', 'Pulsar', 'Comet', 'Aurora', 'Eclipse', 'Vortex', 'Zenith', 'Halo', 'Photon', 'Ion', 'Plasma', 'Orbit', 'Rift', 'Echo', 'Prism', 'Flux', 'Ember', 'Frost', 'Solar', 'Lunar', 'Astral', 'Cosmic'];
const SECTOR_B = ['Drift', 'Reach', 'Gate', 'Belt', 'Core', 'Spire', 'Expanse', 'Abyss', 'Field', 'Ring', 'Crown', 'Wake', 'Forge', 'Veil', 'Hollow', 'Cascade'];
/** the mechanics a generated world mixes, cycling so every week feels different */
const SECTOR_MIX: { mechanic: string; special: Rules['special']; reverse?: boolean; gravity?: boolean; tutorial?: TutorialId }[] = [
  { mechanic: 'Ice + wildcards', special: { ice: 0.06, wild: 0.04 } },
  { mechanic: 'Locks + bombs', special: { lock: 0.05, bomb: 0.04 } },
  { mechanic: 'Mystery + ×2 tiles', special: { mystery: 0.08, x2: 0.05 } },
  { mechanic: 'Reverse controls + ice', special: { ice: 0.05 }, reverse: true },
  { mechanic: 'Gravity + locks', special: { lock: 0.05 }, gravity: true },
  { mechanic: 'Wildcards + mystery', special: { wild: 0.04, mystery: 0.07 } },
  { mechanic: 'Bombs + reverse', special: { bomb: 0.05 }, reverse: true },
  { mechanic: 'Everything at once', special: { lock: 0.04, ice: 0.04, bomb: 0.03, wild: 0.03, mystery: 0.04 }, gravity: true },
];
const TIERS = ['Elite', 'Mythic', 'Cosmic', 'Eternal', 'Infinite'];

/** Any world, 1–260. Worlds 1–10 are hand-made; the rest are generated from the world number. */
export function worldAt(w: number): World {
  if (w <= WORLDS.length) return WORLDS[w - 1];
  const h = hashSeed(`2048U-sector-${w}`);
  const mix = SECTOR_MIX[(w - 11) % SECTOR_MIX.length];
  const d = (w - 11) / (WORLD_COUNT - 11);
  return {
    id: w, name: `${SECTOR_A[h % SECTOR_A.length]} ${SECTOR_B[(h >>> 8) % SECTOR_B.length]}`,
    tier: TIERS[Math.min(TIERS.length - 1, Math.floor(d * TIERS.length))], mechanic: mix.mechanic,
    hue: `hsl(${(w * 47) % 360} 85% 62%)`, blurb: `Sector ${w}: ${mix.mechanic.toLowerCase()}, tougher targets.`,
  };
}

export function levelConfig(level: number): GameConfig {
  const L = Math.max(1, Math.min(LEVEL_COUNT, level));
  const w = Math.ceil(L / 10);
  const step = (L - 1) % 10; // 0..9
  const boss = step === 9;
  const seed = hashSeed(`2048U-level-${L}`);
  const base: Rules = { ...DEFAULT_RULES };
  const tileTarget = (lo: number, hi: number) => {
    const ladder = [lo];
    while (ladder[ladder.length - 1] < hi) ladder.push(ladder[ladder.length - 1] * 2);
    return ladder[Math.min(ladder.length - 1, Math.floor((step / 9) * ladder.length))];
  };
  let rules = base, objective: Objective = { type: 'tile', target: 64 }, moveLimit: number | undefined, timeLimit: number | undefined;
  let undo = 2, hints = 2;

  switch (w) {
    case 1:
      objective = { type: 'tile', target: tileTarget(32, 512) };
      if (boss) { objective = { type: 'score', target: 6000 }; rules = { ...base, lockEvery: 25 }; }
      undo = 3; hints = 3;
      break;
    case 2:
      rules = { ...base, special: { ice: 0.05 + step * 0.008 } };
      objective = step % 3 === 2 ? { type: 'merges', target: 40 + step * 8 } : { type: 'tile', target: tileTarget(64, 512) };
      if (boss) { rules = { ...base, special: { ice: 0.12 }, lockEvery: 20 }; objective = { type: 'tile', target: 512 }; }
      break;
    case 3:
      rules = { ...base, special: { lock: 0.03 + step * 0.004 }, preset: [[5, { v: 0, k: 'lock', c: 2 }], [10, { v: 0, k: 'lock', c: 2 }]] };
      objective = { type: 'locks', target: 3 + step };
      if (boss) { rules = { ...rules, lockEvery: 15 }; objective = { type: 'locks', target: 14 }; }
      break;
    case 4:
      rules = { ...base, size: 3 };
      objective = { type: 'tile', target: tileTarget(32, 256) };
      if (step >= 5) moveLimit = 220 - step * 8;
      if (boss) { rules = { ...base, size: 3, special: { wild: 0.04 } }; objective = { type: 'tile', target: 256 }; moveLimit = undefined; }
      undo = 3;
      break;
    case 5:
      rules = { ...base, special: { wild: 0.06 } };
      objective = { type: 'tile', target: tileTarget(128, 1024) };
      moveLimit = 120 + step * 40;
      if (boss) { objective = { type: 'tile', target: 1024 }; moveLimit = 420; rules = { ...rules, lockEvery: 30 }; }
      break;
    case 6:
      rules = { ...base, special: { bomb: 0.05, lock: 0.02 + step * 0.003 }, lockEvery: 40 - step * 2 };
      objective = step % 2 ? { type: 'score', target: 3000 + step * 1200 } : { type: 'tile', target: tileTarget(128, 1024) };
      if (boss) { objective = { type: 'locks', target: 20 }; rules = { ...rules, lockEvery: 12 }; }
      break;
    case 7:
      rules = { ...base, reverse: true };
      objective = { type: 'tile', target: tileTarget(64, 1024) };
      if (step >= 4) rules = { ...rules, special: { ice: 0.04 } };
      if (boss) { rules = { ...base, reverse: true, special: { lock: 0.04, bomb: 0.03 }, lockEvery: 20 }; objective = { type: 'score', target: 12000 }; }
      break;
    case 8:
      rules = { ...base, gravity: true };
      objective = { type: 'tile', target: tileTarget(64, 1024) };
      if (step >= 3) timeLimit = 300 - step * 10;
      if (boss) { rules = { ...base, gravity: true, special: { wild: 0.04, lock: 0.03 }, lockEvery: 18 }; objective = { type: 'tile', target: 1024 }; timeLimit = 420; }
      break;
    case 9:
      rules = { ...base, size: 5, special: { mystery: 0.08, x2: 0.05 } };
      objective = step % 2 ? { type: 'score', target: 8000 + step * 3000 } : { type: 'tile', target: tileTarget(256, 2048) };
      if (boss) { rules = { ...rules, special: { mystery: 0.1, x2: 0.05, lock: 0.04 }, lockEvery: 16 }; objective = { type: 'tile', target: 2048 }; }
      break;
    case 10: {
      const pool: Rules['special'][] = [
        { ice: 0.05, wild: 0.04 }, { lock: 0.05, bomb: 0.04 }, { mystery: 0.08, x2: 0.04 }, { wild: 0.05, lock: 0.04, ice: 0.03 },
      ];
      rules = { ...base, size: step % 3 === 0 ? 5 : 4, special: pool[step % pool.length], reverse: step % 4 === 1, gravity: step % 4 === 3, lockEvery: 24 - step };
      objective = { type: 'tile', target: tileTarget(256, 2048) };
      timeLimit = 360 + step * 30;
      undo = 1; hints = 1;
      if (boss) { rules = { size: 4, spawn4: 0.2, spawnCount: 1, startTiles: 2, special: { lock: 0.05, ice: 0.04, bomb: 0.03, wild: 0.03, mystery: 0.04 }, lockEvery: 10, gravity: true }; objective = { type: 'tile', target: 2048 }; timeLimit = 900; }
      break;
    }
    default: {
      // generated sectors: mechanics cycle, boards grow, targets climb and limits tighten towards world 260
      const d = (w - 11) / (WORLD_COUNT - 11);
      const mix = SECTOR_MIX[(w - 11) % SECTOR_MIX.length];
      const size = [4, 5, 6][w % 3];
      const cap = { 4: 4096, 5: 8192, 6: 16384 }[size]!;
      const top = Math.min(cap, 2048 * Math.pow(2, Math.floor(d * 4)));
      rules = { ...base, size, startTiles: size >= 6 ? 3 : 2, special: mix.special, reverse: mix.reverse, gravity: mix.gravity, lockEvery: Math.max(10, Math.round(30 - d * 18)), spawn4: 0.1 + d * 0.15 };
      objective = step % 4 === 3 ? { type: 'score', target: Math.round(top * 6 * (1 + step / 10)) } : { type: 'tile', target: tileTarget(top / 8, top) };
      const t = objective.type === 'tile' ? objective.target : top / 2;
      if (step % 3 === 1) moveLimit = Math.round(t * 0.6 * (1.5 - d * 0.35));
      if (step % 3 === 2) timeLimit = Math.round(t * 0.35 * (1.5 - d * 0.35));
      undo = d < 0.15 ? 1 : 0; hints = d < 0.3 ? 1 : 0;
      if (boss) { rules = { ...rules, special: { lock: 0.05, ice: 0.04, bomb: 0.03, wild: 0.03, mystery: 0.04 }, lockEvery: Math.max(8, Math.round(16 - d * 8)) }; objective = { type: 'tile', target: top }; moveLimit = undefined; timeLimit = Math.round(top * 0.45); undo = 0; hints = 0; }
    }
  }
  const world = worldAt(w);
  return {
    mode: boss ? 'boss' : 'level', title: boss ? `${world.name} · BOSS` : `${world.name} · ${L}`, level: L,
    rules, objective, seed, moveLimit, timeLimit, undo, hints,
  };
}

export function levelWorld(level: number) { return worldAt(Math.ceil(level / 10)); }
