-- LIVE CONNEX : schéma du MVP.
-- Aucune instruction destructive : si une table existe déjà, la migration échoue
-- (et est annulée) au lieu de l'écraser.

-- ---------------------------------------------------------------- Tables

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 300),
  avatar_path text check (avatar_path is null or avatar_path like id::text || '/%'),
  show_presence boolean not null default true,
  read_receipts boolean not null default true,
  notify_messages boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);
create unique index friend_requests_pair_idx
  on public.friend_requests (least(sender_id, receiver_id), greatest(sender_id, receiver_id));
create index friend_requests_receiver_idx on public.friend_requests (receiver_id);
create index friend_requests_sender_idx on public.friend_requests (sender_id, created_at);

create table public.friendships (
  user_low uuid not null references public.profiles (id) on delete cascade,
  user_high uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_low, user_high),
  check (user_low < user_high)
);
create index friendships_high_idx on public.friendships (user_high);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'direct' check (type in ('direct', 'group')),
  direct_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  last_read_at timestamptz not null default now(),  -- privé : compteur de non-lus
  shared_read_at timestamptz,                       -- visible : accusé « vu »
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null default '' check (char_length(content) <= 4000),
  reply_to uuid references public.messages (id) on delete set null,
  attachment_path text,
  attachment_name text check (char_length(attachment_name) <= 200),
  attachment_type text check (char_length(attachment_type) <= 120),
  attachment_size integer check (attachment_size between 1 and 10485760),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint messages_not_empty check (
    deleted_at is not null or char_length(btrim(content)) > 0 or attachment_path is not null),
  constraint messages_attachment_path check (
    attachment_path is null
    or attachment_path like conversation_id::text || '/' || sender_id::text || '/%')
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc, id);
create index messages_sender_idx on public.messages (sender_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('message', 'friend_request', 'friend_accepted')),
  conversation_id uuid references public.conversations (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create unique index notifications_unread_message_idx
  on public.notifications (user_id, conversation_id) where type = 'message' and read_at is null;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 5 and 1000),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Fonctions d'autorisation
-- SECURITY DEFINER pour éviter la récursion RLS ; toutes se basent sur auth.uid().

create function public.is_blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_blocks
    where (blocker_id = auth.uid() and blocked_id = other)
       or (blocker_id = other and blocked_id = auth.uid()));
$$;

create function public.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where user_low = least(auth.uid(), other) and user_high = greatest(auth.uid(), other));
$$;

create function public.is_member(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conversation and user_id = auth.uid());
$$;

-- Droit d'écrire : membre, et (en privé) toujours contact et aucun blocage.
create function public.can_post(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(conversation) and not exists (
    select 1
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id
    where c.id = conversation and c.type = 'direct' and m.user_id <> auth.uid()
      and (public.is_blocked_with(m.user_id) or not public.is_friend(m.user_id)));
$$;

-- ---------------------------------------------------------------- Triggers

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
  name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60);
begin
  if wanted !~ '^[a-z0-9_]{3,30}$'
     or exists (select 1 from public.profiles where username = wanted) then
    wanted := 'user_' || substr(replace(new.id::text, '-', ''), 1, 20);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, wanted, coalesce(nullif(name, ''), wanted));
  return new;
end $$;

create trigger liveconnex_on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- Comptes déjà présents dans le projet : on leur crée un profil.
insert into public.profiles (id, username, display_name)
select id, 'user_' || substr(replace(id::text, '-', ''), 1, 20), 'Utilisateur'
from auth.users on conflict do nothing;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Suppression d'un compte : ses conversations privées sont supprimées.
create function public.cleanup_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.conversations c
  where c.type = 'direct' and exists (
    select 1 from public.conversation_members m
    where m.conversation_id = c.id and m.user_id = old.id);
  return old;
end $$;

create trigger profiles_cleanup before delete on public.profiles
  for each row execute function public.cleanup_profile();

create function public.handle_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
  where user_low = least(new.blocker_id, new.blocked_id)
    and user_high = greatest(new.blocker_id, new.blocked_id);
  delete from public.friend_requests
  where least(sender_id, receiver_id) = least(new.blocker_id, new.blocked_id)
    and greatest(sender_id, receiver_id) = greatest(new.blocker_id, new.blocked_id);
  delete from public.notifications
  where (user_id = new.blocker_id and actor_id = new.blocked_id)
     or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end $$;

create trigger user_blocks_cleanup after insert on public.user_blocks
  for each row execute function public.handle_block();

create function public.handle_friend_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.friend_requests
      where sender_id = new.sender_id and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into public.notifications (user_id, actor_id, type)
  values (new.receiver_id, new.sender_id, 'friend_request');
  return new;
end $$;

