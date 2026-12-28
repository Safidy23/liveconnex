-- Publie en temps réel les tables affichées à l'écran (la RLS s'applique aux abonnés).
-- Les amitiés ne sont pas publiées : leurs suppressions révéleraient les deux identifiants.
do $$
declare
  name text;
begin
  foreach name in array array['posts', 'post_reactions', 'post_comments', 'stories', 'friend_requests'] loop
    if to_regclass('public.' || name) is not null and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = name) then
      execute format('alter publication supabase_realtime add table public.%I', name);
    end if;
  end loop;
end $$;
