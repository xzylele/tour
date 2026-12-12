# TourDee: สรุปโปรเจกต์สำหรับคนหรือ AI ที่มาทำต่อ

> อ่านไฟล์นี้ก่อนเริ่มงาน แล้วอ่าน `AGENTS.md` (กฎของ Expo)
> อัปเดตล่าสุด: 2026-12-12

## 1. แอปนี้คืออะไร

**TourDee** เป็นแอปมือถือรวมทัวร์จากหลายเอเจนซี (marketplace) ลูกค้าเลือกและจองทัวร์ได้ในแอปเดียว ตัวแอปและข้อความทั้งหมดเป็นภาษาไทย

| ฝ่าย | ทำอะไรได้ |
|---|---|
| ลูกค้า | ดูทัวร์ของทุกเอเจนซี ดูหน้าเอเจนซี กดถูกใจ จอง ชำระเงิน (จำลอง) ภายใน 30 นาที ดูทริปของฉัน ยกเลิกการจองที่ยังไม่ชำระ และรีวิวหลังเดินทาง |
| เอเจนซี | สมัครในแอป รอแพลตฟอร์มอนุมัติ แล้วเพิ่มหรือแก้ทัวร์และรอบเดินทางของตัวเอง ดูการจองของตัวเอง ยกเลิกการจองที่ยังไม่ชำระ และดูยอดรอรับ/ประวัติการรับเงิน |
| ผู้ดูแลแพลตฟอร์ม | อนุมัติ ไม่อนุมัติ หรือระงับเอเจนซี ตั้งค่าคอมมิชชัน ยืนยันรับเงินเอง (สำรอง) ยกเลิกหรือคืนเงิน สร้างรอบโอนเงินให้เอเจนซีและบันทึกเลขอ้างอิง ดูได้ทุกทัวร์และทุกการจอง |

### การตัดสินใจทางธุรกิจ (เจ้าของโปรเจกต์เลือกแล้ว ห้ามเปลี่ยนเอง)
- **ลูกค้าจ่ายเงินให้แพลตฟอร์ม** แพลตฟอร์มหักค่าคอมมิชชัน แล้วโอนส่วนที่เหลือให้เอเจนซี
- **เอเจนซีสมัครเอง** แล้วรอผู้ดูแลอนุมัติ ต้องกรอกเลขที่ใบอนุญาตนำเที่ยว (ททท.)
- **ทัวร์ไม่ต้องผ่านการตรวจ** เอเจนซีที่อนุมัติแล้วเผยแพร่ได้ทันที
- อัตราคอมมิชชันกำหนดแยกต่อเอเจนซี (ค่าเริ่มต้น 10%) และบันทึกลงการจองแต่ละรายการ ณ ตอนจอง
- **ระบบชำระเงินตอนนี้เป็น mockup** (`mock_pay_booking`, provider `mock`) ไม่มีการตัดเงินจริง และข้อมูลบัตรไม่ถูกส่งไปไหน
- **โอนเงินให้เอเจนซีหลังถึงวันเดินทางเท่านั้น** (การจองที่ชำระแล้วและ `departure <= วันนี้`) เพื่อให้คืนเงินลูกค้าได้ถ้าทริปถูกยกเลิกก่อนเดินทาง
- **รีวิวเขียนได้เฉพาะคนที่จองและชำระแล้ว และถึงวันเดินทางแล้ว** 1 การจองรีวิวได้ 1 ครั้ง ชื่อผู้รีวิวแสดงแบบย่อ คะแนนทัวร์คำนวณจากรีวิวจริงเท่านั้น

## 2. เทคโนโลยี

- **Expo SDK 58** (`expo ~58.1.3`), React Native 0.88.2, React 19.3, TypeScript ~6.0.3, Node 22
- **Expo Router** ใช้ typed routes และไฟล์ route อยู่ใน `src/app/`
- **Supabase** (`@supabase/supabase-js` 2.120) ใช้ Postgres, Auth (อีเมลและรหัสผ่าน) และ RLS
  - Project URL: `https://<project-ref>.supabase.co`
- ใช้ npm (มี `package-lock.json`) ไม่ใช่ bun
- รองรับ iOS, Android และ Web

### คำสั่ง
```bash
npx expo start          # dev server (เว็บ: http://localhost:8081)
npx tsc --noEmit        # ตรวจ type: ต้องผ่านก่อนส่งงาน
npx expo lint           # lint: ต้องผ่านก่อนส่งงาน
npx expo install <pkg>  # ติดตั้งแพ็กเกจ (ห้ามใช้ npm install <pkg>)
```

## 3. ตั้งค่า environment

