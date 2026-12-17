'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Swords, Users, KeyRound, Bot, Eye, Loader2, X, History, Radio } from 'lucide-react';
import { AI_LEVELS } from '@/engine';
import { Avatar, Button, Card, Chip, Empty, SectionTitle, cx, fmt, timeAgo, useToast, myPhoto } from '@/components/ui';
import { OnlineGate, useUser } from '@/components/Auth';
import { OnlineMatch } from '@/components/OnlineMatch';
import { sb } from '@/lib/backend';
import { usePlayer } from '@/lib/store';

function Battle() {
  const q = useSearchParams();
  const router = useRouter();
  const matchId = q.get('match');
  const watch = q.get('watch');
  const { user } = useUser();
  if ((matchId || watch) && user) {
    return <div className="-mx-4 lg:-mx-8 -mt-5"><OnlineMatch matchId={(matchId || watch)!} userId={user.id} spectate={!!watch} onExit={() => router.push('/battle/')} /></div>;
  }
  return <Lobby />;
}

function Lobby() {
  const p = usePlayer();
  return (
    <div className="grid gap-6">
      <section className="relative overflow-hidden rounded-3xl glass p-6 sm:p-8 scanlines" style={{ background: 'linear-gradient(110deg, rgba(0,245,255,.12), rgba(10,10,30,.9) 40%, rgba(10,10,30,.9) 60%, rgba(255,46,147,.14))' }}>
        <div className="absolute inset-x-0 bottom-0 h-32 bg-floor opacity-50" />
        <div className="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 max-w-2xl mx-auto">
          <div className="text-center"><Avatar id={p.profile.avatar} frame={p.profile.frame} photo={myPhoto(p.profile)} size={72} className="mx-auto" /><div className="font-display font-bold mt-2 truncate">{p.profile.name}</div><div className="text-xs text-[#00F5FF] font-hud tracking-widest">YOU</div></div>
          <div className="font-display font-black text-4xl sm:text-6xl" style={{ background: 'linear-gradient(90deg,#00F5FF,#9D4EDD,#FF2E93)', WebkitBackgroundClip: 'text', color: 'transparent', filter: 'drop-shadow(0 0 20px rgba(157,78,221,.6))' }}>VS</div>
          <div className="text-center"><div className="w-[72px] h-[72px] mx-auto rounded-full border-2 border-dashed border-pink/60 grid place-items-center text-pink"><Swords className="w-7 h-7" /></div><div className="font-display font-bold mt-2">Opponent</div><div className="text-xs text-pink font-hud tracking-widest">FIND A MATCH</div></div>
        </div>
        <p className="relative text-center text-sm text-sub mt-5 max-w-lg mx-auto">Every player gets the identical seed and starting board. Two minutes. Highest validated score wins.</p>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section><SectionTitle kicker="Online">Quick match</SectionTitle><OnlineGate feature="Multiplayer"><QuickMatch /></OnlineGate></section>
        <section><SectionTitle kicker="Play friends">Private room</SectionTitle><OnlineGate feature="Private rooms"><Rooms /></OnlineGate></section>
      </div>

      <section id="ai">
        <SectionTitle kicker="Offline · always available">AI rivals</SectionTitle>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {AI_LEVELS.map((a, i) => {
            const wins = p.sessions.filter((s) => s.mode === 'ai' && s.opponent?.name === a.name && s.result === 'won').length;
            return (
              <Card key={a.id} href={`/game/?m=ai&lvl=${a.id}`} className="p-4">
                <div className="flex items-center justify-between"><Bot className="w-6 h-6" style={{ color: ['#39FF14', '#00F5FF', '#FF8A00', '#FF2E93'][i] }} /><Chip color={['#39FF14', '#00F5FF', '#FF8A00', '#FF2E93'][i]}>{['Easy', 'Medium', 'Hard', 'Brutal'][i]}</Chip></div>
                <div className="font-display font-bold tracking-wide mt-3">{a.name}</div>
                <div className="text-xs text-sub mt-1">{['Plays loosely, makes mistakes.', 'Looks one move ahead.', 'Expectimax, depth 2.', 'Expectimax, depth 3. Fast.'][i]}</div>
                <div className="text-[11px] text-mute font-hud mt-2 tracking-wider">{wins} WINS</div>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section><SectionTitle kicker="Spectator mode">Live matches</SectionTitle><OnlineGate feature="Spectator mode"><LiveMatches /></OnlineGate></section>
        <section><SectionTitle kicker="Your record">Match history</SectionTitle><MatchHistory /></section>
      </div>
    </div>
  );
}

function QuickMatch() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useUser();
  const [kind, setKind] = useState<'1v1' | '2v2'>('1v1');
  const [searching, setSearching] = useState(false);
  const [waited, setWaited] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const c = sb()!;

  const stop = useCallback(async () => {
    if (timer.current) clearInterval(timer.current);
    setSearching(false); setWaited(0);
    await c.rpc('leave_queue');
  }, [c]);

  useEffect(() => {
    if (!searching || !user) return;
    // the match is announced as a participants row for me
    const ch = c.channel('mm-' + user.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'multiplayer_participants', filter: `player_id=eq.${user.id}` }, (pl) => {
      if (timer.current) clearInterval(timer.current);
      router.push(`/battle/?match=${(pl.new as { match_id: string }).match_id}`);
    }).subscribe();
    return () => { c.removeChannel(ch); };
  }, [searching, user, c, router]);

  const start = async () => {
    setSearching(true);
    const t0 = Date.now();
    const tryOnce = async () => {
      const { data, error } = await c.rpc('join_queue', { p_kind: kind });
      if (error) { toast({ title: 'Matchmaking failed', body: error.message, tone: 'pink' }); stop(); return; }
      if (data) { if (timer.current) clearInterval(timer.current); router.push(`/battle/?match=${data}`); }
    };
    await tryOnce();
    // re-run pairing every 4s so the rating window widens as you wait
    timer.current = setInterval(() => { setWaited(Math.round((Date.now() - t0) / 1000)); if ((Date.now() - t0) % 4000 < 1000) tryOnce(); }, 1000);
  };
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  return (
    <Card hi className="p-5">
      <div className="flex gap-2">
        {(['1v1', '2v2'] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} disabled={searching} className={cx('flex-1 h-12 rounded-xl border font-display font-bold tracking-wider', kind === k ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/10 text-[color:var(--accent)]' : 'border-white/10 text-sub')}>
            {k === '1v1' ? <Swords className="w-4 h-4 inline mr-2" /> : <Users className="w-4 h-4 inline mr-2" />}{k.toUpperCase()}
          </button>
        ))}
      </div>
      {searching ? (
        <div className="mt-4 text-center">
          <Loader2 className="w-8 h-8 mx-auto animate-spin text-[color:var(--accent)]" />
          <div className="font-display font-bold mt-2">Searching for {kind === '2v2' ? '3 players' : 'an opponent'}…</div>
          <div className="text-xs text-sub mt-1">{waited}s · skill window widens the longer you wait</div>
          <Button variant="ghost" icon={X} className="mt-3" onClick={stop}>Cancel</Button>
        </div>
      ) : <Button size="lg" icon={Radio} className="w-full mt-4" onClick={start}>Find match</Button>}
      <p className="text-xs text-mute mt-3">Skill-based: you are paired by rating. Real players only — if nobody is online, you will keep waiting rather than be shown a fake opponent.</p>
    </Card>
  );
}

function Rooms() {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState('');
  const c = sb()!;
  const create = async (kind: '1v1' | '2v2') => {
    const { data, error } = await c.rpc('create_room', { p_kind: kind });
    if (error) return toast({ title: 'Could not create room', body: error.message, tone: 'pink' });
    const { data: m } = await c.from('multiplayer_matches').select('id').eq('room_code', data).single();
    if (m) router.push(`/battle/?match=${m.id}`);
  };
  const join = async () => {
    const { data, error } = await c.rpc('join_room', { p_code: code.trim() });
    if (error) return toast({ title: 'Could not join', body: error.message, tone: 'pink' });
    router.push(`/battle/?match=${data}`);
  };
  return (
    <Card className="p-5">
      <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => create('1v1')}>Create 1v1 room</Button><Button variant="outline" onClick={() => create('2v2')}>Create 2v2 room</Button></div>
      <div className="flex gap-2 mt-3">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 5))} placeholder="ROOM CODE" className="flex-1 min-w-0 h-11 rounded-xl bg-white/5 border border-white/10 px-4 font-hud tracking-[0.3em] outline-none focus:border-[color:var(--accent)]" />
        <Button icon={KeyRound} onClick={join} disabled={code.length < 5}>Join</Button>
      </div>
      <p className="text-xs text-mute mt-3">Share the 5-letter code. The match starts automatically when the room is full.</p>
    </Card>
  );
}

