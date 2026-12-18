'use client';
import { Capacitor } from '@capacitor/core';
import { getData } from './store';

export const isNative = () => typeof window !== 'undefined' && Capacitor.isNativePlatform();
export const platform = () => (typeof window === 'undefined' ? 'web' : Capacitor.getPlatform());

/** 'error' is a short double buzz: the phone's own "that didn't work" pattern. */
type Strength = 'light' | 'medium' | 'heavy' | 'error';
export async function haptic(strength: Strength = 'light') {
  if (!getData().settings.haptics) return;
  try {
    if (isNative()) {
      const { Haptics, ImpactStyle, NotificationType } = await import('@capacitor/haptics');
      if (strength === 'error') { await Haptics.notification({ type: NotificationType.Error }); return; }
      await Haptics.impact({ style: strength === 'heavy' ? ImpactStyle.Heavy : strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator && (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false) {
      navigator.vibrate(strength === 'error' ? [30, 50, 30] : strength === 'heavy' ? 40 : strength === 'medium' ? 20 : 8);
    }
  } catch { /* haptics are best-effort */ }
}

/** Share text + URL: native share sheet when available, else WhatsApp / clipboard. */
export async function share(text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (isNative()) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ title: '2048 Universe', text, url, dialogTitle: 'Share your score' });
      return 'shared';
    }
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: '2048 Universe', text, url });
      return 'shared';
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'failed';
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return 'copied'; } catch { return 'failed'; }
}
export const whatsappUrl = (text: string, url: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

/** Public origin for share links (native apps share the website link). */
export function publicOrigin() {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, '');
  if (typeof window === 'undefined') return '';
  if (isNative()) return 'https://2048-universe.vercel.app';
  return window.location.origin;
}
