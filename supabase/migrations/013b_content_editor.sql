-- 013b: quizzes + discoveries policies.
drop policy if exists quizzes_read on public.quizzes;
drop policy if exists quizzes_admin on public.quizzes;
create policy quizzes_read  on public.quizzes for select using (status = 'published' or public.is_content_editor());
create policy quizzes_admin on public.quizzes for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists qq_read on public.quiz_questions;
drop policy if exists qq_admin on public.quiz_questions;
create policy qq_read on public.quiz_questions for select using (
  public.is_content_editor() or exists (select 1 from public.quizzes q where q.id = quiz_id and q.status = 'published')
);
create policy qq_admin on public.quiz_questions for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists qkeys_admin on public.quiz_question_keys;
create policy qkeys_admin on public.quiz_question_keys for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

drop policy if exists discoveries_read on public.discoveries;
drop policy if exists discoveries_admin on public.discoveries;
create policy discoveries_read  on public.discoveries for select using (status = 'published' or public.is_content_editor());
create policy discoveries_admin on public.discoveries for all to authenticated
  using (public.is_content_editor()) with check (public.is_content_editor());

-- Moderators may also remove community questions (same as admins).
drop policy if exists wiq_delete on public.what_if_questions;
create policy wiq_delete on public.what_if_questions for delete to authenticated
  using ((author_id = auth.uid() and status = 'pending') or public.is_staff());
