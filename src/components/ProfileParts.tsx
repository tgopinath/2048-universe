'use client';
import { useEffect, useState } from 'react';
import { Lock, Pencil, Globe, EyeOff, Copy, Trophy, Layers, Percent, Flame, Medal, Users, Gamepad2, BarChart3, Settings, Share2, ShoppingBag, ChevronDown, Play, Map as MapIcon } from 'lucide-react';
import { AccountCard } from '@/components/AccountCard';
import { useAccount } from '@/lib/account';
import { ThemePicker } from '@/components/ThemePicker';
import { Avatar, Button, Card, Chip, Modal, Progress, Rail, SectionTitle, Stat, cx, flag, fmt, timeAgo, useToast, myPhoto } from '@/components/ui';
import { usePlayer, update } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { COSMETIC_PRICES } from '@/lib/economy';
import { COSMETICS, levelFromXp, rankTitle, ACHIEVEMENTS, type Cosmetic } from '@/lib/progression';
import { encodeSnap, snapshot } from '@/lib/share-card';
import { publicOrigin, share } from '@/lib/platform';
import { sb } from '@/lib/backend';

export const COUNTRIES = ['IN', 'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'JP', 'KR', 'BR', 'SG', 'AE', 'ID', 'PH', 'NG', 'ZA', 'MX', 'ES', 'IT', 'NL'];


/** Home's player card: avatar, name, level, stats, Play / Level, Edit / Share and Google sign-in. */
export function ProfileHub({ nextLevel }: { nextLevel: number }) {
  const p = usePlayer();
  const account = useAccount(); // signed-in account + sign out live in Settings
  const toast = useToast();
  const [edit, setEdit] = useState(false);
  const lvl = levelFromXp(p.xp);
  const t = p.totals;
  const shareProfile = async () => {
    const r = await share(`${p.profile.name} on 2048 Universe`, `${publicOrigin()}/u/?d=${encodeSnap(snapshot(p))}`);
    if (r === 'copied') toast({ title: 'Profile link copied', tone: 'green' });
  };
  return (
    <section className="relative overflow-hidden rounded-3xl glass p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <Avatar id={p.profile.avatar} frame={p.profile.frame === 'cyan' ? 'none' : p.profile.frame} photo={myPhoto(p.profile)} size={60} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2"><h1 className="font-display font-black text-xl sm:text-3xl tracking-wide truncate">{p.profile.name}</h1><span className="text-lg">{flag(p.profile.country)}</span></div>
          <div className="mt-1 flex items-center gap-2 max-w-xs"><span className="text-xs font-hud font-bold neon-text">LVL {lvl.level}</span><Progress value={lvl.pct} className="flex-1 h-1.5" /></div>
        </div>
        <button aria-label="Edit profile" onClick={() => setEdit(true)} className="w-10 h-10 grid place-items-center rounded-xl bg-white/5 text-sub hover:text-white shrink-0"><Pencil className="w-[18px] h-[18px]" /></button>
        <button aria-label="Share profile" onClick={shareProfile} className="w-10 h-10 grid place-items-center rounded-xl bg-white/5 text-sub hover:text-white shrink-0"><Share2 className="w-[18px] h-[18px]" /></button>
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2 max-w-md">
        {[{ k: 'Best', v: fmt(t.bestScore) }, { k: 'Tile', v: t.bestTile ? String(t.bestTile) : '—' }, { k: 'Wins', v: fmt(t.wins) }, { k: 'Streak', v: String(t.streak) }].map((x) => (
          <div key={x.k} className="card-info rounded-xl px-2 py-2 text-center">
            <div className="font-hud font-bold text-base tabular-nums leading-tight truncate">{x.v}</div>
            <div className="text-[10px] font-hud font-bold tracking-[0.15em] uppercase text-mute">{x.k}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 mt-4 max-w-md">
        <Button href="/game/?m=classic" icon={Play} size="lg" className="w-full !px-3">Play</Button>
        <Button href={`/game/?m=level&l=${nextLevel}`} icon={MapIcon} size="lg" variant="ghost" className="w-full !px-3">Level {nextLevel}</Button>
      </div>
      {!account.account && <div className="mt-4 pt-4 border-t border-white/10"><AccountCard compact /></div>}
      <EditProfile open={edit} onClose={() => setEdit(false)} />
    </section>
  );
}

/** Theme + cosmetics, each folded until tapped. */
export function CustomizeFolds() {
  const p = usePlayer();
  const toast = useToast();
  const router = useRouter();
  const own = (id: string) => p.inventory.includes(id);
  const set = (c: Cosmetic) => {
    if (!own(c.id)) { if (COSMETIC_PRICES[c.id]) { router.push(`/shop/?item=${c.id}`); return; } return toast({ title: 'Locked', body: c.how, tone: 'pink' }); }
    const v = c.id.split(':')[1];
    update((d) => {
      if (c.kind === 'avatar') { d.profile.avatar = Number(v); d.profile.avatarSource = 'builtin'; }
      if (c.kind === 'frame') d.profile.frame = v;
      if (c.kind === 'theme') d.profile.theme = v;
      if (c.kind === 'tiles') d.profile.tileSkin = v;
      if (c.kind === 'board') d.profile.boardSkin = v;
    });
  };
  const equipped = (c: Cosmetic) => {
    const v = c.id.split(':')[1];
    return (c.kind === 'avatar' && !myPhoto(p.profile) && String(p.profile.avatar) === v) || (c.kind === 'frame' && (p.profile.frame === v || (v === 'none' && p.profile.frame === 'cyan'))) || (c.kind === 'theme' && p.profile.theme === v) || (c.kind === 'tiles' && p.profile.tileSkin === v) || (c.kind === 'board' && p.profile.boardSkin === v);
  };
  return (
    <div className="grid gap-3">
      <Fold title="Theme"><ThemePicker /></Fold>
      {(['avatar', 'frame', 'theme', 'tiles', 'board'] as const).map((kind) => (
        <Fold key={kind} title={{ avatar: 'Avatar', frame: 'Profile frame', theme: 'Neon accent', tiles: 'Tile skin', board: 'Board' }[kind]}>
          <div className={cx('grid gap-2.5', kind === 'avatar' ? 'grid-cols-3 sm:grid-cols-6 lg:grid-cols-9' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5')}>
            {kind === 'avatar' && p.profile.photo && (
              <button onClick={() => update((d) => { d.profile.avatarSource = 'google'; })} title="Your Google photo" className={cx('relative glass rounded-2xl p-3 text-left transition active:scale-95', myPhoto(p.profile) && 'glass-hi')}>
                <Avatar photo={p.profile.photo} size={44} frame="none" className="mx-auto" />
                <div className="text-[10px] text-mute text-center mt-1 truncate">Google photo</div>
                {myPhoto(p.profile) && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[color:var(--accent)]" />}
              </button>
            )}
            {COSMETICS.filter((c) => c.kind === kind && c.id !== 'frame:cyan').map((c) => {
              const ok = own(c.id), on = equipped(c);
              return (
                <button key={c.id} onClick={() => set(c)} title={ok ? c.name : `Locked · ${c.how}`} className={cx('relative glass rounded-2xl p-3 text-left transition active:scale-95', on && 'glass-hi', !ok && kind !== 'avatar' && 'opacity-50')}>
                  {kind === 'avatar' && <Avatar id={Number(c.id.split(':')[1])} size={72} frame="none" className="mx-auto" />}
                  {kind === 'avatar' && <div className="!text-[11px] font-semibold text-center mt-1.5 truncate">{c.name}</div>}
                  {kind === 'frame' && <Avatar id={p.profile.avatar} size={44} frame={c.id.split(':')[1]} className="mx-auto" />}
                  {kind === 'theme' && <ThemeSwatch id={c.id.split(':')[1]} />}
                  {kind === 'tiles' && <div data-tiles={c.id.split(':')[1]} className="flex gap-1">{[2, 32, 256].map((v) => <div key={v} className={`tile !static w-9 h-9 t-${v}`} style={{ fontSize: 13 }}><div className="tile-inner">{v}</div></div>)}</div>}
                  {kind === 'board' && <div data-skin={c.id.split(':')[1]} className="board h-10 rounded-lg" />}
                  {kind !== 'avatar' && <div className="text-xs font-semibold mt-2 truncate">{c.name}</div>}
                  {!ok && <div className="avatar-lock absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 !text-[10px] font-hud font-bold"><Lock className="w-2.5 h-2.5" />{COSMETIC_PRICES[c.id] ? (COSMETIC_PRICES[c.id].gems ? `${COSMETIC_PRICES[c.id].gems}💎` : `🪙${COSMETIC_PRICES[c.id].coins}`) : c.how.replace('Reach player level ', 'Lv ')}</div>}
                  {on && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[color:var(--accent)]" style={{ boxShadow: '0 0 8px var(--accent)' }} />}
                </button>
              );
            })}
          </div>
        </Fold>
      ))}
    </div>
  );
}

function ThemeSwatch({ id }: { id: string }) {
  const c = { cyan: ['#00F5FF', '#9D4EDD'], magenta: ['#FF2E93', '#9D4EDD'], toxic: ['#39FF14', '#00F5FF'], solar: ['#FFD700', '#FF8A00'], ultra: ['#276BFF', '#FF2E93'] }[id] ?? ['#00F5FF', '#9D4EDD'];
  return <div className="h-10 rounded-lg" style={{ background: `linear-gradient(90deg, ${c[0]}, ${c[1]})`, boxShadow: `0 0 14px -2px ${c[0]}` }} />;
}

function EditProfile({ open, onClose }: { open: boolean; onClose: () => void }) {
  const p = usePlayer();
  const [name, setName] = useState(p.profile.name);
  const [country, setCountry] = useState(p.profile.country);
  const [pub, setPub] = useState(p.profile.isPublic);
  useEffect(() => { if (open) { setName(p.profile.name); setCountry(p.profile.country); setPub(p.profile.isPublic); } }, [open, p.profile]);
  const save = async () => {
    update((d) => { if (name.trim() !== d.profile.name) d.profile.nameSource = 'user'; d.profile.name = name.trim(); d.profile.country = country; d.profile.isPublic = pub; });
    const c = sb();
    if (c) { const { data } = await c.auth.getUser(); if (data.user) await c.from('player_profiles').update({ username: name.trim(), country, is_public: pub, avatar: p.profile.avatar, frame: p.profile.frame, theme: p.profile.theme, tile_skin: p.profile.tileSkin, board_skin: p.profile.boardSkin }).eq('id', data.user.id); }
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Edit profile">
      <label className="text-xs font-hud font-bold tracking-widest uppercase text-mute">Call sign</label>
      <input value={name} maxLength={18} onChange={(e) => setName(e.target.value)} className="mt-1.5 w-full h-12 rounded-xl bg-white/5 border border-white/10 px-4 outline-none focus:border-[color:var(--accent)]" />
      <label className="block mt-4 text-xs font-hud font-bold tracking-widest uppercase text-mute">Country</label>
      <select value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1.5 w-full h-12 rounded-xl bg-[#101027] border border-white/10 px-3 outline-none">
        {COUNTRIES.map((c) => <option key={c} value={c}>{flag(c)} {c}</option>)}
      </select>
      <label className="flex items-center justify-between mt-4 glass rounded-xl px-4 h-14 cursor-pointer">
        <span><span className="text-sm font-semibold block">Public profile</span><span className="text-xs text-mute">Show on leaderboards and in player search</span></span>
        <input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} className="w-5 h-5 accent-[#00F5FF]" />
      </label>
      <Button className="w-full mt-5" onClick={save} disabled={name.trim().length < 2}>Save</Button>
    </Modal>
  );
}

/** Collapsed section: just a title row until tapped. */
function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="glass rounded-2xl">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex items-center justify-between px-4 h-14 !text-[15px] font-semibold">
        {title}<ChevronDown className={cx('w-5 h-5 text-mute transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </section>
  );
}
