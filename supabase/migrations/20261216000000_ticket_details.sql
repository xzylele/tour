-- ข้อมูลเพิ่มเติมสำหรับหน้าตั๋วเดินทาง
-- 1) เวลานัดพบ + จุดนัดพบ ต่อรอบเดินทาง (ทุกคนเห็นได้ เหมือนข้อมูลรอบอื่น)
-- 2) ไกด์ประจำรอบ (ชื่อ + เบอร์) ตารางแยก: เห็นเฉพาะเอเจนซี ผู้ดูแล และลูกค้าที่จองรอบนั้นแล้ว
-- 3) ราคาต่อคน ณ ตอนจอง (หลังดีลไฟไหม้ ก่อนโค้ดส่วนลด) เก็บใน bookings ด้วย trigger
--    การจองเก่าก่อนไฟล์นี้ไม่มีข้อมูล (null) แอปจะไม่แยกยอดให้

-- ---------------------------------------------------------------
-- 1) จุดนัดพบ
-- ---------------------------------------------------------------
alter table public.tour_departures
  add column if not exists meet_time  time,
  add column if not exists meet_point text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tour_departures_meet_point_len') then
    alter table public.tour_departures
      add constraint tour_departures_meet_point_len check (meet_point is null or char_length(meet_point) <= 200);
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- 2) ไกด์ประจำรอบ
-- ---------------------------------------------------------------
create table if not exists public.departure_guides (
  tour_id     text not null,
  departure   date not null,
  guide_name  text not null check (char_length(guide_name) between 1 and 80),
  guide_phone text check (guide_phone is null or guide_phone ~ '^[0-9+\- ]{6,20}$'),
  updated_at  timestamptz not null default now(),
  primary key (tour_id, departure),
  foreign key (tour_id, departure) references public.tour_departures (tour_id, departure) on delete cascade
);
alter table public.departure_guides enable row level security;

drop policy if exists "guides: staff read" on public.departure_guides;
create policy "guides: staff read" on public.departure_guides
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_agency_member(public.tour_agency(tour_id))));

-- ลูกค้าเห็นไกด์เฉพาะรอบที่ตัวเองจองและชำระแล้ว
drop policy if exists "guides: traveller read" on public.departure_guides;
create policy "guides: traveller read" on public.departure_guides
  for select to authenticated
  using (
    exists (
      select 1 from public.bookings b
       where b.user_id = (select auth.uid())
         and b.tour_id = departure_guides.tour_id
         and b.departure = departure_guides.departure
         and b.status = 'paid'
    )
  );

revoke all on public.departure_guides from anon;
revoke insert, update, delete on public.departure_guides from authenticated;
grant select on public.departure_guides to authenticated;

-- ตั้งจุดนัดพบ + ไกด์ผ่านฟังก์ชันนี้เท่านั้น (คอลัมน์ของ tour_departures แก้ตรง ๆ ไม่ได้)
-- ส่งค่าว่าง = ลบค่านั้น
create or replace function public.agency_set_departure_info(
  p_tour        text,
  p_departure   date,
  p_meet_time   text,
  p_meet_point  text,
  p_guide_name  text,
  p_guide_phone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid := public.tour_agency(p_tour);
  v_time   time;
  v_point  text := nullif(trim(coalesce(p_meet_point, '')), '');
  v_name   text := nullif(trim(coalesce(p_guide_name, '')), '');
  v_phone  text := nullif(regexp_replace(coalesce(p_guide_phone, ''), '\s', '', 'g'), '');
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not (public.is_admin() or (public.is_agency_member(v_agency) and public.agency_is_approved(v_agency))) then
    raise exception 'not_admin';
  end if;

  if coalesce(trim(p_meet_time), '') <> '' then
    if trim(p_meet_time) !~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'invalid_meet_time';
    end if;
    v_time := trim(p_meet_time)::time;
  end if;
  if v_point is not null and char_length(v_point) > 200 then
    raise exception 'invalid_meet_point';
  end if;
  if v_phone is not null and v_phone !~ '^[0-9+\-]{6,20}$' then
    raise exception 'invalid_guide_phone';
  end if;
  if v_phone is not null and v_name is null then
    raise exception 'guide_name_required';
  end if;

  update public.tour_departures
     set meet_time = v_time, meet_point = v_point
   where tour_id = p_tour and departure = p_departure;
  if not found then
    raise exception 'departure_not_found';
  end if;

  if v_name is null then
    delete from public.departure_guides where tour_id = p_tour and departure = p_departure;
  else
    insert into public.departure_guides (tour_id, departure, guide_name, guide_phone, updated_at)
    values (p_tour, p_departure, left(v_name, 80), v_phone, now())
    on conflict (tour_id, departure) do update
      set guide_name = excluded.guide_name, guide_phone = excluded.guide_phone, updated_at = now();
  end if;
end;
$$;
revoke all on function public.agency_set_departure_info(text, date, text, text, text, text) from public, anon;
grant execute on function public.agency_set_departure_info(text, date, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------
-- 3) ราคาต่อคน ณ ตอนจอง
-- ---------------------------------------------------------------
alter table public.bookings
  add column if not exists adult_price int,
  add column if not exists child_price int;

-- คิดแบบเดียวกับ create_booking: ราคาทัวร์ตอนนี้ หักดีลไฟไหม้ (discount_pct) ปัดเป็นบาท
create or replace function public.bookings_fill_prices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tour public.tours%rowtype;
  v_pct  int := coalesce(new.discount_pct, 0);
begin
  select * into v_tour from public.tours where id = new.tour_id;
  if found then
    new.adult_price := round(v_tour.price * (100 - v_pct) / 100.0)::int;
    new.child_price := round(v_tour.child_price * (100 - v_pct) / 100.0)::int;
  end if;
  return new;
end;
$$;
revoke all on function public.bookings_fill_prices() from public, anon, authenticated;

drop trigger if exists bookings_fill_prices on public.bookings;
create trigger bookings_fill_prices
  before insert on public.bookings
  for each row execute function public.bookings_fill_prices();
