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
    <html lang="en" className={`${orbitron.variable} ${rajdhani.variable} ${inter.variable}`} data-theme="cyan" suppressHydrationWarning>
      <body className="bg-void text-ink antialiased">
        {/* apply the saved light/dark choice before first paint */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(JSON.parse(localStorage.getItem('u2048:v1')||'{}').settings?.light)document.documentElement.dataset.mode='light'}catch(e){}" }} />
        <script async id="btsdk" src="https://games.baniantreee.com/sdk/baniantree.js" />
        <ToastProvider>
          <Shell>{children}</Shell>
        </ToastProvider>
      </body>
    </html>
  );
}
