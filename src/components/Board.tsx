'use client';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Bomb, Lock, Snowflake, Sparkles } from 'lucide-react';
import type { Dir, GameState, MoveResult, Tile } from '@/engine';
import { cx } from './ui';
import { isLite, sampleMoveFrames } from '@/lib/perf';

export interface BoardHandle { burst: (index: number, value: number) => void; shatter: (index: number, value: number, strong?: boolean) => void; shake: () => void }

interface Props {
  state: GameState;
  last: MoveResult | null;
  onMove?: (d: Dir) => void;
  hint?: Dir | null;
  skin?: string;
  tiles?: string;
  compact?: boolean;
  dim?: boolean;
  label?: string;
}

const TILE_COLORS: Record<number, string> = { 2: '#00F5FF', 4: '#00F5FF', 8: '#276BFF', 16: '#4a47ff', 32: '#9D4EDD', 64: '#C77DFF', 128: '#ff3bd4', 256: '#FF2E93', 512: '#FF8A00', 1024: '#FFD700', 2048: '#FFF3B0' };
/** Body colours of the jelly tiles (keep in step with --jm in globals.css). */
const JELLY: Record<number, string> = { 2: '#8b45f5', 4: '#1f9df0', 8: '#fb4ba4', 16: '#ff8413', 32: '#22b84f', 64: '#f03434', 128: '#ffce1a', 256: '#12b3a0', 512: '#cf34e6', 1024: '#3350d8', 2048: '#262634' };
const jellyLook = () => ['minimal', 'candy'].includes(document.documentElement.dataset.look ?? '');
export const tileColor = (v: number) => TILE_COLORS[v] ?? '#FF2E93';

/** Tilt light: the phone's orientation moves the glass reflection on every board.
 *  iOS asks for motion permission, which must come from a tap, so it is requested on the first tap. */
let tiltStarted = false;
function startTilt() {
  if (tiltStarted || typeof window === 'undefined') return;
  tiltStarted = true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const step = () => {
    if (document.documentElement.dataset.motion === 'reduced' || isLite()) { raf = 0; return; }
    cx += (tx - cx) * 0.18; cy += (ty - cy) * 0.18;
    document.querySelectorAll<HTMLElement>('.board').forEach((b) => { b.style.setProperty('--gx', cx.toFixed(3)); b.style.setProperty('--gy', cy.toFixed(3)); });
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.02 ? requestAnimationFrame(step) : 0;
  };
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const on = (e: DeviceOrientationEvent) => {
    if (e.gamma == null || e.beta == null) return;
    if (isLite()) return; // every tilt change repaints all tiles: too heavy for slower phones
    const nx = clamp(e.gamma / 30), ny = clamp((e.beta - 40) / 30);
    if (Math.abs(nx - tx) + Math.abs(ny - ty) < 0.03) return; // ignore sensor jitter
    tx = nx; ty = ny;
    if (!raf) raf = requestAnimationFrame(step);
  };
  const listen = () => window.addEventListener('deviceorientation', on);
  const DOE = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') {
    const ask = () => {
      window.removeEventListener('touchend', ask); window.removeEventListener('click', ask);
      DOE.requestPermission!().then((r) => { if (r === 'granted') listen(); }).catch(() => {});
    };
    window.addEventListener('touchend', ask); window.addEventListener('click', ask);
  } else listen();
}

