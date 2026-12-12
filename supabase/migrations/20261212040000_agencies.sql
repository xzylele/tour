-- TourDee: แอปรวมทัวร์จากหลายเอเจนซี (marketplace)
-- ต้องรันหลัง migrations ก่อนหน้าทั้งหมด (รวม 20261212030000_tour_images.sql)
-- วิธีใช้: Supabase Dashboard → SQL Editor → วางทั้งไฟล์นี้ → Run
--
-- หลักการ
-- - เอเจนซีสมัครเองผ่านแอป (apply_agency) แล้วรอผู้ดูแลแพลตฟอร์มอนุมัติ (admin_review_agency)
-- - เอเจนซีที่อนุมัติแล้วเพิ่ม/แก้ทัวร์และรอบเดินทางของตัวเองได้ทันที ไม่ต้องรอตรวจ
-- - ลูกค้าจ่ายเงินให้แพลตฟอร์ม; ทุกการจองบันทึกค่าคอมมิชชันและยอดที่ต้องโอนให้เอเจนซีไว้ ณ ตอนจอง
-- - ทัวร์เดิมทั้งหมดย้ายไปอยู่ใต้เอเจนซี "TourDee Official" ของแพลตฟอร์มเอง

-- ---------------------------------------------------------------
-- เอเจนซี (ข้อมูลที่ลูกค้าเห็นได้)
-- ---------------------------------------------------------------
create table if not exists public.agencies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 2 and 80),
  description text not null default '',
  status      text not null default 'pending'
              check (status in ('pending', 'approved', 'rejected', 'suspended')),
  created_at  timestamptz not null default now()
);

-- ข้อมูลภายใน: เห็นเฉพาะสมาชิกเอเจนซีนั้นและผู้ดูแลแพลตฟอร์ม
create table if not exists public.agency_private (
  agency_id       uuid primary key references public.agencies (id) on delete cascade,
  phone           text not null check (phone ~ '^[0-9]{9,10}$'),
  email           text not null check (email ~ '^\S+@\S+\.\S+$'),
  license_no      text not null check (char_length(license_no) between 3 and 40), -- ใบอนุญาตประกอบธุรกิจนำเที่ยว
  commission_rate numeric(4, 3) not null default 0.100
                  check (commission_rate >= 0 and commission_rate <= 0.5),
  review_note     text,
  approved_at     timestamptz
);

-- สมาชิกของเอเจนซี (ตอนนี้ผู้ใช้ 1 คนอยู่ได้ 1 เอเจนซี)
create table if not exists public.agency_members (
  agency_id  uuid not null references public.agencies (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);
create unique index if not exists agency_members_one_per_user on public.agency_members (user_id);

alter table public.agencies enable row level security;
alter table public.agency_private enable row level security;
alter table public.agency_members enable row level security;

-- เอเจนซีของแพลตฟอร์มเอง (id คงที่ ใช้เป็นค่าเริ่มต้นของทัวร์ที่ไม่ได้ระบุเอเจนซี)
insert into public.agencies (id, name, description, status)
values ('00000000-0000-0000-0000-000000000001', 'TourDee Official',
        'ทัวร์ที่จัดโดยทีม TourDee', 'approved')
on conflict (id) do nothing;
insert into public.agency_private (agency_id, phone, email, license_no, commission_rate, approved_at)
values ('00000000-0000-0000-0000-000000000001', '0000000000', 'official@tourdee.app', 'TOURDEE', 0, now())
on conflict (agency_id) do nothing;

-- ---------------------------------------------------------------
-- ฟังก์ชันช่วยเช็กสิทธิ์ (security definer เพื่อไม่ให้ policy วนเรียกกันเอง)
-- ---------------------------------------------------------------
create or replace function public.is_agency_member(p_agency uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.agency_members
     where agency_id = p_agency and user_id = (select auth.uid())
  );
$$;

create or replace function public.agency_is_approved(p_agency uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.agencies where id = p_agency and status = 'approved');
$$;

-- ผู้ใช้ที่ยังไม่ล็อกอิน (anon) ต้องเรียก is_admin() ได้ เพราะ policy อ่านเอเจนซีและทัวร์เรียกใช้
-- (ไม่มีข้อมูลรั่ว: สำหรับ anon ฟังก์ชันนี้คืน false เสมอ)
grant execute on function public.is_admin() to anon, authenticated;

revoke all on function public.is_agency_member(uuid) from public;
revoke all on function public.agency_is_approved(uuid) from public;
grant execute on function public.is_agency_member(uuid) to anon, authenticated;
grant execute on function public.agency_is_approved(uuid) to anon, authenticated;

-- ---------------------------------------------------------------
-- สิทธิ์ตารางเอเจนซี
-- ---------------------------------------------------------------
drop policy if exists "agencies: read" on public.agencies;
create policy "agencies: read" on public.agencies
  for select to anon, authenticated
  using (
    status = 'approved'
    or (select public.is_agency_member(id))
    or (select public.is_admin())
  );

-- สมาชิกแก้ชื่อและคำอธิบายได้ (สถานะเปลี่ยนได้ผ่าน admin_review_agency เท่านั้น)
drop policy if exists "agencies: member update" on public.agencies;
create policy "agencies: member update" on public.agencies
  for update to authenticated
  using ((select public.is_agency_member(id)))
  with check ((select public.is_agency_member(id)));
revoke update on public.agencies from anon, authenticated;
grant update (name, description) on public.agencies to authenticated;

drop policy if exists "agency_private: read" on public.agency_private;
create policy "agency_private: read" on public.agency_private
  for select to authenticated
  using ((select public.is_agency_member(agency_id)) or (select public.is_admin()));

drop policy if exists "agency_private: member update" on public.agency_private;
create policy "agency_private: member update" on public.agency_private
  for update to authenticated
  using ((select public.is_agency_member(agency_id)))
  with check ((select public.is_agency_member(agency_id)));
revoke update on public.agency_private from anon, authenticated;
grant update (phone, email, license_no) on public.agency_private to authenticated;

drop policy if exists "agency_members: read" on public.agency_members;
create policy "agency_members: read" on public.agency_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_agency_member(agency_id))
    or (select public.is_admin())
  );

