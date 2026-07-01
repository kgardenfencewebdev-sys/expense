'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CATEGORIES as DEFAULTS, type Category } from '@/lib/categories';

type DbCategory = Category & { id: string; enabled: boolean; builtin: boolean; sort: number };

type Ctx = {
  categories: DbCategory[]; // enabled only — for pickers
  all: DbCategory[]; // including disabled — for management + labels
  label: (key: string, locale: string) => string;
  emoji: (key: string) => string;
  reload: () => void;
  loading: boolean;
};

const fallback: DbCategory[] = DEFAULTS.map((c, i) => ({
  ...c,
  id: c.key,
  enabled: true,
  builtin: true,
  sort: i,
}));

const CategoryContext = createContext<Ctx | null>(null);

export function CategoryProvider({ children }: { children: React.ReactNode }) {
  const [all, setAll] = useState<DbCategory[]>(fallback);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/categories');
      const data = await res.json();
      if (data.ok && Array.isArray(data.categories) && data.categories.length) {
        setAll(data.categories);
      }
    } catch {
      /* keep fallback */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const map = Object.fromEntries(all.map((c) => [c.key, c]));
  const label = (key: string, locale: string) => {
    const c = map[key];
    if (!c) return key;
    return locale === 'en' ? c.en : c.th;
  };
  const emoji = (key: string) => map[key]?.emoji ?? '📌';

  return (
    <CategoryContext.Provider
      value={{ categories: all.filter((c) => c.enabled), all, label, emoji, reload, loading }}
    >
      {children}
    </CategoryContext.Provider>
  );
}

export function useCategories() {
  const ctx = useContext(CategoryContext);
  if (!ctx) throw new Error('useCategories must be used within CategoryProvider');
  return ctx;
}
