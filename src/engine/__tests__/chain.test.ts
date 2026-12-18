import { describe, expect, it } from 'vitest';
import { canExtend, ceilPow2, chainValue, hasMove, newChainGame, playChain, type ChainState } from '../chain';

/** 3×3 board from rows. */
const B = (rows: number[][]): ChainState => ({ cols: rows[0].length, rows: rows.length, cells: rows.flat(), score: 0, best: 0, moves: 0, over: false, seed: 7 });

describe('chain mode', () => {
  it('rounds sums up to a power of two', () => {
    expect(ceilPow2(4)).toBe(4);
    expect(ceilPow2(6)).toBe(8);
    expect(ceilPow2(10)).toBe(16);
  });

  it('first link must be a pair, then equal or double', () => {
    const s = B([[2, 2, 4], [8, 4, 16], [2, 2, 2]]);
    expect(canExtend(s, [0], 1)).toBe(true); // 2→2
    expect(canExtend(s, [0], 3)).toBe(false); // 2→8 first link not a pair
    expect(canExtend(s, [0, 1], 2)).toBe(true); // 2→4 double
    expect(canExtend(s, [0, 1, 2], 4)).toBe(true); // 4→4 diagonal-touching
    expect(canExtend(s, [0, 1, 2, 4], 5)).toBe(false); // 4→16 is ×4
    expect(canExtend(s, [0, 1], 0)).toBe(false); // no revisits
    expect(canExtend(s, [0], 8)).toBe(false); // not touching
  });

  it('joins a chain into one tile at the end and scores it', () => {
    const s = B([[2, 2, 4], [8, 4, 16], [2, 2, 2]]);
    const path = [0, 1, 2];
    expect(chainValue(s, path)).toBe(8); // 2+2+4 = 8
    const r = playChain(s, path)!;
    expect(r.value).toBe(8);
    expect(r.state.score).toBe(8);
    // the 8 lands where the chain ended and stays in the top row (nothing above it), column 2
    expect(r.state.cells[2]).toBe(8);
    expect(r.state.cells).toHaveLength(9);
    expect(r.state.cells.every((v) => v >= 2)).toBe(true);
  });

  it('rejects an invalid chain', () => {
    const s = B([[2, 4, 8], [16, 32, 64], [2, 4, 8]]);
    expect(playChain(s, [0, 1])).toBeNull();
  });

  it('ends when no touching pair is left', () => {
    expect(hasMove(B([[2, 4], [8, 16]]))).toBe(false);
    expect(hasMove(B([[2, 4], [8, 2]]))).toBe(true); // diagonal pair
  });

  it('new games are full and playable', () => {
    const g = newChainGame(42);
    expect(g.cells).toHaveLength(35);
    expect(g.cells.every((v) => [2, 4, 8, 16].includes(v))).toBe(true);
  });
});
