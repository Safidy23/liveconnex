"use client";

import Link from "next/link";
import { cn } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { usePresence } from "@/hooks/use-presence";
import type { ProfileSummary } from "@/types/database";

export function PersonRow({ person, children, presence, note, flat }: { person: ProfileSummary; children?: React.ReactNode; presence?: boolean; note?: string; flat?: boolean }) {
  const size = flat ? 60 : undefined;
  return (
    <li className={cn("flex flex-wrap items-center gap-3", !flat && "rounded-2xl border border-line bg-surface p-3")}>
      {presence ? <PresenceAvatar person={person} size={size} /> : <Avatar name={person.display_name} path={person.avatar_path} size={size} />}
      <Link href={`/u/${person.username}`} className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{person.display_name}</span>
        <span className="block truncate text-sm text-fg-soft">{note || `@${person.username}`}</span>
      </Link>
      <div className="flex flex-wrap gap-2">{children}</div>
    </li>
  );
}

function PresenceAvatar({ person, size }: { person: ProfileSummary; size?: number }) {
  const online = usePresence(person.id);
  return <Avatar name={person.display_name} path={person.avatar_path} online={online} size={size} />;
}
