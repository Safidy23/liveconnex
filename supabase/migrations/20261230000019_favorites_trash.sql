-- Favoris (publications et messages) et corbeille (30 jours).

-- ---------------------------------------------------------------- Favoris
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  post_id uuid references public.posts (id) on delete cascade,
  message_id uuid references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_one_target check (num_nonnulls(post_id, message_id) = 1),
  unique (user_id, post_id),
  unique (user_id, message_id)
);
alter table public.favorites enable row level security;
revoke all on public.favorites from anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (post_id, message_id) on public.favorites to authenticated;
create policy favorites_select on public.favorites for select to authenticated using (user_id = auth.uid());
create policy favorites_delete on public.favorites for delete to authenticated using (user_id = auth.uid());
-- On ne met en favori que ce que l'on peut voir.
create policy favorites_insert on public.favorites for insert to authenticated with check (
  user_id = auth.uid()
  and (post_id is null or public.can_see_post(post_id))
  and (message_id is null or exists (select 1 from public.messages m where m.id = message_id)));

-- ---------------------------------------------------------------- Corbeille : publications
alter table public.posts add column deleted_at timestamptz;

drop policy posts_select on public.posts;
create policy posts_select on public.posts for select to authenticated using (
  deleted_at is null and (author_id = auth.uid()
    or (not public.is_blocked_with(author_id) and (visibility = 'public' or public.is_friend(author_id)))));

create or replace function public.can_see_post(post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = post and p.deleted_at is null and (p.author_id = auth.uid()
      or (not public.is_blocked_with(p.author_id)
          and (p.visibility = 'public' or public.is_friend(p.author_id)))));
$$;

create function public.trash_post(post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts p set deleted_at = now()
  where p.id = trash_post.post and p.author_id = auth.uid() and p.deleted_at is null;
  if not found then raise exception 'not_allowed'; end if;
end $$;

create function public.restore_post(post uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts p set deleted_at = null
  where p.id = restore_post.post and p.author_id = auth.uid() and p.deleted_at > now() - interval '30 days';
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- Renvoie le chemin de la photo, à supprimer ensuite du stockage.
create function public.purge_post(post uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare image text;
begin
  delete from public.posts p
  where p.id = purge_post.post and p.author_id = auth.uid() and p.deleted_at is not null
  returning p.image_path into image;
  if not found then raise exception 'not_allowed'; end if;
  return image;
end $$;

create function public.purge_expired_posts() returns setof text
language sql security definer set search_path = '' as $$
  with gone as (
    delete from public.posts p
    where p.author_id = auth.uid() and p.deleted_at <= now() - interval '30 days'
    returning p.image_path)
  select image_path from gone where image_path is not null;
$$;

create function public.my_trashed_posts()
returns table (id uuid, content text, image_path text, deleted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.content, p.image_path, p.deleted_at from public.posts p
  where p.author_id = auth.uid() and p.deleted_at > now() - interval '30 days'
  order by p.deleted_at desc;
$$;

-- ---------------------------------------------------------------- Corbeille : discussions
-- purged_at : l'historique antérieur ne peut plus être restauré.
alter table public.conversation_members add column purged_at timestamptz;

create function public.my_trashed_conversations()
returns table (conversation_id uuid, title text, deleted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id,
         coalesce(c.name, (select p.display_name from public.conversation_members o
                           join public.profiles p on p.id = o.user_id
                           where o.conversation_id = c.id and o.user_id <> me.user_id limit 1)),
         me.cleared_at
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  where me.user_id = auth.uid() and me.cleared_at > now() - interval '30 days'
    and (me.purged_at is null or me.purged_at < me.cleared_at)
  order by me.cleared_at desc;
$$;

create function public.restore_conversation(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members m set cleared_at = m.purged_at
  where m.conversation_id = restore_conversation.conversation and m.user_id = auth.uid()
    and m.cleared_at > now() - interval '30 days' and m.cleared_at is distinct from m.purged_at;
  if not found then raise exception 'not_allowed'; end if;
end $$;

create function public.purge_conversation(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members m set purged_at = m.cleared_at
  where m.conversation_id = purge_conversation.conversation and m.user_id = auth.uid() and m.cleared_at is not null;
  if not found then raise exception 'not_allowed'; end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['trash_post(uuid)', 'restore_post(uuid)', 'purge_post(uuid)', 'purge_expired_posts()',
    'my_trashed_posts()', 'my_trashed_conversations()', 'restore_conversation(uuid)', 'purge_conversation(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
