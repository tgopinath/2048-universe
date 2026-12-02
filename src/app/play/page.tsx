'use client';
import { Card, Chip, SectionTitle, fmt } from '@/components/ui';
import { MODES, EXTRAS } from '@/lib/catalog';
import { usePlayer } from '@/lib/store';
import { backendEnabled } from '@/lib/backend';

export default function PlayPage() {
  const p = usePlayer();
  const best: Record<string, number | undefined> = {
    classic: p.totals.bestByMode.classic, survival: p.totals.bestByMode.survival, daily: p.totals.bestByMode.daily,
    time: Math.max(0, ...Object.entries(p.totals.bestByMode).filter(([k]) => k.startsWith('time')).map(([, v]) => v ?? 0)) || undefined,
  };
  return (
    <div>
      <h1 className="font-display font-black text-2xl tracking-wider">PLAY</h1>
      <p className="text-sub text-sm mt-1">Every mode runs on the same seeded engine — fair, replayable and verifiable.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {MODES.map((m) => (
          <Card key={m.id} href={m.href} className="p-5 overflow-hidden group min-h-44">
            <div className="absolute -right-10 -bottom-10 w-40 h-40 rounded-full blur-3xl opacity-25 group-hover:opacity-50 transition" style={{ background: m.color }} />
            <div className="flex items-start justify-between">
              <div className="w-12 h-12 rounded-2xl grid place-items-center" style={{ background: `color-mix(in srgb, ${m.color} 15%, transparent)`, color: m.color, boxShadow: `0 0 24px -6px ${m.color}` }}><m.icon className="w-6 h-6" /></div>
              {m.online && <Chip color={backendEnabled() ? '#39FF14' : '#696987'}>{backendEnabled() ? 'Online' : 'Needs backend'}</Chip>}
            </div>
            <div className="font-display font-bold tracking-wide mt-4">{m.name}</div>
            <div className="text-[11px] font-hud font-bold tracking-widest uppercase mt-0.5" style={{ color: m.color }}>{m.tag}</div>
            <p className="text-sm text-sub mt-2 relative">{m.desc}</p>
            {best[m.id] ? <div className="text-xs text-mute mt-2 font-hud tracking-wider">BEST {fmt(best[m.id]!)}</div> : null}
          </Card>
        ))}
      </div>
      <div className="mt-8"><SectionTitle kicker="More ways to play">Extras</SectionTitle></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {EXTRAS.map((m) => (
          <Card key={m.id} href={m.href} className="p-4">
            <m.icon className="w-6 h-6" style={{ color: m.color }} />
            <div className="font-display font-bold text-sm tracking-wide mt-3">{m.name}</div>
            <p className="text-xs text-sub mt-1">{m.desc}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
