'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Mic, MicOff } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { VOICE_EVENT, VOICE_HELP, VOICE_ITEM, hasVoice, interpret, startVoice, stopVoice, subscribeVoice, voiceCtx, voiceSay, voiceState, type VoiceCmd } from '@/lib/voice';
import { clearFocus, clickTarget, confirmDialog, focusTarget, moveFocus, payTarget, scrollPage } from '@/lib/voice-dom';
import { useToast, cx } from './ui';
import { sfx } from '@/lib/sound';
import { FEATURES } from '@/lib/features';

export function useVoice() {
  const [s, setS] = useState(voiceState());
  useEffect(() => subscribeVoice(setS), []);
  return s;
}

/** Mic toggle. Locked players are sent to the Shop. */
export function VoiceButton({ className }: { className?: string }) {
  return FEATURES.voice ? <VoiceButtonOn className={className} /> : null;
}
function VoiceButtonOn({ className }: { className?: string }) {
  const v = useVoice();
  const router = useRouter();
  const toast = useToast();
  const onClick = async () => {
    sfx.click();
    if (!hasVoice()) { toast({ title: 'Voice control is a paid unlock', body: 'Get it in the Shop to control the whole app by voice.', tone: 'gold' }); router.push(`/shop/?item=${VOICE_ITEM}`); return; }
    if (v.on) { stopVoice(); clearFocus(); return; }
    const err = await startVoice();
    if (err) toast({ title: 'Voice control', body: err, tone: 'pink' });
    else toast({ title: 'Voice control on', body: VOICE_HELP, tone: 'cyan' });
  };
  return (
    <button aria-label={v.on ? 'Turn voice control off' : 'Turn voice control on'} aria-pressed={v.on} onClick={onClick}
      className={cx('play-btn relative grid place-items-center rounded-full', v.on && 'voice-on', className)}>
      {v.on ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
    </button>
  );
}

/** App-wide: screen names navigate; a small bar shows what was heard. Mounted once in Shell. */
export function VoiceHub() {
  return FEATURES.voice ? <VoiceHubOn /> : null;
}
function VoiceHubOn() {
  const v = useVoice();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => { clearFocus(); }, [pathname]);
  useEffect(() => {
    const go = (href: string) => { if (href === 'back') router.back(); else router.push(href); };
    const on = (e: Event) => {
      const c = (e as CustomEvent<VoiceCmd>).detail;
      const dialogOpen = !!document.querySelector('[role=dialog], [aria-modal=true]');
      switch (c.kind) {
        case 'nav': go(c.href); break;
        case 'move': if (!voiceCtx.game || dialogOpen) moveFocus(c.dir); break; // in a game the board takes directions
        case 'action':
          if (voiceCtx.game && !dialogOpen) break; // the game handles these
          if (c.name === 'next' || c.name === 'previous') moveFocus(c.name);
          else if (c.name === 'ready' && !confirmDialog()) clickTarget();
          break;
        case 'scroll': scrollPage(c.dir); break;
        case 'goto': if (!focusTarget(c.target)) voiceSay(`No "${c.target}" here`); break;
        case 'click': {
          const r = clickTarget(c.target);
          if (r === 'none') { moveFocus('next'); voiceSay('Say up, down, left or right to pick, then ok'); }
          if (r === 'notfound' && c.target) {
            const nav = interpret(c.target).find((x) => x.kind === 'nav');
            if (nav && nav.kind === 'nav') go(nav.href); else voiceSay(`No "${c.target}" here`);
          }
          break;
        }
        case 'pay': if (payTarget(c.target) === 'notfound') voiceSay(c.target ? `No "${c.target}" to buy here` : 'Nothing to buy here'); break;
        case 'confirm': if (!confirmDialog()) clickTarget(); break;
      }
    };
    window.addEventListener(VOICE_EVENT, on);
    return () => window.removeEventListener(VOICE_EVENT, on);
  }, [router]);
  return (
    <AnimatePresence>
      {v.on && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }}
          className="voice-bar fixed left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full pl-3 pr-2 py-1.5 text-[13px] font-semibold pointer-events-auto"
          style={{ bottom: 'calc(96px + var(--safe-bottom))' }}>
          <span className="voice-dot w-2.5 h-2.5 rounded-full" />
          <span>{v.last ? `Heard: ${v.last}` : 'Listening…'}</span>
          <button onClick={() => { stopVoice(); clearFocus(); }} aria-label="Turn voice control off" className="ml-1 rounded-full px-2 py-0.5 text-[12px] voice-off">Stop</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
