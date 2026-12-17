'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Play, Map as MapIcon, Flame, Trophy, Target, Crown, Medal, Zap, CheckCircle2, Users, Clock, Gamepad2, Globe, ChevronRight, Gift } from 'lucide-react';
import { Avatar, Button, Card, Chip, Empty, Progress, Rail, SectionTitle, Stat, fmt, timeAgo, cx, myPhoto } from '@/components/ui';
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

  const [more, setMore] = useState(false);
  if (!mounted) return <div className="h-[60vh]" />;

  const claimable = missions.filter((m) => Math.min(m.target, m.progress(today)) >= m.target && !p.missionsClaimed[m.id]);
  const missionList = (list: typeof missions) => (
    <Card className="p-4 grid gap-3.5">
      {list.map((m) => {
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
                : <span className="text-xs text-mute font-hud tabular-nums">{fmt(v)}/{fmt(m.target)}</span>}
            </div>
            <Progress value={v / m.target} className="mt-1.5 h-1.5" color={done ? 'linear-gradient(90deg,#ffd54a,#ff8a00)' : undefined} />
          </div>
        );
      })}
    </Card>
  );

  return (
    <div className="grid gap-6">
      {/* hero */}
      <section className="relative overflow-hidden rounded-3xl glass glass-hi p-5 sm:p-7">
        <HeroTiles />
        <div className="relative max-w-xl">
          <div className="flex items-center gap-3">
            <Avatar id={p.profile.avatar} frame={p.profile.frame} photo={myPhoto(p.profile)} size={52} />
            <div className="min-w-0">
              <h1 className="font-display font-black text-xl sm:text-3xl tracking-wide truncate">{p.profile.name}</h1>
              <div className="text-xs font-hud font-bold tracking-wider neon-text">LVL {lvl.level}</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-2 max-w-md">
            {[
              { k: 'Best', v: fmt(p.totals.bestScore) },
              { k: 'Tile', v: p.totals.bestTile ? String(p.totals.bestTile) : '—' },
              { k: 'Wins', v: fmt(p.totals.wins) },
              { k: 'Streak', v: String(p.totals.streak) },
            ].map((x) => (
              <div key={x.k} className="card-info rounded-xl px-2 py-2 text-center">
                <div className="font-hud font-bold text-base tabular-nums leading-tight truncate">{x.v}</div>
                <div className="text-[10px] font-hud font-bold tracking-[0.15em] uppercase text-mute">{x.k}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4 max-w-md">
            <Button href="/game/?m=classic" icon={Play} size="lg" className="w-full !px-3">Play</Button>
            <Button href={`/game/?m=level&l=${nextLevel}`} icon={MapIcon} size="lg" variant="ghost" className="w-full !px-3" title={`Level ${nextLevel} · ${world.name}`}>Level {nextLevel}</Button>
          </div>
        </div>
      </section>

      {claimable.length > 0 && <section><SectionTitle>Rewards ready</SectionTitle>{missionList(claimable)}</section>}

      {/* modes */}
      <section>
        <SectionTitle action={<Link href="/play/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Game modes</SectionTitle>
        <Rail>
          {MODES.map((m) => (
            <Card key={m.id} href={m.href} className="p-4 min-h-36">
              <div className="w-11 h-11 rounded-xl grid place-items-center" style={{ background: `color-mix(in srgb, ${m.color} 15%, transparent)`, color: m.color }}><m.icon className="w-5 h-5" /></div>
              <div className="font-display font-bold tracking-wide mt-4">{m.name}</div>
              <div className="text-[11px] font-hud font-bold tracking-widest uppercase mt-0.5" style={{ color: m.color }}>{m.tag}</div>
            </Card>
          ))}
        </Rail>
      </section>

      <button onClick={() => setMore((v) => !v)} className="justify-self-center inline-flex items-center gap-1.5 rounded-full px-4 h-10 !text-[14px] font-semibold text-sub hover:text-white bg-white/[0.05]">
        {more ? 'Show less' : 'Show more'}<ChevronRight className={cx('w-4 h-4 transition-transform', more ? '-rotate-90' : 'rotate-90')} />
      </button>

      {more && (
        <div className="grid gap-6">

          <section>
            <SectionTitle>Daily challenge</SectionTitle>
            <Card href={attempts >= DAILY_ATTEMPTS ? undefined : '/game/?m=daily'} className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl grid place-items-center bg-gold/15 text-gold shrink-0"><Target className="w-6 h-6" /></div>
              <div className="flex-1 min-w-0">
                <div className="font-display font-bold tracking-wide truncate">{daily.title.replace('Daily · ', '')}</div>
                <div className="text-xs text-mute font-hud tracking-wider">{Math.max(0, DAILY_ATTEMPTS - attempts)}/{DAILY_ATTEMPTS} TRIES LEFT</div>
              </div>
            </Card>
          </section>

          <section><SectionTitle>Daily missions</SectionTitle>{missionList(missions)}</section>

          <section>
            <SectionTitle action={<Link href="/stats/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Recent games</SectionTitle>
            {recent.length === 0 ? <Card><Empty icon={Gamepad2} title="No games yet" action={<Button href="/game/?m=classic" icon={Play}>Play</Button>} /></Card> : (
              <Rail>
                {recent.map((s) => (
                  <Card key={s.id} href={`/replay/?id=${s.id}`} className="p-4">
                    <div className="flex items-center gap-2"><span className={cx('w-2 h-2 rounded-full shrink-0', s.result === 'won' ? 'bg-green' : 'bg-pink')} /><span className="text-sm font-semibold truncate">{s.title}</span></div>
                    <div className="font-hud font-bold text-2xl tabular-nums mt-2">{fmt(s.score)}</div>
                    <div className="text-xs text-mute mt-0.5">{timeAgo(s.ts)} · tile {s.maxTile}</div>
                  </Card>
                ))}
              </Rail>
            )}
          </section>

          <section>
            <SectionTitle action={<Link href="/tournaments/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Tournaments</SectionTitle>
            <Rail>
              {tournaments.map((t) => (
                <Card key={t.id} href="/tournaments/" className="p-4">
                  <div className="w-10 h-10 rounded-xl grid place-items-center bg-purple/15 text-[#C77DFF]"><Crown className="w-5 h-5" /></div>
                  <div className="text-sm font-semibold truncate mt-3">{t.name}</div>
                  <div className="text-xs text-mute flex items-center gap-1 mt-0.5"><Clock className="w-3 h-3" />{t.when}</div>
                </Card>
              ))}
            </Rail>
          </section>

          <section><SectionTitle>Friends</SectionTitle><Card className="p-1"><FriendBoard /></Card></section>

          <section>
            <SectionTitle action={<Link href="/achievements/" className="text-xs text-[color:var(--accent)] font-semibold">All</Link>}>Achievements</SectionTitle>
            {recentAch.length === 0 ? <Card className="p-4 text-sm text-mute">—</Card> : (
              <Rail>
                {recentAch.map(({ a, ts }) => (
                  <Card key={a.id} className="p-4"><Medal className="w-6 h-6 text-gold" /><div className="text-sm font-semibold truncate mt-2">{a.name}</div><div className="text-[11px] text-mute mt-0.5">{timeAgo(ts)}</div></Card>
                ))}
              </Rail>
            )}
          </section>
        </div>
      )}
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
