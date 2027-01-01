'use client';
/* ---------- Coins & gems ----------
   Every finished game pays coins (more for a win), plus missions and opt-in rewarded ads.
   Coins unlock modes: only Classic is open at the start. Gems come from boss clears, login
   streaks and every third ad, and buy cosmetics.
   Packs are listed but do not charge until store products exist. */
import { SIZE_TIERS, SURVIVAL_LEVELS, TIME_OPTIONS, boardKey, colsOf, todayKey } from '@/engine';
import { FEATURES } from './features';
import { getData, update, type PlayerData, type Session } from './store';

export interface Price { coins?: number; gems?: number }

export const WELCOME = { coins: 100, gems: 15 };
export const AD = { coins: 25, perDay: 10, gemEvery: 3, seconds: 5 };

/** Modes bought with coins, cheapest first. Classic and the Academy are always free. */
export const MODE_ITEMS: { id: string; name: string; desc: string; price: Price }[] = [
  { id: 'mode:level', name: 'Level Journey', desc: '260 worlds, each harder than the last.', price: { coins: 500 } },
  { id: 'mode:chain', name: 'Chain', desc: 'Draw a line through matching numbers.', price: { coins: 800 } },
  { id: 'mode:time', name: 'Time Attack', desc: 'Hit the target before the clock runs out.', price: { coins: 1000 } },
  { id: 'mode:daily', name: 'Daily Challenge', desc: 'One board for the whole world, every day.', price: { coins: 1000 } },
  { id: 'mode:challenge', name: 'Friend Challenge', desc: 'Set a target and send it to a friend.', price: { coins: 1200 } },
  { id: 'mode:sizes', name: 'Board Sizes', desc: 'Boards from 3×3 to 5×7, square and tall.', price: { coins: 1500 } },
  { id: 'mode:survival', name: 'Survival', desc: 'Last as long as you can.', price: { coins: 2000 } },
  { id: 'mode:ghost', name: 'Ghost Run', desc: 'Race your own best run.', price: { coins: 2000 } },
  { id: 'mode:custom', name: 'Custom Boards', desc: 'Design puzzles and share them.', price: { coins: 2500 } },
  { id: 'mode:ai', name: 'AI Rival', desc: 'Race a machine at 4 difficulty levels.', price: { coins: 3500 } },
  { id: 'mode:bigboards', name: 'Big Boards', desc: 'The 6×6, 6×8, 7×7, 7×9 and 8×8 boards.', price: { coins: 5000 } },
  { id: 'mode:voice', name: 'Voice Control', desc: 'Control the whole app by voice: play, tap buttons, scroll and buy, hands-free.', price: { gems: 500 } },
].filter((m) => m.id !== 'mode:voice' || FEATURES.voice);

/** The Shop item that opens a mode (mode-card id, or a game's own mode name), or null if it is free. */
export function lockIdOf(mode: string): string | null {
  // Board Sizes has its own id: old saves hold a free 'mode:size' from before it was locked for everyone
  const id = `mode:${mode === 'boss' ? 'level' : mode === 'size' ? 'sizes' : mode}`;
  return MODE_ITEMS.some((m) => m.id === id) ? id : null;
}
export const modeLocked = (d: PlayerData, mode: string) => { const id = lockIdOf(mode); return !!id && !d.inventory.includes(id); };

/** Modes the player already used before coin locks existed. Playing needs the unlock, so having
    results in a mode always means it was theirs. Board Sizes is left out: everyone unlocks it with coins. */
export function usedModes(d: PlayerData): string[] {
  const best = Object.keys(d.totals.bestByMode);
  const had = (m: string) => best.includes(m) || d.sessions.some((s) => s.mode === m);
  const out: string[] = [];
  if (Object.keys(d.levels).length || had('level')) out.push('mode:level');
  if (best.some((k) => k.startsWith('time-')) || had('time')) out.push('mode:time');
  if (best.some((k) => /^size-([678]|6x8|7x9)$/.test(k))) out.push('mode:bigboards');
  for (const m of ['survival', 'daily', 'ai', 'ghost']) if (had(m)) out.push(`mode:${m}`);
  if (d.challengesSent > 0) out.push('mode:challenge');
  if (d.customBoards.length) out.push('mode:custom');
  return out;
}
export function keepUsedModes() {
  const d = getData();
  const add = usedModes(d).filter((id) => !d.inventory.includes(id));
  if (add.length) update((x) => { x.inventory.push(...add); });
}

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

/** First run of the economy: the welcome gift. Every run: keep modes the player already used. */
export function ensureWallet() {
  if (getData().coins === undefined) update((x) => { x.coins = WELCOME.coins; x.gems = WELCOME.gems; });
  keepUsedModes();
}

/** Coins for just playing: 10 for finishing a game + 1 per 20 moves (up to 50). A game left before the end pays nothing. */
export function playCoins(moves: number, quit = false): number {
  if (quit || moves < 5) return 0;
  return 10 + Math.min(40, Math.floor(moves / 20));
}

/** Level Journey has 2,600 short levels, so each pays little: 3 for finishing + 1 per 40 moves (up to 15). */
const journeyPlay = (moves: number) => (moves < 5 ? 0 : 3 + Math.min(12, Math.floor(moves / 40)));
/** Harder worlds pay slightly more: +1 every 10 worlds, at most +15. */
const worldBonus = (level: number) => Math.min(15, Math.floor((Math.ceil(level / 10) - 1) / 10));

/** Coins (and gems) for a game: play coins every time, plus a bonus for winning.
    `firstClear` = a campaign level cleared for the first time. */
export function rewardFor(s: Omit<Session, 'id' | 'ts'>, firstClear: boolean): { coins: number; gems: number } {
  if (s.result === 'quit') return { coins: 0, gems: 0 };
  const play = s.mode === 'level' || s.mode === 'boss' ? journeyPlay(s.moves.length) : playCoins(s.moves.length);
  const win = winBonus(s, firstClear);
  return { coins: play + win.coins, gems: win.gems };
}
function winBonus(s: Omit<Session, 'id' | 'ts'>, firstClear: boolean): { coins: number; gems: number } {
  const c = s.config;
  if (s.mode === 'survival' && c.objective.type === 'endless') return { coins: Math.floor(s.moves.length / 20), gems: 0 };
  if (s.result !== 'won') return { coins: 0, gems: 0 };
  switch (s.mode) {
    case 'classic': return { coins: 50, gems: 0 };
    case 'level': return { coins: 5 + worldBonus(c.level ?? 1), gems: 0 };
    case 'boss': return { coins: 20 + worldBonus(c.level ?? 10), gems: firstClear ? 2 : 0 };
    case 'time': return { coins: 10 + 3 * Math.max(0, TIME_OPTIONS.findIndex((o) => o.sec === c.timeLimit)), gems: 0 };
    case 'survival': return { coins: 15 + 4 * Math.max(0, SURVIVAL_LEVELS.indexOf(c.objective.type === 'survive' ? c.objective.target : 0)), gems: 0 };
    case 'size': {
      const t = c.objective.type === 'tile' ? c.objective.target : 0;
      // bigger boards pay more: 5 coins per step of the average side above 3 (squares unchanged)
      const side = (c.rules.size + colsOf(c.rules)) / 2;
      return { coins: 15 + 10 * Math.max(0, (SIZE_TIERS[boardKey(c.rules)] ?? []).indexOf(t)) + Math.round(5 * Math.max(0, side - 3)), gems: 0 };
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
