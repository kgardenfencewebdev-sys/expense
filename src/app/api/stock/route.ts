import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function rangeFor(mode: string | null, period: string | null): { gte: Date; lt: Date } | null {
  if (!period) return null;
  if (mode === 'year') {
    const y = Number(period);
    if (!y) return null;
    return { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) };
  }
  // month: YYYY-MM
  const [y, m] = period.split('-').map(Number);
  if (!y || !m) return null;
  return { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const range = rangeFor(searchParams.get('mode'), searchParams.get('period'));

  const items = await prisma.stockItem.findMany({
    where: { userId: user.id, ...(range ? { purchaseDate: range } : {}) },
    orderBy: { purchaseDate: 'desc' },
  });

  // distinct years present, for the year picker
  const allDates = await prisma.stockItem.findMany({
    where: { userId: user.id },
    select: { purchaseDate: true },
  });
  const years = Array.from(new Set(allDates.map((d) => d.purchaseDate.getFullYear()))).sort((a, b) => b - a);

  return NextResponse.json({ ok: true, items, years });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const b = await req.json();
  const name = String(b.name || '').trim();
  if (!name) return NextResponse.json({ ok: false, error: 'Item name required.' }, { status: 400 });

  const item = await prisma.stockItem.create({
    data: {
      userId: user.id,
      name: name.slice(0, 200),
      sku: b.sku ? String(b.sku).slice(0, 60) : null,
      unit: b.unit ? String(b.unit).slice(0, 20) : 'ชิ้น',
      quantity: Number(b.quantity) || 0,
      unitCost: Number(b.unitCost) || 0, // direct cost (COGS)
      purchaseDate: b.purchaseDate ? new Date(b.purchaseDate) : new Date(),
      note: b.note ? String(b.note).slice(0, 500) : null,
    },
  });
  return NextResponse.json({ ok: true, item });
}
