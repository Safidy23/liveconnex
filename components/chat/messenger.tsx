"use client";

import { Paperclip, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { cn, Empty } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { ago } from "@/components/feed/types";
import { useOnlineAmong } from "@/hooks/use-presence";
import { useLocale, useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ConversationSummary, ProfileSummary } from "@/types/database";

export function Messenger({ userId, conversations, friends }: { userId: string; conversations: ConversationSummary[]; friends: ProfileSummary[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const online = useOnlineAmong(friends.map((f) => f.id));

  // La liste se met à jour dès qu'un message arrive (RLS : mes conversations seulement).
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`list:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => router.refresh())
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, router]);

  const wanted = query.trim().toLowerCase();
  const matches = (p: { display_name: string; username: string }) => `${p.display_name} ${p.username}`.toLowerCase().includes(wanted);
  const shown = conversations.filter((c) => matches(c) && (!unreadOnly || Number(c.unread) > 0));
  const bubbles = friends.filter(matches).sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));

  const open = (id: string) =>
    start(async () => {
      const result = await relationAction("message", id);
      if (result) setError(result.error);
    });

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 rounded-full bg-muted px-4 text-fg-soft">
        <Search size={18} aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Rechercher une personne")} aria-label={t("Rechercher une personne")} className="min-h-11 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-soft" />
      </label>

      {bubbles.length > 0 && (
        <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none]">
          {bubbles.map((friend) => (
            <li key={friend.id}>
              <button type="button" disabled={pending} onClick={() => open(friend.id)} className="flex w-16 flex-col items-center gap-1 active:scale-95">
                <Avatar name={friend.display_name} path={friend.avatar_path} size={60} online={online.has(friend.id)} />
                <span className="w-full truncate text-center text-xs">{friend.display_name.split(" ")[0]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}

      <div className="flex gap-2">
        {[false, true].map((value) => (
          <button key={String(value)} type="button" aria-pressed={unreadOnly === value} onClick={() => setUnreadOnly(value)} className={cn("min-h-10 rounded-full px-4 text-sm font-semibold", unreadOnly === value ? "bg-brand/12 text-brand" : "text-fg-soft")}>
            {t(value ? "Non lus" : "Tous")}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="-mx-2">
          {shown.map((c) => {
            const unread = Number(c.unread);
            return (
              <li key={c.id}>
                <Link href={`/messages/${c.id}`} className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-muted active:bg-muted">
                  <Avatar name={c.display_name} path={c.avatar_path} size={56} online={online.has(c.other_id)} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate", unread ? "font-bold" : "font-medium")}>{c.display_name}</span>
                    <span className={cn("flex items-center gap-1 text-sm", unread ? "font-semibold" : "text-fg-soft")}>
                      {c.last_has_attachment && <Paperclip size={14} aria-hidden />}
                      <span className="truncate">{c.last_deleted ? t("Message supprimé") : c.last_content || (c.last_has_attachment ? t("Pièce jointe") : t("Nouvelle conversation"))}</span>
                      <time dateTime={c.last_at} suppressHydrationWarning className="shrink-0 text-xs">· {ago(c.last_at, locale)}</time>
                    </span>
                  </span>
                  {unread > 0 && (
                    <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-xs font-bold text-on-brand">
                      {unread}<span className="sr-only">{" "}{t("non lus")}</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={t(conversations.length ? "Aucun résultat" : "Aucune conversation")}>
          {friends.length ? t("Touchez un contact pour lui écrire.") : <Link href="/contacts?tab=suggestions" className="text-brand">{t("Trouver des personnes")}</Link>}
        </Empty>
      )}
    </div>
  );
}
