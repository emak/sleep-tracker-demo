'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { ErrorMessage, Field, FormInput, FormSelect, FormTextarea, SubmitButton } from '@/components/form';
import { PageHeader } from '@/components/page-header';
import { useRequireAuth, useSubmit } from '@/lib/hooks';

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
  const router = useRequireAuth();
  const [started, setStarted] = useState(defaultStart());
  const [ended, setEnded] = useState(defaultEnd());
  const [quality, setQuality] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const { error, loading, onSubmit } = useSubmit(
    () =>
      api.createSession({
        started_at: new Date(started).toISOString(),
        ended_at: new Date(ended).toISOString(),
        quality_rating: quality === '' ? undefined : Number(quality),
        notes: notes.trim() || undefined,
      }),
    () => {
      router.replace('/dashboard');
    },
    'Save failed',
  );

  return (
    <main>
      <PageHeader title="Log a sleep session" />
      <form onSubmit={onSubmit} className="space-y-4 max-w-md">
        <Field label="Went to bed">
          <FormInput
            type="datetime-local"
            required
            value={started}
            onChange={(e) => setStarted(e.target.value)}
          />
        </Field>
        <Field label="Woke up">
          <FormInput
            type="datetime-local"
            required
            value={ended}
            onChange={(e) => setEnded(e.target.value)}
          />
        </Field>
        <Field label="Quality (optional, 1-5)">
          <FormSelect
            value={quality}
            onChange={(e) => setQuality(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">—</option>
            <option value={1}>1 · poor</option>
            <option value={2}>2</option>
            <option value={3}>3 · ok</option>
            <option value={4}>4</option>
            <option value={5}>5 · great</option>
          </FormSelect>
        </Field>
        <Field label="Notes (optional)">
          <FormTextarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            maxLength={1000}
          />
        </Field>
        <ErrorMessage error={error} />
        <SubmitButton type="submit" disabled={loading}>
          {loading ? 'Saving…' : 'Save session'}
        </SubmitButton>
      </form>
    </main>
  );
}
