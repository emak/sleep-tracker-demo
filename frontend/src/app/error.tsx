'use client';

import { useEffect } from 'react';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled UI error:', error);
  }, [error]);

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p className="text-sm text-ink-muted">{error.message || 'An unexpected error occurred.'}</p>
      <button onClick={reset} className="rounded bg-slate-900 text-white px-4 py-2">
        Try again
      </button>
    </main>
  );
}
