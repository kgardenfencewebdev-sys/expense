import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { matchRule } from '@/lib/rules';

export const dynamic = 'force-dynamic';

export type IssueType = 'uncategorized' | 'rule_conflict';
export type ExpenseIssue = {
  types: IssueType[];
  suggested: string | null; // category key the row probably should be
  rulePattern?: string;
};

/**
 * Flag bookkeeping entries that need a human look:
 *  - uncategorized: posted to 'other'
 *  - rule_conflict: a vendor rule exists but the entry was posted elsewhere
 * Returns a map keyed by expense id plus headline counts.
 */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const month = new URL(req.url).searchParams.get('month'); // YYYY-MM, optional
  const where: Record<string, unknown> = { userId: user.id };
  if (month) {
    const [y, m] = month.split('-').map(Number);
    if (y && m) where.date = { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) };
  }

  const [expenses, rules] = await Promise.all([
    prisma.expense.findMany({ where, orderBy: { date: 'desc' }, take: 2000 }),
    prisma.vendorRule.findMany({ where: { userId: user.id, enabled: true } }),
  ]);

  const issues: Record<string, ExpenseIssue> = {};
  let uncategorized = 0;
  let ruleConflict = 0;

  for (const e of expenses) {
    const types: IssueType[] = [];
    let suggested: string | null = null;
    let rulePattern: string | undefined;

    const hit = matchRule(e.vendor, rules);
    if (hit && hit.category !== e.category) {
      types.push('rule_conflict');
      suggested = hit.category;
      rulePattern = hit.pattern;
      ruleConflict++;
    }

    if (e.category === 'other') {
      types.push('uncategorized');
      // if a rule exists it already gave us a better suggestion above
      if (!suggested && hit) suggested = hit.category;
      uncategorized++;
    }

    if (types.length) issues[e.id] = { types, suggested, rulePattern };
  }

  return NextResponse.json({
    ok: true,
    issues,
    summary: { total: expenses.length, flagged: Object.keys(issues).length, uncategorized, ruleConflict },
  });
}
