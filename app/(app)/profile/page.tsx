import { PageHeader } from "@/components/layout/page-header";
import { AccountSecurity } from "@/components/profile/account-security";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Mon profil" };

export default async function ProfilePage() {
  const { supabase, user, profile } = await requireUser();
  const [contacts, files] = await Promise.all([
    supabase.from("friendships").select("*", { count: "exact", head: true }),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", user.id).not("attachment_path", "is", null),
  ]);
  const since = new Date(user.created_at).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  return (
    <>
      <PageHeader title="Mon profil" />
      <ProfileEditor profile={profile} since={since} stats={{ contacts: contacts.count ?? 0, files: files.count ?? 0 }} />
      <AccountSecurity email={user.email ?? ""} />
    </>
  );
}
