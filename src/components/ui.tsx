'use client';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Sun, Moon, Check, Circle, ChevronRight, ChevronDown, Piano, GlassWater, Music2, Music4, AudioWaveform, Bell, Guitar, Wind, Crown, Sparkles, Swords, Zap, Timer, Star, Flag, Shield, Heart, CalendarDays, Flame, Send, Smartphone, Trophy, Medal, Link2, Plus, Grid2x2, Grid3x3, Ghost, Pencil, Bomb, GraduationCap, Bot, Cpu, Plane, Gem, Gift, Key, Lock, Eye, Radio, Users, History, type LucideIcon } from 'lucide-react';
import { usePlayer, update } from '@/lib/store';
import { createContext, useCallback, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { sfx, SOUND_STYLES, type SoundStyle } from '@/lib/sound';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Logo({ size = 'md', stacked }: { size?: 'sm' | 'md' | 'lg'; stacked?: boolean }) {
  const s = size === 'lg' ? 'text-4xl sm:text-5xl' : size === 'sm' ? 'text-base' : 'text-xl';
  if (stacked) {
    return (
      <span className={cx('font-display font-black leading-none inline-flex flex-col items-start', s)}>
        <span className="grad-text tracking-[0.12em] text-[1.15em]">2048</span>
        <span className="text-white/90 text-[0.5em] tracking-[0.42em] mt-[0.3em]">UNIVERSE</span>
      </span>
    );
  }
  return (
    <span className={cx('font-display font-black tracking-[0.12em] leading-none inline-flex items-baseline gap-1.5', s)}>
      <span className="grad-text">2048</span>
      <span className="text-white/90 text-[0.62em] tracking-[0.3em]">UNIVERSE</span>
    </span>
  );
}

export function LogoMark({ className = 'w-8 h-8' }: { className?: string }) {
  const g = 'lm' + useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#00F5FF" /><stop offset=".55" stopColor="#9D4EDD" /><stop offset="1" stopColor="#FF2E93" /></linearGradient>
      </defs>
      <rect x="0" y="0" width="64" height="64" rx="15" fill="#0d0a2c" />
      <rect x="1.75" y="1.75" width="60.5" height="60.5" rx="13.5" fill="none" stroke={`url(#${g})`} strokeWidth="3.5" />
      <rect x="9" y="9" width="21.5" height="21.5" rx="5" fill="#3ee9f7" />
      <rect x="33.5" y="9" width="21.5" height="21.5" rx="5" fill="#9D4EDD" />
      <rect x="9" y="33.5" width="21.5" height="21.5" rx="5" fill="#3a78ff" />
      <rect x="33.5" y="33.5" width="21.5" height="21.5" rx="5" fill="#f0378c" />
    </svg>
  );
}

export function Card({ children, className, hi, as = 'div', href, onClick }: { children: ReactNode; className?: string; hi?: boolean; as?: 'div' | 'section'; href?: string; onClick?: () => void }) {
  const cls = cx('glass rounded-2xl relative', hi && 'glass-hi', (href || onClick) && 'card-link transition active:scale-[0.98]', className);
  // tappable cards carry an arrow so they read differently from info-only cards
  const arrow = <ChevronRight className="card-arrow absolute right-3 bottom-3 w-[18px] h-[18px]" aria-hidden />;
  if (href) return <Link href={href} className={cx(cls, 'block')}>{children}{arrow}</Link>;
  if (onClick) return <button onClick={onClick} className={cx(cls, 'block text-left w-full')}>{children}{arrow}</button>;
  const Tag = as;
  return <Tag className={cls}>{children}</Tag>;
}

type BtnProps = { children: ReactNode; onClick?: () => void; href?: string; variant?: 'neon' | 'ghost' | 'outline' | 'danger'; className?: string; icon?: LucideIcon; disabled?: boolean; size?: 'sm' | 'md' | 'lg'; type?: 'button' | 'submit'; title?: string };
export function Button({ children, onClick, href, variant = 'neon', className, icon: Icon, disabled, size = 'md', type = 'button', title }: BtnProps) {
  const sizes = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-14 px-7 text-base' };
  const v = {
    neon: 'btn-neon',
    ghost: 'bg-white/5 hover:bg-white/10 text-white border border-white/10',
    outline: 'border border-[color:var(--accent)]/60 text-[color:var(--accent)] hover:bg-[color:var(--accent)]/10',
    danger: 'btn-danger border',
  }[variant];
  const cls = cx('btn-3d inline-flex items-center justify-center gap-2 rounded-xl font-semibold select-none transition disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap', sizes[size], v, className);
  const inner = <>{Icon && <Icon className="w-[1.15em] h-[1.15em]" strokeWidth={2.2} />}{children}</>;
  if (href) return <Link href={href} className={cls} onClick={() => { sfx.click(); onClick?.(); }} title={title}>{inner}</Link>;
  return <button type={type} className={cls} onClick={() => { sfx.click(); onClick?.(); }} disabled={disabled} title={title}>{inner}</button>;
}

