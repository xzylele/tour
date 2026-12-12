-- TourDee: คืนที่นั่งอัตโนมัติ (cron) + ยกเลิกและคืนเงิน + เครื่องมือเอเจนซี
-- (เชิญพนักงาน, แก้ข้อมูลเอเจนซี, อัปโหลดรูปทัวร์) + โปรไฟล์เอเจนซีสาธารณะ
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261213000000 (รันซ้ำได้)

-- ---------------------------------------------------------------
-- 1) คืนที่นั่งของการจองที่เลยเวลาชำระ ทุก 5 นาที (pg_cron)
-- ---------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'release-expired-bookings') then
    perform cron.unschedule('release-expired-bookings');
  end if;
  perform cron.schedule('release-expired-bookings', '*/5 * * * *', 'select public.release_expired_bookings()');
end;
$$;

-- ---------------------------------------------------------------
-- 2) นโยบายยกเลิก (เอเจนซีเลือก 1 ใน 3 แบบ) และการคืนเงิน
--    flexible : ก่อนเดินทาง ≥ 7 วัน คืน 100%, ≥ 1 วัน คืน 50%
--    moderate : ก่อนเดินทาง ≥ 14 วัน คืน 100%, ≥ 7 วัน คืน 50%   (ค่าเริ่มต้น)
--    strict   : ก่อนเดินทาง ≥ 30 วัน คืน 100%, ≥ 14 วัน คืน 50%
--    นอกนั้นไม่คืนเงิน, วันเดินทางแล้วหรือเช็กอินแล้วยกเลิกไม่ได้
--    ส่วนที่ไม่คืน: แพลตฟอร์มหักคอมมิชชันตามอัตราเดิม ที่เหลือโอนให้เอเจนซีตามรอบโอนปกติ
--    ต้องตรงกับ src/lib/refunds.ts
-- ---------------------------------------------------------------
alter table public.agencies
  add column if not exists cancel_policy text not null default 'moderate';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'agencies_cancel_policy_check') then
    alter table public.agencies
      add constraint agencies_cancel_policy_check check (cancel_policy in ('flexible', 'moderate', 'strict'));
  end if;
end;
$$;

alter table public.bookings
  add column if not exists refund_amount int,
  add column if not exists refund_pct    smallint,
  add column if not exists refunded_at   timestamptz,
  add column if not exists cancelled_by  text check (cancelled_by in ('customer', 'agency', 'platform', 'system'));

-- การจองที่จ่ายแล้วถูกผู้ดูแลยกเลิกก่อนหน้านี้ ถือว่าคืนเงินเต็มจำนวน (กันไม่ให้ถูกนับเป็นยอดโอนให้เอเจนซี)
update public.bookings
   set refund_amount = total, refund_pct = 100, refunded_at = coalesce(refunded_at, now()),
       commission = 0, agency_payout = 0, cancelled_by = coalesce(cancelled_by, 'platform')
 where status = 'cancelled' and paid_at is not null and refund_amount is null;

alter table public.payments
  add column if not exists kind text not null default 'charge';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_kind_check') then
    alter table public.payments add constraint payments_kind_check check (kind in ('charge', 'refund'));
  end if;
end;
$$;

