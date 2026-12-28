import Link from "next/link";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationButton } from "@/components/contacts/relation-button";
import { PageHeader } from "@/components/layout/page-header";
import { Empty } from "@/components/ui";
import { getProfiles, getRelations } from "@/lib/relations";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Nouveau message") });

export default async function NewMessagePage() {
  const t = await getT();
  const { friendIds } = await getRelations();
  const profiles = await getProfiles(friendIds);
  return (
    <>
      <PageHeader title={t("Nouveau message")} subtitle={t("Choisissez un contact")} />
      {friendIds.length ? (
        <ul className="space-y-2">
          {[...profiles.values()].map((person) => (
            <PersonRow key={person.id} person={person} presence>
              <RelationButton kind="message" target={person.id}>{t("Écrire")}</RelationButton>
            </PersonRow>
          ))}
        </ul>
      ) : (
        <Empty title={t("Pas encore de contacts")}>
          <Link href="/people" className="text-brand">{t("Trouver des personnes")}</Link>
        </Empty>
      )}
    </>
  );
}
