-- TourDee: บัตรของขวัญ
-- ซื้อบัตร (฿500-20,000) → ชำระ (จำลอง) → ได้โค้ด → ผู้รับกด "รับบัตร" → เข้ากระเป๋าเป็น "เครดิตบัตรของขวัญ"
-- เครดิตในกระเป๋ามี 2 แบบ แยกด้วย reason ของ wallet_entries:
--   * เครดิตโปรโมชัน (แนะนำเพื่อน, เครดิตคืนสมาชิก): ใช้ได้ไม่เกิน cap_pct% ต่อการจอง
--   * เครดิตบัตรของขวัญ (gift_*): เป็นเงินที่มีคนจ่ายมาแล้ว ใช้ได้เต็มยอด
-- ตอนจอง: ใช้เครดิตโปรโมชันก่อน (ไม่เกินเพดาน) แล้วเติมด้วยบัตรของขวัญ
-- bookings.credit_used = รวมทั้งสองแบบ (trigger เดิมเรื่องยอดเงินจริงใช้ต่อได้), bookings.gift_used = ส่วนที่เป็นบัตรของขวัญ
-- เงินค่าบัตรเข้าแพลตฟอร์ม (หนี้สินจนกว่าจะใช้) เอเจนซียังได้ยอดเต็มเหมือนเดิม

