-- MINDVERSE 004: Phase 3 (core features). Run after 001, 002 and 003.
-- Incremental: it alters existing tables and replaces some 003 functions. Run once.

-- =====================================================================
-- 1. What If Universe
-- =====================================================================
alter table public.what_if_questions drop constraint if exists what_if_questions_status_check;
alter table public.what_if_questions add constraint what_if_questions_status_check
  check (status in ('pending', 'under_review', 'approved', 'published', 'rejected'));

alter table public.what_if_scenarios
  add column background text not null default '' check (char_length(background) <= 6000),
  add column facts text[] not null default '{}',
  add column featured boolean not null default false;

-- A top-level branch (parent is null) is an exploration path with its own page.
-- Child branches are the decision points inside that page.
alter table public.scenario_branches
  add column detail text not null default '' check (char_length(detail) <= 8000),
  add column consequences text[] not null default '{}';

-- Comments can now also be attached to community theories.
alter table public.comments add column theory_id uuid references public.community_theories(id) on delete cascade;
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.comments'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%num_nonnulls%'
  loop
    execute format('alter table public.comments drop constraint %I', c);
  end loop;
end $$;
alter table public.comments add constraint comments_one_target
  check (num_nonnulls(post_id, scenario_id, mystery_id, theory_id) = 1);
create index comments_theory_idx on public.comments (theory_id, created_at);

alter table public.likes drop constraint if exists likes_target_type_check;
alter table public.likes add constraint likes_target_type_check
  check (target_type in ('post', 'comment', 'scenario', 'theory', 'mystery', 'discovery'));

-- Which scenario paths a user has opened (drives Explorer achievements and missions).
create table public.scenario_visits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  scenario_id uuid not null references public.what_if_scenarios(id) on delete cascade,
  branch_id   uuid references public.scenario_branches(id) on delete cascade,
  first_seen  timestamptz not null default now()
);
create unique index scenario_visits_uniq on public.scenario_visits
  (user_id, scenario_id, (coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)));
create index scenario_visits_user_idx on public.scenario_visits (user_id, first_seen desc);

