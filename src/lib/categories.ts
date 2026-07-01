export type Category = { key: string; th: string; en: string; emoji: string; group: 'cogs' | 'opex' | 'asset' | 'finance' };

// K-Garden chart of accounts (derived from FlowAccount expense data).
// These are the built-in defaults; each account gets its own editable copy in the DB.
export const CATEGORIES: Category[] = [
  { key: 'cogs', th: 'ต้นทุนการผลิต', en: 'COGS', emoji: '🏭', group: 'cogs' },
  { key: 'supplies', th: 'วัสดุสิ้นเปลือง', en: 'Factory Supplies', emoji: '🧰', group: 'cogs' },
  { key: 'selling', th: 'ค่าใช้จ่ายในการขาย', en: 'Selling Expense', emoji: '🛒', group: 'opex' },
  { key: 'marketing', th: 'ค่าส่งเสริมการขาย', en: 'Marketing Promotion', emoji: '📣', group: 'opex' },
  { key: 'transport', th: 'ค่าขนส่ง', en: 'Transportation', emoji: '🚚', group: 'opex' },
  { key: 'fuel', th: 'ค่าน้ำมันรถส่งสินค้า', en: 'Delivery Fuel', emoji: '⛽', group: 'opex' },
  { key: 'rental', th: 'ค่าเช่า', en: 'Rental', emoji: '🏠', group: 'opex' },
  { key: 'accounting', th: 'ค่าบริการทำบัญชี', en: 'Accountant Service', emoji: '📒', group: 'opex' },
  { key: 'vehicle_maint', th: 'ค่าซ่อมบำรุงรถ/เครื่องจักร', en: 'Vehicle & Equip. Maintenance', emoji: '🔧', group: 'opex' },
  { key: 'utilities', th: 'ค่าสาธารณูปโภค', en: 'Utilities', emoji: '💡', group: 'opex' },
  { key: 'insurance', th: 'ค่าเบี้ยประกันภัย', en: 'Insurance', emoji: '🛡️', group: 'opex' },
  { key: 'import', th: 'ค่านำเข้า/อากรขาเข้า', en: 'Import & Customs Duty', emoji: '🛳️', group: 'cogs' },
  { key: 'office_equip', th: 'อุปกรณ์สำนักงาน', en: 'Office Equipment', emoji: '🖥️', group: 'asset' },
  { key: 'machinery', th: 'เครื่องจักรและอุปกรณ์', en: 'Machinery & Equipment', emoji: '⚙️', group: 'asset' },
  { key: 'vehicle', th: 'รถยนต์และรถบรรทุก', en: 'Automobile & Truck', emoji: '🚗', group: 'asset' },
  { key: 'construction', th: 'งานก่อสร้างระหว่างทำ', en: 'Construction in Progress', emoji: '🏗️', group: 'asset' },
  { key: 'interest', th: 'ดอกเบี้ยจ่าย', en: 'Interest Expense', emoji: '💸', group: 'finance' },
  { key: 'hire_purchase', th: 'เช่าซื้อ (เงินต้น)', en: 'Hire Purchase (Principal)', emoji: '🚙', group: 'finance' },
  { key: 'debit_reduce', th: 'เดบิตเพื่อลดยอด', en: 'Debit to Reduce Balance', emoji: '➖', group: 'finance' },
  { key: 'corporate_tax', th: 'ภาษีเงินได้นิติบุคคล', en: 'Corporate Tax', emoji: '🏛️', group: 'finance' },
  { key: 'other', th: 'ค่าใช้จ่ายอื่นๆ', en: 'Other Expenses', emoji: '📌', group: 'opex' },
];

const map = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

export function categoryLabel(key: string, locale: string) {
  const c = map[key];
  if (!c) return key;
  return locale === 'en' ? c.en : c.th;
}

export function categoryEmoji(key: string) {
  return map[key]?.emoji ?? '📌';
}

export function isValidCategory(key: string) {
  return key in map;
}
