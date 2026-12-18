'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, MicOff } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { VOICE_EVENT, VOICE_HELP, VOICE_ITEM, hasVoice, startVoice, stopVoice, subscribeVoice, voiceState, type VoiceCmd } from '@/lib/voice';
import { useToast, cx } from './ui';
import { sfx } from '@/lib/sound';

export function useVoice() {
  const [s, setS] = useState(voiceState());
  useEffect(() => subscribeVoice(setS), []);
  return s;
}

/** Mic toggle. Locked players are sent to the Shop. */
export function VoiceButton({ className }: { className?: string }) {
  const v = useVoice();
  const router = useRouter();
  const toast = useToast();
  const onClick = async () => {
    sfx.click();
    if (!hasVoice()) { toast({ title: 'Voice control is a paid unlock', body: 'Get it in the Shop to control the whole app by voice.', tone: 'gold' }); router.push(`/shop/?item=${VOICE_ITEM}`); return; }
    if (v.on) { stopVoice(); return; }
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
  const v = useVoice();
  const router = useRouter();
  useEffect(() => {
    const on = (e: Event) => {
      const c = (e as CustomEvent<VoiceCmd>).detail;
      if (c.kind !== 'nav') return;
      if (c.href === 'back') router.back(); else router.push(c.href);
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
          <button onClick={() => stopVoice()} aria-label="Turn voice control off" className="ml-1 rounded-full px-2 py-0.5 text-[12px] voice-off">Stop</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
