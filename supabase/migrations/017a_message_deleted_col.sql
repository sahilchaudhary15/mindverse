alter table public.messages add column if not exists deleted_at timestamptz;
