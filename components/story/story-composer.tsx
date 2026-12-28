"use client";

import { MentionField } from "@/components/feed/mention-field";
import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, cn, Notice } from "@/components/ui";
import { newId } from "@/lib/id";
import { fitImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile } from "@/lib/validations";
import { BACKGROUNDS } from "./types";
import { useT } from "@/lib/i18n/client";
import { NO_EXTRAS, TagPicker, type Extras } from "@/components/feed/tag-picker";

export function StoryComposer({ userId, onClose, onPublished }: { userId: string; onClose: () => void; onPublished: () => void }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [background, setBackground] = useState(0);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [extras, setExtras] = useState<Extras>(NO_EXTRAS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  async function pick(file: File) {
    setError("");
    const problem = await checkFile(file, AVATAR_TYPES, 15 * 1024 * 1024);
    if (problem) return setError(t(problem));
    try {
      const blob = await fitImage(file, 1280);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError(t("Photo illisible."));
    }
  }

  async function publish() {
    setBusy(true);
    setError("");
    const supabase = createClient();
    let path: string | null = null;
    if (photo) {
      path = `${userId}/${newId()}.${photo.blob.type.split("/")[1]}`;
      const upload = await supabase.storage.from("story-media").upload(path, photo.blob, { contentType: photo.blob.type });
      if (upload.error) {
        setBusy(false);
        return setError(t("Envoi de la photo impossible."));
      }
    }
    const { data: created, error } = await supabase
      .from("stories")
      .insert({ content: text.trim(), image_path: path, background, ...(extras.feeling && { feeling: extras.feeling }) })
      .select("id")
      .single();
    // La story est déjà publiée : un échec d'identification ne l'annule pas.
    if (!error && extras.tagged.length) await supabase.from("story_tags").insert(extras.tagged.map((f) => ({ story_id: created.id, user_id: f.id })));
    setBusy(false);
    if (error) {
      if (path) await supabase.storage.from("story-media").remove([path]);
      if (error.code === "PGRST204") return setError(t("Le statut et les identifications ne sont pas encore activés."));
      return setError(error.message.includes("rate_limited") ? t("Limite de 30 stories par jour atteinte.") : t("Publication impossible."));
    }
    onPublished();
    onClose();
  }

  return (
    <dialog ref={dialog} aria-label={t("Nouvelle story")} onClose={onClose} className="m-auto h-dvh max-h-dvh w-full max-w-md bg-surface p-0 text-fg backdrop:bg-black/80 sm:h-[92dvh] sm:rounded-3xl">
      <div className="flex h-full flex-col gap-3 p-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">{t("Nouvelle story")}</h2>
          <button type="button" aria-label={t("Fermer")} onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-muted"><X aria-hidden /></button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl" style={{ background: photo ? "#000" : BACKGROUNDS[background] }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo.url} alt={t("Aperçu")} className="size-full object-contain" />}
          <MentionField userId={userId} wrapperClassName="w-full flex-none" value={text} onValue={setText} maxLength={200} rows={3} aria-label={t("Texte de la story")}
            placeholder={photo ? t("Ajouter une légende") : t("Écrivez quelque chose")}
            className={cn("w-full resize-none bg-transparent px-6 text-center font-bold text-white outline-none placeholder:text-white/70", photo ? "absolute bottom-0 bg-black/50 py-3 text-base" : "text-2xl")} />
        </div>
        <div className="max-h-[35%] shrink-0 overflow-y-auto"><TagPicker userId={userId} value={extras} onChange={setExtras} /></div>
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex items-center gap-2">
          <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          <Button variant="secondary" onClick={() => picker.current?.click()}><ImagePlus size={18} aria-hidden />{" "}{t("Photo")}</Button>
          {photo ? (
            <Button variant="ghost" onClick={() => setPhoto(null)}>{t("Retirer")}</Button>
          ) : (
            <div className="flex gap-1" role="group" aria-label={t("Couleur du fond")}>
              {BACKGROUNDS.map((value, index) => (
                <button key={value} type="button" aria-label={t("Couleur {n}", { n: index + 1 })} aria-pressed={background === index} onClick={() => setBackground(index)}
                  className={cn("size-8 rounded-full border-2", background === index ? "border-fg" : "border-transparent")} style={{ background: value }} />
              ))}
            </div>
          )}
          <Button className="ml-auto" disabled={busy || (!text.trim() && !photo)} onClick={() => void publish()}>{busy ? t("Envoi…") : t("Partager")}</Button>
        </div>
        <p className="text-center text-xs text-fg-soft">{t("Visible par vos contacts pendant 24 heures.")}</p>
      </div>
    </dialog>
  );
}
