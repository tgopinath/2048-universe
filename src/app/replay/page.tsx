'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Play, Pause, SkipBack, SkipForward, Rewind, FastForward, Film, Ghost } from 'lucide-react';
import { move, newGame, decodeMoves, type GameState, type MoveResult } from '@/engine';
import { Board } from '@/components/Board';
import { Button, Chip, Empty, cx, fmt, fmtDuration, timeAgo } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { modeKey } from '@/lib/progression';

function Replay() {
  const q = useSearchParams();
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const session = mounted ? p.sessions.find((s) => s.id === q.get('id')) : undefined;
  const frames = useMemo(() => {
    if (!session) return [];
    const cfg = session.config;
    let s = newGame(cfg.rules, cfg.seed);
    const out: { state: GameState; last: MoveResult | null }[] = [{ state: s, last: null }];
    for (const d of decodeMoves(session.moves)) { const r = move(s, d, cfg.rules); if (!r.moved) break; s = r.state; out.push({ state: s, last: r }); }
    return out;
  }, [session]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing) return;
    if (i >= frames.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => x + 1), 380 / speed);
    return () => clearTimeout(t);
  }, [playing, i, frames.length, speed]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(frames.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      if (e.key === ' ') { e.preventDefault(); setPlaying((v) => !v); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [frames.length]);

  if (!mounted) return <div className="h-dvh" />;
  if (!session) return <div className="pt-24 px-4"><Empty icon={Film} title="Replay not found" body="Replays are kept for your last 300 games on this device." action={<Button href="/stats/">Back</Button>} /></div>;
  const f = frames[Math.min(i, frames.length - 1)];
  const lastDir = f.last ? decodeMoves(session.moves)[i - 1] : null;

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 pb-8" style={{ paddingTop: 'calc(10px + var(--safe-top))' }}>
      <div className="flex items-center gap-2 h-12">
        <a href="/" aria-label="Back" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back(); } }} className="w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/5 text-sub"><ArrowLeft className="w-5 h-5" /></a>
        <div className="flex-1 text-center"><div className="font-display text-[13px] font-bold tracking-[0.18em] uppercase">Replay · {session.title}</div><div className="text-[11px] text-mute font-hud">{timeAgo(session.ts)} · {fmtDuration(session.durationSec)} · {session.result.toUpperCase()}</div></div>
        <div className="w-11" />
      </div>
      <div className="grid grid-cols-3 gap-2 mt-2 text-center">
        <div className="glass rounded-2xl py-2"><div className="text-[10px] font-hud font-bold tracking-widest text-mute">SCORE</div><div className="font-hud font-bold text-xl">{fmt(f.state.score)}</div></div>
        <div className="glass rounded-2xl py-2"><div className="text-[10px] font-hud font-bold tracking-widest text-mute">MOVE</div><div className="font-hud font-bold text-xl">{i}/{frames.length - 1}</div></div>
        <div className="glass rounded-2xl py-2"><div className="text-[10px] font-hud font-bold tracking-widest text-mute">TILE</div><div className="font-hud font-bold text-xl">{f.state.maxTile}</div></div>
      </div>
      <div className="mt-3"><Board state={f.state} last={playing || i > 0 ? f.last : null} skin={p.profile.boardSkin} tiles={p.profile.tileSkin} /></div>
      <div className="flex items-center justify-center gap-2 mt-2 h-6 text-xs text-sub">{lastDir && <Chip>Swiped {lastDir}</Chip>}{f.last?.gain ? <Chip color="#39FF14">+{f.last.gain}</Chip> : null}</div>
      <input type="range" min={0} max={frames.length - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} className="w-full mt-2 accent-[#00F5FF] h-6" aria-label="Scrub replay" />
      <div className="flex items-center justify-center gap-2 mt-2">
        <Ctl label="Start" icon={SkipBack} onClick={() => { setI(0); setPlaying(false); }} />
        <Ctl label="Back" icon={Rewind} onClick={() => setI(Math.max(0, i - 1))} />
        <button onClick={() => { if (i >= frames.length - 1) setI(0); setPlaying(!playing); }} aria-label={playing ? 'Pause' : 'Play'} className="w-16 h-16 rounded-2xl grid place-items-center btn-neon">{playing ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7" />}</button>
        <Ctl label="Forward" icon={FastForward} onClick={() => setI(Math.min(frames.length - 1, i + 1))} />
        <Ctl label="End" icon={SkipForward} onClick={() => { setI(frames.length - 1); setPlaying(false); }} />
      </div>
      <div className="flex justify-center gap-1 mt-3">{[0.5, 1, 2, 4].map((s) => <button key={s} onClick={() => setSpeed(s)} className={cx('h-9 px-3 rounded-lg text-sm font-hud font-bold', speed === s ? 'bg-[color:var(--accent)]/15 text-[color:var(--accent)]' : 'text-sub')}>{s}×</button>)}</div>
      {['classic', 'survival'].includes(session.mode) || session.mode === 'time' ? <div className="mt-5 text-center"><Button variant="outline" icon={Ghost} href={`/game/?m=ghost&k=${modeKey(session)}`}>Race my best ghost</Button></div> : null}
    </div>
  );
}
function Ctl({ label, icon: Icon, onClick }: { label: string; icon: typeof Play; onClick: () => void }) {
  return <button aria-label={label} onClick={onClick} className="w-12 h-12 rounded-xl glass grid place-items-center text-sub hover:text-white"><Icon className="w-5 h-5" /></button>;
}
export default function Page() { return <Suspense><Replay /></Suspense>; }
