'use client';
import { Timer, Trophy } from 'lucide-react';
import { Card, ClearBadge, cx, fmt } from '@/components/ui';
import { TIME_OPTIONS, fmtSec } from '@/engine';
import { usePlayer } from '@/lib/store';

export default function TimePage() {
  const p = usePlayer();
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">TIME ATTACK</h1>
      <p className="text-sub text-sm mt-1">Reach the target tile before time runs out. Every second left adds 10 bonus points.</p>
      <div className="grid sm:grid-cols-2 gap-3 mt-5">
        {TIME_OPTIONS.map((o) => {
          const best = p.totals.bestByMode[`time-${o.sec}`];
          const wins = p.sessions.filter((s) => s.mode === 'time' && s.config.timeLimit === o.sec && s.result === 'won');
          const fastest = wins.length ? Math.min(...wins.map((s) => s.durationSec)) : null;
          return (
            <Card key={o.sec} href={`/game/?m=time&t=${o.sec}`} className={cx('p-5', wins.length > 0 && 'card-cleared')}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-orange"><Timer className="w-5 h-5" /><span className="font-display font-black text-2xl">{fmtSec(o.sec)}</span></div>
                <div className={`tile !static w-12 h-12 t-${o.target}`} style={{ fontSize: 18 }}><div className="tile-inner">{o.target}</div></div>
              </div>
              <div className="flex items-center justify-between gap-2 mt-3">
                <div className="text-sm text-sub">Target tile <b className="text-white">{o.target}</b></div>
                <ClearBadge done={wins.length > 0} />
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
