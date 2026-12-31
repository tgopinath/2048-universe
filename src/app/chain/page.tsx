'use client';
/* Chain mode (2248-style): drag one line through touching numbers to join them into one tile. */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, RotateCcw, Link2, Trophy } from 'lucide-react';
import { canExtend, chainValue, newChainGame, playChain, type ChainState } from '@/engine/chain';
import { sfx } from '@/lib/sound';
import { haptic } from '@/lib/platform';
import { ModeGate } from '@/components/ModeUnlock';
import { Button, cx, fmt } from '@/components/ui';
import { Coin, DoubleCoins } from '@/components/Wallet';
import { grant, playCoins } from '@/lib/economy';

const BEST_KEY = 'u2048-chain-best';
const tileClass = (v: number) => (v <= 2048 ? `t-${v}` : 't-max');
const short = (v: number) => (v >= 1_000_000 ? `${Math.round(v / 1_000_000)}M` : v >= 10_000 ? `${Math.round(v / 1000)}K` : String(v));

function ChainPage() {
  const router = useRouter();
  const [st, setSt] = useState<ChainState | null>(null);
  const [path, setPath] = useState<number[]>([]);
  const [pop, setPop] = useState<{ at: number; v: number; k: number } | null>(null);
  const [paid, setPaid] = useState({ coins: 0, extra: 0 });
  const boardRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    let best = 0;
    try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
    setSt(newChainGame(Date.now() | 0, best));
  }, []);
  useEffect(() => { if (st) try { localStorage.setItem(BEST_KEY, String(st.best)); } catch {} }, [st?.best]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Cell under the finger — only near a cell's centre, so diagonal moves don't catch a neighbour. */
  const cellAt = (x: number, y: number): number | null => {
    const el = boardRef.current;
    if (!el || !st) return null;
    const r = el.getBoundingClientRect();
    const cw = r.width / st.cols, ch = r.height / st.rows;
    const c = Math.floor((x - r.left) / cw), row = Math.floor((y - r.top) / ch);
    if (c < 0 || c >= st.cols || row < 0 || row >= st.rows) return null;
    const dx = x - (r.left + (c + 0.5) * cw), dy = y - (r.top + (row + 0.5) * ch);
    return Math.hypot(dx, dy) < cw * 0.42 ? row * st.cols + c : null;
  };

  const extend = (i: number | null) => {
    if (i === null || !st) return;
    setPath((p) => {
      if (p.length >= 2 && p[p.length - 2] === i) return p.slice(0, -1); // slide back to undo the last link
      if (!canExtend(st, p, i)) return p;
      sfx.key();
      return [...p, i];
    });
  };

  const finish = () => {
    dragging.current = false;
    if (!st) return;
    if (path.length >= 2) {
      const r = playChain(st, path);
      if (r) {
        haptic(r.value >= 256 ? 'medium' : 'light');
        if (r.value >= 2048) sfx.milestone();
        setPop({ at: r.at, v: r.value, k: Date.now() });
        setSt(r.state);
        if (r.state.over) { sfx.defeat(); const coins = playCoins(r.state.moves * 4); grant(coins); setPaid({ coins, extra: 0 }); } // a chain is worth about four slides
      }
    }
    setPath([]);
  };

  if (!st) return <div className="h-dvh" />;
  const preview = path.length >= 2 ? chainValue(st, path) : null;
  const center = (i: number) => [((i % st.cols) + 0.5) / st.cols * 100, (Math.floor(i / st.cols) + 0.5) / st.rows * 100];

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 min-h-[100dvh] flex flex-col" style={{ paddingTop: 'calc(10px + var(--safe-top))', paddingBottom: 'calc(24px + var(--safe-bottom))' }}>
      <div className="flex items-center gap-2 h-12">
        <button aria-label="Back" onClick={() => router.push('/play/')} className="play-btn w-11 h-11 grid place-items-center rounded-full"><ArrowLeft className="w-5 h-5" /></button>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <div className="flex-1 min-w-0"><div className="font-display font-black leading-none truncate text-[34px]">Chain</div></div>
        <div className="score-box score-box-score"><div className="score-box-label">Score</div><div className="score-box-num font-hud font-bold tabular-nums">{fmt(st.score)}</div></div>
        <div className="score-box score-box-best"><div className="score-box-label">Best</div><div className="score-box-num font-hud font-bold tabular-nums">{fmt(st.best)}</div></div>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[13px] text-sub min-h-[20px]">
        <Link2 className="w-4 h-4 shrink-0 text-[color:var(--accent)]" />
        {preview ? <span><b className="text-white font-bold">Makes {fmt(preview)}</b> · {path.length} tiles</span>
          : <span className="truncate"><b className="text-white font-bold">Drag</b> through 2 equal numbers, then equal or double</span>}
      </div>

      <div className="my-auto">
        <div className="flex items-center mt-4 mb-2">
          <button onClick={() => { sfx.click(); setSt(newChainGame(Date.now() | 0, st.best)); setPath([]); }} className="text-ctl inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl font-display font-black uppercase tracking-[0.06em] text-[15px] active:scale-95"><RotateCcw className="w-[18px] h-[18px]" strokeWidth={2.6} />Restart</button>
        </div>
        <div className="board relative rounded-[22px] p-2" data-skin="default" data-tiles="neon">
          <div ref={boardRef} className="relative grid gap-2 select-none" style={{ gridTemplateColumns: `repeat(${st.cols}, 1fr)`, touchAction: 'none' }}
            onPointerDown={(e) => { dragging.current = true; (e.target as Element).releasePointerCapture?.(e.pointerId); setPath([]); extend(cellAt(e.clientX, e.clientY)); }}
            onPointerMove={(e) => { if (dragging.current) extend(cellAt(e.clientX, e.clientY)); }}
            onPointerUp={finish} onPointerCancel={finish} onPointerLeave={() => dragging.current && finish()}>
            {st.cells.map((v, i) => (
              <div key={i} className={cx('chain-tile aspect-square rounded-[14px] grid place-items-center font-hud font-bold transition-transform', tileClass(v), path.includes(i) && 'chain-on')}>
                <span className={v >= 1000 ? 'text-[17px]' : 'text-[22px]'}>{short(v)}</span>
              </div>
            ))}
            {path.length > 1 && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                <polyline points={path.map((i) => center(i).join(',')).join(' ')} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 8, opacity: 0.85 }} />
              </svg>
            )}
            <AnimatePresence>
              {pop && (
                <motion.span key={pop.k} className="absolute font-hud font-bold text-lg pointer-events-none text-white" style={{ left: `${center(pop.at)[0]}%`, top: `${center(pop.at)[1]}%`, textShadow: '0 1px 4px rgba(0,0,0,.5)' }}
                  initial={{ x: '-50%', y: '-50%', opacity: 1 }} animate={{ y: '-160%', opacity: 0 }} transition={{ duration: 0.7 }} onAnimationComplete={() => setPop(null)}>+{fmt(pop.v)}</motion.span>
              )}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {st.over && (
              <motion.div className="absolute inset-0 z-10 grid place-items-center rounded-[22px] bg-black/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                <div className="brief-card rounded-[24px] px-6 py-5 text-center w-[260px]">
                  <Trophy className="w-8 h-8 mx-auto text-gold" />
                  <div className="font-display font-black text-xl mt-2">No more chains</div>
                  <div className="font-hud font-bold text-3xl mt-1 tabular-nums">{fmt(st.score)}</div>
                  {paid.coins > 0 && <div className="mt-2 inline-flex items-center gap-1 text-sm font-semibold"><Coin className="w-4 h-4" />+{paid.coins + paid.extra}</div>}
                  {!paid.extra && <DoubleCoins coins={paid.coins} onDoubled={(extra) => setPaid((x) => ({ ...x, extra }))} className="mt-3 w-full !px-2 !text-[13px]" />}
                  <Button icon={RotateCcw} className="w-full mt-4" onClick={() => setSt(newChainGame(Date.now() | 0, st.best))}>Play again</Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default function GatedChainPage() { return <ModeGate mode="chain"><ChainPage /></ModeGate>; }
