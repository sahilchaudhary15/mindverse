-- MINDVERSE 012e: permissions and live updates for the new chat features.
revoke all on function public.send_message(uuid, text, text, uuid), public.edit_message(uuid, text),
  public.react_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text, text, uuid), public.edit_message(uuid, text),
  public.react_message(uuid, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.message_reactions;
    exception when duplicate_object then null;
    end;
  end if;
end $$;
