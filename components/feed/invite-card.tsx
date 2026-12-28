"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";
import { Button, Card } from "@/components/ui";

export function InviteCard({ username }: { username: string }) {
  const [message, setMessage] = useState("");
  async function share() {
    const url = `${window.location.origin}/signup`;
    try {
      if (navigator.share) return await navigator.share({ title: "LIVE CONNEX", text: `Rejoignez-moi sur LIVE CONNEX : @${username}`, url });
      await navigator.clipboard.writeText(url);
      setMessage("Lien copié.");
    } catch (error) {
      if ((error as Error).name !== "AbortError") setMessage(url);
    }
  }
  return (
    <Card className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="font-bold">Invitez vos proches</p>
        <p className="text-sm text-fg-soft break-words">{message || "LIVE CONNEX est plus agréable à plusieurs."}</p>
      </div>
      <Button onClick={() => void share()}><Share2 size={18} aria-hidden /> Inviter</Button>
    </Card>
  );
}
