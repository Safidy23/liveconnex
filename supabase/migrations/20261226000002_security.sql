-- LIVE CONNEX : droits, RLS, Storage et Realtime.

alter table public.profiles enable row level security;
alter table public.user_blocks enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- Privilèges explicites (colonne par colonne pour les écritures).
revoke all on public.profiles, public.user_blocks, public.friend_requests, public.friendships,
  public.conversations, public.conversation_members, public.messages, public.notifications,
  public.reports from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (username, display_name, bio, avatar_path, show_presence, read_receipts, notify_messages)
  on public.profiles to authenticated;
grant select, delete on public.user_blocks to authenticated;
grant insert (blocked_id) on public.user_blocks to authenticated;
grant select, delete on public.friend_requests to authenticated;
grant insert (receiver_id) on public.friend_requests to authenticated;
grant select, delete on public.friendships to authenticated;
grant select on public.conversations to authenticated;
grant select (conversation_id, user_id, role, shared_read_at, joined_at)
  on public.conversation_members to authenticated;
grant select on public.messages to authenticated;
grant insert (id, conversation_id, content, reply_to, attachment_path, attachment_name,
  attachment_type, attachment_size) on public.messages to authenticated;
grant update (content, deleted_at) on public.messages to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert (target_user_id, reason) on public.reports to authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_blocked_with(uuid), public.is_friend(uuid), public.is_member(uuid),
  public.can_post(uuid), public.accept_friend_request(uuid),
  public.get_or_create_direct_conversation(uuid), public.mark_conversation_read(uuid),
  public.list_conversations()
  to authenticated;

-- Profils : visibles par les connectés, sauf en cas de blocage.
-- La personne qui bloque garde la visibilité pour pouvoir débloquer.
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or not public.is_blocked_with(id)
  or exists (select 1 from public.user_blocks b
             where b.blocker_id = auth.uid() and b.blocked_id = profiles.id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy blocks_select on public.user_blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy blocks_insert on public.user_blocks for insert to authenticated
  with check (blocker_id = auth.uid());
create policy blocks_delete on public.user_blocks for delete to authenticated
  using (blocker_id = auth.uid());

create policy requests_select on public.friend_requests for select to authenticated
  using (auth.uid() in (sender_id, receiver_id));
create policy requests_insert on public.friend_requests for insert to authenticated
  with check (sender_id = auth.uid()
    and not public.is_blocked_with(receiver_id) and not public.is_friend(receiver_id));
create policy requests_delete on public.friend_requests for delete to authenticated
  using (auth.uid() in (sender_id, receiver_id));

create policy friendships_select on public.friendships for select to authenticated
  using (auth.uid() in (user_low, user_high));
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (user_low, user_high));

create policy conversations_select on public.conversations for select to authenticated
  using (public.is_member(id));
create policy members_select on public.conversation_members for select to authenticated
  using (public.is_member(conversation_id));

create policy messages_select on public.messages for select to authenticated
  using (public.is_member(conversation_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_post(conversation_id));
create policy messages_update on public.messages for update to authenticated
  using (sender_id = auth.uid() and public.is_member(conversation_id))
  with check (sender_id = auth.uid());

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

create policy reports_insert on public.reports for insert to authenticated
  with check (reporter_id = auth.uid() and target_user_id <> auth.uid());

-- ---------------------------------------------------------------- Storage
-- Un bucket portant déjà ce nom n'est PAS modifié (vérifiez sa configuration).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('message-attachments', 'message-attachments', false, 10485760, array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm',
    'application/pdf', 'text/plain', 'application/zip',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

-- Chemin avatar : <user_id>/<fichier>
create policy liveconnex_avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy liveconnex_avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy liveconnex_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- Chemin pièce jointe : <conversation_id>/<user_id>/<fichier>
create policy liveconnex_attachments_select on storage.objects for select to authenticated
  using (bucket_id = 'message-attachments' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]));
create policy liveconnex_attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'message-attachments'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.conversation_members m
      where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]
        and public.can_post(m.conversation_id)));
create policy liveconnex_attachments_delete on storage.objects for delete to authenticated
  using (bucket_id = 'message-attachments' and (storage.foldername(name))[2] = auth.uid()::text);

-- ---------------------------------------------------------------- Realtime

alter publication supabase_realtime add table public.messages, public.notifications,
  public.conversation_members;

-- Canaux privés : « conversation:<id> » (saisie) et « presence:<user_id> ».
create function public.can_use_topic(topic text, writing boolean) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  kind text := split_part(topic, ':', 1);
  target uuid;
begin
  if split_part(topic, ':', 2) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  target := split_part(topic, ':', 2)::uuid;
  if kind = 'conversation' then
    return public.can_post(target);
  elsif kind = 'presence' then
    if target = auth.uid() then
      return true;
    end if;
    return not writing and public.is_friend(target)
      and exists (select 1 from public.profiles where id = target and show_presence);
  end if;
  return false;
end $$;

revoke execute on function public.can_use_topic(text, boolean) from public, anon;
grant execute on function public.can_use_topic(text, boolean) to authenticated;

create policy liveconnex_realtime_read on realtime.messages for select to authenticated
  using (public.can_use_topic(realtime.topic(), false));
create policy liveconnex_realtime_write on realtime.messages for insert to authenticated
  with check (public.can_use_topic(realtime.topic(), true));
