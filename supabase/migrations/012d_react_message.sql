-- MINDVERSE 012d: react to a message with an emoji. Same emoji again removes it; a new emoji replaces it.
create or replace function public.react_message(p_message uuid, p_emoji text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m public.messages%rowtype; other uuid; cur text;
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  if p_emoji not in ('👍', '❤️', '😂', '😮', '😢', '🙏') then raise exception 'Unsupported reaction' using errcode = '22023'; end if;
  select * into m from public.messages where id = p_message;
  if not found then raise exception 'Message not found' using errcode = '42501'; end if;
  perform 1 from public.conversation_participants where conversation_id = m.conversation_id and user_id = me;
  if not found then raise exception 'Message not found' using errcode = '42501'; end if;
  select case when c.user_a = me then c.user_b else c.user_a end into other
    from public.conversations c where c.id = m.conversation_id;
  if public.is_blocked_between(me, other) then raise exception 'You cannot message this user' using errcode = '42501'; end if;
  select emoji into cur from public.message_reactions where message_id = p_message and user_id = me;
  if cur is null then
    insert into public.message_reactions (message_id, user_id, emoji) values (p_message, me, p_emoji);
    return p_emoji;
  elsif cur = p_emoji then
    delete from public.message_reactions where message_id = p_message and user_id = me;
    return null;
  else
    update public.message_reactions set emoji = p_emoji, created_at = now() where message_id = p_message and user_id = me;
    return p_emoji;
  end if;
end $$;
