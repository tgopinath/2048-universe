'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { Button, CardArt, fmt } from '@/components/ui';
import { Coin } from '@/components/Wallet';
import { ModeSlider } from '@/components/ModeSlider';
import { UnlockSheet } from '@/components/ModeUnlock';
import { MODES, EXTRAS } from '@/lib/catalog';
import { BattleSections } from '@/components/BattleSections';
import { usePlayer, type PlayerData } from '@/lib/store';
import { backendEnabled } from '@/lib/backend';
import { MODE_ITEMS, coinsOf, lockIdOf, modeLocked } from '@/lib/economy';
import { isCleared } from '@/lib/levels';
import { SIZE_OPTIONS, SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, todayKey, DAILY_ATTEMPTS } from '@/engine';

/** One short line of the player's latest progress in a mode. */
function progressLine(id: string, p: PlayerData): string | null {
  const best = p.totals.bestByMode;
  switch (id) {
    case 'classic': return best.classic ? `Best ${fmt(best.classic)}${isCleared(p, 'size-4-2048') ? ' · 2048 reached' : ''}` : 'Not played yet';
    case 'time': {
      const n = TIME_OPTIONS.filter((o) => isCleared(p, `time-${o.sec}`)).length;
      return `${n}/${TIME_OPTIONS.length} cleared`;
    }
    case 'level': {
      let cur = 1; while (cur < 100 && p.levels[cur]) cur++;
      const stars = Object.values(p.levels).reduce((a, l) => a + l.stars, 0);
      return Object.keys(p.levels).length ? `On level ${cur} · ${stars}★` : 'Start at level 1';
    }
    case 'survival': {
      const n = SURVIVAL_LEVELS.filter((m) => isCleared(p, `survival-${m}`)).length;
      return `${n}/${SURVIVAL_LEVELS.length} cleared${best.survival ? ` · best ${fmt(best.survival)}` : ''}`;
    }
    case 'daily': {
      const t = todayKey(), tries = p.daily.attempts[t] ?? 0, b = p.daily.best[t];
      return tries ? `Today ${b ? fmt(b) : '—'} · ${tries}/${DAILY_ATTEMPTS} tries` : `${DAILY_ATTEMPTS} tries left today`;
    }
    case 'challenge': return p.challengesSent ? `${p.challengesSent} challenge${p.challengesSent === 1 ? '' : 's'} sent` : 'No challenges sent yet';
    case 'ai': {
      const s = p.sessions.find((x) => x.mode === 'ai');
      return s ? `Last: ${s.result === 'won' ? 'beat' : 'lost to'} ${s.opponent?.name ?? 'AI'}` : 'Not played yet';
    }
    case 'size': {
      const all = SIZE_OPTIONS.flatMap((o) => SIZE_TIERS[o.n].map((t) => `size-${o.n}-${t}`));
      return `${all.filter((k) => isCleared(p, k)).length}/${all.length} cleared`;
    }
    case 'ghost': return best.classic ? `Beat your ${fmt(best.classic)}` : 'Play Classic first';
    case 'custom': return p.customBoards.length ? `${p.customBoards.length} saved board${p.customBoards.length === 1 ? '' : 's'}` : 'No boards yet';
    case 'academy': return 'Lessons and a coached game';
    case 'chain': { let b = 0; try { b = Number(localStorage.getItem('u2048-chain-best')) || 0; } catch {} return b ? `Best ${fmt(b)}` : 'New · not played yet'; }
    default: return null;
  }
}

/** Slider order: cheapest unlock first. */
const ORDER = ['level', 'chain', 'time', 'daily', 'challenge', 'size', 'survival', 'ghost', 'custom', 'ai', 'academy', 'tournament'];

/** Classic is open from the start; every other mode is unlocked with coins earned by playing. */
export default function PlayPage() {
  const p = usePlayer();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const all = [...MODES, ...EXTRAS];
  const best = mounted ? p.totals.bestByMode.classic : 0;
  const slides = ORDER.map((id) => all.find((m) => m.id === id)!).filter(Boolean).map((m) => {
    const price = MODE_ITEMS.find((x) => x.id === lockIdOf(m.id))?.price.coins ?? 0;
    const locked = mounted && modeLocked(p, m.id);
    return { ...m, price, locked, ready: locked && coinsOf(p) >= price, offline: !!m.online && !backendEnabled(), line: mounted && !m.online ? progressLine(m.id, p) : null };
  });
  return (
    <div className="grid gap-5">
      <h1 className="sr-only">Play</h1>

      {/* Classic: the main card */}
      <section className="glass rounded-3xl p-3 sm:flex sm:items-center sm:gap-5">
        <CardArt name="classic" className="!aspect-[5/2] sm:!aspect-[4/3] sm:max-w-[280px]" />
        <div className="px-1.5 pt-3 pb-1.5 sm:flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display font-black text-2xl">Classic</h2>
            {!!best && <span className="text-sm font-hud font-bold text-mute tabular-nums">Best {fmt(best)}</span>}
          </div>
          <p className="text-sm text-sub mt-0.5 flex items-center gap-1.5"><Coin className="w-4 h-4 shrink-0" />Earn coins in every game</p>
          <Button icon={Play} size="lg" className="w-full mt-3" href="/game/?m=classic">Play</Button>
        </div>
      </section>

      <ModeSlider modes={slides} onLocked={setAsk} />
      {mounted && <BattleSections />}
      <UnlockSheet mode={ask} onClose={() => setAsk(null)} onUnlocked={(id) => { setAsk(null); router.push(all.find((m) => m.id === id)?.href ?? '/play/'); }} />
    </div>
  );
}
