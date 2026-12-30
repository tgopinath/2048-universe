'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { GameScreen } from '@/components/GameScreen';
import { buildGame } from '@/lib/catalog';
import { Button, Empty } from '@/components/ui';
import { Ghost } from 'lucide-react';
import { ModeGate } from '@/components/ModeUnlock';
import { usePlayer } from '@/lib/store';
import { lockIdOf } from '@/lib/economy';

function Game() {
  const q = useSearchParams();
  const router = useRouter();
  const key = q.toString();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // seeds and saved data only exist on the client — never prerender a board
  const inv = usePlayer().inventory;
  const lock = lockIdOf(new URLSearchParams(key).get('m') ?? 'classic');
  const owned = !lock || inv.includes(lock), big = inv.includes('mode:bigboards'); // rebuild the game once its mode is bought
  const built = useMemo(() => (mounted ? buildGame(new URLSearchParams(key)) : null), [key, mounted, owned, big]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!built) return <div className="h-dvh" />;
  if (built.locked) return <div style={{ paddingTop: 'var(--safe-top)' }}><ModeGate mode={built.locked}>{null}</ModeGate></div>;
  if (built.error) return <div className="pt-24"><Empty icon={Ghost} title="Can't start this game" body={built.error} action={<Button href={built.backHref}>Back</Button>} /></div>;
  return <GameScreen key={key + built.config.seed} config={built.config} opponent={built.opponent} backHref={built.backHref} onNext={built.next ? () => { const nb = buildGame(new URLSearchParams(built.next!.split('?')[1] ?? '')); if (built.next!.startsWith('/game/') && !nb.error) { try { sessionStorage.setItem('u2048-skip-brief', '1'); } catch {} } router.push(built.next!.startsWith('/game/') && nb.error ? nb.backHref : built.next!); } : undefined} nextLabel={built.nextLabel} />;
}

export default function GamePage() {
  return <Suspense fallback={<div className="h-dvh" />}><Game /></Suspense>;
}
