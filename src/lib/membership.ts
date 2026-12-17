import { supabase } from '@/lib/supabase';

// ระดับสมาชิก + เครดิตคืนหลังเดินทาง (migration 20261221000000)

export type TierKey = 'member' | 'silver' | 'gold' | 'platinum';

export type Tier = {
  key: TierKey;
  name: string;
  min_trips: number;
  min_spend: number;
  cashback_pct: number;
};

export type Membership = {
  trips: number;
  spend: number;
  tier: Tier;
  next: Tier | null;
  tiers: Tier[];
  cashback_from: string;
  /** เครดิตคืนที่เพิ่งได้ตอนเรียกครั้งนี้ */
  new_cashback: number;
  cashback_total: number;
  balance: number;
  cap_pct: number;
};

/** สีประจำระดับ (พื้น, ตัวอักษร) ใช้กับป้ายและการ์ด ไม่ขึ้นกับธีม */
export const TIER_COLORS: Record<TierKey, { bg: string; fg: string; accent: string }> = {
  member: { bg: '#2B2F36', fg: '#F4F5F7', accent: '#C9CED6' },
  silver: { bg: '#5B6470', fg: '#FFFFFF', accent: '#E3E7EC' },
  gold: { bg: '#8A6417', fg: '#FFFFFF', accent: '#F6D37A' },
  platinum: { bg: '#1D1B3A', fg: '#FFFFFF', accent: '#B9B2FF' },
};

export function membershipError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('could not find') || m.includes('schema cache') || m.includes('does not exist'))
    return 'ยังไม่ได้รัน migration ระดับสมาชิก (20261221000000)';
  if (m.includes('not_signed_in')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  return 'โหลดข้อมูลสมาชิกไม่สำเร็จ';
}

export async function getMyMembership(): Promise<{ data: Membership; error: null } | { data: null; error: string }> {
  const { data, error } = await supabase.rpc('my_membership');
  if (error) return { data: null, error: membershipError(error.message) };
  return { data: data as Membership, error: null };
}

/** ความคืบหน้าไประดับถัดไป 0..1 (ใช้ทางที่ใกล้กว่า ระหว่างจำนวนทริปกับยอดใช้จ่าย) */
export function tierProgress(m: Pick<Membership, 'trips' | 'spend' | 'tier' | 'next'>): number {
  if (!m.next) return 1;
  const byTrips = m.next.min_trips > 0 ? m.trips / m.next.min_trips : 0;
  const bySpend = m.next.min_spend > 0 ? m.spend / m.next.min_spend : 0;
  return Math.max(0, Math.min(1, Math.max(byTrips, bySpend)));
}

/** ข้อความว่าอีกเท่าไรถึงระดับถัดไป */
export function nextTierHint(m: Pick<Membership, 'trips' | 'spend' | 'next'>): string | null {
  if (!m.next) return null;
  const trips = m.next.min_trips - m.trips;
  const spend = m.next.min_spend - m.spend;
  return `อีก ${trips} ทริป หรือใช้จ่ายอีก ฿${spend.toLocaleString('th-TH')} ถึงระดับ${m.next.name}`;
}

/** เครดิตคืนที่คาดว่าจะได้จากเงินที่จ่ายจริง (ประมาณการ ระดับจริงคิดตอนเดินทางแล้ว) */
export function cashbackFor(cash: number, pct: number): number {
  return Math.max(0, Math.floor((cash * pct) / 100));
}
