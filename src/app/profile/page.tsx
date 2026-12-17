'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** The profile now lives on Home. */
export default function ProfileRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/'); }, [router]);
  return null;
}
