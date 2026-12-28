-- Mentions (@pseudo, « @à la une » = tous mes contacts) et réponses aux commentaires.

alter table public.post_comments
  add column parent_id uuid references public.post_comments (id) on delete cascade;
grant insert (parent_id) on public.post_comments to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message', 'friend_request', 'friend_accepted', 'post_tag', 'story_tag', 'mention', 'comment_reply'));

-- Une réponse reste dans le même fil, sur un seul niveau.
create function public.before_comment_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  parent public.post_comments;
begin
  if new.parent_id is not null then
    select * into parent from public.post_comments c where c.id = new.parent_id;
    if parent.id is null or parent.post_id <> new.post_id then raise exception 'not_allowed'; end if;
    new.parent_id := coalesce(parent.parent_id, parent.id);
  end if;
  return new;
end $$;
create trigger post_comments_reply before insert on public.post_comments
  for each row execute function public.before_comment_reply();

-- Prévient les personnes mentionnées par l'utilisateur courant, seulement si elles
-- peuvent voir le contenu. « previous » évite de prévenir deux fois après une modification.
create function public.notify_mentions(
  content text, previous text, post uuid, owner uuid, visibility text, skip uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  names constant text := '(?:^|[^[:alnum:]_.@])@([a-z0-9_]{3,30})';
  everyone constant text := '(^|\s)@[aàÀ] la une';
begin
  insert into public.notifications (user_id, actor_id, type, post_id)
  select p.id, auth.uid(), 'mention', post
  from public.profiles p
  where p.id <> auth.uid()
    and p.id is distinct from skip
    and (
      (content ~* everyone and previous !~* everyone and public.is_friend(p.id))
      or (p.username in (select lower(m[1]) from regexp_matches(content, names, 'gi') m)
          and p.username not in (select lower(m[1]) from regexp_matches(previous, names, 'gi') m)
          and (public.is_friend(p.id) or p.id = owner)))
    and not public.is_blocked_with(p.id)
    and (p.id = owner or visibility = 'public' or exists (
      select 1 from public.friendships f
      where f.user_low = least(p.id, owner) and f.user_high = greatest(p.id, owner)))
    and not exists (
      select 1 from public.user_blocks b
      where (b.blocker_id = p.id and b.blocked_id = owner) or (b.blocker_id = owner and b.blocked_id = p.id))
    and not exists (
      select 1 from public.notifications n
      where n.user_id = p.id and n.actor_id = auth.uid() and n.type = 'mention'
        and n.post_id is not distinct from post and n.read_at is null);
end $$;

create function public.after_post_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_mentions(new.content, case when tg_op = 'UPDATE' then old.content else '' end,
    new.id, new.author_id, new.visibility);
  return new;
end $$;
create trigger posts_mentions after insert or update of content on public.posts
  for each row execute function public.after_post_mentions();

create function public.after_story_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_mentions(new.content, '', null, new.author_id, 'friends');
  return new;
end $$;
create trigger stories_mentions after insert on public.stories
  for each row execute function public.after_story_mentions();

create function public.after_comment_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  post public.posts;
  replied uuid;
begin
  select * into post from public.posts p where p.id = new.post_id;
  if new.parent_id is not null then
    select c.author_id into replied from public.post_comments c where c.id = new.parent_id;
    if replied <> auth.uid() and not public.is_blocked_with(replied) then
      insert into public.notifications (user_id, actor_id, type, post_id)
      values (replied, auth.uid(), 'comment_reply', new.post_id);
    else
      replied := null;
    end if;
  end if;
  perform public.notify_mentions(new.content, '', post.id, post.author_id, post.visibility, replied);
  return new;
end $$;
create trigger post_comments_mentions after insert on public.post_comments
  for each row execute function public.after_comment_mentions();

revoke execute on function public.before_comment_reply(), public.notify_mentions(text, text, uuid, uuid, text, uuid),
  public.after_post_mentions(), public.after_story_mentions(), public.after_comment_mentions()
  from public, anon, authenticated;
