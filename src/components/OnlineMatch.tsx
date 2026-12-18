'use client';
// Real-time match: identical seed for everyone, synced start time from the server,
// live score broadcast over Supabase Realtime, presence for disconnects, local move
// log for reconnects, and server-side replay validation of the final result.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ArrowLeft, Trophy, Skull, WifiOff, RotateCcw, Eye } from 'lucide-react';
import { move, newGame, classicConfig, encodeMoves, decodeMoves, fmtSec, type Dir, type GameState, type MoveResult } from '@/engine';
import { Board } from './Board';
import { Avatar, Button, Chip, Modal, cx, fmt } from './ui';
import { sb } from '@/lib/backend';
import { sfx } from '@/lib/sound';
import { haptic } from '@/lib/platform';
import { recordSession } from '@/lib/progression';

interface MatchRow { id: string; kind: '1v1' | '2v2'; seed: number; duration_sec: number; start_at: string; ends_at: string; status: string; winner_team: number | null; room_code: string | null }
interface Part { player_id: string; team: number; score: number | null; finished: boolean; dnf: boolean; rating_delta: number | null; player_profiles: { username: string; avatar: number; rating: number } }
interface Live { score: number; maxTile: number; moves: number; cells: (number | null)[]; over: boolean }

export function OnlineMatch({ matchId, userId, spectate, onExit }: { matchId: string; userId?: string; spectate?: boolean; onExit: () => void }) {
  const c = sb()!;
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [live, setLive] = useState<Record<string, Live>>({});
  const [online, setOnline] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  const [skew, setSkew] = useState(0);
  const [state, setState] = useState<GameState | null>(null);
  const [last, setLast] = useState<MoveResult | null>(null);
  const [submitted, setSubmitted] = useState<null | { ok: boolean; score?: number; reason?: string }>(null);
  const movesRef = useRef<Dir[]>([]);
  const chan = useRef<RealtimeChannel | null>(null);
  const storeKey = `u2048:match:${matchId}`;
  const cfg = useMemo(() => (match ? { ...classicConfig(Number(match.seed) >>> 0), timeLimit: match.duration_sec, mode: 'battle' as const, title: `Online ${match.kind}` } : null), [match]);

  const loadParts = useCallback(async () => {
    const { data } = await c.from('multiplayer_participants').select('player_id, team, score, finished, dnf, rating_delta, player_profiles(username, avatar, rating)').eq('match_id', matchId);
    setParts((data ?? []) as unknown as Part[]);
  }, [c, matchId]);
  const loadMatch = useCallback(async () => {
    const { data } = await c.from('multiplayer_matches').select('*').eq('id', matchId).single();
    if (data) setMatch(data as MatchRow);
  }, [c, matchId]);

  // initial load + server clock skew (Date header) + rebuild after reconnect
  useEffect(() => {
    loadMatch(); loadParts();
    fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/', { method: 'HEAD', headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
      .then((r) => { const d = r.headers.get('date'); if (d) setSkew(Date.parse(d) - Date.now()); }).catch(() => {});
  }, [loadMatch, loadParts]);

  useEffect(() => {
    if (!cfg || state) return;
    let s = newGame(cfg.rules, cfg.seed);
    const saved = spectate ? '' : (localStorage.getItem(storeKey) ?? '');
    const restored: Dir[] = [];
    for (const d of decodeMoves(saved)) { const r = move(s, d, cfg.rules); if (!r.moved) break; s = r.state; restored.push(d); }
    movesRef.current = restored;
    setState(s);
  }, [cfg, state, spectate, storeKey]);

  // realtime: broadcast + presence + db changes
  useEffect(() => {
    const ch = c.channel(`match:${matchId}`, { config: { presence: { key: userId ?? 'spectator-' + Math.random().toString(36).slice(2) }, broadcast: { self: false } } });
    ch.on('broadcast', { event: 'state' }, ({ payload }) => setLive((l) => ({ ...l, [payload.id]: payload.live })))
      .on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState();
        setOnline(Object.fromEntries(Object.keys(st).map((k) => [k, true])));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'multiplayer_participants', filter: `match_id=eq.${matchId}` }, () => loadParts())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'multiplayer_matches', filter: `id=eq.${matchId}` }, (p) => setMatch(p.new as MatchRow))
      .subscribe(async (status) => { if (status === 'SUBSCRIBED' && userId && !spectate) await ch.track({ at: Date.now() }); });
    chan.current = ch;
    return () => { c.removeChannel(ch); };
  }, [c, matchId, userId, spectate, loadParts]);

  useEffect(() => { const t = setInterval(() => setNow(Date.now() + skew), 200); return () => clearInterval(t); }, [skew]);

  const startAt = match?.start_at ? Date.parse(match.start_at) : null;
  const endsAt = match?.ends_at ? Date.parse(match.ends_at) : null;
  const phase = !match || match.status === 'waiting' || !startAt ? 'lobby' : now < startAt ? 'countdown' : endsAt && now < endsAt && !state?.over && !submitted ? 'playing' : 'done';
  const me = parts.find((p) => p.player_id === userId);
  const myTeam = me?.team ?? 1;

  const broadcast = useCallback((s: GameState) => {
    chan.current?.send({ type: 'broadcast', event: 'state', payload: { id: userId, live: { score: s.score, maxTile: s.maxTile, moves: s.moves, over: s.over, cells: s.cells.map((t) => (t && t.k === 'n' ? t.v : null)) } } });
  }, [userId]);

  const doMove = useCallback((d: Dir) => {
    if (spectate || phase !== 'playing' || !state || !cfg) return;
    const r = move(state, d, cfg.rules);
    if (!r.moved) { sfx.invalid(); haptic('error'); return; }
    movesRef.current.push(d);
    localStorage.setItem(storeKey, encodeMoves(movesRef.current));
    setState(r.state); setLast(r);
    sfx.slide(r.bestMerge); if (r.bestMerge) haptic('light');
    broadcast(r.state);
  }, [spectate, phase, state, cfg, storeKey, broadcast]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const m: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
      if (m[e.key]) { e.preventDefault(); doMove(m[e.key]); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [doMove]);

  // submit once when my run ends (time up or board locked)
  const submitting = useRef(false);
  useEffect(() => {
    if (spectate || !state || !match || !startAt || submitting.current || me?.finished) return;
    if (phase !== 'done' || match.status !== 'live') return;
    submitting.current = true;
    const dur = Math.min(match.duration_sec, Math.max(1, ((Math.min(now, endsAt ?? now)) - startAt) / 1000));
    broadcast(state);
    c.functions.invoke('submit-game', { body: { mode: 'battle', match_id: match.id, seed: match.seed, moves: encodeMoves(movesRef.current), duration_sec: Math.round(dur), client_score: state.score } })
      .then(({ data, error }) => {
        setSubmitted(error ? { ok: false, reason: error.message } : data);
        localStorage.removeItem(storeKey);
      });
  }, [phase, spectate, state, match, startAt, endsAt, now, me, c, storeKey, broadcast]);

  // after the deadline, ask the server to close the match (handles disconnected players)
  useEffect(() => {
    if (!match || match.status !== 'live' || !endsAt || now < endsAt + 16_000) return;
    const t = setTimeout(() => c.rpc('close_match', { p_match: match.id }).then(() => loadMatch()), 300);
    return () => clearTimeout(t);
  }, [match, endsAt, now, c, loadMatch]);

  // record locally once the server decides
  const recorded = useRef(false);
  useEffect(() => {
    if (spectate || !match || match.status !== 'finished' || recorded.current || !state || !cfg) return;
    recorded.current = true;
    const won = match.winner_team === myTeam;
    const opp = parts.filter((p) => p.team !== myTeam);
    recordSession({ mode: 'battle', title: `Online ${match.kind}`, config: cfg, moves: encodeMoves(movesRef.current), score: me?.score ?? state.score, maxTile: state.maxTile, merges: state.merges, durationSec: match.duration_sec, result: won ? 'won' : 'lost', undos: 0, hints: 0, opponent: { name: opp.map((o) => o.player_profiles.username).join(' & '), score: opp.reduce((a, o) => a + (o.score ?? 0), 0), kind: 'online' } });
    won ? sfx.victory() : sfx.defeat();
  }, [match, spectate, state, cfg, parts, myTeam, me]);

  const teamScore = (t: number) => parts.filter((p) => p.team === t).reduce((a, p) => a + (p.score ?? (p.player_id === userId ? state?.score ?? 0 : live[p.player_id]?.score ?? 0)), 0);
  const remaining = endsAt && startAt ? Math.max(0, (now < startAt ? match!.duration_sec * 1000 : endsAt - now) / 1000) : null;

  return (
    <div className="mx-auto w-full max-w-[980px] px-4 pb-8" style={{ paddingTop: 'calc(10px + var(--safe-top))' }}>
      <div className="flex items-center gap-2 h-12">
        <button aria-label="Leave" onClick={onExit} className="w-11 h-11 grid place-items-center rounded-xl border border-white/10 bg-white/5 text-sub"><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1 text-center">
          <div className="font-display text-[13px] font-bold tracking-[0.18em] uppercase">{spectate ? 'Spectating' : 'Online battle'} · {match?.kind ?? '…'}</div>
          <div className="text-[11px] text-mute font-hud tracking-widest">{match?.room_code ? `ROOM ${match.room_code}` : 'SAME SEED · SERVER VALIDATED'}</div>
        </div>
        {spectate ? <Chip color="#A5A5C7"><Eye className="w-3 h-3" />Live</Chip> : <div className="w-11" />}
      </div>

      {/* versus header */}
      <div className="glass rounded-2xl p-3 mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <TeamCol parts={parts.filter((p) => p.team === 1)} online={online} live={live} align="left" color="#00F5FF" total={teamScore(1)} userId={userId} myScore={state?.score} />
        <div className="text-center">
          <div className="font-display font-black text-2xl" style={{ background: 'linear-gradient(90deg,#00F5FF,#FF2E93)', WebkitBackgroundClip: 'text', color: 'transparent' }}>VS</div>
          <div className="font-hud font-bold text-lg tabular-nums">{remaining !== null ? fmtSec(Math.ceil(remaining)) : '—'}</div>
        </div>
        <TeamCol parts={parts.filter((p) => p.team === 2)} online={online} live={live} align="right" color="#FF2E93" total={teamScore(2)} userId={userId} myScore={state?.score} />
      </div>

      <div className="grid md:grid-cols-[1fr_300px] gap-4 mt-3">
        <div className="relative">
          {spectate ? (
            <div className="grid grid-cols-2 gap-3">
              {parts.map((p) => <MiniLive key={p.player_id} name={p.player_profiles.username} live={live[p.player_id]} team={p.team} />)}
            </div>
          ) : state && <Board state={state} last={last} onMove={doMove} />}
          {phase === 'lobby' && <Overlay>Waiting for players… {match?.room_code && <div className="text-sm text-sub mt-2 font-sans tracking-normal">Share room code <b className="text-white">{match.room_code}</b></div>}</Overlay>}
          {phase === 'countdown' && startAt && <Overlay><span className="text-7xl neon-text">{Math.max(1, Math.ceil((startAt - now) / 1000))}</span></Overlay>}
        </div>
        {!spectate && (
          <div className="grid gap-3 content-start">
            {parts.filter((p) => p.player_id !== userId).map((p) => <MiniLive key={p.player_id} name={p.player_profiles.username} live={live[p.player_id]} team={p.team} disconnected={phase === 'playing' && !online[p.player_id]} />)}
          </div>
        )}
      </div>

      <Modal open={match?.status === 'finished' && !spectate} title={match?.winner_team === myTeam ? 'Victory' : match?.winner_team === 0 ? 'Draw' : 'Defeat'} dismissable={false}>
        <div className="text-center">
          {match?.winner_team === myTeam ? <Trophy className="w-12 h-12 mx-auto text-gold" /> : <Skull className="w-12 h-12 mx-auto text-pink" />}
          <div className="grid gap-2 mt-4 text-left">
            {parts.sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map((p) => (
              <div key={p.player_id} className={cx('flex items-center gap-3 glass rounded-xl px-3 py-2', p.player_id === userId && 'glass-hi')}>
                <Avatar id={p.player_profiles.avatar} size={30} />
                <span className="flex-1 text-sm font-semibold truncate">{p.player_profiles.username}{p.dnf ? ' · DNF' : ''}</span>
                <span className="font-hud font-bold">{fmt(p.score ?? 0)}</span>
                {p.rating_delta !== null && <span className={cx('text-xs font-hud w-10 text-right', p.rating_delta >= 0 ? 'text-green' : 'text-pink')}>{p.rating_delta >= 0 ? '+' : ''}{p.rating_delta}</span>}
              </div>
            ))}
          </div>
          {submitted && !submitted.ok && <p className="text-xs text-pink mt-2">Your result was rejected: {submitted.reason}</p>}
          <div className="grid grid-cols-2 gap-2 mt-5">
            <Button icon={RotateCcw} onClick={onExit}>Rematch</Button>
            <Button variant="ghost" onClick={onExit}>Lobby</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 z-30 grid place-items-center rounded-[22px] bg-black/65 text-center font-display font-black text-xl tracking-wider p-6">{children}</div>;
}

function TeamCol({ parts, online, live, align, color, total, userId, myScore }: { parts: Part[]; online: Record<string, boolean>; live: Record<string, Live>; align: 'left' | 'right'; color: string; total: number; userId?: string; myScore?: number }) {
  return (
    <div className={cx('min-w-0', align === 'right' && 'text-right')}>
      <div className={cx('flex gap-1.5', align === 'right' && 'justify-end')}>
        {parts.map((p) => <Avatar key={p.player_id} id={p.player_profiles.avatar} size={34} online={!!online[p.player_id]} />)}
      </div>
      <div className="text-xs font-semibold truncate mt-1">{parts.map((p) => p.player_profiles.username).join(' & ') || 'Waiting…'}</div>
      <div className="font-hud font-bold text-2xl tabular-nums" style={{ color, textShadow: `0 0 12px ${color}` }}>{fmt(total)}</div>
      <div className="text-[10px] text-mute font-hud">{parts.map((p) => (p.player_id === userId ? myScore : live[p.player_id]?.score) !== undefined ? `R${p.player_profiles.rating}` : '').join(' ')}</div>
    </div>
  );
}

function MiniLive({ name, live, team, disconnected }: { name: string; live?: Live; team: number; disconnected?: boolean }) {
  const size = live ? Math.round(Math.sqrt(live.cells.length)) : 4;
  return (
    <div className="glass rounded-2xl p-3">
      <div className="flex items-center justify-between text-xs font-semibold mb-2"><span className="truncate" style={{ color: team === 1 ? '#00F5FF' : '#FF2E93' }}>{name}</span><span className="font-hud">{fmt(live?.score ?? 0)}</span></div>
      <div className="grid gap-1 aspect-square" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {(live?.cells ?? Array(16).fill(null)).map((v, i) => (
          <div key={i} className={cx('rounded-md grid place-items-center text-[10px] font-hud font-bold', v ? (v > 2048 ? 't-max' : `t-${v}`) : 'cell-slot')}>{v ?? ''}</div>
        ))}
      </div>
      {disconnected && <div className="text-[11px] text-orange mt-2 flex items-center gap-1"><WifiOff className="w-3 h-3" />Disconnected — waiting to reconnect</div>}
    </div>
  );
}
