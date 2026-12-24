import AsyncStorage from '@react-native-async-storage/async-storage';

import { resolveTourImage } from '@/data/tour-images';
import type { Tour } from '@/data/tours';
import type { DepartureInfo } from '@/lib/ticket-info';
import type { Booking } from '@/store/bookings';

// ตั๋วออฟไลน์: เก็บการจองที่ชำระแล้วไว้ในเครื่อง ให้เปิด QR จุดนัดพบ และเบอร์ไกด์ได้แม้ไม่มีเน็ต
// - ผูกกับผู้ใช้ 1 คน และถูกลบเมื่อออกจากระบบ (ดู BookingsProvider)
// - ไม่เก็บรายชื่อผู้เดินทาง (มีข้อมูลแพ้อาหารและอายุ) เพราะไม่จำเป็นตอนยื่นตั๋ว

const KEY = 'tourdee.tickets.v1';
/** เก็บต่ออีกกี่วันหลังวันเดินทาง (ทริปหลายวันยังต้องใช้เบอร์ไกด์) */
const KEEP_DAYS = 14;

export type SavedTicket = { booking: Booking; tour: Tour | null; info: DepartureInfo | null };
export type TicketCache = { userId: string; savedAt: number; tickets: SavedTicket[] };

export function worthSaving(b: Booking, today: string): boolean {
  return b.status === 'ชำระแล้ว' && (Date.parse(today) - Date.parse(b.departure)) / 86_400_000 <= KEEP_DAYS;
}

/** ตัดข้อมูลที่เปลี่ยนตลอดหรือใช้ไม่ได้ข้ามเวอร์ชันแอป (รูปในแอปเป็นเลขอ้างอิงที่เปลี่ยนทุก build) */
const slim = (t: Tour): Tour => ({
  ...t,
  image: undefined,
  gallery: undefined,
  deals: undefined,
  seatsLeft: undefined,
  departures: [],
});

/** โหลดทัวร์หรือจุดนัดพบไม่ได้ = ใช้ของที่เคยเก็บไว้ */
export function buildCache(
  userId: string,
  rows: { booking: Booking; tour: Tour | undefined; info: DepartureInfo | null }[],
  prev: TicketCache | null,
): TicketCache {
  const old = prev?.userId === userId ? prev.tickets : [];
  return {
    userId,
    savedAt: Date.now(),
    tickets: rows.map(({ booking, tour, info }) => {
      const before = old.find((t) => t.booking.id === booking.id);
      return { booking, tour: tour ? slim(tour) : (before?.tour ?? null), info: info ?? before?.info ?? null };
    }),
  };
}

export async function readTicketCache(): Promise<TicketCache | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as TicketCache;
    if (typeof c.userId !== 'string' || !Array.isArray(c.tickets)) return null;
    return {
      ...c,
      tickets: c.tickets.map((t) => ({
        ...t,
        tour: t.tour && { ...t.tour, image: resolveTourImage(t.tour.id, t.tour.imageUrl) },
      })),
    };
  } catch {
    return null;
  }
}

export const writeTicketCache = (c: TicketCache) =>
  AsyncStorage.setItem(
    KEY,
    JSON.stringify({ ...c, tickets: c.tickets.map((t) => ({ ...t, tour: t.tour && slim(t.tour) })) }),
  ).catch(() => {});

export const clearTicketCache = () => AsyncStorage.removeItem(KEY).catch(() => {});
