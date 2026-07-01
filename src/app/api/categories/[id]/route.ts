import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.category.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.th !== undefined) data.th = String(body.th).trim();
  if (body.en !== undefined) data.en = String(body.en).trim();
  if (body.emoji !== undefined) data.emoji = String(body.emoji).slice(0, 8);
  if (body.group !== undefined && ['cogs', 'opex', 'asset', 'finance'].includes(body.group)) data.group = body.group;
  if (body.enabled !== undefined) data.enabled = Boolean(body.enabled);
  if (body.sort !== undefined) data.sort = Number(body.sort) || 0;

  const cat = await prisma.category.update({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true, category: cat });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.category.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  // Built-ins can be disabled but not deleted, to keep historical data labelled.
  if (existing.builtin) {
    return NextResponse.json({ ok: false, error: 'Built-in categories can be disabled, not deleted.' }, { status: 400 });
  }
  await prisma.category.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
