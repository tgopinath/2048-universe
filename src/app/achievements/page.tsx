'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Achievements now live on the Ranks page. */
export default function AchievementsRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/rankings/'); }, [router]);
  return null;
}
