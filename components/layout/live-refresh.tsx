"use client";

import { usePathname, useRouter } from "next/navigation";
import { useLive } from "@/hooks/use-live";

/** Actualise les pages rendues par le serveur sans rechargement ; les saisies en cours sont conservées. */
export function LiveRefresh() {
  const path = usePathname();
  const router = useRouter();
  // La discussion ouverte gère déjà son propre temps réel.
  const tables = /^\/messages\/(?!new$).+/.test(path) ? []
    : path === "/messages" ? ["messages", "notifications", "friend_requests", "conversation_members"]
    : path.startsWith("/groups/") ? ["conversations"]
    : ["notifications", "friend_requests"];
  useLive(tables, () => router.refresh());
  return null;
}
