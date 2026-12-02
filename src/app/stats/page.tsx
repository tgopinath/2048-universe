'use client';
import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Clock, Trophy, Gamepad2, Flame, Layers, Target, Percent, Swords, Map as MapIcon, Share2, Download, Sparkles, TrendingUp } from 'lucide-react';
import { Button, Card, Chip, Empty, SectionTitle, Stat, cx, fmt, fmtDuration, useToast } from '@/components/ui';
import { Bars, Donut, Heatmap, Line } from '@/components/Charts';
import { usePlayer, type Session } from '@/lib/store';
import { ACHIEVEMENTS } from '@/lib/progression';
import { downloadBlob, encodeSnap, renderCard, snapshot } from '@/lib/share-card';
import { publicOrigin, share } from '@/lib/platform';
import { tileColor } from '@/components/Board';

const MODE_NAMES: Record<string, string> = { classic: 'Classic', time: 'Time Attack', level: 'Campaign', boss: 'Campaign', survival: 'Survival', daily: 'Daily', challenge: 'Challenge', ai: 'AI Rival', battle: 'Online', custom: 'Custom', tournament: 'Tournament' };
const MODE_COLORS = ['#00F5FF', '#9D4EDD', '#FF2E93', '#FFD700', '#39FF14', '#FF8A00', '#276BFF', '#C77DFF'];
const dayKey = (ts: number) => new Date(ts).toISOString().slice(0, 10);

