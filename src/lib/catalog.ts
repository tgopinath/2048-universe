import { Grid3x3, Infinity as Inf, Timer, Map, Swords, Users, ShieldAlert, CalendarDays, Crown, Ghost, Bot, Puzzle, GraduationCap, type LucideIcon } from 'lucide-react';
import {
  classicConfig, sizeConfig, timeAttackConfig, survivalConfig, dailyConfig, levelConfig, randomSeed, decodeBoard, decodeMoves,
  AI_LEVELS, DEFAULT_RULES, TIME_OPTIONS, SIZE_OPTIONS, fmtSec, type AiLevel, type GameConfig,
} from '@/engine';
import type { Opponent } from '@/components/GameScreen';
import { getData } from './store';
import { bestSession } from './progression';

export interface ModeCard { id: string; name: string; tag: string; desc: string; icon: LucideIcon; color: string; href: string; online?: boolean }

export const MODES: ModeCard[] = [
  { id: 'classic', name: 'Classic', tag: 'Endless', desc: 'Pure merging. No timer. Chase 2048 and beyond.', icon: Inf, color: '#00F5FF', href: '/game/?m=classic' },
  { id: 'time', name: 'Time Attack', tag: '30s – 5m', desc: 'Hit the target tile before the clock runs out.', icon: Timer, color: '#FF8A00', href: '/play/time/' },
  { id: 'level', name: 'Level Journey', tag: '100 levels', desc: '10 worlds, new mechanics, boss boards.', icon: Map, color: '#9D4EDD', href: '/campaign/' },
  { id: 'battle', name: 'Multiplayer', tag: '1v1 · 2v2', desc: 'Same seed, live scores, real opponents.', icon: Swords, color: '#FF2E93', href: '/battle/', online: true },
  { id: 'survival', name: 'Survival', tag: 'Rising pressure', desc: 'Spawns ramp up and locks rain down. Last as long as you can.', icon: ShieldAlert, color: '#39FF14', href: '/game/?m=survival' },
  { id: 'daily', name: 'Daily Challenge', tag: '3 attempts', desc: 'One board for the whole world, every day.', icon: CalendarDays, color: '#FFD700', href: '/game/?m=daily' },
  { id: 'challenge', name: 'Friend Challenge', tag: 'Share a link', desc: 'Set a target and time, send it on WhatsApp.', icon: Users, color: '#276BFF', href: '/challenge/' },
  { id: 'tournament', name: 'Tournaments', tag: 'Daily · weekly', desc: 'Bracket and points events with rewards.', icon: Crown, color: '#C77DFF', href: '/tournaments/', online: true },
];

export const EXTRAS: ModeCard[] = [
  { id: 'ai', name: 'AI Rival', tag: '4 levels', desc: 'Race a machine on the same board.', icon: Bot, color: '#FF2E93', href: '/battle/#ai' },
  { id: 'size', name: 'Board Sizes', tag: '3×3 – 8×8', desc: 'Classic on a tiny 3×3 up to a huge 8×8.', icon: Grid3x3, color: '#FFD700', href: '/play/sizes/' },
  { id: 'ghost', name: 'Ghost Run', tag: 'Your best', desc: 'Replay your best seed against your own ghost.', icon: Ghost, color: '#A5A5C7', href: '/game/?m=ghost' },
  { id: 'custom', name: 'Custom Boards', tag: 'Create & share', desc: 'Design a puzzle and send it to friends.', icon: Puzzle, color: '#39FF14', href: '/editor/' },
  { id: 'academy', name: 'Training Academy', tag: 'Learn', desc: 'Interactive lessons and a coached game.', icon: GraduationCap, color: '#00F5FF', href: '/academy/' },
];

export interface Built { config: GameConfig; opponent?: Opponent; backHref: string; next?: string; nextLabel?: string; error?: string }

