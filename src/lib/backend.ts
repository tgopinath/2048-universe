'use client';
// Optional Supabase backend. With no env vars the app is fully playable offline and every
// online screen says plainly that it needs the backend — no fake players or rankings.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let client: SupabaseClient | null = null;

export const backendEnabled = () => Boolean(url && key);

export function sb(): SupabaseClient | null {
  if (!backendEnabled()) return null;
  if (!client) client = createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

export interface LeaderRow { rank: number; player_id: string; username: string; avatar: number; country: string; score: number; xp: number; wins: number; win_pct: number }

export async function fetchLeaderboard(board: string, period: string, page = 0, search = ''): Promise<LeaderRow[]> {
  const c = sb();
  if (!c) return [];
  const { data, error } = await c.rpc('leaderboard', { p_board: board, p_period: period, p_offset: page * 25, p_search: search || null });
  if (error) throw error;
  return (data ?? []) as LeaderRow[];
}

/** Submit a finished game for server-side replay validation. */
export async function submitGame(payload: { mode: string; seed: number; rules?: unknown; moves: string; duration_sec: number; match_id?: string; level?: number; tournament?: string; client_score: number }) {
  const c = sb();
  if (!c) return null;
  const { data: auth } = await c.auth.getSession();
  if (!auth.session) return null;
  const { data, error } = await c.functions.invoke('submit-game', { body: payload });
  if (error) throw error;
  return data as { ok: boolean; score: number; session_id: string; reason?: string };
}
