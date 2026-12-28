import { notFound } from "next/navigation";
import { Chat } from "@/components/chat/chat";
import { listConversations } from "@/lib/conversations";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Conversation") });

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  // RLS + liste filtrée : un non-membre obtient une 404.
  const conversation = (await listConversations()).find((c) => c.id === id);
  if (!conversation) notFound();
  const { data: canPost } = await supabase.rpc("can_post", { conversation: id });
  return <Chat key={id} userId={user.id} conversation={conversation} canPost={canPost === true} />;
}
