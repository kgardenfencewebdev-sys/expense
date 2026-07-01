'use client';

import { useEffect, useState } from 'react';
import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';
import { formatTHB } from '@/lib/money';

type Row = { id: string; date: string; vendor: string; category: string; amount: number; note: string | null };

/** Read-only drill-down: the transactions behind a dashboard KPI card. */
export function ExpenseListModal({
  open,
  title,
  query,
  onClose,
}: {
  open: boolean;
  title: string;
  query: string; // querystring for /api/expenses, e.g. "month=2026-06" or "year=2026"
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch(`/api/expenses?${query}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setRows(d.expenses);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [open, query]);

  if (!open) return null;

  const total = rows.reduce((s, e) => s + e.amount, 0);
  const count = rows.length;
  const avg = count ? total / count : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="card flex max-h-[88vh] w-full max-w-lg flex-col rounded-b-none p-0 sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-800">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>

        {/* summary strip */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 text-center">
          <div>
            <div className="text-[11px] text-slate-400">{t.txnCount}</div>
            <div className="text-sm font-bold text-slate-800">{count}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">{t.total}</div>
            <div className="text-sm font-bold text-brand-600">{formatTHB(total, false)}</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">{t.avgPerTxn}</div>
            <div className="text-sm font-bold text-slate-800">{formatTHB(avg, false)}</div>
          </div>
        </div>

        {/* list */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">{t.noData}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {rows.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="text-lg">{categoryEmoji(e.category)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-700">{e.vendor}</div>
                    <div className="truncate text-xs text-slate-400">
                      {new Date(e.date).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH')} · {categoryLabel(e.category, locale)}
                    </div>
                  </div>
                  <div className="shrink-0 text-sm font-semibold text-slate-800">{formatTHB(e.amount)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* footer */}
        <div className="border-t border-slate-100 px-5 py-3 text-right">
          <a href={`/expenses`} className="text-sm font-semibold text-brand-600 hover:underline">
            {t.expenses} →
          </a>
        </div>
      </div>
    </div>
  );
}
