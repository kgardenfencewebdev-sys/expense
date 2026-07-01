import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { parseCSVObjects } from '@/lib/csv';
import { userCategoryKeys } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { csv } = await req.json();
  if (!csv || typeof csv !== 'string') {
    return NextResponse.json({ ok: false, error: 'No CSV provided.' }, { status: 400 });
  }

  const rows = parseCSVObjects(csv);
  if (!rows.length) {
    return NextResponse.json({ ok: false, error: 'No rows found. Expected a header row with: pattern, category.' }, { status: 400 });
  }

  const keys = await userCategoryKeys(user.id);
  const existing = await prisma.vendorRule.findMany({ where: { userId: user.id } });
  const seen = new Map(existing.map((r) => [`${r.pattern.toLowerCase()}::${r.matchType}`, r.id]));

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of rows) {
    const pattern = (row.pattern || row['vendor'] || row['ชื่อผู้ขาย'] || '').trim();
    const category = (row.category || row['หมวด'] || '').trim();
    const matchType = (row.matchtype || '').toLowerCase() === 'contains' ? 'contains' : 'exact';
    if (!pattern || !keys.has(category)) {
      skipped++;
      continue;
    }
    const note = row.note || null;
    const priority = Number(row.priority) || 0;
    const enabled = row.enabled === undefined ? true : !['0', 'false', 'no', ''].includes(row.enabled.toLowerCase());

    const dupId = seen.get(`${pattern.toLowerCase()}::${matchType}`);
    if (dupId) {
      await prisma.vendorRule.update({ where: { id: dupId }, data: { category, note, priority, enabled } });
      updated++;
    } else {
      const r = await prisma.vendorRule.create({
        data: { userId: user.id, pattern, matchType, category, note, priority, enabled },
      });
      seen.set(`${pattern.toLowerCase()}::${matchType}`, r.id);
      created++;
    }
  }

  return NextResponse.json({ ok: true, created, updated, skipped, total: rows.length });
}
