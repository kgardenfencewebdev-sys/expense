import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ ok: true, account: user });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const data: Record<string, unknown> = {};

  if (body.name !== undefined) data.name = String(body.name).slice(0, 120) || null;
  if (body.locale === 'th' || body.locale === 'en') data.locale = body.locale;
  if (body.email !== undefined) {
    const email = String(body.email).toLowerCase().trim();
    if (email && email !== user.email) {
      const taken = await prisma.user.findUnique({ where: { email } });
      if (taken) return NextResponse.json({ ok: false, error: 'Email already in use.' }, { status: 409 });
      data.email = email;
    }
  }

  // Password change requires the current password.
  if (body.newPassword) {
    if (String(body.newPassword).length < 6) {
      return NextResponse.json({ ok: false, error: 'New password must be at least 6 characters.' }, { status: 400 });
    }
    const full = await prisma.user.findUnique({ where: { id: user.authId } });
    if (!full || !(await verifyPassword(String(body.currentPassword || ''), full.password))) {
      return NextResponse.json({ ok: false, error: 'Current password is incorrect.' }, { status: 400 });
    }
    data.password = await hashPassword(String(body.newPassword));
  }

  await prisma.user.update({ where: { id: user.authId }, data });
  return NextResponse.json({ ok: true });
}
