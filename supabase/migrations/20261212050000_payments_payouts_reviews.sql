-- TourDee: ชำระเงิน (จำลอง) + รอบโอนเงินให้เอเจนซี + รีวิวจริง
-- รันหลัง 20261212040000_agencies.sql
-- วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์นี้ → Run
--
-- ระบบชำระเงินในไฟล์นี้เป็น "mockup" ไม่มีการตัดเงินจริง (provider = 'mock')
-- เมื่อต่อ payment gateway จริง (เช่น Omise) ให้ webhook เรียกฟังก์ชันแบบเดียวกับ mock_pay_booking
-- จาก Edge Function ด้วย service role แทนการให้แอปเรียกเอง

-- ผู้ใช้ที่ยังไม่ล็อกอิน (anon) ต้องเรียก is_admin() ได้ เพราะ policy อ่านเอเจนซีและทัวร์เรียกใช้
-- (ไม่มีข้อมูลรั่ว: สำหรับ anon ฟังก์ชันนี้คืน false เสมอ)
grant execute on function public.is_admin() to anon, authenticated;
-- ---------------------------------------------------------------
-- 1) การชำระเงิน
-- ---------------------------------------------------------------
alter table public.bookings
  add column if not exists payment_due_at timestamptz,
  add column if not exists paid_at        timestamptz,
  add column if not exists payment_method text check (payment_method in ('promptpay', 'card'));

-- การจองที่ค้างอยู่ก่อนหน้านี้ ให้เวลาจ่าย 1 วันนับจากตอนรัน migration
update public.bookings set payment_due_at = now() + interval '1 day'
 where status = 'pending' and payment_due_at is null;
alter table public.bookings alter column payment_due_at set default (now() + interval '30 minutes');

create table if not exists public.payments (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  amount     int  not null check (amount >= 0),
  method     text not null check (method in ('promptpay', 'card')),
  provider   text not null default 'mock',
  status     text not null check (status in ('succeeded', 'failed')),
  reference  text not null,
  created_at timestamptz not null default now()
);
create index if not exists payments_booking_id_idx on public.payments (booking_id);
alter table public.payments enable row level security;

drop policy if exists "payments: read own" on public.payments;
create policy "payments: read own" on public.payments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- คืนที่นั่งของการจองที่เลยเวลาชำระ (เรียกอัตโนมัติก่อนจองใหม่ และเรียกจากหลังบ้านได้)
create or replace function public.release_expired_bookings()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r       record;
  v_count int := 0;
begin
  for r in
    update public.bookings
       set status = 'cancelled'
     where status = 'pending' and payment_due_at < now()
    returning tour_id, departure, adults + children as people
  loop
    update public.tour_departures
       set seats_booked = greatest(seats_booked - r.people, 0)
     where tour_id = r.tour_id and departure = r.departure;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.release_expired_bookings() from public, anon;
grant execute on function public.release_expired_bookings() to authenticated;

