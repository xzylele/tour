import { supabase } from '@/lib/supabase';

// บริการเสริมตอนจอง (migration 20261219000000)

type R<T> = { data: T; error: null } | { data: null; error: string };

export type AddonUnit = 'person' | 'booking';

export type TourAddon = {
  id: string;
  tour_id: string;
  title: string;
  description: string;
  price: number;
  unit: AddonUnit;
  is_active: boolean;
  sort: number;
};

export type BookingAddon = {
  booking_id: string;
  title: string;
  unit: AddonUnit;
  price: number;
  qty: number;
  amount: number;
};

/** สิ่งที่ลูกค้าเลือก: addon id → จำนวน (ต่อคน = จำนวนคน, ต่อการจอง = 1) */
export type AddonPick = Record<string, number>;

export const ADDON_UNIT_LABEL: Record<AddonUnit, string> = { person: 'ต่อคน', booking: 'ต่อการจอง' };
export const MAX_ADDONS = 10;

const FIELDS = 'id, tour_id, title, description, price, unit, is_active, sort';

export function addonError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration บริการเสริม (20261219000000)';
  if (m.includes('not_allowed')) return 'คุณไม่มีสิทธิ์แก้บริการเสริมของทัวร์นี้';
  if (m.includes('invalid_addon_title')) return 'ชื่อบริการต้องยาว 2-60 ตัวอักษร';
  if (m.includes('invalid_addon_description')) return 'คำอธิบายยาวเกิน 120 ตัวอักษร';
  if (m.includes('invalid_addon_price')) return 'ราคาต้องอยู่ระหว่าง 0-100,000 บาท';
  if (m.includes('too_many_addons')) return `ตั้งบริการเสริมได้ไม่เกิน ${MAX_ADDONS} รายการต่อทัวร์`;
  if (m.includes('addon_not_found')) return 'ไม่พบบริการเสริมนี้';
  if (m.includes('tour_not_found')) return 'ไม่พบทัวร์นี้';
  return 'บันทึกไม่สำเร็จ กรุณาลองใหม่';
}

export function addonAmount(a: Pick<TourAddon, 'price' | 'unit'>, qty: number): number {
  return a.unit === 'booking' ? a.price : a.price * qty;
}

/** ยอดรวมบริการเสริมที่เลือก (ตัดรายการที่ไม่มีแล้ว และจำกัดจำนวนคนไม่เกินผู้เดินทาง) */
export function addonsTotal(addons: TourAddon[], pick: AddonPick, people: number): number {
  return addons.reduce((sum, a) => {
    const q = pick[a.id];
    if (!q) return sum;
    return sum + addonAmount(a, Math.min(q, people));
  }, 0);
}

export function pickToPayload(addons: TourAddon[], pick: AddonPick, people: number): { id: string; qty: number }[] {
  return addons
    .filter((a) => (pick[a.id] ?? 0) > 0)
    .map((a) => ({ id: a.id, qty: a.unit === 'booking' ? 1 : Math.min(pick[a.id], people) }));
}

/** รายการที่ลูกค้าเห็น (เฉพาะที่เปิดขาย) */
export async function listTourAddons(tourId: string): Promise<TourAddon[]> {
  const { data, error } = await supabase
    .from('tour_addons')
    .select(FIELDS)
    .eq('tour_id', tourId)
    .eq('is_active', true)
    .order('sort');
  return error ? [] : ((data ?? []) as TourAddon[]);
}

/** หลังบ้าน: ทุกรายการรวมที่ปิดไว้ */
export async function listTourAddonsAdmin(tourId: string): Promise<R<TourAddon[]>> {
  const { data, error } = await supabase.from('tour_addons').select(FIELDS).eq('tour_id', tourId).order('sort');
  if (error) return { data: null, error: addonError(error.message) };
  return { data: (data ?? []) as TourAddon[], error: null };
}

export async function saveAddon(input: {
  id?: string;
  tourId: string;
  title: string;
  description: string;
  price: number;
  unit: AddonUnit;
  active: boolean;
}): Promise<R<string>> {
  const { data, error } = await supabase.rpc('agency_save_addon', {
    p_id: input.id ?? null,
    p_tour: input.tourId,
    p_title: input.title,
    p_description: input.description,
    p_price: input.price,
    p_unit: input.unit,
    p_active: input.active,
  });
  if (error) return { data: null, error: addonError(error.message) };
  return { data: data as string, error: null };
}

export async function deleteAddon(id: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_delete_addon', { p_id: id });
  if (error) return { data: null, error: addonError(error.message) };
  return { data: true, error: null };
}

export async function listBookingAddons(bookingIds: string[]): Promise<Record<string, BookingAddon[]>> {
  if (bookingIds.length === 0) return {};
  const { data, error } = await supabase
    .from('booking_addons')
    .select('booking_id, title, unit, price, qty, amount')
    .in('booking_id', bookingIds)
    .order('id');
  const out: Record<string, BookingAddon[]> = {};
  if (error) return out;
  for (const a of (data ?? []) as BookingAddon[]) (out[a.booking_id] ??= []).push(a);
  return out;
}

export function addonLine(a: Pick<BookingAddon, 'title' | 'unit' | 'qty'>): string {
  return a.unit === 'person' && a.qty > 0 ? `${a.title} × ${a.qty}` : a.title;
}
