"use client";

import { Camera, Loader2, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { newId } from "@/lib/id";
import { squareImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile, MAX_AVATAR } from "@/lib/validations";

export function GroupPhoto({ id, name, path, editable }: { id: string; name: string; path: string | null; editable: boolean }) {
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
      const image = await squareImage(file);
      if (image.size > MAX_AVATAR) throw new Error("size");
      const supabase = createClient();
      const next = `${id}/${newId()}.${image.type.split("/")[1]}`;
      const uploaded = await supabase.storage.from("avatars").upload(next, image, { contentType: image.type });
      if (uploaded.error) throw uploaded.error;
      const { error } = await supabase.rpc("set_group_photo", { conversation: id, path: next });
      if (error) {
        await supabase.storage.from("avatars").remove([next]);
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

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        {path ? (
          <Avatar name={name} path={path} size={104} />
        ) : (
          <span className="grid size-[104px] place-items-center rounded-full bg-gradient-to-br from-brand to-accent text-white"><UsersRound size={44} aria-hidden /></span>
        )}
        {editable && (
          <>
            <button type="button" disabled={busy} aria-label={t("Changer la photo du groupe")} onClick={() => picker.current?.click()} className="absolute right-0 bottom-0 grid size-11 place-items-center rounded-full border-4 border-surface bg-brand text-on-brand active:scale-95">
              {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Camera size={18} aria-hidden />}
            </button>
            <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void change(f); e.target.value = ""; }} />
          </>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
