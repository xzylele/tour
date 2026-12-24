// ข้อมูลเสริมของหน้าตั๋ว: จุดนัดพบ ไกด์ (migration 20261216000000) อากาศ และลิงก์ลงปฏิทิน
import { supabase, supabaseConfigured } from '@/lib/supabase';

type R<T> = { data: T; error: null } | { data: null; error: string };

export type DepartureInfo = {
  meetTime: string | null; // HH:MM
  meetPoint: string | null;
  guideName: string | null;
  guidePhone: string | null;
};

const EMPTY: DepartureInfo = { meetTime: null, meetPoint: null, guideName: null, guidePhone: null };

export function infoError(message: string): string {
  if (message.includes('invalid_meet_time')) return 'เวลานัดพบต้องเป็นรูปแบบ 07:30';
  if (message.includes('invalid_meet_point')) return 'จุดนัดพบยาวได้ไม่เกิน 200 ตัวอักษร';
  if (message.includes('invalid_guide_phone')) return 'เบอร์ไกด์ใช้ได้เฉพาะตัวเลข 6-20 หลัก';
  if (message.includes('guide_name_required')) return 'ใส่ชื่อไกด์ด้วย';
  if (message.includes('departure_not_found')) return 'ไม่พบรอบเดินทางนี้';
  if (message.includes('not_admin') || message.includes('permission denied'))
    return 'ไม่มีสิทธิ์ (เอเจนซีต้องได้รับอนุมัติก่อน)';
  if (/agency_set_departure_info|meet_time|departure_guides|schema cache/.test(message))
    return 'ยังไม่ได้รัน migration 20261216000000_ticket_details.sql';
  return 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

/** จุดนัดพบ + ไกด์ของรอบ (ไกด์เห็นเฉพาะเอเจนซี ผู้ดูแล และลูกค้าที่ชำระแล้ว) โหลดไม่ได้หรือยังไม่ได้รัน migration = ค่าว่าง */
export async function getDepartureInfo(tourId: string, departure: string): Promise<DepartureInfo> {
  return (await loadDepartureInfo(tourId, departure)) ?? EMPTY;
}

/** เหมือน getDepartureInfo แต่คืน null เมื่อโหลดไม่ครบ (จะได้ไม่เอาค่าว่างไปทับข้อมูลที่เก็บไว้ในเครื่อง) */
export async function loadDepartureInfo(tourId: string, departure: string): Promise<DepartureInfo | null> {
  if (!supabaseConfigured) return EMPTY;
  const [dep, guide] = await Promise.all([
    supabase
      .from('tour_departures')
      .select('meet_time, meet_point')
      .eq('tour_id', tourId)
      .eq('departure', departure)
      .maybeSingle(),
    supabase
      .from('departure_guides')
      .select('guide_name, guide_phone')
      .eq('tour_id', tourId)
      .eq('departure', departure)
      .maybeSingle(),
  ]);
  if (dep.error || guide.error) return null;
  const d = dep.data as { meet_time: string | null; meet_point: string | null } | null;
  const g = guide.data as { guide_name: string; guide_phone: string | null } | null;
  return {
    meetTime: d?.meet_time ? d.meet_time.slice(0, 5) : null,
    meetPoint: d?.meet_point ?? null,
    guideName: g?.guide_name ?? null,
    guidePhone: g?.guide_phone ?? null,
  };
}

export async function setDepartureInfo(tourId: string, departure: string, info: DepartureInfo): Promise<R<true>> {
  const { error } = await supabase.rpc('agency_set_departure_info', {
    p_tour: tourId,
    p_departure: departure,
    p_meet_time: info.meetTime ?? '',
    p_meet_point: info.meetPoint ?? '',
    p_guide_name: info.guideName ?? '',
    p_guide_phone: info.guidePhone ?? '',
  });
  return error ? { data: null, error: infoError(error.message) } : { data: true, error: null };
}

// ---------------------------------------------------------------
// อากาศ: Open-Meteo (ฟรี ไม่ต้องใช้คีย์) ส่งแค่พิกัดทัวร์กับวันที่ พยากรณ์ได้ล่วงหน้าไม่เกิน 16 วัน
// ---------------------------------------------------------------
export type Weather = { min: number; max: number; rain: number | null; label: string };

function weatherLabel(code: number): string {
  if (code === 0) return 'ท้องฟ้าแจ่มใส';
  if (code <= 3) return 'มีเมฆบางส่วน';
  if (code <= 48) return 'มีหมอก';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'มีฝน';
  if (code <= 77 || code === 85 || code === 86) return 'มีหิมะ';
  return 'ฝนฟ้าคะนอง';
}

export async function getWeather(lat: number, lng: number, date: string): Promise<Weather | null> {
  const url =
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
    '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code' +
    `&timezone=auto&start_date=${date}&end_date=${date}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = (await res.json()) as {
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: (number | null)[];
        weather_code?: number[];
      };
    };
    const d = j.daily;
    if (!d?.temperature_2m_max?.length || !d.temperature_2m_min?.length) return null;
    return {
      max: Math.round(d.temperature_2m_max[0]),
      min: Math.round(d.temperature_2m_min[0]),
      rain: d.precipitation_probability_max?.[0] ?? null,
      label: weatherLabel(d.weather_code?.[0] ?? 0),
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------
// ลงปฏิทิน: ลิงก์ Google Calendar (ไม่ต้องลงแพ็กเกจ ใช้ได้ทั้งมือถือและเว็บ)
// ---------------------------------------------------------------
const compact = (iso: string) => iso.replace(/-/g, '');

export function calendarUrl(input: {
  title: string;
  departure: string; // YYYY-MM-DD
  days: number;
  meetTime: string | null;
  location: string;
  details: string;
}): string {
  let dates: string;
  if (input.meetTime) {
    // เวลาไทย (UTC+7) → UTC, กันไว้ 2 ชั่วโมงแรก (ทริปหลายวันจะเห็นเป็นนัดหมายวันแรก)
    const start = new Date(`${input.departure}T${input.meetTime}:00+07:00`);
    const end = new Date(start.getTime() + 2 * 3_600_000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    dates = `${fmt(start)}/${fmt(end)}`;
  } else {
    // ทั้งวัน: วันสิ้นสุดเป็นวันถัดจากวันสุดท้าย
    const end = new Date(Date.parse(`${input.departure}T00:00:00Z`) + Math.max(1, input.days) * 86_400_000)
      .toISOString()
      .slice(0, 10);
    dates = `${compact(input.departure)}/${compact(end)}`;
  }
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: input.title,
    dates,
    location: input.location,
    details: input.details,
    ctz: 'Asia/Bangkok',
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}
