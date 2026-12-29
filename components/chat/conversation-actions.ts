import { createClient } from "@/lib/supabase/client";

/** Renvoient null en cas de succès, sinon le message à afficher (clé de traduction). */
const message = (error: { code?: string } | null) =>
  error ? (error.code === "PGRST202" ? "L’archivage n’est pas encore activé." : "Action impossible.") : null;

export async function archiveConversation(conversation: string, archived: boolean) {
  return message((await createClient().rpc("set_conversation_archived", { conversation, archived })).error);
}

export async function clearConversation(conversation: string) {
  return message((await createClient().rpc("clear_conversation", { conversation })).error);
}

export const DELETE_CONFIRM = "Supprimer cette discussion pour vous ? Les autres personnes gardent leur historique.";
