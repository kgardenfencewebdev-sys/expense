'use client';

import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/LanguageProvider';
import { useCategories } from '@/components/CategoryProvider';

type Tab = 'account' | 'accounting' | 'categories' | 'admin';

export default function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const [account, setAccount] = useState<{ name: string; email: string; locale: string; role: string } | null>(null);
  const [tab, setTab] = useState<Tab>('account');

  useEffect(() => {
    fetch('/api/account')
      .then((r) => r.json())
      .then((d) => d.ok && setAccount({ name: d.account.name ?? '', email: d.account.email, locale: d.account.locale, role: d.account.role }));
  }, []);

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'account', label: t.account, show: true },
    { key: 'accounting', label: t.accounting, show: true },
    { key: 'categories', label: t.manageCategories, show: true },
    { key: 'admin', label: t.administration, show: account?.role === 'admin' },
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-slate-800">{t.settings}</h1>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.filter((x) => x.show).map((x) => (
          <button
            key={x.key}
            onClick={() => setTab(x.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
              tab === x.key ? 'border-brand-500 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>

      {tab === 'account' && account && <AccountSection account={account} onLocale={setLocale} />}
      {tab === 'accounting' && <AccountingSection />}
      {tab === 'categories' && <CategoriesSection />}
      {tab === 'admin' && account?.role === 'admin' && <AdminSection />}
    </div>
  );
}

function Saved({ show }: { show: boolean }) {
  const { t } = useI18n();
  return show ? <span className="text-xs font-medium text-brand-600">✓ {t.saved}</span> : null;
}

function AccountSection({ account, onLocale }: { account: { name: string; email: string; locale: string }; onLocale: (l: 'th' | 'en') => void }) {
  const { t } = useI18n();
  const [name, setName] = useState(account.name);
  const [email, setEmail] = useState(account.email);
  const [loc, setLoc] = useState(account.locale);
  const [cur, setCur] = useState('');
  const [nw, setNw] = useState('');
  const [msg, setMsg] = useState('');
  const [saved, setSaved] = useState(false);

  async function saveProfile() {
    setMsg('');
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email, locale: loc }),
    });
    const d = await res.json();
    if (d.ok) {
      onLocale(loc as 'th' | 'en');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else setMsg(d.error);
  }

  async function savePassword() {
    setMsg('');
    const res = await fetch('/api/account', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword: cur, newPassword: nw }),
    });
    const d = await res.json();
    if (d.ok) {
      setCur('');
      setNw('');
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } else setMsg(d.error);
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="card space-y-3 p-5">
        <h2 className="font-semibold text-slate-700">{t.profile}</h2>
        <div>
          <label className="label">{t.name}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label">{t.email}</label>
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label">{t.settings} — ภาษา / Language</label>
          <select className="input" value={loc} onChange={(e) => setLoc(e.target.value)}>
            <option value="th">ไทย</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={saveProfile} className="btn-primary">{t.save}</button>
          <Saved show={saved} />
        </div>
      </div>

      <div className="card space-y-3 p-5">
        <h2 className="font-semibold text-slate-700">{t.changePassword}</h2>
        <div>
          <label className="label">{t.currentPassword}</label>
          <input type="password" className="input" value={cur} onChange={(e) => setCur(e.target.value)} />
        </div>
        <div>
          <label className="label">{t.newPassword}</label>
          <input type="password" className="input" value={nw} onChange={(e) => setNw(e.target.value)} />
        </div>
        <button onClick={savePassword} disabled={!cur || !nw} className="btn-primary">{t.save}</button>
        {msg && <p className="text-xs text-red-500">{msg}</p>}
      </div>
    </div>
  );
}

function AccountingSection() {
  const { t } = useI18n();
  const [s, setS] = useState<Record<string, string | number>>({
    companyName: '',
    taxId: '',
    vatRate: 7,
    whtRate: 3,
    fiscalStartMonth: 1,
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.ok)
          setS({
            companyName: d.settings.companyName ?? '',
            taxId: d.settings.taxId ?? '',
            vatRate: d.settings.vatRate,
            whtRate: d.settings.whtRate,
            fiscalStartMonth: d.settings.fiscalStartMonth,
          });
      });
  }, []);

  const set = (k: string, v: string | number) => setS((o) => ({ ...o, [k]: v }));

  async function save() {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(s),
    });
    if ((await res.json()).ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <div className="card max-w-2xl space-y-3 p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">{t.companyName}</label>
          <input className="input" value={s.companyName} onChange={(e) => set('companyName', e.target.value)} />
        </div>
        <div>
          <label className="label">{t.taxId}</label>
          <input className="input" value={s.taxId} onChange={(e) => set('taxId', e.target.value)} />
        </div>
        <div>
          <label className="label">{t.fiscalStart}</label>
          <select className="input" value={s.fiscalStartMonth} onChange={(e) => set('fiscalStartMonth', Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>{i + 1}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.vatRate}</label>
          <input type="number" step="0.5" className="input" value={s.vatRate} onChange={(e) => set('vatRate', Number(e.target.value))} />
        </div>
        <div>
          <label className="label">{t.whtRate}</label>
          <input type="number" step="0.5" className="input" value={s.whtRate} onChange={(e) => set('whtRate', Number(e.target.value))} />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={save} className="btn-primary">{t.save}</button>
        <Saved show={saved} />
      </div>
    </div>
  );
}

