'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Lock, LockOpen, Play } from 'lucide-react';
import type { ModeCard } from '@/lib/catalog';
import { CardArt, Chip, Progress, cx } from './ui';
import { Coin } from './Wallet';

export interface SlideMode extends ModeCard { locked: boolean; price: number; have: number; offline: boolean; line: string | null }

let lastIndex = 0; // come back to the card you left from; a fresh start opens on Classic

/** One big mode card, with the next one peeking in from the right as the hint to swipe. Classic is first. */
export function ModeSlider({ modes, onPick }: { modes: SlideMode[]; /** return true to handle the tap instead of following the link */ onPick: (m: SlideMode) => boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const cards = () => Array.from(track.current?.children ?? []) as HTMLElement[];
  const go = (i: number, smooth = true) => {
    const t = track.current, c = cards()[i];
    if (t && c) t.scrollTo({ left: c.offsetLeft - (t.clientWidth - c.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'instant' });
  };
  useEffect(() => { if (lastIndex) go(lastIndex, false); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const t = track.current; if (!t) return;
    const mid = t.scrollLeft + t.clientWidth / 2;
    let best = 0, d = Infinity;
    cards().forEach((c, i) => { const x = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (x < d) { d = x; best = i; } });
    lastIndex = best;
  };
  // remember the right card even if the last scroll event was skipped
  useEffect(() => {
    const t = track.current; if (!t) return;
    t.addEventListener('scrollend', onScroll);
    return () => t.removeEventListener('scrollend', onScroll);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-label="Game modes" className="mode-deck">
      <div ref={track} onScroll={onScroll} className="mode-slider no-scrollbar">
        {modes.map((m, i) => {
          const ready = m.locked && m.have >= m.price;
          const inner = (
            <>
              <div className="relative flex-1 min-h-0">
                <CardArt name={m.id} className={cx('!aspect-auto h-full !rounded-none !border-0', m.locked && 'mode-locked-art')} />
                {m.offline && <Chip color="#696987" className="absolute top-3 right-3">Offline</Chip>}
                {m.locked && <span className="absolute top-3 right-3 w-9 h-9 rounded-full grid place-items-center bg-[#15151f] text-[#ffffff] ring-2 ring-[#ffffff]">{ready ? <LockOpen className="w-5 h-5" /> : <Lock className="w-5 h-5" />}</span>}
              </div>
              <div className="px-4 pt-3 pb-4">
                <div className="text-[13px] leading-4 font-semibold text-mute tabular-nums truncate">{m.locked || !m.line ? m.tag : m.line}</div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <h2 className="font-display font-black text-[clamp(20px,calc(18vw-44px),24px)] leading-tight truncate">{m.name}</h2>
                  <span className="shrink-0 text-sm font-bold text-mute tabular-nums" aria-label={`Mode ${i + 1} of ${modes.length}`}>{i + 1}/{modes.length}</span>
                </div>
                <p className="text-sm text-sub mt-1 line-clamp-2 min-h-[40px]">{m.desc}</p>
                {m.locked && !ready
                  ? (
                    <div className="mode-cta mode-cta-locked flex-col !gap-1.5">
                      <span className="inline-flex items-center gap-1.5"><Coin className="w-5 h-5" />{m.have.toLocaleString()} / {m.price.toLocaleString()}</span>
                      <Progress value={m.have / m.price} className="w-40 h-1.5" color="linear-gradient(90deg,#ffd54a,#ff8a00)" />
                    </div>
                  )
                  : ready
                    ? <div className="mode-cta mode-cta-ready"><LockOpen className="w-5 h-5" />Unlock<span className="inline-flex items-center gap-1"><Coin className="w-5 h-5" />{m.price.toLocaleString()}</span></div>
                    : m.offline ? <div className="mode-cta mode-cta-locked">Coming soon</div>
                    : <div className="mode-cta btn-neon"><Play className="w-5 h-5" />Play</div>}
              </div>
            </>
          );
          const cls = 'mode-slide glass rounded-[28px] overflow-hidden text-left';
          return m.locked
            ? <button key={m.id} type="button" onClick={() => onPick(m)} className={cls} aria-label={`${m.name}, locked, ${m.price} coins`}>{inner}</button>
            : <Link key={m.id} href={m.href} onClick={(e) => { if (onPick(m)) e.preventDefault(); }} className={cls} draggable={false}>{inner}</Link>;
        })}
      </div>
    </section>
  );
}
