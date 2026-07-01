import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Everything about one vendor: the running total, what was bought (grouped by the
 * item/GL note), which categories it posts to, and the full payment history.
 * Powers the "click a vendor → see products bought + past payments" drill-down.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const vendor = new URL(req.url).searchParams.get('vendor')?.trim();
  if (!vendor) return NextResponse.json({ ok: false, error: 'vendor required' }, { status: 400 });

  const rows = await prisma.expense.findMany({
    where: { userId: user.id, vendor },
    orderBy: { date: 'desc' },
    select: { id: true, date: true, category: true, amount: true, vatAmount: true, note: true },
  });

  const total = rows.reduce((s, e) => s + e.amount, 0);
  const vat = rows.reduce((s, e) => s + e.vatAmount, 0);

  // What was bought — group by the item/GL note (fall back to "(ไม่ระบุ)").
  const itemMap: Record<string, { total: number; count: number }> = {};
  const catMap: Record<string, number> = {};
  for (const e of rows) {
    const key = (e.note || '—').trim() || '—';
    itemMap[key] ??= { total: 0, count: 0 };
    itemMap[key].total += e.amount;
    itemMap[key].count += 1;
    catMap[e.category] = (catMap[e.category] ?? 0) + e.amount;
  }
  const items = Object.entries(itemMap)
    .map(([note, v]) => ({ note, total: v.total, count: v.count }))
    .sort((a, b) => b.total - a.total);
  const categories = Object.entries(catMap)
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);

  return NextResponse.json({
    ok: true,
    vendor,
    total,
    vat,
    count: rows.length,
    firstDate: rows.length ? rows[rows.length - 1].date : null,
    lastDate: rows.length ? rows[0].date : null,
    items,
    categories,
    history: rows,
  });
}
