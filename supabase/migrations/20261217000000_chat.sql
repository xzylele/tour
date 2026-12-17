-- TourDee: แชทระหว่างลูกค้ากับเอเจนซี
-- 1 ห้องต่อ (ลูกค้า, เอเจนซี) ข้อความแต่ละอันอ้างถึงทัวร์ที่ถามได้
-- อ่านได้เฉพาะลูกค้าเจ้าของห้องและสมาชิกเอเจนซีนั้น (ผู้ดูแลแพลตฟอร์มไม่เห็นข้อความ)
-- เขียนผ่าน RPC เท่านั้น: start_conversation, send_message, mark_conversation_read
-- ข้อความใหม่ส่งถึงจอทันทีด้วย Supabase Realtime (เพิ่มตารางเข้า publication supabase_realtime ท้ายไฟล์)

create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  agency_id       uuid not null references public.agencies (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  -- ชื่อที่เอเจนซีเห็น (จากชื่อผู้ติดต่อในการจองล่าสุดกับเอเจนซีนี้) ไม่เปิดเผยอีเมลลูกค้า
  customer_name   text not null default 'ลูกค้า',
  tour_id         text references public.tours (id) on delete set null,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz,
  last_message    text,
  last_sender     text check (last_sender in ('user', 'agency')),
  user_unread     int not null default 0,
  agency_unread   int not null default 0,
  user_read_at    timestamptz,
  agency_read_at  timestamptz,
  unique (agency_id, user_id)
);
create index if not exists conversations_user_idx on public.conversations (user_id, last_message_at desc);
create index if not exists conversations_agency_idx on public.conversations (agency_id, last_message_at desc);

create table if not exists public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid references auth.users (id) on delete set null,
  sender_role     text not null check (sender_role in ('user', 'agency')),
  body            text not null check (char_length(body) between 1 and 1000),
  tour_id         text references public.tours (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, id desc);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "conversations: participants read" on public.conversations;
create policy "conversations: participants read" on public.conversations
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_agency_member(agency_id)));

drop policy if exists "messages: participants read" on public.messages;
create policy "messages: participants read" on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversations c
     where c.id = conversation_id
       and (c.user_id = (select auth.uid()) or public.is_agency_member(c.agency_id))
  ));

revoke all on public.conversations from anon, authenticated;
revoke all on public.messages from anon, authenticated;
grant select on public.conversations to authenticated;
grant select on public.messages to authenticated;

-- ชื่อผู้ติดต่อจากการจองล่าสุดของลูกค้ากับเอเจนซีนี้
create or replace function public.chat_customer_name(p_user uuid, p_agency uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select nullif(btrim(b.contact_name), '')
       from public.bookings b
      where b.user_id = p_user and b.agency_id = p_agency
      order by b.created_at desc
      limit 1),
    'ลูกค้า'
  );
$$;
revoke all on function public.chat_customer_name(uuid, uuid) from public, anon, authenticated;

-- เปิดห้องแชทกับเอเจนซี (มีอยู่แล้วก็คืนห้องเดิม)
create or replace function public.start_conversation(p_agency uuid, p_tour text default null)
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
  if not public.agency_is_approved(p_agency) then raise exception 'agency_not_available'; end if;
  if exists (select 1 from public.agency_members where agency_id = p_agency and user_id = v_uid) then
    raise exception 'own_agency';
  end if;
  if p_tour is not null and not exists (select 1 from public.tours where id = p_tour and agency_id = p_agency) then
    p_tour := null;
  end if;

  insert into public.conversations (agency_id, user_id, customer_name, tour_id)
  values (p_agency, v_uid, public.chat_customer_name(v_uid, p_agency), p_tour)
  on conflict (agency_id, user_id) do update
    set tour_id = coalesce(excluded.tour_id, public.conversations.tour_id),
        customer_name = excluded.customer_name
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.start_conversation(uuid, text) from public, anon;
grant execute on function public.start_conversation(uuid, text) to authenticated;

