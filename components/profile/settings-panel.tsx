"use client";

import { useTheme } from "next-themes";
import { useActionState, useSyncExternalStore } from "react";
import { deleteAccount, logout } from "@/app/(app)/actions";
import { Button, Card, Field, Notice } from "@/components/ui";
import type { Profile } from "@/types/database";
import { PrivacyForm } from "./privacy-form";

const noop = () => () => {};

export function SettingsPanel({ profile }: { profile: Profile }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [removal, remove, removing] = useActionState(deleteAccount, null);

  return (
    <>
      <Card className="space-y-2">
        <h2 className="font-bold">Apparence</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Thème">
          {[["light", "Clair"], ["dark", "Sombre"], ["system", "Système"]].map(([value, label]) => (
            <Button key={value} variant={mounted && theme === value ? "primary" : "secondary"} aria-pressed={mounted && theme === value} onClick={() => setTheme(value)}>
              {label}
            </Button>
          ))}
        </div>
      </Card>
      <PrivacyForm profile={profile} />
      <Card className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void logout("local")}>Se déconnecter</Button>
        <Button variant="secondary" onClick={() => void logout("global")}>Déconnecter tous les appareils</Button>
      </Card>
      <Card>
        <form action={remove} className="space-y-3">
          <h2 className="font-bold text-danger">Supprimer mon compte</h2>
          <p className="text-sm text-fg-soft">Définitif : profil, fichiers et conversations privées sont effacés, y compris pour vos interlocuteurs.</p>
          <Field label="Tapez SUPPRIMER pour confirmer" name="confirm" autoComplete="off" required />
          {removal?.error && <Notice kind="error">{removal.error}</Notice>}
          <Button type="submit" variant="danger" disabled={removing}>Supprimer définitivement</Button>
        </form>
      </Card>
    </>
  );
}
