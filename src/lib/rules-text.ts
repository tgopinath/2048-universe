/* Plain-language goal, limits, twists and end reason for any game, so the
   player always knows what they must do, what can end the game, and why it ended. */
import { fmtSec, objectiveProgress, type GameConfig, type GameState } from '@/engine';

const n = (v: number) => v.toLocaleString();

export function goalText(cfg: GameConfig): string {
  const o = cfg.objective;
  switch (o.type) {
    case 'tile': return `Make a ${n(o.target)} tile`;
    case 'score': return `Score ${n(o.target)} points`;
    case 'merges': return `Make ${n(o.target)} merges`;
    case 'locks': return `Break ${n(o.target)} locked tiles`;
    case 'survive': return `Survive ${n(o.target)} moves`;
    default: return 'Survive as long as you can';
  }
}

/** What can end the game. */
export function limitText(cfg: GameConfig): string {
  const parts: string[] = [];
  if (cfg.moveLimit) parts.push(`${cfg.moveLimit} moves`);
  if (cfg.timeLimit) parts.push(fmtSec(cfg.timeLimit));
  if (parts.length) return `Within ${parts.join(' and ')}`;
  return 'No time or move limit — the game ends when the board is full';
}

/** Rules that make this board different from plain 2048. */
export function twistText(cfg: GameConfig): string[] {
  const r = cfg.rules, out: string[] = [];
  if (r.size !== 4) out.push(`${r.size}×${r.size} board`);
  if (r.lockEvery) out.push(`A locked tile drops every ${r.lockEvery} moves`);
  if (r.rampEvery) out.push(`More tiles appear every ${r.rampEvery} moves`);
  if (r.special?.ice) out.push('Frozen tiles can’t move until they thaw');
  if (r.special?.lock || r.preset?.length) out.push('Locked tiles break after two merges next to them');
  if (r.special?.bomb) out.push('Bombs destroy any tile pushed into them');
  if (r.special?.wild) out.push('Wildcards merge with anything');
  if (r.special?.mystery) out.push('Mystery tiles show their number after a few moves');
  if (r.special?.x2) out.push('×2 tiles double a merge');
  if (r.reverse) out.push('Controls are reversed');
  if (r.sweep) out.push(`Clear-out: each new biggest tile from ${n(r.sweep)} up shatters every tile of the smallest number`);
  if (r.gravity) out.push('Gravity pulls tiles down after each move');
  return out;
}

/** Short status line + one sentence of detail for the result card. */
export function endReason(cfg: GameConfig, s: GameState, elapsedSec: number, outcome: 'won' | 'lost'): { title: string; detail: string } {
  const p = objectiveProgress(cfg.objective, s);
  const got = cfg.objective.type === 'tile' ? `your best tile was ${n(s.maxTile)}` : `you got ${n(Math.min(p.value, p.target || p.value))}`;
  if (outcome === 'won') {
    if (cfg.objective.type === 'endless') return { title: 'Run complete', detail: `You lasted ${s.moves} moves.` };
    return { title: 'Target reached', detail: `${goalText(cfg)} — done${cfg.timeLimit ? ` with ${fmtSec(Math.max(0, Math.ceil(cfg.timeLimit - elapsedSec)))} to spare` : ''}.` };
  }
  const short = cfg.objective.type !== 'tile' && p.target > p.value ? ` (${n(p.target - p.value)} short)` : '';
  const need = cfg.objective.type === 'endless' ? '' : ` You needed to ${goalText(cfg).toLowerCase()}; ${got}${short}.`;
  if (cfg.timeLimit && elapsedSec >= cfg.timeLimit) return { title: "Time's up", detail: `The ${fmtSec(cfg.timeLimit)} ran out.${need}` };
  if (cfg.moveLimit && s.moves >= cfg.moveLimit) return { title: 'Out of moves', detail: `All ${cfg.moveLimit} moves used.${need}` };
  const locks = cfg.rules.lockEvery ? ` Locks kept dropping every ${cfg.rules.lockEvery} moves.` : '';
  if (cfg.objective.type === 'endless') return { title: 'Board full', detail: `No moves left after ${s.moves} moves.${locks}` };
  return { title: 'Board full', detail: `No moves left — every square was taken.${locks}${need}` };
}