-- =====================================================================
-- 2. Polls and post validation
-- =====================================================================
create table public.poll_votes (
  post_id      uuid not null references public.posts(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  option_index int not null check (option_index >= 0),
  created_at   timestamptz not null default now(),
  primary key (post_id, user_id)
);

create or replace function public.validate_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.type is distinct from old.type then
    raise exception 'A post type cannot be changed' using errcode = '22023';
  end if;
  if new.type = 'poll' then
    if new.poll_options is null or jsonb_array_length(new.poll_options) not between 2 and 6 then
      raise exception 'A poll needs 2 to 6 options' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_array_elements(new.poll_options) o
               where jsonb_typeof(o) <> 'string' or char_length(o #>> '{}') not between 1 and 80) then
      raise exception 'Poll options must be 1 to 80 characters' using errcode = '22023';
    end if;
    if tg_op = 'UPDATE' and new.poll_options is distinct from old.poll_options
       and exists (select 1 from public.poll_votes where post_id = new.id) then
      raise exception 'Poll options cannot change after voting' using errcode = '22023';
    end if;
  else
    new.poll_options := null;
  end if;
  return new;
end $$;
create trigger posts_validate before insert or update on public.posts
  for each row execute function public.validate_post();

create or replace function public.validate_poll_vote() returns trigger
language plpgsql security definer set search_path = public as $$
declare opts jsonb;
begin
  select poll_options into opts from public.posts where id = new.post_id and type = 'poll' and not is_hidden;
  if opts is null or new.option_index >= jsonb_array_length(opts) then
    raise exception 'Invalid poll option' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger poll_votes_validate before insert on public.poll_votes
  for each row execute function public.validate_poll_vote();

-- =====================================================================
-- 3. Bookmarks, discoveries
-- =====================================================================
create table public.bookmarks (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('discovery', 'scenario', 'mystery')),
  target_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (user_id, target_type, target_id)
);
create index bookmarks_target_idx on public.bookmarks (target_type, target_id, created_at desc);

create table public.discoveries (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{3,100}$'),
  title        text not null check (char_length(title) between 5 and 200),
  summary      text not null check (char_length(summary) between 10 and 400),
  body         text not null default '' check (char_length(body) <= 8000),
  category     text not null check (category in
    ('science', 'technology', 'space', 'psychology', 'history', 'nature', 'general', 'interesting')),
  tags         text[] not null default '{}',
  featured     boolean not null default false,
  source_note  text check (source_note is null or char_length(source_note) <= 300),
  status       text not null default 'draft' check (status in ('draft', 'published')),
  author_id    uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz,
  updated_at   timestamptz not null default now()
);
create index discoveries_cat_idx on public.discoveries (category, published_at desc);
create index discoveries_title_trgm on public.discoveries using gin (title gin_trgm_ops);
create trigger discoveries_updated before update on public.discoveries
  for each row execute function public.set_updated_at();

-- =====================================================================
-- 4. Mysteries: categories, clues, server-side hints and progress
-- =====================================================================
alter table public.mysteries
  add column category text not null default 'logical'
    check (category in ('logical', 'scientific', 'historical', 'detective', 'observation')),
  add column clues jsonb not null default '[]'::jsonb check (jsonb_typeof(clues) = 'array');

-- Hints live in a private table and are revealed one at a time by reveal_hint().
create table public.mystery_hints (
  mystery_id uuid not null references public.mysteries(id) on delete cascade,
  idx        int  not null check (idx >= 0),
  body       text not null check (char_length(body) between 1 and 500),
  primary key (mystery_id, idx)
);
insert into public.mystery_hints (mystery_id, idx, body)
select m.id, (t.ord - 1)::int, left(t.h, 500)
from public.mysteries m, jsonb_array_elements_text(m.hints) with ordinality as t(h, ord)
where jsonb_typeof(m.hints) = 'array' and char_length(t.h) > 0;
update public.mysteries set hints = '[]'::jsonb;

create table public.mystery_progress (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  mystery_id  uuid not null references public.mysteries(id) on delete cascade,
  hints_used  int  not null default 0 check (hints_used >= 0),
  attempts    int  not null default 0 check (attempts >= 0),
  solved_at   timestamptz,
  gave_up_at  timestamptz,
  xp_earned   int  not null default 0 check (xp_earned >= 0),
  first_seen  timestamptz not null default now(),
  primary key (user_id, mystery_id)
);
create index mystery_progress_mystery_idx on public.mystery_progress (mystery_id);

-- =====================================================================
-- 5. Quizzes: more kinds, timers, memory prompt, sessions
-- =====================================================================
alter table public.quizzes drop constraint if exists quizzes_kind_check;
alter table public.quizzes add constraint quizzes_kind_check
  check (kind in ('daily', 'general', 'science', 'logic', 'memory', 'battle'));
alter table public.quizzes
  add column description text not null default '' check (char_length(description) <= 300),
  add column time_limit_seconds int check (time_limit_seconds between 10 and 3600),
  add column memory_prompt text check (memory_prompt is null or char_length(memory_prompt) <= 2000),
  add column memory_seconds int check (memory_seconds between 3 and 120);
alter table public.quiz_attempts
  add column timed_out boolean not null default false,
  add column time_taken_seconds int check (time_taken_seconds >= 0);

create table public.quiz_sessions (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  quiz_id    uuid not null references public.quizzes(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (user_id, quiz_id)
);

-- =====================================================================
-- 6. XP events (history + duplicate protection), achievements, missions
-- =====================================================================
create table public.xp_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  amount     int  not null check (amount > 0),
  reason     text not null check (char_length(reason) <= 160),
  source_key text not null check (char_length(source_key) <= 200),
  created_at timestamptz not null default now(),
  unique (user_id, source_key)
);
create index xp_events_user_idx on public.xp_events (user_id, created_at desc);

alter table public.achievements
  add column category text not null default 'explorer'
    check (category in ('explorer', 'thinker', 'problem_solver', 'curious_mind', 'creator')),
  add column metric text check (metric in ('quizzes_completed', 'perfect_quizzes', 'mysteries_solved',
    'posts_created', 'questions_submitted', 'theories_submitted', 'paths_explored',
    'comments_written', 'bookmarks')),
  add column threshold int check (threshold > 0);

create table public.missions (
  slug        text primary key check (slug ~ '^[a-z0-9-]{3,40}$'),
  title       text not null check (char_length(title) between 3 and 80),
  description text not null check (char_length(description) <= 200),
  metric      text not null check (metric in ('quizzes_today', 'paths_today', 'bookmarks_today', 'contributions_today')),
  target      int  not null check (target between 1 and 20),
  xp          int  not null check (xp between 1 and 200),
  active      boolean not null default true
);

-- =====================================================================
-- 7. Row Level Security for the new tables
-- =====================================================================
alter table public.scenario_visits  enable row level security;
alter table public.poll_votes       enable row level security;
alter table public.bookmarks        enable row level security;
alter table public.discoveries      enable row level security;
alter table public.mystery_hints    enable row level security;
alter table public.mystery_progress enable row level security;
alter table public.quiz_sessions    enable row level security;
alter table public.xp_events        enable row level security;
alter table public.missions         enable row level security;

create policy visits_read on public.scenario_visits for select to authenticated using (user_id = auth.uid());
-- inserts only via record_exploration()

create policy pollvotes_read   on public.poll_votes for select to authenticated using (user_id = auth.uid());
create policy pollvotes_insert on public.poll_votes for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());
create policy pollvotes_delete on public.poll_votes for delete to authenticated using (user_id = auth.uid());

create policy bookmarks_all on public.bookmarks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_active_user());

