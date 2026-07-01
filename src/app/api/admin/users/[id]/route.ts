import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, hashPassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 }) };
  if (user.role !== 'admin') return { error: NextResponse.json({ ok: false, error: 'Admin only' }, { status: 403 }) };
  return { user };
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { user, error } = await requireAdmin();
  if (error) return error;

  const b = await req.json();
  const data: Record<string, unknown> = {};
  if (b.role === 'admin' || b.role === 'user') {
    // don't let an admin demote themselves and risk lockout — keep it simple: block self role change
    if (params.id === user!.authId && b.role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'You cannot demote yourself.' }, { status: 400 });
    }
    data.role = b.role;
  }
  if (b.newPassword) {
    if (String(b.newPassword).length < 6) {
      return NextResponse.json({ ok: false, error: 'Password must be at least 6 characters.' }, { status: 400 });
    }
    data.password = await hashPassword(String(b.newPassword));
  }
  if (b.name !== undefined) data.name = b.name ? String(b.name) : null;

  await prisma.user.update({ where: { id: params.id }, data });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const { user, error } = await requireAdmin();
  if (error) return error;
  if (params.id === user!.authId) {
    return NextResponse.json({ ok: false, error: 'You cannot delete yourself.' }, { status: 400 });
  }
  await prisma.user.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
