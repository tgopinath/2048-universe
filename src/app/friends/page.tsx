'use client';
import { useCallback, useEffect, useState } from 'react';
import { Search, UserPlus, UserCheck, Check, X, Swords, Users, Shield, Activity, Plus, LogOut, Eye } from 'lucide-react';
import { Avatar, Button, Card, Chip, Empty, Modal, SectionTitle, cx, flag, fmt, timeAgo, useToast } from '@/components/ui';
import { OnlineGate, useUser } from '@/components/Auth';
import { sb } from '@/lib/backend';
import { usePlayer } from '@/lib/store';
import { ACHIEVEMENTS } from '@/lib/progression';

type P = { id: string; username: string; avatar: number; country: string; player_code: string; xp: number; online: boolean };

export default function Friends() {
  return (
    <div className="grid gap-6">
      <div><h1 className="font-display font-black text-2xl tracking-wider">FRIENDS & CLANS</h1><p className="text-sub text-sm mt-1">Add friends, follow rivals, compare stats and battle as a clan.</p></div>
      <OnlineGate feature="Friends"><Social /></OnlineGate>
      <LocalFeed />
    </div>
  );
}

function Social() {
  const { user } = useUser();
  const toast = useToast();
  const c = sb()!;
  const [q, setQ] = useState('');
  const [results, setResults] = useState<P[]>([]);
  const [requests, setRequests] = useState<{ id: string; from_id: string; player_profiles: { username: string; avatar: number } }[]>([]);
  const [friends, setFriends] = useState<(P & { best_score: number; wins: number; games: number })[]>([]);
  const [compare, setCompare] = useState<(P & { best_score: number; wins: number; games: number }) | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const { data: req } = await c.from('friend_requests').select('id, from_id, player_profiles!friend_requests_from_id_fkey(username, avatar)').eq('to_id', user.id).eq('status', 'pending');
    setRequests((req ?? []) as never);
    const { data: fr } = await c.from('friendships').select('a, b').eq('kind', 'friend').or(`a.eq.${user.id},b.eq.${user.id}`);
    const ids = (fr ?? []).map((f) => (f.a === user.id ? f.b : f.a));
    if (ids.length) {
      const { data: profs } = await c.from('player_profiles').select('id, username, avatar, country, player_code, xp, online_at, player_statistics(best_score, wins, games)').in('id', ids);
      setFriends((profs ?? []).map((x: Record<string, unknown>) => ({ ...(x as unknown as P), online: !!x.online_at && Date.now() - Date.parse(x.online_at as string) < 120_000, ...((x.player_statistics as object) ?? {}) })) as never);
    } else setFriends([]);
  }, [c, user]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => c.rpc('search_players', { p_q: q.trim() }).then(({ data }) => setResults((data ?? []) as P[])), 300);
    return () => clearTimeout(t);
  }, [q, c]);

  const add = async (id: string) => {
    const { error } = await c.from('friend_requests').insert({ from_id: user!.id, to_id: id });
    toast(error ? { title: 'Could not send', body: error.message, tone: 'pink' } : { title: 'Friend request sent', tone: 'green' });
  };
  const follow = async (id: string) => {
    const { error } = await c.from('friendships').insert({ a: user!.id, b: id, kind: 'follow' });
    toast(error ? { title: 'Already following', tone: 'cyan' } : { title: 'Following', tone: 'green' });
  };
  const respond = async (id: string, accept: boolean) => { await c.rpc('respond_friend_request', { p_id: id, p_accept: accept }); load(); };

  return (
    <div className="grid lg:grid-cols-[1fr_380px] gap-5">
      <div className="grid gap-5 content-start">
        <section>
          <SectionTitle kicker="Find players">Search</SectionTitle>
          <label className="flex items-center gap-2 h-12 glass rounded-xl px-3"><Search className="w-4 h-4 text-mute" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Username or player ID" className="bg-transparent outline-none flex-1 min-w-0" /></label>
          {results.length > 0 && <Card className="mt-2 divide-y divide-white/5">{results.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-4 py-2.5"><Avatar id={r.avatar} size={34} online={r.online} /><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{r.username} {flag(r.country)}</div><div className="text-[11px] text-mute font-hud">#{r.player_code} · {fmt(r.xp)} XP</div></div>
              <Button size="sm" variant="ghost" icon={Eye} onClick={() => follow(r.id)}>Follow</Button><Button size="sm" icon={UserPlus} onClick={() => add(r.id)}>Add</Button></div>
          ))}</Card>}
        </section>
        {requests.length > 0 && <section><SectionTitle kicker={`${requests.length} pending`}>Friend requests</SectionTitle><Card className="divide-y divide-white/5">{requests.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-4 py-2.5"><Avatar id={r.player_profiles.avatar} size={34} /><span className="flex-1 text-sm font-semibold">{r.player_profiles.username}</span>
            <button aria-label="Reject" onClick={() => respond(r.id, false)} className="w-10 h-10 grid place-items-center rounded-xl glass text-pink"><X className="w-4 h-4" /></button>
            <button aria-label="Accept" onClick={() => respond(r.id, true)} className="w-10 h-10 grid place-items-center rounded-xl btn-neon"><Check className="w-4 h-4" /></button></div>
        ))}</Card></section>}
        <section>
          <SectionTitle kicker={`${friends.filter((f) => f.online).length} online`}>Friends</SectionTitle>
          {friends.length === 0 ? <Card><Empty icon={Users} title="No friends yet" body="Search for a player above, or send a challenge link to someone." /></Card> : (
            <Card className="divide-y divide-white/5">{friends.sort((a, b) => Number(b.online) - Number(a.online)).map((f) => (
              <div key={f.id} className="flex items-center gap-3 px-4 py-2.5"><Avatar id={f.avatar} size={36} online={f.online} /><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{f.username}</div><div className="text-[11px] text-mute">{f.online ? 'Online' : 'Offline'} · best {fmt(f.best_score ?? 0)}</div></div>
                <Button size="sm" variant="ghost" onClick={() => setCompare(f)}>Compare</Button><Button size="sm" icon={Swords} href="/challenge/">Challenge</Button></div>
            ))}</Card>
          )}
        </section>
      </div>
      <Clans />
      <CompareModal f={compare} onClose={() => setCompare(null)} />
    </div>
  );
}

