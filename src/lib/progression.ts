'use client';
import { boardKey, hashSeed, todayKey } from '@/engine';
import { grant, rewardFor, modeLocked } from './economy';
import { clearKey } from './levels';
import { getData, update, pushNotice, uid, type PlayerData, type Session } from './store';
import { btAfterGame } from './baniantree';

// ───────── XP & player level ─────────
export const xpForLevel = (lvl: number) => Math.round(120 * Math.pow(lvl, 1.45));
export function levelFromXp(xp: number) {
  let lvl = 1, need = xpForLevel(1), acc = 0;
  while (xp >= acc + need) { acc += need; lvl++; need = xpForLevel(lvl); }
  return { level: lvl, into: xp - acc, need, pct: (xp - acc) / need };
}
export function rankTitle(level: number) {
  const t = ['Spark', 'Pulse', 'Circuit', 'Voltage', 'Quantum', 'Nebula', 'Nova', 'Pulsar', 'Quasar', 'Singularity'];
  return t[Math.min(t.length - 1, Math.floor((level - 1) / 5))];
}

// ───────── cosmetics (earned only — no pay-to-win) ─────────
export interface Cosmetic { id: string; kind: 'avatar' | 'frame' | 'theme' | 'tiles' | 'board'; name: string; how: string }
/** Tile skins and boards that unlock as the player levels up. */
const LEVEL_COSMETICS = [{ id: 'tiles:candy', level: 4 }, { id: 'tiles:sunset', level: 7 }, { id: 'tiles:ocean', level: 10 }, { id: 'tiles:forest', level: 13 }, { id: 'tiles:royal', level: 16 }, { id: 'board:ocean', level: 3 }, { id: 'board:dusk', level: 6 }, { id: 'board:forest', level: 9 }, { id: 'board:paper', level: 12 }, { id: 'board:galaxy', level: 15 }];

/** Hand-painted character avatars (public/avatars/<i>.jpg). */
export const AVATAR_NAMES = ['Fox Pilot', 'Astro Cat', 'Bolt Bot', 'Little Dragon', 'Ninja Panda', 'Wizard Owl', 'Cool Penguin', 'Pirate Bunny', 'Tile Buddy', 'Knight Hamster', 'Samurai Panda', 'Mermaid Otter', 'Super Corgi', 'DJ Raccoon', 'Viking Bear', 'Rocket Monkey', 'Lion King', 'Cosmic Unicorn'];

export const COSMETICS: Cosmetic[] = [
  ...AVATAR_NAMES.map((name, i) => ({ id: `avatar:${i}`, kind: 'avatar' as const, name, how: i < 3 ? 'Starter' : `Reach player level ${i * 2}` })),
  { id: 'frame:none', kind: 'frame', name: 'None', how: 'Starter' },
  { id: 'frame:cyan', kind: 'frame', name: 'Cyan Ring', how: 'Starter' },
  { id: 'frame:magenta', kind: 'frame', name: 'Magenta Ring', how: 'Unlock "512 Club"' },
  { id: 'frame:gold', kind: 'frame', name: 'Gold Crest', how: 'Unlock "2048 Master"' },
  { id: 'frame:prism', kind: 'frame', name: 'Prism', how: 'Finish World 5' },
  { id: 'theme:cyan', kind: 'theme', name: 'Electric Cyan', how: 'Starter' },
  { id: 'theme:magenta', kind: 'theme', name: 'Cyber Pink', how: 'Finish World 1' },
  { id: 'theme:toxic', kind: 'theme', name: 'Toxic Green', how: 'Daily streak of 3' },
  { id: 'theme:solar', kind: 'theme', name: 'Solar Gold', how: 'Unlock "1024 Reactor"' },
  { id: 'theme:ultra', kind: 'theme', name: 'Ultraviolet', how: 'Finish World 3' },
  { id: 'tiles:neon', kind: 'tiles', name: 'Neon', how: 'Starter' },
  { id: 'tiles:outline', kind: 'tiles', name: 'Wireframe', how: 'Play 10 games' },
  { id: 'tiles:mono', kind: 'tiles', name: 'Monochrome', how: 'Beat the Ace AI' },
  { id: 'tiles:candy', kind: 'tiles', name: 'Candy', how: 'Reach player level 4' },
  { id: 'tiles:sunset', kind: 'tiles', name: 'Sunset', how: 'Reach player level 7' },
  { id: 'tiles:ocean', kind: 'tiles', name: 'Ocean', how: 'Reach player level 10' },
  { id: 'tiles:forest', kind: 'tiles', name: 'Forest', how: 'Reach player level 13' },
  { id: 'tiles:royal', kind: 'tiles', name: 'Royal Gold', how: 'Reach player level 16' },
  { id: 'board:default', kind: 'board', name: 'Void', how: 'Starter' },
  { id: 'board:grid', kind: 'board', name: 'Scanline', how: 'Survive 200 moves' },
  { id: 'board:aurora', kind: 'board', name: 'Aurora', how: 'Finish World 2' },
  { id: 'board:carbon', kind: 'board', name: 'Carbon', how: 'Make 1,000 merges' },
  { id: 'board:ocean', kind: 'board', name: 'Deep Ocean', how: 'Reach player level 3' },
  { id: 'board:dusk', kind: 'board', name: 'Dusk', how: 'Reach player level 6' },
  { id: 'board:forest', kind: 'board', name: 'Forest', how: 'Reach player level 9' },
  { id: 'board:paper', kind: 'board', name: 'Paper', how: 'Reach player level 12' },
  { id: 'board:galaxy', kind: 'board', name: 'Galaxy', how: 'Reach player level 15' },
];

