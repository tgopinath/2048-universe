'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, Pause, Play, Undo2, Lightbulb, RotateCcw, Volume2, VolumeX, Trophy, Star, Share2, Film, Home, X,
  ChevronRight, Timer, Footprints, Target, Ghost, Bot, Zap, Skull, LayoutGrid, Grid3x3, Lock, PlayCircle,
} from 'lucide-react';
import {
  move, newGame, bestMove, objectiveMet, aiPick, AI_LEVELS, replay, objectiveProgress, status as gameStatus, stars as calcStars, timeBonus,
  encodeMoves, decodeMoves, fmtSec, levelWorld, encodeChallenge, todayKey, DAILY_ATTEMPTS,
  type AiLevel, type Dir, type GameConfig, type GameState, type MoveResult,
} from '@/engine';
import { Board, type BoardHandle } from './Board';
import { Button, Chip, Modal, cx, fmt, useToast, fmtDuration } from './ui';
import { sfx, setMusic, refreshMusicVolume } from '@/lib/sound';
import { haptic, share, publicOrigin } from '@/lib/platform';
import { recordSession, bestSession, modeKey, type Achievement } from '@/lib/progression';
import { usePlayer, update, getData, type Session } from '@/lib/store';
import { submitGame, backendEnabled } from '@/lib/backend';
import { Tutorial } from './Tutorial';
import { VoiceButton } from './Voice';
import { VOICE_EVENT, voiceCtx, type VoiceCmd } from '@/lib/voice';
import { MODES } from '@/lib/catalog';
import { endReason, goalText, limitText } from '@/lib/rules-text';
import { worldStars, WORLD_STAR_GATE } from '@/lib/levels';
import { adsLeftToday } from '@/lib/economy';
import { Coin, GemIcon, RewardedAd } from './Wallet';

