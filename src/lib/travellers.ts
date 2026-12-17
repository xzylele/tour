import { Platform, Share } from 'react-native';

import { supabase } from '@/lib/supabase';

// ข้อมูลผู้เดินทางรายคน (migration 20261218000000)

type R<T> = { data: T; error: null } | { data: null; error: string };

export type TravellerKind = 'adult' | 'child';

export type Traveller = {
  booking_id: string;
  seq: number;
  kind: TravellerKind;
  full_name: string;
  age: number | null;
  dietary: string;
};

/** สิ่งที่กรอกในฟอร์ม (เก็บเป็นข้อความ) */
export type TravellerDraft = { name: string; age: string; dietary: string };

export const EMPTY_DRAFT: TravellerDraft = { name: '', age: '', dietary: '' };
export const CHILD_MAX_AGE = 11;

export function travellerError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration ข้อมูลผู้เดินทาง (20261218000000)';
  if (m.includes('not_signed_in')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('booking_not_found')) return 'ไม่พบการจองนี้';
  if (m.includes('booking_cancelled')) return 'การจองนี้ถูกยกเลิกแล้ว';
  if (m.includes('travellers_locked')) return 'แก้ข้อมูลผู้เดินทางได้ถึงวันเดินทางก่อนเช็กอินเท่านั้น';
  if (m.includes('traveller_count_mismatch')) return 'จำนวนผู้เดินทางไม่ตรงกับการจอง';
  if (m.includes('invalid_traveller_name')) return 'ชื่อผู้เดินทางต้องยาว 2-80 ตัวอักษร';
  if (m.includes('invalid_child_age')) return `กรุณากรอกอายุเด็ก (0-${CHILD_MAX_AGE} ปี)`;
  if (m.includes('invalid_adult_age')) return 'อายุผู้ใหญ่ต้องอยู่ระหว่าง 12-120 ปี';
  if (m.includes('invalid_traveller_age')) return 'อายุต้องเป็นตัวเลข';
  if (m.includes('dietary_too_long')) return 'ข้อมูลอาหารยาวเกิน 120 ตัวอักษร';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return 'บันทึกข้อมูลผู้เดินทางไม่สำเร็จ กรุณาลองใหม่';
}

/** ช่องที่ต้องกรอก: ผู้ใหญ่ a1..aN แล้วตามด้วยเด็ก c1..cM */
export function travellerSlots(adults: number, children: number): { key: string; kind: TravellerKind; n: number }[] {
  return [
    ...Array.from({ length: adults }, (_, i) => ({ key: `a${i + 1}`, kind: 'adult' as const, n: i + 1 })),
    ...Array.from({ length: children }, (_, i) => ({ key: `c${i + 1}`, kind: 'child' as const, n: i + 1 })),
  ];
}

/** ตรวจในเครื่องก่อนส่ง คืนข้อความผิดพลาดของแต่ละช่อง (null = ผ่าน) */
export function draftError(kind: TravellerKind, d: TravellerDraft): { name?: string; age?: string } | null {
  const out: { name?: string; age?: string } = {};
  const name = d.name.trim();
  if (name.length < 2) out.name = 'กรอกชื่อ-นามสกุล';
  const age = d.age.trim();
  if (kind === 'child') {
    if (!/^\d{1,2}$/.test(age) || Number(age) > CHILD_MAX_AGE) out.age = `อายุ 0-${CHILD_MAX_AGE} ปี`;
  } else if (age && (!/^\d{1,3}$/.test(age) || Number(age) < 12 || Number(age) > 120)) {
    out.age = 'อายุ 12-120 ปี';
  }
  return out.name || out.age ? out : null;
}

export function draftsToPayload(slots: { key: string; kind: TravellerKind }[], drafts: Record<string, TravellerDraft>) {
  return slots.map((s) => {
    const d = drafts[s.key] ?? EMPTY_DRAFT;
    return {
      kind: s.kind,
      full_name: d.name.trim().replace(/\s+/g, ' '),
      age: d.age.trim() === '' ? null : Number(d.age.trim()),
      dietary: d.dietary.trim(),
    };
  });
}

export function travellersToDrafts(list: Traveller[]): Record<string, TravellerDraft> {
  const out: Record<string, TravellerDraft> = {};
  let a = 0;
  let c = 0;
  for (const t of [...list].sort((x, y) => x.seq - y.seq)) {
    const key = t.kind === 'adult' ? `a${++a}` : `c${++c}`;
    out[key] = { name: t.full_name, age: t.age === null ? '' : String(t.age), dietary: t.dietary };
  }
  return out;
}

export async function listTravellers(bookingIds: string[]): Promise<R<Traveller[]>> {
  if (bookingIds.length === 0) return { data: [], error: null };
  const { data, error } = await supabase
    .from('booking_travellers')
    .select('booking_id, seq, kind, full_name, age, dietary')
    .in('booking_id', bookingIds)
    .order('seq');
  if (error) return { data: null, error: travellerError(error.message) };
  return { data: (data ?? []) as Traveller[], error: null };
}

export async function saveTravellers(
  bookingId: string,
  travellers: ReturnType<typeof draftsToPayload>,
): Promise<R<number>> {
  const { data, error } = await supabase.rpc('set_booking_travellers', {
    p_booking: bookingId,
    p_travellers: travellers,
  });
  if (error) return { data: null, error: travellerError(error.message) };
  return { data: data as number, error: null };
}

// ---------- รายชื่อทั้งรอบ (หลังบ้าน) ----------

export type ManifestRow = {
  code: string;
  status: string;
  contactName: string;
  contactPhone: string;
  seq: number;
  kind: TravellerKind;
  name: string;
  age: number | null;
  dietary: string;
  checkedIn: boolean;
  /** บริการเสริมของการจองนี้ (ทั้งการจอง ไม่ใช่รายคน) */
  addons: string;
};

function csvCell(v: string | number | null): string {
  const s = v === null ? '' : String(v);
  // กันสูตร Excel ที่ขึ้นต้นด้วย = + - @ (CSV injection)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function manifestCsv(rows: ManifestRow[]): string {
  const head = ['ลำดับ', 'ชื่อ-นามสกุล', 'ประเภท', 'อายุ', 'อาหาร/แพ้อาหาร', 'เลขที่จอง', 'ผู้ติดต่อ', 'เบอร์โทร', 'สถานะ', 'เช็กอิน', 'บริการเสริมของการจอง'];
  const lines = rows.map((r, i) =>
    [
      i + 1,
      r.name,
      r.kind === 'adult' ? 'ผู้ใหญ่' : 'เด็ก',
      r.age,
      r.dietary,
      r.code,
      r.contactName,
      r.contactPhone,
      r.status,
      r.checkedIn ? 'เช็กอินแล้ว' : '',
      r.addons,
    ]
      .map(csvCell)
      .join(','),
  );
  return [head.map(csvCell).join(','), ...lines].join('\r\n');
}

/** ส่งออกรายชื่อ: เว็บ = ดาวน์โหลดไฟล์ .csv (เปิดใน Excel ได้), มือถือ = แชร์เป็นข้อความ */
export async function exportManifest(fileName: string, rows: ManifestRow[]): Promise<void> {
  const csv = manifestCsv(rows);
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    // BOM ให้ Excel อ่านภาษาไทยถูก
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }
  await Share.share({ title: fileName, message: csv }).catch(() => {});
}
