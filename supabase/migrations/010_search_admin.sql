-- MINDVERSE 010: global search + admin overview (Phase 4, part 5).

-- ------------------------------------------------------------ recent searches
create table public.search_history (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  query      text not null check (char_length(query) between 2 and 80),
  created_at timestamptz not null default now()
);
create unique index search_history_unique on public.search_history (user_id, lower(query));
create index search_history_user_idx on public.search_history (user_id, created_at desc);
alter table public.search_history enable row level security;
create policy sh_read   on public.search_history for select to authenticated using (user_id = auth.uid());
create policy sh_delete on public.search_history for delete to authenticated using (user_id = auth.uid());
revoke all on public.search_history from anon;
revoke insert, update on public.search_history from authenticated;

create or replace function public.record_search(p_query text) returns void
language plpgsql security definer set search_path = public as $$
declare q text := btrim(coalesce(p_query, ''));
begin
  if auth.uid() is null or char_length(q) < 2 then return; end if;
  q := left(q, 80);
  insert into public.search_history (user_id, query) values (auth.uid(), q)
  on conflict (user_id, lower(query)) do update set created_at = now();
  -- keep only the 15 most recent
  delete from public.search_history
   where user_id = auth.uid() and id not in
     (select id from public.search_history where user_id = auth.uid() order by created_at desc limit 15);
end $$;
revoke all on function public.record_search(text) from public, anon;
grant execute on function public.record_search(text) to authenticated;

-- trigram indexes for fast partial matches
create index if not exists profiles_username_trgm    on public.profiles    using gin (username gin_trgm_ops);
create index if not exists communities_name_trgm     on public.communities using gin (name gin_trgm_ops);
create index if not exists scenarios_title_trgm      on public.what_if_scenarios using gin (title gin_trgm_ops);
create index if not exists mysteries_title_trgm      on public.mysteries   using gin (title gin_trgm_ops);
create index if not exists posts_title_trgm          on public.posts       using gin (title gin_trgm_ops);

-- --------------------------------------------------------------- global search
-- SECURITY INVOKER on purpose: every table is read under the caller's own RLS, so private
-- profiles' posts, private communities, drafts and hidden content never appear in results.
create or replace function public.global_search(
  p_query text, p_scopes text[] default null, p_category text default null, p_limit int default 8)
returns table (kind text, id uuid, slug text, title text, snippet text, category text, image_url text, score real)
language plpgsql stable security invoker set search_path = public as $$
declare
  q text := btrim(coalesce(p_query, ''));
  pat text;
  lim int := least(greatest(coalesce(p_limit, 8), 1), 25);
  want text[] := coalesce(p_scopes, array['user', 'community', 'post', 'whatif', 'mystery', 'discovery']);
