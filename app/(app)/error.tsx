"use client";

import { Button, Notice } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-3 p-4">
      <Notice kind="error">Une erreur est survenue. Vérifiez votre connexion et réessayez.</Notice>
      <Button onClick={reset}>Réessayer</Button>
    </div>
  );
}
