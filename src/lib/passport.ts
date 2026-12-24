import type { IconName } from '@/components/icon';
import type { Tour } from '@/data/tours';
import type { Booking } from '@/store/bookings';

// พาสปอร์ตนักเดินทาง: แสตมป์และเหรียญคำนวณจากการจองที่ไกด์เช็กอินแล้ว (ฟังก์ชันล้วน ไม่มี React)
// ไม่มีตารางของตัวเอง: checked_in_at เขียนได้เฉพาะเอเจนซี/ผู้ดูแลผ่าน agency_check_in ลูกค้าจึงปั๊มแสตมป์เองไม่ได้

export type StampKind = Tour['category'] | 'อื่น ๆ';

export type Stamp = {
  bookingId: string;
  /** undefined = ทัวร์เลิกเผยแพร่แล้ว ลูกค้าอ่านข้อมูลทัวร์ไม่ได้ */
  tour?: Tour;
  tourId: string;
  place: string;
  kind: StampKind;
  /** วันเดินทาง YYYY-MM-DD */
  date: string;
};

/** สีหมึกแสตมป์: light = บนพื้นสว่าง, dark = บนพื้นมืด (รวมการ์ดพาสปอร์ตที่พื้นเข้มเสมอ) */
export const STAMP_STYLE: Record<StampKind, { icon: IconName; light: string; dark: string }> = {
  ทะเล: { icon: 'wave', light: '#0B6480', dark: '#7FD6EC' },
  ภูเขา: { icon: 'mountain', light: '#2B6A3A', dark: '#93DBA2' },
  เมือง: { icon: 'city', light: '#8A4310', dark: '#FFBE85' },
  ต่างประเทศ: { icon: 'plane', light: '#6A3A96', dark: '#D3B2F5' },
  'อื่น ๆ': { icon: 'pin', light: '#4A5452', dark: '#B9C2C0' },
};

/** แสตมป์ทั้งหมด ใหม่สุดก่อน */
export function getStamps(bookings: Booking[], getTour: (id: string) => Tour | undefined): Stamp[] {
  return bookings
    .filter((b) => b.status === 'ชำระแล้ว' && !!b.checkedInAt)
    .sort((a, b) => b.departure.localeCompare(a.departure) || (b.checkedInAt ?? 0) - (a.checkedInAt ?? 0))
    .map((b) => {
      const tour = getTour(b.tourId);
      return {
        bookingId: b.id,
        tour,
        tourId: b.tourId,
        place: tour ? tour.place || tour.location : 'ทริปที่ผ่านมา',
        kind: tour?.category ?? 'อื่น ๆ',
        date: b.departure,
      };
    });
}

/** ทริปที่ผ่านไปแล้วแต่ไกด์ไม่ได้เช็กอิน (จึงไม่มีแสตมป์) */
export const missedCheckIns = (bookings: Booking[], today: string) =>
  bookings.filter((b) => b.status === 'ชำระแล้ว' && !b.checkedInAt && b.departure < today).length;

export function passportStats(stamps: Stamp[]) {
  return {
    trips: stamps.length,
    places: new Set(stamps.map((s) => s.tourId)).size,
    days: stamps.reduce((sum, s) => sum + (s.tour?.days ?? 1), 0),
  };
}

export type Medal = { id: string; name: string; how: string; icon: IconName; have: number; need: number; earned: boolean };

const KINDS: Tour['category'][] = ['ทะเล', 'ภูเขา', 'เมือง', 'ต่างประเทศ'];

export function getMedals(stamps: Stamp[]): Medal[] {
  const count = (kind: StampKind) => stamps.filter((s) => s.kind === kind).length;
  const defs: [id: string, name: string, how: string, icon: IconName, have: number, need: number][] = [
    ['first', 'ก้าวแรก', 'เช็กอินทริปแรก', 'check', stamps.length, 1],
    ['sea', 'ลูกทะเล', 'เที่ยวทะเล 3 ทริป', 'wave', count('ทะเล'), 3],
    ['mountain', 'นักพิชิตเขา', 'เที่ยวภูเขา 3 ทริป', 'mountain', count('ภูเขา'), 3],
    ['city', 'ชาวเมือง', 'เที่ยวเมือง 3 ทริป', 'city', count('เมือง'), 3],
    ['abroad', 'ข้ามพรมแดน', 'เที่ยวต่างประเทศ 1 ทริป', 'plane', count('ต่างประเทศ'), 1],
    ['all', 'ครบทุกแนว', 'เที่ยวครบทั้ง 4 แนว', 'compass', KINDS.filter((k) => count(k) > 0).length, 4],
    ['five', 'ขาเที่ยว', 'สะสมครบ 5 ทริป', 'suitcase', stamps.length, 5],
    ['ten', 'ตัวจริงเรื่องเที่ยว', 'สะสมครบ 10 ทริป', 'star', stamps.length, 10],
  ];
  return defs.map(([id, name, how, icon, have, need]) => ({
    id,
    name,
    how,
    icon,
    need,
    have: Math.min(have, need),
    earned: have >= need,
  }));
}
