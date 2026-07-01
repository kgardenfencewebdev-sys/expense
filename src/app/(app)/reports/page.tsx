'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { useCategories } from '@/components/CategoryProvider';
import { CostBreakdown } from '@/components/CostBreakdown';
import { MaterialBar } from '@/components/MaterialBar';
import { formatTHB } from '@/lib/money';
import { RANGE_OPTIONS } from '@/lib/range';

type Report = {
  rangeMonths: number;
  months: string[];
  categories: string[];
  matrix: Record<string, Record<string, number>>;
  catTotal: Record<string, number>;
  monthTotal: Record<string, number>;
  grand: number;
};

export default function ReportsPage() {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [report, setReport] = useState<Report | null>(null);
  const [range, setRange] = useState<number>(12);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (r: number) => {
    setLoading(true);
    const res = await fetch(`/api/reports/monthly?range=${r}`);
    const data = await res.json();
    if (data.ok) setReport(data.report);
    setLoading(false);
  }, []);

  useEffect(() => {
    load(range);
  }, [load, range]);

  const fmt = (n: number) => (n ? formatTHB(n, false) : '–');
  const pct = (n: number) => (report && report.grand ? `${((n / report.grand) * 100).toFixed(1)}%` : '0%');

  const rangeLabel = (n: number) =>
    n === 1 ? t.range1 : n === 6 ? t.range6 : t.range12;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.monthlyByCategory}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.monthlyHint}</p>
        </div>
        <div className="flex items-center gap-2">
          {/* time-range filter: 1 / 6 / 12 months */}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {RANGE_OPTIONS.map((n) => (
              <button
                key={n}
                onClick={() => setRange(n)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  range === n ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                {rangeLabel(n)}
              </button>
            ))}
          </div>
          <a href="/api/export" className="btn-ghost">⬇ {t.exportCsv}</a>
        </div>
      </div>

      {/* Key material spend — steel wire / galvanized wire / plating / rebar */}
      <MaterialBar range={range} />

      {/* 3-section cost breakdown — COGS first, honors the same range */}
      <CostBreakdown range={range} />

      <div className="card overflow-x-auto">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>
        ) : !report || report.categories.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.noData}</p>
        ) : (
          <table className="w-full min-w-[760px] border-collapse text-right text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left font-semibold">{t.category}</th>
                {report.months.map((m) => (
                  <th key={m} className="px-2 py-2 font-medium">{m.slice(2)}</th>
                ))}
                <th className="px-3 py-2 font-semibold text-slate-700">{t.total}</th>
                <th className="px-3 py-2 font-semibold text-slate-500">%</th>
              </tr>
            </thead>
            <tbody>
              {report.categories.map((cat) => (
                <tr key={cat} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 text-left font-medium text-slate-700">
                    <span className="mr-1">{categoryEmoji(cat)}</span>
                    {categoryLabel(cat, locale)}
                  </td>
                  {report.months.map((m) => (
                    <td key={m} className="px-2 py-2 text-slate-500">
                      {fmt(report.matrix[cat]?.[m] ?? 0)}
                    </td>
                  ))}
                  <td className="px-3 py-2 font-semibold text-slate-800">{fmt(report.catTotal[cat])}</td>
                  <td className="px-3 py-2 text-slate-400">{pct(report.catTotal[cat])}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <td className="sticky left-0 z-10 bg-slate-50 px-3 py-2 text-left">{t.total}</td>
                {report.months.map((m) => (
                  <td key={m} className="px-2 py-2">{fmt(report.monthTotal[m] ?? 0)}</td>
                ))}
                <td className="px-3 py-2 text-brand-700">{fmt(report.grand)}</td>
                <td className="px-3 py-2 text-slate-500">100%</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  );
}
