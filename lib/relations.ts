import "server-only";
import { requireUser } from "@/lib/supabase/server";
import type { ProfileSummary } from "@/types/database";

export const SUMMARY = "id, username, display_name, avatar_path";

export async function getRelations() {
  const { supabase, user } = await requireUser();
  const [friendships, requests, blocks] = await Promise.all([
    supabase.from("friendships").select("user_low, user_high"),
    supabase.from("friend_requests").select("*").order("created_at", { ascending: false }),
    supabase.from("user_blocks").select("blocked_id"),
  ]);
  if (friendships.error || requests.error || blocks.error) throw new Error("Chargement des contacts impossible");
  const friendIds = friendships.data.map((f) => (f.user_low === user.id ? f.user_high : f.user_low) as string);
  const rows = requests.data as { id: string; sender_id: string; receiver_id: string; message?: string | null }[];
  const incoming = rows.filter((r) => r.receiver_id === user.id);
  const outgoing = rows.filter((r) => r.sender_id === user.id);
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

export type Suggestion = ProfileSummary & { mutual: number };

/** Suggestions et amis en commun. Sans la migration « friends », les derniers inscrits sont proposés. */
export async function getSuggestions(relations: Awaited<ReturnType<typeof getRelations>>): Promise<Suggestion[]> {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase.rpc("friend_suggestions", { max_results: 24 });
  if (!error) return (data as Suggestion[]).map((p) => ({ ...p, mutual: Number(p.mutual) }));
  if (error.code !== "PGRST202") throw new Error("Chargement des suggestions impossible");

  const known = new Set([
    user.id,
    ...relations.friendIds,
    ...relations.blockedIds,
    ...relations.incoming.map((r) => r.sender_id),
    ...relations.outgoing.map((r) => r.receiver_id),
  ]);
  const recent = await supabase.from("profiles").select(SUMMARY).order("created_at", { ascending: false }).limit(100);
  if (recent.error) throw new Error("Chargement des suggestions impossible");
  return (recent.data as ProfileSummary[]).filter((p) => !known.has(p.id)).slice(0, 24).map((p) => ({ ...p, mutual: 0 }));
}

export async function getMutualCounts(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const { supabase } = await requireUser();
  // Information secondaire : en cas d'échec (migration absente), la page s'affiche sans elle.
  const { data } = await supabase.rpc("mutual_friend_counts", { ids });
  return new Map(((data ?? []) as { id: string; mutual: number }[]).map((r) => [r.id, Number(r.mutual)]));
}
