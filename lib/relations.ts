import "server-only";
import { requireUser } from "@/lib/supabase/server";
import type { ProfileSummary } from "@/types/database";

export const SUMMARY = "id, username, display_name, avatar_path";

export async function getRelations() {
  const { supabase, user } = await requireUser();
  const [friendships, requests, blocks] = await Promise.all([
    supabase.from("friendships").select("user_low, user_high"),
    supabase.from("friend_requests").select("id, sender_id, receiver_id").order("created_at", { ascending: false }),
    supabase.from("user_blocks").select("blocked_id"),
  ]);
  if (friendships.error || requests.error || blocks.error) throw new Error("Chargement des contacts impossible");
  const friendIds = friendships.data.map((f) => (f.user_low === user.id ? f.user_high : f.user_low) as string);
  const incoming = requests.data.filter((r) => r.receiver_id === user.id);
  const outgoing = requests.data.filter((r) => r.sender_id === user.id);
  const blockedIds = blocks.data.map((b) => b.blocked_id as string);
  return { friendIds, incoming, outgoing, blockedIds };
}

export async function getProfiles(ids: string[]) {
  if (!ids.length) return new Map<string, ProfileSummary>();
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("profiles").select(SUMMARY).in("id", ids);
  if (error) throw new Error("Chargement des profils impossible");
  return new Map((data as ProfileSummary[]).map((p) => [p.id, p]));
}

/** Retire les caractères qui ont un sens dans un filtre PostgREST ou LIKE. */
export const cleanSearch = (q: string) => q.replace(/[^\p{L}\p{N}_ -]/gu, "").trim().slice(0, 50);
