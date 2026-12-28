import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { ConversationList } from "@/components/chat/conversation-list";
import { PageHeader } from "@/components/layout/page-header";
import { listConversations } from "@/lib/conversations";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Messages") });

export default async function MessagesPage() {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("Messages")} />
      <ConversationList items={await listConversations()} />
      <Link href="/messages/new" aria-label={t("Nouveau message")} className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] grid size-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-lg active:scale-95 md:right-8 md:bottom-8">
        <MessageSquarePlus aria-hidden />
      </Link>
    </>
  );
}
