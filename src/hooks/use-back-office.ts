import { useAuth, type MyAgency } from '@/store/auth';

export type BackOfficeScope =
  /** ผู้ดูแลแพลตฟอร์ม: เห็นทุกเอเจนซี ทุกทัวร์ ทุกการจอง */
  | { mode: 'platform'; agencyId: undefined; agency: null; canEdit: true }
  /** สมาชิกเอเจนซี: เห็นเฉพาะทัวร์และการจองของเอเจนซีตัวเอง */
  | { mode: 'agency'; agencyId: string; agency: MyAgency; canEdit: boolean }
  | { mode: 'none'; agencyId: undefined; agency: null; canEdit: false };

/**
 * ขอบเขตของหลังบ้านสำหรับผู้ใช้ปัจจุบัน
 * (ใช้กรองข้อมูลและซ่อนปุ่มเท่านั้น สิทธิ์จริงถูกบังคับด้วย RLS ในฐานข้อมูล)
 */
export function useBackOffice(): BackOfficeScope {
  const { isAdmin, agency } = useAuth();
  if (isAdmin) return { mode: 'platform', agencyId: undefined, agency: null, canEdit: true };
  if (agency) return { mode: 'agency', agencyId: agency.id, agency, canEdit: agency.status === 'approved' };
  return { mode: 'none', agencyId: undefined, agency: null, canEdit: false };
}
