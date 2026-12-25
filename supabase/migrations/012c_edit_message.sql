-- MINDVERSE 012c: edit your own message (within 24 hours).
create or replace function public.edit_message(p_message uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m public.messages%rowtype; v_body text := btrim(coalesce(p_body, ''));
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into m from public.messages where id = p_message and sender_id = me;
  if not found then raise exception 'You can only edit your own messages' using errcode = '42501'; end if;
  if m.created_at < now() - interval '24 hours' then
    raise exception 'Messages can only be edited for 24 hours' using errcode = '22023';
  end if;
  if char_length(v_body) = 0 and m.image_path is null then raise exception 'A message cannot be empty' using errcode = '22023'; end if;
  if char_length(v_body) > 2000 then raise exception 'Message is too long' using errcode = '22023'; end if;
  if (select count(*) from regexp_matches(v_body, 'https?://', 'gi')) > 3 then
    raise exception 'Too many links in one message.' using errcode = 'P0001';
  end if;
  update public.messages set body = v_body, edited_at = now() where id = p_message;
end $$;
