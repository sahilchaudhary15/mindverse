-- MINDVERSE 011: table privileges for the API roles.
-- Needed when the Supabase project was created with "Grant API access to new tables
-- automatically" switched OFF. Without these grants every query fails with
-- "permission denied" before Row Level Security is even consulted. RLS still decides
-- which rows are visible or writable. Safe to run more than once.

grant usage on schema public to anon, authenticated;

grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

-- keep tables that are written only through functions closed to direct writes
revoke all on public.conversations, public.conversation_participants, public.messages from anon;
revoke insert, update, delete on public.conversations, public.conversation_participants, public.messages from authenticated;
revoke all on public.admin_audit_logs, public.moderation_actions from anon;
revoke insert, update, delete on public.admin_audit_logs, public.moderation_actions from authenticated;
revoke insert, update, delete on public.communities, public.community_members from anon, authenticated;
revoke all on public.community_members from anon;
revoke all on public.search_history from anon;
revoke insert, update on public.search_history from authenticated;

-- tables created later get the same treatment
alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant insert, update, delete on tables to authenticated;
