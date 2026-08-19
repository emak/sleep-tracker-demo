'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { clearSession, getUser, hasToken } from '@/lib/auth';
import { describeError, isUnauthorized } from '@/lib/errors';

export default function SettingsPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hasToken()) {
      router.replace('/login');
      return;
    }
    setEmail(getUser()?.email ?? null);
  }, [router]);

  async function onExport() {
    setError(null);
    setBusy(true);
    try {
      const blob = await api.exportData();
      const url = URL.createObjectURL(blob);
      try {
        const a = document.createElement('a');
        a.href = url;
        a.download = `sleep-tracker-export-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      if (isUnauthorized(err)) {
        clearSession();
        router.replace('/login');
        return;
      }
      setError(describeError(err, 'Export failed'));
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!confirm('Permanently delete your account and all sleep data? This cannot be undone.')) return;
    if (!confirm('Are you absolutely sure?')) return;
    setError(null);
    setBusy(true);
    try {
      await api.deleteAccount();
      clearSession();
      router.replace('/register');
    } catch (err) {
      if (isUnauthorized(err)) {
        clearSession();
        router.replace('/login');
        return;
      }
      setError(describeError(err, 'Delete failed'));
      setBusy(false);
    }
  }

  return (
    <main>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <Link href="/dashboard" className="text-sm underline">
          Back
        </Link>
      </div>

      <section className="space-y-2 mb-8">
        <h2 className="font-medium">Account</h2>
        <p className="text-sm text-ink-muted">Signed in as {email ?? '…'}</p>
      </section>

      <section className="space-y-3 mb-8">
        <h2 className="font-medium">Export your data</h2>
        <p className="text-sm text-ink-muted">Download a JSON file of every sleep session you've logged.</p>
        <button
          onClick={onExport}
          disabled={busy}
          className="rounded border border-slate-300 px-4 py-2 disabled:opacity-50"
        >
          Download export
        </button>
      </section>

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <h2 className="font-medium text-red-700">Delete account</h2>
        <p className="text-sm text-ink-muted">
          Permanently delete your account and all sleep data. This cannot be undone.
        </p>
        <button
          onClick={onDelete}
          disabled={busy}
          className="rounded bg-red-600 text-white px-4 py-2 disabled:opacity-50"
        >
          Delete my account
        </button>
      </section>

      {error && <p className="text-red-600 text-sm mt-4">{error}</p>}
    </main>
  );
}
