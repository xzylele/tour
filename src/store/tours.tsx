import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { TOUR_COORDS } from '@/data/tour-coords';
import { resolveTourImage } from '@/data/tour-images';
import { TOURS, type ItineraryDay, type SceneColors, type Tour } from '@/data/tours';
import { todayIso } from '@/lib/format';
import { supabase, supabaseConfigured } from '@/lib/supabase';

type ToursContextValue = {
  tours: Tour[];
  /** remote = โหลดจาก Supabase แล้ว, local = ใช้ข้อมูลตัวอย่างในแอป */
  source: 'remote' | 'local';
  loading: boolean;
  getTour: (id: string | undefined) => Tour | undefined;
  /** โหลดทัวร์และที่นั่งล่าสุดอีกครั้ง */
  refresh: () => Promise<void>;
};

const ToursContext = createContext<ToursContextValue | null>(null);

type TourRow = {
  id: string;
  title: string;
  location: string;
  place: string;
  category: Tour['category'];
  scene: SceneColors;
  image_url?: string | null;
  gallery?: string[] | null;
  lat?: number | null;
  lng?: number | null;
  agencies?: { id: string; name: string; logo_url?: string | null } | null;
  airport: Tour['airport'];
  days: number;
  nights: number;
  price: number;
  child_price: number;
  rating: number | string;
  reviews: number;
  description: string;
  highlights: string[];
  itinerary: ItineraryDay[];
  max_per_booking: number;
  tour_departures: {
    departure: string;
    seats_total: number;
    seats_booked: number;
    deal_pct?: number;
    deal_until?: string | null;
    /** ที่นั่งที่กันไว้ให้คนในคิวรอ (20261215010000) */
    seats_held?: number;
  }[];
};

const TOUR_FIELDS =
  'id, title, location, place, category, scene, airport, days, nights, price, child_price, rating, reviews, ' +
  'description, highlights, itinerary, max_per_booking';
const DEPARTURES = 'tour_departures (departure, seats_total, seats_booked)';
const DEPARTURES_WITH_DEALS = 'tour_departures (departure, seats_total, seats_booked, deal_pct, deal_until)';
const DEPARTURES_WITH_HOLDS = 'tour_departures (departure, seats_total, seats_booked, seats_held, deal_pct, deal_until)';

// ลองดึงแบบครบก่อน ถ้าฐานข้อมูลยังไม่ได้รัน migration ใหม่ ให้ถอยไปใช้คอลัมน์ที่น้อยกว่า
const COLUMN_SETS = [
  `agencies (id, name, logo_url), image_url, gallery, lat, lng, ${TOUR_FIELDS}, ${DEPARTURES_WITH_HOLDS}`, // 20261215010000 (คิวรอ)
  `agencies (id, name, logo_url), image_url, gallery, lat, lng, ${TOUR_FIELDS}, ${DEPARTURES_WITH_DEALS}`, // 20261215000000 (พิกัด)
  `agencies (id, name, logo_url), image_url, gallery, ${TOUR_FIELDS}, ${DEPARTURES_WITH_DEALS}`, // 20261213030000 (โลโก้ แกลเลอรี)
  `agencies (id, name), image_url, ${TOUR_FIELDS}, ${DEPARTURES_WITH_DEALS}`, // 20261213000000 (ดีล)
  `agencies (id, name), image_url, ${TOUR_FIELDS}, ${DEPARTURES}`, // 20261212040000 (เอเจนซี)
  `image_url, ${TOUR_FIELDS}, ${DEPARTURES}`,
  `${TOUR_FIELDS}, ${DEPARTURES}`,
];

