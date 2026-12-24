/**
 * Design tokens ของ TourDee — "แต่ละที่มีสีของตัวเอง"
 * สีพื้นอ่อนเปลี่ยนตามหมวดทริป (tint*) ปุ่มหลักสีแดงชาด (action) ตัวอักษรสีทะเลลึก
 * ใช้ผ่าน useColors() / makeStyles() จาก '@/theme/theme-provider' เพื่อให้สลับโหมดได้
 */

const INK = '#06262D';
const MARIGOLD = '#FFD37A';
const VERMILION = '#D4330F';

const light = {
  bg: '#F2F6F6', // พื้นหลังแอป
  surface: '#FFFFFF', // การ์ด / ช่องกรอก
  surfaceMuted: '#DCE7E8', // ปุ่มรอง
  text: INK, // ตัวอักษรหลัก
  body: '#23414A', // ย่อหน้ายาว
  muted: '#4A6268', // ตัวอักษรรอง
  placeholder: '#566E74',
  action: VERMILION, // ปุ่มหลักของหน้า (ใช้ที่เดียวต่อหน้า)
  onAction: '#FFFFFF',
  tintSea: '#BDE8EA', // สีตามหมวดทริป ใช้ผ่าน categoryTint()
  tintHill: '#CDE5CF',
  tintCity: MARIGOLD,
  tintAbroad: '#FFCDBD',
  feature: INK, // การ์ดเด่น เช่น ดีลไฟไหม้
  onFeature: '#FFFFFF',
  elevated: INK, // แถบเมนู / แผงลอย / ช่องสีเข้ม
  onElevated: '#FFFFFF',
  mutedOnInk: '#B7CCD0', // ตัวอักษรรองบน elevated
  selectedBg: INK, // ชิป/แท็บ/วันที่ที่เลือกอยู่
  selectedFg: '#FFFFFF',
  selectedMuted: '#B7CCD0',
  accentBtnBg: INK, // ปุ่ม + ในหน้าจอง, ปุ่มล้างคำค้นหา
  accentBtnFg: '#FFFFFF',
  tagOnSelectedBg: MARIGOLD, // ป้ายเล็กบนการ์ดวันที่ที่เลือก
  tagOnSelectedFg: INK,
  segInactive: '#4A6268',
  marigold: MARIGOLD, // สีเน้นรอง: ป้าย จุดสถานะ ฟองแชทของเรา
  onMarigold: INK, // ตัวอักษร/ไอคอนบนพื้นดาวเรือง (ทุกโหมด)
  marigoldSoft: '#FFF0CC',
  marigoldDot: '#C98A00',
  track: '#D5E0E1',
  dashed: '#C9D7D9',
  dotted: '#B4C6C9',
  danger: '#B42318',
  warningBg: '#FFE9C7',
  warningFg: '#7A4100',
  successBg: '#DDF3E4',
  successFg: '#14532D',
  cancelBg: '#F6E1DC',
  cancelFg: '#8A2A12',
  heartOn: VERMILION,
  glass: 'rgba(255,255,255,0.88)', // ปุ่มกลมบนภาพ
  onGlass: INK,
  glassDark: 'rgba(6,38,45,0.74)', // แผงข้อความบนภาพ
  sceneScrim: 'rgba(5,8,10,0)', // ไม่หรี่ภาพในโหมดสว่าง
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#06181D',
  surface: '#0F272D',
  surfaceMuted: '#1B3A42',
  text: '#F3F8F8',
  body: '#D2DFE1',
  muted: '#9DB6BB',
  placeholder: '#8AA4A9',
  action: VERMILION,
  onAction: '#FFFFFF',
  tintSea: '#0F4148',
  tintHill: '#1D4229',
  tintCity: '#4C3A10',
  tintAbroad: '#55291C',
  feature: MARIGOLD,
  onFeature: INK,
  elevated: '#1B3A42',
  onElevated: '#FFFFFF',
  mutedOnInk: '#B7CCD0',
  selectedBg: MARIGOLD,
  selectedFg: INK,
  selectedMuted: '#4A3708',
  accentBtnBg: MARIGOLD,
  accentBtnFg: INK,
  tagOnSelectedBg: INK,
  tagOnSelectedFg: MARIGOLD,
  segInactive: '#B7CCD0',
  marigold: MARIGOLD,
  onMarigold: INK,
  marigoldSoft: '#3A2E12',
  marigoldDot: '#E8B64C',
  track: '#24434A',
  dashed: '#24434A',
  dotted: '#33565E',
  danger: '#FF8A75',
  warningBg: '#3A2A10',
  warningFg: '#FFC870',
  successBg: '#12301F',
  successFg: '#7EE2A8',
  cancelBg: '#3A1A14',
  cancelFg: '#FF9C85',
  heartOn: '#FF7A5C',
  glass: 'rgba(15,39,45,0.84)',
  onGlass: '#F3F8F8',
  glassDark: 'rgba(6,24,29,0.76)',
  sceneScrim: 'rgba(5,8,10,0.18)',
};

/** สีพื้นประจำหมวดทริป */
export function categoryTint(C: Palette, category: 'ทะเล' | 'ภูเขา' | 'เมือง' | 'ต่างประเทศ'): string {
  return { ทะเล: C.tintSea, ภูเขา: C.tintHill, เมือง: C.tintCity, ต่างประเทศ: C.tintAbroad }[category];
}

export const Palettes = { light, dark };
export type Scheme = keyof typeof Palettes;

// ฟอนต์ที่โหลดใน src/app/_layout.tsx — ใช้ชื่อ family ตรง ๆ แทน fontWeight
export const Font = {
  display: 'Anuphan_700Bold',
  displaySemi: 'Anuphan_600SemiBold',
  regular: 'IBMPlexSansThaiLooped_400Regular',
  medium: 'IBMPlexSansThaiLooped_500Medium',
  semi: 'IBMPlexSansThaiLooped_600SemiBold',
  bold: 'IBMPlexSansThaiLooped_700Bold',
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  card: 28,
  big: 32,
  field: 20,
  button: 16,
  pill: 999,
} as const;

export const MaxContentWidth = 640;
export const TabBarHeight = 64;