-- ชำระเงินจำลอง: p_simulate_fail = true เพื่อทดสอบกรณีจ่ายไม่ผ่าน
-- คืนค่า { result: 'paid' | 'failed' | 'expired' | 'already_paid', reference }
create or replace function public.mock_pay_booking(
  p_booking       uuid,
  p_method        text,
  p_simulate_fail boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_b   public.bookings%rowtype;
  v_ref text := 'MOCK-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_method not in ('promptpay', 'card') then
    raise exception 'invalid_method';
  end if;

  select * into v_b from public.bookings where id = p_booking and user_id = v_uid for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_b.status = 'paid' then
    return jsonb_build_object('result', 'already_paid');
  end if;
  if v_b.status <> 'pending' then
    return jsonb_build_object('result', 'expired');
  end if;

  if v_b.payment_due_at is not null and v_b.payment_due_at < now() then
    update public.bookings set status = 'cancelled' where id = v_b.id;
    update public.tour_departures
       set seats_booked = greatest(seats_booked - (v_b.adults + v_b.children), 0)
     where tour_id = v_b.tour_id and departure = v_b.departure;
    return jsonb_build_object('result', 'expired');
  end if;

  insert into public.payments (booking_id, user_id, amount, method, status, reference)
  values (v_b.id, v_uid, v_b.total, p_method,
          case when p_simulate_fail then 'failed' else 'succeeded' end, v_ref);

  if p_simulate_fail then
    return jsonb_build_object('result', 'failed', 'reference', v_ref);
  end if;

  update public.bookings
     set status = 'paid', paid_at = now(), payment_method = p_method
   where id = v_b.id;
  return jsonb_build_object('result', 'paid', 'reference', v_ref);
end;
$$;
revoke all on function public.mock_pay_booking(uuid, text, boolean) from public, anon;
grant execute on function public.mock_pay_booking(uuid, text, boolean) to authenticated;

-- create_booking เวอร์ชันใหม่: คืนที่นั่งที่หมดเวลาชำระก่อนเช็กที่ว่าง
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

  select commission_rate into v_rate from public.agency_private where agency_id = v_tour.agency_id;
  v_rate  := coalesce(v_rate, 0);
  v_total := p_adults * v_tour.price + coalesce(p_children, 0) * v_tour.child_price;
  v_fee   := round(v_total * v_rate);

  update public.tour_departures
     set seats_booked = seats_booked + v_people
   where tour_id = p_tour_id and departure = p_departure;

  insert into public.bookings
    (user_id, tour_id, departure, adults, children, contact_name, contact_phone, total,
     agency_id, commission_rate, commission, agency_payout)
  values
    (v_uid, p_tour_id, p_departure, p_adults, coalesce(p_children, 0),
     trim(p_contact_name), p_contact_phone, v_total,
     v_tour.agency_id, v_rate, v_fee, v_total - v_fee)
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.create_booking(text, date, int, int, text, text) from public, anon;
grant execute on function public.create_booking(text, date, int, int, text, text) to authenticated;

-- ---------------------------------------------------------------
-- 2) รอบโอนเงินให้เอเจนซี
-- การจองที่ "ชำระแล้ว" และ "ถึงวันเดินทางแล้ว" จะนับเป็นยอดที่โอนได้
-- ผู้ดูแลสร้างรอบโอน → โอนเงินจริงนอกระบบ → กดบันทึกว่าโอนแล้ว พร้อมเลขอ้างอิง
-- ---------------------------------------------------------------
create table if not exists public.payouts (
  id             uuid primary key default gen_random_uuid(),
  agency_id      uuid not null references public.agencies (id),
  amount         int  not null check (amount >= 0),
  bookings_count int  not null check (bookings_count > 0),
  status         text not null default 'pending' check (status in ('pending', 'paid')),
  reference      text,
  created_at     timestamptz not null default now(),
  paid_at        timestamptz
);
create index if not exists payouts_agency_id_idx on public.payouts (agency_id, created_at desc);
alter table public.payouts enable row level security;

alter table public.bookings
  add column if not exists payout_id uuid references public.payouts (id);

drop policy if exists "payouts: read" on public.payouts;
create policy "payouts: read" on public.payouts
  for select to authenticated
  using ((select public.is_admin()) or (select public.is_agency_member(agency_id)));

create or replace function public.admin_create_payout(p_agency uuid)
returns public.payouts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amount int;
  v_count  int;
  v_row    public.payouts%rowtype;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;

  -- ล็อกการจองที่จะรวมเข้ารอบนี้ กันสร้างรอบซ้อนกัน
  perform 1 from public.bookings
   where agency_id = p_agency and status = 'paid' and departure <= current_date and payout_id is null
   for update;

  select coalesce(sum(agency_payout), 0), count(*) into v_amount, v_count
    from public.bookings
   where agency_id = p_agency and status = 'paid' and departure <= current_date and payout_id is null;

  if v_count = 0 then
    raise exception 'nothing_to_pay';
  end if;

  insert into public.payouts (agency_id, amount, bookings_count)
  values (p_agency, v_amount, v_count)
  returning * into v_row;

  update public.bookings set payout_id = v_row.id
   where agency_id = p_agency and status = 'paid' and departure <= current_date and payout_id is null;

  return v_row;
end;
$$;
revoke all on function public.admin_create_payout(uuid) from public, anon;
grant execute on function public.admin_create_payout(uuid) to authenticated;

