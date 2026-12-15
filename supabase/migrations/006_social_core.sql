-- MINDVERSE 006: social core (Phase 4, part 1).
-- Privacy settings, private accounts and follow requests, follow suggestions, notification
-- infrastructure (de-duplication, preferences), mentions, post reactions, spam and
-- impersonation guards. Runs after 001-005. Existing tables are extended, never duplicated:
--   user_blocks    = public.blocks          content_reports = public.reports
--   message_reads  = messages.read_at (006b) community_roles = community_members.role (006c)

-- =====================================================================
-- 1. Profile privacy and suspension fields
-- =====================================================================
alter table public.profiles
  add column is_private         boolean not null default false,
  add column message_policy     text    not null default 'everyone'
    check (message_policy in ('everyone', 'following', 'nobody')),
  add column interaction_policy text    not null default 'everyone'
    check (interaction_policy in ('everyone', 'followers', 'nobody')),
  add column suspended_at       timestamptz,
  add column suspension_reason  text check (suspension_reason is null or char_length(suspension_reason) <= 500);

-- Users may never change role, suspension flag or suspension details (admins and the SQL editor may).
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.is_banned is distinct from old.is_banned
       or new.suspended_at is distinct from old.suspended_at
       or new.suspension_reason is distinct from old.suspension_reason then
      raise exception 'Not allowed to change role or ban status';
    end if;
  end if;
  new.id = old.id;
  return new;
end $$;

