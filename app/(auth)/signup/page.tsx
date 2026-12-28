import Link from "next/link";
import { AuthForm } from "@/components/layout/auth-form";
import { signup } from "../actions";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Inscription") });

export default async function SignupPage() {
  const t = await getT();
  return (
    <>
      <h1 className="text-xl font-bold">{t("Créer un compte")}</h1>
      <AuthForm
        action={signup}
        submit={t("S’inscrire")}
        inputs={[
          { name: "display_name", label: t("Nom affiché"), autoComplete: "name" },
          { name: "username", label: t("Nom d’utilisateur (sans espaces, ex. jean_rakoto)"), autoComplete: "username" },
          { name: "email", label: t("E-mail"), type: "email", autoComplete: "email" },
          { name: "password", label: t("Mot de passe (8 caractères min.)"), type: "password", autoComplete: "new-password" },
        ]}
      />
      <p className="text-sm text-fg-soft">
        {t("En vous inscrivant, vous acceptez les")}{" "}<Link href="/terms" className="text-brand">{t("conditions")}</Link>{" "}{t("et la")}{" "}
        <Link href="/privacy" className="text-brand">{t("politique de confidentialité")}</Link>.
      </p>
      <p className="text-sm"><Link href="/login" className="text-brand">{t("J’ai déjà un compte")}</Link></p>
    </>
  );
}
