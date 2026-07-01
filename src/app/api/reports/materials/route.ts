import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { monthsWindow } from '@/lib/range';
import { MATERIAL_TRACKERS, matchesTracker, normDespace, type MaterialTracker } from '@/lib/materials';

export const dynamic = 'force-dynamic';

type Line = { date: Date; label: string; note: string; amount: number; source: 'expense' | 'stock' };

/**
 * Material spend over the last `range` months (1|6|12).
 * Default: one total per tracker. With `?material=<key>`: the matched line items.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const range = Math.max(1, Number(params.get('range')) || 12);
  const only = params.get('material');

  // Window anchored to the latest transaction (matches the monthly report).
  const latest = await prisma.expense.findFirst({ where: { userId: user.id }, orderBy: { date: 'desc' }, select: { date: true } });
  const anchor = latest?.date ?? new Date();
  const { gte, lt } = monthsWindow(anchor, range);

  const [expenses, stock, rules] = await Promise.all([
    prisma.expense.findMany({ where: { userId: user.id, date: { gte, lt } }, select: { date: true, vendor: true, note: true, amount: true } }),
    prisma.stockItem.findMany({ where: { userId: user.id, purchaseDate: { gte, lt } }, select: { purchaseDate: true, name: true, sku: true, note: true, quantity: true, unitCost: true } }),
    prisma.vendorRule.findMany({ where: { userId: user.id }, select: { pattern: true, note: true } }),
  ]);

  // Despaced rule lookup so a vendor picks up its rule's item description.
  const exact = new Map<string, string>();
  const contains: { p: string; note: string }[] = [];
  for (const r of rules) {
    const p = normDespace(r.pattern);
    if (!p) continue;
    exact.set(p, (exact.get(p) ?? '') + ' ' + (r.note ?? ''));
    contains.push({ p, note: r.note ?? '' });
  }
  const itemsFor = (vendorNorm: string) => {
    if (exact.has(vendorNorm)) return exact.get(vendorNorm)!;
    const hit = contains.find((c) => vendorNorm.includes(c.p) || c.p.includes(vendorNorm));
    return hit?.note ?? '';
  };

  // Precompute enriched text once per row.
  const expRows = expenses.map((e) => {
    const vNorm = normDespace(e.vendor);
    return { e, vNorm, text: normDespace(`${e.vendor} ${e.note ?? ''} ${itemsFor(vNorm)}`) };
  });
  const stockRows = stock.map((s) => ({ s, text: normDespace(`${s.name} ${s.sku ?? ''} ${s.note ?? ''}`), amount: s.quantity * s.unitCost }));

  const trackers = only ? MATERIAL_TRACKERS.filter((t) => t.key === only) : MATERIAL_TRACKERS;

  const results = trackers.map((tr: MaterialTracker) => {
    let expenseTotal = 0;
    let stockTotal = 0;
    let count = 0;
    const lines: Line[] = [];

    if (tr.sources.includes('expense')) {
      for (const { e, vNorm, text } of expRows) {
        if (matchesTracker(tr, text, vNorm)) {
          expenseTotal += e.amount;
          count++;
          if (only) lines.push({ date: e.date, label: e.vendor, note: e.note ?? '', amount: e.amount, source: 'expense' });
        }
      }
    }
    if (tr.sources.includes('stock')) {
      for (const { s, text, amount } of stockRows) {
        if (matchesTracker(tr, text, '')) {
          stockTotal += amount;
          count++;
          if (only) lines.push({ date: s.purchaseDate, label: s.name, note: s.sku ?? '', amount, source: 'stock' });
        }
      }
    }

    lines.sort((a, b) => b.date.getTime() - a.date.getTime());
    return { key: tr.key, th: tr.th, en: tr.en, emoji: tr.emoji, total: expenseTotal + stockTotal, expenseTotal, stockTotal, count, ...(only ? { lines } : {}) };
  });

  return NextResponse.json({ ok: true, range, materials: results });
}
