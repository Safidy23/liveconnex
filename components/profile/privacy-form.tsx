"use client";

import { useActionState } from "react";
import { updatePrivacy } from "@/app/(app)/actions";
import { Button, Card, Notice } from "@/components/ui";
import type { Profile } from "@/types/database";
import { useT } from "@/lib/i18n/client";

const options = [
  ["show_presence", "Montrer à mes contacts quand je suis en ligne"],
  ["read_receipts", "Envoyer les accusés de lecture (« vu »)"],
  ["notify_messages", "Me notifier des nouveaux messages"],
] as const;

export function PrivacyForm({ profile }: { profile: Profile }) {
  const t = useT();
  const [state, save, saving] = useActionState(updatePrivacy, null);
  return (
    <Card>
      <form action={save} className="space-y-2" key={options.map(([k]) => String(profile[k])).join()}>
        <h2 className="font-bold">{t("Confidentialité et notifications")}</h2>
        {options.map(([name, label]) => (
          <label key={name} className="flex min-h-12 items-center justify-between gap-3">
            {t(label)}
            <input type="checkbox" name={name} defaultChecked={profile[name]} className="size-6 shrink-0 accent-[var(--brand)]" />
          </label>
        ))}
        {state?.error && <Notice kind="error">{t(state.error)}</Notice>}
        {state?.success && <Notice>{t(state.success)}</Notice>}
        <Button type="submit" disabled={saving}>{t("Enregistrer")}</Button>
      </form>
    </Card>
  );
}
