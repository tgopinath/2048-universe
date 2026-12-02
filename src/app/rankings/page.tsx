'use client';
import { useEffect, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, Trophy, Crown, User } from 'lucide-react';
import { Avatar, Card, Empty, SectionTitle, Skeleton, cx, flag, fmt } from '@/components/ui';
import { OnlineGate } from '@/components/Auth';
import { fetchLeaderboard, type LeaderRow } from '@/lib/backend';
import { usePlayer } from '@/lib/store';

const BOARDS = [
  { id: 'global', label: 'Global' }, { id: 'country', label: 'Country' }, { id: 'friends', label: 'Friends' }, { id: 'clan', label: 'Clan' },
  { id: 'classic', label: 'Classic' }, { id: 'time', label: 'Time Attack' }, { id: 'survival', label: 'Survival' }, { id: 'daily', label: 'Daily' }, { id: 'battle', label: 'Multiplayer' }, { id: 'tournament', label: 'Tournament' },
];
const PERIODS = [{ id: 'daily', label: 'Today' }, { id: 'weekly', label: 'Week' }, { id: 'monthly', label: 'Month' }, { id: 'all', label: 'All-time' }];

export default function Rankings() {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const personal = Object.entries(p.totals.bestByMode).filter(([, v]) => v).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  return (
    <div className="grid gap-6">
      <div><h1 className="font-display font-black text-2xl tracking-wider">LEADERBOARDS</h1><p className="text-sub text-sm mt-1">Only server-verified games count — every ranked score is re-played move by move.</p></div>
      <OnlineGate feature="Leaderboards"><Board /></OnlineGate>
      <section>
        <SectionTitle kicker="This device">Your personal records</SectionTitle>
        <Card className="p-1">
          {!mounted || personal.length === 0 ? <Empty icon={User} title="No records yet" body="Your best score in each mode shows here." /> : (
            <ul className="divide-y divide-white/5">{personal.map(([k, v]) => (
              <li key={k} className="flex items-center gap-3 px-4 py-3"><Trophy className="w-4 h-4 text-gold" /><span className="flex-1 text-sm font-semibold capitalize">{k.replace('time-', 'Time Attack ').replace(/(\d+)$/, (n) => (Number(n) >= 60 ? `${Number(n) / 60}m` : `${n}s`))}</span><span className="font-hud font-bold">{fmt(v ?? 0)}</span></li>
            ))}</ul>
          )}
        </Card>
      </section>
    </div>
  );
}

