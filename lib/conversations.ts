import "server-only";
import { requireUser } from "@/lib/supabase/server";
import type { ConversationSummary } from "@/types/database";

/** Mes discussions archivées ou supprimées ; vide tant que la migration n'est pas appliquée. */
export async function getConversationStates() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("my_conversation_states");
  if (error && error.code !== "PGRST202") throw new Error("Chargement des conversations impossible");
  const rows = (data ?? []) as { conversation_id: string; archived: boolean; hidden: boolean }[];
  return new Map(rows.map((r) => [r.conversation_id, r]));
}

export async function listConversations() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("list_conversations");
  if (error) throw new Error("Chargement des conversations impossible");
  return (data ?? []) as ConversationSummary[];
}