create policy discoveries_read  on public.discoveries for select using (status = 'published' or public.is_admin());
create policy discoveries_admin on public.discoveries for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy mhints_admin on public.mystery_hints for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy mprogress_read on public.mystery_progress for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy qsessions_read on public.quiz_sessions for select to authenticated using (user_id = auth.uid());

create policy xpevents_read on public.xp_events for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy missions_read  on public.missions for select using (true);
create policy missions_admin on public.missions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- 8. Rate limiting (per user, per table). Staff and SQL-editor sessions are exempt.
-- =====================================================================
create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  col  text := tg_argv[0];
  maxn int := tg_argv[1]::int;
  win  interval := tg_argv[2]::interval;
  who  uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
  n    int;
begin
  if auth.uid() is null or public.is_staff() then return new; end if;
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2',
                 tg_table_schema, tg_table_name, col) into n using who, win;
  if n >= maxn then
    raise exception 'Too many requests. Please slow down and try again later.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger posts_rate     before insert on public.posts              for each row execute function public.rate_limit('author_id', '20', '1 hour');
create trigger comments_rate  before insert on public.comments           for each row execute function public.rate_limit('author_id', '60', '1 hour');
create trigger theories_rate  before insert on public.community_theories for each row execute function public.rate_limit('author_id', '20', '1 hour');
create trigger wiq_rate       before insert on public.what_if_questions  for each row execute function public.rate_limit('author_id', '10', '1 hour');
create trigger likes_rate     before insert on public.likes              for each row execute function public.rate_limit('user_id', '300', '1 hour');
create trigger reports_rate   before insert on public.reports            for each row execute function public.rate_limit('reporter_id', '20', '1 hour');
create trigger pollvotes_rate before insert on public.poll_votes         for each row execute function public.rate_limit('user_id', '100', '1 hour');
create trigger bookmarks_rate before insert on public.bookmarks          for each row execute function public.rate_limit('user_id', '200', '1 hour');

-- =====================================================================
-- 9. XP and achievements (server-side only)
-- =====================================================================
drop function if exists public.award_xp(uuid, int);