const QUICK_MODES = MODES.filter((m) => !m.online && ['classic', 'time', 'level', 'survival', 'daily', 'size', 'ai', 'challenge'].includes(m.id));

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
  const [targetHit, setTargetHit] = useState(false);
  const celebrated = useRef(false);
  const winAt = useRef<number | null>(null);
  const [result, setResult] = useState<null | { outcome: 'won' | 'lost'; session: Session; xp: number; unlocked: Achievement[]; levelUp: boolean; bonus: number; coins: number; gems: number; verified?: string; reason: { title: string; detail: string }; gate?: string }>(null);
  const finished = useRef(false);
  const [wonOnce, setWonOnce] = useState(false);
  const [modesOpen, setModesOpen] = useState(false);
  const [adOpen, setAdOpen] = useState(false);
  const [adDoubled, setAdDoubled] = useState(false);
  /** mission briefing shown before the first game of this screen — skipped when the player came here with "Next level" */
  const [briefOpen, setBriefOpen] = useState(() => {
    try { return !sessionStorage.getItem('u2048-skip-brief'); } catch { return true; }
  });
  useEffect(() => { try { sessionStorage.removeItem('u2048-skip-brief'); } catch {} }, []);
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
    if (phase !== 'countdown' || tutorialOpen || briefOpen) return;
    if (count <= 0) { sfx.countdown(true); setPhase('playing'); started.current = true; return; }
    sfx.countdown();
    const t = setTimeout(() => setCount((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [phase, count, tutorialOpen, briefOpen]);

  // ── clock ──
  useEffect(() => {
    if (phase !== 'playing' || targetHit || (!started.current && !timed)) return;
    let prev = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (document.hidden) { prev = now; return; }
      elapsedRef.current += (now - prev) / 1000;
      prev = now;
      setElapsed(elapsedRef.current);
    }, 200);
    return () => clearInterval(id);
  }, [phase, timed, targetHit, state.moves > 0]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const finish = useCallback(async (outcome: 'won' | 'lost', finalState: GameState, quit = false, silent = false) => {
    if (finished.current) return;
    finished.current = true;
    setPhase('over');
    const el = elapsedRef.current;
    const winEl = winAt.current ?? el; // stars and time bonus count from when the target was hit
    const bonus = outcome === 'won' && cfg.mode === 'time' ? timeBonus(cfg, winEl) : 0;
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
    const st = realOutcome === 'won' && (cfg.mode === 'level' || cfg.mode === 'boss') ? calcStars(cfg, finalState, winEl) : undefined;
    const rec = recordSession({
      mode: cfg.mode, title: cfg.title, config: { ...cfg, seed }, moves: encodeMoves(movesRef.current), score: finalState.score + bonus,
      maxTile: finalState.maxTile, merges: finalState.merges, durationSec: Math.round(el), result: quit ? 'quit' : realOutcome,
      stars: st, undos: usedUndo.current, hints: usedHints.current, opponent: opp,
    });
    if (silent) return;
    realOutcome === 'won' ? sfx.victory() : sfx.defeat();
    haptic(realOutcome === 'won' ? 'heavy' : 'medium');
    let gate: string | undefined;
    if (cfg.mode === 'boss' && realOutcome === 'won' && cfg.level && cfg.level < 2600) {
      const w = Math.ceil(cfg.level / 10), have = worldStars(getData(), w);
      if (have < WORLD_STAR_GATE) gate = `World ${w + 1} opens at ${WORLD_STAR_GATE}★ in this world — you have ${have}★. Replay levels with fewer moves for more stars.`;
    }
    setResult({ outcome: realOutcome, ...rec, bonus, reason: endReason(cfg, finalState, el, realOutcome), gate });
    if (rec.journey) toast(rec.journey.gems ? { title: `🔥 ${rec.journey.streak}-day Journey streak!`, body: `+${rec.journey.gems} gems`, tone: 'gold' } : { title: `🔥 Journey streak: ${rec.journey.streak} day${rec.journey.streak > 1 ? 's' : ''}`, body: 'Clear a level tomorrow to keep it going.', tone: 'pink' });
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
    // target reached: celebrate and let the player choose to continue or move on
    if (!wonOnce && !celebrated.current && cfg.objective.type !== 'endless' && objectiveMet(cfg.objective, state)) {
      celebrated.current = true;
      winAt.current = elapsedRef.current;
      sfx.milestone(); haptic('heavy');
      setTimeout(() => setTargetHit(true), 320);
      return;
    }
    if (celebrated.current && !wonOnce) return; // waiting on the celebration choice
    const stuck = state.over || (!!cfg.timeLimit && elapsed >= cfg.timeLimit) || (!!cfg.moveLimit && state.moves >= cfg.moveLimit);
    if (wonOnce) { if (stuck) finish('won', state); return; }
    if (st === 'lost') finish('lost', state);
  }, [state, elapsed, phase, cfg, finish, opponent, ai, matchTime, wonOnce]);

  // ── input ──
  // Moves that arrive while tiles are still sliding wait for the slide to finish,
  // so quick swipes chain smoothly instead of snapping tiles mid-way.
  const lastMoveAt = useRef(0);
  const queued = useRef<Dir | null>(null);
  const queueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doMoveRef = useRef<(d: Dir) => void>(() => {});
  const SLIDE_MS = 120;
  const requestMove = useCallback((d: Dir) => {
    const wait = lastMoveAt.current + SLIDE_MS - performance.now();
    if (wait <= 0 && !queueTimer.current) { doMoveRef.current(d); return; }
    queued.current = d;
    if (!queueTimer.current) queueTimer.current = setTimeout(() => {
      queueTimer.current = null;
      const q = queued.current; queued.current = null;
      if (q) doMoveRef.current(q);
    }, Math.max(0, wait));
  }, []);
  useEffect(() => () => { if (queueTimer.current) clearTimeout(queueTimer.current); }, []);
  const doMove = useCallback((d: Dir) => {
    if (phase !== 'playing' || briefOpen || tutorialOpen || targetHit || (celebrated.current && !wonOnce)) return;
    const r = move(state, d, cfg.rules);
    if (!r.moved) { sfx.invalid(); boardRef.current?.shake(); return; }
    if (!started.current) {
      started.current = true;
      if (cfg.mode === 'daily') update((p) => { const k = todayKey(); p.daily.attempts[k] = (p.daily.attempts[k] ?? 0) + 1; });
    }
    lastMoveAt.current = performance.now();
    movesRef.current.push(d);
    if (!cfg.ranked) setHistory((h) => [...h.slice(-30), { state, last }]);
    setState(r.state);
    setLast(r);
    setHint(null);
    if (r.gain) setGainPop({ v: r.gain, k: Date.now() });
    if (r.blasts) { sfx.blast(); haptic('heavy'); r.motions.filter((m) => m.gone).forEach((m) => boardRef.current?.burst(m.to, 512)); }
    if (r.bestMerge >= 2048) { sfx.milestone(); haptic('heavy'); }
    else if (r.bestMerge >= 256) { sfx.bigMerge(r.bestMerge); sfx.merge(r.bestMerge); haptic('medium'); }
    else if (r.bestMerge) { sfx.merge(r.bestMerge); haptic('light'); }
    sfx.move(); // every slide clinks like glass; merges add their piano note on top
    // every merge chips a few glass splinters off the new tile
    if (r.mergedIds.length) setTimeout(() => r.state.cells.forEach((c, i) => { if (c && r.mergedIds.includes(c.id)) boardRef.current?.shatter(i, c.v); }), 110);
    if (r.bestMerge >= 128) {
      r.state.cells.forEach((c, i) => { if (c && r.mergedIds.includes(c.id)) boardRef.current?.burst(i, c.v); });
    }
    // clear-out: the new biggest tile breaks every tile of the smallest number
    if (r.swept) {
      const sw = r.swept;
      setTimeout(() => { sfx.shatter(); haptic('heavy'); sw.tiles.forEach((t) => boardRef.current?.shatter(t.at, t.v, true)); }, 200);
      toast({ title: `${r.bestMerge}! Every ${sw.value} shattered`, body: `${sw.tiles.length} tile${sw.tiles.length === 1 ? '' : 's'} cleared. Make ${r.bestMerge * 2} to clear the ${sw.value * 2}s.`, tone: 'cyan' });
    }
  }, [phase, state, cfg, last, targetHit, wonOnce, briefOpen, tutorialOpen, toast]);
  doMoveRef.current = doMove;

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
    setModesOpen(false); setAdDoubled(false); celebrated.current = false; winAt.current = null; setTargetHit(false); setWonOnce(false); setResult(null); lastWarn.current = 99;
    if (opponent?.kind === 'ai') setAi({ state: newGame(cfg.rules, cfg.seed), rng: cfg.seed ^ 0x9e3779b9 });
    if (timed || cfg.ranked) { setCount(3); setPhase('countdown'); } else setPhase('playing');
  }, [cfg, state, opponent, timed, toast, seed]);

  // restart with a fresh seed should keep config seed in sync for replays
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const map: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
      const d = map[e.key];
      if (d) { e.preventDefault(); requestMove(d); return; }
      if (e.key === 'u' || e.key === 'z') undo();
      if (e.key === 'h') showHint();
      if (e.key === 'p' || e.key === 'Escape') setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [requestMove, undo, showHint]);

  const prog = objectiveProgress(cfg.objective, state);
  const movesLeft = cfg.moveLimit ? cfg.moveLimit - state.moves : null;
  const skin = 'default', tiles = 'neon'; // board and tile colours always come from the theme
  const muted = player.settings.muted;

  const challengeLink = () => {
    const payload = encodeChallenge({
      v: 1, by: player.profile.name, base: cfg.mode === 'time' ? 'time' : 'classic', seed,
      target: cfg.objective.type === 'tile' ? cfg.objective.target : 2048, time: cfg.timeLimit, rules: cfg.rules,
      score: result?.session.score, tile: result?.session.maxTile, moves: encodeMoves(movesRef.current), exp: Date.now() + 7 * 864e5,
    });
    return `${publicOrigin()}/challenge/?c=${payload}`;
  };
  const shareResult = async () => {
    const text = `I scored ${fmt(result?.session.score ?? state.score)} and reached ${result?.session.maxTile ?? state.maxTile} in 2048 Universe (${cfg.title}). Beat me on the same board:`;
    const url = challengeLink();
    update((p) => { p.challengesSent++; });
    const r = await share(text, url);
    if (r === 'copied') toast({ title: 'Challenge link copied', tone: 'green' });
  };

  // voice control: moves and game actions (screen names are handled app-wide in VoiceHub)
  const voiceRef = useRef<(c: VoiceCmd) => void>(() => {});
  voiceRef.current = (c) => {
    if (c.kind === 'move') { if (briefOpen) setBriefOpen(false); else requestMove(c.dir); }
    else if (c.kind === 'action') {
      if (c.name === 'undo') undo();
      else if (c.name === 'hint') showHint();
      else if (c.name === 'restart') restart();
      else if (c.name === 'pause') setPhase((p) => (p === 'playing' ? 'paused' : p));
      else if (c.name === 'resume') setPhase((p) => (p === 'paused' ? 'playing' : p));
      else if (c.name === 'ready') { setBriefOpen(false); setPhase((p) => (p === 'paused' ? 'playing' : p)); }
      else if (c.name === 'next' && onNext && (result || targetHit)) onNext();
    }
  };
  useEffect(() => {
    voiceCtx.game = true;
    const on = (e: Event) => { if (!document.querySelector('[role=dialog], [aria-modal=true]') || (e as CustomEvent<VoiceCmd>).detail.kind === 'action') voiceRef.current((e as CustomEvent<VoiceCmd>).detail); };
    window.addEventListener(VOICE_EVENT, on);
    return () => { voiceCtx.game = false; window.removeEventListener(VOICE_EVENT, on); };
  }, []);

  return (
    <div className="mx-auto w-full max-w-[560px] px-4 min-h-[100dvh] flex flex-col" style={{ paddingTop: 'calc(10px + var(--safe-top))', paddingBottom: 'calc(24px + var(--safe-bottom))' }}>
      {/* top bar: back · mode · pause (sound lives in the pause menu) */}
      <div className="flex items-center gap-2 h-12">
        <button aria-label="Back" onClick={() => { if (started.current && !finished.current) setPhase('paused'); else router.push(backHref); }} className="play-btn w-11 h-11 grid place-items-center rounded-full"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 min-w-0 text-center font-display text-[14px] font-bold tracking-[0.14em] uppercase truncate">{cfg.title}</div>
        <VoiceButton className="w-11 h-11" />
        <button aria-label="Pause" onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : p))} className="play-btn w-11 h-11 grid place-items-center rounded-full"><Pause className="w-5 h-5" /></button>
      </div>

      {/* stats card: score · time · best, then the goal with its progress */}
      <div className="hud-panel mt-3 rounded-[20px]">
        <div className="grid grid-cols-3">
          <div className="hud-cell relative">
            <div className="play-label">Score</div>
            <div className="hud-num font-hud font-bold tabular-nums">{fmt(state.score)}</div>
            <AnimatePresence>{gainPop && <motion.span key={gainPop.k} className="score-pop font-hud font-bold text-[color:var(--accent)] text-sm">+{gainPop.v}</motion.span>}</AnimatePresence>
          </div>
          <div className="hud-cell hud-cell-mid">
            <div className="play-label flex items-center justify-center gap-1">{remaining !== null || !(movesLeft !== null || cfg.mode === 'survival') ? <Timer className="w-3 h-3" /> : <Footprints className="w-3 h-3" />}{remaining !== null ? 'Time' : movesLeft !== null ? 'Moves' : cfg.mode === 'survival' ? 'Moves' : 'Time'}</div>
            <div className={cx('hud-num font-hud font-bold tabular-nums', ((remaining !== null && remaining <= 10) || (movesLeft !== null && movesLeft <= 10)) && 'text-pink')}>
              {remaining !== null ? fmtSec(Math.ceil(remaining)) : movesLeft !== null ? movesLeft : cfg.mode === 'survival' ? state.moves : fmtSec(elapsed)}
            </div>
          </div>
          <div className="hud-cell">
            <div className="play-label flex items-center justify-center gap-1"><Trophy className="w-3 h-3" />Best</div>
            <div className={cx('hud-num font-hud font-bold tabular-nums', state.score > 0 && state.score >= best ? 'text-[color:var(--accent)]' : 'hud-num-dim')}>{fmt(Math.max(best, state.score))}</div>
          </div>
        </div>

        <div className="hud-goal">
          {opponent?.kind === 'ai' && ai ? (
            <VsBar me={state.score} them={ai.state.score} themName={`${opponent.name} AI`} icon={Bot} />
          ) : ghostScore !== null ? (
            <VsBar me={state.score} them={ghostScore} themName={opponent?.kind === 'ghost' ? 'Your ghost' : opponent?.name ?? 'Rival'} icon={Ghost} note={ghostDone ? 'finished' : undefined} />
          ) : (
            <div className="flex items-center gap-3">
              <span className="hud-goal-chip font-hud font-bold tabular-nums">{cfg.objective.type === 'tile' ? fmt(cfg.objective.target) : <Target className="w-4 h-4" />}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-[13px] font-semibold">
                  <span className="truncate hud-goal-text">{goalText(cfg)}</span>
                  {prog.target > 0 && <span className="tabular-nums text-[12px] text-mute shrink-0">{fmt(Math.min(prog.value, prog.target))} / {fmt(prog.target)}</span>}
                </div>
                {prog.target > 0 && <div className="progress-track h-1.5 mt-1.5 rounded-full overflow-hidden"><div className="h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(2, Math.min(1, prog.value / prog.target) * 100)}%`, background: 'var(--accent)' }} /></div>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* board (centred in the free height on tall phones) */}
      <div className="my-auto"><div className="relative mt-3">
        <Board ref={boardRef} state={state} last={last} onMove={requestMove} hint={hint} skin={skin} tiles={tiles} dim={phase === 'paused'} />
        <AnimatePresence>
          {phase === 'countdown' && !tutorialOpen && !briefOpen && (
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
            <div className="text-xs mt-1 font-hud">Moves {ai.state.moves} · Best tile {ai.state.maxTile}{ai.state.over ? ' · stuck' : ''}</div>
          </div>
        </div>
      )}

      {/* controls: three round icon buttons */}
      <div className="flex items-center justify-center gap-5 mt-4">
        <RoundBtn icon={RotateCcw} label="Restart" onClick={restart} />
        <RoundBtn icon={Undo2} label="Undo" count={undoLeft} onClick={undo} disabled={!undoLeft || !history.length || phase !== 'playing'} />
        <RoundBtn icon={Lightbulb} label="Hint" count={hintLeft} onClick={showHint} disabled={!hintLeft || phase !== 'playing'} />
      </div>

      {/* pause */}
      <Modal open={phase === 'paused'} onClose={() => setPhase('playing')} title="Paused">
        <div className="grid gap-2">
          <Button icon={Play} onClick={() => setPhase('playing')} size="lg">Resume</Button>
          <Button icon={RotateCcw} variant="ghost" onClick={restart}>Restart</Button>
          <Button icon={muted ? Volume2 : VolumeX} variant="ghost" onClick={() => { update((p) => { p.settings.muted = !p.settings.muted; }); refreshMusicVolume(); }}>{muted ? 'Sound on' : 'Mute sound'}</Button>
          <Button icon={Home} variant="danger" onClick={() => {
            if (started.current && !finished.current && movesRef.current.length > 3) recordSession({ mode: cfg.mode, title: cfg.title, config: { ...cfg, seed }, moves: encodeMoves(movesRef.current), score: state.score, maxTile: state.maxTile, merges: state.merges, durationSec: Math.round(elapsedRef.current), result: 'quit', undos: usedUndo.current, hints: usedHints.current });
            finished.current = true; router.push(backHref);
          }}>Quit to menu</Button>
        </div>
        <p className="text-xs text-mute mt-3 text-center">Score {fmt(state.score)} · {state.moves} moves · best tile {state.maxTile}</p>
      </Modal>

      {/* target reached: celebration + choice */}
      <AnimatePresence>
        {targetHit && (
          <motion.div className="force-dark fixed inset-0 z-[999] grid place-items-center bg-black/80 overflow-hidden px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="absolute w-[160vmax] h-[160vmax]" style={{ background: 'conic-gradient(from 0deg, transparent, rgba(255,215,0,.25), transparent 20%, rgba(0,245,255,.2), transparent 40%, rgba(255,46,147,.22), transparent 60%)' }} animate={{ rotate: 360 }} transition={{ duration: 12, repeat: Infinity, ease: 'linear' }} />
            {/* the celebration sits on one solid card so every line and button reads clearly */}
            <motion.div initial={{ y: 30, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', damping: 18, stiffness: 200 }}
              className="win-card relative text-center w-full max-w-sm rounded-[28px] px-5 pt-6 pb-5">
              <button aria-label="Close and keep playing" onClick={() => { sfx.click(); setTargetHit(false); setWonOnce(true); }}
                className="absolute top-3 right-3 w-9 h-9 grid place-items-center rounded-full text-white/70 active:bg-white/10"><X className="w-5 h-5" /></button>
              <div className="win-badge inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-display font-black text-[13px] tracking-[0.22em]"><Trophy className="w-4 h-4" />TARGET REACHED</div>
              <motion.div initial={{ scale: 0.2, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', damping: 9, stiffness: 160, delay: 0.1 }}
                className="font-display font-black leading-none mt-4 text-[19vw] sm:text-[6.5rem]" style={{ color: '#FFF6C8', textShadow: '0 0 24px #FFD700, 0 0 60px #FF8A00' }}>
                {cfg.objective.type === 'tile' ? cfg.objective.target : <Trophy className="w-24 h-24 mx-auto" />}
              </motion.div>
              <div className="grid grid-cols-3 mt-5 divide-x divide-white/10">
                {[['Score', fmt(state.score)], ['Moves', String(state.moves)], ['Time', fmtSec(elapsed)]].map(([k, v]) => (
                  <div key={k}><div className="text-[10px] font-bold tracking-[0.18em] uppercase text-white/55">{k}</div><div className="font-hud font-bold text-lg text-white tabular-nums mt-0.5">{v}</div></div>
                ))}
              </div>
              <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.35 }} className="mt-6">
                <Button icon={Zap} size="lg" className="w-full" onClick={() => { setTargetHit(false); setWonOnce(true); }}>Continue playing</Button>
                <div className="flex items-center justify-center gap-1 mt-3">
                  {onNext && <button className="win-link" onClick={() => { sfx.click(); setTargetHit(false); setWonOnce(true); finish('won', state, false, true); onNext(); }}>{nextLabel ?? 'Next challenge'}<ChevronRight className="w-4 h-4" /></button>}
                </div>
                <button className="win-link !flex w-fit mx-auto mt-1 text-white/70" onClick={() => { sfx.click(); setTargetHit(false); setWonOnce(true); finish('won', state, false, true); router.push(backHref); }}>Close</button>
                <button aria-label="Share result" className="win-link !flex w-fit mx-auto" onClick={() => { sfx.click(); shareResult(); }}><Share2 className="w-4 h-4" />Share</button>
              </motion.div>
            </motion.div>
            <Confetti />
          </motion.div>
        )}
      </AnimatePresence>

      {/* mission briefing: one small card in the middle — the target, the limit if any, Ready */}
      <AnimatePresence>
        {briefOpen && !tutorialOpen && (
          <motion.div className="fixed inset-0 z-[80] grid place-items-center px-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60" onClick={() => setBriefOpen(false)} />
            <motion.div role="dialog" aria-modal aria-label={cfg.title} className="brief-card relative w-full max-w-[300px] rounded-[28px] px-6 pt-6 pb-5 text-center"
              initial={{ scale: 0.85, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: 'spring', damping: 16, stiffness: 260 }}>
              <div className="text-[11px] font-hud font-bold tracking-[0.22em] uppercase text-mute">{cfg.title}</div>
              <motion.div data-tiles="neon" className="mx-auto mt-4 w-fit" initial={{ rotate: -10, scale: 0.6 }} animate={{ rotate: -4, scale: 1 }} transition={{ type: 'spring', damping: 9, stiffness: 200, delay: 0.08 }}>
                <div className={cx('brief-tile grid place-items-center font-display font-black', cfg.objective.type === 'tile' && `t-${Math.min(cfg.objective.target, 2048)}`)}>
                  {opponent?.kind === 'ai' ? <Bot className="w-10 h-10" /> : ghostScores ? <Ghost className="w-10 h-10" /> : cfg.objective.type === 'tile' ? <span className={cfg.objective.target >= 1000 ? 'text-[26px]' : 'text-[34px]'}>{cfg.objective.target}</span> : <Target className="w-10 h-10" />}
                </div>
              </motion.div>
              <div className="mt-4 text-lg font-bold leading-tight">
                {opponent?.kind === 'ai' ? `Beat the ${opponent.name} AI` : ghostScores ? `Beat ${fmt(opponent?.finalScore ?? ghostScores[ghostScores.length - 1])} points` : goalText(cfg)}
              </div>
              {(cfg.timeLimit || cfg.moveLimit || opponent?.kind === 'ai') && (
                <div className="mt-2.5"><BriefChip icon={cfg.timeLimit || opponent?.kind === 'ai' ? Timer : Footprints}>{opponent?.kind === 'ai' ? fmtSec(matchTime ?? 120) : limitText(cfg)}</BriefChip></div>
              )}
              <Button icon={Play} size="lg" className="w-full mt-5" onClick={() => setBriefOpen(false)}>Ready</Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* results */}
      <Modal open={!!result} title={result?.outcome === 'won' ? 'Victory' : 'Game over'} dismissable={false}>
        {result && (
          <div>
            <div className="text-center">
              <div className={cx('inline-flex items-center gap-2 font-display font-bold text-lg tracking-wide', result.outcome === 'won' ? 'text-gold' : 'text-pink')}>
                {result.outcome === 'won' ? <Trophy className="w-5 h-5" /> : <Skull className="w-5 h-5" />}{result.session.opponent ? (result.outcome === 'won' ? 'You win' : 'You lose') : result.reason.title}
              </div>
              {!result.session.opponent && <p className="text-sm text-sub mt-1.5 max-w-[22rem] mx-auto leading-snug">{result.reason.detail}</p>}
              {result.session.stars !== undefined && (
                <div className="flex justify-center gap-1 mt-3">{[1, 2, 3].map((i) => <Star key={i} className={cx('w-7 h-7', i <= (result.session.stars ?? 0) ? 'text-gold fill-gold' : 'text-white/15')} />)}</div>
              )}
              <div className="font-hud font-bold text-5xl tabular-nums mt-3 leading-none">{fmt(result.session.score)}</div>
              <div className="text-xs text-mute font-hud tracking-[0.2em] mt-1">POINTS{result.bonus > 0 ? ` · INCL. +${fmt(result.bonus)} TIME BONUS` : ''}</div>
              {result.session.opponent && (
                <div className="mt-2 text-sm text-sub">{result.session.opponent.kind === 'ghost' ? 'Your ghost' : result.session.opponent.name}{result.session.opponent.kind === 'ai' ? ' AI' : ''}: <b className="text-white">{fmt(result.session.opponent.score)}</b></div>
              )}
              <div className="mt-4 flex justify-center flex-wrap gap-x-5 gap-y-1.5 text-sm">
                <span className="inline-flex items-center gap-1.5"><Grid3x3 className="w-4 h-4 text-gold" /><b>{result.session.maxTile}</b><span className="text-mute">best tile</span></span>
                <span className="inline-flex items-center gap-1.5"><Footprints className="w-4 h-4 text-cyan" /><b>{state.moves}</b><span className="text-mute">moves</span></span>
                <span className="inline-flex items-center gap-1.5"><Timer className="w-4 h-4 text-purple" /><b>{fmtDuration(result.session.durationSec)}</b></span>
              </div>
              <div className="mt-2 flex items-center justify-center gap-3 text-sm font-semibold">
                <span className="text-green">+{result.xp} XP{result.levelUp ? ' · Level up!' : ''}</span>
                {result.coins > 0 && <span className="inline-flex items-center gap-1"><Coin className="w-4 h-4" />+{result.coins + (adDoubled ? result.coins : 0)}</span>}
                {result.gems > 0 && <span className="inline-flex items-center gap-1"><GemIcon className="w-4 h-4" />+{result.gems}</span>}
              </div>
              {result.coins > 0 && !adDoubled && adsLeftToday(player) > 0 && (
                <button onClick={() => setAdOpen(true)} className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 h-8 !text-[13px] font-semibold bg-[#ffc83d]/15 text-[#c98a00] border border-[#ffc83d]/40"><PlayCircle className="w-4 h-4" />Watch ad · +{result.coins} more coins</button>
              )}
            </div>
            {result.unlocked.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5 justify-center">{result.unlocked.map((a) => <Chip key={a.id} color="#FFD700">{a.name}</Chip>)}</div>}
            {result.gate && <p className="mt-3 text-xs text-center text-sub flex items-start justify-center gap-1.5"><Lock className="w-3.5 h-3.5 shrink-0 mt-px" />{result.gate}</p>}
            {result.verified && <div className="mt-2 text-center text-xs text-mute">{result.verified}</div>}

            <div className="mt-5 grid gap-1.5">
              {onNext && result.outcome === 'won'
                ? <Button icon={ChevronRight} size="lg" onClick={onNext}>{nextLabel ?? 'Next level'}</Button>
                : <Button icon={RotateCcw} size="lg" onClick={restart} disabled={cfg.mode === 'daily' && (player.daily.attempts[todayKey()] ?? 0) >= DAILY_ATTEMPTS}>{cfg.mode === 'daily' ? `Try again (${Math.max(0, DAILY_ATTEMPTS - (player.daily.attempts[todayKey()] ?? 0))} left)` : 'Play again'}</Button>}
              <div className="flex justify-center">
                {onNext && result.outcome === 'won' && <PlainBtn icon={RotateCcw} onClick={restart}>Again</PlainBtn>}
                <PlainBtn icon={LayoutGrid} onClick={() => setModesOpen((o) => !o)}>Modes</PlainBtn>
                <PlainBtn icon={Home} onClick={() => router.push('/')}>Home</PlainBtn>
                <PlainBtn icon={Share2} onClick={() => shareResult()}>Share</PlainBtn>
                <PlainBtn icon={Film} onClick={() => router.push(`/replay/?id=${result.session.id}`)}>Replay</PlainBtn>
              </div>
              <AnimatePresence initial={false}>
                {modesOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {QUICK_MODES.map((m) => (
                        <a key={m.id} href={m.href} onClick={(e) => { e.preventDefault(); router.push(m.href); }} className="rounded-xl px-3 py-2.5 flex items-center gap-2 text-left bg-white/[0.04] hover:bg-white/[0.08] transition">
                          <m.icon className="w-5 h-5 shrink-0" style={{ color: m.color }} />
                          <span className="min-w-0"><span className="block text-sm font-semibold truncate">{m.name}</span><span className="block text-[11px] text-mute truncate">{m.tag}</span></span>
                        </a>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </Modal>

      <RewardedAd open={adOpen} bonusCoins={result?.coins} onClose={() => setAdOpen(false)} onReward={() => setAdDoubled(true)} />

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

function Hud({ label, value, children, danger, icon: Icon, tone }: { label: string; value: string; children?: React.ReactNode; danger?: boolean; icon?: typeof Timer; tone?: string }) {
  return (
    <div className={cx('hud-card relative glass rounded-2xl px-3 py-2 text-center hud-corner', danger && 'border-pink/60')} style={tone ? ({ '--tone': tone } as React.CSSProperties) : undefined}>
      <div className="hud-label text-[10px] uppercase tracking-[0.22em] text-mute font-hud font-bold flex items-center justify-center gap-1">{Icon && <Icon className="w-3 h-3" />}{label}</div>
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

function PowerBtn({ icon: Icon, label, count, onClick, disabled, filled }: { icon: typeof Undo2; label: string; count?: number; onClick: () => void; disabled?: boolean; filled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className={cx('relative h-14 rounded-2xl flex items-center justify-center gap-2 font-hud font-bold tracking-wider uppercase text-sm transition active:scale-95 disabled:opacity-35', filled ? 'btn-neon btn-3d' : 'glass hover:border-[color:var(--accent)]/50')}>
      <Icon className={cx('w-5 h-5', !filled && 'text-[color:var(--accent)]')} />{label}
      {count !== undefined && <span className="absolute top-1.5 right-2 text-[10px] text-mute">{count}</span>}
    </button>
  );
}

/** Falling confetti for the target celebration (skipped with reduced motion). */
function Confetti() {
  const [pieces] = useState(() => Array.from({ length: 70 }, (_, i) => ({
    x: Math.random() * 100, d: 1.6 + Math.random() * 1.8, delay: Math.random() * 0.8, r: Math.random() * 720 - 360,
    w: 6 + Math.random() * 6, color: ['#FFD700', '#00F5FF', '#FF2E93', '#9D4EDD', '#39FF14', '#FF8A00'][i % 6], drift: Math.random() * 30 - 15,
  })));
  const reduced = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced');
  if (reduced) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-[1000]" aria-hidden>
      {pieces.map((p, i) => (
        <motion.span key={i} className="absolute top-0 block rounded-[2px]" style={{ left: `${p.x}%`, width: p.w, height: p.w * 0.45, background: p.color, boxShadow: `0 0 6px ${p.color}` }}
          initial={{ y: '-10vh', x: 0, rotate: 0, opacity: 1 }} animate={{ y: '110vh', x: `${p.drift}vw`, rotate: p.r }} transition={{ duration: p.d, delay: p.delay, ease: 'easeIn', repeat: Infinity, repeatDelay: 0.3 }} />
      ))}
    </div>
  );
}

function BriefChip({ icon: Icon, children }: { icon: typeof Undo2; children: React.ReactNode }) {
  return <span className="brief-chip inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold"><Icon className="w-3.5 h-3.5" />{children}</span>;
}

function RoundBtn({ icon: Icon, label, count, onClick, disabled }: { icon: typeof Undo2; label: string; count?: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={count !== undefined ? `${label} (${count} left)` : label} className="group grid justify-items-center gap-1.5 transition active:scale-90 disabled:opacity-60">
      <span className="play-btn play-ctl relative w-14 h-14 grid place-items-center rounded-full">
        <Icon className="w-6 h-6" strokeWidth={2.4} />
        {count !== undefined && <span className="play-count absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full grid place-items-center !text-[11px] font-hud font-bold">{count}</span>}
      </span>
      <span className="play-ctl-label">{label}</span>
    </button>
  );
}

function PlainBtn({ icon: Icon, children, onClick }: { icon: typeof Undo2; children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={() => { sfx.click(); onClick(); }} className="flex-1 min-w-0 grid justify-items-center gap-1 rounded-xl py-2 !text-[12px] font-semibold text-sub hover:text-white hover:bg-white/5 active:scale-95 transition">
      <Icon className="w-5 h-5" />{children}
    </button>
  );
}

/** Ghost run (your own best) for a mode key, if one exists. */
export function ghostFor(key: string): Opponent | undefined {
  const s = bestSession(getData(), key);
  if (!s) return undefined;
  return { kind: 'ghost', name: 'Ghost', moves: decodeMoves(s.moves), finalScore: s.score };
}
export { replay };
