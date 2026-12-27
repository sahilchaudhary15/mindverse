drop policy if exists cv_insert on public.challenge_votes;
create policy cv_insert on public.challenge_votes for insert to authenticated with check (user_id = auth.uid() and public.is_active_user());
