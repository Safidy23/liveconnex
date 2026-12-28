import { SettingsPanel } from "@/components/profile/settings-panel";
import { requireUser } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Paramètres") });

export default async function SettingsPage() {
  const t = await getT();
  const { profile } = await requireUser();
  return (
    <>
      <h1 className="text-2xl font-bold">{t("Paramètres")}</h1>
      <SettingsPanel profile={profile} />
    </>
  );
}
