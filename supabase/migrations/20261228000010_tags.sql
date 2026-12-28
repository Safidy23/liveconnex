-- Statut (humeur, activité) et amis identifiés sur les publications et les stories.

alter table public.posts add column feeling text check (char_length(feeling) <= 20);
alter table public.stories add column feeling text check (char_length(feeling) <= 20);
grant insert (feeling) on public.posts to authenticated;
grant insert (feeling) on public.stories to authenticated;

create table public.post_tags (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
create table public.story_tags (
  story_id uuid not null references public.stories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (story_id, user_id)
);

alter table public.post_tags enable row level security;
alter table public.story_tags enable row level security;
revoke all on public.post_tags, public.story_tags from anon, authenticated;
grant select on public.post_tags, public.story_tags to authenticated;
grant insert (post_id, user_id) on public.post_tags to authenticated;
grant insert (story_id, user_id) on public.story_tags to authenticated;

-- Visible si la publication ou la story l'est (leur propre RLS s'applique ici).
create policy post_tags_select on public.post_tags for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
create policy story_tags_select on public.story_tags for select to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id));
-- Seul l'auteur identifie, et uniquement ses contacts.
create policy post_tags_insert on public.post_tags for insert to authenticated
  with check (public.is_friend(user_id)
    and exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));
create policy story_tags_insert on public.story_tags for insert to authenticated
  with check (public.is_friend(user_id)
    and exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid()));

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message', 'friend_request', 'friend_accepted', 'post_tag', 'story_tag'));
alter table public.notifications add column post_id uuid references public.posts (id) on delete cascade;

create function public.after_tag_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'post_tags' then
    if (select count(*) from public.post_tags where post_id = new.post_id) > 20 then
      raise exception 'too_many_tags';
    end if;
    insert into public.notifications (user_id, actor_id, type, post_id)
    values (new.user_id, auth.uid(), 'post_tag', new.post_id);
  else
    if (select count(*) from public.story_tags where story_id = new.story_id) > 20 then
      raise exception 'too_many_tags';
    end if;
    insert into public.notifications (user_id, actor_id, type)
    values (new.user_id, auth.uid(), 'story_tag');
  end if;
  return new;
end $$;
create trigger post_tags_after_insert after insert on public.post_tags
  for each row execute function public.after_tag_insert();
create trigger story_tags_after_insert after insert on public.story_tags
  for each row execute function public.after_tag_insert();
revoke execute on function public.after_tag_insert() from public, anon, authenticated;
