'use client';

import { useEffect, useRef, useState } from 'react';
import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';
import { vatFromInclusive } from '@/lib/money';

export type ExpenseInput = {
  id?: string;
  date: string;
  vendor: string;
  category: string;
  amount: string;
  vatAmount: string;
  taxType: string;
  note: string;
  source?: string;
};

const empty = (): ExpenseInput => ({
  date: new Date().toISOString().slice(0, 10),
  vendor: '',
  category: 'other',
  amount: '',
  vatAmount: '',
  taxType: 'none',
  note: '',
  source: 'manual',
});

export function ExpenseModal({
  open,
  editing,
  onClose,
  onSaved,
  initialScan = null,
}: {
  open: boolean;
  editing?: ExpenseInput | null;
  onClose: () => void;
  onSaved: () => void;
  initialScan?: 'camera' | 'upload' | null;
}) {
  const { t } = useI18n();
  const { categories } = useCategories();
  const [form, setForm] = useState<ExpenseInput>(empty());
  const [scanState, setScanState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [scanError, setScanError] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [ruleHint, setRuleHint] = useState<string | null>(null);
  // AI fallback when no rule matches — held pending until the user approves it.
  const [aiSuggest, setAiSuggest] = useState<{ category: string; reason: string; confidence: number } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  // 'camera' forces the device camera; 'upload' opens the file picker.
  const [captureMode, setCaptureMode] = useState<'camera' | 'upload'>('camera');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setForm(editing ? { ...empty(), ...editing } : empty());
      setScanState('idle');
      setScanError('');
      setPreview(null);
      setRuleHint(null);
      setAiSuggest(null);
      // Toolbar entry points: jump straight into the camera or file picker.
      if (initialScan && !editing?.id) {
        setCaptureMode(initialScan);
        requestAnimationFrame(() => fileRef.current?.click());
      }
    }
  }, [open, editing, initialScan]);

  // As the vendor is typed: a rule auto-applies; otherwise AI suggests (needs approval).
  const vendor = form.vendor;
  useEffect(() => {
    if (!open || !vendor.trim()) {
      setRuleHint(null);
      setAiSuggest(null);
      return;
    }
    setAiLoading(true);
    const id = setTimeout(async () => {
      try {
        const res = await fetch('/api/categorize', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ vendor, note: form.note, amount: Number(form.amount) || 0 }),
        });
        const data = await res.json();
        if (data.ok && data.source === 'rule') {
          setForm((f) => ({ ...f, category: data.category }));
          setRuleHint(data.pattern);
          setAiSuggest(null);
        } else if (data.ok && data.source === 'ai') {
          setRuleHint(null);
          setAiSuggest({ category: data.category, reason: data.reason || '', confidence: data.confidence || 0 });
        } else {
          setRuleHint(null);
          setAiSuggest(null);
        }
      } catch {
        /* ignore */
      } finally {
        setAiLoading(false);
      }
    }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendor, open]);

  function approveAi(makeRule: boolean) {
    if (!aiSuggest) return;
    set('category', aiSuggest.category);
    if (makeRule && vendor.trim()) {
      fetch('/api/rules', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pattern: vendor.trim(), matchType: 'exact', category: aiSuggest.category, note: 'AI' }),
      }).catch(() => {});
      setRuleHint(vendor.trim());
    }
    setAiSuggest(null);
  }

  if (!open) return null;

  function set<K extends keyof ExpenseInput>(key: K, value: ExpenseInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setPreview(dataUrl);
      const base64 = dataUrl.split(',')[1];
      const mediaType = file.type || 'image/jpeg';
      setScanState('loading');
      setScanError('');
      try {
        const res = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ imageBase64: base64, mediaType }),
        });
        const data = await res.json();
        if (!data.ok) {
          setScanState('error');
          setScanError(data.error || 'Scan failed');
          return;
        }
        const r = data.result;
        setForm((f) => ({
          ...f,
          vendor: r.vendor || f.vendor,
          date: r.date || f.date,
          amount: r.amount ? String(r.amount) : f.amount,
          vatAmount: r.vatAmount ? String(r.vatAmount) : f.vatAmount,
          taxType: r.vatAmount > 0 ? 'vat7' : f.taxType,
          category: r.category || f.category,
          note: r.note || f.note,
          source: 'scan',
        }));
        if (r.appliedRule?.pattern) setRuleHint(r.appliedRule.pattern);
        setScanState('done');
      } catch {
        setScanState('error');
        setScanError('Network error');
      }
    };
    reader.readAsDataURL(file);
  }

  function onAmountChange(v: string) {
    set('amount', v);
    if (form.taxType === 'vat7') {
      const total = Number(v);
      if (Number.isFinite(total) && total > 0) set('vatAmount', String(vatFromInclusive(total)));
    }
  }

  function onTaxTypeChange(v: string) {
    set('taxType', v);
    const total = Number(form.amount);
    if (v === 'vat7' && total > 0) set('vatAmount', String(vatFromInclusive(total)));
    if (v === 'none') set('vatAmount', '0');
  }

  async function save() {
    if (!form.vendor || !form.amount) return;
    setSaving(true);
    const payload = {
      date: form.date,
      vendor: form.vendor,
      category: form.category,
      amount: Number(form.amount),
      vatAmount: Number(form.vatAmount) || 0,
      taxType: form.taxType,
      note: form.note,
      source: form.source,
    };
    const res = await fetch(editing?.id ? `/api/expenses/${editing.id}` : '/api/expenses', {
      method: editing?.id ? 'PATCH' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) {
      onSaved();
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="card max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-b-none p-5 sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">
            {editing?.id ? t.edit : t.addExpense}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">✕</button>
        </div>

        {/* Scan zone */}
        {!editing?.id && (
          <div className="mb-5 rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/50 p-4 text-center">
            <p className="text-sm font-semibold text-brand-700">📷 {t.scanTitle}</p>
            <p className="mt-1 text-xs text-slate-500">{t.scanHint}</p>

            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="receipt" className="mx-auto mt-3 max-h-40 rounded-lg border" />
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              capture={captureMode === 'camera' ? 'environment' : undefined}
              className="hidden"
              onChange={onPickImage}
            />
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => { setCaptureMode('camera'); requestAnimationFrame(() => fileRef.current?.click()); }}
                disabled={scanState === 'loading'}
                className="btn-primary"
              >
                📷 {scanState === 'loading' ? t.analyzing : t.takePhoto}
              </button>
              <button
                type="button"
                onClick={() => { setCaptureMode('upload'); requestAnimationFrame(() => fileRef.current?.click()); }}
                disabled={scanState === 'loading'}
                className="btn-ghost"
              >
                🖼️ {t.uploadBill}
              </button>
            </div>
            {scanState === 'done' && (
              <p className="mt-2 text-xs font-medium text-brand-600">✓ {t.useResult}</p>
            )}
            {scanState === 'error' && (
              <p className="mt-2 text-xs text-red-500">{scanError}</p>
            )}
          </div>
        )}

        {/* Form */}
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-1">
            <label className="label">{t.date}</label>
            <input type="date" className="input" value={form.date} onChange={(e) => set('date', e.target.value)} />
          </div>
          <div className="col-span-1">
            <label className="label">{t.category}</label>
            <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.emoji} {c.th} / {c.en}
                </option>
              ))}
            </select>
            {ruleHint && (
              <p className="mt-1 text-xs text-brand-600">⚡ {t.ruleApplied}: “{ruleHint}”</p>
            )}
            {!ruleHint && aiLoading && (
              <p className="mt-1 text-xs text-slate-400">🤖 {t.aiThinking}</p>
            )}
            {!ruleHint && aiSuggest && (
              <div className="mt-1.5 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1.5 text-xs">
                <p className="font-medium text-violet-700">
                  🤖 {t.aiSuggestion}: {categories.find((c) => c.key === aiSuggest.category)?.th ?? aiSuggest.category}
                  {aiSuggest.confidence ? <span className="text-violet-400"> · {Math.round(aiSuggest.confidence * 100)}%</span> : null}
                </p>
                {aiSuggest.reason && <p className="mt-0.5 text-violet-500">{aiSuggest.reason}</p>}
                <div className="mt-1.5 flex gap-1.5">
                  <button type="button" onClick={() => approveAi(false)} className="rounded bg-violet-600 px-2 py-0.5 font-medium text-white hover:bg-violet-700">
                    ✓ {t.approve}
                  </button>
                  <button type="button" onClick={() => approveAi(true)} className="rounded border border-violet-300 px-2 py-0.5 font-medium text-violet-700 hover:bg-violet-100">
                    + {t.approveAndRule}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="col-span-2">
            <label className="label">{t.vendor}</label>
            <input className="input" value={form.vendor} onChange={(e) => set('vendor', e.target.value)} />
          </div>
          <div className="col-span-1">
            <label className="label">{t.amount}</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.amount}
              onChange={(e) => onAmountChange(e.target.value)}
            />
          </div>
          <div className="col-span-1">
            <label className="label">{t.taxType}</label>
            <select className="input" value={form.taxType} onChange={(e) => onTaxTypeChange(e.target.value)}>
              <option value="none">{t.none}</option>
              <option value="vat7">VAT 7%</option>
              <option value="wht3">WHT 3%</option>
            </select>
          </div>
          <div className="col-span-1">
            <label className="label">{t.vat}</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={form.vatAmount}
              onChange={(e) => set('vatAmount', e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="label">{t.note}</label>
            <input className="input" value={form.note} onChange={(e) => set('note', e.target.value)} />
          </div>
        </div>

        <div className="mt-5 flex gap-3">
          <button onClick={onClose} className="btn-ghost flex-1">{t.cancel}</button>
          <button onClick={save} disabled={saving || !form.vendor || !form.amount} className="btn-primary flex-1">
            {saving ? '…' : t.save}
          </button>
        </div>
      </div>
    </div>
  );
}
