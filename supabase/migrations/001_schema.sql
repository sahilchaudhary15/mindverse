-- MINDVERSE 001: schema. Run first in the Supabase SQL Editor.
-- Row Level Security is enabled in 002_rls.sql; run that immediately after.

create extension if not exists pg_trgm;

-- Shared trigger: keep updated_at current.
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  bio         text not null default '' check (char_length(bio) <= 300),
  avatar_url  text check (avatar_url is null or char_length(avatar_url) <= 500),
  role        text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  is_banned   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index profiles_username_lower_key on public.profiles (lower(username));
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- -------------------------------------------------------------- categories
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('whatif', 'discovery', 'mystery')),
  slug       text not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  label      text not null check (char_length(label) between 2 and 60),
  sort_order int  not null default 0,
  created_at timestamptz not null default now(),
  unique (kind, slug)
);

-- ------------------------------------------------------------------- posts
create table public.posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles(id) on delete cascade,
  type         text not null default 'post' check (type in ('post', 'discovery', 'poll', 'theory')),
  title        text not null check (char_length(title) between 3 and 150),
  body         text not null default '' check (char_length(body) <= 5000),
  category     text check (category is null or char_length(category) <= 60),
  image_url    text check (image_url is null or char_length(image_url) <= 500),
  poll_options jsonb check (poll_options is null or jsonb_typeof(poll_options) = 'array'),
  is_hidden    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  search       tsvector generated always as
    (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(body, ''))) stored
);
create index posts_author_idx  on public.posts (author_id, created_at desc);
create index posts_created_idx on public.posts (created_at desc);
create index posts_search_idx  on public.posts using gin (search);
create trigger posts_updated before update on public.posts
  for each row execute function public.set_updated_at();

