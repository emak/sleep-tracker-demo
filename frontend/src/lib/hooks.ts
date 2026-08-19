'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { errorMessage } from '@/lib/errors';
import { hasToken } from '@/lib/auth';

export function useRequireAuth() {
  const router = useRouter();

  useEffect(() => {
    if (!hasToken()) router.replace('/login');
  }, [router]);

  return router;
}

export function useSubmit<T>(
  submit: () => Promise<T>,
  onSuccess: (result: T) => void,
  fallback: string,
) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await submit();
      onSuccess(result);
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setLoading(false);
    }
  }

  return { error, loading, onSubmit };
}
