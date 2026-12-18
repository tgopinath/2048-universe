'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Trophy, Layers, Gamepad2, Percent, Sparkles, Clock, Map as MapIcon, Medal, UserX } from 'lucide-react';
import { Avatar, Button, Card, Empty, Stat, flag, fmt, fmtDuration, timeAgo } from '@/components/ui';
import { decodeSnap, type Snapshot } from '@/lib/share-card';

function PublicProfile() {
  const q = useSearchParams();
  const [snap, setSnap] = useState<Snapshot | null | undefined>(undefined);
  useEffect(() => setSnap(decodeSnap(q.get('d') ?? '')), [q]);
  if (snap === undefined) return <div className="h-[50vh]" />;
  if (!snap) return <Card><Empty icon={UserX} title="Profile link not valid" body="This shared profile link is incomplete." action={<Button href="/">Open 2048 Universe</Button>} /></Card>;
  return (
    <div className="max-w-3xl mx-auto grid gap-5">
      <Card hi className="p-6 text-center">
        <Avatar id={snap.a} size={88} className="mx-auto" />
        <h1 className="font-display font-black text-2xl mt-3">{snap.n} <span className="text-xl">{flag(snap.c)}</span></h1>
        <div className="text-sm text-sub mt-1">Level {snap.lv} · {fmt(snap.xp)} XP · snapshot {timeAgo(snap.ts)}</div>
      </Card>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="High score" value={fmt(snap.bs)} icon={Trophy} color="#FFD700" />
        <Stat label="High tile" value={String(snap.bt || '—')} icon={Layers} color="#FF2E93" />
        <Stat label="Games" value={fmt(snap.g)} icon={Gamepad2} />
        <Stat label="Win rate" value={`${snap.g ? Math.round((snap.w / snap.g) * 100) : 0}%`} icon={Percent} />
        <Stat label="Merges" value={fmt(snap.m)} icon={Sparkles} color="#39FF14" />
        <Stat label="Playtime" value={fmtDuration(snap.pt)} icon={Clock} />
        <Stat label="Levels" value={`${snap.lc}/2,600`} icon={MapIcon} color="#9D4EDD" />
        <Stat label="Achievements" value={String(snap.ach)} icon={Medal} color="#FFD700" />
      </div>
      <p className="text-xs text-mute text-center">Shared player snapshot. Verified online ranks are on the leaderboards.</p>
      <div className="text-center"><Button href="/challenge/">Challenge {snap.n}</Button></div>
    </div>
  );
}
export default function Page() { return <Suspense><PublicProfile /></Suspense>; }
