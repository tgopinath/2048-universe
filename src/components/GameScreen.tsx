'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Pause, Play, Undo2, Lightbulb, RotateCcw, Volume2, VolumeX, Trophy, Star, Share2, Film, Swords, Home,
  ChevronRight, Timer, Footprints, Target, Ghost, Bot, Zap, Skull,
} from 'lucide-react';
import {
  move, newGame, bestMove, aiPick, AI_LEVELS, replay, objectiveProgress, status as gameStatus, stars as calcStars, timeBonus,
  encodeMoves, decodeMoves, fmtSec, levelWorld, encodeChallenge, todayKey, DAILY_ATTEMPTS,
  type AiLevel, type Dir, type GameConfig, type GameState, type MoveResult,
} from '@/engine';
import { Board, type BoardHandle } from './Board';
import { Button, Chip, Modal, cx, fmt, useToast, fmtDuration } from './ui';
import { sfx, setMusic } from '@/lib/sound';
import { haptic, share, whatsappUrl, publicOrigin } from '@/lib/platform';
import { recordSession, bestSession, modeKey, type Achievement } from '@/lib/progression';
import { usePlayer, update, getData, type Session } from '@/lib/store';
import { submitGame, backendEnabled } from '@/lib/backend';
import { Tutorial } from './Tutorial';

export interface Opponent {
  kind: 'ai' | 'ghost' | 'friend';
  name: string;
  level?: AiLevel;
  /** ghost/friend: their recorded inputs on the same seed */
  moves?: Dir[];
  finalScore?: number;
}

interface Props { config: GameConfig; opponent?: Opponent; backHref?: string; onNext?: () => void; nextLabel?: string }

type Phase = 'countdown' | 'playing' | 'paused' | 'over';

