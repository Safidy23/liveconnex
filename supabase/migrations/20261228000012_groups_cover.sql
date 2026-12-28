-- Groupes avec clé d'accès, et photo de couverture des profils.

alter table public.profiles
  add column cover_path text check (cover_path is null or cover_path like id::text || '/%');
grant update (cover_path) on public.profiles to authenticated;

alter table public.conversations
  add column name text check (name is null or char_length(btrim(name)) between 1 and 60);

create table public.group_keys (
  conversation_id uuid primary key references public.conversations (id) on delete cascade,
  key text not null unique
);
alter table public.group_keys enable row level security;
revoke all on public.group_keys from anon, authenticated;
grant select on public.group_keys to authenticated;
create policy group_keys_select on public.group_keys for select to authenticated
  using (public.is_member(conversation_id));

-- Essais de clés erronées, pour empêcher de les deviner à la chaîne.
create table public.group_join_attempts (
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index group_join_attempts_idx on public.group_join_attempts (user_id, created_at);
alter table public.group_join_attempts enable row level security;
revoke all on public.group_join_attempts from anon, authenticated;

create function public.new_group_key() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
$$;

create function public.create_group(group_name text, members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  result uuid;
begin
  if me is null then raise exception 'not_allowed'; end if;
  if (select count(*) from public.conversation_members m
      join public.conversations c on c.id = m.conversation_id
      where m.user_id = me and m.role = 'owner' and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'rate_limited';
  end if;
  insert into public.conversations (type, name) values ('group', btrim(group_name)) returning id into result;
  insert into public.conversation_members (conversation_id, user_id, role) values (result, me, 'owner');
  insert into public.conversation_members (conversation_id, user_id)
  select result, f.id from (select distinct unnest(members) as id limit 99) f
  where f.id <> me and public.is_friend(f.id) and not public.is_blocked_with(f.id);
  insert into public.group_keys values (result, public.new_group_key());
  return result;
end $$;

-- Renvoie null si la clé est inconnue (une exception annulerait l'enregistrement de l'essai).
create function public.join_group(access_key text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  if me is null then raise exception 'not_allowed'; end if;
  delete from public.group_join_attempts where user_id = me and created_at < now() - interval '10 minutes';
  if (select count(*) from public.group_join_attempts where user_id = me) >= 10 then
    raise exception 'rate_limited';
  end if;
  select k.conversation_id into target from public.group_keys k where k.key = upper(btrim(access_key));
  if target is null or exists (
    select 1 from public.conversation_members m
    where m.conversation_id = target and m.role = 'owner' and public.is_blocked_with(m.user_id)) then
    insert into public.group_join_attempts (user_id) values (me);
    return null;
  end if;
  if not public.is_member(target) then
    if (select count(*) from public.conversation_members where conversation_id = target) >= 100 then
      raise exception 'group_full';
    end if;
    insert into public.conversation_members (conversation_id, user_id) values (target, me);
  end if;
  return target;
end $$;

create function public.add_group_members(conversation uuid, members uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(conversation)
     or not exists (select 1 from public.conversations where id = conversation and type = 'group') then
    raise exception 'not_allowed';
  end if;
  insert into public.conversation_members (conversation_id, user_id)
  select conversation, f.id from (select distinct unnest(members) as id) f
  where public.is_friend(f.id) and not public.is_blocked_with(f.id)
  limit greatest(100 - (select count(*) from public.conversation_members where conversation_id = conversation), 0)
  on conflict do nothing;
end $$;

create function public.is_group_owner(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members m
    join public.conversations c on c.id = m.conversation_id and c.type = 'group'
    where m.conversation_id = conversation and m.user_id = auth.uid() and m.role = 'owner');
$$;

create function public.reset_group_key(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_owner(conversation) then raise exception 'not_allowed'; end if;
  update public.group_keys set key = public.new_group_key() where conversation_id = conversation;
end $$;

create function public.leave_group(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.conversation_members m
  using public.conversations c
  where c.id = m.conversation_id and c.type = 'group'
    and m.conversation_id = conversation and m.user_id = auth.uid();
end $$;

create function public.remove_group_member(conversation uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_group_owner(conversation) or member = auth.uid() then
    raise exception 'not_allowed';
  end if;
  delete from public.conversation_members where conversation_id = conversation and user_id = member;
  -- La personne retirée connaît la clé : on en change.
  perform public.reset_group_key(conversation);
end $$;

-- Un groupe garde toujours un responsable ; sans membres, il est supprimé.
create function public.after_member_delete() returns trigger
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
      select user_id from public.conversation_members where conversation_id = old.conversation_id order by joined_at limit 1);
  end if;
  return old;
end $$;
create trigger conversation_members_after_delete after delete on public.conversation_members
  for each row execute function public.after_member_delete();

create function public.list_groups()
returns table (
  id uuid, name text, members bigint, last_content text, last_at timestamptz,
  last_deleted boolean, last_has_attachment boolean, unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name,
         (select count(*) from public.conversation_members x where x.conversation_id = c.id),
         last.content, coalesce(last.created_at, c.created_at),
         last.deleted_at is not null, last.attachment_path is not null,
         (select count(*) from public.messages u
          where u.conversation_id = c.id and u.sender_id <> auth.uid()
            and u.deleted_at is null and u.created_at > me.last_read_at)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id and c.type = 'group'
  left join lateral (
    select * from public.messages m where m.conversation_id = c.id
    order by m.created_at desc limit 1) last on true
  where me.user_id = auth.uid()
  order by coalesce(last.created_at, c.created_at) desc
  limit 100;
$$;

revoke execute on function public.new_group_key(), public.after_member_delete() from public, anon, authenticated;
revoke execute on function
  public.create_group(text, uuid[]), public.join_group(text), public.add_group_members(uuid, uuid[]),
  public.is_group_owner(uuid), public.reset_group_key(uuid), public.leave_group(uuid),
  public.remove_group_member(uuid, uuid), public.list_groups()
  from public, anon;
grant execute on function
  public.create_group(text, uuid[]), public.join_group(text), public.add_group_members(uuid, uuid[]),
  public.is_group_owner(uuid), public.reset_group_key(uuid), public.leave_group(uuid),
  public.remove_group_member(uuid, uuid), public.list_groups()
  to authenticated;
