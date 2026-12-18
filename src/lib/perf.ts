/** Smooth mode: lighter rendering for slower phones.
 *  `data-perf="lite"` on <html> turns off the costly layers (background glows, big shadows,
 *  glass reflections, tilt light, looping animations) in globals.css.
 *  Auto: on when the phone looks weak (few cores / little memory) or when real frames come in slow. */

const KEY = 'u2048-perf-slow';

/** The user's choice wins; undefined = automatic. */
let choice: boolean | undefined;
let measuredSlow = false;

function hardwareWeak(): boolean {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency || 8;
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  return cores <= 4 || (mem != null && mem <= 4);
}

export function isLite(): boolean {
  if (choice != null) return choice;
  return measuredSlow || hardwareWeak();
}

function apply() {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.perf = isLite() ? 'lite' : 'full';
}

/** Called from Shell with settings.smooth (true / false / undefined = auto). */
export function setSmoothChoice(v: boolean | undefined) {
  choice = v;
  apply();
}

let probing = false;
/** Watch real frame times for a few seconds; if most frames miss ~45 fps, switch to lite and remember it. */
export function startPerfProbe() {
  if (typeof window === 'undefined' || probing) return;
  probing = true;
  try { measuredSlow = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }
  apply();
  if (measuredSlow) return;
  const frames: number[] = [];
  let last = 0, rounds = 0;
  const run = () => {
    frames.length = 0; last = 0;
    const step = (t: number) => {
      if (document.hidden) { last = 0; requestAnimationFrame(step); return; }
      if (last) frames.push(t - last);
      last = t;
      if (frames.length < 90) { requestAnimationFrame(step); return; }
      const sorted = [...frames].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      const slowShare = frames.filter((f) => f > 22).length / frames.length;
      if (median > 20 || slowShare > 0.3) {
        measuredSlow = true;
        try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
        apply();
        return;
      }
      // check again a few times while the app is in use (first seconds can be quiet)
      if (++rounds < 4) setTimeout(run, 8000);
    };
    requestAnimationFrame(step);
  };
  setTimeout(run, 1500);
}

/** Frame times while tiles are sliding: the real test. Board calls this after every move. */
const moveFrames: number[] = [];
let moveSamples = 0;
export function sampleMoveFrames() {
  if (typeof window === 'undefined' || isLite() || choice === false) return;
  let last = 0;
  const until = performance.now() + 260;
  const step = (t: number) => {
    if (last) moveFrames.push(t - last);
    last = t;
    if (t < until) { requestAnimationFrame(step); return; }
    if (++moveSamples < 8) return;
    const sorted = [...moveFrames].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const slowShare = moveFrames.filter((f) => f > 24).length / moveFrames.length;
    moveFrames.length = 0; moveSamples = 0;
    if (median > 20 || slowShare > 0.35) {
      measuredSlow = true;
      try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ }
      apply();
    }
  };
  requestAnimationFrame(step);
}
