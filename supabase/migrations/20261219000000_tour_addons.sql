-- TourDee: บริการเสริมตอนจอง (เช่น รถรับส่ง พักเดี่ยว เช่าอุปกรณ์)
-- เอเจนซีตั้งรายการต่อทัวร์ ลูกค้าเลือกตอนจอง เซิร์ฟเวอร์คิดราคาเอง (ไม่เชื่อยอดจากแอป)
-- ราคาบริการเสริมไม่ร่วมดีลไฟไหม้และโค้ดส่วนลด แต่รวมในยอดที่คิดค่าคอมมิชชันและคืนเงิน

create table if not exists public.tour_addons (
  id          uuid primary key default gen_random_uuid(),
  tour_id     text not null references public.tours (id) on delete cascade,
  title       text not null check (char_length(title) between 2 and 60),
  description text not null default '' check (char_length(description) <= 120),
  price       int not null check (price between 0 and 100000),
  -- person = คิดต่อคน (เลือกจำนวนคนได้), booking = คิดครั้งเดียวต่อการจอง
  unit        text not null default 'person' check (unit in ('person', 'booking')),
  is_active   boolean not null default true,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists tour_addons_tour_idx on public.tour_addons (tour_id, sort);

alter table public.tour_addons enable row level security;

drop policy if exists "addons: public read active" on public.tour_addons;
create policy "addons: public read active" on public.tour_addons
  for select to anon, authenticated
  using (is_active and exists (
    select 1 from public.tours t
     where t.id = tour_id and t.is_published and public.agency_is_approved(t.agency_id)
  ));

drop policy if exists "addons: staff read" on public.tour_addons;
create policy "addons: staff read" on public.tour_addons
  for select to authenticated
  using ((select public.is_admin()) or public.is_agency_member(public.tour_agency(tour_id)));

revoke all on public.tour_addons from anon, authenticated;
grant select on public.tour_addons to anon, authenticated;

-- สิ่งที่ลูกค้าซื้อ (เก็บชื่อและราคา ณ ตอนจอง แม้เอเจนซีแก้หรือลบรายการภายหลัง)
create table if not exists public.booking_addons (
  id         bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  addon_id   uuid references public.tour_addons (id) on delete set null,
  title      text not null,
  unit       text not null check (unit in ('person', 'booking')),
  price      int not null,
  qty        int not null check (qty between 1 and 50),
  amount     int not null
);
create index if not exists booking_addons_booking_idx on public.booking_addons (booking_id);

alter table public.booking_addons enable row level security;

drop policy if exists "booking_addons: read" on public.booking_addons;
create policy "booking_addons: read" on public.booking_addons
  for select to authenticated
  using (exists (
    select 1 from public.bookings b
     where b.id = booking_id
       and (b.user_id = (select auth.uid())
            or public.is_agency_member(b.agency_id)
            or (select public.is_admin()))
  ));

revoke all on public.booking_addons from anon, authenticated;
grant select on public.booking_addons to authenticated;

-- ---------------------------------------------------------------
-- เอเจนซีจัดการรายการ (ต้องเป็นผู้ดูแล หรือสมาชิกเอเจนซีที่อนุมัติแล้ว)
-- ---------------------------------------------------------------
create or replace function public.agency_save_addon(
  p_id uuid, p_tour text, p_title text, p_description text, p_price int, p_unit text, p_active boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid := public.tour_agency(p_tour);
  v_id     uuid;
  v_title  text := btrim(coalesce(p_title, ''));
  v_desc   text := btrim(coalesce(p_description, ''));
begin
  if v_agency is null then raise exception 'tour_not_found'; end if;
  if not (public.is_admin() or (public.is_agency_member(v_agency) and public.agency_is_approved(v_agency))) then
    raise exception 'not_allowed';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 60 then raise exception 'invalid_addon_title'; end if;
  if char_length(v_desc) > 120 then raise exception 'invalid_addon_description'; end if;
  if p_price is null or p_price < 0 or p_price > 100000 then raise exception 'invalid_addon_price'; end if;
  if p_unit not in ('person', 'booking') then raise exception 'invalid_addon_unit'; end if;

  if p_id is null then
    if (select count(*) from public.tour_addons where tour_id = p_tour) >= 10 then
      raise exception 'too_many_addons';
    end if;
    insert into public.tour_addons (tour_id, title, description, price, unit, is_active, sort)
    values (p_tour, v_title, v_desc, p_price, p_unit, coalesce(p_active, true),
            coalesce((select max(sort) + 1 from public.tour_addons where tour_id = p_tour), 0))
    returning id into v_id;
  else
    update public.tour_addons
       set title = v_title, description = v_desc, price = p_price, unit = p_unit,
           is_active = coalesce(p_active, is_active)
     where id = p_id and tour_id = p_tour
    returning id into v_id;
    if v_id is null then raise exception 'addon_not_found'; end if;
  end if;
  return v_id;
end;
$$;
revoke all on function public.agency_save_addon(uuid, text, text, text, int, text, boolean) from public, anon;
grant execute on function public.agency_save_addon(uuid, text, text, text, int, text, boolean) to authenticated;

create or replace function public.agency_delete_addon(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tour text;
  v_agency uuid;
begin
  select tour_id into v_tour from public.tour_addons where id = p_id;
  if v_tour is null then raise exception 'addon_not_found'; end if;
  v_agency := public.tour_agency(v_tour);
  if not (public.is_admin() or (public.is_agency_member(v_agency) and public.agency_is_approved(v_agency))) then
    raise exception 'not_allowed';
  end if;
  delete from public.tour_addons where id = p_id;
end;
$$;
revoke all on function public.agency_delete_addon(uuid) from public, anon;
grant execute on function public.agency_delete_addon(uuid) to authenticated;

-- ---------------------------------------------------------------
-- create_booking เวอร์ชันใหม่: รับบริการเสริม p_addons = [{ "id": "<uuid>", "qty": 2 }, ...]
-- ลบเวอร์ชัน 7 พารามิเตอร์ก่อน (แอปเดิมที่ไม่ส่ง p_addons ยังเรียกได้ เพราะมีค่าเริ่มต้น)
-- เนื้อหาเหมือนเวอร์ชันโค้ดส่วนลด (20261215020000) + ส่วนบริการเสริม
-- ---------------------------------------------------------------
drop function if exists public.create_booking(text, date, int, int, text, text, text);

create or replace function public.create_booking(
  p_tour_id       text,
  p_departure     date,
  p_adults        int,
  p_children      int,
  p_contact_name  text,
  p_contact_phone text,
  p_promo         text default null,
  p_addons        jsonb default null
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
  v_item        jsonb;
  v_addon       public.tour_addons%rowtype;
  v_qty         int;
  v_addons_sum  int := 0;
  v_seen        uuid[] := '{}';
  v_lines       jsonb := '[]';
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

  -- บริการเสริม: ตรวจทุกรายการและคิดราคาจากฐานข้อมูล
  if p_addons is not null and jsonb_typeof(p_addons) = 'array' and jsonb_array_length(p_addons) > 0 then
    if jsonb_array_length(p_addons) > 10 then raise exception 'invalid_addons'; end if;
    for v_item in select value from jsonb_array_elements(p_addons) loop
      if (v_item ->> 'id') is null or (v_item ->> 'id') !~ '^[0-9a-fA-F-]{36}$' then
        raise exception 'invalid_addons';
      end if;
      select * into v_addon from public.tour_addons
       where id = (v_item ->> 'id')::uuid and tour_id = p_tour_id and is_active;
      if not found then raise exception 'addon_unavailable'; end if;
      if v_addon.id = any (v_seen) then raise exception 'invalid_addons'; end if;
      v_seen := v_seen || v_addon.id;
      v_qty := case when (v_item ->> 'qty') ~ '^[0-9]{1,2}$' then (v_item ->> 'qty')::int else 0 end;
      if v_addon.unit = 'booking' then
        v_qty := 1;
      elsif v_qty < 1 or v_qty > v_people then
        raise exception 'invalid_addons';
      end if;
      v_addons_sum := v_addons_sum + v_addon.price * v_qty;
      v_lines := v_lines || jsonb_build_object(
        'id', v_addon.id, 'title', v_addon.title, 'unit', v_addon.unit,
        'price', v_addon.price, 'qty', v_qty, 'amount', v_addon.price * v_qty);
    end loop;
  end if;

  select commission_rate into v_rate from public.agency_private where agency_id = v_tour.agency_id;
  v_rate  := coalesce(v_rate, 0);
  v_full  := p_adults * v_tour.price + coalesce(p_children, 0) * v_tour.child_price + v_addons_sum;
  v_total := p_adults * round(v_tour.price * (100 - v_pct) / 100.0)::int
           + coalesce(p_children, 0) * round(v_tour.child_price * (100 - v_pct) / 100.0)::int;

  -- โค้ดส่วนลดคิดจากค่าทัวร์เท่านั้น (ไม่รวมบริการเสริม)
  if coalesce(trim(p_promo), '') <> '' then
    v_promo := public.promo_validate(p_promo, v_uid, p_tour_id, v_tour.agency_id, v_total, v_pct);
    v_disc  := public.promo_amount(v_promo.kind, v_promo.value, v_total);
    v_total := v_total - v_disc;
  end if;

  v_total := v_total + v_addons_sum;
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

  insert into public.booking_addons (booking_id, addon_id, title, unit, price, qty, amount)
  select v_row.id, (l ->> 'id')::uuid, l ->> 'title', l ->> 'unit',
         (l ->> 'price')::int, (l ->> 'qty')::int, (l ->> 'amount')::int
    from jsonb_array_elements(v_lines) l;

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
revoke all on function public.create_booking(text, date, int, int, text, text, text, jsonb) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text, text, jsonb) to authenticated;
