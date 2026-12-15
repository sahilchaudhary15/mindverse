-- MINDVERSE 003: signup trigger, server-side functions, notifications, storage, seed.
-- Run third, after 001 and 002.

-- ------------------------------------------------------- signup -> profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  wanted text := new.raw_user_meta_data ->> 'username';
  final  text;
begin
  if wanted is null or wanted !~ '^[a-zA-Z0-9_]{3,20}$'
     or exists (select 1 from public.profiles where lower(username) = lower(wanted)) then
    final := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  else
    final := wanted;
  end if;
  -- Never let a username collision block signup: retry with a random suffix.
  while exists (select 1 from public.profiles where lower(username) = lower(final)) loop
    final := 'user_' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
  end loop;
  insert into public.profiles (id, username) values (new.id, final);
  insert into public.user_xp (user_id) values (new.id);
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Callable before signup so the form can show "username taken".
create or replace function public.is_username_available(name text) returns boolean
language sql stable security definer set search_path = public as $$
  select name ~ '^[a-zA-Z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles where lower(username) = lower(name));
$$;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- ----------------------------------------------------------------- XP / levels
create or replace function public.award_xp(p_user uuid, p_amount int) returns void
language plpgsql security definer set search_path = public as $$
declare
  cur_week date := date_trunc('week', now())::date;
begin
  insert into public.user_xp (user_id, total_xp, weekly_xp, week_start, level)
  values (p_user, p_amount, p_amount, cur_week, floor(sqrt(p_amount / 100.0))::int + 1)
  on conflict (user_id) do update set
    weekly_xp  = case when public.user_xp.week_start = cur_week
                      then public.user_xp.weekly_xp + p_amount else p_amount end,
    week_start = cur_week,
    total_xp   = public.user_xp.total_xp + p_amount,
    level      = floor(sqrt((public.user_xp.total_xp + p_amount) / 100.0))::int + 1,
    updated_at = now();
end $$;
revoke all on function public.award_xp(uuid, int) from public, anon, authenticated;

create or replace function public.grant_achievement(p_user uuid, p_slug text) returns void
language plpgsql security definer set search_path = public as $$
declare ach public.achievements%rowtype;
begin
  select * into ach from public.achievements where slug = p_slug;
  if not found then return; end if;
  insert into public.user_achievements (user_id, achievement_id) values (p_user, ach.id)
  on conflict do nothing;
  if found and ach.xp_reward > 0 then
    perform public.award_xp(p_user, ach.xp_reward);
  end if;
end $$;
revoke all on function public.grant_achievement(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------ quiz attempts
-- Scoring happens on the server; the client only sends chosen option indexes.
create or replace function public.submit_quiz_attempt(p_quiz uuid, p_answers int[])
returns table (score int, total int, xp_earned int, correct_indexes int[], explanations text[])
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  q public.quizzes%rowtype;
  n int;
  s int := 0;
  xp int;
  first_attempt boolean;
  ci int[] := '{}';
  ex text[] := '{}';
  r record;
  i int := 0;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  select * into q from public.quizzes where id = p_quiz and status = 'published';
  if not found then raise exception 'Quiz not found'; end if;
  select count(*) into n from public.quiz_questions where quiz_id = p_quiz;
  if n = 0 or coalesce(array_length(p_answers, 1), 0) <> n then raise exception 'Answer count mismatch'; end if;

  for r in
    select k.correct_index, k.explanation
    from public.quiz_questions qq join public.quiz_question_keys k on k.question_id = qq.id
    where qq.quiz_id = p_quiz order by qq.sort_order, qq.id
  loop
    i := i + 1;
    ci := ci || r.correct_index;
    ex := ex || r.explanation;
    if p_answers[i] = r.correct_index then s := s + 1; end if;
  end loop;

  -- XP only for the first completion of each quiz, so repeating cannot farm points.
  first_attempt := not exists (select 1 from public.quiz_attempts a where a.user_id = uid and a.quiz_id = p_quiz);
  xp := case when first_attempt then (q.xp_reward * s) / n else 0 end;

  insert into public.quiz_attempts (user_id, quiz_id, score, total, xp_earned)
  values (uid, p_quiz, s, n, xp);
  if xp > 0 then perform public.award_xp(uid, xp); end if;
  if first_attempt then perform public.grant_achievement(uid, 'first-challenge'); end if;
  if s = n and first_attempt then perform public.grant_achievement(uid, 'perfect-score'); end if;

  return query select s, n, xp, ci, ex;
end $$;
revoke all on function public.submit_quiz_attempt(uuid, int[]) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, int[]) to authenticated;

