import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, createSession } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const { email, password, name, locale } = await req.json();
    if (!email || !password || String(password).length < 6) {
      return NextResponse.json(
        { ok: false, error: 'Email and a password of at least 6 characters are required.' },
        { status: 400 },
      );
    }

    const existing = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });
    if (existing) {
      return NextResponse.json({ ok: false, error: 'Email already registered.' }, { status: 409 });
    }

    const user = await prisma.user.create({
      data: {
        email: String(email).toLowerCase(),
        password: await hashPassword(String(password)),
        name: name ? String(name) : null,
        locale: locale === 'en' ? 'en' : 'th',
      },
    });

    await createSession(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
