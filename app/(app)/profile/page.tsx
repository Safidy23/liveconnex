import { PageHeader } from "@/components/layout/page-header";
import { AccountSecurity } from "@/components/profile/account-security";
import { CopyProfileLink } from "@/components/profile/copy-profile-link";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { requireUser } from "@/lib/supabase/server";
import { getLocale, getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/i18n";

export const generateMetadata = async () => ({ title: (await getT())("Mon profil") });

export default async function ProfilePage() {
  const t = await getT();
  const { supabase, user, profile } = await requireUser();
  const [contacts, files] = await Promise.all([
    supabase.from("friendships").select("*", { count: "exact", head: true }),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", user.id).not("attachment_path", "is", null),
  ]);
  const since = formatDate(await getLocale(), user.created_at, "month");
  return (
    <>
      <PageHeader title={t("Mon profil")} />
      <ProfileEditor profile={profile} since={since} stats={{ contacts: contacts.count ?? 0, files: files.count ?? 0 }} />
      <CopyProfileLink username={profile.username} />
      <AccountSecurity email={user.email ?? ""} />
    </>
  );
}
