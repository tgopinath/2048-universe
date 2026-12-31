/* App themes ("looks"): each changes the whole feel — type, shapes, background,
   tiles, board and motion — not just colours. Some are free, others unlock in the Shop. */
import type { Price } from './economy';

export interface Look { id: string; name: string; mode: 'dark' | 'light'; price?: Price; swatch: string; /** preview tiles 2, 32, 256 as [background, number colour] — must match the real tile CSS */
  tiles: [string, string][]; font: string }

export const LOOKS: Look[] = [
  { id: 'neon', name: 'Neon', mode: 'dark', swatch: 'radial-gradient(circle at 30% 20%,#2a1a6e,#050510)', tiles: [['#111a33', '#8ff7ff'], ['linear-gradient(145deg,#a95cf0,#7d32c8)', '#fff'], ['linear-gradient(145deg,#ff4fa5,#ff1f7d)', '#fff']], font: 'var(--font-orbitron)' },
  { id: 'minimal', name: 'Minimal', mode: 'light', swatch: '#ffffff', tiles: [['radial-gradient(46% 17% at 50% 17%,rgba(255,255,255,.88),rgba(255,255,255,.34) 88%,transparent),radial-gradient(78% 46% at 50% 100%,#c9a2ff,transparent),#8b45f5', '#fff'], ['radial-gradient(46% 17% at 50% 17%,rgba(255,255,255,.88),rgba(255,255,255,.34) 88%,transparent),radial-gradient(78% 46% at 50% 100%,#8df0a0,transparent),#22b84f', '#fff'], ['radial-gradient(46% 17% at 50% 17%,rgba(255,255,255,.88),rgba(255,255,255,.34) 88%,transparent),radial-gradient(78% 46% at 50% 100%,#7ff2df,transparent),#12b3a0', '#fff']], font: 'var(--font-bubbly)' },
  { id: 'paper', name: 'Paper', mode: 'light', price: { coins: 600 }, swatch: 'repeating-linear-gradient(0deg,#f6efe1 0 22px,#e9dfcb 22px 23px)', tiles: [['#fffdf6', '#2b2116'], ['#f8b26a', '#2b2116'], ['#c95b8f', '#fffaf0']], font: 'var(--font-hand)' },
  { id: 'candy', name: 'Candy', mode: 'light', price: { coins: 600 }, swatch: 'linear-gradient(160deg,#ffe3f1,#e9dcff)', tiles: [['#fff4f8', '#c2185b'], ['#ffcf8a', '#6b3a00'], ['#7fdcc9', '#00453a']], font: 'var(--font-bubbly)' },
  { id: 'zen', name: 'Zen', mode: 'light', price: { coins: 800 }, swatch: 'linear-gradient(160deg,#f1ede2,#dfe8d6)', tiles: [['#f3f0e8', '#4a4436'], ['#a9bba8', '#fff'], ['#57836b', '#fff']], font: 'var(--font-round)' },
  { id: 'retro', name: 'Retro Arcade', mode: 'dark', price: { gems: 10 }, swatch: 'repeating-linear-gradient(0deg,#0b0b0b 0 3px,#151515 3px 4px)', tiles: [['#2b2b2b', '#39ff14'], ['#39ff14', '#0b0b0b'], ['#ff3b3b', '#fff']], font: 'var(--font-pixel)' },
  { id: 'space', name: 'Space', mode: 'dark', price: { gems: 15 }, swatch: 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 60%,#fff,transparent),radial-gradient(circle at 70% 20%,#3b1d7a,#04040c 70%)', tiles: [['rgba(125,211,252,.18)', '#e0f2fe'], ['rgba(139,92,246,.55)', '#fff'], ['rgba(232,121,249,.65)', '#fff']], font: 'var(--font-inter)' },
];

export const lookOf = (id?: string) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];
export const lookOwned = (inventory: string[], l: Look) => !l.price || inventory.includes(`look:${l.id}`);
