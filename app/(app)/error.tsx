"use client";

import { Button, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useT();
  return (
    <div className="space-y-3 p-4">
      <Notice kind="error">{t("Une erreur est survenue. Vérifiez votre connexion et réessayez.")}</Notice>
      <Button onClick={reset}>{t("Réessayer")}</Button>
    </div>
  );
}
