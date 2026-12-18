'use client';
/* Voice actions on whatever screen is open: a highlight that moves between buttons,
   clicking by name, scrolling, and buying. */

const SEL = 'button, a[href], [role=button], [role=switch], [role=tab], input:not([type=hidden]), select, summary';
let focused: HTMLElement | null = null;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const labelOf = (el: HTMLElement) => norm(el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || (el as HTMLInputElement).value || '');

function visible(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width < 6 || r.height < 6) return false;
  const cs = getComputedStyle(el);
  if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0 || cs.pointerEvents === 'none') return false;
  if ((el as HTMLButtonElement).disabled) return false;
  return !el.closest('[aria-hidden=true], [inert]');
}
const inView = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };

/** Clickable things the player can reach now (only inside an open dialog, if there is one). */
function clickables(): HTMLElement[] {
  const dialogs = [...document.querySelectorAll<HTMLElement>('[role=dialog], [aria-modal=true]')].filter(visible);
  const root: ParentNode = dialogs.length ? dialogs[dialogs.length - 1] : document;
  return [...root.querySelectorAll<HTMLElement>(SEL)].filter(visible);
}

export function setFocus(el: HTMLElement | null) {
  focused?.classList.remove('voice-focus');
  focused = el;
  if (el) { el.classList.add('voice-focus'); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}
export const clearFocus = () => setFocus(null);

const centre = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

/** Move the highlight: up/down/left/right by position on screen, next/previous in reading order. */
export function moveFocus(dir: 'up' | 'down' | 'left' | 'right' | 'next' | 'previous'): boolean {
  const all = clickables();
  if (!all.length) return false;
  if (!focused || !document.contains(focused) || !all.includes(focused)) {
    setFocus(all.find(inView) ?? all[0]);
    return true;
  }
  if (dir === 'next' || dir === 'previous') {
    const i = all.indexOf(focused);
    setFocus(all[(i + (dir === 'next' ? 1 : -1) + all.length) % all.length]);
    return true;
  }
  const c = centre(focused);
  let best: HTMLElement | null = null, bestScore = Infinity;
  for (const el of all) {
    if (el === focused || el.contains(focused) || focused.contains(el)) continue;
    const p = centre(el), dx = p.x - c.x, dy = p.y - c.y;
    const main = dir === 'down' ? dy : dir === 'up' ? -dy : dir === 'right' ? dx : -dx;
    const side = dir === 'down' || dir === 'up' ? Math.abs(dx) : Math.abs(dy);
    if (main <= 4) continue;
    const score = main + side * 2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) { setFocus(best); return true; }
  // nothing further that way: scroll a little so more comes into view
  if (dir === 'down' || dir === 'up') scrollPage(dir);
  return false;
}

/** Best match for a spoken name: exact, then starts-with, then all words present. */
export function findByName(name: string): HTMLElement | null {
  const q = norm(name);
  if (!q) return null;
  const qw = q.split(' ');
  let best: HTMLElement | null = null, bestScore = 0;
  for (const el of clickables()) {
    const l = labelOf(el);
    if (!l) continue;
    let s = 0;
    if (l === q) s = 100;
    else if (l.startsWith(q)) s = 60;
    else if (qw.every((w) => l.split(' ').includes(w))) s = 40;
    else if (l.includes(q)) s = 25;
    if (!s) continue;
    s -= Math.min(20, l.length / 10); // prefer short, specific labels
    if (inView(el)) s += 10;
    if (s > bestScore) { bestScore = s; best = el; }
  }
  return best;
}

export function press(el: HTMLElement) {
  setFocus(el);
  if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'search' || el.type === 'email')) { el.focus(); return; }
  el.click();
}

