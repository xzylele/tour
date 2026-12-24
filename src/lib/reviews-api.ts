// รีวิวจริงจากลูกค้า และข้อมูลเอเจนซีที่ลูกค้าเห็นได้
import { localAgencyProfile } from '@/lib/agencies';
import { asPolicy, type CancelPolicy } from '@/lib/refunds';
import { supabase, supabaseConfigured } from '@/lib/supabase';

export type Review = {
  id: string;
  tour_id: string;
  rating: number;
  comment: string;
  reviewer_name: string;
  created_at: string;
  /** คำตอบจากเอเจนซี */
  reply?: string | null;
  replied_at?: string | null;
  /** ซ่อนโดยผู้ดูแล (เห็นเฉพาะเอเจนซี/ผู้ดูแล/คนเขียน) */
  hidden?: boolean;
  /** path ของรูปใน bucket review-photos (20261223000000) */
  photos?: string[];
};

export type ReportReason = 'spam' | 'offensive' | 'personal_info' | 'fake' | 'bad_photo' | 'other';
export const REPORT_REASONS: ReportReason[] = ['spam', 'offensive', 'personal_info', 'fake', 'bad_photo', 'other'];
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  spam: 'สแปม / โฆษณา',
  offensive: 'คำหยาบ / ดูหมิ่น',
  personal_info: 'เปิดเผยข้อมูลส่วนตัว',
  fake: 'รีวิวปลอม / ไม่ได้ไปจริง',
  bad_photo: 'รูปไม่เหมาะสม',
  other: 'อื่น ๆ',
};

export type PublicAgency = {
  id: string;
  name: string;
  description: string;
  /** ไม่มีตอนออฟไลน์ */
  created_at: string | null;
  /** เลขใบอนุญาตนำเที่ยว (null = ไม่แสดง เช่น TourDee Official) */
  license_no: string | null;
  cancel_policy: CancelPolicy;
  /** โลโก้ที่อัปโหลด (20261213030000) */
  logo_url?: string | null;
};

type R<T> = { data: T; error: null } | { data: null; error: string };

const REVIEW_COLUMNS = 'id, tour_id, rating, comment, reviewer_name, created_at';
const REVIEW_COLUMNS_V2 = REVIEW_COLUMNS + ', reply, replied_at, hidden'; // 20261213020000
const REVIEW_COLUMNS_V3 = REVIEW_COLUMNS_V2 + ', photos'; // 20261223000000

/** อ่านรีวิว: ลองแบบมีคำตอบก่อน ถ้ายังไม่ได้รัน migration ใช้แบบเดิม (ลูกค้าเห็นเฉพาะที่ไม่ซ่อน) */
async function selectReviews(column: 'tour_id' | 'agency_id', value: string, limit: number): Promise<Review[]> {
  const v3 = await supabase
    .from('reviews')
    .select(REVIEW_COLUMNS_V3)
    .eq(column, value)
    .eq('hidden', false)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (!v3.error) return (v3.data ?? []) as unknown as Review[];
  const v2 = await supabase
    .from('reviews')
    .select(REVIEW_COLUMNS_V2)
    .eq(column, value)
    .eq('hidden', false)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (!v2.error) return (v2.data ?? []) as unknown as Review[];
  const v1 = await supabase
    .from('reviews')
    .select(REVIEW_COLUMNS)
    .eq(column, value)
    .order('created_at', { ascending: false })
    .limit(limit);
  return v1.error || !v1.data ? [] : (v1.data as Review[]);
}

function reviewError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('already_reviewed') || m.includes('duplicate key')) return 'คุณรีวิวทริปนี้ไปแล้ว';
  if (m.includes('not_paid')) return 'รีวิวได้เฉพาะการจองที่ชำระเงินแล้ว';
  if (m.includes('trip_not_started')) return 'รีวิวได้หลังถึงวันเดินทางแล้ว';
  if (m.includes('invalid_rating')) return 'กรุณาให้คะแนน 1-5 ดาว';
  if (m.includes('too_many_photos')) return 'แนบรูปได้สูงสุด 5 รูป';
  if (m.includes('invalid_photos')) return 'มีรูปที่อัปโหลดไม่สำเร็จ ลบรูปนั้นแล้วลองใหม่';
  if (m.includes('p_photos') || (m.includes('submit_review') && m.includes('could not find')))
    return 'ระบบรูปรีวิวยังไม่พร้อม (ยังไม่ได้รัน migration 20261223000000) ลบรูปออกเพื่อส่งรีวิวได้';
  if (m.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('booking_not_found')) return 'ไม่พบการจองนี้';
  if (m.includes('schema cache') || m.includes('does not exist'))
    return 'ระบบรีวิวยังไม่พร้อม (ยังไม่ได้รัน migration ในฐานข้อมูล)';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return 'ส่งรีวิวไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

/** รีวิวล่าสุดของทัวร์ (ยังไม่ได้ตั้งค่า Supabase หรือยังไม่มีตาราง = ไม่มีรีวิว) */
export async function listTourReviews(tourId: string, limit = 20): Promise<Review[]> {
  if (!supabaseConfigured) return [];
  return selectReviews('tour_id', tourId, limit);
}

export async function listAgencyReviews(agencyId: string, limit = 50): Promise<Review[]> {
  if (!supabaseConfigured) return [];
  return selectReviews('agency_id', agencyId, limit);
}

