'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { clearSession, hasToken } from '@/lib/auth';
import { describeError, isUnauthorized } from '@/lib/errors';

function defaultStart(): string {
  // last night ~23:00 local
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(23, 0, 0, 0);
  return toLocalInput(d);
}

function defaultEnd(): string {
  // this morning ~07:00 local
  const d = new Date();
  d.setHours(7, 0, 0, 0);
  return toLocalInput(d);
}

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function NewSessionPage() {
  const router = useRouter();
  const [started, setStarted] = useState(defaultStart());
  const [ended, setEnded] = useState(defaultEnd());
  const [quality, setQuality] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasToken()) router.replace('/login');
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const startedAt = new Date(started);
    const endedAt = new Date(ended);
    if (Number.isNaN(startedAt.getTime()) || Number.isNaN(endedAt.getTime())) {
      setError('Enter a valid bed time and wake time.');
      return;
    }

    setLoading(true);
    try {
      await api.createSession({
        started_at: startedAt.toISOString(),
        ended_at: endedAt.toISOString(),
        quality_rating: quality === '' ? undefined : Number(quality),
        notes: notes.trim() || undefined,
      });
      router.replace('/dashboard');
    } catch (err) {
      if (isUnauthorized(err)) {
        clearSession();
        router.replace('/login');
        return;
      }
      setError(describeError(err, 'Save failed'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Log a sleep session</h1>
        <Link href="/dashboard" className="text-sm underline">
          Back
        </Link>
      </div>
      <form onSubmit={onSubmit} className="space-y-4 max-w-md">
        <label className="block">
          <span className="text-sm text-ink-muted">Went to bed</span>
          <input
            type="datetime-local"
            required
            value={started}
            onChange={(e) => setStarted(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm text-ink-muted">Woke up</span>
          <input
            type="datetime-local"
            required
            value={ended}
            onChange={(e) => setEnded(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-sm text-ink-muted">Quality (optional, 1-5)</span>
          <select
            value={quality}
            onChange={(e) => setQuality(e.target.value === '' ? '' : Number(e.target.value))}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          >
            <option value="">—</option>
            <option value={1}>1 · poor</option>
            <option value={2}>2</option>
            <option value={3}>3 · ok</option>
            <option value={4}>4</option>
            <option value={5}>5 · great</option>
          </select>
        </label>
        <label className="block">
          <span className="text-sm text-ink-muted">Notes (optional)</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={1000}
            className="mt-1 w-full rounded border border-slate-300 px-3 py-2"
          />
        </label>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="rounded bg-slate-900 text-white px-4 py-2 disabled:opacity-50"
        >
          {loading ? 'Saving…' : 'Save session'}
        </button>
      </form>
    </main>
  );
}
