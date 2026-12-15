-- MINDVERSE 007: direct messaging (Phase 4, part 2).
-- One conversation per pair of users. Messages are written only through send_message()
-- (blocks, privacy settings, spam and rate limits are enforced there) and are readable
-- only by the two participants. Images live in a PRIVATE storage bucket.

-- =====================================================================
-- 1. Tables
-- =====================================================================
create table public.conversations (
  id              uuid primary key default gen_random_uuid(),
  user_a          uuid not null references public.profiles(id) on delete cascade,
  user_b          uuid not null references public.profiles(id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index conversations_b_idx on public.conversations (user_b);

-- Per-user state: hiding a conversation only hides it for that user and clears their view of the history.
create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  hidden_at       timestamptz,
  cleared_at      timestamptz,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_participants_user_idx on public.conversation_participants (user_id);

create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade,
  body            text not null default '' check (char_length(body) <= 2000),
  image_path      text check (image_path is null or char_length(image_path) <= 300),
  created_at      timestamptz not null default now(),
  read_at         timestamptz,
  check (char_length(btrim(body)) > 0 or image_path is not null)
);
create index messages_conv_idx   on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);
create index messages_unread_idx on public.messages (conversation_id) where read_at is null;

-- =====================================================================
-- 2. Row Level Security: participants only. No insert/update/delete policies at all.
-- =====================================================================
alter table public.conversations             enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                  enable row level security;

create policy conv_read on public.conversations for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

create policy cp_read on public.conversation_participants for select to authenticated
  using (user_id = auth.uid());

create policy messages_read on public.messages for select to authenticated using (
  exists (select 1 from public.conversation_participants cp
           where cp.conversation_id = messages.conversation_id and cp.user_id = auth.uid()
             and (cp.cleared_at is null or messages.created_at > cp.cleared_at))
);
-- Staff may read only a message that someone reported (so they can act on harassment).
create policy messages_reported on public.messages for select to authenticated using (
  public.is_staff() and exists (select 1 from public.reports r
                                 where r.target_type = 'message' and r.target_id = messages.id
                                   and r.status in ('open', 'reviewing'))
);

-- Defence in depth: the API roles cannot write these tables even if a policy were added by mistake.
revoke all on public.conversations, public.conversation_participants, public.messages from anon;
revoke insert, update, delete on public.conversations, public.conversation_participants, public.messages from authenticated;

-- Reports may now target communities and messages (reporting a message requires being able to read it).
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('post', 'comment', 'theory', 'profile', 'scenario', 'mystery', 'community', 'message'));
drop policy reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and handled_by is null
              and (target_type <> 'message' or exists (select 1 from public.messages m where m.id = target_id)));

