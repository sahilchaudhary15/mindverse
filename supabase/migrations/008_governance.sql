-- MINDVERSE 008: governance (Phase 4, part 3).
-- Append-only audit log of administrator actions, moderation actions with recorded reasons,
-- announcements, and the database-verified moderation functions. Nothing here trusts the
-- frontend: every function checks the caller's role in the database.

-- =====================================================================
-- 1. Append-only records
-- =====================================================================
-- No foreign keys on purpose: a record must survive the deletion of the people it mentions.
create table public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid,
  actor_name  text,
  action      text not null check (char_length(action) <= 80),
  target_type text,
  target_id   uuid,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_created_idx on public.admin_audit_logs (created_at desc);
create index audit_actor_idx   on public.admin_audit_logs (actor_id, created_at desc);

create table public.moderation_actions (
  id           uuid primary key default gen_random_uuid(),
  actor_id     uuid,
  actor_name   text,
  action       text not null check (action in
    ('remove', 'restore', 'suspend_user', 'restore_user', 'report_resolved', 'report_dismissed', 'report_reviewing',
     'community_remove_post', 'community_remove_member', 'community_suspend', 'community_restore')),
  target_type  text not null,
  target_id    uuid not null,
  reason       text not null check (char_length(btrim(reason)) between 3 and 500),
  report_id    uuid references public.reports(id) on delete set null,
  community_id uuid,
  created_at   timestamptz not null default now()
);
create index modactions_created_idx on public.moderation_actions (created_at desc);
create index modactions_target_idx  on public.moderation_actions (target_type, target_id);
create index modactions_comm_idx    on public.moderation_actions (community_id, created_at desc);

create or replace function public.forbid_change() returns trigger
language plpgsql as $$
begin
  raise exception 'Audit and moderation records cannot be changed or deleted' using errcode = '42501';
end $$;
create trigger audit_immutable before update or delete on public.admin_audit_logs
  for each row execute function public.forbid_change();
create trigger audit_no_truncate before truncate on public.admin_audit_logs
  for each statement execute function public.forbid_change();
create trigger modactions_immutable before update or delete on public.moderation_actions
  for each row execute function public.forbid_change();

alter table public.admin_audit_logs  enable row level security;
alter table public.moderation_actions enable row level security;
create policy audit_read on public.admin_audit_logs for select to authenticated using (public.is_admin());
create policy modactions_read on public.moderation_actions for select to authenticated using (public.is_staff());
revoke all on public.admin_audit_logs, public.moderation_actions from anon;
revoke insert, update, delete on public.admin_audit_logs, public.moderation_actions from authenticated;

create or replace function public.log_admin_action(p_action text, p_target_type text, p_target_id uuid, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.admin_audit_logs (actor_id, actor_name, action, target_type, target_id, details)
  values (auth.uid(), (select username from public.profiles where id = auth.uid()),
          p_action, p_target_type, p_target_id, coalesce(p_details, '{}'));
end $$;
revoke all on function public.log_admin_action(text, text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.log_moderation(p_action text, p_type text, p_id uuid, p_reason text,
                                                 p_report uuid default null, p_community uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.moderation_actions (actor_id, actor_name, action, target_type, target_id, reason, report_id, community_id)
  values (auth.uid(), (select username from public.profiles where id = auth.uid()),
          p_action, p_type, p_id, p_reason, p_report, p_community);
end $$;
revoke all on function public.log_moderation(text, text, uuid, text, uuid, uuid) from public, anon, authenticated;

-- =====================================================================
-- 2. Automatic audit of administrator changes to managed content
-- =====================================================================
-- Attached to tables administrators manage. Only changes made by a signed-in admin
-- (or, for 'staff' tables, a moderator) are recorded; the SQL editor and triggers are not.
create or replace function public.audit_row_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb; o jsonb; changed text[]; ok boolean;
begin
  if auth.uid() is null then return null; end if;
  ok := case when tg_argv[0] = 'staff' then public.is_staff() else public.is_admin() end;
  if not ok then return null; end if;
  r := to_jsonb(coalesce(new, old));
  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select coalesce(array_agg(k order by k), '{}') into changed
      from jsonb_object_keys(r) k where k not in ('updated_at', 'search') and (r -> k) is distinct from (o -> k);
    if changed = '{}' then return null; end if;
  end if;
  perform public.log_admin_action(
    tg_table_name || '.' || lower(tg_op), tg_table_name, nullif(r ->> 'id', '')::uuid,
    jsonb_build_object('summary', left(coalesce(r ->> 'title', r ->> 'name', r ->> 'slug', r ->> 'question', ''), 120))
      || case when tg_op = 'UPDATE' then jsonb_build_object('changed', to_jsonb(changed)) else '{}'::jsonb end);
  return null;
end $$;

create trigger audit_scenarios  after insert or update or delete on public.what_if_scenarios
  for each row execute function public.audit_row_change('admin');
create trigger audit_branches   after insert or update or delete on public.scenario_branches
  for each row execute function public.audit_row_change('admin');
create trigger audit_discoveries after insert or update or delete on public.discoveries
  for each row execute function public.audit_row_change('admin');
create trigger audit_mysteries  after insert or update or delete on public.mysteries
  for each row execute function public.audit_row_change('admin');
create trigger audit_quizzes    after insert or update or delete on public.quizzes
  for each row execute function public.audit_row_change('admin');
create trigger audit_achievements after insert or update or delete on public.achievements
  for each row execute function public.audit_row_change('admin');
create trigger audit_missions   after insert or update or delete on public.missions
  for each row execute function public.audit_row_change('admin');
create trigger audit_questions  after update on public.what_if_questions
  for each row execute function public.audit_row_change('staff');

-- Role and suspension changes are always recorded, with the reason.
create or replace function public.audit_profile_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then return null; end if;
  if new.role is distinct from old.role then
    perform public.log_admin_action('profiles.role', 'profile', new.id,
      jsonb_build_object('summary', new.username, 'from', old.role, 'to', new.role));
  end if;
  if new.is_banned is distinct from old.is_banned then
    perform public.log_admin_action(case when new.is_banned then 'profiles.suspend' else 'profiles.restore' end,
      'profile', new.id, jsonb_build_object('summary', new.username, 'reason', new.suspension_reason));
  end if;
  return null;
end $$;
create trigger audit_profiles after update on public.profiles
  for each row execute function public.audit_profile_change();

-- =====================================================================
-- 3. Announcements
-- =====================================================================
create table public.announcements (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 3 and 120),
  body         text not null default '' check (char_length(body) <= 2000),
  level        text not null default 'info' check (level in ('info', 'important', 'warning')),
  status       text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz,
  ends_at      timestamptz,
  updated_at   timestamptz not null default now()
);
create index announcements_active_idx on public.announcements (status, published_at desc);
create trigger announcements_updated before update on public.announcements
  for each row execute function public.set_updated_at();

create or replace function public.announcement_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); end if;
  if new.status = 'active' and (tg_op = 'INSERT' or old.status <> 'active') then new.published_at := now(); end if;
  return new;
end $$;
create trigger announcements_defaults before insert or update on public.announcements
  for each row execute function public.announcement_defaults();
create trigger audit_announcements after insert or update or delete on public.announcements
  for each row execute function public.audit_row_change('admin');

alter table public.announcements enable row level security;
create policy announcements_read on public.announcements for select
  using ((status = 'active' and (ends_at is null or ends_at > now())) or public.is_admin());
create policy announcements_admin on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- 4. Moderation functions (staff = moderator or admin; admin-only where noted)
-- =====================================================================
alter table public.reports
  add column resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500),
  add column handled_at timestamptz;

