import { CATEGORIES } from './categories';

/**
 * The factory owner wants every cost rolled up into 3 sections so they can see
 * "which bucket do I pay the most" — and COGS is the one to attack first.
 *
 * The chart of accounts has 4 groups (cogs | opex | asset | finance); we fold
 * asset + finance into one "capital & financing" section to land on exactly 3.
 */
export type Section = 'cogs' | 'opex' | 'capfin';

export const SECTION_ORDER: Section[] = ['cogs', 'opex', 'capfin'];

const GROUP_TO_SECTION: Record<string, Section> = {
  cogs: 'cogs',
  opex: 'opex',
  asset: 'capfin',
  finance: 'capfin',
};

const CATEGORY_SECTION: Record<string, Section> = Object.fromEntries(
  CATEGORIES.map((c) => [c.key, GROUP_TO_SECTION[c.group] ?? 'opex']),
);

/** Which of the 3 sections a category key belongs to (defaults to opex). */
export function sectionOf(categoryKey: string): Section {
  return CATEGORY_SECTION[categoryKey] ?? 'opex';
}

export const SECTION_META: Record<Section, { emoji: string; tone: string }> = {
  cogs: { emoji: '🏭', tone: 'amber' },
  opex: { emoji: '🧾', tone: 'sky' },
  capfin: { emoji: '🏦', tone: 'violet' },
};
