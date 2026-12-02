'use client';
import { useCallback, useEffect, useState } from 'react';
import { Shield, Users, Activity, Gamepad2, Swords, Clock, Percent, Crown, Megaphone, AlertTriangle, Search, Ban, Check, Sliders, Gift, Target, RefreshCw } from 'lucide-react';
import { Button, Card, Chip, Empty, SectionTitle, Stat, cx, fmt, fmtDuration, timeAgo, useToast } from '@/components/ui';
import { Bars, Donut } from '@/components/Charts';
import { OnlineGate } from '@/components/Auth';
import { sb } from '@/lib/backend';

interface Metrics { users: number; dau: number; mau: number; games: number; matches: number; avg_session_sec: number; completion_rate: number; tournament_players: number; retention_d7: number; popular_modes: { mode: string; n: number }[]; daily_games: { day: string; n: number }[]; open_reports: number }
const COLORS = ['#00F5FF', '#9D4EDD', '#FF2E93', '#FFD700', '#39FF14', '#FF8A00', '#276BFF', '#C77DFF'];
const TABS = ['Overview', 'Users', 'Reports', 'Content'] as const;

export default function Admin() {
  return (
    <div className="grid gap-6">
      <div><h1 className="font-display font-black text-2xl tracking-wider flex items-center gap-2"><Shield className="w-6 h-6 text-pink" />ADMIN CONSOLE</h1><p className="text-sub text-sm mt-1">Live numbers from the production database. Admin role required.</p></div>
      <OnlineGate feature="The admin console"><Console /></OnlineGate>
    </div>
  );
}

function Console() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');
  const [m, setM] = useState<Metrics | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => { sb()!.rpc('admin_metrics').then(({ data, error }) => { if (error) setErr(error.message); else setM(data as Metrics); }); }, []);
  useEffect(() => { load(); }, [load]);
  if (err) return <Card><Empty icon={Shield} title="Admins only" body={`Your account does not have the admin role (${err}). Set users.role = 'admin' for your account in the database.`} /></Card>;
  if (!m) return <Card className="p-5 text-sm text-sub">Loading metrics…</Card>;
  return (
    <div className="grid gap-5">
      <div className="flex gap-1 glass rounded-xl p-1 w-fit">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={cx('h-9 px-4 rounded-lg text-sm font-semibold', tab === t ? 'bg-pink/15 text-pink' : 'text-sub')}>{t}{t === 'Reports' && m.open_reports ? ` (${m.open_reports})` : ''}</button>)}</div>
      {tab === 'Overview' && <>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Stat label="Registered" value={fmt(m.users)} icon={Users} />
          <Stat label="Daily active" value={fmt(m.dau)} icon={Activity} color="#39FF14" />
          <Stat label="Monthly active" value={fmt(m.mau)} icon={Activity} color="#9D4EDD" />
          <Stat label="Total games" value={fmt(m.games)} icon={Gamepad2} />
          <Stat label="MP matches" value={fmt(m.matches)} icon={Swords} color="#FF2E93" />
          <Stat label="Avg session" value={fmtDuration(m.avg_session_sec)} icon={Clock} />
          <Stat label="D7 retention" value={`${m.retention_d7}%`} icon={Percent} color="#FFD700" />
          <Stat label="Tournament players" value={fmt(m.tournament_players)} icon={Crown} color="#C77DFF" />
          <Stat label="Match completion" value={`${m.completion_rate}%`} icon={Check} color="#39FF14" />
          <Stat label="Open reports" value={fmt(m.open_reports)} icon={AlertTriangle} color="#FF8A00" />
        </div>
        <div className="grid lg:grid-cols-3 gap-4">
          <Card className="p-4 lg:col-span-2"><SectionTitle kicker="Last 14 days">Games per day</SectionTitle><Bars data={m.daily_games.map((d) => ({ label: d.day.slice(8), value: d.n }))} color="#FF2E93" /></Card>
          <Card className="p-4"><SectionTitle kicker="Last 30 days">Popular modes</SectionTitle><Donut parts={m.popular_modes.map((x, i) => ({ label: x.mode, value: x.n, color: COLORS[i % COLORS.length] }))} /></Card>
        </div>
        <Button variant="ghost" icon={RefreshCw} onClick={load} className="w-fit">Refresh</Button>
      </>}
      {tab === 'Users' && <UsersTab />}
      {tab === 'Reports' && <ReportsTab />}
      {tab === 'Content' && <ContentTab />}
    </div>
  );
}

