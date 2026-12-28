import { Logo } from "@/components/layout/logo";
import { Notice } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Conditions d’utilisation") });

export default async function Terms() {
  const t = await getT();
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <Logo />
      <h1 className="text-2xl font-bold">{t("Conditions d’utilisation")}</h1>
      <Notice>{t("Projet de texte : à compléter et faire valider avant la mise en production.")}</Notice>
      <p>{t("Vous êtes responsable de votre compte et des contenus que vous envoyez.")}</p>
      <p>{t("Le harcèlement, le spam, l’usurpation d’identité et les contenus illégaux sont interdits.")}</p>
      <p>{t("Vous pouvez bloquer et signaler un utilisateur, et supprimer votre compte à tout moment.")}</p>
    </main>
  );
}
