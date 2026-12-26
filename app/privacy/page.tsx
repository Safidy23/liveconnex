import { Logo } from "@/components/layout/logo";
import { Notice } from "@/components/ui";

export const metadata = { title: "Confidentialité" };

export default function Privacy() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <Logo />
      <h1 className="text-2xl font-bold">Politique de confidentialité</h1>
      <Notice>Projet de texte : à compléter et faire valider avant la mise en production.</Notice>
      <p>Données traitées : adresse e-mail, profil (nom, identifiant, biographie, avatar), contacts, messages, pièces jointes, blocages et signalements.</p>
      <p>Hébergement : Supabase (données) et Vercel (application). Les échanges sont chiffrés en transit. Les messages ne sont pas chiffrés de bout en bout.</p>
      <p>Conservation : les messages sont conservés jusqu’à leur suppression. Supprimer votre compte depuis les Paramètres efface votre profil, vos conversations privées (pour les deux participants) et vos fichiers envoyés.</p>
    </main>
  );
}
