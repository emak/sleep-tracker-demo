'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { saveSession } from '@/lib/auth';
import { ErrorMessage, Field, FormInput, SubmitButton } from '@/components/form';
import { useSubmit } from '@/lib/hooks';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { error, loading, onSubmit } = useSubmit(
    () => api.login(email, password),
    (res) => {
      saveSession(res.token, res.user);
      router.replace('/dashboard');
    },
    'Login failed',
  );

  return (
    <main>
      <h1 className="text-2xl font-semibold mb-6">Sign in</h1>
      <form onSubmit={onSubmit} className="space-y-4 max-w-sm">
        <Field label="Email">
          <FormInput
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password">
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
          {loading ? 'Signing in…' : 'Sign in'}
        </SubmitButton>
      </form>
      <p className="mt-6 text-sm text-ink-muted">
        No account?{' '}
        <Link href="/register" className="text-slate-900 underline">
          Register
        </Link>
      </p>
    </main>
  );
}
