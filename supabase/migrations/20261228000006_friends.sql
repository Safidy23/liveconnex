-- Amis en commun et suggestions. Seuls des profils visibles et un nombre sont renvoyés :
-- la liste des amis d'une autre personne reste privée.

create function public.mutual_friend_counts(ids uuid[])
returns table (id uuid, mutual bigint)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select case when user_low = auth.uid() then user_high else user_low end as friend
    from public.friendships where auth.uid() in (user_low, user_high))
  select t.id, count(*)
  from (select distinct unnest(ids[1:200]) as id) t
  join public.friendships f on t.id in (f.user_low, f.user_high)
  join mine on mine.friend = case when f.user_low = t.id then f.user_high else f.user_low end
  where t.id <> auth.uid() and not public.is_blocked_with(t.id)
  group by t.id;
$$;

create function public.friend_suggestions(max_results integer default 20)
returns table (id uuid, username text, display_name text, avatar_path text, mutual bigint)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select case when user_low = auth.uid() then user_high else user_low end as friend
    from public.friendships where auth.uid() in (user_low, user_high))
  select p.id, p.username, p.display_name, p.avatar_path,
         (select count(*) from public.friendships f
          join mine on mine.friend = case when f.user_low = p.id then f.user_high else f.user_low end
          where p.id in (f.user_low, f.user_high))
  from public.profiles p
  where auth.uid() is not null and p.id <> auth.uid()
    and not public.is_friend(p.id) and not public.is_blocked_with(p.id)
    and not exists (
      select 1 from public.friend_requests r
      where (r.sender_id = auth.uid() and r.receiver_id = p.id)
         or (r.sender_id = p.id and r.receiver_id = auth.uid()))
  order by 5 desc, p.created_at desc
  limit least(greatest(max_results, 1), 50);
$$;

revoke execute on function public.mutual_friend_counts(uuid[]), public.friend_suggestions(integer) from public, anon;
grant execute on function public.mutual_friend_counts(uuid[]), public.friend_suggestions(integer) to authenticated;
