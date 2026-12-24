import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Tour } from '@/data/tours';
import { MOCK_BOOKINGS, MOCK_FAVORITES } from '@/data/mock-bookings';
import { daysUntil, refundPct, type CancelPolicy } from '@/lib/refunds';
import { todayIso } from '@/lib/format';
import { promoError } from '@/lib/promo-api';
import { supabase } from '@/lib/supabase';
import {
  buildCache,
  clearTicketCache,
  readTicketCache,
  worthSaving,
  writeTicketCache,
  type TicketCache,
} from '@/lib/ticket-cache';
import { loadDepartureInfo, type DepartureInfo } from '@/lib/ticket-info';
import { useAuth } from '@/store/auth';
import { useTours } from '@/store/tours';

// การจองและทัวร์ที่บันทึกไว้
// - เข้าสู่ระบบแล้ว: อ่าน/เขียนที่ Supabase (ตาราง bookings, favorites)
// - ยังไม่ได้ตั้งค่า Supabase: เก็บในหน่วยความจำเหมือนเดิม (ปิดแอปแล้วหาย)
// - ตั้งค่าแล้วแต่ยังไม่เข้าสู่ระบบ: กดหัวใจได้ชั่วคราว จะถูกบันทึกขึ้นคลาวด์เมื่อเข้าสู่ระบบ

export type BookingStatus = 'รอชำระเงิน' | 'ชำระแล้ว' | 'ยกเลิก';

export type Booking = {
  id: string;
  /** เลขที่จองที่แสดงให้ลูกค้าเห็น เช่น BK1A2B3C4D */
  code: string;
  tourId: string;
  departure: string;
  adults: number;
  children: number;
  contactName: string;
  contactPhone: string;
  total: number;
  status: BookingStatus;
  createdAt: number;
  /** ต้องชำระภายในเวลานี้ (ms) ไม่งั้นระบบยกเลิกและคืนที่นั่ง */
  paymentDueAt?: number;
  /** รหัสลับใน QR ตั๋ว */
  ticketToken?: string;
  /** เวลาที่เช็กอินหน้างาน (ms) */
  checkedInAt?: number;
  /** % ส่วนลดดีลไฟไหม้ที่ได้ตอนจอง */
  discountPct?: number;
  /** ราคาเต็มก่อนหักดีล */
  originalTotal?: number;
  /** โค้ดส่วนลดที่ใช้ และส่วนลด (บาท) */
  promoCode?: string;
  promoDiscount?: number;
  /** ราคาต่อคน ณ ตอนจอง (หลังดีล ก่อนโค้ด) ไม่มีในการจองก่อน migration 20261216000000 */
  adultPrice?: number;
  childPrice?: number;
  /** เครดิตที่ใช้จ่ายการจองนี้ (บาท) ลูกค้าจ่ายเงินจริง = total - creditUsed */
  creditUsed?: number;
  /** ยอดที่คืนให้ลูกค้าหลังยกเลิก (บาท) */
  refundAmount?: number;
  refundedAt?: number;
};

/** ยอดคืนเงินถ้ายกเลิกตอนนี้ (คำนวณที่เซิร์ฟเวอร์) */
export type RefundQuote = {
  policy: CancelPolicy;
  days: number;
  refundPct: number;
  refundAmount: number;
  total: number;
};

export type NewBooking = Omit<
  Booking,
  | 'id'
  | 'code'
  | 'status'
  | 'createdAt'
  | 'paymentDueAt'
  | 'ticketToken'
  | 'checkedInAt'
  | 'discountPct'
  | 'originalTotal'
  | 'refundAmount'
  | 'refundedAt'
  | 'promoDiscount'
  | 'adultPrice'
  | 'childPrice'
  | 'creditUsed'
>;

/** ข้อมูลเพิ่มตอนจองที่ไม่ได้เก็บใน Booking */
export type BookingExtras = { addons?: { id: string; qty: number }[]; useCredit?: boolean };

export type PaymentMethod = 'promptpay' | 'card';
export type PayResult = 'paid' | 'failed' | 'expired' | 'already_paid';

type Result<T> = { data: T; error: null } | { data: null; error: string };

