"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Indique si un contact est en ligne (canal privé « presence:<id> », autorisé par RLS). */
export function usePresence(userId: string) {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`presence:${userId}`, { config: { private: true } });
    channel
      .on("presence", { event: "sync" }, () => setOnline(Object.keys(channel.presenceState()).length > 0))
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId]);
  return online;
}
