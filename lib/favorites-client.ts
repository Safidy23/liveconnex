"use client";

import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";

export type FavoriteKind = "post" | "message";
type State = { ready: boolean; post: Set<string>; message: Set<string> };

const EMPTY: State = { ready: false, post: new Set(), message: new Set() };
// Un seul chargement partagé par toutes les étoiles de la page.
let state = EMPTY;
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((listener) => listener());
}

async function load() {
  const { data, error } = await createClient().from("favorites").select("post_id, message_id").limit(1000);
  if (error) return; // migration pas encore appliquée
  set({
    ready: true,
    post: new Set(data.flatMap((f) => (f.post_id ? [f.post_id as string] : []))),
    message: new Set(data.flatMap((f) => (f.message_id ? [f.message_id as string] : []))),
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) void load();
  return () => void listeners.delete(listener);
}

export const useFavorites = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

const mark = (kind: FavoriteKind, id: string, on: boolean) => {
  const ids = new Set(state[kind]);
  if (on) ids.add(id);
  else ids.delete(id);
  set({ ...state, [kind]: ids });
};

/** Bascule tout de suite à l'écran ; renvoie le message à afficher si le serveur refuse. */
export async function toggleFavorite(kind: FavoriteKind, id: string) {
  const on = !state[kind].has(id);
  mark(kind, id, on);
  const table = createClient().from("favorites");
  const column = kind === "post" ? "post_id" : "message_id";
  const { error } = on ? await table.insert(kind === "post" ? { post_id: id } : { message_id: id }) : await table.delete().eq(column, id);
  if (!error || error.code === "23505") return null;
  mark(kind, id, !on);
  return error.code === "PGRST205" || error.code === "42P01" ? "Les favoris ne sont pas encore activés." : "Action impossible.";
}
