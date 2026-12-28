-- Appels vocaux et vidéo. La base ne sert qu'à faire sonner et à mettre en relation :
-- le son et l'image passent directement entre les deux appareils (WebRTC).

create table public.calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  callee_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('audio', 'video')),
  offer text not null check (char_length(offer) <= 50000),
  answer text check (char_length(answer) <= 50000),
  status text not null default 'ringing' check (status in ('ringing', 'accepted', 'ended')),
  created_at timestamptz not null default now(),
  check (caller_id <> callee_id)
);
create index calls_callee_idx on public.calls (callee_id, status, created_at);
create index calls_caller_idx on public.calls (caller_id, created_at);

alter table public.calls enable row level security;
revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;
grant insert (id, callee_id, kind, offer) on public.calls to authenticated;
grant update (answer, status) on public.calls to authenticated;

create policy calls_select on public.calls for select to authenticated
  using (auth.uid() in (caller_id, callee_id));
-- Seuls des contacts peuvent s'appeler.
create policy calls_insert on public.calls for insert to authenticated
  with check (caller_id = auth.uid() and public.is_friend(callee_id) and not public.is_blocked_with(callee_id));
create policy calls_update on public.calls for update to authenticated
  using (auth.uid() in (caller_id, callee_id))
  with check (auth.uid() in (caller_id, callee_id));

create function public.before_call_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now();
  -- Les descriptions de connexion contiennent des adresses IP : on ne les garde pas.
  delete from public.calls
  where caller_id = new.caller_id and created_at < now() - interval '1 hour';
  if (select count(*) from public.calls
      where caller_id = new.caller_id and created_at > now() - interval '1 minute') >= 6 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create trigger calls_before_insert before insert on public.calls
  for each row execute function public.before_call_insert();

-- Un appel terminé le reste ; seule la personne appelée peut répondre.
create function public.before_call_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'ended' then
    raise exception 'call_ended';
  end if;
  if new.status <> 'ended' and (auth.uid() <> old.callee_id or old.status <> 'ringing' or new.status <> 'accepted') then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;
create trigger calls_before_update before update on public.calls
  for each row execute function public.before_call_update();

revoke execute on function public.before_call_insert(), public.before_call_update() from public, anon, authenticated;

alter publication supabase_realtime add table public.calls;
