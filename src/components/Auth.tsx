'use client';
import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogIn, Mail, CloudOff } from 'lucide-react';
import { sb, backendEnabled } from '@/lib/backend';
import { Button, Card, Empty } from './ui';
import { getData } from '@/lib/store';

export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!backendEnabled());
  useEffect(() => {
    const c = sb();
    if (!c) return;
    c.auth.getUser().then(({ data }) => { setUser(data.user); setReady(true); });
    const { data: sub } = c.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    const beat = setInterval(() => { c.rpc('heartbeat'); }, 60_000);
    c.rpc('heartbeat');
    return () => { sub.subscription.unsubscribe(); clearInterval(beat); };
  }, []);
  return { user, ready };
}

/** Shown wherever a feature needs the online backend. Honest about what is and isn't available. */
export function OnlineGate({ feature, children, compact }: { feature: string; children: React.ReactNode; compact?: boolean }) {
  const { user, ready } = useUser();
  if (!backendEnabled()) {
    if (compact) return <div className="px-1 text-xs font-hud font-bold tracking-wider text-mute uppercase">Coming soon</div>;
    if (feature === 'Leaderboards') return <Card className="p-2"><Empty icon={CloudOff} art="empty-leaderboard" title="Leaderboards · coming soon" /></Card>;
    return (
      <Card className="p-2">
        <Empty icon={CloudOff} title={`${feature} · coming soon`} />
      </Card>
    );
  }
  if (!ready) return <Card className="p-6 text-sm text-sub">Connecting…</Card>;
  if (!user) return <SignIn feature={feature} />;
  return <>{children}</>;
}

function SignIn({ feature }: { feature: string }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const c = sb()!;
  const name = getData().profile.name;
  const send = async () => {
    setBusy(true); setErr('');
    const { error } = await c.auth.signInWithOtp({ email, options: { data: { username: name }, shouldCreateUser: true } });
    setBusy(false);
    if (error) setErr(error.message); else setSent(true);
  };
  const verify = async () => {
    setBusy(true); setErr('');
    const { error } = await c.auth.verifyOtp({ email, token: code, type: 'email' });
    setBusy(false);
    if (error) setErr(error.message);
  };
  const guest = async () => {
    setBusy(true); setErr('');
    const { error } = await c.auth.signInAnonymously({ options: { data: { username: name } } });
    setBusy(false);
    if (error) setErr(error.message);
  };
  return (
    <Card hi className="p-5 max-w-md">
      <div className="flex items-center gap-2 font-display font-bold tracking-wide"><LogIn className="w-5 h-5 text-[color:var(--accent)]" />Sign in for {feature}</div>
      <p className="text-sm text-sub mt-1">We email you a 6-digit code — no password. Your offline progress stays on this device.</p>
      {!sent ? (
        <div className="mt-4 grid gap-2">
          <input type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl bg-white/5 border border-white/10 px-4 outline-none focus:border-[color:var(--accent)]" />
          <Button icon={Mail} onClick={send} disabled={busy || !email.includes('@')}>Email me a code</Button>
          <Button variant="ghost" onClick={guest} disabled={busy}>Play as guest</Button>
        </div>
      ) : (
        <div className="mt-4 grid gap-2">
          <input inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="h-12 rounded-xl bg-white/5 border border-white/10 px-4 tracking-[0.4em] font-hud text-lg outline-none focus:border-[color:var(--accent)]" />
          <Button onClick={verify} disabled={busy || code.length < 6}>Verify</Button>
          <button className="text-xs text-mute" onClick={() => setSent(false)}>Use a different email</button>
        </div>
      )}
      {err && <p className="text-xs text-pink mt-2">{err}</p>}
    </Card>
  );
}
