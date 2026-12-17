-- TourDee: ข้อมูลผู้เดินทางรายคน (ชื่อ อายุ อาหาร/แพ้อาหาร) ต่อการจอง
-- ลูกค้ากรอกตอนจองหรือในตั๋วภายหลัง (แก้ได้ถึงวันเดินทาง ก่อนเช็กอิน)
-- เอเจนซีเห็นเฉพาะการจองของเอเจนซีตัวเอง ใช้ทำรายชื่อทั้งรอบ (ประกัน จัดรถ อาหาร)

create table if not exists public.booking_travellers (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  seq        smallint not null check (seq between 1 and 50),
  kind       text not null check (kind in ('adult', 'child')),
  full_name  text not null check (char_length(full_name) between 2 and 80),
  age        smallint check (age between 0 and 120),
  dietary    text not null default '' check (char_length(dietary) <= 120),
  updated_at timestamptz not null default now(),
  primary key (booking_id, seq)
);

alter table public.booking_travellers enable row level security;

drop policy if exists "travellers: read" on public.booking_travellers;
create policy "travellers: read" on public.booking_travellers
  for select to authenticated
  using (exists (
    select 1 from public.bookings b
     where b.id = booking_id
       and (b.user_id = (select auth.uid())
            or public.is_agency_member(b.agency_id)
            or (select public.is_admin()))
  ));

revoke all on public.booking_travellers from anon, authenticated;
grant select on public.booking_travellers to authenticated;

-- บันทึกรายชื่อทั้งหมดของการจอง (แทนที่ของเดิม) เฉพาะเจ้าของการจอง
-- p_travellers = [{ "kind": "adult"|"child", "full_name": "...", "age": 30|null, "dietary": "..." }, ...]
-- ลำดับต้องเป็นผู้ใหญ่ก่อนแล้วตามด้วยเด็ก จำนวนตรงกับการจอง
create or replace function public.set_booking_travellers(p_booking uuid, p_travellers jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b     public.bookings;
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_n     int;
  v_i     int := 0;
  v_t     jsonb;
  v_kind  text;
  v_name  text;
  v_age   int;
  v_diet  text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into v_b from public.bookings where id = p_booking for update;
  if not found or v_b.user_id <> auth.uid() then raise exception 'booking_not_found'; end if;
  if v_b.status = 'cancelled' then raise exception 'booking_cancelled'; end if;
  if v_b.departure < v_today or v_b.checked_in_at is not null then raise exception 'travellers_locked'; end if;

  if p_travellers is null or jsonb_typeof(p_travellers) <> 'array' then raise exception 'invalid_travellers'; end if;
  v_n := jsonb_array_length(p_travellers);
  if v_n <> v_b.adults + v_b.children then raise exception 'traveller_count_mismatch'; end if;

  delete from public.booking_travellers where booking_id = p_booking;

  for v_t in select value from jsonb_array_elements(p_travellers) loop
    v_i := v_i + 1;
    v_kind := case when v_i <= v_b.adults then 'adult' else 'child' end;
    if coalesce(v_t ->> 'kind', '') <> v_kind then raise exception 'traveller_count_mismatch'; end if;

    v_name := btrim(regexp_replace(coalesce(v_t ->> 'full_name', ''), '\s+', ' ', 'g'));
    if char_length(v_name) < 2 or char_length(v_name) > 80 then raise exception 'invalid_traveller_name'; end if;

    if v_t ->> 'age' is null or v_t ->> 'age' = '' then
      v_age := null;
    elsif (v_t ->> 'age') ~ '^[0-9]{1,3}$' then
      v_age := (v_t ->> 'age')::int;
    else
      raise exception 'invalid_traveller_age';
    end if;
    if v_kind = 'child' and (v_age is null or v_age > 11) then raise exception 'invalid_child_age'; end if;
    if v_kind = 'adult' and v_age is not null and (v_age < 12 or v_age > 120) then raise exception 'invalid_adult_age'; end if;

    v_diet := btrim(coalesce(v_t ->> 'dietary', ''));
    if char_length(v_diet) > 120 then raise exception 'dietary_too_long'; end if;

    insert into public.booking_travellers (booking_id, seq, kind, full_name, age, dietary)
    values (p_booking, v_i, v_kind, v_name, v_age, v_diet);
  end loop;

  return v_n;
end;
$$;
revoke all on function public.set_booking_travellers(uuid, jsonb) from public, anon;
grant execute on function public.set_booking_travellers(uuid, jsonb) to authenticated;
