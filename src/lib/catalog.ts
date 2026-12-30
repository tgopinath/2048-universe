import { Grid3x3, Link2, Infinity as Inf, Timer, Map, Swords, Users, ShieldAlert, CalendarDays, Crown, Ghost, Bot, Puzzle, GraduationCap, type LucideIcon } from 'lucide-react';
import {
  classicConfig, sizeConfig, timeAttackConfig, survivalConfig, dailyConfig, levelConfig, randomSeed, decodeBoard, decodeMoves,
  AI_LEVELS, LEVEL_COUNT, DEFAULT_RULES, TIME_OPTIONS, SIZE_OPTIONS, SIZE_TIERS, SURVIVAL_LEVELS, fmtSec, type AiLevel, type GameConfig,
} from '@/engine';
import type { Opponent } from '@/components/GameScreen';
import { getData } from './store';
import { bestSession } from './progression';
import { owns } from './economy';
import { levelUnlocked, sizeUnlocked, survivalUnlocked, timeUnlocked, worldStars, WORLD_STAR_GATE } from './levels';

export interface ModeCard { id: string; name: string; tag: string; desc: string; icon: LucideIcon; color: string; href: string; online?: boolean }

export const MODES: ModeCard[] = [
  { id: 'classic', name: 'Classic', tag: 'Endless', desc: 'Pure merging. No timer. Chase 2048 and beyond.', icon: Inf, color: '#00F5FF', href: '/game/?m=classic' },
  { id: 'battle', name: 'Multiplayer', tag: '1v1 · 2v2', desc: 'Same seed, live scores, real opponents.', icon: Swords, color: '#FF2E93', href: '/battle/', online: true },
  { id: 'time', name: 'Time Attack', tag: '15 levels', desc: 'Hit the target tile before the clock runs out.', icon: Timer, color: '#FF8A00', href: '/play/time/' },
  { id: 'level', name: 'Level Journey', tag: '2,600 levels', desc: '260 worlds, each harder than the last. Years of play.', icon: Map, color: '#9D4EDD', href: '/campaign/' },
  { id: 'survival', name: 'Survival', tag: '10 levels + endless', desc: 'Spawns ramp up and locks rain down. Last as long as you can.', icon: ShieldAlert, color: '#39FF14', href: '/play/survival/' },
  { id: 'daily', name: 'Daily Challenge', tag: '3 attempts', desc: 'One board for the whole world, every day.', icon: CalendarDays, color: '#FFD700', href: '/game/?m=daily' },
  { id: 'challenge', name: 'Friend Challenge', tag: 'Share a link', desc: 'Set a target and time, send it on WhatsApp.', icon: Users, color: '#276BFF', href: '/challenge/' },
  { id: 'tournament', name: 'Tournaments', tag: 'Daily · weekly', desc: 'Bracket and points events with rewards.', icon: Crown, color: '#C77DFF', href: '/tournaments/', online: true },
];

