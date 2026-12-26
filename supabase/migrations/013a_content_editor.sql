-- 013a: moderators can manage content. Helper + policies.
create or replace function public.is_content_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p
                 where p.id = auth.uid() and p.role in ('admin','moderator') and not p.is_banned);
$$;
grant execute on function public.is_content_editor() to anon, authenticated;

drop policy if exists wis_read on public.what_if_scenarios;
drop policy if exists wis_admin on public.what_if_scenarios;
create policy wis_read  on public.what_if_scenarios for select
  using (status = 'published' or public.is_content_editor());
create policy wis_admin on public.what_if_scenarios for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists branches_read on public.scenario_branches;
drop policy if exists branches_admin on public.scenario_branches;
create policy branches_read on public.scenario_branches for select using (
  public.is_content_editor() or exists (select 1 from public.what_if_scenarios s
                               where s.id = scenario_id and s.status = 'published')
);
create policy branches_admin on public.scenario_branches for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists mysteries_read on public.mysteries;
drop policy if exists mysteries_admin on public.mysteries;
create policy mysteries_read on public.mysteries for select using (
  status = 'published' or author_id = auth.uid() or public.is_content_editor()
);
create policy mysteries_admin on public.mysteries for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists solutions_admin on public.mystery_solutions;
create policy solutions_admin on public.mystery_solutions for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());
drop policy if exists mhints_admin on public.mystery_hints;
create policy mhints_admin on public.mystery_hints for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());