ไฟล์ `.env.local` อยู่ใน gitignore และห้าม commit (ดูตัวอย่างใน `.env.example`)
```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...   # ใช้ publishable key เท่านั้น
```
- **ห้ามใส่ secret หรือ service_role key ในโค้ดหรือในไฟล์ `.env` ใด ๆ** ทุกอย่างที่ขึ้นต้นด้วย `EXPO_PUBLIC_` จะถูกฝังไปกับแอป
- ถ้าไม่ได้ตั้งค่า แอปจะทำงานแบบออฟไลน์ ใช้ทัวร์ตัวอย่างใน `src/data/tours.ts` และการจองตัวอย่างใน `src/data/mock-bookings.ts`

## 4. โครงสร้างไฟล์

```
src/
  app/                       # ทุกไฟล์ในนี้คือหน้าจอ (Expo Router)
    _layout.tsx              # Provider + root Stack
    (tabs)/index.tsx         # หน้าแรก: แถวทัวร์ (ดีล / แนะนำ / ออกเร็ว / ราคาถูก / คะแนนสูง) + แถบเอเจนซีพาร์ทเนอร์ ช่องค้นหาและหมวดพาไปหน้าค้นหา
    (tabs)/explore.tsx       # ค้นหาทัวร์: ค้นแบบพิมพ์ภาษาคน + ตัวกรอง (ราคา วัน เดือน เอเจนซี คะแนน ดีล ♥ ที่บันทึกไว้ `saved=1`) + เรียงลำดับ, ค่าตัวกรองอยู่ใน URL
    (tabs)/trips.tsx         # ทริปของฉัน (การจองของผู้ใช้) ปุ่มตั๋ว QR และยกเลิก/คืนเงิน
    (tabs)/profile.tsx       # บัญชี: ธีม ล็อกอิน เมนูหลังบ้าน สมัครเอเจนซี และลิงก์ทัวร์ที่บันทึกไว้
    tour/[id].tsx            # รายละเอียดทัวร์
    book/[id].tsx            # จองทัวร์ (เลือกรอบ จำนวนคน ข้อมูลติดต่อ) → ไปหน้าชำระเงินต่อ
    pay/[id].tsx             # ชำระเงินจำลอง: PromptPay QR ตัวอย่าง / บัตรทดสอบ, นับถอยหลังเวลาชำระ
    review/[id].tsx          # เขียนรีวิว (id = booking id)
    ticket/[id].tsx          # ตั๋ว QR (`TOURDEE:<ticket_token>`) ให้ไกด์สแกน, วันเดินทางเช็กสถานะเช็กอินทุก 10 วิ
    agency/[id].tsx          # หน้าเอเจนซีสำหรับลูกค้า: ใบอนุญาต ปีที่เข้าร่วม ดีล ทัวร์ (กรองหมวด/เรียง) นโยบายยกเลิก รีวิว+กราฟดาว แชร์ (ออฟไลน์ใช้ data/agencies.ts)
    cancel/[id].tsx          # ลูกค้ายกเลิกการจองที่ชำระแล้ว: ดูยอดคืนตามนโยบายก่อน แล้วแตะยืนยัน 2 ครั้ง
    notifications.tsx        # กล่องแจ้งเตือน (เปิดหน้า = อ่านแล้วทั้งหมด) + การ์ดเปิด push
    login.tsx                # เข้าสู่ระบบ / สมัครสมาชิก (modal)
    forgot-password.tsx      # ลืมรหัสผ่านแบบรหัส OTP ทางอีเมล (modal)
    agency-apply.tsx         # สมัครเป็นเอเจนซี / เข้าร่วมทีมด้วยรหัสเชิญ / ดูสถานะการสมัคร
    admin/_layout.tsx        # guard: เข้าได้เฉพาะผู้ดูแลแพลตฟอร์มหรือสมาชิกเอเจนซี
    admin/index.tsx          # แดชบอร์ด (แยกตาม role)
    admin/tour/[id].tsx      # เพิ่มหรือแก้ทัวร์, อัปโหลดรูป (expo-image-picker → Storage), รอบเดินทางเลือกจากปฏิทิน (หลายวันพร้อมกัน), ดีล (id='new' = สร้างใหม่)
    admin/agency.tsx         # (เอเจนซี) ตั้งค่าเอเจนซี นโยบายยกเลิก ข้อมูลติดต่อ และทีมงาน/รหัสเชิญ (แก้ได้เฉพาะเจ้าของ)
    admin/bookings.tsx       # รายการจอง กรองตามทัวร์ รอบ และสถานะ
    admin/agencies.tsx       # (ผู้ดูแลแพลตฟอร์ม) อนุมัติเอเจนซี และตั้งคอมมิชชัน
    admin/check-in.tsx       # เช็กอินหน้างาน: สแกน QR ด้วยกล้อง (expo-camera) / พิมพ์เลขที่จอง, รายชื่อคนเดินทางวันนี้
    admin/payouts.tsx        # รอบโอนเงิน: ผู้ดูแลสร้างรอบและบันทึกว่าโอนแล้ว, เอเจนซีดูยอดรอรับและประวัติ
    admin/sales.tsx          # รายงานยอดขาย (RPC sales_report): รายได้สุทธิ คอมมิชชัน ทัวร์ขายดี อัตรายกเลิก ที่นั่ง, ผู้ดูแลเลือกดูทั้งแพลตฟอร์มหรือรายเอเจนซี
    admin/reviews.tsx        # รีวิว: เอเจนซีตอบกลับ, ผู้ดูแลจัดการรีวิวที่ถูกรายงาน (ซ่อน / ไม่ผิด / แสดงอีกครั้ง)
  components/                # UI ที่ใช้ซ้ำ (admin-ui.tsx = ชิ้นส่วนของหลังบ้าน, reviews.tsx = Stars + ReviewItem)
  constants/theme.ts         # สีโหมดสว่าง/มืด ฟอนต์ ระยะ
  constants/routes.ts        # HOME, ADMIN (ดูหัวข้อ "ข้อควรระวัง")
  data/agencies.ts           # ข้อมูลเอเจนซีตัวอย่าง (6 เจ้า: TourDee Official + 5 เอเจนซี)
  data/tours.ts              # type Tour และทัวร์ตัวอย่าง (รวม 42 ทัวร์ ใช้ตอนออฟไลน์)
  data/extra-tours.ts        # ทัวร์เพิ่มเติม 30 ทัวร์ คละทุกหมวดหมู่และทุกเอเจนซี
  data/tour-images.ts        # รูปทัวร์จริงในเครื่อง (42 รูป) และ resolveTourImage()
  data/mock-bookings.ts      # การจองตัวอย่างตอนยังไม่เชื่อม Supabase
  hooks/use-back-office.ts   # useBackOffice(): mode platform | agency | none, agencyId, canEdit
  lib/supabase.ts            # Supabase client (AsyncStorage session)
  lib/admin-api.ts           # คำสั่งฐานข้อมูลทั้งหมดของหลังบ้านและเอเจนซี (รวมรอบโอนเงิน)
  lib/reviews-api.ts         # รีวิว (อ่าน/ส่ง) และข้อมูลเอเจนซีสาธารณะ
  lib/deals.ts               # ดีลไฟไหม้: dealPct, bestDeal, fromPrice, discounted (ปัดเศษต่อคน ต้องตรงกับ create_booking)
  components/qr-code.tsx     # วาด QR ด้วย qrcode + react-native-svg (ดำบนขาวเสมอ)
  components/deal-badge.tsx  # ป้าย 🔥 -X% พร้อมนับถอยหลัง
  components/date-calendar.tsx # ปฏิทินเลือกวัน (JS ล้วน ไม่มี native) เลือกหลายวัน, วันที่มีรอบแล้วเลือกซ้ำไม่ได้
  components/agency-avatar.tsx # วงกลมตัวอักษรย่อของเอเจนซี (สีคงที่ตาม id)
  components/charts.tsx      # กราฟแบบ View ล้วน: StackedBarChart (แตะแท่งดูตัวเลข), HBarList, StatTile; สีผ่าน validator แล้วทั้ง 2 โหมด
  components/push-prompt.tsx # การ์ดเปิดการแจ้งเตือน (บัญชี, กล่องแจ้งเตือน, หลังชำระเงินแบบ compact)
  lib/notifications.ts       # push token (expo-notifications), กล่องแจ้งเตือน, เหตุผลที่เครื่องรับ push ไม่ได้
  hooks/use-unread-notifications.ts # จำนวนแจ้งเตือนที่ยังไม่อ่าน (โหลดใหม่เมื่อกลับมาที่หน้า)
  lib/agencies.ts            # agencyStats(tours): จำนวนทัวร์ คะแนนเฉลี่ย หมวด ต่อเอเจนซี, ตัวอักษรย่อ, ข้อมูลออฟไลน์ที่เปิดเผยได้
  lib/refunds.ts             # นโยบายยกเลิก flexible/moderate/strict (ต้องตรงกับ public.refund_pct)
  lib/format.ts              # formatBaht, formatThaiDate, todayIso ฯลฯ
  lib/tour-search.ts         # parseQuery ("ทะเล 3 วัน ไม่เกิน 8000", "ญี่ปุ่น เมษา") + searchTours กรอง/เรียง (ฟังก์ชันล้วน ไม่มี React)
  store/auth.tsx             # useAuth(): user, isAdmin, agency, signIn/Up/Out, reset password
  store/tours.tsx            # useTours(): โหลดทัวร์ที่เผยแพร่และที่นั่งคงเหลือ
  store/bookings.tsx         # useBookings(): จอง ยกเลิก ชำระเงิน (payBooking) ยกเลิก+คืนเงิน (cancelPaidBooking) รายการที่รีวิวแล้ว และรายการโปรด
  theme/theme-provider.tsx   # useAppTheme(), useColors(), makeStyles()
supabase/
  migrations/*.sql           # รันตามลำดับชื่อไฟล์ใน SQL Editor
  functions/send-notifications/index.ts # Edge Function (Deno) ส่ง push (Expo) + อีเมล (Resend) จากคิว notifications
  seed/tours.sql             # ข้อมูลเอเจนซี (6 เจ้า), ทัวร์ (42 ทัวร์ พร้อมรูปจริง) และรอบเดินทางตั้งต้น (128 รอบ)
```

