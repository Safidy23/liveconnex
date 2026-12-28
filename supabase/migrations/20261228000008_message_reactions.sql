-- Réactions aux messages (une par personne et par message), réservées aux membres.

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '😮', '😢', '😡', '👍')),
  primary key (message_id, user_id)
);

alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select, delete on public.message_reactions to authenticated;
grant insert (message_id, emoji) on public.message_reactions to authenticated;

-- La sous-requête sur messages applique sa propre RLS : membres de la conversation seulement.
create policy message_reactions_select on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id));
create policy message_reactions_insert on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.messages m
    where m.id = message_id and m.deleted_at is null and public.can_post(m.conversation_id)));
create policy message_reactions_delete on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());
