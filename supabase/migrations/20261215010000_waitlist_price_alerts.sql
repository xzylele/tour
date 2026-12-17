-- TourDee: คิวรอที่นั่ง (waitlist) + แจ้งเตือนราคาลดของทัวร์ที่กดหัวใจไว้
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261215000000 (รันซ้ำได้)
--
-- คิวรอที่นั่ง:
--   รอบที่เต็มแล้ว ลูกค้ากด "แจ้งเมื่อมีที่ว่าง" (join_waitlist) พร้อมจำนวนคน
--   เมื่อที่นั่งว่างขึ้น (ยกเลิก / หมดเวลาชำระ / เอเจนซีเพิ่มที่นั่ง) ระบบเสนอที่ให้คนแรกในคิวที่จำนวนคนพอดีกับที่ว่าง
--   แล้วกันที่ไว้ให้ 30 นาที (status = 'offered') คนอื่นจองที่นั่งที่กันไว้ไม่ได้ ถ้าไม่จองภายในเวลา ส่งต่อคนถัดไป
--   tour_departures.seats_held = จำนวนที่นั่งที่กันไว้ตอนนี้ (แอปใช้คำนวณที่นั่งคงเหลือ)
--
-- ราคาลด:
--   เอเจนซีเปิดดีลไฟไหม้ใหม่ (หรือเพิ่ม %) หรือลดราคาปกติของทัวร์ → แจ้งทุกคนที่กดหัวใจทัวร์นั้น
--   กันแจ้งถี่: ทัวร์ละไม่เกิน 1 ครั้งต่อวันต่อคน (ต่อประเภท)

-- ---------------------------------------------------------------
-- 1) ตาราง
-- ---------------------------------------------------------------
alter table public.tour_departures
  add column if not exists seats_held int not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tour_departures_seats_held_check') then
    alter table public.tour_departures add constraint tour_departures_seats_held_check check (seats_held >= 0);
  end if;
end;
$$;

