'use client';

import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';
import { formatTHB } from '@/lib/money';

export type ExpenseDetail = {
  id: string;
  date: string;
  vendor: string;
  category: string;
  amount: number;
  vatAmount?: number;
  taxType?: string;
  note?: string | null;
  source?: string;
};

/** Read-only detail of one expense: what it is, what product, plus a jump to the vendor. */
export function ExpenseDetailModal({
  expense,
  onClose,
  onViewVendor,
}: {
  expense: ExpenseDetail | null;
  onClose: () => void;
  onViewVendor?: (vendor: string) => void;
}) {
  const { t, locale } = useI18n();
  const { label: categoryLabel, emoji: categoryEmoji } = useCategories();
  if (!expense) return null;

  const rows: [string, string][] = [
    [t.date, new Date(expense.date).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH')],
    [t.vendor, expense.vendor],
    [t.category, `${categoryEmoji(expense.category)} ${categoryLabel(expense.category, locale)}`],
    [t.itemDesc, expense.note?.trim() || '—'],
    [t.amount, formatTHB(expense.amount)],
    [t.vat, expense.vatAmount ? formatTHB(expense.vatAmount) : '–'],
    [t.taxType, expense.taxType === 'vat7' ? 'VAT 7%' : expense.taxType === 'wht3' ? 'WHT 3%' : t.none],
    [t.source, expense.source === 'scan' ? '📷 scan' : expense.source?.startsWith('sync') ? '🔄 sync' : 'manual'],
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="card w-full max-w-md rounded-b-none p-0 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-800">{t.expenseDetail}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>

        <dl className="divide-y divide-slate-100 px-5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-sm">
              <dt className="shrink-0 text-slate-400">{k}</dt>
              <dd className="text-right font-medium text-slate-700">{v}</dd>
            </div>
          ))}
        </dl>

        {onViewVendor && (
          <div className="border-t border-slate-100 px-5 py-3 text-right">
            <button
              onClick={() => onViewVendor(expense.vendor)}
              className="text-sm font-semibold text-brand-600 hover:underline"
            >
              {t.viewVendorPayments} →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
