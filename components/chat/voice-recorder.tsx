"use client";

import { Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

const MAX_SECONDS = 120;
// Formats audio acceptés par le stockage (le WebM audio ne l'est pas).
export const voiceType = () =>
  typeof MediaRecorder === "undefined" ? undefined : ["audio/mp4", "audio/ogg"].find((type) => MediaRecorder.isTypeSupported(type));

/** Barre d'enregistrement d'un message vocal : démarre à l'affichage. */
export function VoiceRecorder({ onSend, onCancel, onError }: { onSend: (file: File) => void; onCancel: () => void; onError: () => void }) {
  const t = useT();
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const send = useRef(false);
  const callbacks = useRef({ onSend, onCancel, onError });
  useEffect(() => {
    callbacks.current = { onSend, onCancel, onError };
  });

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    const type = voiceType()!;
    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((media) => {
        stream = media;
        if (!active) return media.getTracks().forEach((track) => track.stop());
        const chunks: Blob[] = [];
        const instance = new MediaRecorder(media, { mimeType: type });
        instance.ondataavailable = (e) => chunks.push(e.data);
        instance.onstop = () => {
          media.getTracks().forEach((track) => track.stop());
          if (!send.current) return;
          callbacks.current.onSend(new File(chunks, type === "audio/mp4" ? "vocal.m4a" : "vocal.ogg", { type }));
          callbacks.current.onCancel();
        };
        instance.start();
        recorder.current = instance;
      })
      .catch(() => callbacks.current.onError());
    const clock = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      active = false;
      clearInterval(clock);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function finish() {
    send.current = true;
    recorder.current?.stop();
  }
  useEffect(() => {
    if (seconds >= MAX_SECONDS) finish();
  }, [seconds]);

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" aria-label={t("Annuler")} onClick={onCancel}><Trash2 size={20} aria-hidden /></Button>
      <p role="status" className="flex flex-1 items-center gap-2 rounded-full bg-brand/12 px-4 py-2.5 text-sm font-semibold text-brand">
        <span className="size-2.5 animate-pulse rounded-full bg-danger" />
        {t("Enregistrement…")} <span className="ml-auto tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
      </p>
      <Button aria-label={t("Envoyer")} onClick={finish}><Send size={18} aria-hidden /></Button>
    </div>
  );
}
