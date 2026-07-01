export function formatTHB(n: number, withSymbol = true) {
  const s = new Intl.NumberFormat('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);
  return withSymbol ? `฿${s}` : s;
}

export function monthKey(d: Date | string) {
  const date = typeof d === 'string' ? new Date(d) : d;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Given a VAT-inclusive total and rate, returns the VAT portion. */
export function vatFromInclusive(total: number, rate = 0.07) {
  return Math.round((total - total / (1 + rate)) * 100) / 100;
}
