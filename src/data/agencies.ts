/**
 * เอเจนซีตัวอย่างสำหรับ TourDee Marketplace (5 เอเจนซีใหม่ + TourDee Official)
 * ใช้ id แบบ UUID คงที่ให้ตรงกับข้อมูลใน supabase/seed/tours.sql
 */

export type AgencyInfo = {
  id: string;
  name: string;
  description: string;
  licenseNo: string;
  phone: string;
  email: string;
  commissionRate: number;
};

export const AGENCIES = {
  official: {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'TourDee Official',
    description: 'ทัวร์ที่จัดโดยทีม TourDee',
    licenseNo: 'TOURDEE',
    phone: '0000000000',
    email: 'official@tourdee.app',
    commissionRate: 0,
  },
  andaman: {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'อันดามัน ซีทัวร์',
    description: 'ผู้เชี่ยวชาญทัวร์ทะเลใต้ เกาะสวย ดำน้ำตื้น และเรือสปีดโบ๊ทพรีเมียม',
    licenseNo: '11/09821',
    phone: '076214890',
    email: 'hello@andamanseatour.th',
    commissionRate: 0.1,
  },
  lanna: {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'ล้านนา เทรล',
    description: 'ทัวร์ภาคเหนือ ดอยสูง ทะเลหมอก และวัฒนธรรมล้านนาแบบกรุ๊ปเล็ก',
    licenseNo: '21/04512',
    phone: '053248190',
    email: 'contact@lannatrail.th',
    commissionRate: 0.1,
  },
  siam: {
    id: '00000000-0000-0000-0000-000000000004',
    name: 'สยาม เฮอริเทจ ทราเวล',
    description: 'ทัวร์เมืองเก่า มรดกโลก ล่องเรือเจ้าพระยา และทริปพักผ่อนใกล้กรุง',
    licenseNo: '11/07340',
    phone: '026541122',
    email: 'info@siamheritage.th',
    commissionRate: 0.12,
  },
  sakura: {
    id: '00000000-0000-0000-0000-000000000005',
    name: 'ซากุระ & โอปป้า ทัวร์',
    description: 'ทัวร์เอเชียตะวันออก ญี่ปุ่น เกาหลี ไต้หวัน เวียดนาม สิงคโปร์ บินตรงคุ้มค่า',
    licenseNo: '11/10455',
    phone: '021098877',
    email: 'booking@sakuraoppa.th',
    commissionRate: 0.08,
  },
  europa: {
    id: '00000000-0000-0000-0000-000000000006',
    name: 'ยูโรป้า แกรนด์ โวยาจ',
    description: 'ทัวร์ยุโรปและต่างประเทศระดับพรีเมียม กรุ๊ปเล็ก โรงแรม 4-5 ดาว',
    licenseNo: '11/11290',
    phone: '028884455',
    email: 'vip@europagrand.th',
    commissionRate: 0.09,
  },
} as const satisfies Record<string, AgencyInfo>;

export const SEED_AGENCIES: AgencyInfo[] = Object.values(AGENCIES);

export function agencyRef(a: AgencyInfo): { id: string; name: string } {
  return { id: a.id, name: a.name };
}
