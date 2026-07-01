import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const prisma = new PrismaClient();

type SeedRule = { vendor: string; items: string; category: string };
type SeedTxn = { date: string; vendor: string; gl: string; vat: number; amount: number; category: string };

function read<T>(file: string): T {
  return JSON.parse(readFileSync(join(__dirname, file), 'utf-8')) as T;
}

// A few keyword (contains) rules to showcase fuzzy matching across name variants.
const KEYWORD_RULES: { pattern: string; category: string; note: string }[] = [
  { pattern: 'กัลวาไนซ์', category: 'cogs', note: 'งานชุบกัลวาไนซ์ทุกเจ้า' },
  { pattern: 'ปตท', category: 'fuel', note: 'น้ำมันเชื้อเพลิง' },
  { pattern: 'ขนส่ง', category: 'transport', note: 'บริการขนส่ง' },
  { pattern: 'ธนาคาร', category: 'interest', note: 'ดอกเบี้ย/ค่าธรรมเนียมธนาคาร' },
  { pattern: 'ลีสซิ่ง', category: 'hire_purchase', note: 'ค่างวดเช่าซื้อ' },
];

async function main() {
  const email = 'demo@expense.app';
  const password = await bcrypt.hash('demo1234', 10);

  const user = await prisma.user.upsert({
    where: { email },
    update: { role: 'admin' },
    create: { email, name: 'K-Garden Demo', password, locale: 'th', role: 'admin' },
  });

  await prisma.expense.deleteMany({ where: { userId: user.id } });
  await prisma.vendorRule.deleteMany({ where: { userId: user.id } });

  // 1) Vendor List → exact rules (high priority)
  const rules = read<SeedRule[]>('seed-rules.json');
  for (const r of rules) {
    await prisma.vendorRule.create({
      data: { userId: user.id, pattern: r.vendor, matchType: 'exact', category: r.category, note: r.items, priority: 10 },
    });
  }
  // 2) keyword rules (lower priority so exact wins)
  for (const k of KEYWORD_RULES) {
    await prisma.vendorRule.create({
      data: { userId: user.id, pattern: k.pattern, matchType: 'contains', category: k.category, note: k.note, priority: 1 },
    });
  }

  // 3) sample transactions across months
  const txns = read<SeedTxn[]>('seed-txns.json');
  let i = 0;
  for (const tx of txns) {
    const taxType = tx.vat > 0 ? 'vat7' : 'none';
    await prisma.expense.create({
      data: {
        userId: user.id,
        date: new Date(tx.date + 'T00:00:00'),
        vendor: tx.vendor,
        category: tx.category,
        amount: tx.amount,
        vatAmount: tx.vat,
        taxType,
        note: tx.gl || null,
        source: i % 4 === 0 ? 'scan' : 'manual',
      },
    });
    i++;
  }

  // 4) stock purchases across months/years (direct cost / COGS)
  await prisma.stockItem.deleteMany({ where: { userId: user.id } });
  const STOCK: [string, string, string, string, number, number][] = [
    // date(ISO), name, sku, unit, qty, unitCost
    ['2026-06-12', 'เหล็กแผ่นดำ 4x8', 'ST-001', 'แผ่น', 80, 980],
    ['2026-06-05', 'ลวดชุบกัลวาไนซ์', 'ST-002', 'กก.', 600, 42.5],
    ['2026-06-02', 'สีกันสนิม', 'ST-010', 'ปี๊บ', 24, 850],
    ['2026-05-20', 'ท่อเหล็กกลม 2"', 'ST-003', 'เส้น', 150, 320],
    ['2026-05-08', 'BOLT/น็อต M12', 'ST-004', 'กล่อง', 40, 450],
    ['2026-05-03', 'เหล็กแผ่นดำ 4x8', 'ST-001', 'แผ่น', 60, 960],
    ['2026-04-18', 'ปูนซีเมนต์', 'ST-005', 'ถุง', 200, 145],
    ['2026-04-10', 'ลวดชุบกัลวาไนซ์', 'ST-002', 'กก.', 800, 41],
    ['2026-03-22', 'ท่อเหล็กกลม 2"', 'ST-003', 'เส้น', 100, 315],
    ['2026-03-05', 'สีกันสนิม', 'ST-010', 'ปี๊บ', 30, 820],
    ['2026-02-14', 'เหล็กแผ่นดำ 4x8', 'ST-001', 'แผ่น', 120, 940],
    ['2026-01-09', 'BOLT/น็อต M12', 'ST-004', 'กล่อง', 60, 440],
    ['2025-11-15', 'ลวดชุบกัลวาไนซ์', 'ST-002', 'กก.', 1000, 39.5],
    ['2025-09-03', 'ปูนซีเมนต์', 'ST-005', 'ถุง', 300, 140],
    ['2025-07-21', 'เหล็กแผ่นดำ 4x8', 'ST-001', 'แผ่น', 90, 910],
    ['2025-05-12', 'ท่อเหล็กกลม 2"', 'ST-003', 'เส้น', 80, 300],
  ];
  for (const [d, name, sku, unit, qty, cost] of STOCK) {
    await prisma.stockItem.create({
      data: { userId: user.id, name, sku, unit, quantity: qty, unitCost: cost, purchaseDate: new Date(d + 'T00:00:00') },
    });
  }

  console.log(`Seeded ${rules.length + KEYWORD_RULES.length} rules, ${txns.length} transactions, ${STOCK.length} stock purchases for ${email}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
