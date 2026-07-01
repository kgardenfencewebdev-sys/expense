import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function csvCell(v: unknown) {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const rows = await prisma.expense.findMany({
    where: { userId: user.id },
    orderBy: { date: 'desc' },
  });

  const header = ['Date', 'Vendor', 'Category', 'Amount', 'VAT', 'TaxType', 'Note', 'Source'];
  const lines = [header.join(',')];
  for (const e of rows) {
    lines.push(
      [
        e.date.toISOString().slice(0, 10),
        e.vendor,
        e.category,
        e.amount,
        e.vatAmount,
        e.taxType,
        e.note ?? '',
        e.source,
      ]
        .map(csvCell)
        .join(','),
    );
  }

  // BOM so Excel reads Thai (UTF-8) correctly
  const body = '﻿' + lines.join('\n');
  return new NextResponse(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="expenses-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
