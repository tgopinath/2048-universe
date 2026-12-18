'use client';
/* ---------- Coins & gems ----------
   Coins come from wins, missions and opt-in rewarded ads; gems from boss clears,
   login streaks and every third ad. Both unlock modes and cosmetics in the Shop.
   Packs are listed but do not charge until store products exist. */
import { SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, todayKey } from '@/engine';
import { FEATURES } from './features';
import { getData, update, type PlayerData, type Session } from './store';

export interface Price { coins?: number; gems?: number }

export const WELCOME = { coins: 300, gems: 15 };
export const AD = { coins: 25, perDay: 10, gemEvery: 3, seconds: 5 };

/** Modes that are bought with gems. Everything else is free. */
export const MODE_ITEMS: { id: string; name: string; desc: string; price: Price }[] = [
  { id: 'mode:ai', name: 'AI Rival', desc: 'Race a machine on the same board — 4 difficulty levels.', price: { gems: 10 } },
  { id: 'mode:ghost', name: 'Ghost Run', desc: 'Replay your best seed against your own ghost.', price: { gems: 5 } },
  { id: 'mode:custom', name: 'Custom Boards', desc: 'Design your own puzzles and send them to friends.', price: { gems: 8 } },
  { id: 'mode:bigboards', name: 'Big Boards', desc: 'The 6×6, 7×7 and 8×8 boards with 9 more levels.', price: { gems: 12 } },
  { id: 'mode:voice', name: 'Voice Control', desc: 'Control the whole app by voice: play, tap buttons, scroll and buy, hands-free.', price: { gems: 500 } },
].filter((m) => m.id !== 'mode:voice' || FEATURES.voice);

/** Cosmetic prices (ids match COSMETICS). Items not listed here are starters or achievement-only. */
export const COSMETIC_PRICES: Record<string, Price> = {
  ...Object.fromEntries(Array.from({ length: 15 }, (_, i) => { const n = i + 3; return [`avatar:${n}`, n >= 16 ? { gems: 10 } : n >= 9 ? { coins: 400 } : { coins: 200 }]; })),
  'frame:magenta': { coins: 300 }, 'frame:gold': { coins: 800 }, 'frame:prism': { gems: 20 },
  'theme:magenta': { coins: 400 }, 'theme:toxic': { coins: 400 }, 'theme:solar': { coins: 400 }, 'theme:ultra': { coins: 400 },
  'tiles:outline': { coins: 300 }, 'tiles:mono': { coins: 500 }, 'tiles:candy': { coins: 600 }, 'tiles:sunset': { coins: 600 },
  'tiles:ocean': { coins: 700 }, 'tiles:forest': { coins: 700 }, 'tiles:royal': { gems: 15 },
  'board:grid': { coins: 300 }, 'board:aurora': { coins: 500 }, 'board:carbon': { coins: 500 }, 'board:ocean': { coins: 500 },
  'board:dusk': { coins: 600 }, 'board:forest': { coins: 600 }, 'board:paper': { coins: 400 }, 'board:galaxy': { gems: 12 },
};

/** Packs shown in the Shop. They are bought through the app store once products exist there. */
export const PACKS: { id: string; kind: 'coins' | 'gems'; amount: number; bonus?: string; price: string }[] = [
  { id: 'coins_s', kind: 'coins', amount: 1000, price: '₹79' },
  { id: 'coins_m', kind: 'coins', amount: 5500, bonus: '+10%', price: '₹399' },
  { id: 'coins_l', kind: 'coins', amount: 12000, bonus: '+20%', price: '₹799' },
  { id: 'gems_s', kind: 'gems', amount: 20, price: '₹99' },
  { id: 'gems_m', kind: 'gems', amount: 110, bonus: '+10%', price: '₹449' },
  { id: 'gems_l', kind: 'gems', amount: 250, bonus: '+25%', price: '₹899' },
];

export const coinsOf = (d: PlayerData) => d.coins ?? 0;
export const gemsOf = (d: PlayerData) => d.gems ?? 0;
export const owns = (d: PlayerData, id: string) => d.inventory.includes(id);
export const canAfford = (d: PlayerData, p: Price) => coinsOf(d) >= (p.coins ?? 0) && gemsOf(d) >= (p.gems ?? 0);
export const priceText = (p: Price) => [p.coins ? `${p.coins.toLocaleString()} coins` : '', p.gems ? `${p.gems} gems` : ''].filter(Boolean).join(' + ');

