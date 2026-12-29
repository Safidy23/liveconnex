-- Thème d'une discussion (couleur et photo de fond), partagé par ses membres.

alter table public.conversations
  add column theme text check (theme in ('ocean', 'foret', 'violet', 'rose', 'nuit', 'soleil')),
  add column wallpaper_path text check (wallpaper_path is null or wallpaper_path like id::text || '/%');

create function public.set_chat_theme(conversation uuid, theme text, wallpaper text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_react(conversation) then raise exception 'not_allowed'; end if;
  update public.conversations c
  set theme = set_chat_theme.theme, wallpaper_path = set_chat_theme.wallpaper
  where c.id = conversation;
end $$;
revoke execute on function public.set_chat_theme(uuid, text, text) from public, anon;
grant execute on function public.set_chat_theme(uuid, text, text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-themes', 'chat-themes', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Chemin : <id de la discussion>/<fichier>.
create policy liveconnex_chat_themes_select on storage.objects for select to authenticated
  using (bucket_id = 'chat-themes' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]));
create policy liveconnex_chat_themes_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-themes' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]
      and public.can_react(m.conversation_id)));
create policy liveconnex_chat_themes_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-themes' and exists (
    select 1 from public.conversation_members m
    where m.user_id = auth.uid() and m.conversation_id::text = (storage.foldername(name))[1]
      and public.can_react(m.conversation_id)));
