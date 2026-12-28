"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export function InviteCard({ username }: { username: string }) {
  const t = useT();
  const [message, setMessage] = useState("");
  async function share() {
    const url = `${window.location.origin}/signup`;
    try {
      if (navigator.share) return await navigator.share({ title: "LIVE CONNEX", text: t("Rejoignez-moi sur LIVE CONNEX : @{name}", { name: username }), url });
      await navigator.clipboard.writeText(url);
      setMessage(t("Lien copié."));
    } catch (error) {
      if ((error as Error).name !== "AbortError") setMessage(url);
    }
  }
  return (
    <Card className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold">{t("Invitez vos proches")}</p>
        <p className="text-sm text-fg-soft break-words">{message || t("LIVE CONNEX est plus agréable à plusieurs.")}</p>
      </div>
      <Button onClick={() => void share()}><Share2 size={18} aria-hidden />{" "}{t("Inviter")}</Button>
    </Card>
  );
}
