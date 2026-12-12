// ค้นหา กรอง และเรียงทัวร์ (ฟังก์ชันล้วน ไม่มี React เพื่อให้ทดสอบได้ง่าย)
import type { Tour } from '@/data/tours';
import { bestDeal, fromPrice } from '@/lib/deals';

export type SortKey = 'recommended' | 'price_asc' | 'price_desc' | 'rating' | 'popular' | 'soonest';
export type PriceRange = 'any' | 'lt5k' | '5to15k' | '15to40k' | 'gt40k';
export type DurationRange = 'any' | '1' | '2-3' | '4-5' | '6+';
export type CategoryFilter = 'ทั้งหมด' | Tour['category'];

export type TourFilters = {
  query: string;
  category: CategoryFilter;
  price: PriceRange;
  duration: DurationRange;
  /** เดือนที่อยากเดินทาง 'YYYY-MM' (null = ทุกเดือน) */
  month: string | null;
  agencyId: string | null;
  /** คะแนนรีวิวขั้นต่ำ (0 = ไม่กรอง) */
  minRating: number;
  /** เฉพาะทัวร์ที่มีดีลไฟไหม้ */
  dealsOnly: boolean;
  sort: SortKey;
};

export const DEFAULT_FILTERS: TourFilters = {
  query: '',
  category: 'ทั้งหมด',
  price: 'any',
  duration: 'any',
  month: null,
  agencyId: null,
  minRating: 0,
  dealsOnly: false,
  sort: 'recommended',
};

export const SORT_LABEL: Record<SortKey, string> = {
  recommended: 'แนะนำ',
  price_asc: 'ราคาต่ำ → สูง',
  price_desc: 'ราคาสูง → ต่ำ',
  rating: 'คะแนนรีวิว',
  popular: 'รีวิวเยอะสุด',
  soonest: 'ออกเดินทางเร็วสุด',
};

export const PRICE_LABEL: Record<PriceRange, string> = {
  any: 'ทุกราคา',
  lt5k: 'ไม่เกิน ฿5,000',
  '5to15k': '฿5,000 - 15,000',
  '15to40k': '฿15,000 - 40,000',
  gt40k: '฿40,000 ขึ้นไป',
};

export const DURATION_LABEL: Record<DurationRange, string> = {
  any: 'กี่วันก็ได้',
  '1': 'วันเดียว',
  '2-3': '2-3 วัน',
  '4-5': '4-5 วัน',
  '6+': '6 วันขึ้นไป',
};

const PRICE_BOUNDS: Record<PriceRange, [number, number]> = {
  any: [0, Infinity],
  lt5k: [0, 5000],
  '5to15k': [5000, 15000],
  '15to40k': [15000, 40000],
  gt40k: [40000, Infinity],
};

const DURATION_BOUNDS: Record<DurationRange, [number, number]> = {
  any: [1, Infinity],
  '1': [1, 1],
  '2-3': [2, 3],
  '4-5': [4, 5],
  '6+': [6, Infinity],
};

// ---------------------------------------------------------------
// ค้นหาแบบพิมพ์ภาษาคน เช่น "ทะเล 3 วัน ไม่เกิน 8000", "ญี่ปุ่น เมษา", "เชียงใหม่ งบ 5k"
// ---------------------------------------------------------------

export type ParsedQuery = {
  terms: string[];
  minPrice?: number;
  maxPrice?: number;
  days?: number;
  /** เดือน 1-12 ที่พิมพ์มา (ยังไม่ระบุปี) */
  month?: number;
};

const THAI_MONTHS: [RegExp, number][] = [
  [/^(มกราคม|มกรา|ม\.ค\.?)$/, 1],
  [/^(กุมภาพันธ์|กุมภา|ก\.พ\.?)$/, 2],
  [/^(มีนาคม|มีนา|มี\.ค\.?)$/, 3],
  [/^(เมษายน|เมษา|เม\.ย\.?)$/, 4],
  [/^(พฤษภาคม|พฤษภา|พ\.ค\.?)$/, 5],
  [/^(มิถุนายน|มิถุนา|มิ\.ย\.?)$/, 6],
  [/^(กรกฎาคม|กรกฎา|ก\.ค\.?)$/, 7],
  [/^(สิงหาคม|สิงหา|ส\.ค\.?)$/, 8],
  [/^(กันยายน|กันยา|ก\.ย\.?)$/, 9],
  [/^(ตุลาคม|ตุลา|ต\.ค\.?)$/, 10],
  [/^(พฤศจิกายน|พฤศจิกา|พ\.ย\.?)$/, 11],
  [/^(ธันวาคม|ธันวา|ธ\.ค\.?)$/, 12],
];

// คำทั่วไปที่ไม่ช่วยค้นหา
const STOP_WORDS = new Set(['ทัวร์', 'เที่ยว', 'ไป', 'ที่', 'แบบ', 'อยาก', 'หา', 'tour', 'trip']);

