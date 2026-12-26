import { Logo } from "@/components/layout/logo";
import { Notice } from "@/components/ui";

export const metadata = { title: "Conditions d’utilisation" };

export default function Terms() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <Logo />
      <h1 className="text-2xl font-bold">Conditions d’utilisation</h1>
      <Notice>Projet de texte : à compléter et faire valider avant la mise en production.</Notice>
      <p>Vous êtes responsable de votre compte et des contenus que vous envoyez.</p>
      <p>Le harcèlement, le spam, l’usurpation d’identité et les contenus illégaux sont interdits.</p>
      <p>Vous pouvez bloquer et signaler un utilisateur, et supprimer votre compte à tout moment.</p>
    </main>
  );
}