-- =====================================================================
-- 3. Functions
-- =====================================================================
-- May the current user start or continue messaging this person?
create or replace function public.can_message(p_other uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pol text; banned boolean;
begin
  if auth.uid() is null or p_other is null or p_other = auth.uid() then return false; end if;
  select message_policy, is_banned into pol, banned from public.profiles where id = p_other;
  if pol is null or banned then return false; end if;
  if public.is_blocked_between(auth.uid(), p_other) then return false; end if;
  if pol = 'everyone' then return true; end if;
  if pol = 'following' then return public.follows_user(p_other, auth.uid()); end if;
  return false;
end $$;

create or replace function public.start_conversation(p_other uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a uuid; b uuid; cid uuid;
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if me = p_other then raise exception 'You cannot message yourself' using errcode = '22023'; end if;
  perform 1 from public.profiles where id = p_other and not is_banned;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  if public.is_blocked_between(me, p_other) then raise exception 'You cannot message this user' using errcode = '42501'; end if;
  a := least(me, p_other); b := greatest(me, p_other);
  select id into cid from public.conversations where user_a = a and user_b = b;
  if cid is null then
    if not public.can_message(p_other) then
      raise exception 'This person is not accepting messages from you' using errcode = '42501';
    end if;
    insert into public.conversations (user_a, user_b) values (a, b) returning id into cid;
    insert into public.conversation_participants (conversation_id, user_id) values (cid, a), (cid, b);
  else
    update public.conversation_participants set hidden_at = null
     where conversation_id = cid and user_id = me and hidden_at is not null;
  end if;
  return cid;
end $$;

create or replace function public.send_message(p_conversation uuid, p_body text, p_image text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); c public.conversations%rowtype; other uuid; body text := btrim(coalesce(p_body, ''));
  mid uuid; recent int; links int;
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into c from public.conversations where id = p_conversation and (user_a = me or user_b = me);
  if not found then raise exception 'Conversation not found' using errcode = '42501'; end if;
  other := case when c.user_a = me then c.user_b else c.user_a end;
  if public.is_blocked_between(me, other) then raise exception 'You cannot message this user' using errcode = '42501'; end if;
  if not public.can_message(other) then
    raise exception 'This person is not accepting messages from you' using errcode = '42501';
  end if;
  if char_length(body) = 0 and p_image is null then raise exception 'Write a message or attach an image' using errcode = '22023'; end if;
  if char_length(body) > 2000 then raise exception 'Message is too long' using errcode = '22023'; end if;
  if p_image is not null and p_image !~ ('^' || me::text || '/' || p_conversation::text || '/[A-Za-z0-9._-]{1,120}$') then
    raise exception 'Invalid image' using errcode = '22023';
  end if;
  select count(*) into links from regexp_matches(body, 'https?://', 'gi');
  if links > 3 then raise exception 'Too many links in one message.' using errcode = 'P0001'; end if;
  select count(*) into recent from public.messages where sender_id = me and created_at > now() - interval '1 minute';
  if recent >= 20 and not public.is_staff() then
    raise exception 'Too many requests. Please slow down and try again later.' using errcode = 'P0001';
  end if;
  insert into public.messages (conversation_id, sender_id, body, image_path)
  values (p_conversation, me, body, p_image) returning id into mid;
  update public.conversations set last_message_at = now() where id = p_conversation;
  update public.conversation_participants set hidden_at = null
   where conversation_id = p_conversation and hidden_at is not null;
  perform public.push_notification(other, me, 'message', 'conversation', p_conversation, 'msg:' || p_conversation, true);
  return mid;
end $$;

create or replace function public.mark_conversation_read(p_conversation uuid) returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'Not authenticated' using errcode = '42501'; end if;
  perform 1 from public.conversation_participants where conversation_id = p_conversation and user_id = me;
  if not found then raise exception 'Conversation not found' using errcode = '42501'; end if;
  update public.messages set read_at = now()
   where conversation_id = p_conversation and sender_id <> me and read_at is null;
  get diagnostics n = row_count;
  update public.conversation_participants set last_read_at = now()
   where conversation_id = p_conversation and user_id = me;
  update public.notifications set read_at = now()
   where user_id = me and dedupe_key = 'msg:' || p_conversation and read_at is null;
  return n;
end $$;

-- "Delete" a conversation for me only: it disappears from my list and my copy of the history is cleared.
create or replace function public.hide_conversation(p_conversation uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.conversation_participants set hidden_at = now(), cleared_at = now()
   where conversation_id = p_conversation and user_id = auth.uid();
  if not found then raise exception 'Conversation not found' using errcode = '42501'; end if;
  update public.notifications set read_at = now()
   where user_id = auth.uid() and dedupe_key = 'msg:' || p_conversation and read_at is null;
end $$;

create or replace function public.conversation_list()
returns table (conversation_id uuid, other_id uuid, other_username text, other_avatar text,
               last_body text, last_has_image boolean, last_sender uuid, last_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  select c.id,
         o.id, o.username, o.avatar_url,
         lm.body, (lm.image_path is not null), lm.sender_id,
         coalesce(lm.created_at, c.created_at),
         (select count(*) from public.messages m
           where m.conversation_id = c.id and m.sender_id <> auth.uid() and m.read_at is null
             and (cp.cleared_at is null or m.created_at > cp.cleared_at))
    from public.conversation_participants cp
    join public.conversations c on c.id = cp.conversation_id
    join public.profiles o on o.id = case when c.user_a = auth.uid() then c.user_b else c.user_a end
    left join lateral (
      select m.body, m.image_path, m.sender_id, m.created_at from public.messages m
       where m.conversation_id = c.id and (cp.cleared_at is null or m.created_at > cp.cleared_at)
       order by m.created_at desc limit 1) lm on true
   where cp.user_id = auth.uid() and cp.hidden_at is null
   order by coalesce(lm.created_at, c.created_at) desc
$$;

create or replace function public.unread_message_count() returns bigint
language sql stable security definer set search_path = public as $$
  select count(*)
    from public.conversation_participants cp
    join public.messages m on m.conversation_id = cp.conversation_id
   where cp.user_id = auth.uid() and cp.hidden_at is null
     and m.sender_id <> auth.uid() and m.read_at is null
     and (cp.cleared_at is null or m.created_at > cp.cleared_at)
$$;

revoke all on function public.can_message(uuid), public.start_conversation(uuid),
  public.send_message(uuid, text, text), public.mark_conversation_read(uuid),
  public.hide_conversation(uuid), public.conversation_list(), public.unread_message_count() from public, anon;
grant execute on function public.can_message(uuid), public.start_conversation(uuid),
  public.send_message(uuid, text, text), public.mark_conversation_read(uuid),
  public.hide_conversation(uuid), public.conversation_list(), public.unread_message_count() to authenticated;

-- =====================================================================
-- 4. Private image storage: <sender-id>/<conversation-id>/<file>
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('message-images', 'message-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "mv message images insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'message-images'
              and (storage.foldername(name))[1] = auth.uid()::text
              and exists (select 1 from public.conversation_participants cp
                           where cp.conversation_id::text = (storage.foldername(name))[2] and cp.user_id = auth.uid()));

create policy "mv message images read" on storage.objects for select to authenticated
  using (bucket_id = 'message-images'
         and exists (select 1 from public.conversation_participants cp
                      where cp.conversation_id::text = (storage.foldername(name))[2] and cp.user_id = auth.uid()));

create policy "mv message images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'message-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- 5. Realtime (only where the Supabase publication exists)
-- =====================================================================
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['messages', 'notifications'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then null;
      end;
    end loop;
  end if;
end $$;
