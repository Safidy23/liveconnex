import "server-only";
import { requireUser } from "@/lib/supabase/server";
import type { ConversationSummary } from "@/types/database";

export async function listConversations() {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("list_conversations");
  if (error) throw new Error("Chargement des conversations impossible");
  return (data ?? []) as ConversationSummary[];
}