create table if not exists public.waitlist (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  tour_id          text not null,
  departure        date not null,
  people           int  not null check (people between 1 and 50),
  status           text not null default 'waiting'
                   check (status in ('waiting', 'offered', 'booked', 'expired', 'cancelled')),
  offer_expires_at timestamptz,
  booking_id       uuid references public.bookings (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  foreign key (tour_id, departure) references public.tour_departures (tour_id, departure) on delete cascade
);
-- คนหนึ่งเข้าคิวรอบเดียวกันได้ครั้งเดียว
create unique index if not exists waitlist_active_key
  on public.waitlist (user_id, tour_id, departure) where status in ('waiting', 'offered');
create index if not exists waitlist_queue_idx
  on public.waitlist (tour_id, departure, created_at) where status in ('waiting', 'offered');

alter table public.waitlist enable row level security;
-- เขียนผ่านฟังก์ชันด้านล่างเท่านั้น
drop policy if exists "waitlist: read own" on public.waitlist;
create policy "waitlist: read own" on public.waitlist
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------
-- 2) จัดคิว: หมดเวลา → ส่งต่อ, มีที่ว่าง → เสนอคนถัดไป, อัปเดต seats_held
-- ใช้ภายในฐานข้อมูลเท่านั้น
-- ---------------------------------------------------------------
create or replace function public.process_waitlist(p_tour text, p_departure date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dep   public.tour_departures%rowtype;
  v_title text;
  v_trip  text;
  v_held  int;
  v_free  int;
  v_until timestamptz;
  w       record;
begin
  select * into v_dep
    from public.tour_departures
   where tour_id = p_tour and departure = p_departure
   for update;
  if not found then
    return;
  end if;

  select title into v_title from public.tours where id = p_tour;
  v_trip := coalesce(v_title, p_tour) || ' · ' || public.th_date(p_departure);

  -- รอบที่ออกเดินทางแล้ว/ปิดจอง: ปิดคิวเงียบ ๆ
  if p_departure <= current_date then
    update public.waitlist
       set status = 'expired', updated_at = now()
     where tour_id = p_tour and departure = p_departure and status in ('waiting', 'offered');
    if v_dep.seats_held <> 0 then
      update public.tour_departures set seats_held = 0 where tour_id = p_tour and departure = p_departure;
    end if;
    return;
  end if;

  -- ที่กันไว้แล้วหมดเวลา
  for w in
    update public.waitlist
       set status = 'expired', updated_at = now()
     where tour_id = p_tour and departure = p_departure
       and status = 'offered' and offer_expires_at <= now()
    returning *
  loop
    perform public.notify(
      w.user_id, 'waitlist_expired', 'หมดเวลาจองที่นั่งที่กันไว้',
      v_trip || ' · ที่นั่งถูกส่งต่อให้คนถัดไปในคิวแล้ว กดเข้าคิวใหม่ได้ถ้ารอบยังเต็ม',
      '/tour/' || p_tour, null, false, 'wl-expired:' || w.id);
  end loop;

  select coalesce(sum(people), 0)::int into v_held
    from public.waitlist
   where tour_id = p_tour and departure = p_departure and status = 'offered';
  v_free := v_dep.seats_total - v_dep.seats_booked - v_held;
  v_until := now() + interval '30 minutes';

  -- เสนอที่ให้ตามลำดับคิว (ข้ามคนที่มากันเกินที่ว่าง)
  for w in
    select * from public.waitlist
     where tour_id = p_tour and departure = p_departure and status = 'waiting'
     order by created_at
     for update
  loop
    exit when v_free <= 0;
    continue when w.people > v_free;

    update public.waitlist
       set status = 'offered', offer_expires_at = v_until, updated_at = now()
     where id = w.id;
    v_free := v_free - w.people;
    v_held := v_held + w.people;

    perform public.notify(
      w.user_id, 'waitlist_offer', 'มีที่ว่างแล้ว! กันไว้ให้คุณ 30 นาที',
      v_trip || ' · ' || w.people || ' ท่าน · กดจองภายใน '
        || to_char(v_until at time zone 'Asia/Bangkok', 'HH24:MI') || ' น. ไม่อย่างนั้นที่นั่งจะส่งต่อให้คนถัดไป',
      '/book/' || p_tour || '?departure=' || p_departure, null, true, 'wl-offer:' || w.id);
  end loop;

  if v_dep.seats_held is distinct from v_held then
    update public.tour_departures set seats_held = v_held where tour_id = p_tour and departure = p_departure;
  end if;
end;
$$;
revoke all on function public.process_waitlist(text, date) from public, anon, authenticated;

-- ที่นั่งว่างเพิ่มขึ้น (ยกเลิก / หมดเวลาชำระ / เพิ่มที่นั่ง) → จัดคิว
-- ห้ามทำให้การยกเลิก/คืนเงินล้ม: ผิดพลาดแค่เตือนใน log (cron จะลองใหม่)
create or replace function public.departures_waitlist_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.seats_total - new.seats_booked) > (old.seats_total - old.seats_booked)
     and exists (select 1 from public.waitlist
                  where tour_id = new.tour_id and departure = new.departure
                    and status in ('waiting', 'offered')) then
    begin
      perform public.process_waitlist(new.tour_id, new.departure);
    exception when others then
      raise warning 'process_waitlist(%, %) failed: %', new.tour_id, new.departure, sqlerrm;
    end;
  end if;
  return null;
end;
$$;
drop trigger if exists departures_waitlist on public.tour_departures;
create trigger departures_waitlist
  after update of seats_booked, seats_total on public.tour_departures
  for each row execute function public.departures_waitlist_trigger();

-- cron: ส่งต่อที่ที่หมดเวลา + ปิดคิวของรอบที่ผ่านไปแล้ว
create or replace function public.expire_waitlist_offers()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select distinct tour_id, departure
      from public.waitlist
     where (status = 'offered' and offer_expires_at <= now())
        or (status in ('waiting', 'offered') and departure <= current_date)
  loop
    perform public.process_waitlist(r.tour_id, r.departure);
  end loop;