begin
  if char_length(q) < 2 then return; end if;
  q := left(q, 80);
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  if 'user' = any(want) and p_category is null then
    return query
      select 'user'::text, p.id, p.username, p.username, left(p.bio, 140), null::text, p.avatar_url,
             (similarity(p.username, q) + case when lower(p.username) = lower(q) then 1 else 0 end)::real
        from public.profiles p
       where not p.is_banned and (p.username ilike pat or similarity(p.username, q) > 0.3)
       order by 8 desc, p.username limit lim;
  end if;

  if 'community' = any(want) then
    return query
      select 'community'::text, c.id, c.slug, c.name, left(c.description, 140), c.category, c.avatar_url,
             (similarity(c.name, q) + c.member_count * 0.0001)::real
        from public.communities c
       where c.status = 'active' and (p_category is null or c.category = p_category)
         and (c.name ilike pat or c.description ilike pat)
       order by 8 desc limit lim;
  end if;

  if 'post' = any(want) then
    return query
      select 'post'::text, po.id, null::text, po.title, left(po.body, 140), po.category, po.image_url,
             (similarity(po.title, q) + ts_rank(po.search, plainto_tsquery('english', q)))::real
        from public.posts po
       where not po.is_hidden and (p_category is null or po.category = p_category)
         and (po.title ilike pat or po.search @@ plainto_tsquery('english', q))
       order by 8 desc, po.created_at desc limit lim;
  end if;

  if 'whatif' = any(want) then
    return query
      select 'whatif'::text, s.id, s.slug, s.title, left(s.intro, 140), s.category, null::text,
             (similarity(s.title, q) + ts_rank(s.search, plainto_tsquery('english', q)))::real
        from public.what_if_scenarios s
       where s.status = 'published' and (p_category is null or s.category = p_category)
         and (s.title ilike pat or s.search @@ plainto_tsquery('english', q))
       order by 8 desc limit lim;
  end if;

  if 'mystery' = any(want) and p_category is null then
    return query
      select 'mystery'::text, m.id, null::text, m.title, left(m.story, 140), m.difficulty, null::text,
             similarity(m.title, q)::real
        from public.mysteries m
       where m.status = 'published' and (m.title ilike pat or m.story ilike pat)
       order by 8 desc limit lim;
  end if;

  if 'discovery' = any(want) then
    return query
      select 'discovery'::text, d.id, d.slug, d.title, left(d.summary, 140), d.category, null::text,
             similarity(d.title, q)::real
        from public.discoveries d
       where d.status = 'published' and (p_category is null or d.category = p_category)
         and (d.title ilike pat or d.summary ilike pat)
       order by 8 desc limit lim;
  end if;
end $$;
revoke all on function public.global_search(text, text[], text, int) from public;
grant execute on function public.global_search(text, text[], text, int) to anon, authenticated;

-- ------------------------------------------------------------ admin overview
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare active_users int; recent jsonb;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select count(distinct u) into active_users from (
    select author_id u from public.posts    where created_at > now() - interval '7 days'
    union select author_id from public.comments where created_at > now() - interval '7 days'
    union select user_id   from public.likes    where created_at > now() - interval '7 days'
    union select sender_id from public.messages where created_at > now() - interval '7 days'
  ) x;
  select coalesce(jsonb_agg(r order by (r ->> 'at') desc), '[]') into recent from (
    select jsonb_build_object('kind', 'moderation', 'label', m.action, 'actor', m.actor_name,
                              'target_type', m.target_type, 'at', m.created_at) r
      from public.moderation_actions m order by m.created_at desc limit 8
  ) y;
  return jsonb_build_object(
    'users',          (select count(*) from public.profiles),
    'suspended',      (select count(*) from public.profiles where is_banned),
    'active_users',   active_users,
    'posts',          (select count(*) from public.posts where not is_hidden),
    'communities',    (select count(*) from public.communities where status = 'active'),
    'questions',      (select count(*) from public.what_if_questions),
    'questions_pending', (select count(*) from public.what_if_questions where status = 'pending'),
    'reports_open',   (select count(*) from public.reports where status in ('open', 'reviewing')),
    'new_users_7d',   (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'recent',         recent);
end $$;

create or replace function public.admin_search_users(p_query text default '', p_limit int default 30)
returns table (id uuid, username text, role text, is_banned boolean, suspension_reason text, created_at timestamptz,
               post_count bigint, open_reports bigint)
language plpgsql stable security definer set search_path = public as $$
declare q text := btrim(coalesce(p_query, '')); pat text;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select p.id, p.username, p.role, p.is_banned, p.suspension_reason, p.created_at,
           (select count(*) from public.posts x where x.author_id = p.id),
           (select count(*) from public.reports r where r.target_type = 'profile' and r.target_id = p.id
              and r.status in ('open', 'reviewing'))
      from public.profiles p
     where q = '' or p.username ilike pat
     order by 8 desc, p.created_at desc
     limit least(greatest(coalesce(p_limit, 30), 1), 100);
end $$;

revoke all on function public.admin_stats(), public.admin_search_users(text, int) from public, anon;
grant execute on function public.admin_stats(), public.admin_search_users(text, int) to authenticated;