// ───────── achievements ─────────
type Check = (d: PlayerData, s?: Session) => boolean;
export interface Achievement { id: string; name: string; desc: string; xp: number; reward?: string; tier: 'bronze' | 'silver' | 'gold' | 'neon'; check: Check }

const levelDone = (d: PlayerData, l: number) => (d.levels[l]?.stars ?? 0) > 0;
const worldDone = (d: PlayerData, w: number) => levelDone(d, w * 10);
const won = (s: Session | undefined, mode?: string) => !!s && s.result === 'won' && (!mode || s.mode === mode);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-merge', name: 'First Merge', desc: 'Merge two tiles', xp: 20, tier: 'bronze', check: (d) => d.totals.merges >= 1 },
  { id: 'tile-128', name: 'Warming Up', desc: 'Make a 128 tile', xp: 40, tier: 'bronze', check: (d) => d.totals.bestTile >= 128 },
  { id: 'tile-512', name: '512 Club', desc: 'Make a 512 tile', xp: 100, reward: 'frame:magenta', tier: 'silver', check: (d) => d.totals.bestTile >= 512 },
  { id: 'tile-1024', name: '1024 Reactor', desc: 'Make a 1024 tile', xp: 200, reward: 'theme:solar', tier: 'gold', check: (d) => d.totals.bestTile >= 1024 },
  { id: 'tile-2048', name: '2048 Master', desc: 'Make the 2048 tile', xp: 500, reward: 'frame:gold', tier: 'neon', check: (d) => d.totals.bestTile >= 2048 },
  { id: 'tile-4096', name: 'Beyond Limits', desc: 'Make a 4096 tile', xp: 1000, tier: 'neon', check: (d) => d.totals.bestTile >= 4096 },
  { id: 'speed-demon', name: 'Speed Demon', desc: 'Win a 30-second Time Attack', xp: 150, tier: 'gold', check: (_d, s) => won(s, 'time') && s!.config.timeLimit === 30 },
  { id: 'time-lord', name: 'Time Lord', desc: 'Win any Time Attack', xp: 60, tier: 'bronze', check: (_d, s) => won(s, 'time') },
  { id: 'survivor', name: 'Survivor', desc: 'Last 200 moves in Survival', xp: 120, reward: 'board:grid', tier: 'silver', check: (_d, s) => s?.mode === 'survival' && (s.moves.length >= 200) },
  { id: 'survival-king', name: 'Survival King', desc: 'Last 500 moves in Survival', xp: 400, tier: 'neon', check: (_d, s) => s?.mode === 'survival' && s.moves.length >= 500 },
  { id: 'daily-first', name: 'Daily Runner', desc: 'Finish a Daily Challenge', xp: 40, tier: 'bronze', check: (_d, s) => s?.mode === 'daily' },
  { id: 'daily-warrior', name: 'Daily Warrior', desc: 'Daily streak of 3 days', xp: 150, reward: 'theme:toxic', tier: 'silver', check: (d) => d.daily.streak >= 3 },
  { id: 'daily-legend', name: 'Daily Legend', desc: 'Daily streak of 7 days', xp: 400, tier: 'gold', check: (d) => d.daily.streak >= 7 },
  { id: 'world-1', name: 'Genesis Complete', desc: 'Finish World 1', xp: 150, reward: 'theme:magenta', tier: 'bronze', check: (d) => worldDone(d, 1) },
  { id: 'world-2', name: 'Thaw Master', desc: 'Finish World 2', xp: 200, reward: 'board:aurora', tier: 'silver', check: (d) => worldDone(d, 2) },
  { id: 'world-3', name: 'Lockbreaker', desc: 'Finish World 3', xp: 250, reward: 'theme:ultra', tier: 'silver', check: (d) => worldDone(d, 3) },
  { id: 'world-5', name: 'Wild Card', desc: 'Finish World 5', xp: 400, reward: 'frame:prism', tier: 'gold', check: (d) => worldDone(d, 5) },
  { id: 'level-master', name: 'Starter Master', desc: 'Finish the 10 starter worlds (100 levels)', xp: 3000, tier: 'neon', check: (d) => worldDone(d, 10) },
  { id: 'sector-50', name: 'Sector Veteran', desc: 'Finish world 50', xp: 8000, tier: 'neon', check: (d) => worldDone(d, 50) },
  { id: 'sector-130', name: 'Halfway Across', desc: 'Finish world 130 — halfway through the universe', xp: 20000, tier: 'neon', check: (d) => worldDone(d, 130) },
  { id: 'universe-master', name: 'Universe Master', desc: 'Finish all 2,600 levels', xp: 100000, tier: 'neon', check: (d) => worldDone(d, 260) },
  { id: 'boss-slayer', name: 'Boss Slayer', desc: 'Defeat a world boss', xp: 150, tier: 'silver', check: (_d, s) => won(s, 'boss') },
  { id: 'stars-30', name: 'Star Collector', desc: 'Earn 30 campaign stars', xp: 200, tier: 'silver', check: (d) => Object.values(d.levels).reduce((a, l) => a + l.stars, 0) >= 30 },
  { id: 'games-10', name: 'Regular', desc: 'Play 10 games', xp: 50, reward: 'tiles:outline', tier: 'bronze', check: (d) => d.totals.games >= 10 },
  { id: 'games-100', name: 'Dedicated', desc: 'Play 100 games', xp: 300, tier: 'gold', check: (d) => d.totals.games >= 100 },
  { id: 'merges-1k', name: 'Merge Machine', desc: 'Make 1,000 merges', xp: 150, reward: 'board:carbon', tier: 'silver', check: (d) => d.totals.merges >= 1000 },
  { id: 'merges-10k', name: 'Fusion Core', desc: 'Make 10,000 merges', xp: 600, tier: 'gold', check: (d) => d.totals.merges >= 10000 },
  { id: 'score-10k', name: 'Five Digits', desc: 'Score 10,000 in one game', xp: 120, tier: 'silver', check: (d) => d.totals.bestScore >= 10000 },
  { id: 'score-30k', name: 'High Voltage', desc: 'Score 30,000 in one game', xp: 400, tier: 'gold', check: (d) => d.totals.bestScore >= 30000 },
  { id: 'pure-skill', name: 'Pure Skill', desc: 'Reach 1024 with no undo or hints', xp: 300, tier: 'gold', check: (_d, s) => !!s && s.maxTile >= 1024 && s.undos === 0 && s.hints === 0 },
  { id: 'ai-pilot', name: 'Pilot Down', desc: 'Beat the Pilot AI', xp: 80, tier: 'bronze', check: (_d, s) => won(s, 'ai') && s!.opponent?.name === 'Pilot' },
  { id: 'ai-ace', name: 'Ace Breaker', desc: 'Beat the Ace AI', xp: 200, reward: 'tiles:mono', tier: 'gold', check: (_d, s) => won(s, 'ai') && s!.opponent?.name === 'Ace' },
  { id: 'ai-legend', name: 'Machine Slayer', desc: 'Beat the Legend AI', xp: 500, tier: 'neon', check: (_d, s) => won(s, 'ai') && s!.opponent?.name === 'Legend' },
  { id: 'ghost-buster', name: 'Ghost Buster', desc: 'Beat your own ghost', xp: 100, tier: 'silver', check: (_d, s) => !!s && s.opponent?.kind === 'ghost' && s.score > s.opponent.score },
  { id: 'challenger', name: 'Challenger', desc: 'Send a friend challenge', xp: 40, tier: 'bronze', check: (d) => d.challengesSent >= 1 },
  { id: 'rival', name: 'Rival', desc: 'Beat a friend challenge', xp: 150, tier: 'silver', check: (_d, s) => s?.mode === 'challenge' && !!s.opponent && s.score > s.opponent.score },
  { id: 'mp-champion', name: 'Multiplayer Champion', desc: 'Win an online battle', xp: 300, tier: 'gold', check: (_d, s) => won(s, 'battle') },
  { id: 'tournament-winner', name: 'Tournament Winner', desc: 'Win a tournament', xp: 800, tier: 'neon', check: () => false /* awarded by server */ },
  { id: 'architect', name: 'Architect', desc: 'Create a custom board', xp: 40, tier: 'bronze', check: (d) => d.customBoards.length > 0 },
  { id: 'login-7', name: 'Loyal Signal', desc: '7-day login streak', xp: 200, tier: 'silver', check: (d) => d.login.streak >= 7 },
];

