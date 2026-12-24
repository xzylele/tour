# TourDee: สรุปโปรเจกต์สำหรับคนหรือ AI ที่มาทำต่อ

> อ่านไฟล์นี้ก่อนเริ่มงาน แล้วอ่าน `AGENTS.md` (กฎของ Expo)
> อัปเดตล่าสุด: 2026-12-24

## 1. แอปนี้คืออะไร

**TourDee** เป็นแอปมือถือรวมทัวร์จากหลายเอเจนซี (marketplace) ลูกค้าเลือกและจองทัวร์ได้ในแอปเดียว ตัวแอปและข้อความทั้งหมดเป็นภาษาไทย

| ฝ่าย | ทำอะไรได้ |
|---|---|
| ลูกค้า | ค้นหา (พิมพ์ภาษาคน + ตัวกรอง + แผนที่) เปรียบเทียบทัวร์ กดถูกใจ จองพร้อมบริการเสริมและรายชื่อผู้เดินทาง ใช้โค้ดส่วนลด/เครดิต เข้าคิวรอรอบที่เต็ม ชำระเงิน (จำลอง) ภายใน 30 นาที ตั๋ว QR ยกเลิก/คืนเงินตามนโยบาย แชทกับเอเจนซี รีวิวพร้อมรูป ชวนเพื่อน ระดับสมาชิก บัตรของขวัญ |
| เอเจนซี | สมัครในแอป รอแพลตฟอร์มอนุมัติ แล้วจัดการทัวร์ รูป รอบเดินทาง นัดพบ/ไกด์ ดีล โค้ดส่วนลด บริการเสริม ดูการจอง (ส่งออก CSV) เช็กอินด้วย QR ตอบแชทและรีวิว ดูรายงานยอดขายและยอดรอรับ ชวนพนักงาน/โอนสิทธิ์เจ้าของ |
| ผู้ดูแลแพลตฟอร์ม | อนุมัติ ไม่อนุมัติ หรือระงับเอเจนซี ตั้งค่าคอมมิชชัน ยืนยันรับเงินเอง (สำรอง) ยกเลิกหรือคืนเงิน สร้างรอบโอนเงินให้เอเจนซีและบันทึกเลขอ้างอิง ซ่อนรีวิว/เอารูปรีวิวออก ดูได้ทุกทัวร์และทุกการจอง (ยกเว้นข้อความแชท) |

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
    (tabs)/index.tsx         # หน้าแรก: รูปใหญ่เปลี่ยนตามหมวดที่เลือก, ทริปถัดไป, ทริปที่ใกล้ออก, ดีลไฟไหม้, มีเวลากี่วัน, เอเจนซี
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
    admin/tour/[id].tsx      # เพิ่มหรือแก้ทัวร์, อัปโหลดรูปหลัก + รูปเพิ่มเติมสูงสุด 8 รูป (เลื่อนลำดับ/ตั้งเป็นรูปหลัก/ลบ), รอบเดินทางเลือกจากปฏิทิน (หลายวันพร้อมกัน), ดีล (id='new' = สร้างใหม่)
    admin/agency.tsx         # (เอเจนซี) โลโก้ ตั้งค่าเอเจนซี นโยบายยกเลิก ข้อมูลติดต่อ ทีมงาน/รหัสเชิญ และโอนสิทธิ์เจ้าของ (แก้ได้เฉพาะเจ้าของ)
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
  components/agency-avatar.tsx # โลโก้เอเจนซี (logoUrl) ถ้าไม่มี/โหลดไม่ได้ ใช้วงกลมตัวอักษรย่อ (สีคงที่ตาม id)
  components/tour-gallery.tsx # ภาพหัวหน้าทัวร์ ปัดดูรูปหลัก + รูปเพิ่มเติม พร้อมตัวนับ
  components/tour-map.tsx     # แผนที่บนมือถือ (react-native-maps) หมุดราคา + วงรวมหมุด
  components/tour-map.web.tsx # แผนที่บนเว็บ (Leaflet + OpenStreetMap) โหลดหลังหน้าเปิด
  lib/map-cluster.ts          # ชนิดข้อมูลแผนที่ + รวมหมุดใกล้กัน + พื้นที่ไทย/เอเชีย/ยุโรป
  data/tour-coords.ts         # พิกัดทัวร์ตัวอย่าง (ใช้ตอนยังไม่ได้รัน migration) + จุดหมายยอดนิยมให้เอเจนซีเลือก
  lib/waitlist.ts             # คิวรอที่นั่ง: เรียกฟังก์ชันในฐานข้อมูล + hook useMyWaitlist
  components/waitlist-list.tsx # รายการคิวรอในหน้าทริปของฉัน
  app/compare.tsx             # ตารางเปรียบเทียบทัวร์
  app/admin/promos.tsx        # โค้ดส่วนลดของเอเจนซี
  store/compare.ts            # รายการทัวร์ที่เลือกเปรียบเทียบ (สูงสุด 3)
  components/compare-bar.tsx  # แถบลอย "เปรียบเทียบ n/3"
  lib/promo-api.ts            # โค้ดส่วนลด: สร้าง/ปิด/สถิติ/ตรวจโค้ด
  lib/ticket-info.ts          # ตั๋ว: จุดนัดพบ/ไกด์, อากาศ (Open-Meteo), ลิงก์ลง Google Calendar
  lib/chat.ts                 # แชทลูกค้า ↔ เอเจนซี (อ่านตาราง, RPC, Realtime)
  lib/travellers.ts           # ผู้เดินทางรายคน: ตรวจฟอร์ม, บันทึก, ส่งออกรายชื่อ CSV
  lib/addons.ts               # บริการเสริม: รายการต่อทัวร์, คิดยอด, ของที่ซื้อในการจอง
  lib/referral.ts             # แนะนำเพื่อน: โค้ด, ใส่โค้ด, เครดิตคงเหลือ, สูตรเพดานเครดิต
  lib/membership.ts           # ระดับสมาชิก: ข้อมูลระดับ, สีประจำระดับ, ความคืบหน้า, ประมาณเครดิตคืน
  lib/gift.ts                 # บัตรของขวัญ: ซื้อ/จ่าย/รับ, ลายบัตร, แยกเครดิตโปรโมชัน/บัตร
  lib/review-photos.ts        # รูปรีวิว: อัปโหลด/ลบ, URL จาก path
  app/chats.tsx               # รายการห้องแชทของลูกค้า
  app/admin/inbox.tsx         # ข้อความลูกค้า (หลังบ้านเอเจนซี)
  app/invite.tsx              # แนะนำเพื่อน: โค้ด แชร์ ใส่โค้ด ประวัติเครดิต
  app/membership.tsx          # ระดับสมาชิกและประวัติเครดิตคืน
  app/gifts/index.tsx         # บัตรของขวัญ: รับบัตรด้วยโค้ด + บัตรที่ซื้อ/ได้รับ
  app/gifts/new.tsx           # ซื้อบัตรของขวัญ (มูลค่า ลาย ข้อความ)
  app/gifts/[id].tsx          # ชำระ (จำลอง) แชร์ หรือยกเลิกบัตร
  app/travellers/[id].tsx     # แก้รายชื่อผู้เดินทางของการจอง
  components/icon.tsx         # ไอคอน SVG ทั้งแอป (`IconName`)
  components/primary-button.tsx # ปุ่มหลัก variant primary (แดง ค่าเริ่มต้น) / marigold / ink / muted
  components/home-hero.tsx   # ส่วนบนของหน้าแรก: รูป ชื่อที่ ราคา ปุ่มเลือกหมวด
  components/home-cards.tsx  # การ์ดของหน้าแรก: ทริปใกล้ออก / ดีล / ทริปถัดไป
  components/corner.tsx      # มุมเว้าเชื่อมป้ายกับพื้นข้าง ๆ
  components/step-bar.tsx     # แถบขั้นตอนจอง กรอกข้อมูล → ชำระเงิน → รับตั๋ว
  components/app-tabs.tsx     # แถบเมนูล่าง 4 ปุ่ม + useTabBarSpace()
  components/tour-list-item.tsx # แถวผลค้นหา (หัวใจ + ช่องติ๊ก "เทียบ")
  components/tour-hero-card.tsx # การ์ดทัวร์ใหญ่ (หน้าเอเจนซี)
  components/scene.tsx        # รูปทัวร์ + ภาพวิว SVG ระหว่างโหลด
  components/chat-list.tsx    # รายการห้องแชท (ใช้ทั้งลูกค้าและเอเจนซี)
  components/traveller-form.tsx # ฟอร์มผู้เดินทางรายคน
  components/addons-editor.tsx # หลังบ้าน: บริการเสริมของทัวร์
  components/tier-card.tsx    # การ์ดระดับสมาชิก
  components/gift-card.tsx    # หน้าตาบัตรของขวัญ
  components/animated-icon.tsx # splash ตอนเปิดแอป (มีไฟล์ .web แยก)
  hooks/use-travellers.ts, use-booking-addons.ts, use-membership.ts, use-unread-chats.ts # โหลดข้อมูลใหม่ทุกครั้งที่กลับมาที่หน้า
  components/review-photos.tsx # แถวรูปย่อ + โปรแกรมดูรูปเต็มจอ
  app/passport.tsx            # พาสปอร์ตนักเดินทาง: การ์ดแสตมป์ แผนที่ที่เคยไป เหรียญ ปุ่มแชร์
  components/passport-stamp.tsx # แสตมป์วงกลม 1 ดวง
  lib/passport.ts             # แสตมป์ สถิติ และเหรียญ คำนวณจากการจองที่เช็กอินแล้ว
  lib/ticket-cache.ts         # ตั๋วออฟไลน์: เก็บตั๋วที่ชำระแล้วใน AsyncStorage
  components/offline-banner.tsx # แถบ "เชื่อมต่อไม่ได้" ในตั๋ว ทริปของฉัน และพาสปอร์ต
  lib/share-image.ts          # จับภาพ View แล้วแชร์เป็น PNG (มือถือ) / share-image.web.ts แชร์เป็นข้อความหรือคัดลอก (เว็บ)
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
| `20261212050000_payments_payouts_reviews.sql` | ให้ anon เรียก `is_admin()` ได้, คอลัมน์ `bookings.payment_due_at/paid_at/payment_method/payout_id`, ตาราง `payments`, `payouts` และ `reviews`, ฟังก์ชัน `mock_pay_booking`, `release_expired_bookings`, `admin_create_payout`, `admin_mark_payout_paid`, `submit_review`, และ `create_booking`/`admin_set_booking_status` เวอร์ชันใหม่ |
| `20261213000000_tickets_deals.sql` | `bookings.ticket_token/checked_in_at/checked_in_by/discount_pct/original_total`, `tour_departures.deal_pct/deal_until`, ฟังก์ชัน `bkk_today`, `agency_check_in`, `agency_undo_check_in`, `agency_set_deal` และ `create_booking` ที่หักดีล |
| `20261213010000_refunds_agency_tools.sql` | pg_cron `release-expired-bookings` ทุก 5 นาที, `agencies.cancel_policy`, `bookings.refund_amount/refund_pct/refunded_at/cancelled_by`, `payments.kind`, ฟังก์ชัน `refund_pct`, `cancel_paid_booking`, `admin_set_booking_status` (ยกเลิกที่จ่ายแล้ว = คืนเต็ม) และ `admin_create_payout` (รวมส่วนที่ไม่คืน), `is_agency_owner` + แก้ข้อมูลเอเจนซีได้เฉพาะเจ้าของ, ตาราง `agency_invites` + `agency_create_invite/agency_revoke_invite/accept_agency_invite/agency_list_members/agency_remove_member`, `agency_public_profile` (เปิดเลขใบอนุญาต), bucket `tour-images` + policy |
| `20261213020000_reviews_sales_notifications.sql` | `reviews.reply/replied_at/replied_by/hidden/hidden_reason` + policy ซ่อนรีวิว, `refresh_tour_rating` (ไม่นับรีวิวที่ซ่อน), `submit_review` ใหม่, ตาราง `review_reports` + `report_review`, `agency_reply_review`, `admin_moderate_review`; `sales_report`; ตาราง `app_settings`, `notifications`, `push_tokens` + `register_push_token/unregister_push_token/mark_notifications_read/claim_notifications`, trigger `bookings_notify`, pg_net `dispatch_notifications`, pg_cron `trip-reminders` (09:00 ไทย) และ `dispatch-notifications` (ทุกนาที) |
| `20261213030000_agency_logo_gallery_owner.sql` | `agencies.logo_url` + bucket `agency-logos` (2 MB, เขียนได้เฉพาะเจ้าของผ่าน `can_edit_agency_files`) + `agency_set_logo`, `agency_public_profile` มีโลโก้, `tours.gallery text[]` (สูงสุด 8, ไฟล์ใน `tour-images/<tour_id>/`), `agency_transfer_ownership` (เจ้าของ ↔ พนักงาน + แจ้งเตือน ต้องรันหลังไฟล์ 0200 เพราะใช้ `notify`) |
| `20261215000000_tour_coords.sql` | `tours.lat` / `tours.lng` (+ check ช่วงค่า) และเติมพิกัดทัวร์ตัวอย่าง 42 ทัวร์ (ไม่ทับค่าที่ตั้งไว้แล้ว) รันซ้ำได้ |
| `20261215010000_waitlist_price_alerts.sql` | คิวรอที่นั่ง: ตาราง `waitlist`, `tour_departures.seats_held`, `join_waitlist` / `leave_waitlist` / `my_waitlist`, `process_waitlist` + trigger + cron `expire-waitlist-offers`, `create_booking` ใหม่ (ห้ามจองที่ที่กันไว้) และ trigger แจ้งเตือนราคาลดให้คนที่กดหัวใจ |
| `20261215020000_promo_codes.sql` | โค้ดส่วนลดของเอเจนซี: ตาราง `promo_codes` (RLS: เฉพาะสมาชิกเอเจนซี/ผู้ดูแล), `bookings.promo_*`, `check_promo`, `promo_usage`, `create_booking` ใหม่ (+ `p_promo`) |
| `20261216000000_ticket_details.sql` | หน้าตั๋ว: `tour_departures.meet_time/meet_point`, ตาราง `departure_guides` (ลูกค้าเห็นเฉพาะรอบที่ชำระแล้ว), RPC `agency_set_departure_info`, `bookings.adult_price/child_price` (trigger เติมตอนจอง) |
| `20261217000000_chat.sql` | แชท: ตาราง `conversations`, `messages`, RPC `start_conversation`, `send_message`, `mark_conversation_read`, เพิ่มเข้า Realtime |
| `20261218000000_booking_travellers.sql` | ข้อมูลผู้เดินทางรายคน: ตาราง `booking_travellers`, RPC `set_booking_travellers` |
| `20261219000000_tour_addons.sql` | บริการเสริม: ตาราง `tour_addons`, `booking_addons`, RPC `agency_save_addon`, `agency_delete_addon`, `create_booking` รับ `p_addons` |
| `20261220000000_referrals_credit.sql` | แนะนำเพื่อน: `referral_codes`, `referrals`, `wallet_entries`, `bookings.credit_used`, RPC `my_referral`, `apply_referral_code`, triggers ให้รางวัล/คืนเครดิต/ปรับยอดเงินจริง, `create_booking` รับ `p_use_credit` |
| `20261221000000_membership_tiers.sql` | ระดับสมาชิก: `membership_settings`, `membership_tier`, `my_membership` (ให้เครดิตคืนที่ค้าง), trigger ดึงเครดิตคืนเมื่อยกเลิก, เพิ่ม reason ใน `wallet_entries` |
| `20261222000000_gift_cards.sql` | บัตรของขวัญ: `gift_cards`, `gift_redeem_attempts`, `bookings.gift_used`, `wallet_entries.gift_card_id`, RPC `create_gift_card`, `mock_pay_gift_card`, `cancel_gift_card`, `redeem_gift_card`, `my_wallet`, แก้ `create_booking`/`bookings_credit_return`/`grant_tier_cashback` |
| `20261223000000_review_photos.sql` | รีวิวพร้อมรูป: `reviews.photos text[]` (≤5, เก็บ path), bucket `review-photos` (5 MB) + `can_upload_review_photo`, `submit_review` 4 พารามิเตอร์ (`p_photos`), เหตุผลรายงาน `bad_photo`, `admin_moderate_review` action `remove_photos` |

