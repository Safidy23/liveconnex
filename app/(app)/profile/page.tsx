import { ProfileForm } from "@/components/profile/profile-form";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Mon profil" };

export default async function ProfilePage() {
  const { profile } = await requireUser();
  return (
    <>
      <h1 className="text-2xl font-bold">Mon profil</h1>
      <Card><ProfileForm profile={profile} /></Card>
    </>
  );
}
