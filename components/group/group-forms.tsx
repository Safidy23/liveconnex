"use client";

import { KeyRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, inputClass, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";
import { FriendChecks } from "./friend-checks";

const MISSING = "Les groupes ne sont pas encore activés.";

export function GroupForms({ friends, accessKey }: { friends: ProfileSummary[]; accessKey: string }) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [key, setKey] = useState(accessKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState({ where: "", text: "" });

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const { data, error } = await createClient().rpc("create_group", { group_name: name.trim(), members });
    setBusy(false);
    if (error) return setError({ where: "create", text: error.code === "PGRST202" ? MISSING : "Création impossible." });
    router.push(`/messages/${data}`);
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
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} aria-label={t("Nom du groupe")} placeholder={t("Nom du groupe")} className={inputClass} />
          <FriendChecks friends={friends} selected={members} onChange={setMembers} />
          {error.where === "create" && <Notice kind="error">{t(error.text)}</Notice>}
          <Button type="submit" className="w-full" disabled={busy || !name.trim()}>{t("Créer le groupe")}</Button>
        </form>
      </Card>
    </>
  );
}
