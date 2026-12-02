'use client';
import { useEffect, useState } from 'react';
import { Crown, Clock, Users, Gift, Trophy, Swords, Play } from 'lucide-react';
import { Button, Card, Chip, Empty, SectionTitle, cx, fmt, useToast } from '@/components/ui';
import { OnlineGate, useUser } from '@/components/Auth';
import { upcomingTournaments, type TournamentSlot } from '@/lib/tournaments';
import { sb } from '@/lib/backend';

export default function Tournaments() {
  const [list, setList] = useState<TournamentSlot[]>([]);
  useEffect(() => setList(upcomingTournaments()), []);
  return (
    <div className="grid gap-6">
      <div><h1 className="font-display font-black text-2xl tracking-wider">TOURNAMENTS</h1><p className="text-sub text-sm mt-1">Daily, weekly and monthly events plus knockout brackets and clan groups. Every entry is played on the event seed and verified by the server.</p></div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((t) => <TournamentCard key={t.id} t={t} />)}
      </div>
      <section><SectionTitle kicker="Your events">Standings</SectionTitle><OnlineGate feature="Tournaments"><Standings /></OnlineGate></section>
    </div>
  );
}

function TournamentCard({ t }: { t: TournamentSlot }) {
  const toast = useToast();
  const { user } = useUser();
  const [count, setCount] = useState<number | null>(null);
  const [joined, setJoined] = useState(false);
  const [seed, setSeed] = useState<number | null>(null);
  useEffect(() => {
    const c = sb();
    if (!c) return;
    c.from('tournaments').select('id, seed, tournament_participants(count)').eq('slug', t.id).maybeSingle().then(async ({ data }) => {
      const row = data as { id: string; seed: number; tournament_participants?: { count: number }[] } | null;
      setCount(row?.tournament_participants?.[0]?.count ?? 0);
      if (row) {
        setSeed(Number(row.seed));
        const { data: u } = await c.auth.getUser();
        if (u.user) { const { data: me } = await c.from('tournament_participants').select('player_id').eq('tournament_id', row.id).eq('player_id', u.user.id).maybeSingle(); setJoined(!!me); }
      }
    });
  }, [t.id]);
  const icon = { daily: Clock, weekly: Trophy, monthly: Crown, knockout: Swords, group: Users }[t.kind];
  const Icon = icon;
  const join = async () => {
    const c = sb();
    if (!c || !user) return toast({ title: 'Sign in to enter', body: 'Tournaments need an online account.', tone: 'pink' });
    const { data, error } = await c.rpc('join_tournament', { p_slug: t.id, p_name: t.name, p_kind: t.kind, p_start: t.startsAt.toISOString(), p_end: t.endsAt.toISOString() });
    if (error) return toast({ title: 'Could not join', body: error.message, tone: 'pink' });
    setSeed(Number(data)); setJoined(true); toast({ title: `Entered ${t.name}`, tone: 'green' });
  };
  return (
    <Card hi={t.live} className="p-5 overflow-hidden">
      <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full blur-3xl opacity-25" style={{ background: t.live ? '#39FF14' : '#9D4EDD' }} />
      <div className="relative">
        <div className="flex items-center justify-between"><div className="w-11 h-11 rounded-xl grid place-items-center bg-purple/15 text-[#C77DFF]"><Icon className="w-5 h-5" /></div><Chip color={t.live ? '#39FF14' : '#A5A5C7'}>{t.live ? 'Live now' : t.kind}</Chip></div>
        <div className="font-display font-bold tracking-wide mt-3">{t.name}</div>
        <div className="text-xs text-mute flex items-center gap-1 mt-0.5"><Clock className="w-3 h-3" />{t.when} · {t.startsAt.toLocaleString('en', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</div>
        <p className="text-sm text-sub mt-2">{t.rules}</p>
        <div className="flex flex-wrap gap-2 mt-3"><Chip color="#FFD700"><Gift className="w-3 h-3" />{t.reward}</Chip><Chip>{t.format}</Chip>{count !== null && <Chip color="#00F5FF"><Users className="w-3 h-3" />{fmt(count)} entered</Chip>}</div>
        <div className="flex gap-2 mt-4">
          <Button className="flex-1" variant={joined ? 'ghost' : 'neon'} onClick={join} disabled={joined}>{joined ? 'Entered' : 'Enter'}</Button>
          {t.live && joined && seed !== null && <Button icon={Play} href={`/game/?m=tournament&slug=${t.id}&seed=${seed}&name=${encodeURIComponent(t.name)}`}>Play</Button>}
        </div>
      </div>
    </Card>
  );
}

function Standings() {
  const { user } = useUser();
  const [rows, setRows] = useState<{ best_score: number; attempts: number; placement: number | null; tournaments: { name: string; ends_at: string } }[] | null>(null);
  useEffect(() => {
    if (!user) return;
    sb()!.from('tournament_participants').select('best_score, attempts, placement, tournaments(name, ends_at)').eq('player_id', user.id).order('joined_at', { ascending: false }).limit(10)
      .then(({ data }) => setRows((data ?? []) as never));
  }, [user]);
  if (!rows) return <Card className="p-5 text-sm text-sub">Loading…</Card>;
  if (!rows.length) return <Card><Empty icon={Crown} title="No tournament entries" body="Enter an event above — your placement and best score show here." /></Card>;
  return <Card className="divide-y divide-white/5">{rows.map((r, i) => (
    <div key={i} className="flex items-center gap-3 px-4 py-3"><Crown className={cx('w-4 h-4', r.placement === 1 ? 'text-gold' : 'text-sub')} /><span className="flex-1 text-sm font-semibold">{r.tournaments.name}</span><span className="text-xs text-mute">{r.attempts} tries</span><span className="font-hud font-bold">{fmt(r.best_score)}</span><span className="text-xs font-hud w-10 text-right">{r.placement ? `#${r.placement}` : '—'}</span></div>
  ))}</Card>;
}
