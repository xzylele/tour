-- TourDee: สิทธิ์ผู้ดูแล (หลังบ้าน)
-- ต้องรันหลัง 20261212010000_tours_seats.sql
-- วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์นี้ → Run
--
-- ตั้งผู้ดูแลคนแรก (แก้อีเมลเป็นของคุณ แล้วรันแยกอีกครั้ง หลังสมัครสมาชิกในแอปแล้ว):
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'you@example.com'
--   on conflict do nothing;

-- ---------------------------------------------------------------
-- รายชื่อผู้ดูแล (เพิ่ม/ลบได้จาก SQL Editor หรือ Table Editor เท่านั้น)
-- ---------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.admins enable row level security;

-- แอปเช็กได้ว่าตัวเองเป็นผู้ดูแลหรือไม่ (เห็นแค่แถวของตัวเอง)
drop policy if exists "admins: read self" on public.admins;
create policy "admins: read self" on public.admins
  for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------
-- ทัวร์: ผู้ดูแลเห็นทุกทัวร์ (รวมที่ซ่อนไว้) และเพิ่ม/แก้/ลบได้
-- ---------------------------------------------------------------
drop policy if exists "tours: admin read all" on public.tours;
create policy "tours: admin read all" on public.tours
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "tours: admin insert" on public.tours;
create policy "tours: admin insert" on public.tours
  for insert to authenticated
  with check ((select public.is_admin()));

drop policy if exists "tours: admin update" on public.tours;
create policy "tours: admin update" on public.tours
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- ลบได้เฉพาะทัวร์ที่ยังไม่มีการจอง (มีการจองแล้วให้ซ่อนแทน)
drop policy if exists "tours: admin delete unbooked" on public.tours;
create policy "tours: admin delete unbooked" on public.tours
  for delete to authenticated
  using (
    (select public.is_admin())
    and not exists (select 1 from public.bookings b where b.tour_id = tours.id)
  );

-- ---------------------------------------------------------------
-- วันเดินทาง: เพิ่มได้, แก้ได้เฉพาะจำนวนที่นั่งทั้งหมด, ลบได้ถ้ายังไม่มีคนจอง
-- seats_booked เปลี่ยนผ่านฟังก์ชันจอง/ยกเลิกเท่านั้น
-- ---------------------------------------------------------------
drop policy if exists "departures: admin read all" on public.tour_departures;
create policy "departures: admin read all" on public.tour_departures
  for select to authenticated
  using ((select public.is_admin()));

drop policy if exists "departures: admin insert" on public.tour_departures;
create policy "departures: admin insert" on public.tour_departures
  for insert to authenticated
  with check ((select public.is_admin()) and seats_booked = 0);

drop policy if exists "departures: admin update" on public.tour_departures;
create policy "departures: admin update" on public.tour_departures
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

drop policy if exists "departures: admin delete empty" on public.tour_departures;
create policy "departures: admin delete empty" on public.tour_departures
  for delete to authenticated
  using ((select public.is_admin()) and seats_booked = 0);

-- ผู้ใช้ทั่วไปแก้ตารางนี้ไม่ได้อยู่แล้ว (ไม่มี policy) ส่วนผู้ดูแลแก้ได้เฉพาะ seats_total
revoke update on public.tour_departures from anon, authenticated;
grant update (seats_total) on public.tour_departures to authenticated;

-- ---------------------------------------------------------------
-- การจอง: ผู้ดูแลเห็นทุกการจอง และเปลี่ยนสถานะผ่านฟังก์ชันด้านล่าง
-- ---------------------------------------------------------------
drop policy if exists "bookings: admin read all" on public.bookings;
create policy "bookings: admin read all" on public.bookings
  for select to authenticated
  using ((select public.is_admin()));

-- pending → paid (ยืนยันรับเงินแล้ว)
-- pending / paid → cancelled (คืนที่นั่งให้อัตโนมัติ)
create or replace function public.admin_set_booking_status(booking_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old       text;
  v_tour_id   text;
  v_departure date;
  v_people    int;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  select status, tour_id, departure, adults + children
    into v_old, v_tour_id, v_departure, v_people
    from public.bookings
   where id = booking_id
   for update;
  if not found then
    raise exception 'booking_not_found';
  end if;

  if new_status = 'paid' and v_old = 'pending' then
    update public.bookings set status = 'paid' where id = booking_id;
  elsif new_status = 'cancelled' and v_old in ('pending', 'paid') then
    update public.bookings set status = 'cancelled' where id = booking_id;
    update public.tour_departures
       set seats_booked = greatest(seats_booked - v_people, 0)
     where tour_id = v_tour_id and departure = v_departure;
  else
    raise exception 'invalid_transition';
  end if;
end;
$$;

revoke all on function public.admin_set_booking_status(uuid, text) from public, anon;
grant execute on function public.admin_set_booking_status(uuid, text) to authenticated;
