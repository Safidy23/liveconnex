"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import type { ProfileSummary } from "@/types/database";
import { PersonCard } from "./person-card";
import { RelationButton } from "./relation-button";

export function SuggestionCard({ person, note }: { person: ProfileSummary; note?: string }) {
  const t = useT();
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <PersonCard person={person} note={note}>
      <RelationButton block kind="request" target={person.id}>{t("Ajouter")}</RelationButton>
      <Button variant="secondary" onClick={() => setHidden(true)}>{t("Masquer")}</Button>
    </PersonCard>
  );
}
