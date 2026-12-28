import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { Notice } from "@/components/ui";
import { login } from "../actions";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Connexion") });

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const t = await getT();
  const { error } = await searchParams;
  return (
    <>
      <h1 className="text-xl font-bold">{t("Connexion")}</h1>
      {error === "link" && <Notice kind="error">{t("Lien invalide ou expiré.")}</Notice>}
      <AuthForm
        action={login}
        submit={t("Se connecter")}
        inputs={[
          { name: "email", label: t("E-mail"), type: "email", autoComplete: "email" },
          { name: "password", label: t("Mot de passe"), type: "password", autoComplete: "current-password" },
        ]}
      />
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="text-brand">{t("Mot de passe oublié ?")}</Link>
        <Link href="/signup" className="text-brand">{t("Créer un compte")}</Link>
      </p>
    </>
  );
}