**สถานะฐานข้อมูล (ตรวจล่าสุด 2026-12-24):** รันครบทุกไฟล์ถึง `20261223000000_review_photos.sql` แล้ว
- หลังรันแต่ละไฟล์ ตรวจด้วย publishable key (แบบไม่ล็อกอิน) ว่าคอลัมน์/ตาราง/bucket ใหม่มีจริง และ RPC ที่ต้องล็อกอินปฏิเสธ anon ถูกต้อง ทุกไฟล์ผ่าน
- `create_booking` ปัจจุบันมีลายเซ็นเดียว 9 พารามิเตอร์ (พารามิเตอร์ท้ายมีค่าเริ่มต้น แอปเก่าที่ส่งน้อยกว่ายังเรียกได้) `submit_review` มี 4 พารามิเตอร์ (`p_photos` มีค่าเริ่มต้น)
- **ยังไม่เคยทดสอบด้วยบัญชีจริงที่ล็อกอิน** ทุกระบบตั้งแต่คืนเงิน เชิญพนักงาน อัปโหลดรูป/โลโก้ คิวรอ แชท ผู้เดินทาง บริการเสริม เครดิต ระดับสมาชิก บัตรของขวัญ และรูปรีวิว (ดูรายการทดสอบหัวข้อ 8)
- ยังไม่ได้ตั้งค่า Edge Function / Resend / `functions_url` / `eas init` (push และอีเมลจึงยังไม่ส่ง แต่แจ้งเตือนในแอปใช้ได้)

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

