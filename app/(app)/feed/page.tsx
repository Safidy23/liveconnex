import { Bell, Files, MessageSquare, Users } from "lucide-react";
import Link from "next/link";
import { ConversationList } from "@/components/chat/conversation-list";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/ui";
import { listConversations } from "@/lib/conversations";
import { getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Accueil" };

export default async function HomePage() {
  const { profile } = await requireUser();
  const [conversations, { incoming, friendIds }] = await Promise.all([listConversations(), getRelations()]);
  const unread = conversations.reduce((total, c) => total + Number(c.unread), 0);
  const tiles = [
    { href: "/messages", label: "Messages non lus", value: unread, icon: MessageSquare },
    { href: "/contacts", label: "Contacts", value: friendIds.length, icon: Users },
    { href: "/contacts", label: "Demandes reçues", value: incoming.length, icon: Bell },
    { href: "/library", label: "Fichiers partagés", value: null, icon: Files },
  ];
  return (
    <>
      <PageHeader title={`Bonjour ${profile.display_name}`} subtitle="Connecter. Communiquer. Partager." />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(({ href, label, value, icon: Icon }) => (
          <li key={label}>
            <Link href={href} className="flex h-full flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm transition hover:border-brand active:scale-[0.98]">
              <span className="grid size-10 place-items-center rounded-xl bg-brand/12 text-brand"><Icon size={20} strokeWidth={1.75} aria-hidden /></span>
              <span>
                {value !== null && <span className="block text-2xl font-bold">{value}</span>}
                <span className="text-sm text-fg-soft">{label}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <section className="space-y-2">
        <h2 className="font-bold">Conversations récentes</h2>
        <ConversationList items={conversations.slice(0, 5)} />
      </section>
      <Notice>Le fil d’actualité (publications, commentaires) arrivera dans la version 2.</Notice>
    </>
  );
}