function UsersTab() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<{ id: string; username: string; player_code: string; xp: number; rating: number; created_at: string; users: { role: string; last_seen: string } }[]>([]);
  useEffect(() => {
    const t = setTimeout(() => {
      let req = sb()!.from('player_profiles').select('id, username, player_code, xp, rating, created_at, users(role, last_seen)').order('created_at', { ascending: false }).limit(50);
      if (q.trim()) req = req.or(`username.ilike.%${q.trim()}%,player_code.eq.${q.trim().toUpperCase()}`);
      req.then(({ data }) => setRows((data ?? []) as never));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const setRole = async (id: string, role: string) => {
    const { error } = await sb()!.from('users').update({ role }).eq('id', id);
    toast(error ? { title: error.message, tone: 'pink' } : { title: `Role set to ${role}`, tone: 'green' });
    setRows((r) => r.map((x) => (x.id === id ? { ...x, users: { ...x.users, role } } : x)));
  };
  return (
    <div className="grid gap-3">
      <label className="flex items-center gap-2 h-11 glass rounded-xl px-3 max-w-md"><Search className="w-4 h-4 text-mute" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Username or player code" className="bg-transparent outline-none flex-1" /></label>
      <Card className="divide-y divide-white/5 overflow-x-auto">
        {rows.length === 0 ? <Empty icon={Users} title="No users" body="Nobody matches." /> : rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-4 py-2.5 min-w-[560px]">
            <span className="flex-1 text-sm font-semibold truncate">{r.username} <span className="text-mute font-hud text-xs">#{r.player_code}</span></span>
            <span className="text-xs text-mute w-28">seen {r.users?.last_seen ? timeAgo(Date.parse(r.users.last_seen)) : '—'}</span>
            <span className="text-xs font-hud w-20">R{r.rating} · {fmt(r.xp)}xp</span>
            <Chip color={r.users?.role === 'banned' ? '#FF2E93' : r.users?.role === 'admin' ? '#FFD700' : '#A5A5C7'}>{r.users?.role}</Chip>
            {r.users?.role === 'banned' ? <Button size="sm" variant="ghost" onClick={() => setRole(r.id, 'player')}>Unban</Button> : <Button size="sm" variant="danger" icon={Ban} onClick={() => setRole(r.id, 'banned')}>Ban</Button>}
          </div>
        ))}
      </Card>
    </div>
  );
}

function ReportsTab() {
  const [rows, setRows] = useState<{ id: string; kind: string; detail: unknown; created_at: string; resolved: boolean; player_profiles: { username: string } | null }[] | null>(null);
  const load = useCallback(() => { sb()!.from('reports').select('id, kind, detail, created_at, resolved, player_profiles:player_id(username)').order('created_at', { ascending: false }).limit(50).then(({ data }) => setRows((data ?? []) as never)); }, []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <Card className="p-5 text-sm text-sub">Loading…</Card>;
  if (!rows.length) return <Card><Empty icon={AlertTriangle} title="No suspicious activity" body="Rejected replays, impossible speeds, duplicate submissions and daily-attempt abuse are logged here automatically." /></Card>;
  return <Card className="divide-y divide-white/5">{rows.map((r) => (
    <div key={r.id} className={cx('flex items-start gap-3 px-4 py-3', r.resolved && 'opacity-50')}>
      <AlertTriangle className="w-4 h-4 text-orange mt-0.5" />
      <div className="flex-1 min-w-0"><div className="text-sm font-semibold">{r.kind} · {r.player_profiles?.username ?? 'unknown'}</div><code className="text-[11px] text-mute break-all">{JSON.stringify(r.detail)}</code></div>
      <span className="text-[11px] text-mute shrink-0">{timeAgo(Date.parse(r.created_at))}</span>
      {!r.resolved && <Button size="sm" variant="ghost" onClick={async () => { await sb()!.from('reports').update({ resolved: true }).eq('id', r.id); load(); }}>Resolve</Button>}
    </div>
  ))}</Card>;
}

function ContentTab() {
  const toast = useToast();
  const [title, setTitle] = useState(''); const [body, setBody] = useState('');
  const [modes, setModes] = useState<{ id: string; name: string; enabled: boolean; ranked: boolean }[]>([]);
  useEffect(() => { sb()!.from('game_modes').select('id, name, enabled, ranked').order('id').then(({ data }) => setModes((data ?? []) as never)); }, []);
  const announce = async () => {
    const { error } = await sb()!.from('announcements').insert({ title, body });
    toast(error ? { title: error.message, tone: 'pink' } : { title: 'Announcement published', tone: 'green' });
    if (!error) { setTitle(''); setBody(''); }
  };
  const toggle = async (id: string, enabled: boolean) => {
    await sb()!.from('game_modes').update({ enabled }).eq('id', id);
    setModes((m) => m.map((x) => (x.id === id ? { ...x, enabled } : x)));
  };
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card className="p-4 grid gap-3">
        <SectionTitle kicker="Broadcast"><span className="flex items-center gap-2"><Megaphone className="w-4 h-4" />Announcement</span></SectionTitle>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-11 rounded-xl bg-white/5 border border-white/10 px-3 outline-none" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message" rows={3} className="rounded-xl bg-white/5 border border-white/10 p-3 outline-none" />
        <Button onClick={announce} disabled={!title || !body} className="w-fit">Publish</Button>
      </Card>
      <Card className="p-4">
        <SectionTitle kicker="Modes"><span className="flex items-center gap-2"><Sliders className="w-4 h-4" />Game modes</span></SectionTitle>
        <div className="grid gap-1.5">{modes.map((m) => (
          <label key={m.id} className="flex items-center justify-between h-10 px-2 rounded-lg hover:bg-white/5"><span className="text-sm">{m.name} {m.ranked && <Chip color="#FFD700" className="ml-1">ranked</Chip>}</span><input type="checkbox" checked={m.enabled} onChange={(e) => toggle(m.id, e.target.checked)} className="w-5 h-5" /></label>
        ))}</div>
      </Card>
      <Card className="p-4 lg:col-span-2 text-sm text-sub grid gap-2">
        <div className="flex items-center gap-2 font-semibold text-white"><Target className="w-4 h-4" />Difficulty, missions, rewards, tournaments</div>
        <p>Level difficulty overrides live in <code>campaign_levels.overrides</code>, missions in <code>daily_missions</code>, rewards in <code>rewards</code>, tournaments in <code>tournaments</code>. All are editable by admins under row-level security; edit them from the Supabase table editor or extend this console. <Gift className="w-3.5 h-3.5 inline" /></p>
      </Card>
    </div>
  );
}
