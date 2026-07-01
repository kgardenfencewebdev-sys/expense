export type RuleLike = {
  id?: string;
  pattern: string;
  matchType: string; // 'exact' | 'contains'
  category: string;
  priority?: number;
  enabled?: boolean;
};

function norm(s: string) {
  return s.trim().toLowerCase();
}

/**
 * Pick the best-matching rule for a vendor name.
 * Exact match beats contains; then higher priority; then longer (more specific) pattern.
 */
export function matchRule<T extends RuleLike>(vendor: string, rules: T[]): T | null {
  const v = norm(vendor);
  if (!v) return null;

  let best: T | null = null;
  let bestScore = -1;

  for (const r of rules) {
    if (r.enabled === false) continue;
    const p = norm(r.pattern);
    if (!p) continue;

    let kind = -1;
    if (r.matchType === 'exact') {
      if (v === p) kind = 2;
    } else if (v.includes(p)) {
      kind = 1;
    }
    if (kind < 0) continue;

    // score: matchType weight dominates, then priority, then pattern length
    const score = kind * 1_000_000 + (r.priority ?? 0) * 1000 + p.length;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}
