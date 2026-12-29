"use client";

import { Check, ImagePlus, Loader2, X } from "lucide-react";
import { forwardRef, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { newId } from "@/lib/id";
import { fitImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile } from "@/lib/validations";

export type ChatTheme = { theme: string | null; wallpaper: string | null };

/** Aperçu de chaque thème ; les couleurs appliquées sont dans globals.css. */
const THEMES: [string | null, string, string][] = [
  [null, "Classique", "linear-gradient(135deg, #cf3a0e, #ff8a1f)"],
  ["ocean", "Océan", "linear-gradient(135deg, #1d4ed8, #38bdf8)"],
  ["foret", "Forêt", "linear-gradient(135deg, #166534, #4ade80)"],
  ["violet", "Violet", "linear-gradient(135deg, #6d28d9, #c084fc)"],
  ["rose", "Rose", "linear-gradient(135deg, #be185d, #f9a8d4)"],
  ["nuit", "Nuit", "linear-gradient(135deg, #0f172a, #64748b)"],
  ["soleil", "Coucher de soleil", "linear-gradient(135deg, #b45309, #f43f5e)"],
];

type Props = { conversationId: string; value: ChatTheme; onSaved: (next: ChatTheme) => void };

export const ThemeDialog = forwardRef<HTMLDialogElement, Props>(function ThemeDialog({ conversationId, value, onSaved }, ref) {
  const t = useT();
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(next: ChatTheme) {
    const { error } = await createClient().rpc("set_chat_theme", { conversation: conversationId, theme: next.theme, wallpaper: next.wallpaper });
    if (error) {
      setError(t(error.code === "PGRST202" ? "Les thèmes ne sont pas encore activés." : "Action impossible."));
      return false;
    }
    setError("");
    // L'ancienne photo n'est plus utilisée.
    if (value.wallpaper && value.wallpaper !== next.wallpaper) await createClient().storage.from("chat-themes").remove([value.wallpaper]);
    onSaved(next);
    return true;
  }

  async function choose(theme: string | null) {
    setBusy(true);
    await save({ ...value, theme });
    setBusy(false);
  }

  async function upload(file: File) {
    setError("");
    const problem = await checkFile(file, AVATAR_TYPES, 15 * 1024 * 1024);
    if (problem) return setError(t(problem));
    setBusy(true);
    try {
      const image = await fitImage(file);
      const path = `${conversationId}/${newId()}.${image.type.split("/")[1]}`;
      const storage = createClient().storage.from("chat-themes");
      const uploaded = await storage.upload(path, image, { contentType: image.type });
      if (uploaded.error) setError(t(/bucket not found/i.test(uploaded.error.message) ? "Les thèmes ne sont pas encore activés." : "Envoi de la photo impossible."));
      else if (!(await save({ ...value, wallpaper: path }))) await storage.remove([path]);
    } catch {
      setError(t("Photo illisible."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} aria-label={t("Thème de la discussion")} className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-surface p-4 text-fg backdrop:bg-black/50">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">{t("Thème de la discussion")}</h2>
          <form method="dialog">
            <button aria-label={t("Fermer")} className="grid size-10 place-items-center rounded-full hover:bg-muted"><X size={18} aria-hidden /></button>
          </form>
        </div>
        <p className="text-sm text-fg-soft">{t("Visibles par toutes les personnes de cette discussion.")}</p>
        {error && <Notice kind="error">{error}</Notice>}
        <div role="group" aria-label={t("Couleurs")} className="grid grid-cols-4 gap-2">
          {THEMES.map(([id, label, swatch]) => (
            <button key={label} type="button" disabled={busy} aria-pressed={value.theme === id} onClick={() => void choose(id)} className="flex flex-col items-center gap-1 rounded-xl p-1 text-center text-xs hover:bg-muted">
              <span className="grid size-12 place-items-center rounded-full text-white" style={{ background: swatch }}>{value.theme === id && <Check size={20} aria-hidden />}</span>
              {t(label)}
            </button>
          ))}
        </div>
        <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => picker.current?.click()}>
            {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <ImagePlus size={18} aria-hidden />}{t("Photo de fond")}
          </Button>
          {value.wallpaper && <Button variant="secondary" disabled={busy} onClick={() => void save({ ...value, wallpaper: null })}>{t("Retirer la photo")}</Button>}
        </div>
      </div>
    </dialog>
  );
});
