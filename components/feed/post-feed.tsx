"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLive } from "@/hooks/use-live";
import { Button, Empty, Notice } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { Composer } from "./composer";
import { PostCard } from "./post-card";
import { POST_SELECT, POST_SELECT_TAGS, type Post } from "./types";
import type { ProfileSummary } from "@/types/database";
import { useT } from "@/lib/i18n/client";

const PAGE = 10;

async function fetchPosts(before?: string, limit = PAGE) {
  const supabase = createClient();
  const run = (columns: string) => {
    const query = supabase.from("posts").select(columns).order("created_at", { ascending: false }).limit(limit);
    return before ? query.lt("created_at", before) : query;
  };
  let { data, error } = await run(POST_SELECT_TAGS);
  if (error?.code === "PGRST200") ({ data, error } = await run(POST_SELECT));
  if (error) return { error: error.code };
  const posts = data as unknown as Post[];
  const paths = posts.flatMap((p) => (p.image_path ? [p.image_path] : []));
  const signed = paths.length ? (await supabase.storage.from("post-media").createSignedUrls(paths, 3600)).data : [];
  const images = Object.fromEntries((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])));
  return { posts, images };
}

export function PostFeed({ me }: { me: ProfileSummary }) {
  const t = useT();
  const [posts, setPosts] = useState<Post[]>([]);
  const [images, setImages] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "unavailable">("loading");
  const [more, setMore] = useState(false);

  const apply = useCallback((result: Awaited<ReturnType<typeof fetchPosts>>, append: boolean) => {
    // PGRST205 : la migration des publications n'est pas encore appliquée.
    if (!result.posts) return setStatus(result.error === "PGRST205" ? "unavailable" : "error");
    setPosts((list) => (append ? [...list, ...result.posts] : result.posts));
    // L'adresse signée déjà affichée est conservée : l'image ne clignote pas.
    setImages((map) => ({ ...result.images, ...map }));
    setMore(result.posts.length >= PAGE);
    setStatus("ready");
  }, []);

  const shown = useRef(0);
  useEffect(() => {
    shown.current = posts.length;
  }, [posts]);
  const reload = useCallback(() => void fetchPosts(undefined, Math.max(PAGE, shown.current)).then((r) => apply(r, false)), [apply]);
  useLive(["posts", "post_reactions", "post_comments"], reload);
  useEffect(() => {
    reload();
  }, [reload]);

  if (status === "unavailable") return <Notice>{t("Les publications seront bientôt disponibles.")}</Notice>;

  return (
    <section className="space-y-3" aria-label={t("Fil d’actualité")}>
      <h2 className="font-bold">{t("Fil d’actualité")}</h2>
      <Composer me={me} onPublished={reload} />
      {status === "loading" && <div role="status" className="h-32 animate-pulse rounded-2xl bg-muted"><span className="sr-only">{t("Chargement…")}</span></div>}
      {status === "error" && (
        <div className="space-y-2">
          <Notice kind="error">{t("Impossible de charger les publications.")}</Notice>
          <Button variant="secondary" onClick={reload}>{t("Réessayer")}</Button>
        </div>
      )}
      {status === "ready" && !posts.length && <Empty title={t("Aucune publication")}>{t("Soyez la première personne à partager quelque chose.")}</Empty>}
      {posts.map((post) => (
        <PostCard key={post.id} post={post} me={me} image={post.image_path ? images[post.image_path] : undefined}
          onDeleted={() => setPosts((list) => list.filter((p) => p.id !== post.id))} />
      ))}
      {more && (
        <div className="text-center">
          <Button variant="secondary" onClick={() => void fetchPosts(posts.at(-1)?.created_at).then((r) => apply(r, true))}>{t("Voir plus")}</Button>
        </div>
      )}
    </section>
  );
}
