'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from './LanguageProvider';
import { formatTHB } from '@/lib/money';

type Material = { key: string; th: string; en: string; emoji: string; total: number; expenseTotal: number; stockTotal: number; count: number };
type Line = { date: string; label: string; note: string; amount: number; source: 'expense' | 'stock' };

export function MaterialBar({ range }: { range: number }) {
  const { t, locale } = useI18n();
  const [materials, setMaterials] = useState<Material[] | null>(null);
  const [open, setOpen] = useState<Material | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/reports/materials?range=${range}`);
    const d = await res.json();
    if (d.ok) setMaterials(d.materials);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  async function openMaterial(m: Material) {
    setOpen(m);
    setLines(null);
    const res = await fetch(`/api/reports/materials?range=${range}&material=${m.key}`);
    const d = await res.json();
    if (d.ok && d.materials[0]) setLines(d.materials[0].lines ?? []);
  }

  if (!materials) return null;
  const name = (m: Material) => (locale === 'en' ? m.en : m.th);

  return (
    <div>
      <div className="mb-3">
        <h2 className="text-lg font-bold text-slate-800">{t.materialSpend}</h2>
        <p className="text-sm text-slate-500">{t.materialSpendHint}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {materials.map((m) => (
          <button
            key={m.key}
            onClick={() => openMaterial(m)}
            className="card group p-4 text-left transition hover:border-brand-300 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">{m.emoji} {name(m)}</span>
              <span className="text-xs text-slate-300 transition group-hover:text-brand-400">↗</span>
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900">{formatTHB(m.total, false)}</div>
            <div className="mt-1 flex flex-wrap gap-1 text-[10px]">
              {m.expenseTotal > 0 && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-700">{t.fromExpense} {formatTHB(m.expenseTotal, false)}</span>}
              {m.stockTotal > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-700">{t.fromStock} {formatTHB(m.stockTotal, false)}</span>}
              {m.total === 0 && <span className="text-slate-300">{t.noData}</span>}
            </div>
          </button>
        ))}
      </div>

      {/* drill-down */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={() => setOpen(null)}>
          <div className="card flex max-h-[88vh] w-full max-w-lg flex-col rounded-b-none p-0 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-lg font-bold text-slate-800">{open.emoji} {name(open)}</h2>
              <button onClick={() => setOpen(null)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3 text-center">
              <div>
                <div className="text-[11px] text-slate-400">{t.total}</div>
                <div className="text-sm font-bold text-brand-600">{formatTHB(open.total, false)}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{t.txnCount}</div>
                <div className="text-sm font-bold text-slate-800">{open.count}</div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {lines === null ? (
                <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>
              ) : lines.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">{t.noData}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {lines.map((l, i) => (
                    <li key={i} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <span className="w-20 shrink-0 text-xs text-slate-400">
                        {new Date(l.date).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-slate-700">{l.label}</div>
                        {l.note && <div className="truncate text-xs text-slate-400">{l.note}</div>}
                      </div>
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${l.source === 'stock' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}`}>
                        {l.source === 'stock' ? t.fromStock : t.fromExpense}
                      </span>
                      <span className="shrink-0 font-semibold text-slate-800">{formatTHB(l.amount, false)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
