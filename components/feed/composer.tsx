"use client";

import { Globe, ImagePlus, Users, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button, Card, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { newId } from "@/lib/id";
import { fitImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile } from "@/lib/validations";
import type { ProfileSummary } from "@/types/database";
import { useT } from "@/lib/i18n/client";
import { MentionField } from "./mention-field";
import { NO_EXTRAS, TagPicker, type Extras } from "./tag-picker";

export function Composer({ me, onPublished }: { me: ProfileSummary; onPublished: () => void }) {
  const t = useT();
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [visibility, setVisibility] = useState<"friends" | "public">("friends");
  const [extras, setExtras] = useState<Extras>(NO_EXTRAS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function clearPhoto() {
    if (photo) URL.revokeObjectURL(photo.url);
    setPhoto(null);
  }

  async function pick(file: File) {
    setError("");
    const problem = await checkFile(file, AVATAR_TYPES, 15 * 1024 * 1024);
    if (problem) return setError(t(problem));
    try {
      const blob = await fitImage(file);
      clearPhoto();
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError(t("Photo illisible."));
    }
  }

  async function publish(event: React.FormEvent) {
    event.preventDefault();
    const content = text.trim();
    if (!content && !photo) return;
    setBusy(true);
    setError("");
    const supabase = createClient();
    let path: string | null = null;
    if (photo) {
      path = `${me.id}/${newId()}.${photo.blob.type.split("/")[1]}`;
      const upload = await supabase.storage.from("post-media").upload(path, photo.blob, { contentType: photo.blob.type });
      if (upload.error) {
        setBusy(false);
        return setError(t("Envoi de la photo impossible."));
      }
    }
    const { data: created, error } = await supabase
      .from("posts")
      .insert({ content, image_path: path, visibility, ...(extras.feeling && { feeling: extras.feeling }) })
      .select("id")
      .single();
    const tags = !error && extras.tagged.length
      ? await supabase.from("post_tags").insert(extras.tagged.map((f) => ({ post_id: created.id, user_id: f.id })))
      : null;
    setBusy(false);
    if (error) {
      if (path) await supabase.storage.from("post-media").remove([path]);
      if (error.code === "PGRST204") return setError(t("Le statut et les identifications ne sont pas encore activés."));
      return setError(error.message.includes("rate_limited") ? t("Trop de publications. Réessayez plus tard.") : t("Publication impossible."));
    }
    if (tags?.error) setError(t("Publié, mais les amis n’ont pas pu être identifiés."));
    setExtras(NO_EXTRAS);
    setText("");
    clearPhoto();
    onPublished();
  }

  return (
    <Card>
      <form onSubmit={publish} className="space-y-3">
        <div className="flex gap-3">
          <Avatar name={me.display_name} path={me.avatar_path} size={44} />
          <MentionField userId={me.id} value={text} onValue={setText} maxLength={2000} rows={2} aria-label={t("Nouvelle publication")} placeholder={t("Quoi de neuf ?")} className="w-full resize-none rounded-2xl bg-muted px-4 py-2.5 text-base" />
        </div>
        {photo && (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={t("Aperçu")} className="max-h-80 w-full rounded-2xl object-cover" />
            <button type="button" aria-label={t("Retirer la photo")} onClick={clearPhoto} className="absolute top-2 right-2 grid size-10 place-items-center rounded-full bg-black/60 text-white">
              <X size={18} aria-hidden />
            </button>
          </div>
        )}
        <TagPicker userId={me.id} value={extras} onChange={setExtras} />
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          <Button variant="ghost" onClick={() => picker.current?.click()}><ImagePlus size={20} className="text-brand" aria-hidden />{" "}{t("Photo")}</Button>
          <Button variant="ghost" aria-label={t("Changer la visibilité")} onClick={() => setVisibility((v) => (v === "friends" ? "public" : "friends"))}>
            {visibility === "friends" ? <><Users size={18} aria-hidden />{" "}{t("Contacts")}</> : <><Globe size={18} aria-hidden />{" "}{t("Tous les membres")}</>}
          </Button>
          <Button type="submit" className="ml-auto" disabled={busy || (!text.trim() && !photo)}>{busy ? t("Envoi…") : t("Publier")}</Button>
        </div>
      </form>
    </Card>
  );
}
