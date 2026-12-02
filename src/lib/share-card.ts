'use client';
// Public stats snapshot (encoded into the URL — works with no backend) + PNG share card.
import { levelFromXp } from './progression';
import type { PlayerData } from './store';

export interface Snapshot { v: 1; n: string; a: number; c: string; lv: number; xp: number; g: number; w: number; bs: number; bt: number; m: number; pt: number; lc: number; ach: number; st: number; ts: number }

export function snapshot(d: PlayerData): Snapshot {
  return {
    v: 1, n: d.profile.name, a: d.profile.avatar, c: d.profile.country, lv: levelFromXp(d.xp).level, xp: d.xp, g: d.totals.games, w: d.totals.wins,
    bs: d.totals.bestScore, bt: d.totals.bestTile, m: d.totals.merges, pt: d.totals.playSec, lc: Object.keys(d.levels).length,
    ach: Object.keys(d.achievements).length, st: d.totals.bestStreak, ts: Date.now(),
  };
}
export const encodeSnap = (s: Snapshot) => btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function decodeSnap(s: string): Snapshot | null {
  try { const o = JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))); return o?.v === 1 ? o : null; } catch { return null; }
}

export async function renderCard(title: string, lines: [string, string][], name: string): Promise<Blob | null> {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (!x) return null;
  await document.fonts?.ready;
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0b0b2a'); g.addColorStop(0.6, '#050510'); g.addColorStop(1, '#1a0620');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // grid
  x.strokeStyle = 'rgba(0,245,255,0.07)'; x.lineWidth = 2;
  for (let i = 0; i < W; i += 60) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let j = 0; j < H; j += 60) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
  const glow = (col: string, b: number) => { x.shadowColor = col; x.shadowBlur = b; };
  const font = (w: number, s: number, fam = 'Orbitron') => `${w} ${s}px ${getComputedStyle(document.documentElement).getPropertyValue(fam === 'Orbitron' ? '--font-orbitron' : '--font-rajdhani').trim() || fam}, sans-serif`;
  // frame
  const fg = x.createLinearGradient(0, 0, W, 0); fg.addColorStop(0, '#00F5FF'); fg.addColorStop(0.55, '#9D4EDD'); fg.addColorStop(1, '#FF2E93');
  glow('#9D4EDD', 30); x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(40, 40, W - 80, H - 80); x.shadowBlur = 0;
  x.textAlign = 'center';
  x.fillStyle = fg; x.font = font(900, 92); glow('#00F5FF', 24); x.fillText('2048', W / 2, 190);
  x.shadowBlur = 0; x.fillStyle = '#fff'; x.font = font(700, 34); x.fillText('U N I V E R S E', W / 2, 245);
  x.fillStyle = '#A5A5C7'; x.font = font(600, 44, 'Rajdhani'); x.fillText(title.toUpperCase(), W / 2, 350);
  x.fillStyle = '#fff'; x.font = font(900, 64); glow('#FF2E93', 18); x.fillText(name, W / 2, 440); x.shadowBlur = 0;
  lines.slice(0, 8).forEach(([k, v], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const cx = col ? W * 0.72 : W * 0.28, cy = 560 + row * 175;
    x.fillStyle = 'rgba(255,255,255,0.04)'; x.strokeStyle = 'rgba(120,120,220,0.25)'; x.lineWidth = 2;
    x.beginPath(); x.roundRect(cx - 220, cy - 80, 440, 140, 28); x.fill(); x.stroke();
    x.fillStyle = '#696987'; x.font = font(700, 30, 'Rajdhani'); x.fillText(k.toUpperCase(), cx, cy - 25);
    x.fillStyle = i % 3 === 0 ? '#00F5FF' : i % 3 === 1 ? '#FFD700' : '#FF2E93'; glow(x.fillStyle as string, 14);
    x.font = font(700, 64, 'Rajdhani'); x.fillText(v, cx, cy + 40); x.shadowBlur = 0;
  });
  x.fillStyle = '#696987'; x.font = font(700, 30, 'Rajdhani'); x.fillText('MERGE · COMPETE · CONQUER', W / 2, H - 90);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

export async function downloadBlob(b: Blob, name: string) {
  const file = new File([b], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: '2048 Universe' }); return; } catch { /* fall through to download */ }
  }
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
