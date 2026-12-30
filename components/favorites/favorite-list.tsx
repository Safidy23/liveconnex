"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Attachment } from "@/components/chat/attachment";
import { PostCard } from "@/components/feed/post-card";
import type { Post } from "@/components/feed/types";
import { Card, Empty, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useFavorites } from "@/lib/favorites-client";
import { useT } from "@/lib/i18n/client";
import type { Message, ProfileSummary } from "@/types/database";
import { StarButton } from "./star-button";

export type FavoriteItem =
  | { kind: "post"; post: Post; image?: string }
  | { kind: "message"; message: Message; sender: ProfileSummary | null; date: string };

export function FavoriteList({ items, me }: { items: FavoriteItem[]; me: ProfileSummary }) {
  const t = useT();
  const router = useRouter();
  const favorites = useFavorites();
  const [error, setError] = useState("");
  // Une étoile retirée fait disparaître l'élément aussitôt.
  const shown = items.filter((i) => !favorites.ready || favorites[i.kind].has(i.kind === "post" ? i.post.id : i.message.id));

  if (!shown.length)
    return <Empty title={t("Aucun favori")}>{t("Touchez l’étoile d’une publication ou d’un message pour le retrouver ici.")}</Empty>;
  return (
    <div className="space-y-4">
      {error && <Notice kind="error">{error}</Notice>}
      {shown.map((item) =>
        item.kind === "post" ? (
          <PostCard key={item.post.id} post={item.post} me={me} image={item.image} onDeleted={() => router.refresh()} />
        ) : (
          <Card key={item.message.id} className="space-y-2 border-l-4 border-l-amber-500">
            <div className="flex items-center gap-3">
              <Avatar name={item.sender?.display_name ?? "?"} path={item.sender?.avatar_path} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{item.sender?.display_name ?? t("Membre")}</p>
                <p className="text-xs text-fg-soft">{item.date}</p>
              </div>
              <StarButton kind="message" id={item.message.id} onError={setError} />
            </div>
            {item.message.attachment_path && <div className="overflow-hidden rounded-xl [&_audio]:w-full [&_img]:max-h-72"><Attachment message={item.message} /></div>}
            {item.message.content && <p className="rounded-2xl bg-muted px-4 py-2 break-words whitespace-pre-wrap">{item.message.content}</p>}
            <Link href={`/messages/${item.message.conversation_id}`} className="inline-block text-sm font-semibold text-brand">{t("Voir la discussion")}</Link>
          </Card>
        ),
      )}
    </div>
  );
}
