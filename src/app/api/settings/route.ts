import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const settings =
    (await prisma.settings.findUnique({ where: { userId: user.id } })) ??
    (await prisma.settings.create({ data: { userId: user.id } }));
  return NextResponse.json({ ok: true, settings });
}

export async function PUT(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const b = await req.json();
  const data = {
    companyName: b.companyName ? String(b.companyName).slice(0, 200) : null,
    taxId: b.taxId ? String(b.taxId).slice(0, 30) : null,
    vatRate: Number.isFinite(Number(b.vatRate)) ? Number(b.vatRate) : 7,
    whtRate: Number.isFinite(Number(b.whtRate)) ? Number(b.whtRate) : 3,
    fiscalStartMonth: Math.min(12, Math.max(1, Number(b.fiscalStartMonth) || 1)),
  };

  const settings = await prisma.settings.upsert({
    where: { userId: user.id },
    update: data,
    create: { userId: user.id, ...data },
  });
  return NextResponse.json({ ok: true, settings });
}
