import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GroupPanel } from "@/components/group/group-panel";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass } from "@/components/ui";
import { getGroupMembers, listGroups } from "@/lib/groups";
import { getProfiles, getRelations } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Groupe") });

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const { id } = await params;
  const { supabase, user } = await requireUser();
  // RLS : seuls les membres voient le groupe et sa clé.
  const group = (await listGroups()).find((g) => g.id === id);
  if (!group) notFound();
  const [members, key, relations] = await Promise.all([
    getGroupMembers(id),
    supabase.from("group_keys").select("key").eq("conversation_id", id).maybeSingle(),
    getRelations(),
  ]);
  const inside = new Set(members.map((m) => m.id));
  const friends = await getProfiles(relations.friendIds.filter((f) => !inside.has(f)));

  return (
    <>
      <PageHeader title={group.name}>
        <Link href={`/messages/${id}`} className={buttonClass("secondary")}><ArrowLeft size={18} aria-hidden />{t("Discussion")}</Link>
      </PageHeader>
      <GroupPanel id={id} userId={user.id} accessKey={key.data?.key ?? ""} members={members} friends={[...friends.values()]} />
    </>
  );
}