### โลโก้ แกลเลอรี และโอนสิทธิ์เจ้าของ
- โลโก้: เจ้าของอัปโหลดที่ ตั้งค่าเอเจนซี → `agency-logos/<agency_id>/...` แล้วเรียก `agency_set_logo` (ตรวจว่า URL อยู่ในโฟลเดอร์ของเอเจนซีนั้น) ลูกค้าเห็นบนแถบพาร์ทเนอร์ หน้าเอเจนซี และ "จัดโดย" ในหน้าทัวร์
- แกลเลอรี: `tours.gallery` ไม่รวมรูปหลัก `image_url` "ตั้งเป็นรูปหลัก" สลับรูปหลักเดิม (ถ้าเป็นไฟล์ที่อัปโหลด) ลงไปไว้ในแกลเลอรีแทน
- โอนสิทธิ์: เจ้าของกด "ให้เป็นเจ้าของ" ที่พนักงาน → พนักงานคนนั้นเป็นเจ้าของ ตัวเองเป็นพนักงาน (เอเจนซีมีเจ้าของคนเดียวเสมอ) ยังไม่มีให้ผู้ดูแลแพลตฟอร์มตั้งเจ้าของแทน (กรณีเจ้าของหายไป ให้แก้ `agency_members.role` ใน SQL)
- Metro: เพิ่ม/ลบไฟล์ใน `src/app/` ขณะเปิด dev server อาจทำให้หน้าเว็บ SSR ขึ้น "Requiring unknown module" ให้รีสตาร์ต `npx expo start -c`

### แผนที่ทัวร์
- หน้าค้นหามีปุ่ม "แผนที่" (`/explore?view=map`) ใช้ตัวกรองชุดเดิม หมุดแสดงราคาเริ่มต้น (ดีลไฟไหม้ = หมุดสีเหลือง + 🔥) หมุดใกล้กันรวมเป็นวงตัวเลข แตะแล้วซูมเข้า แตะหมุดแล้วมีการ์ดทัวร์ด้านล่าง ผลค้นหาเปลี่ยนแล้วซูมครอบทัวร์ที่เหลือ
- พิกัดอยู่ใน `tours.lat` / `tours.lng` (migration 20261215000000) ทัวร์ที่ไม่มีพิกัดไม่ขึ้นบนแผนที่ แต่ยังอยู่ในรายการ ถ้าฐานข้อมูลยังไม่มีคอลัมน์ (ติดตั้งใหม่ยังไม่รัน migration) แอปใช้พิกัดใน `src/data/tour-coords.ts` แทน
- เอเจนซีตั้งตำแหน่งในหน้าแก้ทัวร์ การ์ด "ตำแหน่งบนแผนที่": เลือกจุดหมายยอดนิยม (`PLACES`) หรือแตะบนแผนที่ แล้วกดบันทึก (บันทึกแยกจากปุ่มบันทึกทัวร์ เหมือนรูป)
- มือถือใช้ `react-native-maps` (Apple Maps บน iOS, Google Maps บน Android ใช้ได้ใน Expo Go) เว็บใช้ `tour-map.web.tsx` = Leaflet + แผ่นแผนที่ OpenStreetMap โหลดหลังหน้าเปิด (Leaflet ใช้ `window` จึงห้าม import ตอน server render) โหมดมืดบนเว็บกลับสีแผ่นแผนที่ด้วย CSS filter
- **ก่อนเปิดให้คนใช้จริง:** (1) แผ่นแผนที่ของ OpenStreetMap ห้ามใช้กับแอปที่คนใช้เยอะ ให้เปลี่ยน `TILE_URL` ใน `tour-map.web.tsx` เป็นผู้ให้บริการที่มีแพ็กเกจ เช่น MapTiler / Stadia (ต้องมี key) (2) build Android ต้องมี Google Maps API key: ใส่ใน config plugin `react-native-maps` (`androidGoogleMapsApiKey`) ผ่าน `app.config.js` อ่านจาก env ห้ามใส่ key ตรง ๆ ใน `app.json`
- Metro เตือน "Importing local resources in CSS is not supported" จาก `leaflet.css` (รูปไอคอนเริ่มต้นของ Leaflet ที่เราไม่ได้ใช้) ไม่กระทบการทำงาน

