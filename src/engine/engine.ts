import { nextRandom } from './rng';
import type { Cell, Dir, GameState, Motion, MoveResult, Rules, Tile } from './types';
import { DIRS, colsOf } from './types';

const REVERSE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function cloneState(s: GameState): GameState {
  return { ...s, cells: s.cells.map((c) => (c ? { ...c } : null)) };
}

function rand(s: GameState): number {
  const [v, next] = nextRandom(s.rng);
  s.rng = next;
  return v;
}

export const isFixed = (t: Tile) => t.k === 'lock' || t.k === 'ice';
export const isNumber = (t: Tile) => t.k === 'n';

/** Flat indices of each line, ordered from the wall the tiles slide towards.
 *  `rows` × `cols` board (cols defaults to rows: square), cells stored row by row. */
export function lines(rows: number, dir: Dir, cols = rows): number[][] {
  const out: number[][] = [];
  const horizontal = dir === 'left' || dir === 'right';
  const count = horizontal ? rows : cols, len = horizontal ? cols : rows;
  for (let a = 0; a < count; a++) {
    const line: number[] = [];
    for (let b = 0; b < len; b++) {
      const i =
        dir === 'left' ? a * cols + b
        : dir === 'right' ? a * cols + (cols - 1 - b)
        : dir === 'up' ? b * cols + a
        : (rows - 1 - b) * cols + a;
      line.push(i);
    }
    out.push(line);
  }
  return out;
}

type Combine = { kind: 'merge'; value: number; gain: number } | { kind: 'blast'; gain: number } | null;

export function combine(a: Tile, b: Tile): Combine {
  if (a.k === 'bomb' || b.k === 'bomb') {
    const other = a.k === 'bomb' ? b : a;
    if (other.k === 'bomb') return null;
    return { kind: 'blast', gain: other.k === 'n' || other.k === 'mystery' ? other.v : 0 };
  }
  if (a.k === 'mystery' || b.k === 'mystery') return null;
  const mult = a.x2 || b.x2 ? 2 : 1;
  if (a.k === 'n' && b.k === 'n' && a.v === b.v) return { kind: 'merge', value: a.v * 2, gain: a.v * 2 * mult };
  if (a.k === 'wild' && b.k === 'n') return { kind: 'merge', value: b.v * 2, gain: b.v * 2 * mult };
  if (a.k === 'n' && b.k === 'wild') return { kind: 'merge', value: a.v * 2, gain: a.v * 2 * mult };
  return null;
}

interface SlideOut {
  cells: Cell[];
  moved: boolean;
  gain: number;
  merges: number;
  mergedIds: number[];
  /** consumed tile id → flat index where it vanished */
  consumed: Map<number, number>;
  blastAt: number[];
  bestMerge: number;
}

/** Slide every line toward `dir`. With allowMerge=false it only compacts (gravity). */
function slide(state: GameState, dir: Dir, allowMerge: boolean): SlideOut {
  const cells: Cell[] = state.cells.slice();
  const out: SlideOut = {
    cells, moved: false, gain: 0, merges: 0, mergedIds: [], consumed: new Map(), blastAt: [], bestMerge: 0,
  };
  for (const line of lines(state.size, dir, colsOf(state))) {
    // split the line into segments separated by fixed tiles
    let seg: number[] = [];
    const segments: number[][] = [];
    for (const i of line) {
      const t = cells[i];
      if (t && isFixed(t)) {
        segments.push(seg);
        seg = [];
      } else seg.push(i);
    }
    segments.push(seg);

    for (const s of segments) {
      if (!s.length) continue;
      const incoming = s.map((i) => cells[i]).filter(Boolean) as Tile[];
      const placed: { tile: Tile; merged: boolean }[] = [];
      for (const t of incoming) {
        const last = placed[placed.length - 1];
        const c = allowMerge && last && !last.merged ? combine(last.tile, t) : null;
        if (c && c.kind === 'merge') {
          const pos = s[placed.length - 1];
          out.consumed.set(last.tile.id, pos);
          out.consumed.set(t.id, pos);
          const tile: Tile = { id: state.nextId++, v: c.value, k: 'n' };
          placed[placed.length - 1] = { tile, merged: true };
          out.mergedIds.push(tile.id);
          out.gain += c.gain;
          out.merges++;
          out.bestMerge = Math.max(out.bestMerge, c.value);
          out.moved = true;
        } else if (c && c.kind === 'blast') {
          const pos = s[placed.length - 1];
          out.consumed.set(last.tile.id, pos);
          out.consumed.set(t.id, pos);
          placed.pop();
          out.blastAt.push(pos);
          out.gain += c.gain;
          out.moved = true;
        } else {
          placed.push({ tile: t, merged: false });
        }
      }
      for (let j = 0; j < s.length; j++) {
        const next = placed[j]?.tile ?? null;
        if (cells[s[j]]?.id !== next?.id) out.moved = true;
        cells[s[j]] = next;
      }
    }
  }
  return out;
}

