-- TourDee: ข้อมูลทัวร์ วันเดินทาง และการนับที่นั่ง
-- ต้องรันหลัง 20261212000000_bookings_favorites.sql
-- วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์นี้ → Run
-- จากนั้นรัน supabase/seed/tours.sql เพื่อใส่ทัวร์ตัวอย่าง

-- ---------------------------------------------------------------
-- ทัวร์
-- ---------------------------------------------------------------
create table if not exists public.tours (
  id              text primary key check (id ~ '^[a-z0-9-]+$'),
  title           text not null,
  location        text not null,
  place           text not null,
  category        text not null check (category in ('ทะเล', 'ภูเขา', 'เมือง', 'ต่างประเทศ')),
  scene           jsonb not null,           -- สีภาพวิว {sky, sun, far, mid, near}
  airport         jsonb not null,           -- {code, city}
  days            int  not null check (days >= 1),
  nights          int  not null check (nights >= 0),
  price           int  not null check (price >= 0),        -- ผู้ใหญ่ / ท่าน (บาท)
  child_price     int  not null check (child_price >= 0),  -- เด็ก / ท่าน (บาท)
  rating          numeric(2, 1) not null default 0,
  reviews         int  not null default 0,
  description     text not null,
  highlights      text[] not null default '{}',
  itinerary       jsonb not null default '[]', -- [{day, title, detail}]
  max_per_booking int  not null default 10 check (max_per_booking >= 1),
  sort_order      int  not null default 0,
  is_published    boolean not null default true,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- วันเดินทาง + ที่นั่ง
-- seats_booked ถูกเปลี่ยนโดยฟังก์ชัน create_booking / cancel_booking เท่านั้น
-- ---------------------------------------------------------------
create table if not exists public.tour_departures (
  tour_id      text not null references public.tours (id) on delete cascade,
  departure    date not null,
  seats_total  int  not null check (seats_total >= 0),
  seats_booked int  not null default 0 check (seats_booked >= 0),
  primary key (tour_id, departure),
  constraint seats_not_oversold check (seats_booked <= seats_total)
);

alter table public.tours enable row level security;
alter table public.tour_departures enable row level security;

-- ทุกคน (รวมคนที่ยังไม่ล็อกอิน) ดูทัวร์ที่เผยแพร่แล้วได้ แก้ไขได้จาก Dashboard เท่านั้น
drop policy if exists "tours: read published" on public.tours;
create policy "tours: read published" on public.tours
  for select to anon, authenticated
  using (is_published);

drop policy if exists "departures: read published" on public.tour_departures;
create policy "departures: read published" on public.tour_departures
  for select to anon, authenticated
  using (exists (select 1 from public.tours t where t.id = tour_id and t.is_published));

-- ---------------------------------------------------------------
-- การจอง: ต้องผ่านฟังก์ชัน create_booking เท่านั้น
-- (เซิร์ฟเวอร์คิดราคาเอง และกันจองเกินที่นั่ง)
-- ---------------------------------------------------------------
drop policy if exists "bookings: insert own pending" on public.bookings;

alter table public.bookings
  drop constraint if exists bookings_departure_fkey;
alter table public.bookings
  add constraint bookings_departure_fkey
  foreign key (tour_id, departure) references public.tour_departures (tour_id, departure)
  not valid;

create or replace function public.create_booking(
  p_tour_id       text,
  p_departure     date,
  p_adults        int,
  p_children      int,
  p_contact_name  text,
  p_contact_phone text
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_tour   public.tours%rowtype;
  v_dep    public.tour_departures%rowtype;
  v_people int  := coalesce(p_adults, 0) + coalesce(p_children, 0);
  v_row    public.bookings%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_tour from public.tours where id = p_tour_id and is_published;
  if not found then
    raise exception 'tour_not_found';
  end if;

  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0 or v_people > v_tour.max_per_booking then
    raise exception 'invalid_travellers';
  end if;

  if p_departure <= current_date then
    raise exception 'departure_closed';
  end if;

  -- ล็อกแถววันเดินทางนี้ไว้ กันสองคนจองที่นั่งสุดท้ายพร้อมกัน
  select * into v_dep
    from public.tour_departures
   where tour_id = p_tour_id and departure = p_departure
   for update;
  if not found then
    raise exception 'departure_not_found';
  end if;

  if v_dep.seats_total - v_dep.seats_booked < v_people then
    raise exception 'sold_out';
  end if;

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone,
     p_adults * v_tour.price + coalesce(p_children, 0) * v_tour.child_price)
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.create_booking(text, date, int, int, text, text) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text) to authenticated;

-- ยกเลิกแล้วคืนที่นั่ง (แทนที่ฟังก์ชันเดิมจากไฟล์แรก)
create or replace function public.cancel_booking(booking_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tour_id   text;
  v_departure date;
  v_people    int;
begin
  update public.bookings
     set status = 'cancelled'
   where id = booking_id
     and user_id = (select auth.uid())
     and status = 'pending'
  returning tour_id, departure, adults + children
       into v_tour_id, v_departure, v_people;

  if found then
    update public.tour_departures
       set seats_booked = greatest(seats_booked - v_people, 0)
     where tour_id = v_tour_id and departure = v_departure;
  end if;
end;
$$;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;
