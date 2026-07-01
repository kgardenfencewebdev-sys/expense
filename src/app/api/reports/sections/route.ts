import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { sectionOf, SECTION_ORDER, type Section } from '@/lib/cost-sections';
import { monthsWindow } from '@/lib/range';

export const dynamic = 'force-dynamic';

/**
 * Roll spending up into the owner's 3 cost sections (COGS first), and within each
 * section break it down by category and by vendor — so they can see exactly where
 * the money goes and where to cut. Honors the same rolling `range` (1|6|12 months)
 * as the monthly report; falls back to `year` or all-time.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const rangeParam = params.get('range');
  const yearParam = params.get('year');
  const where: Record<string, unknown> = { userId: user.id };

  if (rangeParam) {
    const latest = await prisma.expense.findFirst({ where: { userId: user.id }, orderBy: { date: 'desc' }, select: { date: true } });
    const anchor = latest?.date ?? new Date();
    const { gte, lt } = monthsWindow(anchor, Number(rangeParam) || 12);
    where.date = { gte, lt };
  } else if (yearParam) {
    const y = Number(yearParam);
    if (y) where.date = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) };
  }

  const expenses = await prisma.expense.findMany({ where, select: { date: true, vendor: true, category: true, amount: true } });

  const years = Array.from(new Set(expenses.map((e) => e.date.getFullYear()))).sort((a, b) => b - a);

  type Acc = { total: number; byCategory: Record<string, number>; byVendor: Record<string, number> };
  const sections: Record<Section, Acc> = {
    cogs: { total: 0, byCategory: {}, byVendor: {} },
    opex: { total: 0, byCategory: {}, byVendor: {} },
    capfin: { total: 0, byCategory: {}, byVendor: {} },
  };
  let grand = 0;

  for (const e of expenses) {
    const s = sectionOf(e.category);
    const acc = sections[s];
    acc.total += e.amount;
    acc.byCategory[e.category] = (acc.byCategory[e.category] ?? 0) + e.amount;
    acc.byVendor[e.vendor] = (acc.byVendor[e.vendor] ?? 0) + e.amount;
    grand += e.amount;
  }

  const result = SECTION_ORDER.map((key) => {
    const acc = sections[key];
    const categories = Object.entries(acc.byCategory)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    const topVendors = Object.entries(acc.byVendor)
      .map(([vendor, amount]) => ({ vendor, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
    return { key, total: acc.total, share: grand ? acc.total / grand : 0, categories, topVendors };
  });

  return NextResponse.json({ ok: true, year: yearParam ? Number(yearParam) : null, years, grand, sections: result });
}
