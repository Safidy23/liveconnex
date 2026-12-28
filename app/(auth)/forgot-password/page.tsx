import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { forgotPassword } from "../actions";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Mot de passe oublié") });

export default async function ForgotPage() {
  const t = await getT();
  return (
    <>
      <h1 className="text-xl font-bold">{t("Mot de passe oublié")}</h1>
      <AuthForm action={forgotPassword} submit={t("Envoyer le lien")} inputs={[{ name: "email", label: t("E-mail"), type: "email", autoComplete: "email" }]} />
      <p className="text-sm"><Link href="/login" className="text-brand">{t("Retour à la connexion")}</Link></p>
    </>
  );
}
