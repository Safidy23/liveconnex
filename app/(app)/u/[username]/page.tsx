import { notFound, redirect } from "next/navigation";
import { MessageButton } from "@/components/contacts/message-button";
import { RelationActions } from "@/components/contacts/relation-actions";
import { RelationButton } from "@/components/contacts/relation-button";
import { CopyProfileLink } from "@/components/profile/copy-profile-link";
import { Cover } from "@/components/profile/cover";
import { ReportForm } from "@/components/profile/report-form";
import { Card } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import { username } from "@/lib/validations";
import type { Profile } from "@/types/database";
import { getT } from "@/lib/i18n/server";

export default async function PublicProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const t = await getT();
  const parsed = username.safeParse((await params).username);
  if (!parsed.success) notFound();
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from("profiles").select("*").eq("username", parsed.data).maybeSingle();
  if (!data) notFound();
  const person = data as Profile;
  if (person.id === user.id) redirect("/profile");
  const relations = await getRelations();
  const blocked = relations.blockedIds.includes(person.id);
  const friend = relations.friendIds.includes(person.id);
  const incoming = relations.incoming.find((r) => r.sender_id === person.id);
  const outgoing = relations.outgoing.find((r) => r.receiver_id === person.id);

  return (
    <Card className="overflow-hidden p-0! text-center">
      <Cover path={person.cover_path} />
      <div className="space-y-4 p-4 pt-0">
      <div className="relative mx-auto -mt-14 w-fit rounded-full border-4 border-surface bg-surface">
        <Avatar name={person.display_name} path={person.avatar_path} size={104} />
      </div>
      <div>
        <h1 className="text-xl font-bold">{person.display_name}</h1>
        <p className="text-fg-soft">@{person.username}</p>
      </div>
      {person.bio && <p className="whitespace-pre-wrap">{person.bio}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {!friend && <RelationActions id={person.id} relations={relations} />}
        {friend && (
          <RelationButton kind="remove" target={person.id} variant="secondary" confirmText={t("Retirer ce contact ?")}>{t("Retirer")}</RelationButton>
        )}
        {!blocked && (
          <RelationButton kind="block" target={person.id} variant="danger" confirmText={t("Bloquer cette personne ?")}>{t("Bloquer")}</RelationButton>
        )}
        {!blocked && (
          <MessageButton target={person.id} name={person.display_name} state={friend ? "friend" : incoming ? "incoming" : outgoing ? "outgoing" : "none"} />
        )}
      </div>
      {(incoming?.message || outgoing?.message) && (
        <p className="rounded-xl bg-muted px-3 py-2 text-sm break-words">« {incoming?.message || outgoing?.message} »</p>
      )}
      <CopyProfileLink username={person.username} />
      <ReportForm target={person.id} />
      </div>
    </Card>
  );
}
