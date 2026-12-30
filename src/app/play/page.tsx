'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, LockOpen, Play } from 'lucide-react';
import { Button, Card, CardArt, Chip, Rail, SectionTitle, cx, fmt } from '@/components/ui';
import { Coin } from '@/components/Wallet';
import { UnlockSheet } from '@/components/ModeUnlock';
import { MODES, EXTRAS } from '@/lib/catalog';
import { BattleSections } from '@/components/BattleSections';
import { DailyMissions } from '@/components/DailyMissions';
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

const SECTIONS: { title: string; ids: string[] }[] = [
  { title: 'Solo', ids: ['level', 'chain', 'time', 'daily', 'size', 'survival'] },
  { title: 'Versus', ids: ['challenge', 'ghost', 'ai', 'tournament'] },
  { title: 'Create', ids: ['custom', 'academy'] },
];

/** Classic is open from the start; every other mode is unlocked with coins earned by playing. */
export default function PlayPage() {
  const p = usePlayer();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const all = [...MODES, ...EXTRAS];
  const best = mounted ? p.totals.bestByMode.classic : 0;
  return (
    <div className="grid gap-6">
      <h1 className="font-display font-black text-2xl tracking-wider">PLAY</h1>

      {/* Classic: the main card */}
      <section className="glass rounded-3xl p-3 sm:flex sm:items-center sm:gap-5">
        <CardArt name="classic" className="!aspect-[2/1] sm:!aspect-[4/3] sm:max-w-[280px]" />
        <div className="px-1.5 pt-3 pb-1.5 sm:flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display font-black text-2xl">Classic</h2>
            {!!best && <span className="text-sm font-hud font-bold text-mute tabular-nums">Best {fmt(best)}</span>}
          </div>
          <p className="text-sm text-sub mt-0.5 flex items-center gap-1.5"><Coin className="w-4 h-4 shrink-0" />Earn coins in every game</p>
          <Button icon={Play} size="lg" className="w-full mt-3" href="/game/?m=classic">Play</Button>
        </div>
      </section>

      {mounted && <DailyMissions show="ready" />}
      {SECTIONS.map((sec) => (
        <section key={sec.title}>
          <SectionTitle count={sec.ids.length}>{sec.title}</SectionTitle>
          <Rail>
            {sec.ids.map((id) => all.find((m) => m.id === id)!).filter(Boolean).map((m) => {
              const locked = mounted && modeLocked(p, m.id);
              const price = MODE_ITEMS.find((x) => x.id === lockIdOf(m.id))?.price.coins ?? 0;
              const ready = locked && coinsOf(p) >= price;
              const line = mounted ? progressLine(m.id, p) : null;
              const inner = (
                <>
                  <div className="relative">
                    <CardArt name={m.id === 'ai' ? 'ai-pilot' : m.id} className={cx(locked && 'mode-locked-art')} />
                    {m.online && !backendEnabled() && <Chip color="#696987" className="absolute top-2 right-2">Offline</Chip>}
                    {locked && <span className="absolute inset-0 grid place-items-center"><span className="w-12 h-12 rounded-full grid place-items-center bg-black/60 text-[#ffffff]">{ready ? <LockOpen className="w-5 h-5" /> : <Lock className="w-5 h-5" />}</span></span>}
                  </div>
                  <div className="font-display font-bold tracking-wide mt-3 px-1">{m.name}</div>
                  <div className="text-[11px] font-hud font-bold tracking-widest uppercase mt-0.5 px-1" style={{ color: m.color }}>{m.tag}</div>
                  {locked
                    ? <div className={cx('mode-progress mt-2 ml-1 text-xs font-bold rounded-lg px-2.5 py-1.5 inline-flex items-center gap-1 tabular-nums', ready && 'mode-ready')}><Coin className="w-3.5 h-3.5" />{price.toLocaleString()}{ready && ' · Unlock now'}</div>
                    : line && !m.online && <div className="mode-progress mt-2 ml-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 inline-block">{line}</div>}
                </>
              );
              return locked
                ? <Card key={m.id} onClick={() => setAsk(m.id)} className="p-3 pb-4">{inner}</Card>
                : <Card key={m.id} href={m.href} className="p-3 pb-4">{inner}</Card>;
            })}
          </Rail>
        </section>
      ))}
      {mounted && <BattleSections />}
      {mounted && <DailyMissions show="rest" />}
      <UnlockSheet mode={ask} onClose={() => setAsk(null)} onUnlocked={(id) => { setAsk(null); router.push(all.find((m) => m.id === id)?.href ?? '/play/'); }} />
    </div>
  );
}