// คำภาษาอังกฤษ / คำพ้อง → คำที่อยู่ในข้อมูลทัวร์
const ALIASES: Record<string, string> = {
  japan: 'ญี่ปุ่น',
  korea: 'เกาหลี',
  china: 'จีน',
  taiwan: 'ไต้หวัน',
  vietnam: 'เวียดนาม',
  europe: 'ยุโรป',
  sea: 'ทะเล',
  beach: 'ทะเล',
  island: 'เกาะ',
  mountain: 'ภูเขา',
  city: 'เมือง',
  bangkok: 'กรุงเทพ',
  เมืองนอก: 'ต่างประเทศ',
  ต่างแดน: 'ต่างประเทศ',
  ดอย: 'ภูเขา',
};

function toNumber(num: string, unit: string | undefined): number {
  const n = Number(num.replace(/,/g, ''));
  if (!unit) return n;
  if (/^(k|พัน)$/i.test(unit)) return n * 1000;
  if (unit === 'หมื่น') return n * 10000;
  if (unit === 'แสน') return n * 100000;
  return n;
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)\s*(k|K|พัน|หมื่น|แสน)?\s*(?:บาท|฿)?`;

export function parseQuery(input: string): ParsedQuery {
  let text = ` ${input.toLowerCase().trim()} `;
  const out: ParsedQuery = { terms: [] };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = text.match(re);
    if (m) {
      fn(m);
      text = text.replace(m[0], ' ');
    }
  };

  // ราคา: "ไม่เกิน 8000", "งบ 5k", "ต่ำกว่า 2 หมื่น", "ราคา 5000-10000", "10000 ขึ้นไป"
  // (?!...) กัน "2-3 วัน" ไม่ให้ถูกอ่านเป็นช่วงราคา
  take(new RegExp(String.raw`${NUM}\s*-\s*${NUM}(?!\s*(?:วัน|d))`), (m) => {
    out.minPrice = toNumber(m[1], m[2]);
    out.maxPrice = toNumber(m[3], m[4]);
  });
  take(new RegExp(String.raw`(?:ไม่เกิน|ต่ำกว่า|น้อยกว่า|งบ|ราคา|under|<)\s*${NUM}`), (m) => {
    out.maxPrice = toNumber(m[1], m[2]);
  });
  take(new RegExp(String.raw`(?:มากกว่า|เกิน|over|>)\s*${NUM}`), (m) => {
    out.minPrice = toNumber(m[1], m[2]);
  });
  take(new RegExp(String.raw`${NUM}\s*(?:ขึ้นไป|\+)`), (m) => {
    out.minPrice = toNumber(m[1], m[2]);
  });

  // ระยะเวลา: "3 วัน", "3 วัน 2 คืน", "3d", "วันเดย์", "ไป-กลับ"
  take(/(\d+)\s*(?:วัน|d|days?)(?:\s*\d+\s*คืน)?/, (m) => {
    out.days = Number(m[1]);
  });
  take(/(วันเดย์|one ?day|ไป-?กลับ|เช้าเย็นกลับ)/, () => {
    out.days = 1;
  });

  for (const raw of text.split(/\s+/)) {
    const word = raw.trim();
    if (!word || STOP_WORDS.has(word)) continue;
    const month = THAI_MONTHS.find(([re]) => re.test(word));
    if (month && out.month === undefined) {
      out.month = month[1];
      continue;
    }
    out.terms.push(ALIASES[word] ?? word);
  }
  return out;
}

// ---------------------------------------------------------------
// กรอง + เรียง
// ---------------------------------------------------------------

/** รอบเดินทางที่ยังจองได้ (วันในอนาคตและยังมีที่นั่ง) */
export function openDepartures(t: Tour, today: string): string[] {
  return t.departures.filter((d) => d > today && (t.seatsLeft?.[d] ?? 1) > 0);
}

/** แปลงเดือน 1-12 เป็น 'YYYY-MM' ครั้งถัดไปนับจากวันนี้ */
export function nextMonthKey(month: number, today: string): string {
  const year = Number(today.slice(0, 4));
  const thisMonth = Number(today.slice(5, 7));
  const y = month >= thisMonth ? year : year + 1;
  return `${y}-${String(month).padStart(2, '0')}`;
}

function haystack(t: Tour): { title: string; place: string; rest: string } {
  return {
    title: t.title.toLowerCase(),
    place: `${t.location} ${t.place} ${t.airport.city}`.toLowerCase(),
    rest: `${t.category} ${t.agency?.name ?? ''} ${t.highlights.join(' ')} ${t.description}`.toLowerCase(),
  };
}

const CATEGORY_TERMS = new Set<string>(['ทะเล', 'ภูเขา', 'เมือง', 'ต่างประเทศ']);

/** คะแนนความตรงกับคำค้น (0 = ไม่ตรง ต้องตรงทุกคำ) */
function relevance(t: Tour, terms: string[]): number {
  if (terms.length === 0) return 1;
  const h = haystack(t);
  let score = 0;
  for (const term of terms) {
    // คำที่เป็นชื่อหมวด (ทะเล ภูเขา ...) ดูแค่หมวดกับชื่อทัวร์ กัน "ทะเลหมอก" ในคำอธิบายทัวร์ภูเขา
    if (CATEGORY_TERMS.has(term)) {
      if (t.category === term) score += 2;
      else if (h.title.includes(term)) score += 3;
      else return 0;
      continue;
    }
    if (h.title.includes(term)) score += 3;
    else if (h.place.includes(term)) score += 2;
    else if (h.rest.includes(term)) score += 1;
    else return 0;
  }
  return score;
}

export type SearchResult = {
  tours: Tour[];
  parsed: ParsedQuery;
  /** เดือนที่ใช้กรองจริง (จากตัวกรองหรือจากคำค้น) */
  monthKey: string | null;
};

export function searchTours(all: Tour[], f: TourFilters, today: string, now = Date.now()): SearchResult {
  const parsed = parseQuery(f.query);
  const [pMin, pMax] = PRICE_BOUNDS[f.price];
  const [dMin, dMax] = DURATION_BOUNDS[f.duration];
  const minPrice = Math.max(pMin, parsed.minPrice ?? 0);
  const maxPrice = Math.min(pMax, parsed.maxPrice ?? Infinity);
  const monthKey = f.month ?? (parsed.month ? nextMonthKey(parsed.month, today) : null);

  const scored: { t: Tour; score: number; index: number; next: string; open: boolean; price: number }[] = [];
  all.forEach((t, index) => {
    if (f.category !== 'ทั้งหมด' && t.category !== f.category) return;
    // ราคาหลังหักดีล (ถ้ามี)
    const price = fromPrice(t, now);
    if (price < minPrice || price > maxPrice) return;
    if (f.dealsOnly && !bestDeal(t, now)) return;
    if (t.days < dMin || t.days > dMax) return;
    if (parsed.days !== undefined && t.days !== parsed.days) return;
    if (f.agencyId && t.agency?.id !== f.agencyId) return;
    if (f.minRating > 0 && (t.reviews === 0 || t.rating < f.minRating)) return;

    const open = openDepartures(t, today);
    const inMonth = monthKey ? open.filter((d) => d.startsWith(monthKey)) : open;
    if (monthKey && inMonth.length === 0) return;

    const score = relevance(t, parsed.terms);
    if (score === 0) return;
    scored.push({ t, score, index, next: inMonth[0] ?? '9999-12-31', open: inMonth.length > 0, price });
  });

  const by: Record<SortKey, (a: (typeof scored)[number], b: (typeof scored)[number]) => number> = {
    // มีคำค้น = ตรงมากก่อน, ไม่มี = ตามลำดับที่ทีมงานจัดไว้
    recommended: (a, b) => b.score - a.score || a.index - b.index,
    price_asc: (a, b) => a.price - b.price,
    price_desc: (a, b) => b.price - a.price,
    // ทัวร์ที่ยังไม่มีรีวิวไว้ท้าย
    rating: (a, b) =>
      Number(b.t.reviews > 0) - Number(a.t.reviews > 0) || b.t.rating - a.t.rating || b.t.reviews - a.t.reviews,
    popular: (a, b) => b.t.reviews - a.t.reviews || b.t.rating - a.t.rating,
    soonest: (a, b) => a.next.localeCompare(b.next),
  };
  // ทัวร์ที่ยังไม่มีรอบให้จองไว้ท้ายเสมอ
  scored.sort((a, b) => Number(b.open) - Number(a.open) || by[f.sort](a, b) || a.index - b.index);

  return { tours: scored.map((s) => s.t), parsed, monthKey };
}

/** จำนวนตัวกรองที่เปิดอยู่ (ไม่นับคำค้น หมวด และการเรียง) สำหรับป้ายบนปุ่ม "ตัวกรอง" */
export function activeFilterCount(f: TourFilters): number {
  return (
    Number(f.price !== 'any') +
    Number(f.duration !== 'any') +
    Number(f.month !== null) +
    Number(f.agencyId !== null) +
    Number(f.minRating > 0) +
    Number(f.dealsOnly)
  );
}

/** เดือนที่มีรอบเดินทางว่าง (สำหรับปุ่มเลือกเดือน) */
export function availableMonths(all: Tour[], today: string, limit = 12): string[] {
  const set = new Set<string>();
  for (const t of all) for (const d of openDepartures(t, today)) set.add(d.slice(0, 7));
  return [...set].sort().slice(0, limit);
}

/** รายชื่อเอเจนซีที่มีทัวร์ */
export function agenciesOf(all: Tour[]): { id: string; name: string; count: number }[] {
  const map = new Map<string, { id: string; name: string; count: number }>();
  for (const t of all) {
    if (!t.agency) continue;
    const a = map.get(t.agency.id) ?? { ...t.agency, count: 0 };
    a.count += 1;
    map.set(a.id, a);
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}
