import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-4 text-center">
      <h1 className="text-2xl font-bold">{t("Page introuvable")}</h1>
      <Link href="/" className={buttonClass()}>{t("Retour à l’accueil")}</Link>
    </main>
  );
}
