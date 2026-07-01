import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { monthKey } from '@/lib/money';
import { monthsWindow } from '@/lib/range';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  // range = number of trailing months to show (1 | 6 | 12). Defaults to 12.
  const range = Math.max(1, Number(new URL(req.url).searchParams.get('range')) || 12);

  // Anchor the window to the latest transaction so the report always shows data.
  const latest = await prisma.expense.findFirst({
    where: { userId: user.id },
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  const anchor = latest?.date ?? new Date();
  const { gte, lt, months } = monthsWindow(anchor, range);

  const rows = await prisma.expense.findMany({
    where: { userId: user.id, date: { gte, lt } },
    select: { date: true, category: true, amount: true },
  });

  // matrix[category][YYYY-MM] = total
  const matrix: Record<string, Record<string, number>> = {};
  const catTotal: Record<string, number> = {};
  const monthTotal: Record<string, number> = {};

  for (const e of rows) {
    const mk = monthKey(e.date);
    matrix[e.category] ??= {};
    matrix[e.category][mk] = (matrix[e.category][mk] ?? 0) + e.amount;
    catTotal[e.category] = (catTotal[e.category] ?? 0) + e.amount;
    monthTotal[mk] = (monthTotal[mk] ?? 0) + e.amount;
  }

  const categories = Object.keys(catTotal).sort((a, b) => catTotal[b] - catTotal[a]);
  const grand = Object.values(catTotal).reduce((s, v) => s + v, 0);

  return NextResponse.json({
    ok: true,
    report: { rangeMonths: range, months, categories, matrix, catTotal, monthTotal, grand },
  });
}