export function GameScreen({ config, opponent, backHref = '/play/', onNext, nextLabel }: Props) {
  const router = useRouter();
  const toast = useToast();
  const player = usePlayer();
  const boardRef = useRef<BoardHandle>(null);
  const timed = !!config.timeLimit || opponent?.kind === 'ai';
  const matchTime = config.timeLimit ?? (opponent?.kind === 'ai' ? 120 : undefined);
  const cfg = useMemo<GameConfig>(() => ({ ...config, timeLimit: matchTime }), [config, matchTime]);

  const [seed, setSeed] = useState(cfg.seed);
  const [state, setState] = useState<GameState>(() => newGame(cfg.rules, cfg.seed));
  const [last, setLast] = useState<MoveResult | null>(null);
  const [history, setHistory] = useState<{ state: GameState; last: MoveResult | null }[]>([]);
  const movesRef = useRef<Dir[]>([]);
  const [undoLeft, setUndoLeft] = useState(cfg.ranked ? 0 : cfg.undo);
  const [hintLeft, setHintLeft] = useState(cfg.ranked ? 0 : cfg.hints);
  const usedUndo = useRef(0), usedHints = useRef(0);
  const [hint, setHint] = useState<Dir | null>(null);
  const [phase, setPhase] = useState<Phase>(timed || cfg.ranked ? 'countdown' : 'playing');
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const elapsedRef = useRef(0);
  const started = useRef(false);
  const [gainPop, setGainPop] = useState<{ v: number; k: number } | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const celebrated = useRef(false);
  const [result, setResult] = useState<null | { outcome: 'won' | 'lost'; session: Session; xp: number; unlocked: Achievement[]; levelUp: boolean; bonus: number; verified?: string }>(null);
  const finished = useRef(false);
  const [wonOnce, setWonOnce] = useState(false);
  const world = cfg.level ? levelWorld(cfg.level) : null;
  const [tutorialOpen, setTutorialOpen] = useState(() => !!(world?.tutorial && cfg.level && (cfg.level - 1) % 10 === 0 && !getData().tutorialsSeen[world.tutorial]));

  // ── opponent state ──
  const [ai, setAi] = useState<{ state: GameState; rng: number } | null>(() => (opponent?.kind === 'ai' ? { state: newGame(cfg.rules, cfg.seed), rng: cfg.seed ^ 0x9e3779b9 } : null));
  const ghostScores = useMemo(() => {
    if (!opponent?.moves?.length) return null;
    const out: number[] = [0];
    let s = newGame(cfg.rules, cfg.seed);
    for (const d of opponent.moves) { const r = move(s, d, cfg.rules); if (!r.moved) break; s = r.state; out.push(s.score); }
    return out;
  }, [opponent, cfg]);
  const ghostScore = ghostScores ? ghostScores[Math.min(state.moves, ghostScores.length - 1)] : null;
  const ghostDone = ghostScores ? state.moves >= ghostScores.length - 1 : false;

  const bestKey = modeKey({ mode: cfg.mode, config: cfg });
  const best = Math.max(player.totals.bestByMode[bestKey] ?? 0, state.score);

  // ── countdown ──
  useEffect(() => {
    if (phase !== 'countdown' || tutorialOpen) return;
    if (count <= 0) { sfx.countdown(true); setPhase('playing'); started.current = true; return; }
    sfx.countdown();
    const t = setTimeout(() => setCount((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [phase, count, tutorialOpen]);

  // ── clock ──
  useEffect(() => {
    if (phase !== 'playing' || (!started.current && !timed)) return;
    let prev = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (document.hidden) { prev = now; return; }
      elapsedRef.current += (now - prev) / 1000;
      prev = now;
      setElapsed(elapsedRef.current);
    }, 200);
    return () => clearInterval(id);
  }, [phase, timed, state.moves > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // pause when app goes to background
  useEffect(() => {
    const v = () => { if (document.hidden && started.current && !finished.current) setPhase((p) => (p === 'playing' && !opponent ? 'paused' : p)); };
    document.addEventListener('visibilitychange', v);
    return () => document.removeEventListener('visibilitychange', v);
  }, [opponent]);

  useEffect(() => { setMusic(true); return () => setMusic(false); }, []);

  // countdown warnings
  const remaining = matchTime ? Math.max(0, matchTime - elapsed) : null;
  const lastWarn = useRef(99);
  useEffect(() => {
    if (remaining === null || phase !== 'playing') return;
    const s = Math.ceil(remaining);
    if (s <= 10 && s !== lastWarn.current && s > 0) { lastWarn.current = s; s <= 3 ? sfx.warn() : sfx.tick(); }
  }, [remaining, phase]);

  // ── AI opponent loop ──
  useEffect(() => {
    if (!ai || !opponent?.level || (phase !== 'playing' && !(phase === 'over' && false))) return;
    if (ai.state.over) return;
    const speed = AI_LEVELS.find((l) => l.id === opponent.level)!.speedMs * (state.over ? 0.25 : 1);
    const t = setTimeout(() => {
      setAi((cur) => {
        if (!cur || cur.state.over) return cur;
        const p = aiPick(cur.state, cfg.rules, opponent.level!, cur.rng);
        if (!p.dir) return { ...cur, state: { ...cur.state, over: true } };
        const r = move(cur.state, p.dir, cfg.rules);
        return { state: r.moved ? r.state : { ...cur.state, over: true }, rng: p.rng };
      });
    }, speed);
    return () => clearTimeout(t);
  }, [ai, phase, opponent, cfg.rules, state.over]);

  // ── finish ──
  const finish = useCallback(async (outcome: 'won' | 'lost', finalState: GameState, quit = false) => {
    if (finished.current) return;
    finished.current = true;
    setPhase('over');
    const el = elapsedRef.current;
    const bonus = outcome === 'won' && cfg.mode === 'time' ? timeBonus(cfg, el) : 0;
    let opp: Session['opponent'];
    let realOutcome = outcome;
    if (opponent?.kind === 'ai' && ai) {
      opp = { name: opponent.name, score: ai.state.score, kind: 'ai' };
      realOutcome = finalState.score > ai.state.score ? 'won' : 'lost';
    } else if (opponent && ghostScores) {
      const theirs = opponent.finalScore ?? ghostScores[ghostScores.length - 1];
      opp = { name: opponent.name, score: theirs, kind: opponent.kind === 'ghost' ? 'ghost' : 'friend' };
      if (cfg.mode === 'challenge') realOutcome = finalState.score + bonus > theirs ? 'won' : 'lost';
    }
    const st = realOutcome === 'won' && (cfg.mode === 'level' || cfg.mode === 'boss') ? calcStars(cfg, finalState, el) : undefined;
    const rec = recordSession({
      mode: cfg.mode, title: cfg.title, config: { ...cfg, seed }, moves: encodeMoves(movesRef.current), score: finalState.score + bonus,
      maxTile: finalState.maxTile, merges: finalState.merges, durationSec: Math.round(el), result: quit ? 'quit' : realOutcome,
      stars: st, undos: usedUndo.current, hints: usedHints.current, opponent: opp,
    });
    realOutcome === 'won' ? sfx.victory() : sfx.defeat();
    haptic(realOutcome === 'won' ? 'heavy' : 'medium');
    setResult({ outcome: realOutcome, ...rec, bonus });
    rec.unlocked.forEach((a, i) => setTimeout(() => { sfx.achievement(); toast({ title: `Achievement · ${a.name}`, body: `${a.desc} · +${a.xp} XP`, tone: 'gold' }); }, 900 + i * 700));
    // ranked results are validated by replaying the moves on the server
    if (backendEnabled() && (cfg.ranked || ['classic', 'time', 'survival', 'level', 'boss'].includes(cfg.mode))) {
      try {
        const v = await submitGame({ mode: bestKey, level: cfg.level, tournament: cfg.tournament, seed, rules: cfg.rules, moves: encodeMoves(movesRef.current), duration_sec: Math.round(el), client_score: finalState.score });
        if (v) setResult((r) => (r ? { ...r, verified: v.ok ? 'Verified by server' : `Not ranked: ${v.reason}` } : r));
      } catch { setResult((r) => (r ? { ...r, verified: 'Saved offline — will not rank' } : r)); }
    }
  }, [cfg, opponent, ai, ghostScores, toast, bestKey, seed]);

  // status checks
  useEffect(() => {
    if (phase !== 'playing' || finished.current) return;
    const st = gameStatus(cfg, state, elapsed);
    if (opponent?.kind === 'ai') {
      const timeUp = matchTime && elapsed >= matchTime;
      if (timeUp || (state.over && ai?.state.over)) finish('lost', state);
      return;
    }
    if (cfg.continueAfterWin && (st === 'lost')) {
      const reached = wonOnce || (cfg.objective.type === 'tile' && state.maxTile >= cfg.objective.target);
      finish(reached ? 'won' : 'lost', state);
      return;
    }
    if (st === 'won') finish('won', state);
    else if (st === 'lost') finish('lost', state);
  }, [state, elapsed, phase, cfg, finish, opponent, ai, matchTime, wonOnce]);

  // ── input ──
  const doMove = useCallback((d: Dir) => {
    if (phase !== 'playing' || celebrate) return;
    const r = move(state, d, cfg.rules);
    if (!r.moved) { sfx.invalid(); boardRef.current?.shake(); return; }
    if (!started.current) {
      started.current = true;
      if (cfg.mode === 'daily') update((p) => { const k = todayKey(); p.daily.attempts[k] = (p.daily.attempts[k] ?? 0) + 1; });
    }
    movesRef.current.push(d);
    if (!cfg.ranked) setHistory((h) => [...h.slice(-30), { state, last }]);
    setState(r.state);
    setLast(r);
    setHint(null);
    if (r.gain) setGainPop({ v: r.gain, k: Date.now() });
    if (r.blasts) { sfx.blast(); haptic('heavy'); r.motions.filter((m) => m.gone).forEach((m) => boardRef.current?.burst(m.to, 512)); }
    if (r.bestMerge >= 2048) { sfx.milestone(); haptic('heavy'); }
    else if (r.bestMerge >= 256) { sfx.bigMerge(r.bestMerge); haptic('medium'); }
    else if (r.bestMerge) { sfx.merge(r.bestMerge); haptic('light'); }
    else sfx.move();
    if (r.bestMerge >= 128) {
      r.state.cells.forEach((c, i) => { if (c && r.mergedIds.includes(c.id)) boardRef.current?.burst(i, c.v); });
    }
    if (r.bestMerge >= 2048 && !celebrated.current && cfg.objective.type === 'tile' && cfg.continueAfterWin) {
      celebrated.current = true;
      setTimeout(() => setCelebrate(true), 350);
    }
  }, [phase, state, cfg, last, celebrate]);

  const undo = useCallback(() => {
    if (!undoLeft || !history.length || phase !== 'playing') return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev.state);
    setLast(null);
    movesRef.current.pop();
    setUndoLeft((u) => u - 1);
    usedUndo.current++;
    sfx.click();
  }, [undoLeft, history, phase]);

  const showHint = useCallback(() => {
    if (!hintLeft || phase !== 'playing') return;
    const { dir } = bestMove(state, cfg.rules, 2);
    if (!dir) return;
    setHint(dir);
    setHintLeft((h) => h - 1);
    usedHints.current++;
    setTimeout(() => setHint(null), 1400);
  }, [hintLeft, phase, state, cfg.rules]);

  const restart = useCallback(() => {
    if (cfg.mode === 'daily' && (getData().daily.attempts[todayKey()] ?? 0) >= DAILY_ATTEMPTS) { toast({ title: 'No attempts left today', tone: 'pink' }); return; }
    if (started.current && !finished.current && movesRef.current.length > 3) {
      recordSession({ mode: cfg.mode, title: cfg.title, config: { ...cfg, seed }, moves: encodeMoves(movesRef.current), score: state.score, maxTile: state.maxTile, merges: state.merges, durationSec: Math.round(elapsedRef.current), result: 'quit', undos: usedUndo.current, hints: usedHints.current });
    }
    const nextSeed = !opponent && (cfg.mode === 'classic' || cfg.mode === 'size' || cfg.mode === 'survival' || cfg.mode === 'time') ? (Math.random() * 2 ** 32) >>> 0 : cfg.seed;
    setSeed(nextSeed);
    setState(newGame(cfg.rules, nextSeed));
    setLast(null); setHistory([]); movesRef.current = []; setUndoLeft(cfg.ranked ? 0 : cfg.undo); setHintLeft(cfg.ranked ? 0 : cfg.hints);
    usedUndo.current = 0; usedHints.current = 0; elapsedRef.current = 0; setElapsed(0); started.current = false; finished.current = false;
    celebrated.current = false; setWonOnce(false); setResult(null); lastWarn.current = 99;
    if (opponent?.kind === 'ai') setAi({ state: newGame(cfg.rules, cfg.seed), rng: cfg.seed ^ 0x9e3779b9 });
    if (timed || cfg.ranked) { setCount(3); setPhase('countdown'); } else setPhase('playing');
  }, [cfg, state, opponent, timed, toast, seed]);

  // restart with a fresh seed should keep config seed in sync for replays
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const map: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
      const d = map[e.key];
      if (d) { e.preventDefault(); doMove(d); return; }
      if (e.key === 'u' || e.key === 'z') undo();
      if (e.key === 'h') showHint();
      if (e.key === 'p' || e.key === 'Escape') setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [doMove, undo, showHint]);

  const prog = objectiveProgress(cfg.objective, state);
  const movesLeft = cfg.moveLimit ? cfg.moveLimit - state.moves : null;
  const skin = player.profile.boardSkin, tiles = player.profile.tileSkin;
  const muted = player.settings.muted;

  const challengeLink = () => {
    const payload = encodeChallenge({
      v: 1, by: player.profile.name, base: cfg.mode === 'time' ? 'time' : 'classic', seed,
      target: cfg.objective.type === 'tile' ? cfg.objective.target : 2048, time: cfg.timeLimit, rules: cfg.rules,
      score: result?.session.score, tile: result?.session.maxTile, moves: encodeMoves(movesRef.current), exp: Date.now() + 7 * 864e5,
    });
    return `${publicOrigin()}/challenge/?c=${payload}`;
  };
  const shareResult = async (wa = false) => {
    const text = `I scored ${fmt(result?.session.score ?? state.score)} and reached ${result?.session.maxTile ?? state.maxTile} in 2048 Universe (${cfg.title}). Beat me on the same board:`;
    const url = challengeLink();
    update((p) => { p.challengesSent++; });
    if (wa) { window.open(whatsappUrl(text, url), '_blank'); return; }
    const r = await share(text, url);
    if (r === 'copied') toast({ title: 'Challenge link copied', tone: 'green' });
  };

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 min-h-[100dvh] flex flex-col" style={{ paddingTop: 'calc(10px + var(--safe-top))', paddingBottom: 'calc(24px + var(--safe-bottom))' }}>
      {/* top bar */}
      <div className="flex items-center gap-2 h-12">
        <button aria-label="Back" onClick={() => { if (started.current && !finished.current) setPhase('paused'); else router.push(backHref); }} className="w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/5 text-sub hover:text-white"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0 text-center">
          <div className="font-display text-[13px] font-bold tracking-[0.18em] uppercase truncate">{cfg.title}</div>
          <div className="text-[11px] text-mute font-hud tracking-widest uppercase truncate">{world ? `World ${world.id} · ${world.mechanic}` : modeSubtitle(cfg)}</div>
        </div>
        <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => update((p) => { p.settings.muted = !p.settings.muted; })} className="w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/5 text-sub hover:text-white">{muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}</button>
        <button aria-label="Pause" onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : p))} className="w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/5 text-sub hover:text-white"><Pause className="w-5 h-5" /></button>
      </div>

      {/* HUD */}
      <div className="grid grid-cols-3 gap-2 mt-2">
        <Hud label="Score" value={fmt(state.score)}>
          <AnimatePresence>{gainPop && <motion.span key={gainPop.k} className="score-pop font-hud font-bold text-[color:var(--accent)] text-sm">+{gainPop.v}</motion.span>}</AnimatePresence>
        </Hud>
        <Hud label="Best" value={fmt(best)} />
        {remaining !== null ? (
          <Hud label="Time" value={fmtSec(Math.ceil(remaining))} danger={remaining <= 10} icon={Timer} />
        ) : movesLeft !== null ? (
          <Hud label="Moves left" value={String(movesLeft)} danger={movesLeft <= 10} icon={Footprints} />
        ) : cfg.mode === 'survival' ? (
          <Hud label="Survived" value={`${state.moves}`} icon={Zap} />
        ) : (
          <Hud label="Time" value={fmtSec(elapsed)} icon={Timer} />
        )}
      </div>

      {/* objective / opponent strip */}
      <div className="mt-2 glass rounded-2xl px-3.5 py-2.5">
        {opponent?.kind === 'ai' && ai ? (
          <VsBar me={state.score} them={ai.state.score} themName={`${opponent.name} AI`} icon={Bot} />
        ) : ghostScore !== null ? (
          <VsBar me={state.score} them={ghostScore} themName={opponent?.kind === 'ghost' ? 'Your ghost' : opponent?.name ?? 'Rival'} icon={Ghost} note={ghostDone ? 'finished' : undefined} />
        ) : (
          <div className="flex items-center gap-3">
            <Target className="w-4 h-4 shrink-0 text-[color:var(--accent)]" />
            <div className="flex-1 min-w-0">
              <div className="flex justify-between text-xs font-hud font-semibold tracking-wider uppercase">
                <span className="truncate">{prog.label}{cfg.continueAfterWin ? ' · then keep going' : ''}</span>
                {prog.target > 0 && <span className="text-sub tabular-nums">{fmt(Math.min(prog.value, prog.target))}/{fmt(prog.target)}</span>}
              </div>
              {prog.target > 0 && <div className="h-1.5 mt-1.5 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${Math.min(1, prog.value / prog.target) * 100}%`, background: 'linear-gradient(90deg,var(--accent),var(--accent-2))' }} /></div>}
            </div>
            <RuleBadges cfg={cfg} />
          </div>
        )}
      </div>

      {/* board (centred in the free height on tall phones) */}
      <div className="my-auto"><div className="relative mt-3">
        <Board ref={boardRef} state={state} last={last} onMove={doMove} hint={hint} skin={skin} tiles={tiles} dim={phase === 'paused'} />
        <AnimatePresence>
          {phase === 'countdown' && !tutorialOpen && (
            <motion.div className="absolute inset-0 z-30 grid place-items-center rounded-[22px] bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div key={count} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display font-black text-7xl neon-text">{count > 0 ? count : 'GO'}</motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div></div>

      {/* AI mini board */}
      {opponent?.kind === 'ai' && ai && (
        <div className="mt-3 flex items-center gap-3 glass rounded-2xl p-2.5">
          <div className="w-24 shrink-0"><Board state={ai.state} last={null} compact skin={skin} tiles={tiles} label={`${opponent.name} AI board`} /></div>
          <div className="min-w-0 text-sm">
            <div className="font-display font-bold tracking-wider flex items-center gap-1.5"><Bot className="w-4 h-4 text-pink" />{opponent.name} AI</div>
            <div className="text-sub text-xs mt-1">Same seed and starting board as you. Highest score when the clock hits zero wins.</div>
            <div className="text-xs mt-1 font-hud">Moves {ai.state.moves} · Best tile {ai.state.maxTile}{ai.state.over ? ' · stuck' : ''}</div>
          </div>
        </div>
      )}

      {/* controls */}
      <div className="grid grid-cols-3 gap-2 mt-3">
        <PowerBtn icon={Undo2} label="Undo" count={undoLeft} onClick={undo} disabled={!undoLeft || !history.length || phase !== 'playing'} />
        <PowerBtn icon={Lightbulb} label="Hint" count={hintLeft} onClick={showHint} disabled={!hintLeft || phase !== 'playing'} />
        <PowerBtn icon={RotateCcw} label="Restart" onClick={restart} />
      </div>
      <p className="text-center text-[11px] text-mute mt-3 hidden sm:block font-hud tracking-wider">ARROWS / WASD to move · U undo · H hint · P pause</p>

      {/* pause */}
      <Modal open={phase === 'paused'} onClose={() => setPhase('playing')} title="Paused">
        <div className="grid gap-2">
          <Button icon={Play} onClick={() => setPhase('playing')} size="lg">Resume</Button>
          <Button icon={RotateCcw} variant="ghost" onClick={restart}>Restart</Button>
          <Button icon={muted ? Volume2 : VolumeX} variant="ghost" onClick={() => update((p) => { p.settings.muted = !p.settings.muted; })}>{muted ? 'Sound on' : 'Mute sound'}</Button>
          <Button icon={Home} variant="danger" onClick={() => {
            if (started.current && !finished.current && movesRef.current.length > 3) recordSession({ mode: cfg.mode, title: cfg.title, config: { ...cfg, seed }, moves: encodeMoves(movesRef.current), score: state.score, maxTile: state.maxTile, merges: state.merges, durationSec: Math.round(elapsedRef.current), result: 'quit', undos: usedUndo.current, hints: usedHints.current });
            finished.current = true; router.push(backHref);
          }}>Quit to menu</Button>
        </div>
        <p className="text-xs text-mute mt-3 text-center">Score {fmt(state.score)} · {state.moves} moves · best tile {state.maxTile}</p>
      </Modal>

      {/* 2048 cinematic */}
      <AnimatePresence>
        {celebrate && (
          <motion.div className="fixed inset-0 z-[85] grid place-items-center bg-black/80 overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="absolute w-[160vmax] h-[160vmax]" style={{ background: 'conic-gradient(from 0deg, transparent, rgba(255,215,0,.25), transparent 20%, rgba(0,245,255,.2), transparent 40%, rgba(255,46,147,.22), transparent 60%)' }} animate={{ rotate: 360 }} transition={{ duration: 12, repeat: Infinity, ease: 'linear' }} />
            <div className="relative text-center px-6">
              <motion.div initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 10 }} className="font-display font-black text-[22vw] sm:text-[9rem] leading-none" style={{ color: '#FFF6C8', textShadow: '0 0 30px #FFD700, 0 0 80px #FF8A00' }}>2048</motion.div>
              <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="font-display tracking-[0.4em] text-gold mt-2">LIMIT BROKEN</motion.div>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-8 flex gap-2 justify-center flex-wrap">
                <Button icon={Zap} size="lg" onClick={() => { setCelebrate(false); setWonOnce(true); }}>Keep going</Button>
                <Button variant="ghost" size="lg" onClick={() => { setCelebrate(false); setWonOnce(true); finish('won', state); }}>Finish run</Button>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* results */}
      <Modal open={!!result} title={result?.outcome === 'won' ? 'Victory' : cfg.mode === 'survival' ? 'Overrun' : 'Game over'} dismissable={false}>
        {result && (
          <div>
            <div className="text-center">
              <div className={cx('mx-auto w-16 h-16 rounded-2xl grid place-items-center mb-3', result.outcome === 'won' ? 'bg-gold/15 text-gold' : 'bg-pink/15 text-pink')} style={{ boxShadow: `0 0 30px ${result.outcome === 'won' ? '#FFD70055' : '#FF2E9355'}` }}>
                {result.outcome === 'won' ? <Trophy className="w-8 h-8" /> : <Skull className="w-8 h-8" />}
              </div>
              {result.session.stars !== undefined && (
                <div className="flex justify-center gap-1 mb-2">{[1, 2, 3].map((i) => <Star key={i} className={cx('w-7 h-7', i <= (result.session.stars ?? 0) ? 'text-gold fill-gold' : 'text-white/15')} />)}</div>
              )}
              <div className="font-hud font-bold text-5xl tabular-nums">{fmt(result.session.score)}</div>
              {result.bonus > 0 && <div className="text-xs text-green mt-1">includes +{fmt(result.bonus)} time bonus</div>}
              {result.session.opponent && (
                <div className="mt-2 text-sm text-sub">{result.session.opponent.kind === 'ghost' ? 'Your ghost' : result.session.opponent.name}{result.session.opponent.kind === 'ai' ? ' AI' : ''}: <b className="text-white">{fmt(result.session.opponent.score)}</b> — {result.session.score > result.session.opponent.score ? <span className="text-green">you win</span> : result.session.score === result.session.opponent.score ? 'draw' : <span className="text-pink">they win</span>}</div>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-4 text-center">
              <MiniStat k="Best tile" v={String(result.session.maxTile)} />
              <MiniStat k="Moves" v={String(state.moves)} />
              <MiniStat k="Time" v={fmtDuration(result.session.durationSec)} />
            </div>
            <div className="mt-3 flex items-center justify-between glass rounded-xl px-3 py-2 text-sm">
              <span className="text-sub">XP earned</span><b className="neon-text font-hud text-lg">+{result.xp}</b>
            </div>
            {result.levelUp && <div className="mt-2 text-center text-sm text-gold font-display tracking-wider">LEVEL UP!</div>}
            {result.unlocked.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5 justify-center">{result.unlocked.map((a) => <Chip key={a.id} color="#FFD700">{a.name}</Chip>)}</div>}
            {result.verified && <div className="mt-2 text-center text-xs text-mute">{result.verified}</div>}
            <div className="grid gap-2 mt-5">
              {onNext && result.outcome === 'won' ? <Button icon={ChevronRight} size="lg" onClick={onNext}>{nextLabel ?? 'Next level'}</Button>
                : <Button icon={RotateCcw} size="lg" onClick={restart} disabled={cfg.mode === 'daily' && (player.daily.attempts[todayKey()] ?? 0) >= DAILY_ATTEMPTS}>{cfg.mode === 'daily' ? `Try again (${Math.max(0, DAILY_ATTEMPTS - (player.daily.attempts[todayKey()] ?? 0))} left)` : 'Play again'}</Button>}
              <div className="grid grid-cols-2 gap-2">
                <Button icon={Swords} variant="ghost" onClick={() => shareResult(false)}>Challenge</Button>
                <Button icon={Share2} variant="ghost" onClick={() => shareResult(true)}>WhatsApp</Button>
                <Button icon={Film} variant="ghost" href={`/replay/?id=${result.session.id}`}>Replay</Button>
                <Button icon={Home} variant="ghost" href={backHref}>Menu</Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {world?.tutorial && <Tutorial id={world.tutorial} open={tutorialOpen} onClose={() => { setTutorialOpen(false); update((p) => { p.tutorialsSeen[world.tutorial!] = true; }); }} />}
    </div>
  );
}

function modeSubtitle(cfg: GameConfig) {
  if (cfg.mode === 'daily') return `Same board worldwide · ${todayKey()}`;
  if (cfg.mode === 'survival') return 'Pressure rises every 45 moves';
  if (cfg.mode === 'time') return 'Beat the clock';
  if (cfg.mode === 'challenge') return 'Same seed as your rival';
  if (cfg.mode === 'ai') return 'Versus machine';
  return `${cfg.rules.size}×${cfg.rules.size} grid`;
}

function Hud({ label, value, children, danger, icon: Icon }: { label: string; value: string; children?: React.ReactNode; danger?: boolean; icon?: typeof Timer }) {
  return (
    <div className={cx('relative glass rounded-2xl px-3 py-2 text-center hud-corner', danger && 'border-pink/60')}>
      <div className="text-[10px] uppercase tracking-[0.22em] text-mute font-hud font-bold flex items-center justify-center gap-1">{Icon && <Icon className="w-3 h-3" />}{label}</div>
      <div className={cx('font-hud font-bold text-xl sm:text-2xl tabular-nums leading-tight', danger && 'text-pink')}>{value}</div>
      {children}
    </div>
  );
}

function VsBar({ me, them, themName, icon: Icon, note }: { me: number; them: number; themName: string; icon: typeof Bot; note?: string }) {
  const total = Math.max(1, me + them);
  const lead = me - them;
  return (
    <div>
      <div className="flex justify-between text-xs font-hud font-bold tracking-wider uppercase">
        <span className="text-[color:var(--accent)]">You {fmt(me)}</span>
        <span className={cx(lead >= 0 ? 'text-green' : 'text-pink')}>{lead >= 0 ? `+${fmt(lead)} ahead` : `${fmt(-lead)} behind`}</span>
        <span className="text-pink flex items-center gap-1"><Icon className="w-3.5 h-3.5" />{themName} {fmt(them)}{note ? ` · ${note}` : ''}</span>
      </div>
      <div className="h-2 mt-1.5 rounded-full overflow-hidden flex bg-white/10">
        <div className="h-full transition-all" style={{ width: `${(me / total) * 100}%`, background: 'linear-gradient(90deg,#00F5FF,#276BFF)', boxShadow: '0 0 10px #00F5FF' }} />
        <div className="h-full flex-1" style={{ background: 'linear-gradient(90deg,#9D4EDD,#FF2E93)' }} />
      </div>
    </div>
  );
}

function RuleBadges({ cfg }: { cfg: GameConfig }) {
  const r = cfg.rules;
  const b: string[] = [];
  if (r.reverse) b.push('Mirror');
  if (r.gravity) b.push('Gravity');
  if (r.special?.ice) b.push('Ice');
  if (r.special?.lock || r.lockEvery || r.preset?.length) b.push('Locks');
  if (r.special?.bomb) b.push('Bombs');
  if (r.special?.wild) b.push('Wild');
  if (r.special?.mystery) b.push('Mystery');
  if (r.special?.x2) b.push('×2');
  return <div className="hidden sm:flex gap-1">{b.slice(0, 3).map((x) => <Chip key={x} color="#C77DFF">{x}</Chip>)}</div>;
}

function PowerBtn({ icon: Icon, label, count, onClick, disabled }: { icon: typeof Undo2; label: string; count?: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className="relative h-14 glass rounded-2xl flex items-center justify-center gap-2 font-hud font-bold tracking-wider uppercase text-sm transition active:scale-95 disabled:opacity-35 hover:border-[color:var(--accent)]/50">
      <Icon className="w-5 h-5 text-[color:var(--accent)]" />{label}
      {count !== undefined && <span className="absolute top-1.5 right-2 text-[10px] text-mute">{count}</span>}
    </button>
  );
}

function MiniStat({ k, v }: { k: string; v: string }) {
  return <div className="glass rounded-xl py-2"><div className="text-[10px] uppercase tracking-[0.2em] text-mute font-hud font-bold">{k}</div><div className="font-hud font-bold text-lg">{v}</div></div>;
}

/** Ghost run (your own best) for a mode key, if one exists. */
export function ghostFor(key: string): Opponent | undefined {
  const s = bestSession(getData(), key);
  if (!s) return undefined;
  return { kind: 'ghost', name: 'Ghost', moves: decodeMoves(s.moves), finalScore: s.score };
}
export { replay };
