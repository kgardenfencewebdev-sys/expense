import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { matchRule } from '@/lib/rules';
import { getUserCategories } from '@/lib/categories-db';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Decide a category for a vendor.
 *  1) A vendor rule wins outright  -> { source: 'rule' } (safe to auto-apply)
 *  2) No rule + Claude available   -> { source: 'ai' }   (UI must wait for approval)
 *  3) Nothing                      -> { source: 'none' }
 *
 * This endpoint NEVER writes anything; applying a suggestion is the caller's choice.
 */
export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const vendor = String(body.vendor || '').trim();
  const note = String(body.note || '').trim();
  const amount = Number(body.amount) || 0;
  if (!vendor) return NextResponse.json({ ok: true, source: 'none', category: null });

  // 1) Rule match — deterministic, trusted.
  const rules = await prisma.vendorRule.findMany({ where: { userId: user.id, enabled: true } });
  const hit = matchRule(vendor, rules);
  if (hit) {
    return NextResponse.json({
      ok: true,
      source: 'rule',
      category: hit.category,
      pattern: hit.pattern,
      matchType: hit.matchType,
    });
  }

  // 2) AI fallback — only suggests, the UI gates it behind an Approve button.
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ ok: true, source: 'none', category: null });
  }

  const cats = (await getUserCategories(user.id)).filter((c) => c.enabled);
  const validKeys = new Set(cats.map((c) => c.key));
  const list = cats.map((c) => `${c.key} = ${c.th} / ${c.en}`).join('\n');

  const prompt = `You are a Thai SME bookkeeping assistant for a factory that makes wire, fencing and ventilation products.
Pick the single best expense category for this purchase. Reply with ONLY a JSON object:
{ "category": "<one key from the list>", "confidence": 0-1, "reason": "<short Thai reason>" }

Categories (key = Thai / English):
${list}

Vendor: ${vendor}
${note ? `Memo / items: ${note}` : ''}${amount ? `\nAmount: ${amount} THB` : ''}

Choose the most specific category. Output JSON only.`;

  try {
    const aiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 256,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!aiRes.ok) {
      return NextResponse.json({ ok: true, source: 'none', category: null });
    }
    const aiJson = (await aiRes.json()) as { content: Array<{ type: string; text?: string }> };
    const text = aiJson.content.find((c) => c.type === 'text')?.text ?? '';
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return NextResponse.json({ ok: true, source: 'none', category: null });
    const parsed = JSON.parse(m[0]);
    const category = validKeys.has(parsed.category) ? parsed.category : 'other';
    return NextResponse.json({
      ok: true,
      source: 'ai',
      category,
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
      reason: String(parsed.reason || ''),
    });
  } catch {
    return NextResponse.json({ ok: true, source: 'none', category: null });
  }
}
