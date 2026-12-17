'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Gem, X } from 'lucide-react';
import { usePlayer } from '@/lib/store';
import { AD, coinsOf, fmtCoins, gemsOf, rewardAd } from '@/lib/economy';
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

/**
 * Opt-in rewarded ad. Plays only when the player asked for it.
 * Demo ad card until a real ad network is connected; the reward is paid when it finishes.
 */
export function RewardedAd({ open, onClose, onReward, bonusCoins }: { open: boolean; onClose: () => void; onReward?: (r: { coins: number; gems: number }) => void; bonusCoins?: number }) {
  const [left, setLeft] = useState(AD.seconds);
  const [paid, setPaid] = useState<{ coins: number; gems: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    setLeft(AD.seconds); setPaid(null);
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [open]);
  const collect = () => {
    const r = rewardAd(bonusCoins);
    setPaid(r); sfx.achievement(); onReward?.(r);
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="force-dark fixed inset-0 z-[95] grid place-items-center bg-black/85 px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="w-full max-w-sm rounded-3xl bg-[#15172a] border border-[#2a2d3a] p-5 text-white relative">
            <div className="flex items-center justify-between text-[11px] font-hud font-bold tracking-[0.2em] text-[#9a9cb5]">
              <span>AD · DEMO</span>
              {(left === 0 || paid) && <button aria-label="Close" onClick={onClose} className="w-8 h-8 grid place-items-center rounded-full hover:bg-white/10"><X className="w-4 h-4" /></button>}
            </div>
            <div className="mt-3 aspect-video rounded-2xl grid place-items-center text-center" style={{ background: 'linear-gradient(135deg,#2b1d63,#0d4a63)' }}>
              <div><div className="font-display font-black text-2xl tracking-wide">2048 UNIVERSE</div><div className="text-sm text-[#c9cbe0] mt-1">Your ad could be here</div></div>
            </div>
            <div className="mt-4 h-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-[#ffc83d] transition-[width] duration-1000 ease-linear" style={{ width: `${((AD.seconds - left) / AD.seconds) * 100}%` }} /></div>
            {paid ? (
              <div className="mt-4 text-center">
                <div className="flex items-center justify-center gap-2 font-display font-bold text-lg"><Coin className="w-6 h-6" />+{paid.coins}{paid.gems ? <><GemIcon className="w-5 h-5 ml-2" />+{paid.gems}</> : null}</div>
                <Button className="w-full mt-3" onClick={onClose}>Done</Button>
              </div>
            ) : left > 0 ? (
              <p className="mt-4 text-center text-sm text-[#c9cbe0]">Reward in {left}s…</p>
            ) : (
              <Button className="w-full mt-4" onClick={collect}><Coin className="w-5 h-5" />Collect +{bonusCoins ?? AD.coins} coins</Button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
