import { prisma } from './prisma';
import { CATEGORIES } from './categories';

/** Ensure the user has their category set; seed from built-in defaults on first use,
 *  and add any built-in categories introduced since (idempotent, keeps edits intact). */
export async function ensureCategories(userId: string) {
  const existing = await prisma.category.findMany({ where: { userId }, select: { key: true } });
  const have = new Set(existing.map((c) => c.key));
  const missing = CATEGORIES.filter((c) => !have.has(c.key));
  if (missing.length === 0) return;

  await prisma.category.createMany({
    data: missing.map((c) => ({
      userId,
      key: c.key,
      th: c.th,
      en: c.en,
      emoji: c.emoji,
      group: c.group,
      sort: CATEGORIES.findIndex((x) => x.key === c.key),
      builtin: true,
    })),
  });
}

export async function getUserCategories(userId: string) {
  await ensureCategories(userId);
  return prisma.category.findMany({ where: { userId }, orderBy: { sort: 'asc' } });
}

export async function userCategoryKeys(userId: string): Promise<Set<string>> {
  const cats = await getUserCategories(userId);
  return new Set(cats.map((c) => c.key));
}
