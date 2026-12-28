"use client";

import { Smile, UserPlus } from "lucide-react";
import { useState } from "react";
import { Button, cn, inputClass } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { FEELINGS } from "@/lib/feelings";
import { fetchFriends } from "@/lib/friends";
import { useT } from "@/lib/i18n/client";
import type { ProfileSummary } from "@/types/database";

export type Extras = { feeling: string; tagged: ProfileSummary[] };
export const NO_EXTRAS: Extras = { feeling: "", tagged: [] };

/** Choix du statut et des amis identifiés, pour une publication ou une story. */
export function TagPicker({ userId, value, onChange }: { userId: string; value: Extras; onChange: (next: Extras) => void }) {
  const t = useT();
  const [open, setOpen] = useState<"friends" | "feeling" | null>(null);
  const [friends, setFriends] = useState<ProfileSummary[] | null>(null);
  const [filter, setFilter] = useState("");

  async function showFriends() {
    setOpen(open === "friends" ? null : "friends");
    if (!friends) setFriends((await fetchFriends(userId)) ?? []);
  }
  const toggle = (friend: ProfileSummary) =>
    onChange({
      ...value,
      tagged: value.tagged.some((f) => f.id === friend.id) ? value.tagged.filter((f) => f.id !== friend.id) : [...value.tagged, friend].slice(0, 20),
    });
  const chosen = value.feeling ? FEELINGS[value.feeling] : null;
  const shown = (friends ?? []).filter((f) => `${f.display_name} ${f.username}`.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" className="px-2!" aria-expanded={open === "friends"} onClick={() => void showFriends()}>
          <UserPlus size={18} className="text-brand" aria-hidden />{t("Identifier")}{value.tagged.length > 0 && ` (${value.tagged.length})`}
        </Button>
        <Button variant="ghost" className="px-2!" aria-expanded={open === "feeling"} onClick={() => setOpen(open === "feeling" ? null : "feeling")}>
          {chosen ? <span aria-hidden>{chosen[0]}</span> : <Smile size={18} className="text-brand" aria-hidden />}{chosen ? t(chosen[1]) : t("Statut")}
        </Button>
      </div>
      {value.tagged.length > 0 && <p className="text-sm text-fg-soft">{t("avec {names}", { names: value.tagged.map((f) => f.display_name).join(", ") })}</p>}

      {open === "feeling" && (
        <div role="group" aria-label={t("Statut")} className="flex flex-wrap gap-1">
          {Object.entries(FEELINGS).map(([key, [emoji, label]]) => (
            <button key={key} type="button" aria-pressed={value.feeling === key} onClick={() => { onChange({ ...value, feeling: value.feeling === key ? "" : key }); setOpen(null); }}
              className={cn("min-h-10 rounded-full border border-line px-3 text-sm", value.feeling === key && "bg-brand/12 text-brand")}>
              {emoji} {t(label)}
            </button>
          ))}
        </div>
      )}
      {open === "friends" && (
        <div className="space-y-2 rounded-xl border border-line p-2">
          {friends === null ? (
            <p role="status" className="text-sm text-fg-soft">{t("Chargement…")}</p>
          ) : !friends.length ? (
            <p className="text-sm text-fg-soft">{t("Pas encore de contacts")}</p>
          ) : (
            <>
              <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Filtrer mes contacts")} aria-label={t("Filtrer mes contacts")} className={inputClass} />
              <ul className="max-h-40 overflow-y-auto">
                {shown.map((friend) => (
                  <li key={friend.id}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 px-1">
                      <Avatar name={friend.display_name} path={friend.avatar_path} size={32} />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{friend.display_name}</span>
                      <input type="checkbox" className="size-5 accent-brand" checked={value.tagged.some((f) => f.id === friend.id)} onChange={() => toggle(friend)} />
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
