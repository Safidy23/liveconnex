"use client";

import { Bell, CheckCheck, Radio, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, cn, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/types/database";

type Setting = "show_presence" | "read_receipts" | "notify_messages";

const options: { name: Setting; icon: LucideIcon; title: string; detail: string }[] = [
  { name: "show_presence", icon: Radio, title: "Statut en ligne", detail: "Montrer à mes contacts quand je suis en ligne" },
  { name: "read_receipts", icon: CheckCheck, title: "Accusés de lecture", detail: "Envoyer les accusés de lecture (« vu »)" },
  { name: "notify_messages", icon: Bell, title: "Alertes de messages", detail: "Me notifier des nouveaux messages" },
];

/** Interrupteurs enregistrés dès qu'on les touche. */
export function PrivacyForm({ profile }: { profile: Profile }) {
  const t = useT();
  const router = useRouter();
  const [values, setValues] = useState(() => ({ show_presence: profile.show_presence, read_receipts: profile.read_receipts, notify_messages: profile.notify_messages }));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle(name: Setting) {
    const next = !values[name];
    setValues((v) => ({ ...v, [name]: next }));
    setBusy(true);
    const { error } = await createClient().from("profiles").update({ [name]: next }).eq("id", profile.id).select("id").single();
    setBusy(false);
    setFailed(!!error);
    if (error) return setValues((v) => ({ ...v, [name]: !next }));
    router.refresh();
  }

  return (
    <Card className="space-y-1">
      <h2 className="font-bold">{t("Confidentialité et notifications")}</h2>
      {options.map(({ name, icon: Icon, title, detail }) => (
        <button key={name} type="button" role="switch" aria-checked={values[name]} disabled={busy} onClick={() => void toggle(name)} className="flex min-h-16 w-full items-center gap-3 rounded-xl text-left hover:bg-muted">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/12 text-brand"><Icon size={20} aria-hidden /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t(title)}</span>
            <span className="block text-sm text-fg-soft">{t(detail)}</span>
          </span>
          <span aria-hidden className={cn("flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition", values[name] ? "bg-brand" : "bg-line")}>
            <span className={cn("size-6 rounded-full bg-white shadow transition", values[name] && "translate-x-5")} />
          </span>
        </button>
      ))}
      {failed && <Notice kind="error">{t("Mise à jour impossible.")}</Notice>}
    </Card>
  );
}
