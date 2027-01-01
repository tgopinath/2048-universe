import { describe, expect, it } from 'vitest';
import {
  move, newGame, replay, canMove, legalMoves, bestMove, aiPick, DEFAULT_RULES, levelConfig, dailyConfig,
  status, encodeChallenge, decodeChallenge, encodeMoves, decodeMoves, LEVEL_COUNT, WORLDS, worldAt, nextRandom, classicConfig, sizeConfig, timeAttackConfig,
  type GameState, type Rules, type Tile, type Dir,
} from '../index';

const R: Rules = { ...DEFAULT_RULES, spawnCount: 0, startTiles: 0, sweep: 64 };

/** Build a state from a row-major grid. Numbers are normal tiles, strings are specials. */
function board(rows: (number | string | null)[][]): GameState {
  const size = rows.length;
  let id = 1;
  const cells = rows.flat().map((v): Tile | null => {
    if (v === null || v === 0) return null;
    if (typeof v === 'number') return { id: id++, v, k: 'n' };
    if (v === 'L') return { id: id++, v: 0, k: 'lock', c: 1 };
    if (v === 'B') return { id: id++, v: 0, k: 'bomb' };
    if (v === 'W') return { id: id++, v: 0, k: 'wild' };
    if (v.startsWith('I')) return { id: id++, v: Number(v.slice(1)), k: 'ice', c: 1 };
    if (v.startsWith('M')) return { id: id++, v: Number(v.slice(1)), k: 'mystery', c: 1 };
    if (v.startsWith('X')) return { id: id++, v: Number(v.slice(1)), k: 'n', x2: true };
    throw new Error(v);
  });
  return { size, cells, score: 0, moves: 0, merges: 0, maxTile: 0, locksBroken: 0, rng: 1, nextId: id, over: false };
}
const vals = (s: GameState) => {
  const out: (number | string | null)[][] = [];
  for (let r = 0; r < s.size; r++) out.push(s.cells.slice(r * s.size, r * s.size + s.size).map((c) => (c ? (c.k === 'n' ? c.v : c.k) : null)));
  return out;
};

