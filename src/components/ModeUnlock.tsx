'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { Lock, LockOpen, Play, PlayCircle } from 'lucide-react';
import { Button, CardArt, Modal, Progress, useToast } from './ui';
import { Coin, RewardedAd } from './Wallet';
import { usePlayer } from '@/lib/store';
import { AD, MODE_ITEMS, adsLeftToday, buy, canAfford, coinsOf, lockIdOf } from '@/lib/economy';
import { adsAvailable } from '@/lib/ads';
import { sfx } from '@/lib/sound';
import { haptic } from '@/lib/platform';

/** What a locked mode costs and how close the player is. `mode` is a mode-card id ("time", "bigboards"…). */
function UnlockCard({ mode, onUnlocked }: { mode: string; onUnlocked?: () => void }) {
  const p = usePlayer();
  const toast = useToast();
  const [ad, setAd] = useState(false);
  const item = MODE_ITEMS.find((m) => m.id === lockIdOf(mode));
  if (!item) return null;
  const price = item.price.coins ?? 0, have = coinsOf(p), short = Math.max(0, price - have);
  const unlock = () => {
    if (!buy(item.id, item.price)) return;
    sfx.achievement(); haptic('heavy');
    toast({ title: `${item.name} unlocked`, tone: 'green' });
    onUnlocked?.();
  };
  return (
    <div className="text-center">
      <CardArt name={mode === 'bigboards' ? 'size' : mode === 'ai' ? 'ai-pilot' : mode} className="max-w-[240px] mx-auto" />
      <h2 className="font-display font-black text-2xl mt-4">{item.name}</h2>
      <p className="text-sm text-sub mt-1">{item.desc}</p>
      <div className="mt-4 max-w-[280px] mx-auto">
        <div className="flex items-center justify-between text-sm font-hud font-bold tabular-nums">
          <span className="inline-flex items-center gap-1"><Coin className="w-4 h-4" />{have.toLocaleString()}</span>
          <span className="text-mute">{price.toLocaleString()}</span>
        </div>
        <Progress value={Math.min(1, have / price)} className="mt-1.5 h-2" color="linear-gradient(90deg,#ffd54a,#ff8a00)" />
      </div>
      {canAfford(p, item.price)
        ? <Button icon={LockOpen} size="lg" className="w-full mt-5" onClick={unlock}>Unlock for {price.toLocaleString()} coins</Button>
        : (
          <>
            <p className="text-sm font-semibold mt-4">{short.toLocaleString()} more coins to unlock</p>
            <Button icon={Play} size="lg" className="w-full mt-3" href="/game/?m=classic">Play Classic to earn</Button>
            {adsAvailable() && adsLeftToday(p) > 0 && <Button icon={PlayCircle} variant="ghost" className="w-full mt-2" onClick={() => setAd(true)}>Watch ad · +{AD.coins} coins</Button>}
          </>
        )}
      {adsAvailable() && <RewardedAd open={ad} onClose={() => setAd(false)} onReward={(r) => toast({ title: `+${r.coins} coins`, tone: 'gold' })} />}
    </div>
  );
}

/** The card as a sheet, for tapping a locked tile. */
export function UnlockSheet({ mode, onClose, onUnlocked }: { mode: string | null; onClose: () => void; onUnlocked: (mode: string) => void }) {
  return <Modal open={!!mode} onClose={onClose} title="Locked mode">{mode && <UnlockCard mode={mode} onUnlocked={() => onUnlocked(mode)} />}</Modal>;
}

/** Wraps a mode's page: shows the unlock card until the mode is bought, however the player got here. */
export function ModeGate({ mode, children }: { mode: string; children: ReactNode }) {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-[60vh]" />;
  const id = lockIdOf(mode);
  if (id && !p.inventory.includes(id)) {
    return (
      <div className="max-w-sm mx-auto px-4 py-6">
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-hud font-bold tracking-[0.2em] text-mute mb-4"><Lock className="w-3.5 h-3.5" />LOCKED</div>
        <UnlockCard mode={mode} />
        <Button variant="ghost" className="w-full mt-2" href="/play/">Back to Play</Button>
      </div>
    );
  }
  return <>{children}</>;
}
