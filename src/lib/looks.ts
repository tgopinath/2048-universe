/* App themes ("looks"): each changes the whole feel — type, shapes, background,
   tiles, board and motion — not just colours. Some are free, others unlock in the Shop. */
import type { Price } from './economy';

export interface Look { id: string; name: string; mode: 'dark' | 'light'; price?: Price; swatch: string; tiles: string[]; font: string }

export const LOOKS: Look[] = [
  { id: 'neon', name: 'Neon', mode: 'dark', swatch: 'radial-gradient(circle at 30% 20%,#2a1a6e,#050510)', tiles: ['#00e1ef', '#a95cf0', '#ff2e93'], font: 'var(--font-orbitron)' },
  { id: 'minimal', name: 'Minimal', mode: 'light', swatch: '#ffffff', tiles: ['#dbe4ff', '#7c9cff', '#2f5bff'], font: 'var(--font-inter)' },
  { id: 'paper', name: 'Paper', mode: 'light', price: { coins: 600 }, swatch: 'repeating-linear-gradient(0deg,#f6efe1 0 22px,#e9dfcb 22px 23px)', tiles: ['#fff8e8', '#f4c95d', '#e07a5f'], font: 'var(--font-hand)' },
  { id: 'candy', name: 'Candy', mode: 'light', price: { coins: 600 }, swatch: 'linear-gradient(160deg,#ffe3f1,#e9dcff)', tiles: ['#ffd1e8', '#ffb870', '#7fdcc9'], font: 'var(--font-bubbly)' },
  { id: 'zen', name: 'Zen', mode: 'light', price: { coins: 800 }, swatch: 'linear-gradient(160deg,#f1ede2,#dfe8d6)', tiles: ['#e9e4d8', '#9fb7a3', '#4f7a63'], font: 'var(--font-round)' },
  { id: 'retro', name: 'Retro Arcade', mode: 'dark', price: { gems: 10 }, swatch: 'repeating-linear-gradient(0deg,#0b0b0b 0 3px,#151515 3px 4px)', tiles: ['#39ff14', '#ffd700', '#ff3b3b'], font: 'var(--font-pixel)' },
  { id: 'space', name: 'Space', mode: 'dark', price: { gems: 15 }, swatch: 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 60%,#fff,transparent),radial-gradient(circle at 70% 20%,#3b1d7a,#04040c 70%)', tiles: ['#7dd3fc', '#a78bfa', '#f0abfc'], font: 'var(--font-inter)' },
];

export const lookOf = (id?: string) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
export const lookOwned = (inventory: string[], l: Look) => !l.price || inventory.includes(`look:${l.id}`);