/** Spend and add the item to the inventory. Returns false if the player can't afford it. */
export function buy(id: string, p: Price): boolean {
  const d = getData();
  if (owns(d, id)) return true;
  if (!canAfford(d, p)) return false;
  update((x) => {
    x.coins = coinsOf(x) - (p.coins ?? 0);
    x.gems = gemsOf(x) - (p.gems ?? 0);
    if (!x.inventory.includes(id)) x.inventory.push(id);
  });
  return true;
}

export function grant(coins: number, gems = 0) {
  if (!coins && !gems) return;
  update((x) => { x.coins = coinsOf(x) + coins; x.gems = gemsOf(x) + gems; });
}

/** First run of the economy: welcome gift, and keep modes the player has already used. */
export function ensureWallet() {
  const d = getData();
  if (d.coins !== undefined) return;
  update((x) => {
    x.coins = WELCOME.coins;
    x.gems = WELCOME.gems;
    const had = (m: string) => x.sessions.some((s) => s.mode === m);
    const keep = (id: string) => { if (!x.inventory.includes(id)) x.inventory.push(id); };
    if (had('ai')) keep('mode:ai');
    if (had('ghost')) keep('mode:ghost');
    if (x.customBoards.length || had('custom')) keep('mode:custom');
    if (x.sessions.some((s) => s.mode === 'size' && s.config.rules.size >= 6)) keep('mode:bigboards');
  });
}

/** Coins (and gems) for a finished game. `firstClear` = a campaign level cleared for the first time. */
export function rewardFor(s: Session, firstClear: boolean): { coins: number; gems: number } {
  const c = s.config;
  if (s.mode === 'survival' && c.objective.type === 'endless') return { coins: Math.floor(s.moves.length / 20), gems: 0 };
  if (s.result !== 'won') return { coins: 0, gems: 0 };
  switch (s.mode) {
    case 'classic': return { coins: 50, gems: 0 };
    case 'level': return { coins: 10 + 2 * Math.ceil((c.level ?? 1) / 10), gems: 0 };
    case 'boss': return { coins: 40 + 2 * Math.ceil((c.level ?? 10) / 10), gems: firstClear ? 2 : 0 };
    case 'time': return { coins: 10 + 3 * Math.max(0, TIME_OPTIONS.findIndex((o) => o.sec === c.timeLimit)), gems: 0 };
    case 'survival': return { coins: 15 + 4 * Math.max(0, SURVIVAL_LEVELS.indexOf(c.objective.type === 'survive' ? c.objective.target : 0)), gems: 0 };
    case 'size': {
      const t = c.objective.type === 'tile' ? c.objective.target : 0;
      return { coins: 15 + 10 * Math.max(0, (SIZE_TIERS[c.rules.size] ?? []).indexOf(t)) + 5 * Math.max(0, c.rules.size - 3), gems: 0 };
    }
    case 'daily': return { coins: 40, gems: 0 };
    case 'ai': return { coins: 30 + 10 * Math.max(0, ['rookie', 'pilot', 'ace', 'legend'].indexOf(String(s.opponent?.name ?? '').toLowerCase())), gems: 0 };
    default: return { coins: 25, gems: 0 };
  }
}

/* ---- rewarded ads (opt-in only) ---- */
export function adsLeftToday(d: PlayerData) {
  const a = d.ads;
  return AD.perDay - (a && a.day === todayKey() ? a.n : 0);
}
/** Record a watched ad and pay out. Returns what was given. */
export function rewardAd(bonusCoins?: number): { coins: number; gems: number } {
  const d = getData();
  const today = todayKey();
  const n = d.ads && d.ads.day === today ? d.ads.n : 0;
  const total = (d.ads?.total ?? 0) + 1;
  const coins = bonusCoins ?? AD.coins;
  const gems = total % AD.gemEvery === 0 ? 1 : 0;
  update((x) => { x.ads = { day: today, n: n + 1, total }; x.coins = coinsOf(x) + coins; x.gems = gemsOf(x) + gems; });
  return { coins, gems };
}

export const fmtCoins = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : n.toLocaleString());
