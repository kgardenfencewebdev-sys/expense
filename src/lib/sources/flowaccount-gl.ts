/**
 * Maps a FlowAccount DEBIT GL account (the accountant's real posting) to one of the
 * app's category keys. Direction A: FlowAccount is the source of truth, so a document's
 * GL account decides its category — far more accurate than guessing from the vendor name.
 *
 * Exact code wins; otherwise we fall back to the account-number prefix (Thai SME chart:
 * 51* cost of goods, 52* selling, 53* admin, 54* finance, 55* tax, 11/12* assets, 56* suspense).
 * Unknown → null (pipeline then falls back to vendor rule → AI → 'other').
 */

// Exact GL code → category key. Codes observed in the K-Garden FlowAccount account.
const EXACT: Record<string, string> = {
  // ต้นทุน (COGS)
  '51111.01': 'cogs', // ซื้อสินค้า
  '51118': 'cogs', // ต้นทุนขายสินค้าสำเร็จรูป
  '51210': 'cogs', // ต้นทุนการให้บริการ
  // นำเข้า / อากร
  '53033': 'import', // ค่าใช้จ่ายในการนำเข้า
  '511120': 'import', // ค่าอากรขาเข้า
  // ค่าใช้จ่ายในการขาย / การตลาด
  '52061': 'marketing', // ค่าส่งเสริมการขาย
  '53029': 'marketing', // ค่าโฆษณาและการตลาดอื่นๆ
  '52050': 'selling', // ค่านายหน้าและส่วนแบ่งการขาย
  '52040': 'selling', // ค่ารับรองลูกค้า
  // ขนส่ง / เดินทาง
  '52031': 'transport', // ค่าขนส่ง
  '52019': 'transport', // ค่าพาหนะ/เดินทาง/ที่พัก
  '53032.01': 'transport', // ค่าไปรษณีย์และเมสเซนเจอร์
  // น้ำมัน
  '53120': 'fuel', // ค่าน้ำมัน
  // ซ่อมบำรุง
  '53060': 'vehicle_maint', // ค่าซ่อมแซมและบำรุงรักษา
  // สาธารณูปโภค
  '53031.01': 'utilities', // ค่าไฟฟ้า
  '53031.02': 'utilities', // ค่าน้ำประปา
  '53031.04': 'utilities', // ค่าอินเทอร์เน็ต
  '53031.99': 'utilities', // ค่าสาธารณูปโภคอื่นๆ
  // ประกันภัย
  '53042': 'insurance', // เบี้ยประกันภัย-ยานพาหนะ
  '53049': 'insurance', // เบี้ยประกันภัยอื่นๆ
  // เช่า
  '53032.02': 'rental', // ค่าเช่าสำนักงาน
  // บัญชี/สอบบัญชี
  '53101': 'accounting', // ค่าทำบัญชี
  '53102': 'accounting', // ค่าสอบบัญชี
  // วัสดุสำนักงาน/สิ้นเปลือง
  '53032.03': 'supplies', // เครื่องเขียน/วัสดุสิ้นเปลือง
  '53032.99': 'supplies', // ค่าใช้จ่ายสำนักงานอื่นๆ
  '59901': 'supplies', // ค่าอุปกรณ์อื่นๆ
  // สินทรัพย์
  '11531': 'construction', // ทรัพย์สินระหว่างก่อสร้าง
  '12617.3': 'construction',
  '12611': 'office_equip', // อุปกรณ์สำนักงาน
  '12612': 'office_equip', // คอมพิวเตอร์
  // การเงิน
  '54100': 'interest', // ดอกเบี้ยจ่าย
  '54300': 'interest', // ค่าธรรมเนียมเงินกู้
  '53211': 'interest', // ค่าธรรมเนียมธนาคาร
  '53212': 'interest', // ค่าธรรมเนียมบัตรเครดิต
  '53219': 'interest', // ค่าธรรมเนียมอื่นๆ
  '560001': 'hire_purchase', // บัญชีพัก-เจ้าหนี้งวดรถ
  // ภาษี
  '55000': 'corporate_tax', // ภาษีเงินได้นิติบุคคล
  '53739': 'corporate_tax', // ค่าภาษีอื่นๆ
};

// Prefix fallback for accounts not listed above.
const PREFIX: [string, string][] = [
  ['5111', 'cogs'],
  ['5121', 'cogs'],
  ['52', 'selling'],
  ['54', 'interest'],
  ['55', 'corporate_tax'],
  ['56', 'hire_purchase'],
  // 53* is a broad admin bucket; only the specific codes above are confident — leave the
  // rest to fall through so they land in 'other' rather than being mislabelled.
];

/** Returns a category key for a GL debit code, or null if we can't map it confidently. */
export function glToCategory(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.trim();
  if (EXACT[c]) return EXACT[c];
  for (const [pre, cat] of PREFIX) {
    if (c.startsWith(pre)) return cat;
  }
  return null;
}
