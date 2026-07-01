import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.expense.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const body = await req.json();
  const data: Record<string, unknown> = {};
  if (body.date) data.date = new Date(body.date);
  if (body.vendor !== undefined) data.vendor = String(body.vendor).slice(0, 200);
  if (body.category !== undefined) data.category = String(body.category);
  if (body.amount !== undefined) data.amount = Number(body.amount);
  if (body.vatAmount !== undefined) data.vatAmount = Number(body.vatAmount) || 0;
  if (body.taxType !== undefined) data.taxType = String(body.taxType);
  if (body.note !== undefined) data.note = body.note ? String(body.note).slice(0, 1000) : null;

  const expense = await prisma.expense.update({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true, expense });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.expense.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  await prisma.expense.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
