import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';

const COOKIE = 'session';
const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET || 'dev-secret-change-me',
);

// `id` is the DATA scope (the shared workspace owner) — every data query keys off it,
// so teammates sharing a workspace all read/write the same books. `authId` is the real
// logged-in account, used only where identity matters (account settings, admin self-guards).
export type SessionUser = { id: string; authId: string; email: string; name: string | null; locale: string; role: string };

export async function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secret);

  cookies().set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function destroySession() {
  cookies().set(COOKIE, '', { path: '/', maxAge: 0 });
}

/** Returns the logged-in user, or null. Safe to call in server components & route handlers. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = cookies().get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret);
    const uid = payload.uid as string;
    if (!uid) return null;
    const user = await prisma.user.findUnique({
      where: { id: uid },
      select: { id: true, email: true, name: true, locale: true, role: true, workspaceId: true },
    });
    if (!user) return null;
    // Data scope = the shared workspace owner (fallback to self); authId = the real account.
    return {
      id: user.workspaceId ?? user.id,
      authId: user.id,
      email: user.email,
      name: user.name,
      locale: user.locale,
      role: user.role,
    };
  } catch {
    return null;
  }
}