export default function Stats() {
  const p = usePlayer();
  const toast = useToast();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const played = p.sessions.filter((s) => s.result !== 'quit');
  const t = p.totals;

  const daily = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 864e5), k = d.toISOString().slice(0, 10);
    return { label: d.toLocaleDateString('en', { weekday: 'narrow' }), value: p.activity[k]?.games ?? 0 };
  }), [p.activity]);
  const weekly = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const end = Date.now() - (7 - i) * 7 * 864e5, start = end - 7 * 864e5;
    const s = played.filter((x) => x.ts > start && x.ts <= end);
    return { label: `W${i + 1}`, value: s.length ? Math.round(s.reduce((a, x) => a + x.score, 0) / s.length) : 0 };
  }), [played]);
  const monthly = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (5 - i));
    const key = d.toISOString().slice(0, 7);
    const s = played.filter((x) => dayKey(x.ts).startsWith(key));
    return { label: d.toLocaleDateString('en', { month: 'short' }), value: s.length ? Math.max(...s.map((x) => x.score)) : 0 };
  }), [played]);
  const modeSplit = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of played) { const n = MODE_NAMES[s.mode] ?? s.mode; m[n] = (m[n] ?? 0) + 1; }
    return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, color: MODE_COLORS[i % MODE_COLORS.length] }));
  }, [played]);
  const tiles = useMemo(() => {
    const m: Record<number, number> = {};
    for (const s of played) m[s.maxTile] = (m[s.maxTile] ?? 0) + 1;
    return Object.entries(m).map(([k, v]) => ({ label: k, value: v, n: Number(k) })).sort((a, b) => a.n - b.n);
  }, [played]);
  const pbHistory = useMemo(() => {
    let best = 0; const out: { label: string; value: number }[] = [];
    for (const s of [...played].reverse()) if (s.score > best) { best = s.score; out.push({ label: new Date(s.ts).toLocaleDateString('en', { month: 'short', day: 'numeric' }), value: best }); }
    return out.slice(-12);
  }, [played]);
  const avg = played.length ? Math.round(played.reduce((a, s) => a + s.score, 0) / played.length) : 0;
  const mp = played.filter((s) => s.mode === 'battle');
  const heat = Object.fromEntries(Object.entries(p.activity).map(([k, v]) => [k, v.games]));

  const shareDash = async () => {
    const url = `${publicOrigin()}/u/?d=${encodeSnap(snapshot(p))}`;
    const r = await share(`My 2048 Universe stats — best ${fmt(t.bestScore)}, tile ${t.bestTile}.`, url);
    if (r === 'copied') toast({ title: 'Public stats link copied', tone: 'green' });
  };
  const card = async () => {
    const b = await renderCard('Player stats', [['Best score', fmt(t.bestScore)], ['Best tile', String(t.bestTile || '—')], ['Games', fmt(t.games)], ['Win rate', `${t.games ? Math.round((t.wins / t.games) * 100) : 0}%`], ['Merges', fmt(t.merges)], ['Playtime', fmtDuration(t.playSec)], ['Levels', `${Object.keys(p.levels).length}/100`], ['Best streak', String(t.bestStreak)]], p.profile.name);
    if (b) downloadBlob(b, '2048-universe-stats.png');
  };

  if (!mounted) return <div className="h-[60vh]" />;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display font-black text-2xl tracking-wider">ANALYTICS</h1><p className="text-sub text-sm mt-1">Every number here comes from games you actually played on this device{p.sessions.length >= 300 ? ' (last 300 games kept for charts; totals are lifetime)' : ''}.</p></div>
        <div className="flex gap-2"><Button variant="ghost" icon={Share2} onClick={shareDash}>Public link</Button><Button icon={Download} onClick={card}>Share card</Button></div>
      </div>

      {played.length === 0 ? <Card><Empty icon={BarChart3} title="No data yet" body="Play a few games and your performance charts will build themselves." action={<Button href="/game/?m=classic">Play classic</Button>} /></Card> : <>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <Stat label="Total games" value={fmt(t.games)} icon={Gamepad2} />
          <Stat label="Playtime" value={fmtDuration(t.playSec)} icon={Clock} />
          <Stat label="Highest score" value={fmt(t.bestScore)} icon={Trophy} color="#FFD700" />
          <Stat label="Average score" value={fmt(avg)} icon={TrendingUp} color="#9D4EDD" />
          <Stat label="Highest tile" value={String(t.bestTile || '—')} icon={Layers} color="#FF2E93" />
          <Stat label="Total merges" value={fmt(t.merges)} icon={Sparkles} color="#39FF14" />
          <Stat label="Wins" value={fmt(t.wins)} icon={Target} color="#39FF14" />
          <Stat label="Losses" value={fmt(t.losses)} icon={Target} color="#FF2E93" />
          <Stat label="Win rate" value={`${t.games ? Math.round((t.wins / t.games) * 100) : 0}%`} icon={Percent} />
          <Stat label="Win streak" value={String(t.streak)} sub={`Best ${t.bestStreak}`} icon={Flame} color="#FF8A00" />
          <Stat label="Levels done" value={`${Object.keys(p.levels).length}`} sub="of 100" icon={MapIcon} color="#9D4EDD" />
          <Stat label="Online record" value={`${mp.filter((s) => s.result === 'won').length}–${mp.filter((s) => s.result !== 'won').length}`} icon={Swords} color="#FF2E93" />
        </div>

        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-4 lg:col-span-2"><SectionTitle kicker="Last 14 days">Daily activity</SectionTitle><Bars data={daily} /></Card>
          <Card className="p-4"><SectionTitle kicker="Games">Win / loss</SectionTitle><Donut parts={[{ label: 'Wins', value: t.wins, color: '#39FF14' }, { label: 'Losses', value: t.losses, color: '#FF2E93' }]} center={<div><div className="font-hud font-bold text-2xl">{t.games ? Math.round((t.wins / t.games) * 100) : 0}%</div><div className="text-[10px] text-mute">WIN</div></div>} /></Card>
          <Card className="p-4"><SectionTitle kicker="Average per week">Weekly score</SectionTitle><Line data={weekly} color="#00F5FF" /></Card>
          <Card className="p-4"><SectionTitle kicker="Best per month">Monthly performance</SectionTitle><Bars data={monthly} color="#9D4EDD" /></Card>
          <Card className="p-4"><SectionTitle kicker="Games played">Mode comparison</SectionTitle><Donut parts={modeSplit.slice(0, 6)} /></Card>
          <Card className="p-4 lg:col-span-2"><SectionTitle kicker="Best tile per game">Tile distribution</SectionTitle>
            <div className="flex items-end gap-2 h-36">{tiles.map((x) => { const max = Math.max(...tiles.map((y) => y.value)); return (
              <div key={x.label} className="flex-1 flex flex-col items-center justify-end h-full gap-1"><span className="text-[10px] font-hud text-sub">{x.value}</span><div className="w-full rounded-t-md" style={{ height: `${(x.value / max) * 100}%`, background: tileColor(x.n), boxShadow: `0 0 12px -2px ${tileColor(x.n)}` }} /><span className="text-[10px] font-hud text-mute">{x.label}</span></div>
            ); })}</div>
          </Card>
          <Card className="p-4"><SectionTitle kicker="Each new record">Personal best history</SectionTitle><Line data={pbHistory} color="#FFD700" /></Card>
        </div>
        <Card className="p-4"><SectionTitle kicker="Last 18 weeks">Activity heatmap</SectionTitle><Heatmap days={heat} /></Card>
        <Wrapped sessions={played} />
      </>}
    </div>
  );
}

