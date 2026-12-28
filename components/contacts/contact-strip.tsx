"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { relationAction } from "@/app/(app)/actions";
import { Avatar } from "@/components/ui/avatar";
import { usePresence } from "@/hooks/use-presence";
import type { ProfileSummary } from "@/types/database";
import { useT } from "@/lib/i18n/client";

/** Bande de contacts : un appui ouvre la conversation. */
export function ContactStrip({ people }: { people: ProfileSummary[] }) {
  const t = useT();
  return (
    <ul className="flex gap-4 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
      <li className="w-16 shrink-0 text-center">
        <Link href="/people" className="block">
          <span className="mx-auto grid size-14 place-items-center rounded-full border-2 border-dashed border-line text-brand"><Plus aria-hidden /></span>
          <span className="mt-1 block text-xs">{t("Ajouter")}</span>
        </Link>
      </li>
      {people.map((person) => <Contact key={person.id} person={person} />)}
    </ul>
  );
}

function Contact({ person }: { person: ProfileSummary }) {
  const t = useT();
  const online = usePresence(person.id);
  const [pending, start] = useTransition();
  return (
    <li className="w-16 shrink-0 text-center">
      <button type="button" disabled={pending} aria-label={t("Écrire à {name}", { name: person.display_name })} className="w-full active:scale-95 disabled:opacity-50"
        onClick={() => start(async () => { await relationAction("message", person.id); })}>
        <span className="mx-auto block w-fit"><Avatar name={person.display_name} path={person.avatar_path} size={56} online={online} /></span>
        <span className="mt-1 block truncate text-xs">{person.display_name.split(" ")[0]}</span>
      </button>
    </li>
  );
}
