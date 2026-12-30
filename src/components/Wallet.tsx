'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Gem, PlayCircle } from 'lucide-react';
import { usePlayer } from '@/lib/store';
import { adsLeftToday, coinsOf, fmtCoins, gemsOf, rewardAd } from '@/lib/economy';
import { adsAvailable, showRewarded } from '@/lib/ads';
import { Button, cx } from './ui';
import { sfx } from '@/lib/sound';

/** Gold coin glyph. */
export function Coin({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="10" fill="#ffc83d" stroke="#d99a00" strokeWidth="2" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="#fff2b3" strokeWidth="1.6" opacity=".8" />
      <text x="12" y="15.6" textAnchor="middle" fontSize="9" fontWeight="900" fill="#a66b00" fontFamily="Arial Black, Arial">$</text>
    </svg>
  );
}
export function GemIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return <Gem className={cx(className, 'text-[#2fd3ff] fill-[#2fd3ff]/30')} strokeWidth={2.2} />;
}

/** Top-bar balance; tap to open the Shop. */
export function WalletPill({ className }: { className?: string }) {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <Link href="/shop/" aria-label={`${coinsOf(p)} coins, ${gemsOf(p)} gems — open shop`}
      className={cx('wallet-pill h-10 rounded-full pl-1.5 pr-2.5 flex items-center gap-2 text-[13px] font-hud font-bold tabular-nums', className)}>
      <span className="flex items-center gap-1"><Coin className="w-[18px] h-[18px]" />{mounted ? fmtCoins(coinsOf(p)) : '—'}</span>
      <span className="flex items-center gap-1"><GemIcon className="w-[16px] h-[16px]" />{mounted ? gemsOf(p) : '—'}</span>
    </Link>
  );
}

/** "Watch ad · 2× coins" for one game: pays the same coins again. Hidden where ads don't run or the daily limit is reached. */
export function DoubleCoins({ coins, onDoubled, className }: { coins: number; onDoubled: (extra: number) => void; className?: string }) {
  const p = usePlayer();
  const [open, setOpen] = useState(false);
  if (!adsAvailable() || coins <= 0 || (!open && adsLeftToday(p) <= 0)) return null;
  return (
    <>
      <button onClick={() => setOpen(true)} className={cx('inline-flex items-center justify-center gap-2 rounded-full px-4 h-11 !text-[14px] font-bold bg-[#ffc83d] text-[#3a2600] active:scale-95 transition-transform', className)}>
        <PlayCircle className="w-5 h-5" />Watch ad · 2× coins<span className="inline-flex items-center gap-0.5"><Coin className="w-4 h-4" />+{coins}</span>
      </button>
      <RewardedAd open={open} bonusCoins={coins} onClose={() => setOpen(false)} onReward={() => onDoubled(coins)} />
    </>
  );
}

/**
 * Opt-in rewarded ad (Google AdMob, Android app only). Plays only when the player asked for it;
 * the reward is paid only when AdMob reports it as earned.
 */
export function RewardedAd({ open, onClose, onReward, bonusCoins }: { open: boolean; onClose: () => void; onReward?: (r: { coins: number; gems: number }) => void; bonusCoins?: number }) {
  const [state, setState] = useState<'loading' | 'failed' | null>(null);
  useEffect(() => {
    if (!open) { setState(null); return; }
    let alive = true;
    setState('loading');
    showRewarded().then((earned) => {
      if (!alive) return;
      if (earned) { const r = rewardAd(bonusCoins); sfx.achievement(); onReward?.(r); onClose(); }
      else setState('failed');
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <AnimatePresence>
      {open && state && (
        <motion.div className="force-dark fixed inset-0 z-[1000] grid place-items-center bg-black/70 px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="w-full max-w-xs rounded-3xl bg-[#15172a] border border-[#2a2d3a] p-5 text-white text-center">
            {state === 'loading' ? (
              <p className="text-sm text-[#c9cbe0]">Loading ad…</p>
            ) : (
              <>
                <p className="text-sm text-[#c9cbe0]">No reward this time — the ad was closed early or isn&apos;t available right now. Try again later.</p>
                <Button className="w-full mt-4" onClick={onClose}>OK</Button>
              </>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