### คิวรอที่นั่ง + แจ้งเตือนราคาลด
- รอบที่เต็ม: หน้าจองแตะรอบนั้นได้ จะเห็นการ์ด "เข้าคิวรอที่นั่ง" (เลือกจำนวนคน → `join_waitlist`) อยู่ในคิวแล้วเห็นลำดับคิว แก้จำนวนคน หรือออกจากคิว (`leave_waitlist`) ได้ หน้า "ทริปของฉัน" มีรายการคิวรอ (`my_waitlist`)
- ที่นั่งว่างขึ้น (ยกเลิก / หมดเวลาชำระ / เอเจนซีเพิ่มที่นั่ง) → trigger `departures_waitlist` เรียก `process_waitlist`: เสนอที่ให้คนแรกในคิวที่จำนวนคนพอดีกับที่ว่าง กันที่ไว้ 30 นาที (`status = 'offered'`) แจ้งเตือนทั้ง push และอีเมล ลิงก์ไป `/book/<tour>?departure=<date>` หน้าจองแสดงแถบนับถอยหลัง
- ที่กันไว้: `tour_departures.seats_held` (แอปหักออกจากที่ว่าง) และ `create_booking` ไม่ให้คนอื่นจองที่ที่กันไว้ คนที่ได้ที่จองแล้ว คิวเปลี่ยนเป็น `booked` ถ้าจองน้อยกว่าที่กันไว้ ที่เหลือส่งต่อทันที
- cron `expire-waitlist-offers` (ทุกนาที) ส่งต่อที่ที่หมดเวลา และปิดคิวของรอบที่ผ่านไปแล้ว
- ราคาลด: trigger `departures_favorites_deal` (เปิดดีลไฟไหม้ใหม่ หรือเพิ่ม %) และ `tours_favorites_price` (ลดราคาปกติ) แจ้งทุกคนที่กดหัวใจทัวร์นั้น กันแจ้งถี่ด้วย `dedupe_key` ทัวร์ละ 1 ครั้งต่อวันต่อคนต่อประเภท ไม่แจ้งถ้ารอบนั้นเต็มหรือทัวร์ไม่เผยแพร่ หน้าทัวร์มีบรรทัดบอกว่ากดหัวใจแล้วจะได้แจ้งเตือน
- ยังไม่ได้ทดสอบกับฐานข้อมูลจริง: ลองด้วย 2 บัญชี (A จองจนเต็ม, B เข้าคิว, A ยกเลิก → B ต้องได้แจ้งเตือน และจองได้ ส่วนบัญชีอื่นจองที่นั้นไม่ได้)

### เปรียบเทียบทัวร์
- หน้าทัวร์มีปุ่ม "⇄ เปรียบเทียบ" (สูงสุด 3 ทัวร์ เก็บในหน่วยความจำ `src/store/compare.ts` ปิดแอปแล้วหาย) หน้าค้นหามีแถบลอย "เปรียบเทียบ n/3" ไปหน้า `/compare`
- ตารางเทียบ: ราคาเริ่มต้น (หลังดีล), ระยะเวลา, คะแนนรีวิว, ดีลไฟไหม้, รอบที่เปิดจอง/ที่ว่าง, นโยบายยกเลิก (ดึงจาก `agency_public_profile`), จองได้ต่อครั้ง, ที่เที่ยว, เอเจนซี, ไฮไลต์ ช่องที่ดีที่สุดมีป้าย "ถูกสุด / คะแนนสูงสุด / สั้นสุด" (ไม่ใช้สีอย่างเดียว)

### ตั๋วออฟไลน์
- `BookingsProvider` เก็บการจองที่ชำระแล้ว (ถึง 14 วันหลังวันเดินทาง) พร้อมข้อมูลทัวร์ จุดนัดพบ และไกด์ ไว้ใน AsyncStorage (`tourdee.tickets.v1`) โหลดจากเซิร์ฟเวอร์ไม่ได้ก็ใช้ชุดนี้แทน และลองใหม่ทุก 20 วินาที ไม่ต้องรัน migration
- **session หมดอายุตอนไม่มีเน็ต:** supabase-js คืน `session = null` ทั้งที่ยังไม่ได้ออกจากระบบ ให้ดู `useAuth().offline` ก่อนสรุปว่าผู้ใช้ออกจากระบบ (ไลบรารีลองต่ออายุอยู่ราว 30 วินาที ระหว่างนั้น `loading` เป็น true แต่ตั๋วแสดงแล้ว)
- ออกจากระบบหรือ session ใช้ไม่ได้จริง = ลบตั๋วในเครื่อง ไม่เก็บรายชื่อผู้เดินทาง (มีอายุและข้อมูลแพ้อาหาร) ข้อมูลไม่ได้เข้ารหัส เหมือน session ของ Supabase
- หน้าที่แสดงทัวร์ของการจองให้ใช้ `getTicketTour()` จาก `useBookings()` ไม่ใช่ `getTour()` เพราะตอนออฟไลน์ `useTours()` มีแค่ทัวร์ตัวอย่าง
- **เครื่องไกด์ยังต้องมีเน็ต** ตอนสแกนเช็กอิน (`agency_check_in`) ยังไม่มีเช็กอินออฟไลน์

### พาสปอร์ตนักเดินทาง
- `/passport` เข้าจากหน้าบัญชี และปุ่มในตั๋วที่เช็กอินแล้ว **ไม่มีตารางหรือ migration** คำนวณในแอปจาก `bookings` ที่ชำระแล้วและมี `checked_in_at` (`lib/passport.ts`) เอเจนซียกเลิกเช็กอิน = แสตมป์หาย
- 1 การจอง = 1 แสตมป์ สีและไอคอนตามหมวดทัวร์ เหรียญ 8 แบบ ไม่มีรางวัลเป็นเงิน ถ้าจะผูกเครดิตกับเหรียญต้องย้ายไปคำนวณที่ฐานข้อมูล
- ทัวร์ที่เลิกเผยแพร่: ลูกค้าอ่านข้อมูลทัวร์ไม่ได้ (RLS) จึงแสดงเป็น "ทริปที่ผ่านมา" ไม่นับหมวดและไม่ขึ้นแผนที่
- แชร์: มือถือจับภาพการ์ดด้วย `react-native-view-shot` + `expo-sharing` เว็บแชร์เป็นข้อความ (ถ้าจะแชร์รูปบนเว็บต้องเพิ่ม `html2canvas-pro`) การ์ดนี้ห้ามใส่ชื่อ อีเมล หรือเลขที่จอง

