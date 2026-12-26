import { UserRoundSearch } from "lucide-react";
import Link from "next/link";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationActions } from "@/components/contacts/relation-actions";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass, Empty } from "@/components/ui";
import { getProfiles, getRelations } from "@/lib/relations";

export const metadata = { title: "Contacts" };

export default async function ContactsPage() {
  const relations = await getRelations();
  const { friendIds, incoming, outgoing, blockedIds } = relations;
  const profiles = await getProfiles([...friendIds, ...incoming.map((r) => r.sender_id), ...outgoing.map((r) => r.receiver_id), ...blockedIds]);

  const section = (title: string, ids: string[], presence = false) =>
    ids.length > 0 && (
      <section className="space-y-2">
        <h2 className="font-bold">{title} <span className="text-fg-soft">({ids.length})</span></h2>
        <ul className="space-y-2">
          {ids.map((id) => {
            const person = profiles.get(id);
            return person && (
              <PersonRow key={id} person={person} presence={presence}>
                <RelationActions id={id} relations={relations} />
              </PersonRow>
            );
          })}
        </ul>
      </section>
    );

  return (
    <>
      <PageHeader title="Contacts">
        <Link href="/people" className={buttonClass()}><UserRoundSearch size={18} aria-hidden /> Ajouter</Link>
      </PageHeader>
      {section("Demandes reçues", incoming.map((r) => r.sender_id))}
      {section("Mes contacts", friendIds, true)}
      {section("Demandes envoyées", outgoing.map((r) => r.receiver_id))}
      {section("Bloqués", blockedIds)}
      {!friendIds.length && !incoming.length && !outgoing.length && <Empty title="Pas encore de contacts">Recherchez une personne pour l’ajouter.</Empty>}
    </>
  );
}
