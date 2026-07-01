'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { formatTHB } from '@/lib/money';

type Item = {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  quantity: number;
  unitCost: number;
  purchaseDate: string;
};

type Mode = 'month' | 'year' | 'yearSummary';

const today = new Date();
const thisMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

export default function StockPurchasesPage() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState<Item[]>([]);
  const [years, setYears] = useState<number[]>([today.getFullYear()]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(thisMonth);
  const [year, setYear] = useState(today.getFullYear());

  const fetchMode = mode === 'month' ? 'month' : 'year';
  const period = mode === 'month' ? month : String(year);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await fetch(`/api/stock?mode=${fetchMode}&period=${period}`).then((r) => r.json());
    if (d.ok) {
      setItems(d.items);
      if (d.years?.length) setYears(d.years);
    }
    setLoading(false);
  }, [fetchMode, period]);

  useEffect(() => {
    load();
  }, [load]);

  async function patch(id: string, body: Record<string, unknown>) {
    await fetch(`/api/stock/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    load();
  }

  async function remove(id: string) {
    if (!confirm(t.confirmDelete)) return;
    await fetch(`/api/stock/${id}`, { method: 'DELETE' });
    load();
  }

  const grand = items.reduce((s, it) => s + it.quantity * it.unitCost, 0);

  // by item (used by รายเดือน and รายปีสรุป)
  const summary = useMemo(() => {
    const map: Record<string, { total: number; qty: number }> = {};
    for (const it of items) {
      const tot = it.quantity * it.unitCost;
      map[it.name] ??= { total: 0, qty: 0 };
      map[it.name].total += tot;
      map[it.name].qty += it.quantity;
    }
    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [items]);

  // pivot item × month 1-12 (used by รายปี)
  const pivot = useMemo(() => {
    const map: Record<string, { months: number[]; total: number }> = {};
    const monthTotals = Array(12).fill(0);
    for (const it of items) {
      const mi = new Date(it.purchaseDate).getMonth();
      const tot = it.quantity * it.unitCost;
      map[it.name] ??= { months: Array(12).fill(0), total: 0 };
      map[it.name].months[mi] += tot;
      map[it.name].total += tot;
      monthTotals[mi] += tot;
    }
    const rows = Object.entries(map)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
    return { rows, monthTotals };
  }, [items]);

  const share = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : '0%');
  const cell = (n: number) => (n ? formatTHB(n, false) : '–');
  const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

  const tabs: { key: Mode; label: string }[] = [
    { key: 'month', label: t.monthlyView },
    { key: 'year', label: t.yearlyView },
    { key: 'yearSummary', label: t.yearlySummary },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.stock}</h1>
          <p className="mt-1 text-sm text-slate-500">🏭 {t.stockHint}</p>
        </div>
        <a href="/api/stock/export" className="btn-ghost">⬇ {t.exportCsv}</a>
      </div>

      {/* period controls */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 text-sm font-semibold">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setMode(tab.key)}
              className={mode === tab.key ? 'bg-brand-500 px-3 py-1.5 text-white' : 'bg-white px-3 py-1.5 text-slate-600'}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {mode === 'month' ? (
          <input type="month" className="input max-w-[180px]" value={month} onChange={(e) => setMonth(e.target.value)} />
        ) : (
          <select className="input max-w-[140px]" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => (
              <option key={y} value={y}>
                {locale === 'th' ? y + 543 : y}
              </option>
            ))}
          </select>
        )}
        <div className="ml-auto text-sm text-slate-500">
          {t.totalPurchases}: <span className="font-semibold text-brand-700">{formatTHB(grand)}</span>
        </div>
      </div>

      {loading ? (
        <div className="card py-10 text-center text-sm text-slate-400">{t.loading}</div>
      ) : items.length === 0 ? (
        <div className="card py-10 text-center text-sm text-slate-400">{t.noData}</div>
      ) : mode === 'year' ? (
        /* รายปี — pivot: items as rows, months 1-12 as columns */
        <div className="card overflow-x-auto">
          <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600">
            📊 {t.purchaseSummary} · {locale === 'th' ? year + 543 : year}
          </div>
          <table className="w-full min-w-[820px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-semibold">{t.itemName}</th>
                {MONTHS.map((m) => (
                  <th key={m} className="px-2 py-2 font-medium">{m}</th>
                ))}
                <th className="px-3 py-2 font-semibold text-slate-700">{t.total}</th>
              </tr>
            </thead>
            <tbody>
              {pivot.rows.map((r) => (
                <tr key={r.name} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium text-slate-700">{r.name}</td>
                  {r.months.map((v, i) => (
                    <td key={i} className="px-2 py-2 text-slate-500">{cell(v)}</td>
                  ))}
                  <td className="px-3 py-2 font-semibold text-slate-800">{cell(r.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <td className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left">{t.totalPurchases}</td>
                {pivot.monthTotals.map((v, i) => (
                  <td key={i} className="px-2 py-2">{cell(v)}</td>
                ))}
                <td className="px-3 py-2 text-brand-700">{cell(grand)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        /* รายเดือน + รายปีสรุป — by item, share of period total */
        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600">
            📊 {t.purchaseSummary}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-4 py-2 text-left">{t.itemName}</th>
                <th className="px-3 py-2 text-right">{t.quantity}</th>
                <th className="px-3 py-2 text-right">{t.totalCost}</th>
                <th className="px-4 py-2 text-right">{t.shareOfPurchases}</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((r) => (
                <tr key={r.name} className="border-t border-slate-50">
                  <td className="px-4 py-2 font-medium text-slate-700">{r.name}</td>
                  <td className="px-3 py-2 text-right text-slate-500">{r.qty.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right font-semibold text-slate-800">{formatTHB(r.total, false)}</td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <span className="hidden h-1.5 w-16 overflow-hidden rounded bg-slate-100 sm:block">
                        <span className="block h-full bg-brand-400" style={{ width: share(r.total, grand) }} />
                      </span>
                      <span className="w-12 font-medium text-brand-700">{share(r.total, grand)}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <td className="px-4 py-2">{t.totalPurchases}</td>
                <td></td>
                <td className="px-3 py-2 text-right text-brand-700">{formatTHB(grand, false)}</td>
                <td className="px-4 py-2 text-right">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Purchase records */}
      <div className="card overflow-x-auto">
        <div className="border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-600">
          🧾 {t.purchaseRecords} ({items.length})
        </div>
        <div className="hidden grid-cols-12 gap-2 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500 sm:grid">
          <div className="col-span-2">{t.purchaseDate}</div>
          <div className="col-span-4">{t.itemName}</div>
          <div className="col-span-2 text-right">{t.quantity}</div>
          <div className="col-span-2 text-right">{t.unitCost}</div>
          <div className="col-span-2 text-right">{t.totalCost}</div>
        </div>
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">{t.loading}</p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">{t.noData}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.id} className="group grid grid-cols-12 items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50">
                <div className="col-span-5 text-xs text-slate-500 sm:col-span-2">
                  <input
                    type="date"
                    defaultValue={it.purchaseDate.slice(0, 10)}
                    onBlur={(e) => e.target.value !== it.purchaseDate.slice(0, 10) && patch(it.id, { purchaseDate: e.target.value })}
                    className="rounded border border-transparent px-1 py-0.5 hover:border-slate-200 focus:border-brand-400"
                  />
                </div>
                <div className="col-span-7 font-medium text-slate-700 sm:col-span-4">
                  <input
                    defaultValue={it.name}
                    onBlur={(e) => e.target.value !== it.name && patch(it.id, { name: e.target.value })}
                    className="w-full rounded border border-transparent px-1 py-0.5 hover:border-slate-200 focus:border-brand-400"
                  />
                  {it.sku && <span className="ml-1 text-xs text-slate-400">{it.sku}</span>}
                </div>
                <div className="col-span-4 text-right sm:col-span-2">
                  <input
                    type="number"
                    step="any"
                    defaultValue={it.quantity}
                    onBlur={(e) => Number(e.target.value) !== it.quantity && patch(it.id, { quantity: Number(e.target.value) })}
                    className="w-16 rounded border border-transparent px-1 py-0.5 text-right hover:border-slate-200 focus:border-brand-400"
                  />
                  <span className="ml-1 text-xs text-slate-400">{it.unit}</span>
                </div>
                <div className="col-span-4 text-right sm:col-span-2">
                  <input
                    type="number"
                    step="0.01"
                    defaultValue={it.unitCost}
                    onBlur={(e) => Number(e.target.value) !== it.unitCost && patch(it.id, { unitCost: Number(e.target.value) })}
                    className="w-20 rounded border border-transparent px-1 py-0.5 text-right hover:border-slate-200 focus:border-brand-400"
                  />
                </div>
                <div className="col-span-4 text-right font-semibold text-slate-800 sm:col-span-2">
                  {formatTHB(it.quantity * it.unitCost, false)}
                  <button
                    onClick={() => remove(it.id)}
                    className="ml-2 text-slate-300 opacity-0 transition group-hover:opacity-100 hover:text-red-500"
                  >
                    🗑️
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
