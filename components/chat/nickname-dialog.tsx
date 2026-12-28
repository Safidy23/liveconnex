"use client";

import { X } from "lucide-react";
import { forwardRef, useState } from "react";
import { Button, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";

type Props = {
  conversationId: string;
  people: Pick<ProfileSummary, "id" | "display_name" | "avatar_path">[];
  nicknames: Record<string, string>;
  onSaved: (userId: string, nickname: string) => void;
};

/** Pseudos propres à une discussion, visibles par tous ses membres. */
export const NicknameDialog = forwardRef<HTMLDialogElement, Props>(function NicknameDialog({ conversationId, people, nicknames, onSaved }, ref) {
  const t = useT();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function save(userId: string) {
    const nickname = (drafts[userId] ?? "").trim();
    setBusy(userId);
    setError("");
    const { error } = await createClient().rpc("set_nickname", { conversation: conversationId, member: userId, nickname });
    setBusy("");
    if (error) return setError(t(error.code === "PGRST202" ? "Les pseudos ne sont pas encore activés." : "Action impossible."));
    onSaved(userId, nickname);
    setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== userId)));
  }

  return (
    <dialog ref={ref} aria-label={t("Pseudos")} className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-surface p-4 text-fg backdrop:bg-black/50">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">{t("Pseudos")}</h2>
          <form method="dialog">
            <button aria-label={t("Fermer")} className="grid size-10 place-items-center rounded-full hover:bg-muted"><X size={18} aria-hidden /></button>
          </form>
        </div>
        <p className="text-sm text-fg-soft">{t("Visibles par toutes les personnes de cette discussion.")}</p>
        {error && <Notice kind="error">{error}</Notice>}
        <ul className="max-h-[60vh] space-y-3 overflow-y-auto">
          {people.map((person) => {
            const value = drafts[person.id] ?? nicknames[person.id] ?? "";
            return (
              <li key={person.id}>
                <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(person.id); }}>
                  <Avatar name={person.display_name} path={person.avatar_path} size={36} />
                  <label className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{person.display_name}</span>
                    <input value={value} maxLength={40} placeholder={t("Ajouter un pseudo")} className={inputClass}
                      onChange={(e) => setDrafts((d) => ({ ...d, [person.id]: e.target.value }))} />
                  </label>
                  <Button type="submit" className="self-end px-3!" disabled={busy === person.id || drafts[person.id] === undefined}>{t("OK")}</Button>
                </form>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
});
