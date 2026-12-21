/** Features that are built but switched off until a future update. Flip to true to ship. */
export const FEATURES = {
  /** Voice control (src/lib/voice*.ts, components/Voice.tsx). Paid Shop item mode:voice, 500 gems. */
  voice: false,
  /** Opt-in rewarded ads via Google AdMob (src/lib/ads.ts) — Android app only; the website never shows ads. */
  ads: true,
};
