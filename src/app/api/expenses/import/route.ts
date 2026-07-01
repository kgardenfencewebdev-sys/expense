import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { parseCSVObjects } from '@/lib/csv';
import { userCategoryKeys } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';

/**
 * Import expenses from a CSV with the same headers we export
 * (Date, Vendor, Category, Amount, VAT, TaxType, Note, Source) — case-insensitive,
 * Thai header aliases accepted. Unknown categories fall back to 'other'.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const { csv } = await req.json();
  if (!csv || typeof csv !== 'string') {
    return NextResponse.json({ ok: false, error: 'No CSV provided.' }, { status: 400 });
  }

  const rows = parseCSVObjects(csv);
  if (!rows.length) {
    return NextResponse.json(
      { ok: false, error: 'No rows found. Expected headers: Date, Vendor, Category, Amount, VAT, TaxType, Note.' },
      { status: 400 },
    );
  }

  const keys = await userCategoryKeys(user.id);
  let created = 0;
  let skipped = 0;
  const fallbacks: string[] = [];

  for (const row of rows) {
    const vendor = (row.vendor || row['ผู้ขาย'] || row['ชื่อผู้ขาย'] || '').trim();
    const amount = Number((row.amount || row['จำนวนเงิน'] || '').replace(/[, ]/g, ''));
    if (!vendor || !Number.isFinite(amount)) {
      skipped++;
      continue;
    }

    const rawCat = (row.category || row['หมวด'] || row['หมวดหมู่'] || '').trim();
    let category = 'other';
    if (keys.has(rawCat)) {
      category = rawCat;
    } else if (rawCat) {
      fallbacks.push(`${vendor} → "${rawCat}"`);
    }

    const dateStr = (row.date || row['วันที่'] || '').trim();
    const date = dateStr && !Number.isNaN(Date.parse(dateStr)) ? new Date(dateStr) : new Date();
    const vatAmount = Number((row.vat || row['ภาษี'] || '0').replace(/[, ]/g, '')) || 0;
    const taxTypeRaw = (row.taxtype || '').toLowerCase();
    const taxType = ['vat7', 'wht3', 'none'].includes(taxTypeRaw) ? taxTypeRaw : vatAmount > 0 ? 'vat7' : 'none';
    const note = (row.note || row['หมายเหตุ'] || '').trim() || null;
    const source = (row.source || '').toLowerCase() === 'scan' ? 'scan' : 'manual';

    await prisma.expense.create({
      data: {
        userId: user.id,
        date,
        vendor: vendor.slice(0, 200),
        category,
        amount,
        vatAmount,
        taxType,
        note: note ? note.slice(0, 1000) : null,
        source,
      },
    });
    created++;
  }

  return NextResponse.json({ ok: true, created, skipped, total: rows.length, fallbacks: fallbacks.slice(0, 20) });
}