end;
$$;
revoke all on function public.expire_waitlist_offers() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'expire-waitlist-offers') then
    perform cron.unschedule('expire-waitlist-offers');
  end if;
  perform cron.schedule('expire-waitlist-offers', '* * * * *', $job$
    select public.expire_waitlist_offers()
     where exists (select 1 from public.waitlist
                    where (status = 'offered' and offer_expires_at <= now())
                       or (status in ('waiting', 'offered') and departure <= current_date))
  $job$);
end;
$$;

-- ---------------------------------------------------------------
-- 3) ฟังก์ชันสำหรับแอป
-- ---------------------------------------------------------------
-- เข้าคิว (หรือแก้จำนวนคนถ้าอยู่ในคิวแล้ว) ได้เฉพาะรอบที่ที่นั่งไม่พอจริง
-- errors: not_authenticated, tour_not_found, invalid_travellers, departure_closed, departure_not_found, seats_available
create or replace function public.join_waitlist(p_tour text, p_departure date, p_people int)
returns public.waitlist
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_tour public.tours%rowtype;
  v_dep  public.tour_departures%rowtype;
  v_row  public.waitlist%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_tour from public.tours where id = p_tour and is_published;
  if not found or not public.agency_is_approved(v_tour.agency_id) then
    raise exception 'tour_not_found';
  end if;
  if p_people is null or p_people < 1 or p_people > v_tour.max_per_booking then
    raise exception 'invalid_travellers';
  end if;
  if p_departure <= current_date then
    raise exception 'departure_closed';
  end if;

  perform public.release_expired_bookings();
  perform public.process_waitlist(p_tour, p_departure);

  select * into v_dep from public.tour_departures where tour_id = p_tour and departure = p_departure;
  if not found then
    raise exception 'departure_not_found';
  end if;

  -- มีที่กันไว้ให้คนนี้อยู่แล้ว: ไม่ต้องทำอะไร ให้ไปจองเลย
  select * into v_row from public.waitlist
   where user_id = v_uid and tour_id = p_tour and departure = p_departure and status = 'offered';
  if found then
    return v_row;
  end if;

  if v_dep.seats_total - v_dep.seats_booked - v_dep.seats_held >= p_people then
    raise exception 'seats_available';
  end if;

  update public.waitlist
     set people = p_people, updated_at = now()
   where user_id = v_uid and tour_id = p_tour and departure = p_departure and status = 'waiting'
  returning * into v_row;
  if found then
    return v_row;
  end if;

  insert into public.waitlist (user_id, tour_id, departure, people)
  values (v_uid, p_tour, p_departure, p_people)
  returning * into v_row;
  return v_row;
end;
$$;
revoke all on function public.join_waitlist(text, date, int) from public, anon;
grant execute on function public.join_waitlist(text, date, int) to authenticated;

-- ออกจากคิว (ถ้ากันที่ไว้อยู่ ส่งต่อให้คนถัดไปทันที)
create or replace function public.leave_waitlist(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.waitlist%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  update public.waitlist
     set status = 'cancelled', updated_at = now()
   where id = p_id and user_id = auth.uid() and status in ('waiting', 'offered')
  returning * into v_row;
  if found and v_row.departure > current_date then
    perform public.process_waitlist(v_row.tour_id, v_row.departure);
  end if;
end;
$$;
revoke all on function public.leave_waitlist(uuid) from public, anon;
grant execute on function public.leave_waitlist(uuid) to authenticated;

-- คิวที่ยังรออยู่ของฉัน พร้อมลำดับในคิว
create or replace function public.my_waitlist()
returns table (
  id uuid, tour_id text, departure date, people int, status text,
  offer_expires_at timestamptz, created_at timestamptz, queue_position int
)
language sql
stable
security definer
set search_path = ''
as $$
  select w.id, w.tour_id, w.departure, w.people, w.status, w.offer_expires_at, w.created_at,
         case when w.status = 'waiting' then (
           select count(*)::int + 1 from public.waitlist o
            where o.tour_id = w.tour_id and o.departure = w.departure
              and o.status = 'waiting' and o.created_at < w.created_at)
         end
    from public.waitlist w
   where w.user_id = auth.uid()
     and w.status in ('waiting', 'offered')
     and w.departure > current_date
   order by w.departure, w.created_at;
$$;
revoke all on function public.my_waitlist() from public, anon;
grant execute on function public.my_waitlist() to authenticated;

-- ---------------------------------------------------------------
-- 4) create_booking เวอร์ชันใหม่: ห้ามจองที่นั่งที่กันไว้ให้คนอื่น
--    คนที่ได้ที่กันไว้จองได้ (นับที่ของตัวเองเป็นที่ว่าง) แล้วคิวของคนนั้นเปลี่ยนเป็น booked
-- ---------------------------------------------------------------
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
revoke all on function public.create_booking(text, date, int, int, text, text) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text) to authenticated;