// ───────── daily missions (same for everyone each day) ─────────
export interface Mission { id: string; label: string; target: number; xp: number; /** mode it needs, if any */ needs?: string; progress: (today: Session[]) => number }
const MISSION_POOL: Omit<Mission, 'id'>[] = [
  { label: 'Play 3 games', target: 3, xp: 60, progress: (t) => t.length },
  { label: 'Make 150 merges', target: 150, xp: 80, progress: (t) => t.reduce((a, s) => a + s.merges, 0) },
  { label: 'Reach a 256 tile', target: 1, xp: 70, progress: (t) => (t.some((s) => s.maxTile >= 256) ? 1 : 0) },
  { label: 'Reach a 512 tile', target: 1, xp: 120, progress: (t) => (t.some((s) => s.maxTile >= 512) ? 1 : 0) },
  { label: 'Win a Time Attack', needs: 'time', target: 1, xp: 90, progress: (t) => t.filter((s) => s.mode === 'time' && s.result === 'won').length },
  { label: 'Clear 2 campaign levels', needs: 'level', target: 2, xp: 100, progress: (t) => t.filter((s) => (s.mode === 'level' || s.mode === 'boss') && s.result === 'won').length },
  { label: 'Score 5,000 total', target: 5000, xp: 70, progress: (t) => t.reduce((a, s) => a + s.score, 0) },
  { label: 'Play the Daily Challenge', needs: 'daily', target: 1, xp: 60, progress: (t) => t.filter((s) => s.mode === 'daily').length },
  { label: 'Beat an AI opponent', needs: 'ai', target: 1, xp: 90, progress: (t) => t.filter((s) => s.mode === 'ai' && s.result === 'won').length },
  { label: 'Survive 120 moves', needs: 'survival', target: 120, xp: 90, progress: (t) => Math.max(0, ...t.filter((s) => s.mode === 'survival').map((s) => s.moves.length)) },
];
/** Today's three. A mission for a mode the player hasn't unlocked is swapped for one they can do. */
export function dailyMissions(d: PlayerData = getData(), day = todayKey()): Mission[] {
  const h = hashSeed('missions-' + day);
  const picks: number[] = [];
  for (let i = 0; picks.length < 3; i++) {
    const idx = (h >>> (i * 3)) % MISSION_POOL.length;
    if (!picks.includes(idx)) picks.push(idx);
    if (i > 30) { for (let j = 0; picks.length < 3; j++) if (!picks.includes(j)) picks.push(j); }
  }
  const can = (i: number) => !MISSION_POOL[i].needs || !modeLocked(d, MISSION_POOL[i].needs!);
  const used = new Set(picks.filter(can));
  const final = picks.map((i) => {
    if (can(i)) return i;
    const j = MISSION_POOL.findIndex((_, k) => can(k) && !used.has(k));
    if (j >= 0) used.add(j);
    return j >= 0 ? j : i;
  });
  return final.map((p) => ({ ...MISSION_POOL[p], id: `${day}:${p}` }));
}
export function todaysSessions(d: PlayerData, day = todayKey()) {
  return d.sessions.filter((s) => s.result !== 'quit' && new Date(s.ts).toISOString().slice(0, 10) === day);
}

