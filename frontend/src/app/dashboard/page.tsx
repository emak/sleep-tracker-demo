'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api, type DailySummary, type SleepSession } from '@/lib/api';
import { clearSession, hasToken } from '@/lib/auth';
import { describeError, isUnauthorized } from '@/lib/errors';

function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${h}h ${m}m`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<DailySummary[]>([]);
  const [sessions, setSessions] = useState<SleepSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasToken()) {
      router.replace('/login');
      return;
    }
    Promise.all([api.summary(14), api.listSessions()])
      .then(([s, l]) => {
        setSummary(s.summary);
        setSessions(l.sessions);
      })
      .catch((err) => {
        if (isUnauthorized(err)) {
          clearSession();
          router.replace('/login');
          return;
        }
        setError(describeError(err, 'Failed to load data'));
      })
      .finally(() => setLoading(false));
  }, [router]);

  async function onDelete(id: string) {
    if (!confirm('Delete this session?')) return;
    try {
      await api.deleteSession(id);
    } catch (err) {
      if (isUnauthorized(err)) {
        clearSession();
        router.replace('/login');
        return;
      }
      setError(describeError(err, 'Delete failed'));
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));

    // The delete succeeded; a failed chart refresh must not be reported as a
    // failed delete.
    try {
      const refreshed = await api.summary(14);
      setSummary(refreshed.summary);
    } catch (err) {
      setError(describeError(err, 'Session deleted, but the chart could not be refreshed'));
    }
  }

  function signOut() {
    clearSession();
    router.replace('/login');
  }

  if (loading) return <p className="text-ink-muted">Loading…</p>;
  if (error && summary.length === 0 && sessions.length === 0) {
    return <p className="text-red-600">{error}</p>;
  }

  const chartData = summary.map((d) => ({
    date: d.date.slice(5),
    hours: +(d.total_minutes / 60).toFixed(2),
    quality: d.avg_quality,
  }));

  return (
    <main className="space-y-8">
      {error && <p className="text-red-600 text-sm">{error}</p>}

      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <nav className="flex gap-3 text-sm">
          <Link href="/new" className="rounded bg-slate-900 text-white px-3 py-1.5">
            Log sleep
          </Link>
          <Link href="/settings" className="rounded border border-slate-300 px-3 py-1.5">
            Settings
          </Link>
          <button onClick={signOut} className="rounded border border-slate-300 px-3 py-1.5">
            Sign out
          </button>
        </nav>
      </header>

      <section>
        <h2 className="text-lg font-medium mb-3">Last 14 days</h2>
        <div className="h-64 w-full bg-white rounded border border-slate-200 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" fontSize={12} stroke="#475569" />
              <YAxis
                yAxisId="hours"
                fontSize={12}
                stroke="#475569"
                label={{ value: 'hours', angle: -90, position: 'insideLeft', style: { fill: '#475569' } }}
              />
              <YAxis
                yAxisId="quality"
                orientation="right"
                domain={[0, 5]}
                ticks={[0, 1, 2, 3, 4, 5]}
                fontSize={12}
                stroke="#475569"
                label={{ value: 'quality', angle: 90, position: 'insideRight', style: { fill: '#475569' } }}
              />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="hours" dataKey="hours" fill="#0f172a" name="Hours" />
              <Line
                yAxisId="quality"
                dataKey="quality"
                stroke="#0ea5e9"
                strokeWidth={2}
                dot={{ r: 3, fill: '#0ea5e9' }}
                name="Quality"
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-medium mb-3">Recent sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-ink-muted text-sm">
            No sessions yet —{' '}
            <Link href="/new" className="underline">
              log your first one
            </Link>
            .
          </p>
        ) : (
          <ul className="divide-y divide-slate-200 rounded border border-slate-200 bg-white">
            {sessions.slice(0, 20).map((s) => {
              const start = new Date(s.started_at);
              const end = new Date(s.ended_at);
              const minutes = (end.getTime() - start.getTime()) / 60000;
              return (
                <li key={s.id} className="flex items-center justify-between p-3 text-sm">
                  <div>
                    <div className="font-medium">{start.toLocaleString()}</div>
                    <div className="text-ink-muted">
                      {formatHours(minutes)}
                      {s.quality_rating != null ? ` · quality ${s.quality_rating}/5` : ''}
                      {s.notes ? ` · ${s.notes}` : ''}
                    </div>
                  </div>
                  <button
                    onClick={() => onDelete(s.id)}
                    className="text-red-600 text-xs underline"
                    aria-label={`Delete session from ${start.toLocaleDateString()}`}
                  >
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
