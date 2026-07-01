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

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      locale: true,
      createdAt: true,
      _count: { select: { expenses: true } },
    },
  });
  return NextResponse.json({ ok: true, users });
}

export async function POST(req: NextRequest) {
  const { error } = await requireAdmin();
  if (error) return error;

  const b = await req.json();
  const email = String(b.email || '').toLowerCase().trim();
  const password = String(b.password || '');
  if (!email || password.length < 6) {
    return NextResponse.json({ ok: false, error: 'Email and a 6+ char password required.' }, { status: 400 });
  }
  if (await prisma.user.findUnique({ where: { email } })) {
    return NextResponse.json({ ok: false, error: 'Email already registered.' }, { status: 409 });
  }
  const u = await prisma.user.create({
    data: {
      email,
      password: await hashPassword(password),
      name: b.name ? String(b.name) : null,
      role: b.role === 'admin' ? 'admin' : 'user',
    },
  });
  return NextResponse.json({ ok: true, id: u.id });
}