// ───────── login rewards ─────────
export const LOGIN_REWARDS = [20, 30, 40, 60, 80, 100, 200];
export function checkLogin(): { day: number; xp: number } | null {
  const d = getData();
  const today = todayKey();
  if (d.login.lastDay === today) return null;
  const yesterday = todayKey(new Date(Date.now() - 864e5));
  const streak = d.login.lastDay === yesterday ? d.login.streak + 1 : 1;
  const xp = LOGIN_REWARDS[(streak - 1) % 7];
  update((p) => { p.login.lastDay = today; p.login.streak = streak; p.xp += xp; if (streak % 7 === 0) p.gems = (p.gems ?? 0) + 5; });
  evaluateAchievements();
  return { day: ((streak - 1) % 7) + 1, xp };
}

// ───────── season pass (monthly, free track) ─────────
export function seasonInfo(d: PlayerData) {
  const now = new Date();
  const key = now.toISOString().slice(0, 7);
  const xp = Object.entries(d.activity).filter(([day]) => day.startsWith(key)).reduce((a, [, v]) => a + (v.xp ?? 0), 0);
  const perTier = 250;
  const tier = Math.min(30, Math.floor(xp / perTier));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { key, name: `Season ${now.toLocaleString('en', { month: 'long' })}`, xp, tier, perTier, into: xp % perTier, daysLeft: Math.ceil((+end - +now) / 864e5) };
}

