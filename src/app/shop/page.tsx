'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Lock, PlayCircle, Sparkles } from 'lucide-react';
import { Avatar, Button, Card, SectionTitle, cx, useToast } from '@/components/ui';
import { Coin, GemIcon, RewardedAd } from '@/components/Wallet';
import { usePlayer, update } from '@/lib/store';
import { COSMETICS, type Cosmetic } from '@/lib/progression';
import { AD, COSMETIC_PRICES, MODE_ITEMS, PACKS, adsLeftToday, buy, canAfford, coinsOf, gemsOf, owns, type Price } from '@/lib/economy';
import { sfx } from '@/lib/sound';

function PriceTag({ p }: { p: Price }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-hud font-bold tabular-nums">
      {p.coins ? <span className="inline-flex items-center gap-1"><Coin className="w-4 h-4" />{p.coins.toLocaleString()}</span> : null}
      {p.gems ? <span className="inline-flex items-center gap-1"><GemIcon className="w-4 h-4" />{p.gems}</span> : null}
    </span>
  );
}

function Shop() {
  const p = usePlayer();
  const toast = useToast();
  const q = useSearchParams();
  const focus = q.get('item');
  const [ad, setAd] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => { if (mounted && focus) document.getElementById(`item-${focus}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [mounted, focus]);

  const purchase = (id: string, name: string, price: Price) => {
    if (owns(p, id)) return;
    if (!buy(id, price)) { toast({ title: 'Not enough yet', body: 'Win games, claim missions or watch an ad to earn more.', tone: 'pink' }); return; }
    sfx.achievement();
    toast({ title: `${name} unlocked`, tone: 'green' });
  };
  const equip = (c: Cosmetic) => {
    const v = c.id.split(':')[1];
    update((d) => {
      if (c.kind === 'avatar') { d.profile.avatar = Number(v); d.profile.avatarSource = 'builtin'; }
      if (c.kind === 'frame') d.profile.frame = v;
      if (c.kind === 'theme') d.profile.theme = v;
      if (c.kind === 'tiles') d.profile.tileSkin = v;
      if (c.kind === 'board') d.profile.boardSkin = v;
    });
    toast({ title: `${c.name} equipped`, tone: 'green' });
  };
  const left = mounted ? adsLeftToday(p) : AD.perDay;

  const groups: { kind: Cosmetic['kind']; title: string }[] = [
    { kind: 'theme', title: 'Themes' }, { kind: 'tiles', title: 'Tile skins' }, { kind: 'board', title: 'Boards' },
    { kind: 'frame', title: 'Profile frames' }, { kind: 'avatar', title: 'Avatars' },
  ];

  return (
    <div className="max-w-4xl grid gap-7">
      <div>
        <h1 className="font-display font-black text-2xl tracking-wider">SHOP</h1>
        <p className="text-sub text-sm mt-1">Win games to earn coins. Spend coins and gems on new modes, themes, tiles and boards.</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Card className="p-4 flex items-center gap-3"><Coin className="w-9 h-9" /><div><div className="text-[11px] font-hud font-bold tracking-[0.2em] text-mute">COINS</div><div className="font-hud font-bold text-2xl tabular-nums">{mounted ? coinsOf(p).toLocaleString() : '—'}</div></div></Card>
          <Card className="p-4 flex items-center gap-3"><GemIcon className="w-8 h-8" /><div><div className="text-[11px] font-hud font-bold tracking-[0.2em] text-mute">GEMS</div><div className="font-hud font-bold text-2xl tabular-nums">{mounted ? gemsOf(p) : '—'}</div></div></Card>
        </div>
      </div>

      <section>
        <SectionTitle kicker="Free">Earn more</SectionTitle>
        <Card className="p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl grid place-items-center bg-[#ffc83d]/15 shrink-0"><PlayCircle className="w-7 h-7 text-[#e0a400]" /></div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold">Watch an ad · +{AD.coins} coins</div>
            <div className="text-xs text-sub mt-0.5">Every {AD.gemEvery}rd ad also gives a gem · {left} left today</div>
          </div>
          <Button size="sm" disabled={left <= 0} onClick={() => setAd(true)}>Watch</Button>
        </Card>
        <p className="text-xs text-mute mt-2">Also earn coins by winning any mode, claiming daily missions, and gems from world bosses and 7-day login streaks.</p>
      </section>

      <section>
        <SectionTitle kicker="Gems">Unlock modes</SectionTitle>
        <div className="grid sm:grid-cols-2 gap-3">
          {MODE_ITEMS.map((m) => {
            const have = mounted && owns(p, m.id);
            return (
              <Card key={m.id} className={cx('p-4 flex items-center gap-3', focus === m.id && 'glass-hi')}>
                <div id={`item-${m.id}`} className="flex-1 min-w-0"><div className="font-semibold">{m.name}</div><div className="text-xs text-sub mt-0.5">{m.desc}</div></div>
                {have ? <span className="text-xs font-hud font-bold text-green flex items-center gap-1"><Check className="w-4 h-4" />OWNED</span>
                  : <Button size="sm" variant={canAfford(p, m.price) ? 'neon' : 'ghost'} onClick={() => purchase(m.id, m.name, m.price)}><PriceTag p={m.price} /></Button>}
              </Card>
            );
          })}
        </div>
      </section>

      {groups.map((g) => (
        <section key={g.kind}>
          <SectionTitle kicker="Style">{g.title}</SectionTitle>
          <div className={cx('grid gap-2.5', g.kind === 'avatar' ? 'grid-cols-3 sm:grid-cols-6' : 'grid-cols-2 sm:grid-cols-4')}>
            {COSMETICS.filter((c) => c.kind === g.kind && c.id !== 'frame:cyan').map((c) => {
              const have = mounted && owns(p, c.id);
              const price = COSMETIC_PRICES[c.id];
              const v = c.id.split(':')[1];
              const on = (c.kind === 'theme' && p.profile.theme === v) || (c.kind === 'tiles' && p.profile.tileSkin === v) || (c.kind === 'board' && p.profile.boardSkin === v) || (c.kind === 'frame' && p.profile.frame === v) || (c.kind === 'avatar' && p.profile.avatarSource === 'builtin' && String(p.profile.avatar) === v);
              return (
                <Card key={c.id} className={cx('p-3', focus === c.id && 'glass-hi')}>
                  <div id={`item-${c.id}`} className="h-12 grid place-items-center">
                    {c.kind === 'avatar' && <Avatar id={Number(v)} size={44} frame="none" />}
                    {c.kind === 'frame' && <Avatar id={p.profile.avatar} size={44} frame={v} />}
                    {c.kind === 'theme' && <div className="h-9 w-full rounded-lg" style={{ background: { cyan: 'linear-gradient(90deg,#00f5ff,#9d4edd)', magenta: 'linear-gradient(90deg,#ff2e93,#9d4edd)', toxic: 'linear-gradient(90deg,#39ff14,#00f5ff)', solar: 'linear-gradient(90deg,#ffd700,#ff8a00)', ultra: 'linear-gradient(90deg,#276bff,#ff2e93)' }[v] }} />}
                    {c.kind === 'tiles' && <div data-tiles={v} className="flex gap-1">{[2, 32, 256].map((t) => <div key={t} className={`tile !static w-8 h-8 t-${t}`} style={{ fontSize: 12 }}><div className="tile-inner">{t}</div></div>)}</div>}
                    {c.kind === 'board' && <div data-skin={v} className="board h-10 w-full rounded-lg" />}
                  </div>
                  <div className="text-xs font-semibold mt-2 truncate">{c.name}</div>
                  <div className="mt-2">
                    {have
                      ? (on ? <span className="text-[11px] font-hud font-bold text-green flex items-center gap-1"><Check className="w-3.5 h-3.5" />IN USE</span>
                        : <button onClick={() => equip(c)} className="text-[12px] font-semibold text-[color:var(--accent)]">Use</button>)
                      : price
                        ? <button onClick={() => purchase(c.id, c.name, price)} className={cx('w-full h-8 rounded-lg !text-[12px] font-semibold flex items-center justify-center', canAfford(p, price) ? 'btn-neon' : 'bg-white/5 border border-white/10')}><PriceTag p={price} /></button>
                        : <span className="text-[10px] text-mute flex items-center gap-1"><Lock className="w-3 h-3" />{c.how.replace('Reach player level ', 'Level ')}</span>}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}

      <section>
        <SectionTitle kicker="Packs">Get coins & gems</SectionTitle>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {PACKS.map((k) => (
            <Card key={k.id} className="p-4 text-center relative">
              {k.bonus && <span className="absolute top-2 right-2 text-[10px] font-hud font-bold px-1.5 py-0.5 rounded bg-[#ffc83d] text-[#3a2600]">{k.bonus}</span>}
              <div className="h-10 grid place-items-center">{k.kind === 'coins' ? <Coin className="w-9 h-9" /> : <GemIcon className="w-8 h-8" />}</div>
              <div className="font-hud font-bold text-xl mt-1 tabular-nums">{k.amount.toLocaleString()}</div>
              <div className="text-[11px] text-mute font-hud tracking-wider">{k.kind.toUpperCase()}</div>
              <Button size="sm" variant="ghost" className="w-full mt-3" onClick={() => toast({ title: 'Purchases open soon', body: 'Packs will be available once the app store listing is ready.', tone: 'cyan' })}>{k.price}</Button>
            </Card>
          ))}
        </div>
        <p className="text-xs text-mute mt-2 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5" />No purchase is needed to unlock anything — every item can be earned by playing.</p>
      </section>

      <RewardedAd open={ad} onClose={() => setAd(false)} onReward={(r) => toast({ title: `+${r.coins} coins${r.gems ? ` · +${r.gems} gem` : ''}`, tone: 'gold' })} />
    </div>
  );
}

export default function ShopPage() {
  return <Suspense fallback={null}><Shop /></Suspense>;
}