function neighbours(rows: number, cols: number, i: number): number[] {
  const r = Math.floor(i / cols), c = i % cols, n: number[] = [];
  if (r > 0) n.push(i - cols);
  if (r < rows - 1) n.push(i + cols);
  if (c > 0) n.push(i - 1);
  if (c < cols - 1) n.push(i + 1);
  return n;
}

export function emptyCells(s: GameState): number[] {
  const e: number[] = [];
  s.cells.forEach((c, i) => { if (!c) e.push(i); });
  return e;
}

/** Spawn one tile into a random empty cell. Returns its id, or -1 if the board is full. */
export function spawnTile(s: GameState, rules: Rules, forceKind?: 'lock'): number {
  const empty = emptyCells(s);
  if (!empty.length) return -1;
  const at = empty[Math.floor(rand(s) * empty.length)];
  const four = rand(s) < rules.spawn4;
  // with the clear-out on, a cleared number never comes back: new tiles start at twice the
  // last cleared value (Classic: from 512 they are 4 or 8, from 1024 they are 8 or 16, …)
  const base = rules.sweep && s.maxTile >= rules.sweep ? Math.max(2, (2 * s.maxTile) / (rules.sweepDiv ?? 32)) : 2;
  const v = four ? base * 2 : base;
  const id = s.nextId++;
  let tile: Tile = { id, v, k: 'n' };
  if (forceKind === 'lock') {
    tile = { id, v: 0, k: 'lock', c: 2 };
  } else if (rules.special) {
    const roll = rand(s);
    let acc = 0;
    for (const [kind, p] of Object.entries(rules.special) as [string, number][]) {
      acc += p;
      if (roll < acc) {
        if (kind === 'lock') tile = { id, v: 0, k: 'lock', c: 2 };
        else if (kind === 'ice') tile = { id, v: four ? 8 : 4, k: 'ice', c: 4 };
        else if (kind === 'bomb') tile = { id, v: 0, k: 'bomb' };
        else if (kind === 'wild') tile = { id, v: 0, k: 'wild' };
        else if (kind === 'mystery') tile = { id, v: [2, 4, 8][Math.floor(rand(s) * 3)], k: 'mystery', c: 3 };
        else if (kind === 'x2') tile = { id, v, k: 'n', x2: true };
        break;
      }
    }
  }
  s.cells[at] = tile;
  if (tile.k === 'n') s.maxTile = Math.max(s.maxTile, tile.v);
  return id;
}

export function newGame(rules: Rules, seed: number): GameState {
  const size = rules.size, cols = colsOf(rules);
  const s: GameState = {
    size, ...(cols !== size ? { cols } : {}), cells: Array(size * cols).fill(null), score: 0, moves: 0, merges: 0, maxTile: 0,
    locksBroken: 0, rng: seed >>> 0, nextId: 1, over: false,
  };
  for (const [i, t] of rules.preset ?? []) {
    s.cells[i] = { ...t, id: s.nextId++ };
    if (t.k === 'n') s.maxTile = Math.max(s.maxTile, t.v);
  }
  for (let i = 0; i < rules.startTiles; i++) {
    const empty = emptyCells(s);
    if (!empty.length) break;
    const at = empty[Math.floor(rand(s) * empty.length)];
    const v = rand(s) < rules.spawn4 ? 4 : 2;
    s.cells[at] = { id: s.nextId++, v, k: 'n' };
    s.maxTile = Math.max(s.maxTile, v);
  }
  return s;
}

/** True if any direction changes the board. */
export function canMove(s: GameState, rules?: Rules): boolean {
  if (emptyCells(s).length) return true;
  return DIRS.some((d) => slideOnly(s, d, rules).moved);
}

/** Slide (and gravity) without spawning or ticking — used by the AI and hints. */
export function slideOnly(s: GameState, dir: Dir, rules?: Rules): { state: GameState; moved: boolean; gain: number } {
  const st = cloneState(s);
  const r = slide(st, dir, true);
  st.cells = r.cells;
  let moved = r.moved;
  if (rules?.gravity && dir !== 'down') {
    const g = slide(st, 'down', false);
    st.cells = g.cells;
    moved = moved || g.moved;
  }
  return { state: st, moved, gain: r.gain };
}

export function legalMoves(s: GameState, rules?: Rules): Dir[] {
  return DIRS.filter((d) => slideOnly(s, d, rules).moved);
}

/**
 * Apply one player input. Pure: returns a new state. `input` is the direction the
 * player pressed; reverse-control rules are applied here so replays store raw input.
 */
