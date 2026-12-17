-- TourDee: แนะนำเพื่อน + เครดิตในกระเป๋า
-- กติกา (แก้ตัวเลขได้ที่ฟังก์ชัน referral_settings):
--   * เพื่อนใส่โค้ด (ยังไม่เคยจ่ายเงินจองมาก่อน) → เพื่อนได้เครดิต ฿200 ทันที
--   * เพื่อนเดินทางจริงครั้งแรก (ไกด์สแกนเช็กอิน) → คนชวนได้เครดิต ฿200
--   * ใช้เครดิตได้ไม่เกิน 20% ของยอดการจองแต่ละครั้ง (กันสร้างบัญชีปลอมมาใช้ฟรี)
-- เครดิตเป็น "ช่องทางชำระ" ที่แพลตฟอร์มออกให้: ยอดการจอง (total) ค่าคอมมิชชัน และยอดโอนให้เอเจนซีไม่เปลี่ยน
--   ลูกค้าจ่ายเงินจริง = total - credit_used ส่วนต่างแพลตฟอร์มรับภาระเอง
-- ยกเลิก: คืนเครดิตก่อน แล้วค่อยคืนเงิน (trigger ด้านล่าง ไม่ต้องแก้ฟังก์ชันยกเลิก/หมดเวลาเดิม)

create or replace function public.referral_settings()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object('welcome', 200, 'reward', 200, 'cap_pct', 20, 'max_referrals', 100);
$$;
grant execute on function public.referral_settings() to anon, authenticated;

create table if not exists public.referral_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.referrals (
  referee_id  uuid primary key references auth.users (id) on delete cascade,
  referrer_id uuid not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  rewarded_at timestamptz,
  booking_id  uuid references public.bookings (id) on delete set null,
  check (referee_id <> referrer_id)
);
create index if not exists referrals_referrer_idx on public.referrals (referrer_id);

