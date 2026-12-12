// ดีลไฟไหม้: ส่วนลดเป็น % ต่อรอบเดินทาง (ตั้งโดยเอเจนซี)
// ราคาที่ลูกค้าจ่ายจริงคำนวณใหม่ในฐานข้อมูล (create_booking) ด้วยสูตรเดียวกัน: ปัดเศษต่อคน
import type { Tour } from '@/data/tours';

export type Deal = { pct: number; until: string | null };

/** ปิดรับจองเมื่อถึงวันเดินทาง (ฐานข้อมูลเช็ก departure > current_date ตามเวลา UTC) */
export function bookingClosesAt(departure: string): number {
  return Date.parse(`${departure}T00:00:00Z`);
}

/** เวลาที่ดีลหมด (ms) */
export function dealEndsAt(deal: Deal, departure: string): number {
  const close = bookingClosesAt(departure);
  return deal.until ? Math.min(Date.parse(deal.until), close) : close;
}

/** % ส่วนลดที่ใช้ได้ตอนนี้ของรอบนั้น (0 = ไม่มีดีล) */
export function dealPct(tour: Tour, departure: string, now = Date.now()): number {
  const deal = tour.deals?.[departure];
  if (!deal || deal.pct <= 0) return 0;
  return dealEndsAt(deal, departure) > now ? deal.pct : 0;
}

export function discounted(price: number, pct: number): number {
  return pct > 0 ? Math.round((price * (100 - pct)) / 100) : price;
}

export type BestDeal = { departure: string; pct: number; endsAt: number; price: number };

/** ดีลที่ลดมากที่สุดของทัวร์ (ถ้าลดเท่ากัน เอารอบที่ออกก่อน) เฉพาะรอบที่ยังมีที่นั่ง */
export function bestDeal(tour: Tour, now = Date.now()): BestDeal | null {
  let best: BestDeal | null = null;
  for (const d of tour.departures) {
    if ((tour.seatsLeft?.[d] ?? 1) <= 0) continue;
    const pct = dealPct(tour, d, now);
    if (pct > 0 && (!best || pct > best.pct)) {
      best = { departure: d, pct, endsAt: dealEndsAt(tour.deals![d], d), price: discounted(tour.price, pct) };
    }
  }
  return best;
}

/** ราคาเริ่มต้นที่แสดง (รวมดีลแล้ว) */
export function fromPrice(tour: Tour, now = Date.now()): number {
  return bestDeal(tour, now)?.price ?? tour.price;
}

/** นับถอยหลังแบบสั้น: "2 วัน 5 ชม." / "05:12:09" */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} วัน ${h} ชม.`;
  return [h, m, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
