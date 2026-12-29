"use client";

import { CalendarClock, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button, inputClass } from "@/components/ui";
import { useLocale, useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";

type Pending = { id: string; content: string; send_at: string; failed: boolean };

/** Format attendu par <input type="datetime-local">, en heure locale. */
const localInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function useScheduled(conversationId: string, onDelivered: () => void) {
  const [pending, setPending] = useState<Pending[]>([]);

  const reload = useCallback(async () => {
    const { data, error } = await createClient()
      .from("scheduled_messages").select("id, content, send_at, failed")
      .eq("conversation_id", conversationId).order("send_at");
    // Table absente avant sa migration : rien à afficher.
    if (!error) setPending(data as Pending[]);
  }, [conversationId]);

  useEffect(() => {
    const first = setTimeout(() => void reload(), 0);
    return () => clearTimeout(first);
  }, [reload]);

  // Tant qu'un message attend, on vérifie (la base envoie aussi d'elle-même chaque minute).
  const waiting = pending.some((p) => !p.failed);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      void createClient().rpc("deliver_my_scheduled").then(async ({ data }) => {
        await reload();
        if (data) onDelivered();
      });
    }, 15_000);
    return () => clearInterval(timer);
  }, [waiting, reload, onDelivered]);

  return { pending, reload };
}

/** Choix de la date d'envoi du texte en cours de saisie. */
export function SchedulePicker({ conversationId, content, onDone, onClose }: { conversationId: string; content: string; onDone: () => void; onClose: () => void }) {
  const t = useT();
  const [when, setWhen] = useState(() => localInput(new Date(Date.now() + 60 * 60 * 1000)));
  const [min] = useState(() => localInput(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function schedule() {
    const date = new Date(when);
    if (!(date.getTime() > Date.now())) return setError(t("Choisissez une date à venir."));
    setBusy(true);
    const { error } = await createClient().from("scheduled_messages").insert({ conversation_id: conversationId, content: content.trim(), send_at: date.toISOString() });
    setBusy(false);
    if (!error) return onDone();
    setError(t(error.code === "PGRST205" ? "La programmation n’est pas encore activée."
      : error.message.includes("too_many") ? "Trop de messages programmés (20 au maximum)."
      : error.message.includes("invalid_date") ? "Choisissez une date à venir." : "Programmation impossible."));
  }

  return (
    <div role="group" aria-label={t("Programmer le message")} className="space-y-2 rounded-xl border border-line p-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold"><CalendarClock size={18} className="text-brand" aria-hidden />{t("Programmer le message")}</p>
        <button type="button" aria-label={t("Fermer")} className="p-1" onClick={onClose}><X size={16} aria-hidden /></button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input type="datetime-local" value={when} min={min} onChange={(e) => { setWhen(e.target.value); setError(""); }} aria-label={t("Date et heure d’envoi")} className={`${inputClass} min-w-0 flex-1`} />
        <Button disabled={busy || !content.trim() || !when} onClick={() => void schedule()}>{t("Programmer")}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Mes messages en attente dans cette discussion. */
export function ScheduledList({ pending, onChanged }: { pending: Pending[]; onChanged: () => void }) {
  const t = useT();
  const locale = useLocale();

  async function cancel(id: string) {
    if (!window.confirm(t("Annuler ce message programmé ?"))) return;
    await createClient().from("scheduled_messages").delete().eq("id", id);
    onChanged();
  }

  if (!pending.length) return null;
  return (
    <details className="rounded-xl bg-muted px-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
        <CalendarClock size={18} className="text-brand" aria-hidden />{t("Messages programmés ({count})", { count: pending.length })}
      </summary>
      <ul className="max-h-40 space-y-2 overflow-y-auto pb-2">
        {pending.map((p) => (
          <li key={p.id} className="flex items-start gap-2 rounded-lg bg-surface p-2 text-sm">
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words">{p.content}</span>
              <time className={p.failed ? "text-xs text-danger" : "text-xs text-fg-soft"} dateTime={p.send_at}>
                {p.failed ? t("Non envoyé : vous ne pouvez plus écrire ici.") : new Date(p.send_at).toLocaleString(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </span>
            <button type="button" aria-label={t("Annuler l’envoi programmé")} className="p-1 text-danger" onClick={() => void cancel(p.id)}><X size={16} aria-hidden /></button>
          </li>
        ))}
      </ul>
    </details>
  );
}
