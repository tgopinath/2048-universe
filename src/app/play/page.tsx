'use client';
import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { Card, CardArt, Chip, Rail, SectionTitle, fmt } from '@/components/ui';
import { GemIcon } from '@/components/Wallet';
import { MODES, EXTRAS } from '@/lib/catalog';
import { BattleSections } from '@/components/BattleSections';
import { DailyMissions } from '@/components/DailyMissions';
import { usePlayer, type PlayerData } from '@/lib/store';
import { backendEnabled } from '@/lib/backend';
import { MODE_ITEMS, owns } from '@/lib/economy';
import { isCleared } from '@/lib/levels';
import { SIZE_OPTIONS, SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, todayKey, DAILY_ATTEMPTS } from '@/engine';

/** Which shop item a mode needs, if any. */
const LOCK: Record<string, string> = { ai: 'mode:ai', ghost: 'mode:ghost', custom: 'mode:custom' };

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
  { title: 'Solo', ids: ['classic', 'time', 'level', 'survival', 'daily', 'chain', 'size'] },
  { title: 'Versus', ids: ['challenge', 'ghost', 'tournament'] },
  { title: 'Create', ids: ['custom', 'academy'] },
];

export default function PlayPage() {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const all = [...MODES, ...EXTRAS];
  return (
    <div className="grid gap-6">
      <h1 className="font-display font-black text-2xl tracking-wider">PLAY</h1>
      {mounted && <DailyMissions show="ready" />}
      {SECTIONS.map((sec) => (
        <section key={sec.title}>
          <SectionTitle count={sec.ids.length}>{sec.title}</SectionTitle>
          <Rail>
            {sec.ids.map((id) => all.find((m) => m.id === id)!).filter(Boolean).map((m) => {
              const lockId = LOCK[m.id];
              const locked = mounted && !!lockId && !owns(p, lockId);
              const price = lockId ? MODE_ITEMS.find((x) => x.id === lockId)?.price.gems : undefined;
              const line = mounted ? progressLine(m.id, p) : null;
              return (
                <Card key={m.id} href={locked ? `/shop/?item=${lockId}` : m.href} className="p-3 pb-4">
                  <div className="relative">
                    <CardArt name={m.id} />
                    {m.online && !backendEnabled() && <Chip color="#696987" className="absolute top-2 right-2">Offline</Chip>}
                    {locked && <span className="clear-badge absolute top-2 right-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-hud font-bold bg-black/60 text-white"><Lock className="w-3 h-3" /><GemIcon className="w-3.5 h-3.5" />{price}</span>}
                  </div>
                  <div className="font-display font-bold tracking-wide mt-3 px-1">{m.name}</div>
                  <div className="text-[11px] font-hud font-bold tracking-widest uppercase mt-0.5 px-1" style={{ color: m.color }}>{m.tag}</div>
                  {line && !m.online && <div className="mode-progress mt-2 ml-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 inline-block">{locked ? `${price} gems` : line}</div>}
                </Card>
              );
            })}
          </Rail>
        </section>
      ))}
      <BattleSections />
      {mounted && <DailyMissions show="rest" />}
    </div>
  );
}