-- ส่งข้อความ (ลูกค้าหรือสมาชิกเอเจนซีของห้องนั้น)
create or replace function public.send_message(p_conversation uuid, p_body text, p_tour text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_c    public.conversations;
  v_role text;
  v_body text := btrim(coalesce(p_body, ''));
  v_name text;
  v_was_unread int;
  v_msg  public.messages;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_c from public.conversations c where c.id = p_conversation for update;
  if not found then raise exception 'conversation_not_found'; end if;

  if v_c.user_id = v_uid then
    v_role := 'user';
  elsif public.is_agency_member(v_c.agency_id) then
    v_role := 'agency';
  else
    raise exception 'conversation_not_found';
  end if;

  if char_length(v_body) = 0 then raise exception 'empty_message'; end if;
  if char_length(v_body) > 1000 then raise exception 'message_too_long'; end if;
  -- กันสแปม: ไม่เกิน 20 ข้อความต่อนาทีต่อคน
  if (select count(*) from public.messages m
       where m.sender_id = v_uid and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'rate_limited';
  end if;
  if p_tour is not null and not exists (select 1 from public.tours t where t.id = p_tour and t.agency_id = v_c.agency_id) then
    p_tour := null;
  end if;

  insert into public.messages (conversation_id, sender_id, sender_role, body, tour_id)
  values (v_c.id, v_uid, v_role, v_body, p_tour)
  returning * into v_msg;

  if v_role = 'user' then
    v_was_unread := v_c.agency_unread;
    update public.conversations c
       set last_message_at = v_msg.created_at, last_message = left(v_body, 140), last_sender = 'user',
           agency_unread = c.agency_unread + 1, user_unread = 0, user_read_at = v_msg.created_at,
           customer_name = public.chat_customer_name(v_uid, v_c.agency_id),
           tour_id = coalesce(p_tour, c.tour_id)
     where c.id = v_c.id;
    -- แจ้งเตือนเฉพาะข้อความแรกที่ยังไม่ได้อ่าน (ไม่ส่งรัวทุกข้อความ)
    if v_was_unread = 0 then
      perform public.notify_agency(v_c.agency_id, 'chat_message',
        'ข้อความใหม่จาก ' || public.chat_customer_name(v_uid, v_c.agency_id),
        left(v_body, 120), '/chat/' || v_c.id);
    end if;
  else
    v_was_unread := v_c.user_unread;
    update public.conversations c
       set last_message_at = v_msg.created_at, last_message = left(v_body, 140), last_sender = 'agency',
           user_unread = c.user_unread + 1, agency_unread = 0, agency_read_at = v_msg.created_at
     where c.id = v_c.id;
    if v_was_unread = 0 then
      select a.name into v_name from public.agencies a where a.id = v_c.agency_id;
      perform public.notify(v_c.user_id, 'chat_message', coalesce(v_name, 'เอเจนซี') || ' ตอบข้อความของคุณ',
        left(v_body, 120), '/chat/' || v_c.id);
    end if;
  end if;

  return jsonb_build_object('id', v_msg.id, 'created_at', v_msg.created_at);
end;
$$;
revoke all on function public.send_message(uuid, text, text) from public, anon;
grant execute on function public.send_message(uuid, text, text) to authenticated;

-- อ่านแล้ว (ฝั่งของผู้เรียก)
create or replace function public.mark_conversation_read(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_c   public.conversations;
begin
  if v_uid is null then return; end if;
  select * into v_c from public.conversations c where c.id = p_conversation;
  if not found then return; end if;
  if v_c.user_id = v_uid then
    if v_c.user_unread > 0 or v_c.user_read_at is null or v_c.user_read_at < v_c.last_message_at then
      update public.conversations set user_unread = 0, user_read_at = now() where id = v_c.id;
    end if;
  elsif public.is_agency_member(v_c.agency_id) then
    if v_c.agency_unread > 0 or v_c.agency_read_at is null or v_c.agency_read_at < v_c.last_message_at then
      update public.conversations set agency_unread = 0, agency_read_at = now() where id = v_c.id;
    end if;
  end if;
  -- แจ้งเตือนแชทของห้องนี้ถือว่าอ่านแล้วด้วย
  update public.notifications n set read_at = now()
   where n.user_id = v_uid and n.kind = 'chat_message' and n.url = '/chat/' || v_c.id and n.read_at is null;
end;
$$;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Realtime: ส่งข้อความใหม่และสถานะอ่านแล้วถึงจอทันที (RLS ด้านบนยังบังคับอยู่)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables
                    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
      alter publication supabase_realtime add table public.conversations;
    end if;
  end if;
end;
$$;
