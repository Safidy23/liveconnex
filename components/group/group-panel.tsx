"use client";

import { Copy, LogOut, RefreshCw, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, Notice } from "@/components/ui";
import { Avatar } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/database";
import { FriendChecks } from "./friend-checks";

export type Member = ProfileSummary & { role: string };

export function GroupPanel({ id, userId, accessKey, members, friends }: { id: string; userId: string; accessKey: string; members: Member[]; friends: ProfileSummary[] }) {
  const t = useT();
  const router = useRouter();
  const [adding, setAdding] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");
  const owner = members.some((m) => m.id === userId && m.role === "owner");

  async function run(name: string, args: Record<string, unknown>) {
    const { error } = await createClient().rpc(name, args);
    setError(error ? t("Action impossible.") : "");
    router.refresh();
    return !error;
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(t("Copié."));
    } catch {
      setCopied(text);
    }
  }

  async function leave() {
    if (window.confirm(t("Quitter ce groupe ?")) && (await run("leave_group", { conversation: id }))) router.push("/messages");
  }

  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      <Card className="space-y-3 text-center">
        <h2 className="font-bold">{t("Clé d’accès")}</h2>
        <p className="font-mono text-2xl font-bold tracking-widest break-all text-brand">{accessKey}</p>
        <p className="text-sm text-fg-soft">{t("Toute personne qui a cette clé peut rejoindre le groupe.")}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => void copy(accessKey)}><Copy size={18} aria-hidden />{t("Copier la clé")}</Button>
          <Button variant="secondary" onClick={() => void copy(`${window.location.origin}/messages?tab=groups&key=${accessKey}`)}><Copy size={18} aria-hidden />{t("Copier le lien")}</Button>
          {owner && <Button variant="ghost" onClick={() => window.confirm(t("Changer la clé ? L’ancienne ne fonctionnera plus.")) && void run("reset_group_key", { conversation: id })}><RefreshCw size={18} aria-hidden />{t("Changer la clé")}</Button>}
        </div>
        {copied && <p role="status" className="text-sm break-all">{copied}</p>}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold">{t("Membres")} <span className="text-fg-soft">({members.length})</span></h2>
        <ul className="space-y-2">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <Avatar name={m.display_name} path={m.avatar_path} />
              <Link href={m.id === userId ? "/profile" : `/u/${m.username}`} className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{m.display_name}</span>
                {m.role === "owner" && <span className="text-xs text-fg-soft">{t("Responsable du groupe")}</span>}
              </Link>
              {owner && m.id !== userId && (
                <Button variant="ghost" aria-label={t("Retirer {name}", { name: m.display_name })} onClick={() => window.confirm(t("Retirer ce membre ? La clé d’accès sera changée.")) && void run("remove_group_member", { conversation: id, member: m.id })}>
                  <UserMinus size={18} aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {friends.length > 0 && (
        <Card className="space-y-3">
          <h2 className="flex items-center gap-2 font-bold"><UserPlus size={18} className="text-brand" aria-hidden />{t("Ajouter des amis")}</h2>
          <FriendChecks friends={friends} selected={adding} onChange={setAdding} />
          <Button className="w-full" disabled={!adding.length} onClick={async () => { if (await run("add_group_members", { conversation: id, members: adding })) setAdding([]); }}>{t("Ajouter")}</Button>
        </Card>
      )}

      <Button variant="danger" className="w-full" onClick={() => void leave()}><LogOut size={18} aria-hidden />{t("Quitter le groupe")}</Button>
    </>
  );
}
