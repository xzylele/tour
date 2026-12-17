// ใช้ร่วมกันทั้งแผนที่บนมือถือ (react-native-maps) และเว็บ (Leaflet): ชนิดข้อมูล + รวมหมุดที่อยู่ใกล้กัน

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  /** ข้อความบนหมุด เช่น "฿6,900" */
  label: string;
  /** มีดีลไฟไหม้ (หมุดสีเด่น) */
  hot?: boolean;
};

/** พื้นที่แผนที่: จุดกึ่งกลาง + ความกว้าง/สูงเป็นองศา */
export type MapRegion = { lat: number; lng: number; latDelta: number; lngDelta: number };

export type MapItem =
  | { kind: 'pin'; pin: MapPin }
  | { kind: 'cluster'; id: string; lat: number; lng: number; count: number; region: MapRegion };

export type TourMapProps = {
  pins: MapPin[];
  selectedId?: string | null;
  /** แตะหมุด (null = แตะพื้นที่ว่าง) */
  onSelect?: (id: string | null) => void;
  /** แตะแผนที่เพื่อเลือกตำแหน่ง (หน้าแก้ทัวร์) ถ้ามี จะไม่เรียก onSelect(null) */
  onMapPress?: (c: { lat: number; lng: number }) => void;
  /** พื้นที่ที่ต้องการให้แสดง: เลื่อนไปเมื่อ regionKey เปลี่ยน */
  region: MapRegion;
  regionKey?: string | number;
  /** พื้นที่ขอบบน/ล่างที่มีของลอยทับ (ปุ่ม การ์ด แถบเมนู) ซูมแล้วจะไม่เอาหมุดไปไว้ใต้ของพวกนั้น */
  padding?: { top: number; bottom: number };
  /** ความสูงของแผนที่ (กว้างเต็มพื้นที่) */
  height?: number;
};

export const REGIONS = {
  thailand: { lat: 13.2, lng: 100.9, latDelta: 15, lngDelta: 12 },
  asia: { lat: 25, lng: 118, latDelta: 50, lngDelta: 55 },
  europe: { lat: 52, lng: 5, latDelta: 30, lngDelta: 45 },
  world: { lat: 30, lng: 60, latDelta: 120, lngDelta: 200 },
} satisfies Record<string, MapRegion>;

/** พื้นที่ที่ครอบหมุดทั้งหมด (เผื่อขอบ 30%) */
export function regionAround(points: { lat: number; lng: number }[], min = 0.08): MapRegion | null {
  if (points.length === 0) return null;
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [s, n, w, e] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  return {
    lat: (s + n) / 2,
    lng: (w + e) / 2,
    latDelta: Math.max((n - s) * 1.3, min),
    lngDelta: Math.max((e - w) * 1.3, min),
  };
}

/**
 * รวมหมุดที่อยู่ห่างกันบนจอไม่เกิน gapPx เป็นวงตัวเลข (เทียบกับจุดกึ่งกลางของกลุ่ม ทำให้วงไม่ซ้อนกัน)
 * หมุดที่เลือกอยู่แสดงเดี่ยวเสมอ
 */
export function clusterPins(
  pins: MapPin[],
  region: MapRegion,
  size: { width: number; height: number },
  selectedId?: string | null,
  gapPx = 56,
): MapItem[] {
  if (size.width <= 0 || size.height <= 0) return pins.map((pin) => ({ kind: 'pin', pin }));
  const pxLng = size.width / region.lngDelta;
  const pxLat = size.height / region.latDelta;
  const groups: { lat: number; lng: number; pins: MapPin[] }[] = [];
  const items: MapItem[] = [];
  for (const pin of pins) {
    if (pin.id === selectedId) continue;
    const near = groups.find(
      (g) => Math.hypot((g.lng - pin.lng) * pxLng, (g.lat - pin.lat) * pxLat) < gapPx,
    );
    if (near) {
      near.pins.push(pin);
      near.lat = near.pins.reduce((s, p) => s + p.lat, 0) / near.pins.length;
      near.lng = near.pins.reduce((s, p) => s + p.lng, 0) / near.pins.length;
    } else groups.push({ lat: pin.lat, lng: pin.lng, pins: [pin] });
  }
  for (const g of groups) {
    if (g.pins.length === 1) {
      items.push({ kind: 'pin', pin: g.pins[0] });
      continue;
    }
    const around = regionAround(g.pins, Math.min(region.latDelta, region.lngDelta) / 4)!;
    items.push({ kind: 'cluster', id: g.pins[0].id, lat: g.lat, lng: g.lng, count: g.pins.length, region: around });
  }
  // หมุดที่เลือกวาดทีหลังสุด (อยู่บนสุด)
  const sel = pins.find((p) => p.id === selectedId);
  if (sel) items.push({ kind: 'pin', pin: sel });
  return items;
}