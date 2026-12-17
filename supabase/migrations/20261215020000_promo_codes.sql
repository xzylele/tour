-- TourDee: โค้ดส่วนลดของเอเจนซี
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261215010000 (รันซ้ำได้)
--
-- กติกา:
--   เอเจนซีสร้างโค้ดเอง (เช่น SUMMER10) ลด % (1-50) หรือลดเป็นบาทต่อการจอง
--   ส่วนลดไม่เกินครึ่งของยอดจอง, ใช้ร่วมกับดีลไฟไหม้ไม่ได้
--   จำกัดได้: ยอดขั้นต่ำ, จำนวนครั้งทั้งหมด, ครั้งต่อคน, วันหมดอายุ, เฉพาะบางทัวร์
--   นับการใช้จากการจองที่ยังไม่ยกเลิก (pending/paid): ยกเลิกหรือหมดเวลาชำระ = คืนสิทธิ์
--   เอเจนซีเป็นคนออกส่วนลด: ค่าคอมมิชชันคิดจากยอดหลังหักส่วนลด
--   ราคาและส่วนลดคิดที่เซิร์ฟเวอร์ใน create_booking เท่านั้น

-- ---------------------------------------------------------------
-- 1) ตาราง
-- ---------------------------------------------------------------
create table if not exists public.promo_codes (
  id          uuid primary key default gen_random_uuid(),
  agency_id   uuid not null references public.agencies (id) on delete cascade,
  code        text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  kind        text not null check (kind in ('pct', 'amount')),
  value       int  not null check (value > 0),
  min_total   int  not null default 0 check (min_total >= 0),
  max_uses    int  check (max_uses is null or max_uses > 0),
  per_user    int  not null default 1 check (per_user between 1 and 20),
  -- null = ทุกทัวร์ของเอเจนซี
  tour_ids    text[],
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz,
  active      boolean not null default true,
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  constraint promo_pct_range check (kind <> 'pct' or value <= 50),
  constraint promo_amount_range check (kind <> 'amount' or value <= 100000)
);
create unique index if not exists promo_codes_code_key on public.promo_codes (code);
create index if not exists promo_codes_agency_idx on public.promo_codes (agency_id, created_at desc);

alter table public.promo_codes enable row level security;

-- ลูกค้าอ่านตารางนี้ไม่ได้ (โค้ดเป็นความลับของเอเจนซี) ตรวจโค้ดผ่าน check_promo เท่านั้น
drop policy if exists "promo_codes: agency read" on public.promo_codes;
create policy "promo_codes: agency read" on public.promo_codes
  for select to authenticated
  using ((select public.is_admin()) or public.is_agency_member(agency_id));

drop policy if exists "promo_codes: agency insert" on public.promo_codes;
create policy "promo_codes: agency insert" on public.promo_codes
  for insert to authenticated
  with check (
    (select public.is_admin())
    or (public.is_agency_member(agency_id) and public.agency_is_approved(agency_id))
  );

drop policy if exists "promo_codes: agency update" on public.promo_codes;
create policy "promo_codes: agency update" on public.promo_codes
  for update to authenticated
  using ((select public.is_admin()) or (public.is_agency_member(agency_id) and public.agency_is_approved(agency_id)))
  with check ((select public.is_admin()) or (public.is_agency_member(agency_id) and public.agency_is_approved(agency_id)));

-- ไม่ลบ (การจองอ้างถึง) ให้ปิดใช้งานแทน และแก้ได้เฉพาะเงื่อนไข ไม่ให้เปลี่ยนโค้ด/ชนิด/มูลค่า/เอเจนซี
revoke all on public.promo_codes from anon;
revoke update, delete on public.promo_codes from authenticated;
grant select, insert on public.promo_codes to authenticated;
grant update (active, ends_at, max_uses, per_user, min_total) on public.promo_codes to authenticated;

alter table public.bookings
  add column if not exists promo_id       uuid references public.promo_codes (id) on delete set null,
  add column if not exists promo_code     text,
  add column if not exists promo_discount int not null default 0;