function LiveMatches() {
  const [rows, setRows] = useState<{ id: string; kind: string; start_at: string }[] | null>(null);
  useEffect(() => {
    sb()!.from('multiplayer_matches').select('id, kind, start_at').eq('status', 'live').gt('ends_at', new Date().toISOString()).order('start_at', { ascending: false }).limit(10)
      .then(({ data }) => setRows(data ?? []));
  }, []);
  if (!rows) return <Card className="p-5 text-sm text-sub">Loading…</Card>;
  if (!rows.length) return <Card><Empty icon={Eye} title="No live matches right now" body="When players are battling, you can watch their boards update live here." /></Card>;
  return <Card className="divide-y divide-white/5">{rows.map((r) => (
    <a key={r.id} href={`/battle/?watch=${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5"><Radio className="w-4 h-4 text-green" /><span className="flex-1 text-sm font-semibold">{r.kind.toUpperCase()} battle</span><span className="text-xs text-mute">{timeAgo(Date.parse(r.start_at))}</span><Eye className="w-4 h-4 text-sub" /></a>
  ))}</Card>;
}

function MatchHistory() {
  const p = usePlayer();
  const rows = p.sessions.filter((s) => s.opponent && (s.mode === 'battle' || s.mode === 'ai' || s.mode === 'challenge')).slice(0, 8);
  if (!rows.length) return <Card><Empty icon={History} title="No matches yet" body="Battles against AI, friends and online players are listed here with replays." /></Card>;
  return <Card className="divide-y divide-white/5">{rows.map((s) => (
    <a key={s.id} href={`/replay/?id=${s.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-white/5">
      <Chip color={s.result === 'won' ? '#39FF14' : '#FF2E93'}>{s.result === 'won' ? 'W' : 'L'}</Chip>
      <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">vs {s.opponent!.name}{s.opponent!.kind === 'ai' ? ' AI' : ''}</div><div className="text-xs text-mute">{timeAgo(s.ts)} · {s.title}</div></div>
      <div className="text-right font-hud"><div className="font-bold">{fmt(s.score)}</div><div className="text-xs text-mute">{fmt(s.opponent!.score)}</div></div>
    </a>
  ))}</Card>;
}

export default function BattlePage() { return <Suspense><Battle /></Suspense>; }
