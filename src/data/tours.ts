import type { ImageSource } from 'expo-image';

import { AGENCIES, agencyRef } from '@/data/agencies';
import { EXTRA_TOURS } from '@/data/extra-tours';
import { TOUR_COORDS, type LatLng } from '@/data/tour-coords';
import { LOCAL_TOUR_IMAGES } from '@/data/tour-images';

// ข้อมูลทัวร์ตัวอย่าง: ใช้เมื่อยังไม่ได้ตั้งค่า Supabase หรือโหลดจากเซิร์ฟเวอร์ไม่ได้
// ข้อมูลจริงอยู่ในตาราง tours / tour_departures (ดู supabase/seed/tours.sql)
// โค้ดหน้าจอควรใช้ useTours() จาก '@/store/tours' แทนการ import TOURS ตรง ๆ

export const CATEGORIES = ['ทั้งหมด', 'ทะเล', 'ภูเขา', 'เมือง', 'ต่างประเทศ'] as const;
export type Category = (typeof CATEGORIES)[number];

export type ItineraryDay = {
  day: number;
  title: string;
  detail: string;
};

export type SceneColors = {
  sky: string;
  sun: string;
  far: string;
  mid: string;
  near: string;
};

export type Tour = {
  id: string;
  title: string;
  location: string;
  /** ชื่อสั้นสำหรับป้ายบนการ์ด */
  place: string;
  category: Exclude<Category, 'ทั้งหมด'>;
  /** สีของภาพวิวประกอบ (ใช้เป็นพื้นหลังระหว่างโหลดรูปและกรณีโหลดรูปไม่สำเร็จ) */
  scene: SceneColors;
  /** รูปภาพทัวร์จริง (ไฟล์ในแอปหรือ URL) */
  image?: ImageSource;
  /** ลิงก์รูปภาพทัวร์สำหรับซิงก์กับ Supabase */
  imageUrl?: string;
  /** พิกัดสำหรับหน้าแผนที่ (ไม่มี = ไม่แสดงบนแผนที่) */
  coords?: LatLng;
  /** รูปเพิ่มเติม (URL) ไม่รวมรูปหลัก */
  gallery?: string[];
  /** เอเจนซีผู้จัดทัวร์ (มาจาก Supabase) */
  agency?: { id: string; name: string; logo?: string | null };
  /** สนามบินปลายทาง สำหรับบัตรแบบบอร์ดดิ้งพาสในหน้า "ทริปของฉัน" */
  airport: { code: string; city: string };
  days: number;
  nights: number;
  price: number; // ราคาผู้ใหญ่ต่อท่าน (บาท)
  childPrice: number; // ราคาเด็กต่อท่าน (บาท)
  rating: number;
  reviews: number;
  description: string;
  highlights: string[];
  itinerary: ItineraryDay[];
  departures: string[]; // วันเดินทาง รูปแบบ YYYY-MM-DD
  maxPerBooking: number;
  /** ที่นั่งคงเหลือต่อวันเดินทาง */
  seatsLeft?: Record<string, number>;
  /** ดีลไฟไหม้ต่อวันเดินทาง (ดู lib/deals.ts) */
  deals?: Record<string, { pct: number; until: string | null }>;
};

