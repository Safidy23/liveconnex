import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isConfigured, publicEnv } from "@/lib/env";
import type { Profile } from "@/types/database";

export async function createClient() {
  const store = await cookies();
  return createServerClient(publicEnv.url, publicEnv.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Composant serveur : proxy.ts se charge de rafraîchir la session.
        }
      },
    },
  });
}

/** Utilisateur vérifié auprès de Supabase Auth, sinon redirection. */
export const requireUser = cache(async () => {
  if (!isConfigured) redirect("/login");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();
  if (error || !profile) throw new Error("Profil introuvable : les migrations ont-elles été appliquées ?");
  return { supabase, user, profile: profile as Profile };
});
