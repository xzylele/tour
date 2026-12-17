-- TourDee: โลโก้เอเจนซี, รูปทัวร์หลายรูป (แกลเลอรี), โอนสิทธิ์เจ้าของเอเจนซี
-- รันใน Supabase Dashboard → SQL Editor หลังไฟล์ 20261213020000 (รันซ้ำได้)

-- ---------------------------------------------------------------
-- 1) โลโก้เอเจนซี: bucket สาธารณะ "agency-logos" ไฟล์อยู่ที่ <agency_id>/<ชื่อไฟล์>
--    อัปโหลด/ลบได้เฉพาะเจ้าของเอเจนซีนั้น (และผู้ดูแลแพลตฟอร์ม)
-- ---------------------------------------------------------------
alter table public.agencies add column if not exists logo_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agency-logos', 'agency-logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_edit_agency_files(p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_folder text := (storage.foldername(p_name))[1];
begin
  if public.is_admin() then
    return true;
  end if;
  -- โฟลเดอร์ต้องเป็น uuid ของเอเจนซี (กัน cast ผิดพลาด)
  if v_folder is null or v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_agency_owner(v_folder::uuid);
end;
$$;
revoke all on function public.can_edit_agency_files(text) from public, anon;
grant execute on function public.can_edit_agency_files(text) to authenticated;

drop policy if exists "agency-logos: read" on storage.objects;
create policy "agency-logos: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'agency-logos');

drop policy if exists "agency-logos: owner insert" on storage.objects;
create policy "agency-logos: owner insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'agency-logos' and (select public.can_edit_agency_files(name)));

drop policy if exists "agency-logos: owner update" on storage.objects;
create policy "agency-logos: owner update" on storage.objects
  for update to authenticated
  using (bucket_id = 'agency-logos' and (select public.can_edit_agency_files(name)))
  with check (bucket_id = 'agency-logos' and (select public.can_edit_agency_files(name)));

drop policy if exists "agency-logos: owner delete" on storage.objects;
create policy "agency-logos: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'agency-logos' and (select public.can_edit_agency_files(name)));

-- ตั้ง/ลบโลโก้ (p_url = null คือลบ) รับเฉพาะไฟล์ในโฟลเดอร์ของเอเจนซีตัวเองใน bucket นี้
create or replace function public.agency_set_logo(p_agency uuid, p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_agency_owner(p_agency)) then
    raise exception 'not_owner';
  end if;
  if p_url is not null
     and position('/storage/v1/object/public/agency-logos/' || p_agency::text || '/' in p_url) = 0 then
    raise exception 'invalid_logo_url';
  end if;
  update public.agencies set logo_url = p_url where id = p_agency;
end;
$$;
revoke all on function public.agency_set_logo(uuid, text) from public, anon;
grant execute on function public.agency_set_logo(uuid, text) to authenticated;

-- โปรไฟล์สาธารณะเพิ่มโลโก้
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
    'logo_url', a.logo_url,
    'license_no', case when a.id = '00000000-0000-0000-0000-000000000001' then null else p.license_no end
  )
    from public.agencies a
    left join public.agency_private p on p.agency_id = a.id
   where a.id = p_agency and a.status = 'approved';
$$;
revoke all on function public.agency_public_profile(uuid) from public;
grant execute on function public.agency_public_profile(uuid) to anon, authenticated;

-- ---------------------------------------------------------------
-- 2) รูปทัวร์หลายรูป: tours.gallery (ไม่รวมรูปหลัก image_url) สูงสุด 8 รูป
--    ไฟล์อยู่ใน bucket "tour-images" โฟลเดอร์ <tour_id>/ เหมือนรูปหลัก (ใช้ policy เดิม)
-- ---------------------------------------------------------------
alter table public.tours add column if not exists gallery text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tours_gallery_max') then
    alter table public.tours add constraint tours_gallery_max check (cardinality(gallery) <= 8);
  end if;
end;
$$;

-- ---------------------------------------------------------------
-- 3) โอนสิทธิ์เจ้าของ: เจ้าของคนปัจจุบันเลือกพนักงานในทีมให้เป็นเจ้าของ แล้วตัวเองกลายเป็นพนักงาน
-- ---------------------------------------------------------------
create or replace function public.agency_transfer_ownership(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_agency uuid;
  v_name   text;
begin
  select m.agency_id into v_agency
    from public.agency_members m
   where m.user_id = auth.uid() and m.role = 'owner'
   for update;
  if v_agency is null then
    raise exception 'not_owner';
  end if;
  if p_user is null or p_user = auth.uid() then
    raise exception 'invalid_member';
  end if;
  perform 1 from public.agency_members
   where agency_id = v_agency and user_id = p_user and role = 'staff'
   for update;
  if not found then
    raise exception 'invalid_member';
  end if;

  update public.agency_members set role = 'owner' where agency_id = v_agency and user_id = p_user;
  update public.agency_members set role = 'staff' where agency_id = v_agency and user_id = auth.uid();

  select name into v_name from public.agencies where id = v_agency;
  perform public.notify(p_user, 'agency_owner', 'คุณเป็นเจ้าของเอเจนซีแล้ว',
    'คุณได้รับสิทธิ์เจ้าของ ' || coalesce(v_name, 'เอเจนซี') ||
    ' แก้ข้อมูลเอเจนซี นโยบายยกเลิก และจัดการทีมงานได้แล้ว',
    '/admin/agency', null, true, null);
end;
$$;
revoke all on function public.agency_transfer_ownership(uuid) from public, anon;
grant execute on function public.agency_transfer_ownership(uuid) to authenticated;