## 5. ฐานข้อมูล (Supabase)

รันไฟล์ใน `supabase/migrations/` ตามลำดับชื่อไฟล์ ผ่าน Dashboard → SQL Editor (ยังไม่ได้ใช้ Supabase CLI)

| ไฟล์ | เนื้อหา |
|---|---|
| `20261212000000_bookings_favorites.sql` | ตาราง `bookings` และ `favorites` |
| `20261212010000_tours_seats.sql` | ตาราง `tours` และ `tour_departures` (มี seats_total / seats_booked), ฟังก์ชัน `create_booking` และ `cancel_booking` |
| `20261212020000_admin.sql` | ตาราง `admins`, ฟังก์ชัน `is_admin()` และ `admin_set_booking_status` |
| `20261212030000_tour_images.sql` | คอลัมน์ `tours.image_url` |
| `20261212040000_agencies.sql` | ตาราง `agencies`, `agency_private` และ `agency_members`, คอลัมน์ `tours.agency_id`, คอลัมน์ `bookings.agency_id/commission_rate/commission/agency_payout`, ฟังก์ชัน `apply_agency` และ `admin_review_agency`, และ RLS ตามเอเจนซี |
| `20261213000000_tickets_deals.sql` | `bookings.ticket_token/checked_in_at/checked_in_by/discount_pct/original_total`, `tour_departures.deal_pct/deal_until`, ฟังก์ชัน `bkk_today`, `agency_check_in`, `agency_undo_check_in`, `agency_set_deal` และ `create_booking` ที่หักดีล |
| `20261213010000_refunds_agency_tools.sql` | pg_cron `release-expired-bookings` ทุก 5 นาที, `agencies.cancel_policy`, `bookings.refund_amount/refund_pct/refunded_at/cancelled_by`, `payments.kind`, ฟังก์ชัน `refund_pct`, `cancel_paid_booking`, `admin_set_booking_status` (ยกเลิกที่จ่ายแล้ว = คืนเต็ม) และ `admin_create_payout` (รวมส่วนที่ไม่คืน), `is_agency_owner` + แก้ข้อมูลเอเจนซีได้เฉพาะเจ้าของ, ตาราง `agency_invites` + `agency_create_invite/agency_revoke_invite/accept_agency_invite/agency_list_members/agency_remove_member`, `agency_public_profile` (เปิดเลขใบอนุญาต), bucket `tour-images` + policy |
| `20261213020000_reviews_sales_notifications.sql` | `reviews.reply/replied_at/replied_by/hidden/hidden_reason` + policy ซ่อนรีวิว, `refresh_tour_rating` (ไม่นับรีวิวที่ซ่อน), `submit_review` ใหม่, ตาราง `review_reports` + `report_review`, `agency_reply_review`, `admin_moderate_review`; `sales_report`; ตาราง `app_settings`, `notifications`, `push_tokens` + `register_push_token/unregister_push_token/mark_notifications_read/claim_notifications`, trigger `bookings_notify`, pg_net `dispatch_notifications`, pg_cron `trip-reminders` (09:00 ไทย) และ `dispatch-notifications` (ทุกนาที) |
| `20261212050000_payments_payouts_reviews.sql` | ให้ anon เรียก `is_admin()` ได้, คอลัมน์ `bookings.payment_due_at/paid_at/payment_method/payout_id`, ตาราง `payments`, `payouts` และ `reviews`, ฟังก์ชัน `mock_pay_booking`, `release_expired_bookings`, `admin_create_payout`, `admin_mark_payout_paid`, `submit_review`, และ `create_booking`/`admin_set_booking_status` เวอร์ชันใหม่ |

