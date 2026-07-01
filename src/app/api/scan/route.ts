import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { matchRule } from '@/lib/rules';
import { getUserCategories } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { ok: false, error: 'ANTHROPIC_API_KEY is not set. Add it to .env to enable bill scanning.' },
      { status: 503 },
    );
  }

  try {
    const { imageBase64, mediaType } = await req.json();
    if (!imageBase64) {
      return NextResponse.json({ ok: false, error: 'No image provided.' }, { status: 400 });
    }
    const media = ALLOWED.includes(mediaType) ? mediaType : 'image/jpeg';

    const userCats = await getUserCategories(user.id);
    const enabledCats = userCats.filter((c) => c.enabled);
    const categoryList = enabledCats.map((c) => `${c.key} (${c.en}/${c.th})`).join(', ');
    const prompt = `You are an expert bookkeeping assistant reading a Thai or English receipt/bill (ใบเสร็จ/บิล).
Extract the expense data and respond with ONLY a JSON object (no markdown, no prose) of this exact shape:
{
  "vendor": string,          // store / seller name. Thai is fine.
  "date": string,            // ISO date "YYYY-MM-DD". Use the receipt date; if absent use "".
  "amount": number,          // grand total INCLUDING VAT, in the receipt currency
  "vatAmount": number,       // VAT / ภาษีมูลค่าเพิ่ม amount; 0 if none shown
  "currency": string,        // ISO code, e.g. "THB"
  "category": string,        // best fit from: ${categoryList}
  "note": string             // short description of items/purpose, may be empty
}
Rules: numbers must be plain numbers (no commas or currency symbols). If a field is unknown use "" for strings and 0 for numbers. Output JSON only.`;

    const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', source: { type: 'base64', media_type: media, data: imageBase64 } },
              { type: 'text', text: prompt },
            ],
          },
        ],
      }),
    });

    if (!aiRes.ok) {
      const err = await aiRes.text();
      return NextResponse.json({ ok: false, error: `AI error: ${err}` }, { status: 502 });
    }

    const aiJson = (await aiRes.json()) as { content: Array<{ type: string; text?: string }> };
    const text = aiJson.content.find((c) => c.type === 'text')?.text ?? '';

    // Be tolerant: pull the first {...} block in case the model adds stray text.
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      return NextResponse.json({ ok: false, error: 'Could not read the bill. Try a clearer photo.' }, { status: 422 });
    }
    const parsed = JSON.parse(match[0]);
    const validKeys = new Set(enabledCats.map((c) => c.key));

    const vendor = String(parsed.vendor || '');
    let category = validKeys.has(parsed.category) ? parsed.category : 'other';

    // A vendor rule (ตั้ง rule ว่าเจ้านี้ลงหมวดไหน) overrides the AI's guess.
    let appliedRule: { pattern: string; matchType: string } | null = null;
    if (vendor) {
      const rules = await prisma.vendorRule.findMany({ where: { userId: user.id, enabled: true } });
      const hit = matchRule(vendor, rules);
      if (hit) {
        category = hit.category;
        appliedRule = { pattern: hit.pattern, matchType: hit.matchType };
      }
    }

    const result = {
      vendor,
      date: /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : '',
      amount: Number(parsed.amount) || 0,
      vatAmount: Number(parsed.vatAmount) || 0,
      currency: String(parsed.currency || 'THB'),
      category,
      note: String(parsed.note || ''),
      appliedRule,
    };

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