type BookingsContextValue = {
  /** true = ต้องเข้าสู่ระบบก่อนจอง */
  requiresLogin: boolean;
  syncing: boolean;
  bookings: Booking[];
  addBooking: (input: NewBooking & BookingExtras) => Promise<Result<Booking>>;
  cancelBooking: (id: string) => Promise<void>;
  /** ยกเลิกการจองที่ชำระแล้ว: commit=false = ขอดูยอดคืนก่อน */
  cancelPaidBooking: (id: string, commit: boolean) => Promise<Result<RefundQuote>>;
  /** ชำระเงินจำลอง (ไม่ตัดเงินจริง) simulateFail = ทดสอบกรณีจ่ายไม่ผ่าน */
  payBooking: (id: string, method: PaymentMethod, simulateFail?: boolean) => Promise<Result<PayResult>>;
  /** การจองที่รีวิวไปแล้ว */
  reviewedIds: string[];
  markReviewed: (bookingId: string) => void;
  /** โหลดการจองจากเซิร์ฟเวอร์ใหม่ */
  reload: () => Promise<void>;
  /** เวลาที่บันทึกตั๋วไว้ (ms) เมื่อกำลังแสดงตั๋วจากในเครื่องเพราะเชื่อมต่อไม่ได้, null = ข้อมูลจากเซิร์ฟเวอร์ */
  offlineSince: number | null;
  /** ทัวร์ของการจอง: ใช้ข้อมูลที่เก็บไว้กับตั๋วเมื่อโหลดจากเซิร์ฟเวอร์ไม่ได้ */
  getTicketTour: (tourId: string | undefined) => Tour | undefined;
  /** จุดนัดพบ/ไกด์ที่เก็บไว้กับตั๋ว */
  getSavedInfo: (bookingId: string | undefined) => DepartureInfo | null;
  saveInfo: (bookingId: string, info: DepartureInfo) => void;
  favorites: string[];
  toggleFavorite: (tourId: string) => void;
};

const BookingsContext = createContext<BookingsContextValue | null>(null);

// สถานะในฐานข้อมูลเป็นภาษาอังกฤษ แอปแสดงเป็นภาษาไทย
const STATUS_FROM_DB: Record<string, BookingStatus> = {
  pending: 'รอชำระเงิน',
  paid: 'ชำระแล้ว',
  cancelled: 'ยกเลิก',
};

type BookingRow = {
  id: string;
  code: string;
  tour_id: string;
  departure: string;
  adults: number;
  children: number;
  contact_name: string;
  contact_phone: string;
  total: number;
  status: string;
  created_at: string;
  payment_due_at?: string | null;
  ticket_token?: string | null;
  checked_in_at?: string | null;
  discount_pct?: number | null;
  original_total?: number | null;
  refund_amount?: number | null;
  refunded_at?: string | null;
  promo_code?: string | null;
  promo_discount?: number | null;
  adult_price?: number | null;
  child_price?: number | null;
  credit_used?: number | null;
};

const fromRow = (r: BookingRow): Booking => ({
  id: r.id,
  code: r.code,
  tourId: r.tour_id,
  departure: r.departure,
  adults: r.adults,
  children: r.children,
  contactName: r.contact_name,
  contactPhone: r.contact_phone,
  total: r.total,
  status: STATUS_FROM_DB[r.status] ?? 'รอชำระเงิน',
  createdAt: Date.parse(r.created_at),
  paymentDueAt: r.payment_due_at ? Date.parse(r.payment_due_at) : undefined,
  ticketToken: r.ticket_token ?? undefined,
  checkedInAt: r.checked_in_at ? Date.parse(r.checked_in_at) : undefined,
  discountPct: r.discount_pct ?? undefined,
  originalTotal: r.original_total ?? undefined,
  refundAmount: r.refund_amount ?? undefined,
  refundedAt: r.refunded_at ? Date.parse(r.refunded_at) : undefined,
  promoCode: r.promo_code ?? undefined,
  promoDiscount: r.promo_discount || undefined,
  adultPrice: r.adult_price ?? undefined,
  childPrice: r.child_price ?? undefined,
  creditUsed: r.credit_used || undefined,
});

