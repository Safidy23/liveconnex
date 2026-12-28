-- LIVE CONNEX : fil d'actualité (publications, réactions, commentaires).
-- Aucune instruction destructive.

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null default '' check (char_length(content) <= 2000),
  image_path text,
  visibility text not null default 'friends' check (visibility in ('friends', 'public')),
  created_at timestamptz not null default now(),
  constraint posts_not_empty check (char_length(btrim(content)) > 0 or image_path is not null),
  constraint posts_image_path check (image_path is null or image_path like author_id::text || '/%')
);
create index posts_created_idx on public.posts (created_at desc);
create index posts_author_idx on public.posts (author_id, created_at desc);

create table public.post_reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '👍', '😂', '😮', '😢')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index post_comments_post_idx on public.post_comments (post_id, created_at);

create function public.can_see_post(post uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p
    where p.id = post and (p.author_id = auth.uid()
      or (not public.is_blocked_with(p.author_id)
          and (p.visibility = 'public' or public.is_friend(p.author_id)))));
$$;

-- Anti-spam.
create function public.limit_posts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  if (select count(*) from public.posts
      where author_id = new.author_id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create trigger posts_limit before insert on public.posts
  for each row execute function public.limit_posts();

create function public.limit_comments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  if (select count(*) from public.post_comments
      where author_id = new.author_id and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create trigger post_comments_limit before insert on public.post_comments
  for each row execute function public.limit_comments();

alter table public.posts enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments enable row level security;

revoke all on public.posts, public.post_reactions, public.post_comments from anon, authenticated;
grant select, delete on public.posts to authenticated;
grant insert (content, image_path, visibility) on public.posts to authenticated;
grant update (content, visibility) on public.posts to authenticated;
grant select, delete on public.post_reactions to authenticated;
grant insert (post_id, emoji) on public.post_reactions to authenticated;
grant update (emoji) on public.post_reactions to authenticated;
grant select, delete on public.post_comments to authenticated;
grant insert (post_id, content) on public.post_comments to authenticated;

revoke execute on function public.can_see_post(uuid), public.limit_posts(), public.limit_comments()
  from public, anon;
grant execute on function public.can_see_post(uuid) to authenticated;

create policy posts_select on public.posts for select to authenticated using (
  author_id = auth.uid()
  or (not public.is_blocked_with(author_id) and (visibility = 'public' or public.is_friend(author_id))));
create policy posts_insert on public.posts for insert to authenticated
  with check (author_id = auth.uid());
create policy posts_update on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy posts_delete on public.posts for delete to authenticated
  using (author_id = auth.uid());

create policy reactions_select on public.post_reactions for select to authenticated
  using (public.can_see_post(post_id) and not public.is_blocked_with(user_id));
create policy reactions_insert on public.post_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_see_post(post_id));
create policy reactions_update on public.post_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.can_see_post(post_id));
create policy reactions_delete on public.post_reactions for delete to authenticated
  using (user_id = auth.uid());

create policy comments_select on public.post_comments for select to authenticated
  using (public.can_see_post(post_id) and not public.is_blocked_with(author_id));
create policy comments_insert on public.post_comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_see_post(post_id));
-- Suppression : par l'auteur du commentaire ou celui de la publication.
create policy comments_delete on public.post_comments for delete to authenticated
  using (author_id = auth.uid() or exists (
    select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Chemin : <user_id>/<fichier>. La lecture suit la visibilité de la publication.
create policy liveconnex_posts_media_select on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.posts p where p.image_path = objects.name)));
create policy liveconnex_posts_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy liveconnex_posts_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = auth.uid()::text);
