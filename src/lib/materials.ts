/**
 * Material spend trackers — answer "how much did I pay for <material> this period?".
 *
 * The transaction GL notes are generic accounting lines, so a material is identified
 * from the vendor name + the vendor rule's item description (and, for raw materials
 * logged as stock, the stock item name). Matching is space-insensitive because vendor
 * names are spelled inconsistently (e.g. "ลี้หย่งฮั้ว สตีล" vs "ลี้หย่งฮั้วสตีล").
 *
 * Tune the keyword lists below to fit the factory's real buying patterns.
 */
export type MaterialTracker = {
  key: string;
  th: string;
  en: string;
  emoji: string;
  includeAll?: string[]; // ALL of these must appear
  includeAny?: string[]; // ANY of these must appear
  exclude?: string[]; // NONE of these may appear
  vendorAny?: string[]; // OR: vendor name contains any of these
  sources: ('expense' | 'stock')[];
};

export const MATERIAL_TRACKERS: MaterialTracker[] = [
  {
    key: 'wire_steel',
    th: 'ค่าลวดเหล็ก',
    en: 'Steel wire',
    emoji: '🧵',
    includeAny: ['ลวด', 'เหล็กลวด'],
    exclude: ['กัลวา', 'ชุบ'],
    sources: ['expense', 'stock'],
  },
  {
    key: 'wire_galv',
    th: 'ค่าลวดกัลวาไนซ์',
    en: 'Galvanized wire',
    emoji: '🪢',
    includeAll: ['ลวด', 'กัลวา'],
    sources: ['expense', 'stock'],
  },
  {
    key: 'galv_service',
    th: 'ค่าชุบกัลวาไนซ์',
    en: 'Galvanizing service',
    emoji: '⚗️',
    includeAll: ['กัลวา'],
    exclude: ['ลวด'],
    sources: ['expense'],
  },
  {
    key: 'rebar_rungtawee',
    th: 'ค่าเหล็กเส้น (รุ่งทวี)',
    en: 'Rebar (Rung Tawee)',
    emoji: '🏗️',
    vendorAny: ['รุ่งทวี'],
    sources: ['expense', 'stock'],
  },
];

export function normDespace(s: string | null | undefined) {
  return (s || '').replace(/\s+/g, '').toLowerCase();
}

/** Does an enriched (despaced) text + vendor match this tracker? */
export function matchesTracker(tr: MaterialTracker, text: string, vendorNorm: string): boolean {
  const has = (k: string) => text.includes(normDespace(k));
  let included = false;
  if (tr.vendorAny?.some((k) => vendorNorm.includes(normDespace(k)))) included = true;
  if (!included && tr.includeAll && tr.includeAll.every(has)) included = true;
  if (!included && tr.includeAny && tr.includeAny.some(has)) included = true;
  if (!included) return false;
  if (tr.exclude?.some(has)) return false;
  return true;
}
