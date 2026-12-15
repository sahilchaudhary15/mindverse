-- MINDVERSE 009: communities (Phase 4, part 4).
-- Roles: owner > moderator > member. Membership and role changes happen only through
-- the functions below; tables accept no direct writes from the API.

create table public.communities (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  name         text not null check (char_length(btrim(name)) between 3 and 60),
  description  text not null default '' check (char_length(description) <= 500),
  category     text check (category is null or char_length(category) <= 60),
  cover_url    text check (cover_url is null or char_length(cover_url) <= 500),
  avatar_url   text check (avatar_url is null or char_length(avatar_url) <= 500),
  rules        text not null default '' check (char_length(rules) <= 2000),
  visibility   text not null default 'public' check (visibility in ('public', 'private')),
  status       text not null default 'active' check (status in ('active', 'suspended')),
  suspension_reason text,
  owner_id     uuid not null references public.profiles(id) on delete cascade,
  member_count integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index communities_cat_idx     on public.communities (category, member_count desc);
create index communities_members_idx on public.communities (member_count desc);
create index communities_owner_idx   on public.communities (owner_id);
create trigger communities_updated before update on public.communities
  for each row execute function public.set_updated_at();

create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'moderator', 'member')),
  status       text not null default 'active' check (status in ('active', 'pending')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_members_user_idx on public.community_members (user_id, status);
-- exactly one owner per community
create unique index community_one_owner on public.community_members (community_id) where role = 'owner';

create trigger communities_rate before insert on public.communities
  for each row execute function public.rate_limit('owner_id', '5', '1 day');

-- keep member_count honest
create or replace function public.sync_member_count() returns trigger
language plpgsql security definer set search_path = public as $$
declare cid uuid := coalesce(new.community_id, old.community_id);
begin
  update public.communities set member_count =
    (select count(*) from public.community_members where community_id = cid and status = 'active')
  where id = cid;
  return null;
end $$;
create trigger community_members_count after insert or update or delete on public.community_members
  for each row execute function public.sync_member_count();

-- ------------------------------------------------------------------ helpers
create or replace function public.community_role(cid uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.community_members where community_id = cid and user_id = auth.uid() and status = 'active'
$$;
create or replace function public.is_community_member(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_members where community_id = cid and user_id = auth.uid() and status = 'active')
$$;
create or replace function public.can_moderate_community(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() or coalesce(public.community_role(cid) in ('owner', 'moderator'), false)
$$;
-- may the caller see this community's content (posts, member list)?
create or replace function public.community_readable(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() or exists (
    select 1 from public.communities c where c.id = cid and (
      (c.visibility = 'public' and c.status = 'active') or public.is_community_member(c.id)))
$$;
grant execute on function public.community_role(uuid), public.is_community_member(uuid),
  public.can_moderate_community(uuid), public.community_readable(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------- RLS
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
create policy communities_read on public.communities for select
  using ((visibility = 'public' and status = 'active') or public.is_community_member(id) or public.is_staff());
create policy cm_read on public.community_members for select
  using (user_id = auth.uid() or public.can_moderate_community(community_id)
         or (status = 'active' and public.community_readable(community_id)));
revoke insert, update, delete on public.communities, public.community_members from anon, authenticated;
revoke all on public.community_members from anon;

-- --------------------------------------------------- community posts reuse posts
alter table public.posts add column community_id uuid references public.communities(id) on delete cascade;
create index posts_community_idx on public.posts (community_id, created_at desc) where community_id is not null;

drop policy posts_read on public.posts;
create policy posts_read on public.posts for select using (
  (not is_hidden and not public.is_blocked_between(auth.uid(), author_id)
     and ((community_id is null and public.can_see_profile_content(author_id))
          or (community_id is not null and public.community_readable(community_id))))
  or author_id = auth.uid()
  or public.is_staff()
  or (community_id is not null and public.can_moderate_community(community_id))
);

drop policy posts_insert on public.posts;
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_hidden
    and (community_id is null or (public.is_community_member(community_id)
         and exists (select 1 from public.communities c where c.id = community_id and c.status = 'active'))));

-- a post can never move between communities
create or replace function public.guard_post_community() returns trigger
language plpgsql as $$
begin
  if new.community_id is distinct from old.community_id then
    raise exception 'A post cannot change community' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger posts_community_fixed before update on public.posts
  for each row execute function public.guard_post_community();

-- Only staff (or a community moderator acting through community_moderate_post) may change is_hidden;
-- otherwise an author could un-hide content a moderator removed.
create or replace function public.guard_hidden() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_hidden is distinct from old.is_hidden and auth.uid() is not null
     and not public.is_staff() and coalesce(current_setting('mindverse.moderating', true), 'off') <> 'on' then
    raise exception 'Only moderators can hide or restore content' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger posts_hidden_guard before update on public.posts
  for each row execute function public.guard_hidden();
create trigger comments_hidden_guard before update on public.comments
  for each row execute function public.guard_hidden();
create trigger theories_hidden_guard before update on public.community_theories
  for each row execute function public.guard_hidden();

-- ------------------------------------------------------------------ functions
create or replace function public.notify_community_mods(cid uuid, actor uuid, kind text, key text) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  for m in select user_id from public.community_members
            where community_id = cid and status = 'active' and role in ('owner', 'moderator') loop
    perform public.push_notification(m.user_id, actor, kind, 'community', cid, key || ':' || m.user_id);
  end loop;
end $$;
revoke all on function public.notify_community_mods(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function public.create_community(
  p_name text, p_slug text, p_description text, p_category text, p_rules text,
  p_visibility text, p_cover_url text default null, p_avatar_url text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); cid uuid; s text := lower(btrim(p_slug));
begin
  if uid is null or not public.is_active_user() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if (select count(*) from public.communities where owner_id = uid) >= 3 and not public.is_admin() then
    raise exception 'You can own up to 3 communities' using errcode = '53400';
  end if;
  if p_visibility not in ('public', 'private') then raise exception 'Invalid visibility' using errcode = '22023'; end if;
  insert into public.communities (slug, name, description, category, rules, visibility, cover_url, avatar_url, owner_id)
  values (s, btrim(p_name), coalesce(p_description, ''), p_category, coalesce(p_rules, ''), p_visibility,
          p_cover_url, p_avatar_url, uid)
  returning id into cid;
  insert into public.community_members (community_id, user_id, role) values (cid, uid, 'owner');
  return cid;
end $$;

create or replace function public.update_community(
  p_id uuid, p_name text, p_description text, p_category text, p_rules text, p_visibility text,
  p_cover_url text, p_avatar_url text) returns void
language plpgsql security definer set search_path = public as $$
declare old_vis text;
begin
  if not public.is_active_user() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if coalesce(public.community_role(p_id), '') <> 'owner' and not public.is_admin() then
    raise exception 'Only the owner can edit this community' using errcode = '42501';
  end if;
  if p_visibility not in ('public', 'private') then raise exception 'Invalid visibility' using errcode = '22023'; end if;
  select visibility into old_vis from public.communities where id = p_id;
  update public.communities set name = btrim(p_name), description = coalesce(p_description, ''), category = p_category,
         rules = coalesce(p_rules, ''), visibility = p_visibility, cover_url = p_cover_url, avatar_url = p_avatar_url
   where id = p_id;
  if not found then raise exception 'Community not found' using errcode = 'P0002'; end if;
  -- opening a private community approves everyone waiting
  if old_vis = 'private' and p_visibility = 'public' then
    update public.community_members set status = 'active' where community_id = p_id and status = 'pending';
  end if;
end $$;

create or replace function public.join_community(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); c public.communities%rowtype; cur public.community_members%rowtype;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into c from public.communities where id = p_id and status = 'active';
  if not found then raise exception 'Community not found' using errcode = 'P0002'; end if;
  if public.is_blocked_between(uid, c.owner_id) then raise exception 'You cannot join this community' using errcode = '42501'; end if;
  select * into cur from public.community_members where community_id = p_id and user_id = uid;
  if found then return case when cur.status = 'active' then 'joined' else 'requested' end; end if;
  if c.visibility = 'public' then
    insert into public.community_members (community_id, user_id) values (p_id, uid);
    return 'joined';
  end if;
  insert into public.community_members (community_id, user_id, status) values (p_id, uid, 'pending');
  perform public.notify_community_mods(p_id, uid, 'community', 'cjoin:' || p_id || ':' || uid);
  return 'requested';
end $$;

create or replace function public.leave_community(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  select role into r from public.community_members where community_id = p_id and user_id = auth.uid();
  if r is null then return; end if;
  if r = 'owner' then raise exception 'Transfer ownership before leaving' using errcode = '22023'; end if;
  delete from public.community_members where community_id = p_id and user_id = auth.uid();
end $$;

create or replace function public.respond_join_request(p_id uuid, p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_active_user() and public.can_moderate_community(p_id)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_accept then
    update public.community_members set status = 'active', joined_at = now()
     where community_id = p_id and user_id = p_user and status = 'pending';
    if found then
      perform public.push_notification(p_user, auth.uid(), 'community', 'community', p_id, 'caccept:' || p_id || ':' || p_user);
    end if;
  else
    delete from public.community_members where community_id = p_id and user_id = p_user and status = 'pending';
  end if;
end $$;

create or replace function public.set_member_role(p_id uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_role not in ('moderator', 'member') then raise exception 'Invalid role' using errcode = '22023'; end if;
  if not public.is_active_user() or (coalesce(public.community_role(p_id), '') <> 'owner' and not public.is_admin()) then
    raise exception 'Only the owner can change roles' using errcode = '42501';
  end if;
  update public.community_members set role = p_role
   where community_id = p_id and user_id = p_user and status = 'active' and role <> 'owner';
  if not found then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if public.is_admin() then
    perform public.log_admin_action('community.role', 'community', p_id, jsonb_build_object('user', p_user, 'role', p_role));
  end if;
end $$;

create or replace function public.remove_member(p_id uuid, p_user uuid, p_reason text default 'Removed by moderator') returns void
language plpgsql security definer set search_path = public as $$
declare mine text := public.community_role(p_id); theirs text;
begin
  if not public.is_active_user() or not public.can_moderate_community(p_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select role into theirs from public.community_members where community_id = p_id and user_id = p_user;
  if theirs is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if theirs = 'owner' then raise exception 'The owner cannot be removed' using errcode = '42501'; end if;
  -- moderators may only remove plain members; owner and staff may remove anyone else
  if theirs = 'moderator' and coalesce(mine, '') = 'moderator' then
    raise exception 'Moderators cannot remove other moderators' using errcode = '42501';
  end if;
  delete from public.community_members where community_id = p_id and user_id = p_user;
  perform public.log_moderation('community_remove_member', 'profile', p_user,
    coalesce(nullif(btrim(p_reason), ''), 'Removed by moderator'), null, p_id);
end $$;

create or replace function public.transfer_ownership(p_id uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.community_role(p_id), '') <> 'owner' then
    raise exception 'Only the owner can transfer ownership' using errcode = '42501';
  end if;
  if p_user = auth.uid() then return; end if;
  if not exists (select 1 from public.community_members where community_id = p_id and user_id = p_user and status = 'active') then
    raise exception 'New owner must be a member' using errcode = 'P0002';
  end if;
  update public.community_members set role = 'moderator' where community_id = p_id and user_id = auth.uid();
  update public.community_members set role = 'owner' where community_id = p_id and user_id = p_user;
  update public.communities set owner_id = p_user where id = p_id;
end $$;

create or replace function public.delete_community(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.community_role(p_id), '') <> 'owner' and not public.is_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if public.is_admin() and coalesce(public.community_role(p_id), '') <> 'owner' then
    perform public.log_admin_action('community.delete', 'community', p_id,
      jsonb_build_object('summary', (select name from public.communities where id = p_id)));
  end if;
  delete from public.communities where id = p_id;
end $$;

-- Owners/moderators (and staff) hide or restore a post inside their community.
create or replace function public.community_moderate_post(p_post uuid, p_action text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  if p_action not in ('remove', 'restore') then raise exception 'Unknown action' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  select community_id into cid from public.posts where id = p_post;
  if cid is null then raise exception 'Not a community post' using errcode = 'P0002'; end if;
  if not (public.is_active_user() and public.can_moderate_community(cid)) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform set_config('mindverse.moderating', 'on', true);
  update public.posts set is_hidden = (p_action = 'remove') where id = p_post;
  perform set_config('mindverse.moderating', 'off', true);
  perform public.log_moderation(case when p_action = 'remove' then 'community_remove_post' else 'restore' end,
                                'post', p_post, p_reason, null, cid);
end $$;

-- Admin: suspend or restore a whole community.
create or replace function public.admin_set_community_status(p_id uuid, p_suspended boolean, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  update public.communities
     set status = case when p_suspended then 'suspended' else 'active' end,
         suspension_reason = case when p_suspended then left(btrim(p_reason), 500) else null end
   where id = p_id;
  if not found then raise exception 'Community not found' using errcode = 'P0002'; end if;
  perform public.log_moderation(case when p_suspended then 'community_suspend' else 'community_restore' end,
                                'community', p_id, p_reason, null, p_id);
  perform public.log_admin_action('community.' || case when p_suspended then 'suspend' else 'restore' end,
                                  'community', p_id, jsonb_build_object('reason', p_reason));
end $$;

-- A private community shows only its public card to non-members.
create or replace function public.community_preview(p_slug text)
returns table (id uuid, slug text, name text, description text, category text, cover_url text, avatar_url text,
               visibility text, member_count int, my_status text)
language sql stable security definer set search_path = public as $$
  select c.id, c.slug, c.name, c.description, c.category, c.cover_url, c.avatar_url, c.visibility, c.member_count,
         (select m.status from public.community_members m where m.community_id = c.id and m.user_id = auth.uid())
    from public.communities c
   where c.slug = lower(p_slug) and (c.status = 'active' or public.is_staff() or public.is_community_member(c.id))
$$;

revoke all on function
  public.create_community(text, text, text, text, text, text, text, text),
  public.update_community(uuid, text, text, text, text, text, text, text),
  public.join_community(uuid), public.leave_community(uuid),
  public.respond_join_request(uuid, uuid, boolean), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid, text), public.transfer_ownership(uuid, uuid), public.delete_community(uuid),
  public.community_moderate_post(uuid, text, text), public.admin_set_community_status(uuid, boolean, text)
  from public, anon;
grant execute on function
  public.create_community(text, text, text, text, text, text, text, text),
  public.update_community(uuid, text, text, text, text, text, text, text),
  public.join_community(uuid), public.leave_community(uuid),
  public.respond_join_request(uuid, uuid, boolean), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid, text), public.transfer_ownership(uuid, uuid), public.delete_community(uuid),
  public.community_moderate_post(uuid, text, text), public.admin_set_community_status(uuid, boolean, text)
  to authenticated;
revoke all on function public.community_preview(text) from public;
grant execute on function public.community_preview(text) to anon, authenticated;

-- reports can target communities already (007 extended the check)
