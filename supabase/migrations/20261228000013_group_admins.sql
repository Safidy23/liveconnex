-- Groupes façon WhatsApp : écriture réservée aux admins, et nomination d'admins.
-- Rôles : 'owner' (créateur), 'admin', 'member'.

alter table public.conversations add column admins_only boolean not null default false;

create function public.is_group_admin(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members m
    join public.conversations c on c.id = m.conversation_id and c.type = 'group'
    where m.conversation_id = conversation and m.user_id = auth.uid() and m.role in ('owner', 'admin'));
$$;

create or replace function public.can_post(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(conversation) and not exists (
    select 1
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id
    where c.id = conversation and c.type = 'direct' and m.user_id <> auth.uid()
      and (public.is_blocked_with(m.user_id) or not public.is_friend(m.user_id)))
  and not exists (
    select 1 from public.conversations c
    where c.id = conversation and c.type = 'group' and c.admins_only
      and not public.is_group_admin(conversation));
$$;

-- Dans un groupe fermé, les membres peuvent encore réagir et recevoir le temps réel.
create function public.can_react(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_post(conversation) or (
    public.is_member(conversation)
    and exists (select 1 from public.conversations where id = conversation and type = 'group'));
$$;

drop policy message_reactions_insert on public.message_reactions;
create policy message_reactions_insert on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.messages m
    where m.id = message_id and m.deleted_at is null and public.can_react(m.conversation_id)));

create or replace function public.can_use_topic(topic text, writing boolean) returns boolean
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
    return public.can_react(target);
  elsif kind = 'presence' then
    if target = auth.uid() then
      return true;
    end if;
    return not writing and public.is_friend(target)
      and exists (select 1 from public.profiles where id = target and show_presence);
  end if;
  return false;
end $$;

-- Sans droit d'écrire, on peut supprimer son message mais pas en changer le texte.
create function public.check_message_edit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.deleted_at is null and new.content <> old.content
     and not public.can_post(old.conversation_id) then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;
create trigger messages_check_edit before update on public.messages
  for each row execute function public.check_message_edit();

create function public.set_admins_only(conversation uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_admin(conversation) then raise exception 'not_allowed'; end if;
  update public.conversations set admins_only = value where id = conversation;
end $$;

create function public.set_group_admin(conversation uuid, member uuid, value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_admin(conversation) then raise exception 'not_allowed'; end if;
  -- Le rôle du créateur ne change pas.
  update public.conversation_members set role = case when value then 'admin' else 'member' end
  where conversation_id = conversation and user_id = member and role <> 'owner';
end $$;

create or replace function public.reset_group_key(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_admin(conversation) then raise exception 'not_allowed'; end if;
  update public.group_keys set key = public.new_group_key() where conversation_id = conversation;
end $$;

create or replace function public.remove_group_member(conversation uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_admin(conversation) or member = auth.uid() or exists (
    select 1 from public.conversation_members
    where conversation_id = conversation and user_id = member and role = 'owner') then
    raise exception 'not_allowed';
  end if;
  delete from public.conversation_members where conversation_id = conversation and user_id = member;
  perform public.reset_group_key(conversation);
end $$;

-- Au départ du créateur, un admin prend le relais en priorité.
create or replace function public.after_member_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.conversations where id = old.conversation_id and type = 'group') then
    return old;
  end if;
  if not exists (select 1 from public.conversation_members where conversation_id = old.conversation_id) then
    delete from public.conversations where id = old.conversation_id;
  elsif not exists (select 1 from public.conversation_members where conversation_id = old.conversation_id and role = 'owner') then
    update public.conversation_members set role = 'owner'
    where conversation_id = old.conversation_id and user_id = (
      select user_id from public.conversation_members where conversation_id = old.conversation_id
      order by (role = 'admin') desc, joined_at limit 1);
  end if;
  return old;
end $$;

revoke execute on function public.check_message_edit() from public, anon, authenticated;
grant execute on function public.check_message_edit() to authenticated;
revoke execute on function
  public.is_group_admin(uuid), public.can_react(uuid), public.set_admins_only(uuid, boolean),
  public.set_group_admin(uuid, uuid, boolean)
  from public, anon;
grant execute on function
  public.is_group_admin(uuid), public.can_react(uuid), public.set_admins_only(uuid, boolean),
  public.set_group_admin(uuid, uuid, boolean)
  to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations') then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
