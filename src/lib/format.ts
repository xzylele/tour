const THAI_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

/** 6900 -> "฿6,900" */
export function formatBaht(amount: number): string {
  return '฿' + Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "2027-01-15" -> "15 ม.ค. 2570" (พ.ศ.) */
export function formatThaiDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${THAI_MONTHS[m - 1]} ${y + 543}`;
}

const THAI_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

/** "2027-02-17" -> { day: "17", month: "ก.พ.", weekday: "พ." } */
export function splitThaiDate(isoDate: string) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const weekday = THAI_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { day: String(d), month: THAI_MONTHS[m - 1], weekday };
}

/** "2027-02-17" -> "17 ก.พ. 70" */
export function formatShortThaiDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${THAI_MONTHS[m - 1]} ${String(y + 543).slice(-2)}`;
}

/** วันนี้ในรูปแบบ YYYY-MM-DD (ใช้เทียบว่าทริปผ่านไปแล้วหรือยัง) */
export function todayIso(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/** 3 วัน 2 คืน / 1 วัน */
export function formatDuration(days: number, nights: number): string {
  return nights > 0 ? `${days} วัน ${nights} คืน` : `${days} วัน`;
}
