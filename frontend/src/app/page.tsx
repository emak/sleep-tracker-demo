'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { hasToken } from '@/lib/auth';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace(hasToken() ? '/dashboard' : '/login');
  }, [router]);
  return <p className="text-ink-muted">Loading…</p>;
}
