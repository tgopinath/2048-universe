import type { Metadata, Viewport } from 'next';
import { Orbitron, Rajdhani, Inter } from 'next/font/google';
import './globals.css';
import { Shell } from '@/components/Shell';
import { ToastProvider } from '@/components/ui';

// Google Fonts (SIL OFL) — self-hosted at build time, so they work offline in the apps.
const orbitron = Orbitron({ subsets: ['latin'], weight: ['500', '700', '900'], variable: '--font-orbitron', display: 'swap' });
const rajdhani = Rajdhani({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-rajdhani', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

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
    <html lang="en" className={`${orbitron.variable} ${rajdhani.variable} ${inter.variable}`} data-theme="cyan">
      <body className="bg-void text-ink antialiased">
        <ToastProvider>
          <Shell>{children}</Shell>
        </ToastProvider>
      </body>
    </html>
  );
}