const CORE_TOURS: Tour[] = [
  {
    id: 'phuket-phiphi',
    title: 'ภูเก็ต เกาะพีพี อ่าวมาหยา',
    location: 'ภูเก็ต · กระบี่',
    category: 'ทะเล',
    place: 'ภูเก็ต',
    scene: { sky: '#9FD8E6', sun: '#FFD27A', far: '#2F7F6A', mid: '#3FA08A', near: '#138BA6' },
    image: LOCAL_TOUR_IMAGES['phuket-phiphi'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/ca/Playa_Maya%2C_Ko_Phi_Phi%2C_Tailandia%2C_2013-08-19%2C_DD_05.JPG/1280px-Playa_Maya%2C_Ko_Phi_Phi%2C_Tailandia%2C_2013-08-19%2C_DD_05.JPG',
    agency: agencyRef(AGENCIES.andaman),
    airport: { code: 'HKT', city: 'ภูเก็ต' },
    days: 3,
    nights: 2,
    price: 6900,
    childPrice: 4900,
    rating: 4.8,
    reviews: 312,
    description:
      'เที่ยวทะเลอันดามันแบบสบาย ๆ ล่องเรือสปีดโบ๊ทชมเกาะพีพี อ่าวมาหยา ดำน้ำตื้นดูปะการัง และพักโรงแรมใกล้หาดป่าตอง',
    highlights: ['สปีดโบ๊ทเกาะพีพี', 'อ่าวมาหยา', 'ดำน้ำตื้นชมปะการัง', 'จุดชมวิวแหลมพรหมเทพ', 'โรงแรม 4 ดาว'],
    itinerary: [
      { day: 1, title: 'ถึงภูเก็ต · เมืองเก่า', detail: 'รับที่สนามบิน เดินเล่นย่านเมืองเก่าชิโน-โปรตุกีส เช็กอินโรงแรม' },
      { day: 2, title: 'เกาะพีพี · อ่าวมาหยา', detail: 'ล่องเรือสปีดโบ๊ทเที่ยวเกาะพีพีเล อ่าวปิเละ ดำน้ำตื้น บุฟเฟต์บนเกาะ' },
      { day: 3, title: 'แหลมพรหมเทพ · กลับบ้าน', detail: 'ชมวิวทะเลอันดามัน ช้อปของฝากพื้นเมือง ส่งสนามบิน' },
    ],
    departures: ['2027-01-15', '2027-01-29', '2027-02-12', '2027-02-26'],
    seatsLeft: { '2027-01-15': 4, '2027-01-29': 12, '2027-02-12': 0, '2027-02-26': 16 },
    maxPerBooking: 10,
  },
  {
    id: 'chiangmai-inthanon',
    title: 'เชียงใหม่ ดอยอินทนนท์',
    location: 'เชียงใหม่',
    category: 'ภูเขา',
    place: 'เชียงใหม่',
    scene: { sky: '#CFE4D2', sun: '#FFE08A', far: '#3B6E4E', mid: '#5E9A63', near: '#9CC77B' },
    image: LOCAL_TOUR_IMAGES['chiangmai-inthanon'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Doi_Inthanon%2C_View_of_the_mountains%2C_Thailand.jpg/1280px-Doi_Inthanon%2C_View_of_the_mountains%2C_Thailand.jpg',
    airport: { code: 'CNX', city: 'เชียงใหม่' },
    agency: agencyRef(AGENCIES.lanna),
    days: 3,
    nights: 2,
    price: 5500,
    childPrice: 3900,
    rating: 4.7,
    reviews: 205,
    description:
      'สัมผัสอากาศหนาวบนยอดดอยที่สูงที่สุดในไทย ชมพระมหาธาตุนภเมทนีดลฯ น้ำตกวชิรธาร และเดินเล่นถนนคนเดิน',
    highlights: ['ยอดดอยอินทนนท์', 'กิ่วแม่ปาน', 'น้ำตกวชิรธาร', 'ถนนคนเดินวัวลาย', 'ขันโตกดินเนอร์'],
    itinerary: [
      { day: 1, title: 'ถึงเชียงใหม่ · วัดพระธาตุดอยสุเทพ', detail: 'ไหว้พระ ชมวิวเมืองเชียงใหม่ ทานขันโตกดินเนอร์' },
      { day: 2, title: 'ดอยอินทนนท์ · กิ่วแม่ปาน', detail: 'ยอดดอยสูงสุดแดนสยาม พระมหาธาตุเจดีย์คู่ น้ำตกวชิรธาร' },
      { day: 3, title: 'นิมมานฯ · กลับบ้าน', detail: 'คาเฟ่ย่านนิมมาน ช้อปของฝากตลาดวโรรส ส่งสนามบิน' },
    ],
    departures: ['2027-01-08', '2027-01-22', '2027-02-05'],
    seatsLeft: { '2027-01-08': 6, '2027-01-22': 14, '2027-02-05': 18 },
    maxPerBooking: 10,
  },
  {
    id: 'krabi-4-islands',
    title: 'กระบี่ ทัวร์ 4 เกาะ ไร่เลย์',
    location: 'กระบี่',
    category: 'ทะเล',
    place: 'กระบี่',
    scene: { sky: '#B8E6EC', sun: '#FFB86B', far: '#4D8C5E', mid: '#2FA3A0', near: '#0F7F9A' },
    image: LOCAL_TOUR_IMAGES['krabi-4-islands'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Limestone_karst_cliff_and_longtail_boats_at_Railay_West_Beach_Krabi.jpg/1280px-Limestone_karst_cliff_and_longtail_boats_at_Railay_West_Beach_Krabi.jpg',
    airport: { code: 'KBV', city: 'กระบี่' },
    agency: agencyRef(AGENCIES.official),
    days: 2,
    nights: 1,
    price: 3900,
    childPrice: 2500,
    rating: 4.6,
    reviews: 158,
    description: 'ทะเลแหวก เกาะไก่ เกาะทับ หาดไร่เลย์ และถ้ำพระนาง เที่ยวครบในทริปสั้น ๆ เหมาะกับวันหยุดสุดสัปดาห์',
    highlights: ['ทะเลแหวก', 'หาดไร่เลย์ · ถ้ำพระนาง', 'เกาะไก่', 'พักริมหาดอ่าวนาง'],
    itinerary: [
      { day: 1, title: 'ถึงกระบี่ · อ่าวนาง', detail: 'เช็กอินที่พัก เดินเล่นริมหาด ชมพระอาทิตย์ตก' },
      { day: 2, title: 'ทัวร์ 4 เกาะ · ไร่เลย์', detail: 'ล่องเรือหางยาวชมทะเลแหวก ดำน้ำตื้นเกาะปอดะ ส่งสนามบินช่วงเย็น' },
    ],
    departures: ['2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31'],
    seatsLeft: { '2027-01-10': 5, '2027-01-17': 11, '2027-01-24': 9, '2027-01-31': 16 },
    maxPerBooking: 8,
  },
  {
    id: 'samui-angthong',
    title: 'เกาะสมุย หมู่เกาะอ่างทอง',
    location: 'สุราษฎร์ธานี',
    category: 'ทะเล',
    place: 'สมุย',
    scene: { sky: '#A8DDE8', sun: '#FFD685', far: '#2D6B5F', mid: '#3B9587', near: '#1D7E91' },
    image: LOCAL_TOUR_IMAGES['samui-angthong'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Ang_Thong_National_Park_seen_from_the_Pha_Jun_Jaras_Viewpoint.jpg/1280px-Ang_Thong_National_Park_seen_from_the_Pha_Jun_Jaras_Viewpoint.jpg',
    airport: { code: 'USM', city: 'เกาะสมุย' },
    agency: agencyRef(AGENCIES.andaman),
    days: 3,
    nights: 2,
    price: 7500,
    childPrice: 5400,
    rating: 4.8,
    reviews: 142,
    description:
      'พักรีสอร์ทติดหาดเฉวง ล่องเรือชมอุทยานแห่งชาติหมู่เกาะอ่างทอง พายเรือคายัคทะเลใน และชมวิวผาจันทร์จรัส',
    highlights: ['จุดชมวิวผาจันทร์จรัส', 'ทะเลในเกาะแม่เกาะ', 'พายเรือคายัค', 'รีสอร์ทติดหาดเฉวง'],
    itinerary: [
      { day: 1, title: 'ถึงเกาะสมุย · หาดเฉวง', detail: 'รับที่สนามบินสมุย แวะหินตาหินยาย เช็กอินรีสอร์ทติดทะเล' },
      { day: 2, title: 'อุทยานฯ หมู่เกาะอ่างทอง', detail: 'ล่องเรือชม 42 เกาะ ขึ้นจุดชมวิวผาจันทร์จรัส พายคายัคทะเลใน' },
      { day: 3, title: 'วัดพระใหญ่ · กลับบ้าน', detail: 'ไหว้พระใหญ่เกาะฟาน คาเฟ่วิวทะเล ส่งสนามบิน' },
    ],
    departures: ['2027-01-20', '2027-02-03', '2027-02-17'],
    seatsLeft: { '2027-01-20': 7, '2027-02-03': 13, '2027-02-17': 19 },
    maxPerBooking: 8,
  },
  {
    id: 'bangkok-old-town',
    title: 'กรุงเทพฯ ไหว้พระ 9 วัด',
    location: 'กรุงเทพมหานคร',
    category: 'เมือง',
    place: 'กรุงเทพฯ',
    scene: { sky: '#FBDDB8', sun: '#F26A3D', far: '#C9873A', mid: '#9A5E2A', near: '#6B3F1F' },
    image: LOCAL_TOUR_IMAGES['bangkok-old-town'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/02/Sunset_at_Wat_Arun%2C_Bangkok_%282026%29_-_IMG_02.jpg/1280px-Sunset_at_Wat_Arun%2C_Bangkok_%282026%29_-_IMG_02.jpg',
    agency: agencyRef(AGENCIES.siam),
    airport: { code: 'BKK', city: 'กรุงเทพฯ' },
    days: 1,
    nights: 0,
    price: 1290,
    childPrice: 890,
    rating: 4.5,
    reviews: 96,
    description: 'ทัวร์วันเดียวไหว้พระเสริมสิริมงคล วัดพระแก้ว วัดโพธิ์ วัดอรุณฯ พร้อมล่องเรือเจ้าพระยาและอาหารกลางวัน',
    highlights: ['วัดพระแก้ว', 'วัดอรุณราชวราราม', 'ล่องเรือเจ้าพระยา', 'รถรับส่งในเมือง'],
    itinerary: [
      { day: 1, title: 'ไหว้พระ 9 วัดรอบเกาะรัตนโกสินทร์', detail: 'เริ่ม 07:00 จบ 17:00 รวมอาหารกลางวันและค่าเข้าชมทุกวัด' },
    ],
    departures: ['2027-01-09', '2027-01-16', '2027-01-23'],
    seatsLeft: { '2027-01-09': 8, '2027-01-16': 15, '2027-01-23': 20 },
    maxPerBooking: 12,
  },
  {
    id: 'ayutthaya-heritage',
    title: 'อยุธยา มรดกโลก ล่องเรือแม่น้ำ',
    location: 'พระนครศรีอยุธยา',
    category: 'เมือง',
    place: 'อยุธยา',
    scene: { sky: '#F5D8B5', sun: '#E8854A', far: '#9E6135', mid: '#7D4B28', near: '#56341C' },
    image: LOCAL_TOUR_IMAGES['ayutthaya-heritage'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Wat_Chai_Watthanaram_-_Ayutthaya.jpg/1280px-Wat_Chai_Watthanaram_-_Ayutthaya.jpg',
    airport: { code: 'DMK', city: 'อยุธยา' },
    agency: agencyRef(AGENCIES.siam),
    days: 1,
    nights: 0,
    price: 1590,
    childPrice: 1090,
    rating: 4.7,
    reviews: 128,
    description:
      'ตามรอยประวัติศาสตร์กรุงเก่า ชมวัดไชยวัฒนาราม วัดมหาธาตุ ใส่ชุดไทยถ่ายรูป และทานกุ้งแม่น้ำเผาริมน้ำเจ้าพระยา',
    highlights: ['วัดไชยวัฒนาราม', 'วัดมหาธาตุ', 'กุ้งแม่น้ำเผา', 'ล่องเรือรอบเกาะเมือง'],
    itinerary: [
      {
        day: 1,
        title: 'อุทยานประวัติศาสตร์ · ล่องเรือเย็น',
        detail: 'ออกเดินทางจากกรุงเทพฯ เที่ยววัดมหาธาตุ วัดพระศรีสรรเพชญ์ ทานกุ้งเผา และชมพระอาทิตย์ตกที่วัดไชยวัฒนาราม',
      },
    ],
    departures: ['2027-01-11', '2027-01-18', '2027-01-25'],
    seatsLeft: { '2027-01-11': 3, '2027-01-18': 14, '2027-01-25': 17 },
    maxPerBooking: 12,
  },
  {
    id: 'bangkok-yaowarat-cruise',
    title: 'กรุงเทพฯ ล่องเรือดินเนอร์เจ้าพระยา',
    location: 'กรุงเทพมหานคร',
    category: 'เมือง',
    place: 'เจ้าพระยา',
    scene: { sky: '#24304C', sun: '#F9C46B', far: '#3B486B', mid: '#25314F', near: '#151E33' },
    image: LOCAL_TOUR_IMAGES['bangkok-yaowarat-cruise'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Chao_Phraya_River_from_Iconsiam_at_night%2C_Bangkok.jpg/1280px-Chao_Phraya_River_from_Iconsiam_at_night%2C_Bangkok.jpg',
    agency: agencyRef(AGENCIES.official),
    airport: { code: 'BKK', city: 'กรุงเทพฯ' },
    days: 1,
    nights: 0,
    price: 1890,
    childPrice: 1290,
    rating: 4.8,
    reviews: 214,
    description:
      'ชมไฟยามค่ำคืนสองฝั่งแม่น้ำเจ้าพระยาจากไอคอนสยามผ่านวัดอรุณฯ สะพานพระราม 8 พร้อมบุฟเฟต์ซีฟู้ดและดนตรีสดบนเรือ',
    highlights: ['บุฟเฟต์ซีฟู้ดบนเรือ', 'วิวไอคอนสยาม · วัดอรุณฯ', 'ดนตรีสดดาดฟ้าเปิดโล่ง', 'เดินเล่นเยาวราช'],
    itinerary: [
      {
        day: 1,
        title: 'เยาวราช · ดินเนอร์ครูซเจ้าพระยา',
        detail: 'เดินชิมสตรีทฟู้ดเยาวราชช่วงเย็น ลงทะเบียนขึ้นเรือที่ไอคอนสยาม ล่องเรือดินเนอร์ 2 ชั่วโมงเต็ม',
      },
    ],
    departures: ['2027-01-12', '2027-01-19', '2027-01-26'],
    seatsLeft: { '2027-01-12': 6, '2027-01-19': 10, '2027-01-26': 18 },
    maxPerBooking: 10,
  },
  {
    id: 'nan-slow-life',
    title: 'น่าน เมืองเก่า ดอยเสมอดาว',
    location: 'น่าน',
    category: 'ภูเขา',
    place: 'น่าน',
    scene: { sky: '#E8E8C8', sun: '#FFD27A', far: '#5E7F33', mid: '#8DB052', near: '#B9D27A' },
    image: LOCAL_TOUR_IMAGES['nan-slow-life'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/Wat_Phumin%2C_Nan.jpg/1280px-Wat_Phumin%2C_Nan.jpg',
    airport: { code: 'NNT', city: 'น่าน' },
    agency: agencyRef(AGENCIES.lanna),
    days: 3,
    nights: 2,
    price: 4900,
    childPrice: 3500,
    rating: 4.7,
    reviews: 74,
    description: 'เที่ยวเมืองน่านแบบชิล ๆ ชมกระซิบรักบันลือโลก นอนดูดาวที่ดอยเสมอดาว และวิวนาขั้นบันไดบ่อเกลือ',
    highlights: ['วัดภูมินทร์', 'ดอยเสมอดาว', 'บ่อเกลือโบราณ', 'คาเฟ่วิวนาปัว'],
    itinerary: [
      { day: 1, title: 'ถึงน่าน · เมืองเก่า', detail: 'วัดภูมินทร์ วัดพระธาตุแช่แห้ง ถนนคนเดินกาดข่วงเมืองน่าน' },
      { day: 2, title: 'บ่อเกลือ · ดอยเสมอดาว', detail: 'ชมบ่อเกลือสินเธาว์โบราณ ขึ้นดอยเสมอดาวชมทะเลหมอกและดาวยามค่ำ' },
      { day: 3, title: 'คาเฟ่วิวนา · กลับบ้าน', detail: 'จิบกาแฟชมนาขั้นบันได ซื้อของฝาก ส่งสนามบิน' },
    ],
    departures: ['2027-01-14', '2027-02-04'],
    seatsLeft: { '2027-01-14': 5, '2027-02-04': 14 },
    maxPerBooking: 8,
  },
  {
    id: 'chiangrai-phuchifa',
    title: 'เชียงราย วัดร่องขุ่น ภูชี้ฟ้า',
    location: 'เชียงราย',
    category: 'ภูเขา',
    place: 'เชียงราย',
    scene: { sky: '#C8DFF2', sun: '#FFE194', far: '#4C735B', mid: '#6B9972', near: '#8CB888' },
    image: LOCAL_TOUR_IMAGES['chiangrai-phuchifa'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6d/Wat_Rong_Khun-001.jpg/1280px-Wat_Rong_Khun-001.jpg',
    airport: { code: 'CEI', city: 'เชียงราย' },
    agency: agencyRef(AGENCIES.lanna),
    days: 3,
    nights: 2,
    price: 5900,
    childPrice: 4200,
    rating: 4.8,
    reviews: 163,
    description:
      'ชมพุทธศิลป์สีขาวระดับโลกที่วัดร่องขุ่น ไร่ชาฉุยฟง และตื่นเช้าดูทะเลหมอกพระอาทิตย์ขึ้นที่ยอดภูชี้ฟ้า',
    highlights: ['วัดร่องขุ่น', 'ทะเลหมอกภูชี้ฟ้า', 'ไร่ชาฉุยฟง', 'วัดร่องเสือเต้น'],
    itinerary: [
      { day: 1, title: 'ถึงเชียงราย · วัดร่องขุ่น', detail: 'ชมวัดร่องขุ่น วัดร่องเสือเต้น เดินทางขึ้นพักใกล้ภูชี้ฟ้า' },
      { day: 2, title: 'ทะเลหมอกภูชี้ฟ้า · ผาตั้ง', detail: 'ชมพระอาทิตย์ขึ้นเหนือทะเลหมอก แวะดอยผาตั้ง พักในเมืองเชียงราย' },
      { day: 3, title: 'ไร่ชาฉุยฟง · กลับบ้าน', detail: 'ถ่ายรูปไร่ชา ชิมชาเขียวสด ซื้อของฝาก ส่งสนามบินแม่ฟ้าหลวง' },
    ],
    departures: ['2027-01-16', '2027-01-30', '2027-02-13'],
    seatsLeft: { '2027-01-16': 2, '2027-01-30': 10, '2027-02-13': 16 },
    maxPerBooking: 10,
  },
  {
    id: 'japan-tokyo-fuji',
    title: 'ญี่ปุ่น โตเกียว ภูเขาไฟฟูจิ',
    location: 'โตเกียว · ญี่ปุ่น',
    category: 'ต่างประเทศ',
    place: 'โตเกียว',
    scene: { sky: '#F6D5CC', sun: '#EF5B3A', far: '#5A6A8C', mid: '#3F4D6B', near: '#2A3550' },
    image: LOCAL_TOUR_IMAGES['japan-tokyo-fuji'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3b/Chureito_Pagoda_and_Mount_Fuji_20241022.jpg/1280px-Chureito_Pagoda_and_Mount_Fuji_20241022.jpg',
    airport: { code: 'NRT', city: 'โตเกียว' },
    agency: agencyRef(AGENCIES.sakura),
    days: 5,
    nights: 3,
    price: 32900,
    childPrice: 29900,
    rating: 4.9,
    reviews: 421,
    description: 'บินตรงสู่โตเกียว ถ่ายรูปเจดีย์แดงชูเรโตะคู่ภูเขาไฟฟูจิ แช่ออนเซ็น ช้อปปิ้งชินจูกุ รวมตั๋วเครื่องบินและที่พัก',
    highlights: ['เจดีย์แดง · ภูเขาไฟฟูจิ', 'แช่ออนเซ็น 1 คืน', 'วัดอาซากุสะ', 'ช้อปปิ้งชินจูกุ'],
    itinerary: [
      { day: 1, title: 'กรุงเทพฯ → โตเกียว', detail: 'ออกเดินทางจากสุวรรณภูมิ บินตรงสู่นาริตะ' },
      { day: 2, title: 'อาซากุสะ · คาวากุจิโกะ', detail: 'วัดอาซากุสะ เจดีย์แดงชูเรโตะ พักโรงแรมออนเซ็น' },
      { day: 3, title: 'ภูเขาไฟฟูจิ · โตเกียว', detail: 'ขึ้นชั้น 5 ภูเขาไฟฟูจิ หมู่บ้านโอชิโนะฮักไก กลับเข้าโตเกียว' },
      { day: 4, title: 'ฟรีเดย์ช้อปปิ้ง', detail: 'อิสระเต็มวัน ชินจูกุ ชิบูย่า หรือซื้อทัวร์เสริมโตเกียวดิสนีย์' },
      { day: 5, title: 'โตเกียว → กรุงเทพฯ', detail: 'ช้อปปิ้งเอาท์เล็ต เดินทางกลับถึงสุวรรณภูมิ' },
    ],
    departures: ['2027-02-10', '2027-03-03', '2027-03-24'],
    seatsLeft: { '2027-02-10': 4, '2027-03-03': 9, '2027-03-24': 15 },
    maxPerBooking: 6,
  },
  {
    id: 'korea-seoul',
    title: 'เกาหลี โซล เกาะนามิ',
    location: 'โซล · เกาหลีใต้',
    category: 'ต่างประเทศ',
    place: 'โซล',
    scene: { sky: '#DED6F2', sun: '#FFC27A', far: '#6F5F9A', mid: '#4C7A62', near: '#2F5A48' },
    image: LOCAL_TOUR_IMAGES['korea-seoul'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Gyeonghoeru_%28Royal_Banquet_Hall%29_at_Gyeongbokgung_Palace%2C_Seoul.jpg/1280px-Gyeonghoeru_%28Royal_Banquet_Hall%29_at_Gyeongbokgung_Palace%2C_Seoul.jpg',
    airport: { code: 'ICN', city: 'โซล' },
    agency: agencyRef(AGENCIES.sakura),
    days: 5,
    nights: 3,
    price: 24900,
    childPrice: 22900,
    rating: 4.6,
    reviews: 188,
    description: 'เที่ยวโซล พระราชวังคย็องบก ใส่ชุดฮันบกถ่ายรูป เกาะนามิ และช้อปปิ้งเมียงดง-ฮงแด รวมตั๋วเครื่องบินและโรงแรม',
    highlights: ['พระราชวังคย็องบก', 'ใส่ชุดฮันบก', 'เกาะนามิ', 'ช้อปปิ้งเมียงดง · ฮงแด'],
    itinerary: [
      { day: 1, title: 'กรุงเทพฯ → โซล', detail: 'บินกลางคืน ถึงสนามบินอินชอนเช้าวันถัดไป' },
      { day: 2, title: 'เกาะนามิ · สวนดอกไม้', detail: 'นั่งเรือข้ามเกาะนามิ ชมทางเดินต้นสน ถ่ายรูปหมู่บ้านฝรั่งเศส' },
      { day: 3, title: 'คย็องบก · ฮันบก', detail: 'พระราชวังคย็องบก ใส่ชุดฮันบก หมู่บ้านบุกชอนฮันอก' },
      { day: 4, title: 'เมียงดง · ฮงแด', detail: 'ช้อปปิ้งเครื่องสำอาง แฟชั่น สตรีทฟู้ดเกาหลี' },
      { day: 5, title: 'โซล → กรุงเทพฯ', detail: 'แวะซุปเปอร์มาร์เก็ตละลายเงินวอน เดินทางกลับถึงสุวรรณภูมิ' },
    ],
    departures: ['2027-02-17', '2027-03-10'],
    seatsLeft: { '2027-02-17': 6, '2027-03-10': 12 },
    maxPerBooking: 6,
  },
  {
    id: 'switzerland-jungfrau',
    title: 'สวิตเซอร์แลนด์ ซูริก ยอดเขาจุงเฟรา',
    location: 'ซูริก · อินเทอร์ลาเคน',
    category: 'ต่างประเทศ',
    place: 'สวิตฯ',
    scene: { sky: '#C7DFF5', sun: '#FFF0B8', far: '#627994', mid: '#486E4E', near: '#32593B' },
    image: LOCAL_TOUR_IMAGES['switzerland-jungfrau'],
    imageUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/View_to_Lauterbrunnen_valley_at_M%C3%BCrren%2C_Bern%2C_Switzerland%2C_2012_August.jpg/1280px-View_to_Lauterbrunnen_valley_at_M%C3%BCrren%2C_Bern%2C_Switzerland%2C_2012_August.jpg',
    airport: { code: 'ZRH', city: 'ซูริก' },
    agency: agencyRef(AGENCIES.europa),
    days: 7,
    nights: 4,
    price: 79900,
    childPrice: 72900,
    rating: 4.9,
    reviews: 276,
    description:
      'นั่งรถไฟชมวิวเทือกเขาแอลป์ เยือนหมู่บ้านเลาเทอร์บรุนเนิน พิชิตยอดเขาจุงเฟรา Top of Europe และล่องเรือทะเลสาบลูเซิร์น',
    highlights: ['ยอดเขาจุงเฟรา', 'หมู่บ้านเลาเทอร์บรุนเนิน', 'รถไฟสายโรแมนติก', 'ทะเลสาบลูเซิร์น'],
    itinerary: [
      { day: 1, title: 'กรุงเทพฯ → ซูริก', detail: 'ออกเดินทางจากสุวรรณภูมิ บินตรงสู่ซูริก' },
      { day: 2, title: 'ซูริก · ลูเซิร์น', detail: 'เดินเล่นสะพานไม้ชาเปล อนุสาวรีย์สิงโตหิน ล่องเรือทะเลสาบลูเซิร์น' },
      { day: 3, title: 'อินเทอร์ลาเคน · เลาเทอร์บรุนเนิน', detail: 'ชมหุบเขาน้ำตก 72 สาย หมู่บ้านกลางหุบเขาแอลป์' },
      { day: 4, title: 'ยอดเขาจุงเฟรา Top of Europe', detail: 'นั่งกระเช้า Eiger Express และรถไฟไต่เขาสู่สถานีที่สูงที่สุดในยุโรป' },
      { day: 5, title: 'เบิร์น · มงเทรอซ์', detail: 'เมืองมรดกโลกเบิร์น ปราสาทชิลยองริมทะเลสาบเจนีวา' },
      { day: 6, title: 'ซูริก · ช้อปปิ้ง', detail: 'ถนนบานโฮฟชตราสเซอ ช้อปปิ้งช็อกโกแลตและนาฬิกาสวิส' },
      { day: 7, title: 'ซูริก → กรุงเทพฯ', detail: 'เดินทางกลับถึงสนามบินสุวรรณภูมิโดยสวัสดิภาพ' },
    ],
    departures: ['2027-03-14', '2027-04-04', '2027-04-25'],
    seatsLeft: { '2027-03-14': 3, '2027-04-04': 8, '2027-04-25': 12 },
    maxPerBooking: 6,
  },
];

export const TOURS: Tour[] = [...CORE_TOURS, ...EXTRA_TOURS].map((t) => ({ ...t, coords: t.coords ?? TOUR_COORDS[t.id] }));

export function getTour(id: string | undefined): Tour | undefined {
  return TOURS.find((t) => t.id === id);
}
