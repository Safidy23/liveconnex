import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { ConversationList } from "@/components/chat/conversation-list";
import { PageHeader } from "@/components/layout/page-header";
import { listConversations } from "@/lib/conversations";

export const metadata = { title: "Messages" };

export default async function MessagesPage() {
  return (
    <>
      <PageHeader title="Messages" />
      <ConversationList items={await listConversations()} />
      <Link href="/messages/new" aria-label="Nouveau message" className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] grid size-14 place-items-center rounded-2xl bg-brand text-on-brand shadow-lg active:scale-95 md:right-8 md:bottom-8">
        <MessageSquarePlus aria-hidden />
      </Link>
    </>
  );
}
