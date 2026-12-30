"use client";

import { Star } from "lucide-react";
import { cn } from "@/components/ui";
import { type FavoriteKind, toggleFavorite, useFavorites } from "@/lib/favorites-client";
import { useT } from "@/lib/i18n/client";

export function StarButton({ kind, id, onError, className }: { kind: FavoriteKind; id: string; onError: (message: string) => void; className?: string }) {
  const t = useT();
  const on = useFavorites()[kind].has(id);
  const label = t(on ? "Retirer des favoris" : "Ajouter aux favoris");
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={() => void toggleFavorite(kind, id).then((problem) => onError(problem ? t(problem) : ""))}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-muted active:scale-75", on ? "text-amber-500" : "text-fg-soft", className)}
    >
      <Star size={20} aria-hidden fill={on ? "currentColor" : "none"} className={cn("transition-transform duration-300", on && "scale-125")} />
    </button>
  );
}