-- ---------------------------------------------------------------
-- 5) แจ้งเตือนราคาลดให้คนที่กดหัวใจ
-- ---------------------------------------------------------------
-- ดีลไฟไหม้ใหม่ หรือเพิ่ม % ลด
create or replace function public.favorites_deal_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tour       public.tours%rowtype;
  v_new_active boolean;
  v_old_active boolean;
  v_price      int;
begin
  v_new_active := new.deal_pct > 0 and (new.deal_until is null or new.deal_until > now());
  v_old_active := old.deal_pct > 0 and (old.deal_until is null or old.deal_until > now());
  if not v_new_active then
    return null;
  end if;
  if v_old_active and old.deal_pct >= new.deal_pct then
    return null;
  end if;
  if new.departure <= current_date or new.seats_total - new.seats_booked - new.seats_held <= 0 then
    return null;
  end if;

  select * into v_tour from public.tours where id = new.tour_id;
  if not found or not v_tour.is_published or not public.agency_is_approved(v_tour.agency_id) then
    return null;
  end if;
  v_price := round(v_tour.price * (100 - new.deal_pct) / 100.0)::int;

  insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
  select f.user_id, 'price_drop',
         '🔥 ทัวร์ที่คุณชอบลด ' || new.deal_pct || '%',
         v_tour.title || ' · รอบ ' || public.th_date(new.departure) || ' เหลือ ' || public.thb(v_price)
           || ' / ท่าน (ปกติ ' || public.thb(v_tour.price) || ')'
           || case when new.deal_until is not null
                   then ' · ถึง ' || public.th_date((new.deal_until at time zone 'Asia/Bangkok')::date)
                   else '' end,
         '/tour/' || new.tour_id,
         'fav-deal:' || new.tour_id || ':' || current_date || ':' || f.user_id
    from public.favorites f
   where f.tour_id = new.tour_id
  on conflict (dedupe_key) do nothing;
  return null;
exception when others then
  raise warning 'favorites_deal_alert failed: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists departures_favorites_deal on public.tour_departures;
create trigger departures_favorites_deal
  after update of deal_pct, deal_until on public.tour_departures
  for each row execute function public.favorites_deal_alert();

-- ลดราคาปกติของทัวร์
create or replace function public.favorites_price_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.price >= old.price or not new.is_published or not public.agency_is_approved(new.agency_id) then
    return null;
  end if;
  -- ต้องมีรอบที่ยังจองได้
  if not exists (select 1 from public.tour_departures d
                  where d.tour_id = new.id and d.departure > current_date
                    and d.seats_total - d.seats_booked - d.seats_held > 0) then
    return null;
  end if;

  insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
  select f.user_id, 'price_drop',
         'ทัวร์ที่คุณชอบลดราคา',
         new.title || ' เหลือ ' || public.thb(new.price) || ' / ท่าน (จาก ' || public.thb(old.price) || ')',
         '/tour/' || new.id,
         'fav-price:' || new.id || ':' || current_date || ':' || f.user_id
    from public.favorites f
   where f.tour_id = new.id
  on conflict (dedupe_key) do nothing;
  return null;
exception when others then
  raise warning 'favorites_price_alert failed: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists tours_favorites_price on public.tours;
create trigger tours_favorites_price
  after update of price on public.tours
  for each row execute function public.favorites_price_alert();
