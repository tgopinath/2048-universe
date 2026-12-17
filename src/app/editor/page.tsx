'use client';
import { useEffect, useMemo, useState } from 'react';
import { Play, Share2, Trash2, Eraser, Puzzle, MessageCircle, Lock } from 'lucide-react';
import { encodeBoard, newGame, canMove, DEFAULT_RULES, type Rules, type Tile, type CustomBoard } from '@/engine';
import { Board } from '@/components/Board';
import { Button, Card, Empty, SectionTitle, cx, timeAgo, useToast } from '@/components/ui';
import { usePlayer, update, uid, getData } from '@/lib/store';
import { owns } from '@/lib/economy';
import { evaluateAchievements } from '@/lib/progression';
import { publicOrigin, share, whatsappUrl } from '@/lib/platform';

type Brush = { label: string; tile: Omit<Tile, 'id'> | null };
const BRUSHES: Brush[] = [
  ...[2, 4, 8, 16, 32, 64, 128, 256].map((v) => ({ label: String(v), tile: { v, k: 'n' as const } })),
  { label: 'Lock', tile: { v: 0, k: 'lock', c: 2 } }, { label: 'Ice', tile: { v: 8, k: 'ice', c: 4 } }, { label: 'Bomb', tile: { v: 0, k: 'bomb' } },
  { label: 'Wild', tile: { v: 0, k: 'wild' } }, { label: '?', tile: { v: 4, k: 'mystery', c: 3 } }, { label: 'Erase', tile: null },
];

