"use client";

import { Camera, KeyRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Card, inputClass, Notice } from "@/components/ui";
import { uploadGroupPhoto } from "@/lib/group-photo";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";
import { AVATAR_TYPES, checkFile } from "@/lib/validations";
import { FriendChecks } from "./friend-checks";

const MISSING = "Les groupes ne sont pas encore activés.";

export function GroupForms({ friends, accessKey }: { friends: ProfileSummary[]; accessKey: string }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : ""), [photo]);
  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);
  const [members, setMembers] = useState<string[]>([]);
  const [key, setKey] = useState(accessKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState({ where: "", text: "" });

  async function choose(file: File) {
    const problem = await checkFile(file, AVATAR_TYPES, 15 * 1024 * 1024);
    setError(problem ? { where: "create", text: problem } : { where: "", text: "" });
    if (!problem) setPhoto(file);
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { data, error } = await createClient().rpc("create_group", { group_name: name.trim(), members });
    if (error) {
      setBusy(false);
      return setError({ where: "create", text: error.code === "PGRST202" ? MISSING : "Création impossible." });
    }
    // Le groupe existe déjà : si la photo échoue, sa page permet de réessayer.
    const sent = !photo || (await uploadGroupPhoto(data as string, photo).then(() => true, () => false));
    router.push(sent ? `/messages/${data}` : `/groups/${data}`);
  }

  async function join(event: React.FormEvent) {
    event.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    const { data, error } = await createClient().rpc("join_group", { access_key: key.trim() });
    setBusy(false);
    if (error) {
      const text = error.code === "PGRST202" ? MISSING : error.message.includes("rate_limited") ? "Trop d’essais. Réessayez dans 10 minutes." : error.message.includes("group_full") ? "Ce groupe est complet." : "Action impossible.";
      return setError({ where: "join", text });
    }
    if (!data) return setError({ where: "join", text: "Clé d’accès inconnue." });
    router.push(`/messages/${data}`);
  }

  return (
    <>
      <Card>
        <form onSubmit={join} className="space-y-3">
          <h2 className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-brand" aria-hidden />{t("Rejoindre un groupe")}</h2>
          <input value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} maxLength={20} autoCapitalize="characters" spellCheck={false} aria-label={t("Clé d’accès")} placeholder={t("Clé d’accès")} className={`${inputClass} font-mono tracking-widest`} />
          {error.where === "join" && <Notice kind="error">{t(error.text)}</Notice>}
          <Button type="submit" className="w-full" disabled={busy || !key.trim()}>{t("Rejoindre")}</Button>
        </form>
      </Card>
      <Card>
        <form onSubmit={create} className="space-y-3">
          <h2 className="flex items-center gap-2 font-bold"><Users size={18} className="text-brand" aria-hidden />{t("Créer un groupe")}</h2>
          <div className="flex items-center gap-3">
            <label className="grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full bg-muted text-brand focus-within:ring-2 focus-within:ring-brand" title={t("Photo du groupe")}>
              {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local, jamais servi */}
              {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <Camera size={22} aria-hidden />}
              <input type="file" className="sr-only" aria-label={t("Photo du groupe")} accept={AVATAR_TYPES.join(",")} onChange={(e) => { const f = e.target.files?.[0]; if (f) void choose(f); e.target.value = ""; }} />
            </label>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label={t("Nom du groupe")} placeholder={t("Nom du groupe")} className={inputClass} />
          </div>
          <FriendChecks friends={friends} selected={members} onChange={setMembers} />
          {error.where === "create" && <Notice kind="error">{t(error.text)}</Notice>}
          <Button type="submit" className="w-full" disabled={busy || !name.trim()}>{t("Créer le groupe")}</Button>
        </form>
      </Card>
    </>
  );
}
