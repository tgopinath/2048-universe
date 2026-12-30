'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** The profile now lives at the top of Settings. */
export default function ProfileRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/settings/'); }, [router]);
  return null;
}
