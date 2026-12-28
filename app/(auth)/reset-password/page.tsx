import { AuthForm } from "@/components/layout/auth-form";
import { resetPassword } from "../actions";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Nouveau mot de passe") });

export default async function ResetPage() {
  const t = await getT();
  return (
    <>
      <h1 className="text-xl font-bold">{t("Nouveau mot de passe")}</h1>
      <AuthForm
        action={resetPassword}
        submit={t("Enregistrer")}
        inputs={[
          { name: "password", label: t("Nouveau mot de passe"), type: "password", autoComplete: "new-password" },
          { name: "confirm", label: t("Confirmation"), type: "password", autoComplete: "new-password" },
        ]}
      />
    </>
  );
}
