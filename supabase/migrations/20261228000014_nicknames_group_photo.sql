-- Pseudos dans une discussion (visibles par ses membres) et photo de groupe.

create table public.conversation_nicknames (
  conversation_id uuid not null,
  user_id uuid not null,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 40),
  primary key (conversation_id, user_id),
  -- Le pseudo disparaît quand la personne quitte la discussion.
  foreign key (conversation_id, user_id)
    references public.conversation_members (conversation_id, user_id) on delete cascade
);
alter table public.conversation_nicknames enable row level security;
revoke all on public.conversation_nicknames from anon, authenticated;
grant select on public.conversation_nicknames to authenticated;
create policy conversation_nicknames_select on public.conversation_nicknames for select to authenticated
  using (public.is_member(conversation_id));

-- Un pseudo vide l'efface.
create function public.set_nickname(conversation uuid, member uuid, nickname text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := btrim(coalesce(nickname, ''));
begin
  if not public.can_react(conversation) or not exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conversation and m.user_id = member) then
    raise exception 'not_allowed';
  end if;
  if wanted = '' then
    delete from public.conversation_nicknames n where n.conversation_id = conversation and n.user_id = member;
  else
    insert into public.conversation_nicknames values (conversation, member, wanted)
    on conflict (conversation_id, user_id) do update set nickname = excluded.nickname;
  end if;
end $$;

alter table public.conversations
  add column avatar_path text check (avatar_path is null or avatar_path like id::text || '/%');

create function public.set_group_photo(conversation uuid, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_admin(conversation) then raise exception 'not_allowed'; end if;
  update public.conversations set avatar_path = path where id = conversation;
end $$;

revoke execute on function public.set_nickname(uuid, uuid, text), public.set_group_photo(uuid, text) from public, anon;
grant execute on function public.set_nickname(uuid, uuid, text), public.set_group_photo(uuid, text) to authenticated;

-- Photo de groupe : avatars/<id du groupe>/<fichier>, réservée aux admins.
create policy liveconnex_group_photo_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]));
create policy liveconnex_group_photo_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]
      and public.is_group_admin(m.conversation_id)));
create policy liveconnex_group_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]
      and public.is_group_admin(m.conversation_id)));
