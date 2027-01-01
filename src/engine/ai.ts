// Expectimax AI — powers hints, the AI opponent and the Training Academy coach.
import { legalMoves, slideOnly, emptyCells, cloneState } from './engine';
import type { Dir, GameState, Rules } from './types';
import { DIRS, colsOf } from './types';
import { nextRandom } from './rng';

export type AiLevel = 'rookie' | 'pilot' | 'ace' | 'legend';
export const AI_LEVELS: { id: AiLevel; name: string; depth: number; noise: number; speedMs: number }[] = [
  { id: 'rookie', name: 'Rookie', depth: 0, noise: 0.55, speedMs: 900 },
  { id: 'pilot', name: 'Pilot', depth: 1, noise: 0.2, speedMs: 650 },
  { id: 'ace', name: 'Ace', depth: 2, noise: 0.05, speedMs: 450 },
  { id: 'legend', name: 'Legend', depth: 3, noise: 0, speedMs: 320 },
];

function value(s: GameState, i: number): number {
  const t = s.cells[i];
  if (!t) return 0;
  if (t.k === 'n' || t.k === 'ice' || t.k === 'mystery') return t.v;
  return 0;
}

/** Board heuristic: open space, monotonic rows/cols, smoothness, big tile in a corner. */
export function evaluate(s: GameState): number {
  const rows = s.size, n = colsOf(s);
  const empty = emptyCells(s).length;
  let mono = 0, smooth = 0, maxV = 0, maxAt = 0;
  for (let i = 0; i < rows * n; i++) {
    const v = value(s, i);
    if (v > maxV) { maxV = v; maxAt = i; }
  }
  const lg = (v: number) => (v ? Math.log2(v) : 0);
  for (let r = 0; r < rows; r++) {
    let inc = 0, dec = 0;
    for (let c = 0; c < n - 1; c++) {
      const a = lg(value(s, r * n + c)), b = lg(value(s, r * n + c + 1));
      if (a > b) dec += a - b; else inc += b - a;
      if (a && b) smooth -= Math.abs(a - b);
    }
    mono -= Math.min(inc, dec);
  }
  for (let c = 0; c < n; c++) {
    let inc = 0, dec = 0;
    for (let r = 0; r < rows - 1; r++) {
      const a = lg(value(s, r * n + c)), b = lg(value(s, (r + 1) * n + c));
      if (a > b) dec += a - b; else inc += b - a;
      if (a && b) smooth -= Math.abs(a - b);
    }
    mono -= Math.min(inc, dec);
  }
  const corners = [0, n - 1, n * (rows - 1), n * rows - 1];
  const corner = corners.includes(maxAt) ? lg(maxV) * 2 : 0;
  const locks = s.cells.filter((c) => c?.k === 'lock').length;
  return empty * 2.7 + mono * 1.0 + smooth * 0.1 + corner + lg(maxV) * 0.5 - locks * 1.5;
}

function expect(s: GameState, depth: number, rules: Rules): number {
  const empty = emptyCells(s);
  if (!empty.length) return maxNode(s, depth, rules);
  // sample at most 6 cells to keep it fast on low-end phones
  const sample = empty.length > 6 ? empty.filter((_, i) => i % Math.ceil(empty.length / 6) === 0) : empty;
  let total = 0;
  for (const i of sample) {
    for (const [v, p] of [[2, 0.9], [4, 0.1]] as const) {
      const st = cloneState(s);
      st.cells[i] = { id: -1, v, k: 'n' };
      total += p * maxNode(st, depth, rules);
    }
  }
  return total / sample.length;
}

function maxNode(s: GameState, depth: number, rules: Rules): number {
  if (depth <= 0) return evaluate(s);
  let best = -Infinity;
  for (const d of DIRS) {
    const r = slideOnly(s, d, rules);
    if (!r.moved) continue;
    best = Math.max(best, r.gain * 0.02 + expect(r.state, depth - 1, rules));
  }
  return best === -Infinity ? evaluate(s) - 1000 : best;
}

/** Best raw direction for this state (already accounts for reverse controls). */
export function bestMove(s: GameState, rules: Rules, depth = 2): { dir: Dir | null; scores: Partial<Record<Dir, number>> } {
  const physical = legalMoves(s, rules);
  const scores: Partial<Record<Dir, number>> = {};
  let best: Dir | null = null, bestScore = -Infinity;
  for (const d of physical) {
    const r = slideOnly(s, d, rules);
    const sc = r.gain * 0.02 + (depth > 0 ? expect(r.state, depth - 1, rules) : evaluate(r.state));
    scores[d] = sc;
    if (sc > bestScore) { bestScore = sc; best = d; }
  }
  if (best && rules.reverse) best = ({ up: 'down', down: 'up', left: 'right', right: 'left' } as const)[best];
  return { dir: best, scores };
}

/** AI opponent pick with difficulty-based noise; deterministic from aiRng. */
export function aiPick(s: GameState, rules: Rules, level: AiLevel, aiRng: number): { dir: Dir | null; rng: number } {
  const cfg = AI_LEVELS.find((l) => l.id === level)!;
  const [roll, r1] = nextRandom(aiRng);
  const legal = legalMoves(s, rules);
  if (!legal.length) return { dir: null, rng: r1 };
  if (roll < cfg.noise) {
    const [pick, r2] = nextRandom(r1);
    let d = legal[Math.floor(pick * legal.length)];
    if (rules.reverse) d = ({ up: 'down', down: 'up', left: 'right', right: 'left' } as const)[d];
    return { dir: d, rng: r2 };
  }
  return { dir: bestMove(s, rules, cfg.depth).dir, rng: r1 };
}
