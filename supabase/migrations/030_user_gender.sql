create table if not exists public.user_gender (user_id uuid primary key references public.profiles(id) on delete cascade, gender text not null check (gender in ('male', 'female', 'other')), show_public boolean not null default false, updated_at timestamptz not null default now());
alter table public.user_gender enable row level security;
create policy ug_read on public.user_gender for select to authenticated using (user_id = auth.uid() or show_public);
create policy ug_insert on public.user_gender for insert to authenticated with check (user_id = auth.uid());
create policy ug_update on public.user_gender for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ug_delete on public.user_gender for delete to authenticated using (user_id = auth.uid());
