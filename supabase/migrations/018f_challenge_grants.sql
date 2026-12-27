grant select, insert on public.challenge_votes to authenticated;
grant execute on function public.challenge_results(int) to anon, authenticated;
