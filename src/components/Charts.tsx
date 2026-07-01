'use client';

import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatTHB } from '@/lib/money';
import { useI18n } from './LanguageProvider';
import { useCategories } from './CategoryProvider';

const COLORS = ['#1e9e57', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#64748b'];

export function CategoryPie({
  data,
  onSlice,
}: {
  data: { category: string; total: number }[];
  onSlice?: (category: string) => void;
}) {
  const { locale } = useI18n();
  const { label } = useCategories();
  const rows = data.map((d) => ({ name: label(d.category, locale), value: d.total, category: d.category }));
  if (!data.length) return null;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie
          data={rows}
          dataKey="value"
          nameKey="name"
          innerRadius={55}
          outerRadius={90}
          paddingAngle={2}
          onClick={onSlice ? (e: { category?: string }) => e?.category && onSlice(e.category) : undefined}
          className={onSlice ? 'cursor-pointer' : undefined}
        >
          {rows.map((_, i) => (
            <Cell key={i} fill={COLORS[i % COLORS.length]} />
          ))}
        </Pie>
        <Tooltip formatter={(v: number) => formatTHB(v)} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function MonthBar({ data }: { data: { month: string; total: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ left: -10, right: 10, top: 10 }}>
        <XAxis dataKey="month" tickFormatter={(m: string) => m.slice(5)} fontSize={11} stroke="#94a3b8" />
        <YAxis tickFormatter={(v: number) => (v >= 1000 ? `${v / 1000}k` : String(v))} fontSize={11} stroke="#94a3b8" />
        <Tooltip formatter={(v: number) => formatTHB(v)} />
        <Bar dataKey="total" fill="#1e9e57" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