function CompareModal({ f, onClose }: { f: (P & { best_score: number; wins: number; games: number }) | null; onClose: () => void }) {
  const p = usePlayer();
  if (!f) return null;
  const rows: [string, number, number][] = [['Best score', p.totals.bestScore, f.best_score ?? 0], ['Wins', p.totals.wins, f.wins ?? 0], ['Games', p.totals.games, f.games ?? 0], ['XP', p.xp, f.xp]];
  return (
    <Modal open onClose={onClose} title={`You vs ${f.username}`}>
      <div className="grid gap-2">{rows.map(([k, a, b]) => (
        <div key={k} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 glass rounded-xl px-3 py-2.5">
          <span className={cx('font-hud font-bold text-lg', a >= b ? 'text-[color:var(--accent)]' : 'text-sub')}>{fmt(a)}</span>
          <span className="text-[11px] text-mute font-hud tracking-widest uppercase">{k}</span>
          <span className={cx('font-hud font-bold text-lg text-right', b > a ? 'text-pink' : 'text-sub')}>{fmt(b)}</span>
        </div>
      ))}</div>
    </Modal>
  );
}

function Clans() {
  const { user } = useUser();
  const toast = useToast();
  const c = sb()!;
  const [mine, setMine] = useState<{ clan_id: string; role: string; clans: { name: string; tag: string } } | null | undefined>(undefined);
  const [top, setTop] = useState<{ id: string; name: string; tag: string; members: number; score: number }[]>([]);
  const [create, setCreate] = useState(false);
  const [name, setName] = useState(''); const [tag, setTag] = useState(''); const [priv, setPriv] = useState(false);
  const load = useCallback(async () => {
    if (!user) return;
    const { data } = await c.from('clan_members').select('clan_id, role, clans(name, tag)').eq('player_id', user.id).maybeSingle();
    setMine((data ?? null) as never);
    const { data: lb } = await c.rpc('clan_leaderboard');
    setTop((lb ?? []) as never);
  }, [c, user]);
  useEffect(() => { load(); }, [load]);
  const make = async () => {
    const { error } = await c.rpc('create_clan', { p_name: name, p_tag: tag, p_private: priv });
    if (error) return toast({ title: 'Could not create clan', body: error.message, tone: 'pink' });
    setCreate(false); load();
  };
  return (
    <section>
      <SectionTitle kicker="Groups">Clans</SectionTitle>
      <Card hi className="p-4">
        {mine === undefined ? <p className="text-sm text-sub">Loading…</p> : mine ? (
          <div className="flex items-center gap-3"><Shield className="w-8 h-8 text-[#C77DFF]" /><div className="flex-1"><div className="font-display font-bold">[{mine.clans.tag}] {mine.clans.name}</div><div className="text-xs text-mute capitalize">{mine.role}</div></div>{mine.role !== 'owner' && <Button size="sm" variant="ghost" icon={LogOut} onClick={async () => { await c.rpc('leave_clan'); load(); }}>Leave</Button>}</div>
        ) : (
          <div><p className="text-sm text-sub">You are not in a clan. Clans fight in weekly group stages and have their own leaderboard.</p><Button className="mt-3 w-full" icon={Plus} onClick={() => setCreate(true)}>Create a clan</Button></div>
        )}
      </Card>
      <Card className="mt-3 divide-y divide-white/5">
        {top.length === 0 ? <Empty icon={Shield} title="No clans yet" body="Create the first one." /> : top.slice(0, 10).map((t, i) => (
          <div key={t.id} className="flex items-center gap-3 px-4 py-2.5"><span className="w-5 font-hud font-bold text-mute">{i + 1}</span><span className="flex-1 text-sm font-semibold truncate">[{t.tag}] {t.name}</span><span className="text-xs text-mute">{t.members} members</span><span className="font-hud font-bold">{fmt(t.score)}</span>
            {!mine && <button aria-label={`Join ${t.name}`} onClick={async () => { const { error } = await c.rpc('join_clan', { p_clan: t.id }); if (error) toast({ title: error.message, tone: 'pink' }); load(); }} className="w-9 h-9 grid place-items-center rounded-lg glass"><UserCheck className="w-4 h-4" /></button>}</div>
        ))}
      </Card>
      <Modal open={create} onClose={() => setCreate(false)} title="Create clan">
        <input value={name} onChange={(e) => setName(e.target.value.slice(0, 24))} placeholder="Clan name" className="w-full h-12 rounded-xl bg-white/5 border border-white/10 px-4 outline-none" />
        <input value={tag} onChange={(e) => setTag(e.target.value.toUpperCase().slice(0, 5))} placeholder="TAG" className="w-full h-12 mt-2 rounded-xl bg-white/5 border border-white/10 px-4 outline-none font-hud tracking-widest" />
        <label className="flex items-center gap-2 mt-3 text-sm"><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} className="w-5 h-5" />Private (invite only)</label>
        <Button className="w-full mt-4" onClick={make} disabled={name.length < 3 || tag.length < 2}>Create</Button>
      </Modal>
    </section>
  );
}

