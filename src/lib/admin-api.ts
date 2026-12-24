// คำสั่งฐานข้อมูลสำหรับหน้าหลังบ้าน (ผู้ดูแลแพลตฟอร์ม และสมาชิกเอเจนซี) — สิทธิ์จริงบังคับด้วย RLS
import type { ItineraryDay, SceneColors, Tour } from '@/data/tours';
import { asPolicy, type CancelPolicy } from '@/lib/refunds';
import { supabase } from '@/lib/supabase';

export type AdminDeparture = {
  departure: string;
  seats_total: number;
  seats_booked: number;
  /** ดีลไฟไหม้ (ไม่มีถ้ายังไม่ได้รัน migration 20261213000000) */
  deal_pct?: number;
  deal_until?: string | null;
};

export type AdminTour = {
  id: string;
  title: string;
  location: string;
  place: string;
  category: Tour['category'];
  scene: SceneColors;
  image_url?: string | null;
  /** รูปเพิ่มเติม (ไม่รวมรูปหลัก) สูงสุด 8 รูป */
  gallery?: string[];
  /** พิกัดบนแผนที่ (undefined = ยังไม่ได้รัน migration 20261215000000) */
  lat?: number | null;
  lng?: number | null;
  airport: { code: string; city: string };
  days: number;
  nights: number;
  price: number;
  child_price: number;
  rating: number;
  reviews: number;
  description: string;
  highlights: string[];
  itinerary: ItineraryDay[];
  max_per_booking: number;
  sort_order: number;
  is_published: boolean;
  agency_id: string;
  agencies: { name: string } | null;
  tour_departures: AdminDeparture[];
};

export type AdminBooking = {
  id: string;
  code: string;
  tour_id: string;
  departure: string;
  adults: number;
  children: number;
  contact_name: string;
  contact_phone: string;
  total: number;
  status: 'pending' | 'paid' | 'cancelled';
  created_at: string;
  agency_id: string | null;
  commission: number;
  agency_payout: number;
  payout_id: string | null;
  checked_in_at?: string | null;
  discount_pct?: number;
  paid_at?: string | null;
  refund_amount?: number | null;
  cancelled_by?: 'customer' | 'agency' | 'platform' | 'system' | null;
};

export type AdminPayout = {
  id: string;
  agency_id: string;
  amount: number;
  bookings_count: number;
  status: 'pending' | 'paid';
  reference: string | null;
  created_at: string;
  paid_at: string | null;
  agencies: { name: string } | null;
};

export type AgencyStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export type AdminAgency = {
  id: string;
  name: string;
  description: string;
  status: AgencyStatus;
  created_at: string;
  agency_private: {
    phone: string;
    email: string;
    license_no: string;
    commission_rate: number;
    review_note: string | null;
  } | null;
};

/** เอเจนซีของแพลตฟอร์มเอง (ทัวร์เดิมทั้งหมดอยู่ที่นี่) */
export const OFFICIAL_AGENCY_ID = '00000000-0000-0000-0000-000000000001';

const TOUR_BASE =
  'id, title, location, place, category, scene, airport, days, nights, price, child_price, rating, reviews, ' +
  'description, highlights, itinerary, max_per_booking, sort_order, is_published, agency_id, agencies (name), image_url, ';
// ลองแบบมีคอลัมน์ดีลก่อน ถ้ายังไม่ได้รัน migration 20261213000000 ให้ถอยไปแบบเดิม
const TOUR_COLUMN_SETS = [
  TOUR_BASE + 'gallery, lat, lng, tour_departures (departure, seats_total, seats_booked, deal_pct, deal_until)', // 20261215000000
  TOUR_BASE + 'gallery, tour_departures (departure, seats_total, seats_booked, deal_pct, deal_until)', // 20261213030000
  TOUR_BASE + 'tour_departures (departure, seats_total, seats_booked, deal_pct, deal_until)',
  TOUR_BASE + 'tour_departures (departure, seats_total, seats_booked)',
];
const isMissingColumn = (m: string) => /column|does not exist|schema cache/i.test(m);

