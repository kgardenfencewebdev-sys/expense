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

  const rules = await prisma.vendorRule.findMany({
    where: { userId: user.id },
    orderBy: [{ priority: 'desc' }, { pattern: 'asc' }],
  });

  const header = ['pattern', 'matchType', 'category', 'note', 'priority', 'enabled'];
  const lines = [header.join(',')];
  for (const r of rules) {
    lines.push(
      [r.pattern, r.matchType, r.category, r.note ?? '', r.priority, r.enabled ? '1' : '0'].map(cell).join(','),
    );
  }

  const body = '﻿' + lines.join('\n');
  return new NextResponse(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="vendor-rules-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
