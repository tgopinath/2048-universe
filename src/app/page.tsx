'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Play, Map as MapIcon, Flame, Trophy, Target, Crown, Medal, Zap, CheckCircle2, Users, Clock, Gamepad2, Globe, ChevronRight, Gift } from 'lucide-react';
import { Avatar, Button, Card, Chip, Empty, Progress, SectionTitle, Stat, fmt, timeAgo, cx, myPhoto } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { MODES } from '@/lib/catalog';
import { ACHIEVEMENTS, dailyMissions, todaysSessions, claimMission, levelFromXp, rankTitle, seasonInfo } from '@/lib/progression';
import { DAILY_ATTEMPTS, todayKey, dailyConfig, levelWorld } from '@/engine';
import { backendEnabled, sb } from '@/lib/backend';
import { upcomingTournaments } from '@/lib/tournaments';
import { useToast } from '@/components/ui';

export default function Home() {
  const p = usePlayer();
  const toast = useToast();
  const [mounted, setMounted] = useState(false);
  const [globalRank, setGlobalRank] = useState<number | null>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const c = sb();
    if (!c) return;
    c.rpc('my_global_rank').then(({ data }) => typeof data === 'number' && setGlobalRank(data));
  }, []);

  const lvl = levelFromXp(p.xp);
  const nextLevel = Math.min(100, Math.max(0, ...Object.keys(p.levels).map(Number)) + 1);
  const world = levelWorld(nextLevel);
  const missions = dailyMissions();
  const today = todaysSessions(p);
  const attempts = p.daily.attempts[todayKey()] ?? 0;
  const daily = dailyConfig();
  const recentAch = Object.entries(p.achievements).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, ts]) => ({ a: ACHIEVEMENTS.find((x) => x.id === id)!, ts })).filter((x) => x.a);
  const season = seasonInfo(p);
  const tournaments = upcomingTournaments().slice(0, 3);
  const recent = p.sessions.filter((s) => s.result !== 'quit').slice(0, 5);

  if (!mounted) return <div className="h-[60vh]" />;

  return (
    <div className="grid gap-5 lg:gap-6">
      {/* hero */}
      <section className="relative overflow-hidden rounded-3xl glass glass-hi p-5 sm:p-7 scanlines">
        <div className="absolute -right-10 -top-10 w-72 h-72 rounded-full blur-3xl opacity-40" style={{ background: 'radial-gradient(circle,#9D4EDD,transparent 70%)' }} />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-floor opacity-60 pointer-events-none" />
        <HeroTiles />
        <div className="relative max-w-xl">
          <div className="text-[11px] font-hud font-bold tracking-[0.3em] text-mute uppercase">Welcome back</div>
          <h1 className="font-display font-black text-2xl sm:text-4xl tracking-wide mt-1 flex items-center gap-3">
            <Avatar id={p.profile.avatar} frame={p.profile.frame} photo={myPhoto(p.profile)} size={44} className="sm:hidden" />{p.profile.name}
          </h1>
          <p className="text-sub mt-1.5 text-sm sm:text-base">{rankTitle(lvl.level)}-class · Level {lvl.level} · {fmt(p.xp)} XP total</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Chip color="#FFD700"><Globe className="w-3 h-3" />{globalRank ? `Global #${fmt(globalRank)}` : backendEnabled() ? 'Unranked' : 'Offline · local'}</Chip>
            <Chip color="#FF8A00"><Flame className="w-3 h-3" />{p.totals.streak} win streak</Chip>
            <Chip color="#39FF14"><Zap className="w-3 h-3" />{p.login.streak}-day login</Chip>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-5 max-w-md">
            <Button href="/game/?m=classic" icon={Play} size="lg" className="w-full !px-3">Quick play</Button>
            <Button href={`/game/?m=level&l=${nextLevel}`} icon={MapIcon} size="lg" variant="ghost" className="w-full !px-3" title={`Level ${nextLevel} · ${world.name}`}>Level {nextLevel}<span className="hidden sm:inline"> · {world.name}</span></Button>
          </div>
        </div>
      </section>

      {/* quick stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Best score" value={fmt(p.totals.bestScore)} icon={Trophy} color="#FFD700" sub={`Best tile ${p.totals.bestTile || '—'}`} />
        <Stat label="Games" value={fmt(p.totals.games)} icon={Gamepad2} sub={`${p.totals.wins} wins`} />
        <Stat label="Campaign" value={`${Object.keys(p.levels).length}/100`} icon={MapIcon} color="#9D4EDD" sub={`${Object.values(p.levels).reduce((a, l) => a + l.stars, 0)} stars`} />
        <Stat label={season.name} value={`Tier ${season.tier}`} icon={Crown} color="#FF2E93" sub={`${season.daysLeft} days left`} />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 grid gap-5">
          {/* modes */}
          <section>
            <SectionTitle kicker="Choose your arena" action={<Link href="/play/" className="text-xs text-[color:var(--accent)] font-semibold">All modes</Link>}>Game modes</SectionTitle>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {MODES.map((m) => (
                <Card key={m.id} href={m.href} className="p-3.5 overflow-hidden group">
                  <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full blur-2xl opacity-30 group-hover:opacity-60 transition" style={{ background: m.color }} />
                  <div className="w-10 h-10 rounded-xl grid place-items-center" style={{ background: `color-mix(in srgb, ${m.color} 15%, transparent)`, color: m.color, boxShadow: `0 0 18px -6px ${m.color}` }}><m.icon className="w-5 h-5" /></div>
                  <div className="font-display font-bold text-[13px] tracking-wide mt-3">{m.name}</div>
                  <div className="text-[11px] text-mute font-hud font-semibold tracking-wider uppercase mt-0.5">{m.tag}</div>
                </Card>
              ))}
            </div>
          </section>

          {/* daily challenge */}
          <Card hi className="p-4 sm:p-5 overflow-hidden">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl grid place-items-center bg-gold/15 text-gold shrink-0" style={{ boxShadow: '0 0 24px -6px #FFD700' }}><Target className="w-7 h-7" /></div>
              <div className="flex-1 min-w-0">
                <div className="text-[11px] font-hud font-bold tracking-[0.25em] text-gold uppercase">Daily challenge · {todayKey()}</div>
                <div className="font-display font-bold tracking-wide truncate">{daily.title.replace('Daily · ', '')}</div>
                <div className="text-xs text-sub">Same board for every player today · {Math.max(0, DAILY_ATTEMPTS - attempts)} of {DAILY_ATTEMPTS} attempts left · streak {p.daily.streak}</div>
              </div>
              <Button href="/game/?m=daily" disabled={attempts >= DAILY_ATTEMPTS} className="shrink-0">{attempts >= DAILY_ATTEMPTS ? 'Done' : 'Play'}</Button>
            </div>
          </Card>

          {/* recent matches */}
          <section>
            <SectionTitle kicker="History" action={<Link href="/stats/" className="text-xs text-[color:var(--accent)] font-semibold">Analytics</Link>}>Recent games</SectionTitle>
            <Card className="divide-y divide-white/5">
              {recent.length === 0 ? <Empty icon={Gamepad2} title="No games yet" body="Your games, scores and replays will appear here." action={<Button href="/game/?m=classic" icon={Play}>Play classic</Button>} /> : recent.map((s) => (
                <Link key={s.id} href={`/replay/?id=${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03]">
                  <span className={cx('w-2 h-2 rounded-full shrink-0', s.result === 'won' ? 'bg-green shadow-[0_0_8px_#39FF14]' : 'bg-pink')} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{s.title}</div>
                    <div className="text-xs text-mute">{timeAgo(s.ts)} · tile {s.maxTile}{s.opponent ? ` · vs ${s.opponent.name} ${fmt(s.opponent.score)}` : ''}</div>
                  </div>
                  <div className="font-hud font-bold text-lg tabular-nums">{fmt(s.score)}</div>
                  <ChevronRight className="w-4 h-4 text-mute" />
                </Link>
              ))}
            </Card>
          </section>
        </div>

        <div className="grid gap-5 content-start">
          {/* missions */}
          <section>
            <SectionTitle kicker="Resets at 00:00 UTC">Daily missions</SectionTitle>
            <Card className="p-4 grid gap-3.5">
              {missions.map((m) => {
                const v = Math.min(m.target, m.progress(today));
                const done = v >= m.target, claimed = p.missionsClaimed[m.id];
                return (
                  <div key={m.id} className={cx(done && !claimed && 'mission-ready -mx-2 px-2 py-2 rounded-xl')}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className={cx('font-medium', claimed && 'text-mute line-through')}>{m.label}</span>
                      {claimed ? <CheckCircle2 className="w-4 h-4 text-green" /> : done
                        ? <button onClick={() => { claimMission(m); toast({ title: `+${m.xp} XP`, body: m.label, tone: 'green' }); }} className="claim-btn relative shrink-0 h-9 pl-2.5 pr-3.5 rounded-full inline-flex items-center gap-1.5 !text-[13px] font-extrabold active:scale-95 transition-transform">
                            <span className="claim-ring" aria-hidden /><Gift className="w-4 h-4 relative" strokeWidth={2.4} /><span className="relative">Claim +{m.xp} XP</span>
                          </button>
                        : <span className="text-xs text-mute font-hud tabular-nums">{fmt(v)}/{fmt(m.target)} · {m.xp}XP</span>}
                    </div>
                    <Progress value={v / m.target} className="mt-1.5 h-1.5" color={done ? 'linear-gradient(90deg,#ffd54a,#ff8a00)' : undefined} />
                  </div>
                );
              })}
            </Card>
          </section>

          {/* tournaments */}
          <section>
            <SectionTitle kicker="Schedule" action={<Link href="/tournaments/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Upcoming tournaments</SectionTitle>
            <Card className="divide-y divide-white/5">
              {tournaments.map((t) => (
                <Link key={t.id} href="/tournaments/" className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.03]">
                  <div className="w-9 h-9 rounded-xl grid place-items-center bg-purple/15 text-[#C77DFF]"><Crown className="w-4 h-4" /></div>
                  <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{t.name}</div><div className="text-xs text-mute flex items-center gap-1"><Clock className="w-3 h-3" />{t.when}</div></div>
                  <Chip color={t.live ? '#39FF14' : '#A5A5C7'}>{t.live ? 'Live' : t.format}</Chip>
                </Link>
              ))}
            </Card>
          </section>

          {/* friends */}
          <section>
            <SectionTitle kicker="Social">Friend leaderboard</SectionTitle>
            <Card className="p-1"><FriendBoard /></Card>
          </section>

          {/* achievements */}
          <section>
            <SectionTitle kicker={`${Object.keys(p.achievements).length}/${ACHIEVEMENTS.length} unlocked`} action={<Link href="/achievements/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Recent achievements</SectionTitle>
            <Card className="p-4">
              {recentAch.length === 0 ? <p className="text-sm text-sub">Merge your first tiles to unlock achievements.</p> : (
                <div className="grid gap-2.5">{recentAch.map(({ a, ts }) => (
                  <div key={a.id} className="flex items-center gap-3"><Medal className="w-5 h-5 text-gold shrink-0" /><div className="min-w-0 flex-1"><div className="text-sm font-semibold truncate">{a.name}</div><div className="text-xs text-mute truncate">{a.desc}</div></div><span className="text-[11px] text-mute">{timeAgo(ts)}</span></div>
                ))}</div>
              )}
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}

function FriendBoard() {
  const [rows, setRows] = useState<{ username: string; avatar: number; score: number; online: boolean }[] | null>(null);
  useEffect(() => {
    const c = sb();
    if (!c) { setRows([]); return; }
    c.rpc('friend_leaderboard').then(({ data }) => setRows((data ?? []) as never));
  }, []);
  if (rows === null) return <div className="p-4 text-sm text-mute">Loading…</div>;
  if (!rows.length) return <Empty icon={Users} title={backendEnabled() ? 'No friends yet' : 'Friends need an account'} body={backendEnabled() ? 'Add friends to compare scores here.' : 'Friend lists sync through the online backend. You can still challenge anyone with a link.'} action={<Button href="/challenge/" variant="outline" size="sm">Send a challenge link</Button>} />;
  return (
    <ul>{rows.slice(0, 5).map((r, i) => (
      <li key={i} className="flex items-center gap-3 px-3 py-2.5"><span className="w-5 text-center font-hud font-bold text-mute">{i + 1}</span><Avatar id={r.avatar} size={32} online={r.online} /><span className="flex-1 text-sm font-semibold truncate">{r.username}</span><span className="font-hud font-bold">{fmt(r.score)}</span></li>
    ))}</ul>
  );
}

function HeroTiles() {
  const tiles = [[2048, 't-2048'], [1024, 't-1024'], [512, 't-512'], [256, 't-256'], [128, 't-128'], [64, 't-64']] as const;
  return (
    <div className="hidden md:grid absolute right-8 top-1/2 -translate-y-1/2 grid-cols-3 gap-2.5 rotate-[-8deg] opacity-95 pointer-events-none" aria-hidden>
      {tiles.map(([v, c], i) => (
        <div key={v} className={cx('tile !static w-[84px] h-[84px] text-[26px] glow-pulse', c)} style={{ animationDelay: `${i * 0.3}s`, fontSize: v > 999 ? 24 : 30 }}><div className="tile-inner">{v}</div></div>
      ))}
    </div>
  );
}
