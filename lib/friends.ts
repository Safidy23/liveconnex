import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";

/** Mes contacts, côté navigateur, triés par nom. */
export async function fetchFriends(userId: string): Promise<ProfileSummary[] | null> {
  const supabase = createClient();
  const links = await supabase.from("friendships").select("user_low, user_high");
  if (links.error) return null;
  const ids = links.data.map((f) => (f.user_low === userId ? f.user_high : f.user_low) as string);
  if (!ids.length) return [];
  const { data, error } = await supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", ids).order("display_name");
  return error ? null : (data as ProfileSummary[]);
}