### รีวิวพร้อมรูป
- หน้าเขียนรีวิวแนบรูปได้ 5 รูป อัปโหลดทันทีที่เลือก (bucket `review-photos` ที่ `<user_id>/<booking_id>/<ไฟล์>`) อัปโหลดได้เฉพาะการจองของตัวเองที่ชำระแล้ว ถึงวันเดินทางแล้ว และยังไม่รีวิว แล้วค่อยส่ง path ไปกับ `submit_review` ซึ่งตรวจว่าไฟล์อยู่ในโฟลเดอร์ของการจองนั้นจริง
- `reviews.photos` เก็บ path ไม่ใช่ URL (ไม่ผูกกับโดเมน Supabase) แอปสร้าง URL ด้วย `reviewPhotoUrl()`
- หน้าทัวร์: แถว "รูปจากนักเดินทางจริง" แตะดูเต็มจอ, ตัวกรอง "มีรูป" (แสดงเมื่อมีทั้งรีวิวที่มีและไม่มีรูป) ใต้รีวิวแต่ละอันมีรูปย่อ
- รายงาน "รูปไม่เหมาะสม" (เลือกได้เฉพาะรีวิวที่มีรูป) ผู้ดูแลกด "เอารูปออก" = ล้าง `photos` แต่เก็บข้อความและคะแนน ไฟล์ยังค้างใน bucket ต้องลบเองที่ Dashboard → Storage (Supabase ไม่ให้ลบไฟล์ด้วย SQL)
- รูปที่อัปโหลดแล้วแต่ไม่ได้กดส่งรีวิว (ปิดหน้าไปก่อน) ค้างในโฟลเดอร์ของการจองนั้น ยังไม่มีงานลบอัตโนมัติ
- ยังไม่มี: เพิ่มรูปหลังส่งรีวิวแล้ว, ย่อรูปก่อนอัปโหลด (ตอนนี้ใช้ quality 0.7, จำกัด 5 MB ถ้าจะย่อขนาดต้องเพิ่ม `expo-image-manipulator`)
- แอปไม่พังถ้ายังไม่รัน migration: อ่านรีวิวลองคอลัมน์ `photos` ก่อน ไม่ได้ก็ใช้ชุดเดิม ส่งรีวิวไม่มีรูปไม่ส่ง `p_photos`

### บัตรของขวัญ
- ตาราง `gift_cards` (฿500-20,000 ลงท้าย 00, ลาย sea/mountain/city, ชื่อผู้รับ, ข้อความ) ผู้ซื้อเห็นบัตรของตัวเองรวมโค้ด ผู้รับเห็นบัตรที่รับแล้ว เขียนผ่าน RPC เท่านั้น
- `create_gift_card` (ค้างชำระได้ไม่เกิน 5 ใบ) → `mock_pay_gift_card` (จำลอง, สร้างโค้ด 12 ตัวไม่มี 0/O/1/I, อายุ 3 ปี) → ผู้รับ `redeem_gift_card(code)` → `wallet_entries` reason `gift_redeem` (unique ต่อบัตร) และแจ้งเตือนผู้ซื้อ `gift_redeemed`; `cancel_gift_card` ยกเลิกได้เฉพาะที่ยังไม่จ่าย
- กันเดาโค้ด: `redeem_gift_card` คืน `{ok:false,error}` แทน raise เพื่อบันทึก `gift_redeem_attempts` ได้ ผิดเกิน 10 ครั้ง/ชั่วโมง ล็อก
- **เครดิตในกระเป๋ามี 2 แบบ แยกด้วย reason**: บัตรของขวัญ (`gift_redeem/gift_spend/gift_refund`) ใช้ได้เต็มยอด, ที่เหลือคือโปรโมชัน ใช้ได้ไม่เกิน 20% `my_wallet()` คืน `{promo, gift, cap_pct}`
- `create_booking` (ลายเซ็นเดิม 9 พารามิเตอร์): ใช้โปรโมชันก่อนถึงเพดาน แล้วเติมด้วยบัตรของขวัญ `bookings.gift_used` = ส่วนบัตร, `credit_used` = รวม (trigger ยอดเงินจริงเดิมใช้ต่อได้) ยอดเงินจริงเป็น 0 ได้ หน้าชำระเงินจะเป็นปุ่ม "ยืนยันการจอง"
- ยกเลิก: คืนบัตรของขวัญก่อน แล้วค่อยเครดิตโปรโมชัน เครดิตคืนสมาชิกนับส่วนที่จ่ายด้วยบัตรของขวัญเป็นเงินจริง
- ยังไม่มี: คืนเงินค่าบัตรที่ยังไม่มีคนรับ (ต้องทำมือ), หน้าหลังบ้านดูยอดบัตรคงค้าง (หนี้สินแพลตฟอร์ม), ส่งบัตรทางอีเมล

### ระดับสมาชิก + เครดิตคืน
- 4 ระดับ: สมาชิก 1% → ซิลเวอร์ (2 ทริป หรือ ฿10,000) 2% → โกลด์ (5 ทริป หรือ ฿40,000) 3% → แพลทินัม (10 ทริป หรือ ฿100,000) 5% ตัวเลขอยู่ที่ `membership_settings()`
- นับจาก "ทริปที่เดินทางแล้ว" = การจองสถานะชำระแล้ว และวันเดินทางผ่านไปแล้ว (ไม่ต้องรอไกด์สแกน) ไม่มีลดระดับ
- สิทธิ์: เครดิตคืน % ของเงินที่จ่ายจริง (`total - credit_used`) เข้ากระเป๋า `wallet_entries` (reason `tier_cashback`) แพลตฟอร์มจ่ายเอง ไม่กระทบยอดโอนเอเจนซี ให้เฉพาะทริปที่เดินทางตั้งแต่ `cashback_from` (2026-12-17) ทริปเก่าไม่ได้ย้อนหลัง แต่นับระดับ
- ให้แบบ lazy: `my_membership()` เรียก `grant_tier_cashback` ก่อนคืนค่า (หน้าบัญชี, `/membership`, หน้าจอง) ไม่มี cron ระดับของแต่ละทริปคิดจากยอดสะสมถึงทริปนั้น กันซ้ำด้วย unique (booking_id, reason)
- การจองที่ได้เครดิตคืนแล้วถูกยกเลิกภายหลัง → trigger `bookings_cashback_reversal` หักคืน (`tier_cashback_reversal`) ยอดคงเหลืออาจติดลบได้ `create_booking` ถือว่าติดลบ = 0
- แอป: การ์ดระดับในหน้าบัญชี (`TierCard`), หน้า `/membership`, หน้าจองแสดง "ได้เครดิตคืน ~฿X หลังเดินทาง" ยังไม่ได้แสดงระดับลูกค้าให้เอเจนซีเห็น

