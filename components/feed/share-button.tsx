"use client";

import { Check, Link2, Share2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";

/** Partage d'une publication : message à un contact, lien copié ou menu de l'appareil. */
export function ShareButton({ postId, userId }: { postId: string; userId: string }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [friends, setFriends] = useState<ProfileSummary[] | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [native, setNative] = useState(false);
  const url = () => `${window.location.origin}/posts/${postId}`;

  async function open() {
    setMessage("");
    setSent([]);
    setNative(!!navigator.share);
    dialog.current?.showModal();
    const supabase = createClient();
    const links = await supabase.from("friendships").select("user_low, user_high");
    const ids = (links.data ?? []).map((f) => (f.user_low === userId ? f.user_high : f.user_low) as string);
    const { data, error } = ids.length
      ? await supabase.from("profiles").select("id, username, display_name, avatar_path").in("id", ids).order("display_name")
      : { data: [], error: null };
    if (links.error || error) setMessage(t("Action impossible."));
    setFriends((data ?? []) as ProfileSummary[]);
  }

  async function send(friend: string) {
    setBusy(friend);
    setMessage("");
    const supabase = createClient();
    const conversation = await supabase.rpc("get_or_create_direct_conversation", { other: friend });
    const result = conversation.error ? conversation : await supabase.from("messages").insert({ conversation_id: conversation.data, content: url() });
    setBusy("");
    if (result.error) return setMessage(t("Action impossible."));
    setSent((list) => [...list, friend]);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setMessage(t("Lien copié."));
    } catch {
      // Presse-papiers indisponible (HTTP) : on montre le lien.
      setMessage(url());
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "LiveConnex", url: url() });
    } catch (error) {
      if ((error as Error).name !== "AbortError") setMessage(url());
    }
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => void open()} className="flex min-h-12 items-center justify-center gap-1.5 text-sm font-semibold text-fg-soft">
        <Share2 size={18} aria-hidden />{t("Partager")}
      </button>
      <dialog ref={dialog} aria-label={t("Partager la publication")} className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-surface p-4 text-fg backdrop:bg-black/50">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">{t("Partager la publication")}</h2>
            <button type="button" aria-label={t("Fermer")} onClick={() => dialog.current?.close()} className="grid size-10 place-items-center rounded-full hover:bg-muted"><X size={18} aria-hidden /></button>
          </div>
          <p className="text-sm text-fg-soft">{t("Seules les personnes autorisées à voir la publication pourront l’ouvrir.")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void copy()}><Link2 size={18} aria-hidden />{t("Copier le lien")}</Button>
            {native && <Button variant="secondary" onClick={() => void share()}><Share2 size={18} aria-hidden />{t("Autres applications")}</Button>}
          </div>
          {message && <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm break-all">{message}</p>}
          <h3 className="text-sm font-bold">{t("Envoyer à un ami")}</h3>
          {friends === null ? (
            <p role="status" className="text-sm text-fg-soft">{t("Chargement…")}</p>
          ) : !friends.length ? (
            <p className="text-sm text-fg-soft">{t("Pas encore de contacts")}</p>
          ) : (
            <ul className="max-h-60 space-y-2 overflow-y-auto">
              {friends.map((friend) => (
                <li key={friend.id} className="flex items-center gap-3">
                  <Avatar name={friend.display_name} path={friend.avatar_path} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{friend.display_name}</span>
                  {sent.includes(friend.id) ? (
                    <span className="flex items-center gap-1 text-sm text-fg-soft"><Check size={16} aria-hidden />{t("Envoyé")}</span>
                  ) : (
                    <Button disabled={busy === friend.id} onClick={() => void send(friend.id)}>{t("Envoyer")}</Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </dialog>
    </>
  );
}