export default function Editor() {
  const p = usePlayer();
  const toast = useToast();
  const [size, setSize] = useState(4);
  const [cells, setCells] = useState<(Omit<Tile, 'id'> | null)[]>(Array(16).fill(null));
  const [brush, setBrush] = useState(0);
  const [name, setName] = useState('My puzzle');
  const [target, setTarget] = useState(512);
  const [moveLimit, setMoveLimit] = useState(0);
  const [mods, setMods] = useState({ reverse: false, gravity: false, wild: false, bomb: false, ice: false, lock: false });
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => { setCells(Array(size * size).fill(null)); }, [size]);

  const rules: Rules = useMemo(() => {
    const special: Rules['special'] = {};
    if (mods.wild) special.wild = 0.05; if (mods.bomb) special.bomb = 0.04; if (mods.ice) special.ice = 0.05; if (mods.lock) special.lock = 0.04;
    return { ...DEFAULT_RULES, size, reverse: mods.reverse, gravity: mods.gravity, special, startTiles: cells.some(Boolean) ? 0 : 2, preset: cells.map((c, i) => [i, c] as [number, Omit<Tile, 'id'>]).filter(([, c]) => c) as Rules['preset'] };
  }, [size, mods, cells]);
  const preview = useMemo(() => newGame(rules, 1), [rules]);
  const playable = canMove(preview, rules) && cells.filter((c) => c?.k === 'n' || c?.k === 'wild').length + (rules.startTiles ? 2 : 0) > 0;
  const board: CustomBoard = { v: 1, name: name.trim() || 'Custom board', rules, target, moveLimit: moveLimit || undefined };
  const link = () => `${publicOrigin()}/game/?m=custom&s=${Date.now() % 1e9}&b=${encodeBoard(board)}`;
  const save = () => {
    update((d) => { d.customBoards = [{ id: uid(), code: encodeBoard(board), name: board.name, ts: Date.now() }, ...d.customBoards].slice(0, 30); });
    evaluateAchievements();
  };

  if (mounted && !owns(getData(), 'mode:custom')) {
    return <div className="pt-6"><Empty icon={Lock} title="Custom Boards is locked" body="Design your own puzzles and send them to friends. Unlock it in the Shop for 8 gems." action={<Button href="/shop/?item=mode:custom">Open the Shop</Button>} /></div>;
  }
  return (
    <div className="grid gap-6">
      <div><h1 className="font-display font-black text-2xl tracking-wider">CUSTOM BOARDS</h1><p className="text-sub text-sm mt-1">Paint a starting board, pick the rules, then play it or send it to friends.</p></div>
      <div className="grid lg:grid-cols-[minmax(0,420px)_1fr] gap-6">
        <div>
          <div className="relative">
            <Board state={preview} last={null} />
            <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${size}, 1fr)`, padding: '3%', gap: '3%' }}>
              {cells.map((_, i) => <button key={i} aria-label={`Cell ${i + 1}`} className="rounded-xl hover:bg-white/10 focus-visible:bg-white/10" onClick={() => setCells((c) => c.map((x, j) => (j === i ? BRUSHES[brush].tile : x)))} />)}
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1.5 mt-3">
            {BRUSHES.map((b, i) => (
              <button key={b.label} onClick={() => setBrush(i)} className={cx('h-11 rounded-xl text-xs font-hud font-bold border', brush === i ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/15 text-[color:var(--accent)]' : 'border-white/10 text-sub')}>{b.label === 'Erase' ? <Eraser className="w-4 h-4 mx-auto" /> : b.label}</button>
            ))}
          </div>
          <Button variant="ghost" icon={Trash2} size="sm" className="mt-2" onClick={() => setCells(Array(size * size).fill(null))}>Clear board</Button>
        </div>
        <Card className="p-5 grid gap-4 content-start">
          <label className="grid gap-1.5"><span className="text-[11px] font-hud font-bold tracking-widest text-mute">NAME</span><input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} className="h-11 rounded-xl bg-white/5 border border-white/10 px-3 outline-none focus:border-[color:var(--accent)]" /></label>
          <div className="grid grid-cols-3 gap-2">{[3, 4, 5].map((s) => <button key={s} onClick={() => setSize(s)} className={cx('h-11 rounded-xl border font-semibold', size === s ? 'border-[color:var(--accent)] text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'border-white/10 text-sub')}>{s}×{s}</button>)}</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5"><span className="text-[11px] font-hud font-bold tracking-widest text-mute">TARGET TILE</span><select value={target} onChange={(e) => setTarget(Number(e.target.value))} className="h-11 rounded-xl bg-[#101027] border border-white/10 px-3">{[64, 128, 256, 512, 1024, 2048].map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="grid gap-1.5"><span className="text-[11px] font-hud font-bold tracking-widest text-mute">MOVE LIMIT</span><select value={moveLimit} onChange={(e) => setMoveLimit(Number(e.target.value))} className="h-11 rounded-xl bg-[#101027] border border-white/10 px-3">{[0, 50, 100, 200, 400].map((t) => <option key={t} value={t}>{t || 'None'}</option>)}</select></label>
          </div>
          <div><div className="text-[11px] font-hud font-bold tracking-widest text-mute mb-2">MECHANICS</div>
            <div className="grid grid-cols-3 gap-2">{(Object.keys(mods) as (keyof typeof mods)[]).map((k) => <button key={k} onClick={() => setMods((m) => ({ ...m, [k]: !m[k] }))} className={cx('h-10 rounded-xl border text-sm capitalize', mods[k] ? 'border-[#C77DFF] text-[#C77DFF] bg-[#C77DFF]/10' : 'border-white/10 text-sub')}>{k === 'reverse' ? 'Mirror' : k}</button>)}</div>
          </div>
          {!playable && <p className="text-xs text-pink">Add at least one number tile and leave a legal move.</p>}
          <div className="grid sm:grid-cols-3 gap-2">
            <Button icon={Play} disabled={!playable} href={playable ? `/game/?m=custom&b=${encodeBoard(board)}` : undefined} onClick={save}>Play</Button>
            <Button variant="ghost" icon={MessageCircle} disabled={!playable} onClick={() => { save(); window.open(whatsappUrl(`Try my 2048 Universe puzzle “${board.name}”:`, link()), '_blank'); }}>WhatsApp</Button>
            <Button variant="ghost" icon={Share2} disabled={!playable} onClick={async () => { save(); const r = await share(`Try my 2048 Universe puzzle “${board.name}”`, link()); if (r === 'copied') toast({ title: 'Link copied', tone: 'green' }); }}>Share</Button>
          </div>
        </Card>
      </div>
      <section>
        <SectionTitle kicker="Saved">Your boards</SectionTitle>
        {!mounted || p.customBoards.length === 0 ? <Card><Empty icon={Puzzle} title="No saved boards" body="Boards you play or share are saved here." /></Card> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">{p.customBoards.map((b) => <Card key={b.id} href={`/game/?m=custom&b=${b.code}`} className="p-4"><Puzzle className="w-5 h-5 text-green" /><div className="font-semibold mt-2 truncate">{b.name}</div><div className="text-xs text-mute">{timeAgo(b.ts)}</div></Card>)}</div>
        )}
      </section>
    </div>
  );
}
