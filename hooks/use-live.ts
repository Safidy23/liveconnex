"use client";

import { useEffect, useRef } from "react";
import { newId } from "@/lib/id";
import { createClient } from "@/lib/supabase/client";

/**
 * Rappelle `onChange` dès qu'une des tables change (RLS appliquée par Supabase).
 * En secours (table non publiée, connexion coupée), vérifie aussi à intervalle régulier
 * tant que la page est visible, et au retour sur l'application.
 */
export function useLive(tables: string[], onChange: () => void, every = 20_000) {
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });
  const key = tables.join(",");

  useEffect(() => {
    if (!key) return;
    const supabase = createClient();
    let pending: ReturnType<typeof setTimeout>;
    // Plusieurs changements rapprochés ne déclenchent qu'une mise à jour.
    const changed = () => {
      clearTimeout(pending);
      pending = setTimeout(() => callback.current(), 300);
    };
    const visible = () => {
      if (document.visibilityState === "visible") changed();
    };
    // Un canal par table : une table absente de la publication ne bloque pas les autres.
    const channels = key.split(",").map((table) =>
      supabase.channel(`live:${table}:${newId()}`).on("postgres_changes", { event: "*", schema: "public", table }, changed).subscribe(),
    );
    const poll = setInterval(visible, every);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => {
      clearTimeout(pending);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", visible);
      channels.forEach((channel) => void supabase.removeChannel(channel));
    };
  }, [key, every]);
}
