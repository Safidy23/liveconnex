"use client";

import { Archive, ArchiveRestore, MoreHorizontal, Paperclip, Search, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { cn, Empty } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { ago } from "@/components/feed/types";
import { GroupForms } from "@/components/group/group-forms";
import { useOnlineAmong } from "@/hooks/use-presence";
import { archiveConversation, clearConversation } from "./conversation-actions";
import { DeleteSheet } from "./delete-sheet";
import { useLocale, useT } from "@/lib/i18n/client";
import type { ConversationSummary, ProfileSummary } from "@/types/database";

type Filter = "all" | "unread" | "groups" | "archived";
const FILTERS: [Filter, string][] = [["all", "Tous"], ["unread", "Non lus"], ["groups", "Groupes"], ["archived", "Archivées"]];
const ITEM = "flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";

const closeMenu = (button: HTMLElement) => button.closest("details")?.removeAttribute("open");

export function Messenger({ conversations, friends, initial, accessKey }: {
  conversations: (ConversationSummary & { group?: boolean; archived: boolean })[];
  friends: ProfileSummary[];
  initial: Filter;
  accessKey: string;
}) {
  const t = useT();
  const router = useRouter();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(initial);
  const [error, setError] = useState("");
  const [doomed, setDoomed] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Affichage immédiat : la liste change au clic, puis le serveur confirme (ou l'annule).
  const [list, apply] = useOptimistic(conversations, (all, change: { id: string; archived?: boolean }) =>
    change.archived === undefined
      ? all.filter((c) => c.id !== change.id)
      : all.map((c) => (c.id === change.id ? { ...c, archived: change.archived!, unread: change.archived ? 0 : c.unread } : c)));
  const online = useOnlineAmong(friends.slice(0, 40).map((f) => f.id));

  const wanted = query.trim().toLowerCase();
  const matches = (p: { display_name: string; username: string }) => `${p.display_name} ${p.username}`.toLowerCase().includes(wanted);
  const shown = list.filter((c) => matches(c) && c.archived === (filter === "archived") && (filter !== "unread" || Number(c.unread) > 0) && (filter !== "groups" || c.group));
  const bubbles = friends.slice(0, 40).filter(matches).sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)));

  const open = (id: string) =>
    start(async () => {
      const result = await relationAction("message", id);
      if (result) setError(result.error);
    });

  const change = (next: { id: string; archived?: boolean }, action: () => Promise<string | null>) =>
    start(async () => {
      apply(next);
      const problem = await action();
      setError(problem ?? "");
      if (!problem) router.refresh();
    });

  const target = list.find((c) => c.id === doomed);

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 rounded-full bg-muted px-4 text-fg-soft">
        <Search size={18} aria-hidden />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Rechercher une personne")} aria-label={t("Rechercher une personne")} className="min-h-11 w-full bg-transparent text-base text-fg outline-none placeholder:text-fg-soft" />
      </label>

      {filter !== "groups" && filter !== "archived" && bubbles.length > 0 && (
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

      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
        {FILTERS.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={cn("min-h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold", filter === value ? "bg-brand/12 text-brand" : "text-fg-soft")}>
            {t(label)}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="-mx-2">
          {shown.map((c) => {
            const unread = Number(c.unread);
            return (
              <li key={c.id} className="flex items-center">
                <Link href={`/messages/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 transition hover:bg-muted active:bg-muted">
                  {c.group && !c.avatar_path ? (
                    <span className="grid size-14 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-white"><UsersRound size={26} aria-hidden /></span>
                  ) : (
                    <Avatar name={c.display_name} path={c.avatar_path} size={56} online={online.has(c.other_id)} />
                  )}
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
                <details name="conversation-menu" className="relative shrink-0">
                  <summary aria-label={t("Actions pour {name}", { name: c.display_name })} className="grid size-10 cursor-pointer list-none place-items-center rounded-full text-fg-soft hover:bg-muted [&::-webkit-details-marker]:hidden">
                    <MoreHorizontal size={20} aria-hidden />
                  </summary>
                  <div className="absolute right-0 z-20 w-48 rounded-xl border border-line bg-surface p-1 shadow-lg">
                    <button type="button" className={ITEM} onClick={(e) => { closeMenu(e.currentTarget); change({ id: c.id, archived: !c.archived }, () => archiveConversation(c.id, !c.archived)); }}>
                      {c.archived ? <ArchiveRestore size={18} aria-hidden /> : <Archive size={18} aria-hidden />}
                      {t(c.archived ? "Désarchiver" : "Archiver")}
                    </button>
                    <button type="button" className={cn(ITEM, "text-danger")} onClick={(e) => { closeMenu(e.currentTarget); setDoomed(c.id); }}>
                      <Trash2 size={18} aria-hidden />{t("Supprimer")}
                    </button>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      ) : filter === "archived" ? (
        <p className="py-2 text-center text-sm text-fg-soft">{t("Aucune discussion archivée.")}</p>
      ) : filter === "groups" ? (
        <p className="py-2 text-center text-sm text-fg-soft">{t("Vous n’êtes encore dans aucun groupe.")}</p>
      ) : (
        <Empty title={t(list.length ? "Aucun résultat" : "Aucune conversation")}>
          {friends.length ? t("Touchez un contact pour lui écrire.") : <Link href="/contacts?tab=suggestions" className="text-brand">{t("Trouver des personnes")}</Link>}
        </Empty>
      )}
      {filter === "groups" && <GroupForms friends={friends} accessKey={accessKey} />}
      {target && (
        <DeleteSheet name={target.display_name} avatarPath={target.avatar_path} group={target.group} onClose={() => setDoomed(null)}
          onDelete={() => change({ id: target.id }, () => clearConversation(target.id))}
          onArchive={target.archived ? undefined : () => change({ id: target.id, archived: true }, () => archiveConversation(target.id, true))} />
      )}
    </div>
  );
}
