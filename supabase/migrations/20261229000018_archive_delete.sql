-- Archiver ou supprimer une discussion, pour soi seulement.
-- Ces deux colonnes ne sont pas accordées en lecture : les autres membres ne les voient pas.

alter table public.conversation_members
  add column archived_at timestamptz,
  add column cleared_at timestamptz;

create function public.cleared_since(conversation uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.cleared_at from public.conversation_members m
    where m.conversation_id = cleared_since.conversation and m.user_id = auth.uid()), '-infinity'::timestamptz);
$$;
revoke execute on function public.cleared_since(uuid) from public, anon;
grant execute on function public.cleared_since(uuid) to authenticated;

-- L'historique supprimé ne me revient plus, les autres gardent le leur.
drop policy messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (public.is_member(conversation_id) and created_at > public.cleared_since(conversation_id));

create function public.set_conversation_archived(conversation uuid, archived boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members m
  set archived_at = case when set_conversation_archived.archived then now() end,
      last_read_at = case when set_conversation_archived.archived then now() else m.last_read_at end
  where m.conversation_id = set_conversation_archived.conversation and m.user_id = auth.uid();
  if not found then raise exception 'not_allowed'; end if;
  if set_conversation_archived.archived then
    update public.notifications n set read_at = now()
    where n.user_id = auth.uid() and n.conversation_id = set_conversation_archived.conversation and n.read_at is null;
  end if;
end $$;
revoke execute on function public.set_conversation_archived(uuid, boolean) from public, anon;
grant execute on function public.set_conversation_archived(uuid, boolean) to authenticated;

create function public.clear_conversation(conversation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members m
  set cleared_at = now(), archived_at = null, last_read_at = now()
  where m.conversation_id = clear_conversation.conversation and m.user_id = auth.uid();
  if not found then raise exception 'not_allowed'; end if;
  update public.notifications n set read_at = now()
  where n.user_id = auth.uid() and n.conversation_id = clear_conversation.conversation and n.read_at is null;
end $$;
revoke execute on function public.clear_conversation(uuid) from public, anon;
grant execute on function public.clear_conversation(uuid) to authenticated;

-- Un nouveau message fait réapparaître une discussion archivée ou supprimée.
create function public.my_conversation_states()
returns table (conversation_id uuid, archived boolean, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select s.conversation_id,
         s.archived_at is not null and s.archived_at >= s.last_at,
         s.cleared_at is not null and s.cleared_at >= s.last_at
  from (
    select m.conversation_id, m.archived_at, m.cleared_at,
           coalesce((select max(g.created_at) from public.messages g where g.conversation_id = m.conversation_id), '-infinity'::timestamptz) as last_at
    from public.conversation_members m
    where m.user_id = auth.uid() and (m.archived_at is not null or m.cleared_at is not null)
  ) s;
$$;
revoke execute on function public.my_conversation_states() from public, anon;
grant execute on function public.my_conversation_states() to authenticated;
