import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { matchRule } from '@/lib/rules';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const vendor = new URL(req.url).searchParams.get('vendor') || '';
  if (!vendor.trim()) return NextResponse.json({ ok: true, match: null });

  const rules = await prisma.vendorRule.findMany({ where: { userId: user.id, enabled: true } });
  const hit = matchRule(vendor, rules);
  return NextResponse.json({
    ok: true,
    match: hit ? { category: hit.category, pattern: hit.pattern, matchType: hit.matchType } : null,
  });
}
