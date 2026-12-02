'use client';
import { useState } from 'react';
import { GraduationCap, CheckCircle2, Lightbulb, Snowflake, Lock, Grid3x3, Sparkles, Bomb, Repeat, ArrowDown, HelpCircle, Skull, Play } from 'lucide-react';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Tutorial } from '@/components/Tutorial';
import { usePlayer } from '@/lib/store';
import type { TutorialId } from '@/engine';

const LESSONS: { id: TutorialId; name: string; world: number; icon: typeof Lock }[] = [
  { id: 'ice', name: 'Frozen tiles', world: 2, icon: Snowflake }, { id: 'lock', name: 'Locked tiles', world: 3, icon: Lock },
  { id: 'small', name: '3×3 boards', world: 4, icon: Grid3x3 }, { id: 'wild', name: 'Wildcards', world: 5, icon: Sparkles },
  { id: 'bomb', name: 'Bombs', world: 6, icon: Bomb }, { id: 'reverse', name: 'Mirror controls', world: 7, icon: Repeat },
  { id: 'gravity', name: 'Gravity', world: 8, icon: ArrowDown }, { id: 'mystery', name: 'Mystery & ×2', world: 9, icon: HelpCircle },
  { id: 'boss', name: 'Boss boards', world: 10, icon: Skull },
];
const TIPS = [
  'Pick a corner and keep your biggest tile there. Most strong runs never move it.',
  'Build a “snake”: keep the row next to your corner in descending order.',
  'Avoid the direction that pulls your corner tile out. Use the other three.',
  'Merge small tiles early — open space is the only resource you can’t buy back.',
  'Before swiping, ask where the new tile can land. Good moves leave it nowhere harmful.',
];

export default function Academy() {
  const p = usePlayer();
  const [open, setOpen] = useState<TutorialId | null>(null);
  return (
    <div className="grid gap-6 max-w-5xl">
      <div><h1 className="font-display font-black text-2xl tracking-wider flex items-center gap-2"><GraduationCap className="w-6 h-6 text-[color:var(--accent)]" />TRAINING ACADEMY</h1><p className="text-sub text-sm mt-1">Hands-on lessons for every special mechanic, plus a coached game where the AI suggests moves.</p></div>
      <Card hi className="p-5 flex flex-wrap items-center gap-4">
        <Lightbulb className="w-10 h-10 text-gold" />
        <div className="flex-1 min-w-48"><div className="font-display font-bold tracking-wide">Coached game</div><div className="text-sm text-sub">Classic rules with unlimited hints and undo. The coach uses the same expectimax AI as the Legend rival.</div></div>
        <Button icon={Play} href="/game/?m=coach">Start coached game</Button>
      </Card>
      <section>
        <SectionTitle kicker="Interactive">Mechanic lessons</SectionTitle>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {LESSONS.map((l) => (
            <Card key={l.id} onClick={() => setOpen(l.id)} className="p-4">
              <div className="flex items-center justify-between"><l.icon className="w-6 h-6 text-[color:var(--accent)]" />{p.tutorialsSeen[l.id] && <CheckCircle2 className="w-4 h-4 text-green" />}</div>
              <div className="font-display font-bold text-sm tracking-wide mt-3">{l.name}</div>
              <div className="text-xs text-mute">Introduced in World {l.world}</div>
            </Card>
          ))}
        </div>
      </section>
      <section>
        <SectionTitle kicker="Strategy">Core tips</SectionTitle>
        <Card className="p-4"><ol className="grid gap-2.5 text-sm text-sub list-decimal pl-5">{TIPS.map((t) => <li key={t}>{t}</li>)}</ol></Card>
      </section>
      {open && <Tutorial id={open} open onClose={() => { setOpen(null); }} />}
    </div>
  );
}