-- Returns true only when the reward was newly recorded. The unique key makes
-- every reward claimable exactly once, whatever the caller does.
create or replace function public.award_xp(p_user uuid, p_amount int, p_reason text, p_key text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare cur_week date := date_trunc('week', now())::date;
begin
  if p_amount <= 0 then return false; end if;
  insert into public.xp_events (user_id, amount, reason, source_key)
  values (p_user, p_amount, p_reason, p_key)
  on conflict (user_id, source_key) do nothing;
  if not found then return false; end if;

  insert into public.user_xp (user_id, total_xp, weekly_xp, week_start, level)
  values (p_user, p_amount, p_amount, cur_week, floor(sqrt(p_amount / 100.0))::int + 1)
  on conflict (user_id) do update set
    weekly_xp  = case when public.user_xp.week_start = cur_week
                      then public.user_xp.weekly_xp + p_amount else p_amount end,
    week_start = cur_week,
    total_xp   = public.user_xp.total_xp + p_amount,
    level      = floor(sqrt((public.user_xp.total_xp + p_amount) / 100.0))::int + 1,
    updated_at = now();
  return true;
end $$;

create or replace function public.grant_achievement(p_user uuid, p_slug text) returns void
language plpgsql security definer set search_path = public as $$
declare ach public.achievements%rowtype;
begin
  select * into ach from public.achievements where slug = p_slug;
  if not found then return; end if;
  insert into public.user_achievements (user_id, achievement_id) values (p_user, ach.id)
  on conflict do nothing;
  if found and ach.xp_reward > 0 then
    perform public.award_xp(p_user, ach.xp_reward, 'Achievement: ' || ach.name, 'ach:' || ach.slug);
  end if;
end $$;

create or replace function public.metric_value(p_user uuid, p_metric text) returns int
language plpgsql stable security definer set search_path = public as $$
declare v int;
begin
  if p_metric = 'quizzes_completed' then
    select count(distinct quiz_id) into v from public.quiz_attempts where user_id = p_user;
  elsif p_metric = 'perfect_quizzes' then
    select count(distinct quiz_id) into v from public.quiz_attempts
     where user_id = p_user and score = total and not timed_out;
  elsif p_metric = 'mysteries_solved' then
    select count(*) into v from public.mystery_progress where user_id = p_user and solved_at is not null;
  elsif p_metric = 'posts_created' then
    select count(*) into v from public.posts where author_id = p_user;
  elsif p_metric = 'questions_submitted' then
    select count(*) into v from public.what_if_questions where author_id = p_user;
  elsif p_metric = 'theories_submitted' then
    select count(*) into v from public.community_theories where author_id = p_user;
  elsif p_metric = 'paths_explored' then
    select count(*) into v from public.scenario_visits where user_id = p_user;
  elsif p_metric = 'comments_written' then
    select count(*) into v from public.comments where author_id = p_user;
  elsif p_metric = 'bookmarks' then
    select (select count(*) from public.bookmarks where user_id = p_user)
         + (select count(*) from public.saved_posts where user_id = p_user) into v;
  end if;
  return coalesce(v, 0);
end $$;

create or replace function public.evaluate_achievements(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a record;
begin
  for a in
    select ac.slug, ac.metric, ac.threshold from public.achievements ac
     where ac.metric is not null
       and not exists (select 1 from public.user_achievements ua
                       where ua.user_id = p_user and ua.achievement_id = ac.id)
  loop
    if public.metric_value(p_user, a.metric) >= a.threshold then
      perform public.grant_achievement(p_user, a.slug);
    end if;
  end loop;
end $$;

create or replace function public.trg_evaluate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.evaluate_achievements((to_jsonb(new) ->> tg_argv[0])::uuid);
  return new;
end $$;

drop trigger if exists posts_first on public.posts;
drop function if exists public.on_first_post();
create trigger posts_eval     after insert on public.posts              for each row execute function public.trg_evaluate('author_id');
create trigger comments_eval  after insert on public.comments           for each row execute function public.trg_evaluate('author_id');
create trigger theories_eval  after insert on public.community_theories for each row execute function public.trg_evaluate('author_id');
create trigger wiq_eval       after insert on public.what_if_questions  for each row execute function public.trg_evaluate('author_id');
create trigger bookmarks_eval after insert on public.bookmarks          for each row execute function public.trg_evaluate('user_id');
create trigger saved_eval     after insert on public.saved_posts        for each row execute function public.trg_evaluate('user_id');
create trigger visits_eval    after insert on public.scenario_visits    for each row execute function public.trg_evaluate('user_id');

insert into public.achievements (slug, name, description, icon, xp_reward, category, metric, threshold) values
  ('first-steps',        'First Steps',        'Explore your first What If path.',          'compass',  10,  'explorer',       'paths_explored',      1),
  ('path-finder',        'Path Finder',        'Explore 10 different What If paths.',       'map',      25,  'explorer',       'paths_explored',      10),
  ('multiverse-traveler','Multiverse Traveler','Explore 30 different What If paths.',       'orbit',    60,  'explorer',       'paths_explored',      30),
  ('first-challenge',    'Challenger',         'Complete your first Brain Arena quiz.',     'brain',    20,  'thinker',        'quizzes_completed',   1),
  ('quiz-regular',       'Quiz Regular',       'Complete 5 different quizzes.',             'repeat',   40,  'thinker',        'quizzes_completed',   5),
  ('perfect-score',      'Flawless',           'Score 100% on a quiz within the time limit.','target',  50,  'thinker',        'perfect_quizzes',     1),
  ('mystery-solver',     'Mystery Solver',     'Solve your first mystery.',                 'search',   40,  'problem_solver', 'mysteries_solved',    1),
  ('case-closer',        'Case Closer',        'Solve 5 mysteries.',                        'briefcase',100, 'problem_solver', 'mysteries_solved',    5),
  ('bookworm',           'Bookworm',           'Save 5 items for later.',                   'bookmark', 20,  'curious_mind',   'bookmarks',           5),
  ('conversationalist',  'Conversationalist',  'Write 10 comments.',                        'message',  30,  'curious_mind',   'comments_written',    10),
  ('asked-why',          'Asked Why',          'Submit a What If question.',                'help',     20,  'curious_mind',   'questions_submitted', 1),
  ('first-post',         'First Spark',        'Publish your first post.',                  'sparkles', 20,  'creator',        'posts_created',       1),
  ('storyteller',        'Storyteller',        'Publish 5 posts.',                          'pen',      50,  'creator',        'posts_created',       5),
  ('theorist',           'Theorist',           'Share your first community theory.',        'lightbulb',25,  'creator',        'theories_submitted',  1)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description, icon = excluded.icon,
  xp_reward = excluded.xp_reward, category = excluded.category,
  metric = excluded.metric, threshold = excluded.threshold;

-- =====================================================================
-- 10. Quizzes (server-side scoring, timers)
-- =====================================================================
drop function if exists public.submit_quiz_attempt(uuid, int[]);

create or replace function public.start_quiz(p_quiz uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare t timestamptz := now();
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  perform 1 from public.quizzes where id = p_quiz and status = 'published';
  if not found then raise exception 'Quiz not found'; end if;
  insert into public.quiz_sessions (user_id, quiz_id, started_at) values (auth.uid(), p_quiz, t)
  on conflict (user_id, quiz_id) do update set started_at = excluded.started_at;
  return t;
end $$;

create or replace function public.submit_quiz_attempt(p_quiz uuid, p_answers int[])
returns table (score int, total int, xp_earned int, correct_indexes int[], explanations text[],
               timed_out boolean, time_taken int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  uid   uuid := auth.uid();
  q     public.quizzes%rowtype;
  n     int;
  s     int := 0;
  xp    int := 0;
  ci    int[] := '{}';
  ex    text[] := '{}';
  r     record;
  i     int := 0;
  sess  timestamptz;
  took  int;
  late  boolean := false;
  prior int;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  select * into q from public.quizzes where id = p_quiz and status = 'published';
  if not found then raise exception 'Quiz not found'; end if;
  select count(*) into n from public.quiz_questions where quiz_id = p_quiz;
  if n = 0 or coalesce(array_length(p_answers, 1), 0) <> n then raise exception 'Answer count mismatch'; end if;

  select started_at into sess from public.quiz_sessions where user_id = uid and quiz_id = p_quiz;
  took := case when sess is null then null else extract(epoch from now() - sess)::int end;
  if q.time_limit_seconds is not null then
    late := sess is null or took > q.time_limit_seconds + 5;
  end if;

  for r in
    select k.correct_index, k.explanation, jsonb_array_length(qq.options) as opts
      from public.quiz_questions qq join public.quiz_question_keys k on k.question_id = qq.id
     where qq.quiz_id = p_quiz order by qq.sort_order, qq.id
  loop
    i := i + 1;
    if p_answers[i] is null or p_answers[i] < -1 or p_answers[i] >= r.opts then
      raise exception 'Invalid answer';
    end if;
    ci := ci || r.correct_index;
    ex := ex || r.explanation;
    if p_answers[i] = r.correct_index then s := s + 1; end if;
  end loop;

  -- Reward only the improvement over what this quiz already paid out, so the
  -- total for one quiz can never exceed xp_reward however often it is retaken.
  if not late then
    select coalesce(sum(a.xp_earned), 0) into prior from public.quiz_attempts a
     where a.user_id = uid and a.quiz_id = p_quiz;
    xp := greatest(0, (q.xp_reward * s) / n - prior);
    if xp > 0 then
      perform public.award_xp(uid, xp, 'Quiz: ' || q.title, 'quiz:' || p_quiz || ':' || s);
    end if;
  end if;

  insert into public.quiz_attempts (user_id, quiz_id, score, total, xp_earned, timed_out, time_taken_seconds)
  values (uid, p_quiz, s, n, xp, late, took);
  delete from public.quiz_sessions where user_id = uid and quiz_id = p_quiz;
  perform public.evaluate_achievements(uid);

  return query select s, n, xp, ci, ex, late, took;
end $$;

-- =====================================================================
-- 11. Mysteries (hints, answers, give up)
-- =====================================================================
drop function if exists public.check_mystery_answer(uuid, text);
drop function if exists public.submit_mystery(text, text, text, jsonb, text, text);

create or replace function public.mystery_state(p_mystery uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  m public.mysteries%rowtype;
  pr public.mystery_progress%rowtype;
  sol public.mystery_solutions%rowtype;
  hc int;
  revealed jsonb;
  done boolean;
begin
  select * into m from public.mysteries
   where id = p_mystery and (status = 'published' or author_id = auth.uid() or public.is_admin());
  if not found then raise exception 'Mystery not found'; end if;
  select count(*) into hc from public.mystery_hints where mystery_id = p_mystery;
  if auth.uid() is not null then
    select * into pr from public.mystery_progress where user_id = auth.uid() and mystery_id = p_mystery;
  end if;
  select coalesce(jsonb_agg(h.body order by h.idx), '[]'::jsonb) into revealed
    from public.mystery_hints h where h.mystery_id = p_mystery and h.idx < coalesce(pr.hints_used, 0);
  done := pr.solved_at is not null or pr.gave_up_at is not null;
  if done then select * into sol from public.mystery_solutions where mystery_id = p_mystery; end if;
  return jsonb_build_object(
    'hint_count', hc, 'hints_used', coalesce(pr.hints_used, 0), 'revealed', revealed,
    'attempts', coalesce(pr.attempts, 0), 'solved', pr.solved_at is not null,
    'gave_up', pr.gave_up_at is not null, 'xp_earned', coalesce(pr.xp_earned, 0),
    'answer', case when done then split_part(sol.answer, '|', 1) end,
    'explanation', case when done then sol.explanation end);
end $$;

create or replace function public.reveal_hint(p_mystery uuid) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); used int; h text;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  perform 1 from public.mysteries where id = p_mystery and status = 'published';
  if not found then raise exception 'Mystery not found'; end if;
  insert into public.mystery_progress (user_id, mystery_id) values (uid, p_mystery) on conflict do nothing;
  select hints_used into used from public.mystery_progress
   where user_id = uid and mystery_id = p_mystery for update;
  select body into h from public.mystery_hints where mystery_id = p_mystery and idx = used;
  if h is null then raise exception 'No more hints'; end if;
  update public.mystery_progress set hints_used = used + 1 where user_id = uid and mystery_id = p_mystery;
  return h;
end $$;

create or replace function public.check_mystery_answer(p_mystery uuid, p_guess text)
returns table (correct boolean, explanation text, xp_earned int, attempts int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  uid uuid := auth.uid();
  m public.mysteries%rowtype;
  pr public.mystery_progress%rowtype;
  sol public.mystery_solutions%rowtype;
  matched boolean;
  norm text;
  xp int := 0;
  base int;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  select * into m from public.mysteries where id = p_mystery and status = 'published';
  if not found then raise exception 'Mystery not found'; end if;
  if char_length(coalesce(trim(p_guess), '')) not between 1 and 300 then
    raise exception 'Enter an answer' using errcode = '22023';
  end if;
  insert into public.mystery_progress (user_id, mystery_id) values (uid, p_mystery) on conflict do nothing;
  select * into pr from public.mystery_progress where user_id = uid and mystery_id = p_mystery for update;
  if pr.solved_at is null and pr.attempts >= 30 then
    raise exception 'Too many attempts on this mystery' using errcode = 'P0001';
  end if;
  select * into sol from public.mystery_solutions where mystery_id = p_mystery;
  norm := regexp_replace(lower(trim(p_guess)), '\s+', ' ', 'g');
  matched := exists (select 1 from unnest(string_to_array(sol.answer, '|')) a
                     where regexp_replace(lower(trim(a)), '\s+', ' ', 'g') = norm);
  if pr.solved_at is null then
    update public.mystery_progress mp set attempts = mp.attempts + 1
     where mp.user_id = uid and mp.mystery_id = p_mystery;
  end if;
  if matched and pr.solved_at is null and pr.gave_up_at is null then
    base := case m.difficulty when 'Easy' then 30 when 'Medium' then 50 else 80 end;
    xp := greatest(10, base - 10 * pr.hints_used);
    update public.mystery_progress mp set solved_at = now(), xp_earned = xp
     where mp.user_id = uid and mp.mystery_id = p_mystery;
    perform public.award_xp(uid, xp, 'Solved mystery: ' || m.title, 'mystery:' || p_mystery);
    perform public.evaluate_achievements(uid);
  end if;
  return query select matched, case when matched then sol.explanation end, xp, pr.attempts + 1;
end $$;

create or replace function public.give_up_mystery(p_mystery uuid)
returns table (answer text, explanation text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare uid uuid := auth.uid(); sol public.mystery_solutions%rowtype;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  perform 1 from public.mysteries where id = p_mystery and status = 'published';
  if not found then raise exception 'Mystery not found'; end if;
  insert into public.mystery_progress (user_id, mystery_id) values (uid, p_mystery) on conflict do nothing;
  update public.mystery_progress mp set gave_up_at = now()
   where mp.user_id = uid and mp.mystery_id = p_mystery and mp.solved_at is null and mp.gave_up_at is null;
  select * into sol from public.mystery_solutions where mystery_id = p_mystery;
  return query select split_part(sol.answer, '|', 1), sol.explanation;
end $$;

create or replace function public.submit_mystery(
  p_title text, p_story text, p_difficulty text, p_category text,
  p_clues jsonb, p_hints jsonb, p_answer text, p_explanation text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  insert into public.mysteries (title, story, difficulty, category, clues, author_id, status)
  values (p_title, p_story, p_difficulty, p_category, coalesce(p_clues, '[]'::jsonb), auth.uid(), 'pending')
  returning id into new_id;
  insert into public.mystery_solutions (mystery_id, answer, explanation)
  values (new_id, p_answer, coalesce(p_explanation, ''));
  if p_hints is not null and jsonb_typeof(p_hints) = 'array' then
    insert into public.mystery_hints (mystery_id, idx, body)
    select new_id, (t.ord - 1)::int, left(t.h, 500)
      from jsonb_array_elements_text(p_hints) with ordinality as t(h, ord)
     where char_length(t.h) > 0 and t.ord <= 5;
  end if;
  return new_id;
end $$;

-- =====================================================================
-- 12. What If: exploration tracking, notifications, official publishing
-- =====================================================================
create or replace function public.record_exploration(p_scenario uuid, p_branch uuid default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_active_user() then return; end if;
  perform 1 from public.what_if_scenarios where id = p_scenario and status = 'published';
  if not found then raise exception 'Scenario not found'; end if;
  if p_branch is not null then
    perform 1 from public.scenario_branches where id = p_branch and scenario_id = p_scenario;
    if not found then raise exception 'Path not found'; end if;
  end if;
  insert into public.scenario_visits (user_id, scenario_id, branch_id)
  values (auth.uid(), p_scenario, p_branch)
  on conflict (user_id, scenario_id, (coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  do nothing;
end $$;

create or replace function public.notify_question_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('under_review', 'approved', 'rejected') then
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
    values (new.author_id, null, 'system', 'question', new.id);
  end if;
  return new;
end $$;
create trigger wiq_status_notify after update on public.what_if_questions
  for each row execute function public.notify_question_status();

create or replace function public.notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if new.parent_id is not null then
    select author_id into owner from public.comments where id = new.parent_id;
  elsif new.post_id is not null then
    select author_id into owner from public.posts where id = new.post_id;
  elsif new.theory_id is not null then
    select author_id into owner from public.community_theories where id = new.theory_id;
  end if;
  if owner is not null and owner <> new.author_id then
    insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
    values (owner, new.author_id,
            case when new.parent_id is null then 'comment' else 'reply' end, 'comment', new.id);
  end if;
  return new;
end $$;

-- Administrators publish a researched scenario for a community question.
create or replace function public.admin_publish_question(p_question uuid, p_scenario uuid) returns void
language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if not public.is_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select author_id into who from public.what_if_questions where id = p_question;
  if not found then raise exception 'Question not found'; end if;
  update public.what_if_scenarios
     set source_question_id = p_question, source_kind = 'official', status = 'published',
         published_at = coalesce(published_at, now())
   where id = p_scenario;
  if not found then raise exception 'Scenario not found'; end if;
  update public.what_if_questions set status = 'published' where id = p_question;
  insert into public.notifications (user_id, actor_id, kind, target_type, target_id)
  values (who, auth.uid(), 'system', 'scenario', p_scenario);
  perform public.award_xp(who, 100, 'Your question became an Official Discovery', 'question:' || p_question);
  perform public.evaluate_achievements(who);
end $$;

-- =====================================================================
-- 13. Daily missions
-- =====================================================================
create or replace function public.mission_progress(p_user uuid, p_metric text) returns int
language plpgsql stable security definer set search_path = public as $$
declare
  d0 timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v int := 0;
begin
  if p_user is null then return 0; end if;
  if p_metric = 'quizzes_today' then
    select count(distinct quiz_id) into v from public.quiz_attempts where user_id = p_user and completed_at >= d0;
  elsif p_metric = 'paths_today' then
    select count(*) into v from public.scenario_visits where user_id = p_user and first_seen >= d0;
  elsif p_metric = 'bookmarks_today' then
    select (select count(*) from public.bookmarks where user_id = p_user and created_at >= d0)
         + (select count(*) from public.saved_posts where user_id = p_user and created_at >= d0) into v;
  elsif p_metric = 'contributions_today' then
    select (select count(*) from public.comments where author_id = p_user and created_at >= d0)
         + (select count(*) from public.community_theories where author_id = p_user and created_at >= d0)
         + (select count(*) from public.posts where author_id = p_user and created_at >= d0)
         + (select count(*) from public.what_if_questions where author_id = p_user and created_at >= d0) into v;
  end if;
  return coalesce(v, 0);
end $$;

create or replace function public.daily_missions()
returns table (slug text, title text, description text, xp int, target int, progress int, claimed boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare today text := ((now() at time zone 'UTC')::date)::text;
begin
  return query
  select m.slug, m.title, m.description, m.xp, m.target,
         least(m.target, public.mission_progress(auth.uid(), m.metric)),
         exists (select 1 from public.xp_events e
                  where e.user_id = auth.uid() and e.source_key = 'mission:' || m.slug || ':' || today)
    from public.missions m where m.active order by m.slug;
end $$;

create or replace function public.claim_mission(p_slug text) returns int
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  m public.missions%rowtype;
  today text := ((now() at time zone 'UTC')::date)::text;
begin
  if uid is null or not public.is_active_user() then raise exception 'Not authenticated'; end if;
  select * into m from public.missions where slug = p_slug and active;
  if not found then raise exception 'Mission not found'; end if;
  if public.mission_progress(uid, m.metric) < m.target then
    raise exception 'Mission not complete yet' using errcode = '22023';
  end if;
  if public.award_xp(uid, m.xp, 'Daily mission: ' || m.title, 'mission:' || m.slug || ':' || today) then
    return m.xp;
  end if;
  return 0;
end $$;

-- =====================================================================
-- 14. Read helpers (counts, rankings, trending)
-- =====================================================================
create or replace function public.like_state(p_type text, p_ids uuid[])
returns table (target_id uuid, like_count bigint, liked boolean)
language sql stable security invoker set search_path = public as $$
  select l.target_id, count(*), coalesce(bool_or(l.user_id = auth.uid()), false)
    from public.likes l
   where l.target_type = p_type and l.target_id = any (p_ids)
   group by l.target_id
$$;

create or replace function public.poll_state(p_post uuid)
returns table (idx int, label text, votes bigint, mine boolean)
language sql stable security definer set search_path = public as $$
  select (o.ord - 1)::int, o.opt, count(v.user_id), coalesce(bool_or(v.user_id = auth.uid()), false)
    from public.posts p
    cross join lateral jsonb_array_elements_text(p.poll_options) with ordinality as o(opt, ord)
    left join public.poll_votes v on v.post_id = p.id and v.option_index = o.ord - 1
   where p.id = p_post and p.type = 'poll' and (not p.is_hidden or p.author_id = auth.uid())
   group by o.ord, o.opt
   order by o.ord
$$;

create or replace function public.leaderboard(p_scope text default 'weekly', p_limit int default 20)
returns table (rank bigint, user_id uuid, username text, avatar_url text, xp int, level int)
language sql stable security invoker set search_path = public as $$
  select row_number() over (order by x.xp desc, p.username), x.user_id, p.username, p.avatar_url, x.xp, x.level
    from (select ux.user_id, ux.level,
                 case when p_scope = 'weekly'
                      then (case when ux.week_start = date_trunc('week', now())::date then ux.weekly_xp else 0 end)
                      else ux.total_xp end as xp
            from public.user_xp ux) x
    join public.profiles p on p.id = x.user_id
   where x.xp > 0 and not p.is_banned
   order by x.xp desc, p.username
   limit least(greatest(p_limit, 1), 100)
$$;

create or replace function public.trending_posts(p_limit int default 5)
returns table (id uuid, title text, type text, author_username text,
               comment_count bigint, like_count bigint, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.title, p.type, a.username,
         (select count(*) from public.comments c
           where c.post_id = p.id and not c.is_hidden and c.created_at > now() - interval '7 days'),
         (select count(*) from public.likes l where l.target_type = 'post' and l.target_id = p.id),
         p.created_at
    from public.posts p join public.profiles a on a.id = p.author_id
   where not p.is_hidden and not public.is_blocked_between(auth.uid(), p.author_id)
   order by 5 desc, 6 desc, p.created_at desc
   limit least(greatest(p_limit, 1), 20)
$$;

create or replace function public.trending_discoveries(p_limit int default 6)
returns setof public.discoveries
language sql stable security definer set search_path = public as $$
  select d.* from public.discoveries d
   where d.status = 'published'
   order by (select count(*) from public.bookmarks b
              where b.target_type = 'discovery' and b.target_id = d.id and b.created_at > now() - interval '7 days')
          + (select count(*) from public.likes l
              where l.target_type = 'discovery' and l.target_id = d.id and l.created_at > now() - interval '7 days') desc,
            d.published_at desc nulls last
   limit least(greatest(p_limit, 1), 20)
$$;

-- =====================================================================
-- 15. Function privileges
-- =====================================================================
revoke all on function public.award_xp(uuid, int, text, text) from public, anon, authenticated;
revoke all on function public.grant_achievement(uuid, text) from public, anon, authenticated;
revoke all on function public.evaluate_achievements(uuid) from public, anon, authenticated;
revoke all on function public.metric_value(uuid, text) from public, anon, authenticated;

revoke all on function public.start_quiz(uuid) from public, anon;
revoke all on function public.submit_quiz_attempt(uuid, int[]) from public, anon;
revoke all on function public.mystery_state(uuid) from public, anon;
revoke all on function public.reveal_hint(uuid) from public, anon;
revoke all on function public.check_mystery_answer(uuid, text) from public, anon;
revoke all on function public.give_up_mystery(uuid) from public, anon;
revoke all on function public.submit_mystery(text, text, text, text, jsonb, jsonb, text, text) from public, anon;
revoke all on function public.record_exploration(uuid, uuid) from public, anon;
revoke all on function public.admin_publish_question(uuid, uuid) from public, anon;
revoke all on function public.mission_progress(uuid, text) from public, anon, authenticated;
revoke all on function public.daily_missions() from public, anon;
revoke all on function public.claim_mission(text) from public, anon;

grant execute on function public.start_quiz(uuid) to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, int[]) to authenticated;
grant execute on function public.mystery_state(uuid) to authenticated;
grant execute on function public.reveal_hint(uuid) to authenticated;
grant execute on function public.check_mystery_answer(uuid, text) to authenticated;
grant execute on function public.give_up_mystery(uuid) to authenticated;
grant execute on function public.submit_mystery(text, text, text, text, jsonb, jsonb, text, text) to authenticated;
grant execute on function public.record_exploration(uuid, uuid) to authenticated;
grant execute on function public.admin_publish_question(uuid, uuid) to authenticated;
grant execute on function public.daily_missions() to authenticated;
grant execute on function public.claim_mission(text) to authenticated;
grant execute on function public.like_state(text, uuid[]) to anon, authenticated;
grant execute on function public.poll_state(uuid) to anon, authenticated;
grant execute on function public.leaderboard(text, int) to anon, authenticated;
grant execute on function public.trending_posts(int) to anon, authenticated;
grant execute on function public.trending_discoveries(int) to anon, authenticated;

-- Missions (the daily progress itself is computed from real activity).
insert into public.missions (slug, title, description, metric, target, xp) values
  ('daily-quiz',     'Sharpen your mind',  'Complete one quiz in Brain Arena.',         'quizzes_today',       1, 20),
  ('explore-paths',  'Wander the multiverse','Open 3 different What If paths.',         'paths_today',         3, 20),
  ('save-something', 'Keep a discovery',   'Save one item to read later.',              'bookmarks_today',     1, 10),
  ('contribute',     'Join the conversation','Write a comment, theory, post or question.','contributions_today', 1, 15)
on conflict (slug) do nothing;
