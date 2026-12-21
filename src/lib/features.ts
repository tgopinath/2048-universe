/** Features that are built but switched off until a future update. Flip to true to ship. */
export const FEATURES = {
  /** Voice control (src/lib/voice*.ts, components/Voice.tsx). Paid Shop item mode:voice, 500 gems. */
  voice: false,
  /** Rewarded ads (components/Wallet.tsx RewardedAd, economy.ts rewardAd). Demo only — no ad network yet; off so the store listing can say "no ads". */
  ads: false,
};
