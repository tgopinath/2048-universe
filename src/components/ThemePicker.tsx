'use client';
import { Check, Lock } from 'lucide-react';
import { usePlayer, update } from '@/lib/store';
import { LOOKS, lookOwned, type Look } from '@/lib/looks';
import { buy, canAfford } from '@/lib/economy';
import { Rail, cx, useToast } from './ui';
import { Coin, GemIcon } from './Wallet';
import { sfx } from '@/lib/sound';
import { adsAvailable } from '@/lib/ads';

/** Pick the app look. Each preview shows its own background, font and tiles. */
export function ThemePicker() {
  const p = usePlayer();
  const toast = useToast();
  const current = p.settings.look ?? 'minimal';
  const choose = (l: Look) => {
    if (!lookOwned(p.inventory, l)) {
      if (!l.price || !canAfford(p, l.price)) { toast({ title: 'Not enough yet', body: adsAvailable() ? 'Win games or watch an ad in the Shop to earn more.' : 'Win games and claim missions to earn more.', tone: 'pink' }); return; }
      buy(`look:${l.id}`, l.price);
      sfx.achievement();
      toast({ title: `${l.name} unlocked`, tone: 'green' });
    }
    update((d) => { d.settings.look = l.id; d.settings.light = l.mode === 'light'; });
  };
  return (
    <Rail>
      {LOOKS.map((l) => {
        const owned = lookOwned(p.inventory, l), on = current === l.id;
        return (
          <button key={l.id} onClick={() => choose(l)} aria-pressed={on} aria-label={`${l.name} theme${owned ? '' : ', locked'}`}
            className={cx('relative rounded-2xl overflow-hidden text-left border-2 transition active:scale-[0.98]', on ? 'border-[color:var(--accent)]' : 'border-transparent')}>
            <div className="h-28 grid place-items-center relative" style={{ background: l.swatch }}>
              <div className="flex gap-1.5">
                {l.tiles.map(([bg, fg], i) => (
                  <span key={i} className="w-9 h-9 grid place-items-center !text-[13px] font-bold"
                    style={{ background: bg, color: fg, fontFamily: l.font, borderRadius: { retro: 0, candy: 12, zen: 16, paper: 4 }[l.id] ?? 8, border: l.id === 'paper' ? '1.5px solid #3b3022' : undefined }}>
                    {[2, 32, 256][i]}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 theme-pick-foot">
              <span className="font-semibold !text-[14px]" style={{ fontFamily: l.font, fontSize: l.id === 'retro' ? 10 : undefined }}>{l.name}</span>
              {on ? <Check className="w-4 h-4 text-[color:var(--accent)]" strokeWidth={3} />
                : owned ? null
                : <span className="inline-flex items-center gap-1 !text-[12px] font-hud font-bold"><Lock className="w-3 h-3" />{l.price?.coins ? <><Coin className="w-3.5 h-3.5" />{l.price.coins}</> : <><GemIcon className="w-3.5 h-3.5" />{l.price?.gems}</>}</span>}
            </div>
          </button>
        );
      })}
    </Rail>
  );
}
