'use client';
import { Lock, Timer, Trophy } from 'lucide-react';
import { Card, Chip, ClearBadge, cx, fmt } from '@/components/ui';
import { TIME_OPTIONS, fmtSec } from '@/engine';
import { usePlayer } from '@/lib/store';
import { isCleared, timeUnlocked } from '@/lib/levels';

export default function TimePage() {
  const p = usePlayer();
  const cleared = TIME_OPTIONS.filter((o) => isCleared(p, `time-${o.sec}`)).length;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">TIME ATTACK</h1>
      <p className="text-sub text-sm mt-1">Make the target tile before the clock runs out. There is no move limit. Every second left adds 10 bonus points. Clear a level to open the next.</p>
      <div className="mt-3"><Chip color="#39FF14">{cleared}/{TIME_OPTIONS.length} cleared</Chip></div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        {TIME_OPTIONS.map((o, i) => {
          const best = p.totals.bestByMode[`time-${o.sec}`];
          const done = isCleared(p, `time-${o.sec}`);
          const open = timeUnlocked(p, i);
          const wins = p.sessions.filter((s) => s.mode === 'time' && s.config.timeLimit === o.sec && s.result === 'won');
          const fastest = wins.length ? Math.min(...wins.map((s) => s.durationSec)) : null;
          return (
            <Card key={o.sec} href={open ? `/game/?m=time&t=${o.sec}` : undefined} className={cx('p-5', done && 'card-cleared', !open && 'opacity-55')}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-hud font-bold tracking-[0.25em] text-mute">LEVEL {i + 1}</div>
                  <div className="flex items-center gap-2 text-orange mt-0.5"><Timer className="w-5 h-5" /><span className="font-display font-black text-2xl">{fmtSec(o.sec)}</span></div>
                </div>
                <div className={`tile !static w-12 h-12 t-${o.target}`} style={{ fontSize: o.target >= 1024 ? 14 : 18 }}><div className="tile-inner">{o.target}</div></div>
              </div>
              <div className="flex items-center justify-between gap-2 mt-3">
                <div className="text-sm text-sub">Make a <b className="text-white">{o.target}</b> tile in <b className="text-white">{fmtSec(o.sec)}</b></div>
                {open ? <ClearBadge done={done} /> : <span className="clear-badge inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-hud font-bold tracking-wider uppercase"><Lock className="w-3 h-3" />Clear level {i}</span>}
              </div>
              <div className="flex gap-4 mt-2 text-xs text-mute font-hud tracking-wider">
                <span className="flex items-center gap-1"><Trophy className="w-3 h-3" />BEST {best ? fmt(best) : '—'}</span>
                <span>FASTEST {fastest !== null ? `${fastest}s` : '—'}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
