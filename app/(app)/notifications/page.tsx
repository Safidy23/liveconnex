import Link from "next/link";
import { NotificationList } from "@/components/profile/notification-list";
import { buttonClass } from "@/components/ui";
import { SUMMARY } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { Notification } from "@/types/database";

export const metadata = { title: "Notifications" };
const PAGE = 20;

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(0, Math.trunc(Number((await searchParams).page)) || 0);
  const { supabase } = await requireUser();
  const { data, error } = await supabase
    .from("notifications")
    .select(`id, type, conversation_id, read_at, created_at, actor:profiles!notifications_actor_id_fkey(${SUMMARY})`)
    .order("created_at", { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE);
  if (error) throw new Error("Chargement des notifications impossible");
  const rows = data as unknown as Notification[];
  return (
    <>
      <h1 className="text-2xl font-bold">Notifications</h1>
      <NotificationList items={rows.slice(0, PAGE)} />
      <div className="flex justify-between">
        {page > 0 ? <Link href={`/notifications?page=${page - 1}`} className={buttonClass("secondary")}>Plus récentes</Link> : <span />}
        {rows.length > PAGE && <Link href={`/notifications?page=${page + 1}`} className={buttonClass("secondary")}>Plus anciennes</Link>}
      </div>
    </>
  );
}
