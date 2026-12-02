'use client';
import { useEffect, useState } from 'react';
import { Medal, Lock, Gift, Crown, Check } from 'lucide-react';
import { Card, Chip, Progress, SectionTitle, cx, timeAgo } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { ACHIEVEMENTS, COSMETICS, seasonInfo, LOGIN_REWARDS } from '@/lib/progression';

const TIER = { bronze: '#CD7F32', silver: '#C0C8E0', gold: '#FFD700', neon: '#FF2E93' };
const SEASON_REWARDS = (tier: number) => (tier % 10 === 0 ? 'Season badge' : tier % 5 === 0 ? `${tier * 20} XP + title` : `${tier * 10} XP`);

export default function Achievements() {
  const p = usePlayer();
  const [mounted, setMounted] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="h-[60vh]" />;
  const got = Object.keys(p.achievements).length;
  const season = seasonInfo(p);
  const list = ACHIEVEMENTS.filter((a) => filter === 'all' || (filter === 'unlocked' ? p.achievements[a.id] : !p.achievements[a.id]));
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-display font-black text-2xl tracking-wider">ACHIEVEMENTS</h1><p className="text-sub text-sm mt-1">{got} of {ACHIEVEMENTS.length} unlocked · rewards are cosmetic only — nothing here makes you stronger.</p></div>
        <div className="flex gap-1 glass rounded-xl p-1">{(['all', 'unlocked', 'locked'] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={cx('h-9 px-3 rounded-lg text-sm font-semibold capitalize', filter === f ? 'bg-[color:var(--accent)]/15 text-[color:var(--accent)]' : 'text-sub')}>{f}</button>)}</div>
      </div>
      <Progress value={got / ACHIEVEMENTS.length} />

      {/* season pass */}
      <section className="glass glass-hi rounded-3xl p-5 overflow-hidden relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><div className="text-[11px] font-hud font-bold tracking-[0.3em] text-mute">SEASON PASS · FREE FOR EVERYONE</div><h2 className="font-display font-black text-lg tracking-wider flex items-center gap-2"><Crown className="w-5 h-5 text-gold" />{season.name}</h2></div>
          <div className="text-right"><div className="font-hud font-bold text-2xl neon-text">Tier {season.tier}/30</div><div className="text-xs text-mute">{season.into}/{season.perTier} XP to next · {season.daysLeft} days left</div></div>
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar mt-4 pb-1">
          {Array.from({ length: 30 }, (_, i) => i + 1).map((tier) => (
            <div key={tier} className={cx('shrink-0 w-24 rounded-xl p-2.5 border text-center', tier <= season.tier ? 'border-[color:var(--accent)]/60 bg-[color:var(--accent)]/10' : 'border-white/10 bg-white/[0.03]')}>
              <div className="text-[10px] font-hud font-bold text-mute">TIER {tier}</div>
              {tier <= season.tier ? <Check className="w-5 h-5 mx-auto my-1 text-[color:var(--accent)]" /> : <Gift className="w-5 h-5 mx-auto my-1 text-sub" />}
              <div className="text-[10px] text-sub leading-tight">{SEASON_REWARDS(tier)}</div>
            </div>
          ))}
        </div>
        <p className="text-xs text-mute mt-3">Season XP is the XP you earn this month. Login streak rewards: {LOGIN_REWARDS.join(' · ')} XP across 7 days.</p>
      </section>

      <section>
        <SectionTitle kicker="Library">All achievements</SectionTitle>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {list.map((a) => {
            const ts = p.achievements[a.id];
            const reward = a.reward && COSMETICS.find((c) => c.id === a.reward);
            return (
              <Card key={a.id} className={cx('p-4 flex gap-3', !ts && 'opacity-60')}>
                <div className="w-12 h-12 rounded-2xl grid place-items-center shrink-0" style={{ background: `color-mix(in srgb, ${TIER[a.tier]} ${ts ? 18 : 6}%, transparent)`, color: ts ? TIER[a.tier] : '#696987', boxShadow: ts ? `0 0 20px -6px ${TIER[a.tier]}` : 'none' }}>{ts ? <Medal className="w-6 h-6" /> : <Lock className="w-5 h-5" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="font-display font-bold text-sm tracking-wide truncate">{a.name}</span><Chip color={TIER[a.tier]} className="!h-5">{a.tier}</Chip></div>
                  <div className="text-xs text-sub mt-0.5">{a.desc}</div>
                  <div className="text-[11px] text-mute mt-1.5 font-hud tracking-wider">+{a.xp} XP{reward ? ` · ${reward.name}` : ''}{ts ? ` · ${timeAgo(ts)}` : ''}</div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