**สถานะล่าสุดที่ตรวจได้ (2026-12-13):** รันครบถึงไฟล์ 20261213010000 แล้ว (เจ้าของโปรเจกต์แจ้ง ยังไม่ได้ทดสอบคืนเงิน เชิญพนักงาน และอัปโหลดรูปบนฐานข้อมูลจริง) ไฟล์ 20261213020000 (รีวิว/ยอดขาย/แจ้งเตือน) **ยังไม่ได้รัน** ให้ตรวจก่อนทุกครั้งที่เพิ่มไฟล์ใหม่

> **บั๊กที่แก้ในไฟล์ 0500:** policy อ่านตาราง `agencies` เรียก `is_admin()` แต่ anon ไม่มีสิทธิ์เรียก ผู้ใช้ที่ยังไม่ล็อกอินจึงดึงทัวร์พร้อมชื่อเอเจนซีไม่ได้ (error `permission denied for function is_admin`) ถ้าเขียน policy ที่เปิดให้ `anon` ต้องแน่ใจว่าทุกฟังก์ชันที่ policy เรียก `grant execute ... to anon` แล้ว
>
> **ระวัง:** `supabase/seed/tours.sql` เขียนทับ `rating`/`reviews` ด้วยค่าตัวอย่าง ถ้ารัน seed ซ้ำหลังมีรีวิวจริง คะแนนจะผิดจนกว่าจะมีรีวิวใหม่

