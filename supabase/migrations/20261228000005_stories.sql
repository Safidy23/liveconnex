-- LIVE CONNEX : stories (24 h, visibles par les contacts). Aucune instruction destructive.

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null default '' check (char_length(content) <= 200),
  image_path text,
  background smallint not null default 0 check (background between 0 and 4),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  constraint stories_not_empty check (char_length(btrim(content)) > 0 or image_path is not null),
  constraint stories_image_path check (image_path is null or image_path like author_id::text || '/%')
);
create index stories_expires_idx on public.stories (expires_at);
create index stories_author_idx on public.stories (author_id, created_at);

create table public.story_views (
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

create function public.can_see_story(story uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.stories s
    where s.id = story and (s.author_id = auth.uid()
      or (s.expires_at > now() and public.is_friend(s.author_id)
          and not public.is_blocked_with(s.author_id))));
$$;

create function public.before_story_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  new.expires_at := now() + interval '24 hours';
  if (select count(*) from public.stories
      where author_id = new.author_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create trigger stories_before_insert before insert on public.stories
  for each row execute function public.before_story_insert();

alter table public.stories enable row level security;
alter table public.story_views enable row level security;

revoke all on public.stories, public.story_views from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant insert (content, image_path, background) on public.stories to authenticated;
grant select on public.story_views to authenticated;
grant insert (story_id) on public.story_views to authenticated;

revoke execute on function public.can_see_story(uuid), public.before_story_insert() from public, anon;
grant execute on function public.can_see_story(uuid) to authenticated;

create policy stories_select on public.stories for select to authenticated using (
  author_id = auth.uid()
  or (expires_at > now() and public.is_friend(author_id) and not public.is_blocked_with(author_id)));
create policy stories_insert on public.stories for insert to authenticated
  with check (author_id = auth.uid());
create policy stories_delete on public.stories for delete to authenticated
  using (author_id = auth.uid());

-- L'auteur ne voit que les personnes qui ont les accusés de lecture activés.
create policy story_views_select on public.story_views for select to authenticated using (
  viewer_id = auth.uid() or (
    exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid())
    and exists (select 1 from public.profiles p where p.id = viewer_id and p.read_receipts)));
create policy story_views_insert on public.story_views for insert to authenticated
  with check (viewer_id = auth.uid() and public.can_see_story(story_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-media', 'story-media', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy liveconnex_stories_media_select on storage.objects for select to authenticated
  using (bucket_id = 'story-media' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.stories s where s.image_path = objects.name)));
create policy liveconnex_stories_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'story-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy liveconnex_stories_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'story-media' and (storage.foldername(name))[1] = auth.uid()::text);
