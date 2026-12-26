import { Search } from "lucide-react";
import { PersonRow } from "@/components/contacts/person-row";
import { RelationActions } from "@/components/contacts/relation-actions";
import { PageHeader } from "@/components/layout/page-header";
import { buttonClass, Empty, inputClass } from "@/components/ui";
import { cleanSearch, getRelations, SUMMARY } from "@/lib/relations";
import { requireUser } from "@/lib/supabase/server";
import type { ProfileSummary } from "@/types/database";

export const metadata = { title: "Trouver des personnes" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = cleanSearch((await searchParams).q ?? "");
  const { supabase, user } = await requireUser();
  const relations = await getRelations();

  let results: ProfileSummary[] = [];
  if (q.length >= 2) {
    const { data, error } = await supabase
      .from("profiles")
      .select(SUMMARY)
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      .neq("id", user.id)
      .order("username")
      .limit(20);
    if (error) throw new Error("Recherche impossible");
    results = data as ProfileSummary[];
  }

  return (
    <>
      <PageHeader title="Trouver des personnes" />
      <form className="flex gap-2" role="search">
        <input type="search" name="q" defaultValue={q} minLength={2} required enterKeyHint="search" placeholder="Nom ou nom d’utilisateur" aria-label="Rechercher une personne" className={inputClass} />
        <button className={buttonClass("primary", "min-h-12")} aria-label="Rechercher"><Search size={20} aria-hidden /></button>
      </form>
      {q.length < 2 ? (
        <Empty title="Recherchez quelqu’un">Saisissez au moins 2 caractères.</Empty>
      ) : results.length ? (
        <ul className="space-y-2">
          {results.map((p) => (
            <PersonRow key={p.id} person={p}>
              <RelationActions id={p.id} relations={relations} />
            </PersonRow>
          ))}
        </ul>
      ) : (
        <Empty title="Aucun résultat">Essayez un autre nom.</Empty>
      )}
    </>
  );
}
