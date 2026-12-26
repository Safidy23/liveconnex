import Link from "next/link";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationButton } from "@/components/contacts/relation-button";
import { PageHeader } from "@/components/layout/page-header";
import { Empty } from "@/components/ui";
import { getProfiles, getRelations } from "@/lib/relations";

export const metadata = { title: "Nouveau message" };

export default async function NewMessagePage() {
  const { friendIds } = await getRelations();
  const profiles = await getProfiles(friendIds);
  return (
    <>
      <PageHeader title="Nouveau message" subtitle="Choisissez un contact" />
      {friendIds.length ? (
        <ul className="space-y-2">
          {[...profiles.values()].map((person) => (
            <PersonRow key={person.id} person={person} presence>
              <RelationButton kind="message" target={person.id}>Écrire</RelationButton>
            </PersonRow>
          ))}
        </ul>
      ) : (
        <Empty title="Pas encore de contacts">
          <Link href="/people" className="text-brand">Trouver des personnes</Link>
        </Empty>
      )}
    </>
  );
}
