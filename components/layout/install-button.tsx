"use client";

import { Check, Copy, Download, ExternalLink, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui";
import { useT } from "@/lib/i18n/client";
import { chromeIntent, installGuide } from "@/lib/install-guide";

/** Événement d'installation de Chrome (Android et ordinateur). */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

// Gardé hors des composants : Chrome ne l'envoie qu'une fois, il doit survivre aux changements de page.
let deferred: InstallEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferred = null;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Déjà ouvert comme application : rien à proposer.
const state = () => (installed || window.matchMedia("(display-mode: standalone)").matches ? "hidden" : deferred ? "ready" : "manual");

const ACTION = "flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-brand/12 px-4 font-semibold text-brand";

export function InstallButton({ wide, className }: { wide?: boolean; className?: string }) {
  const t = useT();
  const status = useSyncExternalStore(subscribe, state, () => "hidden");
  const help = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") void navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);

  if (status === "hidden") return null;

  async function install() {
    // Sans fenêtre proposée par le navigateur (iPhone, Firefox…), on explique la marche à suivre.
    if (!deferred) return help.current?.showModal();
    const event = deferred;
    deferred = null; // utilisable une seule fois
    await event.prompt();
    emit();
  }

  // Calculé seulement après l'affichage du bouton, donc dans le navigateur.
  const { steps, inApp } = installGuide(navigator.userAgent, navigator.maxTouchPoints);

  return (
    <>
      <button
        type="button"
        onClick={() => void install()}
        aria-label={t("Installer l’application")}
        title={t("Installer l’application")}
        className={cn(
          wide
            ? "mx-auto flex min-h-12 items-center gap-2 rounded-full bg-brand px-6 font-semibold text-on-brand shadow-lg transition active:scale-95"
            : "grid size-11 shrink-0 place-items-center rounded-full bg-brand/12 text-brand transition active:scale-95",
          className,
        )}
      >
        <Download size={20} aria-hidden />
        {wide && t("Installer l’application")}
      </button>
      <dialog
        ref={help}
        aria-label={t("Installer l’application")}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-auto w-[min(92vw,22rem)] rounded-3xl border border-line bg-surface p-0 text-left text-fg backdrop:bg-black/60"
      >
        <div className="space-y-4 p-5">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/app-v2-192.png" alt="" width={48} height={48} className="rounded-xl" />
            <h2 className="flex-1 font-bold">{t("Installer l’application")}</h2>
            <form method="dialog">
              <button aria-label={t("Fermer")} className="grid size-10 place-items-center rounded-full hover:bg-muted"><X size={18} aria-hidden /></button>
            </form>
          </div>
          <ol className="space-y-3 text-sm">
            {steps.map((step, index) => (
              <li key={step} className="flex items-center gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand/12 font-bold text-brand">{index + 1}</span>
                <span>{t(step)}</span>
              </li>
            ))}
          </ol>
          {inApp === "android" && (
            <a href={chromeIntent(window.location.href)} className={ACTION}>
              <ExternalLink size={18} aria-hidden />{t("Ouvrir dans Chrome")}
            </a>
          )}
          {inApp && (
            <>
              <input readOnly value={window.location.origin} aria-label={t("Lien du site")} onFocus={(e) => e.target.select()} className="w-full rounded-xl border border-line bg-muted px-3 py-2 text-sm" />
              <button type="button" className={ACTION} onClick={() => void navigator.clipboard?.writeText(window.location.origin).then(() => setCopied(true))}>
                {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{t(copied ? "Lien copié." : "Copier le lien")}
              </button>
            </>
          )}
          <p className="text-xs text-fg-soft">{t("Si l’application est déjà installée, ouvrez-la depuis votre écran d’accueil.")}</p>
        </div>
      </dialog>
    </>
  );
}
