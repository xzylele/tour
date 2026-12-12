-- TourDee: เอเจนซีตอบรีวิว + รายงานรีวิว, รายงานยอดขาย, ระบบแจ้งเตือน (ในแอป + push + อีเมล)
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261213010000 (รันซ้ำได้)
--
-- หลังรันไฟล์นี้ ถ้าจะส่ง push/อีเมลจริง:
--   1) deploy Edge Function `send-notifications` (supabase/functions/send-notifications/index.ts) ปิด "Verify JWT"
--   2) ตั้ง secret ของ Edge Function: RESEND_API_KEY และ EMAIL_FROM (เช่น TourDee <noreply@โดเมนที่ยืนยันใน Resend>)
--   3) บอกฐานข้อมูลว่า function อยู่ที่ไหน:
--        insert into public.app_settings (key, value)
--        values ('functions_url', 'https://<project-ref>.supabase.co/functions/v1')
--        on conflict (key) do update set value = excluded.value;
-- ถ้ายังไม่ทำ แจ้งเตือนยังเก็บไว้และแสดงในแอป (กล่องแจ้งเตือน) ได้ตามปกติ

-- ---------------------------------------------------------------
-- 1) รีวิว: เอเจนซีตอบกลับ, ซ่อนรีวิวที่ผิดกฎ
-- ---------------------------------------------------------------
alter table public.reviews
  add column if not exists reply         text check (char_length(reply) <= 1000),
  add column if not exists replied_at    timestamptz,
  add column if not exists replied_by    uuid references auth.users (id) on delete set null,
  add column if not exists hidden        boolean not null default false,
  add column if not exists hidden_reason text;

-- รีวิวที่ซ่อน: เห็นเฉพาะคนเขียน เอเจนซีเจ้าของทัวร์ และผู้ดูแล
drop policy if exists "reviews: public read" on public.reviews;
create policy "reviews: public read" on public.reviews
  for select to anon, authenticated
  using (
    not hidden
    or user_id = (select auth.uid())
    or (select public.is_admin())
    or (select public.is_agency_member(agency_id))
  );