-- =====================================================================
-- 2. Visibility and interaction helpers
-- =====================================================================
create or replace function public.follows_user(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a is not null and exists (select 1 from public.follows where follower_id = a and following_id = b);
$$;

-- Can the current viewer see the posts of this author? Private accounts show them only to followers.
create or replace function public.can_see_profile_content(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid()
      or public.is_staff()
      or not exists (select 1 from public.profiles where id = owner and is_private)
      or public.follows_user(auth.uid(), owner);
$$;

-- Does the owner allow the current user to comment on or react to their content?
create or replace function public.can_interact(owner uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare pol text;
begin
  if owner is null or owner = auth.uid() then return true; end if;
  if auth.uid() is null then return false; end if;
  if public.is_blocked_between(auth.uid(), owner) then return false; end if;
  select interaction_policy into pol from public.profiles where id = owner;
  if pol is null or pol = 'everyone' then return true; end if;
  if pol = 'followers' then return public.follows_user(auth.uid(), owner); end if;
  return false;
end $$;

create or replace function public.can_comment_on(p_post uuid, p_theory uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare owner uuid;
begin
  if p_post is not null then
    select author_id into owner from public.posts where id = p_post;
    if owner is null then return false; end if;
    return public.can_interact(owner) and public.can_see_profile_content(owner);
  elsif p_theory is not null then
    select author_id into owner from public.community_theories where id = p_theory;
    return owner is not null and public.can_interact(owner);
  end if;
  return true;
end $$;

create or replace function public.can_like(p_type text, p_id uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare owner uuid;
begin
  if p_type = 'post' then
    select author_id into owner from public.posts where id = p_id;
    if owner is null then return false; end if;
    return public.can_interact(owner) and public.can_see_profile_content(owner);
  elsif p_type = 'comment' then
    select author_id into owner from public.comments where id = p_id;
  elsif p_type = 'theory' then
    select author_id into owner from public.community_theories where id = p_id;
  else
    return true;
  end if;
  return owner is null or public.can_interact(owner);
end $$;

grant execute on function public.follows_user(uuid, uuid), public.can_see_profile_content(uuid),
  public.can_interact(uuid), public.can_comment_on(uuid, uuid), public.can_like(text, uuid) to anon, authenticated;

-- Tighten existing policies (posts get their community clause in 008).
drop policy posts_read on public.posts;
create policy posts_read on public.posts for select using (
  (not is_hidden and not public.is_blocked_between(auth.uid(), author_id) and public.can_see_profile_content(author_id))
  or author_id = auth.uid() or public.is_staff()
);

drop policy comments_insert on public.comments;
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_hidden
              and public.can_comment_on(post_id, theory_id));

drop policy likes_insert on public.likes;
create policy likes_insert on public.likes for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and public.can_like(target_type, target_id));

-- =====================================================================
-- 3. Follows: private accounts, requests, suggestions
-- =====================================================================
create table public.follow_requests (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id    uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);
create index follow_requests_target_idx on public.follow_requests (target_id, created_at desc);
alter table public.follow_requests enable row level security;
create policy fr_read on public.follow_requests for select to authenticated
  using (requester_id = auth.uid() or target_id = auth.uid());
-- The requester can cancel; the target can decline. Creating and accepting go through RPCs.
create policy fr_delete on public.follow_requests for delete to authenticated
  using (requester_id = auth.uid() or target_id = auth.uid());

-- Who follows whom stays visible, except the follower lists of private accounts.
drop policy follows_read on public.follows;
create policy follows_read on public.follows for select using (
  follower_id = auth.uid() or following_id = auth.uid() or public.can_see_profile_content(following_id)
);

drop policy follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.is_active_user()
              and not public.is_blocked_between(follower_id, following_id)
              and not exists (select 1 from public.profiles p where p.id = following_id and p.is_private));

-- A user can unfollow, and can also remove a follower from their own list.
drop policy follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated
  using (follower_id = auth.uid() or following_id = auth.uid());

create trigger follows_rate before insert on public.follows
  for each row execute function public.rate_limit('follower_id', '100', '1 hour');

create or replace function public.follow_user(p_target uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tgt public.profiles%rowtype; recent int;
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if me = p_target then raise exception 'You cannot follow yourself' using errcode = '22023'; end if;
  select * into tgt from public.profiles where id = p_target and not is_banned;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  if public.is_blocked_between(me, p_target) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if public.follows_user(me, p_target) then return 'following'; end if;
  select (select count(*) from public.follows where follower_id = me and created_at > now() - interval '1 hour')
       + (select count(*) from public.follow_requests where requester_id = me and created_at > now() - interval '1 hour')
    into recent;
  if recent >= 100 then raise exception 'Too many requests. Please slow down and try again later.' using errcode = 'P0001'; end if;
  if tgt.is_private then
    insert into public.follow_requests (requester_id, target_id) values (me, p_target) on conflict do nothing;
    perform public.push_notification(p_target, me, 'follow_request', 'profile', me, 'freq:' || me);
    return 'requested';
  end if;
  insert into public.follows (follower_id, following_id) values (me, p_target) on conflict do nothing;
  return 'following';
end $$;

create or replace function public.respond_follow_request(p_requester uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  delete from public.follow_requests where requester_id = p_requester and target_id = me;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if p_accept and not public.is_blocked_between(me, p_requester) then
    insert into public.follows (follower_id, following_id) values (p_requester, me) on conflict do nothing;
    perform public.push_notification(p_requester, me, 'follow_accept', 'profile', me, 'facc:' || me);
  end if;
end $$;

-- Going public approves every waiting request.
create or replace function public.on_profile_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.is_private and not new.is_private then
    insert into public.follows (follower_id, following_id)
      select requester_id, new.id from public.follow_requests where target_id = new.id
        and not public.is_blocked_between(requester_id, new.id)
    on conflict do nothing;
    delete from public.follow_requests where target_id = new.id;
  end if;
  return new;
end $$;
create trigger profiles_public after update of is_private on public.profiles
  for each row execute function public.on_profile_public();

-- Counts are exact even for private accounts (the follower list itself stays hidden).
create or replace function public.follow_counts(p_user uuid)
returns table (followers bigint, following bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.follows where following_id = p_user),
         (select count(*) from public.follows where follower_id = p_user)
$$;

-- Relationship of the current user to another user.
create or replace function public.follow_status(p_user uuid)
returns table (following boolean, followed_by boolean, requested boolean, blocked boolean, blocked_by boolean)
language sql stable security definer set search_path = public as $$
  select public.follows_user(auth.uid(), p_user),
         public.follows_user(p_user, auth.uid()),
         exists (select 1 from public.follow_requests where requester_id = auth.uid() and target_id = p_user),
         exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = p_user),
         exists (select 1 from public.blocks where blocker_id = p_user and blocked_id = auth.uid())
$$;

-- People you may know: followed by the people you follow, then active newcomers.
create or replace function public.follow_suggestions(p_limit int default 8)
returns table (user_id uuid, username text, avatar_url text, is_private boolean, mutual_count bigint)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as id),
  fof as (
    select f2.following_id as uid, count(*) as n
      from public.follows f1
      join public.follows f2 on f2.follower_id = f1.following_id
     where f1.follower_id = (select id from me)
     group by f2.following_id
  )
  select p.id, p.username, p.avatar_url, p.is_private, coalesce(fof.n, 0)
    from public.profiles p
    left join fof on fof.uid = p.id
   where (select id from me) is not null
     and p.id <> (select id from me)
     and not p.is_banned
     and not exists (select 1 from public.follows x where x.follower_id = (select id from me) and x.following_id = p.id)
     and not exists (select 1 from public.follow_requests r where r.requester_id = (select id from me) and r.target_id = p.id)
     and not public.is_blocked_between((select id from me), p.id)
   order by coalesce(fof.n, 0) desc, p.created_at desc
   limit least(greatest(p_limit, 1), 30)
$$;

-- Blocking removes any follow relationship and pending request in both directions.
create or replace function public.on_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows
   where (follower_id = new.blocker_id and following_id = new.blocked_id)
      or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.follow_requests
   where (requester_id = new.blocker_id and target_id = new.blocked_id)
      or (requester_id = new.blocked_id and target_id = new.blocker_id);
  return new;
end $$;
create trigger blocks_effect after insert on public.blocks
  for each row execute function public.on_block();

-- =====================================================================
-- 4. Notifications: kinds, de-duplication, preferences, one place that inserts
-- =====================================================================
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in
  ('follow', 'follow_request', 'follow_accept', 'like', 'comment', 'reply', 'mention', 'message',
   'question', 'theory', 'challenge', 'community', 'system'));
alter table public.notifications add column dedupe_key text;
create unique index notifications_dedupe_idx on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

create table public.notification_preferences (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  follows    boolean not null default true,
  likes      boolean not null default true,
  comments   boolean not null default true,
  mentions   boolean not null default true,
  messages   boolean not null default true,
  challenges boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
create policy nprefs_read   on public.notification_preferences for select to authenticated using (user_id = auth.uid());
create policy nprefs_insert on public.notification_preferences for insert to authenticated with check (user_id = auth.uid());
create policy nprefs_update on public.notification_preferences for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create trigger nprefs_updated before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- Every notification is created here: self-notifications, blocked users, switched-off
-- categories and duplicates are all filtered in one place.
create or replace function public.push_notification(
  p_user uuid, p_actor uuid, p_kind text, p_target_type text, p_target_id uuid,
  p_key text default null, p_refresh boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare col text; allowed boolean := true;
begin
  if p_user is null or p_user = p_actor then return; end if;
  if p_actor is not null and public.is_blocked_between(p_user, p_actor) then return; end if;
  col := case p_kind
    when 'follow' then 'follows' when 'follow_request' then 'follows' when 'follow_accept' then 'follows'
    when 'like' then 'likes' when 'comment' then 'comments' when 'reply' then 'comments'
    when 'mention' then 'mentions' when 'message' then 'messages' when 'challenge' then 'challenges'
    else null end;
  if col is not null then
    execute format('select coalesce((select %I from public.notification_preferences where user_id = $1), true)', col)
      into allowed using p_user;
    if not allowed then return; end if;
  end if;
  if p_refresh and p_key is not null then
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id, dedupe_key)
    values (p_user, p_actor, p_kind, p_target_type, p_target_id, p_key)
    on conflict (user_id, dedupe_key) where dedupe_key is not null
    do update set created_at = now(), read_at = null, actor_id = excluded.actor_id;
  else
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id, dedupe_key)
    values (p_user, p_actor, p_kind, p_target_type, p_target_id, p_key)
    on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  end if;
end $$;
revoke all on function public.push_notification(uuid, uuid, text, text, uuid, text, boolean) from public, anon, authenticated;

create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification(new.following_id, new.follower_id, 'follow', 'profile', new.follower_id, 'follow:' || new.follower_id);
  return new;
end $$;

create or replace function public.notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; k text := 'like';
begin
  if new.target_type = 'post' then
    select author_id into owner from public.posts where id = new.target_id;
  elsif new.target_type = 'comment' then
    select author_id into owner from public.comments where id = new.target_id;
  elsif new.target_type = 'theory' then
    select author_id into owner from public.community_theories where id = new.target_id;
  end if;
  perform public.push_notification(owner, new.user_id, k, new.target_type, new.target_id,
                                   'like:' || new.target_type || ':' || new.target_id || ':' || new.user_id);
  return new;
end $$;

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.parent_id is not null then
    select author_id into owner from public.comments where id = new.parent_id;
  elsif new.post_id is not null then
    select author_id into owner from public.posts where id = new.post_id;
  elsif new.theory_id is not null then
    select author_id into owner from public.community_theories where id = new.theory_id;
  end if;
  perform public.push_notification(owner, new.author_id,
    case when new.parent_id is null then 'comment' else 'reply' end, 'comment', new.id, 'comment:' || new.id);
  return new;
end $$;

-- Achievements are the "challenge" notifications.
create or replace function public.notify_achievement() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification(new.user_id, null, 'challenge', 'achievement', new.achievement_id, 'ach:' || new.achievement_id);
  return new;
end $$;
create trigger user_achievements_notify after insert on public.user_achievements
  for each row execute function public.notify_achievement();

-- Admin and the system can still use the old status trigger; make it dedupe-safe too.
create or replace function public.notify_question_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('under_review', 'approved', 'rejected') then
    perform public.push_notification(new.author_id, null, 'system', 'question', new.id,
                                     'q:' || new.id || ':' || new.status);
  end if;
  return new;
end $$;

-- =====================================================================
-- 5. Mentions (@username in posts and comments)
-- =====================================================================
create or replace function public.notify_mentions(p_author uuid, p_text text, p_type text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  for u in
    select distinct p.id
      from regexp_matches(coalesce(p_text, ''), '@([A-Za-z0-9_]{3,20})', 'g') m
      join public.profiles p on lower(p.username) = lower(m[1])
     where p.id <> p_author and not p.is_banned
     limit 5
  loop
    -- someone already told about this comment (reply/comment) is not notified twice
    if p_type = 'comment' and exists (select 1 from public.notifications where user_id = u and dedupe_key = 'comment:' || p_id) then
      continue;
    end if;
    perform public.push_notification(u, p_author, 'mention', p_type, p_id, 'mention:' || p_type || ':' || p_id || ':' || u);
  end loop;
end $$;
revoke all on function public.notify_mentions(uuid, text, text, uuid) from public, anon, authenticated;

create or replace function public.trg_comment_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_mentions(new.author_id, new.body, 'comment', new.id);
  return new;
end $$;
create trigger comments_zmention after insert on public.comments
  for each row execute function public.trg_comment_mentions();

create or replace function public.trg_post_mentions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_mentions(new.author_id, new.title || ' ' || new.body, 'post', new.id);
  return new;
end $$;
create trigger posts_zmention after insert on public.posts
  for each row execute function public.trg_post_mentions();

-- =====================================================================
-- 6. Post reactions (in addition to likes)
-- =====================================================================
create table public.post_reactions (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid not null references public.posts(id) on delete cascade,
  reaction   text not null check (reaction in ('insightful', 'mind_blown', 'curious', 'inspiring')),
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index post_reactions_post_idx on public.post_reactions (post_id, reaction);
alter table public.post_reactions enable row level security;
-- A reaction is readable exactly when its post is readable (the subquery obeys posts RLS).
create policy reactions_read on public.post_reactions for select
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy reactions_insert on public.post_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and public.can_like('post', post_id));
create policy reactions_update on public.post_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_like('post', post_id));
create policy reactions_delete on public.post_reactions for delete to authenticated using (user_id = auth.uid());
create trigger reactions_rate before insert on public.post_reactions
  for each row execute function public.rate_limit('user_id', '300', '1 hour');

create or replace function public.notify_reaction() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  select author_id into owner from public.posts where id = new.post_id;
  perform public.push_notification(owner, new.user_id, 'like', 'post', new.post_id, 'react:' || new.post_id || ':' || new.user_id);
  return new;
end $$;
create trigger reactions_notify after insert on public.post_reactions
  for each row execute function public.notify_reaction();

create or replace function public.reaction_state(p_posts uuid[])
returns table (post_id uuid, reaction text, n bigint, mine boolean)
language sql stable security invoker set search_path = public as $$
  select r.post_id, r.reaction, count(*), coalesce(bool_or(r.user_id = auth.uid()), false)
    from public.post_reactions r
   where r.post_id = any (p_posts)
   group by r.post_id, r.reaction
$$;
grant execute on function public.reaction_state(uuid[]) to anon, authenticated;

-- =====================================================================
-- 7. Spam and impersonation guards
-- =====================================================================
-- Too many links, or the same long text posted again within ten minutes.
create or replace function public.guard_spam() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
        txt text := coalesce(to_jsonb(new) ->> tg_argv[1], '');
        links int;
begin
  if auth.uid() is null or public.is_staff() then return new; end if;
  select count(*) into links from regexp_matches(txt, 'https?://', 'gi');
  if links > 3 then
    raise exception 'Too many links in one message.' using errcode = 'P0001';
  end if;
  if char_length(txt) >= 12 and exists (
       select 1 from public.comments c where tg_table_name = 'comments' and c.author_id = who
          and c.body = txt and c.created_at > now() - interval '10 minutes'
       union all
       select 1 from public.posts p where tg_table_name = 'posts' and p.author_id = who
          and p.body = txt and p.created_at > now() - interval '10 minutes') then
    raise exception 'You already posted this. Please do not repeat yourself.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger comments_spam before insert on public.comments
  for each row execute function public.guard_spam('author_id', 'body');
create trigger posts_spam before insert on public.posts
  for each row execute function public.guard_spam('author_id', 'body');

-- Reserved names and look-alikes (bob_b vs bobb, l33t digits) cannot be claimed by ordinary users.
create or replace function public.username_key(n text) returns text
language sql immutable as $$
  select translate(lower(replace(n, '_', '')), '0135', 'oles')
$$;

create or replace function public.guard_username() returns trigger
language plpgsql security definer set search_path = public as $$
declare reserved boolean; clash boolean;
begin
  if tg_op = 'UPDATE' and new.username is not distinct from old.username then return new; end if;
  if tg_op = 'UPDATE' and public.is_admin() then return new; end if;
  reserved := public.username_key(new.username) in
    ('admin', 'administrator', 'moderator', 'mod', 'mindverse', 'support', 'staff', 'official', 'system', 'help', 'security', 'team');
  select exists (select 1 from public.profiles p
                  where p.id <> new.id and public.username_key(p.username) = public.username_key(new.username)) into clash;
  if reserved or clash then
    if tg_op = 'INSERT' then
      -- signup must never fail: fall back to a generated name
      new.username := 'user_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
    else
      raise exception 'That username is not available' using errcode = '23505';
    end if;
  end if;
  return new;
end $$;
create trigger profiles_username_guard before insert or update of username on public.profiles
  for each row execute function public.guard_username();

-- =====================================================================
-- 8. Function privileges
-- =====================================================================
revoke all on function public.follow_user(uuid), public.respond_follow_request(uuid, boolean),
  public.follow_suggestions(int) from public, anon;
grant execute on function public.follow_user(uuid), public.respond_follow_request(uuid, boolean),
  public.follow_suggestions(int) to authenticated;
grant execute on function public.follow_counts(uuid) to anon, authenticated;
revoke all on function public.follow_status(uuid) from public, anon;
grant execute on function public.follow_status(uuid) to authenticated;
