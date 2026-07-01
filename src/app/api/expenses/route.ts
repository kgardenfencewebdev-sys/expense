import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category');
  const month = searchParams.get('month'); // YYYY-MM
  const year = searchParams.get('year'); // YYYY
  const q = searchParams.get('q');

  const where: Record<string, unknown> = { userId: user.id };
  if (category && category !== 'all') where.category = category;
  if (q) where.vendor = { contains: q };
  if (year && !month) {
    const y = Number(year);
    if (y) where.date = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) };
  }
  if (month) {
    const [y, m] = month.split('-').map(Number);
    if (y && m) {
      where.date = { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) };
    }
  }

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: 'desc' },
    take: 2000,
  });
  return NextResponse.json({ ok: true, expenses });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const amount = Number(body.amount);
    if (!body.vendor || !Number.isFinite(amount)) {
      return NextResponse.json({ ok: false, error: 'Vendor and amount are required.' }, { status: 400 });
    }

    const expense = await prisma.expense.create({
      data: {
        userId: user.id,
        date: body.date ? new Date(body.date) : new Date(),
        vendor: String(body.vendor).slice(0, 200),
        category: String(body.category || 'other'),
        amount,
        vatAmount: Number(body.vatAmount) || 0,
        taxType: String(body.taxType || 'none'),
        note: body.note ? String(body.note).slice(0, 1000) : null,
        receiptUrl: body.receiptUrl ? String(body.receiptUrl) : null,
        source: body.source === 'scan' ? 'scan' : 'manual',
      },
    });
    return NextResponse.json({ ok: true, expense });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
