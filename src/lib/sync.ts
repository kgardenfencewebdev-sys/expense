import { prisma } from './prisma';
import { matchRule } from './rules';
import { getUserCategories } from './categories-db';
import { getAdapter, type SourceTxn } from './sources';

export type SyncResult = {
  source: string;
  scanned: number; // rows the source returned
  created: number; // new rows written
  skipped: number; // already present (incremental — old data not re-collected)
  glFilled: number; // category set from the source's GL account
  ruleFilled: number;
  aiFilled: number;
  uncategorized: number;
  lastSyncedAt: string | null;
  lastRunAt: string;
};

const AI_BUDGET_PER_RUN = 25; // cap AI calls so an automated run can't run away

function naturalKey(date: string, vendor: string, amount: number) {
  return `${date}|${vendor.trim().toLowerCase()}|${amount.toFixed(2)}`;
}

/** Local Y-M-D — must match how dates were stored (new Date('YYYY-MM-DDT00:00:00')
 *  is LOCAL midnight, so toISOString() would shift the day in +07:00). */
function localYMD(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** AI category guess for one vendor — returns a valid key or null. Mirrors /api/categorize. */
async function aiCategory(vendor: string, note: string, amount: number, list: string, valid: Set<string>): Promise<string | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const prompt = `You are a Thai SME bookkeeping assistant for a factory that makes wire, fencing and ventilation products.
Pick the single best expense category. Reply with ONLY JSON: { "category": "<one key>" }
Categories (key = Thai / English):
${list}
Vendor: ${vendor}
${note ? `Memo: ${note}` : ''}${amount ? `\nAmount: ${amount} THB` : ''}
Output JSON only.`;
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 80, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { content: Array<{ type: string; text?: string }> };
    const text = json.content.find((c) => c.type === 'text')?.text ?? '';
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const cat = JSON.parse(m[0]).category;
    return valid.has(cat) ? cat : null;
  } catch {
    return null;
  }
}

/**
 * The automated pipeline: pull from the source → for each NEW row run
 * rule → AI check → fill → save → advance the watermark.
 * Old rows (by externalId or natural key) are skipped, so we never re-collect them.
 */
export async function runSync(userId: string, sourceKey = 'sample'): Promise<SyncResult> {
  const adapter = getAdapter(sourceKey);
  const state = await prisma.syncState.findUnique({ where: { userId_source: { userId, source: adapter.key } } });
  const since = state?.lastSyncedAt ?? null;

  const txns = await adapter.fetchTransactions(since);

  // Existing keys for incremental dedupe.
  const existing = await prisma.expense.findMany({
    where: { userId },
    select: { externalId: true, date: true, vendor: true, amount: true },
  });
  const seenExternal = new Set(existing.map((e) => e.externalId).filter(Boolean) as string[]);
  const seenNatural = new Set(existing.map((e) => naturalKey(localYMD(e.date), e.vendor, e.amount)));

  const [rules, cats] = await Promise.all([
    prisma.vendorRule.findMany({ where: { userId, enabled: true } }),
    getUserCategories(userId),
  ]);
  const enabled = cats.filter((c) => c.enabled);
  const valid = new Set(enabled.map((c) => c.key));
  const catList = enabled.map((c) => `${c.key} = ${c.th} / ${c.en}`).join('\n');

  let created = 0;
  let skipped = 0;
  let glFilled = 0;
  let ruleFilled = 0;
  let aiFilled = 0;
  let uncategorized = 0;
  let aiBudget = AI_BUDGET_PER_RUN;
  let watermark = since ? since.getTime() : 0;

  for (const tx of txns as SourceTxn[]) {
    const nk = naturalKey(tx.date, tx.vendor, tx.amount);
    if ((tx.externalId && seenExternal.has(tx.externalId)) || seenNatural.has(nk)) {
      skipped++;
      continue;
    }

    // GL (source's own classification) → rule → AI → fallback
    let category = 'other';
    let source = 'sync';
    let autoFilled = false;
    if (tx.category && valid.has(tx.category)) {
      category = tx.category;
      source = 'sync-gl';
      glFilled++;
    } else {
      const hit = matchRule(tx.vendor, rules);
      if (hit) {
        category = hit.category;
        ruleFilled++;
      } else if (aiBudget > 0) {
        aiBudget--;
        const ai = await aiCategory(tx.vendor, tx.note || '', tx.amount, catList, valid);
        if (ai) {
          category = ai;
          source = 'sync-ai';
          autoFilled = true;
          aiFilled++;
        } else {
          uncategorized++;
        }
      } else {
        uncategorized++;
      }
    }

    const vat = Number(tx.vat) || 0;
    await prisma.expense.create({
      data: {
        userId,
        date: new Date(tx.date + 'T00:00:00'),
        vendor: tx.vendor.slice(0, 200),
        category,
        amount: tx.amount,
        vatAmount: vat,
        taxType: vat > 0 ? 'vat7' : 'none',
        note: tx.note ? tx.note.slice(0, 1000) : null,
        source,
        externalId: tx.externalId || null,
        autoFilled,
      },
    });
    seenExternal.add(tx.externalId);
    seenNatural.add(nk);
    created++;

    const ts = new Date(tx.date + 'T00:00:00').getTime();
    if (ts > watermark) watermark = ts;
  }

  const now = new Date();
  const lastSyncedAt = watermark ? new Date(watermark) : since;
  await prisma.syncState.upsert({
    where: { userId_source: { userId, source: adapter.key } },
    create: { userId, source: adapter.key, lastSyncedAt, lastRunAt: now, lastCount: created },
    update: { lastSyncedAt, lastRunAt: now, lastCount: created },
  });

  return {
    source: adapter.key,
    scanned: txns.length,
    created,
    skipped,
    glFilled,
    ruleFilled,
    aiFilled,
    uncategorized,
    lastSyncedAt: lastSyncedAt ? lastSyncedAt.toISOString() : null,
    lastRunAt: now.toISOString(),
  };
}
