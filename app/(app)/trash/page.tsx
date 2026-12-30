import { Trash2 } from "lucide-react";
import { TrashList, type TrashItem } from "@/components/trash/trash-list";
import { Notice } from "@/components/ui";
import { Hero } from "@/components/ui/hero";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";

export const generateMetadata = async () => ({ title: (await getT())("Corbeille") });

const daysLeft = (deletedAt: string) => Math.max(1, Math.ceil(30 - (Date.now() - Date.parse(deletedAt)) / 86_400_000));

export default async function TrashPage() {
  const t = await getT();
  const { supabase } = await requireUser();
  // Publications restées plus de 30 jours : effacées à l'ouverture de la page.
  const expired = await supabase.rpc("purge_expired_posts");
  const paths = (expired.data ?? []) as string[];
  if (paths.length) await supabase.storage.from("post-media").remove(paths);

  const [posts, chats] = await Promise.all([supabase.rpc("my_trashed_posts"), supabase.rpc("my_trashed_conversations")]);
  const error = posts.error ?? chats.error;
  const rows = (posts.data ?? []) as { id: string; content: string; image_path: string | null; deleted_at: string }[];
  const images = rows.flatMap((p) => p.image_path ?? []);
  const signed = images.length ? (await supabase.storage.from("post-media").createSignedUrls(images, 3600)).data ?? [] : [];
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]));

  const items: TrashItem[] = [
    ...rows.map((p) => ({ kind: "post" as const, id: p.id, title: p.content, image: (p.image_path && urls.get(p.image_path)) || undefined, at: p.deleted_at })),
    ...((chats.data ?? []) as { conversation_id: string; title: string | null; deleted_at: string }[]).map((c) => ({ kind: "chat" as const, id: c.conversation_id, title: c.title ?? "", image: undefined, at: c.deleted_at })),
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map(({ at, ...item }) => ({ ...item, daysLeft: daysLeft(at) }));

  return (
    <>
      <Hero icon={<Trash2 size={28} aria-hidden />} title={t("Corbeille")} detail={t("Restaurez pendant 30 jours ce que vous avez supprimé")} gradient="from-[#7f1d1d] to-[#cf3a0e]" />
      {error ? <Notice>{t("La corbeille n’est pas encore activée.")}</Notice> : <TrashList initial={items} />}
    </>
  );
}
