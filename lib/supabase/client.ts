import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";

/** Client navigateur (singleton géré par @supabase/ssr). Soumis à RLS. */
export const createClient = () => createBrowserClient(publicEnv.url, publicEnv.anonKey);