/** "click" alone presses the highlight; "click shop" presses the button called Shop. */
export function clickTarget(target?: string): 'ok' | 'none' | 'notfound' {
  if (!target) {
    if (focused && document.contains(focused) && visible(focused)) { press(focused); return 'ok'; }
    return 'none';
  }
  const el = findByName(target);
  if (!el) return 'notfound';
  press(el);
  return 'ok';
}

export function focusTarget(target: string): boolean {
  const el = findByName(target);
  if (el) setFocus(el);
  return !!el;
}

const BUY_WORDS = /\b(buy|pay|unlock|purchase|get|confirm)\b/;
/** "pay" presses the purchase button: the named item's, the highlighted one, or the only one on screen. */
export function payTarget(target?: string): 'ok' | 'notfound' {
  if (target) {
    // the item row named, then the price button inside it
    const named = findByName(target);
    if (named) {
      const row = named.closest('section, li, [class*=card], [class*=Card], div') as HTMLElement | null;
      const btn = row ? [...row.querySelectorAll<HTMLElement>('button')].filter(visible).find((b) => b !== named && (BUY_WORDS.test(labelOf(b)) || /\d/.test(labelOf(b)))) : null;
      press(btn ?? named);
      return 'ok';
    }
    return 'notfound';
  }
  if (focused && document.contains(focused) && visible(focused)) { press(focused); return 'ok'; }
  const btn = clickables().find((b) => inView(b) && BUY_WORDS.test(labelOf(b)));
  if (btn) { press(btn); return 'ok'; }
  return 'notfound';
}

/** "yes" / "confirm": the positive button in the open dialog. */
export function confirmDialog(): boolean {
  const btn = clickables().find((b) => /^(yes|confirm|buy|pay|unlock|ok|okay|continue|got it|claim|done)\b/.test(labelOf(b)));
  if (btn) { press(btn); return true; }
  return false;
}

/** short eased scroll that works the same on every phone (some WebViews ignore smooth scrolling) */
function glide(el: HTMLElement | Window, dx: number, dy: number) {
  const get = () => (el === window ? { x: scrollX, y: scrollY } : { x: (el as HTMLElement).scrollLeft, y: (el as HTMLElement).scrollTop });
  const start = get(), t0 = performance.now(), dur = 260;
  const step = (t: number) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    const x = start.x + dx * e, y = start.y + dy * e;
    if (el === window) window.scrollTo(x, y); else { (el as HTMLElement).scrollLeft = x; (el as HTMLElement).scrollTop = y; }
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // if animation frames are paused, still land in the right place
  setTimeout(() => { const n = get(); if (Math.abs(n.y - (start.y + dy)) > 2 || Math.abs(n.x - (start.x + dx)) > 2) { if (el === window) window.scrollTo(start.x + dx, start.y + dy); else { (el as HTMLElement).scrollLeft = start.x + dx; (el as HTMLElement).scrollTop = start.y + dy; } } }, dur + 120);
}

export function scrollPage(dir: 'up' | 'down' | 'left' | 'right' | 'top' | 'bottom') {
  if (dir === 'top') { glide(window, 0, -scrollY); return; }
  if (dir === 'bottom') { glide(window, 0, document.documentElement.scrollHeight - innerHeight - scrollY); return; }
  if (dir === 'left' || dir === 'right') {
    // the sideways rail around the highlight, or the first one on screen
    const rail = (focused?.closest('[class*=overflow-x], [class*=snap-x]') as HTMLElement | null)
      ?? [...document.querySelectorAll<HTMLElement>('[class*=overflow-x-auto], [class*=snap-x]')].find(inView) ?? null;
    if (rail) glide(rail, (dir === 'right' ? 1 : -1) * rail.clientWidth * 0.8, 0);
    return;
  }
  // a scrolling panel (dialog) first, else the page
  const panel = [...document.querySelectorAll<HTMLElement>('[role=dialog] *')].find((e) => e.scrollHeight > e.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
  glide(panel ?? window, 0, (dir === 'down' ? 1 : -1) * innerHeight * 0.7);
}
