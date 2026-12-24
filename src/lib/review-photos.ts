import { uploadImageFile, type PickedImage } from '@/lib/admin-api';
import { supabase } from '@/lib/supabase';

// รูปในรีวิว (migration 20261223000000)
// reviews.photos เก็บ path ใน bucket "review-photos" เช่น <user_id>/<booking_id>/<ไฟล์>.jpg

export const REVIEW_PHOTO_BUCKET = 'review-photos';
export const MAX_REVIEW_PHOTOS = 5;
const MAX_BYTES = 5 * 1024 * 1024;

type R<T> = { data: T; error: null } | { data: null; error: string };

/** URL สาธารณะของรูป (ไม่ต้องเรียกเครือข่าย) */
export function reviewPhotoUrl(path: string): string {
  return supabase.storage.from(REVIEW_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** อัปโหลดรูปก่อนส่งรีวิว คืน path */
export async function uploadReviewPhoto(userId: string, bookingId: string, file: PickedImage): Promise<R<string>> {
  const up = await uploadImageFile(REVIEW_PHOTO_BUCKET, `${userId}/${bookingId}`, file, MAX_BYTES);
  return up.data === null ? up : { data: up.data.path, error: null };
}

/** ลบรูปที่อัปโหลดแล้วแต่เอาออกก่อนกดส่ง (ลบไม่สำเร็จไม่เป็นไร ไฟล์ไม่ได้ผูกกับรีวิว) */
export async function discardReviewPhotos(paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(REVIEW_PHOTO_BUCKET).remove(paths);
}
