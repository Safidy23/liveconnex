import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { ProfileSummary } from "@/types/database";

/** Ligne des demandes et suggestions : photo à gauche, nom et boutons à droite. */
export function PersonCard({ person, note, message, children }: { person: ProfileSummary; note?: string; message?: string | null; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <Link href={`/u/${person.username}`} tabIndex={-1} aria-hidden className="shrink-0">
        <Avatar name={person.display_name} path={person.avatar_path} size={84} />
      </Link>
      <div className="min-w-0 flex-1 space-y-2">
        <Link href={`/u/${person.username}`} className="block">
          <span className="block truncate font-semibold">{person.display_name}</span>
          <span className="block truncate text-sm text-fg-soft">{note || `@${person.username}`}</span>
        </Link>
        {message && <p className="rounded-xl bg-muted px-3 py-2 text-sm break-words">« {message} »</p>}
        <div className="flex gap-2 *:flex-1">{children}</div>
      </div>
    </li>
  );
}
