drop policy if exists cv_read on public.challenge_votes;
create policy cv_read on public.challenge_votes for select to authenticated using (user_id = auth.uid());
