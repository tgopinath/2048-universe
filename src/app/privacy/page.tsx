import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy policy · 2048 Universe' };

const CONTACT = 'tgopinath1992@gmail.com';

/** Public privacy policy — linked from the Google Play listing. Keep it in step with the Data safety form. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 leading-relaxed">
      <h1 className="text-3xl font-bold">Privacy policy</h1>
      <p className="mt-1 text-sm opacity-70">2048 Universe · last updated 21 December 2026</p>

      <section className="mt-6 space-y-3">
        <p>2048 Universe is a puzzle game. You can play every part of it without an account, and we collect as little as we can.</p>
      </section>

      <h2 className="mt-8 text-xl font-semibold">What stays on your device</h2>
      <p className="mt-2">Your games, scores, coins, gems, settings and progress are saved on your phone. They are not sent anywhere unless you sign in.</p>

      <h2 className="mt-8 text-xl font-semibold">If you sign in with Google</h2>
      <p className="mt-2">Signing in is optional. If you choose to, we receive your Google account&apos;s name, email address, profile picture and a user ID from Google, and we store your game progress with them so you can carry it to another device. This uses Google Firebase. The data is sent over an encrypted connection and is used only to save and restore your progress. We never sell it or share it for advertising.</p>

      <h2 className="mt-8 text-xl font-semibold">Microphone</h2>
      <p className="mt-2">The app includes an optional voice-control feature that can ask for microphone access. It is turned off in the current version. When it is used, speech is turned into words by your phone&apos;s own speech recognition to understand moves like &ldquo;left&rdquo; or &ldquo;up&rdquo;; we do not record or store audio.</p>

      <h2 className="mt-8 text-xl font-semibold">Ads</h2>
      <p className="mt-2">The Android app can show an optional rewarded video ad, only when you tap &ldquo;Watch ad&rdquo; to earn extra coins. Nothing else in the game shows ads, and the website shows none. These ads come from Google AdMob, which may collect your device&apos;s advertising ID, approximate location from your IP address, and information about how you interact with the ad, to serve, measure and personalise ads and to prevent fraud. If you are in the EEA or UK the app asks for your consent first. You can reset or delete your advertising ID, or opt out of personalised ads, in your phone&apos;s Settings › Google › Ads. See <a className="underline" href="https://policies.google.com/technologies/partner-sites">how Google uses information from apps that use its services</a>.</p>

      <h2 id="delete-account" className="mt-8 text-xl font-semibold">Deleting your account and data</h2>
      <p className="mt-2">To delete your 2048 Universe account and everything saved with it:</p>
      <ol className="mt-2 list-decimal space-y-1 pl-6">
        <li>Email <a className="underline" href={`mailto:${CONTACT}?subject=Delete%20my%202048%20Universe%20account`}>{CONTACT}</a> from the Google account you signed in with, with the subject &ldquo;Delete my 2048 Universe account&rdquo;.</li>
        <li>We delete your account record, name, email address, profile picture, user ID and saved game progress within 30 days, and reply to confirm. Nothing is kept afterwards.</li>
        <li>To clear the data stored on your phone, open the app and use Settings › Reset progress, or uninstall the app.</li>
      </ol>

      <h2 className="mt-8 text-xl font-semibold">Children</h2>
      <p className="mt-2">The game is meant for people aged 13 and over. We do not knowingly collect data from children under 13.</p>

      <h2 className="mt-8 text-xl font-semibold">Contact</h2>
      <p className="mt-2">Questions about this policy: <a className="underline" href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </main>
  );
}
