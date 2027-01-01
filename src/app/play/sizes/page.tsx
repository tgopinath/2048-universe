'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Grid3x3, Lock, Trophy, Check } from 'lucide-react';
import { Card, Chip, cx, fmt } from '@/components/ui';
import { SIZE_OPTIONS, SIZE_TIERS, isBigBoard } from '@/engine';
import { usePlayer } from '@/lib/store';
import { ModeGate, UnlockSheet } from '@/components/ModeUnlock';
import { isCleared, sizeUnlocked } from '@/lib/levels';
import { owns } from '@/lib/economy';

function SizesPage() {
  const p = usePlayer();
  const [ask, setAsk] = useState<string | null>(null);
  const all = SIZE_OPTIONS.flatMap((o) => SIZE_TIERS[o.key].map((t) => `size-${o.key}-${t}`));
  const cleared = all.filter((k) => isCleared(p, k)).length;
  return (
    <div className="max-w-3xl">
      <h1 className="font-display font-black text-2xl tracking-wider">BOARD SIZES</h1>
      <div className="mt-3"><Chip color="#39FF14">{cleared}/{all.length} cleared</Chip></div>
      <div className="grid sm:grid-cols-2 gap-3 mt-4">
        {SIZE_OPTIONS.map((o) => {
          const best = p.totals.bestByMode[`size-${o.key}`];
          const tiers = SIZE_TIERS[o.key];
          const doneCount = tiers.filter((t) => isCleared(p, `size-${o.key}-${t}`)).length;
          const name = `${o.w}×${o.h}`, spoken = `${o.w} by ${o.h}`;
          return (
            <Card key={o.key} className={cx('p-4', doneCount === tiers.length && 'card-cleared')}>
              <div className="flex items-center justify-between">
                <span className="font-display font-black text-2xl text-gold flex items-center gap-2">{o.w === o.h ? <Grid3x3 className="w-5 h-5" /> : <BoardShape w={o.w} h={o.h} />}{name}</span>
                <span className="text-xs text-mute font-hud tracking-wider flex items-center gap-1"><Trophy className="w-3 h-3" />BEST {best ? fmt(best) : '—'}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3">
                {tiers.map((t, i) => {
                  const done = isCleared(p, `size-${o.key}-${t}`);
                  const bigLocked = isBigBoard(o) && !owns(p, 'mode:bigboards');
                  const open = !bigLocked && sizeUnlocked(p, o.key, t);
                  const inner = (
                    <>
                      <span className="text-[10px] font-hud font-bold tracking-[0.2em] text-mute">LEVEL {i + 1}</span>
                      <span className="font-hud font-bold text-lg leading-tight">{t >= 10000 ? `${t / 1024}K` : t.toLocaleString()}</span>
                      <span className={cx('text-[10px] font-hud font-bold tracking-wider flex items-center gap-0.5', done ? 'text-green' : 'text-mute')}>{done ? <><Check className="w-3 h-3" strokeWidth={3} />CLEARED</> : open ? 'PLAY' : bigLocked ? <><Lock className="w-3 h-3" />12 GEMS</> : <><Lock className="w-3 h-3" />LOCKED</>}</span>
                    </>
                  );
                  const cls = cx('tier rounded-xl border px-2 py-2 grid place-items-center gap-0.5 text-center transition', done ? 'tier-done' : open ? 'tier-open' : 'tier-locked');
                  return open
                    ? <Link key={t} href={`/game/?m=size&n=${o.key}&g=${t}`} className={cx(cls, 'active:scale-95')} aria-label={`${spoken}, make a ${t} tile${done ? ', cleared' : ''}`}>{inner}</Link>
                    : bigLocked ? <button key={t} onClick={() => setAsk('bigboards')} className={cls} aria-label={`${spoken} board, unlock with coins`}>{inner}</button>
                    : <div key={t} className={cls} aria-label={`${spoken} level ${i + 1}, locked`}>{inner}</div>;
                })}
              </div>
            </Card>
          );
        })}
      </div>
      <UnlockSheet mode={ask} onClose={() => setAsk(null)} onUnlocked={() => setAsk(null)} />
    </div>
  );
}

/** Outline of a rectangle board, drawn to its own proportions. */
function BoardShape({ w, h }: { w: number; h: number }) {
  const k = 20 / Math.max(w, h), bw = w * k, bh = h * k;
  return (
    <svg viewBox="0 0 20 20" className="w-5 h-5" aria-hidden fill="none" stroke="currentColor" strokeWidth={1.8}>
      <rect x={(20 - bw) / 2 + 1} y={(20 - bh) / 2 + 1} width={bw - 2} height={bh - 2} rx={2} />
      <line x1={10} y1={(20 - bh) / 2 + 1} x2={10} y2={(20 + bh) / 2 - 1} strokeWidth={1.2} />
      <line x1={(20 - bw) / 2 + 1} y1={10} x2={(20 + bw) / 2 - 1} y2={10} strokeWidth={1.2} />
    </svg>
  );
}

export default function GatedSizesPage() { return <ModeGate mode="size"><SizesPage /></ModeGate>; }
