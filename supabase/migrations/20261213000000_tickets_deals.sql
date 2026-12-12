-- TourDee: ตั๋ว QR + เช็กอินหน้างาน และดีลไฟไหม้ (ส่วนลดรายรอบเดินทาง)
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261212050000 (รันซ้ำได้)

-- ---------------------------------------------------------------
-- 1) ตั๋ว QR และเช็กอิน
-- QR เก็บ ticket_token ที่สุ่มยาว 32 ตัว (เดาไม่ได้) ส่วนเลขที่จอง (BK...) ใช้พิมพ์เช็กอินเองได้
-- เช็กอินได้เฉพาะ: ผู้ดูแลแพลตฟอร์ม หรือสมาชิกเอเจนซีเจ้าของทัวร์ + การจองชำระแล้ว + วันนี้คือวันเดินทาง (เวลาไทย)
-- ---------------------------------------------------------------
alter table public.bookings
  add column if not exists ticket_token  text,
  add column if not exists checked_in_at timestamptz,
  add column if not exists checked_in_by uuid references auth.users (id),
  add column if not exists discount_pct  smallint not null default 0,
  add column if not exists original_total int;

update public.bookings set ticket_token = replace(gen_random_uuid()::text, '-', '') where ticket_token is null;
alter table public.bookings alter column ticket_token set default replace(gen_random_uuid()::text, '-', '');
alter table public.bookings alter column ticket_token set not null;
create unique index if not exists bookings_ticket_token_key on public.bookings (ticket_token);

-- วันนี้ตามเวลาประเทศไทย
create or replace function public.bkk_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Bangkok')::date;
$$;
grant execute on function public.bkk_today() to anon, authenticated;

