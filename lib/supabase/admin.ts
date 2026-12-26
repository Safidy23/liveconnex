import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/** Contourne RLS : à n'utiliser que côté serveur, après vérification de l'identité. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(publicEnv.url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
