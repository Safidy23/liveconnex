import { Paperclip } from "lucide-react";
import Link from "next/link";
import { Empty } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import type { ConversationSummary } from "@/types/database";
import { getT } from "@/lib/i18n/server";

const TZ = "Indian/Antananarivo";
function when(date: string) {
  const d = new Date(date);
  const day = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: TZ });
  return day(d) === day(new Date())
    ? d.toLocaleTimeString("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit" });
}

export async function ConversationList({ items }: { items: ConversationSummary[] }) {
  const t = await getT();
  if (!items.length)
    return (
      <Empty title={t("Aucune conversation")}>
        <Link href="/messages/new" className="text-brand">{t("Démarrer une discussion")}</Link>
      </Empty>
    );
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {items.map((c) => {
        const unread = Number(c.unread);
        return (
          <li key={c.id}>
            <Link href={`/messages/${c.id}`} className="flex min-h-18 items-center gap-3 px-4 py-3 transition hover:bg-muted active:bg-muted">
              <Avatar name={c.display_name} path={c.avatar_path} size={48} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{c.display_name}</span>
                  <time dateTime={c.last_at} className={unread ? "text-xs font-semibold text-brand" : "text-xs text-fg-soft"}>{when(c.last_at)}</time>
                </span>
                <span className="flex items-center justify-between gap-2">
                  <span className={unread ? "flex min-w-0 items-center gap-1 text-sm font-medium" : "flex min-w-0 items-center gap-1 text-sm text-fg-soft"}>
                    {c.last_has_attachment && <Paperclip size={14} aria-hidden />}
                    <span className="truncate">
                      {c.last_deleted ? t("Message supprimé") : c.last_content || (c.last_has_attachment ? t("Pièce jointe") : t("Nouvelle conversation"))}
                    </span>
                  </span>
                  {unread > 0 && (
                    <span className="min-w-5 rounded-full bg-brand px-1.5 text-center text-xs font-bold text-on-brand">
                      {unread}<span className="sr-only">{" "}{t("non lus")}</span>
                    </span>
                  )}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
