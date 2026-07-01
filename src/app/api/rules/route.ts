import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { userCategoryKeys } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const rules = await prisma.vendorRule.findMany({
    where: { userId: user.id },
    orderBy: [{ priority: 'desc' }, { pattern: 'asc' }],
  });
  return NextResponse.json({ ok: true, rules });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const pattern = String(body.pattern || '').trim();
  const category = String(body.category || '');
  const keys = await userCategoryKeys(user.id);
  if (!pattern || !keys.has(category)) {
    return NextResponse.json({ ok: false, error: 'Pattern and a valid category are required.' }, { status: 400 });
  }

  const rule = await prisma.vendorRule.create({
    data: {
      userId: user.id,
      pattern,
      matchType: body.matchType === 'contains' ? 'contains' : 'exact',
      category,
      note: body.note ? String(body.note).slice(0, 300) : null,
      priority: Number(body.priority) || 0,
    },
  });
  return NextResponse.json({ ok: true, rule });
}
