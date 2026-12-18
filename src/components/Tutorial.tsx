'use client';
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { move, type Dir, type GameState, type MoveResult, type Rules, type Tile, type TutorialId } from '@/engine';
import { Board } from './Board';
import { Button, Modal } from './ui';
import { sfx } from '@/lib/sound';
import { haptic } from '@/lib/platform';

type G = (number | string | 0)[][];
interface Step { title: string; text: string; grid: G; rules?: Partial<Rules>; goal: (s: GameState, r: MoveResult) => boolean; hint: string }

function build(grid: G): GameState {
  let id = 1;
  const cells = grid.flat().map((v): Tile | null => {
    if (!v) return null;
    if (typeof v === 'number') return { id: id++, v, k: 'n' };
    const [k, n] = [v[0], Number(v.slice(1)) || 0];
    if (k === 'L') return { id: id++, v: 0, k: 'lock', c: n || 1 };
    if (k === 'I') return { id: id++, v: n, k: 'ice', c: 2 };
    if (k === 'B') return { id: id++, v: 0, k: 'bomb' };
    if (k === 'W') return { id: id++, v: 0, k: 'wild' };
    if (k === 'M') return { id: id++, v: n, k: 'mystery', c: 3 };
    if (k === 'X') return { id: id++, v: n, k: 'n', x2: true };
    return null;
  });
  return { size: grid.length, cells, score: 0, moves: 0, merges: 0, maxTile: 0, locksBroken: 0, rng: 7, nextId: id, over: false };
}
const z = [0, 0, 0, 0];

const STEPS: Record<string, Step> = {
  ice: { title: 'Frozen tiles', text: 'Ice tiles cannot move or merge. The number in the corner counts the moves until they thaw.', grid: [['I4', 0, 0, 4], z, z, z], goal: (s) => !s.cells.some((c) => c?.k === 'ice'), hint: 'Make two moves (left, then right) to thaw the ice.' },
  lock: { title: 'Locked tiles', text: 'Locks block a lane completely. Every merge right next to a lock cracks it.', grid: [z, ['L1', 2, 2, 0], z, z], goal: (s) => s.locksBroken > 0, hint: 'Swipe left to merge the 2s next to the lock.' },
  small: { title: '3×3 boards', text: 'Nine cells means every move counts. Keep your biggest tile in a corner.', grid: [[8, 8, 0], [0, 0, 0], [0, 0, 0]], goal: (s) => s.maxTile >= 16, hint: 'Merge the two 8s.' },
  wild: { title: 'Wildcards', text: 'A wildcard merges with any number and doubles it. Two wildcards never merge with each other.', grid: [[32, 'W', 0, 0], z, z, z], goal: (s) => s.maxTile >= 64, hint: 'Slide the wildcard into the 32.' },
  bomb: { title: 'Bombs', text: 'A bomb destroys the first tile it slides into — and itself. Use it to clear a clog.', grid: [[64, 0, 'B', 0], z, z, z], goal: (_s, r) => r.blasts > 0, hint: 'Swipe left to fire the bomb at the 64.' },
  reverse: { title: 'Mirror controls', text: 'In the Mirror Realm every input is reversed. Up goes down, left goes right.', grid: [[0, 0, 8, 8], z, z, z], rules: { reverse: true }, goal: (s) => s.maxTile >= 16, hint: 'Swipe RIGHT to push the tiles LEFT and merge the 8s.' },
  gravity: { title: 'Gravity', text: 'After every move, all tiles fall to the floor. Plan for where they land.', grid: [[4, 0, 0, 0], z, z, [0, 0, 0, 4]], rules: { gravity: true }, goal: (s) => s.maxTile >= 8, hint: 'Swipe left — gravity stacks the 4s — then swipe down.' },
  mystery: { title: 'Mystery tiles', text: 'A "?" tile hides its value and cannot merge until it reveals itself after 3 moves.', grid: [['M4', 0, 0, 0], z, z, [0, 0, 0, 2]], goal: (s) => !s.cells.some((c) => c?.k === 'mystery'), hint: 'Make three moves to reveal it.' },
  x2: { title: '×2 multiplier', text: 'Tiles with a green ×2 badge double the score of the merge that uses them.', grid: [['X8', 8, 0, 0], z, z, z], goal: (s) => s.score >= 32, hint: 'Merge the 8s for 32 points instead of 16.' },
  boss: { title: 'Boss boards', text: 'Boss levels drop a new lock every few moves and mix every mechanic. Break locks before they wall you in.', grid: [z, ['L1', 4, 4, 0], z, z], goal: (s) => s.locksBroken > 0, hint: 'Swipe left to merge beside the lock and break it.' },
};

const FLOWS: Record<TutorialId, string[]> = {
  ice: ['ice'], lock: ['lock'], small: ['small'], wild: ['wild'], bomb: ['bomb'], reverse: ['reverse'], gravity: ['gravity'], mystery: ['mystery', 'x2'], x2: ['x2'], boss: ['boss'],
};

export function Tutorial({ id, open, onClose }: { id: TutorialId; open: boolean; onClose: () => void }) {
  const steps = FLOWS[id];
  const [i, setI] = useState(0);
  const step = STEPS[steps[i]];
  const rules: Rules = useMemo(() => ({ size: step.grid.length, spawn4: 0, spawnCount: 0, startTiles: 0, ...step.rules }), [step]);
  const [state, setState] = useState(() => build(step.grid));
  const [last, setLast] = useState<MoveResult | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => { setState(build(step.grid)); setLast(null); setDone(false); }, [step]);

  const onMove = (d: Dir) => {
    if (done) return;
    const r = move(state, d, rules);
    if (!r.moved) { sfx.invalid(); haptic('error'); return; }
    const s = r.state;
    sfx.slide(r.bestMerge); if (r.bestMerge) haptic('light');
    setState(s);
    setLast(r);
    if (step.goal(s, r)) { setDone(true); sfx.achievement(); }
  };

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      const m: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
      if (m[e.key]) { e.preventDefault(); e.stopPropagation(); onMove(m[e.key]); }
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  return (
    <Modal open={open} onClose={onClose} title={`Training · ${step.title}`}>
      <p className="text-sm text-sub">{step.text}</p>
      <div className="mx-auto mt-4 w-[min(100%,260px)]"><Board state={state} last={last} onMove={onMove} /></div>
      <div className="mt-4 text-sm text-center min-h-10">
        {done ? <span className="inline-flex items-center gap-1.5 text-green font-semibold"><CheckCircle2 className="w-4 h-4" />Nice — you’ve got it.</span> : <span className="text-[color:var(--accent)]">{step.hint}</span>}
      </div>
      <div className="flex gap-2 mt-2">
        <Button variant="ghost" className="flex-1" onClick={() => { setState(build(step.grid)); setLast(null); setDone(false); }}>Reset</Button>
        {i < steps.length - 1
          ? <Button className="flex-1" disabled={!done} onClick={() => setI(i + 1)}>Next</Button>
          : <Button className="flex-1" onClick={onClose}>{done ? 'Start level' : 'Skip'}</Button>}
      </div>
    </Modal>
  );
}
