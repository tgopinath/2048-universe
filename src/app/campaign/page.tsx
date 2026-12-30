'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { goalText, limitText, twistText } from '@/lib/rules-text';
import { levelUnlocked, worldStars, WORLD_STAR_GATE } from '@/lib/levels';
import { Lock, Star, Skull, Play, Timer, Footprints, Target, Gift, Flame } from 'lucide-react';
import { Button, Chip, Modal, Progress, cx, fmt } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { ModeGate } from '@/components/ModeUnlock';
import { WORLD_COUNT, LEVEL_COUNT, worldAt, levelConfig, todayKey } from '@/engine';
import { ACHIEVEMENTS, COSMETICS, JOURNEY_REWARDS } from '@/lib/progression';

const W = 340, ROW = 64;
const nodeX = (i: number) => [70, 170, 270, 220, 120, 70, 170, 270, 220, 170][i];

function Campaign() {
  const p = usePlayer();
  const [open, setOpen] = useState<number | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const done = (l: number) => (p.levels[l]?.stars ?? 0) > 0;
  const unlocked = (l: number) => levelUnlocked(p, l);
  const current = useMemo(() => { for (let l = 1; l <= LEVEL_COUNT; l++) if (!done(l)) return l; return LEVEL_COUNT; }, [p.levels]); // eslint-disable-line react-hooks/exhaustive-deps
  const totalStars = Object.values(p.levels).reduce((a, l) => a + l.stars, 0);
  const currentRef = useRef<HTMLDivElement>(null);
  // show the worlds reached so far plus the next two (all 260 at once would be thousands of buttons)
  const lastShown = Math.min(WORLD_COUNT, Math.max(3, Math.ceil(current / 10) + 2));
  const shown = useMemo(() => Array.from({ length: lastShown }, (_, i) => worldAt(i + 1)), [lastShown]);
  useEffect(() => { if (mounted) currentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [mounted]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display font-black text-2xl tracking-wider">LEVEL JOURNEY</h1>
        </div>
        <div className="flex gap-2"><Chip color="#FFD700"><Star className="w-3 h-3 fill-current" />{mounted ? fmt(totalStars) : 0}/{fmt(LEVEL_COUNT * 3)}</Chip><Chip>{mounted ? fmt(Object.keys(p.levels).length) : 0}/{fmt(LEVEL_COUNT)} cleared</Chip></div>
      </div>
      <p className="text-sm text-sub mt-2">{WORLD_COUNT} worlds, each harder than the last. Earn {WORLD_STAR_GATE} of 30 stars to open the next.</p>
      {mounted && (() => {
        const j = p.journey, today = todayKey(), y = todayKey(new Date(Date.now() - 864e5));
        const alive = j && (j.lastDay === today || j.lastDay === y) ? j.streak : 0;
        const next = JOURNEY_REWARDS.find(([n]) => n > alive);
        return (
          <div className="mt-3 glass rounded-2xl px-4 py-3 flex items-center gap-3">
            <Flame className={cx('w-7 h-7 shrink-0', alive ? 'text-[#ff7a00]' : 'text-mute')} />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{alive ? `${alive}-day Journey streak` : 'Start a Journey streak'}</div>
              <div className="text-xs text-sub">{j?.lastDay === today ? 'Done for today — come back tomorrow.' : 'Clear one level today to keep it going.'}{next ? ` Reach ${next[0]} days for +${next[1]} gems.` : ''}</div>
            </div>
          </div>
        );
      })()}

      <div className="grid gap-6 mt-6">
        {shown.map((w) => {
          const first = (w.id - 1) * 10 + 1;
          const cleared = Array.from({ length: 10 }, (_, i) => done(first + i)).filter(Boolean).length;
          const locked = !unlocked(first);
          const reward = ACHIEVEMENTS.find((a) => a.id === `world-${w.id}`)?.reward;
          return (
            <section key={w.id} className={cx('glass rounded-3xl overflow-hidden relative', locked && 'opacity-80')} style={{ borderColor: `color-mix(in srgb, ${w.hue} 30%, transparent)` }}>
              <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(600px 260px at 90% 0%, color-mix(in srgb, ${w.hue} 18%, transparent), transparent 70%)` }} />
              <div className="relative grid md:grid-cols-[1fr_360px] gap-4 p-5">
                <div>
                  <div className="text-[11px] font-hud font-bold tracking-[0.3em] uppercase" style={{ color: w.hue }}>World {w.id} · {w.tier}</div>
                  <h2 className="font-display font-black text-xl tracking-wider mt-1">{w.name}</h2>
                  <div className="flex flex-wrap gap-2 mt-3"><Chip color={w.hue}>{w.mechanic}</Chip>{reward && <Chip color="#FFD700"><Gift className="w-3 h-3" />{COSMETICS.find((c) => c.id === reward)?.name}</Chip>}</div>
                  <div className="mt-4 max-w-xs"><div className="flex justify-between text-xs text-mute font-hud mb-1"><span>PROGRESS</span><span>{mounted ? cleared : 0}/10</span></div><Progress value={mounted ? cleared / 10 : 0} color={`linear-gradient(90deg, ${w.hue}, #9D4EDD)`} /></div>
                  {w.id > 1 && (() => {
                    const have = worldStars(p, w.id - 1), bossDone = done(first - 1);
                    if (!locked) return null;
                    return (
                      <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-sub">
                        <div className="flex items-center gap-1.5 font-semibold text-white"><Lock className="w-3.5 h-3.5" />To open World {w.id}</div>
                        <div className="mt-1 flex items-center gap-1.5">{bossDone ? '✓' : '○'} Beat the World {w.id - 1} boss</div>
                        <div className="mt-0.5 flex items-center gap-1.5">{have >= WORLD_STAR_GATE ? '✓' : '○'} Earn {WORLD_STAR_GATE}★ in World {w.id - 1} <span className="text-mute">({mounted ? have : 0}/{WORLD_STAR_GATE})</span></div>
                      </div>
                    );
                  })()}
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
                            color: undefined,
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
        {mounted && lastShown < WORLD_COUNT && (
          <div className="glass rounded-3xl p-5 text-center">
            <div className="font-display font-black text-lg tracking-wider">{fmt(WORLD_COUNT - lastShown)} more worlds ahead</div>
            <p className="text-sm text-sub mt-1">Harder targets, bigger boards and fewer undos with every world.</p>
          </div>
        )}
      </div>
      {open && <LevelSheet level={open} onClose={() => setOpen(null)} best={p.levels[open]?.best} stars={p.levels[open]?.stars ?? 0} />}
    </div>
  );
}

function LevelSheet({ level, onClose, best, stars }: { level: number; onClose: () => void; best?: number; stars: number }) {
  const cfg = levelConfig(level);
  return (
    <Modal open onClose={onClose} title={cfg.title}>
      <div className="flex justify-center gap-1 mb-3">{[1, 2, 3].map((s) => <Star key={s} className={cx('w-6 h-6', s <= stars ? 'text-gold fill-gold' : 'text-white/15')} />)}</div>
      <div className="grid gap-2 text-sm">
        <Row icon={Target} k="Goal" v={goalText(cfg)} />
        <Row icon={cfg.timeLimit ? Timer : Footprints} k="Limit" v={limitText(cfg)} />
        <Row icon={Skull} k="Twist" v={twistText(cfg).join(' · ') || 'None — plain 2048 rules'} />
        <Row icon={Star} k="Best" v={best ? fmt(best) : '—'} />
      </div>
      <Button href={`/game/?m=level&l=${level}`} icon={Play} size="lg" className="w-full mt-5">Play level {level}</Button>
    </Modal>
  );
}
function Row({ icon: Icon, k, v }: { icon: typeof Star; k: string; v: string }) {
  return <div className="flex items-start gap-3 glass rounded-xl px-3 py-2.5"><Icon className="w-4 h-4 mt-0.5 text-[color:var(--accent)] shrink-0" /><span className="text-mute w-24 shrink-0">{k}</span><span className="font-medium">{v}</span></div>;
}

export default function GatedCampaign() { return <ModeGate mode="level"><Campaign /></ModeGate>; }
