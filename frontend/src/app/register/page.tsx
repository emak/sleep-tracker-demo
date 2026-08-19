'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { saveSession } from '@/lib/auth';
import { ErrorMessage, Field, FormInput, SubmitButton } from '@/components/form';
import { useSubmit } from '@/lib/hooks';

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { error, loading, onSubmit } = useSubmit(
    () => {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return api.register(email, password, tz);
    },
    (res) => {
      saveSession(res.token, res.user);
      router.replace('/dashboard');
    },
    'Registration failed',
  );

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-6">Create account</h1>
      <form onSubmit={onSubmit} className="space-y-4 max-w-sm">
        <Field label="Email">
          <FormInput
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password (min 8 chars)">
          <FormInput
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <ErrorMessage error={error} />
        <SubmitButton type="submit" disabled={loading}>
          {loading ? 'Creating…' : 'Create account'}
        </SubmitButton>
      </form>
      <p className="mt-6 text-sm text-ink-muted">
        Already have an account?{' '}
        <Link href="/login" className="text-slate-900 underline">
          Sign in
        </Link>
      </p>
    </main>
  );
}
