'use client';
import { useEffect, useState } from 'react';
import { Lock, Pencil, Globe, EyeOff, Copy, Trophy, Layers, Percent, Flame, Medal, Users, Gamepad2, BarChart3, Settings, Share2, ShoppingBag, ChevronDown } from 'lucide-react';
import { AccountCard } from '@/components/AccountCard';
import { ThemePicker } from '@/components/ThemePicker';
import { Avatar, Button, Card, Chip, Modal, Progress, Rail, SectionTitle, Stat, cx, flag, fmt, timeAgo, useToast, myPhoto } from '@/components/ui';
import { usePlayer, update } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { COSMETIC_PRICES } from '@/lib/economy';
import { COSMETICS, levelFromXp, rankTitle, ACHIEVEMENTS, type Cosmetic } from '@/lib/progression';
import { encodeSnap, snapshot } from '@/lib/share-card';
import { publicOrigin, share } from '@/lib/platform';
import { sb } from '@/lib/backend';

const COUNTRIES = ['IN', 'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'JP', 'KR', 'BR', 'SG', 'AE', 'ID', 'PH', 'NG', 'ZA', 'MX', 'ES', 'IT', 'NL'];

export default function Profile() {
  const p = usePlayer();
  const toast = useToast();
  const [mounted, setMounted] = useState(false);
  const [edit, setEdit] = useState(false);
  const [rank, setRank] = useState<number | null>(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => { sb()?.rpc('my_global_rank').then(({ data }) => typeof data === 'number' && setRank(data)); }, []);
  if (!mounted) return <div className="h-[60vh]" />;
  const lvl = levelFromXp(p.xp);
  const t = p.totals;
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
  const shareProfile = async () => {
    const r = await share(`${p.profile.name} on 2048 Universe`, `${publicOrigin()}/u/?d=${encodeSnap(snapshot(p))}`);
    if (r === 'copied') toast({ title: 'Profile link copied', tone: 'green' });
  };

  return (
    <div className="grid gap-6">
      <section className="relative overflow-hidden rounded-3xl glass glass-hi p-5 sm:p-7">
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar id={p.profile.avatar} frame={p.profile.frame === 'cyan' ? 'none' : p.profile.frame} photo={myPhoto(p.profile)} size={96} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap"><h1 className="font-display font-black text-2xl tracking-wide truncate">{p.profile.name}</h1><span className="text-xl">{flag(p.profile.country)}</span><Chip color={p.profile.isPublic ? '#39FF14' : '#A5A5C7'}>{p.profile.isPublic ? <><Globe className="w-3 h-3" />Public</> : <><EyeOff className="w-3 h-3" />Private</>}</Chip></div>
            <button onClick={() => { navigator.clipboard.writeText(p.profile.id.slice(0, 8).toUpperCase()); toast({ title: 'Player ID copied', tone: 'green' }); }} className="text-xs text-mute font-hud tracking-widest mt-1 inline-flex items-center gap-1">ID {p.profile.id.slice(0, 8).toUpperCase()} <Copy className="w-3 h-3" /></button>
            <div className="mt-3 flex items-center gap-3 max-w-md"><span className="font-hud font-bold neon-text">LVL {lvl.level}</span><Progress value={lvl.pct} className="flex-1" /><span className="text-xs text-mute font-hud tabular-nums">{lvl.into}/{lvl.need}</span></div>
            <div className="text-xs text-sub mt-1">{rankTitle(lvl.level)}-class · {rank ? `Global rank #${fmt(rank)}` : 'Global rank appears once you play online'} · joined {timeAgo(p.profile.createdAt)}</div>
          </div>
          <div className="flex gap-2"><Button variant="ghost" icon={Pencil} onClick={() => setEdit(true)}>Edit</Button><Button icon={Share2} onClick={shareProfile}>Share</Button></div>
        </div>
        <div className="relative mt-5 pt-4 border-t border-white/10"><AccountCard compact /></div>
      </section>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4"><Button variant="ghost" size="sm" icon={ShoppingBag} href="/shop/">Shop</Button><Button variant="ghost" size="sm" icon={BarChart3} href="/stats/">Analytics</Button><Button variant="ghost" size="sm" icon={Medal} href="/achievements/">Achievements</Button><Button variant="ghost" size="sm" icon={Users} href="/friends/">Friends</Button><Button variant="ghost" size="sm" icon={Settings} href="/settings/">Settings</Button></div>

      <Fold title="Stats">
        <Rail>
          <Stat label="High score" value={fmt(t.bestScore)} icon={Trophy} color="#FFD700" />
          <Stat label="High tile" value={String(t.bestTile || '—')} icon={Layers} color="#FF2E93" />
          <Stat label="Victories" value={fmt(t.wins)} icon={Medal} color="#39FF14" />
          <Stat label="Win rate" value={`${t.games ? Math.round((t.wins / t.games) * 100) : 0}%`} icon={Percent} />
          <Stat label="Streak" value={String(t.streak)} icon={Flame} color="#FF8A00" />
          <Stat label="Achievements" value={`${Object.keys(p.achievements).length}/${ACHIEVEMENTS.length}`} icon={Medal} color="#FFD700" />
          <Stat label="Games" value={fmt(t.games)} icon={Gamepad2} />
        </Rail>
      </Fold>

      <Fold title="Theme"><ThemePicker /></Fold>

      {(['avatar', 'frame', 'theme', 'tiles', 'board'] as const).map((kind) => (
        <Fold key={kind} title={{ avatar: 'Avatar', frame: 'Profile frame', theme: 'Neon accent', tiles: 'Tile skin', board: 'Board' }[kind]}>
          <div className={cx('grid gap-2.5', kind === 'avatar' ? 'grid-cols-4 sm:grid-cols-6 lg:grid-cols-12' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5')}>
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
                <button key={c.id} onClick={() => set(c)} title={ok ? c.name : `Locked · ${c.how}`} className={cx('relative glass rounded-2xl p-3 text-left transition active:scale-95', on && 'glass-hi', !ok && 'opacity-50')}>
                  {kind === 'avatar' && <Avatar id={Number(c.id.split(':')[1])} size={44} frame="none" className="mx-auto" />}
                  {kind === 'frame' && <Avatar id={p.profile.avatar} size={44} frame={c.id.split(':')[1]} className="mx-auto" />}
                  {kind === 'theme' && <ThemeSwatch id={c.id.split(':')[1]} />}
                  {kind === 'tiles' && <div data-tiles={c.id.split(':')[1]} className="flex gap-1">{[2, 32, 256].map((v) => <div key={v} className={`tile !static w-9 h-9 t-${v}`} style={{ fontSize: 13 }}><div className="tile-inner">{v}</div></div>)}</div>}
                  {kind === 'board' && <div data-skin={c.id.split(':')[1]} className="board h-10 rounded-lg" />}
                  {kind !== 'avatar' && <div className="text-xs font-semibold mt-2 truncate">{c.name}</div>}
                  {!ok && <div className="text-[10px] text-mute truncate flex items-center justify-center gap-1 mt-1"><Lock className="w-3 h-3 shrink-0" />{c.how.replace('Reach player level ', 'Level ')}</div>}
                  {on && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[color:var(--accent)]" style={{ boxShadow: '0 0 8px var(--accent)' }} />}
                </button>
              );
            })}
          </div>
        </Fold>
      ))}

      <EditProfile open={edit} onClose={() => setEdit(false)} />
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
