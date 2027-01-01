import { describe, expect, it } from 'vitest';
import { classicConfig, levelConfig, sizeConfig } from '@/engine';
import { clearKey } from '../levels';
import { modeKey } from '../progression';
import { MODE_ITEMS, WELCOME, lockIdOf, modeLocked, playCoins, rewardFor, usedModes } from '../economy';
import { dailyMissions, recordSession, todaysSessions } from '../progression';
import { getData, type PlayerData, type Session } from '../store';

const player = (x: Partial<PlayerData> = {}): PlayerData => ({ ...getData(), ...x });
const game = (x: Partial<Session> = {}): Session => ({
  id: 'x', ts: 1, mode: 'classic', title: '', config: classicConfig(1), moves: 'U'.repeat(200), score: 0, maxTile: 64, merges: 0, durationSec: 60, result: 'lost', undos: 0, hints: 0, ...x,
});

describe('coins', () => {
  it('pays for every finished game, more for a win', () => {
    const lost = rewardFor(game(), false).coins, won = rewardFor(game({ result: 'won' }), false).coins;
    expect(lost).toBe(20); // 10 + 200/20
    expect(won).toBe(70); // + 50 for a Classic win
  });
  it('cannot be farmed: no coins for instant restarts, leaving early pays nothing, long games are capped', () => {
    expect(playCoins(4)).toBe(0);
    expect(playCoins(200, true)).toBe(0);
    expect(rewardFor(game({ result: 'quit' }), false)).toEqual({ coins: 0, gems: 0 });
    expect(playCoins(100000)).toBe(50);
  });
  it('Journey levels pay little, even in the last worlds', () => {
    const lvl = (level: number, mode: 'level' | 'boss', result: 'won' | 'lost' = 'won') => rewardFor(game({ mode, result, config: levelConfig(level) }), true).coins;
    expect(lvl(1, 'level', 'lost')).toBe(8); // 3 + 200/40
    expect(lvl(1, 'level')).toBe(13); // + 5 for the win
    expect(lvl(10, 'boss')).toBe(28);
    expect(lvl(2599, 'level')).toBe(28);
    expect(lvl(2600, 'boss')).toBe(43);
  });
});

describe('leaving a game early', () => {
  it('gives no XP, coins, achievements or mission progress; finishing gives them', () => {
    const { id: _i, ts: _t, ...g } = game({ score: 9000, maxTile: 512, merges: 200 });
    const before = getData().xp;
    const quit = recordSession({ ...g, result: 'quit' });
    expect([quit.xp, quit.coins, quit.gems, quit.unlocked.length]).toEqual([0, 0, 0, 0]);
    expect(getData().xp).toBe(before);
    expect(todaysSessions(getData())).toHaveLength(0);
    const fin = recordSession({ ...g, result: 'lost' });
    expect(fin.xp).toBeGreaterThan(0);
    expect(fin.coins).toBe(20);
    expect(todaysSessions(getData())).toHaveLength(1);
  });
});

describe('mode locks', () => {
  it('a new player has only Classic (and the Academy), and cannot buy a mode straight away', () => {
    const d = player();
    for (const m of ['time', 'level', 'boss', 'survival', 'daily', 'size', 'chain', 'ai', 'ghost', 'custom', 'challenge']) expect(modeLocked(d, m), m).toBe(true);
    for (const m of ['classic', 'academy']) expect(modeLocked(d, m), m).toBe(false);
    expect(Math.min(...MODE_ITEMS.map((m) => m.price.coins ?? Infinity))).toBeGreaterThan(WELCOME.coins);
  });
  it('buying opens exactly that mode; boss levels belong to the Journey', () => {
    const d = player({ inventory: ['mode:level'] });
    expect(lockIdOf('boss')).toBe('mode:level');
    expect(modeLocked(d, 'level') || modeLocked(d, 'boss')).toBe(false);
    expect(modeLocked(d, 'time')).toBe(true);
  });
  it('keeps modes used before locks existed', () => {
    const base = getData();
    const d = player({ levels: { 1: { stars: 3, best: 10 } }, totals: { ...base.totals, bestByMode: { classic: 5, 'time-30': 9, 'size-7': 4 } }, sessions: [game({ mode: 'level', config: levelConfig(1) })] });
    expect(usedModes(d).sort()).toEqual(['mode:bigboards', 'mode:level', 'mode:time']);
    // Board Sizes is locked for everyone, even with old results or the old free unlock
    expect(modeLocked({ ...d, inventory: ['mode:size', 'mode:bigboards'] }, 'size')).toBe(true);
    expect(modeLocked({ ...d, inventory: ['mode:sizes'] }, 'size')).toBe(false);
    expect(usedModes(player())).toEqual([]);
  });
  it('never gives a mission for a locked mode', () => {
    for (let i = 1; i <= 28; i++) {
      const day = `2027-02-${String(i).padStart(2, '0')}`;
      const ms = dailyMissions(player(), day);
      expect(new Set(ms.map((m) => m.id)).size).toBe(3);
      expect(ms.every((m) => !m.needs), day).toBe(true);
    }
  });
});

describe('rectangle board keys', () => {
  it('keep their own best, cleared-level and reward keys; squares are unchanged', () => {
    const rect = sizeConfig(1, '4x6', 2048), square = sizeConfig(1, 5, 2048);
    expect(modeKey({ mode: 'size', config: rect })).toBe('size-4x6');
    expect(modeKey({ mode: 'size', config: square })).toBe('size-5');
    expect(clearKey({ mode: 'size', config: rect })).toBe('size-4x6-2048');
    expect(clearKey({ mode: 'size', config: square })).toBe('size-5-2048');
    // squares pay as before: 15 + 10 per tier + 5 per side above 3
    expect(rewardFor(game({ mode: 'size', result: 'won', config: square }), false).coins - rewardFor(game({ mode: 'size', config: square }), false).coins).toBe(15 + 10 + 10);
    expect(rewardFor(game({ mode: 'size', result: 'won', config: rect }), false).coins - rewardFor(game({ mode: 'size', config: rect }), false).coins).toBe(15 + 10 + 10);
  });
  it('the tall big boards count as Big Boards for old saves', () => {
    expect(usedModes(player({ totals: { ...getData().totals, bestByMode: { 'size-6x8': 100 } } }))).toContain('mode:bigboards');
    expect(usedModes(player({ totals: { ...getData().totals, bestByMode: { 'size-5x7': 100 } } }))).not.toContain('mode:bigboards');
  });
});
