-- Invitation accompagnée d'un message. À l'acceptation, le message ouvre la conversation.

alter table public.friend_requests
  add column message text check (char_length(btrim(message)) between 1 and 300);
grant insert (message) on public.friend_requests to authenticated;

create or replace function public.accept_friend_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  requester uuid;
  note text;
  conversation uuid;
begin
  delete from public.friend_requests
  where id = request_id and receiver_id = auth.uid()
  returning sender_id, message into requester, note;
  if requester is null or public.is_blocked_with(requester) then
    raise exception 'request_not_found';
  end if;
  insert into public.friendships (user_low, user_high)
  values (least(auth.uid(), requester), greatest(auth.uid(), requester))
  on conflict do nothing;
  insert into public.notifications (user_id, actor_id, type)
  values (requester, auth.uid(), 'friend_accepted');
  if note is not null then
    conversation := public.get_or_create_direct_conversation(requester);
    insert into public.messages (conversation_id, sender_id, content)
    values (conversation, requester, note);
  end if;
end $$;