create or replace function public.refund_pct(p_policy text, p_days int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case p_policy
    when 'flexible' then case when p_days >= 7  then 100 when p_days >= 1  then 50 else 0 end
    when 'strict'   then case when p_days >= 30 then 100 when p_days >= 14 then 50 else 0 end
    else                 case when p_days >= 14 then 100 when p_days >= 7  then 50 else 0 end
  end;
$$;
grant execute on function public.refund_pct(text, int) to anon, authenticated;

-- ลูกค้ายกเลิกการจองที่ชำระแล้ว: p_commit=false = ดูยอดที่จะได้คืนก่อน
-- คืนค่า { policy, days, refund_pct, refund_amount, total, committed }
create or replace function public.cancel_paid_booking(p_booking uuid, p_commit boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_b      public.bookings%rowtype;
  v_policy text;
  v_days   int;
  v_pct    int;
  v_refund int;
  v_kept   int;
  v_fee    int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_b from public.bookings where id = p_booking and user_id = v_uid for update;
  if not found then
    raise exception 'booking_not_found';
  end if;
  if v_b.status <> 'paid' then
    raise exception 'invalid_transition';
  end if;
  if v_b.checked_in_at is not null then
    raise exception 'already_checked_in';
  end if;
  if v_b.payout_id is not null then
    raise exception 'already_paid_out';
  end if;

  v_days := v_b.departure - public.bkk_today();
  if v_days < 1 then
    raise exception 'departure_closed';
  end if;

  select cancel_policy into v_policy from public.agencies where id = v_b.agency_id;
  v_policy := coalesce(v_policy, 'moderate');
  v_pct    := public.refund_pct(v_policy, v_days);
  v_refund := round(v_b.total * v_pct / 100.0);

  if p_commit then
    v_kept := v_b.total - v_refund;
    v_fee  := round(v_kept * coalesce(v_b.commission_rate, 0));

    update public.bookings
       set status = 'cancelled', cancelled_by = 'customer',
           refund_amount = v_refund, refund_pct = v_pct, refunded_at = now(),
           commission = v_fee, agency_payout = v_kept - v_fee
     where id = v_b.id;

    update public.tour_departures
       set seats_booked = greatest(seats_booked - (v_b.adults + v_b.children), 0)
     where tour_id = v_b.tour_id and departure = v_b.departure;

    if v_refund > 0 then
      insert into public.payments (booking_id, user_id, amount, method, provider, status, reference, kind)
      values (v_b.id, v_uid, v_refund, coalesce(v_b.payment_method, 'card'), 'mock', 'succeeded',
              'MOCK-RF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), 'refund');
    end if;
  end if;

  return jsonb_build_object(
    'policy', v_policy, 'days', v_days, 'refund_pct', v_pct,
    'refund_amount', v_refund, 'total', v_b.total, 'committed', p_commit
  );
end;
$$;
revoke all on function public.cancel_paid_booking(uuid, boolean) from public, anon;
grant execute on function public.cancel_paid_booking(uuid, boolean) to authenticated;

-- หลังบ้านยกเลิก: ผู้ดูแลยกเลิกการจองที่จ่ายแล้ว = คืนเงินเต็มจำนวน (เช่น ทัวร์ถูกยกเลิก)
create or replace function public.admin_set_booking_status(booking_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b     public.bookings%rowtype;
  v_admin boolean := public.is_admin();
begin
  select * into v_b from public.bookings b where b.id = booking_id for update;
  if not found then
    raise exception 'booking_not_found';
  end if;

  if not v_admin and not (public.is_agency_member(v_b.agency_id) and new_status = 'cancelled' and v_b.status = 'pending') then
    raise exception 'not_admin';
  end if;

  if new_status = 'paid' and v_b.status = 'pending' then
    update public.bookings set status = 'paid', paid_at = now() where id = v_b.id;
  elsif new_status = 'cancelled' and v_b.status in ('pending', 'paid') then
    if v_b.payout_id is not null then
      raise exception 'already_paid_out';
    end if;
    if v_b.status = 'paid' then
      update public.bookings
         set status = 'cancelled', cancelled_by = 'platform',
             refund_amount = total, refund_pct = 100, refunded_at = now(), commission = 0, agency_payout = 0
       where id = v_b.id;
      insert into public.payments (booking_id, user_id, amount, method, provider, status, reference, kind)
      values (v_b.id, v_b.user_id, v_b.total, coalesce(v_b.payment_method, 'card'), 'mock', 'succeeded',
              'MOCK-RF-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), 'refund');
    else
      update public.bookings
         set status = 'cancelled', cancelled_by = case when v_admin then 'platform' else 'agency' end
       where id = v_b.id;
    end if;
    update public.tour_departures
       set seats_booked = greatest(seats_booked - (v_b.adults + v_b.children), 0)
     where tour_id = v_b.tour_id and departure = v_b.departure;
  else
    raise exception 'invalid_transition';
  end if;
end;
$$;
revoke all on function public.admin_set_booking_status(uuid, text) from public, anon;
grant execute on function public.admin_set_booking_status(uuid, text) to authenticated;

-- รอบโอนเงิน: รวมส่วนที่ไม่คืนของการจองที่ลูกค้ายกเลิกด้วย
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

  perform 1 from public.bookings
   where agency_id = p_agency and payout_id is null and departure <= current_date
     and (status = 'paid' or (status = 'cancelled' and paid_at is not null and agency_payout > 0))
   for update;

  select coalesce(sum(agency_payout), 0), count(*) into v_amount, v_count
    from public.bookings
   where agency_id = p_agency and payout_id is null and departure <= current_date
     and (status = 'paid' or (status = 'cancelled' and paid_at is not null and agency_payout > 0));

  if v_count = 0 then
    raise exception 'nothing_to_pay';
  end if;

  insert into public.payouts (agency_id, amount, bookings_count)
  values (p_agency, v_amount, v_count)
  returning * into v_row;

  update public.bookings set payout_id = v_row.id
   where agency_id = p_agency and payout_id is null and departure <= current_date
     and (status = 'paid' or (status = 'cancelled' and paid_at is not null and agency_payout > 0));

  return v_row;
end;
$$;
revoke all on function public.admin_create_payout(uuid) from public, anon;
grant execute on function public.admin_create_payout(uuid) to authenticated;

-- ---------------------------------------------------------------
-- 3) เจ้าของ vs พนักงาน: แก้ข้อมูลเอเจนซีและจัดการพนักงานได้เฉพาะเจ้าของ
--    พนักงานจัดการทัวร์ รอบเดินทาง การจอง และเช็กอินได้เหมือนเจ้าของ
-- ---------------------------------------------------------------
create or replace function public.is_agency_owner(p_agency uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.agency_members
     where agency_id = p_agency and user_id = (select auth.uid()) and role = 'owner'
  );
$$;
revoke all on function public.is_agency_owner(uuid) from public;
grant execute on function public.is_agency_owner(uuid) to authenticated;

drop policy if exists "agencies: member update" on public.agencies;
drop policy if exists "agencies: owner update" on public.agencies;
create policy "agencies: owner update" on public.agencies
  for update to authenticated
  using ((select public.is_agency_owner(id)))
  with check ((select public.is_agency_owner(id)));
revoke update on public.agencies from anon, authenticated;
grant update (name, description, cancel_policy) on public.agencies to authenticated;

drop policy if exists "agency_private: member update" on public.agency_private;
drop policy if exists "agency_private: owner update" on public.agency_private;
create policy "agency_private: owner update" on public.agency_private
  for update to authenticated
  using ((select public.is_agency_owner(agency_id)))
  with check ((select public.is_agency_owner(agency_id)));
revoke update on public.agency_private from anon, authenticated;
grant update (phone, email, license_no) on public.agency_private to authenticated;

-- เชิญพนักงานด้วยรหัส 8 ตัว (ใช้ได้ครั้งเดียว หมดอายุใน 7 วัน) ไม่ต้องส่งอีเมล
create table if not exists public.agency_invites (
  code       text primary key,
  agency_id  uuid not null references public.agencies (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_by    uuid references auth.users (id) on delete set null,
  used_at    timestamptz
);
alter table public.agency_invites enable row level security;

drop policy if exists "agency_invites: owner read" on public.agency_invites;
create policy "agency_invites: owner read" on public.agency_invites
  for select to authenticated
  using ((select public.is_agency_owner(agency_id)) or (select public.is_admin()));

create or replace function public.agency_create_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid;
  v_code   text;
begin
  select agency_id into v_agency from public.agency_members where user_id = auth.uid() and role = 'owner';
  if v_agency is null then
    raise exception 'not_owner';
  end if;
  if not public.agency_is_approved(v_agency) then
    raise exception 'agency_not_approved';
  end if;
  -- ไม่ใช้ตัวที่สับสนกันง่าย (0/O, 1/I)
  v_code := translate(upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), '01', '89');
  insert into public.agency_invites (code, agency_id, created_by) values (v_code, v_agency, auth.uid());
  return v_code;
end;
$$;
revoke all on function public.agency_create_invite() from public, anon;
grant execute on function public.agency_create_invite() to authenticated;

create or replace function public.agency_revoke_invite(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.agency_invites
   where code = upper(trim(p_code)) and used_by is null and public.is_agency_owner(agency_id);
  if not found then
    raise exception 'invite_invalid';
  end if;
end;
$$;
revoke all on function public.agency_revoke_invite(text) from public, anon;
grant execute on function public.agency_revoke_invite(text) to authenticated;

-- ผู้ใช้ที่ได้รับรหัสกดเข้าร่วมเอง → เป็นพนักงาน (staff)
create or replace function public.accept_agency_invite(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_inv public.agency_invites%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if exists (select 1 from public.agency_members where user_id = v_uid) then
    raise exception 'already_member';
  end if;

  select * into v_inv from public.agency_invites
   where code = upper(trim(coalesce(p_code, ''))) and used_by is null and expires_at > now()
   for update;
  if not found then
    raise exception 'invite_invalid';
  end if;

  insert into public.agency_members (agency_id, user_id, role) values (v_inv.agency_id, v_uid, 'staff');
  update public.agency_invites set used_by = v_uid, used_at = now() where code = v_inv.code;
  return v_inv.agency_id;
end;
$$;
revoke all on function public.accept_agency_invite(text) from public, anon;
grant execute on function public.accept_agency_invite(text) to authenticated;

-- รายชื่อสมาชิกเอเจนซีของตัวเอง (พร้อมอีเมล ซึ่งอยู่ใน auth.users)
create or replace function public.agency_list_members()
returns table (user_id uuid, role text, email text, joined_at timestamptz, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.role, u.email::text, m.created_at, m.user_id = auth.uid()
    from public.agency_members m
    join auth.users u on u.id = m.user_id
   where m.agency_id = (select me.agency_id from public.agency_members me where me.user_id = auth.uid())
   order by (m.role = 'owner') desc, m.created_at;
$$;
revoke all on function public.agency_list_members() from public, anon;
grant execute on function public.agency_list_members() to authenticated;

create or replace function public.agency_remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.agency_members m
   where m.user_id = p_user
     and m.role = 'staff'
     and public.is_agency_owner(m.agency_id);
  if not found then
    raise exception 'not_owner';
  end if;
end;
$$;
revoke all on function public.agency_remove_member(uuid) from public, anon;
grant execute on function public.agency_remove_member(uuid) to authenticated;

-- ---------------------------------------------------------------
-- 4) โปรไฟล์เอเจนซีสาธารณะ: เปิดเลขใบอนุญาตนำเที่ยวให้ลูกค้าเห็น (ข้อมูลสาธารณะของ ททท.)
--    เบอร์โทร อีเมล และคอมมิชชัน ยังเป็นความลับเหมือนเดิม
-- ---------------------------------------------------------------
create or replace function public.agency_public_profile(p_agency uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', a.id,
    'name', a.name,
    'description', a.description,
    'created_at', a.created_at,
    'cancel_policy', a.cancel_policy,
    'license_no', case when a.id = '00000000-0000-0000-0000-000000000001' then null else p.license_no end
  )
    from public.agencies a
    left join public.agency_private p on p.agency_id = a.id
   where a.id = p_agency and a.status = 'approved';
$$;
revoke all on function public.agency_public_profile(uuid) from public;
grant execute on function public.agency_public_profile(uuid) to anon, authenticated;

-- ---------------------------------------------------------------
-- 5) รูปทัวร์ใน Supabase Storage: bucket สาธารณะ "tour-images"
--    ไฟล์อยู่ที่ <tour_id>/<ชื่อไฟล์> เอเจนซีอัปโหลด/ลบได้เฉพาะโฟลเดอร์ของทัวร์ตัวเอง
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour-images', 'tour-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_edit_tour_files(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
      or (public.is_agency_member(public.tour_agency((storage.foldername(p_name))[1]))
          and public.agency_is_approved(public.tour_agency((storage.foldername(p_name))[1])));
$$;
revoke all on function public.can_edit_tour_files(text) from public, anon;
grant execute on function public.can_edit_tour_files(text) to authenticated;

-- อ่านได้ทุกคนอยู่แล้วผ่าน public URL แต่การลบ/แทนที่ไฟล์ผ่าน API ต้องมีสิทธิ์ select ด้วย
drop policy if exists "tour-images: read" on storage.objects;
create policy "tour-images: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'tour-images');

drop policy if exists "tour-images: agency insert" on storage.objects;
create policy "tour-images: agency insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'tour-images' and (select public.can_edit_tour_files(name)));

drop policy if exists "tour-images: agency update" on storage.objects;
create policy "tour-images: agency update" on storage.objects
  for update to authenticated
  using (bucket_id = 'tour-images' and (select public.can_edit_tour_files(name)));

drop policy if exists "tour-images: agency delete" on storage.objects;
create policy "tour-images: agency delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'tour-images' and (select public.can_edit_tour_files(name)));
