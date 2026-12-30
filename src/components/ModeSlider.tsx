'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, LockOpen, Play } from 'lucide-react';
import type { ModeCard } from '@/lib/catalog';
import { CardArt, Chip, SectionTitle, cx } from './ui';
import { Coin } from './Wallet';

export interface SlideMode extends ModeCard { locked: boolean; price: number; ready: boolean; offline: boolean; line: string | null }

let lastIndex = 0; // come back to the card you left from

/** Every mode except Classic, one swipeable card at a time (the next one peeks in from the right). */
export function ModeSlider({ modes, onLocked }: { modes: SlideMode[]; onLocked: (id: string) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(lastIndex);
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
    if (best !== lastIndex) { lastIndex = best; setAt(best); }
  };
  const arrow = 'hidden sm:grid w-9 h-9 place-items-center rounded-full bg-white/5 text-sub hover:text-white disabled:opacity-30';

  return (
    <section aria-label="More modes">
      <SectionTitle action={(
        <div className="flex items-center gap-2">
          <span className="text-xs font-hud font-bold text-mute tabular-nums">{at + 1} / {modes.length}</span>
          <button aria-label="Previous mode" className={arrow} disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft className="w-5 h-5" /></button>
          <button aria-label="Next mode" className={arrow} disabled={at === modes.length - 1} onClick={() => go(at + 1)}><ChevronRight className="w-5 h-5" /></button>
        </div>
      )}>More modes</SectionTitle>
      <div ref={track} onScroll={onScroll} className="mode-slider no-scrollbar">
        {modes.map((m, i) => {
          const cls = cx('mode-slide glass rounded-3xl p-3 text-left', i === at && 'mode-slide-on');
          const inner = (
            <>
              <div className="relative">
                <CardArt name={m.id === 'ai' ? 'ai-pilot' : m.id} className={cx('!aspect-[16/9]', m.locked && 'mode-locked-art')} />
                {m.offline && <Chip color="#696987" className="absolute top-2 right-2">Offline</Chip>}
                {m.locked && <span className="absolute inset-0 grid place-items-center"><span className="w-12 h-12 rounded-full grid place-items-center bg-black/60 text-[#ffffff]">{m.ready ? <LockOpen className="w-5 h-5" /> : <Lock className="w-5 h-5" />}</span></span>}
              </div>
              <div className="flex items-end gap-3 px-1.5 pt-3 pb-1">
                <div className="min-w-0 flex-1">
                  <div className="font-display font-black text-lg leading-tight truncate">{m.name}</div>
                  <div className="text-[13px] text-sub mt-0.5 truncate">{m.locked || !m.line ? m.tag : m.line}</div>
                </div>
                {m.locked
                  ? <span className={cx('mode-cta', m.ready ? 'mode-cta-ready' : 'mode-cta-locked')}><Coin className="w-4 h-4" />{m.price.toLocaleString()}</span>
                  : <span className="mode-cta mode-cta-play"><Play className="w-4 h-4" fill="currentColor" />{m.offline ? 'View' : 'Play'}</span>}
              </div>
            </>
          );
          return m.locked
            ? <button key={m.id} type="button" onClick={() => onLocked(m.id)} className={cls} aria-label={`${m.name}, locked, ${m.price} coins`}>{inner}</button>
            : <Link key={m.id} href={m.href} className={cls} draggable={false}>{inner}</Link>;
        })}
      </div>
      <div className="flex justify-center gap-1.5 mt-3" aria-hidden>
        {modes.map((m, i) => <span key={m.id} className={cx('mode-dot', i === at && 'mode-dot-on')} />)}
      </div>
    </section>
  );
}
