'use client';
import Link from 'next/link';
import { Grid3x3, Lock, Trophy, Check } from 'lucide-react';
import { Card, Chip, cx, fmt } from '@/components/ui';
import { SIZE_OPTIONS, SIZE_TIERS } from '@/engine';
import { usePlayer } from '@/lib/store';
import { isCleared, sizeUnlocked } from '@/lib/levels';
import { owns } from '@/lib/economy';

export default function SizesPage() {
  const p = usePlayer();
  const all = SIZE_OPTIONS.flatMap((o) => SIZE_TIERS[o.n].map((t) => `size-${o.n}-${t}`));
  const cleared = all.filter((k) => isCleared(p, k)).length;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">BOARD SIZES</h1>
      <p className="text-sub text-sm mt-1">Classic rules on a different board, with three target tiles each. No move or time limit — the game ends when the board is full. Make one target to open the next.</p>
      <div className="mt-3"><Chip color="#39FF14">{cleared}/{all.length} cleared</Chip></div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        {SIZE_OPTIONS.map((o) => {
          const best = p.totals.bestByMode[`size-${o.n}`];
          const tiers = SIZE_TIERS[o.n];
          const doneCount = tiers.filter((t) => isCleared(p, `size-${o.n}-${t}`)).length;
          return (
            <Card key={o.n} className={cx('p-4', doneCount === tiers.length && 'card-cleared')}>
              <div className="flex items-center justify-between">
                <span className="font-display font-black text-2xl text-gold flex items-center gap-2"><Grid3x3 className="w-5 h-5" />{o.n}×{o.n}</span>
                <span className="text-xs text-mute font-hud tracking-wider flex items-center gap-1"><Trophy className="w-3 h-3" />BEST {best ? fmt(best) : '—'}</span>
              </div>
              <div className="text-xs text-sub mt-1">{o.note}</div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                {tiers.map((t, i) => {
                  const done = isCleared(p, `size-${o.n}-${t}`);
                  const bigLocked = o.n >= 6 && !owns(p, 'mode:bigboards');
                  const open = !bigLocked && sizeUnlocked(p, o.n, t);
                  const inner = (
                    <>
                      <span className="text-[10px] font-hud font-bold tracking-[0.2em] text-mute">LEVEL {i + 1}</span>
                      <span className="font-hud font-bold text-lg leading-tight">{t >= 10000 ? `${t / 1024}K` : t.toLocaleString()}</span>
                      <span className={cx('text-[10px] font-hud font-bold tracking-wider flex items-center gap-0.5', done ? 'text-green' : 'text-mute')}>{done ? <><Check className="w-3 h-3" strokeWidth={3} />CLEARED</> : open ? 'PLAY' : bigLocked ? <><Lock className="w-3 h-3" />12 GEMS</> : <><Lock className="w-3 h-3" />LOCKED</>}</span>
                    </>
                  );
                  const cls = cx('tier rounded-xl border px-2 py-2 grid place-items-center gap-0.5 text-center transition', done ? 'tier-done' : open ? 'tier-open' : 'tier-locked');
                  return open
                    ? <Link key={t} href={`/game/?m=size&n=${o.n}&g=${t}`} className={cx(cls, 'active:scale-95')} aria-label={`${o.n} by ${o.n}, make a ${t} tile${done ? ', cleared' : ''}`}>{inner}</Link>
                    : bigLocked ? <Link key={t} href="/shop/?item=mode:bigboards" className={cls} aria-label={`${o.n} by ${o.n} board, unlock in the shop`}>{inner}</Link>
                    : <div key={t} className={cls} aria-label={`${o.n} by ${o.n} level ${i + 1}, locked`}>{inner}</div>;
                })}
              </div>
            </Card>
          );
        })}
      </div>
      <p className="text-xs text-mute mt-4">Bigger boards are not ranked online.</p>
    </div>
  );
}
