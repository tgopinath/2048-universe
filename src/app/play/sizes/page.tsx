'use client';
import { Grid3x3, Trophy } from 'lucide-react';
import { Card, ClearBadge, cx, fmt } from '@/components/ui';
import { SIZE_OPTIONS } from '@/engine';
import { usePlayer } from '@/lib/store';

export default function SizesPage() {
  const p = usePlayer();
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">BOARD SIZES</h1>
      <p className="text-sub text-sm mt-1">Classic rules on a different board. Small boards fill up fast; big ones give you room to build huge tiles. Plays offline.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5">
        {SIZE_OPTIONS.map((o) => {
          const best = o.n === 4 ? p.totals.bestByMode.classic : p.totals.bestByMode[`size-${o.n}`];
          const href = o.n === 4 ? '/game/?m=classic' : `/game/?m=size&n=${o.n}`;
          const cleared = p.sessions.some((s) => (o.n === 4 ? s.mode === 'classic' : s.mode === 'size' && s.config.rules.size === o.n) && s.maxTile >= o.target);
          return (
            <Card key={o.n} href={href} className={cx('p-4', cleared && 'card-cleared')}>
              <div className="flex items-center justify-between">
                <span className="font-display font-black text-2xl text-gold flex items-center gap-2"><Grid3x3 className="w-5 h-5" />{o.n}×{o.n}</span>
              </div>
              <div className="grid gap-[3px] mt-3 w-16" style={{ gridTemplateColumns: `repeat(${o.n}, 1fr)` }} aria-hidden>
                {Array.from({ length: o.n * o.n }, (_, i) => <span key={i} className="aspect-square rounded-[2px] bg-white/10" />)}
              </div>
              <div className="text-sm text-sub mt-3">{o.note} · target <b className="text-white">{o.target.toLocaleString()}</b></div>
              <div className="flex items-center gap-1 mt-2 text-xs text-mute font-hud tracking-wider"><Trophy className="w-3 h-3" />BEST {best ? fmt(best) : '—'}</div>
              <ClearBadge done={cleared} className="mt-3" />
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-mute mt-4">Bigger boards are not ranked online; 4×4 is the same as Classic.</p>
    </div>
  );
}
