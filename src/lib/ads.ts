'use client';
// Google AdMob rewarded ads — Android app only. The website and iOS show no ads.
// Opt-in only: an ad plays when the player taps "Watch ad", and the reward is paid when AdMob says it was earned.
import { AdMob, AdmobConsentStatus, RewardAdPluginEvents } from '@capacitor-community/admob';
import { FEATURES } from './features';
import { isNative, platform } from './platform';

/**
 * AdMob IDs. The app ID must match android/app/src/main/AndroidManifest.xml (com.google.android.gms.ads.APPLICATION_ID).
 * Real IDs from AdMob (app "2048 Universe", rewarded unit "Rewarded coins").
 * Build with NEXT_PUBLIC_ADS_TEST=1 to use Google's test unit instead — never tap real ads on your own phone (AdMob bans that).
 */
export const ADMOB = {
  appId: 'ca-app-pub-6767102873192732~8232785488',
  rewardedId: 'ca-app-pub-6767102873192732/5490558725',
};
const TEST_REWARDED = 'ca-app-pub-3940256099942544/5224354917';
const rewardedUnit = () => (process.env.NEXT_PUBLIC_ADS_TEST === '1' ? TEST_REWARDED : ADMOB.rewardedId);

/** True where the Watch-ad buttons should appear. */
export const adsAvailable = () => FEATURES.ads && isNative() && platform() === 'android';

let ready: Promise<boolean> | null = null;

/** Initialise AdMob once and ask for consent where the law requires it (EEA/UK). Resolves false if ads can't be requested. */
export function initAds(): Promise<boolean> {
  if (!adsAvailable()) return Promise.resolve(false);
  if (!ready) {
    ready = (async () => {
      try {
        await AdMob.initialize();
        let info = await AdMob.requestConsentInfo();
        if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
        return info.canRequestAds !== false;
      } catch {
        ready = null;
        return false;
      }
    })();
  }
  return ready;
}

/** Load and show one rewarded ad. Resolves true only if the player earned the reward. */
export async function showRewarded(): Promise<boolean> {
  if (!(await initAds())) return false;
  let earned = false;
  let done: (v: boolean) => void = () => {};
  const finished = new Promise<boolean>((r) => { done = r; });
  // showRewardVideoAd only settles when the reward is earned, so closing the ad early is caught via the Dismissed event.
  const subs = await Promise.all([
    AdMob.addListener(RewardAdPluginEvents.Rewarded, () => { earned = true; done(true); }),
    AdMob.addListener(RewardAdPluginEvents.Dismissed, () => { setTimeout(() => done(earned), 400); }),
    AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => done(false)),
  ]);
  try {
    const adId = rewardedUnit();
    await AdMob.prepareRewardVideoAd({ adId, isTesting: adId === TEST_REWARDED });
    AdMob.showRewardVideoAd().then(() => { earned = true; done(true); }, () => done(earned));
    return await finished;
  } catch {
    return false;
  } finally {
    subs.forEach((s) => s.remove());
  }
}
