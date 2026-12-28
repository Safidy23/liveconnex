"use client";

import { Ban, MoreHorizontal, UserMinus, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { inputClass } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import type { ProfileSummary } from "@/types/database";
import { PersonRow } from "./person-row";
import { RelationButton } from "./relation-button";

const item = "flex min-h-11 w-full items-center justify-start gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";

export function FriendList({ friends }: { friends: (ProfileSummary & { note?: string })[] }) {
  const t = useT();
  const [filter, setFilter] = useState("");
  const wanted = filter.trim().toLowerCase();
  const shown = friends.filter((p) => `${p.display_name} ${p.username}`.toLowerCase().includes(wanted));

  return (
    <div className="space-y-2">
      {friends.length > 5 && (
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Filtrer mes contacts")} aria-label={t("Filtrer mes contacts")} className={inputClass} />
      )}
      <ul className="space-y-2">
        {shown.map((person) => (
          <PersonRow flat key={person.id} person={person} note={person.note} presence>
            <RelationButton kind="message" target={person.id}>{t("Message")}</RelationButton>
            <details name="friend-menu" className="relative">
              <summary aria-label={t("Plus d’actions")} className="grid size-11 cursor-pointer list-none place-items-center rounded-full hover:bg-muted [&::-webkit-details-marker]:hidden">
                <MoreHorizontal size={20} aria-hidden />
              </summary>
              <div className="absolute right-0 z-20 mt-1 w-52 rounded-xl border border-line bg-surface p-1 shadow-lg">
                <Link href={`/u/${person.username}`} className={item}><UserRound size={18} aria-hidden />{t("Voir le profil")}</Link>
                <RelationButton block kind="remove" target={person.id} variant="ghost" className="justify-start px-3 text-fg!" confirmText={t("Retirer ce contact ?")}>
                  <UserMinus size={18} aria-hidden />{t("Retirer")}
                </RelationButton>
                <RelationButton block kind="block" target={person.id} variant="ghost" className="justify-start px-3 text-danger!" confirmText={t("Bloquer cette personne ?")}>
                  <Ban size={18} aria-hidden />{t("Bloquer")}
                </RelationButton>
              </div>
            </details>
          </PersonRow>
        ))}
      </ul>
      {!shown.length && <p className="py-4 text-center text-sm text-fg-soft">{t("Aucun résultat")}</p>}
    </div>
  );
}
