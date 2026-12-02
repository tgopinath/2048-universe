// Server-side validation. The client sends only (mode, seed, moves, duration).
// The server rebuilds the rules itself, replays every move with the SAME engine
// the game uses, and records the replayed score — client scores are never trusted.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  replay, decodeMoves, classicConfig, timeAttackConfig, survivalConfig, dailyConfig, levelConfig, todayKey, DAILY_ATTEMPTS,
  type GameConfig,
} from '../_shared/engine/index.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX_MOVES_PER_SEC = 12;

async function sha(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: auth } = await admin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return json({ ok: false, reason: 'not signed in' }, 401);

  let body: { mode: string; seed: number; moves: string; duration_sec: number; match_id?: string; level?: number; tournament?: string; client_score?: number };
  try { body = await req.json(); } catch { return json({ ok: false, reason: 'bad body' }, 400); }
  const { mode, moves, duration_sec } = body;
  let seed = Number(body.seed) >>> 0;
  const report = (kind: string, detail: unknown) => admin.from('reports').insert({ player_id: user.id, kind, detail });

  // 1 · rules come from the server, never the client
  let cfg: GameConfig | null = null;
  let matchRow: { id: string; seed: number; duration_sec: number; start_at: string; ends_at: string; status: string } | null = null;
  if (body.match_id) {
    const { data } = await admin.from('multiplayer_matches').select('id, seed, duration_sec, start_at, ends_at, status').eq('id', body.match_id).single();
    const { data: part } = await admin.from('multiplayer_participants').select('finished').eq('match_id', body.match_id).eq('player_id', user.id).single();
    if (!data || !part) return json({ ok: false, reason: 'not in this match' }, 403);
    if (part.finished) return json({ ok: false, reason: 'already submitted' }, 409);
    if (Date.now() > Date.parse(data.ends_at) + 20_000) return json({ ok: false, reason: 'submitted too late' }, 409);
    matchRow = data;
    seed = Number(data.seed) >>> 0;
    cfg = { ...classicConfig(seed), timeLimit: data.duration_sec };
  } else if (mode === 'classic') cfg = classicConfig(seed);
  else if (mode.startsWith('time-')) cfg = timeAttackConfig(seed, Number(mode.slice(5)));
  else if (mode === 'survival') cfg = survivalConfig(seed);
  else if (mode === 'daily') {
    cfg = dailyConfig(todayKey());
    seed = cfg.seed; // the daily seed is fixed for everyone
    const { count } = await admin.from('game_sessions').select('id', { count: 'exact', head: true }).eq('player_id', user.id).eq('mode', 'daily').eq('day', todayKey());
    if ((count ?? 0) >= DAILY_ATTEMPTS) { await report('daily_attempts', { count }); return json({ ok: false, reason: 'no daily attempts left' }, 429); }
  } else if (mode === 'level' && body.level) cfg = levelConfig(body.level);
  let tour: { id: string; seed: number } | null = null;
  if (mode === 'tournament' && body.tournament) {
    const { data: t } = await admin.from('tournaments').select('id, seed, starts_at, ends_at').eq('slug', body.tournament).single();
    const { data: tp } = t ? await admin.from('tournament_participants').select('attempts').eq('tournament_id', t.id).eq('player_id', user.id).single() : { data: null };
    if (!t || !tp) return json({ ok: false, reason: 'not entered in this tournament' }, 403);
    if (Date.now() < Date.parse(t.starts_at) || Date.now() > Date.parse(t.ends_at) + 60_000) return json({ ok: false, reason: 'tournament not live' }, 409);
    tour = { id: t.id, seed: Number(t.seed) >>> 0 };
    seed = tour.seed;
    cfg = classicConfig(seed);
  }
  if (!cfg) return json({ ok: false, reason: 'mode not ranked' }, 400);

  // 2 · replay every move
  const inputs = decodeMoves(moves ?? '');
  const r = replay(cfg.rules, seed, inputs);
  if (!r.valid || r.applied !== inputs.length) { await report('invalid_replay', { mode, seed, applied: r.applied, total: inputs.length }); return json({ ok: false, reason: 'moves do not replay' }, 422); }

  // 3 · plausibility: human speed and time limits
  const dur = Math.max(1, Number(duration_sec) || 0);
  if (inputs.length / dur > MAX_MOVES_PER_SEC) { await report('speed', { moves: inputs.length, dur }); return json({ ok: false, reason: 'too fast to be human' }, 422); }
  if (cfg.timeLimit && dur > cfg.timeLimit + 5) return json({ ok: false, reason: 'over time limit' }, 422);
  if (cfg.moveLimit && inputs.length > cfg.moveLimit) return json({ ok: false, reason: 'over move limit' }, 422);
  if (typeof body.client_score === 'number' && Math.abs(body.client_score - r.state.score) > 0 && mode !== 'time-30' && !mode.startsWith('time-')) {
    await report('score_mismatch', { client: body.client_score, server: r.state.score });
  }

  const s = r.state;
  const won = cfg.objective.type === 'tile' ? s.maxTile >= cfg.objective.target : cfg.objective.type === 'score' ? s.score >= cfg.objective.target : false;
  const bonus = won && cfg.timeLimit && mode.startsWith('time-') ? Math.max(0, Math.round((cfg.timeLimit - dur) * 10)) : 0;
  const score = s.score + bonus;

  // 4 · record (unique moves_hash blocks duplicate submissions)
  const moves_hash = await sha(`${mode}:${seed}:${moves}`);
  const { data: session, error } = await admin.from('game_sessions').insert({
    player_id: user.id, mode: matchRow ? 'battle' : mode, seed, score, max_tile: s.maxTile, merges: s.merges, moves: inputs.length,
    duration_sec: Math.round(dur), result: won ? 'won' : 'lost', match_id: matchRow?.id ?? null, tournament_id: tour?.id ?? null, moves_hash,
  }).select('id').single();
  if (error) {
    if (error.code === '23505') { await report('duplicate', { mode, seed }); return json({ ok: false, reason: 'duplicate submission' }, 409); }
    return json({ ok: false, reason: error.message }, 500);
  }
  await admin.from('game_moves').insert({ session_id: session.id, moves });

  // 5 · stats + XP (server-side)
  const { data: st } = await admin.from('player_statistics').select('*').eq('player_id', user.id).single();
  if (st) {
    await admin.from('player_statistics').update({
      games: st.games + 1, wins: st.wins + (won ? 1 : 0), losses: st.losses + (won ? 0 : 1), play_sec: st.play_sec + Math.round(dur),
      merges: st.merges + s.merges, best_score: Math.max(st.best_score, score), best_tile: Math.max(st.best_tile, s.maxTile),
      streak: won ? st.streak + 1 : 0, best_streak: Math.max(st.best_streak, won ? st.streak + 1 : 0), updated_at: new Date().toISOString(),
    }).eq('player_id', user.id);
  }
  const xp = 10 + Math.min(150, Math.floor(score / 120)) + (won ? 40 : 0);
  const { data: prof } = await admin.from('player_profiles').select('xp').eq('id', user.id).single();
  if (prof) await admin.from('player_profiles').update({ xp: prof.xp + xp }).eq('id', user.id);
  if (mode === 'level' && body.level && won) {
    await admin.from('player_level_progress').upsert({ player_id: user.id, level: body.level, stars: 1, best_score: score, completed_at: new Date().toISOString() });
  }

  if (tour) {
    const { data: tp } = await admin.from('tournament_participants').select('best_score, attempts').eq('tournament_id', tour.id).eq('player_id', user.id).single();
    if (tp) await admin.from('tournament_participants').update({ best_score: Math.max(tp.best_score, score), attempts: tp.attempts + 1 }).eq('tournament_id', tour.id).eq('player_id', user.id);
  }

  // 6 · multiplayer: store result, close the match once everyone is in
  if (matchRow) {
    await admin.from('multiplayer_participants').update({ score, max_tile: s.maxTile, finished: true }).eq('match_id', matchRow.id).eq('player_id', user.id);
    const { count } = await admin.from('multiplayer_participants').select('player_id', { count: 'exact', head: true }).eq('match_id', matchRow.id).eq('finished', false);
    if ((count ?? 0) === 0) {
      // all results in: close as service role (bypasses the deadline wait)
      await admin.rpc('close_match', { p_match: matchRow.id });
    }
  }
  return json({ ok: true, score, session_id: session.id, xp });
});