-- Reports are closed only through resolve_report(), so every decision carries a reason.
drop policy reports_staff_update on public.reports;

create or replace function public.moderate_content(p_type text, p_id uuid, p_action text, p_reason text, p_report uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare hide boolean := (p_action = 'remove'); n int;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_action not in ('remove', 'restore') then raise exception 'Unknown action' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  if p_type = 'post' then
    update public.posts set is_hidden = hide where id = p_id;
  elsif p_type = 'comment' then
    update public.comments set is_hidden = hide where id = p_id;
  elsif p_type = 'theory' then
    update public.community_theories set is_hidden = hide where id = p_id;
  else
    raise exception 'Unsupported content type' using errcode = '22023';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Content not found' using errcode = 'P0002'; end if;
  perform public.log_moderation(p_action, p_type, p_id, p_reason, p_report);
  if public.is_admin() then
    perform public.log_admin_action('moderate.' || p_action, p_type, p_id, jsonb_build_object('reason', p_reason));
  end if;
end $$;

create or replace function public.resolve_report(p_report uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports%rowtype;
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_status not in ('reviewing', 'resolved', 'dismissed') then raise exception 'Unknown status' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  select * into r from public.reports where id = p_report;
  if not found then raise exception 'Report not found' using errcode = 'P0002'; end if;
  update public.reports
     set status = p_status, handled_by = auth.uid(), resolution_note = left(btrim(p_note), 500),
         handled_at = case when p_status = 'reviewing' then null else now() end
   where id = p_report;
  perform public.log_moderation('report_' || p_status, r.target_type, r.target_id, p_note, p_report);
end $$;

-- Suspend or restore an account (admin only). Admins cannot be suspended and cannot suspend themselves.
create or replace function public.admin_set_suspension(p_user uuid, p_suspended boolean, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare t public.profiles%rowtype;
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot suspend yourself' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'A reason is required' using errcode = '22023'; end if;
  select * into t from public.profiles where id = p_user;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
  if t.role = 'admin' then raise exception 'Administrators cannot be suspended' using errcode = '42501'; end if;
  update public.profiles
     set is_banned = p_suspended,
         suspended_at = case when p_suspended then now() else null end,
         suspension_reason = case when p_suspended then left(btrim(p_reason), 500) else null end
   where id = p_user;
  perform public.log_moderation(case when p_suspended then 'suspend_user' else 'restore_user' end,
                                'profile', p_user, p_reason);
end $$;

create or replace function public.admin_set_role(p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_role not in ('user', 'moderator', 'admin') then raise exception 'Unknown role' using errcode = '22023'; end if;
  if p_user = auth.uid() then raise exception 'You cannot change your own role' using errcode = '22023'; end if;
  update public.profiles set role = p_role where id = p_user;
  if not found then raise exception 'User not found' using errcode = 'P0002'; end if;
end $$;

revoke all on function public.moderate_content(text, uuid, text, text, uuid), public.resolve_report(uuid, text, text),
  public.admin_set_suspension(uuid, boolean, text), public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.moderate_content(text, uuid, text, text, uuid), public.resolve_report(uuid, text, text),
  public.admin_set_suspension(uuid, boolean, text), public.admin_set_role(uuid, text) to authenticated;