export const Board = forwardRef<BoardHandle, Props>(function Board({ state, last, onMove, hint, skin = 'default', tiles = 'neon', compact, dim, label }, ref) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [px, setPx] = useState(0);
  const [expired, setExpired] = useState<MoveResult | null>(null);
  const prevTiles = useRef<Map<number, Tile>>(new Map());
  const [shaking, setShaking] = useState(false);
  const n = state.size;

  useEffect(() => { startTilt(); }, []);
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setPx(el.clientWidth));
    ro.observe(el);
    setPx(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Tiles consumed by the last merge stay on screen (same key, same list) just long
  // enough to slide into place. prevTiles still holds the previous board during render.
  const ghosts: { tile: Tile; to: number; shatter?: boolean }[] = last?.moved && expired !== last
    ? [
      ...last.motions.filter((m) => m.gone).map((m) => ({ tile: prevTiles.current.get(m.id)!, to: m.to })).filter((g) => g.tile),
      // clear-out: removed tiles stay a moment to crack and break apart
      ...(last.swept?.tiles ?? []).map((t) => ({ tile: { id: t.id, v: t.v, k: 'n' as const }, to: t.at, shatter: true })),
    ]
    : [];
  useEffect(() => {
    const map = new Map<number, Tile>();
    state.cells.forEach((c) => c && map.set(c.id, c));
    prevTiles.current = map;
    if (!last?.moved) return;
    sampleMoveFrames();
    const t = setTimeout(() => setExpired(last), last.swept ? 560 : 170);
    return () => clearTimeout(t);
  }, [state, last]);

  const gapPct = compact ? 0.025 : 0.03;
  const gap = px * gapPct;
  const cell = n ? (px - gap * (n + 1)) / n : 0;
  const pos = (i: number) => ({ x: gap + (i % n) * (cell + gap), y: gap + Math.floor(i / n) * (cell + gap) });

  // ── particles (canvas, only animates while sparks are alive) ──
  // Drawn at the device pixel ratio (capped at 3) so sparks stay crisp on HiDPI phones.
  // Additive blending replaces per-particle shadowBlur, which is slow on low-end Android.
  const [dpr, setDpr] = useState(2);
  useEffect(() => { setDpr(Math.min(isLite() ? 1.5 : 3, Math.max(1, window.devicePixelRatio || 1))); }, []);
  const sparks = useRef<{ x: number; y: number; vx: number; vy: number; life: number; color: string; r: number }[]>([]);
  const rings = useRef<{ x: number; y: number; r: number; max: number; life: number; color: string }[]>([]);
  // glass shards: small bright triangles that spin and fall
  const shards = useRef<{ x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; s: number; color: string; drop?: boolean }[]>([]);
  const raf = useRef<number | null>(null);
  const tick = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    const k = c.width / Math.max(1, px);
    ctx.globalCompositeOperation = 'lighter';
    rings.current = rings.current.filter((r) => r.life > 0);
    for (const r of rings.current) {
      r.r += (r.max - r.r) * 0.18; r.life -= 0.05;
      ctx.globalAlpha = Math.max(0, r.life) * 0.8;
      ctx.strokeStyle = r.color; ctx.lineWidth = 2.5 * k * r.life + 0.5 * k;
      ctx.beginPath(); ctx.arc(r.x * k, r.y * k, r.r * k, 0, Math.PI * 2); ctx.stroke();
    }
    sparks.current = sparks.current.filter((p) => p.life > 0);
    for (const p of sparks.current) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.vx *= 0.985; p.life -= 0.022;
      const a = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.28;
      ctx.beginPath(); ctx.arc(p.x * k, p.y * k, p.r * 2.6 * k, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(p.x * k, p.y * k, p.r * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    shards.current = shards.current.filter((p) => p.life > 0);
    for (const p of shards.current) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.98; p.rot += p.vr; p.life -= 0.024;
      const a = Math.max(0, p.life);
      ctx.save();
      ctx.translate(p.x * k, p.y * k); ctx.rotate(p.rot);
      const z = p.s * k;
      if (p.drop) { // jelly: a round drop with a wet highlight
        ctx.rotate(-p.rot);
        ctx.globalAlpha = Math.min(1, a * 1.6); ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, 0, z * 0.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.beginPath(); ctx.arc(-z * 0.25, -z * 0.3, z * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.restore(); continue;
      }
      ctx.beginPath(); ctx.moveTo(0, -z); ctx.lineTo(z * 0.8, z * 0.7); ctx.lineTo(-z * 0.6, z * 0.5); ctx.closePath();
      ctx.globalAlpha = a * 0.55; ctx.fillStyle = p.color; ctx.fill();
      ctx.globalAlpha = a * 0.95; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.8 * k; ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    raf.current = sparks.current.length || rings.current.length || shards.current.length ? requestAnimationFrame(tick) : null;
  };
  useImperativeHandle(ref, () => ({
    burst(index, value) {
      if (!px) return;
      if (typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced')) return;
      const p = pos(index);
      const cxp = p.x + cell / 2, cyp = p.y + cell / 2;
      const big = value >= 2048;
      const lite = isLite();
      const count = Math.round((big ? 90 : value >= 512 ? 36 : value >= 128 ? 18 : 7) * (lite ? 0.4 : 1));
      const color = tileColor(value);
      if (rings.current.length < 12) rings.current.push({ x: cxp, y: cyp, r: cell * 0.35, max: cell * (big ? 1.4 : value >= 128 ? 0.95 : 0.72), life: 1, color: big ? '#FFF3B0' : color });
      const room = 260 - sparks.current.length;
      for (let i = 0; i < Math.min(count, room); i++) {
        const a = Math.random() * Math.PI * 2, sp = (big ? 3.4 : value >= 128 ? 2.2 : 1.5) * (0.4 + Math.random());
        sparks.current.push({ x: cxp, y: cyp, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: value >= 128 ? 1 : 0.7, color: big ? ['#FFD700', '#00F5FF', '#FF2E93', '#fff'][i % 4] : color, r: (value >= 128 ? 1.2 : 0.9) + Math.random() * 2 });
      }
      if (!raf.current) raf.current = requestAnimationFrame(tick);
    },
    shatter(index, value, strong) {
      if (!px) return;
      if (typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced')) return;
      const p = pos(index);
      const cxp = p.x + cell / 2, cyp = p.y + cell / 2;
      const count = isLite() ? (strong ? 6 : 2) : strong ? 14 : 5;
      const room = 220 - shards.current.length;
      const drop = jellyLook();
      const color = drop ? JELLY[value] ?? '#ff4f9a' : tileColor(value);
      for (let i = 0; i < Math.min(count, room); i++) {
        const a = Math.random() * Math.PI * 2, sp = (strong ? 2.6 : 1.4) * (0.5 + Math.random());
        shards.current.push({
          x: cxp + Math.cos(a) * cell * 0.2, y: cyp + Math.sin(a) * cell * 0.2,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (strong ? 1.6 : 0.8),
          rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, life: strong ? 1 : 0.6,
          s: cell * (strong ? 0.07 + Math.random() * 0.07 : 0.04 + Math.random() * 0.04), color: drop || i % 3 === 0 ? color : '#e8f6ff', drop,
        });
      }
      if (!raf.current) raf.current = requestAnimationFrame(tick);
    },
    shake() { setShaking(true); setTimeout(() => setShaking(false), 380); },
  }));
  useEffect(() => () => { if (raf.current) cancelAnimationFrame(raf.current); }, []);

  // ── swipe ──
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => { start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
  const finish = (x: number, y: number) => {
    const s = start.current;
    start.current = null;
    if (!s || !onMove) return;
    const dx = x - s.x, dy = y - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    onMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  };
  const onMoveP = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s) return;
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 46) finish(e.clientX, e.clientY);
  };

  const mergedSet = new Set(last?.mergedIds ?? []);
  const spawnSet = new Set(last?.spawnedIds ?? []);
  const fontFor = (v: number) => {
    const d = String(v).length;
    return cell * (d <= 2 ? 0.46 : d === 3 ? 0.38 : d === 4 ? 0.3 : 0.25);
  };
  const HintIcon = hint ? { up: ArrowUp, down: ArrowDown, left: ArrowLeft, right: ArrowRight }[hint] : null;

  const renderTile = (t: Tile, at: number, gone = false, shatter = false) => {
    const p = pos(at);
    const special = t.k !== 'n';
    const cls = special ? `t-sp t-${t.k}` : t.v > 2048 ? 't-max' : `t-${t.v}`;
    return (
      <div key={t.id} className={cx('tile', cls, gone && 'tile-gone', shatter && 'tile-shatter', !gone && mergedSet.has(t.id) && 'tile-merged', !gone && spawnSet.has(t.id) && 'tile-new')}
        style={{ width: cell, height: cell, transform: `translate3d(${p.x}px, ${p.y}px, 0)`, fontSize: fontFor(t.v || 2), zIndex: gone ? 1 : 2 }}
        aria-label={special ? t.k : String(t.v)}>
        <div className="tile-inner">
          {t.k === 'n' && <i className="tile-glass" aria-hidden />}
          {t.k === 'n' && <span className="tile-num">{t.v}</span>}
          {t.k === 'n' && t.x2 && <span className="x2-badge">×2</span>}
          {t.k === 'lock' && <div className="grid place-items-center gap-[6%]"><Lock style={{ width: cell * 0.34, height: cell * 0.34 }} /><span className="flex gap-1">{Array.from({ length: t.c ?? 1 }, (_, i) => <i key={i} className="block rounded-full bg-sub" style={{ width: cell * 0.07, height: cell * 0.07 }} />)}</span></div>}
          {t.k === 'ice' && <div className="grid place-items-center"><Snowflake className="absolute opacity-30" style={{ width: cell * 0.8, height: cell * 0.8 }} /><span className="relative">{t.v}</span><span className="absolute bottom-[8%] text-[0.3em] font-display">{t.c}</span></div>}
          {t.k === 'bomb' && <Bomb style={{ width: cell * 0.46, height: cell * 0.46 }} />}
          {t.k === 'wild' && <Sparkles style={{ width: cell * 0.46, height: cell * 0.46 }} />}
          {t.k === 'mystery' && <div className="grid place-items-center"><span className="font-display" style={{ fontSize: cell * 0.44 }}>?</span><span className="absolute bottom-[8%] text-[0.3em] font-display">{t.c}</span></div>}
        </div>
      </div>
    );
  };

  return (
    <div className={cx('relative w-full', shaking && 'shake')}>
      <div ref={boxRef} role="application" aria-label={label ?? `Game board, score ${state.score}`} data-skin={skin} data-tiles={tiles}
        className={cx('board relative w-full aspect-square overflow-hidden', compact ? 'rounded-xl' : 'rounded-[22px]', dim && 'opacity-60')}
        onPointerDown={onDown} onPointerMove={onMoveP} onPointerUp={(e) => finish(e.clientX, e.clientY)} onPointerCancel={() => (start.current = null)}>
        {px > 0 && Array.from({ length: n * n }, (_, i) => {
          const p = pos(i);
          return <div key={'s' + i} className="cell-slot absolute" style={{ width: cell, height: cell, transform: `translate(${p.x}px, ${p.y}px)` }} />;
        })}
        {px > 0 && [
          ...ghosts.map((g) => renderTile(g.tile, g.to, true, g.shatter)),
          ...state.cells.map((t, i) => (t ? renderTile(t, i) : null)),
        ]}
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none z-10" width={Math.round(px * dpr)} height={Math.round(px * dpr)} />
        {HintIcon && (
          <div className="absolute inset-0 z-20 grid place-items-center pointer-events-none">
            <div className="rounded-full p-4 bg-black/50 border-2 border-[color:var(--accent)] glow-pulse" style={{ boxShadow: '0 0 30px var(--accent)' }}>
              <HintIcon className="w-12 h-12 text-[color:var(--accent)]" strokeWidth={3} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