### แนะนำเพื่อน + เครดิต
- ทุกคนมีโค้ดของตัวเอง (`referral_codes`, สร้างตอนเปิดหน้า `/invite` ครั้งแรกผ่าน `my_referral()`) เพื่อนใส่โค้ดผ่าน `apply_referral_code` ได้ครั้งเดียว และต้องยังไม่เคยจ่ายเงินจอง → ได้เครดิตต้อนรับทันที
- คนชวนได้รางวัลเมื่อเพื่อน **เช็กอินทริปแรก** (trigger `bookings_referral_reward` บน `checked_in_at`) ไม่ใช่ตอนจ่าย กันจองแล้วยกเลิกเพื่อปั๊มเครดิต แจ้งเตือน `referral_reward`
- ตัวเลขอยู่ที่ `referral_settings()` ในฐานข้อมูล: ต้อนรับ ฿200, รางวัล ฿200, ใช้ได้ไม่เกิน 20% ต่อการจอง, ชวนได้สูงสุด 100 คน/โค้ด (แอปอ่านค่าจากเซิร์ฟเวอร์ ยกเว้นข้อความเมนูในหน้าบัญชีที่เขียน ฿200 ไว้)
- กระเป๋าเครดิต = สมุดบัญชี `wallet_entries` (+ได้ / -ใช้) ยอดคงเหลือ = ผลรวม ไม่มีคอลัมน์ยอดแยก กันซ้ำด้วย unique index (ต่อการจองต่อเหตุผล, เครดิตต้อนรับครั้งเดียวต่อคน)
- ใช้เครดิต: `create_booking` พารามิเตอร์ที่ 9 `p_use_credit` (ลบเวอร์ชัน 8 แล้ว) ล็อกต่อผู้ใช้ด้วย advisory lock แล้วหักเครดิต เก็บใน `bookings.credit_used`
- **เครดิตเป็นช่องทางชำระที่แพลตฟอร์มออกให้**: `total`, ค่าคอมมิชชัน และยอดโอนให้เอเจนซี **ไม่เปลี่ยน** ลูกค้าจ่ายเงินจริง `total - credit_used` แพลตฟอร์มรับส่วนต่าง (ต่างจากโค้ดส่วนลดที่เอเจนซีออกเอง)
- ยกเลิก: trigger `bookings_credit_return` คืนเครดิตก่อน แล้วค่อยคืนเงิน (ยังไม่จ่าย = คืนเครดิตทั้งหมด, จ่ายแล้ว = คืนเครดิตไม่เกินยอดที่คืน) trigger `payments_cash_only` ปรับยอดในตาราง `payments` ให้เป็นเงินจริงเท่านั้น จึงไม่ต้องแก้ฟังก์ชันจ่าย/ยกเลิกเดิม
- กันโกงที่ยังไม่มี: คนเดียวสมัครหลายบัญชีชวนตัวเองได้ (จำกัดความเสียหายด้วยเพดาน 20% และต้องเดินทางจริง) ถ้าเปิดตลาดจริงควรผูกเบอร์โทร/ยืนยันตัวตน

### บริการเสริมตอนจอง
- ตาราง `tour_addons` (ต่อทัวร์ สูงสุด 10 รายการ, คิดต่อคนหรือต่อการจอง, เปิด/ปิดขายได้) ทุกคนอ่านรายการที่เปิดขายของทัวร์ที่เผยแพร่ได้ เขียนผ่าน `agency_save_addon` / `agency_delete_addon` (ผู้ดูแล หรือสมาชิกเอเจนซีที่อนุมัติแล้ว)
- `create_booking` มีพารามิเตอร์ที่ 8 `p_addons` = `[{id, qty}]` (ลบเวอร์ชัน 7 พารามิเตอร์แล้ว แอปเก่าที่ไม่ส่งยังจองได้) เซิร์ฟเวอร์คิดราคาเอง: ต่อคน qty 1..จำนวนผู้เดินทาง, ต่อการจอง qty = 1
- ราคาบริการเสริม **ไม่ร่วม** ดีลไฟไหม้และโค้ดส่วนลด (โค้ดคิดจากค่าทัวร์เท่านั้น) แต่รวมใน `total`, `original_total`, ค่าคอมมิชชัน และยอดคืนเงิน
- ที่ซื้อเก็บใน `booking_addons` (ชื่อและราคา ณ ตอนจอง แม้เอเจนซีแก้/ลบภายหลัง) แสดงในตั๋ว (รายละเอียดการจอง), หน้าการจองของรอบ (รวมจำนวนต่อรายการ) และคอลัมน์ท้ายไฟล์ CSV

### ข้อมูลผู้เดินทางรายคน
- ตาราง `booking_travellers` (ชื่อ, ผู้ใหญ่/เด็ก, อายุ, อาหาร/แพ้อาหาร) อ่านได้: เจ้าของการจอง, สมาชิกเอเจนซีของการจอง, ผู้ดูแลแพลตฟอร์ม เขียนผ่าน RPC `set_booking_travellers(booking, jsonb)` เท่านั้น (แทนที่ทั้งชุด, เจ้าของการจองเท่านั้น, แก้ได้ถึงวันเดินทางก่อนเช็กอิน)
- กติกา: จำนวนต้องเท่า adults + children เรียงผู้ใหญ่ก่อน ชื่อ 2-80 ตัว เด็กต้องมีอายุ 0-11 ปี ผู้ใหญ่ใส่อายุหรือไม่ก็ได้ (12-120) อาหารไม่เกิน 120 ตัว
- หน้าจอง: บันทึกรายชื่อหลัง `create_booking` สำเร็จ (ไม่ได้แก้ `create_booking`) ถ้าบันทึกไม่สำเร็จ ตั๋วจะมีการ์ดเตือนให้กรอก ผู้ใหญ่คนที่ 1 ว่าง = ใช้ชื่อผู้ติดต่อ
- ตั๋ว: การ์ดเตือน "กรอกชื่อผู้เดินทาง" ถ้ายังไม่ครบ, รายชื่ออยู่ใน "รายละเอียดการจอง" แก้ที่ `/travellers/[id]`
- หลังบ้าน: หน้า การจอง ที่เปิดจากรอบเดินทาง (มี tour + departure) แสดงชื่อในแต่ละการจอง และการ์ด "รายชื่อผู้เดินทาง" ดาวน์โหลด CSV บนเว็บ (มี BOM ให้ Excel อ่านไทยได้, กันสูตร Excel) บนมือถือแชร์เป็นข้อความ