-- p_ticket = ข้อความจาก QR ("TOURDEE:<token>") หรือเลขที่จองที่พิมพ์เอง
-- p_commit = false: ดูข้อมูลอย่างเดียว, true: เช็กอินจริง
-- result: ready | checked_in | already | wrong_date | not_paid | cancelled | not_found
create or replace function public.agency_check_in(p_ticket text, p_commit boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_key    text := trim(coalesce(p_ticket, ''));
  v_b      public.bookings%rowtype;
  v_title  text;
  v_result text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if upper(v_key) like 'TOURDEE:%' then
    v_key := substr(v_key, 9);
  end if;
  if v_key = '' then
    return jsonb_build_object('result', 'not_found');
  end if;

  select * into v_b
    from public.bookings
   where ticket_token = lower(v_key) or code = upper(v_key)
   limit 1;

  -- ไม่ใช่การจองของเอเจนซีตัวเอง ตอบเหมือนหาไม่เจอ (ไม่บอกว่ามีอยู่)
  if not found
     or not (public.is_admin()
             or (public.is_agency_member(v_b.agency_id) and public.agency_is_approved(v_b.agency_id))) then
    return jsonb_build_object('result', 'not_found');
  end if;

  v_result := case
    when v_b.status = 'pending'          then 'not_paid'
    when v_b.status = 'cancelled'        then 'cancelled'
    when v_b.checked_in_at is not null   then 'already'
    when v_b.departure <> public.bkk_today() then 'wrong_date'
    else 'ready'
  end;

  if v_result = 'ready' and p_commit then
    update public.bookings
       set checked_in_at = now(), checked_in_by = v_uid
     where id = v_b.id and checked_in_at is null
    returning * into v_b;
    v_result := case when found then 'checked_in' else 'already' end;
    if v_result = 'already' then
      select * into v_b from public.bookings where id = v_b.id;
    end if;
  end if;

  select title into v_title from public.tours where id = v_b.tour_id;

  return jsonb_build_object(
    'result', v_result,
    'booking', jsonb_build_object(
      'id', v_b.id,
      'code', v_b.code,
      'tour_id', v_b.tour_id,
      'tour_title', v_title,
      'departure', v_b.departure,
      'adults', v_b.adults,
      'children', v_b.children,
      'contact_name', v_b.contact_name,
      'contact_phone', v_b.contact_phone,
      'checked_in_at', v_b.checked_in_at
    )
  );
end;
$$;
revoke all on function public.agency_check_in(text, boolean) from public, anon;
grant execute on function public.agency_check_in(text, boolean) to authenticated;

-- ยกเลิกการเช็กอิน (กดผิดคน)
create or replace function public.agency_undo_check_in(p_booking uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  update public.bookings
     set checked_in_at = null, checked_in_by = null
   where id = p_booking
     and checked_in_at is not null
     and (public.is_admin() or public.is_agency_member(agency_id));
  if not found then
    raise exception 'booking_not_found';
  end if;
end;
$$;
revoke all on function public.agency_undo_check_in(uuid) from public, anon;
grant execute on function public.agency_undo_check_in(uuid) to authenticated;

-- ---------------------------------------------------------------
-- 2) ดีลไฟไหม้: ส่วนลดเป็น % ต่อรอบเดินทาง (0 = ไม่มีดีล) สิ้นสุดตาม deal_until (null = จนกว่าจะปิดรับจอง)
-- ส่วนลดออกจากส่วนของเอเจนซี: คอมมิชชันคิดจากยอดหลังลด
-- ---------------------------------------------------------------
alter table public.tour_departures
  add column if not exists deal_pct   smallint not null default 0,
  add column if not exists deal_until timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tour_departures_deal_pct_check') then
    alter table public.tour_departures
      add constraint tour_departures_deal_pct_check check (deal_pct between 0 and 70);
  end if;
end;
$$;

-- ย้ำสิทธิ์เดิมจากไฟล์ 0200: ไคลเอนต์แก้ได้แค่จำนวนที่นั่ง (คอลัมน์ดีลใหม่จึงแก้ตรง ๆ ไม่ได้)
-- ดีลตั้งผ่าน agency_set_deal เท่านั้น ที่นั่งที่จองแล้วเปลี่ยนผ่านฟังก์ชันการจองเท่านั้น
revoke update on public.tour_departures from anon, authenticated;
grant update (seats_total) on public.tour_departures to authenticated;

create or replace function public.agency_set_deal(
  p_tour      text,
  p_departure date,
  p_pct       int,
  p_until     timestamptz default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid := public.tour_agency(p_tour);
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not (public.is_admin() or (public.is_agency_member(v_agency) and public.agency_is_approved(v_agency))) then
    raise exception 'not_admin';
  end if;
  if p_pct is null or p_pct < 0 or p_pct > 70 then
    raise exception 'invalid_deal';
  end if;
  if p_departure <= current_date then
    raise exception 'departure_closed';
  end if;
  if p_pct > 0 and p_until is not null and p_until <= now() then
    raise exception 'invalid_deal';
  end if;

  update public.tour_departures
     set deal_pct = p_pct,
         deal_until = case when p_pct = 0 then null else p_until end
   where tour_id = p_tour and departure = p_departure;
  if not found then
    raise exception 'departure_not_found';
  end if;
end;
$$;
revoke all on function public.agency_set_deal(text, date, int, timestamptz) from public, anon;
grant execute on function public.agency_set_deal(text, date, int, timestamptz) to authenticated;

-- create_booking เวอร์ชันใหม่: ใช้ราคาหลังหักดีล (ปัดเศษต่อคน ให้ตรงกับที่แอปแสดง)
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
  v_rate   numeric(4, 3);
  v_people int := coalesce(p_adults, 0) + coalesce(p_children, 0);
  v_pct    int;
  v_full   int;
  v_total  int;
  v_fee    int;
  v_row    public.bookings%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  perform public.release_expired_bookings();

  select * into v_tour from public.tours where id = p_tour_id and is_published;
  if not found or not public.agency_is_approved(v_tour.agency_id) then
    raise exception 'tour_not_found';
  end if;

  if coalesce(p_adults, 0) < 1 or coalesce(p_children, 0) < 0 or v_people > v_tour.max_per_booking then
    raise exception 'invalid_travellers';
  end if;

  if p_departure <= current_date then
    raise exception 'departure_closed';
  end if;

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

  v_pct := case
    when v_dep.deal_pct > 0 and (v_dep.deal_until is null or v_dep.deal_until > now()) then v_dep.deal_pct
    else 0
  end;

  select commission_rate into v_rate from public.agency_private where agency_id = v_tour.agency_id;
  v_rate  := coalesce(v_rate, 0);
  v_full  := p_adults * v_tour.price + coalesce(p_children, 0) * v_tour.child_price;
  v_total := p_adults * round(v_tour.price * (100 - v_pct) / 100.0)::int
           + coalesce(p_children, 0) * round(v_tour.child_price * (100 - v_pct) / 100.0)::int;
  v_fee   := round(v_total * v_rate);

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total,
     agency_id, commission_rate, commission, agency_payout, discount_pct, original_total)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone, v_total,
     v_tour.agency_id, v_rate, v_fee, v_total - v_fee, v_pct, v_full)
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.create_booking(text, date, int, int, text, text) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text) to authenticated;
