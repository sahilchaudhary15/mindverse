-- MINDVERSE 012b: send_message now accepts the message being replied to.
drop function if exists public.send_message(uuid, text, text);

create or replace function public.send_message(p_conversation uuid, p_body text, p_image text default null, p_reply uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); c public.conversations%rowtype; other uuid; body text := btrim(coalesce(p_body, ''));
  mid uuid; recent int; links int;
begin
  if me is null or not public.is_active_user() then raise exception 'Not authenticated' using errcode = '42501'; end if;
  select * into c from public.conversations where id = p_conversation and (user_a = me or user_b = me);
  if not found then raise exception 'Conversation not found' using errcode = '42501'; end if;
  other := case when c.user_a = me then c.user_b else c.user_a end;
  if public.is_blocked_between(me, other) then raise exception 'You cannot message this user' using errcode = '42501'; end if;
  if not public.can_message(other) then
    raise exception 'This person is not accepting messages from you' using errcode = '42501';
  end if;
  if char_length(body) = 0 and p_image is null then raise exception 'Write a message or attach an image' using errcode = '22023'; end if;
  if char_length(body) > 2000 then raise exception 'Message is too long' using errcode = '22023'; end if;
  if p_image is not null and p_image !~ ('^' || me::text || '/' || p_conversation::text || '/[A-Za-z0-9._-]{1,120}$') then
    raise exception 'Invalid image' using errcode = '22023';
  end if;
  if p_reply is not null then
    perform 1 from public.messages where id = p_reply and conversation_id = p_conversation;
    if not found then raise exception 'That message could not be found' using errcode = '22023'; end if;
  end if;
  select count(*) into links from regexp_matches(body, 'https?://', 'gi');
  if links > 3 then raise exception 'Too many links in one message.' using errcode = 'P0001'; end if;
  select count(*) into recent from public.messages where sender_id = me and created_at > now() - interval '1 minute';
  if recent >= 20 and not public.is_staff() then
    raise exception 'Too many requests. Please slow down and try again later.' using errcode = 'P0001';
  end if;
  insert into public.messages (conversation_id, sender_id, body, image_path, reply_to)
  values (p_conversation, me, body, p_image, p_reply) returning id into mid;
  update public.conversations set last_message_at = now() where id = p_conversation;
  update public.conversation_participants set hidden_at = null
   where conversation_id = p_conversation and hidden_at is not null;
  perform public.push_notification(other, me, 'message', 'conversation', p_conversation, 'msg:' || p_conversation, true);
  return mid;
end $$;