/** แปลข้อความผิดพลาดจากฐานข้อมูลเป็นภาษาไทย */
export function adminError(message: string): string {
  const m = message.toLowerCase();
  if (
    /agency_invites|agency_list_members|agency_create_invite|agency_revoke_invite|accept_agency_invite|agency_remove_member|cancel_policy/.test(m) &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  )
    return 'ยังไม่ได้รัน migration เครื่องมือเอเจนซี (20261213010000_refunds_agency_tools.sql)';
  if (
    /sales_report|agency_reply_review|report_review|admin_moderate_review|review_reports|register_push_token|notifications/.test(m) &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  )
    return 'ยังไม่ได้รัน migration รีวิว/ยอดขาย/แจ้งเตือน (20261213020000_reviews_sales_notifications.sql)';
  if (
    /agency_set_logo|agency_transfer_ownership|gallery|logo_url/.test(m) &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  )
    return 'ยังไม่ได้รัน migration โลโก้/แกลเลอรี/โอนสิทธิ์ (20261213030000_agency_logo_gallery_owner.sql)';
  if (/column tours\.(lat|lng)|'lat' column|'lng' column/.test(m))
    return 'ยังไม่ได้รัน migration พิกัดทัวร์ (20261215000000_tour_coords.sql)';
  if (m.includes('tours_coords_valid')) return 'พิกัดไม่ถูกต้อง (ละติจูด -90 ถึง 90, ลองจิจูด -180 ถึง 180)';
  if (m.includes('invalid_member')) return 'โอนสิทธิ์ได้เฉพาะพนักงานในทีมของคุณ';
  if (m.includes('invalid_logo_url')) return 'ไฟล์โลโก้ไม่ถูกต้อง ลองอัปโหลดใหม่';
  if (m.includes('tours_gallery_max')) return 'ใส่รูปเพิ่มได้สูงสุด 8 รูป';
  if (m.includes('invite_invalid')) return 'รหัสเชิญไม่ถูกต้อง ถูกใช้ไปแล้ว หรือหมดอายุ';
  if (m.includes('not_owner')) return 'ทำรายการนี้ได้เฉพาะเจ้าของเอเจนซี';
  if (m.includes('agency_not_approved')) return 'เอเจนซียังไม่ได้รับอนุมัติ';
  if (m.includes('agencies_name_check') || (m.includes('check constraint') && m.includes('name')))
    return 'ชื่อเอเจนซียาว 2-80 ตัวอักษร';
  if (
    (m.includes('agency') || m.includes('agencies')) &&
    (m.includes('does not exist') || m.includes('could not find') || m.includes('schema cache'))
  )
    return 'ยังไม่ได้รัน migration ระบบเอเจนซี (20261212040000_agencies.sql) ใน Supabase';
  if (m.includes('already_member')) return 'บัญชีนี้เป็นสมาชิกเอเจนซีอยู่แล้ว (1 บัญชีอยู่ได้ 1 เอเจนซี)';
  if (m.includes('nothing_to_pay')) return 'ยังไม่มียอดที่โอนได้ (ต้องชำระแล้วและถึงวันเดินทางแล้ว)';
  if (m.includes('reference_required')) return 'กรุณากรอกเลขอ้างอิงการโอน';
  if (m.includes('already_paid_out')) return 'ยกเลิกไม่ได้ เพราะการจองนี้รวมอยู่ในรอบโอนเงินให้เอเจนซีแล้ว';
  if (m.includes('payout') && (m.includes('does not exist') || m.includes('schema cache')))
    return 'ยังไม่ได้รัน migration ระบบชำระเงิน (20261212050000_payments_payouts_reviews.sql)';
  if (m.includes('invalid_deal')) return 'ส่วนลดต้องอยู่ระหว่าง 0-70% และเวลาสิ้นสุดต้องเป็นอนาคต';
  if (m.includes('departure_closed')) return 'รอบนี้ปิดรับจองแล้ว';
  if (m.includes('booking_not_found')) return 'ไม่พบการจองนี้';
  if ((m.includes('agency_check_in') || m.includes('agency_set_deal')) && m.includes('schema cache'))
    return 'ยังไม่ได้รัน migration ตั๋วและดีล (20261213000000_tickets_deals.sql)';
  if (m.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (m.includes('row-level security') || m.includes('not_admin') || m.includes('permission denied'))
    return 'ไม่มีสิทธิ์ทำรายการนี้ (หรือเอเจนซียังไม่ได้รับอนุมัติ)';
  if (m.includes('duplicate key') && m.includes('tours_pkey')) return 'รหัสทัวร์นี้มีอยู่แล้ว';
  if (m.includes('duplicate key')) return 'มีวันเดินทางนี้อยู่แล้ว';
  if (m.includes('seats_not_oversold')) return 'จำนวนที่นั่งน้อยกว่าที่จองไปแล้วไม่ได้';
  if (m.includes('foreign key')) return 'ลบไม่ได้ เพราะมีประวัติการจองอยู่ (ซ่อนทัวร์แทนได้)';
  if (m.includes('invalid_transition')) return 'เปลี่ยนสถานะนี้ไม่ได้';
  if (m.includes('check constraint')) return 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
  if (m.includes('network') || m.includes('fetch')) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return message;
}

type R<T> = { data: T; error: null } | { data: null; error: string };
const fail = (e: { message: string }) => ({ data: null, error: adminError(e.message) }) as const;

/** agencyId = ดูเฉพาะทัวร์ของเอเจนซีนั้น (ไม่ระบุ = ทุกทัวร์ สำหรับผู้ดูแลแพลตฟอร์ม) */
export async function listTours(agencyId?: string): Promise<R<AdminTour[]>> {
  let res;
  for (const columns of TOUR_COLUMN_SETS) {
    let q = supabase.from('tours').select(columns).order('sort_order');
    if (agencyId) q = q.eq('agency_id', agencyId);
    res = await q;
    if (!res.error || !isMissingColumn(res.error.message)) break;
  }
  const { data, error } = res!;
  if (error) return fail(error);
  const tours = (data as unknown as AdminTour[]).map((t) => ({
    ...t,
    rating: Number(t.rating),
    tour_departures: [...t.tour_departures].sort((a, b) => a.departure.localeCompare(b.departure)),
  }));
  return { data: tours, error: null };
}

export async function getTourById(id: string): Promise<R<AdminTour | null>> {
  let res;
  for (const columns of TOUR_COLUMN_SETS) {
    res = await supabase.from('tours').select(columns).eq('id', id).maybeSingle();
    if (!res.error || !isMissingColumn(res.error.message)) break;
  }
  const { data, error } = res!;
  if (error) return fail(error);
  if (!data) return { data: null, error: null };
  const t = data as unknown as AdminTour;
  return {
    data: {
      ...t,
      rating: Number(t.rating),
      tour_departures: [...t.tour_departures].sort((a, b) => a.departure.localeCompare(b.departure)),
    },
    error: null,
  };
}

export type TourInput = Omit<
  AdminTour,
  'tour_departures' | 'rating' | 'reviews' | 'agency_id' | 'agencies' | 'image_url' | 'gallery' | 'lat' | 'lng'
>;

// ---------------------------------------------------------------
// รูปทัวร์ (Supabase Storage bucket "tour-images", ไฟล์อยู่ที่ <tour_id>/...)
// ---------------------------------------------------------------

const IMAGE_BUCKET = 'tour-images';
const LOGO_BUCKET = 'agency-logos';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_GALLERY = 8;

export type PickedImage = { uri: string; mimeType?: string | null; base64?: string | null; fileSize?: number | null };
const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function base64ToBytes(b64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/^data:[^,]*,/, '').replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buf = 0;
  let bits = 0;
  let n = 0;
  for (const ch of clean) {
    buf = (buf << 6) | chars.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[n++] = (buf >> bits) & 0xff;
    }
  }
  return out.subarray(0, n);
}

