'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useI18n } from './LanguageProvider';
import { LangToggle } from './LangToggle';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        // trim to avoid autofill/mobile-keyboard whitespace causing false 401s
        body: JSON.stringify({ email: email.trim(), password: password.trim(), name, locale }),
      });
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || 'Something went wrong');
        setLoading(false);
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Network error');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md p-8">
        <div className="mb-6 flex items-start justify-between">
          <div>
            <div className="text-2xl">🧾</div>
            <h1 className="mt-2 text-xl font-bold text-slate-800">{t.appName}</h1>
            <p className="text-sm text-slate-500">{t.tagline}</p>
          </div>
          <LangToggle />
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="label">{t.name}</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          )}
          <div>
            <label className="label">{t.email}</label>
            <input
              type="email"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label">{t.password}</label>
            <input
              type="password"
              required
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

          <button type="submit" disabled={loading} className="btn-primary w-full">
            {loading ? '…' : mode === 'login' ? t.login : t.register}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-500">
          {mode === 'login' ? t.noAccount : t.haveAccount}{' '}
          <Link
            href={mode === 'login' ? '/register' : '/login'}
            className="font-semibold text-brand-600 hover:underline"
          >
            {mode === 'login' ? t.register : t.login}
          </Link>
        </p>
      </div>
    </div>
  );
}
