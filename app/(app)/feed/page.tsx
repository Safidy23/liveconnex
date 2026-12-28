import { FolderOpen, MessageSquarePlus, Search, UserRoundSearch, UsersRound } from "lucide-react";
import Link from "next/link";
import { ConversationList } from "@/components/chat/conversation-list";
import { ContactStrip } from "@/components/contacts/contact-strip";
import { InviteCard } from "@/components/feed/invite-card";
import { PostFeed } from "@/components/feed/post-feed";
import { StoryBar } from "@/components/story/story-bar";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationActions } from "@/components/contacts/relation-actions";
import { Card } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { listConversations } from "@/lib/conversations";
import { getProfiles, getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import { getLocale, getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Accueil") });

const shortcuts = [
  { href: "/messages/new", label: "Écrire", icon: MessageSquarePlus },
  { href: "/people", label: "Rechercher", icon: UserRoundSearch },
  { href: "/contacts", label: "Contacts", icon: UsersRound },
  { href: "/library", label: "Fichiers", icon: FolderOpen },
];

function Title({ children, href, link }: { children: React.ReactNode; href: string; link: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="font-bold">{children}</h2>
      <Link href={href} className="py-2 text-sm font-semibold text-brand">{link}</Link>
    </div>
  );
}

export default async function HomePage() {
  const t = await getT();
  const { profile } = await requireUser();
  const [conversations, relations] = await Promise.all([listConversations(), getRelations()]);
  const { friendIds, incoming } = relations;
  const profiles = await getProfiles([...friendIds.slice(0, 20), ...incoming.slice(0, 3).map((r) => r.sender_id)]);
  const unread = conversations.reduce((total, c) => total + Number(c.unread), 0);
  const today = formatDate(await getLocale(), new Date(), "full");
  const summary = unread ? t(unread > 1 ? "{count} messages non lus" : "{count} message non lu", { count: unread }) : t("Vous êtes à jour");

  const me = { id: profile.id, username: profile.username, display_name: profile.display_name, avatar_path: profile.avatar_path };

  return (
    <>
      <Card className="overflow-hidden p-0!">
        <div className="bg-gradient-to-br from-[#b92f08] to-[#e8620c] p-4 text-white">
          <div className="flex items-center gap-3">
            <Link href="/profile" aria-label={t("Mon profil")} className="rounded-full border-2 border-white/80">
              <Avatar name={profile.display_name} path={profile.avatar_path} size={52} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white/90 first-letter:uppercase">{today}</p>
              <h1 className="truncate text-xl font-bold">{t("Bonjour,")}{" "}{profile.display_name}</h1>
              <p className="text-sm text-white/90">{summary}</p>
            </div>
          </div>
          <form action="/people" role="search" className="mt-4 flex items-center gap-2 rounded-full bg-white px-4 text-[#76615a]">
            <Search size={18} aria-hidden />
            <input type="search" name="q" required minLength={2} enterKeyHint="search" placeholder={t("Rechercher une personne")} aria-label={t("Rechercher une personne")} className="min-h-11 w-full bg-transparent text-base text-[#221714] outline-none placeholder:text-[#76615a]" />
          </form>
        </div>
        <ul className="grid grid-cols-4 py-3">
          {shortcuts.map(({ href, label, icon: Icon }) => (
            <li key={label}>
              <Link href={href} className="flex flex-col items-center gap-1 text-xs font-medium active:scale-95">
                <span className="grid size-12 place-items-center rounded-full bg-brand/12 text-brand"><Icon size={22} strokeWidth={1.75} aria-hidden /></span>
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </Card>

      <StoryBar me={me} />

      {incoming.length > 0 && (
        <section className="space-y-2">
          <Title href="/contacts" link={t("Tout voir")}>{t("Demandes reçues (")}{incoming.length})</Title>
          <ul className="space-y-2">
            {incoming.slice(0, 3).map((r) => {
              const person = profiles.get(r.sender_id);
              return person && (
                <PersonRow key={r.id} person={person}>
                  <RelationActions id={person.id} relations={relations} />
                </PersonRow>
              );
            })}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <Title href="/contacts" link={t(friendIds.length > 1 ? "{count} contacts" : "{count} contact", { count: friendIds.length })}>{t("Mes contacts")}</Title>
        <Card className="p-0!">
          <ContactStrip people={friendIds.slice(0, 20).flatMap((id) => profiles.get(id) ?? [])} />
        </Card>
      </section>

      <section className="space-y-2">
        <Title href="/messages" link={t("Tout voir")}>{t("Conversations récentes")}</Title>
        <ConversationList items={conversations.slice(0, 3)} />
      </section>

      <InviteCard username={profile.username} />
      <PostFeed me={me} />
    </>
  );
}
