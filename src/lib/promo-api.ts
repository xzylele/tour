// โค้ดส่วนลดของเอเจนซี (migration 20261215020000)
// ส่วนลดจริงคิดในฐานข้อมูลตอนจอง (create_booking) แอปใช้ check_promo แค่แสดงตัวอย่าง
import { formatBaht } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type R<T> = { data: T; error: null } | { data: null; error: string };

export type PromoKind = 'pct' | 'amount';

export type PromoCode = {
  id: string;
  agency_id: string;
  code: string;
  kind: PromoKind;
  value: number;
  min_total: number;
  max_uses: number | null;
  per_user: number;
  tour_ids: string[] | null;
  starts_at: string;
  ends_at: string | null;
  active: boolean;
  created_at: string;
};

export type PromoUsage = { uses: number; paid_uses: number; discount_total: number; revenue: number };

export type NewPromo = Pick<PromoCode, 'code' | 'kind' | 'value' | 'min_total' | 'max_uses' | 'per_user' | 'tour_ids' | 'ends_at'>;

export type PromoQuote = { code: string; kind: PromoKind; value: number; subtotal: number; discount: number; total: number };

export const PROMO_CODE_RE = /^[A-Z0-9]{3,20}$/;

export function promoLabel(p: Pick<PromoCode, 'kind' | 'value'>): string {
  return p.kind === 'pct' ? `ลด ${p.value}%` : `ลด ${formatBaht(p.value)}`;
}

export function promoError(message: string): string {
  const min = /promo_min_total:(\d+)/.exec(message);
  if (min) return `โค้ดนี้ใช้ได้เมื่อยอดจองตั้งแต่ ${formatBaht(Number(min[1]))} ขึ้นไป`;
  if (message.includes('promo_not_found')) return 'ไม่พบโค้ดนี้ หรือใช้กับทัวร์นี้ไม่ได้';
  if (message.includes('promo_expired')) return 'โค้ดนี้หมดอายุแล้ว';
  if (message.includes('promo_not_with_deal')) return 'รอบนี้มีดีลไฟไหม้อยู่แล้ว ใช้โค้ดส่วนลดร่วมไม่ได้';
  if (message.includes('promo_used_up')) return 'โค้ดนี้ถูกใช้ครบจำนวนแล้ว';
  if (message.includes('promo_already_used')) return 'คุณใช้โค้ดนี้ครบสิทธิ์แล้ว';
  if (message.includes('promo_codes_code_key') || message.includes('duplicate key'))
    return 'โค้ดนี้มีคนใช้แล้ว ลองตั้งชื่ออื่น';
  if (message.includes('promo_pct_range')) return 'ลดเป็น % ได้ 1-50%';
  if (message.includes('promo_amount_range')) return 'ส่วนลดเป็นบาทสูงสุด ฿100,000';
  if (message.includes('row-level security') || message.includes('not_admin'))
    return 'ไม่มีสิทธิ์ (เอเจนซีต้องได้รับอนุมัติก่อน)';
  if (message.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (/promo_codes|check_promo|promo_usage|schema cache|promo_id/.test(message))
    return 'ระบบโค้ดส่วนลดยังไม่พร้อม (ยังไม่ได้รัน migration 20261215020000)';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

const COLUMNS = 'id, agency_id, code, kind, value, min_total, max_uses, per_user, tour_ids, starts_at, ends_at, active, created_at';

export async function listPromos(agencyId?: string): Promise<R<PromoCode[]>> {
  let q = supabase.from('promo_codes').select(COLUMNS).order('created_at', { ascending: false });
  if (agencyId) q = q.eq('agency_id', agencyId);
  const { data, error } = await q;
  return error ? { data: null, error: promoError(error.message) } : { data: (data ?? []) as PromoCode[], error: null };
}

export async function promoUsage(agencyId: string): Promise<Record<string, PromoUsage>> {
  const { data, error } = await supabase.rpc('promo_usage', { p_agency: agencyId });
  if (error || !data) return {};
  const out: Record<string, PromoUsage> = {};
  for (const r of data as (PromoUsage & { promo_id: string })[]) out[r.promo_id] = r;
  return out;
}

export async function createPromo(agencyId: string, p: NewPromo): Promise<R<PromoCode>> {
  const { data, error } = await supabase
    .from('promo_codes')
    .insert({ ...p, code: p.code.trim().toUpperCase(), agency_id: agencyId })
    .select(COLUMNS)
    .single();
  return error ? { data: null, error: promoError(error.message) } : { data: data as PromoCode, error: null };
}

export async function updatePromo(
  id: string,
  patch: Partial<Pick<PromoCode, 'active' | 'ends_at' | 'max_uses' | 'per_user' | 'min_total'>>,
): Promise<R<true>> {
  const { error } = await supabase.from('promo_codes').update(patch).eq('id', id);
  return error ? { data: null, error: promoError(error.message) } : { data: true, error: null };
}

export async function checkPromo(input: {
  tourId: string;
  departure: string;
  code: string;
  adults: number;
  children: number;
}): Promise<R<PromoQuote>> {
  const { data, error } = await supabase.rpc('check_promo', {
    p_tour: input.tourId,
    p_departure: input.departure,
    p_code: input.code.trim().toUpperCase(),
    p_adults: input.adults,
    p_children: input.children,
  });
  return error ? { data: null, error: promoError(error.message) } : { data: data as PromoQuote, error: null };
}
