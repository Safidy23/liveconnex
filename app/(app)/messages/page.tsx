import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { Messenger } from "@/components/chat/messenger";
import { PageHeader } from "@/components/layout/page-header";
import { listConversations } from "@/lib/conversations";
import { getProfiles, getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Messages") });

export default async function MessagesPage() {
  const t = await getT();
  const { user } = await requireUser();
  const [conversations, relations] = await Promise.all([listConversations(), getRelations()]);
  const profiles = await getProfiles(relations.friendIds.slice(0, 40));
  return (
    <>
      <PageHeader title={t("Messages")} />
      <Messenger userId={user.id} conversations={conversations} friends={[...profiles.values()]} />
      <Link href="/messages/new" aria-label={t("Nouveau message")} className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] grid size-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-lg active:scale-95 md:right-8 md:bottom-8">
        <MessageSquarePlus aria-hidden />
      </Link>
    </>
  );
}