// ข้อความจากฟังก์ชัน create_booking ในฐานข้อมูล → ภาษาไทย
function bookingError(message: string): string {
  if (message.includes('sold_out')) return 'ที่นั่งรอบนี้ไม่พอแล้ว กรุณาเลือกวันอื่นหรือลดจำนวนผู้เดินทาง';
  if (message.includes('departure_closed')) return 'รอบนี้ปิดรับจองแล้ว';
  if (message.includes('departure_not_found') || message.includes('tour_not_found'))
    return 'ไม่พบรอบเดินทางนี้ อาจถูกยกเลิกไปแล้ว';
  if (message.includes('invalid_travellers')) return 'จำนวนผู้เดินทางไม่ถูกต้อง';
  if (message.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อนจอง';
  if (message.includes('promo_')) return promoError(message);
  if (message.includes('addon_unavailable')) return 'บริการเสริมบางรายการปิดขายแล้ว กรุณาเลือกใหม่';
  if (message.includes('invalid_addons')) return 'บริการเสริมไม่ถูกต้อง กรุณาเลือกใหม่';
  return 'จองไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

const BOOKING_COLUMNS =
  'id, code, tour_id, departure, adults, children, contact_name, contact_phone, total, status, created_at';

// คอลัมน์ใหม่ตามลำดับ migration: ถ้ายังไม่ได้รันไฟล์ไหน ให้ถอยไปชุดที่น้อยกว่า
const BOOKING_COLUMN_SETS = [
  BOOKING_COLUMNS +
    ', payment_due_at, ticket_token, checked_in_at, discount_pct, original_total, refund_amount, refunded_at, promo_code, promo_discount, adult_price, child_price, credit_used', // 20261220000000
  BOOKING_COLUMNS +
    ', payment_due_at, ticket_token, checked_in_at, discount_pct, original_total, refund_amount, refunded_at, promo_code, promo_discount, adult_price, child_price', // 20261216000000
  BOOKING_COLUMNS +
    ', payment_due_at, ticket_token, checked_in_at, discount_pct, original_total, refund_amount, refunded_at, promo_code, promo_discount', // 20261215020000
  BOOKING_COLUMNS +
    ', payment_due_at, ticket_token, checked_in_at, discount_pct, original_total, refund_amount, refunded_at', // 20261213010000
  BOOKING_COLUMNS + ', payment_due_at, ticket_token, checked_in_at, discount_pct, original_total', // 20261213000000
  BOOKING_COLUMNS + ', payment_due_at', // 20261212050000
  BOOKING_COLUMNS,
];

/** การจองของผู้ใช้ */
async function fetchMyBookings(userId: string): Promise<Booking[] | null> {
  for (const columns of BOOKING_COLUMN_SETS) {
    // ผู้ดูแล/เอเจนซีอ่านการจองของคนอื่นได้ จึงต้องกรองเฉพาะของตัวเองเสมอ
    const { data, error } = await supabase
      .from('bookings')
      .select(columns)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (!error) return (data as unknown as BookingRow[]).map(fromRow);
    if (!/column|does not exist|schema cache/i.test(error.message)) return null;
  }
  return null;
}

async function fetchMyReviewedIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('reviews').select('booking_id').eq('user_id', userId);
  return error || !data ? [] : data.map((r) => r.booking_id as string);
}

function payError(message: string): string {
  if (message.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (message.includes('booking_not_found')) return 'ไม่พบการจองนี้';
  if (message.includes('mock_pay_booking') || message.includes('schema cache'))
    return 'ระบบชำระเงินยังไม่พร้อม (ยังไม่ได้รัน migration ในฐานข้อมูล)';
  return 'ชำระเงินไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

function cancelError(message: string): string {
  if (message.includes('departure_closed')) return 'ยกเลิกในวันเดินทางหรือหลังจากนั้นไม่ได้แล้ว';
  if (message.includes('already_checked_in')) return 'เช็กอินแล้ว ยกเลิกไม่ได้';
  if (message.includes('already_paid_out')) return 'การจองนี้ปิดยอดกับเอเจนซีแล้ว กรุณาติดต่อ TourDee';
  if (message.includes('invalid_transition')) return 'การจองนี้ยกเลิกไปแล้ว หรือยังไม่ได้ชำระเงิน';
  if (message.includes('booking_not_found')) return 'ไม่พบการจองนี้';
  if (message.includes('not_authenticated')) return 'กรุณาเข้าสู่ระบบก่อน';
  if (message.includes('cancel_paid_booking') || message.includes('schema cache'))
    return 'ระบบคืนเงินยังไม่พร้อม (ยังไม่ได้รัน migration 20261213010000)';
  if (/network|fetch/i.test(message)) return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้';
  return 'ยกเลิกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

export function BookingsProvider({ children }: { children: ReactNode }) {
  const { configured, user, loading: authLoading, offline: authOffline } = useAuth();
  const { tours, source, getTour, refresh: refreshTours } = useTours();
  const userId = user?.id ?? null;
  const online = configured && userId !== null;

  const [bookings, setBookings] = useState<Booking[]>(() => (configured ? [] : MOCK_BOOKINGS));
  const [favorites, setFavorites] = useState<string[]>(() => (configured ? [] : MOCK_FAVORITES));
  const [syncing, setSyncing] = useState(false);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  /** โหลดการจองของผู้ใช้นี้จากเซิร์ฟเวอร์ได้แล้ว */
  const [loaded, setLoaded] = useState(false);
  const [cache, setCache] = useState<TicketCache | null>(null);

  // โหลดข้อมูลของผู้ใช้เมื่อเข้าสู่ระบบ / ล้างเมื่อออกจากระบบ
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (configured && loadedFor !== userId) {
    // เปลี่ยนผู้ใช้: ล้างการจองของคนก่อนทันที (ทัวร์ที่กดหัวใจตอนยังไม่ล็อกอินเก็บไว้ไปรวม)
    setLoadedFor(userId);
    setBookings([]);
    setLoaded(false);
    setReviewedIds([]);
    if (userId === null) setFavorites([]);
    else setSyncing(true);
  }

  useEffect(() => {
    if (!configured || userId === null) return;
    let cancelled = false;

    (async () => {
      const [b, f, r] = await Promise.all([
        fetchMyBookings(userId),
        supabase.from('favorites').select('tour_id').eq('user_id', userId),
        fetchMyReviewedIds(userId),
      ]);
      if (cancelled) return;

      if (b) {
        setBookings(b);
        setLoaded(true);
      }
      setReviewedIds(r);
      if (!f.error) {
        const remote = f.data.map((r) => r.tour_id as string);
        setFavorites((local) => {
          // ทัวร์ที่กดหัวใจไว้ก่อนเข้าสู่ระบบ ส่งขึ้นคลาวด์ด้วย
          const extra = local.filter((id) => !remote.includes(id));
          if (extra.length > 0) {
            supabase
              .from('favorites')
              .upsert(extra.map((tour_id) => ({ tour_id })), { ignoreDuplicates: true })
              .then(() => {});
          }
          return [...remote, ...extra];
        });
      }
      setSyncing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [configured, userId]);

  // ---- ตั๋วออฟไลน์ ----
  // ไม่มี session จริง ๆ (ออกจากระบบ / หมดอายุ) ต้องลบตั๋วในเครื่อง แต่ถ้าแค่ไม่มีเน็ตให้เก็บไว้
  const signedOut = configured && userId === null && !authLoading && !authOffline;
  if (signedOut && cache) setCache(null);

  useEffect(() => {
    if (!configured) return;
    readTicketCache().then((c) => setCache((prev) => prev ?? c));
  }, [configured]);
  useEffect(() => {
    if (signedOut) clearTicketCache();
  }, [signedOut]);
  useEffect(() => {
    if (cache) writeTicketCache(cache);
  }, [cache]);

  // เก็บตั๋วใหม่เมื่อการจองที่ชำระแล้วหรือทัวร์เปลี่ยน (เทียบเป็นข้อความ เพราะหน้าตั๋วโหลดซ้ำทุก 10 วินาที)
  const today = todayIso();
  const toSave = configured && loaded ? JSON.stringify(bookings.filter((b) => worthSaving(b, today))) : null;
  useEffect(() => {
    if (userId === null || toSave === null || source !== 'remote') return;
    let cancelled = false;
    const list = JSON.parse(toSave) as Booking[];
    Promise.all(list.map((b) => loadDepartureInfo(b.tourId, b.departure))).then((infos) => {
      if (cancelled) return;
      const rows = list.map((booking, i) => ({
        booking,
        tour: tours.find((t) => t.id === booking.tourId),
        info: infos[i],
      }));
      setCache((prev) => buildCache(userId, rows, prev));
    });
    return () => {
      cancelled = true;
    };
  }, [userId, toSave, source, tours]);

  const saved = configured && !loaded && cache && (userId === null ? !signedOut : cache.userId === userId) ? cache : null;
  const visible = saved
    ? [...bookings, ...saved.tickets.map((t) => t.booking).filter((t) => !bookings.some((b) => b.id === t.id))]
    : bookings;
  const offlineSince = saved && !syncing && !authLoading ? saved.savedAt : null;

  // กลับมามีเน็ต: ลองโหลดใหม่ทุก 20 วินาที (กรณี session หมดอายุ ไลบรารีต่ออายุเองแล้ว userId จะเปลี่ยน)
  const retry = online && !loaded && !syncing;
  useEffect(() => {
    if (!retry || userId === null) return;
    const t = setInterval(async () => {
      const b = await fetchMyBookings(userId);
      if (!b) return;
      setBookings(b);
      setLoaded(true);
    }, 20_000);
    return () => clearInterval(t);
  }, [retry, userId]);
  useEffect(() => {
    // การจองโหลดได้แล้วแต่ทัวร์ยังเป็นข้อมูลตัวอย่าง (โหลดพลาดตอนเปิดแอป)
    if (loaded && source === 'local') refreshTours();
  }, [loaded, source, refreshTours]);

  const cachedTickets = cache && (userId === null || cache.userId === userId) ? cache.tickets : [];
  const getTicketTour = (tourId: string | undefined) => {
    const kept = cachedTickets.find((t) => t.tour?.id === tourId)?.tour ?? undefined;
    return source === 'remote' ? (getTour(tourId) ?? kept) : (kept ?? getTour(tourId));
  };
  const getSavedInfo = (bookingId: string | undefined) =>
    cachedTickets.find((t) => t.booking.id === bookingId)?.info ?? null;
  const saveInfo = (bookingId: string, info: DepartureInfo) =>
    setCache((prev) =>
      prev && prev.userId === userId && prev.tickets.some((t) => t.booking.id === bookingId)
        ? { ...prev, tickets: prev.tickets.map((t) => (t.booking.id === bookingId ? { ...t, info } : t)) }
        : prev,
    );

  const addBooking = async ({ addons, useCredit, ...input }: NewBooking & BookingExtras): Promise<Result<Booking>> => {
    if (!configured) {
      const booking: Booking = {
        ...input,
        id: 'local-' + Date.now(),
        code: 'BK' + Date.now().toString().slice(-8),
        status: 'รอชำระเงิน',
        createdAt: Date.now(),
        paymentDueAt: Date.now() + 30 * 60 * 1000,
      };
      setBookings((prev) => [booking, ...prev]);
      return { data: booking, error: null };
    }
    if (!online) return { data: null, error: 'กรุณาเข้าสู่ระบบก่อนจอง' };

    // เซิร์ฟเวอร์คิดราคาเองและกันจองเกินที่นั่ง (ฟังก์ชัน create_booking)
    // ยอด input.total ที่แอปคำนวณไว้ใช้แสดงผลเท่านั้น ไม่ถูกส่งขึ้นไป
    const { data, error } = await supabase
      .rpc('create_booking', {
        p_tour_id: input.tourId,
        p_departure: input.departure,
        p_adults: input.adults,
        p_children: input.children,
        p_contact_name: input.contactName,
        p_contact_phone: input.contactPhone,
        // ส่งเฉพาะตอนมีโค้ด: ฐานข้อมูลที่ยังไม่ได้รัน migration โค้ดส่วนลดจะได้จองแบบเดิมได้
        ...(input.promoCode ? { p_promo: input.promoCode } : {}),
        // บริการเสริม (migration 20261219000000) ส่งเฉพาะตอนเลือก
        ...(addons && addons.length > 0 ? { p_addons: addons } : {}),
        // ใช้เครดิต (migration 20261220000000) ส่งเฉพาะตอนเลือก
        ...(useCredit ? { p_use_credit: true } : {}),
      })
      .single();

    if (error || !data) return { data: null, error: bookingError(error?.message ?? '') };
    const booking = fromRow(data as BookingRow);
    setBookings((prev) => [booking, ...prev]);
    return { data: booking, error: null };
  };

  const cancelBooking = async (id: string) => {
    const prev = bookings;
    setBookings((list) => list.map((b) => (b.id === id ? { ...b, status: 'ยกเลิก' } : b)));
    if (!online) return;
    const { error } = await supabase.rpc('cancel_booking', { booking_id: id });
    if (error) setBookings(prev); // ย้อนกลับถ้ายกเลิกไม่สำเร็จ
  };

  const cancelPaidBooking = async (id: string, commit: boolean): Promise<Result<RefundQuote>> => {
    const b = bookings.find((x) => x.id === id);
    if (!configured) {
      // โหมดออฟไลน์: ใช้นโยบายปานกลาง (ค่าเริ่มต้น) คำนวณในเครื่อง
      if (!b || b.status !== 'ชำระแล้ว') return { data: null, error: cancelError('invalid_transition') };
      const days = daysUntil(b.departure, todayIso());
      if (days < 1) return { data: null, error: cancelError('departure_closed') };
      const pct = refundPct('moderate', days);
      const quote: RefundQuote = {
        policy: 'moderate',
        days,
        refundPct: pct,
        refundAmount: Math.round((b.total * pct) / 100),
        total: b.total,
      };
      if (commit)
        setBookings((list) =>
          list.map((x) =>
            x.id === id ? { ...x, status: 'ยกเลิก', refundAmount: quote.refundAmount, refundedAt: Date.now() } : x,
          ),
        );
      return { data: quote, error: null };
    }
    if (!online) return { data: null, error: 'กรุณาเข้าสู่ระบบก่อน' };
    const { data, error } = await supabase.rpc('cancel_paid_booking', { p_booking: id, p_commit: commit });
    if (error || !data) return { data: null, error: cancelError(error?.message ?? '') };
    const r = data as { policy: CancelPolicy; days: number; refund_pct: number; refund_amount: number; total: number };
    if (commit) await reload();
    return {
      data: { policy: r.policy, days: r.days, refundPct: r.refund_pct, refundAmount: r.refund_amount, total: r.total },
      error: null,
    };
  };

  const reload = async () => {
    if (!online || userId === null) return;
    const b = await fetchMyBookings(userId);
    if (!b) return;
    setBookings(b);
    setLoaded(true);
  };

  const payBooking = async (
    id: string,
    method: PaymentMethod,
    simulateFail = false,
  ): Promise<Result<PayResult>> => {
    if (!configured) {
      // โหมดออฟไลน์: เปลี่ยนสถานะในเครื่องอย่างเดียว
      if (simulateFail) return { data: 'failed', error: null };
      setBookings((list) => list.map((b) => (b.id === id ? { ...b, status: 'ชำระแล้ว' } : b)));
      return { data: 'paid', error: null };
    }
    if (!online) return { data: null, error: 'กรุณาเข้าสู่ระบบก่อน' };
    const { data, error } = await supabase.rpc('mock_pay_booking', {
      p_booking: id,
      p_method: method,
      p_simulate_fail: simulateFail,
    });
    if (error) return { data: null, error: payError(error.message) };
    await reload();
    return { data: (data as { result: PayResult }).result, error: null };
  };

  const markReviewed = (bookingId: string) => setReviewedIds((ids) => [...ids, bookingId]);

  const toggleFavorite = (tourId: string) => {
    const saved = favorites.includes(tourId);
    setFavorites((list) => (saved ? list.filter((x) => x !== tourId) : [...list, tourId]));
    if (!online) return;
    const req = saved
      ? supabase.from('favorites').delete().eq('tour_id', tourId)
      : supabase.from('favorites').insert({ tour_id: tourId });
    req.then(({ error }) => {
      // ย้อนกลับถ้าบันทึกไม่สำเร็จ
      if (error)
        setFavorites((list) => (saved ? [...list, tourId] : list.filter((x) => x !== tourId)));
    });
  };

  return (
    <BookingsContext.Provider
      value={{
        requiresLogin: configured && !online,
        syncing,
        bookings: visible,
        addBooking,
        cancelBooking,
        cancelPaidBooking,
        payBooking,
        reviewedIds,
        markReviewed,
        reload,
        offlineSince,
        getTicketTour,
        getSavedInfo,
        saveInfo,
        favorites,
        toggleFavorite,
      }}>
      {children}
    </BookingsContext.Provider>
  );
}

export function useBookings() {
  const ctx = useContext(BookingsContext);
  if (!ctx) throw new Error('useBookings must be used inside <BookingsProvider>');
  return ctx;
}