describe('core merging', () => {
  it('slides and merges left', () => {
    const r = move(board([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(r.moved).toBe(true);
    expect(vals(r.state)[0]).toEqual([4, null, null, null]);
    expect(r.state.score).toBe(4);
  });
  it('merges each tile at most once per move', () => {
    const r = move(board([[2, 2, 2, 2], [4, 4, 8, 0], [2, 0, 0, 2], [0, 0, 0, 0]]), 'left', R);
    expect(vals(r.state)[0]).toEqual([4, 4, null, null]);
    expect(vals(r.state)[1]).toEqual([8, 8, null, null]);
    expect(vals(r.state)[2]).toEqual([4, null, null, null]);
    expect(r.state.score).toBe(4 + 4 + 8 + 4);
  });
  it('merges from the wall side first (right)', () => {
    const r = move(board([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right', R);
    expect(vals(r.state)[0]).toEqual([null, null, 2, 4]);
  });
  it('handles up and down', () => {
    const s = board([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [4, 0, 0, 0]]);
    expect(vals(move(s, 'up', R).state).map((r) => r[0])).toEqual([4, 8, null, null]);
    expect(vals(move(s, 'down', R).state).map((r) => r[0])).toEqual([null, null, 4, 8]);
  });
  it('reports no move when nothing changes', () => {
    const s = board([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(s, 'left', R);
    expect(r.moved).toBe(false);
    expect(r.state).toBe(s);
  });
  it('spawns exactly one tile after a move', () => {
    const rules = { ...DEFAULT_RULES, startTiles: 0 };
    const r = move(board([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', rules);
    expect(r.state.cells.filter(Boolean).length).toBe(2);
    expect(r.spawnedIds.length).toBe(1);
  });
  it('detects game over', () => {
    const s = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
    expect(canMove(s)).toBe(false);
    expect(legalMoves(s)).toEqual([]);
  });
  it('produces motions for every tile', () => {
    const r = move(board([[0, 2, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(r.motions.filter((m) => m.gone).length).toBe(2);
    expect(r.mergedIds.length).toBe(1);
  });
});

describe('special tiles', () => {
  it('locks block sliding and break after an adjacent merge', () => {
    const s = board([[0, 'L', 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(s, 'left', R);
    expect(vals(r.state)[0]).toEqual([null, null, 4, null]); // lock broke (hp 1), 4 stayed in its segment
    expect(r.state.locksBroken).toBe(1);
  });
  it('ice does not move, then thaws', () => {
    const s = board([['I4', 0, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const r = move(s, 'right', R);
    expect(vals(r.state)[0]).toEqual([4, null, null, 2]); // thawed to a normal 4 after the move
    expect(r.state.cells[0]!.k).toBe('n');
  });
  it('bombs destroy the tile they hit', () => {
    const r = move(board([[8, 'B', 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(vals(r.state)[0]).toEqual([null, null, null, null]);
    expect(r.blasts).toBe(1);
  });
  it('wildcards double any number', () => {
    const r = move(board([[16, 'W', 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(vals(r.state)[0]).toEqual([32, null, null, null]);
  });
  it('wild + wild does not merge', () => {
    const r = move(board([[0, 0, 'W', 'W'], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(vals(r.state)[0]).toEqual(['wild', 'wild', null, null]);
  });
  it('x2 tiles double the merge score', () => {
    const r = move(board([['X8', 8, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(r.gain).toBe(32);
  });
  it('mystery tiles do not merge until revealed', () => {
    const s = board([['M2', 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    expect(move(s, 'left', R).moved).toBe(false);
    const r = move(s, 'down', R); // a real move reveals it (c = 1)
    expect(r.state.cells.find((c) => c && c.v === 2 && c.k === 'n')).toBeTruthy();
  });
  it('reverse controls invert input', () => {
    const r = move(board([[0, 0, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right', { ...R, reverse: true });
    expect(vals(r.state)[0]).toEqual([4, null, null, null]);
  });
  it('gravity pulls tiles to the floor after any move', () => {
    const r = move(board([[0, 0, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', { ...R, gravity: true });
    expect(vals(r.state)[3]).toEqual([2, null, null, null]);
  });
  it('fixed tiles split a line into independent segments', () => {
    const r = move(board([[2, 'I8', 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', R);
    expect(vals(r.state)[0]).toEqual([2, 8, 4, null]);
  });
});

describe('determinism', () => {
  it('same seed gives the same board', () => {
    expect(newGame(DEFAULT_RULES, 42).cells).toEqual(newGame(DEFAULT_RULES, 42).cells);
    expect(newGame(DEFAULT_RULES, 42).cells).not.toEqual(newGame(DEFAULT_RULES, 43).cells);
  });
  it('replay reproduces a played game exactly', () => {
    let s = newGame(DEFAULT_RULES, 7);
    const moves: Dir[] = [];
    let rng = 99;
    for (let i = 0; i < 300 && !s.over; i++) {
      const legal = legalMoves(s);
      const [v, n] = nextRandom(rng); rng = n;
      const d = legal[Math.floor(v * legal.length)];
      s = move(s, d, DEFAULT_RULES).state;
      moves.push(d);
    }
    const rp = replay(DEFAULT_RULES, 7, moves);
    expect(rp.valid).toBe(true);
    expect(rp.state.score).toBe(s.score);
    expect(rp.state.cells).toEqual(s.cells);
  });
  it('replay rejects impossible moves (anti-cheat)', () => {
    const rp = replay(DEFAULT_RULES, 7, ['left', 'left', 'left', 'left', 'left', 'left']);
    expect(rp.valid).toBe(false);
  });
  it('move codes round-trip', () => {
    const m: Dir[] = ['up', 'left', 'down', 'right'];
    expect(decodeMoves(encodeMoves(m))).toEqual(m);
  });
  it('challenge links round-trip', () => {
    const p = { v: 1 as const, by: 'Nova', base: 'classic' as const, seed: 123, target: 512, exp: 1, score: 900 };
    expect(decodeChallenge(encodeChallenge(p))).toEqual(p);
    expect(decodeChallenge('garbage')).toBeNull();
  });
});

describe('AI', () => {
  it('suggests a legal move', () => {
    const s = newGame(DEFAULT_RULES, 3);
    const { dir } = bestMove(s, DEFAULT_RULES, 2);
    expect(dir).not.toBeNull();
    expect(move(s, dir!, DEFAULT_RULES).moved).toBe(true);
  });
  it('legend AI beats random play on average', () => {
    const play = (smart: boolean, seed: number) => {
      let s = newGame(DEFAULT_RULES, seed), rng = seed;
      for (let i = 0; i < 250 && !s.over; i++) {
        const p = smart ? aiPick(s, DEFAULT_RULES, 'ace', rng) : aiPick(s, DEFAULT_RULES, 'rookie', rng);
        rng = p.rng;
        if (!p.dir) break;
        const nxt = move(s, p.dir, DEFAULT_RULES);
        if (!nxt.moved) {
          const l = legalMoves(s); if (!l.length) break;
          s = move(s, l[0], DEFAULT_RULES).state;
        } else s = nxt.state;
      }
      return s.score;
    };
    let smart = 0, dumb = 0;
    for (const seed of [1, 2, 3]) { smart += play(true, seed); dumb += play(false, seed); }
    expect(smart).toBeGreaterThan(dumb);
  }, 30000);
});

describe('modes', () => {
  it('has 2,600 levels across 260 worlds, all playable', () => {
    expect(WORLDS.length).toBe(10);
    expect(LEVEL_COUNT).toBe(2600);
    for (let l = 1; l <= LEVEL_COUNT; l++) {
      const cfg = levelConfig(l);
      const s = newGame(cfg.rules, cfg.seed);
      expect(canMove(s, cfg.rules)).toBe(true);
      expect(cfg.title).toBeTruthy();
    }
    expect(levelConfig(10).mode).toBe('boss');
    expect(levelConfig(31).rules.size).toBe(3);
    expect(levelConfig(61).rules.reverse).toBe(true);
  });
  it('generated worlds get harder towards the end', () => {
    expect(worldAt(11).name).toBeTruthy();
    expect(worldAt(260).tier).toBe('Infinite');
    const target = (l: number) => { const o = levelConfig(l).objective; return o.type === 'tile' ? o.target : 0; };
    expect(target(2600)).toBeGreaterThan(target(110));
    expect(levelConfig(2600).undo).toBe(0);
    expect(levelConfig(2600).mode).toBe('boss');
  });
  it('daily is identical for everyone on a date and differs across dates', () => {
    expect(dailyConfig('2026-12-02').seed).toBe(dailyConfig('2026-12-02').seed);
    expect(dailyConfig('2026-12-02').seed).not.toBe(dailyConfig('2026-12-03').seed);
  });
  it('status handles win, timeout and move limit', () => {
    const cfg = levelConfig(1);
    const s = newGame(cfg.rules, cfg.seed);
    expect(status(cfg, s, 0)).toBe('playing');
    expect(status(cfg, { ...s, maxTile: 4096 }, 0)).toBe('won');
    expect(status({ ...cfg, timeLimit: 10 }, s, 11)).toBe('lost');
    expect(status({ ...cfg, moveLimit: 5 }, { ...s, moves: 5 }, 0)).toBe('lost');
  });
});

describe('board sizes', () => {
  it('builds every square and rectangle board, and they play and replay', async () => {
    const { sizeConfig, SIZE_OPTIONS } = await import('../index');
    for (const o of SIZE_OPTIONS) {
      const cfg = sizeConfig(1234, o.key);
      expect(cfg.rules.size).toBe(o.h);
      expect(cfg.rules.cols ?? cfg.rules.size).toBe(o.w);
      const s0 = newGame(cfg.rules, cfg.seed);
      expect(s0.cells.length).toBe(o.w * o.h);
      expect(s0.cells.filter(Boolean).length).toBe(cfg.rules.startTiles);
      let s = s0; const dirs: Dir[] = [];
      for (let i = 0; i < 40 && !s.over; i++) { const d = (['left', 'up', 'right', 'down'] as Dir[])[i % 4]; const r = move(s, d, cfg.rules); if (r.moved) { s = r.state; dirs.push(d); } }
      expect(s.cells.length).toBe(o.w * o.h);
      const rp = replay(cfg.rules, cfg.seed, dirs); expect(rp.valid).toBe(true); expect(rp.state.score).toBe(s.score);
    }
    expect(sizeConfig(1, 99).rules.size).toBe(4);
    expect(sizeConfig(1, 5).rules.cols).toBeUndefined(); // squares stay exactly as before
  });
});

/** Build a rectangle state from a row-major grid (width = row length, height = row count). */
function rectBoard(grid: number[][]): GameState {
  let id = 1;
  const cells = grid.flat().map((v): Tile | null => (v ? { id: id++, v, k: 'n' } : null));
  return { size: grid.length, cols: grid[0].length, cells, score: 0, moves: 0, merges: 0, maxTile: Math.max(...grid.flat()), locksBroken: 0, rng: 42, nextId: id, over: false };
}
const rvals = (s: GameState) => s.cells.map((c) => (c ? c.v : 0));
const RR: Rules = { ...DEFAULT_RULES, spawnCount: 0, startTiles: 0 };

describe('rectangle boards (width ≠ height)', () => {
  // 3 wide × 4 tall
  const tall = () => rectBoard([
    [2, 2, 0],
    [4, 0, 4],
    [0, 8, 8],
    [2, 0, 2],
  ]);
  it('slides and merges along 3-wide rows', () => {
    const r = move(tall(), 'left', { ...RR, size: 4, cols: 3 });
    expect(rvals(r.state)).toEqual([4, 0, 0, 8, 0, 0, 16, 0, 0, 4, 0, 0]);
    expect(r.gain).toBe(4 + 8 + 16 + 4);
    const rr = move(tall(), 'right', { ...RR, size: 4, cols: 3 });
    expect(rvals(rr.state)).toEqual([0, 0, 4, 0, 0, 8, 0, 0, 16, 0, 0, 4]);
  });
  it('slides and merges along 4-tall columns', () => {
    const up = move(tall(), 'up', { ...RR, size: 4, cols: 3 });
    // column 0: 2,4,_,2 → 2,4,2 ; column 1: 2,_,8,_ → 2,8 ; column 2: _,4,8,2 → 4,8,2
    expect(rvals(up.state)).toEqual([2, 2, 4, 4, 8, 8, 2, 0, 2, 0, 0, 0]);
    const down = move(tall(), 'down', { ...RR, size: 4, cols: 3 });
    expect(rvals(down.state)).toEqual([0, 0, 0, 2, 0, 4, 4, 2, 8, 2, 8, 2]);
  });
  it('merges a full column of four into two on a 2 wide × 4 tall board', () => {
    const s = rectBoard([[2, 0], [2, 0], [2, 0], [2, 0]]);
    const r = move(s, 'down', { ...RR, size: 4, cols: 2 });
    expect(rvals(r.state)).toEqual([0, 0, 0, 0, 4, 0, 4, 0]);
    expect(r.state.merges).toBe(2);
  });
  it('works on wide boards too (4 wide × 2 tall) and keeps motions inside the board', () => {
    const s = rectBoard([[2, 2, 2, 2], [0, 4, 0, 4]]);
    const r = move(s, 'right', { ...RR, size: 2, cols: 4 });
    expect(rvals(r.state)).toEqual([0, 0, 4, 4, 0, 0, 0, 8]);
    for (const m of r.motions) { expect(m.to).toBeGreaterThanOrEqual(0); expect(m.to).toBeLessThan(8); }
  });
  it('spawns only inside the rectangle', () => {
    const rules: Rules = { ...DEFAULT_RULES, size: 6, cols: 4 };
    let s = newGame(rules, 7);
    expect(s.cells.length).toBe(24);
    expect(s.cols).toBe(4);
    for (let i = 0; i < 30 && !s.over; i++) { const r = move(s, (['left', 'down', 'right', 'up'] as Dir[])[i % 4], rules); if (r.moved) s = r.state; }
    expect(s.cells.length).toBe(24);
  });
  it('detects game over on a full rectangle with no merges, not before', () => {
    const rules = { ...RR, size: 4, cols: 3 };
    const stuck = rectBoard([[2, 4, 2], [4, 2, 4], [2, 4, 2], [4, 2, 4]]);
    expect(canMove(stuck, rules)).toBe(false);
    expect(legalMoves(stuck, rules)).toEqual([]);
    // a vertical pair in the last row/column pair only exists because the board is 4 tall
    const open = rectBoard([[2, 4, 2], [4, 2, 4], [2, 4, 2], [2, 8, 16]]);
    expect(canMove(open, rules)).toBe(true);
    expect(legalMoves(open, rules).sort()).toEqual(['down', 'up']);
  });
  it('a move that fills the last cell ends the game', () => {
    // 3×4 with one gap; after sliding left the spawn fills it and nothing can merge
    const rules: Rules = { ...DEFAULT_RULES, size: 4, cols: 3, spawn4: 0, spawnCount: 1, startTiles: 0 };
    const s = rectBoard([[0, 2, 4], [4, 2, 4], [2, 4, 2], [4, 2, 4]]);
    const r = move(s, 'left', rules);
    expect(r.moved).toBe(true);
    expect(r.state.cells.filter(Boolean).length).toBe(12);
    expect(r.state.over).toBe(true);
  });
  it('the AI and hints pick legal moves on rectangles', () => {
    const rules = { ...RR, size: 4, cols: 3 };
    const s = tall();
    const hint = bestMove(s, rules, 2).dir;
    expect(hint && legalMoves(s, rules).includes(hint)).toBe(true);
    const ai = aiPick(s, rules, 'legend', 9).dir;
    expect(ai && legalMoves(s, rules).includes(ai)).toBe(true);
  });
  it('round-trips through challenge links with its width', () => {
    const rules: Rules = { ...DEFAULT_RULES, size: 8, cols: 6 };
    const p = decodeChallenge(encodeChallenge({ v: 1, by: 'Me', base: 'classic', seed: 5, target: 4096, rules, exp: Date.now() + 1e6 }));
    expect(p?.rules?.cols).toBe(6);
    expect(newGame(p!.rules!, 5).cells.length).toBe(48);
  });
  it('gives rectangles their own keys and labels', async () => {
    const { boardKey, boardLabel, sizeConfig, SIZE_TIERS, isBigBoard, sizeOption } = await import('../index');
    const c = sizeConfig(1, '4x6');
    expect(boardKey(c.rules)).toBe('4x6');
    expect(boardLabel(c.rules)).toBe('4×6');
    expect(c.title).toBe('4×6 · Level 3');
    expect(boardKey(sizeConfig(1, 5).rules)).toBe('5');
    expect(SIZE_TIERS['6x8']).toEqual([4096, 8192, 16384]);
    expect(isBigBoard(sizeOption('6x8')!)).toBe(true);
    expect(isBigBoard(sizeOption('5x7')!)).toBe(false);
    expect(sizeConfig(1, '4x6', 1024).title).toBe('4×6 · Level 1');
  });
});

describe('clear-out (sweep)', () => {
  const vals1 = (s: GameState) => s.cells.map((c) => (c ? c.v : 0));
  it('a first 64 clears every 2', () => {
    const st = board([[32, 32, 0, 0], [2, 4, 0, 0], [2, 8, 0, 0], [0, 0, 0, 2]]);
    st.maxTile = 32;
    const r = move(st, 'left', R);
    expect(r.swept?.value).toBe(2);
    expect(r.swept?.tiles.length).toBe(3);
    expect(vals1(r.state)).not.toContain(2);
    expect(vals1(r.state)).toContain(4);
  });
  it('a first 128 clears every 4 (not the 2s)', () => {
    const st = board([[64, 64, 0, 0], [2, 4, 0, 0], [4, 8, 0, 0], [0, 0, 0, 0]]);
    st.maxTile = 64;
    const r = move(st, 'left', R);
    expect(r.swept?.value).toBe(4);
    expect(vals1(r.state)).not.toContain(4);
    expect(vals1(r.state)).toContain(2);
  });
  it('does nothing when the merge is not a new record', () => {
    const st = board([[32, 32, 512, 0], [2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    st.maxTile = 512;
    expect(move(st, 'left', R).swept).toBeUndefined();
  });
  it('is off in every mode — all numbers stay', () => {
    expect(classicConfig(1).rules.sweep).toBeUndefined();
    expect(sizeConfig(1, 5).rules.sweep).toBeUndefined();
    expect(sizeConfig(1, 3).rules.sweep).toBeUndefined();
    expect(timeAttackConfig(1, 30).rules.sweep).toBeUndefined();
    expect(levelConfig(5).rules.sweep).toBeUndefined();
    expect(dailyConfig('2026-12-02').rules.sweep).toBeUndefined();
  });
  it('a cleared number never spawns again', () => {
    const spawns = (rules: Rules, maxTile: number) => {
      const out = new Set<number>();
      for (let seed = 1; seed < 200; seed++) {
        const st = board([[maxTile, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [8, 0, 0, 0]]);
        st.maxTile = maxTile; st.rng = seed;
        const r = move(st, 'right', { ...rules, spawnCount: 1 });
        r.state.cells.forEach((c) => { if (c && r.spawnedIds.includes(c.id)) out.add(c.v); });
      }
      return [...out].sort((a, b) => a - b);
    };
    const C = { ...classicConfig(1).rules, sweep: 512, sweepDiv: 256 };
    expect(spawns(C, 256)).toEqual([2, 4]);
    expect(spawns(C, 512)).toEqual([4, 8]);
    expect(spawns(C, 1024)).toEqual([8, 16]);
    expect(spawns(classicConfig(1).rules, 1024)).toEqual([2, 4]); // Classic keeps spawning 2s/4s
    expect(spawns(R, 64)).toEqual([4, 8]); // board sizes: 64 clears 2s
    expect(spawns({ ...R, sweep: undefined }, 512)).toEqual([2, 4]);
  });
  it('with sweep 512 ÷256: 512 clears the 2s, 1024 the 4s, 2048 the 8s', () => {
    const C = { ...classicConfig(1).rules, sweep: 512, sweepDiv: 256, spawnCount: 0, startTiles: 0 };
    const at = (big: number, prevMax: number) => {
      const st = board([[big / 2, big / 2, 0, 0], [2, 4, 8, 0], [2, 4, 8, 0], [0, 0, 0, 0]]);
      st.maxTile = prevMax;
      return move(st, 'left', C).swept?.value;
    };
    expect(at(512, 256)).toBe(2);
    expect(at(1024, 512)).toBe(4);
    expect(at(2048, 1024)).toBe(8);
    expect(at(256, 128)).toBeUndefined();
  });
  it('is off when the rule is not set', () => {
    const st = board([[32, 32, 0, 0], [2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    st.maxTile = 32;
    expect(move(st, 'left', { ...R, sweep: undefined }).swept).toBeUndefined();
  });
});
