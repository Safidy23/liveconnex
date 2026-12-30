import { Star } from "lucide-react";
import Link from "next/link";
import { FavoriteList, type FavoriteItem } from "@/components/favorites/favorite-list";
import { POST_SELECT, POST_SELECT_TAGS, type Post } from "@/components/feed/types";
import { cn, Notice } from "@/components/ui";
import { Hero } from "@/components/ui/hero";
import { formatDate } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n/server";
import { getProfiles } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { Message } from "@/types/database";

const TABS = [["all", "Tout"], ["posts", "Publications"], ["messages", "Messages"], ["files", "Fichiers"]] as const;

export const generateMetadata = async () => ({ title: (await getT())("Favoris") });

export default async function FavoritesPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const t = await getT();
  const locale = await getLocale();
  const wanted = (await searchParams).tab;
  const tab = TABS.find(([id]) => id === wanted)?.[0] ?? "all";
  const { supabase, profile } = await requireUser();
  const me = { id: profile.id, username: profile.username, display_name: profile.display_name, avatar_path: profile.avatar_path };

  const { data, error } = await supabase.from("favorites").select("post_id, message_id").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as { post_id: string | null; message_id: string | null }[];
  const postIds = rows.flatMap((r) => r.post_id ?? []);
  const messageIds = rows.flatMap((r) => r.message_id ?? []);

  // Les règles d'accès écartent d'elles-mêmes ce qui n'est plus visible.
  const loadPosts = async () => {
    if (!postIds.length) return [];
    let result = await supabase.from("posts").select(POST_SELECT_TAGS).in("id", postIds);
    if (result.error?.code === "PGRST200") result = await supabase.from("posts").select(POST_SELECT).in("id", postIds);
    return (result.data ?? []) as unknown as Post[];
  };
  const [posts, messages] = await Promise.all([
    loadPosts(),
    messageIds.length
      ? supabase.from("messages").select("*").in("id", messageIds).is("deleted_at", null).then((r) => (r.data ?? []) as Message[])
      : Promise.resolve([] as Message[]),
  ]);
  const paths = posts.flatMap((p) => (p.image_path ? [p.image_path] : []));
  const [signed, senders] = await Promise.all([
    paths.length ? supabase.storage.from("post-media").createSignedUrls(paths, 3600).then((r) => r.data ?? []) : Promise.resolve([]),
    getProfiles([...new Set(messages.map((m) => m.sender_id))]),
  ]);
  const images = new Map(signed.map((s) => [s.path, s.signedUrl]));
  const byPost = new Map(posts.map((p) => [p.id, p]));
  const byMessage = new Map(messages.map((m) => [m.id, m]));

  // Ordre des favoris : le dernier ajouté en premier.
  const items = rows.flatMap((r): FavoriteItem[] => {
    const post = r.post_id ? byPost.get(r.post_id) : undefined;
    if (post) return [{ kind: "post", post, image: (post.image_path && images.get(post.image_path)) || undefined }];
    const message = r.message_id ? byMessage.get(r.message_id) : undefined;
    return message ? [{ kind: "message", message, sender: senders.get(message.sender_id) ?? null, date: formatDate(locale, message.created_at, "short") }] : [];
  });
  const shown = items.filter((i) =>
    tab === "all" || (tab === "posts" ? i.kind === "post" : i.kind === "message" && (tab === "files" ? !!i.message.attachment_path : !i.message.attachment_path)));

  return (
    <>
      <Hero icon={<Star size={28} fill="currentColor" aria-hidden />} title={t("Favoris")} detail={t("{count} élément(s) enregistré(s), visibles par vous seulement", { count: items.length })} gradient="from-[#d97706] to-[#cf3a0e]" />
      {error && <Notice>{t("Les favoris ne sont pas encore activés.")}</Notice>}
      <nav aria-label={t("Filtrer par type")} className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {TABS.map(([id, label]) => (
          <Link key={id} href={`/favorites?tab=${id}`} aria-current={id === tab ? "page" : undefined} className={cn("flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold", id === tab ? "bg-brand text-on-brand" : "border border-line bg-surface")}>
            {t(label)}
          </Link>
        ))}
      </nav>
      <FavoriteList items={shown} me={me} />
    </>
  );
}
