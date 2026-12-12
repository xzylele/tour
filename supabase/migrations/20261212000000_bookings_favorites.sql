-- TourDee: ตารางการจองและทัวร์ที่บันทึกไว้
-- วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์นี้ → Run

-- ---------------------------------------------------------------
-- การจอง
-- ---------------------------------------------------------------
create table if not exists public.bookings (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique
                default ('BK' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tour_id       text not null,
  departure     date not null,
  adults        int  not null check (adults >= 1),
  children      int  not null default 0 check (children >= 0),
  contact_name  text not null check (char_length(contact_name) between 2 and 80),
  contact_phone text not null check (contact_phone ~ '^[0-9]{9,10}$'),
  total         int  not null check (total >= 0),
  status        text not null default 'pending' check (status in ('pending', 'paid', 'cancelled')),
  created_at    timestamptz not null default now()
);

create index if not exists bookings_user_id_idx on public.bookings (user_id, created_at desc);

alter table public.bookings enable row level security;

-- ผู้ใช้เห็นเฉพาะการจองของตัวเอง
drop policy if exists "bookings: read own" on public.bookings;
create policy "bookings: read own" on public.bookings
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- สร้างการจองได้เฉพาะของตัวเอง และต้องเริ่มที่สถานะรอชำระเงินเท่านั้น
drop policy if exists "bookings: insert own pending" on public.bookings;
create policy "bookings: insert own pending" on public.bookings
  for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'pending');

-- ไม่มี policy update/delete: ผู้ใช้แก้ราคาหรือเปลี่ยนเป็น "ชำระแล้ว" เองไม่ได้
-- การยกเลิกทำผ่านฟังก์ชันนี้ ซึ่งยกเลิกได้เฉพาะการจองของตัวเองที่ยังไม่ชำระ
create or replace function public.cancel_booking(booking_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.bookings
     set status = 'cancelled'
   where id = booking_id
     and user_id = (select auth.uid())
     and status = 'pending';
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- ---------------------------------------------------------------
-- ทัวร์ที่บันทึกไว้ (กดหัวใจ)
-- ---------------------------------------------------------------
create table if not exists public.favorites (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tour_id    text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, tour_id)
);

alter table public.favorites enable row level security;

drop policy if exists "favorites: read own" on public.favorites;
create policy "favorites: read own" on public.favorites
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "favorites: insert own" on public.favorites;
create policy "favorites: insert own" on public.favorites
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "favorites: delete own" on public.favorites;
create policy "favorites: delete own" on public.favorites
  for delete to authenticated
  using ((select auth.uid()) = user_id);
