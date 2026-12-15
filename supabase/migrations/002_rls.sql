-- MINDVERSE 002: Row Level Security. Run second, right after 001_schema.sql.
-- Every table has RLS enabled. Anything without a policy for an operation is denied.

-- ----------------------------------------------------------------- helpers
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and not is_banned);
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role in ('admin', 'moderator') and not is_banned);
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not is_banned);
$$;

create or replace function public.is_blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

grant execute on function public.is_admin(), public.is_staff(), public.is_active_user(),
  public.is_blocked_between(uuid, uuid) to anon, authenticated;

-- Users may never change their own role or ban flag. Direct SQL-editor
-- sessions (auth.uid() is null) are allowed so the first admin can be set.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role or new.is_banned is distinct from old.is_banned then
      raise exception 'Not allowed to change role or ban status';
    end if;
  end if;
  new.id = old.id;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.guard_profile_update();

-- --------------------------------------------------------- enable RLS
alter table public.profiles           enable row level security;
alter table public.categories         enable row level security;
alter table public.posts              enable row level security;
alter table public.what_if_questions  enable row level security;
alter table public.what_if_scenarios  enable row level security;
alter table public.scenario_branches  enable row level security;
alter table public.community_theories enable row level security;
alter table public.mysteries          enable row level security;
alter table public.mystery_solutions  enable row level security;
alter table public.quizzes            enable row level security;
alter table public.quiz_questions     enable row level security;
alter table public.quiz_question_keys enable row level security;
alter table public.quiz_attempts      enable row level security;
alter table public.achievements       enable row level security;
alter table public.user_achievements  enable row level security;
alter table public.user_xp            enable row level security;
alter table public.comments           enable row level security;
alter table public.likes              enable row level security;
alter table public.follows            enable row level security;
alter table public.saved_posts        enable row level security;
alter table public.blocks             enable row level security;
alter table public.notifications      enable row level security;
alter table public.reports            enable row level security;

-- ---------------------------------------------------------------- profiles
-- Profiles hold only public fields (no email); email lives in auth.users.
create policy profiles_read   on public.profiles for select using (true);
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- No insert policy: rows are created by the signup trigger. No delete policy.

-- -------------------------------------------------------------- categories
create policy categories_read  on public.categories for select using (true);
create policy categories_admin on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------- posts
create policy posts_read on public.posts for select using (
  (not is_hidden and not public.is_blocked_between(auth.uid(), author_id))
  or author_id = auth.uid() or public.is_staff()
);
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_hidden);
create policy posts_update_own on public.posts for update to authenticated
  using (author_id = auth.uid() and public.is_active_user())
  with check (author_id = auth.uid() and not is_hidden);
create policy posts_staff_update on public.posts for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid() or public.is_staff());

-- --------------------------------------------------------- what_if_questions
create policy wiq_read on public.what_if_questions for select to authenticated
  using (author_id = auth.uid() or public.is_staff());
create policy wiq_insert on public.what_if_questions for insert to authenticated
  with check (author_id = auth.uid() and status = 'pending' and public.is_active_user());
create policy wiq_update_own on public.what_if_questions for update to authenticated
  using (author_id = auth.uid() and status = 'pending')
  with check (author_id = auth.uid() and status = 'pending');
create policy wiq_staff_update on public.what_if_questions for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy wiq_delete on public.what_if_questions for delete to authenticated
  using ((author_id = auth.uid() and status = 'pending') or public.is_admin());

-- ---------------------------------------------------- what_if_scenarios etc.
create policy wis_read  on public.what_if_scenarios for select
  using (status = 'published' or public.is_admin());
create policy wis_admin on public.what_if_scenarios for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy branches_read on public.scenario_branches for select using (
  public.is_admin() or exists (select 1 from public.what_if_scenarios s
                               where s.id = scenario_id and s.status = 'published')
);
create policy branches_admin on public.scenario_branches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy theories_read on public.community_theories for select using (
  (not is_hidden and not public.is_blocked_between(auth.uid(), author_id))
  or author_id = auth.uid() or public.is_staff()
);
create policy theories_insert on public.community_theories for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_hidden
              and exists (select 1 from public.what_if_scenarios s
                          where s.id = scenario_id and s.status = 'published'));
create policy theories_update_own on public.community_theories for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and not is_hidden);
create policy theories_staff_update on public.community_theories for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy theories_delete on public.community_theories for delete to authenticated
  using (author_id = auth.uid() or public.is_staff());

-- ---------------------------------------------------------------- mysteries
create policy mysteries_read on public.mysteries for select using (
  status = 'published' or author_id = auth.uid() or public.is_admin()
);
create policy mysteries_admin on public.mysteries for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- User submissions go through public.submit_mystery() (see 003).

-- Solutions are visible to admins only; players use check_mystery_answer().
create policy solutions_admin on public.mystery_solutions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------------ quizzes
create policy quizzes_read  on public.quizzes for select using (status = 'published' or public.is_admin());
create policy quizzes_admin on public.quizzes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy qq_read on public.quiz_questions for select using (
  public.is_admin() or exists (select 1 from public.quizzes q where q.id = quiz_id and q.status = 'published')
);
create policy qq_admin on public.quiz_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy qkeys_admin on public.quiz_question_keys for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy attempts_read on public.quiz_attempts for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- Inserts only via public.submit_quiz_attempt() so scores cannot be forged.

-- ------------------------------------------------------------ gamification
create policy achievements_read  on public.achievements for select using (true);
create policy achievements_admin on public.achievements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy user_ach_read on public.user_achievements for select using (true);
create policy user_xp_read  on public.user_xp for select using (true);
-- user_achievements and user_xp are written only by SECURITY DEFINER functions.

-- ----------------------------------------------------------------- comments
create policy comments_read on public.comments for select using (
  (not is_hidden and not public.is_blocked_between(auth.uid(), author_id))
  or author_id = auth.uid() or public.is_staff()
);
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.is_active_user() and not is_hidden);
create policy comments_update_own on public.comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and not is_hidden);
create policy comments_staff_update on public.comments for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_staff());

-- ------------------------------------------------- likes / follows / saved
create policy likes_read   on public.likes for select using (true);
create policy likes_insert on public.likes for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
create policy likes_delete on public.likes for delete to authenticated using (user_id = auth.uid());

create policy follows_read   on public.follows for select using (true);
create policy follows_insert on public.follows for insert to authenticated
  with check (follower_id = auth.uid() and public.is_active_user()
              and not public.is_blocked_between(follower_id, following_id));
create policy follows_delete on public.follows for delete to authenticated using (follower_id = auth.uid());

create policy saved_all on public.saved_posts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Blocks are private to the blocker.
create policy blocks_all on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

-- ------------------------------------------------------------ notifications
create policy notif_read   on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notif_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
-- Inserts only via database triggers.

-- ------------------------------------------------------------------ reports
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and handled_by is null);
create policy reports_read on public.reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_staff());
create policy reports_staff_update on public.reports for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
