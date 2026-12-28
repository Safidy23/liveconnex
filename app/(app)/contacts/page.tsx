import { Search } from "lucide-react";
import Link from "next/link";
import { FriendList } from "@/components/contacts/friend-list";
import { PersonCard } from "@/components/contacts/person-card";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationActions } from "@/components/contacts/relation-actions";
import { SuggestionCard } from "@/components/contacts/suggestion-card";
import { InviteCard } from "@/components/feed/invite-card";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass, cn, Empty, inputClass } from "@/components/ui";
import { cleanSearch, getMutualCounts, getProfiles, getRelations, getSuggestions, SUMMARY } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { ProfileSummary } from "@/types/database";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Contacts") });

const LIST = "space-y-4";

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const t = await getT();
  const params = await searchParams;
  const q = cleanSearch(params.q ?? "");
  const searching = q.length >= 2;
  const { supabase, user, profile } = await requireUser();
  const relations = await getRelations();
  const { friendIds, incoming, outgoing, blockedIds } = relations;

  const tabs = [
    { id: "friends", label: t("Amis"), count: friendIds.length },
    { id: "requests", label: t("Demandes"), count: incoming.length },
    { id: "suggestions", label: t("Suggestions"), count: 0 },
    ...(blockedIds.length ? [{ id: "blocked", label: t("Bloqués"), count: blockedIds.length }] : []),
  ];
  const fallback = incoming.length ? "requests" : friendIds.length ? "friends" : "suggestions";
  const tab = tabs.some((x) => x.id === params.tab) ? params.tab : fallback;

  let results: ProfileSummary[] = [];
  if (searching) {
    const { data, error } = await supabase
      .from("profiles")
      .select(SUMMARY)
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      .neq("id", user.id)
      .order("username")
      .limit(20);
    if (error) throw new Error(t("Recherche impossible"));
    results = data as ProfileSummary[];
  }

  const ids = searching
    ? results.map((p) => p.id)
    : tab === "friends" ? friendIds
    : tab === "blocked" ? blockedIds
    : tab === "requests" ? [...incoming.map((r) => r.sender_id), ...outgoing.map((r) => r.receiver_id)]
    : [];
  const [profiles, mutual, suggestions] = await Promise.all([
    getProfiles(searching ? [] : ids),
    getMutualCounts(tab === "blocked" && !searching ? [] : ids),
    !searching && tab === "suggestions" ? getSuggestions(relations) : [],
  ]);
  const note = (count = 0) => (count ? t(count > 1 ? "{count} amis en commun" : "{count} ami en commun", { count }) : undefined);
  const people = (list: string[]) => list.flatMap((id) => profiles.get(id) ?? []);

  return (
    <>
      <PageHeader title={t("Contacts")} />
      <form action="/contacts" role="search" className="flex gap-2">
        <input key={q} type="search" name="q" defaultValue={q} minLength={2} required enterKeyHint="search" placeholder={t("Rechercher une personne")} aria-label={t("Rechercher une personne")} className={inputClass} />
        <button className={buttonClass("primary", "min-h-12")} aria-label={t("Rechercher")}><Search size={20} aria-hidden /></button>
      </form>

      <nav aria-label={t("Contacts")} className="flex flex-wrap gap-2">
        {tabs.map((x) => {
          const active = !searching && x.id === tab;
          return (
            <Link key={x.id} href={`/contacts?tab=${x.id}`} aria-current={active ? "page" : undefined} className={cn("flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold", active ? "bg-brand text-on-brand" : "border border-line bg-surface")}>
              {x.label}
              {x.count > 0 && <span className={cn("rounded-full px-1.5 text-xs", active ? "bg-on-brand/20" : x.id === "requests" ? "bg-danger text-white" : "bg-muted text-fg-soft")}>{x.count}</span>}
            </Link>
          );
        })}
      </nav>

      {searching ? (
        results.length ? (
          <ul className="space-y-2">
            {results.map((p) => (
              <PersonRow flat key={p.id} person={p} note={note(mutual.get(p.id))}>
                <RelationActions id={p.id} relations={relations} />
              </PersonRow>
            ))}
          </ul>
        ) : (
          <Empty title={t("Aucun résultat")}>{t("Essayez un autre nom.")}</Empty>
        )
      ) : tab === "friends" ? (
        friendIds.length ? (
          <FriendList friends={people(friendIds).map((p) => ({ ...p, note: note(mutual.get(p.id)) }))} />
        ) : (
          <Empty title={t("Pas encore de contacts")}>{t("Recherchez une personne pour l’ajouter.")}</Empty>
        )
      ) : tab === "requests" ? (
        <>
          {incoming.length ? (
            <section className="space-y-2">
              <h2 className="font-bold">{t("Demandes reçues")} <span className="text-fg-soft">({incoming.length})</span></h2>
              <ul className={LIST}>
                {people(incoming.map((r) => r.sender_id)).map((p) => (
                  <PersonCard key={p.id} person={p} note={note(mutual.get(p.id))} message={incoming.find((r) => r.sender_id === p.id)?.message}>
                    <RelationActions id={p.id} relations={relations} block />
                  </PersonCard>
                ))}
              </ul>
            </section>
          ) : (
            <Empty title={t("Aucune demande reçue")}>{t("Les nouvelles demandes apparaîtront ici.")}</Empty>
          )}
          {outgoing.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-bold">{t("Demandes envoyées")} <span className="text-fg-soft">({outgoing.length})</span></h2>
              <ul className={LIST}>
                {people(outgoing.map((r) => r.receiver_id)).map((p) => (
                  <PersonCard key={p.id} person={p} note={note(mutual.get(p.id))}>
                    <RelationActions id={p.id} relations={relations} block />
                  </PersonCard>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : tab === "suggestions" ? (
        <>
          {suggestions.length ? (
            <section className="space-y-2">
              <h2 className="font-bold">{t("Personnes que vous pourriez connaître")}</h2>
              <ul className={LIST}>
                {suggestions.map((p) => <SuggestionCard key={p.id} person={p} note={note(p.mutual)} />)}
              </ul>
            </section>
          ) : (
            <Empty title={t("Aucune suggestion pour le moment")}>{t("Invitez vos proches à vous rejoindre.")}</Empty>
          )}
          <InviteCard username={profile.username} />
        </>
      ) : (
        <ul className="space-y-2">
          {people(blockedIds).map((p) => (
            <PersonRow flat key={p.id} person={p}>
              <RelationActions id={p.id} relations={relations} />
            </PersonRow>
          ))}
        </ul>
      )}
    </>
  );
}
