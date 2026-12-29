import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { Messenger } from "@/components/chat/messenger";
import { PageHeader } from "@/components/layout/page-header";
import { getConversationStates, listConversations } from "@/lib/conversations";
import { getGroupPhotos, getNicknames, listGroups } from "@/lib/groups";
import { getProfiles, getRelations } from "@/lib/relations";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Messages") });

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ tab?: string; key?: string }> }) {
  const t = await getT();
  const params = await searchParams;
  const key = (params.key ?? "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 20).toUpperCase();
  const [direct, groups, relations, photos, nicknames, states] = await Promise.all([listConversations(), listGroups(), getRelations(), getGroupPhotos(), getNicknames(), getConversationStates()]);
  const profiles = await getProfiles(relations.friendIds);
  const conversations = [
    ...direct.map((c) => ({ ...c, display_name: nicknames.get(`${c.id}:${c.other_id}`) ?? c.display_name })),
    ...groups.map((g) => ({ ...g, other_id: "", username: "", display_name: g.name, avatar_path: photos.get(g.id) ?? null, group: true })),
  ]
    .filter((c) => !states.get(c.id)?.hidden)
    .map((c) => ({ ...c, archived: states.get(c.id)?.archived ?? false }))
    .sort((a, b) => Date.parse(b.last_at) - Date.parse(a.last_at));
  return (
    <>
      <PageHeader title={t("Messages")} />
      <Messenger conversations={conversations} friends={[...profiles.values()]} initial={params.tab === "groups" ? "groups" : "all"} accessKey={key} />
      <Link href="/messages/new" aria-label={t("Nouveau message")} className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] grid size-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-lg active:scale-95 md:right-8 md:bottom-8">
        <MessageSquarePlus aria-hidden />
      </Link>
    </>
  );
}
