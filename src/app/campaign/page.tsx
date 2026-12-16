'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Star, Skull, Play, Timer, Footprints, Target, Gift } from 'lucide-react';
import { Button, Chip, Modal, Progress, cx, fmt } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { WORLDS, levelConfig, objectiveProgress, newGame, fmtSec, type GameConfig } from '@/engine';
import { ACHIEVEMENTS, COSMETICS } from '@/lib/progression';

const W = 340, ROW = 64;
const nodeX = (i: number) => [70, 170, 270, 220, 120, 70, 170, 270, 220, 170][i];

export default function Campaign() {
  const p = usePlayer();
  const [open, setOpen] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const done = (l: number) => (p.levels[l]?.stars ?? 0) > 0;
  const unlocked = (l: number) => l === 1 || done(l - 1);
  const current = useMemo(() => { for (let l = 1; l <= 100; l++) if (!done(l)) return l; return 100; }, [p.levels]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalStars = Object.values(p.levels).reduce((a, l) => a + l.stars, 0);
  const currentRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (mounted) currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [mounted]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-black text-2xl tracking-wider">LEVEL JOURNEY</h1>
          <p className="text-sub text-sm mt-1">10 worlds · 100 levels · each world adds a new mechanic and ends in a boss.</p>
        </div>
        <div className="flex gap-2"><Chip color="#FFD700"><Star className="w-3 h-3 fill-current" />{mounted ? totalStars : 0}/300</Chip><Chip>{mounted ? Object.keys(p.levels).length : 0}/100 cleared</Chip></div>
      </div>

      <div className="grid gap-6 mt-6">
        {WORLDS.map((w) => {
          const first = (w.id - 1) * 10 + 1;
          const cleared = Array.from({ length: 10 }, (_, i) => done(first + i)).filter(Boolean).length;
          const locked = !unlocked(first);
          const reward = ACHIEVEMENTS.find((a) => a.id === `world-${w.id}`)?.reward;
          return (
            <section key={w.id} className={cx('glass rounded-3xl overflow-hidden relative', locked && 'opacity-60')} style={{ borderColor: `color-mix(in srgb, ${w.hue} 30%, transparent)` }}>
              <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(600px 260px at 90% 0%, color-mix(in srgb, ${w.hue} 18%, transparent), transparent 70%)` }} />
              <div className="relative grid md:grid-cols-[1fr_360px] gap-4 p-5">
                <div>
                  <div className="text-[11px] font-hud font-bold tracking-[0.3em] uppercase" style={{ color: w.hue }}>World {w.id} · {w.tier}</div>
                  <h2 className="font-display font-black text-xl tracking-wider mt-1">{w.name}</h2>
                  <p className="text-sm text-sub mt-1">{w.blurb}</p>
                  <div className="flex flex-wrap gap-2 mt-3"><Chip color={w.hue}>{w.mechanic}</Chip>{reward && <Chip color="#FFD700"><Gift className="w-3 h-3" />{COSMETICS.find((c) => c.id === reward)?.name}</Chip>}</div>
                  <div className="mt-4 max-w-xs"><div className="flex justify-between text-xs text-mute font-hud mb-1"><span>PROGRESS</span><span>{mounted ? cleared : 0}/10</span></div><Progress value={mounted ? cleared / 10 : 0} color={`linear-gradient(90deg, ${w.hue}, #9D4EDD)`} /></div>
                  {locked && <p className="text-xs text-mute mt-3 flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" />Defeat the World {w.id - 1} boss to enter.</p>}
                </div>
                <div className="relative mx-auto" style={{ width: W, height: ROW * 5 + 40, maxWidth: '100%' }}>
                  <svg className="absolute inset-0" viewBox={`0 0 ${W} ${ROW * 5 + 40}`} width="100%" height="100%" aria-hidden>
                    <polyline fill="none" stroke={w.hue} strokeOpacity=".35" strokeWidth="3" strokeDasharray="6 8"
                      points={Array.from({ length: 10 }, (_, i) => `${nodeX(i)},${30 + Math.floor(i / 2) * ROW + (i % 2) * 22}`).join(' ')} />
                  </svg>
                  {Array.from({ length: 10 }, (_, i) => {
                    const l = first + i, boss = i === 9;
                    const st = p.levels[l]?.stars ?? 0;
                    const ok = mounted && unlocked(l);
                    const isCur = mounted && l === current;
                    const x = nodeX(i), y = 30 + Math.floor(i / 2) * ROW + (i % 2) * 22;
                    const size = boss ? 58 : 44;
                    return (
                      <div key={l} ref={isCur ? currentRef : undefined} className="absolute" style={{ left: `${(x / W) * 100}%`, top: y, transform: 'translate(-50%,-50%)' }}>
                        <button onClick={() => ok && setOpen(l)} disabled={!ok} aria-label={`Level ${l}${boss ? ' boss' : ''}${ok ? '' : ' locked'}`}
                          className={cx('lvl-node relative grid place-items-center rounded-2xl font-hud font-bold transition active:scale-95', ok ? 'text-white' : 'text-mute', !ok ? 'lvl-locked' : st ? 'lvl-done' : 'lvl-open', isCur && 'lvl-cur')}
                          style={{
                            width: size, height: size, ['--hue' as string]: w.hue,
                            background: st ? `linear-gradient(145deg, ${w.hue}, #9D4EDD)` : ok ? '#141432' : '#0c0c20',
                            border: `2px solid ${ok ? w.hue : '#23234a'}`,
                            boxShadow: isCur ? `0 0 0 4px color-mix(in srgb, ${w.hue} 25%, transparent), 0 0 26px ${w.hue}` : st ? `0 0 16px -2px ${w.hue}` : 'none',
                            color: st && w.id === 10 ? '#050510' : undefined,
                          }}>
                          {!ok ? <Lock className="w-4 h-4" /> : boss ? <Skull className="w-6 h-6" /> : <span className={st ? 'text-[#050510]' : ''}>{l}</span>}
                          {isCur && <span className="absolute -top-2 -right-2 w-3 h-3 rounded-full bg-green shadow-[0_0_10px_#39FF14] glow-pulse" />}
                        </button>
                        {st > 0 && <div className="flex justify-center -mt-1 relative">{[1, 2, 3].map((s) => <Star key={s} className={cx('w-3 h-3', s <= st ? 'text-gold fill-gold' : 'text-white/20')} />)}</div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
      {open && <LevelSheet level={open} onClose={() => setOpen(null)} best={p.levels[open]?.best} stars={p.levels[open]?.stars ?? 0} />}
    </div>
  );
}

function describe(cfg: GameConfig) {
  const r = cfg.rules, out: string[] = [];
  out.push(`${r.size}×${r.size} board`);
  if (r.special?.ice) out.push('frozen tiles');
  if (r.special?.lock || r.preset?.length) out.push('locked tiles');
  if (r.lockEvery) out.push(`a lock drops every ${r.lockEvery} moves`);
  if (r.special?.bomb) out.push('bombs');
  if (r.special?.wild) out.push('wildcards');
  if (r.special?.mystery) out.push('mystery tiles');
  if (r.special?.x2) out.push('×2 tiles');
  if (r.reverse) out.push('reversed controls');
  if (r.gravity) out.push('gravity');
  return out;
}

function LevelSheet({ level, onClose, best, stars }: { level: number; onClose: () => void; best?: number; stars: number }) {
  const cfg = levelConfig(level);
  const prog = objectiveProgress(cfg.objective, newGame(cfg.rules, cfg.seed));
  return (
    <Modal open onClose={onClose} title={cfg.title}>
      <div className="flex justify-center gap-1 mb-3">{[1, 2, 3].map((s) => <Star key={s} className={cx('w-6 h-6', s <= stars ? 'text-gold fill-gold' : 'text-white/15')} />)}</div>
      <div className="grid gap-2 text-sm">
        <Row icon={Target} k="Objective" v={prog.label} />
        {cfg.moveLimit && <Row icon={Footprints} k="Move limit" v={String(cfg.moveLimit)} />}
        {cfg.timeLimit && <Row icon={Timer} k="Time limit" v={fmtSec(cfg.timeLimit)} />}
        <Row icon={Skull} k="Mechanics" v={describe(cfg).join(', ')} />
        <Row icon={Star} k="Best" v={best ? fmt(best) : '—'} />
      </div>
      <p className="text-xs text-mute mt-3">Stars: finish with more moves or time left. Undo ×{cfg.undo}, hints ×{cfg.hints}.</p>
      <Button href={`/game/?m=level&l=${level}`} icon={Play} size="lg" className="w-full mt-5">Play level {level}</Button>
    </Modal>
  );
}
function Row({ icon: Icon, k, v }: { icon: typeof Star; k: string; v: string }) {
  return <div className="flex items-start gap-3 glass rounded-xl px-3 py-2.5"><Icon className="w-4 h-4 mt-0.5 text-[color:var(--accent)] shrink-0" /><span className="text-mute w-24 shrink-0">{k}</span><span className="font-medium">{v}</span></div>;
}
