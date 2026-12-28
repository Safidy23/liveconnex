"use client";

import { Check, Link2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

export function CopyProfileLink({ username }: { username: string }) {
  const t = useT();
  const [result, setResult] = useState("");

  async function copy() {
    const url = `${window.location.origin}/u/${username}`;
    try {
      await navigator.clipboard.writeText(url);
      setResult("ok");
      setTimeout(() => setResult(""), 3000);
    } catch {
      // Presse-papiers indisponible (HTTP) : on montre le lien.
      setResult(url);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <Button variant="secondary" onClick={() => void copy()}>
        {result === "ok" ? <Check size={18} aria-hidden /> : <Link2 size={18} aria-hidden />}
        {t(result === "ok" ? "Lien copié." : "Copier le lien du profil")}
      </Button>
      {result && result !== "ok" && <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm break-all">{result}</p>}
    </div>
  );
}
