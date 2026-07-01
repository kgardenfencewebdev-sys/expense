'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';
import { VendorDetailModal } from './VendorDetailModal';
import { formatTHB } from '@/lib/money';
import type { Section } from '@/lib/cost-sections';

type SectionData = {
  key: Section;
  total: number;
  share: number;
  categories: { category: string; amount: number }[];
  topVendors: { vendor: string; amount: number }[];
};
type Resp = { ok: boolean; year: number | null; years: number[]; grand: number; sections: SectionData[] };

const TONE: Record<Section, { ring: string; bar: string; chip: string }> = {
  cogs: { ring: 'border-amber-300', bar: 'bg-amber-500', chip: 'bg-amber-100 text-amber-800' },
  opex: { ring: 'border-sky-300', bar: 'bg-sky-500', chip: 'bg-sky-100 text-sky-800' },
  capfin: { ring: 'border-violet-300', bar: 'bg-violet-500', chip: 'bg-violet-100 text-violet-800' },
};

export function CostBreakdown({ range }: { range: number }) {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [data, setData] = useState<Resp | null>(null);
  const [vendor, setVendor] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/reports/sections?range=${range}`);
    const d = await res.json();
    if (d.ok) setData(d);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data || !data.grand) return null;

  const sectionName: Record<Section, string> = { cogs: t.secCogs, opex: t.secOpex, capfin: t.secCapFin };
  const sectionEmoji: Record<Section, string> = { cogs: '🏭', opex: '🧾', capfin: '🏦' };

  return (
    <div>
      <div className="mb-3">
        <h2 className="text-lg font-bold text-slate-800">{t.costBreakdown}</h2>
        <p className="text-sm text-slate-500">{t.costBreakdownHint}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {data.sections.map((s, idx) => {
          const tone = TONE[s.key];
          return (
            <div key={s.key} className={`card border-t-4 p-4 ${tone.ring}`}>
              <div className="flex items-baseline justify-between">
                <h3 className="font-semibold text-slate-700">
                  {sectionEmoji[s.key]} {sectionName[s.key]}
                  {idx === 0 && <span className="ml-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">#1</span>}
                </h3>
                <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone.chip}`}>
                  {(s.share * 100).toFixed(0)}% {t.ofGrand}
                </span>
              </div>
              <p className="mt-1 text-2xl font-bold text-slate-900">{formatTHB(s.total)}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full ${tone.bar}`} style={{ width: `${Math.max(2, s.share * 100)}%` }} />
              </div>

              {/* category split */}
              <ul className="mt-3 space-y-1">
                {s.categories.map((c) => (
                  <li key={c.category} className="flex items-center justify-between text-xs">
                    <span className="truncate text-slate-600">
                      {categoryEmoji(c.category)} {categoryLabel(c.category, locale)}
                    </span>
                    <span className="ml-2 shrink-0 font-medium text-slate-700">{formatTHB(c.amount, false)}</span>
                  </li>
                ))}
              </ul>

              {/* who you pay the most */}
              {s.topVendors.length > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-2">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{t.topVendors}</p>
                  <ul className="space-y-1">
                    {s.topVendors.slice(0, 5).map((v) => (
                      <li key={v.vendor}>
                        <button
                          onClick={() => setVendor(v.vendor)}
                          className="flex w-full items-center justify-between gap-2 rounded px-1 py-0.5 text-left text-xs transition hover:bg-slate-50"
                        >
                          <span className="truncate text-slate-600 hover:text-brand-600 hover:underline">{v.vendor}</span>
                          <span className="shrink-0 font-medium text-slate-800">{formatTHB(v.amount, false)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <VendorDetailModal vendor={vendor} onClose={() => setVendor(null)} />
    </div>
  );
}
