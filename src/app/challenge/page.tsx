'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Swords, Share2, Copy, Clock, Check, X, Users, ArrowLeft, MessageCircle } from 'lucide-react';
import {
  decodeChallenge, encodeChallenge, challengeConfig, decodeMoves, randomSeed, TIME_OPTIONS, fmtSec, DEFAULT_RULES, type ChallengePayload,
} from '@/engine';
import { GameScreen } from '@/components/GameScreen';
import { Avatar, Button, Card, Chip, Empty, SectionTitle, cx, fmt, useToast } from '@/components/ui';
import { usePlayer, update } from '@/lib/store';
import { ModeGate } from '@/components/ModeUnlock';
import { publicOrigin, share, whatsappUrl } from '@/lib/platform';

function ChallengeInner() {
  const q = useSearchParams();
  const code = q.get('c');
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-dvh" />;
  // answering a friend's link is always free; creating challenges is the unlock
  return code ? <Incoming code={code} /> : <ModeGate mode="challenge"><Create /></ModeGate>;
}

function Incoming({ code }: { code: string }) {
  const router = useRouter();
  const p = usePlayer();
  const payload = useMemo(() => decodeChallenge(code), [code]);
  const [accepted, setAccepted] = useState(false);
  if (!payload) return <Wrap><Empty icon={X} title="Broken challenge link" body="This link is incomplete or was changed. Ask your friend to send it again." action={<Button href="/challenge/">Create your own</Button>} /></Wrap>;
  const expired = payload.exp < Date.now();
  const mine = payload.by === p.profile.name && !payload.reply;
  if (accepted) {
    const cfg = challengeConfig(payload);
    return <GameScreen config={cfg} backHref="/challenge/" opponent={payload.moves ? { kind: 'friend', name: payload.by, moves: decodeMoves(payload.moves), finalScore: payload.score } : undefined} />;
  }
  const days = Math.max(0, Math.ceil((payload.exp - Date.now()) / 864e5));
  return (
    <Wrap>
      <Card hi className="p-6 text-center overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(400px 200px at 50% 0%, rgba(39,107,255,.25), transparent 70%)' }} />
        <div className="relative">
          <Swords className="w-10 h-10 mx-auto text-[#276BFF]" />
          <div className="text-[11px] font-hud font-bold tracking-[0.3em] text-mute mt-3">INCOMING CHALLENGE</div>
          <h1 className="font-display font-black text-2xl tracking-wide mt-1">{payload.by} challenges you</h1>
          <div className="flex justify-center flex-wrap gap-2 mt-4">
            <Chip>Reach {payload.target}</Chip>
            {payload.time ? <Chip color="#FF8A00"><Clock className="w-3 h-3" />{fmtSec(payload.time)}</Chip> : <Chip color="#A5A5C7">No timer</Chip>}
            <Chip color={expired ? '#FF2E93' : '#39FF14'}>{expired ? 'Expired' : `Expires in ${days}d`}</Chip>
          </div>
          {payload.score !== undefined && <div className="mt-5"><div className="text-xs text-mute font-hud tracking-widest">SCORE TO BEAT</div><div className="font-hud font-bold text-5xl neon-text">{fmt(payload.score)}</div><div className="text-xs text-sub">best tile {payload.tile} · you'll race their ghost on the identical board</div></div>}
          {payload.reply && <p className="text-sm text-sub mt-3">Reply to your challenge — you scored {fmt(payload.reply.score)}.</p>}
          {mine ? <p className="text-sm text-sub mt-5">This is your own challenge link — send it to a friend.</p> : (
            <div className="grid grid-cols-2 gap-2 mt-6">
              <Button variant="ghost" icon={X} onClick={() => router.push('/play/')}>Decline</Button>
              <Button icon={Check} disabled={expired} onClick={() => setAccepted(true)}>Accept</Button>
            </div>
          )}
        </div>
      </Card>
    </Wrap>
  );
}

function Create() {
  const p = usePlayer();
  const toast = useToast();
  const [base, setBase] = useState<'classic' | 'time'>('classic');
  const [target, setTarget] = useState(512);
  const [time, setTime] = useState(120);
  const [days, setDays] = useState(3);
  const [link, setLink] = useState('');

  const make = () => {
    const payload: ChallengePayload = { v: 1, by: p.profile.name, base, seed: randomSeed(), target, time: base === 'time' ? time : undefined, rules: { ...DEFAULT_RULES }, exp: Date.now() + days * 864e5 };
    const url = `${publicOrigin()}/challenge/?c=${encodeChallenge(payload)}`;
    setLink(url);
    update((d) => { d.challengesSent++; });
    return url;
  };
  const text = `${p.profile.name} challenges you in 2048 Universe: reach ${target}${base === 'time' ? ` in ${fmtSec(time)}` : ''}. Same board for both of us.`;

  const rivals = useMemo(() => {
    const m = new Map<string, { w: number; l: number; best: number }>();
    for (const s of p.sessions) {
      if (s.mode !== 'challenge' || !s.opponent) continue;
      const r = m.get(s.opponent.name) ?? { w: 0, l: 0, best: 0 };
      s.score > s.opponent.score ? r.w++ : r.l++;
      r.best = Math.max(r.best, s.score);
      m.set(s.opponent.name, r);
    }
    return [...m.entries()].sort((a, b) => b[1].w - a[1].w);
  }, [p.sessions]);

  return (
    <Wrap wide>
      <h1 className="font-display font-black text-2xl tracking-wider">FRIEND CHALLENGE</h1>
      <div className="grid lg:grid-cols-[1fr_340px] gap-5 mt-5">
        <Card hi className="p-5 grid gap-4">
          <Field label="Mode">
            <div className="grid grid-cols-2 gap-2">{(['classic', 'time'] as const).map((b) => <Pick key={b} on={base === b} onClick={() => setBase(b)}>{b === 'classic' ? 'Classic' : 'Time Attack'}</Pick>)}</div>
          </Field>
          <Field label="Target tile">
            <div className="grid grid-cols-5 gap-2">{[128, 256, 512, 1024, 2048].map((t) => <Pick key={t} on={target === t} onClick={() => setTarget(t)}>{t}</Pick>)}</div>
          </Field>
          {base === 'time' && <Field label="Time limit"><div className="grid grid-cols-4 gap-2">{TIME_OPTIONS.filter((o) => [30, 60, 120, 300].includes(o.sec)).map((o) => <Pick key={o.sec} on={time === o.sec} onClick={() => setTime(o.sec)}>{fmtSec(o.sec)}</Pick>)}</div></Field>}
          <Field label="Expires after"><div className="grid grid-cols-3 gap-2">{[1, 3, 7].map((d) => <Pick key={d} on={days === d} onClick={() => setDays(d)}>{d} day{d > 1 ? 's' : ''}</Pick>)}</div></Field>
          <div className="grid sm:grid-cols-2 gap-2 pt-1">
            <Button icon={MessageCircle} size="lg" onClick={() => window.open(whatsappUrl(text, make()), '_blank')}>Send on WhatsApp</Button>
            <Button icon={Share2} size="lg" variant="ghost" onClick={async () => { const r = await share(text, make()); if (r === 'copied') toast({ title: 'Link copied', tone: 'green' }); }}>Share link</Button>
          </div>
          {link && (
            <div className="flex gap-2 items-center glass rounded-xl px-3 py-2">
              <code className="text-xs text-sub truncate flex-1">{link}</code>
              <button aria-label="Copy link" className="w-9 h-9 grid place-items-center rounded-lg hover:bg-white/10" onClick={() => { navigator.clipboard.writeText(link); toast({ title: 'Copied', tone: 'green' }); }}><Copy className="w-4 h-4" /></button>
            </div>
          )}
          <p className="text-xs text-mute">Tip: to set a score to beat, play a game first and tap <b>Challenge</b> on the results screen — your run is sent as a ghost.</p>
        </Card>
        <section>
          <SectionTitle kicker="Head to head">Challenge leaderboard</SectionTitle>
          <Card className="p-1">
            {rivals.length === 0 ? <Empty icon={Users} title="No rivals yet" body="Accept or send a challenge to start a head-to-head record." /> : (
              <ul>{rivals.map(([name, r], i) => (
                <li key={name} className="flex items-center gap-3 px-3 py-2.5"><span className="w-5 font-hud font-bold text-mute">{i + 1}</span><Avatar id={name.length} size={30} frame="none" /><span className="flex-1 text-sm font-semibold truncate">{name}</span><span className="text-xs font-hud"><b className="text-green">{r.w}W</b> · <b className="text-pink">{r.l}L</b></span></li>
              ))}</ul>
            )}
          </Card>
        </section>
      </div>
    </Wrap>
  );
}

function Wrap({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cx('mx-auto px-4 pb-10', wide ? 'max-w-5xl' : 'max-w-md')} style={{ paddingTop: 'calc(16px + var(--safe-top))' }}>
      <a href="/play/" className="inline-flex items-center gap-1.5 text-sm text-sub mb-4 h-11"><ArrowLeft className="w-4 h-4" />Play</a>
      {children}
    </div>
  );
}
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <div><div className="text-[11px] font-hud font-bold tracking-[0.2em] uppercase text-mute mb-2">{label}</div>{children}</div>;
const Pick = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={cx('h-11 rounded-xl border text-sm font-semibold transition', on ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/12 text-[color:var(--accent)]' : 'border-white/10 text-sub hover:text-white')}>{children}</button>
);

export default function ChallengePage() { return <Suspense><ChallengeInner /></Suspense>; }