/** path ในบักเก็ตจาก public URL (null = ไม่ใช่ไฟล์ที่อัปโหลดไว้) */
function storagePath(url: string | null | undefined, bucket = IMAGE_BUCKET): string | null {
  const marker = `/storage/v1/object/public/${bucket}/`;
  const i = url?.indexOf(marker) ?? -1;
  return url && i >= 0 ? decodeURIComponent(url.slice(i + marker.length).split('?')[0]) : null;
}

/**
 * อัปโหลดรูปทัวร์แล้วตั้งเป็นรูปหลักทันที (ลบไฟล์เก่าที่เคยอัปโหลดให้ด้วย)
 * file มาจาก expo-image-picker (ขอ base64 มาด้วย จะได้ไม่ต้องอ่านไฟล์ซ้ำ)
 */
export async function uploadTourImage(
  tourId: string,
  file: PickedImage,
  previousUrl?: string | null,
): Promise<R<string>> {
  const up = await uploadImageFile(IMAGE_BUCKET, tourId, file, MAX_IMAGE_BYTES);
  if (up.data === null) return up;
  const { path, url } = up.data;
  const { error } = await supabase.from('tours').update({ image_url: url }).eq('id', tourId);
  if (error) {
    await supabase.storage.from(IMAGE_BUCKET).remove([path]);
    return fail(error);
  }
  const old = storagePath(previousUrl);
  if (old) await supabase.storage.from(IMAGE_BUCKET).remove([old]);
  return { data: url, error: null };
}

