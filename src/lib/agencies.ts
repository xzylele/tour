// ข้อมูลเอเจนซีฝั่งลูกค้า: สรุปจากรายการทัวร์ (ใช้ได้ทั้งออนไลน์และออฟไลน์)
import { SEED_AGENCIES } from '@/data/agencies';
import type { Tour } from '@/data/tours';
import { OFFICIAL_AGENCY_ID } from '@/lib/admin-api';

export type AgencyStats = {
  id: string;
  name: string;
  /** โลโก้ที่อัปโหลด (ไม่มี = ใช้ตัวอักษรย่อ) */
  logo?: string | null;
  tourCount: number;
  /** คะแนนเฉลี่ยถ่วงด้วยจำนวนรีวิว (0 = ยังไม่มีรีวิว) */
  rating: number;
  reviews: number;
  categories: Tour['category'][];
};

/** เอเจนซีที่มีทัวร์เผยแพร่อยู่ เรียงตามจำนวนทัวร์ (TourDee Official ไว้ท้าย) */
export function agencyStats(tours: Tour[]): AgencyStats[] {
  const map = new Map<string, AgencyStats & { sum: number }>();
  for (const t of tours) {
    if (!t.agency) continue;
    const a = map.get(t.agency.id) ?? {
      ...t.agency,
      tourCount: 0,
      rating: 0,
      reviews: 0,
      categories: [],
      sum: 0,
    };
    a.tourCount += 1;
    a.reviews += t.reviews;
    a.sum += t.rating * t.reviews;
    if (!a.categories.includes(t.category)) a.categories.push(t.category);
    map.set(a.id, a);
  }
  return [...map.values()]
    .map(({ sum, ...a }) => ({ ...a, rating: a.reviews > 0 ? Math.round((sum / a.reviews) * 10) / 10 : 0 }))
    .sort(
      (a, b) =>
        Number(a.id === OFFICIAL_AGENCY_ID) - Number(b.id === OFFICIAL_AGENCY_ID) || b.tourCount - a.tourCount,
    );
}

/** ตัวอักษรย่อสำหรับรูปโปรไฟล์ (ข้ามสระหน้าภาษาไทย เช่น "เ" "แ") */
export function agencyInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => /[A-Za-z0-9ก-ฮ]/.test(w));
  const first = (w: string) => w.replace(/^[^A-Za-z0-9ก-ฮ]+/, '').charAt(0).toUpperCase();
  if (words.length === 0) return '?';
  return words.length === 1 ? first(words[0]) : first(words[0]) + first(words[1]);
}

const AVATAR_COLORS = ['#2F7F6A', '#3B6E9E', '#B5563A', '#7A5AA8', '#A3742B', '#2E6F8C', '#8C3B5E'];

/** สีประจำเอเจนซี (คงที่ตาม id) */
export function agencyColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** ข้อมูลเอเจนซีตัวอย่างในแอป (ตอนออฟไลน์) เฉพาะส่วนที่เปิดเผยต่อลูกค้าได้ */
export function localAgencyProfile(id: string) {
  const a = SEED_AGENCIES.find((x) => x.id === id);
  if (!a) return null;
  return {
    id: a.id,
    name: a.name,
    description: a.description,
    licenseNo: a.id === OFFICIAL_AGENCY_ID ? null : a.licenseNo,
  };
}
