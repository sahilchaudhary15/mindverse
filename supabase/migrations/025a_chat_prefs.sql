alter table public.profiles add column if not exists chat_theme text;
alter table public.conversation_participants add column if not exists pinned_at timestamptz;
alter table public.conversation_participants add column if not exists muted boolean not null default false;
