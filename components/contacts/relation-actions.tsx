import { RelationButton } from "./relation-button";
import type { getRelations } from "@/lib/relations";
import { getT } from "@/lib/i18n/server";

type Relations = Awaited<ReturnType<typeof getRelations>>;

export async function RelationActions({ id, relations, block }: { id: string; relations: Relations; block?: boolean }) {
  const t = await getT();
  const incoming = relations.incoming.find((r) => r.sender_id === id);
  const outgoing = relations.outgoing.find((r) => r.receiver_id === id);
  if (relations.blockedIds.includes(id)) return <RelationButton block={block} kind="unblock" target={id} variant="secondary">{t("Débloquer")}</RelationButton>;
  if (relations.friendIds.includes(id)) return <RelationButton block={block} kind="message" target={id}>{t("Message")}</RelationButton>;
  if (incoming)
    return (
      <>
        <RelationButton block={block} kind="accept" target={incoming.id}>{t("Accepter")}</RelationButton>
        <RelationButton block={block} kind="cancel" target={incoming.id} variant="secondary">{t("Refuser")}</RelationButton>
      </>
    );
  if (outgoing) return <RelationButton block={block} kind="cancel" target={outgoing.id} variant="secondary">{t("Annuler la demande")}</RelationButton>;
  return <RelationButton block={block} kind="request" target={id}>{t("Ajouter")}</RelationButton>;
}