### ตั้งผู้ดูแลแพลตฟอร์ม
```sql
insert into public.admins (user_id)
select id from auth.users where email = 'อีเมลผู้ดูแล'
on conflict do nothing;
```

### หลักความปลอดภัย (สำคัญ)
- **สิทธิ์จริงอยู่ใน RLS และฟังก์ชัน `security definer` ใน Postgres** การซ่อนปุ่มในแอปเป็นแค่ UX
- เงินและที่นั่งคำนวณฝั่งเซิร์ฟเวอร์ทั้งหมด
  - `create_booking` คิดราคาเอง ล็อกแถวรอบเดินทางด้วย `FOR UPDATE` กันจองเกินที่นั่ง แล้วคำนวณค่าคอมมิชชัน
  - ห้ามให้ไคลเอนต์ insert ลงตาราง `bookings` ตรง ๆ หรือแก้ `seats_booked` เอง
- เอเจนซีอ่านได้เฉพาะทัวร์และการจองที่ `agency_id` ตรงกับตัวเอง เพราะเป็นสมาชิกใน `agency_members` (ผู้ใช้ 1 คนอยู่ได้ 1 เอเจนซี)
- ข้อมูลติดต่อเอเจนซีและอัตราคอมมิชชันอยู่ใน `agency_private` ซึ่งลูกค้าอ่านไม่ได้
- ทัวร์เดิมทั้งหมดอยู่ใต้เอเจนซี "TourDee Official" (`00000000-0000-0000-0000-000000000001`, คอมมิชชัน 0%)
- ผู้ดูแลและเอเจนซีอ่านได้มากกว่าลูกค้า (รวมทัวร์ที่ซ่อนและการจองของคนอื่น) **ทุก query ฝั่งลูกค้าจึงต้องกรองเอง**
  - `tours.tsx` กรอง `is_published = true`
  - `bookings.tsx` กรอง `user_id = ตัวเอง`

### สถานะการจอง
`pending` (รอชำระ) → `paid` (ชำระแล้ว) → หรือ `cancelled` (ยกเลิกแล้วคืนที่นั่งอัตโนมัติ)
- ลูกค้า: จ่ายผ่าน `mock_pay_booking` ภายใน `payment_due_at` (30 นาที), ยกเลิก pending ผ่าน `cancel_booking`, ยกเลิก paid ผ่าน `cancel_paid_booking` (ดูด้านล่าง)
- หมดเวลาชำระ: `release_expired_bookings()` ยกเลิกและคืนที่นั่ง (pg_cron ทุก 5 นาที + ทุกครั้งที่มีคนจองใหม่) ดูงานได้ที่ Dashboard → Integrations → Cron
- ผู้ดูแลแพลตฟอร์ม: pending→paid, pending/paid→cancelled (paid = คืนเงินเต็มจำนวน เอเจนซีได้ 0, ยกเลิกไม่ได้ถ้าอยู่ในรอบโอนแล้ว: `already_paid_out`)
- เอเจนซี: pending→cancelled เท่านั้น

### ยกเลิกและคืนเงิน
- เอเจนซีเลือกนโยบาย (`agencies.cancel_policy`): ยืดหยุ่น (≥7 วัน 100%, ≥1 วัน 50%), ปานกลาง (≥14 / ≥7, ค่าเริ่มต้น), เข้มงวด (≥30 / ≥14) นอกนั้นไม่คืน
- นับวันจาก `bkk_today()` ถึงวันเดินทาง ยกเลิกในวันเดินทาง เช็กอินแล้ว หรืออยู่ในรอบโอนแล้วไม่ได้
- `cancel_paid_booking(p_booking, p_commit)`: commit=false = ขอยอดก่อน, commit=true = ยกเลิก คืนที่นั่ง บันทึก `payments` แถว `kind='refund'` (mock ไม่มีเงินจริง)
- ส่วนที่ไม่คืน: คิดคอมมิชชันใหม่จากยอดที่เก็บไว้ ที่เหลือเป็น `agency_payout` และเข้ารอบโอนตามปกติ (`status='cancelled' and paid_at is not null and agency_payout > 0`) `payoutSummary()` ในแอปใช้เงื่อนไขเดียวกัน
- ต่อ gateway จริงแล้วต้องสั่ง refund ที่ gateway ใน Edge Function แทนการ insert แถว mock

