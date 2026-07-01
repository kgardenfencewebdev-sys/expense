import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { userCategoryKeys } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.vendorRule.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.pattern !== undefined) data.pattern = String(body.pattern).trim();
  if (body.matchType !== undefined) data.matchType = body.matchType === 'contains' ? 'contains' : 'exact';
  if (body.category !== undefined && (await userCategoryKeys(user.id)).has(body.category)) data.category = body.category;
  if (body.note !== undefined) data.note = body.note ? String(body.note).slice(0, 300) : null;
  if (body.priority !== undefined) data.priority = Number(body.priority) || 0;
  if (body.enabled !== undefined) data.enabled = Boolean(body.enabled);

  const rule = await prisma.vendorRule.update({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true, rule });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.vendorRule.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  await prisma.vendorRule.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
