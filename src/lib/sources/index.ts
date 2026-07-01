import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A transaction as it comes from an external source (bank feed, FlowAccount, CSV API, …). */
export type SourceTxn = {
  externalId: string; // stable, unique per source row — the key to incremental dedupe
  date: string; // ISO YYYY-MM-DD
  vendor: string;
  amount: number; // total incl. VAT
  vat?: number;
  note?: string;
  category?: string; // category the source already knows (e.g. mapped from a GL account); pipeline prefers this over rule/AI
};

/**
 * A source adapter knows how to pull transactions from one upstream system.
 * `since` is the last watermark we synced to — adapters should only return rows
 * at/after it so we never re-collect the whole history. (Exact repeats are still
 * de-duped downstream by externalId + natural key, so overlap is safe.)
 */
export interface SourceAdapter {
  key: string;
  label: string;
  fetchTransactions(since: Date | null): Promise<SourceTxn[]>;
}

/**
 * SAMPLE adapter — stands in for the real API until it's wired.
 * It serves the seeded FlowAccount-derived history plus a few "fresh" rows so a
 * sync visibly does something. Swap this out for a real adapter (OAuth + HTTP)
 * and the rest of the pipeline (dedupe → rule → AI → save → watermark) is unchanged.
 */
export const sampleSource: SourceAdapter = {
  key: 'sample',
  label: 'Sample (seed-txns.json)',
  async fetchTransactions(since) {
    let history: SourceTxn[] = [];
    try {
      const raw = readFileSync(join(process.cwd(), 'prisma', 'seed-txns.json'), 'utf-8');
      const arr = JSON.parse(raw) as Array<{ date: string; vendor: string; vat: number; amount: number; gl?: string }>;
      history = arr.map((t, i) => ({
        externalId: `sample:${t.date}:${i}`,
        date: t.date,
        vendor: t.vendor,
        amount: t.amount,
        vat: t.vat,
        note: t.gl,
      }));
    } catch {
      /* file optional */
    }

    // A couple of "new" rows the source would surface on a fresh pull — one hits a
    // vendor rule, one is an unknown vendor (AI fallback territory).
    const fresh: SourceTxn[] = [
      { externalId: 'sample:fresh:galv', date: isoToday(), vendor: 'บริษัท แสงเจริญ ฮอทดิพ กัลวาไนซ์ จำกัด', amount: 18500, vat: 1210.28, note: 'ค่าชุบกัลวาไนซ์ งวดใหม่' },
      { externalId: 'sample:fresh:wire', date: isoToday(), vendor: 'ร้านลวดหนามไทยเจริญ', amount: 7400, vat: 484.11, note: 'ลวดหนาม 200 กก.' },
      { externalId: 'sample:fresh:vent', date: isoToday(), vendor: 'หจก. แอร์โฟลว์ เวนติเลชั่น', amount: 12900, vat: 844.86, note: 'ใบพัดระบายอากาศ' },
    ];

    const all = [...history, ...fresh];
    if (!since) return all;
    // Only return rows on/after the watermark (minus 1 day overlap for safety).
    const cutoff = new Date(since);
    cutoff.setDate(cutoff.getDate() - 1);
    return all.filter((t) => new Date(t.date + 'T00:00:00') >= cutoff);
  },
};

function isoToday() {
  return new Date().toISOString().slice(0, 10);
}

import { flowAccountSource } from './flowaccount';

const ADAPTERS: Record<string, SourceAdapter> = {
  sample: sampleSource,
  flowaccount: flowAccountSource,
};

export function getAdapter(key: string): SourceAdapter {
  return ADAPTERS[key] ?? sampleSource;
}
