import type { Booking } from '@/store/bookings';

/**
 * ข้อมูลการจองและทัวร์ที่บันทึกไว้ตัวอย่าง (ใช้เมื่อยังไม่ได้เชื่อม Supabase)
 * เพื่อให้หน้า "ทริปของฉัน" และ "บัญชี" มีข้อมูลพร้อมแสดงผลทันที
 */
export const MOCK_FAVORITES: string[] = [
  'phuket-phiphi',
  'japan-tokyo-fuji',
  'switzerland-jungfrau',
];

export const MOCK_BOOKINGS: Booking[] = [
  {
    id: 'mock-booking-1',
    code: 'BK27011588',
    tourId: 'phuket-phiphi',
    departure: '2027-01-15',
    adults: 2,
    children: 0,
    contactName: 'กิตติพงศ์ ใจดี',
    contactPhone: '0812345678',
    total: 13800,
    status: 'ชำระแล้ว',
    createdAt: Date.parse('2026-12-01T09:30:00Z'),
  },
  {
    id: 'mock-booking-2',
    code: 'BK27021042',
    tourId: 'japan-tokyo-fuji',
    departure: '2027-02-10',
    adults: 2,
    children: 1,
    contactName: 'กิตติพงศ์ ใจดี',
    contactPhone: '0812345678',
    total: 95700,
    status: 'รอชำระเงิน',
    createdAt: Date.parse('2026-12-10T14:15:00Z'),
  },
  {
    id: 'mock-booking-3',
    code: 'BK26111809',
    tourId: 'chiangmai-inthanon',
    departure: '2026-11-18',
    adults: 2,
    children: 0,
    contactName: 'กิตติพงศ์ ใจดี',
    contactPhone: '0812345678',
    total: 11000,
    status: 'ชำระแล้ว',
    createdAt: Date.parse('2026-10-20T08:00:00Z'),
    checkedInAt: Date.parse('2026-11-18T01:00:00Z'),
  },
];
