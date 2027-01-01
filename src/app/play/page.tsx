'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { fmt, useToast } from '@/components/ui';
import { ModeSlider, type SlideMode } from '@/components/ModeSlider';
import { UnlockSheet } from '@/components/ModeUnlock';
import { MODES, EXTRAS, type ModeCard } from '@/lib/catalog';
import { BattleSections } from '@/components/BattleSections';
import { usePlayer, type PlayerData } from '@/lib/store';
import { backendEnabled } from '@/lib/backend';
import { MODE_ITEMS, coinsOf, lockIdOf, modeLocked } from '@/lib/economy';
import { isCleared } from '@/lib/levels';
import { AI_LEVELS, SIZE_OPTIONS, SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, todayKey, DAILY_ATTEMPTS } from '@/engine';

/** One short line of the player's latest progress in a mode. */
function progressLine(id: string, p: PlayerData): string | null {
  const best = p.totals.bestByMode;
  switch (id) {
    case 'classic': return best.classic ? `Best ${fmt(best.classic)}` : 'Not played yet';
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
      const all = SIZE_OPTIONS.flatMap((o) => SIZE_TIERS[o.key].map((t) => `size-${o.key}-${t}`));
      return `${all.filter((k) => isCleared(p, k)).length}/${all.length} cleared`;
    }
    case 'ghost': return best.classic ? `Beat your ${fmt(best.classic)}` : 'Play Classic first';
    case 'custom': return p.customBoards.length ? `${p.customBoards.length} saved board${p.customBoards.length === 1 ? '' : 's'}` : 'No boards yet';
    case 'academy': return 'Lessons and a coached game';
    case 'chain': { let b = 0; try { b = Number(localStorage.getItem('u2048-chain-best')) || 0; } catch {} return b ? `Best ${fmt(b)}` : 'New · not played yet'; }
    default: {
      if (!id.startsWith('ai-')) return null;
      const wins = p.sessions.filter((s) => s.mode === 'ai' && s.opponent?.name?.toLowerCase() === id.slice(3) && s.result === 'won').length;
      return `${wins} ${wins === 1 ? 'win' : 'wins'}`;
    }
  }
}

/** Slider order: Classic, then cheapest unlock first. */
const ORDER = ['classic', 'level', 'chain', 'time', 'daily', 'challenge', 'size', 'survival', 'ghost', 'custom', 'ai', 'academy', 'tournament', 'battle'];

const RIVALS: Record<string, string> = {
  rookie: 'A friendly machine that still makes mistakes. A good first rival.',
  pilot: 'Plans a little ahead. You will need a tidy board.',
  ace: 'Thinks fast and rarely slips. For strong players.',
  legend: 'The toughest machine in the universe.',
};

/** One mode card on screen at a time. Classic is open from the start; the rest unlock with coins earned by playing. */
export default function PlayPage() {
  const p = usePlayer();
  const router = useRouter();
  const toast = useToast();
  const [mounted, setMounted] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  useEffect(() => setMounted(true), []);
  const all = [...MODES, ...EXTRAS];
  const cards: ModeCard[] = ORDER.map((id) => all.find((m) => m.id === id)!).filter(Boolean)
    // each AI rival is its own card; one unlock opens all four
    .flatMap((m) => (m.id !== 'ai' ? [m] : AI_LEVELS.map((a) => ({ ...m, id: `ai-${a.id}`, name: `${a.name} AI`, tag: 'AI rival', desc: RIVALS[a.id], href: `/game/?m=ai&lvl=${a.id}` }))));
  const lockOf = (id: string) => (id.startsWith('ai-') ? 'ai' : id);
  const slides: SlideMode[] = cards.map((m) => ({
    ...m,
    price: MODE_ITEMS.find((x) => x.id === lockIdOf(lockOf(m.id)))?.price.coins ?? 0,
    have: mounted ? coinsOf(p) : 0,
    locked: mounted && modeLocked(p, lockOf(m.id)),
    offline: !!m.online && !backendEnabled(),
    line: mounted && !m.online && m.id !== 'academy' ? progressLine(m.id, p) : null,
  }));
  return (
    <div>
      <h1 className="sr-only">Play</h1>
      <ModeSlider modes={slides} onPick={(m) => {
        if (m.locked) { setAsk(m.id); return true; }
        if (m.offline) { toast({ title: `${m.id === 'battle' ? 'Multiplayer is' : `${m.name} are`} coming soon`, body: 'Online play is not switched on yet.', tone: 'cyan' }); return true; }
        return false;
      }} />
      {mounted && backendEnabled() && <div className="mt-6"><BattleSections /></div>}
      <UnlockSheet mode={ask && lockOf(ask)} onClose={() => setAsk(null)} onUnlocked={() => { const to = cards.find((m) => m.id === ask)?.href; setAsk(null); if (to) router.push(to); }} />
    </div>
  );
}
