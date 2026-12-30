'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Gamepad2, Map, Swords, Users, Trophy, Crown, Medal, BarChart3, Settings, Bell, Shield, Gift, Check, ArrowLeft, ShoppingBag, MoreHorizontal,
} from 'lucide-react';
import { Avatar, Button, IconButton, Logo, LogoMark, Modal, Progress, cx, timeAgo, myPhoto } from './ui';
import { setSmoothChoice, startPerfProbe } from '@/lib/perf';
import { usePlayer, update } from '@/lib/store';
import { levelFromXp, checkLogin, LOGIN_REWARDS, rankTitle, unlockLevelAvatars } from '@/lib/progression';
import { isNative, haptic } from '@/lib/platform';
import { VoiceButton, VoiceHub } from './Voice';
import { sfx } from '@/lib/sound';
import { initBaniantree } from '@/lib/baniantree';
import { initAccount, autoSignIn } from '@/lib/account';
import { ensureWallet } from '@/lib/economy';
import { lookOf } from '@/lib/looks';
import { WalletPill } from './Wallet';
import { useRewardsReady } from './DailyMissions';
import { initAppUpdates } from '@/lib/app-update';

const SIDE = [
  { href: '/play/', label: 'Play', icon: Gamepad2 },
  { href: '/campaign/', label: 'Campaign', icon: Map },
  { href: '/battle/', label: 'Multiplayer', icon: Swords },
  { href: '/friends/', label: 'Friends', icon: Users },
  { href: '/rankings/', label: 'Leaderboards', icon: Trophy },
  { href: '/tournaments/', label: 'Tournaments', icon: Crown },
  { href: '/achievements/', label: 'Achievements', icon: Medal },
  { href: '/stats/', label: 'Analytics', icon: BarChart3 },
  { href: '/shop/', label: 'Shop', icon: ShoppingBag },
  { href: '/settings/', label: 'Settings', icon: Settings },
];
const TABS = [
  { href: '/play/', label: 'Play', icon: Gamepad2, also: ['/campaign/', '/game/', '/battle/', '/tournaments/', '/academy/', '/editor/', '/challenge/'] },
  { href: '/rankings/', label: 'Ranks', icon: Trophy, also: ['/achievements/'] },
];
/** Pages reached from the More tab. */
const MORE = [
  { href: '/shop/', label: 'Shop', icon: ShoppingBag },
  { href: '/stats/', label: 'Analytics', icon: BarChart3 },
  { href: '/friends/', label: 'Friends', icon: Users },
];
/** Last tab: settings, with the player profile and daily missions on top. */
const SETTINGS_TAB = { href: '/settings/', label: 'Settings', icon: Settings, also: ['/profile/'] };