/** Sun / moon switch between the dark and light themes. */
export function ThemeToggle({ className }: { className?: string }) {
  const light = !!usePlayer().settings.light;
  return <IconButton icon={light ? Moon : Sun} label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => { sfx.click(); update((d) => { d.settings.light = !light; }); }} className={className} />;
}

/** "Cleared" (green tick) or "Not cleared yet" on challenge cards. */
const SOUND_ICONS: Record<SoundStyle, LucideIcon> = { piano: Piano, violin: Music2, erhu: AudioWaveform, pipa: Music4, musicbox: Bell, guitar: Guitar, flute: Wind, glass: GlassWater };

/** Which instrument plays the game sounds. Tapping one plays a preview. */
export function SoundStyleSwitch({ className, onPick }: { className?: string; onPick?: () => void }) {
  const style = usePlayer().settings.soundStyle ?? 'piano';
  const pick = (v: SoundStyle) => {
    update((d) => { d.settings.soundStyle = v; });
    if (v === 'glass') sfx.glassMerge(8); else sfx.key(v);
    onPick?.();
  };
  return (
    <div role="radiogroup" aria-label="Game sounds" className={cx('sound-switch grid grid-cols-4 gap-1 p-1 rounded-2xl', className)}>
      {SOUND_STYLES.map(({ id, label }) => {
        const Icon = SOUND_ICONS[id];
        return (
          <button key={id} role="radio" aria-checked={style === id} onClick={() => pick(id)}
            className={cx('h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold transition min-w-0 px-1', style === id ? 'sound-switch-on' : 'text-sub')}>
            <Icon className="w-4 h-4 shrink-0" /><span className="truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The same choice folded into one row: shows the current sound, opens on tap, closes after picking. */
export function SoundStyleDropdown() {
  const style = usePlayer().settings.soundStyle ?? 'piano';
  const [open, setOpen] = useState(false);
  const id = useId();
  const Icon = SOUND_ICONS[style];
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => { sfx.click(); setOpen(!open); }}
        className="btn-3d relative w-full h-11 px-10 inline-flex items-center justify-center gap-2 rounded-xl text-[15px] font-semibold select-none bg-white/5 hover:bg-white/10 text-white border border-white/10">
        <Icon className="w-[1.15em] h-[1.15em]" strokeWidth={2.2} />Sound: {SOUND_STYLES.find((x) => x.id === style)?.label}
        <ChevronDown className={cx('absolute right-4 w-5 h-5 text-mute transition-transform', open && 'rotate-180')} />
      </button>
      <div id={id}>{open && <SoundStyleSwitch className="mt-2" onPick={() => setOpen(false)} />}</div>
    </div>
  );
}

export function ClearBadge({ done, className }: { done: boolean; className?: string }) {
  return done
    ? <span className={cx('clear-badge done inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-hud font-bold tracking-wider uppercase', className)}><Check className="w-3.5 h-3.5" strokeWidth={3} />Cleared</span>
    : <span className={cx('clear-badge inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-hud font-bold tracking-wider uppercase', className)}><Circle className="w-3 h-3" strokeWidth={2.5} />Not cleared yet</span>;
}

export function IconButton({ icon: Icon, label, onClick, href, active, className, badge }: { icon: LucideIcon; label: string; onClick?: () => void; href?: string; active?: boolean; className?: string; badge?: number }) {
  const cls = cx('relative grid place-items-center w-11 h-11 rounded-xl border transition active:scale-95', active ? 'border-[color:var(--accent)]/60 text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'border-white/10 bg-white/5 text-sub hover:text-white hover:bg-white/10', className);
  const b = badge ? <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-pink text-[11px] font-bold grid place-items-center text-white shadow-[0_0_10px_#FF2E93]">{badge > 9 ? '9+' : badge}</span> : null;
  if (href) return <Link href={href} aria-label={label} title={label} className={cls}><Icon className="w-5 h-5" />{b}</Link>;
  return <button aria-label={label} title={label} onClick={onClick} className={cls}><Icon className="w-5 h-5" />{b}</button>;
}

/** Section heading. (The old small "kicker" line above titles is no longer shown — the UI explains itself.) */
export function SectionTitle({ children, action, count }: { children: ReactNode; action?: ReactNode; kicker?: string; count?: number }) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3">
      <h2 className="font-display text-[15px] sm:text-base font-bold tracking-wider uppercase flex items-baseline gap-2">{children}{count !== undefined && <span className="section-count font-hud !text-[12px] font-bold tabular-nums rounded-full px-2 py-0.5 self-center">{count}</span>}</h2>
      {action}
    </div>
  );
}

/** Horizontal, snap-scrolling row: one card fills the width and a quarter of the next peeks in (grid on large screens). */
export function Rail({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rail no-scrollbar', className)}>{children}</div>;
}

export function Progress({ value, className, color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={cx('progress-track h-2 rounded-full overflow-hidden', className)}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color ?? 'linear-gradient(90deg,var(--accent),var(--accent-2))', boxShadow: '0 0 12px color-mix(in srgb, var(--accent) 70%, transparent)' }} />
    </div>
  );
}

export function Stat({ label, value, sub, icon: Icon, color = 'var(--accent)' }: { label: string; value: ReactNode; sub?: ReactNode; icon?: LucideIcon; color?: string }) {
  return (
    <div className="card-info rounded-2xl p-3.5 min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-mute font-hud font-semibold">
        {Icon && <Icon className="w-3.5 h-3.5" style={{ color }} />}<span className="truncate">{label}</span>
      </div>
      <div className="font-hud font-bold text-2xl mt-1 tabular-nums truncate text-white">{value}</div>
      {sub && <div className="text-xs text-sub mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

export function Chip({ children, color = 'var(--accent)', className }: { children: ReactNode; color?: string; className?: string }) {
  return <span className={cx('chip inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-hud font-bold tracking-wider uppercase', className)} style={{ '--chip': color } as React.CSSProperties}>{children}</span>;
}

const AVATAR_COLORS = [
  ['#00F5FF', '#276BFF'], ['#9D4EDD', '#FF2E93'], ['#39FF14', '#00F5FF'], ['#FF8A00', '#FF2E93'], ['#FFD700', '#FF8A00'], ['#276BFF', '#9D4EDD'],
  ['#FF2E93', '#FFD700'], ['#00F5FF', '#39FF14'], ['#C77DFF', '#00F5FF'], ['#FF4FA5', '#276BFF'], ['#FFFFFF', '#9D4EDD'], ['#39FF14', '#FFD700'],
];
/** Original geometric neon avatars generated in SVG. */
/** The player's own photo, unless they chose a game avatar instead. */
export const myPhoto = (profile: { photo?: string | null; avatarSource?: 'google' | 'builtin' }) => (profile.avatarSource === 'builtin' ? null : profile.photo ?? null);

export function Avatar({ id = 0, size = 44, frame = 'cyan', className, online, photo }: { id?: number; size?: number; frame?: string; className?: string; online?: boolean; photo?: string | null }) {
  const [a, b] = AVATAR_COLORS[id % AVATAR_COLORS.length];
  const uid = useId().replace(/:/g, '');
  const shape = id % 4;
  // the default cyan frame draws no ring; unlocked frames (magenta, gold, prism) still do
  const ring = { none: 'transparent', cyan: 'transparent', magenta: '#FF2E93', gold: '#FFD700', prism: `url(#prism${uid})` }[frame] ?? 'transparent';
  return (
    <span className={cx('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {(photo ?? true) ? (
        <span className="block rounded-full overflow-hidden" style={{ width: size, height: size, padding: ring === 'transparent' ? 0 : Math.max(2, size * 0.052), background: frame === 'prism' ? 'linear-gradient(135deg,#00F5FF,#FF2E93,#FFD700)' : ring }}>
          <img src={photo ?? `/avatars/${((id % 18) + 18) % 18}.jpg`} alt="" referrerPolicy="no-referrer" loading="lazy" draggable={false} className="block w-full h-full rounded-full object-cover" />
        </span>
      ) : (
      <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden>
        <defs>
          <linearGradient id={`av${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
          <linearGradient id={`prism${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#00F5FF" /><stop offset=".5" stopColor="#FF2E93" /><stop offset="1" stopColor="#FFD700" /></linearGradient>
        </defs>
        <circle cx="24" cy="24" r="22.5" fill="#0b0b22" stroke={ring} strokeWidth="2.5" />
        {shape === 0 && <><path d="M24 9 L37 16.5 V31.5 L24 39 L11 31.5 V16.5 Z" fill={`url(#av${uid})`} opacity=".9" /><rect x="15" y="20" width="18" height="5" rx="2.5" fill="#050510" /><rect x="17" y="21.5" width="14" height="2" rx="1" fill={a} /></>}
        {shape === 1 && <><circle cx="24" cy="22" r="10" fill={`url(#av${uid})`} /><path d="M10 40 C12 31 36 31 38 40" fill={`url(#av${uid})`} opacity=".7" /><rect x="17" y="19" width="14" height="4" rx="2" fill="#050510" /></>}
        {shape === 2 && <><rect x="13" y="11" width="22" height="22" rx="6" fill={`url(#av${uid})`} transform="rotate(45 24 22)" /><circle cx="20" cy="22" r="2.2" fill="#050510" /><circle cx="28" cy="22" r="2.2" fill="#050510" /></>}
        {shape === 3 && <><path d="M12 30 L24 10 L36 30 Z" fill={`url(#av${uid})`} /><path d="M16 36 H32" stroke={b} strokeWidth="3" strokeLinecap="round" /><circle cx="24" cy="24" r="3" fill="#050510" /></>}
      </svg>
      )}
      {online !== undefined && <span className={cx('absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-night', online ? 'bg-green shadow-[0_0_8px_#39FF14]' : 'bg-mute')} />}
    </span>
  );
}

export function Modal({ open, onClose, children, title, wide, dismissable = true }: { open: boolean; onClose?: () => void; children: ReactNode; title?: string; wide?: boolean; dismissable?: boolean }) {
  useEffect(() => {
    if (!open || !dismissable) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose, dismissable]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-end sm:place-items-center p-0 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/70" onClick={dismissable ? onClose : undefined} />
          <motion.div role="dialog" aria-modal aria-label={title}
            className={cx('modal-panel relative w-full glass glass-hi rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90dvh] overflow-y-auto', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}
            style={{ paddingBottom: 'calc(20px + var(--safe-bottom))' }}
            initial={{ y: 40, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 320 }}>
            {(title || (dismissable && onClose)) && (
              <div className="flex items-center justify-between mb-4 gap-3">
                <h3 className="font-display font-bold tracking-wider uppercase text-base">{title}</h3>
                {dismissable && onClose && <button aria-label="Close" onClick={onClose} className="w-10 h-10 -mr-2 grid place-items-center rounded-xl text-sub hover:text-white hover:bg-white/10"><X className="w-5 h-5" /></button>}
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Each picture's backdrop: its colour, its own symbols and the numbers on the faint tiles behind it. */
type Backdrop = [bg: string, icons: [LucideIcon, LucideIcon], nums: [string, string]];
const ART_BACKDROP: Record<string, Backdrop> = {
  classic: ['#2b5cff', [Crown, Sparkles], ['2', '4']],
  battle: ['#e11d74', [Swords, Zap], ['4', '8']],
  time: ['#ff7a0a', [Timer, Zap], ['32', '64']],
  level: ['#8430f2', [Star, Flag], ['1', '2']],
  survival: ['#0c8a45', [Shield, Heart], ['8', '16']],
  daily: ['#f9ab00', [CalendarDays, Flame], ['2', '7']],
  challenge: ['#1766f5', [Send, Smartphone], ['8', '64']],
  tournament: ['#9530ea', [Trophy, Medal], ['512', '1']],
  chain: ['#0aa548', [Link2, Plus], ['2', '4']],
  size: ['#f79a05', [Grid2x2, Grid3x3], ['3', '8']],
  ghost: ['#5160ab', [Ghost, Flag], ['64', '2']],
  custom: ['#62a006', [Pencil, Bomb], ['2', '32']],
  academy: ['#0697b4', [GraduationCap, Plus], ['2', '4']],
  'ai-rookie': ['#06b3a4', [Bot, Cpu], ['2', '4']],
  'ai-pilot': ['#0a9fe8', [Bot, Plane], ['256', '8']],
  'ai-ace': ['#bb1a20', [Swords, Bot], ['1', '512']],
  'ai-legend': ['#4c0d86', [Crown, Gem], ['2', '8']],
  shop: ['#2b5cff', [Gem, Star], ['2', '4']],
  rewards: ['#e11d74', [Gift, Star], ['2', '4']],
  'online-quick': ['#e11d74', [Zap, Swords], ['64', '4']],
  'online-room': ['#9530ea', [Key, Lock], ['2', '4']],
  'online-live': ['#0697b4', [Eye, Radio], ['8', '16']],
  'empty-friends': ['#1766f5', [Users, Heart], ['2', '4']],
  'empty-history': ['#8430f2', [History, Star], ['2', '4']],
  'empty-leaderboard': ['#f79a05', [Trophy, Medal], ['1', '2']],
};

/** Bump when the pictures change, so browsers don't keep showing the old ones. */
const ART_V = 6;

/** One faint number tile of the backdrop pattern. */
function PatternTile({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect y="3" width="52" height="52" rx="13" fill="#000" opacity=".03" />
      <rect width="52" height="52" rx="13" fill="#fff" opacity=".05" />
      <rect x="1" y="1" width="50" height="50" rx="12" fill="none" stroke="#fff" strokeWidth="1.5" opacity=".05" />
      <g opacity=".11">{children}</g>
    </g>
  );
}

/** Card illustration (public/art): a cut-out object over a tone-on-tone pattern of game tiles and the mode's own symbols. */
export function CardArt({ name, className, zoom = 1 }: { name: string; className?: string; /** pattern scale: smaller for thumbnails */ zoom?: number }) {
  const id = useId();
  const [bg, [A, B], [n1, n2]] = ART_BACKDROP[name] ?? ART_BACKDROP.classic;
  const num = (t: string) => <text x="26" y="27" textAnchor="middle" dominantBaseline="central" fill="#fff" fontWeight="800" fontSize={t.length > 2 ? 20 : 27}>{t}</text>;
  return (
    <div className={cx('card-art relative w-full aspect-[4/3] rounded-xl overflow-hidden', className)} style={{ backgroundColor: bg }}>
      <svg aria-hidden className="absolute inset-0 w-full h-full">
        <defs>
          <pattern id={id} width="136" height="136" patternUnits="userSpaceOnUse" patternTransform={`rotate(-14) scale(${zoom})`}>
            <PatternTile x={8} y={8}>{num(n1)}</PatternTile>
            <PatternTile x={76} y={8}><A x={12} y={12} width={28} height={28} color="#fff" strokeWidth={2.5} /></PatternTile>
            <PatternTile x={8} y={76}><B x={12} y={12} width={28} height={28} color="#fff" strokeWidth={2.5} /></PatternTile>
            <PatternTile x={76} y={76}>{num(n2)}</PatternTile>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id})`} />
      </svg>
      <div aria-hidden className="card-art-light" />
      <img src={`/art/${name}.webp?v=${ART_V}`} alt="" loading="lazy" draggable={false} className="select-none" />
    </div>
  );
}

export function Empty({ icon: Icon, title, body, action, art }: { icon: LucideIcon; title: string; body?: ReactNode; action?: ReactNode; art?: string }) {
  return (
    <div className="text-center py-10 px-4">
      {art ? <CardArt name={art} zoom={0.6} className="!w-40 !aspect-square mx-auto !rounded-2xl mb-3" />
        : <div className="mx-auto w-14 h-14 rounded-2xl grid place-items-center border border-white/10 bg-white/5 mb-3"><Icon className="w-6 h-6 text-[color:var(--accent)]" /></div>}
      <div className="font-display font-bold tracking-wide">{title}</div>
      {body && <div className="text-sm text-sub mt-1 max-w-sm mx-auto">{body}</div>}
      {action && <div className="mt-4 flex justify-center gap-2 flex-wrap">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('rounded-xl bg-white/5 animate-pulse', className)} />;
}

// ── toasts ──
type Toast = { id: number; title: string; body?: string; tone?: 'cyan' | 'gold' | 'pink' | 'green' };
const ToastCtx = createContext<(t: Omit<Toast, 'id'>) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    // tapping again while a message is showing must not pile up copies of it
    setList((l) => (l.some((x) => x.title === t.title && x.body === t.body) ? l : [...l.slice(-2), { ...t, id }]));
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3200);
  }, []);
  const tones = { cyan: '#00F5FF', gold: '#FFD700', pink: '#FF2E93', green: '#39FF14' };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed z-[90] left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[min(92vw,380px)] pointer-events-none" style={{ top: 'calc(12px + var(--safe-top))' }}>
        <AnimatePresence>
          {list.map((t) => (
            <motion.div key={t.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}
              className="toast force-dark rounded-2xl px-4 py-3 border border-[#2a2d3a] border-l-4" style={{ borderLeftColor: tones[t.tone ?? 'cyan'] }}>
              <div className="font-display text-sm font-bold tracking-wide" style={{ color: tones[t.tone ?? 'cyan'] }}>{t.title}</div>
              {t.body && <div className="text-[13px] text-[#d4d6e2] mt-0.5">{t.body}</div>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export const fmt = (n: number) => n.toLocaleString('en-US');
export function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
  return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}
export function timeAgo(ts: number) {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  return `${Math.floor(d / 86400)}d ago`;
}
export const flag = (cc: string) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '🌐');
