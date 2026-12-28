import { PageHeader } from "@/components/layout/page-header";
import { PrivacyForm } from "@/components/profile/privacy-form";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Confidentialité") });

export default async function PrivacySettingsPage() {
  const t = await getT();
  const { profile } = await requireUser();
  return (
    <>
      <PageHeader title={t("Confidentialité")} subtitle={t("Ce que les autres voient de vous")} />
      <PrivacyForm profile={profile} />
    </>
  );
}
