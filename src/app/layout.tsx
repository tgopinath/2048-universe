import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import { Shell } from '@/components/Shell';
import { ToastProvider } from '@/components/ui';

// Google Fonts (SIL OFL), latin subset, committed in src/fonts and self-hosted at build time,
// so builds never depend on fetching Google Fonts and the apps work offline.
const orbitron = localFont({ src: '../fonts/orbitron-latin-var.woff2', weight: '400 900', variable: '--font-orbitron', display: 'swap' });
const rajdhani = localFont({
  src: [
    { path: '../fonts/rajdhani-500.woff2', weight: '500' },
    { path: '../fonts/rajdhani-600.woff2', weight: '600' },
    { path: '../fonts/rajdhani-700.woff2', weight: '700' },
  ],
  variable: '--font-rajdhani', display: 'swap',
});
const inter = localFont({ src: '../fonts/inter-latin-var.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });
// fonts for the extra looks (themes): not preloaded, so only players who pick that look download them
const pixel = localFont({ src: '../fonts/press-start-2p-latin-400-normal.woff2', weight: '400', variable: '--font-pixel', display: 'swap', preload: false });
const bubbly = localFont({ src: [{ path: '../fonts/fredoka-latin-600-normal.woff2', weight: '600' }, { path: '../fonts/fredoka-latin-700-normal.woff2', weight: '700' }], variable: '--font-bubbly', display: 'swap', preload: false });
const hand = localFont({ src: '../fonts/patrick-hand-latin-400-normal.woff2', weight: '400', variable: '--font-hand', display: 'swap', preload: false });
const round = localFont({ src: [{ path: '../fonts/nunito-latin-600-normal.woff2', weight: '600' }, { path: '../fonts/nunito-latin-800-normal.woff2', weight: '800' }], variable: '--font-round', display: 'swap', preload: false });

export const metadata: Metadata = {
  title: '2048 Universe — Merge. Compete. Conquer.',
  description: 'A neon cyberpunk number-merge universe: campaign, time attack, survival, daily puzzles, AI rivals, friend challenges and online battles.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icons/icon-192.png' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: '2048 Universe' },
};

export const viewport: Viewport = {
  width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover', themeColor: '#050510',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${orbitron.variable} ${rajdhani.variable} ${inter.variable} ${pixel.variable} ${bubbly.variable} ${hand.variable} ${round.variable}`} data-theme="cyan" data-look="minimal" data-mode="light" suppressHydrationWarning>
      <body className="bg-void text-ink antialiased">
        {/* apply the saved light/dark choice before first paint */}
        <script dangerouslySetInnerHTML={{ __html: "try{var s=(JSON.parse(localStorage.getItem('u2048:v1')||'{}').settings)||{};var l=s.look||'minimal';var d=document.documentElement;d.dataset.look=l;d.dataset.mode=['minimal','paper','candy','zen'].indexOf(l)>-1?'light':'dark'}catch(e){}" }} />
        <script defer src="/lang/lang.js?v=ace2cdda" data-slot="[data-lang-slot]" data-wait="" />
        <script async id="btsdk" src="https://games.baniantreee.com/sdk/baniantree.js" />
        <ToastProvider>
          <Shell>{children}</Shell>
        </ToastProvider>
      </body>
    </html>
  );
}
