import "server-only";
import { SUMMARY } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { ProfileSummary } from "@/types/database";

export type GroupSummary = {
  id: string; name: string; members: number; last_content: string | null; last_at: string;
  last_deleted: boolean | null; last_has_attachment: boolean | null; unread: number;
};

/** Mes groupes ; liste vide tant que la migration n'est pas appliquée. */
export async function listGroups() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("list_groups");
  if (error && error.code !== "PGRST202") throw new Error("Chargement des groupes impossible");
  return (data ?? []) as GroupSummary[];
}

export async function getGroupMembers(conversation: string) {
  const { supabase } = await requireUser();
  const rows = await supabase.from("conversation_members").select("user_id, role").eq("conversation_id", conversation).order("joined_at");
  if (rows.error) throw new Error("Chargement du groupe impossible");
  const { data, error } = await supabase.from("profiles").select(SUMMARY).in("id", rows.data.map((r) => r.user_id));
  if (error) throw new Error("Chargement du groupe impossible");
  const profiles = new Map((data as ProfileSummary[]).map((p) => [p.id, p]));
  return rows.data.flatMap((r) => {
    const profile = profiles.get(r.user_id);
    return profile ? [{ ...profile, role: r.role as string }] : [];
  });
}
