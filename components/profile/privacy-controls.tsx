"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";

/** Passe toutes mes publications publiques en « Contacts ». */
export function LimitOldPosts({ userId, count }: { userId: string; count: number }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function limit() {
    if (!window.confirm(t("Réserver toutes vos publications publiques à vos contacts ?"))) return;
    setBusy(true);
    const { error } = await createClient().from("posts").update({ visibility: "friends" }).eq("author_id", userId).eq("visibility", "public");
    setBusy(false);
    setFailed(!!error);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <Button variant="secondary" className="w-full" disabled={busy || !count} onClick={() => void limit()}>
        {count ? t("Limiter mes anciennes publications ({count})", { count }) : t("Aucune publication publique")}
      </Button>
      {failed && <Notice kind="error">{t("Mise à jour impossible.")}</Notice>}
    </div>
  );
}

export function BlockedList({ people }: { people: ProfileSummary[] }) {
  const t = useT();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function unblock(id: string) {
    const { error } = await createClient().from("user_blocks").delete().eq("blocked_id", id);
    setFailed(!!error);
    router.refresh();
  }

  if (!people.length) return <p className="text-sm text-fg-soft">{t("Vous n’avez bloqué personne.")}</p>;
  return (
    <>
      <ul className="space-y-2">
        {people.map((person) => (
          <li key={person.id} className="flex items-center gap-3">
            <Avatar name={person.display_name} path={person.avatar_path} size={40} />
            <span className="min-w-0 flex-1 truncate font-semibold">{person.display_name}</span>
            <Button variant="secondary" onClick={() => void unblock(person.id)}>{t("Débloquer")}</Button>
          </li>
        ))}
      </ul>
      {failed && <Notice kind="error">{t("Action impossible.")}</Notice>}
    </>
  );
}
