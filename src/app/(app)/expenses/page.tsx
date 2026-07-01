'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { ExpenseModal, type ExpenseInput } from '@/components/ExpenseModal';
import { ExpenseDetailModal, type ExpenseDetail } from '@/components/ExpenseDetailModal';
import { VendorDetailModal } from '@/components/VendorDetailModal';
import { useCategories } from '@/components/CategoryProvider';
import { formatTHB } from '@/lib/money';

type Expense = {
  id: string;
  date: string;
  vendor: string;
  category: string;
  amount: number;
  vatAmount: number;
  taxType: string;
  note: string | null;
  source: string;
};

type IssueType = 'uncategorized' | 'rule_conflict';
type Issue = { types: IssueType[]; suggested: string | null; rulePattern?: string };

export default function ExpensesPage() {
  const { t, locale } = useI18n();
  const { categories: CATEGORIES, label: categoryLabel, emoji: categoryEmoji } = useCategories();
  const [rows, setRows] = useState<Expense[]>([]);
  const [issues, setIssues] = useState<Record<string, Issue>>({});
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [q, setQ] = useState('');
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<ExpenseInput | null>(null);
  const [scanMode, setScanMode] = useState<'camera' | 'upload' | null>(null);
  const [importMsg, setImportMsg] = useState('');
  const [detail, setDetail] = useState<ExpenseDetail | null>(null);
  const [vendorView, setVendorView] = useState<string | null>(null);
  // per-row AI suggestion held pending approval
  const [aiRow, setAiRow] = useState<{ id: string; category: string; reason: string } | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category !== 'all') params.set('category', category);
    if (q) params.set('q', q);
    const [exRes, rvRes] = await Promise.all([
      fetch(`/api/expenses?${params}`),
      fetch('/api/expenses/review'),
    ]);
    const exData = await exRes.json();
    const rvData = await rvRes.json();
    if (exData.ok) setRows(exData.expenses);
    if (rvData.ok) setIssues(rvData.issues);
    setLoading(false);
  }, [category, q]);

  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  function openNew() {
    setEditing(null);
    setScanMode(null);
    setModal(true);
  }

  function openScan(mode: 'camera' | 'upload') {
    setEditing(null);
    setScanMode(mode);
    setModal(true);
  }

  function openEdit(e: Expense) {
    setScanMode(null);
    setEditing({
      id: e.id,
      date: e.date.slice(0, 10),
      vendor: e.vendor,
      category: e.category,
      amount: String(e.amount),
      vatAmount: String(e.vatAmount),
      taxType: e.taxType,
      note: e.note ?? '',
    });
    setModal(true);
  }

  async function remove(id: string) {
    if (!confirm(t.confirmDelete)) return;
    await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
    load();
  }

  // Inline fix: change a row's category right in the table.
  async function setRowCategory(id: string, cat: string) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, category: cat } : r)));
    // clear this row's flags optimistically — no full-table review refetch
    setIssues((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await fetch(`/api/expenses/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ category: cat }),
    });
  }

  // Ask AI for a category for one flagged row; hold it for approval.
  async function suggestRow(e: Expense) {
    setAiBusy(e.id);
    setAiRow(null);
    try {
      const res = await fetch('/api/categorize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ vendor: e.vendor, note: e.note || '', amount: e.amount }),
      });
      const data = await res.json();
      if (data.ok && (data.source === 'ai' || data.source === 'rule')) {
        setAiRow({ id: e.id, category: data.category, reason: data.reason || (data.source === 'rule' ? `rule: ${data.pattern}` : '') });
      } else {
        setAiRow({ id: e.id, category: '', reason: t.noRuleMatch });
      }
    } finally {
      setAiBusy(null);
    }
  }

  async function onImport(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    setImportMsg(t.loading);
    const csv = await file.text();
    const res = await fetch('/api/expenses/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    if (data.ok) {
      setImportMsg(`✓ ${t.importDone}: +${data.created} · skip ${data.skipped}`);
      load();
    } else {
      setImportMsg(data.error || 'Import failed');
    }
  }

  const visible = problemsOnly ? rows.filter((e) => issues[e.id]) : rows;
  const total = visible.reduce((s, e) => s + e.amount, 0);
  const flaggedCount = rows.filter((e) => issues[e.id]).length;

  function issueBadges(id: string) {
    const iss = issues[id];
    if (!iss) return null;
    return (
      <span className="ml-1 inline-flex gap-1 align-middle">
        {iss.types.includes('uncategorized') && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">⚠ {t.issueUncategorized}</span>
        )}
        {iss.types.includes('rule_conflict') && (
          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">⚡ {t.issueRuleConflict}</span>
        )}
      </span>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-800">{t.expenses}</h1>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => openScan('camera')} className="btn-ghost">📷 {t.takePhoto}</button>
          <button onClick={() => openScan('upload')} className="btn-ghost">🖼️ {t.uploadBill}</button>
          <label className="btn-ghost cursor-pointer">
            ⬆ {t.importCsv}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={onImport} />
          </label>
          <a href="/api/export" className="btn-ghost">⬇ {t.exportCsv}</a>
          <button onClick={openNew} className="btn-primary">+ {t.addExpense}</button>
        </div>
      </div>
      {importMsg && <p className="text-xs text-brand-600">{importMsg}</p>}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input max-w-xs"
          placeholder={t.search + '…'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select className="input max-w-[200px]" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">{t.all}</option>
          {CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.emoji} {locale === 'en' ? c.en : c.th}
            </option>
          ))}
        </select>
        <button
          onClick={() => setProblemsOnly((v) => !v)}
          className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
            problemsOnly ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
          }`}
        >
          {problemsOnly ? '● ' : '○ '}{t.problemsOnly} {flaggedCount > 0 && <span className="ml-1 rounded-full bg-rose-200 px-1.5 text-xs text-rose-800">{flaggedCount}</span>}
        </button>
        <div className="ml-auto text-sm text-slate-500">
          {visible.length} · <span className="font-semibold text-slate-700">{formatTHB(total)}</span>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-12 gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-500 sm:grid">
          <div className="col-span-2">{t.date}</div>
          <div className="col-span-4">{t.vendor}</div>
          <div className="col-span-2">{t.category}</div>
          <div className="col-span-2 text-right">{t.amount}</div>
          <div className="col-span-2 text-right">{t.vat}</div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.noData}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {visible.map((e) => {
              const iss = issues[e.id];
              return (
              <li
                key={e.id}
                className={`group grid grid-cols-12 items-center gap-2 px-4 py-3 text-sm hover:bg-slate-50 ${iss ? 'bg-amber-50/40' : ''}`}
              >
                <div className="col-span-6 text-xs text-slate-400 sm:col-span-2">
                  {new Date(e.date).toLocaleDateString(locale === 'en' ? 'en-GB' : 'th-TH')}
                </div>
                <div className="col-span-6 truncate font-medium text-slate-700 sm:col-span-4">
                  <button onClick={() => setDetail(e as ExpenseDetail)} className="text-left hover:text-brand-600 hover:underline">
                    {e.vendor}
                  </button>
                  {e.source === 'scan' && <span className="ml-1.5 text-xs text-brand-500">📷</span>}
                  {issueBadges(e.id)}
                  {e.note && <span className="ml-1 block truncate text-xs font-normal text-slate-400">{e.note}</span>}
                  {iss?.rulePattern && (
                    <span className="block text-[11px] text-rose-500">{t.suggested}: {categoryEmoji(iss.suggested || '')} {categoryLabel(iss.suggested || '', locale)} (rule “{iss.rulePattern}”)</span>
                  )}
                  {/* per-row AI suggestion, pending approval */}
                  {aiRow?.id === e.id && (
                    <span className="mt-1 block rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] text-violet-700">
                      🤖 {aiRow.category ? `${t.aiSuggestion}: ${categoryLabel(aiRow.category, locale)}` : aiRow.reason}
                      {aiRow.reason && aiRow.category ? <span className="text-violet-400"> — {aiRow.reason}</span> : null}
                      {aiRow.category && (
                        <button
                          onClick={() => { setRowCategory(e.id, aiRow.category); setAiRow(null); }}
                          className="ml-2 rounded bg-violet-600 px-1.5 py-0.5 font-medium text-white hover:bg-violet-700"
                        >
                          ✓ {t.approve}
                        </button>
                      )}
                    </span>
                  )}
                </div>
                <div className="col-span-6 sm:col-span-2">
                  <select
                    className="input py-1 text-xs"
                    value={e.category}
                    onChange={(ev) => setRowCategory(e.id, ev.target.value)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.emoji} {categoryLabel(c.key, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3 text-right font-semibold text-slate-800 sm:col-span-2">
                  {formatTHB(e.amount)}
                </div>
                <div className="col-span-3 flex items-center justify-end gap-2 text-right text-xs text-slate-400 sm:col-span-2">
                  <span>{e.vatAmount ? formatTHB(e.vatAmount, false) : '–'}</span>
                  {iss && (
                    <button onClick={() => suggestRow(e)} disabled={aiBusy === e.id} title={t.aiSuggest} className="text-sm">
                      {aiBusy === e.id ? '⏳' : '🤖'}
                    </button>
                  )}
                  <button onClick={() => openEdit(e)} className="opacity-0 transition group-hover:opacity-100" title={t.edit}>
                    ✏️
                  </button>
                  <button onClick={() => remove(e.id)} className="opacity-0 transition group-hover:opacity-100" title={t.delete}>
                    🗑️
                  </button>
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </div>

      <ExpenseModal open={modal} editing={editing} initialScan={scanMode} onClose={() => setModal(false)} onSaved={load} />
      <ExpenseDetailModal
        expense={detail}
        onClose={() => setDetail(null)}
        onViewVendor={(v) => { setDetail(null); setVendorView(v); }}
      />
      <VendorDetailModal vendor={vendorView} onClose={() => setVendorView(null)} />
    </div>
  );
}