/** Build a game from URL params — every mode is a link, so everything is shareable/bookmarkable. */
export function buildGame(q: URLSearchParams): Built {
  const m = q.get('m') ?? 'classic';
  switch (m) {
    case 'time': {
      const t = Number(q.get('t') ?? 60);
      const i = TIME_OPTIONS.findIndex((o) => o.sec === t);
      const nx = i >= 0 ? TIME_OPTIONS[i + 1] : undefined;
      return { config: timeAttackConfig(randomSeed(), t), backHref: '/play/time/', next: nx ? `/game/?m=time&t=${nx.sec}` : '/game/?m=survival', nextLabel: nx ? `Next: ${nx.target} in ${fmtSec(nx.sec)}` : 'Next: Survival' };
    }
    case 'size': {
      const n = Number(q.get('n') ?? 5);
      const nx = SIZE_OPTIONS.find((o) => o.n === n + 1);
      return { config: sizeConfig(randomSeed(), n), backHref: '/play/sizes/', next: nx ? `/game/?m=size&n=${nx.n}` : '/game/?m=survival', nextLabel: nx ? `Next: ${nx.n}×${nx.n} board` : 'Next: Survival' };
    }
    case 'survival': return { config: survivalConfig(randomSeed()), backHref: '/play/' };
    case 'daily': return { config: dailyConfig(), backHref: '/' };
    case 'level': {
      const l = Number(q.get('l') ?? 1);
      return { config: levelConfig(l), backHref: '/campaign/', next: l < 100 ? `/game/?m=level&l=${l + 1}` : undefined, nextLabel: l % 10 === 0 ? 'Next world' : 'Next level' };
    }
    case 'ai': {
      const lvl = (q.get('lvl') ?? 'pilot') as AiLevel;
      const info = AI_LEVELS.find((a) => a.id === lvl) ?? AI_LEVELS[1];
      const cfg = classicConfig(randomSeed());
      return { config: { ...cfg, mode: 'ai', title: `vs ${info.name} AI`, continueAfterWin: true, undo: 0, hints: 0 }, opponent: { kind: 'ai', name: info.name, level: info.id }, backHref: '/battle/' };
    }
    case 'ghost': {
      const key = q.get('k') ?? 'classic';
      const s = bestSession(getData(), key);
      if (!s) return { config: classicConfig(randomSeed()), backHref: '/play/', error: 'Play a full game first — your best run becomes your ghost.' };
      return {
        config: { ...s.config, title: 'Ghost Run', undo: 0, hints: 0, continueAfterWin: true },
        opponent: { kind: 'ghost', name: 'Ghost', moves: decodeMoves(s.moves), finalScore: s.score }, backHref: '/play/',
      };
    }
    case 'tournament': {
      const slug = q.get('slug') ?? '';
      const seed = Number(q.get('seed')) >>> 0;
      const cfg = classicConfig(seed);
      return { config: { ...cfg, mode: 'tournament', title: q.get('name') ?? 'Tournament', ranked: true, undo: 0, hints: 0, tournament: slug }, backHref: '/tournaments/' };
    }
    case 'coach': {
      const cfg = classicConfig(randomSeed());
      return { config: { ...cfg, title: 'Coached game', hints: 99, undo: 99 }, backHref: '/academy/' };
    }
    case 'custom': {
      const b = decodeBoard(q.get('b') ?? '');
      if (!b) return { config: classicConfig(randomSeed()), backHref: '/editor/', error: 'This custom board link is broken.' };
      return {
        config: { mode: 'custom', title: b.name, rules: { ...DEFAULT_RULES, ...b.rules }, objective: { type: 'tile', target: b.target }, seed: Number(q.get('s') ?? randomSeed()), moveLimit: b.moveLimit, undo: 1, hints: 1 },
        backHref: '/editor/',
      };
    }
    default: return { config: classicConfig(randomSeed()), backHref: '/play/', next: '/game/?m=size&n=5', nextLabel: 'Next: 5×5 board' };
  }
}
