import { notFound } from "next/navigation";
import { Chat } from "@/components/chat/chat";
import { listConversations } from "@/lib/conversations";
import { getGroupMembers, listGroups } from "@/lib/groups";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Conversation") });

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user } = await requireUser();
  // RLS + liste filtrée : un non-membre obtient une 404.
  let conversation = (await listConversations()).find((c) => c.id === id);
  let members: Awaited<ReturnType<typeof getGroupMembers>> | undefined;
  if (!conversation) {
    const group = (await listGroups()).find((g) => g.id === id);
    if (!group) notFound();
    members = await getGroupMembers(id);
    conversation = { ...group, other_id: "", username: "", display_name: group.name, avatar_path: null };
  }
  const { data: canPost } = await supabase.rpc("can_post", { conversation: id });
  return <Chat key={id} userId={user.id} conversation={conversation} canPost={canPost === true} members={members} />;
}