export function move(prev: GameState, input: Dir, rules: Rules): MoveResult {
  const dir = rules.reverse ? REVERSE[input] : input;
  const s = cloneState(prev);
  const before = new Map<number, number>();
  prev.cells.forEach((c, i) => { if (c) before.set(c.id, i); });

  const r = slide(s, dir, true);
  s.cells = r.cells;
  let moved = r.moved;
  if (rules.gravity && dir !== 'down') {
    const g = slide(s, 'down', false);
    s.cells = g.cells;
    moved = moved || g.moved;
  }

  const empty: MoveResult = {
    state: prev, moved: false, gain: 0, motions: [], mergedIds: [], spawnedIds: [], bestMerge: 0, blasts: 0, locksBroken: 0,
  };
  if (!moved) return empty;

  s.moves++;
  s.score += r.gain;
  s.merges += r.merges;
  if (r.bestMerge) s.maxTile = Math.max(s.maxTile, r.bestMerge);

  // locks next to merges / blasts take damage
  const hits: number[] = [...r.blastAt];
  s.cells.forEach((c, i) => { if (c && r.mergedIds.includes(c.id)) hits.push(i); });
  let broken = 0;
  for (const h of hits) {
    for (const n of neighbours(s.size, colsOf(s), h)) {
      const t = s.cells[n];
      if (t && t.k === 'lock') {
        t.c = (t.c ?? 1) - 1;
        if (t.c <= 0) { s.cells[n] = null; broken++; }
      }
    }
  }
  s.locksBroken += broken;

  // thaw ice / reveal mystery tiles that existed before this move
  for (const t of s.cells) {
    if (!t || !before.has(t.id)) continue;
    if (t.k === 'ice' || t.k === 'mystery') {
      t.c = (t.c ?? 1) - 1;
      if (t.c <= 0) { t.k = 'n'; delete t.c; s.maxTile = Math.max(s.maxTile, t.v); }
    }
  }

  // clear-out: a new biggest tile (from rules.sweep up) removes every tile 32× smaller —
  // 64 clears the 2s, 128 the 4s, 256 the 8s, and so on
  let swept: MoveResult['swept'];
  if (rules.sweep && r.bestMerge >= rules.sweep && r.bestMerge > prev.maxTile) {
    const value = r.bestMerge / (rules.sweepDiv ?? 32);
    const tiles: Array<{ id: number; v: number; at: number }> = [];
    s.cells.forEach((c, i) => { if (c && c.k === 'n' && c.v === value) { tiles.push({ id: c.id, v: c.v, at: i }); s.cells[i] = null; } });
    if (tiles.length) swept = { tiles, value };
  }

  // motions for the renderer
  const motions: Motion[] = [];
  const finalPos = new Map<number, number>();
  s.cells.forEach((c, i) => { if (c) finalPos.set(c.id, i); });
  before.forEach((from, id) => {
    if (finalPos.has(id)) motions.push({ id, from, to: finalPos.get(id)! });
    else if (r.consumed.has(id)) motions.push({ id, from, to: r.consumed.get(id)!, gone: true });
    else { const sw = swept?.tiles.find((t) => t.id === id); if (sw) motions.push({ id, from, to: sw.at }); }
  });

  // spawn
  const spawnedIds: number[] = [];
  const ramp = rules.rampEvery ? Math.floor(s.moves / rules.rampEvery) : 0;
  const count = Math.min(3, rules.spawnCount + ramp);
  for (let i = 0; i < count; i++) {
    const id = spawnTile(s, rules);
    if (id > 0) spawnedIds.push(id);
  }
  if (rules.lockEvery && s.moves % rules.lockEvery === 0) {
    const id = spawnTile(s, rules, 'lock');
    if (id > 0) spawnedIds.push(id);
  }

  s.over = !canMove(s, rules);
  return {
    state: s, moved: true, gain: r.gain, motions, mergedIds: r.mergedIds, spawnedIds,
    bestMerge: r.bestMerge, blasts: r.blastAt.length, locksBroken: broken, swept,
  };
}

/** Replay a full move list deterministically (replays, ghosts, server validation). */
export function replay(rules: Rules, seed: number, inputs: Dir[]): { state: GameState; valid: boolean; applied: number } {
  let s = newGame(rules, seed);
  let applied = 0;
  for (const d of inputs) {
    if (s.over) return { state: s, valid: false, applied };
    const r = move(s, d, rules);
    if (!r.moved) return { state: s, valid: false, applied };
    s = r.state;
    applied++;
  }
  return { state: s, valid: true, applied };
}

export function countLocks(s: GameState): number {
  return s.cells.filter((c) => c?.k === 'lock').length;
}
