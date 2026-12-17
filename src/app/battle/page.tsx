'use client';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Swords, Users, KeyRound, Bot, Eye, Loader2, X, History, Radio } from 'lucide-react';
import { AI_LEVELS } from '@/engine';
import { Avatar, Button, Card, Chip, Empty, Rail, SectionTitle, cx, fmt, timeAgo, useToast, myPhoto } from '@/components/ui';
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
  useEffect(() => { if (!(matchId || watch)) router.replace('/play/'); }, [matchId, watch, router]);
  if ((matchId || watch) && user) {
    return <div className="-mx-4 lg:-mx-8 -mt-5"><OnlineMatch matchId={(matchId || watch)!} userId={user.id} spectate={!!watch} onExit={() => router.push('/play/')} /></div>;
  }
  return null;
}

export default function BattlePage() { return <Suspense><Battle /></Suspense>; }
