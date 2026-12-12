import type { ImageSource } from 'expo-image';

/**
 * รูปภาพทัวร์จริงที่รวมไว้ในแอป (42 ทัวร์ โหลดได้ทันทีแม้ไม่มีอินเทอร์เน็ต)
 * ใช้เป็นค่าเริ่มต้นและภาพสำรองคู่กับ image_url จาก Supabase
 */
export const LOCAL_TOUR_IMAGES: Record<string, ImageSource> = {
  // ทัวร์ชุดแรก (12 ทัวร์)
  'phuket-phiphi': require('@/assets/images/tours/phuket-phiphi.jpg'),
  'krabi-4-islands': require('@/assets/images/tours/krabi-4-islands.jpg'),
  'samui-angthong': require('@/assets/images/tours/samui-angthong.jpg'),
  'chiangmai-inthanon': require('@/assets/images/tours/chiangmai-inthanon.jpg'),
  'nan-slow-life': require('@/assets/images/tours/nan-slow-life.jpg'),
  'chiangrai-phuchifa': require('@/assets/images/tours/chiangrai-phuchifa.jpg'),
  'bangkok-old-town': require('@/assets/images/tours/bangkok-old-town.jpg'),
  'ayutthaya-heritage': require('@/assets/images/tours/ayutthaya-heritage.jpg'),
  'bangkok-yaowarat-cruise': require('@/assets/images/tours/bangkok-yaowarat-cruise.jpg'),
  'japan-tokyo-fuji': require('@/assets/images/tours/japan-tokyo-fuji.jpg'),
  'korea-seoul': require('@/assets/images/tours/korea-seoul.jpg'),
  'switzerland-jungfrau': require('@/assets/images/tours/switzerland-jungfrau.jpg'),

  // ทัวร์เพิ่มเติม (30 ทัวร์)
  'similan-islands': require('@/assets/images/tours/similan-islands.jpg'),
  'lipe-satun': require('@/assets/images/tours/lipe-satun.jpg'),
  'koh-tao-nangyuan': require('@/assets/images/tours/koh-tao-nangyuan.jpg'),
  'koh-chang-trad': require('@/assets/images/tours/koh-chang-trad.jpg'),
  'phangnga-jamesbond': require('@/assets/images/tours/phangnga-jamesbond.jpg'),
  'huahin-pranburi': require('@/assets/images/tours/huahin-pranburi.jpg'),
  'koh-larn-pattaya': require('@/assets/images/tours/koh-larn-pattaya.jpg'),
  'surin-islands': require('@/assets/images/tours/surin-islands.jpg'),
  'pai-maehongson': require('@/assets/images/tours/pai-maehongson.jpg'),
  'khaoyai-nature': require('@/assets/images/tours/khaoyai-nature.jpg'),
  'khaokho-phutabberk': require('@/assets/images/tours/khaokho-phutabberk.jpg'),
  'chiangdao-monjam': require('@/assets/images/tours/chiangdao-monjam.jpg'),
  'phukradueng-loei': require('@/assets/images/tours/phukradueng-loei.jpg'),
  'kanchanaburi-erawan': require('@/assets/images/tours/kanchanaburi-erawan.jpg'),
  'khaosok-cheowlan': require('@/assets/images/tours/khaosok-cheowlan.jpg'),
  'sukhothai-heritage': require('@/assets/images/tours/sukhothai-heritage.jpg'),
  'phuket-old-town': require('@/assets/images/tours/phuket-old-town.jpg'),
  'lampang-horse-carriage': require('@/assets/images/tours/lampang-horse-carriage.jpg'),
  'amphawa-maeklong': require('@/assets/images/tours/amphawa-maeklong.jpg'),
  'chiangmai-nimman-art': require('@/assets/images/tours/chiangmai-nimman-art.jpg'),
  'nakhonpathom-damnoen': require('@/assets/images/tours/nakhonpathom-damnoen.jpg'),
  'japan-osaka-kyoto': require('@/assets/images/tours/japan-osaka-kyoto.jpg'),
  'japan-hokkaido-snow': require('@/assets/images/tours/japan-hokkaido-snow.jpg'),
  'korea-busan-beach': require('@/assets/images/tours/korea-busan-beach.jpg'),
  'taiwan-taipei-jiufen': require('@/assets/images/tours/taiwan-taipei-jiufen.jpg'),
  'vietnam-danang-banahills': require('@/assets/images/tours/vietnam-danang-banahills.jpg'),
  'singapore-marina-bay': require('@/assets/images/tours/singapore-marina-bay.jpg'),
  'france-paris-eiffel': require('@/assets/images/tours/france-paris-eiffel.jpg'),
  'italy-rome-venice': require('@/assets/images/tours/italy-rome-venice.jpg'),
  'iceland-northern-lights': require('@/assets/images/tours/iceland-northern-lights.jpg'),
};

export function resolveTourImage(tourId: string, imageUrl?: string | null): ImageSource | undefined {
  // รูปที่เอเจนซีอัปโหลดเอง (Supabase Storage) มาก่อนรูปที่ติดมากับแอป
  if (imageUrl?.includes('/storage/v1/object/public/tour-images/')) return { uri: imageUrl };
  if (LOCAL_TOUR_IMAGES[tourId]) return LOCAL_TOUR_IMAGES[tourId];
  if (imageUrl) return { uri: imageUrl };
  return undefined;
}
