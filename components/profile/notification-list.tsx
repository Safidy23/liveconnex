"use client";

import { AtSign, CheckCheck, MessageCircle, UserCheck, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ago } from "@/components/feed/types";
import { Button, cn, Empty, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useLocale, useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { Notification } from "@/types/database";

export type NotificationItem = Notification & { today: boolean; actions: React.ReactNode };

const kinds = {
  message: { label: "vous a envoyé un message", icon: MessageCircle, color: "bg-brand" },
  friend_request: { label: "vous a envoyé une demande de contact", icon: UserPlus, color: "bg-accent" },
  friend_accepted: { label: "a accepté votre demande", icon: UserCheck, color: "bg-green-600" },
  post_tag: { label: "vous a mentionné dans une publication", icon: AtSign, color: "bg-brand" },
  story_tag: { label: "vous a mentionné dans une story", icon: AtSign, color: "bg-accent" },
};

export function MarkAllRead({ types }: { types: readonly Notification["type"][] | null }) {
  const t = useT();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function mark() {
    let query = createClient().from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
    if (types) query = query.in("type", [...types]);
    const { error } = await query;
    setFailed(!!error);
    router.refresh();
  }

  return (
    <>
      <Button variant="secondary" onClick={() => void mark()}><CheckCheck size={18} aria-hidden />{t("Tout marquer comme lu")}</Button>
      {failed && <span role="alert" className="text-sm text-danger">{t("Mise à jour impossible.")}</span>}
    </>
  );
}

export function NotificationList({ userId, items }: { userId: string; items: NotificationItem[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState("");

  // Les nouvelles alertes apparaissent sans recharger la page.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`alerts:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => router.refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, router]);

  async function openItem(n: Notification) {
    if (!n.read_at) await createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
    if (n.type === "message") return router.push(`/messages/${n.conversation_id}`);
    if (n.type === "post_tag") return router.push(`/posts/${n.post_id}`);
    if (n.type === "story_tag") return router.push("/feed");
    router.push(n.actor ? `/u/${n.actor.username}` : "/contacts");
  }

  async function remove(id: string) {
    const { error } = await createClient().from("notifications").delete().eq("id", id);
    setError(error ? t("Suppression impossible.") : "");
    router.refresh();
  }

  if (!items.length) return <Empty title={t("Aucune notification")}>{t("Vos nouvelles alertes apparaîtront ici.")}</Empty>;

  const group = (title: string, list: NotificationItem[]) =>
    list.length > 0 && (
      <section className="space-y-1">
        <h2 className="font-bold">{title}</h2>
        <ul className="-mx-2">
          {list.map((n) => {
            const { label, icon: Icon, color } = kinds[n.type];
            return (
              <li key={n.id} className={cn("rounded-2xl p-2", !n.read_at && "bg-brand/8")}>
                <div className="flex items-start gap-2">
                  <button type="button" onClick={() => void openItem(n)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="relative shrink-0">
                      <Avatar name={n.actor?.display_name ?? "?"} path={n.actor?.avatar_path} size={56} />
                      <span className={cn("absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border-2 border-surface text-white", color)}>
                        <Icon size={13} aria-hidden />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-3 text-sm break-words"><strong>{n.actor?.display_name ?? t("Quelqu’un")}</strong> {t(label)}</span>
                      <time className={cn("block text-xs", n.read_at ? "text-fg-soft" : "font-semibold text-brand")} dateTime={n.created_at} suppressHydrationWarning>
                        {ago(n.created_at, locale)}
                      </time>
                    </span>
                    {!n.read_at && <span className="size-2.5 shrink-0 rounded-full bg-brand"><span className="sr-only">{t("Non lue")}</span></span>}
                  </button>
                  <button type="button" aria-label={t("Supprimer l’alerte")} onClick={() => void remove(n.id)} className="grid size-9 shrink-0 place-items-center rounded-full text-fg-soft hover:bg-muted">
                    <X size={16} aria-hidden />
                  </button>
                </div>
                {n.actions && <div className="mt-2 flex flex-wrap gap-2 pl-[68px]">{n.actions}</div>}
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      {group(t("Aujourd’hui"), items.filter((n) => n.today))}
      {group(t("Plus tôt"), items.filter((n) => !n.today))}
    </>
  );
}