create index if not exists bookings_promo_idx on public.bookings (promo_id) where promo_id is not null;

-- ---------------------------------------------------------------
-- 2) ตรวจโค้ด (ใช้ภายใน) + ส่วนลด
-- errors: promo_not_found, promo_expired, promo_not_with_deal, promo_min_total:<บาท>,
--         promo_used_up, promo_already_used
-- ---------------------------------------------------------------
create or replace function public.promo_validate(
  p_code text, p_uid uuid, p_tour_id text, p_agency uuid, p_subtotal int, p_deal_pct int
)
returns public.promo_codes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v      public.promo_codes%rowtype;
  v_used int;
begin
  select * into v from public.promo_codes where code = upper(trim(p_code)) for update;
  if not found or not v.active or v.agency_id <> p_agency or v.starts_at > now()
     or (v.tour_ids is not null and not (p_tour_id = any (v.tour_ids))) then
    raise exception 'promo_not_found';
  end if;
  if v.ends_at is not null and v.ends_at <= now() then
    raise exception 'promo_expired';
  end if;
  if coalesce(p_deal_pct, 0) > 0 then
    raise exception 'promo_not_with_deal';
  end if;
  if p_subtotal < v.min_total then
    raise exception 'promo_min_total:%', v.min_total;
  end if;
  if v.max_uses is not null then
    select count(*) into v_used from public.bookings
     where promo_id = v.id and status in ('pending', 'paid');
    if v_used >= v.max_uses then
      raise exception 'promo_used_up';
    end if;
  end if;
  select count(*) into v_used from public.bookings
   where promo_id = v.id and user_id = p_uid and status in ('pending', 'paid');
  if v_used >= v.per_user then
    raise exception 'promo_already_used';
  end if;
  return v;
end;
$$;
revoke all on function public.promo_validate(text, uuid, text, uuid, int, int) from public, anon, authenticated;

-- ส่วนลดเป็นบาท (ไม่เกินครึ่งของยอด)
create or replace function public.promo_amount(p_kind text, p_value int, p_subtotal int)
returns int
language sql
immutable
set search_path = ''
as $$
  select least(
    case when p_kind = 'pct' then round(p_subtotal * p_value / 100.0)::int else p_value end,
    p_subtotal / 2
  );
$$;

-- ลูกค้ากด "ใช้โค้ด" ในหน้าจอง: ดูส่วนลดก่อนจอง (ไม่จองที่นั่ง)
create or replace function public.check_promo(
  p_tour text, p_departure date, p_code text, p_adults int, p_children int
)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_tour public.tours%rowtype;
  v_dep  public.tour_departures%rowtype;
  v_pct  int;
  v_sub  int;
  v_p    public.promo_codes%rowtype;
  v_disc int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if coalesce(trim(p_code), '') = '' then
    raise exception 'promo_not_found';
  end if;
  select * into v_tour from public.tours where id = p_tour and is_published;
  if not found then
    raise exception 'tour_not_found';
  end if;
  select * into v_dep from public.tour_departures where tour_id = p_tour and departure = p_departure;
  if not found then
    raise exception 'departure_not_found';
  end if;

  v_pct := case
    when v_dep.deal_pct > 0 and (v_dep.deal_until is null or v_dep.deal_until > now()) then v_dep.deal_pct
    else 0
  end;
  v_sub := greatest(coalesce(p_adults, 0), 1) * round(v_tour.price * (100 - v_pct) / 100.0)::int
         + greatest(coalesce(p_children, 0), 0) * round(v_tour.child_price * (100 - v_pct) / 100.0)::int;

  v_p := public.promo_validate(p_code, v_uid, p_tour, v_tour.agency_id, v_sub, v_pct);
  v_disc := public.promo_amount(v_p.kind, v_p.value, v_sub);
  return json_build_object(
    'code', v_p.code, 'kind', v_p.kind, 'value', v_p.value,
    'subtotal', v_sub, 'discount', v_disc, 'total', v_sub - v_disc
  );