create trigger friend_requests_after_insert after insert on public.friend_requests
  for each row execute function public.handle_friend_request();

create function public.before_message_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  if (select count(*) from public.messages
      where sender_id = new.sender_id and created_at > now() - interval '10 seconds') >= 20 then
    raise exception 'rate_limited';
  end if;
  if new.reply_to is not null and not exists (
    select 1 from public.messages
    where id = new.reply_to and conversation_id = new.conversation_id) then
    raise exception 'invalid_reply';
  end if;
  return new;
end $$;

create trigger messages_before_insert before insert on public.messages
  for each row execute function public.before_message_insert();

create function public.after_message_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  insert into public.notifications (user_id, actor_id, type, conversation_id)
  select m.user_id, new.sender_id, 'message', new.conversation_id
  from public.conversation_members m
  join public.profiles p on p.id = m.user_id
  where m.conversation_id = new.conversation_id
    and m.user_id <> new.sender_id and p.notify_messages
  on conflict (user_id, conversation_id) where type = 'message' and read_at is null
  do update set created_at = now(), actor_id = excluded.actor_id;
  return new;
end $$;

create trigger messages_after_insert after insert on public.messages
  for each row execute function public.after_message_insert();

-- Règle : modification du texte pendant 15 minutes ; suppression (logique) à tout moment.
create function public.before_message_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Actions référentielles (ex. reply_to remis à null) : rien à contrôler.
  if new.content = old.content and new.deleted_at is not distinct from old.deleted_at then
    return new;
  end if;
  if old.deleted_at is not null then
    raise exception 'message_deleted';
  end if;
  if new.deleted_at is not null then
    new.deleted_at := now();
    new.content := '';
    new.attachment_path := null;
    new.attachment_name := null;
    new.attachment_type := null;
    new.attachment_size := null;
  else
    if old.created_at < now() - interval '15 minutes' then
      raise exception 'edit_window_closed';
    end if;
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger messages_before_update before update on public.messages
  for each row execute function public.before_message_update();

-- ---------------------------------------------------------------- RPC

create function public.accept_friend_request(request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  requester uuid;
begin
  delete from public.friend_requests
  where id = request_id and receiver_id = auth.uid()
  returning sender_id into requester;
  if requester is null or public.is_blocked_with(requester) then
    raise exception 'request_not_found';
  end if;
  insert into public.friendships (user_low, user_high)
  values (least(auth.uid(), requester), greatest(auth.uid(), requester))
  on conflict do nothing;
  insert into public.notifications (user_id, actor_id, type)
  values (requester, auth.uid(), 'friend_accepted');
end $$;

create function public.get_or_create_direct_conversation(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  key text := least(me, other)::text || ':' || greatest(me, other)::text;
  result uuid;
begin
  if me is null or me = other then
    raise exception 'not_allowed';
  end if;
  -- L'historique reste lisible même après retrait du contact.
  select id into result from public.conversations where direct_key = key;
  if result is not null then
    return result;
  end if;
  if not public.is_friend(other) or public.is_blocked_with(other) then
    raise exception 'not_allowed';
  end if;
  insert into public.conversations (type, direct_key) values ('direct', key)
  on conflict (direct_key) do update set direct_key = excluded.direct_key
  returning id into result;
  insert into public.conversation_members (conversation_id, user_id)
  values (result, me), (result, other)
  on conflict do nothing;
  return result;
end $$;

create function public.mark_conversation_read(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members m
  set last_read_at = now(),
      shared_read_at = case when p.read_receipts then now() else m.shared_read_at end
  from public.profiles p
  where p.id = m.user_id and m.user_id = auth.uid() and m.conversation_id = conversation;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and conversation_id = conversation and read_at is null;
end $$;

create function public.list_conversations()
returns table (
  id uuid, other_id uuid, username text, display_name text, avatar_path text,
  last_content text, last_at timestamptz, last_deleted boolean, last_has_attachment boolean,
  unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, p.id, p.username, p.display_name, p.avatar_path,
         last.content, coalesce(last.created_at, c.created_at),
         last.deleted_at is not null, last.attachment_path is not null,
         (select count(*) from public.messages u
          where u.conversation_id = c.id and u.sender_id <> auth.uid()
            and u.deleted_at is null and u.created_at > me.last_read_at)
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id and c.type = 'direct'
  join public.conversation_members o on o.conversation_id = c.id and o.user_id <> me.user_id
  join public.profiles p on p.id = o.user_id
  left join lateral (
    select * from public.messages m where m.conversation_id = c.id
    order by m.created_at desc limit 1) last on true
  where me.user_id = auth.uid() and not public.is_blocked_with(p.id)
  order by coalesce(last.created_at, c.created_at) desc
  limit 100;
$$;