-- ------------------------------------------------- what-if content system
create table public.what_if_questions (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles(id) on delete cascade,
  question    text not null check (char_length(question) between 10 and 300),
  details     text not null default '' check (char_length(details) <= 2000),
  category    text not null check (category in
    ('space', 'science', 'humans', 'history', 'future', 'earth', 'impossible')),
  status      text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'published')),
  review_note text check (review_note is null or char_length(review_note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index wiq_author_idx on public.what_if_questions (author_id);
create index wiq_status_idx on public.what_if_questions (status, created_at desc);
create trigger wiq_updated before update on public.what_if_questions
  for each row execute function public.set_updated_at();

create table public.what_if_scenarios (
  id                     uuid primary key default gen_random_uuid(),
  slug                   text not null unique check (slug ~ '^[a-z0-9-]{3,100}$'),
  title                  text not null check (char_length(title) between 5 and 200),
  category               text not null check (category in
    ('space', 'science', 'humans', 'history', 'future', 'earth', 'impossible')),
  intro                  text not null check (char_length(intro) <= 3000),
  scientific_explanation text not null default '' check (char_length(scientific_explanation) <= 10000),
  content_type           text not null default 'hypothesis' check (content_type in ('fact', 'hypothesis', 'fiction')),
  source_kind            text not null default 'curated' check (source_kind in ('curated', 'community', 'official')),
  status                 text not null default 'draft' check (status in ('draft', 'published')),
  author_id              uuid references public.profiles(id) on delete set null,
  source_question_id     uuid references public.what_if_questions(id) on delete set null,
  related_ids            uuid[] not null default '{}',
  created_at             timestamptz not null default now(),
  published_at           timestamptz,
  updated_at             timestamptz not null default now(),
  search                 tsvector generated always as
    (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(intro, ''))) stored
);
create index wis_category_idx on public.what_if_scenarios (category, published_at desc);
create index wis_status_idx   on public.what_if_scenarios (status);
create index wis_search_idx   on public.what_if_scenarios using gin (search);
create trigger wis_updated before update on public.what_if_scenarios
  for each row execute function public.set_updated_at();

create table public.scenario_branches (
  id               uuid primary key default gen_random_uuid(),
  scenario_id      uuid not null references public.what_if_scenarios(id) on delete cascade,
  parent_branch_id uuid references public.scenario_branches(id) on delete cascade,
  choice_label     text not null check (char_length(choice_label) between 2 and 200),
  outcome          text not null check (char_length(outcome) <= 4000),
  plausibility     text not null default 'hypothesis' check (plausibility in ('fact', 'hypothesis', 'fiction')),
  is_unexpected    boolean not null default false,
  sort_order       int not null default 0
);
create index branches_scenario_idx on public.scenario_branches (scenario_id, sort_order);
create index branches_parent_idx   on public.scenario_branches (parent_branch_id);

create table public.community_theories (
  id           uuid primary key default gen_random_uuid(),
  scenario_id  uuid not null references public.what_if_scenarios(id) on delete cascade,
  author_id    uuid not null references public.profiles(id) on delete cascade,
  body         text not null check (char_length(body) between 10 and 3000),
  content_type text not null default 'hypothesis' check (content_type in ('hypothesis', 'fiction')),
  is_hidden    boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index theories_scenario_idx on public.community_theories (scenario_id, created_at desc);
create index theories_author_idx   on public.community_theories (author_id);
create trigger theories_updated before update on public.community_theories
  for each row execute function public.set_updated_at();

-- --------------------------------------------------------------- mysteries
create table public.mysteries (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 5 and 150),
  story      text not null check (char_length(story) between 20 and 5000),
  difficulty text not null default 'Medium' check (difficulty in ('Easy', 'Medium', 'Hard')),
  hints      jsonb not null default '[]'::jsonb check (jsonb_typeof(hints) = 'array'),
  author_id  uuid references public.profiles(id) on delete set null,
  status     text not null default 'draft' check (status in ('draft', 'pending', 'published', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mysteries_status_idx on public.mysteries (status, created_at desc);
create trigger mysteries_updated before update on public.mysteries
  for each row execute function public.set_updated_at();

-- Answers live in a separate table so they are never sent to ordinary clients.
create table public.mystery_solutions (
  mystery_id  uuid primary key references public.mysteries(id) on delete cascade,
  answer      text not null check (char_length(answer) between 1 and 300),
  explanation text not null default '' check (char_length(explanation) <= 4000)
);

-- ----------------------------------------------------------------- quizzes
create table public.quizzes (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 3 and 150),
  kind       text not null check (kind in ('daily', 'logic', 'memory', 'battle')),
  difficulty text not null default 'Medium' check (difficulty in ('Easy', 'Medium', 'Hard')),
  xp_reward  int  not null default 20 check (xp_reward between 0 and 500),
  daily_date date,
  status     text not null default 'draft' check (status in ('draft', 'published')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index quizzes_status_idx on public.quizzes (status, kind);

create table public.quiz_questions (
  id         uuid primary key default gen_random_uuid(),
  quiz_id    uuid not null references public.quizzes(id) on delete cascade,
  prompt     text not null check (char_length(prompt) between 3 and 500),
  options    jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  sort_order int not null default 0
);
create index quiz_questions_quiz_idx on public.quiz_questions (quiz_id, sort_order);

-- Correct answers are kept apart from the questions (admin-only table).
create table public.quiz_question_keys (
  question_id   uuid primary key references public.quiz_questions(id) on delete cascade,
  correct_index int not null check (correct_index >= 0),
  explanation   text not null default '' check (char_length(explanation) <= 1000)
);

create table public.quiz_attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  quiz_id      uuid not null references public.quizzes(id) on delete cascade,
  score        int not null check (score >= 0),
  total        int not null check (total > 0),
  xp_earned    int not null default 0 check (xp_earned >= 0),
  completed_at timestamptz not null default now()
);
create index attempts_user_idx on public.quiz_attempts (user_id, completed_at desc);
create index attempts_quiz_idx on public.quiz_attempts (quiz_id);

-- ------------------------------------------------------------ gamification
create table public.achievements (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,60}$'),
  name        text not null check (char_length(name) between 2 and 60),
  description text not null check (char_length(description) <= 300),
  icon        text not null default 'award',
  xp_reward   int not null default 0 check (xp_reward between 0 and 1000),
  created_at  timestamptz not null default now()
);

create table public.user_achievements (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  achievement_id uuid not null references public.achievements(id) on delete cascade,
  earned_at      timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table public.user_xp (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  total_xp   int not null default 0 check (total_xp >= 0),
  level      int not null default 1 check (level >= 1),
  weekly_xp  int not null default 0 check (weekly_xp >= 0),
  week_start date not null default (date_trunc('week', now())::date),
  updated_at timestamptz not null default now()
);
create index user_xp_total_idx  on public.user_xp (total_xp desc);
create index user_xp_weekly_idx on public.user_xp (week_start, weekly_xp desc);

-- ------------------------------------------------------------------ social
create table public.comments (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles(id) on delete cascade,
  post_id     uuid references public.posts(id) on delete cascade,
  scenario_id uuid references public.what_if_scenarios(id) on delete cascade,
  mystery_id  uuid references public.mysteries(id) on delete cascade,
  parent_id   uuid references public.comments(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  is_hidden   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (num_nonnulls(post_id, scenario_id, mystery_id) = 1)
);
create index comments_post_idx     on public.comments (post_id, created_at);
create index comments_scenario_idx on public.comments (scenario_id, created_at);
create index comments_mystery_idx  on public.comments (mystery_id, created_at);
create index comments_parent_idx   on public.comments (parent_id);
create index comments_author_idx   on public.comments (author_id);
create trigger comments_updated before update on public.comments
  for each row execute function public.set_updated_at();

create table public.likes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'scenario', 'theory', 'mystery')),
  target_id   uuid not null,
  created_at  timestamptz not null default now(),
  unique (user_id, target_type, target_id)
);
create index likes_target_idx on public.likes (target_type, target_id);

create table public.follows (
  follower_id  uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id);

create table public.saved_posts (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index saved_posts_post_idx on public.saved_posts (post_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  actor_id    uuid references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('follow', 'like', 'comment', 'reply', 'system')),
  target_type text,
  target_id   uuid,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'theory', 'profile', 'scenario', 'mystery')),
  target_id   uuid not null,
  reason      text not null check (reason in ('spam', 'harassment', 'misinformation', 'inappropriate', 'other')),
  details     text not null default '' check (char_length(details) <= 1000),
  status      text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  handled_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index reports_status_idx on public.reports (status, created_at desc);