end;
$$;
revoke all on function public.check_promo(text, date, text, int, int) from public, anon;
grant execute on function public.check_promo(text, date, text, int, int) to authenticated;

-- สถิติการใช้โค้ดของเอเจนซี (หลังบ้าน)
create or replace function public.promo_usage(p_agency uuid)
returns table (promo_id uuid, uses int, paid_uses int, discount_total int, revenue int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_agency_member(p_agency)) then
    raise exception 'not_admin';
  end if;
  return query
    select b.promo_id,
           count(*) filter (where b.status in ('pending', 'paid'))::int,
           count(*) filter (where b.status = 'paid')::int,
           coalesce(sum(b.promo_discount) filter (where b.status = 'paid'), 0)::int,
           coalesce(sum(b.total) filter (where b.status = 'paid'), 0)::int
      from public.bookings b
      join public.promo_codes p on p.id = b.promo_id
     where p.agency_id = p_agency
     group by b.promo_id;
end;
$$;
revoke all on function public.promo_usage(uuid) from public, anon;
grant execute on function public.promo_usage(uuid) to authenticated;

-- ---------------------------------------------------------------
-- 3) create_booking เวอร์ชันใหม่: รับโค้ดส่วนลด (p_promo, ไม่ส่ง = ไม่ใช้โค้ด)
-- ต้องลบเวอร์ชัน 6 พารามิเตอร์ก่อน ไม่งั้นเรียกแบบเดิมแล้วชนกัน
-- ---------------------------------------------------------------
drop function if exists public.create_booking(text, date, int, int, text, text);

create or replace function public.create_booking(
  p_tour_id       text,
  p_departure     date,
  p_adults        int,
  p_children      int,
  p_contact_name  text,
  p_contact_phone text,
  p_promo         text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_tour        public.tours%rowtype;
  v_dep         public.tour_departures%rowtype;
  v_rate        numeric(4, 3);
  v_people      int := coalesce(p_adults, 0) + coalesce(p_children, 0);
  v_held_others int;
  v_pct         int;
  v_full        int;
  v_total       int;
  v_fee         int;
  v_promo       public.promo_codes%rowtype;
  v_disc        int := 0;
  v_row         public.bookings%rowtype;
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

  -- ที่นั่งที่กันไว้ให้คนอื่นในคิวรอ ห้ามจอง
  select coalesce(sum(people), 0)::int into v_held_others
    from public.waitlist
   where tour_id = p_tour_id and departure = p_departure
     and status = 'offered' and offer_expires_at > now()
     and user_id <> v_uid;

  if v_dep.seats_total - v_dep.seats_booked - v_held_others < v_people then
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

  if coalesce(trim(p_promo), '') <> '' then
    v_promo := public.promo_validate(p_promo, v_uid, p_tour_id, v_tour.agency_id, v_total, v_pct);
    v_disc  := public.promo_amount(v_promo.kind, v_promo.value, v_total);
    v_total := v_total - v_disc;
  end if;

  v_fee := round(v_total * v_rate);

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total,
     agency_id, commission_rate, commission, agency_payout, discount_pct, original_total,
     promo_id, promo_code, promo_discount)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone, v_total,
     v_tour.agency_id, v_rate, v_fee, v_total - v_fee, v_pct, v_full,
     v_promo.id, v_promo.code, v_disc)
  returning * into v_row;

  -- จองแล้ว: ออกจากคิวของรอบนี้ แล้วจัดคิวใหม่ (เช่น จองน้อยกว่าที่กันไว้ → ที่เหลือส่งต่อ)
  update public.waitlist
     set status = 'booked', booking_id = v_row.id, updated_at = now()
   where user_id = v_uid and tour_id = p_tour_id and departure = p_departure
     and status in ('waiting', 'offered');
  if found then
    perform public.process_waitlist(p_tour_id, p_departure);
  end if;

  return v_row;
end;
$$;
revoke all on function public.create_booking(text, date, int, int, text, text, text) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text, text) to authenticated;
