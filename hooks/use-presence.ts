"use client";

import { useCallback, useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Présence des contacts (canaux privés « presence:<id> », autorisés par RLS).
 * Un seul canal par personne, partagé entre tous les composants qui l'affichent.
 */
type Entry = { online: boolean; listeners: Set<() => void>; close: () => void; timer?: ReturnType<typeof setTimeout> };
const entries = new Map<string, Entry>();

function watch(id: string, listener: () => void) {
  let entry = entries.get(id);
  if (!entry) {
    const supabase = createClient();
    const channel = supabase.channel(`presence:${id}`, { config: { private: true } });
    const created: Entry = { online: false, listeners: new Set(), close: () => void supabase.removeChannel(channel) };
    channel
      .on("presence", { event: "sync" }, () => {
        created.online = Object.keys(channel.presenceState()).length > 0;
        created.listeners.forEach((notify) => notify());
      })
      .subscribe();
    entries.set(id, (entry = created));
  }
  const current = entry;
  clearTimeout(current.timer);
  current.listeners.add(listener);
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size) return;
    // Délai : le même contact est souvent réaffiché par la page suivante.
    current.timer = setTimeout(() => {
      current.close();
      entries.delete(id);
    }, 5000);
  };
}

/** Parmi ces personnes, lesquelles sont en ligne (identifiants séparés par des virgules). */
export function useOnlineAmong(ids: string[]): Set<string> {
  const key = ids.join(",");
  const subscribe = useCallback(
    (notify: () => void) => {
      const stops = key ? key.split(",").map((id) => watch(id, notify)) : [];
      return () => stops.forEach((stop) => stop());
    },
    [key],
  );
  const snapshot = () => (key ? key.split(",").filter((id) => entries.get(id)?.online).join(",") : "");
  const online = useSyncExternalStore(subscribe, snapshot, () => "");
  return new Set(online ? online.split(",") : []);
}

export const usePresence = (userId: string) => useOnlineAmong([userId]).has(userId);
