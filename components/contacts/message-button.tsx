"use client";

import { MessageCircle } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { relationAction, sendInvitation } from "@/app/(app)/actions";
import { Button, inputClass } from "@/components/ui";
import { useT } from "@/lib/i18n/client";

/** Icône de message : ouvre la discussion avec un contact, sinon propose une invitation accompagnée d'un mot. */
export function MessageButton({ target, name, state }: { target: string; name: string; state: "friend" | "none" | "incoming" | "outgoing" }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function run(action: () => Promise<{ error: string } | void>) {
    setError("");
    start(async () => {
      const result = await action();
      if (result) setError(result.error);
      else dialog.current?.close();
    });
  }

  return (
    <>
      <Button
        className="w-11 px-0!"
        aria-label={t("Envoyer un message")}
        title={t("Envoyer un message")}
        disabled={pending}
        onClick={() => (state === "friend" ? run(() => relationAction("message", target)) : dialog.current?.showModal())}
      >
        <MessageCircle size={20} aria-hidden />
      </Button>
      {state === "friend" ? (
        error && <span role="alert" className="text-sm text-danger">{t(error)}</span>
      ) : (
        <dialog ref={dialog} className="m-auto w-[min(92vw,24rem)] rounded-2xl border border-line bg-surface p-4 text-left text-fg backdrop:bg-black/50">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              run(() => sendInvitation(target, text));
            }}
          >
            <h2 className="font-bold break-words">{t("Inviter {name} avec un message", { name })}</h2>
            {state === "none" ? (
              <>
                <p className="text-sm text-fg-soft">{t("Votre message arrivera dans la conversation si l’invitation est acceptée.")}</p>
                <textarea value={text} onChange={(e) => setText(e.target.value)} required maxLength={300} rows={3} aria-label={t("Votre message")} placeholder={t("Votre message")} className={inputClass} />
              </>
            ) : (
              <p className="text-sm">{t(state === "outgoing" ? "Invitation déjà envoyée. Vous pourrez discuter dès qu’elle sera acceptée." : "Acceptez son invitation pour discuter.")}</p>
            )}
            {error && <p role="alert" className="text-sm text-danger">{t(error)}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => dialog.current?.close()}>{t("Fermer")}</Button>
              {state === "none" && <Button type="submit" disabled={pending}>{t("Envoyer l’invitation")}</Button>}
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
