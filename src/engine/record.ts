// Compact move encoding + shareable links for friend challenges and custom boards.
import type { Dir, Rules } from './types';
import type { GameConfig } from './modes';

const CODE: Record<Dir, string> = { up: 'u', down: 'd', left: 'l', right: 'r' };
const DECODE: Record<string, Dir> = { u: 'up', d: 'down', l: 'left', r: 'right' };

export const encodeMoves = (m: Dir[]) => m.map((d) => CODE[d]).join('');
export const decodeMoves = (s: string): Dir[] => [...s].map((c) => DECODE[c]).filter(Boolean);

function b64(json: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(json));
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64<T>(s: string): T | null {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export interface ChallengePayload {
  v: 1;
  /** challenger display name */
  by: string;
  base: 'classic' | 'time' | 'survival' | 'custom';
  seed: number;
  target: number;
  time?: number;
  rules?: Rules;
  /** challenger result, when they already played */
  score?: number;
  tile?: number;
  /** challenger moves, for ghost + verification */
  moves?: string;
  /** expiry, epoch ms */
  exp: number;
  /** a reply carries the original challenger's result */
  reply?: { by: string; score: number; tile: number };
}

export const encodeChallenge = (p: ChallengePayload) => b64(p);
export const decodeChallenge = (s: string) => {
  const p = unb64<ChallengePayload>(s);
  return p && p.v === 1 && typeof p.seed === 'number' ? p : null;
};

export function challengeConfig(p: ChallengePayload): GameConfig {
  const rules: Rules = p.rules ?? { size: 4, spawn4: 0.1, spawnCount: 1, startTiles: 2 };
  return {
    mode: 'challenge', title: `Challenge from ${p.by}`, rules, seed: p.seed, undo: 0, hints: 0, ranked: true,
    objective: { type: 'tile', target: p.target }, timeLimit: p.time, continueAfterWin: !p.time,
  };
}

export interface CustomBoard {
  v: 1;
  name: string;
  rules: Rules;
  target: number;
  moveLimit?: number;
}
export const encodeBoard = (b: CustomBoard) => b64(b);
export const decodeBoard = (s: string) => {
  const b = unb64<CustomBoard>(s);
  return b && b.v === 1 && b.rules?.size ? b : null;
};
