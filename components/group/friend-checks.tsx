"use client";

import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import type { ProfileSummary } from "@/types/database";

export function FriendChecks({ friends, selected, onChange }: { friends: ProfileSummary[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const t = useT();
  if (!friends.length) return <p className="text-sm text-fg-soft">{t("Aucun contact à ajouter. Vous pouvez partager la clé d’accès.")}</p>;
  return (
    <ul className="max-h-60 overflow-y-auto">
      {friends.map((friend) => (
        <li key={friend.id}>
          <label className="flex min-h-12 cursor-pointer items-center gap-3">
            <Avatar name={friend.display_name} path={friend.avatar_path} size={36} />
            <span className="min-w-0 flex-1 truncate font-semibold">{friend.display_name}</span>
            <input type="checkbox" className="size-5 accent-brand" checked={selected.includes(friend.id)}
              onChange={(e) => onChange(e.target.checked ? [...selected, friend.id] : selected.filter((id) => id !== friend.id))} />
          </label>
        </li>
      ))}
    </ul>
  );
}
