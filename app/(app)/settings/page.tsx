import { SettingsPanel } from "@/components/profile/settings-panel";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Paramètres" };

export default async function SettingsPage() {
  const { profile } = await requireUser();
  return (
    <>
      <h1 className="text-2xl font-bold">Paramètres</h1>
      <SettingsPanel profile={profile} />
    </>
  );
}