function CategoriesSection() {
  const { t, locale } = useI18n();
  const { all, reload } = useCategories();
  const [nameTh, setNameTh] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [emoji, setEmoji] = useState('📌');

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!nameTh && !nameEn) return;
    await fetch('/api/categories', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ th: nameTh, en: nameEn, emoji, group: 'opex' }),
    });
    setNameTh('');
    setNameEn('');
    setEmoji('📌');
    reload();
  }

  async function patch(id: string, body: Record<string, unknown>) {
    await fetch(`/api/categories/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    reload();
  }

  async function remove(id: string) {
    if (!confirm(t.confirmDelete)) return;
    const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (!d.ok) alert(d.error);
    reload();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-12">
        <div className="sm:col-span-2">
          <label className="label">{t.emoji}</label>
          <input className="input text-center" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} />
        </div>
        <div className="sm:col-span-4">
          <label className="label">{t.nameTh}</label>
          <input className="input" value={nameTh} onChange={(e) => setNameTh(e.target.value)} />
        </div>
        <div className="sm:col-span-4">
          <label className="label">{t.nameEn}</label>
          <input className="input" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <div className="sm:col-span-2 sm:flex sm:items-end">
          <button type="submit" className="btn-primary w-full">+ {t.addCategory}</button>
        </div>
      </form>

      <div className="card divide-y divide-slate-100">
        {all.map((c) => (
          <div key={c.id} className={`flex items-center gap-3 px-4 py-2.5 ${c.enabled ? '' : 'opacity-50'}`}>
            <input
              defaultValue={c.emoji}
              onBlur={(e) => e.target.value !== c.emoji && patch(c.id, { emoji: e.target.value })}
              className="w-12 rounded border border-slate-200 px-2 py-1 text-center"
              maxLength={4}
            />
            <input
              defaultValue={c.th}
              onBlur={(e) => e.target.value !== c.th && patch(c.id, { th: e.target.value })}
              className="min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 text-sm"
            />
            <input
              defaultValue={c.en}
              onBlur={(e) => e.target.value !== c.en && patch(c.id, { en: e.target.value })}
              className="hidden min-w-0 flex-1 rounded border border-slate-200 px-2 py-1 text-sm sm:block"
            />
            <span className="hidden w-20 text-xs text-slate-400 sm:inline">{c.group}{c.builtin ? ` · ${t.builtin}` : ''}</span>
            <button onClick={() => patch(c.id, { enabled: !c.enabled })} title={t.enabled}>{c.enabled ? '🟢' : '⚪'}</button>
            {!c.builtin && (
              <button onClick={() => remove(c.id)} className="text-slate-400 hover:text-red-500">🗑️</button>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-slate-400">{all.length} {t.category} · {locale === 'th' ? 'แก้ชื่อแล้วคลิกนอกช่องเพื่อบันทึก' : 'edit a field and click away to save'}</p>
    </div>
  );
}

function AdminSection() {
  const { t } = useI18n();
  type U = { id: string; email: string; name: string | null; role: string; _count: { expenses: number } };
  const [users, setUsers] = useState<U[]>([]);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const d = await fetch('/api/admin/users').then((r) => r.json());
    if (d.ok) setUsers(d.users);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name, password }),
    });
    const d = await res.json();
    if (d.ok) {
      setEmail('');
      setName('');
      setPassword('');
      load();
    } else setMsg(d.error);
  }

  async function patch(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const d = await res.json();
    if (!d.ok) alert(d.error);
    load();
  }

  async function reset(id: string) {
    const pw = prompt(t.newPassword + ' (6+)');
    if (pw && pw.length >= 6) patch(id, { newPassword: pw });
  }

  async function remove(id: string) {
    if (!confirm(t.confirmDelete)) return;
    const res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE' });
    const d = await res.json();
    if (!d.ok) alert(d.error);
    load();
  }

  return (
    <div className="space-y-4">
      <form onSubmit={addUser} className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label className="label">{t.email}</label>
          <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="sm:col-span-3">
          <label className="label">{t.name}</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="sm:col-span-3">
          <label className="label">{t.password}</label>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="sm:col-span-2 sm:flex sm:items-end">
          <button type="submit" className="btn-primary w-full">+ {t.addUser}</button>
        </div>
      </form>
      {msg && <p className="text-xs text-red-500">{msg}</p>}

      <div className="card divide-y divide-slate-100">
        {users.map((u) => (
          <div key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-700">{u.name || u.email}</div>
              <div className="text-xs text-slate-400">{u.email} · {u._count.expenses} {t.expenses}</div>
            </div>
            <select className="input max-w-[120px] py-1 text-xs" value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })}>
              <option value="user">{t.user}</option>
              <option value="admin">{t.admin}</option>
            </select>
            <button onClick={() => reset(u.id)} className="btn-ghost px-2 py-1 text-xs">{t.resetPassword}</button>
            <button onClick={() => remove(u.id)} className="text-slate-400 hover:text-red-500">🗑️</button>
          </div>
        ))}
      </div>
    </div>
  );
}
