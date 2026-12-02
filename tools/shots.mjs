// Portfolio screenshots of the live 2048 Universe site: 600-wide phone JPEGs in prototype/shots/
// and a 1440x900 desktop shot at prototype/web.jpg.
// Usage: node tools/shots.mjs [url]   (needs playwright-core and Google Chrome)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright-core'); }
catch { pw = require(path.join(process.env.HOME, 'Documents/Practice/hold-the-line/ClockScreenSaver/node_modules/playwright-core')); }
const BASE = (process.argv[2] || 'https://2048-universe.vercel.app').replace(/\/$/, '');
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'prototype');
const wait = ms => new Promise(r => setTimeout(r, ms));

const browser = await pw.chromium.launch({ channel: 'chrome', headless: true });

async function open(p, route) {
  await p.goto(BASE + route, { waitUntil: 'networkidle' });
  await wait(700);
  const enter = p.getByRole('button', { name: 'Enter the Universe' });
  if (await enter.isVisible().catch(() => false)) {
    const field = p.locator('input').first();
    await field.fill('Nova');
    await enter.click(); await wait(800);
  }
  const collect = p.getByRole('button', { name: 'Collect' });
  if (await collect.isVisible().catch(() => false)) { await collect.click(); await wait(900); }
}
// Plays a fixed key pattern so the board looks mid-game.
async function play(p, n) {
  const keys = ['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowDown'];
  for (let i = 0; i < n; i++) { await p.keyboard.press(keys[i % keys.length]); await wait(140); }
  await wait(600);
}

// One phone context for every shot, so onboarding and the daily reward are dismissed once.
const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 600 / 390, isMobile: true, hasTouch: true });
const pp = await pctx.newPage();
const errs = [];
pp.on('pageerror', e => errs.push(e.message));
pp.on('console', m => m.type() === 'error' && errs.push(m.text()));
async function phone(name, route, steps = async () => {}) {
  await open(pp, route);
  await steps(pp);
  await pp.screenshot({ path: path.join(OUT, 'shots', name + '.jpg'), type: 'jpeg', quality: 86 });
}

await phone('home', '/');
await phone('game', '/game/?mode=classic', p => play(p, 60));
await phone('home', '/');
await phone('play', '/play/');
await phone('campaign', '/campaign/');
await phone('battle', '/battle/');
await pctx.close();
if (errs.length) console.log('console errors:', errs);

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const d = await ctx.newPage();
await open(d, '/');
await d.screenshot({ path: path.join(OUT, 'web.jpg'), type: 'jpeg', quality: 86 });
await open(d, '/game/?mode=classic'); await play(d, 60);
await d.screenshot({ path: path.join(OUT, 'web-game.jpg'), type: 'jpeg', quality: 86 });
await browser.close();
console.log('shots written to', OUT);
