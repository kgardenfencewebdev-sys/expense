import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { getUserCategories } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  const categories = await getUserCategories(user.id);
  return NextResponse.json({ ok: true, categories });
}

function slug(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30) || `cat_${Math.abs(hash(s))}`
  );
}
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const th = String(body.th || '').trim();
  const en = String(body.en || '').trim();
  if (!th && !en) return NextResponse.json({ ok: false, error: 'Name required.' }, { status: 400 });

  let key = body.key ? slug(String(body.key)) : slug(en || th);
  // ensure uniqueness per user
  const existing = await prisma.category.findUnique({ where: { userId_key: { userId: user.id, key } } });
  if (existing) key = `${key}_${Math.abs(hash(key + Date.now()))}`.slice(0, 36);

  const max = await prisma.category.aggregate({ where: { userId: user.id }, _max: { sort: true } });
  const cat = await prisma.category.create({
    data: {
      userId: user.id,
      key,
      th: th || en,
      en: en || th,
      emoji: String(body.emoji || '📌').slice(0, 8),
      group: ['cogs', 'opex', 'asset', 'finance'].includes(body.group) ? body.group : 'opex',
      sort: (max._max.sort ?? 0) + 1,
      builtin: false,
    },
  });
  return NextResponse.json({ ok: true, category: cat });
}
