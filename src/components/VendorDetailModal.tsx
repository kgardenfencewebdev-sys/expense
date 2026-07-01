'use client';

import { useEffect, useState } from 'react';
import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';
import { formatTHB } from '@/lib/money';

type Item = { note: string; total: number; count: number };
type Hist = { id: string; date: string; category: string; amount: number; vatAmount: number; note: string | null };
type Data = {
  vendor: string;
  total: number;
  vat: number;
  count: number;
  firstDate: string | null;
  lastDate: string | null;
  items: Item[];
  categories: { category: string; total: number }[];
  history: Hist[];
};

export function VendorDetailModal({ vendor, onClose }: { vendor: string | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!vendor) return;
    setLoading(true);
    setData(null);
    fetch(`/api/vendor?vendor=${encodeURIComponent(vendor)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [vendor]);

  if (!vendor) return null;
  const d = (l: string | null) => (l ? new Date(l).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH') : '–');

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="card flex max-h-[90vh] w-full max-w-xl flex-col rounded-b-none p-0 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{t.vendorDetail}</p>
            <h2 className="truncate text-lg font-bold text-slate-800">{vendor}</h2>
          </div>
          <button onClick={onClose} className="shrink-0 text-slate-400 hover:text-slate-700">✕</button>
        </div>

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-400">{t.loading}</p>
        ) : !data ? (
          <p className="py-12 text-center text-sm text-slate-400">{t.noData}</p>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {/* summary strip */}
            <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 text-center">
              <div>
                <div className="text-[11px] text-slate-400">{t.total}</div>
                <div className="text-sm font-bold text-brand-600">{formatTHB(data.total, false)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.txnCount}</div>
                <div className="text-sm font-bold text-slate-800">{data.count}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.dateRange}</div>
                <div className="text-xs font-semibold text-slate-700">{d(data.firstDate)} – {d(data.lastDate)}</div>
              </div>
            </div>

            {/* category chips */}
            {data.categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-5 pt-3">
                {data.categories.map((c) => (
                  <span key={c.category} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                    {categoryEmoji(c.category)} {categoryLabel(c.category, locale)} · {formatTHB(c.total, false)}
                  </span>
                ))}
              </div>
            )}

            {/* items bought */}
            <div className="px-5 pt-4">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t.itemsBought}</p>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                {data.items.map((it, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-700">{it.note}</span>
                    <span className="shrink-0 text-xs text-slate-400">{it.count} {t.times}</span>
                    <span className="shrink-0 font-semibold text-slate-800">{formatTHB(it.total, false)}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* payment history */}
            <div className="px-5 py-4">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{t.paymentHistory}</p>
              <ul className="divide-y divide-slate-100">
                {data.history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-20 shrink-0 text-xs text-slate-400">{d(h.date)}</span>
                    <span className="min-w-0 flex-1 truncate text-slate-600">
                      {categoryEmoji(h.category)} {h.note || categoryLabel(h.category, locale)}
                    </span>
                    <span className="shrink-0 font-semibold text-slate-800">{formatTHB(h.amount, false)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
