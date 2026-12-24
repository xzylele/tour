-- รีวิวพร้อมรูป: ลูกค้าแนบรูปจากทริปได้สูงสุด 5 รูปต่อรีวิว
-- รูปอยู่ใน bucket สาธารณะ "review-photos" ที่ <user_id>/<booking_id>/<ชื่อไฟล์>
-- reviews.photos เก็บ path ในบักเก็ต (ไม่ใช่ URL) แอปสร้าง URL เอง
-- รันซ้ำได้

-- ---------------------------------------------------------------
-- 1) คอลัมน์รูป
-- ---------------------------------------------------------------
alter table public.reviews add column if not exists photos text[] not null default '{}';
alter table public.reviews drop constraint if exists reviews_photos_max;
alter table public.reviews add constraint reviews_photos_max check (cardinality(photos) <= 5);

create index if not exists reviews_tour_photos_idx on public.reviews (tour_id, created_at desc)
  where cardinality(photos) > 0 and not hidden;

-- ---------------------------------------------------------------
-- 2) ที่เก็บรูป
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- อัปโหลดได้เฉพาะโฟลเดอร์ <ตัวเอง>/<การจองของตัวเองที่รีวิวได้และยังไม่รีวิว>/
create or replace function public.can_upload_review_photo(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
begin
  if auth.uid() is null or cardinality(v_parts) <> 3 then return false; end if;
  if v_parts[1] <> auth.uid()::text then return false; end if;
  if v_parts[2] !~ '^[0-9a-f-]{36}$' then return false; end if;
  return exists (
    select 1 from public.bookings b
     where b.id = v_parts[2]::uuid
       and b.user_id = auth.uid()
       and b.status = 'paid'
       and b.departure <= public.bkk_today()
       and not exists (select 1 from public.reviews r where r.booking_id = b.id)
  );
end;
$$;
revoke all on function public.can_upload_review_photo(text) from public, anon;
grant execute on function public.can_upload_review_photo(text) to authenticated;

drop policy if exists "review-photos: read" on storage.objects;
create policy "review-photos: read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'review-photos');

drop policy if exists "review-photos: insert own" on storage.objects;
create policy "review-photos: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'review-photos' and (select public.can_upload_review_photo(name)));

-- ลบได้เฉพาะไฟล์ของตัวเองที่ยังไม่ได้ผูกกับรีวิว (รูปที่ลบออกก่อนกดส่ง)
drop policy if exists "review-photos: delete own" on storage.objects;
create policy "review-photos: delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.reviews r where name = any (r.photos))
  );

-- ---------------------------------------------------------------
-- 3) ส่งรีวิวพร้อมรูป (แทนเวอร์ชัน 3 พารามิเตอร์ แอปเก่าที่ไม่ส่งรูปยังเรียกได้)
-- ---------------------------------------------------------------
drop function if exists public.submit_review(uuid, int, text);

create or replace function public.submit_review(
  p_booking uuid,
  p_rating  int,
  p_comment text,
  p_photos  text[] default '{}'
)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_b      public.bookings%rowtype;
  v_name   text;
  v_row    public.reviews%rowtype;
  v_photos text[] := coalesce(p_photos, '{}');
  v_p      text;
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

  -- รูป: ไม่เกิน 5, ไม่ซ้ำ, ต้องเป็นไฟล์ที่อัปโหลดไว้ในโฟลเดอร์ของการจองนี้จริง
  if cardinality(v_photos) > 5 then
    raise exception 'too_many_photos';
  end if;
  if cardinality(v_photos) <> (select count(distinct x) from unnest(v_photos) x) then
    raise exception 'invalid_photos';
  end if;
  foreach v_p in array v_photos loop
    if v_p !~ ('^' || v_uid::text || '/' || p_booking::text || '/[A-Za-z0-9._-]{1,80}$')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'review-photos' and o.name = v_p) then
      raise exception 'invalid_photos';
    end if;
  end loop;

  -- แสดงชื่อแบบย่อ เช่น "สมชาย ใ." เพื่อความเป็นส่วนตัว
  v_name := split_part(trim(v_b.contact_name), ' ', 1);
  if split_part(trim(v_b.contact_name), ' ', 2) <> '' then
    v_name := v_name || ' ' || left(split_part(trim(v_b.contact_name), ' ', 2), 1) || '.';
  end if;

  insert into public.reviews (booking_id, tour_id, agency_id, user_id, rating, comment, reviewer_name, photos)
  values (v_b.id, v_b.tour_id, v_b.agency_id, v_uid, p_rating, trim(coalesce(p_comment, '')), v_name, v_photos)
  returning * into v_row;

  perform public.refresh_tour_rating(v_b.tour_id);
  return v_row;
end;
$$;
revoke all on function public.submit_review(uuid, int, text, text[]) from public, anon;
grant execute on function public.submit_review(uuid, int, text, text[]) to authenticated;

-- ---------------------------------------------------------------
-- 4) รายงานรูปไม่เหมาะสม + ผู้ดูแลเอารูปออก (เก็บข้อความและคะแนนไว้)
-- ---------------------------------------------------------------
alter table public.review_reports drop constraint if exists review_reports_reason_check;
alter table public.review_reports add constraint review_reports_reason_check
  check (reason in ('spam', 'offensive', 'personal_info', 'fake', 'bad_photo', 'other'));

-- เขียนทับ report_review เดิม: เพิ่มเหตุผล bad_photo (เนื้อหาอื่นเหมือนเดิม)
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
  if p_reason not in ('spam', 'offensive', 'personal_info', 'fake', 'bad_photo', 'other') then
    raise exception 'invalid_reason';
  end if;
  if p_reason = 'bad_photo' and cardinality(v_r.photos) = 0 then
    raise exception 'invalid_reason';
  end if;

  insert into public.review_reports (review_id, reporter, reason, note)
  values (p_review, auth.uid(), p_reason, left(trim(coalesce(p_note, '')), 500))
  on conflict (review_id, reporter) do update
    set reason = excluded.reason, note = excluded.note, status = 'open', created_at = now(),
        resolved_at = null, resolved_by = null;

  -- แจ้งผู้ดูแลแพลตฟอร์มครั้งแรกที่รีวิวนี้ถูกรายงาน (เหมือนเดิม)
  insert into public.notifications (user_id, kind, title, body, url, dedupe_key)
  select a.user_id, 'review_reported',
         case when p_reason = 'bad_photo' then 'มีรูปรีวิวถูกรายงาน' else 'มีรีวิวถูกรายงาน' end,
         left(v_r.comment, 120), '/admin/reviews',
         'reported:' || p_review || ':' || a.user_id
    from public.admins a
  on conflict (dedupe_key) do nothing;
end;
$$;
revoke all on function public.report_review(uuid, text, text) from public, anon;
grant execute on function public.report_review(uuid, text, text) to authenticated;

-- ผู้ดูแล: เพิ่ม action 'remove_photos' = เอารูปออกจากรีวิว (รีวิวยังแสดงอยู่)
-- หมายเหตุ: ไฟล์ยังค้างใน bucket ต้องลบเองที่ Dashboard → Storage (Supabase ไม่ให้ลบไฟล์ด้วย SQL)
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
  elsif p_action = 'remove_photos' then
    update public.reviews set photos = '{}' where id = p_review;
    update public.review_reports set status = 'removed', resolved_at = now(), resolved_by = auth.uid()
     where review_id = p_review and status = 'open' and reason = 'bad_photo';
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