function moderationError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('own_review')) return 'รายงานรีวิวของตัวเองไม่ได้';
  if (m.includes('review_not_found')) return 'ไม่พบรีวิวนี้ (อาจถูกซ่อนไปแล้ว)';
  if (m.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('reply_too_long')) return 'คำตอบยาวเกิน 1,000 ตัวอักษร';
  if (m.includes('not_admin') || m.includes('permission denied')) return 'ไม่มีสิทธิ์ทำรายการนี้';
  if (m.includes('schema cache') || m.includes('does not exist') || m.includes('could not find'))
    return 'ระบบนี้ยังไม่พร้อม (ยังไม่ได้รัน migration 20261213020000)';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return 'ทำรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

/** รายงานรีวิวไม่เหมาะสม (ส่งซ้ำ = แก้เหตุผล) */
export async function reportReview(reviewId: string, reason: ReportReason, note: string): Promise<R<true>> {
  const { error } = await supabase.rpc('report_review', { p_review: reviewId, p_reason: reason, p_note: note });
  return error ? { data: null, error: moderationError(error.message) } : { data: true, error: null };
}

/** เอเจนซี/ผู้ดูแลตอบรีวิว (ข้อความว่าง = ลบคำตอบ) */
export async function replyReview(reviewId: string, reply: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_reply_review', { p_review: reviewId, p_reply: reply });
  return error ? { data: null, error: moderationError(error.message) } : { data: true, error: null };
}

export type ManagedReview = Review & { agency_id: string; hidden_reason?: string | null };

/** หลังบ้าน: รีวิวทั้งหมด (รวมที่ซ่อน) ของเอเจนซีหนึ่ง หรือทุกเอเจนซี (ผู้ดูแล) */
export async function listManagedReviews(agencyId?: string, limit = 200): Promise<R<ManagedReview[]>> {
  const run = (cols: string) => {
    let q = supabase.from('reviews').select(cols).order('created_at', { ascending: false }).limit(limit);
    if (agencyId) q = q.eq('agency_id', agencyId);
    return q;
  };
  let { data, error } = await run(REVIEW_COLUMNS_V3 + ', agency_id, hidden_reason');
  if (error) ({ data, error } = await run(REVIEW_COLUMNS_V2 + ', agency_id, hidden_reason'));
  return error ? { data: null, error: moderationError(error.message) } : { data: (data ?? []) as unknown as ManagedReview[], error: null };
}

export type OpenReport = { id: string; review_id: string; reason: ReportReason; note: string; created_at: string };

/** ผู้ดูแล: รายงานที่ยังไม่จัดการ */
export async function listOpenReports(): Promise<R<OpenReport[]>> {
  const { data, error } = await supabase
    .from('review_reports')
    .select('id, review_id, reason, note, created_at')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(300);
  return error ? { data: null, error: moderationError(error.message) } : { data: (data ?? []) as OpenReport[], error: null };
}

/** ผู้ดูแล: remove = ซ่อน, remove_photos = เอารูปออก, dismiss = ไม่ผิด, restore = แสดงอีกครั้ง */
export async function moderateReview(reviewId: string, action: 'remove' | 'remove_photos' | 'dismiss' | 'restore'): Promise<R<true>> {
  const { error } = await supabase.rpc('admin_moderate_review', { p_review: reviewId, p_action: action });
  return error ? { data: null, error: moderationError(error.message) } : { data: true, error: null };
}

export async function submitReview(bookingId: string, rating: number, comment: string, photos: string[] = []): Promise<R<Review>> {
  // ไม่มีรูป = ไม่ส่ง p_photos (ใช้ได้ทั้งก่อนและหลังรัน migration 20261223000000)
  const args = { p_booking: bookingId, p_rating: rating, p_comment: comment, ...(photos.length > 0 ? { p_photos: photos } : {}) };
  const { data, error } = await supabase.rpc('submit_review', args).single();
  if (error || !data) return { data: null, error: reviewError(error?.message ?? '') };
  return { data: data as Review, error: null };
}

function fromLocal(id: string): PublicAgency | null {
  const a = localAgencyProfile(id);
  return a
    ? { id: a.id, name: a.name, description: a.description, created_at: null, license_no: a.licenseNo, cancel_policy: 'moderate' }
    : null;
}

/**
 * ข้อมูลเอเจนซีที่ลูกค้าเห็นได้ (เฉพาะที่อนุมัติแล้ว)
 * 1) ฟังก์ชัน agency_public_profile (มีเลขใบอนุญาตและนโยบายยกเลิก) 2) ตาราง agencies 3) ข้อมูลตัวอย่างในแอป (ออฟไลน์)
 */
export async function getPublicAgency(id: string): Promise<PublicAgency | null> {
  if (!supabaseConfigured) return fromLocal(id);
  const rpc = await supabase.rpc('agency_public_profile', { p_agency: id });
  if (!rpc.error) {
    if (!rpc.data) return null;
    const p = rpc.data as Omit<PublicAgency, 'cancel_policy'> & { cancel_policy: string };
    return { ...p, cancel_policy: asPolicy(p.cancel_policy) };
  }
  const { data, error } = await supabase
    .from('agencies')
    .select('id, name, description, created_at')
    .eq('id', id)
    .maybeSingle();
  if (error) return fromLocal(id); // เชื่อมต่อไม่ได้: ใช้ข้อมูลในแอป
  return data ? { ...(data as Pick<PublicAgency, 'id' | 'name' | 'description' | 'created_at'>), license_no: null, cancel_policy: 'moderate' } : null;
}

/** สรุปคะแนน: ค่าเฉลี่ย (ทศนิยม 1 ตำแหน่ง) และจำนวนรีวิว */
export function summarize(reviews: Pick<Review, 'rating'>[]) {
  if (reviews.length === 0) return { avg: 0, count: 0 };
  const sum = reviews.reduce((s, r) => s + r.rating, 0);
  return { avg: Math.round((sum / reviews.length) * 10) / 10, count: reviews.length };
}