### เอเจนซี: เจ้าของ vs พนักงาน
- `role='owner'` แก้ `agencies` (name, description, cancel_policy) และ `agency_private` (phone, email, license_no) ได้ และจัดการทีม
- `role='staff'` เข้าหลังบ้านเอเจนซี จัดการทัวร์ รอบ ดีล การจอง เช็กอินได้เหมือนเจ้าของ แต่แก้ข้อมูลเอเจนซีไม่ได้
- เชิญด้วยรหัส 8 ตัว (ใช้ครั้งเดียว หมดอายุ 7 วัน) ไม่ส่งอีเมล ผู้รับกรอกรหัสที่ บัญชี → ขายทัวร์กับ TourDee → "มีรหัสเชิญ"
- ลูกค้าเห็นเลขใบอนุญาตผ่าน `agency_public_profile()` เท่านั้น (เบอร์ อีเมล คอมมิชชันยังเป็นความลับ)

### รูปทัวร์
- bucket สาธารณะ `tour-images` (5 MB, jpg/png/webp) ไฟล์อยู่ที่ `<tour_id>/<เวลา>-<สุ่ม>.<ext>` อัปโหลด/ลบได้เฉพาะผู้ดูแลหรือสมาชิกเอเจนซีเจ้าของทัวร์ (`can_edit_tour_files`)
- อัปโหลดแล้วตั้ง `tours.image_url` ทันทีและลบไฟล์เก่า `resolveTourImage()` ให้รูปที่อัปโหลดชนะรูปที่ติดมากับแอป

### แจ้งเตือน (ในแอป + push + อีเมล)
- ฐานข้อมูลเป็นคนสร้างแจ้งเตือนทั้งหมด (แอปไม่ต้องเรียกอะไร): trigger `bookings_notify` ตอนจอง (รอชำระ), ชำระแล้ว (ลูกค้า + สมาชิกเอเจนซี), ยกเลิก/คืนเงิน (ลูกค้า + เอเจนซี), หมดเวลาชำระ; cron `trip-reminders` เตือนก่อนเดินทาง 1 วัน; เอเจนซีตอบรีวิว; มีคนรายงานรีวิว (ผู้ดูแล) `dedupe_key` กันส่งซ้ำ
- แถวใหม่ใน `notifications` → pg_net เรียก Edge Function `send-notifications` → `claim_notifications` (ล็อกแถว) → ส่ง push ทุก token ของผู้ใช้ + อีเมลถ้า `send_email` → บันทึก `sent_at/push_result/email_result` ถ้า function ล่ม cron ทุกนาทีเรียกซ้ำ (ไม่เกิน 2 วัน)
- **ต้องตั้งค่าเองหลังรัน migration:** deploy function (ปิด Verify JWT), secrets `RESEND_API_KEY` + `EMAIL_FROM`, และ `insert into public.app_settings (key, value) values ('functions_url', 'https://<project-ref>.supabase.co/functions/v1')` ถ้ายังไม่ตั้ง แจ้งเตือนยังอยู่ในกล่องแจ้งเตือนในแอป แต่ไม่มี push/อีเมล
- **push ต้องมี EAS projectId** (`eas init`) และใช้ไม่ได้ใน Expo Go บน Android (ต้อง development build) เว็บไม่มี push `pushUnavailableReason()` บอกเหตุผล
- ออกจากระบบ = ลบ token ของเครื่องนี้ (`unregister_push_token`) ก่อน signOut; เข้าระบบ = `refreshPushToken()` ถ้าเคยอนุญาตแล้ว

### รีวิว: ตอบกลับและรายงาน
- เอเจนซี (ที่อนุมัติแล้ว) ตอบรีวิวของตัวเองได้ 1 คำตอบ แก้/ลบได้ ลูกค้าได้แจ้งเตือนเมื่อตอบครั้งแรก
- ผู้ใช้ที่ล็อกอินรายงานรีวิวได้ (ไม่ใช่รีวิวตัวเอง) 1 ครั้งต่อรีวิว ผู้ดูแลกด "ซ่อน" (ไม่ลบ กู้คืนได้) หรือ "ไม่ผิดกฎ" รีวิวที่ซ่อนไม่แสดงต่อสาธารณะและไม่นับในคะแนนทัวร์

