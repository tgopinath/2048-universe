'use client';
import { CheckCircle2, Gift } from 'lucide-react';
import { Card, Progress, SectionTitle, cx, fmt, useToast } from '@/components/ui';
import { usePlayer } from '@/lib/store';
import { claimMission, dailyMissions, todaysSessions } from '@/lib/progression';

/** How many finished missions are waiting to be claimed (shown as a badge on More and Settings). */
export function useRewardsReady() {
  const p = usePlayer();
  const today = todaysSessions(p);
  return dailyMissions(p).filter((m) => !p.missionsClaimed[m.id] && m.progress(today) >= m.target).length;
}

/** Today's missions, under the profile in Settings. "ready": only finished ones waiting to be claimed; "rest": everything else. */
export function DailyMissions({ show }: { show: 'ready' | 'rest' }) {
  const p = usePlayer();
  const toast = useToast();
  const today = todaysSessions(p);
  const rows = dailyMissions(p).map((m) => {
    const v = Math.min(m.target, m.progress(today));
    return { m, v, done: v >= m.target, claimed: !!p.missionsClaimed[m.id] };
  }).filter((r) => (r.done && !r.claimed) === (show === 'ready'));
  if (!rows.length) return null;
  return (
    <section>
      <SectionTitle>{show === 'ready' ? 'Rewards ready' : 'Daily missions'}</SectionTitle>
      <Card className="p-4 grid gap-3.5">
        {rows.map(({ m, v, done, claimed }) => (
          <div key={m.id} className={cx(done && !claimed && 'mission-ready -mx-2 px-2 py-2 rounded-xl')}>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className={cx('font-medium', claimed && 'text-mute line-through')}>{m.label}</span>
              {claimed ? <CheckCircle2 className="w-4 h-4 text-green" /> : done
                ? <button onClick={() => { claimMission(m); toast({ title: `+${m.xp} XP · +${Math.round(m.xp / 2)} coins`, body: m.label, tone: 'green' }); }} className="claim-btn relative shrink-0 h-9 pl-2.5 pr-3.5 rounded-full inline-flex items-center gap-1.5 !text-[13px] font-extrabold active:scale-95 transition-transform">
                    <span className="claim-ring" aria-hidden /><Gift className="w-4 h-4 relative" strokeWidth={2.4} /><span className="relative">Claim +{m.xp} XP</span>
                  </button>
                : <span className="text-xs text-mute font-hud tabular-nums">{fmt(v)}/{fmt(m.target)}</span>}
            </div>
            <Progress value={v / m.target} className="mt-1.5 h-1.5" color={done ? 'linear-gradient(90deg,#ffd54a,#ff8a00)' : undefined} />
          </div>
        ))}
      </Card>
    </section>
  );
}
