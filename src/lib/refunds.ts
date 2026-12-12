// นโยบายยกเลิกและคืนเงิน: ต้องตรงกับฟังก์ชัน public.refund_pct ในฐานข้อมูล
// (migration 20261213010000) ยอดคืนจริงคำนวณที่ฐานข้อมูลเสมอ ไฟล์นี้ใช้แสดงผล

export type CancelPolicy = 'flexible' | 'moderate' | 'strict';

export const CANCEL_POLICIES: CancelPolicy[] = ['flexible', 'moderate', 'strict'];

/** full = ยกเลิกก่อนเดินทางอย่างน้อยกี่วันจึงคืน 100%, half = คืน 50% */
const RULES: Record<CancelPolicy, { full: number; half: number }> = {
  flexible: { full: 7, half: 1 },
  moderate: { full: 14, half: 7 },
  strict: { full: 30, half: 14 },
};

export const POLICY_LABEL: Record<CancelPolicy, string> = {
  flexible: 'ยืดหยุ่น',
  moderate: 'ปานกลาง',
  strict: 'เข้มงวด',
};

export function asPolicy(v: string | null | undefined): CancelPolicy {
  return v === 'flexible' || v === 'strict' ? v : 'moderate';
}

export function refundPct(policy: CancelPolicy, days: number): number {
  const r = RULES[policy];
  return days >= r.full ? 100 : days >= r.half ? 50 : 0;
}

/** ข้อความอธิบายนโยบายทีละบรรทัด */
export function policyLines(policy: CancelPolicy): string[] {
  const r = RULES[policy];
  return [
    `ยกเลิกก่อนเดินทาง ${r.full} วันขึ้นไป คืนเงิน 100%`,
    r.half === 1
      ? `ยกเลิกก่อนเดินทาง 1-${r.full - 1} วัน คืนเงิน 50%`
      : `ยกเลิกก่อนเดินทาง ${r.half}-${r.full - 1} วัน คืนเงิน 50%`,
    r.half === 1 ? 'ยกเลิกในวันเดินทาง ไม่คืนเงิน' : `ยกเลิกน้อยกว่า ${r.half} วันก่อนเดินทาง ไม่คืนเงิน`,
  ];
}

/** จำนวนวันจากวันนี้ถึงวันเดินทาง (YYYY-MM-DD ทั้งคู่) */
export function daysUntil(departure: string, today: string): number {
  return Math.round((Date.parse(departure) - Date.parse(today)) / 86_400_000);
}