/** อัปโหลดไฟล์รูปไปที่ <folder>/... คืน path และ public URL */
export async function uploadImageFile(
  bucket: string,
  folder: string,
  file: PickedImage,
  maxBytes: number,
): Promise<R<{ path: string; url: string }>> {
  const mime = file.mimeType && IMAGE_TYPES[file.mimeType] ? file.mimeType : 'image/jpeg';
  let bytes: Uint8Array | ArrayBuffer;
  try {
    bytes = file.base64 ? base64ToBytes(file.base64) : await (await fetch(file.uri)).arrayBuffer();
  } catch {
    return { data: null, error: 'อ่านไฟล์รูปไม่ได้ ลองเลือกรูปอื่น' };
  }
  if (bytes.byteLength > maxBytes)
    return { data: null, error: `รูปใหญ่เกิน ${maxBytes / 1024 / 1024} MB ลองเลือกรูปที่เล็กลง` };
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${IMAGE_TYPES[mime]}`;
  const up = await supabase.storage.from(bucket).upload(path, bytes, { contentType: mime, upsert: false });
  if (up.error) return { data: null, error: imageError(up.error.message, bucket) };
  return { data: { path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl }, error: null };
}

async function removeStoredImages(urls: (string | null | undefined)[], bucket = IMAGE_BUCKET) {
  const paths = urls.map((u) => storagePath(u, bucket)).filter((p): p is string => !!p);
  if (paths.length > 0) await supabase.storage.from(bucket).remove(paths);
}

/** เพิ่มรูปในแกลเลอรีทัวร์ (ต่อท้าย) คืนแกลเลอรีใหม่ */
export async function addTourGalleryImage(tourId: string, file: PickedImage, gallery: string[]): Promise<R<string[]>> {
  if (gallery.length >= MAX_GALLERY) return { data: null, error: `ใส่รูปเพิ่มได้สูงสุด ${MAX_GALLERY} รูป` };
  const up = await uploadImageFile(IMAGE_BUCKET, tourId, file, MAX_IMAGE_BYTES);
  if (up.data === null) return up;
  const next = [...gallery, up.data.url];
  const { error } = await supabase.from('tours').update({ gallery: next }).eq('id', tourId);
  if (error) {
    await supabase.storage.from(IMAGE_BUCKET).remove([up.data.path]);
    return fail(error);
  }
  return { data: next, error: null };
}

/** ลบรูปออกจากแกลเลอรี (และลบไฟล์) */
export async function removeTourGalleryImage(tourId: string, url: string, gallery: string[]): Promise<R<string[]>> {
  const next = gallery.filter((u) => u !== url);
  const { error } = await supabase.from('tours').update({ gallery: next }).eq('id', tourId);
  if (error) return fail(error);
  await removeStoredImages([url]);
  return { data: next, error: null };
}

/** เลื่อนรูปในแกลเลอรี (dir -1 = ไปข้างหน้า, 1 = ไปข้างหลัง) */
export async function moveTourGalleryImage(
  tourId: string,
  url: string,
  dir: -1 | 1,
  gallery: string[],
): Promise<R<string[]>> {
  const i = gallery.indexOf(url);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= gallery.length) return { data: gallery, error: null };
  const next = [...gallery];
  [next[i], next[j]] = [next[j], next[i]];
  const { error } = await supabase.from('tours').update({ gallery: next }).eq('id', tourId);
  return error ? fail(error) : { data: next, error: null };
}

/** สลับรูปในแกลเลอรีขึ้นเป็นรูปหลัก (รูปหลักเดิมที่อัปโหลดไว้ย้ายมาอยู่ที่ตำแหน่งนั้นแทน) */
export async function makeGalleryImageCover(
  tourId: string,
  url: string,
  gallery: string[],
  currentCover: string | null | undefined,
): Promise<R<{ cover: string; gallery: string[] }>> {
  const keepOld = !!storagePath(currentCover);
  const next = gallery.flatMap((u) => (u === url ? (keepOld ? [currentCover!] : []) : [u]));
  const { error } = await supabase.from('tours').update({ image_url: url, gallery: next }).eq('id', tourId);
  return error ? fail(error) : { data: { cover: url, gallery: next }, error: null };
}

// ---------------------------------------------------------------
// โลโก้เอเจนซี (bucket "agency-logos", ไฟล์อยู่ที่ <agency_id>/..., แก้ได้เฉพาะเจ้าของ)
// ---------------------------------------------------------------

export async function uploadAgencyLogo(
  agencyId: string,
  file: PickedImage,
  previousUrl?: string | null,
): Promise<R<string>> {
  const up = await uploadImageFile(LOGO_BUCKET, agencyId, file, MAX_LOGO_BYTES);
  if (up.data === null) return up;
  const { error } = await supabase.rpc('agency_set_logo', { p_agency: agencyId, p_url: up.data.url });
  if (error) {
    await supabase.storage.from(LOGO_BUCKET).remove([up.data.path]);
    return fail(error);
  }
  await removeStoredImages([previousUrl], LOGO_BUCKET);
  return { data: up.data.url, error: null };
}

export async function removeAgencyLogo(agencyId: string, currentUrl: string | null | undefined): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_set_logo', { p_agency: agencyId, p_url: null });
  if (error) return fail(error);
  await removeStoredImages([currentUrl], LOGO_BUCKET);
  return { data: true, error: null };
}

/** ตั้งตำแหน่งทัวร์บนแผนที่ (null = ไม่แสดงบนแผนที่) */
export async function setTourLocation(tourId: string, coords: { lat: number; lng: number } | null): Promise<R<true>> {
  const { error } = await supabase
    .from('tours')
    .update({ lat: coords?.lat ?? null, lng: coords?.lng ?? null })
    .eq('id', tourId);
  return error ? fail(error) : { data: true, error: null };
}

/** เจ้าของโอนสิทธิ์ให้พนักงานในทีม (ตัวเองกลายเป็นพนักงาน) */
export async function transferAgencyOwnership(userId: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_transfer_ownership', { p_user: userId });
  return error ? fail(error) : { data: true, error: null };
}

/** เอารูปที่อัปโหลดออก กลับไปใช้ภาพวิวสำเร็จรูป */
export async function removeTourImage(tourId: string, currentUrl: string | null | undefined): Promise<R<true>> {
  const { error } = await supabase.from('tours').update({ image_url: null }).eq('id', tourId);
  if (error) return fail(error);
  const old = storagePath(currentUrl);
  if (old) await supabase.storage.from(IMAGE_BUCKET).remove([old]);
  return { data: true, error: null };
}

function imageError(message: string, bucket = IMAGE_BUCKET): string {
  const m = message.toLowerCase();
  const logo = bucket === LOGO_BUCKET;
  if (m.includes('bucket not found') && bucket !== 'review-photos')
    return `ยังไม่มีที่เก็บรูป (ยังไม่ได้รัน migration ${logo ? '20261213030000' : '20261213010000'})`;
  if (bucket === 'review-photos' && m.includes('bucket not found'))
    return 'ยังไม่มีที่เก็บรูปรีวิว (ยังไม่ได้รัน migration 20261223000000)';
  if (bucket === 'review-photos' && (m.includes('row-level security') || m.includes('unauthorized') || m.includes('403')))
    return 'แนบรูปได้เฉพาะทริปที่เดินทางแล้วและยังไม่ได้รีวิว';
  if (m.includes('row-level security') || m.includes('unauthorized') || m.includes('403'))
    return logo ? 'เปลี่ยนโลโก้ได้เฉพาะเจ้าของเอเจนซี' : 'ไม่มีสิทธิ์อัปโหลดรูปให้ทัวร์นี้';
  if (m.includes('mime') || m.includes('invalid_mime_type')) return 'รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP';
  if (m.includes('size') || m.includes('too large')) return logo ? 'รูปใหญ่เกิน 2 MB' : 'รูปใหญ่เกิน 5 MB';
  if (/network|fetch/.test(m)) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return 'อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่';
}

/** agencyId ใช้ตอนสร้างทัวร์ใหม่เท่านั้น (เจ้าของทัวร์เปลี่ยนภายหลังไม่ได้) */
export async function saveTour(input: TourInput, isNew: boolean, agencyId?: string): Promise<R<true>> {
  const { error } = isNew
    ? await supabase.from('tours').insert({ ...input, agency_id: agencyId ?? OFFICIAL_AGENCY_ID })
    : await supabase.from('tours').update(input).eq('id', input.id);
  return error ? fail(error) : { data: true, error: null };
}

export async function deleteTour(id: string): Promise<R<true>> {
  const { error, count } = await supabase.from('tours').delete({ count: 'exact' }).eq('id', id);
  if (error) return fail(error);
  if (count === 0) return { data: null, error: 'ลบไม่ได้ เพราะทัวร์นี้มีการจองแล้ว (ซ่อนทัวร์แทนได้)' };
  return { data: true, error: null };
}

export async function addDeparture(tourId: string, departure: string, seats: number): Promise<R<true>> {
  const { error } = await supabase
    .from('tour_departures')
    .insert({ tour_id: tourId, departure, seats_total: seats });
  return error ? fail(error) : { data: true, error: null };
}

export async function setDepartureSeats(tourId: string, departure: string, seats: number): Promise<R<true>> {
  const { error } = await supabase
    .from('tour_departures')
    .update({ seats_total: seats })
    .eq('tour_id', tourId)
    .eq('departure', departure);
  return error ? fail(error) : { data: true, error: null };
}

export async function deleteDeparture(tourId: string, departure: string): Promise<R<true>> {
  const { error, count } = await supabase
    .from('tour_departures')
    .delete({ count: 'exact' })
    .eq('tour_id', tourId)
    .eq('departure', departure);
  if (error) return fail(error);
  if (count === 0) return { data: null, error: 'ลบไม่ได้ เพราะรอบนี้มีคนจองแล้ว' };
  return { data: true, error: null };
}

export async function listBookings(filter: {
  tourId?: string;
  departure?: string;
  agencyId?: string;
}): Promise<R<AdminBooking[]>> {
  const base =
    'id, code, tour_id, departure, adults, children, contact_name, contact_phone, total, status, created_at, ' +
    'agency_id, commission, agency_payout, payout_id';
  let res;
  const sets = [
    base + ', checked_in_at, discount_pct, paid_at, refund_amount, cancelled_by', // 20261213010000
    base + ', checked_in_at, discount_pct',
    base,
  ];
  for (const columns of sets) {
    let q = supabase.from('bookings').select(columns).order('created_at', { ascending: false }).limit(500);
    if (filter.tourId) q = q.eq('tour_id', filter.tourId);
    if (filter.departure) q = q.eq('departure', filter.departure);
    if (filter.agencyId) q = q.eq('agency_id', filter.agencyId);
    res = await q;
    if (!res.error || !isMissingColumn(res.error.message)) break;
  }
  const { data, error } = res!;
  return error ? fail(error) : { data: data as unknown as AdminBooking[], error: null };
}

// ---------------------------------------------------------------
// เช็กอินหน้างาน
// ---------------------------------------------------------------

export type CheckInResult = 'ready' | 'checked_in' | 'already' | 'wrong_date' | 'not_paid' | 'cancelled' | 'not_found';

export type CheckInInfo = {
  result: CheckInResult;
  booking?: {
    id: string;
    code: string;
    tour_id: string;
    tour_title: string | null;
    departure: string;
    adults: number;
    children: number;
    contact_name: string;
    contact_phone: string;
    checked_in_at: string | null;
  };
};

/** ticket = ข้อความจาก QR หรือเลขที่จอง, commit=false ดูข้อมูลก่อน, true เช็กอินจริง */
export async function checkIn(ticket: string, commit: boolean): Promise<R<CheckInInfo>> {
  const { data, error } = await supabase.rpc('agency_check_in', { p_ticket: ticket, p_commit: commit });
  return error ? fail(error) : { data: data as CheckInInfo, error: null };
}

export async function undoCheckIn(bookingId: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_undo_check_in', { p_booking: bookingId });
  return error ? fail(error) : { data: true, error: null };
}

// ---------------------------------------------------------------
// ดีลไฟไหม้
// ---------------------------------------------------------------

/** pct = 0 คือปิดดีล, until = null คือจนกว่าจะปิดรับจอง */
export async function setDeal(tourId: string, departure: string, pct: number, until: string | null): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_set_deal', {
    p_tour: tourId,
    p_departure: departure,
    p_pct: pct,
    p_until: until,
  });
  return error ? fail(error) : { data: true, error: null };
}

export async function setBookingStatus(id: string, status: 'paid' | 'cancelled'): Promise<R<true>> {
  const { error } = await supabase.rpc('admin_set_booking_status', { booking_id: id, new_status: status });
  return error ? fail(error) : { data: true, error: null };
}

// ---------------------------------------------------------------
// เอเจนซี
// ---------------------------------------------------------------

export type AgencyApplication = {
  name: string;
  description: string;
  phone: string;
  email: string;
  licenseNo: string;
};

/** ผู้ใช้ทั่วไปสมัครเป็นเอเจนซี (สถานะเริ่มต้น = รออนุมัติ) */
export async function applyAgency(a: AgencyApplication): Promise<R<string>> {
  const { data, error } = await supabase.rpc('apply_agency', {
    p_name: a.name,
    p_description: a.description,
    p_phone: a.phone,
    p_email: a.email,
    p_license_no: a.licenseNo,
  });
  return error ? fail(error) : { data: data as string, error: null };
}

/** ผู้ดูแลแพลตฟอร์ม: รายชื่อเอเจนซีทั้งหมด พร้อมข้อมูลติดต่อ */
export async function listAgencies(): Promise<R<AdminAgency[]>> {
  const { data, error } = await supabase
    .from('agencies')
    .select(
      'id, name, description, status, created_at, ' +
        'agency_private (phone, email, license_no, commission_rate, review_note)',
    )
    .order('created_at', { ascending: false });
  if (error) return fail(error);
  type Row = Omit<AdminAgency, 'agency_private'> & {
    agency_private: AdminAgency['agency_private'] | NonNullable<AdminAgency['agency_private']>[];
  };
  const rows = (data as unknown as Row[]).map((r) => {
    const p = Array.isArray(r.agency_private) ? (r.agency_private[0] ?? null) : r.agency_private;
    return { ...r, agency_private: p && { ...p, commission_rate: Number(p.commission_rate) } };
  });
  return { data: rows, error: null };
}

/** ผู้ดูแลแพลตฟอร์ม: อนุมัติ / ปฏิเสธ / ระงับ และตั้งค่าคอมมิชชัน (0.1 = 10%) */
export async function reviewAgency(
  id: string,
  status: AgencyStatus,
  commissionRate: number | null,
  note: string | null,
): Promise<R<true>> {
  const { error } = await supabase.rpc('admin_review_agency', {
    p_agency: id,
    p_status: status,
    p_commission: commissionRate,
    p_note: note,
  });
  return error ? fail(error) : { data: true, error: null };
}

/** เอเจนซีดูอัตราค่าคอมมิชชันของตัวเอง */
// ---------------------------------------------------------------
// ตั้งค่าเอเจนซี (แก้ได้เฉพาะเจ้าของ) และพนักงาน
// ---------------------------------------------------------------

export type AgencySettings = {
  name: string;
  logo_url: string | null;
  description: string;
  cancel_policy: CancelPolicy;
  phone: string;
  email: string;
  license_no: string;
  commission_rate: number | null;
};

export async function getAgencySettings(agencyId: string): Promise<R<AgencySettings>> {
  let res = await supabase
    .from('agencies')
    .select('name, description, cancel_policy, logo_url, agency_private (phone, email, license_no, commission_rate)')
    .eq('id', agencyId)
    .maybeSingle();
  if (res.error && isMissingColumn(res.error.message)) {
    res = await supabase
      .from('agencies')
      .select('name, description, cancel_policy, agency_private (phone, email, license_no, commission_rate)')
      .eq('id', agencyId)
      .maybeSingle();
  }
  if (res.error && isMissingColumn(res.error.message)) {
    res = await supabase
      .from('agencies')
      .select('name, description, agency_private (phone, email, license_no, commission_rate)')
      .eq('id', agencyId)
      .maybeSingle();
  }
  if (res.error) return fail(res.error);
  if (!res.data) return { data: null, error: 'ไม่พบเอเจนซี' };
  type P = { phone: string; email: string; license_no: string; commission_rate: number };
  const row = res.data as unknown as {
    name: string;
    description: string;
    cancel_policy?: string;
    logo_url?: string | null;
    agency_private: P | P[] | null;
  };
  const p = Array.isArray(row.agency_private) ? (row.agency_private[0] ?? null) : row.agency_private;
  return {
    data: {
      name: row.name,
      logo_url: row.logo_url ?? null,
      description: row.description ?? '',
      cancel_policy: asPolicy(row.cancel_policy),
      phone: p?.phone ?? '',
      email: p?.email ?? '',
      license_no: p?.license_no ?? '',
      commission_rate: p ? Number(p.commission_rate) : null,
    },
    error: null,
  };
}

export async function saveAgencySettings(
  agencyId: string,
  s: Omit<AgencySettings, 'commission_rate' | 'logo_url'>,
): Promise<R<true>> {
  const pub = await supabase
    .from('agencies')
    .update({ name: s.name, description: s.description, cancel_policy: s.cancel_policy }, { count: 'exact' })
    .eq('id', agencyId);
  if (pub.error) return fail(pub.error);
  if (pub.count === 0) return { data: null, error: 'แก้ข้อมูลเอเจนซีได้เฉพาะเจ้าของเท่านั้น' };
  const priv = await supabase
    .from('agency_private')
    .update({ phone: s.phone, email: s.email, license_no: s.license_no })
    .eq('agency_id', agencyId);
  if (priv.error) return fail(priv.error);
  return { data: true, error: null };
}

export type AgencyMember = { user_id: string; role: 'owner' | 'staff'; email: string; joined_at: string; is_me: boolean };
export type AgencyInvite = { code: string; created_at: string; expires_at: string; used_at: string | null };

export async function listAgencyMembers(): Promise<R<AgencyMember[]>> {
  const { data, error } = await supabase.rpc('agency_list_members');
  return error ? fail(error) : { data: (data ?? []) as AgencyMember[], error: null };
}

export async function listAgencyInvites(agencyId: string): Promise<R<AgencyInvite[]>> {
  const { data, error } = await supabase
    .from('agency_invites')
    .select('code, created_at, expires_at, used_at')
    .eq('agency_id', agencyId)
    .is('used_by', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  return error ? fail(error) : { data: (data ?? []) as AgencyInvite[], error: null };
}

export async function createAgencyInvite(): Promise<R<string>> {
  const { data, error } = await supabase.rpc('agency_create_invite');
  return error ? fail(error) : { data: data as string, error: null };
}

export async function revokeAgencyInvite(code: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_revoke_invite', { p_code: code });
  return error ? fail(error) : { data: true, error: null };
}

export async function removeAgencyMember(userId: string): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_remove_member', { p_user: userId });
  return error ? fail(error) : { data: true, error: null };
}

/** ผู้ใช้ที่ได้รหัสเชิญ: เข้าร่วมเอเจนซีเป็นพนักงาน */
export async function acceptAgencyInvite(code: string): Promise<R<string>> {
  const { data, error } = await supabase.rpc('accept_agency_invite', { p_code: code.trim().toUpperCase() });
  return error ? fail(error) : { data: data as string, error: null };
}

export async function getMyCommissionRate(agencyId: string): Promise<number | null> {
  const { data } = await supabase
    .from('agency_private')
    .select('commission_rate')
    .eq('agency_id', agencyId)
    .maybeSingle();
  return data ? Number(data.commission_rate) : null;
}

// ---------------------------------------------------------------
// รอบโอนเงินให้เอเจนซี
// ---------------------------------------------------------------

/** agencyId = เฉพาะของเอเจนซีนั้น (ไม่ระบุ = ทุกเอเจนซี สำหรับผู้ดูแลแพลตฟอร์ม) */
export async function listPayouts(agencyId?: string): Promise<R<AdminPayout[]>> {
  let q = supabase
    .from('payouts')
    .select('id, agency_id, amount, bookings_count, status, reference, created_at, paid_at, agencies (name)')
    .order('created_at', { ascending: false })
    .limit(200);
  if (agencyId) q = q.eq('agency_id', agencyId);
  const { data, error } = await q;
  return error ? fail(error) : { data: data as unknown as AdminPayout[], error: null };
}

/** ผู้ดูแล: รวมการจองที่ชำระแล้วและถึงวันเดินทางแล้วของเอเจนซีเป็น 1 รอบโอน */
export async function createPayout(agencyId: string): Promise<R<true>> {
  const { error } = await supabase.rpc('admin_create_payout', { p_agency: agencyId });
  return error ? fail(error) : { data: true, error: null };
}

/** ผู้ดูแล: บันทึกว่าโอนเงินรอบนี้แล้ว พร้อมเลขอ้างอิงจากธนาคาร */
export async function markPayoutPaid(payoutId: string, reference: string): Promise<R<true>> {
  const { error } = await supabase.rpc('admin_mark_payout_paid', { p_payout: payoutId, p_reference: reference });
  return error ? fail(error) : { data: true, error: null };
}

/** ยกเลิกการจองที่เลยเวลาชำระ แล้วคืนที่นั่ง (คืนจำนวนที่ยกเลิก) */
export async function releaseExpiredBookings(): Promise<R<number>> {
  const { data, error } = await supabase.rpc('release_expired_bookings');
  return error ? fail(error) : { data: Number(data ?? 0), error: null };
}

/** สรุปยอดของเอเจนซีจากรายการจอง */
// ---------------------------------------------------------------
// รายงานยอดขาย (ฟังก์ชัน sales_report ในฐานข้อมูล)
// ---------------------------------------------------------------

export type SalesBucket = 'day' | 'week' | 'month';
export type SalesPoint = { d: string; net: number; commission: number; bookings: number; seats: number };
export type SalesReport = {
  bucket: SalesBucket;
  totals: {
    bookings: number;
    gross: number;
    refunds: number;
    net: number;
    commission: number;
    agency_payout: number;
    discounts: number;
    seats: number;
    cancelled: number;
  };
  created: { bookings: number; unpaid_cancelled: number };
  series: SalesPoint[];
  top_tours: { tour_id: string; title: string; bookings: number; seats: number; net: number; cancelled: number }[];
  by_agency: { agency_id: string; name: string; bookings: number; net: number; commission: number; cancelled: number }[];
  occupancy: { range_booked: number; range_total: number; next30_booked: number; next30_total: number };
};

/** agencyId = null: ทั้งแพลตฟอร์ม (ผู้ดูแลเท่านั้น) */
export async function getSalesReport(
  agencyId: string | null,
  from: string,
  to: string,
  bucket: SalesBucket,
): Promise<R<SalesReport>> {
  const { data, error } = await supabase.rpc('sales_report', {
    p_agency: agencyId,
    p_from: from,
    p_to: to,
    p_bucket: bucket,
  });
  if (error) return fail(error);
  return { data: data as SalesReport, error: null };
}

export function payoutSummary(bookings: AdminBooking[], today: string) {
  // รวมส่วนที่ไม่คืนของการจองที่ลูกค้ายกเลิก (ตรงกับ admin_create_payout)
  const paid = bookings.filter(
    (b) => !b.payout_id && (b.status === 'paid' || (b.status === 'cancelled' && !!b.paid_at && b.agency_payout > 0)),
  );
  const ready = paid.filter((b) => b.departure <= today);
  const upcoming = paid.filter((b) => b.departure > today);
  const sum = (list: AdminBooking[]) => list.reduce((s, b) => s + b.agency_payout, 0);
  return {
    readyAmount: sum(ready),
    readyCount: ready.length,
    upcomingAmount: sum(upcoming),
    upcomingCount: upcoming.length,
  };
}