create table if not exists public.wallet_entries (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  amount     int not null check (amount <> 0),
  reason     text not null check (reason in ('referral_welcome', 'referral_reward', 'booking_spend', 'booking_refund')),
  booking_id uuid references public.bookings (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists wallet_entries_user_idx on public.wallet_entries (user_id, created_at desc);
-- กันให้ซ้ำ: ต่อการจองมีจ่าย/คืน/รางวัลได้อย่างละครั้ง, เครดิตต้อนรับได้ครั้งเดียวต่อคน
create unique index if not exists wallet_entries_booking_reason on public.wallet_entries (booking_id, reason)
  where booking_id is not null;
create unique index if not exists wallet_entries_welcome_once on public.wallet_entries (user_id)
  where reason = 'referral_welcome';

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
alter table public.wallet_entries enable row level security;

drop policy if exists "referral_codes: own" on public.referral_codes;
create policy "referral_codes: own" on public.referral_codes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "referrals: own" on public.referrals;
create policy "referrals: own" on public.referrals
  for select to authenticated using (referrer_id = (select auth.uid()) or referee_id = (select auth.uid()));
drop policy if exists "wallet: own" on public.wallet_entries;
create policy "wallet: own" on public.wallet_entries
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.referral_codes, public.referrals, public.wallet_entries from anon, authenticated;
grant select on public.referral_codes, public.referrals, public.wallet_entries to authenticated;

alter table public.bookings add column if not exists credit_used int not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_credit_used_check') then
    alter table public.bookings add constraint bookings_credit_used_check check (credit_used >= 0 and credit_used <= total);
  end if;
end;
$$;

create or replace function public.wallet_balance(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::int from public.wallet_entries where user_id = p_user;
$$;
revoke all on function public.wallet_balance(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- RPC ฝั่งลูกค้า
-- ---------------------------------------------------------------

-- ข้อมูลหน้า "แนะนำเพื่อน" (สร้างโค้ดให้ครั้งแรก)
create or replace function public.my_referral()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text;
  v_try  int := 0;
  v_s    jsonb := public.referral_settings();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select code into v_code from public.referral_codes where user_id = v_uid;
  while v_code is null and v_try < 5 loop
    v_try := v_try + 1;
    begin
      insert into public.referral_codes (user_id, code)
      values (v_uid, 'TD' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)))
      returning code into v_code;
    exception when unique_violation then
      select code into v_code from public.referral_codes where user_id = v_uid;
    end;
  end loop;

  return jsonb_build_object(
    'code', v_code,
    'balance', public.wallet_balance(v_uid),
    'invited', (select count(*) from public.referrals where referrer_id = v_uid),
    'rewarded', (select count(*) from public.referrals where referrer_id = v_uid and rewarded_at is not null),
    'earned', (select coalesce(sum(amount), 0) from public.wallet_entries where user_id = v_uid and reason = 'referral_reward'),
    'referred', exists (select 1 from public.referrals where referee_id = v_uid),
    'can_apply', not exists (select 1 from public.referrals where referee_id = v_uid)
                 and not exists (select 1 from public.bookings where user_id = v_uid and paid_at is not null),
    'welcome', (v_s ->> 'welcome')::int,
    'reward', (v_s ->> 'reward')::int,
    'cap_pct', (v_s ->> 'cap_pct')::int
  );
end;
$$;
revoke all on function public.my_referral() from public, anon;
grant execute on function public.my_referral() to authenticated;

-- ใส่โค้ดของเพื่อน (ได้ครั้งเดียว และต้องยังไม่เคยจ่ายเงินจอง)
create or replace function public.apply_referral_code(p_code text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_referrer uuid;
  v_s        jsonb := public.referral_settings();
  v_welcome  int := (v_s ->> 'welcome')::int;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select user_id into v_referrer from public.referral_codes where code = upper(btrim(coalesce(p_code, '')));
  if v_referrer is null then raise exception 'referral_code_not_found'; end if;
  if v_referrer = v_uid then raise exception 'referral_own_code'; end if;
  if exists (select 1 from public.referrals where referee_id = v_uid) then raise exception 'referral_already_used'; end if;
  if exists (select 1 from public.bookings where user_id = v_uid and paid_at is not null) then
    raise exception 'referral_not_new_customer';
  end if;
  if (select count(*) from public.referrals where referrer_id = v_referrer) >= (v_s ->> 'max_referrals')::int then
    raise exception 'referral_limit_reached';
  end if;

  insert into public.referrals (referee_id, referrer_id) values (v_uid, v_referrer);
  insert into public.wallet_entries (user_id, amount, reason) values (v_uid, v_welcome, 'referral_welcome');
  return v_welcome;
end;
$$;
revoke all on function public.apply_referral_code(text) from public, anon;
grant execute on function public.apply_referral_code(text) to authenticated;

-- ---------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------

-- เพื่อนเช็กอินทริปแรก → ให้รางวัลคนชวน
create or replace function public.bookings_referral_reward()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref    public.referrals;
  v_reward int := (public.referral_settings() ->> 'reward')::int;
begin
  if old.checked_in_at is not null or new.checked_in_at is null then return new; end if;
  select * into v_ref from public.referrals where referee_id = new.user_id and rewarded_at is null for update;
  if not found then return new; end if;

  update public.referrals set rewarded_at = now(), booking_id = new.id where referee_id = new.user_id;
  insert into public.wallet_entries (user_id, amount, reason, booking_id)
  values (v_ref.referrer_id, v_reward, 'referral_reward', new.id)
  on conflict do nothing;
  perform public.notify(v_ref.referrer_id, 'referral_reward', 'เพื่อนเดินทางแล้ว ได้เครดิต ' || public.thb(v_reward),
    'ขอบคุณที่ชวนเพื่อนมาเที่ยวกับ TourDee ใช้เครดิตเป็นส่วนลดตอนจองครั้งถัดไปได้เลย', '/invite');
  return new;
exception when others then
  raise warning 'bookings_referral_reward: %', sqlerrm;
  return new;
end;
$$;
drop trigger if exists bookings_referral_reward on public.bookings;
create trigger bookings_referral_reward
  after update of checked_in_at on public.bookings
  for each row execute function public.bookings_referral_reward();

-- ยกเลิกการจองที่ใช้เครดิต: ยังไม่จ่าย = คืนเครดิตทั้งหมด, จ่ายแล้ว = คืนเครดิตก่อน (ไม่เกินยอดที่คืน)
create or replace function public.credit_returned(p_status_before text, p_refund int, p_credit int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_credit <= 0 then 0
    when p_status_before = 'pending' then p_credit
    else least(greatest(coalesce(p_refund, 0), 0), p_credit)
  end;
$$;

create or replace function public.bookings_credit_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_back int;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' or new.credit_used <= 0 then return new; end if;
  v_back := public.credit_returned(old.status, new.refund_amount, new.credit_used);
  if v_back > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (new.user_id, v_back, 'booking_refund', new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists bookings_credit_return on public.bookings;
create trigger bookings_credit_return
  after update of status on public.bookings
  for each row execute function public.bookings_credit_return();

-- รายการเงินจริง (ระบบจำลอง): จ่าย = total - เครดิต, คืน = ยอดคืน - เครดิตที่คืนแล้ว (ถ้าเหลือ 0 ไม่บันทึก)
create or replace function public.payments_cash_only()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_credit int;
begin
  select credit_used into v_credit from public.bookings where id = new.booking_id;
  v_credit := coalesce(v_credit, 0);
  if v_credit <= 0 then return new; end if;
  if new.kind = 'refund' then
    new.amount := new.amount - least(new.amount, v_credit);
    if new.amount <= 0 then return null; end if;
  else
    new.amount := greatest(new.amount - v_credit, 0);
  end if;
  return new;
end;
$$;
drop trigger if exists payments_cash_only on public.payments;
create trigger payments_cash_only
  before insert on public.payments
  for each row execute function public.payments_cash_only();

-- ---------------------------------------------------------------
-- create_booking เวอร์ชันใหม่: พารามิเตอร์ที่ 9 p_use_credit (ใช้เครดิตในกระเป๋า)
-- ลบเวอร์ชัน 8 พารามิเตอร์ก่อน แอปเดิมที่ไม่ส่งยังจองได้ เนื้อหาเหมือน 20261219000000 + ส่วนเครดิต
-- ---------------------------------------------------------------
drop function if exists public.create_booking(text, date, int, int, text, text, text, jsonb);

create or replace function public.create_booking(
  p_tour_id       text,
  p_departure     date,
  p_adults        int,
  p_children      int,
  p_contact_name  text,
  p_contact_phone text,
  p_promo         text default null,
  p_addons        jsonb default null,
  p_use_credit    boolean default false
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
  v_credit      int := 0;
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

  -- เครดิต (แพลตฟอร์มออกให้): ไม่เกินยอดคงเหลือ และไม่เกิน cap_pct% ของยอดการจอง
  -- ล็อกต่อผู้ใช้ กันจองพร้อมกันสองรายการแล้วใช้เครดิตซ้ำ
  if coalesce(p_use_credit, false) then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid::text));
    v_credit := least(
      greatest(public.wallet_balance(v_uid), 0),
      floor(v_total * (public.referral_settings() ->> 'cap_pct')::int / 100.0)::int
    );
  end if;

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total,
     agency_id, commission_rate, commission, agency_payout, discount_pct, original_total,
     promo_id, promo_code, promo_discount, credit_used)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone, v_total,
     v_tour.agency_id, v_rate, v_fee, v_total - v_fee, v_pct, v_full,
     v_promo.id, v_promo.code, v_disc, v_credit)
  returning * into v_row;

  if v_credit > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (v_uid, -v_credit, 'booking_spend', v_row.id);
  end if;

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
revoke all on function public.create_booking(text, date, int, int, text, text, text, jsonb, boolean) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text, text, jsonb, boolean) to authenticated;
