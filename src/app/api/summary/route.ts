import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { monthKey } from '@/lib/money';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const now = new Date();
  const yearStart = new Date(now.getFullYear(), 0, 1);

  const all = await prisma.expense.findMany({
    where: { userId: user.id, date: { gte: yearStart } },
    orderBy: { date: 'desc' },
  });

  const thisMonth = monthKey(now);
  let totalMonth = 0;
  let totalYear = 0;
  const byCategory: Record<string, number> = {};
  const byMonth: Record<string, number> = {};

  for (const e of all) {
    totalYear += e.amount;
    if (monthKey(e.date) === thisMonth) totalMonth += e.amount;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
    const mk = monthKey(e.date);
    byMonth[mk] = (byMonth[mk] ?? 0) + e.amount;
  }

  // last 12 months series
  const months: { month: string; total: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const mk = monthKey(d);
    months.push({ month: mk, total: Math.round((byMonth[mk] ?? 0) * 100) / 100 });
  }

  const count = all.length;
  return NextResponse.json({
    ok: true,
    summary: {
      totalMonth,
      totalYear,
      count,
      avg: count ? totalYear / count : 0,
      byCategory: Object.entries(byCategory)
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total),
      byMonth: months,
      recent: all.slice(0, 6),
    },
  });
}
