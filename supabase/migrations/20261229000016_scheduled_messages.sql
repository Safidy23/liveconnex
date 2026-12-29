-- Messages programmés : envoyés par la base à l'heure choisie, même application fermée.

create table public.scheduled_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 4000),
  send_at timestamptz not null,
  failed boolean not null default false,
  created_at timestamptz not null default now()
);
create index scheduled_messages_due_idx on public.scheduled_messages (send_at) where not failed;

alter table public.scheduled_messages enable row level security;
revoke all on public.scheduled_messages from anon, authenticated;
grant select, delete on public.scheduled_messages to authenticated;
grant insert (conversation_id, content, send_at) on public.scheduled_messages to authenticated;

-- Chacun ne voit et n'annule que ses propres messages en attente.
create policy scheduled_select on public.scheduled_messages for select to authenticated
  using (sender_id = auth.uid());
create policy scheduled_insert on public.scheduled_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.can_post(conversation_id));
create policy scheduled_delete on public.scheduled_messages for delete to authenticated
  using (sender_id = auth.uid());

create function public.before_scheduled_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.send_at <= now() or new.send_at > now() + interval '1 year' then raise exception 'invalid_date'; end if;
  if (select count(*) from public.scheduled_messages s where s.sender_id = new.sender_id) >= 20 then
    raise exception 'too_many';
  end if;
  return new;
end $$;
create trigger scheduled_messages_before_insert before insert on public.scheduled_messages
  for each row execute function public.before_scheduled_insert();

-- Envoie les messages arrivés à échéance. Les droits sont revérifiés au nom de l'auteur
-- (contact retiré, blocage, groupe fermé…) : sinon le message est marqué non envoyé.
create function public.deliver_due_messages(only_sender uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  item public.scheduled_messages;
  caller text := coalesce(current_setting('request.jwt.claim.sub', true), '');
  sent integer := 0;
begin
  for item in
    select * from public.scheduled_messages s
    where s.send_at <= now() and not s.failed and (only_sender is null or s.sender_id = only_sender)
    order by s.send_at limit 200
    for update skip locked
  loop
    perform set_config('request.jwt.claim.sub', item.sender_id::text, true);
    begin
      if not public.can_post(item.conversation_id) then raise exception 'not_allowed'; end if;
      insert into public.messages (id, conversation_id, sender_id, content)
      values (item.id, item.conversation_id, item.sender_id, item.content);
      delete from public.scheduled_messages where id = item.id;
      sent := sent + 1;
    exception when others then
      -- Limite anti-spam : on réessaiera à la minute suivante.
      if sqlerrm <> 'rate_limited' then
        update public.scheduled_messages set failed = true where id = item.id;
      end if;
    end;
  end loop;
  perform set_config('request.jwt.claim.sub', caller, true);
  return sent;
end $$;

-- Secours quand la discussion est ouverte : uniquement mes propres messages.
create function public.deliver_my_scheduled() returns integer
language sql security definer set search_path = '' as $$
  select case when auth.uid() is null then 0 else public.deliver_due_messages(auth.uid()) end;
$$;

revoke execute on function public.before_scheduled_insert(), public.deliver_due_messages(uuid), public.deliver_my_scheduled()
  from public, anon, authenticated;
grant execute on function public.deliver_my_scheduled() to authenticated;

-- Tâche chaque minute (pg_cron est fourni par Supabase).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $cron$select cron.schedule('liveconnex-scheduled-messages', '* * * * *', 'select public.deliver_due_messages()')$cron$;
  end if;
end $$;
