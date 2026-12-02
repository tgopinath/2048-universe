'use client';
import { useState } from 'react';
import { fmt } from './ui';

export function Bars({ data, color = '#00F5FF', height = 140, format = fmt }: { data: { label: string; value: number }[]; color?: string; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height }} role="img" aria-label={data.map((d) => `${d.label} ${format(d.value)}`).join(', ')}>
        {data.map((d, i) => (
          <div key={i} className="flex-1 h-full flex flex-col justify-end items-center relative" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            {hover === i && <div className="absolute -top-7 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-hud font-bold whitespace-nowrap z-10">{format(d.value)}</div>}
            <div className="w-full rounded-t-md transition-all duration-500" style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%`, background: `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 25%, transparent))`, boxShadow: d.value ? `0 0 12px -2px ${color}` : 'none', opacity: hover === null || hover === i ? 1 : 0.55 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 mt-1.5">{data.map((d, i) => <div key={i} className="flex-1 text-center text-[10px] text-mute font-hud truncate">{d.label}</div>)}</div>
    </div>
  );
}

export function Line({ data, color = '#9D4EDD', height = 140 }: { data: { label: string; value: number }[]; color?: string; height?: number }) {
  const W = 300, H = 100;
  const max = Math.max(1, ...data.map((d) => d.value));
  const pts = data.map((d, i) => [data.length === 1 ? W / 2 : (i / (data.length - 1)) * W, H - (d.value / max) * (H - 8) - 4]);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  const id = 'lg' + color.replace('#', '');
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label="trend">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".45" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="rgba(255,255,255,.05)" />)}
        {pts.length > 1 && <path d={`${path} L${W},${H} L0,${H} Z`} fill={`url(#${id})`} />}
        <path d={path} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="2.5" fill={color} vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="flex justify-between mt-1 text-[10px] text-mute font-hud">{data.length > 0 && <><span>{data[0].label}</span><span>{data[data.length - 1].label}</span></>}</div>
    </div>
  );
}

export function Donut({ parts, size = 130, center }: { parts: { label: string; value: number; color: string }[]; size?: number; center?: React.ReactNode }) {
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  const r = 42, C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" width={size} height={size} className="-rotate-90" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(', ')}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="11" />
          {parts.map((p) => {
            const len = (p.value / total) * C;
            const el = <circle key={p.label} cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth="11" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} style={{ filter: `drop-shadow(0 0 3px ${p.color})` }} />;
            acc += len;
            return el;
          })}
        </svg>
        {center && <div className="absolute inset-0 grid place-items-center text-center">{center}</div>}
      </div>
      <ul className="grid gap-1.5 text-xs min-w-0">
        {parts.map((p) => <li key={p.label} className="flex items-center gap-2 min-w-0"><span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: p.color, boxShadow: `0 0 6px ${p.color}` }} /><span className="text-sub truncate">{p.label}</span><b className="font-hud ml-auto pl-2">{fmt(p.value)}</b></li>)}
      </ul>
    </div>
  );
}

/** GitHub-style activity grid for the last N weeks. */
export function Heatmap({ days, weeks = 18 }: { days: Record<string, number>; weeks?: number }) {
  const today = new Date();
  const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (weeks * 7 - 1) - today.getUTCDay()));
  const cells: { key: string; v: number }[] = [];
  for (let i = 0; i < weeks * 7 + today.getUTCDay() + 1 && cells.length < weeks * 7 + 7; i++) {
    const d = new Date(+start + i * 864e5);
    if (d > today) break;
    const key = d.toISOString().slice(0, 10);
    cells.push({ key, v: days[key] ?? 0 });
  }
  const max = Math.max(1, ...cells.map((c) => c.v));
  const cols = Math.ceil(cells.length / 7);
  return (
    <div className="overflow-x-auto no-scrollbar">
      <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: 'repeat(7, 12px)', gridTemplateColumns: `repeat(${cols}, 12px)` }}>
        {cells.map((c) => (
          <div key={c.key} title={`${c.key}: ${c.v} games`} className="rounded-[3px]" style={{ background: c.v ? `color-mix(in srgb, #00F5FF ${20 + (c.v / max) * 80}%, #101027)` : 'rgba(255,255,255,.05)', boxShadow: c.v ? `0 0 ${3 + (c.v / max) * 6}px rgba(0,245,255,${0.2 + (c.v / max) * 0.5})` : 'none' }} />
        ))}
      </div>
    </div>
  );
}
