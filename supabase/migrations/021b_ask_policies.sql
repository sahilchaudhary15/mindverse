create policy aq_read on public.ask_questions for select using (not is_hidden or author_id = auth.uid() or public.is_staff());
create policy aq_insert on public.ask_questions for insert to authenticated with check (author_id = auth.uid() and public.is_active_user());
create policy aq_delete on public.ask_questions for delete to authenticated using (author_id = auth.uid() or public.is_staff());
create policy aq_staff_update on public.ask_questions for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy aa_read on public.ask_answers for select using (not is_hidden or author_id = auth.uid() or public.is_staff());
create policy aa_insert on public.ask_answers for insert to authenticated with check (author_id = auth.uid() and public.is_active_user() and exists (select 1 from public.ask_questions q where q.id = question_id and not q.is_hidden));
create policy aa_delete on public.ask_answers for delete to authenticated using (author_id = auth.uid() or public.is_staff());
create policy aa_staff_update on public.ask_answers for update to authenticated using (public.is_staff()) with check (public.is_staff());
create policy av_read on public.ask_votes for select to authenticated using (user_id = auth.uid());