### รายงานยอดขาย
- นับตามวันที่ชำระ (`paid_at` เวลาไทย) รายได้สุทธิ = `total - refund_amount` แท่งกราฟ = ส่วนของเอเจนซี + คอมมิชชัน อัตรายกเลิกนับจากการจองที่ชำระในช่วงนั้น "จองแต่ไม่ชำระ" นับจากวันที่สร้าง
- 90 วันรวมเป็นรายสัปดาห์ 12 เดือนรวมเป็นรายเดือน ช่วงยาวสุด 800 วัน

### ตั๋วและเช็กอิน
- QR บรรจุ `TOURDEE:<ticket_token>` (สุ่ม 32 ตัว) ไกด์พิมพ์เลขที่จอง (BK...) แทนได้
- `agency_check_in(p_ticket, p_commit)`: ดูก่อน (commit=false) แล้วค่อยยืนยัน เช็กอินได้เฉพาะการจองที่ชำระแล้ว + วันเดินทางคือวันนี้ (เวลาไทย) + ผู้กดเป็นผู้ดูแลหรือสมาชิกเอเจนซีเจ้าของทัวร์ ถ้าไม่ใช่ทัวร์ของตัวเองตอบ `not_found`

### ดีลไฟไหม้
- ส่วนลด % ต่อรอบเดินทาง (0-70) ตั้งผ่าน `agency_set_deal` เท่านั้น (ไคลเอนต์ update ได้แค่ `seats_total`)
- `deal_until = null` = จนกว่าจะปิดรับจอง ส่วนลดหักจากส่วนของเอเจนซี คอมมิชชันคิดจากยอดหลังลด
- แอปคำนวณราคาใน `lib/deals.ts` ด้วยสูตรเดียวกับฐานข้อมูล (ปัดเศษต่อคน) แต่ราคาที่เก็บเงินจริงมาจาก `create_booking`

### รอบโอนเงิน (payouts)
ยอดที่โอนได้ = การจองที่ชำระแล้ว + ถึงวันเดินทางแล้ว + ยังไม่อยู่ในรอบโอน (`payout_id is null`) → ผู้ดูแลกด "สร้างรอบโอน" (`admin_create_payout`) → โอนเงินนอกระบบ → กรอกเลขอ้างอิง (`admin_mark_payout_paid`) เอเจนซี "TourDee Official" ไม่ต้องโอน

## 6. แนวทางเขียนโค้ด

- **ธีม:** ห้ามใช้สีตายตัว ให้ใช้ `makeStyles((C) => StyleSheet.create({...}))` หรือ `useColors()` เพราะต้องรองรับทั้งโหมดสว่างและมืด (ตั้งค่าได้ 3 แบบ: ตามเครื่อง / สว่าง / มืด)
- **ข้อความ UI เป็นภาษาไทยทั้งหมด** error จากฐานข้อมูลให้แปลผ่าน `adminError()` ใน `admin-api.ts` หรือ `thaiError()` ใน `auth.tsx`
- **หน้าหลังบ้าน** ใช้ `AdminScreen`, `Card`, `FormField`, `ChipGroup`, `SmallButton` (prop `confirm` = ต้องแตะ 2 ครั้ง เพราะ `Alert` ใช้บนเว็บไม่ได้), `Banner` และ `StatusPill` จาก `components/admin-ui.tsx`
- ใช้ `useBackOffice()` เพื่อรู้ว่าผู้ใช้เป็นผู้ดูแลแพลตฟอร์มหรือเอเจนซี แล้วส่ง `scope.agencyId` ไปให้ `listTours` และ `listBookings`
- **React Compiler เปิดอยู่:** ไม่ต้องใช้ `useMemo`/`useCallback` เอง (lint `preserve-manual-memoization` จะเตือน)
- **Lint `react-hooks/purity`:** ห้ามเรียก `Date.now()` ตรง ๆ ตอน render ให้ใช้ `useNow()` จาก `hooks/use-now.ts`
- **ติดตั้งแพ็กเกจใหม่แล้ว** ต้องรีสตาร์ต `npx expo start` ไม่งั้นหน้าเว็บ SSR ขึ้น `Requiring unknown module`
- **ห้ามซ้อน `Pressable` ใน `Pressable`:** บนเว็บกลายเป็น `<button>` ซ้อนกัน เบราว์เซอร์จัด HTML ใหม่ แล้ว hydration พัง (หน้าว่าง) ให้วางปุ่มเล็ก (เช่น หัวใจ) เป็น sibling แบบ absolute แทน
- **Lint `react-hooks/set-state-in-effect`:** ห้ามเรียก setState ตรง ๆ ใน `useEffect` ให้แยกฟังก์ชัน async แล้วใช้ `.then(apply)` หรือใช้ `useSyncExternalStore`
- **ฐานข้อมูลยังไม่ครบได้:** โค้ดฝั่งลูกค้าต้องไม่พังถ้ายังไม่ได้รัน migration ใหม่ เช่น `fetchTours` ลองชุดคอลัมน์ทีละแบบ (`COLUMN_SETS`)
- ไฟล์ SQL ใหม่ให้ตั้งชื่อ `YYYYMMDDHHMMSS_name.sql` และเขียนให้รันซ้ำได้ (`if not exists`, `drop policy if exists`, `create or replace`)

