'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { clearSession, getUser, hasToken } from '@/lib/auth';
import { ErrorMessage } from '@/components/form';
import { PageHeader } from '@/components/page-header';
import { errorMessage } from '@/lib/errors';
import { useRequireAuth } from '@/lib/hooks';

export default function SettingsPage() {
  const router = useRequireAuth();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hasToken()) return;
    setEmail(getUser()?.email ?? null);
  }, []);

  async function onExport() {
    setError(null);
    setBusy(true);
    try {
      const blob = await api.exportData();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sleep-tracker-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(errorMessage(err, 'Export failed'));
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
      setError(errorMessage(err, 'Delete failed'));
      setBusy(false);
    }
  }

  return (
    <main>
      <PageHeader title="Settings" />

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

      <ErrorMessage error={error} className="mt-4" />
    </main>
  );
}
