-- 015: in-app feedback. Users send; staff (admin + moderator) read and triage.
create table if not exists public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null default 'idea' check (kind in ('bug', 'idea', 'problem', 'compliment')),
  message    text not null check (char_length(message) between 5 and 2000),
  status     text not null default 'new' check (status in ('new', 'seen', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_status_idx on public.feedback (status, created_at desc);
alter table public.feedback enable row level security;

drop policy if exists feedback_insert on public.feedback;
drop policy if exists feedback_read on public.feedback;
drop policy if exists feedback_staff_update on public.feedback;
create policy feedback_insert on public.feedback for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and status = 'new');
create policy feedback_read on public.feedback for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
create policy feedback_staff_update on public.feedback for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop trigger if exists feedback_rate on public.feedback;
create trigger feedback_rate before insert on public.feedback
  for each row execute function public.rate_limit('user_id', '5', '1 hour');

grant select, insert on public.feedback to authenticated;
grant update (status) on public.feedback to authenticated;
