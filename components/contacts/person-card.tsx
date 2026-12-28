import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { ProfileSummary } from "@/types/database";

/** Carte de la grille « demandes » et « suggestions ». */
export function PersonCard({ person, note, children }: { person: ProfileSummary; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-3 text-center">
      <Link href={`/u/${person.username}`} className="flex w-full min-w-0 flex-col items-center gap-2">
        <Avatar name={person.display_name} path={person.avatar_path} size={80} />
        <span className="w-full min-w-0">
          <span className="block truncate font-semibold">{person.display_name}</span>
          <span className="block truncate text-sm text-fg-soft">{note || `@${person.username}`}</span>
        </span>
      </Link>
      <div className="mt-auto flex w-full flex-col gap-2">{children}</div>
    </li>
  );
}
