import { Logo } from "@/components/layout/logo";
import { Notice } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export const generateMetadata = async () => ({ title: (await getT())("Confidentialité") });

export default async function Privacy() {
  const t = await getT();
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <Logo />
      <h1 className="text-2xl font-bold">{t("Politique de confidentialité")}</h1>
      <Notice>{t("Projet de texte : à compléter et faire valider avant la mise en production.")}</Notice>
      <p>{t("Données traitées : adresse e-mail, profil (nom, identifiant, biographie, avatar), contacts, messages, pièces jointes, blocages et signalements.")}</p>
      <p>{t("Hébergement : Supabase (données) et Vercel (application). Les échanges sont chiffrés en transit. Les messages ne sont pas chiffrés de bout en bout.")}</p>
      <p>{t("Conservation : les messages sont conservés jusqu’à leur suppression. Supprimer votre compte depuis les Paramètres efface votre profil, vos conversations privées (pour les deux participants) et vos fichiers envoyés.")}</p>
    </main>
  );
}
