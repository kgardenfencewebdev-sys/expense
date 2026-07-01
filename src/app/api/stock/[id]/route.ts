import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.stockItem.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const b = await req.json();
  const data: Record<string, unknown> = {};
  if (b.name !== undefined) data.name = String(b.name).slice(0, 200);
  if (b.sku !== undefined) data.sku = b.sku ? String(b.sku).slice(0, 60) : null;
  if (b.unit !== undefined) data.unit = String(b.unit).slice(0, 20) || 'ชิ้น';
  if (b.quantity !== undefined) data.quantity = Number(b.quantity) || 0;
  if (b.unitCost !== undefined) data.unitCost = Number(b.unitCost) || 0;
  if (b.purchaseDate !== undefined) data.purchaseDate = new Date(b.purchaseDate);
  if (b.note !== undefined) data.note = b.note ? String(b.note).slice(0, 500) : null;

  const item = await prisma.stockItem.update({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true, item });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const existing = await prisma.stockItem.findUnique({ where: { id: params.id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  await prisma.stockItem.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