function fromRow(r: TourRow, today: string): Tour {
  const deps = r.tour_departures
    .filter((d) => d.departure > today)
    .sort((a, b) => a.departure.localeCompare(b.departure));
  return {
    id: r.id,
    title: r.title,
    location: r.location,
    place: r.place,
    category: r.category,
    scene: r.scene,
    image: resolveTourImage(r.id, r.image_url),
    imageUrl: r.image_url ?? undefined,
    gallery: r.gallery ?? undefined,
    // ยังไม่ได้รัน migration พิกัด (ไม่มีคอลัมน์) ใช้พิกัดตัวอย่างในแอปไปก่อน
    coords:
      r.lat === undefined
        ? TOUR_COORDS[r.id]
        : r.lat !== null && r.lng != null
          ? { lat: r.lat, lng: r.lng }
          : undefined,
    agency: r.agencies ? { id: r.agencies.id, name: r.agencies.name, logo: r.agencies.logo_url ?? null } : undefined,
    airport: r.airport,
    days: r.days,
    nights: r.nights,
    price: r.price,
    childPrice: r.child_price,
    rating: Number(r.rating),
    reviews: r.reviews,
    description: r.description,
    highlights: r.highlights,
    itinerary: r.itinerary,
    maxPerBooking: r.max_per_booking,
    departures: deps.map((d) => d.departure),
    // ที่นั่งที่กันไว้ให้คิวรอ ไม่นับเป็นที่ว่าง (คนที่ได้ที่กันไว้ หน้าจองบวกคืนให้เอง)
    seatsLeft: Object.fromEntries(
      deps.map((d) => [d.departure, Math.max(d.seats_total - d.seats_booked - (d.seats_held ?? 0), 0)]),
    ),
    deals: Object.fromEntries(
      deps.filter((d) => (d.deal_pct ?? 0) > 0).map((d) => [d.departure, { pct: d.deal_pct!, until: d.deal_until ?? null }]),
    ),
  };
}

/** null = ใช้ข้อมูลจาก Supabase ไม่ได้ */
async function fetchTours(): Promise<Tour[] | null> {
  if (!supabaseConfigured) return null;
  // แสดงเฉพาะทัวร์ที่เผยแพร่ (ผู้ดูแล/เอเจนซีอ่านทัวร์ที่ซ่อนได้ด้วย จึงต้องกรองเอง)
  let data: unknown[] | null = null;
  for (const columns of COLUMN_SETS) {
    const res = await supabase
      .from('tours')
      .select(columns)
      .eq('is_published', true)
      .order('sort_order', { ascending: true });
    if (!res.error) {
      data = res.data;
      break;
    }
    // ผิดพลาด (คอลัมน์/ตารางยังไม่มี หรือสิทธิ์ของตารางเอเจนซี) ลองชุดคอลัมน์ที่น้อยกว่าต่อ
    if (__DEV__) console.warn('[tours] fallback:', res.error.message);
  }

  if (!data || data.length === 0) return null;
  const today = todayIso();
  return (data as unknown as TourRow[]).map((r) => fromRow(r, today));
}

export function ToursProvider({ children }: { children: ReactNode }) {
  const [tours, setTours] = useState<Tour[]>(TOURS);
  const [source, setSource] = useState<'remote' | 'local'>('local');
  const [loading, setLoading] = useState(supabaseConfigured);

  const apply = useCallback((remote: Tour[] | null) => {
    setLoading(false);
    // โหลดไม่ได้ (ออฟไลน์ / ยังไม่ได้สร้างตาราง) ใช้ข้อมูลเดิมต่อ
    if (!remote) return;
    setTours(remote);
    setSource('remote');
  }, []);

  const refresh = useCallback(async () => apply(await fetchTours()), [apply]);

  useEffect(() => {
    fetchTours().then(apply);
  }, [apply]);

  const getTour = (id: string | undefined) => tours.find((t) => t.id === id);

  return (
    <ToursContext.Provider value={{ tours, source, loading, getTour, refresh }}>
      {children}
    </ToursContext.Provider>
  );
}

export function useTours() {
  const ctx = useContext(ToursContext);
  if (!ctx) throw new Error('useTours must be used inside <ToursProvider>');
  return ctx;
}