export const EXTRAS: ModeCard[] = [
  { id: 'ai', name: 'AI Rival', tag: '4 levels', desc: 'Race a machine on the same board.', icon: Bot, color: '#FF2E93', href: '/battle/#ai' },
  { id: 'chain', name: 'Chain', tag: 'Draw to merge', desc: 'Drag a line through matching numbers to join them into one big tile.', icon: Link2, color: '#22C55E', href: '/chain/' },
  { id: 'size', name: 'Board Sizes', tag: '18 levels', desc: 'Classic on a tiny 3×3 up to a huge 8×8.', icon: Grid3x3, color: '#FFD700', href: '/play/sizes/' },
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
      if (i > 0 && !timeUnlocked(getData(), i)) return { config: timeAttackConfig(randomSeed(), t), backHref: '/play/time/', error: `Clear Time Attack level ${i} first to open level ${i + 1}.` };
      return { config: timeAttackConfig(randomSeed(), t), backHref: '/play/time/', next: nx ? `/game/?m=time&t=${nx.sec}` : '/play/survival/', nextLabel: nx ? `Next: level ${i + 2} · ${nx.target} in ${fmtSec(nx.sec)}` : 'Next: Survival' };
    }
    case 'size': {
      const n = Number(q.get('n') ?? 5);
      const cfg = sizeConfig(randomSeed(), n, Number(q.get('g')) || undefined);
      const tiers = SIZE_TIERS[cfg.rules.size], t = cfg.objective.type === 'tile' ? cfg.objective.target : 0, ti = tiers.indexOf(t);
      if (cfg.rules.size >= 6 && !owns(getData(), 'mode:bigboards')) return { config: cfg, backHref: '/shop/?item=mode:bigboards', error: 'The 6×6, 7×7 and 8×8 boards are locked. Unlock Big Boards in the Shop for 12 gems.' };
      if (!sizeUnlocked(getData(), cfg.rules.size, t)) return { config: cfg, backHref: '/play/sizes/', error: `Make a ${tiers[ti - 1].toLocaleString()} tile on the ${n}×${n} board first.` };
      const nxT = tiers[ti + 1], nxN = SIZE_OPTIONS.find((o) => o.n === cfg.rules.size + 1);
      const next = nxT ? `/game/?m=size&n=${cfg.rules.size}&g=${nxT}` : nxN ? `/game/?m=size&n=${nxN.n}&g=${SIZE_TIERS[nxN.n][0]}` : '/play/survival/';
      const nextLabel = nxT ? `Next: ${nxT.toLocaleString()} on ${n}×${n}` : nxN ? `Next: ${nxN.n}×${nxN.n} board` : 'Next: Survival';
      return { config: cfg, backHref: '/play/sizes/', next, nextLabel };
    }
    case 'survival': {
      const g = Number(q.get('g')) || undefined;
      const i = g ? SURVIVAL_LEVELS.indexOf(g) : -1;
      const cfg = survivalConfig(randomSeed(), i >= 0 ? g : undefined);
      if (i > 0 && !survivalUnlocked(getData(), i)) return { config: cfg, backHref: '/play/survival/', error: `Clear Survival level ${i} first to open level ${i + 1}.` };
      const nx = i >= 0 ? SURVIVAL_LEVELS[i + 1] : undefined;
      return { config: cfg, backHref: '/play/survival/', next: i < 0 ? undefined : nx ? `/game/?m=survival&g=${nx}` : '/game/?m=survival', nextLabel: nx ? `Next: survive ${nx} moves` : 'Next: Endless survival' };
    }
    case 'daily': return { config: dailyConfig(), backHref: '/play/' };
    case 'level': {
      const l = Number(q.get('l') ?? 1);
      if (!levelUnlocked(getData(), l)) {
        const w = Math.ceil(l / 10);
        const d = getData(), stars = worldStars(d, w - 1);
        const why = l % 10 !== 1 || !d.levels[l - 1] ? 'Clear the level before this one first.'
          : `Earn ${WORLD_STAR_GATE} of 30 stars in World ${w - 1} to open World ${w} — you have ${stars}. Replay its levels with fewer moves for more stars.`;
        return { config: levelConfig(l), backHref: '/campaign/', error: why };
      }
      return { config: levelConfig(l), backHref: '/campaign/', next: l < LEVEL_COUNT ? `/game/?m=level&l=${l + 1}` : undefined, nextLabel: l % 10 === 0 ? 'Next world' : 'Next level' };
    }
    case 'ai': {
      if (!owns(getData(), 'mode:ai')) return { config: classicConfig(randomSeed()), backHref: '/shop/?item=mode:ai', error: 'AI Rival is locked. Unlock it in the Shop for 10 gems.' };
      const lvl = (q.get('lvl') ?? 'pilot') as AiLevel;
      const info = AI_LEVELS.find((a) => a.id === lvl) ?? AI_LEVELS[1];
      const cfg = classicConfig(randomSeed());
      return { config: { ...cfg, rules: { ...cfg.rules, sweep: undefined }, mode: 'ai', title: `vs ${info.name} AI`, continueAfterWin: true, undo: 0, hints: 0 }, opponent: { kind: 'ai', name: info.name, level: info.id }, backHref: '/battle/' };
    }
    case 'ghost': {
      if (!owns(getData(), 'mode:ghost')) return { config: classicConfig(randomSeed()), backHref: '/shop/?item=mode:ghost', error: 'Ghost Run is locked. Unlock it in the Shop for 5 gems.' };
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
      return { config: { ...cfg, rules: { ...cfg.rules, sweep: undefined }, mode: 'tournament', title: q.get('name') ?? 'Tournament', ranked: true, undo: 0, hints: 0, tournament: slug }, backHref: '/tournaments/' };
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
    default: return { config: classicConfig(randomSeed()), backHref: '/play/', next: '/play/sizes/', nextLabel: 'Next: Board sizes' };
  }
}
