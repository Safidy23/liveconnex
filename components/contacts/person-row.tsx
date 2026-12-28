"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { usePresence } from "@/hooks/use-presence";
import type { ProfileSummary } from "@/types/database";

export function PersonRow({ person, children, presence, note }: { person: ProfileSummary; children?: React.ReactNode; presence?: boolean; note?: string }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
      {presence ? <PresenceAvatar person={person} /> : <Avatar name={person.display_name} path={person.avatar_path} />}
      <Link href={`/u/${person.username}`} className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{person.display_name}</span>
        <span className="block truncate text-sm text-fg-soft">{note || `@${person.username}`}</span>
      </Link>
      <div className="flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

function PresenceAvatar({ person }: { person: ProfileSummary }) {
  const online = usePresence(person.id);
  return <Avatar name={person.display_name} path={person.avatar_path} online={online} />;
}
