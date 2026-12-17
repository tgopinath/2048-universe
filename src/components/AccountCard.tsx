'use client';
import { useEffect, useState } from 'react';
import { Cloud, CloudCheck, LogOut, RefreshCw } from 'lucide-react';
import { useAccount, signInWithGoogle, signOutAccount, warmAccount } from '@/lib/account';
import { isEmbedded } from '@/lib/baniantree';
import { Button, Card, timeAgo } from './ui';

function GoogleG({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Sign in with Google so progress follows the player to any device. */
export function AccountCard({ compact }: { compact?: boolean }) {
  const a = useAccount();
  const [busy, setBusy] = useState(false);
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => { isEmbedded().then(setEmbedded); warmAccount(); }, []);

  if (embedded) {
    return <Card className="p-4 text-sm text-sub flex items-start gap-2"><Cloud className="w-4 h-4 mt-0.5 shrink-0 text-[color:var(--accent)]" />You are playing on games.baniantreee.com — your progress is saved to your Baniantree account there.</Card>;
  }
  const signIn = async () => { setBusy(true); await signInWithGoogle(); setBusy(false); };
  const googleBtn = (
    <button disabled={busy || !a.ready} onClick={signIn}
      className="w-full h-12 rounded-xl bg-[#ffffff] text-[#1f1f1f] border border-[#dadce0] font-semibold flex items-center justify-center gap-3 disabled:opacity-50 active:scale-[0.98] transition">
      <GoogleG />{busy ? 'Signing in…' : 'Continue with Google'}
    </button>
  );
  const signOutBtn = <Button variant="danger" size="sm" icon={LogOut} onClick={() => signOutAccount()}>Sign out</Button>;
  const status = a.syncing
    ? <><RefreshCw className="w-3.5 h-3.5 animate-spin" />Syncing your progress…</>
    : <><CloudCheck className="w-3.5 h-3.5 text-green" />Progress saved to your Google account{a.syncedAt ? ` · ${timeAgo(a.syncedAt)}` : ''}</>;

  if (compact) {
    if (a.account) {
      return (
        <div>
          <div className="flex items-center gap-3">
            <GoogleG className="w-5 h-5 shrink-0" />
            <div className="min-w-0 flex-1 text-sm"><div className="text-mute text-xs">Signed in with Google</div><div className="font-medium truncate">{a.account.email}</div></div>
            {signOutBtn}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-sub">{status}</div>
          {a.error && <p className="text-xs text-pink mt-2">{a.error}</p>}
        </div>
      );
    }
    return (
      <div>
        <p className="text-sm text-sub mb-3">Sign in to save your progress and use your Google name and photo. Play on any device.</p>
        {googleBtn}
        {a.error && <p className="text-xs text-pink mt-2">{a.error}</p>}
      </div>
    );
  }

  if (a.account) {
    return (
      <Card className="p-4">
        <div className="flex items-center gap-3">
          {a.account.photo ? <img src={a.account.photo} alt="" referrerPolicy="no-referrer" className="w-11 h-11 rounded-full" /> : <div className="w-11 h-11 rounded-full bg-white/10 grid place-items-center"><GoogleG /></div>}
          <div className="min-w-0 flex-1">
            <div className="font-semibold truncate">{a.account.name ?? 'Signed in'}</div>
            <div className="text-xs text-sub truncate">{a.account.email}</div>
          </div>
          {signOutBtn}
        </div>
        <div className="mt-3 flex items-center gap-2 text-xs text-sub">
          {status}
        </div>
        {a.error && <p className="text-xs text-pink mt-2">{a.error}</p>}
      </Card>
    );
  }
  return (
    <Card className="p-4">
      <div className="text-sm text-sub">Sign in to keep your progress safe and continue on any phone, tablet or computer — the website, the Android app and games.baniantreee.com share it.</div>
      <button disabled={busy || !a.ready} onClick={async () => { setBusy(true); await signInWithGoogle(); setBusy(false); }}
        className="btn-3d mt-3 w-full h-12 rounded-xl bg-[#ffffff] text-[#1f1f1f] border border-[#dadce0] font-semibold flex items-center justify-center gap-3 disabled:opacity-50 transition">
        <GoogleG />{busy ? 'Signing in…' : 'Continue with Google'}
      </button>
      {a.error && <p className="text-xs text-pink mt-2">{a.error}</p>}
    </Card>
  );
}
