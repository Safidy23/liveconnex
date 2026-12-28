"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, cn, Empty, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";
import type { Notification } from "@/types/database";
import { useT } from "@/lib/i18n/client";

const labels = {
  message: "vous a envoyé un message",
  friend_request: "vous a envoyé une demande de contact",
  friend_accepted: "a accepté votre demande",
};

export function NotificationList({ items }: { items: Notification[] }) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState("");

  async function markRead(ids: string[]) {
    const { error } = await createClient().from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    setError(error ? t("Mise à jour impossible.") : "");
    router.refresh();
  }

  if (!items.length) return <Empty title={t("Aucune notification")} />;
  const unread = items.filter((n) => !n.read_at).map((n) => n.id);
  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      {unread.length > 0 && <Button variant="secondary" onClick={() => void markRead(unread)}>{t("Tout marquer comme lu")}</Button>}
      <ul className="space-y-2">
        {items.map((n) => (
          <li key={n.id}>
            <button
              type="button"
              onClick={async () => {
                if (!n.read_at) await markRead([n.id]);
                router.push(n.type === "message" ? `/messages/${n.conversation_id}` : "/contacts");
              }}
              className={cn("flex w-full items-center gap-3 rounded-2xl border border-line p-3 text-left", n.read_at ? "bg-surface" : "bg-muted")}
            >
              <Avatar name={n.actor?.display_name ?? "?"} path={n.actor?.avatar_path} />
              <span className="flex-1">
                <strong>{n.actor?.display_name ?? t("Quelqu’un")}</strong> {t(labels[n.type])}
                <time className="block text-xs text-fg-soft" dateTime={n.created_at} suppressHydrationWarning>
                  {new Date(n.created_at).toLocaleString("fr-FR")}
                </time>
              </span>
              {!n.read_at && <span className="size-2 rounded-full bg-brand"><span className="sr-only">{t("Non lue")}</span></span>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