function Wrapped({ sessions }: { sessions: Session[] }) {
  const p = usePlayer();
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('week');
  const span = { week: 7, month: 30, year: 365 }[period] * 864e5;
  const s = sessions.filter((x) => x.ts > Date.now() - span);
  const best = s.reduce<Session | null>((a, x) => (!a || x.score > a.score ? x : a), null);
  const modes: Record<string, number> = {};
  s.forEach((x) => { const k = MODE_NAMES[x.mode] ?? x.mode; modes[k] = (modes[k] ?? 0) + 1; });
  const fav = Object.entries(modes).sort((a, b) => b[1] - a[1])[0];
  const tierRank = { neon: 4, gold: 3, silver: 2, bronze: 1 };
  const ach = ACHIEVEMENTS.filter((a) => p.achievements[a.id] && p.achievements[a.id] > Date.now() - span).sort((a, b) => tierRank[b.tier] - tierRank[a.tier])[0];
  const merges = s.reduce((a, x) => a + x.merges, 0);
  const lines: [string, string][] = [['Games', fmt(s.length)], ['Merges', fmt(merges)], ['Best score', best ? fmt(best.score) : '—'], ['Best tile', best ? String(Math.max(...s.map((x) => x.maxTile))) : '—'], ['Most played', fav?.[0] ?? '—'], ['Playtime', fmtDuration(s.reduce((a, x) => a + x.durationSec, 0))], ['Top achievement', ach?.name ?? '—'], ['Wins', fmt(s.filter((x) => x.result === 'won').length)]];
  const title = `2048 Wrapped · ${period === 'week' ? 'This week' : period === 'month' ? 'This month' : 'This year'}`;
  return (
    <section className="relative overflow-hidden rounded-3xl glass glass-hi p-5 sm:p-6" style={{ background: 'linear-gradient(135deg, rgba(0,245,255,.1), rgba(157,78,221,.14) 50%, rgba(255,46,147,.12))' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><div className="text-[11px] font-hud font-bold tracking-[0.3em] text-mute">YOUR REPORT</div><h2 className="font-display font-black text-xl tracking-wider grad-text">2048 WRAPPED</h2></div>
        <div className="flex gap-1 glass rounded-xl p-1">{(['week', 'month', 'year'] as const).map((k) => <button key={k} onClick={() => setPeriod(k)} className={cx('h-9 px-3 rounded-lg text-sm font-semibold capitalize', period === k ? 'bg-[color:var(--accent)]/15 text-[color:var(--accent)]' : 'text-sub')}>{k}</button>)}</div>
      </div>
      {s.length === 0 ? <p className="text-sm text-sub mt-4">No games in this period yet.</p> : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          {lines.map(([k, v]) => <div key={k} className="glass rounded-2xl p-3"><div className="text-[10px] font-hud font-bold tracking-[0.2em] text-mute uppercase">{k}</div><div className="font-hud font-bold text-xl mt-0.5 truncate">{v}</div></div>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4">
        <Button icon={Download} disabled={!s.length} onClick={async () => { const b = await renderCard(title, lines, p.profile.name); if (b) downloadBlob(b, `2048-wrapped-${period}.png`); }}>Save Wrapped card</Button>
        <Chip color="#A5A5C7">Overall rank: {p.totals.bestScore ? 'see Leaderboards' : '—'}</Chip>
      </div>
    </section>
  );
}
