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

/** Photos de mes groupes (colonne absente avant sa migration : aucune). */
export async function getGroupPhotos() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("conversations").select("*").eq("type", "group");
  return new Map(((data ?? []) as { id: string; avatar_path?: string | null }[]).map((c) => [c.id, c.avatar_path ?? null]));
}

/** Pseudos visibles par moi, indexés par « conversation:personne ». */
export async function getNicknames() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("conversation_nicknames").select("conversation_id, user_id, nickname");
  return new Map((data ?? []).map((n) => [`${n.conversation_id}:${n.user_id}`, n.nickname as string]));
}
