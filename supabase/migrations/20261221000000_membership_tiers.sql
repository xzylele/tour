-- TourDee: ระดับสมาชิก + เครดิตคืนหลังเดินทาง
-- ระดับนับจาก "ทริปที่เดินทางแล้ว" = การจองที่ชำระแล้ว และวันเดินทางผ่านไปแล้ว (ไม่ต้องรอไกด์สแกน)
--   ขึ้นระดับเมื่อถึงจำนวนทริป "หรือ" ยอดใช้จ่ายรวม อย่างใดอย่างหนึ่ง
-- สิทธิ์: เครดิตคืน x% ของ "เงินที่จ่ายจริง" (total - credit_used) เข้ากระเป๋าหลังเดินทาง
--   แพลตฟอร์มจ่ายเอง ไม่กระทบยอดโอนให้เอเจนซี ให้เฉพาะทริปที่ออกเดินทางตั้งแต่ cashback_from
-- ให้เครดิตแบบ lazy: ตอนเรียก my_membership() (เปิดหน้าบัญชี/หน้าจอง) ไม่ต้องตั้ง cron
-- แก้ตัวเลขได้ที่ membership_settings()

create or replace function public.membership_settings()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'cashback_from', '2026-12-17',
    'tiers', jsonb_build_array(
      jsonb_build_object('key', 'member',   'name', 'สมาชิก',  'min_trips', 0,  'min_spend', 0,      'cashback_pct', 1),
      jsonb_build_object('key', 'silver',   'name', 'ซิลเวอร์', 'min_trips', 2,  'min_spend', 10000,  'cashback_pct', 2),
      jsonb_build_object('key', 'gold',     'name', 'โกลด์',   'min_trips', 5,  'min_spend', 40000,  'cashback_pct', 3),
      jsonb_build_object('key', 'platinum', 'name', 'แพลทินัม', 'min_trips', 10, 'min_spend', 100000, 'cashback_pct', 5)
    )
  );
$$;
grant execute on function public.membership_settings() to anon, authenticated;

-- ระดับสูงสุดที่ถึงเกณฑ์ (ทริป หรือ ยอดใช้จ่าย)
create or replace function public.membership_tier(p_trips int, p_spend int)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select t
    from jsonb_array_elements(public.membership_settings() -> 'tiers') with ordinality as x(t, i)
   where p_trips >= (t ->> 'min_trips')::int or p_spend >= (t ->> 'min_spend')::int
   order by i desc
   limit 1;
$$;
grant execute on function public.membership_tier(int, int) to anon, authenticated;

-- เหตุผลใหม่ในกระเป๋า
alter table public.wallet_entries drop constraint if exists wallet_entries_reason_check;
alter table public.wallet_entries add constraint wallet_entries_reason_check check (reason in (
  'referral_welcome', 'referral_reward', 'booking_spend', 'booking_refund', 'tier_cashback', 'tier_cashback_reversal'
));

-- ให้เครดิตคืนของทริปที่เดินทางแล้วและยังไม่ได้รับ (ซ้ำไม่ได้: unique (booking_id, reason))
-- ระดับของแต่ละทริปคิดจากจำนวนทริป/ยอดสะสมถึงทริปนั้น (รวมทริปนั้นด้วย) เรียงตามวันเดินทาง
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
    select b.id, b.total, b.credit_used, b.departure
      from public.bookings b
     where b.user_id = p_user and b.status = 'paid' and b.departure < public.bkk_today()
     order by b.departure, b.created_at
  loop
    v_trips := v_trips + 1;
    v_spend := v_spend + r.total;
    continue when r.departure < v_from;
    continue when exists (select 1 from public.wallet_entries w where w.booking_id = r.id and w.reason = 'tier_cashback');
    v_tier := public.membership_tier(v_trips, v_spend);
    v_amount := floor((r.total - r.credit_used) * (v_tier ->> 'cashback_pct')::int / 100.0)::int;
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

-- ข้อมูลหน้า "ระดับสมาชิก" (และให้เครดิตคืนที่ค้างก่อนคืนค่า)
create or replace function public.my_membership()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_new   int;
  v_trips int;
  v_spend int;
  v_tier  jsonb;
  v_next  jsonb;
  v_s     jsonb := public.membership_settings();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  v_new := public.grant_tier_cashback(v_uid);

  select count(*), coalesce(sum(total), 0) into v_trips, v_spend
    from public.bookings
   where user_id = v_uid and status = 'paid' and departure < public.bkk_today();
  v_tier := public.membership_tier(v_trips, v_spend);
  select t into v_next
    from jsonb_array_elements(v_s -> 'tiers') as x(t)
   where (t ->> 'min_trips')::int > v_trips and (t ->> 'min_spend')::int > v_spend
   order by (t ->> 'min_trips')::int
   limit 1;

  return jsonb_build_object(
    'trips', v_trips,
    'spend', v_spend,
    'tier', v_tier,
    'next', v_next,
    'tiers', v_s -> 'tiers',
    'cashback_from', v_s ->> 'cashback_from',
    'new_cashback', v_new,
    'cashback_total', (select coalesce(sum(amount), 0) from public.wallet_entries
                        where user_id = v_uid and reason in ('tier_cashback', 'tier_cashback_reversal')),
    'balance', public.wallet_balance(v_uid),
    'cap_pct', (public.referral_settings() ->> 'cap_pct')::int
  );
end;
$$;
revoke all on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- การจองที่ได้เครดิตคืนไปแล้วถูกยกเลิกภายหลัง (เช่น ผู้ดูแลคืนเงิน) → ดึงเครดิตคืนกลับ
create or replace function public.bookings_cashback_reversal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount int;
begin
  if new.status <> 'cancelled' or old.status <> 'paid' then return new; end if;
  select amount into v_amount from public.wallet_entries where booking_id = new.id and reason = 'tier_cashback';
  if v_amount is not null and v_amount > 0 then
    insert into public.wallet_entries (user_id, amount, reason, booking_id)
    values (new.user_id, -v_amount, 'tier_cashback_reversal', new.id)
    on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists bookings_cashback_reversal on public.bookings;
create trigger bookings_cashback_reversal
  after update of status on public.bookings
  for each row execute function public.bookings_cashback_reversal();
