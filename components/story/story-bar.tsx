"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLive } from "@/hooks/use-live";
import { Card, cn, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";
import { StoryComposer } from "./story-composer";
import { StoryViewer } from "./story-viewer";
import type { Story, StoryGroup } from "./types";
import { useT } from "@/lib/i18n/client";

async function fetchStories(userId: string) {
  const supabase = createClient();
  const now = new Date().toISOString();
  const run = (columns: string) => supabase.from("stories").select(columns).gt("expires_at", now).order("created_at").limit(200);
  const base = "*, author:profiles!stories_author_id_fkey(id, username, display_name, avatar_path)";
  const [stories, views] = await Promise.all([
    // PGRST200 : identifications pas encore activées.
    run(`${base}, story_tags(user:profiles(id, username, display_name, avatar_path))`).then((r) => (r.error?.code === "PGRST200" ? run(base) : r)),
    supabase.from("story_views").select("story_id").eq("viewer_id", userId),
  ]);
  if (stories.error) return { error: stories.error.code };

  // Ménage : mes stories expirées et leurs photos sont effacées à ma visite.
  const expired = await supabase.from("stories").delete().eq("author_id", userId).lte("expires_at", now).select("image_path");
  const old = (expired.data ?? []).flatMap((s) => (s.image_path ? [s.image_path as string] : []));
  if (old.length) await supabase.storage.from("story-media").remove(old);

  const rows = stories.data as unknown as Story[];
  const paths = rows.flatMap((s) => (s.image_path ? [s.image_path] : []));
  const signed = paths.length ? (await supabase.storage.from("story-media").createSignedUrls(paths, 3600)).data : [];
  const images = Object.fromEntries((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl]] : [])));
  return { stories: rows, images, seen: new Set((views.data ?? []).map((v) => v.story_id as string)) };
}

export function StoryBar({ me }: { me: ProfileSummary }) {
  const t = useT();
  const [data, setData] = useState<{ stories: Story[]; images: Record<string, string>; seen: Set<string> } | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "unavailable">("loading");
  const [composing, setComposing] = useState(false);
  // Liste figée à l'ouverture, pour que l'ordre ne change pas pendant la lecture.
  const [viewing, setViewing] = useState<{ groups: StoryGroup[]; start: number } | null>(null);

  const load = useCallback(() => {
    void fetchStories(me.id).then((result) => {
      // PGRST205 : la migration des stories n'est pas encore appliquée.
      if (!result.stories) return setStatus(result.error === "PGRST205" ? "unavailable" : "error");
      setData((old) => ({ ...result, images: { ...result.images, ...old?.images } }));
      setStatus("ready");
    });
  }, [me.id]);
  useEffect(() => {
    load();
  }, [load]);
  useLive(["stories"], load);

  if (status === "unavailable") return <Notice>{t("Les stories seront bientôt disponibles.")}</Notice>;

  const byAuthor = new Map<string, StoryGroup>();
  for (const story of data?.stories ?? []) {
    if (!story.author) continue;
    const group = byAuthor.get(story.author_id) ?? { author: story.author, stories: [], unseen: false };
    group.stories.push(story);
    if (story.author_id !== me.id && !data!.seen.has(story.id)) group.unseen = true;
    byAuthor.set(story.author_id, group);
  }
  const mine = byAuthor.get(me.id);
  const others = [...byAuthor.values()].filter((g) => g.author.id !== me.id).sort((a, b) => Number(b.unseen) - Number(a.unseen));
  const open = (group: StoryGroup) => {
    const groups = mine ? [mine, ...others] : others;
    setViewing({ groups, start: groups.indexOf(group) });
  };
  const ring = (unseen: boolean) => cn("block rounded-full p-[3px]", unseen ? "bg-gradient-to-br from-brand to-accent" : "bg-line");

  /** Nombre de stories actives, affiché sur le rond. */
  const badge = (count: number) => (
    <span className="pointer-events-none absolute -top-0.5 right-0 grid h-6 min-w-6 place-items-center rounded-full border-2 border-surface bg-brand px-1 text-xs font-bold text-on-brand">
      <span aria-hidden>{count}</span>
      <span className="sr-only">{t("Nombre de stories : {count}", { count })}</span>
    </span>
  );

  return (
    <section aria-label={t("Stories")}>
      <Card className="p-0!">
        <ul className="flex gap-4 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
          <li className="relative w-[72px] shrink-0 text-center">
            <button type="button" aria-label={mine ? t("Voir votre story") : t("Ajouter une story")} onClick={() => (mine ? open(mine) : setComposing(true))} className="active:scale-95">
              <span className={ring(!!mine)}><span className="block rounded-full border-2 border-surface"><Avatar name={me.display_name} path={me.avatar_path} size={60} /></span></span>
            </button>
            {mine && badge(mine.stories.length)}
            <button type="button" aria-label={t("Nouvelle story")} onClick={() => setComposing(true)} className="absolute top-11 right-0 grid size-7 place-items-center rounded-full border-2 border-surface bg-brand text-on-brand">
              <Plus size={16} aria-hidden />
            </button>
            <span className="mt-1 block truncate text-xs">{t("Votre story")}</span>
          </li>
          {others.map((group) => (
            <li key={group.author.id} className="relative w-[72px] shrink-0 text-center">
              {badge(group.stories.length)}
              <button type="button" aria-label={t(group.unseen ? "Story de {name} (nouvelle)" : "Story de {name}", { name: group.author.display_name })} onClick={() => open(group)} className="w-full active:scale-95">
                <span className={cn(ring(group.unseen), "mx-auto w-fit")}><span className="block rounded-full border-2 border-surface"><Avatar name={group.author.display_name} path={group.author.avatar_path} size={60} /></span></span>
                <span className="mt-1 block truncate text-xs">{group.author.display_name.split(" ")[0]}</span>
              </button>
            </li>
          ))}
          {status === "loading" && <li role="status" className="size-[70px] shrink-0 animate-pulse rounded-full bg-muted"><span className="sr-only">{t("Chargement…")}</span></li>}
          {status === "error" && <li className="self-center text-sm text-danger">{t("Stories indisponibles.")}{" "}<button type="button" className="underline" onClick={load}>{t("Réessayer")}</button></li>}
        </ul>
      </Card>
      {composing && <StoryComposer userId={me.id} onClose={() => setComposing(false)} onPublished={load} />}
      {viewing && (
        <StoryViewer groups={viewing.groups} start={viewing.start} userId={me.id} images={data?.images ?? {}}
          onSeen={(id) => setData((d) => (d && !d.seen.has(id) ? { ...d, seen: new Set(d.seen).add(id) } : d))}
          onDeleted={load} onClose={() => setViewing(null)} />
      )}
    </section>
  );
}
