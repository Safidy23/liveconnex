"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type Badges = { messages: number; contacts: number; alerts: number };

/**
 * Compteurs du menu. Messages et Contacts ont leur propre nombre ;
 * « Alertes » ne compte que le reste, pour ne rien compter deux fois.
 */
export function useBadges(userId: string, path: string) {
  const router = useRouter();
  const [badges, setBadges] = useState<Badges>({ messages: 0, contacts: 0, alerts: 0 });

  const refresh = useCallback(async () => {
    const supabase = createClient();
    const unreadNotifications = () => supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    const [direct, group, requests, accepted, alerts] = await Promise.all([
      supabase.rpc("list_conversations"),
      supabase.rpc("list_groups"),
      supabase.from("friend_requests").select("id", { count: "exact", head: true }).eq("receiver_id", userId),
      unreadNotifications().eq("type", "friend_accepted"),
      unreadNotifications().not("type", "in", "(message,friend_request,friend_accepted)"),
    ]);
    const rows = [...(direct.data ?? []), ...(group.data ?? [])] as { unread: number }[];
    setBadges({
      messages: rows.reduce((total, row) => total + Number(row.unread), 0),
      contacts: (requests.count ?? 0) + (accepted.count ?? 0),
      alerts: alerts.count ?? 0,
    });
  }, [userId]);

  useEffect(() => {
    const supabase = createClient();
    const update = () => void refresh();
    const channel = supabase
      .channel("my-badges")
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        update();
        router.refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, update)
      .on("postgres_changes", { event: "*", schema: "public", table: "friend_requests" }, update)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: `user_id=eq.${userId}` }, update)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") update();
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, refresh, router]);

  // Ouvrir Contacts marque les invitations acceptées comme vues ; chaque changement de page recompte.
  useEffect(() => {
    async function visit() {
      if (path === "/contacts")
        await createClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("type", "friend_accepted").is("read_at", null);
      await refresh();
    }
    void visit();
  }, [path, refresh]);

  return badges;
}
