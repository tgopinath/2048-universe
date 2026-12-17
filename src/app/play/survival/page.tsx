'use client';
import { Infinity as Inf, Lock, ShieldAlert, Trophy } from 'lucide-react';
import { Card, Chip, ClearBadge, cx, fmt } from '@/components/ui';
import { SURVIVAL_LEVELS } from '@/engine';
import { usePlayer } from '@/lib/store';
import { isCleared, survivalUnlocked } from '@/lib/levels';

export default function SurvivalPage() {
  const p = usePlayer();
  const cleared = SURVIVAL_LEVELS.filter((m) => isCleared(p, `survival-${m}`)).length;
  const best = p.totals.bestByMode.survival;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">SURVIVAL</h1>
      <p className="text-sub text-sm mt-1">Last the number of moves without the board filling up. Every 45 moves an extra tile appears per move, and a locked tile drops every 30 moves. No undo or hints. Clear a level to open the next.</p>
      <div className="mt-3 flex gap-2"><Chip color="#39FF14">{cleared}/{SURVIVAL_LEVELS.length} cleared</Chip><Chip color="#FFD700"><Trophy className="w-3 h-3" />Best score {best ? fmt(best) : '—'}</Chip></div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
        {SURVIVAL_LEVELS.map((m, i) => {
          const done = isCleared(p, `survival-${m}`);
          const open = survivalUnlocked(p, i);
          return (
            <Card key={m} href={open ? `/game/?m=survival&g=${m}` : undefined} className={cx('p-4', done && 'card-cleared', !open && 'opacity-55')}>
              <div className="text-[11px] font-hud font-bold tracking-[0.25em] text-mute">LEVEL {i + 1}</div>
              <div className="flex items-center gap-2 text-green mt-1"><ShieldAlert className="w-5 h-5" /><span className="font-display font-black text-2xl">{m}</span></div>
              <div className="text-sm text-sub mt-1">Survive {m} moves</div>
              <div className="mt-3">{open ? <ClearBadge done={done} /> : <span className="clear-badge inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-hud font-bold tracking-wider uppercase"><Lock className="w-3 h-3" />Clear level {i}</span>}</div>
            </Card>
          );
        })}
        <Card href="/game/?m=survival" className="p-4">
          <div className="text-[11px] font-hud font-bold tracking-[0.25em] text-mute">NO TARGET</div>
          <div className="flex items-center gap-2 text-[color:var(--accent)] mt-1"><Inf className="w-5 h-5" /><span className="font-display font-black text-2xl">Endless</span></div>
          <div className="text-sm text-sub mt-1">Play until the board fills up</div>
        </Card>
      </div>
    </div>
  );
}
