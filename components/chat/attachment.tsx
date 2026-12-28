"use client";

import { FileText } from "lucide-react";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Message } from "@/types/database";
import { useT } from "@/lib/i18n/client";

/** Fichier privé : affiché via une URL signée valable 1 h. */
export function Attachment({ message }: { message: Message }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const type = message.attachment_type ?? "";
  const media = /^(image|video|audio)\//.test(type);

  useEffect(() => {
    let active = true;
    void createClient()
      .storage.from("message-attachments")
      .createSignedUrl(message.attachment_path!, 3600, media ? undefined : { download: message.attachment_name ?? true })
      .then(({ data }) => {
        if (!active) return;
        if (data) setUrl(data.signedUrl);
        else setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [message.attachment_path, message.attachment_name, media]);

  if (failed) return <p className="text-sm italic">{t("Fichier indisponible")}</p>;
  if (!url) return <p className="text-sm">{t("Chargement du fichier…")}</p>;
  // eslint-disable-next-line @next/next/no-img-element
  if (type.startsWith("image/")) return <img src={url} alt={message.attachment_name ?? t("Image")} className="max-h-72 rounded-xl" />;
  if (type.startsWith("audio/")) return <audio src={url} controls preload="metadata" aria-label={message.attachment_name ?? t("Audio")} className="max-w-full" />;
  if (type.startsWith("video/")) return <video src={url} controls preload="metadata" className="max-h-72 rounded-xl" />;
  return (
    <a href={url} className="flex items-center gap-2 underline">
      <FileText size={18} aria-hidden /> {message.attachment_name}
    </a>
  );
}