-- คะแนนทัวร์คิดจากรีวิวที่ไม่ได้ซ่อนเท่านั้น
create or replace function public.refresh_tour_rating(p_tour text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tours t
     set rating  = coalesce((select round(avg(r.rating), 1) from public.reviews r where r.tour_id = p_tour and not r.hidden), 0),
         reviews = (select count(*) from public.reviews r where r.tour_id = p_tour and not r.hidden)
   where t.id = p_tour;
$$;
revoke all on function public.refresh_tour_rating(text) from public, anon, authenticated;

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

  perform public.refresh_tour_rating(v_b.tour_id);
  return v_row;
end;
$$;
revoke all on function public.submit_review(uuid, int, text) from public, anon;
grant execute on function public.submit_review(uuid, int, text) to authenticated;

-- รายงานรีวิวไม่เหมาะสม (1 คน รายงานรีวิวเดียวกันได้ 1 ครั้ง ส่งซ้ำ = แก้เหตุผล)
create table if not exists public.review_reports (
  id          uuid primary key default gen_random_uuid(),
  review_id   uuid not null references public.reviews (id) on delete cascade,
  reporter    uuid not null references auth.users (id) on delete cascade,
  reason      text not null check (reason in ('spam', 'offensive', 'personal_info', 'fake', 'other')),
  note        text not null default '' check (char_length(note) <= 500),
  status      text not null default 'open' check (status in ('open', 'dismissed', 'removed')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  unique (review_id, reporter)
);
create index if not exists review_reports_open_idx on public.review_reports (created_at desc) where status = 'open';
alter table public.review_reports enable row level security;

drop policy if exists "review_reports: read own or admin" on public.review_reports;
create policy "review_reports: read own or admin" on public.review_reports
  for select to authenticated
  using (reporter = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------
-- 2) แจ้งเตือน: กล่องแจ้งเตือนในแอป + คิวส่ง push/อีเมล (Edge Function send-notifications)
-- ---------------------------------------------------------------
create extension if not exists pg_net with schema extensions;

-- ค่าตั้งค่าของระบบ (อ่านได้เฉพาะฟังก์ชันในฐานข้อมูล)
create table if not exists public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  kind         text not null,
  title        text not null,
  body         text not null,
  -- หน้าในแอปที่เปิดเมื่อแตะ เช่น /ticket/<booking id>
  url          text,
  booking_id   uuid references public.bookings (id) on delete cascade,
  send_email   boolean not null default false,
  -- กันส่งซ้ำ เช่น 'reminder:<booking id>'
  dedupe_key   text unique,
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  claimed_at   timestamptz,
  sent_at      timestamptz,
  push_result  text,
  email_result text
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_unsent_idx on public.notifications (created_at) where sent_at is null;
alter table public.notifications enable row level security;

drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.push_tokens (
  token      text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  platform   text,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;

drop policy if exists "push_tokens: read own" on public.push_tokens;
create policy "push_tokens: read own" on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

-- เครื่องเดียวกันเปลี่ยนบัญชี: token ย้ายไปเป็นของบัญชีล่าสุด
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if p_token is null or p_token !~ '^ExponentPushToken\[.+\]$' then
    raise exception 'invalid_token';
  end if;
  insert into public.push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), left(p_platform, 20), now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end;
$$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

create or replace function public.unregister_push_token(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.unregister_push_token(text) from public, anon;
grant execute on function public.unregister_push_token(text) to authenticated;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications
     set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;

-- เรียก Edge Function ให้ส่งคิว (ผ่าน pg_net แบบไม่รอผล ไม่ทำให้การจองช้าหรือล้ม)
create or replace function public.dispatch_notifications()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
begin
  select value into v_url from public.app_settings where key = 'functions_url';
  if v_url is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(v_url, '/') || '/send-notifications',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
exception when others then
  raise warning 'dispatch_notifications: %', sqlerrm;
end;
$$;
revoke all on function public.dispatch_notifications() from public, anon, authenticated;

create or replace function public.notifications_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.dispatch_notifications();
  return null;
end;
$$;
drop trigger if exists notifications_dispatch on public.notifications;
create trigger notifications_dispatch
  after insert on public.notifications
  for each statement execute function public.notifications_after_insert();

-- ใช้ภายในฐานข้อมูลเท่านั้น
create or replace function public.notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_url text,
  p_booking uuid default null, p_email boolean default false, p_dedupe text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url, booking_id, send_email, dedupe_key)
  values (p_user, p_kind, p_title, p_body, p_url, p_booking, p_email, p_dedupe)
  on conflict (dedupe_key) do nothing;
$$;
revoke all on function public.notify(uuid, text, text, text, text, uuid, boolean, text) from public, anon, authenticated;

create or replace function public.notify_agency(
  p_agency uuid, p_kind text, p_title text, p_body text, p_url text,
  p_booking uuid default null, p_email boolean default false, p_dedupe text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url, booking_id, send_email, dedupe_key)
  select m.user_id, p_kind, p_title, p_body, p_url, p_booking, p_email,
         case when p_dedupe is null then null else p_dedupe || ':' || m.user_id end
    from public.agency_members m
   where m.agency_id = p_agency
  on conflict (dedupe_key) do nothing;
$$;
revoke all on function public.notify_agency(uuid, text, text, text, text, uuid, boolean, text) from public, anon, authenticated;

create or replace function public.thb(p_amount int)
returns text
language sql
immutable
set search_path = ''
as $$
  select '฿' || to_char(coalesce(p_amount, 0), 'FM999,999,999');
$$;

create or replace function public.th_date(p_date date)
returns text
language sql
immutable
set search_path = ''
as $$
  select extract(day from p_date)::int || ' ' ||
         (array['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'])[extract(month from p_date)::int]
         || ' ' || (extract(year from p_date)::int + 543);
$$;

-- แจ้งเตือนตามสถานะการจอง (ห้ามทำให้การจองล้ม: ถ้าผิดพลาดแค่เตือนใน log)
create or replace function public.bookings_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title  text;
  v_trip   text;
  v_people int := new.adults + new.children;
begin
  select title into v_title from public.tours where id = new.tour_id;
  v_trip := coalesce(v_title, new.tour_id) || ' · ' || public.th_date(new.departure);

  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      perform public.notify(new.user_id, 'booking_created', 'จองแล้ว รอชำระเงิน',
        new.code || ' ' || v_trip || ' ชำระภายใน 30 นาทีเพื่อยืนยันที่นั่ง',
        '/pay/' || new.id, new.id, false, 'created:' || new.id);
    end if;
    return null;
  end if;

  if new.status is not distinct from old.status then
    return null;
  end if;

  if old.status = 'pending' and new.status = 'paid' then
    perform public.notify(new.user_id, 'booking_paid', 'ชำระเงินสำเร็จ ได้ตั๋วแล้ว',
      new.code || ' ' || v_trip || ' ' || v_people || ' ท่าน ยอด ' || public.thb(new.total) || ' เปิดตั๋ว QR ได้ในแอป',
      '/ticket/' || new.id, new.id, true, 'paid:' || new.id);
    if new.agency_id is not null then
      perform public.notify_agency(new.agency_id, 'agency_new_booking', 'มีการจองใหม่',
        new.code || ' ' || v_trip || ' ' || v_people || ' ท่าน · คุณจะได้รับ ' || public.thb(new.agency_payout),
        '/admin/bookings', new.id, true, 'agency_paid:' || new.id);
    end if;

  elsif new.status = 'cancelled' and old.status = 'paid' then
    perform public.notify(new.user_id, 'booking_refunded', 'ยกเลิกการจองแล้ว',
      new.code || ' ' || v_trip ||
      case when coalesce(new.refund_amount, 0) > 0
           then ' คืนเงิน ' || public.thb(new.refund_amount) || ' ไปยังช่องทางที่ชำระ'
           else ' ไม่มียอดคืนเงินตามนโยบายของเอเจนซี' end,
      '/trips', new.id, true, 'cancelled:' || new.id);
    if new.agency_id is not null then
      perform public.notify_agency(new.agency_id, 'agency_booking_cancelled',
        case when new.cancelled_by = 'customer' then 'ลูกค้ายกเลิกการจอง' else 'การจองถูกยกเลิก' end,
        new.code || ' ' || v_trip || ' ' || v_people || ' ท่าน ที่นั่งถูกคืนแล้ว',
        '/admin/bookings', new.id, true, 'agency_cancelled:' || new.id);
    end if;

  elsif new.status = 'cancelled' and old.status = 'pending' then
    if new.cancelled_by in ('agency', 'platform') then
      perform public.notify(new.user_id, 'booking_cancelled', 'การจองถูกยกเลิก',
        new.code || ' ' || v_trip || ' ถูกยกเลิกโดยผู้ให้บริการ ยังไม่มีการเก็บเงิน',
        '/trips', new.id, true, 'cancelled:' || new.id);
    elsif new.payment_due_at is not null and new.payment_due_at <= now() then
      perform public.notify(new.user_id, 'booking_expired', 'การจองหมดเวลาชำระ',
        new.code || ' ' || v_trip || ' ไม่ได้ชำระภายในเวลา ที่นั่งถูกคืนแล้ว จองใหม่ได้ถ้ายังมีที่ว่าง',
        '/tour/' || new.tour_id, new.id, false, 'expired:' || new.id);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'bookings_notify: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists bookings_notify on public.bookings;
create trigger bookings_notify
  after insert or update of status on public.bookings
  for each row execute function public.bookings_notify();

-- เตือนก่อนเดินทาง 1 วัน (pg_cron ทุกวัน 09:00 เวลาไทย)
create or replace function public.queue_trip_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int := 0;
  r record;
begin
  for r in
    select b.id, b.user_id, b.code, b.departure, b.adults + b.children as people, t.title
      from public.bookings b
      join public.tours t on t.id = b.tour_id
     where b.status = 'paid' and b.checked_in_at is null and b.departure = public.bkk_today() + 1
  loop
    perform public.notify(r.user_id, 'trip_reminder', 'พรุ่งนี้ออกเดินทางแล้ว!',
      r.code || ' ' || r.title || ' · ' || public.th_date(r.departure) || ' ' || r.people ||
      ' ท่าน เตรียมตั๋ว QR ไว้ให้ไกด์สแกนที่จุดนัดพบ',
      '/ticket/' || r.id, r.id, true, 'reminder:' || r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.queue_trip_reminders() from public, anon, authenticated;

-- Edge Function (service role) ดึงคิวไปส่ง: ล็อกแถวไว้ 5 นาที กันส่งซ้ำเมื่อถูกเรียกพร้อมกัน
create or replace function public.claim_notifications(p_limit int default 50)
returns table (id uuid, user_id uuid, kind text, title text, body text, url text, send_email boolean, email text, tokens text[])
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  return query
  with picked as (
    select n.id from public.notifications n
     where n.sent_at is null
       and n.created_at > now() - interval '2 days'
       and (n.claimed_at is null or n.claimed_at < now() - interval '5 minutes')
     order by n.created_at
     limit least(greatest(coalesce(p_limit, 50), 1), 100)
     for update skip locked
  ), claimed as (
    update public.notifications n set claimed_at = now()
      from picked where n.id = picked.id
    returning n.*
  )
  select c.id, c.user_id, c.kind, c.title, c.body, c.url, c.send_email, u.email::text,
         coalesce((select array_agg(p.token) from public.push_tokens p where p.user_id = c.user_id), '{}')
    from claimed c
    join auth.users u on u.id = c.user_id;
end;
$$;
revoke all on function public.claim_notifications(int) from public, anon, authenticated;
grant execute on function public.claim_notifications(int) to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'trip-reminders') then
    perform cron.unschedule('trip-reminders');
  end if;
  perform cron.schedule('trip-reminders', '0 2 * * *', 'select public.queue_trip_reminders()');

  -- ส่งซ้ำรายการที่ค้าง (เช่น Edge Function ล่มชั่วคราว)
  if exists (select 1 from cron.job where jobname = 'dispatch-notifications') then
    perform cron.unschedule('dispatch-notifications');
  end if;
  perform cron.schedule('dispatch-notifications', '* * * * *', $job$
    select public.dispatch_notifications()
     where exists (select 1 from public.notifications
                    where sent_at is null and created_at > now() - interval '2 days'
                      and (claimed_at is null or claimed_at < now() - interval '5 minutes'))
  $job$);
end;
$$;

-- ---------------------------------------------------------------
-- 3) ตอบรีวิว / รายงานรีวิว / จัดการรายงาน
-- ---------------------------------------------------------------
create or replace function public.agency_reply_review(p_review uuid, p_reply text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r     public.reviews%rowtype;
  v_reply text := nullif(trim(coalesce(p_reply, '')), '');
  v_name  text;
begin
  select * into v_r from public.reviews where id = p_review for update;
  if not found then
    raise exception 'review_not_found';
  end if;
  if not (public.is_admin()
          or (public.is_agency_member(v_r.agency_id) and public.agency_is_approved(v_r.agency_id))) then
    raise exception 'not_admin';
  end if;
  if char_length(v_reply) > 1000 then
    raise exception 'reply_too_long';
  end if;

  update public.reviews
     set reply = v_reply,
         replied_at = case when v_reply is null then null else now() end,
         replied_by = case when v_reply is null then null else auth.uid() end
   where id = p_review;

  if v_reply is not null and v_r.reply is null then
    select name into v_name from public.agencies where id = v_r.agency_id;
    perform public.notify(v_r.user_id, 'review_reply', coalesce(v_name, 'เอเจนซี') || ' ตอบรีวิวของคุณ',
      left(v_reply, 140), '/tour/' || v_r.tour_id, null, false, 'reply:' || v_r.id);
  end if;
end;
$$;
revoke all on function public.agency_reply_review(uuid, text) from public, anon;
grant execute on function public.agency_reply_review(uuid, text) to authenticated;

create or replace function public.report_review(p_review uuid, p_reason text, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reviews%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  select * into v_r from public.reviews where id = p_review;
  if not found or v_r.hidden then
    raise exception 'review_not_found';
  end if;
  if v_r.user_id = auth.uid() then
    raise exception 'own_review';
  end if;
  if p_reason not in ('spam', 'offensive', 'personal_info', 'fake', 'other') then
    raise exception 'invalid_reason';
  end if;

  insert into public.review_reports (review_id, reporter, reason, note)
  values (p_review, auth.uid(), p_reason, left(trim(coalesce(p_note, '')), 500))
  on conflict (review_id, reporter) do update
    set reason = excluded.reason, note = excluded.note, status = 'open', created_at = now(),
        resolved_at = null, resolved_by = null;

  -- แจ้งผู้ดูแลแพลตฟอร์มครั้งแรกที่รีวิวนี้ถูกรายงาน
  insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
  select a.user_id, 'review_reported', 'มีรีวิวถูกรายงาน', left(v_r.comment, 120), '/admin/reviews',
         'reported:' || p_review || ':' || a.user_id
    from public.admins a
  on conflict (dedupe_key) do nothing;
end;
$$;
revoke all on function public.report_review(uuid, text, text) from public, anon;
grant execute on function public.report_review(uuid, text, text) to authenticated;

-- ผู้ดูแล: remove = ซ่อนรีวิว (ไม่ลบ กู้คืนได้), dismiss = รีวิวไม่ผิด, restore = แสดงรีวิวอีกครั้ง
create or replace function public.admin_moderate_review(p_review uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reviews%rowtype;
  v_reason text;
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  select * into v_r from public.reviews where id = p_review for update;
  if not found then
    raise exception 'review_not_found';
  end if;

  if p_action = 'remove' then
    select reason into v_reason from public.review_reports
     where review_id = p_review and status = 'open'
     group by reason order by count(*) desc limit 1;
    update public.reviews set hidden = true, hidden_reason = coalesce(v_reason, 'other') where id = p_review;
    update public.review_reports set status = 'removed', resolved_at = now(), resolved_by = auth.uid()
     where review_id = p_review and status = 'open';
  elsif p_action = 'dismiss' then
    update public.review_reports set status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
     where review_id = p_review and status = 'open';
  elsif p_action = 'restore' then
    update public.reviews set hidden = false, hidden_reason = null where id = p_review;
  else
    raise exception 'invalid_action';
  end if;

  perform public.refresh_tour_rating(v_r.tour_id);
end;
$$;
revoke all on function public.admin_moderate_review(uuid, text) from public, anon;
grant execute on function public.admin_moderate_review(uuid, text) to authenticated;

-- ---------------------------------------------------------------
-- 4) รายงานยอดขาย (ผู้ดูแล: ทั้งแพลตฟอร์มหรือรายเอเจนซี, เอเจนซี: เฉพาะของตัวเอง)
--    นับตามวันที่ชำระเงิน (เวลาไทย) net = ยอดชำระ - ยอดคืน
-- ---------------------------------------------------------------
create index if not exists bookings_paid_at_idx on public.bookings (paid_at) where paid_at is not null;
create index if not exists bookings_agency_paid_at_idx on public.bookings (agency_id, paid_at) where paid_at is not null;

create or replace function public.sales_report(p_agency uuid, p_from date, p_to date, p_bucket text default 'day')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bucket text := case when p_bucket in ('day', 'week', 'month') then p_bucket else 'day' end;
begin
  if p_agency is null then
    if not public.is_admin() then
      raise exception 'not_admin';
    end if;
  elsif not (public.is_admin() or public.is_agency_member(p_agency)) then
    raise exception 'not_admin';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 800 then
    raise exception 'invalid_range';
  end if;

  return (
    with b as (
      select bk.*, (bk.paid_at at time zone 'Asia/Bangkok')::date as paid_day,
             bk.total - coalesce(bk.refund_amount, 0) as net
        from public.bookings bk
       where bk.paid_at is not null
         and (bk.paid_at at time zone 'Asia/Bangkok')::date between p_from and p_to
         and (p_agency is null or bk.agency_id = p_agency)
    ),
    buckets as (
      select generate_series(date_trunc(v_bucket, p_from::timestamp),
                             date_trunc(v_bucket, p_to::timestamp),
                             ('1 ' || v_bucket)::interval)::date as d
    ),
    series as (
      select k.d,
             coalesce(sum(b.net), 0)::int as net,
             coalesce(sum(b.commission), 0)::int as commission,
             count(b.id)::int as bookings,
             coalesce(sum(b.adults + b.children) filter (where b.status = 'paid'), 0)::int as seats
        from buckets k
        left join b on date_trunc(v_bucket, b.paid_day::timestamp)::date = k.d
       group by k.d
    ),
    top_t as (
      select b.tour_id, t.title, count(*)::int as bookings,
             coalesce(sum(b.adults + b.children) filter (where b.status = 'paid'), 0)::int as seats,
             sum(b.net)::int as net,
             count(*) filter (where b.status = 'cancelled')::int as cancelled
        from b join public.tours t on t.id = b.tour_id
       group by b.tour_id, t.title
       order by sum(b.net) desc, count(*) desc
       limit 10
    ),
    by_ag as (
      select b.agency_id, a.name, count(*)::int as bookings,
             sum(b.net)::int as net, sum(b.commission)::int as commission,
             count(*) filter (where b.status = 'cancelled')::int as cancelled
        from b join public.agencies a on a.id = b.agency_id
       where p_agency is null
       group by b.agency_id, a.name
       order by sum(b.net) desc
    ),
    created as (
      select count(*)::int as bookings,
             count(*) filter (where bk.paid_at is null and bk.status = 'cancelled')::int as unpaid_cancelled
        from public.bookings bk
       where (bk.created_at at time zone 'Asia/Bangkok')::date between p_from and p_to
         and (p_agency is null or bk.agency_id = p_agency)
    ),
    deps as (
      select d.departure, d.seats_booked, d.seats_total
        from public.tour_departures d join public.tours t on t.id = d.tour_id
       where p_agency is null or t.agency_id = p_agency
    )
    select jsonb_build_object(
      'bucket', v_bucket,
      'totals', (
        select jsonb_build_object(
          'bookings', count(*),
          'gross', coalesce(sum(total), 0),
          'refunds', coalesce(sum(refund_amount), 0),
          'net', coalesce(sum(net), 0),
          'commission', coalesce(sum(commission), 0),
          'agency_payout', coalesce(sum(agency_payout), 0),
          'discounts', coalesce(sum(coalesce(original_total, total) - total), 0),
          'seats', coalesce(sum(adults + children) filter (where status = 'paid'), 0),
          'cancelled', count(*) filter (where status = 'cancelled')
        ) from b
      ),
      'created', (select to_jsonb(c) from created c),
      'series', (select coalesce(jsonb_agg(to_jsonb(s) order by s.d), '[]'::jsonb) from series s),
      'top_tours', (select coalesce(jsonb_agg(to_jsonb(x) order by x.net desc, x.bookings desc), '[]'::jsonb) from top_t x),
      'by_agency', (select coalesce(jsonb_agg(to_jsonb(x) order by x.net desc), '[]'::jsonb) from by_ag x),
      'occupancy', jsonb_build_object(
        'range_booked', (select coalesce(sum(seats_booked), 0) from deps where departure between p_from and p_to),
        'range_total', (select coalesce(sum(seats_total), 0) from deps where departure between p_from and p_to),
        'next30_booked', (select coalesce(sum(seats_booked), 0) from deps
                           where departure between public.bkk_today() and public.bkk_today() + 30),
        'next30_total', (select coalesce(sum(seats_total), 0) from deps
                          where departure between public.bkk_today() and public.bkk_today() + 30)
      )
    )
  );
end;
$$;
revoke all on function public.sales_report(uuid, date, date, text) from public, anon;
grant execute on function public.sales_report(uuid, date, date, text) to authenticated;
