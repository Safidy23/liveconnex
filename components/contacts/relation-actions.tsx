import { RelationButton } from "./relation-button";
import type { getRelations } from "@/lib/relations";

type Relations = Awaited<ReturnType<typeof getRelations>>;

export function RelationActions({ id, relations }: { id: string; relations: Relations }) {
  const incoming = relations.incoming.find((r) => r.sender_id === id);
  const outgoing = relations.outgoing.find((r) => r.receiver_id === id);
  if (relations.blockedIds.includes(id)) return <RelationButton kind="unblock" target={id} variant="secondary">Débloquer</RelationButton>;
  if (relations.friendIds.includes(id)) return <RelationButton kind="message" target={id}>Message</RelationButton>;
  if (incoming)
    return (
      <>
        <RelationButton kind="accept" target={incoming.id}>Accepter</RelationButton>
        <RelationButton kind="cancel" target={incoming.id} variant="secondary">Refuser</RelationButton>
      </>
    );
  if (outgoing) return <RelationButton kind="cancel" target={outgoing.id} variant="secondary">Annuler la demande</RelationButton>;
  return <RelationButton kind="request" target={id}>Ajouter</RelationButton>;
}
