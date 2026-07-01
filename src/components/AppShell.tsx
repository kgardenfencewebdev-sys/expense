'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useI18n } from './LanguageProvider';
import { LangToggle } from './LangToggle';
import type { SessionUser } from '@/lib/auth';

export function AppShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const nav = [
    { href: '/dashboard', label: t.dashboard },
    { href: '/expenses', label: t.expenses },
    { href: '/stock', label: t.stock },
    { href: '/reports', label: t.reports },
    { href: '/rules', label: t.rules },
    { href: '/settings', label: t.settings },
  ];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link href="/dashboard" className="flex items-center gap-2 font-bold text-slate-800">
            <span className="text-xl">🧾</span>
            <span className="hidden sm:inline">{t.appName}</span>
          </Link>

          <nav className="ml-2 flex items-center gap-1">
            {nav.map((n) => {
              const active = pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <LangToggle />
            <div className="hidden text-right sm:block">
              <div className="text-sm font-medium text-slate-700">{user.name || user.email}</div>
            </div>
            <button onClick={logout} className="btn-ghost px-3 py-1.5 text-xs">
              {t.logout}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