// ───────── record a finished game ─────────
export function computeXp(s: Session): number {
  let xp = 10 + Math.min(150, Math.floor(s.score / 120)) + Math.floor(Math.log2(Math.max(2, s.maxTile))) * 2;
  if (s.result === 'won') xp += 40;
  if (s.stars) xp += s.stars * 15;
  if (s.mode === 'daily') xp += 30;
  if (s.mode === 'boss' && s.result === 'won') xp += 120;
  return Math.round(xp);
}

/** Journey streak rewards: clear a level every day; gems the first time each streak length is reached. */
export const JOURNEY_REWARDS: Array<[number, number]> = [[3, 2], [7, 5], [14, 10], [30, 25], [60, 40], [100, 75], [365, 200]];

export function recordSession(input: Omit<Session, 'id' | 'ts'>): { session: Session; xp: number; unlocked: Achievement[]; levelUp: boolean; coins: number; gems: number; journey?: { streak: number; gems: number } } {
  let firstClear = false;
  let journey: { streak: number; gems: number } | undefined;
  const session: Session = { ...input, id: uid(), ts: Date.now() };
  const done = session.result !== 'quit'; // rewards (XP, coins, achievements, streaks) are only for finished games
  const xp = done ? computeXp(session) : 0;
  const before = levelFromXp(getData().xp).level;
  const day = todayKey();
  update((d) => {
    d.sessions = [session, ...d.sessions].slice(0, 300);
    if (session.result === 'won') { const k = clearKey(session); if (k) (d.cleared ??= {})[k] = session.ts; }
    const t = d.totals;
    t.games++;
    if (session.result === 'won') { t.wins++; t.streak++; t.bestStreak = Math.max(t.bestStreak, t.streak); }
    else { t.losses++; t.streak = 0; }
    t.playSec += session.durationSec;
    t.merges += session.merges;
    t.bestScore = Math.max(t.bestScore, session.score);
    t.bestTile = Math.max(t.bestTile, session.maxTile);
    const mk = modeKey(session);
    t.bestByMode[mk] = Math.max(t.bestByMode[mk] ?? 0, session.score);
    const a = (d.activity[day] ??= { games: 0, score: 0, sec: 0, xp: 0 });
    a.games++; a.score += session.score; a.sec += session.durationSec; a.xp += xp;
    d.xp += xp;
    if (session.config.level && session.result === 'won') {
      const prev = d.levels[session.config.level];
      firstClear = !prev;
      d.levels[session.config.level] = { stars: Math.max(prev?.stars ?? 0, session.stars ?? 1), best: Math.max(prev?.best ?? 0, session.score) };
      const w = Math.ceil(session.config.level / 10);
      (d.worldStart ??= {})[w] ??= Date.now();
      // Journey streak: one cleared level a day keeps it going
      const j = (d.journey ??= { streak: 0, best: 0, lastDay: '' });
      if (j.lastDay !== day) {
        j.streak = j.lastDay === todayKey(new Date(Date.now() - 864e5)) ? j.streak + 1 : 1;
        j.lastDay = day;
        const hit = JOURNEY_REWARDS.find(([n]) => n === j.streak && j.streak > j.best);
        j.best = Math.max(j.best, j.streak);
        journey = { streak: j.streak, gems: hit ? hit[1] : 0 };
      }
    }
    if (session.mode === 'daily' && done) {
      d.daily.best[day] = Math.max(d.daily.best[day] ?? 0, session.score);
      if (d.daily.lastDay !== day) {
        const y = todayKey(new Date(Date.now() - 864e5));
        d.daily.streak = d.daily.lastDay === y ? d.daily.streak + 1 : 1;
        d.daily.lastDay = day;
      }
    }
  });
  const unlocked = done ? evaluateAchievements(session) : [];
  unlockLevelAvatars();
  const after = levelFromXp(getData().xp).level;
  if (after > before) pushNotice({ title: `Level ${after} reached`, body: `You are now a ${rankTitle(after)}-class player.`, href: '/settings/' });
  if (done) btAfterGame(session.mode);
  const reward = rewardFor(session, firstClear);
  grant(reward.coins, reward.gems + (journey?.gems ?? 0));
  if (journey?.gems) pushNotice({ title: `${journey.streak}-day Journey streak!`, body: `+${journey.gems} gems. Clear a level every day to keep it going.`, href: '/campaign/' });
  return { session, xp, unlocked, levelUp: after > before, coins: reward.coins, gems: reward.gems, journey };
}

