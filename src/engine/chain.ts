/* Chain mode (2248-style): draw one line through touching numbers — the first two equal, each next one
   equal to or double the one before — and the whole chain becomes one tile: the sum rounded up to a
   power of two. Tiles above fall down, new ones drop in from the top. No pair left to join = game over. */

export const CHAIN_COLS = 5;
export const CHAIN_ROWS = 7;

export interface ChainState { cols: number; rows: number; cells: number[]; score: number; best: number; moves: number; over: boolean; seed: number }

/** Small seeded random (mulberry32) so games can be replayed and tested. */
export function chainRand(seed: number): [number, number] {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, (seed + 0x6d2b79f5) | 0];
}

/** Smallest power of two that is ≥ n (n ≥ 2). */
export const ceilPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

/** New tiles start low and rise as the board grows: the lowest spawn is maxTile ÷ 512 (at least 2). */
export function spawnFloor(cells: number[]) {
  const max = Math.max(2, ...cells);
  return Math.max(2, ceilPow2(max) / 512);
}

function spawn(seed: number, floor: number): [number, number] {
  const [r, s] = chainRand(seed);
  // floor ×1 / ×2 / ×4 / ×8 with weights 4:3:2:1
  const k = r < 0.4 ? 1 : r < 0.7 ? 2 : r < 0.9 ? 4 : 8;
  return [floor * k, s];
}

export function newChainGame(seed = Date.now() | 0, best = 0): ChainState {
  const cols = CHAIN_COLS, rows = CHAIN_ROWS;
  const cells: number[] = [];
  let s = seed;
  for (let i = 0; i < cols * rows; i++) { const [v, n] = spawn(s, 2); cells.push(v); s = n; }
  const st: ChainState = { cols, rows, cells, score: 0, best, moves: 0, over: false, seed: s };
  st.over = !hasMove(st);
  return st;
}

export const touching = (st: { cols: number }, a: number, b: number) => {
  const ar = Math.floor(a / st.cols), ac = a % st.cols, br = Math.floor(b / st.cols), bc = b % st.cols;
  return a !== b && Math.abs(ar - br) <= 1 && Math.abs(ac - bc) <= 1;
};

/** Can `next` be added to the end of `path`? */
export function canExtend(st: ChainState, path: number[], next: number): boolean {
  if (next < 0 || next >= st.cells.length || path.includes(next)) return false;
  if (!path.length) return true;
  const last = path[path.length - 1];
  if (!touching(st, last, next)) return false;
  const lv = st.cells[last], nv = st.cells[next];
  if (path.length === 1) return nv === lv; // the first link must be a pair
  return nv === lv || nv === lv * 2;
}

export function chainValue(st: ChainState, path: number[]) {
  return ceilPow2(path.reduce((a, i) => a + st.cells[i], 0));
}

/** Is there any touching equal pair left? */
export function hasMove(st: ChainState) {
  for (let i = 0; i < st.cells.length; i++) {
    const r = Math.floor(i / st.cols), c = i % st.cols;
    for (const [dr, dc] of [[0, 1], [1, -1], [1, 0], [1, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr < st.rows && nc >= 0 && nc < st.cols && st.cells[nr * st.cols + nc] === st.cells[i]) return true;
    }
  }
  return false;
}

export interface ChainResult { state: ChainState; value: number; at: number; gained: number }

/** Join a valid path (≥ 2 tiles). Returns null if the path breaks the rules. */
export function playChain(st: ChainState, path: number[]): ChainResult | null {
  if (st.over || path.length < 2) return null;
  for (let i = 1; i < path.length; i++) if (!canExtend(st, path.slice(0, i), path[i])) return null;
  const value = chainValue(st, path);
  const cells: (number | null)[] = st.cells.slice();
  const at = path[path.length - 1];
  for (const i of path) cells[i] = null;
  cells[at] = value;
  // gravity, column by column, then refill from the top
  let seed = st.seed;
  const floor = spawnFloor(st.cells.concat(value));
  for (let c = 0; c < st.cols; c++) {
    const col: number[] = [];
    for (let r = st.rows - 1; r >= 0; r--) { const v = cells[r * st.cols + c]; if (v !== null) col.push(v); }
    while (col.length < st.rows) { const [v, n] = spawn(seed, floor); col.push(v); seed = n; }
    for (let r = st.rows - 1, k = 0; r >= 0; r--, k++) cells[r * st.cols + c] = col[k];
  }
  const score = st.score + value;
  const next: ChainState = { ...st, cells: cells as number[], score, best: Math.max(st.best, score), moves: st.moves + 1, seed };
  next.over = !hasMove(next);
  return { state: next, value, at, gained: value };
}
