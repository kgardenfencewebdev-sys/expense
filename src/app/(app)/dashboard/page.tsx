'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { ExpenseModal } from '@/components/ExpenseModal';
import { SyncPanel } from '@/components/SyncPanel';
import { ExpenseListModal } from '@/components/ExpenseListModal';
import { ExpenseDetailModal, type ExpenseDetail } from '@/components/ExpenseDetailModal';
import { VendorDetailModal } from '@/components/VendorDetailModal';
import { useCategories } from '@/components/CategoryProvider';
import { formatTHB } from '@/lib/money';
import dynamic from 'next/dynamic';

// Recharts is heavy — load it only after first paint so the dashboard opens fast.
const chartSkeleton = () => <div className="h-[240px] animate-pulse rounded-lg bg-slate-50" />;
const CategoryPie = dynamic(() => import('@/components/Charts').then((m) => m.CategoryPie), { ssr: false, loading: chartSkeleton });
const MonthBar = dynamic(() => import('@/components/Charts').then((m) => m.MonthBar), { ssr: false, loading: chartSkeleton });

type Summary = {
  totalMonth: number;
  totalYear: number;
  count: number;
  avg: number;
  byCategory: { category: string; total: number }[];
  byMonth: { month: string; total: number }[];
  recent: { id: string; vendor: string; category: string; amount: number; date: string }[];
};

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [drill, setDrill] = useState<{ title: string; query: string } | null>(null);
  const [detail, setDetail] = useState<ExpenseDetail | null>(null);
  const [vendor, setVendor] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/summary');
    const data = await res.json();
    if (data.ok) setSummary(data.summary);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const yr = String(now.getFullYear());
  const cards = [
    { label: t.totalThisMonth, value: formatTHB(summary?.totalMonth ?? 0), accent: 'text-brand-600', query: `month=${ym}` },
    { label: t.totalThisYear, value: formatTHB(summary?.totalYear ?? 0), accent: 'text-slate-800', query: `year=${yr}` },
    { label: t.txnCount, value: String(summary?.count ?? 0), accent: 'text-slate-800', query: `year=${yr}` },
    { label: t.avgPerTxn, value: formatTHB(summary?.avg ?? 0), accent: 'text-slate-800', query: `year=${yr}` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">{t.dashboard}</h1>
        <div className="flex gap-2">
          <a href="/api/export" className="btn-ghost">⬇ {t.exportCsv}</a>
          <button onClick={() => setModal(true)} className="btn-primary">+ {t.scanBill}</button>
        </div>
      </div>

      {/* Collect new data — incremental session (last collected → now) */}
      <SyncPanel onSynced={load} />

      {/* KPI cards — click to see the transactions behind each number */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.label}
            onClick={() => setDrill({ title: c.label, query: c.query })}
            className="card group p-4 text-left transition hover:border-brand-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">{c.label}</span>
              <span className="text-xs text-slate-300 transition group-hover:text-brand-400">↗</span>
            </div>
            <div className={`mt-1 text-xl font-bold ${c.accent}`}>{loading ? '…' : c.value}</div>
          </button>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">{t.byCategory}</h2>
          {summary && summary.byCategory.length ? (
            <CategoryPie
              data={summary.byCategory}
              onSlice={(cat) => setDrill({ title: `${categoryEmoji(cat)} ${categoryLabel(cat, locale)}`, query: `category=${cat}&year=${yr}` })}
            />
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">{t.noData}</p>
          )}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">{t.byMonth}</h2>
          {summary ? <MonthBar data={summary.byMonth} /> : <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>}
        </div>
      </div>

      {/* Recent */}
      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-600">{t.recent}</h2>
        {summary && summary.recent.length ? (
          <ul className="divide-y divide-slate-100">
            {summary.recent.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => setDetail(e as ExpenseDetail)}
                  className="flex w-full items-center gap-3 py-2.5 text-left transition hover:bg-slate-50"
                >
                  <span className="text-lg">{categoryEmoji(e.category)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-700">{e.vendor}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(e.date).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH')} ·{' '}
                      {categoryLabel(e.category, locale)}
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-slate-800">{formatTHB(e.amount)}</div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-slate-400">{t.noData}</p>
        )}
      </div>

      <ExpenseModal open={modal} onClose={() => setModal(false)} onSaved={load} />
      <ExpenseListModal
        open={!!drill}
        title={drill?.title ?? ''}
        query={drill?.query ?? ''}
        onClose={() => setDrill(null)}
      />
      <ExpenseDetailModal
        expense={detail}
        onClose={() => setDetail(null)}
        onViewVendor={(v) => { setDetail(null); setVendor(v); }}
      />
      <VendorDetailModal vendor={vendor} onClose={() => setVendor(null)} />
    </div>
  );
}