## 7. ข้อควรระวัง / กับดักที่เจอแล้ว

- **Typed routes:** Expo SDK 58 ไม่สร้าง type ให้ `/` และ `/admin` ให้ใช้ `HOME` และ `ADMIN` จาก `constants/routes.ts` ส่วน route ที่มีพารามิเตอร์ให้ใช้รูปแบบ object เช่น `router.push({ pathname: '/admin/tour/[id]', params: { id } })`
- route ใหม่จะใช้กับ type ได้หลังจาก dev server สร้างไฟล์ `.expo/types` ใหม่แล้ว
- **Web hydration:** ฝั่ง SSR render เป็นโหมดสว่างไว้ก่อน แล้ว `theme-provider` จึงสลับเป็นธีมจริงหลัง hydrate
- หลังจองสำเร็จ ให้ใช้ `if (router.canDismiss()) router.dismissAll()` เพราะถ้าเปิดหน้าจองตรง ๆ แล้วเรียก dismissAll จะ error
- **ลืมรหัสผ่าน:** ใช้รหัส OTP (`verifyOtp type:'recovery'`) ไม่ใช้ลิงก์
  - ใน Supabase ต้องใส่ `{{ .Token }}` ในเทมเพลตอีเมล "Reset Password"
  - การแก้เทมเพลตต้องตั้ง custom SMTP ก่อน (ใช้ Resend: `smtp.resend.com:465`, user `resend`)
- **บน Windows ใน PowerShell:** `R` เป็น alias ของ `Invoke-History` ห้ามตั้งชื่อฟังก์ชันว่า `R` และ path ที่มี `[id]` ต้องใช้ `-LiteralPath`
- โฟลเดอร์นี้ **ไม่ใช่ git repo**

## 8. งานที่ยังไม่ได้ทำ (เรียงตามความสำคัญ)

1. **เปลี่ยน mockup เป็น payment gateway จริง** เช่น Omise (PromptPay และบัตร): สร้าง charge ใน Supabase Edge Function แล้วให้ webhook อัปเดต `bookings`/`payments` ด้วย service role ใช้หน้า `pay/[id].tsx` เดิม เปลี่ยนแค่ `payBooking()` ห้ามเก็บเลขบัตรเอง
2. **ฝั่งลูกค้า:** ค้นหาฝั่งเซิร์ฟเวอร์ (ตอนนี้กรองในเครื่องจากทัวร์ทั้งหมด ถ้าทัวร์เกินหลักร้อยควรย้ายไป Postgres full-text search)
3. **หลังบ้านเอเจนซี:** โลโก้เอเจนซี (ตอนนี้เป็นตัวอักษรย่อ), รูปทัวร์หลายรูป (แกลเลอรี), โอนสิทธิ์เจ้าของ
4. **แจ้งเตือน:** รัน migration 20261213020000 + ตั้งค่า Edge Function / Resend / `functions_url` / `eas init` (ดูหัวข้อแจ้งเตือน) แล้วทดสอบบนเครื่องจริง; ต่อไปอาจเพิ่มตั้งค่าปิดแจ้งเตือนรายประเภท
5. **ทดสอบให้ครบทั้งรอบบน Supabase จริง** (ยังไม่เคยทดสอบ): สมัครเอเจนซี → อนุมัติ → เพิ่มทัวร์และรอบ → ลูกค้าจอง → ชำระ (จำลอง) → ตรวจคอมมิชชัน → หลังวันเดินทาง: รีวิว และสร้างรอบโอน → บันทึกว่าโอนแล้ว

## 9. ก่อนส่งงานทุกครั้ง

- [ ] `npx tsc --noEmit` ผ่าน
- [ ] `npx expo lint` ผ่าน
- [ ] ลองในเบราว์เซอร์ที่ `http://localhost:8081` ขนาดมือถือ (390×844) ทั้งโหมดสว่างและมืด
- [ ] ถ้าแก้ฐานข้อมูล ให้เพิ่มไฟล์ migration ใหม่ (ไม่แก้ไฟล์เดิมที่รันไปแล้ว) และบอกเจ้าของโปรเจกต์ว่าต้องรันไฟล์ไหน
- [ ] ไม่ใส่ secret key ในโค้ด และไม่ส่งอีเมลหรือข้อความจริงระหว่างทดสอบ
- [ ] อัปเดตไฟล์นี้ (หัวข้อ 5 และ 8) ถ้าโครงสร้างหรือสถานะเปลี่ยน
