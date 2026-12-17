import { supabase } from '@/lib/supabase';

// แนะนำเพื่อน + เครดิต (migration 20261220000000)

type R<T> = { data: T; error: null } | { data: null; error: string };

export type MyReferral = {
  code: string;
  balance: number;
  invited: number;
  rewarded: number;
  earned: number;
  referred: boolean;
  can_apply: boolean;
  welcome: number;
  reward: number;
  cap_pct: number;
};

export type WalletEntry = {
  id: number;
  amount: number;
  reason:
    | 'referral_welcome'
    | 'referral_reward'
    | 'booking_spend'
    | 'booking_refund'
    | 'tier_cashback'
    | 'tier_cashback_reversal'
    | 'gift_redeem'
    | 'gift_spend'
    | 'gift_refund';
  created_at: string;
};

export const WALLET_REASON: Record<WalletEntry['reason'], string> = {
  referral_welcome: 'ใส่โค้ดเพื่อน',
  referral_reward: 'เพื่อนเดินทางแล้ว',
  booking_spend: 'ใช้จ่ายการจอง',
  booking_refund: 'คืนจากการยกเลิก',
  tier_cashback: 'เครดิตคืนหลังเดินทาง',
  tier_cashback_reversal: 'ยกเลิกเครดิตคืน (การจองถูกยกเลิก)',
  gift_redeem: 'รับบัตรของขวัญ',
  gift_spend: 'ใช้บัตรของขวัญจ่ายการจอง',
  gift_refund: 'คืนบัตรของขวัญจากการยกเลิก',
};

export function referralError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration แนะนำเพื่อน (20261220000000)';
  if (m.includes('not_signed_in')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('referral_code_not_found')) return 'ไม่พบโค้ดนี้ ตรวจตัวอักษรอีกครั้ง';
  if (m.includes('referral_own_code')) return 'ใช้โค้ดของตัวเองไม่ได้';
  if (m.includes('referral_already_used')) return 'คุณใส่โค้ดเพื่อนไปแล้ว';
  if (m.includes('referral_not_new_customer')) return 'โค้ดเพื่อนใช้ได้เฉพาะคนที่ยังไม่เคยจองทัวร์';
  if (m.includes('referral_limit_reached')) return 'โค้ดนี้ถูกใช้ครบจำนวนแล้ว';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่';
}

export async function getMyReferral(): Promise<R<MyReferral>> {
  const { data, error } = await supabase.rpc('my_referral');
  if (error) return { data: null, error: referralError(error.message) };
  return { data: data as MyReferral, error: null };
}

export async function applyReferralCode(code: string): Promise<R<number>> {
  const { data, error } = await supabase.rpc('apply_referral_code', { p_code: code.trim().toUpperCase() });
  if (error) return { data: null, error: referralError(error.message) };
  return { data: data as number, error: null };
}

export async function listWallet(limit = 30): Promise<WalletEntry[]> {
  const { data, error } = await supabase
    .from('wallet_entries')
    .select('id, amount, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  return error ? [] : ((data ?? []) as WalletEntry[]);
}

/** เครดิตที่ใช้ได้กับยอดนี้ (เซิร์ฟเวอร์คิดซ้ำตอนจองด้วยสูตรเดียวกัน) */
export function creditFor(balance: number, total: number, capPct: number): number {
  return Math.max(0, Math.min(balance, Math.floor((total * capPct) / 100)));
}

export function shareMessage(code: string, welcome: number): string {
  return `มาเที่ยวกับ TourDee กัน! ใส่โค้ด ${code} ในแอป (บัญชี → แนะนำเพื่อน) รับเครดิต ฿${welcome.toLocaleString('th-TH')} ไว้ลดค่าทัวร์ทริปแรก`;
}