function Board() {
  const [board, setBoard] = useState('global');
  const [period, setPeriod] = useState('weekly');
  const [page, setPage] = useState(0);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { const t = setTimeout(() => setSearch(q), 350); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPage(0); }, [board, period, search]);
  useEffect(() => {
    setRows(null); setErr('');
    fetchLeaderboard(board, period, page, search).then(setRows).catch((e) => { setErr(e.message); setRows([]); });
  }, [board, period, page, search]);
  const top = page === 0 && !search ? rows?.slice(0, 3) ?? [] : [];
  const rest = page === 0 && !search ? rows?.slice(3) ?? [] : rows ?? [];

  return (
    <div className="grid gap-4">
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">{BOARDS.map((b) => <button key={b.id} onClick={() => setBoard(b.id)} className={cx('shrink-0 h-10 px-4 rounded-xl border text-sm font-semibold', board === b.id ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/10 text-[color:var(--accent)]' : 'border-white/10 text-sub')}>{b.label}</button>)}</div>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex gap-1 glass rounded-xl p-1">{PERIODS.map((x) => <button key={x.id} onClick={() => setPeriod(x.id)} className={cx('h-9 px-3 rounded-lg text-sm font-semibold', period === x.id ? 'bg-[color:var(--accent)]/15 text-[color:var(--accent)]' : 'text-sub')}>{x.label}</button>)}</div>
        <label className="flex-1 min-w-48 flex items-center gap-2 h-11 glass rounded-xl px-3"><Search className="w-4 h-4 text-mute" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search player or ID" className="bg-transparent outline-none flex-1 min-w-0" /></label>
      </div>
      {err && <Card className="p-4 text-sm text-pink">Could not load: {err}</Card>}
      {rows === null ? <div className="grid gap-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div> : rows.length === 0 ? (
        <Card><Empty icon={Trophy} title="No ranked games yet" body="Be the first verified score on this board." /></Card>
      ) : <>
        {top.length > 0 && <Podium rows={top} />}
        <Card className="divide-y divide-white/5">
          <div className="hidden sm:grid grid-cols-[48px_1fr_100px_80px_70px_70px] px-4 py-2 text-[11px] font-hud font-bold tracking-widest text-mute"><span>#</span><span>PLAYER</span><span className="text-right">SCORE</span><span className="text-right">XP</span><span className="text-right">WIN %</span><span className="text-right">WINS</span></div>
          {rest.map((r) => (
            <div key={r.player_id} className="grid grid-cols-[40px_1fr_auto] sm:grid-cols-[48px_1fr_100px_80px_70px_70px] items-center px-4 py-2.5 gap-2">
              <span className="font-hud font-bold text-mute">{r.rank}</span>
              <span className="flex items-center gap-2.5 min-w-0"><Avatar id={r.avatar} size={32} /><span className="truncate text-sm font-semibold">{r.username}</span><span>{flag(r.country)}</span></span>
              <span className="text-right font-hud font-bold">{fmt(r.score)}</span>
              <span className="hidden sm:block text-right text-sm text-sub font-hud">{fmt(r.xp)}</span>
              <span className="hidden sm:block text-right text-sm text-sub font-hud">{r.win_pct}%</span>
              <span className="hidden sm:block text-right text-sm text-sub font-hud">{r.wins}</span>
            </div>
          ))}
        </Card>
      </>}
      <div className="flex justify-center gap-2">
        <button disabled={page === 0} onClick={() => setPage(page - 1)} className="w-11 h-11 grid place-items-center rounded-xl glass disabled:opacity-30" aria-label="Previous page"><ChevronLeft className="w-5 h-5" /></button>
        <span className="h-11 px-4 grid place-items-center font-hud text-sub">Page {page + 1}</span>
        <button disabled={(rows?.length ?? 0) < 25} onClick={() => setPage(page + 1)} className="w-11 h-11 grid place-items-center rounded-xl glass disabled:opacity-30" aria-label="Next page"><ChevronRight className="w-5 h-5" /></button>
      </div>
    </div>
  );
}

function Podium({ rows }: { rows: LeaderRow[] }) {
  const order = [rows[1], rows[0], rows[2]].filter(Boolean);
  const meta: Record<number, { c: string; h: string; label: string }> = { 1: { c: '#FFD700', h: 'h-36', label: '1ST' }, 2: { c: '#C0C8E0', h: 'h-28', label: '2ND' }, 3: { c: '#CD7F32', h: 'h-24', label: '3RD' } };
  return (
    <div className="grid grid-cols-3 gap-3 items-end max-w-xl mx-auto w-full pt-6">
      {order.map((r) => { const m = meta[r.rank]; return (
        <div key={r.player_id} className="text-center min-w-0">
          {r.rank === 1 && <Crown className="w-6 h-6 mx-auto text-gold mb-1" style={{ filter: 'drop-shadow(0 0 8px #FFD700)' }} />}
          <Avatar id={r.avatar} size={r.rank === 1 ? 64 : 52} frame={r.rank === 1 ? 'gold' : 'cyan'} className="mx-auto" />
          <div className="text-sm font-semibold truncate mt-1.5">{r.username}</div>
          <div className="font-hud font-bold" style={{ color: m.c }}>{fmt(r.score)}</div>
          <div className={cx('mt-2 rounded-t-2xl grid place-items-start justify-center pt-3 font-display font-black', m.h)} style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${m.c} 30%, transparent), rgba(16,16,39,.4))`, border: `1px solid color-mix(in srgb, ${m.c} 50%, transparent)`, boxShadow: `0 0 30px -10px ${m.c}`, color: m.c }}>{m.label}</div>
        </div>
      ); })}
    </div>
  );
}