### แชทลูกค้า ↔ เอเจนซี
- 1 ห้องต่อ (ลูกค้า, เอเจนซี) ตาราง `conversations` + `messages` อ่านได้เฉพาะลูกค้าเจ้าของห้องและสมาชิกเอเจนซีนั้น **ผู้ดูแลแพลตฟอร์มไม่เห็นข้อความ** (ตั้งใจเพื่อความเป็นส่วนตัว)
- เขียนผ่าน RPC เท่านั้น: `start_conversation(agency, tour)` (เอเจนซีต้องอนุมัติแล้ว และทักเอเจนซีตัวเองไม่ได้), `send_message` (1–1000 ตัวอักษร, ไม่เกิน 20 ข้อความ/นาที), `mark_conversation_read`
- เอเจนซีเห็นชื่อลูกค้าจากชื่อผู้ติดต่อในการจองล่าสุดกับเอเจนซีนั้น (ไม่มีก็ "ลูกค้า") ไม่เปิดเผยอีเมล
- แจ้งเตือน `chat_message` ส่งเฉพาะข้อความแรกที่อีกฝั่งยังไม่อ่าน (ไม่รัวทุกข้อความ) เปิดห้อง = แจ้งเตือนของห้องนั้นอ่านแล้ว
- ข้อความใหม่/อ่านแล้ว ส่งถึงจอด้วย Supabase Realtime (migration เพิ่มตารางเข้า publication `supabase_realtime`) และหน้าแชทดึงซ้ำทุก 15 วินาทีเผื่อ Realtime ใช้ไม่ได้
- ทางเข้า: หน้าทัวร์ปุ่ม "ถามเอเจนซี", ตั๋วปุ่ม "ถามเอเจนซี", บัญชี → แชทกับเอเจนซี (`/chats`), หลังบ้าน → ข้อความลูกค้า (`/admin/inbox`) ห้องแชทคือ `/chat/[id]` (`/chat/new?agency=&tour=` = เปิดห้อง)
- ข้อความแนะนำ/ตอบเร็วอยู่ใน `lib/chat.ts` (`CUSTOMER_STARTERS`, `AGENCY_QUICK_REPLIES`)

### หน้าตั๋วเดินทาง
- QR อยู่ในจอแรก, หัวตั๋วมีป้ายสถานะ (นับถอยหลัง/วันนี้/เช็กอินแล้ว), รายละเอียดการจอง (ยอดเงิน นโยบายยกเลิก ปุ่มยกเลิก) พับเก็บ
- หลังบ้าน → แก้ทัวร์ → รอบเดินทาง → "นัดพบ/ไกด์": เวลานัด จุดนัดพบ ชื่อ/เบอร์ไกด์ ต่อรอบ
- การ์ดอากาศ (Open-Meteo ฟรี ส่งแค่พิกัดทัวร์) แสดง 7 วันก่อนเดินทาง, การ์ดไกด์มีปุ่มโทร
- "ลงปฏิทิน" ใช้ลิงก์ Google Calendar เพราะ `expo-calendar` ไม่รองรับ Expo Go
- แยกยอด "ผู้ใหญ่ × ราคา" เฉพาะการจองหลัง migration 20261216000000 (การจองเก่าไม่มีราคาต่อคน)

### โค้ดส่วนลดของเอเจนซี
- หลังบ้าน → "โค้ดส่วนลด" (`/admin/promos`): เอเจนซีสร้างโค้ด (A-Z 0-9 ยาว 3-20) ลด % (1-50) หรือเป็นบาท ตั้งยอดขั้นต่ำ จำนวนครั้งทั้งหมด ครั้งต่อคน อายุโค้ด และเลือกเฉพาะบางทัวร์ได้ ปิด/เปิด/ต่ออายุได้ แต่แก้ตัวโค้ด/มูลค่าไม่ได้ (grant แค่บางคอลัมน์) ผู้ดูแลแพลตฟอร์มเห็นทุกโค้ด (อ่านอย่างเดียว) พร้อมสถิติ (`promo_usage`)
- ลูกค้ากรอกโค้ดในหน้าจอง → `check_promo` แสดงส่วนลดก่อนจอง → `create_booking(..., p_promo)` คิดส่วนลดจริงที่เซิร์ฟเวอร์ เก็บใน `bookings.promo_id / promo_code / promo_discount` (`total` = ยอดหลังหักโค้ดแล้ว)
- กติกา: ส่วนลดไม่เกินครึ่งของยอด, ใช้ร่วมกับดีลไฟไหม้ไม่ได้, นับการใช้จากการจองที่ยังไม่ยกเลิก (ยกเลิก/หมดเวลาชำระ = คืนสิทธิ์), **เอเจนซีเป็นคนออกส่วนลด ค่าคอมมิชชันคิดจากยอดหลังหักส่วนลด**
- ลูกค้าอ่านตาราง `promo_codes` ไม่ได้ (โค้ดเป็นความลับ) ข้อควรระวัง: `check_promo` ยังไม่จำกัดจำนวนครั้งที่ลองเดาโค้ด ถ้ามีปัญหาให้เพิ่ม rate limit
- `create_booking` ถูกลบเวอร์ชัน 6 พารามิเตอร์แล้วสร้างใหม่ 7 พารามิเตอร์ (`p_promo default null`) แอปส่ง `p_promo` เฉพาะตอนมีโค้ด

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
- **สีและตัวอักษร:** แต่ละหมวดทัวร์มีสีพื้นของตัวเอง ใช้ `categoryTint(C, category)` สีแดง `C.action` ใช้กับปุ่มหลักเท่านั้น สีเหลือง `C.marigold` เป็นสีเน้นรอง รอยบากแบบตั๋วใช้กับทริปที่จองแล้วเท่านั้น หัวข้อและปุ่มใช้ Anuphan เนื้อหาใช้ IBM Plex Sans Thai Looped (เรียกผ่าน `Font`)
- **หน้าลูกค้า (ดีไซน์ใช้งานง่าย):** หนึ่งหน้า = ปุ่มหลักเดียว อยู่ในแถบล่างจอแบบเต็มความกว้าง ใช้ `PrimaryButton variant="primary"` (แดง ทั้งโหมดสว่างและมืด) ขั้นตอนจองใช้ `StepBar` จาก `components/step-bar.tsx` (กรอกข้อมูล → ชำระเงิน → รับตั๋ว) แถบเมนูล่าง (`components/app-tabs.tsx`) มี 4 ปุ่ม และมีชื่อกำกับทุกปุ่ม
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
- **Git:** repo อยู่ที่ GitHub `xzylele/tour` branch หลัก `main` (มีแค่ commit แรก) งานทั้งหมดหลังจากนั้นอยู่ใน branch `feature/rewards-chat-redesign` ยังไม่ได้เปิด PR เข้า `main` เครื่องนี้ไม่มี GitHub CLI (`gh`) ต้องเปิด PR ในเว็บ
- ห้าม commit `.env.local` (อยู่ใน gitignore แล้ว) และอย่าใส่ URL/ref โปรเจกต์ Supabase จริงในไฟล์ที่ commit ใช้ `<project-ref>` แทน

## 8. งานที่ยังไม่ได้ทำ (เรียงตามความสำคัญ)

