import Link from "next/link";
import { RelationActions } from "@/components/contacts/relation-actions";
import { MarkAllRead, NotificationList, type NotificationItem } from "@/components/profile/notification-list";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass, cn } from "@/components/ui";
import { getRelations, SUMMARY } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { Notification } from "@/types/database";
import { formatDate } from "@/lib/i18n";
import { getLocale, getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Notifications") });
const PAGE = 20;

const FILTERS: { id: string; label: string; types: Notification["type"][] | null }[] = [
  { id: "all", label: "Toutes", types: null },
  { id: "unread", label: "Non lues", types: null },
  { id: "messages", label: "Messages", types: ["message"] },
  { id: "requests", label: "Demandes", types: ["friend_request"] },
  { id: "accepted", label: "Acceptées", types: ["friend_accepted"] },
  { id: "mentions", label: "Mentions", types: ["post_tag", "story_tag", "mention", "comment_reply"] },
];

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ type?: string; page?: string }> }) {
  const t = await getT();
  const locale = await getLocale();
  const params = await searchParams;
  const filter = FILTERS.find((f) => f.id === params.type) ?? FILTERS[0];
  const page = Math.max(0, Math.trunc(Number(params.page)) || 0);
  const { supabase } = await requireUser();

  let query = supabase
    .from("notifications")
    .select(`*, actor:profiles!notifications_actor_id_fkey(${SUMMARY})`)
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE);
  if (filter.id === "unread") query = query.is("read_at", null);
  if (filter.types) query = query.in("type", filter.types);

  const [list, unread, relations] = await Promise.all([
    query,
    supabase.from("notifications").select("type").is("read_at", null).limit(500),
    getRelations(),
  ]);
  if (list.error || unread.error) throw new Error("Chargement des notifications impossible");
  const rows = list.data as unknown as Notification[];
  const count = (f: (typeof FILTERS)[number]) =>
    f.id === "all" ? 0 : unread.data.filter((n) => !f.types || f.types.includes(n.type as Notification["type"])).length;

  const today = formatDate(locale, new Date(), "full");
  const items: NotificationItem[] = rows.slice(0, PAGE).map((n) => ({
    ...n,
    today: formatDate(locale, n.created_at, "full") === today,
    // Demande encore en attente : on peut répondre directement depuis l'alerte.
    actions:
      n.type === "friend_request" && n.actor && relations.incoming.some((r) => r.sender_id === n.actor!.id) ? (
        <RelationActions id={n.actor.id} relations={relations} />
      ) : null,
  }));
  const href = (p: number) => `/notifications?type=${filter.id}&page=${p}`;

  return (
    <>
      <PageHeader title={t("Notifications")}>
        {count(filter.id === "all" ? FILTERS[1] : filter) > 0 && <MarkAllRead types={filter.types} />}
      </PageHeader>
      <nav aria-label={t("Filtrer par type")} className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = f.id === filter.id;
          const n = count(f);
          return (
            <Link key={f.id} href={`/notifications?type=${f.id}`} aria-current={active ? "page" : undefined} className={cn("flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold", active ? "bg-brand text-on-brand" : "border border-line bg-surface")}>
              {t(f.label)}
              {n > 0 && <span className={cn("rounded-full px-1.5 text-xs", active ? "bg-on-brand/20" : "bg-danger text-white")}>{n}</span>}
            </Link>
          );
        })}
      </nav>
      <NotificationList items={items} />
      <div className="flex justify-between">
        {page > 0 ? <Link href={href(page - 1)} className={buttonClass("secondary")}>{t("Plus récentes")}</Link> : <span />}
        {rows.length > PAGE && <Link href={href(page + 1)} className={buttonClass("secondary")}>{t("Plus anciennes")}</Link>}
      </div>
    </>
  );
}
