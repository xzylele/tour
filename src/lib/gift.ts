import { supabase } from '@/lib/supabase';
import type { PaymentMethod } from '@/store/bookings';

// บัตรของขวัญ (migration 20261222000000)

type R<T> = { data: T; error: null } | { data: null; error: string };

export type GiftDesign = 'sea' | 'mountain' | 'city';
export type GiftStatus = 'pending' | 'active' | 'redeemed' | 'cancelled';

export type GiftCard = {
  id: string;
  code: string | null;
  amount: number;
  buyer_id: string;
  recipient_name: string;
  message: string;
  design: GiftDesign;
  status: GiftStatus;
  paid_at: string | null;
  expires_at: string | null;
  redeemed_by: string | null;
  redeemed_at: string | null;
  created_at: string;
};

export const GIFT_AMOUNTS = [500, 1000, 2000, 3000, 5000] as const;
export const GIFT_MIN = 500;
export const GIFT_MAX = 20000;

export const GIFT_DESIGNS: Record<GiftDesign, { label: string; emoji: string; bg: string; fg: string; accent: string }> = {
  sea: { label: 'ทะเล', emoji: '🏝️', bg: '#0E5E6F', fg: '#FFFFFF', accent: '#9BE7E0' },
  mountain: { label: 'ภูเขา', emoji: '⛰️', bg: '#2F4A2C', fg: '#FFFFFF', accent: '#C8E6A0' },
  city: { label: 'เมือง', emoji: '🏙️', bg: '#3B2A5C', fg: '#FFFFFF', accent: '#E0C3FF' },
};

export const GIFT_STATUS_LABEL: Record<GiftStatus, string> = {
  pending: 'รอชำระเงิน',
  active: 'พร้อมใช้ ยังไม่มีคนรับ',
  redeemed: 'รับแล้ว',
  cancelled: 'ยกเลิก',
};

const GIFT_COLUMNS =
  'id, code, amount, buyer_id, recipient_name, message, design, status, paid_at, expires_at, redeemed_by, redeemed_at, created_at';

export function giftError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration บัตรของขวัญ (20261222000000)';
  if (m.includes('not_signed_in')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('invalid_gift_amount')) return `มูลค่าต้องอยู่ระหว่าง ฿${GIFT_MIN.toLocaleString('th-TH')}-${GIFT_MAX.toLocaleString('th-TH')} และลงท้ายด้วย 00`;
  if (m.includes('invalid_gift_text')) return 'ชื่อผู้รับหรือข้อความยาวเกินไป';
  if (m.includes('too_many_pending_gifts')) return 'มีบัตรที่ยังไม่ได้ชำระหลายใบ ชำระหรือยกเลิกก่อน';
  if (m.includes('gift_not_found')) return 'ไม่พบบัตรนี้ ตรวจโค้ดอีกครั้ง';
  if (m.includes('gift_already_redeemed')) return 'บัตรนี้ถูกรับไปแล้ว';
  if (m.includes('gift_expired')) return 'บัตรนี้หมดอายุแล้ว';
  if (m.includes('too_many_attempts')) return 'ใส่โค้ดผิดหลายครั้ง ลองใหม่ในอีก 1 ชั่วโมง';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
}

export async function createGift(input: {
  amount: number;
  recipient: string;
  message: string;
  design: GiftDesign;
}): Promise<R<string>> {
  const { data, error } = await supabase.rpc('create_gift_card', {
    p_amount: input.amount,
    p_recipient: input.recipient.trim(),
    p_message: input.message.trim(),
    p_design: input.design,
  });
  if (error) return { data: null, error: giftError(error.message) };
  return { data: data as string, error: null };
}

export async function payGift(
  id: string,
  method: PaymentMethod,
  simulateFail = false,
): Promise<R<'paid' | 'already_paid' | 'failed'>> {
  const { data, error } = await supabase.rpc('mock_pay_gift_card', {
    p_id: id,
    p_method: method,
    p_simulate_fail: simulateFail,
  });
  if (error) return { data: null, error: giftError(error.message) };
  return { data: (data as { result: 'paid' | 'already_paid' | 'failed' }).result, error: null };
}

export async function cancelGift(id: string): Promise<R<true>> {
  const { error } = await supabase.rpc('cancel_gift_card', { p_id: id });
  if (error) return { data: null, error: giftError(error.message) };
  return { data: true, error: null };
}

export async function redeemGift(code: string): Promise<R<number>> {
  const { data, error } = await supabase.rpc('redeem_gift_card', { p_code: code });
  if (error) return { data: null, error: giftError(error.message) };
  const res = data as { ok: boolean; amount?: number; error?: string };
  if (!res.ok) return { data: null, error: giftError(res.error ?? '') };
  return { data: res.amount ?? 0, error: null };
}

export async function getGift(id: string): Promise<R<GiftCard | null>> {
  const { data, error } = await supabase.from('gift_cards').select(GIFT_COLUMNS).eq('id', id).maybeSingle();
  if (error) return { data: null, error: giftError(error.message) };
  return { data: data as GiftCard | null, error: null };
}

/** บัตรที่ฉันซื้อ และบัตรที่ฉันรับ */
export async function listMyGifts(): Promise<R<GiftCard[]>> {
  const { data, error } = await supabase
    .from('gift_cards')
    .select(GIFT_COLUMNS)
    .neq('status', 'cancelled')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) return { data: null, error: giftError(error.message) };
  return { data: (data ?? []) as GiftCard[], error: null };
}

/** แสดงโค้ดเป็นกลุ่มละ 4 ตัว อ่านง่าย */
export function formatGiftCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1-');
}

export function normalizeGiftCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

export function giftShareMessage(g: Pick<GiftCard, 'code' | 'amount' | 'recipient_name' | 'message'>): string {
  const to = g.recipient_name ? `ถึง ${g.recipient_name}\n` : '';
  const msg = g.message ? `"${g.message}"\n\n` : '';
  return `${to}${msg}🎁 บัตรของขวัญ TourDee มูลค่า ฿${g.amount.toLocaleString('th-TH')}\nโค้ด: ${formatGiftCode(g.code ?? '')}\nรับได้ในแอป TourDee (บัญชี → บัตรของขวัญ → รับบัตร) ใช้จ่ายค่าทัวร์ได้เต็มจำนวน`;
}

// ---------- เครดิตแยกแบบ (หน้าจอง) ----------

export type WalletSplit = { promo: number; gift: number; capPct: number };

export async function getMyWallet(): Promise<R<WalletSplit>> {
  const { data, error } = await supabase.rpc('my_wallet');
  if (error) return { data: null, error: giftError(error.message) };
  const d = data as { promo: number; gift: number; cap_pct: number };
  return { data: { promo: d.promo, gift: d.gift, capPct: d.cap_pct }, error: null };
}

/** เครดิตที่จะใช้กับยอดนี้: โปรโมชันไม่เกินเพดาน แล้วเติมด้วยบัตรของขวัญ (สูตรเดียวกับเซิร์ฟเวอร์) */
export function splitCredit(w: WalletSplit, total: number): { promo: number; gift: number } {
  const promo = Math.max(0, Math.min(w.promo, Math.floor((total * w.capPct) / 100)));
  const gift = Math.max(0, Math.min(w.gift, total - promo));
  return { promo, gift };
}
