'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from './LanguageProvider';

type Status = {
  lastSyncedAt: string | null;
  lastRunAt: string | null;
  lastCount: number;
  aiEnabled: boolean;
  autoIntervalDays: number;
  nextRunAt: string | null;
  sourceLabel?: string;
};
type RunResult = { scanned: number; created: number; skipped: number; glFilled: number; ruleFilled: number; aiFilled: number; uncategorized: number };

const INTERVALS = [0, 7, 15, 30];

export function SyncPanel({ onSynced }: { onSynced?: () => void }) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<Status | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const autoFired = useRef(false);

  const loadStatus = useCallback(async () => {
    const res = await fetch('/api/sync');
    const d = await res.json();
    if (d.ok) setStatus(d);
    return d as Status & { ok: boolean };
  }, []);

  const run = useCallback(async () => {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch('/api/sync', { method: 'POST' });
      const d = await res.json();
      if (d.ok) {
        setResult(d.result);
        await loadStatus();
        onSynced?.();
      }
    } finally {
      setRunning(false);
    }
  }, [loadStatus, onSynced]);

  // On mount: load status and, if auto-collect is due, run it once.
  useEffect(() => {
    (async () => {
      const d = await loadStatus();
      if (
        !autoFired.current &&
        d?.ok &&
        d.autoIntervalDays > 0 &&
        d.nextRunAt &&
        new Date(d.nextRunAt).getTime() <= Date.now()
      ) {
        autoFired.current = true;
        run();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setInterval(days: number) {
    const res = await fetch('/api/sync', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ autoIntervalDays: days }),
    });
    const d = await res.json();
    if (d.ok) setStatus((s) => (s ? { ...s, autoIntervalDays: d.autoIntervalDays, nextRunAt: d.nextRunAt } : s));
  }

  const fmt = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(locale === 'en' ? 'en-GB' : 'th-TH') : '—';

  const due = status?.nextRunAt ? new Date(status.nextRunAt).getTime() <= Date.now() : false;

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="text-xl">🔄</span>
          <div>
            <p className="text-sm font-semibold text-slate-700">
              {t.collectPeriodNote}
              {status?.sourceLabel && (
                <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-500">
                  {status.sourceLabel}
                </span>
              )}
            </p>
            <p className="text-xs text-slate-400">
              {t.lastSynced}: <span className="font-medium text-slate-600">{fmt(status?.lastRunAt ?? null)}</span>
              {status && !status.aiEnabled && <span className="ml-2 text-amber-500">· {t.aiOffNote}</span>}
            </p>
          </div>
        </div>

        <button onClick={run} disabled={running} className="btn-primary ml-auto">
          {running ? t.syncing : `🔄 ${t.syncNow}`}
        </button>
      </div>

      {result && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700">+{result.created} {t.rowsAdded}</span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">{result.skipped} {t.rowsSkipped}</span>
          {result.glFilled > 0 && <span className="rounded bg-teal-100 px-2 py-0.5 text-teal-700">{result.glFilled} {t.byGl}</span>}
          {result.ruleFilled > 0 && <span className="rounded bg-sky-100 px-2 py-0.5 text-sky-700">{result.ruleFilled} {t.byRule}</span>}
          {result.aiFilled > 0 && <span className="rounded bg-violet-100 px-2 py-0.5 text-violet-700">{result.aiFilled} {t.byAi}</span>}
        </div>
      )}

      {/* auto-collect cadence */}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
        <span className="text-xs font-semibold text-slate-500">{t.autoCollect}</span>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {INTERVALS.map((d) => (
            <button
              key={d}
              onClick={() => setInterval(d)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                status?.autoIntervalDays === d ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              {d === 0 ? t.off : `${d} ${t.days}`}
            </button>
          ))}
        </div>
        {status && status.autoIntervalDays > 0 && (
          <span className="text-xs text-slate-500">
            {t.nextCollect}:{' '}
            <span className={`font-medium ${due ? 'text-amber-600' : 'text-slate-700'}`}>
              {due ? t.dueNow : fmt(status.nextRunAt)}
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
