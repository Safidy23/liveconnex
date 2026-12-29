import { notFound } from "next/navigation";
import { Chat } from "@/components/chat/chat";
import { getConversationStates, listConversations } from "@/lib/conversations";
import { getGroupMembers, getGroupPhotos, listGroups } from "@/lib/groups";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Conversation") });

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await requireUser();
  // RLS + liste filtrée : un non-membre obtient une 404.
  let conversation = (await listConversations()).find((c) => c.id === id);
  let members: Awaited<ReturnType<typeof getGroupMembers>> | undefined;
  if (!conversation) {
    const group = (await listGroups()).find((g) => g.id === id);
    if (!group) notFound();
    members = await getGroupMembers(id);
    const photo = (await getGroupPhotos()).get(id) ?? null;
    conversation = { ...group, other_id: "", username: "", display_name: group.name, avatar_path: photo };
  }
  const { data: canPost } = await supabase.rpc("can_post", { conversation: id });
  const me = { id: profile.id, username: profile.username, display_name: profile.display_name, avatar_path: profile.avatar_path };
  const archived = (await getConversationStates()).get(id)?.archived ?? false;
  return <Chat key={id} archived={archived} me={me} userId={user.id} conversation={conversation} canPost={canPost === true} members={members} />;
}