/** Your own activity feed — always available, built from real games on this device. */
function LocalFeed() {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const items = [
    ...p.sessions.slice(0, 12).filter((s) => s.result !== 'quit').map((s) => ({ ts: s.ts, text: `${s.result === 'won' ? 'Won' : 'Played'} ${s.title} — ${fmt(s.score)} pts, tile ${s.maxTile}` })),
    ...Object.entries(p.achievements).map(([id, ts]) => ({ ts, text: `Unlocked “${ACHIEVEMENTS.find((a) => a.id === id)?.name}”` })),
  ].sort((a, b) => b.ts - a.ts).slice(0, 10);
  return (
    <section>
      <SectionTitle kicker="You">Activity feed</SectionTitle>
      <Card className="p-1">{items.length === 0 ? <Empty icon={Activity} title="Nothing yet" body="Your games and unlocks appear here." /> : (
        <ul className="divide-y divide-white/5">{items.map((it, i) => <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-sm"><Activity className="w-4 h-4 text-[color:var(--accent)] shrink-0" /><span className="flex-1">{it.text}</span><span className="text-[11px] text-mute shrink-0">{timeAgo(it.ts)}</span></li>)}</ul>
      )}</Card>
      <div className="mt-2"><Chip color="#A5A5C7">Friends’ activity appears once you have friends online</Chip></div>
    </section>
  );
}