export function modeKey(s: Pick<Session, 'mode' | 'config'>) {
  if (s.mode === 'time') return `time-${s.config.timeLimit}`;
  if (s.mode === 'size') return `size-${boardKey(s.config.rules)}`;
  if (s.mode === 'level' || s.mode === 'boss') return 'level';
  return s.mode;
}

export function evaluateAchievements(s?: Session): Achievement[] {
  const d = getData();
  const fresh = ACHIEVEMENTS.filter((a) => !d.achievements[a.id] && a.check(d, s));
  if (!fresh.length) return [];
  update((p) => {
    for (const a of fresh) {
      p.achievements[a.id] = Date.now();
      p.xp += a.xp;
      if (a.reward && !p.inventory.includes(a.reward)) p.inventory.push(a.reward);
      p.notices = [{ id: uid(), ts: Date.now(), title: `Achievement: ${a.name}`, body: a.desc + (a.reward ? ` · Unlocked ${COSMETICS.find((c) => c.id === a.reward)?.name}` : ''), href: '/achievements/' }, ...p.notices].slice(0, 50);
    }
  });
  return fresh;
}

/** Give every avatar, tile skin and board the player's level has earned. */
export function unlockLevelAvatars() {
  const lvl = levelFromXp(getData().xp).level;
  update((p) => {
    for (let i = 3; i < AVATAR_NAMES.length; i++) if (lvl >= i * 2 && !p.inventory.includes(`avatar:${i}`)) p.inventory.push(`avatar:${i}`);
    for (const c of LEVEL_COSMETICS) if (lvl >= c.level && !p.inventory.includes(c.id)) p.inventory.push(c.id);
  });
}

export function claimMission(m: Mission) {
  update((p) => { if (!p.missionsClaimed[m.id]) { p.missionsClaimed[m.id] = true; p.xp += m.xp; p.coins = (p.coins ?? 0) + Math.round(m.xp / 2); const a = (p.activity[todayKey()] ??= { games: 0, score: 0, sec: 0, xp: 0 }); a.xp += m.xp; } });
}

export function bestSession(d: PlayerData, key: string) {
  return d.sessions.filter((s) => modeKey(s) === key && s.moves.length > 0).sort((a, b) => b.score - a.score)[0];
}
