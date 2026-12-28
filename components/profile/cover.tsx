"use client";

import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { publicEnv } from "@/lib/env";
import { useT } from "@/lib/i18n/client";
import { newId } from "@/lib/id";
import { fitImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile, MAX_AVATAR } from "@/lib/validations";

/** Photo de couverture, affichée derrière la photo de profil. Modifiable si `userId` est fourni. */
export function Cover({ path, userId }: { path?: string | null; userId?: string }) {
  const t = useT();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function change(file: File) {
    setError("");
    const problem = await checkFile(file, AVATAR_TYPES, 15 * 1024 * 1024);
    if (problem) return setError(t(problem));
    setBusy(true);
    try {
      const image = await fitImage(file, 1600);
      if (image.size > MAX_AVATAR) throw new Error("size");
      const supabase = createClient();
      const next = `${userId}/cover-${newId()}.${image.type.split("/")[1]}`;
      const uploaded = await supabase.storage.from("avatars").upload(next, image, { contentType: image.type });
      if (uploaded.error) throw uploaded.error;
      const { error } = await supabase.from("profiles").update({ cover_path: next }).eq("id", userId!);
      if (error) {
        await supabase.storage.from("avatars").remove([next]);
        // Colonne absente : migration non appliquée.
        if (error.code === "PGRST204") return setError(t("La photo de couverture n’est pas encore activée."));
        throw error;
      }
      if (path) await supabase.storage.from("avatars").remove([path]);
      router.refresh();
    } catch {
      setError(t("Envoi de la photo impossible. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!path || !window.confirm(t("Retirer la photo de couverture ?"))) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update({ cover_path: null }).eq("id", userId!);
    if (error) setError(t("Suppression impossible."));
    else await supabase.storage.from("avatars").remove([path]);
    setBusy(false);
    router.refresh();
  }

  const round = "grid size-11 place-items-center rounded-full bg-black/55 text-white active:scale-95";
  return (
    <>
      <div className="relative h-36 bg-gradient-to-br from-[#b92f08] to-[#ff8a1f] sm:h-52">
        {path && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`${publicEnv.url}/storage/v1/object/public/avatars/${path}`} alt="" className="size-full object-cover" />
        )}
        {userId && (
          <div className="absolute top-2 right-2 flex gap-2">
            <button type="button" disabled={busy} aria-label={t("Changer la photo de couverture")} onClick={() => picker.current?.click()} className={round}>
              {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ImagePlus size={18} aria-hidden />}
            </button>
            {path && <button type="button" disabled={busy} aria-label={t("Retirer la photo de couverture")} onClick={() => void remove()} className={round}><Trash2 size={18} aria-hidden /></button>}
            <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void change(f); e.target.value = ""; }} />
          </div>
        )}
      </div>
      {error && <p role="alert" className="px-4 pt-2 text-sm text-danger">{error}</p>}
    </>
  );
}
