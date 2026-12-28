"use client";

import { useTheme } from "next-themes";
import { useActionState, useSyncExternalStore } from "react";
import { deleteAccount, logout } from "@/app/(app)/actions";
import { Button, Card, Field, Notice } from "@/components/ui";
import type { Profile } from "@/types/database";
import { PrivacyForm } from "./privacy-form";
import { useT } from "@/lib/i18n/client";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

const noop = () => () => {};

export function SettingsPanel({ profile }: { profile: Profile }) {
  const t = useT();
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [removal, remove, removing] = useActionState(deleteAccount, null);

  return (
    <>
      <Card className="space-y-2">
        <h2 className="font-bold">{t("Apparence")}</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Thème")}>
          {[["light", t("Clair")], ["dark", t("Sombre")], ["system", t("Système")]].map(([value, label]) => (
            <Button key={value} variant={mounted && theme === value ? "primary" : "secondary"} aria-pressed={mounted && theme === value} onClick={() => setTheme(value)}>
              {label}
            </Button>
          ))}
        </div>
      </Card>
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">{t("Langue")}</h2>
        <LanguageSwitcher />
      </Card>
      <PrivacyForm profile={profile} />
      <Card className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void logout("local")}>{t("Se déconnecter")}</Button>
        <Button variant="secondary" onClick={() => void logout("global")}>{t("Déconnecter tous les appareils")}</Button>
      </Card>
      <Card>
        <form action={remove} className="space-y-3">
          <h2 className="font-bold text-danger">{t("Supprimer mon compte")}</h2>
          <p className="text-sm text-fg-soft">{t("Définitif : profil, fichiers et conversations privées sont effacés, y compris pour vos interlocuteurs.")}</p>
          <Field label={t("Tapez SUPPRIMER pour confirmer")} name="confirm" autoComplete="off" required />
          {removal?.error && <Notice kind="error">{t(removal.error)}</Notice>}
          <Button type="submit" variant="danger" disabled={removing}>{t("Supprimer définitivement")}</Button>
        </form>
      </Card>
    </>
  );
}
