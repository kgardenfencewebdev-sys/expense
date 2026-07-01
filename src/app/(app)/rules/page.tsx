'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { useCategories } from '@/components/CategoryProvider';

type Rule = {
  id: string;
  pattern: string;
  matchType: string;
  category: string;
  note: string | null;
  priority: number;
  enabled: boolean;
};

export default function RulesPage() {
  const { t, locale } = useI18n();
  const { categories: CATEGORIES, emoji: categoryEmoji, label: categoryLabel } = useCategories();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');

  // new-rule form
  const [pattern, setPattern] = useState('');
  const [matchType, setMatchType] = useState('contains');
  const [category, setCategory] = useState('cogs');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [importMsg, setImportMsg] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch('/api/rules');
    const data = await res.json();
    if (data.ok) setRules(data.rules);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!pattern.trim()) return;
    setSaving(true);
    await fetch('/api/rules', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pattern, matchType, category, note }),
    });
    setSaving(false);
    setPattern('');
    setNote('');
    load();
  }

  async function patch(id: string, body: Partial<Rule>) {
    await fetch(`/api/rules/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    load();
  }

  async function remove(id: string) {
    if (!confirm(t.confirmDelete)) return;
    await fetch(`/api/rules/${id}`, { method: 'DELETE' });
    load();
  }

  async function onImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportMsg(t.loading);
    const csv = await file.text();
    const res = await fetch('/api/rules/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ csv }),
    });
    const data = await res.json();
    if (data.ok) {
      setImportMsg(`✓ +${data.created} / ~${data.updated} / skip ${data.skipped}`);
      load();
    } else {
      setImportMsg(data.error || 'Import failed');
    }
  }

  const filtered = q
    ? rules.filter((r) => r.pattern.toLowerCase().includes(q.toLowerCase()))
    : rules;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">{t.vendorRules}</h1>
          <p className="mt-1 text-sm text-slate-500">{t.rulesHint}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="btn-ghost cursor-pointer">
            ⬆ {t.importCsv}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={onImport} />
          </label>
          <a href="/api/rules/export" className="btn-ghost">⬇ {t.exportCsv}</a>
        </div>
      </div>
      {importMsg && <p className="text-xs text-brand-600">{importMsg}</p>}

      {/* Add rule */}
      <form onSubmit={add} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label className="label">{t.pattern}</label>
          <input className="input" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="เช่น กัลวาไนซ์" />
        </div>
        <div className="sm:col-span-2">
          <label className="label">{t.matchType}</label>
          <select className="input" value={matchType} onChange={(e) => setMatchType(e.target.value)}>
            <option value="contains">{t.contains}</option>
            <option value="exact">{t.exact}</option>
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="label">{t.category}</label>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.emoji} {locale === 'en' ? c.en : c.th}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 sm:flex sm:items-end">
          <button type="submit" disabled={saving || !pattern.trim()} className="btn-primary w-full">
            + {t.addRule}
          </button>
        </div>
      </form>

      {/* Search */}
      <input
        className="input max-w-xs"
        placeholder={t.search + '…'}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {/* List */}
      <div className="card overflow-hidden">
        <div className="hidden grid-cols-12 gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-500 sm:grid">
          <div className="col-span-5">{t.pattern}</div>
          <div className="col-span-2">{t.matchType}</div>
          <div className="col-span-4">{t.category}</div>
          <div className="col-span-1"></div>
        </div>

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.loading}</p>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-400">{t.noRules}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((r) => (
              <li
                key={r.id}
                className={`group grid grid-cols-12 items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50 ${
                  r.enabled ? '' : 'opacity-50'
                }`}
              >
                <div className="col-span-12 sm:col-span-5">
                  <div className="font-medium text-slate-700">{r.pattern}</div>
                  {r.note && <div className="truncate text-xs text-slate-400">{r.note}</div>}
                </div>
                <div className="col-span-4 text-xs text-slate-500 sm:col-span-2">
                  {r.matchType === 'exact' ? t.exact : t.contains}
                </div>
                <div className="col-span-6 sm:col-span-4">
                  <select
                    className="input py-1 text-xs"
                    value={r.category}
                    onChange={(e) => patch(r.id, { category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.emoji} {categoryLabel(c.key, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 flex items-center justify-end gap-2 sm:col-span-1">
                  <button
                    onClick={() => patch(r.id, { enabled: !r.enabled })}
                    title={t.enabled}
                    className="text-xs"
                  >
                    {r.enabled ? '🟢' : '⚪'}
                  </button>
                  <button onClick={() => remove(r.id)} className="text-xs opacity-0 transition group-hover:opacity-100">
                    🗑️
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-slate-400">{rules.length} rules · {categoryEmoji('cogs')} K-Garden</p>
    </div>
  );
}
