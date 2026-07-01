/**
 * A rolling window of the last N calendar months, anchored to `anchor`
 * (normally the latest transaction date so the report always lands on real data).
 * Returns a Prisma date filter [gte, lt) and the list of YYYY-MM month keys.
 */
export function monthsWindow(anchor: Date, n: number) {
  const count = Math.max(1, n);
  const endMonth = new Date(anchor.getFullYear(), anchor.getMonth(), 1); // 1st of anchor month
  const start = new Date(endMonth.getFullYear(), endMonth.getMonth() - (count - 1), 1);
  const lt = new Date(endMonth.getFullYear(), endMonth.getMonth() + 1, 1); // 1st of next month
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return { gte: start, lt, months };
}

export const RANGE_OPTIONS = [1, 6, 12] as const;
export type RangeMonths = (typeof RANGE_OPTIONS)[number];