const FULLSCREEN = ['/game/', '/challenge/', '/replay/', '/chain/'];
/** Main tab pages have no back button; every other page goes back to the menu it belongs to. */
const ROOTS = ['/', '/play/', '/rankings/', '/settings/'];
const PARENT: [string, string][] = [
  ['/play/', '/play/'], ['/campaign/', '/play/'], ['/academy/', '/play/'], ['/editor/', '/play/'],
  ['/tournaments/', '/play/'], ['/friends/', '/play/'],
  ['/stats/', '/play/'], ['/achievements/', '/rankings/'], ['/settings/', '/play/'], ['/shop/', '/play/'], ['/u/', '/rankings/'],
];
/** One soft spring for every tab-bar motion, so the pill, widths and labels move together. */
const TAB_SPRING = { type: 'spring', stiffness: 320, damping: 32, mass: 0.9 } as const;
const parentOf = (path: string) => PARENT.find(([p]) => path.startsWith(p))?.[1] ?? '/play/';

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname() || '/';
  const norm = path.endsWith('/') ? path : path + '/';
  const router = useRouter();
  const p = usePlayer();
  const [notices, setNotices] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { setMoreOpen(false); }, [norm]);
  const [login, setLogin] = useState<{ day: number; xp: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const full = FULLSCREEN.some((f) => norm.startsWith(f));
  const isActive = (href: string, also: string[] = []) => norm.startsWith(href) || also.some((a) => norm.startsWith(a)) || (href === '/play/' && norm === '/');

  useEffect(() => { setMounted(true); ensureWallet(); initBaniantree(); initAccount(); autoSignIn(); unlockLevelAvatars(); initAppUpdates(); }, []);
  // theme + motion prefs
  useEffect(() => {
    document.documentElement.dataset.theme = p.profile.theme;
    document.documentElement.dataset.motion = p.settings.reducedMotion ? 'reduced' : 'full';
    setSmoothChoice(p.settings.smooth);
    startPerfProbe();
    const look = lookOf(p.settings.look ?? 'minimal');
    document.documentElement.dataset.look = look.id;
    document.documentElement.dataset.mode = look.mode;
    if (look.id !== 'neon') document.documentElement.dataset.theme = 'cyan'; // accent cosmetics belong to the Neon look
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look.mode === 'light' ? '#ffffff' : '#050510');
    if (isNative()) import('@capacitor/status-bar').then(({ StatusBar, Style }) => { StatusBar.setStyle({ style: look.mode === 'light' ? Style.Light : Style.Dark }).catch(() => {}); StatusBar.setBackgroundColor?.({ color: look.mode === 'light' ? '#ffffff' : '#050510' }).catch(() => {}); });
  }, [p.profile.theme, p.settings.reducedMotion, p.settings.smooth, p.settings.light, p.settings.look]);

  // daily login reward (after onboarding)
  useEffect(() => {
    if (!mounted || !p.profile.onboarded) return;
    const r = checkLogin();
    if (r) setLogin(r);
  }, [mounted, p.profile.onboarded]);

  // native shell: Android back button, status bar; web: service worker
  useEffect(() => {
    let remove: (() => void) | undefined;
    let offInsets: (() => void) | undefined;
    if (isNative()) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', ({ canGoBack }) => {
          if (['/', '/play/', '/play'].includes(window.location.pathname) || !canGoBack) App.exitApp();
          else window.history.back();
        }).then((h) => { remove = () => h.remove(); });
      });
      import('@capacitor/status-bar').then(({ StatusBar, Style }) => { StatusBar.setStyle({ style: Style.Dark }).catch(() => {}); StatusBar.setBackgroundColor?.({ color: '#050510' }).catch(() => {}); });
      // Some phones draw the app under the status bar without reporting its height.
      // If the page fills the whole screen and no inset is reported, reserve space ourselves.
      const fixInsets = () => {
        const root = document.documentElement;
        root.style.setProperty('--safe-floor-top', '0px');
        root.style.setProperty('--safe-floor-bottom', '0px');
        if (!/android/i.test(navigator.userAgent)) return;
        const probe = document.createElement('div');
        probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:var(--safe-top);padding-bottom:var(--safe-bottom)';
        document.body.appendChild(probe);
        const cs = getComputedStyle(probe);
        const top = parseFloat(cs.paddingTop) || 0, bottom = parseFloat(cs.paddingBottom) || 0;
        probe.remove();
        const fullScreen = window.screen.height - window.innerHeight < 8;
        root.style.setProperty('--safe-floor-top', fullScreen && top < 1 ? '28px' : '0px');
        root.style.setProperty('--safe-floor-bottom', fullScreen && bottom < 1 ? '16px' : '0px');
      };
      const t = setTimeout(fixInsets, 600);
      window.addEventListener('resize', fixInsets);
      offInsets = () => { clearTimeout(t); window.removeEventListener('resize', fixInsets); };
    } else if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    // first gesture unlocks WebAudio
    const EVENTS = ['touchend', 'pointerup', 'click', 'keydown'] as const;
    // every gesture re-checks it: iOS can stop audio again later (screen change, call, background)
    const unlock = () => { sfx.unlock(); };
    const wake = () => { if (!document.hidden) sfx.wake(); };
    EVENTS.forEach((e) => window.addEventListener(e, unlock, true));
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('pageshow', wake);
    return () => { remove?.(); offInsets?.(); EVENTS.forEach((e) => window.removeEventListener(e, unlock, true)); document.removeEventListener('visibilitychange', wake); window.removeEventListener('pageshow', wake); };
  }, []);

  const lvl = levelFromXp(p.xp);
  const ready = useRewardsReady();
  const rewardBadge = mounted && ready > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full grid place-items-center bg-[#ffc83d] text-[#3a2600] !text-[11px] font-bold tabular-nums" aria-label={`${ready} rewards ready`}>{ready}</span>;
  const unread = p.notices.filter((n) => !n.read).length;

  // the More tab opens a small menu instead of a page
  const moreTab = (() => {
    const a = moreOpen || MORE.some((m) => norm.startsWith(m.href));
    return (
      <motion.div key="more" layout transition={TAB_SPRING} className={cx('relative h-[54px]', a ? 'flex-none' : 'flex-1 min-w-0')}>
        <button onClick={() => { haptic('light'); setMoreOpen((o) => !o); }} aria-expanded={moreOpen}
          className={cx('relative h-full w-full flex items-center justify-center rounded-full', a ? 'px-5' : 'px-1')}>
          {a && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-[#ffffff]" transition={TAB_SPRING} />}
          <motion.span layout="position" transition={TAB_SPRING} className={cx('relative flex items-center', a ? 'flex-row gap-2 text-[#16181d] !text-[15px] font-semibold' : 'flex-col gap-1 text-[#c9cbd3] !text-[10.5px] font-medium')}>
            <motion.span layout="position" transition={TAB_SPRING} className="grid"><MoreHorizontal className="w-[22px] h-[22px]" strokeWidth={a ? 2 : 1.8} /></motion.span>
            <motion.span layout="position" transition={TAB_SPRING} className="whitespace-nowrap">More</motion.span>
          </motion.span>
        </button>
      </motion.div>
    );
  })();

  if (full) return <div className="bg-universe min-h-dvh relative"><div className="fixed inset-0 bg-grid pointer-events-none" />{children}<VoiceHub /></div>;

  return (
    <div className="bg-universe min-h-dvh relative">
      <div className="fixed inset-0 bg-grid pointer-events-none" />
      {/* desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col border-r border-white/5 bg-night/80 z-30 px-3 py-5">
        <Link href="/play/" className="flex items-center gap-2.5 px-2 mb-6"><LogoMark className="w-9 h-9" /><Logo size="sm" /></Link>
        <nav className="flex-1 flex flex-col gap-0.5 overflow-y-auto no-scrollbar">
          {SIDE.map((s) => {
            const a = isActive(s.href);
            return (
              <Link key={s.href} href={s.href} className={cx('relative flex items-center gap-3 h-11 px-3 rounded-xl text-[14px] font-medium transition', a ? 'text-white bg-[color:var(--accent)]/10' : 'text-sub hover:text-white hover:bg-white/5')}>
                {a && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[color:var(--accent)]" style={{ boxShadow: '0 0 12px var(--accent)' }} />}
                <s.icon className={cx('w-[18px] h-[18px]', a && 'text-[color:var(--accent)]')} />{s.label}
              </Link>
            );
          })}
          <Link href="/admin/" className={cx('mt-2 flex items-center gap-3 h-10 px-3 rounded-xl text-[13px] transition', isActive('/admin/') ? 'text-white bg-white/5' : 'text-mute hover:text-sub')}><Shield className="w-4 h-4" />Admin</Link>
        </nav>
        <Link href="/settings/" className="glass rounded-2xl p-3 flex items-center gap-3 mt-3">
          <Avatar id={p.profile.avatar} frame={p.profile.frame} photo={myPhoto(p.profile)} size={40} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold truncate">{mounted ? p.profile.name : '…'}</div>
            <div className="text-[11px] text-mute font-hud tracking-wider">LVL {lvl.level} · {rankTitle(lvl.level).toUpperCase()}</div>
            <Progress value={lvl.pct} className="mt-1.5 h-1.5" />
          </div>
        </Link>
      </aside>

      {/* top app bar */}
      <header className="sticky top-0 z-20 lg:pl-60 bg-void/90 border-b border-white/5" style={{ paddingTop: 'var(--safe-top)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}>
        <div>
          <div className="h-16 px-4 lg:px-8 flex items-center gap-3 max-w-[1280px] mx-auto">
            {!ROOTS.includes(norm) && <IconButton icon={ArrowLeft} label="Back" href={parentOf(norm)} />}
            <Link href="/play/" className="lg:hidden flex items-center gap-2"><LogoMark className="w-9 h-9" />{ROOTS.includes(norm) && <Logo size="sm" stacked />}</Link>
            <Link href="/settings/" className="lg:hidden self-start mt-[18px] -ml-1 whitespace-nowrap text-[11px] font-hud font-bold neon-text tracking-wider" aria-label={`Level ${lvl.level} — open your profile`}>LVL {lvl.level}</Link>
            <div className="hidden lg:flex items-center gap-3 flex-1">
              <Avatar id={p.profile.avatar} frame={p.profile.frame} photo={myPhoto(p.profile)} size={36} />
              <div className="min-w-0">
                <div className="text-sm font-semibold leading-tight">{mounted ? p.profile.name : '…'}</div>
                <div className="flex items-center gap-2 mt-1"><span className="text-[11px] font-hud font-bold neon-text">LVL {lvl.level}</span><Progress value={lvl.pct} className="w-40 h-1.5" /><span className="text-[11px] text-mute font-hud tabular-nums">{lvl.into}/{lvl.need} XP</span></div>
              </div>
            </div>
            <div className="flex-1 lg:hidden" />

            <WalletPill className="lg:mr-1" />
            <VoiceButton className="w-11 h-11" />
            <IconButton icon={Bell} label="Notifications" onClick={() => setNotices(true)} badge={mounted ? unread : 0} />
            <IconButton icon={Settings} label="Settings" href="/settings/" active={isActive('/settings/')} className="hidden sm:grid" />
          </div>
        </div>
      </header>

      <main className="relative lg:pl-60 pb-[calc(104px+var(--safe-bottom))] lg:pb-10">
        <div key={norm} className="page-enter max-w-[1280px] mx-auto px-4 lg:px-8 pt-5">{children}</div>
      </main>

      {/* bottom tabs */}
      {/* tab bar: the page ends in big rounded corners over a dark base that runs to the
          bottom edge; the active tab is a white pill with icon + label */}
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none">
        {/* only the two dark corner curves: content stays visible until it meets the bar */}
        <div className="nav-cap relative h-[34px]" aria-hidden><span className="nav-corner left-0" /><span className="nav-corner nav-corner-r right-0" /></div>
        <div className="pointer-events-auto bg-[#16181d]" style={{ paddingBottom: 'max(6px, calc(var(--safe-bottom) - 16px))' }}>
        <div className="max-w-lg mx-auto h-[70px] flex items-center gap-1 px-3">
          {[...TABS, SETTINGS_TAB, null].map((t) => {
            if (!t) return moreTab;
            const a = isActive(t.href, t.also);
            return (
              <motion.div key={t.href} layout transition={TAB_SPRING} className={cx('relative h-[54px]', a ? 'flex-none' : 'flex-1 min-w-0')}>
                <Link href={t.href} aria-current={a ? 'page' : undefined} onClick={() => { if (!a) haptic('light'); }}
                  className={cx('relative h-full flex items-center justify-center rounded-full', a ? 'px-5' : 'px-1')}>
                  {a && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-[#ffffff]" transition={TAB_SPRING} />}
                  <motion.span layout="position" transition={TAB_SPRING} className={cx('relative flex items-center', a ? 'flex-row gap-2 text-[#16181d] !text-[15px] font-semibold' : 'flex-col gap-1 text-[#c9cbd3] !text-[10.5px] font-medium')}>
                    <motion.span layout="position" transition={TAB_SPRING} className="relative grid"><t.icon className="w-[22px] h-[22px]" strokeWidth={a ? 2 : 1.8} />{t === SETTINGS_TAB && rewardBadge && <span className="absolute -top-2 left-3.5">{rewardBadge}</span>}</motion.span>
                    <motion.span layout="position" transition={TAB_SPRING} className="whitespace-nowrap">{t.label}</motion.span>
                  </motion.span>
                </Link>
              </motion.div>
            );
          })}
        </div>
        </div>
      </nav>

      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <div className="grid grid-cols-3 gap-2">
          {MORE.map((m) => (
            <Link key={m.href} href={m.href} onClick={() => setMoreOpen(false)} className="card-link glass rounded-2xl h-[76px] flex flex-col items-center justify-center gap-1.5 active:scale-[0.98] transition">
              <m.icon className="w-6 h-6 shrink-0 text-[color:var(--accent)]" /><span className="font-semibold text-[14px]">{m.label}</span>
            </Link>
          ))}
        </div>
      </Modal>

      <Modal open={notices} onClose={() => { setNotices(false); update((d) => { d.notices = d.notices.map((n) => ({ ...n, read: true })); }); }} title="Notifications">
        {p.notices.length === 0 ? <p className="text-sm text-sub py-6 text-center">Nothing yet. Achievements, level-ups and challenge results show up here.</p> : (
          <ul className="grid gap-2">
            {p.notices.slice(0, 20).map((n) => (
              <li key={n.id}>
                <button onClick={() => { setNotices(false); if (n.href) router.push(n.href); }} className={cx('w-full text-left glass rounded-xl px-3 py-2.5', !n.read && 'border-[color:var(--accent)]/40')}>
                  <div className="flex justify-between gap-2"><span className="text-sm font-semibold">{n.title}</span><span className="text-[11px] text-mute shrink-0">{timeAgo(n.ts)}</span></div>
                  <div className="text-xs text-sub mt-0.5">{n.body}</div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <Modal open={!!login} onClose={() => setLogin(null)} title="Daily login reward">
        {login && (
          <div>
            <div className="grid grid-cols-7 gap-1.5">
              {LOGIN_REWARDS.map((xp, i) => (
                <div key={i} className={cx('rounded-xl py-2 text-center border', i + 1 < login.day ? 'border-green/40 bg-green/10' : i + 1 === login.day ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/15' : 'border-white/10 bg-white/5')}>
                  <div className="text-[10px] text-mute font-hud">D{i + 1}</div>
                  {i + 1 < login.day ? <Check className="w-4 h-4 mx-auto text-green" /> : <div className="text-xs font-hud font-bold">{xp}</div>}
                </div>
              ))}
            </div>
            <div className="text-center mt-5">
              <Gift className="w-10 h-10 mx-auto text-gold" />
              <div className="font-hud font-bold text-3xl mt-2 neon-text">+{login.xp} XP</div>
              <div className="text-sm text-sub mt-1">Day {login.day} of 7 · come back tomorrow to keep the streak.</div>
            </div>
            <Button className="w-full mt-5" onClick={() => setLogin(null)}>Collect</Button>
          </div>
        )}
      </Modal>

      {mounted && !p.profile.onboarded && <Onboarding />}
      <VoiceHub />
    </div>
  );
}

function Onboarding() {
  const p = usePlayer();
  const [name, setName] = useState(p.profile.name);
  const [avatar, setAvatar] = useState(p.profile.avatar);
  return (
    <Modal open title="Welcome, pilot" dismissable={false}>
      <p className="text-sm text-sub">Pick a call sign and avatar. You can change them any time in your profile.</p>
      <label className="block mt-4 text-xs font-hud font-bold tracking-widest uppercase text-mute">Call sign</label>
      <input value={name} onChange={(e) => setName(e.target.value.slice(0, 18))} maxLength={18} className="mt-1.5 w-full h-12 rounded-xl bg-white/5 border border-white/10 px-4 outline-none focus:border-[color:var(--accent)]" />
      <div className="grid grid-cols-6 gap-2 mt-4">
        {[0, 1, 2].map((i) => (
          <button key={i} onClick={() => setAvatar(i)} className={cx('rounded-xl p-1.5 border', avatar === i ? 'border-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'border-white/10')} aria-label={`Avatar ${i + 1}`}><Avatar id={i} size={40} frame="none" /></button>
        ))}
      </div>
      <Button className="w-full mt-5" size="lg" disabled={name.trim().length < 2} onClick={() => update((d) => { if (name.trim() !== d.profile.name) d.profile.nameSource = 'user'; d.profile.name = name.trim(); d.profile.avatar = avatar; d.profile.onboarded = true; })}>Enter the Universe</Button>
    </Modal>
  );
}
