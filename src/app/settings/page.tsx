'use client';
import { useEffect, useState } from 'react';
import { Volume2, Music, VolumeX, Vibrate, Accessibility, Download, Trash2, Info, LogOut, Smartphone, Sun, Mic, Gauge } from 'lucide-react';
import { VOICE_LANGS, restartVoice } from '@/lib/voice';
import { FEATURES } from '@/lib/features';
import { isLite } from '@/lib/perf';
import { Button, Card, Modal, SectionTitle, cx, useToast, SoundStyleSwitch } from '@/components/ui';
import { usePlayer, update, resetAll, exportData } from '@/lib/store';
import { refreshMusicVolume, sfx } from '@/lib/sound';
import { haptic, platform } from '@/lib/platform';
import { backendEnabled, sb } from '@/lib/backend';
import { useUser } from '@/components/Auth';
import { DailyMissions } from '@/components/DailyMissions';
import { AccountCard } from '@/components/AccountCard';
import { CustomizeFolds, ProfileHub } from '@/components/ProfileParts';

export default function SettingsPage() {
  const p = usePlayer();
  const toast = useToast();
  const { user } = useUser();
  const [confirm, setConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const s = p.settings;
  if (!mounted) return <div className="h-[60vh]" />;
  return (
    <div className="max-w-2xl grid gap-6">
      <h1 className="font-display font-black text-2xl tracking-wider">SETTINGS</h1>
      <ProfileHub />
      <DailyMissions show="ready" />
      <DailyMissions show="rest" />
      <section>
        <SectionTitle kicker="Account">Sign in</SectionTitle>
        <AccountCard />
      </section>
      <section>
        <SectionTitle>Customize</SectionTitle>
        <CustomizeFolds />
      </section>
      <section>
        <SectionTitle kicker="Display">Language</SectionTitle>
        <Card className="p-4"><div data-lang-slot className="flex items-center justify-between gap-3 text-sm font-semibold"><span>Game language</span></div></Card>
      </section>
      <section>
        <SectionTitle kicker="Audio">Sound</SectionTitle>
        <Card className="p-4 grid gap-5">
          <Slider icon={Volume2} label="Sound effects" value={s.sfx} onChange={(v) => { update((d) => { d.settings.sfx = v; }); sfx.slide(); }} />
          <Slider icon={Music} label="Background music" value={s.music} onChange={(v) => { update((d) => { d.settings.music = v; }); refreshMusicVolume(); }} />
          <Toggle icon={VolumeX} label="Mute all sounds" checked={s.muted} onChange={(v) => { update((d) => { d.settings.muted = v; }); refreshMusicVolume(); }} />
          <div className="grid gap-2"><span className="text-sm font-semibold">Game sounds</span><SoundStyleSwitch /></div>
        </Card>
      </section>
      <section>
        <SectionTitle kicker="Feel">Feedback & accessibility</SectionTitle>
        <Card className="p-4 grid gap-4">
          <Toggle icon={Vibrate} label="Haptic feedback" hint="Vibration on merges, on supported phones" checked={s.haptics} onChange={(v) => { update((d) => { d.settings.haptics = v; }); if (v) haptic('medium'); }} />
          <Toggle icon={Gauge} label="Smooth mode" hint="Lighter effects so play stays fast. Turns on by itself on slower phones" checked={s.smooth ?? (typeof document !== 'undefined' && isLite())} onChange={(v) => update((d) => { d.settings.smooth = v; })} />
          <Toggle icon={Accessibility} label="Reduce motion" hint="Turns off sliding, glow pulses and particle effects" checked={s.reducedMotion} onChange={(v) => update((d) => { d.settings.reducedMotion = v; })} />
          {FEATURES.voice && <div>
            <div className="flex items-center gap-3"><Mic className="w-5 h-5 text-sub shrink-0" /><div><div className="font-semibold">Voice language</div><div className="text-xs text-mute">The language voice control listens for</div></div></div>
            <div className="flex flex-wrap gap-2 mt-3">
              {VOICE_LANGS.map((l) => (
                <button key={l.id} onClick={() => { update((d) => { d.settings.voiceLang = l.id; }); restartVoice(); }} aria-pressed={(s.voiceLang ?? 'auto') === l.id}
                  className={cx('rounded-full px-3.5 py-1.5 text-[13px] font-semibold border transition', (s.voiceLang ?? 'auto') === l.id ? 'bg-[color:var(--accent)] text-white border-transparent' : 'border-white/15 text-sub')}>{l.name}</button>
              ))}
            </div>
          </div>}
        </Card>
      </section>
      <section>
        <SectionTitle kicker="Account">Data</SectionTitle>
        <Card className="p-4 grid gap-3">
          <div className="text-sm text-sub flex items-start gap-2"><Info className="w-4 h-4 mt-0.5 shrink-0" />{backendEnabled() ? (user ? `Signed in${user.email ? ` as ${user.email}` : ' as guest'}. Ranked results sync to your account.` : 'Not signed in. Progress is saved on this device.') : 'Offline build: all progress is saved on this device.'}</div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" icon={Download} onClick={() => { const b = new Blob([exportData()], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '2048-universe-save.json'; a.click(); }}>Export save</Button>
            {user && <Button variant="ghost" icon={LogOut} onClick={() => sb()?.auth.signOut()}>Sign out</Button>}
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm(true)}>Reset progress</Button>
          </div>
        </Card>
      </section>
      <section>
        <SectionTitle kicker="About">2048 Universe</SectionTitle>
        <Card className="p-4 text-sm text-sub grid gap-1.5">
          <div className="flex items-center gap-2"><Smartphone className="w-4 h-4" />Version 1.0.0 · {platform()}</div>
          <div>Fonts: Orbitron, Rajdhani, Inter (SIL Open Font License). Icons: Lucide (ISC). Sounds and visuals are generated in code. See ATTRIBUTION.md.</div>
        </Card>
      </section>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Reset all progress?">
        <p className="text-sm text-sub">This deletes your games, stats, campaign stars, achievements and cosmetics on this device. It cannot be undone. Export a save first if you might want it back.</p>
        <div className="grid grid-cols-2 gap-2 mt-5"><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={() => { resetAll(); setConfirm(false); toast({ title: 'Progress reset', tone: 'pink' }); }}>Delete everything</Button></div>
      </Modal>
    </div>
  );
}

function Slider({ icon: Icon, label, value, onChange }: { icon: typeof Volume2; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="grid gap-2">
      <span className="flex items-center justify-between text-sm font-semibold"><span className="flex items-center gap-2"><Icon className="w-4 h-4 text-[color:var(--accent)]" />{label}</span><span className="font-hud text-mute">{Math.round(value * 100)}%</span></span>
      <input type="range" min={0} max={1} step={0.05} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[#00F5FF] h-6" />
    </label>
  );
}
function Toggle({ icon: Icon, label, hint, checked, onChange }: { icon: typeof Volume2; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 cursor-pointer min-h-11">
      <span className="flex items-start gap-2"><Icon className="w-4 h-4 mt-0.5 text-[color:var(--accent)]" /><span><span className="text-sm font-semibold block">{label}</span></span></span>
      <button role="switch" aria-checked={checked} onClick={(e) => { e.preventDefault(); onChange(!checked); }} className={cx('switch relative w-12 h-7 rounded-full transition shrink-0', checked && 'on')}>
        <span className="absolute top-1 w-5 h-5 rounded-full bg-[#ffffff] shadow-sm transition-all" style={{ left: checked ? 26 : 4 }} />
      </button>
    </label>
  );
}