create or replace function public.admin_mark_payout_paid(p_payout uuid, p_reference text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if char_length(trim(coalesce(p_reference, ''))) < 3 then
    raise exception 'reference_required';
  end if;
  update public.payouts
     set status = 'paid', reference = trim(p_reference), paid_at = now()
   where id = p_payout and status = 'pending';
  if not found then
    raise exception 'invalid_transition';
  end if;
end;
$$;
revoke all on function public.admin_mark_payout_paid(uuid, text) from public, anon;
grant execute on function public.admin_mark_payout_paid(uuid, text) to authenticated;

-- เปลี่ยนสถานะการจองจากหลังบ้าน (เวอร์ชันใหม่: ห้ามยกเลิกการจองที่รวมเข้ารอบโอนแล้ว)
create or replace function public.admin_set_booking_status(booking_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old       text;
  v_tour_id   text;
  v_departure date;
  v_people    int;
  v_agency    uuid;
  v_payout    uuid;
  v_admin     boolean := public.is_admin();
begin
  select status, tour_id, departure, adults + children, agency_id, payout_id
    into v_old, v_tour_id, v_departure, v_people, v_agency, v_payout
    from public.bookings
   where id = booking_id
   for update;
  if not found then
    raise exception 'booking_not_found';
  end if;

  if not v_admin and not (public.is_agency_member(v_agency) and new_status = 'cancelled' and v_old = 'pending') then
    raise exception 'not_admin';
  end if;

  if new_status = 'paid' and v_old = 'pending' then
    update public.bookings set status = 'paid', paid_at = now() where id = booking_id;
  elsif new_status = 'cancelled' and v_old in ('pending', 'paid') then
    if v_payout is not null then
      raise exception 'already_paid_out';
    end if;
    update public.bookings set status = 'cancelled' where id = booking_id;
    update public.tour_departures
       set seats_booked = greatest(seats_booked - v_people, 0)
     where tour_id = v_tour_id and departure = v_departure;
  else
    raise exception 'invalid_transition';
  end if;
end;
$$;
revoke all on function public.admin_set_booking_status(uuid, text) from public, anon;
grant execute on function public.admin_set_booking_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------
-- 3) รีวิวจริง (เขียนได้เฉพาะผู้ที่จองและชำระเงินแล้ว และถึงวันเดินทางแล้ว, 1 การจอง = 1 รีวิว)
-- ---------------------------------------------------------------
create table if not exists public.reviews (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings (id) on delete cascade,
  tour_id       text not null references public.tours (id) on delete cascade,
  agency_id     uuid not null references public.agencies (id),
  user_id       uuid not null references auth.users (id) on delete cascade,
  rating        int  not null check (rating between 1 and 5),
  comment       text not null default '' check (char_length(comment) <= 1000),
  reviewer_name text not null,
  created_at    timestamptz not null default now()
);
create index if not exists reviews_tour_id_idx on public.reviews (tour_id, created_at desc);
create index if not exists reviews_agency_id_idx on public.reviews (agency_id, created_at desc);
alter table public.reviews enable row level security;

drop policy if exists "reviews: public read" on public.reviews;
create policy "reviews: public read" on public.reviews
  for select to anon, authenticated
  using (true);

-- คะแนนเดิมในตาราง tours เป็นค่าตัวอย่าง: ล้างทิ้งแล้วคำนวณจากรีวิวจริงเท่านั้น
update public.tours t
   set rating  = coalesce((select round(avg(r.rating), 1) from public.reviews r where r.tour_id = t.id), 0),
       reviews = (select count(*) from public.reviews r where r.tour_id = t.id);

create or replace function public.submit_review(p_booking uuid, p_rating int, p_comment text)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_b    public.bookings%rowtype;
  v_name text;
  v_row  public.reviews%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'invalid_rating';
  end if;

  select * into v_b from public.bookings where id = p_booking and user_id = v_uid;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_b.status <> 'paid' then
    raise exception 'not_paid';
  end if;
  if v_b.departure > current_date then
    raise exception 'trip_not_started';
  end if;
  if exists (select 1 from public.reviews where booking_id = p_booking) then
    raise exception 'already_reviewed';
  end if;

  -- แสดงชื่อแบบย่อ เช่น "สมชาย ใ." เพื่อความเป็นส่วนตัว
  v_name := split_part(trim(v_b.contact_name), ' ', 1);
  if split_part(trim(v_b.contact_name), ' ', 2) <> '' then
    v_name := v_name || ' ' || left(split_part(trim(v_b.contact_name), ' ', 2), 1) || '.';
  end if;

  insert into public.reviews (booking_id, tour_id, agency_id, user_id, rating, comment, reviewer_name)
  values (v_b.id, v_b.tour_id, v_b.agency_id, v_uid, p_rating, trim(coalesce(p_comment, '')), v_name)
  returning * into v_row;

  update public.tours
     set rating  = (select round(avg(rating), 1) from public.reviews where tour_id = v_b.tour_id),
         reviews = (select count(*) from public.reviews where tour_id = v_b.tour_id)
   where id = v_b.tour_id;

  return v_row;
end;
$$;
revoke all on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;