-- ---------------------------------------------------------------- mysteries
create or replace function public.check_mystery_answer(p_mystery uuid, p_guess text)
returns table (correct boolean, explanation text)
language plpgsql security definer set search_path = public as $$
declare sol public.mystery_solutions%rowtype;
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  select s.* into sol from public.mystery_solutions s
    join public.mysteries m on m.id = s.mystery_id
   where s.mystery_id = p_mystery and m.status = 'published';
  if not found then raise exception 'Mystery not found'; end if;
  if lower(trim(p_guess)) = lower(trim(sol.answer)) then
    perform public.grant_achievement(auth.uid(), 'mystery-solver');
    return query select true, sol.explanation;
  end if;
  return query select false, null::text;
end $$;
revoke all on function public.check_mystery_answer(uuid, text) from public, anon;
grant execute on function public.check_mystery_answer(uuid, text) to authenticated;

create or replace function public.submit_mystery(
  p_title text, p_story text, p_difficulty text, p_hints jsonb, p_answer text, p_explanation text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  insert into public.mysteries (title, story, difficulty, hints, author_id, status)
  values (p_title, p_story, p_difficulty, coalesce(p_hints, '[]'::jsonb), auth.uid(), 'pending')
  returning id into new_id;
  insert into public.mystery_solutions (mystery_id, answer, explanation)
  values (new_id, p_answer, coalesce(p_explanation, ''));
  return new_id;
end $$;
revoke all on function public.submit_mystery(text, text, text, jsonb, text, text) from public, anon;
grant execute on function public.submit_mystery(text, text, text, jsonb, text, text) to authenticated;

-- ---------------------------------------------------------- notifications
create or replace function public.notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
  values (new.following_id, new.follower_id, 'follow', 'profile', new.follower_id);
  return new;
end $$;
create trigger follows_notify after insert on public.follows
  for each row execute function public.notify_follow();

create or replace function public.notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.target_type = 'post' then
    select author_id into owner from public.posts where id = new.target_id;
  elsif new.target_type = 'comment' then
    select author_id into owner from public.comments where id = new.target_id;
  end if;
  if owner is not null and owner <> new.user_id then
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
    values (owner, new.user_id, 'like', new.target_type, new.target_id);
  end if;
  return new;
end $$;
create trigger likes_notify after insert on public.likes
  for each row execute function public.notify_like();

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.parent_id is not null then
    select author_id into owner from public.comments where id = new.parent_id;
  elsif new.post_id is not null then
    select author_id into owner from public.posts where id = new.post_id;
  end if;
  if owner is not null and owner <> new.author_id then
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
    values (owner, new.author_id,
            case when new.parent_id is null then 'comment' else 'reply' end, 'comment', new.id);
  end if;
  return new;
end $$;
create trigger comments_notify after insert on public.comments
  for each row execute function public.notify_comment();

-- First-post achievement.
create or replace function public.on_first_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.grant_achievement(new.author_id, 'first-post');
  return new;
end $$;
create trigger posts_first after insert on public.posts
  for each row execute function public.on_first_post();

-- -------------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('profile-images',   'profile-images',   true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('post-images',      'post-images',      true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('community-images', 'community-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Files live under "<user-id>/<filename>"; users can only write inside their own folder.
create policy "mv images public read" on storage.objects for select
  using (bucket_id in ('profile-images', 'post-images', 'community-images'));

create policy "mv images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('profile-images', 'post-images', 'community-images')
              and (storage.foldername(name))[1] = auth.uid()::text);

create policy "mv images owner update" on storage.objects for update to authenticated
  using (bucket_id in ('profile-images', 'post-images', 'community-images')
         and (storage.foldername(name))[1] = auth.uid()::text);

create policy "mv images owner delete" on storage.objects for delete to authenticated
  using (bucket_id in ('profile-images', 'post-images', 'community-images')
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

-- ---------------------------------------------------------------------- seed
insert into public.achievements (slug, name, description, icon, xp_reward) values
  ('first-post',      'First Spark',     'Publish your first post.',               'sparkles', 20),
  ('first-challenge', 'Challenger',      'Complete your first Brain Arena quiz.',  'brain',    20),
  ('perfect-score',   'Flawless',        'Score 100% on a quiz.',                  'target',   50),
  ('mystery-solver',  'Mystery Solver',  'Solve a mystery.',                       'search',   40)
on conflict (slug) do nothing;

insert into public.categories (kind, slug, label, sort_order) values
  ('whatif', 'space', 'Space & Universe', 1), ('whatif', 'science', 'Science & Biology', 2),
  ('whatif', 'humans', 'Humans & Psychology', 3), ('whatif', 'history', 'History & Civilizations', 4),
  ('whatif', 'future', 'Future & Technology', 5), ('whatif', 'earth', 'Earth & Nature', 6),
  ('whatif', 'impossible', 'Impossible Scenarios', 7)
on conflict (kind, slug) do nothing;
