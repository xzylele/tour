import type { Href } from 'expo-router';

// หน้าแรก (src/app/(tabs)/index.tsx) อยู่ที่ "/" ตอนรันจริง
// แต่ typed routes ของ Expo SDK 58 ไม่ได้สร้าง "/" ไว้ให้ (มีแค่ /index ซึ่งบนเว็บเป็น not-found)
export const HOME = '/' as Href;

/** หน้าแรกของหลังบ้าน (เหตุผลเดียวกับ HOME) */
export const ADMIN = '/admin' as Href;
