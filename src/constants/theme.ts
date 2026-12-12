/**
 * Design tokens ของ TourDee — ลุค "Neo Voyage" (สว่าง) และ "Neo Voyage Night" (มืด)
 * ใช้ผ่าน useColors() / makeStyles() จาก '@/theme/theme-provider' เพื่อให้สลับโหมดได้
 */

const INK = '#0D1414';
const LIME = '#D7F25B';

const light = {
  bg: '#F3F4F1', // พื้นหลังแอป
  surface: '#FFFFFF', // การ์ด / ช่องกรอก
  surfaceMuted: '#EEF0EC', // ปุ่มรอง
  text: INK, // ตัวอักษรหลัก
  body: '#2E3A38', // ย่อหน้ายาว
  muted: '#5E6866', // ตัวอักษรรอง
  placeholder: '#6A7472',
  elevated: INK, // แถบเมนู / แผงลอย / ช่องสีเข้ม
  onElevated: '#FFFFFF',
  mutedOnInk: '#B9C2C0', // ตัวอักษรรองบน elevated
  selectedBg: INK, // ชิป/แท็บ/วันที่ที่เลือกอยู่
  selectedFg: '#FFFFFF',
  selectedMuted: '#B9C2C0',
  accentBtnBg: INK, // ปุ่ม + ในหน้าจอง, ปุ่มล้างคำค้นหา
  accentBtnFg: LIME,
  tagOnSelectedBg: LIME, // ป้ายเล็กบนการ์ดวันที่ที่เลือก
  tagOnSelectedFg: INK,
  segInactive: '#4A5452',
  lime: LIME,
  onLime: INK, // ตัวอักษร/ไอคอนบนพื้นเขียวมะนาว (ทุกโหมด)
  limeSoft: '#EEF6C9',
  limeDot: '#9DBB1F',
  track: '#DADDD8',
  dashed: '#E1E4DF',
  dotted: '#C9CEC9',
  danger: '#B42318',
  warningBg: '#FFE9C7',
  warningFg: '#7A4100',
  successBg: '#DDF3E4',
  successFg: '#14532D',
  cancelBg: '#F6E1DC',
  cancelFg: '#8A2A12',
  heartOn: '#C2410C',
  glass: 'rgba(255,255,255,0.88)', // ปุ่มกลมบนภาพ
  onGlass: INK,
  glassDark: 'rgba(13,20,20,0.66)', // แผงข้อความบนภาพ
  sceneScrim: 'rgba(5,8,10,0)', // ไม่หรี่ภาพในโหมดสว่าง
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#0B0F0F',
  surface: '#161C1C',
  surfaceMuted: '#222B2B',
  text: '#F2F4F1',
  body: '#D3D9D6',
  muted: '#9AA5A2',
  placeholder: '#7E8986',
  elevated: '#222B2B',
  onElevated: '#FFFFFF',
  mutedOnInk: '#B9C2C0',
  selectedBg: LIME,
  selectedFg: INK,
  selectedMuted: '#2E3A12',
  accentBtnBg: LIME,
  accentBtnFg: INK,
  tagOnSelectedBg: INK,
  tagOnSelectedFg: LIME,
  segInactive: '#B9C2C0',
  lime: LIME,
  onLime: INK,
  limeSoft: '#2A3315',
  limeDot: '#B5D43A',
  track: '#2C3636',
  dashed: '#2C3636',
  dotted: '#3A4646',
  danger: '#FF8A75',
  warningBg: '#3A2A10',
  warningFg: '#FFC870',
  successBg: '#12301F',
  successFg: '#7EE2A8',
  cancelBg: '#3A1A14',
  cancelFg: '#FF9C85',
  heartOn: '#FF7A5C',
  glass: 'rgba(22,28,28,0.80)',
  onGlass: '#F2F4F1',
  glassDark: 'rgba(8,12,12,0.72)',
  sceneScrim: 'rgba(5,8,10,0.32)',
};

export const Palettes = { light, dark };
export type Scheme = keyof typeof Palettes;

// ฟอนต์ที่โหลดใน src/app/_layout.tsx — ใช้ชื่อ family ตรง ๆ แทน fontWeight
export const Font = {
  display: 'Prompt_700Bold',
  displaySemi: 'Prompt_600SemiBold',
  regular: 'IBMPlexSansThai_400Regular',
  medium: 'IBMPlexSansThai_500Medium',
  semi: 'IBMPlexSansThai_600SemiBold',
  bold: 'IBMPlexSansThai_700Bold',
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
  pill: 999,
} as const;

export const MaxContentWidth = 640;
export const TabBarHeight = 64;