1. **เปลี่ยน mockup เป็น payment gateway จริง** เช่น Omise (PromptPay และบัตร): สร้าง charge ใน Supabase Edge Function แล้วให้ webhook อัปเดต `bookings`/`payments` ด้วย service role ใช้หน้า `pay/[id].tsx` เดิม เปลี่ยนแค่ `payBooking()` ห้ามเก็บเลขบัตรเอง
2. **ฝั่งลูกค้า:** ค้นหาฝั่งเซิร์ฟเวอร์ (ตอนนี้กรองในเครื่องจากทัวร์ทั้งหมด ถ้าทัวร์เกินหลักร้อยควรย้ายไป Postgres full-text search)
3. **หลังบ้านเอเจนซี:** ผู้ดูแลแพลตฟอร์มตั้งเจ้าของเอเจนซีแทนได้ (กรณีเจ้าของออก), ครอปรูปแกลเลอรี
4. **แจ้งเตือน:** รัน migration 20261213020000 + ตั้งค่า Edge Function / Resend / `functions_url` / `eas init` (ดูหัวข้อแจ้งเตือน) แล้วทดสอบบนเครื่องจริง; ต่อไปอาจเพิ่มตั้งค่าปิดแจ้งเตือนรายประเภท
5. **ทดสอบหน้าตั๋วกับข้อมูลจริง** หลังรัน migration 20261216000000: ตั้งนัดพบ/ไกด์ในหลังบ้าน แล้วเปิดตั๋วที่ชำระแล้ว
6. **ทดสอบแชทกับ 2 บัญชีจริง** หลังรัน migration 20261217000000: ลูกค้ากด "ถามเอเจนซี" → เอเจนซีตอบใน หลังบ้าน → ข้อความลูกค้า (เช็กว่าข้อความขึ้นทันทีและมีแจ้งเตือน); ต่อไปอาจเพิ่มส่งรูป ปุ่มรายงาน/บล็อก และให้ผู้ดูแลเปิดดูห้องที่ถูกรายงาน
7. **ทดสอบข้อมูลผู้เดินทาง** หลังรัน migration 20261218000000: จองใหม่โดยกรอกผู้เดินทาง → เปิดตั๋วดูรายชื่อ → หลังบ้านเปิดการจองของรอบนั้นแล้วกด "ดาวน์โหลด CSV"; ต่อไปอาจให้แชร์เป็นไฟล์บนมือถือ (ต้องเพิ่ม expo-file-system + expo-sharing) และแสดงชื่อผู้เดินทางตอนสแกนเช็กอิน
8. **ทดสอบบริการเสริม** หลังรัน migration 20261219000000: หลังบ้าน → แก้ทัวร์ → การ์ด "บริการเสริม" เพิ่มรายการ → จองทัวร์นั้นแล้วติ๊กเลือก → เช็กยอดในหน้าชำระเงิน/ตั๋ว และหน้าการจองของรอบ
9. **ทดสอบแนะนำเพื่อน** หลังรัน migration 20261220000000 (ต้องใช้ 2 บัญชี, บัญชี B ต้องยังไม่เคยจ่ายเงินจอง): A เปิด บัญชี → แนะนำเพื่อน คัดโค้ด → B ใส่โค้ด ได้ ฿200 → B จองโดยติ๊ก "ใช้เครดิต" เช็กยอดหน้าชำระเงิน → สแกนเช็กอินตั๋วของ B → A ได้ ฿200 ลองยกเลิกการจองที่ใช้เครดิตแล้วดูว่าเครดิตกลับมา
10. **ทดสอบระดับสมาชิก** หลังรัน migration 20261221000000: เปิดหน้าบัญชีต้องเห็นการ์ดระดับ → กดเข้า `/membership` → ถ้ามีการจองชำระแล้วที่วันเดินทางผ่านไปแล้ว (ตั้งแต่ 2026-12-17) ต้องได้เครดิตคืนและมีแถบเขียว "ได้รับเครดิตคืน"
11. **ทดสอบบัตรของขวัญ** หลังรัน migration 20261222000000: A บัญชี → บัตรของขวัญ → ส่งบัตร ฿1,000 → ชำระ (จำลอง) → แชร์โค้ด → B ใส่โค้ด → B จองทัวร์ ติ๊กใช้เครดิต ยอดควรลดได้เกิน 20% → ยกเลิกการจองแล้วเครดิตบัตรต้องกลับมา
12. **ทดสอบรีวิวพร้อมรูป** หลังรัน migration 20261223000000: เปิดการจองที่เดินทางแล้ว → รีวิวทริปนี้ → เพิ่มรูป 2 รูป ลบ 1 รูป → ส่ง → หน้าทัวร์ต้องเห็นแถวรูปและตัวกรอง "มีรูป" → บัญชีอื่นรายงาน "รูปไม่เหมาะสม" → ผู้ดูแลกด "เอารูปออก"
13. **ทดสอบพาสปอร์ตบนมือถือจริง** (ลองแล้วเฉพาะเว็บด้วยข้อมูลตัวอย่าง): เช็กอินตั๋ว → ตั๋วมีปุ่ม "ได้แสตมป์แล้ว" → เปิดพาสปอร์ต → กด "แชร์พาสปอร์ต" ต้องได้รูปการ์ด ทั้ง iOS และ Android (ถ้าใช้ development build ต้อง build ใหม่ เพราะเพิ่ม native module)
14. **ทดสอบตั๋วออฟไลน์บนมือถือจริง** (ลองแล้วบนเว็บกับเซิร์ฟเวอร์จำลอง): เปิดแอปตอนมีเน็ต → ปิดแอป เปิดโหมดเครื่องบิน → เปิดตั๋ว ต้องเห็น QR จุดนัดพบ เบอร์ไกด์ ลองซ้ำหลังปิดแอปเกิน 1 ชั่วโมง → ปิดโหมดเครื่องบิน แถบเตือนต้องหายเอง
15. **ทดสอบให้ครบทั้งรอบบน Supabase จริง** (ยังไม่เคยทดสอบ): สมัครเอเจนซี → อนุมัติ → เพิ่มทัวร์และรอบ → ลูกค้าจอง → ชำระ (จำลอง) → ตรวจคอมมิชชัน → หลังวันเดินทาง: รีวิว และสร้างรอบโอน → บันทึกว่าโอนแล้ว

## 9. ก่อนส่งงานทุกครั้ง

- [ ] `npx tsc --noEmit` ผ่าน
- [ ] `npx expo lint` ผ่าน
- [ ] ลองในเบราว์เซอร์ที่ `http://localhost:8081` ขนาดมือถือ (390×844) ทั้งโหมดสว่างและมืด
- [ ] ถ้าแก้ฐานข้อมูล ให้เพิ่มไฟล์ migration ใหม่ (ไม่แก้ไฟล์เดิมที่รันไปแล้ว) และบอกเจ้าของโปรเจกต์ว่าต้องรันไฟล์ไหน
- [ ] ไม่ใส่ secret key ในโค้ด และไม่ส่งอีเมลหรือข้อความจริงระหว่างทดสอบ
- [ ] อัปเดตไฟล์นี้ (หัวข้อ 4, 5 และ 8) ถ้าโครงสร้างหรือสถานะเปลี่ยน และอัปเดต `README.md` ถ้าเพิ่มฟีเจอร์ที่ผู้ใช้เห็น
