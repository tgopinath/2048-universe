// Tournament calendar. The schedule itself is deterministic (same for everyone);
// entries, brackets and results live on the backend.
import { hashSeed } from '@/engine';

export interface TournamentSlot {
  id: string; name: string; kind: 'daily' | 'weekly' | 'monthly' | 'knockout' | 'group';
  format: string; startsAt: Date; endsAt: Date; seed: number; live: boolean; when: string; rules: string; reward: string;
}

function rel(d: Date) {
  const diff = +d - Date.now();
  const h = Math.round(Math.abs(diff) / 36e5);
  if (Math.abs(diff) < 36e5) return diff > 0 ? `in ${Math.max(1, Math.round(diff / 6e4))} min` : 'now';
  return diff > 0 ? (h < 48 ? `in ${h}h` : `in ${Math.round(h / 24)} days`) : `${h}h ago`;
}

export function upcomingTournaments(now = new Date()): TournamentSlot[] {
  const out: TournamentSlot[] = [];
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const mk = (id: string, name: string, kind: TournamentSlot['kind'], format: string, start: Date, hours: number, rules: string, reward: string): TournamentSlot => {
    const end = new Date(+start + hours * 36e5);
    const live = +now >= +start && +now < +end;
    return { id, name, kind, format, startsAt: start, endsAt: end, seed: hashSeed(id), live, when: live ? `Live · ends ${rel(end)}` : rel(start), rules, reward };
  };
  for (let i = 0; i < 2; i++) {
    const s = new Date(+day + i * 864e5 + 18 * 36e5);
    if (+s + 2 * 36e5 > +now) out.push(mk(`daily-${s.toISOString().slice(0, 10)}`, 'Neon Nightly', 'daily', 'Best of 3', s, 2, 'Classic seed, best of 3 attempts within the window.', '300 XP · Nightly badge'));
  }
  const dow = now.getUTCDay();
  const sat = new Date(+day + ((6 - dow + 7) % 7) * 864e5 + 15 * 36e5);
  out.push(mk(`knockout-${sat.toISOString().slice(0, 10)}`, 'Saturday Knockout', 'knockout', '1v1 bracket', sat, 3, '32-player single elimination, 2-minute same-seed duels.', '1,500 XP · Gold frame'));
  const sun = new Date(+day + ((7 - dow) % 7) * 864e5);
  out.push(mk(`weekly-${sun.toISOString().slice(0, 10)}`, 'Weekly Grid Cup', 'weekly', 'Points', sun, 24, 'Points across Time Attack 60s, Survival and Daily twist.', '1,000 XP · Weekly champion'));
  const wed = new Date(+day + ((3 - dow + 7) % 7) * 864e5 + 17 * 36e5);
  out.push(mk(`group-${wed.toISOString().slice(0, 10)}`, 'Clan Group Stage', 'group', 'Groups of 4', wed, 4, 'Clans in groups of 4; top 2 advance to Sunday finals.', 'Clan XP · banner'));
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  out.push(mk(`monthly-${first.toISOString().slice(0, 7)}`, 'Monthly Singularity', 'monthly', 'Leaderboard', first, 72, 'Boss board seed, unlimited attempts, highest validated score.', '3,000 XP · Prism title'));
  return out.sort((a, b) => Number(b.live) - Number(a.live) || +a.startsAt - +b.startsAt);
}
