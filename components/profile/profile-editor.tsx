"use client";

import { Camera, Loader2, Share2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { updateProfile } from "@/app/(app)/actions";
import { Button, Card, cn, Field, inputClass, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { newId } from "@/lib/id";
import { squareImage } from "@/lib/image";
import { createClient } from "@/lib/supabase/client";
import { AVATAR_TYPES, checkFile, MAX_AVATAR, username as usernameSchema } from "@/lib/validations";
import type { FormState } from "@/types/forms";
import type { Profile } from "@/types/database";
import { useT } from "@/lib/i18n/client";
import { Cover } from "./cover";

const MAX_SOURCE = 15 * 1024 * 1024;
type Stats = { contacts: number; files: number };

export function ProfileEditor({ profile, stats, since }: { profile: Profile; stats: Stats; since: string }) {
  const t = useT();
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.display_name);
  const [handle, setHandle] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [state, setState] = useState<FormState>(null);
  const [saving, startSave] = useTransition();
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [taken, setTaken] = useState<{ handle: string; value: boolean } | null>(null);
  const [copied, setCopied] = useState("");

  const dirty = name.trim() !== profile.display_name || handle !== profile.username || bio.trim() !== profile.bio;
  const valid = usernameSchema.safeParse(handle).success;
  const checked = taken?.handle === handle ? taken.value : null;

  // Disponibilité du nom d'utilisateur, après une courte pause de frappe.
  useEffect(() => {
    if (handle === profile.username || !usernameSchema.safeParse(handle).success) return;
    const timer = setTimeout(async () => {
      const { data, error } = await createClient().from("profiles").select("id").eq("username", handle).maybeSingle();
      if (!error) setTaken({ handle, value: !!data });
    }, 400);
    return () => clearTimeout(timer);
  }, [handle, profile.username]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function reset() {
    setName(profile.display_name);
    setHandle(profile.username);
    setBio(profile.bio);
    setState(null);
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startSave(async () => {
      const result = await updateProfile(null, data);
      setState(result);
      if (result?.success) {
        setName((v) => v.trim());
        setBio((v) => v.trim());
      }
    });
  }

  async function changePhoto(file: File) {
    setPhotoError("");
    const problem = await checkFile(file, AVATAR_TYPES, MAX_SOURCE);
    if (problem) return setPhotoError(t(problem));
    setBusy(true);
    let url: string | null = null;
    try {
      const image = await squareImage(file);
      if (image.size > MAX_AVATAR) throw new Error("size");
      url = URL.createObjectURL(image);
      setPreview(url);
      const supabase = createClient();
      const path = `${profile.id}/${newId()}.${image.type.split("/")[1]}`;
      const uploaded = await supabase.storage.from("avatars").upload(path, image, { contentType: image.type });
      if (uploaded.error) throw uploaded.error;
      const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id);
      if (error) throw error;
      if (profile.avatar_path) await supabase.storage.from("avatars").remove([profile.avatar_path]);
      router.refresh();
    } catch {
      setPreview(null);
      if (url) URL.revokeObjectURL(url);
      setPhotoError(t("Envoi de la photo impossible. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    if (!profile.avatar_path || !window.confirm(t("Supprimer votre photo de profil ?"))) return;
    setBusy(true);
    setPhotoError("");
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", profile.id);
    if (error) setPhotoError(t("Suppression impossible."));
    else {
      await supabase.storage.from("avatars").remove([profile.avatar_path]);
      setPreview(null);
      router.refresh();
    }
    setBusy(false);
  }

  async function share() {
    const url = `${window.location.origin}/u/${profile.username}`;
    try {
      if (navigator.share) return await navigator.share({ title: profile.display_name, url });
      await navigator.clipboard.writeText(url);
      setCopied(t("Lien du profil copié."));
    } catch (error) {
      if ((error as Error).name !== "AbortError") setCopied(url);
    }
  }

  const tiles = [
    { label: t("Contacts"), value: stats.contacts, href: "/contacts" },
    { label: t("Fichiers envoyés"), value: stats.files, href: "/library" },
  ];

  return (
    <>
      <Card className="overflow-hidden p-0!">
        <Cover path={profile.cover_path} userId={profile.id} />
        <div className="px-4 pb-4 text-center">
          <div className="relative mx-auto -mt-14 w-28">
            <span className="block rounded-full border-4 border-surface bg-surface">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" className="size-[104px] rounded-full object-cover" />
              ) : (
                <Avatar name={profile.display_name} path={profile.avatar_path} size={104} />
              )}
            </span>
            {busy && (
              <span role="status" className="absolute inset-1 grid place-items-center rounded-full bg-black/50 text-white">
                <Loader2 className="animate-spin" aria-hidden />
                <span className="sr-only">{t("Envoi en cours")}</span>
              </span>
            )}
            <button type="button" disabled={busy} aria-label={t("Changer la photo")} onClick={() => picker.current?.click()} className="absolute right-0 bottom-0 grid size-11 place-items-center rounded-full border-4 border-surface bg-brand text-on-brand active:scale-95">
              <Camera size={18} aria-hidden />
            </button>
            <input ref={picker} type="file" hidden accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void changePhoto(f); e.target.value = ""; }} />
          </div>
          <h2 className="mt-2 truncate text-xl font-bold">{name.trim() || profile.display_name}</h2>
          <p className="text-fg-soft">@{handle || profile.username}</p>
          {bio.trim() && <p className="mx-auto mt-2 max-w-md break-words whitespace-pre-wrap">{bio.trim()}</p>}
          <p className="mt-2 text-xs text-fg-soft">{t("Membre depuis")}{" "}{since}</p>
          {photoError && <div className="mt-3"><Notice kind="error">{photoError}</Notice></div>}
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => void share()}><Share2 size={18} aria-hidden />{" "}{t("Partager")}</Button>
            {profile.avatar_path && (
              <Button variant="ghost" disabled={busy} onClick={() => void removePhoto()}><Trash2 size={18} aria-hidden />{" "}{t("Retirer la photo")}</Button>
            )}
          </div>
          {copied && <p role="status" className="mt-2 text-sm break-all">{copied}</p>}
          <ul className="mt-4 grid grid-cols-2 divide-x divide-line border-t border-line pt-3">
            {tiles.map((tile) => (
              <li key={tile.label}>
                <Link href={tile.href} className="block rounded-xl py-1 hover:bg-muted">
                  <span className="block text-xl font-bold">{tile.value}</span>
                  <span className="text-sm text-fg-soft">{tile.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card>
        <form onSubmit={save} className="space-y-4" noValidate>
          <h2 className="font-bold">{t("Informations personnelles")}</h2>
          <Field label={t("Nom affiché")} name="display_name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" error={state?.fields?.display_name?.[0] && t(state.fields.display_name[0])} />
          <div>
            <Field label={t("Nom d’utilisateur")} name="username" value={handle} maxLength={30} autoCapitalize="none" spellCheck={false}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/\s+/g, "_"))}
              error={state?.fields?.username?.[0] && t(state.fields.username[0])} />
            {handle !== profile.username && (
              <p role="status" className={cn("mt-1 text-sm", !valid || checked ? "text-danger" : "text-fg-soft")}>
                {!valid ? t("3 à 30 caractères : lettres, chiffres ou _") : checked === null ? t("Vérification…") : checked ? t("Déjà pris.") : t("Disponible.")}
              </p>
            )}
          </div>
          <label className="block space-y-1 text-sm font-medium">
            <span className="flex justify-between"><span>{t("Biographie")}</span><span className="font-normal text-fg-soft">{bio.length}/300</span></span>
            <textarea name="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} rows={4} placeholder={t("Parlez un peu de vous")} className={inputClass} />
          </label>
          {state?.error && <Notice kind="error">{t(state.error)}</Notice>}
          {state?.success && !dirty && <Notice>{t(state.success)}</Notice>}
          <div className={cn("flex gap-2", dirty && "sticky bottom-20 rounded-2xl border border-line bg-surface p-2 shadow-lg md:bottom-4")}>
            <Button type="submit" className="flex-1" disabled={!dirty || saving || checked === true}>{saving ? t("Enregistrement…") : t("Enregistrer")}</Button>
            {dirty && <Button variant="secondary" onClick={reset} disabled={saving}>{t("Annuler")}</Button>}
          </div>
        </form>
      </Card>
    </>
  );
}