create table if not exists public.gift_cards (
  id             uuid primary key default gen_random_uuid(),
  code           text unique check (code ~ '^[A-Z0-9]{12}$'),
  amount         int  not null check (amount between 500 and 20000 and amount % 100 = 0),
  buyer_id       uuid not null references auth.users (id) on delete cascade,
  recipient_name text not null default '' check (char_length(recipient_name) <= 60),
  message        text not null default '' check (char_length(message) <= 200),
  design         text not null default 'sea' check (design in ('sea', 'mountain', 'city')),
  status         text not null default 'pending' check (status in ('pending', 'active', 'redeemed', 'cancelled')),
  payment_method text check (payment_method in ('promptpay', 'card')),
  payment_ref    text,
  paid_at        timestamptz,
  expires_at     timestamptz,
  redeemed_by    uuid references auth.users (id) on delete set null,
  redeemed_at    timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists gift_cards_buyer_idx on public.gift_cards (buyer_id, created_at desc);
alter table public.gift_cards enable row level security;

-- ผู้ซื้อเห็นบัตรที่ตัวเองซื้อ (รวมโค้ด) ผู้รับเห็นบัตรที่ตัวเองรับแล้ว
drop policy if exists "gift_cards: buyer or redeemer" on public.gift_cards;
create policy "gift_cards: buyer or redeemer" on public.gift_cards
  for select to authenticated
  using (buyer_id = (select auth.uid()) or redeemed_by = (select auth.uid()) or (select public.is_admin()));
revoke all on public.gift_cards from anon, authenticated;
grant select on public.gift_cards to authenticated;

-- จำกัดการเดาโค้ด: เก็บการพยายามที่ไม่สำเร็จ
create table if not exists public.gift_redeem_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists gift_redeem_attempts_idx on public.gift_redeem_attempts (user_id, at);
alter table public.gift_redeem_attempts enable row level security;
revoke all on public.gift_redeem_attempts from anon, authenticated;

-- กระเป๋า: เหตุผลแบบบัตรของขวัญ + อ้างถึงบัตร
alter table public.wallet_entries add column if not exists gift_card_id uuid references public.gift_cards (id) on delete set null;
create unique index if not exists wallet_entries_gift_once on public.wallet_entries (gift_card_id) where gift_card_id is not null;
alter table public.wallet_entries drop constraint if exists wallet_entries_reason_check;
alter table public.wallet_entries add constraint wallet_entries_reason_check check (reason in (
  'referral_welcome', 'referral_reward', 'booking_spend', 'booking_refund', 'tier_cashback', 'tier_cashback_reversal',
  'gift_redeem', 'gift_spend', 'gift_refund'
));

alter table public.bookings add column if not exists gift_used int not null default 0;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_gift_used_check') then
    alter table public.bookings add constraint bookings_gift_used_check check (gift_used >= 0 and gift_used <= credit_used);
  end if;
end;
$$;

create or replace function public.wallet_gift_balance(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::int from public.wallet_entries
   where user_id = p_user and reason in ('gift_redeem', 'gift_spend', 'gift_refund');
$$;
create or replace function public.wallet_promo_balance(p_user uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::int from public.wallet_entries
   where user_id = p_user and reason not in ('gift_redeem', 'gift_spend', 'gift_refund');
$$;
revoke all on function public.wallet_gift_balance(uuid) from public, anon, authenticated;
revoke all on function public.wallet_promo_balance(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- RPC บัตรของขวัญ
-- ---------------------------------------------------------------

create or replace function public.create_gift_card(p_amount int, p_recipient text, p_message text, p_design text default 'sea')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_amount is null or p_amount < 500 or p_amount > 20000 or p_amount % 100 <> 0 then raise exception 'invalid_gift_amount'; end if;
  if char_length(coalesce(p_recipient, '')) > 60 or char_length(coalesce(p_message, '')) > 200 then
    raise exception 'invalid_gift_text';
  end if;
  if coalesce(p_design, 'sea') not in ('sea', 'mountain', 'city') then raise exception 'invalid_gift_design'; end if;
  if (select count(*) from public.gift_cards where buyer_id = v_uid and status = 'pending') >= 5 then
    raise exception 'too_many_pending_gifts';
  end if;
  insert into public.gift_cards (amount, buyer_id, recipient_name, message, design)
  values (p_amount, v_uid, btrim(coalesce(p_recipient, '')), btrim(coalesce(p_message, '')), coalesce(p_design, 'sea'))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.create_gift_card(int, text, text, text) from public, anon;
grant execute on function public.create_gift_card(int, text, text, text) to authenticated;

-- ชำระค่าบัตร (จำลอง) → สร้างโค้ด อายุ 3 ปี
create or replace function public.mock_pay_gift_card(p_id uuid, p_method text, p_simulate_fail boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_g    public.gift_cards%rowtype;
  v_code text;
  v_ref  text := 'MOCK-GC-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  v_try  int := 0;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_method not in ('promptpay', 'card') then raise exception 'invalid_method'; end if;
  select * into v_g from public.gift_cards where id = p_id and buyer_id = v_uid for update;
  if not found then raise exception 'gift_not_found'; end if;
  if v_g.status <> 'pending' then return jsonb_build_object('result', 'already_paid', 'code', v_g.code); end if;
  if p_simulate_fail then return jsonb_build_object('result', 'failed'); end if;

  -- ตัวอักษรที่อ่านไม่สับสน (ไม่มี 0 O 1 I)
  loop
    v_try := v_try + 1;
    select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
      into v_code from generate_series(1, 12);
    exit when not exists (select 1 from public.gift_cards where code = v_code) or v_try > 5;
  end loop;

  update public.gift_cards
     set status = 'active', code = v_code, payment_method = p_method, payment_ref = v_ref,
         paid_at = now(), expires_at = now() + interval '3 years'
   where id = v_g.id;
  return jsonb_build_object('result', 'paid', 'code', v_code, 'reference', v_ref);
end;
$$;
revoke all on function public.mock_pay_gift_card(uuid, text, boolean) from public, anon;
grant execute on function public.mock_pay_gift_card(uuid, text, boolean) to authenticated;

-- ยกเลิกบัตรที่ยังไม่ได้ชำระ
create or replace function public.cancel_gift_card(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.gift_cards set status = 'cancelled'
   where id = p_id and buyer_id = auth.uid() and status = 'pending';
  if not found then raise exception 'gift_not_found'; end if;
end;
$$;
revoke all on function public.cancel_gift_card(uuid) from public, anon;
grant execute on function public.cancel_gift_card(uuid) to authenticated;

-- รับบัตร: คืน { ok, amount } หรือ { ok: false, error } (ไม่ raise เพื่อให้บันทึกการเดาผิดได้)
-- เดาผิดเกิน 10 ครั้งต่อชั่วโมง → ล็อกชั่วคราว
create or replace function public.redeem_gift_card(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_g    public.gift_cards%rowtype;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if (select count(*) from public.gift_redeem_attempts where user_id = v_uid and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;

  select * into v_g from public.gift_cards where code = v_code for update;
  if not found then
    insert into public.gift_redeem_attempts (user_id) values (v_uid);
    return jsonb_build_object('ok', false, 'error', 'gift_not_found');
  end if;
  if v_g.status = 'redeemed' then return jsonb_build_object('ok', false, 'error', 'gift_already_redeemed'); end if;
  if v_g.status <> 'active' then return jsonb_build_object('ok', false, 'error', 'gift_not_found'); end if;
  if v_g.expires_at < now() then return jsonb_build_object('ok', false, 'error', 'gift_expired'); end if;

  update public.gift_cards set status = 'redeemed', redeemed_by = v_uid, redeemed_at = now() where id = v_g.id;
  insert into public.wallet_entries (user_id, amount, reason, gift_card_id)
  values (v_uid, v_g.amount, 'gift_redeem', v_g.id);

  if v_g.buyer_id <> v_uid then
    perform public.notify(v_g.buyer_id, 'gift_redeemed', 'บัตรของขวัญถูกใช้แล้ว',
      coalesce(nullif(v_g.recipient_name, ''), 'ผู้รับ') || ' รับบัตรของขวัญ ' || public.thb(v_g.amount) || ' ของคุณแล้ว', '/gifts');
  end if;
  return jsonb_build_object('ok', true, 'amount', v_g.amount);
end;
$$;
revoke all on function public.redeem_gift_card(text) from public, anon;
grant execute on function public.redeem_gift_card(text) to authenticated;

-- ยอดเครดิตแยกแบบ (หน้าจอง)
create or replace function public.my_wallet()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  return jsonb_build_object(
    'promo', public.wallet_promo_balance(v_uid),
    'gift', public.wallet_gift_balance(v_uid),
    'cap_pct', (public.referral_settings() ->> 'cap_pct')::int
  );
end;
$$;
revoke all on function public.my_wallet() from public, anon;
grant execute on function public.my_wallet() to authenticated;

-- ---------------------------------------------------------------
-- ยกเลิกการจอง: คืนบัตรของขวัญก่อน แล้วค่อยเครดิตโปรโมชัน (แทน trigger เดิม)
-- ---------------------------------------------------------------
create or replace function public.bookings_credit_return()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_back int;
  v_gift int;
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' or new.credit_used <= 0 then return new; end if;
  v_back := public.credit_returned(old.status, new.refund_amount, new.credit_used);
  v_gift := least(v_back, new.gift_used);
  if v_gift > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (new.user_id, v_gift, 'gift_refund', new.id)
    on conflict do nothing;
  end if;
  if v_back - v_gift > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (new.user_id, v_back - v_gift, 'booking_refund', new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

-- เครดิตคืนสมาชิก: นับส่วนที่จ่ายด้วยบัตรของขวัญเป็นเงินจริง (ไม่นับเฉพาะเครดิตโปรโมชัน)
create or replace function public.grant_tier_cashback(p_user uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r        record;
  v_from   date := (public.membership_settings() ->> 'cashback_from')::date;
  v_trips  int := 0;
  v_spend  int := 0;
  v_tier   jsonb;
  v_amount int;
  v_given  int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('wallet:' || p_user::text));
  for r in
    select b.id, b.total, b.credit_used, b.gift_used, b.departure
      from public.bookings b
     where b.user_id = p_user and b.status = 'paid' and b.departure < public.bkk_today()
     order by b.departure, b.created_at
  loop
    v_trips := v_trips + 1;
    v_spend := v_spend + r.total;
    continue when r.departure < v_from;
    continue when exists (select 1 from public.wallet_entries w where w.booking_id = r.id and w.reason = 'tier_cashback');
    v_tier := public.membership_tier(v_trips, v_spend);
    v_amount := floor((r.total - (r.credit_used - r.gift_used)) * (v_tier ->> 'cashback_pct')::int / 100.0)::int;
    if v_amount > 0 then
      insert into public.wallet_entries (user_id, amount, reason, booking_id)
      values (p_user, v_amount, 'tier_cashback', r.id)
      on conflict do nothing;
      v_given := v_given + v_amount;
    end if;
  end loop;
  return v_given;
end;
$$;
revoke all on function public.grant_tier_cashback(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- create_booking: ใช้เครดิตโปรโมชัน (ไม่เกินเพดาน) + บัตรของขวัญ (เต็มยอด) ลายเซ็นเดิม 9 พารามิเตอร์
-- ---------------------------------------------------------------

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
  v_promo_use   int := 0;
  v_gift_use    int := 0;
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

  -- เครดิต: โปรโมชันก่อน (ไม่เกิน cap_pct% ของยอด) แล้วเติมด้วยบัตรของขวัญ (ได้ถึงเต็มยอด)
  -- ล็อกต่อผู้ใช้ กันจองพร้อมกันสองรายการแล้วใช้เครดิตซ้ำ
  if coalesce(p_use_credit, false) then
    perform pg_advisory_xact_lock(hashtext('wallet:' || v_uid::text));
    v_promo_use := least(
      greatest(public.wallet_promo_balance(v_uid), 0),
      floor(v_total * (public.referral_settings() ->> 'cap_pct')::int / 100.0)::int
    );
    v_gift_use := least(greatest(public.wallet_gift_balance(v_uid), 0), v_total - v_promo_use);
    v_credit := v_promo_use + v_gift_use;
  end if;

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total,
     agency_id, commission_rate, commission, agency_payout, discount_pct, original_total,
     promo_id, promo_code, promo_discount, credit_used, gift_used)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone, v_total,
     v_tour.agency_id, v_rate, v_fee, v_total - v_fee, v_pct, v_full,
     v_promo.id, v_promo.code, v_disc, v_credit, v_gift_use)
  returning * into v_row;

  if v_promo_use > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (v_uid, -v_promo_use, 'booking_spend', v_row.id);
  end if;
  if v_gift_use > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (v_uid, -v_gift_use, 'gift_spend', v_row.id);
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
