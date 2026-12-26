import { PageHeader } from "@/components/layout/page-header";
import { PrivacyForm } from "@/components/profile/privacy-form";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Confidentialité" };

export default async function PrivacySettingsPage() {
  const { profile } = await requireUser();
  return (
    <>
      <PageHeader title="Confidentialité" subtitle="Ce que les autres voient de vous" />
      <PrivacyForm profile={profile} />
    </>
  );
}