-- สมัครเป็นเอเจนซี: สร้างเอเจนซี (รออนุมัติ) + ตั้งผู้สมัครเป็นเจ้าของ
create or replace function public.apply_agency(
  p_name        text,
  p_description text,
  p_phone       text,
  p_email       text,
  p_license_no  text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if exists (select 1 from public.agency_members where user_id = v_uid) then
    raise exception 'already_member';
  end if;

  insert into public.agencies (name, description, status)
  values (trim(p_name), trim(coalesce(p_description, '')), 'pending')
  returning id into v_id;

  insert into public.agency_private (agency_id, phone, email, license_no)
  values (v_id, p_phone, lower(trim(p_email)), upper(trim(p_license_no)));

  insert into public.agency_members (agency_id, user_id, role) values (v_id, v_uid, 'owner');
  return v_id;
end;
$$;

revoke all on function public.apply_agency(text, text, text, text, text) from public, anon;
grant execute on function public.apply_agency(text, text, text, text, text) to authenticated;

-- ผู้ดูแลแพลตฟอร์ม: อนุมัติ / ปฏิเสธ / ระงับ และตั้งค่าคอมมิชชัน
create or replace function public.admin_review_agency(
  p_agency     uuid,
  p_status     text,
  p_commission numeric,
  p_note       text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if p_status not in ('pending', 'approved', 'rejected', 'suspended') then
    raise exception 'invalid_status';
  end if;

  update public.agencies set status = p_status where id = p_agency;
  if not found then
    raise exception 'agency_not_found';
  end if;

  update public.agency_private
     set commission_rate = coalesce(p_commission, commission_rate),
         review_note     = p_note,
         approved_at     = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end
   where agency_id = p_agency;
end;
$$;

revoke all on function public.admin_review_agency(uuid, text, numeric, text) from public, anon;
grant execute on function public.admin_review_agency(uuid, text, numeric, text) to authenticated;

-- ---------------------------------------------------------------
-- ทัวร์เป็นของเอเจนซี
-- ---------------------------------------------------------------
alter table public.tours
  add column if not exists agency_id uuid references public.agencies (id);
update public.tours set agency_id = '00000000-0000-0000-0000-000000000001' where agency_id is null;
alter table public.tours
  alter column agency_id set default '00000000-0000-0000-0000-000000000001',
  alter column agency_id set not null;
create index if not exists tours_agency_id_idx on public.tours (agency_id);

-- ลูกค้าเห็นเฉพาะทัวร์ที่เผยแพร่ ของเอเจนซีที่อนุมัติแล้ว
drop policy if exists "tours: read published" on public.tours;
create policy "tours: read published" on public.tours
  for select to anon, authenticated
  using (is_published and (select public.agency_is_approved(agency_id)));

-- สมาชิกเอเจนซีจัดการทัวร์ของตัวเอง (เพิ่ม/แก้ได้เมื่อเอเจนซีอนุมัติแล้ว)
drop policy if exists "tours: agency read own" on public.tours;
create policy "tours: agency read own" on public.tours
  for select to authenticated
  using ((select public.is_agency_member(agency_id)));

drop policy if exists "tours: agency insert" on public.tours;
create policy "tours: agency insert" on public.tours
  for insert to authenticated
  with check (
    (select public.is_agency_member(agency_id)) and (select public.agency_is_approved(agency_id))
  );

drop policy if exists "tours: agency update" on public.tours;
create policy "tours: agency update" on public.tours
  for update to authenticated
  using ((select public.is_agency_member(agency_id)))
  with check (
    (select public.is_agency_member(agency_id)) and (select public.agency_is_approved(agency_id))
  );

drop policy if exists "tours: agency delete unbooked" on public.tours;
create policy "tours: agency delete unbooked" on public.tours
  for delete to authenticated
  using (
    (select public.is_agency_member(agency_id))
    and not exists (select 1 from public.bookings b where b.tour_id = tours.id)
  );

-- ---------------------------------------------------------------
-- รอบเดินทาง
-- ---------------------------------------------------------------
create or replace function public.tour_agency(p_tour text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select agency_id from public.tours where id = p_tour;
$$;
revoke all on function public.tour_agency(text) from public;
grant execute on function public.tour_agency(text) to anon, authenticated;

drop policy if exists "departures: read published" on public.tour_departures;
create policy "departures: read published" on public.tour_departures
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.tours t
       where t.id = tour_id and t.is_published and (select public.agency_is_approved(t.agency_id))
    )
  );

drop policy if exists "departures: agency read own" on public.tour_departures;
create policy "departures: agency read own" on public.tour_departures
  for select to authenticated
  using ((select public.is_agency_member(public.tour_agency(tour_id))));

drop policy if exists "departures: agency insert" on public.tour_departures;
create policy "departures: agency insert" on public.tour_departures
  for insert to authenticated
  with check (
    seats_booked = 0
    and (select public.is_agency_member(public.tour_agency(tour_id)))
    and (select public.agency_is_approved(public.tour_agency(tour_id)))
  );

drop policy if exists "departures: agency update" on public.tour_departures;
create policy "departures: agency update" on public.tour_departures
  for update to authenticated
  using ((select public.is_agency_member(public.tour_agency(tour_id))))
  with check ((select public.is_agency_member(public.tour_agency(tour_id))));

drop policy if exists "departures: agency delete empty" on public.tour_departures;
create policy "departures: agency delete empty" on public.tour_departures
  for delete to authenticated
  using (seats_booked = 0 and (select public.is_agency_member(public.tour_agency(tour_id))));

-- ---------------------------------------------------------------
-- การจอง: บันทึกเอเจนซี ค่าคอมมิชชัน และยอดที่ต้องโอนให้เอเจนซี ณ ตอนจอง
-- ---------------------------------------------------------------
alter table public.bookings
  add column if not exists agency_id       uuid references public.agencies (id),
  add column if not exists commission_rate numeric(4, 3) not null default 0,
  add column if not exists commission      int not null default 0,
  add column if not exists agency_payout   int not null default 0;

update public.bookings b
   set agency_id = t.agency_id, agency_payout = b.total
  from public.tours t
 where t.id = b.tour_id and b.agency_id is null;

create index if not exists bookings_agency_id_idx on public.bookings (agency_id, departure);

drop policy if exists "bookings: agency read own" on public.bookings;
create policy "bookings: agency read own" on public.bookings
  for select to authenticated
  using ((select public.is_agency_member(agency_id)));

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

-- เปลี่ยนสถานะการจองจากหลังบ้าน
-- ผู้ดูแลแพลตฟอร์ม: pending → paid, pending/paid → cancelled (แพลตฟอร์มเป็นคนถือเงิน จึงคืนเงินได้)
-- เอเจนซี: ยกเลิกได้เฉพาะการจองของตัวเองที่ยังไม่ชำระเงิน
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
  v_admin     boolean := public.is_admin();
begin
  select status, tour_id, departure, adults + children, agency_id
    into v_old, v_tour_id, v_departure, v_people, v_agency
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
    update public.bookings set status = 'paid' where id = booking_id;
  elsif new_status = 'cancelled' and v_old in ('pending', 'paid') then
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
