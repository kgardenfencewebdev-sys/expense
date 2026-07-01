import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function cell(v: unknown) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const items = await prisma.stockItem.findMany({ where: { userId: user.id }, orderBy: { purchaseDate: 'desc' } });
  const header = ['purchaseDate', 'name', 'sku', 'unit', 'quantity', 'unitCost', 'totalCost', 'note'];
  const lines = [header.join(',')];
  for (const it of items) {
    lines.push(
      [
        it.purchaseDate.toISOString().slice(0, 10),
        it.name,
        it.sku ?? '',
        it.unit,
        it.quantity,
        it.unitCost,
        it.quantity * it.unitCost,
        it.note ?? '',
      ]
        .map(cell)
        .join(','),
    );
  }
  const body = '﻿' + lines.join('\n');
  return new NextResponse(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="stock-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
